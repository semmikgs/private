/* Sprintmessung – Speicher-Modul
 *
 * ALLE Zugriffe des Tools auf gespeicherte Daten laufen über dieses Modul.
 * Die Form entspricht Lehrkram.speicher (TOOL-VORGABEN.md, Abschnitt 9):
 *   liste(art) · laden(art, id) · speichern(art, id, daten, { titel }) · loeschen(art, id)
 * Später wird nur dieses Modul auf Lehrkram.speicher('sprintmessung') umgestellt.
 *
 * Vorerst lokal: Die Daten liegen weiter im bisherigen Schlüssel "kgs-sprint-v1"
 * (gleiches Format wie bisher, dazu nur "_geaendert" mit Zeitstempeln je Eintrag).
 * Dadurch gehen keine vorhandenen Daten verloren und alte Sicherungen bleiben lesbar.
 *
 * Arten:
 *   klasse         id = Klassenname   daten = { name, schueler: [{id, nn, vn, g}] | null, ergebnisse: [...] }
 *   einstellungen  id = "geraet"      daten = { temp, versatz, schwelle, … }  (siehe server/UMZUG.md)
 */
(function (global) {
  'use strict';

  const SCHLUESSEL = 'kgs-sprint-v1';
  const ARTEN = ['klasse', 'einstellungen'];

  function lies() {
    let d = null;
    try { d = JSON.parse(global.localStorage.getItem(SCHLUESSEL) || 'null'); } catch (e) { d = null; }
    d = d && typeof d === 'object' ? d : {};
    d.klassen = d.klassen || {};
    d.ergebnisse = d.ergebnisse || [];
    d._geaendert = d._geaendert || {};
    return d;
  }
  function schreib(d) {
    try { global.localStorage.setItem(SCHLUESSEL, JSON.stringify(d)); }
    catch (e) { throw new Error('Speichern fehlgeschlagen – Speicher voll?'); }
  }
  function pruefeArt(art) { if (!ARTEN.includes(art)) throw new Error('Unbekannte Art: ' + art); }
  const zeit = (d, art, id) => d._geaendert[art + ':' + id] || null;

  function klassenNamen(d) {
    const s = new Set(Object.keys(d.klassen));
    d.ergebnisse.forEach((r) => { if (r && r.klasse != null) s.add(r.klasse); });
    return [...s];
  }
  function klasseAus(d, name) {
    const ergebnisse = d.ergebnisse.filter((r) => r.klasse === name);
    const schueler = Object.prototype.hasOwnProperty.call(d.klassen, name) ? d.klassen[name] : null;
    if (schueler === null && !ergebnisse.length) return null;
    return { name, schueler, ergebnisse };
  }

  const SprintSpeicher = {
    async liste(art) {
      pruefeArt(art);
      const d = lies();
      if (art === 'einstellungen') return d.e ? [{ id: 'geraet', titel: 'Einstellungen', geaendert: zeit(d, art, 'geraet'), gruppe: null }] : [];
      return klassenNamen(d).map((n) => ({ id: n, titel: n, geaendert: zeit(d, art, n), gruppe: null }));
    },

    async laden(art, id) {
      pruefeArt(art);
      const d = lies();
      if (art === 'einstellungen') return d.e ? JSON.parse(JSON.stringify(d.e)) : null;
      const k = klasseAus(d, id);
      return k ? JSON.parse(JSON.stringify(k)) : null;
    },

    async speichern(art, id, daten /*, { titel } */) {
      pruefeArt(art);
      const d = lies();
      if (art === 'einstellungen') {
        id = 'geraet';
        d.e = daten;
      } else {
        if (id == null) id = daten && daten.name;
        if (id == null || id === '') throw new Error('Klasse ohne Namen');
        if (daten.schueler) d.klassen[id] = daten.schueler; else delete d.klassen[id];
        d.ergebnisse = d.ergebnisse.filter((r) => r.klasse !== id).concat(daten.ergebnisse || []);
      }
      d._geaendert[art + ':' + id] = new Date().toISOString();
      schreib(d);
      return id;
    },

    async loeschen(art, id) {
      pruefeArt(art);
      const d = lies();
      if (art === 'einstellungen') delete d.e;
      else { delete d.klassen[id]; d.ergebnisse = d.ergebnisse.filter((r) => r.klasse !== id); }
      delete d._geaendert[art + ':' + id];
      schreib(d);
    },

    /* Alle lokalen Einträge – für die Übernahme beim ersten Anmelden (TOOL-VORGABEN 8.3) */
    async alleLokalen() {
      const aus = [];
      for (const art of ARTEN) {
        for (const e of await SprintSpeicher.liste(art)) aus.push(Object.assign({ art }, e, { daten: await SprintSpeicher.laden(art, e.id) }));
      }
      return aus;
    }
  };

  global.SprintSpeicher = SprintSpeicher;
})(typeof window !== 'undefined' ? window : globalThis);
