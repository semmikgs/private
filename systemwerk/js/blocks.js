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
    { type: 'sw_s_storm', message0: 'Sturm?', output: 'Boolean', colour: COL.logic, tooltip: 'Wahr, solange ein Staubsturm tobt.' },
    { type: 'sw_s_energy', message0: '⚡ Energie', output: 'Number', colour: COL.logic, tooltip: 'Akku- bzw. Stationsenergie in Prozent (0–100).' },
    { type: 'sw_s_o2', message0: 'O₂ Sauerstoff', output: 'Number', colour: COL.logic, tooltip: 'Sauerstoffgehalt der Station in Prozent.' },
    {
      type: 'sw_compare', message0: '%1 %2 %3',
      args0: [
        { type: 'input_value', name: 'A', check: 'Number' },
        { type: 'field_dropdown', name: 'OP', options: [['<', 'LT'], ['>', 'GT'], ['=', 'EQ'], ['≤', 'LE'], ['≥', 'GE'], ['≠', 'NEQ']] },
        { type: 'input_value', name: 'B', check: 'Number' }
      ],
      inputsInline: true, output: 'Boolean', colour: COL.logic, tooltip: 'Vergleicht zwei Zahlen.'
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
    /* Variablen & Zahlen */
    { type: 'sw_num', message0: '%1', args0: [{ type: 'field_number', name: 'N', value: 0, precision: 1 }], output: 'Number', colour: COL.vars, tooltip: 'Eine Zahl.' },
    { type: 'sw_var', message0: '%1', args0: [{ type: 'field_variable', name: 'VAR', variable: 'weg' }], output: 'Number', colour: COL.vars, tooltip: 'Der aktuelle Wert der Variable.' },
    Object.assign({
      type: 'sw_set_var', message0: '📦  setze %1 auf %2',
      args0: [{ type: 'field_variable', name: 'VAR', variable: 'weg' }, { type: 'input_value', name: 'VALUE', check: 'Number' }],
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
    sw_grab: ['drone', 'arm', 'rover', 'car'],
    sw_drop: ['drone', 'arm', 'rover', 'car'],
    sw_s_road: ['car'], sw_s_goal: ['car', 'rover'], sw_s_light: ['car'], sw_s_ped: ['car'], sw_s_dist: ['car'],
    sw_s_right: ['car'], sw_s_spot: ['car'], sw_s_place: ['car'], sw_s_loaded: ['car', 'rover', 'drone'],
    sw_wait_item: ['drone', 'arm'],
    sw_mine: ['rover'], sw_charge: ['rover'],
    sw_panels: ['station'], sw_elec: ['station'],
    sw_m_wait: ['machine'], sw_process: ['machine'], sw_eject: ['machine'],
    sw_s_front: ['drone', 'rover'],
    sw_s_ready: ['drone', 'arm'],
    sw_s_carry: ['drone', 'arm', 'rover'],
    sw_s_storm: ['station', 'rover'],
    sw_s_energy: ['rover', 'station'],
    sw_s_o2: ['station']
  };
  // Reihenfolge und Gruppen in der Werkzeugleiste
  const GROUPS = [
    ['Bewegung', ['sw_forward', 'sw_turn']],
    ['Greifen', ['sw_grab', 'sw_drop']],
    ['Rover', ['sw_mine', 'sw_charge']],
    ['Station', ['sw_panels', 'sw_elec']],
    ['Maschine', ['sw_m_wait', 'sw_process', 'sw_eject']],
    ['Warten', ['sw_wait_item', 'sw_wait']],
    ['Steuerung', ['sw_repeat', 'sw_repeat_n', 'sw_until', 'sw_forever', 'sw_if', 'sw_if_else']],
    ['Sensoren & Bedingungen', ['sw_s_road', 'sw_s_goal', 'sw_s_light', 'sw_s_ped', 'sw_s_dist', 'sw_s_right', 'sw_s_spot', 'sw_s_place', 'sw_s_loaded', 'sw_s_front', 'sw_s_ready', 'sw_s_carry', 'sw_s_storm', 'sw_s_energy', 'sw_s_o2', 'sw_compare', 'sw_not', 'sw_and']],
    ['Variablen & Zahlen', ['sw_set_var', 'sw_change_var', 'sw_var', 'sw_num']]
  ];

  let ready = false;
  SW.initBlocks = function () {
    if (ready) return;
    ready = true;
    B.defineBlocksWithJsonArray(defs);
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
      case 'sw_compare': return { kind: 'block', type: t, inputs: { B: numShadow(level.world === 'w3' ? 1 : 30) } };
      case 'sw_wait': return { kind: 'block', type: t, fields: { N: level.world === 'w3' ? 1 : 5 } };
      case 'sw_set_var': return { kind: 'block', type: t, fields: { VAR: { name: v } }, inputs: { VALUE: numShadow(1) } };
      case 'sw_change_var': return { kind: 'block', type: t, fields: { VAR: { name: v } }, inputs: { VALUE: numShadow(1) } };
      case 'sw_var': return { kind: 'block', type: t, fields: { VAR: { name: v } } };
      case 'sw_num': return { kind: 'block', type: t, fields: { N: 1 } };
      default: return { kind: 'block', type: t };
    }
  }

  // Toolbox für ein Gerät im aktuellen Level (flach, nur erlaubte Blöcke, nach Gruppen)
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
      case 'sw_s_energy': return { type: 'sensor', s: 'energy' };
      case 'sw_s_o2': return { type: 'sensor', s: 'o2' };
      case 'sw_compare': return { type: 'cmp', op: b.getFieldValue('OP'), a: exprFrom(b.getInputTargetBlock('A')), b: exprFrom(b.getInputTargetBlock('B')) };
      case 'sw_not': return { type: 'not', a: exprFrom(b.getInputTargetBlock('A')) };
      case 'sw_and': return { type: b.getFieldValue('OP') === 'or' ? 'or' : 'and', a: exprFrom(b.getInputTargetBlock('A')), b: exprFrom(b.getInputTargetBlock('B')) };
      default: return null;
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
      case 'sw_set_var': return { type: 'set', name: varName(b), value: exprFrom(b.getInputTargetBlock('VALUE')), id };
      case 'sw_change_var': return { type: 'change', name: varName(b), value: exprFrom(b.getInputTargetBlock('VALUE')), id };
      default: return null;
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
    const start = ws.getTopBlocks(false).find(b => b.type === 'sw_start');
    return start ? chain(start.getNextBlock()) : [];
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
