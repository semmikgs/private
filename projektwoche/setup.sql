-- =====================================================================
-- PROJEKTWOCHE · KOMPLETTES DATENBANK-SETUP (Supabase)
-- =====================================================================
-- Legt alles an, was index.html (Buchungsseite) und admin.html (Admin)
-- brauchen: Tabellen, Row Level Security, Funktionen und Rechte.
--
-- AUSFÜHREN
--   Supabase → SQL Editor → New query → diese Datei komplett einfügen → Run.
--   Das Skript darf beliebig oft laufen. Vorhandene Daten bleiben erhalten,
--   alle Funktionen werden neu angelegt, die Rechte neu gesetzt.
--
-- ADMIN-PASSWORT (Startwert)
--   Beim ersten Lauf bekommt der Benutzer "admin" ein zufälliges, unbekanntes
--   Passwort. Ein Login ist damit erst möglich, wenn du den Startwert setzt.
--   Dazu EINMALIG in einer NEUEN Abfrage (nicht speichern!) ausführen:
--
--     update pw_settings
--     set admin_pw_hash = extensions.crypt('DEIN-STARTPASSWORT', extensions.gen_salt('bf'))
--     where id = 1;
--
--   Danach im Admin unter Einstellungen → Admin-Passwort ein eigenes Passwort
--   (mind. 8 Zeichen) vergeben. Ein erneuter Lauf dieses Skripts ändert das
--   Passwort nicht.
--
-- STARTZUSTAND
--   Buchungsseite zeigt die Infoseite (Buchung geschlossen). Im Admin unter
--   Einstellungen → „Was zeigt die Buchungsseite?“ auf „Planung offen“ stellen.
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;


-- =====================================================================
-- 1 · TABELLEN
-- =====================================================================

-- Einstellungen (genau eine Zeile, nicht öffentlich lesbar)
create table if not exists pw_settings (
  id              int primary key default 1 check (id = 1),
  admin_user      text not null default 'admin',
  admin_pw_hash   text not null,
  woche_start     date
);
alter table pw_settings add column if not exists buchung_offen   boolean not null default false;
alter table pw_settings add column if not exists aenderung_offen boolean not null default true;
alter table pw_settings add column if not exists plan_sichtbar   boolean not null default false;
alter table pw_settings add column if not exists woche_laeuft    boolean not null default false;
alter table pw_settings add column if not exists tagesziele      int[]   not null default '{0,0,0,0,0}';
alter table pw_settings add column if not exists voll_stunden    numeric(5,2) not null default 25.5;
alter table pw_settings add column if not exists pw_stunden      numeric(5,2) not null default 25;

-- zufälliges Startpasswort, nur beim ersten Lauf (siehe Kommentar oben)
insert into pw_settings (id, admin_user, admin_pw_hash)
values (1, 'admin', extensions.crypt(encode(extensions.gen_random_bytes(24), 'hex'), extensions.gen_salt('bf')))
on conflict (id) do nothing;

-- Räume: Trakt und Etage werden aus der vierstelligen Nummer berechnet
create table if not exists pw_rooms (
  nummer         text primary key,
  beschreibung   text,
  trakt          int generated always as (case when nummer ~ '^[0-9]{4}$' then substr(nummer, 1, 1)::int end) stored,
  etage          int generated always as (case when nummer ~ '^[0-9]{4}$' then substr(nummer, 2, 1)::int end) stored,
  versteckt      boolean not null default false,
  ist_exkursion  boolean not null default false
);
insert into pw_rooms (nummer, beschreibung, ist_exkursion)
values ('EXK', 'Exkursion', true)
on conflict (nummer) do nothing;

-- Raumgruppen (z. B. „Fachräume Naturwissenschaften“)
create table if not exists pw_groups (
  id    bigint generated always as identity primary key,
  name  text not null unique
);

create table if not exists pw_room_groups (
  room      text   not null references pw_rooms(nummer) on delete cascade on update cascade,
  group_id  bigint not null references pw_groups(id) on delete cascade,
  primary key (room, group_id)
);

-- Projekte
create table if not exists pw_projects (
  id           bigint generated always as identity primary key,
  thema        text not null,
  kuerzel      text not null check (char_length(kuerzel) between 2 and 5),
  name         text not null,
  mitwirkende  text,
  klasse_von   int  not null default 5  check (klasse_von between 5 and 13),
  klasse_bis   int  not null default 12 check (klasse_bis between 5 and 13),
  created_at   timestamptz not null default now(),
  check (klasse_von <= klasse_bis)
);
alter table pw_projects add column if not exists kosten       numeric(5,2) not null default 0 check (kosten >= 0 and kosten <= 5);
alter table pw_projects add column if not exists kosten_info  text;
alter table pw_projects add column if not exists beschreibung text check (char_length(beschreibung) <= 300);

