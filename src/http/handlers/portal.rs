use laravel::db;
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use laravel::str::Uuid;
use laravel::time::civil::{Date, Time};
use laravel::validation::{ValidRequest, invalid};
use serde::{Deserialize, Serialize};
use serde_json::json;

use crate::http::handlers::public::{is_plausible_email, validate_optional_email};
use crate::models::{Appointment, Client, User, UserPolicy};
use crate::rules::{GabonPhone, HhmmTime, NonSundayIsoDate};

#[laravel::query]
pub struct PortalViewQuery {
    #[default]
    pub vue: String,
}

#[laravel::input]
#[validate(authenticated)]
pub struct PortalBookingForm {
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
}

#[laravel::input]
#[validate(authenticated)]
pub struct PortalProfileForm {
    #[validate(required, min_length(2), max_length(120))]
    pub full_name: String,
    #[validate(required, GabonPhone)]
    pub phone: String,
    #[validate(max_length(120))]
    pub quartier: Option<String>,
    #[validate(max_length(160))]
    pub email: Option<String>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct PortalAnimalForm {
    #[validate(required, min_length(1), max_length(80))]
    pub name: String,
    #[validate(required, min_length(2), max_length(60))]
    pub species: String,
    #[validate(max_length(80))]
    pub breed: Option<String>,
    #[validate(max_length(20))]
    pub sex: Option<String>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct PortalRescheduleForm {
    #[validate(required, NonSundayIsoDate)]
    pub date: String,
    #[validate(required, HhmmTime)]
    pub time: String,
}

#[derive(Debug, thiserror::Error)]
#[error("{0}")]
struct PortalTxSignal(&'static str);

#[derive(Serialize, Deserialize)]
struct PortalPrescription {
    pub id: Uuid,
    pub prescribed_on: Date,
    pub content: Option<String>,
    pub animal_id: Uuid,
    pub animal_name: String,
    pub items: Vec<serde_json::Value>,
}

#[laravel::auth::page(home)]
pub async fn portal(
    Authenticated(user): Authenticated<User>,
    Query(query): Query<PortalViewQuery>,
) -> laravel::Result<Page> {
    user.authorize(UserPolicy::access_portal, ()).await?;

    let vue = match query.vue.as_str() {
        "apercu" | "nouveau-rdv" | "rdv" | "animaux" | "factures" => query.vue,
        _ => "apercu".to_owned(),
    };

    let clients = Client::query()
        .filter(Client::profile_id.eq(user.id))
        .get()
        .await?;

    let primary_client = clients.first().cloned();
    let client_ids: Vec<Uuid> = clients.iter().map(|c| c.id).collect();

    if client_ids.is_empty() {
        return Ok(inertia::render(
            "Portal",
            props! {
                vue => vue,
                hasClient => false,
                primaryClient => serde_json::Value::Null,
                animals => json!([]),
                appointments => json!([]),
                invoices => json!([]),
                payments => json!([]),
                consultations => json!([]),
                vaccinations => json!([]),
                prescriptions => json!([]),
                contractRequests => json!([]),
            },
        ));
    }

    let uid = user.id;
    let animals = db::query!(
        "SELECT a.id, a.record_no, a.client_id, a.name, a.species, a.breed, a.sex, a.birth_date::text, a.weight_kg::float8 AS weight_kg
         FROM public.animals a
         JOIN public.clients c ON c.id = a.client_id
         WHERE c.profile_id = {uid}
         ORDER BY a.created_at DESC"
    )
    .select()
    .await?
    .into_iter()
    .map(|r| -> laravel::Result<serde_json::Value> {
        Ok(json!({
            "id": r.try_get::<Uuid>("id")?,
            "record_no": r.try_get::<Option<String>>("record_no")?,
            "client_id": r.try_get::<Uuid>("client_id")?,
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
        "SELECT l.name AS representation_name, ap.representation_id, ap.id, ap.client_id, ap.animal_id, ap.animal_name, ap.species, ap.reason,
                ap.scheduled_date::text AS scheduled_date, ap.scheduled_time::text AS scheduled_time,
                ap.is_emergency, ap.status::text AS status, ap.source, ap.cancellation_reason,
                an.name AS linked_animal_name, an.species AS linked_animal_species
         FROM public.appointments ap
         JOIN public.representations l ON l.id=ap.representation_id
         JOIN public.clients c ON c.id = ap.client_id
         LEFT JOIN public.animals an ON an.id = ap.animal_id
         WHERE c.profile_id = {uid}
         ORDER BY ap.scheduled_date DESC, ap.scheduled_time DESC"
    )
    .select()
    .await?
    .into_iter()
    .map(|r| -> laravel::Result<serde_json::Value> {
        Ok(json!({
            "id": r.try_get::<Uuid>("id")?,
            "representation_id": r.try_get::<Uuid>("representation_id")?,
            "client_id": r.try_get::<Option<Uuid>>("client_id")?,
            "animal_id": r.try_get::<Option<Uuid>>("animal_id")?,
            "animal_name": r.try_get::<Option<String>>("animal_name")?,
            "species": r.try_get::<Option<String>>("species")?,
            "reason": r.try_get::<Option<String>>("reason")?,
            "scheduled_date": r.try_get::<String>("scheduled_date")?,
            "representation_name": r.try_get::<String>("representation_name")?,
            "scheduled_time": r.try_get::<String>("scheduled_time")?,
            "is_emergency": r.try_get::<bool>("is_emergency")?,
            "status": r.try_get::<String>("status")?,
            "source": r.try_get::<String>("source")?,
            "cancellation_reason": r.try_get::<Option<String>>("cancellation_reason")?,
            "linked_animal_name": r.try_get::<Option<String>>("linked_animal_name")?,
            "linked_animal_species": r.try_get::<Option<String>>("linked_animal_species")?,
        }))
    })
    .collect::<laravel::Result<Vec<_>>>()?;

    let invoices = db::query!(
        "SELECT i.id, i.number, i.kind::text AS kind, i.status::text AS status,
                i.issue_date::text AS issue_date, i.total_xaf, i.paid_at::text AS paid_at
         FROM public.invoices i
         JOIN public.clients c ON c.id = i.client_id
         WHERE c.profile_id = {uid}
         ORDER BY i.issue_date DESC"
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
            "paid_at": r.try_get::<Option<String>>("paid_at")?,
        }))
    })
    .collect::<laravel::Result<Vec<_>>>()?;

    let payments = db::query!(
        "SELECT p.invoice_id, p.amount_xaf
         FROM public.payments p
         JOIN public.invoices i ON i.id = p.invoice_id
         JOIN public.clients c ON c.id = i.client_id
         WHERE c.profile_id = {uid}"
    )
    .select()
    .await?
    .into_iter()
    .map(|r| -> laravel::Result<serde_json::Value> {
        Ok(json!({
            "invoice_id": r.try_get::<Uuid>("invoice_id")?,
            "amount_xaf": r.try_get::<i64>("amount_xaf")?,
        }))
    })
    .collect::<laravel::Result<Vec<_>>>()?;

    // Seules les données publiables au client (client_summary), jamais les notes internes ou diagnostics privés hors client_consultations.
    let consultations = db::query!(
        "SELECT co.id, co.consult_date::text AS consult_date, co.client_summary, co.animal_id, an.name AS animal_name
         FROM public.consultations co
         JOIN public.animals an ON an.id = co.animal_id
         JOIN public.clients c ON c.id = an.client_id
         WHERE c.profile_id = {uid}
         ORDER BY co.consult_date DESC"
    )
    .select()
    .await?
    .into_iter()
    .map(|r| -> laravel::Result<serde_json::Value> {
        Ok(json!({
            "id": r.try_get::<Uuid>("id")?,
            "consult_date": r.try_get::<String>("consult_date")?,
            "client_summary": r.try_get::<Option<String>>("client_summary")?,
            "animal_id": r.try_get::<Uuid>("animal_id")?,
            "animal_name": r.try_get::<String>("animal_name")?,
        }))
    })
    .collect::<laravel::Result<Vec<_>>>()?;

    let vaccinations = db::query!(
        "SELECT v.id, v.vaccine, v.given_on::text AS given_on, v.next_due::text AS next_due, v.animal_id, an.name AS animal_name
         FROM public.vaccinations v
         JOIN public.animals an ON an.id = v.animal_id
         JOIN public.clients c ON c.id = an.client_id
         WHERE c.profile_id = {uid}
         ORDER BY v.given_on DESC"
    )
    .select()
    .await?
    .into_iter()
    .map(|r| -> laravel::Result<serde_json::Value> {
        Ok(json!({
            "id": r.try_get::<Uuid>("id")?,
            "vaccine": r.try_get::<String>("vaccine")?,
            "given_on": r.try_get::<String>("given_on")?,
            "next_due": r.try_get::<Option<String>>("next_due")?,
            "animal_id": r.try_get::<Uuid>("animal_id")?,
            "animal_name": r.try_get::<String>("animal_name")?,
        }))
    })
    .collect::<laravel::Result<Vec<_>>>()?;

    // Ordonnances validées uniquement (`validated = true`).
    let prescription_rows = db::query!(
        "SELECT pr.id, pr.prescribed_on, pr.content, pr.animal_id, an.name AS animal_name
         FROM public.prescriptions pr
         JOIN public.animals an ON an.id = pr.animal_id
         JOIN public.clients c ON c.id = an.client_id
         WHERE c.profile_id = {uid} AND pr.validated = true
         ORDER BY pr.prescribed_on DESC"
    )
    .select()
    .await?;

    let item_rows = db::query!(
        "SELECT pi.id, pi.prescription_id, pi.medication, pi.dosage, pi.duration, pi.quantity, pi.notes
         FROM public.prescription_items pi
         JOIN public.prescriptions pr ON pr.id = pi.prescription_id
         JOIN public.animals an ON an.id = pr.animal_id
         JOIN public.clients c ON c.id = an.client_id
         WHERE c.profile_id = {uid} AND pr.validated = true"
    )
    .select()
    .await?;

    let mut prescriptions = Vec::with_capacity(prescription_rows.len());
    for pr in prescription_rows {
        let pid: Uuid = pr.try_get("id")?;
        let mut items = Vec::new();
        for item in &item_rows {
            if item.try_get::<Uuid>("prescription_id")? == pid {
                items.push(json!({
                    "id": item.try_get::<Uuid>("id")?,
                    "medication": item.try_get::<String>("medication")?,
                    "dosage": item.try_get::<Option<String>>("dosage")?,
                    "duration": item.try_get::<Option<String>>("duration")?,
                    "quantity": item.try_get::<Option<String>>("quantity")?,
                    "notes": item.try_get::<Option<String>>("notes")?,
                }));
            }
        }
        prescriptions.push(PortalPrescription {
            id: pid,
            prescribed_on: pr.try_get("prescribed_on")?,
            content: pr.try_get("content")?,
            animal_id: pr.try_get("animal_id")?,
            animal_name: pr.try_get("animal_name")?,
            items,
        });
    }

    let contract_requests = db::query!(
        "SELECT cr.id, cr.request_no, cr.contract_type::text AS contract_type,
                cr.status, cr.quartier, cr.message, cr.created_at::text AS created_at
         FROM public.contract_requests cr
         WHERE EXISTS (
             SELECT 1 FROM public.clients c
             WHERE c.profile_id = {uid}
               AND (cr.client_id = c.id
                    OR (public.norm_phone(cr.phone) <> '' AND public.norm_phone(cr.phone) = public.norm_phone(c.phone)))
         )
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
            "status": r.try_get::<String>("status")?,
            "quartier": r.try_get::<Option<String>>("quartier")?,
            "message": r.try_get::<Option<String>>("message")?,
            "created_at": r.try_get::<String>("created_at")?,
        }))
    })
    .collect::<laravel::Result<Vec<_>>>()?;

    Ok(inertia::render(
        "Portal",
        props! {
            vue => vue,
            hasClient => true,
            primaryClient => primary_client,
            animals => animals,
            appointments => appointments,
            invoices => invoices,
            payments => payments,
            consultations => consultations,
            vaccinations => vaccinations,
            prescriptions => prescriptions,
            contractRequests => contract_requests,
        },
    ))
}

