# Sprintmessung

Sprint-Zeitmessung mit Fotofinish fürs iPad im Ziel: Start per Knall der Startklappe (Schalllaufzeit wird abgezogen),
Fotofinish-Zeitstrahl für bis zu 4 Bahnen, Klassenlisten (WebUntis-CSV oder Excel), Auswertung und Verlauf, PDF/CSV-Export.

- Läuft unter **https://lehrkram.de/sport/sprintmessung/** (Welten Schule und Handball), verlinkt aus KGS-Digital (Sport), trainerwerk und der Handball-Seite.
- Speichern nur über `lib/speicher.js`; Umzug auf `Lehrkram.speicher` vorbereitet, siehe `server/UMZUG.md`.

## Welche Daten gespeichert werden (für die Datenschutzerklärung)
Derzeit **nur im Browser des Geräts** (localStorage, Schlüssel `kgs-sprint-v1`):
- Klassen bzw. Gruppen mit Nachname, Vorname und Geschlecht der Schülerinnen/Schüler bzw. Spieler (Alias möglich)
- Laufzeiten mit Strecke, Datum, Lauf-Nummer und Startart
- Geräte-Einstellungen (Mikrofon-Schwelle, Temperatur, Ziellinie usw.)

Kamera und Mikrofon werden nur im Gerät ausgewertet; es werden keine Bilder oder Töne gespeichert oder übertragen.
Keine Cookies, kein Tracking, keine externen Dienste.
