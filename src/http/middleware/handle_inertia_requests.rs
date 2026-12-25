use laravel::db;
use laravel::inertia::{self, Props, props};
use laravel::prelude::*;
use serde_json::json;

use crate::models::{AppRole, Representation, User, current_location, public_clinic_info, staff_locations};

pub struct HandleInertiaRequests;

impl inertia::Middleware for HandleInertiaRequests {
    async fn share(&self, request: &Request) -> laravel::Result<Props> {
        let user: Option<User> = request.user().await?;
        let mut unseen = json!({
            "agenda": 0,
            "contrats": 0,
            "clients": 0,
            "vaccins": 0,
        });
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
                if is_admin || is_secretary {
                    let branch_id = current;
                    let today = laravel::now().in_tz("Africa/Libreville")?.date();
                    let in_7 = today.checked_add(7.days()).unwrap_or(today);
                    if let Ok(Some(row)) = db::query!(
                        "SELECT
                            (SELECT count(*) FROM public.appointments
                              WHERE status = 'a_confirmer'
                                AND ({branch_id}::uuid IS NULL OR representation_id = {branch_id}::uuid))::bigint AS agenda,
                            (SELECT count(*) FROM public.contract_requests
                              WHERE status IN ('nouvelle', 'en_cours')
                                AND ({branch_id}::uuid IS NULL OR representation_id = {branch_id}::uuid))::bigint AS contrats,
                            (SELECT count(*) FROM public.vaccinations
                              WHERE next_due IS NOT NULL AND next_due <= {in_7}
                                AND ({branch_id}::uuid IS NULL OR representation_id = {branch_id}::uuid))::bigint AS vaccins"
                    )
                    .select_one()
                    .await
                    {
                        unseen = json!({
                            "agenda": row.try_get::<i64>("agenda").unwrap_or(0),
                            "contrats": row.try_get::<i64>("contrats").unwrap_or(0),
                            "clients": 0,
                            "vaccins": row.try_get::<i64>("vaccins").unwrap_or(0),
                        });
                    }
                }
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
        let clinic_locations = Representation::query().order_by(Representation::name).get().await?;
        let booking_locations: Vec<_> = clinic_locations.iter().filter(|l| l.booking_open).cloned().collect();

        Ok(props! {
            name => laravel::config().app.name.clone(),
            status => request.session().ok().and_then(|session| session.get::<String>("status")),
            auth => auth,
            clinic => clinic,
            clinicLocations => clinic_locations,
            bookingLocations => booking_locations,
            unseen => unseen,
        })
    }

    fn configure(&self, config: inertia::Config) -> inertia::Config {
        config.encrypt_history(true)
    }

    fn error_page(&self) -> Option<&str> {
        Some("Error")
    }
}
