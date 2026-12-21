-- ============================================================
--  Anwesenheit (MTV Handball) – Zu-/Absagen für Training und Spiele
--  Tabellen und Funktionen mit Präfix "anw_" im Schema public.
--
--  Einspielen auf dem Server (mehrfach ausführbar, nichts vorher ausfüllen):
--    docker exec -i supabase-db psql -U postgres -d postgres -v ON_ERROR_STOP=1 < anwesenheit/server/setup.sql
--
--  Rollen
--    Eltern/Spieler : persönlicher Code je Spieler (nur Prüfsumme gespeichert), kein Konto
--    Trainer        : freigeschaltetes lehrkram-Konto
--    Sparte         : vom Admin ernannt, sieht alle Gruppen (nur lesen) + Statistik
--    Admin          : Admin der Plattform (kern.ist_admin())
--  Kein direkter Tabellenzugriff – alles über die Funktionen unten.
-- ============================================================

create extension if not exists pgcrypto with schema extensions;

-- ---------- Tabellen ----------
create table if not exists public.anw_gruppe (
  id        uuid primary key default gen_random_uuid(),
  besitzer  uuid not null references auth.users on delete cascade,
  name      text not null,
  frist_std int  not null default 2 check (frist_std between 0 and 168),  -- Rückmeldefrist: Stunden vor Beginn
  zeiten    jsonb not null default '[]'::jsonb,                           -- [{tag:1..7, beginn:'18:30', ende:'20:00', ort:'…'}]
  erstellt  timestamptz not null default now()
);

create table if not exists public.anw_cotrainer (
  gruppe uuid not null references public.anw_gruppe on delete cascade,
  nutzer uuid not null references auth.users on delete cascade,
  primary key (gruppe, nutzer)
);

create table if not exists public.anw_sparte (
  nutzer   uuid primary key references auth.users on delete cascade,
  erstellt timestamptz not null default now()
);

create table if not exists public.anw_spieler (
  id        uuid primary key default gen_random_uuid(),
  gruppe    uuid not null references public.anw_gruppe on delete cascade,
  anzeige   text not null,          -- Vorname bzw. Alias, so sehen ihn auch die anderen Eltern
  nummer    text,                   -- Trikotnummer (optional)
  aktiv     boolean not null default true,
  code_hash text unique,            -- SHA-256 des Codes, nie der Code selbst
  erstellt  timestamptz not null default now(),
  zuletzt   timestamptz
);
create index if not exists anw_spieler_gruppe on public.anw_spieler (gruppe);

create table if not exists public.anw_termin (
  id         uuid primary key default gen_random_uuid(),
  gruppe     uuid not null references public.anw_gruppe on delete cascade,
  art        text not null default 'training' check (art in ('training', 'spiel', 'sonstiges')),
  datum      date not null,
  beginn     time,
  ende       time,
  treffpunkt time,                  -- bei Spielen: Treffpunkt
  ort        text,
  titel      text,                  -- Spiel: Gegner, sonst freier Titel
  heim       boolean,
  notiz      text,
  abgesagt   boolean not null default false,
  erstellt   timestamptz not null default now()
);
create index if not exists anw_termin_gruppe_datum on public.anw_termin (gruppe, datum);

create table if not exists public.anw_teilnahme (
  termin      uuid not null references public.anw_termin on delete cascade,
  spieler     uuid not null references public.anw_spieler on delete cascade,
  antwort     text check (antwort in ('ja', 'nein')),
  grund       text check (grund in ('krank', 'verletzt', 'schule', 'familie', 'urlaub', 'sonstiges')),
  notiz       text,
  antwort_am  timestamptz,
  antwort_von text check (antwort_von in ('eltern', 'trainer')),
  da          boolean,              -- vom Trainer nachgetragen: tatsächlich da?
  primary key (termin, spieler)
);
create index if not exists anw_teilnahme_spieler on public.anw_teilnahme (spieler);

-- Anwesenheits-Modus: 'abwesend' = alle abwesend, Eltern sagen aktiv zu
--                     'anwesend' = alle automatisch dabei, Eltern sagen aktiv ab
alter table public.anw_gruppe add column if not exists modus text not null default 'abwesend'
  check (modus in ('anwesend', 'abwesend'));
alter table public.anw_termin add column if not exists modus text      -- null = Standard der Gruppe
  check (modus in ('anwesend', 'abwesend'));

-- Verknüpfung mit den gemeinsamen Gruppen der Plattform (Konto › Gruppen & Teams):
-- Die Gruppe hängt an einer kern.lerngruppe, jeder Spieler an einem kern.mitglied (Alias kommt von dort).
alter table public.anw_gruppe  add column if not exists lerngruppe uuid references kern.lerngruppe on delete set null;
alter table public.anw_spieler add column if not exists mitglied   uuid references kern.mitglied   on delete set null;
create unique index if not exists anw_gruppe_lerngruppe on public.anw_gruppe (lerngruppe) where lerngruppe is not null;
create unique index if not exists anw_spieler_mitglied on public.anw_spieler (gruppe, mitglied) where mitglied is not null;

-- nuLiga: Die Anwesenheit liest nur die Spieldaten, die trainerwerk/Teamseite ohnehin abrufen (tw_nuliga_staffel) –
-- kein eigener Abruf. Gruppe ↔ Staffel + Teamname; Spiel-Termine merken Spielnummer und übernommenen Stand.
alter table public.anw_gruppe  add column if not exists nuliga_staffel text;
alter table public.anw_gruppe  add column if not exists nuliga_team   text;
alter table public.anw_termin  add column if not exists nuliga_schluessel text;        -- Spielnummer (sonst heim|gast)
alter table public.anw_termin  add column if not exists nuliga_stand jsonb;            -- übernommen/bestätigt: datum, zeit, ort
alter table public.anw_termin  add column if not exists geaendert timestamptz;         -- Verlegung bestätigt → Hinweis für Eltern
create unique index if not exists anw_termin_nuliga on public.anw_termin (gruppe, nuliga_schluessel) where nuliga_schluessel is not null;

alter table public.anw_gruppe    enable row level security;
alter table public.anw_cotrainer enable row level security;
alter table public.anw_sparte    enable row level security;
alter table public.anw_spieler   enable row level security;
alter table public.anw_termin    enable row level security;
alter table public.anw_teilnahme enable row level security;
revoke all on public.anw_gruppe, public.anw_cotrainer, public.anw_sparte, public.anw_spieler,
              public.anw_termin, public.anw_teilnahme from public, anon, authenticated;

