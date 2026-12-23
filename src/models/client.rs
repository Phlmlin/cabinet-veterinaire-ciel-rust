use laravel::auth::{Access, policy};
use laravel::model::{BelongsTo, Faker, HasMany, IntoCreate, create, factory, model};
use laravel::prelude::*;
use laravel::str::Uuid;
use laravel::time::Timestamp;
use serde::{Deserialize, Serialize};

use crate::models::{Animal, Appointment, Invoice, Profile, User};

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum ContractType {
    Aucun,
    Ferme,
    Particulier,
    Toilettage,
}

#[model]
pub struct Client {
    pub id: Uuid,
    pub full_name: String,
    pub phone: String,
    pub quartier: Option<String>,
    pub email: Option<String>,
    pub address: Option<String>,
    #[default]
    pub contract_type: ContractType,
    pub notes: Option<String>,
    pub profile_id: Option<Uuid>,
    #[default]
    pub is_demo: bool,
    #[default]
    pub created_at: Timestamp,

    #[belongs_to(foreign_key = "profile_id")]
    pub profile: BelongsTo<Option<Profile>>,
    #[has_many]
    pub animals: HasMany<Animal>,
    #[has_many]
    pub appointments: HasMany<Appointment>,
    #[has_many]
    pub invoices: HasMany<Invoice>,
}

pub struct ClientPolicy;

#[policy]
impl ClientPolicy {
    pub async fn view_any(user: &User) -> laravel::Result<bool> {
        user.is_staff().await
    }

    pub async fn view(user: &User, client: &Client) -> laravel::Result<Access> {
        if !user.is_active().await? {
            return Ok(Access::deny("Compte désactivé."));
        }
        if user.is_staff().await? || client.profile_id == Some(user.id) {
            Ok(Access::allow())
        } else {
            Ok(Access::deny_as_not_found())
        }
    }

    pub async fn create(user: &User) -> laravel::Result<bool> {
        user.is_staff().await
    }

    pub async fn update(user: &User) -> laravel::Result<bool> {
        user.is_staff().await
    }

    pub async fn delete(user: &User) -> laravel::Result<bool> {
        user.is_admin().await
    }
}

#[factory(Client)]
pub struct ClientFactory;

impl ClientFactory {
    fn definition(fake: &mut Faker) -> impl IntoCreate<Client> {
        create!(Client {
            full_name: fake.name(),
            phone: "+241 07 71 72 909",
        })
    }
}

#[model(table = "contract_requests")]
pub struct ContractRequest {
    pub id: Uuid,
    #[default]
    pub request_no: Option<String>,
    pub contract_type: ContractType,
    pub full_name: String,
    pub phone: String,
    pub quartier: Option<String>,
    pub message: Option<String>,
    #[default]
    pub status: String,
    pub client_id: Option<Uuid>,
    #[default]
    pub created_at: Timestamp,

    #[belongs_to]
    pub client: BelongsTo<Option<Client>>,
}