-- Änderungscodes (nur als Hash, nicht öffentlich lesbar)
create table if not exists pw_project_codes (
  project_id  bigint primary key references pw_projects(id) on delete cascade,
  code_hash   text not null
);

-- Buchungen: ein Eintrag pro Projekt und Tag (Tag 1 = Montag)
create table if not exists pw_bookings (
  id          bigint generated always as identity primary key,
  project_id  bigint not null references pw_projects(id) on delete cascade,
  room        text   not null references pw_rooms(nummer) on update cascade,
  tag         int    not null check (tag between 1 and 5),
  std_von     int    not null default 2 check (std_von between 1 and 6),
  std_bis     int    not null default 6 check (std_bis between 1 and 6),
  ort         text,                                -- Ziel bei Exkursion
  krank       boolean not null default false,
  vertretung  text,
  check (std_von <= std_bis)
);
alter table pw_bookings add column if not exists voll    boolean not null default false;
alter table pw_bookings add column if not exists voll_um timestamptz;
create index if not exists pw_bookings_project_idx  on pw_bookings (project_id);
create index if not exists pw_bookings_room_tag_idx on pw_bookings (room, tag);

-- Abwesende Kollegen pro Tag (nur Admin)
create table if not exists pw_absences (
  tag     int primary key check (tag between 1 and 5),
  anzahl  int not null default 0 check (anzahl >= 0),
  notiz   text
);

-- Lehrkräfte für Ist/Soll und Vertretungsvorschläge (nur Admin)
create table if not exists pw_teachers (
  kkey      text primary key,        -- Kürzel klein = eindeutiger Schlüssel
  kuerzel   text not null,           -- Schreibweise wie eingegeben
  vorname   text,
  nachname  text,
  stunden   numeric(5,2) check (stunden is null or (stunden >= 0 and stunden <= 40))
);


-- =====================================================================
-- 2 · ROW LEVEL SECURITY
--     Öffentlich lesbar: Räume, Gruppen, Zuordnungen, Projekte, Buchungen.
--     Geschrieben wird nur über die Funktionen unten.
--     Ohne Regel (nicht lesbar): Einstellungen, Codes, Abwesende, Lehrkräfte.
-- =====================================================================

alter table pw_settings      enable row level security;
alter table pw_rooms         enable row level security;
alter table pw_groups        enable row level security;
alter table pw_room_groups   enable row level security;
alter table pw_projects      enable row level security;
alter table pw_project_codes enable row level security;
alter table pw_bookings      enable row level security;
alter table pw_absences      enable row level security;
alter table pw_teachers      enable row level security;

drop policy if exists "lesen" on pw_rooms;
drop policy if exists "lesen" on pw_groups;
drop policy if exists "lesen" on pw_room_groups;
drop policy if exists "lesen" on pw_projects;
drop policy if exists "lesen" on pw_bookings;

create policy "lesen" on pw_rooms       for select to anon, authenticated using (true);
create policy "lesen" on pw_groups      for select to anon, authenticated using (true);
create policy "lesen" on pw_room_groups for select to anon, authenticated using (true);
create policy "lesen" on pw_projects    for select to anon, authenticated using (true);
create policy "lesen" on pw_bookings    for select to anon, authenticated using (true);


-- =====================================================================
-- 3 · FUNKTIONEN
--     Alle bisherigen pw_-Funktionen werden zuerst entfernt, damit auch
--     ältere Fassungen mit anderen Parametern sauber ersetzt werden.
-- =====================================================================

do $$
declare f regprocedure;
begin
  for f in
    select p.oid::regprocedure
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname like 'pw\_%'
  loop
    execute 'drop function if exists ' || f;
  end loop;
end $$;


-- ---------- interne Hilfsfunktionen (nicht von außen aufrufbar) ----------

create or replace function pw_require_admin(p_pw text) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  if p_pw is null or not exists (
    select 1 from pw_settings where id = 1 and admin_pw_hash = extensions.crypt(p_pw, admin_pw_hash)
  ) then
    raise exception 'Kein Admin-Zugriff';
  end if;
end $$;

create or replace function pw_room_free(p_room text, p_tag int, p_von int, p_bis int, p_ignore_id bigint default null)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select ist_exkursion from pw_rooms where nummer = p_room), false)
      or not exists (select 1 from pw_bookings x
                     where x.room = p_room and x.tag = p_tag
                       and x.std_von <= p_bis and x.std_bis >= p_von
                       and (p_ignore_id is null or x.id <> p_ignore_id));
$$;

