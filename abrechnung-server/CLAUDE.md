# Übungsleiter-Abrechnung – Hinweise für Claude Code auf dem Server

| Ordner | Zweck | Präfix in Supabase | Codes |
|---|---|---|---|
| `mtv/` | MTV Schwarmstedt, läuft auf **https://lehrkram.de/handball/abrechnung/**, füllt das Original-Formular `lib/vorlage.pdf` | `mtv_` | `MTV-XXXX-XXXX` |
| `allgemein/` | Paket für andere Vereine/Server (Name, Logo, Farbe in `config.js`), **nicht** auf lehrkram.de | `abr_` | `ABR-XXXX-XXXX` |

Für alles, was auf lehrkram.de läuft, gilt `TOOL-VORGABEN.md` im Repo `semmikgs/lehrkram-plattform`.

## mtv/ auf lehrkram.de
Alles steht fertig im Repo, auf dem Server wird **nichts** ausgefüllt oder kopiert:
- `config.js`: Adresse = `location.origin`, öffentlicher Schlüssel, Präfix `mtv`.
- Admin ist, wer auf der Plattform Admin ist (`kern.ist_admin()`). Keine eigene Admin-Tabelle, keine Admin-Mail.
- `admin.html` nutzt `/lib/lehrkram.js`: Wer unter `/konto/` angemeldet ist, wird übernommen, sonst Anmeldung mit dem lehrkram-Konto.
- Die Übungsleiter brauchen kein Konto, nur ihren Code bzw. Link.

### Aufgaben auf dem Server
1. Nach Änderungen an `mtv/setup.sql` die Datei einspielen (mehrfach ausführbar, ohne Vorarbeit):
   ```bash
   docker exec -i supabase-db psql -U postgres -d postgres -v ON_ERROR_STOP=1 < mtv/setup.sql
   ```
   Die letzte Ausgabe zeigt die Admins der Plattform. Danach ggf. `NOTIFY pgrst, 'reload schema';`.
2. Prüfen: `mtv_get` mit einem falschen Code muss „Code ungültig“ melden (nicht 404/401), `mtv_admin_list` als anon muss abgewiesen werden.
3. Im Browser `…/handball/abrechnung/admin.html` öffnen, Test-Zugang anlegen, Link öffnen, Test-Zugang wieder löschen.

**Nichts an der Plattform ändern:** Registrierung bleibt an, keine Änderungen an `auth`, `kern` oder der Supabase-`.env`.

## Gut zu wissen
- Ferien/Feiertage: `lib/kalender.js` (Niedersachsen, bis Sommer 2028).
- Nutzer entfernen = in `admin.html` löschen (Daten werden mitgelöscht). Code verloren = „Neuer Code“.
- Die IBAN wird nie gespeichert, nur beim Drucken abgefragt.
- Ole möchte kurze Rückfragen **vor** größeren Schritten. Der `SERVICE_ROLE_KEY` gehört nie in ausgelieferte Dateien.
