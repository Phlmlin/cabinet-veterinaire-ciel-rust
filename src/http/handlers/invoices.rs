use laravel::db;
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use laravel::str::Uuid;
use laravel::time::civil::Date;
use laravel::validation::{ValidRequest, invalid};
use serde::Serialize;
use serde_json::json;

use crate::models::{Client, Invoice, InvoiceKind, InvoicePolicy, InvoiceStatus, User, UserPolicy};
use crate::rules::IsoDate;

#[derive(Debug, thiserror::Error)]
#[error("{0}")]
struct InvoiceTxSignal(String);

#[derive(Clone, Debug, Serialize)]
#[laravel::input]
#[validate(authorize(InvoicePolicy::create))]
pub struct InvoiceItemInput {
    #[validate(required, min_length(1), max_length(240))]
    pub label: String,
    pub quantity: Option<f64>,
    #[validate(min_value(0))]
    pub unit_price_xaf: i64,
    pub product_id: Option<Uuid>,
}

#[laravel::input]
#[validate(authorize(InvoicePolicy::create))]
pub struct CreateInvoiceForm {
    pub kind: InvoiceKind,
    pub client_id: Uuid,
    pub animal_id: Option<Uuid>,
    pub consultation_id: Option<Uuid>,
    #[validate(IsoDate)]
    pub issue_date: Option<String>,
    #[validate(max_length(1000))]
    pub notes: Option<String>,
    pub payment_amount: Option<i64>,
    pub items: Vec<InvoiceItemInput>,
}

#[laravel::input]
#[validate(authorize(InvoicePolicy::update))]
pub struct StorePaymentForm {
    #[validate(min_value(1))]
    pub amount_xaf: i64,
    #[validate(IsoDate)]
    pub paid_on: Option<String>,
    #[validate(max_length(500))]
    pub notes: Option<String>,
}

fn kind_str(kind: InvoiceKind) -> &'static str {
    match kind {
        InvoiceKind::Proforma => "proforma",
        InvoiceKind::Facture => "facture",
    }
}

pub async fn index(Authenticated(user): Authenticated<User>) -> laravel::Result<Page> {
    user.authorize(UserPolicy::access_backoffice, ()).await?;

    let invoices = db::query!(
        "SELECT i.id, i.number, i.kind::text AS kind, i.client_id, i.animal_id, i.consultation_id,
                i.contract_type::text AS contract_type, i.issue_date::text AS issue_date,
                i.status::text AS status, i.total_xaf, i.notes, i.converted_to,
                i.client_label, i.client_phone, i.created_at::text AS created_at,
                c.full_name AS client_full_name, c.phone AS linked_phone,
                COALESCE((SELECT sum(p.amount_xaf) FROM payments p WHERE p.invoice_id = i.id), 0)::bigint AS paid_xaf
         FROM invoices i
         LEFT JOIN clients c ON c.id = i.client_id
         ORDER BY i.created_at DESC"
    )
    .select()
    .await?
    .into_iter()
    .map(|r| -> laravel::Result<serde_json::Value> {
        let total_xaf: i64 = r.try_get("total_xaf")?;
        let paid_xaf: i64 = r.try_get("paid_xaf")?;
        let kind: String = r.try_get("kind")?;
        let status: String = r.try_get("status")?;
        let remaining_xaf = if kind == "proforma" || matches!(status.as_str(), "annulee" | "convertie") {
            0
        } else {
            (total_xaf - paid_xaf).max(0)
        };
        Ok(json!({
            "id": r.try_get::<Uuid>("id")?,
            "number": r.try_get::<Option<String>>("number")?,
            "kind": kind,
            "client_id": r.try_get::<Option<Uuid>>("client_id")?,
            "animal_id": r.try_get::<Option<Uuid>>("animal_id")?,
            "consultation_id": r.try_get::<Option<Uuid>>("consultation_id")?,
            "contract_type": r.try_get::<String>("contract_type")?,
            "issue_date": r.try_get::<String>("issue_date")?,
            "status": status,
            "total_xaf": total_xaf,
            "paid_xaf": paid_xaf,
            "remaining_xaf": remaining_xaf,
            "notes": r.try_get::<Option<String>>("notes")?,
            "converted_to": r.try_get::<Option<Uuid>>("converted_to")?,
            "client_label": r.try_get::<Option<String>>("client_label")?,
            "client_phone": r.try_get::<Option<String>>("client_phone")?,
            "client_full_name": r.try_get::<Option<String>>("client_full_name")?,
            "linked_phone": r.try_get::<Option<String>>("linked_phone")?,
            "created_at": r.try_get::<String>("created_at")?,
        }))
    })
    .collect::<laravel::Result<Vec<_>>>()?;

    let clients = Client::query().order_by(Client::full_name).get().await?;

    Ok(inertia::render(
        "Invoices/Index",
        props! {
            invoices => invoices,
            clients => clients,
        },
    ))
}

