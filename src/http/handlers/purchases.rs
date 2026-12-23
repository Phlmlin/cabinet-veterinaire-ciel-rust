use laravel::db;
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use laravel::str::Uuid;
use laravel::time::civil::Date;
use laravel::validation::{ValidRequest, invalid};
use serde::Serialize;
use serde_json::json;

use crate::models::{
    InventoryPolicy, PoStatus, PurchaseOrder, PurchaseOrderPolicy, Supplier, User, UserPolicy,
};
use crate::rules::IsoDate;

#[laravel::input]
#[validate(authorize(InventoryPolicy::manage_suppliers))]
pub struct SupplierForm {
    #[validate(required, min_length(2), max_length(160))]
    pub name: String,
    #[validate(max_length(40))]
    pub phone: Option<String>,
    #[validate(max_length(160))]
    pub email: Option<String>,
    #[validate(max_length(240))]
    pub address: Option<String>,
    #[validate(max_length(1000))]
    pub notes: Option<String>,
}

#[derive(Clone, Debug, Serialize)]
#[laravel::input]
#[validate(authorize(PurchaseOrderPolicy::manage))]
pub struct PurchaseOrderItemInput {
    pub product_id: Option<Uuid>,
    #[validate(required, min_length(1), max_length(200))]
    pub label: String,
    pub quantity: f64,
    #[validate(min_value(0))]
    pub unit_price_xaf: i64,
}

#[laravel::input]
#[validate(authorize(PurchaseOrderPolicy::manage))]
pub struct CreatePurchaseOrderForm {
    pub supplier_id: Uuid,
    #[validate(IsoDate)]
    pub order_date: Option<String>,
    #[validate(max_length(1000))]
    pub notes: Option<String>,
    pub items: Vec<PurchaseOrderItemInput>,
}

#[laravel::input]
#[validate(authorize(PurchaseOrderPolicy::manage))]
pub struct UpdatePoStatusForm {
    pub status: PoStatus,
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

    let order_rows = db::query!(
        "SELECT po.id, po.number, po.order_date::text AS order_date, po.supplier,
                po.supplier_id, po.status::text AS status, po.total_xaf,
                po.received_at::text AS received_at, po.notes,
                s.name AS supplier_name
         FROM purchase_orders po
         LEFT JOIN suppliers s ON s.id = po.supplier_id
         ORDER BY po.order_date DESC, po.created_at DESC"
    )
    .select()
    .await?;

    let item_rows = db::query!(
        "SELECT id, purchase_order_id, product_id, label, quantity::float8 AS quantity, unit_price_xaf
         FROM purchase_order_items
         ORDER BY created_at ASC"
    )
    .select()
    .await?;

    let mut orders = Vec::with_capacity(order_rows.len());
    for po in order_rows {
        let po_id: Uuid = po.try_get("id")?;
        let mut items = Vec::new();
        for it in &item_rows {
            if it.try_get::<Uuid>("purchase_order_id")? == po_id {
                let unit_price = if is_admin {
                    Some(it.try_get::<i64>("unit_price_xaf")?)
                } else {
                    None
                };
                items.push(json!({
                    "id": it.try_get::<Uuid>("id")?,
                    "product_id": it.try_get::<Option<Uuid>>("product_id")?,
                    "label": it.try_get::<String>("label")?,
                    "quantity": it.try_get::<f64>("quantity")?,
                    "unit_price_xaf": unit_price,
                }));
            }
        }
        let total_xaf = if is_admin {
            Some(po.try_get::<i64>("total_xaf")?)
        } else {
            None
        };
        orders.push(json!({
            "id": po_id,
            "number": po.try_get::<Option<String>>("number")?,
            "order_date": po.try_get::<String>("order_date")?,
            "supplier": po.try_get::<String>("supplier")?,
            "supplier_id": po.try_get::<Option<Uuid>>("supplier_id")?,
            "supplier_name": po.try_get::<Option<String>>("supplier_name")?,
            "status": po.try_get::<String>("status")?,
            "total_xaf": total_xaf,
            "received_at": po.try_get::<Option<String>>("received_at")?,
            "notes": po.try_get::<Option<String>>("notes")?,
            "items": items,
        }));
    }

