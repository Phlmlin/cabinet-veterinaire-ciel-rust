use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(
        r###"
CREATE OR REPLACE FUNCTION public.get_available_slots(_date date)
RETURNS TABLE (slot_time time, remaining integer)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  dow int := extract(dow from _date)::int;
  local_now timestamp := now() AT TIME ZONE 'Africa/Libreville';
  local_today date := local_now::date;
  cutoff timestamp := local_now + interval '30 minutes';
  ex clinic_scope.schedule_exceptions;
  seg record;
  t time;
  used int;
BEGIN
  IF _date < local_today THEN RETURN; END IF;

  SELECT * INTO ex FROM clinic_scope.schedule_exceptions se WHERE se.date = _date;
  IF ex.date IS NOT NULL AND ex.is_closed THEN RETURN; END IF;

  FOR seg IN
    SELECT * FROM (
      SELECT ex.opens_at AS opens_at, ex.closes_at AS closes_at,
             COALESCE((SELECT oh.slot_minutes FROM clinic_scope.opening_hours oh WHERE oh.weekday = dow ORDER BY oh.opens_at LIMIT 1), 30) AS slot_minutes,
             COALESCE((SELECT oh.capacity FROM clinic_scope.opening_hours oh WHERE oh.weekday = dow ORDER BY oh.opens_at LIMIT 1), 1) AS capacity
      WHERE ex.date IS NOT NULL AND ex.opens_at IS NOT NULL AND ex.closes_at IS NOT NULL
      UNION ALL
      SELECT oh.opens_at, oh.closes_at, oh.slot_minutes, oh.capacity
      FROM clinic_scope.opening_hours oh
      WHERE oh.weekday = dow AND oh.is_open
        AND (ex.date IS NULL OR ex.opens_at IS NULL)
    ) s ORDER BY s.opens_at
  LOOP
    t := seg.opens_at;
    WHILE t < seg.closes_at LOOP
      IF (_date + t) >= cutoff THEN
        SELECT count(*) INTO used FROM clinic_scope.appointments a
          WHERE a.scheduled_date = _date AND a.scheduled_time = t
            AND a.status IN ('a_confirmer','confirme');
        slot_time := t;
        remaining := GREATEST(seg.capacity - used, 0);
        RETURN NEXT;
      END IF;
      t := t + make_interval(mins => seg.slot_minutes);
    END LOOP;
  END LOOP;
END; $$;

CREATE OR REPLACE FUNCTION public.book_public_appointment(
  _full_name text,
  _phone text,
  _quartier text,
  _animal_name text,
  _species text,
  _reason text,
  _date date,
  _time time without time zone,
  _is_emergency boolean,
  _email text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  local_now timestamp := now() AT TIME ZONE 'Africa/Libreville';
  cutoff timestamp := local_now + interval '30 minutes';
  free int;
  new_id uuid;
  v_client clinic_scope.clients;
  v_animal clinic_scope.animals;
  v_client_id uuid;
  v_animal_id uuid;
  v_email text := NULLIF(btrim(COALESCE(_email, '')), '');
  v_quartier text := NULLIF(btrim(COALESCE(_quartier, '')), '');
  v_new_client boolean := false;
  v_new_animal boolean := false;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext(clinic_scope.selected()::text || _date::text || ' ' || _time::text));

  IF (_date + _time) < cutoff THEN
    RAISE EXCEPTION 'CRENEAU_PASSE';
  END IF;

  SELECT s.remaining INTO free FROM public.get_available_slots(_date) s WHERE s.slot_time = _time;
  IF free IS NULL THEN RAISE EXCEPTION 'CRENEAU_INDISPONIBLE'; END IF;
  IF free <= 0 AND NOT _is_emergency THEN RAISE EXCEPTION 'CRENEAU_COMPLET'; END IF;

  -- Rapprochement client sur le téléphone normalisé
  SELECT c.* INTO v_client
  FROM clinic_scope.clients c
  WHERE public.norm_phone(c.phone) = public.norm_phone(_phone)
    AND public.norm_phone(_phone) <> ''
  ORDER BY c.created_at ASC
  LIMIT 1;

  IF v_client.id IS NOT NULL THEN
    v_client_id := v_client.id;
    UPDATE clinic_scope.clients
    SET quartier = COALESCE(NULLIF(btrim(COALESCE(quartier, '')), ''), v_quartier),
        email    = COALESCE(NULLIF(btrim(COALESCE(email, '')), ''), v_email)
    WHERE id = v_client_id;
  ELSE
    INSERT INTO clinic_scope.clients (full_name, phone, quartier, email)
    VALUES (btrim(_full_name), btrim(_phone), v_quartier, v_email)
    RETURNING id INTO v_client_id;
    v_new_client := true;
    PERFORM public.write_audit('client_auto_created', 'clients', v_client_id,
      jsonb_build_object('full_name', btrim(_full_name), 'phone', btrim(_phone), 'source', 'site'));
  END IF;

  -- Rapprochement animal sur le nom normalisé
  SELECT a.* INTO v_animal
  FROM clinic_scope.animals a
  WHERE a.client_id = v_client_id
    AND public.norm_text(a.name) = public.norm_text(_animal_name)
  ORDER BY a.created_at ASC
  LIMIT 1;

  IF v_animal.id IS NOT NULL THEN
    v_animal_id := v_animal.id;
  ELSE
    INSERT INTO clinic_scope.animals (client_id, name, species)
    VALUES (v_client_id, btrim(_animal_name), btrim(_species))
    RETURNING id INTO v_animal_id;
    v_new_animal := true;
    PERFORM public.write_audit('animal_auto_created', 'animals', v_animal_id,
      jsonb_build_object('name', btrim(_animal_name), 'species', btrim(_species),
                         'client_id', v_client_id, 'source', 'site'));
  END IF;

  INSERT INTO clinic_scope.appointments (
    client_id, animal_id, contact_name, contact_phone, quartier, animal_name, species,
    reason, scheduled_date, scheduled_time, is_emergency, status, source
  )
  VALUES (
    v_client_id, v_animal_id, btrim(_full_name), btrim(_phone), v_quartier,
    btrim(_animal_name), btrim(_species), _reason, _date, _time, _is_emergency,
    'a_confirmer', 'site'
  )
  RETURNING id INTO new_id;

  PERFORM public.write_audit('appointment_site_request', 'appointments', new_id,
    jsonb_build_object('client_id', v_client_id, 'animal_id', v_animal_id,
                       'nouveau_client', v_new_client, 'nouvel_animal', v_new_animal,
                       'date', _date, 'heure', _time));

  RETURN new_id;
END; $$;
"###,
    )
    .unprepared()
    .await?;
    Ok(())
}
