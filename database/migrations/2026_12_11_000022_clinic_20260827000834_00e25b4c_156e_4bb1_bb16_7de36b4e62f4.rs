use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(r###"
CREATE TABLE public.section_reads (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  section text NOT NULL,
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, section)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.section_reads TO authenticated;
GRANT ALL ON public.section_reads TO CURRENT_USER;

ALTER TABLE public.section_reads ENABLE ROW LEVEL SECURITY;

CREATE POLICY "own_section_reads_select" ON public.section_reads FOR SELECT TO authenticated USING (user_id = (auth.user_id()::uuid));
CREATE POLICY "own_section_reads_insert" ON public.section_reads FOR INSERT TO authenticated WITH CHECK (user_id = (auth.user_id()::uuid));
CREATE POLICY "own_section_reads_update" ON public.section_reads FOR UPDATE TO authenticated USING (user_id = (auth.user_id()::uuid)) WITH CHECK (user_id = (auth.user_id()::uuid));
CREATE POLICY "own_section_reads_delete" ON public.section_reads FOR DELETE TO authenticated USING (user_id = (auth.user_id()::uuid));

CREATE OR REPLACE FUNCTION public.mark_section_seen(_section text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF (auth.user_id()::uuid) IS NULL THEN
    RAISE EXCEPTION 'Authentification requise';
  END IF;
  INSERT INTO public.section_reads (user_id, section, last_seen_at)
  VALUES ((auth.user_id()::uuid), _section, now())
  ON CONFLICT (user_id, section) DO UPDATE SET last_seen_at = now();
END; $$;

REVOKE ALL ON FUNCTION public.mark_section_seen(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.mark_section_seen(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.unseen_counts()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  uid uuid := (auth.user_id()::uuid);
  ts_agenda timestamptz;
  ts_contrats timestamptz;
  ts_clients timestamptz;
  c_agenda int;
  c_contrats int;
  c_clients int;
BEGIN
  IF NOT public.is_staff() THEN
    RETURN jsonb_build_object('agenda', 0, 'contrats', 0, 'clients', 0);
  END IF;

  SELECT last_seen_at INTO ts_agenda FROM public.section_reads WHERE user_id = uid AND section = 'agenda';
  SELECT last_seen_at INTO ts_contrats FROM public.section_reads WHERE user_id = uid AND section = 'contrats';
  SELECT last_seen_at INTO ts_clients FROM public.section_reads WHERE user_id = uid AND section = 'clients';

  SELECT count(*)::int INTO c_agenda FROM public.appointments a
    WHERE a.source = 'site' AND a.status = 'a_confirmer'
      AND (ts_agenda IS NULL OR a.created_at > ts_agenda);

  SELECT count(*)::int INTO c_contrats FROM public.contract_requests cr
    WHERE cr.status = 'nouvelle'
      AND (ts_contrats IS NULL OR cr.created_at > ts_contrats);

  SELECT count(*)::int INTO c_clients FROM public.clients c
    WHERE (ts_clients IS NULL OR c.created_at > ts_clients);

  RETURN jsonb_build_object('agenda', COALESCE(c_agenda,0), 'contrats', COALESCE(c_contrats,0), 'clients', COALESCE(c_clients,0));
END; $$;

REVOKE ALL ON FUNCTION public.unseen_counts() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.unseen_counts() TO authenticated;
"###).unprepared().await?;
    Ok(())
}
