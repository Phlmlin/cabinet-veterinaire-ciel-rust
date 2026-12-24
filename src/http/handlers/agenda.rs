use laravel::db;
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use laravel::str::Uuid;
use laravel::time::civil::{Date, Time};
use laravel::validation::{ValidRequest, invalid};
use serde::Serialize;
use serde_json::json;

use crate::models::{
    Appointment, AppointmentPolicy, AppointmentStatus, Client, OpeningHour, ScheduleException, User,
    UserPolicy,
};
use crate::rules::{GabonPhone, HhmmTime, IsoDate};

#[laravel::query]
pub struct AgendaQuery {
    pub client_id: Option<Uuid>,
    pub animal_id: Option<Uuid>,
    #[default]
    pub reason: String,
    #[default]
    pub nouveau: String,
}

#[derive(Clone, Debug, Serialize)]
#[laravel::input]
#[validate(authorize(AppointmentPolicy::create))]
pub struct StaffNewClientPayload {
    #[validate(required, min_length(2), max_length(120))]
    pub full_name: String,
    #[validate(required, GabonPhone)]
    pub phone: String,
    #[validate(max_length(120))]
    pub quartier: Option<String>,
}

#[derive(Clone, Debug, Serialize)]
#[laravel::input]
#[validate(authorize(AppointmentPolicy::create))]
pub struct StaffNewAnimalPayload {
    #[validate(required, min_length(1), max_length(80))]
    pub name: String,
    #[validate(max_length(60))]
    pub species: Option<String>,
}

#[derive(Clone, Debug, Serialize)]
#[laravel::input]
#[validate(authorize(AppointmentPolicy::create))]
pub struct StaffVaccinationPayload {
    #[validate(required, min_length(1), max_length(120))]
    pub vaccine: String,
    #[validate(IsoDate)]
    pub given_on: Option<String>,
    #[validate(IsoDate)]
    pub next_due: Option<String>,
    #[validate(max_length(500))]
    pub notes: Option<String>,
}

#[laravel::input]
#[validate(authorize(AppointmentPolicy::create))]
pub struct CreateStaffAppointmentForm {
    pub client_id: Option<Uuid>,
    pub client: Option<StaffNewClientPayload>,
    pub animal_id: Option<Uuid>,
    pub animal: Option<StaffNewAnimalPayload>,
    #[validate(required, IsoDate)]
    pub scheduled_date: String,
    #[validate(required, HhmmTime)]
    pub scheduled_time: String,
    #[validate(required, min_length(2), max_length(600))]
    pub reason: String,
    #[serde(default)]
    pub is_emergency: bool,
    pub vaccination: Option<StaffVaccinationPayload>,
}

#[laravel::input]
#[validate(authorize(AppointmentPolicy::update))]
pub struct UpdateAppointmentForm {
    pub status: Option<AppointmentStatus>,
    pub assigned_to: Option<Uuid>,
    #[serde(default)]
    pub clear_assignee: bool,
    #[validate(IsoDate)]
    pub scheduled_date: Option<String>,
    #[validate(HhmmTime)]
    pub scheduled_time: Option<String>,
    #[validate(max_length(600))]
    pub reason: Option<String>,
    pub is_emergency: Option<bool>,
    #[validate(max_length(1000))]
    pub notes: Option<String>,
    #[validate(max_length(500))]
    pub cancellation_reason: Option<String>,
}

#[laravel::input]
#[validate(authorize(AppointmentPolicy::update))]
pub struct RelinkAppointmentClientForm {
    pub client_id: Option<Uuid>,
}

fn appointment_status_str(status: AppointmentStatus) -> &'static str {
    match status {
        AppointmentStatus::AConfirmer => "a_confirmer",
        AppointmentStatus::Confirme => "confirme",
        AppointmentStatus::Termine => "termine",
        AppointmentStatus::Annule => "annule",
        AppointmentStatus::Absent => "absent",
    }
}

