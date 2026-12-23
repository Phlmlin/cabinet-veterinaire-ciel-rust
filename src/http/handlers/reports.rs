use std::collections::{BTreeSet, HashMap};

use laravel::db;
use laravel::http::header;
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use laravel::str::Uuid;
use laravel::time::civil::Date;
use serde::{Deserialize, Serialize};
use serde_json::json;

use crate::models::{User, UserPolicy};

#[laravel::query]
pub struct ReportsQuery {
    #[default]
    pub from: String,
    #[default]
    pub to: String,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct ClientReportEvent {
    pub date: String,
    pub kind: String,
    pub label: String,
    pub amount: Option<i64>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct ClientReportLine {
    pub key: String,
    pub id: Option<Uuid>,
    pub name: String,
    pub phone: String,
    pub quartier: String,
    pub contract: String,
    pub animals: Vec<String>,
    pub events: Vec<ClientReportEvent>,
    pub billed: i64,
    pub paid: i64,
    pub due: i64,
}

struct DraftClientLine {
    key: String,
    id: Option<Uuid>,
    name: String,
    phone: String,
    quartier: String,
    contract: String,
    animals: BTreeSet<String>,
    events: Vec<ClientReportEvent>,
    billed: i64,
    paid: i64,
}

fn ensure_client_line<'a>(
    map: &'a mut HashMap<String, DraftClientLine>,
    id: Option<Uuid>,
    name: Option<&str>,
    phone: Option<&str>,
    quartier: Option<&str>,
    contract: Option<&str>,
) -> &'a mut DraftClientLine {
    let clean_name = name
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("—")
        .to_owned();
    let clean_phone = phone.unwrap_or("").trim().to_owned();
    let key = match id {
        Some(cid) => cid.to_string(),
        None => format!("label:{}|{}", clean_name.to_lowercase(), clean_phone),
    };
    let entry = map.entry(key.clone()).or_insert_with(|| DraftClientLine {
        key,
        id,
        name: clean_name,
        phone: clean_phone.clone(),
        quartier: quartier.unwrap_or("").trim().to_owned(),
        contract: contract.unwrap_or("aucun").to_owned(),
        animals: BTreeSet::new(),
        events: Vec::new(),
        billed: 0,
        paid: 0,
    });
    if entry.phone.is_empty() && !clean_phone.is_empty() {
        entry.phone = clean_phone;
    }
    if entry.quartier.is_empty()
        && let Some(q) = quartier.map(str::trim).filter(|s| !s.is_empty())
    {
        entry.quartier = q.to_owned();
    }
    if entry.contract == "aucun"
        && let Some(c) = contract
        && c != "aucun"
    {
        entry.contract = c.to_owned();
    }
    entry
}

struct ComputedReports {
    from: Date,
    to: Date,
    clients: Vec<ClientReportLine>,
    total_billed: i64,
    total_paid: i64,
    total_due: i64,
    cash_in: i64,
    cash_out: i64,
    appointments_count: usize,
    consultations_count: usize,
    vaccinations_count: usize,
}

