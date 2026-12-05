/* Systemwerk – Blöcke, Theme, Toolbox und Übersetzung Workspace → Programm */
(function (global) {
  'use strict';
  const SW = global.SW = global.SW || {};
  const B = global.Blockly;

  const COL = {
    move: '#0e7490',     // Bewegung
    hand: '#b45309',     // Greifen
    rover: '#c2410c',    // Rover-Werkzeuge
    ctrl: '#6d28d9',     // Steuerung
    logic: '#15803d',    // Bedingungen & Sensoren
    vars: '#a16207',     // Variablen & Zahlen
    wait: '#0f766e',     // Warten
    mach: '#be185d',     // Maschine
    station: '#0369a1',  // Station
    text: '#a21caf',     // Text & Nachricht
    out: '#7e22ce',      // Ausgabe
    robot: '#b45309',    // Roboter
    func: '#be185d',     // eigene Blöcke
    event: '#ca8a04',    // Ereignisse
    rocket: '#dc2626',   // Rakete
    net: '#0d9488',      // Netzwerk
    chain: '#c026d3',    // Blockchain
    start: '#1e293b'
  };
  SW.BLOCK_COLORS = COL;

  const stmt = { previousStatement: null, nextStatement: null };
  const defs = [
    {
      type: 'sw_start',
      message0: '▶  START  %1',
      args0: [{ type: 'field_label_serializable', name: 'LABEL', text: '' }],
      nextStatement: null,
      colour: COL.start,
      tooltip: 'Hier beginnt das Programm dieses Geräts.'
    },
    /* Bewegung & Greifen */
    Object.assign({ type: 'sw_forward', message0: '⇧  vorwärts', colour: COL.move, tooltip: 'Ein Feld in Blickrichtung.' }, stmt),
    Object.assign({
      type: 'sw_turn', message0: '⟳  drehe %1',
      args0: [{ type: 'field_dropdown', name: 'DIR', options: [['rechts', 'R'], ['links', 'L']] }],
      colour: COL.move, tooltip: 'Dreht um 90°.'
    }, stmt),
    Object.assign({ type: 'sw_grab', message0: '✊  nimm auf', colour: COL.hand, tooltip: 'Nimmt ein Teil auf. Drohne/Rover: vom eigenen Feld. Greifarm: vom Feld, auf das er zeigt.' }, stmt),
    Object.assign({ type: 'sw_drop', message0: '✋  lege ab', colour: COL.hand, tooltip: 'Legt das getragene Teil ab.' }, stmt),
    /* Rover */
    Object.assign({ type: 'sw_mine', message0: '⛏  baue Eis ab', colour: COL.rover, tooltip: 'Der Rover baut auf einem Eisfeld eine Eisprobe ab.' }, stmt),
    Object.assign({ type: 'sw_charge', message0: '🔋  lade Akku', colour: COL.rover, tooltip: 'Lädt den Akku an einer Ladestation auf 100 %.' }, stmt),
    /* Schwarm (Welt 5) */
    Object.assign({
      type: 'sw_fly', message0: '🛸  fliege %1',
      args0: [{ type: 'field_dropdown', name: 'MODE', options: [['zur Basis', 'home'], ['zufällig', 'random'], ['der Spur nach', 'trail'], ['zum nächsten Feuer', 'fire'], ['zum See', 'lake']] }],
      colour: COL.move, tooltip: 'Die Drohne fliegt ein Feld – den Weg sucht sie selbst.'
    }, stmt),
    Object.assign({ type: 'sw_mark', message0: '✦  lege Spur', colour: COL.rover, tooltip: 'Hinterlässt auf diesem Feld eine Duftspur. Sie verblasst mit der Zeit.' }, stmt),
    Object.assign({
      type: 'sw_route', message0: '📦  liefere über Route %1', args0: [{ type: 'field_dropdown', name: 'ROUTE', options: [['A', 'A'], ['B', 'B']] }],
      colour: COL.rover, tooltip: 'Fliegt mit einem Paket zum Kunden und zurück. Danach kennt die Drohne die Flugzeit.'
    }, stmt),
    Object.assign({ type: 'sw_extinguish', message0: '🧯  lösche', colour: COL.rover, tooltip: 'Löscht das Feuer unter der Drohne (braucht 1 Wasser).' }, stmt),
    Object.assign({ type: 'sw_refill', message0: '💧  tanke Wasser', colour: COL.rover, tooltip: 'Füllt am See den Wassertank.' }, stmt),
    /* Blockchain (Welt 9) */
    { type: 'sw_tx_count', message0: '📒 Anzahl Transaktionen', output: 'Number', colour: COL.chain, tooltip: 'Wie viele Einträge das Kassenbuch hat.' },
    { type: 'sw_tx_get', message0: '💸 Transaktion Nr. %1 · %2', args0: [{ type: 'input_value', name: 'I', check: 'Number' }, { type: 'field_dropdown', name: 'F', options: [['Betrag', 'amount'], ['Absender', 'from'], ['Empfänger', 'to']] }], inputsInline: true, output: null, colour: COL.chain, tooltip: 'Liest einen Wert aus dem Kassenbuch.' },
    { type: 'sw_bl_count', message0: '🧱 Anzahl Blöcke', output: 'Number', colour: COL.chain, tooltip: 'Wie viele Blöcke die Kette hat.' },
    { type: 'sw_bl_get', message0: '🧱 Block Nr. %1 · %2', args0: [{ type: 'input_value', name: 'I', check: 'Number' }, { type: 'field_dropdown', name: 'F', options: [['Daten', 'data'], ['Vorgänger', 'prev'], ['gespeicherter Hash', 'hash'], ['berechneter Hash', 'calc'], ['Nonce', 'nonce']] }], inputsInline: true, output: null, colour: COL.chain, tooltip: 'Liest einen Wert aus einem Block.' },
    { type: 'sw_ch_count', message0: '⛓ Anzahl Ketten', output: 'Number', colour: COL.chain, tooltip: 'Wie viele Versionen der Kette es gibt.' },
    { type: 'sw_ch_get', message0: '⛓ Kette Nr. %1 · %2', args0: [{ type: 'input_value', name: 'I', check: 'Number' }, { type: 'field_dropdown', name: 'F', options: [['Länge', 'len'], ['gültig', 'valid']] }], inputsInline: true, output: null, colour: COL.chain, tooltip: 'Länge oder Gültigkeit einer Kette.' },
    { type: 'sw_hash', message0: '#️⃣ Hash von %1', args0: [{ type: 'input_value', name: 'A' }], inputsInline: true, output: 'Number', colour: COL.chain, tooltip: 'Prüfzahl 0–999 eines Textes. Kleine Änderung → ganz anderer Hash.' },
    { type: 'sw_join', message0: 'verbinde %1 %2', args0: [{ type: 'input_value', name: 'A' }, { type: 'input_value', name: 'B' }], inputsInline: true, output: null, colour: COL.text, tooltip: 'Hängt zwei Werte aneinander: „ABC“ und 7 → „ABC7“.' },
    /* Netzwerk (Welt 8) */
    Object.assign({ type: 'sw_recv', message0: '📥  warte auf Paket', colour: COL.net, tooltip: 'Wartet, bis ein Paket ankommt, und nimmt es an.' }, stmt),
    Object.assign({ type: 'sw_send', message0: '📤  sende an Port %1', args0: [{ type: 'input_value', name: 'PORT', check: 'Number' }], inputsInline: true, colour: COL.net, tooltip: 'Schickt das aktuelle Paket über die Leitung an diesem Port.' }, stmt),
    Object.assign({ type: 'sw_pdrop', message0: '🗑  verwirf Paket', colour: COL.net, tooltip: 'Löscht das aktuelle Paket.' }, stmt),
    { type: 'sw_s_pdest', message0: '📨 Ziel', output: null, colour: COL.logic, tooltip: 'Zieladresse des aktuellen Pakets.' },
    { type: 'sw_s_psrc', message0: '✉ Absender', output: null, colour: COL.logic, tooltip: 'Absender des aktuellen Pakets.' },
    { type: 'sw_s_ptype', message0: '🏷 Typ', output: null, colour: COL.logic, tooltip: 'Art der Daten: WEB, MAIL, SPIEL …' },
    { type: 'sw_s_pttl', message0: '⏳ TTL', output: 'Number', colour: COL.logic, tooltip: 'Restliche Lebenszeit des Pakets (sinkt bei jedem Router um 1).' },
    { type: 'sw_s_pnet', message0: '🌐 Ziel-Netz', output: 'Number', colour: COL.logic, tooltip: 'Erste Zahl der Zieladresse (2.7 → 2).' },
    { type: 'sw_s_pqueue', message0: '📊 Warteschlange an Port %1', args0: [{ type: 'field_dropdown', name: 'PORT', options: [['1', '1'], ['2', '2'], ['3', '3'], ['4', '4']] }], output: 'Number', colour: COL.logic, tooltip: 'Wie viele Pakete an diesem Port noch auf die Leitung warten.' },
    { type: 'sw_s_portup', message0: '🔌 Port %1 aktiv?', args0: [{ type: 'field_dropdown', name: 'PORT', options: [['1', '1'], ['2', '2'], ['3', '3'], ['4', '4']] }], output: 'Boolean', colour: COL.logic, tooltip: 'Wahr, wenn die Leitung an diesem Port funktioniert.' },
    /* Rakete (Welt 7) */
    Object.assign({ type: 'sw_throttle', message0: '🔥  setze Schub auf %1 %', args0: [{ type: 'input_value', name: 'VALUE', check: 'Number' }], inputsInline: true, colour: COL.rocket, tooltip: 'Triebwerksleistung 0 bis 100 %.' }, stmt),
    Object.assign({ type: 'sw_pitch', message0: '↗  neige auf %1 °', args0: [{ type: 'input_value', name: 'VALUE', check: 'Number' }], inputsInline: true, colour: COL.rocket, tooltip: '0° = senkrecht nach oben, 90° = waagerecht.' }, stmt),
    Object.assign({ type: 'sw_stage', message0: '✂  trenne Stufe', colour: COL.rocket, tooltip: 'Wirft die aktuelle Stufe ab. Danach ist das Triebwerk aus.' }, stmt),
    Object.assign({ type: 'sw_show', message0: '🔢  zeige %1', args0: [{ type: 'input_value', name: 'VALUE' }], inputsInline: true, colour: COL.out, tooltip: 'Zeigt einen Wert auf der großen Anzeige.' }, stmt),
    { type: 'sw_s_alt', message0: '📏 Höhe', output: 'Number', colour: COL.logic, tooltip: 'Höhe über dem Boden in Metern.' },
    { type: 'sw_s_vy', message0: '⬆ Steiggeschwindigkeit', output: 'Number', colour: COL.logic, tooltip: 'm/s nach oben (negativ = sinkt).' },
    { type: 'sw_s_vx', message0: '➡ Bahngeschwindigkeit', output: 'Number', colour: COL.logic, tooltip: 'Geschwindigkeit zur Seite in m/s.' },
    { type: 'sw_s_vorbit', message0: '🛰 Orbitgeschwindigkeit', output: 'Number', colour: COL.logic, tooltip: 'So schnell muss die Rakete in dieser Höhe seitlich fliegen, um im Orbit zu bleiben.' },
    { type: 'sw_s_fuel', message0: '⛽ Treibstoff', output: 'Number', colour: COL.logic, tooltip: 'Füllstand der aktuellen Stufe in %.' },
    { type: 'sw_s_gforce', message0: '🧑‍🚀 Beschleunigung', output: 'Number', colour: COL.logic, tooltip: 'Beschleunigung durch das Triebwerk in g.' },
    /* Roboter (Welt 6) */
    Object.assign({
      type: 'sw_joint', message0: '🦾  setze %1 auf %2 °',
      args0: [{ type: 'field_dropdown', name: 'JOINT', options: [['Schulter', 'schulter'], ['Ellbogen', 'ellbogen']] }, { type: 'input_value', name: 'ANGLE', check: 'Number' }],
      inputsInline: true, colour: COL.robot, tooltip: 'Bewegt ein Gelenk auf einen Winkel. Schulter: 0° unten, 90° vorne, 180° oben. Ellbogen: 0° gestreckt.'
    }, stmt),
    Object.assign({
      type: 'sw_leg', message0: '🦿  Bein %1 vor · Fuß heben %2',
      args0: [{ type: 'field_dropdown', name: 'SIDE', options: [['links', 'L'], ['rechts', 'R']] }, { type: 'input_value', name: 'H', check: 'Number' }],
      inputsInline: true, colour: COL.robot, tooltip: 'Setzt ein Bein ein Feld nach vorne. Fuß heben 0–3: so hoch kann der Fuß über Stufen und Hindernisse.'
    }, stmt),
    Object.assign({
      type: 'sw_lean', message0: '↔  neige Oberkörper um %1 °', args0: [{ type: 'input_value', name: 'W', check: 'Number' }],
      inputsInline: true, colour: COL.robot, tooltip: 'Gegensteuern: verringert die Neigung um diesen Wert.'
    }, stmt),
    {
      type: 'sw_def', message0: '🧩  definiere %1', args0: [{ type: 'field_input', name: 'NAME', text: 'Schritt' }],
      message1: '%1', args1: [{ type: 'input_statement', name: 'DO' }],
      colour: COL.func, tooltip: 'Ein eigener Block: Gib ihm einen Namen und lege Befehle hinein. Aufrufen mit „führe … aus“.'
    },
    { type: 'sw_param', message0: 'Wert', output: null, colour: COL.func, tooltip: 'Der Wert, der beim Aufruf übergeben wurde.' },
    {
      type: 'sw_event', message0: '⚡  wenn %1', args0: [{ type: 'field_dropdown', name: 'COND', options: [['Hindernis vorne', 'obstacle_ahead'], ['Stufe vorne', 'step_ahead']] }],
      message1: '%1', args1: [{ type: 'input_statement', name: 'DO' }],
      colour: COL.event, tooltip: 'Wird automatisch ausgeführt, sobald die Bedingung eintritt – zwischen den Befehlen des Hauptprogramms.'
    },
    { type: 'sw_s_obst', message0: '🚧 Hindernis vorne?', output: 'Boolean', colour: COL.logic, tooltip: 'Wahr, wenn vor dem vorderen Fuß ein Hindernis steht.' },
    { type: 'sw_s_step', message0: 'Stufe vorne?', output: 'Boolean', colour: COL.logic, tooltip: 'Wahr, wenn es vorne eine Stufe hinaufgeht.' },
    { type: 'sw_s_rise', message0: '📏 Höhe vorne', output: 'Number', colour: COL.logic, tooltip: 'So hoch muss der Fuß für den nächsten Schritt gehoben werden.' },
    { type: 'sw_s_rgoal', message0: 'am Ziel?', output: 'Boolean', colour: COL.logic, tooltip: 'Wahr, wenn beide Füße an der Zielflagge sind.' },
    { type: 'sw_s_tilt', message0: '📐 Neigung', output: 'Number', colour: COL.logic, tooltip: 'Wie schief der Roboter steht (Grad).' },
    { type: 'sw_s_box', message0: '📦 Kiste hier?', output: 'Boolean', colour: COL.logic, tooltip: 'Wahr, wenn vor dem Roboter eine Kiste steht.' },
    /* Station */
    Object.assign({
      type: 'sw_panels', message0: '☀  Solarpanels %1',
      args0: [{ type: 'field_dropdown', name: 'STATE', options: [['ausfahren', 'out'], ['einfahren', 'in']] }],
      colour: COL.station, tooltip: 'Fährt die Solarpanels aus (Strom) oder ein (Schutz).'
    }, stmt),
    Object.assign({
      type: 'sw_elec', message0: '💧  Elektrolyse %1',
      args0: [{ type: 'field_dropdown', name: 'ON', options: [['an', 'on'], ['aus', 'off']] }],
      colour: COL.station, tooltip: 'Erzeugt Sauerstoff aus Wasser – kostet Energie.'
    }, stmt),
    /* Warten */
    Object.assign({ type: 'sw_wait_item', message0: '⏳  warte bis Teil bereit', colour: COL.wait, tooltip: 'Wartet, bis an der Greifposition ein Teil zum Nehmen bereitliegt.' }, stmt),
    Object.assign({
      type: 'sw_wait', message0: '⏱  warte %1 Takte',
      args0: [{ type: 'field_number', name: 'N', value: 5, min: 1, max: 500, precision: 1 }],
      colour: COL.wait, tooltip: 'Wartet eine feste Zeit.'
    }, stmt),
    /* Steuerung */
    Object.assign({
      type: 'sw_repeat', message0: '↻  wiederhole %1 mal', args0: [{ type: 'field_number', name: 'N', value: 3, min: 0, max: 999, precision: 1 }],
      message1: '%1', args1: [{ type: 'input_statement', name: 'DO' }],
      colour: COL.ctrl, tooltip: 'Führt die Befehle darin mehrmals aus.'
    }, stmt),
    Object.assign({
      type: 'sw_repeat_n', message0: '↻  wiederhole %1 mal', args0: [{ type: 'input_value', name: 'TIMES', check: 'Number' }],
      message1: '%1', args1: [{ type: 'input_statement', name: 'DO' }],
      inputsInline: true, colour: COL.ctrl, tooltip: 'Führt die Befehle darin so oft aus, wie der Wert angibt – auch eine Variable.'
    }, stmt),
    {
      type: 'sw_forever', message0: '∞  wiederhole fortlaufend',
      message1: '%1', args1: [{ type: 'input_statement', name: 'DO' }],
      previousStatement: null, colour: COL.ctrl, tooltip: 'Führt die Befehle darin immer wieder aus.'
    },
    Object.assign({
      type: 'sw_until', message0: '↻  wiederhole bis %1', args0: [{ type: 'input_value', name: 'COND', check: 'Boolean' }],
      message1: '%1', args1: [{ type: 'input_statement', name: 'DO' }],
      colour: COL.ctrl, tooltip: 'Wiederholt, bis die Bedingung wahr ist. Ist sie gleich zu Beginn wahr, passiert nichts.'
    }, stmt),
    Object.assign({
      type: 'sw_if', message0: '◇  falls %1 dann', args0: [{ type: 'input_value', name: 'COND', check: 'Boolean' }],
      message1: '%1', args1: [{ type: 'input_statement', name: 'DO' }],
      colour: COL.ctrl, tooltip: 'Führt die Befehle nur aus, wenn die Bedingung wahr ist.'
    }, stmt),
    Object.assign({
      type: 'sw_if_else', message0: '◇  falls %1 dann', args0: [{ type: 'input_value', name: 'COND', check: 'Boolean' }],
      message1: '%1', args1: [{ type: 'input_statement', name: 'DO' }],
      message2: 'sonst', message3: '%1', args3: [{ type: 'input_statement', name: 'ELSE' }],
      colour: COL.ctrl, tooltip: 'Ist die Bedingung wahr, laufen die oberen Befehle – sonst die unteren.'
    }, stmt),
    /* Bedingungen & Sensoren */
    { type: 'sw_s_front', message0: 'vorne frei?', output: 'Boolean', colour: COL.logic, tooltip: 'Wahr, wenn das Feld in Blickrichtung frei ist.' },
    { type: 'sw_s_ready', message0: 'Teil bereit?', output: 'Boolean', colour: COL.logic, tooltip: 'Wahr, wenn an der Greifposition ein Teil liegt.' },
    {
      type: 'sw_s_carry', message0: 'Teil ist %1 ?', args0: [{ type: 'field_dropdown', name: 'KIND', options: [['Eis', 'eis'], ['Gestein', 'gestein']] }],
      output: 'Boolean', colour: COL.logic, tooltip: 'Prüft, was das Gerät gerade trägt.'
    },
    {
      type: 'sw_s_road', message0: 'Straße %1 ?', args0: [{ type: 'field_dropdown', name: 'SIDE', options: [['vorne', 'F'], ['links', 'L'], ['rechts', 'R']] }],
      output: 'Boolean', colour: COL.logic, tooltip: 'Wahr, wenn auf dem Feld in dieser Richtung Straße ist.'
    },
    { type: 'sw_s_goal', message0: 'am Ziel?', output: 'Boolean', colour: COL.logic, tooltip: 'Wahr, wenn das Auto auf dem Zielfeld steht.' },
    { type: 'sw_s_light', message0: '🚦 Ampel vorne rot?', output: 'Boolean', colour: COL.logic, tooltip: 'Wahr, wenn auf dem nächsten Feld eine rote Ampel ist.' },
    { type: 'sw_s_ped', message0: '🚶 Fußgänger vorne?', output: 'Boolean', colour: COL.logic, tooltip: 'Wahr, wenn auf dem nächsten Feld oder dem Zebrastreifen davor ein Fußgänger ist.' },
    { type: 'sw_s_dist', message0: '📏 Abstand', output: 'Number', colour: COL.logic, tooltip: 'Freie Felder bis zum nächsten Auto (höchstens 9).' },
    { type: 'sw_s_right', message0: '🚗 Auto von rechts?', output: 'Boolean', colour: COL.logic, tooltip: 'Wahr, wenn an der Kreuzung vor dir ein Auto von rechts kommt.' },
    { type: 'sw_s_spot', message0: '🅿 Parklücke rechts?', output: 'Boolean', colour: COL.logic, tooltip: 'Wahr, wenn der Parkplatz rechts neben dem Auto frei ist.' },
    {
      type: 'sw_s_place', message0: 'bin bei %1 ?',
      args0: [{ type: 'field_dropdown', name: 'PLACE', options: [['Depot', 'Depot'], ['Kunde 1', 'Kunde 1'], ['Kunde 2', 'Kunde 2'], ['Haltestelle A', 'Haltestelle A'], ['Haltestelle B', 'Haltestelle B']] }],
      output: 'Boolean', colour: COL.logic, tooltip: 'Wahr, wenn das Auto auf diesem Ort steht.'
    },
    { type: 'sw_s_loaded', message0: 'geladen?', output: 'Boolean', colour: COL.logic, tooltip: 'Wahr, wenn das Fahrzeug gerade etwas (Paket, Fahrgast) dabeihat.' },
    { type: 'sw_s_drone', message0: '🛸 Drohne vorne?', output: 'Boolean', colour: COL.logic, tooltip: 'Wahr, wenn auf dem Feld vor dir eine andere Drohne ist.' },
    { type: 'sw_s_path', message0: 'Weg vorne frei?', output: 'Boolean', colour: COL.logic, tooltip: 'Wahr, wenn vorne keine Wand ist (andere Drohnen zählen nicht).' },
    {
      type: 'sw_s_here', message0: 'bin bei %1 ?',
      args0: [{ type: 'field_dropdown', name: 'PLACE', options: [['Lager', 'Lager'], ['Abgabe', 'Abgabe'], ['Basis', 'Basis'], ['Eisfeld', 'Eisfeld'], ['Ladestation', 'Ladestation'], ['See', 'See'], ['Feuer', 'Feuer']] }],
      output: 'Boolean', colour: COL.logic, tooltip: 'Wahr, wenn die Drohne gerade über diesem Ort ist.'
    },
    { type: 'sw_s_trail', message0: '✦ Spur in der Nähe?', output: 'Boolean', colour: COL.logic, tooltip: 'Wahr, wenn hier oder daneben eine Duftspur liegt.' },
    { type: 'sw_s_lasttime', message0: '⏱ letzte Flugzeit', output: 'Number', colour: COL.logic, tooltip: 'Wie viele Takte der letzte Lieferflug gedauert hat.' },
    { type: 'sw_s_water', message0: '💧 Wasser', output: 'Number', colour: COL.logic, tooltip: 'Wie viel Löschwasser die Drohne noch hat.' },
    { type: 'sw_s_fires', message0: '🔥 Brände', output: 'Number', colour: COL.logic, tooltip: 'Anzahl der Brandherde.' },
    {
      type: 'sw_random', message0: '🎲 Zufallszahl von %1 bis %2', args0: [{ type: 'input_value', name: 'A', check: 'Number' }, { type: 'input_value', name: 'B', check: 'Number' }],
      inputsInline: true, output: 'Number', colour: COL.vars, tooltip: 'Eine zufällige ganze Zahl (reproduzierbar: gleiche Startbedingungen → gleiche Zufallsfolge).'
    },
    { type: 'sw_s_storm', message0: 'Sturm?', output: 'Boolean', colour: COL.logic, tooltip: 'Wahr, solange ein Staubsturm tobt.' },
    { type: 'sw_s_energy', message0: '⚡ Energie', output: 'Number', colour: COL.logic, tooltip: 'Akku- bzw. Stationsenergie in Prozent (0–100).' },
    { type: 'sw_s_o2', message0: 'O₂ Sauerstoff', output: 'Number', colour: COL.logic, tooltip: 'Sauerstoffgehalt der Station in Prozent.' },
    {
      type: 'sw_compare', message0: '%1 %2 %3',
      args0: [
        { type: 'input_value', name: 'A' },
        { type: 'field_dropdown', name: 'OP', options: [['<', 'LT'], ['>', 'GT'], ['=', 'EQ'], ['≤', 'LE'], ['≥', 'GE'], ['≠', 'NEQ']] },
        { type: 'input_value', name: 'B' }
      ],
      inputsInline: true, output: 'Boolean', colour: COL.logic, tooltip: 'Vergleicht zwei Werte (Zahlen oder Buchstaben).'
    },
    { type: 'sw_not', message0: 'nicht %1', args0: [{ type: 'input_value', name: 'A', check: 'Boolean' }], inputsInline: true, output: 'Boolean', colour: COL.logic, tooltip: 'Kehrt die Bedingung um.' },
    {
      type: 'sw_and', message0: '%1 %2 %3',
      args0: [
        { type: 'input_value', name: 'A', check: 'Boolean' },
        { type: 'field_dropdown', name: 'OP', options: [['und', 'and'], ['oder', 'or']] },
        { type: 'input_value', name: 'B', check: 'Boolean' }
      ],
      inputsInline: true, output: 'Boolean', colour: COL.logic, tooltip: 'und: beide wahr · oder: mindestens eine wahr.'
    },
    /* Text & Nachricht (Welt 4) */
    Object.assign({
      type: 'sw_foreach', message0: '🔁  für jeden Buchstaben der Nachricht',
      message1: '%1', args1: [{ type: 'input_statement', name: 'DO' }],
      colour: COL.ctrl, tooltip: 'Geht die Nachricht Zeichen für Zeichen durch. Innen ist „Buchstabe“ das aktuelle Zeichen.'
    }, stmt),
    Object.assign({
      type: 'sw_for', message0: '🔢  zähle %1 von %2 bis %3',
      args0: [{ type: 'field_variable', name: 'VAR', variable: 'k' }, { type: 'input_value', name: 'FROM', check: 'Number' }, { type: 'input_value', name: 'TO', check: 'Number' }],
      message1: '%1', args1: [{ type: 'input_statement', name: 'DO' }],
      inputsInline: true, colour: COL.ctrl, tooltip: 'Die Variable nimmt nacheinander jeden Wert von … bis … an.'
    }, stmt),
    Object.assign({ type: 'sw_write', message0: '✎  schreibe %1', args0: [{ type: 'input_value', name: 'VALUE' }], inputsInline: true, colour: COL.out, tooltip: 'Hängt den Wert hinten an die Ausgabe an.' }, stmt),
    Object.assign({ type: 'sw_clear', message0: '⌫  leere Ausgabe', colour: COL.out, tooltip: 'Löscht die ganze Ausgabe.' }, stmt),
    { type: 'sw_stop', message0: '■  stoppe Programm', previousStatement: null, colour: COL.out, tooltip: 'Beendet das Programm sofort.' },
    { type: 'sw_letter', message0: 'Buchstabe', output: null, colour: COL.text, tooltip: 'Das aktuelle Zeichen in „für jeden Buchstaben“.' },
    { type: 'sw_text', message0: '„%1“', args0: [{ type: 'field_input', name: 'TEXT', text: 'E' }], output: null, colour: COL.text, tooltip: 'Ein Text (Großbuchstaben).' },
    {
      type: 'sw_shift', message0: 'verschiebe %1 um %2', args0: [{ type: 'input_value', name: 'A' }, { type: 'input_value', name: 'B', check: 'Number' }],
      inputsInline: true, output: null, colour: COL.text, tooltip: 'Verschiebt einen Buchstaben im Alphabet. Nach Z geht es bei A weiter.'
    },
    { type: 'sw_pos', message0: 'Position von %1', args0: [{ type: 'input_value', name: 'A' }], inputsInline: true, output: 'Number', colour: COL.text, tooltip: 'Stelle im Alphabet: A = 0, B = 1 … Z = 25.' },
    { type: 'sw_isletter', message0: '%1 ist Buchstabe?', args0: [{ type: 'input_value', name: 'A' }], inputsInline: true, output: 'Boolean', colour: COL.text, tooltip: 'Wahr bei A bis Z, falsch bei Leerzeichen und Satzzeichen.' },
    {
      type: 'sw_charat', message0: 'Zeichen %1 von %2', args0: [{ type: 'input_value', name: 'N', check: 'Number' }, { type: 'input_value', name: 'T' }],
      inputsInline: true, output: null, colour: COL.text, tooltip: 'Das Zeichen an einer Stelle (1 = erstes Zeichen).'
    },
    { type: 'sw_len', message0: 'Länge von %1', args0: [{ type: 'input_value', name: 'A' }], inputsInline: true, output: 'Number', colour: COL.text, tooltip: 'Anzahl der Zeichen.' },
    { type: 'sw_outcontains', message0: 'Ausgabe enthält %1 ?', args0: [{ type: 'input_value', name: 'A' }], inputsInline: true, output: 'Boolean', colour: COL.text, tooltip: 'Wahr, wenn der Text irgendwo in der Ausgabe steht.' },
    {
      type: 'sw_arith', message0: '%1 %2 %3',
      args0: [
        { type: 'input_value', name: 'A', check: 'Number' },
        { type: 'field_dropdown', name: 'OP', options: [['+', 'PLUS'], ['−', 'MINUS'], ['×', 'MUL'], ['÷', 'DIV'], ['mod', 'MOD'], ['min', 'MIN'], ['max', 'MAX']] },
        { type: 'input_value', name: 'B', check: 'Number' }
      ],
      inputsInline: true, output: 'Number', colour: COL.vars, tooltip: 'Rechnen. mod = Rest beim Teilen (7 mod 3 = 1).'
    },
    /* Variablen & Zahlen */
    { type: 'sw_num', message0: '%1', args0: [{ type: 'field_number', name: 'N', value: 0 }], output: 'Number', colour: COL.vars, tooltip: 'Eine Zahl.' },
    { type: 'sw_var', message0: '%1', args0: [{ type: 'field_variable', name: 'VAR', variable: 'weg' }], output: null, colour: COL.vars, tooltip: 'Der aktuelle Wert der Variable.' },
    Object.assign({
      type: 'sw_set_var', message0: '📦  setze %1 auf %2',
      args0: [{ type: 'field_variable', name: 'VAR', variable: 'weg' }, { type: 'input_value', name: 'VALUE' }],
      inputsInline: true, colour: COL.vars, tooltip: 'Speichert einen Wert in der Variable.'
    }, stmt),
    Object.assign({
      type: 'sw_change_var', message0: '📦  ändere %1 um %2',
      args0: [{ type: 'field_variable', name: 'VAR', variable: 'weg' }, { type: 'input_value', name: 'VALUE', check: 'Number' }],
      inputsInline: true, colour: COL.vars, tooltip: 'Erhöht die Variable um den Wert (negativ: verringert).'
    }, stmt),
    /* Maschine (Welt 1) */
    Object.assign({ type: 'sw_m_wait', message0: '⏳  warte auf Teil', colour: COL.wait, tooltip: 'Die Maschine wartet, bis ein Teil in ihr liegt.' }, stmt),
    Object.assign({
      type: 'sw_process', message0: '⚙  bearbeite: %1',
      args0: [{ type: 'field_dropdown', name: 'OP', options: [['schneiden', 'schneiden'], ['pressen', 'pressen'], ['lackieren', 'lackieren']] }],
      colour: COL.mach, tooltip: 'Bearbeitet das Teil in der Maschine.'
    }, stmt),
    Object.assign({ type: 'sw_eject', message0: '➜  gib Teil aus', colour: COL.mach, tooltip: 'Schiebt das Teil zum Ausgang der Maschine.' }, stmt)
  ];

  // Geräte-gebundene Blöcke; alle übrigen (Steuerung, Logik, Variablen, Warten) passen zu jedem Gerät
  const DEVICE = {
    sw_forward: ['drone', 'rover', 'car'],
    sw_turn: ['drone', 'arm', 'rover', 'car'],
    sw_grab: ['drone', 'arm', 'rover', 'car', 'robot'],
    sw_drop: ['drone', 'arm', 'rover', 'car', 'robot'],
    sw_s_road: ['car'], sw_s_goal: ['car', 'rover'], sw_s_light: ['car'], sw_s_ped: ['car'], sw_s_dist: ['car'],
    sw_s_right: ['car'], sw_s_spot: ['car'], sw_s_place: ['car'], sw_s_loaded: ['car', 'rover', 'drone', 'robot'],
    sw_wait_item: ['drone', 'arm'],
    sw_mine: ['rover'], sw_charge: ['rover', 'drone'],
    sw_fly: ['drone'], sw_mark: ['drone'], sw_route: ['drone'], sw_extinguish: ['drone'], sw_refill: ['drone'],
    sw_tx_count: ['ledger'], sw_tx_get: ['ledger'], sw_bl_count: ['ledger'], sw_bl_get: ['ledger'], sw_ch_count: ['ledger'], sw_ch_get: ['ledger'], sw_hash: ['ledger'], sw_join: ['ledger', 'cipher'],
    sw_recv: ['router'], sw_send: ['router'], sw_pdrop: ['router'], sw_s_pdest: ['router'], sw_s_psrc: ['router'], sw_s_ptype: ['router'],
    sw_s_pttl: ['router'], sw_s_pnet: ['router'], sw_s_pqueue: ['router'], sw_s_portup: ['router'],
    sw_throttle: ['rocket'], sw_pitch: ['rocket'], sw_stage: ['rocket'], sw_show: ['rocket'],
    sw_s_alt: ['rocket'], sw_s_vy: ['rocket'], sw_s_vx: ['rocket'], sw_s_vorbit: ['rocket'], sw_s_fuel: ['rocket'], sw_s_gforce: ['rocket'],
    sw_joint: ['robot'], sw_leg: ['robot'], sw_lean: ['robot'],
    sw_s_obst: ['robot'], sw_s_step: ['robot'], sw_s_rise: ['robot'], sw_s_rgoal: ['robot'], sw_s_tilt: ['robot'], sw_s_box: ['robot'],
    sw_s_drone: ['drone'], sw_s_path: ['drone'], sw_s_here: ['drone'], sw_s_trail: ['drone'], sw_s_lasttime: ['drone'], sw_s_water: ['drone'],
    sw_panels: ['station'], sw_elec: ['station'],
    sw_m_wait: ['machine'], sw_process: ['machine'], sw_eject: ['machine'],
    sw_s_front: ['drone', 'rover'],
    sw_s_ready: ['drone', 'arm'],
    sw_s_carry: ['drone', 'arm', 'rover'],
    sw_s_storm: ['station', 'rover'],
    sw_foreach: ['cipher'], sw_write: ['cipher', 'ledger'], sw_clear: ['cipher', 'ledger'], sw_outcontains: ['cipher'], sw_letter: ['cipher'],
    sw_s_energy: ['rover', 'station', 'drone'],
    sw_s_o2: ['station']
  };
  // Reihenfolge und Gruppen in der Werkzeugleiste
  const GROUPS = [
    ['Bewegung', ['sw_forward', 'sw_turn']],
    ['Greifen', ['sw_grab', 'sw_drop']],
    ['Netzwerk', ['sw_recv', 'sw_send', 'sw_pdrop']],
    ['Blockchain', ['sw_tx_count', 'sw_tx_get', 'sw_bl_count', 'sw_bl_get', 'sw_ch_count', 'sw_ch_get', 'sw_hash']],
    ['Rakete', ['sw_throttle', 'sw_pitch', 'sw_stage', 'sw_show']],
    ['Roboter', ['sw_joint', 'sw_leg', 'sw_lean']],
    ['Eigene Blöcke', ['sw_def', 'sw_call', 'sw_param']],
    ['Ereignisse', ['sw_event']],
    ['Schwarm', ['sw_fly', 'sw_mark', 'sw_route', 'sw_extinguish', 'sw_refill']],
    ['Werkzeuge', ['sw_mine', 'sw_charge']],
    ['Station', ['sw_panels', 'sw_elec']],
    ['Maschine', ['sw_m_wait', 'sw_process', 'sw_eject']],
    ['Ausgabe', ['sw_write', 'sw_clear', 'sw_stop']],
    ['Warten', ['sw_wait_item', 'sw_wait']],
    ['Steuerung', ['sw_foreach', 'sw_for', 'sw_repeat', 'sw_repeat_n', 'sw_until', 'sw_forever', 'sw_if', 'sw_if_else']],
    ['Text', ['sw_letter', 'sw_text', 'sw_shift', 'sw_pos', 'sw_isletter', 'sw_charat', 'sw_len', 'sw_join', 'sw_outcontains']],
    ['Sensoren & Bedingungen', ['sw_s_road', 'sw_s_goal', 'sw_s_light', 'sw_s_ped', 'sw_s_dist', 'sw_s_right', 'sw_s_spot', 'sw_s_place', 'sw_s_loaded', 'sw_s_pdest', 'sw_s_psrc', 'sw_s_ptype', 'sw_s_pttl', 'sw_s_pnet', 'sw_s_pqueue', 'sw_s_portup', 'sw_s_alt', 'sw_s_vy', 'sw_s_vx', 'sw_s_vorbit', 'sw_s_fuel', 'sw_s_gforce', 'sw_s_obst', 'sw_s_step', 'sw_s_rise', 'sw_s_rgoal', 'sw_s_tilt', 'sw_s_box', 'sw_s_drone', 'sw_s_path', 'sw_s_here', 'sw_s_trail', 'sw_s_lasttime', 'sw_s_water', 'sw_s_fires', 'sw_s_front', 'sw_s_ready', 'sw_s_carry', 'sw_s_storm', 'sw_s_energy', 'sw_s_o2', 'sw_compare', 'sw_not', 'sw_and']],
    ['Variablen & Zahlen', ['sw_set_var', 'sw_change_var', 'sw_var', 'sw_num', 'sw_arith', 'sw_random']]
  ];

  let ready = false;
  SW.initBlocks = function () {
    if (ready) return;
    ready = true;
    B.defineBlocksWithJsonArray(defs);
    // Auswahl, die jeden Namen akzeptiert (eigene Blöcke können später angelegt werden)
    class FieldFuncDropdown extends B.FieldDropdown {
      doClassValidation_(v) { return v; }
      doValueUpdate_(v) {
        // zwischengespeicherte Auswahl verwerfen, damit der neue Name sofort angezeigt wird
        this.generatedOptions = null; this.generatedOptions_ = null;
        this.value_ = v;
        super.doValueUpdate_(v);
      }
    }
    B.Blocks.sw_call = {
      init() {
        const field = new FieldFuncDropdown(function () {
          const src = this.getSourceBlock && this.getSourceBlock();
          const ws = src && src.workspace;
          const names = ws ? ws.getTopBlocks(false).filter(b => b.type === 'sw_def').map(b => b.getFieldValue('NAME')) : [];
          const cur = this.getValue && this.getValue();
          if (cur && !names.includes(cur)) names.push(cur);
          if (!names.length) names.push('Schritt');
          return names.map(n => [n, n]);
        });
        this.appendDummyInput().appendField('🧩  führe').appendField(field, 'NAME').appendField('aus');
        this.appendValueInput('ARG').appendField('mit');
        this.setInputsInline(true);
        this.setPreviousStatement(true); this.setNextStatement(true);
        this.setColour(COL.func);
        this.setTooltip('Ruft deinen eigenen Block auf. „mit“ übergibt optional einen Wert.');
      }
    };
    // Umbenennen eines eigenen Blocks benennt auch alle Aufrufe um
    B.Blocks.sw_def.init = (function (orig) {
      return function () {
        orig.call(this);
        const block = this;
        this.getField('NAME').setValidator(function (nv) {
          const old = this.getValue();
          const name = String(nv || '').trim() || 'Block';
          if (old && old !== name && block.workspace && !block.isInFlyout) {
            for (const c of block.workspace.getAllBlocks(false)) if (c.type === 'sw_call' && c.getFieldValue('NAME') === old) c.setFieldValue(name, 'NAME');
          }
          return name;
        });
      };
    })(B.Blocks.sw_def.init);
    B.Blocks.sw_start.init = (function (orig) {
      return function () { orig.call(this); this.setDeletable(false); };
    })(B.Blocks.sw_start.init);

    SW.theme = B.Theme.defineTheme('systemwerk', {
      name: 'systemwerk',
      base: B.Themes.Classic,
      componentStyles: {
        workspaceBackgroundColour: '#0a1120',
        toolboxBackgroundColour: '#0d1628',
        toolboxForegroundColour: '#cbd5e1',
        flyoutBackgroundColour: '#111c33',
        flyoutForegroundColour: '#94a3b8',
        flyoutOpacity: 0.97,
        scrollbarColour: '#22d3ee',
        scrollbarOpacity: 0.25,
        insertionMarkerColour: '#22d3ee',
        insertionMarkerOpacity: 0.4,
        cursorColour: '#22d3ee',
        selectedGlowColour: '#22d3ee',
        selectedGlowOpacity: 0.5
      },
      fontStyle: { family: '"Exo 2", "Segoe UI", sans-serif', weight: '600', size: 12 },
      startHats: true
    });
  };

  // Vorbelegungen in der Werkzeugleiste (Schatten-Zahlen, Standard-Variable)
  function toolboxBlock(t, level) {
    const v = (level.vars && level.vars[0]) || 'weg';
    const numShadow = n => ({ shadow: { type: 'sw_num', fields: { N: n } } });
    switch (t) {
      case 'sw_repeat_n': return { kind: 'block', type: t, inputs: { TIMES: numShadow(3) } };
      case 'sw_compare': return { kind: 'block', type: t, inputs: { B: numShadow(level.world === 'w3' || level.world === 'w8' ? 1 : 30) } };
      case 'sw_text': return level.world === 'w8' ? { kind: 'block', type: t, fields: { TEXT: 'B' } } : { kind: 'block', type: t };
      case 'sw_wait': return { kind: 'block', type: t, fields: { N: level.world === 'w3' ? 1 : 5 } };
      case 'sw_set_var': return { kind: 'block', type: t, fields: { VAR: { name: v } }, inputs: { VALUE: numShadow(1) } };
      case 'sw_change_var': return { kind: 'block', type: t, fields: { VAR: { name: v } }, inputs: { VALUE: numShadow(1) } };
      case 'sw_var': return { kind: 'block', type: t, fields: { VAR: { name: v } } };
      case 'sw_num': return { kind: 'block', type: t, fields: { N: 1 } };
      case 'sw_shift': return { kind: 'block', type: t, inputs: { A: { block: { type: 'sw_letter' } }, B: numShadow(3) } };
      case 'sw_pos': return { kind: 'block', type: t, inputs: { A: { block: { type: 'sw_letter' } } } };
      case 'sw_isletter': return { kind: 'block', type: t, inputs: { A: { block: { type: 'sw_letter' } } } };
      case 'sw_charat': return { kind: 'block', type: t, inputs: { N: numShadow(1) } };
      case 'sw_arith': return { kind: 'block', type: t, inputs: { B: numShadow(1) } };
      case 'sw_joint': return { kind: 'block', type: t, inputs: { ANGLE: numShadow(90) } };
      case 'sw_throttle': return { kind: 'block', type: t, inputs: { VALUE: numShadow(100) } };
      case 'sw_send': return { kind: 'block', type: t, inputs: { PORT: numShadow(2) } };
      case 'sw_tx_get': case 'sw_bl_get': case 'sw_ch_get': return { kind: 'block', type: t, inputs: { I: { shadow: { type: 'sw_num', fields: { N: 1 } } } } };
      case 'sw_pitch': return { kind: 'block', type: t, inputs: { VALUE: numShadow(45) } };
      case 'sw_leg': return { kind: 'block', type: t, inputs: { H: numShadow(0) } };
      case 'sw_lean': return { kind: 'block', type: t, inputs: { W: numShadow(3) } };
      case 'sw_random': return { kind: 'block', type: t, inputs: { A: numShadow(1), B: numShadow(5) } };
      case 'sw_outcontains': return { kind: 'block', type: t, inputs: { A: { shadow: { type: 'sw_text', fields: { TEXT: 'MARS' } } } } };
      case 'sw_for': return { kind: 'block', type: t, fields: { VAR: { name: v } }, inputs: { FROM: numShadow(1), TO: numShadow(25) } };
      default: return { kind: 'block', type: t };
    }
  }

  // Toolbox für ein Gerät im aktuellen Level (flach, nur erlaubte Blöcke, nach Gruppen)
  SW.toolboxBlock = toolboxBlock;
  SW.toolboxFor = function (kind, level) {
    const allowed = level.blocks || [];
    const contents = [];
    for (const [label, types] of GROUPS) {
      const list = types.filter(t => allowed.includes(t) && (!DEVICE[t] || DEVICE[t].includes(kind)));
      if (!list.length) continue;
      contents.push({ kind: 'label', text: label, 'web-class': 'sw-flyout-label' });
      if (label === 'Variablen & Zahlen' && list.some(t => t !== 'sw_num')) {
        contents.push({ kind: 'button', text: '＋ neue Variable', callbackKey: 'SW_NEW_VAR' });
      }
      for (const t of list) contents.push(toolboxBlock(t, level));
    }
    return { kind: 'flyoutToolbox', contents };
  };

  SW.registerWorkspaceButtons = function (ws) {
    ws.registerButtonCallback('SW_NEW_VAR', btn => B.Variables.createVariableButtonHandler(btn.getTargetWorkspace()));
  };

  /* ---------- Workspace → Programm ---------- */
  function varName(b) {
    const v = b.getField('VAR').getVariable();
    return v ? (v.getName ? v.getName() : v.name) : '?';
  }

  function exprFrom(b) {
    if (!b || (b.isEnabled && !b.isEnabled())) return null;
    switch (b.type) {
      case 'sw_num': return { type: 'num', v: Number(b.getFieldValue('N')) || 0 };
      case 'sw_var': return { type: 'var', name: varName(b) };
      case 'sw_s_front': return { type: 'sensor', s: 'front_free' };
      case 'sw_s_ready': return { type: 'sensor', s: 'item_ready' };
      case 'sw_s_carry': return { type: 'sensor', s: 'carry_is', arg: b.getFieldValue('KIND') };
      case 'sw_s_storm': return { type: 'sensor', s: 'storm' };
      case 'sw_s_road': return { type: 'sensor', s: 'road', arg: b.getFieldValue('SIDE') };
      case 'sw_s_goal': return { type: 'sensor', s: 'at_goal' };
      case 'sw_s_light': return { type: 'sensor', s: 'light_red' };
      case 'sw_s_ped': return { type: 'sensor', s: 'ped_ahead' };
      case 'sw_s_dist': return { type: 'sensor', s: 'distance' };
      case 'sw_s_right': return { type: 'sensor', s: 'car_right' };
      case 'sw_s_spot': return { type: 'sensor', s: 'spot_right' };
      case 'sw_s_place': return { type: 'sensor', s: 'at_place', arg: b.getFieldValue('PLACE') };
      case 'sw_s_loaded': return { type: 'sensor', s: 'carrying' };
      case 'sw_letter': return { type: 'curletter' };
      case 'sw_param': return { type: 'param' };
      case 'sw_s_alt': return { type: 'sensor', s: 'alt' };
      case 'sw_s_pdest': return { type: 'sensor', s: 'p_dest' };
      case 'sw_tx_count': return { type: 'lcount', src: 'tx' };
      case 'sw_bl_count': return { type: 'lcount', src: 'block' };
      case 'sw_ch_count': return { type: 'lcount', src: 'chain' };
      case 'sw_tx_get': return { type: 'lget', src: 'tx', field: b.getFieldValue('F'), i: exprFrom(b.getInputTargetBlock('I')) };
      case 'sw_bl_get': return { type: 'lget', src: 'block', field: b.getFieldValue('F'), i: exprFrom(b.getInputTargetBlock('I')) };
      case 'sw_ch_get': return { type: 'lget', src: 'chain', field: b.getFieldValue('F'), i: exprFrom(b.getInputTargetBlock('I')) };
      case 'sw_hash': return { type: 'hash', a: exprFrom(b.getInputTargetBlock('A')) };
      case 'sw_join': return { type: 'join', a: exprFrom(b.getInputTargetBlock('A')), b: exprFrom(b.getInputTargetBlock('B')) };
      case 'sw_s_psrc': return { type: 'sensor', s: 'p_src' };
      case 'sw_s_ptype': return { type: 'sensor', s: 'p_type' };
      case 'sw_s_pttl': return { type: 'sensor', s: 'p_ttl' };
      case 'sw_s_pnet': return { type: 'sensor', s: 'p_net' };
      case 'sw_s_pqueue': return { type: 'sensor', s: 'port_queue', arg: b.getFieldValue('PORT') };
      case 'sw_s_portup': return { type: 'sensor', s: 'port_up', arg: b.getFieldValue('PORT') };
      case 'sw_s_vy': return { type: 'sensor', s: 'vy' };
      case 'sw_s_vx': return { type: 'sensor', s: 'vx' };
      case 'sw_s_vorbit': return { type: 'sensor', s: 'vorbit' };
      case 'sw_s_fuel': return { type: 'sensor', s: 'fuel' };
      case 'sw_s_gforce': return { type: 'sensor', s: 'gforce' };
      case 'sw_s_obst': return { type: 'sensor', s: 'obstacle_ahead' };
      case 'sw_s_step': return { type: 'sensor', s: 'step_ahead' };
      case 'sw_s_rise': return { type: 'sensor', s: 'rise_ahead' };
      case 'sw_s_rgoal': return { type: 'sensor', s: 'robot_goal' };
      case 'sw_s_tilt': return { type: 'sensor', s: 'tilt' };
      case 'sw_s_box': return { type: 'sensor', s: 'box_here' };
      case 'sw_s_drone': return { type: 'sensor', s: 'drone_ahead' };
      case 'sw_s_path': return { type: 'sensor', s: 'path_ahead' };
      case 'sw_s_here': return { type: 'sensor', s: 'here', arg: b.getFieldValue('PLACE') };
      case 'sw_s_trail': return { type: 'sensor', s: 'trail_near' };
      case 'sw_s_lasttime': return { type: 'sensor', s: 'last_time' };
      case 'sw_s_water': return { type: 'sensor', s: 'water' };
      case 'sw_s_fires': return { type: 'sensor', s: 'fires' };
      case 'sw_random': return { type: 'random', a: exprFrom(b.getInputTargetBlock('A')), b: exprFrom(b.getInputTargetBlock('B')) };
      case 'sw_text': return { type: 'text', v: String(b.getFieldValue('TEXT') || '').toUpperCase() };
      case 'sw_shift': return { type: 'shift', a: exprFrom(b.getInputTargetBlock('A')), b: exprFrom(b.getInputTargetBlock('B')) };
      case 'sw_pos': return { type: 'pos', a: exprFrom(b.getInputTargetBlock('A')) };
      case 'sw_isletter': return { type: 'isletter', a: exprFrom(b.getInputTargetBlock('A')) };
      case 'sw_charat': return { type: 'charat', a: exprFrom(b.getInputTargetBlock('N')), b: exprFrom(b.getInputTargetBlock('T')) };
      case 'sw_len': return { type: 'len', a: exprFrom(b.getInputTargetBlock('A')) };
      case 'sw_outcontains': return { type: 'outcontains', a: exprFrom(b.getInputTargetBlock('A')) };
      case 'sw_arith': return { type: 'arith', op: b.getFieldValue('OP'), a: exprFrom(b.getInputTargetBlock('A')), b: exprFrom(b.getInputTargetBlock('B')) };
      case 'sw_s_energy': return { type: 'sensor', s: 'energy' };
      case 'sw_s_o2': return { type: 'sensor', s: 'o2' };
      case 'sw_compare': return { type: 'cmp', op: b.getFieldValue('OP'), a: exprFrom(b.getInputTargetBlock('A')), b: exprFrom(b.getInputTargetBlock('B')) };
      case 'sw_not': return { type: 'not', a: exprFrom(b.getInputTargetBlock('A')) };
      case 'sw_and': return { type: b.getFieldValue('OP') === 'or' ? 'or' : 'and', a: exprFrom(b.getInputTargetBlock('A')), b: exprFrom(b.getInputTargetBlock('B')) };
      default: return SW.exprHook ? SW.exprHook(b, { exprFrom }) : null;
    }
  }
  // Fehlende Teile in Ausdrücken auf null lassen – die Engine meldet sie beim betroffenen Block

  function blockToNode(b) {
    const id = b.id;
    const cond = () => exprFrom(b.getInputTargetBlock('COND'));
    switch (b.type) {
      case 'sw_forward': return { type: 'forward', id };
      case 'sw_turn': return { type: 'turn', dir: b.getFieldValue('DIR'), id };
      case 'sw_grab': return { type: 'grab', id };
      case 'sw_drop': return { type: 'drop', id };
      case 'sw_mine': return { type: 'mine', id };
      case 'sw_charge': return { type: 'charge', id };
      case 'sw_panels': return { type: 'panels', state: b.getFieldValue('STATE'), id };
      case 'sw_elec': return { type: 'elec', on: b.getFieldValue('ON') === 'on', id };
      case 'sw_wait_item': return { type: 'wait_item', id };
      case 'sw_wait': return { type: 'wait', ticks: Number(b.getFieldValue('N')) || 1, id };
      case 'sw_m_wait': return { type: 'm_wait', id };
      case 'sw_process': return { type: 'process', op: b.getFieldValue('OP'), id };
      case 'sw_eject': return { type: 'eject', id };
      case 'sw_repeat': return { type: 'repeat', times: Number(b.getFieldValue('N')) || 0, body: chain(b.getInputTargetBlock('DO')), id };
      case 'sw_repeat_n': {
        const e = exprFrom(b.getInputTargetBlock('TIMES'));
        return { type: 'repeat', timesExpr: e || null, times: 0, body: chain(b.getInputTargetBlock('DO')), id, needExpr: !e };
      }
      case 'sw_forever': return { type: 'forever', body: chain(b.getInputTargetBlock('DO')), id };
      case 'sw_until': return { type: 'until', cond: cond(), body: chain(b.getInputTargetBlock('DO')), id };
      case 'sw_if': return { type: 'if', cond: cond(), then: chain(b.getInputTargetBlock('DO')), id };
      case 'sw_if_else': return { type: 'if', cond: cond(), then: chain(b.getInputTargetBlock('DO')), else: chain(b.getInputTargetBlock('ELSE')), id };
      case 'sw_recv': return { type: 'recv', id };
      case 'sw_send': return { type: 'send', args: { port: exprFrom(b.getInputTargetBlock('PORT')) }, id };
      case 'sw_pdrop': return { type: 'pdrop', id };
      case 'sw_throttle': return { type: 'throttle', args: { value: exprFrom(b.getInputTargetBlock('VALUE')) }, id };
      case 'sw_pitch': return { type: 'pitch', args: { value: exprFrom(b.getInputTargetBlock('VALUE')) }, id };
      case 'sw_stage': return { type: 'stage', id };
      case 'sw_show': return { type: 'show', args: { value: exprFrom(b.getInputTargetBlock('VALUE')) }, id };
      case 'sw_joint': return { type: 'joint', joint: b.getFieldValue('JOINT'), args: { angle: exprFrom(b.getInputTargetBlock('ANGLE')) }, id };
      case 'sw_leg': {
        const h = exprFrom(b.getInputTargetBlock('H'));
        return { type: 'leg', side: b.getFieldValue('SIDE'), args: { h: h || { type: 'num', v: 0 } }, id };
      }
      case 'sw_lean': return { type: 'lean', args: { w: exprFrom(b.getInputTargetBlock('W')) }, id };
      case 'sw_call': {
        const argBlock = b.getInputTargetBlock('ARG');
        return { type: 'call', name: b.getFieldValue('NAME'), arg: argBlock ? exprFrom(argBlock) : undefined, id };
      }
      case 'sw_fly': return { type: 'fly', mode: b.getFieldValue('MODE'), id };
      case 'sw_mark': return { type: 'mark', id };
      case 'sw_route': return { type: 'route', route: b.getFieldValue('ROUTE'), id };
      case 'sw_extinguish': return { type: 'extinguish', id };
      case 'sw_refill': return { type: 'refill', id };
      case 'sw_foreach': return { type: 'foreach', body: chain(b.getInputTargetBlock('DO')), id };
      case 'sw_for': return { type: 'for', name: varName(b), from: exprFrom(b.getInputTargetBlock('FROM')), to: exprFrom(b.getInputTargetBlock('TO')), body: chain(b.getInputTargetBlock('DO')), id };
      case 'sw_write': return { type: 'write', value: exprFrom(b.getInputTargetBlock('VALUE')), id };
      case 'sw_clear': return { type: 'clear', id };
      case 'sw_stop': return { type: 'stop', id };
      case 'sw_set_var': return { type: 'set', name: varName(b), value: exprFrom(b.getInputTargetBlock('VALUE')), id };
      case 'sw_change_var': return { type: 'change', name: varName(b), value: exprFrom(b.getInputTargetBlock('VALUE')), id };
      default: return SW.nodeHook ? SW.nodeHook(b, { exprFrom, chain, varName }) : null;
    }
  }
  function chain(b) {
    const out = [];
    while (b) {
      if (!b.isEnabled || b.isEnabled()) {
        const n = blockToNode(b);
        if (n && n.needExpr) { n.timesExpr = null; n.missing = true; }
        if (n) out.push(n);
      }
      b = b.getNextBlock();
    }
    return out;
  }
  SW.programFromWorkspace = function (ws) {
    const tops = ws.getTopBlocks(false);
    const start = tops.find(b => b.type === 'sw_start');
    const prog = start ? chain(start.getNextBlock()) : [];
    // eigene Blöcke und Ereignisse liegen als eigene Stapel auf der Fläche
    const defs = {}, events = [];
    for (const b of tops) {
      if (b.isEnabled && !b.isEnabled()) continue;
      if (b.type === 'sw_def') defs[b.getFieldValue('NAME')] = { body: chain(b.getInputTargetBlock('DO')), id: b.id };
      if (b.type === 'sw_event') events.push({ cond: b.getFieldValue('COND'), body: chain(b.getInputTargetBlock('DO')), id: b.id });
    }
    prog.defs = defs; prog.events = events;
    return prog;
  };
  // Programm-JSON (Blockly-Serialisierung) → Programm, ohne sichtbaren Workspace
  SW.programFromState = function (state) {
    const ws = new B.Workspace();
    try { B.serialization.workspaces.load(state, ws); return SW.programFromWorkspace(ws); }
    finally { ws.dispose(); }
  };

  SW.emptyState = function (label) {
    return { blocks: { languageVersion: 0, blocks: [{ type: 'sw_start', x: 30, y: 30, fields: { LABEL: label } }] } };
  };
})(typeof window !== 'undefined' ? window : globalThis);
