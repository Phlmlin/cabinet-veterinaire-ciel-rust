use laravel::model::model;
use laravel::str::Uuid;
use laravel::time::Timestamp;
use serde_json::{Map, Value};

pub const PUBLIC_CLINIC_DEFAULTS: [(&str, &str); 10] = [
    ("clinic_name", "Cabinet Vétérinaire CIEL"),
    (
        "clinic_address",
        "Derrière la pédiatrie, Avant le Centre des Métiers Jean Violas",
    ),
    ("clinic_landmark", ""),
    ("clinic_city", "Owendo, Gabon"),
    ("clinic_phone", "+241 077172909"),
    ("clinic_phone2", "+241 062912886"),
    ("clinic_vet", "Dr. NONTSE LOÏS ALLELA"),
    (
        "clinic_tagline",
        "Avoir un animal de compagnie c'est votre droit, le faire suivre par un vétérinaire est votre devoir.",
    ),
    ("clinic_email", ""),
    ("clinic_logo_url", ""),
];

pub async fn public_clinic_info() -> laravel::Result<Value> {
    let mut map = Map::new();
    for (key, default_val) in PUBLIC_CLINIC_DEFAULTS {
        map.insert(key.to_owned(), Value::String(default_val.to_owned()));
    }

    for setting in Setting::all().await? {
        if map.contains_key(&setting.key)
            && let Some(val) = setting.value
            && !val.is_empty()
        {
            map.insert(setting.key, Value::String(val));
        }
    }

    Ok(Value::Object(map))
}

#[model]
pub struct Setting {
    #[key]
    pub key: String,
    pub value: Option<String>,
}

#[model]
pub struct Counter {
    #[key]
    pub scope: String,
    #[default]
    pub current_value: i64,
}

#[model(table = "audit_logs")]
pub struct AuditLog {
    pub id: Uuid,
    pub actor_id: Option<Uuid>,
    pub actor_email: Option<String>,
    pub action: String,
    pub table_name: String,
    pub record_id: Option<Uuid>,
    #[default]
    pub summary: Value,
    #[default]
    pub created_at: Timestamp,
}