-- ---------- Hilfsfunktionen ----------
create or replace function public.anw_hash(p_code text) returns text
language sql immutable set search_path = public, extensions as $$
  select encode(digest(upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g')), 'sha256'), 'hex')
$$;

create or replace function public.anw_neuer_code() returns text
language plpgsql volatile set search_path = public, extensions as $$
declare a text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; b bytea := gen_random_bytes(8); s text := ''; i int;
begin
  for i in 0..7 loop s := s || substr(a, (get_byte(b, i) % 32) + 1, 1); end loop;
  return 'ANW-' || substr(s, 1, 4) || '-' || substr(s, 5, 4);
end $$;

-- Beginn eines Termins (Treffpunkt zählt, falls gesetzt) als Zeitpunkt in deutscher Zeit
create or replace function public.anw_beginn(t public.anw_termin) returns timestamptz
language sql stable set search_path = public as $$
  select (t.datum + coalesce(t.treffpunkt, t.beginn, time '00:00')) at time zone 'Europe/Berlin'
$$;

create or replace function public.anw_frist(t public.anw_termin) returns timestamptz
language sql stable set search_path = public as $$
  select public.anw_beginn(t) - make_interval(hours => (select g.frist_std from public.anw_gruppe g where g.id = t.gruppe))
$$;

create or replace function public.anw_modus(t public.anw_termin) returns text
language sql stable set search_path = public as $$
  select coalesce(t.modus, (select g.modus from public.anw_gruppe g where g.id = t.gruppe))
$$;

-- Wirksame Antwort/Anwesenheit: im Modus 'anwesend' gilt „keine Rückmeldung“ als Zusage bzw. (nach Beginn) als da
create or replace function public.anw_eff_antwort(t public.anw_termin, x public.anw_teilnahme) returns text
language sql stable set search_path = public as $$
  select coalesce(x.antwort, case when public.anw_modus(t) = 'anwesend' then 'ja' end)
$$;
create or replace function public.anw_eff_da(t public.anw_termin, x public.anw_teilnahme) returns boolean
language sql stable set search_path = public as $$
  select coalesce(x.da, case when public.anw_modus(t) = 'anwesend' and public.anw_beginn(t) < now()
                             then coalesce(x.antwort, 'ja') = 'ja' end)
$$;

create or replace function public.anw_ist_trainer() returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and kern.hat_freigabe('handball')
$$;

create or replace function public.anw_ist_sparte() returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and (kern.ist_admin()
     or exists (select 1 from public.anw_sparte s where s.nutzer = auth.uid()))
$$;

-- Darf das aktuelle Konto Gruppe g sehen (schreiben = false) bzw. bearbeiten (schreiben = true)?
-- (Ab 002_verein.sql gilt dort eine neuere Fassung – dann hier nicht überschreiben, auch wenn setup.sql erneut läuft.)
do $do$ begin
if to_regprocedure('public.anw_sparte_darf(uuid)') is null then
execute $f$
create or replace function public.anw_darf(g uuid, schreiben boolean) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.anw_gruppe gr
    where gr.id = g and (
      (public.anw_ist_trainer() and (gr.besitzer = auth.uid() or kern.ist_admin()
        or exists (select 1 from public.anw_cotrainer c where c.gruppe = gr.id and c.nutzer = auth.uid())))
      or (not schreiben and public.anw_ist_sparte())))
$$
$f$;
end if;
end $do$;

create or replace function public.anw_termin_json(t public.anw_termin) returns jsonb
language sql stable set search_path = public as $$
  select jsonb_build_object('id', t.id, 'art', t.art, 'datum', t.datum,
    'beginn', to_char(t.beginn, 'HH24:MI'), 'ende', to_char(t.ende, 'HH24:MI'),
    'treffpunkt', to_char(t.treffpunkt, 'HH24:MI'), 'ort', t.ort, 'titel', t.titel, 'heim', t.heim,
    'notiz', t.notiz, 'abgesagt', t.abgesagt, 'beginnt', public.anw_beginn(t), 'frist', public.anw_frist(t),
    'modus', public.anw_modus(t), 'modus_eigen', t.modus,
    'nuliga', t.nuliga_schluessel is not null, 'geaendert', t.geaendert)
$$;

-- ============================================================
--  Eltern (mit Code, ohne Konto)
-- ============================================================
-- Spieler einer verknüpften Gruppe an die Konto-Gruppe angleichen:
-- neue Mitglieder → neue Spieler (ohne Code), Alias → Anzeigename, entfernte/verschobene Mitglieder → inaktiv
create or replace function public.anw_sync(g uuid) returns void
language plpgsql security definer set search_path = public as $$
declare lg uuid;
begin
  select lerngruppe into lg from anw_gruppe where id = g;
  if lg is null then return; end if;
  update anw_spieler s set aktiv = false, mitglied = null
    from kern.mitglied m where s.gruppe = g and s.mitglied = m.id and m.gruppe <> lg;
  insert into anw_spieler (gruppe, anzeige, mitglied)
  select g, left(coalesce(nullif(trim(m.alias), ''), 'Spieler ' || m.position), 40), m.id
    from kern.mitglied m
   where m.gruppe = lg and not exists (select 1 from anw_spieler s where s.gruppe = g and s.mitglied = m.id);
  update anw_spieler s set anzeige = left(trim(m.alias), 40)
    from kern.mitglied m
   where s.gruppe = g and s.mitglied = m.id and nullif(trim(m.alias), '') is not null and s.anzeige <> left(trim(m.alias), 40);
  update anw_spieler set aktiv = false where gruppe = g and mitglied is null and aktiv;
end $$;

create or replace function public.anw_eltern(p_code text, p_bis date default null) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare sp anw_spieler; gr anw_gruppe; saison date; erg jsonb;
begin
  select * into sp from anw_spieler where code_hash = anw_hash(p_code) and aktiv;
  if sp.id is null then raise exception 'Code ungültig'; end if;
  perform anw_sync(sp.gruppe);                                   -- Namen/Mannschaft aus der Konto-Gruppe aktuell halten
  update anw_spieler set zuletzt = now() where id = sp.id and aktiv returning * into sp;
  if sp.id is null then raise exception 'Code ungültig'; end if;
  select * into gr from anw_gruppe where id = sp.gruppe;
  saison := make_date(extract(year from current_date)::int - case when extract(month from current_date) < 8 then 1 else 0 end, 8, 1);

  select jsonb_build_object(
    'spieler', jsonb_build_object('id', sp.id, 'anzeige', sp.anzeige, 'nummer', sp.nummer),
    'gruppe',  jsonb_build_object('name', gr.name, 'frist_std', gr.frist_std, 'modus', gr.modus),
    'jetzt',   now(),
    'team',    coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'anzeige', s.anzeige, 'nummer', s.nummer) order by s.anzeige)
                         from anw_spieler s where s.gruppe = gr.id and s.aktiv), '[]'),
    'termine', coalesce((
      select jsonb_agg(anw_termin_json(t) || jsonb_build_object(
          'meine', (select jsonb_build_object('antwort', x.antwort, 'grund', x.grund, 'notiz', x.notiz,
                                              'spaet', x.antwort_von = 'eltern' and x.antwort_am > anw_frist(t), 'da', x.da)
                    from anw_teilnahme x where x.termin = t.id and x.spieler = sp.id),
          'team', coalesce((select jsonb_agg(jsonb_build_object('s', x.spieler, 'a', x.antwort))
                            from anw_teilnahme x join anw_spieler s on s.id = x.spieler
                            where x.termin = t.id and s.aktiv and x.antwort is not null), '[]'))
        order by t.datum, t.beginn nulls first)
      from anw_termin t
      where t.gruppe = gr.id and t.datum >= current_date - 1
        and t.datum <= coalesce(p_bis, current_date + 70)), '[]'),
    'bilanz', (
      select jsonb_build_object(
        'termine', count(*),
        'zusagen', count(*) filter (where anw_eff_antwort(t, x) = 'ja'),
        'absagen', count(*) filter (where anw_eff_antwort(t, x) = 'nein'),
        'da',      count(*) filter (where anw_eff_da(t, x)),
        'erfasst', count(*) filter (where anw_eff_da(t, x) is not null))
      from anw_termin t left join anw_teilnahme x on x.termin = t.id and x.spieler = sp.id
      where t.gruppe = gr.id and not t.abgesagt and t.datum >= saison and anw_beginn(t) < now())
  ) into erg;
  return erg;
