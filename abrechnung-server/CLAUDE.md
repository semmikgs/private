# Einrichtung auf dem eigenen Server (Anleitung für Claude Code)

Dieser Ordner enthält die Übungsleiter-Abrechnung als statische Web-App für ein **lokales (selbst gehostetes) Supabase**:

| Ordner | Zweck | Präfix in Supabase | Codes |
|---|---|---|---|
| `mtv/` | MTV Schwarmstedt, füllt das Original-Formular `lib/vorlage.pdf` | `mtv_` | `MTV-XXXX-XXXX` |
| `allgemein/` | beliebiger Verein, Logo/Farbe/Name in `config.js`, PDF wird selbst erzeugt | `abr_` | `ABR-XXXX-XXXX` |

Beide können parallel im selben Supabase laufen (getrennte Tabellen). Keine Build-Schritte, keine externen CDNs – reine HTML/JS-Dateien.

## Arbeitsweise
- Ole möchte kurze Rückfragen **vor** größeren Schritten. Vor jedem Eingriff in bestehende Server-Konfiguration (Webserver, Tunnel, Supabase-`.env`) kurz bestätigen lassen.
- Nichts Bestehendes überschreiben; bei Unklarheit nachfragen.
- Den `SERVICE_ROLE_KEY` **niemals** in Dateien unter dem Web-Root schreiben – im Browser nur der `ANON_KEY`.

## Schritte

1. **Bestandsaufnahme (nur lesen):**
   - Wo liegt das Supabase-Docker-Setup (`docker compose ps`, Ordner mit `.env`)? Daraus `ANON_KEY`, `SERVICE_ROLE_KEY`, `SUPABASE_PUBLIC_URL`/`API_EXTERNAL_URL` und Kong-Port (meist 8000) ermitteln.
   - Ist die Supabase-API **von außen** erreichbar (z. B. Cloudflare Tunnel auf eine Subdomain)? Die App läuft auf den Handys der Übungsleiter – `localhost` reicht nicht.
   - Welcher Webserver liefert die Tools aus (nginx/Caddy/cloudflared → Ordner)? Wo liegen die anderen Tools?

2. **Ole fragen:** Welche Version(en) installieren? Unter welcher Adresse/welchem Pfad? Welche Admin-Mail (bestehendes Supabase-Konto oder neu anlegen)?

3. **Dateien kopieren:** gewünschten Ordner (`mtv/` und/oder `allgemein/`) in den Web-Root kopieren.

4. **`config.js` im Zielordner ausfüllen:** `supabaseUrl` = öffentliche API-Adresse (ohne `/rest/v1`), `supabaseKey` = `ANON_KEY`. Bei `allgemein/` zusätzlich Vereinsdaten, Farbe und Logo (PNG/JPG nach `lib/`) mit Ole abstimmen.

5. **Admin-Konto** (falls noch nicht vorhanden) über die GoTrue-Admin-API anlegen – Passwort gibt Ole vor:
   ```bash
   curl -s -X POST "$SUPABASE_URL/auth/v1/admin/users" \
     -H "apikey: $SERVICE_ROLE_KEY" -H "Authorization: Bearer $SERVICE_ROLE_KEY" -H "Content-Type: application/json" \
     -d '{"email":"ADMIN@MAIL","password":"PASSWORT","email_confirm":true}'
   ```

6. **Datenbank einrichten:** In `setup.sql` des Ordners `ADMIN-MAIL-HIER` durch die Admin-Mail ersetzen (Kopie, nicht das Original im Repo ändern) und ausführen, z. B.:
   ```bash
   docker exec -i supabase-db psql -U postgres -d postgres < setup.sql
   ```
   Die letzte Ausgabe muss die Admin-Mail zeigen. Das Skript ist wiederholbar.

7. **Prüfen:**
   ```bash
   # muss mit "Code ungültig" antworten (nicht 404/401)
   curl -s -X POST "$SUPABASE_URL/rest/v1/rpc/mtv_get" -H "apikey: $ANON_KEY" -H "Authorization: Bearer $ANON_KEY" \
     -H "Content-Type: application/json" -d '{"p_code":"MTV-AAAA-AAAA"}'
   ```
   (bei `allgemein` entsprechend `abr_get` / `ABR-…`). Dann `…/admin.html` im Browser öffnen, anmelden, Test-Zugang anlegen, Link öffnen.
   Falls PostgREST die neuen Funktionen nicht kennt: `docker exec -i supabase-db psql -U postgres -c "NOTIFY pgrst, 'reload schema';"`

8. **Empfehlung (nach Rückfrage):** Selbstregistrierung abschalten (`DISABLE_SIGNUP=true` in der Supabase-`.env`, danach `docker compose up -d`). Die Übungsleiter brauchen kein Supabase-Konto – nur der Admin.

## Gut zu wissen
- Ferien/Feiertage: `lib/kalender.js` (Niedersachsen, bis Sommer 2028 eingetragen) – für andere Bundesländer/weitere Jahre dort anpassen.
- Nutzer entfernen = in `admin.html` löschen (Daten werden mitgelöscht). Code verloren = „Neuer Code“.
- Die IBAN wird nie gespeichert, nur beim Drucken abgefragt.
- Neue Version einspielen: Ordner ersetzen, aber die ausgefüllte `config.js` (und eigenes Logo) behalten.
