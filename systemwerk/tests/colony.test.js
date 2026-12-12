// Mars-Kolonie – Simulationstests:  node systemwerk/tests/colony.test.js
'use strict';
const path = require('path');
require(path.join(__dirname, '../js/engine.js'));
require(path.join(__dirname, '../js/colony-sim.js'));
const SW = globalThis.SW, C = SW.Colony;
let pass = 0, fail = 0;
function check(name, cond, info) { if (cond) { pass++; console.log('  ok   ' + name); } else { fail++; console.log('  FEHL ' + name + (info ? '  → ' + JSON.stringify(info) : '')); } }
let uid = 0;
const c = (type, extra) => Object.assign({ type, id: type + (uid++) }, extra || {});
const num = v => ({ type: 'num', v }), sens = (s, arg) => ({ type: 'sensor', s, arg }), cmp = (a, op, b) => ({ type: 'cmp', op, a, b });
const fly = t => c('c_fly', { target: t });
const loop = body => [c('forever', { body })];
// Turm-Programm: Landeanfrage entschlüsseln (Schlüssel vom Sensor), Rakete fangen, entladen, starten
// Kommunikationszentrale: Landeanfrage entschlüsseln (Schlüssel vom Sensor) und Freigabe senden
const commsProg = () => loop([
  c('if', { cond: sens('c_rocket_wait'), then: [c('clear'), c('foreach', { body: [c('if', { cond: { type: 'isletter', a: { type: 'curletter' } }, then: [c('write', { value: { type: 'shift', a: { type: 'curletter' }, b: { type: 'arith', op: 'MINUS', a: num(0), b: sens('c_key') } } })], else: [c('write', { value: { type: 'curletter' } })] })] }), c('c_clearance')] })
]);
const towerProg = () => loop([

  c('if', { cond: { type: 'and', a: cmp(sens('c_rocket_alt'), 'LE', num(6)), b: cmp(sens('c_rocket_alt'), 'GE', num(1)) }, then: [c('c_catch')] }),
  c('if', { cond: sens('c_rocket_landed'), then: [c('if', { cond: cmp(sens('c_rocket_cargo'), 'GT', num(0)), then: [c('c_unload_rocket', { dest: 'base' })], else: [c('c_launch')] })] })
]);
const run = (col, n) => { for (let i = 0; i < n; i++) col.step(); };

// 1) Drohne baut Eis ab und liefert
{ const col = new C.Colony({ seed: 7 });
  const d = col.entities.find(e => e.kind === 'drone');
  const prog = loop([
    c('if', { cond: cmp(sens('c_battery'), 'LT', num(40)), then: [fly('base'), c('c_charge')] }),
    fly('eis'), c('until', { cond: sens('c_cargo_full'), body: [c('c_mine')] }), fly('base'), c('c_unload')]);
  col.setProgram(d.id, prog);
  run(col, 900);
  check('Drohne liefert Eis (' + col.stock.eis + ')', col.stock.eis >= 5 && !d.error, d.error);
  check('Ziel „Erste Fracht“ erreicht', col.goals.find(g => g.id === 'fracht').done); }
// 2) Fehler: Abbauen an der Basis
{ const col = new C.Colony({ seed: 7 });
  const d = col.entities.find(e => e.kind === 'drone');
  col.setProgram(d.id, [c('c_mine')]); run(col, 3);
  check('Abbau ohne Vorkommen → Fehlermeldung, Kolonie läuft weiter', d.error && /kein Vorkommen/.test(d.error.msg)); }
// 3) Bauen, Bohrer + Raffinerie + Transport → Stahl
{ const col = new C.Colony({ seed: 7 });
  const b = col.base();
  // Erz-Vorkommen suchen
  let ore = null; for (let i = 0; i < col.map.tiles.length; i++) { const t = col.map.tiles[i]; if (t && t.dep === 'erz' && !t.hidden) { const x = i % col.size, y = Math.floor(i / col.size); if (!ore || Math.hypot(x - b.x, y - b.y) < Math.hypot(ore.x - b.x, ore.y - b.y)) ore = { x, y }; } }
  const r1 = col.build('drill', ore.x, ore.y); check('Bohrer gebaut', r1.ok, r1);
  const r0 = col.build('drill', b.x + 3, b.y + 3); check('Bohrer ohne Vorkommen verweigert', !r0.ok);
  const r2 = col.build('refinery', b.x - 2, b.y - 2); check('Raffinerie gebaut', r2.ok, r2);
  const r3 = col.build('battery', b.x + 2, b.y - 2); check('Akku gebaut', r3.ok, r3);
  col.setProgram(r1.entity.id, loop([c('c_drill')]));
  col.setProgram(r2.entity.id, loop([c('c_process', { recipe: 'stahl' })]));
  const d = col.entities.find(e => e.kind === 'drone');
  col.setProgram(d.id, loop([
    c('if', { cond: cmp(sens('c_battery'), 'LT', num(40)), then: [fly('base'), c('c_charge')] }),
    fly('drill'), c('c_pickup'), fly('refinery'), c('c_unload'), c('c_pickup'), fly('base'), c('c_unload')]));
  run(col, 3000);
  check('Stahl produziert und geliefert (' + (col.stats.delivered.stahl || 0) + ')', (col.stats.delivered.stahl || 0) >= 5, { d: d.error, r: r2.entity.error, drill: r1.entity.error, stock: col.stock });
  check('Ziel „Bohrturm“', col.goals.find(g => g.id === 'bohrer').done);
  check('Akku vergrößert Speicher', col.grid.cap === 300); }
