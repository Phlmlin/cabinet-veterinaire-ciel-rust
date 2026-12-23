use laravel::db;
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use laravel::str::Uuid;
use laravel::time::civil::{Date, Time};
use laravel::validation::invalid;
use serde_json::json;

use crate::models::{OpeningHour, ScheduleException, User, UserPolicy};
use crate::rules::{HhmmTime, IsoDate};

#[laravel::input]
#[validate(authorize(UserPolicy::access_backoffice))]
pub struct OpeningHourForm {
    #[validate(min_value(0), max_value(6))]
    pub weekday: i16,
    #[serde(default = "default_true")]
    pub is_open: bool,
    #[validate(required, HhmmTime)]
    pub opens_at: String,
    #[validate(required, HhmmTime)]
    pub closes_at: String,
    #[validate(min_value(5), max_value(240))]
    pub slot_minutes: i32,
    #[validate(min_value(1), max_value(20))]
    pub capacity: i32,
}

fn default_true() -> bool {
    true
}

#[laravel::input]
#[validate(authorize(UserPolicy::access_backoffice))]
pub struct ToggleDayForm {
    pub is_open: bool,
}

#[laravel::input]
#[validate(authorize(UserPolicy::access_backoffice))]
pub struct CopyDayForm {
    pub targets: Vec<i16>,
}

#[laravel::input]
#[validate(authorize(UserPolicy::access_backoffice))]
pub struct CreateScheduleExceptionForm {
    #[validate(required, IsoDate)]
    pub from: String,
    #[validate(IsoDate)]
    pub to: Option<String>,
    #[serde(default = "default_true")]
    pub is_closed: bool,
    #[validate(HhmmTime)]
    pub opens_at: Option<String>,
    #[validate(HhmmTime)]
    pub closes_at: Option<String>,
    #[validate(max_length(240))]
    pub reason: Option<String>,
}

#[laravel::input]
#[validate(authorize(UserPolicy::access_backoffice))]
pub struct UpdateScheduleExceptionForm {
    #[serde(default = "default_true")]
    pub is_closed: bool,
    #[validate(HhmmTime)]
    pub opens_at: Option<String>,
    #[validate(HhmmTime)]
    pub closes_at: Option<String>,
    #[validate(max_length(240))]
    pub reason: Option<String>,
}

#[laravel::input]
#[validate(authorize(UserPolicy::access_backoffice))]
pub struct DeleteExceptionsBody {
    pub ids: Vec<Uuid>,
}

async fn ensure_no_overlap(
    weekday: i16,
    opens: Time,
    closes: Time,
    exclude_id: Option<Uuid>,
) -> laravel::Result<()> {
    if closes <= opens {
        invalid!(closes_at => "L'heure de fermeture doit suivre l'ouverture.");
    }

    let siblings = OpeningHour::query()
        .filter(OpeningHour::weekday.eq(weekday))
        .get()
        .await?;

    for s in siblings {
        if Some(s.id) == exclude_id {
            continue;
        }
        if opens < s.closes_at && s.opens_at < closes {
            invalid!(opens_at => "Cette plage en chevauche une autre le même jour.");
        }
    }

    Ok(())
}

pub async fn index(Authenticated(user): Authenticated<User>) -> laravel::Result<Page> {
    user.authorize(UserPolicy::access_backoffice, ()).await?;

    let opening_hours = OpeningHour::query()
        .order_by(OpeningHour::weekday)
        .order_by(OpeningHour::opens_at)
        .get()
        .await?;

    let exceptions = ScheduleException::query()
        .order_by(ScheduleException::date)
        .limit(200)
        .get()
        .await?;

    let appointments = db::query!(
        "SELECT id, scheduled_date::text AS scheduled_date, scheduled_time::text AS scheduled_time,
                status::text AS status, is_emergency, animal_name, contact_name, client_id, animal_id, assigned_to
         FROM appointments
         ORDER BY scheduled_date ASC, scheduled_time ASC"
    )
    .select()
    .await?
    .into_iter()
    .map(|r| -> laravel::Result<serde_json::Value> {
        Ok(json!({
            "id": r.try_get::<Uuid>("id")?,
            "scheduled_date": r.try_get::<String>("scheduled_date")?,
            "scheduled_time": r.try_get::<String>("scheduled_time")?,
            "status": r.try_get::<String>("status")?,
            "is_emergency": r.try_get::<bool>("is_emergency")?,
            "animal_name": r.try_get::<Option<String>>("animal_name")?,
            "contact_name": r.try_get::<Option<String>>("contact_name")?,
            "client_id": r.try_get::<Option<Uuid>>("client_id")?,
            "animal_id": r.try_get::<Option<Uuid>>("animal_id")?,
            "assigned_to": r.try_get::<Option<Uuid>>("assigned_to")?,
        }))
    })
    .collect::<laravel::Result<Vec<_>>>()?;

    Ok(inertia::render(
        "Availability",
        props! {
            openingHours => opening_hours,
            exceptions => exceptions,
            appointments => appointments,
        },
    ))
}

