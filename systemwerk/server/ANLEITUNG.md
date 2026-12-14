# Systemwerk auf dem eigenen Server einrichten

Diese Anleitung ist für Claude auf dem Server (`olserver`, Arbeitsordner `~/server-admin`) geschrieben.
Alles, was zum Aufsetzen nötig ist, liegt in diesem Ordner `systemwerk/server/` des Repos `semmikgs/private`.
Ole bittet dich, Systemwerk unter **https://lehrkram.de/systemwerk/** live zu schalten.

## Was Systemwerk ist
- Blockly-Lernspiel Informatik Kl. 9/10: 9 Welten mit je 8 Leveln (`index.html`), dazu die Mars-Kolonie in 3D
  mit Tutorial, Kampagne (12 Kapitel) und freiem Spiel (`colony.html`), Lehrerbereich (`lehrer.html`).
- Reine statische Dateien (HTML/CSS/JS), etwa 2,6 MB. Kein Build-Schritt, kein Node auf dem Server nötig (nur `git` und `rsync`).
- **Autark:** Blockly, Three.js, QR-Code-Bibliothek und Schriften liegen in `vendor/`. Keine CDNs, keine fremden Server.
- Anmeldung und Speichern laufen über die lehrkram-Plattform: `/lib/lehrkram.js` (aus `semmikgs/lehrkram-plattform`),
  eingebunden in jeder Seite vor `js/cloud.js`. Schüler melden sich mit Code an (Codes erzeugt die Lehrkraft unter `/konto/`).
- Ohne Anmeldung läuft alles offline weiter (Fortschritt im Browser).

## Voraussetzungen (sollten schon erfüllt sein)
- Supabase self-hosted in `~/docker/supabase`, Container `supabase-db`, Caddy liefert `lehrkram.de` aus.
- lehrkram-plattform eingespielt: Schema `kern` mit `sql/001_kern.sql` **und** `sql/002_tool_pfad.sql`
  (legt `kern.tool` = `systemwerk`, Pfad `/systemwerk/`, Code-Domain `systemwerk.local` an).
  Prüfen: `docker exec -i supabase-db psql -U postgres -tAc "select id, pfad from kern.tool where id='systemwerk'"`
- `/lib/lehrkram.js` ist unter `https://lehrkram.de/lib/lehrkram.js` erreichbar.
- Der Eintrag für Systemwerk in `seite/daten/tools.json` (lehrkram-plattform) existiert schon.

## Schritte

### 1. Zugriff auf das private Repo
`semmikgs/private` ist privat. Lege einen **Deploy-Key nur mit Lesezugriff** an:
```bash
ssh-keygen -t ed25519 -N "" -f ~/.ssh/deploy_private -C "olserver systemwerk"
cat ~/.ssh/deploy_private.pub   # → Ole trägt ihn auf GitHub unter semmikgs/private → Settings → Deploy keys ein (read-only)
```
In `~/.ssh/config`:
```
Host github-private
  HostName github.com
  IdentityFile ~/.ssh/deploy_private
  IdentitiesOnly yes
```
Dann `REPO=git@github-private:semmikgs/private.git` verwenden (Schritt 2).

### 2. Dateien holen und ausliefern
`deploy.sh` holt per Sparse-Checkout nur den Ordner `systemwerk` und kopiert die öffentlichen Dateien nach `$ZIEL`.
`server/`, `tests/`, alle `.md`-Dateien und `meta.json` werden **nicht** ausgeliefert.
Beim ersten Mal das Repo von Hand sparse holen, dann das Skript daraus nutzen:
```bash
mkdir -p ~/quellen ~/logs
git clone --depth 1 --filter=blob:none --no-checkout git@github-private:semmikgs/private.git ~/quellen/private
git -C ~/quellen/private sparse-checkout set systemwerk && git -C ~/quellen/private checkout main
cp ~/quellen/private/systemwerk/server/deploy.sh ~/server-admin/systemwerk-deploy.sh && chmod +x ~/server-admin/systemwerk-deploy.sh
REPO=git@github-private:semmikgs/private.git ~/server-admin/systemwerk-deploy.sh
```
Den Zielordner (`/srv/lehrkram/systemwerk`) an die Ordnerstruktur anpassen, die Caddy für die anderen Tools nutzt.
Automatisch aktualisieren wie die Plattform (alle 5 Minuten), z. B. per crontab:
```
*/5 * * * * REPO=git@github-private:semmikgs/private.git $HOME/server-admin/systemwerk-deploy.sh >> $HOME/logs/systemwerk-deploy.log 2>&1
```

