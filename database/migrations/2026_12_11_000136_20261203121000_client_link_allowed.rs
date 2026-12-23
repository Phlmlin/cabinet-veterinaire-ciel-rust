use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(r###"
-- Garde-fou de rattachement automatique du portail client.
--
-- Une demande de rendez-vous publique ne doit rattacher un compte à une fiche
-- existante que si la fiche vient d'être créée par cette réservation et ne
-- contient aucun historique. Sinon, le personnel du cabinet fait le rattachement
-- depuis la fiche client.
--
-- La fonction est en SECURITY DEFINER car le rôle serveur `ciel_pages` ne possède
-- que les droits minimaux (il ne peut pas lire clients/invoices/consultations).
-- Elle est exécutée par le serveur uniquement.

create or replace function clinic_private.client_link_allowed(_client_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select
    c.profile_id is null
    and (select count(*) from public.appointments a where a.client_id = c.id) <= 1
    and not exists (select 1 from public.invoices i where i.client_id = c.id)
    and not exists (select 1 from public.consultations k where k.client_id = c.id)
    and not exists (
      select 1
      from public.vaccinations v
      join public.animals an on an.id = v.animal_id
      where an.client_id = c.id
    )
  from public.clients c
  where c.id = _client_id
$$;

revoke all on function clinic_private.client_link_allowed(uuid) from public;
grant execute on function clinic_private.client_link_allowed(uuid) to ciel_pages;
"###).unprepared().await?;
    Ok(())
}
