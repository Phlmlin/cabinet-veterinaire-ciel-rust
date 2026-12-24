use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(
        r###"
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS cancellation_reason text;

CREATE OR REPLACE VIEW clinic_scope.appointments WITH (security_barrier=true, security_invoker=true) AS
    SELECT * FROM public.appointments
    WHERE representation_id = clinic_scope.selected() OR clinic_scope.selected() IS NULL
    WITH LOCAL CHECK OPTION;
"###,
    )
    .unprepared()
    .await?;
    Ok(())
}
