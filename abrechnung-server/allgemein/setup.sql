-- Übungsleiter-Abrechnung (allgemeine Version): Zugang per Code, ohne E-Mail – Tabellen/Funktionen mit Präfix "abr_"
-- Einmal im lokalen Supabase ausführen (Studio → SQL Editor oder psql). Kann gefahrlos wiederholt werden.
-- VORHER unten bei "ADMIN" die Login-Mail des Admin-Kontos eintragen (Konto muss in Authentication → Users existieren).

create extension if not exists pgcrypto with schema extensions;

-- Übungsleiter: nur der Hash des Codes wird gespeichert, nie der Code selbst
create table if not exists public.abr_users (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  code_hash  text not null unique,
  data       jsonb,
  updated_at timestamptz,
  last_seen  timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists public.abr_admins (user_id uuid primary key references auth.users(id) on delete cascade);

-- Kein direkter Zugriff – alles läuft über die Funktionen unten
alter table public.abr_users  enable row level security;
alter table public.abr_admins enable row level security;
revoke all on public.abr_users, public.abr_admins from anon, authenticated;

-- ADMIN: hier deine Login-Mail eintragen
insert into public.abr_admins(user_id)
select id from auth.users where email = 'ADMIN-MAIL-HIER'
on conflict do nothing;

-- ---------- Hilfsfunktionen ----------
create or replace function public.abr_hash(p_code text) returns text
language sql immutable set search_path = public, extensions as $$
  select encode(digest(upper(regexp_replace(coalesce(p_code,''), '[^A-Za-z0-9]', '', 'g')), 'sha256'), 'hex')
$$;

create or replace function public.abr_new_code() returns text
language plpgsql volatile set search_path = public, extensions as $$
declare a text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; b bytea := gen_random_bytes(8); s text := ''; i int;
begin
  for i in 0..7 loop s := s || substr(a, (get_byte(b, i) % 32) + 1, 1); end loop;
  return 'ABR-' || substr(s,1,4) || '-' || substr(s,5,4);
end $$;

create or replace function public.abr_is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from abr_admins where user_id = auth.uid())
$$;

-- ---------- Für Übungsleiter (mit Code) ----------
create or replace function public.abr_get(p_code text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare r abr_users;
begin
  update abr_users set last_seen = now() where code_hash = abr_hash(p_code) returning * into r;
  if r.id is null then raise exception 'Code ungültig'; end if;
  return jsonb_build_object('name', r.name, 'data', r.data, 'updated_at', r.updated_at);
end $$;

create or replace function public.abr_save(p_code text, p_data jsonb) returns timestamptz
language plpgsql security definer set search_path = public, extensions as $$
declare t timestamptz := now(); n int;
begin
  update abr_users set data = p_data, updated_at = t, last_seen = t where code_hash = abr_hash(p_code);
  get diagnostics n = row_count;
  if n = 0 then raise exception 'Code ungültig'; end if;
  return t;
end $$;

-- ---------- Für dich (Admin, mit normalem Login) ----------
create or replace function public.abr_admin_list()
returns table(id uuid, name text, created_at timestamptz, updated_at timestamptz, last_seen timestamptz)
language plpgsql security definer set search_path = public as $$
begin
  if not abr_is_admin() then raise exception 'kein Admin'; end if;
  return query select u.id, u.name, u.created_at, u.updated_at, u.last_seen from abr_users u order by u.name;
end $$;

create or replace function public.abr_admin_create(p_name text) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare c text := abr_new_code();
begin
  if not abr_is_admin() then raise exception 'kein Admin'; end if;
  insert into abr_users(name, code_hash) values (trim(p_name), abr_hash(c));
  return c;
end $$;

create or replace function public.abr_admin_newcode(p_id uuid) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare c text := abr_new_code();
begin
  if not abr_is_admin() then raise exception 'kein Admin'; end if;
  update abr_users set code_hash = abr_hash(c) where id = p_id;
  return c;
end $$;

create or replace function public.abr_admin_rename(p_id uuid, p_name text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not abr_is_admin() then raise exception 'kein Admin'; end if;
  update abr_users set name = trim(p_name) where id = p_id;
end $$;

create or replace function public.abr_admin_delete(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not abr_is_admin() then raise exception 'kein Admin'; end if;
  delete from abr_users where id = p_id;
end $$;

revoke all on function public.abr_hash(text), public.abr_new_code(), public.abr_is_admin() from public, anon, authenticated;
revoke all on function public.abr_get(text), public.abr_save(text, jsonb),
  public.abr_admin_list(), public.abr_admin_create(text), public.abr_admin_newcode(uuid),
  public.abr_admin_rename(uuid, text), public.abr_admin_delete(uuid) from public;
grant execute on function public.abr_get(text), public.abr_save(text, jsonb) to anon, authenticated;
grant execute on function public.abr_admin_list(), public.abr_admin_create(text), public.abr_admin_newcode(uuid),
  public.abr_admin_rename(uuid, text), public.abr_admin_delete(uuid) to authenticated;

-- Kontrolle: muss eine Zeile mit deiner Mail zeigen
select u.email as admin from public.abr_admins a join auth.users u on u.id = a.user_id;
