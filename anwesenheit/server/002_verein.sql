-- ============================================================
--  Anwesenheit 002: Vereine (braucht lehrkram-plattform sql/008_verein.sql)
--
--  1) Datenschutz: Die Spartenleitung sieht nur noch Gruppen, deren Besitzer im selben Verein ist
--     wie sie selbst (beide Vereine bekannt). Admin sieht weiter alles. Trainer und Co-Trainer
--     sehen weiter nur ihre eigenen Gruppen. Vorhandene Daten bleiben unverändert.
--  2) Elternseite: anw_eltern_layout(code) liefert nur Name, Kurzname, Farben und Layout-Logo des
--     Vereins, zu dem der Besitzer der Gruppe gehört (keine weiteren Daten).
--
--  Einspielen (mehrfach ausführbar, nach setup.sql):
--    docker exec -i supabase-db psql -U postgres -d postgres -v ON_ERROR_STOP=1 < anwesenheit/server/002_verein.sql
-- ============================================================

-- Darf die Spartenleitung (aktuelles Konto) Gruppen dieses Besitzers sehen?
create or replace function public.anw_sparte_darf(p_besitzer uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and (kern.ist_admin() or (
    exists (select 1 from public.anw_sparte s where s.nutzer = auth.uid())
    and kern.verein_von(p_besitzer) is not null
    and kern.verein_von(p_besitzer) = kern.verein_von(auth.uid())))
$$;

-- wie in setup.sql, Lesen für die Spartenleitung jetzt nur im eigenen Verein
create or replace function public.anw_darf(g uuid, schreiben boolean) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.anw_gruppe gr
    where gr.id = g and (
      (public.anw_ist_trainer() and (gr.besitzer = auth.uid() or kern.ist_admin()
        or exists (select 1 from public.anw_cotrainer c where c.gruppe = gr.id and c.nutzer = auth.uid())))
      or (not schreiben and public.anw_ist_sparte() and public.anw_sparte_darf(gr.besitzer))))
$$;

-- wie in setup.sql, Übersicht nur über Gruppen des eigenen Vereins (Admin: alle)
create or replace function public.anw_s_uebersicht(p_von date, p_bis date) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not anw_ist_sparte() then raise exception 'Nur für die Spartenleitung.'; end if;
  return coalesce((
    with g0 as (select * from anw_gruppe where anw_sparte_darf(besitzer)),
    z as (
      select g.id gid, t.id tid, t.art, x.antwort, x.grund,
             (x.antwort = 'nein' and x.antwort_von = 'eltern' and x.antwort_am > anw_frist(t)) spaet,
             anw_eff_antwort(t, x) ea, anw_eff_da(t, x) ed
      from g0 g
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
    from g0 g), '[]');
end $$;

-- Elternseite: Aussehen nach dem Verein des Gruppenbesitzers (nur Layout, keine Daten). null = neutral
create or replace function public.anw_eltern_layout(p_code text) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare b uuid; v uuid; erg jsonb;
begin
  select g.besitzer into b from anw_spieler s join anw_gruppe g on g.id = s.gruppe
   where s.code_hash = anw_hash(p_code) and s.aktiv;
  if b is null then raise exception 'Code ungültig'; end if;
  v := kern.verein_von(b);
  if v is null then return null; end if;
  select jsonb_build_object('kennung', x.kennung, 'name', x.name, 'kurz', x.kurz, 'farben', x.farben, 'logo_layout', x.logo_layout)
    into erg from kern.verein x where x.id = v;
  return erg;
end $$;

-- ---------- Rechte ----------
revoke all on function public.anw_sparte_darf(uuid), public.anw_darf(uuid, boolean),
  public.anw_s_uebersicht(date, date), public.anw_eltern_layout(text) from public, anon, authenticated;
grant execute on function public.anw_s_uebersicht(date, date) to authenticated;
grant execute on function public.anw_eltern_layout(text) to anon, authenticated;

notify pgrst, 'reload schema';
