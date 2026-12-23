use laravel::config::Section;

#[derive(Debug, Clone, Section)]
pub struct Sentry {
    #[env("SENTRY_DSN")]
    pub dsn: Option<String>,
}

#[derive(Debug, Clone, Section)]
pub struct Clinic {
    #[env("CLINIC_ADMIN_EMAIL")]
    pub admin_email: Option<String>,
    #[env("LINKING_SECRET")]
    pub linking_secret: Option<String>,
}

#[derive(Debug, Clone, Section)]
pub struct Mailjet {
    #[env("MAILJET_API_KEY")]
    pub api_key: Option<String>,
    #[env("MAILJET_SECRET_KEY")]
    pub secret_key: Option<String>,
}
