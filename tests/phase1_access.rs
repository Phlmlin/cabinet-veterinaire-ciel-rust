use app::models::{AppRole, Client, Invoice, User};
use laravel::auth::MustVerifyEmail;
use laravel::db;
use laravel::testing::prelude::*;

#[laravel::test]
async fn role_access_matrix_across_routes(app: Application) -> laravel::Result<()> {
    let client_a = User::factory().clinic_client().create().await?;
    let secretary = User::factory().secretary().create().await?;
    let admin = User::factory().admin().create().await?;
    let deactivated = User::factory().deactivated().create().await?;

    // Visitor (unauthenticated)
    app.get("/portail").await.assert_redirect_to("/auth");
    app.get("/compte").await.assert_redirect_to("/auth");
    app.get("/tableau-de-bord").await.assert_redirect_to("/auth");
    app.get("/equipe").await.assert_redirect_to("/auth");

    // Client (verified + active)
    app.get("/portail").acting_as(&client_a).await.assert_ok();
    app.get("/compte")
        .acting_as(&client_a)
        .await
        .assert_inertia()
        .has("account.profile");
    app.get("/tableau-de-bord")
        .acting_as(&client_a)
        .await
        .assert_forbidden();
    app.get("/equipe").acting_as(&client_a).await.assert_forbidden();
    app.get("/journal").acting_as(&client_a).await.assert_forbidden();
    app.get("/parametres").acting_as(&client_a).await.assert_forbidden();

    // Secretary (staff, non-admin)
    app.get("/portail").acting_as(&secretary).await.assert_ok();
    app.get("/tableau-de-bord").acting_as(&secretary).await.assert_ok();
    app.get("/equipe").acting_as(&secretary).await.assert_forbidden();
    app.get("/journal").acting_as(&secretary).await.assert_forbidden();
    app.get("/parametres").acting_as(&secretary).await.assert_forbidden();

    // Admin
    app.get("/portail").acting_as(&admin).await.assert_ok();
    app.get("/tableau-de-bord").acting_as(&admin).await.assert_ok();
    app.get("/equipe")
        .acting_as(&admin)
        .await
        .assert_inertia()
        .has("members");
    app.get("/journal").acting_as(&admin).await.assert_ok();
    app.get("/parametres").acting_as(&admin).await.assert_ok();

    // Deactivated user
    app.get("/portail")
        .acting_as(&deactivated)
        .await
        .assert_redirect_to("/auth");
    app.get("/portail")
        .header("accept", "application/json")
        .acting_as(&deactivated)
        .await
        .assert_forbidden();

    Ok(())
}

#[laravel::test]
async fn client_invoice_ownership_is_isolated_between_clients(app: Application) -> laravel::Result<()> {
    let user_a = User::factory().clinic_client().create().await?;
    let user_b = User::factory().clinic_client().create().await?;
    let secretary = User::factory().secretary().create().await?;

    let user_a_id = user_a.id;
    let client_a = Client::factory()
        .state(move |c, _| c.profile_id(Some(user_a_id)))
        .create()
        .await?;
    let client_a_id = client_a.id;
    let invoice_a = Invoice::factory()
        .state(move |i, _| i.client_id(Some(client_a_id)))
        .create()
        .await?;

    app.get(format!("/factures/{}", invoice_a.id))
        .acting_as(&user_a)
        .await
        .assert_inertia()
        .has("invoice");

    app.get(format!("/factures/{}", invoice_a.id))
        .acting_as(&user_b)
        .await
        .assert_not_found();

    app.get(format!("/factures/{}", invoice_a.id))
        .acting_as(&secretary)
        .await
        .assert_ok();

    Ok(())
}

#[laravel::test]
async fn account_profile_validates_gabon_phone_ignores_forged_fields_and_updates_password(
    app: Application,
) -> laravel::Result<()> {
    let user = User::factory().clinic_client().create().await?;

    // Invalid phone rejects validation.
    app.patch("/compte")
        .acting_as(&user)
        .json(json!({
            "full_name": "Nadine Obiang",
            "phone": "123"
        }))
        .await
        .assert_invalid(&["phone"]);

    // Valid Gabon phone succeeds even if forged role/is_active keys are sent.
    app.patch("/compte")
        .acting_as(&user)
        .json(json!({
            "full_name": "Nadine Obiang",
            "phone": "+241 07 71 72 909",
            "role": "admin",
            "is_active": false
        }))
        .await
        .assert_redirect();

    let reloaded = User::find_or_fail(user.id).await?;
    assert_eq!(reloaded.name, "Nadine Obiang");
    assert_eq!(reloaded.clinic_roles().await?, vec![AppRole::Client]);
    assert!(reloaded.is_active().await?);

    // Wrong current password rejects.
    app.put("/compte/password")
        .acting_as(&user)
        .json(json!({
            "current_password": "wrong-password",
            "password": "new-password-123",
            "password_confirmation": "new-password-123"
        }))
        .await
        .assert_invalid(&["current_password"]);

    // Valid current password updates password.
    app.put("/compte/password")
        .acting_as(&user)
        .json(json!({
            "current_password": "password",
            "password": "new-password-123",
            "password_confirmation": "new-password-123"
        }))
        .await
        .assert_redirect();

    app.post("/auth/sign-in")
        .json(json!({
            "email": user.email,
            "password": "new-password-123"
        }))
        .await
        .assert_redirect_to("/portail");

    Ok(())
}

