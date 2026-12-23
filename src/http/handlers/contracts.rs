use laravel::db;
use laravel::http::header;
use laravel::prelude::*;

use crate::models::{EmployeePolicy, User};

const MAX_CONTRACT_BYTES: usize = 10 * 1024 * 1024;

#[laravel::query]
pub struct ContractPathQuery {
    #[default]
    pub path: String,
}

fn is_valid_contract_path(path: &str) -> bool {
    let Some(rest) = path.strip_prefix("employees/") else {
        return false;
    };
    let Some((emp_id, file_part)) = rest.split_once('/') else {
        return false;
    };
    if !is_hex_uuid(emp_id) || file_part.len() < 38 || file_part.len() > 117 {
        return false;
    }
    let (file_uuid, tail) = file_part.split_at(36);
    if !is_hex_uuid(file_uuid) {
        return false;
    }
    let Some(filename) = tail.strip_prefix('-') else {
        return false;
    };
    (1..=80).contains(&filename.len())
        && filename
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '_' | '.' | '-'))
}

fn is_hex_uuid(value: &str) -> bool {
    if value.len() != 36 {
        return false;
    }
    value.char_indices().all(|(idx, ch)| match idx {
        8 | 13 | 18 | 23 => ch == '-',
        _ => ch.is_ascii_hexdigit(),
    })
}

pub async fn show(
    Authenticated(user): Authenticated<User>,
    Query(query): Query<ContractPathQuery>,
) -> laravel::Result<Response> {
    user.authorize(EmployeePolicy::manage_contracts, ()).await?;

    if !is_valid_contract_path(&query.path) {
        return Err(laravel::abort(400));
    }

    let path = query.path;
    let Some(row) = db::query!(
        "SELECT mime, content FROM clinic_private.contract_files WHERE (representation_id=clinic_scope.selected() OR clinic_scope.selected() IS NULL) AND path = {path}"
    )
    .select_one()
    .await?
    else {
        return Err(laravel::abort(404));
    };

    let mime: String = row.try_get("mime")?;
    let content: Vec<u8> = row.try_get("content")?;

    Ok((
        StatusCode::OK,
        [
            (header::CONTENT_TYPE, mime),
            (header::CACHE_CONTROL, "private, no-store".to_owned()),
            (header::X_CONTENT_TYPE_OPTIONS, "nosniff".to_owned()),
            (header::CONTENT_DISPOSITION, "attachment".to_owned()),
        ],
        content,
    )
        .into_response())
}

pub async fn store(
    Authenticated(user): Authenticated<User>,
    Query(query): Query<ContractPathQuery>,
    request: Request,
) -> laravel::Result<Response> {
    user.authorize(EmployeePolicy::manage_contracts, ()).await?;

    if !is_valid_contract_path(&query.path) {
        return Err(laravel::abort(400));
    }

    let content_type = request
        .header("content-type")
        .unwrap_or("")
        .split(';')
        .next()
        .unwrap_or("")
        .trim()
        .to_owned();

    if !matches!(
        content_type.as_str(),
        "application/pdf" | "image/jpeg" | "image/png"
    ) {
        return Err(laravel::abort(415));
    }

    let bytes = request.content().or_abort(400)?;
    if bytes.is_empty() || bytes.len() > MAX_CONTRACT_BYTES {
        return Err(laravel::abort(413));
    }

    let path = query.path;
    let content = bytes.to_vec();
    db::query!(
        "INSERT INTO clinic_private.contract_files (path, mime, content)
         VALUES ({path}, {content_type}, {content})
         ON CONFLICT (representation_id,path) DO UPDATE SET mime = EXCLUDED.mime, content = EXCLUDED.content"
    )
    .statement()
    .await?;

    Ok(StatusCode::NO_CONTENT.into_response())
}

pub async fn destroy(
    Authenticated(user): Authenticated<User>,
    request: Request,
) -> laravel::Result<Response> {
    user.authorize(EmployeePolicy::manage_contracts, ()).await?;

    let Ok(paths) = request.json::<Vec<String>>() else {
        return Err(laravel::abort(400));
    };
    if paths.len() > 1000 || !paths.iter().all(|p| is_valid_contract_path(p)) {
        return Err(laravel::abort(400));
    }

    if !paths.is_empty() {
        db::query!("DELETE FROM clinic_private.contract_files WHERE (representation_id=clinic_scope.selected() OR clinic_scope.selected() IS NULL) AND path IN ({...paths})")
            .delete()
            .await?;
    }

    Ok(StatusCode::NO_CONTENT.into_response())
}
