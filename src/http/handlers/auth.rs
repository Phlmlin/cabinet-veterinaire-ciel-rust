use laravel::auth::social::{self, Provider};
use laravel::auth::{Auth, EmailVerification, InvalidVerificationLink, MustVerifyEmail};
use laravel::url::InvalidSignature;
use laravel::cache;
use laravel::crypt;
use laravel::db;
use laravel::hash::{self, Password, PasswordHash};
use laravel::inertia::{self, Inertia, Page, props};
use laravel::mail;
use laravel::model::{create, update};
use laravel::prelude::*;
use laravel::rate_limit::{self, Limit};
use laravel::str::Uuid;
use laravel::validation::{ValidRequest, invalid};
use serde::{Deserialize, Serialize};
use serde_json::json;

use crate::http::handlers::portal;
use crate::mail::{PasswordResetCodeMail, VerificationCodeMail};
use crate::models::User;

#[derive(Serialize, Deserialize)]
struct CachedOtp {
    hash: String,
}

#[derive(Serialize, Deserialize)]
pub struct PendingClientLink {
    pub client_id: Uuid,
    pub appointment_id: Uuid,
    pub expires_at: i64,
}

#[laravel::input]
#[validate(anyone)]
pub struct LoginForm {
    #[transform(lowercase)]
    #[validate(required, email)]
    pub email: String,
    #[validate(required)]
    pub password: Password,
    #[serde(default)]
    pub remember: bool,
    pub link_token: Option<String>,
}

#[laravel::input]
#[validate(anyone)]
pub struct SignUpForm {
    #[validate(required, min_length(2), max_length(120))]
    pub name: String,
    #[transform(lowercase)]
    #[validate(required, email, max_length(160), unique(User::email))]
    pub email: String,
    #[validate(required, min_length(8), max_length(72))]
    pub password: Password,
}

#[laravel::input]
#[validate(anyone)]
pub struct VerifyEmailForm {
    #[transform(lowercase)]
    #[validate(required, email)]
    pub email: String,
    #[validate(required, min_length(6), max_length(12))]
    pub code: String,
    pub link_token: Option<String>,
}

#[laravel::input]
#[validate(anyone)]
pub struct ResendVerificationForm {
    #[transform(lowercase)]
    #[validate(required, email)]
    pub email: String,
}

#[laravel::input]
#[validate(anyone)]
pub struct ForgotPasswordForm {
    #[transform(lowercase)]
    #[validate(required, email)]
    pub email: String,
}

#[laravel::input]
#[validate(anyone)]
pub struct ResetPasswordForm {
    #[transform(lowercase)]
    #[validate(required, email)]
    pub email: String,
    #[validate(required, min_length(6), max_length(12))]
    pub code: String,
    #[validate(required, min_length(8), max_length(72))]
    pub password: Password,
}

#[laravel::input]
#[validate(authenticated)]
pub struct ClaimLinkForm {
    #[validate(required, min_length(10), max_length(1000))]
    pub token: String,
    #[validate(max_length(120))]
    pub full_name: Option<String>,
    #[validate(max_length(30))]
    pub phone: Option<String>,
}

#[laravel::auth::page(login)]
pub async fn show_login() -> Page {
    inertia::render("Auth", props! {})
}