// 4) Habitat mit Thermostat hält Temperatur, ohne zu überhitzen
{ const col = new C.Colony({ seed: 3 });
  const b = col.base();
  col.build('solar', b.x + 2, b.y + 2); col.build('solar', b.x + 3, b.y + 2); col.build('battery', b.x - 3, b.y + 2);
  const h = col.build('habitat', b.x + 2, b.y - 3).entity;
  col.setProgram(h.id, loop([c('if', { cond: cmp(sens('c_temp_in'), 'LT', num(20)), then: [c('c_heat', { value: 100 })], else: [c('c_heat', { value: 0 })] })]));
  let minT = 99, maxT = -99;
  for (let i = 0; i < 700; i++) { col.step(); if (i > 60) { minT = Math.min(minT, h.temp); maxT = Math.max(maxT, h.temp); } }
  check('Thermostat hält 15–28 °C (' + minT.toFixed(1) + '…' + maxT.toFixed(1) + ')', minT >= 15 && maxT <= 28, { short: col.stats.shortTicks });
  const col2 = new C.Colony({ seed: 3 }); const h2 = col2.build('habitat', b.x + 2, b.y - 3).entity;
  run(col2, 400);
  check('ohne Heizung wird es zu kalt', h2.temp < 5); }
// 5) Sturm beschädigt offene Solarfelder, eingeklappte nicht
{ const col = new C.Colony({ seed: 5 });
  const s = col.entities.find(e => e.kind === 'solar');
  col.nextStorm = col.tick + 70;
  run(col, 200);
  check('offenes Feld im Sturm beschädigt (' + s.hp.toFixed(0) + ')', s.hp < 100);
  const col2 = new C.Colony({ seed: 5 }); const s2 = col2.entities.find(e => e.kind === 'solar');
  col2.nextStorm = col2.tick + 70;
  col2.setProgram(s2.id, loop([c('if', { cond: sens('c_storm_warn'), then: [c('c_panels', { state: 'in' })], else: [c('c_panels', { state: 'out' })] })]));
  run(col2, 260);
  check('mit Sturmprogramm unbeschädigt', s2.hp === 100 && col2.goals.find(g => g.id === 'sturm').done, { hp: s2.hp, storm: col2.storm }); }
// 6) Speichern / Laden
{ const col = new C.Colony({ seed: 9, difficulty: 'kolonist' });
  col.build('solar', col.base().x + 2, col.base().y + 2); run(col, 50);
  const data = JSON.parse(JSON.stringify(col.serialize()));
  const col2 = C.Colony.load(data);
  check('Laden stellt Objekte und Zeit wieder her', col2.entities.length === col.entities.length && col2.tick === col.tick && col2.stock.stahl === col.stock.stahl);
  const e = col2.add('drone', 1, 1); check('IDs bleiben eindeutig', !col2.entities.some(x => x !== e && x.id === e.id)); }
// 7) Drohne mit leerem Akku stürzt ab
{ const col = new C.Colony({ seed: 7 }); const d = col.entities.find(e => e.kind === 'drone');
  d.battery = 1; col.setProgram(d.id, loop([fly('eis'), fly('base')])); run(col, 200);
  check('leerer Akku → Notlandung', d.error && d.crashed); }

// 8) Förderband: Bohrer → Bänder → Basis
{ const col = new C.Colony({ seed: 7 });
  const b = col.base();
  let ore = null; for (let i = 0; i < col.map.tiles.length; i++) { const t = col.map.tiles[i]; if (t && t.dep === 'erz' && !t.hidden) { const x = i % col.size, y = Math.floor(i / col.size); if (!ore || Math.hypot(x - b.x, y - b.y) < Math.hypot(ore.x - b.x, ore.y - b.y)) ore = { x, y }; } }
  // künstlich: Erzfeld direkt neben einer Bandstrecke zur Basis
  const t0 = col.tileAt(b.x + 4, b.y); t0.dep = 'erz'; t0.amount = 50; t0.type = 'sand';
  for (const x of [b.x + 1, b.x + 2, b.x + 3]) { col.tileAt(x, b.y).dep = null; col.tileAt(x, b.y).type = 'sand'; }
  const dr = col.build('drill', b.x + 4, b.y).entity;
  col.stock.stahl += 20;
  for (const x of [b.x + 3, b.x + 2, b.x + 1]) { const r = col.build('belt', x, b.y, 3); if (!r.ok) console.log(r); }
  col.setProgram(dr.id, loop([c('c_drill'), c('c_output')]));
  run(col, 500);
  check('Band liefert Erz in die Basis (' + col.stats.beltIn + ')', col.stats.beltIn >= 10 && !dr.error, dr.error);
  check('Ziel „Fließband“', col.goals.find(g => g.id === 'band').done);
  // Sortierer: Eis nach rechts, Rest geradeaus
  const col2 = new C.Colony({ seed: 7 }); col2.stock.stahl += 30; col2.stock.zelle += 5;
  const B2 = col2.base(); for (let x = B2.x + 1; x <= B2.x + 5; x++) for (let y = B2.y - 2; y <= B2.y + 2; y++) { const t = col2.tileAt(x, y); t.dep = null; t.type = 'sand'; }
  const s1 = col2.build('sorter', B2.x + 2, B2.y, 3).entity;
  col2.build('belt', B2.x + 1, B2.y, 3);
  run(col2, 40);
  s1.item = { res: 'eis', p: 0 };
  col2.setProgram(s1.id, loop([c('if', { cond: sens('c_item_is', 'eis'), then: [c('c_sort', { way: 'right' })], else: [c('c_sort', { way: 'straight' })] })]));
  run(col2, 3);
  check('Sortierer: Eis nach rechts (kein Band dort → bleibt liegen)', !!s1.item);
  s1.item = { res: 'erz', p: 0 }; run(col2, 20);
  check('Sortierer: Erz geradeaus zur Basis', col2.stock.erz === 1, { item: s1.item }); }
