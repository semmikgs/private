# Übungsleiter-Abrechnung – Server-Paket (lokales Supabase)

Zum Import auf den eigenen Server. Einrichtung: siehe **CLAUDE.md** (Claude Code im Ordner starten: „Richte die Abrechnung nach CLAUDE.md ein“).

- `mtv/` – MTV-Version (Original-Formular als PDF-Vorlage)
- `allgemein/` – für jeden Verein: Name, Ort, Logo und Farbe in `config.js`, neutrales Formular

Funktionen wie in der GitHub-Version (`../abrechnung`): Zugang per Code/Link ohne E-Mail, Admin-Seite `admin.html`, mehrere Gruppen je Übungsleiter, Zeiten je Trainingstag, Ferien werden ausgelassen, Quartale abschließen/wieder öffnen, PDF-Export, IBAN nur beim Druck.

Unterschied zur GitHub-Version: Supabase-Adresse/Key, Präfix und Vereinsdaten stehen in `config.js`; pdf-lib liegt lokal in `lib/` (kein CDN). Startet ohne Datenübernahme aus der Cloud.