pub async fn login(auth: Auth<User>, input: ValidRequest<LoginForm>) -> laravel::Result<Response> {
    let (form, request) = input.into_parts();
    let limit = Limit::per_minute(10);
    let key = format!("login:{}|{}", form.email, request.ip());

    rate_limit::check(&key, limit).await??;

    let Some(user) = auth.validate(&form.email, &form.password).await? else {
        rate_limit::hit(&key, limit).await?;
        invalid!(email => "E-mail ou mot de passe incorrect.");
    };

    rate_limit::clear(&key).await?;

    if !user.has_verified_email() {
        issue_verification_code(&user).await?;
        if let Ok(session) = request.session() {
            session.put("pending_verification_email", &user.email);
        }
        return if request.wants_json() {
            Ok((
                StatusCode::FORBIDDEN,
                Json(json!({ "code": "EMAIL_NOT_VERIFIED", "email": user.email })),
            )
                .into_response())
        } else {
            Ok(Redirect::to("/verifier-email").into_response())
        };
    }

    user.ensure_clinic_profile().await?;

    if !user.is_active().await? {
        return if request.wants_json() {
            Ok((
                StatusCode::FORBIDDEN,
                Json(json!({ "code": "ACCOUNT_DISABLED" })),
            )
                .into_response())
        } else {
            invalid!(email => "Ce compte a été désactivé.");
        };
    }

    auth.login(&user).remember(form.remember).await?;

    if let Some(token) = form.link_token.as_deref() {
        let _ = claim_client_link_token(user.id, token, None, None).await;
    }

    if user.is_staff().await? {
        Ok(Redirect::intended(portal::dashboard, ()).into_response())
    } else {
        Ok(Redirect::intended(portal::portal, ()).into_response())
    }
}

pub async fn register(
    session: Session,
    Valid(form): Valid<SignUpForm>,
) -> laravel::Result<Redirect> {
    let user = create!(User {
        name: form.name.trim(),
        email: &form.email,
        password: &form.password,
    })
    .await?;

    issue_verification_code(&user).await?;
    session.put("pending_verification_email", &user.email);

    Ok(Redirect::to("/verifier-email")
        .with("status", "Un code de vérification a été envoyé à votre adresse e-mail."))
}

#[laravel::auth::page(verification_notice)]
pub async fn show_verify_email(session: Session) -> Page {
    let email = session
        .get::<String>("pending_verification_email")
        .unwrap_or_default();
    inertia::render("VerifyEmail", props! { email })
}

pub async fn verify_email(
    auth: Auth<User>,
    session: Session,
    Valid(form): Valid<VerifyEmailForm>,
) -> laravel::Result<Response> {
    let Some(mut user) = User::first_where(User::email.eq(&form.email)).await? else {
        invalid!(code => "Code invalide ou expiré.");
    };

    if !user.has_verified_email() {
        let cache_key = verification_cache_key(&form.email);
        let Some(cached): Option<CachedOtp> = cache::get(&cache_key).await? else {
            invalid!(code => "Code invalide ou expiré.");
        };

        if !hash::check(form.code.trim(), &PasswordHash::from(cached.hash)).await {
            invalid!(code => "Code invalide ou expiré.");
        }

        let now = laravel::now();
        update!(user { email_verified_at: Some(now) }).await?;
        cache::forget(&cache_key).await?;
    }

    user.ensure_clinic_profile().await?;
    session.forget("pending_verification_email");

    if !user.is_active().await? {
        return Ok(Redirect::to("/auth")
            .with("status", "Ce compte a été désactivé.")
            .into_response());
    }

    auth.login(&user).await?;

    if let Some(token) = form.link_token.as_deref() {
        let _ = claim_client_link_token(user.id, token, None, None).await;
    }

    let destination = if user.is_staff().await? {
        "/tableau-de-bord"
    } else {
        "/portail"
    };

    Ok(Redirect::to(destination).into_response())
}

pub async fn resend_verification(
    Valid(form): Valid<ResendVerificationForm>,
) -> laravel::Result<Redirect> {
    if let Some(user) = User::first_where(User::email.eq(&form.email)).await?
        && !user.has_verified_email()
    {
        issue_verification_code(&user).await?;
    }

    Ok(Redirect::back().with("status", "Nouveau code envoyé."))
}

pub async fn forgot_password(
    Valid(form): Valid<ForgotPasswordForm>,
) -> laravel::Result<Redirect> {
    if let Some(user) = User::first_where(User::email.eq(&form.email)).await? {
        let code = generate_otp_code();
        let hash = hash::make(&code).await?;
        cache::put(
            &reset_cache_key(&user.email),
            CachedOtp {
                hash: hash.0,
            },
            60.minutes(),
        )
        .await?;

        mail::to(&user)
            .queue(PasswordResetCodeMail {
                name: user.name.clone(),
                code,
            })
            .await?;
    }

    Ok(Redirect::to("/reinitialiser-mot-de-passe").with(
        "status",
        "Si cette adresse possède un compte, un code de réinitialisation a été envoyé.",
    ))
}

