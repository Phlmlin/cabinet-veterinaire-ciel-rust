use laravel::db;
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use laravel::str::Uuid;
use laravel::time::civil::Date;
use laravel::validation::{ValidRequest, invalid};
use serde_json::json;

use crate::http::handlers::clients::MotivatedDeleteForm;
use crate::models::{
    Employee, EmployeeContract, EmployeePolicy, EmployeeStatus, EmploymentContractType, User,
};
use crate::rules::{GabonPhone, IsoDate};

#[laravel::input]
#[validate(authorize(EmployeePolicy::manage))]
pub struct EmployeeForm {
    #[validate(required, min_length(1), max_length(120))]
    pub last_name: String,
    #[validate(required, min_length(1), max_length(120))]
    pub first_name: String,
    #[validate(max_length(120))]
    pub job_title: Option<String>,
    #[validate(GabonPhone)]
    pub phone: Option<String>,
    #[validate(max_length(160))]
    pub email: Option<String>,
    #[validate(max_length(120))]
    pub quartier: Option<String>,
    #[validate(max_length(240))]
    pub address: Option<String>,
    pub status: Option<EmployeeStatus>,
    #[validate(IsoDate)]
    pub hired_on: Option<String>,
    pub profile_id: Option<Uuid>,
    #[validate(max_length(1000))]
    pub notes: Option<String>,
}

#[laravel::input]
#[validate(authorize(EmployeePolicy::manage_contracts))]
pub struct EmployeeContractForm {
    pub contract_type: EmploymentContractType,
    #[validate(required, IsoDate)]
    pub start_date: String,
    #[validate(IsoDate)]
    pub end_date: Option<String>,
    #[validate(min_value(0))]
    pub salary_xaf: i64,
    #[validate(max_length(240))]
    pub file_path: Option<String>,
    #[validate(max_length(1000))]
    pub notes: Option<String>,
}

fn clean_opt(opt: Option<String>) -> Option<String> {
    opt.as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_owned)
}

fn emp_status_str(status: EmployeeStatus) -> &'static str {
    match status {
        EmployeeStatus::EnPoste => "en_poste",
        EmployeeStatus::Sorti => "sorti",
    }
}

fn contract_type_str(ct: EmploymentContractType) -> &'static str {
    match ct {
        EmploymentContractType::Cdi => "cdi",
        EmploymentContractType::Cdd => "cdd",
        EmploymentContractType::Stage => "stage",
        EmploymentContractType::Prestation => "prestation",
    }
}

fn contract_metrics(
    today: Date,
    start_date: Date,
    end_date: Option<Date>,
) -> (Option<i64>, bool, bool) {
    let _ = start_date;
    let Some(end) = end_date else {
        return (None, false, false);
    };
    let days = today.until(end).map(|s| s.get_days() as i64).unwrap_or(0);
    let is_expiring_soon = (0..=30).contains(&days);
    let is_expired = days < 0;
    (Some(days), is_expiring_soon, is_expired)
}

fn select_current_contract(
    contracts: &[serde_json::Value],
    today_iso: &str,
) -> Option<serde_json::Value> {
    if contracts.is_empty() {
        return None;
    }
    let mut sorted = contracts.to_vec();
    sorted.sort_by(|a, b| {
        let sa = a["start_date"].as_str().unwrap_or("");
        let sb = b["start_date"].as_str().unwrap_or("");
        sb.cmp(sa)
    });
    sorted
        .iter()
        .find(|c| {
            let start = c["start_date"].as_str().unwrap_or("");
            let end = c["end_date"].as_str();
            start <= today_iso && end.is_none_or(|e| e >= today_iso)
        })
        .cloned()
        .or_else(|| sorted.into_iter().next())
}

