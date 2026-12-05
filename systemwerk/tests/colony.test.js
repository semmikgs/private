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
  let ore = null; for (let i = 0; i < col.map.tiles.length; i++) { const t = col.map.tiles[i]; if (t.dep === 'erz') { const x = i % col.size, y = Math.floor(i / col.size); if (!ore || Math.hypot(x - b.x, y - b.y) < Math.hypot(ore.x - b.x, ore.y - b.y)) ore = { x, y }; } }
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
console.log('\n' + pass + ' bestanden, ' + fail + ' fehlgeschlagen');
process.exit(fail ? 1 : 0);
