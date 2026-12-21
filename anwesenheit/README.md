# Anwesenheit – Handball (MTV- und neutrale Version)

Zu- und Absagen für Training und Spiele. Eltern melden sich mit einem persönlichen Code/QR je Kind an,
Trainer verwalten Gruppen, Termine und Spieler, tragen die tatsächliche Anwesenheit nach und sehen eine Statistik.
Die Spartenleitung sieht alle Gruppen.

**Adresse auf dem Server:** Ordner `anwesenheit/` → **https://lehrkram.de/handball/anwesenheit/**
(Eintrag in `~/server-admin/tools.conf`). Es gelten die `TOOL-VORGABEN.md` aus `semmikgs/lehrkram-plattform`.

| Seite | Für wen | Anmeldung |
|---|---|---|
| `index.html` | Eltern | Code bzw. QR-Link `?code=ANW-XXXX-XXXX`, mehrere Kinder pro Gerät |
| `trainer.html` | Trainer, Co-Trainer, Spartenleitung, Admin | lehrkram-Konto (über `/lib/lehrkram.js`) |

## Gruppen & Teams (gemeinsame Gruppen der Plattform)
Eine Gruppe der Anwesenheit hängt an einer Gruppe aus Konto › Gruppen & Teams (`anw_gruppe.lerngruppe`), jeder Spieler an
einem Mitglied (`anw_spieler.mitglied`). Namen und Spielerliste kommen von dort und gelten auch im Kader von trainerwerk;
Trikotnummer, Codes, Zu-/Absagen und Statistik bleiben in der Anwesenheit. Abgleich bei jedem Öffnen (`anw_sync`): neue
Mitglieder → neue Spieler ohne Code, Namensänderungen übernehmen, entfernte Mitglieder → inaktiv. Alte Gruppen lassen sich unter
☰ → Gruppe verknüpfen (Zuordnung über gleiche Namen, fehlende werden in der Konto-Gruppe ergänzt).

## nuLiga-Spiele
Eine Gruppe kann mit einer nuLiga-Mannschaft verbunden werden (☰ → Gruppe → nuLiga; Auswahl aus der eigenen
trainerwerk-Einrichtung oder der MTV-Teamseite). Die Anwesenheit ruft nuLiga **nicht selbst** ab, sondern liest nur die
Daten, die trainerwerk/Teamseite ohnehin sparsam holen (`tw_nuliga_staffel`). Unter „Kalender“ stehen noch nicht
übernommene Spiele zum Anhaken bereit; übernommene Spiele merken Spielnummer und Stand. Weicht nuLiga später ab
(Datum, Zeit, Halle) oder fehlt ein Spiel, meldet das die Startseite, der Kalender und trainerwerk – mit Link zur
nuLiga-Seite; der Trainer übernimmt oder ignoriert. Erst nach dem Übernehmen sehen die Eltern die neue Zeit (mit „verlegt“).
Zu- und Absagen bleiben dabei erhalten. ☰ → „Saison einrichten“ führt durch Trainingszeiten, Trainings bis Saisonende
und Spiele (aus nuLiga oder als eingefügte Liste).

## Funktionen
- **Eltern:** kommende Termine (Liste + Kalender), „Dabei“/„Absage“ mit optionalem Grund und Nachricht an den Trainer,
  sehen Vornamen + Zu-/Absage der eigenen Gruppe (keine Gründe), Saisonbilanz des eigenen Kindes.
- **Anwesenheits-Modus** je Gruppe, je Termin änderbar: „alle abwesend – Eltern sagen aktiv zu“ oder
  „alle anwesend – Eltern sagen aktiv ab“. Im Modus „alle anwesend“ gilt ein Kind ohne Absage als dabei und nach
  dem Termin als anwesend; der Trainer korrigiert nur Abweichungen. Eltern sehen den Modus bei jedem Termin.
- **Monatliche Anwesenheitsliste (PDF, MTV-Layout)** je Gruppe: Raster Spieler × Termine (✓ / E entschuldigt /
  F fehlt), Summen und Quote, Training/Spiele/Sonstige wählbar, Unterschriftsfelder. Erzeugt lokal im Browser
  (`lib/pdf-lib.min.js`, MIT-Lizenz), nichts wird hochgeladen.
- **Rückmeldefrist** je Gruppe (Std. vor Beginn bzw. Treffpunkt): danach nur noch Absagen (als „kurzfristig“ markiert).
- **Trainer:** Gruppen mit Trainingszeiten, Termine per Kalender (Mehrfachauswahl) oder „Regelmäßige Trainings bis …“
  (Ferien/Feiertage Niedersachsen werden ausgelassen), Spiele mit Gegner/Heim/Auswärts/Treffpunkt, Termin „fällt aus“,
  Zu-/Absagen für Eltern nachtragen, tatsächliche Anwesenheit („Zusagen → da“), Erinnerungstext für noch Offene teilen,
  Spieler anlegen → Codes + QR-Karten (A4, 8 pro Seite) drucken oder Link teilen, Co-Trainer per E-Mail.
