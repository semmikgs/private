/* Systemwerk – Blöcke, Theme, Toolbox und Übersetzung Workspace → Programm */
(function (global) {
  'use strict';
  const SW = global.SW = global.SW || {};
  const B = global.Blockly;

  const COL = {
    move: '#0e7490',     // Bewegung
    hand: '#b45309',     // Greifen
    ctrl: '#6d28d9',     // Steuerung
    wait: '#0f766e',     // Warten
    mach: '#be185d',     // Maschine
    start: '#1e293b'
  };
  SW.BLOCK_COLORS = COL;

  const defs = [
    {
      type: 'sw_start',
      message0: '▶  START  %1',
      args0: [{ type: 'field_label_serializable', name: 'LABEL', text: '' }],
      nextStatement: null,
      colour: COL.start,
      tooltip: 'Hier beginnt das Programm dieses Geräts.'
    },
    { type: 'sw_forward', message0: '⇧  vorwärts', previousStatement: null, nextStatement: null, colour: COL.move, tooltip: 'Die Drohne fliegt ein Feld in Blickrichtung.' },
    {
      type: 'sw_turn', message0: '⟳  drehe %1',
      args0: [{ type: 'field_dropdown', name: 'DIR', options: [['rechts', 'R'], ['links', 'L']] }],
      previousStatement: null, nextStatement: null, colour: COL.move, tooltip: 'Dreht um 90°.'
    },
    { type: 'sw_grab', message0: '✊  nimm Teil', previousStatement: null, nextStatement: null, colour: COL.hand, tooltip: 'Nimmt ein Teil auf. Drohne: vom eigenen Feld. Greifarm: vom Feld, auf das er zeigt.' },
    { type: 'sw_drop', message0: '✋  lege ab', previousStatement: null, nextStatement: null, colour: COL.hand, tooltip: 'Legt das getragene Teil ab.' },
    { type: 'sw_wait_item', message0: '⏳  warte bis Teil bereit', previousStatement: null, nextStatement: null, colour: COL.wait, tooltip: 'Wartet, bis an der Greifposition ein Teil zum Nehmen bereitliegt.' },
    {
      type: 'sw_wait', message0: '⏱  warte %1 Takte',
      args0: [{ type: 'field_number', name: 'N', value: 5, min: 1, max: 500, precision: 1 }],
      previousStatement: null, nextStatement: null, colour: COL.wait, tooltip: 'Wartet eine feste Zeit.'
    },
    {
      type: 'sw_repeat', message0: '↻  wiederhole %1 mal', args0: [{ type: 'field_number', name: 'N', value: 3, min: 0, max: 999, precision: 1 }],
      message1: '%1', args1: [{ type: 'input_statement', name: 'DO' }],
      previousStatement: null, nextStatement: null, colour: COL.ctrl, tooltip: 'Führt die Befehle darin mehrmals aus.'
    },
    {
      type: 'sw_forever', message0: '∞  wiederhole fortlaufend',
      message1: '%1', args1: [{ type: 'input_statement', name: 'DO' }],
      previousStatement: null, colour: COL.ctrl, tooltip: 'Führt die Befehle darin immer wieder aus.'
    },
    { type: 'sw_m_wait', message0: '⏳  warte auf Teil', previousStatement: null, nextStatement: null, colour: COL.wait, tooltip: 'Die Maschine wartet, bis ein Teil in ihr liegt.' },
    {
      type: 'sw_process', message0: '⚙  bearbeite: %1',
      args0: [{ type: 'field_dropdown', name: 'OP', options: [['schneiden', 'schneiden'], ['pressen', 'pressen'], ['lackieren', 'lackieren']] }],
      previousStatement: null, nextStatement: null, colour: COL.mach, tooltip: 'Bearbeitet das Teil in der Maschine.'
    },
    { type: 'sw_eject', message0: '➜  gib Teil aus', previousStatement: null, nextStatement: null, colour: COL.mach, tooltip: 'Schiebt das Teil zum Ausgang der Maschine.' }
  ];

  // Welche Blöcke passen zu welchem Gerät
  const KIND_BLOCKS = {
    drone: ['sw_forward', 'sw_turn', 'sw_grab', 'sw_drop', 'sw_wait_item', 'sw_wait', 'sw_repeat', 'sw_forever'],
    arm: ['sw_turn', 'sw_grab', 'sw_drop', 'sw_wait_item', 'sw_wait', 'sw_repeat', 'sw_forever'],
    machine: ['sw_m_wait', 'sw_process', 'sw_eject', 'sw_wait', 'sw_repeat', 'sw_forever']
  };
  const CATEGORY = {
    sw_forward: 'Bewegung', sw_turn: 'Bewegung',
    sw_grab: 'Greifen', sw_drop: 'Greifen',
    sw_wait_item: 'Warten', sw_wait: 'Warten', sw_m_wait: 'Warten',
    sw_repeat: 'Steuerung', sw_forever: 'Steuerung',
    sw_process: 'Maschine', sw_eject: 'Maschine'
  };

  let ready = false;
  SW.initBlocks = function () {
    if (ready) return;
    ready = true;
    B.defineBlocksWithJsonArray(defs);
    B.Blocks.sw_start.init = (function (orig) {
      return function () { orig.call(this); this.setDeletable(false); this.setEditable(true); };
    })(B.Blocks.sw_start.init);

    SW.theme = B.Theme.defineTheme('systemwerk', {
      name: 'systemwerk',
      base: B.Themes.Classic,
      componentStyles: {
        workspaceBackgroundColour: '#0a1120',
        toolboxBackgroundColour: '#0d1628',
        toolboxForegroundColour: '#cbd5e1',
        flyoutBackgroundColour: '#111c33',
        flyoutForegroundColour: '#cbd5e1',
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

  // Toolbox für ein Gerät im aktuellen Level (flach, wenige Blöcke = übersichtlich)
  SW.toolboxFor = function (kind, allowed) {
    const list = (KIND_BLOCKS[kind] || []).filter(t => allowed.includes(t));
    const contents = [];
    let lastCat = null;
    for (const t of list) {
      const cat = CATEGORY[t];
      if (lastCat && cat !== lastCat) contents.push({ kind: 'sep', gap: 28 });
      lastCat = cat;
      contents.push({ kind: 'block', type: t });
    }
    return { kind: 'flyoutToolbox', contents };
  };

  // Workspace → Programm (Liste von Knoten für die Engine)
  function blockToNode(b) {
    const id = b.id;
    switch (b.type) {
      case 'sw_forward': return { type: 'forward', id };
      case 'sw_turn': return { type: 'turn', dir: b.getFieldValue('DIR'), id };
      case 'sw_grab': return { type: 'grab', id };
      case 'sw_drop': return { type: 'drop', id };
      case 'sw_wait_item': return { type: 'wait_item', id };
      case 'sw_wait': return { type: 'wait', ticks: Number(b.getFieldValue('N')) || 1, id };
      case 'sw_m_wait': return { type: 'm_wait', id };
      case 'sw_process': return { type: 'process', op: b.getFieldValue('OP'), id };
      case 'sw_eject': return { type: 'eject', id };
      case 'sw_repeat': return { type: 'repeat', times: Number(b.getFieldValue('N')) || 0, body: chain(b.getInputTargetBlock('DO')), id };
      case 'sw_forever': return { type: 'forever', body: chain(b.getInputTargetBlock('DO')), id };
      default: return null;
    }
  }
  function chain(b) {
    const out = [];
    while (b) {
      if (!b.isEnabled || b.isEnabled()) { const n = blockToNode(b); if (n) out.push(n); }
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
