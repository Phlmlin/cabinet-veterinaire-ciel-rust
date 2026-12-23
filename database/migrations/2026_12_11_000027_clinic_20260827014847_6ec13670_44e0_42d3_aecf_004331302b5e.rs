use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(r###"
ALTER TABLE public.invoices
  ADD COLUMN IF NOT EXISTS client_label text,
  ADD COLUMN IF NOT EXISTS client_phone text;

UPDATE public.invoices i
SET client_label = c.full_name, client_phone = c.phone
FROM public.clients c
WHERE i.client_id = c.id AND (i.client_label IS NULL OR i.client_phone IS NULL);

CREATE OR REPLACE FUNCTION public.set_invoice_client_snapshot()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c public.clients;
BEGIN
  IF NEW.client_id IS NOT NULL AND (NEW.client_label IS NULL OR NEW.client_phone IS NULL) THEN
    SELECT * INTO c FROM public.clients WHERE id = NEW.client_id;
    NEW.client_label := COALESCE(NEW.client_label, c.full_name);
    NEW.client_phone := COALESCE(NEW.client_phone, c.phone);
  END IF;
  RETURN NEW;
END; $$;

DROP TRIGGER IF EXISTS trg_invoice_client_snapshot ON public.invoices;
CREATE TRIGGER trg_invoice_client_snapshot BEFORE INSERT ON public.invoices
FOR EACH ROW EXECUTE FUNCTION public.set_invoice_client_snapshot();

-- Retrait des gardes bloquantes
DROP TRIGGER IF EXISTS trg_guard_client_delete ON public.clients;
DROP TRIGGER IF EXISTS trg_guard_animal_delete ON public.animals;
DROP TRIGGER IF EXISTS trg_audit_client_delete ON public.clients;
DROP TRIGGER IF EXISTS trg_audit_product_delete ON public.products;
DROP FUNCTION IF EXISTS public.guard_client_delete();
DROP FUNCTION IF EXISTS public.guard_animal_delete();

CREATE TRIGGER trg_audit_product_delete AFTER DELETE ON public.products
FOR EACH ROW EXECUTE FUNCTION public.audit_deletions();

CREATE OR REPLACE FUNCTION public.deletion_impact(_kind text, _id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE res jsonb;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Accès refusé : administrateur uniquement.'; END IF;

  IF _kind = 'client' THEN
    SELECT jsonb_build_object(
      'animals', (SELECT count(*) FROM public.animals WHERE client_id = _id),
      'consultations', (SELECT count(*) FROM public.consultations c WHERE c.client_id = _id OR c.animal_id IN (SELECT id FROM public.animals WHERE client_id = _id)),
      'vaccinations', (SELECT count(*) FROM public.vaccinations WHERE animal_id IN (SELECT id FROM public.animals WHERE client_id = _id)),
      'prescriptions', (SELECT count(*) FROM public.prescriptions WHERE animal_id IN (SELECT id FROM public.animals WHERE client_id = _id)),
      'appointments', (SELECT count(*) FROM public.appointments WHERE client_id = _id),
      'invoices_kept', (SELECT count(*) FROM public.invoices WHERE client_id = _id),
      'payments_kept', (SELECT count(*) FROM public.payments p WHERE p.invoice_id IN (SELECT id FROM public.invoices WHERE client_id = _id))
    ) INTO res;
  ELSIF _kind = 'animal' THEN
    SELECT jsonb_build_object(
      'consultations', (SELECT count(*) FROM public.consultations WHERE animal_id = _id),
      'vaccinations', (SELECT count(*) FROM public.vaccinations WHERE animal_id = _id),
      'prescriptions', (SELECT count(*) FROM public.prescriptions WHERE animal_id = _id),
      'appointments', (SELECT count(*) FROM public.appointments WHERE animal_id = _id),
      'invoices_kept', (SELECT count(*) FROM public.invoices WHERE animal_id = _id)
    ) INTO res;
  ELSIF _kind = 'employee' THEN
    SELECT jsonb_build_object(
      'contracts', (SELECT count(*) FROM public.employee_contracts WHERE employee_id = _id),
      'files', (SELECT count(*) FROM public.employee_contracts WHERE employee_id = _id AND file_path IS NOT NULL)
    ) INTO res;
  ELSE
    RAISE EXCEPTION 'Type inconnu';
  END IF;

  RETURN res;
END; $$;

CREATE OR REPLACE FUNCTION public.delete_client(_id uuid, _reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE cl public.clients; impact jsonb; v_reason text := btrim(coalesce(_reason, ''));
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Accès refusé : administrateur uniquement.'; END IF;
  IF v_reason = '' THEN RAISE EXCEPTION 'Le motif est obligatoire.'; END IF;
  SELECT * INTO cl FROM public.clients WHERE id = _id;
  IF cl.id IS NULL THEN RAISE EXCEPTION 'Client introuvable'; END IF;

  impact := public.deletion_impact('client', _id);

  UPDATE public.invoices
    SET client_label = COALESCE(client_label, cl.full_name),
        client_phone = COALESCE(client_phone, cl.phone),
        client_id = NULL
  WHERE client_id = _id;

  DELETE FROM public.prescription_items WHERE prescription_id IN (
    SELECT p.id FROM public.prescriptions p WHERE p.animal_id IN (SELECT id FROM public.animals WHERE client_id = _id));
  DELETE FROM public.prescriptions WHERE animal_id IN (SELECT id FROM public.animals WHERE client_id = _id);
  DELETE FROM public.vaccinations WHERE animal_id IN (SELECT id FROM public.animals WHERE client_id = _id);
  UPDATE public.invoices SET animal_id = NULL WHERE animal_id IN (SELECT id FROM public.animals WHERE client_id = _id);
  UPDATE public.stock_movements SET consultation_id = NULL WHERE consultation_id IN (
    SELECT c.id FROM public.consultations c WHERE c.client_id = _id OR c.animal_id IN (SELECT id FROM public.animals WHERE client_id = _id));
  UPDATE public.invoices SET consultation_id = NULL WHERE consultation_id IN (
    SELECT c.id FROM public.consultations c WHERE c.client_id = _id OR c.animal_id IN (SELECT id FROM public.animals WHERE client_id = _id));
  DELETE FROM public.consultations WHERE client_id = _id OR animal_id IN (SELECT id FROM public.animals WHERE client_id = _id);
  DELETE FROM public.appointments WHERE client_id = _id OR animal_id IN (SELECT id FROM public.animals WHERE client_id = _id);
  DELETE FROM public.animals WHERE client_id = _id;
  DELETE FROM public.clients WHERE id = _id;

  PERFORM public.write_audit('client_deleted', 'clients', _id,
    jsonb_build_object('full_name', cl.full_name, 'phone', cl.phone, 'motif', v_reason, 'impact', impact));

  RETURN impact;
END; $$;

CREATE OR REPLACE FUNCTION public.delete_animal(_id uuid, _reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE an public.animals; impact jsonb; v_reason text := btrim(coalesce(_reason, ''));
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Accès refusé : administrateur uniquement.'; END IF;
  IF v_reason = '' THEN RAISE EXCEPTION 'Le motif est obligatoire.'; END IF;
  SELECT * INTO an FROM public.animals WHERE id = _id;
  IF an.id IS NULL THEN RAISE EXCEPTION 'Animal introuvable'; END IF;

  impact := public.deletion_impact('animal', _id);

  DELETE FROM public.prescription_items WHERE prescription_id IN (SELECT id FROM public.prescriptions WHERE animal_id = _id);
  DELETE FROM public.prescriptions WHERE animal_id = _id;
  DELETE FROM public.vaccinations WHERE animal_id = _id;
  UPDATE public.invoices SET animal_id = NULL WHERE animal_id = _id;
  UPDATE public.stock_movements SET consultation_id = NULL WHERE consultation_id IN (SELECT id FROM public.consultations WHERE animal_id = _id);
  UPDATE public.invoices SET consultation_id = NULL WHERE consultation_id IN (SELECT id FROM public.consultations WHERE animal_id = _id);
  DELETE FROM public.consultations WHERE animal_id = _id;
  DELETE FROM public.appointments WHERE animal_id = _id;
  DELETE FROM public.animals WHERE id = _id;

  PERFORM public.write_audit('animal_deleted', 'animals', _id,
    jsonb_build_object('name', an.name, 'species', an.species, 'motif', v_reason, 'impact', impact));

  RETURN impact;
END; $$;

CREATE OR REPLACE FUNCTION public.delete_employee(_id uuid, _reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE emp public.employees; impact jsonb; paths text[]; v_reason text := btrim(coalesce(_reason, ''));
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Accès refusé : administrateur uniquement.'; END IF;
  IF v_reason = '' THEN RAISE EXCEPTION 'Le motif est obligatoire.'; END IF;
  SELECT * INTO emp FROM public.employees WHERE id = _id;
  IF emp.id IS NULL THEN RAISE EXCEPTION 'Employé introuvable'; END IF;

  impact := public.deletion_impact('employee', _id);
  SELECT coalesce(array_agg(file_path), '{}') INTO paths
    FROM public.employee_contracts WHERE employee_id = _id AND file_path IS NOT NULL;

  DELETE FROM public.employee_contracts WHERE employee_id = _id;
  DELETE FROM public.employees WHERE id = _id;

  PERFORM public.write_audit('employee_deleted', 'employees', _id,
    jsonb_build_object('matricule', emp.matricule, 'name', emp.first_name || ' ' || emp.last_name,
                       'motif', v_reason, 'impact', impact));

  RETURN impact || jsonb_build_object('file_paths', to_jsonb(paths));
END; $$;

CREATE OR REPLACE FUNCTION public.reset_all_data(_reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE counts jsonb; paths text[]; v_reason text := btrim(coalesce(_reason, ''));
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Accès refusé : administrateur uniquement.'; END IF;
  IF v_reason = '' THEN RAISE EXCEPTION 'Le motif est obligatoire.'; END IF;

  SELECT jsonb_build_object(
    'clients', (SELECT count(*) FROM public.clients),
    'animals', (SELECT count(*) FROM public.animals),
    'appointments', (SELECT count(*) FROM public.appointments),
    'consultations', (SELECT count(*) FROM public.consultations),
    'vaccinations', (SELECT count(*) FROM public.vaccinations),
    'prescriptions', (SELECT count(*) FROM public.prescriptions),
    'invoices', (SELECT count(*) FROM public.invoices),
    'payments', (SELECT count(*) FROM public.payments),
    'cash_entries', (SELECT count(*) FROM public.cash_entries),
    'products', (SELECT count(*) FROM public.products),
    'stock_movements', (SELECT count(*) FROM public.stock_movements),
    'suppliers', (SELECT count(*) FROM public.suppliers),
    'purchase_orders', (SELECT count(*) FROM public.purchase_orders),
    'contract_requests', (SELECT count(*) FROM public.contract_requests),
    'employees', (SELECT count(*) FROM public.employees),
    'employee_contracts', (SELECT count(*) FROM public.employee_contracts)
  ) INTO counts;

  SELECT coalesce(array_agg(file_path), '{}') INTO paths
    FROM public.employee_contracts WHERE file_path IS NOT NULL;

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
  DELETE FROM public.employee_contracts WHERE true;
  DELETE FROM public.employees WHERE true;

  UPDATE public.counters SET current_value = 0 WHERE true;

  INSERT INTO public.settings(key, value) VALUES ('demo_data_cleared', '1')
  ON CONFLICT (key) DO UPDATE SET value = '1';

  PERFORM public.write_audit('reset_all_data', 'settings', NULL,
    jsonb_build_object('motif', v_reason, 'decompte', counts));

  RETURN counts || jsonb_build_object('file_paths', to_jsonb(paths));
END; $$;

REVOKE ALL ON FUNCTION public.deletion_impact(text, uuid) FROM PUBLIC, anonymous;
REVOKE ALL ON FUNCTION public.delete_client(uuid, text) FROM PUBLIC, anonymous;
REVOKE ALL ON FUNCTION public.delete_animal(uuid, text) FROM PUBLIC, anonymous;
REVOKE ALL ON FUNCTION public.delete_employee(uuid, text) FROM PUBLIC, anonymous;
REVOKE ALL ON FUNCTION public.reset_all_data(text) FROM PUBLIC, anonymous;
GRANT EXECUTE ON FUNCTION public.deletion_impact(text, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.delete_client(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.delete_animal(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.delete_employee(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.reset_all_data(text) TO authenticated;
"###).unprepared().await?;
    Ok(())
}
