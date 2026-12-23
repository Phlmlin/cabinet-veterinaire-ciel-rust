use laravel::auth::policy;
use laravel::model::{BelongsTo, HasMany, model};
use laravel::numeric::Decimal;
use laravel::prelude::*;
use laravel::str::Uuid;
use laravel::time::Timestamp;
use laravel::time::civil::Date;
use serde::{Deserialize, Serialize};

use crate::models::{Consultation, User};

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum PoStatus {
    ACommander,
    Commande,
    Recu,
    Annule,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum MovementKind {
    Entree,
    Sortie,
}

#[model]
pub struct Supplier {
    pub id: Uuid,
    pub name: String,
    pub contact_name: Option<String>,
    pub phone: Option<String>,
    pub email: Option<String>,
    pub address: Option<String>,
    pub notes: Option<String>,
    #[default]
    pub created_at: Timestamp,
    #[default]
    pub updated_at: Timestamp,
}

#[model]
pub struct Product {
    pub id: Uuid,
    #[default]
    pub product_no: Option<String>,
    pub name: String,
    pub laboratory: Option<String>,
    pub molecule: Option<String>,
    #[column("type")]
    pub product_type: Option<String>,
    #[default]
    pub unit: String,
    #[default]
    pub quantity: Decimal,
    #[default]
    pub threshold: Decimal,
    #[default]
    pub purchase_price_xaf: i64,
    #[default]
    pub sale_price_xaf: i64,
    pub supplier: Option<String>,
    pub expiry_date: Option<Date>,
    #[default]
    pub created_at: Timestamp,
    pub supplier_id: Option<Uuid>,

    #[belongs_to(foreign_key = "supplier_id")]
    pub supplier_record: BelongsTo<Option<Supplier>>,
    #[has_many]
    pub stock_movements: HasMany<StockMovement>,
}

#[model(table = "stock_movements")]
pub struct StockMovement {
    pub id: Uuid,
    pub product_id: Uuid,
    pub kind: MovementKind,
    pub quantity: Decimal,
    pub reason: Option<String>,
    pub purchase_order_id: Option<Uuid>,
    pub created_by: Option<Uuid>,
    #[default]
    pub created_at: Timestamp,
    pub consultation_id: Option<Uuid>,

    #[belongs_to]
    pub product: BelongsTo<Product>,
    #[belongs_to]
    pub purchase_order: BelongsTo<Option<PurchaseOrder>>,
    #[belongs_to]
    pub consultation: BelongsTo<Option<Consultation>>,
}

#[model(table = "purchase_orders")]
pub struct PurchaseOrder {
    pub id: Uuid,
    #[default]
    pub number: Option<String>,
    #[default]
    pub order_date: Date,
    pub supplier: String,
    #[default]
    pub status: PoStatus,
    #[default]
    pub total_xaf: i64,
    pub received_at: Option<Timestamp>,
    pub notes: Option<String>,
    pub created_by: Option<Uuid>,
    #[default]
    pub created_at: Timestamp,
    pub supplier_id: Option<Uuid>,

    #[belongs_to(foreign_key = "supplier_id")]
    pub supplier_record: BelongsTo<Option<Supplier>>,
    #[has_many]
    pub items: HasMany<PurchaseOrderItem>,
}

#[model(table = "purchase_order_items")]
pub struct PurchaseOrderItem {
    pub id: Uuid,
    pub purchase_order_id: Uuid,
    pub product_id: Option<Uuid>,
    pub label: String,
    #[default]
    pub quantity: Decimal,
    #[default]
    pub unit_price_xaf: i64,
    #[default]
    pub created_at: Timestamp,

    #[belongs_to]
    pub purchase_order: BelongsTo<PurchaseOrder>,
    #[belongs_to]
    pub product: BelongsTo<Option<Product>>,
}

pub struct InventoryPolicy;

#[policy]
impl InventoryPolicy {
    pub async fn view_any(user: &User) -> laravel::Result<bool> {
        user.is_staff().await
    }

    pub async fn manage_stock(user: &User) -> laravel::Result<bool> {
        user.is_staff().await
    }

    pub async fn delete_product(user: &User) -> laravel::Result<bool> {
        user.is_admin().await
    }

    pub async fn manage_suppliers(user: &User) -> laravel::Result<bool> {
        user.is_admin().await
    }
}

pub struct PurchaseOrderPolicy;

#[policy]
impl PurchaseOrderPolicy {
    pub async fn view_any(user: &User) -> laravel::Result<bool> {
        user.is_staff().await
    }

    pub async fn manage(user: &User) -> laravel::Result<bool> {
        user.is_admin().await
    }
}
