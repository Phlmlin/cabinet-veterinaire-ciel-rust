use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(r###"
CREATE OR REPLACE FUNCTION public.audit_client_updates()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE ch jsonb := '{}'::jsonb;
BEGIN
  IF NEW.full_name IS DISTINCT FROM OLD.full_name THEN ch := ch || jsonb_build_object('full_name', jsonb_build_object('avant', OLD.full_name, 'apres', NEW.full_name)); END IF;
  IF NEW.phone IS DISTINCT FROM OLD.phone THEN ch := ch || jsonb_build_object('phone', jsonb_build_object('avant', OLD.phone, 'apres', NEW.phone)); END IF;
  IF NEW.email IS DISTINCT FROM OLD.email THEN ch := ch || jsonb_build_object('email', jsonb_build_object('avant', OLD.email, 'apres', NEW.email)); END IF;
  IF NEW.quartier IS DISTINCT FROM OLD.quartier THEN ch := ch || jsonb_build_object('quartier', jsonb_build_object('avant', OLD.quartier, 'apres', NEW.quartier)); END IF;
  IF NEW.address IS DISTINCT FROM OLD.address THEN ch := ch || jsonb_build_object('address', jsonb_build_object('avant', OLD.address, 'apres', NEW.address)); END IF;
  IF NEW.contract_type IS DISTINCT FROM OLD.contract_type THEN ch := ch || jsonb_build_object('contract_type', jsonb_build_object('avant', OLD.contract_type, 'apres', NEW.contract_type)); END IF;
  IF NEW.notes IS DISTINCT FROM OLD.notes THEN ch := ch || jsonb_build_object('notes', jsonb_build_object('avant', OLD.notes, 'apres', NEW.notes)); END IF;
  IF ch = '{}'::jsonb THEN RETURN NULL; END IF;
  PERFORM public.write_audit('client_updated', 'clients', NEW.id,
    jsonb_build_object('id', NEW.id, 'label', NEW.full_name, 'changes', ch));
  RETURN NULL;
END; $$;

CREATE OR REPLACE FUNCTION public.audit_animal_updates()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE ch jsonb := '{}'::jsonb;
BEGIN
  IF NEW.name IS DISTINCT FROM OLD.name THEN ch := ch || jsonb_build_object('name', jsonb_build_object('avant', OLD.name, 'apres', NEW.name)); END IF;
  IF NEW.species IS DISTINCT FROM OLD.species THEN ch := ch || jsonb_build_object('species', jsonb_build_object('avant', OLD.species, 'apres', NEW.species)); END IF;
  IF NEW.breed IS DISTINCT FROM OLD.breed THEN ch := ch || jsonb_build_object('breed', jsonb_build_object('avant', OLD.breed, 'apres', NEW.breed)); END IF;
  IF NEW.sex IS DISTINCT FROM OLD.sex THEN ch := ch || jsonb_build_object('sex', jsonb_build_object('avant', OLD.sex, 'apres', NEW.sex)); END IF;
  IF NEW.birth_date IS DISTINCT FROM OLD.birth_date THEN ch := ch || jsonb_build_object('birth_date', jsonb_build_object('avant', OLD.birth_date, 'apres', NEW.birth_date)); END IF;
  IF NEW.origin IS DISTINCT FROM OLD.origin THEN ch := ch || jsonb_build_object('origin', jsonb_build_object('avant', OLD.origin, 'apres', NEW.origin)); END IF;
  IF NEW.diet IS DISTINCT FROM OLD.diet THEN ch := ch || jsonb_build_object('diet', jsonb_build_object('avant', OLD.diet, 'apres', NEW.diet)); END IF;
  IF NEW.weight_kg IS DISTINCT FROM OLD.weight_kg THEN ch := ch || jsonb_build_object('weight_kg', jsonb_build_object('avant', OLD.weight_kg, 'apres', NEW.weight_kg)); END IF;
  IF NEW.allergies IS DISTINCT FROM OLD.allergies THEN ch := ch || jsonb_build_object('allergies', jsonb_build_object('avant', OLD.allergies, 'apres', NEW.allergies)); END IF;
  IF ch = '{}'::jsonb THEN RETURN NULL; END IF;
  PERFORM public.write_audit('animal_updated', 'animals', NEW.id,
    jsonb_build_object('id', NEW.id, 'label', NEW.name, 'changes', ch));
  RETURN NULL;
END; $$;

CREATE OR REPLACE FUNCTION public.audit_consultation_updates()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE ch jsonb := '{}'::jsonb; aname text;
BEGIN
  IF NEW.consult_date IS DISTINCT FROM OLD.consult_date THEN ch := ch || jsonb_build_object('consult_date', jsonb_build_object('avant', OLD.consult_date, 'apres', NEW.consult_date)); END IF;
  IF NEW.weight_kg IS DISTINCT FROM OLD.weight_kg THEN ch := ch || jsonb_build_object('weight_kg', jsonb_build_object('avant', OLD.weight_kg, 'apres', NEW.weight_kg)); END IF;
  IF NEW.temperature_c IS DISTINCT FROM OLD.temperature_c THEN ch := ch || jsonb_build_object('temperature_c', jsonb_build_object('avant', OLD.temperature_c, 'apres', NEW.temperature_c)); END IF;
  IF NEW.diet IS DISTINCT FROM OLD.diet THEN ch := ch || jsonb_build_object('diet', jsonb_build_object('avant', OLD.diet, 'apres', NEW.diet)); END IF;
  IF NEW.diagnosis IS DISTINCT FROM OLD.diagnosis THEN ch := ch || jsonb_build_object('diagnosis', jsonb_build_object('avant', OLD.diagnosis, 'apres', NEW.diagnosis)); END IF;
  IF NEW.treatment IS DISTINCT FROM OLD.treatment THEN ch := ch || jsonb_build_object('treatment', jsonb_build_object('avant', OLD.treatment, 'apres', NEW.treatment)); END IF;
  IF NEW.client_summary IS DISTINCT FROM OLD.client_summary THEN ch := ch || jsonb_build_object('client_summary', jsonb_build_object('avant', OLD.client_summary, 'apres', NEW.client_summary)); END IF;
  IF NEW.internal_note IS DISTINCT FROM OLD.internal_note THEN ch := ch || jsonb_build_object('internal_note', jsonb_build_object('avant', OLD.internal_note, 'apres', NEW.internal_note)); END IF;
  IF ch = '{}'::jsonb THEN RETURN NULL; END IF;
  SELECT a.name INTO aname FROM public.animals a WHERE a.id = NEW.animal_id;
  PERFORM public.write_audit('consultation_updated', 'consultations', NEW.id,
    jsonb_build_object('id', NEW.id, 'label', COALESCE(aname, ''), 'changes', ch));
  RETURN NULL;
END; $$;

DROP TRIGGER IF EXISTS trg_audit_client_update ON public.clients;
CREATE TRIGGER trg_audit_client_update AFTER UPDATE ON public.clients FOR EACH ROW EXECUTE FUNCTION public.audit_client_updates();

DROP TRIGGER IF EXISTS trg_audit_animal_update ON public.animals;
CREATE TRIGGER trg_audit_animal_update AFTER UPDATE ON public.animals FOR EACH ROW EXECUTE FUNCTION public.audit_animal_updates();

DROP TRIGGER IF EXISTS trg_audit_consultation_update ON public.consultations;
CREATE TRIGGER trg_audit_consultation_update AFTER UPDATE ON public.consultations FOR EACH ROW EXECUTE FUNCTION public.audit_consultation_updates();
"###).unprepared().await?;
    Ok(())
}
