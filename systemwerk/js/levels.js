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
    { id: 'w6', title: 'Humanoider Roboter', subtitle: 'Unterprogramme · Parameter · Ereignisse', color: '#fbbf24', theme: 'robot' },
    { id: 'w7', title: 'Raketenstart & Orbit', subtitle: 'Rechnen mit Variablen · Regelkreis', color: '#60a5fa', theme: 'rocket' },
    { id: 'w8', title: 'Netzwerke', subtitle: 'Pakete · Routing-Regeln', color: '#2dd4bf', core: true, theme: 'net' },
    { id: 'w9', title: 'Blockchain', subtitle: 'Listen · Hash-Idee · Verkettung', color: '#e879f9', theme: 'chain' }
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

  const W = (t, f, s) => Object.assign({ t }, f ? { f } : {}, s ? { s } : {});   // Kurzform für Startprogramme
  SW.LEVELS.push(
    {
      id: 'w1-l3', world: 'w1', nr: 3,
      title: 'Greifarm', concept: 'Wiederholung',
      story: 'Jetzt arbeitet ein fest montierter Greifarm. Er nimmt Rohlinge vom Band und legt sie in die Schneidemaschine.',
      goal: 'Bringe 5 Rohlinge in die Schneidemaschine – sie liefert sie selbst zur Abgabe.',
      info: [
        'Der Greifarm greift immer auf das Feld, auf das er <b>zeigt</b>. Mit <b>drehe</b> schwenkt er um 90°.',
        'Fünfmal dasselbe? <b>wiederhole 5 mal</b> spart Schreibarbeit – und macht das Programm übersichtlich.',
        'Die Maschine schiebt fertige Teile von selbst aufs Band (Pfeil am Rand).'
      ],
      map: ['#######', '#S>>.A#', '####.M#', '#####v#', '#####Z#', '#######'],
      legend: {
        S: { type: 'source', total: 5, every: 14, out: 1 },
        M: { type: 'machine', op: 'schneiden', out: 2, time: 8 },
        Z: { type: 'sink', accepts: ['schneiden'] },
        A: { type: 'floor' }
      },
      agents: [{ id: 'A1', kind: 'arm', x: 5, y: 1, dir: 3, label: 'Greifarm A1' }],
      blocks: ['sw_turn', 'sw_grab', 'sw_drop', 'sw_wait_item', 'sw_repeat'],
      target: 5, maxTicks: 900,
      par: { blocks: 6, ticks: 110 },
      hints: ['Eine Runde: warten, nehmen, nach links schwenken, ablegen, zurückschwenken.', 'Packe die Runde in „wiederhole 5 mal“.', 'wiederhole 5 mal: [warte bis Teil bereit · nimm · drehe links · lege ab · drehe rechts]']
    },
    {
      id: 'w1-l4', world: 'w1', nr: 4,
      title: 'Endlosband', concept: 'Dauerschleife',
      story: 'Die Quelle liefert jetzt ohne Ende. Der Greifarm soll einfach immer weiterarbeiten.',
      goal: 'Liefere 8 gepresste Teile.',
      info: [
        '<b>wiederhole fortlaufend</b> läuft ohne Ende – so arbeiten echte Steuerungen in Fabriken.',
        'Der Arm nimmt links vom Band und legt rechts aufs nächste Band. Für eine halbe Drehung braucht er zwei Drehungen.'
      ],
      map: ['##########', '#S>.A>P>Z#', '##########'],
      legend: {
        S: { type: 'source', every: 6, out: 1 },
        P: { type: 'machine', op: 'pressen', out: 1, time: 10 },
        Z: { type: 'sink', accepts: ['pressen'] },
        A: { type: 'floor' }
      },
      agents: [{ id: 'A1', kind: 'arm', x: 4, y: 1, dir: 3, label: 'Greifarm A1' }],
      blocks: ['sw_turn', 'sw_grab', 'sw_drop', 'sw_wait_item', 'sw_repeat', 'sw_forever'],
      target: 8, maxTicks: 1500,
      par: { blocks: 8, ticks: 200 },
      hints: ['Warten, nehmen, umdrehen, ablegen, zurückdrehen.', 'Umdrehen = 2× drehe rechts.', 'wiederhole fortlaufend: [warte bis Teil bereit · nimm · 2× drehe rechts · lege ab · 2× drehe rechts]']
    },
    {
      id: 'w1-l5', world: 'w1', nr: 5,
      title: 'Maschine programmieren', concept: 'Reihenfolge',
      story: 'Die neue Universalmaschine kann schneiden, pressen und lackieren – aber nur, wenn man ihr sagt, was in welcher Reihenfolge zu tun ist.',
      goal: 'Liefere 4 Teile, die erst geschnitten und dann lackiert wurden.',
      info: [
        'Jetzt programmierst du die <b>Maschine</b> selbst: warten, bis ein Teil in ihr liegt – bearbeiten – ausgeben.',
        'Die <b>Reihenfolge</b> zählt: geschnitten → lackiert ist etwas anderes als lackiert → geschnitten.',
        'Rechts oben im Auftrag siehst du, wie das fertige Teil aussehen muss.'
      ],
      map: ['#########', '#S>>M>>Z#', '#########'],
      legend: {
        S: { type: 'source', every: 4, out: 1 },
        M: { type: 'machine', out: 1, time: 8 },
        Z: { type: 'sink', accepts: ['schneiden', 'lackieren'] }
      },
      agents: [{ id: 'M1', kind: 'machine', x: 4, y: 1, label: 'Maschine M1' }],
      blocks: ['sw_m_wait', 'sw_process', 'sw_eject', 'sw_repeat', 'sw_forever'],
      target: 4, maxTicks: 1200,
      par: { blocks: 5, ticks: 120 },
      hints: ['Die Maschine braucht vier Befehle in einer Schleife.', 'warte auf Teil → bearbeite → bearbeite → gib aus', 'wiederhole fortlaufend: [warte auf Teil · bearbeite schneiden · bearbeite lackieren · gib Teil aus]']
    },
    {
      id: 'w1-l6', world: 'w1', nr: 6,
      title: 'Fehlersuche', concept: 'Debugging',
      story: 'Die Nachtschicht hat die Programme geschrieben – und sie funktionieren nicht. Drei Fehler sind versteckt.',
      goal: 'Finde und behebe die Fehler, damit 4 geschnittene Teile ankommen.',
      info: [
        'Hier sind schon Programme für <b>Greifarm A1</b> und <b>Drohne D1</b> vorgegeben. Starte sie und beobachte genau, was schiefgeht.',
        'Nutze <b>⏭ Schritt</b>, um Befehl für Befehl zu verfolgen. Der gerade ausgeführte Block leuchtet.',
        'Fehler finden und beheben heißt <b>Debugging</b> – das ist ein großer Teil der Arbeit von Programmierern.'
      ],
      map: ['########', '#S>.A..#', '#...C.Z#', '########'],
      legend: {
        S: { type: 'source', total: 4, every: 40, out: 1 },
        C: { type: 'machine', op: 'schneiden', time: 10 },
        Z: { type: 'sink', accepts: ['schneiden'] },
        A: { type: 'floor' }
      },
      agents: [
        { id: 'A1', kind: 'arm', x: 4, y: 1, dir: 3, label: 'Greifarm A1' },
        { id: 'D1', kind: 'drone', x: 4, y: 2, dir: 1, label: 'Drohne D1' }
      ],
      starter: {
        A1: [W('sw_repeat', { N: 4 }, { DO: [W('sw_wait_item'), W('sw_grab'), W('sw_turn', { DIR: 'R' }), W('sw_drop'), W('sw_turn', { DIR: 'L' })] })],
        D1: [W('sw_repeat', { N: 3 }, { DO: [W('sw_grab'), W('sw_forward'), W('sw_forward'), W('sw_drop'), W('sw_turn', { DIR: 'R' }), W('sw_turn', { DIR: 'R' }), W('sw_forward'), W('sw_forward'), W('sw_turn', { DIR: 'R' }), W('sw_turn', { DIR: 'R' })] })]
      },
      blocks: ['sw_forward', 'sw_turn', 'sw_grab', 'sw_drop', 'sw_wait_item', 'sw_repeat', 'sw_forever'],
      target: 4, maxTicks: 1500,
      par: { blocks: 19, ticks: 230 },
      hints: [
        'Fehler 1 steckt beim Greifarm: Wohin legt er das Teil? Wo steht die Maschine?',
        'Fehler 2: Die Drohne greift zu früh zu – es fehlt ein Warte-Befehl.',
        'Fehler 3: Zähle die Wiederholungen der Drohne. Wie viele Teile sollen ankommen?'
      ]
    },
    {
      id: 'w1-l7', world: 'w1', nr: 7,
      title: 'Fertigungsstraße', concept: 'Parallelität',
      story: 'Drei Geräte, drei Programme, alle laufen gleichzeitig: Greifarm A1 belädt die Maschine, die Maschine bearbeitet, Greifarm A2 bringt die Teile zur Abgabe.',
      goal: 'Liefere 5 Teile, die geschnitten und gepresst wurden.',
      info: [
        'Jedes Gerät hat sein <b>eigenes Programm</b>. Alle laufen <b>gleichzeitig</b> – das nennt man <b>Parallelität</b>.',
        'Die Geräte stimmen sich nur über die Teile ab: Jeder wartet, bis bei ihm etwas ankommt.',
        'Tipp: Schreibe ein Programm nach dem anderen und teste zwischendurch.'
      ],
      map: ['########', '#S>.A..#', '####M..#', '####v..#', '####.AZ#', '########'],
      legend: {
        S: { type: 'source', every: 40, out: 1 },
        M: { type: 'machine', out: 2, time: 8 },
        Z: { type: 'sink', accepts: ['schneiden', 'pressen'] },
        A: { type: 'floor' }
      },
      agents: [
        { id: 'A1', kind: 'arm', x: 4, y: 1, dir: 3, label: 'Greifarm A1' },
        { id: 'M1', kind: 'machine', x: 4, y: 2, label: 'Maschine M1' },
        { id: 'A2', kind: 'arm', x: 5, y: 4, dir: 3, label: 'Greifarm A2' }
      ],
      blocks: ['sw_turn', 'sw_grab', 'sw_drop', 'sw_wait_item', 'sw_m_wait', 'sw_process', 'sw_eject', 'sw_repeat', 'sw_forever'],
      target: 5, maxTicks: 2500,
      par: { blocks: 19, ticks: 280 },
      hints: [
        'A1: warten, nehmen, nach links (Süden) schwenken, in die Maschine legen, zurück.',
        'M1: warte auf Teil · schneiden · pressen · gib Teil aus.',
        'A2: warten, nehmen, umdrehen (2× rechts), ablegen, zurückdrehen.'
      ]
    }
  );

  SW.LEVELS.push({
    id: 'w1-l8', world: 'w1', nr: 8,
    title: 'Fabrikplaner', concept: 'Sandbox · frei',
    story: 'Eine leere Halle, eine Quelle, eine Abgabe – und ein Budget. Plane deine eigene Fertigungsstraße.',
    goal: 'Baue eine Anlage, die 6 Teile liefert, die geschnitten und gepresst sind.',
    info: [
      '<b>Bau-Modus:</b> Wähle über der Bühne ein Bauteil und klicke auf ein freies Feld in der Halle. Mit <b>⟳</b> änderst du die Richtung, erneutes Klicken auf ein Bauteil dreht es.',
      'Die <b>Universalmaschine</b> musst du programmieren. Greifarme sind optional – jeder platzierte Arm bekommt einen eigenen Tab.',
      'Bewertet wird: Funktioniert die Anlage? Wie kurz sind die Programme? Wie schnell liefert sie?'
    ],
    map: [
      '#############',
      '#...........#',
      '#...........#',
      '#S.........Z#',
      '#...........#',
      '#...........#',
      '#############'
    ],
    legend: {
      S: { type: 'source', every: 10, out: 1 },
      Z: { type: 'sink', accepts: ['schneiden', 'pressen'] }
    },
    agents: [],
    build: { area: [2, 1, 10, 5], budget: { belt: 14, arm: 2, machine: 1 } },
    blocks: ['sw_turn', 'sw_grab', 'sw_drop', 'sw_wait_item', 'sw_m_wait', 'sw_process', 'sw_eject', 'sw_wait', 'sw_repeat', 'sw_forever'],
    target: 6, maxTicks: 3000,
    par: { blocks: 5, ticks: 230 },
    hints: [
      'Der einfachste Weg: Band von der Quelle zur Maschine, Band von der Maschine zur Abgabe.',
      'Die Maschine schiebt fertige Teile in Pfeilrichtung heraus – drehe sie mit ⟳ zur Abgabe.',
      'Maschine: wiederhole fortlaufend [warte auf Teil · bearbeite schneiden · bearbeite pressen · gib Teil aus]'
    ]
  });
})(typeof window !== 'undefined' ? window : globalThis);
