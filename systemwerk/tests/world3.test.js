// Welt 3 – Musterlösungen und typische Fehler:  node systemwerk/tests/world3.test.js
'use strict';
const path = require('path');
require(path.join(__dirname, '../js/engine.js'));
require(path.join(__dirname, '../js/levels.js'));
require(path.join(__dirname, '../js/levels-w3.js'));
const SW = globalThis.SW;

let pass = 0, fail = 0;
function check(name, cond, info) {
  if (cond) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FEHL ' + name + (info ? '  → ' + JSON.stringify(info) : '')); }
}
const L = id => SW.LEVELS.find(l => l.id === id);
let uid = 0;
const c = (type, extra) => Object.assign({ type, id: type + (uid++) }, extra || {});
const sens = (s, arg) => ({ type: 'sensor', s, arg });
const num = v => ({ type: 'num', v });
const v = name => ({ type: 'var', name });
const cmp = (a, op, b) => ({ type: 'cmp', op, a, b });
const not = a => ({ type: 'not', a });
const and = (a, b) => ({ type: 'and', a, b });
const or = (a, b) => ({ type: 'or', a, b });
const T = d => c('turn', { dir: d });
const W = () => c('wait', { ticks: 1 });
const untilGoal = body => c('until', { cond: sens('at_goal'), body });
function report(id, progs) {
  const r = SW.simulate(L(id), progs);
  const st = SW.stars(L(id), r, progs);
  let b = 0; for (const k in progs) b += SW.countBlocks(progs[k]);
  return { r, st, b };
}
const lane = () => c('if', { cond: sens('road'), then: [c('forward')], else: [T('R')] });

console.log('W3-L1 Spur halten');
{
  const p = { C1: [untilGoal([c('if', { cond: sens('road'), then: [c('forward')], else: [c('if', { cond: sens('road', 'L'), then: [T('L')], else: [T('R')] })] })])] };
  const { r, st, b } = report('w3-l1', p);
  check('Musterlösung alle Karten, ' + st + '★ (' + r.tick + ' Takte, ' + b + ' Blöcke)', r.status === 'won' && st === 3, r);
  const onlyRight = { C1: [untilGoal([lane()])] };
  const r2 = SW.simulate(L('w3-l1'), onlyRight);
  check('nur rechts drehen scheitert (Karte ' + (r2.variant + 1) + ')', r2.status === 'failed', r2);
  const blind = { C1: [c('repeat', { times: 9, body: [c('forward')] })] };
  const r3 = SW.simulate(L('w3-l1'), blind);
  check('stur geradeaus → Straßenrand', r3.status === 'failed' && /Straßenrand/.test(r3.message), r3);
}

console.log('W3-L2 Rote Ampel');
{
  const p = { C1: [untilGoal([c('if', { cond: sens('light_red'), then: [W()], else: [c('forward')] })])] };
  const { r, st, b } = report('w3-l2', p);
  check('Musterlösung alle Karten, ' + st + '★ (' + r.tick + ' Takte, ' + b + ' Blöcke)', r.status === 'won' && st === 3, r);
  const r2 = SW.simulate(L('w3-l2'), { C1: [untilGoal([c('forward')])] });
  check('ohne Ampelprüfung → über Rot (Karte ' + (r2.variant + 1) + ')', r2.status === 'failed' && /rote Ampel/.test(r2.message), r2);
  const fixed = { C1: [c('repeat', { times: 4, body: [c('forward')] }), c('wait', { ticks: 30 }), c('repeat', { times: 5, body: [c('forward')] })] };
  const r3 = SW.simulate(L('w3-l2'), fixed);
  check('feste Wartezeit scheitert auf einer Karte (Karte ' + (r3.variant + 1) + ')', r3.status === 'failed', r3);
}

console.log('W3-L3 Zebrastreifen');
{
  const p = { C1: [untilGoal([c('if', { cond: or(sens('light_red'), sens('ped_ahead')), then: [W()], else: [c('forward')] })])] };
  const { r, st, b } = report('w3-l3', p);
  check('Musterlösung alle Karten, ' + st + '★ (' + r.tick + ' Takte, ' + b + ' Blöcke)', r.status === 'won' && st === 3, r);
  const r2 = SW.simulate(L('w3-l3'), { C1: [untilGoal([c('if', { cond: sens('light_red'), then: [W()], else: [c('forward')] })])] });
  check('nur Ampel beachtet → Fußgänger gefährdet', r2.status === 'failed' && /Fußgänger/.test(r2.message), r2);
}

console.log('W3-L4 Abstand');
{
  const p = { C1: [untilGoal([c('if', { cond: cmp(sens('distance'), 'GT', num(1)), then: [c('forward')], else: [W()] })])] };
  const { r, st, b } = report('w3-l4', p);
  check('Musterlösung alle Karten, ' + st + '★ (' + r.tick + ' Takte, ' + b + ' Blöcke)', r.status === 'won' && st === 3, r);
  const p2 = { C1: [untilGoal([c('if', { cond: cmp(sens('distance'), 'GT', num(0)), then: [c('forward')], else: [W()] })])] };
  const r2 = SW.simulate(L('w3-l4'), p2);
  check('Abstand > 0 reicht nicht → Sicherheitsabstand', r2.status === 'failed' && /Sicherheitsabstand/.test(r2.message), r2);
  const r3 = SW.simulate(L('w3-l4'), { C1: [untilGoal([c('forward')])] });
  check('ohne Abstand → Auffahrunfall oder Abstand unterschritten', r3.status === 'failed', r3);
}

