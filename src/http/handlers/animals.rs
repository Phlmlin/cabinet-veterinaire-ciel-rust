use laravel::db;
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use laravel::str::Uuid;
use laravel::time::civil::Date;
use laravel::validation::{ValidRequest, invalid};
use serde_json::json;

use crate::http::handlers::clients::MotivatedDeleteForm;
use crate::models::{
    Animal, AnimalPolicy, Client, Consultation, ConsultationPolicy, Prescription,
    PrescriptionPolicy, User, UserPolicy,
};
use crate::rules::IsoDate;

#[laravel::query]
pub struct AnimalsQuery {
    #[default]
    pub q: String,
}

#[laravel::input]
#[validate(authorize(AnimalPolicy::create))]
pub struct StoreAnimalForm {
    pub client_id: Uuid,
    #[validate(required, min_length(1), max_length(80))]
    pub name: String,
    #[validate(required, min_length(2), max_length(60))]
    pub species: String,
    #[validate(max_length(80))]
    pub breed: Option<String>,
    #[validate(max_length(40))]
    pub sex: Option<String>,
    #[validate(IsoDate)]
    pub birth_date: Option<String>,
    #[validate(max_length(120))]
    pub origin: Option<String>,
    #[validate(max_length(240))]
    pub diet: Option<String>,
    pub weight_kg: Option<f64>,
    #[validate(max_length(500))]
    pub allergies: Option<String>,
}

#[laravel::input]
#[validate(authorize(AnimalPolicy::update))]
pub struct UpdateAnimalForm {
    #[validate(required, min_length(1), max_length(80))]
    pub name: String,
    #[validate(required, min_length(2), max_length(60))]
    pub species: String,
    #[validate(max_length(80))]
    pub breed: Option<String>,
    #[validate(max_length(40))]
    pub sex: Option<String>,
    #[validate(IsoDate)]
    pub birth_date: Option<String>,
    #[validate(max_length(120))]
    pub origin: Option<String>,
    #[validate(max_length(240))]
    pub diet: Option<String>,
    pub weight_kg: Option<f64>,
    #[validate(max_length(500))]
    pub allergies: Option<String>,
}

#[laravel::input]
#[validate(authorize(ConsultationPolicy::create))]
pub struct ConsultationForm {
    pub appointment_id: Option<Uuid>,
    #[validate(IsoDate)]
    pub consult_date: Option<String>,
    pub weight_kg: Option<f64>,
    pub temperature_c: Option<f64>,
    #[validate(max_length(240))]
    pub diet: Option<String>,
    #[validate(max_length(2000))]
    pub diagnosis: Option<String>,
    #[validate(max_length(2000))]
    pub treatment: Option<String>,
    #[validate(max_length(2000))]
    pub client_summary: Option<String>,
    #[validate(max_length(2000))]
    pub internal_note: Option<String>,
}

#[laravel::input]
#[validate(authorize(PrescriptionPolicy::create))]
pub struct PrescriptionItemInput {
    pub product_id: Option<Uuid>,
    #[validate(required, min_length(1), max_length(200))]
    pub medication: String,
    #[validate(max_length(120))]
    pub dosage: Option<String>,
    #[validate(max_length(120))]
    pub duration: Option<String>,
    pub quantity: Option<f64>,
    #[validate(max_length(500))]
    pub notes: Option<String>,
}

#[laravel::input]
#[validate(authorize(PrescriptionPolicy::create))]
pub struct StorePrescriptionForm {
    pub consultation_id: Option<Uuid>,
    #[validate(IsoDate)]
    pub prescribed_on: Option<String>,
    #[validate(max_length(4000))]
    pub content: Option<String>,
    #[serde(default)]
    pub validated: bool,
    #[serde(default)]
    pub items: Vec<PrescriptionItemInput>,
}

fn clean_opt(opt: Option<String>) -> Option<String> {
    opt.as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_owned)
}

fn numeric_opt(val: Option<f64>) -> Option<String> {
    val.map(|v| format!("{v}"))
}

