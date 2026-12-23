use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(r###"
DROP POLICY IF EXISTS "Exceptions lisibles publiquement" ON public.schedule_exceptions;
CREATE POLICY "Exceptions lisibles par le personnel" ON public.schedule_exceptions FOR SELECT TO authenticated USING (public.is_staff());
REVOKE SELECT ON public.schedule_exceptions FROM anonymous;
"###).unprepared().await?;
    Ok(())
}
