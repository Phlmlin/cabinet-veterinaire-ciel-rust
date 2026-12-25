use laravel::db;
use laravel::hash::{self, Password};
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use laravel::str::Uuid;
use laravel::validation::invalid;
use serde::{Deserialize, Serialize};
use serde_json::json;

use crate::models::{AppRole, Profile, User, UserPolicy, UserRole, staff_locations};
use crate::rules::GabonPhone;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum StaffRole {
    Admin,
    Secretaire,
}

impl StaffRole {
    fn as_str(self) -> &'static str {
        match self {
            Self::Admin => "admin",
            Self::Secretaire => "secretaire",
        }
    }
}

#[laravel::input]
#[validate(authorize(UserPolicy::manage_team))]
pub struct CreateStaffMember {
    #[validate(required, min_length(2), max_length(120))]
    pub full_name: String,
    #[transform(lowercase)]
    #[validate(required, email, max_length(160), unique(User::email))]
    pub email: String,
    #[validate(max_length(40), GabonPhone)]
    pub phone: Option<String>,
    #[validate(required, min_length(8), max_length(72))]
    pub password: Password,
    pub role: StaffRole,
    #[serde(default)]
    pub representation_ids: Vec<Uuid>,
}

#[laravel::input]
#[validate(authorize(UserPolicy::manage_team))]
pub struct UpdateStaffRole {
    pub role: StaffRole,
}

#[laravel::input]
#[validate(authorize(UserPolicy::manage_team))]
pub struct UpdateStaffStatus {
    pub is_active: bool,
}

#[laravel::input]
#[validate(authorize(UserPolicy::manage_team))]
pub struct SetStaffPassword {
    #[validate(required, min_length(8), max_length(72))]
    pub password: Password,
}

pub async fn index(Authenticated(user): Authenticated<User>) -> laravel::Result<Page> {
    user.authorize(UserPolicy::manage_team, ()).await?;

    let profiles = Profile::query().order_by(Profile::created_at).get().await?;
    let roles = UserRole::all().await?;
    let locations = staff_locations(&user, true).await?;
    let assignments = db::query!("SELECT user_id, representation_id FROM public.representation_staff")
        .select()
        .await?;
    let mut assigned_by_user: std::collections::HashMap<Uuid, Vec<Uuid>> = std::collections::HashMap::new();
    for row in assignments {
        let uid: Uuid = row.try_get("user_id")?;
        let rid: Uuid = row.try_get("representation_id")?;
        assigned_by_user.entry(uid).or_default().push(rid);
    }

    let members: Vec<_> = profiles
        .into_iter()
        .filter_map(|profile| {
            let user_roles: Vec<AppRole> = roles
                .iter()
                .filter(|r| r.user_id == profile.id)
                .map(|r| r.role)
                .collect();
            let is_staff = user_roles
                .iter()
                .any(|r| matches!(r, AppRole::Admin | AppRole::Secretaire));
            if is_staff {
                let representation_ids = assigned_by_user.remove(&profile.id).unwrap_or_default();
                Some(json!({
                    "id": profile.id,
                    "full_name": profile.full_name,
                    "email": profile.email,
                    "phone": profile.phone,
                    "is_active": profile.is_active,
                    "roles": user_roles,
                    "representation_ids": representation_ids,
                }))
            } else {
                None
            }
        })
        .collect();

    Ok(inertia::render("Team", props! { members, locations }))
}

