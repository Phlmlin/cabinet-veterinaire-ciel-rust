use laravel::auth::policy;
use laravel::model::{BelongsTo, HasMany, model};
use laravel::prelude::*;
use laravel::str::Uuid;
use laravel::time::Timestamp;
use laravel::time::civil::Date;
use serde::{Deserialize, Serialize};

use crate::models::{Profile, User};

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum EmployeeStatus {
    EnPoste,
    Sorti,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum EmploymentContractType {
    Cdi,
    Cdd,
    Stage,
    Prestation,
}

#[model]
pub struct Employee {
    pub id: Uuid,
    #[default]
    pub matricule: Option<String>,
    pub last_name: String,
    pub first_name: String,
    pub job_title: Option<String>,
    pub phone: Option<String>,
    pub email: Option<String>,
    pub quartier: Option<String>,
    pub address: Option<String>,
    #[default]
    pub status: EmployeeStatus,
    pub hired_on: Option<Date>,
    pub profile_id: Option<Uuid>,
    pub notes: Option<String>,
    #[default]
    pub created_at: Timestamp,

    #[belongs_to(foreign_key = "profile_id")]
    pub profile: BelongsTo<Option<Profile>>,
    #[has_many]
    pub contracts: HasMany<EmployeeContract>,
}

#[model(table = "employee_contracts")]
pub struct EmployeeContract {
    pub id: Uuid,
    pub employee_id: Uuid,
    pub contract_type: EmploymentContractType,
    pub start_date: Date,
    pub end_date: Option<Date>,
    #[default]
    pub salary_xaf: i64,
    pub file_path: Option<String>,
    pub notes: Option<String>,
    #[default]
    pub created_at: Timestamp,
    pub created_by: Option<Uuid>,

    #[belongs_to]
    pub employee: BelongsTo<Employee>,
}

pub struct EmployeePolicy;

#[policy]
impl EmployeePolicy {
    pub async fn view_any(user: &User) -> laravel::Result<bool> {
        user.is_staff().await
    }

    pub async fn manage(user: &User) -> laravel::Result<bool> {
        user.is_staff().await
    }

    pub async fn delete(user: &User) -> laravel::Result<bool> {
        user.is_admin().await
    }

    pub async fn manage_contracts(user: &User) -> laravel::Result<bool> {
        user.is_staff().await
    }
}
