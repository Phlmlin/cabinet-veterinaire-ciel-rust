use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(r###"
REVOKE ALL ON FUNCTION public.audit_client_updates() FROM PUBLIC, anonymous, authenticated;
REVOKE ALL ON FUNCTION public.audit_animal_updates() FROM PUBLIC, anonymous, authenticated;
REVOKE ALL ON FUNCTION public.audit_consultation_updates() FROM PUBLIC, anonymous, authenticated;
"###).unprepared().await?;
    Ok(())
}
