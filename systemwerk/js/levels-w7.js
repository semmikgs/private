/* Systemwerk – Welt 7: Raketenstart & Orbit
 * Neue Konzepte: Zählschleife rückwärts, Sensorwerte, Rechnen mit Variablen, Regelkreis, Formeln.
 * Physik: Schub, Masse, Treibstoff, Schwerkraft; 1 Takt = 0,5 s.
 * Kern (alle Schulformen): Level 1–5 · Erweiterung: Level 6–8
 */
(function (global) {
  'use strict';
  const SW = global.SW = global.SW || {};
  SW.LEVELS = SW.LEVELS || [];

  const ROCKET = [{ id: 'K1', kind: 'rocket', x: 0, y: 0, label: 'Rakete K1' }];
  const base = { map: ['.'], legend: {}, agents: ROCKET, maxTicks: 3000 };
  const L = def => Object.assign({}, base, def);
  const FLY = ['sw_throttle', 'sw_num'];

  SW.LEVELS.push(
    L({
      id: 'w7-l1', world: 'w7', nr: 1,
      title: 'Countdown', concept: 'Zählschleife',
      story: 'Startrampe 1, alles bereit. Vor jedem Start läuft der Countdown: 10, 9, 8 … 1 – erst dann wird gezündet.',
      goal: 'Zähle von 10 bis 1 herunter, zeige jede Zahl an und zünde danach das Triebwerk.',
      info: [
        '<b>zähle k von 10 bis 1</b> setzt die Variable k nacheinander auf 10, 9, 8 … 1. Das geht auch rückwärts!',
        '<b>zeige</b> bringt einen Wert auf die große Anzeige. Mit <b>warte</b> lässt du zwischen den Zahlen etwas Zeit.',
        'Wer zu früh zündet oder sich verzählt, verursacht einen Fehlstart.'
      ],
      rocket: { stages: [{ dry: 3000, fuel: 2000, thrust: 80000, isp: 250 }] },
      countdown: [10, 9, 8, 7, 6, 5, 4, 3, 2, 1],
      win: { type: 'countdown' },
      vars: ['k'],
      blocks: FLY.concat(['sw_for', 'sw_show', 'sw_var', 'sw_wait', 'sw_repeat']),
      par: { blocks: 4, ticks: 60 },
      hints: ['Eine Zählschleife von 10 bis 1 – in ihr: zeige k.', 'Nach der Schleife: setze Schub auf 100.', 'zähle k von 10 bis 1: [zeige k · warte 2 Takte] · setze Schub auf 100']
    }),
    L({
      id: 'w7-l2', world: 'w7', nr: 2,
      title: 'Brennschluss', concept: 'warten auf einen Sensorwert',
      story: 'Eine Höhenforschungsrakete soll Messgeräte in 20 bis 25 km Höhe bringen – nicht höher, sonst sind sie verloren.',
      goal: 'Erreiche eine Gipfelhöhe zwischen 20 und 25 km.',
      info: [
        'Auch nach dem Abschalten fliegt die Rakete noch weiter nach oben – bis die Schwerkraft sie abgebremst hat (Gipfelhöhe).',
        'Der Sensor <b>Höhe</b> misst in Metern. <b>wiederhole bis Höhe > …</b> (ohne Inhalt) wartet, bis die Höhe erreicht ist.',
        'Wann musst du abschalten? Probiere aus – die Anzeige zeigt dir die erreichte Gipfelhöhe.'
      ],
      rocket: { stages: [{ dry: 3000, fuel: 2000, thrust: 80000, isp: 250 }] },
      win: { type: 'apex', min: 20000, max: 25000 },
      blocks: FLY.concat(['sw_until', 'sw_compare', 'sw_s_alt', 'sw_s_vy', 'sw_wait']),
      par: { blocks: 3, ticks: 220 },
      hints: ['Volle Kraft – dann warten – dann Schub 0.', 'Bei etwa 10 km Höhe abschalten.', 'setze Schub auf 100 · wiederhole bis Höhe > 10000 · setze Schub auf 0']
    }),
    L({
      id: 'w7-l3', world: 'w7', nr: 3,
      title: 'g-Grenze', concept: 'Regelkreis',
      story: 'Mit Crew an Bord darf die Beschleunigung höchstens 3 g betragen. Aber je mehr Treibstoff verbrennt, desto leichter wird die Rakete – und desto stärker beschleunigt sie.',
      goal: 'Fliege über 300 km hoch, ohne 3 g zu überschreiten.',
      info: [
        'Der Sensor <b>Beschleunigung</b> misst in g (1 g = Erdanziehung).',
        'Merke dir den Schub in einer Variable. Ist die Beschleunigung zu hoch, verringere sie ein wenig – immer wieder, solange noch Treibstoff da ist.',
        'Messen → vergleichen → nachstellen: Das ist ein <b>Regelkreis</b>.'
      ],
      rocket: { stages: [{ dry: 1500, fuel: 3500, thrust: 120000, isp: 280 }] },
      gLimit: 3,
      win: { type: 'apex', min: 300000, max: 1e9 },
      vars: ['schub'],
      maxTicks: 4000,
      blocks: FLY.concat(['sw_until', 'sw_if', 'sw_if_else', 'sw_compare', 'sw_set_var', 'sw_change_var', 'sw_var', 'sw_s_gforce', 'sw_s_fuel', 'sw_s_alt']),
      par: { blocks: 6, ticks: 760 },
      hints: ['Starte mit setze schub auf 100 und setze Schub auf schub.', 'wiederhole bis Treibstoff = 0: falls Beschleunigung > 2.9 → ändere schub um −2 und setze Schub auf schub.', 'Nur nachstellen, wenn es nötig ist.']
    }),
    L({
      id: 'w7-l4', world: 'w7', nr: 4,
      title: 'Stufentrennung', concept: 'Zustand · Ablauf',
      story: 'Die Rakete hat zwei Stufen. Ist die erste leer, ist sie nur noch Ballast – also abwerfen und die zweite zünden!',
      goal: 'Erreiche eine Gipfelhöhe über 300 km.',
      info: [
        'Der Sensor <b>Treibstoff</b> zeigt den Füllstand der <b>aktuellen</b> Stufe in Prozent.',
        'Nach <b>trenne Stufe</b> ist das Triebwerk aus – die nächste Stufe muss neu gezündet werden.',
        'Ohne Trennung schleppt die Rakete das leere Gewicht mit und kommt nicht hoch genug.'
      ],
      rocket: { stages: [{ dry: 2500, fuel: 4000, thrust: 120000, isp: 260 }, { dry: 400, fuel: 800, thrust: 15000, isp: 300 }] },
      win: { type: 'apex', min: 300000, max: 1e9 },
      maxTicks: 4000,
      blocks: FLY.concat(['sw_stage', 'sw_until', 'sw_if', 'sw_compare', 'sw_s_fuel', 'sw_s_alt', 'sw_wait']),
      par: { blocks: 5, ticks: 1200 },
      hints: ['Volle Kraft, dann warten, bis Treibstoff = 0 ist.', 'Dann trennen und neu zünden.', 'setze Schub auf 100 · wiederhole bis Treibstoff = 0 · trenne Stufe · setze Schub auf 100']
    }),
    L({
      id: 'w7-l5', world: 'w7', nr: 5,
      title: 'Sanfte Landung', concept: 'Regelkreis',
      story: 'Die Landefähre sinkt mit 30 m/s auf die Mondbasis zu. Die Landebeine halten höchstens 10 m/s aus.',
      goal: 'Lande mit höchstens 10 m/s.',
      info: [
        '<b>Steiggeschwindigkeit</b> ist negativ, wenn die Fähre sinkt (z. B. −30 bedeutet 30 m/s nach unten).',
        'Einfache Regel: Sinkt sie schneller als erlaubt → Triebwerk an, sonst aus. Immer wieder, in einer Dauerschleife.',
        'Profi-Tipp: Hoch oben darf sie schneller sinken als kurz vor dem Boden – das spart Treibstoff und Zeit.'
      ],
      rocket: { stages: [{ dry: 1000, fuel: 2000, thrust: 45000, isp: 300 }], start: { h: 1500, vy: -30 } },
      landSpeed: 10,
      win: { type: 'landing' },
      maxTicks: 2500,
      blocks: FLY.concat(['sw_forever', 'sw_if', 'sw_if_else', 'sw_compare', 'sw_arith', 'sw_s_vy', 'sw_s_alt', 'sw_s_fuel']),
      par: { blocks: 4, ticks: 260 },
      hints: ['wiederhole fortlaufend: falls Steiggeschwindigkeit < −8 → Schub 100, sonst Schub 0.', 'Für drei Sterne: Die erlaubte Sinkgeschwindigkeit hängt von der Höhe ab.', 'falls Steiggeschwindigkeit < 0 − (Höhe ÷ 20 + 2) → Schub 100, sonst 0']
    }),
    L({
      id: 'w7-l6', world: 'w7', nr: 6, extension: true,
      title: 'Umlaufbahn', concept: 'Formel · Gravity Turn',
      story: 'Ein Satellit soll in eine Umlaufbahn. Dafür muss die Rakete nicht nur hoch, sondern vor allem sehr schnell zur Seite fliegen.',
      goal: 'Erreiche eine Umlaufbahn: mindestens 30 km Höhe, Bahngeschwindigkeit ≥ Orbitgeschwindigkeit, kaum noch Steigen (unter 150 m/s).',
      info: [
        'Mit <b>neige auf</b> kippt die Rakete: 0° = senkrecht, 90° = waagerecht.',
        'Echte Raketen neigen sich langsam, je höher sie kommen (<b>Gravity Turn</b>): z. B. Neigung = Höhe ÷ 300, höchstens 90°.',
        'Wenn die <b>Bahngeschwindigkeit</b> die <b>Orbitgeschwindigkeit</b> erreicht: Triebwerk aus. (Übungsplanet mit 600 km Radius.)'
      ],
      rocket: { stages: [{ dry: 2000, fuel: 8000, thrust: 120000, isp: 320 }], R: 600000 },
      win: { type: 'orbit', h: 30000, vy: 150 },
      maxTicks: 3000,
      blocks: FLY.concat(['sw_pitch', 'sw_until', 'sw_forever', 'sw_if', 'sw_compare', 'sw_arith', 'sw_s_alt', 'sw_s_vx', 'sw_s_vorbit', 'sw_s_vy', 'sw_wait']),
      par: { blocks: 4, ticks: 360 },
      hints: ['Volle Kraft und in einer Schleife immer wieder neigen – bis die Orbitgeschwindigkeit erreicht ist.', 'neige auf (90 min (Höhe ÷ 300))', 'setze Schub 100 · wiederhole bis Bahngeschwindigkeit ≥ Orbitgeschwindigkeit: [neige auf 90 min (Höhe ÷ 300)] · setze Schub 0']
    }),
    L({
      id: 'w7-l7', world: 'w7', nr: 7, extension: true,
      title: 'Booster-Landung', concept: 'Ablauf · Regelkreis',
      story: 'Wiederverwendbare Raketen sparen Geld: Der Booster steigt auf, schaltet ab und landet wieder auf der Rampe.',
      goal: 'Steige über 2 km hoch und lande danach mit höchstens 10 m/s.',
      info: [
        'Erst ein fester Ablauf (Aufstieg), dann ein Regelkreis (Landung) – zwei Programmteile hintereinander.',
        'Den Landeregler aus Level 5 kannst du wiederverwenden.'
      ],
      rocket: { stages: [{ dry: 1000, fuel: 1500, thrust: 30000, isp: 300 }] },
      landSpeed: 10, minApex: 2000,
      win: { type: 'landing' },
      maxTicks: 3000,
      blocks: FLY.concat(['sw_until', 'sw_forever', 'sw_if', 'sw_if_else', 'sw_compare', 'sw_arith', 'sw_s_vy', 'sw_s_alt', 'sw_s_fuel', 'sw_wait']),
      par: { blocks: 7, ticks: 330 },
      hints: ['Schub 100, warten bis Höhe > 2000, Schub 0.', 'Danach der Landeregler in einer Dauerschleife.', 'falls Steiggeschwindigkeit < 0 − (Höhe ÷ 20 + 2): Schub 100 – sonst: Schub 0']
    }),
    L({
      id: 'w7-l8', world: 'w7', nr: 8, extension: true,
      title: 'Mission Orbit', concept: 'System · frei',
      story: 'Die große Mission: zwei Stufen, Crew an Bord (höchstens 4 g) – und am Ende eine Umlaufbahn.',
      goal: 'Bringe die Crew in eine Umlaufbahn (30 km, Orbitgeschwindigkeit, Steigen unter 150 m/s), ohne 4 g zu überschreiten.',
      info: [
        'Kombiniere: Gravity Turn, g-Regler und Stufentrennung.',
        'Es gibt viele Lösungen. Je weniger Blöcke und je schneller, desto mehr Sterne.'
      ],
      rocket: { stages: [{ dry: 1500, fuel: 6000, thrust: 110000, isp: 300 }, { dry: 500, fuel: 2000, thrust: 30000, isp: 330 }], R: 600000 },
      gLimit: 4,
      win: { type: 'orbit', h: 30000, vy: 150 },
      maxTicks: 4000,
      vars: ['schub'],
      blocks: FLY.concat(['sw_pitch', 'sw_stage', 'sw_until', 'sw_forever', 'sw_if', 'sw_if_else', 'sw_and', 'sw_compare', 'sw_arith',
        'sw_set_var', 'sw_change_var', 'sw_var', 'sw_s_alt', 'sw_s_vx', 'sw_s_vorbit', 'sw_s_vy', 'sw_s_fuel', 'sw_s_gforce', 'sw_wait']),
      par: { blocks: 11, ticks: 600 },
      hints: ['Baue erst den Gravity Turn aus Level 6.', 'In dieselbe Schleife: Stufe trennen, wenn Treibstoff = 0 (und neu zünden).', 'Und: falls Beschleunigung > 3.8 → Schub verringern.']
    })
  );
})(typeof window !== 'undefined' ? window : globalThis);