pub async fn store_hour(
    Authenticated(user): Authenticated<User>,
    Valid(form): Valid<OpeningHourForm>,
) -> laravel::Result<Redirect> {
    user.authorize(UserPolicy::access_backoffice, ()).await?;

    let opens: Time = form.opens_at.trim().parse().map_err(|_| laravel::abort(422))?;
    let closes: Time = form.closes_at.trim().parse().map_err(|_| laravel::abort(422))?;
    ensure_no_overlap(form.weekday, opens, closes, None).await?;

    let wd = form.weekday;
    let is_open = form.is_open;
    let slot_minutes = form.slot_minutes;
    let capacity = form.capacity;

    db::query!(
        "INSERT INTO opening_hours (weekday, is_open, opens_at, closes_at, slot_minutes, capacity)
         VALUES ({wd}, {is_open}, {opens}, {closes}, {slot_minutes}, {capacity})"
    )
    .insert()
    .await?;

    Ok(Redirect::back().with("status", "Horaires enregistrés."))
}

pub async fn update_hour(
    Authenticated(user): Authenticated<User>,
    hour: OpeningHour,
    Valid(form): Valid<OpeningHourForm>,
) -> laravel::Result<Redirect> {
    user.authorize(UserPolicy::access_backoffice, ()).await?;

    let opens: Time = form.opens_at.trim().parse().map_err(|_| laravel::abort(422))?;
    let closes: Time = form.closes_at.trim().parse().map_err(|_| laravel::abort(422))?;
    ensure_no_overlap(form.weekday, opens, closes, Some(hour.id)).await?;

    let id = hour.id;
    let wd = form.weekday;
    let is_open = form.is_open;
    let slot_minutes = form.slot_minutes;
    let capacity = form.capacity;

    db::query!(
        "UPDATE opening_hours
         SET weekday = {wd}, is_open = {is_open}, opens_at = {opens}, closes_at = {closes},
             slot_minutes = {slot_minutes}, capacity = {capacity}
         WHERE id = {id}"
    )
    .update()
    .await?;

    Ok(Redirect::back().with("status", "Horaires enregistrés."))
}

pub async fn destroy_hour(
    Authenticated(user): Authenticated<User>,
    hour: OpeningHour,
) -> laravel::Result<Redirect> {
    user.authorize(UserPolicy::access_backoffice, ()).await?;

    let id = hour.id;
    db::query!("DELETE FROM opening_hours WHERE id = {id}")
        .delete()
        .await?;

    Ok(Redirect::back().with("status", "Créneau supprimé."))
}

pub async fn toggle_day(
    Authenticated(user): Authenticated<User>,
    Params(weekday): Params<i16>,
    Valid(form): Valid<ToggleDayForm>,
) -> laravel::Result<Redirect> {
    user.authorize(UserPolicy::access_backoffice, ()).await?;

    if !(0..=6).contains(&weekday) {
        return Err(laravel::abort(400));
    }

    let existing = OpeningHour::query()
        .filter(OpeningHour::weekday.eq(weekday))
        .get()
        .await?;
    if existing.is_empty() {
        invalid!(is_open => "Aucune plage à activer sur ce jour.");
    }

    let open = form.is_open;
    db::query!("UPDATE opening_hours SET is_open = {open} WHERE weekday = {weekday}")
        .update()
        .await?;

    Ok(Redirect::back().with("status", "Jour mis à jour."))
}

pub async fn copy_day(
    Authenticated(user): Authenticated<User>,
    Params(weekday): Params<i16>,
    Valid(form): Valid<CopyDayForm>,
) -> laravel::Result<Redirect> {
    user.authorize(UserPolicy::access_backoffice, ()).await?;

    if !(0..=6).contains(&weekday) {
        return Err(laravel::abort(400));
    }
    if form.targets.is_empty() || form.targets.iter().any(|t| !(0..=6).contains(t)) {
        invalid!(targets => "Choisissez au moins un jour de destination valide.");
    }

    let source = OpeningHour::query()
        .filter(OpeningHour::weekday.eq(weekday))
        .get()
        .await?;
    if source.is_empty() {
        invalid!(targets => "Ce jour n'a aucune plage à copier.");
    }

    let targets: Vec<i16> = form
        .targets
        .into_iter()
        .filter(|&wd| wd != weekday)
        .collect();
    if targets.is_empty() {
        return Ok(Redirect::back().with("status", "Horaires copiés."));
    }

    db::transaction(async |tx| {
        for &target_wd in &targets {
            db::query!(tx, "DELETE FROM opening_hours WHERE weekday = {target_wd}")
                .delete()
                .await?;
            for seg in &source {
                let is_open = seg.is_open;
                let opens = seg.opens_at;
                let closes = seg.closes_at;
                let slot_minutes = seg.slot_minutes;
                let capacity = seg.capacity;
                db::query!(
                    tx,
                    "INSERT INTO opening_hours (weekday, is_open, opens_at, closes_at, slot_minutes, capacity)
                     VALUES ({target_wd}, {is_open}, {opens}, {closes}, {slot_minutes}, {capacity})"
                )
                .insert()
                .await?;
            }
        }
        Ok(())
    })
    .await?;

    Ok(Redirect::back().with("status", "Horaires copiés."))
}