end $$;

create or replace function public.anw_eltern_antwort(p_code text, p_termin uuid, p_antwort text,
                                                     p_grund text default null, p_notiz text default null) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare sp anw_spieler; t anw_termin; alt text; spaet boolean;
begin
  select * into sp from anw_spieler where code_hash = anw_hash(p_code) and aktiv;
  if sp.id is null then raise exception 'Code ungültig'; end if;
  select * into t from anw_termin where id = p_termin and gruppe = sp.gruppe;
  if t.id is null then raise exception 'Termin nicht gefunden'; end if;
  if t.abgesagt then raise exception 'Der Termin fällt aus.'; end if;
  if anw_beginn(t) <= now() then raise exception 'Der Termin hat schon begonnen.'; end if;
  if p_antwort is not null and p_antwort not in ('ja', 'nein') then raise exception 'Ungültige Antwort'; end if;
  if p_antwort is distinct from 'nein' then p_grund := null; end if;
  if p_grund is not null and p_grund not in ('krank', 'verletzt', 'schule', 'familie', 'urlaub', 'sonstiges') then p_grund := 'sonstiges'; end if;

  select antwort into alt from anw_teilnahme where termin = t.id and spieler = sp.id;
  spaet := now() > anw_frist(t);
  -- Nach der Frist: Absagen gehen noch (werden als kurzfristig markiert), Zusagen/Zurücknehmen nicht.
  -- Verglichen wird die wirksame Antwort (Modus 'anwesend': keine Rückmeldung = dabei).
  if spaet and p_antwort is distinct from 'nein'
     and coalesce(p_antwort, case when anw_modus(t) = 'anwesend' then 'ja' end)
         is distinct from coalesce(alt, case when anw_modus(t) = 'anwesend' then 'ja' end) then
    raise exception 'Die Rückmeldefrist ist abgelaufen. Zusagen bitte direkt beim Trainer.';
  end if;

  insert into anw_teilnahme (termin, spieler, antwort, grund, notiz, antwort_am, antwort_von)
  values (t.id, sp.id, p_antwort, p_grund, nullif(left(trim(coalesce(p_notiz, '')), 200), ''), now(), 'eltern')
  on conflict (termin, spieler) do update
    set antwort = excluded.antwort, grund = excluded.grund, notiz = excluded.notiz,
        antwort_am = excluded.antwort_am, antwort_von = excluded.antwort_von;
  update anw_spieler set zuletzt = now() where id = sp.id;
  return jsonb_build_object('ok', true, 'spaet', spaet);
end $$;

-- ============================================================
--  Trainer (freigeschaltetes lehrkram-Konto) und Sparte
-- ============================================================
create or replace function public.anw_t_start() returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not (anw_ist_trainer() or anw_ist_sparte()) then
    raise exception 'Keine Freigabe für Handball. Bitte unter /konto/ beantragen.';
  end if;
  return jsonb_build_object(
    'email',   (select email from auth.users where id = auth.uid()),
    'trainer', anw_ist_trainer(),
    'sparte',  anw_ist_sparte(),
    'admin',   kern.ist_admin(),
    'gruppen', coalesce((
      select jsonb_agg(jsonb_build_object(
          'id', g.id, 'name', g.name, 'frist_std', g.frist_std, 'zeiten', g.zeiten, 'modus', g.modus,
          'lerngruppe', g.lerngruppe, 'nuliga_staffel', g.nuliga_staffel, 'nuliga_team', g.nuliga_team,
          'eigene', g.besitzer = auth.uid(), 'schreiben', anw_darf(g.id, true),
          'trainer', (select email from auth.users where id = g.besitzer),
          'cotrainer', coalesce((select jsonb_agg(u.email order by u.email) from anw_cotrainer c
                                 join auth.users u on u.id = c.nutzer where c.gruppe = g.id), '[]'),
          'spieler', (select count(*) from anw_spieler s where s.gruppe = g.id and s.aktiv))
        order by (g.besitzer = auth.uid()) desc, g.name)
      from anw_gruppe g where anw_darf(g.id, false)), '[]'));
end $$;