pub async fn show(
    Authenticated(user): Authenticated<User>,
    invoice: Invoice,
) -> laravel::Result<Page> {
    user.authorize(InvoicePolicy::view, &invoice).await?;

    let inv_id = invoice.id;
    let client = match invoice.client_id {
        Some(cid) => Client::find(cid).await?,
        None => None,
    };

    let items = db::query!(
        "SELECT id, label, quantity::float8 AS quantity, unit_price_xaf, created_at::text AS created_at
         FROM invoice_items
         WHERE invoice_id = {inv_id}
         ORDER BY created_at ASC"
    )
    .select()
    .await?
    .into_iter()
    .map(|r| -> laravel::Result<serde_json::Value> {
        Ok(json!({
            "id": r.try_get::<Uuid>("id")?,
            "label": r.try_get::<String>("label")?,
            "quantity": r.try_get::<f64>("quantity")?,
            "unit_price_xaf": r.try_get::<i64>("unit_price_xaf")?,
            "created_at": r.try_get::<String>("created_at")?,
        }))
    })
    .collect::<laravel::Result<Vec<_>>>()?;

    let payments = db::query!(
        "SELECT id, amount_xaf, paid_on::text AS paid_on, notes, created_at::text AS created_at
         FROM payments
         WHERE invoice_id = {inv_id}
         ORDER BY paid_on ASC, created_at ASC"
    )
    .select()
    .await?
    .into_iter()
    .map(|r| -> laravel::Result<serde_json::Value> {
        Ok(json!({
            "id": r.try_get::<Uuid>("id")?,
            "amount_xaf": r.try_get::<i64>("amount_xaf")?,
            "paid_on": r.try_get::<String>("paid_on")?,
            "notes": r.try_get::<Option<String>>("notes")?,
            "created_at": r.try_get::<String>("created_at")?,
        }))
    })
    .collect::<laravel::Result<Vec<_>>>()?;

    let paid_xaf: i64 = payments
        .iter()
        .filter_map(|p| p["amount_xaf"].as_i64())
        .sum();
    let remaining_xaf = if invoice.kind == InvoiceKind::Proforma
        || matches!(invoice.status, InvoiceStatus::Annulee | InvoiceStatus::Convertie)
    {
        0
    } else {
        (invoice.total_xaf - paid_xaf).max(0)
    };

    Ok(inertia::render(
        "Invoices/Show",
        props! {
            invoice => invoice,
            client => client,
            items => items,
            payments => payments,
            paidXaf => paid_xaf,
            remainingXaf => remaining_xaf,
        },
    ))
}