pub async fn show_reset_password() -> Page {
    inertia::render("ResetPassword", props! {})
}

#[laravel::auth::page(verify_email)]
pub async fn verify_email_link(verification: EmailVerification<User>) -> laravel::Result<Redirect> {
    let user = match verification.verify().await {
        Ok(user) => user,
        Err(error) => {
            if error.is::<InvalidSignature>() || error.is::<InvalidVerificationLink>() {
                return Ok(Redirect::to("/verifier-email")
                    .with("status", "Lien de vérification invalide ou expiré."));
            }
            return Err(error);
        }
    };

    user.ensure_clinic_profile().await?;

    let destination = if user.is_staff().await? {
        "/tableau-de-bord"
    } else {
        "/portail"
    };

    Ok(Redirect::to(destination))
}

pub async fn reset_password(
    Valid(form): Valid<ResetPasswordForm>,
) -> laravel::Result<Redirect> {
    let cache_key = reset_cache_key(&form.email);
    let Some(cached): Option<CachedOtp> = cache::get(&cache_key).await? else {
        invalid!(code => "Code invalide ou expiré. Vérifiez le code reçu par e-mail.");
    };

    if !hash::check(form.code.trim(), &PasswordHash::from(cached.hash)).await {
        invalid!(code => "Code invalide ou expiré. Vérifiez le code reçu par e-mail.");
    }

    let Some(mut user) = User::first_where(User::email.eq(&form.email)).await? else {
        invalid!(code => "Code invalide ou expiré. Vérifiez le code reçu par e-mail.");
    };

    let user_id = user.id;
    update!(user { password: &form.password }).await?;
    db::query!("DELETE FROM public.sessions WHERE user_id = {user_id}")
        .delete()
        .await?;
    cache::forget(&cache_key).await?;

    Ok(Redirect::to("/auth").with("status", "Mot de passe mis à jour."))
}

pub async fn logout(auth: Auth<User>, inertia: Inertia) -> laravel::Result<Redirect> {
    auth.logout().await?;
    inertia.clear_history();

    Ok(Redirect::to("/"))
}

pub async fn destroy_session(auth: Auth<User>, inertia: Inertia) -> laravel::Result<Json<serde_json::Value>> {
    auth.logout().await?;
    inertia.clear_history();

    Ok(Json(json!({ "ok": true })))
}

pub async fn google_redirect(Params(provider): Params<Provider>) -> laravel::Result<Redirect> {
    if provider != Provider::GOOGLE {
        return Err(laravel::abort(404));
    }
    social::redirect(provider)
}

pub async fn google_callback(
    Params(provider): Params<Provider>,
    auth: Auth<User>,
) -> laravel::Result<Redirect> {
    if provider != Provider::GOOGLE {
        return Err(laravel::abort(404));
    }

    let profile = match social::user(provider).await {
        Ok(profile) => profile,
        Err(social::Error::Denied) => {
            return Ok(Redirect::to("/auth").with("status", "Connexion Google annulée."));
        }
        Err(error) => return Err(error.into()),
    };

    let Some(user) = find_or_create_google_user(&profile).await? else {
        return Ok(Redirect::to("/auth")
            .with("status", "Adresse e-mail Google non vérifiée."));
    };

    user.ensure_clinic_profile().await?;

    if !user.is_active().await? {
        return Ok(Redirect::to("/auth").with("status", "Ce compte a été désactivé."));
    }

    auth.login(&user).remember(true).await?;

    let destination = if user.is_staff().await? {
        "/tableau-de-bord"
    } else {
        "/portail"
    };

    Ok(Redirect::to(destination))
}

pub async fn claim_link(
    Authenticated(user): Authenticated<User>,
    Valid(form): Valid<ClaimLinkForm>,
) -> laravel::Result<Response> {
    let ok = claim_client_link_token(
        user.id,
        &form.token,
        form.full_name.as_deref(),
        form.phone.as_deref(),
    )
    .await?;

    if ok {
        Ok(Json(json!({ "ok": true })).into_response())
    } else {
        Ok((
            StatusCode::BAD_REQUEST,
            Json(json!({ "ok": false, "reason": "INVALID_TOKEN" })),
        )
            .into_response())
    }
}