pub async fn book_appointment(
    Authenticated(user): Authenticated<User>,
    input: ValidRequest<PortalBookingForm>,
) -> laravel::Result<Response> {
    user.authorize(UserPolicy::access_portal, ()).await?;
    let (form, request) = input.into_parts();

    let email = validate_optional_email(form.email.as_deref()).or_else(|| Some(user.email.clone()));
    if let Some(ref e) = email
        && !is_plausible_email(e)
    {
        invalid!(email => "Adresse e-mail invalide.");
    }

    let date: Date = form
        .date
        .trim()
        .parse()
        .map_err(|_| laravel::abort(422))?;
    let time: Time = form
        .time
        .trim()
        .parse()
        .map_err(|_| laravel::abort(422))?;

    let full_name = form.full_name.trim().to_owned();
    let phone = form.phone.trim().to_owned();
    let quartier = form.quartier.as_deref().unwrap_or("").trim().to_owned();
    let animal_name = form.animal_name.trim().to_owned();
    let species = form.species.trim().to_owned();
    let reason = form.reason.trim().to_owned();
    let is_emergency = form.is_emergency;
    let location = form.representation_id;
    let uid = user.id;

    enum PortalBookResult {
        Booked { appointment_id: Uuid },
        SlotPast,
        SlotUnavailable,
        SlotFull,
    }

    let result = db::transaction(async |tx| {
        let appointment_id = db::query!(
            tx,
            "SELECT public.book_at_representation({location},
                {full_name}, {phone}, {quartier}, {animal_name}, {species},
                {reason}, {date}, {time}, {is_emergency}, {email}
            ) AS appointment_id"
        )
        .scalar::<Uuid>()
        .await?
        .ok_or_else(|| laravel::Error::from(PortalTxSignal("CRENEAU_INDISPONIBLE")))?;

        if let Some(cid) = db::query!(
            tx,
            "SELECT clinic_private.get_appointment_client_id({appointment_id}) AS client_id"
        )
        .scalar::<Option<Uuid>>()
        .await?
        .flatten()
        {
            let allowed = db::query!(
                tx,
                "SELECT clinic_private.client_link_allowed({cid}) AS allowed"
            )
            .scalar::<bool>()
            .await?
            .unwrap_or(false);
            if allowed {
                db::query!(
                    tx,
                    "SELECT clinic_private.claim_client_link({uid}, {cid}, {full_name}, {phone})"
                )
                .select_one()
                .await?;
            }
        }

        Ok(appointment_id)
    })
    .await;

    let outcome = match result {
        Ok(appointment_id) => PortalBookResult::Booked { appointment_id },
        Err(err) => {
            let msg = err.to_string();
            if msg.contains("REPRESENTATION_INDISPONIBLE") {
                invalid!(representation_id => "Choisissez un cabinet ouvert à la réservation.");
            } else if msg.contains("CRENEAU_PASSE") {
                PortalBookResult::SlotPast
            } else if msg.contains("CRENEAU_INDISPONIBLE") {
                PortalBookResult::SlotUnavailable
            } else if msg.contains("CRENEAU_COMPLET") {
                PortalBookResult::SlotFull
            } else {
                return Err(err);
            }
        }
    };

    match outcome {
        PortalBookResult::SlotPast => {
            invalid!(time => "Ce créneau est déjà passé. Choisissez un horaire ultérieur.");
        }
        PortalBookResult::SlotUnavailable => {
            invalid!(time => "Ce créneau n'est pas ouvert sur cette date.");
        }
        PortalBookResult::SlotFull => {
            invalid!(time => "Ce créneau est complet.");
        }
        PortalBookResult::Booked { appointment_id } => {
            crate::mail::queue_staff_appointment_alert(
                appointment_id,
                "Nouvelle demande de RDV (portail)",
                "Un client connecté vient de demander un rendez-vous depuis son espace personnel.",
            )
            .await;

            if request.wants_json() {
                Ok((
                    StatusCode::CREATED,
                    Json(json!({ "ok": true, "appointmentId": appointment_id })),
                )
                    .into_response())
            } else {
                Ok(Redirect::to("/portail?vue=rdv")
                    .with("status", "Demande de rendez-vous enregistrée.")
                    .into_response())
            }
        }
    }
}