pub async fn index(
    Authenticated(user): Authenticated<User>,
    Query(query): Query<AnimalsQuery>,
) -> laravel::Result<Page> {
    user.authorize(UserPolicy::access_backoffice, ()).await?;

    let animals = db::query!(
        "SELECT a.id, a.record_no, a.client_id, a.name, a.species, a.breed, a.sex,
                a.birth_date::text AS birth_date, a.weight_kg::float8 AS weight_kg,
                c.full_name AS client_full_name, c.phone AS client_phone
         FROM animals a
         JOIN clients c ON c.id = a.client_id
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
            "client_full_name": r.try_get::<String>("client_full_name")?,
            "client_phone": r.try_get::<String>("client_phone")?,
        }))
    })
    .collect::<laravel::Result<Vec<_>>>()?;

    let clients = Client::query().order_by(Client::full_name).get().await?;

    Ok(inertia::render(
        "Animals/Index",
        props! {
            animals => animals,
            clients => clients,
            filters => json!({ "q": query.q }),
        },
    ))
}

pub async fn show(
    Authenticated(user): Authenticated<User>,
    animal: Animal,
) -> laravel::Result<Page> {
    user.authorize(UserPolicy::access_backoffice, ()).await?;

    let aid = animal.id;
    let owner = Client::find(animal.client_id).await?;

    let consultations = db::query!(
        "SELECT id, animal_id, client_id, appointment_id, consult_date::text AS consult_date,
                weight_kg::float8 AS weight_kg, temperature_c::float8 AS temperature_c,
                diet, diagnosis, treatment, client_summary, internal_note, created_at::text AS created_at
         FROM consultations WHERE animal_id = {aid} ORDER BY consult_date DESC"
    )
    .select()
    .await?
    .into_iter()
    .map(|r| -> laravel::Result<serde_json::Value> {
        Ok(json!({
            "id": r.try_get::<Uuid>("id")?,
            "animal_id": r.try_get::<Uuid>("animal_id")?,
            "client_id": r.try_get::<Option<Uuid>>("client_id")?,
            "appointment_id": r.try_get::<Option<Uuid>>("appointment_id")?,
            "consult_date": r.try_get::<String>("consult_date")?,
            "weight_kg": r.try_get::<Option<f64>>("weight_kg")?,
            "temperature_c": r.try_get::<Option<f64>>("temperature_c")?,
            "diet": r.try_get::<Option<String>>("diet")?,
            "diagnosis": r.try_get::<Option<String>>("diagnosis")?,
            "treatment": r.try_get::<Option<String>>("treatment")?,
            "client_summary": r.try_get::<Option<String>>("client_summary")?,
            "internal_note": r.try_get::<Option<String>>("internal_note")?,
            "created_at": r.try_get::<String>("created_at")?,
        }))
    })
    .collect::<laravel::Result<Vec<_>>>()?;

    let vaccinations = db::query!(
        "SELECT id, animal_id, vaccine, given_on::text AS given_on, next_due::text AS next_due, notes, consultation_id
         FROM vaccinations WHERE animal_id = {aid} ORDER BY given_on DESC"
    )
    .select()
    .await?
    .into_iter()
    .map(|r| -> laravel::Result<serde_json::Value> {
        Ok(json!({
            "id": r.try_get::<Uuid>("id")?,
            "animal_id": r.try_get::<Uuid>("animal_id")?,
            "vaccine": r.try_get::<String>("vaccine")?,
            "given_on": r.try_get::<String>("given_on")?,
            "next_due": r.try_get::<Option<String>>("next_due")?,
            "notes": r.try_get::<Option<String>>("notes")?,
            "consultation_id": r.try_get::<Option<Uuid>>("consultation_id")?,
        }))
    })
    .collect::<laravel::Result<Vec<_>>>()?;

    let prescription_rows = db::query!(
        "SELECT id, animal_id, consultation_id, content, validated, prescribed_on::text AS prescribed_on
         FROM prescriptions WHERE animal_id = {aid} ORDER BY prescribed_on DESC, created_at DESC"
    )
    .select()
    .await?;

    let item_rows = db::query!(
        "SELECT pi.id, pi.prescription_id, pi.product_id, pi.medication, pi.dosage, pi.duration,
                pi.quantity::float8 AS quantity, pi.notes
         FROM prescription_items pi
         JOIN prescriptions pr ON pr.id = pi.prescription_id
         WHERE pr.animal_id = {aid}"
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
                    "product_id": item.try_get::<Option<Uuid>>("product_id")?,
                    "medication": item.try_get::<String>("medication")?,
                    "dosage": item.try_get::<Option<String>>("dosage")?,
                    "duration": item.try_get::<Option<String>>("duration")?,
                    "quantity": item.try_get::<Option<f64>>("quantity")?,
                    "notes": item.try_get::<Option<String>>("notes")?,
                }));
            }
        }
        prescriptions.push(json!({
            "id": pid,
            "animal_id": pr.try_get::<Uuid>("animal_id")?,
            "consultation_id": pr.try_get::<Option<Uuid>>("consultation_id")?,
            "content": pr.try_get::<Option<String>>("content")?,
            "validated": pr.try_get::<bool>("validated")?,
            "prescribed_on": pr.try_get::<String>("prescribed_on")?,
            "items": items,
        }));
    }

    let invoices = db::query!(
        "SELECT id, number, kind::text AS kind, status::text AS status, issue_date::text AS issue_date, total_xaf
         FROM invoices WHERE animal_id = {aid} ORDER BY issue_date DESC"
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

    Ok(inertia::render(
        "Animals/Show",
        props! {
            animal => animal,
            owner => owner,
            consultations => consultations,
            vaccinations => vaccinations,
            prescriptions => prescriptions,
            invoices => invoices,
        },
    ))
}

