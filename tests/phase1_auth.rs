use app::http::handlers::auth::issue_client_link_token;
use app::mail::{PasswordResetCodeMail, VerificationCodeMail};
use app::models::{AppRole, Appointment, Client, Invoice, User};
use laravel::auth::social::{self, Provider};
use laravel::db;
use laravel::mail;
use laravel::testing::prelude::*;

#[laravel::test]
async fn signup_requires_6_digit_email_otp_and_persists_session(
    app: Application,
) -> laravel::Result<()> {
    let mail = mail::fake();

    app.post("/auth/sign-up")
        .json(json!({
            "name": "Awa Nze",
            "email": "awa@example.test",
            "password": "secret-password-1"
        }))
        .await
        .assert_redirect_to("/verifier-email");

    let sent = mail.queued::<VerificationCodeMail>();
    assert_eq!(sent.len(), 1);
    let initial_code = sent[0].mailable().code.clone();
    assert_eq!(initial_code.len(), 6);
    assert!(initial_code.chars().all(|c| c.is_ascii_digit()));

    // Unverified user cannot log in yet.
    app.post("/auth/sign-in")
        .json(json!({
            "email": "awa@example.test",
            "password": "secret-password-1"
        }))
        .await
        .assert_forbidden()
        .assert_json(json!({
            "code": "EMAIL_NOT_VERIFIED",
            "email": "awa@example.test"
        }));

    // Wrong OTP is rejected.
    app.post("/verifier-email")
        .json(json!({
            "email": "awa@example.test",
            "code": "000000"
        }))
        .await
        .assert_invalid(&["code"]);

    // Resend sends a fresh code and validates email ownership flow.
    app.post("/verifier-email/resend")
        .json(json!({ "email": "awa@example.test" }))
        .await
        .assert_redirect();
    let resent_code = mail
        .queued::<VerificationCodeMail>()
        .last()
        .expect("resent verification code")
        .mailable()
        .code
        .clone();

    let verify_res = app
        .post("/verifier-email")
        .json(json!({
            "email": "awa@example.test",
            "code": resent_code
        }))
        .await;
    verify_res.assert_redirect_to("/portail");

    // Signed session cookie keeps the user authenticated.
    app.get("/portail")
        .with_cookies_from(&verify_res)
        .await
        .assert_ok();

    let user = User::first_where(User::email.eq("awa@example.test"))
        .await?
        .expect("verified user");
    assert_eq!(user.clinic_roles().await?, vec![AppRole::Client]);

    // Logout terminates the session.
    let logout_res = app
        .post("/auth/logout")
        .with_cookies_from(&verify_res)
        .await;
    logout_res.assert_redirect_to("/");

    app.get("/portail")
        .with_cookies_from(&logout_res)
        .await
        .assert_redirect_to("/auth");

    Ok(())
}

#[laravel::test]
async fn bootstrap_admin_is_claimed_only_after_email_verification(
    app: Application,
) -> laravel::Result<()> {
    let mail = mail::fake();

    db::query!(
        "INSERT INTO clinic_private.bootstrap_admin(email)
         VALUES ('owner@example.test') ON CONFLICT (email) DO NOTHING"
    )
    .statement()
    .await?;

    app.post("/auth/sign-up")
        .json(json!({
            "name": "Dr Vet",
            "email": "owner@example.test",
            "password": "owner-password-1"
        }))
        .await
        .assert_redirect_to("/verifier-email");

    let unverified = User::first_where(User::email.eq("owner@example.test"))
        .await?
        .expect("owner user");
    assert!(unverified.clinic_roles().await?.is_empty());

    let code = mail
        .queued::<VerificationCodeMail>()
        .last()
        .expect("otp email")
        .mailable()
        .code
        .clone();

    app.post("/verifier-email")
        .json(json!({
            "email": "owner@example.test",
            "code": code
        }))
        .await
        .assert_redirect_to("/tableau-de-bord");

    assert_eq!(unverified.clinic_roles().await?, vec![AppRole::Admin]);
    let remaining_bootstrap = db::query!("SELECT count(*) FROM clinic_private.bootstrap_admin")
        .scalar::<i64>()
        .await?;
    assert_eq!(remaining_bootstrap, Some(0));

    Ok(())
}

#[laravel::test]
async fn session_expires_after_lifetime_and_delete_endpoint_clears_session(
    app: Application,
) -> laravel::Result<()> {
    let user = User::factory().clinic_client().create().await?;

    let login_res = app
        .post("/auth/sign-in")
        .json(json!({
            "email": user.email,
            "password": "password",
            "remember": false
        }))
        .await;
    login_res.assert_redirect_to("/portail");

    app.get("/portail")
        .with_cookies_from(&login_res)
        .await
        .assert_ok();

    app.travel(121.minutes());

    app.get("/portail")
        .with_cookies_from(&login_res)
        .await
        .assert_redirect_to("/auth");

    let relogin = app
        .post("/auth/sign-in")
        .json(json!({
            "email": user.email,
            "password": "password"
        }))
        .await;
    let deleted = app
        .delete("/auth/session")
        .with_cookies_from(&relogin)
        .await;
    deleted.assert_ok().assert_json(json!({ "ok": true }));

    app.get("/portail")
        .with_cookies_from(&deleted)
        .await
        .assert_redirect_to("/auth");

    Ok(())
}

