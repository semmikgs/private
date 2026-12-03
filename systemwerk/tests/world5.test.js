// Welt 5 – Musterlösungen und typische Fehler:  node systemwerk/tests/world5.test.js
'use strict';
const path = require('path');
require(path.join(__dirname, '../js/engine.js'));
require(path.join(__dirname, '../js/levels.js'));
require(path.join(__dirname, '../js/levels-w5.js'));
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
const T = d => c('turn', { dir: d });
const W = () => c('wait', { ticks: 1 });
const rep = (n, body) => c('repeat', { times: n, body });
const fly = mode => c('fly', { mode });
const setv = (name, value) => c('set', { name, value });
function report(id, prog) {
  const progs = { SWARM: prog };
  const r = SW.simulate(L(id), progs);
  const st = SW.stars(L(id), r, progs);
  return { r, st, b: SW.countBlocks(prog) };
}
const learn = (a, b) => [
  c('if', { cond: cmp(v(a), 'LT', v(b)), then: [c('route', { route: 'A' }), setv(a, sens('last_time'))], else: [c('route', { route: 'B' }), setv(b, sens('last_time'))] })
];

console.log('W5-L1 Ein Programm für alle');
{
  const p = [rep(3, [c('wait_item'), c('grab'), rep(6, [c('forward')]), c('drop'), T('R'), T('R'), rep(6, [c('forward')]), T('R'), T('R')])];
  const { r, st, b } = report('w5-l1', p);
  check('vier Drohnen, ein Programm: ' + st + '★ (' + r.tick + ' Takte, ' + b + ' Blöcke)', r.status === 'won' && st === 3, r);
}

console.log('W5-L2 Ausweichen');
{
  const flyStep = c('if', { cond: sens('path_ahead'), then: [c('forward')], else: [T('R')] });
  const p = [c('forever', { body: [
    c('if', { cond: and(sens('item_ready'), not(sens('carrying'))), then: [c('grab')] }),
    c('if', { cond: and(sens('here', 'Abgabe'), sens('carrying')), then: [c('drop')] }),
    c('if', { cond: sens('drone_ahead'), then: [W()], else: [flyStep] })
  ] })];
  const { r, st, b } = report('w5-l2', p);
  check('mit Ausweichregel: ' + st + '★ (' + r.tick + ' Takte, ' + b + ' Blöcke)', r.status === 'won' && st === 3, r);
  const p2 = [c('forever', { body: [
    c('if', { cond: and(sens('item_ready'), not(sens('carrying'))), then: [c('grab')] }),
    c('if', { cond: and(sens('here', 'Abgabe'), sens('carrying')), then: [c('drop')] }),
    c('if', { cond: sens('path_ahead'), then: [c('forward')], else: [T('R')] })
  ] })];
  const r2 = SW.simulate(L('w5-l2'), { SWARM: p2 });
  check('ohne Regel → Zusammenstoß', r2.status === 'failed' && /zusammengestoßen/.test(r2.message), r2);
}

console.log('W5-L3 Duftspur');
{
  const prog = trail => [c('forever', { body: [
    c('if', { cond: sens('carrying'),
      then: [c('if', { cond: sens('here', 'Basis'), then: [c('drop')], else: trail ? [c('mark'), fly('home')] : [fly('home')] })],
      else: [c('if', { cond: sens('item_ready'), then: [c('grab')], else: trail ? [c('if', { cond: sens('trail_near'), then: [fly('trail')], else: [fly('random')] })] : [fly('random')] })] })
  ] })];
  const a = report('w5-l3', prog(true));
  check('mit Duftspur: ' + a.st + '★ (' + a.r.tick + ' Takte, ' + a.b + ' Blöcke)', a.r.status === 'won', a.r);
  const b = SW.simulate(L('w5-l3'), { SWARM: prog(false) });
  check('ohne Spur langsamer oder gescheitert (' + b.status + ', ' + b.tick + ' Takte)', b.status !== 'won' || b.tick > a.r.tick, b);
  console.log('     → Spur ' + a.r.tick + ' Takte, nur Zufall ' + b.tick + ' Takte');
}

