# Systemwerk – Anmeldung mit Code einrichten

Läuft im **selben Supabase-Projekt wie das Zahlenwerk**, aber in einem eigenen
Schema `systemwerk`. Einmalig, etwa 15 Minuten.

1. **Datenbank:** `setup/supabase.sql` im SQL-Editor von Supabase komplett
   ausführen. Abschnitt 6 übernimmt automatisch alle Lehrkräfte aus dem
   Zahlenwerk – dein Lehrerkonto funktioniert danach auch hier.
2. **Schema freigeben:** *Project Settings → API → Exposed schemas* um
   `systemwerk` ergänzen (neben `zahlenwerk`).
3. **Edge Function:** wie beim Zahlenwerk, aber mit dem Namen
   `systemwerk-schueler` – siehe `setup/edge-function/ANLEITUNG.md`.
   *Verify JWT* ausschalten.
4. **Fertig:** `lehrer.html` öffnen (Link „Lehrerbereich“ unten auf der
   Startseite), anmelden, unter *Zugänge* Codes erzeugen und drucken.

Der Schlüssel in `js/cloud.js` ist derselbe öffentliche anon-Schlüssel wie im
Zahlenwerk. Der service_role-Schlüssel gehört nie ins Repository.

## Was gespeichert wird

- `profil`: Code, Klasse, aktiv – **keine Namen**.
- `loesung`: bestes Ergebnis je Level (Sterne, Takte, Blöcke) und das Programm.
- `versuch`: jeder Lauf mit Ergebnis und ggf. Fehlermeldung.
- `kolonie`: Stand der Mars-Kolonie (Kapitel, Sol, Crew, Ziele) und der Spielstand,
  damit am anderen Gerät weitergespielt werden kann.

Die Zuordnung Name ↔ Code speichert der Lehrerbereich **nur im eigenen Browser**
(und als Datei zum Sichern).

Ohne Code läuft Systemwerk wie bisher – der Fortschritt bleibt dann auf dem Gerät.
Fällt das WLAN aus, sammelt das Spiel die Ergebnisse und schickt sie später nach.
