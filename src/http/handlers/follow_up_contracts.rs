use laravel::db;
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use laravel::str::Uuid;
use laravel::validation::ValidRequest;
use serde::{Deserialize, Serialize};
use serde_json::json;

use crate::models::{Client, ClientPolicy, ContractRequest, User, UserPolicy};
use crate::rules::normalize_phone_digits;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum ContractRequestStatus {
    Nouvelle,
    EnCours,
    Acceptee,
    Refusee,
}

impl ContractRequestStatus {
    fn as_str(self) -> &'static str {
        match self {
            Self::Nouvelle => "nouvelle",
            Self::EnCours => "en_cours",
            Self::Acceptee => "acceptee",
            Self::Refusee => "refusee",
        }
    }
}

#[laravel::input]
#[validate(authorize(ClientPolicy::update))]
pub struct UpdateContractRequestStatus {
    pub status: ContractRequestStatus,
}

#[laravel::input]
#[validate(authorize(ClientPolicy::create))]
pub struct LinkContractClientInput {
    pub client_id: Option<Uuid>,
}

pub async fn index(Authenticated(user): Authenticated<User>) -> laravel::Result<Page> {
    user.authorize(UserPolicy::access_backoffice, ()).await?;

    let rows = db::query!(
        "SELECT cr.id, cr.request_no, cr.contract_type::text AS contract_type, cr.full_name,
                cr.phone, cr.quartier, cr.message, cr.status, cr.client_id,
                cr.created_at::text AS created_at, c.full_name AS client_full_name
         FROM contract_requests cr
         LEFT JOIN clients c ON c.id = cr.client_id
         ORDER BY cr.created_at DESC"
    )
    .select()
    .await?
    .into_iter()
    .map(|r| -> laravel::Result<serde_json::Value> {
        Ok(json!({
            "id": r.try_get::<Uuid>("id")?,
            "request_no": r.try_get::<Option<String>>("request_no")?,
            "contract_type": r.try_get::<String>("contract_type")?,
            "full_name": r.try_get::<String>("full_name")?,
            "phone": r.try_get::<String>("phone")?,
            "quartier": r.try_get::<Option<String>>("quartier")?,
            "message": r.try_get::<Option<String>>("message")?,
            "status": r.try_get::<String>("status")?,
            "client_id": r.try_get::<Option<Uuid>>("client_id")?,
            "created_at": r.try_get::<String>("created_at")?,
            "client_full_name": r.try_get::<Option<String>>("client_full_name")?,
        }))
    })
    .collect::<laravel::Result<Vec<_>>>()?;

    let clients = Client::query().order_by(Client::full_name).get().await?;

    Ok(inertia::render(
        "FollowUpContracts",
        props! {
            requests => rows,
            clients => clients,
        },
    ))
}

pub async fn update_status(
    Authenticated(user): Authenticated<User>,
    contract_request: ContractRequest,
    Valid(form): Valid<UpdateContractRequestStatus>,
) -> laravel::Result<Redirect> {
    user.authorize(ClientPolicy::update, ()).await?;

    let req_id = contract_request.id;
    let status = form.status.as_str();
    db::query!("UPDATE contract_requests SET status = {status} WHERE id = {req_id}")
        .update()
        .await?;

    Ok(Redirect::back().with("status", "Statut mis à jour."))
}

pub async fn link_client(
    Authenticated(user): Authenticated<User>,
    contract_request: ContractRequest,
    input: ValidRequest<LinkContractClientInput>,
) -> laravel::Result<Response> {
    user.authorize(ClientPolicy::create, ()).await?;
    let (form, request) = input.into_parts();

    let req_id = contract_request.id;
    let ctype = match contract_request.contract_type {
        crate::models::ContractType::Aucun => "aucun",
        crate::models::ContractType::Ferme => "ferme",
        crate::models::ContractType::Particulier => "particulier",
        crate::models::ContractType::Toilettage => "toilettage",
    };

    let target_client_id = match form.client_id {
        Some(cid) => {
            Client::find_or_fail(cid).await?;
            cid
        }
        None => {
            let target_norm = normalize_phone_digits(&contract_request.phone);
            let existing = Client::all().await?.into_iter().find(|c| {
                if !target_norm.is_empty() {
                    normalize_phone_digits(&c.phone) == target_norm
                } else {
                    c.phone.trim() == contract_request.phone.trim()
                }
            });

            if let Some(c) = existing {
                c.id
            } else {
                let full_name = contract_request.full_name.trim().to_owned();
                let phone = contract_request.phone.trim().to_owned();
                let quartier = contract_request.quartier.clone();
                db::query!(
                    "INSERT INTO clients (full_name, phone, quartier, contract_type)
                     VALUES ({full_name}, {phone}, {quartier}, {ctype}::public.contract_type)
                     RETURNING id"
                )
                .scalar::<Uuid>()
                .await?
                .or_abort(500)?
            }
        }
    };

    db::transaction(async |tx| {
        db::query!(
            tx,
            "UPDATE clients SET contract_type = {ctype}::public.contract_type WHERE id = {target_client_id}"
        )
        .update()
        .await?;
        db::query!(
            tx,
            "UPDATE contract_requests SET status = 'acceptee', client_id = {target_client_id} WHERE id = {req_id}"
        )
        .update()
        .await?;
        Ok(())
    })
    .await?;

    if request.wants_json() {
        Ok(Json(json!({ "ok": true, "clientId": target_client_id })).into_response())
    } else {
        Ok(Redirect::back()
            .with("status", "Demande rattachée au client.")
            .into_response())
    }
}
