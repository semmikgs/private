// Welt 6 – Musterlösungen und typische Fehler:  node systemwerk/tests/world6.test.js
'use strict';
const path = require('path');
require(path.join(__dirname, '../js/engine.js'));
require(path.join(__dirname, '../js/levels.js'));
require(path.join(__dirname, '../js/levels-w6.js'));
const SW = globalThis.SW;
let pass = 0, fail = 0;
function check(name, cond, info) { if (cond) { pass++; console.log('  ok   ' + name); } else { fail++; console.log('  FEHL ' + name + (info ? '  → ' + JSON.stringify(info) : '')); } }
const L = id => SW.LEVELS.find(l => l.id === id);
let uid = 0;
const c = (type, extra) => Object.assign({ type, id: type + (uid++) }, extra || {});
const num = v => ({ type: 'num', v });
const sens = (s, arg) => ({ type: 'sensor', s, arg });
const joint = (j, a) => c('joint', { joint: j, args: { angle: num(a) } });
const leg = (side, h) => c('leg', { side, args: { h: h || num(0) } });
const call = (name, arg) => c('call', { name, arg });
const rep = (n, body) => c('repeat', { times: n, body });
const P = { type: 'param' };
function prog(main, defs, events) { main.defs = defs || {}; main.events = events || []; return main; }
function report(id, p) { const progs = { R1: p }; const r = SW.simulate(L(id), progs); return { r, st: SW.stars(L(id), r, progs), b: SW.countBlocks(p) }; }
const show = (n, x) => n + ': ' + x.st + '★ (' + x.r.tick + ' Takte, ' + x.b + ' Blöcke)';
const schrittP = { Schritt: { body: [leg('L', P), leg('R', P)] } };

console.log('W6-L1');
{ const x = report('w6-l1', prog([joint('schulter', 90), joint('schulter', 180), joint('schulter', 0)])); check(show('Posen', x), x.r.status === 'won' && x.st === 3, x.r);
  const r2 = SW.simulate(L('w6-l1'), { R1: prog([joint('schulter', 180), joint('schulter', 90), joint('schulter', 0)]) }); check('falsche Reihenfolge scheitert', r2.status === 'failed', r2);
  const r3 = SW.simulate(L('w6-l1'), { R1: prog([joint('schulter', 200)]) }); check('Winkel außerhalb', r3.status === 'failed' && /180/.test(r3.message), r3); }
console.log('W6-L2');
{ const x = report('w6-l2', prog([joint('schulter', 150), rep(3, [joint('ellbogen', 60), joint('ellbogen', 0)]), joint('schulter', 0)])); check(show('Winken', x), x.r.status === 'won' && x.st === 3, x.r); }
console.log('W6-L3');
{ const x = report('w6-l3', prog([rep(8, [call('Schritt')])], { Schritt: { body: [leg('L'), leg('R')] } })); check(show('eigener Block', x), x.r.status === 'won' && x.st === 3, x.r);
  const r2 = SW.simulate(L('w6-l3'), { R1: prog([rep(8, [leg('L'), leg('L')])]) }); check('zweimal links → Gleichgewicht', r2.status === 'failed' && /Gleichgewicht/.test(r2.message), r2);
  const r3 = SW.simulate(L('w6-l3'), { R1: prog([call('Lauf')]) }); check('unbekannter Block', r3.status === 'failed' && /gibt es nicht/.test(r3.message), r3); }
console.log('W6-L4');
{ const x = report('w6-l4', prog([rep(3, [call('Schritt', num(0))]), rep(3, [call('Schritt', num(1))]), rep(4, [call('Schritt', num(0))])], schrittP));
  check(show('Parameter', x), x.r.status === 'won' && x.st === 3, x.r);
  const r2 = SW.simulate(L('w6-l4'), { R1: prog([rep(10, [call('Schritt', num(0))])], schrittP) }); check('ohne Heben → stolpert', r2.status === 'failed' && /stolpert/.test(r2.message), r2);
  const x3 = report('w6-l4', prog([rep(10, [call('Schritt', num(1))])], schrittP)); check('immer heben: gewinnt, aber ' + x3.st + '★', x3.r.status === 'won' && x3.st < 3, x3.r); }
console.log('W6-L5');
{ const p = prog([c('until', { cond: sens('robot_goal'), body: [call('Schritt', num(0))] })], schrittP, [{ cond: 'obstacle_ahead', body: [call('Schritt', num(2))] }]);
  const x = report('w6-l5', p); check(show('Ereignis', x), x.r.status === 'won' && x.st === 3, x.r);
  const r2 = SW.simulate(L('w6-l5'), { R1: prog([c('until', { cond: sens('robot_goal'), body: [call('Schritt', num(0))] })], schrittP) }); check('ohne Ereignis → stolpert', r2.status === 'failed' && /stolpert/.test(r2.message), r2);
  const x3 = report('w6-l5', prog([c('until', { cond: sens('robot_goal'), body: [call('Schritt', num(2))] })], schrittP)); check('immer hoch: ' + x3.st + '★', x3.r.status === 'won' && x3.st < 3, x3.r); }
console.log('W6-L6');
{ const x = report('w6-l6', prog([c('forever', { body: [c('lean', { args: { w: sens('tilt') } })] })])); check(show('Regler', x), x.r.status === 'won' && x.st === 3, x.r);
  const r2 = SW.simulate(L('w6-l6'), { R1: prog([]) }); check('ohne Regeln → umgefallen', r2.status === 'failed' && /umgefallen/.test(r2.message), r2);
  const p3 = prog([c('forever', { body: [c('if', { cond: { type: 'cmp', op: 'GT', a: sens('tilt'), b: num(2) }, then: [c('lean', { args: { w: num(3) } })] }), c('if', { cond: { type: 'cmp', op: 'LT', a: sens('tilt'), b: num(-2) }, then: [c('lean', { args: { w: num(-3) } })] })] })]);
  check('Zweipunkt-Variante: ' + SW.simulate(L('w6-l6'), { R1: p3 }).status, SW.simulate(L('w6-l6'), { R1: p3 }).status === 'won'); }
console.log('W6-L7');
{ const defs = { gehe: { body: [c('repeat', { timesExpr: P, body: [leg('L'), leg('R')] })] }, hole: { body: [joint('schulter', 90), c('grab')] }, abstellen: { body: [joint('schulter', 150), c('drop')] } };
  const p = prog([call('gehe', num(2)), call('hole'), call('gehe', num(3)), call('abstellen'), call('gehe', num(2)), call('hole'), call('gehe', num(3)), call('abstellen')], defs);
  const x = report('w6-l7', p); check(show('Zerlegung', x), x.r.status === 'won' && x.st === 3, x.r);
  const p2 = prog([call('gehe', num(2)), c('grab')], defs); const r2 = SW.simulate(L('w6-l7'), { R1: p2 }); check('falsche Handhöhe', r2.status === 'failed' && /Höhe/.test(r2.message), r2); }
console.log('W6-L8');
{ const p = prog([call('Schritt', sens('rise_ahead')), c('grab'), rep(13, [call('Schritt', sens('rise_ahead'))]), joint('schulter', 150), c('drop')], schrittP);
  const x = report('w6-l8', p); check(show('Parcours', x), x.r.status === 'won', x.r); }
console.log('\n' + pass + ' bestanden, ' + fail + ' fehlgeschlagen');
process.exit(fail ? 1 : 0);
