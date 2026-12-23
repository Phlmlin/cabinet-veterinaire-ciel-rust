use laravel::db;
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use laravel::str::Uuid;
use laravel::time::civil::Date;
use laravel::validation::{ValidRequest, invalid};
use serde_json::json;

use crate::models::{InventoryPolicy, MovementKind, Product, User, UserPolicy};
use crate::rules::IsoDate;

#[derive(Debug, thiserror::Error)]
#[error("{0}")]
struct StockTxSignal(String);

#[laravel::input]
#[validate(authorize(InventoryPolicy::manage_stock))]
pub struct ProductForm {
    #[validate(required, min_length(1), max_length(160))]
    pub name: String,
    #[validate(max_length(120))]
    pub laboratory: Option<String>,
    #[validate(max_length(120))]
    pub molecule: Option<String>,
    #[validate(max_length(80))]
    pub product_type: Option<String>,
    #[validate(max_length(40))]
    pub unit: Option<String>,
    pub quantity: Option<f64>,
    pub threshold: Option<f64>,
    pub purchase_price_xaf: Option<i64>,
    pub sale_price_xaf: Option<i64>,
    pub supplier_id: Option<Uuid>,
    #[validate(IsoDate)]
    pub expiry_date: Option<String>,
}

#[laravel::input]
#[validate(authorize(InventoryPolicy::manage_stock))]
pub struct StoreMovementForm {
    pub product_id: Uuid,
    pub kind: MovementKind,
    pub quantity: f64,
    #[validate(required, min_length(2), max_length(300))]
    pub reason: String,
}

fn clean_opt(opt: Option<String>) -> Option<String> {
    opt.as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_owned)
}

pub async fn index(Authenticated(user): Authenticated<User>) -> laravel::Result<Page> {
    user.authorize(UserPolicy::access_backoffice, ()).await?;

    let is_admin = user.is_admin().await?;
    let products = db::query!(
        "SELECT p.id, p.product_no, p.name, p.laboratory, p.molecule, p.type AS product_type,
                p.unit, p.quantity::float8 AS quantity, p.threshold::float8 AS threshold,
                p.purchase_price_xaf, p.sale_price_xaf, p.expiry_date::text AS expiry_date,
                p.supplier_id, s.name AS supplier_name
         FROM products p
         LEFT JOIN suppliers s ON s.id = p.supplier_id
         ORDER BY p.name ASC"
    )
    .select()
    .await?
    .into_iter()
    .map(|r| -> laravel::Result<serde_json::Value> {
        let purchase_price = if is_admin {
            Some(r.try_get::<i64>("purchase_price_xaf")?)
        } else {
            None
        };
        Ok(json!({
            "id": r.try_get::<Uuid>("id")?,
            "product_no": r.try_get::<Option<String>>("product_no")?,
            "name": r.try_get::<String>("name")?,
            "laboratory": r.try_get::<Option<String>>("laboratory")?,
            "molecule": r.try_get::<Option<String>>("molecule")?,
            "type": r.try_get::<Option<String>>("product_type")?,
            "unit": r.try_get::<String>("unit")?,
            "quantity": r.try_get::<f64>("quantity")?,
            "threshold": r.try_get::<f64>("threshold")?,
            "purchase_price_xaf": purchase_price,
            "sale_price_xaf": r.try_get::<i64>("sale_price_xaf")?,
            "expiry_date": r.try_get::<Option<String>>("expiry_date")?,
            "supplier_id": r.try_get::<Option<Uuid>>("supplier_id")?,
            "supplier_name": r.try_get::<Option<String>>("supplier_name")?,
        }))
    })
    .collect::<laravel::Result<Vec<_>>>()?;

    let movements = db::query!(
        "SELECT sm.id, sm.product_id, sm.kind::text AS kind, sm.quantity::float8 AS quantity,
                sm.reason, sm.purchase_order_id, sm.consultation_id, sm.created_at::text AS created_at,
                p.name AS product_name, p.unit AS product_unit
         FROM stock_movements sm
         JOIN products p ON p.id = sm.product_id
         ORDER BY sm.created_at DESC
         LIMIT 100"
    )
    .select()
    .await?
    .into_iter()
    .map(|r| -> laravel::Result<serde_json::Value> {
        Ok(json!({
            "id": r.try_get::<Uuid>("id")?,
            "product_id": r.try_get::<Uuid>("product_id")?,
            "kind": r.try_get::<String>("kind")?,
            "quantity": r.try_get::<f64>("quantity")?,
            "reason": r.try_get::<Option<String>>("reason")?,
            "purchase_order_id": r.try_get::<Option<Uuid>>("purchase_order_id")?,
            "consultation_id": r.try_get::<Option<Uuid>>("consultation_id")?,
            "created_at": r.try_get::<String>("created_at")?,
            "product_name": r.try_get::<String>("product_name")?,
            "product_unit": r.try_get::<String>("product_unit")?,
        }))
    })
    .collect::<laravel::Result<Vec<_>>>()?;

    let suppliers = db::query!("SELECT id, name FROM suppliers ORDER BY name ASC")
        .select()
        .await?
        .into_iter()
        .map(|r| -> laravel::Result<serde_json::Value> {
            Ok(json!({
                "id": r.try_get::<Uuid>("id")?,
                "name": r.try_get::<String>("name")?,
            }))
        })
        .collect::<laravel::Result<Vec<_>>>()?;

    Ok(inertia::render(
        "Stock",
        props! {
            products => products,
            movements => movements,
            suppliers => suppliers,
        },
    ))
}