console.log('W3-L5 Rechts vor links');
{
  const p = { C1: [untilGoal([c('if', { cond: sens('car_right'), then: [W()], else: [c('forward')] })])] };
  const { r, st, b } = report('w3-l5', p);
  check('Musterlösung alle Karten, ' + st + '★ (' + r.tick + ' Takte, ' + b + ' Blöcke)', r.status === 'won' && st === 3, r);
  for (let i = 0; i < 3; i++) {
    const lvl = Object.assign({}, L('w3-l5'), { variants: [L('w3-l5').variants[i]] });
    const r2 = SW.simulate(lvl, { C1: [untilGoal([c('forward')])] });
    check('Karte ' + (i + 1) + ' ohne Vorfahrtprüfung scheitert', r2.status === 'failed' && /Vorfahrt|Unfall/.test(r2.message), r2);
  }
}

console.log('W3-L6 Lieferfahrt');
{
  const at = n => sens('at_place', n);
  const p = { C1: [
    c('set', { name: 'ziel', value: num(1) }),
    c('forever', { body: [
      c('if', { cond: and(at('Depot'), not(sens('carrying'))), then: [c('grab')] }),
      c('if', { cond: and(and(at('Kunde 1'), sens('carrying')), cmp(v('ziel'), 'EQ', num(1))), then: [c('drop'), c('set', { name: 'ziel', value: num(2) })] }),
      c('if', { cond: and(and(at('Kunde 2'), sens('carrying')), cmp(v('ziel'), 'EQ', num(2))), then: [c('drop'), c('set', { name: 'ziel', value: num(1) })] }),
      lane()
    ] })
  ] };
  const { r, st, b } = report('w3-l6', p);
  check('Zustandsautomat liefert 4, ' + st + '★ (' + r.tick + ' Takte, ' + b + ' Blöcke)', r.status === 'won', r);
  const naive = { C1: [c('forever', { body: [
    c('if', { cond: and(at('Depot'), not(sens('carrying'))), then: [c('grab')] }),
    c('if', { cond: and(at('Kunde 1'), sens('carrying')), then: [c('drop')] }),
    c('if', { cond: and(at('Kunde 2'), sens('carrying')), then: [c('drop')] }),
    lane()
  ] })] };
  const r2 = SW.simulate(L('w3-l6'), naive);
  check('ohne Zustand → falscher Kunde', r2.status === 'failed' && /Falscher Kunde/.test(r2.message), r2);
}

console.log('W3-L7 Einparken');
{
  const p = { C1: [
    c('set', { name: 'lücke', value: num(0) }),
    c('until', { cond: cmp(v('lücke'), 'EQ', num(2)), body: [
      c('forward'),
      c('if', { cond: sens('spot_right'), then: [c('change', { name: 'lücke', value: num(1) })], else: [c('set', { name: 'lücke', value: num(0) })] })
    ] }),
    T('R'), c('forward')
  ] };
  const { r, st, b } = report('w3-l7', p);
  check('Musterlösung alle Karten, ' + st + '★ (' + r.tick + ' Takte, ' + b + ' Blöcke)', r.status === 'won' && st === 3, r);
  const first = { C1: [c('until', { cond: sens('spot_right'), body: [c('forward')] }), T('R'), c('forward')] };
  const r2 = SW.simulate(L('w3-l7'), first);
  check('erste freie Einzellücke → zu klein', r2.status === 'failed' && /zu klein/.test(r2.message), r2);
}

console.log('W3-L8 Robotaxi');
{
  const at = n => sens('at_place', n);
  const p = { C1: [c('forever', { body: [
    c('if', { cond: and(at('Haltestelle A'), not(sens('carrying'))), then: [c('until', { cond: sens('item_ready'), body: [] }), c('grab')] }),
    c('if', { cond: and(at('Haltestelle B'), sens('carrying')), then: [c('drop')] }),
    c('if', { cond: or(or(sens('light_red'), sens('ped_ahead')), cmp(sens('distance'), 'LT', num(2))), then: [W()], else: [lane()] })
  ] })] };
  const { r, st, b } = report('w3-l8', p);
  check('Beispiellösung: ' + st + '★ (' + r.tick + ' Takte, ' + b + ' Blöcke)', r.status === 'won', r);
  const careless = { C1: [c('forever', { body: [
    c('if', { cond: and(at('Haltestelle A'), not(sens('carrying'))), then: [c('until', { cond: sens('item_ready'), body: [] }), c('grab')] }),
    c('if', { cond: and(at('Haltestelle B'), sens('carrying')), then: [c('drop')] }),
    lane()
  ] })] };
  const r2 = SW.simulate(L('w3-l8'), careless);
  check('ohne Verkehrsregeln scheitert die Fahrt (' + r2.message + ')', r2.status === 'failed', r2);
}

console.log('\n' + pass + ' bestanden, ' + fail + ' fehlgeschlagen');
process.exit(fail ? 1 : 0);
