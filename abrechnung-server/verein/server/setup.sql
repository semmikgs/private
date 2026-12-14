-- ============================================================
--  Übungsleiter-Abrechnung für alle Vereine (neutrale Version) – /handball/abrechnung-verein/
--  Tabellen/Funktionen mit Präfix "abr_" im Schema public. Braucht lehrkram-plattform sql/008_verein.sql.
--
--  - Jeder Zugang (Übungsleiter) gehört zu genau einem Verein. Die Daten sind je Verein getrennt.
--  - Verwaltet wird die Abrechnung eines Vereins von seinem Vertreter (kern.vereinsmitglied.vertreter):
--    Übungsleiter anlegen, Codes, Stundensatz, Langname und Ort für das Formular.
--  - Übungsleiter brauchen kein Konto: Code bzw. Link (ABR-XXXX-XXXX); optional einmal mit dem
--    lehrkram-Konto verknüpfen (wie bei der MTV-Version).
--  - Die IBAN wird nie gespeichert (nur beim Drucken im Browser abgefragt).
--  - Kein direkter Tabellenzugriff, alles über die Funktionen unten. Zusätzlich RLS-Regeln je Verein.
--
--  Einspielen (mehrfach ausführbar, ohne Vorarbeit):
--    docker exec -i supabase-db psql -U postgres -d postgres -v ON_ERROR_STOP=1 < abrechnung-server/verein/server/setup.sql
-- ============================================================

create extension if not exists pgcrypto with schema extensions;

-- ---------- Tabellen ----------
create table if not exists public.abr_users (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  code_hash  text not null unique,
  data       jsonb,
  updated_at timestamptz,
  last_seen  timestamptz,
  created_at timestamptz not null default now()
);
alter table public.abr_users add column if not exists verein uuid references kern.verein on delete cascade;
alter table public.abr_users add column if not exists nutzer uuid references auth.users on delete set null;
create index if not exists abr_users_verein on public.abr_users (verein);
create unique index if not exists abr_users_nutzer on public.abr_users (nutzer) where nutzer is not null;

-- Einstellungen je Verein (für das Formular): Langname, Ort, Standard-Stundensatz
create table if not exists public.abr_verein_einstellung (
  verein   uuid primary key references kern.verein on delete cascade,
  lang     text check (lang is null or length(lang) <= 120),
  ort      text check (ort is null or length(ort) <= 60),
  satz     numeric(6,2) not null default 7.50 check (satz >= 0 and satz <= 200),
  geaendert timestamptz not null default now()
);

alter table public.abr_users              enable row level security;
alter table public.abr_verein_einstellung enable row level security;
revoke all on public.abr_users, public.abr_verein_einstellung from public, anon, authenticated;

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

-- Verein, dessen Vertreter das aktuelle Konto ist (sonst null)
create or replace function public.abr_vertreter_verein() returns uuid
language sql stable security definer set search_path = '' as $$
  select m.verein from kern.vereinsmitglied m where m.nutzer = auth.uid() and m.vertreter
$$;

-- RLS je Verein (zusätzliche Absicherung; Clients haben ohnehin keinen direkten Tabellenzugriff)
drop policy if exists abr_users_verein on public.abr_users;
create policy abr_users_verein on public.abr_users for all to authenticated
  using (verein is not null and verein = public.abr_vertreter_verein())
  with check (verein is not null and verein = public.abr_vertreter_verein());
drop policy if exists abr_einstellung_verein on public.abr_verein_einstellung;
create policy abr_einstellung_verein on public.abr_verein_einstellung for all to authenticated
  using (verein = public.abr_vertreter_verein()) with check (verein = public.abr_vertreter_verein());

