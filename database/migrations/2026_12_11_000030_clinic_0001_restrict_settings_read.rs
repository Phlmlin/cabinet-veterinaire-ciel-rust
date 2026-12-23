use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(r###"
DROP POLICY IF EXISTS "settings_read_all" ON public.settings;
CREATE POLICY "settings_read_public_clinic" ON public.settings FOR SELECT TO anonymous, authenticated USING (key LIKE 'clinic\_%');
CREATE POLICY "settings_read_staff" ON public.settings FOR SELECT TO authenticated USING (public.is_staff());
"###).unprepared().await?;
    Ok(())
}