#[laravel::test]
async fn admin_team_management_enforces_last_admin_guard_and_staff_lifecycle(app: Application) -> laravel::Result<()> {
    let admin = User::factory().admin().create().await?;

    // Cannot demote or deactivate the sole remaining admin.
    app.patch(format!("/equipe/{}/role", admin.id))
        .acting_as(&admin)
        .json(json!({ "role": "secretaire" }))
        .await
        .assert_invalid(&["role"]);

    app.patch(format!("/equipe/{}/status", admin.id))
        .acting_as(&admin)
        .json(json!({ "is_active": false }))
        .await
        .assert_invalid(&["is_active"]);

    // Admin creates a secretary.
    app.post("/equipe")
        .acting_as(&admin)
        .json(json!({
            "full_name": "Sylvie Mba",
            "email": "sylvie@example.test",
            "phone": "077172909",
            "password": "staff-password-1",
            "role": "secretaire"
        }))
        .await
        .assert_redirect();

    let sylvie = User::first_where(User::email.eq("sylvie@example.test"))
        .await?
        .expect("created staff member");
    assert!(sylvie.has_verified_email());
    assert_eq!(sylvie.clinic_roles().await?, vec![AppRole::Secretaire]);

    // Admin resets staff password and staff can log in with the new password.
    app.put(format!("/equipe/{}/password", sylvie.id))
        .acting_as(&admin)
        .json(json!({ "password": "updated-staff-pass" }))
        .await
        .assert_redirect();

    app.post("/auth/sign-in")
        .json(json!({
            "email": "sylvie@example.test",
            "password": "updated-staff-pass"
        }))
        .await
        .assert_redirect_to("/tableau-de-bord");

    // Admin promotes secretary to admin and back.
    app.patch(format!("/equipe/{}/role", sylvie.id))
        .acting_as(&admin)
        .json(json!({ "role": "admin" }))
        .await
        .assert_redirect();
    assert_eq!(sylvie.clinic_roles().await?, vec![AppRole::Admin]);

    // Admin deactivates staff member and deletes any DB session rows.
    app.patch(format!("/equipe/{}/status", sylvie.id))
        .acting_as(&admin)
        .json(json!({ "is_active": false }))
        .await
        .assert_redirect();
    assert!(!sylvie.is_active().await?);
    let sid = sylvie.id;
    let session_count = db::query!("SELECT count(*) FROM public.sessions WHERE user_id = {sid}")
        .scalar::<i64>()
        .await?;
    assert_eq!(session_count, Some(0));

    // Reusing an existing staff email is rejected.
    app.post("/equipe")
        .acting_as(&admin)
        .json(json!({
            "full_name": "Doublon Staff",
            "email": "sylvie@example.test",
            "password": "staff-password-1",
            "role": "secretaire"
        }))
        .await
        .assert_invalid(&["email"]);

    // Existing client account can be converted into a secretary via POST /equipe.
    let existing_client = User::factory().clinic_client().create().await?;
    app.post("/equipe")
        .acting_as(&admin)
        .json(json!({
            "full_name": "Client Promu",
            "email": existing_client.email,
            "phone": "+241 077000099",
            "password": "promoted-password-1",
            "role": "secretaire"
        }))
        .await
        .assert_redirect();
    assert_eq!(existing_client.clinic_roles().await?, vec![AppRole::Secretaire]);

    app.post("/auth/sign-in")
        .json(json!({
            "email": existing_client.email,
            "password": "promoted-password-1"
        }))
        .await
        .assert_redirect_to("/tableau-de-bord");

    // Admin can delete an unused client account so its email can be reused, but cannot delete staff via this route.
    app.delete(format!("/equipe/clients/{}", sylvie.id))
        .acting_as(&admin)
        .await
        .assert_invalid(&["account"]);

    let disposable_client = User::factory().clinic_client().create().await?;
    app.delete(format!("/equipe/clients/{}", disposable_client.id))
        .acting_as(&admin)
        .await
        .assert_redirect();
    assert!(User::find(disposable_client.id).await?.is_none());

    Ok(())
}

#[laravel::test]
async fn private_contracts_endpoint_enforces_staff_auth_path_mime_and_headers(app: Application) -> laravel::Result<()> {
    let client = User::factory().clinic_client().create().await?;
    let secretary = User::factory().secretary().create().await?;
    let emp_id = "11111111-1111-4111-8111-111111111111";
    let file_id = "22222222-2222-4222-8222-222222222222";
    let valid_path = format!("employees/{emp_id}/{file_id}-contrat.pdf");

    // Client cannot access /api/contracts.
    app.get(format!("/api/contracts?path={valid_path}"))
        .acting_as(&client)
        .await
        .assert_forbidden();

    // Path traversal or invalid format returns 400.
    app.get("/api/contracts?path=../secrets.pdf")
        .acting_as(&secretary)
        .await
        .assert_status(400);

    // Unsupported MIME type returns 415.
    app.put(format!("/api/contracts?path={valid_path}"))
        .acting_as(&secretary)
        .header("content-type", "text/plain")
        .body("not a pdf")
        .await
        .assert_status(415);

    // Staff uploads a valid PDF.
    app.put(format!("/api/contracts?path={valid_path}"))
        .acting_as(&secretary)
        .header("content-type", "application/pdf")
        .body("%PDF-1.4\n%test")
        .await
        .assert_no_content();

    // Staff downloads with private cache and attachment disposition headers.
    let download = app
        .get(format!("/api/contracts?path={valid_path}"))
        .acting_as(&secretary)
        .await;
    download
        .assert_ok()
        .assert_header("content-type", "application/pdf")
        .assert_header("cache-control", "private, no-store")
        .assert_header("x-content-type-options", "nosniff")
        .assert_header("content-disposition", "attachment");

    // Staff deletes the contract file.
    app.delete("/api/contracts")
        .acting_as(&secretary)
        .json(json!([valid_path]))
        .await
        .assert_no_content();

    app.get(format!("/api/contracts?path={valid_path}"))
        .acting_as(&secretary)
        .await
        .assert_not_found();

    Ok(())
}