    let suppliers = Supplier::query().order_by(Supplier::name).get().await?;
    let products = db::query!(
        "SELECT id, name, unit, purchase_price_xaf FROM products ORDER BY name ASC"
    )
    .select()
    .await?
    .into_iter()
    .map(|r| -> laravel::Result<serde_json::Value> {
        Ok(json!({
            "id": r.try_get::<Uuid>("id")?,
            "name": r.try_get::<String>("name")?,
            "unit": r.try_get::<String>("unit")?,
            "purchase_price_xaf": if is_admin { Some(r.try_get::<i64>("purchase_price_xaf")?) } else { None },
        }))
    })
    .collect::<laravel::Result<Vec<_>>>()?;

    Ok(inertia::render(
        "Purchases",
        props! {
            orders => orders,
            suppliers => suppliers,
            products => products,
        },
    ))
}

pub async fn store_supplier(
    Authenticated(user): Authenticated<User>,
    input: ValidRequest<SupplierForm>,
) -> laravel::Result<Response> {
    user.authorize(InventoryPolicy::manage_suppliers, ()).await?;
    let (form, request) = input.into_parts();

    let name = form.name.trim().to_owned();
    let phone = clean_opt(form.phone);
    let email = clean_opt(form.email).map(|s| s.to_lowercase());
    let address = clean_opt(form.address);
    let notes = clean_opt(form.notes);

    let id = db::query!(
        "INSERT INTO suppliers (name, phone, email, address, notes)
         VALUES ({name}, {phone}, {email}, {address}, {notes})
         RETURNING id"
    )
    .scalar::<Uuid>()
    .await?
    .or_abort(500)?;

    if request.wants_json() {
        Ok((StatusCode::CREATED, Json(json!({ "id": id }))).into_response())
    } else {
        Ok(Redirect::back()
            .with("status", "Fournisseur enregistré.")
            .into_response())
    }
}

pub async fn update_supplier(
    Authenticated(user): Authenticated<User>,
    supplier: Supplier,
    input: ValidRequest<SupplierForm>,
) -> laravel::Result<Response> {
    user.authorize(InventoryPolicy::manage_suppliers, ()).await?;
    let (form, request) = input.into_parts();

    let sid = supplier.id;
    let name = form.name.trim().to_owned();
    let phone = clean_opt(form.phone);
    let email = clean_opt(form.email).map(|s| s.to_lowercase());
    let address = clean_opt(form.address);
    let notes = clean_opt(form.notes);

    db::query!(
        "UPDATE suppliers
         SET name = {name}, phone = {phone}, email = {email}, address = {address}, notes = {notes}
         WHERE id = {sid}"
    )
    .update()
    .await?;

    if request.wants_json() {
        Ok(Json(json!({ "ok": true })).into_response())
    } else {
        Ok(Redirect::back()
            .with("status", "Fournisseur mis à jour.")
            .into_response())
    }
}

