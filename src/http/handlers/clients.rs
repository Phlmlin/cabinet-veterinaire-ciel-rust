use laravel::db;
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use laravel::str::Uuid;
use laravel::validation::{ValidRequest, invalid};
use serde_json::json;

use crate::models::{Client, ClientPolicy, ContractType, User, UserPolicy};
use crate::rules::GabonPhone;

#[laravel::query]
pub struct ClientsQuery {
    #[default]
    pub q: String,
    #[default]
    pub contract: String,
}

#[laravel::input]
#[validate(authorize(ClientPolicy::create))]
pub struct ClientForm {
    #[validate(required, min_length(2), max_length(120))]
    pub full_name: String,
    #[validate(required, GabonPhone)]
    pub phone: String,
    #[validate(max_length(120))]
    pub quartier: Option<String>,
    #[validate(max_length(160))]
    pub email: Option<String>,
    #[validate(max_length(240))]
    pub address: Option<String>,
    pub contract_type: Option<ContractType>,
    #[validate(max_length(1000))]
    pub notes: Option<String>,
}

#[laravel::input]
#[validate(authorize(ClientPolicy::update))]
pub struct LinkProfileForm {
    pub profile_id: Option<Uuid>,
}

#[laravel::input]
#[validate(authorize(ClientPolicy::delete))]
pub struct MotivatedDeleteForm {
    #[validate(required, min_length(2), max_length(500))]
    pub reason: String,
}

fn contract_type_str(ct: ContractType) -> &'static str {
    match ct {
        ContractType::Aucun => "aucun",
        ContractType::Ferme => "ferme",
        ContractType::Particulier => "particulier",
        ContractType::Toilettage => "toilettage",
    }
}

pub async fn index(
    Authenticated(user): Authenticated<User>,
    Query(query): Query<ClientsQuery>,
) -> laravel::Result<Page> {
    user.authorize(UserPolicy::access_backoffice, ()).await?;

    let rows = db::query!(
        "SELECT c.id, c.full_name, c.phone, c.quartier, c.email, c.address,
                c.contract_type::text AS contract_type, c.profile_id, c.created_at::text AS created_at,
                (SELECT count(*) FROM animals a WHERE a.client_id = c.id) AS animal_count,
                (SELECT count(*) FROM appointments ap WHERE ap.client_id = c.id) AS appointment_count
         FROM clients c
         ORDER BY c.created_at DESC"
    )
    .select()
    .await?
    .into_iter()
    .map(|r| -> laravel::Result<serde_json::Value> {
        Ok(json!({
            "id": r.try_get::<Uuid>("id")?,
            "full_name": r.try_get::<String>("full_name")?,
            "phone": r.try_get::<String>("phone")?,
            "quartier": r.try_get::<Option<String>>("quartier")?,
            "email": r.try_get::<Option<String>>("email")?,
            "address": r.try_get::<Option<String>>("address")?,
            "contract_type": r.try_get::<String>("contract_type")?,
            "profile_id": r.try_get::<Option<Uuid>>("profile_id")?,
            "created_at": r.try_get::<String>("created_at")?,
            "animal_count": r.try_get::<i64>("animal_count")?,
            "appointment_count": r.try_get::<i64>("appointment_count")?,
        }))
    })
    .collect::<laravel::Result<Vec<_>>>()?;

    let contract_requests = db::query!(
        "SELECT id, contract_type::text AS contract_type, full_name, phone, quartier, message
         FROM contract_requests
         WHERE status IN ('nouvelle', 'en_cours')
         ORDER BY created_at DESC"
    )
    .select()
    .await?
    .into_iter()
    .map(|r| -> laravel::Result<serde_json::Value> {
        Ok(json!({
            "id": r.try_get::<Uuid>("id")?,
            "contract_type": r.try_get::<String>("contract_type")?,
            "full_name": r.try_get::<String>("full_name")?,
            "phone": r.try_get::<String>("phone")?,
            "quartier": r.try_get::<Option<String>>("quartier")?,
            "message": r.try_get::<Option<String>>("message")?,
        }))
    })
    .collect::<laravel::Result<Vec<_>>>()?;

    Ok(inertia::render(
        "Clients/Index",
        props! {
            clients => rows,
            contractRequests => contract_requests,
            filters => json!({ "q": query.q, "contract": query.contract }),
        },
    ))
}