pub async fn index(Authenticated(user): Authenticated<User>) -> laravel::Result<Page> {
    user.authorize(EmployeePolicy::view_any, ()).await?;

    let today = laravel::now().in_tz("Africa/Libreville")?.date();
    let today_iso = today.to_string();

    let emp_rows = db::query!(
        "SELECT e.id, e.matricule, e.last_name, e.first_name, e.job_title, e.phone,
                e.email, e.quartier, e.address, e.status::text AS status,
                e.hired_on::text AS hired_on, e.profile_id, e.notes,
                e.representation_id, r.name AS representation_name,
                p.full_name AS profile_name
         FROM employees e
         LEFT JOIN profiles p ON p.id = e.profile_id
         LEFT JOIN public.representations r ON r.id = e.representation_id
         ORDER BY e.last_name ASC, e.first_name ASC"
    )
    .select()
    .await?;

    let contract_rows = db::query!(
        "SELECT id, employee_id, contract_type::text AS contract_type, start_date, end_date,
                salary_xaf, file_path, notes
         FROM employee_contracts
         ORDER BY start_date DESC"
    )
    .select()
    .await?;

    let mut contracts_by_emp: std::collections::HashMap<Uuid, Vec<serde_json::Value>> =
        std::collections::HashMap::new();
    for c in contract_rows {
        let emp_id: Uuid = c.try_get("employee_id")?;
        let start_date: Date = c.try_get("start_date")?;
        let end_date: Option<Date> = c.try_get("end_date")?;
        let (days_until, is_expiring_soon, is_expired) =
            contract_metrics(today, start_date, end_date);
        contracts_by_emp.entry(emp_id).or_default().push(json!({
            "id": c.try_get::<Uuid>("id")?,
            "employee_id": emp_id,
            "contract_type": c.try_get::<String>("contract_type")?,
            "start_date": start_date.to_string(),
            "end_date": end_date.map(|d| d.to_string()),
            "salary_xaf": c.try_get::<i64>("salary_xaf")?,
            "file_path": c.try_get::<Option<String>>("file_path")?,
            "notes": c.try_get::<Option<String>>("notes")?,
            "days_until": days_until,
            "is_expiring_soon": is_expiring_soon,
            "is_expired": is_expired,
        }));
    }

    let mut employees = Vec::with_capacity(emp_rows.len());
    for e in emp_rows {
        let emp_id: Uuid = e.try_get("id")?;
        let emp_contracts = contracts_by_emp.remove(&emp_id).unwrap_or_default();
        let current = select_current_contract(&emp_contracts, &today_iso);
        employees.push(json!({
            "id": emp_id,
            "matricule": e.try_get::<Option<String>>("matricule")?,
            "last_name": e.try_get::<String>("last_name")?,
            "first_name": e.try_get::<String>("first_name")?,
            "job_title": e.try_get::<Option<String>>("job_title")?,
            "phone": e.try_get::<Option<String>>("phone")?,
            "email": e.try_get::<Option<String>>("email")?,
            "quartier": e.try_get::<Option<String>>("quartier")?,
            "address": e.try_get::<Option<String>>("address")?,
            "status": e.try_get::<String>("status")?,
            "hired_on": e.try_get::<Option<String>>("hired_on")?,
            "profile_id": e.try_get::<Option<Uuid>>("profile_id")?,
            "profile_name": e.try_get::<Option<String>>("profile_name")?,
            "representation_id": e.try_get::<Uuid>("representation_id")?,
            "representation_name": e.try_get::<Option<String>>("representation_name")?,
            "notes": e.try_get::<Option<String>>("notes")?,
            "current_contract": current,
            "contract_count": emp_contracts.len(),
        }));
    }

    Ok(inertia::render("Employees/Index", props! { employees }))
}

