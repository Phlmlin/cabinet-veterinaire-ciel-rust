use app::models::{Client, ContractRequest, User};
use laravel::db;
use laravel::str::Uuid;
use laravel::testing::prelude::*;

#[laravel::test]
async fn public_pages_and_anonymized_availability_work_without_leaking_pii(
    app: Application,
) -> laravel::Result<()> {
    for path in [
        "/",
        "/services",
        "/a-propos",
        "/contact",
        "/mentions-legales",
        "/rendez-vous",
        "/contrats-suivi",
    ] {
        app.get(path)
            .await
            .assert_inertia()
            .equals("clinic.clinic_name", "Cabinet Vétérinaire CIEL")
            .missing("clinic.demo_mode");
    }

    // 2027-01-11 (lundi) au 2027-01-17 (dimanche) -> 7 jours, dimanche fermé.
    let res = app
        .get("/api/availability?from=2027-01-11&to=2027-01-17")
        .await;
    res.assert_ok();
    let days_val = res.json();
    let days = days_val.as_array().expect("days array");
    assert_eq!(days.len(), 7);
    assert_eq!(days[0]["day"], "2027-01-11");
    assert_eq!(days[0]["is_open"], true);
    assert_eq!(days[6]["day"], "2027-01-17");
    assert_eq!(days[6]["is_open"], false);

    // Période > 120 jours refusée.
    app.get("/api/availability?from=2026-01-01&to=2026-12-31")
        .await
        .assert_bad_request();

    Ok(())
}

#[laravel::test]
async fn schedule_exceptions_override_weekly_hours_and_block_closed_dates(
    app: Application,
) -> laravel::Result<()> {
    let client = User::factory().clinic_client().create().await?;
    let secretary = User::factory().secretary().create().await?;

    // Un client ne peut pas gérer les disponibilités.
    app.post("/disponibilites/exceptions")
        .acting_as(&client)
        .json(json!({ "from": "2027-01-11", "is_closed": true, "reason": "Test" }))
        .await
        .assert_forbidden();

    // Fermeture exceptionnelle du lundi 2026-12-14.
    app.post("/disponibilites/exceptions")
        .acting_as(&secretary)
        .json(json!({
            "from": "2027-01-11",
            "is_closed": true,
            "reason": "Journée fériée"
        }))
        .await
        .assert_redirect();

    let slots_closed_val = app
        .get("/api/slots?date=2027-01-11")
        .await
        .assert_ok()
        .json();
    let slots_closed = slots_closed_val.as_array().expect("slots array");
    assert!(slots_closed.is_empty());

    // Réservation sur date fermée refusée sans écriture partielle.
    app.post("/rendez-vous")
        .json(json!({
            "full_name": "Koumba Pierre",
            "phone": "+241 07 10 20 301",
            "animal_name": "Rex",
            "species": "Chien",
            "reason": "Vaccin",
            "date": "2027-01-11",
            "time": "08:00"
        }))
        .await
        .assert_invalid(&["time"]);

    let count_clients = db::query!("SELECT count(*) FROM public.clients")
        .scalar::<i64>()
        .await?;
    assert_eq!(count_clients, Some(0));

    // Exception ouverte avec horaires personnalisés 10:00 - 11:00.
    app.post("/disponibilites/exceptions")
        .acting_as(&secretary)
        .json(json!({
            "from": "2027-01-11",
            "is_closed": false,
            "opens_at": "10:00",
            "closes_at": "11:00",
            "reason": "Permanence"
        }))
        .await
        .assert_redirect();

    let slots_custom_val = app
        .get("/api/slots?date=2027-01-11")
        .await
        .assert_ok()
        .json();
    let slots_custom = slots_custom_val.as_array().expect("slots array");
    assert_eq!(slots_custom.len(), 2);
    assert_eq!(slots_custom[0]["slot_time"], "10:00:00");
    assert_eq!(slots_custom[1]["slot_time"], "10:30:00");

    // Validation chevauchement d'horaires hebdomadaires.
    app.post("/disponibilites/hours")
        .acting_as(&secretary)
        .json(json!({
            "weekday": 1,
            "is_open": true,
            "opens_at": "12:00",
            "closes_at": "18:00",
            "slot_minutes": 30,
            "capacity": 2
        }))
        .await
        .assert_invalid(&["opens_at"]);

    Ok(())
}

