use laravel::auth::{Authenticate, RedirectIfAuthenticated};
use laravel::http::middleware::Throttle;
use laravel::prelude::*;

use crate::http::handlers::representations;
use crate::http::handlers::{
    account, agenda, animals, audit, auth, availability, cash, clients, contracts, employees, follow_up_contracts,
    invoices, portal, public, purchases, reports, settings, stock, team, vaccines,
};
use crate::http::middleware::{branch_context, require_active_user, require_admin, require_staff};

pub fn routes(route: &mut Router) {
    route.get("/", public::home);
    route.get("/services", public::services);
    route.get("/a-propos", public::about);
    route.get("/contact", public::contact);
    route.get("/mentions-legales", public::legal);
    route.get("/rendez-vous", public::booking_show);
    route.post("/rendez-vous", public::booking_store);
    route.get("/contrats-suivi", public::contracts_show);
    route.post("/contrats-suivi", public::contracts_store);
    route.get("/api/slots", public::available_slots);
    route.get("/api/availability", public::availability_range);

    route.middleware(RedirectIfAuthenticated).group(|route| {
        route.get("/auth", auth::show_login);
        route.post("/auth/sign-in", auth::login);
        route.post("/auth/sign-up", auth::register);
        route
            .post("/auth/forgot-password", auth::forgot_password)
            .middleware(Throttle::per_minute(5).bucket("forgot-password"));
        route.get("/reinitialiser-mot-de-passe", auth::show_reset_password);
        route
            .post("/reinitialiser-mot-de-passe", auth::reset_password)
            .middleware(Throttle::per_minute(10).bucket("reset-password"));
        route.get("/auth/{provider}/redirect", auth::google_redirect);
        route.get("/auth/{provider}/callback", auth::google_callback);
    });

    route.get("/verifier-email", auth::show_verify_email);
    route
        .get("/verifier-email/{id}/{hash}", auth::verify_email_link)
        .middleware(Authenticate);
    route
        .post("/verifier-email", auth::verify_email)
        .middleware(Throttle::per_minute(10).bucket("verify-email"));
    route
        .post("/verifier-email/resend", auth::resend_verification)
        .middleware(Throttle::per_minute(5).bucket("verify-resend"));

    route.post("/auth/logout", auth::logout);
    route.delete("/auth/session", auth::destroy_session);

    route
        .middleware(Authenticate)
        .middleware(require_active_user)
        .group(|route| {
            route.post("/auth/claim-link", auth::claim_link);

            route.get("/portail", portal::portal);
            route.post("/portail/appointments", portal::book_appointment);
            route.patch("/portail/appointments/{appointment}", portal::reschedule_appointment);
            route.post("/portail/appointments/{appointment}/cancel", portal::cancel_appointment);
            route.patch("/portail/profile", portal::update_profile);
            route.post("/portail/animals", portal::store_animal);
            route.get("/compte", account::show);
            route.patch("/compte", account::update);
            route.put("/compte/password", account::update_password);
            route
                .get("/factures/{invoice}", invoices::show)
                .middleware(branch_context);
            route.post("/representation-active", representations::select);

            route
                .middleware(require_staff)
                .middleware(branch_context)
                .group(|route| {
                    route.get("/tableau-de-bord", portal::dashboard);
                    route.get("/agenda", agenda::index);
                    route.post("/agenda", agenda::store);
                    route.patch("/agenda/{appointment}", agenda::update);
                    route.post("/agenda/{appointment}/relink", agenda::relink_client);
                    route.get("/clients", clients::index);
                    route.post("/clients", clients::store);
                    route.get("/clients/{client}", clients::show);
                    route.patch("/clients/{client}", clients::update);
                    route.patch("/clients/{client}/profile", clients::update_profile);
                    route.get("/clients/{client}/impact", clients::impact);
                    route.delete("/clients/{client}", clients::destroy);
                    route.get("/animaux", animals::index);
                    route.post("/animaux", animals::store);
                    route.get("/animaux/{animal}", animals::show);
                    route.patch("/animaux/{animal}", animals::update);
                    route.get("/animaux/{animal}/impact", animals::impact);
                    route.delete("/animaux/{animal}", animals::destroy);
                    route.post("/animaux/{animal}/consultations", animals::store_consultation);
                    route.patch("/consultations/{consultation}", animals::update_consultation);
                    route.post("/animaux/{animal}/prescriptions", animals::store_prescription);
                    route.patch("/prescriptions/{prescription}/validate", animals::validate_prescription);
                    route.get("/vaccins", vaccines::index);
                    route.post("/vaccins", vaccines::store);
                    route.get("/factures", invoices::index);
                    route.post("/factures", invoices::store);
                    route.post("/factures/{invoice}/payments", invoices::store_payment);
                    route.post("/factures/{invoice}/convert", invoices::convert);
                    route.post("/factures/{invoice}/cancel", invoices::cancel);
                    route.get("/caisse", cash::index);
                    route.post("/caisse", cash::store);
                    route.post("/caisse/adjust", cash::adjust);
                    route.delete("/caisse/{cash_entry}", cash::destroy);
                    route.post("/caisse/reset", cash::reset);
                    route.get("/stock", stock::index);
                    route.post("/stock/products", stock::store_product);
                    route.patch("/stock/products/{product}", stock::update_product);
                    route.delete("/stock/products/{product}", stock::destroy_product);
                    route.post("/stock/movements", stock::store_movement);
                    route.get("/achats", purchases::index);
                    route.post("/achats/suppliers", purchases::store_supplier);
                    route.patch("/achats/suppliers/{supplier}", purchases::update_supplier);
                    route.post("/achats/orders", purchases::store_order);
                    route.patch("/achats/orders/{purchase_order}/status", purchases::update_order_status);
                    route.post("/achats/orders/{purchase_order}/receive", purchases::receive);
                    route.get("/employes", employees::index);
                    route.post("/employes", employees::store);
                    route.get("/employes/{employee}", employees::show);
                    route.patch("/employes/{employee}", employees::update);
                    route.get("/employes/{employee}/impact", employees::impact);
                    route.delete("/employes/{employee}", employees::destroy);
                    route.post("/employes/{employee}/contracts", employees::store_contract);
                    route.patch(
                        "/employes/{employee}/contracts/{employee_contract}",
                        employees::update_contract,
                    );
                    route.delete(
                        "/employes/{employee}/contracts/{employee_contract}",
                        employees::destroy_contract,
                    );
                    route.get("/rapports", reports::index);
                    route.get("/rapports/export.csv", reports::export_csv);
                    route.get("/contrats", follow_up_contracts::index);
                    route.patch(
                        "/contrats/{contract_request}/status",
                        follow_up_contracts::update_status,
                    );
                    route.post(
                        "/contrats/{contract_request}/link-client",
                        follow_up_contracts::link_client,
                    );
                    route.get("/disponibilites", availability::index);
                    route.post("/disponibilites/hours", availability::store_hour);
                    route.patch("/disponibilites/hours/{opening_hour}", availability::update_hour);
                    route.delete("/disponibilites/hours/{opening_hour}", availability::destroy_hour);
                    route.post("/disponibilites/days/{weekday}/toggle", availability::toggle_day);
                    route.post("/disponibilites/days/{weekday}/copy", availability::copy_day);
                    route.post("/disponibilites/exceptions", availability::store_exception);
                    route.patch(
                        "/disponibilites/exceptions/{schedule_exception}",
                        availability::update_exception,
                    );
                    route.delete("/disponibilites/exceptions", availability::destroy_exceptions);
                    route.get("/api/contracts", contracts::show);
                    route.put("/api/contracts", contracts::store);
                    route.delete("/api/contracts", contracts::destroy);
                });

            route.middleware(require_admin).group(|route| {
                route.get("/representations", representations::index);
                route.post("/representations", representations::store);
                route.patch("/representations/{representation}", representations::update);
                route.put(
                    "/representations/{location}/personnel/{member}",
                    representations::assign,
                );
                route.get("/equipe", team::index);
                route.post("/equipe", team::store);
                route.patch("/equipe/{member}/role", team::update_role);
                route.patch("/equipe/{member}/status", team::update_status);
                route.put("/equipe/{member}/password", team::update_password);
                route.delete("/equipe/clients/{account}", team::destroy_client_account);
                route.get("/journal", audit::index);
                route.get("/parametres", settings::show);
                route.patch("/parametres", settings::update);
                route.put("/parametres/logo", settings::upload_logo);
                route.post("/parametres/reset-demo", settings::reset_demo);
                route.post("/parametres/reset-all", settings::reset_all);
            });
        });

    route.fallback(async || laravel::abort(404));
}