pub async fn store(
    Authenticated(user): Authenticated<User>,
    input: ValidRequest<StoreAnimalForm>,
) -> laravel::Result<Response> {
    user.authorize(AnimalPolicy::create, ()).await?;
    let (form, request) = input.into_parts();

    Client::find_or_fail(form.client_id).await?;

    let cid = form.client_id;
    let name = form.name.trim().to_owned();
    let species = form.species.trim().to_owned();
    let breed = clean_opt(form.breed);
    let sex = clean_opt(form.sex);
    let birth_date: Option<Date> = match clean_opt(form.birth_date) {
        Some(d) => Some(d.parse().map_err(|_| laravel::abort(422))?),
        None => None,
    };
    let origin = clean_opt(form.origin);
    let diet = clean_opt(form.diet);
    let weight_kg = numeric_opt(form.weight_kg);
    let allergies = clean_opt(form.allergies);

    let id = db::query!(
        "INSERT INTO animals (client_id, name, species, breed, sex, birth_date, origin, diet, weight_kg, allergies)
         VALUES ({cid}, {name}, {species}, {breed}, {sex}, {birth_date}, {origin}, {diet}, {weight_kg}::numeric, {allergies})
         RETURNING id"
    )
    .scalar::<Uuid>()
    .await?
    .or_abort(500)?;

    if request.wants_json() {
        Ok((StatusCode::CREATED, Json(json!({ "id": id }))).into_response())
    } else {
        Ok(Redirect::to(format!("/animaux/{id}"))
            .with("status", "Animal enregistré.")
            .into_response())
    }
}