#[laravel::test]
async fn public_booking_enforces_capacity_emergency_sunday_honeypot_and_phone_quota(
    app: Application,
) -> laravel::Result<()> {
    // 1. Dimanche refusé.
    app.post("/rendez-vous")
        .json(json!({
            "full_name": "Benoît Mba",
            "phone": "+241 07 11 22 331",
            "animal_name": "Milo",
            "species": "Chat",
            "reason": "Fièvre",
            "date": "2027-01-17",
            "time": "09:00"
        }))
        .await
        .assert_invalid(&["date"]);

    // 2. Honeypot rempli : succès silencieux sans écriture en base.
    app.post("/rendez-vous")
        .json(json!({
            "full_name": "Robot Spam",
            "phone": "+241 07 11 22 341",
            "animal_name": "Bot",
            "species": "Chien",
            "reason": "Test robot",
            "date": "2027-01-12",
            "time": "09:00",
            "website": "https://spam.example"
        }))
        .await
        .assert_ok();
    assert_eq!(
        db::query!("SELECT count(*) FROM public.appointments")
            .scalar::<i64>()
            .await?,
        Some(0)
    );

    // 3. Capacité par défaut = 2 sur 2026-12-15 à 09:00.
    // Réservations 1 et 2 en parallèle pour vérifier la sérialisation d'accès au créneau.
    let (r1, r2) = tokio::join!(
        app.post("/rendez-vous").json(json!({
            "full_name": "Client Un",
            "phone": "+241 07 22 33 441",
            "quartier": "Owendo",
            "animal_name": "Luna",
            "species": "Chien",
            "reason": "Contrôle",
            "date": "2027-01-12",
            "time": "09:00",
            "website": ""
        })),
        app.post("/rendez-vous").json(json!({
            "full_name": "Client Deux",
            "phone": "+241 07 22 33 451",
            "quartier": "Akanda",
            "animal_name": "Simba",
            "species": "Chat",
            "reason": "Rappel vaccin",
            "date": "2027-01-12",
            "time": "09:00"
        }))
    );
    r1.assert_created();
    r2.assert_created();
    let j1: serde_json::Value = r1.json();
    assert_eq!(j1["ok"], true);
    assert!(j1["linkToken"].is_string());

    // Vérifier qu'il ne reste plus de places sur 09:00.
    let slots_val = app
        .get("/api/slots?date=2027-01-12")
        .await
        .assert_ok()
        .json();
    let slots = slots_val.as_array().expect("slots array");
    let slot_09 = slots
        .iter()
        .find(|s| s["slot_time"] == "09:00:00")
        .expect("09:00 slot");
    assert_eq!(slot_09["remaining"], 0);

    // 4. 3e réservation non urgente refusée (créneau plein) + zéro écriture partielle.
    app.post("/rendez-vous")
        .json(json!({
            "full_name": "Client Trois",
            "phone": "+241 07 22 33 461",
            "animal_name": "Toto",
            "species": "Chien",
            "reason": "Consultation",
            "date": "2027-01-12",
            "time": "09:00",
            "is_emergency": false
        }))
        .await
        .assert_invalid(&["time"]);
    assert_eq!(
        db::query!("SELECT count(*) FROM public.clients WHERE full_name = 'Client Trois'")
            .scalar::<i64>()
            .await?,
        Some(0)
    );

    // 5. 3e réservation URGENTE acceptée même lorsque le créneau est plein.
    app.post("/rendez-vous")
        .json(json!({
            "full_name": "Client Urgence",
            "phone": "+241 07 22 33 471",
            "animal_name": "Kiki",
            "species": "Chien",
            "reason": "Accident voie publique",
            "date": "2027-01-12",
            "time": "09:00",
            "is_emergency": true
        }))
        .await
        .assert_created();

    // 6. Quota serveur de 3 demandes / heure par téléphone.
    for slot in ["10:00", "10:30", "11:00"] {
        app.post("/rendez-vous")
            .json(json!({
                "full_name": "Client Quota",
                "phone": "+241 07 99 88 771",
                "animal_name": "Rocky",
                "species": "Chien",
                "reason": "Visite",
                "date": "2027-01-13",
                "time": slot
            }))
            .await
            .assert_created();
    }
    app.post("/rendez-vous")
        .json(json!({
            "full_name": "Client Quota",
            "phone": "+241 07 99 88 771",
            "animal_name": "Rocky",
            "species": "Chien",
            "reason": "4e demande",
            "date": "2027-01-13",
            "time": "11:30"
        }))
        .await
        .assert_status(429)
        .assert_json_path("code", "TROP_DE_DEMANDES");

    Ok(())
}