pub async fn index(
    Authenticated(user): Authenticated<User>,
    Query(query): Query<AgendaQuery>,
) -> laravel::Result<Page> {
    user.authorize(UserPolicy::access_backoffice, ()).await?;

    let appointments = db::query!(
        "SELECT l.name AS representation_name, ap.id, ap.client_id, ap.animal_id, ap.contact_name, ap.contact_phone,
                ap.quartier, ap.animal_name, ap.species, ap.reason,
                ap.scheduled_date::text AS scheduled_date, ap.scheduled_time::text AS scheduled_time,
                ap.is_emergency, ap.status::text AS status, ap.assigned_to, ap.source,
                ap.notes, ap.cancellation_reason, ap.created_at::text AS created_at,
                c.full_name AS client_full_name, c.phone AS client_phone, c.created_at::text AS client_created_at,
                an.name AS linked_animal_name, an.species AS linked_animal_species,
                pr.full_name AS assignee_name
         FROM appointments ap JOIN public.representations l ON l.id=ap.representation_id
         LEFT JOIN clients c ON c.id = ap.client_id
         LEFT JOIN animals an ON an.id = ap.animal_id
         LEFT JOIN profiles pr ON pr.id = ap.assigned_to
         ORDER BY ap.scheduled_date ASC, ap.scheduled_time ASC"
    )
    .select()
    .await?
    .into_iter()
    .map(|r| -> laravel::Result<serde_json::Value> {
        Ok(json!({
            "id": r.try_get::<Uuid>("id")?,
            "client_id": r.try_get::<Option<Uuid>>("client_id")?,
            "animal_id": r.try_get::<Option<Uuid>>("animal_id")?,
            "representation_name": r.try_get::<String>("representation_name")?,
            "contact_name": r.try_get::<Option<String>>("contact_name")?,
            "contact_phone": r.try_get::<Option<String>>("contact_phone")?,
            "quartier": r.try_get::<Option<String>>("quartier")?,
            "animal_name": r.try_get::<Option<String>>("animal_name")?,
            "species": r.try_get::<Option<String>>("species")?,
            "reason": r.try_get::<Option<String>>("reason")?,
            "scheduled_date": r.try_get::<String>("scheduled_date")?,
            "scheduled_time": r.try_get::<String>("scheduled_time")?,
            "is_emergency": r.try_get::<bool>("is_emergency")?,
            "status": r.try_get::<String>("status")?,
            "assigned_to": r.try_get::<Option<Uuid>>("assigned_to")?,
            "source": r.try_get::<String>("source")?,
            "notes": r.try_get::<Option<String>>("notes")?,
            "cancellation_reason": r.try_get::<Option<String>>("cancellation_reason")?,
            "created_at": r.try_get::<String>("created_at")?,
            "client_full_name": r.try_get::<Option<String>>("client_full_name")?,
            "client_phone": r.try_get::<Option<String>>("client_phone")?,
            "client_created_at": r.try_get::<Option<String>>("client_created_at")?,
            "linked_animal_name": r.try_get::<Option<String>>("linked_animal_name")?,
            "linked_animal_species": r.try_get::<Option<String>>("linked_animal_species")?,
            "assignee_name": r.try_get::<Option<String>>("assignee_name")?,
        }))
    })
    .collect::<laravel::Result<Vec<_>>>()?;

    let staff_profiles = db::query!(
        "SELECT DISTINCT p.id, p.full_name
         FROM profiles p
         JOIN public.user_roles ur ON ur.user_id = p.id
         WHERE p.is_active = true AND ur.role IN ('admin', 'secretaire')
         ORDER BY p.full_name"
    )
    .select()
    .await?
    .into_iter()
    .map(|r| -> laravel::Result<serde_json::Value> {
        Ok(json!({
            "id": r.try_get::<Uuid>("id")?,
            "full_name": r.try_get::<String>("full_name")?,
        }))
    })
    .collect::<laravel::Result<Vec<_>>>()?;

    let opening_hours = OpeningHour::query()
        .order_by(OpeningHour::weekday)
        .order_by(OpeningHour::opens_at)
        .get()
        .await?;

    let schedule_exceptions = ScheduleException::query()
        .order_by(ScheduleException::date)
        .limit(200)
        .get()
        .await?;

    let clients = Client::query().order_by(Client::full_name).get().await?;

    let animals = db::query!(
        "SELECT id, client_id, name, species FROM animals ORDER BY name"
    )
    .select()
    .await?
    .into_iter()
    .map(|r| -> laravel::Result<serde_json::Value> {
        Ok(json!({
            "id": r.try_get::<Uuid>("id")?,
            "client_id": r.try_get::<Uuid>("client_id")?,
            "name": r.try_get::<String>("name")?,
            "species": r.try_get::<String>("species")?,
        }))
    })
    .collect::<laravel::Result<Vec<_>>>()?;

    Ok(inertia::render(
        "Agenda",
        props! {
            appointments => appointments,
            staffProfiles => staff_profiles,
            openingHours => opening_hours,
            scheduleExceptions => schedule_exceptions,
            clients => clients,
            animals => animals,
            prefill => json!({
                "client_id": query.client_id,
                "animal_id": query.animal_id,
                "reason": query.reason,
                "nouveau": query.nouveau,
            }),
        },
    ))
}

