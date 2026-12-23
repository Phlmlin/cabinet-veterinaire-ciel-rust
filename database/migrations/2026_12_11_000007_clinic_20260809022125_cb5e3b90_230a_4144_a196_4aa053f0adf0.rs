use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(r###"
DO $$
DECLARE f record;
BEGIN
  FOR f IN
    SELECT p.oid::regprocedure AS sig
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.prokind = 'f'
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anonymous', f.sig);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated, CURRENT_USER', f.sig);
  END LOOP;
END $$;

REVOKE ALL ON FUNCTION public.write_audit(text, text, uuid, jsonb) FROM PUBLIC, anonymous, authenticated;
GRANT EXECUTE ON FUNCTION public.write_audit(text, text, uuid, jsonb) TO CURRENT_USER;
"###).unprepared().await?;
    Ok(())
}
