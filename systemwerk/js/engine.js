/* Systemwerk – Simulations-Engine
 * Taktbasiert und deterministisch: gleicher Level + gleiches Programm = gleiches Ergebnis.
 * Keine Abhängigkeit von Grafik oder Blockly. Läuft im Browser und in Node (Tests).
 */
(function (global) {
  'use strict';
  const SW = global.SW = global.SW || {};

  // Richtungen: 0 = Norden, 1 = Osten, 2 = Süden, 3 = Westen
  const DIRS = [{ x: 0, y: -1 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }];
  const BELT_CHARS = { '^': 0, '>': 1, 'v': 2, '<': 3 };

  // Dauer der Aktionen in Takten
  const DUR = {
    drone: { forward: 5, turn: 3, grab: 3, drop: 3 },
    arm: { turn: 3, grab: 2, drop: 2 },
    machine: { eject: 2 }
  };
  const BELT_TICKS = 6;        // Takte pro Bandfeld
  const MACHINE_TICKS = 12;    // Standard-Bearbeitungszeit
  const IDLE_LIMIT = 40;       // Takte ohne Veränderung, nachdem alle Programme beendet sind

  const OP_LABEL = { schneiden: 'geschnitten', pressen: 'gepresst', lackieren: 'lackiert' };

  class SWError extends Error {
    constructor(msg, agentId, blockId) { super(msg); this.agentId = agentId; this.blockId = blockId; }
  }

  const key = (x, y) => x + ',' + y;

  /* ---------- Programm-Ausführung (Generatoren) ---------- */
  // Programm = Liste von Knoten. Aktionen werden per yield an die Engine gegeben,
  // Steuerstrukturen werden hier aufgelöst.
  function* runList(list, ctx) {
    for (const node of list) yield* runNode(node, ctx);
  }
  function* runNode(n, ctx) {
    switch (n.type) {
      case 'repeat': {
        const times = Math.max(0, Math.min(999, n.times | 0));
        for (let i = 0; i < times; i++) yield* runList(n.body || [], ctx);
        break;
      }
      case 'forever': {
        for (;;) {
          const before = ctx.actions;
          yield* runList(n.body || [], ctx);
          if (ctx.actions === before) throw new SWError('Die Dauerschleife ist leer – sie würde nie etwas tun.', ctx.agentId, n.id);
        }
      }
      default:
        ctx.actions++;
        yield n;
    }
  }

  /* ---------- Welt ---------- */
  class World {
    constructor(level) {
      this.level = level;
      const rows = level.map;
      this.h = rows.length;
      this.w = Math.max(...rows.map(r => r.length));
      this.tiles = new Map();
      this.items = new Map();      // lose Teile auf Feldern
      this.agents = [];
      this.tick = 0;
      this.delivered = 0;
      this.target = level.target || 1;
      this.maxTicks = level.maxTicks || 2000;
      this.status = 'ready';       // ready | running | won | failed
      this.message = '';
      this.error = null;
      this.events = [];
      this.idle = 0;
      this.nextItemId = 1;
      const legend = level.legend || {};

      for (let y = 0; y < this.h; y++) {
        for (let x = 0; x < this.w; x++) {
          const c = rows[y][x] || '#';
          if (c === '#') this.tiles.set(key(x, y), { type: 'wall' });
          else if (c === '.' || c === ' ') this.tiles.set(key(x, y), { type: 'floor' });
          else if (c in BELT_CHARS) this.tiles.set(key(x, y), { type: 'belt', dir: BELT_CHARS[c] });
          else if (legend[c]) this.tiles.set(key(x, y), this.makeTile(legend[c]));
          else this.tiles.set(key(x, y), { type: 'floor' });
        }
      }
      for (const a of level.agents || []) this.addAgent(a);
    }

    makeTile(def) {
      const t = Object.assign({}, def);
      if (t.type === 'source') { t.emitted = 0; t.timer = 0; t.every = t.every || 1; t.total = t.total == null ? Infinity : t.total; }
      if (t.type === 'machine') { t.item = null; t.state = 'empty'; t.timer = 0; t.time = t.time || MACHINE_TICKS; t.auto = t.auto !== false; }
      if (t.type === 'sink') { t.count = 0; }
      return t;
    }

    addAgent(def) {
      const a = {
        id: def.id, kind: def.kind, x: def.x, y: def.y, dir: def.dir || 0,
        label: def.label || def.id, carry: null, program: [], gen: null,
        busy: 0, action: null, blockId: null, done: false, waiting: false,
        anim: null
      };
      if (a.kind === 'arm') this.tile(a.x, a.y).arm = a.id;
      if (a.kind === 'machine') this.tile(a.x, a.y).auto = false; // programmierte Maschine arbeitet nicht selbst
      this.agents.push(a);
      return a;
    }

    tile(x, y) { return this.tiles.get(key(x, y)) || { type: 'wall' }; }
    agent(id) { return this.agents.find(a => a.id === id); }

    setProgram(agentId, program) {
      const a = this.agent(agentId);
      if (a) a.program = program || [];
    }

    start() {
      for (const a of this.agents) {
        const ctx = { actions: 0, agentId: a.id };
        a.gen = runList(a.program, ctx);
        a.done = a.program.length === 0;
      }
      this.status = 'running';
    }

    emit(type, data) { this.events.push(Object.assign({ type, tick: this.tick }, data)); }

    fail(msg, agentId, blockId) {
      if (this.status !== 'running') return;
      this.status = 'failed';
      this.message = msg;
      this.error = { agentId, blockId };
      this.emit('fail', { msg, agentId, blockId });
    }

    /* ----- Teile annehmen / abgeben ----- */
    canAccept(x, y) {
      const t = this.tile(x, y);
      if (t.type === 'wall' || t.arm) return false;
      if (t.type === 'sink') return true;
      if (t.type === 'machine') return t.item === null;
      return !this.items.has(key(x, y));
    }

    place(x, y, item, by) {
      const t = this.tile(x, y);
      if (t.type === 'sink') return this.deliver(t, item, by);
      if (t.type === 'machine') {
        t.item = item;
        if (t.auto) { t.state = 'busy'; t.timer = t.time; this.emit('process', { x, y, op: t.op }); }
        else t.state = 'loaded';
        return true;
      }
      item.beltT = 0;
      this.items.set(key(x, y), item);
      return true;
    }

    canTake(x, y) {
      const t = this.tile(x, y);
      if (t.type === 'machine') return t.item !== null && t.state !== 'busy';
      return this.items.has(key(x, y));
    }

    take(x, y) {
      const t = this.tile(x, y);
      if (t.type === 'machine') { const it = t.item; t.item = null; t.state = 'empty'; return it; }
      const it = this.items.get(key(x, y));
      this.items.delete(key(x, y));
      return it;
    }

    deliver(sink, item, by) {
      const want = sink.accepts || null;
      if (want) {
        const ok = want.length === item.steps.length && want.every((s, i) => s === item.steps[i]);
        if (!ok) {
          this.fail('Falsches Teil abgegeben. Erwartet: ' + describeSteps(want) + ' – geliefert: ' + describeSteps(item.steps) + '.', by && by.agentId, by && by.blockId);
          return false;
        }
      }
      sink.count++;
      this.delivered++;
      this.emit('deliver', { count: this.delivered });
      return true;
    }

    newItem() { return { id: this.nextItemId++, steps: [], beltT: 0 }; }

    /* ----- ein Takt ----- */
    step() {
      if (this.status === 'ready') this.start();
      if (this.status !== 'running') return;
      this.tick++;
      this.events = [];
      this.changed = false;
      this.updateSources();
      this.updateMachines();
      this.updateBelts();
      for (const a of this.agents) {
        if (this.status !== 'running') break;
        this.updateAgent(a);
      }
      if (this.status !== 'running') return;
      if (this.delivered >= this.target) {
        this.status = 'won';
        this.message = 'Auftrag erfüllt!';
        this.emit('won', {});
        return;
      }
      if (this.tick >= this.maxTicks) { this.fail('Die Zeit ist abgelaufen – der Auftrag wurde nicht rechtzeitig erfüllt.'); return; }
      const allDone = this.agents.every(a => a.done);
      if (allDone && !this.changed) this.idle++; else this.idle = 0;
      if (allDone && this.idle > IDLE_LIMIT) {
        this.fail('Alle Programme sind beendet, aber der Auftrag ist noch nicht erfüllt (' + this.delivered + ' von ' + this.target + ').');
      }
    }

    updateSources() {
      for (const [k, t] of this.tiles) {
        if (t.type !== 'source') continue;
        const [x, y] = k.split(',').map(Number);
        if (this.items.has(k) && t.out != null) {
          // Quelle mit Ausgang schiebt ihr Teil auf das Nachbarfeld (z. B. ein Band)
          const d = DIRS[t.out], nx = x + d.x, ny = y + d.y;
          if (this.canAccept(nx, ny)) {
            const it = this.items.get(k); this.items.delete(k);
            it.from = { x, y, tick: this.tick };
            this.place(nx, ny, it);
            this.changed = true;
          }
        }
        if (this.items.has(k) || t.emitted >= t.total) { t.timer = 0; continue; }
        t.timer++;
        if (t.timer >= t.every) {
          t.timer = 0; t.emitted++;
          this.items.set(k, this.newItem());
          this.changed = true;
          this.emit('spawn', { x, y });
        }
      }
    }

    updateMachines() {
      for (const [k, t] of this.tiles) {
        if (t.type !== 'machine') continue;
        const [x, y] = k.split(',').map(Number);
        if (t.state === 'busy') {
          this.changed = true;
          t.timer--;
          if (t.timer <= 0) {
            t.item.steps.push(t.op);
            t.state = 'done';
            this.emit('processed', { x, y, op: t.op });
          }
        }
        if (t.state === 'done' && t.auto && t.out != null) {
          const d = DIRS[t.out], nx = x + d.x, ny = y + d.y;
          if (this.canAccept(nx, ny)) {
            const it = t.item; t.item = null; t.state = 'empty';
            this.place(nx, ny, it);
            this.changed = true;
          }
        }
      }
    }

    updateBelts() {
      const moved = new Set();
      let progress = true, guard = 0;
      while (progress && guard++ < 50) {
        progress = false;
        for (const [k, item] of Array.from(this.items)) {
          if (moved.has(item.id)) continue;
          const t = this.tiles.get(k);
          if (!t || t.type !== 'belt') continue;
          if (item.beltT < BELT_TICKS) continue;
          const [x, y] = k.split(',').map(Number);
          const d = DIRS[t.dir], nx = x + d.x, ny = y + d.y;
          if (this.canAccept(nx, ny)) {
            this.items.delete(k);
            moved.add(item.id);
            item.from = { x, y, tick: this.tick };
            this.place(nx, ny, item);
            progress = true;
            this.changed = true;
          }
        }
      }
      for (const [k, item] of this.items) {
        const t = this.tiles.get(k);
        if (t && t.type === 'belt' && item.beltT < BELT_TICKS && !moved.has(item.id)) { item.beltT++; this.changed = true; }
      }
    }

    /* ----- Agenten ----- */
    updateAgent(a) {
      if (a.done) return;
      if (a.busy > 0) {
        a.busy--;
        this.changed = true;
        if (a.busy > 0) return;
        this.finishAction(a);
        if (this.status !== 'running') return;
      }
      if (a.waiting) {
        if (!this.waitSatisfied(a, a.action)) return;
        a.waiting = false;
        this.changed = true;
      }
      // nächste Aktion holen
      let r;
      try { r = a.gen.next(); }
      catch (e) {
        if (e instanceof SWError) { this.fail(e.message, a.id, e.blockId); return; }
        throw e;
      }
      if (r.done) { a.done = true; a.action = null; a.blockId = null; this.emit('agentDone', { agent: a.id }); return; }
      this.beginAction(a, r.value);
    }

    targetCell(a) {
      if (a.kind === 'drone') return { x: a.x, y: a.y };
      const d = DIRS[a.dir];
      return { x: a.x + d.x, y: a.y + d.y };
    }

    beginAction(a, n) {
      a.action = n;
      a.blockId = n.id;
      const err = msg => this.fail(msg, a.id, n.id);
      const dur = DUR[a.kind] || {};
      this.changed = true;
      switch (n.type) {
        case 'forward': {
          if (a.kind !== 'drone') return err('Dieses Gerät kann nicht fahren.');
          const d = DIRS[a.dir], nx = a.x + d.x, ny = a.y + d.y;
          const t = this.tile(nx, ny);
          if (t.type === 'wall') return err(a.label + ' ist gegen eine Wand geflogen.');
          if (t.arm) return err(a.label + ' ist mit einem Greifarm zusammengestoßen.');
          if (this.agents.some(o => o !== a && o.kind === 'drone' && o.x === nx && o.y === ny)) return err(a.label + ' ist mit einer anderen Drohne zusammengestoßen.');
          a.anim = { from: { x: a.x, y: a.y, dir: a.dir }, start: this.tick, dur: dur.forward };
          a.x = nx; a.y = ny;
          a.busy = dur.forward;
          return;
        }
        case 'turn': {
          if (a.kind === 'machine') return err('Eine Maschine kann sich nicht drehen.');
          a.anim = { from: { x: a.x, y: a.y, dir: a.dir }, start: this.tick, dur: dur.turn };
          a.dir = (a.dir + (n.dir === 'L' ? 3 : 1)) % 4;
          a.busy = dur.turn;
          return;
        }
        case 'grab': {
          if (a.kind === 'machine') return err('Eine Maschine kann nicht greifen.');
          if (a.carry) return err(a.label + ' trägt schon ein Teil.');
          const c = this.targetCell(a);
          if (!this.canTake(c.x, c.y)) {
            const t = this.tile(c.x, c.y);
            if (t.type === 'machine' && t.state === 'busy') return err('Die Maschine arbeitet noch – ' + a.label + ' greift ins Leere.');
            return err(a.label + ' greift ins Leere: Hier liegt kein Teil.');
          }
          a.carry = this.take(c.x, c.y);
          a.anim = { from: { x: a.x, y: a.y, dir: a.dir }, start: this.tick, dur: dur.grab, grab: true };
          a.busy = dur.grab;
          return;
        }
        case 'drop': {
          if (a.kind === 'machine') return err('Eine Maschine kann nichts ablegen – nutze „gib Teil aus“.');
          if (!a.carry) return err(a.label + ' trägt kein Teil.');
          const c = this.targetCell(a);
          if (!this.canAccept(c.x, c.y)) return err('Hier ist kein Platz: Das Feld ist belegt.');
          a.anim = { from: { x: a.x, y: a.y, dir: a.dir }, start: this.tick, dur: dur.drop, drop: true };
          a.busy = dur.drop;
          a.pendingDrop = c;
          return;
        }
        case 'wait_item':
        case 'm_wait': {
          a.waiting = true;
          if (this.waitSatisfied(a, n)) a.waiting = false;
          if (!a.waiting) return this.beginNextImmediately(a);
          return;
        }
        case 'process': {
          if (a.kind !== 'machine') return err('Nur eine Maschine kann bearbeiten.');
          const t = this.tile(a.x, a.y);
          if (!t.item) return err('Die Maschine ist leer – es gibt nichts zu bearbeiten.');
          t.state = 'busy'; t.timer = t.time; t.op = n.op;
          this.emit('process', { x: a.x, y: a.y, op: n.op });
          a.busy = t.time + 1;
          return;
        }
        case 'eject': {
          if (a.kind !== 'machine') return err('Nur eine Maschine kann ein Teil ausgeben.');
          const t = this.tile(a.x, a.y);
          if (!t.item) return err('Die Maschine ist leer – es gibt nichts auszugeben.');
          const d = DIRS[t.out == null ? 1 : t.out], nx = a.x + d.x, ny = a.y + d.y;
          if (!this.canAccept(nx, ny)) return err('Der Ausgang der Maschine ist blockiert.');
          const it = t.item; t.item = null; t.state = 'empty';
          this.place(nx, ny, it, { agentId: a.id, blockId: n.id });
          a.busy = DUR.machine.eject;
          return;
        }
        case 'wait': {
          a.busy = Math.max(1, Math.min(500, n.ticks | 0));
          return;
        }
        default:
          return err('Unbekannter Befehl: ' + n.type);
      }
    }

    // Warte-Bedingung erfüllt → im selben Takt geht es noch nicht weiter (vermeidet Endlosschleifen ohne Zeit)
    beginNextImmediately() { /* bewusst leer: nächste Aktion im nächsten Takt */ }

    waitSatisfied(a, n) {
      if (n.type === 'm_wait') {
        const t = this.tile(a.x, a.y);
        return !!t.item && t.state !== 'busy';
      }
      const c = this.targetCell(a);
      return this.canTake(c.x, c.y);
    }

    finishAction(a) {
      const n = a.action;
      if (n && n.type === 'drop' && a.pendingDrop) {
        const c = a.pendingDrop;
        a.pendingDrop = null;
        if (!this.canAccept(c.x, c.y)) return this.fail('Hier ist kein Platz: Das Feld ist belegt.', a.id, n.id);
        const it = a.carry; a.carry = null;
        this.place(c.x, c.y, it, { agentId: a.id, blockId: n.id });
      }
    }

    /* ----- Auswertung ----- */
    result() {
      return { status: this.status, tick: this.tick, delivered: this.delivered, target: this.target, message: this.message, error: this.error };
    }
  }

  function describeSteps(steps) {
    if (!steps.length) return 'Rohling (unbearbeitet)';
    return steps.map(s => OP_LABEL[s] || s).join(' → ');
  }

  // Zählt Befehlsblöcke eines Programms (für Sterne)
  function countBlocks(list) {
    let n = 0;
    for (const node of list || []) { n++; if (node.body) n += countBlocks(node.body); }
    return n;
  }

  // Ganzes Level ohne Grafik durchrechnen (Tests, Sterne-Bewertung)
  function simulate(level, programs, maxSteps) {
    const w = new World(level);
    for (const id in programs) w.setProgram(id, programs[id]);
    w.start();
    const limit = maxSteps || (w.maxTicks + 5);
    for (let i = 0; i < limit && w.status === 'running'; i++) w.step();
    return w.result();
  }

  function stars(level, result, programs) {
    if (result.status !== 'won') return 0;
    let s = 1;
    const par = level.par || {};
    let blocks = 0;
    for (const id in programs) blocks += countBlocks(programs[id]);
    if (par.blocks == null || blocks <= par.blocks) s++;
    if (par.ticks == null || result.tick <= par.ticks) s++;
    return s;
  }

  SW.World = World;
  SW.SWError = SWError;
  SW.DIRS = DIRS;
  SW.DUR = DUR;
  SW.BELT_TICKS = BELT_TICKS;
  SW.simulate = simulate;
  SW.stars = stars;
  SW.countBlocks = countBlocks;
  SW.describeSteps = describeSteps;
  SW.OP_LABEL = OP_LABEL;
})(typeof window !== 'undefined' ? window : globalThis);
