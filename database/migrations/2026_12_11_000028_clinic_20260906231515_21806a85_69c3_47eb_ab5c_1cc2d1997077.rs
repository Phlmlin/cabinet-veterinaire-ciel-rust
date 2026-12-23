use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(r###"
CREATE OR REPLACE FUNCTION public.create_staff_appointment(
  _client_id uuid,
  _client jsonb,
  _animal_id uuid,
  _animal jsonb,
  _scheduled_date date,
  _scheduled_time time without time zone,
  _reason text,
  _is_emergency boolean DEFAULT false,
  _vaccination jsonb DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_client_id uuid := _client_id;
  v_animal_id uuid := _animal_id;
  v_appointment_id uuid;
  v_vaccination_id uuid;
BEGIN
  IF NOT public.is_staff() THEN
    RAISE EXCEPTION 'Accès refusé';
  END IF;

  IF v_client_id IS NULL THEN
    IF coalesce(trim(_client->>'full_name'), '') = '' OR coalesce(trim(_client->>'phone'), '') = '' THEN
      RAISE EXCEPTION 'Nom et téléphone requis';
    END IF;
    INSERT INTO public.clients (full_name, phone, quartier)
    VALUES (trim(_client->>'full_name'), trim(_client->>'phone'), nullif(trim(_client->>'quartier'), ''))
    RETURNING id INTO v_client_id;
  END IF;

  IF v_animal_id IS NULL AND coalesce(trim(_animal->>'name'), '') <> '' THEN
    INSERT INTO public.animals (client_id, name, species)
    VALUES (v_client_id, trim(_animal->>'name'), coalesce(nullif(trim(_animal->>'species'), ''), '—'))
    RETURNING id INTO v_animal_id;
  END IF;

  INSERT INTO public.appointments (
    client_id, animal_id, scheduled_date, scheduled_time, reason,
    is_emergency, status, source
  ) VALUES (
    v_client_id, v_animal_id, _scheduled_date, _scheduled_time, _reason,
    coalesce(_is_emergency, false), 'confirme', 'cabinet'
  ) RETURNING id INTO v_appointment_id;

  IF _vaccination IS NOT NULL THEN
    IF v_animal_id IS NULL THEN
      RAISE EXCEPTION 'Sélectionnez ou créez un animal pour le vaccin';
    END IF;
    IF coalesce(trim(_vaccination->>'vaccine'), '') = '' THEN
      RAISE EXCEPTION 'Nom du vaccin obligatoire';
    END IF;
    INSERT INTO public.vaccinations (animal_id, vaccine, given_on, next_due, notes)
    VALUES (
      v_animal_id,
      trim(_vaccination->>'vaccine'),
      coalesce(nullif(_vaccination->>'given_on', '')::date, _scheduled_date),
      nullif(_vaccination->>'next_due', '')::date,
      nullif(trim(_vaccination->>'notes'), '')
    ) RETURNING id INTO v_vaccination_id;
  END IF;

  RETURN jsonb_build_object(
    'appointment_id', v_appointment_id,
    'client_id', v_client_id,
    'animal_id', v_animal_id,
    'vaccination_id', v_vaccination_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.create_staff_appointment(uuid, jsonb, uuid, jsonb, date, time without time zone, text, boolean, jsonb) FROM PUBLIC, anonymous;
GRANT EXECUTE ON FUNCTION public.create_staff_appointment(uuid, jsonb, uuid, jsonb, date, time without time zone, text, boolean, jsonb) TO authenticated, CURRENT_USER;

CREATE OR REPLACE FUNCTION public.create_invoice_document(
  _kind public.invoice_kind,
  _client_id uuid,
  _issue_date date,
  _items jsonb,
  _payment_amount bigint DEFAULT 0
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_invoice_id uuid;
  v_number text;
  v_item jsonb;
BEGIN
  IF NOT public.is_staff() THEN
    RAISE EXCEPTION 'Accès refusé';
  END IF;
  IF _client_id IS NULL THEN
    RAISE EXCEPTION 'Client requis';
  END IF;
  IF jsonb_typeof(_items) <> 'array' OR jsonb_array_length(_items) = 0 THEN
    RAISE EXCEPTION 'Au moins une ligne est requise';
  END IF;

  INSERT INTO public.invoices (kind, client_id, issue_date)
  VALUES (_kind, _client_id, _issue_date)
  RETURNING id, number INTO v_invoice_id, v_number;

  FOR v_item IN SELECT value FROM jsonb_array_elements(_items)
  LOOP
    INSERT INTO public.invoice_items (invoice_id, label, quantity, unit_price_xaf)
    VALUES (
      v_invoice_id,
      trim(v_item->>'label'),
      coalesce((v_item->>'quantity')::numeric, 1),
      coalesce((v_item->>'unit_price_xaf')::bigint, 0)
    );
  END LOOP;

  IF coalesce(_payment_amount, 0) > 0 THEN
    INSERT INTO public.payments (invoice_id, amount_xaf, paid_on, created_by)
    VALUES (v_invoice_id, _payment_amount, _issue_date, (auth.user_id()::uuid));
  END IF;

  RETURN jsonb_build_object('id', v_invoice_id, 'number', v_number);
END;
$$;

REVOKE ALL ON FUNCTION public.create_invoice_document(public.invoice_kind, uuid, date, jsonb, bigint) FROM PUBLIC, anonymous;
GRANT EXECUTE ON FUNCTION public.create_invoice_document(public.invoice_kind, uuid, date, jsonb, bigint) TO authenticated, CURRENT_USER;
"###).unprepared().await?;
    Ok(())
}
