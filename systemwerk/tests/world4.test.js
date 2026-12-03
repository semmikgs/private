// Welt 4 – Musterlösungen und typische Fehler:  node systemwerk/tests/world4.test.js
'use strict';
const path = require('path');
require(path.join(__dirname, '../js/engine.js'));
require(path.join(__dirname, '../js/levels.js'));
require(path.join(__dirname, '../js/levels-w4.js'));
const SW = globalThis.SW;

let pass = 0, fail = 0;
function check(name, cond, info) {
  if (cond) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FEHL ' + name + (info ? '  → ' + JSON.stringify(info) : '')); }
}
const L = id => SW.LEVELS.find(l => l.id === id);
let uid = 0;
const c = (type, extra) => Object.assign({ type, id: type + (uid++) }, extra || {});
const num = v => ({ type: 'num', v });
const txt = v => ({ type: 'text', v });
const v = name => ({ type: 'var', name });
const LET = { type: 'curletter' };
const shift = (a, b) => ({ type: 'shift', a, b });
const isl = a => ({ type: 'isletter', a });
const ar = (a, op, b) => ({ type: 'arith', op, a, b });
const write = value => c('write', { value });
const each = body => c('foreach', { body });
function report(id, progs) {
  const r = SW.simulate(L(id), progs);
  const st = SW.stars(L(id), r, progs);
  let b = 0; for (const k in progs) b += SW.countBlocks(progs[k]);
  return { r, st, b };
}
const caesarProg = k => [each([c('if', { cond: isl(LET), then: [write(shift(LET, k))], else: [write(LET)] })])];

