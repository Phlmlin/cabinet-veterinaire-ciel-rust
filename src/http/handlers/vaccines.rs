use laravel::db;
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use laravel::str::Uuid;
use laravel::time::civil::Date;
use laravel::validation::ValidRequest;
use serde_json::json;

use crate::models::{Animal, ConsultationPolicy, User, UserPolicy};
use crate::rules::IsoDate;

pub const COMMON_VACCINES: [&str; 9] = [
    "Rage",
    "Carré",
    "Parvovirose",
    "Leptospirose",
    "Hépatite de Rubarth",
    "Toux du chenil",
    "Typhus",
    "Coryza",
    "Leucose",
];

#[laravel::query]
pub struct VaccinesQuery {
    #[default]
    pub filter: String,
    #[default]
    pub q: String,
}

#[laravel::input]
#[validate(authorize(ConsultationPolicy::create))]
pub struct StoreVaccinationForm {
    pub animal_id: Uuid,
    #[validate(required, min_length(1), max_length(120))]
    pub vaccine: String,
    #[validate(IsoDate)]
    pub given_on: Option<String>,
    #[validate(IsoDate)]
    pub next_due: Option<String>,
    #[validate(max_length(500))]
    pub notes: Option<String>,
    pub consultation_id: Option<Uuid>,
}

pub async fn index(
    Authenticated(user): Authenticated<User>,
    Query(query): Query<VaccinesQuery>,
) -> laravel::Result<Page> {
    user.authorize(UserPolicy::access_backoffice, ()).await?;

    let today = laravel::now().in_tz("Africa/Libreville")?.date();
    let filter = match query.filter.as_str() {
        "retard" | "today" | "tomorrow" | "d3" | "d7" | "d30" | "all" => query.filter,
        _ => "d7".to_owned(),
    };
    let q = query.q.trim().to_lowercase();

    let rows = db::query!(
        "SELECT v.id, v.vaccine, v.given_on, v.next_due, v.notes, v.animal_id,
                a.name AS animal_name, a.species AS animal_species, a.client_id,
                c.full_name AS client_full_name, c.phone AS client_phone
         FROM vaccinations v
         JOIN animals a ON a.id = v.animal_id
         JOIN clients c ON c.id = a.client_id
         WHERE v.next_due IS NOT NULL
         ORDER BY v.next_due ASC"
    )
    .select()
    .await?;

    let mut all_reminders = Vec::new();
    let mut reminders = Vec::new();
    for r in rows {
        let next_due: Date = r.try_get("next_due")?;
        let given_on: Date = r.try_get("given_on")?;
        let days_diff = today.until(next_due).map(|span| span.get_days()).unwrap_or(0);

        let animal_name: String = r.try_get("animal_name")?;
        let client_name: String = r.try_get("client_full_name")?;
        let vaccine: String = r.try_get("vaccine")?;

        let item = json!({
            "id": r.try_get::<Uuid>("id")?,
            "vaccine": vaccine,
            "given_on": given_on.to_string(),
            "next_due": next_due.to_string(),
            "days_diff": days_diff,
            "notes": r.try_get::<Option<String>>("notes")?,
            "animal_id": r.try_get::<Uuid>("animal_id")?,
            "animal_name": animal_name,
            "animal_species": r.try_get::<String>("animal_species")?,
            "client_id": r.try_get::<Uuid>("client_id")?,
            "client_full_name": client_name,
            "client_phone": r.try_get::<String>("client_phone")?,
        });
        all_reminders.push(item.clone());

        let matches_filter = match filter.as_str() {
            "all" => true,
            "retard" => days_diff < 0,
            "today" => days_diff == 0,
            "tomorrow" => days_diff == 1,
            "d3" => days_diff <= 3,
            "d7" => days_diff <= 7,
            "d30" => days_diff <= 30,
            _ => true,
        };
        let matches_search = q.is_empty()
            || item["animal_name"]
                .as_str()
                .is_some_and(|s| s.to_lowercase().contains(&q))
            || item["client_full_name"]
                .as_str()
                .is_some_and(|s| s.to_lowercase().contains(&q))
            || item["vaccine"].as_str().is_some_and(|s| s.to_lowercase().contains(&q));

        if matches_filter && matches_search {
            reminders.push(item);
        }
    }

    let recorded_vaccinations = db::query!(
        "SELECT v.id, v.vaccine, v.given_on, v.next_due, v.notes, v.animal_id,
                a.name AS animal_name, a.species AS animal_species, a.client_id,
                c.full_name AS client_full_name, c.phone AS client_phone
         FROM vaccinations v
         JOIN animals a ON a.id = v.animal_id
         JOIN clients c ON c.id = a.client_id
         ORDER BY v.given_on DESC, v.created_at DESC"
    )
    .select()
    .await?
    .into_iter()
    .map(|r| -> laravel::Result<serde_json::Value> {
        let given_on: Date = r.try_get("given_on")?;
        let next_due: Option<Date> = r.try_get("next_due")?;
        Ok(json!({
            "id": r.try_get::<Uuid>("id")?,
            "vaccine": r.try_get::<String>("vaccine")?,
            "given_on": given_on.to_string(),
            "next_due": next_due.map(|d| d.to_string()),
            "notes": r.try_get::<Option<String>>("notes")?,
            "animal_id": r.try_get::<Uuid>("animal_id")?,
            "animal_name": r.try_get::<String>("animal_name")?,
            "animal_species": r.try_get::<String>("animal_species")?,
            "client_id": r.try_get::<Uuid>("client_id")?,
            "client_full_name": r.try_get::<String>("client_full_name")?,
            "client_phone": r.try_get::<String>("client_phone")?,
        }))
    })
    .collect::<laravel::Result<Vec<_>>>()?;

    let animals = db::query!(
        "SELECT a.id, a.name, a.species, c.full_name AS client_full_name
         FROM animals a
         JOIN clients c ON c.id = a.client_id
         ORDER BY a.name"
    )
    .select()
    .await?
    .into_iter()
    .map(|r| -> laravel::Result<serde_json::Value> {
        Ok(json!({
            "id": r.try_get::<Uuid>("id")?,
            "name": r.try_get::<String>("name")?,
            "species": r.try_get::<String>("species")?,
            "client_full_name": r.try_get::<String>("client_full_name")?,
        }))
    })
    .collect::<laravel::Result<Vec<_>>>()?;

    Ok(inertia::render(
        "Vaccines",
        props! {
            reminders => reminders,
            allReminders => all_reminders,
            recordedVaccinations => recorded_vaccinations,
            filter => filter,
            q => query.q,
            commonVaccines => COMMON_VACCINES,
            animals => animals,
        },
    ))
}