pub async fn show(
    Authenticated(user): Authenticated<User>,
    employee: Employee,
) -> laravel::Result<Page> {
    user.authorize(EmployeePolicy::view_any, ()).await?;

    let today = laravel::now().in_tz("Africa/Libreville")?.date();
    let today_iso = today.to_string();
    let eid = employee.id;

    let contracts: Vec<serde_json::Value> = db::query!(
        "SELECT id, employee_id, contract_type::text AS contract_type, start_date, end_date,
                salary_xaf, file_path, notes, created_at::text AS created_at
         FROM employee_contracts
         WHERE employee_id = {eid}
         ORDER BY start_date DESC"
    )
    .select()
    .await?
    .into_iter()
    .map(|c| -> laravel::Result<serde_json::Value> {
        let start_date: Date = c.try_get("start_date")?;
        let end_date: Option<Date> = c.try_get("end_date")?;
        let (days_until, is_expiring_soon, is_expired) =
            contract_metrics(today, start_date, end_date);
        Ok(json!({
            "id": c.try_get::<Uuid>("id")?,
            "employee_id": c.try_get::<Uuid>("employee_id")?,
            "contract_type": c.try_get::<String>("contract_type")?,
            "start_date": start_date.to_string(),
            "end_date": end_date.map(|d| d.to_string()),
            "salary_xaf": c.try_get::<i64>("salary_xaf")?,
            "file_path": c.try_get::<Option<String>>("file_path")?,
            "notes": c.try_get::<Option<String>>("notes")?,
            "created_at": c.try_get::<String>("created_at")?,
            "days_until": days_until,
            "is_expiring_soon": is_expiring_soon,
            "is_expired": is_expired,
        }))
    })
    .collect::<laravel::Result<Vec<_>>>()?;

    let current = select_current_contract(&contracts, &today_iso);

    let linked_profile = if let Some(pid) = employee.profile_id {
        db::query!("SELECT id, full_name, email FROM profiles WHERE id = {pid}")
            .select_one()
            .await?
            .map(|r| -> laravel::Result<serde_json::Value> {
                Ok(json!({
                    "id": r.try_get::<Uuid>("id")?,
                    "full_name": r.try_get::<String>("full_name")?,
                    "email": r.try_get::<Option<String>>("email")?,
                }))
            })
            .transpose()?
    } else {
        None
    };

    let representation_name = db::query!(
        "SELECT r.name
         FROM employees e
         JOIN public.representations r ON r.id = e.representation_id
         WHERE e.id = {eid}"
    )
    .scalar::<String>()
    .await?;

    Ok(inertia::render(
        "Employees/Show",
        props! {
            employee => employee,
            contracts => contracts,
            currentContract => current,
            linkedProfile => linked_profile,
            representationName => representation_name,
        },
    ))
}

pub async fn store(
    Authenticated(user): Authenticated<User>,
    input: ValidRequest<EmployeeForm>,
) -> laravel::Result<Response> {
    user.authorize(EmployeePolicy::manage, ()).await?;
    let (form, request) = input.into_parts();

    let last_name = form.last_name.trim().to_owned();
    let first_name = form.first_name.trim().to_owned();
    let job_title = clean_opt(form.job_title);
    let phone = clean_opt(form.phone);
    let email = clean_opt(form.email).map(|s| s.to_lowercase());
    let quartier = clean_opt(form.quartier);
    let address = clean_opt(form.address);
    let status = emp_status_str(form.status.unwrap_or(EmployeeStatus::EnPoste));
    let hired_on: Option<Date> = match clean_opt(form.hired_on) {
        Some(d) => Some(d.parse().map_err(|_| laravel::abort(422))?),
        None => None,
    };
    let profile_id = form.profile_id;
    let notes = clean_opt(form.notes);

    let row = db::query!(
        "INSERT INTO employees (
            last_name, first_name, job_title, phone, email, quartier, address,
            status, hired_on, profile_id, notes
         )
         VALUES (
            {last_name}, {first_name}, {job_title}, {phone}, {email}, {quartier}, {address},
            {status}::public.employee_status, {hired_on}, {profile_id}, {notes}
         )
         RETURNING id, matricule"
    )
    .select_one()
    .await?
    .or_abort(500)?;

    let id: Uuid = row.try_get("id")?;
    let matricule: Option<String> = row.try_get("matricule")?;

    if request.wants_json() {
        Ok((
            StatusCode::CREATED,
            Json(json!({ "id": id, "matricule": matricule })),
        )
            .into_response())
    } else {
        Ok(Redirect::to(format!("/employes/{id}"))
            .with("status", "Employé créé.")
            .into_response())
    }
}

