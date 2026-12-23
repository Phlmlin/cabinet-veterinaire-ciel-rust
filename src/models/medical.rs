use laravel::auth::{Access, policy};
use laravel::model::{BelongsTo, HasMany, model};
use laravel::numeric::Decimal;
use laravel::str::Uuid;
use laravel::time::Timestamp;
use laravel::time::civil::Date;

use crate::models::{Animal, Appointment, Client, Product, Profile, User};

#[model]
pub struct Consultation {
    pub id: Uuid,
    pub animal_id: Uuid,
    pub client_id: Option<Uuid>,
    pub appointment_id: Option<Uuid>,
    #[default]
    pub consult_date: Timestamp,
    pub weight_kg: Option<Decimal>,
    pub temperature_c: Option<Decimal>,
    pub diet: Option<String>,
    pub diagnosis: Option<String>,
    pub treatment: Option<String>,
    pub client_summary: Option<String>,
    pub internal_note: Option<String>,
    pub created_by: Option<Uuid>,
    #[default]
    pub created_at: Timestamp,

    #[belongs_to]
    pub animal: BelongsTo<Animal>,
    #[belongs_to]
    pub client: BelongsTo<Option<Client>>,
    #[belongs_to]
    pub appointment: BelongsTo<Option<Appointment>>,
    #[belongs_to(foreign_key = "created_by")]
    pub author: BelongsTo<Option<Profile>>,
}

#[model]
pub struct Vaccination {
    pub id: Uuid,
    pub animal_id: Uuid,
    pub vaccine: String,
    #[default]
    pub given_on: Date,
    pub next_due: Option<Date>,
    pub notes: Option<String>,
    #[default]
    pub created_at: Timestamp,
    pub consultation_id: Option<Uuid>,

    #[belongs_to]
    pub animal: BelongsTo<Animal>,
    #[belongs_to]
    pub consultation: BelongsTo<Option<Consultation>>,
}

#[model]
pub struct Prescription {
    pub id: Uuid,
    pub animal_id: Uuid,
    pub consultation_id: Option<Uuid>,
    #[default]
    pub content: Option<String>,
    #[default]
    pub validated: bool,
    #[default]
    pub created_at: Timestamp,
    pub created_by: Option<Uuid>,
    #[default]
    pub prescribed_on: Date,

    #[belongs_to]
    pub animal: BelongsTo<Animal>,
    #[belongs_to]
    pub consultation: BelongsTo<Option<Consultation>>,
    #[has_many]
    pub items: HasMany<PrescriptionItem>,
}

#[model(table = "prescription_items")]
pub struct PrescriptionItem {
    pub id: Uuid,
    pub prescription_id: Uuid,
    pub product_id: Option<Uuid>,
    pub medication: String,
    pub dosage: Option<String>,
    pub duration: Option<String>,
    #[default]
    pub quantity: Decimal,
    pub notes: Option<String>,
    #[default]
    pub created_at: Timestamp,

    #[belongs_to]
    pub prescription: BelongsTo<Prescription>,
    #[belongs_to]
    pub product: BelongsTo<Option<Product>>,
}

pub struct ConsultationPolicy;

#[policy]
impl ConsultationPolicy {
    pub async fn view_any(user: &User) -> laravel::Result<bool> {
        user.is_staff().await
    }

    pub async fn view(user: &User, consultation: &Consultation) -> laravel::Result<Access> {
        if !user.is_active().await? {
            return Ok(Access::deny("Compte désactivé."));
        }
        if user.is_staff().await? {
            return Ok(Access::allow());
        }
        let animal = Animal::find(consultation.animal_id).await?;
        let Some(animal) = animal else {
            return Ok(Access::deny_as_not_found());
        };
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
}

pub struct PrescriptionPolicy;

#[policy]
impl PrescriptionPolicy {
    pub async fn view(user: &User, prescription: &Prescription) -> laravel::Result<Access> {
        if !user.is_active().await? {
            return Ok(Access::deny("Compte désactivé."));
        }
        if user.is_staff().await? {
            return Ok(Access::allow());
        }
        if !prescription.validated {
            return Ok(Access::deny_as_not_found());
        }
        let Some(animal) = Animal::find(prescription.animal_id).await? else {
            return Ok(Access::deny_as_not_found());
        };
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
}