pub async fn update(
    Authenticated(user): Authenticated<User>,
    animal: Animal,
    input: ValidRequest<UpdateAnimalForm>,
) -> laravel::Result<Response> {
    user.authorize(AnimalPolicy::update, ()).await?;
    let (form, request) = input.into_parts();

    let aid = animal.id;
    let actor_id = user.id.to_string();
    let name = form.name.trim().to_owned();
    let species = form.species.trim().to_owned();
    let breed = clean_opt(form.breed);
    let sex = clean_opt(form.sex);
    let birth_date: Option<Date> = match clean_opt(form.birth_date) {
        Some(d) => Some(d.parse().map_err(|_| laravel::abort(422))?),
        None => None,
    };
    let origin = clean_opt(form.origin);
    let diet = clean_opt(form.diet);
    let weight_kg = numeric_opt(form.weight_kg);
    let allergies = clean_opt(form.allergies);

    db::transaction(async |tx| {
        db::query!(tx, "SELECT set_config('app.user_id', {actor_id}, true)")
            .select_one()
            .await?;
        db::query!(
            tx,
            "UPDATE animals
             SET name = {name}, species = {species}, breed = {breed}, sex = {sex},
                 birth_date = {birth_date}, origin = {origin}, diet = {diet},
                 weight_kg = {weight_kg}::numeric, allergies = {allergies}
             WHERE id = {aid}"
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
            .with("status", "Fiche animal mise à jour.")
            .into_response())
    }
}

pub async fn impact(
    Authenticated(user): Authenticated<User>,
    animal: Animal,
) -> laravel::Result<Json<serde_json::Value>> {
    user.authorize(AnimalPolicy::delete, ()).await?;

    let aid = animal.id;
    let actor_id = user.id.to_string();
    let res = db::transaction(async |tx| {
        db::query!(tx, "SELECT set_config('app.user_id', {actor_id}, true)")
            .select_one()
            .await?;
        db::query!(tx, "SELECT public.deletion_impact('animal', {aid}) AS impact")
            .scalar::<serde_json::Value>()
            .await
    })
    .await?
    .unwrap_or(json!({}));

    Ok(Json(res))
}

pub async fn destroy(
    Authenticated(user): Authenticated<User>,
    animal: Animal,
    input: ValidRequest<MotivatedDeleteForm>,
) -> laravel::Result<Response> {
    user.authorize(AnimalPolicy::delete, ()).await?;
    let (form, request) = input.into_parts();

    let aid = animal.id;
    let actor_id = user.id.to_string();
    let reason = form.reason.trim().to_owned();

    let impact = db::transaction(async |tx| {
        db::query!(tx, "SELECT set_config('app.user_id', {actor_id}, true)")
            .select_one()
            .await?;
        db::query!(
            tx,
            "SELECT public.delete_animal({aid}, {reason}) AS impact"
        )
        .scalar::<serde_json::Value>()
        .await
    })
    .await?
    .unwrap_or(json!({}));

    if request.wants_json() {
        Ok(Json(json!({ "ok": true, "impact": impact })).into_response())
    } else {
        Ok(Redirect::to("/animaux")
            .with("status", "Animal supprimé.")
            .into_response())
    }
}

pub async fn store_consultation(
    Authenticated(user): Authenticated<User>,
    animal: Animal,
    input: ValidRequest<ConsultationForm>,
) -> laravel::Result<Response> {
    user.authorize(ConsultationPolicy::create, ()).await?;
    let (form, request) = input.into_parts();

    let aid = animal.id;
    let cid = animal.client_id;
    let appt_id = form.appointment_id;
    let actor_id = user.id;
    let consult_date: Option<Date> = match clean_opt(form.consult_date) {
        Some(d) => Some(d.parse().map_err(|_| laravel::abort(422))?),
        None => None,
    };
    let weight_kg = numeric_opt(form.weight_kg);
    let temp_c = numeric_opt(form.temperature_c);
    let diet = clean_opt(form.diet);
    let diagnosis = clean_opt(form.diagnosis);
    let treatment = clean_opt(form.treatment);
    let client_summary = clean_opt(form.client_summary);
    let internal_note = clean_opt(form.internal_note);

    let id = db::query!(
        "INSERT INTO consultations (
            animal_id, client_id, appointment_id, consult_date, weight_kg, temperature_c,
            diet, diagnosis, treatment, client_summary, internal_note, created_by
         )
         VALUES (
            {aid}, {cid}, {appt_id}, COALESCE({consult_date}::timestamptz, NOW()),
            {weight_kg}::numeric, {temp_c}::numeric, {diet}, {diagnosis}, {treatment},
            {client_summary}, {internal_note}, {actor_id}
         )
         RETURNING id"
    )
    .scalar::<Uuid>()
    .await?
    .or_abort(500)?;

    if request.wants_json() {
        Ok((StatusCode::CREATED, Json(json!({ "id": id }))).into_response())
    } else {
        Ok(Redirect::back()
            .with("status", "Consultation enregistrée.")
            .into_response())
    }
}

