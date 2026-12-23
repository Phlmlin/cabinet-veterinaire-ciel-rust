use laravel::db;
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use laravel::str::Uuid;
use laravel::time::civil::Date;
use laravel::validation::{ValidRequest, invalid};
use serde::{Deserialize, Serialize};
use serde_json::json;

use crate::models::{CashEntry, CashEntryPolicy, User, UserPolicy};
use crate::rules::IsoDate;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum CashDirection {
    In,
    Out,
}

#[laravel::query]
pub struct CashIndexQuery {
    #[default]
    pub from: String,
    #[default]
    pub to: String,
    #[default]
    pub kind_tag: String,
}

#[laravel::input]
#[validate(authorize(CashEntryPolicy::create))]
pub struct StoreCashEntryForm {
    pub direction: CashDirection,
    #[validate(IsoDate)]
    pub entry_date: Option<String>,
    #[validate(required, min_length(2), max_length(200))]
    pub label: String,
    #[validate(min_value(1))]
    pub amount_xaf: i64,
    #[validate(max_length(60))]
    pub kind_tag: Option<String>,
    #[validate(max_length(1000))]
    pub notes: Option<String>,
}

#[laravel::input]
#[validate(authorize(CashEntryPolicy::create))]
pub struct AdjustCashForm {
    #[validate(min_value(0))]
    pub counted_xaf: i64,
    #[validate(required, min_length(2), max_length(500))]
    pub reason: String,
}

#[laravel::input]
#[validate(authorize(CashEntryPolicy::reset))]
pub struct ResetCashBookForm {
    #[validate(required, min_length(2), max_length(500))]
    pub reason: String,
    #[validate(required)]
    pub confirm: String,
}

pub async fn index(
    Authenticated(user): Authenticated<User>,
    Query(query): Query<CashIndexQuery>,
) -> laravel::Result<Page> {
    user.authorize(UserPolicy::access_backoffice, ()).await?;

    let today = laravel::now().in_tz("Africa/Libreville")?.date();
    let month_start = Date::new(today.year(), today.month(), 1)?;

    let from_date = query
        .from
        .trim()
        .parse::<Date>()
        .unwrap_or(month_start);
    let to_date = query.to.trim().parse::<Date>().unwrap_or(today);
    let kind_filter = query.kind_tag.trim().to_owned();

    let entries = db::query!(
        "SELECT ce.id, ce.number, ce.entry_date::text AS entry_date, ce.label, ce.notes,
                ce.amount_in_xaf, ce.amount_out_xaf, ce.kind_tag,
                ce.invoice_id, ce.purchase_order_id, ce.created_at::text AS created_at,
                i.number AS invoice_number, po.number AS po_number
         FROM cash_entries ce
         LEFT JOIN invoices i ON i.id = ce.invoice_id
         LEFT JOIN purchase_orders po ON po.id = ce.purchase_order_id
         WHERE ce.entry_date BETWEEN {from_date} AND {to_date}
           AND ({kind_filter} = '' OR COALESCE(ce.kind_tag, 'manuel') = {kind_filter})
         ORDER BY ce.entry_date ASC, ce.created_at ASC"
    )
    .select()
    .await?
    .into_iter()
    .map(|r| -> laravel::Result<serde_json::Value> {
        Ok(json!({
            "id": r.try_get::<Uuid>("id")?,
            "number": r.try_get::<Option<String>>("number")?,
            "entry_date": r.try_get::<String>("entry_date")?,
            "label": r.try_get::<String>("label")?,
            "notes": r.try_get::<Option<String>>("notes")?,
            "amount_in_xaf": r.try_get::<i64>("amount_in_xaf")?,
            "amount_out_xaf": r.try_get::<i64>("amount_out_xaf")?,
            "kind_tag": r.try_get::<Option<String>>("kind_tag")?,
            "invoice_id": r.try_get::<Option<Uuid>>("invoice_id")?,
            "purchase_order_id": r.try_get::<Option<Uuid>>("purchase_order_id")?,
            "invoice_number": r.try_get::<Option<String>>("invoice_number")?,
            "po_number": r.try_get::<Option<String>>("po_number")?,
            "created_at": r.try_get::<String>("created_at")?,
        }))
    })
    .collect::<laravel::Result<Vec<_>>>()?;

    let opening_balance = db::query!(
        "SELECT COALESCE(sum(amount_in_xaf - amount_out_xaf), 0)::bigint
         FROM cash_entries
         WHERE entry_date < {from_date}"
    )
    .scalar::<i64>()
    .await?
    .unwrap_or(0);

    let ledger = db::query!(
        "SELECT count(*) AS count, COALESCE(sum(amount_in_xaf - amount_out_xaf), 0)::bigint AS balance
         FROM cash_entries"
    )
    .select_one()
    .await?;

    let entry_count = ledger
        .as_ref()
        .map(|r| r.try_get::<i64>("count"))
        .transpose()?
        .unwrap_or(0);
    let theoretical_balance = ledger
        .as_ref()
        .map(|r| r.try_get::<i64>("balance"))
        .transpose()?
        .unwrap_or(0);

    let last_reset_at = db::query!(
        "SELECT value FROM public.settings WHERE key = 'cash_last_reset_at_' || clinic_scope.selected()::text OR (key='cash_last_reset_at' AND clinic_scope.selected()='00000000-0000-4000-8000-000000000001'::uuid) ORDER BY length(key) DESC LIMIT 1"
    )
    .scalar::<Option<String>>()
    .await?
    .flatten();

    Ok(inertia::render(
        "CashBook",
        props! {
            entries => entries,
            from => from_date.to_string(),
            to => to_date.to_string(),
            kindTag => kind_filter,
            openingBalance => opening_balance,
            theoreticalBalance => theoretical_balance,
            entryCount => entry_count,
            lastResetAt => last_reset_at,
        },
    ))
}