async fn compute_reports(from_raw: &str, to_raw: &str) -> laravel::Result<ComputedReports> {
    let today = laravel::now().in_tz("Africa/Libreville")?.date();
    let month_start = Date::new(today.year(), today.month(), 1)?;
    let from = from_raw.trim().parse::<Date>().unwrap_or(month_start);
    let to = to_raw.trim().parse::<Date>().unwrap_or(today);

    let mut map: HashMap<String, DraftClientLine> = HashMap::new();

    // Rendez-vous sur la période.
    let appts = db::query!(
        "SELECT ap.scheduled_date::text AS d, ap.reason, ap.contact_name, ap.contact_phone,
                ap.quartier, ap.animal_name, ap.client_id,
                c.full_name, c.phone, c.quartier AS c_quartier, c.contract_type::text AS contract_type,
                a.name AS linked_animal
         FROM appointments ap
         LEFT JOIN clients c ON c.id = ap.client_id
         LEFT JOIN animals a ON a.id = ap.animal_id
         WHERE ap.scheduled_date BETWEEN {from} AND {to}"
    )
    .select()
    .await?;
    let appointments_count = appts.len();
    for r in appts {
        let cid: Option<Uuid> = r.try_get("client_id")?;
        let cname: Option<String> = r.try_get("full_name")?;
        let contact_name: Option<String> = r.try_get("contact_name")?;
        let cphone: Option<String> = r.try_get("phone")?;
        let contact_phone: Option<String> = r.try_get("contact_phone")?;
        let cquartier: Option<String> = r.try_get("c_quartier")?;
        let aquartier: Option<String> = r.try_get("quartier")?;
        let contract: Option<String> = r.try_get("contract_type")?;
        let line = ensure_client_line(
            &mut map,
            cid,
            cname.as_deref().or(contact_name.as_deref()),
            cphone.as_deref().or(contact_phone.as_deref()),
            cquartier.as_deref().or(aquartier.as_deref()),
            contract.as_deref(),
        );
        if let Some(an) = r
            .try_get::<Option<String>>("linked_animal")?
            .or(r.try_get::<Option<String>>("animal_name")?)
            && !an.trim().is_empty()
        {
            line.animals.insert(an);
        }
        line.events.push(ClientReportEvent {
            date: r.try_get("d")?,
            kind: "rdv".to_owned(),
            label: r
                .try_get::<Option<String>>("reason")?
                .unwrap_or_else(|| "Rendez-vous".to_owned()),
            amount: None,
        });
    }

    // Consultations sur la période.
    let consults = db::query!(
        "SELECT co.consult_date::date::text AS d, co.diagnosis,
                COALESCE(co.client_id, a.client_id) AS cid,
                a.name AS animal_name,
                c.full_name, c.phone, c.quartier, c.contract_type::text AS contract_type
         FROM consultations co
         JOIN animals a ON a.id = co.animal_id
         LEFT JOIN clients c ON c.id = COALESCE(co.client_id, a.client_id)
         WHERE co.consult_date::date BETWEEN {from} AND {to}"
    )
    .select()
    .await?;
    let consultations_count = consults.len();
    for r in consults {
        let cid: Option<Uuid> = r.try_get("cid")?;
        let cname: Option<String> = r.try_get("full_name")?;
        let cphone: Option<String> = r.try_get("phone")?;
        let cquartier: Option<String> = r.try_get("quartier")?;
        let contract: Option<String> = r.try_get("contract_type")?;
        let line = ensure_client_line(
            &mut map,
            cid,
            cname.as_deref(),
            cphone.as_deref(),
            cquartier.as_deref(),
            contract.as_deref(),
        );
        let animal_name: String = r.try_get("animal_name")?;
        line.animals.insert(animal_name.clone());
        let diag = r
            .try_get::<Option<String>>("diagnosis")?
            .unwrap_or_else(|| "Consultation".to_owned());
        line.events.push(ClientReportEvent {
            date: r.try_get("d")?,
            kind: "consultation".to_owned(),
            label: format!("{animal_name} — {diag}"),
            amount: None,
        });
    }

    // Vaccinations sur la période.
    let vacs = db::query!(
        "SELECT v.given_on::text AS d, v.vaccine,
                a.client_id AS cid, a.name AS animal_name,
                c.full_name, c.phone, c.quartier, c.contract_type::text AS contract_type
         FROM vaccinations v
         JOIN animals a ON a.id = v.animal_id
         LEFT JOIN clients c ON c.id = a.client_id
         WHERE v.given_on BETWEEN {from} AND {to}"
    )
    .select()
    .await?;
    let vaccinations_count = vacs.len();
    for r in vacs {
        let cid: Option<Uuid> = r.try_get("cid")?;
        let cname: Option<String> = r.try_get("full_name")?;
        let cphone: Option<String> = r.try_get("phone")?;
        let cquartier: Option<String> = r.try_get("quartier")?;
        let contract: Option<String> = r.try_get("contract_type")?;
        let line = ensure_client_line(
            &mut map,
            cid,
            cname.as_deref(),
            cphone.as_deref(),
            cquartier.as_deref(),
            contract.as_deref(),
        );
        let animal_name: String = r.try_get("animal_name")?;
        let vaccine: String = r.try_get("vaccine")?;
        line.animals.insert(animal_name.clone());
        line.events.push(ClientReportEvent {
            date: r.try_get("d")?,
            kind: "vaccin".to_owned(),
            label: format!("{animal_name} — {vaccine}"),
            amount: None,
        });
    }

    // Factures émises (hors proforma et hors annulées) sur la période.
    let invoices = db::query!(
        "SELECT i.id, i.number, i.issue_date::text AS d, i.total_xaf, i.contract_type::text AS i_contract,
                i.client_id, i.client_label, i.client_phone,
                c.full_name, c.phone, c.quartier, c.contract_type::text AS c_contract
         FROM invoices i
         LEFT JOIN clients c ON c.id = i.client_id
         WHERE i.kind = 'facture' AND i.status <> 'annulee' AND i.issue_date BETWEEN {from} AND {to}"
    )
    .select()
    .await?;
    for r in invoices {
        let cid: Option<Uuid> = r.try_get("client_id")?;
        let cname: Option<String> = r.try_get("full_name")?;
        let clabel: Option<String> = r.try_get("client_label")?;
        let cphone: Option<String> = r.try_get("phone")?;
        let lphone: Option<String> = r.try_get("client_phone")?;
        let cquartier: Option<String> = r.try_get("quartier")?;
        let contract: Option<String> = r.try_get("c_contract")?;
        let icontract: String = r.try_get("i_contract")?;
        let total: i64 = r.try_get("total_xaf")?;
        let line = ensure_client_line(
            &mut map,
            cid,
            cname.as_deref().or(clabel.as_deref()),
            cphone.as_deref().or(lphone.as_deref()),
            cquartier.as_deref(),
            contract.as_deref().or(Some(icontract.as_str())),
        );
        line.billed += total;
        line.events.push(ClientReportEvent {
            date: r.try_get("d")?,
            kind: "facture".to_owned(),
            label: r
                .try_get::<Option<String>>("number")?
                .unwrap_or_else(|| "Facture".to_owned()),
            amount: Some(total),
        });
    }

    // Paiements reçus sur la période (factures non annulées).
    let payments = db::query!(
        "SELECT p.paid_on::text AS d, p.amount_xaf, i.number, i.client_id,
                i.client_label, i.client_phone,
                c.full_name, c.phone, c.quartier, c.contract_type::text AS c_contract
         FROM payments p
         JOIN invoices i ON i.id = p.invoice_id
         LEFT JOIN clients c ON c.id = i.client_id
         WHERE i.status <> 'annulee' AND p.paid_on BETWEEN {from} AND {to}"
    )
    .select()
    .await?;
    for r in payments {
        let cid: Option<Uuid> = r.try_get("client_id")?;
        let cname: Option<String> = r.try_get("full_name")?;
        let clabel: Option<String> = r.try_get("client_label")?;
        let cphone: Option<String> = r.try_get("phone")?;
        let lphone: Option<String> = r.try_get("client_phone")?;
        let cquartier: Option<String> = r.try_get("quartier")?;
        let contract: Option<String> = r.try_get("c_contract")?;
        let amount: i64 = r.try_get("amount_xaf")?;
        let line = ensure_client_line(
            &mut map,
            cid,
            cname.as_deref().or(clabel.as_deref()),
            cphone.as_deref().or(lphone.as_deref()),
            cquartier.as_deref(),
            contract.as_deref(),
        );
        line.paid += amount;
        line.events.push(ClientReportEvent {
            date: r.try_get("d")?,
            kind: "paiement".to_owned(),
            label: r
                .try_get::<Option<String>>("number")?
                .map(|n| format!("Paiement {n}"))
                .unwrap_or_else(|| "Paiement".to_owned()),
            amount: Some(amount),
        });
    }

    let cash_row = db::query!(
        "SELECT COALESCE(sum(amount_in_xaf), 0)::bigint AS in_xaf,
                COALESCE(sum(amount_out_xaf), 0)::bigint AS out_xaf
         FROM cash_entries
         WHERE entry_date BETWEEN {from} AND {to}"
    )
    .select_one()
    .await?;
    let cash_in = cash_row
        .as_ref()
        .map(|r| r.try_get::<i64>("in_xaf"))
        .transpose()?
        .unwrap_or(0);
    let cash_out = cash_row
        .as_ref()
        .map(|r| r.try_get::<i64>("out_xaf"))
        .transpose()?
        .unwrap_or(0);

    let mut clients: Vec<ClientReportLine> = map
        .into_values()
        .map(|mut d| {
            d.events.sort_by(|a, b| a.date.cmp(&b.date));
            let due = (d.billed - d.paid).max(0);
            ClientReportLine {
                key: d.key,
                id: d.id,
                name: d.name,
                phone: d.phone,
                quartier: d.quartier,
                contract: d.contract,
                animals: d.animals.into_iter().collect(),
                events: d.events,
                billed: d.billed,
                paid: d.paid,
                due,
            }
        })
        .collect();

    clients.sort_by(|a, b| {
        b.due
            .cmp(&a.due)
            .then_with(|| b.billed.cmp(&a.billed))
            .then_with(|| a.name.cmp(&b.name))
    });

    let total_billed = clients.iter().map(|c| c.billed).sum();
    let total_paid = clients.iter().map(|c| c.paid).sum();
    let total_due = clients.iter().map(|c| c.due).sum();

    Ok(ComputedReports {
        from,
        to,
        clients,
        total_billed,
        total_paid,
        total_due,
        cash_in,
        cash_out,
        appointments_count,
        consultations_count,
        vaccinations_count,
    })
}

