use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(r###"
-- Helper: normalisation texte (minuscule + accents retirés)
CREATE OR REPLACE FUNCTION public.norm_text(_v text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT btrim(lower(translate(COALESCE(_v, ''),
    'àáâãäåÀÁÂÃÄÅçÇèéêëÈÉÊËìíîïÌÍÎÏñÑòóôõöÒÓÔÕÖùúûüÙÚÛÜÿýÝ',
    'aaaaaaAAAAAAcCeeeeEEEEiiiiIIIInNoooooOOOOOuuuuUUUUyyY')));
$$;

REVOKE ALL ON FUNCTION public.norm_text(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.norm_text(text) TO authenticated, CURRENT_USER;

-- Helper: normalisation téléphone (chiffres seuls, préfixe 241 retiré)
CREATE OR REPLACE FUNCTION public.norm_phone(_v text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT regexp_replace(regexp_replace(COALESCE(_v, ''), '[^0-9]', '', 'g'), '^241', '');
$$;

REVOKE ALL ON FUNCTION public.norm_phone(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.norm_phone(text) TO authenticated, CURRENT_USER;

-- Nouvelle version de book_public_appointment (avec e-mail facultatif + rattachement)
DROP FUNCTION IF EXISTS public.book_public_appointment(text, text, text, text, text, text, date, time without time zone, boolean);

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
  free int;
  new_id uuid;
  v_client public.clients;
  v_animal public.animals;
  v_client_id uuid;
  v_animal_id uuid;
  v_email text := NULLIF(btrim(COALESCE(_email, '')), '');
  v_quartier text := NULLIF(btrim(COALESCE(_quartier, '')), '');
  v_new_client boolean := false;
  v_new_animal boolean := false;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext(_date::text || ' ' || _time::text));
  SELECT s.remaining INTO free FROM public.get_available_slots(_date) s WHERE s.slot_time = _time;
  IF free IS NULL THEN RAISE EXCEPTION 'CRENEAU_INDISPONIBLE'; END IF;
  IF free <= 0 AND NOT _is_emergency THEN RAISE EXCEPTION 'CRENEAU_COMPLET'; END IF;

  -- Rapprochement client sur le téléphone normalisé
  SELECT c.* INTO v_client
  FROM public.clients c
  WHERE public.norm_phone(c.phone) = public.norm_phone(_phone)
    AND public.norm_phone(_phone) <> ''
  ORDER BY c.created_at ASC
  LIMIT 1;

  IF v_client.id IS NOT NULL THEN
    v_client_id := v_client.id;
    UPDATE public.clients
    SET quartier = COALESCE(NULLIF(btrim(COALESCE(quartier, '')), ''), v_quartier),
        email    = COALESCE(NULLIF(btrim(COALESCE(email, '')), ''), v_email)
    WHERE id = v_client_id;
  ELSE
    INSERT INTO public.clients (full_name, phone, quartier, email)
    VALUES (btrim(_full_name), btrim(_phone), v_quartier, v_email)
    RETURNING id INTO v_client_id;
    v_new_client := true;
    PERFORM public.write_audit('client_auto_created', 'clients', v_client_id,
      jsonb_build_object('full_name', btrim(_full_name), 'phone', btrim(_phone), 'source', 'site'));
  END IF;

  -- Rapprochement animal sur le nom normalisé
  SELECT a.* INTO v_animal
  FROM public.animals a
  WHERE a.client_id = v_client_id
    AND public.norm_text(a.name) = public.norm_text(_animal_name)
  ORDER BY a.created_at ASC
  LIMIT 1;

  IF v_animal.id IS NOT NULL THEN
    v_animal_id := v_animal.id;
  ELSE
    INSERT INTO public.animals (client_id, name, species)
    VALUES (v_client_id, btrim(_animal_name), btrim(_species))
    RETURNING id INTO v_animal_id;
    v_new_animal := true;
    PERFORM public.write_audit('animal_auto_created', 'animals', v_animal_id,
      jsonb_build_object('name', btrim(_animal_name), 'species', btrim(_species),
                         'client_id', v_client_id, 'source', 'site'));
  END IF;

  INSERT INTO public.appointments (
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

REVOKE ALL ON FUNCTION public.book_public_appointment(text, text, text, text, text, text, date, time without time zone, boolean, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.book_public_appointment(text, text, text, text, text, text, date, time without time zone, boolean, text) TO CURRENT_USER;

-- Rattachement automatique compte <-> fiche client sur l'e-mail
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE staff_exists boolean;
BEGIN
  INSERT INTO public.profiles (id, full_name, email)
  VALUES (NEW.id, COALESCE(NEW.name,''), NEW.email)
  ON CONFLICT (id) DO NOTHING;

  SELECT EXISTS (
    SELECT 1 FROM public.user_roles WHERE role IN ('admin','secretaire')
  ) INTO staff_exists;

  IF NOT staff_exists THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'admin') ON CONFLICT DO NOTHING;
  ELSE
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'client') ON CONFLICT DO NOTHING;
  END IF;

  IF NEW.email IS NOT NULL THEN
    UPDATE public.clients
    SET profile_id = NEW.id
    WHERE profile_id IS NULL
      AND lower(btrim(COALESCE(email, ''))) = lower(btrim(NEW.email));
  END IF;

  RETURN NEW;
END; $$;

-- Lecture par le client de ses propres versements et résumés de visite
CREATE POLICY "payments_own_select" ON public.payments
FOR SELECT TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.invoices i
  JOIN public.clients c ON c.id = i.client_id
  WHERE i.id = payments.invoice_id AND c.profile_id = (auth.user_id()::uuid)
));

CREATE POLICY "consult_own_select" ON public.consultations
FOR SELECT TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.animals a
  JOIN public.clients c ON c.id = a.client_id
  WHERE a.id = consultations.animal_id AND c.profile_id = (auth.user_id()::uuid)
));
"###).unprepared().await?;
    Ok(())
}