create or replace function public.anw_t_gruppe(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare gid uuid := nullif(p->>'id', '')::uuid; n text := nullif(trim(coalesce(p->>'name', '')), ''); lg uuid;
begin
  if gid is null then
    if not anw_ist_trainer() then raise exception 'Keine Freigabe für Handball.'; end if;
    lg := nullif(p->>'lerngruppe', '')::uuid;
    if lg is not null then
      if not kern.meine_gruppe(lg) then raise exception 'Diese Gruppe gehört nicht zu deinem Konto.'; end if;
      if (select bereich from kern.lerngruppe where id = lg) is distinct from 'handball' then
        raise exception 'Bitte eine Gruppe aus dem Bereich Handball wählen.';
      end if;
      if exists (select 1 from anw_gruppe where lerngruppe = lg) then raise exception 'Diese Gruppe wird in der Anwesenheit schon genutzt.'; end if;
      n := coalesce(n, (select name from kern.lerngruppe where id = lg));
    end if;
    if n is null then raise exception 'Bitte einen Namen angeben.'; end if;
    insert into anw_gruppe (besitzer, name, frist_std, zeiten, modus, lerngruppe)
    values (auth.uid(), n, coalesce((p->>'frist_std')::int, 2), coalesce(p->'zeiten', '[]'), coalesce(p->>'modus', 'abwesend'), lg)
    returning id into gid;
    perform anw_sync(gid);
  else
    if not anw_darf(gid, true) then raise exception 'Keine Berechtigung.'; end if;
    update anw_gruppe set
      name      = coalesce(n, name),
      frist_std = coalesce((p->>'frist_std')::int, frist_std),
      zeiten    = coalesce(p->'zeiten', zeiten),
      modus     = coalesce(p->>'modus', modus)
    where id = gid;
  end if;
  return gid;
end $$;

create or replace function public.anw_t_gruppe_loeschen(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from anw_gruppe where id = p_id and (besitzer = auth.uid() or kern.ist_admin()) and anw_ist_trainer()) then
    raise exception 'Nur der Trainer, der die Gruppe angelegt hat, kann sie löschen.';
  end if;
  delete from anw_gruppe where id = p_id;
end $$;

create or replace function public.anw_t_cotrainer(p_gruppe uuid, p_email text, p_an boolean) returns void
language plpgsql security definer set search_path = public as $$
declare n uuid;
begin
  if not exists (select 1 from anw_gruppe where id = p_gruppe and (besitzer = auth.uid() or kern.ist_admin()) and anw_ist_trainer()) then
    raise exception 'Nur der Trainer, der die Gruppe angelegt hat, kann Co-Trainer eintragen.';
  end if;
  select id into n from auth.users where lower(email) = lower(trim(p_email));
  if n is null then raise exception 'Kein lehrkram-Konto mit dieser E-Mail. Der Co-Trainer muss sich zuerst unter /konto/ registrieren.'; end if;
  if p_an then insert into anw_cotrainer values (p_gruppe, n) on conflict do nothing;
  else delete from anw_cotrainer where gruppe = p_gruppe and nutzer = n; end if;
end $$;

create or replace function public.anw_t_daten(p_gruppe uuid, p_von date, p_bis date) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not anw_darf(p_gruppe, false) then raise exception 'Keine Berechtigung.'; end if;
  perform anw_sync(p_gruppe);
  return jsonb_build_object(
    'jetzt', now(),
    'lerngruppe', (select jsonb_build_object('id', l.id, 'name', l.name, 'bereich', l.bereich)
                   from anw_gruppe g join kern.lerngruppe l on l.id = g.lerngruppe where g.id = p_gruppe),
    'spieler', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'anzeige', s.anzeige, 'nummer', s.nummer,
                 'aktiv', s.aktiv, 'zuletzt', s.zuletzt, 'erstellt', s.erstellt, 'code', s.code_hash is not null,
                 'mitglied', s.mitglied) order by s.aktiv desc, s.anzeige)
               from anw_spieler s where s.gruppe = p_gruppe), '[]'),
    'termine', coalesce((select jsonb_agg(anw_termin_json(t) order by t.datum, t.beginn nulls first)
               from anw_termin t where t.gruppe = p_gruppe and t.datum between p_von and p_bis), '[]'),
    'teilnahme', coalesce((select jsonb_agg(jsonb_build_object('t', x.termin, 's', x.spieler, 'a', x.antwort,
                 'g', x.grund, 'n', x.notiz, 'am', x.antwort_am, 'von', x.antwort_von, 'da', x.da,
                 'spaet', x.antwort_von = 'eltern' and x.antwort_am > anw_frist(t)))
               from anw_teilnahme x join anw_termin t on t.id = x.termin
               where t.gruppe = p_gruppe and t.datum between p_von and p_bis), '[]'));
end $$;

create or replace function public.anw_t_spieler(p jsonb) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare sid uuid := nullif(p->>'id', '')::uuid; g uuid; c text; n text := nullif(trim(coalesce(p->>'anzeige', '')), '');
begin
  if sid is null then
    g := (p->>'gruppe')::uuid;
    if not anw_darf(g, true) then raise exception 'Keine Berechtigung.'; end if;
    if (select lerngruppe from anw_gruppe where id = g) is not null then
      raise exception 'Diese Gruppe ist mit „Gruppen & Teams“ verknüpft – neue Spieler bitte dort anlegen.';
    end if;
    if n is null then raise exception 'Bitte einen Namen angeben.'; end if;
    c := anw_neuer_code();
    insert into anw_spieler (gruppe, anzeige, nummer, code_hash)
    values (g, left(n, 40), nullif(trim(coalesce(p->>'nummer', '')), ''), anw_hash(c)) returning id into sid;
    return jsonb_build_object('id', sid, 'code', c);
  end if;
  select gruppe into g from anw_spieler where id = sid;
  if g is null or not anw_darf(g, true) then raise exception 'Keine Berechtigung.'; end if;
  if (select mitglied from anw_spieler where id = sid) is not null and nullif(trim(coalesce(p->>'anzeige', '')), '') is not null
     and (select anzeige from anw_spieler where id = sid) <> left(trim(p->>'anzeige'), 40) then
    raise exception 'Der Name kommt aus der Konto-Gruppe – bitte dort ändern.';
  end if;
  update anw_spieler set
    anzeige = coalesce(left(n, 40), anzeige),
    nummer  = case when p ? 'nummer' then nullif(trim(coalesce(p->>'nummer', '')), '') else nummer end,
    aktiv   = coalesce((p->>'aktiv')::boolean, aktiv)
  where id = sid;
  return jsonb_build_object('id', sid);
end $$;

