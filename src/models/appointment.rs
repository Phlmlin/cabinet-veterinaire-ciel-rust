use laravel::auth::{Access, policy};
use laravel::model::{BelongsTo, Faker, IntoCreate, create, factory, model};
use laravel::prelude::*;
use laravel::str::Uuid;
use laravel::time::Timestamp;
use laravel::time::civil::{Date, Time};
use serde::{Deserialize, Serialize};

use crate::models::{Animal, Client, Profile, User};

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum AppointmentStatus {
    AConfirmer,
    Confirme,
    Termine,
    Annule,
    Absent,
}

#[model]
pub struct Appointment {
    pub id: Uuid,
    pub client_id: Option<Uuid>,
    pub animal_id: Option<Uuid>,
    pub contact_name: Option<String>,
    pub contact_phone: Option<String>,
    pub quartier: Option<String>,
    pub animal_name: Option<String>,
    pub species: Option<String>,
    pub reason: Option<String>,
    pub scheduled_date: Date,
    #[default]
    pub scheduled_time: Time,
    #[default]
    pub is_emergency: bool,
    #[default]
    pub status: AppointmentStatus,
    pub assigned_to: Option<Uuid>,
    #[default]
    pub source: String,
    pub notes: Option<String>,
    pub cancellation_reason: Option<String>,
    #[default]
    pub created_at: Timestamp,

    #[belongs_to]
    pub client: BelongsTo<Option<Client>>,
    #[belongs_to]
    pub animal: BelongsTo<Option<Animal>>,
    #[belongs_to(foreign_key = "assigned_to")]
    pub assignee: BelongsTo<Option<Profile>>,
}

pub struct AppointmentPolicy;

#[policy]
impl AppointmentPolicy {
    pub async fn view_any(user: &User) -> laravel::Result<bool> {
        user.is_staff().await
    }

    pub async fn view(user: &User, appointment: &Appointment) -> laravel::Result<Access> {
        if !user.is_active().await? {
            return Ok(Access::deny("Compte désactivé."));
        }
        if user.is_staff().await? {
            return Ok(Access::allow());
        }
        if let Some(client_id) = appointment.client_id
            && Client::find(client_id)
                .await?
                .is_some_and(|c| c.profile_id == Some(user.id))
        {
            return Ok(Access::allow());
        }
        Ok(Access::deny_as_not_found())
    }

    pub async fn create(user: &User) -> laravel::Result<bool> {
        user.is_staff().await
    }

    pub async fn update(user: &User) -> laravel::Result<bool> {
        user.is_staff().await
    }

    pub async fn cancel_as_client(user: &User, appointment: &Appointment) -> laravel::Result<bool> {
        if !user.is_active().await? || appointment.status != AppointmentStatus::AConfirmer {
            return Ok(false);
        }
        let Some(client_id) = appointment.client_id else {
            return Ok(false);
        };
        Ok(Client::find(client_id)
            .await?
            .is_some_and(|c| c.profile_id == Some(user.id)))
    }
}

#[factory(Appointment)]
pub struct AppointmentFactory;

impl AppointmentFactory {
    fn definition(_fake: &mut Faker) -> impl IntoCreate<Appointment> {
        create!(Appointment {
            scheduled_date: Date::constant(2026, 12, 14),
            reason: "Consultation générale",
        })
    }
}

#[model(table = "opening_hours")]
pub struct OpeningHour {
    #[default]
    pub representation_id: Uuid,
    pub id: Uuid,
    pub weekday: i16,
    #[default]
    pub is_open: bool,
    #[default]
    pub opens_at: Time,
    #[default]
    pub closes_at: Time,
    #[default]
    pub slot_minutes: i32,
    #[default]
    pub capacity: i32,
    #[default]
    pub created_at: Timestamp,
    #[default]
    pub updated_at: Timestamp,
}

#[model(table = "schedule_exceptions")]
pub struct ScheduleException {
    pub id: Uuid,
    pub date: Date,
    #[default]
    pub is_closed: bool,
    pub opens_at: Option<Time>,
    pub closes_at: Option<Time>,
    pub reason: Option<String>,
    #[default]
    pub created_at: Timestamp,
    #[default]
    pub updated_at: Timestamp,
}
