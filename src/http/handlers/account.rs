use laravel::auth::Auth;
use laravel::hash::Password;
use laravel::inertia::{self, Page, props};
use laravel::model::update;
use laravel::prelude::*;
use serde_json::json;

use crate::models::{Profile, User};
use crate::rules::GabonPhone;

#[laravel::input]
#[validate(authenticated)]
pub struct UpdateAccountProfile {
    #[validate(required, min_length(2), max_length(120))]
    pub full_name: String,
    #[validate(GabonPhone)]
    pub phone: Option<String>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct UpdateAccountPassword {
    #[validate(required, current_password)]
    pub current_password: Password,
    #[validate(required, min_length(8), max_length(72), confirmed)]
    pub password: Password,
}

pub async fn show(Authenticated(user): Authenticated<User>) -> laravel::Result<Page> {
    let profile = user.clinic_profile().await?;
    let roles = user.clinic_roles().await?;

    Ok(inertia::render(
        "Account",
        props! {
            account => json!({
                "profile": profile,
                "roles": roles,
            }),
        },
    ))
}

pub async fn update(
    Authenticated(mut user): Authenticated<User>,
    Valid(form): Valid<UpdateAccountProfile>,
) -> laravel::Result<Redirect> {
    let full_name = form.full_name.trim().to_owned();
    let phone = form
        .phone
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_owned);

    let mut profile = Profile::find_or_fail(user.id).await?;
    update!(profile {
        full_name: &full_name,
        phone: phone.as_deref(),
    })
    .await?;

    update!(user { name: &full_name }).await?;

    Ok(Redirect::back().with("status", "Profil mis à jour."))
}

pub async fn update_password(
    auth: Auth<User>,
    Valid(form): Valid<UpdateAccountPassword>,
) -> laravel::Result<Redirect> {
    auth.update_password(&form.password).await?;

    Ok(Redirect::back().with("status", "Mot de passe modifié."))
}
