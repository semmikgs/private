// Welt 9 – Musterlösungen und typische Fehler:  node systemwerk/tests/world9.test.js
'use strict';
const path = require('path');
require(path.join(__dirname, '../js/engine.js'));
require(path.join(__dirname, '../js/levels.js'));
require(path.join(__dirname, '../js/levels-w9.js'));
const SW = globalThis.SW;
let pass = 0, fail = 0;
function check(name, cond, info) { if (cond) { pass++; console.log('  ok   ' + name); } else { fail++; console.log('  FEHL ' + name + (info ? '  → ' + JSON.stringify(info) : '')); } }
const L = id => SW.LEVELS.find(l => l.id === id);
let uid = 0;
const c = (type, extra) => Object.assign({ type, id: type + (uid++) }, extra || {});
const num = v => ({ type: 'num', v }), txt = v => ({ type: 'text', v }), v = n => ({ type: 'var', name: n });
const cmp = (a, op, b) => ({ type: 'cmp', op, a, b }), ar = (a, op, b) => ({ type: 'arith', op, a, b });
const and = (a, b) => ({ type: 'and', a, b }), or = (a, b) => ({ type: 'or', a, b });
const get = (src, i, field) => ({ type: 'lget', src, i: typeof i === 'number' ? num(i) : i, field }), cnt = src => ({ type: 'lcount', src });
const set = (n, x) => c('set', { name: n, value: x }), chg = (n, x) => c('change', { name: n, value: x });
const forr = (n, from, to, body) => c('for', { name: n, from, to, body });
const iff = (cond, then, els) => c('if', { cond, then, else: els });
const write = x => c('write', { value: x });
function report(id, p) { const progs = { K1: p }; const r = SW.simulate(L(id), progs); return { r, st: SW.stars(L(id), r, progs), b: SW.countBlocks(p) }; }
const show = (n, x) => n + ': ' + x.st + '★ (' + x.r.tick + ' Takte, ' + x.b + ' Blöcke) ' + (x.r.status !== 'won' ? x.r.message : '');
const i = v('i');

console.log('W9-L1');
{ const x = report('w9-l1', [set('summe', num(0)), forr('i', num(1), cnt('tx'), [chg('summe', get('tx', i, 'amount'))]), write(v('summe'))]);
  check(show('Summe', x), x.r.status === 'won' && x.st === 3, x.r);
  const r2 = SW.simulate(L('w9-l1'), { K1: [write(num(24))] }); check('fest eingetragen → Testkarte 2 scheitert', r2.status === 'failed' && r2.variant === 1, r2);
  const r3 = SW.simulate(L('w9-l1'), { K1: [forr('i', num(1), num(9), [chg('summe', get('tx', i, 'amount'))])] }); check('zu weit gezählt / ohne Startwert → Fehler', r3.status === 'failed', r3); }
console.log('W9-L2');
{ const p = [set('konto', num(20)), forr('i', num(1), cnt('tx'), [
    iff(cmp(get('tx', i, 'to'), 'EQ', txt('ALI')), [chg('konto', get('tx', i, 'amount'))]),
    iff(cmp(get('tx', i, 'from'), 'EQ', txt('ALI')), [chg('konto', ar(num(0), 'MINUS', get('tx', i, 'amount')))])]), write(v('konto'))];
  const x = report('w9-l2', p); check(show('Kontostand', x), x.r.status === 'won' && x.st === 3, x.r);
  const r2 = SW.simulate(L('w9-l2'), { K1: [set('konto', num(20)), forr('i', num(1), cnt('tx'), [iff(cmp(get('tx', i, 'to'), 'EQ', txt('ALI')), [chg('konto', get('tx', i, 'amount'))])]), write(v('konto'))] });
  check('Ausgaben vergessen → falsch', r2.status === 'failed' && /falsch/.test(r2.message), r2); }
console.log('W9-L3');
{ const p = [forr('i', num(1), cnt('block'), [iff(cmp(get('block', i, 'hash'), 'NEQ', get('block', i, 'calc')), [write(i)])])];
  const x = report('w9-l3', p); check(show('Manipulation', x), x.r.status === 'won' && x.st === 3, x.r); }