pub fn issue_client_link_token(
    client_id: Uuid,
    appointment_id: Uuid,
) -> laravel::Result<String> {
    let expires_at = laravel::now().timestamp().as_second() + 24 * 60 * 60;
    crypt::encrypt(PendingClientLink {
        client_id,
        appointment_id,
        expires_at,
    })
}

pub async fn claim_client_link_token(
    user_id: Uuid,
    token: &str,
    full_name: Option<&str>,
    phone: Option<&str>,
) -> laravel::Result<bool> {
    let Ok(payload) = crypt::decrypt::<PendingClientLink>(token) else {
        return Ok(false);
    };

    if payload.expires_at < laravel::now().timestamp().as_second() {
        return Ok(false);
    }

    let Some(user) = User::find(user_id).await? else {
        return Ok(false);
    };
    if !user.has_verified_email() || !user.is_active().await? {
        return Ok(false);
    }

    let appt_id = payload.appointment_id;
    let cid = payload.client_id;

    let appt_client = db::query!(
        "SELECT clinic_private.get_appointment_client_id({appt_id}) AS client_id"
    )
    .scalar::<Option<Uuid>>()
    .await?
    .flatten();

    if appt_client != Some(cid) {
        return Ok(false);
    }

    let allowed = db::query!(
        "SELECT clinic_private.client_link_allowed({cid}) AS allowed"
    )
    .scalar::<bool>()
    .await?
    .unwrap_or(false);

    if !allowed {
        return Ok(false);
    }

    let name_arg = full_name.unwrap_or("").trim().to_owned();
    let phone_arg = phone.unwrap_or("").trim().to_owned();
    db::query!(
        "SELECT clinic_private.claim_client_link({user_id}, {cid}, {name_arg}, {phone_arg})"
    )
    .select_one()
    .await?;

    Ok(true)
}

async fn find_or_create_google_user(profile: &social::User) -> laravel::Result<Option<User>> {
    if let Some(linked) = User::first_where(
        User::provider.eq(&profile.provider) & User::provider_id.eq(&profile.id),
    )
    .await?
    {
        return Ok(Some(linked));
    }

    let Some(raw_email) = profile.verified_email() else {
        return Ok(None);
    };
    let email = raw_email.trim().to_lowercase();

    if let Some(mut existing) = User::first_where(User::email.eq(&email)).await? {
        if existing.email_verified_at.is_none() {
            let now = laravel::now();
            update!(existing {
                password: None::<PasswordHash>,
                email_verified_at: Some(now),
            })
            .await?;
        }
        if existing.provider.is_none() {
            update!(existing {
                provider: Some(&profile.provider),
                provider_id: Some(&profile.id),
            })
            .await?;
        }
        return Ok(Some(existing));
    }

    let display_name = profile
        .name
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or(&email);

    let now = laravel::now();
    let user = create!(User {
        name: display_name,
        email: &email,
        email_verified_at: Some(now),
        provider: Some(&profile.provider),
        provider_id: Some(&profile.id),
    })
    .await?;

    Ok(Some(user))
}

async fn issue_verification_code(user: &User) -> laravel::Result<()> {
    let code = generate_otp_code();
    let hash = hash::make(&code).await?;
    cache::put(
        &verification_cache_key(&user.email),
        CachedOtp {
            hash: hash.0,
        },
        60.minutes(),
    )
    .await?;

    mail::to(user)
        .queue(VerificationCodeMail {
            name: user.name.clone(),
            code,
        })
        .await?;

    Ok(())
}

fn generate_otp_code() -> String {
    format!("{:06}", laravel::str::uuid().as_u128() % 1_000_000)
}

fn verification_cache_key(email: &str) -> String {
    format!("verify_otp:{}", email.trim().to_lowercase())
}

fn reset_cache_key(email: &str) -> String {
    format!("reset_otp:{}", email.trim().to_lowercase())
}