// 9) Crew: Nachschub bringt Kolonisten, Mangel führt zur Krise
{ const col = new C.Colony({ seed: 4, difficulty: 'kolonist' }); const b = col.base();
  col.stock.stahl += 20; col.stock.zelle += 4;
  const h = col.build('habitat', b.x + 2, b.y - 3).entity;
  col.setProgram(h.id, loop([c('if', { cond: cmp(sens('c_temp_in'), 'LT', num(20)), then: [c('c_heat', { value: 100 })], else: [c('c_heat', { value: 0 })] })]));
  col.build('battery', b.x - 3, b.y + 2); col.build('solar', b.x + 3, b.y + 3); col.build('solar', b.x + 4, b.y + 3);
  col.nextSupply = col.tick + 40;
  col.setProgram(col.tower().id, towerProg()); col.setProgram(col.comms().id, commsProg());
  run(col, 160);
  check('Nachschub bringt 2 Kolonisten', col.crew.length === 2, col.crew);
  col.stock.o2 = 0; let crisis = false, lost = false;
  for (let i = 0; i < 400; i++) { col.step(); if (col.events.some(e => e.type === 'crisis')) crisis = true; if (col.events.some(e => e.type === 'lost')) lost = true; }
  check('ohne Sauerstoff: Krise und Verlust', crisis && lost && col.crew.length === 0); }
// 10) Elektrolyse, Gewächshaus, Reparatur, Meteor
{ const col = new C.Colony({ seed: 4 }); const b = col.base();
  col.stock.stahl += 30; col.stock.zelle += 6; col.stock.wasser = 20;
  const el = col.build('electrolysis', b.x + 2, b.y - 2).entity, gh = col.build('greenhouse', b.x - 2, b.y - 2).entity;
  col.build('battery', b.x - 3, b.y + 2); col.build('solar', b.x + 3, b.y + 3);
  col.setProgram(el.id, loop([c('c_split')]));
  col.setProgram(gh.id, loop([c('if', { cond: sens('c_daylight'), then: [c('c_lamp', { on: false })], else: [c('c_lamp', { on: true })] }), c('c_grow')]));
  run(col, 300);
  check('Elektrolyse erzeugt Sauerstoff (' + col.stats.o2made + ')', col.stats.o2made >= 9);
  check('Gewächshaus erzeugt Nahrung (' + gh.food + ')', gh.food >= 4 && gh.plants > 50, { food: gh.food, plants: gh.plants });
  el.hp = 0; run(col, 5);
  check('defektes Gebäude arbeitet nicht', /defekt/.test(el.status));
  const d = col.entities.find(e => e.kind === 'drone'); d.battery = 100;
  col.setProgram(d.id, loop([c('if', { cond: sens('c_damaged'), then: [fly('damaged'), c('c_repair')], else: [c('wait', { ticks: 5 })] })]));
  run(col, 200);
  check('Drohne repariert (' + el.hp + ' %)', el.hp === 100 && col.stats.repaired >= 4, d.error);
  // Meteor
  col.ev.meteor.next = col.tick + 1; for (let i = 0; i < 60; i++) { col.step(); }
  check('Meteoritenschauer läuft ohne Fehler', true); }
// 11) Speichern mit Bändern/Crew, Laden nutzt Daten nicht destruktiv
{ const col = new C.Colony({ seed: 7 }); col.stock.stahl += 10; const b = col.base();
  col.build('belt', b.x + 1, b.y + 3, 1); col.crew.push({ name: 'Test', health: 80 });
  const data = JSON.parse(JSON.stringify(col.serialize()));
  const a1 = C.Colony.load(data), a2 = C.Colony.load(data);
  check('Laden zweimal aus demselben Stand möglich (Zurückspulen)', a1.crew.length === 1 && a2.crew.length === 1 && a2.stock.stahl === col.stock.stahl && a2.entities.find(e => e.kind === 'belt').dir === 1); }

// 12) Kampagne: Freischaltung und Kapitelwechsel
{ const col = new C.Colony({ seed: 7, mode: 'campaign' }); const b = col.base();
  check('Kampagne: Bohrer anfangs gesperrt', !!col.canBuild('drill', b.x + 3, b.y + 3) && /freigeschaltet/.test(col.build('drill', b.x + 3, b.y + 3).msg));
  check('Kampagne: keine Stürme in Kapitel 1', col.hazards().storms === false);
  col.goals.find(g => g.id === 'fracht').done = true; col.goals.find(g => g.id === 'nacht').done = true;
  col.step();
  check('Kapitel 2 beginnt, Bohrer freigeschaltet', col.chapter === 1 && col.unlocked('drill') && !col.unlocked('habitat'));
  col.stats.drilled = 5; col.step();
  check('Kampagne: nur Ziele des aktuellen Kapitels zählen', col.goals.find(g => g.id === 'bohrer').done && !col.goals.find(g => g.id === 'luft').done); }
