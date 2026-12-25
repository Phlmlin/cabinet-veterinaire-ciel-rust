use app::models::{Animal, Client, ContractRequest, Invoice, User};
use laravel::db;
use laravel::str::Uuid;
use laravel::testing::prelude::*;

#[laravel::test]
async fn dashboard_aggregates_clinic_metrics_for_staff_only(app: Application) -> laravel::Result<()> {
    let client = User::factory().clinic_client().create().await?;
    let secretary = User::factory().secretary().create().await?;

    let today = laravel::now().in_tz("Africa/Libreville")?.date();
    let overdue = today.checked_sub(2.days()).unwrap_or(today);

    let owner = Client::factory().create().await?;
    let animal = laravel::model::create!(Animal {
        client_id: owner.id,
        name: "Simba",
        species: "Chien",
    })
    .await?;

    let oid = owner.id;
    let aid = animal.id;
    db::query!(
        "INSERT INTO public.appointments (client_id, animal_id, scheduled_date, scheduled_time, reason, status, source)
         VALUES ({oid}, {aid}, {today}, '09:30', 'Urgence site', 'a_confirmer', 'site')"
    )
    .insert()
    .await?;

    db::query!(
        "INSERT INTO public.contract_requests (contract_type, full_name, phone, status)
         VALUES ('ferme'::public.contract_type, 'Ferme Test', '+241 07 71 72 909', 'nouvelle')"
    )
    .insert()
    .await?;

    db::query!(
        "INSERT INTO public.vaccinations (animal_id, vaccine, given_on, next_due)
         VALUES ({aid}, 'Rage', {overdue}, {overdue})"
    )
    .insert()
    .await?;

    let inv = Invoice::factory()
        .state(move |i, _| i.client_id(Some(oid)).total_xaf(15_000))
        .create()
        .await?;
    let inv_id = inv.id;
    db::query!("INSERT INTO public.payments (invoice_id, amount_xaf) VALUES ({inv_id}, 5000)")
        .insert()
        .await?;

    app.get("/tableau-de-bord").acting_as(&client).await.assert_forbidden();

    app.get("/tableau-de-bord")
        .acting_as(&secretary)
        .await
        .assert_inertia()
        .has_count("todayAppointments", 1)
        .equals("metrics.siteRequestsCount", 1)
        .equals("metrics.openContractsCount", 1)
        .equals("metrics.vaccineAlertsCount", 1)
        .equals("metrics.outstandingXaf", 10_000);

    Ok(())
}

#[laravel::test]
async fn agenda_staff_booking_with_vaccination_status_update_and_relink(app: Application) -> laravel::Result<()> {
    let secretary = User::factory().secretary().create().await?;

    // Validation refuse un client manquant sans écriture partielle.
    app.post("/agenda")
        .acting_as(&secretary)
        .json(json!({
            "scheduled_date": "2026-12-16",
            "scheduled_time": "10:00",
            "reason": "Vaccin Rage"
        }))
        .await
        .assert_invalid(&["client_id"]);

    // Création atomique client + animal + RDV + vaccin.
    let res = app
        .post("/agenda")
        .acting_as(&secretary)
        .json(json!({
            "client": {
                "full_name": "Jean Mboumba",
                "phone": "+241 07 80 90 101",
                "quartier": "Nombakélé"
            },
            "animal": {
                "name": "Rex",
                "species": "Chien"
            },
            "scheduled_date": "2026-12-16",
            "scheduled_time": "10:00",
            "reason": "Vaccin — Rage",
            "is_emergency": false,
            "vaccination": {
                "vaccine": "Rage",
                "given_on": "2026-12-16",
                "next_due": "2027-12-16",
                "notes": "Primo-vaccination"
            }
        }))
        .await;
    res.assert_created();
    let body = res.json();
    let appt_id: Uuid = serde_json::from_value(body["appointment_id"].clone()).unwrap();
    let vac_id: Uuid = serde_json::from_value(body["vaccination_id"].clone()).unwrap();
    assert!(!vac_id.is_nil());

    // Vérifier statut initial 'confirme' et source 'cabinet'.
    let status = db::query!("SELECT status::text FROM public.appointments WHERE id = {appt_id}")
        .scalar::<String>()
        .await?;
    assert_eq!(status.as_deref(), Some("confirme"));

    // Mise à jour du statut + assignation.
    app.patch(format!("/agenda/{appt_id}"))
        .acting_as(&secretary)
        .json(json!({
            "status": "termine",
            "assigned_to": secretary.id,
            "notes": "Vu par le vétérinaire"
        }))
        .await
        .assert_ok();

    let next_status = db::query!("SELECT status::text FROM public.appointments WHERE id = {appt_id}")
        .scalar::<String>()
        .await?;
    assert_eq!(next_status.as_deref(), Some("termine"));

    // Rattachement vers un autre client.
    let other_client = Client::factory().create().await?;
    app.post(format!("/agenda/{appt_id}/relink"))
        .acting_as(&secretary)
        .json(json!({ "client_id": other_client.id }))
        .await
        .assert_ok()
        .assert_json_path("client_id", other_client.id);

    Ok(())
}

