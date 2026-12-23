use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(r###"
DROP SCHEMA IF EXISTS clinic_scope CASCADE;
DROP SCHEMA IF EXISTS clinic_private CASCADE;
DROP SCHEMA IF EXISTS auth CASCADE;

DO $roles$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anonymous') THEN
        CREATE ROLE anonymous NOLOGIN;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        CREATE ROLE authenticated NOLOGIN;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ciel_pages') THEN
        CREATE ROLE ciel_pages NOLOGIN;
    END IF;
END
$roles$;

CREATE SCHEMA auth;
CREATE FUNCTION auth.user_id() RETURNS text LANGUAGE sql STABLE AS $$
    SELECT COALESCE(
        nullif(current_setting('app.user_id', true), ''),
        nullif(current_setting('request.jwt.claim.sub', true), '')
    )
$$;
GRANT USAGE ON SCHEMA auth TO authenticated, anonymous;

CREATE SCHEMA clinic_private;
CREATE TABLE clinic_private.identities (
    id uuid PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
    name text NOT NULL,
    email text NOT NULL
);
CREATE TABLE clinic_private.bootstrap_admin (email text PRIMARY KEY);
REVOKE ALL ON SCHEMA clinic_private FROM PUBLIC, anonymous, authenticated;
"###).unprepared().await?;
    Ok(())
}