pub async fn store_order(
    Authenticated(user): Authenticated<User>,
    input: ValidRequest<CreatePurchaseOrderForm>,
) -> laravel::Result<Response> {
    user.authorize(PurchaseOrderPolicy::manage, ()).await?;
    let (form, request) = input.into_parts();

    if form.items.is_empty() {
        invalid!(items => "Ajoutez au moins une ligne.");
    }
    for item in &form.items {
        if item.quantity <= 0.0 {
            invalid!(items => "La quantité de chaque ligne doit être positive.");
        }
    }

    let supplier = Supplier::find_or_fail(form.supplier_id).await?;
    let order_date: Date = match clean_opt(form.order_date) {
        Some(d) => d.parse().map_err(|_| laravel::abort(422))?,
        None => laravel::now().in_tz("Africa/Libreville")?.date(),
    };
    let notes = clean_opt(form.notes);
    let sup_id = supplier.id;
    let sup_name = supplier.name;
    let uid = user.id;
    let items = form.items;

    let (po_id, po_number, po_total) = db::transaction(async |tx| {
        let po_id = db::query!(
            tx,
            "INSERT INTO purchase_orders (order_date, supplier, supplier_id, notes, created_by)
             VALUES ({order_date}, {sup_name}, {sup_id}, {notes}, {uid})
             RETURNING id"
        )
        .scalar::<Uuid>()
        .await?
        .or_abort(500)?;

        for item in items {
            let prod_id = item.product_id;
            let label = item.label.trim().to_owned();
            let qty_str = format!("{}", item.quantity);
            let unit_price = item.unit_price_xaf;

            db::query!(
                tx,
                "INSERT INTO purchase_order_items (purchase_order_id, product_id, label, quantity, unit_price_xaf)
                 VALUES ({po_id}, {prod_id}, {label}, {qty_str}::numeric, {unit_price})"
            )
            .insert()
            .await?;
        }

        let row = db::query!(
            tx,
            "SELECT number, total_xaf FROM purchase_orders WHERE id = {po_id}"
        )
        .select_one()
        .await?
        .or_abort(500)?;

        Ok((
            po_id,
            row.try_get::<Option<String>>("number")?,
            row.try_get::<i64>("total_xaf")?,
        ))
    })
    .await?;

    if request.wants_json() {
        Ok((
            StatusCode::CREATED,
            Json(json!({ "id": po_id, "number": po_number, "total_xaf": po_total })),
        )
            .into_response())
    } else {
        Ok(Redirect::back()
            .with("status", "Bon de commande créé.")
            .into_response())
    }
}

pub async fn update_order_status(
    Authenticated(user): Authenticated<User>,
    order: PurchaseOrder,
    input: ValidRequest<UpdatePoStatusForm>,
) -> laravel::Result<Response> {
    user.authorize(PurchaseOrderPolicy::manage, ()).await?;
    let (form, request) = input.into_parts();

    if form.status == PoStatus::Recu {
        invalid!(status => "Utilisez la réception du bon de commande pour passer à Reçu.");
    }
    if order.status == PoStatus::Recu {
        invalid!(status => "Un bon de commande déjà réceptionné ne peut plus changer de statut.");
    }

    let status_s = match form.status {
        PoStatus::ACommander => "a_commander",
        PoStatus::Commande => "commande",
        PoStatus::Recu => "recu",
        PoStatus::Annule => "annule",
    };
    let po_id = order.id;
    let actor_id = user.id.to_string();

    db::transaction(async |tx| {
        db::query!(tx, "SELECT set_config('app.user_id', {actor_id}, true)")
            .select_one()
            .await?;
        db::query!(
            tx,
            "UPDATE purchase_orders SET status = {status_s}::public.po_status WHERE id = {po_id}"
        )
        .update()
        .await?;
        Ok(())
    })
    .await?;

    if request.wants_json() {
        Ok(Json(json!({ "ok": true })).into_response())
    } else {
        Ok(Redirect::back()
            .with("status", "Statut du bon mis à jour.")
            .into_response())
    }
}

pub async fn receive(
    Authenticated(user): Authenticated<User>,
    order: PurchaseOrder,
    request: Request,
) -> laravel::Result<Response> {
    user.authorize(PurchaseOrderPolicy::manage, ()).await?;

    if order.status == PoStatus::Annule {
        invalid!(order => "Impossible de réceptionner un bon annulé.");
    }

    let po_id = order.id;
    let actor_id = user.id.to_string();

    let result = db::transaction(async |tx| {
        db::query!(tx, "SELECT set_config('app.user_id', {actor_id}, true)")
            .select_one()
            .await?;
        db::query!(tx, "SELECT public.receive_purchase_order({po_id})")
            .select_one()
            .await?;
        Ok(())
    })
    .await;

    if let Err(err) = result {
        if err.to_string().contains("deja receptionne") {
            invalid!(order => "Bon de commande déjà réceptionné.");
        }
        return Err(err);
    }

    if request.wants_json() {
        Ok(Json(json!({ "ok": true })).into_response())
    } else {
        Ok(Redirect::back()
            .with("status", "Commande réceptionnée.")
            .into_response())
    }
}