#[laravel::test]
async fn public_booking_rejects_past_dates_and_returns_no_past_slots(
    app: Application,
) -> laravel::Result<()> {
    let past_slots = app
        .get("/api/slots?date=2020-01-06")
        .await
        .assert_ok()
        .json();
    assert!(past_slots.as_array().expect("slots array").is_empty());

    app.post("/rendez-vous")
        .json(json!({
            "full_name": "Client Passé",
            "phone": "+241 07 10 20 399",
            "animal_name": "Rex",
            "species": "Chien",
            "reason": "Vaccin",
            "date": "2020-01-06",
            "time": "09:00"
        }))
        .await
        .assert_invalid(&["time"]);

    let count = db::query!("SELECT count(*) FROM public.appointments")
        .scalar::<i64>()
        .await?;
    assert_eq!(count, Some(0));
    Ok(())
}

#[laravel::test]
async fn follow_up_contracts_public_submission_quota_and_staff_linking(
    app: Application,
) -> laravel::Result<()> {
    let client_user = User::factory().clinic_client().create().await?;
    let secretary = User::factory().secretary().create().await?;

    // Type "aucun" refusé sur le formulaire public.
    app.post("/contrats-suivi")
        .json(json!({
            "contract_type": "aucun",
            "full_name": "Ferme Owendo",
            "phone": "+241 07 55 44 331"
        }))
        .await
        .assert_status(422);

    let created = app
        .post("/contrats-suivi")
        .json(json!({
            "contract_type": "ferme",
            "full_name": "Ferme Libreville",
            "phone": "+241 07 55 44 331",
            "quartier": "Ntoum",
            "message": "Suivi mensuel 40 caprins.",
            "website": ""
        }))
        .await;
    created.assert_created();
    let payload: serde_json::Value = created.json();
    let req_id: Uuid = serde_json::from_value(payload["id"].clone()).unwrap();
    assert!(
        payload["requestNo"]
            .as_str()
            .is_some_and(|s| s.starts_with("CTR-"))
    );

    // 2e et 3e passent, 4e dépasse le quota 3/h pour ce téléphone.
    for _ in 0..2 {
        app.post("/contrats-suivi")
            .json(json!({
                "contract_type": "toilettage",
                "full_name": "Ferme Libreville",
                "phone": "+241 07 55 44 331"
            }))
            .await
            .assert_created();
    }
    app.post("/contrats-suivi")
        .json(json!({
            "contract_type": "particulier",
            "full_name": "Ferme Libreville",
            "phone": "+241 07 55 44 331"
        }))
        .await
        .assert_status(429);

    // Un client ne peut pas accéder à /contrats.
    app.get("/contrats")
        .acting_as(&client_user)
        .await
        .assert_forbidden();

    // Le personnel met à jour le statut et convertit/rattache en fiche client.
    app.patch(format!("/contrats/{req_id}/status"))
        .acting_as(&secretary)
        .json(json!({ "status": "en_cours" }))
        .await
        .assert_redirect();

    app.post(format!("/contrats/{req_id}/link-client"))
        .acting_as(&secretary)
        .json(json!({}))
        .await
        .assert_ok();

    let updated = ContractRequest::find_or_fail(req_id).await?;
    assert_eq!(updated.status, "acceptee");
    let linked_cid = updated.client_id.expect("linked client");
    let client_rec = Client::find_or_fail(linked_cid).await?;
    assert_eq!(client_rec.full_name, "Ferme Libreville");
    assert_eq!(
        client_rec.contract_type,
        app::models::ContractType::Ferme
    );

    Ok(())
}