#[laravel::test]
async fn forgot_and_reset_password_updates_credentials(app: Application) -> laravel::Result<()> {
    let mail = mail::fake();
    let user = User::factory().clinic_client().create().await?;

    app.post("/auth/forgot-password")
        .json(json!({ "email": "unknown@example.test" }))
        .await
        .assert_redirect_to("/reinitialiser-mot-de-passe");
    mail.assert_not_sent::<PasswordResetCodeMail>();

    app.post("/auth/forgot-password")
        .json(json!({ "email": user.email }))
        .await
        .assert_redirect_to("/reinitialiser-mot-de-passe");

    let code = mail
        .queued::<PasswordResetCodeMail>()
        .last()
        .expect("reset mail")
        .mailable()
        .code
        .clone();

    app.post("/reinitialiser-mot-de-passe")
        .json(json!({
            "email": user.email,
            "code": "999999",
            "password": "new-secure-password"
        }))
        .await
        .assert_invalid(&["code"]);

    app.post("/reinitialiser-mot-de-passe")
        .json(json!({
            "email": user.email,
            "code": code,
            "password": "new-secure-password"
        }))
        .await
        .assert_redirect_to("/auth");

    app.post("/auth/sign-in")
        .json(json!({
            "email": user.email,
            "password": "password"
        }))
        .await
        .assert_invalid(&["email"]);

    app.post("/auth/sign-in")
        .json(json!({
            "email": user.email,
            "password": "new-secure-password"
        }))
        .await
        .assert_redirect_to("/portail");

    Ok(())
}

#[laravel::test]
async fn google_oauth_creates_verified_client_and_handles_cancel(
    app: Application,
) -> laravel::Result<()> {
    let social = social::fake().with(
        Provider::GOOGLE,
        social::User::fake("google-sub-42")
            .name("Koffi Bongo")
            .verified_email("koffi@example.test"),
    );

    app.get("/auth/google/redirect").await.assert_redirect();
    social.assert_redirected(Provider::GOOGLE);

    let callback = app.get("/auth/google/callback").await;
    callback.assert_redirect_to("/portail");

    app.get("/portail")
        .with_cookies_from(&callback)
        .await
        .assert_ok();

    app.assert_database_has(
        "users",
        json!({ "email": "koffi@example.test", "provider_id": "google-sub-42" }),
    )
    .await;

    let _denied = social::fake().denied(Provider::GOOGLE);
    app.get("/auth/google/callback")
        .await
        .assert_redirect_to("/auth");

    Ok(())
}

#[laravel::test]
async fn signed_client_link_claim_covers_all_five_cases(
    app: Application,
) -> laravel::Result<()> {
    // 1. New unlinked client record + 1 appointment -> succeeds and links profile_id.
    let user_a = User::factory().clinic_client().create().await?;
    let client_a = Client::factory().create().await?;
    let client_a_id = client_a.id;
    let appt_a = Appointment::factory()
        .state(move |a, _| a.client_id(Some(client_a_id)))
        .create()
        .await?;
    let token_a = issue_client_link_token(client_a.id, appt_a.id)?;

    app.post("/auth/claim-link")
        .acting_as(&user_a)
        .json(json!({
            "token": token_a,
            "full_name": "Koumba Claire",
            "phone": "+241 07 12 34 56"
        }))
        .await
        .assert_ok()
        .assert_json(json!({ "ok": true }));

    let linked = Client::find_or_fail(client_a.id).await?;
    assert_eq!(linked.profile_id, Some(user_a.id));
    let linked_profile = user_a.clinic_profile().await?.expect("profile");
    assert_eq!(linked_profile.phone.as_deref(), Some("+241 07 12 34 56"));

    // 2. Already-linked client record cannot be re-claimed by another user.
    let user_b = User::factory().clinic_client().create().await?;
    let retry_token = issue_client_link_token(client_a.id, appt_a.id)?;
    app.post("/auth/claim-link")
        .acting_as(&user_b)
        .json(json!({ "token": retry_token }))
        .await
        .assert_status(400)
        .assert_json(json!({ "ok": false, "reason": "INVALID_TOKEN" }));

    // 3. Existing unlinked client with clinic history (invoice) is blocked from automatic linking.
    let client_hist = Client::factory().create().await?;
    let client_hist_id = client_hist.id;
    let appt_hist = Appointment::factory()
        .state(move |a, _| a.client_id(Some(client_hist_id)))
        .create()
        .await?;
    let _inv = Invoice::factory()
        .state(move |i, _| i.client_id(Some(client_hist_id)))
        .create()
        .await?;
    let hist_token = issue_client_link_token(client_hist.id, appt_hist.id)?;

    app.post("/auth/claim-link")
        .acting_as(&user_b)
        .json(json!({ "token": hist_token }))
        .await
        .assert_status(400)
        .assert_json(json!({ "ok": false, "reason": "INVALID_TOKEN" }));

    // 4. Invalid or expired token returns 400 INVALID_TOKEN.
    app.post("/auth/claim-link")
        .acting_as(&user_b)
        .json(json!({ "token": "tampered-invalid-token-value" }))
        .await
        .assert_status(400)
        .assert_json(json!({ "ok": false, "reason": "INVALID_TOKEN" }));

    // 5. Deactivated account is blocked by require_active_user middleware.
    let deactivated = User::factory().deactivated().create().await?;
    let client_c = Client::factory().create().await?;
    let client_c_id = client_c.id;
    let appt_c = Appointment::factory()
        .state(move |a, _| a.client_id(Some(client_c_id)))
        .create()
        .await?;
    let token_c = issue_client_link_token(client_c.id, appt_c.id)?;

    app.post("/auth/claim-link")
        .acting_as(&deactivated)
        .json(json!({ "token": token_c }))
        .await
        .assert_forbidden();

    Ok(())
}