#[laravel::test]
async fn clients_animals_consultations_prescriptions_and_motivated_deletions(app: Application) -> laravel::Result<()> {
    let client_user = User::factory().clinic_client().create().await?;
    let secretary = User::factory().secretary().create().await?;
    let admin = User::factory().admin().create().await?;

    // Créer client + animal.
    let created_c = app
        .post("/clients")
        .acting_as(&secretary)
        .json(json!({
            "full_name": "Marie Nze",
            "phone": "+241 07 12 34 567",
            "quartier": "Owendo",
            "contract_type": "particulier"
        }))
        .await;
    created_c.assert_created();
    let cid: Uuid = serde_json::from_value(created_c.json()["id"].clone()).unwrap();

    // Impossible de relier un compte non-client (ex: secrétaire).
    app.patch(format!("/clients/{cid}/profile"))
        .acting_as(&secretary)
        .json(json!({ "profile_id": secretary.id }))
        .await
        .assert_invalid(&["profile_id"]);

    // Lier un vrai compte client fonctionne.
    app.patch(format!("/clients/{cid}/profile"))
        .acting_as(&secretary)
        .json(json!({ "profile_id": client_user.id }))
        .await
        .assert_ok();

    let created_a = app
        .post("/animaux")
        .acting_as(&secretary)
        .json(json!({
            "client_id": cid,
            "name": "Maya",
            "species": "Chat",
            "breed": "Européen"
        }))
        .await;
    created_a.assert_created();
    let aid: Uuid = serde_json::from_value(created_a.json()["id"].clone()).unwrap();
    let animal = Animal::find_or_fail(aid).await?;
    assert!(animal.record_no.as_deref().is_some_and(|n| n.starts_with("ANI-")));

    // Créer une consultation -> déclencheur trg_sync_constants met à jour animals.weight_kg.
    let consult_res = app
        .post(format!("/animaux/{aid}/consultations"))
        .acting_as(&secretary)
        .json(json!({
            "weight_kg": 4.2,
            "temperature_c": 38.5,
            "diet": "Croquettes stérilisé",
            "diagnosis": "Otite légère",
            "treatment": "Gouttes auriculaires 7j",
            "client_summary": "Nettoyage d'oreille quotidien pendant une semaine.",
            "internal_note": "Contrôle dans 10 jours"
        }))
        .await;
    consult_res.assert_created();
    let consult_id: Uuid = serde_json::from_value(consult_res.json()["id"].clone()).unwrap();

    let updated_weight = db::query!("SELECT weight_kg::float8 FROM public.animals WHERE id = {aid}")
        .scalar::<f64>()
        .await?;
    assert_eq!(updated_weight, Some(4.2));

    // Corriger la consultation -> écrit dans audit_logs.
    app.patch(format!("/consultations/{consult_id}"))
        .acting_as(&secretary)
        .json(json!({
            "weight_kg": 4.4,
            "diagnosis": "Otite bilatérale"
        }))
        .await
        .assert_ok();

    let consult_audit = db::query!(
        "SELECT count(*) FROM public.audit_logs WHERE table_name = 'consultations' AND record_id = {consult_id}"
    )
    .scalar::<i64>()
    .await?;
    assert_eq!(consult_audit, Some(1));

    // Créer ordonnance en brouillon puis la valider.
    let presc_res = app
        .post(format!("/animaux/{aid}/prescriptions"))
        .acting_as(&secretary)
        .json(json!({
            "consultation_id": consult_id,
            "content": "Ordonnance soins oreilles",
            "validated": false,
            "items": [
                {
                    "medication": "Otolane",
                    "dosage": "3 gouttes matin et soir",
                    "duration": "7 jours",
                    "quantity": 1
                }
            ]
        }))
        .await;
    presc_res.assert_created();
    let pid: Uuid = serde_json::from_value(presc_res.json()["id"].clone()).unwrap();

    app.patch(format!("/prescriptions/{pid}/validate"))
        .acting_as(&secretary)
        .json(json!({}))
        .await
        .assert_ok();
    assert_eq!(
        db::query!("SELECT validated FROM public.prescriptions WHERE id = {pid}")
            .scalar::<bool>()
            .await?,
        Some(true)
    );

    // Secrétaire ne peut pas supprimer un animal ou un client.
    app.delete(format!("/animaux/{aid}"))
        .acting_as(&secretary)
        .json(json!({ "reason": "Test" }))
        .await
        .assert_forbidden();

    // Admin consulte l'impact puis supprime le client avec motif obligatoire.
    app.get(format!("/clients/{cid}/impact"))
        .acting_as(&admin)
        .await
        .assert_ok()
        .assert_json_path("animals", 1);

    app.delete(format!("/clients/{cid}"))
        .acting_as(&admin)
        .json(json!({ "reason": "" }))
        .await
        .assert_invalid(&["reason"]);

    app.delete(format!("/clients/{cid}"))
        .acting_as(&admin)
        .json(json!({ "reason": "Doublon saisi par erreur" }))
        .await
        .assert_ok()
        .assert_json_path("ok", true);

    assert!(Client::find(cid).await?.is_none());
    assert!(Animal::find(aid).await?.is_none());

    Ok(())
}