create or replace function pw_check_code(p_id bigint, p_code text) returns boolean
language sql stable security definer set search_path = public, extensions as $$
  select coalesce(p_code, '') <> '' and exists (
    select 1 from pw_project_codes
    where project_id = p_id and code_hash = extensions.crypt(upper(btrim(p_code)), code_hash));
$$;

-- prüft eine einzelne Buchung, wirft bei Fehlern eine verständliche Meldung
create or replace function pw_pruefe_buchung(p_room text, p_tag int, p_von int, p_bis int,
  p_ort text, p_ignore_id bigint default null) returns void
language plpgsql security definer set search_path = public as $$
declare v_exk boolean;
begin
  if p_tag is null or p_tag not between 1 and 5 then
    raise exception 'Ungültiger Tag';
  end if;
  if p_von is null or p_bis is null or p_von not between 1 and 6 or p_bis not between 1 and 6 or p_von > p_bis then
    raise exception 'Ungültige Stunden';
  end if;
  select ist_exkursion into v_exk from pw_rooms where nummer = p_room;
  if not found then
    raise exception 'Raum % gibt es nicht', p_room;
  end if;
  if v_exk and coalesce(btrim(p_ort), '') = '' then
    raise exception 'Bei einer Exkursion fehlt das Ziel';
  end if;
  if not pw_room_free(p_room, p_tag, p_von, p_bis, p_ignore_id) then
    raise exception 'Raum % ist an Tag % bereits belegt', p_room, p_tag;
  end if;
end $$;

-- prüft die Projektangaben
create or replace function pw_pruefe_projekt(p_thema text, p_kuerzel text, p_name text,
  p_kosten numeric, p_beschreibung text, p_klasse_von int, p_klasse_bis int) returns void
language plpgsql immutable as $$
begin
  if coalesce(btrim(p_thema), '') = '' or coalesce(btrim(p_kuerzel), '') = '' or coalesce(btrim(p_name), '') = '' then
    raise exception 'Thema, Kürzel und Name sind Pflichtfelder';
  end if;
  if char_length(btrim(p_kuerzel)) not between 2 and 5 then
    raise exception 'Das Kürzel muss 2 bis 5 Zeichen haben';
  end if;
  if coalesce(p_kosten, 0) < 0 or coalesce(p_kosten, 0) > 5 then
    raise exception 'Die Kosten dürfen höchstens 5 € pro Schüler betragen';
  end if;
  if char_length(coalesce(p_beschreibung, '')) > 300 then
    raise exception 'Die Kurzbeschreibung darf höchstens 300 Zeichen haben';
  end if;
  if coalesce(p_klasse_von, 5) not between 5 and 13 or coalesce(p_klasse_bis, 12) not between 5 and 13
     or coalesce(p_klasse_von, 5) > coalesce(p_klasse_bis, 12) then
    raise exception 'Ungültige Klassenstufen';
  end if;
end $$;

