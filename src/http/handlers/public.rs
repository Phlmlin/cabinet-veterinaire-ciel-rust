use laravel::db;
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use laravel::str::Uuid;
use laravel::time::civil::{Date, Time};
use laravel::validation::{ValidRequest, invalid};
use serde::{Deserialize, Serialize};
use serde_json::json;

use crate::http::handlers::auth::issue_client_link_token;
use crate::models::OpeningHour;
use crate::rules::{GabonPhone, HhmmTime, NonSundayIsoDate};

#[derive(Debug, thiserror::Error)]
#[error("{0}")]
struct TxSignal(&'static str);

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum PublicContractType {
    Ferme,
    Particulier,
    Toilettage,
}

impl PublicContractType {
    fn as_str(self) -> &'static str {
        match self {
            Self::Ferme => "ferme",
            Self::Particulier => "particulier",
            Self::Toilettage => "toilettage",
        }
    }
}

#[derive(Debug, Serialize, Deserialize)]
pub struct SlotDto {
    pub slot_time: String,
    pub remaining: i32,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct DayAvailabilityDto {
    pub day: String,
    pub is_open: bool,
    pub total_slots: i32,
    pub free_slots: i32,
}

#[laravel::query]
pub struct SlotsQuery {
    pub representation_id: Option<Uuid>,
    #[default]
    pub date: String,
}

#[laravel::query]
pub struct AvailabilityRangeQuery {
    pub representation_id: Option<Uuid>,
    #[default]
    pub from: String,
    #[default]
    pub to: String,
}

#[laravel::input]
#[validate(anyone)]
pub struct PublicBookingForm {
    pub representation_id: Option<Uuid>,
    #[validate(required, min_length(2), max_length(120))]
    pub full_name: String,
    #[validate(required, GabonPhone)]
    pub phone: String,
    #[validate(max_length(120))]
    pub quartier: Option<String>,
    #[validate(max_length(160))]
    pub email: Option<String>,
    #[validate(required, min_length(1), max_length(80))]
    pub animal_name: String,
    #[validate(required, min_length(2), max_length(60))]
    pub species: String,
    #[validate(required, min_length(2), max_length(600))]
    pub reason: String,
    #[validate(required, NonSundayIsoDate)]
    pub date: String,
    #[validate(required, HhmmTime)]
    pub time: String,
    #[serde(default)]
    pub is_emergency: bool,
    pub website: Option<String>,
}

#[laravel::input]
#[validate(anyone)]
pub struct PublicContractForm {
    pub contract_type: PublicContractType,
    #[validate(required, min_length(2), max_length(120))]
    pub full_name: String,
    #[validate(required, GabonPhone)]
    pub phone: String,
    #[validate(max_length(120))]
    pub quartier: Option<String>,
    #[validate(max_length(1000))]
    pub message: Option<String>,
    pub website: Option<String>,
}

pub fn validate_optional_email(email: Option<&str>) -> Option<String> {
    let trimmed = email.unwrap_or("").trim().to_lowercase();
    if trimmed.is_empty() {
        return None;
    }
    Some(trimmed)
}

pub fn is_plausible_email(email: &str) -> bool {
    let Some((local, domain)) = email.split_once('@') else {
        return false;
    };
    !local.is_empty() && !domain.is_empty() && domain.contains('.') && !email.chars().any(char::is_whitespace)
}

async fn load_opening_hours() -> laravel::Result<Vec<OpeningHour>> {
    OpeningHour::query()
        .filter(OpeningHour::representation_id.eq(crate::models::representation_owendo()))
        .order_by(OpeningHour::weekday)
        .order_by(OpeningHour::opens_at)
        .get()
        .await
}

pub async fn home() -> laravel::Result<Page> {
    let opening_hours = load_opening_hours().await?;
    Ok(inertia::render("Welcome", props! { openingHours => opening_hours }))
}

pub async fn services() -> laravel::Result<Page> {
    let opening_hours = load_opening_hours().await?;
    Ok(inertia::render(
        "Public/Services",
        props! { openingHours => opening_hours },
    ))
}

pub async fn about() -> laravel::Result<Page> {
    let opening_hours = load_opening_hours().await?;
    Ok(inertia::render(
        "Public/About",
        props! { openingHours => opening_hours },
    ))
}

pub async fn contact() -> laravel::Result<Page> {
    let opening_hours = load_opening_hours().await?;
    Ok(inertia::render(
        "Public/Contact",
        props! { openingHours => opening_hours },
    ))
}

pub async fn legal() -> Page {
    inertia::render("Public/Legal", props! {})
}

pub async fn booking_show() -> laravel::Result<Page> {
    let opening_hours = load_opening_hours().await?;
    Ok(inertia::render(
        "Public/Booking",
        props! { openingHours => opening_hours },
    ))
}

pub async fn available_slots(Query(query): Query<SlotsQuery>) -> laravel::Result<Response> {
    let Ok(date) = query.date.trim().parse::<Date>() else {
        return Err(laravel::abort(400));
    };

    let location = query.representation_id;
    let rows = db::query!(
        "SELECT slot_time::text AS slot_time, remaining
         FROM public.branch_slots({location}, {date})"
    )
    .select()
    .await
    .map_err(|err| {
        if err.to_string().contains("REPRESENTATION_INDISPONIBLE") {
            laravel::abort(422)
        } else {
            err
        }
    })?;

    let mut slots = Vec::with_capacity(rows.len());
    for row in rows {
        slots.push(SlotDto {
            slot_time: row.try_get("slot_time")?,
            remaining: row.try_get("remaining")?,
        });
    }

    Ok(Json(slots).into_response())
}

pub async fn availability_range(Query(query): Query<AvailabilityRangeQuery>) -> laravel::Result<Response> {
    let Ok(from_date) = query.from.trim().parse::<Date>() else {
        return Err(laravel::abort(400));
    };
    let Ok(to_date) = query.to.trim().parse::<Date>() else {
        return Err(laravel::abort(400));
    };
    if to_date < from_date {
        return Err(laravel::abort(400));
    }

    let location = query.representation_id;
    let rows = match db::query!(
        "SELECT day::text AS day, is_open, total_slots, free_slots
         FROM public.branch_availability({location}, {from_date}, {to_date})"
    )
    .select()
    .await
    {
        Ok(rows) => rows,
        Err(err) if err.to_string().contains("REPRESENTATION_INDISPONIBLE") => return Err(laravel::abort(422)),
        Err(err) if err.to_string().contains("Periode trop longue") => {
            return Err(laravel::abort(400));
        }
        Err(err) => return Err(err),
    };

    let mut days = Vec::with_capacity(rows.len());
    for row in rows {
        days.push(DayAvailabilityDto {
            day: row.try_get("day")?,
            is_open: row.try_get("is_open")?,
            total_slots: row.try_get("total_slots")?,
            free_slots: row.try_get("free_slots")?,
        });
    }

    Ok(Json(days).into_response())
}

pub async fn booking_store(input: ValidRequest<PublicBookingForm>) -> laravel::Result<Response> {
    let (form, request) = input.into_parts();
    if form.website.as_deref().is_some_and(|w| !w.trim().is_empty()) {
        return if request.wants_json() {
            Ok(Json(json!({ "ok": true, "linkToken": null, "hasAccount": false })).into_response())
        } else {
            Ok(Redirect::back().with("status", "Demande envoyée.").into_response())
        };
    }

    let email = validate_optional_email(form.email.as_deref());
    if let Some(ref e) = email
        && !is_plausible_email(e)
    {
        invalid!(email => "Adresse e-mail invalide.");
    }

    let date: Date = form.date.trim().parse().map_err(|_| laravel::abort(422))?;
    let time: Time = form.time.trim().parse().map_err(|_| laravel::abort(422))?;

    let full_name = form.full_name.trim().to_owned();
    let phone = form.phone.trim().to_owned();
    let quartier = form.quartier.as_deref().unwrap_or("").trim().to_owned();
    let animal_name = form.animal_name.trim().to_owned();
    let species = form.species.trim().to_owned();
    let reason = form.reason.trim().to_owned();
    let is_emergency = form.is_emergency;
    let location = form.representation_id;

    enum BookingOutcome {
        Booked {
            appointment_id: Uuid,
            link_token: Option<String>,
            has_account: bool,
        },
        TooManyRequests,
        SlotPast,
        SlotUnavailable,
        SlotFull,
    }

    let result = db::transaction(async |tx| {
        db::query!(tx, "SELECT pg_advisory_xact_lock(hashtext({phone}))")
            .select_one()
            .await?;

        let recent_count = db::query!(
            tx,
            "SELECT count(*) FROM public.appointments
             WHERE contact_phone = {phone} AND created_at >= NOW() - interval '1 hour'"
        )
        .scalar::<i64>()
        .await?
        .unwrap_or(0);

        if recent_count >= 3 {
            return Err(TxSignal("TROP_DE_DEMANDES").into());
        }

        let appointment_id = db::query!(
            tx,
            "SELECT public.book_at_representation({location},
                {full_name}, {phone}, {quartier}, {animal_name}, {species},
                {reason}, {date}, {time}, {is_emergency}, {email}
            ) AS appointment_id"
        )
        .scalar::<Uuid>()
        .await?
        .ok_or_else(|| laravel::Error::from(TxSignal("CRENEAU_INDISPONIBLE")))?;

        let client_id = db::query!(
            tx,
            "SELECT clinic_private.get_appointment_client_id({appointment_id}) AS client_id"
        )
        .scalar::<Option<Uuid>>()
        .await?
        .flatten();

        let link_token = if let Some(cid) = client_id {
            let allowed = db::query!(tx, "SELECT clinic_private.client_link_allowed({cid}) AS allowed")
                .scalar::<bool>()
                .await?
                .unwrap_or(false);
            if allowed {
                Some(issue_client_link_token(cid, appointment_id)?)
            } else {
                None
            }
        } else {
            None
        };

        let email_check = email.as_deref().unwrap_or("");
        let has_account = db::query!(
            tx,
            "SELECT clinic_private.has_clinic_account({email_check}, {phone}) AS has_account"
        )
        .scalar::<bool>()
        .await?
        .unwrap_or(false);

        Ok((appointment_id, link_token, has_account))
    })
    .await;

