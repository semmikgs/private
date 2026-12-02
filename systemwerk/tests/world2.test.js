// Welt 2 – Musterlösungen und typische Fehler:  node systemwerk/tests/world2.test.js
'use strict';
const path = require('path');
require(path.join(__dirname, '../js/engine.js'));
require(path.join(__dirname, '../js/levels.js'));
require(path.join(__dirname, '../js/levels-w2.js'));
const SW = globalThis.SW;

let pass = 0, fail = 0;
function check(name, cond, info) {
  if (cond) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FEHL ' + name + (info ? '  → ' + JSON.stringify(info) : '')); }
}
const L = id => SW.LEVELS.find(l => l.id === id);
let uid = 0;
const c = (type, extra) => Object.assign({ type, id: type + (uid++) }, extra || {});
const rep = (n, body) => c('repeat', { times: n, body });
const repV = (name, body) => c('repeat', { timesExpr: { type: 'var', name }, body });
const sens = (s, arg) => ({ type: 'sensor', s, arg });
const num = v => ({ type: 'num', v });
const cmp = (a, op, b) => ({ type: 'cmp', op, a, b });
const not = a => ({ type: 'not', a });
const fwd = n => Array.from({ length: n }, () => c('forward'));
const T = d => c('turn', { dir: d });
function report(id, progs) {
  const r = SW.simulate(L(id), progs);
  const st = SW.stars(L(id), r, progs);
  let b = 0; for (const k in progs) b += SW.countBlocks(progs[k]);
  return { r, st, b };
}

console.log('W2-L1 Felsengang');
{
  const p = { R1: [rep(14, [c('if', { cond: sens('front_free'), then: [c('forward')], else: [T('R')] })])] };
  const { r, st, b } = report('w2-l1', p);
  check('Musterlösung erreicht Ziel, ' + st + '★ (' + r.tick + ' Takte, ' + b + ' Blöcke)', r.status === 'won' && st === 3, r);
  const p2 = { R1: [rep(14, [c('if', { cond: sens('front_free'), then: [c('forward')], else: [T('L')] })])] };
  check('falsche Drehrichtung scheitert', SW.simulate(L('w2-l1'), p2).status === 'failed');
  const p3 = { R1: fwd(6) };
  const r3 = SW.simulate(L('w2-l1'), p3);
  check('stur geradeaus → Felsen', r3.status === 'failed' && /Felsen/.test(r3.message), r3);
  const p4 = { R1: [c('if', { cond: null, then: [c('forward')] })] };
  const r4 = SW.simulate(L('w2-l1'), p4);
  check('fehlende Bedingung wird gemeldet', r4.status === 'failed' && /fehlt/.test(r4.message), r4);
}

console.log('W2-L2 Probensortierung');
{
  const p = { A1: [rep(6, [c('wait_item'), c('grab'), c('if', { cond: sens('carry_is', 'eis'), then: [T('L'), c('drop'), T('R')], else: [T('R'), c('drop'), T('L')] })])] };
  const { r, st, b } = report('w2-l2', p);
  check('Musterlösung sortiert alles, ' + st + '★ (' + r.tick + ' Takte, ' + b + ' Blöcke)', r.status === 'won' && st === 3, r);
  const p2 = { A1: [rep(6, [c('wait_item'), c('grab'), T('L'), c('drop'), T('R')])] };
  const r2 = SW.simulate(L('w2-l2'), p2);
  check('alles ins Labor → Falsches Ziel', r2.status === 'failed' && /Falsches Ziel/.test(r2.message), r2);
}

console.log('W2-L3 Bis zum Eis (3 Testkarten)');
{
  const until = () => c('until', { cond: not(sens('front_free')), body: [c('forward')] });
  const p = { R1: [until(), c('mine'), T('R'), T('R'), until(), c('drop')] };
  const { r, st, b } = report('w2-l3', p);
  check('Musterlösung besteht alle Karten, ' + st + '★ (' + r.tick + ' Takte gesamt, ' + b + ' Blöcke)', r.status === 'won' && st === 3, r);
  const fixed = { R1: [rep(4, [c('forward')]), c('mine'), T('R'), T('R'), rep(4, [c('forward')]), c('drop')] };
  const r2 = SW.simulate(L('w2-l3'), fixed);
  check('feste Anzahl scheitert auf einer Testkarte (Karte ' + (r2.variant + 1) + ')', r2.status === 'failed', r2);
}

console.log('W2-L4 Immer weiter (Variable)');
{
  const p = { R1: [
    c('set', { name: 'weg', value: num(1) }),
    rep(5, [repV('weg', [c('forward')]), c('mine'), T('R'), T('R'), repV('weg', [c('forward')]), c('drop'), T('R'), T('R'), c('change', { name: 'weg', value: num(1) })])
  ] };
  const { r, st, b } = report('w2-l4', p);
  check('Musterlösung liefert 5, ' + st + '★ (' + r.tick + ' Takte, ' + b + ' Blöcke)', r.status === 'won' && st === 3, r);
  const noSet = { R1: [rep(5, [repV('weg', [c('forward')])])] };
  const r2 = SW.simulate(L('w2-l4'), noSet);
  check('Variable ohne Startwert wird gemeldet', r2.status === 'failed' && /noch keinen Wert/.test(r2.message), r2);
  const same = { R1: [rep(5, [c('forward'), c('mine'), T('R'), T('R'), c('forward'), c('drop'), T('R'), T('R')])] };
  const r3 = SW.simulate(L('w2-l4'), same);
  check('immer gleich weit → Eisfeld leer', r3.status === 'failed' && /leer/.test(r3.message), r3);
}

