use laravel::auth::social::Provider;
use laravel::auth::{Access, Authenticatable, MustVerifyEmail, RememberToken, policy};
use laravel::db;
use laravel::hash::PasswordHash;
use laravel::mail::Address;
use laravel::model::{Faker, HasMany, HasOne, IntoCreate, create, factory, model};
use laravel::prelude::*;
use laravel::str::Uuid;
use laravel::time::Timestamp;
use serde::{Deserialize, Serialize};

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum AppRole {
    Admin,
    Secretaire,
    Client,
}

#[model]
#[derive(Authenticatable, MustVerifyEmail)]
pub struct User {
    pub id: Uuid,
    pub name: String,
    pub email: String,
    pub email_verified_at: Option<Timestamp>,
    #[serde(skip)]
    pub password: Option<PasswordHash>,
    #[serde(skip)]
    pub remember_token: Option<RememberToken>,
    pub provider: Option<Provider>,
    pub provider_id: Option<String>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,

    #[has_one(foreign_key = "id", local_key = "id")]
    pub profile: HasOne<Option<Profile>>,
    #[has_many(foreign_key = "user_id", local_key = "id")]
    pub roles: HasMany<UserRole>,
}

impl From<&User> for Address {
    fn from(user: &User) -> Self {
        Address::new(&user.email).with_name(&user.name)
    }
}

impl User {
    pub async fn clinic_profile(&self) -> laravel::Result<Option<Profile>> {
        Profile::find(self.id).await
    }

    pub async fn clinic_roles(&self) -> laravel::Result<Vec<AppRole>> {
        UserRole::query()
            .filter(UserRole::user_id.eq(self.id))
            .pluck(UserRole::role)
            .await
    }

    pub async fn is_active(&self) -> laravel::Result<bool> {
        Ok(self
            .clinic_profile()
            .await?
            .is_some_and(|profile| profile.is_active))
    }

    pub async fn has_role(&self, role: AppRole) -> laravel::Result<bool> {
        Ok(self.clinic_roles().await?.contains(&role))
    }

    pub async fn is_admin(&self) -> laravel::Result<bool> {
        Ok(self.is_active().await? && self.has_role(AppRole::Admin).await?)
    }

    pub async fn is_secretary(&self) -> laravel::Result<bool> {
        Ok(self.is_active().await? && self.has_role(AppRole::Secretaire).await?)
    }

    pub async fn is_staff(&self) -> laravel::Result<bool> {
        if !self.is_active().await? {
            return Ok(false);
        }
        let roles = self.clinic_roles().await?;
        Ok(roles.contains(&AppRole::Admin) || roles.contains(&AppRole::Secretaire))
    }

    pub async fn ensure_clinic_profile(&self) -> laravel::Result<()> {
        let id = self.id;
        db::query!("SELECT public.ensure_clinic_profile_for({id})")
            .select_one()
            .await?;
        Ok(())
    }
}

#[model(table = "profiles")]
pub struct Profile {
    pub id: Uuid,
    #[default]
    pub full_name: String,
    pub email: Option<String>,
    pub phone: Option<String>,
    #[default]
    pub is_active: bool,
    #[default]
    pub created_at: Timestamp,

    #[has_many(foreign_key = "user_id", local_key = "id")]
    pub user_roles: HasMany<UserRole>,
}

#[model(table = "user_roles")]
pub struct UserRole {
    pub id: Uuid,
    pub user_id: Uuid,
    pub role: AppRole,
    #[default]
    pub created_at: Timestamp,
}

pub struct UserPolicy;

#[policy]
impl UserPolicy {
    pub async fn access_backoffice(user: &User) -> laravel::Result<Access> {
        if !user.has_verified_email() || !user.is_active().await? {
            return Ok(Access::deny("Compte désactivé ou non vérifié."));
        }
        if user.is_staff().await? {
            Ok(Access::allow())
        } else {
            Ok(Access::deny("Accès réservé au personnel du cabinet."))
        }
    }

    pub async fn access_portal(user: &User) -> laravel::Result<Access> {
        if !user.has_verified_email() || !user.is_active().await? {
            return Ok(Access::deny("Compte désactivé ou non vérifié."));
        }
        Ok(Access::allow())
    }

    pub async fn manage_team(user: &User) -> laravel::Result<Access> {
        if user.is_admin().await? {
            Ok(Access::allow())
        } else {
            Ok(Access::deny("Accès réservé à l'administrateur."))
        }
    }

    pub async fn view_audit(user: &User) -> laravel::Result<Access> {
        if user.is_admin().await? {
            Ok(Access::allow())
        } else {
            Ok(Access::deny("Accès réservé à l'administrateur."))
        }
    }

    pub async fn manage_settings(user: &User) -> laravel::Result<Access> {
        if user.is_admin().await? {
            Ok(Access::allow())
        } else {
            Ok(Access::deny("Accès réservé à l'administrateur."))
        }
    }
}

#[factory(User)]
pub struct UserFactory;

impl UserFactory {
    fn definition(fake: &mut Faker) -> impl IntoCreate<User> {
        create!(User {
            name: fake.name(),
            email: fake.unique().email(),
            email_verified_at: laravel::now(),
            password: "password",
        })
    }

    pub fn unverified(self) -> Self {
        self.state(|user, _| user.email_verified_at(None::<Timestamp>))
    }

    pub fn clinic_client(self) -> Self {
        self.with_clinic_role(AppRole::Client, true)
    }

    pub fn secretary(self) -> Self {
        self.with_clinic_role(AppRole::Secretaire, true)
    }

    pub fn admin(self) -> Self {
        self.with_clinic_role(AppRole::Admin, true)
    }

    pub fn deactivated(self) -> Self {
        self.with_clinic_role(AppRole::Client, false)
    }

    pub fn with_clinic_role(self, role: AppRole, active: bool) -> Self {
        self.after_creating(move |user| async move {
            user.ensure_clinic_profile().await?;
            let id = user.id;
            let role_str = match role {
                AppRole::Admin => "admin",
                AppRole::Secretaire => "secretaire",
                AppRole::Client => "client",
            };
            if role != AppRole::Client {
                db::query!(
                    "UPDATE public.user_roles SET role = {role_str}::public.app_role WHERE user_id = {id}"
                )
                .update()
                .await?;
            }
            if !active {
                db::query!("UPDATE public.profiles SET is_active = false WHERE id = {id}")
                    .update()
                    .await?;
            }
            Ok(())
        })
    }
}