-- Neue Codes (einzeln oder für mehrere Spieler, z. B. zum Drucken der QR-Karten)
-- Bestehende Gruppe mit einer Konto-Gruppe verknüpfen (oder lösen: p_lerngruppe null).
-- p_zuordnung: [{s: spieler, m: mitglied}] – Spieler, die schon Mitglied der Konto-Gruppe sind (Rest legt die Seite vorher an).
create or replace function public.anw_t_verknuepfen(p_gruppe uuid, p_lerngruppe uuid, p_zuordnung jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare e jsonb;
begin
  if not anw_darf(p_gruppe, true) then raise exception 'Keine Berechtigung.'; end if;
  -- Verknüpfen/Lösen nur der Trainer, der die Gruppe angelegt hat (Co-Trainer nicht)
  if not exists (select 1 from anw_gruppe where id = p_gruppe and (besitzer = auth.uid() or kern.ist_admin())) then
    raise exception 'Spieler und Namen verwaltet der Trainer unter Gruppen & Teams.';
  end if;
  if p_lerngruppe is null then
    update anw_gruppe set lerngruppe = null where id = p_gruppe;
    update anw_spieler set mitglied = null where gruppe = p_gruppe;
    return;
  end if;
  if not kern.meine_gruppe(p_lerngruppe) then raise exception 'Diese Gruppe gehört nicht zu deinem Konto.'; end if;
  if (select bereich from kern.lerngruppe where id = p_lerngruppe) is distinct from 'handball' then
    raise exception 'Bitte eine Gruppe aus dem Bereich Handball wählen.';
  end if;
  if exists (select 1 from anw_gruppe where lerngruppe = p_lerngruppe and id <> p_gruppe) then
    raise exception 'Diese Gruppe wird in der Anwesenheit schon genutzt.';
  end if;
  update anw_spieler set mitglied = null where gruppe = p_gruppe;
  for e in select * from jsonb_array_elements(coalesce(p_zuordnung, '[]')) loop
    update anw_spieler s set mitglied = (e->>'m')::uuid
     where s.id = (e->>'s')::uuid and s.gruppe = p_gruppe
       and exists (select 1 from kern.mitglied m where m.id = (e->>'m')::uuid and m.gruppe = p_lerngruppe);
  end loop;
  update anw_gruppe set lerngruppe = p_lerngruppe where id = p_gruppe;
  perform anw_sync(p_gruppe);
end $$;

create or replace function public.anw_t_neue_codes(p_ids uuid[]) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare r record; c text; erg jsonb := '[]';
begin
  for r in select id, gruppe from anw_spieler where id = any (p_ids) loop
    if not anw_darf(r.gruppe, true) then raise exception 'Keine Berechtigung.'; end if;
    c := anw_neuer_code();
    update anw_spieler set code_hash = anw_hash(c) where id = r.id;
    erg := erg || jsonb_build_object('id', r.id, 'code', c);
  end loop;
  return erg;
end $$;

create or replace function public.anw_t_spieler_loeschen(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not anw_darf((select gruppe from anw_spieler where id = p_id), true) then raise exception 'Keine Berechtigung.'; end if;
  if (select mitglied from anw_spieler where id = p_id) is not null then
    raise exception 'Der Spieler steht in der Konto-Gruppe – bitte inaktiv setzen oder unter Gruppen & Teams entfernen.';
  end if;
  delete from anw_spieler where id = p_id;
end $$;

-- Termine anlegen/ändern: [{id?, art, datum, beginn, ende, treffpunkt, ort, titel, heim, notiz, abgesagt}]
create or replace function public.anw_t_termine(p_gruppe uuid, p_termine jsonb) returns int
language plpgsql security definer set search_path = public as $$
declare e jsonb; n int := 0; tid uuid;
begin
  if not anw_darf(p_gruppe, true) then raise exception 'Keine Berechtigung.'; end if;
  for e in select * from jsonb_array_elements(coalesce(p_termine, '[]')) loop
    tid := nullif(e->>'id', '')::uuid;
    if tid is null then
      insert into anw_termin (gruppe, art, datum, beginn, ende, treffpunkt, ort, titel, heim, notiz, abgesagt, modus)
      values (p_gruppe, coalesce(e->>'art', 'training'), (e->>'datum')::date,
              nullif(e->>'beginn', '')::time, nullif(e->>'ende', '')::time, nullif(e->>'treffpunkt', '')::time,
              nullif(trim(coalesce(e->>'ort', '')), ''), nullif(trim(coalesce(e->>'titel', '')), ''),
              (e->>'heim')::boolean, nullif(trim(coalesce(e->>'notiz', '')), ''), coalesce((e->>'abgesagt')::boolean, false),
              nullif(e->>'modus', ''));
    else
      update anw_termin set
        art = coalesce(e->>'art', art), datum = coalesce((e->>'datum')::date, datum),
        beginn = nullif(e->>'beginn', '')::time, ende = nullif(e->>'ende', '')::time,
        treffpunkt = nullif(e->>'treffpunkt', '')::time,
        ort = nullif(trim(coalesce(e->>'ort', '')), ''), titel = nullif(trim(coalesce(e->>'titel', '')), ''),
        heim = (e->>'heim')::boolean, notiz = nullif(trim(coalesce(e->>'notiz', '')), ''),
        abgesagt = coalesce((e->>'abgesagt')::boolean, abgesagt),
        modus = case when e ? 'modus' then nullif(e->>'modus', '') else modus end
      where id = tid and gruppe = p_gruppe;
      if not found then raise exception 'Termin gehört nicht zu dieser Gruppe.'; end if;
    end if;
    n := n + 1;
  end loop;
  return n;
end $$;

create or replace function public.anw_t_termine_loeschen(p_ids uuid[]) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if exists (select 1 from anw_termin where id = any (p_ids) and not anw_darf(gruppe, true)) then
    raise exception 'Keine Berechtigung.';
  end if;
  delete from anw_termin where id = any (p_ids);
  get diagnostics n = row_count;
  return n;
end $$;

-- Zu-/Absagen und Anwesenheit setzen: [{s: spieler, a?: 'ja'|'nein'|null, g?: grund, n?: notiz, da?: true|false|null}]
create or replace function public.anw_t_teilnahme(p_termin uuid, p_eintraege jsonb) returns int
language plpgsql security definer set search_path = public as $$
declare g uuid; e jsonb; n int := 0; sid uuid;
begin
  select gruppe into g from anw_termin where id = p_termin;
  if g is null or not anw_darf(g, true) then raise exception 'Keine Berechtigung.'; end if;
  for e in select * from jsonb_array_elements(coalesce(p_eintraege, '[]')) loop
    sid := (e->>'s')::uuid;
    if not exists (select 1 from anw_spieler where id = sid and gruppe = g) then continue; end if;
    insert into anw_teilnahme (termin, spieler) values (p_termin, sid) on conflict do nothing;
    if e ? 'a' then
      update anw_teilnahme set antwort = e->>'a',
        grund = case when e->>'a' = 'nein' then nullif(e->>'g', '') end,
        notiz = case when e ? 'n' then nullif(left(trim(coalesce(e->>'n', '')), 200), '') else notiz end,
        antwort_am = now(), antwort_von = 'trainer'
      where termin = p_termin and spieler = sid;
    end if;
    if e ? 'da' then
      update anw_teilnahme set da = (e->>'da')::boolean where termin = p_termin and spieler = sid;
    end if;
    n := n + 1;
  end loop;
  return n;
end $$;

-- ============================================================
--  Sparte: Übersicht über alle Gruppen
-- ============================================================
-- (Ab 002_verein.sql gilt dort eine neuere Fassung – dann hier nicht überschreiben.)
do $do$ begin
if to_regprocedure('public.anw_sparte_darf(uuid)') is null then
execute $f$
create or replace function public.anw_s_uebersicht(p_von date, p_bis date) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not anw_ist_sparte() then raise exception 'Nur für die Spartenleitung.'; end if;
  return coalesce((
    with z as (
      select g.id gid, t.id tid, t.art, x.antwort, x.grund,
             (x.antwort = 'nein' and x.antwort_von = 'eltern' and x.antwort_am > anw_frist(t)) spaet,
             anw_eff_antwort(t, x) ea, anw_eff_da(t, x) ed
      from anw_gruppe g
      join anw_termin t on t.gruppe = g.id and not t.abgesagt and t.datum between p_von and p_bis and anw_beginn(t) < now()
      join anw_spieler s on s.gruppe = g.id and s.aktiv
      left join anw_teilnahme x on x.termin = t.id and x.spieler = s.id)
    select jsonb_agg(jsonb_build_object(
        'id', g.id, 'name', g.name, 'modus', g.modus,
        'trainer', (select email from auth.users where id = g.besitzer),
        'spieler', (select count(*) from anw_spieler s where s.gruppe = g.id and s.aktiv),
        'training', (select count(distinct tid) from z where z.gid = g.id and z.art = 'training'),
        'spiele',   (select count(distinct tid) from z where z.gid = g.id and z.art = 'spiel'),
        'plaetze',  (select count(*) from z where z.gid = g.id),
        'antworten',(select count(*) from z where z.gid = g.id and z.antwort is not null),
        'ja',       (select count(*) from z where z.gid = g.id and z.ea = 'ja'),
        'nein',     (select count(*) from z where z.gid = g.id and z.ea = 'nein'),
        'spaet',    (select count(*) from z where z.gid = g.id and z.spaet),
        'da',       (select count(*) from z where z.gid = g.id and z.ed),
        'erfasst',  (select count(*) from z where z.gid = g.id and z.ed is not null),
        'gruende',  coalesce((select jsonb_object_agg(q.grund, q.n) from (
                      select grund, count(*) n from z where z.gid = g.id and z.antwort = 'nein' and z.grund is not null group by grund) q), '{}'))
      order by g.name)
    from anw_gruppe g), '[]');
end $$
$f$;
end if;
end $do$;

-- ============================================================
--  Admin: Spartenleitung ernennen
-- ============================================================
create or replace function public.anw_a_konten() returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not kern.ist_admin() then raise exception 'kein Admin'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', u.id, 'email', u.email,
            'sparte', exists (select 1 from anw_sparte s where s.nutzer = u.id),
            'admin',  exists (select 1 from kern.admin a where a.nutzer = u.id)) order by u.email)
    from auth.users u
    where exists (select 1 from kern.admin a where a.nutzer = u.id)
       or exists (select 1 from kern.freigabe f where f.nutzer = u.id and f.status = 'aktiv')
       or exists (select 1 from anw_sparte s where s.nutzer = u.id)), '[]');
