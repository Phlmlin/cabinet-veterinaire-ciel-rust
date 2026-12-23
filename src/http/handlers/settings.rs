use std::collections::HashMap;

use laravel::db;
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use laravel::validation::{ValidRequest, invalid};
use serde_json::json;

use crate::http::handlers::public::is_plausible_email;
use crate::models::{PUBLIC_CLINIC_DEFAULTS, Setting, User, UserPolicy, public_clinic_info};

const MAX_LOGO_BYTES: usize = 300 * 1024;
const MAX_LOGO_DATA_URL_LEN: usize = 420 * 1024;

#[laravel::input]
#[validate(authorize(UserPolicy::manage_settings))]
pub struct UpdateClinicSettingsForm {
    #[validate(max_length(120))]
    pub clinic_name: Option<String>,
    #[validate(max_length(240))]
    pub clinic_address: Option<String>,
    #[validate(max_length(240))]
    pub clinic_landmark: Option<String>,
    #[validate(max_length(120))]
    pub clinic_city: Option<String>,
    #[validate(max_length(40))]
    pub clinic_phone: Option<String>,
    #[validate(max_length(40))]
    pub clinic_phone2: Option<String>,
    #[validate(max_length(120))]
    pub clinic_vet: Option<String>,
    #[validate(max_length(160))]
    pub clinic_email: Option<String>,
    #[validate(max_length(500))]
    pub clinic_tagline: Option<String>,
    pub clinic_logo_url: Option<String>,
}

#[laravel::input]
#[validate(authorize(UserPolicy::manage_settings))]
pub struct ResetDemoForm {
    #[validate(max_length(500))]
    pub reason: Option<String>,
}

#[laravel::input]
#[validate(authorize(UserPolicy::manage_settings))]
pub struct ResetAllForm {
    #[validate(required, min_length(2), max_length(500))]
    pub reason: String,
    #[validate(required)]
    pub confirm: String,
}

fn base64_encode(input: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(input.len().div_ceil(3) * 4);
    for chunk in input.chunks(3) {
        let b0 = chunk[0];
        let b1 = *chunk.get(1).unwrap_or(&0);
        let b2 = *chunk.get(2).unwrap_or(&0);
        out.push(TABLE[(b0 >> 2) as usize] as char);
        out.push(TABLE[(((b0 & 0x03) << 4) | (b1 >> 4)) as usize] as char);
        if chunk.len() > 1 {
            out.push(TABLE[(((b1 & 0x0F) << 2) | (b2 >> 6)) as usize] as char);
        } else {
            out.push('=');
        }
        if chunk.len() > 2 {
            out.push(TABLE[(b2 & 0x3F) as usize] as char);
        } else {
            out.push('=');
        }
    }
    out
}

pub async fn show(Authenticated(user): Authenticated<User>) -> laravel::Result<Page> {
    user.authorize(UserPolicy::manage_settings, ()).await?;

    let settings = public_clinic_info().await?;
    let extra: HashMap<String, Option<String>> = Setting::all()
        .await?
        .into_iter()
        .map(|s| (s.key, s.value))
        .collect();

    Ok(inertia::render(
        "Settings",
        props! {
            settings => settings,
            defaults => PUBLIC_CLINIC_DEFAULTS.iter().cloned().collect::<HashMap<_, _>>(),
            meta => json!({
                "demo_data_cleared": extra.get("demo_data_cleared").and_then(|v| v.as_deref()) == Some("1"),
                "cash_last_reset_at": extra.get("cash_last_reset_at").and_then(|v| v.as_deref()),
            }),
        },
    ))
}

pub async fn update(
    Authenticated(user): Authenticated<User>,
    input: ValidRequest<UpdateClinicSettingsForm>,
) -> laravel::Result<Response> {
    user.authorize(UserPolicy::manage_settings, ()).await?;
    let (form, request) = input.into_parts();

    if let Some(ref email) = form.clinic_email {
        let e = email.trim();
        if !e.is_empty() && !is_plausible_email(e) {
            invalid!(clinic_email => "Adresse e-mail invalide.");
        }
    }
    if let Some(ref logo) = form.clinic_logo_url
        && logo.len() > MAX_LOGO_DATA_URL_LEN
    {
        invalid!(clinic_logo_url => "Le logo doit peser moins de 300 Ko.");
    }

    let pairs: [(&str, Option<String>); 10] = [
        ("clinic_name", form.clinic_name),
        ("clinic_address", form.clinic_address),
        ("clinic_landmark", form.clinic_landmark),
        ("clinic_city", form.clinic_city),
        ("clinic_phone", form.clinic_phone),
        ("clinic_phone2", form.clinic_phone2),
        ("clinic_vet", form.clinic_vet),
        ("clinic_email", form.clinic_email),
        ("clinic_tagline", form.clinic_tagline),
        ("clinic_logo_url", form.clinic_logo_url),
    ];

    db::transaction(async |tx| {
        for (key, value_opt) in pairs {
            if let Some(val) = value_opt {
                let clean = val.trim().to_owned();
                db::query!(
                    tx,
                    "INSERT INTO public.settings(key, value) VALUES ({key}, {clean})
                     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value"
                )
                .statement()
                .await?;
            }
        }
        Ok(())
    })
    .await?;

    let updated = public_clinic_info().await?;

    if request.wants_json() {
        Ok(Json(json!({ "ok": true, "settings": updated })).into_response())
    } else {
        Ok(Redirect::back()
            .with("status", "Paramètres enregistrés.")
            .into_response())
    }
}

