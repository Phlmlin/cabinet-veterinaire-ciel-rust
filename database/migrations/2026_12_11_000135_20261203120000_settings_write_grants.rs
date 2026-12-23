use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(r###"
-- Correctif « permission denied for table settings »
--
-- Constat : le rôle `authenticated` ne disposait que du droit SELECT sur
-- public.settings. L'écran Paramètres enregistre un upsert (key, value) et
-- échouait donc avec « permission denied for table settings », alors que la
-- politique RLS `settings_admin_write` autorisait déjà l'administrateur.
--
-- Les droits sont accordés au niveau colonne, exactement sur les deux colonnes
-- utilisées par le formulaire. L'écriture reste limitée aux administrateurs par
-- la politique RLS existante.
--
-- Appliqué en production le 3 décembre 2026 et vérifié : l'upsert atteint la
-- politique RLS (et non plus le contrôle de privilège).

grant insert (key, value) on public.settings to authenticated;
grant update (key, value) on public.settings to authenticated;

-- Lecture : les clés `clinic_*` sont publiques (site vitrine), le reste est
-- réservé au personnel. Remplace l'ancienne politique `settings_read_all`.
drop policy if exists "settings_read_all" on public.settings;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'settings'
      and policyname = 'settings_read_public_clinic'
  ) then
    execute $policy$
      create policy "settings_read_public_clinic" on public.settings
        for select to anonymous, authenticated
        using (key like 'clinic\_%')
    $policy$;
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'settings'
      and policyname = 'settings_read_staff'
  ) then
    execute $policy$
      create policy "settings_read_staff" on public.settings
        for select to authenticated
        using (public.is_staff())
    $policy$;
  end if;
end $$;
"###).unprepared().await?;
    Ok(())
}
