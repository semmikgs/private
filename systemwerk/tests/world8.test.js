// Welt 8 – Musterlösungen und typische Fehler:  node systemwerk/tests/world8.test.js
'use strict';
const path = require('path');
require(path.join(__dirname, '../js/engine.js'));
require(path.join(__dirname, '../js/levels.js'));
require(path.join(__dirname, '../js/levels-w8.js'));
const SW = globalThis.SW;
let pass = 0, fail = 0;
function check(name, cond, info) { if (cond) { pass++; console.log('  ok   ' + name); } else { fail++; console.log('  FEHL ' + name + (info ? '  → ' + JSON.stringify(info) : '')); } }
const L = id => SW.LEVELS.find(l => l.id === id);
let uid = 0;
const c = (type, extra) => Object.assign({ type, id: type + (uid++) }, extra || {});
const num = v => ({ type: 'num', v }), txt = v => ({ type: 'text', v }), sens = (s, arg) => ({ type: 'sensor', s, arg }), v = n => ({ type: 'var', name: n });
const cmp = (a, op, b) => ({ type: 'cmp', op, a, b }), ar = (a, op, b) => ({ type: 'arith', op, a, b }), or = (a, b) => ({ type: 'or', a, b });
const recv = () => c('recv'), send = p => c('send', { args: { port: typeof p === 'number' ? num(p) : p } }), drop = () => c('pdrop');
const iff = (cond, then, els) => c('if', { cond, then, else: els });
const loop = body => [c('forever', { body })];
const dest = x => cmp(sens('p_dest'), 'EQ', txt(x));
function report(id, progs) { const r = SW.simulate(L(id), progs); let b = 0; for (const k in progs) b += SW.countBlocks(progs[k]); return { r, st: SW.stars(L(id), r, progs), b }; }
const show = (n, x) => n + ': ' + x.st + '★ (' + x.r.tick + ' Takte, ' + x.b + ' Blöcke) ' + (x.r.status !== 'won' ? x.r.message : '');

console.log('W8-L1');
{ const x = report('w8-l1', { R1: [c('repeat', { times: 5, body: [recv(), send(2)] })] }); check(show('weiterleiten', x), x.r.status === 'won' && x.st === 3, x.r);
  const r2 = SW.simulate(L('w8-l1'), { R1: loop([recv(), send(1)]) }); check('falscher Port → zurück zu A', r2.status === 'failed' && /falsche Richtung/.test(r2.message), r2);
  const r3 = SW.simulate(L('w8-l1'), { R1: loop([recv(), recv(), send(2)]) }); check('zwei Pakete annehmen → Fehler', r3.status === 'failed' && /weder gesendet/.test(r3.message), r3); }
console.log('W8-L2');
{ const x = report('w8-l2', { R1: loop([recv(), iff(dest('B'), [send(2)], [send(3)])]) }); check(show('Verzweigung', x), x.r.status === 'won' && x.st === 3, x.r);
  const r2 = SW.simulate(L('w8-l2'), { R1: loop([recv(), send(2)]) }); check('immer Port 2 → falsch', r2.status === 'failed', r2); }
console.log('W8-L3');
{ const r1 = loop([recv(), iff(dest('A'), [send(1)], [iff(dest('B'), [send(2)], [send(3)])])]);
  const r2 = loop([recv(), iff(dest('C'), [send(1)], [iff(dest('D'), [send(2)], [send(3)])])]);
  const x = report('w8-l3', { R1: r1, R2: r2 }); check(show('zwei Router', x), x.r.status === 'won' && x.st === 3, x.r);
  const r3 = SW.simulate(L('w8-l3'), { R1: r1 }); check('R2 nicht programmiert → scheitert', r3.status === 'failed', r3); }
console.log('W8-L4');
{ const p = loop([recv(), iff(or(cmp(sens('p_src'), 'EQ', txt('HACKER')), cmp(sens('p_type'), 'EQ', txt('SPIEL'))), [drop()], [send(2)])]);
  const x = report('w8-l4', { R1: p }); check(show('Firewall', x), x.r.status === 'won' && x.st === 3, x.r);
  const r2 = SW.simulate(L('w8-l4'), { R1: loop([recv(), iff(cmp(sens('p_src'), 'EQ', txt('HACKER')), [drop()], [send(2)])]) }); check('nur eine Regel → Spiel kommt durch', r2.status === 'failed' && /unerwünscht/.test(r2.message), r2);
  const r3 = SW.simulate(L('w8-l4'), { R1: loop([recv(), drop()]) }); check('alles verwerfen → Fehler', r3.status === 'failed' && /in Ordnung/.test(r3.message), r3); }