pub async fn show(
    Authenticated(user): Authenticated<User>,
    client: Client,
) -> laravel::Result<Page> {
    user.authorize(UserPolicy::access_backoffice, ()).await?;

    let cid = client.id;
    let animals = db::query!(
        "SELECT id, record_no, name, species, breed, sex, birth_date::text, weight_kg::float8 AS weight_kg
         FROM animals WHERE client_id = {cid} ORDER BY created_at"
    )
    .select()
    .await?
    .into_iter()
    .map(|r| -> laravel::Result<serde_json::Value> {
        Ok(json!({
            "id": r.try_get::<Uuid>("id")?,
            "record_no": r.try_get::<Option<String>>("record_no")?,
            "name": r.try_get::<String>("name")?,
            "species": r.try_get::<String>("species")?,
            "breed": r.try_get::<Option<String>>("breed")?,
            "sex": r.try_get::<Option<String>>("sex")?,
            "birth_date": r.try_get::<Option<String>>("birth_date")?,
            "weight_kg": r.try_get::<Option<f64>>("weight_kg")?,
        }))
    })
    .collect::<laravel::Result<Vec<_>>>()?;

    let appointments = db::query!(
        "SELECT id, scheduled_date::text AS scheduled_date, scheduled_time::text AS scheduled_time,
                reason, status::text AS status, is_emergency
         FROM appointments
         WHERE client_id = {cid}
         ORDER BY scheduled_date DESC, scheduled_time DESC
         LIMIT 20"
    )
    .select()
    .await?
    .into_iter()
    .map(|r| -> laravel::Result<serde_json::Value> {
        Ok(json!({
            "id": r.try_get::<Uuid>("id")?,
            "scheduled_date": r.try_get::<String>("scheduled_date")?,
            "scheduled_time": r.try_get::<String>("scheduled_time")?,
            "reason": r.try_get::<Option<String>>("reason")?,
            "status": r.try_get::<String>("status")?,
            "is_emergency": r.try_get::<bool>("is_emergency")?,
        }))
    })
    .collect::<laravel::Result<Vec<_>>>()?;

    let invoices = db::query!(
        "SELECT id, number, kind::text AS kind, status::text AS status, issue_date::text AS issue_date, total_xaf
         FROM invoices WHERE client_id = {cid} ORDER BY issue_date DESC"
    )
    .select()
    .await?
    .into_iter()
    .map(|r| -> laravel::Result<serde_json::Value> {
        Ok(json!({
            "id": r.try_get::<Uuid>("id")?,
            "number": r.try_get::<Option<String>>("number")?,
            "kind": r.try_get::<String>("kind")?,
            "status": r.try_get::<String>("status")?,
            "issue_date": r.try_get::<String>("issue_date")?,
            "total_xaf": r.try_get::<i64>("total_xaf")?,
        }))
    })
    .collect::<laravel::Result<Vec<_>>>()?;

    let linked_profile = if let Some(pid) = client.profile_id {
        db::query!(
            "SELECT id, full_name, email, is_active FROM profiles WHERE id = {pid}"
        )
        .select_one()
        .await?
        .map(|r| -> laravel::Result<serde_json::Value> {
            Ok(json!({
                "id": r.try_get::<Uuid>("id")?,
                "full_name": r.try_get::<String>("full_name")?,
                "email": r.try_get::<Option<String>>("email")?,
                "is_active": r.try_get::<bool>("is_active")?,
            }))
        })
        .transpose()?
    } else {
        None
    };

    let client_accounts = db::query!(
        "SELECT p.id, p.full_name, p.email
         FROM profiles p
         JOIN public.user_roles ur ON ur.user_id = p.id
         WHERE ur.role = 'client'
         ORDER BY p.full_name"
    )
    .select()
    .await?
    .into_iter()
    .map(|r| -> laravel::Result<serde_json::Value> {
        Ok(json!({
            "id": r.try_get::<Uuid>("id")?,
            "full_name": r.try_get::<String>("full_name")?,
            "email": r.try_get::<Option<String>>("email")?,
        }))
    })
    .collect::<laravel::Result<Vec<_>>>()?;

    Ok(inertia::render(
        "Clients/Show",
        props! {
            client => client,
            animals => animals,
            appointments => appointments,
            invoices => invoices,
            linkedProfile => linked_profile,
            clientAccounts => client_accounts,
        },
    ))
}

pub async fn store(
    Authenticated(user): Authenticated<User>,
    input: ValidRequest<ClientForm>,
) -> laravel::Result<Response> {
    user.authorize(ClientPolicy::create, ()).await?;
    let (form, request) = input.into_parts();

    let full_name = form.full_name.trim().to_owned();
    let phone = form.phone.trim().to_owned();
    let quartier = form
        .quartier
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_owned);
    let email = form
        .email
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_lowercase);
    let address = form
        .address
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_owned);
    let ctype = contract_type_str(form.contract_type.unwrap_or(ContractType::Aucun));
    let notes = form
        .notes
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_owned);

    let id = db::query!(
        "INSERT INTO clients (full_name, phone, quartier, email, address, contract_type, notes)
         VALUES ({full_name}, {phone}, {quartier}, {email}, {address}, {ctype}::public.contract_type, {notes})
         RETURNING id"
    )
    .scalar::<Uuid>()
    .await?
    .or_abort(500)?;

    if request.wants_json() {
        Ok((StatusCode::CREATED, Json(json!({ "id": id }))).into_response())
    } else {
        Ok(Redirect::to(format!("/clients/{id}"))
            .with("status", "Client créé.")
            .into_response())
    }
}