pub async fn update(
    Authenticated(user): Authenticated<User>,
    employee: Employee,
    input: ValidRequest<EmployeeForm>,
) -> laravel::Result<Response> {
    user.authorize(EmployeePolicy::manage, ()).await?;
    let (form, request) = input.into_parts();

    let eid = employee.id;
    let last_name = form.last_name.trim().to_owned();
    let first_name = form.first_name.trim().to_owned();
    let job_title = clean_opt(form.job_title);
    let phone = clean_opt(form.phone);
    let email = clean_opt(form.email).map(|s| s.to_lowercase());
    let quartier = clean_opt(form.quartier);
    let address = clean_opt(form.address);
    let status = emp_status_str(form.status.unwrap_or(employee.status));
    let hired_on: Option<Date> = match clean_opt(form.hired_on) {
        Some(d) => Some(d.parse().map_err(|_| laravel::abort(422))?),
        None => None,
    };
    let profile_id = form.profile_id;
    let notes = clean_opt(form.notes);

    db::query!(
        "UPDATE employees
         SET last_name = {last_name}, first_name = {first_name}, job_title = {job_title},
             phone = {phone}, email = {email}, quartier = {quartier}, address = {address},
             status = {status}::public.employee_status, hired_on = {hired_on},
             profile_id = {profile_id}, notes = {notes}
         WHERE id = {eid}"
    )
    .update()
    .await?;

    if request.wants_json() {
        Ok(Json(json!({ "ok": true })).into_response())
    } else {
        Ok(Redirect::back()
            .with("status", "Fiche employé mise à jour.")
            .into_response())
    }
}

pub async fn impact(
    Authenticated(user): Authenticated<User>,
    employee: Employee,
) -> laravel::Result<Json<serde_json::Value>> {
    user.authorize(EmployeePolicy::delete, ()).await?;

    let eid = employee.id;
    let actor_id = user.id.to_string();
    let res = db::transaction(async |tx| {
        db::query!(tx, "SELECT set_config('app.user_id', {actor_id}, true)")
            .select_one()
            .await?;
        db::query!(tx, "SELECT public.deletion_impact('employee', {eid}) AS impact")
            .scalar::<serde_json::Value>()
            .await
    })
    .await?
    .unwrap_or(json!({}));

    Ok(Json(res))
}

pub async fn destroy(
    Authenticated(user): Authenticated<User>,
    employee: Employee,
    input: ValidRequest<MotivatedDeleteForm>,
) -> laravel::Result<Response> {
    user.authorize(EmployeePolicy::delete, ()).await?;
    let (form, request) = input.into_parts();

    let eid = employee.id;
    let actor_id = user.id.to_string();
    let reason = form.reason.trim().to_owned();

    let impact = db::transaction(async |tx| {
        db::query!(tx, "SELECT set_config('app.user_id', {actor_id}, true)")
            .select_one()
            .await?;
        let impact = db::query!(
            tx,
            "SELECT public.delete_employee({eid}, {reason}) AS impact"
        )
        .scalar::<serde_json::Value>()
        .await?
        .unwrap_or(json!({}));

        if let Some(paths) = impact.get("file_paths").and_then(|v| v.as_array()) {
            let paths: Vec<String> = paths
                .iter()
                .filter_map(|p| p.as_str().map(str::to_owned))
                .collect();
            if !paths.is_empty() {
                db::query!(
                    tx,
                    "DELETE FROM clinic_private.contract_files WHERE (representation_id=clinic_scope.selected() OR clinic_scope.selected() IS NULL) AND path IN ({...paths})"
                )
                .delete()
                .await?;
            }
        }

        Ok(impact)
    })
    .await?;

    if request.wants_json() {
        Ok(Json(json!({ "ok": true, "impact": impact })).into_response())
    } else {
        Ok(Redirect::to("/employes")
            .with("status", "Employé supprimé.")
            .into_response())
    }
}