### 3. Datenbank: Schema `systemwerk`
```bash
docker exec -i supabase-db psql -U postgres -v ON_ERROR_STOP=1 < ~/quellen/private/systemwerk/server/lehrkram.sql
```
Die Datei ist wiederholbar (`create … if not exists`, `drop policy if exists`). Sie legt an:
`systemwerk.loesung` (bestes Ergebnis je Level), `systemwerk.versuch` (jeder Versuch), `systemwerk.kolonie` (Spielstand Mars-Kolonie)
mit Zugriffsregeln: lesen = selbst oder Lehrkraft der Gruppe, schreiben = nur mit aktivem Zugang, löschen = Lehrkraft.

Danach in `~/docker/supabase/.env` das Schema freigeben und die REST-API neu starten:
```
PGRST_DB_SCHEMAS=public,graphql_public,kern,systemwerk     # vorhandene Einträge behalten, systemwerk ergänzen
```
```bash
cd ~/docker/supabase && docker compose up -d rest
```
`deploy.sh` meldet künftig im Log, wenn sich `lehrkram.sql` geändert hat – dann erneut einspielen (nie automatisch).
Die Datei ist mehrfach ausführbar (kein `begin`/`commit`) – erneutes Einspielen ist gefahrlos.

**Änderungen an `lehrkram.sql` (neueste oben):**
- 2026-12-14: neue Tabelle `systemwerk.gruppe` (Mars-Kolonie freigeben je Lerngruppe, nur die Lehrkraft der Gruppe liest/schreibt)
  und Funktion `systemwerk.kolonie_frei()` für Schüler. Keine Änderung an bestehenden Tabellen.
  Nach dem Einspielen `docker compose restart rest` (damit PostgREST die neue Funktion kennt), dann `pruefen.sh`.

### 4. Caddy
Den Block aus `caddy-beispiel.txt` in den bestehenden `lehrkram.de`-Block übernehmen (an das vorhandene Muster anpassen),
dann `caddy validate` und `caddy reload` (bzw. den Container neu laden).

### 5. Prüfen
```bash
bash ~/quellen/private/systemwerk/server/pruefen.sh https://lehrkram.de ~/docker/supabase/.env
```
Erwartet: alle Seiten HTTP 200, `server/`, `tests/`, `.md` NICHT öffentlich, Schema erreichbar aber anonym gesperrt,
3 Tabellen + Regeln, `kern.tool`-Eintrag. Ist `node` installiert, laufen zusätzlich die Simulationstests (alle müssen bestehen).

Danach von Hand im Browser:
1. https://lehrkram.de/systemwerk/ öffnen → Startseite mit Welten, unten Impressum/Datenschutz.
2. Unter `/konto/` eine Test-Lerngruppe mit einem Systemwerk-Code anlegen, mit `https://lehrkram.de/systemwerk/?code=XXXX` anmelden,
   ein Level lösen → in `/systemwerk/lehrer.html` (als Lehrkraft angemeldet) erscheint das Ergebnis.
3. `/systemwerk/colony.html` → Tutorial starten, Spiel speichern → in `systemwerk.kolonie` steht eine Zeile.
4. Test-Lerngruppe wieder löschen.

## Wichtig
- **Keine Geheimnisse ins Repo.** Schlüssel und Passwörter nur in `~/docker/supabase/.env`.
  Der öffentliche Schlüssel steht schon in `/lib/lehrkram.js` (Plattform).
- Code-Änderungen kommen über GitHub (`semmikgs/private`, Ordner `systemwerk`); auf dem Server nichts im Zielordner ändern –
  `deploy.sh` überschreibt ihn (`rsync --delete`).
- Datenschutz: Systemwerk speichert nur Lernstände zu Schülercodes (gelöste Level mit Programm, Versuche, Kolonie-Spielstand).
  Das deckt Abschnitt 6 der Datenschutzerklärung von lehrkram.de ab. Neue Datenarten → Datenschutzerklärung (lehrkram-plattform) anpassen.
- Bei Problemen mit der Anmeldung: Browser-Konsole zeigt „Systemwerk: /lib/lehrkram.js fehlt“, wenn `/lib/` nicht ausgeliefert wird.

## Inhalt dieses Ordners
| Datei | Zweck |
|---|---|
| `ANLEITUNG.md` | diese Anleitung |
| `lehrkram.sql` | Schema `systemwerk` (Tabellen, Zugriffsregeln, Mars-Freigabe je Lerngruppe) |
| `deploy.sh` | holt `systemwerk` aus GitHub und kopiert die öffentlichen Dateien ins Web-Verzeichnis |
| `pruefen.sh` | Prüfung nach dem Aufsetzen (HTTP, Schema, Regeln, Tests) |
| `caddy-beispiel.txt` | Caddy-Block für `/systemwerk/` |