end $$;

create or replace function public.anw_a_sparte(p_nutzer uuid, p_an boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not kern.ist_admin() then raise exception 'kein Admin'; end if;
  if p_an then insert into anw_sparte (nutzer) values (p_nutzer) on conflict do nothing;
  else delete from anw_sparte where nutzer = p_nutzer; end if;
end $$;

-- ---------- Rechte ----------
revoke all on function
  public.anw_hash(text), public.anw_neuer_code(), public.anw_beginn(public.anw_termin), public.anw_frist(public.anw_termin),
  public.anw_modus(public.anw_termin), public.anw_eff_antwort(public.anw_termin, public.anw_teilnahme),
  public.anw_eff_da(public.anw_termin, public.anw_teilnahme), public.anw_ist_trainer(), public.anw_ist_sparte(), public.anw_darf(uuid, boolean), public.anw_termin_json(public.anw_termin),
  public.anw_eltern(text, date), public.anw_eltern_antwort(text, uuid, text, text, text), public.anw_sync(uuid),
  public.anw_t_verknuepfen(uuid, uuid, jsonb),
  public.anw_t_start(), public.anw_t_gruppe(jsonb), public.anw_t_gruppe_loeschen(uuid), public.anw_t_cotrainer(uuid, text, boolean),
  public.anw_t_daten(uuid, date, date), public.anw_t_spieler(jsonb), public.anw_t_neue_codes(uuid[]),
  public.anw_t_spieler_loeschen(uuid), public.anw_t_termine(uuid, jsonb), public.anw_t_termine_loeschen(uuid[]),
  public.anw_t_teilnahme(uuid, jsonb), public.anw_s_uebersicht(date, date), public.anw_a_konten(), public.anw_a_sparte(uuid, boolean)
from public, anon, authenticated;

grant execute on function public.anw_eltern(text, date), public.anw_eltern_antwort(text, uuid, text, text, text)
  to anon, authenticated;
grant execute on function
  public.anw_t_verknuepfen(uuid, uuid, jsonb),
  public.anw_t_start(), public.anw_t_gruppe(jsonb), public.anw_t_gruppe_loeschen(uuid), public.anw_t_cotrainer(uuid, text, boolean),
  public.anw_t_daten(uuid, date, date), public.anw_t_spieler(jsonb), public.anw_t_neue_codes(uuid[]),
  public.anw_t_spieler_loeschen(uuid), public.anw_t_termine(uuid, jsonb), public.anw_t_termine_loeschen(uuid[]),
  public.anw_t_teilnahme(uuid, jsonb), public.anw_s_uebersicht(date, date), public.anw_a_konten(), public.anw_a_sparte(uuid, boolean)
  to authenticated;

-- ============================================================
--  nuLiga-Spiele (nur lesen aus tw_nuliga_staffel, kein eigener Abruf)
-- ============================================================
-- Spiele des Teams einer Gruppe in einheitlicher Form:
-- [{schluessel, nr, datum (date), zeit, heim (bool), gegner, ort, adresse, erg}]
create or replace function public.anw_nuliga_spiele(g public.anw_gruppe) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare d jsonb; team text := lower(trim(coalesce(g.nuliga_team, ''))); exakt boolean; erg jsonb := '[]'; s jsonb;
        h boolean; a boolean; dt date; schl text; halle jsonb;
begin
  if g.nuliga_staffel is null or team = '' or to_regclass('public.tw_nuliga_staffel') is null then return null; end if;
  execute 'select daten from public.tw_nuliga_staffel where id = $1' into d using g.nuliga_staffel;
  if d is null then return '[]'; end if;
  exakt := exists (select 1 from jsonb_array_elements(coalesce(d -> 'spiele', '[]')) x
                   where lower(trim(x ->> 'heim')) = team or lower(trim(x ->> 'gast')) = team);
  for s in select * from jsonb_array_elements(coalesce(d -> 'spiele', '[]')) loop
    h := case when exakt then lower(trim(s ->> 'heim')) = team else strpos(lower(s ->> 'heim'), team) > 0 end;
    a := case when exakt then lower(trim(s ->> 'gast')) = team else strpos(lower(s ->> 'gast'), team) > 0 end;
    continue when not (h or a);
    continue when coalesce(s ->> 'datum', '') !~ '^\d{2}\.\d{2}\.\d{4}$';
    dt := to_date(s ->> 'datum', 'DD.MM.YYYY');
    schl := coalesce(nullif(trim(s ->> 'nr'), ''), lower(trim(s ->> 'heim')) || '|' || lower(trim(s ->> 'gast')));
    halle := d -> 'hallen' -> (s ->> 'location');
    erg := erg || jsonb_build_object('schluessel', schl, 'nr', s ->> 'nr', 'datum', dt,
      'zeit', substring(coalesce(s ->> 'zeit', '') from '^\d{1,2}:\d{2}'),
      'heim', h, 'gegner', case when h then s ->> 'gast' else s ->> 'heim' end,
      'ort', coalesce(halle ->> 'name', nullif(s ->> 'hallenTitel', '')), 'adresse', halle ->> 'adresse', 'erg', nullif(s ->> 'erg', ''));
  end loop;
  return erg;
end $$;

-- Vorschläge und Abweichungen für eine Gruppe
create or replace function public.anw_t_nuliga(p_gruppe uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare g anw_gruppe; sp jsonb; st jsonb; e jsonb; t anw_termin; liste jsonb := '[]'; gesehen text[] := '{}';
begin
  if not anw_darf(p_gruppe, false) then raise exception 'Keine Berechtigung.'; end if;
  select * into g from anw_gruppe where id = p_gruppe;
  sp := anw_nuliga_spiele(g);
  if sp is null then return jsonb_build_object('verbunden', false); end if;
  -- aktiver Zugriff hält die Staffel im (sparsamen) Abruf – höchstens alle 10 min ein Schreibvorgang
  execute 'update public.tw_nuliga_staffel set angefragt = now() where id = $1 and angefragt < now() - interval ''10 minutes'''
    using g.nuliga_staffel;
  execute 'select jsonb_build_object(''stand'', stand, ''link'', link, ''fehler'', fehler) from public.tw_nuliga_staffel where id = $1'
    into st using g.nuliga_staffel;
  -- Staffel fehlt, keine Daten oder keine Spiele für das Team: nichts als „abgesetzt“ melden
  if jsonb_array_length(sp) = 0 then
    return jsonb_build_object('verbunden', true, 'daten_fehlen', true, 'team', g.nuliga_team, 'stand', st -> 'stand',
      'alt', coalesce((st ->> 'stand')::timestamptz < now() - interval '3 days', false),
      'link', st -> 'link', 'fehler', st -> 'fehler', 'spiele', '[]'::jsonb);
  end if;
  for e in select * from jsonb_array_elements(sp) loop
    t := null;
    select * into t from anw_termin where gruppe = p_gruppe and nuliga_schluessel = e ->> 'schluessel';
    gesehen := gesehen || (e ->> 'schluessel');
    if t.id is null then
      continue when (e ->> 'datum')::date < current_date;            -- vergangene nicht mehr vorschlagen
      -- schon von Hand eingetragenes Spiel am selben Tag? Dann nicht vorab anhaken, beim Übernehmen verbinden
      liste := liste || (e || jsonb_build_object('status', 'neu', 'vorhanden',
        (select to_jsonb(v.id) from anw_termin v where v.gruppe = p_gruppe and v.art = 'spiel' and v.nuliga_schluessel is null
           and v.datum = (e ->> 'datum')::date order by v.beginn nulls last limit 1)));
    elsif (t.nuliga_stand ->> 'datum') is distinct from (e ->> 'datum') or (t.nuliga_stand ->> 'zeit') is distinct from (e ->> 'zeit')
       or coalesce(t.nuliga_stand ->> 'ort', '') is distinct from coalesce(e ->> 'ort', '') then
      liste := liste || (e || jsonb_build_object('status', 'geaendert', 'termin', t.id,
        'alt', jsonb_build_object('datum', t.datum, 'zeit', to_char(t.beginn, 'HH24:MI'), 'ort', t.ort)));
    else
      liste := liste || (e || jsonb_build_object('status', 'ok', 'termin', t.id));
    end if;
  end loop;
  -- übernommene Spiele, die es in nuLiga nicht mehr gibt (abgesetzt?) – nur kommende
  for t in select * from anw_termin where gruppe = p_gruppe and nuliga_schluessel is not null
             and not (nuliga_schluessel = any (gesehen)) and datum >= current_date loop
    liste := liste || jsonb_build_object('status', 'fehlt', 'termin', t.id, 'schluessel', t.nuliga_schluessel,
      'datum', t.datum, 'zeit', to_char(t.beginn, 'HH24:MI'), 'gegner', t.titel, 'heim', t.heim, 'ort', t.ort);
  end loop;
  return jsonb_build_object('verbunden', true, 'team', g.nuliga_team, 'stand', st -> 'stand', 'link', st -> 'link',
    'alt', coalesce((st ->> 'stand')::timestamptz < now() - interval '3 days', false),
    'fehler', st -> 'fehler', 'spiele', liste);
end $$;

-- Gruppe mit einer Staffel verbinden (p_staffel null = trennen)
create or replace function public.anw_t_nuliga_setzen(p_gruppe uuid, p_staffel text, p_team text) returns void
language plpgsql security definer set search_path = public as $$
declare ok boolean;
begin
  if not anw_darf(p_gruppe, true) then raise exception 'Keine Berechtigung.'; end if;
  if p_staffel is not null then
    if length(coalesce(trim(p_team), '')) not between 1 and 80 then raise exception 'Bitte den Teamnamen wie auf nuLiga angeben.'; end if;
    if to_regclass('public.tw_nuliga_staffel') is null then raise exception 'nuLiga ist auf diesem Server nicht eingerichtet.'; end if;
    execute 'select exists (select 1 from public.tw_nuliga_staffel where id = $1)' into ok using p_staffel;
    if not ok then raise exception 'Diese nuLiga-Staffel ist unbekannt – bitte zuerst in trainerwerk eintragen.'; end if;
  end if;
  update anw_gruppe set nuliga_staffel = p_staffel, nuliga_team = case when p_staffel is null then null else trim(p_team) end
   where id = p_gruppe;
end $$;

-- Mögliche Staffeln: Teams der MTV-Teamseite (öffentlich); die trainerwerk-Mannschaft gibt die Seite selbst mit
create or replace function public.anw_t_nuliga_quellen() returns jsonb
language plpgsql security definer set search_path = public as $$
declare r jsonb;
begin
  if not (anw_ist_trainer() or anw_ist_sparte()) then raise exception 'Keine Berechtigung.'; end if;
  if to_regclass('public.mtvteam_eintrag') is null then return '[]'; end if;
  execute 'select coalesce(jsonb_agg(jsonb_build_object(''staffel'', staffel, ''team'', team, ''name'', name, ''liga'', liga)
            order by reihenfolge, name), ''[]'') from public.mtvteam_eintrag' into r;
  return r;