pub async fn store_contract(
    Authenticated(user): Authenticated<User>,
    employee: Employee,
    input: ValidRequest<EmployeeContractForm>,
) -> laravel::Result<Response> {
    user.authorize(EmployeePolicy::manage_contracts, ()).await?;
    let (form, request) = input.into_parts();

    let start_date: Date = form
        .start_date
        .trim()
        .parse()
        .map_err(|_| laravel::abort(422))?;
    let end_date: Option<Date> = match clean_opt(form.end_date) {
        Some(d) => Some(d.parse().map_err(|_| laravel::abort(422))?),
        None => None,
    };
    if let Some(ed) = end_date
        && ed < start_date
    {
        invalid!(end_date => "La date de fin doit être postérieure à la date de début.");
    }

    let eid = employee.id;
    let ctype = contract_type_str(form.contract_type);
    let salary = form.salary_xaf;
    let file_path = clean_opt(form.file_path);
    let notes = clean_opt(form.notes);
    let uid = user.id;

    let id = db::query!(
        "INSERT INTO employee_contracts (
            employee_id, contract_type, start_date, end_date, salary_xaf, file_path, notes, created_by
         )
         VALUES (
            {eid}, {ctype}::public.employment_contract_type, {start_date}, {end_date},
            {salary}, {file_path}, {notes}, {uid}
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
            .with("status", "Contrat ajouté.")
            .into_response())
    }
}

pub async fn update_contract(
    Authenticated(user): Authenticated<User>,
    employee: Employee,
    contract: EmployeeContract,
    input: ValidRequest<EmployeeContractForm>,
) -> laravel::Result<Response> {
    user.authorize(EmployeePolicy::manage_contracts, ()).await?;
    if contract.employee_id != employee.id {
        return Err(laravel::abort(404));
    }
    let (form, request) = input.into_parts();

    let start_date: Date = form
        .start_date
        .trim()
        .parse()
        .map_err(|_| laravel::abort(422))?;
    let end_date: Option<Date> = match clean_opt(form.end_date) {
        Some(d) => Some(d.parse().map_err(|_| laravel::abort(422))?),
        None => None,
    };
    if let Some(ed) = end_date
        && ed < start_date
    {
        invalid!(end_date => "La date de fin doit être postérieure à la date de début.");
    }

    let cid = contract.id;
    let ctype = contract_type_str(form.contract_type);
    let salary = form.salary_xaf;
    let file_path = clean_opt(form.file_path).or(contract.file_path);
    let notes = clean_opt(form.notes);

    db::query!(
        "UPDATE employee_contracts
         SET contract_type = {ctype}::public.employment_contract_type,
             start_date = {start_date},
             end_date = {end_date},
             salary_xaf = {salary},
             file_path = {file_path},
             notes = {notes}
         WHERE id = {cid}"
    )
    .update()
    .await?;

    if request.wants_json() {
        Ok(Json(json!({ "ok": true })).into_response())
    } else {
        Ok(Redirect::back()
            .with("status", "Contrat mis à jour.")
            .into_response())
    }
}

pub async fn destroy_contract(
    Authenticated(user): Authenticated<User>,
    employee: Employee,
    contract: EmployeeContract,
    request: Request,
) -> laravel::Result<Response> {
    user.authorize(EmployeePolicy::manage_contracts, ()).await?;
    if contract.employee_id != employee.id {
        return Err(laravel::abort(404));
    }

    let cid = contract.id;
    let old_path = contract.file_path;
    db::transaction(async |tx| {
        db::query!(
            tx,
            "DELETE FROM employee_contracts WHERE id = {cid}"
        )
        .delete()
        .await?;
        if let Some(path) = old_path {
            db::query!(
                tx,
                "DELETE FROM clinic_private.contract_files WHERE (representation_id=clinic_scope.selected() OR clinic_scope.selected() IS NULL) AND path = {path}"
            )
            .delete()
            .await?;
        }
        Ok(())
    })
    .await?;

    if request.wants_json() {
        Ok(Json(json!({ "ok": true })).into_response())
    } else {
        Ok(Redirect::back()
            .with("status", "Contrat supprimé.")
            .into_response())
    }
}
