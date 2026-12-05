/* Systemwerk – Welt 3: Autonomes Fahren
 * Neue Konzepte: verschachtelte Bedingungen, und/oder, Zahlensensor (Abstand), Zustand (Variable als Zustand).
 * Karte: '#' Gebäude, '.' Gehweg/Grünfläche, 'r' Straße, weitere Zeichen laut legend.
 * Kern (alle Schulformen): Level 1–5 · Erweiterung: Level 6–8
 */
(function (global) {
  'use strict';
  const SW = global.SW = global.SW || {};
  SW.LEVELS = SW.LEVELS || [];

  const ROAD = { type: 'road' };
  const GOAL = { type: 'goal' };
  const CAR = (x, y, dir) => ({ id: 'C1', kind: 'car', x, y, dir, label: 'Auto C1' });

  // Rundkurs im Uhrzeigersinn ablaufen (für Fremdautos): geradeaus, sonst rechts
  function tracePath(map, sx, sy, dir) {
    const D = [[0, -1], [1, 0], [0, 1], [-1, 0]];
    const isRoad = (x, y) => { const c = (map[y] || '')[x]; return c && c !== '#' && c !== '.'; };
    const path = [[sx, sy]];
    let x = sx, y = sy, d = dir;
    for (let guard = 0; guard < 400; guard++) {
      if (!isRoad(x + D[d][0], y + D[d][1])) d = (d + 1) % 4;
      x += D[d][0]; y += D[d][1];
      if (x === sx && y === sy) break;
      path.push([x, y]);
    }
    return path;
  }
  function rotate(path, start) { return path.slice(start).concat(path.slice(0, start)); }

  /* ---------- Level 1: Testkarten ---------- */
  const L1V = [
    { map: ['#########', '#Srrr...#', '#...r...#', '#...rrrZ#', '#########'], agents: [CAR(1, 1, 1)] },
    { map: ['##########', '#S.......#', '#r..rrrr.#', '#rrrr..r.#', '#......rZ#', '##########'], agents: [CAR(1, 1, 2)] },
    { map: ['#########', '#Z......#', '#r..rrr.#', '#rrrr.r.#', '#.....rS#', '#########'], agents: [CAR(7, 4, 3)] }
  ];

  /* ---------- Level 2: Ampel ---------- */
  const L2MAP = ['############', '#..........#', '#SrrrrLrrrZ#', '#..........#', '############'];
  const L2V = [0, 35, 62].map(off => ({ map: L2MAP, legend: { S: ROAD, Z: GOAL, r: ROAD, L: { type: 'light', green: 30, red: 40, offset: off } }, agents: [CAR(1, 2, 1)] }));

  /* ---------- Level 3: Ampel + Zebrastreifen ---------- */
  const L3MAP = ['##############', '#............#', '#SrrrLrrrzrrZ#', '#............#', '##############'];
  const L3V = [[0, 0], [45, 30]].map(([off, pedOff]) => ({
    map: L3MAP,
    legend: { S: ROAD, Z: GOAL, r: ROAD, z: { type: 'cross', group: 1 }, L: { type: 'light', green: 30, red: 35, offset: off } },
    agents: [CAR(1, 2, 1)],
    peds: [{ path: [[9, 1], [9, 2], [9, 3]], step: 10, pause: 24, offset: pedOff }]
  }));

  /* ---------- Level 4: Abstand ---------- */
  const L4ROW = '#S' + 'r'.repeat(13) + 'Z' + 'rr' + '#';
  const L4MAP = ['#'.repeat(L4ROW.length), '#' + '.'.repeat(L4ROW.length - 2) + '#', L4ROW, '#' + '.'.repeat(L4ROW.length - 2) + '#', '#'.repeat(L4ROW.length)];
  const npcLine = Array.from({ length: L4ROW.length - 5 }, (_, i) => [4 + i, 2]); // x=4 … Ende
  const L4V = [[[2, 40], [7, 30]], [[1, 15], [4, 50], [9, 20]], [[5, 70]]].map(stops => ({
    map: L4MAP, agents: [CAR(1, 2, 1)],
    npcs: [{ path: npcLine, step: 5, stops, color: '#f472b6' }]
  }));

  /* ---------- Level 5: Rechts vor links ---------- */
  const L5MAP = [
    '###############',
    '#....r....r...#',
    '#....r....r...#',
    '#SrrrJrrrrJrrZ#',
    '#....r....r...#',
    '#....r....r...#',
    '###############'
  ];
  const up = x => [[x, 5], [x, 4], [x, 3], [x, 2], [x, 1]];
  const down = x => [[x, 1], [x, 2], [x, 3], [x, 4], [x, 5]];
  const L5V = [
    [{ path: up(5), start: 14, step: 6, color: '#f472b6' }, { path: up(10), start: 40, step: 6, color: '#fbbf24' }, { path: down(10), start: 0, step: 6, yieldTo: true, color: '#a78bfa' }],
    [{ path: up(5), start: 1, step: 7, color: '#f472b6' }, { path: up(5), start: 26, step: 7, color: '#60a5fa' }, { path: up(10), start: 58, step: 6, color: '#fbbf24' }],
    [{ path: down(5), start: 10, step: 6, yieldTo: true, color: '#a78bfa' }, { path: up(10), start: 30, step: 5, color: '#f472b6' }, { path: up(10), start: 48, step: 5, color: '#fbbf24' }]
  ].map(npcs => ({ map: L5MAP, agents: [CAR(1, 3, 1)], npcs }));

  /* ---------- Level 6: Lieferfahrt ---------- */
  const L6MAP = ['##########', '#........#', '#.DrrrrA.#', '#.r....r.#', '#.rrrBrr.#', '#........#', '##########'];

  /* ---------- Level 7: Einparken ---------- */
  function parkVariant(pattern) {
    const n = pattern.length + 3;
    const street = '#S' + 'r'.repeat(n - 1) + '#';
    const row = '#.' + pattern + '.'.repeat(street.length - 3 - pattern.length) + '#';
    return {
      map: ['#'.repeat(street.length), '#' + '.'.repeat(street.length - 2) + '#', street, row, '#'.repeat(street.length)],
      agents: [CAR(1, 2, 1)]
    };
  }
  const L7V = [parkVariant('cpcpcppcc'), parkVariant('ppcpcc'), parkVariant('pcpcpcpp')];

  /* ---------- Level 8: Robotaxi ---------- */
  const L8MAP = [
    '#############',
    '#...........#',
    '#.HrrLrrrrr.#',
    '#.r.......r.#',
    '#.r.......z.#',
    '#.rrrrGrrrr.#',
    '#############'
  ];
  const L8LOOP = tracePath(L8MAP, 2, 2, 1);

  SW.LEVELS.push(
    {
      id: 'w3-l1', world: 'w3', nr: 1,
      title: 'Spur halten', concept: 'verschachtelte Bedingungen',
      story: 'Das Testauto C1 soll zum ersten Mal ohne Fahrer fahren. Es kennt die Straße nicht – nur seine Sensoren.',
      goal: 'Fahre auf allen drei Teststrecken bis zum Ziel.',
      info: [
        'Das Auto prüft: Ist <b>vorne</b> Straße? Ist <b>links</b> Straße? Ist <b>rechts</b> Straße?',
        'Eine Bedingung kann <b>in einer anderen stecken</b>: falls vorne frei → fahren, sonst prüfe weiter: falls links … sonst …',
        'Weil die drei Strecken verschieden sind, hilft kein fest eingezählter Weg.'
      ],
      variants: L1V, map: L1V[0].map, agents: L1V[0].agents,
      legend: { S: ROAD, Z: GOAL, r: ROAD },
      blocks: ['sw_forward', 'sw_turn', 'sw_repeat', 'sw_until', 'sw_if', 'sw_if_else', 'sw_not', 'sw_s_road', 'sw_s_goal'],
      win: { type: 'reach' }, maxTicks: 800,
      par: { blocks: 6, ticks: 240 },
      hints: [
        'Wiederhole, bis das Auto am Ziel ist.',
        'Ist vorne Straße, fahre. Sonst entscheide zwischen links und rechts.',
        'wiederhole bis am Ziel: [falls Straße vorne: vorwärts – sonst: [falls Straße links: drehe links – sonst: drehe rechts]]'
      ]
    },
    {
      id: 'w3-l2', world: 'w3', nr: 2,
      title: 'Rote Ampel', concept: 'Bedingung · Warten',
      story: 'Die erste Ampel. Ein Mensch sieht Rot und bremst – das Auto muss das selbst entscheiden.',
      goal: 'Fahre zum Ziel, ohne über Rot zu fahren – auf allen drei Testkarten.',
      info: [
        'Der Sensor <b>Ampel vorne rot?</b> schaut auf das nächste Feld.',
        'Bei Rot wartet das Auto kurz und prüft dann erneut. Bei Grün fährt es weiter.',
        'Die Ampel schaltet auf jeder Testkarte zu einer anderen Zeit – feste Wartezeiten funktionieren nicht.'
      ],
      variants: L2V, map: L2V[0].map, agents: L2V[0].agents, legend: L2V[0].legend,
      blocks: ['sw_forward', 'sw_repeat', 'sw_until', 'sw_if', 'sw_if_else', 'sw_wait', 'sw_s_light', 'sw_s_goal'],
      win: { type: 'reach' }, maxTicks: 500,
      par: { blocks: 4, ticks: 200 },
      hints: [
        'Das Auto braucht eine Schleife bis zum Ziel.',
        'In jedem Durchlauf: Ist die Ampel rot? Dann kurz warten – sonst ein Feld fahren.',
        'wiederhole bis am Ziel: [falls Ampel vorne rot: warte 1 Takte – sonst: vorwärts]'
      ]
    },
    {
      id: 'w3-l3', world: 'w3', nr: 3,
      title: 'Zebrastreifen', concept: 'und / oder',
      story: 'In der Innenstadt gibt es Ampeln und Zebrastreifen. Fußgänger haben Vorrang.',
      goal: 'Erreiche das Ziel ohne Rotlicht und ohne Fußgänger zu gefährden.',
      info: [
        'Es gibt jetzt zwei Gründe zu warten: rote Ampel <b>oder</b> Fußgänger vorne.',
        'Mit dem Block <b>… oder …</b> verbindest du zwei Bedingungen: Wahr, wenn mindestens eine davon wahr ist.',
        '<b>… und …</b> ist nur wahr, wenn beide wahr sind.'
      ],
      variants: L3V, map: L3V[0].map, agents: L3V[0].agents, legend: L3V[0].legend, peds: L3V[0].peds,
      blocks: ['sw_forward', 'sw_until', 'sw_if', 'sw_if_else', 'sw_wait', 'sw_and', 'sw_not', 'sw_s_light', 'sw_s_ped', 'sw_s_goal'],
      win: { type: 'reach' }, maxTicks: 700,
      par: { blocks: 4, ticks: 170 },
      hints: [
        'Wann muss das Auto warten? Es gibt zwei Fälle.',
        'Verbinde „Ampel vorne rot?“ und „Fußgänger vorne?“ mit „oder“.',
        'wiederhole bis am Ziel: [falls Ampel vorne rot oder Fußgänger vorne: warte 1 Takte – sonst: vorwärts]'
      ]
    },
    {
      id: 'w3-l4', world: 'w3', nr: 4,
      title: 'Abstand halten', concept: 'Zahlensensor · Vergleich',
      story: 'Vor dir fährt ein Lieferwagen. Er bremst immer wieder unvorhersehbar.',
      goal: 'Folge dem Lieferwagen bis zum Ziel – mit mindestens einem freien Feld Abstand.',
      info: [
        'Der Sensor <b>Abstand</b> zählt die freien Felder bis zum nächsten Auto (höchstens 9).',
        'Nach jedem Fahrschritt muss noch mindestens <b>ein Feld frei</b> sein – sonst gilt der Sicherheitsabstand als unterschritten.',
        'Überlege: Bei welchem Abstand darfst du noch ein Feld vorfahren?'
      ],
      variants: L4V, map: L4V[0].map, agents: L4V[0].agents, npcs: L4V[0].npcs,
      legend: { S: ROAD, Z: GOAL, r: ROAD },
      safeDistance: true,
      blocks: ['sw_forward', 'sw_until', 'sw_if', 'sw_if_else', 'sw_wait', 'sw_compare', 'sw_num', 'sw_s_dist', 'sw_s_goal'],
      win: { type: 'reach' }, maxTicks: 900,
      par: { blocks: 4, ticks: 500 },
      hints: [
        'Vergleiche den Abstand mit einer Zahl.',
        'Ist Abstand 1, wäre nach dem Fahren kein Feld mehr frei.',
        'wiederhole bis am Ziel: [falls Abstand > 1: vorwärts – sonst: warte 1 Takte]'
      ]
    },
    {
      id: 'w3-l5', world: 'w3', nr: 5,
      title: 'Rechts vor links', concept: 'Vorfahrt · Sensor',
      story: 'Zwei Kreuzungen ohne Ampel. Hier gilt die wichtigste Regel im Straßenverkehr.',
      goal: 'Überquere beide Kreuzungen, ohne jemandem die Vorfahrt zu nehmen.',
      info: [
        '<b>Rechts vor links:</b> Kommt ein Auto von rechts, muss C1 warten. Autos von links warten auf C1.',
        'Der Sensor <b>Auto von rechts?</b> prüft die Kreuzung direkt vor dem Auto.',
        'Fährt C1 in die Kreuzung, obwohl jemand von rechts kommt, ist die Fahrt gescheitert.'
      ],
      variants: L5V, map: L5V[0].map, agents: L5V[0].agents, npcs: L5V[0].npcs,
      legend: { S: ROAD, Z: GOAL, r: ROAD, J: { type: 'junction' } },
      blocks: ['sw_forward', 'sw_until', 'sw_if', 'sw_if_else', 'sw_wait', 'sw_and', 'sw_not', 'sw_s_right', 'sw_s_goal'],
      win: { type: 'reach' }, maxTicks: 700,
      par: { blocks: 4, ticks: 300 },
      hints: [
        'Wie bei der Ampel: warten oder fahren – in jedem Schritt neu entscheiden.',
        'Der Grund zum Warten ist jetzt „Auto von rechts?“.',
        'wiederhole bis am Ziel: [falls Auto von rechts: warte 1 Takte – sonst: vorwärts]'
      ]
    },
    {
      id: 'w3-l6', world: 'w3', nr: 6, extension: true,
      title: 'Lieferfahrt', concept: 'Zustand',
      story: 'C1 fährt jetzt Pakete aus. Kunde 1 und Kunde 2 bekommen abwechselnd ein Paket – beide liegen auf derselben Runde.',
      goal: 'Liefere 4 Pakete: abwechselnd an Kunde 1 und Kunde 2.',
      info: [
        'Beim Vorbeifahren muss C1 wissen: <b>Für wen</b> ist das nächste Paket? Das merkt es sich in einer Variable – einem <b>Zustand</b>.',
        'Zum Beispiel: <b>ziel = 1</b> heißt „nächstes Paket an Kunde 1“. Nach dem Abliefern wechselt der Zustand auf 2.',
        'Ein Programm, das zwischen Zuständen wechselt, heißt <b>Zustandsautomat</b>. Auch echte Autos arbeiten so (Parken, Fahren, Laden …).'
      ],
      map: L6MAP,
      legend: {
        r: ROAD,
        D: { type: 'source', road: true, kind: 'paket', name: 'Depot' },
        A: { type: 'sink', road: true, kind: 'paket', name: 'Kunde 1' },
        B: { type: 'sink', road: true, kind: 'paket', name: 'Kunde 2' }
      },
      order: ['Kunde 1', 'Kunde 2'],
      agents: [CAR(2, 2, 1)],
      vars: ['ziel'],
      blocks: ['sw_forward', 'sw_turn', 'sw_grab', 'sw_drop', 'sw_forever', 'sw_if', 'sw_if_else', 'sw_and', 'sw_not',
        'sw_compare', 'sw_set_var', 'sw_var', 'sw_num', 'sw_s_road', 'sw_s_place', 'sw_s_loaded'],
      target: 4, maxTicks: 2500,
      par: { blocks: 13, ticks: 430 },
      hints: [
        'Die Fahrt selbst: falls Straße vorne → vorwärts, sonst drehe rechts. Davor stehen die Entscheidungen.',
        'Am Depot: aufnehmen, wenn nichts geladen ist. Beim Kunden: nur abgeben, wenn er gerade dran ist und etwas geladen ist.',
        'setze ziel auf 1 · fortlaufend: [falls bei Depot und nicht geladen: nimm] [falls bei Kunde 1 und geladen und ziel = 1: lege ab, setze ziel auf 2] [… Kunde 2 …] [Fahren]'
      ]
    },
    {
      id: 'w3-l7', world: 'w3', nr: 7, extension: true,
      title: 'Einparken', concept: 'Zähler · Ablauf',
      story: 'Die Straße ist zugeparkt. C1 braucht zwei freie Plätze nebeneinander.',
      goal: 'Finde die erste Lücke aus zwei freien Plätzen und parke ein – auf allen Testkarten.',
      info: [
        'Der Sensor <b>Parklücke rechts?</b> meldet, ob der Platz rechts neben dem Auto frei ist.',
        'Zähle freie Plätze in einer Variable. Kommt ein besetzter Platz, beginnt das Zählen von vorn (<b>setze auf 0</b>).',
        'Sind zwei Plätze hintereinander frei: rechts drehen und einfahren.'
      ],
      variants: L7V, map: L7V[0].map, agents: L7V[0].agents,
      legend: { S: ROAD, r: ROAD, p: { type: 'parking' }, c: { type: 'parked' } },
      parkGap: true,
      vars: ['lücke'],
      blocks: ['sw_forward', 'sw_turn', 'sw_until', 'sw_if', 'sw_if_else', 'sw_compare', 'sw_set_var', 'sw_change_var', 'sw_var', 'sw_num', 'sw_s_spot'],
      win: { type: 'reach' }, maxTicks: 600,
      par: { blocks: 8, ticks: 150 },
      hints: [
        'Fahre in einer Schleife, bis die Lücke groß genug ist.',
        'Nach jedem Feld: Platz frei → lücke um 1 erhöhen, sonst lücke auf 0 setzen.',
        'setze lücke auf 0 · wiederhole bis lücke = 2: [vorwärts · falls Parklücke rechts: ändere lücke um 1 – sonst setze lücke auf 0] · drehe rechts · vorwärts'
      ]
    },
    {
      id: 'w3-l8', world: 'w3', nr: 8, extension: true,
      title: 'Robotaxi', concept: 'System · frei',
      story: 'C1 wird Robotaxi: Fahrgäste an Haltestelle A abholen, an Haltestelle B absetzen. Mit Ampel, Zebrastreifen und einem Linienbus auf derselben Strecke.',
      goal: 'Bringe 3 Fahrgäste von A nach B – sicher und regelkonform.',
      info: [
        '<b>Haltestelle A</b> (pink, „Einsteigen“): mit <b>nimm auf</b> steigt ein Fahrgast ein. <b>Haltestelle B</b> (grün, „Aussteigen“): mit <b>lege ab</b> steigt er aus. Das Ziel, das gerade dran ist, blinkt.',
        'Hier kommt alles zusammen: Spur halten, Ampel, Fußgänger, Abstand und ein Zustand (Fahrgast an Bord?).',
        'Der Bus hält manchmal an – mindestens ein Feld Abstand ist Pflicht.',
        'Es gibt viele Lösungen. Baue dein Programm Schritt für Schritt auf und teste oft.'
      ],
      map: L8MAP,
      legend: {
        r: ROAD, z: { type: 'cross', group: 1 },
        L: { type: 'light', green: 35, red: 30, offset: 10 },
        H: { type: 'source', road: true, kind: 'gast', name: 'Haltestelle A', every: 30 },
        G: { type: 'sink', road: true, kind: 'gast', name: 'Haltestelle B' }
      },
      agents: [CAR(2, 2, 1)],
      npcs: [{ path: rotate(L8LOOP, 10), step: 8, loop: true, stops: [[6, 40], [16, 30]], color: '#fbbf24' }],
      peds: [{ path: [[9, 4], [10, 4], [11, 4]], step: 10, pause: 40, offset: 20 }],
      safeDistance: true,
      blocks: ['sw_forward', 'sw_turn', 'sw_grab', 'sw_drop', 'sw_wait', 'sw_repeat', 'sw_until', 'sw_forever', 'sw_if', 'sw_if_else',
        'sw_and', 'sw_not', 'sw_compare', 'sw_num', 'sw_set_var', 'sw_change_var', 'sw_var',
        'sw_s_road', 'sw_s_light', 'sw_s_ped', 'sw_s_dist', 'sw_s_place', 'sw_s_loaded'],
      vars: ['fahrgäste'],
      target: 3, maxTicks: 3000,
      par: { blocks: 12, ticks: 700 },
      hints: [
        'Beginne mit „Spur halten“ auf dem Rundkurs (vorne frei → fahren, sonst rechts drehen).',
        'Ergänze vor dem Fahren die Gründe zum Warten: Ampel rot, Fußgänger vorne, Abstand zu klein.',
        'An Haltestelle A einsteigen lassen, wenn niemand an Bord ist – an Haltestelle B aussteigen lassen, wenn jemand an Bord ist.'
      ]
    }
  );
})(typeof window !== 'undefined' ? window : globalThis);
