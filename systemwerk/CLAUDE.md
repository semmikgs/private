# CLAUDE.md – systemwerk

Systemwerk läuft auf der **lehrkram-Plattform** (selbst gehostet, Repo `semmikgs/lehrkram-plattform`,
dort steht in CLAUDE.md das allgemeine Muster). Wichtig für Änderungen hier:

- Anmeldung/Speichern nur über `js/cloud.js` (`SW.Cloud`), das intern `/lib/lehrkram.js` nutzt.
  Die Schnittstelle von `SW.Cloud` stabil halten – Spiel, Kolonie und Lehrerbereich hängen daran.
- `/lib/lehrkram.js` muss in jeder Seite **vor** `js/cloud.js` eingebunden bleiben.
- Lerngruppen, Namen und Codes werden unter `/konto/` verwaltet, nicht in systemwerk.
- Datenbank: `setup/lehrkram.sql` (Schema `systemwerk`: loesung, versuch, kolonie).
  Neue Spalten/Tabellen → SQL ergänzen und in der Commit-Nachricht erwähnen; sie werden auf dem Server eingespielt.
- `setup/supabase.sql`, `setup/edge-function/` und `setup/EINRICHTUNG.md` beschreiben die alte
  Supabase-Cloud-Variante und werden nicht mehr verwendet.
- Auf GitHub Pages fehlt `/lib/lehrkram.js` → dort läuft Systemwerk ohne Anmeldung (nur lokal gespeichert).
