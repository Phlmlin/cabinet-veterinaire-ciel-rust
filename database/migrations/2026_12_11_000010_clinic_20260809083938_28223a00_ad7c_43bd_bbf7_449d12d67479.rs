use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(r###"
-- 1. Liens manquants entre les données
ALTER TABLE public.cash_entries
  ADD CONSTRAINT cash_entries_purchase_order_id_fkey
  FOREIGN KEY (purchase_order_id) REFERENCES public.purchase_orders(id) ON DELETE SET NULL;

ALTER TABLE public.vaccinations
  ADD COLUMN consultation_id uuid REFERENCES public.consultations(id) ON DELETE SET NULL;
ALTER TABLE public.invoices
  ADD COLUMN consultation_id uuid REFERENCES public.consultations(id) ON DELETE SET NULL;
ALTER TABLE public.stock_movements
  ADD COLUMN consultation_id uuid REFERENCES public.consultations(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_vaccinations_consultation ON public.vaccinations(consultation_id);
CREATE INDEX IF NOT EXISTS idx_invoices_consultation ON public.invoices(consultation_id);
CREATE INDEX IF NOT EXISTS idx_stock_movements_consultation ON public.stock_movements(consultation_id);

-- 2. Planification des disponibilités
CREATE TABLE public.opening_hours (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  weekday smallint NOT NULL CHECK (weekday BETWEEN 0 AND 6),
  is_open boolean NOT NULL DEFAULT true,
  opens_at time NOT NULL DEFAULT '08:00',
  closes_at time NOT NULL DEFAULT '12:00',
  slot_minutes integer NOT NULL DEFAULT 30 CHECK (slot_minutes BETWEEN 5 AND 240),
  capacity integer NOT NULL DEFAULT 1 CHECK (capacity > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (weekday, opens_at)
);

GRANT SELECT ON public.opening_hours TO anonymous;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.opening_hours TO authenticated;
GRANT ALL ON public.opening_hours TO CURRENT_USER;
ALTER TABLE public.opening_hours ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Horaires lisibles publiquement" ON public.opening_hours FOR SELECT USING (true);
CREATE POLICY "Personnel gere les horaires" ON public.opening_hours FOR ALL TO authenticated
  USING (public.is_staff()) WITH CHECK (public.is_staff());

CREATE TABLE public.schedule_exceptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  date date NOT NULL UNIQUE,
  is_closed boolean NOT NULL DEFAULT true,
  opens_at time,
  closes_at time,
  reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.schedule_exceptions TO anonymous;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.schedule_exceptions TO authenticated;
GRANT ALL ON public.schedule_exceptions TO CURRENT_USER;
ALTER TABLE public.schedule_exceptions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Exceptions lisibles publiquement" ON public.schedule_exceptions FOR SELECT USING (true);
CREATE POLICY "Personnel gere les exceptions" ON public.schedule_exceptions FOR ALL TO authenticated
  USING (public.is_staff()) WITH CHECK (public.is_staff());

CREATE TRIGGER trg_opening_hours_updated_at BEFORE UPDATE ON public.opening_hours
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER trg_schedule_exceptions_updated_at BEFORE UPDATE ON public.schedule_exceptions
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Créneaux libres : ne renvoie QUE l'heure et le nombre de places restantes
CREATE OR REPLACE FUNCTION public.get_available_slots(_date date)
RETURNS TABLE (slot_time time, remaining integer)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  dow int := extract(dow from _date)::int;
  ex public.schedule_exceptions;
  seg record;
  t time;
  used int;
BEGIN
  SELECT * INTO ex FROM public.schedule_exceptions se WHERE se.date = _date;
  IF ex.date IS NOT NULL AND ex.is_closed THEN RETURN; END IF;

  FOR seg IN
    SELECT * FROM (
      SELECT ex.opens_at AS opens_at, ex.closes_at AS closes_at,
             COALESCE((SELECT oh.slot_minutes FROM public.opening_hours oh WHERE oh.weekday = dow ORDER BY oh.opens_at LIMIT 1), 30) AS slot_minutes,
             COALESCE((SELECT oh.capacity FROM public.opening_hours oh WHERE oh.weekday = dow ORDER BY oh.opens_at LIMIT 1), 1) AS capacity
      WHERE ex.date IS NOT NULL AND ex.opens_at IS NOT NULL AND ex.closes_at IS NOT NULL
      UNION ALL
      SELECT oh.opens_at, oh.closes_at, oh.slot_minutes, oh.capacity
      FROM public.opening_hours oh
      WHERE oh.weekday = dow AND oh.is_open
        AND (ex.date IS NULL OR ex.opens_at IS NULL)
    ) s ORDER BY s.opens_at
  LOOP
    t := seg.opens_at;
    WHILE t < seg.closes_at LOOP
      SELECT count(*) INTO used FROM public.appointments a
        WHERE a.scheduled_date = _date AND a.scheduled_time = t
          AND a.status IN ('a_confirmer','confirme');
      slot_time := t;
      remaining := GREATEST(seg.capacity - used, 0);
      RETURN NEXT;
      t := t + make_interval(mins => seg.slot_minutes);
    END LOOP;
  END LOOP;
END; $$;

REVOKE ALL ON FUNCTION public.get_available_slots(date) FROM public;
GRANT EXECUTE ON FUNCTION public.get_available_slots(date) TO anonymous, authenticated, CURRENT_USER;

-- Disponibilité agrégée sur une période (aucune donnée nominative)
CREATE OR REPLACE FUNCTION public.get_availability_range(_from date, _to date)
RETURNS TABLE (day date, is_open boolean, total_slots integer, free_slots integer)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE d date := _from;
BEGIN
  IF _to - _from > 120 THEN RAISE EXCEPTION 'Periode trop longue'; END IF;
  WHILE d <= _to LOOP
    day := d;
    SELECT count(*)::int, COALESCE(sum(CASE WHEN s.remaining > 0 THEN 1 ELSE 0 END),0)::int
      INTO total_slots, free_slots
      FROM public.get_available_slots(d) s;
    is_open := total_slots > 0;
    RETURN NEXT;
    d := d + 1;
  END LOOP;
END; $$;

REVOKE ALL ON FUNCTION public.get_availability_range(date, date) FROM public;
GRANT EXECUTE ON FUNCTION public.get_availability_range(date, date) TO anonymous, authenticated, CURRENT_USER;

-- Réservation publique atomique (anti-collision)
CREATE OR REPLACE FUNCTION public.book_public_appointment(
  _full_name text, _phone text, _quartier text, _animal_name text,
  _species text, _reason text, _date date, _time time, _is_emergency boolean
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE free int; new_id uuid;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext(_date::text || ' ' || _time::text));
  SELECT s.remaining INTO free FROM public.get_available_slots(_date) s WHERE s.slot_time = _time;
  IF free IS NULL THEN RAISE EXCEPTION 'CRENEAU_INDISPONIBLE'; END IF;
  IF free <= 0 AND NOT _is_emergency THEN RAISE EXCEPTION 'CRENEAU_COMPLET'; END IF;

  INSERT INTO public.appointments (contact_name, contact_phone, quartier, animal_name, species,
                                   reason, scheduled_date, scheduled_time, is_emergency, status, source)
  VALUES (_full_name, _phone, NULLIF(_quartier,''), _animal_name, _species, _reason,
          _date, _time, _is_emergency, 'a_confirmer', 'site')
  RETURNING id INTO new_id;
  RETURN new_id;
END; $$;

REVOKE ALL ON FUNCTION public.book_public_appointment(text,text,text,text,text,text,date,time,boolean) FROM public;
GRANT EXECUTE ON FUNCTION public.book_public_appointment(text,text,text,text,text,text,date,time,boolean) TO CURRENT_USER;

-- Horaires de démonstration (Owendo)
INSERT INTO public.opening_hours (weekday, is_open, opens_at, closes_at, slot_minutes, capacity) VALUES
  (1, true, '08:00', '12:00', 30, 2), (1, true, '14:30', '17:30', 30, 2),
  (2, true, '08:00', '12:00', 30, 2), (2, true, '14:30', '17:30', 30, 2),
  (3, true, '08:00', '12:00', 30, 2), (3, true, '14:30', '17:30', 30, 2),
  (4, true, '08:00', '12:00', 30, 2), (4, true, '14:30', '17:30', 30, 2),
  (5, true, '08:00', '12:00', 30, 2), (5, true, '14:30', '17:30', 30, 2),
  (6, true, '08:00', '12:00', 30, 1),
  (0, false, '08:00', '12:00', 30, 1);

INSERT INTO public.schedule_exceptions (date, is_closed, opens_at, closes_at, reason) VALUES
  ('2026-08-17', true, NULL, NULL, 'Fête de l''Indépendance — cabinet fermé'),
  ('2026-08-23', false, '09:00', '13:00', 'Ouverture exceptionnelle (campagne de vaccination)');
"###).unprepared().await?;
    Ok(())
}
