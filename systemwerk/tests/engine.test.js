// Engine-Tests ohne Browser:  node systemwerk/tests/engine.test.js
'use strict';
const path = require('path');
require(path.join(__dirname, '../js/engine.js'));
require(path.join(__dirname, '../js/levels.js'));
const SW = globalThis.SW;

let pass = 0, fail = 0;
function check(name, cond, info) {
  if (cond) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FEHL ' + name + (info ? '  → ' + JSON.stringify(info) : '')); }
}
const L = id => SW.LEVELS.find(l => l.id === id);
const c = (type, extra) => Object.assign({ type, id: type + Math.random().toString(36).slice(2, 6) }, extra || {});
const fwd = n => Array.from({ length: n }, () => c('forward'));

console.log('Level 1');
{
  const prog = [c('grab'), ...fwd(4), c('drop')];
  const r = SW.simulate(L('w1-l1'), { D1: prog });
  check('Musterlösung gewinnt', r.status === 'won', r);
  check('3 Sterne', SW.stars(L('w1-l1'), r, { D1: prog }) === 3, { tick: r.tick });
  const r2 = SW.simulate(L('w1-l1'), { D1: [c('grab'), ...fwd(3), c('drop')] });
  check('ein Feld zu kurz → beendet ohne Erfolg', r2.status === 'failed', r2);
  const r3 = SW.simulate(L('w1-l1'), { D1: [c('grab'), ...fwd(5)] });
  check('zu weit → Wand', r3.status === 'failed' && /Wand/.test(r3.message), r3);
  const r4 = SW.simulate(L('w1-l1'), { D1: [c('forward'), c('grab')] });
  check('greift ins Leere', r4.status === 'failed' && /Leere/.test(r4.message), r4);
  const rep = [c('grab'), c('repeat', { times: 4, body: [c('forward')] }), c('drop')];
  check('mit Wiederholung', SW.simulate(L('w1-l1'), { D1: rep }).status === 'won');
}

console.log('Level 2');
{
  const prog = [c('grab'), ...fwd(3), c('drop'), c('wait_item'), c('grab'), c('turn', { dir: 'R' }), ...fwd(2), c('drop')];
  const r = SW.simulate(L('w1-l2'), { D1: prog });
  check('Musterlösung gewinnt', r.status === 'won', r);
  check('Sterne ' + SW.stars(L('w1-l2'), r, { D1: prog }) + ' (Takte ' + r.tick + ')', SW.stars(L('w1-l2'), r, { D1: prog }) === 3);
  const early = [c('grab'), ...fwd(3), c('drop'), c('grab')];
  const r2 = SW.simulate(L('w1-l2'), { D1: early });
  check('zu früh gegriffen', r2.status === 'failed' && /arbeitet noch/.test(r2.message), r2);
  const raw = [c('grab'), ...fwd(3), c('turn', { dir: 'R' }), ...fwd(2), c('drop')];
  const r3 = SW.simulate(L('w1-l2'), { D1: raw });
  check('unbearbeitet abgegeben → falsches Teil', r3.status === 'failed' && /Falsches Teil/.test(r3.message), r3);
}

console.log('Schleifen & Fehler');
{
  const lvl = { map: ['#####', '#S.Z#', '#####'], legend: { S: { type: 'source', total: 5, every: 2 }, Z: { type: 'sink' } },
    agents: [{ id: 'D1', kind: 'drone', x: 1, y: 1, dir: 1 }], target: 5, maxTicks: 1000 };
  const loop = [c('forever', { body: [c('wait_item'), c('grab'), ...fwd(2), c('drop'), c('turn', { dir: 'R' }), c('turn', { dir: 'R' }), ...fwd(2), c('turn', { dir: 'R' }), c('turn', { dir: 'R' })] })];
  const r = SW.simulate(lvl, { D1: loop });
  check('Dauerschleife liefert 5 Teile', r.status === 'won' && r.delivered === 5, r);
  const r2 = SW.simulate(lvl, { D1: [c('forever', { body: [] })] });
  check('leere Dauerschleife wird erkannt', r2.status === 'failed' && /leer/.test(r2.message), r2);
  const r3 = SW.simulate(lvl, { D1: [c('drop')] });
  check('ablegen ohne Teil', r3.status === 'failed' && /trägt kein/.test(r3.message), r3);
  const r4 = SW.simulate(lvl, { D1: [c('wait_item'), c('grab'), c('grab')] });
  check('doppelt greifen', r4.status === 'failed' && /schon/.test(r4.message), r4);
}

