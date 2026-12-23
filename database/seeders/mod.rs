use laravel::db::{self, seeder};

use crate::config::services::Clinic;

#[seeder(default)]
pub async fn database() -> laravel::Result<()> {
    bootstrap_admin().await?;
    clinic_defaults().await?;
    Ok(())
}

#[seeder]
pub async fn bootstrap_admin() -> laravel::Result<()> {
    let email = laravel::config()
        .section::<Clinic>()
        .admin_email
        .as_deref()
        .map(|s| s.trim().to_lowercase())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "greenmoundounga@gmail.com".to_owned());

    db::query!(
        "INSERT INTO clinic_private.bootstrap_admin(email)
         SELECT {email}
         WHERE NOT EXISTS (SELECT 1 FROM public.user_roles WHERE role = 'admin')
         ON CONFLICT DO NOTHING"
    )
    .statement()
    .await?;

    Ok(())
}

#[seeder]
pub async fn clinic_defaults() -> laravel::Result<()> {
    db::query!(
        "INSERT INTO public.settings(key, value) VALUES
         ('clinic_name', 'Cabinet Vétérinaire CIEL'),
         ('clinic_city', 'Owendo, Gabon'),
         ('clinic_phone', '+241 077172909'),
         ('clinic_vet', 'Dr. NONTSE LOÏS ALLELA')
         ON CONFLICT (key) DO NOTHING"
    )
    .statement()
    .await?;

    db::query!(
        "INSERT INTO public.opening_hours (weekday, is_open, opens_at, closes_at, slot_minutes, capacity) VALUES
         (1, true, '08:00', '17:00', 30, 2),
         (2, true, '08:00', '17:00', 30, 2),
         (3, true, '08:00', '17:00', 30, 2),
         (4, true, '08:00', '17:00', 30, 2),
         (5, true, '08:00', '17:00', 30, 2),
         (6, true, '09:00', '16:00', 30, 2),
         (0, false, '08:00', '17:00', 30, 1)
         ON CONFLICT (representation_id, weekday, opens_at) DO NOTHING"
    )
    .statement()
    .await?;

    Ok(())
}