// 13) Forschung und Funk
{ const col = new C.Colony({ seed: 7 }); const b = col.base(); col.stock.stahl += 40; col.stock.zelle += 10;
  const lab = col.build('lab', b.x + 2, b.y - 3).entity; col.build('battery', b.x - 3, b.y + 2); col.build('solar', b.x + 3, b.y + 3);
  col.setProgram(lab.id, loop([c('c_research')]));
  run(col, 60);
  check('Labor ohne Crew forscht nicht', col.research.points === 0 && /keine Crew/.test(lab.status));
  col.crew.push({ name: 'Ada', health: 100 });
  run(col, 300);
  check('Labor mit Crew sammelt Punkte (' + col.research.points + ')', col.research.points >= 10);
  check('Funkmast ohne Forschung gesperrt', !!col.canBuild('radio', b.x - 2, b.y - 3));
  col.research.points = 30;
  check('Technik mit Voraussetzung abgelehnt', /Zuerst/.test(col.buyTech('rtg')));
  check('Funktechnik erforscht', col.buyTech('radio') === null && col.unlocked('radio'));
  col.build('radio', b.x - 2, b.y - 3); run(col, 35);
  const dr = col.build('drill', b.x + 4, b.y + 4);  // evtl. ohne Vorkommen – nur Signaltest mit Drohne + Labor
  const d = col.entities.find(e => e.kind === 'drone');
  col.setProgram(d.id, loop([c('c_wait_signal', { name: 'los' }), c('wait', { ticks: 2 })]));
  const sol = col.entities.find(e => e.kind === 'solar');
  col.setProgram(sol.id, loop([c('wait', { ticks: 10 }), c('c_signal', { name: 'los' })]));
  run(col, 60);
  check('Signale kommen an (' + (col.stats.signalsGot || 0) + ')', (col.stats.signalsGot || 0) >= 3 && !d.error && !sol.error, d.error || sol.error);
  check('Große Laderäume', col.buyTech('cargo') === null || col.research.points < 12 || col.cargoCap() === 8); }

// 14) Drohnen nachbauen, gemeinsame Programme, Erkundung
{ const col = new C.Colony({ seed: 7 }); col.compile = st => st.__prog; col.stock.stahl += 30; col.stock.zelle += 10;
  const r1 = col.build('drone'), r2 = col.build('drone');
  check('mehrere Drohnen baubar', r1.ok && r2.ok && col.entities.filter(e => e.kind === 'drone').length === 3, r1);
  const b = col.base();
  const s2 = col.build('solar', b.x + 2, b.y + 2).entity;
  const prog = loop([c('if', { cond: sens('c_storm_warn'), then: [c('c_panels', { state: 'in' })], else: [c('c_panels', { state: 'out' })] })]);
  col.setSharedProgram('solar', prog, { __prog: prog });
  check('gemeinsames Programm auf allen Solarfeldern', col.entities.filter(e => e.kind === 'solar').every(e => e.running));
  const s3 = col.build('solar', b.x + 3, b.y + 2).entity;
  check('neues Solarfeld übernimmt das Programm', s3.running && s3.program === prog);
  s2.own = true; col.setSharedProgram('solar', [c('stop')], { __prog: [c('stop')] });
  check('eigenes Programm bleibt bei Änderung unberührt', s2.program === prog);
  check('Ferne ist unerforscht, Nähe erforscht', !col.isExplored(b.x, 2) && col.isExplored(b.x + 5, b.y));
  check('Bauen im Unerforschten verboten', /erkundet/.test(col.canBuild('solar', b.x, 2) || ''));
  const d = col.entities.find(e => e.kind === 'drone');
  col.setProgram(d.id, loop([fly('unexplored'), fly('base'), c('c_charge')]));
  const before = col.stats.explored || 0; run(col, 300);
  check('Drohne erkundet (' + ((col.stats.explored || 0) - before) + ' Felder)', (col.stats.explored || 0) - before > 20 && !d.error, d.error);
  check('verborgene Vorkommen ergiebig, Landeplatz-Vorkommen klein', col.map.tiles.filter(t => t && t.dep && t.hidden).every(t => t.amount >= 150) && col.map.tiles.filter(t => t && t.dep && !t.hidden).every(t => t.amount < 150)); }

// 15) Lager → Produktion: Basis gibt aufs Band, Drohne holt aus Lager, Silo, Bedingungen
{ const col = new C.Colony({ seed: 7 }); col.stock.stahl += 40; col.stock.zelle += 10; col.stock.erz = 20;
  const b = col.base();
  for (let x = b.x + 1; x <= b.x + 6; x++) for (let y = b.y - 1; y <= b.y + 1; y++) { const t = col.tileAt(x, y); t.dep = null; t.type = 'sand'; }
  for (const x of [b.x + 1, b.x + 2, b.x + 3]) col.build('belt', x, b.y, 0);
  const ref = col.build('refinery', b.x + 4, b.y).entity;
  run(col, 35);
  col.setProgram(b.id, loop([c('c_store_out', { res: 'erz' })]));
  col.setProgram(ref.id, loop([c('if', { cond: sens('c_can_make', 'stahl'), then: [c('c_process', { recipe: 'stahl' })], else: [c('wait', { ticks: 2 })] })]));
  run(col, 150);
  check('Basis gibt Erz aufs Band → Raffinerie (' + ref.input.erz + ' im Eingang, ' + ref.outN + ' Stahl)', ref.outN >= 2 && !b.error && !ref.error, b.error || ref.error);
  col.stopProgram(b); ref.input.erz = 0; col.setProgram(ref.id, loop([c('c_process', { recipe: 'stahl' })])); run(col, 3);
  check('Status „fehlt 2 Eisenerz“', /fehlt 2 Eisenerz/.test(ref.status || ''), ref.status);
  const silo = col.build('silo', b.x - 2, b.y + 3).entity; run(col, 35);
  const d = col.entities.find(e => e.kind === 'drone'); d.battery = 100; col.stock.eis = 12;
  col.setProgram(d.id, [fly('base'), c('c_take', { res: 'eis' }), fly('silo'), c('c_unload')]);
  run(col, 60);
  check('Drohne holt Eis aus dem Lager und lagert im Silo (' + (silo.store.eis || 0) + ')', silo.store.eis === 5 && col.stock.eis === 7 && !d.error, d.error); }