pub async fn update_consultation(
    Authenticated(user): Authenticated<User>,
    consultation: Consultation,
    input: ValidRequest<ConsultationForm>,
) -> laravel::Result<Response> {
    user.authorize(ConsultationPolicy::update, ()).await?;
    let (form, request) = input.into_parts();

    let consult_id = consultation.id;
    let actor_id = user.id.to_string();
    let consult_date: Option<Date> = match clean_opt(form.consult_date) {
        Some(d) => Some(d.parse().map_err(|_| laravel::abort(422))?),
        None => None,
    };
    let weight_kg = numeric_opt(form.weight_kg);
    let temp_c = numeric_opt(form.temperature_c);
    let diet = clean_opt(form.diet);
    let diagnosis = clean_opt(form.diagnosis);
    let treatment = clean_opt(form.treatment);
    let client_summary = clean_opt(form.client_summary);
    let internal_note = clean_opt(form.internal_note);

    db::transaction(async |tx| {
        db::query!(tx, "SELECT set_config('app.user_id', {actor_id}, true)")
            .select_one()
            .await?;
        db::query!(
            tx,
            "UPDATE consultations
             SET consult_date = COALESCE({consult_date}::timestamptz, consult_date),
                 weight_kg = {weight_kg}::numeric,
                 temperature_c = {temp_c}::numeric,
                 diet = {diet},
                 diagnosis = {diagnosis},
                 treatment = {treatment},
                 client_summary = {client_summary},
                 internal_note = {internal_note}
             WHERE id = {consult_id}"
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
            .with("status", "Consultation corrigée.")
            .into_response())
    }
}

pub async fn store_prescription(
    Authenticated(user): Authenticated<User>,
    animal: Animal,
    input: ValidRequest<StorePrescriptionForm>,
) -> laravel::Result<Response> {
    user.authorize(PrescriptionPolicy::create, ()).await?;
    let (form, request) = input.into_parts();

    let has_content = form
        .content
        .as_deref()
        .is_some_and(|s| !s.trim().is_empty());
    if !has_content && form.items.is_empty() {
        invalid!(content => "Ajoutez au moins un médicament ou un contenu libre.");
    }

    let aid = animal.id;
    let cid = form.consultation_id;
    let prescribed_on: Date = match clean_opt(form.prescribed_on) {
        Some(d) => d.parse().map_err(|_| laravel::abort(422))?,
        None => laravel::now().in_tz("Africa/Libreville")?.date(),
    };
    let content = clean_opt(form.content).unwrap_or_default();
    let validated = form.validated;
    let actor_id = user.id;
    let items = form.items;

    let prescription_id = db::transaction(async |tx| {
        let pid = db::query!(
            tx,
            "INSERT INTO prescriptions (animal_id, consultation_id, content, validated, created_by, prescribed_on)
             VALUES ({aid}, {cid}, {content}, {validated}, {actor_id}, {prescribed_on})
             RETURNING id"
        )
        .scalar::<Uuid>()
        .await?
        .or_abort(500)?;

        for item in items {
            let product_id = item.product_id;
            let medication = item.medication.trim().to_owned();
            let dosage = clean_opt(item.dosage);
            let duration = clean_opt(item.duration);
            let qty = format!("{}", item.quantity.unwrap_or(1.0).max(0.1));
            let notes = clean_opt(item.notes);

            db::query!(
                tx,
                "INSERT INTO prescription_items (prescription_id, product_id, medication, dosage, duration, quantity, notes)
                 VALUES ({pid}, {product_id}, {medication}, {dosage}, {duration}, {qty}::numeric, {notes})"
            )
            .insert()
            .await?;
        }

        Ok(pid)
    })
    .await?;

    if validated {
        crate::mail::queue_prescription_validated_mail(prescription_id).await;
    }

    if request.wants_json() {
        Ok((StatusCode::CREATED, Json(json!({ "id": prescription_id }))).into_response())
    } else {
        Ok(Redirect::back()
            .with("status", "Ordonnance enregistrée.")
            .into_response())
    }
}

pub async fn validate_prescription(
    Authenticated(user): Authenticated<User>,
    prescription: Prescription,
    request: Request,
) -> laravel::Result<Response> {
    user.authorize(PrescriptionPolicy::update, ()).await?;

    let pid = prescription.id;
    db::query!("UPDATE prescriptions SET validated = true WHERE id = {pid}")
        .update()
        .await?;

    if !prescription.validated {
        crate::mail::queue_prescription_validated_mail(pid).await;
    }

    if request.wants_json() {
        Ok(Json(json!({ "ok": true })).into_response())
    } else {
        Ok(Redirect::back()
            .with("status", "Ordonnance validée.")
            .into_response())
    }
}