pub async fn store(
    Authenticated(user): Authenticated<User>,
    input: ValidRequest<StoreVaccinationForm>,
) -> laravel::Result<Response> {
    user.authorize(ConsultationPolicy::create, ()).await?;
    let (form, request) = input.into_parts();

    Animal::find_or_fail(form.animal_id).await?;

    let aid = form.animal_id;
    let vaccine = form.vaccine.trim().to_owned();
    let given_on: Date = match form.given_on.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        Some(d) => d.parse().map_err(|_| laravel::abort(422))?,
        None => laravel::now().in_tz("Africa/Libreville")?.date(),
    };
    let next_due: Option<Date> = match form.next_due.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        Some(d) => Some(d.parse().map_err(|_| laravel::abort(422))?),
        None => None,
    };
    let notes = form
        .notes
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_owned);
    let consultation_id = form.consultation_id;

    let id = db::query!(
        "INSERT INTO vaccinations (animal_id, vaccine, given_on, next_due, notes, consultation_id)
         VALUES ({aid}, {vaccine}, {given_on}, {next_due}, {notes}, {consultation_id})
         RETURNING id"
    )
    .scalar::<Uuid>()
    .await?
    .or_abort(500)?;

    if request.wants_json() {
        Ok((StatusCode::CREATED, Json(json!({ "id": id }))).into_response())
    } else {
        Ok(Redirect::back()
            .with("status", "Vaccination enregistrée.")
            .into_response())
    }
}
