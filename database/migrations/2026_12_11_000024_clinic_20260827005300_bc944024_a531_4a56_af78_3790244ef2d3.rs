use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(r###"
CREATE OR REPLACE FUNCTION public.reset_cash_book(_reason text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE v_balance bigint; v_count bigint; v_reason text := btrim(coalesce(_reason, ''));
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Accès refusé : administrateur uniquement.';
  END IF;
  IF v_reason = '' THEN
    RAISE EXCEPTION 'Le motif est obligatoire.';
  END IF;

  SELECT coalesce(sum(amount_in_xaf - amount_out_xaf), 0), count(*)
    INTO v_balance, v_count
    FROM public.cash_entries;

  DELETE FROM public.cash_entries WHERE true;

  UPDATE public.counters SET current_value = 0 WHERE scope = 'caisse';

  INSERT INTO public.settings(key, value) VALUES ('cash_last_reset_at', now()::text)
    ON CONFLICT (key) DO UPDATE SET value = excluded.value;
  INSERT INTO public.settings(key, value)
    VALUES ('cash_last_reset_by', coalesce((SELECT email FROM public.profiles WHERE id = (auth.user_id()::uuid)), (auth.user_id()::uuid)::text))
    ON CONFLICT (key) DO UPDATE SET value = excluded.value;

  PERFORM public.write_audit('cash_book_reset', 'cash_entries', NULL,
    jsonb_build_object('solde_efface_xaf', v_balance, 'ecritures_supprimees', v_count, 'motif', v_reason));

  RETURN jsonb_build_object('balance', v_balance, 'deleted', v_count);
END; $$;

REVOKE ALL ON FUNCTION public.reset_cash_book(text) FROM PUBLIC, anonymous;
GRANT EXECUTE ON FUNCTION public.reset_cash_book(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.guard_client_delete()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF coalesce(current_setting('app.skip_delete_guard', true), 'off') = 'on' THEN
    RETURN OLD;
  END IF;
  IF EXISTS (SELECT 1 FROM public.invoices WHERE client_id = OLD.id)
     OR EXISTS (SELECT 1 FROM public.appointments WHERE client_id = OLD.id)
     OR EXISTS (SELECT 1 FROM public.consultations WHERE client_id = OLD.id)
     OR EXISTS (
       SELECT 1 FROM public.animals a
       WHERE a.client_id = OLD.id AND (
         EXISTS (SELECT 1 FROM public.consultations c WHERE c.animal_id = a.id)
         OR EXISTS (SELECT 1 FROM public.vaccinations v WHERE v.animal_id = a.id)
         OR EXISTS (SELECT 1 FROM public.prescriptions p WHERE p.animal_id = a.id)
       )
     )
  THEN
    RAISE EXCEPTION 'Ce client a un historique : il ne peut pas être supprimé.';
  END IF;
  RETURN OLD;
END; $$;

CREATE OR REPLACE FUNCTION public.guard_animal_delete()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF coalesce(current_setting('app.skip_delete_guard', true), 'off') = 'on' THEN
    RETURN OLD;
  END IF;
  IF EXISTS (SELECT 1 FROM public.consultations WHERE animal_id = OLD.id)
     OR EXISTS (SELECT 1 FROM public.vaccinations WHERE animal_id = OLD.id)
     OR EXISTS (SELECT 1 FROM public.prescriptions WHERE animal_id = OLD.id)
     OR EXISTS (SELECT 1 FROM public.invoices WHERE animal_id = OLD.id)
  THEN
    RAISE EXCEPTION 'Cet animal a un dossier médical : il ne peut pas être supprimé.';
  END IF;
  RETURN OLD;
END; $$;

DROP TRIGGER IF EXISTS trg_guard_client_delete ON public.clients;
CREATE TRIGGER trg_guard_client_delete BEFORE DELETE ON public.clients
FOR EACH ROW EXECUTE FUNCTION public.guard_client_delete();

DROP TRIGGER IF EXISTS trg_guard_animal_delete ON public.animals;
CREATE TRIGGER trg_guard_animal_delete BEFORE DELETE ON public.animals
FOR EACH ROW EXECUTE FUNCTION public.guard_animal_delete();

CREATE OR REPLACE FUNCTION public.purge_demo_data()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Accès refusé : administrateur uniquement.';
  END IF;

  PERFORM set_config('app.skip_delete_guard', 'on', true);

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

  PERFORM set_config('app.skip_delete_guard', 'off', true);

  PERFORM public.write_audit('purge_demo_data', 'settings', NULL,
    jsonb_build_object('message', 'Suppression des données de démonstration et remise à zéro des compteurs'));
END; $$;
"###).unprepared().await?;
    Ok(())
}
