use app::models::{User, representation_owendo};
use laravel::db;
use laravel::str::Uuid;
use laravel::testing::prelude::*;

#[laravel::test]
async fn port_gentil_bookings_and_staff_access_are_separate_from_owendo(app: Application) -> laravel::Result<()> {
    let admin = User::factory().admin().create().await?;
    let owendo_secretary = User::factory().secretary().create().await?;
    let form = json!({"name":"CIEL Port-Gentil","city":"Port-Gentil","province":"Ogooué-Maritime",
        "address":"Adresse de test","phone":"+241 07 00 00 001","booking_open":false});
    app.post("/representations")
        .acting_as(&owendo_secretary)
        .json(form.clone())
        .await
        .assert_forbidden();
    app.post("/representations")
        .acting_as(&admin)
        .json(form.clone())
        .await
        .assert_redirect();
    let branch = db::query!("SELECT id FROM public.representations WHERE name='CIEL Port-Gentil'")
        .scalar::<Uuid>()
        .await?
        .unwrap();
    let secretary = User::factory().secretary().create().await?;
    app.get("/agenda").acting_as(&secretary).await.assert_forbidden();
    app.put(format!("/representations/{branch}/personnel/{}", secretary.id))
        .acting_as(&admin)
        .json(json!({"assigned":true}))
        .await
        .assert_redirect();
    app.get(format!("/api/slots?date=2027-01-11&representation_id={branch}"))
        .await
        .assert_status(422);
    app.post("/disponibilites/hours")
        .acting_as(&secretary)
        .json(json!({
            "weekday":1,"is_open":true,"opens_at":"08:00","closes_at":"09:00","capacity":1,"slot_minutes":30
        }))
        .await
        .assert_redirect();
    let mut open = form;
    open["booking_open"] = json!(true);
    app.patch(format!("/representations/{branch}"))
        .acting_as(&admin)
        .json(open)
        .await
        .assert_redirect();
    let mut booking = json!({"full_name":"Client Port-Gentil","phone":"+241 07 10 20 301",
        "animal_name":"Rex","species":"Chien","reason":"Vaccin","date":"2027-01-11","time":"08:00"});
    app.post("/rendez-vous")
        .json(booking.clone())
        .await
        .assert_invalid(&["representation_id"]);
    booking["representation_id"] = json!(branch);
    let booked = app.post("/rendez-vous").json(booking).await;
    booked.assert_created();
    let id = booked.json()["appointmentId"]
        .as_str()
        .unwrap()
        .parse::<Uuid>()
        .unwrap();
    let client = db::query!("SELECT client_id FROM public.appointments WHERE id={id} AND representation_id={branch}")
        .scalar::<Uuid>()
        .await?
        .unwrap();
    app.get(format!("/clients/{client}"))
        .acting_as(&owendo_secretary)
        .await
        .assert_not_found();
    app.patch(format!("/agenda/{id}"))
        .acting_as(&owendo_secretary)
        .json(json!({"status":"confirme"}))
        .await
        .assert_not_found();
    app.get("/agenda")
        .acting_as(&owendo_secretary)
        .await
        .assert_inertia()
        .equals("appointments", json!([]));
    app.get("/agenda")
        .acting_as(&secretary)
        .await
        .assert_inertia()
        .equals("appointments.0.id", id.to_string());
    app.get("/agenda")
        .acting_as(&admin)
        .await
        .assert_inertia()
        .equals("appointments.0.representation_name", "CIEL Port-Gentil");
    let local = app
        .get(format!("/api/slots?date=2027-01-11&representation_id={branch}"))
        .await
        .json();
    assert_eq!(local[0]["remaining"], 0);
    let owendo = representation_owendo();
    let original = app
        .get(format!("/api/slots?date=2027-01-11&representation_id={owendo}"))
        .await
        .json();
    assert!(original[0]["remaining"].as_i64().unwrap() > 0);

    // Quand plusieurs cabinets existent, la création d'une secrétaire via /equipe exige au moins un cabinet.
    app.post("/equipe")
        .acting_as(&admin)
        .json(json!({
            "full_name": "Secretaire Sans Cabinet",
            "email": "sans-cabinet@example.test",
            "password": "staff-password-1",
            "role": "secretaire"
        }))
        .await
        .assert_invalid(&["representation_ids"]);

    // Changer de cabinet conserve la rubrique courante au lieu de renvoyer systématiquement au tableau de bord.
    app.post("/representation-active")
        .acting_as(&admin)
        .header("referer", "http://localhost:8000/vaccins")
        .json(json!({ "location": owendo }))
        .await
        .assert_redirect_to("/vaccins");

    // Les pages publiques À propos et Contact reçoivent tous les cabinets configurés.
    app.get("/a-propos")
        .await
        .assert_inertia()
        .has_count("clinicLocations", 2);
    app.get("/contact")
        .await
        .assert_inertia()
        .has_count("clinicLocations", 2);

    Ok(())
}