- **Statistik:** je Spieler Termine/Zusagen/Absagen/offen/da/Quote, Rückmeldequote, kurzfristige Absagen, Absagegründe, Verlauf, CSV.
- **Sparte:** Übersicht aller Gruppen (nur lesen); Gruppe antippen öffnet deren Statistik.
- **Admin** (Plattform-Admin): Spartenleitung festlegen.

## MTV- und neutrale Version (eine Codebasis)
- **Trainer:** MTV-Mitglieder (lehrkram-Konto im Verein `mtv`, sql/008 der Plattform) bekommen alles wie bisher (MTV-Logo,
  PDF im MTV-Layout). Alle anderen: Farben und Layout-Logo des eigenen Vereins (oder neutral), PDF mit offiziellem Logo und
  Namen des eigenen Vereins oder ohne Logo, kein MTV-Text.
- **Eltern:** Aussehen nach dem Verein des Gruppenbesitzers (`anw_eltern_layout`, nur Name/Farben/Layout-Logo).
- **Spartenleitung:** sieht nur Gruppen, deren Besitzer im selben Verein ist wie sie selbst (beide Vereine bekannt). Admin sieht alles.
- Hell/Dunkel je Seite (Umschalter im Kopf, nur auf dem Gerät).

## Aufgaben auf dem Server
1. Datenbank einspielen (mehrfach ausführbar, nichts vorher ausfüllen):
   ```bash
   docker exec -i supabase-db psql -U postgres -d postgres -v ON_ERROR_STOP=1 < anwesenheit/server/setup.sql
   ```
   Tabellen/Funktionen mit Präfix `anw_` im Schema `public` (kein eigenes Schema, PGRST_DB_SCHEMAS bleibt).
   Danach `server/002_verein.sql` (braucht Plattform `sql/008_verein.sql`). setup.sql überschreibt die neueren Fassungen aus 002 nicht.
2. `~/server-admin/tools.conf`: `anwesenheit/` unter `/handball/anwesenheit/`.
3. Prüfen: `anw_eltern` mit falschem Code → „Code ungültig“; `anw_t_start` als anon → abgewiesen.
4. Im Browser `…/handball/anwesenheit/trainer.html` öffnen, Testgruppe + Testspieler anlegen, QR-Link öffnen, Testgruppe löschen.

Nichts an der Plattform ändern (kein `kern.tool`-Eintrag nötig – die Eltern-Codes sind eigene Codes, nur als Prüfsumme gespeichert).

## Welche Daten gespeichert werden (für die Datenschutzerklärung)
**Auf dem Server (Tabellen `public.anw_*`):**
- Gruppe: Name, Trainer (Verweis auf das lehrkram-Konto), Co-Trainer, Rückmeldefrist, Anwesenheits-Modus, Trainingszeiten/Ort
- Spieler: Anzeigename (Vorname/Spitzname – sichtbar für die Eltern der Gruppe), optional Trikotnummer, aktiv,
  Prüfsumme (SHA-256) des Zugangscodes (nicht der Code selbst), angelegt, zuletzt aktiv
- Termine: Art, Datum, Uhrzeiten, Ort, Gegner, Heim/Auswärts, Hinweis, fällt aus, ggf. eigener Anwesenheits-Modus
- Teilnahme je Spieler und Termin: Zu-/Absage, optionaler Absagegrund (krank, verletzt, Schule, Familie, Urlaub, Sonstiges),
  optionale Nachricht an den Trainer (max. 200 Zeichen), Zeitpunkt, von Eltern oder Trainer, tatsächlich anwesend
- Spartenleitung: Verweis auf das lehrkram-Konto

**Sichtbarkeit:** Eltern sehen Anzeigenamen und Zu-/Absage der eigenen Gruppe. Gründe und Nachrichten sehen nur Trainer,
Co-Trainer, Spartenleitung und Admin.

**Vereine:** Es werden keine neuen Daten gespeichert. Die Elternseite liest Name, Kurzname, Farben und Layout-Logo des
Vereins, dem der Trainer der Gruppe angehört (aus der Plattform). Die Spartenleitung sieht nur Gruppen des eigenen Vereins.

**Im Browser (localStorage):** Eltern: Code(s), letzte Termin-Liste und Vereins-Aussehen je Code (für die Anzeige ohne Netz), Hell/Dunkel-Einstellung. Trainer: gewählte Gruppe, Trainername für die PDF-Liste,
Sitzung des lehrkram-Kontos (wie alle lehrkram-Tools). Keine Cookies, kein Tracking, keine externen Dienste
(QR-Erzeugung lokal: `lib/qrcode.mjs`, MIT-Lizenz, Kazuhiko Arase).

**Löschen:** Spieler „Löschen“ entfernt alle seine Zu-/Absagen; „Gruppe löschen“ entfernt Spieler, Termine und Statistik.
„Inaktiv“ sperrt den Code, die Statistik bleibt.
