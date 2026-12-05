/* Systemwerk – Mars-Kolonie (freies Spiel): Simulation
 * Läuft ohne Grafik (testbar mit Node). Jedes Objekt der Kolonie hat ein eigenes Blockly-Programm,
 * alle Programme laufen gleichzeitig. Die Programmausführung nutzt die Generatoren der Systemwerk-Engine.
 */
(function (global) {
  'use strict';
  const SW = global.SW = global.SW || {};
  const C = SW.Colony = SW.Colony || {};

  /* ---------- Konstanten ---------- */
  const SOL = 300;                 // Takte pro Sol (Marstag)
  const RES = {
    eis: { name: 'Eis', color: '#bae6fd' }, erz: { name: 'Eisenerz', color: '#b45309' }, silizium: { name: 'Silizium', color: '#a78bfa' },
    stahl: { name: 'Stahl', color: '#cbd5e1' }, wasser: { name: 'Wasser', color: '#38bdf8' }, zelle: { name: 'Solarzelle', color: '#1d4ed8' }
  };
  const RAW = ['eis', 'erz', 'silizium'];
  const RECIPES = {
    stahl: { name: 'Stahl', input: { erz: 2 }, out: 1, ticks: 20, energy: 3 },
    wasser: { name: 'Wasser', input: { eis: 1 }, out: 1, ticks: 10, energy: 1.5 },
    zelle: { name: 'Solarzelle', input: { silizium: 2 }, out: 1, ticks: 30, energy: 4 }
  };
  const KINDS = {
    base: { name: 'Basis', icon: '🏠', cost: null, programmable: false, info: 'Lager und Ladestation der Kolonie. Hier wird geliefert und geladen.' },
    drone: { name: 'Drohne', icon: '🚁', cost: { stahl: 4, zelle: 1 }, programmable: true, info: 'Fliegt, baut ab und transportiert bis zu 5 Einheiten. Braucht Akku.' },
    drill: { name: 'Bohrer', icon: '⛏️', cost: { stahl: 5 }, programmable: true, onDeposit: true, info: 'Steht auf einem Vorkommen und bohrt Rohstoffe in seinen Puffer (max. 10).' },
    solar: { name: 'Solarfeld', icon: '☀️', cost: { stahl: 3, zelle: 2 }, programmable: true, info: 'Erzeugt tagsüber Strom. Im Sturm einklappen, sonst wird es beschädigt.' },
    battery: { name: 'Akku', icon: '🔋', cost: { stahl: 4, zelle: 1 }, programmable: false, info: 'Speichert 200 Energie für die Nacht.' },
    refinery: { name: 'Raffinerie', icon: '🏭', cost: { stahl: 8, zelle: 2 }, programmable: true, info: 'Verarbeitet Rohstoffe: Erz → Stahl, Eis → Wasser, Silizium → Solarzelle.' },
    habitat: { name: 'Habitat', icon: '🛖', cost: { stahl: 10, zelle: 2 }, programmable: true, info: 'Wohnmodul. Muss zwischen 15 und 28 °C gehalten werden – die Heizung kostet Strom.' }
  };
  const DIFF = {
    entdecker: { name: 'Entdecker', stock: { stahl: 30, zelle: 8 }, stormEvery: [3, 5], stormLen: [40, 70], damage: 0.5, rewind: true },
    kolonist: { name: 'Kolonist', stock: { stahl: 22, zelle: 5 }, stormEvery: [2, 4], stormLen: [50, 90], damage: 0.8, rewind: true },
    hardcore: { name: 'Hardcore', stock: { stahl: 16, zelle: 4 }, stormEvery: [1.5, 3], stormLen: [60, 110], damage: 1.2, rewind: false }
  };
  const TARGETS = {
    base: 'Basis', drill: 'nächster Bohrer', drill_full: 'vollster Bohrer', refinery: 'Raffinerie', habitat: 'Habitat',
    eis: 'nächstes Eis-Vorkommen', erz: 'nächstes Erz-Vorkommen', silizium: 'nächstes Silizium-Vorkommen'
  };
  Object.assign(C, { SOL, RES, RAW, RECIPES, KINDS, DIFF, TARGETS });

  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  /* ---------- Karte ---------- */
  function makeMap(seed, size) {
    const rnd = mulberry32(seed);
    const N = size;
    // Value-Noise mit zwei Oktaven
    const grid = (g) => { const a = []; for (let i = 0; i <= g; i++) { a.push([]); for (let j = 0; j <= g; j++) a[i].push(rnd()); } return a; };
    const g1 = grid(5), g2 = grid(11);
    const sample = (g, n, x, y) => {
      const fx = x / N * n, fy = y / N * n, ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
      const s = t => t * t * (3 - 2 * t);
      const a = g[iy][ix], b = g[iy][ix + 1], c = g[iy + 1][ix], d = g[iy + 1][ix + 1];
      return (a + (b - a) * s(tx)) * (1 - s(ty)) + (c + (d - c) * s(tx)) * s(ty);
    };
    const tiles = [];
    const c = N / 2;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      let h = sample(g1, 5, x, y) * 0.75 + sample(g2, 11, x, y) * 0.35;
      const dc = Math.hypot(x - c, y - c);
      if (dc < 6) h = h * (dc / 6) + 0.45 * (1 - dc / 6);   // flacher Landeplatz in der Mitte
      tiles.push({ h, type: h > 0.86 ? 'rock' : 'sand', dep: null, amount: 0 });
    }
    // Krater
    for (let k = 0; k < 6; k++) {
      const kx = 4 + rnd() * (N - 8), ky = 4 + rnd() * (N - 8), r = 2 + rnd() * 3;
      if (Math.hypot(kx - c, ky - c) < 9) continue;
      for (let y = Math.floor(ky - r - 1); y <= ky + r + 1; y++) for (let x = Math.floor(kx - r - 1); x <= kx + r + 1; x++) {
        if (x < 0 || y < 0 || x >= N || y >= N) continue;
        const d = Math.hypot(x - kx, y - ky), t = tiles[y * N + x];
        if (d < r) { t.h -= 0.25 * (1 - d / r); t.type = 'sand'; }
        else if (d < r + 1) t.h += 0.08;
      }
    }
    // Vorkommen (Cluster), das erste jeder Sorte in Reichweite der Basis
    const place = (dep, count, near) => {
      for (let k = 0; k < count; k++) {
        let cx, cy, tries = 0;
        do {
          const ang = rnd() * Math.PI * 2, r = near && k === 0 ? 6 + rnd() * 3 : 8 + rnd() * (N / 2 - 10);
          cx = Math.round(c + Math.cos(ang) * r); cy = Math.round(c + Math.sin(ang) * r); tries++;
        } while (tries < 50 && (cx < 2 || cy < 2 || cx >= N - 2 || cy >= N - 2 || tiles[cy * N + cx].dep));
        const n = 3 + Math.floor(rnd() * 4);
        for (let i = 0; i < n; i++) {
          const x = clamp(cx + Math.round((rnd() - 0.5) * 3), 1, N - 2), y = clamp(cy + Math.round((rnd() - 0.5) * 3), 1, N - 2);
          const t = tiles[y * N + x];
          if (Math.hypot(x - c, y - c) < 3) continue;
          t.type = 'sand'; t.dep = dep; t.amount = 40 + Math.floor(rnd() * 40);
        }
      }
    };
    place('eis', 4, true); place('erz', 4, true); place('silizium', 3, true);
    return { size: N, tiles };
  }

  /* ---------- Kolonie ---------- */
  class Colony {
    constructor(opts) {
      opts = opts || {};
      this.seed = opts.seed || 1234;
      this.size = opts.size || 40;
      this.diffKey = opts.difficulty || 'entdecker';
      this.diff = DIFF[this.diffKey];
      this.map = makeMap(this.seed, this.size);
      this.rng = mulberry32(this.seed ^ 0x5eed);
      this.tick = Math.round(SOL * 0.25);   // Start am Morgen
      this.stock = { eis: 0, erz: 0, silizium: 0, stahl: 0, wasser: 0, zelle: 0 };
      Object.assign(this.stock, this.diff.stock);
      this.grid = { stored: 80, cap: 100, prod: 0, use: 0, short: false };
      this.entities = [];
      this.nextId = 1;
      this.log = [];
      this.events = [];
      this.storm = null;           // { start, end }
      this.nextStorm = this.tick + this.rollStormGap();
      this.stats = { delivered: {}, produced: {}, shortTicks: 0 };
      this.goals = C.GOALS ? C.GOALS.map(g => ({ id: g.id, done: false, progress: 0 })) : [];
      const c = Math.floor(this.size / 2);
      this.add('base', c, c);
      this.add('drone', c + 1.5, c + 0.5);
      this.add('solar', c - 2, c + 1);
    }

    rollStormGap() { const [a, b] = this.diff.stormEvery; return Math.round((a + this.rng() * (b - a)) * SOL); }

    /* --- Karte --- */
    tileAt(x, y) { x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= this.size || y >= this.size) return null; return this.map.tiles[y * this.size + x]; }
    entityAt(x, y) { return this.entities.find(e => e.kind !== 'drone' && Math.round(e.x) === Math.round(x) && Math.round(e.y) === Math.round(y)); }
    canBuild(kind, x, y) {
      const t = this.tileAt(x, y), k = KINDS[kind];
      if (!t) return 'außerhalb der Karte';
      if (kind === 'drone') return null;
      if (t.type === 'rock') return 'Felsen – hier kann nicht gebaut werden';
      if (this.entityAt(x, y)) return 'Feld ist belegt';
      if (k.onDeposit && !t.dep) return 'Ein Bohrer muss auf einem Vorkommen stehen';
      if (!k.onDeposit && t.dep) return 'Auf Vorkommen kann nur ein Bohrer gebaut werden';
      return null;
    }
    affordable(kind) { const cost = KINDS[kind].cost || {}; return Object.keys(cost).every(r => this.stock[r] >= cost[r]); }
    build(kind, x, y) {
      const why = this.canBuild(kind, x, y);
      if (why) return { ok: false, msg: why };
      if (!this.affordable(kind)) return { ok: false, msg: 'Nicht genug Material' };
      const cost = KINDS[kind].cost || {};
      for (const r in cost) this.stock[r] -= cost[r];
      let e;
      if (kind === 'drone') { const b = this.base(); e = this.add('drone', b.x + 1.2 + this.rng() * 0.6, b.y + 1.2 + this.rng() * 0.6); }
      else { e = this.add(kind, Math.round(x), Math.round(y)); e.building = 30; }
      this.note('🛠 ' + e.label + ' gebaut.');
      this.emit('build', { id: e.id });
      return { ok: true, entity: e };
    }
    demolish(id) {
      const e = this.get(id); if (!e || e.kind === 'base') return false;
      const cost = KINDS[e.kind].cost || {};
      for (const r in cost) this.stock[r] += Math.floor(cost[r] / 2);
      this.entities = this.entities.filter(x => x !== e);
      this.recalcCap();
      this.note('♻ ' + e.label + ' abgebaut (die Hälfte des Materials zurück).');
      return true;
    }

    add(kind, x, y, extra) {
      const count = this.entities.filter(e => e.kind === kind).length + 1;
      const e = Object.assign({
        id: this.nextId++, kind, x, y, label: KINDS[kind].name + (kind === 'base' ? '' : ' ' + count),
        hp: 100, program: [], state: null, gen: null, ctx: null, busy: 0, action: null, blockId: null,
        waiting: false, error: null, running: false, building: 0, anim: null
      }, extra || {});
      if (kind === 'drone') Object.assign(e, { battery: 100, cargo: null, target: null, heading: 0 });
      if (kind === 'drill') Object.assign(e, { buffer: 0, res: (this.tileAt(x, y) || {}).dep, drilling: false });
      if (kind === 'solar') Object.assign(e, { open: true });
      if (kind === 'refinery') Object.assign(e, { input: { eis: 0, erz: 0, silizium: 0 }, output: null, outN: 0, recipe: null });
      if (kind === 'habitat') Object.assign(e, { temp: 18, heat: 0 });
      this.entities.push(e);
      this.recalcCap();
      return e;
    }
    get(id) { return this.entities.find(e => e.id === id); }
    base() { return this.entities.find(e => e.kind === 'base'); }
    recalcCap() { this.grid.cap = 100 + 200 * this.entities.filter(e => e.kind === 'battery' && !e.building).length; this.grid.stored = Math.min(this.grid.stored, this.grid.cap); }

    note(msg, kind) { this.log.push({ tick: this.tick, msg, kind: kind || 'info' }); if (this.log.length > 200) this.log.shift(); }
    emit(type, data) { this.events.push(Object.assign({ type, tick: this.tick }, data || {})); }

    /* --- Zeit, Licht, Wetter --- */
    get sol() { return Math.floor(this.tick / SOL) + 1; }
    get phase() { return (this.tick % SOL) / SOL; }
    daylight(t) {
      const p = ((t == null ? this.tick : t) % SOL) / SOL;
      if (p < 0.2 || p > 0.8) return 0;
      return Math.sin(Math.PI * (p - 0.2) / 0.6);
    }
    isNight() { return this.daylight() < 0.05; }
    outsideTemp() { return -80 + 60 * this.daylight() - (this.storm ? 10 : 0); }
    stormActive() { return !!this.storm; }
    stormWarning() { return !this.storm && this.nextStorm - this.tick <= 60; }

    updateWeather() {
      if (this.storm && this.tick >= this.storm.end) {
        this.storm = null; this.nextStorm = this.tick + this.rollStormGap();
        this.note('🌤 Der Staubsturm ist vorbei.'); this.emit('stormEnd');
      }
      if (!this.storm && this.tick === this.nextStorm - 60) { this.note('⚠ Sturmwarnung: In Kürze zieht ein Staubsturm auf!', 'warn'); this.emit('stormWarn'); }
      if (!this.storm && this.tick >= this.nextStorm) {
        const [a, b] = this.diff.stormLen;
        this.storm = { start: this.tick, end: this.tick + Math.round(a + this.rng() * (b - a)) };
        this.note('🌪 Staubsturm! Solarfelder einklappen.', 'warn'); this.emit('stormStart');
      }
    }

    /* --- Energie --- */
    draw(amount) {
      if (this.grid.stored >= amount) { this.grid.stored -= amount; this.grid.use += amount; return true; }
      this.grid.short = true;
      return false;
    }
    updateEnergy() {
      const g = this.grid;
      g.lastProd = g.prod; g.lastUse = g.use;
      g.prod = 0; g.use = 0;
      let p = 0.12;    // kleiner Radioisotopen-Generator der Basis
      const light = this.daylight() * (this.storm ? 0.15 : 1);
      for (const e of this.entities) {
        if (e.building) continue;
        if (e.kind === 'solar' && e.open && e.hp > 0) p += 0.55 * light * e.hp / 100;
        if (e.kind === 'solar' && e.open && this.storm && e.hp > 0) {
          e.hp = Math.max(0, e.hp - this.diff.damage);
          if (e.hp === 0) { this.note('💥 ' + e.label + ' wurde vom Sturm zerstört! (Reparieren kostet Stahl)', 'bad'); this.emit('broken', { id: e.id }); }
          this.stormDamage = true;
        }
      }
      g.prod = p;
      g.stored = Math.min(g.cap, g.stored + p);
      // Grundverbrauch
      const idle = { refinery: 0.03, drill: 0.01, habitat: 0.02 };
      for (const e of this.entities) if (!e.building && idle[e.kind]) this.draw(idle[e.kind]);
    }

    /* --- Programme --- */
    setProgram(id, program, state) {
      const e = this.get(id); if (!e) return;
      e.program = program || []; if (state !== undefined) e.state = state;
      this.restart(e);
    }
    restart(e) {
      e.ctx = { actions: 0, evals: 0, agentId: e.id, agent: e, world: this, vars: {}, defs: e.program.defs || {}, events: (e.program.events || []).map(x => Object.assign({}, x)) };
      e.gen = SW.runList(e.program, e.ctx);
      e.busy = 0; e.action = null; e.blockId = null; e.waiting = false; e.error = null; e.retry = false; e.status = null; e.running = e.program.length > 0;
      if (e.kind === 'drill') e.drilling = false;
    }
    stopProgram(e) { e.gen = null; e.running = false; e.busy = 0; e.action = null; e.waiting = false; e.blockId = null; }
    fault(e, msg, blockId) {
      e.error = { msg, blockId: blockId || e.blockId };
      this.stopProgram(e);
      this.note('❌ ' + e.label + ': ' + msg, 'bad');
      this.emit('fault', { id: e.id });
    }
    rand() { return this.rng(); }

    runEntity(e) {
      if (!e.gen || e.building) return;
      if (e.busy > 0) {
        if (!this.continueAction(e)) return;
        e.busy--;
        if (e.busy > 0) return;
        if (e.retry) { e.retry = false; this.beginAction(e, e.action); return; }
        this.finishAction(e);
        if (!e.gen) return;
      }
      if (e.waiting) { if (!this.waitDone(e)) return; e.waiting = false; }
      let r;
      e.ctx.evals = 0;
      try { r = e.gen.next(); }
      catch (err) { if (err instanceof SW.SWError) { this.fault(e, err.message, err.blockId); return; } throw err; }
      if (r.done) { e.running = false; e.gen = null; e.action = null; e.blockId = null; return; }
      this.beginAction(e, r.value);
    }

    // Ziele für Drohnen
    findTarget(e, t) {
      const list = this.entities.filter(x => !x.building);
      const nearest = arr => arr.sort((a, b) => dist(e, a) - dist(e, b))[0] || null;
      if (t === 'base') return this.base();
      if (t === 'drill') return nearest(list.filter(x => x.kind === 'drill'));
      if (t === 'drill_full') return list.filter(x => x.kind === 'drill').sort((a, b) => b.buffer - a.buffer || dist(e, a) - dist(e, b))[0] || null;
      if (t === 'refinery') return nearest(list.filter(x => x.kind === 'refinery'));
      if (t === 'habitat') return nearest(list.filter(x => x.kind === 'habitat'));
      if (RAW.includes(t)) {
        let best = null, bd = 1e9;
        for (let y = 0; y < this.size; y++) for (let x = 0; x < this.size; x++) {
          const tile = this.map.tiles[y * this.size + x];
          if (tile.dep === t && tile.amount > 0 && !this.entityAt(x, y)) { const d = Math.hypot(x - e.x, y - e.y); if (d < bd) { bd = d; best = { x, y, deposit: true }; } }
        }
        return best;
      }
      return null;
    }
    // Gebäude, an dem die Drohne gerade steht
    hereBuilding(e) { return this.entities.find(x => x.kind !== 'drone' && !x.building && Math.hypot(x.x - e.x, x.y - e.y) < 0.7) || null; }

    beginAction(e, n) {
      e.action = n; e.blockId = n.id;
      const err = msg => this.fault(e, msg, n.id);
      const drone = e.kind === 'drone';
      switch (n.type) {
        case 'tick': e.busy = 1; return;
        case 'wait': e.busy = Math.max(1, Math.round(n.ticks || 1)); return;
        case 'stop': this.stopProgram(e); return;
        case 'c_fly': {
          if (!drone) return err('Nur Drohnen können fliegen.');
          const t = this.findTarget(e, n.target);
          if (!t) { e.retry = true; e.busy = 5; e.status = 'wartet: kein Ziel „' + TARGETS[n.target] + '“'; return; }
          e.status = null;
          e.target = { x: t.x, y: t.y };
          const d = Math.hypot(t.x - e.x, t.y - e.y);
          e.busy = Math.max(1, Math.ceil(d / 0.5));
          if (d > 0.01) e.heading = Math.atan2(t.y - e.y, t.x - e.x);
          return;
        }
        case 'c_mine': {
          if (!drone) return err('Nur Drohnen können abbauen.');
          const tile = this.tileAt(e.x, e.y);
          if (!tile || !tile.dep || Math.hypot(Math.round(e.x) - e.x, Math.round(e.y) - e.y) > 0.3) return err('Hier ist kein Vorkommen – fliege zuerst zu einem.');
          if (tile.amount <= 0) return err('Dieses Vorkommen ist erschöpft.');
          if (e.cargo && (e.cargo.res !== tile.dep)) return err('Die Drohne hat schon ' + RES[e.cargo.res].name + ' geladen.');
          if (e.cargo && e.cargo.n >= 5) return err('Der Laderaum ist voll (5).');
          if (e.battery < 2) return err('Der Akku ist zu leer zum Abbauen.');
          e.battery -= 2;
          e.busy = 12;
          return;
        }
        case 'c_pickup': {
          if (!drone) return err('Nur Drohnen können etwas aufnehmen.');
          const b = this.hereBuilding(e);
          if (!b) return err('Hier steht kein Gebäude zum Aufnehmen.');
          let res = null, avail = 0;
          if (b.kind === 'drill') { res = b.res; avail = b.buffer; }
          else if (b.kind === 'refinery') { res = b.output; avail = b.outN; }
          else if (b.kind === 'base') return err('Aus der Basis kann nichts aufgenommen werden – sie ist das Lager.');
          else return err(b.label + ' hat nichts zum Aufnehmen.');
          if (!avail) { e.busy = 1; return; }    // nichts da: kurz warten, nichts passiert
          if (e.cargo && e.cargo.res !== res) return err('Die Drohne hat schon ' + RES[e.cargo.res].name + ' geladen.');
          const n2 = Math.min(avail, 5 - (e.cargo ? e.cargo.n : 0));
          if (n2 <= 0) return err('Der Laderaum ist voll (5).');
          if (b.kind === 'drill') b.buffer -= n2; else { b.outN -= n2; if (!b.outN) b.output = null; }
          e.cargo = { res, n: (e.cargo ? e.cargo.n : 0) + n2 };
          e.busy = 4;
          return;
        }
        case 'c_unload': {
          if (!drone) return err('Nur Drohnen können abladen.');
          if (!e.cargo) { e.busy = 1; return; }
          const b = this.hereBuilding(e);
          if (!b) return err('Hier steht kein Gebäude zum Abladen.');
          if (b.kind === 'base') {
            this.stock[e.cargo.res] += e.cargo.n;
            this.stats.delivered[e.cargo.res] = (this.stats.delivered[e.cargo.res] || 0) + e.cargo.n;
            this.emit('deliver', { res: e.cargo.res, n: e.cargo.n });
          } else if (b.kind === 'refinery') {
            if (!RAW.includes(e.cargo.res)) return err('Die Raffinerie nimmt nur Rohstoffe an (Eis, Erz, Silizium).');
            b.input[e.cargo.res] += e.cargo.n;
          } else return err(b.label + ' nimmt nichts an. Abladen geht an der Basis oder der Raffinerie.');
          e.cargo = null;
          e.busy = 4;
          return;
        }
        case 'c_charge': {
          if (!drone) return err('Nur Drohnen haben einen Akku zum Laden.');
          const b = this.hereBuilding(e);
          if (!b || b.kind !== 'base') return err('Laden geht nur an der Basis.');
          e.waiting = true;   // lädt, bis voll
          return;
        }
        case 'c_drill': {
          if (e.kind !== 'drill') return err('Nur ein Bohrer kann bohren.');
          const tile = this.tileAt(e.x, e.y);
          if (tile.amount <= 0) return err('Das Vorkommen ist erschöpft.');
          if (e.buffer >= 10) { e.busy = 1; return; }     // Puffer voll: nichts passiert
          e.busy = 10; e.need = 1.5; e.drilling = true;
          return;
        }
        case 'c_panels': {
          if (e.kind !== 'solar') return err('Nur ein Solarfeld kann sich ein- und ausklappen.');
          const open = n.state === 'out';
          if (e.open !== open) { e.open = open; e.anim = { start: this.tick, open }; e.busy = 5; } else e.busy = 1;
          return;
        }
        case 'c_heat': {
          if (e.kind !== 'habitat') return err('Nur das Habitat hat eine Heizung.');
          const v = Number(n.value);
          if (!isFinite(v)) return err('Die Heizleistung muss eine Zahl sein.');
          e.heat = clamp(Math.round(v), 0, 100);
          e.busy = 1;
          return;
        }
        case 'c_process': {
          if (e.kind !== 'refinery') return err('Nur die Raffinerie kann verarbeiten.');
          const r = RECIPES[n.recipe];
          if (e.output && e.output !== n.recipe) { e.busy = 1; return; }   // Ausgang erst leeren
          if (e.outN >= 10) { e.busy = 1; return; }
          for (const k in r.input) if (e.input[k] < r.input[k]) { e.busy = 1; return; }  // fehlt etwas: nichts passiert
          for (const k in r.input) e.input[k] -= r.input[k];
          e.recipe = n.recipe; e.need = r.energy;
          e.busy = r.ticks;
          return;
        }
        default: return err('Diesen Befehl kann ' + e.label + ' nicht ausführen.');
      }
    }

    // Energie während der Aktion; false = diesen Takt angehalten (z. B. kein Strom)
    continueAction(e) {
      const n = e.action;
      if (!n) return true;
      if (n.type === 'c_fly') {
        if (e.retry || !e.target) return true;
        const cost = (this.storm ? 0.16 : 0.08);
        if (e.battery <= 0) {
          e.battery = 0;
          this.fault(e, 'Akku leer – die Drohne ist notgelandet. (Im Menü „Bergen“ holt sie zurück.)');
          e.crashed = true;
          return false;
        }
        e.battery = Math.max(0, e.battery - cost);
        const t = e.target, d = Math.hypot(t.x - e.x, t.y - e.y);
        if (d <= 0.5) { e.x = t.x; e.y = t.y; } else { e.x += (t.x - e.x) / d * 0.5; e.y += (t.y - e.y) / d * 0.5; }
        return true;
      }
      if ((n.type === 'c_drill' || n.type === 'c_process') && e.need) {
        const step = e.need / (n.type === 'c_drill' ? 10 : RECIPES[n.recipe].ticks);
        if (!this.draw(step)) { e.noPower = true; return false; }
        e.noPower = false;
      }
      return true;
    }
    finishAction(e) {
      const n = e.action;
      if (!n) return;
      if (n.type === 'c_fly' && e.target) { e.x = e.target.x; e.y = e.target.y; e.target = null; }
      if (n.type === 'c_mine') {
        const tile = this.tileAt(e.x, e.y);
        if (tile && tile.amount > 0) { tile.amount--; e.cargo = { res: tile.dep, n: (e.cargo ? e.cargo.n : 0) + 1 }; }
      }
      if (n.type === 'c_drill' && e.drilling) {
        const tile = this.tileAt(e.x, e.y);
        if (tile.amount > 0) { tile.amount--; e.buffer++; this.stats.drilled = (this.stats.drilled || 0) + 1; }
        e.drilling = false; e.need = 0;
      }
      if (n.type === 'c_process' && e.recipe) {
        e.output = e.recipe; e.outN++;
        this.stats.produced[e.recipe] = (this.stats.produced[e.recipe] || 0) + 1;
        e.recipe = null; e.need = 0;
      }
    }
    waitDone(e) {
      const n = e.action;
      if (n.type === 'c_charge') {
        if (e.battery >= 100) { e.battery = 100; return true; }
        if (this.draw(1)) e.battery = Math.min(100, e.battery + 2); else e.noPower = true;
        return false;
      }
      return true;
    }

    /* --- Sensoren --- */
    sensor(e, s, arg) {
      switch (s) {
        case 'c_battery': return e.kind === 'drone' ? Math.round(e.battery) : 0;
        case 'c_cargo': return e.cargo ? e.cargo.n : 0;
        case 'c_cargo_full': return !!e.cargo && e.cargo.n >= 5;
        case 'c_at': { const b = this.hereBuilding(e); if (arg === 'deposit') { const t = this.tileAt(e.x, e.y); return !!t && !!t.dep && t.amount > 0; } return !!b && b.kind === arg; }
        case 'c_night': return this.isNight();
        case 'c_daylight': return Math.round(this.daylight() * 100);
        case 'c_storm': return this.stormActive();
        case 'c_storm_warn': return this.stormWarning() || this.stormActive();
        case 'c_stock': return Math.floor(this.stock[arg] || 0);
        case 'c_power': return Math.round(this.grid.stored / this.grid.cap * 100);
        case 'c_buffer': return e.kind === 'drill' ? e.buffer : e.kind === 'refinery' ? e.outN : 0;
        case 'c_deposit': { const t = this.tileAt(e.x, e.y); return t ? t.amount : 0; }
        case 'c_input': return e.kind === 'refinery' ? e.input[arg] || 0 : 0;
        case 'c_hp': return Math.round(e.hp);
        case 'c_temp_in': return e.kind === 'habitat' ? Math.round(e.temp * 10) / 10 : 0;
        case 'c_temp_out': return Math.round(this.outsideTemp());
        case 'c_open': return !!e.open;
        default: throw new SW.SWError('Diesen Sensor kennt ' + e.label + ' nicht.', e.id);
      }
    }

    /* --- Habitat --- */
    updateHabitats() {
      const out = this.outsideTemp();
      for (const e of this.entities) {
        if (e.kind !== 'habitat' || e.building) continue;
        let heat = e.heat;
        if (heat > 0 && !this.draw(heat / 100 * 0.35)) { heat = 0; e.noPower = true; } else e.noPower = false;
        e.temp += (out - e.temp) * 0.008 + heat / 100 * 0.95;
        e.comfort = e.temp >= 15 && e.temp <= 28;
        if (e.temp < 5 || e.temp > 35) {
          e.hp = Math.max(0, e.hp - 0.15 * this.diff.damage);
          if (!e.warned) { this.note('🌡 ' + e.label + ': ' + (e.temp < 5 ? 'zu kalt – Leitungen frieren ein!' : 'überhitzt!'), 'warn'); e.warned = true; }
        } else e.warned = false;
      }
    }

    /* --- Ein Takt --- */
    step() {
      this.tick++;
      this.events = [];
      this.grid.short = false;
      this.updateWeather();
      this.updateEnergy();
      for (const e of this.entities) {
        if (e.building) { e.building--; if (!e.building) { this.recalcCap(); this.emit('built', { id: e.id }); } continue; }
        e.noPower = false;
        this.runEntity(e);
      }
      this.updateHabitats();
      if (this.grid.short) { this.stats.shortTicks++; if (!this.wasShort) this.note('⚡ Stromknappheit! Verbraucher stehen still.', 'warn'); }
      this.wasShort = this.grid.short;
      if (C.checkGoals) C.checkGoals(this);
    }

    /* --- Speichern / Laden --- */
    serialize() {
      return {
        v: 1, seed: this.seed, size: this.size, difficulty: this.diffKey, tick: this.tick, stock: this.stock, grid: { stored: this.grid.stored },
        nextId: this.nextId, storm: this.storm, nextStorm: this.nextStorm, stats: this.stats, goals: this.goals, log: this.log.slice(-40),
        deposits: this.map.tiles.map(t => t.dep ? t.amount : null),
        entities: this.entities.map(e => {
          const o = { id: e.id, kind: e.kind, x: e.x, y: e.y, label: e.label, hp: e.hp, state: e.state, building: e.building };
          for (const k of ['battery', 'cargo', 'buffer', 'res', 'open', 'input', 'output', 'outN', 'temp', 'heat', 'crashed', 'draft', 'dirty']) if (e[k] !== undefined) o[k] = e[k];
          return o;
        })
      };
    }
    static load(data, compile) {
      const c = new Colony({ seed: data.seed, size: data.size, difficulty: data.difficulty });
      c.entities = []; c.nextId = data.nextId;
      Object.assign(c, { tick: data.tick, stock: data.stock, storm: data.storm, nextStorm: data.nextStorm, stats: data.stats, goals: data.goals || c.goals, log: data.log || [] });
      data.deposits.forEach((a, i) => { if (a != null) c.map.tiles[i].amount = a; });
      for (const o of data.entities) {
        const e = c.add(o.kind, o.x, o.y);
        Object.assign(e, o);
        if (e.state && compile) { try { c.setProgram(e.id, compile(e.state), e.state); } catch (err) { /* defektes Programm: bleibt aus */ } }
      }
      c.nextId = data.nextId;
      c.recalcCap();
      c.grid.stored = Math.min(data.grid.stored, c.grid.cap);
      return c;
    }
  }
  /* ---------- Ziele (Lernpfad) ---------- */
  C.GOALS = [
    { id: 'fracht', title: 'Erste Fracht', text: 'Programmiere die Drohne: Sie soll Eis abbauen und 5 Eis zur Basis bringen.', reward: { stahl: 6 },
      hint: 'fliege zu nächstes Eis-Vorkommen · wiederhole bis Laderaum voll: baue ab · fliege zu Basis · lade ab' },
    { id: 'bohrer', title: 'Bohrturm', text: 'Baue einen Bohrer auf ein Erz-Vorkommen und programmiere ihn, 3-mal zu bohren.', reward: { stahl: 4, zelle: 1 },
      hint: 'Bohrer: wiederhole fortlaufend: bohre' },
    { id: 'stahl', title: 'Schmelze', text: 'Baue eine Raffinerie, verarbeite Erz zu Stahl und bringe 5 Stahl zur Basis.', reward: { zelle: 3 },
      hint: 'Drohne holt Erz vom Bohrer → Raffinerie. Raffinerie: verarbeite zu Stahl. Drohne bringt Stahl zur Basis.' },
    { id: 'nacht', title: 'Erste Nacht', text: 'Überstehe eine ganze Nacht, ohne dass der Strom knapp wird.', reward: { stahl: 4 },
      hint: 'Mehr Solarfelder und ein Akku helfen. Drohnen nachts nicht unnötig laden lassen.' },
    { id: 'warm', title: 'Warm halten', text: 'Baue ein Habitat und halte es eine ganze Nacht zwischen 15 und 28 °C.', reward: { stahl: 6, zelle: 2 },
      hint: 'Thermostat: falls Innentemperatur < 20 → Heizung 100 %, sonst → Heizung 0 %' },
    { id: 'sturm', title: 'Sturmfest', text: 'Überstehe einen Staubsturm, ohne dass ein Solarfeld beschädigt wird.', reward: { stahl: 8, zelle: 2 },
      hint: 'Solarfeld: falls Sturmwarnung → einklappen, sonst → ausklappen' }
  ];
  C.checkGoals = function (c) {
    const done = id => { const g = c.goals.find(x => x.id === id); if (!g || g.done) return; g.done = true; const def = C.GOALS.find(x => x.id === id);
      for (const r in def.reward) c.stock[r] += def.reward[r];
      c.note('🏅 Ziel erreicht: ' + def.title + ' (Belohnung: ' + Object.keys(def.reward).map(r => def.reward[r] + ' ' + RES[r].name).join(', ') + ')', 'good');
      c.emit('goal', { id }); };
    const st = c.stats, ph = c.phase, T = c.tick % SOL;
    if ((st.delivered.eis || 0) >= 5) done('fracht');
    if ((st.drilled || 0) >= 3) done('bohrer');
    if ((st.delivered.stahl || 0) >= 5) done('stahl');
    // Nacht: von Sonnenuntergang (0.8) bis Sonnenaufgang (0.2)
    if (T === Math.round(SOL * 0.8)) { c.track = c.track || {}; c.track.night = { short: false, hab: c.entities.some(e => e.kind === 'habitat' && !e.building), cold: false }; }
    if (c.track && c.track.night) {
      if (c.grid.short) c.track.night.short = true;
      if (c.entities.some(e => e.kind === 'habitat' && !e.building && !e.comfort)) c.track.night.cold = true;
      if (T === Math.round(SOL * 0.2)) {
        if (!c.track.night.short) done('nacht');
        if (c.track.night.hab && !c.track.night.cold) done('warm');
        c.track.night = null;
      }
    }
    if (c.events.some(e => e.type === 'stormStart')) c.stormDamage = false;
    if (c.events.some(e => e.type === 'stormEnd') && !c.stormDamage) done('sturm');
  };
  C.Colony = Colony;
  C.makeMap = makeMap;
})(typeof window !== 'undefined' ? window : globalThis);
