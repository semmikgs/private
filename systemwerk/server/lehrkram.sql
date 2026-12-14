-- ============================================================
--  Systemwerk auf der lehrkram-Plattform (selbst gehostet)
--
--  Voraussetzung: Schema "kern" der lehrkram-Plattform ist eingespielt.
--  Konten, Lerngruppen, Namen und Codes verwaltet "kern" (/konto/).
--  Hier liegen nur die Ergebnisse. Zugriff:
--    Schüler:   nur eigene Zeilen, schreiben nur mit aktivem Zugang
--    Lehrkraft: Zeilen der Zugänge in eigenen Lerngruppen
--
--  Danach "systemwerk" in PGRST_DB_SCHEMAS (.env) eintragen.
-- ============================================================

create schema if not exists systemwerk;
grant usage on schema systemwerk to authenticated, service_role;

-- Bestes Ergebnis je Level, mit Programm
create table if not exists systemwerk.loesung (
  nutzer       uuid not null references auth.users on delete cascade,
  level        text not null,
  sterne       integer not null default 0,
  takte        integer,
  bloecke      integer,
  programm     jsonb,
  bau          jsonb,
  geloest      timestamptz not null default now(),
  aktualisiert timestamptz not null default now(),
  primary key (nutzer, level)
);

-- Jeder Versuch
create table if not exists systemwerk.versuch (
  id        bigserial primary key,
  nutzer    uuid not null references auth.users on delete cascade,
  level     text not null,
  geschafft boolean not null,
  meldung   text,
  testkarte integer,
  takte     integer,
  bloecke   integer,
  erstellt  timestamptz not null default now()
);
create index if not exists sw_versuch_nutzer_idx on systemwerk.versuch (nutzer, erstellt desc);
create index if not exists sw_versuch_level_idx  on systemwerk.versuch (level);

-- Mars-Kolonie
create table if not exists systemwerk.kolonie (
  nutzer        uuid primary key references auth.users on delete cascade,
  modus         text,
  schwierigkeit text,
  kapitel       integer,
  sol           integer,
  crew          integer,
  ziele         integer,
  ziele_gesamt  integer,
  forschung     integer,
  objekte       integer,
  spielstand    jsonb,
  aktualisiert  timestamptz not null default now()
);

alter table systemwerk.loesung enable row level security;
alter table systemwerk.versuch enable row level security;
alter table systemwerk.kolonie enable row level security;

-- Lesen: selbst oder Lehrkraft der eigenen Gruppe
drop policy if exists loesung_lesen on systemwerk.loesung;
create policy loesung_lesen on systemwerk.loesung for select using (nutzer = auth.uid() or kern.ist_lehrkraft_fuer(nutzer));
drop policy if exists versuch_lesen on systemwerk.versuch;
create policy versuch_lesen on systemwerk.versuch for select using (nutzer = auth.uid() or kern.ist_lehrkraft_fuer(nutzer));
drop policy if exists kolonie_lesen on systemwerk.kolonie;
create policy kolonie_lesen on systemwerk.kolonie for select using (nutzer = auth.uid() or kern.ist_lehrkraft_fuer(nutzer));

-- Schreiben: nur der Schüler selbst, nur mit aktivem Systemwerk-Zugang
drop policy if exists loesung_neu on systemwerk.loesung;
create policy loesung_neu on systemwerk.loesung for insert with check (nutzer = auth.uid() and kern.zugang_aktiv('systemwerk'));
drop policy if exists loesung_aendern on systemwerk.loesung;
create policy loesung_aendern on systemwerk.loesung for update
  using (nutzer = auth.uid() and kern.zugang_aktiv('systemwerk'))
  with check (nutzer = auth.uid() and kern.zugang_aktiv('systemwerk'));
drop policy if exists versuch_neu on systemwerk.versuch;
create policy versuch_neu on systemwerk.versuch for insert with check (nutzer = auth.uid() and kern.zugang_aktiv('systemwerk'));
drop policy if exists kolonie_neu on systemwerk.kolonie;
create policy kolonie_neu on systemwerk.kolonie for insert with check (nutzer = auth.uid() and kern.zugang_aktiv('systemwerk'));
drop policy if exists kolonie_aendern on systemwerk.kolonie;
create policy kolonie_aendern on systemwerk.kolonie for update
  using (nutzer = auth.uid() and kern.zugang_aktiv('systemwerk'))
  with check (nutzer = auth.uid() and kern.zugang_aktiv('systemwerk'));

-- Löschen: Lehrkraft der eigenen Gruppe (z. B. Ergebnisse zurücksetzen)
drop policy if exists loesung_loeschen on systemwerk.loesung;
create policy loesung_loeschen on systemwerk.loesung for delete using (kern.ist_lehrkraft_fuer(nutzer));
drop policy if exists versuch_loeschen on systemwerk.versuch;
create policy versuch_loeschen on systemwerk.versuch for delete using (kern.ist_lehrkraft_fuer(nutzer));
drop policy if exists kolonie_loeschen on systemwerk.kolonie;
create policy kolonie_loeschen on systemwerk.kolonie for delete using (kern.ist_lehrkraft_fuer(nutzer));

revoke all on all tables in schema systemwerk from anon;
grant select, insert, update, delete on all tables    in schema systemwerk to authenticated, service_role;
grant usage, select                  on all sequences in schema systemwerk to authenticated, service_role;

-- ------------------------------------------------------------
-- Einstellungen je Lerngruppe (seit 2026-12-14)
--   kolonie: Mars-Kolonie für die Schüler dieser Gruppe freigegeben?
--   Keine Zeile = gesperrt. Ohne Code (offline) bleibt die Kolonie offen.
-- ------------------------------------------------------------
create table if not exists systemwerk.gruppe (
  lerngruppe  uuid primary key references kern.lerngruppe on delete cascade,
  kolonie     boolean not null default false,
  geaendert   timestamptz not null default now()
);
alter table systemwerk.gruppe enable row level security;

-- Nur die Lehrkraft der eigenen Lerngruppe liest und ändert
drop policy if exists gruppe_lesen on systemwerk.gruppe;
create policy gruppe_lesen on systemwerk.gruppe for select using (kern.meine_gruppe(lerngruppe));
drop policy if exists gruppe_neu on systemwerk.gruppe;
create policy gruppe_neu on systemwerk.gruppe for insert with check (kern.meine_gruppe(lerngruppe));
drop policy if exists gruppe_aendern on systemwerk.gruppe;
create policy gruppe_aendern on systemwerk.gruppe for update
  using (kern.meine_gruppe(lerngruppe)) with check (kern.meine_gruppe(lerngruppe));
drop policy if exists gruppe_loeschen on systemwerk.gruppe;
create policy gruppe_loeschen on systemwerk.gruppe for delete using (kern.meine_gruppe(lerngruppe));

revoke all on systemwerk.gruppe from anon;
grant select, insert, update, delete on systemwerk.gruppe to authenticated, service_role;

-- Für Schüler (Code-Konto): Ist die Mars-Kolonie für meine Lerngruppe freigegeben?
create or replace function systemwerk.kolonie_frei() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select g.kolonie
      from kern.zugang z
      join kern.mitglied m on m.id = z.mitglied
      left join systemwerk.gruppe g on g.lerngruppe = m.gruppe
     where z.id = auth.uid() and z.tool = 'systemwerk' and z.aktiv
     limit 1), false);
$$;
revoke all on function systemwerk.kolonie_frei() from public, anon;
grant execute on function systemwerk.kolonie_frei() to authenticated, service_role;