pub async fn store(
    Authenticated(user): Authenticated<User>,
    input: ValidRequest<CreateStaffAppointmentForm>,
) -> laravel::Result<Response> {
    user.authorize(AppointmentPolicy::create, ()).await?;
    let (form, request) = input.into_parts();

    if form.client_id.is_none() && form.client.is_none() {
        invalid!(client_id => "Sélectionnez un client ou créez-en un nouveau.");
    }
    if form.vaccination.is_some() && form.animal_id.is_none() && form.animal.is_none() {
        invalid!(animal_id => "Sélectionnez ou créez un animal pour enregistrer le vaccin.");
    }

    let date: Date = form
        .scheduled_date
        .trim()
        .parse()
        .map_err(|_| laravel::abort(422))?;
    let time: Time = form
        .scheduled_time
        .trim()
        .parse()
        .map_err(|_| laravel::abort(422))?;
    let actor_id = user.id.to_string();
    let client_id = form.client_id;
    let client_json = serde_json::to_value(form.client).unwrap_or(serde_json::Value::Null);
    let animal_id = form.animal_id;
    let animal_json = serde_json::to_value(form.animal).unwrap_or(serde_json::Value::Null);
    let reason = form.reason.trim().to_owned();
    let is_emergency = form.is_emergency;
    let vaccination_json = serde_json::to_value(form.vaccination).unwrap_or(serde_json::Value::Null);

    let created = db::transaction(async |tx| {
        db::query!(tx, "SELECT set_config('app.user_id', {actor_id}, true)")
            .select_one()
            .await?;

        let row = db::query!(
            tx,
            "SELECT public.create_staff_appointment(
                {client_id}, {client_json}, {animal_id}, {animal_json},
                {date}, {time}, {reason}, {is_emergency}, {vaccination_json}
            ) AS created"
        )
        .scalar::<serde_json::Value>()
        .await?
        .or_abort(500)?;

        Ok(row)
    })
    .await?;

    if request.wants_json() {
        Ok((StatusCode::CREATED, Json(created)).into_response())
    } else {
        Ok(Redirect::back()
            .with("status", "Rendez-vous créé.")
            .into_response())
    }
}

pub async fn update(
    Authenticated(user): Authenticated<User>,
    appointment: Appointment,
    input: ValidRequest<UpdateAppointmentForm>,
) -> laravel::Result<Response> {
    user.authorize(AppointmentPolicy::update, ()).await?;
    let (form, request) = input.into_parts();

    let appt_id = appointment.id;
    if let Some(id) = form.assigned_to {
        let eligible = db::query!("SELECT EXISTS(SELECT 1 FROM profiles p JOIN public.user_roles r ON r.user_id=p.id WHERE p.id={id} AND p.is_active AND r.role IN ('admin','secretaire'))").scalar::<bool>().await?;
        if eligible != Some(true) { invalid!(assigned_to => "Choisissez un membre de ce cabinet."); }
    }
    let prev_status = appointment_status_str(appointment.status);
    let prev_date = appointment.scheduled_date;
    let prev_time = appointment.scheduled_time;
    let next_status_enum = form.status.unwrap_or(appointment.status);
    let next_status = appointment_status_str(next_status_enum);
    let next_assigned_to = if form.clear_assignee {
        None
    } else {
        form.assigned_to.or(appointment.assigned_to)
    };
    let next_date: Date = match form.scheduled_date {
        Some(ref d) => d.trim().parse().map_err(|_| laravel::abort(422))?,
        None => appointment.scheduled_date,
    };
    let next_time: Time = match form.scheduled_time {
        Some(ref t) => t.trim().parse().map_err(|_| laravel::abort(422))?,
        None => appointment.scheduled_time,
    };
    let next_reason = form
        .reason
        .map(|s| s.trim().to_owned())
        .or(appointment.reason);
    let next_emergency = form.is_emergency.unwrap_or(appointment.is_emergency);
    let next_notes = form
        .notes
        .map(|s| s.trim().to_owned())
        .or(appointment.notes);
    let next_cancel_reason = if next_status_enum == AppointmentStatus::Annule {
        form.cancellation_reason
            .map(|s| s.trim().to_owned())
            .filter(|s| !s.is_empty())
            .or(appointment.cancellation_reason)
    } else {
        None
    };

    db::query!(
        "UPDATE appointments
         SET status = {next_status}::public.appointment_status,
             assigned_to = {next_assigned_to},
             scheduled_date = {next_date},
             scheduled_time = {next_time},
             reason = {next_reason},
             is_emergency = {next_emergency},
             notes = {next_notes},
             cancellation_reason = {next_cancel_reason}
         WHERE id = {appt_id}"
    )
    .update()
    .await?;

    if prev_status != next_status {
        if next_status_enum == AppointmentStatus::Confirme {
            crate::mail::queue_appointment_status_mail(
                appt_id,
                "Rendez-vous confirmé — Cabinet Vétérinaire CIEL",
                "Votre rendez-vous est confirmé. Nous vous attendons au cabinet à l'horaire indiqué ci-dessous.",
                None,
            )
            .await;
        } else if next_status_enum == AppointmentStatus::Annule {
            crate::mail::queue_appointment_status_mail(
                appt_id,
                "Rendez-vous annulé — Cabinet Vétérinaire CIEL",
                "Votre rendez-vous a été annulé par le cabinet. N'hésitez pas à nous appeler ou à reprendre rendez-vous en ligne.",
                next_cancel_reason.clone(),
            )
            .await;
        }
    } else if prev_date != next_date || prev_time != next_time {
        crate::mail::queue_appointment_status_mail(
            appt_id,
            "Rendez-vous déplacé — Cabinet Vétérinaire CIEL",
            "L'horaire de votre rendez-vous a été modifié. Voici votre nouveau créneau :",
            None,
        )
        .await;
    }

    if request.wants_json() {
        Ok(Json(json!({ "ok": true })).into_response())
    } else {
        Ok(Redirect::back()
            .with("status", "Rendez-vous mis à jour.")
            .into_response())
    }
}

