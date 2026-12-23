use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(r###"
-- A verified user identity creates its own clinic profile. The reserved admin email is consumed once.
create or replace function public.handle_new_user() returns trigger language plpgsql
security definer set search_path = pg_catalog, public as $$
begin
  insert into public.profiles(id,full_name,email) values(new.id,new.name,new.email)
  on conflict (id) do nothing;
  insert into public.user_roles(user_id,role) values(new.id,'client')
  on conflict do nothing;
  return new;
end $$;

create function public.ensure_clinic_profile_for(_user_id uuid) returns void language plpgsql
security definer set search_path = pg_catalog, public as $$
declare u record;
begin
  select id,email,name into strict u from public.users where id = _user_id and email_verified_at is not null;
  insert into clinic_private.identities(id,name,email) values(u.id,coalesce(u.name,''),u.email)
  on conflict (id) do update set name = excluded.name, email = excluded.email;
  delete from clinic_private.bootstrap_admin where email = lower(u.email);
  if found then
    update public.user_roles set role='admin' where user_id=u.id and role='client';
  end if;
end $$;
revoke all on function public.ensure_clinic_profile_for(uuid) from public, anonymous;
grant execute on function public.ensure_clinic_profile_for(uuid) to authenticated, CURRENT_USER;

create function public.ensure_clinic_profile() returns void language plpgsql
security definer set search_path = pg_catalog, public as $$
begin
  perform public.ensure_clinic_profile_for(auth.user_id()::uuid);
end $$;
revoke all on function public.ensure_clinic_profile() from public, anonymous;
grant execute on function public.ensure_clinic_profile() to authenticated;

create table clinic_private.contract_files (
  path text primary key,
  mime text not null check(mime in ('application/pdf','image/jpeg','image/png')),
  content bytea not null check(octet_length(content) between 1 and 10485760)
);

create function clinic_private.create_staff(uid uuid, full_name text, email text, phone text, role public.app_role, hash text)
returns void language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  insert into public.users(id,name,email,email_verified_at,password,created_at,updated_at)
  values(uid,full_name,lower(email),now(),hash,now(),now());
  insert into clinic_private.identities(id,name,email) values(uid,full_name,lower(email));
  update public.profiles p set phone = create_staff.phone where p.id=uid;
  update public.user_roles r set role = create_staff.role where r.user_id=uid and r.role='client';
end $$;

create function clinic_private.set_password(uid uuid, hash text) returns void language plpgsql
security definer set search_path = pg_catalog, public as $$
begin
  perform id from public.users where id=uid for update;
  if not found then raise exception 'Compte introuvable'; end if;
  update public.users set password=hash, updated_at=now() where id=uid;
  delete from public.sessions where user_id=uid;
end $$;
revoke all on all functions in schema clinic_private from public;


grant usage on schema public, clinic_private to ciel_pages;
grant execute on all functions in schema clinic_private to ciel_pages;
grant select,insert,update,delete on clinic_private.contract_files to ciel_pages;
grant select(contact_phone,created_at) on public.appointments to ciel_pages;
create policy pages_count_requests on public.appointments for select to ciel_pages using(true);
grant select(id,phone,created_at), insert(contract_type,full_name,phone,quartier,message) on public.contract_requests to ciel_pages;
create policy pages_count_contracts on public.contract_requests for select to ciel_pages using(true);
create policy pages_submit_contracts on public.contract_requests for insert to ciel_pages with check(true);
grant execute on function public.book_public_appointment(text,text,text,text,text,text,date,time,boolean,text) to ciel_pages;

create or replace function clinic_private.get_appointment_client_id(_appointment_id uuid)
returns uuid language sql stable security definer set search_path = pg_catalog, public as $$
  select client_id from public.appointments where id = _appointment_id limit 1;
$$;

create or replace function clinic_private.claim_client_link(_user_id uuid, _client_id uuid, _full_name text, _phone text)
returns void language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  update public.clients set profile_id = _user_id where id = _client_id and profile_id is null;
  if coalesce(btrim(_full_name), '') <> '' or coalesce(btrim(_phone), '') <> '' then
    update public.profiles
    set
      full_name = case when coalesce(btrim(full_name), '') = '' and coalesce(btrim(_full_name), '') <> '' then btrim(_full_name) else full_name end,
      phone = case when coalesce(btrim(phone), '') = '' and coalesce(btrim(_phone), '') <> '' then btrim(_phone) else phone end
    where id = _user_id;
  end if;
end $$;

create or replace function clinic_private.cancel_client_appointment(_user_id uuid, _appointment_id uuid)
returns boolean language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  update public.appointments a set status = 'annule' from public.clients c
  where a.id = _appointment_id and a.client_id = c.id and c.profile_id = _user_id and a.status = 'a_confirmer';
  return found;
end $$;

revoke all on all functions in schema clinic_private from public;
grant execute on function clinic_private.get_appointment_client_id(uuid) to ciel_pages;
grant execute on function clinic_private.claim_client_link(uuid,uuid,text,text) to ciel_pages;
grant execute on function clinic_private.cancel_client_appointment(uuid,uuid) to ciel_pages;

create or replace function clinic_private.has_clinic_account(_email text, _phone text)
returns boolean language sql stable security definer set search_path = pg_catalog, public as $$
  select
    (coalesce(btrim(_email),'')<>'' and exists (select 1 from public.users u where lower(u.email)=lower(btrim(_email))))
    or (coalesce(public.norm_phone(_phone),'')<>'' and (
      exists (select 1 from public.clients c where c.profile_id is not null and public.norm_phone(c.phone)=public.norm_phone(_phone))
      or exists (select 1 from public.profiles p where coalesce(btrim(p.phone),'')<>'' and public.norm_phone(p.phone)=public.norm_phone(_phone))
    ));
$$;
revoke all on function clinic_private.has_clinic_account(text,text) from public;
grant execute on function clinic_private.has_clinic_account(text,text) to ciel_pages;

-- Keep the invoice RPC as invoker so payments still use the actor's row policies.
create or replace function public.current_clinic_user_id() returns uuid language sql stable security definer set search_path=pg_catalog as $$ select auth.user_id()::uuid $$;
revoke all on function public.current_clinic_user_id() from public, anonymous;
grant execute on function public.current_clinic_user_id() to authenticated;
do $$ declare body text; begin select pg_get_functiondef('public.create_invoice_document(public.invoice_kind,uuid,date,jsonb,bigint)'::regprocedure) into body; execute replace(body, 'auth.user_id()', 'public.current_clinic_user_id()'); end $$;
"###).unprepared().await?;
    Ok(())
}
