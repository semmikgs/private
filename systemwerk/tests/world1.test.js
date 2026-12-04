// Welt 1 Level 3–8:  node systemwerk/tests/world1.test.js
'use strict';
const path = require('path');
require(path.join(__dirname, '../js/engine.js'));
require(path.join(__dirname, '../js/levels.js'));
const SW = globalThis.SW;
let pass = 0, fail = 0;
function check(name, cond, info) { if (cond) { pass++; console.log('  ok   ' + name); } else { fail++; console.log('  FEHL ' + name + (info ? '  → ' + JSON.stringify(info) : '')); } }
const L = id => SW.LEVELS.find(l => l.id === id);
let uid = 0;
const c = (type, extra) => Object.assign({ type, id: type + (uid++) }, extra || {});
const T = d => c('turn', { dir: d });
const rep = (n, body) => c('repeat', { times: n, body });
const fwd = n => Array.from({ length: n }, () => c('forward'));
function report(id, progs) { const r = SW.simulate(L(id), progs); let b = 0; for (const k in progs) b += SW.countBlocks(progs[k]); return { r, st: SW.stars(L(id), r, progs), b }; }
const show = (n, x) => n + ': ' + x.st + '★ (' + x.r.tick + ' Takte, ' + x.b + ' Blöcke)';

console.log('W1-L3');
{ const x = report('w1-l3', { A1: [rep(5, [c('wait_item'), c('grab'), T('L'), c('drop'), T('R')])] }); check(show('Greifarm', x), x.r.status === 'won' && x.st === 3, x.r);
  const r2 = SW.simulate(L('w1-l3'), { A1: [rep(5, [c('grab'), T('L'), c('drop'), T('R')])] }); check('ohne Warten → ins Leere', r2.status === 'failed' && /Leere/.test(r2.message), r2); }
console.log('W1-L4');
{ const x = report('w1-l4', { A1: [c('forever', { body: [c('wait_item'), c('grab'), T('R'), T('R'), c('drop'), T('R'), T('R')] })] }); check(show('Endlosband', x), x.r.status === 'won' && x.st === 3, x.r); }
console.log('W1-L5');
{ const x = report('w1-l5', { M1: [c('forever', { body: [c('m_wait'), c('process', { op: 'schneiden' }), c('process', { op: 'lackieren' }), c('eject')] })] }); check(show('Maschine', x), x.r.status === 'won' && x.st === 3, x.r);
  const r2 = SW.simulate(L('w1-l5'), { M1: [c('forever', { body: [c('m_wait'), c('process', { op: 'lackieren' }), c('process', { op: 'schneiden' }), c('eject')] })] }); check('falsche Reihenfolge erkannt', r2.status === 'failed' && /Falsches Teil/.test(r2.message), r2); }
console.log('W1-L6 Fehlersuche');
{ const arm = [rep(4, [c('wait_item'), c('grab'), T('L'), c('drop'), T('R')])];
  const drone = [rep(4, [c('wait_item'), c('grab'), ...fwd(2), c('drop'), T('R'), T('R'), ...fwd(2), T('R'), T('R')])];
  const x = report('w1-l6', { A1: arm, D1: drone }); check(show('behobene Programme', x), x.r.status === 'won' && x.st === 3, x.r);
  // vorgegebene (fehlerhafte) Programme in Engine-Form
  const bArm = [rep(4, [c('wait_item'), c('grab'), T('R'), c('drop'), T('L')])];
  const bDrone = [rep(3, [c('grab'), ...fwd(2), c('drop'), T('R'), T('R'), ...fwd(2), T('R'), T('R')])];
  check('Startprogramme scheitern', SW.simulate(L('w1-l6'), { A1: bArm, D1: bDrone }).status === 'failed');
  check('nur Arm behoben scheitert noch', SW.simulate(L('w1-l6'), { A1: arm, D1: bDrone }).status === 'failed');
  const d2 = [rep(3, [c('wait_item'), c('grab'), ...fwd(2), c('drop'), T('R'), T('R'), ...fwd(2), T('R'), T('R')])];
  const r3 = SW.simulate(L('w1-l6'), { A1: arm, D1: d2 });
  check('3 statt 4 Wiederholungen scheitert', r3.status === 'failed' && /beendet/.test(r3.message), r3); }
console.log('W1-L7 Parallelität');
{ const x = report('w1-l7', {
    A1: [c('forever', { body: [c('wait_item'), c('grab'), T('L'), c('drop'), T('R')] })],
    M1: [c('forever', { body: [c('m_wait'), c('process', { op: 'schneiden' }), c('process', { op: 'pressen' }), c('eject')] })],
    A2: [c('forever', { body: [c('wait_item'), c('grab'), T('R'), T('R'), c('drop'), T('R'), T('R')] })] });
  check(show('drei Programme', x), x.r.status === 'won' && x.st === 3, x.r); }
console.log('W1-L8 Fabrikplaner');
{ const base = L('w1-l8');
  const items = [{ kind: 'belt', x: 2, y: 3, dir: 1 }, { kind: 'belt', x: 3, y: 3, dir: 1 }, { kind: 'machine', id: 'M1', x: 4, y: 3, dir: 1 }]
    .concat([5, 6, 7, 8, 9, 10].map(x => ({ kind: 'belt', x, y: 3, dir: 1 })));
  const lvl = SW.buildLevel(base, items);
  check('Bauteile im Budget', JSON.stringify(SW.buildCount(items)) === JSON.stringify({ belt: 8, arm: 0, machine: 1 }));
  const prog = { M1: [c('forever', { body: [c('m_wait'), c('process', { op: 'schneiden' }), c('process', { op: 'pressen' }), c('eject')] })] };
  const r = SW.simulate(lvl, prog); check('gebaute Anlage liefert: ' + SW.stars(lvl, r, prog) + '★ (' + r.tick + ' Takte)', r.status === 'won', r);
  const items2 = items.filter(i => i.x !== 7);
  check('Lücke im Band → scheitert', SW.simulate(SW.buildLevel(base, items2), prog).status === 'failed');
  const lvA = SW.buildLevel(base, [{ kind: 'arm', id: 'A1', x: 4, y: 3, dir: 3 }]);
  check('platzierter Arm wird Gerät', lvA.agents.some(a => a.id === 'A1' && a.kind === 'arm')); }

console.log('\n' + pass + ' bestanden, ' + fail + ' fehlgeschlagen');
process.exit(fail ? 1 : 0);