console.log('W2-L5 Akku');
{
  const trip = () => [...fwd(3), c('mine'), T('R'), T('R'), ...fwd(3), c('drop'), T('R'), T('R')];
  const tripR = () => [rep(3, [c('forward')]), c('mine'), T('R'), T('R'), rep(3, [c('forward')]), c('drop'), T('R'), T('R')];
  const p = { R1: [rep(6, [c('if', { cond: cmp(sens('energy'), 'LT', num(30)), then: [c('charge')] }), ...tripR()])] };
  const { r, st, b } = report('w2-l5', p);
  check('bedingtes Laden: ' + st + '★ (' + r.tick + ' Takte, ' + b + ' Blöcke)', r.status === 'won' && st === 3, r);
  const always = { R1: [rep(6, [c('charge'), ...tripR()])] };
  const ra = report('w2-l5', always);
  check('immer laden gewinnt, aber langsamer: ' + ra.st + '★ (' + ra.r.tick + ' Takte)', ra.r.status === 'won' && ra.st < 3, ra.r);
  const never = { R1: [rep(6, trip())] };
  const rn = SW.simulate(L('w2-l5'), never);
  check('nie laden → Akku leer', rn.status === 'failed' && /Akku/.test(rn.message), rn);
  const away = { R1: [...fwd(1), c('charge')] };
  const rw = SW.simulate(L('w2-l5'), away);
  check('laden abseits der Basis wird gemeldet', rw.status === 'failed' && /Ladestation/.test(rw.message), rw);
}

console.log('W2-L6 Staubsturm');
{
  const p = { ST: [c('forever', { body: [c('if', { cond: sens('storm'), then: [c('panels', { state: 'in' })], else: [c('panels', { state: 'out' })] })] })] };
  const { r, st } = report('w2-l6', p);
  check('Station übersteht Stürme, ' + st + '★', r.status === 'won' && st === 3, r);
  const r2 = SW.simulate(L('w2-l6'), { ST: [] });
  check('Panels immer draußen → zerstört', r2.status === 'failed' && /zerstört/.test(r2.message), r2);
  const r3 = SW.simulate(L('w2-l6'), { ST: [c('panels', { state: 'in' })] });
  check('Panels immer drinnen → Energie leer', r3.status === 'failed' && /Energie/.test(r3.message), r3);
}

console.log('W2-L7 Lebenserhaltung');
{
  const p = { ST: [c('forever', { body: [
    c('if', { cond: cmp(sens('o2'), 'LT', num(45)), then: [c('elec', { on: true })] }),
    c('if', { cond: cmp(sens('o2'), 'GT', num(75)), then: [c('elec', { on: false })] })
  ] })] };
  const { r, st } = report('w2-l7', p);
  check('Zweipunktregler hält durch, ' + st + '★', r.status === 'won', r);
  const r2 = SW.simulate(L('w2-l7'), { ST: [c('elec', { on: true })] });
  check('immer an → zu viel Sauerstoff', r2.status === 'failed' && /Brandgefahr/.test(r2.message), r2);
  const r3 = SW.simulate(L('w2-l7'), { ST: [] });
  check('immer aus → zu wenig Sauerstoff', r3.status === 'failed' && /zu wenig/i.test(r3.message), r3);
}

console.log('W2-L8 Freie Mission');
{
  const station = [c('forever', { body: [
    c('if', { cond: sens('storm'), then: [c('panels', { state: 'in' })], else: [c('panels', { state: 'out' })] }),
    c('if', { cond: cmp(sens('o2'), 'LT', num(45)), then: [c('elec', { on: true })] }),
    c('if', { cond: cmp(sens('o2'), 'GT', num(75)), then: [c('elec', { on: false })] })
  ] })];
  const rover = [rep(5, [
    c('if', { cond: cmp(sens('energy'), 'LT', num(45)), then: [c('charge')] }),
    rep(5, [c('forward')]), c('mine'), T('R'), T('R'), rep(5, [c('forward')]), c('drop'), T('R'), T('R')
  ])];
  const { r, st, b } = report('w2-l8', { R1: rover, ST: station });
  check('Beispiellösung: ' + st + '★ (' + r.tick + ' Takte, ' + b + ' Blöcke)', r.status === 'won', r);
  const r2 = SW.simulate(L('w2-l8'), { R1: rover, ST: [] });
  check('ohne Stationsprogramm scheitert die Mission', r2.status === 'failed', r2);
}

console.log('Endlosschleife ohne Aktion');
{
  const lvl = { map: ['#####', '#R..#', '#####'], legend: {}, agents: [{ id: 'R1', kind: 'rover', x: 1, y: 1, dir: 1 }], win: { type: 'reach' }, maxTicks: 50 };
  const r = SW.simulate(lvl, { R1: [rep(999, [rep(999, [c('set', { name: 'a', value: num(1) })])])] });
  check('reine Rechenschleife wird abgebrochen', r.status === 'failed' && /Endlosschleife/.test(r.message), r);
}

console.log('\n' + pass + ' bestanden, ' + fail + ' fehlgeschlagen');
process.exit(fail ? 1 : 0);
