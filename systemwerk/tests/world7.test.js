// Welt 7 – Musterlösungen und typische Fehler:  node systemwerk/tests/world7.test.js
'use strict';
const path = require('path');
require(path.join(__dirname, '../js/engine.js'));
require(path.join(__dirname, '../js/levels.js'));
require(path.join(__dirname, '../js/levels-w7.js'));
const SW = globalThis.SW;
let pass = 0, fail = 0;
function check(name, cond, info) { if (cond) { pass++; console.log('  ok   ' + name); } else { fail++; console.log('  FEHL ' + name + (info ? '  → ' + JSON.stringify(info) : '')); } }
const L = id => SW.LEVELS.find(l => l.id === id);
let uid = 0;
const c = (type, extra) => Object.assign({ type, id: type + (uid++) }, extra || {});
const num = v => ({ type: 'num', v }), sens = s => ({ type: 'sensor', s }), v = n => ({ type: 'var', name: n });
const cmp = (a, op, b) => ({ type: 'cmp', op, a, b }), ar = (a, op, b) => ({ type: 'arith', op, a, b });
const thr = x => c('throttle', { args: { value: typeof x === 'number' ? num(x) : x } });
const until = (cond, body) => c('until', { cond, body: body || [] });
function report(id, p) { const progs = { K1: p }; const r = SW.simulate(L(id), progs); return { r, st: SW.stars(L(id), r, progs), b: SW.countBlocks(p) }; }
const show = (n, x) => n + ': ' + x.st + '★ (' + x.r.tick + ' Takte, ' + x.b + ' Blöcke) ' + (x.r.status !== 'won' ? x.r.message : '');
const lander = k => [c('forever', { body: [c('if', { cond: cmp(sens('vy'), 'LT', ar(num(0), 'MINUS', ar(ar(sens('alt'), 'DIV', num(k)), 'PLUS', num(2)))), then: [thr(100)], else: [thr(0)] })] })];

console.log('W7-L1');
{ const x = report('w7-l1', [c('for', { name: 'k', from: num(10), to: num(1), body: [c('show', { args: { value: v('k') } }), c('wait', { ticks: 2 })] }), thr(100)]);
  check(show('Countdown', x), x.r.status === 'won' && x.st === 3, x.r);
  const r2 = SW.simulate(L('w7-l1'), { K1: [thr(100)] }); check('ohne Countdown → Fehlstart', r2.status === 'failed' && /Fehlstart/.test(r2.message), r2);
  const r3 = SW.simulate(L('w7-l1'), { K1: [c('for', { name: 'k', from: num(1), to: num(10), body: [c('show', { args: { value: v('k') } })] }), thr(100)] }); check('vorwärts gezählt → Fehlstart', r3.status === 'failed', r3); }
console.log('W7-L2');
{ const x = report('w7-l2', [thr(100), until(cmp(sens('alt'), 'GT', num(10000))), thr(0)]); check(show('Brennschluss', x), x.r.status === 'won' && x.st === 3, x.r);
  const r2 = SW.simulate(L('w7-l2'), { K1: [thr(100)] }); check('nie abschalten → zu hoch', r2.status === 'failed' && /Gipfelhöhe/.test(r2.message), r2); }
console.log('W7-L3');
{ const p = [c('set', { name: 'schub', value: num(100) }), thr(v('schub')), until(cmp(sens('fuel'), 'EQ', num(0)), [c('if', { cond: cmp(sens('gforce'), 'GT', num(2.9)), then: [c('change', { name: 'schub', value: num(-2) }), thr(v('schub'))] })])];
  const x = report('w7-l3', p); check(show('g-Regler', x), x.r.status === 'won' && x.st === 3, x.r);
  const r2 = SW.simulate(L('w7-l3'), { K1: [thr(100)] }); check('volle Kraft → zu hohe Beschleunigung', r2.status === 'failed' && /Beschleunigung/.test(r2.message), r2); }
console.log('W7-L4');
{ const x = report('w7-l4', [thr(100), until(cmp(sens('fuel'), 'EQ', num(0))), c('stage'), thr(100)]); check(show('Stufen', x), x.r.status === 'won' && x.st === 3, x.r);
  const r2 = SW.simulate(L('w7-l4'), { K1: [thr(100)] }); check('ohne Trennung zu niedrig', r2.status === 'failed', r2);
  const r3 = SW.simulate(L('w7-l4'), { K1: [thr(100), until(cmp(sens('fuel'), 'EQ', num(0))), c('stage')] }); check('nicht neu gezündet → zu niedrig', r3.status === 'failed', r3); }
console.log('W7-L5');
{ const x = report('w7-l5', lander(20)); check(show('Formel-Regler', x), x.r.status === 'won' && x.st === 3, x.r);
  const simple = [c('forever', { body: [c('if', { cond: cmp(sens('vy'), 'LT', num(-8)), then: [thr(100)], else: [thr(0)] })] })];
  const x2 = report('w7-l5', simple); check(show('einfacher Regler', x2), x2.r.status === 'won', x2.r);
  const r3 = SW.simulate(L('w7-l5'), { K1: [] }); check('ohne Regler → Aufschlag', r3.status === 'failed' && /Aufschlag/.test(r3.message), r3); }
console.log('W7-L6');
{ const p = [thr(100), until(cmp(sens('vx'), 'GE', sens('vorbit')), [c('pitch', { args: { value: ar(num(90), 'MIN', ar(sens('alt'), 'DIV', num(300))) } })]), thr(0)];
  const x = report('w7-l6', p); check(show('Gravity Turn', x), x.r.status === 'won' && x.st === 3, x.r);
  const r2 = SW.simulate(L('w7-l6'), { K1: [thr(100)] }); check('senkrecht → keine Umlaufbahn', r2.status === 'failed', r2); }
console.log('W7-L7');
{ const x = report('w7-l7', [thr(100), until(cmp(sens('alt'), 'GT', num(2000))), thr(0)].concat(lander(20))); check(show('Booster', x), x.r.status === 'won', x.r);
  const r2 = SW.simulate(L('w7-l7'), { K1: lander(20) }); check('nicht aufgestiegen → scheitert', r2.status === 'failed', r2); }
console.log('W7-L8');
{ const p = [c('set', { name: 'schub', value: num(100) }), thr(v('schub')),
    until(cmp(sens('vx'), 'GE', sens('vorbit')), [
      c('pitch', { args: { value: ar(num(90), 'MIN', ar(sens('alt'), 'DIV', num(300))) } }),
      c('if', { cond: cmp(sens('fuel'), 'EQ', num(0)), then: [c('stage'), thr(v('schub'))] }),
      c('if', { cond: cmp(sens('gforce'), 'GT', num(3.8)), then: [c('change', { name: 'schub', value: num(-3) }), thr(v('schub'))] })
    ]), thr(0)];
  const x = report('w7-l8', p); check(show('Mission', x), x.r.status === 'won', x.r); }
console.log('\n' + pass + ' bestanden, ' + fail + ' fehlgeschlagen');
process.exit(fail ? 1 : 0);
