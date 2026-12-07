/* Systemwerk – Simulations-Engine
 * Taktbasiert und deterministisch: gleicher Level + gleiches Programm = gleiches Ergebnis.
 * Keine Abhängigkeit von Grafik oder Blockly. Läuft im Browser und in Node (Tests).
 *
 * Geräte (Agenten): drone, arm, machine (Welt 1), rover, station (Welt 2)
 * Programme: Liste von Knoten. Steuerknoten (repeat, forever, until, if, set, change)
 * werden im Generator aufgelöst, Aktionsknoten gehen an die Engine.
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
    machine: { eject: 2 },
    rover: { forward: 6, turn: 3, grab: 3, drop: 3, mine: 6, chargeSetup: 10 },
    car: { forward: 6, turn: 3, grab: 4, drop: 4 },
    station: { panels: 6, elec: 2 }
  };
  const BELT_TICKS = 6;        // Takte pro Bandfeld
  const MACHINE_TICKS = 12;    // Standard-Bearbeitungszeit
  const IDLE_LIMIT = 40;       // Takte ohne Veränderung, nachdem alle Programme beendet sind
  const EVAL_LIMIT = 20000;    // Rechenschritte ohne Aktion → Endlosschleife

  const OP_LABEL = { schneiden: 'geschnitten', pressen: 'gepresst', lackieren: 'lackiert' };
  const KIND_LABEL = { roh: 'Rohling', eis: 'Eisprobe', gestein: 'Gesteinsprobe', paket: 'Paket', gast: 'Fahrgast' };
  // Felder, auf denen ein Auto fahren darf
  const ROAD_TYPES = { road: 1, cross: 1, light: 1, junction: 1, goal: 1, parking: 1 };

  class SWError extends Error {
    constructor(msg, agentId, blockId) { super(msg); this.agentId = agentId; this.blockId = blockId; }
  }

  const key = (x, y) => x + ',' + y;
  const clampInt = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(Number(v) || 0)));

  /* ---------- Ausdrücke ---------- */
  // Variablen, deren Name mit „schwarm“ beginnt, teilen sich alle Drohnen (Schwarmwissen)
  const isShared = name => /^schwarm/i.test(name);
  const varStore = (ctx, name) => (isShared(name) && ctx.world.shared) ? ctx.world.shared : ctx.vars;

  function evalExpr(e, ctx, id) {
    if (!e) throw new SWError('Hier fehlt ein Wert oder eine Bedingung – setze einen passenden Block in die Lücke.', ctx.agentId, id);
    switch (e.type) {
      case 'num': return Number(e.v) || 0;
      case 'var': {
        const st = varStore(ctx, e.name);
        if (!(e.name in st)) throw new SWError('Die Variable „' + e.name + '“ hat noch keinen Wert. Setze sie zuerst mit „setze … auf“.', ctx.agentId, id);
        return st[e.name];
      }
      case 'random': {
        const a = evalExpr(e.a, ctx, id), b = evalExpr(e.b, ctx, id);
        if (typeof a !== 'number' || typeof b !== 'number') throw new SWError('Zufallszahl braucht zwei Zahlen.', ctx.agentId, id);
        const lo = Math.min(a, b), hi = Math.max(a, b);
        return lo + Math.floor(ctx.world.rand(ctx.agent) * (Math.round(hi) - Math.round(lo) + 1));
      }
      case 'sensor': return ctx.world.sensor(ctx.agent, e.s, e.arg);
      case 'cmp': {
        const a = evalExpr(e.a, ctx, id), b = evalExpr(e.b, ctx, id);
        switch (e.op) {
          case 'LT': return a < b;
          case 'GT': return a > b;
          case 'LE': return a <= b;
          case 'GE': return a >= b;
          case 'NEQ': return a !== b;
          default: return a === b;
        }
      }
      case 'not': return !evalExpr(e.a, ctx, id);
      case 'and': return !!(evalExpr(e.a, ctx, id) && evalExpr(e.b, ctx, id));
      case 'or': return !!(evalExpr(e.a, ctx, id) || evalExpr(e.b, ctx, id));
      case 'arith': {
        const a = evalExpr(e.a, ctx, id), b = evalExpr(e.b, ctx, id);
        if (typeof a !== 'number' || typeof b !== 'number') throw new SWError('Rechnen geht nur mit Zahlen – hier steckt ein Buchstabe oder Text im Rechenblock.', ctx.agentId, id);
        if (e.op === 'MOD') {
          if (b === 0) throw new SWError('Rest bei Division durch 0 ist nicht möglich.', ctx.agentId, id);
          return ((a % b) + b) % b;
        }
        if (e.op === 'DIV') { if (b === 0) throw new SWError('Durch 0 kann man nicht teilen.', ctx.agentId, id); return a / b; }
        if (e.op === 'MIN') return Math.min(a, b);
        if (e.op === 'MAX') return Math.max(a, b);
        return e.op === 'MINUS' ? a - b : e.op === 'MUL' ? a * b : a + b;
      }
      /* Text (Welt 4) */
      case 'text': return String(e.v == null ? '' : e.v);
      case 'param':
        if (ctx.param === undefined) throw new SWError('„Wert“ gibt es nur innerhalb eines eigenen Blocks, dem beim Aufruf ein Wert übergeben wird.', ctx.agentId, id);
        return ctx.param;
      case 'curletter':
        if (ctx.vars.__letter == null) throw new SWError('„Buchstabe“ gibt es nur innerhalb von „für jeden Buchstaben der Nachricht“.', ctx.agentId, id);
        return ctx.vars.__letter;
      case 'pos': {
        const l = String(evalExpr(e.a, ctx, id)).toUpperCase();
        return l.length === 1 ? ALPHA.indexOf(l) : -1;
      }
      case 'chr': {
        const n = evalExpr(e.a, ctx, id);
        if (typeof n !== 'number') throw new SWError('Hier wird eine Zahl gebraucht.', ctx.agentId, id);
        return ALPHA[((Math.round(n) % 26) + 26) % 26];
      }
      case 'shift': {
        const l = String(evalExpr(e.a, ctx, id)), k = evalExpr(e.b, ctx, id);
        if (l.length !== 1 || ALPHA.indexOf(l) < 0) throw new SWError('„' + (l === ' ' ? 'Leerzeichen' : l) + '“ ist kein Buchstabe von A bis Z und kann nicht verschoben werden.' + (l !== ' ' && l.length === 1 ? ' Tipp: Prüfe mit „ist Buchstabe?“ – dann sind Leerzeichen und alle Satzzeichen auf einmal erledigt.' : ''), ctx.agentId, id);
        if (typeof k !== 'number') throw new SWError('Die Verschiebung muss eine Zahl sein.', ctx.agentId, id);
        if (ctx.world.cipher) ctx.world.cipher.lastShift = k;
        return ALPHA[(((ALPHA.indexOf(l) + Math.round(k)) % 26) + 26) % 26];
      }
      case 'isletter': { const l = String(evalExpr(e.a, ctx, id)); return l.length === 1 && ALPHA.indexOf(l) >= 0; }
      case 'charat': {
        const n = evalExpr(e.a, ctx, id), t = String(evalExpr(e.b, ctx, id));
        if (typeof n !== 'number' || n < 1 || n > t.length) throw new SWError('Zeichen Nr. ' + n + ' gibt es in „' + t + '“ nicht (erlaubt: 1 bis ' + t.length + ').', ctx.agentId, id);
        return t[Math.round(n) - 1];
      }
      case 'len': return String(evalExpr(e.a, ctx, id)).length;
      case 'hash': { const tx = evalExpr(e.a, ctx, id), h = hash(tx); if (ctx.world.ledger) ctx.world.ledger.lastHash = { text: String(tx), h }; return h; }
      case 'join': return String(evalExpr(e.a, ctx, id)) + String(evalExpr(e.b, ctx, id));
      case 'lcount': return ledgerList(ctx, e.src, id).length;
      case 'lget': {
        const list = ledgerList(ctx, e.src, id);
        const i = evalExpr(e.i, ctx, id);
        if (typeof i !== 'number' || Math.round(i) !== i || i < 1 || i > list.length) throw new SWError(LEDGER_NAMES[e.src] + ' Nr. ' + i + ' gibt es nicht (erlaubt: 1 bis ' + list.length + ').', ctx.agentId, id);
        const item = list[i - 1];
        ctx.world.ledger.cursor = { src: e.src, i, tick: ctx.world.tick };
        if (e.field === 'calc') return blockHash(item);
        return item[e.field] == null ? '' : item[e.field];
      }
      case 'outcontains': return ctx.world.cipher ? ctx.world.cipher.output.includes(String(evalExpr(e.a, ctx, id))) : false;
      default: throw new SWError('Unbekannter Wert-Block.', ctx.agentId, id);
    }
  }

  /* ---------- Welt 9: Blockchain ---------- */
  // Lern-Hash: dreistellige Prüfzahl (0–999). Kleine Änderung → ganz anderer Wert.
  function hash(text) {
    let h = 7;
    for (const ch of String(text)) h = (h * 31 + ch.charCodeAt(0) * 17 + 11) % 1000;
    return h;
  }
  SW.hash = hash;
  const LEDGER_FIELDS = {
    tx: { from: 'Absender', to: 'Empfänger', amount: 'Betrag' },
    block: { data: 'Daten', prev: 'Vorgänger', nonce: 'Nonce', hash: 'gespeicherter Hash', calc: 'berechneter Hash' },
    chain: { len: 'Länge', valid: 'gültig' }
  };
  const LEDGER_NAMES = { tx: 'Transaktion', block: 'Block', chain: 'Kette' };
  function ledgerList(ctx, src, id) {
    const lg = ctx.world.ledger;
    const list = lg && (src === 'tx' ? lg.tx : src === 'block' ? lg.blocks : lg.chains);
    if (!list) throw new SWError('Hier gibt es keine Liste „' + LEDGER_NAMES[src] + '“.', ctx.agentId, id);
    return list;
  }
  function blockHash(b) { return hash(String(b.prev) + b.data + (b.nonce == null ? '' : String(b.nonce))); }
  SW.blockHash = blockHash;

  /* ---------- Programm-Ausführung (Generatoren) ---------- */
  function guard(ctx, id) {
    if (++ctx.evals > EVAL_LIMIT) throw new SWError('Endlosschleife: Das Programm rechnet immer weiter, ohne dass etwas passiert.', ctx.agentId, id);
  }
  function* runList(list, ctx) {
    for (const node of list) yield* runNode(node, ctx);
  }
  // Schleifendurchlauf ohne Aktion → einen Takt warten, damit sich die Welt verändern kann
  const TICK = id => ({ type: 'tick', id, internal: true });

  // Ereignisse prüfen – nur im Hauptprogramm auf oberster Ebene (nicht mitten in einem eigenen Block),
  // damit ein Ablauf wie „Schritt“ nie unterbrochen wird
  function* checkEvents(ctx) {
    if (!ctx.events || !ctx.events.length || ctx.inEvent || (ctx.depth || 0) > 0) return;
    for (const ev of ctx.events) {
      // solange die Bedingung wahr bleibt, wird das Ereignis erneut ausgeführt (z. B. mehrere Hindernisse hintereinander)
      for (let k = 0; k < 50 && ctx.world.sensor(ctx.agent, ev.cond, ev.arg); k++) {
        const before = ctx.actions;
        ctx.inEvent = true;
        yield* runList(ev.body || [], ctx);
        ctx.inEvent = false;
        if (ctx.actions === before) break;   // Ereignis ohne Aktion → nicht endlos wiederholen
      }
    }
  }

  function* runNode(n, ctx) {
    guard(ctx, n.id);
    switch (n.type) {
      case 'repeat': {
        if (n.missing) evalExpr(null, ctx, n.id);
        const times = clampInt(n.timesExpr ? evalExpr(n.timesExpr, ctx, n.id) : n.times, 0, 999);
        for (let i = 0; i < times; i++) yield* runList(n.body || [], ctx);
        return;
      }
      case 'forever': {
        if (!n.body || !n.body.length) throw new SWError('Die Dauerschleife ist leer – sie würde nie etwas tun.', ctx.agentId, n.id);
        for (;;) {
          const before = ctx.actions;
          yield* runList(n.body, ctx);
          if (ctx.actions === before) yield TICK(n.id);
        }
      }
      case 'until': {
        for (;;) {
          if (evalExpr(n.cond, ctx, n.id)) return;
          const before = ctx.actions;
          yield* runList(n.body || [], ctx);
          if (ctx.actions === before) yield TICK(n.id);
        }
      }
      case 'if': {
        if (evalExpr(n.cond, ctx, n.id)) yield* runList(n.then || [], ctx);
        else if (n.else) yield* runList(n.else, ctx);
        return;
      }
      case 'set': varStore(ctx, n.name)[n.name] = evalExpr(n.value, ctx, n.id); return;
      case 'foreach': {
        const cw = ctx.world.cipher;
        if (!cw) throw new SWError('Hier gibt es keine Nachricht zum Durchlaufen.', ctx.agentId, n.id);
        const outer = ctx.vars.__letter;
        for (let i = 0; i < cw.input.length; i++) {
          ctx.actions++;
          yield { type: 'read', index: i, id: n.id };
          ctx.vars.__letter = cw.input[i];
          yield* runList(n.body || [], ctx);
        }
        ctx.vars.__letter = outer;
        return;
      }
      case 'for': {
        const from = evalExpr(n.from, ctx, n.id), to = evalExpr(n.to, ctx, n.id);
        if (typeof from !== 'number' || typeof to !== 'number') throw new SWError('„zähle von … bis …“ braucht zwei Zahlen.', ctx.agentId, n.id);
        if (Math.abs(to - from) > 999) throw new SWError('Diese Zählschleife wäre zu lang.', ctx.agentId, n.id);
        const step = to >= from ? 1 : -1;
        for (let i = Math.round(from); step > 0 ? i <= to : i >= to; i += step) {
          ctx.vars[n.name] = i;
          const before = ctx.actions;
          yield* runList(n.body || [], ctx);
          if (ctx.actions === before) yield TICK(n.id);
        }
        return;
      }
      case 'write': {
        const val = evalExpr(n.value, ctx, n.id);
        ctx.actions++;
        yield { type: 'write', text: typeof val === 'boolean' ? (val ? 'wahr' : 'falsch') : String(val), id: n.id };
        return;
      }
      case 'change': {
        const st = varStore(ctx, n.name);
        if (!(n.name in st)) throw new SWError('Die Variable „' + n.name + '“ hat noch keinen Wert. Setze sie zuerst mit „setze … auf“.', ctx.agentId, n.id);
        st[n.name] += evalExpr(n.value, ctx, n.id);
        return;
      }
      case 'call': {
        yield* checkEvents(ctx);
        const def = ctx.defs && ctx.defs[n.name];
        if (!def) throw new SWError('Den Block „' + n.name + '“ gibt es nicht. Lege ihn zuerst mit „definiere“ an.', ctx.agentId, n.id);
        if ((ctx.depth || 0) > 20) throw new SWError('Zu viele verschachtelte Aufrufe – ruft sich „' + n.name + '“ selbst auf?', ctx.agentId, n.id);
        const arg = n.arg ? evalExpr(n.arg, ctx, n.id) : undefined;
        const saved = ctx.param;
        ctx.param = arg; ctx.depth = (ctx.depth || 0) + 1;
        yield* runList(def.body || [], ctx);
        ctx.param = saved; ctx.depth--;
        return;
      }
      default:
        yield* checkEvents(ctx);
        ctx.actions++;
        if (n.args) {   // Werte-Eingänge (z. B. Winkel, Fußhöhe) erst jetzt auswerten
          const act = Object.assign({}, n);
          for (const k in n.args) act[k] = evalExpr(n.args[k], ctx, n.id);
          yield act;
        } else yield n;
    }
  }

  /* ---------- Welt ---------- */
  class World {
    constructor(level, variant) {
      if (level.variants && level.variants.length) level = Object.assign({}, level, level.variants[variant || 0]);
      this.level = level;
      this.variant = variant || 0;
      const rows = level.map;
      this.h = rows.length;
      this.w = Math.max(...rows.map(r => r.length));
      this.tiles = new Map();
      this.items = new Map();      // lose Teile auf Feldern
      this.agents = [];
      this.tick = 0;
      this.delivered = 0;
      this.win = level.win || { type: 'deliver' };
      this.target = level.target || 1;
      this.maxTicks = level.maxTicks || (this.win.type === 'survive' ? this.win.ticks + 10 : 2000);
      this.status = 'ready';       // ready | running | won | failed
      this.message = '';
      this.error = null;
      this.events = [];
      this.idle = 0;
      this.nextItemId = 1;
      this.storm = false;
      this.station = level.station ? Object.assign({
        energy: 50, o2: 60, panels: 'out', elec: false,
        load: 0.1, solar: 0.25, o2use: 0, o2gen: 0.4, elecUse: 0.2,
        o2min: null, o2max: null, storms: [], stormDamage: 8, exposed: 0, checkEnergy: true
      }, JSON.parse(JSON.stringify(level.station))) : null;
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
      this.initTraffic(level);
      this.initSwarm(level);
      if (level.rocket) this.initRocket(level.rocket);
      if (level.net) this.initNet(level.net, level.traffic || level.net.traffic || []);
      if (level.robot) {
        const r = level.robot;
        this.robot = {
          ground: r.ground.slice(), obstacles: Object.assign({}, r.obstacles || {}), goal: r.goal,
          boxes: (r.boxes || []).map(b => Object.assign({}, b)), shelves: (r.shelves || []).map(b => Object.assign({}, b, { filled: 0 })),
          gusts: r.gusts || [], poseIdx: 0, poses: r.poses || null, reached: false
        };
        const ra = this.agents.find(a => a.kind === 'robot');
        if (ra) { ra.feet = { L: r.start || 1, R: r.start || 1 }; ra.joints = { schulter: 0, ellbogen: 0 }; ra.tilt = 0; ra.carry = null; }
      }
      if (level.ledger) this.ledger = JSON.parse(JSON.stringify(level.ledger));
      if (level.message != null) {
        this.cipher = { input: level.message, expected: String(level.expected), output: '', cursor: -1, live: level.liveCheck !== false, lastShift: null, written: [] };
      }
    }

    /* ---------- Welt 8: Netzwerke ---------- */
    initNet(cfg, traffic) {
      const net = this.net = { nodes: {}, links: [], fly: [], spawned: 0, total: traffic.length, resolved: 0, dropped: 0, lost: 0, nextPid: 1, log: [] };
      for (const id in cfg.nodes) {
        const d = cfg.nodes[id];
        net.nodes[id] = Object.assign({ id, label: d.label || id, addr: d.addr || id }, d);
      }
      const end = e => { const [id, port] = String(e).split(':'); return { id, port: port ? +port : 1 }; };
      for (const l of cfg.links) {
        const a = end(l[0]), b = end(l[1]), o = l[2] || {};
        net.links.push({ a: a.id, pa: a.port, b: b.id, pb: b.port, delay: o.delay || 4, gap: o.gap || 1, downAt: o.downAt, upAt: o.upAt,
          q: { ab: [], ba: [] }, next: { ab: 0, ba: 0 } });
      }
      net.traffic = traffic.map(t => Array.isArray(t) ? Object.assign({ t: t[0], from: t[1], to: String(t[2]) }, t[3] || {}) : t).sort((x, y) => x.t - y.t);
      for (const a of this.agents) if (a.kind === 'router') { a.inbox = []; a.cur = null; }
    }
    accepts(node, to) {
      if (node.type === 'host') return node.addr === to;
      if (node.type === 'net') {
        if (node.net === '*') return !Object.values(this.net.nodes).some(n => n !== node && (n.type === 'host' || n.type === 'net') && n.net !== '*' && this.accepts(n, to));
        return to.split('.')[0] === String(node.net);
      }
      return false;
    }
    routable(to) { return Object.values(this.net.nodes).some(n => this.accepts(n, to)); }
    linkAt(id, port) { return this.net.links.find(l => (l.a === id && l.pa === port) || (l.b === id && l.pb === port)); }
    linkDown(l) { return l.downAt != null && this.tick >= l.downAt && (l.upAt == null || this.tick < l.upAt); }
    netSend(id, port, p, agentId, blockId) {
      const l = this.linkAt(id, port);
      const node = this.net.nodes[id];
      if (!l) return this.fail(node.label + ' hat keinen Anschluss an Port ' + port + '.', agentId, blockId);
      if (this.linkDown(l)) return this.fail('Die Leitung an Port ' + port + ' von ' + node.label + ' ist ausgefallen – das Paket an ' + p.to + ' ging verloren.', agentId, blockId);
      const dir = l.a === id && l.pa === port ? 'ab' : 'ba';
      p.at = null;
      l.q[dir].push(p);
      this.changed = true;
    }
    packetName(p) { return 'Paket ' + (p.src || p.from) + ' → ' + p.to + (p.type ? ' (' + p.type + ')' : ''); }
    netArrive(node, p, link) {
      const net = this.net;
      this.changed = true;
      if (node.type === 'host' || node.type === 'net') {
        if (!this.accepts(node, p.to)) return this.fail(this.packetName(p) + ' ist bei ' + node.label + ' gelandet – falsche Richtung!');
        if (p.bad) return this.fail('Ein unerwünschtes ' + this.packetName(p) + ' ist bei ' + node.label + ' angekommen – es hätte verworfen werden müssen.');
        net.resolved++; this.delivered++;
        this.emit('deliver', { node: node.id, pid: p.id });
        return;
      }
      p.ttl--;
      if (p.ttl <= 0) return this.fail('TTL abgelaufen: ' + this.packetName(p) + ' ist im Netz im Kreis gelaufen. Erkenne solche Pakete und verwirf sie.');
      p.at = node.id;
      const ag = this.agent(node.id);
      if (ag) {
        ag.inbox.push(p);
        if (ag.inbox.length > 25) this.fail('Der Speicher von ' + node.label + ' läuft über – es kommen mehr Pakete an, als weitergeleitet werden.', ag.id);
        return;
      }
      // fest eingestellter Router: Routingtabelle
      const r = node.routes || {};
      const netId = p.to.split('.')[0];
      const port = r[p.to] != null ? r[p.to] : r[netId] != null ? r[netId] : r.default;
      if (port == null) { p.at = null; net.resolved++; net.dropped++; if (!p.bad) this.fail(node.label + ' kennt keinen Weg zu ' + p.to + ' und hat das Paket verworfen.'); return; }
      this.netSend(node.id, port, p);
    }
    updateNet() {
      const net = this.net;
      while (net.spawned < net.traffic.length && net.traffic[net.spawned].t <= this.tick) {
        const t = net.traffic[net.spawned++];
        const src = net.nodes[t.from];
        const p = { id: net.nextPid++, from: t.from, src: t.src || src.addr, to: t.to, type: t.type || '', ttl: t.ttl || 8,
          bad: t.bad != null ? t.bad : !this.routable(t.to) };
        this.netSend(t.from, t.port || 1, p);
        if (this.status !== 'running') return;
      }
      for (const l of net.links) {
        for (const dir of ['ab', 'ba']) {
          if (l.q[dir].length && this.tick >= l.next[dir]) {
            const p = l.q[dir].shift();
            net.fly.push({ p, link: l, dir, start: this.tick, arrive: this.tick + l.delay });
            l.next[dir] = this.tick + l.gap;
          }
        }
      }
      if (net.fly.length) this.changed = true;
      const arrived = net.fly.filter(f => f.arrive <= this.tick);
      net.fly = net.fly.filter(f => f.arrive > this.tick);
      for (const f of arrived) {
        this.netArrive(net.nodes[f.dir === 'ab' ? f.link.b : f.link.a], f.p, f.link);
        if (this.status !== 'running') return;
      }
    }
    netNeedPacket(a) {
      if (!a.cur) throw new SWError('Der Router hat gerade kein Paket – zuerst „warte auf Paket“.', a.id);
      return a.cur;
    }

    /* ---------- Welt 7: Rakete ---------- */
    initRocket(cfg) {
      const st = cfg.start || {};
      this.rocket = {
        h: st.h || 0, x: 0, vx: st.vx || 0, vy: st.vy || 0,
        stages: cfg.stages.map(s => Object.assign({}, s, { fuel0: s.fuel })), si: 0,
        throttle: 0, pitch: 0, shows: [], liftoff: (st.h || 0) > 0, apex: null, maxG: 0, g: 0, landed: false,
        trail: [], R: cfg.R || 6371000, g0: 9.81, dt: cfg.dt || 0.5
      };
    }
    rocketMass() { const r = this.rocket; let m = 0; for (let i = r.si; i < r.stages.length; i++) m += r.stages[i].dry + r.stages[i].fuel; return m; }
    vCirc(h) { const r = this.rocket; return Math.sqrt(r.g0 * r.R * r.R / (r.R + h)); }
    updateRocket() {
      const r = this.rocket, lv = this.level, dt = r.dt;
      const st = r.stages[r.si];
      const mass = this.rocketMass();
      const F = st && st.fuel > 0 && r.throttle > 0 ? st.thrust * r.throttle / 100 : 0;
      if (F > 0) st.fuel = Math.max(0, st.fuel - F / (st.isp * 9.81) * dt);
      const g = r.g0 * Math.pow(r.R / (r.R + r.h), 2), cent = r.vx * r.vx / (r.R + r.h);
      const pr = r.pitch * Math.PI / 180;
      const ax = F / mass * Math.sin(pr), ay = F / mass * Math.cos(pr) - g + cent;
      r.g = F / mass / 9.81;
      if (r.liftoff || ay > 0) {
        r.vx += ax * dt; r.vy += ay * dt;
        r.h += r.vy * dt; r.x += r.vx * dt;
      }
      if (r.h > 5 && !r.liftoff) { r.liftoff = true; this.emit('liftoff', {}); }
      r.maxG = Math.max(r.maxG, r.g);
      if (this.tick % 4 === 0) { r.trail.push([r.x, r.h]); if (r.trail.length > 600) r.trail.shift(); }
      if (lv.gLimit && r.g > lv.gLimit) return this.fail('Zu hohe Beschleunigung: ' + r.g.toFixed(1) + ' g – erlaubt sind höchstens ' + lv.gLimit + ' g. Die Crew wird ohnmächtig!', this.rocketAgentId());
      // Gipfelhöhe
      if (r.liftoff && r.apex == null && r.vy <= 0 && r.h > 50) { r.apex = r.h; this.emit('apex', { h: r.h }); }
      // Boden
      if (r.h <= 0 && r.liftoff) {
        r.h = 0;
        if (Math.abs(r.vy) <= (lv.landSpeed || 3) && this.win.type === 'landing') {
          if (lv.minApex && (r.apex == null || r.apex < lv.minApex)) return this.fail('Gelandet – aber der Booster war nicht hoch genug (mindestens ' + (lv.minApex / 1000) + ' km).', this.rocketAgentId());
          r.landed = true; r.vy = 0; r.vx = 0; return;
        }
        return this.fail('Aufschlag mit ' + Math.abs(r.vy).toFixed(1) + ' m/s – die Rakete ist zerschellt.' + (this.win.type === 'landing' ? ' Für eine sanfte Landung höchstens ' + (lv.landSpeed || 3) + ' m/s.' : ''), this.rocketAgentId());
      }
      if (r.h < 0) r.h = 0;
    }
    rocketAgentId() { const a = this.agents.find(x => x.kind === 'rocket'); return a && a.id; }
    rocketWin() {
      const r = this.rocket, w = this.win;
      switch (w.type) {
        case 'countdown': return r.h >= 200;
        case 'apex':
          if (r.apex == null) return false;
          if (r.apex < w.min || r.apex > w.max) { this.fail('Gipfelhöhe ' + (r.apex / 1000).toFixed(1) + ' km – Ziel: ' + (w.max < 1e8 ? (w.min / 1000) + ' bis ' + (w.max / 1000) + ' km.' : 'mindestens ' + (w.min / 1000) + ' km.'), this.rocketAgentId()); return false; }
          return true;
        case 'landing': return r.landed;
        case 'orbit': {
          if (r.h >= w.h && r.vx >= this.vCirc(r.h) * 0.98 && Math.abs(r.vy) <= (w.vy || 200)) return true;
          const fuelLeft = r.stages.slice(r.si).some(s => s.fuel > 0);
          if (r.liftoff && r.vy < 0 && r.h < w.h && (!fuelLeft || r.throttle === 0) && r.apex != null) this.fail('Die Rakete fällt zurück: Für eine Umlaufbahn braucht sie ' + (w.h / 1000) + ' km Höhe und genug Bahngeschwindigkeit.', this.rocketAgentId());
          return false;
        }
        default: return false;
      }
    }

    /* ---------- Welt 6: Roboter ---------- */
    frontFoot(a) { return Math.max(a.feet.L, a.feet.R); }
    handLevel(a) { const s = a.joints.schulter; return s < 60 ? 'unten' : s <= 120 ? 'mitte' : 'oben'; }
    checkPose(a) {
      const r = this.robot;
      if (!r.poses || r.poseIdx >= r.poses.length) return;
      const want = r.poses[r.poseIdx];
      if (Object.keys(want).every(j => a.joints[j] === want[j])) { r.poseIdx++; this.emit('pose', { idx: r.poseIdx }); }
    }
    updateRobot() {
      const r = this.robot;
      for (const a of this.agents) {
        if (a.kind !== 'robot' || !r.gusts.length) continue;
        let g = 0;
        for (const [from, to, f] of r.gusts) if (this.tick >= from && this.tick < to) g += f;
        a.tilt = a.tilt * 1.015 + g;
        if (Math.abs(a.tilt) > 25) { this.fail(a.label + ' hat das Gleichgewicht verloren und ist umgefallen.', a.id); return; }
      }
    }

    /* ---------- Welt 5: Schwarm ---------- */
    initSwarm(level) {
      this.swarm = !!level.swarm;
      this.shared = Object.assign({}, level.sharedVars || {});   // Schwarmwissen mit Startwerten
      this.markers = new Map();
      this.fires = new Set((level.fires || []).map(([x, y]) => key(x, y)));
      this.firesStart = this.fires.size;
      this.routes = level.routes || null;
      this.seed = level.seed || 7;
      this.agents.forEach((a, i) => {
        a.rng = mulberry32(this.seed * 1000 + i * 7919 + 1);
        if (a.kind === 'drone' && level.droneEnergy) { a.energy = level.droneEnergy.start == null ? 100 : level.droneEnergy.start; a.useEnergy = true; }
        if (a.kind === 'drone' && level.water) { a.water = 0; }
        a.lastTime = 0;
        const def = (level.agents || [])[i];
        if (def && def.delay) a.busy = def.delay;   // gestaffelter Start
      });
      this.distCache = {};
    }
    rand(a) { return (a && a.rng ? a.rng : (this._rng = this._rng || mulberry32(this.seed)))(); }

    // Entfernungskarte (Breitensuche) zu allen Feldern, die test(t, x, y) erfüllen
    distMap(name, test) {
      if (name && this.distCache[name]) return this.distCache[name];
      const dist = new Map(), q = [];
      for (const [k, t] of this.tiles) { const [x, y] = k.split(',').map(Number); if (test(t, x, y)) { dist.set(k, 0); q.push([x, y]); } }
      while (q.length) {
        const [x, y] = q.shift(), d0 = dist.get(key(x, y));
        for (const d of DIRS) {
          const nx = x + d.x, ny = y + d.y, k = key(nx, ny);
          if (dist.has(k) || this.tile(nx, ny).type === 'wall') continue;
          dist.set(k, d0 + 1); q.push([nx, ny]);
        }
      }
      if (name) this.distCache[name] = dist;
      return dist;
    }
    homeDist() { return this.distMap('home', t => t.base || t.type === 'sink'); }

    // nächster Schritt in Richtung kleinerer Entfernung (null = schon da / unerreichbar)
    stepToward(a, dist) {
      const here = dist.get(key(a.x, a.y));
      if (here === 0 || here == null) return null;
      for (let i = 0; i < 4; i++) {
        const di = (a.dir + i) % 4, d = DIRS[di], nx = a.x + d.x, ny = a.y + d.y;
        const v = dist.get(key(nx, ny));
        if (v != null && v < here && !this.canEnter(a, nx, ny)) return di;
      }
      return null;
    }

    stepRandom(a) {
      const opts = [];
      for (let di = 0; di < 4; di++) {
        const d = DIRS[di];
        if (!this.canEnter(a, a.x + d.x, a.y + d.y)) opts.push(di);
      }
      if (!opts.length) return null;
      const fwd = opts.filter(di => di !== (a.dir + 2) % 4);
      const pool = fwd.length ? fwd : opts;
      return pool[Math.floor(this.rand(a) * pool.length)];
    }

    stepTrail(a) {
      const home = this.homeDist();
      let best = null, bestScore = -1;
      for (let di = 0; di < 4; di++) {
        const d = DIRS[di], nx = a.x + d.x, ny = a.y + d.y;
        if (this.canEnter(a, nx, ny)) continue;
        const m = this.markers.get(key(nx, ny)) || 0;
        if (m < 0.5) continue;
        const score = m + (home.get(key(nx, ny)) || 0) * 3;   // stärkere Spur, weiter weg von der Basis
        if (score > bestScore) { bestScore = score; best = di; }
      }
      return best;
    }

    trailNear(a) {
      for (const d of [{ x: 0, y: 0 }].concat(DIRS)) if ((this.markers.get(key(a.x + d.x, a.y + d.y)) || 0) >= 0.5) return true;
      return false;
    }

    routeTime(name) {
      const r = this.routes && this.routes[name];
      if (!r) return null;
      let tm = r.time;
      for (const [from, t] of r.schedule || []) if (this.tick >= from) tm = t;
      return tm;
    }

    nearestFireDist() {
      const fires = this.fires;
      return this.distMap(null, (t, x, y) => fires.has(key(x, y)));
    }

    updateSwarm() {
      if (this.markers.size) {
        for (const [k, v] of this.markers) { const nv = v * 0.996; if (nv < 0.3) this.markers.delete(k); else this.markers.set(k, nv); }
      }
      const f = this.level.fireSpread;
      if (f && this.fires.size && this.tick % f.every === 0) {
        const list = Array.from(this.fires).sort();
        const src = list[Math.floor(this.rand(null) * list.length)].split(',').map(Number);
        const d = DIRS[Math.floor(this.rand(null) * 4)], nx = src[0] + d.x, ny = src[1] + d.y, t = this.tile(nx, ny);
        if (t.type === 'floor' || t.type === 'forest') { this.fires.add(key(nx, ny)); this.emit('fireSpread', { x: nx, y: ny }); }
        if (this.fires.size > f.limit) this.fail('Der Waldbrand ist außer Kontrolle geraten (' + this.fires.size + ' Brandherde).');
      }
    }

    /* ---------- Welt 3: Verkehr (Ampeln, Fußgänger, andere Autos) ---------- */
    initTraffic(level) {
      this.orderIdx = 0;
      this.npcs = (level.npcs || []).map((d, i) => {
        const stops = {};
        for (const [idx, t] of d.stops || []) stops[idx] = t;
        return {
          id: 'N' + (i + 1), path: d.path, i: 0, x: d.path[0][0], y: d.path[0][1], dir: dirBetween(d.path[0], d.path[1] || d.path[0]),
          step: d.step || 6, timer: 0, start: d.start || 0, active: !(d.start > 0), gone: false, wait: stops[0] || 0, stops,
          loop: !!d.loop, yieldTo: !!d.yieldTo, color: d.color || '#60a5fa', anim: null
        };
      });
      this.peds = (level.peds || []).map((d, i) => ({
        id: 'F' + (i + 1), path: d.path, i: d.startIndex || 0, x: d.path[d.startIndex || 0][0], y: d.path[d.startIndex || 0][1],
        fwd: true, step: d.step || 8, timer: 0, pause: d.pause || 20, wait: d.offset || 0, anim: null
      }));
    }

    lightRed(t) {
      if (!t || t.type !== 'light') return false;
      const g = t.green || 30, r = t.red || 30;
      return ((this.tick + (t.offset || 0)) % (g + r)) >= g;
    }

    npcAt(x, y) { return this.npcs.find(n => n.active && n.x === x && n.y === y) || null; }
    pedAt(x, y) { return this.peds.find(p => p.x === x && p.y === y) || null; }
    carAt(x, y) { return this.agents.find(a => a.kind === 'car' && a.x === x && a.y === y) || null; }
    trafficBlocked(x, y) { return !!(this.carAt(x, y) || this.npcAt(x, y) || this.pedAt(x, y)); }
    crossBusy(t) {
      if (!t || t.type !== 'cross') return false;
      return this.peds.some(p => { const pt = this.tile(p.x, p.y); return pt.type === 'cross' && (pt.group || 1) === (t.group || 1); });
    }

    updateTraffic() {
      for (const n of this.npcs) {
        if (n.gone) continue;
        if (!n.active) {
          if (this.tick >= n.start && !this.trafficBlocked(n.x, n.y)) { n.active = true; n.wait = n.stops[0] || 0; }
          continue;
        }
        if (n.wait > 0) { n.wait--; continue; }
        if (++n.timer < n.step) continue;
        let ni = n.i + 1;
        if (ni >= n.path.length) {
          if (!n.loop) { n.active = false; n.gone = true; continue; }
          ni = 0;
        }
        const [tx, ty] = n.path[ni];
        if (this.trafficBlocked(tx, ty)) { n.timer = n.step; continue; } // warten, bis frei
        // Wartepflichtiges Auto (von links): lässt das Spielerauto an der Kreuzung zuerst fahren
        if (n.yieldTo && this.tile(tx, ty).type === 'junction' &&
            this.agents.some(a => a.kind === 'car' && Math.abs(a.x - tx) + Math.abs(a.y - ty) <= 1)) { n.timer = n.step; continue; }
        n.anim = { from: { x: n.x, y: n.y, dir: n.dir }, start: this.tick, dur: n.step };
        n.dir = dirBetween([n.x, n.y], [tx, ty]);
        n.x = tx; n.y = ty; n.i = ni; n.timer = 0;
        n.wait = n.stops[ni] || 0;
      }
      for (const p of this.peds) {
        if (p.wait > 0) { p.wait--; continue; }
        if (++p.timer < p.step) continue;
        let ni = p.i + (p.fwd ? 1 : -1);
        if (ni < 0 || ni >= p.path.length) { p.fwd = !p.fwd; p.wait = p.pause; p.timer = 0; continue; }
        const [tx, ty] = p.path[ni];
        if (this.carAt(tx, ty) || this.npcAt(tx, ty)) { p.timer = p.step; continue; }
        p.anim = { from: { x: p.x, y: p.y }, start: this.tick, dur: p.step };
        p.x = tx; p.y = ty; p.i = ni; p.timer = 0;
      }
    }

    // Felder vor dem Auto bis zum nächsten Fahrzeug (max. 9)
    distanceAhead(a) {
      const d = DIRS[a.dir];
      for (let k = 1; k <= 9; k++) {
        const x = a.x + d.x * k, y = a.y + d.y * k;
        if (this.npcAt(x, y)) return k - 1;
        if (!this.isRoad(this.tile(x, y))) return 9;
      }
      return 9;
    }

    isRoad(t) { return !!(t && (ROAD_TYPES[t.type] || t.road)); }

    carFromRight(a) {
      const d = DIRS[a.dir], jx = a.x + d.x, jy = a.y + d.y;
      if (this.tile(jx, jy).type !== 'junction') return false;
      if (this.npcAt(jx, jy)) return true;
      const r = DIRS[(a.dir + 1) % 4];
      for (let k = 1; k <= 2; k++) if (this.npcAt(jx + r.x * k, jy + r.y * k)) return true;
      return false;
    }

    makeTile(def) {
      const t = JSON.parse(JSON.stringify(def));
      if (t.type === 'source') { t.emitted = 0; t.timer = 0; t.every = t.every || 1; t.total = t.total == null ? Infinity : t.total; }
      if (t.type === 'machine') { t.item = null; t.state = 'empty'; t.timer = 0; t.time = t.time || MACHINE_TICKS; t.auto = t.auto !== false; }
      if (t.type === 'sink') { t.count = 0; }
      if (t.type === 'ice') { t.amount = t.amount == null ? Infinity : t.amount; }
      return t;
    }

    addAgent(def) {
      const a = {
        id: def.id, kind: def.kind, x: def.x, y: def.y, dir: def.dir || 0,
        label: def.label || def.id, carry: null, program: [], gen: null, ctx: null,
        busy: 0, action: null, blockId: null, done: false, waiting: false,
        anim: null
      };
      if (a.kind === 'arm') this.tile(a.x, a.y).arm = a.id;
      if (a.kind === 'machine') this.tile(a.x, a.y).auto = false; // programmierte Maschine arbeitet nicht selbst
      if (a.kind === 'rover') {
        const r = this.level.rover || {};
        a.energy = r.start == null ? 100 : r.start;
        a.useEnergy = !!this.level.rover;
      }
      this.agents.push(a);
      return a;
    }

    tile(x, y) { return this.tiles.get(key(x, y)) || { type: 'wall' }; }
    agent(id) { return this.agents.find(a => a.id === id); }

    setProgram(agentId, program) {
      if (agentId === 'SWARM') { for (const a of this.agents) if (a.kind === 'drone') a.program = program || []; return; }
      const a = this.agent(agentId);
      if (a) a.program = program || [];
    }

    start() {
      for (const a of this.agents) {
        a.ctx = { actions: 0, evals: 0, agentId: a.id, agent: a, world: this, vars: Object.assign({}, this.level.presetVars || {}),
          defs: a.program.defs || {}, events: (a.program.events || []).map(e => Object.assign({}, e, { last: false })) };
        a.gen = runList(a.program, a.ctx);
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

    /* ----- Sensoren ----- */
    sensor(a, s, arg) {
      switch (s) {
        case 'p_dest': return this.netNeedPacket(a).to;
        case 'p_src': return this.netNeedPacket(a).src;
        case 'p_type': return this.netNeedPacket(a).type;
        case 'p_ttl': return this.netNeedPacket(a).ttl;
        case 'p_net': { const t = this.netNeedPacket(a).to.split('.')[0]; return isNaN(+t) ? t : +t; }
        case 'p_waiting': return a.inbox ? a.inbox.length : 0;
        case 'port_queue': { const l = this.linkAt(a.id, +arg); if (!l) return 0; const dir = l.a === a.id && l.pa === +arg ? 'ab' : 'ba'; return l.q[dir].length; }
        case 'port_up': { const l = this.linkAt(a.id, +arg); return !!l && !this.linkDown(l); }
        case 'front_free': {
          const d = DIRS[a.dir];
          return this.canEnter(a, a.x + d.x, a.y + d.y) === null;
        }
        case 'item_ready': { const c = this.targetCell(a); return this.canTake(c.x, c.y); }
        case 'carrying': return !!a.carry;
        case 'carry_is': return !!a.carry && a.carry.kind === arg;
        case 'on_ice': { const t = this.tile(a.x, a.y); return t.type === 'ice' && t.amount > 0; }
        case 'road': {
          const off = arg === 'L' ? 3 : arg === 'R' ? 1 : 0, d = DIRS[(a.dir + off) % 4];
          return this.isRoad(this.tile(a.x + d.x, a.y + d.y));
        }
        case 'at_goal': return this.tile(a.x, a.y).type === 'goal';
        case 'light_red': { const d = DIRS[a.dir]; return this.lightRed(this.tile(a.x + d.x, a.y + d.y)); }
        case 'ped_ahead': {
          const d = DIRS[a.dir], x = a.x + d.x, y = a.y + d.y;
          return !!this.pedAt(x, y) || this.crossBusy(this.tile(x, y));
        }
        case 'distance': return this.distanceAhead(a);
        case 'car_right': return this.carFromRight(a);
        case 'spot_right': {
          const d = DIRS[(a.dir + 1) % 4], t = this.tile(a.x + d.x, a.y + d.y);
          return t.type === 'parking';
        }
        case 'at_place': return (this.tile(a.x, a.y).name || '') === arg;
        case 'storm': return this.storm;
        case 'alt': return Math.round(this.rocket.h);
        case 'vy': return Math.round(this.rocket.vy * 10) / 10;
        case 'vx': return Math.round(this.rocket.vx);
        case 'fuel': { const s = this.rocket.stages[this.rocket.si]; return s ? Math.round(s.fuel / s.fuel0 * 100) : 0; }
        case 'gforce': return Math.round(this.rocket.g * 100) / 100;
        case 'throttle': return this.rocket.throttle;
        case 'vorbit': return Math.round(this.vCirc(this.rocket.h));
        case 'obstacle_ahead': { const f = this.frontFoot(a) + 1; return (this.robot.obstacles[f] || 0) > 0; }
        case 'rise_ahead': { const f = this.frontFoot(a); return Math.max(0, (this.robot.ground[f + 1] || 0) - (this.robot.ground[f] || 0), this.robot.obstacles[f + 1] || 0); }
        case 'step_ahead': { const f = this.frontFoot(a); return (this.robot.ground[f + 1] || 0) > (this.robot.ground[f] || 0); }
        case 'robot_goal': return Math.min(a.feet.L, a.feet.R) >= this.robot.goal;
        case 'tilt': return Math.round(a.tilt * 10) / 10;
        case 'box_here': { const f = this.frontFoot(a); return this.robot.boxes.some(b => b.x === f && !b.taken); }
        case 'drone_ahead': { const d = DIRS[a.dir]; return this.agents.some(o => o !== a && o.kind === 'drone' && o.x === a.x + d.x && o.y === a.y + d.y); }
        case 'path_ahead': { const d = DIRS[a.dir], t = this.tile(a.x + d.x, a.y + d.y); return t.type !== 'wall' && !t.arm; }
        case 'here': {
          const t = this.tile(a.x, a.y);
          switch (arg) {
            case 'Basis': return !!t.base || t.type === 'sink';
            case 'Lager': return t.type === 'source';
            case 'Abgabe': return t.type === 'sink';
            case 'Eisfeld': return t.type === 'source' && t.kind === 'eis';
            case 'Ladestation': return !!t.charger;
            case 'See': return t.type === 'lake';
            case 'Feuer': return this.fires.has(key(a.x, a.y));
            default: return (t.name || '') === arg;
          }
        }
        case 'trail_near': return this.trailNear(a);
        case 'last_time': return a.lastTime || 0;
        case 'water': return a.water || 0;
        case 'fires': return this.fires.size;
        case 'energy':
          if (a.kind === 'rover' || a.kind === 'drone') return Math.round(a.energy || 0);
          return this.station ? Math.round(this.station.energy) : 0;
        case 'o2': return this.station ? Math.round(this.station.o2) : 0;
        default: throw new SWError('Unbekannter Sensor.', a.id);
      }
    }

    // null = frei, sonst Grund als Text
    canEnter(a, x, y) {
      const t = this.tile(x, y);
      if (t.type === 'wall') return a.kind === 'rover' ? 'eine Felswand' : 'eine Wand';
      if (t.arm) return 'einen Greifarm';
      if (a.kind === 'rover') {
        if (t.type === 'rock') return 'einen Felsen';
        if (t.type === 'station' || t.type === 'panel') return 'die Station';
        if (this.agents.some(o => o !== a && o.kind === 'rover' && o.x === x && o.y === y)) return 'einen anderen Rover';
      } else if (a.kind === 'drone') {
        if (!this.level.noCollision && this.agents.some(o => o !== a && o.kind === 'drone' && o.x === x && o.y === y)) return 'eine andere Drohne';
      } else if (a.kind === 'car') {
        if (!this.isRoad(t)) return 'den Straßenrand';
      }
      return null;
    }

    /* ----- Teile annehmen / abgeben ----- */
    canAccept(x, y) {
      const t = this.tile(x, y);
      if (t.type === 'wall' || t.type === 'rock' || t.arm) return false;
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
      const bad = msg => { this.fail(msg, by && by.agentId, by && by.blockId); return false; };
      if (sink.kind && item.kind !== sink.kind) {
        return bad('Falsches Ziel: ' + (KIND_LABEL[item.kind] || 'Dieses Teil') + ' gehört nicht in „' + (sink.name || 'diese Abgabe') + '“.');
      }
      const want = sink.accepts || null;
      if (want) {
        const ok = want.length === item.steps.length && want.every((s, i) => s === item.steps[i]);
        if (!ok) return bad('Falsches Teil abgegeben. Erwartet: ' + describeSteps(want) + ' – geliefert: ' + describeSteps(item.steps) + '.');
      }
      if (this.level.order) {
        const expected = this.level.order[this.orderIdx % this.level.order.length];
        if (sink.name !== expected) return bad('Falscher Kunde: Das nächste Paket gehört zu „' + expected + '“, nicht zu „' + sink.name + '“.');
        this.orderIdx++;
      }
      sink.count++;
      this.delivered++;
      if (this.station && this.station.water != null && item.kind === 'eis') this.station.water = Math.min(100, this.station.water + (this.station.waterPerIce || 20));
      this.emit('deliver', { count: this.delivered, sink: sink.name });
      return true;
    }

    newItem(kind) { return { id: this.nextItemId++, kind: kind || 'roh', steps: [], beltT: 0 }; }

    /* ----- ein Takt ----- */
    step() {
      if (this.status === 'ready') this.start();
      if (this.status !== 'running') return;
      this.tick++;
      this.events = [];
      this.changed = false;
      this.updateStation();
      if (this.status !== 'running') return;
      if (this.npcs.length || this.peds.length) this.updateTraffic();
      if (this.swarm) { this.updateSwarm(); if (this.status !== 'running') return; }
      if (this.robot) { this.updateRobot(); if (this.status !== 'running') return; }
      if (this.rocket) { this.updateRocket(); if (this.status !== 'running') return; }
      if (this.net) { this.updateNet(); if (this.status !== 'running') return; }
      this.updateSources();
      this.updateMachines();
      this.updateBelts();
      for (const a of this.agents) {
        if (this.status !== 'running') break;
        this.updateAgent(a);
      }
      if (this.status !== 'running') return;
      if (this.checkWin()) {
        this.status = 'won';
        this.message = this.win.type === 'net' ? 'Alle Pakete richtig behandelt!' : this.win.type === 'orbit' ? 'Umlaufbahn erreicht!' : this.win.type === 'landing' ? 'Sanft gelandet!' : this.win.type === 'apex' ? 'Zielhöhe erreicht!' : this.win.type === 'countdown' ? 'Start geglückt!' : this.win.type === 'poses' ? 'Bewegungsablauf korrekt!' : this.win.type === 'walk' ? 'Ziel erreicht!' : this.win.type === 'fires' ? 'Alle Brände gelöscht!' : this.win.type === 'survive' ? 'Die Station hat durchgehalten!' : this.win.type === 'reach' ? 'Ziel erreicht!' : 'Auftrag erfüllt!';
        this.emit('won', {});
        return;
      }
      if (this.tick >= this.maxTicks) { this.fail('Die Zeit ist abgelaufen – der Auftrag wurde nicht rechtzeitig erfüllt.'); return; }
      if (this.win.type === 'survive') return; // Station läuft weiter, auch wenn Programme enden
      if (this.rocket && !this.rocket.landed && (this.rocket.liftoff || this.rocket.throttle > 0)) return;  // Rakete fliegt weiter
      const allDone = this.agents.every(a => a.done);
      if (this.win.type === 'output' && allDone) {
        const c = this.cipher;
        if (c.output === c.expected) { this.status = 'won'; this.message = 'Ausgabe korrekt!'; this.emit('won', {}); }
        else if (!c.output.length) this.fail('Das Programm ist fertig, aber die Ausgabe ist leer.');
        else if (this.ledger) this.fail('Die Ausgabe „' + c.output + '“ ist leider falsch. Prüfe dein Programm mit „Schritt“.');
        else this.fail('Die Ausgabe stimmt nicht. Erwartet: „' + c.expected + '“ – erhalten: „' + c.output + '“.');
        return;
      }
      if (allDone && !this.changed) this.idle++; else this.idle = 0;
      if (allDone && this.idle > IDLE_LIMIT) {
        this.fail(this.win.type === 'reach'
          ? 'Alle Programme sind beendet, aber das Ziel wurde nicht erreicht.'
          : 'Alle Programme sind beendet, aber der Auftrag ist noch nicht erfüllt (' + this.delivered + ' von ' + this.target + ').');
      }
    }

    checkWin() {
      switch (this.win.type) {
        case 'reach': return !!this.reached;
        case 'survive': return this.tick >= this.win.ticks;
        case 'output': return false;   // wird geprüft, wenn alle Programme fertig sind
        case 'fires': return this.fires.size === 0;
        case 'poses': return this.robot.poseIdx >= this.robot.poses.length;
        case 'countdown': case 'apex': case 'landing': case 'orbit': return this.rocketWin();
        case 'net': return this.net.spawned >= this.net.total && this.net.resolved >= this.net.total;
        case 'walk': return this.robot.reached;
        default: return this.delivered >= this.target;
      }
    }

    winProgress() {
      switch (this.win.type) {
        case 'reach': return { label: 'Ziel', text: this.status === 'won' ? 'erreicht' : 'offen' };
        case 'survive': return { label: 'Zeit', text: Math.min(this.tick, this.win.ticks) + ' / ' + this.win.ticks };
        case 'fires': return { label: 'Brände', text: String(this.fires.size) };
        case 'net': return { label: 'Pakete', text: this.net.resolved + ' / ' + this.net.total };
        case 'countdown': return { label: 'Countdown', text: this.rocket.shows.length + ' / ' + (this.level.countdown || []).length };
        case 'apex': return { label: 'Gipfel', text: this.rocket.apex == null ? '–' : (this.rocket.apex / 1000).toFixed(1) + ' km' };
        case 'landing': return { label: 'Landung', text: this.rocket.landed ? 'gelandet' : Math.round(this.rocket.h) + ' m' };
        case 'orbit': return { label: 'Orbit', text: Math.round(this.rocket.vx) + ' / ' + Math.round(this.vCirc(Math.max(this.rocket.h, this.win.h))) + ' m/s' };
        case 'poses': return { label: 'Posen', text: this.robot.poseIdx + ' / ' + this.robot.poses.length };
        case 'walk': return { label: 'Ziel', text: this.robot.reached ? 'erreicht' : 'offen' };
        case 'output': if (this.ledger) return { label: 'Ausgabe', text: this.cipher.output || '–' };
          return { label: 'Zeichen', text: this.cipher.output.length + ' / ' + this.cipher.expected.length };
        default: return { label: 'Lieferungen', text: this.delivered + ' / ' + this.target };
      }
    }

    updateStation() {
      const st = this.station;
      if (!st) return;
      const was = this.storm;
      this.storm = st.storms.some(([a, b]) => this.tick >= a && this.tick < b);
      if (this.storm !== was) this.emit(this.storm ? 'stormStart' : 'stormEnd', {});
      if (st.panels === 'out' && !this.storm) st.energy += st.solar;
      if (this.storm && st.panels === 'out') {
        st.exposed++;
        if (st.exposed > st.stormDamage) return this.fail('Der Staubsturm hat die ausgefahrenen Solarpanels zerstört.', this.stationAgentId());
      } else st.exposed = 0;
      st.energy -= st.load;
      // Elektrolyse: braucht Energie (und, falls die Station Wasser verwaltet, Wasser aus Eis)
      st.producing = false;
      if (st.elec && st.energy > 0 && (st.water == null || st.water > 0)) {
        st.energy -= st.elecUse; st.o2 += st.o2gen; st.producing = true;
        if (st.water != null) st.water = Math.max(0, st.water - st.waterUse);
      }
      // Rover laden zieht Strom aus der Station
      if (st.chargeCost) for (const a of this.agents) if (a.kind === 'rover' && a.action && a.action.type === 'charge' && a.busy > 0) st.energy -= st.chargeCost;
      st.o2 -= st.o2use;
      st.energy = Math.min(100, st.energy);
      st.o2 = Math.max(0, Math.min(100, st.o2));
      if (st.checkEnergy && st.energy <= 0) { st.energy = 0; return this.fail('Die Station hat keine Energie mehr.', this.stationAgentId()); }
      if (st.o2min != null && st.o2 < st.o2min) return this.fail('Zu wenig Sauerstoff in der Station (unter ' + st.o2min + ' %).', this.stationAgentId());
      if (st.o2max != null && st.o2 > st.o2max) return this.fail('Zu viel Sauerstoff (über ' + st.o2max + ' %) – Brandgefahr!', this.stationAgentId());
    }
    stationAgentId() { const a = this.agents.find(x => x.kind === 'station'); return a && a.id; }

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
          t.timer = 0;
          const kind = t.seq ? t.seq[t.emitted % t.seq.length] : t.kind;
          t.emitted++;
          this.items.set(k, this.newItem(kind));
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
      let progress = true, g = 0;
      while (progress && g++ < 50) {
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
        if (a.retry) { a.retry = false; this.beginAction(a, a.action); return; }   // z. B. Ladestation war belegt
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
      a.ctx.evals = 0;
      try { r = a.gen.next(); }
      catch (e) {
        if (e instanceof SWError) { this.fail(e.message, a.id, e.blockId); return; }
        throw e;
      }
      if (r.done) { a.done = true; a.action = null; a.blockId = null; this.emit('agentDone', { agent: a.id }); return; }
      this.beginAction(a, r.value);
    }

    targetCell(a) {
      if (a.kind !== 'arm') return { x: a.x, y: a.y };
      const d = DIRS[a.dir];
      return { x: a.x + d.x, y: a.y + d.y };
    }

    useEnergy(a, amount, n) {
      if (a.kind !== 'rover' || !a.useEnergy || !amount) return true;
      if (a.energy < amount) { this.fail('Der Akku von ' + a.label + ' ist leer.', a.id, n.id); return false; }
      a.energy -= amount;
      return true;
    }

    beginAction(a, n) {
      a.action = n;
      a.blockId = n.id;
      const err = msg => this.fail(msg, a.id, n.id);
      const dur = DUR[a.kind] || {};
      const costs = this.level.rover || {};
      const mobile = a.kind === 'drone' || a.kind === 'rover' || a.kind === 'car';
      const handy = mobile || a.kind === 'arm';
      this.changed = true;
      switch (n.type) {
        case 'tick': a.busy = 1; return;
        case 'forward': {
          if (!mobile) return err('Dieses Gerät kann sich nicht fortbewegen.');
          const d = DIRS[a.dir], nx = a.x + d.x, ny = a.y + d.y;
          const why = this.canEnter(a, nx, ny);
          if (why) {
            const DATIV = { 'eine andere Drohne': 'einer anderen Drohne', 'einen anderen Rover': 'einem anderen Rover', 'einen Greifarm': 'einem Greifarm' };
            if (DATIV[why]) return err(a.label + ' ist mit ' + DATIV[why] + ' zusammengestoßen.');
            return err(a.label + ' ist gegen ' + why + (a.kind === 'rover' ? ' gefahren.' : ' geflogen.'));
          }
          if (a.kind === 'car') {
            const t = this.tile(nx, ny);
            if (this.npcAt(nx, ny)) return err('Unfall! ' + a.label + ' ist auf ein anderes Auto aufgefahren.');
            if (this.pedAt(nx, ny) || this.crossBusy(t)) return err('Gefahr! ' + a.label + ' ist auf den Zebrastreifen gefahren, während ein Fußgänger darauf ist.');
            if (this.lightRed(t)) return err(a.label + ' ist über eine rote Ampel gefahren.');
            if (t.type === 'junction' && this.carFromRight(a)) return err('Vorfahrt missachtet: Von rechts kam ein Auto – rechts vor links!');
            if (t.type === 'parking' && this.level.parkGap) {
              const back = DIRS[(a.dir + 3) % 4];   // Fahrtrichtung vor dem Einbiegen (Auto hat rechts gedreht)
              const prev = this.tile(nx - back.x, ny - back.y);
              if (prev.type !== 'parking') return err('Die Lücke ist zu klein – das Auto passt nur in zwei freie Plätze nebeneinander.');
            }
          }
          if (!this.useEnergy(a, costs.move, n)) return;
          a.anim = { from: { x: a.x, y: a.y, dir: a.dir }, start: this.tick, dur: dur.forward };
          a.x = nx; a.y = ny;
          a.busy = dur.forward;
          return;
        }
        case 'turn': {
          if (!handy) return err('Dieses Gerät kann sich nicht drehen.');
          a.anim = { from: { x: a.x, y: a.y, dir: a.dir }, start: this.tick, dur: dur.turn };
          a.dir = (a.dir + (n.dir === 'L' ? 3 : 1)) % 4;
          a.busy = dur.turn;
          return;
        }
        case 'grab': {
          if (a.kind === 'robot') {
            if (a.carry) return err(a.label + ' hält schon eine Kiste.');
            const f = this.frontFoot(a), box = this.robot.boxes.find(b => b.x === f && !b.taken);
            if (!box) return err('Hier steht keine Kiste – ' + a.label + ' greift ins Leere.');
            if (box.level !== this.handLevel(a)) return err('Die Hand ist auf der falschen Höhe: Die Kiste steht ' + box.level + ', die Hand ist ' + this.handLevel(a) + '.');
            box.taken = true; a.carry = { kind: 'kiste', steps: [] };
            a.busy = 3;
            return;
          }
          if (!handy) return err('Dieses Gerät kann nicht greifen.');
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
          if (a.kind === 'robot') {
            if (!a.carry) return err(a.label + ' hält keine Kiste.');
            const f = this.frontFoot(a), sh = this.robot.shelves.find(s => s.x === f);
            if (!sh) return err('Hier ist kein Regal – die Kiste fällt auf den Boden.');
            if (sh.level !== this.handLevel(a)) return err('Falsche Höhe: Das Regalfach ist ' + sh.level + ', die Hand ist ' + this.handLevel(a) + ' – die Kiste fällt herunter.');
            if (sh.filled >= (sh.capacity || 1)) return err('Das Regalfach ist schon voll.');
            sh.filled++; a.carry = null;
            this.delivered++; this.emit('deliver', { count: this.delivered });
            a.busy = 3;
            return;
          }
          if (!handy) return err('Dieses Gerät kann nichts ablegen – nutze „gib Teil aus“.');
          if (!a.carry) return err(a.label + ' trägt kein Teil.');
          const c = this.targetCell(a);
          if (!this.canAccept(c.x, c.y)) return err('Hier ist kein Platz: Das Feld ist belegt.');
          a.anim = { from: { x: a.x, y: a.y, dir: a.dir }, start: this.tick, dur: dur.drop, drop: true };
          a.busy = dur.drop;
          a.pendingDrop = c;
          return;
        }
        case 'mine': {
          if (a.kind !== 'rover') return err('Nur ein Rover kann Eis abbauen.');
          if (a.carry) return err(a.label + ' hat schon eine Probe geladen.');
          const t = this.tile(a.x, a.y);
          if (t.type !== 'ice') return err(a.label + ' steht nicht auf einem Eisfeld.');
          if (t.amount <= 0) return err('Dieses Eisfeld ist leer – hier gibt es nichts mehr abzubauen.');
          if (!this.useEnergy(a, costs.mine, n)) return;
          t.amount--;
          a.carry = this.newItem('eis');
          a.anim = { from: { x: a.x, y: a.y, dir: a.dir }, start: this.tick, dur: dur.mine, mine: true };
          a.busy = dur.mine;
          this.emit('mine', { x: a.x, y: a.y });
          return;
        }
        case 'throttle': {
          if (a.kind !== 'rocket') return err('Nur die Rakete hat ein Triebwerk.');
          const v = Math.max(0, Math.min(100, Math.round(n.value)));
          if (typeof n.value !== 'number' || isNaN(n.value)) return err('Der Schub muss eine Zahl sein (0 bis 100).');
          const cd = this.level.countdown;
          if (cd && v > 0 && !this.rocket.liftoff) {
            const sh = this.rocket.shows;
            if (sh.length < cd.length || cd.some((c, i) => String(c) !== String(sh[i]))) {
              return err('Fehlstart! Der Countdown war ' + (sh.length ? '„' + sh.join(', ') + '“' : 'leer') + ' – erwartet: ' + cd.join(', ') + '.');
            }
          }
          this.rocket.throttle = v;
          a.busy = 1;
          return;
        }
        case 'pitch': {
          if (a.kind !== 'rocket') return err('Nur die Rakete kann sich neigen.');
          if (typeof n.value !== 'number' || isNaN(n.value)) return err('Der Neigungswinkel muss eine Zahl sein.');
          this.rocket.pitch = Math.max(0, Math.min(90, n.value));
          a.busy = 1;
          return;
        }
        case 'stage': {
          if (a.kind !== 'rocket') return err('Nur die Rakete hat Stufen.');
          const r = this.rocket;
          if (r.si >= r.stages.length - 1) return err('Es gibt keine weitere Stufe zum Abtrennen.');
          r.si++; r.throttle = 0;
          this.emit('stage', { si: r.si });
          a.busy = 2;
          return;
        }
        case 'show': {
          if (!this.rocket) return err('Hier gibt es keine Anzeige.');
          this.rocket.shows.push(n.value);
          this.emit('show', { value: n.value });
          a.busy = 1;
          return;
        }
        case 'joint': {
          if (a.kind !== 'robot') return err('Nur der Roboter hat Gelenke.');
          const lim = { schulter: [0, 180], ellbogen: [0, 150] }[n.joint];
          const v = n.angle;
          if (typeof v !== 'number') return err('Der Winkel muss eine Zahl sein.');
          if (v < lim[0] || v > lim[1]) return err('Das ' + (n.joint === 'schulter' ? 'Schultergelenk' : 'Ellbogengelenk') + ' kann nur ' + lim[0] + '° bis ' + lim[1] + '°.');
          const from = a.joints[n.joint];
          a.anim = { joint: n.joint, jFrom: from, jTo: Math.round(v), start: this.tick, dur: 2 + Math.ceil(Math.abs(v - from) / 15) };
          a.joints[n.joint] = Math.round(v);
          a.busy = a.anim.dur;
          return;
        }
        case 'leg': {
          if (a.kind !== 'robot') return err('Nur der Roboter hat Beine.');
          const r = this.robot, side = n.side, other = side === 'L' ? 'R' : 'L';
          const h = typeof n.h === 'number' ? Math.max(0, Math.min(3, Math.round(n.h))) : 0;
          if (a.feet[side] > a.feet[other]) return err('Zu großer Schritt: Das ' + (side === 'L' ? 'linke' : 'rechte') + ' Bein ist schon vorne – ' + a.label + ' verliert das Gleichgewicht.');
          const to = a.feet[side] + 1;
          if (to >= r.ground.length) return err(a.label + ' ist am Ende der Strecke angekommen und fällt herunter.');
          const need = Math.max((r.ground[to] || 0) - (r.ground[a.feet[side]] || 0), r.obstacles[to] || 0);
          if (h < need) return err(a.label + ' stolpert: Der Fuß muss mindestens ' + need + ' hoch gehoben werden' + (r.obstacles[to] ? ' (Hindernis).' : ' (Stufe).'));
          a.anim = { leg: side, from: a.feet[side], to, h, start: this.tick, dur: 6 + h * 2 };
          a.busy = a.anim.dur;
          a.pendingLeg = { side, to };
          return;
        }
        case 'lean': {
          if (a.kind !== 'robot') return err('Nur der Roboter kann sich neigen.');
          a.tilt -= (typeof n.w === 'number' ? n.w : 0);
          a.anim = { lean: true, start: this.tick, dur: 2 };
          a.busy = 2;
          return;
        }
        case 'fly': {
          if (a.kind !== 'drone') return err('Nur Drohnen können so fliegen.');
          let di = null;
          if (n.mode === 'home') di = this.stepToward(a, this.homeDist());
          else if (n.mode === 'lake') di = this.stepToward(a, this.distMap('lake', t => t.type === 'lake'));
          else if (n.mode === 'fire') di = this.fires.size ? this.stepToward(a, this.nearestFireDist()) : null;
          else if (n.mode === 'trail') { di = this.stepTrail(a); if (di == null) di = this.stepRandom(a); }
          else di = this.stepRandom(a);
          if (di == null) { a.busy = 1; return; }   // schon am Ziel oder kein freier Weg → kurz schweben
          const d = DIRS[di];
          a.anim = { from: { x: a.x, y: a.y, dir: a.dir }, start: this.tick, dur: dur.forward };
          a.dir = di; a.x += d.x; a.y += d.y;
          a.busy = dur.forward;
          return;
        }
        case 'mark': {
          const k = key(a.x, a.y);
          this.markers.set(k, Math.min(40, (this.markers.get(k) || 0) + 10));
          a.busy = 1;
          return;
        }
        case 'route': {
          if (a.kind !== 'drone') return err('Nur Drohnen fliegen Routen.');
          const r = this.routes && this.routes[n.route];
          if (!r) return err('Route ' + n.route + ' gibt es hier nicht.');
          const tm = this.routeTime(n.route);
          if (a.useEnergy && this.level.droneEnergy.route) {
            if (a.energy < this.level.droneEnergy.route) return err('Der Akku von ' + a.label + ' ist leer – sie stürzt ab!');
            a.energy -= this.level.droneEnergy.route;
          }
          a.anim = { start: this.tick, dur: tm, route: n.route };
          a.busy = tm;
          return;
        }
        case 'extinguish': {
          if (!this.fires.has(key(a.x, a.y))) return err(a.label + ' ist nicht über einem Feuer.');
          if (!(a.water > 0)) return err(a.label + ' hat kein Wasser mehr – erst am See tanken.');
          a.water--; this.fires.delete(key(a.x, a.y));
          this.emit('extinguish', { x: a.x, y: a.y });
          a.busy = 6;
          return;
        }
        case 'refill': {
          if (this.tile(a.x, a.y).type !== 'lake') return err(a.label + ' ist nicht über dem See.');
          a.anim = { from: { x: a.x, y: a.y, dir: a.dir }, start: this.tick, dur: 10, refill: true };
          a.water = this.level.water || 3;
          a.busy = 10;
          return;
        }
        case 'charge': {
          if (a.kind === 'drone') {
            const t = this.tile(a.x, a.y);
            if (!t.charger) return err(a.label + ' ist nicht an der Ladestation.');
            if (this.agents.some(o => o !== a && o.charging)) { a.busy = 1; a.retry = true; a.queued = true; return; }  // warten, bis frei
            const need = 4 + Math.ceil((100 - a.energy) / 4);
            a.queued = false; a.charging = true;
            a.anim = { from: { x: a.x, y: a.y, dir: a.dir }, start: this.tick, dur: need, charge: a.energy };
            a.busy = need;
            return;
          }
          if (a.kind !== 'rover') return err('Nur ein Rover hat einen Akku zum Laden.');
          const t = this.tile(a.x, a.y);
          if (!t.charger) return err(a.label + ' steht nicht an einer Ladestation.');
          const need = Math.ceil((100 - a.energy) / 5);
          a.anim = { from: { x: a.x, y: a.y, dir: a.dir }, start: this.tick, dur: dur.chargeSetup + need, charge: a.energy };
          a.busy = dur.chargeSetup + need;
          return;
        }
        case 'panels': {
          if (a.kind !== 'station') return err('Nur die Station steuert die Solarpanels.');
          const st = this.station, target = n.state === 'in' ? 'in' : 'out';
          if (st.panels === target) { a.busy = 1; return; }
          st.panels = 'moving'; st.panelTarget = target;
          a.anim = { start: this.tick, dur: dur.panels, panels: target };
          a.busy = dur.panels;
          return;
        }
        case 'elec': {
          if (a.kind !== 'station') return err('Nur die Station steuert die Elektrolyse.');
          this.station.elec = n.on === true || n.on === 'on';
          a.busy = dur.elec;
          return;
        }
        case 'wait_item':
        case 'm_wait': {
          a.waiting = !this.waitSatisfied(a, n);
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
        case 'read': {
          this.cipher.cursor = n.index;
          a.busy = 2;
          return;
        }
        case 'write': {
          const c = this.cipher;
          if (!c) return err('Hier gibt es keine Ausgabe.');
          for (const ch of n.text) {
            const i = c.output.length;
            if (c.live && c.expected[i] !== ch) {
              c.output += ch; c.written.push(false);
              if (i >= c.expected.length) return err('Die Ausgabe ist zu lang: Die Nachricht hat nur ' + c.expected.length + ' Zeichen.');
              return err('Zeichen ' + (i + 1) + ' ist falsch: erwartet „' + show(c.expected[i]) + '“, geschrieben „' + show(ch) + '“.');
            }
            c.output += ch; c.written.push(true);
          }
          this.emit('write', { text: n.text });
          a.busy = 2;
          return;
        }
        case 'clear': {
          if (!this.cipher) return err('Hier gibt es keine Ausgabe.');
          this.cipher.output = ''; this.cipher.written = [];
          a.busy = 2;
          return;
        }
        case 'recv': {
          if (a.kind !== 'router') return err('Nur ein Router kann Pakete empfangen.');
          if (a.cur) return err('Das vorige Paket (an ' + a.cur.to + ') wurde weder gesendet noch verworfen.');
          if (a.inbox.length) { a.cur = a.inbox.shift(); a.busy = 1; this.changed = true; }
          else a.waiting = true;
          return;
        }
        case 'send': {
          if (!a.cur) return err('Es gibt kein Paket zum Senden – zuerst „warte auf Paket“.');
          const port = Math.round(Number(n.port));
          const p = a.cur; a.cur = null;
          this.netSend(a.id, port, p, a.id, n.id);
          a.busy = 1;
          return;
        }
        case 'pdrop': {
          if (!a.cur) return err('Es gibt kein Paket zum Verwerfen – zuerst „warte auf Paket“.');
          const p = a.cur; a.cur = null;
          if (!p.bad) return err('Das ' + this.packetName(p) + ' war in Ordnung und hätte nicht verworfen werden dürfen.');
          this.net.resolved++; this.net.dropped++;
          this.emit('pdrop', { pid: p.id, node: a.id });
          a.busy = 1;
          return;
        }
        case 'stop': {
          a.done = true; a.action = null; a.blockId = null;
          this.emit('agentDone', { agent: a.id });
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

    waitSatisfied(a, n) {
      if (n.type === 'recv') {
        if (!a.inbox.length) return false;
        a.cur = a.inbox.shift();
        return true;
      }
      if (n.type === 'm_wait') {
        const t = this.tile(a.x, a.y);
        return !!t.item && t.state !== 'busy';
      }
      const c = this.targetCell(a);
      return this.canTake(c.x, c.y);
    }

    finishAction(a) {
      const n = a.action;
      if (!n) return;
      if (n.type === 'drop' && a.pendingDrop) {
        const c = a.pendingDrop;
        a.pendingDrop = null;
        if (!this.canAccept(c.x, c.y)) return this.fail('Hier ist kein Platz: Das Feld ist belegt.', a.id, n.id);
        const it = a.carry; a.carry = null;
        this.place(c.x, c.y, it, { agentId: a.id, blockId: n.id });
      } else if (n.type === 'forward') {
        const t = this.tile(a.x, a.y);
        if (t.type === 'goal' || (t.type === 'parking' && this.win.type === 'reach')) this.reached = true;
        if (a.kind === 'car' && this.level.safeDistance && !this.reached && this.distanceAhead(a) === 0) {
          return this.fail('Sicherheitsabstand unterschritten: Zwischen ' + a.label + ' und dem Auto davor muss mindestens ein Feld frei sein.', a.id, n.id);
        }
      } else if (n.type === 'leg' && a.pendingLeg) {
        a.feet[a.pendingLeg.side] = a.pendingLeg.to; a.pendingLeg = null;
        if (this.robot.goal != null && Math.min(a.feet.L, a.feet.R) >= this.robot.goal) this.robot.reached = true;
      } else if (n.type === 'joint') {
        this.checkPose(a);
      } else if (n.type === 'route') {
        a.lastTime = a.anim ? a.anim.dur : a.lastTime;
        this.delivered++;
        this.emit('deliver', { count: this.delivered, agent: a.id, route: n.route });
      } else if (n.type === 'charge') {
        a.charging = false;
        a.energy = 100;
        this.emit('charged', { agent: a.id });
      } else if (n.type === 'panels' && this.station.panels === 'moving') {
        this.station.panels = this.station.panelTarget;
      }
    }

    /* ----- Auswertung ----- */
    result() {
      return { status: this.status, tick: this.tick, delivered: this.delivered, target: this.target, message: this.message, error: this.error, variant: this.variant };
    }
  }

  const ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  // kleiner, reproduzierbarer Zufallsgenerator (gleicher Startwert → gleiche Folge)
  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  const show = ch => ch === ' ' ? '␣' : ch;

  function dirBetween(a, b) {
    const dx = b[0] - a[0], dy = b[1] - a[1];
    if (dx > 0) return 1; if (dx < 0) return 3; if (dy > 0) return 2; return 0;
  }

  function describeSteps(steps) {
    if (!steps.length) return 'Rohling (unbearbeitet)';
    return steps.map(s => OP_LABEL[s] || s).join(' → ');
  }

  // Zählt Befehlsblöcke eines Programms (für Sterne); Wert-/Bedingungsblöcke zählen nicht
  function countBlocks(list) {
    let n = 0;
    if (list && list.defs) for (const k in list.defs) n += 1 + countBlocks(list.defs[k].body);
    if (list && list.events) for (const e of list.events) n += 1 + countBlocks(e.body);
    for (const node of list || []) {
      n++;
      if (node.body) n += countBlocks(node.body);
      if (node.then) n += countBlocks(node.then);
      if (node.else) n += countBlocks(node.else);
    }
    return n;
  }

  function variantCount(level) { return level.variants && level.variants.length ? level.variants.length : 1; }

  // Ganzes Level ohne Grafik durchrechnen – über alle Testkarten (Tests, Sterne-Bewertung)
  function simulate(level, programs) {
    let total = 0, last = null;
    for (let v = 0; v < variantCount(level); v++) {
      const w = new World(level, v);
      for (const id in programs) w.setProgram(id, programs[id]);
      w.start();
      for (let i = 0; i < w.maxTicks + 5 && w.status === 'running'; i++) w.step();
      last = w.result();
      total += last.tick;
      if (last.status !== 'won') return last;
    }
    last.tick = total;
    return last;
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

  /* ---------- Bau-Modus (Welt 1, Level 8): Platzierungen in ein Level einbauen ---------- */
  const BUILD_COST_KEYS = { belt: 'belt', arm: 'arm', machine: 'machine' };
  function buildLevel(base, items) {
    const lv = Object.assign({}, base);
    const rows = base.map.map(r => r.split(''));
    lv.legend = Object.assign({}, base.legend);
    lv.agents = (base.agents || []).slice();
    let code = 0;
    for (const it of items || []) {
      if (it.kind === 'belt') rows[it.y][it.x] = '^>v<'[it.dir];
      else if (it.kind === 'machine') {
        const ch = String.fromCharCode(48 + code++);   // '0', '1', …
        rows[it.y][it.x] = ch;
        lv.legend[ch] = { type: 'machine', out: it.dir, time: 8 };
        lv.agents.push({ id: it.id, kind: 'machine', x: it.x, y: it.y, label: 'Maschine ' + it.id });
      } else if (it.kind === 'arm') {
        rows[it.y][it.x] = '.';
        lv.agents.push({ id: it.id, kind: 'arm', x: it.x, y: it.y, dir: it.dir, label: 'Greifarm ' + it.id });
      }
    }
    lv.map = rows.map(r => r.join(''));
    lv.builtFrom = base;
    return lv;
  }
  function buildCount(items) {
    const n = { belt: 0, arm: 0, machine: 0 };
    for (const it of items || []) if (BUILD_COST_KEYS[it.kind]) n[it.kind]++;
    return n;
  }

  SW.buildLevel = buildLevel;
  SW.buildCount = buildCount;
  SW.World = World;
  SW.runList = runList;
  SW.evalExpr = evalExpr;
  SW.SWError = SWError;
  SW.DIRS = DIRS;
  SW.DUR = DUR;
  SW.BELT_TICKS = BELT_TICKS;
  SW.simulate = simulate;
  SW.stars = stars;
  SW.countBlocks = countBlocks;
  SW.variantCount = variantCount;
  SW.describeSteps = describeSteps;
  SW.OP_LABEL = OP_LABEL;
  SW.KIND_LABEL = KIND_LABEL;
  SW.ALPHA = ALPHA;
})(typeof window !== 'undefined' ? window : globalThis);