pub async fn upload_logo(
    Authenticated(user): Authenticated<User>,
    request: Request,
) -> laravel::Result<Response> {
    user.authorize(UserPolicy::manage_settings, ()).await?;

    let content_type = request
        .header("content-type")
        .unwrap_or("")
        .split(';')
        .next()
        .unwrap_or("")
        .trim()
        .to_owned();

    if !matches!(
        content_type.as_str(),
        "image/png" | "image/jpeg" | "image/webp" | "image/svg+xml"
    ) {
        return Err(laravel::abort(415));
    }

    let bytes = request.content().or_abort(400)?;
    if bytes.is_empty() || bytes.len() > MAX_LOGO_BYTES {
        return Err(laravel::abort(413));
    }

    let data_url = format!("data:{content_type};base64,{}", base64_encode(bytes));
    db::query!(
        "INSERT INTO public.settings(key, value) VALUES ('clinic_logo_url', {data_url})
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value"
    )
    .statement()
    .await?;

    if request.wants_json() {
        Ok(Json(json!({ "ok": true, "clinic_logo_url": data_url })).into_response())
    } else {
        Ok(Redirect::back()
            .with("status", "Logo enregistré.")
            .into_response())
    }
}

pub async fn reset_demo(
    Authenticated(user): Authenticated<User>,
    input: ValidRequest<ResetDemoForm>,
) -> laravel::Result<Response> {
    user.authorize(UserPolicy::manage_settings, ()).await?;
    let (_form, request) = input.into_parts();

    let actor_id = user.id.to_string();
    db::transaction(async |tx| {
        db::query!(tx, "SELECT set_config('app.user_id', {actor_id}, true)")
            .select_one()
            .await?;
        db::query!(tx, "SELECT public.purge_demo_data()")
            .select_one()
            .await?;
        Ok(())
    })
    .await?;

    if request.wants_json() {
        Ok(Json(json!({ "ok": true })).into_response())
    } else {
        Ok(Redirect::back()
            .with("status", "Données de démonstration supprimées.")
            .into_response())
    }
}

pub async fn reset_all(
    Authenticated(user): Authenticated<User>,
    input: ValidRequest<ResetAllForm>,
) -> laravel::Result<Response> {
    user.authorize(UserPolicy::manage_settings, ()).await?;
    let (form, request) = input.into_parts();

    if form.confirm.trim().to_uppercase() != "REINITIALISER" {
        invalid!(confirm => "Tapez REINITIALISER pour confirmer.");
    }

    let actor_id = user.id.to_string();
    let reason = form.reason.trim().to_owned();
    let res = db::transaction(async |tx| {
        db::query!(tx, "SELECT set_config('app.user_id', {actor_id}, true)")
            .select_one()
            .await?;
        let summary = db::query!(tx, "SELECT public.reset_all_data({reason}) AS summary")
            .scalar::<serde_json::Value>()
            .await?
            .unwrap_or(json!({}));

        if let Some(paths) = summary.get("file_paths").and_then(|v| v.as_array()) {
            let paths: Vec<String> = paths
                .iter()
                .filter_map(|p| p.as_str().map(str::to_owned))
                .collect();
            if !paths.is_empty() {
                db::query!(
                    tx,
                    "DELETE FROM clinic_private.contract_files WHERE path IN ({...paths})"
                )
                .delete()
                .await?;
            }
        }

        Ok(summary)
    })
    .await?;

    if request.wants_json() {
        Ok(Json(json!({ "ok": true, "summary": res })).into_response())
    } else {
        Ok(Redirect::back()
            .with("status", "Toutes les données ont été remises à zéro.")
            .into_response())
    }
}