console.log('W5-L4 Erfahrung');
{
  const p = [setv('zeitA', num(0)), setv('zeitB', num(0)), c('forever', { body: learn('zeitA', 'zeitB') })];
  const { r, st, b } = report('w5-l4', p);
  check('Lernen: ' + st + '★ (' + r.tick + ' Takte, ' + b + ' Blöcke)', r.status === 'won', r);
  const onlyA = SW.simulate(L('w5-l4'), { SWARM: [c('forever', { body: [c('route', { route: 'A' })] })] });
  check('nur Route A scheitert auf Karte ' + (onlyA.variant + 1), onlyA.status === 'failed', onlyA);
  const onlyB = SW.simulate(L('w5-l4'), { SWARM: [c('forever', { body: [c('route', { route: 'B' })] })] });
  check('nur Route B scheitert auf Karte ' + (onlyB.variant + 1), onlyB.status === 'failed', onlyB);
  const pess = [setv('zeitA', num(999)), setv('zeitB', num(999)), c('forever', { body: learn('zeitA', 'zeitB') })];
  const rp = SW.simulate(L('w5-l4'), { SWARM: pess });
  check('Start mit 999 probiert nie beide → scheitert', rp.status === 'failed', rp);
}

console.log('W5-L5 Ausprobieren');
{
  const greedy = [setv('zeitA', num(0)), setv('zeitB', num(0)), c('forever', { body: learn('zeitA', 'zeitB') })];
  const g = SW.simulate(L('w5-l5'), { SWARM: greedy });
  check('nur Ausnutzen scheitert (' + g.delivered + ' Pakete)', g.status === 'failed', g);
  const explore = [setv('zeitA', num(0)), setv('zeitB', num(0)), c('forever', { body: [
    c('if', { cond: cmp({ type: 'random', a: num(1), b: num(5) }, 'EQ', num(1)), then: [setv('zeitA', num(0)), setv('zeitB', num(0))] }),
    ...learn('zeitA', 'zeitB')
  ] })];
  const { r, st, b } = report('w5-l5', explore);
  check('mit Erkunden: ' + st + '★ (' + r.tick + ' Takte, ' + r.delivered + ' Pakete, ' + b + ' Blöcke)', r.status === 'won', r);
}

console.log('W5-L6 Schwarmwissen');
{
  const shared = [c('forever', { body: learn('schwarmA', 'schwarmB') })];
  const { r, st, b } = report('w5-l6', shared);
  check('Schwarmwissen gewinnt: ' + st + '★ (' + r.tick + ' Takte, ' + r.delivered + ', ' + b + ' Blöcke)', r.status === 'won' && st === 3, r);
  const own = [setv('zeitA', num(0)), setv('zeitB', num(0)), c('forever', { body: learn('zeitA', 'zeitB') })];
  const o = SW.simulate(L('w5-l6'), { SWARM: own });
  check('eigenes Gedächtnis scheitert (' + o.delivered + ' Pakete, Karte ' + (o.variant + 1) + ')', o.status === 'failed', o);
  const reset = [setv('schwarmA', num(0)), setv('schwarmB', num(0))].concat(shared);
  const rr = SW.simulate(L('w5-l6'), { SWARM: reset });
  console.log('     → Schwarmwissen, aber jede Drohne setzt auf 0: ' + rr.status + ' (' + rr.delivered + ')');
}

console.log('W5-L7 Selbstheilung');
{
  const p = [c('forever', { body: [c('if', { cond: cmp(sens('energy'), 'LT', num(25)), then: [c('charge')], else: [c('route', { route: 'A' })] })] })];
  const { r, st, b } = report('w5-l7', p);
  check('mit Laden: ' + st + '★ (' + r.tick + ' Takte, ' + b + ' Blöcke)', r.status === 'won', r);
  const r2 = SW.simulate(L('w5-l7'), { SWARM: [c('forever', { body: [c('route', { route: 'A' })] })] });
  check('ohne Laden → Absturz', r2.status === 'failed' && /Akku/.test(r2.message), r2);
}

console.log('W5-L8 Waldbrand');
{
  const p = [c('forever', { body: [
    c('if', { cond: cmp(sens('water'), 'EQ', num(0)),
      then: [c('if', { cond: sens('here', 'See'), then: [c('refill')], else: [fly('lake')] })],
      else: [c('if', { cond: sens('here', 'Feuer'), then: [c('extinguish')], else: [fly('fire')] })] })
  ] })];
  const { r, st, b } = report('w5-l8', p);
  check('Löschregel: ' + st + '★ (' + r.tick + ' Takte, ' + b + ' Blöcke)', r.status === 'won', r);
  const r2 = SW.simulate(L('w5-l8'), { SWARM: [c('forever', { body: [fly('random')] })] });
  check('ohne Löschen → außer Kontrolle', r2.status === 'failed' && /außer Kontrolle/.test(r2.message), r2);
}

console.log('\n' + pass + ' bestanden, ' + fail + ' fehlgeschlagen');
process.exit(fail ? 1 : 0);