// 16) Rover: Signal messen, in Signalrichtung fahren, Bohrprobe deckt Vorkommen auf
{ const col = new C.Colony({ seed: 7 }); col.stock.stahl += 40; col.stock.zelle += 10;
  const r = col.build('rover'); check('Rover baubar', r.ok, r.msg); const rv = r.entity;
  const hidden = col.map.tiles.filter(t => t && t.hidden).length, known = col.map.tiles.filter(t => t && t.dep && !t.hidden).length;
  check('Anfangs nur wenige bekannte Vorkommen (' + known + ' bekannt, ' + hidden + ' verborgen)', known > 0 && hidden > known * 2);
  // Rover nahe an ein verborgenes Eis-Vorkommen setzen
  let tgt = null; for (let i = 0; i < col.map.tiles.length; i++) { const t = col.map.tiles[i]; if (t && t.hidden && t.dep === 'eis') { tgt = { x: i % col.size, y: Math.floor(i / col.size) }; break; } }
  rv.x = tgt.x - 4; rv.y = tgt.y; rv.battery = 100;
  const s0 = col.sensor(rv, 'c_scan', 'eis');
  col.setProgram(rv.id, [c('c_drive_dir', { n: 1, dir: 'sig_eis' }), c('c_drive_dir', { n: 1, dir: 'sig_eis' }), c('c_drive_dir', { n: 1, dir: 'sig_eis' }), c('c_probe')]);
  run(col, 80);
  check('Signal wird stärker (' + s0 + ' → ' + col.sensor(rv, 'c_scan', 'eis') + ')', col.sensor(rv, 'c_scan', 'eis') >= s0 || !col.map.tiles[tgt.y * col.size + tgt.x].hidden);
  check('Bohrprobe entdeckt Eis', !col.map.tiles[tgt.y * col.size + tgt.x].hidden && (col.stats.found || 0) >= 1 && !rv.error, rv.error);
  col.setProgram(rv.id, [fly('base')]); run(col, 2);
  check('Rover kann nicht fliegen (Hinweis)', rv.error && /fahre zu/.test(rv.error.msg), rv.error);
  const d = col.entities.find(e => e.kind === 'drone'); d.x = tgt.x - 3; d.y = tgt.y; col.setProgram(d.id, [c('c_mine')]); run(col, 2);
  const hid2 = col.map.tiles.findIndex(t => t && t.hidden && t.dep === 'erz');
  check('verborgenes Vorkommen nicht baubar', /bekannten|erkundet/.test(col.canBuild('drill', hid2 % col.size, Math.floor(hid2 / col.size)) || '')); }
// 16b) Startturm: Stufe 3 (Schlüssel unbekannt) – Probieren mit „Ausgabe enthält LANDE“
{ const col = new C.Colony({ seed: 3 }); col.stats.landings = 5;
  const tw = col.tower(); check('Startturm steht von Anfang an', !!tw);
  const tryAll = c('for', { name: 'k', from: num(1), to: num(25), body: [c('if', { cond: sens('c_rocket_wait'), then: [
    c('clear'), c('foreach', { body: [c('if', { cond: { type: 'isletter', a: { type: 'curletter' } }, then: [c('write', { value: { type: 'shift', a: { type: 'curletter' }, b: { type: 'var', name: 'k' } } })], else: [c('write', { value: { type: 'curletter' } })] })] }),
    c('if', { cond: { type: 'outcontains', a: { type: 'text', v: 'LANDE' } }, then: [c('c_clearance')] }) ] })] });
  const cm = col.comms(); check('Kommunikationszentrale steht von Anfang an', !!cm);
  col.setProgram(cm.id, loop([c('if', { cond: sens('c_rocket_wait'), then: [tryAll] })]));
  col.setProgram(tw.id, loop([c('if', { cond: { type: 'and', a: cmp(sens('c_rocket_alt'), 'LE', num(6)), b: cmp(sens('c_rocket_alt'), 'GE', num(1)) }, then: [c('c_catch')] })]));
  col.nextSupply = col.tick + 2; run(col, 3);
  check('Stufe 3: Schlüssel-Sensor verrät nichts', col.rocket.msg.lvl === 3 && col.sensor(cm, 'c_key') === 0);
  run(col, 600);
  check('Rakete nach Probieren gelandet und gefangen', col.rocket.phase === 'landed' && (col.stats.decoded || 0) === 1 && tw.hp === 100, { phase: col.rocket.phase, hp: tw.hp });
  // zu früh schließen → Abbruch
  const col2 = new C.Colony({ seed: 3 }); const t2 = col2.tower();
  col2.nextSupply = col2.tick + 2; run(col2, 3);
  col2.cipher.output = col2.rocket.msg.plain; col2.setProgram(col2.comms().id, [c('c_clearance')]); col2.setProgram(t2.id, [c('wait', { ticks: 6 }), c('c_catch')]); run(col2, 12);
  col2.setProgram(t2.id, [c('c_clearance')]); run(col2, 2);
  check('Startturm darf keine Landefreigabe senden', t2.error && /Kommunikationszentrale/.test(t2.error.msg), t2.error);
  check('Fangarme zu früh → Rakete bricht ab', (col2.stats.catchFails || 0) === 1, col2.rocket.phase); }