console.log('W8-L5');
{ const p = loop([recv(), iff(cmp(sens('p_net'), 'LE', num(3)), [send(sens('p_net'))], [send(4)])]);
  const x = report('w8-l5', { R1: p }); check(show('Routingtabelle kurz', x), x.r.status === 'won' && x.st === 3, x.r);
  const p2 = loop([recv(), iff(cmp(sens('p_net'), 'EQ', num(1)), [send(1)], [iff(cmp(sens('p_net'), 'EQ', num(2)), [send(2)], [iff(cmp(sens('p_net'), 'EQ', num(3)), [send(3)], [send(4)])])])]);
  const x2 = report('w8-l5', { R1: p2 }); check(show('Routingtabelle lang', x2), x2.r.status === 'won', x2.r);
  const r3 = SW.simulate(L('w8-l5'), { R1: loop([recv(), iff(cmp(sens('p_net'), 'LE', num(3)), [send(sens('p_net'))], [])]) }); check('ohne Standardroute → scheitert', r3.status === 'failed', r3); }
console.log('W8-L6');
{ const naive = loop([recv(), iff(cmp(sens('p_net'), 'EQ', num(1)), [send(1)], [send(2)])]);
  const r1 = SW.simulate(L('w8-l6'), { R1: naive }); check('ohne Schutz → TTL läuft ab', r1.status === 'failed' && /TTL/.test(r1.message), r1);
  const ttl = loop([recv(), iff(cmp(sens('p_ttl'), 'LT', num(6)), [drop()], [iff(cmp(sens('p_net'), 'EQ', num(1)), [send(1)], [send(2)])])]);
  const x = report('w8-l6', { R1: ttl }); check(show('TTL-Regel', x), x.r.status === 'won', x.r);
  const known = loop([recv(), iff(cmp(sens('p_net'), 'EQ', num(1)), [send(1)], [iff(cmp(sens('p_net'), 'EQ', num(2)), [send(2)], [drop()])])]);
  const x2 = report('w8-l6', { R1: known }); check(show('nur bekannte Netze', x2), x2.r.status === 'won' && x2.st === 3, x2.r); }
console.log('W8-L7');
{ const one = SW.simulate(L('w8-l7'), { R1: loop([recv(), send(2)]) }); check('nur eine Leitung → zu langsam', one.status === 'failed' && /Zeit/.test(one.message), one);
  const q = loop([recv(), iff(cmp(sens('port_queue', 2), 'LE', sens('port_queue', 3)), [send(2)], [send(3)])]);
  const x = report('w8-l7', { R1: q }); check(show('Warteschlange', x), x.r.status === 'won', x.r);
  const alt = [c('set', { name: 'zähler', value: num(0) })].concat(loop([recv(), c('change', { name: 'zähler', value: num(1) }), send(ar(ar(v('zähler'), 'MOD', num(2)), 'PLUS', num(2)))]));
  const x2 = report('w8-l7', { R1: alt }); check(show('abwechselnd', x2), x2.r.status === 'won', x2.r); }
console.log('W8-L8');
{ const fw = cmp(sens('p_src'), 'EQ', txt('HACKER'));
  const p = loop([recv(), iff(fw, [drop()], [iff(sens('port_up', 2), [send(2)], [send(3)])])]);
  const x = report('w8-l8', { R1: p }); check(show('Ausfallsicher', x), x.r.status === 'won' && x.st >= 2, x.r);
  const r2 = SW.simulate(L('w8-l8'), { R1: loop([recv(), iff(fw, [drop()], [send(2)])]) }); check('ohne Umleitung → Paket verloren', r2.status === 'failed' && /ausgefallen/.test(r2.message), r2); }
console.log('\n' + pass + ' bestanden, ' + fail + ' fehlgeschlagen');
process.exit(fail ? 1 : 0);
