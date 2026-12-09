/* Systemwerk – Mars-Kolonie: isometrische 3D-Ansicht (Three.js)
 * Kamera schräg von oben (orthografisch), ziehen = verschieben, Mausrad/zwei Finger = zoomen, drehen in 90°-Schritten
 * oder mit zwei Fingern / rechter Maustaste. Alle Modelle sind aus Grundformen gebaut.
 */
(function (global) {
  'use strict';
  const SW = global.SW, C = SW.Colony, T = global.THREE;
  const HS = 3.2;   // Höhenfaktor

  const mat = (color, o) => new T.MeshStandardMaterial(Object.assign({ color, roughness: 0.8, metalness: 0.1, flatShading: true }, o || {}));
  const M = {};
  function materials() {
    if (M.ready) return; M.ready = true;
    Object.assign(M, {
      white: mat(0xe5e7eb, { roughness: 0.5 }), grey: mat(0x64748b), dark: mat(0x1f2937), orange: mat(0xf97316),
      metal: mat(0x94a3b8, { metalness: 0.6, roughness: 0.4 }), panel: mat(0x1e3a8a, { metalness: 0.5, roughness: 0.25, emissive: 0x0b1a4a, emissiveIntensity: 0.4 }),
      panelBroken: mat(0x7f1d1d, { roughness: 0.9 }), glass: mat(0xbfdbfe, { transparent: true, opacity: 0.55, roughness: 0.1, metalness: 0.2 }),
      glow: mat(0xfbbf24, { emissive: 0xfbbf24, emissiveIntensity: 0.0 }), green: mat(0x22c55e, { emissive: 0x22c55e, emissiveIntensity: 0.6 }),
      ice: mat(0x38bdf8, { emissive: 0x0ea5e9, emissiveIntensity: 0.35, roughness: 0.2 }), erz: mat(0x6b6461, { emissive: 0x3f3a37, emissiveIntensity: 0.3, roughness: 0.5, metalness: 0.7 }),
      silizium: mat(0xa78bfa, { emissive: 0x6d28d9, emissiveIntensity: 0.3, metalness: 0.4 }), rock: mat(0x7c2d12, { roughness: 1 }),
      ghostOk: new T.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.35 }), ghostBad: new T.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.35 }),
      ring: new T.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.9 }), errRing: new T.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.9 })
    });
    for (const r in C.RES) M['res_' + r] = mat(new T.Color(C.RES[r].color).getHex(), { emissive: new T.Color(C.RES[r].color).getHex(), emissiveIntensity: 0.25 });
  }
  const box = (w, h, d, m) => { const o = new T.Mesh(new T.BoxGeometry(w, h, d), m); o.castShadow = true; o.receiveShadow = true; return o; };
  const cyl = (rt, rb, h, m, seg) => { const o = new T.Mesh(new T.CylinderGeometry(rt, rb, h, seg || 12), m); o.castShadow = true; o.receiveShadow = true; return o; };
  const at = (o, x, y, z) => { o.position.set(x, y, z); return o; };

  /* ---------- Modelle ---------- */
  function model(kind) {
    materials();
    const g = new T.Group(); const parts = {};
    if (kind === 'base') {
      g.add(at(cyl(0.48, 0.52, 0.22, M.white, 16), 0, 0.11, 0));
      const dome = new T.Mesh(new T.SphereGeometry(0.38, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), M.white); dome.castShadow = true; g.add(at(dome, 0, 0.22, 0));
      g.add(at(cyl(0.5, 0.5, 0.05, M.orange, 16), 0, 0.24, 0));
      g.add(at(cyl(0.015, 0.015, 0.5, M.metal, 6), 0.2, 0.75, 0.1));
      const dish = new T.Mesh(new T.ConeGeometry(0.12, 0.06, 12, 1, true), M.white); dish.rotation.x = Math.PI; g.add(at(dish, 0.2, 1.0, 0.1));
      for (let k = 0; k < 4; k++) { const leg = box(0.05, 0.25, 0.05, M.metal); leg.rotation.z = 0.4; const a = k * Math.PI / 2 + Math.PI / 4; leg.position.set(Math.cos(a) * 0.5, 0.1, Math.sin(a) * 0.5); leg.rotation.y = -a; g.add(leg); }
      parts.light = at(new T.Mesh(new T.SphereGeometry(0.04, 8, 6), M.glow.clone()), 0.2, 1.05, 0.1); g.add(parts.light);
    }
    if (kind === 'drone') {
      const body = new T.Group(); g.add(body); parts.body = body;
      body.add(box(0.26, 0.08, 0.26, M.white));
      body.add(at(box(0.1, 0.04, 0.3, M.orange), 0, 0.05, 0));
      parts.rotors = [];
      for (let k = 0; k < 4; k++) {
        const a = k * Math.PI / 2 + Math.PI / 4, arm = box(0.32, 0.025, 0.04, M.dark); arm.rotation.y = -a; arm.position.set(Math.cos(a) * 0.16, 0, Math.sin(a) * 0.16); body.add(arm);
        const rotor = new T.Mesh(new T.CylinderGeometry(0.11, 0.11, 0.01, 14), new T.MeshBasicMaterial({ color: 0xcbd5e1, transparent: true, opacity: 0.35 }));
        rotor.position.set(Math.cos(a) * 0.3, 0.04, Math.sin(a) * 0.3); body.add(rotor); parts.rotors.push(rotor);
      }
      parts.cargo = at(box(0.16, 0.16, 0.16, M.res_eis), 0, -0.14, 0); body.add(parts.cargo);
      parts.light = at(new T.Mesh(new T.SphereGeometry(0.03, 6, 4), M.green.clone()), 0, -0.03, 0.14); body.add(parts.light);
    }
    if (kind === 'drill') {
      g.add(at(box(0.7, 0.12, 0.7, M.grey), 0, 0.06, 0));
      for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4; g.add(at(box(0.05, 1.0, 0.05, M.orange), Math.cos(a) * 0.22, 0.6, Math.sin(a) * 0.22)); }
      g.add(at(box(0.5, 0.06, 0.5, M.orange), 0, 1.1, 0));
      parts.bit = new T.Group(); g.add(parts.bit);
      parts.bit.add(at(cyl(0.05, 0.05, 0.7, M.metal, 8), 0, 0.6, 0));
      const cone = new T.Mesh(new T.ConeGeometry(0.1, 0.2, 8), M.metal); cone.rotation.x = Math.PI; parts.bit.add(at(cone, 0, 0.2, 0));
      parts.stack = new T.Group(); g.add(parts.stack); parts.stack.position.set(0.42, 0.12, 0);
    }
    if (kind === 'solar') {
      g.add(at(cyl(0.05, 0.07, 0.35, M.metal, 8), 0, 0.17, 0));
      parts.pivot = new T.Group(); parts.pivot.position.y = 0.36; g.add(parts.pivot);
      parts.panel = box(0.9, 0.03, 0.65, M.panel); parts.pivot.add(parts.panel);
      const frame = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(0.9, 0.035, 0.65)), new T.LineBasicMaterial({ color: 0x93c5fd, transparent: true, opacity: 0.5 })); parts.pivot.add(frame);
      parts.frame = frame;
    }
    if (kind === 'battery') {
      g.add(at(box(0.55, 0.4, 0.45, M.white), 0, 0.2, 0));
      g.add(at(box(0.57, 0.05, 0.47, M.orange), 0, 0.42, 0));
      parts.bar = at(box(0.05, 0.3, 0.02, M.green.clone()), -0.15, 0.2, 0.235); g.add(parts.bar);
      parts.barMax = 0.3;
    }
    if (kind === 'refinery') {
      g.add(at(box(0.8, 0.38, 0.55, M.grey), 0, 0.19, 0));
      g.add(at(box(0.82, 0.04, 0.57, M.orange), 0, 0.4, 0));
      g.add(at(cyl(0.07, 0.08, 0.5, M.metal, 8), 0.25, 0.65, 0.12));
      g.add(at(cyl(0.06, 0.07, 0.4, M.metal, 8), 0.05, 0.6, 0.12));
      parts.win = at(box(0.4, 0.1, 0.02, M.glow.clone()), -0.15, 0.22, 0.28); g.add(parts.win);
      g.add(at(cyl(0.12, 0.12, 0.3, M.white, 10), -0.25, 0.55, -0.1));
    }
    if (kind === 'habitat') {
      g.add(at(cyl(0.5, 0.52, 0.12, M.white, 20), 0, 0.06, 0));
      const dome = new T.Mesh(new T.SphereGeometry(0.47, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), M.glass); g.add(at(dome, 0, 0.12, 0));
      parts.inner = at(cyl(0.3, 0.3, 0.25, M.glow.clone(), 12), 0, 0.25, 0); g.add(parts.inner);
      g.add(at(box(0.18, 0.2, 0.25, M.white), 0.55, 0.1, 0));
    }
    if (kind === 'belt') {
      g.add(at(box(0.98, 0.06, 0.62, M.dark), 0, 0.03, 0));
      g.add(at(box(0.98, 0.09, 0.05, M.metal), 0, 0.05, 0.31)); g.add(at(box(0.98, 0.09, 0.05, M.metal), 0, 0.05, -0.31));
      parts.chev = [];
      for (let k = 0; k < 2; k++) {
        const sh = new T.Shape(); sh.moveTo(-0.08, -0.18); sh.lineTo(0.1, 0); sh.lineTo(-0.08, 0.18); sh.lineTo(-0.02, 0); sh.closePath();
        const m = new T.Mesh(new T.ShapeGeometry(sh), new T.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.8 }));
        m.rotation.x = -Math.PI / 2; m.position.y = 0.065; g.add(m); parts.chev.push(m);
      }
      parts.item = at(box(0.22, 0.22, 0.22, M.res_erz), 0, 0.18, 0); g.add(parts.item);
    }
    if (kind === 'sorter') {
      g.add(at(box(0.85, 0.22, 0.85, M.grey), 0, 0.11, 0));
      g.add(at(box(0.87, 0.04, 0.87, mat(0x0891b2, { emissive: 0x0891b2, emissiveIntensity: 0.4 })), 0, 0.23, 0));
      const sh = new T.Shape(); sh.moveTo(-0.25, -0.12); sh.lineTo(0.1, -0.12); sh.lineTo(0.1, -0.25); sh.lineTo(0.35, 0); sh.lineTo(0.1, 0.25); sh.lineTo(0.1, 0.12); sh.lineTo(-0.25, 0.12); sh.closePath();
      const ar = new T.Mesh(new T.ShapeGeometry(sh), new T.MeshBasicMaterial({ color: 0xe0f2fe })); ar.rotation.x = -Math.PI / 2; ar.position.y = 0.26; g.add(ar);
      parts.item = at(box(0.2, 0.2, 0.2, M.res_erz), 0, 0.38, 0); g.add(parts.item);
    }
    if (kind === 'electrolysis') {
      g.add(at(box(0.8, 0.12, 0.6, M.grey), 0, 0.06, 0));
      g.add(at(cyl(0.16, 0.16, 0.6, M.white, 12), -0.2, 0.42, 0));
      g.add(at(cyl(0.16, 0.16, 0.6, mat(0x38bdf8), 12), 0.2, 0.42, 0));
      g.add(at(box(0.4, 0.05, 0.05, M.metal), 0, 0.62, 0));
      parts.bub = at(new T.Mesh(new T.SphereGeometry(0.06, 8, 6), mat(0xa5f3fc, { emissive: 0xa5f3fc, emissiveIntensity: 0.8, transparent: true, opacity: 0.8 })), 0.2, 0.8, 0); g.add(parts.bub);
    }
    if (kind === 'greenhouse') {
      g.add(at(box(0.9, 0.06, 0.62, M.white), 0, 0.03, 0));
      const tun = new T.Mesh(new T.CylinderGeometry(0.3, 0.3, 0.86, 16, 1, false, 0, Math.PI), M.glass); tun.rotation.z = Math.PI / 2; tun.rotation.y = 0; tun.rotation.x = -Math.PI / 2;
      g.add(at(tun, 0, 0.06, 0));
      for (let k = 0; k < 5; k++) { const pl = new T.Mesh(new T.ConeGeometry(0.06, 0.18, 6), mat(0x65a30d)); pl.position.set(-0.32 + k * 0.16, 0.15, (k % 2) * 0.12 - 0.06); g.add(pl); }
      parts.lamp = at(box(0.7, 0.03, 0.05, mat(0xc084fc, { emissive: 0xc084fc, emissiveIntensity: 0 })), 0, 0.32, 0); g.add(parts.lamp);
    }
    if (kind === 'silo') {
      g.add(at(box(0.86, 0.08, 0.86, M.grey), 0, 0.04, 0));
      for (const [dx, dz] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]]) {
        g.add(at(cyl(0.17, 0.17, 0.7, M.white, 12), dx, 0.43, dz));
        g.add(at(new T.Mesh(new T.SphereGeometry(0.17, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), M.white), dx, 0.78, dz));
      }
      parts.level = at(box(0.05, 0.6, 0.05, M.green.clone()), 0.43, 0.38, 0); g.add(parts.level);
    }
    if (kind === 'lab') {
      g.add(at(box(0.8, 0.32, 0.6, M.white), 0, 0.16, 0));
      const dome = new T.Mesh(new T.SphereGeometry(0.22, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), M.glass); g.add(at(dome, 0.15, 0.32, 0));
      g.add(at(cyl(0.02, 0.02, 0.4, M.metal, 6), -0.25, 0.52, 0.1));
      parts.light = at(new T.Mesh(new T.SphereGeometry(0.05, 8, 6), mat(0x22d3ee, { emissive: 0x22d3ee, emissiveIntensity: 0 })), 0.15, 0.4, 0); g.add(parts.light);
    }
    if (kind === 'radio') {
      g.add(at(box(0.4, 0.08, 0.4, M.grey), 0, 0.04, 0));
      for (let k = 0; k < 3; k++) { const a = k * Math.PI * 2 / 3; const leg = box(0.03, 1.5, 0.03, M.metal); leg.position.set(Math.cos(a) * 0.1, 0.75, Math.sin(a) * 0.1); g.add(leg); }
      const dish = new T.Mesh(new T.ConeGeometry(0.2, 0.08, 14, 1, true), M.white); dish.rotation.x = Math.PI / 2.4; g.add(at(dish, 0, 1.35, 0.12));
      parts.light = at(new T.Mesh(new T.SphereGeometry(0.05, 8, 6), mat(0xef4444, { emissive: 0xef4444, emissiveIntensity: 1 })), 0, 1.55, 0); g.add(parts.light);
      parts.wave = new T.Mesh(new T.RingGeometry(0.3, 0.36, 32), new T.MeshBasicMaterial({ color: 0x2dd4bf, transparent: true, opacity: 0, side: T.DoubleSide, depthWrite: false }));
      parts.wave.rotation.x = -Math.PI / 2; parts.wave.position.y = 1.4; g.add(parts.wave);
    }
    if (kind === 'rtg') {
      g.add(at(cyl(0.22, 0.26, 0.5, M.dark, 10), 0, 0.25, 0));
      for (let k = 0; k < 8; k++) { const f = box(0.04, 0.42, 0.14, M.metal); const a = k * Math.PI / 4; f.position.set(Math.cos(a) * 0.27, 0.25, Math.sin(a) * 0.27); f.rotation.y = -a; g.add(f); }
      g.add(at(cyl(0.12, 0.12, 0.06, mat(0xfacc15, { emissive: 0xfacc15, emissiveIntensity: 0.6 }), 10), 0, 0.53, 0));
    }
    if (kind === 'rocket') {
      g.add(at(cyl(0.16, 0.22, 1.2, M.white, 12), 0, 0.6, 0));
      g.add(at(new T.Mesh(new T.ConeGeometry(0.16, 0.35, 12), M.orange), 0, 1.37, 0));
      for (let k = 0; k < 3; k++) { const f = box(0.04, 0.3, 0.2, M.orange); const a = k * Math.PI * 2 / 3; f.position.set(Math.cos(a) * 0.2, 0.15, Math.sin(a) * 0.2); f.rotation.y = -a; g.add(f); }
      parts.flame = at(new T.Mesh(new T.ConeGeometry(0.14, 0.6, 10), new T.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.85 })), 0, -0.3, 0); parts.flame.rotation.x = Math.PI; g.add(parts.flame);
    }
    // Schaden: Rauch
    parts.smoke = new T.Group(); parts.smoke.visible = false; g.add(parts.smoke);
    for (let k = 0; k < 3; k++) parts.smoke.add(new T.Mesh(new T.SphereGeometry(0.08, 6, 4), new T.MeshBasicMaterial({ color: 0x3f3f46, transparent: true, opacity: 0.6, depthWrite: false })));
    // unsichtbarer Trefferkörper für die Auswahl (so groß wie das Feld)
    const HB = { drone: [0.8, 0.6, 0.8], belt: [0.98, 0.35, 0.98], radio: [0.7, 1.6, 0.7], drill: [0.9, 1.2, 0.9] };
    const hb = HB[kind] || [0.95, 0.9, 0.95];
    parts.hit = new T.Mesh(new T.BoxGeometry(hb[0], hb[1], hb[2]), new T.MeshBasicMaterial({ visible: false }));
    parts.hit.position.y = hb[1] / 2;
    (kind === 'drone' ? parts.body : g).add(parts.hit);
    if (kind === 'drone') parts.hit.position.y = -0.1;
    // Baugerüst
    parts.scaffold = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(0.85, 0.9, 0.85)), new T.LineBasicMaterial({ color: 0xfbbf24 }));
    parts.scaffold.position.y = 0.45; parts.scaffold.visible = false; g.add(parts.scaffold);
    g.userData.parts = parts;
    return g;
  }
  C.model = model;

  /* ---------- Ansicht ---------- */
  class View {
    constructor(canvas, col) {
      this.canvas = canvas;
      this.renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
      const touch = global.matchMedia && global.matchMedia('(pointer: coarse)').matches;
      this.renderer.setPixelRatio(Math.min(global.devicePixelRatio || 1, touch ? 1.5 : 2));
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = T.PCFSoftShadowMap;
      this.scene = new T.Scene();
      this.scene.fog = new T.Fog(0x2a1408, 50, 140);
      this.camera = new T.OrthographicCamera(-10, 10, 10, -10, -100, 200);
      this.yaw = Math.PI / 4; this.yawTarget = this.yaw; this.pitch = 0.62; this.zoom = 5.5;
      this.target = new T.Vector3();
      this.hemi = new T.HemisphereLight(0xffe4c4, 0x3b1d0e, 0.6); this.scene.add(this.hemi);
      this.sun = new T.DirectionalLight(0xfff1e0, 1.6);
      this.sun.castShadow = true; this.sun.shadow.mapSize.set(touch ? 1024 : 2048, touch ? 1024 : 2048);
      const sc = this.sun.shadow.camera; sc.left = -24; sc.right = 24; sc.top = 24; sc.bottom = -24; sc.near = 1; sc.far = 80;
      this.sun.shadow.bias = -0.0015; this.sun.shadow.normalBias = 0.04;
      this.scene.add(this.sun); this.scene.add(this.sun.target);
      this.meshes = new Map();
      this.pickables = [];
      this.raycaster = new T.Raycaster();
      this.setColony(col);
      this.initDust();
      this.ring = new T.Mesh(new T.RingGeometry(0.55, 0.65, 32), M.ring); this.ring.rotation.x = -Math.PI / 2; this.ring.visible = false; this.scene.add(this.ring);
      this.hover = new T.Mesh(new T.PlaneGeometry(0.96, 0.96), new T.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.25, depthWrite: false }));
      this.hover.rotation.x = -Math.PI / 2; this.hover.visible = false; this.scene.add(this.hover);
      this.ghost = null;
      this.time = 0;
      this.initControls();
    }

    setColony(col) {
      this.col = col;
      for (const [, g] of this.meshes) this.scene.remove(g);
      this.meshes.clear();
      if (this.terrain) { this.scene.remove(this.terrain); this.scene.remove(this.deposits); this.scene.remove(this.rocks); }
      this.buildTerrain();
      const b = col.base();
      this.target.set(b.x, this.heightAt(b.x, b.y), b.y);
    }

    heightAt(x, y) {
      const col = this.col, N = col.size;
      const h = (i, j) => { i = Math.max(0, Math.min(N - 1, i)); j = Math.max(0, Math.min(N - 1, j)); return col.map.tiles[j * N + i].h; };
      const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
      const v = (h(ix, iy) * (1 - fx) + h(ix + 1, iy) * fx) * (1 - fy) + (h(ix, iy + 1) * (1 - fx) + h(ix + 1, iy + 1) * fx) * fy;
      return v * HS;
    }
    cornerH(cx, cy) {   // Ecke zwischen Feldern: Mittel der vier Nachbarfelder (wie im Geländenetz)
      let h = 0, n = 0;
      for (const a of [cx - 1, cx]) for (const b of [cy - 1, cy]) { const t = this.col.tileAt(a, b); if (t) { h += t.h; n++; } }
      return n ? h / n : 0;
    }
    tileHeight(x, y) {
      x = Math.round(x); y = Math.round(y);
      const t = this.col.tileAt(x, y); if (!t) return 0;
      return Math.max(this.cornerH(x, y), this.cornerH(x + 1, y), this.cornerH(x, y + 1), this.cornerH(x + 1, y + 1)) * HS;
    }

    buildTerrain() {
      const col = this.col, N = col.size;
      // Gitter mit Ecken zwischen den Feldern
      const geo = new T.PlaneGeometry(N, N, N, N);
      geo.rotateX(-Math.PI / 2);
      geo.translate(N / 2 - 0.5, 0, N / 2 - 0.5);
      const pos = geo.attributes.position, colors = [];
      const cA = new T.Color(0xd2601a), cB = new T.Color(0xa8441a), cR = new T.Color(0x4a1c0b), cD = new T.Color(0x6b2a10), cEdge = new T.Color(0x7a3412), tmp = new T.Color();
      const EDGE_H = 0.35 * HS;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), z = pos.getZ(i);
        // Ecke: Mittel der vier Nachbarfelder
        const xs = [Math.floor(x), Math.ceil(x)], zs = [Math.floor(z), Math.ceil(z)];
        let h = 0, n = 0, rock = 0;
        for (const a of xs) for (const b of zs) { const t = col.tileAt(a, b); if (t) { h += t.h; n++; if (t.type === 'rock') rock++; } }
        h = n ? h / n : 0;
        pos.setY(i, h * HS);
        const noise = (Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1;
        tmp.copy(cA).lerp(cB, Math.abs(noise) * 0.6).lerp(cD, Math.max(0, 0.5 - h) * 0.8);
        if (rock) tmp.lerp(cR, rock / 4 * 0.8);
        // Rand weich in den Boden außen übergehen lassen
        const edge = Math.min(x + 0.5, z + 0.5, N - 0.5 - x, N - 0.5 - z);
        if (edge < 5) { const k = 1 - edge / 5; tmp.lerp(cEdge, k * 0.85); pos.setY(i, pos.getY(i) * (1 - k) + EDGE_H * k); }
        colors.push(tmp.r, tmp.g, tmp.b);
      }
      this.baseColors = Float32Array.from(colors);
      geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
      geo.computeVertexNormals();
      this.terrain = new T.Mesh(geo, new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 }));
      this.terrain.receiveShadow = true; this.terrain.castShadow = true;
      this.scene.add(this.terrain);
      // weite Ebene um die Karte – kein harter Rand
      if (!this.outer) {
        this.outer = new T.Mesh(new T.PlaneGeometry(600, 600), new T.MeshStandardMaterial({ color: 0x7a3412, roughness: 1 }));
        this.outer.rotation.x = -Math.PI / 2; this.outer.receiveShadow = true; this.scene.add(this.outer);
      }
      this.outer.position.set(N / 2, 0.35 * HS - 0.02, N / 2);
      this.fogVersion = -1;
      // Felsen
      this.rocks = new T.Group();
      const rockGeo = new T.DodecahedronGeometry(0.35, 0);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const t = col.map.tiles[y * N + x];
        if (t.type !== 'rock') continue;
        const r = new T.Mesh(rockGeo, M.rock); r.castShadow = true; r.receiveShadow = true;
        const s = 0.6 + ((x * 7 + y * 13) % 5) / 6;
        r.scale.set(s, s * 0.8, s); r.rotation.set(x, y, x + y);
        r.position.set(x, this.tileHeight(x, y) - 0.05, y); r.userData.tile = { x, y }; this.rocks.add(r);
      }
      this.scene.add(this.rocks);
      // Vorkommen
      this.deposits = new T.Group(); this.depMeshes = [];
      const geos = { eis: new T.OctahedronGeometry(0.16, 0), erz: new T.DodecahedronGeometry(0.15, 0), silizium: new T.ConeGeometry(0.08, 0.38, 5) };
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const t = col.map.tiles[y * N + x];
        if (!t.dep) continue;
        const grp = new T.Group(); grp.position.set(x, this.tileHeight(x, y), y);
        for (let k = 0; k < 4; k++) {
          const m = new T.Mesh(geos[t.dep], M[t.dep === 'eis' ? 'ice' : t.dep]); m.castShadow = true;
          const a = k * 1.7 + x, r = 0.12 + (k % 2) * 0.16;
          m.position.set(Math.cos(a) * r, 0.1 + (t.dep === 'silizium' ? 0.1 : 0), Math.sin(a) * r);
          m.rotation.set(a, a * 2, k * 0.5);
          grp.add(m);
        }
        const DCOL = { eis: 0x0ea5e9, erz: 0xf59e0b, silizium: 0x7c3aed };
        const disc = new T.Mesh(new T.RingGeometry(0.3, 0.46, 16), new T.MeshBasicMaterial({ color: DCOL[t.dep], transparent: true, opacity: 0.55, depthWrite: false }));
        disc.rotation.x = -Math.PI / 2; disc.position.y = 0.04; disc.userData.ring = true; grp.add(disc);
        grp.userData = { tile: t, last: -1, x, y };
        this.deposits.add(grp); this.depMeshes.push(grp);
      }
      this.scene.add(this.deposits);
    }

    initDust() {
      const n = 1500, geo = new T.BufferGeometry(), p = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { p[i * 3] = (Math.random() - 0.5) * 40; p[i * 3 + 1] = Math.random() * 6; p[i * 3 + 2] = (Math.random() - 0.5) * 40; }
      geo.setAttribute('position', new T.BufferAttribute(p, 3));
      this.dust = new T.Points(geo, new T.PointsMaterial({ color: 0xf0a060, size: 0.22, transparent: true, opacity: 0, depthWrite: false }));
      this.scene.add(this.dust);
    }

    /* --- Steuerung --- */
    initControls() {
      const cv = this.canvas, ptrs = new Map();
      let last = null, downAt = null, moved = 0, pinch = null;
      cv.addEventListener('contextmenu', e => e.preventDefault());
      cv.addEventListener('pointerdown', e => {
        cv.setPointerCapture(e.pointerId);
        ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, b: e.button });
        if (ptrs.size === 1) { last = { x: e.clientX, y: e.clientY }; downAt = performance.now(); moved = 0; }
        if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), ang: Math.atan2(b.y - a.y, b.x - a.x), zoom: this.zoom, yaw: this.yawTarget }; moved = 99; }
      });
      cv.addEventListener('pointermove', e => {
        const p = ptrs.get(e.pointerId);
        if (!p) { this.onHover && this.onHover(e.clientX, e.clientY); return; }
        p.x = e.clientX; p.y = e.clientY;
        if (ptrs.size === 2 && pinch) {
          const [a, b] = [...ptrs.values()];
          const d = Math.hypot(a.x - b.x, a.y - b.y), ang = Math.atan2(b.y - a.y, b.x - a.x);
          this.zoom = Math.max(3, Math.min(30, pinch.zoom * pinch.d / Math.max(20, d)));
          this.yawTarget = pinch.yaw - (ang - pinch.ang); this.yaw = this.yawTarget;
          return;
        }
        if (ptrs.size !== 1 || !last) return;
        const dx = e.clientX - last.x, dy = e.clientY - last.y;
        moved += Math.abs(dx) + Math.abs(dy);
        last = { x: e.clientX, y: e.clientY };
        if (p.b === 2) { this.yawTarget -= dx * 0.008; this.yaw = this.yawTarget; return; }
        if (moved > 6) this.pan(dx, dy);
        this.onHover && this.onHover(e.clientX, e.clientY);
      });
      const up = e => {
        const pp = ptrs.get(e.pointerId), was = !!pp;
        ptrs.delete(e.pointerId);
        if (ptrs.size < 2) pinch = null;
        const click = was && ptrs.size === 0 && moved <= 6 && performance.now() - downAt < 500;
        // Rechtsklick: Bauen/Auswahl abbrechen – nie bauen
        if (click && pp.b === 2) { if (this.onCancel) this.onCancel(); }
        else if (click && this.onTap) this.onTap(e.clientX, e.clientY);
        if (ptrs.size === 0) last = null;
      };
      cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
      cv.addEventListener('wheel', e => { e.preventDefault(); this.zoom = Math.max(3, Math.min(30, this.zoom * (e.deltaY > 0 ? 1.12 : 0.89))); }, { passive: false });
    }
    rotate(dir) { this.yawTarget += dir * Math.PI / 2; }
    pan(dx, dy) {
      const r = this.canvas.getBoundingClientRect();
      const s = (2 * this.zoom) / r.height, m = this.camera.matrixWorld.elements;
      const right = new T.Vector3(m[0], 0, m[2]).normalize(), up = new T.Vector3(m[4], 0, m[6]).normalize();
      this.target.addScaledVector(right, -dx * s);
      this.target.addScaledVector(up, dy * s / Math.sin(this.pitch));
      const N = this.col.size;
      this.target.x = Math.max(0, Math.min(N - 1, this.target.x)); this.target.z = Math.max(0, Math.min(N - 1, this.target.z));
    }
    // Ziel so setzen, dass (x, y) bei shift = Anteil der Breite links von der Mitte erscheint (Platz für das Panel)
    focus(x, y, shift) {
      this.target.x = x; this.target.z = y;
      if (shift) {
        const m = this.camera.matrixWorld.elements, right = new T.Vector3(m[0], 0, m[2]).normalize();
        const halfW = this.zoom * (this._w / this._h);
        this.target.addScaledVector(right, halfW * shift * 2);
      }
    }

    /* --- Auswahl --- */
    ndc(cx, cy) { const r = this.canvas.getBoundingClientRect(); return new T.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1); }
    pick(cx, cy, current) {
      this.raycaster.setFromCamera(this.ndc(cx, cy), this.camera);
      const hits = [...this.meshes.values()].map(g => g.userData.parts.hit).filter(Boolean);
      // alle getroffenen Objekte (vorne zuerst); Drohnen haben Vorrang, weil sie klein sind und über Gebäuden schweben
      const ids = [];
      for (const h of this.raycaster.intersectObjects(hits, false)) {
        let o = h.object; while (o && o.userData.id == null) o = o.parent;
        if (o && !ids.includes(o.userData.id)) ids.push(o.userData.id);
      }
      if (ids.length) {
        const isDrone = id => { const e = this.col.get(id); return e && e.kind === 'drone'; };
        ids.sort((a, b) => isDrone(b) - isDrone(a));
        // erneuter Klick auf dieselbe Stelle wählt das Objekt dahinter
        const i = ids.indexOf(current);
        return { entity: i >= 0 ? ids[(i + 1) % ids.length] : ids[0] };
      }
      const th = this.raycaster.intersectObject(this.terrain)[0];
      if (th) return { tile: { x: Math.round(th.point.x), y: Math.round(th.point.z) } };
      return null;
    }
    screenPos(x, y, h) {
      const v = new T.Vector3(x, this.heightAt(x, y) + (h || 1), y).project(this.camera);
      const r = this.canvas.getBoundingClientRect();
      return { x: (v.x + 1) / 2 * r.width, y: (1 - v.y) / 2 * r.height, vis: v.z < 1 && v.x > -1.1 && v.x < 1.1 && v.y > -1.1 && v.y < 1.1 };
    }
    setGhost(kind, tile, ok, dir) {
      if (this.ghost && this.ghost.userData.kind !== kind) { this.scene.remove(this.ghost); this.ghost = null; }
      if (!kind || !tile) { if (this.ghost) this.ghost.visible = false; return; }
      if (!this.ghost) {
        this.ghost = model(kind); this.ghost.userData.kind = kind;
        this.ghost.traverse(o => { if (o.isMesh) { o.castShadow = false; o.userData.ghost = true; } });
        this.ghost.userData.parts.scaffold.visible = false;
        this.scene.add(this.ghost);
      }
      this.ghost.visible = true;
      this.ghost.traverse(o => { if (o.isMesh) o.material = ok ? M.ghostOk : M.ghostBad; });
      this.ghost.position.set(tile.x, this.tileHeight(tile.x, tile.y), tile.y);
      this.ghost.rotation.y = -(dir || 0) * Math.PI / 2;
      if (this.ghost.userData.parts.item) this.ghost.userData.parts.item.visible = false;
      if (this.ghost.userData.parts.flame) this.ghost.userData.parts.flame.visible = false;
    }
    /* --- Effekte: Meteoriteneinschlag, Nachschubrakete --- */
    impact(x, y) {
      const h = this.tileHeight(x, y);
      const streak = new T.Mesh(new T.CylinderGeometry(0.03, 0.12, 3, 6), new T.MeshBasicMaterial({ color: 0xfde68a, transparent: true, opacity: 0.9 }));
      streak.rotation.z = 0.6;
      const flash = new T.Mesh(new T.SphereGeometry(0.4, 12, 8), new T.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.9 }));
      flash.position.set(x, h + 0.2, y); flash.visible = false;
      const crater = new T.Mesh(new T.CircleGeometry(0.45, 14), new T.MeshBasicMaterial({ color: 0x1c0a04, transparent: true, opacity: 0.7, depthWrite: false }));
      crater.rotation.x = -Math.PI / 2; crater.position.set(x, h + 0.04, y); crater.visible = false;
      this.scene.add(streak); this.scene.add(flash); this.scene.add(crater);
      (this.fx = this.fx || []).push({ t: 0, x, y, h, streak, flash, crater, type: 'impact' });
    }
    supply(x, y) {
      const r = model('rocket');
      r.userData.parts.scaffold.visible = false;
      this.scene.add(r);
      (this.fx = this.fx || []).push({ t: 0, x: x - 2.5, y: y - 2.5, h: this.tileHeight(x - 2, y - 2), rocket: r, type: 'supply' });
    }
    updateFx(dt) {
      if (!this.fx) return;
      for (const f of this.fx) {
        f.t += dt;
        if (f.type === 'impact') {
          const k = Math.min(1, f.t / 0.6);
          f.streak.position.set(f.x + (1 - k) * 4, f.h + (1 - k) * 7, f.y);
          f.streak.visible = k < 1;
          if (k >= 1) {
            f.flash.visible = f.t < 1.3; f.crater.visible = true;
            const q = (f.t - 0.6) / 0.7; f.flash.scale.setScalar(1 + q * 2); f.flash.material.opacity = Math.max(0, 0.9 * (1 - q));
            f.crater.material.opacity = Math.max(0, 0.7 * (1 - (f.t - 1.3) / 20));
          }
          if (f.t > 22) { this.scene.remove(f.streak); this.scene.remove(f.flash); this.scene.remove(f.crater); f.dead = true; }
        }
        if (f.type === 'supply') {
          const t = f.t; let alt;
          if (t < 3) alt = 12 * Math.pow(1 - t / 3, 2); else if (t < 6) alt = 0; else alt = Math.pow((t - 6) / 2.5, 2) * 12;
          f.rocket.position.set(f.x, f.h + alt, f.y);
          f.rocket.userData.parts.flame.visible = t < 3 || t > 6;
          f.rocket.userData.parts.flame.scale.y = 0.8 + Math.random() * 0.4;
          if (t > 9) { this.scene.remove(f.rocket); f.dead = true; }
        }
      }
      this.fx = this.fx.filter(f => !f.dead);
    }
    setHover(tile) { if (!tile) { this.hover.visible = false; return; } this.hover.visible = true; this.hover.position.set(tile.x, this.tileHeight(tile.x, tile.y) + 0.05, tile.y); }

    /* --- Zeichnen --- */
    resize() {
      const r = this.canvas.getBoundingClientRect();
      const w = Math.max(1, r.width), h = Math.max(1, r.height);
      if (this._w === w && this._h === h) return;
      this._w = w; this._h = h;
      this.renderer.setSize(w, h, false);
    }
    syncEntities(selectedId) {
      const col = this.col, seen = new Set();
      for (const e of col.entities) {
        seen.add(e.id);
        let g = this.meshes.get(e.id);
        if (!g) {
          g = model(e.kind); g.userData.id = e.id; this.meshes.set(e.id, g); this.scene.add(g);
          g.userData.vx = e.x; g.userData.vy = e.y;
        }
        const P = g.userData.parts, u = g.userData;
        // weiche Bewegung
        u.vx += (e.x - u.vx) * 0.25; u.vy += (e.y - u.vy) * 0.25;
        if (Math.hypot(e.x - u.vx, e.y - u.vy) > 3) { u.vx = e.x; u.vy = e.y; }
        const gh = e.kind === 'drone' ? this.heightAt(u.vx, u.vy) : this.tileHeight(e.x, e.y);
        g.position.set(u.vx, gh, u.vy);
        P.scaffold.visible = !!e.building;
        if (e.building) { const k = 1 - e.building / 30; g.children.forEach(ch => { if (ch !== P.scaffold) ch.scale.y = Math.max(0.05, k); }); }
        else if (u.wasBuilding !== false) { g.children.forEach(ch => { ch.scale.y = 1; }); }
        u.wasBuilding = !!e.building;
        const t = this.time;
        if (e.kind === 'drone') {
          const flying = e.action && e.action.type === 'c_fly' && e.busy > 0;
          const alt = e.crashed ? 0.08 : flying ? 0.9 : (e.action && (e.action.type === 'c_mine') ? 0.35 : 0.55);
          u.alt = (u.alt == null ? alt : u.alt + (alt - u.alt) * 0.08);
          P.body.position.y = u.alt + (e.crashed ? 0 : Math.sin(t * 3 + e.id) * 0.03);
          P.body.rotation.y = -(e.heading || 0);
          P.body.rotation.z = e.crashed ? 0.5 : 0;
          if (!e.crashed) P.rotors.forEach((r, i) => { r.rotation.y += 0.9 + i * 0.05; });
          P.cargo.visible = !!e.cargo;
          if (e.cargo) { P.cargo.material = M['res_' + e.cargo.res]; const s = 0.6 + e.cargo.n * 0.1; P.cargo.scale.set(s, s, s); }
          P.light.material.color.set(e.error ? 0xef4444 : e.battery < 25 ? 0xfbbf24 : 0x22c55e);
          P.light.material.emissive.copy(P.light.material.color);
        }
        if (e.kind === 'drill') {
          const on = e.action && e.action.type === 'c_drill' && e.busy > 0 && !e.noPower;
          if (on) P.bit.rotation.y += 0.4;
          P.bit.position.y = on ? -0.08 + Math.sin(t * 10) * 0.03 : 0;
          if (P.stack.userData.n !== e.buffer) {
            P.stack.clear(); P.stack.userData.n = e.buffer;
            for (let k = 0; k < e.buffer; k++) P.stack.add(at(box(0.1, 0.07, 0.1, M['res_' + (e.res || 'erz')]), 0, 0.04 + k * 0.075, 0));
          }
        }
        if (e.kind === 'solar') {
          const open = e.open;
          // Feld zur Sonne kippen, eingeklappt flach und klein
          const sunTilt = 0.55;
          P.pivot.rotation.z += ((open ? sunTilt : 0) - P.pivot.rotation.z) * 0.12;
          const sc = open ? 1 : 0.45;
          P.pivot.scale.x += (sc - P.pivot.scale.x) * 0.12; P.pivot.scale.z += (sc - P.pivot.scale.z) * 0.12;
          P.panel.material = e.hp <= 0 ? M.panelBroken : M.panel;
        }
        if (e.kind === 'battery') { const k = col.grid.stored / col.grid.cap; P.bar.scale.y = Math.max(0.05, k); P.bar.position.y = 0.05 + 0.15 * k; }
        if (e.kind === 'refinery') { const on = e.action && e.action.type === 'c_process' && e.busy > 0 && e.recipe; P.win.material.emissiveIntensity = on ? 1.2 + Math.sin(t * 6) * 0.3 : 0.05; }
        if (e.kind === 'habitat') {
          const k = Math.max(0, Math.min(1, (e.temp + 10) / 40));
          P.inner.material.color.setRGB(0.3 + 0.7 * k, 0.4 + 0.3 * k, 1 - 0.7 * k);
          P.inner.material.emissive.copy(P.inner.material.color);
          P.inner.material.emissiveIntensity = col.isNight() ? 0.9 : 0.25;
        }
        if (e.kind === 'base') P.light.material.emissiveIntensity = (Math.sin(t * 4) > 0.6) ? 2 : 0.2;
        if (e.kind === 'belt' || e.kind === 'sorter') {
          g.rotation.y = -(e.dir || 0) * Math.PI / 2;
          P.item.visible = !!e.item;
          if (e.item) { P.item.material = M['res_' + e.item.res]; if (e.kind === 'belt') P.item.position.x = Math.min(1, e.item.p) - 0.5; }
          if (P.chev) P.chev.forEach((c, i) => { c.position.x = ((t * 0.6 + i * 0.5) % 1) - 0.5; });
        }
        if (e.kind === 'electrolysis') { const on = e.action && e.action.type === 'c_split' && e.busy > 0 && e.need; P.bub.visible = !!on; if (on) P.bub.position.y = 0.75 + ((t * 0.8) % 1) * 0.4; }
        if (e.kind === 'greenhouse') P.lamp.material.emissiveIntensity = e.lamp ? 1.5 : 0;
        if (e.kind === 'silo') { const k = Math.max(0.05, C.siloTotal(e) / C.SILO_CAP); P.level.scale.y = k; P.level.position.y = 0.08 + 0.3 * k; }
                if (e.kind === 'lab') P.light.material.emissiveIntensity = e.researching ? 1 + Math.sin(t * 6) * 0.5 : 0;
        if (e.kind === 'radio') { P.light.material.emissiveIntensity = Math.sin(t * 3) > 0.5 ? 1.5 : 0.1; const k = this.col.lastSignal != null ? (this.col.tick - this.col.lastSignal) / 6 : 9; P.wave.material.opacity = k < 1 ? 0.8 * (1 - k) : 0; P.wave.scale.setScalar(1 + Math.max(0, Math.min(1, k)) * 4); }
        // Schaden
        const dmg = e.hp < 50 && e.kind !== 'drone' && e.kind !== 'belt';
        P.smoke.visible = dmg;
        if (dmg) P.smoke.children.forEach((m, i) => { const k = ((t * 0.5 + i / 3) % 1); m.position.set(0.1 * Math.sin(i * 2 + t), 0.6 + k * 0.9, 0.1 * Math.cos(i * 3)); m.scale.setScalar(0.6 + k * 1.6); m.material.opacity = 0.6 * (1 - k); m.material.color.set(e.hp <= 0 ? 0x18181b : 0x52525b); });
      }
      for (const [id, g] of this.meshes) if (!seen.has(id)) { this.scene.remove(g); this.meshes.delete(id); }
      // Auswahlring
      const sel = selectedId != null ? col.get(selectedId) : null;
      if (sel) {
        const g = this.meshes.get(sel.id);
        this.ring.visible = true; this.ring.material = sel.error ? M.errRing : M.ring;
        this.ring.position.set(g.position.x, g.position.y + 0.04, g.position.z);
        const s = 1 + Math.sin(this.time * 4) * 0.05; this.ring.scale.set(s, s, s);
      } else this.ring.visible = false;
      // Unerforschtes abdunkeln
      if (col.exploredVersion !== this.fogVersion) {
        this.fogVersion = col.exploredVersion;
        const pos = this.terrain.geometry.attributes.position, colA = this.terrain.geometry.attributes.color, N = col.size;
        for (let i = 0; i < pos.count; i++) {
          const x = pos.getX(i), z = pos.getZ(i);
          let seen = 0;
          for (const a of [Math.floor(x), Math.ceil(x)]) for (const b of [Math.floor(z), Math.ceil(z)]) if (col.isExplored(a, b)) seen++;
          const k = seen ? 1 : 0.16;
          colA.setXYZ(i, this.baseColors[i * 3] * k, this.baseColors[i * 3 + 1] * k, this.baseColors[i * 3 + 2] * k * (seen ? 1 : 1.6));
        }
        colA.needsUpdate = true;
        for (const r of this.rocks.children) r.visible = col.isExplored(r.userData.tile.x, r.userData.tile.y);
        for (const d of this.depMeshes) d.userData.last = -1;
      }
      // Vorkommen schrumpfen
      for (const d of this.depMeshes) {
        const t = d.userData.tile;
        if (t.amount === d.userData.last) continue;
        if (!col.isExplored(d.userData.x, d.userData.y)) { d.visible = false; d.userData.last = t.amount; continue; }
        d.userData.last = t.amount;
        const k = t.amount <= 0 ? 0 : 0.45 + Math.min(1, t.amount / 200) * 0.65;
        d.visible = t.amount > 0;
        d.children.forEach((m, i) => { if (!m.userData.ring) m.scale.setScalar(1.3 * k * (i < Math.ceil(t.amount / 60) ? 1 : 0.4)); });
      }
    }
    render(dt, selectedId) {
      this.time += dt;
      this.resize();
      const col = this.col;
      // Kamera
      this.yaw += (this.yawTarget - this.yaw) * 0.15;
      const aspect = this._w / this._h, z = this.zoom;
      Object.assign(this.camera, { left: -z * aspect, right: z * aspect, top: z, bottom: -z });
      this.camera.updateProjectionMatrix();
      const ty = this.heightAt(this.target.x, this.target.z);
      this.target.y += (ty - this.target.y) * 0.2;
      const R = 40;
      this.camera.position.set(this.target.x + Math.cos(this.yaw) * Math.cos(this.pitch) * R, this.target.y + Math.sin(this.pitch) * R, this.target.z + Math.sin(this.yaw) * Math.cos(this.pitch) * R);
      this.camera.lookAt(this.target);
      // Licht: Sonnenstand nach Tageszeit
      const ph = col.phase, light = col.daylight(), storm = col.stormActive();
      const ang = (ph - 0.2) / 0.6 * Math.PI;   // 0 = Aufgang, π = Untergang
      const sx = Math.cos(ang) * 25, sy = Math.max(2, Math.sin(ang) * 25);
      this.sun.position.set(this.target.x + sx, this.target.y + sy, this.target.z + 8);
      this.sun.target.position.copy(this.target);
      const stormK = this.stormK = (this.stormK || 0) + ((storm ? 1 : 0) - (this.stormK || 0)) * 0.02;
      this.sun.intensity = 1.8 * light * (1 - 0.75 * stormK);
      this.sun.color.setHSL(0.08, 0.6, 0.55 + 0.3 * light);
      this.hemi.intensity = 1.0 - 0.1 * light;
      this.hemi.color.setHSL(0.07 + 0.55 * (1 - Math.min(1, light * 4)) * 0, 0.35 + 0.15 * light, 0.42 + 0.2 * light).lerp(new T.Color(0x6b7fb8), (1 - Math.min(1, light * 4)) * 0.6);
      const sky = new T.Color().setHSL(light > 0.02 ? 0.06 : 0.65, 0.5 - 0.2 * stormK, 0.04 + 0.22 * light).lerp(new T.Color(0x7c4a22), stormK * 0.6);
      this.scene.background = sky;
      this.scene.fog.color.copy(sky);
      this.scene.fog.near = 60 - stormK * 55; this.scene.fog.far = 160 - stormK * 140;
      // Staub
      this.dust.material.opacity = 0.7 * stormK;
      this.dust.visible = stormK > 0.02;
      if (this.dust.visible) {
        const p = this.dust.geometry.attributes.position;
        for (let i = 0; i < p.count; i++) {
          let x = p.getX(i) + 0.35, zz = p.getZ(i) + 0.12;
          if (x > 20) x -= 40; if (zz > 20) zz -= 40;
          p.setX(i, x); p.setZ(i, zz);
        }
        p.needsUpdate = true;
        this.dust.position.set(this.target.x, this.target.y, this.target.z);
      }
      this.syncEntities(selectedId);
      this.updateFx(dt);
      this.renderer.render(this.scene, this.camera);
    }
  }
  C.View = View;
})(typeof window !== 'undefined' ? window : globalThis);
