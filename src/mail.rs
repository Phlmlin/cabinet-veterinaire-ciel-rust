use laravel::cache;
use laravel::db;
use laravel::http::client;
use laravel::mail::{self, Address, Email, Mailable, Message, SentMessage, Transport};
use laravel::prelude::*;
use laravel::str::Uuid;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

use crate::config::services::Clinic;

pub struct MailjetTransport {
    pub api_key: String,
    pub secret_key: String,
}

fn mailjet_address(addr: &Address) -> Value {
    match addr.name().filter(|n| !n.is_empty()) {
        Some(name) => json!({ "Email": addr.email(), "Name": name }),
        None => json!({ "Email": addr.email() }),
    }
}

impl Transport for MailjetTransport {
    async fn send(&self, email: &Email) -> laravel::Result<SentMessage> {
        let mut msg = json!({
            "From": mailjet_address(email.from()),
            "To": email.to().iter().map(mailjet_address).collect::<Vec<_>>(),
            "Subject": email.subject(),
        });
        if !email.cc().is_empty() {
            msg["Cc"] = json!(email.cc().iter().map(mailjet_address).collect::<Vec<_>>());
        }
        if !email.bcc().is_empty() {
            msg["Bcc"] = json!(email.bcc().iter().map(mailjet_address).collect::<Vec<_>>());
        }
        if let Some(reply_to) = email.reply_to().first() {
            msg["ReplyTo"] = mailjet_address(reply_to);
        }
        if let Some(text) = email.text() {
            msg["TextPart"] = json!(text);
        }
        if let Some(html) = email.html() {
            msg["HTMLPart"] = json!(html);
        }

        let body: Value = client::post("https://api.mailjet.com/v3.1/send")
            .basic_auth(&self.api_key, &self.secret_key)
            .json(json!({ "Messages": [msg] }))
            .ensure_successful()
            .await?
            .json()?;

        let first = &body["Messages"][0];
        if first["Status"].as_str() == Some("error") {
            return Err(laravel::Error::msg(format!("Mailjet rejected message: {first}")));
        }

        let message_id = first["To"][0]["MessageUUID"]
            .as_str()
            .map(ToOwned::to_owned)
            .or_else(|| first["To"][0]["MessageID"].as_i64().map(|id| id.to_string()))
            .unwrap_or_else(|| email.id().to_owned());

        Ok(SentMessage::new(message_id))
    }
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct VerificationCodeMail {
    pub name: String,
    pub code: String,
}

impl Mailable for VerificationCodeMail {
    fn build(&self) -> laravel::Result<Message> {
        Ok(Message::new()
            .subject("Vérifiez votre adresse e-mail — Cabinet Vétérinaire CIEL")
            .text(format!(
                "Bonjour {},\n\nVotre code de vérification est : {}\n\nCe code expire dans 60 minutes.",
                self.name, self.code
            )))
    }
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct PasswordResetCodeMail {
    pub name: String,
    pub code: String,
}

impl Mailable for PasswordResetCodeMail {
    fn build(&self) -> laravel::Result<Message> {
        Ok(Message::new()
            .subject("Réinitialisation du mot de passe — Cabinet Vétérinaire CIEL")
            .text(format!(
                "Bonjour {},\n\nVotre code de réinitialisation est : {}\n\nCe code expire dans 60 minutes.",
                self.name, self.code
            )))
    }
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct AppointmentStatusMail {
    pub subject: String,
    pub headline: String,
    pub client_name: String,
    pub animal_name: String,
    pub date_label: String,
    pub time_label: String,
    pub branch_name: String,
    pub branch_address: String,
    pub branch_phone: String,
    pub note: Option<String>,
    pub portal_url: String,
}

impl Mailable for AppointmentStatusMail {
    fn build(&self) -> laravel::Result<Message> {
        let mut lines = vec![
            format!("Bonjour {},", self.client_name),
            String::new(),
            self.headline.clone(),
            String::new(),
            format!("Animal : {}", self.animal_name),
            format!("Date : {} à {}", self.date_label, self.time_label),
            format!("Cabinet : {} — {}", self.branch_name, self.branch_address),
            format!("Téléphone : {}", self.branch_phone),
        ];
        if let Some(note) = self.note.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
            lines.push(format!("Motif / note du cabinet : {note}"));
        }
        lines.push(String::new());
        lines.push(format!("Suivez vos rendez-vous : {}", self.portal_url));
        lines.push(String::new());
        lines.push("L'équipe du Cabinet Vétérinaire CIEL".to_owned());

