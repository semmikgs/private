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
    }
  };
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
      const s = this.cell;

      // Kacheln
      for (let y = 0; y < w.h; y++) for (let x = 0; x < w.w; x++) this.drawTile(x, y, w.tile(x, y), t);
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
      if (opts && opts.labels) for (const a of w.agents) this.drawCommandTag(a, t);

      // Partikel
      for (const p of this.particles) {
        p.x += p.vx; p.y += p.vy; p.vx *= 0.94; p.vy *= 0.94; p.life -= dt * 1.4;
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
      }
      ctx.globalAlpha = 1;
      this.particles = this.particles.filter(p => p.life > 0);

      if (w.storm) this.drawStorm();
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

    drawBackdrop() {
      const ctx = this.ctx;
      const g = ctx.createRadialGradient(this.W * 0.5, this.H * 0.45, 10, this.W * 0.5, this.H * 0.5, Math.max(this.W, this.H) * 0.75);
      g.addColorStop(0, this.pal.backdrop);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, this.W, this.H);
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
      } else {
        ctx.fillStyle = this.pal.floorDot;
        ctx.fillRect(px + s / 2 - 1, py + s / 2 - 1, 2, 2);
      }

      if (t.type === 'belt') this.drawBelt(px, py, s, t.dir, time);
      else if (t.type === 'source') this.drawSource(px, py, s, t);
      else if (t.type === 'sink') this.drawSink(px, py, s, t);
      else if (t.type === 'machine') this.drawMachine(px, py, s, t);
      else if (t.type === 'rock') this.drawRock(px, py, s, x, y);
      else if (t.type === 'ice') this.drawIce(px, py, s, t, x, y);
      else if (t.type === 'goal') this.drawGoal(px, py, s);
      else if (t.type === 'station') this.drawStation(px, py, s);
      else if (t.type === 'panel') this.drawPanel(px, py, s);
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
      this.tileLabel(px, py, s, 'QUELLE', C.cyan);
      if (t.total !== Infinity) this.cornerBadge(px, py, s, (t.total - t.emitted) + '', C.cyan);
      if (t.out != null) this.outArrow(px, py, s, t.out, C.cyan);
      ctx.restore();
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
      ctx.font = '600 ' + Math.max(8, Math.round(s * 0.11)) + 'px Orbitron, sans-serif';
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
      if (!a.anim) return { x: a.x, y: a.y, dir: a.dir, p: 1 };
      const p = Math.max(0, Math.min(1, (t - a.anim.start) / a.anim.dur));
      const e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
      const f = a.anim.from;
      let d0 = f.dir, d1 = a.dir;
      if (d1 - d0 > 2) d0 += 4; else if (d0 - d1 > 2) d1 += 4;
      return { x: f.x + (a.x - f.x) * e, y: f.y + (a.y - f.y) * e, dir: d0 + (d1 - d0) * e, p, anim: a.anim };
    }

    drawDrone(a, t) {
      const ctx = this.ctx, s = this.cell;
      const st = this.animState(a, t);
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
      if (a.carry) this.drawItem(0, 0, a.carry, s * (0.26 - lift * 0.08));
      ctx.restore();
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

    drawCommandTag(a, t) {
      if (!a.action || a.done) return;
      const label = SW.commandLabel(a.action, a);
      if (!label) return;
      const ctx = this.ctx, s = this.cell;
      const st = a.kind === 'drone' || a.kind === 'rover' ? this.animState(a, t) : { x: a.x, y: a.y };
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
      case 'grab': return 'nimm Teil';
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
