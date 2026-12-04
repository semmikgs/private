/* Systemwerk – Welt 6: Humanoider Roboter
 * Neue Konzepte: Gelenkwinkel, eigene Blöcke (Unterprogramme), Parameter, Ereignisse, Regelung.
 * Strecke: Feld 0 … n-1 mit Bodenhöhen; Hindernisse mit Höhe; Kisten (Höhe der Hand: unten/mitte/oben).
 * Kern (alle Schulformen): Level 1–5 · Erweiterung: Level 6–8
 */
(function (global) {
  'use strict';
  const SW = global.SW = global.SW || {};
  SW.LEVELS = SW.LEVELS || [];

  const ROBOT = [{ id: 'R1', kind: 'robot', x: 0, y: 0, label: 'Roboter R1' }];
  const flat = n => Array.from({ length: n }, () => 0);
  const base = { map: ['.'], legend: {}, agents: ROBOT };
  const wave = [];
  for (let i = 0; i < 3; i++) wave.push({ schulter: 150, ellbogen: 60 }, { schulter: 150, ellbogen: 0 });

  const JOINT = ['sw_joint', 'sw_num'];
  const WALK = ['sw_leg', 'sw_num'];
  const FUNC = ['sw_def', 'sw_call', 'sw_param'];

  SW.LEVELS.push(
    Object.assign({}, base, {
      id: 'w6-l1', world: 'w6', nr: 1,
      title: 'Gelenke', concept: 'Sequenz · Winkel',
      story: 'Roboter R1 wird zum ersten Mal eingeschaltet. Zuerst testet er seinen Arm.',
      goal: 'Arm nach vorne (90°), dann nach oben (180°), dann wieder nach unten (0°).',
      info: [
        'Ein Gelenk wird über einen <b>Winkel</b> gesteuert: Schulter 0° = Arm hängt nach unten, 90° = nach vorne, 180° = nach oben.',
        'Der Roboter fährt die Winkel nacheinander an – wie bei jeder Sequenz zählt die <b>Reihenfolge</b>.',
        'Oben rechts siehst du die geforderten Posen. Erfüllte Posen werden grün.'
      ],
      robot: { ground: flat(10), start: 3, poses: [{ schulter: 90 }, { schulter: 180 }, { schulter: 0 }] },
      win: { type: 'poses' }, maxTicks: 600,
      blocks: JOINT,
      par: { blocks: 3, ticks: 40 },
      hints: ['Drei Befehle, einer pro Pose.', 'setze Schulter auf 90 · setze Schulter auf 180 · setze Schulter auf 0']
    }),
    Object.assign({}, base, {
      id: 'w6-l2', world: 'w6', nr: 2,
      title: 'Winken', concept: 'Bewegungsablauf · Wiederholung',
      story: 'Besuch kommt! R1 soll freundlich winken: Arm hoch und dreimal mit dem Unterarm winken.',
      goal: 'Schulter auf 150°, dann dreimal Ellbogen 60° → 0°, zum Schluss Arm runter (Schulter 0°).',
      info: [
        'Der <b>Ellbogen</b> beugt den Unterarm: 0° = gestreckt, 60° = angewinkelt.',
        'Ein Bewegungsablauf, der sich wiederholt, gehört in eine <b>Wiederholung</b>.'
      ],
      robot: { ground: flat(10), start: 3, poses: [{ schulter: 150 }].concat(wave, [{ schulter: 0, ellbogen: 0 }]) },
      win: { type: 'poses' }, maxTicks: 800,
      blocks: JOINT.concat(['sw_repeat']),
      par: { blocks: 5, ticks: 110 },
      hints: ['Arm hoch – dann eine Wiederholung – dann Arm runter.', 'wiederhole 3 mal: [setze Ellbogen auf 60 · setze Ellbogen auf 0]', 'setze Schulter auf 150 · wiederhole 3 mal [Ellbogen 60 · Ellbogen 0] · setze Schulter auf 0']
    }),
    Object.assign({}, base, {
      id: 'w6-l3', world: 'w6', nr: 3,
      title: 'Eigener Block', concept: 'Unterprogramm',
      story: 'Laufen ist kompliziert: linkes Bein vor, rechtes Bein vor – und das immer wieder. Bring R1 einen neuen Befehl bei!',
      goal: 'Lass R1 bis zur Zielflagge laufen (8 Schritte).',
      info: [
        'Mit <b>definiere</b> baust du einen <b>eigenen Block</b>: Du gibst ihm einen Namen (z. B. „Schritt“) und legst die Befehle hinein.',
        'Mit <b>führe … aus</b> rufst du deinen Block auf – so oft du willst. Das nennt man <b>Unterprogramm</b> oder <b>Funktion</b>.',
        'Ein Bein darf nie mehr als ein Feld vor dem anderen sein – immer abwechselnd: links, rechts, links …'
      ],
      robot: { ground: flat(14), start: 1, goal: 9 },
      win: { type: 'walk' }, maxTicks: 800,
      blocks: WALK.concat(FUNC, ['sw_repeat']),
      par: { blocks: 5, ticks: 110 },
      hints: [
        'Ziehe „definiere Schritt“ auf die Fläche und lege die beiden Bein-Befehle hinein.',
        'Im Hauptprogramm unter START: wiederhole 8 mal „führe Schritt aus“.',
        'definiere Schritt: [Bein links vor (0) · Bein rechts vor (0)] · START: wiederhole 8 mal [führe Schritt aus]'
      ]
    }),
    Object.assign({}, base, {
      id: 'w6-l4', world: 'w6', nr: 4,
      title: 'Treppe', concept: 'Parameter',
      story: 'Vor R1 liegt eine Treppe. Auf der Treppe muss er die Füße heben, auf flachem Boden lieber nicht – das kostet Zeit.',
      goal: 'Steige die Treppe hinauf bis zur Zielflagge.',
      info: [
        'Ein eigener Block kann einen <b>Wert</b> bekommen – einen <b>Parameter</b>. „führe Schritt aus mit 1“ übergibt die Zahl 1.',
        'Im Block steht dann statt einer festen Zahl der Baustein <b>Wert</b>: So wird derselbe Block mal mit 0, mal mit 1 ausgeführt.',
        'Füße hoch heben dauert länger. Für drei Sterne nur dort heben, wo es nötig ist.'
      ],
      robot: { ground: [0, 0, 0, 0, 0, 1, 2, 3, 3, 3, 3, 3, 3, 3], start: 1, goal: 11 },
      win: { type: 'walk' }, maxTicks: 1000,
      blocks: WALK.concat(FUNC, ['sw_repeat']),
      par: { blocks: 9, ticks: 140 },
      hints: [
        'Definiere „Schritt“ mit Bein links vor (Wert) und Bein rechts vor (Wert).',
        'Flach: Schritt mit 0. Treppe: Schritt mit 1.',
        'wiederhole 3 mal [Schritt mit 0] · wiederhole 3 mal [Schritt mit 1] · wiederhole 4 mal [Schritt mit 0]'
      ]
    }),
    Object.assign({}, base, {
      id: 'w6-l5', world: 'w6', nr: 5,
      title: 'Hindernisse', concept: 'Ereignis',
      story: 'Im Lager stehen Kisten im Weg – jedes Mal woanders. R1 soll selbst reagieren, sobald er ein Hindernis sieht.',
      goal: 'Laufe auf allen drei Testkarten bis zum Ziel, ohne zu stolpern.',
      info: [
        'Ein <b>Ereignis</b>-Block „<b>wenn Hindernis vorne</b>“ wird automatisch ausgeführt, sobald der Sensor anschlägt – egal, wo das Hauptprogramm gerade ist.',
        'Das Hauptprogramm läuft einfach Schritt für Schritt zum Ziel. Das Ereignis kümmert sich ums Drübersteigen.',
        'So arbeiten auch echte Roboter: Ein Hauptablauf plus Reaktionen auf das, was passiert.'
      ],
      robot: { ground: flat(14), start: 1, goal: 11 },
      variants: [{ robot: { ground: flat(14), start: 1, goal: 11, obstacles: { 5: 2 } } },
        { robot: { ground: flat(14), start: 1, goal: 11, obstacles: { 3: 2, 8: 2 } } },
        { robot: { ground: flat(14), start: 1, goal: 11, obstacles: { 6: 2, 7: 2 } } }],
      win: { type: 'walk' }, maxTicks: 1200,
      blocks: WALK.concat(FUNC, ['sw_event', 'sw_repeat', 'sw_until', 'sw_s_obst', 'sw_s_rgoal']),
      par: { blocks: 7, ticks: 420 },
      hints: [
        'Hauptprogramm: wiederhole bis am Ziel: führe Schritt aus mit 0.',
        'Ereignis: wenn Hindernis vorne → führe Schritt aus mit 2.',
        'Dein Block „Schritt“ mit Parameter aus Level 4 wird hier wiederverwendet.'
      ]
    }),
    Object.assign({}, base, {
      id: 'w6-l6', world: 'w6', nr: 6, extension: true,
      title: 'Gleichgewicht', concept: 'Regelung',
      story: 'Auf der Baustelle gibt es heftige Windböen. R1 muss ständig gegensteuern, um nicht umzufallen.',
      goal: 'Bleib 400 Takte lang stehen.',
      info: [
        'Der Sensor <b>Neigung</b> misst, wie schief R1 steht (in Grad, + nach vorne, − nach hinten).',
        'Eine Neigung wird von selbst immer größer – ohne Gegensteuern kippt R1 bei 25°.',
        'Je stärker er sich neigt, desto stärker muss er gegensteuern: „neige Oberkörper um <b>Neigung</b>“. So arbeitet ein <b>Regler</b>.'
      ],
      robot: { ground: flat(10), start: 4, gusts: [[30, 60, 0.25], [120, 150, -0.3], [200, 240, 0.2], [300, 330, -0.35]] },
      win: { type: 'survive', ticks: 400 },
      blocks: ['sw_lean', 'sw_forever', 'sw_if', 'sw_if_else', 'sw_compare', 'sw_num', 'sw_arith', 'sw_wait', 'sw_s_tilt'],
      par: { blocks: 2 },
      hints: ['Ohne Gegensteuern wächst die Neigung immer weiter.', 'In einer Dauerschleife: falls Neigung > 2: neige um 3, falls Neigung < −2: neige um −3.', 'Eleganter: wiederhole fortlaufend [neige Oberkörper um Neigung]']
    }),
    Object.assign({}, base, {
      id: 'w6-l7', world: 'w6', nr: 7, extension: true,
      title: 'Kisten ins Regal', concept: 'Zerlegung in Teilaufgaben',
      story: 'R1 hilft im Lager: Zwei Kisten stehen auf Tischen und müssen ins obere Regalfach.',
      goal: 'Stelle beide Kisten in die oberen Regalfächer.',
      info: [
        'Die Hand ist <b>unten</b> (Schulter unter 60°), in der <b>Mitte</b> (60–120°) oder <b>oben</b> (über 120°). Sie muss zur Kiste bzw. zum Regalfach passen.',
        'Zerlege die Aufgabe: eigene Blöcke wie „gehe“, „hole Kiste“ und „stelle oben ab“ machen das Programm kurz und lesbar.',
        'R1 kann nur vorwärts laufen – die Reihenfolge ist wichtig.'
      ],
      robot: { ground: flat(14), start: 1, boxes: [{ x: 3, level: 'mitte' }, { x: 8, level: 'mitte' }], shelves: [{ x: 6, level: 'oben' }, { x: 11, level: 'oben' }] },
      target: 2, maxTicks: 1500,
      blocks: WALK.concat(JOINT, FUNC, ['sw_grab', 'sw_drop', 'sw_repeat', 'sw_repeat_n', 'sw_s_box']),
      par: { blocks: 22, ticks: 260 },
      hints: [
        'definiere gehe (Wert): wiederhole Wert mal [Bein links vor · Bein rechts vor]',
        'definiere hole: Schulter 90 · nimm auf — definiere abstellen: Schulter 150 · lege ab',
        'gehe 2 · hole · gehe 3 · abstellen · gehe 2 · hole · gehe 3 · abstellen'
      ]
    }),
    Object.assign({}, base, {
      id: 'w6-l8', world: 'w6', nr: 8, extension: true,
      title: 'Parcours', concept: 'System · frei',
      story: 'Die Abschlussprüfung für R1: Treppen, Hindernisse – und eine Kiste, die vom Boden ins oberste Regal muss.',
      goal: 'Trage die Kiste über den Parcours ins Regal am Ende.',
      info: [
        'Der Sensor <b>Höhe vorne</b> sagt, wie hoch der Fuß für den nächsten Schritt gehoben werden muss.',
        'Kombiniere, was du kennst: eigene Blöcke, Parameter, Ereignisse, Gelenke.',
        'Es gibt viele Lösungen – die kürzeste und schnellste bekommt drei Sterne.'
      ],
      robot: {
        ground: [0, 0, 0, 1, 1, 0, 0, 0, 2, 2, 2, 0, 0, 0, 0, 0], start: 1,
        obstacles: { 6: 1, 13: 2 }, boxes: [{ x: 2, level: 'unten' }], shelves: [{ x: 15, level: 'oben' }]
      },
      target: 1, maxTicks: 2000,
      blocks: WALK.concat(JOINT, FUNC, ['sw_event', 'sw_grab', 'sw_drop', 'sw_repeat', 'sw_repeat_n', 'sw_until', 'sw_if', 'sw_if_else', 'sw_compare',
        'sw_s_obst', 'sw_s_step', 'sw_s_rise', 'sw_s_box', 'sw_s_loaded']),
      par: { blocks: 10, ticks: 300 },
      hints: [
        'Ein Block „Schritt“ mit Parameter und dem Sensor „Höhe vorne“ als Wert passt sich jeder Stufe an.',
        'Zuerst zur Kiste (Schulter auf 30 für unten), aufnehmen, dann Schritt für Schritt bis zum Regal.',
        'wiederhole bis Kiste hier … · nimm auf · wiederhole 13 mal [Schritt mit Höhe vorne] · Schulter 150 · lege ab'
      ]
    })
  );
})(typeof window !== 'undefined' ? window : globalThis);
