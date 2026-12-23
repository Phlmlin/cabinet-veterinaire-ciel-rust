use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(r###"
CREATE OR REPLACE FUNCTION public.purge_demo_data()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Accès refusé : administrateur uniquement.';
  END IF;

  DELETE FROM public.cash_entries WHERE true;
  DELETE FROM public.payments WHERE true;
  DELETE FROM public.invoice_items WHERE true;
  DELETE FROM public.invoices WHERE true;
  DELETE FROM public.prescription_items WHERE true;
  DELETE FROM public.prescriptions WHERE true;
  DELETE FROM public.vaccinations WHERE true;
  DELETE FROM public.stock_movements WHERE true;
  DELETE FROM public.consultations WHERE true;
  DELETE FROM public.appointments WHERE true;
  DELETE FROM public.purchase_order_items WHERE true;
  DELETE FROM public.purchase_orders WHERE true;
  DELETE FROM public.products WHERE true;
  DELETE FROM public.suppliers WHERE true;
  DELETE FROM public.contract_requests WHERE true;
  DELETE FROM public.animals WHERE true;
  DELETE FROM public.clients WHERE true;

  UPDATE public.counters SET current_value = 0 WHERE true;

  INSERT INTO public.settings(key, value) VALUES ('demo_data_cleared', '1')
  ON CONFLICT (key) DO UPDATE SET value = '1';

  PERFORM public.write_audit('purge_demo_data', 'settings', NULL,
    jsonb_build_object('message', 'Suppression des données de démonstration et remise à zéro des compteurs'));
END;
$$;

REVOKE EXECUTE ON FUNCTION public.purge_demo_data() FROM PUBLIC, anonymous;
GRANT EXECUTE ON FUNCTION public.purge_demo_data() TO authenticated;
"###).unprepared().await?;
    Ok(())
}