end $$;

-- Spiele übernehmen bzw. Verlegung bestätigen (Werte kommen vom Server, nicht von der Seite)
create or replace function public.anw_t_nuliga_uebernehmen(p_gruppe uuid, p_schluessel text[]) returns int
language plpgsql security definer set search_path = public as $$
declare g anw_gruppe; e jsonb; n int := 0; tid uuid; stand jsonb;
begin
  if not anw_darf(p_gruppe, true) then raise exception 'Keine Berechtigung.'; end if;
  select * into g from anw_gruppe where id = p_gruppe;
  for e in select * from jsonb_array_elements(coalesce(anw_nuliga_spiele(g), '[]')) loop
    continue when not ((e ->> 'schluessel') = any (p_schluessel));
    stand := jsonb_build_object('datum', e ->> 'datum', 'zeit', e ->> 'zeit', 'ort', coalesce(e ->> 'ort', ''));
    tid := null;
    select id into tid from anw_termin where gruppe = p_gruppe and nuliga_schluessel = e ->> 'schluessel';
    if tid is null then          -- von Hand eingetragenes Spiel am selben Tag: verbinden (Zu-/Absagen bleiben)
      select id into tid from anw_termin where gruppe = p_gruppe and art = 'spiel' and nuliga_schluessel is null
         and datum = (e ->> 'datum')::date order by beginn nulls last limit 1;
      if tid is not null then
        update anw_termin set nuliga_schluessel = e ->> 'schluessel', nuliga_stand = stand,
               beginn = coalesce(nullif(e ->> 'zeit', '')::time, beginn), ort = coalesce(left(nullif(e ->> 'ort', ''), 120), ort)
         where id = tid;
        n := n + 1;
        continue;
      end if;
    end if;
    if tid is null then
      insert into anw_termin (gruppe, art, datum, beginn, titel, heim, ort, nuliga_schluessel, nuliga_stand)
      values (p_gruppe, 'spiel', (e ->> 'datum')::date, nullif(e ->> 'zeit', '')::time, left(e ->> 'gegner', 80),
              (e ->> 'heim')::boolean, left(nullif(e ->> 'ort', ''), 120), e ->> 'schluessel', stand);
    else
      -- „verlegt“ nur, wenn sich Datum, Zeit oder Ort wirklich ändern
      update anw_termin set datum = (e ->> 'datum')::date, beginn = nullif(e ->> 'zeit', '')::time,
             ort = coalesce(left(nullif(e ->> 'ort', ''), 120), ort), nuliga_stand = stand,
             geaendert = case when datum is distinct from (e ->> 'datum')::date or beginn is distinct from nullif(e ->> 'zeit', '')::time
                                or ort is distinct from coalesce(left(nullif(e ->> 'ort', ''), 120), ort) then now() else geaendert end
       where id = tid;
    end if;
    n := n + 1;
  end loop;
  return n;
