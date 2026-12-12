# Anwesenheit – MTV Handball

Zu- und Absagen für Training und Spiele. Eltern melden sich mit einem persönlichen Code/QR je Kind an,
Trainer verwalten Gruppen, Termine und Spieler, tragen die tatsächliche Anwesenheit nach und sehen eine Statistik.
Die Spartenleitung sieht alle Gruppen.

**Adresse auf dem Server:** Ordner `anwesenheit/` → **https://lehrkram.de/handball/anwesenheit/**
(Eintrag in `~/server-admin/tools.conf`). Es gelten die `TOOL-VORGABEN.md` aus `semmikgs/lehrkram-plattform`.

| Seite | Für wen | Anmeldung |
|---|---|---|
| `index.html` | Eltern | Code bzw. QR-Link `?code=ANW-XXXX-XXXX`, mehrere Kinder pro Gerät |
| `trainer.html` | Trainer, Co-Trainer, Spartenleitung, Admin | lehrkram-Konto (Bereich Handball, über `/lib/lehrkram.js`) |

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

## Aufgaben auf dem Server
1. Datenbank einspielen (mehrfach ausführbar, nichts vorher ausfüllen):
   ```bash
   docker exec -i supabase-db psql -U postgres -d postgres -v ON_ERROR_STOP=1 < anwesenheit/server/setup.sql
   ```
   Tabellen/Funktionen mit Präfix `anw_` im Schema `public` (kein eigenes Schema, PGRST_DB_SCHEMAS bleibt).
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

**Im Browser (localStorage):** Eltern: Code(s) und letzte Termin-Liste (für die Anzeige ohne Netz). Trainer: gewählte Gruppe, Trainername für die PDF-Liste,
Sitzung des lehrkram-Kontos (wie alle lehrkram-Tools). Keine Cookies, kein Tracking, keine externen Dienste
(QR-Erzeugung lokal: `lib/qrcode.mjs`, MIT-Lizenz, Kazuhiko Arase).

**Löschen:** Spieler „Löschen“ entfernt alle seine Zu-/Absagen; „Gruppe löschen“ entfernt Spieler, Termine und Statistik.
„Inaktiv“ sperrt den Code, die Statistik bleibt.
