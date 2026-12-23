use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(r###"
DO $$
DECLARE f record;
BEGIN
  FOR f IN
    SELECT p.oid::regprocedure AS sig
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.prosecdef
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anonymous, authenticated', f.sig);
  END LOOP;
END $$;

-- Public site needs these
GRANT EXECUTE ON FUNCTION public.get_available_slots(date) TO anonymous, authenticated;
GRANT EXECUTE ON FUNCTION public.get_availability_range(date, date) TO anonymous, authenticated;

-- Role checks used by RLS policies / app
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_staff() TO authenticated;

-- Staff/admin operations
GRANT EXECUTE ON FUNCTION public.receive_purchase_order(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.purge_demo_data() TO authenticated;
"###).unprepared().await?;
    Ok(())
}