pub async fn cancel_appointment(
    Authenticated(user): Authenticated<User>,
    appointment: Appointment,
    request: Request,
) -> laravel::Result<Response> {
    user.authorize(UserPolicy::access_portal, ()).await?;

    let uid = user.id;
    let appt_id = appointment.id;
    let cancelled = db::query!(
        "SELECT clinic_private.cancel_client_appointment({uid}, {appt_id}) AS cancelled"
    )
    .scalar::<bool>()
    .await?
    .unwrap_or(false);

    if !cancelled {
        return if request.wants_json() {
            Ok((
                StatusCode::UNPROCESSABLE_ENTITY,
                Json(json!({
                    "ok": false,
                    "code": "ANNULATION_IMPOSSIBLE",
                    "message": "Impossible d'annuler cette demande."
                })),
            )
                .into_response())
        } else {
            invalid!(appointment => "Impossible d'annuler cette demande.");
        };
    }

    crate::mail::queue_staff_appointment_alert(
        appt_id,
        "Annulation RDV client",
        "Un client a annulé sa demande de rendez-vous depuis son espace personnel. Le créneau est libéré.",
    )
    .await;

    if request.wants_json() {
        Ok(Json(json!({ "ok": true })).into_response())
    } else {
        Ok(Redirect::back().with("status", "Demande annulée.").into_response())
    }
}