pub async fn store(
    Authenticated(user): Authenticated<User>,
    input: ValidRequest<StoreCashEntryForm>,
) -> laravel::Result<Response> {
    user.authorize(CashEntryPolicy::create, ()).await?;
    let (form, request) = input.into_parts();

    let entry_date: Date = match form
        .entry_date
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
    {
        Some(d) => d.parse().map_err(|_| laravel::abort(422))?,
        None => laravel::now().in_tz("Africa/Libreville")?.date(),
    };
    let label = form.label.trim().to_owned();
    let (amount_in, amount_out) = match form.direction {
        CashDirection::In => (form.amount_xaf, 0_i64),
        CashDirection::Out => (0_i64, form.amount_xaf),
    };
    let kind_tag = form
        .kind_tag
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("manuel")
        .to_owned();
    let notes = form
        .notes
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_owned);
    let actor_id = user.id.to_string();
    let uid = user.id;

    let id = db::transaction(async |tx| {
        db::query!(tx, "SELECT set_config('app.user_id', {actor_id}, true)")
            .select_one()
            .await?;
        db::query!(
            tx,
            "INSERT INTO cash_entries (entry_date, label, amount_in_xaf, amount_out_xaf, payment_method, kind_tag, notes, created_by)
             VALUES ({entry_date}, {label}, {amount_in}, {amount_out}, 'especes'::public.payment_method, {kind_tag}, {notes}, {uid})
             RETURNING id"
        )
        .scalar::<Uuid>()
        .await?
        .or_abort(500)
    })
    .await?;

    if request.wants_json() {
        Ok((StatusCode::CREATED, Json(json!({ "id": id }))).into_response())
    } else {
        Ok(Redirect::back()
            .with("status", "Écriture enregistrée.")
            .into_response())
    }
}