#[laravel::test]
async fn client_portal_scopes_data_hides_drafts_and_restricts_cancellation(
    app: Application,
) -> laravel::Result<()> {
    let client_a = User::factory().clinic_client().create().await?;
    let client_b = User::factory().clinic_client().create().await?;

    // Compte sans fiche associée.
    app.get("/portail")
        .acting_as(&client_b)
        .await
        .assert_inertia()
        .equals("hasClient", false);

    // Client A réserve depuis son portail -> rattaché automatiquement.
    app.post("/portail/appointments")
        .acting_as(&client_a)
        .json(json!({
            "full_name": "Client A",
            "phone": "+241 07 66 55 441",
            "animal_name": "Bella",
            "species": "Chien",
            "reason": "Consultation annuelle",
            "date": "2027-01-14",
            "time": "10:00"
        }))
        .await
        .assert_created();

    let uid = client_a.id;
    let cid = db::query!("SELECT id FROM public.clients WHERE profile_id = {uid}")
        .scalar::<Uuid>()
        .await?
        .expect("linked client a");
    let aid = db::query!("SELECT id FROM public.animals WHERE client_id = {cid}")
        .scalar::<Uuid>()
        .await?
        .expect("animal bella");
    let appt_id = db::query!("SELECT id FROM public.appointments WHERE client_id = {cid}")
        .scalar::<Uuid>()
        .await?
        .expect("appointment");

    // Ajouter 1 consultation (notes internes privées vs résumé client), 1 ordonnance brouillon et 1 validée.
    db::query!(
        "INSERT INTO public.consultations (client_id, animal_id, diagnosis, treatment, client_summary, internal_note)
         VALUES ({cid}, {aid}, 'Diagnostic interne confidentiel', 'Traitement X', 'Tout va bien', 'Note secrète')"
    )
    .insert()
    .await?;

    db::query!(
        "INSERT INTO public.prescriptions (animal_id, content, validated)
         VALUES ({aid}, 'Brouillon non publié', false),
                ({aid}, 'Ordonnance validée visible', true)"
    )
    .insert()
    .await?;

    // Vérifier le portail de Client A : ordonnance brouillon absente, résumé client présent, notes internes absentes.
    app.get("/portail")
        .acting_as(&client_a)
        .await
        .assert_inertia()
        .equals("hasClient", true)
        .has_count("animals", 1)
        .has_count("prescriptions", 1)
        .equals("prescriptions.0.content", "Ordonnance validée visible")
        .equals("consultations.0.client_summary", "Tout va bien")
        .missing("consultations.0.internal_note")
        .missing("consultations.0.diagnosis");

    // Client B ne peut PAS annuler le rendez-vous de Client A.
    app.post(format!("/portail/appointments/{appt_id}/cancel"))
        .acting_as(&client_b)
        .json(json!({}))
        .await
        .assert_status(422);

    // Client A peut annuler sa demande `a_confirmer`.
    app.post(format!("/portail/appointments/{appt_id}/cancel"))
        .acting_as(&client_a)
        .json(json!({}))
        .await
        .assert_ok()
        .assert_json(json!({ "ok": true }));

    // Une 2e annulation (déjà annulé) échoue proprement.
    app.post(format!("/portail/appointments/{appt_id}/cancel"))
        .acting_as(&client_a)
        .json(json!({}))
        .await
        .assert_status(422);

    Ok(())
}
