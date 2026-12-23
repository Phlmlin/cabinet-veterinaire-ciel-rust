use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(r###"
-- The API executes as authenticated. The settings_admin_write policy checks the clinic role.
GRANT INSERT (key, value), UPDATE (key, value) ON public.settings TO authenticated;
"###).unprepared().await?;
    Ok(())
}
