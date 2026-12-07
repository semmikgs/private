/* Systemwerk – 2D-Bühne (Canvas, Draufsicht, Neon-Stil)
 * Liest nur den Zustand der Engine, verändert ihn nie.
 */
(function (global) {
  'use strict';
  const SW = global.SW = global.SW || {};

  const C = {
    bg: '#060a14',
    floor: '#0c1526',
    floorLine: 'rgba(34,211,238,0.06)',
    wall: '#111a2e',
    wallEdge: 'rgba(34,211,238,0.35)',
    belt: '#0f1a2c',
    beltMark: 'rgba(34,211,238,0.45)',
    cyan: '#22d3ee',
    amber: '#fbbf24',
    pink: '#f472b6',
    green: '#34d399',
    red: '#f87171',
    text: '#cbd5e1'
  };
  const OP_COLOR = { schneiden: '#22d3ee', pressen: '#a78bfa', lackieren: '#fbbf24' };
  const PAL = {
    factory: {
      bg: '#060a14', floor: '#0c1526', floorLine: 'rgba(34,211,238,0.06)', floorDot: 'rgba(34,211,238,0.10)',
      wall: '#111a2e', wallEdge: 'rgba(34,211,238,0.35)', wallHatch: 'rgba(34,211,238,0.08)', glow: '#22d3ee', backdrop: 'rgba(34,211,238,0.07)'
    },
    mars: {
      bg: '#0c0604', floor: '#1d0f09', floorLine: 'rgba(251,146,60,0.06)', floorDot: 'rgba(251,146,60,0.16)',
      wall: '#2b140b', wallEdge: 'rgba(251,146,60,0.5)', wallHatch: 'rgba(251,146,60,0.07)', glow: '#fb923c', backdrop: 'rgba(251,146,60,0.09)', speckle: true
    },
    city: {
      bg: '#04080b', floor: '#0d1d17', floorLine: 'rgba(52,211,153,0.05)', floorDot: 'rgba(52,211,153,0.08)',
      wall: '#0a1016', wallEdge: 'rgba(52,211,153,0.35)', wallHatch: 'rgba(52,211,153,0.05)', glow: '#34d399', backdrop: 'rgba(52,211,153,0.07)', city: true
    }
  };
  PAL.chain = {
    bg: '#0b0310', floor: '#1a0820', floorLine: 'rgba(232,121,249,0.06)', floorDot: 'rgba(232,121,249,0.1)',
    wall: '#12051a', wallEdge: 'rgba(232,121,249,0.4)', wallHatch: 'rgba(232,121,249,0.06)', glow: '#e879f9', backdrop: 'rgba(232,121,249,0.08)'
  };
  PAL.net = {
    bg: '#03100f', floor: '#06201d', floorLine: 'rgba(45,212,191,0.06)', floorDot: 'rgba(45,212,191,0.1)',
    wall: '#041714', wallEdge: 'rgba(45,212,191,0.4)', wallHatch: 'rgba(45,212,191,0.06)', glow: '#2dd4bf', backdrop: 'rgba(45,212,191,0.08)'
  };
  PAL.rocket = {
    bg: '#04060f', floor: '#0b1022', floorLine: 'rgba(96,165,250,0.06)', floorDot: 'rgba(96,165,250,0.1)',
    wall: '#070b18', wallEdge: 'rgba(96,165,250,0.4)', wallHatch: 'rgba(96,165,250,0.06)', glow: '#60a5fa', backdrop: 'rgba(96,165,250,0.08)'
  };
  PAL.crypto = {
    bg: '#07040e', floor: '#120a1f', floorLine: 'rgba(192,132,252,0.06)', floorDot: 'rgba(192,132,252,0.1)',
    wall: '#0d0718', wallEdge: 'rgba(192,132,252,0.4)', wallHatch: 'rgba(192,132,252,0.06)', glow: '#c084fc', backdrop: 'rgba(192,132,252,0.08)'
  };
  PAL.swarm = {
    bg: '#06040a', floor: '#0e1412', floorLine: 'rgba(244,114,182,0.05)', floorDot: 'rgba(244,114,182,0.08)',
    wall: '#0b0910', wallEdge: 'rgba(244,114,182,0.4)', wallHatch: 'rgba(244,114,182,0.05)', glow: '#f472b6', backdrop: 'rgba(244,114,182,0.07)'
  };
  PAL.robot = {
    bg: '#0a0703', floor: '#15100a', floorLine: 'rgba(251,191,36,0.05)', floorDot: 'rgba(251,191,36,0.08)',
    wall: '#0f0b06', wallEdge: 'rgba(251,191,36,0.4)', wallHatch: 'rgba(251,191,36,0.05)', glow: '#fbbf24', backdrop: 'rgba(251,191,36,0.07)'
  };
  const ROUTE_COL = { A: '#22d3ee', B: '#fbbf24' };
  const ROADS = { road: 1, cross: 1, light: 1, junction: 1, goal: 1, parking: 1, parked: 1 };
  // deterministische Pseudo-Zufallszahl je Feld (für Gestein, Krater …)
  const hash = (x, y, k) => { let h = (x * 374761393 + y * 668265263 + (k || 0) * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };

  class Stage {
    constructor(canvas) {
      this.cv = canvas;
      this.ctx = canvas.getContext('2d');
      this.world = null;
      this.particles = [];
      this.flash = null;
      this.time = 0;
      this.pal = PAL.factory;
    }

    setWorld(w, theme) { this.world = w; this.pal = PAL[theme] || PAL.factory; this.particles = []; this.flash = null; this.resize(); }

    resize() {
      const r = this.cv.getBoundingClientRect();
      this.measured = { w: Math.round(r.width), h: Math.round(r.height) };
      const dpr = Math.min(2, global.devicePixelRatio || 1);
      this.cv.width = Math.max(10, Math.round(r.width * dpr));
      this.cv.height = Math.max(10, Math.round(r.height * dpr));
      this.dpr = dpr;
      this.W = r.width; this.H = r.height;
      if (this.world) {
        const pad = 24;
        // nie 0 oder negativ (z. B. wenn die Bühne beim Messen noch unsichtbar war)
        this.cell = Math.max(4, Math.floor(Math.min((this.W - pad * 2) / this.world.w, (this.H - pad * 2) / this.world.h, 120)));
        this.ox = Math.round((this.W - this.cell * this.world.w) / 2);
        this.oy = Math.round((this.H - this.cell * this.world.h) / 2);
      }
    }

    // Ereignisse der Engine in Effekte übersetzen
    handleEvents(events) {
      for (const e of events) {
        if (e.type === 'deliver') {
          const sink = this.findTile('sink');
          if (sink) this.burst(sink.x, sink.y, C.green, 22);
        } else if (e.type === 'processed') {
          this.burst(e.x, e.y, OP_COLOR[e.op] || C.cyan, 10);
        } else if (e.type === 'fail') {
          const a = e.agentId && this.world.agent(e.agentId);
          this.flash = { x: a ? a.x : null, y: a ? a.y : null, t: 0 };
        } else if (e.type === 'won') {
          const sink = this.findTile('sink');
          if (sink) this.burst(sink.x, sink.y, C.amber, 40);
        }
      }
    }

    findTile(type) {
      for (const [k, t] of this.world.tiles) if (t.type === type) { const [x, y] = k.split(',').map(Number); return { x, y, t }; }
      return null;
    }

    burst(x, y, color, n) {
      const cx = this.ox + (x + 0.5) * this.cell, cy = this.oy + (y + 0.5) * this.cell;
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, v = 0.6 + Math.random() * 2.2;
        this.particles.push({ x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, color });
      }
    }

    /* ---------- Zeichnen ---------- */
    // t = Engine-Takt mit Bruchteil (für flüssige Bewegungen)
    draw(t, dt, opts) {
      // Größe selbst prüfen: Hat sich die Bühne seit dem letzten Messen verändert, neu vermessen
      const cw = this.cv.clientWidth, ch = this.cv.clientHeight;
      if (!cw || !ch) return;                       // gerade unsichtbar → nichts zeichnen
      if (!this.measured || this.measured.w !== cw || this.measured.h !== ch) this.resize();
      const ctx = this.ctx, w = this.world;
      this.time += dt;
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.fillStyle = this.pal.bg;
      ctx.fillRect(0, 0, this.W, this.H);
      this.drawBackdrop();
      if (!w) return;
      if (w.ledger) { this.drawLedgerScene(w, t); this.drawFailFlash(dt); return; }
      if (w.cipher) { this.drawCipher(w, t, dt); this.drawParticles(dt); return; }
      if (w.robot) { this.drawRobotScene(w, t); this.drawParticles(dt); this.drawFailFlash(dt); return; }
      if (w.rocket) { this.drawRocketScene(w, t); this.drawFailFlash(dt); return; }
      if (w.net) { this.drawNetScene(w, t, opts); this.drawFailFlash(dt); return; }
      const s = this.cell;

      // Kacheln
      for (let y = 0; y < w.h; y++) for (let x = 0; x < w.w; x++) this.drawTile(x, y, w.tile(x, y), t);
      if (w.markers && w.markers.size) this.drawMarkers(w);
      for (let y = 0; y < w.h; y++) for (let x = 0; x < w.w; x++) { const tt = w.tile(x, y); if ((tt.type === 'source' || tt.type === 'sink') && tt.road && tt.kind === 'gast') this.drawTaxiSign(w, x, y, tt); }
      if (w.routes) this.drawRoutes(w);
      if (w.fires && w.fires.size) this.drawFires(w);
      // Teile
      for (const [k, item] of w.items) {
        const [x, y] = k.split(',').map(Number);
        const tl = w.tile(x, y);
        let px = x + 0.5, py = y + 0.5;
        if (tl.type === 'belt') {
          const d = SW.DIRS[tl.dir];
          const moving = item.beltT < SW.BELT_TICKS;
          const prog = Math.min(1, (item.beltT + (moving && w.status === 'running' ? (t % 1) : 0)) / SW.BELT_TICKS);
          const off = item.from ? prog - 0.5 : prog * 0.5;
          px += d.x * off; py += d.y * off;
        }
        this.drawItem(this.ox + px * s, this.oy + py * s, item, s * 0.34);
      }
      // Agenten
      for (const a of w.agents) if (a.kind === 'arm') this.drawArm(a, t);
      for (const a of w.agents) if (a.kind === 'rover') this.drawRover(a, t);
      if (w.peds) for (const p of w.peds) this.drawPed(p, t);
      if (w.npcs) for (const n of w.npcs) if (n.active) this.drawCar(n, t, n.color, false);
      for (const a of w.agents) if (a.kind === 'car') this.drawCar(a, t, '#34d399', true);
      for (const a of w.agents) if (a.kind === 'drone') this.drawDrone(a, t);
      for (const a of w.agents) if (a.kind === 'machine') this.drawMachineChip(a);
      // Fortschritt arbeitender Maschinen über den Geräten (bleibt sichtbar, wenn eine Drohne darüber schwebt)
      for (const [k, tl] of w.tiles) {
        if (tl.type !== 'machine' || tl.state !== 'busy') continue;
        const [x, y] = k.split(',').map(Number);
        const p = 1 - tl.timer / tl.time;
        ctx.strokeStyle = OP_COLOR[tl.op] || C.pink; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(this.ox + (x + 0.5) * s, this.oy + (y + 0.5) * s, s * 0.46, -Math.PI / 2, -Math.PI / 2 + p * Math.PI * 2); ctx.stroke();
      }
      // Befehlsanzeigen über den Geräten
      if (opts && opts.labels && !(w.swarm && w.agents.length > 4)) for (const a of w.agents) if (!(a.anim && a.anim.route)) this.drawCommandTag(a, t);

      this.drawParticles(dt);
      if (false) for (const p of this.particles) {
        p.x += p.vx; p.y += p.vy; p.vx *= 0.94; p.vy *= 0.94; p.life -= dt * 1.4;
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
      }
      ctx.globalAlpha = 1;
      this.particles = this.particles.filter(p => p.life > 0);

      if (w.storm) this.drawStorm();
      if (w.swarm) this.drawMemory(w);
      if (opts && opts.build) this.drawBuild(opts.build);
      if (w.station) this.drawGauges(w.station);

      // Fehler-Markierung
      if (this.flash) {
        this.flash.t += dt;
        const pulse = 0.5 + 0.5 * Math.sin(this.time * 8);
        if (this.flash.x != null) {
          ctx.strokeStyle = C.red; ctx.lineWidth = 3;
          ctx.globalAlpha = 0.5 + pulse * 0.5;
          ctx.beginPath();
          ctx.arc(this.ox + (this.flash.x + 0.5) * s, this.oy + (this.flash.y + 0.5) * s, s * (0.55 + pulse * 0.1), 0, Math.PI * 2);
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
        if (this.flash.t < 0.5) {
          ctx.fillStyle = 'rgba(248,113,113,' + (0.18 * (1 - this.flash.t * 2)) + ')';
          ctx.fillRect(0, 0, this.W, this.H);
        }
      }
    }

    /* ---------- Welt 8: Netzwerk ---------- */
    drawNetScene(w, t, opts) {
      const ctx = this.ctx, net = w.net, W = this.W, H = this.H;
      const top = 70, pad = 50;
      const sx = (W - pad * 2) / 100, sy = (H - top - pad) / 60;
      const P = id => { const n = net.nodes[id]; return { x: pad + n.x * sx, y: top + n.y * sy }; };
      const pcol = p => p.bad ? '#f87171' : p.type === 'MAIL' ? '#fbbf24' : p.type === 'SPIEL' ? '#a78bfa' : '#5eead4';
      const dot = (x, y, p, r) => {
        ctx.fillStyle = pcol(p); ctx.shadowColor = pcol(p); ctx.shadowBlur = 10;
        ctx.beginPath(); ctx.arc(x, y, r || 7, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
        if (p.bad) { ctx.strokeStyle = '#450a0a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x - 3, y - 3); ctx.lineTo(x + 3, y + 3); ctx.moveTo(x + 3, y - 3); ctx.lineTo(x - 3, y + 3); ctx.stroke(); }
      };
      // Leitungen
      for (const l of net.links) {
        const a = P(l.a), b = P(l.b), down = w.linkDown(l);
        ctx.save();
        ctx.strokeStyle = down ? 'rgba(248,113,113,0.7)' : 'rgba(45,212,191,0.45)'; ctx.lineWidth = l.gap > 1 ? 2 : 4;
        if (down) ctx.setLineDash([8, 8]);
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); ctx.restore();
        if (down) { const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2; ctx.font = '700 18px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('⚡', mx, my); }
        // Portnummern an Routern
        for (const [id, port, other] of [[l.a, l.pa, l.b], [l.b, l.pb, l.a]]) {
          const n = net.nodes[id]; if (n.type !== 'router') continue;
          const p = P(id), o = P(other), d = Math.hypot(o.x - p.x, o.y - p.y) || 1;
          const qx = p.x + (o.x - p.x) / d * 46, qy = p.y + (o.y - p.y) / d * 46;
          ctx.fillStyle = '#042f2e'; ctx.strokeStyle = '#2dd4bf'; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.arc(qx, qy, 10, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#ccfbf1'; ctx.font = '700 11px "JetBrains Mono", monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(port), qx, qy + 1);
        }
        // Warteschlangen
        for (const dir of ['ab', 'ba']) {
          const q = l.q[dir]; if (!q.length) continue;
          const from = P(dir === 'ab' ? l.a : l.b), to = P(dir === 'ab' ? l.b : l.a), d = Math.hypot(to.x - from.x, to.y - from.y) || 1;
          const ux = (to.x - from.x) / d, uy = (to.y - from.y) / d;
          q.slice(0, 8).forEach((p, i) => dot(from.x + ux * (64 + i * 0) - uy * (14 + i * 9), from.y + uy * 64 + ux * (14 + i * 9), p, 4));
        }
      }
      // fliegende Pakete
      for (const f of net.fly) {
        const a = P(f.dir === 'ab' ? f.link.a : f.link.b), b = P(f.dir === 'ab' ? f.link.b : f.link.a);
        const k = Math.max(0, Math.min(1, (t - f.start) / Math.max(1, f.arrive - f.start)));
        dot(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k, f.p);
      }
      // Knoten
      for (const id in net.nodes) {
        const n = net.nodes[id], p = P(id), ag = w.agent(id);
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        if (n.type === 'router') {
          const prog = !!ag, err = w.error && w.error.agentId === id;
          ctx.fillStyle = prog ? '#0f2f2c' : '#1e293b'; ctx.strokeStyle = err ? '#f87171' : prog ? '#2dd4bf' : '#64748b'; ctx.lineWidth = 3;
          if (prog) { ctx.shadowColor = '#2dd4bf'; ctx.shadowBlur = 14; }
          ctx.beginPath(); ctx.arc(p.x, p.y, 30, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.shadowBlur = 0;
          // Pfeil-Symbol
          ctx.strokeStyle = prog ? '#5eead4' : '#94a3b8'; ctx.lineWidth = 2;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { ctx.beginPath(); ctx.moveTo(p.x + dx * 6, p.y + dy * 6); ctx.lineTo(p.x + dx * 16, p.y + dy * 16); ctx.stroke(); }
          ctx.fillStyle = '#e2e8f0'; ctx.font = '700 12px Orbitron, sans-serif'; ctx.fillText(n.label, p.x, p.y + 44);
          if (ag) {
            if (ag.cur) dot(p.x, p.y, ag.cur, 9);
            if (ag.inbox.length) {
              ctx.fillStyle = '#fbbf24'; ctx.font = '700 11px "JetBrains Mono", monospace';
              ctx.fillText('📥 ' + ag.inbox.length, p.x, p.y - 42);
            }
            if (ag.cur && opts && opts.labels) {
              ctx.font = '600 11px "JetBrains Mono", monospace'; ctx.fillStyle = '#ccfbf1';
              ctx.fillText('→ ' + ag.cur.to + (ag.cur.type ? ' · ' + ag.cur.type : '') + ' · TTL ' + ag.cur.ttl, p.x, p.y + 60);
            }
          }
        } else {
          const cloud = n.cloud, bw = 74, bh = 46;
          ctx.fillStyle = '#0b1f1d'; ctx.strokeStyle = 'rgba(94,234,212,0.7)'; ctx.lineWidth = 2;
          if (cloud) {
            ctx.beginPath();
            for (const [dx, dy, r] of [[-20, 4, 18], [0, -8, 22], [22, 4, 18], [0, 10, 18]]) { ctx.moveTo(p.x + dx + r, p.y + dy); ctx.arc(p.x + dx, p.y + dy, r, 0, Math.PI * 2); }
            ctx.fill(); ctx.stroke();
          } else {
            ctx.beginPath(); ctx.roundRect(p.x - bw / 2, p.y - bh / 2, bw, bh, 8); ctx.fill(); ctx.stroke();
            ctx.fillStyle = 'rgba(94,234,212,0.15)'; ctx.fillRect(p.x - bw / 2 + 8, p.y - bh / 2 + 8, bw - 16, bh - 22);
          }
          ctx.fillStyle = '#e2e8f0'; ctx.font = '700 13px Orbitron, sans-serif'; ctx.fillText(n.label, p.x, p.y + (cloud ? 2 : 14));
          if (n.type === 'net' && n.net !== '*') { ctx.font = '500 10px "JetBrains Mono", monospace'; ctx.fillStyle = '#94a3b8'; ctx.fillText(n.net + '.x', p.x, p.y + 40); }
        }
      }
      // Bilanz
      ctx.textAlign = 'right'; ctx.textBaseline = 'alphabetic'; ctx.font = '600 11px "JetBrains Mono", monospace'; ctx.fillStyle = '#94a3b8';
      ctx.fillText('zugestellt ' + w.delivered + ' · verworfen ' + net.dropped + ' · unterwegs ' + (net.spawned - net.resolved), W - 14, 26);
    }

    /* ---------- Welt 7: Rakete ---------- */
    drawRocketScene(w, t) {
      const ctx = this.ctx, r = w.rocket, lv = w.level, W = this.W, H = this.H;
      const vw = Math.max(200, W - 230), vh = H;               // Flugansicht links, Anzeigen rechts
      // Himmel: blau am Boden, schwarz im All
      const space = Math.min(1, r.h / 60000);
      const sky = ctx.createLinearGradient(0, 0, 0, vh);
      sky.addColorStop(0, 'rgb(' + Math.round(10 + 20 * (1 - space)) + ',' + Math.round(15 + 60 * (1 - space)) + ',' + Math.round(40 + 120 * (1 - space)) + ')');
      sky.addColorStop(1, 'rgb(' + Math.round(20 + 40 * (1 - space)) + ',' + Math.round(30 + 90 * (1 - space)) + ',' + Math.round(60 + 140 * (1 - space)) + ')');
      ctx.fillStyle = sky; ctx.fillRect(0, 0, vw, vh);
      if (space > 0.2) { ctx.fillStyle = 'rgba(255,255,255,' + (space * 0.8) + ')'; for (let i = 0; i < 60; i++) ctx.fillRect(hash(i, 1, 3) * vw, hash(i, 2, 4) * vh * 0.8, 1.5, 1.5); }
      // Maßstab
      const pad = 40;
      const goalH = lv.win.type === 'apex' ? (lv.win.max < 1e8 ? lv.win.max : lv.win.min) : lv.win.type === 'orbit' ? lv.win.h : (lv.rocket.start && lv.rocket.start.h) || 2000;
      const maxH = Math.max(goalH * 1.25, r.h * 1.15, ...r.trail.map(p => p[1] * 1.1), 1000);
      const maxX = Math.max(1, ...r.trail.map(p => p[0]), r.x) * 1.15;
      const useX = maxX > maxH * 0.05;
      const padT = 80, sy = (vh - pad - padT) / maxH, sx = useX ? (vw - pad * 2) / Math.max(maxX, maxH * 0.6) : 0;
      const px = x => useX ? pad + x * sx : vw / 2, py = h => vh - pad - h * sy;
      // Boden
      ctx.fillStyle = '#14532d'; ctx.fillRect(0, py(0), vw, vh - py(0));
      ctx.strokeStyle = '#4ade80'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, py(0)); ctx.lineTo(vw, py(0)); ctx.stroke();
      // Zielmarken
      ctx.save(); ctx.setLineDash([6, 6]); ctx.lineWidth = 1.5;
      if (lv.win.type === 'apex') {
        ctx.fillStyle = 'rgba(52,211,153,0.12)'; ctx.fillRect(0, py(Math.min(lv.win.max, maxH)), vw, py(lv.win.min) - py(Math.min(lv.win.max, maxH)));
        ctx.strokeStyle = '#34d399'; ctx.beginPath(); ctx.moveTo(0, py(lv.win.min)); ctx.lineTo(vw, py(lv.win.min)); ctx.stroke();
      }
      if (lv.win.type === 'orbit') { ctx.strokeStyle = '#a78bfa'; ctx.beginPath(); ctx.moveTo(0, py(lv.win.h)); ctx.lineTo(vw, py(lv.win.h)); ctx.stroke(); }
      if (lv.minApex) { ctx.strokeStyle = '#fbbf24'; ctx.beginPath(); ctx.moveTo(0, py(lv.minApex)); ctx.lineTo(vw, py(lv.minApex)); ctx.stroke(); }
      ctx.restore();
      ctx.font = '600 11px Orbitron, sans-serif'; ctx.fillStyle = 'rgba(226,232,240,0.7)'; ctx.textAlign = 'left';
      for (let k = 0; k <= 4; k++) { const hh = maxH * k / 4; if (k) ctx.fillText((hh >= 1000 ? (hh / 1000).toFixed(hh < 10000 ? 1 : 0) + ' km' : Math.round(hh) + ' m'), 6, py(hh) - 4); }
      // Rampe
      ctx.fillStyle = '#94a3b8'; ctx.fillRect(px(0) - 14, py(0) - 4, 28, 4);
      // Flugbahn
      if (r.trail.length > 1) {
        ctx.strokeStyle = 'rgba(251,191,36,0.7)'; ctx.lineWidth = 2; ctx.beginPath();
        r.trail.forEach(([x, h], i) => { if (i) ctx.lineTo(px(x), py(h)); else ctx.moveTo(px(x), py(h)); });
        ctx.lineTo(px(r.x), py(r.h)); ctx.stroke();
      }
      // Rakete
      const rx = px(r.x), ry = py(r.h);
      ctx.save(); ctx.translate(rx, ry); ctx.rotate(r.pitch * Math.PI / 180);
      const st = r.stages[r.si], firing = st && st.fuel > 0 && r.throttle > 0;
      if (firing) {
        const fl = 12 + r.throttle * 0.35 * (0.8 + 0.2 * Math.sin(this.time * 40));
        const g = ctx.createLinearGradient(0, 0, 0, fl); g.addColorStop(0, '#fde68a'); g.addColorStop(1, 'rgba(239,68,68,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-6, 2); ctx.lineTo(0, fl); ctx.lineTo(6, 2); ctx.closePath(); ctx.fill();
      }
      const stagesLeft = r.stages.length - r.si;
      const bodyH = 26 + stagesLeft * 10;
      ctx.fillStyle = '#e5e7eb'; ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(-6, -bodyH); ctx.lineTo(0, -bodyH - 12); ctx.lineTo(6, -bodyH); ctx.lineTo(6, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
      for (let k = 1; k < stagesLeft; k++) { ctx.strokeStyle = '#64748b'; ctx.beginPath(); ctx.moveTo(-6, -k * 12); ctx.lineTo(6, -k * 12); ctx.stroke(); }
      ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(-11, 5); ctx.lineTo(-6, -8); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(6, 0); ctx.lineTo(11, 5); ctx.lineTo(6, -8); ctx.closePath(); ctx.fill();
      ctx.restore();
      // Countdown-Anzeige
      if (lv.countdown && !r.liftoff) {
        const last = r.shows.length ? r.shows[r.shows.length - 1] : '–';
        ctx.font = '800 72px Orbitron, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = 'rgba(251,191,36,0.9)'; ctx.shadowColor = '#fbbf24'; ctx.shadowBlur = 20;
        ctx.fillText(String(last), vw / 2, vh * 0.35); ctx.shadowBlur = 0;
      }
      // Anzeigen rechts
      const x0 = vw + 10, gw = W - vw - 20;
      ctx.fillStyle = '#0b0f19'; ctx.fillRect(vw, 0, W - vw, H);
      const row = (label, val, y, col) => {
        ctx.font = '600 10px Orbitron, sans-serif'; ctx.fillStyle = '#94a3b8'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; ctx.fillText(label, x0, y);
        ctx.font = '500 17px "JetBrains Mono", monospace'; ctx.fillStyle = col || '#e2e8f0'; ctx.textAlign = 'right'; ctx.fillText(val, x0 + gw, y + 18);
      };
      let y = 70;
      row('HÖHE', r.h >= 10000 ? (r.h / 1000).toFixed(1) + ' km' : Math.round(r.h) + ' m', y); y += 42;
      row('STEIGEN', r.vy.toFixed(0) + ' m/s', y, r.vy < -10 ? '#f87171' : '#e2e8f0'); y += 42;
      if (lv.win.type === 'orbit' || lv.rocket.R) { row('BAHN / ORBIT', Math.round(r.vx) + ' / ' + Math.round(w.vCirc(r.h)), y, '#a78bfa'); y += 42; }
      row('BESCHLEUNIGUNG', r.g.toFixed(2) + ' g', y, lv.gLimit && r.g > lv.gLimit * 0.9 ? '#fbbf24' : '#e2e8f0'); y += 42;
      row('SCHUB · NEIGUNG', r.throttle + ' % · ' + Math.round(r.pitch) + '°', y); y += 46;
      ctx.font = '600 10px Orbitron, sans-serif'; ctx.fillStyle = '#94a3b8'; ctx.textAlign = 'left'; ctx.fillText('TREIBSTOFF', x0, y); y += 8;
      r.stages.forEach((s2, i) => {
        const dropped = i < r.si, cur = i === r.si;
        ctx.fillStyle = '#1e293b'; ctx.fillRect(x0, y, gw, 10);
        ctx.fillStyle = dropped ? '#475569' : cur ? '#f97316' : '#fdba74';
        ctx.fillRect(x0, y, gw * s2.fuel / s2.fuel0, 10);
        ctx.font = '500 10px "JetBrains Mono", monospace'; ctx.fillStyle = '#e2e8f0'; ctx.textAlign = 'right';
        ctx.fillText('Stufe ' + (i + 1) + (dropped ? ' (ab)' : ''), x0 + gw, y + 22);
        y += 30;
      });
      if (r.apex != null) row('GIPFELHÖHE', (r.apex / 1000).toFixed(1) + ' km', y + 4, '#34d399');
    }

    drawFailFlash(dt) {
      if (!this.flash) return;
      this.flash.t += dt;
      if (this.flash.t < 0.5) { this.ctx.fillStyle = 'rgba(248,113,113,' + (0.18 * (1 - this.flash.t * 2)) + ')'; this.ctx.fillRect(0, 0, this.W, this.H); }
    }

    /* ---------- Welt 6: Roboter (Seitenansicht) ---------- */
    drawRobotScene(w, t) {
      const ctx = this.ctx, r = w.robot, a = w.agents.find(x => x.kind === 'robot');
      const n = r.ground.length, W = this.W, H = this.H;
      const cw = Math.min(80, (W - 40) / n), unit = cw * 0.45;
      const x0 = (W - cw * n) / 2, base = H - 70;
      const gx = x => x0 + (x + 0.5) * cw;
      const gy = h => base - h * unit;
      const heightAt = x => { const i = Math.max(0, Math.min(n - 1, Math.floor(x + 0.5))); return (r.ground[i] || 0) + (r.obstacles[i] || 0); };
      // Boden
      ctx.save();
      for (let i = 0; i < n; i++) {
        const h = r.ground[i] || 0, px = x0 + i * cw;
        ctx.fillStyle = '#1c140b'; ctx.fillRect(px, gy(h), cw, H - gy(h));
        ctx.strokeStyle = 'rgba(251,191,36,0.55)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(px, gy(h)); ctx.lineTo(px + cw, gy(h)); ctx.stroke();
        const hp = i > 0 ? (r.ground[i - 1] || 0) : h;
        if (hp !== h) { ctx.beginPath(); ctx.moveTo(px, gy(hp)); ctx.lineTo(px, gy(h)); ctx.stroke(); }
        ctx.fillStyle = 'rgba(251,191,36,0.25)'; ctx.font = '500 10px "JetBrains Mono", monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
        ctx.fillText(String(i), px + cw / 2, gy(h) + 6);
      }
      // Hindernisse
      for (const k in r.obstacles) {
        const i = +k, oh = r.obstacles[k], bw = cw * 0.86, px = x0 + i * cw + (cw - bw) / 2, top = gy((r.ground[i] || 0) + oh);
        ctx.fillStyle = '#7c2d12'; ctx.strokeStyle = '#fb923c'; ctx.lineWidth = 1.5;
        ctx.fillRect(px, top, bw, oh * unit); ctx.strokeRect(px, top, bw, oh * unit);
        ctx.beginPath(); ctx.moveTo(px, top); ctx.lineTo(px + bw, top + oh * unit); ctx.moveTo(px + bw, top); ctx.lineTo(px, top + oh * unit); ctx.stroke();
      }
      const lvlY = (i, lvl) => gy(r.ground[i] || 0) - (lvl === 'unten' ? 0.3 : lvl === 'mitte' ? 2.2 : 3.6) * unit;
      // Regale
      for (const sh of r.shelves) {
        const px = gx(sh.x), y = lvlY(sh.x, sh.level);
        ctx.strokeStyle = '#a16207'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(px - cw * 0.45, y + 4); ctx.lineTo(px + cw * 0.45, y + 4); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(px + cw * 0.45, y + 4); ctx.lineTo(px + cw * 0.45, gy(r.ground[sh.x] || 0)); ctx.stroke();
        for (let k = 0; k < sh.filled; k++) this.drawCrate(px - cw * 0.2 + k * cw * 0.25, y - cw * 0.12, cw * 0.28);
        ctx.fillStyle = '#fbbf24'; ctx.font = '600 10px Orbitron, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
        ctx.fillText('REGAL', px, y - cw * 0.3);
      }
      // Kisten (auf Tisch oder Boden)
      for (const b of r.boxes) {
        if (b.taken) continue;
        const px = gx(b.x), y = lvlY(b.x, b.level);
        if (b.level !== 'unten') {
          ctx.strokeStyle = '#78716c'; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.moveTo(px - cw * 0.35, y + 4); ctx.lineTo(px + cw * 0.35, y + 4); ctx.moveTo(px - cw * 0.3, y + 4); ctx.lineTo(px - cw * 0.3, gy(r.ground[b.x] || 0)); ctx.moveTo(px + cw * 0.3, y + 4); ctx.lineTo(px + cw * 0.3, gy(r.ground[b.x] || 0)); ctx.stroke();
        }
        this.drawCrate(px, y - cw * 0.14, cw * 0.3);
      }
      // Ziel
      if (r.goal != null) {
        const px = gx(r.goal), y = gy(r.ground[r.goal] || 0);
        ctx.strokeStyle = '#e2e8f0'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(px, y); ctx.lineTo(px, y - unit * 4.5); ctx.stroke();
        const wv = Math.sin(this.time * 4) * 3;
        ctx.fillStyle = '#34d399'; ctx.beginPath(); ctx.moveTo(px, y - unit * 4.5); ctx.lineTo(px + cw * 0.6, y - unit * 4.1 + wv); ctx.lineTo(px, y - unit * 3.6); ctx.closePath(); ctx.fill();
      }
      ctx.restore();
      if (a && a.feet) this.drawRobot(a, t, { gx, gy, heightAt, cw, unit });
      if (r.poses) this.drawPoses(r);
      if (r.gusts.length && a) this.drawTiltGauge(a, w);
    }

    drawCrate(cx, cy, sz) {
      const ctx = this.ctx;
      ctx.fillStyle = '#a16207'; ctx.strokeStyle = '#fde68a'; ctx.lineWidth = 1.5;
      ctx.fillRect(cx - sz / 2, cy - sz / 2, sz, sz); ctx.strokeRect(cx - sz / 2, cy - sz / 2, sz, sz);
      ctx.beginPath(); ctx.moveTo(cx - sz / 2, cy); ctx.lineTo(cx + sz / 2, cy); ctx.stroke();
    }

    drawRobot(a, t, g) {
      const ctx = this.ctx, { gx, gy, heightAt, cw, unit } = g;
      const an = a.anim, p = an ? Math.max(0, Math.min(1, (t - an.start) / an.dur)) : 1;
      const foot = side => {
        let x = a.feet[side], lift = 0;
        if (an && an.leg === side && p < 1) {
          x = an.from + (an.to - an.from) * p;
          const h0 = heightAt(an.from), h1 = heightAt(an.to);
          // Fuß hebt sich über die höhere der beiden Stellen und setzt dann auf dem Zielfeld auf
          const top = Math.max(h0, h1) + 0.6;
          const hy = p < 0.5 ? h0 + (top - h0) * Math.sin(p * Math.PI) : h1 + (top - h1) * Math.sin(p * Math.PI);
          return { x: gx(x), y: gy(hy), gx: x };
        }
        else if (a.pendingLeg && a.pendingLeg.side === side) x = a.pendingLeg.to;
        return { x: gx(x), y: gy(heightAt(x)) - lift, gx: x };
      };
      const L = foot('L'), R = foot('R');
      const legLen = unit * 2.4, torso = unit * 2.4;
      // Hüfte: zwischen den Standhöhen beider Füße (ein Fuß auf der Kiste, einer am Boden)
      const standH = side => (an && an.leg === side && p < 1) ? heightAt(an.from) + (heightAt(an.to) - heightAt(an.from)) * p : heightAt(a.pendingLeg && a.pendingLeg.side === side ? a.pendingLeg.to : a.feet[side]);
      const hipX = (L.x + R.x) / 2, hipY = gy((standH('L') + standH('R')) / 2 + 0.3 * Math.abs(standH('L') - standH('R'))) - legLen;
      const joint = j => (an && an.joint === j && p < 1) ? an.jFrom + (an.jTo - an.jFrom) * p : a.joints[j];
      const sh = joint('schulter'), el = joint('ellbogen');
      ctx.save();
      // Beine
      const drawLeg = (f, col) => {
        const kx = (hipX + f.x) / 2 + cw * 0.12, ky = (hipY + f.y) / 2;
        ctx.strokeStyle = col; ctx.lineWidth = Math.max(4, cw * 0.1); ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(hipX, hipY); ctx.lineTo(kx, ky); ctx.lineTo(f.x, f.y - 3); ctx.stroke();
        ctx.fillStyle = col; ctx.fillRect(f.x - cw * 0.12, f.y - 6, cw * 0.3, 6);
        ctx.fillStyle = '#fbbf24'; ctx.beginPath(); ctx.arc(kx, ky, 3, 0, Math.PI * 2); ctx.fill();
      };
      drawLeg(R, '#78716c'); drawLeg(L, '#d6d3d1');
      // Oberkörper mit Neigung
      ctx.translate(hipX, hipY);
      ctx.rotate((a.tilt || 0) * Math.PI / 180);
      ctx.fillStyle = '#e7e5e4'; ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 2;
      ctx.shadowColor = '#fbbf24'; ctx.shadowBlur = 10;
      roundRect(ctx, -cw * 0.2, -torso, cw * 0.4, torso, 6); ctx.fill(); ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#0f172a'; ctx.fillRect(-cw * 0.12, -torso * 0.75, cw * 0.24, torso * 0.3);
      ctx.fillStyle = '#34d399'; ctx.fillRect(-cw * 0.08, -torso * 0.68, cw * 0.16 * (0.5 + 0.5 * Math.sin(this.time * 3)), 3);
      // Kopf
      ctx.fillStyle = '#e7e5e4'; roundRect(ctx, -cw * 0.17, -torso - cw * 0.36, cw * 0.34, cw * 0.3, 6); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#0f172a'; ctx.fillRect(-cw * 0.02, -torso - cw * 0.28, cw * 0.18, cw * 0.1);
      ctx.fillStyle = '#22d3ee'; ctx.fillRect(cw * 0.06, -torso - cw * 0.26, cw * 0.06, cw * 0.06);
      // Arm: Schulter 0° = unten, 90° = vorne, 180° = oben
      const upper = unit * 1.3, fore = unit * 1.2;
      const a1 = (sh - 90) * Math.PI / 180;  // 0 rad = vorne (+x)
      const sx = 0, sy = -torso * 0.9;
      const ex = sx + Math.cos(-a1) * upper * Math.cos(0) , ey = sy - Math.sin(a1) * upper;
      const ex2 = sx + Math.cos(a1) * upper;
      const a2 = a1 + el * Math.PI / 180;
      const hx = ex2 + Math.cos(a2) * fore, hy = ey - Math.sin(a2) * fore;
      void ex;
      ctx.strokeStyle = '#d6d3d1'; ctx.lineWidth = Math.max(4, cw * 0.09); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex2, ey); ctx.lineTo(hx, hy); ctx.stroke();
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath(); ctx.arc(sx, sy, 4, 0, Math.PI * 2); ctx.arc(ex2, ey, 3, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(hx, hy, 4, 0, Math.PI * 2); ctx.fill();
      if (a.carry) this.drawCrate(hx + cw * 0.1, hy, cw * 0.3);
      // Winkelanzeige
      ctx.rotate(-(a.tilt || 0) * Math.PI / 180);
      ctx.font = '500 11px "JetBrains Mono", monospace'; ctx.fillStyle = '#fbbf24'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText('S ' + Math.round(sh) + '°  E ' + Math.round(el) + '°', -cw * 0.6, -torso - cw * 0.6);
      if (a.action && !a.done && this.world.status !== 'ready') {
        const lab = SW.commandLabel(a.action, a);
        if (lab) { ctx.fillStyle = '#e2e8f0'; ctx.font = '600 12px "Exo 2", sans-serif'; ctx.fillText('▶ ' + lab, -cw * 0.6, -torso - cw * 0.6 - 16); }
      }
      ctx.restore();
    }

    drawPoses(r) {
      const ctx = this.ctx, list = r.poses, x0 = this.W - 210, y0 = 10, rowH = 18;
      const show = list.slice(0, 12);
      ctx.save();
      ctx.fillStyle = 'rgba(15,10,4,0.88)'; ctx.strokeStyle = 'rgba(251,191,36,0.45)'; ctx.lineWidth = 1;
      roundRect(ctx, x0, y0, 200, 26 + show.length * rowH, 8); ctx.fill(); ctx.stroke();
      ctx.font = '600 10px Orbitron, sans-serif'; ctx.fillStyle = '#fbbf24'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText('POSEN', x0 + 10, y0 + 13);
      show.forEach((p, i) => {
        const done = i < r.poseIdx, cur = i === r.poseIdx;
        ctx.font = '500 12px "JetBrains Mono", monospace';
        ctx.fillStyle = done ? '#34d399' : cur ? '#fde68a' : '#78716c';
        const txt = Object.keys(p).map(k => (k === 'schulter' ? 'Schulter ' : 'Ellbogen ') + p[k] + '°').join(' · ');
        ctx.fillText((done ? '✓ ' : cur ? '▶ ' : '  ') + txt, x0 + 10, y0 + 30 + i * rowH);
      });
      ctx.restore();
    }

    drawTiltGauge(a, w) {
      const ctx = this.ctx, cx = this.W - 80, cy = 80, R = 55, tl = a.tilt || 0;
      ctx.save();
      ctx.strokeStyle = 'rgba(251,191,36,0.3)'; ctx.lineWidth = 8;
      ctx.beginPath(); ctx.arc(cx, cy, R, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
      ctx.strokeStyle = 'rgba(248,113,113,0.7)';
      ctx.beginPath(); ctx.arc(cx, cy, R, Math.PI * 1.1, Math.PI * 1.18); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, R, Math.PI * 1.82, Math.PI * 1.9); ctx.stroke();
      const ang = -Math.PI / 2 + Math.max(-1, Math.min(1, tl / 25)) * Math.PI * 0.4;
      ctx.strokeStyle = Math.abs(tl) > 15 ? '#f87171' : '#fde68a'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(ang) * R, cy + Math.sin(ang) * R); ctx.stroke();
      ctx.font = '600 10px Orbitron, sans-serif'; ctx.fillStyle = '#fbbf24'; ctx.textAlign = 'center';
      ctx.fillText('NEIGUNG ' + tl.toFixed(1) + '°', cx, cy + 18);
      const gust = w.robot.gusts.some(([f, to]) => w.tick >= f && w.tick < to);
      if (gust) { ctx.fillStyle = '#fb923c'; ctx.fillText('💨 BÖE', cx, cy + 34); }
      ctx.restore();
    }

    drawParticles(dt) {
      const ctx = this.ctx;
      for (const p of this.particles) {
        p.x += p.vx; p.y += p.vy; p.vx *= 0.94; p.vy *= 0.94; p.life -= dt * 1.4;
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
      }
      ctx.globalAlpha = 1;
      this.particles = this.particles.filter(p => p.life > 0);
    }

    /* ---------- Welt 4: Funkzentrale ---------- */
    /* ---------- Welt 9: Blockchain ---------- */
    drawLedgerScene(w, t) {
      const ctx = this.ctx, lg = w.ledger, c = w.cipher, W = this.W, H = this.H;
      const agent = w.agents[0];
      const vars = agent && agent.ctx ? agent.ctx.vars : {};
      const pad = 18, top = 84, vw = 160;
      const cur = lg.cursor && w.tick - lg.cursor.tick <= 3 ? lg.cursor : null;
      const areaW = W - pad * 3 - vw;
      const mono = (sz, wt) => (wt || 500) + ' ' + sz + 'px "JetBrains Mono", monospace';
      const label = (txt, x, y, col) => { ctx.font = '600 11px Orbitron, sans-serif'; ctx.fillStyle = col || '#e879f9'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; ctx.fillText(txt, x, y); };
      const box = (x, y, bw, bh, hi, bad) => {
        ctx.fillStyle = hi ? 'rgba(232,121,249,0.22)' : 'rgba(232,121,249,0.06)'; ctx.strokeStyle = bad ? '#f87171' : hi ? '#f5d0fe' : 'rgba(232,121,249,0.35)'; ctx.lineWidth = hi ? 2 : 1;
        if (hi) { ctx.shadowColor = '#e879f9'; ctx.shadowBlur = 14; }
        roundRect(ctx, x, y, bw, bh, 7); ctx.fill(); ctx.stroke(); ctx.shadowBlur = 0;
      };
      const outTop = H - 122;
      const avail = outTop - top - 20;
      if (lg.tx) {
        label('KASSENBUCH', pad, top - 8);
        const rh = Math.min(30, avail / lg.tx.length);
        lg.tx.forEach((tr, i) => {
          const y = top + i * rh, hi = cur && cur.src === 'tx' && cur.i === i + 1;
          box(pad, y, areaW, rh - 4, hi);
          ctx.textBaseline = 'middle'; ctx.font = mono(Math.min(14, rh * 0.5)); const my = y + (rh - 4) / 2;
          ctx.fillStyle = '#a78bfa'; ctx.textAlign = 'left'; ctx.fillText('Nr. ' + (i + 1), pad + 10, my);
          ctx.fillStyle = '#f5f3ff'; ctx.fillText(tr.from + '  →  ' + tr.to, pad + 80, my);
          ctx.fillStyle = '#fbbf24'; ctx.textAlign = 'right'; ctx.fillText(tr.amount + ' ₵', pad + areaW - 12, my);
        });
      }
      if (lg.blocks) {
        label('BLOCKCHAIN', pad, top - 8);
        const n = lg.blocks.length, perRow = Math.min(n, Math.max(1, Math.floor((areaW + 16) / 150)));
        const bw = Math.min(170, (areaW - (perRow - 1) * 18) / perRow), bh = Math.min(118, avail / Math.ceil(n / perRow) - 14);
        const pos = i => ({ x: pad + (i % perRow) * (bw + 18), y: top + Math.floor(i / perRow) * (bh + 14) });
        lg.blocks.forEach((b, i) => {
          const p = pos(i), hi = cur && cur.src === 'block' && cur.i === i + 1;
          if (i > 0) { const q = pos(i - 1); ctx.strokeStyle = 'rgba(232,121,249,0.6)'; ctx.lineWidth = 2; ctx.beginPath();
            if (q.y === p.y) { ctx.moveTo(q.x + bw, p.y + bh / 2); ctx.lineTo(p.x, p.y + bh / 2); } else { ctx.moveTo(q.x + bw / 2, q.y + bh); ctx.lineTo(p.x + bw / 2, p.y); }
            ctx.stroke(); }
          box(p.x, p.y, bw, bh, hi);
          const fs = Math.max(9, Math.min(12, bh / 9));
          ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
          ctx.font = '700 ' + (fs + 1) + 'px Orbitron, sans-serif'; ctx.fillStyle = '#f0abfc'; ctx.fillText('BLOCK ' + (i + 1), p.x + 8, p.y + fs + 6);
          ctx.font = mono(fs, 600); ctx.fillStyle = '#f5f3ff';
          let dt = String(b.data); while (ctx.measureText(dt).width > bw - 16 && dt.length > 3) dt = dt.slice(0, -2) + '…';
          ctx.fillText(dt, p.x + 8, p.y + 2 * fs + 12);
          const rows = [['Vorg.', b.prev], ['Nonce', b.nonce], ['Hash', b.hash]].filter(r => r[1] !== '' && r[1] != null);
          rows.forEach(([k, val], j) => {
            const y = p.y + 2 * fs + 14 + (j + 1) * (fs + 7);
            ctx.font = mono(fs - 1); ctx.fillStyle = '#a78bfa'; ctx.textAlign = 'left'; ctx.fillText(k, p.x + 8, y);
            ctx.font = mono(fs, 600); ctx.fillStyle = k === 'Hash' ? '#fbbf24' : '#f5f3ff'; ctx.textAlign = 'right';
            let txt = String(val); while (ctx.measureText(txt).width > bw - 60 && txt.length > 3) txt = txt.slice(0, -2) + '…';
            ctx.fillText(txt, p.x + bw - 8, y);
          });
        });
      }
      if (lg.chains) {
        label('KETTEN DER KNOTEN', pad, top - 8);
        const rh = Math.min(40, avail / lg.chains.length), maxLen = Math.max(...lg.chains.map(ch => ch.len));
        lg.chains.forEach((ch, i) => {
          const y = top + i * rh, hi = cur && cur.src === 'chain' && cur.i === i + 1;
          ctx.font = mono(13); ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.fillStyle = hi ? '#fbbf24' : '#a78bfa';
          ctx.fillText('Nr. ' + (i + 1), pad, y + rh / 2 - 2);
          const cw = Math.min(30, (areaW - 140) / maxLen);
          for (let k = 0; k < ch.len; k++) {
            ctx.fillStyle = ch.valid ? (hi ? 'rgba(232,121,249,0.6)' : 'rgba(232,121,249,0.3)') : 'rgba(248,113,113,0.3)';
            ctx.strokeStyle = ch.valid ? '#e879f9' : '#f87171'; roundRect(ctx, pad + 60 + k * cw, y + 4, cw - 5, rh - 14, 3); ctx.fill(); ctx.stroke();
          }
          ctx.fillStyle = ch.valid ? '#6ee7b7' : '#fca5a5'; ctx.textAlign = 'left';
          ctx.fillText(ch.valid ? '✓ gültig' : '✗ ungültig', pad + 70 + maxLen * cw, y + rh / 2 - 2);
        });
      }
      if (lg.lastHash) {
        const lh = lg.lastHash;
        ctx.font = mono(15, 600); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
        ctx.fillStyle = '#a78bfa'; ctx.fillText('Hash(„' + lh.text + '“) =', pad, outTop - 34);
        ctx.fillStyle = lh.h < 100 ? '#6ee7b7' : '#fbbf24'; ctx.fillText(String(lh.h), pad + ctx.measureText('Hash(„' + lh.text + '“) = ').width, outTop - 34);
      }
      // Ausgabe
      label('AUSGABE', pad, outTop - 8, '#34d399');
      box(pad, outTop, areaW, 44, false);
      ctx.font = mono(22, 700); ctx.fillStyle = '#6ee7b7'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText(c.output || (w.status === 'ready' ? '' : '…'), pad + 14, outTop + 23);
      // Variablen
      const names = Object.keys(vars).filter(n => !n.startsWith('__'));
      const vx = W - vw - pad, vy = top;
      ctx.fillStyle = 'rgba(18,5,26,0.85)'; ctx.strokeStyle = 'rgba(232,121,249,0.4)'; ctx.lineWidth = 1;
      roundRect(ctx, vx, vy, vw, 26 + Math.max(1, names.length) * 22, 8); ctx.fill(); ctx.stroke();
      ctx.font = '600 10px Orbitron, sans-serif'; ctx.fillStyle = '#f0abfc'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
      ctx.fillText('VARIABLEN', vx + 10, vy + 16);
      names.forEach((nm, i) => {
        const yy = vy + 38 + i * 22;
        ctx.font = '600 13px "Exo 2", sans-serif'; ctx.fillStyle = '#e2e8f0'; ctx.textAlign = 'left'; ctx.fillText(nm, vx + 10, yy);
        const val = vars[nm];
        ctx.font = '500 14px "JetBrains Mono", monospace'; ctx.fillStyle = '#fbbf24'; ctx.textAlign = 'right';
        ctx.fillText(typeof val === 'string' ? '„' + val + '“' : typeof val === 'boolean' ? (val ? 'wahr' : 'falsch') : String(Math.round(val * 100) / 100), vx + vw - 10, yy);
      });
    }

    drawCipher(w, t) {
      const ctx = this.ctx, c = w.cipher, W = this.W, H = this.H;
      const agent = w.agents[0];
      const vars = agent && agent.ctx ? agent.ctx.vars : (w.level.presetVars || {});
      const pad = 18, top = 92;  // Platz für die Anzeigen oben
      // Bänder
      const n = Math.max(c.input.length, c.expected.length, 1);
      let cs = Math.min(34, Math.max(14, Math.floor((W - pad * 2) / Math.min(n, 26))));
      const perRow = Math.max(1, Math.floor((W - pad * 2) / cs));
      const rowsIn = Math.ceil(c.input.length / perRow) || 1;
      const rowsOut = Math.ceil(Math.max(c.expected.length, c.output.length) / perRow) || 1;
      const tapeH = r => r * (cs + 4);
      const mono = sz => '500 ' + sz + 'px "JetBrains Mono", monospace';
      const label = (txt, x, y, col) => { ctx.font = '600 11px Orbitron, sans-serif'; ctx.fillStyle = col; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; ctx.fillText(txt, x, y); };
      const cell = (x, y, ch, fill, stroke, col, glow) => {
        ctx.fillStyle = fill; ctx.strokeStyle = stroke; ctx.lineWidth = 1;
        if (glow) { ctx.shadowColor = glow; ctx.shadowBlur = 14; }
        roundRect(ctx, x, y, cs - 3, cs - 3, 4); ctx.fill(); ctx.stroke();
        ctx.shadowBlur = 0;
        ctx.fillStyle = col; ctx.font = mono(Math.round(cs * 0.55)); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(ch === ' ' ? '␣' : ch, x + (cs - 3) / 2, y + (cs - 3) / 2 + 1);
      };
      // Eingang
      label('EMPFANG', pad, top - 8, '#c084fc');
      for (let i = 0; i < c.input.length; i++) {
        const x = pad + (i % perRow) * cs, y = top + Math.floor(i / perRow) * (cs + 4);
        const cur = i === c.cursor && w.status !== 'ready', done = i < c.cursor;
        cell(x, y, c.input[i], cur ? 'rgba(192,132,252,0.35)' : 'rgba(192,132,252,0.08)', cur ? '#e9d5ff' : 'rgba(192,132,252,0.3)', done ? '#7c6a99' : '#f3e8ff', cur ? '#c084fc' : null);
      }
      // Ausgabe unten
      const outTop = H - 58 - tapeH(rowsOut) + 4;  // Platz für die Statuszeile unten
      label('AUSGABE', pad, outTop - 8, '#34d399');
      const total = Math.max(c.expected.length, c.output.length);
      for (let i = 0; i < total; i++) {
        const x = pad + (i % perRow) * cs, y = outTop + Math.floor(i / perRow) * (cs + 4);
        if (i < c.output.length) {
          const ok = c.written[i] !== false;
          const col = !c.live ? '#e2e8f0' : ok ? '#6ee7b7' : '#fca5a5';
          cell(x, y, c.output[i], ok ? 'rgba(52,211,153,0.12)' : 'rgba(248,113,113,0.25)', ok ? 'rgba(52,211,153,0.45)' : '#f87171', col, i === c.output.length - 1 ? (ok ? '#34d399' : '#f87171') : null);
        } else if (i < c.expected.length) {
          ctx.strokeStyle = 'rgba(148,163,184,0.18)'; ctx.setLineDash([3, 3]);
          roundRect(ctx, x, y, cs - 3, cs - 3, 4); ctx.stroke(); ctx.setLineDash([]);
        }
      }
      // Mitte: Chiffrierscheibe + aktueller Buchstabe + Variablen
      const midTop = top + tapeH(rowsIn) + 10, midBot = outTop - 22;
      const midH = Math.max(60, midBot - midTop);
      const R = Math.max(30, Math.min(midH / 2 - 4, 92));
      const cx = pad + R + 10, cy = midTop + midH / 2;
      const k = c.lastShift == null ? 0 : c.lastShift;
      const A = SW.ALPHA;
      ctx.save();
      ctx.strokeStyle = 'rgba(192,132,252,0.5)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, R * 0.72, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = 'rgba(192,132,252,0.08)'; ctx.beginPath(); ctx.arc(cx, cy, R * 0.72, 0, Math.PI * 2); ctx.fill();
      const fs = Math.max(8, Math.round(R * 0.13));
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const curL = c.cursor >= 0 ? c.input[c.cursor] : null;
      for (let i = 0; i < 26; i++) {
        const ang = -Math.PI / 2 + i / 26 * Math.PI * 2;
        const hi = curL === A[i];
        ctx.font = (hi ? '700 ' : '500 ') + fs + 'px "JetBrains Mono", monospace';
        ctx.fillStyle = hi ? '#fbbf24' : '#e9d5ff';
        ctx.fillText(A[i], cx + Math.cos(ang) * R * 0.86, cy + Math.sin(ang) * R * 0.86);
        // innerer Ring: Ergebnis der Verschiebung
        const j = (((i + Math.round(k)) % 26) + 26) % 26;
        ctx.fillStyle = hi ? '#34d399' : 'rgba(167,139,250,0.75)';
        ctx.fillText(A[j], cx + Math.cos(ang) * R * 0.58, cy + Math.sin(ang) * R * 0.58);
      }
      ctx.font = '700 ' + Math.round(R * 0.2) + 'px Orbitron, sans-serif'; ctx.fillStyle = '#c084fc';
      ctx.fillText((k > 0 ? '+' : '') + Math.round(k), cx, cy);
      ctx.restore();
      // aktueller Buchstabe groß
      const bx = cx + R + 30;
      if (curL != null && w.status !== 'ready') {
        ctx.font = '600 11px Orbitron, sans-serif'; ctx.fillStyle = '#94a3b8'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
        ctx.fillText('BUCHSTABE', bx, cy - 26);
        ctx.font = '700 40px "JetBrains Mono", monospace'; ctx.fillStyle = '#fbbf24';
        ctx.fillText(curL === ' ' ? '␣' : curL, bx, cy + 14);
        const last = c.output.length ? c.output[c.output.length - 1] : '';
        if (last) {
          ctx.fillStyle = '#64748b'; ctx.font = '700 26px "JetBrains Mono", monospace'; ctx.fillText('→', bx + 38, cy + 12);
          ctx.fillStyle = '#34d399'; ctx.font = '700 40px "JetBrains Mono", monospace'; ctx.fillText(last === ' ' ? '␣' : last, bx + 76, cy + 14);
        }
      }
      // Variablen
      const names = Object.keys(vars).filter(n => !n.startsWith('__'));
      if (names.length) {
        const vw = 170, vx = W - vw - pad, vy = midTop + 4, vh = 22 + names.length * 22;
        ctx.fillStyle = 'rgba(13,7,24,0.85)'; ctx.strokeStyle = 'rgba(192,132,252,0.4)';
        roundRect(ctx, vx, vy, vw, vh, 8); ctx.fill(); ctx.stroke();
        ctx.font = '600 10px Orbitron, sans-serif'; ctx.fillStyle = '#a78bfa'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
        ctx.fillText('VARIABLEN', vx + 10, vy + 15);
        names.forEach((nm, i) => {
          const yy = vy + 35 + i * 22;
          ctx.font = '600 13px "Exo 2", sans-serif'; ctx.fillStyle = '#e2e8f0'; ctx.textAlign = 'left';
          ctx.fillText(nm, vx + 10, yy);
          ctx.font = '500 14px "JetBrains Mono", monospace'; ctx.fillStyle = '#fbbf24'; ctx.textAlign = 'right';
          const val = vars[nm];
          ctx.fillText(typeof val === 'string' ? '„' + val + '“' : String(val), vx + vw - 10, yy);
        });
      }
    }

    drawBackdrop() {
      const ctx = this.ctx;
      const g = ctx.createRadialGradient(this.W * 0.5, this.H * 0.45, 10, this.W * 0.5, this.H * 0.5, Math.max(this.W, this.H) * 0.75);
      g.addColorStop(0, this.pal.backdrop);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, this.W, this.H);
    }

    // Bildschirmposition → Feld (für den Bau-Modus)
    cellAt(cx, cy) {
      if (!this.world) return null;
      const r = this.cv.getBoundingClientRect();
      const x = Math.floor((cx - r.left - this.ox) / this.cell), y = Math.floor((cy - r.top - this.oy) / this.cell);
      if (x < 0 || y < 0 || x >= this.world.w || y >= this.world.h) return null;
      return { x, y };
    }

    drawBuild(b) {
      const ctx = this.ctx, s = this.cell, [x0, y0, x1, y1] = b.area;
      ctx.save();
      ctx.strokeStyle = 'rgba(251,191,36,0.6)'; ctx.lineWidth = 2; ctx.setLineDash([6, 5]);
      ctx.lineDashOffset = -this.time * 10;
      ctx.strokeRect(this.ox + x0 * s + 2, this.oy + y0 * s + 2, (x1 - x0 + 1) * s - 4, (y1 - y0 + 1) * s - 4);
      ctx.setLineDash([]);
      const h = this.hover;
      if (h && h.x >= x0 && h.x <= x1 && h.y >= y0 && h.y <= y1) {
        const px = this.ox + h.x * s, py = this.oy + h.y * s;
        ctx.fillStyle = b.tool.kind === 'erase' ? 'rgba(248,113,113,0.25)' : 'rgba(251,191,36,0.18)';
        ctx.fillRect(px, py, s, s);
        if (b.tool.kind !== 'erase') {
          ctx.translate(px + s / 2, py + s / 2); ctx.rotate(b.tool.dir * Math.PI / 2);
          ctx.fillStyle = 'rgba(251,191,36,0.9)';
          ctx.beginPath(); ctx.moveTo(0, -s * 0.3); ctx.lineTo(s * 0.14, -s * 0.1); ctx.lineTo(-s * 0.14, -s * 0.1); ctx.closePath(); ctx.fill();
        }
      }
      ctx.restore();
    }

    manyMobile() { return this.world.agents.filter(a => a.kind === 'drone' || a.kind === 'rover').length > 1; }

    cellRect(x, y) { return [this.ox + x * this.cell, this.oy + y * this.cell, this.cell]; }

    drawTile(x, y, t, time) {
      const ctx = this.ctx;
      const [px, py, s] = this.cellRect(x, y);
      if (t.type === 'wall') {
        // nur Wände neben begehbaren Feldern zeichnen → Hallenkontur
        if (!this.nearOpen(x, y)) return;
        ctx.fillStyle = this.pal.wall;
        ctx.fillRect(px, py, s, s);
        if (this.pal.city) {
          // Dach mit beleuchteten Fenstern
          for (let i = 0; i < 4; i++) {
            if (hash(x, y, i) < 0.45) continue;
            ctx.fillStyle = hash(x, y, i + 7) > 0.5 ? 'rgba(253,224,71,0.35)' : 'rgba(125,211,252,0.25)';
            ctx.fillRect(px + s * (0.15 + (i % 2) * 0.45), py + s * (0.18 + Math.floor(i / 2) * 0.42), s * 0.25, s * 0.18);
          }
          this.wallEdges(x, y, px, py, s);
          return;
        }
        ctx.strokeStyle = this.pal.wallHatch;
        ctx.lineWidth = 1;
        for (let i = -s; i < s; i += 10) { ctx.beginPath(); ctx.moveTo(px + i, py + s); ctx.lineTo(px + i + s, py); ctx.stroke(); }
        this.wallEdges(x, y, px, py, s);
        return;
      }
      // Boden
      ctx.fillStyle = this.pal.floor;
      ctx.fillRect(px, py, s, s);
      ctx.strokeStyle = this.pal.floorLine;
      ctx.lineWidth = 1;
      ctx.strokeRect(px + 0.5, py + 0.5, s - 1, s - 1);
      if (this.pal.speckle) {
        // Marsboden: Staub und kleine Krater
        for (let i = 0; i < 5; i++) {
          ctx.fillStyle = 'rgba(251,146,60,' + (0.05 + hash(x, y, i) * 0.08) + ')';
          ctx.fillRect(px + hash(x, y, i + 9) * s, py + hash(x, y, i + 19) * s, 2, 2);
        }
        if (hash(x, y, 77) > 0.8) {
          ctx.strokeStyle = 'rgba(251,146,60,0.12)';
          ctx.beginPath(); ctx.arc(px + s * (0.25 + hash(x, y, 5) * 0.5), py + s * (0.25 + hash(x, y, 6) * 0.5), s * 0.08, 0, Math.PI * 2); ctx.stroke();
        }
      } else if (this.pal.city) {
        // Grünstreifen/Gehweg mit Gras-Tupfen
        for (let i = 0; i < 6; i++) {
          ctx.fillStyle = 'rgba(52,211,153,' + (0.06 + hash(x, y, i) * 0.08) + ')';
          ctx.fillRect(px + hash(x, y, i + 3) * s, py + hash(x, y, i + 13) * s, 2, 3);
        }
      } else {
        ctx.fillStyle = this.pal.floorDot;
        ctx.fillRect(px + s / 2 - 1, py + s / 2 - 1, 2, 2);
      }

      if (ROADS[t.type] || t.road) this.drawRoad(x, y, px, py, s, t);
      if (t.type === 'belt') this.drawBelt(px, py, s, t.dir, time);
      else if ((t.type === 'source' || t.type === 'sink') && t.road && t.kind === 'gast') this.drawTaxiZone(x, y, px, py, s, t);
      else if (t.type === 'source') this.drawSource(px, py, s, t);
      else if (t.type === 'sink') this.drawSink(px, py, s, t);
      else if (t.type === 'machine') this.drawMachine(px, py, s, t);
      else if (t.type === 'rock') this.drawRock(px, py, s, x, y);
      else if (t.type === 'ice') this.drawIce(px, py, s, t, x, y);
      else if (t.type === 'goal') this.drawGoal(px, py, s);
      else if (t.type === 'station') this.drawStation(px, py, s);
      else if (t.type === 'panel') this.drawPanel(px, py, s);
      else if (t.type === 'forest') this.drawTree(px, py, s, x, y);
      else if (t.type === 'lake') this.drawLake(px, py, s, x, y);
      else if (t.type === 'customer') this.drawCustomer(px, py, s, t);
      if (t.base && t.type === 'floor') { this.drawDome(px, py, s, t.charger); this.tileLabel(px, py, s, (t.name || 'BASIS').toUpperCase(), '#f472b6'); }
    }

    nearOpen(x, y) {
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (this.world.tile(x + dx, y + dy).type !== 'wall') return true;
      }
      return false;
    }

    wallEdges(x, y, px, py, s) {
      const ctx = this.ctx, w = this.world;
      ctx.strokeStyle = this.pal.wallEdge;
      ctx.lineWidth = 2;
      ctx.shadowColor = this.pal.glow; ctx.shadowBlur = 6;
      const open = (dx, dy) => w.tile(x + dx, y + dy).type !== 'wall';
      ctx.beginPath();
      if (open(0, -1)) { ctx.moveTo(px, py + 1); ctx.lineTo(px + s, py + 1); }
      if (open(0, 1)) { ctx.moveTo(px, py + s - 1); ctx.lineTo(px + s, py + s - 1); }
      if (open(-1, 0)) { ctx.moveTo(px + 1, py); ctx.lineTo(px + 1, py + s); }
      if (open(1, 0)) { ctx.moveTo(px + s - 1, py); ctx.lineTo(px + s - 1, py + s); }
      ctx.stroke();
      ctx.shadowBlur = 0;
    }

    drawBelt(px, py, s, dir, time) {
      const ctx = this.ctx;
      ctx.save();
      ctx.translate(px + s / 2, py + s / 2);
      ctx.rotate(dir * Math.PI / 2);
      const bw = s * 0.62;
      ctx.fillStyle = C.belt;
      ctx.fillRect(-bw / 2, -s / 2, bw, s);
      ctx.strokeStyle = 'rgba(34,211,238,0.25)';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(-bw / 2, -s / 2); ctx.lineTo(-bw / 2, s / 2); ctx.moveTo(bw / 2, -s / 2); ctx.lineTo(bw / 2, s / 2); ctx.stroke();
      // laufende Pfeile (Richtung = nach "oben" im gedrehten System)
      ctx.beginPath(); ctx.rect(-bw / 2, -s / 2, bw, s); ctx.clip();
      const step = s / 3;
      const off = ((this.world.status === 'running' ? time : 0) / SW.BELT_TICKS * s) % step;
      ctx.strokeStyle = C.beltMark;
      ctx.lineWidth = 2;
      for (let yy = s / 2 + step - off; yy > -s / 2 - step; yy -= step) {
        ctx.beginPath();
        ctx.moveTo(-bw * 0.28, yy + bw * 0.16);
        ctx.lineTo(0, yy - bw * 0.06);
        ctx.lineTo(bw * 0.28, yy + bw * 0.16);
        ctx.stroke();
      }
      ctx.restore();
    }

    drawSource(px, py, s, t) {
      const ctx = this.ctx, cx = px + s / 2, cy = py + s / 2, r = s * 0.40;
      ctx.save();
      ctx.shadowColor = C.cyan; ctx.shadowBlur = 12;
      ctx.strokeStyle = C.cyan; ctx.lineWidth = 2;
      hex(ctx, cx, cy, r); ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.globalAlpha = 0.35 + 0.15 * Math.sin(this.time * 3);
      ctx.fillStyle = 'rgba(34,211,238,0.25)';
      hex(ctx, cx, cy, r * 0.75); ctx.fill();
      ctx.globalAlpha = 1;
      this.tileLabel(px, py, s, (t.name || 'Quelle').toUpperCase(), C.cyan);
      if (t.total !== Infinity) this.cornerBadge(px, py, s, (t.total - t.emitted) + '', C.cyan);
      if (t.out != null) this.outArrow(px, py, s, t.out, C.cyan);
      ctx.restore();
    }

    /* Robotaxi: Haltestellen deutlich markieren */
    taxiState(w) {
      const car = w.agents.find(a => a.kind === 'car');
      return { car, loaded: !!(car && car.carry && car.carry.kind === 'gast') };
    }
    drawTaxiZone(x, y, px, py, s, t) {
      const ctx = this.ctx, pick = t.type === 'source';
      const col = pick ? '#f472b6' : '#34d399';
      const st = this.taxiState(this.world), active = pick ? !st.loaded : st.loaded;
      const pulse = active ? 0.5 + 0.5 * Math.sin(this.time * 5) : 0;
      ctx.save();
      ctx.fillStyle = pick ? 'rgba(244,114,182,' + (0.22 + 0.25 * pulse) + ')' : 'rgba(52,211,153,' + (0.22 + 0.25 * pulse) + ')';
      ctx.fillRect(px + 2, py + 2, s - 4, s - 4);
      ctx.strokeStyle = col; ctx.lineWidth = active ? 3 : 2;
      ctx.setLineDash([6, 4]); ctx.lineDashOffset = -this.time * 12;
      ctx.strokeRect(px + 3, py + 3, s - 6, s - 6);
      ctx.setLineDash([]);
      // Buchstabe auf der Fahrbahn
      ctx.font = '800 ' + Math.round(s * 0.42) + 'px Orbitron, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(255,255,255,' + (0.35 + 0.4 * pulse) + ')';
      ctx.fillText((t.name || '').slice(-1), px + s / 2, py + s / 2 + 1);
      ctx.restore();
    }
    drawTaxiSign(w, x, y, t) {
      const ctx = this.ctx, s = this.cell, pick = t.type === 'source';
      const col = pick ? '#f472b6' : '#34d399';
      // Schild auf einem Nachbarfeld neben der Straße (bevorzugt außen)
      const sides = [[0, -1], [0, 1], [-1, 0], [1, 0]];
      let side = sides.find(([dx, dy]) => { const n = w.tile(x + dx, y + dy); return n.type !== 'wall' && !this.isRoadTile(x + dx, y + dy); }) || sides.find(([dx, dy]) => !this.isRoadTile(x + dx, y + dy)) || [0, -1];
      const cx = this.ox + (x + 0.5 + side[0] * 0.78) * s, cy = this.oy + (y + 0.5 + side[1] * 0.78) * s;
      const st = this.taxiState(w), active = pick ? !st.loaded : st.loaded;
      const R = s * 0.3;
      ctx.save();
      ctx.strokeStyle = 'rgba(226,232,240,0.6)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(this.ox + (x + 0.5 + side[0] * 0.45) * s, this.oy + (y + 0.5 + side[1] * 0.45) * s); ctx.stroke();
      ctx.fillStyle = '#0b1322'; ctx.strokeStyle = col; ctx.lineWidth = 3;
      if (active) { ctx.shadowColor = col; ctx.shadowBlur = 12 + 10 * Math.sin(this.time * 5); }
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.fillStyle = col; ctx.font = '800 ' + Math.round(R * 1.1) + 'px Orbitron, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText((t.name || '').slice(-1), cx, cy + 1);
      // Beschriftung
      const lbl = pick ? '⬆ EINSTEIGEN' : '⬇ AUSSTEIGEN';
      ctx.font = '700 ' + Math.max(9, Math.round(s * 0.15)) + 'px "Exo 2", sans-serif';
      const ly = cy + (side[1] < 0 ? -R - s * 0.12 : R + s * 0.16);
      const tw = ctx.measureText(lbl).width + 10;
      ctx.fillStyle = 'rgba(11,19,34,0.85)'; roundRect(ctx, cx - tw / 2, ly - s * 0.1, tw, s * 0.2, 5); ctx.fill();
      ctx.fillStyle = col; ctx.fillText(lbl, cx, ly + 1);
      // wartende Fahrgäste an A
      if (pick && w.items.has(x + ',' + y)) {
        const fx = cx + side[1] * 0 + (side[0] === 0 ? R + s * 0.18 : 0), fy = cy + (side[0] !== 0 ? R + s * 0.2 : 0);
        this.drawPerson(fx, fy, s * 0.22, col);
      }
      ctx.restore();
    }
    drawPerson(cx, cy, h, col) {
      const ctx = this.ctx;
      ctx.fillStyle = col; ctx.strokeStyle = col; ctx.lineWidth = Math.max(2, h * 0.14); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(cx, cy - h * 0.55, h * 0.2, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(cx, cy - h * 0.32); ctx.lineTo(cx, cy + h * 0.15);
      ctx.moveTo(cx, cy + h * 0.15); ctx.lineTo(cx - h * 0.18, cy + h * 0.5); ctx.moveTo(cx, cy + h * 0.15); ctx.lineTo(cx + h * 0.18, cy + h * 0.5);
      ctx.moveTo(cx - h * 0.25, cy - h * 0.12); ctx.lineTo(cx + h * 0.25, cy - h * 0.12); ctx.stroke();
      const b = 0.5 + 0.5 * Math.sin(this.time * 4);
      ctx.globalAlpha = 0.6 + 0.4 * b; ctx.font = '700 ' + Math.round(h * 0.6) + 'px sans-serif'; ctx.fillText('!', cx + h * 0.4, cy - h * 0.7); ctx.globalAlpha = 1;
    }

    drawSink(px, py, s, t) {
      const ctx = this.ctx, cx = px + s / 2, cy = py + s / 2;
      ctx.save();
      ctx.shadowColor = C.green; ctx.shadowBlur = 12;
      ctx.strokeStyle = C.green; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(cx, cy, s * 0.38, 0, Math.PI * 2); ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.setLineDash([4, 4]);
      ctx.lineDashOffset = -this.time * 10;
      ctx.beginPath(); ctx.arc(cx, cy, s * 0.27, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      if (t.base) this.drawDome(px, py, s, t.charger);
      this.tileLabel(px, py, s, (t.name || 'Abgabe').toUpperCase(), C.green);
      if (t.kind && !t.base) this.drawItem(px + s * 0.82, py + s * 0.2, { kind: t.kind, steps: [] }, s * 0.14, 0.9);
      // gewünschtes Teil als kleines Symbol
      if (t.accepts) this.drawItem(px + s * 0.82, py + s * 0.2, { steps: t.accepts }, s * 0.13, 0.9);
      ctx.restore();
    }

    drawMachine(px, py, s, t) {
      const ctx = this.ctx, cx = px + s / 2, cy = py + s / 2;
      const col = OP_COLOR[t.op] || C.pink;
      const m = s * 0.1;
      ctx.save();
      ctx.fillStyle = '#16213a';
      roundRect(ctx, px + m, py + m, s - 2 * m, s - 2 * m, s * 0.12); ctx.fill();
      ctx.strokeStyle = col; ctx.lineWidth = 2;
      ctx.shadowColor = col; ctx.shadowBlur = t.state === 'busy' ? 16 : 6;
      roundRect(ctx, px + m, py + m, s - 2 * m, s - 2 * m, s * 0.12); ctx.stroke();
      ctx.shadowBlur = 0;
      // Fortschrittsring
      if (t.state === 'busy') {
        const p = 1 - t.timer / t.time;
        ctx.strokeStyle = col; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(cx, cy, s * 0.3, -Math.PI / 2, -Math.PI / 2 + p * Math.PI * 2); ctx.stroke();
      } else if (t.state === 'done') {
        ctx.fillStyle = C.green;
        ctx.beginPath(); ctx.arc(px + s * 0.8, py + s * 0.2, s * 0.06, 0, Math.PI * 2); ctx.fill();
      }
      if (t.item) this.drawItem(cx, cy, t.item, s * 0.26);
      else opIcon(ctx, t.op, cx, cy, s * 0.22, col);
      this.tileLabel(px, py, s, t.op ? t.op.toUpperCase() : 'MASCHINE', col);
      if (t.out != null) this.outArrow(px, py, s, t.out, col);
      ctx.restore();
    }

    outArrow(px, py, s, dir, col) {
      const ctx = this.ctx, d = SW.DIRS[dir];
      const cx = px + s / 2 + d.x * s * 0.46, cy = py + s / 2 + d.y * s * 0.46;
      ctx.save();
      ctx.translate(cx, cy); ctx.rotate(dir * Math.PI / 2);
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.moveTo(0, -s * 0.07); ctx.lineTo(s * 0.07, s * 0.03); ctx.lineTo(-s * 0.07, s * 0.03); ctx.closePath(); ctx.fill();
      ctx.restore();
    }

    tileLabel(px, py, s, text, col) {
      if (s < 44) return;
      const ctx = this.ctx;
      let fs = Math.max(8, Math.round(s * 0.11));
      ctx.font = '600 ' + fs + 'px Orbitron, sans-serif';
      const tw = ctx.measureText(text).width;
      if (tw > s * 0.96) { fs = Math.max(6, Math.floor(fs * s * 0.96 / tw)); ctx.font = '600 ' + fs + 'px Orbitron, sans-serif'; }
      ctx.textAlign = 'center';
      ctx.fillStyle = col;
      ctx.globalAlpha = 0.85;
      ctx.fillText(text, px + s / 2, py + s - s * 0.04);
      ctx.globalAlpha = 1;
    }

    cornerBadge(px, py, s, text, col) {
      const ctx = this.ctx;
      ctx.font = '600 ' + Math.max(9, Math.round(s * 0.14)) + 'px "JetBrains Mono", monospace';
      ctx.textAlign = 'right';
      ctx.fillStyle = col;
      ctx.fillText(text, px + s - s * 0.08, py + s * 0.2);
    }

    // Teil: Grundform Würfel; geschnitten = abgeschrägte Ecken, gepresst = Prägung, lackiert = Farbe
    drawItem(cx, cy, item, r, alpha) {
      if (item.kind === 'eis' || item.kind === 'gestein') return this.drawSample(cx, cy, item.kind, r, alpha);
      const ctx = this.ctx, st = item.steps || [];
      const cut = st.includes('schneiden'), pressed = st.includes('pressen'), painted = st.includes('lackieren');
      ctx.save();
      ctx.globalAlpha = alpha == null ? 1 : alpha;
      ctx.translate(cx, cy);
      const base = painted ? '#f59e0b' : '#94a3b8';
      const top = painted ? '#fcd34d' : '#cbd5e1';
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      shape(ctx, r * 0.12, r * 0.18, r, cut); ctx.fill();
      ctx.fillStyle = base;
      shape(ctx, 0, 0, r, cut); ctx.fill();
      ctx.fillStyle = top;
      shape(ctx, -r * 0.12, -r * 0.12, r * 0.72, cut); ctx.fill();
      if (cut) { ctx.strokeStyle = OP_COLOR.schneiden; ctx.lineWidth = Math.max(1, r * 0.12); shape(ctx, 0, 0, r, true); ctx.stroke(); }
      if (pressed) {
        ctx.strokeStyle = OP_COLOR.pressen; ctx.lineWidth = Math.max(1, r * 0.14);
        ctx.beginPath(); ctx.arc(-r * 0.12, -r * 0.12, r * 0.34, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.restore();
    }

    animState(a, t) {
      if (!a.anim || !a.anim.from) return { x: a.x, y: a.y, dir: a.dir, p: 1, anim: a.anim };
      const p = Math.max(0, Math.min(1, (t - a.anim.start) / a.anim.dur));
      const e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
      const f = a.anim.from;
      let d0 = f.dir, d1 = a.dir;
      if (d1 - d0 > 2) d0 += 4; else if (d0 - d1 > 2) d1 += 4;
      return { x: f.x + (a.x - f.x) * e, y: f.y + (a.y - f.y) * e, dir: d0 + (d1 - d0) * e, p, anim: a.anim };
    }

    drawDrone(a, t) {
      const ctx = this.ctx, s = this.cell;
      let st = this.animState(a, t);
      let flyCarry = null;
      if (a.anim && a.anim.route && this.world.routes) {
        // Lieferflug entlang der Route: hin (mit Paket) und zurück
        const path = this.world.routes[a.anim.route].path;
        const p = Math.max(0, Math.min(1, (t - a.anim.start) / a.anim.dur));
        const f = (p < 0.5 ? p * 2 : (1 - p) * 2) * (path.length - 1);
        const i = Math.min(path.length - 2, Math.floor(f)), k = f - i;
        const [x0, y0] = path[i], [x1, y1] = path[i + 1];
        const dx = (x1 - x0) * (p < 0.5 ? 1 : -1), dy = (y1 - y0) * (p < 0.5 ? 1 : -1);
        st = { x: x0 + (x1 - x0) * k, y: y0 + (y1 - y0) * k, dir: dx > 0 ? 1 : dx < 0 ? 3 : dy > 0 ? 2 : 0, p };
        if (p < 0.5 && p > 0) flyCarry = { kind: 'roh', steps: [] };
      } else if (this.world.swarm && (!a.anim || st.p >= 1)) {
        // mehrere Drohnen auf einem Feld leicht versetzt zeigen
        const same = this.world.agents.filter(o => o.kind === 'drone' && o.x === a.x && o.y === a.y && !(o.anim && o.anim.route && t < o.anim.start + o.anim.dur));
        if (same.length > 1) {
          const i = same.indexOf(a), ang = i / same.length * Math.PI * 2;
          st = Object.assign({}, st, { x: st.x + Math.cos(ang) * 0.22, y: st.y + Math.sin(ang) * 0.22 });
        }
      }
      const cx = this.ox + (st.x + 0.5) * s, cy = this.oy + (st.y + 0.5) * s;
      const r = s * 0.36;
      ctx.save();
      // Schatten
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.beginPath(); ctx.ellipse(cx + s * 0.07, cy + s * 0.1, r * 0.9, r * 0.75, 0, 0, Math.PI * 2); ctx.fill();
      // getragenes Teil (unter der Drohne)
      let lift = 0;
      if (st.anim && st.anim.grab) lift = 1 - st.p; else if (st.anim && st.anim.drop) lift = st.p;
      ctx.translate(cx, cy - s * 0.04);
      ctx.rotate(st.dir * Math.PI / 2);
      // Arme + Rotoren
      ctx.strokeStyle = '#64748b'; ctx.lineWidth = Math.max(2, s * 0.05);
      const k = r * 0.72;
      ctx.beginPath(); ctx.moveTo(-k, -k); ctx.lineTo(k, k); ctx.moveTo(k, -k); ctx.lineTo(-k, k); ctx.stroke();
      for (const [ux, uy] of [[-k, -k], [k, -k], [k, k], [-k, k]]) {
        ctx.fillStyle = 'rgba(34,211,238,0.12)';
        ctx.beginPath(); ctx.arc(ux, uy, r * 0.42, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(34,211,238,0.7)'; ctx.lineWidth = 1.5;
        const rot = this.time * 30 + ux;
        ctx.beginPath();
        ctx.moveTo(ux + Math.cos(rot) * r * 0.38, uy + Math.sin(rot) * r * 0.38);
        ctx.lineTo(ux - Math.cos(rot) * r * 0.38, uy - Math.sin(rot) * r * 0.38);
        ctx.stroke();
      }
      // Körper
      ctx.fillStyle = '#1e293b';
      ctx.strokeStyle = C.cyan; ctx.lineWidth = 2;
      ctx.shadowColor = C.cyan; ctx.shadowBlur = 10;
      roundRect(ctx, -r * 0.42, -r * 0.5, r * 0.84, r * 1.0, r * 0.25); ctx.fill(); ctx.stroke();
      ctx.shadowBlur = 0;
      // Blickrichtung (Nase nach "oben" = Norden im gedrehten System)
      ctx.fillStyle = C.amber;
      ctx.beginPath(); ctx.moveTo(0, -r * 0.78); ctx.lineTo(r * 0.2, -r * 0.48); ctx.lineTo(-r * 0.2, -r * 0.48); ctx.closePath(); ctx.fill();
      ctx.rotate(-st.dir * Math.PI / 2);
      // getragenes Teil im Greifer (beim Aufnehmen/Ablegen kleiner = weiter unten)
      if (a.carry || flyCarry) this.drawItem(0, 0, a.carry || flyCarry, s * (0.26 - lift * 0.08));
      if (a.water > 0) { ctx.fillStyle = '#38bdf8'; for (let i = 0; i < a.water; i++) { ctx.beginPath(); ctx.arc(-s * 0.1 + i * s * 0.2, s * 0.28, s * 0.05, 0, Math.PI * 2); ctx.fill(); } }
      ctx.restore();
      if (a.useEnergy && a.kind === 'drone') {
        let e = a.energy;
        if (a.anim && a.anim.charge != null) e = Math.min(100, a.anim.charge + Math.max(0, t - a.anim.start - 4) * 4);
        const bw = s * 0.5, bx = cx - bw / 2, by = cy - s * 0.46;
        ctx.fillStyle = 'rgba(8,13,26,0.85)'; ctx.fillRect(bx - 1, by - 1, bw + 2, 5);
        ctx.fillStyle = e < 30 ? C.red : e < 60 ? C.amber : C.green;
        ctx.fillRect(bx, by, bw * Math.max(0, e) / 100, 3);
      }
      if (this.manyMobile()) {
        ctx.fillStyle = C.cyan;
        ctx.font = '700 ' + Math.max(8, Math.round(s * 0.11)) + 'px Orbitron, sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(a.id, cx, cy + s * 0.42);
      }
    }

    drawArm(a, t) {
      const ctx = this.ctx, s = this.cell;
      const st = this.animState(a, t);
      const cx = this.ox + (a.x + 0.5) * s, cy = this.oy + (a.y + 0.5) * s;
      ctx.save();
      // Sockel
      ctx.fillStyle = '#16213a';
      ctx.strokeStyle = C.amber; ctx.lineWidth = 2;
      ctx.shadowColor = C.amber; ctx.shadowBlur = 8;
      ctx.beginPath(); ctx.arc(cx, cy, s * 0.3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.translate(cx, cy);
      ctx.rotate(st.dir * Math.PI / 2);
      // Ausleger: bei Greifen/Ablegen kurz ausfahren
      let reach = 0.78;
      if (st.anim && (st.anim.grab || st.anim.drop)) reach = 0.78 + 0.12 * Math.sin(st.p * Math.PI);
      ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = s * 0.12; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -s * reach); ctx.stroke();
      ctx.strokeStyle = C.amber; ctx.lineWidth = s * 0.04;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -s * reach); ctx.stroke();
      // Greifer
      const gy = -s * reach, open = a.carry ? 0.1 : 0.18;
      ctx.strokeStyle = C.amber; ctx.lineWidth = 3; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-s * open, gy - s * 0.02); ctx.lineTo(-s * open, gy - s * 0.16);
      ctx.moveTo(s * open, gy - s * 0.02); ctx.lineTo(s * open, gy - s * 0.16);
      ctx.moveTo(-s * open, gy); ctx.lineTo(s * open, gy);
      ctx.stroke();
      if (a.carry) { ctx.rotate(-st.dir * Math.PI / 2); const d = st.dir * Math.PI / 2; this.drawItem(Math.sin(d) * s * (reach + 0.08), -Math.cos(d) * s * (reach + 0.08), a.carry, s * 0.2); }
      ctx.restore();
      // Gelenk
      ctx.fillStyle = C.amber;
      ctx.beginPath(); ctx.arc(cx, cy, s * 0.08, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#0b1220';
      ctx.font = '700 ' + Math.max(7, Math.round(s * 0.1)) + 'px Orbitron, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(a.id, cx, cy + s * 0.2);
    }

    drawMachineChip(a) {
      const ctx = this.ctx, s = this.cell;
      const px = this.ox + a.x * s, py = this.oy + a.y * s;
      ctx.fillStyle = C.pink;
      ctx.font = '700 ' + Math.max(7, Math.round(s * 0.11)) + 'px Orbitron, sans-serif';
      ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
      ctx.fillText('⌁ ' + a.id, px + s * 0.14, py + s * 0.24);
    }

    /* ---------- Welt 2: Mars ---------- */
    drawRock(px, py, s, x, y) {
      const ctx = this.ctx, cx = px + s / 2, cy = py + s / 2, n = 7;
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath(); ctx.ellipse(cx + s * 0.05, cy + s * 0.08, s * 0.36, s * 0.28, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        const a = i / n * Math.PI * 2, r = s * (0.28 + hash(x, y, i) * 0.12);
        ctx[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.85);
      }
      ctx.closePath();
      const g = ctx.createLinearGradient(px, py, px + s, py + s);
      g.addColorStop(0, '#7c3a1d'); g.addColorStop(1, '#3b1a0d');
      ctx.fillStyle = g; ctx.fill();
      ctx.strokeStyle = 'rgba(251,146,60,0.55)'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.fillStyle = 'rgba(253,186,116,0.25)';
      ctx.beginPath(); ctx.ellipse(cx - s * 0.08, cy - s * 0.1, s * 0.1, s * 0.05, -0.5, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    drawIce(px, py, s, t, x, y) {
      const ctx = this.ctx, cx = px + s / 2, cy = py + s / 2;
      ctx.save();
      if (t.amount <= 0) {
        ctx.strokeStyle = 'rgba(148,163,184,0.35)'; ctx.setLineDash([3, 3]);
        ctx.beginPath(); ctx.arc(cx, cy, s * 0.3, 0, Math.PI * 2); ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
        return;
      }
      ctx.fillStyle = 'rgba(125,211,252,0.12)';
      ctx.beginPath(); ctx.arc(cx, cy, s * 0.4, 0, Math.PI * 2); ctx.fill();
      ctx.shadowColor = '#7dd3fc'; ctx.shadowBlur = 10;
      for (let i = 0; i < 4; i++) {
        const ox = (hash(x, y, i) - 0.5) * s * 0.45, oy = (hash(x, y, i + 4) - 0.5) * s * 0.4, r = s * (0.08 + hash(x, y, i + 8) * 0.07);
        ctx.fillStyle = i % 2 ? '#bae6fd' : '#7dd3fc';
        ctx.beginPath(); ctx.moveTo(cx + ox, cy + oy - r * 1.6); ctx.lineTo(cx + ox + r, cy + oy); ctx.lineTo(cx + ox, cy + oy + r * 1.1); ctx.lineTo(cx + ox - r, cy + oy); ctx.closePath(); ctx.fill();
      }
      ctx.shadowBlur = 0;
      this.tileLabel(px, py, s, 'EIS', '#7dd3fc');
      if (t.amount !== Infinity) this.cornerBadge(px, py, s, String(t.amount), '#7dd3fc');
      ctx.restore();
    }

    drawGoal(px, py, s) {
      const ctx = this.ctx, cx = px + s / 2, cy = py + s / 2;
      if (this.pal.city) {
        // Zielflagge (Schachbrett)
        const n = 4, q = s * 0.7 / n, x0 = cx - s * 0.35, y0 = cy - s * 0.35;
        for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
          ctx.fillStyle = (i + j) % 2 ? 'rgba(226,232,240,0.85)' : 'rgba(15,23,42,0.85)';
          ctx.fillRect(x0 + i * q, y0 + j * q, q, q);
        }
        ctx.strokeStyle = C.green; ctx.lineWidth = 2; ctx.shadowColor = C.green; ctx.shadowBlur = 10;
        ctx.strokeRect(x0, y0, s * 0.7, s * 0.7); ctx.shadowBlur = 0;
        this.tileLabel(px, py, s, 'ZIEL', C.green);
        return;
      }
      const pulse = 0.5 + 0.5 * Math.sin(this.time * 3);
      ctx.save();
      ctx.strokeStyle = C.green; ctx.lineWidth = 2;
      ctx.shadowColor = C.green; ctx.shadowBlur = 8 + pulse * 8;
      ctx.beginPath(); ctx.arc(cx, cy, s * 0.36, 0, Math.PI * 2); ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.font = '800 ' + Math.round(s * 0.34) + 'px Orbitron, sans-serif';
      ctx.fillStyle = C.green; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('H', cx, cy + 1);
      this.tileLabel(px, py, s, 'LANDEPLATZ', C.green);
      ctx.restore();
    }

    drawDome(px, py, s, charger) {
      const ctx = this.ctx, cx = px + s / 2, cy = py + s * 0.55;
      ctx.save();
      ctx.fillStyle = 'rgba(226,232,240,0.12)';
      ctx.strokeStyle = 'rgba(226,232,240,0.6)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(cx, cy, s * 0.24, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
      if (charger) {
        ctx.fillStyle = C.amber;
        ctx.beginPath();
        ctx.moveTo(cx + s * 0.02, cy - s * 0.2); ctx.lineTo(cx - s * 0.07, cy - s * 0.04); ctx.lineTo(cx, cy - s * 0.04);
        ctx.lineTo(cx - s * 0.03, cy + s * 0.08); ctx.lineTo(cx + s * 0.08, cy - s * 0.09); ctx.lineTo(cx + s * 0.01, cy - s * 0.09); ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    }

    drawStation(px, py, s) {
      const ctx = this.ctx, cx = px + s / 2, cy = py + s / 2;
      ctx.save();
      ctx.fillStyle = '#e2e8f0';
      ctx.shadowColor = '#fb923c'; ctx.shadowBlur = 10;
      roundRect(ctx, px + s * 0.12, py + s * 0.22, s * 0.76, s * 0.56, s * 0.14); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#94a3b8';
      ctx.beginPath(); ctx.arc(cx, py + s * 0.24, s * 0.2, Math.PI, 0); ctx.fill();
      ctx.fillStyle = '#0369a1';
      for (let i = 0; i < 3; i++) ctx.fillRect(px + s * (0.24 + i * 0.2), cy - s * 0.02, s * 0.1, s * 0.1);
      ctx.strokeStyle = '#e2e8f0'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(px + s * 0.78, py + s * 0.22); ctx.lineTo(px + s * 0.84, py + s * 0.06); ctx.stroke();
      ctx.fillStyle = (Math.sin(this.time * 4) > 0) ? '#ef4444' : '#7f1d1d';
      ctx.beginPath(); ctx.arc(px + s * 0.84, py + s * 0.06, s * 0.035, 0, Math.PI * 2); ctx.fill();
      const st = this.world.station;
      if (st && st.producing) {
        ctx.fillStyle = 'rgba(125,211,252,' + (0.4 + 0.3 * Math.sin(this.time * 6)) + ')';
        ctx.beginPath(); ctx.arc(px + s * 0.22, py + s * 0.7, s * 0.05, 0, Math.PI * 2); ctx.fill();
      }
      this.tileLabel(px, py, s, 'STATION', '#fb923c');
      ctx.restore();
    }

    drawPanel(px, py, s) {
      const ctx = this.ctx, st = this.world.station;
      const state = st ? st.panels : 'out';
      let f = state === 'out' ? 1 : state === 'in' ? 0.18 : 0.55;
      const agent = this.world.agents.find(a => a.kind === 'station');
      if (state === 'moving' && agent && agent.anim && agent.anim.panels) {
        const p = Math.max(0, Math.min(1, (this.world.tick - agent.anim.start) / agent.anim.dur));
        f = agent.anim.panels === 'out' ? 0.18 + 0.82 * p : 1 - 0.82 * p;
      }
      ctx.save();
      ctx.fillStyle = '#334155';
      ctx.fillRect(px + s * 0.47, py + s * 0.2, s * 0.06, s * 0.6);
      const w = s * 0.8 * f, h = s * 0.62;
      const x0 = px + (s - w) / 2, y0 = py + (s - h) / 2;
      const exposed = st && this.world.storm && state === 'out';
      ctx.fillStyle = exposed ? '#7f1d1d' : '#1e3a8a';
      ctx.strokeStyle = exposed ? C.red : '#60a5fa'; ctx.lineWidth = 1.5;
      ctx.fillRect(x0, y0, w, h); ctx.strokeRect(x0, y0, w, h);
      ctx.strokeStyle = 'rgba(147,197,253,0.4)'; ctx.lineWidth = 1;
      for (let i = 1; i < 4; i++) { const xx = x0 + w * i / 4; ctx.beginPath(); ctx.moveTo(xx, y0); ctx.lineTo(xx, y0 + h); ctx.stroke(); }
      ctx.beginPath(); ctx.moveTo(x0, y0 + h / 2); ctx.lineTo(x0 + w, y0 + h / 2); ctx.stroke();
      if (state === 'out' && !this.world.storm) {
        ctx.fillStyle = 'rgba(253,224,71,' + (0.08 + 0.06 * Math.sin(this.time * 2 + px)) + ')';
        ctx.fillRect(x0, y0, w, h);
      }
      ctx.restore();
    }

    drawSample(cx, cy, kind, r, alpha) {
      const ctx = this.ctx;
      ctx.save();
      ctx.globalAlpha = alpha == null ? 1 : alpha;
      ctx.translate(cx, cy);
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath(); ctx.ellipse(r * 0.1, r * 0.2, r * 0.5, r * 0.3, 0, 0, Math.PI * 2); ctx.fill();
      if (kind === 'eis') {
        ctx.shadowColor = '#7dd3fc'; ctx.shadowBlur = 8;
        ctx.fillStyle = '#7dd3fc';
        ctx.beginPath(); ctx.moveTo(0, -r * 0.6); ctx.lineTo(r * 0.45, -r * 0.1); ctx.lineTo(r * 0.3, r * 0.45); ctx.lineTo(-r * 0.3, r * 0.45); ctx.lineTo(-r * 0.45, -r * 0.1); ctx.closePath(); ctx.fill();
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#e0f2fe';
        ctx.beginPath(); ctx.moveTo(0, -r * 0.6); ctx.lineTo(r * 0.12, -r * 0.05); ctx.lineTo(-r * 0.2, -r * 0.05); ctx.closePath(); ctx.fill();
      } else {
        ctx.fillStyle = '#92400e';
        ctx.beginPath(); ctx.moveTo(-r * 0.5, 0); ctx.lineTo(-r * 0.25, -r * 0.45); ctx.lineTo(r * 0.3, -r * 0.4); ctx.lineTo(r * 0.5, r * 0.05); ctx.lineTo(r * 0.2, r * 0.42); ctx.lineTo(-r * 0.35, r * 0.35); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#fdba74'; ctx.lineWidth = Math.max(1, r * 0.08); ctx.stroke();
      }
      ctx.restore();
    }

    drawRover(a, t) {
      const ctx = this.ctx, s = this.cell;
      const st = this.animState(a, t);
      const cx = this.ox + (st.x + 0.5) * s, cy = this.oy + (st.y + 0.5) * s;
      const L = s * 0.62, W = s * 0.46;
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.beginPath(); ctx.ellipse(cx + s * 0.04, cy + s * 0.06, s * 0.36, s * 0.3, 0, 0, Math.PI * 2); ctx.fill();
      ctx.translate(cx, cy);
      ctx.rotate(st.dir * Math.PI / 2);
      // Räder (6)
      ctx.fillStyle = '#1f2937';
      ctx.strokeStyle = '#64748b'; ctx.lineWidth = 1;
      const moving = st.anim && st.p < 1 && !st.anim.grab && !st.anim.drop && !st.anim.mine && st.anim.charge == null;
      for (const yy of [-0.34, 0, 0.34]) for (const side of [-1, 1]) {
        const wx = side * (W / 2 + s * 0.02), wy = yy * L;
        roundRect(ctx, wx - s * 0.06, wy - s * 0.09, s * 0.12, s * 0.18, s * 0.03); ctx.fill(); ctx.stroke();
        if (moving) { ctx.strokeStyle = 'rgba(148,163,184,0.6)'; ctx.beginPath(); const o = ((this.time * 20) % 1) * s * 0.18 - s * 0.09; ctx.moveTo(wx - s * 0.05, wy + o); ctx.lineTo(wx + s * 0.05, wy + o); ctx.stroke(); ctx.strokeStyle = '#64748b'; }
      }
      // Karosserie
      ctx.fillStyle = '#e5e7eb';
      ctx.strokeStyle = '#fb923c'; ctx.lineWidth = 2;
      ctx.shadowColor = '#fb923c'; ctx.shadowBlur = 8;
      roundRect(ctx, -W / 2, -L / 2, W, L, s * 0.08); ctx.fill(); ctx.stroke();
      ctx.shadowBlur = 0;
      // Solardeck
      ctx.fillStyle = '#1e3a8a';
      ctx.fillRect(-W * 0.36, L * 0.02, W * 0.72, L * 0.36);
      ctx.strokeStyle = 'rgba(147,197,253,0.5)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(0, L * 0.02); ctx.lineTo(0, L * 0.38); ctx.moveTo(-W * 0.36, L * 0.2); ctx.lineTo(W * 0.36, L * 0.2); ctx.stroke();
      // Mast mit Kamera (vorne)
      ctx.fillStyle = '#334155';
      ctx.fillRect(-s * 0.025, -L * 0.42, s * 0.05, L * 0.3);
      ctx.fillStyle = '#fb923c';
      roundRect(ctx, -s * 0.08, -L * 0.5, s * 0.16, s * 0.07, s * 0.02); ctx.fill();
      // Bohrer beim Abbauen
      if (st.anim && st.anim.mine && st.p < 1) {
        ctx.strokeStyle = '#7dd3fc'; ctx.lineWidth = 2;
        const r = s * 0.1;
        ctx.beginPath(); ctx.arc(0, -L * 0.05, r, this.time * 20, this.time * 20 + 4); ctx.stroke();
        if (Math.random() < 0.4) this.burst(a.x, a.y, '#bae6fd', 1);
      }
      // getragene Probe
      if (a.carry) this.drawSample(0, -L * 0.12, a.carry.kind, s * 0.26);
      ctx.restore();
      if (this.manyMobile()) {
        ctx.fillStyle = '#fb923c';
        ctx.font = '700 ' + Math.max(8, Math.round(s * 0.11)) + 'px Orbitron, sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(a.id, cx, cy + s * 0.44);
      }
      // Akku
      if (a.useEnergy) {
        let e = a.energy;
        if (st.anim && st.anim.charge != null) {
          const setup = SW.DUR.rover.chargeSetup, el = t - st.anim.start;
          e = el <= setup ? st.anim.charge : Math.min(100, st.anim.charge + (el - setup) * 5);
        }
        const bw = s * 0.6, bx = cx - bw / 2, by = cy - s * 0.5;
        ctx.fillStyle = 'rgba(8,13,26,0.85)'; ctx.fillRect(bx - 1, by - 1, bw + 2, 6);
        ctx.fillStyle = e < 30 ? C.red : e < 60 ? C.amber : C.green;
        ctx.fillRect(bx, by, bw * Math.max(0, e) / 100, 4);
        if (st.anim && st.anim.charge != null && st.p < 1) {
          ctx.fillStyle = C.amber;
          ctx.font = '700 ' + Math.max(9, Math.round(s * 0.14)) + 'px sans-serif';
          ctx.fillText('⚡', cx + bw / 2 + 8, by + 2);
        }
      }
    }

    drawStorm() {
      const ctx = this.ctx;
      ctx.save();
      ctx.fillStyle = 'rgba(180,83,9,' + (0.16 + 0.05 * Math.sin(this.time * 2)) + ')';
      ctx.fillRect(0, 0, this.W, this.H);
      ctx.strokeStyle = 'rgba(253,186,116,0.35)'; ctx.lineWidth = 1;
      for (let i = 0; i < 70; i++) {
        const sp = 0.5 + hash(i, 1, 2);
        const x = ((hash(i, 3, 4) * this.W + this.time * 380 * sp) % (this.W + 80)) - 40;
        const y = hash(i, 5, 6) * this.H;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 26 * sp, y + 5 * sp); ctx.stroke();
      }
      ctx.font = '800 14px Orbitron, sans-serif';
      ctx.fillStyle = Math.sin(this.time * 6) > 0 ? '#fdba74' : '#f97316';
      ctx.textAlign = 'center';
      ctx.fillText('⚠ STAUBSTURM', this.W / 2, this.H - 18);
      ctx.restore();
    }

    drawGauges(st) {
      const ctx = this.ctx;
      const rows = [['ENERGIE', st.energy, '#fbbf24', null, null]];
      if (st.o2use || st.o2min != null) rows.push(['O₂', st.o2, '#22d3ee', st.o2min, st.o2max]);
      if (st.water != null) rows.push(['WASSER', st.water, '#60a5fa', null, null]);
      const showElec = !!(st.o2use || st.o2min != null);
      const w = 200, h = 20 + rows.length * 26 + (showElec ? 40 : 24), x = this.W - w - 10, y = 10;
      ctx.save();
      ctx.fillStyle = 'rgba(8,13,26,0.85)';
      ctx.strokeStyle = 'rgba(251,146,60,0.45)'; ctx.lineWidth = 1;
      roundRect(ctx, x, y, w, h, 8); ctx.fill(); ctx.stroke();
      ctx.textBaseline = 'middle';
      rows.forEach(([label, v, col, lo, hi], i) => {
        const yy = y + 16 + i * 26;
        ctx.font = '600 10px Orbitron, sans-serif'; ctx.fillStyle = '#94a3b8'; ctx.textAlign = 'left';
        ctx.fillText(label, x + 10, yy);
        ctx.font = '500 12px "JetBrains Mono", monospace'; ctx.fillStyle = '#e2e8f0'; ctx.textAlign = 'right';
        ctx.fillText(Math.round(v) + ' %', x + w - 10, yy);
        const bx = x + 10, bw = w - 20, by = yy + 7;
        ctx.fillStyle = '#1e293b'; ctx.fillRect(bx, by, bw, 5);
        ctx.fillStyle = col; ctx.fillRect(bx, by, bw * Math.max(0, Math.min(100, v)) / 100, 5);
        ctx.fillStyle = C.red;
        if (lo != null) ctx.fillRect(bx + bw * lo / 100 - 1, by - 2, 2, 9);
        if (hi != null) ctx.fillRect(bx + bw * hi / 100 - 1, by - 2, 2, 9);
      });
      const yy = y + h - (showElec ? 30 : 14);
      ctx.font = '600 11px "Exo 2", sans-serif'; ctx.textAlign = 'left';
      const pan = st.panels === 'out' ? 'ausgefahren' : st.panels === 'in' ? 'eingefahren' : 'fahren …';
      ctx.fillStyle = '#94a3b8'; ctx.fillText('☀ Solarpanels', x + 10, yy);
      ctx.textAlign = 'right'; ctx.fillStyle = st.panels === 'out' ? '#93c5fd' : '#e2e8f0'; ctx.fillText(pan, x + w - 10, yy);
      if (showElec) {
        ctx.textAlign = 'left'; ctx.fillStyle = '#94a3b8'; ctx.fillText('💧 Elektrolyse', x + 10, yy + 16);
        ctx.textAlign = 'right'; ctx.fillStyle = st.producing ? '#22d3ee' : st.elec ? '#fbbf24' : '#64748b';
        ctx.fillText(st.elec ? (st.producing ? 'AN' : 'AN – kein Wasser/Strom') : 'AUS', x + w - 10, yy + 16);
      }
      ctx.restore();
    }

    /* ---------- Welt 3: Stadt ---------- */
    roadAt(x, y) { const t = this.world.tile(x, y); return !!(ROADS[t.type] || t.road) && t.type !== 'parked' && t.type !== 'parking'; }

    drawRoad(x, y, px, py, s, t) {
      const ctx = this.ctx;
      ctx.fillStyle = '#262d37';
      ctx.fillRect(px, py, s, s);
      ctx.fillStyle = 'rgba(255,255,255,0.025)';
      for (let i = 0; i < 6; i++) ctx.fillRect(px + hash(x, y, i) * s, py + hash(x, y, i + 6) * s, 2, 2);
      const h = this.roadAt(x - 1, y) || this.roadAt(x + 1, y), v = this.roadAt(x, y - 1) || this.roadAt(x, y + 1);
      ctx.save();
      if (t.type === 'parking' || t.type === 'parked') {
        ctx.fillStyle = '#161b22'; ctx.fillRect(px, py, s, s);
        ctx.strokeStyle = 'rgba(226,232,240,0.45)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(px + 1, py); ctx.lineTo(px + 1, py + s); ctx.moveTo(px + s - 1, py); ctx.lineTo(px + s - 1, py + s); ctx.stroke();
        if (t.type === 'parking') {
          ctx.fillStyle = 'rgba(96,165,250,0.35)'; ctx.font = '800 ' + Math.round(s * 0.32) + 'px Orbitron, sans-serif';
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('P', px + s / 2, py + s / 2);
        } else this.drawCarShape(px + s / 2, py + s / 2, 2, '#475569', s, false);
        ctx.restore();
        return;
      }
      // Fahrbahnmarkierung
      ctx.strokeStyle = 'rgba(250,204,21,0.45)'; ctx.lineWidth = Math.max(1.5, s * 0.03); ctx.setLineDash([s * 0.16, s * 0.12]);
      const plain = t.type === 'junction' || t.type === 'cross' || t.type === 'goal';
      if (!plain && h && !v) { ctx.beginPath(); ctx.moveTo(px, py + s / 2); ctx.lineTo(px + s, py + s / 2); ctx.stroke(); }
      if (!plain && v && !h) { ctx.beginPath(); ctx.moveTo(px + s / 2, py); ctx.lineTo(px + s / 2, py + s); ctx.stroke(); }
      ctx.setLineDash([]);
      // Fahrbahnränder zum Gehweg
      ctx.strokeStyle = 'rgba(52,211,153,0.25)'; ctx.lineWidth = 1.5;
      ctx.beginPath();
      if (!this.isRoadTile(x, y - 1)) { ctx.moveTo(px, py + 1); ctx.lineTo(px + s, py + 1); }
      if (!this.isRoadTile(x, y + 1)) { ctx.moveTo(px, py + s - 1); ctx.lineTo(px + s, py + s - 1); }
      if (!this.isRoadTile(x - 1, y)) { ctx.moveTo(px + 1, py); ctx.lineTo(px + 1, py + s); }
      if (!this.isRoadTile(x + 1, y)) { ctx.moveTo(px + s - 1, py); ctx.lineTo(px + s - 1, py + s); }
      ctx.stroke();
      if (t.type === 'cross') {
        // Zebrastreifen quer zur Fahrtrichtung
        ctx.fillStyle = 'rgba(241,245,249,0.75)';
        for (let i = 0; i < 5; i++) {
          if (h) ctx.fillRect(px + s * 0.18, py + s * (0.08 + i * 0.19), s * 0.64, s * 0.1);
          else ctx.fillRect(px + s * (0.08 + i * 0.19), py + s * 0.18, s * 0.1, s * 0.64);
        }
      } else if (t.type === 'light') {
        const red = this.world.lightRed(t);
        const col = red ? '#ef4444' : '#22c55e';
        // Haltelinie + Ampelmast
        ctx.fillStyle = 'rgba(241,245,249,0.8)';
        if (h) ctx.fillRect(px + 1, py + s * 0.1, s * 0.06, s * 0.8); else ctx.fillRect(px + s * 0.1, py + 1, s * 0.8, s * 0.06);
        ctx.fillStyle = 'rgba(' + (red ? '239,68,68' : '34,197,94') + ',0.12)';
        ctx.fillRect(px, py, s, s);
        ctx.fillStyle = '#0f172a';
        roundRect(ctx, px + s * 0.62, py + s * 0.05, s * 0.3, s * 0.46, s * 0.06); ctx.fill();
        ctx.fillStyle = red ? '#ef4444' : '#3f1d1d';
        ctx.shadowColor = col; ctx.shadowBlur = red ? 12 : 0;
        ctx.beginPath(); ctx.arc(px + s * 0.77, py + s * 0.17, s * 0.08, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = red ? '#14331f' : '#22c55e'; ctx.shadowBlur = red ? 0 : 12;
        ctx.beginPath(); ctx.arc(px + s * 0.77, py + s * 0.39, s * 0.08, 0, Math.PI * 2); ctx.fill();
        ctx.shadowBlur = 0;
      } else if (t.type === 'junction') {
        ctx.strokeStyle = 'rgba(241,245,249,0.25)'; ctx.lineWidth = 1; ctx.setLineDash([4, 4]);
        ctx.strokeRect(px + s * 0.12, py + s * 0.12, s * 0.76, s * 0.76); ctx.setLineDash([]);
      }
      ctx.restore();
    }
    isRoadTile(x, y) { const t = this.world.tile(x, y); return !!(ROADS[t.type] || t.road); }

    drawCarShape(cx, cy, dir, color, s, glow) {
      const ctx = this.ctx, L = s * 0.66, W = s * 0.4;
      ctx.save();
      ctx.translate(cx, cy); ctx.rotate(dir * Math.PI / 2);
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      roundRect(ctx, -W / 2 + s * 0.03, -L / 2 + s * 0.05, W, L, s * 0.1); ctx.fill();
      ctx.fillStyle = color;
      if (glow) { ctx.shadowColor = color; ctx.shadowBlur = 14; }
      roundRect(ctx, -W / 2, -L / 2, W, L, s * 0.1); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(15,23,42,0.85)';
      roundRect(ctx, -W * 0.38, -L * 0.28, W * 0.76, L * 0.2, s * 0.03); ctx.fill();   // Frontscheibe
      roundRect(ctx, -W * 0.38, L * 0.18, W * 0.76, L * 0.14, s * 0.03); ctx.fill();   // Heckscheibe
      ctx.fillStyle = '#fef9c3';
      ctx.fillRect(-W * 0.42, -L * 0.5, W * 0.2, s * 0.03); ctx.fillRect(W * 0.22, -L * 0.5, W * 0.2, s * 0.03);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(-W * 0.42, L * 0.47, W * 0.2, s * 0.025); ctx.fillRect(W * 0.22, L * 0.47, W * 0.2, s * 0.025);
      ctx.restore();
    }

    drawCar(a, t, color, player) {
      const ctx = this.ctx, s = this.cell;
      const st = this.animState(a, t);
      const cx = this.ox + (st.x + 0.5) * s, cy = this.oy + (st.y + 0.5) * s;
      if (player) {
        // Sensorkegel nach vorn
        ctx.save();
        ctx.translate(cx, cy); ctx.rotate(st.dir * Math.PI / 2);
        const g = ctx.createRadialGradient(0, -s * 0.3, 2, 0, -s * 0.3, s * 1.6);
        g.addColorStop(0, 'rgba(52,211,153,0.28)'); g.addColorStop(1, 'rgba(52,211,153,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.moveTo(0, -s * 0.3); ctx.arc(0, -s * 0.3, s * 1.6, -Math.PI / 2 - 0.5, -Math.PI / 2 + 0.5); ctx.closePath(); ctx.fill();
        // Scheinwerferlicht
        ctx.fillStyle = 'rgba(254,249,195,0.08)';
        ctx.beginPath(); ctx.moveTo(-s * 0.15, -s * 0.33); ctx.lineTo(-s * 0.35, -s * 1.1); ctx.lineTo(s * 0.35, -s * 1.1); ctx.lineTo(s * 0.15, -s * 0.33); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
      this.drawCarShape(cx, cy, st.dir, color, s, player);
      if (player && a.carry) {
        ctx.fillStyle = a.carry.kind === 'gast' ? '#f472b6' : '#fbbf24';
        ctx.beginPath(); ctx.arc(cx, cy, s * 0.08, 0, Math.PI * 2); ctx.fill();
      }
    }

    drawPed(p, t) {
      const ctx = this.ctx, s = this.cell;
      let x = p.x, y = p.y, ph = 0;
      if (p.anim) {
        const k = Math.max(0, Math.min(1, (t - p.anim.start) / p.anim.dur));
        x = p.anim.from.x + (p.x - p.anim.from.x) * k; y = p.anim.from.y + (p.y - p.anim.from.y) * k; ph = k < 1 ? k : 0;
      }
      const cx = this.ox + (x + 0.5) * s, cy = this.oy + (y + 0.5) * s;
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.beginPath(); ctx.ellipse(cx + 2, cy + 3, s * 0.14, s * 0.1, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f472b6'; ctx.shadowColor = '#f472b6'; ctx.shadowBlur = 8;
      ctx.beginPath(); ctx.ellipse(cx, cy, s * 0.13, s * 0.09, 0, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#fde68a';
      ctx.beginPath(); ctx.arc(cx, cy - Math.sin(ph * Math.PI * 2) * 1.5, s * 0.07, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    /* ---------- Welt 5: Schwarm ---------- */
    drawTree(px, py, s, x, y) {
      const ctx = this.ctx;
      ctx.fillStyle = '#0f1f17'; ctx.fillRect(px, py, s, s);
      for (let i = 0; i < 3; i++) {
        const cx = px + s * (0.25 + hash(x, y, i) * 0.5), cy = py + s * (0.25 + hash(x, y, i + 3) * 0.5), r = s * (0.14 + hash(x, y, i + 6) * 0.1);
        ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.arc(cx + 2, cy + 3, r, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = i % 2 ? '#166534' : '#15803d'; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(134,239,172,0.18)'; ctx.beginPath(); ctx.arc(cx - r * 0.3, cy - r * 0.3, r * 0.4, 0, Math.PI * 2); ctx.fill();
      }
    }
    drawLake(px, py, s, x, y) {
      const ctx = this.ctx;
      ctx.fillStyle = '#0c2a4a'; ctx.fillRect(px, py, s, s);
      ctx.strokeStyle = 'rgba(125,211,252,' + (0.15 + 0.1 * Math.sin(this.time * 2 + x + y)) + ')'; ctx.lineWidth = 1.5;
      for (let i = 0; i < 3; i++) { const yy = py + s * (0.25 + i * 0.25); ctx.beginPath(); ctx.moveTo(px + s * 0.15, yy); ctx.quadraticCurveTo(px + s * 0.5, yy - 4 + Math.sin(this.time * 3 + i) * 2, px + s * 0.85, yy); ctx.stroke(); }
      this.tileLabel(px, py, s, 'SEE', '#7dd3fc');
    }
    drawCustomer(px, py, s, t) {
      const ctx = this.ctx, cx = px + s / 2, cy = py + s / 2;
      ctx.fillStyle = '#1f1530';
      ctx.beginPath(); ctx.moveTo(cx - s * 0.3, cy); ctx.lineTo(cx, cy - s * 0.3); ctx.lineTo(cx + s * 0.3, cy); ctx.lineTo(cx + s * 0.3, cy + s * 0.28); ctx.lineTo(cx - s * 0.3, cy + s * 0.28); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#f472b6'; ctx.lineWidth = 2; ctx.shadowColor = '#f472b6'; ctx.shadowBlur = 10; ctx.stroke(); ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(253,224,71,0.6)'; ctx.fillRect(cx - s * 0.06, cy + s * 0.06, s * 0.12, s * 0.14);
      this.tileLabel(px, py, s, (t.name || 'KUNDE').toUpperCase(), '#f472b6');
    }
    drawMarkers(w) {
      const ctx = this.ctx, s = this.cell;
      for (const [k, m] of w.markers) {
        const [x, y] = k.split(',').map(Number);
        const cx = this.ox + (x + 0.5) * s, cy = this.oy + (y + 0.5) * s;
        const a = Math.min(0.7, m / 40 + 0.1);
        const g = ctx.createRadialGradient(cx, cy, 1, cx, cy, s * 0.7);
        g.addColorStop(0, 'rgba(244,114,182,' + a + ')'); g.addColorStop(1, 'rgba(244,114,182,0)');
        ctx.fillStyle = g; ctx.fillRect(cx - s, cy - s, s * 2, s * 2);
      }
    }
    drawRoutes(w) {
      const ctx = this.ctx, s = this.cell;
      for (const name in w.routes) {
        const r = w.routes[name], col = ROUTE_COL[name] || '#e2e8f0';
        ctx.save();
        ctx.strokeStyle = col; ctx.globalAlpha = 0.45; ctx.lineWidth = Math.max(2, s * 0.06); ctx.setLineDash([s * 0.15, s * 0.12]);
        ctx.lineDashOffset = -this.time * 12;
        ctx.beginPath();
        r.path.forEach(([x, y], i) => { const px = this.ox + (x + 0.5) * s, py = this.oy + (y + 0.5) * s; if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); });
        ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
        const [mx, my] = r.path[Math.floor(r.path.length / 2)];
        const bx = this.ox + (mx + 0.5) * s, by = this.oy + (my + 0.5) * s;
        ctx.fillStyle = 'rgba(8,13,26,0.9)'; ctx.strokeStyle = col; ctx.lineWidth = 1.5;
        roundRect(ctx, bx - 52, by - 13, 104, 26, 13); ctx.fill(); ctx.stroke();
        ctx.fillStyle = col; ctx.font = '700 13px Orbitron, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('ROUTE ' + name, bx, by + 1);
        ctx.restore();
      }
    }
    drawFires(w) {
      const ctx = this.ctx, s = this.cell;
      for (const k of w.fires) {
        const [x, y] = k.split(',').map(Number);
        const cx = this.ox + (x + 0.5) * s, cy = this.oy + (y + 0.5) * s;
        const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, s * 0.8);
        g.addColorStop(0, 'rgba(251,146,60,0.55)'); g.addColorStop(1, 'rgba(239,68,68,0)');
        ctx.fillStyle = g; ctx.fillRect(cx - s, cy - s, s * 2, s * 2);
        for (let i = 0; i < 3; i++) {
          const fl = 0.75 + 0.25 * Math.sin(this.time * 9 + i * 2 + x);
          const ox = (i - 1) * s * 0.16, h = s * 0.38 * fl;
          ctx.fillStyle = i === 1 ? '#fde047' : '#f97316';
          ctx.beginPath(); ctx.moveTo(cx + ox - s * 0.09, cy + s * 0.2); ctx.quadraticCurveTo(cx + ox - s * 0.1, cy - h * 0.3, cx + ox, cy + s * 0.2 - h); ctx.quadraticCurveTo(cx + ox + s * 0.1, cy - h * 0.3, cx + ox + s * 0.09, cy + s * 0.2); ctx.closePath(); ctx.fill();
        }
      }
    }
    // Gedächtnis-Anzeige: Variablen jeder Drohne (und Schwarmwissen)
    drawMemory(w) {
      const ds = w.agents.filter(a => a.kind === 'drone');
      const names = [];
      for (const a of ds) if (a.ctx) for (const n in a.ctx.vars) if (!n.startsWith('__') && !names.includes(n)) names.push(n);
      const shared = Object.keys(w.shared || {});
      if (!names.length && !shared.length) return;
      const ctx = this.ctx, colW = 62, rowH = 18;
      const cols = names.length, rows = (names.length ? ds.length : 0) + (shared.length ? 1 : 0);
      const width = 64 + Math.max(cols, shared.length) * colW, height = 48 + rows * rowH;
      const x0 = this.W - width - 10, y0 = 10;
      ctx.save();
      ctx.fillStyle = 'rgba(10,6,16,0.88)'; ctx.strokeStyle = 'rgba(244,114,182,0.45)'; ctx.lineWidth = 1;
      roundRect(ctx, x0, y0, width, height, 8); ctx.fill(); ctx.stroke();
      ctx.font = '600 10px Orbitron, sans-serif'; ctx.fillStyle = '#f472b6'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText('GEDÄCHTNIS', x0 + 10, y0 + 13);
      const hdr = names.length ? names : shared;
      ctx.font = '600 11px "Exo 2", sans-serif'; ctx.fillStyle = '#94a3b8'; ctx.textAlign = 'right';
      hdr.forEach((n, j) => ctx.fillText(n, x0 + 64 + (j + 1) * colW - 6, y0 + 31));
      let r = 0;
      const val = v => v == null ? '–' : typeof v === 'number' ? String(Math.round(v * 10) / 10) : String(v);
      if (names.length) for (const a of ds) {
        const yy = y0 + 48 + r * rowH; r++;
        ctx.font = '700 11px Orbitron, sans-serif'; ctx.fillStyle = '#e2e8f0'; ctx.textAlign = 'left';
        ctx.fillText(a.id, x0 + 10, yy);
        ctx.font = '500 12px "JetBrains Mono", monospace'; ctx.textAlign = 'right';
        names.forEach((n, j) => { const v = a.ctx ? a.ctx.vars[n] : null; ctx.fillStyle = v == null ? '#475569' : '#fbbf24'; ctx.fillText(val(v), x0 + 64 + (j + 1) * colW - 6, yy); });
      }
      if (shared.length) {
        const yy = y0 + 48 + r * rowH;
        ctx.font = '700 10px Orbitron, sans-serif'; ctx.fillStyle = '#f472b6'; ctx.textAlign = 'left';
        ctx.fillText('SCHWARM', x0 + 6, yy);
        ctx.font = '500 12px "JetBrains Mono", monospace'; ctx.textAlign = 'right'; ctx.fillStyle = '#f9a8d4';
        shared.forEach((n, j) => {
          const col = names.length ? names.indexOf(n) : j;
          ctx.fillText(val(w.shared[n]), x0 + 64 + ((col >= 0 ? col : j) + 1) * colW - 6, yy);
        });
      }
      ctx.restore();
    }

    drawCommandTag(a, t) {
      if (!a.action || a.done) return;
      const label = SW.commandLabel(a.action, a);
      if (!label) return;
      const ctx = this.ctx, s = this.cell;
      const st = a.kind === 'drone' || a.kind === 'rover' || a.kind === 'car' ? this.animState(a, t) : { x: a.x, y: a.y };
      const cx = this.ox + (st.x + 0.5) * s, cy = this.oy + st.y * s - 6;
      ctx.font = '600 12px "Exo 2", sans-serif';
      const tw = ctx.measureText(label).width + 14;
      ctx.fillStyle = 'rgba(8,13,26,0.88)';
      ctx.strokeStyle = a.waiting ? C.amber : 'rgba(34,211,238,0.6)';
      ctx.lineWidth = 1;
      roundRect(ctx, cx - tw / 2, cy - 20, tw, 18, 9); ctx.fill(); ctx.stroke();
      ctx.fillStyle = a.waiting ? C.amber : '#e2e8f0';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(label, cx, cy - 11);
    }
  }

  SW.commandLabel = function (n, a) {
    switch (n.type) {
      case 'forward': return 'vorwärts';
      case 'turn': return 'drehe ' + (n.dir === 'L' ? 'links' : 'rechts');
      case 'drop': return 'lege ab';
      case 'wait_item': return a && a.waiting ? 'warte …' : 'Teil bereit';
      case 'm_wait': return a && a.waiting ? 'warte auf Teil …' : 'Teil da';
      case 'process': return n.op;
      case 'eject': return 'gib aus';
      case 'wait': return 'warte';
      case 'mine': return 'baue Eis ab';
      case 'charge': return 'lädt …';
      case 'panels': return n.state === 'in' ? 'Panels einfahren' : 'Panels ausfahren';
      case 'elec': return 'Elektrolyse ' + (n.on ? 'an' : 'aus');
      case 'tick': return 'prüft …';
      case 'throttle': return 'Schub ' + n.value + ' %';
      case 'recv': return a && a.cur ? 'Paket an ' + a.cur.to : 'wartet auf Paket';
      case 'send': return 'sendet an Port ' + n.port;
      case 'pdrop': return 'verwirft Paket';
      case 'pitch': return 'Neigung ' + Math.round(n.value) + '°';
      case 'stage': return 'Stufentrennung';
      case 'show': return 'zeige ' + n.value;
      case 'joint': return (n.joint === 'schulter' ? 'Schulter ' : 'Ellbogen ') + n.angle + '°';
      case 'leg': return 'Bein ' + (n.side === 'L' ? 'links' : 'rechts') + (n.h ? ' ↑' + n.h : '');
      case 'lean': return 'neigt';
      case 'fly': return { home: '→ Basis', random: 'sucht …', trail: 'folgt Spur', fire: '→ Feuer', lake: '→ See' }[n.mode] || 'fliegt';
      case 'mark': return 'Spur';
      case 'route': return 'Route ' + n.route;
      case 'extinguish': return 'löscht';
      case 'refill': return 'tankt';
      case 'grab': return a && a.kind === 'car' ? 'lädt ein' : 'nimm auf';
      default: return '';
    }
  };

  /* ---------- Hilfsformen ---------- */
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
  }
  function hex(ctx, cx, cy, r) {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) { const a = Math.PI / 3 * i + Math.PI / 6; ctx[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * r, cy + Math.sin(a) * r); }
    ctx.closePath();
  }
  function shape(ctx, x, y, r, cut) {
    if (!cut) { roundRect(ctx, x - r / 2, y - r / 2, r, r, r * 0.12); return; }
    const h = r / 2, c = r * 0.18;
    ctx.beginPath();
    ctx.moveTo(x - h + c, y - h); ctx.lineTo(x + h - c, y - h); ctx.lineTo(x + h, y - h + c);
    ctx.lineTo(x + h, y + h - c); ctx.lineTo(x + h - c, y + h); ctx.lineTo(x - h + c, y + h);
    ctx.lineTo(x - h, y + h - c); ctx.lineTo(x - h, y - h + c); ctx.closePath();
  }
  function opIcon(ctx, op, cx, cy, r, col) {
    ctx.save();
    ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 2; ctx.lineCap = 'round';
    ctx.globalAlpha = 0.85;
    if (op === 'schneiden') {
      ctx.beginPath(); ctx.arc(cx, cy, r * 0.8, 0, Math.PI * 2); ctx.stroke();
      for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * r * 0.8, cy + Math.sin(a) * r * 0.8); ctx.lineTo(cx + Math.cos(a + 0.3) * r, cy + Math.sin(a + 0.3) * r); ctx.stroke(); }
      ctx.beginPath(); ctx.arc(cx, cy, r * 0.18, 0, Math.PI * 2); ctx.fill();
    } else if (op === 'pressen') {
      ctx.fillRect(cx - r * 0.8, cy - r * 0.8, r * 1.6, r * 0.35);
      ctx.beginPath(); ctx.moveTo(cx, cy - r * 0.4); ctx.lineTo(cx, cy + r * 0.3); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx - r * 0.3, cy + r * 0.05); ctx.lineTo(cx, cy + r * 0.35); ctx.lineTo(cx + r * 0.3, cy + r * 0.05); ctx.stroke();
      ctx.fillRect(cx - r * 0.8, cy + r * 0.55, r * 1.6, r * 0.2);
    } else if (op === 'lackieren') {
      ctx.beginPath(); ctx.moveTo(cx, cy - r); ctx.quadraticCurveTo(cx + r * 0.75, cy + r * 0.1, cx, cy + r * 0.75); ctx.quadraticCurveTo(cx - r * 0.75, cy + r * 0.1, cx, cy - r); ctx.fill();
    } else {
      ctx.strokeRect(cx - r * 0.6, cy - r * 0.6, r * 1.2, r * 1.2);
      ctx.font = '700 ' + Math.round(r) + 'px Orbitron'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('?', cx, cy);
    }
    ctx.restore();
  }

  SW.Stage = Stage;
  SW.drawItemPreview = function (canvas, steps) {
    const st = new Stage(canvas);
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    st.dpr = 1;
    st.drawItem(canvas.width / 2, canvas.height / 2, { steps }, Math.min(canvas.width, canvas.height) * 0.55);
  };
})(typeof window !== 'undefined' ? window : globalThis);
