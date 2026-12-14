#!/usr/bin/env bash
# Prüft, ob Systemwerk auf dem Server vollständig läuft.
# Aufruf: ./pruefen.sh [https://lehrkram.de] [~/docker/supabase/.env]
set -uo pipefail
BASIS="${1:-https://lehrkram.de}"
ENVDATEI="${2:-$HOME/docker/supabase/.env}"
ok=0; fehler=0
gut()  { echo "  ok    $1"; ok=$((ok+1)); }
schlecht() { echo "  FEHL  $1"; fehler=$((fehler+1)); }
status() { curl -s -o /dev/null -w '%{http_code}' "$@"; }

echo "1) Dateien im Netz ($BASIS)"
for p in /systemwerk/ /systemwerk/colony.html /systemwerk/lehrer.html /systemwerk/js/cloud.js \
         /systemwerk/js/colony-sim.js /systemwerk/js/colony-tutorial.js /systemwerk/vendor/three.min.js \
         /systemwerk/vendor/blockly_compressed.js /lib/lehrkram.js; do
  c=$(status "$BASIS$p"); [ "$c" = 200 ] && gut "$p" || schlecht "$p → HTTP $c"
done
for p in /systemwerk/server/ANLEITUNG.md /systemwerk/server/lehrkram.sql /systemwerk/CLAUDE.md /systemwerk/tests/colony.test.js; do
  c=$(status "$BASIS$p"); [ "$c" != 200 ] && gut "nicht öffentlich: $p" || schlecht "$p ist öffentlich erreichbar!"
done

echo "2) Datenbank (Schema systemwerk über die REST-API)"
KEY=""
[ -f "$ENVDATEI" ] && KEY=$(grep -E '^ANON_KEY=' "$ENVDATEI" | cut -d= -f2- | tr -d '"')
if [ -z "$KEY" ]; then KEY=$(curl -s "$BASIS/lib/lehrkram.js" | grep -oE "sb_publishable_[A-Za-z0-9_-]+" | head -1); fi
if [ -z "$KEY" ]; then schlecht "kein öffentlicher Schlüssel gefunden"; else
  # Ohne Anmeldung darf nichts lesbar sein, das Schema muss aber bekannt sein (Fehler 42501 statt PGRST106)
  ant=$(curl -s "$BASIS/rest/v1/loesung?select=nutzer&limit=1" -H "apikey: $KEY" -H "Accept-Profile: systemwerk")
  if echo "$ant" | grep -q 'PGRST106\|not.*exposed\|Invalid schema'; then schlecht "Schema systemwerk nicht freigegeben (PGRST_DB_SCHEMAS ergänzen): $ant"
  elif echo "$ant" | grep -q '42501\|permission denied'; then gut "Schema systemwerk erreichbar, anonym gesperrt"
  elif [ "$ant" = "[]" ]; then schlecht "anonym lesbar (leere Liste) – Rechte prüfen: $ant"
  else schlecht "unerwartete Antwort: $ant"; fi
fi

echo "3) Tabellen und Regeln (falls psql im Container erreichbar)"
if command -v docker >/dev/null && docker ps --format '{{.Names}}' | grep -q '^supabase-db$'; then
  q() { docker exec -i supabase-db psql -U postgres -tAc "$1" 2>/dev/null; }
  [ "$(q "select count(*) from information_schema.tables where table_schema='systemwerk' and table_name in ('loesung','versuch','kolonie','gruppe')")" = 4 ] && gut "Tabellen loesung, versuch, kolonie, gruppe" || schlecht "Tabellen fehlen – server/lehrkram.sql einspielen"
  [ "$(q "select count(*) from pg_policies where schemaname='systemwerk'")" -ge 16 ] && gut "Zugriffsregeln vorhanden" || schlecht "Zugriffsregeln fehlen"
  [ "$(q "select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='systemwerk' and p.proname='kolonie_frei'")" = 1 ] && gut "Funktion kolonie_frei (Mars-Freigabe)" || schlecht "Funktion kolonie_frei fehlt – server/lehrkram.sql erneut einspielen"
  [ "$(q "select pfad from kern.tool where id='systemwerk'")" = "/systemwerk/" ] && gut "kern.tool: systemwerk → /systemwerk/" || schlecht "kern.tool-Eintrag fehlt (lehrkram-plattform sql/001 + 002)"
else echo "  –     übersprungen (kein Container supabase-db)"; fi

echo "4) Simulationstests (falls node installiert)"
QUELLE="${QUELLE:-$HOME/quellen/private}"
if command -v node >/dev/null && [ -d "$QUELLE/systemwerk/tests" ]; then
  for t in "$QUELLE"/systemwerk/tests/*.test.js; do
    if node "$t" >/tmp/sw-test.log 2>&1; then gut "$(basename "$t") – $(tail -1 /tmp/sw-test.log)"; else schlecht "$(basename "$t") – $(tail -1 /tmp/sw-test.log)"; fi
  done
else echo "  –     übersprungen (node oder Quellordner fehlt)"; fi

echo; echo "$ok ok, $fehler Fehler"
[ "$fehler" = 0 ]
