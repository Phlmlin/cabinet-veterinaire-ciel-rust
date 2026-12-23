use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(r###"
CREATE OR REPLACE FUNCTION public.lookup_returning_client(_full_name text, _phone text, _email text DEFAULT NULL)
RETURNS TABLE(first_name text, animals jsonb, has_account boolean)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _c public.clients%ROWTYPE;
  _name_norm text := public.norm_text(coalesce(_full_name, ''));
  _phone_norm text := public.norm_phone(coalesce(_phone, ''));
  _email_norm text := lower(trim(coalesce(_email, '')));
BEGIN
  IF length(_name_norm) < 2 THEN
    RETURN;
  END IF;
  IF coalesce(_phone_norm, '') = '' AND _email_norm = '' THEN
    RETURN;
  END IF;

  SELECT * INTO _c
  FROM public.clients c
  WHERE (
      (coalesce(_phone_norm, '') <> '' AND public.norm_phone(c.phone) = _phone_norm)
      OR (_email_norm <> '' AND lower(trim(coalesce(c.email, ''))) = _email_norm)
    )
    AND (
      -- le premier mot du nom saisi doit se retrouver dans le nom de la fiche
      public.norm_text(c.full_name) LIKE '%' || split_part(_name_norm, ' ', 1) || '%'
      OR _name_norm LIKE '%' || split_part(public.norm_text(c.full_name), ' ', 1) || '%'
    )
  ORDER BY c.created_at ASC
  LIMIT 1;

  IF _c.id IS NULL THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    split_part(_c.full_name, ' ', 1),
    coalesce((
      SELECT jsonb_agg(jsonb_build_object('name', a.name, 'species', a.species) ORDER BY a.created_at)
      FROM public.animals a WHERE a.client_id = _c.id
    ), '[]'::jsonb),
    _c.profile_id IS NOT NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.lookup_returning_client(text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.lookup_returning_client(text, text, text) TO anonymous, authenticated, CURRENT_USER;
"###).unprepared().await?;
    Ok(())
}