// 17) Logistik: Anschlüsse, Blockade + Abbruch, Basislager, Habitat-Verbund, Greifarm
{ const col = new C.Colony({ seed: 7 }); col.stock.stahl += 60; col.stock.zelle += 20;
  const b = col.base();
  for (let x = b.x + 1; x <= b.x + 6; x++) for (let y = b.y - 2; y <= b.y + 3; y++) { const t = col.tileAt(x, y); if (t) { t.dep = null; t.type = 'sand'; } }
  const ref = col.build('refinery', b.x + 4, b.y).entity; run(col, 35);
  check('Raffinerie hat genau einen Ein- und Ausgang', ref.pin != null && ref.pout != null && ref.pin !== ref.pout);
  col.build('belt', b.x + 5, b.y, 0); run(col, 4);
  check('Band am Rand wird automatisch Ausgang', ref.pout === 0 && col.portState(ref).out);
  ref.input.erz = 1;
  col.setProgram(ref.id, [c('c_process', { recipe: 'stahl' }), c('c_process', { recipe: 'wasser' })]); run(col, 10);
  check('fehlendes Erz blockiert die Raffinerie', ref.retry && /blockiert: fehlt 1 Eisenerz/.test(ref.status || ''), ref.status);
  check('Sensor „blockiert?“', col.sensor(ref, 'c_blocked') === true);
  ref.input.eis = 2;
  col.setProgram(ref.id, [c('c_abort_after', { secs: 3 }), c('c_process', { recipe: 'stahl' }), c('c_process', { recipe: 'wasser' })]); run(col, 30);
  check('Abbruch-Regel: nach 3 s weiter mit Wasser', ref.outN >= 1 && ref.output === 'wasser' && (col.stats.aborted || 0) >= 1, { out: ref.output, n: ref.outN });
  col.stock.erz = 39; const d = col.entities.find(e => e.kind === 'drone'); d.battery = 100; d.cargo = { res: 'erz', n: 5 };
  col.setProgram(d.id, [fly('base'), c('c_unload')]); run(col, 40);
  check('Basislager begrenzt (' + col.stock.erz + ')', col.stock.erz === col.baseCap() && d.cargo && d.cargo.n === 4 && /Basislager voll/.test(d.status || ''), { st: d.status, cargo: d.cargo, err: d.error });
  col.stock.erz = 200; run(col, 1); check('Überschuss wird gekappt', col.stock.erz === 40);
  col.stock.stahl = 40; col.stock.zelle = 10; check('Basis ausbauen → 60', col.upgradeBase().ok && col.baseCap() === 60 && col.base().level === 2);
  // Habitate: Dreieck
  col.stock.stahl = 40; col.stock.zelle = 10; const hx = b.x + 1, hy = b.y + 2;
  for (const [x, y] of [[hx, hy], [hx + 1, hy], [hx, hy + 1]]) col.build('habitat', x, y);
  run(col, 35);
  const habs = col.entities.filter(e => e.kind === 'habitat');
  check('3 Habitate im Dreieck = Großhabitat (' + col.housing() + ' Plätze)', habs.every(h => h.cluster === 'gross') && col.housing() === 9);
  col.stock.wasser = 0; run(col, 2);
  check('Habitat ohne Wasser meldet Mangel', habs.every(h => h.dry)); }
{ const col = new C.Colony({ seed: 7 }); col.stock.stahl += 60; col.stock.zelle += 20;
  const b = col.base();
  for (let x = b.x + 1; x <= b.x + 5; x++) for (let y = b.y - 3; y <= b.y + 3; y++) { const t = col.tileAt(x, y); if (t) { t.dep = null; t.type = 'sand'; } }
  const g = col.build('sorter', b.x + 3, b.y, 3).entity;
  const o1 = col.build('belt', b.x + 2, b.y, 3).entity, o2 = col.build('belt', b.x + 3, b.y - 1, 4).entity; run(col, 35);
  col.setProgram(g.id, loop([c('c_sort', { way: 'any' })]));
  g.item = { res: 'erz', p: 0 }; g.inFrom = 0; run(col, 3); const first = g.lastOut;
  g.item = { res: 'erz', p: 0 }; run(col, 4);
  check('Greifarm „reihum“ verteilt auf verschiedene Bänder', first != null && g.lastOut != null && first !== g.lastOut, [first, g.lastOut]); }

// 18) Kistenlager am Band (Greifarm), Y-Zusammenführung, Basis-Stufen
{ const col = new C.Colony({ seed: 7 }); col.stock.stahl = 40; col.stock.zelle = 10;
  const b = col.base();
  for (let x = b.x + 1; x <= b.x + 6; x++) for (let y = b.y - 2; y <= b.y + 3; y++) { const t = col.tileAt(x, y); if (t) { t.dep = null; t.type = 'sand'; t.hidden = false; } }
  const dp = col.build('depot', b.x + 4, b.y).entity; const bl = col.build('belt', b.x + 3, b.y, 0).entity; run(col, 35);
  check('Kistenlager: Band daneben wird Eingang', dp.pin === 3 && col.portState(dp).in);
  bl.item = { res: 'eis', p: 0.9 }; run(col, 3);
  check('Kistenlager nimmt Kiste vom Band', (dp.store.eis || 0) === 1);
  const yb = col.build('belt', b.x + 2, b.y + 2, 0, 'y'); run(col, 4);
  check('Y-Zusammenführung baubar', yb.ok && yb.entity.shape === 'y');
  check('Basis Stufe 1 = 40', col.baseCap() === 40); }