pub async fn store_product(
    Authenticated(user): Authenticated<User>,
    input: ValidRequest<ProductForm>,
) -> laravel::Result<Response> {
    user.authorize(InventoryPolicy::manage_stock, ()).await?;
    let (form, request) = input.into_parts();

    let name = form.name.trim().to_owned();
    let laboratory = clean_opt(form.laboratory);
    let molecule = clean_opt(form.molecule);
    let product_type = clean_opt(form.product_type);
    let unit = clean_opt(form.unit).unwrap_or_else(|| "unité".to_owned());
    let qty_str = format!("{}", form.quantity.unwrap_or(0.0).max(0.0));
    let threshold_str = format!("{}", form.threshold.unwrap_or(0.0).max(0.0));
    let purchase_price = if user.is_admin().await? {
        form.purchase_price_xaf.unwrap_or(0).max(0)
    } else {
        0
    };
    let sale_price = form.sale_price_xaf.unwrap_or(0).max(0);
    let supplier_id = form.supplier_id;
    let expiry_date: Option<Date> = match clean_opt(form.expiry_date) {
        Some(d) => Some(d.parse().map_err(|_| laravel::abort(422))?),
        None => None,
    };

    let id = db::query!(
        "INSERT INTO products (
            name, laboratory, molecule, type, unit, quantity, threshold,
            purchase_price_xaf, sale_price_xaf, supplier_id, expiry_date
         )
         VALUES (
            {name}, {laboratory}, {molecule}, {product_type}, {unit},
            {qty_str}::numeric, {threshold_str}::numeric,
            {purchase_price}, {sale_price}, {supplier_id}, {expiry_date}
         )
         RETURNING id"
    )
    .scalar::<Uuid>()
    .await?
    .or_abort(500)?;

    if request.wants_json() {
        Ok((StatusCode::CREATED, Json(json!({ "id": id }))).into_response())
    } else {
        Ok(Redirect::back()
            .with("status", "Produit enregistré.")
            .into_response())
    }
}