pub async fn store(
    Authenticated(user): Authenticated<User>,
    input: ValidRequest<CreateInvoiceForm>,
) -> laravel::Result<Response> {
    user.authorize(InvoicePolicy::create, ()).await?;
    let (form, request) = input.into_parts();

    if form.items.is_empty() {
        invalid!(items => "Ajoutez au moins une ligne.");
    }
    for item in &form.items {
        if item.quantity.unwrap_or(1.0) <= 0.0 {
            invalid!(items => "La quantité de chaque ligne doit être positive.");
        }
    }

    let payment_amount = form.payment_amount.unwrap_or(0);
    if payment_amount < 0 {
        invalid!(payment_amount => "Le versement initial doit être positif ou nul.");
    }
    if form.kind == InvoiceKind::Proforma && payment_amount > 0 {
        invalid!(payment_amount => "Une proforma ne peut pas être encaissée.");
    }

    Client::find_or_fail(form.client_id).await?;

    let issue_date: Date = match form
        .issue_date
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
    {
        Some(d) => d.parse().map_err(|_| laravel::abort(422))?,
        None => laravel::now().in_tz("Africa/Libreville")?.date(),
    };

    let actor_id = user.id.to_string();
    let kind_s = kind_str(form.kind);
    let cid = form.client_id;
    let aid = form.animal_id;
    let consult_id = form.consultation_id;
    let notes = form
        .notes
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_owned);

    let items_json = serde_json::Value::Array(
        form.items
            .iter()
            .map(|i| {
                json!({
                    "label": i.label.trim(),
                    "quantity": i.quantity.unwrap_or(1.0),
                    "unit_price_xaf": i.unit_price_xaf,
                })
            })
            .collect(),
    );
    let items_owned = form.items;

    let result = db::transaction(async |tx| {
        db::query!(tx, "SELECT set_config('app.user_id', {actor_id}, true)")
            .select_one()
            .await?;

        let created = db::query!(
            tx,
            "SELECT public.create_invoice_document(
                {kind_s}::public.invoice_kind, {cid}, {issue_date}, {items_json}, {payment_amount}
            ) AS doc"
        )
        .scalar::<serde_json::Value>()
        .await?
        .or_abort(500)?;

        let inv_id: Uuid = created
            .get("id")
            .and_then(|v| v.as_str())
            .and_then(|s| s.parse().ok())
            .or_abort(500)?;

        if aid.is_some() || consult_id.is_some() || notes.is_some() {
            db::query!(
                tx,
                "UPDATE invoices
                 SET animal_id = COALESCE({aid}, animal_id),
                     consultation_id = COALESCE({consult_id}, consultation_id),
                     notes = COALESCE({notes}, notes)
                 WHERE id = {inv_id}"
            )
            .update()
            .await?;
        }

        for item in &items_owned {
            if let Some(pid) = item.product_id {
                let qty = item.quantity.unwrap_or(1.0);
                let current_qty = db::query!(
                    tx,
                    "SELECT quantity::float8 FROM products WHERE id = {pid} FOR UPDATE"
                )
                .scalar::<f64>()
                .await?
                .ok_or_else(|| InvoiceTxSignal("Produit introuvable en stock.".to_owned()))?;

                if current_qty < qty {
                    return Err(InvoiceTxSignal(format!(
                        "Stock insuffisant pour '{}' (disponible: {}).",
                        item.label.trim(),
                        current_qty
                    ))
                    .into());
                }

                let qty_str = format!("{qty}");
                let uid = user.id;
                db::query!(
                    tx,
                    "INSERT INTO stock_movements (product_id, kind, quantity, reason, consultation_id, created_by)
                     VALUES ({pid}, 'sortie'::public.movement_kind, {qty_str}::numeric, 'Produit facturé', {consult_id}, {uid})"
                )
                .insert()
                .await?;
            }
        }

        Ok(created)
    })
    .await;

    let created = match result {
        Ok(val) => val,
        Err(err) => {
            let msg = err.to_string();
            if msg.contains("Stock insuffisant") || msg.contains("Produit introuvable") {
                invalid!(items => msg);
            }
            if msg.contains("depasse le reste a payer") {
                invalid!(payment_amount => msg);
            }
            return Err(err);
        }
    };

    if request.wants_json() {
        Ok((StatusCode::CREATED, Json(created)).into_response())
    } else {
        let inv_id = created["id"].as_str().unwrap_or("");
        Ok(Redirect::to(format!("/factures/{inv_id}"))
            .with("status", "Document créé.")
            .into_response())
    }
}

pub async fn store_payment(
    Authenticated(user): Authenticated<User>,
    invoice: Invoice,
    input: ValidRequest<StorePaymentForm>,
) -> laravel::Result<Response> {
    user.authorize(InvoicePolicy::update, ()).await?;
    let (form, request) = input.into_parts();

    let inv_id = invoice.id;
    let amount = form.amount_xaf;
    let paid_on: Date = match form
        .paid_on
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
    {
        Some(d) => d.parse().map_err(|_| laravel::abort(422))?,
        None => laravel::now().in_tz("Africa/Libreville")?.date(),
    };
    let notes = form
        .notes
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_owned);
    let actor_id = user.id.to_string();
    let uid = user.id;

    let result = db::transaction(async |tx| {
        db::query!(tx, "SELECT set_config('app.user_id', {actor_id}, true)")
            .select_one()
            .await?;
        let payment_id = db::query!(
            tx,
            "INSERT INTO payments (invoice_id, amount_xaf, paid_on, notes, created_by)
             VALUES ({inv_id}, {amount}, {paid_on}, {notes}, {uid})
             RETURNING id"
        )
        .scalar::<Uuid>()
        .await?
        .or_abort(500)?;
        Ok(payment_id)
    })
    .await;

    let payment_id = match result {
        Ok(id) => id,
        Err(err) => {
            let msg = err.to_string();
            if msg.contains("proforma ne peut pas etre encaissee")
                || msg.contains("Facture annulee")
                || msg.contains("depasse le reste a payer")
            {
                invalid!(amount_xaf => msg);
            }
            return Err(err);
        }
    };

    crate::mail::queue_payment_received_mail(inv_id, amount).await;

    if request.wants_json() {
        Ok((StatusCode::CREATED, Json(json!({ "id": payment_id }))).into_response())
    } else {
        Ok(Redirect::back()
            .with("status", "Versement enregistré.")
            .into_response())
    }
}