fn csv_escape(value: &str) -> String {
    let needs_quotes = value.contains(';') || value.contains('"') || value.contains('\n') || value.contains('\r');
    if !needs_quotes {
        return value.to_owned();
    }
    let escaped = value.replace('"', "\"\"");
    format!("\"{escaped}\"")
}

pub async fn index(
    Authenticated(user): Authenticated<User>,
    Query(query): Query<ReportsQuery>,
) -> laravel::Result<Page> {
    user.authorize(UserPolicy::access_backoffice, ()).await?;

    let report = compute_reports(&query.from, &query.to).await?;

    Ok(inertia::render(
        "Reports",
        props! {
            from => report.from.to_string(),
            to => report.to.to_string(),
            clients => report.clients,
            summary => json!({
                "totalBilled": report.total_billed,
                "totalPaid": report.total_paid,
                "totalDue": report.total_due,
                "cashIn": report.cash_in,
                "cashOut": report.cash_out,
                "appointmentsCount": report.appointments_count,
                "consultationsCount": report.consultations_count,
                "vaccinationsCount": report.vaccinations_count,
            }),
        },
    ))
}

pub async fn export_csv(
    Authenticated(user): Authenticated<User>,
    Query(query): Query<ReportsQuery>,
) -> laravel::Result<Response> {
    user.authorize(UserPolicy::access_backoffice, ()).await?;

    let report = compute_reports(&query.from, &query.to).await?;

    let mut out = String::from("\u{FEFF}Client;Téléphone;Quartier;Contrat;Animaux;Facturé (XAF);Payé (XAF);Reste dû (XAF)\r\n");
    for row in report.clients {
        let animals_joined = row.animals.join(", ");
        let fields = [
            csv_escape(&row.name),
            csv_escape(&row.phone),
            csv_escape(&row.quartier),
            csv_escape(&row.contract),
            csv_escape(&animals_joined),
            row.billed.to_string(),
            row.paid.to_string(),
            row.due.to_string(),
        ];
        out.push_str(&fields.join(";"));
        out.push_str("\r\n");
    }

    let filename = format!("attachment; filename=\"rapport-ciel-{}.csv\"", report.to);

    Ok((
        StatusCode::OK,
        [
            (header::CONTENT_TYPE, "text/csv; charset=utf-8".to_owned()),
            (header::CONTENT_DISPOSITION, filename),
            (header::CACHE_CONTROL, "private, no-store".to_owned()),
        ],
        out.into_bytes(),
    )
        .into_response())
}