console.log('W4-L1 Funkspruch');
{
  const { r, st, b } = report('w4-l1', { K1: [each([write(LET)])] });
  check('Kopieren: ' + st + '★ (' + r.tick + ' Takte, ' + b + ' Blöcke)', r.status === 'won' && st === 3, r);
  const r2 = SW.simulate(L('w4-l1'), { K1: [write(txt('HALLO'))] });
  check('fester Text scheitert', r2.status === 'failed', r2);
}
console.log('W4-L2 Caesar');
{
  const { r, st, b } = report('w4-l2', { K1: caesarProg(num(3)) });
  check('Caesar 3: ' + st + '★ (' + r.tick + ' Takte, ' + b + ' Blöcke)', r.status === 'won' && st === 3, r);
  const r2 = SW.simulate(L('w4-l2'), { K1: [each([write(shift(LET, num(3)))])] });
  check('Leerzeichen verschieben → Fehler', r2.status === 'failed' && /Leerzeichen/.test(r2.message), r2);
  const r3 = SW.simulate(L('w4-l2'), { K1: caesarProg(num(2)) });
  check('falsche Verschiebung → Zeichen 1 falsch', r3.status === 'failed' && /Zeichen 1 ist falsch/.test(r3.message), r3);
}
console.log('W4-L3 Entschlüsseln');
{
  const { r, st } = report('w4-l3', { K1: caesarProg(num(-3)) });
  check('um −3: ' + st + '★', r.status === 'won' && st === 3, r);
  check('um 23 geht auch', SW.simulate(L('w4-l3'), { K1: caesarProg(num(23)) }).status === 'won');
}
console.log('W4-L4 Schlüssel');
{
  const { r, st } = report('w4-l4', { K1: caesarProg(v('schlüssel')) });
  check('Variable als Schlüssel: ' + st + '★', r.status === 'won' && st === 3, r);
  const r2 = SW.simulate(L('w4-l4'), { K1: caesarProg(num(5)) });
  check('feste 5 scheitert auf Karte ' + (r2.variant + 1), r2.status === 'failed' && r2.variant === 1, r2);
}
console.log('W4-L5 Häufigkeit');
{
  const p = { K1: [c('set', { name: 'anzahl', value: num(0) }),
    each([c('if', { cond: { type: 'cmp', op: 'EQ', a: LET, b: txt('E') }, then: [c('change', { name: 'anzahl', value: num(1) })] })]),
    write(v('anzahl'))] };
  const { r, st, b } = report('w4-l5', p);
  check('Zähler: ' + st + '★ (' + r.tick + ' Takte, ' + b + ' Blöcke)', r.status === 'won' && st === 3, r);
  const p2 = { K1: [c('set', { name: 'anzahl', value: num(0) }), each([c('if', { cond: { type: 'cmp', op: 'EQ', a: LET, b: txt('E') }, then: [c('change', { name: 'anzahl', value: num(1) }), write(v('anzahl'))] })])] };
  check('Schreiben in der Schleife → falsch', SW.simulate(L('w4-l5'), p2).status === 'failed');
}
console.log('W4-L6 Brute Force');
{
  const p = { K1: [c('for', { name: 'k', from: num(1), to: num(25), body: [
    c('clear'),
    each([c('if', { cond: isl(LET), then: [write(shift(LET, ar(num(0), 'MINUS', v('k'))))], else: [write(LET)] })]),
    c('if', { cond: { type: 'outcontains', a: txt('MARS') }, then: [c('stop')] })
  ] })] };
  const { r, st, b } = report('w4-l6', p);
  check('Brute Force: ' + st + '★ (' + r.tick + ' Takte, ' + b + ' Blöcke)', r.status === 'won', r);
  const p2 = { K1: [c('for', { name: 'k', from: num(1), to: num(25), body: [
    each([c('if', { cond: isl(LET), then: [write(shift(LET, ar(num(0), 'MINUS', v('k'))))], else: [write(LET)] })]),
    c('if', { cond: { type: 'outcontains', a: txt('MARS') }, then: [c('stop')] })
  ] })] };
  check('ohne Leeren scheitert', SW.simulate(L('w4-l6'), p2).status === 'failed');
}
console.log('W4-L7 Vigenère');
{
  const keyLetter = { type: 'charat', a: ar(ar(v('i'), 'MOD', { type: 'len', a: v('wort') }), 'PLUS', num(1)), b: v('wort') };
  const p = { K1: [c('set', { name: 'i', value: num(0) }),
    each([c('if', { cond: isl(LET), then: [write(shift(LET, { type: 'pos', a: keyLetter })), c('change', { name: 'i', value: num(1) })], else: [write(LET)] })])] };
  const { r, st, b } = report('w4-l7', p);
  check('Vigenère: ' + st + '★ (' + r.tick + ' Takte, ' + b + ' Blöcke)', r.status === 'won' && st === 3, r);
  const p2 = { K1: [c('set', { name: 'i', value: num(0) }),
    each([c('if', { cond: isl(LET), then: [write(shift(LET, { type: 'pos', a: keyLetter }))], else: [write(LET)] }), c('change', { name: 'i', value: num(1) })])] };
  check('Leerzeichen mitzählen → falsch', SW.simulate(L('w4-l7'), p2).status === 'failed');
}
console.log('W4-L8 Prüfsumme');
{
  const p = { K1: [c('set', { name: 'summe', value: num(0) }),
    each([c('if', { cond: isl(LET), then: [c('change', { name: 'summe', value: ar({ type: 'pos', a: LET }, 'PLUS', num(1)) })] })]),
    write(ar(v('summe'), 'MOD', num(100)))] };
  const { r, st, b } = report('w4-l8', p);
  check('Prüfsumme: ' + st + '★ (' + r.tick + ' Takte, ' + b + ' Blöcke)', r.status === 'won' && st === 3, r);
  const a = L('w4-l8').variants[0].expected, bb = L('w4-l8').variants[1].expected;
  check('Manipulation ändert die Prüfsumme (' + a + ' ≠ ' + bb + ')', a !== bb);
}

console.log('\n' + pass + ' bestanden, ' + fail + ' fehlgeschlagen');
process.exit(fail ? 1 : 0);