pub async fn update_profile(
    Authenticated(user): Authenticated<User>,
    input: ValidRequest<PortalProfileForm>,
) -> laravel::Result<Response> {
    user.authorize(UserPolicy::access_portal, ()).await?;
    let (form, request) = input.into_parts();

    let email = validate_optional_email(form.email.as_deref());
    if let Some(ref e) = email
        && !is_plausible_email(e)
    {
        invalid!(email => "Adresse e-mail invalide.");
    }

    let full_name = form.full_name.trim().to_owned();
    let phone = form.phone.trim().to_owned();
    let quartier = form
        .quartier
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_owned);
    let uid = user.id;

    let updated = db::query!(
        "UPDATE public.clients
         SET full_name = {full_name},
             phone = {phone},
             quartier = {quartier},
             email = {email}
         WHERE profile_id = {uid}"
    )
    .update()
    .await?;

    if updated == 0 {
        invalid!(full_name => "Aucun dossier client rattaché à votre compte.");
    }

    if request.wants_json() {
        Ok(Json(json!({ "ok": true })).into_response())
    } else {
        Ok(Redirect::back()
            .with("status", "Coordonnées mises à jour.")
            .into_response())
    }
}

pub async fn store_animal(
    Authenticated(user): Authenticated<User>,
    input: ValidRequest<PortalAnimalForm>,
) -> laravel::Result<Response> {
    user.authorize(UserPolicy::access_portal, ()).await?;
    let (form, request) = input.into_parts();

    let uid = user.id;
    let client_row = db::query!(
        "SELECT id, representation_id FROM public.clients WHERE profile_id = {uid} ORDER BY created_at ASC LIMIT 1"
    )
    .select_one()
    .await?;

    let Some(r) = client_row else {
        invalid!(name => "Prenez d'abord un rendez-vous ou contactez le cabinet pour créer votre dossier.");
    };
    let client_id: Uuid = r.try_get("id")?;
    let representation_id: Uuid = r.try_get("representation_id")?;

    let name = form.name.trim().to_owned();
    let species = form.species.trim().to_owned();
    let breed = form
        .breed
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_owned);
    let sex = form
        .sex
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_owned);

    let animal_id = db::query!(
        "INSERT INTO public.animals (representation_id, client_id, name, species, breed, sex)
         VALUES ({representation_id}, {client_id}, {name}, {species}, {breed}, {sex})
         RETURNING id"
    )
    .scalar::<Uuid>()
    .await?
    .or_abort(500)?;

    if request.wants_json() {
        Ok((StatusCode::CREATED, Json(json!({ "ok": true, "id": animal_id }))).into_response())
    } else {
        Ok(Redirect::back()
            .with("status", "Animal ajouté à votre dossier.")
            .into_response())
    }
}

