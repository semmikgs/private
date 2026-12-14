# CLAUDE.md – systemwerk

Systemwerk läuft auf der **lehrkram-Plattform** (selbst gehostet, Repo `semmikgs/lehrkram-plattform`,
dort steht in CLAUDE.md das allgemeine Muster). Wichtig für Änderungen hier:

- Anmeldung/Speichern nur über `js/cloud.js` (`SW.Cloud`), das intern `/lib/lehrkram.js` nutzt.
  Die Schnittstelle von `SW.Cloud` stabil halten – Spiel, Kolonie und Lehrerbereich hängen daran.
- `/lib/lehrkram.js` muss in jeder Seite **vor** `js/cloud.js` eingebunden bleiben.
- Lerngruppen, Namen und Codes werden unter `/konto/` verwaltet, nicht in systemwerk.
- Datenbank: `server/lehrkram.sql` (Schema `systemwerk`: loesung, versuch, kolonie, gruppe + Funktion kolonie_frei).
- Lehrkraft-Modus (alle Level, `?lehrer`, `?europa`) nur mit geprüftem lehrkram-Konto (`Cloud.istLehrkraft()`, Konto „aktiv“).
- Mars-Kolonie: ohne Code offen; mit Code nur, wenn die Lehrkraft sie für die Lerngruppe freigibt (Lehrerbereich → Mars-Kolonie).
  Neue Spalten/Tabellen → SQL ergänzen und in der Commit-Nachricht erwähnen; sie werden auf dem Server eingespielt.
- Server-Einrichtung: alles in `server/` (ANLEITUNG.md für Claude auf dem Server, deploy.sh, pruefen.sh, Caddy-Beispiel).
  `deploy.sh` liefert `server/`, `tests/`, `*.md` und `meta.json` nicht aus.
- Die alte Supabase-Cloud-Variante (supabase.sql, Edge Function) wurde entfernt.
- Tests: `node tests/<name>.test.js` (Welten, Engine, Kolonie, Tutorial) – vor jedem Push laufen lassen.
- Auf GitHub Pages fehlt `/lib/lehrkram.js` → dort läuft Systemwerk ohne Anmeldung (nur lokal gespeichert).
