use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(r###"
-- 1) Ne plus rattacher automatiquement un nouveau compte à une fiche client via l'e-mail
CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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

  -- Le rattachement d'un compte à une fiche client est désormais fait
  -- manuellement par le personnel (fiche client, bloc « Compte lié »).
  RETURN NEW;
END; $function$;

-- 2) Supprimer la recherche publique de clients existants
DROP FUNCTION IF EXISTS public.lookup_returning_client(text, text, text);
"###).unprepared().await?;
    Ok(())
}
