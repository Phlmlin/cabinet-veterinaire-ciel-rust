use laravel::db;
use laravel::testing::prelude::*;

#[laravel::test]
async fn verified_owner_activates_reserved_role_only_once(_app: Application) -> laravel::Result<()> {
    let owner = "766d2184-6225-47e2-98c1-1a78dd12cb94";
    let other = "7704c2b5-7ecf-4d31-91f1-4ffb2c96b381";
    db::query!(
        "INSERT INTO clinic_private.bootstrap_admin(email) VALUES ('owner@example.test') ON CONFLICT (email) DO NOTHING"
    )
    .statement()
    .await?;

    for (id, email) in [(owner, "owner@example.test"), (other, "client@example.test")] {
        db::query!(
            "INSERT INTO public.users(id, name, email, email_verified_at, created_at, updated_at)
             VALUES ({id}::uuid, 'CIEL test', {email}, NOW(), NOW(), NOW())"
        )
        .statement()
        .await?;
        db::query!("SELECT public.ensure_clinic_profile_for({id}::uuid)")
            .select()
            .await?;
        db::query!("SELECT public.ensure_clinic_profile_for({id}::uuid)")
            .select()
            .await?;
    }

    assert_eq!(
        db::query!("SELECT role::text FROM public.user_roles WHERE user_id = {owner}::uuid")
            .scalar::<String>()
            .await?
            .as_deref(),
        Some("admin")
    );
    assert_eq!(
        db::query!("SELECT role::text FROM public.user_roles WHERE user_id = {other}::uuid")
            .scalar::<String>()
            .await?
            .as_deref(),
        Some("client")
    );
    assert_eq!(
        db::query!("SELECT count(*) FROM clinic_private.bootstrap_admin")
            .scalar::<i64>()
            .await?,
        Some(0)
    );
    Ok(())
}

#[laravel::test]
async fn unverified_email_cannot_claim_reserved_role(_app: Application) -> laravel::Result<()> {
    let id = "55f3ac6a-dbc3-4ace-b18e-48e511350bb0";
    db::query!(
        "INSERT INTO clinic_private.bootstrap_admin(email) VALUES ('owner@example.test') ON CONFLICT (email) DO NOTHING"
    )
    .statement()
    .await?;
    db::query!(
        "INSERT INTO public.users(id, name, email, email_verified_at, created_at, updated_at)
         VALUES ({id}::uuid, 'CIEL test', 'owner@example.test', NULL, NOW(), NOW())"
    )
    .statement()
    .await?;

    let result = db::query!("SELECT public.ensure_clinic_profile_for({id}::uuid)")
        .select()
        .await;
    assert!(result.is_err());
    Ok(())
}