pub async fn adjust(
    Authenticated(user): Authenticated<User>,
    input: ValidRequest<AdjustCashForm>,
) -> laravel::Result<Response> {
    user.authorize(CashEntryPolicy::create, ()).await?;
    let (form, request) = input.into_parts();

    let theoretical = db::query!(
        "SELECT COALESCE(sum(amount_in_xaf - amount_out_xaf), 0)::bigint FROM cash_entries"
    )
    .scalar::<i64>()
    .await?
    .unwrap_or(0);

    let diff = form.counted_xaf - theoretical;
    if diff == 0 {
        return if request.wants_json() {
            Ok(Json(json!({ "ok": true, "diff": 0 })).into_response())
        } else {
            Ok(Redirect::back().with("status", "Aucun écart.").into_response())
        };
    }

    let (amount_in, amount_out) = if diff > 0 { (diff, 0) } else { (0, -diff) };
    let today = laravel::now().in_tz("Africa/Libreville")?.date();
    let label = format!("Ajustement caisse ({})", form.reason.trim());
    let notes = form.reason.trim().to_owned();
    let actor_id = user.id.to_string();
    let uid = user.id;

    let id = db::transaction(async |tx| {
        db::query!(tx, "SELECT set_config('app.user_id', {actor_id}, true)")
            .select_one()
            .await?;
        db::query!(
            tx,
            "INSERT INTO cash_entries (entry_date, label, amount_in_xaf, amount_out_xaf, payment_method, kind_tag, notes, created_by)
             VALUES ({today}, {label}, {amount_in}, {amount_out}, 'especes'::public.payment_method, 'ajustement', {notes}, {uid})
             RETURNING id"
        )
        .scalar::<Uuid>()
        .await?
        .or_abort(500)
    })
    .await?;

    if request.wants_json() {
        Ok((StatusCode::CREATED, Json(json!({ "id": id, "diff": diff }))).into_response())
    } else {
        Ok(Redirect::back()
            .with("status", "Caisse ajustée.")
            .into_response())
    }
}

pub async fn destroy(
    Authenticated(user): Authenticated<User>,
    entry: CashEntry,
    request: Request,
) -> laravel::Result<Response> {
    user.authorize(CashEntryPolicy::delete, ()).await?;

    if entry.invoice_id.is_some() || entry.purchase_order_id.is_some() {
        invalid!(entry => "Les écritures liées à une facture ou un bon d'achat ne peuvent pas être supprimées.");
    }

    let eid = entry.id;
    let actor_id = user.id.to_string();
    db::transaction(async |tx| {
        db::query!(tx, "SELECT set_config('app.user_id', {actor_id}, true)")
            .select_one()
            .await?;
        db::query!(tx, "DELETE FROM cash_entries WHERE id = {eid}")
            .delete()
            .await?;
        Ok(())
    })
    .await?;

    if request.wants_json() {
        Ok(Json(json!({ "ok": true })).into_response())
    } else {
        Ok(Redirect::back()
            .with("status", "Écriture supprimée.")
            .into_response())
    }
}

pub async fn reset(
    Authenticated(user): Authenticated<User>,
    input: ValidRequest<ResetCashBookForm>,
) -> laravel::Result<Response> {
    user.authorize(CashEntryPolicy::reset, ()).await?;
    let (form, request) = input.into_parts();

    if form.confirm.trim().to_uppercase() != "REINITIALISER" {
        invalid!(confirm => "Tapez REINITIALISER pour confirmer la remise à zéro.");
    }

    let actor_id = user.id.to_string();
    let reason = form.reason.trim().to_owned();
    let summary = db::transaction(async |tx| {
        db::query!(tx, "SELECT set_config('app.user_id', {actor_id}, true)")
            .select_one()
            .await?;
        db::query!(tx, "SELECT public.reset_cash_book({reason}) AS res")
            .scalar::<serde_json::Value>()
            .await
    })
    .await?
    .unwrap_or(json!({}));

    if request.wants_json() {
        Ok(Json(json!({ "ok": true, "summary": summary })).into_response())
    } else {
        Ok(Redirect::back()
            .with("status", "La caisse a été remise à zéro.")
            .into_response())
    }
}
