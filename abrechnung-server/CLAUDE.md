# Übungsleiter-Abrechnung – Hinweise für Claude Code auf dem Server

| Ordner | Zweck | Präfix in Supabase | Codes |
|---|---|---|---|
| `mtv/` | MTV Schwarmstedt, läuft auf **https://lehrkram.de/handball/abrechnung/**, füllt das Original-Formular `lib/vorlage.pdf` | `mtv_` | `MTV-XXXX-XXXX` |
| `verein/` | Alle Vereine auf lehrkram.de, **https://lehrkram.de/handball/abrechnung-verein/**; Verein aus dem Konto, verwaltet vom Vertreter (siehe `verein/README.md`) | `abr_` | `ABR-XXXX-XXXX` |
| `allgemein/` | Paket für andere Vereine/Server (Name, Logo, Farbe in `config.js`), **nicht** auf lehrkram.de (gleicher Präfix wie `verein/` – nie beide auf demselben Server einspielen) | `abr_` | `ABR-XXXX-XXXX` |

Für alles, was auf lehrkram.de läuft, gilt `TOOL-VORGABEN.md` im Repo `semmikgs/lehrkram-plattform`.

## mtv/ auf lehrkram.de
Alles steht fertig im Repo, auf dem Server wird **nichts** ausgefüllt oder kopiert:
- `config.js`: Adresse = `location.origin`, öffentlicher Schlüssel, Präfix `mtv`.
- Admin ist, wer auf der Plattform Admin ist (`kern.ist_admin()`). Keine eigene Admin-Tabelle, keine Admin-Mail.
- `admin.html` nutzt `/lib/lehrkram.js`: Wer unter `/konto/` angemeldet ist, wird übernommen, sonst Anmeldung mit dem lehrkram-Konto.
- Die Übungsleiter brauchen kein Konto, nur ihren Code bzw. Link.

### Datenbank
- `mtv/server/setup.sql` ist mehrfach ausführbar, ohne Vorarbeit und ohne `begin`/`commit`. Steckbrief: `mtv/server/lehrkram.json`.
- Eingespielt wird nach Oles Freigabe per Telegram (Ablauf siehe `TOOL-VORGABEN.md`). Bei jeder SQL-Änderung `hinweis` in `lehrkram.json` aktualisieren.
- Prüfen: `mtv_get` mit falschem Code meldet „Code ungültig“, `mtv_admin_list` ohne Anmeldung wird abgewiesen.

**Nichts an der Plattform ändern:** Registrierung bleibt an, keine Änderungen an `auth`, `kern` oder der Supabase-`.env`.

## Gut zu wissen
- Ferien/Feiertage: `lib/kalender.js` (Niedersachsen, bis Sommer 2028).
- Nutzer entfernen = in `admin.html` löschen (Daten werden mitgelöscht). Code verloren = „Neuer Code“.
- Die IBAN wird nie gespeichert, nur beim Drucken abgefragt.
- Ole möchte kurze Rückfragen **vor** größeren Schritten. Der `SERVICE_ROLE_KEY` gehört nie in ausgelieferte Dateien.
