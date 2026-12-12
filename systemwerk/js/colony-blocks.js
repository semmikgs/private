/* Systemwerk – Mars-Kolonie: Blöcke, Werkzeugleisten je Objekt, Übersetzung Block → Programm */
(function (global) {
  'use strict';
  const SW = global.SW, C = SW.Colony, B = global.Blockly;
  const stmt = { previousStatement: null, nextStatement: null };
  const COL = { move: '#0891b2', work: '#c2410c', power: '#ca8a04', heat: '#dc2626', sens: '#15803d' };
  const opts = obj => Object.keys(obj).map(k => [typeof obj[k] === 'string' ? obj[k] : obj[k].name, k]);
  const RESOPTS = opts({ eis: 'Eis', erz: 'Eisenerz', silizium: 'Silizium', stahl: 'Stahl', wasser: 'Wasser', zelle: 'Solarzellen', o2: 'Sauerstoff', nahrung: 'Nahrung' });

  const defs = [
    Object.assign({ type: 'c_fly', message0: '🚁  fliege zu %1', args0: [{ type: 'field_dropdown', name: 'T', options: opts(C.TARGETS).filter(o => o[1] !== 'artifact') }], colour: COL.move, tooltip: 'Die Drohne fliegt zum Ziel. Kostet Akku (im Sturm doppelt).' }, stmt),
    Object.assign({ type: 'c_drive', message0: '🚙  fahre zu %1', args0: [{ type: 'field_dropdown', name: 'T', options: opts(C.TARGETS) }], colour: COL.move, tooltip: 'Der Rover fährt zum Ziel – langsam, aber sparsam. Er hinterlässt Spuren im Staub.' }, stmt),
    Object.assign({ type: 'c_drive_dir', message0: '🚙  fahre %1 Felder %2', args0: [{ type: 'field_number', name: 'N', value: 2, min: 1, max: 20 }, { type: 'field_dropdown', name: 'D', options: [['geradeaus', 'fwd'], ['nach Osten', '0'], ['nach Südosten', '1'], ['nach Südwesten', '2'], ['nach Westen', '3'], ['nach Nordwesten', '4'], ['nach Nordosten', '5'], ['in zufällige Richtung', 'rnd']] }], colour: COL.move, tooltip: 'Fährt geradeaus (in Fahrtrichtung) oder in eine Himmelsrichtung – danach zeigt der Rover in diese Richtung.' }, stmt),
    Object.assign({ type: 'c_turn', message0: '↻  drehe %1', args0: [{ type: 'field_dropdown', name: 'W', options: [['nach rechts', 'right'], ['nach links', 'left'], ['um', 'back']] }], colour: COL.move, tooltip: 'Dreht den Rover um 60° (ein Sechseck-Feld weiter) oder ganz um.' }, stmt),
    Object.assign({ type: 'c_drive_sig', message0: '🚙  fahre %1 Felder zum %2', args0: [{ type: 'field_number', name: 'N', value: 2, min: 1, max: 20 }, { type: 'field_dropdown', name: 'R', options: [['Eis-Signal', 'eis'], ['Erz-Signal', 'erz'], ['Silizium-Signal', 'silizium']] }], colour: COL.move, tooltip: 'Nur im Tutorial: Der Rover peilt die Richtung selbst.' }, stmt),
    Object.assign({ type: 'c_drive_alien', message0: '🛸  fahre %1 Felder zum Alien-Signal', args0: [{ type: 'field_number', name: 'N', value: 3, min: 1, max: 20 }], colour: COL.move, tooltip: 'Fährt in die Richtung der fremden Energiequelle.' }, stmt),
    Object.assign({ type: 'c_grab', message0: '🛸  hebe Artefakt', colour: COL.work, tooltip: 'Lädt das gefundene Artefakt auf den Rover. Der Rover muss genau auf seinem Feld stehen.' }, stmt),
    Object.assign({ type: 'c_drop', message0: '🛸  setze Artefakt ab', colour: COL.work, tooltip: 'Setzt das Artefakt ab. Direkt am Startturm landet es auf der Startrampe.' }, stmt),
    Object.assign({ type: 'c_load_artifact', message0: '🛸  lade Artefakt in die Rakete', colour: COL.work, tooltip: 'Das Artefakt muss an der Startrampe stehen und die Rakete am Turm sein.' }, stmt),
    Object.assign({ type: 'c_probe', message0: '🧪  nimm Bohrprobe', colour: COL.work, tooltip: 'Der Rover bohrt hier eine Probe. Liegt ein verborgenes Vorkommen in der Nähe (1 Feld), wird es entdeckt und sichtbar.' }, stmt),
    Object.assign({ type: 'c_clearance', message0: '📡  sende Ausgabe als Landefreigabe', colour: COL.move, tooltip: 'Sendet den Text in der Ausgabe an die Rakete. Stimmt er mit der entschlüsselten Landeanfrage überein, beginnt der Sinkflug.' }, stmt),
    Object.assign({ type: 'c_catch', message0: '🦾  Fangarme schließen', colour: COL.work, tooltip: 'Fängt die Rakete – aber nur, wenn sie höchstens 8 m hoch ist! Zu früh: Die Rakete bricht ab. Zu spät: harte Landung.' }, stmt),
    Object.assign({ type: 'c_arms_open', message0: '🦾  Fangarme öffnen', colour: COL.work }, stmt),
    Object.assign({ type: 'c_unload_rocket', message0: '📦  entlade Rakete nach %1', args0: [{ type: 'field_dropdown', name: 'T', options: [['Basis', 'base'], ['Lagersilo', 'silo'], ['Kistenlager', 'depot']] }], colour: COL.work, tooltip: 'Bringt bis zu 10 Teile der Fracht ins Lager.' }, stmt),
    Object.assign({ type: 'c_load_rocket', message0: '🧪  belade Rakete mit 5 %1 (Proben zur Erde)', args0: [{ type: 'field_dropdown', name: 'R', options: RESOPTS.slice(0, 3) }], colour: COL.work, tooltip: 'Packt 5 Teile aus dem Basislager als Probenkiste in die Rakete. Beim Start gibt jede Kiste 2 Forschungspunkte.' }, stmt),
    Object.assign({ type: 'c_launch', message0: '🚀  Rakete starten', colour: COL.move, tooltip: 'Schickt die Rakete zurück. Erst danach kann die nächste kommen.' }, stmt),
    Object.assign({ type: 'c_mine', message0: '⛏  baue ab', colour: COL.work, tooltip: 'Baut 1 Einheit am Vorkommen ab, auf dem die Drohne steht, und lädt sie direkt ein.' }, stmt),
    Object.assign({ type: 'c_pickup', message0: '📦  nimm Kiste auf', colour: COL.work, tooltip: 'Nimmt eine Kiste mit Material vom Bohrer oder aus dem Ausgang der Raffinerie. Nicht nötig nach „baue ab“ – das lädt schon selbst ein. Abladen musst du immer selbst mit „lade ab“.' }, stmt),
    Object.assign({ type: 'c_unload', message0: '📥  lade ab', colour: COL.work, tooltip: 'Lädt die Fracht ab: an der Basis, einem Lagersilo, einem Kistenlager oder in die Raffinerie. Muss immer selbst gesetzt werden.' }, stmt),
    Object.assign({ type: 'c_charge', message0: '🔌  lade Akku', colour: COL.power, tooltip: 'Lädt den Akku an der Basis voll – kostet Strom aus dem Netz.' }, stmt),
    Object.assign({ type: 'c_drill', message0: '⛏  bohre', colour: COL.work, tooltip: 'Bohrt 1 Einheit in den Puffer. Braucht Strom.' }, stmt),
    Object.assign({ type: 'c_panels', message0: '☀  Solarfeld %1', args0: [{ type: 'field_dropdown', name: 'STATE', options: [['ausklappen', 'out'], ['einklappen', 'in']] }], colour: COL.power, tooltip: 'Eingeklappt erzeugt das Feld keinen Strom, ist aber vor dem Sturm geschützt.' }, stmt),
    Object.assign({ type: 'c_heat', message0: '🔥  Heizung auf %1 %', args0: [{ type: 'input_value', name: 'V', check: 'Number' }], inputsInline: true, colour: COL.heat, tooltip: 'Heizleistung 0–100 %. Mehr Leistung = mehr Strom.' }, stmt),
    Object.assign({ type: 'c_process', message0: '🏭  verarbeite zu %1', args0: [{ type: 'field_dropdown', name: 'R', options: Object.keys(C.RECIPES).map(k => [C.RECIPES[k].name + ' (' + Object.keys(C.RECIPES[k].input).map(i => C.RECIPES[k].input[i] + ' ' + C.RES[i].name).join(', ') + ')', k]) }], colour: COL.work, tooltip: 'Verarbeitet, wenn genug im Eingang liegt. Sonst passiert nichts.' }, stmt),
    Object.assign({ type: 'c_output', message0: '📤  gib aus aufs Band', colour: COL.work, tooltip: 'Legt 1 Einheit auf das Förderband daneben, das vom Gebäude wegführt.' }, stmt),
    Object.assign({ type: 'c_sort', message0: '🦾  lege auf Band %1', args0: [{ type: 'field_dropdown', name: 'W', options: [['geradeaus', 'straight'], ['halb links', 'left'], ['halb rechts', 'right'], ['scharf links', 'sharp_left'], ['scharf rechts', 'sharp_right'], ['nächstes freies (reihum)', 'any']] }], colour: COL.work, tooltip: 'Der Greifarm nimmt das Teil vom ankommenden Band und legt es auf das Band in dieser Richtung (von der Pfeilrichtung des Greifarms aus gesehen). Ist dort kein freies Band, wartet er.' }, stmt),
    Object.assign({ type: 'c_abort_after', message0: '⛔  brich Auftrag ab, wenn blockiert seit %1 s', args0: [{ type: 'field_number', name: 'S', value: 10, min: 1, max: 600 }], colour: COL.work, tooltip: 'Regel für den Rest des Programms: Bleibt ein Auftrag (z. B. „verarbeite“) so lange blockiert, weil etwas fehlt oder der Ausgang voll ist, wird er abgebrochen und das Programm macht mit dem nächsten Befehl weiter. Am besten ganz an den Anfang setzen.' }, stmt),
    Object.assign({ type: 'c_split', message0: '🫧  spalte Wasser', colour: COL.work, tooltip: '1 Wasser aus dem Lager → 3 Sauerstoff. Braucht viel Strom.' }, stmt),
    Object.assign({ type: 'c_grow', message0: '🌱  lass Pflanzen wachsen', colour: COL.work, tooltip: '1 Wasser + Licht → 2 Nahrung. Dauert 40 Takte.' }, stmt),
    Object.assign({ type: 'c_lamp', message0: '💡  Pflanzenlampe %1', args0: [{ type: 'field_dropdown', name: 'ON', options: [['an', 'on'], ['aus', 'off']] }], colour: COL.power, tooltip: 'Licht für die Pflanzen in der Nacht – kostet Strom.' }, stmt),
    Object.assign({ type: 'c_repair', message0: '🔧  repariere', colour: COL.work, tooltip: 'Repariert das Gebäude, an dem die Drohne steht (+25 %, kostet 1 Stahl).' }, stmt),
    Object.assign({ type: 'c_research', message0: '🔬  forsche', colour: COL.work, tooltip: 'Bringt 2 Forschungspunkte (30 Takte, braucht Crew und Strom).' }, stmt),
    Object.assign({ type: 'c_signal', message0: '📡  sende Signal %1', args0: [{ type: 'field_input', name: 'N', text: 'voll' }], colour: '#0d9488', tooltip: 'Funkt ein Signal an alle Objekte (braucht einen Funkmast).' }, stmt),
    Object.assign({ type: 'c_wait_signal', message0: '📡  warte auf Signal %1', args0: [{ type: 'field_input', name: 'N', text: 'voll' }], colour: '#0d9488', tooltip: 'Wartet, bis jemand dieses Signal sendet.' }, stmt),
    { type: 'c_got_signal', message0: '📡 Signal %1 empfangen?', args0: [{ type: 'field_input', name: 'N', text: 'voll' }], output: 'Boolean', colour: '#0d9488', tooltip: 'Wahr, wenn das Signal in den letzten 10 Takten gesendet wurde.' },
    { type: 'c_points', message0: '🔬 Forschungspunkte', output: 'Number', colour: COL.sens },
    Object.assign({ type: 'c_take', message0: '📤  nimm aus Lager %1', args0: [{ type: 'field_dropdown', name: 'R', options: RESOPTS }], colour: COL.work, tooltip: 'An der Basis oder einem Lagersilo: lädt diese Ressource in die Drohne.' }, stmt),
    Object.assign({ type: 'c_store_out', message0: '➡️  gib aufs Band %1', args0: [{ type: 'field_dropdown', name: 'R', options: RESOPTS }], colour: COL.work, tooltip: 'Legt 1 Einheit aus dem Lager auf das Förderband daneben, das wegführt.' }, stmt),
    { type: 'c_scan', message0: '📶 Signal %1 (0–100)', args0: [{ type: 'field_dropdown', name: 'R', options: RESOPTS.slice(0, 3) }], output: 'Number', colour: COL.sens, tooltip: 'Stärke des Signals eines verborgenen Vorkommens: 0 = nichts in Reichweite (14 Felder), 100 = direkt hier.' },
    { type: 'c_found', message0: 'letzte Probe fündig?', output: 'Boolean', colour: COL.sens },
    { type: 'c_key', message0: '🔑 Schlüssel', output: 'Number', colour: COL.sens, tooltip: 'Verschiebung der Landeanfrage. Ab Stufe 3 bleibt der Schlüssel geheim (0) – dann probieren!' },
    { type: 'c_rocket_alt', message0: '🚀 Raketenhöhe (m)', output: 'Number', colour: COL.sens, tooltip: '-1 = keine Rakete unterwegs.' },
    { type: 'c_rocket_wait', message0: 'Landeanfrage wartet?', output: 'Boolean', colour: COL.sens },
    { type: 'c_rocket_landed', message0: 'Rakete am Turm?', output: 'Boolean', colour: COL.sens },
    { type: 'c_rocket_cargo', message0: 'Fracht in der Rakete', output: 'Number', colour: COL.sens },
    { type: 'c_rocket_near', message0: '🚀 Rakete landet/startet in der Nähe?', output: 'Boolean', colour: COL.sens, tooltip: 'Wahr, solange eine Rakete im Anflug ist, landet oder startet und dieses Solarfeld im Staubbereich des Startturms (7 Felder) liegt. Dann besser einfahren!' },
    { type: 'c_dust', message0: 'Staub auf den Paneelen (%)', output: 'Number', colour: COL.sens, tooltip: 'Staub schluckt Licht: 100 % Staub = nur noch 20 % Strom. Einfahren und wieder ausfahren schüttelt den meisten Staub ab.' },
    { type: 'c_food', message0: 'Nahrung hier', output: 'Number', colour: COL.sens, tooltip: 'Gewächshaus: geerntete Nahrung, die abgeholt werden kann. Habitat: Nahrungsvorrat der Bewohner.' },
    { type: 'c_plants', message0: 'Pflanzen gesund (%)', output: 'Number', colour: COL.sens, tooltip: 'Sinkt, wenn tagsüber die Lampe brennt (Verbrennung) oder nachts keine Lampe an ist (Frost).' },
    { type: 'c_alien', message0: '🛸 Alien-Signal (0–100)', output: 'Number', colour: COL.sens, tooltip: 'Stärke der fremden Energiequelle (Reichweite 30 Felder).' },
    { type: 'c_carry', message0: 'trage Artefakt?', output: 'Boolean', colour: COL.sens },
    { type: 'c_at_artifact', message0: 'beim Artefakt?', output: 'Boolean', colour: COL.sens },
    { type: 'c_artifact_ready', message0: 'Artefakt an der Rampe?', output: 'Boolean', colour: COL.sens },
    { type: 'c_heading', message0: 'Fahrtrichtung (0–5)', output: 'Number', colour: COL.sens, tooltip: '0 = Osten, 1 = Südosten, 2 = Südwesten, 3 = Westen, 4 = Nordwesten, 5 = Nordosten.' },
    { type: 'c_blocked', message0: 'blockiert?', output: 'Boolean', colour: COL.sens, tooltip: 'Wahr, solange der letzte Auftrag blockiert ist (es fehlt etwas oder der Ausgang ist voll).' },
    { type: 'c_can_make', message0: 'kann %1 herstellen?', args0: [{ type: 'field_dropdown', name: 'R', options: Object.keys(C.RECIPES).map(k => [C.RECIPES[k].name, k]) }], output: 'Boolean', colour: COL.sens, tooltip: 'Wahr, wenn genug im Eingang liegt und der Ausgang Platz hat.' },
    { type: 'c_out_full', message0: 'Ausgang voll?', output: 'Boolean', colour: COL.sens, tooltip: 'Raffinerie: 10 fertige Teile · Bohrer: Puffer voll · Silo: voll' },
    { type: 'c_silo', message0: '🛢 Bestand hier %1', args0: [{ type: 'field_dropdown', name: 'R', options: RESOPTS }], output: 'Number', colour: COL.sens, tooltip: 'Wie viel dieses Gebäude davon gelagert hat.' },
    { type: 'c_item', message0: 'Teil da?', output: 'Boolean', colour: COL.sens },
    { type: 'c_item_is', message0: 'Teil ist %1 ?', args0: [{ type: 'field_dropdown', name: 'R', options: RESOPTS.slice(0, 6) }], output: 'Boolean', colour: COL.sens },
    { type: 'c_lamp_on', message0: 'Lampe an?', output: 'Boolean', colour: COL.sens },
    { type: 'c_meteor_warn', message0: '☄ Meteoritenwarnung?', output: 'Boolean', colour: COL.sens },
    { type: 'c_flare', message0: '🌞 Sonneneruption?', output: 'Boolean', colour: COL.sens, tooltip: 'Wahr kurz vor und während einer Sonneneruption.' },
    { type: 'c_cold', message0: '🥶 Kältewelle?', output: 'Boolean', colour: COL.sens },
    { type: 'c_crew', message0: '🧑‍🚀 Crew', output: 'Number', colour: COL.sens, tooltip: 'Anzahl der Kolonisten.' },
    { type: 'c_damaged', message0: '🛠 Gebäude beschädigt?', output: 'Boolean', colour: COL.sens, tooltip: 'Wahr, wenn irgendein Gebäude repariert werden muss.' },
    { type: 'c_battery', message0: '🔋 Akku %', output: 'Number', colour: COL.sens },
    { type: 'c_cargo', message0: '📦 Ladung', output: 'Number', colour: COL.sens, tooltip: 'Wie viele Einheiten die Drohne trägt.' },
    { type: 'c_cargo_full', message0: 'Laderaum voll?', output: 'Boolean', colour: COL.sens },
    { type: 'c_at', message0: 'bin bei %1 ?', args0: [{ type: 'field_dropdown', name: 'W', options: [['Basis', 'base'], ['Bohrer', 'drill'], ['Raffinerie', 'refinery'], ['Lagersilo', 'silo'], ['Kistenlager', 'depot'], ['Vorkommen', 'deposit']] }], output: 'Boolean', colour: COL.sens },
    { type: 'c_night', message0: '🌙 Nacht?', output: 'Boolean', colour: COL.sens },
    { type: 'c_daylight', message0: '☀ Tageslicht %', output: 'Number', colour: COL.sens },
    { type: 'c_storm', message0: '🌪 Sturm?', output: 'Boolean', colour: COL.sens },
    { type: 'c_storm_warn', message0: '⚠ Sturmwarnung?', output: 'Boolean', colour: COL.sens, tooltip: 'Wahr kurz vor und während eines Sturms.' },
    { type: 'c_stock', message0: '🏠 Lager %1', args0: [{ type: 'field_dropdown', name: 'R', options: RESOPTS }], output: 'Number', colour: COL.sens },
    { type: 'c_power', message0: '⚡ Stromspeicher %', output: 'Number', colour: COL.sens },
    { type: 'c_buffer', message0: '📦 Puffer', output: 'Number', colour: COL.sens, tooltip: 'Bohrer: gebohrtes Material. Raffinerie: fertige Produkte im Ausgang.' },
    { type: 'c_deposit', message0: '⛰ Vorkommen übrig', output: 'Number', colour: COL.sens },
    { type: 'c_input', message0: '📥 Eingang %1', args0: [{ type: 'field_dropdown', name: 'R', options: RESOPTS.slice(0, 3) }], output: 'Number', colour: COL.sens },
    { type: 'c_hp', message0: '🛠 Zustand %', output: 'Number', colour: COL.sens },
    { type: 'c_temp_in', message0: '🌡 Innentemperatur', output: 'Number', colour: COL.sens },
    { type: 'c_temp_out', message0: '🌡 Außentemperatur', output: 'Number', colour: COL.sens },
    { type: 'c_open', message0: 'ausgeklappt?', output: 'Boolean', colour: COL.sens }
  ];
  const ACTIONS = {
    drone: ['c_fly', 'c_mine', 'c_pickup', 'c_take', 'c_unload', 'c_charge', 'c_repair', 'c_abort_after'],
    rover: ['c_drive', 'c_drive_dir', 'c_turn', 'c_probe', 'c_charge'],
    tower: ['c_catch', 'c_arms_open', 'c_unload_rocket', 'c_load_rocket', 'c_launch'],
    comms: ['c_clearance'],
    base: ['c_store_out'], silo: ['c_store_out'], depot: ['c_store_out'],
    drill: ['c_drill', 'c_output'], solar: ['c_panels'], habitat: ['c_heat'], refinery: ['c_process', 'c_output', 'c_abort_after'],
    sorter: ['c_sort'], electrolysis: ['c_split'], greenhouse: ['c_grow', 'c_lamp'], lab: ['c_research']
  };
  const SENSORS = {
    drone: ['c_battery', 'c_cargo', 'c_cargo_full', 'c_at', 'c_damaged', 'c_meteor_warn', 'c_flare', 'c_blocked'],
    rover: ['c_scan', 'c_heading', 'c_found', 'c_battery', 'c_at', 'c_flare'],
    tower: ['c_rocket_alt', 'c_rocket_landed', 'c_rocket_cargo', 'c_blocked'],
    comms: ['c_rocket_wait', 'c_key', 'c_rocket_alt'],
    drill: ['c_buffer', 'c_out_full', 'c_deposit', 'c_hp'],
    base: ['c_silo'], silo: ['c_silo', 'c_out_full'], depot: ['c_silo', 'c_out_full'], solar: ['c_open', 'c_hp', 'c_daylight', 'c_rocket_near', 'c_dust', 'c_flare'], habitat: ['c_temp_in', 'c_temp_out', 'c_cold', 'c_crew', 'c_food'], refinery: ['c_can_make', 'c_blocked', 'c_input', 'c_buffer', 'c_out_full', 'c_hp'],
    sorter: ['c_item', 'c_item_is'], electrolysis: ['c_hp'], greenhouse: ['c_lamp_on', 'c_daylight', 'c_plants', 'c_food', 'c_hp'], lab: ['c_points', 'c_crew', 'c_hp']
  };
  const RADIO = ['c_signal', 'c_wait_signal', 'c_got_signal'];
  const COMMON_SENS = ['c_night', 'c_storm', 'c_storm_warn', 'c_power', 'c_stock'];
  const CTRL = ['sw_forever', 'sw_repeat', 'sw_until', 'sw_if', 'sw_if_else', 'sw_wait', 'sw_stop'];
  const LOGIC = ['sw_compare', 'sw_and', 'sw_not'];
  const VARS = ['sw_set_var', 'sw_change_var', 'sw_var', 'sw_num', 'sw_arith', 'sw_random'];
  const FUNCS = ['sw_def', 'sw_call'];

  let ready = false;
  C.initBlocks = function () {
    if (ready) return; ready = true;
    SW.initBlocks();
    B.defineBlocksWithJsonArray(defs);
  };

  const fakeLevel = { vars: ['x'], world: 'colony' };
  const tb = t => {
    if (t === 'c_heat') return { kind: 'block', type: t, inputs: { V: { shadow: { type: 'sw_num', fields: { N: 100 } } } } };
    if (t === 'sw_compare') return { kind: 'block', type: t, inputs: { B: { shadow: { type: 'sw_num', fields: { N: 20 } } } } };
    if (t === 'sw_wait') return { kind: 'block', type: t, fields: { N: 10 } };
    return SW.toolboxBlock(t, fakeLevel);
  };
  C.toolboxFor = function (kind, col) {
    // Artefakt-Bausteine erst sichtbar, wenn das Artefakt im Spiel ist
    const ART = col && col.artifact && col.artifact.state !== 'sent';
    const artA = { rover: ['c_drive_alien', 'c_grab', 'c_drop'], tower: ['c_load_artifact'] }[kind] || [];
    const artS = { rover: ['c_alien', 'c_at_artifact', 'c_carry'], tower: ['c_artifact_ready'] }[kind] || [];
    const groups = [
      [C.KINDS[kind].name, (ACTIONS[kind] || []).concat(ART ? artA : [], kind === 'rover' && col && col.mode === 'tutorial' ? ['c_drive_sig'] : [])],
      ['Funk', col && col.has('radio') ? RADIO : []],
      ['Text & Schlüssel', kind === 'comms' ? ['sw_foreach', 'sw_letter', 'sw_isletter', 'sw_shift', 'sw_pos', 'sw_write', 'sw_clear', 'sw_outcontains', 'sw_text'] : []],
      ['Steuerung', CTRL],
      ['Sensoren', (SENSORS[kind] || []).concat(ART ? artS : [], COMMON_SENS)],
      ['Bedingungen', LOGIC],
      ['Variablen & Zahlen', VARS],
      ['Eigene Blöcke', FUNCS]
    ];
    // Rubriken: Antippen klappt die Bausteine der Rubrik auf, erneutes Antippen wieder zu
    const COLS = ['#f97316', '#0ea5e9', '#6366f1', '#a855f7', '#14b8a6', '#22c55e', '#eab308', '#ec4899'];
    const contents = [];
    groups.forEach(([label, list], i) => {
      if (!list.length) return;
      const items = [];
      if (label === 'Variablen & Zahlen') items.push({ kind: 'button', text: '＋ neue Variable', callbackKey: 'SW_NEW_VAR' });
      for (const t of list) items.push(tb(t));
      contents.push({ kind: 'category', name: label, colour: COLS[i], cssconfig: { row: 'blocklyToolboxCategory swcat swcat-' + i }, contents: items });
    });
    return { kind: 'categoryToolbox', contents };
  };

  // Block → Ausdruck / Befehl (Erweiterung der Systemwerk-Übersetzung)
  const SENS_ARG = { c_scan: 'R', c_at: 'W', c_stock: 'R', c_input: 'R', c_item_is: 'R', c_got_signal: 'N', c_can_make: 'R', c_silo: 'R' };
  SW.exprHook = function (b) {
    if (/^c_/.test(b.type) && !ACTIONS_ALL.includes(b.type)) {
      let arg = SENS_ARG[b.type] ? b.getFieldValue(SENS_ARG[b.type]) : undefined;
      if (b.type === 'c_got_signal') arg = String(arg || '').trim().toLowerCase();
      return { type: 'sensor', s: b.type, arg };
    }
    return null;
  };
  const ACTIONS_ALL = [].concat(...Object.values(ACTIONS), ['c_signal', 'c_wait_signal']);
  const _a = ACTIONS_ALL;
  SW.nodeHook = function (b, h) {
    const id = b.id;
    switch (b.type) {
      case 'c_fly': case 'c_drive': return { type: b.type, target: b.getFieldValue('T'), id };
      case 'c_drive_dir': return { type: 'c_drive_dir', n: b.getFieldValue('N'), dir: b.getFieldValue('D'), id };
      case 'c_drive_sig': return { type: 'c_drive_dir', n: b.getFieldValue('N'), dir: 'sig_' + b.getFieldValue('R'), id };
      case 'c_turn': return { type: 'c_turn', way: b.getFieldValue('W'), id };
      case 'c_drive_alien': return { type: 'c_drive_alien', n: b.getFieldValue('N'), id };
      case 'c_grab': case 'c_drop': case 'c_load_artifact': return { type: b.type, id };
      case 'c_probe': case 'c_clearance': case 'c_catch': case 'c_arms_open': case 'c_launch': return { type: b.type, id };
      case 'c_unload_rocket': return { type: 'c_unload_rocket', dest: b.getFieldValue('T'), id };
      case 'c_load_rocket': return { type: 'c_load_rocket', res: b.getFieldValue('R'), id };
      case 'c_mine': case 'c_pickup': case 'c_unload': case 'c_charge': case 'c_drill': case 'c_output': case 'c_split': case 'c_grow': case 'c_repair': return { type: b.type, id };
      case 'c_research': return { type: 'c_research', id };
      case 'c_take': case 'c_store_out': return { type: b.type, res: b.getFieldValue('R'), id };
      case 'c_signal': case 'c_wait_signal': return { type: b.type, name: String(b.getFieldValue('N') || '').trim().toLowerCase(), id };
      case 'c_sort': return { type: 'c_sort', way: b.getFieldValue('W'), id };
      case 'c_lamp': return { type: 'c_lamp', on: b.getFieldValue('ON') === 'on', id };
      case 'c_panels': return { type: 'c_panels', state: b.getFieldValue('STATE'), id };
      case 'c_heat': return { type: 'c_heat', args: { value: h.exprFrom(b.getInputTargetBlock('V')) }, id };
      case 'c_process': return { type: 'c_process', recipe: b.getFieldValue('R'), id };
      case 'c_abort_after': return { type: 'c_abort_after', secs: b.getFieldValue('S'), id };
      default: return null;
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
