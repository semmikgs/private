// Tutorial: jeder Schritt ist mit einer Musterlösung lösbar
global.SW = {};
require('../js/engine.js'); require('../js/colony-sim.js'); require('../js/colony-tutorial.js');
const C = SW.Colony;
let pass = 0, fail = 0;
const check = (name, ok, info) => { if (ok) { pass++; console.log('  ok  ' + name); } else { fail++; console.log('  FEHL ' + name + (info !== undefined ? '  → ' + JSON.stringify(info) : '')); } };
let uid = 0; const c = (type, o) => Object.assign({ type, id: 'n' + (uid++) }, o || {});
const sens = (s, arg) => ({ type: 'sensor', s, arg });
const num = v => ({ type: 'num', v });
const cmp = (a, op, b) => ({ type: 'cmp', op, a, b });
const loop = body => [c('forever', { body })];
const fly = t => c('c_fly', { target: t });
const run = (col, st, n) => { for (let i = 0; i < n; i++) { col.step(); if (st.check(col).done) return true; } return st.check(col).done; };
const T = C.TUTORIAL;
const sol = {
  0: col => col.setProgram(col.entities.find(e => e.kind === 'drone').id, [fly('eis'), c('c_mine'), fly('base'), c('c_unload')]),
  1: col => col.setProgram(col.entities.find(e => e.kind === 'drone').id, loop([fly('eis'), c('c_mine'), fly('base'), c('c_unload')])),
  2: col => { const b = col.base(); col.build('battery', b.x - 1, b.y + 2); col.build('battery', b.x, b.y + 2); col.build('solar', b.x - 3, b.y + 2); },
  3: col => { const b = col.base(); col.build('belt', b.x + 3, b.y - 3, 0); col.build('belt', b.x + 4, b.y - 3, 0); },
  4: col => col.setProgram(col.entities.find(e => e.kind === 'refinery').id, loop([c('c_process', { recipe: 'stahl' })])),
  5: col => col.setProgram(col.entities.find(e => e.kind === 'habitat').id, loop([c('if', { cond: cmp(sens('c_temp_in'), 'LT', num(20)), then: [c('c_heat', { args: { value: num(100) } })], else: [c('c_heat', { args: { value: num(0) } })] })])),
  6: col => { const b = col.base(); const r = col.insertInto('sorter', b.x, b.y + 3); col.setProgram(r.entity.id, loop([c('if', { cond: sens('c_item_is', 'eis'), then: [c('c_sort', { way: 'left' })], else: [c('c_sort', { way: 'right' })] })])); },
  7: col => { const r = col.build('rover').entity; col.setProgram(r.id, [c('until', { cond: sens('c_found'), body: [c('c_drive_dir', { n: 2, dir: 'sig_eis' }), c('c_probe')] })]); },
  8: col => col.setProgram(col.comms().id, loop([c('if', { cond: sens('c_rocket_wait'), then: [c('clear'), c('foreach', { body: [c('if', { cond: { type: 'isletter', a: { type: 'curletter' } }, then: [c('write', { value: { type: 'shift', a: { type: 'curletter' }, b: { type: 'arith', op: 'MINUS', a: num(0), b: sens('c_key') } } })], else: [c('write', { value: { type: 'curletter' } })] })] }), c('c_clearance')] })])),
  9: col => col.setProgram(col.tower().id, loop([c('if', { cond: { type: 'and', a: cmp(sens('c_rocket_alt'), 'LE', num(6)), b: cmp(sens('c_rocket_alt'), 'GE', num(1)) }, then: [c('c_catch')] })]))
};
// Schritt 4 wie im Spiel: Bohrer läuft schon, Band kommt erst später
{ const st = T[3], col = new C.Colony({ seed: 11, mode: 'tutorial' }); st.setup(col);
  for (let i = 0; i < 40; i++) col.step();
  const d = col.entities.find(e => e.kind === 'drill');
  check('Bohrer ohne Band wartet (kein Abbruch)', !d.error && d.running && /kein Förderband/.test(d.status || ''), { err: d.error, st: d.status });
  sol[3](col);
  check('nach dem Anschließen wird gefördert', run(col, st, 600)); }
T.forEach((st, i) => {
  const col = new C.Colony({ seed: 11, mode: 'tutorial' });
  st.setup(col);
  check('Schritt ' + (i + 1) + ' startet ungelöst (' + st.title + ')', !st.check(col).done, st.check(col));
  sol[i](col);
  const ok = run(col, st, 3000);
  check('Schritt ' + (i + 1) + ' mit Musterlösung lösbar', ok, Object.assign(st.check(col), { err: col.entities.filter(e => e.error).map(e => e.label + ': ' + e.error.msg) }));
});
console.log('\n' + pass + ' bestanden, ' + fail + ' fehlgeschlagen');
process.exit(fail ? 1 : 0);