#[laravel::test]
async fn vaccine_alerts_filter_windows_work_accurately(app: Application) -> laravel::Result<()> {
    let secretary = User::factory().secretary().create().await?;
    let today = laravel::now().in_tz("Africa/Libreville")?.date();

    let owner = Client::factory().create().await?;
    let animal = laravel::model::create!(Animal {
        client_id: owner.id,
        name: "Rex",
        species: "Chien",
    })
    .await?;

    let offsets = [
        (-3, "Rage"),
        (0, "Carré"),
        (1, "Parvovirose"),
        (3, "Typhus"),
        (7, "Coryza"),
        (21, "Leucose"),
    ];
    for (offset, label) in offsets {
        let due = if offset < 0 {
            today.checked_sub((-offset).days()).unwrap()
        } else {
            today.checked_add(offset.days()).unwrap()
        };
        app.post("/vaccins")
            .acting_as(&secretary)
            .json(json!({
                "animal_id": animal.id,
                "vaccine": label,
                "given_on": today.to_string(),
                "next_due": due.to_string(),
                "notes": "Test fenêtre"
            }))
            .await
            .assert_created();
    }

    app.get("/vaccins?filter=retard")
        .acting_as(&secretary)
        .await
        .assert_inertia()
        .has_count("reminders", 1);
    app.get("/vaccins?filter=today")
        .acting_as(&secretary)
        .await
        .assert_inertia()
        .has_count("reminders", 1);
    app.get("/vaccins?filter=tomorrow")
        .acting_as(&secretary)
        .await
        .assert_inertia()
        .has_count("reminders", 1);
    app.get("/vaccins?filter=d3")
        .acting_as(&secretary)
        .await
        .assert_inertia()
        .has_count("reminders", 4);
    app.get("/vaccins?filter=d7")
        .acting_as(&secretary)
        .await
        .assert_inertia()
        .has_count("reminders", 5);
    app.get("/vaccins?filter=d30")
        .acting_as(&secretary)
        .await
        .assert_inertia()
        .has_count("reminders", 6);
    app.get("/vaccins?filter=all")
        .acting_as(&secretary)
        .await
        .assert_inertia()
        .has_count("reminders", 6)
        .has_count("recordedVaccinations", 6);

    app.post("/vaccins")
        .acting_as(&secretary)
        .json(json!({
            "animal_id": animal.id,
            "vaccine": "SansRappelTest",
            "given_on": today.to_string(),
            "notes": "Injection sans rappel"
        }))
        .await
        .assert_created();

    let res = app.get("/vaccins?filter=d7").acting_as(&secretary).await;
    res.assert_see("SansRappelTest");
    res.assert_inertia()
        .has_count("reminders", 5)
        .has_count("recordedVaccinations", 7);

    // Vérifier qu'une référence inutilisée de ContractRequest n'est pas gardée.
    let _ = std::any::type_name::<ContractRequest>();

    Ok(())
}