pub async fn update(
    Authenticated(user): Authenticated<User>,
    client: Client,
    input: ValidRequest<ClientForm>,
) -> laravel::Result<Response> {
    user.authorize(ClientPolicy::update, ()).await?;
    let (form, request) = input.into_parts();

    let cid = client.id;
    let actor_id = user.id.to_string();
    let full_name = form.full_name.trim().to_owned();
    let phone = form.phone.trim().to_owned();
    let quartier = form
        .quartier
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_owned);
    let email = form
        .email
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_lowercase);
    let address = form
        .address
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_owned);
    let ctype = contract_type_str(form.contract_type.unwrap_or(client.contract_type));
    let notes = form
        .notes
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_owned);

    db::transaction(async |tx| {
        db::query!(tx, "SELECT set_config('app.user_id', {actor_id}, true)")
            .select_one()
            .await?;
        db::query!(
            tx,
            "UPDATE clients
             SET full_name = {full_name}, phone = {phone}, quartier = {quartier},
                 email = {email}, address = {address},
                 contract_type = {ctype}::public.contract_type, notes = {notes}
             WHERE id = {cid}"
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
            .with("status", "Fiche client mise à jour.")
            .into_response())
    }
}

pub async fn update_profile(
    Authenticated(user): Authenticated<User>,
    client: Client,
    input: ValidRequest<LinkProfileForm>,
) -> laravel::Result<Response> {
    user.authorize(ClientPolicy::update, ()).await?;
    let (form, request) = input.into_parts();

    if let Some(pid) = form.profile_id {
        let is_client_account = db::query!(
            "SELECT EXISTS (SELECT 1 FROM public.user_roles r JOIN profiles p ON p.id=r.user_id WHERE r.user_id = {pid} AND r.role = 'client') AS ok"
        )
        .scalar::<bool>()
        .await?
        .unwrap_or(false);
        if !is_client_account {
            invalid!(profile_id => "Le compte sélectionné n'est pas un compte client.");
        }
    }

    let cid = client.id;
    let pid = form.profile_id;
    let actor_id = user.id.to_string();
    db::transaction(async |tx| {
        db::query!(tx, "SELECT set_config('app.user_id', {actor_id}, true)")
            .select_one()
            .await?;
        db::query!(tx, "UPDATE clients SET profile_id = {pid} WHERE id = {cid}")
            .update()
            .await?;
        Ok(())
    })
    .await?;

    if request.wants_json() {
        Ok(Json(json!({ "ok": true })).into_response())
    } else {
        Ok(Redirect::back()
            .with("status", "Compte relié mis à jour.")
            .into_response())
    }
}

pub async fn impact(
    Authenticated(user): Authenticated<User>,
    client: Client,
) -> laravel::Result<Json<serde_json::Value>> {
    user.authorize(ClientPolicy::delete, ()).await?;

    let cid = client.id;
    let actor_id = user.id.to_string();
    let res = db::transaction(async |tx| {
        db::query!(tx, "SELECT set_config('app.user_id', {actor_id}, true)")
            .select_one()
            .await?;
        db::query!(tx, "SELECT public.deletion_impact('client', {cid}) AS impact")
            .scalar::<serde_json::Value>()
            .await
    })
    .await?
    .unwrap_or(json!({}));

    Ok(Json(res))
}

pub async fn destroy(
    Authenticated(user): Authenticated<User>,
    client: Client,
    input: ValidRequest<MotivatedDeleteForm>,
) -> laravel::Result<Response> {
    user.authorize(ClientPolicy::delete, ()).await?;
    let (form, request) = input.into_parts();

    let cid = client.id;
    let actor_id = user.id.to_string();
    let reason = form.reason.trim().to_owned();

    let impact = db::transaction(async |tx| {
        db::query!(tx, "SELECT set_config('app.user_id', {actor_id}, true)")
            .select_one()
            .await?;
        db::query!(
            tx,
            "SELECT public.delete_client({cid}, {reason}) AS impact"
        )
        .scalar::<serde_json::Value>()
        .await
    })
    .await?
    .unwrap_or(json!({}));

    if request.wants_json() {
        Ok(Json(json!({ "ok": true, "impact": impact })).into_response())
    } else {
        Ok(Redirect::to("/clients")
            .with("status", "Client supprimé.")
            .into_response())
    }
}
