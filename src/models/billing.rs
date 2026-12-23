use laravel::auth::{Access, policy};
use laravel::model::{BelongsTo, Faker, HasMany, IntoCreate, create, factory, model};
use laravel::numeric::Decimal;
use laravel::prelude::*;
use laravel::str::Uuid;
use laravel::time::Timestamp;
use laravel::time::civil::Date;
use serde::{Deserialize, Serialize};

use crate::models::{Animal, Client, Consultation, ContractType, Profile, PurchaseOrder, User};

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum InvoiceKind {
    Proforma,
    Facture,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum InvoiceStatus {
    Emise,
    Payee,
    Annulee,
    Convertie,
    PartiellementPayee,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum PaymentMethod {
    Especes,
    MobileMoney,
    Virement,
    Cheque,
}

#[model]
pub struct Invoice {
    pub id: Uuid,
    #[default]
    pub number: Option<String>,
    #[default]
    pub kind: InvoiceKind,
    pub client_id: Option<Uuid>,
    pub animal_id: Option<Uuid>,
    #[default]
    pub contract_type: ContractType,
    #[default]
    pub issue_date: Date,
    #[default]
    pub status: InvoiceStatus,
    pub payment_method: Option<PaymentMethod>,
    pub paid_at: Option<Timestamp>,
    #[default]
    pub total_xaf: i64,
    pub notes: Option<String>,
    pub converted_to: Option<Uuid>,
    pub created_by: Option<Uuid>,
    #[default]
    pub created_at: Timestamp,
    pub consultation_id: Option<Uuid>,
    pub client_label: Option<String>,
    pub client_phone: Option<String>,

    #[belongs_to]
    pub client: BelongsTo<Option<Client>>,
    #[belongs_to]
    pub animal: BelongsTo<Option<Animal>>,
    #[belongs_to]
    pub consultation: BelongsTo<Option<Consultation>>,
    #[has_many]
    pub items: HasMany<InvoiceItem>,
    #[has_many]
    pub payments: HasMany<Payment>,
}

pub struct InvoicePolicy;

#[policy]
impl InvoicePolicy {
    pub async fn view_any(user: &User) -> laravel::Result<bool> {
        user.is_staff().await
    }

    pub async fn view(user: &User, invoice: &Invoice) -> laravel::Result<Access> {
        if !user.is_active().await? {
            return Ok(Access::deny("Compte désactivé."));
        }
        if user.is_staff().await? {
            return Ok(Access::allow());
        }
        if let Some(client_id) = invoice.client_id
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

    pub async fn delete(user: &User) -> laravel::Result<bool> {
        user.is_admin().await
    }

    pub async fn reset(user: &User) -> laravel::Result<bool> {
        user.is_admin().await
    }
}

#[factory(Invoice)]
pub struct InvoiceFactory;

impl InvoiceFactory {
    fn definition(_fake: &mut Faker) -> impl IntoCreate<Invoice> {
        create!(Invoice {
            kind: InvoiceKind::Facture,
        })
    }
}

#[model(table = "invoice_items")]
pub struct InvoiceItem {
    pub id: Uuid,
    pub invoice_id: Uuid,
    pub label: String,
    #[default]
    pub quantity: Decimal,
    #[default]
    pub unit_price_xaf: i64,
    #[default]
    pub created_at: Timestamp,

    #[belongs_to]
    pub invoice: BelongsTo<Invoice>,
}

#[model]
pub struct Payment {
    pub id: Uuid,
    pub invoice_id: Uuid,
    pub amount_xaf: i64,
    #[default]
    pub paid_on: Date,
    pub notes: Option<String>,
    pub created_by: Option<Uuid>,
    #[default]
    pub created_at: Timestamp,

    #[belongs_to]
    pub invoice: BelongsTo<Invoice>,
}

#[model(table = "cash_entries")]
pub struct CashEntry {
    pub id: Uuid,
    #[default]
    pub number: Option<String>,
    #[default]
    pub entry_date: Date,
    pub label: String,
    #[default]
    pub amount_in_xaf: i64,
    #[default]
    pub amount_out_xaf: i64,
    pub payment_method: Option<PaymentMethod>,
    pub invoice_id: Option<Uuid>,
    pub purchase_order_id: Option<Uuid>,
    pub kind_tag: Option<String>,
    pub created_by: Option<Uuid>,
    #[default]
    pub created_at: Timestamp,
    pub notes: Option<String>,
    pub payment_id: Option<Uuid>,

    #[belongs_to]
    pub invoice: BelongsTo<Option<Invoice>>,
    #[belongs_to]
    pub purchase_order: BelongsTo<Option<PurchaseOrder>>,
    #[belongs_to]
    pub payment: BelongsTo<Option<Payment>>,
    #[belongs_to(foreign_key = "created_by")]
    pub author: BelongsTo<Option<Profile>>,
}

pub struct CashEntryPolicy;

#[policy]
impl CashEntryPolicy {
    pub async fn view_any(user: &User) -> laravel::Result<bool> {
        user.is_staff().await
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

    pub async fn reset(user: &User) -> laravel::Result<bool> {
        user.is_admin().await
    }
}