console.log('Greifarm + Band + automatische Maschine');
{
  // Quelle → Band → Arm greift vom Bandende, legt in Maschine (Ausgang nach Süden) → Band → Abgabe
  const lvl = {
    map: ['#######',
          '#S>>.A#',
          '####.M#',
          '#####v#',
          '#####Z#',
          '#######'],
    legend: { S: { type: 'source', total: 3, every: 4 }, M: { type: 'machine', op: 'pressen', out: 2, time: 8 }, Z: { type: 'sink', accepts: ['pressen'] } },
    agents: [{ id: 'A1', kind: 'arm', x: 5, y: 1, dir: 3 }],
    target: 3, maxTicks: 800
  };
  // S auf (1,1) ist kein Band – Teil bleibt liegen. Daher Quelle direkt auf Band setzen:
  lvl.map[1] = '#>>>.A#';
  lvl.legend = Object.assign({}, lvl.legend);
  // Quelle an (1,1) über eigenes Zeichen ist hier nicht nötig: Quelle neben das Band
  lvl.map[1] = '#S>>.A#';
  lvl.legend.S = { type: 'source', total: 3, every: 4 };
  const prog = [c('repeat', { times: 3, body: [c('wait_item'), c('grab'), c('turn', { dir: 'L' }), c('drop'), c('turn', { dir: 'R' })] })];
  const r = SW.simulate(lvl, { A1: prog });
  // Hinweis: Quelle ist kein Band → Teile bleiben auf der Quelle liegen; der Arm erreicht sie nicht. Erwartet: Misserfolg.
  check('Teile auf Nicht-Band bleiben liegen (erwarteter Misserfolg)', r.status === 'failed', r);

  // Quelle, die auf ein Band ausgibt: Quelle selbst ist Band-Start → Ausgaberichtung via out
  const lvl2 = JSON.parse(JSON.stringify(lvl));
  lvl2.legend.S = { type: 'source', total: 3, every: 4, out: 1 };
  const r2 = SW.simulate(lvl2, { A1: prog });
  check('Quelle mit Ausgang aufs Band, Arm + Maschine + Band → 3 Teile', r2.status === 'won', r2);
}

console.log('Programmierbare Maschine');
{
  const lvl = {
    map: ['#######', '#S.M.Z#', '#######'],
    legend: { S: { type: 'source', total: 1 }, M: { type: 'machine', out: 1, time: 6 }, Z: { type: 'sink', accepts: ['schneiden', 'pressen'] } },
    agents: [{ id: 'D1', kind: 'drone', x: 1, y: 1, dir: 1 }, { id: 'M1', kind: 'machine', x: 3, y: 1 }],
    target: 1, maxTicks: 600
  };
  const drone = [c('grab'), ...fwd(2), c('drop'), c('forward'), c('wait_item'), c('grab'), c('forward'), c('drop')];
  const mach = [c('m_wait'), c('process', { op: 'schneiden' }), c('process', { op: 'pressen' }), c('eject')];
  const r = SW.simulate(lvl, { D1: drone, M1: mach });
  check('Maschine schneidet, presst, gibt aus; Drohne liefert', r.status === 'won', r);
  const mach2 = [c('m_wait'), c('process', { op: 'pressen' }), c('process', { op: 'schneiden' }), c('eject')];
  const r2 = SW.simulate(lvl, { D1: drone, M1: mach2 });
  check('falsche Reihenfolge erkannt', r2.status === 'failed' && /Falsches Teil/.test(r2.message), r2);
}

console.log('Kollision');
{
  const lvl = { map: ['#####', '#...#', '#####'], legend: {}, agents: [{ id: 'D1', kind: 'drone', x: 1, y: 1, dir: 1 }, { id: 'D2', kind: 'drone', x: 3, y: 1, dir: 3 }], target: 1, maxTicks: 100 };
  const r = SW.simulate(lvl, { D1: [c('forward')], D2: [c('forward')] });
  check('Drohnen stoßen zusammen', r.status === 'failed' && /zusammengestoßen/.test(r.message), r);
}

console.log('Determinismus');
{
  const prog = [c('grab'), ...fwd(3), c('drop'), c('wait_item'), c('grab'), c('turn', { dir: 'R' }), ...fwd(2), c('drop')];
  const a = SW.simulate(L('w1-l2'), { D1: prog }), b = SW.simulate(L('w1-l2'), { D1: prog });
  check('gleiches Ergebnis bei Wiederholung', a.tick === b.tick && a.status === b.status);
}

console.log('\n' + pass + ' bestanden, ' + fail + ' fehlgeschlagen');
process.exit(fail ? 1 : 0);
