use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(r###"
-- Détection d'un compte existant par e-mail ou téléphone normalisé
-- Exécutée uniquement par le rôle serveur `ciel_pages` lors d'une prise de RDV.

create or replace function clinic_private.has_clinic_account(_email text, _phone text)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select
    (
      coalesce(btrim(_email), '') <> ''
      and exists (
        select 1 from public.users u where lower(u.email) = lower(btrim(_email))
      )
    )
    or (
      coalesce(public.norm_phone(_phone), '') <> ''
      and (
        exists (
          select 1 from public.clients c
          where c.profile_id is not null
            and public.norm_phone(c.phone) = public.norm_phone(_phone)
        )
        or exists (
          select 1 from public.profiles p
          where coalesce(btrim(p.phone), '') <> ''
            and public.norm_phone(p.phone) = public.norm_phone(_phone)
        )
      )
    );
$$;

revoke all on function clinic_private.has_clinic_account(text, text) from public;
grant execute on function clinic_private.has_clinic_account(text, text) to ciel_pages;
"###).unprepared().await?;
    Ok(())
}