-- Angaben des Vereins für Seite und Formular (Name, Logos, Farben, Ort, Satz) – nur Layout, keine Daten anderer
create or replace function public.abr_verein_json(v uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('name', x.name, 'kurz', x.kurz, 'farben', x.farben,
    'logo_offiziell', x.logo_offiziell, 'logo_layout', x.logo_layout,
    'lang', e.lang, 'ort', e.ort, 'satz', coalesce(e.satz, 7.50))
  from kern.verein x left join public.abr_verein_einstellung e on e.verein = x.id
  where x.id = v
$$;

create or replace function public.abr_zugang_json(r public.abr_users) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('name', r.name, 'data', r.data, 'updated_at', r.updated_at, 'verein', public.abr_verein_json(r.verein))
$$;

-- ---------- Für Übungsleiter (mit Code) ----------
create or replace function public.abr_get(p_code text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare r abr_users;
begin
  update abr_users set last_seen = now() where code_hash = abr_hash(p_code) and verein is not null returning * into r;
  if r.id is null then raise exception 'Code ungültig'; end if;
  return abr_zugang_json(r);
end $$;

create or replace function public.abr_save(p_code text, p_data jsonb) returns timestamptz
language plpgsql security definer set search_path = public, extensions as $$
declare t timestamptz := now(); n int;
begin
  if pg_column_size(p_data) > 1000000 then raise exception 'Zu viele Daten'; end if;
  update abr_users set data = p_data, updated_at = t, last_seen = t where code_hash = abr_hash(p_code) and verein is not null;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'Code ungültig'; end if;
  return t;
end $$;

-- ---------- Für Übungsleiter mit lehrkram-Konto (einmal verknüpft, danach ohne Code) ----------
create or replace function public.abr_konto_get() returns jsonb
language plpgsql security definer set search_path = public as $$
declare r abr_users;
begin
  if auth.uid() is null then raise exception 'Nicht angemeldet'; end if;
  update abr_users set last_seen = now() where nutzer = auth.uid() and verein is not null returning * into r;
  if r.id is null then return null; end if;
  return abr_zugang_json(r);
end $$;

create or replace function public.abr_konto_save(p_data jsonb) returns timestamptz
language plpgsql security definer set search_path = public as $$
declare t timestamptz := now(); n int;
begin
  if auth.uid() is null then raise exception 'Nicht angemeldet'; end if;
  if pg_column_size(p_data) > 1000000 then raise exception 'Zu viele Daten'; end if;
  update abr_users set data = p_data, updated_at = t, last_seen = t where nutzer = auth.uid() and verein is not null;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'Kein Zugang mit diesem Konto verknüpft'; end if;
  return t;
end $$;

create or replace function public.abr_konto_verknuepfen(p_code text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare r abr_users;
begin
  if auth.uid() is null then raise exception 'Nicht angemeldet'; end if;
  select * into r from abr_users where code_hash = abr_hash(p_code) and verein is not null;
  if r.id is null then raise exception 'Code ungültig'; end if;
  if r.nutzer is not null and r.nutzer <> auth.uid() then
    raise exception 'Dieser Code ist schon mit einem anderen Konto verknüpft';
  end if;
  update abr_users set nutzer = null where nutzer = auth.uid() and id <> r.id;
  update abr_users set nutzer = auth.uid(), last_seen = now() where id = r.id returning * into r;
  return abr_zugang_json(r);
end $$;

create or replace function public.abr_konto_trennen() returns void
language sql security definer set search_path = public as $$
  update public.abr_users set nutzer = null where nutzer = auth.uid();
$$;

-- ---------- Für den Vertreter des Vereins ----------
create or replace function public.abr_admin_verein() returns uuid
language plpgsql stable security definer set search_path = public as $$
declare v uuid := abr_vertreter_verein();
begin
  if v is null then raise exception 'Nur der Vertreter eines Vereins verwaltet die Abrechnung (Konto › Mein Verein).'; end if;
  return v;
end $$;

drop function if exists public.abr_admin_list();
create function public.abr_admin_list()
returns table(id uuid, name text, created_at timestamptz, updated_at timestamptz, last_seen timestamptz, konto text)
language plpgsql security definer set search_path = public as $$
declare v uuid := abr_admin_verein();
begin
  return query select u.id, u.name, u.created_at, u.updated_at, u.last_seen, a.email::text
    from abr_users u left join auth.users a on a.id = u.nutzer where u.verein = v order by u.name;
end $$;

create or replace function public.abr_admin_create(p_name text) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare v uuid := abr_admin_verein(); c text := abr_new_code();
begin
  if length(btrim(coalesce(p_name, ''))) not between 1 and 80 then raise exception 'Bitte einen Namen (höchstens 80 Zeichen).'; end if;
  if (select count(*) from abr_users where verein = v) >= 300 then raise exception 'Zu viele Zugänge.'; end if;
  insert into abr_users(name, code_hash, verein) values (btrim(p_name), abr_hash(c), v);
  return c;
end $$;

create or replace function public.abr_admin_newcode(p_id uuid) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare v uuid := abr_admin_verein(); c text := abr_new_code(); n int;
begin
  update abr_users set code_hash = abr_hash(c) where id = p_id and verein = v;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'Zugang nicht gefunden'; end if;
  return c;
end $$;

create or replace function public.abr_admin_rename(p_id uuid, p_name text) returns void
language plpgsql security definer set search_path = public as $$
declare v uuid := abr_admin_verein();
begin
  if length(btrim(coalesce(p_name, ''))) not between 1 and 80 then raise exception 'Bitte einen Namen (höchstens 80 Zeichen).'; end if;
  update abr_users set name = btrim(p_name) where id = p_id and verein = v;
end $$;

create or replace function public.abr_admin_delete(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v uuid := abr_admin_verein();
begin
  delete from abr_users where id = p_id and verein = v;
end $$;

-- Einstellungen des eigenen Vereins lesen / ändern (Langname, Ort, Standard-Stundensatz)
create or replace function public.abr_admin_einstellung() returns jsonb
language plpgsql security definer set search_path = public as $$
declare v uuid := abr_admin_verein();
begin
  return abr_verein_json(v);
end $$;

create or replace function public.abr_admin_einstellung_setzen(p_lang text, p_ort text, p_satz numeric) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v uuid := abr_admin_verein();
begin
  insert into abr_verein_einstellung(verein, lang, ort, satz, geaendert)
  values (v, nullif(btrim(coalesce(p_lang, '')), ''), nullif(btrim(coalesce(p_ort, '')), ''), coalesce(p_satz, 7.50), now())
  on conflict (verein) do update set lang = excluded.lang, ort = excluded.ort, satz = excluded.satz, geaendert = now();
  return abr_verein_json(v);
end $$;

-- ---------- Rechte ----------
revoke all on function public.abr_hash(text), public.abr_new_code(), public.abr_vertreter_verein(), public.abr_verein_json(uuid),
  public.abr_zugang_json(public.abr_users), public.abr_admin_verein() from public, anon, authenticated;
grant execute on function public.abr_vertreter_verein() to authenticated;      -- für die RLS-Regeln
revoke all on function public.abr_get(text), public.abr_save(text, jsonb),
  public.abr_konto_get(), public.abr_konto_save(jsonb), public.abr_konto_verknuepfen(text), public.abr_konto_trennen(),
  public.abr_admin_list(), public.abr_admin_create(text), public.abr_admin_newcode(uuid), public.abr_admin_rename(uuid, text),
  public.abr_admin_delete(uuid), public.abr_admin_einstellung(), public.abr_admin_einstellung_setzen(text, text, numeric)
  from public, anon, authenticated;
grant execute on function public.abr_get(text), public.abr_save(text, jsonb) to anon, authenticated;
grant execute on function public.abr_konto_get(), public.abr_konto_save(jsonb), public.abr_konto_verknuepfen(text), public.abr_konto_trennen(),
  public.abr_admin_list(), public.abr_admin_create(text), public.abr_admin_newcode(uuid), public.abr_admin_rename(uuid, text),
  public.abr_admin_delete(uuid), public.abr_admin_einstellung(), public.abr_admin_einstellung_setzen(text, text, numeric)
  to authenticated;

notify pgrst, 'reload schema';
