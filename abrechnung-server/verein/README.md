# Übungsleiter-Abrechnung für alle Vereine (neutrale Version)

**Adresse auf dem Server:** Ordner `abrechnung-server/verein/` → **https://lehrkram.de/handball/abrechnung-verein/**
(Steckbrief `server/lehrkram.json`; der Server richtet den Ordner per Telegram „Einrichten“ ein).
Es gelten die `TOOL-VORGABEN.md` aus `semmikgs/lehrkram-plattform`. Grundlage: Plattform `sql/008_verein.sql`.

Die MTV-Version bleibt unter `/handball/abrechnung/` (Ordner `mtv/`) und wird nur MTV-Mitgliedern angeboten.

| Seite | Für wen | Anmeldung |
|---|---|---|
| `index.html` | Übungsleiter | Code bzw. Link `?c=ABR-XXXX-XXXX`, optional einmal mit dem lehrkram-Konto verknüpfen |
| `admin.html` | Vertreter des Vereins | lehrkram-Konto (Vertreter unter Konto › Mein Verein) |

## So funktioniert es
- Ein Trainer legt unter **Konto › Mein Verein** den Verein an (wird Vertreter) und stellt Name, Farben und Logos ein.
- Der Vertreter verwaltet in `admin.html` die Übungsleiter seines Vereins (anlegen, Code/Link teilen, neuer Code,
  umbenennen, löschen) und die Angaben fürs Formular: voller Vereinsname, Ort, Standard-Stundensatz.
- Übungsleiter tragen ihre Termine ein und erzeugen das Formular als PDF – mit Vereinsname, offiziellem Logo und
  Vereinsfarbe (ohne Logo: nur Name). Die IBAN wird nur beim Drucken abgefragt und **nie gespeichert**.
- Die Daten sind je Verein getrennt: Jeder Zugang gehört zu genau einem Verein; nur dessen Vertreter sieht die Liste.

## Aufgaben auf dem Server
1. Datenbank einspielen (mehrfach ausführbar, nichts vorher ausfüllen, nach Plattform 008):
   `docker exec -i supabase-db psql -U postgres -d postgres -v ON_ERROR_STOP=1 < abrechnung-server/verein/server/setup.sql`
2. Ordner unter `/handball/abrechnung-verein/` ausliefern („Einrichten“).
3. Prüfen: `abr_get` mit falschem Code → „Code ungültig“; `abr_admin_list` als anon → abgewiesen; als Konto ohne
   Vertreterrolle → „Nur der Vertreter eines Vereins …“.

## Welche Daten gespeichert werden (für die Datenschutzerklärung)
**Auf dem Server (Tabellen `public.abr_*`):**
- Zugang (`abr_users`): Name des Übungsleiters (wie vom Vertreter eingetragen), Verein, Prüfsumme (SHA-256) des Codes
  (nicht der Code selbst), optional Verknüpfung mit einem lehrkram-Konto, angelegt, zuletzt aktiv, zuletzt gespeichert.
- Abrechnungsdaten (`abr_users.data`): Name auf dem Formular, Gruppen/Angebote mit Sportstätte, Anlass, Stundensatz und
  Trainingszeiten, je Quartal die Termine (Datum, von–bis, Anlass) und der Abgabestatus.
- Einstellungen je Verein (`abr_verein_einstellung`): voller Vereinsname, Ort, Standard-Stundensatz.
- Name, Kurzname, Farben und Logos des Vereins liegen in der Plattform (Konto › Mein Verein) und werden nur gelesen.

**Nicht gespeichert:** IBAN/Bankdaten (nur im Browser beim Erzeugen des PDF), keine E-Mail-Adressen der Übungsleiter.

**Sichtbarkeit:** Übungsleiter sehen nur ihre eigenen Daten. Der Vertreter des Vereins sieht die Liste der Zugänge seines
Vereins (Name, Datumsangaben, ggf. verknüpftes Konto) – nicht die Abrechnungsdaten. Andere Vereine sehen nichts.

**Im Browser (localStorage):** Code, letzte Kopie der eigenen Abrechnungsdaten und Vereinsangaben (für die Nutzung
ohne Netz in der Halle), Hell/Dunkel-Einstellung, Sitzung des lehrkram-Kontos. Keine Cookies, kein Tracking,
keine externen Dienste (PDF-Erzeugung lokal mit `lib/pdf-lib.min.js`, MIT-Lizenz).
