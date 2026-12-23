use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(r###"
CREATE OR REPLACE FUNCTION public.unseen_counts()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _uid uuid := (auth.user_id()::uuid);
  _agenda bigint := 0;
  _contrats bigint := 0;
  _clients bigint := 0;
  _vaccins bigint := 0;
  _seen_agenda timestamptz;
  _seen_contrats timestamptz;
  _seen_clients timestamptz;
BEGIN
  IF _uid IS NULL OR NOT public.is_staff() THEN
    RETURN jsonb_build_object('agenda', 0, 'contrats', 0, 'clients', 0, 'vaccins', 0);
  END IF;

  SELECT last_seen_at INTO _seen_agenda FROM public.section_reads WHERE user_id = _uid AND section = 'agenda';
  SELECT last_seen_at INTO _seen_contrats FROM public.section_reads WHERE user_id = _uid AND section = 'contrats';
  SELECT last_seen_at INTO _seen_clients FROM public.section_reads WHERE user_id = _uid AND section = 'clients';

  _seen_agenda := coalesce(_seen_agenda, 'epoch'::timestamptz);
  _seen_contrats := coalesce(_seen_contrats, 'epoch'::timestamptz);
  _seen_clients := coalesce(_seen_clients, 'epoch'::timestamptz);

  SELECT count(*) INTO _agenda FROM public.appointments a
   WHERE a.created_at > _seen_agenda AND a.source <> 'cabinet';
  SELECT count(*) INTO _contrats FROM public.contract_requests c
   WHERE c.created_at > _seen_contrats;
  SELECT count(*) INTO _clients FROM public.clients c
   WHERE c.created_at > _seen_clients;

  -- Compteur PERMANENT : rappels de vaccin en retard ou prévus aujourd'hui.
  -- Il ne dépend pas de section_reads : il ne diminue que lorsqu'une nouvelle
  -- vaccination du même vaccin est enregistrée pour le même animal.
  SELECT count(*) INTO _vaccins
    FROM public.vaccinations v
   WHERE v.next_due IS NOT NULL
     AND v.next_due <= (now() AT TIME ZONE 'Africa/Libreville')::date
     AND NOT EXISTS (
       SELECT 1 FROM public.vaccinations v2
        WHERE v2.animal_id = v.animal_id
          AND lower(v2.vaccine) = lower(v.vaccine)
          AND v2.given_on > v.given_on
     );

  RETURN jsonb_build_object('agenda', _agenda, 'contrats', _contrats, 'clients', _clients, 'vaccins', _vaccins);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.unseen_counts() FROM PUBLIC, anonymous;
GRANT EXECUTE ON FUNCTION public.unseen_counts() TO authenticated;
"###).unprepared().await?;
    Ok(())
}