-- legt die Buchungen eines Projekts aus einer JSON-Liste an
-- [{"room":"3105","tag":1,"std_von":2,"std_bis":6,"ort":null}, ...]
create or replace function pw_buchungen_anlegen(p_pid bigint, p_buchungen jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare b jsonb; v_von int; v_bis int; v_tag int;
begin
  if p_buchungen is null or jsonb_typeof(p_buchungen) <> 'array' or jsonb_array_length(p_buchungen) = 0 then
    raise exception 'Bitte mindestens einen Tag wählen';
  end if;
  for b in select * from jsonb_array_elements(p_buchungen) loop
    v_tag := (b->>'tag')::int;
    v_von := coalesce((b->>'std_von')::int, 2);
    v_bis := coalesce((b->>'std_bis')::int, 6);
    perform pw_pruefe_buchung(b->>'room', v_tag, v_von, v_bis, b->>'ort');
    insert into pw_bookings (project_id, room, tag, std_von, std_bis, ort)
    values (p_pid, b->>'room', v_tag, v_von, v_bis, nullif(btrim(b->>'ort'), ''));
  end loop;
end $$;

create or replace function pw_neuer_code(p_pid bigint) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare v_code text := upper(encode(extensions.gen_random_bytes(3), 'hex'));
begin
  insert into pw_project_codes (project_id, code_hash)
  values (p_pid, extensions.crypt(v_code, extensions.gen_salt('bf')))
  on conflict (project_id) do update set code_hash = excluded.code_hash;
  return v_code;
end $$;


-- ---------- öffentlich: Status ----------

create or replace function pw_get_status() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object('woche_start',     woche_start,
                           'buchung_offen',   buchung_offen,
                           'aenderung_offen', aenderung_offen,
                           'plan_sichtbar',   plan_sichtbar,
                           'woche_laeuft',    woche_laeuft,
                           'tagesziele',      tagesziele)
  from pw_settings where id = 1;
$$;


-- ---------- öffentlich: Buchungsseite ----------

-- neues Projekt buchen; gibt den Änderungscode zurück (oder null)
create or replace function pw_book(
  p_thema text, p_kuerzel text, p_name text, p_mitwirkende text,
  p_klasse_von int, p_klasse_bis int, p_buchungen jsonb, p_code_gewuenscht boolean default false,
  p_kosten numeric default 0, p_kosten_info text default null, p_beschreibung text default null
) returns text
language plpgsql security definer set search_path = public as $$
declare v_pid bigint; v_code text;
begin
  if not coalesce((select buchung_offen from pw_settings where id = 1), false) then
    raise exception 'Die Buchungsphase ist beendet';
  end if;
  perform pw_pruefe_projekt(p_thema, p_kuerzel, p_name, p_kosten, p_beschreibung, p_klasse_von, p_klasse_bis);

  lock table pw_bookings in share row exclusive mode;

  insert into pw_projects (thema, kuerzel, name, mitwirkende, klasse_von, klasse_bis, kosten, kosten_info, beschreibung)
  values (btrim(p_thema), btrim(p_kuerzel), btrim(p_name), nullif(btrim(p_mitwirkende), ''),
          coalesce(p_klasse_von, 5), coalesce(p_klasse_bis, 12), coalesce(p_kosten, 0),
          nullif(btrim(p_kosten_info), ''), nullif(btrim(p_beschreibung), ''))
  returning id into v_pid;

  perform pw_buchungen_anlegen(v_pid, p_buchungen);

  if coalesce(p_code_gewuenscht, false) then
    v_code := pw_neuer_code(v_pid);
  end if;
  return v_code;
end $$;

-- Projekt-ID zu einem Änderungscode suchen
create or replace function pw_find_by_code(p_code text) returns bigint
language plpgsql stable security definer set search_path = public, extensions as $$
begin
  if not coalesce((select aenderung_offen from pw_settings where id = 1), false) then
    raise exception 'Änderungen per Code sind deaktiviert';
  end if;
  if coalesce(btrim(p_code), '') = '' then
    return null;
  end if;
  return (select project_id from pw_project_codes
          where code_hash = extensions.crypt(upper(btrim(p_code)), code_hash)
          limit 1);
end $$;

-- Projekt per Code ändern (Krank-/Voll-Angaben eines Tages bleiben erhalten)
create or replace function pw_project_update(
  p_id bigint, p_code text, p_thema text, p_kuerzel text, p_name text, p_mitwirkende text,
  p_klasse_von int, p_klasse_bis int, p_buchungen jsonb,
  p_kosten numeric default 0, p_kosten_info text default null, p_beschreibung text default null
) returns void
language plpgsql security definer set search_path = public as $$
declare v_alt jsonb;
begin
  if not coalesce((select aenderung_offen from pw_settings where id = 1), false) then
    raise exception 'Änderungen per Code sind deaktiviert';
  end if;
  if not pw_check_code(p_id, p_code) then
    raise exception 'Änderungscode falsch';
  end if;
  perform pw_pruefe_projekt(p_thema, p_kuerzel, p_name, p_kosten, p_beschreibung, p_klasse_von, p_klasse_bis);

  lock table pw_bookings in share row exclusive mode;

  update pw_projects
  set thema = btrim(p_thema), kuerzel = btrim(p_kuerzel), name = btrim(p_name),
      mitwirkende = nullif(btrim(p_mitwirkende), ''),
      klasse_von = coalesce(p_klasse_von, klasse_von), klasse_bis = coalesce(p_klasse_bis, klasse_bis),
      kosten = coalesce(p_kosten, 0), kosten_info = nullif(btrim(p_kosten_info), ''),
      beschreibung = nullif(btrim(p_beschreibung), '')
  where id = p_id;

  select coalesce(jsonb_agg(jsonb_build_object('tag', tag, 'krank', krank, 'vertretung', vertretung,
                                               'voll', voll, 'voll_um', voll_um)), '[]'::jsonb)
  into v_alt from pw_bookings where project_id = p_id;

  delete from pw_bookings where project_id = p_id;
  perform pw_buchungen_anlegen(p_id, p_buchungen);

  update pw_bookings b
  set krank = a.krank, vertretung = a.vertretung, voll = a.voll, voll_um = a.voll_um
  from jsonb_to_recordset(v_alt) as a(tag int, krank boolean, vertretung text, voll boolean, voll_um timestamptz)
  where b.project_id = p_id and b.tag = a.tag;
end $$;

-- Projekt per Code löschen
create or replace function pw_project_delete(p_id bigint, p_code text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not coalesce((select aenderung_offen from pw_settings where id = 1), false) then
    raise exception 'Änderungen per Code sind deaktiviert';
  end if;
  if not pw_check_code(p_id, p_code) then
    raise exception 'Änderungscode falsch';
  end if;
  delete from pw_projects where id = p_id;
end $$;

-- „Projekt voll“ melden – nur solange die Projektwoche läuft
create or replace function pw_set_voll(p_booking bigint, p_voll boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not coalesce((select woche_laeuft from pw_settings where id = 1), false) then
    raise exception 'Belegungsmeldungen sind gerade nicht freigeschaltet';
  end if;
  update pw_bookings
  set voll = coalesce(p_voll, false), voll_um = case when p_voll then now() end
  where id = p_booking;
end $$;


-- ---------- Admin: Anmeldung und Einstellungen ----------

create or replace function pw_admin_login(p_user text, p_pw text) returns boolean
language sql stable security definer set search_path = public, extensions as $$
  select exists (select 1 from pw_settings
                 where id = 1 and lower(admin_user) = lower(btrim(coalesce(p_user, '')))
                   and p_pw is not null and admin_pw_hash = extensions.crypt(p_pw, admin_pw_hash));
$$;

create or replace function pw_admin_set_password(p_pw text, p_neu text) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform pw_require_admin(p_pw);
  if char_length(coalesce(p_neu, '')) < 8 then
    raise exception 'Passwort zu kurz (mind. 8 Zeichen)';
  end if;
  update pw_settings set admin_pw_hash = extensions.crypt(p_neu, extensions.gen_salt('bf')) where id = 1;
end $$;

-- Montag der Projektwoche (leer = kein Datum)
create or replace function pw_admin_set_woche(p_pw text, p_montag text) returns void
language plpgsql security definer set search_path = public as $$
declare v_tag date := nullif(btrim(coalesce(p_montag, '')), '')::date;
begin
  perform pw_require_admin(p_pw);
  if v_tag is not null and extract(isodow from v_tag) <> 1 then
    raise exception 'Das Datum muss ein Montag sein';
  end if;
  update pw_settings set woche_start = v_tag where id = 1;
end $$;

create or replace function pw_admin_set_ziele(p_pw text, p_ziele int[]) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform pw_require_admin(p_pw);
  if coalesce(array_length(p_ziele, 1), 0) <> 5 then
    raise exception 'Es werden genau 5 Tagesziele erwartet';
  end if;
  update pw_settings
  set tagesziele = (select array_agg(greatest(coalesce(z, 0), 0) order by i)
                    from unnest(p_ziele) with ordinality as u(z, i))
  where id = 1;
end $$;

-- Modus der Buchungsseite: Infoseite / Planung offen / Projektplan / Projektwoche läuft
create or replace function pw_admin_set_phasen(p_pw text, p_buchung boolean, p_aenderung boolean,
  p_plan boolean default false, p_laeuft boolean default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform pw_require_admin(p_pw);
  update pw_settings
  set buchung_offen   = coalesce(p_buchung, false),
      aenderung_offen = coalesce(p_aenderung, false),
      plan_sichtbar   = coalesce(p_plan, false),
      woche_laeuft    = coalesce(p_laeuft, woche_laeuft)
  where id = 1;
end $$;


-- ---------- Admin: Abwesende ----------

create or replace function pw_admin_get_abwesend(p_pw text) returns json
language plpgsql stable security definer set search_path = public as $$
begin
  perform pw_require_admin(p_pw);
  return coalesce((select json_agg(a order by a.tag) from pw_absences a), '[]'::json);
end $$;

create or replace function pw_admin_set_abwesend(p_pw text, p_tag int, p_anzahl int, p_notiz text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform pw_require_admin(p_pw);
  if p_tag is null or p_tag not between 1 and 5 then raise exception 'Ungültiger Tag'; end if;
  insert into pw_absences (tag, anzahl, notiz)
  values (p_tag, greatest(coalesce(p_anzahl, 0), 0), nullif(btrim(p_notiz), ''))
  on conflict (tag) do update set anzahl = excluded.anzahl, notiz = excluded.notiz;
end $$;


-- ---------- Admin: Lehrkräfte ----------

create or replace function pw_admin_get_lehrer(p_pw text) returns json
language plpgsql stable security definer set search_path = public as $$
begin
  perform pw_require_admin(p_pw);
  return json_build_object(
    'lehrer',       coalesce((select json_agg(t order by t.nachname, t.vorname, t.kuerzel) from pw_teachers t), '[]'::json),
    'voll_stunden', (select voll_stunden from pw_settings where id = 1),
    'pw_stunden',   (select pw_stunden   from pw_settings where id = 1));
end $$;

-- p_daten = [{"kuerzel":"Hä","vorname":"Thomas","nachname":"Hähne","stunden":25.5}, ...]
-- Ersetzen = Lehrkräfte, die nicht in der Liste stehen, werden gelöscht.
create or replace function pw_admin_import_lehrer(p_pw text, p_daten jsonb, p_ersetzen boolean) returns json
language plpgsql security definer set search_path = public as $$
declare e jsonb; v_keys text[] := '{}'; v_k text; v_del int := 0;
begin
  perform pw_require_admin(p_pw);
  for e in select * from jsonb_array_elements(coalesce(p_daten, '[]'::jsonb)) loop
    v_k := btrim(e->>'kuerzel');
    continue when coalesce(v_k, '') = '';
    insert into pw_teachers (kkey, kuerzel, vorname, nachname, stunden)
    values (lower(v_k), v_k, nullif(btrim(e->>'vorname'), ''), nullif(btrim(e->>'nachname'), ''),
            nullif(e->>'stunden', '')::numeric)
    on conflict (kkey) do update
      set kuerzel = excluded.kuerzel, vorname = excluded.vorname,
          nachname = excluded.nachname, stunden = excluded.stunden;
    v_keys := array_append(v_keys, lower(v_k));
  end loop;
  if p_ersetzen and coalesce(array_length(v_keys, 1), 0) > 0 then
    delete from pw_teachers where kkey <> all(v_keys);
    get diagnostics v_del = row_count;
  end if;
  return json_build_object('importiert', (select count(distinct x) from unnest(v_keys) x), 'geloescht', v_del);
end $$;

-- Lehrkraft anlegen oder ändern (p_alt = bisheriges Kürzel, bei neuen null)
create or replace function pw_admin_lehrer_save(p_pw text, p_alt text, p_kuerzel text, p_vorname text,
  p_nachname text, p_stunden numeric) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform pw_require_admin(p_pw);
  if coalesce(btrim(p_kuerzel), '') = '' then raise exception 'Kürzel fehlt'; end if;
  if p_alt is not null and lower(btrim(p_alt)) <> lower(btrim(p_kuerzel)) then
    delete from pw_teachers where kkey = lower(btrim(p_alt));
  end if;
  insert into pw_teachers (kkey, kuerzel, vorname, nachname, stunden)
  values (lower(btrim(p_kuerzel)), btrim(p_kuerzel), nullif(btrim(p_vorname), ''),
          nullif(btrim(p_nachname), ''), p_stunden)
  on conflict (kkey) do update
    set kuerzel = excluded.kuerzel, vorname = excluded.vorname,
        nachname = excluded.nachname, stunden = excluded.stunden;
end $$;

create or replace function pw_admin_lehrer_delete(p_pw text, p_kuerzel text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform pw_require_admin(p_pw);
  delete from pw_teachers where kkey = lower(btrim(p_kuerzel));
end $$;

create or replace function pw_admin_lehrer_delete_all(p_pw text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform pw_require_admin(p_pw);
  delete from pw_teachers where kkey is not null;
end $$;

-- Soll = Stundenverpflichtung / volle Stelle * Projektwochen-Stunden
create or replace function pw_admin_set_soll(p_pw text, p_voll numeric, p_pw_stunden numeric) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform pw_require_admin(p_pw);
  if coalesce(p_voll, 0) <= 0 or coalesce(p_pw_stunden, 0) <= 0 then
    raise exception 'Bitte zwei Werte größer als 0 eingeben';
  end if;
  update pw_settings set voll_stunden = p_voll, pw_stunden = p_pw_stunden where id = 1;
end $$;


-- ---------- Admin: Projekte und Buchungen ----------

create or replace function pw_admin_project_update(p_pw text, p_id bigint, p_thema text, p_kuerzel text,
  p_name text, p_mitwirkende text, p_klasse_von int, p_klasse_bis int,
  p_kosten numeric default 0, p_kosten_info text default null, p_beschreibung text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform pw_require_admin(p_pw);
  perform pw_pruefe_projekt(p_thema, p_kuerzel, p_name, p_kosten, p_beschreibung, p_klasse_von, p_klasse_bis);
  update pw_projects
  set thema = btrim(p_thema), kuerzel = btrim(p_kuerzel), name = btrim(p_name),
      mitwirkende = nullif(btrim(p_mitwirkende), ''),
      klasse_von = coalesce(p_klasse_von, klasse_von), klasse_bis = coalesce(p_klasse_bis, klasse_bis),
      kosten = coalesce(p_kosten, 0), kosten_info = nullif(btrim(p_kosten_info), ''),
      beschreibung = nullif(btrim(p_beschreibung), '')
  where id = p_id;
  if not found then raise exception 'Projekt nicht gefunden'; end if;
end $$;

create or replace function pw_admin_project_delete(p_pw text, p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform pw_require_admin(p_pw);
  delete from pw_projects where id = p_id;
end $$;

-- neuer Änderungscode (alter wird ungültig)
create or replace function pw_admin_project_new_code(p_pw text, p_id bigint) returns text
language plpgsql security definer set search_path = public as $$
begin
  perform pw_require_admin(p_pw);
  if not exists (select 1 from pw_projects where id = p_id) then
    raise exception 'Projekt nicht gefunden';
  end if;
  return pw_neuer_code(p_id);
end $$;

create or replace function pw_admin_booking_add(p_pw text, p_project bigint, p_room text, p_tag int,
  p_von int, p_bis int, p_ort text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform pw_require_admin(p_pw);
  if not exists (select 1 from pw_projects where id = p_project) then
    raise exception 'Projekt nicht gefunden';
  end if;
  lock table pw_bookings in share row exclusive mode;
  perform pw_pruefe_buchung(p_room, p_tag, coalesce(p_von, 2), coalesce(p_bis, 6), p_ort);
  insert into pw_bookings (project_id, room, tag, std_von, std_bis, ort)
  values (p_project, p_room, p_tag, coalesce(p_von, 2), coalesce(p_bis, 6), nullif(btrim(p_ort), ''));
end $$;

-- Buchung umplanen: anderer Raum, Tag oder andere Stunden
create or replace function pw_admin_booking_move(p_pw text, p_id bigint, p_room text, p_tag int,
  p_von int, p_bis int, p_ort text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform pw_require_admin(p_pw);
  lock table pw_bookings in share row exclusive mode;
  if not exists (select 1 from pw_bookings where id = p_id) then
    raise exception 'Buchung nicht gefunden';
  end if;
  perform pw_pruefe_buchung(p_room, p_tag, coalesce(p_von, 2), coalesce(p_bis, 6), p_ort, p_id);
  update pw_bookings
  set room = p_room, tag = p_tag, std_von = coalesce(p_von, 2), std_bis = coalesce(p_bis, 6),
      ort = nullif(btrim(p_ort), '')
  where id = p_id;
end $$;

create or replace function pw_admin_booking_delete(p_pw text, p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform pw_require_admin(p_pw);
  delete from pw_bookings where id = p_id;
end $$;

create or replace function pw_admin_set_krank(p_pw text, p_booking bigint, p_krank boolean, p_vertretung text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform pw_require_admin(p_pw);
  update pw_bookings
  set krank = coalesce(p_krank, false),
      vertretung = case when coalesce(p_krank, false) then nullif(btrim(p_vertretung), '') end
  where id = p_booking;
end $$;

create or replace function pw_admin_set_voll(p_pw text, p_booking bigint, p_voll boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform pw_require_admin(p_pw);
  update pw_bookings
  set voll = coalesce(p_voll, false), voll_um = case when p_voll then now() end
  where id = p_booking;
end $$;

create or replace function pw_admin_reset_voll(p_pw text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform pw_require_admin(p_pw);
  update pw_bookings set voll = false, voll_um = null where voll;
end $$;

-- alle Projekte (mit Buchungen und Codes) löschen, optional auch die Abwesenden
create or replace function pw_admin_reset_projekte(p_pw text, p_abwesend boolean) returns int
language plpgsql security definer set search_path = public as $$
declare v_n int;
begin
  perform pw_require_admin(p_pw);
  delete from pw_projects where id is not null;
  get diagnostics v_n = row_count;
  if p_abwesend then
    delete from pw_absences where tag is not null;
  end if;
  return v_n;
end $$;


-- ---------- Admin: Räume und Gruppen ----------

-- CSV „Raumnummer;Beschreibung“ je Zeile; Ersetzen blendet fehlende Räume aus
create or replace function pw_admin_import_rooms(p_pw text, p_csv text, p_ersetzen boolean) returns json
language plpgsql security definer set search_path = public as $$
declare v_zeile text; v_nr text; v_bes text; v_liste text[] := '{}'; v_aus int := 0;
begin
  perform pw_require_admin(p_pw);
  for v_zeile in select regexp_split_to_table(replace(coalesce(p_csv, ''), E'﻿', ''), E'\r?\n') loop
    v_nr := btrim(split_part(v_zeile, ';', 1), E' \t"');
    continue when v_nr = '' or lower(v_nr) in ('raum', 'raumnummer', 'nummer');
    v_bes := nullif(btrim(split_part(v_zeile, ';', 2), E' \t"'), '');
    insert into pw_rooms (nummer, beschreibung, versteckt) values (v_nr, v_bes, false)
    on conflict (nummer) do update
      set beschreibung = coalesce(excluded.beschreibung, pw_rooms.beschreibung), versteckt = false;
    v_liste := array_append(v_liste, v_nr);
  end loop;
  if p_ersetzen and coalesce(array_length(v_liste, 1), 0) > 0 then
    update pw_rooms set versteckt = true
    where not ist_exkursion and not versteckt and nummer <> all(v_liste);
    get diagnostics v_aus = row_count;
  end if;
  return json_build_object('importiert', (select count(distinct x) from unnest(v_liste) x), 'ausgeblendet', v_aus);
end $$;

-- Raum anlegen oder Beschreibung/Sichtbarkeit ändern
create or replace function pw_admin_room_save(p_pw text, p_nummer text, p_beschreibung text,
  p_versteckt boolean default false) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform pw_require_admin(p_pw);
  if coalesce(btrim(p_nummer), '') = '' then raise exception 'Raumnummer fehlt'; end if;
  insert into pw_rooms (nummer, beschreibung, versteckt)
  values (btrim(p_nummer), nullif(btrim(p_beschreibung), ''), coalesce(p_versteckt, false))
  on conflict (nummer) do update
    set beschreibung = excluded.beschreibung, versteckt = excluded.versteckt;
end $$;

create or replace function pw_admin_room_hide(p_pw text, p_nummer text, p_versteckt boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform pw_require_admin(p_pw);
  update pw_rooms set versteckt = coalesce(p_versteckt, false) where nummer = p_nummer;
end $$;

-- nur Räume ohne Buchungen; die Exkursion bleibt immer
create or replace function pw_admin_room_delete(p_pw text, p_nummer text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform pw_require_admin(p_pw);
  if exists (select 1 from pw_rooms where nummer = p_nummer and ist_exkursion) then
    raise exception 'Die Exkursion kann nicht gelöscht werden';
  end if;
  if exists (select 1 from pw_bookings where room = p_nummer) then
    raise exception 'Raum % hat noch Buchungen – erst umplanen', p_nummer;
  end if;
  delete from pw_rooms where nummer = p_nummer;
end $$;

create or replace function pw_admin_rooms_delete_all(p_pw text) returns json
language plpgsql security definer set search_path = public as $$
declare v_del int; v_rest int;
begin
  perform pw_require_admin(p_pw);
  delete from pw_rooms r
  where not r.ist_exkursion and not exists (select 1 from pw_bookings b where b.room = r.nummer);
  get diagnostics v_del = row_count;
  select count(*) into v_rest from pw_rooms where not ist_exkursion;
  return json_build_object('geloescht', v_del, 'behalten', v_rest);
end $$;

-- Gruppenzuordnung eines Raums komplett setzen
create or replace function pw_admin_room_groups_set(p_pw text, p_room text, p_group_ids bigint[]) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform pw_require_admin(p_pw);
  delete from pw_room_groups where room = p_room;
  insert into pw_room_groups (room, group_id)
  select distinct p_room, g.id from pw_groups g where g.id = any(coalesce(p_group_ids, '{}'));
end $$;

-- Gruppe anlegen (gibt die ID zurück; vorhandener Name → vorhandene ID)
create or replace function pw_admin_group_save(p_pw text, p_name text) returns bigint
language plpgsql security definer set search_path = public as $$
declare v_id bigint;
begin
  perform pw_require_admin(p_pw);
  if coalesce(btrim(p_name), '') = '' then raise exception 'Name fehlt'; end if;
  insert into pw_groups (name) values (btrim(p_name))
  on conflict (name) do update set name = excluded.name
  returning id into v_id;
  return v_id;
end $$;

create or replace function pw_admin_group_delete(p_pw text, p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform pw_require_admin(p_pw);
  delete from pw_groups where id = p_id;
end $$;


-- =====================================================================
-- 4 · RECHTE
--     anon / authenticated: nur lesen (5 Tabellen) und die API-Funktionen.
--     Hilfsfunktionen und interne Tabellen sind von außen nicht erreichbar.
-- =====================================================================

revoke all on pw_settings, pw_rooms, pw_groups, pw_room_groups, pw_projects,
              pw_project_codes, pw_bookings, pw_absences, pw_teachers
  from public, anon, authenticated;

grant select on pw_rooms, pw_groups, pw_room_groups, pw_projects, pw_bookings
  to anon, authenticated;

do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig, p.proname as name
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname like 'pw\_%'
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    if f.name not in ('pw_require_admin', 'pw_room_free', 'pw_check_code', 'pw_pruefe_buchung',
                      'pw_pruefe_projekt', 'pw_buchungen_anlegen', 'pw_neuer_code') then
      execute format('grant execute on function %s to anon, authenticated', f.sig);
    end if;
  end loop;
end $$;

-- PostgREST (Supabase-API) neu einlesen lassen
notify pgrst, 'reload schema';