pub async fn update_product(
    Authenticated(user): Authenticated<User>,
    product: Product,
    input: ValidRequest<ProductForm>,
) -> laravel::Result<Response> {
    user.authorize(InventoryPolicy::manage_stock, ()).await?;
    let (form, request) = input.into_parts();

    let pid = product.id;
    let name = form.name.trim().to_owned();
    let laboratory = clean_opt(form.laboratory);
    let molecule = clean_opt(form.molecule);
    let product_type = clean_opt(form.product_type);
    let unit = clean_opt(form.unit).unwrap_or_else(|| "unité".to_owned());
    let threshold_str = format!("{}", form.threshold.unwrap_or(0.0).max(0.0));
    let purchase_price = if user.is_admin().await? {
        form.purchase_price_xaf.unwrap_or(product.purchase_price_xaf).max(0)
    } else {
        product.purchase_price_xaf
    };
    let sale_price = form.sale_price_xaf.unwrap_or(product.sale_price_xaf).max(0);
    let supplier_id = form.supplier_id;
    let expiry_date: Option<Date> = match clean_opt(form.expiry_date) {
        Some(d) => Some(d.parse().map_err(|_| laravel::abort(422))?),
        None => None,
    };

    db::query!(
        "UPDATE products
         SET name = {name}, laboratory = {laboratory}, molecule = {molecule}, type = {product_type},
             unit = {unit}, threshold = {threshold_str}::numeric,
             purchase_price_xaf = {purchase_price}, sale_price_xaf = {sale_price},
             supplier_id = {supplier_id}, expiry_date = {expiry_date}
         WHERE id = {pid}"
    )
    .update()
    .await?;

    if request.wants_json() {
        Ok(Json(json!({ "ok": true })).into_response())
    } else {
        Ok(Redirect::back()
            .with("status", "Produit mis à jour.")
            .into_response())
    }
}

pub async fn destroy_product(
    Authenticated(user): Authenticated<User>,
    product: Product,
    request: Request,
) -> laravel::Result<Response> {
    user.authorize(InventoryPolicy::delete_product, ()).await?;

    let pid = product.id;
    let actor_id = user.id.to_string();
    db::transaction(async |tx| {
        db::query!(tx, "SELECT set_config('app.user_id', {actor_id}, true)")
            .select_one()
            .await?;
        db::query!(tx, "DELETE FROM products WHERE id = {pid}")
            .delete()
            .await?;
        Ok(())
    })
    .await?;

    if request.wants_json() {
        Ok(Json(json!({ "ok": true })).into_response())
    } else {
        Ok(Redirect::back()
            .with("status", "Produit supprimé.")
            .into_response())
    }
}

pub async fn store_movement(
    Authenticated(user): Authenticated<User>,
    input: ValidRequest<StoreMovementForm>,
) -> laravel::Result<Response> {
    user.authorize(InventoryPolicy::manage_stock, ()).await?;
    let (form, request) = input.into_parts();

    if form.quantity <= 0.0 {
        invalid!(quantity => "Quantité invalide.");
    }

    let pid = form.product_id;
    let kind_s = match form.kind {
        MovementKind::Entree => "entree",
        MovementKind::Sortie => "sortie",
    };
    let qty = form.quantity;
    let qty_str = format!("{qty}");
    let reason = form.reason.trim().to_owned();
    let actor_id = user.id.to_string();
    let uid = user.id;

    let result = db::transaction(async |tx| {
        db::query!(tx, "SELECT set_config('app.user_id', {actor_id}, true)")
            .select_one()
            .await?;

        let current_qty = db::query!(
            tx,
            "SELECT quantity::float8 FROM products WHERE id = {pid} FOR UPDATE"
        )
        .scalar::<f64>()
        .await?
        .ok_or_else(|| StockTxSignal("Produit introuvable.".to_owned()))?;

        if form.kind == MovementKind::Sortie && current_qty < qty {
            return Err(StockTxSignal(format!(
                "Stock insuffisant (disponible: {current_qty})."
            ))
            .into());
        }

        let mov_id = db::query!(
            tx,
            "INSERT INTO stock_movements (product_id, kind, quantity, reason, created_by)
             VALUES ({pid}, {kind_s}::public.movement_kind, {qty_str}::numeric, {reason}, {uid})
             RETURNING id"
        )
        .scalar::<Uuid>()
        .await?
        .or_abort(500)?;

        Ok(mov_id)
    })
    .await;

    let movement_id = match result {
        Ok(id) => id,
        Err(err) => {
            let msg = err.to_string();
            if msg.contains("Stock insuffisant") {
                invalid!(quantity => msg);
            }
            if msg.contains("Produit introuvable") {
                invalid!(product_id => msg);
            }
            return Err(err);
        }
    };

    if request.wants_json() {
        Ok((StatusCode::CREATED, Json(json!({ "id": movement_id }))).into_response())
    } else {
        Ok(Redirect::back()
            .with("status", "Mouvement enregistré.")
            .into_response())
    }
}
