/* Systemwerk – Welt 2: Mars-Station
 * Neue Konzepte: Bedingung (falls/sonst), Sensoren, wiederhole bis, Variablen, Vergleich, Zweipunktregler.
 * Karte: '#' Felswand, 'o' Felsen, Buchstaben laut legend.
 * Kern (alle Schulformen): Level 1–5 · Erweiterung: Level 6–8
 */
(function (global) {
  'use strict';
  const SW = global.SW = global.SW || {};
  SW.LEVELS = SW.LEVELS || [];

  const ROCK = { type: 'rock' };
  const BASE = { type: 'sink', kind: 'eis', name: 'Basis', base: true };
  const BASE_CHARGE = { type: 'sink', kind: 'eis', name: 'Basis', base: true, charger: true };

  // Testkarten für Level 3: Eis liegt unterschiedlich weit entfernt
  function untilVariant(n) {
    const row = '#B' + '.'.repeat(n) + 'Io#';
    const wall = '#'.repeat(row.length);
    return {
      map: [wall, row, wall],
      agents: [{ id: 'R1', kind: 'rover', x: 1, y: 1, dir: 1, label: 'Rover R1' }]
    };
  }

  SW.LEVELS.push(
    {
      id: 'w2-l1', world: 'w2', nr: 1,
      title: 'Felsengang', concept: 'falls … sonst',
      story: 'Der Rover R1 ist gelandet. Zwischen ihm und dem Landeplatz liegt ein Gang voller Felsen.',
      goal: 'Bringe den Rover zum Landeplatz.',
      info: [
        'Der Rover hat einen <b>Sensor</b>: „vorne frei?“ ist entweder <b>wahr</b> oder <b>falsch</b>.',
        'Mit <b>falls … dann … sonst</b> entscheidet das Programm selbst: Ist vorne frei, fährt der Rover – sonst dreht er sich.',
        'Steckst du die Entscheidung in eine Wiederholung, findet der Rover den Weg ganz allein.'
      ],
      map: [
        '#########',
        '#R.....o#',
        '#ooooo.o#',
        '#Z.....o#',
        '#########'
      ],
      legend: { o: ROCK, Z: { type: 'goal' }, R: { type: 'floor' } },
      agents: [{ id: 'R1', kind: 'rover', x: 1, y: 1, dir: 1, label: 'Rover R1' }],
      blocks: ['sw_forward', 'sw_turn', 'sw_repeat', 'sw_if_else', 'sw_s_front'],
      win: { type: 'reach' },
      maxTicks: 600,
      par: { blocks: 4, ticks: 80 },
      hints: [
        'Du brauchst nur einen Fahr- und einen Dreh-Befehl – aber mehrfach.',
        'Lege „falls vorne frei? dann vorwärts sonst drehe rechts“ in eine Wiederholung.',
        'Zähle: 12 Felder fahren und 2-mal drehen = 14 Durchläufe.'
      ]
    },
    {
      id: 'w2-l2', world: 'w2', nr: 2,
      title: 'Probensortierung', concept: 'Bedingung mit Sensor',
      story: 'Das Förderband bringt Proben aus dem Krater: mal Eis, mal Gestein. Eis gehört ins Labor, Gestein ins Lager.',
      goal: 'Sortiere alle 6 Proben richtig.',
      info: [
        'Der Greifarm erkennt, was er trägt: <b>„Teil ist Eis?“</b> ist wahr oder falsch.',
        'Die Reihenfolge der Proben kennst du nicht – dein Programm muss bei <b>jeder</b> Probe neu entscheiden.',
        'Labor: links vom Greifarm · Lager: rechts vom Greifarm.'
      ],
      map: [
        '#######',
        '#S>>.##',
        '###LAG#',
        '#######'
      ],
      legend: {
        S: { type: 'source', total: 6, every: 3, out: 1, seq: ['eis', 'gestein', 'gestein', 'eis', 'eis', 'gestein'] },
        L: { type: 'sink', kind: 'eis', name: 'Labor' },
        G: { type: 'sink', kind: 'gestein', name: 'Lager' },
        A: { type: 'floor' }
      },
      agents: [{ id: 'A1', kind: 'arm', x: 4, y: 2, dir: 0, label: 'Greifarm A1' }],
      blocks: ['sw_turn', 'sw_grab', 'sw_drop', 'sw_wait_item', 'sw_repeat', 'sw_if_else', 'sw_s_carry'],
      target: 6,
      maxTicks: 1200,
      par: { blocks: 10, ticks: 100 },
      hints: [
        'Jede Runde: warten, nehmen, dann entscheiden.',
        'Nach dem Ablegen muss der Arm wieder nach vorne (Norden) zeigen.',
        'falls Teil ist Eis: drehe links · lege ab · drehe rechts – sonst: drehe rechts · lege ab · drehe links'
      ]
    },
    {
      id: 'w2-l3', world: 'w2', nr: 3,
      title: 'Bis zum Eis', concept: 'wiederhole bis',
      story: 'Die Kundschafter melden Eis am Ende mehrerer Täler – aber jedes Tal ist unterschiedlich lang.',
      goal: 'Hole in jedem Tal eine Eisprobe und bringe sie zur Basis.',
      info: [
        'Dein Programm wird auf <b>drei Testkarten</b> geprüft. Die Entfernung zum Eis ist jedes Mal anders.',
        'Eine feste Anzahl „wiederhole 4 mal“ passt nur zu einer Karte. <b>wiederhole bis …</b> fährt so lange, bis eine Bedingung erfüllt ist.',
        '„nicht“ dreht eine Bedingung um: <b>nicht vorne frei?</b> ist wahr, wenn ein Hindernis vor dem Rover steht.'
      ],
      variants: [untilVariant(3), untilVariant(6), untilVariant(1)],
      map: untilVariant(3).map,
      legend: { o: ROCK, I: { type: 'ice' }, B: BASE },
      agents: untilVariant(3).agents,
      blocks: ['sw_forward', 'sw_turn', 'sw_mine', 'sw_drop', 'sw_repeat', 'sw_until', 'sw_not', 'sw_s_front'],
      target: 1,
      maxTicks: 600,
      par: { blocks: 8, ticks: 220 },
      hints: [
        'Fahre, bis vorne nicht mehr frei ist – dann stehst du auf dem Eis.',
        'Nach dem Abbauen zweimal drehen und wieder fahren, bis vorne nicht frei ist.',
        'wiederhole bis nicht vorne frei: vorwärts · baue Eis ab · 2× drehe · wiederhole bis nicht vorne frei: vorwärts · lege ab'
      ]
    },
    {
      id: 'w2-l4', world: 'w2', nr: 4,
      title: 'Immer weiter', concept: 'Variable',
      story: 'Jedes Eisfeld liefert nur eine Probe. Für jede neue Probe muss der Rover ein Feld weiter fahren.',
      goal: 'Bringe 5 Eisproben zur Basis.',
      info: [
        'Eine <b>Variable</b> ist ein Speicher mit Namen. Hier merkt sich der Rover in <b>weg</b>, wie weit er fahren muss.',
        '<b>setze weg auf 1</b> legt den Startwert fest. <b>ändere weg um 1</b> erhöht ihn nach jeder Fahrt.',
        '„wiederhole <b>weg</b> mal“ fährt genau so weit, wie die Variable gerade sagt.'
      ],
      map: [
        '#########',
        '#BIIIIIo#',
        '#########'
      ],
      legend: { o: ROCK, I: { type: 'ice', amount: 1 }, B: BASE },
      agents: [{ id: 'R1', kind: 'rover', x: 1, y: 1, dir: 1, label: 'Rover R1' }],
      vars: ['weg'],
      blocks: ['sw_forward', 'sw_turn', 'sw_mine', 'sw_drop', 'sw_repeat_n', 'sw_set_var', 'sw_change_var', 'sw_var', 'sw_num'],
      target: 5,
      maxTicks: 1500,
      par: { blocks: 13, ticks: 300 },
      hints: [
        'Fahrt 1: 1 Feld · Fahrt 2: 2 Felder · … – was ändert sich jedes Mal?',
        'Setze weg vor der großen Wiederholung auf 1 und erhöhe es am Ende jeder Runde.',
        'setze weg auf 1 · wiederhole 5 mal: [wiederhole weg mal: vorwärts · baue ab · 2× drehe · wiederhole weg mal: vorwärts · lege ab · 2× drehe · ändere weg um 1]'
      ]
    },
    {
      id: 'w2-l5', world: 'w2', nr: 5,
      title: 'Akku im Blick', concept: 'Sensorwert · Vergleich',
      story: 'Jede Fahrt kostet Strom. Die Basis hat eine Ladestation – aber Laden dauert.',
      goal: 'Bringe 6 Eisproben zur Basis, ohne dass der Akku leer läuft.',
      info: [
        'Der Sensor <b>Energie</b> liefert eine Zahl von 0 bis 100. Ein <b>Vergleich</b> wie „Energie &lt; 30“ ist wahr oder falsch.',
        'Ein Feld fahren kostet 4 %, Eis abbauen 5 %. Eine Fahrt zum Eis und zurück kostet also 29 %.',
        'Immer zu laden funktioniert – ist aber langsam. Lade nur, <b>wenn es nötig ist</b>.'
      ],
      map: [
        '#######',
        '#oo.oo#',
        '#B..Io#',
        '#oo.oo#',
        '#######'
      ],
      legend: { o: ROCK, I: { type: 'ice' }, B: BASE_CHARGE },
      agents: [{ id: 'R1', kind: 'rover', x: 1, y: 2, dir: 1, label: 'Rover R1' }],
      rover: { move: 4, mine: 5, start: 100 },
      blocks: ['sw_forward', 'sw_turn', 'sw_mine', 'sw_drop', 'sw_charge', 'sw_repeat', 'sw_if', 'sw_compare', 'sw_num', 'sw_s_energy'],
      target: 6,
      maxTicks: 2000,
      par: { blocks: 13, ticks: 380 },
      hints: [
        'Prüfe vor jeder Fahrt den Akku.',
        'Eine Fahrt kostet 29 %. Unter welchem Wert reicht der Akku nicht mehr?',
        'wiederhole 6 mal: [falls Energie < 30: lade Akku] · 3× vorwärts · baue ab · 2× drehe · 3× vorwärts · lege ab · 2× drehe'
      ]
    },
    {
      id: 'w2-l6', world: 'w2', nr: 6, extension: true,
      title: 'Staubsturm', concept: 'Zustand · Dauerschleife',
      story: 'Marsstürme kommen plötzlich. Ausgefahrene Solarpanels werden vom Sand zerstört – eingefahrene liefern keinen Strom.',
      goal: 'Halte die Station 600 Takte lang mit Energie am Laufen.',
      info: [
        'Jetzt programmierst du die <b>Station</b> selbst. Ihr Sensor <b>Sturm?</b> meldet, ob gerade ein Sturm tobt.',
        'Die Station prüft in einer <b>Dauerschleife</b> immer wieder: Sturm → Panels einfahren, sonst → ausfahren.',
        'So reagiert ein System dauerhaft auf seine Umgebung – genau wie eine echte Steuerung.'
      ],
      map: [
        '#########',
        '#.......#',
        '#.PPHPP.#',
        '#.......#',
        '#########'
      ],
      legend: { P: { type: 'panel' }, H: { type: 'station' } },
      agents: [{ id: 'ST', kind: 'station', x: 4, y: 2, label: 'Station' }],
      station: { energy: 30, load: 0.12, solar: 0.3, storms: [[120, 220], [380, 470]], stormDamage: 8 },
      blocks: ['sw_forever', 'sw_if_else', 'sw_s_storm', 'sw_panels', 'sw_wait'],
      win: { type: 'survive', ticks: 600 },
      par: { blocks: 4 },
      hints: [
        'Nur ausfahren oder nur einfahren reicht nicht – die Station muss reagieren.',
        'wiederhole fortlaufend: falls Sturm? … sonst …',
        'wiederhole fortlaufend: [falls Sturm?: Panels einfahren – sonst: Panels ausfahren]'
      ]
    },
    {
      id: 'w2-l7', world: 'w2', nr: 7, extension: true,
      title: 'Lebenserhaltung', concept: 'Zweipunktregler',
      story: 'Die Crew verbraucht Sauerstoff. Die Elektrolyse erzeugt neuen – aber zu viel Sauerstoff ist brandgefährlich.',
      goal: 'Halte den Sauerstoff 700 Takte lang zwischen 30 % und 90 %.',
      info: [
        'Ist die Elektrolyse aus, sinkt der Sauerstoff. Ist sie an, steigt er – und kostet Energie.',
        'Ein <b>Zweipunktregler</b> schaltet bei einem unteren Wert ein und bei einem oberen Wert aus. So funktionieren auch Heizungen und Kühlschränke.',
        'Wähle deine Schaltpunkte mit Abstand zu den Grenzen 30 % und 90 %.'
      ],
      map: [
        '#########',
        '#.......#',
        '#.PPHPP.#',
        '#.......#',
        '#########'
      ],
      legend: { P: { type: 'panel' }, H: { type: 'station' } },
      agents: [{ id: 'ST', kind: 'station', x: 4, y: 2, label: 'Station' }],
      station: { energy: 60, load: 0.05, solar: 0.3, o2: 60, o2use: 0.15, o2gen: 0.45, elecUse: 0.25, o2min: 30, o2max: 90 },
      blocks: ['sw_forever', 'sw_if', 'sw_if_else', 'sw_compare', 'sw_num', 'sw_s_o2', 'sw_elec', 'sw_wait'],
      win: { type: 'survive', ticks: 700 },
      par: { blocks: 5 },
      hints: [
        'Wann muss die Elektrolyse an? Wann wieder aus?',
        'Zwei Bedingungen in der Dauerschleife: eine zum Einschalten, eine zum Ausschalten.',
        'wiederhole fortlaufend: [falls Sauerstoff < 45: Elektrolyse an] [falls Sauerstoff > 75: Elektrolyse aus]'
      ]
    },
    {
      id: 'w2-l8', world: 'w2', nr: 8, extension: true,
      title: 'Freie Mission', concept: 'System · frei',
      story: 'Jetzt hängt alles zusammen: Der Rover lädt an der Station, Eis wird zu Wasser, Wasser wird zu Sauerstoff – und der nächste Sturm kommt bestimmt.',
      goal: 'Bringe 5 Eisproben zur Basis und halte die Station dabei am Leben.',
      info: [
        'Zwei Geräte, zwei Programme: <b>Rover</b> und <b>Station</b> arbeiten gleichzeitig.',
        'Laden kostet die Station Energie. Die Elektrolyse verbraucht Wasser – jede Eisprobe füllt den Wassertank auf.',
        'Es gibt viele Lösungen. Probiere aus, wie du das System am stabilsten bekommst.'
      ],
      map: [
        '##########',
        '#PPH.....#',
        '#B....I..#',
        '#o.o.....#',
        '##########'
      ],
      legend: { o: ROCK, I: { type: 'ice' }, B: BASE_CHARGE, P: { type: 'panel' }, H: { type: 'station' } },
      agents: [
        { id: 'R1', kind: 'rover', x: 1, y: 2, dir: 1, label: 'Rover R1' },
        { id: 'ST', kind: 'station', x: 3, y: 1, label: 'Station' }
      ],
      rover: { move: 4, mine: 5, start: 60 },
      station: {
        energy: 60, load: 0.05, solar: 0.35, o2: 55, o2use: 0.12, o2gen: 0.4, elecUse: 0.2,
        o2min: 25, o2max: 90, water: 30, waterUse: 0.15, waterPerIce: 25, chargeCost: 0.6,
        storms: [[200, 300], [650, 740]], stormDamage: 8
      },
      blocks: ['sw_forward', 'sw_turn', 'sw_mine', 'sw_drop', 'sw_charge', 'sw_repeat', 'sw_repeat_n', 'sw_until', 'sw_forever',
        'sw_if', 'sw_if_else', 'sw_not', 'sw_and', 'sw_compare', 'sw_num', 'sw_set_var', 'sw_change_var', 'sw_var',
        'sw_s_front', 'sw_s_energy', 'sw_s_storm', 'sw_s_o2', 'sw_panels', 'sw_elec', 'sw_wait'],
      vars: ['zähler'],
      target: 5,
      maxTicks: 1800,
      par: { blocks: 22, ticks: 520 },
      hints: [
        'Löse zuerst die Station (Sturm + Sauerstoff), dann den Rover.',
        'Rover: Prüfe vor jeder Fahrt den Akku – das Eis liegt 5 Felder entfernt.',
        'Achte auf die Energie der Station, wenn der Rover während eines Sturms lädt.'
      ]
    }
  );
})(typeof window !== 'undefined' ? window : globalThis);
