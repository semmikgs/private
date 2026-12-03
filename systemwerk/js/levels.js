/* Systemwerk – Level-Daten
 * Karte: '#' Wand, '.' Boden, '> < ^ v' Förderband, Buchstaben laut legend.
 * Agenten: drone (fliegt über Felder, greift/legt auf eigenem Feld),
 *          arm (fest, greift/legt auf das Feld, auf das er zeigt),
 *          machine (programmierbare Maschine auf ihrem Feld).
 * Richtungen: 0 Nord, 1 Ost, 2 Süd, 3 West.
 */
(function (global) {
  'use strict';
  const SW = global.SW = global.SW || {};

  SW.WORLDS = [
    {
      id: 'w1',
      title: 'Fertigungsstraße',
      subtitle: 'Sequenz · Wiederholung · Parallelität',
      color: '#22d3ee',
      core: true
    },
    { id: 'w2', title: 'Mars-Station', subtitle: 'Bedingungen · Sensoren · Variablen', color: '#fb923c', core: true, theme: 'mars' },
    { id: 'w3', title: 'Autonomes Fahren', subtitle: 'verschachtelte Bedingungen · und/oder · Zustände', color: '#34d399', core: true, theme: 'city' },
    { id: 'w4', title: 'Kryptografie', subtitle: 'Text · Verschlüsselung · Rest (mod)', color: '#a78bfa', core: true, theme: 'crypto' },
    { id: 'w5', title: 'Drohnenschwarm', subtitle: 'selbstorganisierende Systeme · KI light', color: '#f472b6', theme: 'swarm' },
    { id: 'w6', title: 'Humanoider Roboter', subtitle: 'Unterprogramme · Parameter · Ereignisse', color: '#fbbf24', planned: true },
    { id: 'w7', title: 'Raketenstart & Orbit', subtitle: 'Rechnen mit Variablen · Regelkreis', color: '#60a5fa', planned: true },
    { id: 'w8', title: 'Netzwerke', subtitle: 'Pakete · Routing-Regeln', color: '#2dd4bf', planned: true },
    { id: 'w9', title: 'Blockchain', subtitle: 'Listen · Hash-Idee · Verkettung', color: '#e879f9', planned: true }
  ];

  SW.LEVELS = [
    {
      id: 'w1-l1',
      world: 'w1',
      nr: 1,
      title: 'Erster Flug',
      concept: 'Sequenz',
      story: 'Willkommen in der Fertigungshalle! Die Transportdrohne D1 wartet auf ihr erstes Programm.',
      goal: 'Bringe den Rohling von der Quelle zur Abgabe.',
      info: [
        'Ein Programm ist eine <b>Folge von Befehlen</b>. Die Drohne führt sie genau in dieser Reihenfolge aus – von oben nach unten.',
        'Die Drohne greift und legt immer auf dem Feld ab, auf dem sie gerade schwebt.'
      ],
      map: [
        '#######',
        '#S...Z#',
        '#######'
      ],
      legend: {
        S: { type: 'source', total: 1 },
        Z: { type: 'sink' }
      },
      agents: [{ id: 'D1', kind: 'drone', x: 1, y: 1, dir: 1, label: 'Drohne D1' }],
      blocks: ['sw_forward', 'sw_grab', 'sw_drop'],
      target: 1,
      maxTicks: 300,
      par: { blocks: 6, ticks: 30 },
      hints: [
        'Zuerst muss die Drohne das Teil aufnehmen.',
        'Zähle die Felder bis zur Abgabe.',
        'Lösung: nimm · 4× vorwärts · lege ab'
      ]
    },
    {
      id: 'w1-l2',
      world: 'w1',
      nr: 2,
      title: 'Um die Ecke',
      concept: 'Sequenz · Warten',
      story: 'Die Abgabe nimmt nur zugeschnittene Teile an. Die Schneidemaschine steht auf dem Weg.',
      goal: 'Lass den Rohling zuschneiden und bringe ihn zur Abgabe.',
      info: [
        'Legt die Drohne ein Teil in die Maschine, beginnt diese sofort zu arbeiten.',
        'Greift die Drohne zu früh zu, greift sie ins Leere. Der Befehl <b>warte bis Teil bereit</b> hält das Programm an, bis das Teil fertig ist.',
        'Mit <b>drehe</b> ändert die Drohne ihre Flugrichtung.'
      ],
      map: [
        '#######',
        '#S..C.#',
        '####..#',
        '####Z.#',
        '#######'
      ],
      legend: {
        S: { type: 'source', total: 1 },
        C: { type: 'machine', op: 'schneiden', time: 14 },
        Z: { type: 'sink', accepts: ['schneiden'] }
      },
      agents: [{ id: 'D1', kind: 'drone', x: 1, y: 1, dir: 1, label: 'Drohne D1' }],
      blocks: ['sw_forward', 'sw_turn', 'sw_grab', 'sw_drop', 'sw_wait_item'],
      target: 1,
      maxTicks: 400,
      par: { blocks: 11, ticks: 60 },
      hints: [
        'Fliege zur Maschine und lege das Teil hinein.',
        'Warte, bis die Maschine fertig ist – dann nimm das Teil wieder.',
        'Lösung: nimm · 3× vorwärts · lege ab · warte bis Teil bereit · nimm · drehe rechts · 2× vorwärts · lege ab'
      ]
    }
  ];
})(typeof window !== 'undefined' ? window : globalThis);
