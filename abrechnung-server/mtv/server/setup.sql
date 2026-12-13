-- Übungsleiter-Abrechnung (MTV-Version): Zugang per Code, ohne E-Mail – Tabellen/Funktionen mit Präfix "mtv_"
-- Wird auf dem Server eingespielt (psql). Kann gefahrlos wiederholt werden, nichts muss vorher ausgefüllt werden.
-- Admin ist, wer auf lehrkram.de Admin ist (kern.ist_admin()).

create extension if not exists pgcrypto with schema extensions;

-- Übungsleiter: nur der Hash des Codes wird gespeichert, nie der Code selbst
create table if not exists public.mtv_users (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  code_hash  text not null unique,
  data       jsonb,
  updated_at timestamptz,
  last_seen  timestamptz,
  created_at timestamptz not null default now()
);

-- Verknüpfung mit einem lehrkram-Konto (einmal Code eingeben, danach ohne Code nutzbar)
alter table public.mtv_users add column if not exists nutzer uuid references auth.users on delete set null;
create unique index if not exists mtv_users_nutzer on public.mtv_users (nutzer) where nutzer is not null;

-- Kein direkter Zugriff – alles läuft über die Funktionen unten
alter table public.mtv_users  enable row level security;
revoke all on public.mtv_users from anon, authenticated;

-- ---------- Hilfsfunktionen ----------
create or replace function public.mtv_hash(p_code text) returns text
language sql immutable set search_path = public, extensions as $$
  select encode(digest(upper(regexp_replace(coalesce(p_code,''), '[^A-Za-z0-9]', '', 'g')), 'sha256'), 'hex')
$$;

create or replace function public.mtv_new_code() returns text
language plpgsql volatile set search_path = public, extensions as $$
declare a text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; b bytea := gen_random_bytes(8); s text := ''; i int;
begin
  for i in 0..7 loop s := s || substr(a, (get_byte(b, i) % 32) + 1, 1); end loop;
  return 'MTV-' || substr(s,1,4) || '-' || substr(s,5,4);
end $$;

-- Admin = Admin der Plattform
create or replace function public.mtv_is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select kern.ist_admin()
$$;