        Ok(Message::new()
            .subject(&self.subject)
            .text(lines.join("\n")))
    }
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct StaffAppointmentAlertMail {
    pub subject: String,
    pub action_label: String,
    pub client_name: String,
    pub client_phone: String,
    pub animal_name: String,
    pub date_label: String,
    pub time_label: String,
    pub branch_name: String,
    pub is_emergency: bool,
    pub reason: Option<String>,
    pub agenda_url: String,
}

impl Mailable for StaffAppointmentAlertMail {
    fn build(&self) -> laravel::Result<Message> {
        let mut lines = vec![
            self.action_label.clone(),
            String::new(),
            format!("Cabinet : {}", self.branch_name),
            format!("Client : {} ({})", self.client_name, self.client_phone),
            format!("Animal : {}", self.animal_name),
            format!("Créneau : {} à {}", self.date_label, self.time_label),
        ];
        if self.is_emergency {
            lines.push("Priorité : URGENCE".to_owned());
        }
        if let Some(reason) = self.reason.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
            lines.push(format!("Motif : {reason}"));
        }
        lines.push(String::new());
        lines.push(format!("Ouvrir l'agenda : {}", self.agenda_url));

        Ok(Message::new()
            .subject(&self.subject)
            .text(lines.join("\n")))
    }
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct PrescriptionValidatedMail {
    pub client_name: String,
    pub animal_name: String,
    pub prescribed_on: String,
    pub portal_url: String,
}

impl Mailable for PrescriptionValidatedMail {
    fn build(&self) -> laravel::Result<Message> {
        Ok(Message::new()
            .subject(format!(
                "Ordonnance disponible pour {} — Cabinet Vétérinaire CIEL",
                self.animal_name
            ))
            .text(format!(
                "Bonjour {},\n\nUne ordonnance datée du {} pour {} vient d'être validée par votre vétérinaire.\n\nVous pouvez la consulter dans votre espace client : {}\n\nL'équipe du Cabinet Vétérinaire CIEL",
                self.client_name, self.prescribed_on, self.animal_name, self.portal_url
            )))
    }
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct PaymentReceivedMail {
    pub client_name: String,
    pub invoice_number: String,
    pub amount_label: String,
    pub remaining_label: String,
    pub invoice_url: String,
}

impl Mailable for PaymentReceivedMail {
    fn build(&self) -> laravel::Result<Message> {
        Ok(Message::new()
            .subject(format!(
                "Paiement reçu ({}) — Cabinet Vétérinaire CIEL",
                self.invoice_number
            ))
            .text(format!(
                "Bonjour {},\n\nNous confirmons la réception d'un versement de {} sur le document {}.\nSolde restant dû : {}.\n\nConsulter la facture : {}\n\nL'équipe du Cabinet Vétérinaire CIEL",
                self.client_name,
                self.amount_label,
                self.invoice_number,
                self.remaining_label,
                self.invoice_url
            )))
    }
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct VaccineReminderMail {
    pub client_name: String,
    pub animal_name: String,
    pub vaccine: String,
    pub due_date_label: String,
    pub days_left: i64,
    pub branch_name: String,
    pub branch_phone: String,
    pub booking_url: String,
}

impl Mailable for VaccineReminderMail {
    fn build(&self) -> laravel::Result<Message> {
        let timing = if self.days_left <= 1 {
            "est prévu demain"
        } else {
            "approche"
        };
        Ok(Message::new()
            .subject(format!(
                "Rappel vaccin {} pour {} — Cabinet Vétérinaire CIEL",
                self.vaccine, self.animal_name
            ))
            .text(format!(
                "Bonjour {},\n\nLe rappel du vaccin « {} » pour {} {} (échéance : {}).\n\nPrendre rendez-vous en ligne : {}\nOu contactez {} au {}.\n\nL'équipe du Cabinet Vétérinaire CIEL",
                self.client_name,
                self.vaccine,
                self.animal_name,
                timing,
                self.due_date_label,
                self.booking_url,
                self.branch_name,
                self.branch_phone
            )))
    }
}

pub fn app_url(path: &str) -> String {
    let config = laravel::config();
    let base = config.app.url.trim_end_matches('/');
    format!("{base}{path}")
}

pub fn format_fr_date(iso: &str) -> String {
    let mut parts = iso.split('-');
    if let (Some(y), Some(m), Some(d)) = (parts.next(), parts.next(), parts.next()) {
        format!("{d}/{m}/{y}")
    } else {
        iso.to_owned()
    }
}

pub fn format_xaf(amount: i64) -> String {
    let digits = amount.abs().to_string();
    let mut out = String::new();
    for (i, ch) in digits.chars().rev().enumerate() {
        if i > 0 && i % 3 == 0 {
            out.push(' ');
        }
        out.push(ch);
    }
    let formatted: String = out.chars().rev().collect();
    if amount < 0 {
        format!("-{formatted} FCFA")
    } else {
        format!("{formatted} FCFA")
    }
}

fn plausible_email(raw: Option<String>) -> Option<String> {
    let email = raw?.trim().to_lowercase();
    let (local, domain) = email.split_once('@')?;
    if local.is_empty() || domain.is_empty() || !domain.contains('.') {
        return None;
    }
    Some(email)
}

pub async fn clinic_alert_email() -> Option<String> {
    let config = laravel::config();
    let cfg = config.section::<Clinic>();
    if let Some(email) = plausible_email(cfg.admin_email.clone()) {
        return Some(email);
    }
    let row = db::query!("SELECT value FROM public.settings WHERE key = 'clinic_email' LIMIT 1")
        .scalar::<String>()
        .await
        .ok()
        .flatten();
    plausible_email(row)
}

pub async fn queue_staff_appointment_alert(
    appointment_id: Uuid,
    subject_prefix: &str,
    action_label: &str,
) {
    let Some(to) = clinic_alert_email().await else {
        return;
    };
    let row = db::query!(
        "SELECT ap.scheduled_date::text AS scheduled_date, ap.scheduled_time::text AS scheduled_time,
                ap.is_emergency, ap.reason,
                COALESCE(c.full_name, ap.contact_name, 'Client') AS client_name,
                COALESCE(c.phone, ap.contact_phone, '—') AS client_phone,
                COALESCE(an.name, ap.animal_name, 'Animal') AS animal_name,
                r.name AS branch_name
         FROM public.appointments ap
         JOIN public.representations r ON r.id = ap.representation_id
         LEFT JOIN public.clients c ON c.id = ap.client_id
         LEFT JOIN public.animals an ON an.id = ap.animal_id
         WHERE ap.id = {appointment_id}
         LIMIT 1"
    )
    .select_one()
    .await
    .ok()
    .flatten();

    let Some(r) = row else {
        return;
    };
    let Ok(date) = r.try_get::<String>("scheduled_date") else {
        return;
    };
    let Ok(time) = r.try_get::<String>("scheduled_time") else {
        return;
    };
    let client_name = r.try_get::<String>("client_name").unwrap_or_else(|_| "Client".to_owned());
    let client_phone = r.try_get::<String>("client_phone").unwrap_or_else(|_| "—".to_owned());
    let animal_name = r.try_get::<String>("animal_name").unwrap_or_else(|_| "Animal".to_owned());
    let branch_name = r.try_get::<String>("branch_name").unwrap_or_else(|_| "Cabinet CIEL".to_owned());
    let is_emergency = r.try_get::<bool>("is_emergency").unwrap_or(false);
    let reason = r.try_get::<Option<String>>("reason").ok().flatten();

    let mail = StaffAppointmentAlertMail {
        subject: format!("{subject_prefix} — {animal_name} ({branch_name})"),
        action_label: action_label.to_owned(),
        client_name,
        client_phone,
        animal_name,
        date_label: format_fr_date(&date),
        time_label: time.chars().take(5).collect(),
        branch_name,
        is_emergency,
        reason,
        agenda_url: app_url("/agenda"),
    };
    if let Err(err) = mail::to(to.as_str()).queue(mail).await {
        tracing::warn!(?err, "Could not queue staff appointment alert email");
    }
}

pub async fn queue_appointment_status_mail(
    appointment_id: Uuid,
    subject: &str,
    headline: &str,
    note: Option<String>,
) {
    let row = db::query!(
        "SELECT ap.scheduled_date::text AS scheduled_date, ap.scheduled_time::text AS scheduled_time,
                COALESCE(c.full_name, ap.contact_name, 'Client') AS client_name,
                COALESCE(NULLIF(btrim(c.email), ''), p.email) AS client_email,
                COALESCE(an.name, ap.animal_name, 'Votre animal') AS animal_name,
                r.name AS branch_name, r.address AS branch_address, r.phone AS branch_phone
         FROM public.appointments ap
         JOIN public.representations r ON r.id = ap.representation_id
         LEFT JOIN public.clients c ON c.id = ap.client_id
         LEFT JOIN public.profiles p ON p.id = c.profile_id
         LEFT JOIN public.animals an ON an.id = ap.animal_id
         WHERE ap.id = {appointment_id}
         LIMIT 1"
    )
    .select_one()
    .await
    .ok()
    .flatten();

    let Some(r) = row else {
        return;
    };
    let Some(to) = plausible_email(r.try_get::<Option<String>>("client_email").ok().flatten()) else {
        return;
    };
    let Ok(date) = r.try_get::<String>("scheduled_date") else {
        return;
    };
    let Ok(time) = r.try_get::<String>("scheduled_time") else {
        return;
    };

    let mail = AppointmentStatusMail {
        subject: subject.to_owned(),
        headline: headline.to_owned(),
        client_name: r.try_get::<String>("client_name").unwrap_or_else(|_| "Client".to_owned()),
        animal_name: r.try_get::<String>("animal_name").unwrap_or_else(|_| "Votre animal".to_owned()),
        date_label: format_fr_date(&date),
        time_label: time.chars().take(5).collect(),
        branch_name: r.try_get::<String>("branch_name").unwrap_or_else(|_| "Cabinet CIEL".to_owned()),
        branch_address: r.try_get::<String>("branch_address").unwrap_or_default(),
        branch_phone: r.try_get::<String>("branch_phone").unwrap_or_default(),
        note,
        portal_url: app_url("/portail?vue=rdv"),
    };
    if let Err(err) = mail::to(to.as_str()).queue(mail).await {
        tracing::warn!(?err, "Could not queue appointment status email");
    }
}

pub async fn queue_prescription_validated_mail(prescription_id: Uuid) {
    let row = db::query!(
        "SELECT pr.prescribed_on::text AS prescribed_on,
                an.name AS animal_name,
                c.full_name AS client_name,
                COALESCE(NULLIF(btrim(c.email), ''), p.email) AS client_email
         FROM public.prescriptions pr
         JOIN public.animals an ON an.id = pr.animal_id
         JOIN public.clients c ON c.id = an.client_id
         LEFT JOIN public.profiles p ON p.id = c.profile_id
         WHERE pr.id = {prescription_id}
         LIMIT 1"
    )
    .select_one()
    .await
    .ok()
    .flatten();

    let Some(r) = row else {
        return;
    };
    let Some(to) = plausible_email(r.try_get::<Option<String>>("client_email").ok().flatten()) else {
        return;
    };
    let prescribed_on = r.try_get::<String>("prescribed_on").unwrap_or_default();

    let mail = PrescriptionValidatedMail {
        client_name: r.try_get::<String>("client_name").unwrap_or_else(|_| "Client".to_owned()),
        animal_name: r.try_get::<String>("animal_name").unwrap_or_else(|_| "Votre animal".to_owned()),
        prescribed_on: format_fr_date(&prescribed_on),
        portal_url: app_url("/portail?vue=factures"),
    };
    if let Err(err) = mail::to(to.as_str()).queue(mail).await {
        tracing::warn!(?err, "Could not queue prescription validated email");
    }
}

pub async fn queue_payment_received_mail(invoice_id: Uuid, amount_xaf: i64) {
    let row = db::query!(
        "SELECT i.number, i.total_xaf,
                COALESCE((SELECT sum(pm.amount_xaf) FROM public.payments pm WHERE pm.invoice_id = i.id), 0)::bigint AS paid_xaf,
                c.full_name AS client_name,
                COALESCE(NULLIF(btrim(c.email), ''), p.email) AS client_email
         FROM public.invoices i
         JOIN public.clients c ON c.id = i.client_id
         LEFT JOIN public.profiles p ON p.id = c.profile_id
         WHERE i.id = {invoice_id}
         LIMIT 1"
    )
    .select_one()
    .await
    .ok()
    .flatten();

    let Some(r) = row else {
        return;
    };
    let Some(to) = plausible_email(r.try_get::<Option<String>>("client_email").ok().flatten()) else {
        return;
    };
    let total = r.try_get::<i64>("total_xaf").unwrap_or(0);
    let paid = r.try_get::<i64>("paid_xaf").unwrap_or(0);
    let remaining = (total - paid).max(0);
    let number = r
        .try_get::<Option<String>>("number")
        .ok()
        .flatten()
        .unwrap_or_else(|| "Facture".to_owned());

    let mail = PaymentReceivedMail {
        client_name: r.try_get::<String>("client_name").unwrap_or_else(|_| "Client".to_owned()),
        invoice_number: number,
        amount_label: format_xaf(amount_xaf),
        remaining_label: format_xaf(remaining),
        invoice_url: app_url(&format!("/factures/{invoice_id}")),
    };
    if let Err(err) = mail::to(to.as_str()).queue(mail).await {
        tracing::warn!(?err, "Could not queue payment received email");
    }
}

pub async fn send_due_vaccine_reminders() -> laravel::Result<usize> {
    let today = laravel::now().in_tz("Africa/Libreville")?.date();
    let in_1 = today.checked_add(1.days()).unwrap_or(today);
    let in_7 = today.checked_add(7.days()).unwrap_or(today);

    let rows = db::query!(
        "SELECT v.id, v.vaccine, v.next_due::text AS next_due,
                (v.next_due - {today})::bigint AS days_left,
                an.name AS animal_name,
                c.full_name AS client_name,
                COALESCE(NULLIF(btrim(c.email), ''), p.email) AS client_email,
                r.name AS branch_name, r.phone AS branch_phone
         FROM public.vaccinations v
         JOIN public.animals an ON an.id = v.animal_id
         JOIN public.clients c ON c.id = an.client_id
         JOIN public.representations r ON r.id = v.representation_id
         LEFT JOIN public.profiles p ON p.id = c.profile_id
         WHERE v.next_due IN ({in_1}, {in_7})"
    )
    .select()
    .await?;

    let mut queued = 0usize;
    for r in rows {
        let Some(to) = plausible_email(r.try_get::<Option<String>>("client_email")?) else {
            continue;
        };
        let vid: Uuid = r.try_get("id")?;
        let next_due: String = r.try_get("next_due")?;
        let days_left: i64 = r.try_get("days_left")?;
        let cache_key = format!("vaccine_reminder:{vid}:{next_due}:{days_left}");
        if cache::get::<bool>(&cache_key).await?.unwrap_or(false) {
            continue;
        }
        let mail = VaccineReminderMail {
            client_name: r.try_get("client_name")?,
            animal_name: r.try_get("animal_name")?,
            vaccine: r.try_get("vaccine")?,
            due_date_label: format_fr_date(&next_due),
            days_left,
            branch_name: r.try_get("branch_name")?,
            branch_phone: r.try_get("branch_phone")?,
            booking_url: app_url("/rendez-vous"),
        };
        mail::to(to.as_str()).queue(mail).await?;
        cache::put(&cache_key, true, 48.hours()).await?;
        queued += 1;
    }

    Ok(queued)
}