pub async fn convert(
    Authenticated(user): Authenticated<User>,
    invoice: Invoice,
    request: Request,
) -> laravel::Result<Response> {
    user.authorize(InvoicePolicy::update, ()).await?;

    if invoice.kind != InvoiceKind::Proforma || invoice.status != InvoiceStatus::Emise {
        invalid!(invoice => "Seule une proforma émise peut être convertie en facture.");
    }

    let proforma_id = invoice.id;
    let client_id = invoice.client_id;
    let animal_id = invoice.animal_id;
    let notes = invoice.notes.clone();
    let ctype = match invoice.contract_type {
        crate::models::ContractType::Aucun => "aucun",
        crate::models::ContractType::Ferme => "ferme",
        crate::models::ContractType::Particulier => "particulier",
        crate::models::ContractType::Toilettage => "toilettage",
    };
    let issue_date = laravel::now().in_tz("Africa/Libreville")?.date();
    let actor_id = user.id.to_string();
    let uid = user.id;

    let new_invoice_id = db::transaction(async |tx| {
        db::query!(tx, "SELECT set_config('app.user_id', {actor_id}, true)")
            .select_one()
            .await?;

        let new_id = db::query!(
            tx,
            "INSERT INTO invoices (kind, client_id, animal_id, contract_type, notes, issue_date, created_by)
             VALUES ('facture'::public.invoice_kind, {client_id}, {animal_id}, {ctype}::public.contract_type, {notes}, {issue_date}, {uid})
             RETURNING id"
        )
        .scalar::<Uuid>()
        .await?
        .or_abort(500)?;

        db::query!(
            tx,
            "INSERT INTO invoice_items (invoice_id, label, quantity, unit_price_xaf)
             SELECT {new_id}, label, quantity, unit_price_xaf
             FROM invoice_items
             WHERE invoice_id = {proforma_id}"
        )
        .insert()
        .await?;

        db::query!(
            tx,
            "UPDATE invoices
             SET status = 'convertie'::public.invoice_status, converted_to = {new_id}
             WHERE id = {proforma_id} AND status = 'emise'::public.invoice_status"
        )
        .update()
        .await?;

        Ok(new_id)
    })
    .await?;

    if request.wants_json() {
        Ok((StatusCode::CREATED, Json(json!({ "id": new_invoice_id }))).into_response())
    } else {
        Ok(Redirect::to(format!("/factures/{new_invoice_id}"))
            .with("status", "Proforma convertie en facture.")
            .into_response())
    }
}

pub async fn cancel(
    Authenticated(user): Authenticated<User>,
    invoice: Invoice,
    request: Request,
) -> laravel::Result<Response> {
    user.authorize(InvoicePolicy::delete, ()).await?;

    if matches!(invoice.status, InvoiceStatus::Convertie | InvoiceStatus::Annulee) {
        invalid!(invoice => "Ce document ne peut plus être annulé.");
    }

    let inv_id = invoice.id;
    let actor_id = user.id.to_string();
    db::transaction(async |tx| {
        db::query!(tx, "SELECT set_config('app.user_id', {actor_id}, true)")
            .select_one()
            .await?;
        db::query!(
            tx,
            "UPDATE invoices
             SET status = 'annulee'::public.invoice_status
             WHERE id = {inv_id} AND status <> 'convertie'::public.invoice_status"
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
            .with("status", "Facture annulée.")
            .into_response())
    }
}
