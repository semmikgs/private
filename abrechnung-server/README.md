# Übungsleiter-Abrechnung – Server-Paket

- `mtv/` – MTV-Version (Original-Formular als PDF-Vorlage), läuft auf **https://lehrkram.de/handball/abrechnung/**. Hinweise für den Server: **CLAUDE.md**.
- `allgemein/` – Paket für andere Vereine/Server: Name, Ort, Logo und Farbe in `config.js`, neutrales Formular.

Funktionen: Zugang per Code/Link ohne E-Mail, Admin-Seite `admin.html` (lehrkram-Konto, Admin der Plattform), mehrere Gruppen je Übungsleiter, Zeiten je Trainingstag, Ferien werden ausgelassen, Quartale abschließen/wieder öffnen, PDF-Export, IBAN nur beim Druck. Keine externen Server, pdf-lib liegt lokal in `lib/`. Startet leer, ohne Datenübernahme aus der Cloud.

## Welche Daten gespeichert werden (mtv/, für die Datenschutzerklärung)

**Auf dem Server (Tabelle `public.mtv_users`), je Übungsleiter:**
- Name (vom Admin angelegt)
- Prüfsumme (SHA-256) des Zugangscodes – der Code selbst wird nicht gespeichert
- Abrechnungsdaten: Name, Vorname wie auf dem Formular, Sportangebot, Sportstätte, Anlass, Stundensatz, Gruppen, Trainingstage und -zeiten, abgeschlossene Quartale
- Zeitpunkte: angelegt, zuletzt gespeichert, zuletzt aktiv

**Im Browser (localStorage) des Übungsleiters:** Zugangscode und eine Kopie der Abrechnungsdaten (damit es ohne Netz in der Halle funktioniert).

**Admin:** Anmeldung über das lehrkram-Konto (Sitzung im localStorage, wie bei allen lehrkram-Tools).

**Verknüpfung mit dem lehrkram-Konto (freiwillig):** Wer auf lehrkram.de angemeldet ist (z. B. über trainerwerk), gibt einmal seinen Code ein; in `mtv_users.nutzer` steht dann die Konto-ID. Danach öffnet sich die Abrechnung ohne Code. Lösen unter Einstellungen.

**Nicht gespeichert:** IBAN (nur beim Drucken abgefragt und ins PDF geschrieben). Keine Cookies, kein Tracking, keine externen Dienste.

Löschen: Der Admin löscht einen Übungsleiter samt allen Daten in `admin.html`.
