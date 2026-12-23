use laravel::config::mail::MailerConfig;
use laravel::foundation::ApplicationBuilder;
use laravel::{Application, inertia, model};

use crate::config::services::Mailjet;
use crate::http::middleware::{HandleInertiaRequests, example_middleware};
use crate::mail::MailjetTransport;
use crate::models::User;
use crate::routes;

laravel::db::migrations!(fn migrations = "database/migrations");

pub fn configure() -> ApplicationBuilder {
    Application::configure()
        .with_migrations(migrations())
        .with_schema(laravel::db::schema!("database/schema"))
        .with_config(|config, _env| {
            config
                .mail
                .add_mailer("mailjet", MailerConfig::custom("mailjet"));
        })
        .with_services(|app| {
            app.mail().extend("mailjet", async |app, _mailer| {
                let mj = app.config().section::<Mailjet>();
                let api_key = mj
                    .api_key
                    .clone()
                    .filter(|s| !s.trim().is_empty())
                    .ok_or_else(|| laravel::Error::msg("MAILJET_API_KEY is not configured"))?;
                let secret_key = mj
                    .secret_key
                    .clone()
                    .filter(|s| !s.trim().is_empty())
                    .ok_or_else(|| laravel::Error::msg("MAILJET_SECRET_KEY is not configured"))?;

                Ok(MailjetTransport {
                    api_key,
                    secret_key,
                })
            });
        })
        .with_auth(|auth, _| {
            auth.session::<model::Users<User>>();
        })
        .with_routing(|routing, _| {
            routing
                .web(routes::web::routes)
                .api(routes::api::routes)
                .channels(routes::channels::routes)
                .health("/up");
        })
        .with_middleware(|middleware, _| {
            middleware
                .trust_hosts([
                    "cabinetveterinaireciel.online",
                    "*.cabinetveterinaireciel.online",
                    "cabinet-veterinaire-ciel-production-d7gdqd.laravel.cloud",
                ])
                .web(|web| {
                    web.append(inertia::middleware(HandleInertiaRequests))
                        .append(example_middleware);
                });
        })
}

pub fn create() -> Application {
    configure().create()
}