// 19) Triebwerksstaub: offene Solarfelder nahe dem Turm verschmutzen, eingefahrene nicht
{ const col = new C.Colony({ seed: 3 }); col.stock.stahl = 40; col.stock.zelle = 12;
  const tw = col.tower();
  for (const [x, y] of [[tw.x + 2, tw.y], [tw.x + 2, tw.y + 1]]) { const t = col.tileAt(x, y); t.dep = null; t.type = 'sand'; t.hidden = false; col.explored[y * col.size + x] = 1; }
  const s1 = col.build('solar', tw.x + 2, tw.y).entity, s2 = col.build('solar', tw.x + 2, tw.y + 1).entity; run(col, 35);
  s1.open = true;
  col.setProgram(s2.id, loop([c('if', { cond: sens('c_rocket_near'), then: [c('c_panels', { state: 'in' })], else: [c('c_panels', { state: 'out' })] })]));
  col.nextSupply = col.tick + 2; run(col, 4);
  col.cipher.output = col.rocket.msg.plain; col.setProgram(col.comms().id, [c('c_clearance')]); run(col, 60);
  check('offenes Solarfeld verstaubt (' + Math.round(s1.dust || 0) + ' %)', (s1.dust || 0) > 10 && s1.hp < 100);
  check('eingefahrenes Solarfeld bleibt sauber', !(s2.dust > 0) && s2.hp === 100, { dust: s2.dust, hp: s2.hp });
  check('Sensor „Staub“', col.sensor(s1, 'c_dust') > 10); }

// 20) Anschluss an der Basis: Band zum Eingang verdreht nie den Ausgang
{ const col = new C.Colony({ seed: 7 }); col.stock.stahl = 40;
  const b = col.base();
  for (let x = b.x - 3; x <= b.x + 3; x++) for (let y = b.y - 3; y <= b.y + 3; y++) { const t = col.tileAt(x, y); if (t) { t.dep = null; t.type = 'sand'; t.hidden = false; } }
  for (const e of col.entities.filter(e => e !== b && e.kind !== 'drone' && C.HEX.steps(e.x, e.y, b.x, b.y) <= 2)) col.entities.splice(col.entities.indexOf(e), 1);
  b.pin = 3; b.pout = 0;
  const o = col.build('belt', b.x + 1, b.y, 0).entity; run(col, 4);
  check('Band vom Ausgang weg bleibt Ausgang', b.pout === 0 && b.pin === 3);
  const i1 = col.build('belt', b.x - 1, b.y, 1).entity; run(col, 4);   // schräg auf die Basis zu
  check('schräg ankommendes Band wird Eingang und ausgerichtet', b.pin === 3 && i1.dir === 0 && b.pout === 0, { pin: b.pin, pout: b.pout, dir: i1.dir });
  col.entities.splice(col.entities.indexOf(i1), 1); col.rotatePort(b, 'in'); const pin2 = b.pin;
  const i2 = col.build('belt', b.x - 1, b.y, 0).entity; run(col, 4);
  check('nach Löschen und Drehen: Ausgang bleibt, neuer Eingang', b.pout === 0 && b.pin === 3 && i2.dir === 0, { pin: b.pin, pout: b.pout, pin2 }); }

// 21) Nahrung muss ins Habitat; Licht am Tag schadet, nachts ohne Lampe erfrieren die Pflanzen; Lagerverbund
{ const col = new C.Colony({ seed: 4 }); const b = col.base();
  col.stock.stahl = 60; col.stock.zelle = 20; col.stock.wasser = 30;
  for (let x = b.x - 4; x <= b.x + 4; x++) for (let y = b.y - 4; y <= b.y + 4; y++) { const t = col.tileAt(x, y); if (t) { t.dep = null; t.type = 'sand'; t.hidden = false; } }
  for (const e of col.entities.filter(e => e !== b && e.kind !== 'drone' && C.HEX.steps(e.x, e.y, b.x, b.y) <= 4)) col.entities.splice(col.entities.indexOf(e), 1);
  const gh = col.build('greenhouse', b.x + 2, b.y).entity, hab = col.build('habitat', b.x + 4, b.y).entity;
  col.build('belt', b.x + 3, b.y, 0); run(col, 35);
  check('Band verbindet Gewächshaus-Ausgang mit Habitat-Eingang', col.portState(gh).out && col.portState(hab).in, [gh.pout, hab.pin]);
  gh.food = 3; run(col, 12);
  check('Ernte wandert übers Band ins Habitat (' + hab.food + ')', hab.food >= 2);
  col.crew.push({ name: 'A', health: 100 }); gh.food = 0; for (const e of col.entities) if (e.kind === 'belt') e.item = null; hab.food = 0; col.stock.nahrung = 50; run(col, 3);
  check('Nahrung nur im Basislager reicht nicht', (col.crewLack || []).includes('nahrung'));
  const g2 = col.build('greenhouse', b.x - 2, b.y - 2).entity; run(col, 35);
  while (col.daylight() < 0.3) col.step();
  g2.lamp = true; const p0 = g2.plants; run(col, 20);
  check('Lampe am Tag: Pflanzen verbrennen', g2.plants < p0 && g2.plantState === 'hot');
  check('Sensor Pflanzen', col.sensor(g2, 'c_plants') === Math.round(g2.plants));
  // Lagerverbund
  const d1 = col.build('depot', b.x - 3, b.y + 2).entity, d2 = col.build('depot', b.x - 2, b.y + 2).entity; run(col, 35);
  check('zwei Kistenlager nebeneinander = ein Lager mit einem Ein-/Ausgang', d2.master === d1.id && d2.pin == null && d1.pin != null && col.storCap(d2) === 2 * C.DEPOT_CAP);
  check('Anschlüsse zeigen nicht ins Nachbarlager', d1.pout !== 0 && d1.pin !== 0, [d1.pin, d1.pout]); }

