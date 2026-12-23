use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(r###"
-- Fonctions privées pour le rattachement sécurisé par jeton signé et l'annulation client
-- Exécutées uniquement par le rôle serveur `ciel_pages` (jamais exposées publiquement).

create or replace function clinic_private.get_appointment_client_id(_appointment_id uuid)
returns uuid
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select client_id from public.appointments where id = _appointment_id limit 1;
$$;

create or replace function clinic_private.claim_client_link(
  _user_id uuid,
  _client_id uuid,
  _full_name text,
  _phone text
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  update public.clients
  set profile_id = _user_id
  where id = _client_id and profile_id is null;

  if coalesce(btrim(_full_name), '') <> '' or coalesce(btrim(_phone), '') <> '' then
    update public.profiles
    set
      full_name = case
        when coalesce(btrim(full_name), '') = '' and coalesce(btrim(_full_name), '') <> ''
          then btrim(_full_name)
        else full_name
      end,
      phone = case
        when coalesce(btrim(phone), '') = '' and coalesce(btrim(_phone), '') <> ''
          then btrim(_phone)
        else phone
      end
    where id = _user_id;
  end if;
end;
$$;

create or replace function clinic_private.cancel_client_appointment(
  _user_id uuid,
  _appointment_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  update public.appointments a
  set status = 'annule'
  from public.clients c
  where a.id = _appointment_id
    and a.client_id = c.id
    and c.profile_id = _user_id
    and a.status = 'a_confirmer';
  return found;
end;
$$;

revoke all on function clinic_private.get_appointment_client_id(uuid) from public;
revoke all on function clinic_private.claim_client_link(uuid, uuid, text, text) from public;
revoke all on function clinic_private.cancel_client_appointment(uuid, uuid) from public;

grant execute on function clinic_private.get_appointment_client_id(uuid) to ciel_pages;
grant execute on function clinic_private.claim_client_link(uuid, uuid, text, text) to ciel_pages;
grant execute on function clinic_private.cancel_client_appointment(uuid, uuid) to ciel_pages;
"###).unprepared().await?;
    Ok(())
}
