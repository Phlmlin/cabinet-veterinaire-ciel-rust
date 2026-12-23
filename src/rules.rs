use laravel::time::civil::{Date, Time, Weekday};
use laravel::validation::{Field, RuleError, ValidationRule};

pub struct GabonPhone;
pub struct IsoDate;
pub struct NonSundayIsoDate;
pub struct HhmmTime;

pub fn is_valid_iso_date(raw: &str) -> bool {
    let s = raw.trim();
    s.len() == 10 && s.parse::<Date>().is_ok()
}

pub fn is_non_sunday_iso_date(raw: &str) -> bool {
    let s = raw.trim();
    if s.len() != 10 {
        return false;
    }
    s.parse::<Date>()
        .is_ok_and(|date| date.weekday() != Weekday::Sunday)
}

pub fn is_valid_hhmm_time(raw: &str) -> bool {
    let s = raw.trim();
    let bytes = s.as_bytes();
    bytes.len() == 5
        && bytes[0].is_ascii_digit()
        && bytes[1].is_ascii_digit()
        && bytes[2] == b':'
        && bytes[3].is_ascii_digit()
        && bytes[4].is_ascii_digit()
        && s.parse::<Time>().is_ok()
}

pub fn normalize_phone_digits(raw: &str) -> String {
    let digits: String = raw.chars().filter(char::is_ascii_digit).collect();
    if let Some(rest) = digits.strip_prefix("00241") {
        rest.to_owned()
    } else if let Some(rest) = digits.strip_prefix("241") {
        rest.to_owned()
    } else {
        digits
    }
}

pub fn is_valid_gabon_phone(raw: &str) -> bool {
    let trimmed = raw.trim();
    if !(8..=20).contains(&trimmed.chars().count()) {
        return false;
    }

    let cleaned: String = trimmed
        .chars()
        .filter(|c| !matches!(c, ' ' | '\t' | '\n' | '\r' | '(' | ')' | '.' | '-'))
        .collect();

    if cleaned.is_empty() {
        return false;
    }

    let digits = if let Some(rest) = cleaned.strip_prefix('+') {
        if rest.is_empty() || !rest.chars().all(|c| c.is_ascii_digit()) {
            return false;
        }
        if let Some(local) = rest.strip_prefix("241") {
            let local = local.strip_prefix('0').unwrap_or(local);
            return local.len() == 8 && local.chars().all(|c| c.is_ascii_digit());
        }
        return false;
    } else if cleaned.chars().all(|c| c.is_ascii_digit()) {
        cleaned.as_str()
    } else {
        return false;
    };

    if let Some(local) = digits.strip_prefix("00241") {
        let local = local.strip_prefix('0').unwrap_or(local);
        return local.len() == 8 && local.chars().all(|c| c.is_ascii_digit());
    }

    digits.starts_with('0') && matches!(digits.len(), 8 | 9)
}

impl ValidationRule for GabonPhone {
    async fn validate(&self, field: &Field<'_>) -> Result<(), RuleError> {
        match field.value.and_then(|value| value.as_str()) {
            Some(value) if is_valid_gabon_phone(value) => Ok(()),
            _ => Err(field.reject("Format gabonais attendu : +241 XX XX XX XX ou 0X XX XX XX.")),
        }
    }
}

impl ValidationRule for IsoDate {
    async fn validate(&self, field: &Field<'_>) -> Result<(), RuleError> {
        match field.value.and_then(|value| value.as_str()) {
            Some(value) if is_valid_iso_date(value) => Ok(()),
            _ => Err(field.reject("Date attendue au format AAAA-MM-JJ.")),
        }
    }
}

impl ValidationRule for NonSundayIsoDate {
    async fn validate(&self, field: &Field<'_>) -> Result<(), RuleError> {
        match field.value.and_then(|value| value.as_str()) {
            Some(value) if !is_valid_iso_date(value) => {
                Err(field.reject("Choisissez une date valide (AAAA-MM-JJ)."))
            }
            Some(value) if !is_non_sunday_iso_date(value) => {
                Err(field.reject("Le cabinet est fermé le dimanche."))
            }
            Some(_) => Ok(()),
            None => Err(field.reject("Choisissez une date.")),
        }
    }
}

impl ValidationRule for HhmmTime {
    async fn validate(&self, field: &Field<'_>) -> Result<(), RuleError> {
        match field.value.and_then(|value| value.as_str()) {
            Some(value) if is_valid_hhmm_time(value) => Ok(()),
            _ => Err(field.reject("Choisissez un créneau horaire valide (HH:MM).")),
        }
    }
}
