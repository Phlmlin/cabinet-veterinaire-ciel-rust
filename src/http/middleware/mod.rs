mod handle_inertia_requests;

use laravel::auth::MustVerifyEmail;
use laravel::http::{Next, middleware};
use laravel::prelude::*;

pub use handle_inertia_requests::HandleInertiaRequests;

use crate::models::User;
use crate::models::{current_location, staff_locations};
use laravel::db;
use laravel::http::Method;

#[middleware]
pub async fn branch_context(request: Request, next: Next) -> laravel::Result<Response> {
    let user: User = request.user().await?.ok_or_else(|| laravel::abort(401))?;
    if !user.is_staff().await? {
        // The shared invoice route also serves clients under the invoice ownership policy.
        return Ok(next.run(request).await);
    }
    let admin = user.is_admin().await?;
    let locations = staff_locations(&user, admin).await?;
    if locations.is_empty() {
        return Err(laravel::abort_with(
            403,
            "Aucun cabinet ne vous est affecté. Demandez à un administrateur de vous rattacher à un cabinet.",
        ));
    }
    let selected = current_location(&request, &locations, admin);
    if selected.is_none() && request.method() != Method::GET && request.method() != Method::HEAD {
        if request.wants_json() {
            laravel::validation::invalid!(representation_id => "Sélectionnez un cabinet pour cette opération.");
        }
        return Ok(Redirect::back()
            .with("status", "Sélectionnez un cabinet pour cette opération.")
            .into_response());
    }
    let scope = selected.map(|id| id.to_string()).unwrap_or_else(|| "all".into());
    let actor = user.id.to_string();
    let mut transaction = db::begin().await?;
    let response = transaction
        .scope(async move |tx| {
            let old = db::query!(
                tx,
                "SELECT current_setting('search_path') AS path,
            coalesce(current_setting('ciel.representation',true),'') AS branch,
            coalesce(current_setting('app.user_id',true),'') AS actor"
            )
            .select_one()
            .await?
            .or_abort(500)?;
            let path: String = old.try_get("path")?;
            let branch: String = old.try_get("branch")?;
            let prior_actor: String = old.try_get("actor")?;
            db::query!(
                tx,
                "SELECT set_config('ciel.representation',{scope},true),
            set_config('app.user_id',{actor},true), set_config('search_path','clinic_scope,public',true)"
            )
            .select_one()
            .await?;
            let scoped = db::query!(
                tx,
                "SELECT 'appointments'::regclass = 'clinic_scope.appointments'::regclass"
            )
            .scalar::<bool>()
            .await?;
            if scoped != Some(true) {
                return Err(laravel::abort(500));
            }
            let response = next.run(request).await;
            if response.status().is_success() || response.status().is_redirection() {
                db::query!(
                    tx,
                    "SELECT set_config('search_path',{path},true),
                set_config('ciel.representation',{branch},true), set_config('app.user_id',{prior_actor},true)"
                )
                .select_one()
                .await?;
            }
            Ok(response)
        })
        .await?;
    if response.status().is_success() || response.status().is_redirection() {
        transaction.commit().await?;
    } else {
        transaction.rollback().await?;
    }
    Ok(response)
}

#[middleware]
pub async fn example_middleware(request: Request, next: Next) -> Response {
    next.run(request).await
}

#[middleware]
pub async fn require_active_user(request: Request, next: Next) -> laravel::Result<Response> {
    let Some(user): Option<User> = request.user().await? else {
        return if request.wants_json() {
            Err(laravel::abort(401))
        } else {
            Ok(Redirect::to("/auth").into_response())
        };
    };

    if !user.has_verified_email() {
        return if request.wants_json() {
            Err(laravel::abort(403))
        } else {
            Ok(Redirect::to("/verifier-email").into_response())
        };
    }

    if !user.is_active().await? {
        if let Ok(session) = request.session() {
            let _ = session.invalidate();
        }
        return if request.wants_json() {
            Err(laravel::abort(403))
        } else {
            Ok(Redirect::to("/auth")
                .with("status", "Ce compte a été désactivé.")
                .into_response())
        };
    }

    Ok(next.run(request).await)
}

#[middleware]
pub async fn require_staff(request: Request, next: Next) -> laravel::Result<Response> {
    let Some(user): Option<User> = request.user().await? else {
        return Err(laravel::abort(401));
    };

    if !user.is_staff().await? {
        return Err(laravel::abort(403));
    }

    Ok(next.run(request).await)
}

#[middleware]
pub async fn require_admin(request: Request, next: Next) -> laravel::Result<Response> {
    let Some(user): Option<User> = request.user().await? else {
        return Err(laravel::abort(401));
    };

    if !user.is_admin().await? {
        return Err(laravel::abort(403));
    }

    Ok(next.run(request).await)
}
