use laravel::db;
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use laravel::str::Uuid;
use laravel::time::civil::Date;
use serde_json::json;

use crate::models::{User, UserPolicy};

#[laravel::query]
pub struct AuditQuery {
    #[default]
    pub from: String,
    #[default]
    pub to: String,
    #[default]
    pub action: String,
    #[default]
    pub table_name: String,
    #[default]
    pub q: String,
}

pub async fn index(
    Authenticated(user): Authenticated<User>,
    Query(query): Query<AuditQuery>,
) -> laravel::Result<Page> {
    user.authorize(UserPolicy::view_audit, ()).await?;

    let today = laravel::now().in_tz("Africa/Libreville")?.date();
    let default_from = today.checked_sub(30.days()).unwrap_or(today);
    let from = query.from.trim().parse::<Date>().unwrap_or(default_from);
    let to = query.to.trim().parse::<Date>().unwrap_or(today);
    let action_filter = query.action.trim().to_owned();
    let table_filter = query.table_name.trim().to_owned();
    let q_filter = query.q.trim().to_lowercase();

    let logs: Vec<serde_json::Value> = db::query!(
        "SELECT id, actor_id, actor_email, action, table_name, record_id, summary, created_at::text AS created_at
         FROM public.audit_logs
         WHERE created_at::date BETWEEN {from} AND {to}
           AND ({action_filter} = '' OR {action_filter} = 'all' OR action = {action_filter})
           AND ({table_filter} = '' OR {table_filter} = 'all' OR table_name = {table_filter})
         ORDER BY created_at DESC
         LIMIT 500"
    )
    .select()
    .await?
    .into_iter()
    .map(|r| -> laravel::Result<serde_json::Value> {
        Ok(json!({
            "id": r.try_get::<Uuid>("id")?,
            "actor_id": r.try_get::<Option<Uuid>>("actor_id")?,
            "actor_email": r.try_get::<Option<String>>("actor_email")?,
            "action": r.try_get::<String>("action")?,
            "table_name": r.try_get::<String>("table_name")?,
            "record_id": r.try_get::<Option<Uuid>>("record_id")?,
            "summary": r.try_get::<serde_json::Value>("summary")?,
            "created_at": r.try_get::<String>("created_at")?,
        }))
    })
    .collect::<laravel::Result<Vec<_>>>()?
    .into_iter()
    .filter(|item| {
        if q_filter.is_empty() {
            return true;
        }
        item["actor_email"]
            .as_str()
            .is_some_and(|s| s.to_lowercase().contains(&q_filter))
            || item["action"]
                .as_str()
                .is_some_and(|s| s.to_lowercase().contains(&q_filter))
            || item["summary"]
                .to_string()
                .to_lowercase()
                .contains(&q_filter)
    })
    .collect();

    let actions: Vec<String> = db::query!(
        "SELECT DISTINCT action FROM public.audit_logs ORDER BY action ASC"
    )
    .select()
    .await?
    .into_iter()
    .map(|r| r.try_get::<String>("action"))
    .collect::<Result<Vec<_>, _>>()?;

    Ok(inertia::render(
        "Audit",
        props! {
            logs => logs,
            actions => actions,
            from => from.to_string(),
            to => to.to_string(),
            filters => json!({
                "action": if action_filter.is_empty() { "all".to_owned() } else { action_filter },
                "table_name": table_filter,
                "q": query.q,
            }),
        },
    ))
}
