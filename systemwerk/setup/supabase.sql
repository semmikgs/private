-- ============================================================
--  Systemwerk – Datenbank (Code-Login, Fortschritt, Kolonie)
--  Einmal komplett im SQL-Editor von Supabase ausführen –
--  im selben Projekt wie das Zahlenwerk.
--
--  Danach zwingend: Project Settings → API → Exposed schemas
--  um "systemwerk" ergänzen. Sonst antwortet die Datenbank nicht.
-- ============================================================

create schema if not exists systemwerk;
grant usage on schema systemwerk to anon, authenticated, service_role;

-- ------------------------------------------------------------
-- 1) Profile – keine Klarnamen, nur Codes
-- ------------------------------------------------------------
create table if not exists systemwerk.profil (
  id       uuid primary key references auth.users on delete cascade,
  code     text unique,                      -- nur Schüler
  klasse   text not null default '',
  rolle    text not null default 'schueler', -- schueler | lehrer
  aktiv    boolean not null default true,
  erstellt timestamptz not null default now()
);
create index if not exists sw_profil_klasse_idx on systemwerk.profil (klasse, rolle);

-- ------------------------------------------------------------
-- 2) Bestes Ergebnis je Level, mit Programm
--    programm: Blockly-Zustand je Gerät { "D1": {...}, "A1": {...} }
-- ------------------------------------------------------------
create table if not exists systemwerk.loesung (
  nutzer      uuid not null references auth.users on delete cascade,
  level       text not null,
  sterne      integer not null default 0,
  takte       integer,
  bloecke     integer,
  programm    jsonb,
  bau         jsonb,
  geloest     timestamptz not null default now(),
  aktualisiert timestamptz not null default now(),
  primary key (nutzer, level)
);

-- ------------------------------------------------------------
-- 3) Jeder Versuch (Start bis Ende) – für Versuche und Fehlerhäufigkeit
-- ------------------------------------------------------------
create table if not exists systemwerk.versuch (
  id       bigserial primary key,
  nutzer   uuid not null references auth.users on delete cascade,
  level    text not null,
  geschafft boolean not null,
  meldung  text,
  testkarte integer,
  takte    integer,
  bloecke  integer,
  erstellt timestamptz not null default now()
);
create index if not exists sw_versuch_nutzer_idx on systemwerk.versuch (nutzer, erstellt desc);
create index if not exists sw_versuch_level_idx  on systemwerk.versuch (level);

-- ------------------------------------------------------------
-- 4) Mars-Kolonie: Stand und Spielstand (geräteübergreifend)
-- ------------------------------------------------------------
create table if not exists systemwerk.kolonie (
  nutzer       uuid primary key references auth.users on delete cascade,
  modus        text,
  schwierigkeit text,
  kapitel      integer,
  sol          integer,
  crew         integer,
  ziele        integer,
  ziele_gesamt integer,
  forschung    integer,
  objekte      integer,
  spielstand   jsonb,
  aktualisiert timestamptz not null default now()
);

-- ------------------------------------------------------------
-- 5) Hilfsfunktion und Zugriffsregeln
-- ------------------------------------------------------------
create or replace function systemwerk.ist_lehrer() returns boolean
language sql stable security definer set search_path = systemwerk, public as $$
  select exists (select 1 from systemwerk.profil where id = auth.uid() and rolle = 'lehrer');
$$;

alter table systemwerk.profil  enable row level security;
alter table systemwerk.loesung enable row level security;
alter table systemwerk.versuch enable row level security;
alter table systemwerk.kolonie enable row level security;

drop policy if exists profil_lesen on systemwerk.profil;
create policy profil_lesen on systemwerk.profil for select using (id = auth.uid() or systemwerk.ist_lehrer());
drop policy if exists profil_lehrer on systemwerk.profil;
create policy profil_lehrer on systemwerk.profil for update using (systemwerk.ist_lehrer()) with check (systemwerk.ist_lehrer());

drop policy if exists loesung_lesen on systemwerk.loesung;
create policy loesung_lesen on systemwerk.loesung for select using (nutzer = auth.uid() or systemwerk.ist_lehrer());
drop policy if exists loesung_pflegen on systemwerk.loesung;
create policy loesung_pflegen on systemwerk.loesung for all using (nutzer = auth.uid()) with check (nutzer = auth.uid());
drop policy if exists loesung_lehrer on systemwerk.loesung;
create policy loesung_lehrer on systemwerk.loesung for delete using (systemwerk.ist_lehrer());

drop policy if exists versuch_lesen on systemwerk.versuch;
create policy versuch_lesen on systemwerk.versuch for select using (nutzer = auth.uid() or systemwerk.ist_lehrer());
drop policy if exists versuch_schreiben on systemwerk.versuch;
create policy versuch_schreiben on systemwerk.versuch for insert with check (nutzer = auth.uid());
drop policy if exists versuch_lehrer on systemwerk.versuch;
create policy versuch_lehrer on systemwerk.versuch for delete using (systemwerk.ist_lehrer());

drop policy if exists kolonie_lesen on systemwerk.kolonie;
create policy kolonie_lesen on systemwerk.kolonie for select using (nutzer = auth.uid() or systemwerk.ist_lehrer());
drop policy if exists kolonie_pflegen on systemwerk.kolonie;
create policy kolonie_pflegen on systemwerk.kolonie for all using (nutzer = auth.uid()) with check (nutzer = auth.uid());
drop policy if exists kolonie_lehrer on systemwerk.kolonie;
create policy kolonie_lehrer on systemwerk.kolonie for delete using (systemwerk.ist_lehrer());

grant select, insert, update, delete on all tables    in schema systemwerk to authenticated, service_role;
grant usage,  select                 on all sequences in schema systemwerk to authenticated, service_role;
alter default privileges in schema systemwerk grant select, insert, update, delete on tables to authenticated, service_role;
alter default privileges in schema systemwerk grant usage, select on sequences to authenticated, service_role;

-- ------------------------------------------------------------
-- 6) Lehrerkonto übernehmen
--    Wer im Zahlenwerk Lehrkraft ist, wird es hier auch:
-- ------------------------------------------------------------
insert into systemwerk.profil (id, rolle, klasse)
select id, 'lehrer', '' from zahlenwerk.profil where rolle = 'lehrer'
on conflict (id) do update set rolle = 'lehrer';

-- Alternativ von Hand (E-Mail anpassen):
-- insert into systemwerk.profil (id, rolle, klasse)
-- select id, 'lehrer', '' from auth.users where email = 'deine@schule.de'
-- on conflict (id) do update set rolle = 'lehrer';