pub async fn reschedule_appointment(
    Authenticated(user): Authenticated<User>,
    appointment: Appointment,
    input: ValidRequest<PortalRescheduleForm>,
) -> laravel::Result<Response> {
    user.authorize(UserPolicy::access_portal, ()).await?;
    let (form, request) = input.into_parts();

    let uid = user.id;
    let appt_id = appointment.id;
    let owned = db::query!(
        "SELECT ap.representation_id, ap.status::text AS status, ap.is_emergency
         FROM public.appointments ap
         JOIN public.clients c ON c.id = ap.client_id
         WHERE ap.id = {appt_id} AND c.profile_id = {uid}
         LIMIT 1"
    )
    .select_one()
    .await?;

    let Some(row) = owned else {
        return Err(laravel::abort(404));
    };
    let status: String = row.try_get("status")?;
    if status != "a_confirmer" {
        invalid!(date => "Seule une demande en attente de confirmation peut être reprogrammée en ligne.");
    }
    let branch_id: Uuid = row.try_get("representation_id")?;
    let is_emergency: bool = row.try_get("is_emergency")?;

    let next_date: Date = form.date.trim().parse().map_err(|_| laravel::abort(422))?;
    let next_time: Time = form.time.trim().parse().map_err(|_| laravel::abort(422))?;

    let check = db::transaction(async |tx| {
        let past = db::query!(
            tx,
            "SELECT ({next_date} + {next_time}) < ((now() AT TIME ZONE 'Africa/Libreville') + interval '30 minutes')"
        )
        .scalar::<bool>()
        .await?
        .unwrap_or(false);
        if past {
            return Err(PortalTxSignal("CRENEAU_PASSE").into());
        }

        let remaining = db::query!(
            tx,
            "SELECT remaining FROM public.branch_slots({branch_id}, {next_date}) WHERE slot_time = {next_time}"
        )
        .scalar::<i32>()
        .await?;
        let Some(free) = remaining else {
            return Err(PortalTxSignal("CRENEAU_INDISPONIBLE").into());
        };
        if free <= 0 && !is_emergency {
            return Err(PortalTxSignal("CRENEAU_COMPLET").into());
        }

        db::query!(
            tx,
            "UPDATE public.appointments
             SET scheduled_date = {next_date}, scheduled_time = {next_time}
             WHERE id = {appt_id}"
        )
        .update()
        .await?;
        Ok(())
    })
    .await;

    if let Err(err) = check {
        let msg = err.to_string();
        if msg.contains("CRENEAU_PASSE") {
            invalid!(time => "Ce créneau est déjà passé. Choisissez un horaire ultérieur.");
        } else if msg.contains("CRENEAU_INDISPONIBLE") {
            invalid!(time => "Ce créneau n'est pas ouvert sur cette date.");
        } else if msg.contains("CRENEAU_COMPLET") {
            invalid!(time => "Ce créneau est complet. Choisissez un autre horaire.");
        }
        return Err(err);
    }

    crate::mail::queue_staff_appointment_alert(
        appt_id,
        "Demande RDV reprogrammée",
        "Un client a modifié la date/l'heure souhaitée de sa demande de rendez-vous.",
    )
    .await;

    if request.wants_json() {
        Ok(Json(json!({ "ok": true })).into_response())
    } else {
        Ok(Redirect::back()
            .with("status", "Demande reprogrammée.")
            .into_response())
    }
}