    let outcome = match result {
        Ok((appointment_id, link_token, has_account)) => BookingOutcome::Booked {
            appointment_id,
            link_token,
            has_account,
        },
        Err(err) => {
            let msg = err.to_string();
            if msg.contains("TROP_DE_DEMANDES") {
                BookingOutcome::TooManyRequests
            } else if msg.contains("REPRESENTATION_INDISPONIBLE") {
                invalid!(representation_id => "Choisissez un cabinet ouvert à la réservation.");
            } else if msg.contains("CRENEAU_PASSE") {
                BookingOutcome::SlotPast
            } else if msg.contains("CRENEAU_INDISPONIBLE") {
                BookingOutcome::SlotUnavailable
            } else if msg.contains("CRENEAU_COMPLET") {
                BookingOutcome::SlotFull
            } else {
                return Err(err);
            }
        }
    };

    match outcome {
        BookingOutcome::TooManyRequests => {
            if request.wants_json() {
                Ok((
                    StatusCode::TOO_MANY_REQUESTS,
                    Json(json!({
                        "ok": false,
                        "code": "TROP_DE_DEMANDES",
                        "message": "Vous avez déjà envoyé plusieurs demandes récemment. Appelez le cabinet si c'est urgent."
                    })),
                )
                    .into_response())
            } else {
                invalid!(phone => "Trop de demandes envoyées récemment avec ce numéro.");
            }
        }
        BookingOutcome::SlotPast => {
            invalid!(time => "Ce créneau est déjà passé. Choisissez un horaire ultérieur.");
        }
        BookingOutcome::SlotUnavailable => {
            invalid!(time => "Ce créneau n'est pas ouvert sur cette date.");
        }
        BookingOutcome::SlotFull => {
            invalid!(time => "Ce créneau est complet. Choisissez un autre horaire ou cochez urgence.");
        }
        BookingOutcome::Booked {
            appointment_id,
            link_token,
            has_account,
        } => {
            crate::mail::queue_staff_appointment_alert(
                appointment_id,
                "Nouvelle demande de RDV",
                "Une nouvelle demande de rendez-vous vient d'être soumise en ligne.",
            )
            .await;
            crate::mail::queue_appointment_status_mail(
                appointment_id,
                "Demande de rendez-vous reçue — Cabinet Vétérinaire CIEL",
                "Votre demande de rendez-vous a bien été enregistrée. Notre équipe vous la confirmera très rapidement.",
                None,
            )
            .await;

            if request.wants_json() {
                Ok((
                    StatusCode::CREATED,
                    Json(json!({
                        "ok": true,
                        "appointmentId": appointment_id,
                        "linkToken": link_token,
                        "hasAccount": has_account,
                    })),
                )
                    .into_response())
            } else {
                Ok(Redirect::back()
                    .with(
                        "status",
                        "Demande de rendez-vous enregistrée. À confirmer par le cabinet.",
                    )
                    .into_response())
            }
        }
    }
}