end $$;

-- Abweichung ignorieren: nuLiga-Stand als gesehen merken, Termin bleibt; in nuLiga verschwunden → Verknüpfung lösen
create or replace function public.anw_t_nuliga_ignorieren(p_termin uuid) returns void
language plpgsql security definer set search_path = public as $$
declare t anw_termin; g anw_gruppe; e jsonb;
begin
  select * into t from anw_termin where id = p_termin;
  if t.id is null or not anw_darf(t.gruppe, true) then raise exception 'Keine Berechtigung.'; end if;
  select * into g from anw_gruppe where id = t.gruppe;
  if jsonb_array_length(coalesce(anw_nuliga_spiele(g), '[]')) = 0 then
    raise exception 'nuLiga-Daten sind gerade nicht verfügbar – bitte später erneut versuchen.';
  end if;
  select x into e from jsonb_array_elements(coalesce(anw_nuliga_spiele(g), '[]')) x where x ->> 'schluessel' = t.nuliga_schluessel;
  if e is null then update anw_termin set nuliga_schluessel = null, nuliga_stand = null where id = p_termin;
  else update anw_termin set nuliga_stand = jsonb_build_object('datum', e ->> 'datum', 'zeit', e ->> 'zeit', 'ort', coalesce(e ->> 'ort', ''))
        where id = p_termin; end if;
end $$;

-- Meldungen für trainerwerk: Abweichungen in allen Gruppen, die das Konto bearbeiten darf
create or replace function public.anw_t_nuliga_meldungen() returns jsonb
language plpgsql security definer set search_path = public as $$
declare g record; r jsonb := '[]'; x jsonb; e jsonb;
begin
  if not anw_ist_trainer() then return '[]'; end if;
  for g in select id, name from anw_gruppe where nuliga_staffel is not null and anw_darf(id, true) loop
    x := anw_t_nuliga(g.id);
    for e in select * from jsonb_array_elements(coalesce(x -> 'spiele', '[]')) loop
      if e ->> 'status' in ('geaendert', 'fehlt') then
        r := r || (e || jsonb_build_object('gruppe', g.id, 'gruppe_name', g.name, 'link', x -> 'link'));
      end if;
    end loop;
  end loop;
  return r;
end $$;

revoke all on function public.anw_nuliga_spiele(public.anw_gruppe), public.anw_t_nuliga(uuid),
  public.anw_t_nuliga_setzen(uuid, text, text), public.anw_t_nuliga_quellen(), public.anw_t_nuliga_uebernehmen(uuid, text[]),
  public.anw_t_nuliga_ignorieren(uuid), public.anw_t_nuliga_meldungen() from public, anon, authenticated;
grant execute on function public.anw_t_nuliga(uuid), public.anw_t_nuliga_setzen(uuid, text, text), public.anw_t_nuliga_quellen(),
  public.anw_t_nuliga_uebernehmen(uuid, text[]), public.anw_t_nuliga_ignorieren(uuid), public.anw_t_nuliga_meldungen() to authenticated;

notify pgrst, 'reload schema';
