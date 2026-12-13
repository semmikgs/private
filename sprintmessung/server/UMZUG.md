# Umzug: Sprintmessung

## Steckbrief
- **Name:** Sprintmessung (Sprint-Zeitmessung mit Fotofinish)
- **Repo / Ordner:** `semmikgs/private`, Ordner `sprintmessung/`
- **Adresse:** `/sport/sprintmessung/`
  - Weicht vom Muster `/name/` bzw. `/handball/name/` ab (zwei Ebenen). Gewünscht von Ole, weil das Tool
    aus KGS-Digital (Fachbereich Sport), aus trainerwerk und von der Handball-Seite verlinkt wird.
    Bitte auf dem Server prüfen, ob die Adresse so eingerichtet werden kann; sonst mit Ole eine Alternative klären.
- **welten:** `["handball", "schule"]`
- **Bisheriger Ort:** `semmikgs/kgs-digital`, `sport/tools/sprint-zeitmessung.html` (GitHub Pages).
  Dort bleibt nur eine Weiterleitung, die alte Daten als Sicherung zum Herunterladen anbietet
  (andere Adresse = anderer Browser-Speicher, die Daten wandern nicht von selbst mit).

## Technik
- Eine Seite `index.html`, Bausteine lokal in `lib/` (`speicher.js`, `jspdf.umd.min.js`). Keine fremden Server.
- Offline: eigener Service Worker `sw.js` im Ordner (Scope = Tool-Ordner), speichert die drei Dateien.
- Der Knall-Erkenner ist ein AudioWorklet, das aus einer `blob:`-Adresse geladen wird
  (`audioWorklet.addModule(URL.createObjectURL(...))`). **Die Content-Security-Policy muss `blob:` für
  Skripte/Worklets erlauben**, sonst funktioniert der Start per Klappe nicht. Außerdem nötig:
  Kamera und Mikrofon (`Permissions-Policy: camera=(self), microphone=(self)`, falls gesetzt).
- Excel-Import (.xlsx) läuft im Browser (`DecompressionStream`), ohne Bibliothek.

## Was gespeichert wird
Alle Zugriffe laufen über `lib/speicher.js` (Form von `Lehrkram.speicher`, TOOL-VORGABEN Abschnitt 9).
Lokal liegt alles weiter im bisherigen Schlüssel `kgs-sprint-v1` (alte Daten und Sicherungen bleiben gültig).

| localStorage-Schlüssel | Inhalt | Größe |
|---|---|---|
| `kgs-sprint-v1` | `{ klassen, ergebnisse, e, _geaendert }` (siehe unten) | ca. 3–10 KB je Klasse, typisch 20–200 KB |

Beispiel (gekürzt):
```json
{
  "klassen": { "7a": [ { "id": "lq3x…", "nn": "Muster", "vn": "Max", "g": "m" } ] },
  "ergebnisse": [ { "id": "…", "sid": "lq3x…", "klasse": "7a", "strecke": 50, "zeit": 8.12,
                    "datum": "2026-12-01", "start": "knall", "lauf": 1 } ],
  "e": { "temp": 15, "versatz": 3, "schwelle": -12, "impuls": 18, "autoStopp": 0, "offset": 0,
         "strecke": 50, "linie": 0.5, "klasse": "7a", "gruppe": {}, "strecken": [70] },
  "_geaendert": { "klasse:7a": "2026-12-13T09:00:00.000Z" }
}
```

## Arten von Einträgen
| Art | id | Inhalt | Anzahl je Nutzer |
|---|---|---|---|
| `klasse` | Klassen- bzw. Gruppenname | `{ name, schueler: [{id, nn, vn, g}] \| null, ergebnisse: [...] }` | ca. 1–15 |
| `einstellungen` | `geraet` | Feld `e` (siehe oben) | 1 |

- Eine Klasse umbenennen = alter Eintrag gelöscht, neuer angelegt.
- `schueler: null` heißt: Zeiten ohne (mehr) vorhandene Schülerliste.
- **In `einstellungen` sind viele Werte gerätebezogen** (Mikrofon-Schwelle `schwelle`/`impuls`, Geräte-Versatz `offset`,
  Ziellinie `linie`, Abstand `versatz`). Empfehlung: Art `einstellungen` **nur lokal** speichern, nicht im Konto.
  Kontobezogen sinnvoll wären höchstens `strecken` (eigene Strecken).

## Personenbezug
- `nn`, `vn` (Nachname, Vorname) und `g` (Geschlecht) von **Schülerinnen und Schülern bzw. Spielern (Kinder)**.
- `ergebnisse` sind **Leistungsdaten** (Laufzeiten) dieser Personen.
- Mit Alias geht es: `nn`/`vn` dürfen beliebiger Text sein (z. B. Nummer oder Kürzel). Die Auswertung braucht nur `id`.
- Keine Bilder: Das Fotofinish wird nur angezeigt, nicht gespeichert.

## Wer soll was sehen
- **Stufe 1:** nur die Lehrkraft bzw. der Trainer, der die Klasse angelegt hat.
- **Später (Stufe 2):** Kolleg:innen derselben Lerngruppe (Sport-Fachgruppe) bzw. Co-Trainer.
  Schüler/Spieler per Code: nicht nötig. Öffentlich: nein.

## Nutzung ohne Anmeldung
Ja, unbedingt. Gemessen wird oft draußen ohne Netz; das Tool muss ohne Konto und offline voll funktionieren
und später abgleichen.

## Besonderheiten
- Offline auf dem Sportplatz nötig (iPad im Ziel).
- Export vorhanden: CSV (Zeiten), PDF-Bericht, JSON-Sicherung (Export und Import, ersetzt alle Daten).
- Import: Klassenlisten aus WebUntis (CSV) oder Excel.
- Übernahme beim ersten Anmelden: `SprintSpeicher.alleLokalen()` liefert alle lokalen Einträge.