pub async fn store_exception(
    Authenticated(user): Authenticated<User>,
    Valid(form): Valid<CreateScheduleExceptionForm>,
) -> laravel::Result<Redirect> {
    user.authorize(UserPolicy::access_backoffice, ()).await?;

    let from_date: Date = form.from.trim().parse().map_err(|_| laravel::abort(422))?;
    let to_date: Date = match form.to.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        Some(to) => to.parse().map_err(|_| laravel::abort(422))?,
        None => from_date,
    };

    if to_date < from_date {
        invalid!(to => "La date de fin doit être postérieure ou égale au début.");
    }

    let span = from_date
        .until(to_date)
        .map_err(|_| laravel::abort(422))?
        .get_days();
    if span > 60 {
        invalid!(to => "La plage ne peut pas dépasser 60 jours.");
    }

    let (opens_at, closes_at) = if form.is_closed {
        (None, None)
    } else {
        let opens = form
            .opens_at
            .as_deref()
            .and_then(|s| s.trim().parse::<Time>().ok());
        let closes = form
            .closes_at
            .as_deref()
            .and_then(|s| s.trim().parse::<Time>().ok());
        match (opens, closes) {
            (Some(o), Some(c)) if c > o => (Some(o), Some(c)),
            (Some(_), Some(_)) => {
                invalid!(closes_at => "L'heure de fermeture doit suivre l'ouverture.");
            }
            _ => (None, None),
        }
    };

    let reason = form
        .reason
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_owned);
    let is_closed = form.is_closed;

    db::transaction(async |tx| {
        let mut current = from_date;
        while current <= to_date {
            db::query!(
                tx,
                "INSERT INTO schedule_exceptions (date, is_closed, opens_at, closes_at, reason)
                 VALUES ({current}, {is_closed}, {opens_at}, {closes_at}, {reason})
                 ON CONFLICT (representation_id, date) DO UPDATE
                 SET is_closed = EXCLUDED.is_closed,
                     opens_at = EXCLUDED.opens_at,
                     closes_at = EXCLUDED.closes_at,
                     reason = EXCLUDED.reason"
            )
            .statement()
            .await?;
            current = current.tomorrow()?;
        }
        Ok(())
    })
    .await?;

    Ok(Redirect::back().with("status", "Exception enregistrée."))
}

pub async fn update_exception(
    Authenticated(user): Authenticated<User>,
    exception: ScheduleException,
    Valid(form): Valid<UpdateScheduleExceptionForm>,
) -> laravel::Result<Redirect> {
    user.authorize(UserPolicy::access_backoffice, ()).await?;

    let (opens_at, closes_at) = if form.is_closed {
        (None, None)
    } else {
        let opens = form
            .opens_at
            .as_deref()
            .and_then(|s| s.trim().parse::<Time>().ok());
        let closes = form
            .closes_at
            .as_deref()
            .and_then(|s| s.trim().parse::<Time>().ok());
        match (opens, closes) {
            (Some(o), Some(c)) if c > o => (Some(o), Some(c)),
            (Some(_), Some(_)) => {
                invalid!(closes_at => "L'heure de fermeture doit suivre l'ouverture.");
            }
            _ => (None, None),
        }
    };

    let id = exception.id;
    let is_closed = form.is_closed;
    let reason = form
        .reason
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_owned);

    db::query!(
        "UPDATE schedule_exceptions
         SET is_closed = {is_closed}, opens_at = {opens_at}, closes_at = {closes_at}, reason = {reason}
         WHERE id = {id}"
    )
    .update()
    .await?;

    Ok(Redirect::back().with("status", "Exception mise à jour."))
}

pub async fn destroy_exceptions(
    Authenticated(user): Authenticated<User>,
    Valid(body): Valid<DeleteExceptionsBody>,
) -> laravel::Result<Response> {
    user.authorize(UserPolicy::access_backoffice, ()).await?;

    let ids = body.ids;
    if !ids.is_empty() {
        db::query!("DELETE FROM schedule_exceptions WHERE id IN ({...ids})")
            .delete()
            .await?;
    }

    Ok(Json(json!({ "ok": true })).into_response())
}