-- ---------- Für Übungsleiter (mit Code) ----------
create or replace function public.mtv_get(p_code text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare r mtv_users;
begin
  update mtv_users set last_seen = now() where code_hash = mtv_hash(p_code) returning * into r;
  if r.id is null then raise exception 'Code ungültig'; end if;
  return jsonb_build_object('name', r.name, 'data', r.data, 'updated_at', r.updated_at);
end $$;

create or replace function public.mtv_save(p_code text, p_data jsonb) returns timestamptz
language plpgsql security definer set search_path = public, extensions as $$
declare t timestamptz := now(); n int;
begin
  update mtv_users set data = p_data, updated_at = t, last_seen = t where code_hash = mtv_hash(p_code);
  get diagnostics n = row_count;
  if n = 0 then raise exception 'Code ungültig'; end if;
  return t;
end $$;

-- ---------- Für Übungsleiter mit lehrkram-Konto (angemeldet, ohne Code) ----------
-- Eigener Zugang des angemeldeten Kontos; null, wenn noch kein Code verknüpft ist
create or replace function public.mtv_konto_get() returns jsonb
language plpgsql security definer set search_path = public as $$
declare r mtv_users;
begin
  if auth.uid() is null then raise exception 'Nicht angemeldet'; end if;
  update mtv_users set last_seen = now() where nutzer = auth.uid() returning * into r;
  if r.id is null then return null; end if;
  return jsonb_build_object('name', r.name, 'data', r.data, 'updated_at', r.updated_at);
end $$;

create or replace function public.mtv_konto_save(p_data jsonb) returns timestamptz
language plpgsql security definer set search_path = public as $$
declare t timestamptz := now(); n int;
begin
  if auth.uid() is null then raise exception 'Nicht angemeldet'; end if;
  update mtv_users set data = p_data, updated_at = t, last_seen = t where nutzer = auth.uid();
  get diagnostics n = row_count;
  if n = 0 then raise exception 'Kein Zugang mit diesem Konto verknüpft'; end if;
  return t;
end $$;

-- Code einmal eingeben: verknüpft den Zugang mit dem angemeldeten Konto (eine Verknüpfung je Konto)
create or replace function public.mtv_konto_verknuepfen(p_code text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare r mtv_users;
begin
  if auth.uid() is null then raise exception 'Nicht angemeldet'; end if;
  select * into r from mtv_users where code_hash = mtv_hash(p_code);
  if r.id is null then raise exception 'Code ungültig'; end if;
  if r.nutzer is not null and r.nutzer <> auth.uid() then
    raise exception 'Dieser Code ist schon mit einem anderen Konto verknüpft';
  end if;
  update mtv_users set nutzer = null where nutzer = auth.uid() and id <> r.id;
  update mtv_users set nutzer = auth.uid(), last_seen = now() where id = r.id returning * into r;
  return jsonb_build_object('name', r.name, 'data', r.data, 'updated_at', r.updated_at);
end $$;

create or replace function public.mtv_konto_trennen() returns void
language sql security definer set search_path = public as $$
  update public.mtv_users set nutzer = null where nutzer = auth.uid();
$$;

-- ---------- Für dich (Admin, mit normalem Login) ----------
-- Rückgabe um "konto" erweitert: vorher löschen, sonst lässt sich der Rückgabetyp nicht ändern
drop function if exists public.mtv_admin_list();
create function public.mtv_admin_list()
returns table(id uuid, name text, created_at timestamptz, updated_at timestamptz, last_seen timestamptz, konto text)
language plpgsql security definer set search_path = public as $$
begin
  if not mtv_is_admin() then raise exception 'kein Admin'; end if;
  return query select u.id, u.name, u.created_at, u.updated_at, u.last_seen, a.email::text
    from mtv_users u left join auth.users a on a.id = u.nutzer order by u.name;
end $$;

create or replace function public.mtv_admin_create(p_name text) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare c text := mtv_new_code();
begin
  if not mtv_is_admin() then raise exception 'kein Admin'; end if;
  insert into mtv_users(name, code_hash) values (trim(p_name), mtv_hash(c));
  return c;
end $$;

create or replace function public.mtv_admin_newcode(p_id uuid) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare c text := mtv_new_code();
begin
  if not mtv_is_admin() then raise exception 'kein Admin'; end if;
  update mtv_users set code_hash = mtv_hash(c) where id = p_id;
  return c;
end $$;

create or replace function public.mtv_admin_rename(p_id uuid, p_name text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not mtv_is_admin() then raise exception 'kein Admin'; end if;
  update mtv_users set name = trim(p_name) where id = p_id;
end $$;

create or replace function public.mtv_admin_delete(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not mtv_is_admin() then raise exception 'kein Admin'; end if;
  delete from mtv_users where id = p_id;
end $$;

revoke all on function public.mtv_hash(text), public.mtv_new_code(), public.mtv_is_admin() from public, anon, authenticated;
revoke all on function public.mtv_get(text), public.mtv_save(text, jsonb),
  public.mtv_admin_list(), public.mtv_admin_create(text), public.mtv_admin_newcode(uuid),
  public.mtv_admin_rename(uuid, text), public.mtv_admin_delete(uuid) from public, anon, authenticated;
grant execute on function public.mtv_get(text), public.mtv_save(text, jsonb) to anon, authenticated;
revoke all on function public.mtv_konto_get(), public.mtv_konto_save(jsonb), public.mtv_konto_verknuepfen(text),
  public.mtv_konto_trennen() from public, anon;
grant execute on function public.mtv_konto_get(), public.mtv_konto_save(jsonb), public.mtv_konto_verknuepfen(text),
  public.mtv_konto_trennen() to authenticated;
grant execute on function public.mtv_admin_list(), public.mtv_admin_create(text), public.mtv_admin_newcode(uuid),
  public.mtv_admin_rename(uuid, text), public.mtv_admin_delete(uuid) to authenticated;

-- Kontrolle: zeigt die Admins der Plattform (dürfen die Zugänge verwalten)
select u.email as admin from kern.admin a join auth.users u on u.id = a.nutzer;