pub async fn relink_client(
    Authenticated(user): Authenticated<User>,
    appointment: Appointment,
    input: ValidRequest<RelinkAppointmentClientForm>,
) -> laravel::Result<Response> {
    user.authorize(AppointmentPolicy::update, ()).await?;
    let (form, request) = input.into_parts();
    let appt_id = appointment.id;

    let (target_client_id, target_animal_id) = db::transaction(async |tx| {
        let client_id = match form.client_id {
            Some(cid) => {
                Client::find_or_fail(cid).await?;
                cid
            }
            None => {
                let full_name = appointment
                    .contact_name
                    .as_deref()
                    .map(str::trim)
                    .filter(|s| !s.is_empty())
                    .unwrap_or("Client")
                    .to_owned();
                let phone = appointment
                    .contact_phone
                    .as_deref()
                    .map(str::trim)
                    .filter(|s| !s.is_empty())
                    .unwrap_or("+241 00000000")
                    .to_owned();
                let quartier = appointment.quartier.clone();
                db::query!(
                    tx,
                    "INSERT INTO clients (full_name, phone, quartier)
                     VALUES ({full_name}, {phone}, {quartier})
                     RETURNING id"
                )
                .scalar::<Uuid>()
                .await?
                .or_abort(500)?
            }
        };

        let animal_name = appointment
            .animal_name
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .unwrap_or("Animal")
            .to_owned();
        let species = appointment
            .species
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .unwrap_or("—")
            .to_owned();

        let existing_animal = db::query!(
            tx,
            "SELECT id FROM animals
             WHERE client_id = {client_id} AND public.norm_text(name) = public.norm_text({animal_name})
             LIMIT 1"
        )
        .scalar::<Uuid>()
        .await?;

        let animal_id = match existing_animal {
            Some(id) => id,
            None => db::query!(
                tx,
                "INSERT INTO animals (client_id, name, species)
                 VALUES ({client_id}, {animal_name}, {species})
                 RETURNING id"
            )
            .scalar::<Uuid>()
            .await?
            .or_abort(500)?,
        };

        db::query!(
            tx,
            "UPDATE appointments SET client_id = {client_id}, animal_id = {animal_id} WHERE id = {appt_id}"
        )
        .update()
        .await?;

        Ok((client_id, animal_id))
    })
    .await?;

    if request.wants_json() {
        Ok(Json(json!({
            "ok": true,
            "client_id": target_client_id,
            "animal_id": target_animal_id
        }))
        .into_response())
    } else {
        Ok(Redirect::back()
            .with("status", "Rattachement mis à jour.")
            .into_response())
    }
}