pub async fn dashboard(Authenticated(user): Authenticated<User>) -> laravel::Result<Page> {
    user.authorize(UserPolicy::access_backoffice, ()).await?;

    let today = laravel::now().in_tz("Africa/Libreville")?.date();
    let in_7 = today.checked_add(7.days()).unwrap_or(today);
    let in_30 = today.checked_add(30.days()).unwrap_or(today);

    let from_30 = today.checked_sub(29.days()).unwrap_or(today);
    let from_12m_year = if today.month() == 12 {
        today.year()
    } else {
        today.year() - 1
    };
    let from_12m_month = if today.month() == 12 { 1 } else { today.month() + 1 };
    let from_12m = Date::new(from_12m_year, from_12m_month, 1).unwrap_or(from_30);

    let today_appointments = db::query!(
        "SELECT ap.id, ap.client_id, ap.animal_id, ap.scheduled_time::text AS scheduled_time, ap.reason,
                ap.is_emergency, ap.status::text AS status, ap.source,
                ap.animal_name AS raw_animal_name, ap.species,
                COALESCE(c.full_name, ap.contact_name) AS client_name,
                COALESCE(c.phone, ap.contact_phone) AS client_phone,
                COALESCE(an.name, ap.animal_name) AS animal_name
         FROM appointments ap
         LEFT JOIN clients c ON c.id = ap.client_id
         LEFT JOIN animals an ON an.id = ap.animal_id
         WHERE ap.scheduled_date = {today}
         ORDER BY ap.scheduled_time ASC"
    )
    .select()
    .await?
    .into_iter()
    .map(|r| -> laravel::Result<serde_json::Value> {
        Ok(json!({
            "id": r.try_get::<Uuid>("id")?,
            "client_id": r.try_get::<Option<Uuid>>("client_id")?,
            "animal_id": r.try_get::<Option<Uuid>>("animal_id")?,
            "scheduled_time": r.try_get::<String>("scheduled_time")?,
            "reason": r.try_get::<Option<String>>("reason")?,
            "is_emergency": r.try_get::<bool>("is_emergency")?,
            "status": r.try_get::<String>("status")?,
            "source": r.try_get::<String>("source")?,
            "species": r.try_get::<Option<String>>("species")?,
            "client_name": r.try_get::<Option<String>>("client_name")?,
            "client_phone": r.try_get::<Option<String>>("client_phone")?,
            "animal_name": r.try_get::<Option<String>>("animal_name")?,
        }))
    })
    .collect::<laravel::Result<Vec<_>>>()?;

    let upcoming_appointments = db::query!(
        "SELECT ap.id, ap.client_id, ap.animal_id, ap.scheduled_date::text AS scheduled_date,
                ap.scheduled_time::text AS scheduled_time, ap.reason,
                ap.is_emergency, ap.status::text AS status, ap.species,
                COALESCE(c.full_name, ap.contact_name) AS client_name,
                COALESCE(c.phone, ap.contact_phone) AS client_phone,
                COALESCE(an.name, ap.animal_name) AS animal_name
         FROM appointments ap
         LEFT JOIN clients c ON c.id = ap.client_id
         LEFT JOIN animals an ON an.id = ap.animal_id
         WHERE ap.scheduled_date > {today} AND ap.status IN ('a_confirmer', 'confirme')
         ORDER BY ap.scheduled_date ASC, ap.scheduled_time ASC
         LIMIT 5"
    )
    .select()
    .await?
    .into_iter()
    .map(|r| -> laravel::Result<serde_json::Value> {
        Ok(json!({
            "id": r.try_get::<Uuid>("id")?,
            "client_id": r.try_get::<Option<Uuid>>("client_id")?,
            "animal_id": r.try_get::<Option<Uuid>>("animal_id")?,
            "scheduled_date": r.try_get::<String>("scheduled_date")?,
            "scheduled_time": r.try_get::<String>("scheduled_time")?,
            "reason": r.try_get::<Option<String>>("reason")?,
            "is_emergency": r.try_get::<bool>("is_emergency")?,
            "status": r.try_get::<String>("status")?,
            "species": r.try_get::<Option<String>>("species")?,
            "client_name": r.try_get::<Option<String>>("client_name")?,
            "client_phone": r.try_get::<Option<String>>("client_phone")?,
            "animal_name": r.try_get::<Option<String>>("animal_name")?,
        }))
    })
    .collect::<laravel::Result<Vec<_>>>()?;

    let recent_appointments = db::query!(
        "SELECT id, scheduled_date::text AS scheduled_date, status::text AS status, is_emergency
         FROM appointments
         WHERE scheduled_date >= {from_30}"
    )
    .select()
    .await?
    .into_iter()
    .map(|r| -> laravel::Result<serde_json::Value> {
        Ok(json!({
            "id": r.try_get::<Uuid>("id")?,
            "scheduled_date": r.try_get::<String>("scheduled_date")?,
            "status": r.try_get::<String>("status")?,
            "is_emergency": r.try_get::<bool>("is_emergency")?,
        }))
    })
    .collect::<laravel::Result<Vec<_>>>()?;

    let vaccine_reminders = db::query!(
        "SELECT v.id, v.vaccine, v.given_on::text AS given_on, v.next_due::text AS next_due, v.animal_id,
                a.name AS animal_name, a.species, a.client_id,
                c.full_name AS client_name, c.phone AS client_phone
         FROM vaccinations v
         JOIN animals a ON a.id = v.animal_id
         JOIN clients c ON c.id = a.client_id
         ORDER BY v.next_due ASC NULLS LAST"
    )
    .select()
    .await?
    .into_iter()
    .map(|r| -> laravel::Result<serde_json::Value> {
        Ok(json!({
            "id": r.try_get::<Uuid>("id")?,
            "vaccine": r.try_get::<String>("vaccine")?,
            "given_on": r.try_get::<String>("given_on")?,
            "next_due": r.try_get::<Option<String>>("next_due")?,
            "animal_id": r.try_get::<Uuid>("animal_id")?,
            "animal_name": r.try_get::<String>("animal_name")?,
            "species": r.try_get::<String>("species")?,
            "client_id": r.try_get::<Uuid>("client_id")?,
            "client_name": r.try_get::<String>("client_name")?,
            "client_phone": r.try_get::<String>("client_phone")?,
        }))
    })
    .collect::<laravel::Result<Vec<_>>>()?;

    let recent_payments = db::query!(
        "SELECT invoice_id, amount_xaf, paid_on::text AS paid_on
         FROM payments
         WHERE paid_on >= {from_12m}"
    )
    .select()
    .await?
    .into_iter()
    .map(|r| -> laravel::Result<serde_json::Value> {
        Ok(json!({
            "invoice_id": r.try_get::<Uuid>("invoice_id")?,
            "amount_xaf": r.try_get::<i64>("amount_xaf")?,
            "paid_on": r.try_get::<String>("paid_on")?,
        }))
    })
    .collect::<laravel::Result<Vec<_>>>()?;

    let recent_cash = db::query!(
        "SELECT entry_date::text AS entry_date, amount_in_xaf, amount_out_xaf
         FROM cash_entries
         WHERE entry_date >= {from_12m}"
    )
    .select()
    .await?
    .into_iter()
    .map(|r| -> laravel::Result<serde_json::Value> {
        Ok(json!({
            "entry_date": r.try_get::<String>("entry_date")?,
            "amount_in_xaf": r.try_get::<i64>("amount_in_xaf")?,
            "amount_out_xaf": r.try_get::<i64>("amount_out_xaf")?,
        }))
    })
    .collect::<laravel::Result<Vec<_>>>()?;

    let site_requests_count = db::query!(
        "SELECT count(*) FROM appointments WHERE source = 'site' AND status = 'a_confirmer'"
    )
    .scalar::<i64>()
    .await?
    .unwrap_or(0);

    let open_contracts_count = db::query!(
        "SELECT count(*) FROM contract_requests WHERE status IN ('nouvelle', 'en_cours')"
    )
    .scalar::<i64>()
    .await?
    .unwrap_or(0);

    let vaccine_alerts_count = db::query!(
        "SELECT count(*) FROM vaccinations WHERE next_due IS NOT NULL AND next_due <= {in_7}"
    )
    .scalar::<i64>()
    .await?
    .unwrap_or(0);

    let low_stock_count = db::query!(
        "SELECT count(*) FROM products WHERE quantity <= threshold"
    )
    .scalar::<i64>()
    .await?
    .unwrap_or(0);

    let expiring_stock_count = db::query!(
        "SELECT count(*) FROM products WHERE expiry_date IS NOT NULL AND expiry_date <= {in_30}"
    )
    .scalar::<i64>()
    .await?
    .unwrap_or(0);

    let expiring_contracts_count = db::query!(
        "SELECT count(*) FROM employee_contracts WHERE end_date IS NOT NULL AND end_date BETWEEN {today} AND {in_30}"
    )
    .scalar::<i64>()
    .await?
    .unwrap_or(0);

    let cash_row = db::query!(
        "SELECT COALESCE(sum(amount_in_xaf), 0)::bigint AS in_xaf,
                COALESCE(sum(amount_out_xaf), 0)::bigint AS out_xaf
         FROM cash_entries
         WHERE entry_date = {today}"
    )
    .select_one()
    .await?;

    let cash_today_in = cash_row
        .as_ref()
        .map(|r| r.try_get::<i64>("in_xaf"))
        .transpose()?
        .unwrap_or(0);
    let cash_today_out = cash_row
        .as_ref()
        .map(|r| r.try_get::<i64>("out_xaf"))
        .transpose()?
        .unwrap_or(0);

    let outstanding_xaf = db::query!(
        "SELECT COALESCE(sum(GREATEST(i.total_xaf - COALESCE((
            SELECT sum(p.amount_xaf) FROM payments p WHERE p.invoice_id = i.id
         ), 0), 0)), 0)::bigint
         FROM invoices i
         WHERE i.kind = 'facture' AND i.status IN ('emise', 'partiellement_payee')"
    )
    .scalar::<i64>()
    .await?
    .unwrap_or(0);

    let unpaid_invoices_count = db::query!(
        "SELECT count(*)
         FROM invoices i
         WHERE i.kind = 'facture'
           AND i.status IN ('emise', 'partiellement_payee')
           AND (i.total_xaf - COALESCE((SELECT sum(p.amount_xaf) FROM payments p WHERE p.invoice_id = i.id), 0)) > 0"
    )
    .scalar::<i64>()
    .await?
    .unwrap_or(0);

    let is_all_branches = db::query!(
        "SELECT current_setting('ciel.representation', true) = 'all'"
    )
    .scalar::<bool>()
    .await?
    .unwrap_or(false);

    let branch_summary = if is_all_branches {
        db::query!(
            "SELECT r.id, r.name, r.city,
                    (SELECT count(*) FROM appointments a WHERE a.representation_id = r.id AND a.scheduled_date = {today})::bigint AS today_count,
                    (SELECT count(*) FROM appointments a WHERE a.representation_id = r.id AND a.status = 'a_confirmer')::bigint AS pending_count,
                    (SELECT COALESCE(sum(GREATEST(i.total_xaf - COALESCE((SELECT sum(p.amount_xaf) FROM payments p WHERE p.invoice_id = i.id), 0), 0)), 0)::bigint
                       FROM invoices i WHERE i.representation_id = r.id AND i.kind = 'facture' AND i.status IN ('emise', 'partiellement_payee')) AS outstanding_xaf,
                    (SELECT COALESCE(sum(c.amount_in_xaf - c.amount_out_xaf), 0)::bigint
                       FROM cash_entries c WHERE c.representation_id = r.id AND c.entry_date = {today}) AS cash_today_net
             FROM public.representations r
             ORDER BY r.name ASC"
        )
        .select()
        .await?
        .into_iter()
        .map(|r| -> laravel::Result<serde_json::Value> {
            Ok(json!({
                "id": r.try_get::<Uuid>("id")?,
                "name": r.try_get::<String>("name")?,
                "city": r.try_get::<String>("city")?,
                "today_count": r.try_get::<i64>("today_count")?,
                "pending_count": r.try_get::<i64>("pending_count")?,
                "outstanding_xaf": r.try_get::<i64>("outstanding_xaf")?,
                "cash_today_net": r.try_get::<i64>("cash_today_net")?,
            }))
        })
        .collect::<laravel::Result<Vec<_>>>()?
    } else {
        Vec::new()
    };

    Ok(inertia::render(
        "Dashboard",
        props! {
            today => today.to_string(),
            todayAppointments => today_appointments,
            upcomingAppointments => upcoming_appointments,
            branchSummary => branch_summary,
            recentAppointments => recent_appointments,
            vaccineReminders => vaccine_reminders,
            recentPayments => recent_payments,
            recentCash => recent_cash,
            metrics => json!({
                "siteRequestsCount": site_requests_count,
                "openContractsCount": open_contracts_count,
                "vaccineAlertsCount": vaccine_alerts_count,
                "lowStockCount": low_stock_count,
                "expiringStockCount": expiring_stock_count,
                "expiringContractsCount": expiring_contracts_count,
                "cashTodayIn": cash_today_in,
                "cashTodayOut": cash_today_out,
                "outstandingXaf": outstanding_xaf,
                "unpaidInvoicesCount": unpaid_invoices_count,
            }),
        },
    ))
}
