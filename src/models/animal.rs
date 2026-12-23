use laravel::auth::{Access, policy};
use laravel::model::{BelongsTo, Faker, HasMany, IntoCreate, create, factory, model};
use laravel::numeric::Decimal;
use laravel::str::Uuid;
use laravel::time::Timestamp;
use laravel::time::civil::Date;

use crate::models::{Client, Consultation, Prescription, User, Vaccination};

#[model]
pub struct Animal {
    pub id: Uuid,
    #[default]
    pub record_no: Option<String>,
    pub client_id: Uuid,
    pub name: String,
    pub species: String,
    pub breed: Option<String>,
    pub sex: Option<String>,
    pub birth_date: Option<Date>,
    pub origin: Option<String>,
    pub diet: Option<String>,
    pub weight_kg: Option<Decimal>,
    pub allergies: Option<String>,
    #[default]
    pub created_at: Timestamp,

    #[belongs_to]
    pub client: BelongsTo<Client>,
    #[has_many]
    pub consultations: HasMany<Consultation>,
    #[has_many]
    pub vaccinations: HasMany<Vaccination>,
    #[has_many]
    pub prescriptions: HasMany<Prescription>,
}

pub struct AnimalPolicy;

#[policy]
impl AnimalPolicy {
    pub async fn view_any(user: &User) -> laravel::Result<bool> {
        user.is_staff().await
    }

    pub async fn view(user: &User, animal: &Animal) -> laravel::Result<Access> {
        if !user.is_active().await? {
            return Ok(Access::deny("Compte désactivé."));
        }
        if user.is_staff().await? {
            return Ok(Access::allow());
        }
        let client = Client::find(animal.client_id).await?;
        if client.is_some_and(|c| c.profile_id == Some(user.id)) {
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

#[factory(Animal)]
pub struct AnimalFactory;

impl AnimalFactory {
    fn definition(fake: &mut Faker) -> impl IntoCreate<Animal> {
        create!(Animal {
            client: Client::factory(),
            name: fake.first_name(),
            species: "Chien",
        })
    }
}