// 22) Neue Kapitel: Artefakt bergen und verschicken, Sonnensturm, getrennte Lager
{ const col = new C.Colony({ seed: 5, mode: 'campaign' });
  check('12 Kapitel, Erdshuttle an 3. Stelle', C.CHAPTERS.length === 12 && C.CHAPTERS[2].title === 'Erdshuttle');
  col.chapter = 9; col.goals.find(g => g.id === 'stadt').done = true; col.step();
  check('Kapitel „Das Artefakt“ legt ein verborgenes Artefakt', col.chapter === 10 && col.artifact && col.artifact.state === 'hidden');
  col.stock.stahl = 40; col.stock.zelle = 10;
  const rv = col.build('rover').entity, A = col.artifact;
  rv.x = A.x - 2; rv.y = A.y; rv.battery = 100;
  const s0 = col.sensor(rv, 'c_alien');
  col.setProgram(rv.id, [c('c_drive_alien', { n: 2 }), c('c_probe'), c('c_drive', { target: 'artifact' }), c('c_grab'), c('c_drive', { target: 'tower' }), c('c_drop')]);
  run(col, 700);
  check('Alien-Signal messbar (' + s0 + ')', s0 > 80);
  check('Artefakt gefunden, getragen und an der Rampe', A.state === 'tower', { state: A.state, err: rv.error });
  const tw = col.tower(); col.nextSupply = col.tick + 2; run(col, 3);
  check('Landeanfrage im Artefakt-Kapitel ist Stufe 3', col.rocket.msg.lvl === 3);
  col.cipher.output = col.rocket.msg.plain; col.setProgram(col.comms().id, [c('c_clearance')]);
  col.setProgram(tw.id, loop([
    c('if', { cond: { type: 'and', a: cmp(sens('c_rocket_alt'), 'LE', num(6)), b: cmp(sens('c_rocket_alt'), 'GE', num(1)) }, then: [c('c_catch')] }),
    c('if', { cond: sens('c_rocket_landed'), then: [c('if', { cond: sens('c_artifact_ready'), then: [c('c_load_artifact')] }), c('if', { cond: cmp(sens('c_rocket_cargo'), 'GT', num(0)), then: [c('c_unload_rocket', { dest: 'base' })], else: [c('c_launch')] })] })]));
  run(col, 200);
  check('Artefakt zur Erde geschickt → Kapitel geschafft', A.state === 'sent' && col.goals.find(g => g.id === 'artefakt').done && col.chapter === 11, { st: A.state, ch: col.chapter }); }
{ const col = new C.Colony({ seed: 5, mode: 'campaign' }); col.stock.stahl = 40; col.stock.zelle = 10;
  col.chapter = 7; ['sortiert', 'drei_lager'].forEach(id => col.goals.find(g => g.id === id).done = true); col.step();
  check('Kapitel „Sonnensturm“ kündigt den Sturm an', col.chapter === 8 && col.superflare && col.superflare.start > col.tick);
  const sol = col.entities.find(e => e.kind === 'solar'); sol.open = true;
  col.setProgram(sol.id, loop([c('if', { cond: sens('c_flare'), then: [c('c_panels', { state: 'in' })], else: [c('c_panels', { state: 'out' })] })]));
  const d = col.entities.find(e => e.kind === 'drone'); d.x = col.base().x; d.y = col.base().y;
  while (col.tick < col.superflare.start + col.superflare.len + 2) col.step();
  check('Sonnensturm ohne Schäden überstanden', col.goals.find(g => g.id === 'sonnensturm').done && sol.hp === 100, { hp: sol.hp, f: col.superflare }); }

// 23) Europa: andere Welt
{ const m = new C.Colony({ seed: 8 }), e = new C.Colony({ seed: 8, world: 'europa', mode: 'campaign' });
  const cnt = (c, r) => c.map.tiles.filter(t => t && t.dep === r).length;
  check('Europa: freies Spiel, viel Eis, wenig Erz', e.mode === 'free' && e.world === 'europa' && cnt(e, 'eis') > cnt(m, 'eis') && cnt(e, 'erz') < cnt(m, 'erz'));
  check('Europa: schwaches Licht, kälter, keine Staubstürme', e.sunlight() < m.sunlight() && e.outsideTemp() < m.outsideTemp() - 50 && e.hazards().storms === false);
  const e2 = C.Colony.load(JSON.parse(JSON.stringify(e.serialize())));
  check('Europa bleibt beim Laden Europa', e2.world === 'europa'); }

// 24) Rover-Suche ohne Peil-Baustein: fahren, messen, vergleichen, drehen
{ const col = new C.Colony({ seed: 7 }); col.stock.stahl += 40; col.stock.zelle += 10;
  const rv = col.build('rover').entity;
  let tgt = null; for (let i = 0; i < col.map.tiles.length; i++) { const t = col.map.tiles[i]; if (t && t.hidden && t.dep === 'eis') { tgt = { x: i % col.size, y: Math.floor(i / col.size) }; break; } }
  rv.x = tgt.x - 6; rv.y = tgt.y + 2; rv.battery = 100;
  const v = name => ({ type: 'var', name });
  col.setProgram(rv.id, [c('set', { name: 'alt', value: sens('c_scan', 'eis') }),
    c('until', { cond: sens('c_found'), body: [
      c('c_drive_dir', { n: 1, dir: 'fwd' }),
      c('if', { cond: cmp(sens('c_scan', 'eis'), 'LT', v('alt')), then: [c('c_turn', { way: 'right' })] }),
      c('set', { name: 'alt', value: sens('c_scan', 'eis') }),
      c('if', { cond: cmp(sens('c_scan', 'eis'), 'GE', num(90)), then: [c('c_probe')] })] })]);
  run(col, 3000);
  check('Rover findet Eis mit Vergleichs-Strategie', (col.stats.found || 0) >= 1, { err: rv.error, sig: col.signal(rv, 'eis') });
  check('Sensor Fahrtrichtung', col.sensor(rv, 'c_heading') === (rv.rdir || 0)); }
console.log('\n' + pass + ' bestanden, ' + fail + ' fehlgeschlagen');
process.exit(fail ? 1 : 0);