pub async fn store(
    Authenticated(actor): Authenticated<User>,
    Valid(form): Valid<CreateStaffMember>,
) -> laravel::Result<Redirect> {
    actor.authorize(UserPolicy::manage_team, ()).await?;

    let uid = laravel::str::uuid7();
    let actor_id = actor.id.to_string();
    let full_name = form.full_name.trim().to_owned();
    let email = form.email.trim().to_lowercase();
    let phone = form
        .phone
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_owned);
    let role_str = form.role.as_str();
    let hash = hash::make(&form.password).await?.0;
    let selected_locations: Vec<Uuid> = if form.role == StaffRole::Secretaire {
        let mut unique = form.representation_ids;
        unique.sort();
        unique.dedup();
        unique
    } else {
        Vec::new()
    };

    let known = staff_locations(&actor, true).await?;
    if form.role == StaffRole::Secretaire && known.len() > 1 && selected_locations.is_empty() {
        invalid!(representation_ids => "Affectez au moins un cabinet à cette secrétaire.");
    }
    if !selected_locations.is_empty() && selected_locations.iter().any(|id| !known.iter().any(|l| l.id == *id)) {
        invalid!(representation_ids => "Cabinet invalide.");
    }

    db::transaction(async |tx| {
        db::query!(tx, "SELECT set_config('app.user_id', {actor_id}, true)")
            .select_one()
            .await?;
        db::query!(
            tx,
            "SELECT clinic_private.create_staff({uid}, {full_name}, {email}, {phone}, {role_str}::public.app_role, {hash})"
        )
        .select_one()
        .await?;
        if !selected_locations.is_empty() {
            // Override the single-branch auto-assignment trigger when explicit branches are chosen.
            db::query!(tx, "DELETE FROM public.representation_staff WHERE user_id = {uid}")
                .delete()
                .await?;
            for rid in selected_locations {
                db::query!(
                    tx,
                    "INSERT INTO public.representation_staff (user_id, representation_id)
                     VALUES ({uid}, {rid}) ON CONFLICT DO NOTHING"
                )
                .insert()
                .await?;
            }
        }
        Ok(())
    })
    .await?;

    Ok(Redirect::back().with("status", "Membre créé."))
}

pub async fn update_role(
    Authenticated(actor): Authenticated<User>,
    Params(member_id): Params<Uuid>,
    Valid(form): Valid<UpdateStaffRole>,
) -> laravel::Result<Redirect> {
    actor.authorize(UserPolicy::manage_team, ()).await?;

    let _profile = Profile::find_or_fail(member_id).await?;
    let actor_id = actor.id.to_string();
    let role_str = form.role.as_str();

    let result = db::transaction(async |tx| {
        db::query!(tx, "SELECT set_config('app.user_id', {actor_id}, true)")
            .select_one()
            .await?;
        db::query!(tx, "DELETE FROM public.user_roles WHERE user_id = {member_id}")
            .delete()
            .await?;
        db::query!(
            tx,
            "INSERT INTO public.user_roles (user_id, role) VALUES ({member_id}, {role_str}::public.app_role)"
        )
        .insert()
        .await?;
        Ok(())
    })
    .await;

    if let Err(err) = result {
        if err.to_string().contains("dernier administrateur") {
            invalid!(role => "Impossible de retirer le rôle du dernier administrateur actif.");
        }
        return Err(err);
    }

    Ok(Redirect::back().with("status", "Rôle mis à jour."))
}

pub async fn update_status(
    Authenticated(actor): Authenticated<User>,
    Params(member_id): Params<Uuid>,
    Valid(form): Valid<UpdateStaffStatus>,
) -> laravel::Result<Redirect> {
    actor.authorize(UserPolicy::manage_team, ()).await?;

    let _profile = Profile::find_or_fail(member_id).await?;
    let actor_id = actor.id.to_string();
    let active = form.is_active;

    let result = db::transaction(async |tx| {
        db::query!(tx, "SELECT set_config('app.user_id', {actor_id}, true)")
            .select_one()
            .await?;
        db::query!(
            tx,
            "UPDATE public.profiles SET is_active = {active} WHERE id = {member_id}"
        )
        .update()
        .await?;
        if !active {
            db::query!(tx, "DELETE FROM public.sessions WHERE user_id = {member_id}")
                .delete()
                .await?;
        }
        Ok(())
    })
    .await;

    if let Err(err) = result {
        if err.to_string().contains("dernier administrateur") {
            invalid!(is_active => "Impossible de désactiver le dernier administrateur actif.");
        }
        return Err(err);
    }

    Ok(Redirect::back().with("status", "Compte mis à jour."))
}

pub async fn update_password(
    Authenticated(actor): Authenticated<User>,
    Params(member_id): Params<Uuid>,
    Valid(form): Valid<SetStaffPassword>,
) -> laravel::Result<Redirect> {
    actor.authorize(UserPolicy::manage_team, ()).await?;

    let _profile = Profile::find_or_fail(member_id).await?;
    let actor_id = actor.id.to_string();
    let hash = hash::make(&form.password).await?.0;

    db::transaction(async |tx| {
        db::query!(tx, "SELECT set_config('app.user_id', {actor_id}, true)")
            .select_one()
            .await?;
        db::query!(tx, "SELECT clinic_private.set_password({member_id}, {hash})")
            .select_one()
            .await?;
        Ok(())
    })
    .await?;

    Ok(Redirect::back().with("status", "Mot de passe défini."))
}