console.log('W9-L4');
{ const old = [forr('i', num(1), cnt('block'), [iff(cmp(get('block', i, 'hash'), 'NEQ', get('block', i, 'calc')), [write(i)])])];
  const r1 = SW.simulate(L('w9-l4'), { K1: old }); check('Methode aus L3 reicht nicht', r1.status === 'failed', r1);
  const p = [forr('i', num(2), cnt('block'), [iff(cmp(get('block', i, 'prev'), 'NEQ', get('block', ar(i, 'MINUS', num(1)), 'hash')), [write(ar(i, 'MINUS', num(1)))])])];
  const x = report('w9-l4', p); check(show('Verkettung', x), x.r.status === 'won' && x.st === 3, x.r); }
console.log('W9-L5');
{ const p = [set('n', num(0)), c('until', { cond: cmp({ type: 'hash', a: { type: 'join', a: get('block', 1, 'data'), b: v('n') } }, 'LT', num(100)), body: [chg('n', num(1))] }), write(v('n'))];
  const x = report('w9-l5', p); check(show('Mining', x), x.r.status === 'won' && x.st >= 2, x.r);
  check('Hash ist deterministisch', SW.hash('ABC') === SW.hash('ABC') && SW.hash('ABC') !== SW.hash('ABD')); }
console.log('W9-L6');
{ const isAli = cmp(get('tx', i, 'from'), 'EQ', txt('ALI'));
  const p = [set('konto', num(10)), forr('i', num(1), cnt('tx'), [
    iff(and(isAli, cmp(get('tx', i, 'amount'), 'GT', v('konto'))), [write(i), c('stop')]),
    iff(isAli, [chg('konto', ar(num(0), 'MINUS', get('tx', i, 'amount')))]),
    iff(cmp(get('tx', i, 'to'), 'EQ', txt('ALI')), [chg('konto', get('tx', i, 'amount'))])])];
  const x = report('w9-l6', p); check(show('Double Spend', x), x.r.status === 'won' && x.st >= 2, x.r);
  const p2 = JSON.parse(JSON.stringify(p)); p2[1].body[0].then = [write(i)];
  const r2 = SW.simulate(L('w9-l6'), { K1: p2 }); check('ohne stoppe → zu viel Ausgabe', r2.status === 'failed', r2); }
console.log('W9-L7');
{ const k = v('k');
  const p = [set('beste', num(0)), forr('k', num(1), cnt('chain'), [iff(and(get('chain', k, 'valid'), cmp(get('chain', k, 'len'), 'GT', v('beste'))), [set('beste', get('chain', k, 'len')), set('nr', k)])]), write(v('nr'))];
  const x = report('w9-l7', p); check(show('Konsens', x), x.r.status === 'won' && x.st === 3, x.r);
  const p2 = [set('beste', num(0)), forr('k', num(1), cnt('chain'), [iff(cmp(get('chain', k, 'len'), 'GT', v('beste')), [set('beste', get('chain', k, 'len')), set('nr', k)])]), write(v('nr'))];
  const r2 = SW.simulate(L('w9-l7'), { K1: p2 }); check('Gültigkeit ignoriert → falsch', r2.status === 'failed', r2); }
console.log('W9-L8');
{ const bad = or(or(cmp(get('block', i, 'hash'), 'NEQ', get('block', i, 'calc')), cmp(get('block', i, 'prev'), 'NEQ', v('vorher'))), cmp(get('block', i, 'hash'), 'GE', num(100)));
  const p = [set('vorher', num(0)), forr('i', num(1), cnt('block'), [iff(bad, [write(i), c('stop')]), set('vorher', get('block', i, 'hash'))])];
  const x = report('w9-l8', p); check(show('Prüfer', x), x.r.status === 'won' && x.st >= 2, x.r);
  const noPow = [set('vorher', num(0)), forr('i', num(1), cnt('block'), [iff(or(cmp(get('block', i, 'hash'), 'NEQ', get('block', i, 'calc')), cmp(get('block', i, 'prev'), 'NEQ', v('vorher'))), [write(i), c('stop')]), set('vorher', get('block', i, 'hash'))])];
  const r2 = SW.simulate(L('w9-l8'), { K1: noPow }); check('ohne PoW-Prüfung → Testkarte 2 scheitert', r2.status === 'failed' && r2.variant === 1, r2); }
console.log('\n' + pass + ' bestanden, ' + fail + ' fehlgeschlagen');
process.exit(fail ? 1 : 0);
