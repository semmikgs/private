/* Systemwerk – Welt 5: Drohnenschwarm (selbstorganisierende Systeme, KI light)
 * Ein Programm läuft gleichzeitig auf allen Drohnen. Jede Drohne hat ihr eigenes Gedächtnis
 * (Variablen) – außer Variablen, deren Name mit „schwarm“ beginnt: die teilen sich alle.
 * Kern (alle Schulformen): Level 1–5 · Erweiterung: Level 6–8
 */
(function (global) {
  'use strict';
  const SW = global.SW = global.SW || {};
  SW.LEVELS = SW.LEVELS || [];

  const drones = (list, extra) => list.map(([x, y, dir], i) => Object.assign({ id: 'D' + (i + 1), kind: 'drone', x, y, dir: dir == null ? 1 : dir, label: 'Drohne D' + (i + 1) }, extra ? extra(i) : {}));
  const atBase = (n, x, y, extra) => drones(Array.from({ length: n }, () => [x, y, 1]), extra);
  const line = (x0, y0, x1, y1) => {
    const out = []; let x = x0, y = y0;
    out.push([x, y]);
    while (x !== x1 || y !== y1) { if (x !== x1) x += Math.sign(x1 - x); else y += Math.sign(y1 - y); out.push([x, y]); }
    return out;
  };
  const join = (...parts) => parts.reduce((acc, p) => acc.concat(acc.length ? p.slice(1) : p), []);

  /* ---------- Level 3: Duftspur ---------- */
  const fieldMap = (ex, ey) => {
    const rows = [
      '###############',
      '#.............#',
      '#....T....T...#',
      '#..T......T...#',
      '#B....T.......#',
      '#.....T...T...#',
      '#..T..........#',
      '#.........T...#',
      '###############'
    ].map(r => r.split(''));
    rows[ey][ex] = 'E';
    return rows.map(r => r.join(''));
  };
  const L3V = [[12, 2], [12, 7], [8, 6]].map(([x, y]) => ({ map: fieldMap(x, y) }));
  const L3LEGEND = {
    B: { type: 'sink', kind: 'eis', name: 'Basis', base: true },
    E: { type: 'source', kind: 'eis', name: 'Eisfeld', every: 1 },
    T: { type: 'forest' }
  };

  /* ---------- Level 4–7: Routen ---------- */
  const ROUTE_MAP = [
    '#############',
    '#...........#',
    '#.T..T...T..#',
    '#B.........K#',
    '#..T...T....#',
    '#...........#',
    '#############'
  ];
  const ROUTE_A = join(line(1, 3, 1, 1), line(1, 1, 11, 1), line(11, 1, 11, 3));   // über den Norden
  const ROUTE_B = join(line(1, 3, 1, 5), line(1, 5, 11, 5), line(11, 5, 11, 3));   // über den Süden
  const routeLegend = extra => Object.assign({ B: { type: 'floor', base: true, name: 'Basis', charger: !!extra }, K: { type: 'customer', name: 'Kunde' }, T: { type: 'forest' } }, {});
  const routes = (a, b) => ({ A: Object.assign({ path: ROUTE_A }, a), B: Object.assign({ path: ROUTE_B }, b) });

  /* ---------- Level 8: Waldbrand ---------- */
  const FIRE_MAP = [
    '################',
    '#TTTTT...TTTTTT#',
    '#TT.TTTT.TTT.TT#',
    '#B....TTTTTTTTT#',
    '#WW...TTT.TTTTT#',
    '#WW..TTTTTTT.TT#',
    '#TTTTTTT.TTTTTT#',
    '################'
  ];

  SW.LEVELS.push(
    {
      id: 'w5-l1', world: 'w5', nr: 1,
      title: 'Ein Programm für alle', concept: 'gleiche Regel, viele Agenten',
      story: 'Vier Lieferdrohnen, aber nur ein Programm: Was du schreibst, führen alle vier gleichzeitig aus.',
      goal: 'Jede Drohne bringt 3 Pakete von ihrem Lager zur Abgabe – mit einem einzigen Programm.',
      info: [
        'Oben gibt es nur einen Tab: <b>Schwarm</b>. Dein Programm wird auf <b>jede</b> Drohne kopiert.',
        'Jede Drohne führt es für sich aus – an ihrem eigenen Ort, mit ihrem eigenen Gedächtnis.',
        'So arbeiten echte Drohnenschwärme und Roboter in Lagerhallen: einfache Regeln, viele Geräte.'
      ],
      swarm: true,
      map: ['#########', '#S.....Z#', '#S.....Z#', '#S.....Z#', '#S.....Z#', '#########'],
      legend: { S: { type: 'source', total: 3, every: 3, name: 'Lager' }, Z: { type: 'sink', name: 'Abgabe' } },
      agents: drones([[1, 1], [1, 2], [1, 3], [1, 4]]),
      blocks: ['sw_forward', 'sw_turn', 'sw_grab', 'sw_drop', 'sw_wait_item', 'sw_repeat'],
      target: 12, maxTicks: 1500,
      par: { blocks: 12, ticks: 270 },
      hints: ['Schreibe das Programm so, als gäbe es nur eine Drohne.', 'Eine Runde: warten, nehmen, 6× vorwärts, ablegen, umdrehen, zurück, umdrehen.', 'wiederhole 3 mal: [warte bis Teil bereit · nimm · 6× vorwärts · lege ab · 2× drehe · 6× vorwärts · 2× drehe]']
    },
    {
      id: 'w5-l2', world: 'w5', nr: 2,
      title: 'Ausweichen', concept: 'lokale Regel',
      story: 'Jetzt teilen sich vier Drohnen einen Rundkurs um das Lagergebäude. Ohne Regel krachen sie ineinander.',
      goal: 'Liefert gemeinsam 8 Pakete vom Lager zur Abgabe – ohne Zusammenstoß.',
      info: [
        'Jede Drohne sieht nur das Feld direkt vor sich: <b>Drohne vorne?</b>',
        'Mit einer einzigen Regel – <b>falls Drohne vorne: warte</b> – entsteht geordneter Verkehr. Keine Drohne kennt den ganzen Plan!',
        'Den Kurs fliegen: Ist der Weg vorne frei, fliege vorwärts, sonst drehe rechts.'
      ],
      swarm: true,
      map: ['###########', '#L........#', '#.#######.#', '#........A#', '###########'],
      legend: { L: { type: 'source', every: 6, name: 'Lager' }, A: { type: 'sink', name: 'Abgabe' } },
      agents: drones([[5, 1, 1], [4, 1, 1], [3, 1, 1], [2, 1, 1]]),
      blocks: ['sw_forward', 'sw_turn', 'sw_grab', 'sw_drop', 'sw_wait', 'sw_forever', 'sw_if', 'sw_if_else', 'sw_and', 'sw_not',
        'sw_s_drone', 'sw_s_path', 'sw_s_here', 'sw_s_loaded', 'sw_s_ready'],
      target: 8, maxTicks: 2500,
      par: { blocks: 10, ticks: 330 },
      hints: [
        'Baue zuerst das Fliegen: falls Weg vorne frei → vorwärts, sonst drehe rechts.',
        'Davor: Teil bereit und nicht geladen → nimm. Bei der Abgabe und geladen → lege ab.',
        'Und ganz wichtig: falls Drohne vorne → warte 1 Takt, sonst erst fliegen.'
      ]
    },
    {
      id: 'w5-l3', world: 'w5', nr: 3,
      title: 'Duftspur', concept: 'Stigmergie',
      story: 'Irgendwo im Gelände liegt ein Eisfeld – niemand weiß wo. Ameisen lösen so etwas mit Duftspuren.',
      goal: 'Bringt gemeinsam 10 Eisproben zur Basis – auf allen drei Testkarten.',
      info: [
        'Ohne Spur fliegen die Drohnen <b>zufällig</b> herum, bis eine das Eis findet.',
        'Wer Eis trägt, fliegt zur Basis und <b>legt dabei eine Spur</b>. Andere Drohnen, die eine Spur bemerken, folgen ihr – sie führt vom Eis weg … und zurück zum Eis.',
        'Spuren verblassen mit der Zeit. Diese Art, über die Umgebung zu kommunizieren, heißt <b>Stigmergie</b>.'
      ],
      swarm: true, noCollision: true, seed: 3,
      variants: L3V, map: L3V[0].map, legend: L3LEGEND,
      agents: atBase(6, 1, 4),
      blocks: ['sw_grab', 'sw_drop', 'sw_fly', 'sw_mark', 'sw_wait', 'sw_forever', 'sw_if', 'sw_if_else', 'sw_and', 'sw_not',
        'sw_s_here', 'sw_s_loaded', 'sw_s_ready', 'sw_s_trail'],
      target: 10, maxTicks: 4000,
      par: { blocks: 11, ticks: 2100 },
      hints: [
        'Zwei Zustände: Hat die Drohne Eis geladen oder nicht?',
        'Geladen: falls an der Basis → ablegen, sonst Spur legen und Richtung Basis fliegen.',
        'Nicht geladen: falls Teil bereit → nimm; sonst falls Spur in der Nähe → der Spur nach, sonst zufällig fliegen.'
      ]
    },
    {
      id: 'w5-l4', world: 'w5', nr: 4,
      title: 'Erfahrung sammeln', concept: 'Lernen aus Erfahrung',
      story: 'Zum Kunden führen zwei Routen: über den Norden (A) oder den Süden (B). Welche schneller ist, hängt vom Wind ab – und den kennt vorher niemand.',
      goal: 'Liefert 16 Pakete rechtzeitig – auf beiden Testkarten. Jede Drohne soll selbst herausfinden, welche Route schneller ist.',
      info: [
        'Nach jedem Flug kennt die Drohne ihre <b>letzte Flugzeit</b>. Merkt sie sich die Zeiten in <b>zeitA</b> und <b>zeitB</b>, kann sie vergleichen.',
        'Trick: Starte beide Variablen mit 0. Dann probiert jede Drohne beide Routen einmal aus – und nimmt danach die schnellere.',
        'Das ist die einfachste Form von <b>maschinellem Lernen</b>: Ausprobieren, Ergebnis merken, bessere Wahl treffen.'
      ],
      swarm: true, noCollision: true,
      map: ROUTE_MAP, legend: routeLegend(),
      variants: [{ routes: routes({ time: 40 }, { time: 70 }) }, { routes: routes({ time: 75 }, { time: 35 }) }],
      routes: routes({ time: 40 }, { time: 70 }),
      agents: atBase(4, 1, 3),
      vars: ['zeitA', 'zeitB'],
      blocks: ['sw_route', 'sw_forever', 'sw_repeat', 'sw_if', 'sw_if_else', 'sw_compare', 'sw_set_var', 'sw_var', 'sw_num', 'sw_s_lasttime'],
      target: 16, maxTicks: 240,
      par: { blocks: 8, ticks: 380 },
      hints: [
        'Nur eine Route zu nehmen klappt auf einer der beiden Testkarten nicht.',
        'Nach jedem Flug: setze die Zeit der geflogenen Route auf „letzte Flugzeit“.',
        'setze zeitA auf 0 · setze zeitB auf 0 · fortlaufend: [falls zeitA < zeitB: liefere über A, setze zeitA auf letzte Flugzeit – sonst: liefere über B, setze zeitB auf letzte Flugzeit]'
      ]
    },
    {
      id: 'w5-l5', world: 'w5', nr: 5,
      title: 'Ausprobieren', concept: 'Erkunden vs. Ausnutzen',
      story: 'Auf Route B wird eine Baustelle fertig – danach ist sie viel schneller. Wer nur nach alter Erfahrung fliegt, merkt das nie.',
      goal: 'Liefert 56 Pakete in 500 Takten.',
      info: [
        'Das Programm aus Level 4 bleibt bei der Route, die <b>früher</b> schneller war. Ändert sich die Welt, bemerkt es das nicht.',
        'Lösung: Ab und zu <b>vergessen</b> und neu ausprobieren. Eine <b>Zufallszahl</b> entscheidet, wann: z. B. bei 1 von 5.',
        'Ausnutzen (bekannte gute Route) und Erkunden (Neues probieren) im richtigen Verhältnis – das ist eine Kernfrage der KI.'
      ],
      swarm: true, noCollision: true, seed: 11,
      map: ROUTE_MAP, legend: routeLegend(),
      routes: routes({ time: 40 }, { time: 90, schedule: [[120, 15]] }),
      agents: atBase(4, 1, 3),
      vars: ['zeitA', 'zeitB'],
      blocks: ['sw_route', 'sw_forever', 'sw_if', 'sw_if_else', 'sw_compare', 'sw_set_var', 'sw_var', 'sw_num', 'sw_random', 'sw_s_lasttime'],
      target: 56, maxTicks: 500,
      par: { blocks: 11 },
      hints: [
        'Starte mit deinem Programm aus Level 4 – wie viele Pakete schafft es?',
        'Füge vor der Routenwahl hinzu: falls Zufallszahl von 1 bis 5 = 1 → setze zeitA und zeitB auf 0.',
        'Dann probiert die Drohne beide Routen neu aus und bemerkt, dass B jetzt schneller ist.'
      ]
    },
    {
      id: 'w5-l6', world: 'w5', nr: 6, extension: true,
      title: 'Schwarmwissen', concept: 'geteiltes Gedächtnis',
      story: 'Sechs Drohnen starten nacheinander. Muss wirklich jede Drohne die langsame Route selbst ausprobieren?',
      goal: 'Liefert 30 Pakete in 300 Takten – auf beiden Testkarten.',
      info: [
        'Variablen, deren Name mit <b>schwarm</b> beginnt (z. B. <b>schwarmA</b>), teilen sich <b>alle</b> Drohnen. Was eine lernt, wissen sofort alle. Sie starten mit 0 – nicht neu setzen, sonst löscht jede Drohne das Wissen der anderen!',
        'Mit eigenen Variablen muss jede Drohne selbst Erfahrungen sammeln – das kostet Zeit.',
        'So lernen auch vernetzte Fahrzeugflotten: Erfahrungen werden geteilt.'
      ],
      swarm: true, noCollision: true,
      map: ROUTE_MAP, legend: routeLegend(),
      variants: [{ routes: routes({ time: 25 }, { time: 110 }) }, { routes: routes({ time: 110 }, { time: 25 }) }],
      routes: routes({ time: 25 }, { time: 110 }),
      agents: atBase(6, 1, 3, i => ({ delay: i * 40 })),
      vars: ['schwarmA', 'schwarmB'],
      blocks: ['sw_route', 'sw_forever', 'sw_if', 'sw_if_else', 'sw_compare', 'sw_set_var', 'sw_var', 'sw_num', 'sw_s_lasttime'],
      target: 30, maxTicks: 300, sharedVars: { schwarmA: 0, schwarmB: 0 },
      par: { blocks: 6 },
      hints: [
        'Dein Programm aus Level 4 – nur mit schwarmA und schwarmB statt zeitA und zeitB, und ohne „setze auf 0“ am Anfang.',
        'Die Variablen schwarmA und schwarmB gibt es schon (Startwert 0) – wähle sie im Variablen-Block aus.',
        'fortlaufend: [falls schwarmA < schwarmB: liefere über A, setze schwarmA auf letzte Flugzeit – sonst: liefere über B, setze schwarmB auf letzte Flugzeit]'
      ]
    },
    {
      id: 'w5-l7', world: 'w5', nr: 7, extension: true,
      title: 'Selbstheilung', concept: 'Ausfallsicherheit',
      story: 'Jeder Flug kostet 25 % Akku. Es gibt nur eine Ladestation – und die passt immer nur für eine Drohne.',
      goal: 'Liefert 24 Pakete, ohne dass eine Drohne abstürzt.',
      info: [
        'Eine Drohne mit wenig Akku fliegt zur Ladestation – die anderen liefern weiter. Ist die Station besetzt, wartet sie in der Schlange.',
        'Niemand plant, wer wann lädt. Die Reihenfolge <b>entsteht</b> von selbst.',
        'Ein System, das trotz Ausfällen weiterarbeitet, nennt man <b>ausfallsicher</b> oder <b>selbstheilend</b>.'
      ],
      swarm: true, noCollision: true,
      map: ROUTE_MAP, legend: routeLegend(true),
      routes: routes({ time: 30 }, { time: 60 }),
      droneEnergy: { start: 100, route: 25 },
      agents: atBase(4, 1, 3, i => ({ delay: i * 8 })),
      blocks: ['sw_route', 'sw_charge', 'sw_forever', 'sw_if', 'sw_if_else', 'sw_compare', 'sw_num', 'sw_s_energy', 'sw_wait'],
      target: 24, maxTicks: 1500,
      par: { blocks: 4, ticks: 420 },
      hints: [
        'Vor jedem Flug: Reicht der Akku noch für einen Flug?',
        'Ein Flug kostet 25 %.',
        'fortlaufend: [falls Energie < 25: lade Akku – sonst: liefere über A]'
      ]
    },
    {
      id: 'w5-l8', world: 'w5', nr: 8, extension: true,
      title: 'Waldbrand', concept: 'System · frei',
      story: 'Im Wald brennt es an mehreren Stellen, und das Feuer breitet sich aus. Die Löschdrohnen tanken am See.',
      goal: 'Löscht alle Brände, bevor mehr als 14 Brandherde gleichzeitig lodern.',
      info: [
        'Jede Drohne fasst 2 Ladungen Wasser. <b>Wasser</b> ist ein Sensor (Zahl).',
        'Fliegen alle Drohnen zum selben Feuer, verschenkt der Schwarm Zeit. Gibt es eine bessere Regel?',
        'Es gibt viele Lösungen – probiere, beobachte, verbessere.'
      ],
      swarm: true, noCollision: true, seed: 5,
      map: FIRE_MAP,
      legend: { B: { type: 'floor', base: true, name: 'Basis' }, W: { type: 'lake' }, T: { type: 'forest' } },
      fires: [[12, 2], [9, 5], [4, 1], [13, 5]],
      fireSpread: { every: 45, limit: 14 },
      water: 2,
      agents: atBase(4, 1, 3),
      win: { type: 'fires' },
      blocks: ['sw_fly', 'sw_extinguish', 'sw_refill', 'sw_wait', 'sw_forever', 'sw_if', 'sw_if_else', 'sw_and', 'sw_not',
        'sw_compare', 'sw_num', 'sw_random', 'sw_set_var', 'sw_change_var', 'sw_var', 'sw_s_here', 'sw_s_water', 'sw_s_fires'],
      vars: ['ziel'],
      maxTicks: 3000,
      par: { blocks: 7, ticks: 200 },
      hints: [
        'Zwei Fälle: Wasser leer → zum See und tanken. Sonst → zum Feuer und löschen.',
        'falls Wasser = 0: [falls bei See: tanke – sonst fliege zum See] – sonst: [falls bei Feuer: lösche – sonst fliege zum nächsten Feuer]',
        'Optimierung: Lass manche Drohnen ab und zu zufällig fliegen – so verteilen sie sich besser.'
      ]
    }
  );
})(typeof window !== 'undefined' ? window : globalThis);