pub async fn contracts_show() -> Page {
    inertia::render("Public/FollowUpContracts", props! {})
}

pub async fn contracts_store(input: ValidRequest<PublicContractForm>) -> laravel::Result<Response> {
    let (form, request) = input.into_parts();
    if form.website.as_deref().is_some_and(|w| !w.trim().is_empty()) {
        return if request.wants_json() {
            Ok(Json(json!({ "ok": true })).into_response())
        } else {
            Ok(Redirect::back().with("status", "Demande envoyée.").into_response())
        };
    }

    let ctype = form.contract_type.as_str();
    let full_name = form.full_name.trim().to_owned();
    let phone = form.phone.trim().to_owned();
    let quartier = form
        .quartier
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_owned);
    let message = form
        .message
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_owned);

    enum ContractOutcome {
        Created { id: Uuid, request_no: Option<String> },
        TooManyRequests,
    }

    let outcome = db::transaction(async |tx| {
        db::query!(tx, "SELECT pg_advisory_xact_lock(hashtext({phone}))")
            .select_one()
            .await?;

        let recent_count = db::query!(
            tx,
            "SELECT count(*) FROM public.contract_requests
             WHERE phone = {phone} AND created_at >= NOW() - interval '1 hour'"
        )
        .scalar::<i64>()
        .await?
        .unwrap_or(0);

        if recent_count >= 3 {
            return Ok(ContractOutcome::TooManyRequests);
        }

        let row = db::query!(
            tx,
            "INSERT INTO public.contract_requests (contract_type, full_name, phone, quartier, message)
             VALUES ({ctype}::public.contract_type, {full_name}, {phone}, {quartier}, {message})
             RETURNING id, request_no"
        )
        .select_one()
        .await?
        .or_abort(500)?;

        Ok(ContractOutcome::Created {
            id: row.try_get("id")?,
            request_no: row.try_get("request_no")?,
        })
    })
    .await?;

    match outcome {
        ContractOutcome::TooManyRequests => {
            if request.wants_json() {
                Ok((
                    StatusCode::TOO_MANY_REQUESTS,
                    Json(json!({
                        "ok": false,
                        "code": "TROP_DE_DEMANDES",
                        "message": "Vous avez déjà envoyé plusieurs demandes récemment."
                    })),
                )
                    .into_response())
            } else {
                invalid!(phone => "Trop de demandes envoyées récemment avec ce numéro.");
            }
        }
        ContractOutcome::Created { id, request_no } => {
            if request.wants_json() {
                Ok((
                    StatusCode::CREATED,
                    Json(json!({
                        "ok": true,
                        "id": id,
                        "requestNo": request_no,
                    })),
                )
                    .into_response())
            } else {
                Ok(Redirect::back()
                    .with("status", "Demande de contrat enregistrée.")
                    .into_response())
            }
        }
    }
}
