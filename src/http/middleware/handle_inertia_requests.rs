use laravel::inertia::{self, Props, props};
use laravel::prelude::*;
use serde_json::json;

use crate::models::{AppRole, Representation, User, current_location, public_clinic_info, staff_locations};

pub struct HandleInertiaRequests;

impl inertia::Middleware for HandleInertiaRequests {
    async fn share(&self, request: &Request) -> laravel::Result<Props> {
        let user: Option<User> = request.user().await?;
        let auth = match user {
            Some(user) => {
                let profile = user.clinic_profile().await?;
                let roles = user.clinic_roles().await?;
                let is_active = profile.as_ref().is_some_and(|p| p.is_active);
                let is_admin = is_active && roles.contains(&AppRole::Admin);
                let is_secretary = is_active && roles.contains(&AppRole::Secretaire);
                let locations = if is_admin || is_secretary {
                    staff_locations(&user, is_admin).await?
                } else {
                    Vec::new()
                };
                let current = current_location(request, &locations, is_admin);
                json!({
                    "locations": locations, "location": current,
                    "user": user,
                    "profile": profile,
                    "roles": roles,
                    "isAdmin": is_admin,
                    "isSecretary": is_secretary,
                    "isStaff": is_admin || is_secretary,
                    "isActive": is_active,
                })
            }
            None => json!({
                "user": null,
                "profile": null,
                "roles": [],
                "isAdmin": false,
                "isSecretary": false,
                "isStaff": false,
                "isActive": false,
            }),
        };

        let clinic = public_clinic_info().await?;
        let locations = Representation::query()
            .filter(Representation::booking_open.eq(true))
            .order_by(Representation::name)
            .get()
            .await?;

        Ok(props! {
            name => laravel::config().app.name.clone(),
            status => request.session().ok().and_then(|session| session.get::<String>("status")),
            auth => auth,
            clinic => clinic,
            bookingLocations => locations,
        })
    }

    fn configure(&self, config: inertia::Config) -> inertia::Config {
        config.encrypt_history(true)
    }

    fn error_page(&self) -> Option<&str> {
        Some("Error")
    }
}
