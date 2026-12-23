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

  DELETE FROM public.cash_entries;
  DELETE FROM public.payments;
  DELETE FROM public.invoice_items;
  DELETE FROM public.invoices;
  DELETE FROM public.prescription_items;
  DELETE FROM public.prescriptions;
  DELETE FROM public.vaccinations;
  DELETE FROM public.stock_movements;
  DELETE FROM public.consultations;
  DELETE FROM public.appointments;
  DELETE FROM public.purchase_order_items;
  DELETE FROM public.purchase_orders;
  DELETE FROM public.products;
  DELETE FROM public.suppliers;
  DELETE FROM public.contract_requests;
  DELETE FROM public.animals;
  DELETE FROM public.clients;

  UPDATE public.counters SET current_value = 0;

  INSERT INTO public.settings(key, value) VALUES ('demo_data_cleared', '1')
  ON CONFLICT (key) DO UPDATE SET value = '1';

  PERFORM public.write_audit('purge_demo_data', 'settings', NULL,
    jsonb_build_object('message', 'Suppression des données de démonstration et remise à zéro des compteurs'));
END;
$$;

REVOKE ALL ON FUNCTION public.purge_demo_data() FROM public;
GRANT EXECUTE ON FUNCTION public.purge_demo_data() TO authenticated;
"###).unprepared().await?;
    Ok(())
}
