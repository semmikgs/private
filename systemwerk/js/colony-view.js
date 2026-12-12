/* Systemwerk – Mars-Kolonie: isometrische 3D-Ansicht (Three.js)
 * Kamera schräg von oben (orthografisch), ziehen = verschieben, Mausrad/zwei Finger = zoomen, drehen in 90°-Schritten
 * oder mit zwei Fingern / rechter Maustaste. Alle Modelle sind aus Grundformen gebaut.
 */
(function (global) {
  'use strict';
  const SW = global.SW, C = SW.Colony, T = global.THREE;
  const HS = 3.2;   // Höhenfaktor
  const HX = C.HEX;
  const EDGE_H = 0.35 * 3.2;
  const W = (x, y) => ({ x: HX.wx(x, y), z: HX.wz(x, y) });
  const HEXR = 1 / Math.sqrt(3);   // Eckradius eines Feldes (Abstand der Mitten = 1)
  const dirAngle = d => d * Math.PI / 3;   // 0 = Ost, im Uhrzeigersinn (z nach Süden)
  // flaches Sechseck (Spitze oben) als Geometrie, z. B. für Markierungen
  function hexShapeGeo(r, inner) {
    const sh = new T.Shape();
    for (let k = 0; k < 6; k++) { const a = Math.PI / 6 + k * Math.PI / 3; const px = Math.cos(a) * r, py = Math.sin(a) * r; k ? sh.lineTo(px, py) : sh.moveTo(px, py); }
    sh.closePath();
    if (inner) { const hole = new T.Path(); for (let k = 0; k < 6; k++) { const a = Math.PI / 6 + k * Math.PI / 3; const px = Math.cos(a) * inner, py = Math.sin(a) * inner; k ? hole.lineTo(px, py) : hole.moveTo(px, py); } hole.closePath(); sh.holes.push(hole); }
    return new T.ShapeGeometry(sh);
  }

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
      wood: mat(0xb7791f, { roughness: 0.8 }), mechBody: mat(0xd6d3d1, { roughness: 0.45, metalness: 0.35 }), mechAccent: mat(0x0f766e, { roughness: 0.5, metalness: 0.3 }),
      ring: new T.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.9 }), errRing: new T.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.9 })
    });
    for (const r in C.RES) M['res_' + r] = mat(new T.Color(C.RES[r].color).getHex(), { emissive: new T.Color(C.RES[r].color).getHex(), emissiveIntensity: 0.25 });
  }
  const box = (w, h, d, m) => { const o = new T.Mesh(new T.BoxGeometry(w, h, d), m); o.castShadow = true; o.receiveShadow = true; return o; };
  const cyl = (rt, rb, h, m, seg) => { const o = new T.Mesh(new T.CylinderGeometry(rt, rb, h, seg || 12), m); o.castShadow = true; o.receiveShadow = true; return o; };
  const at = (o, x, y, z) => { o.position.set(x, y, z); return o; };

  // Kiste mit farbigem Band für die Ressource
  function crate(res, s) {
    const c = new T.Group();
    c.add(box(s, s, s, M.wood));
    c.add(box(s * 1.02, s * 0.25, s * 1.02, M['res_' + res] || M.orange));
    return c;
  }
  // n Kisten (je 5 Teile eine Kiste) zu einem Stapel ordnen
  function fillCrates(grp, res, n, s, cols, rows) {
    const key = res + ':' + n; if (grp.userData.key === key) return; grp.userData.key = key;
    grp.clear();
    for (let i = 0; i < n; i++) {
      const lay = Math.floor(i / (cols * rows)), j = i % (cols * rows), cx = j % cols, cz = Math.floor(j / cols);
      grp.add(at(crate(res, s), (cx - (cols - 1) / 2) * s * 1.1, s / 2 + lay * s * 1.02, (cz - (rows - 1) / 2) * s * 1.1));
    }
  }

  /* ---------- Förderband: Verlauf durch das Sechseck ----------
     Das Band läuft von der Mitte der Eingangskante über die Feldmitte zur Mitte der Ausgangskante.
     Gerade (gegenüberliegende Kanten), sanfter Bogen (60°) oder enger Bogen (120°). */
  const BELT_H = 0.42;
  const edgeMid = k => ({ x: Math.cos(k * Math.PI / 3) * 0.5, z: Math.sin(k * Math.PI / 3) * 0.5 });
  function beltCurve(inK, outK, n) {
    const a = edgeMid(inK), b = edgeMid(outK), pts = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, u = 1 - t;   // quadratische Bézierkurve mit der Feldmitte als Kontrollpunkt
      pts.push({ x: u * u * a.x + t * t * b.x, z: u * u * a.z + t * t * b.z });
    }
    return pts;
  }
  const curveAt = (pts, t) => {
    const f = Math.max(0, Math.min(1, t)) * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(f)), k = f - i;
    const p = pts[i], q = pts[i + 1];
    return { x: p.x + (q.x - p.x) * k, z: p.z + (q.z - p.z) * k, ang: Math.atan2(q.z - p.z, q.x - p.x) };
  };
  // Quader-Schlauch entlang der Punkte (Breite w, Höhe h, seitlich versetzt um off)
  function tubeGeo(pts, w, h, y0, off) {
    const pos = [], idx = [];
    pts.forEach((p, i) => {
      const q = pts[Math.min(pts.length - 1, i + 1)], o = pts[Math.max(0, i - 1)];
      let tx = q.x - o.x, tz = q.z - o.z; const L = Math.hypot(tx, tz) || 1; tx /= L; tz /= L;
      const nx = -tz, nz = tx, cx = p.x + nx * off, cz = p.z + nz * off;
      for (const [s, y] of [[-1, y0], [1, y0], [1, y0 + h], [-1, y0 + h]]) pos.push(cx + nx * s * w / 2, y, cz + nz * s * w / 2);
    });
    for (let i = 0; i < pts.length - 1; i++) for (let f = 0; f < 4; f++) {
      const a = i * 4 + f, b = i * 4 + (f + 1) % 4, c = a + 4, d = b + 4;
      idx.push(a, c, b, b, c, d);
    }
    const n = pts.length - 1; idx.push(0, 1, 2, 0, 2, 3, n * 4, n * 4 + 2, n * 4 + 1, n * 4, n * 4 + 3, n * 4 + 2);
    const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    return geo;
  }
  const chevGeo = (() => { let g0 = null; return () => { if (!g0) { const sh = new T.Shape(); sh.moveTo(-0.05, -0.08); sh.lineTo(0.06, 0); sh.lineTo(-0.05, 0.08); sh.lineTo(-0.01, 0); sh.closePath(); g0 = new T.ShapeGeometry(sh); g0.rotateX(-Math.PI / 2); } return g0; }; })();
  function buildBelt(parts, inK, outK, shape, side) {
    const tr = parts.track; tr.clear();
    // Y-Weiche: geradeaus durch, dazu ein schräger Zulauf (Seite side), beide laufen in der Mitte zusammen
    const ins = shape === 'y' ? [(outK + 3) % 6, side != null ? side : (outK + 2) % 6] : [inK];
    const curves = ins.map(k => beltCurve(k, outK, 10));
    const pts = curves[0]; parts.curve = pts; parts.curves = curves;
    const mesh = (geo, m) => { const o = new T.Mesh(geo, m); o.castShadow = true; o.receiveShadow = true; tr.add(o); return o; };
    for (const c of curves) {
      mesh(tubeGeo(c, 0.24, 0.07, BELT_H - 0.035, 0), M.dark);
      mesh(tubeGeo(c, 0.03, 0.05, BELT_H + 0.02, 0.135), M.orange);
      mesh(tubeGeo(c, 0.03, 0.05, BELT_H + 0.02, -0.135), M.orange);
    }
    if (shape === 'y') { const k = at(cyl(0.12, 0.12, 0.05, M.orange, 12), 0, BELT_H + 0.04, 0); tr.add(k); }
    // Ständer in der Mitte und an der Eingangskante (dort stützt er auch das Nachbarband)
    for (const t of [0.08, 0.5]) {
      const c = curveAt(pts, t), q = new T.Group(); q.position.set(c.x, 0, c.z); q.rotation.y = -c.ang;
      q.add(at(box(0.05, BELT_H, 0.05, M.metal), 0, BELT_H / 2, 0.1)); q.add(at(box(0.05, BELT_H, 0.05, M.metal), 0, BELT_H / 2, -0.1));
      q.add(at(box(0.05, 0.04, 0.3, M.metal), 0, BELT_H - 0.06, 0)); q.add(at(box(0.08, 0.03, 0.3, M.metal), 0, 0.015, 0));
      tr.add(q);
    }
    parts.chev = [];
    for (let k = 0; k < 3; k++) { const m = new T.Mesh(chevGeo(), new T.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.85 })); m.position.y = BELT_H + 0.04; tr.add(m); parts.chev.push(m); }
  }
  // Anschlüsse eines Gebäudes zeichnen
  function buildPorts(P, g, e, ps) {
    if (P.ports) g.remove(P.ports);
    const grp = new T.Group(); P.ports = grp; g.add(grp);
    const store = e.kind === 'silo';   // Kistenlager hat stattdessen einen Kran
    P.grabbers = [];
    const one = (k, isIn, ok) => {
      const q = new T.Group(), a = k * Math.PI / 3; q.position.set(Math.cos(a) * 0.4, 0, Math.sin(a) * 0.4); q.rotation.y = -a;
      const col = isIn ? 0x0ea5e9 : 0xf97316;
      if (store) {
        // Lager: kleiner Greifarm an der Bandseite (nimmt Kisten vom Band / legt sie aufs Band)
        q.add(at(cyl(0.07, 0.09, BELT_H + 0.05, mat(col, { roughness: 0.6 }), 8), -0.02, (BELT_H + 0.05) / 2, 0));
        const arm = new T.Group(); arm.position.set(-0.02, BELT_H + 0.06, 0); q.add(arm);
        const up = new T.Group(); up.rotation.z = -0.9; arm.add(up);
        up.add(at(box(0.035, 0.22, 0.035, M.mechBody), 0, 0.11, 0));
        const fore = new T.Group(); fore.position.y = 0.22; fore.rotation.z = 1.9; up.add(fore);
        fore.add(at(box(0.03, 0.18, 0.03, M.mechBody), 0, 0.09, 0));
        const claw = new T.Group(); claw.position.y = 0.18; fore.add(claw);
        claw.add(at(box(0.07, 0.02, 0.02, M.dark), 0, 0, 0.03)); claw.add(at(box(0.07, 0.02, 0.02, M.dark), 0, 0, -0.03));
        const crate = at(box(0.09, 0.09, 0.09, M.wood), 0.02, -0.05, 0); crate.visible = false; claw.add(crate);
        q.add(at(new T.Mesh(new T.SphereGeometry(0.035, 8, 6), mat(ok ? 0x22c55e : 0xfbbf24, { emissive: ok ? 0x22c55e : 0xfbbf24, emissiveIntensity: 0.9 })), -0.02, BELT_H + 0.05, 0.1));
        P.grabbers.push({ arm, crate, isIn });
        grp.add(q); return;
      }
      q.add(at(box(0.16, BELT_H + 0.06, 0.3, mat(col, { roughness: 0.6 })), 0, (BELT_H + 0.06) / 2, 0));
      q.add(at(box(0.18, 0.06, 0.34, M.dark), 0, BELT_H + 0.06, 0));
      const sh = new T.Shape(); sh.moveTo(-0.06, -0.09); sh.lineTo(0.08, 0); sh.lineTo(-0.06, 0.09); sh.closePath();
      const ar = new T.Mesh(new T.ShapeGeometry(sh), new T.MeshBasicMaterial({ color: 0xffffff })); ar.rotation.x = -Math.PI / 2; ar.position.y = BELT_H + 0.1;
      if (isIn) ar.rotation.z = Math.PI;   // zeigt ins Gebäude
      q.add(ar);
      q.add(at(new T.Mesh(new T.SphereGeometry(0.045, 8, 6), mat(ok ? 0x22c55e : 0xfbbf24, { emissive: ok ? 0x22c55e : 0xfbbf24, emissiveIntensity: 0.9 })), 0, BELT_H + 0.14, 0.12));
      grp.add(q);
    };
    if (e.pin != null) one(e.pin, true, ps.in);
    if (e.pout != null) one(e.pout, false, ps.out);
  }
  // Y-Weiche: Seite des schrägen Zulaufs – dort, wo ein Band hineinzeigt (sonst links hinten)
  function yside(col, e) {
    for (const k of [(e.dir + 2) % 6, (e.dir + 4) % 6]) { const n = col.entities.find(x => (x.kind === 'belt' || x.kind === 'sorter') && x.x === e.x + C.DIRS[k].x && x.y === e.y + C.DIRS[k].y); if (n && n.dir === (k + 3) % 6) return k; }
    return (e.dir + 2) % 6;
  }
  // Eingangskante eines Bands: wo ein Band oder Gebäude hineinliefert
  function beltIn(col, e) {
    const straight = (e.dir + 3) % 6, order = [straight, (e.dir + 2) % 6, (e.dir + 4) % 6, (e.dir + 1) % 6, (e.dir + 5) % 6];
    const nb = k => col.entities.find(x => x.x === e.x + C.DIRS[k].x && x.y === e.y + C.DIRS[k].y && !C.MOB(x.kind));
    for (const k of order) { const n = nb(k); if (n && (n.kind === 'belt' || n.kind === 'sorter') && n.dir === (k + 3) % 6) return k; }
    for (const k of order) { const n = nb(k); if (n && n.pout === (k + 3) % 6) return k; }   // Ausgang eines Gebäudes
    return straight;
  }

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
    if (kind === 'rover') {
      // sechsrädriger Erkundungsrover; „vorne“ = +x
      const body = new T.Group(); g.add(body); parts.body = body;
      parts.wheels = [];
      for (const x of [-0.2, 0, 0.2]) for (const z of [-0.2, 0.2]) {
        const w = cyl(0.075, 0.075, 0.07, M.dark, 12); w.rotation.x = Math.PI / 2; w.position.set(x, 0.075, z); body.add(w); parts.wheels.push(w);
      }
      for (const z of [-0.2, 0.2]) body.add(at(box(0.48, 0.03, 0.03, M.metal), 0, 0.14, z));
      body.add(at(box(0.42, 0.1, 0.3, M.mechBody), 0, 0.2, 0));
      body.add(at(box(0.46, 0.02, 0.36, M.panel), -0.02, 0.26, 0));          // Solardeck
      body.add(at(box(0.03, 0.26, 0.03, M.metal), 0.15, 0.38, 0.1));        // Mast
      body.add(at(box(0.08, 0.06, 0.1, M.white), 0.17, 0.52, 0.1));          // Kamerakopf
      parts.eye = at(new T.Mesh(new T.SphereGeometry(0.02, 6, 4), mat(0x22d3ee, { emissive: 0x22d3ee, emissiveIntensity: 1 })), 0.22, 0.52, 0.1); body.add(parts.eye);
      parts.drill = at(cyl(0.02, 0.01, 0.16, M.orange, 6), 0.24, 0.12, -0.08); body.add(parts.drill);
      body.add(at(cyl(0.005, 0.005, 0.2, M.metal, 4), -0.16, 0.36, -0.1));   // Antenne
      parts.light = at(new T.Mesh(new T.SphereGeometry(0.025, 6, 4), M.green.clone()), -0.12, 0.28, 0.12); body.add(parts.light);
    }
    if (kind === 'comms') {
      // Kommunikationszentrale: Gebäude mit großer Parabolantenne
      g.add(at(box(0.62, 0.32, 0.5, M.white), -0.08, 0.16, 0));
      g.add(at(box(0.64, 0.04, 0.52, M.orange), -0.08, 0.34, 0));
      for (const z of [-0.12, 0.12]) g.add(at(box(0.02, 0.1, 0.12, M.glass), 0.24, 0.2, z));
      const mount = new T.Group(); mount.position.set(0.12, 0.36, 0); g.add(mount); parts.dishYaw = mount;
      mount.add(at(cyl(0.05, 0.07, 0.22, M.metal, 8), 0, 0.11, 0));
      const tilt = new T.Group(); tilt.position.y = 0.24; tilt.rotation.z = 0.7; mount.add(tilt); parts.dishTilt = tilt;
      const dish = new T.Mesh(new T.SphereGeometry(0.34, 20, 8, 0, Math.PI * 2, 0, 0.75), mat(0xe5e7eb, { roughness: 0.4, metalness: 0.3, side: T.DoubleSide }));
      dish.rotation.x = Math.PI; dish.position.y = 0.26; dish.castShadow = true; tilt.add(dish);
      tilt.add(at(cyl(0.008, 0.008, 0.24, M.metal, 4), 0, 0.12, 0));
      parts.feed = at(new T.Mesh(new T.SphereGeometry(0.03, 8, 6), mat(0x38bdf8, { emissive: 0x38bdf8, emissiveIntensity: 0.3 })), 0, 0.24, 0); tilt.add(parts.feed);
      g.add(at(cyl(0.012, 0.012, 0.7, M.metal, 4), -0.3, 0.65, 0.18));
      parts.blink = at(new T.Mesh(new T.SphereGeometry(0.03, 8, 6), mat(0xef4444, { emissive: 0xef4444, emissiveIntensity: 1 })), -0.3, 1.0, 0.18); g.add(parts.blink);
    }
    if (kind === 'tower') {
      // Startturm mit Fangarmen; Landeplatz der Rakete liegt bei +x
      const lat = mat(0x3f4650, { metalness: 0.6, roughness: 0.5 });
      g.add(at(box(0.9, 0.12, 0.9, M.grey), 0, 0.06, 0));
      for (const [x, z] of [[-0.16, -0.16], [0.16, -0.16], [-0.16, 0.16], [0.16, 0.16]]) g.add(at(box(0.06, 4.6, 0.06, lat), x - 0.12, 2.3, z));
      for (let y = 0.4; y < 4.6; y += 0.45) { g.add(at(box(0.38, 0.04, 0.04, lat), -0.12, y, -0.16)); g.add(at(box(0.38, 0.04, 0.04, lat), -0.12, y, 0.16)); g.add(at(box(0.04, 0.04, 0.38, lat), -0.28, y, 0)); g.add(at(box(0.04, 0.04, 0.38, lat), 0.04, y, 0)); }
      g.add(at(box(0.46, 0.1, 0.46, M.dark), -0.12, 4.65, 0));
      parts.beacon = at(new T.Mesh(new T.SphereGeometry(0.05, 8, 6), mat(0xef4444, { emissive: 0xef4444, emissiveIntensity: 1.2 })), -0.12, 4.76, 0); g.add(parts.beacon);
      // Startplattform (Rakete steht bei x = 0.75)
      g.add(at(cyl(0.42, 0.46, 0.3, M.grey, 16), 0.75, 0.15, 0));
      g.add(at(cyl(0.36, 0.36, 0.04, M.dark, 16), 0.75, 0.32, 0));
      // Fangarme („Stäbchen“): Drehpunkte am Turm
      parts.arms = [];
      const carriage = new T.Group(); carriage.position.set(0.1, 3.0, 0); g.add(carriage); parts.carriage = carriage;
      carriage.add(box(0.12, 0.3, 0.5, lat));
      for (const side of [-1, 1]) {
        const pv = new T.Group(); pv.position.set(0.04, 0, side * 0.22); carriage.add(pv);
        pv.add(at(box(1.15, 0.14, 0.07, mat(0x52525b, { metalness: 0.6, roughness: 0.4 })), 0.58, 0, 0));
        pv.add(at(box(0.1, 0.1, 0.1, M.orange), 1.1, 0, -side * 0.04));
        parts.arms.push({ pv, side });
      }
    }
    if (kind === 'starship') {
      const steel = mat(0xd4d8dd, { metalness: 0.35, roughness: 0.35 });
      g.add(at(cyl(0.3, 0.3, 3.2, steel, 20), 0, 1.6, 0));
      const nose = new T.Mesh(new T.SphereGeometry(0.3, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), steel); nose.scale.y = 2.2; nose.position.y = 3.2; nose.castShadow = true; g.add(nose);
      const tile = mat(0x1f2328, { roughness: 0.9 });
      const heat = new T.Mesh(new T.CylinderGeometry(0.305, 0.305, 3.2, 20, 1, true, Math.PI / 2, Math.PI), tile); heat.position.y = 1.6; g.add(heat);
      for (const [y, s2] of [[3.55, 0.55], [0.35, 0.8]]) for (const side of [-1, 1]) {
        const f = box(0.04, s2, s2 * 0.6, tile); f.position.set(0, y, side * 0.42); f.rotation.x = side * 0.15; g.add(f);
      }
      parts.flame = new T.Group(); g.add(parts.flame);
      for (const z of [-0.12, 0.12]) for (const x of [-0.1, 0.1]) {
        const fl = new T.Mesh(new T.ConeGeometry(0.07, 0.9, 8), new T.MeshBasicMaterial({ color: 0x93c5fd, transparent: true, opacity: 0.8 })); fl.rotation.x = Math.PI; fl.position.set(x, -0.45, z); parts.flame.add(fl);
      }
    }
    if (kind === 'depot') {
      g.add(at(box(0.85, 0.06, 0.85, M.grey), 0, 0.03, 0));
      for (const z of [-0.4, 0.4]) g.add(at(box(0.85, 0.03, 0.03, M.orange), 0, 0.07, z));
      parts.crates = new T.Group(); parts.crates.position.x = -0.12; g.add(parts.crates);
      // Portalkran: zwei Stützen, Träger zum Anschluss, Laufkatze mit Haken
      const crane = new T.Group(); g.add(crane);
      const yell = mat(0xfacc15, { roughness: 0.5, metalness: 0.3 });
      for (const z of [-0.33, 0.33]) { crane.add(at(box(0.05, 0.85, 0.05, yell), -0.3, 0.42, z)); crane.add(at(box(0.05, 0.85, 0.05, yell), 0.1, 0.42, z)); }
      for (const z of [-0.33, 0.33]) crane.add(at(box(0.85, 0.05, 0.05, yell), 0.0, 0.86, z));
      parts.craneBeam = at(box(0.05, 0.05, 0.7, yell), 0, 0.86, 0); crane.add(parts.craneBeam);
      const trolley = new T.Group(); trolley.position.set(-0.05, 0.86, 0); crane.add(trolley); parts.trolley = trolley;
      trolley.add(at(box(0.12, 0.06, 0.74, M.dark), 0, 0.02, 0));
      const hook = new T.Group(); trolley.add(hook); parts.hook = hook;
      hook.add(at(box(0.012, 0.3, 0.012, M.dark), 0, -0.15, 0));
      parts.hookCrate = new T.Group(); parts.hookCrate.position.y = -0.36; hook.add(parts.hookCrate);
      parts.hookCrate.add(box(0.13, 0.13, 0.13, M.wood)); parts.hookBand = box(0.135, 0.035, 0.135, M.orange); parts.hookCrate.add(parts.hookBand);
      parts.hookCrate.visible = false;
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
    if (kind === 'belt' || kind === 'belt_y') {
      parts.track = new T.Group(); g.add(parts.track);
      buildBelt(parts, 3, 0, kind === 'belt_y' ? 'y' : null);   // Vorschau: gerade, Ausgang Richtung 0 (wird mit der Gruppe gedreht)
      parts.item = at(box(0.17, 0.17, 0.17, M.res_erz), 0, BELT_H + 0.13, 0); g.add(parts.item);
    }
    if (kind === 'sorter') {
      // Greifarm: Plattform auf Bandhöhe, drehbarer Arm
      g.add(at(cyl(0.16, 0.22, BELT_H - 0.05, M.metal, 8), 0, (BELT_H - 0.05) / 2, 0));
      const plate = new T.Mesh(new T.CylinderGeometry(HEXR * 0.82, HEXR * 0.82, 0.07, 6), M.grey); plate.rotation.y = Math.PI / 6; plate.position.y = BELT_H - 0.02; plate.castShadow = true; g.add(plate);
      const sh = new T.Shape(); sh.moveTo(0.12, -0.07); sh.lineTo(0.3, 0); sh.lineTo(0.12, 0.07); sh.closePath();
      const ar = new T.Mesh(new T.ShapeGeometry(sh), new T.MeshBasicMaterial({ color: 0x22d3ee })); ar.rotation.x = -Math.PI / 2; ar.position.y = BELT_H + 0.02; g.add(ar);
      const arm = new T.Group(); arm.position.y = BELT_H + 0.02; g.add(arm); parts.arm = arm;
      arm.add(at(cyl(0.08, 0.09, 0.12, M.orange, 10), 0, 0.06, 0));
      const up = new T.Group(); up.position.y = 0.12; up.rotation.z = -0.5; arm.add(up);
      up.add(at(box(0.05, 0.28, 0.05, M.mechBody), 0, 0.14, 0));
      const fore = new T.Group(); fore.position.y = 0.28; fore.rotation.z = 1.6; up.add(fore);
      fore.add(at(box(0.04, 0.26, 0.04, M.mechBody), 0, 0.13, 0));
      const claw = new T.Group(); claw.position.y = 0.26; fore.add(claw);
      claw.add(at(box(0.1, 0.03, 0.03, M.dark), 0, 0, 0.04)); claw.add(at(box(0.1, 0.03, 0.03, M.dark), 0, 0, -0.04));
      parts.item = at(box(0.13, 0.13, 0.13, M.res_erz), 0.02, 0.06, 0); claw.add(parts.item);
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
      parts.glow = new T.Mesh(new T.CylinderGeometry(0.31, 0.31, 0.87, 16, 1, false, 0, Math.PI), new T.MeshBasicMaterial({ color: 0xd8b4fe, transparent: true, opacity: 0, depthWrite: false, side: T.DoubleSide }));
      parts.glow.rotation.copy(tun.rotation); parts.glow.position.y = 0.06; g.add(parts.glow);
      parts.plight = new T.PointLight(0xc084fc, 0, 2.6); parts.plight.position.y = 0.4; g.add(parts.plight);
      parts.plants = g.children.filter(o => o.geometry && o.geometry.type === 'ConeGeometry');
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
    const HB = { drone: [0.8, 0.6, 0.8], rover: [0.55, 0.6, 0.55], tower: [0.8, 4.8, 0.8], comms: [0.8, 1.0, 0.7], belt: [0.75, 0.6, 0.75], radio: [0.7, 1.6, 0.7], drill: [0.85, 1.2, 0.85] };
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
      materials();   // vor Gelände/Vorkommen – sonst fehlen nach dem Laden die Materialien (weiße Kristalle)
      this.canvas = canvas;
      this.renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
      const touch = global.matchMedia && global.matchMedia('(pointer: coarse)').matches;
      this.renderer.setPixelRatio(Math.min(global.devicePixelRatio || 1, touch ? 1.5 : 2));
      this.renderer.shadowMap.enabled = true;
      this.renderer.toneMapping = T.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.35;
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
      this.ring = new T.Mesh(hexShapeGeo(HEXR * 1.05, HEXR * 0.88), M.ring); this.ring.rotation.x = -Math.PI / 2; this.ring.visible = false; this.scene.add(this.ring);
      this.hover = new T.Mesh(hexShapeGeo(HEXR * 0.98), new T.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.3, depthWrite: false }));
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
      const b = col.base(), w = W(b.x, b.y);
      this.target.set(w.x, this.heightAt(b.x, b.y), w.z);
    }

    // Felder haben flache Oberseiten: Höhe = Höhe des Feldes
    heightAt(x, y) { return this.tileHeight(x, y); }
    tileHeight(x, y) { const t = this.col.tileAt(x, y); return t ? t.h * HS : EDGE_H; }

    buildTerrain() {
      const col = this.col, N = col.size;
      const EU = col.world === 'europa'; M.rock.color.set(EU ? 0x475569 : 0x7c2d12);
      // Europa: weiß-bläuliches Eis mit rotbraunen Rissen (Lineae), Mars: rostroter Staub
      const cA = new T.Color(EU ? 0xe8f1f8 : 0xd98a52), cB = new T.Color(EU ? 0xb9d3e6 : 0xbf6a3a), cR = new T.Color(EU ? 0x5d6f85 : 0x6b4434), cD = new T.Color(EU ? 0x8fb1cc : 0x8a4a2a), cL = new T.Color(0x9a4a2a), tmp = new T.Color();
      const pos = [], colors = [];
      this.tileVerts = new Int32Array(N * N * 2).fill(-1);   // je Feld: erster Eckpunkt, Anzahl
      const corner = k => { const a = Math.PI / 6 + k * Math.PI / 3; return [Math.cos(a) * HEXR, Math.sin(a) * HEXR]; };
      const C6 = [0, 1, 2, 3, 4, 5].map(corner);
      // Kante k liegt zwischen Ecke k-1 und k (Richtung des Nachbarn k: 0 = Ost …)
      const push = (x, y, z, c) => { pos.push(x, y, z); colors.push(c.r, c.g, c.b); };
      for (let r = 0; r < N; r++) for (let q = 0; q < N; q++) {
        const t = col.map.tiles[r * N + q]; if (!t) continue;
        const w = W(q, r), h = t.h * HS;
        const noise = Math.abs((Math.sin(q * 12.9898 + r * 78.233) * 43758.5453) % 1);
        tmp.copy(cA).lerp(cB, noise * 0.6).lerp(cD, Math.max(0, 0.5 - t.h) * 0.8);
        if (t.type === 'rock') tmp.lerp(cR, 0.75);
        if (EU) { const ln = Math.abs(Math.sin(q * 0.31 + r * 0.17) + Math.sin(q * 0.07 - r * 0.23) * 1.3); if (ln < 0.05) tmp.lerp(cL, 0.4 * (1 - ln / 0.05)); }
        const start = pos.length / 3;
        const top = tmp.clone(), rim = tmp.clone().multiplyScalar(0.9), side = tmp.clone().multiplyScalar(0.62);
        // Oberseite: Mitte hell, Rand etwas dunkler → Raster gut erkennbar
        for (let k = 0; k < 6; k++) {
          const a = C6[(k + 5) % 6], b = C6[k];
          push(w.x, h, w.z, top); push(w.x + b[0], h, w.z + b[1], rim); push(w.x + a[0], h, w.z + a[1], rim);
        }
        // Seitenwände dort, wo der Nachbar tiefer liegt (oder fehlt)
        for (let k = 0; k < 6; k++) {
          const d = C.DIRS[k], nt = col.tileAt(q + d.x, r + d.y);
          const nh = nt ? nt.h * HS : Math.min(h, EDGE_H) - 0.3;
          if (nh >= h - 0.001) continue;
          const a = C6[(k + 5) % 6], b = C6[k];
          const ax = w.x + a[0], az = w.z + a[1], bx = w.x + b[0], bz = w.z + b[1];
          push(ax, h, az, side); push(bx, h, bz, side); push(bx, nh, bz, side);
          push(ax, h, az, side); push(bx, nh, bz, side); push(ax, nh, az, side);
        }
        this.tileVerts[(r * N + q) * 2] = start; this.tileVerts[(r * N + q) * 2 + 1] = pos.length / 3 - start;
      }
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
      geo.computeVertexNormals();
      this.baseColors = Float32Array.from(colors);
      this.terrain = new T.Mesh(geo, new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1, side: T.DoubleSide }));
      this.terrain.receiveShadow = true; this.terrain.castShadow = true;
      this.scene.add(this.terrain);
      // weite Ebene um die Karte – kein harter Rand
      if (!this.outer) {
        this.outer = new T.Mesh(new T.PlaneGeometry(600, 600), new T.MeshStandardMaterial({ color: col.world === 'europa' ? 0x8fa9bf : 0x7a3412, roughness: 1 }));
        this.outer.rotation.x = -Math.PI / 2; this.outer.receiveShadow = true; this.scene.add(this.outer);
      }
      const mid = W(col.map.center, col.map.center);
      let minH = EDGE_H; for (const t of col.map.tiles) if (t) minH = Math.min(minH, t.h * HS);
      this.outer.position.set(mid.x, Math.min(EDGE_H - 0.35, minH - 0.4), mid.z);   // unter dem tiefsten Krater
      this.outer.material.color.set(col.world === 'europa' ? 0x8fa9bf : 0x7a3412);
      this.fogVersion = -1;
      // Felsen
      this.rocks = new T.Group();
      const rockGeo = new T.DodecahedronGeometry(0.35, 0);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const t = col.map.tiles[y * N + x];
        if (!t || t.type !== 'rock') continue;
        const r = new T.Mesh(rockGeo, M.rock); r.castShadow = true; r.receiveShadow = true;
        const s = 0.6 + ((x * 7 + y * 13) % 5) / 6;
        r.scale.set(s, s * 0.8, s); r.rotation.set(x, y, x + y);
        const wp = W(x, y); r.position.set(wp.x, this.tileHeight(x, y) + 0.1, wp.z); r.userData.tile = { x, y }; this.rocks.add(r);
      }
      this.scene.add(this.rocks);
      // Vorkommen
      this.deposits = new T.Group(); this.depMeshes = [];
      const geos = { eis: new T.OctahedronGeometry(0.16, 0), erz: new T.DodecahedronGeometry(0.15, 0), silizium: new T.ConeGeometry(0.08, 0.38, 5) };
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const t = col.map.tiles[y * N + x];
        if (!t || !t.dep) continue;
        const wp = W(x, y), grp = new T.Group(); grp.position.set(wp.x, this.tileHeight(x, y), wp.z);
        for (let k = 0; k < 4; k++) {
          const m = new T.Mesh(geos[t.dep], M[t.dep === 'eis' ? 'ice' : t.dep]); m.castShadow = true;
          const a = k * 1.7 + x, r = 0.12 + (k % 2) * 0.16;
          m.position.set(Math.cos(a) * r, 0.1 + (t.dep === 'silizium' ? 0.1 : 0), Math.sin(a) * r);
          m.rotation.set(a, a * 2, k * 0.5);
          grp.add(m);
        }
        const DCOL = { eis: 0x0ea5e9, erz: 0xf59e0b, silizium: 0x7c3aed };
        const disc = new T.Mesh(hexShapeGeo(HEXR * 0.95, HEXR * 0.72), new T.MeshBasicMaterial({ color: DCOL[t.dep], transparent: true, opacity: 0.6, depthWrite: false }));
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
      this.target.x = Math.max(0, Math.min(N * 1.5, this.target.x)); this.target.z = Math.max(0, Math.min(N * 0.87, this.target.z));
    }
    // Ziel so setzen, dass (x, y) bei shift = Anteil der Breite links von der Mitte erscheint (Platz für das Panel)
    focus(x, y, shift) {
      const w = W(x, y);
      this.target.x = w.x; this.target.z = w.z;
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
        const isDrone = id => { const e = this.col.get(id); return e && C.MOB(e.kind); };
        ids.sort((a, b) => isDrone(b) - isDrone(a));
        // erneuter Klick auf dieselbe Stelle wählt das Objekt dahinter
        const i = ids.indexOf(current);
        return { entity: i >= 0 ? ids[(i + 1) % ids.length] : ids[0] };
      }
      const th = this.raycaster.intersectObject(this.terrain)[0];
      if (th) { const a = HX.fromWorld(th.point.x, th.point.z), p = HX.round(a.x, a.y); return { tile: { x: p.x, y: p.y } }; }
      return null;
    }
    screenPos(x, y, h) {
      const w = W(x, y), v = new T.Vector3(w.x, this.heightAt(x, y) + (h || 1), w.z).project(this.camera);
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
      const gw = W(tile.x, tile.y);
      this.ghost.position.set(gw.x, this.tileHeight(tile.x, tile.y), gw.z);
      this.ghost.rotation.y = -dirAngle(dir || 0);
      if (this.ghost.userData.parts.item) this.ghost.userData.parts.item.visible = false;
      if (this.ghost.userData.parts.flame) this.ghost.userData.parts.flame.visible = false;
    }
    /* --- Effekte: Meteoriteneinschlag, Nachschubrakete --- */
    impact(tx, ty) {
      const h = this.tileHeight(tx, ty), wp = W(tx, ty), x = wp.x, y = wp.z;
      const streak = new T.Mesh(new T.CylinderGeometry(0.03, 0.12, 3, 6), new T.MeshBasicMaterial({ color: 0xfde68a, transparent: true, opacity: 0.9 }));
      streak.rotation.z = 0.6;
      const flash = new T.Mesh(new T.SphereGeometry(0.4, 12, 8), new T.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.9 }));
      flash.position.set(x, h + 0.2, y); flash.visible = false;
      const crater = new T.Mesh(new T.CircleGeometry(0.45, 14), new T.MeshBasicMaterial({ color: 0x1c0a04, transparent: true, opacity: 0.7, depthWrite: false }));
      crater.rotation.x = -Math.PI / 2; crater.position.set(x, h + 0.04, y); crater.visible = false;
      this.scene.add(streak); this.scene.add(flash); this.scene.add(crater);
      (this.fx = this.fx || []).push({ t: 0, x, y, h, streak, flash, crater, type: 'impact' });
    }
    // Fahrspuren: zwei dunkle Streifen, verblassen nach und nach
    addTrack(x1, z1, x2, z2, h) {
      if (!this.tracks) {
        this.tracks = []; this.trackGeo = new T.PlaneGeometry(1, 0.05); this.trackGeo.rotateX(-Math.PI / 2);
      }
      const ang = Math.atan2(z2 - z1, x2 - x1), L = Math.hypot(x2 - x1, z2 - z1), nx = -Math.sin(ang), nz = Math.cos(ang);
      for (const s of [-0.2, 0.2]) {
        let m = this.tracks.length >= 360 ? this.tracks.shift() : null;
        if (!m) { m = new T.Mesh(this.trackGeo, new T.MeshBasicMaterial({ color: 0x3b1608, transparent: true, opacity: 0.5, depthWrite: false })); this.scene.add(m); }
        m.position.set((x1 + x2) / 2 + nx * s, h + 0.02, (z1 + z2) / 2 + nz * s); m.rotation.y = -ang; m.scale.x = L + 0.02;
        m.userData.born = this.time; m.material.opacity = 0.5; m.visible = true;
        this.tracks.push(m);
      }
    }
    // Staubwolke der Rakete: Wolken rollen vom Startplatz nach außen, Warnring zeigt den Staubbereich
    updateBlast(dt) {
      const col = this.col, R = col.rocket, tw = col.tower();
      if (!this.blastRing) {
        this.blastRing = new T.Mesh(new T.RingGeometry(C.BLAST_R - 0.12, C.BLAST_R + 0.05, 64), new T.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.5, depthWrite: false, side: T.DoubleSide }));
        this.blastRing.rotation.x = -Math.PI / 2; this.scene.add(this.blastRing);
        this.puffs = []; this.puffGeo = new T.IcosahedronGeometry(1, 1);
      }
      const warn = R && tw && ['wait', 'descent', 'abort', 'launch', 'leave'].includes(R.phase);
      this.blastRing.visible = !!warn;
      if (warn) { const w = W(tw.x, tw.y); this.blastRing.position.set(w.x + 0.75, this.tileHeight(tw.x, tw.y) + 0.06, w.z); this.blastRing.material.opacity = col.blast ? 0.75 : 0.25 + 0.2 * Math.sin(this.time * 3); }
      // neue Wolken
      if (col.blast && tw) {
        const w = W(tw.x, tw.y), h = this.tileHeight(tw.x, tw.y), n = Math.ceil(col.blast.k * 6 * Math.min(2, dt * 60));
        for (let i = 0; i < n; i++) {
          let p = this.puffs.find(q => !q.visible);
          if (!p) { if (this.puffs.length > 160) break; p = new T.Mesh(this.puffGeo, new T.MeshLambertMaterial({ color: 0xc4703a, transparent: true, opacity: 0.5, depthWrite: false })); this.scene.add(p); this.puffs.push(p); }
          const a = Math.random() * Math.PI * 2, sp = 2.5 + Math.random() * 3 * col.blast.k;
          p.position.set(w.x + 0.75 + Math.cos(a) * 0.3, h + 0.2, w.z + Math.sin(a) * 0.3);
          p.userData = { vx: Math.cos(a) * sp, vz: Math.sin(a) * sp, vy: 0.3 + Math.random() * 0.6, age: 0, life: 1.6 + Math.random() * 1.2, s: 0.25 + Math.random() * 0.25 };
          p.visible = true;
        }
      }
      for (const p of this.puffs || []) {
        if (!p.visible) continue;
        const u = p.userData; u.age += dt;
        if (u.age > u.life) { p.visible = false; continue; }
        const k = u.age / u.life;
        p.position.x += u.vx * dt * (1 - k * 0.7); p.position.z += u.vz * dt * (1 - k * 0.7); p.position.y += u.vy * dt;
        p.scale.setScalar(u.s * (1 + k * 3.5));
        p.material.opacity = 0.55 * (1 - k);
      }
    }
    // Artefakt: dunkler Monolith mit leuchtenden Ringen – liegt, wird vom Rover getragen oder steht an der Rampe
    updateArtifact() {
      const col = this.col, A = col.artifact;
      if (!A || A.state === 'hidden' || A.state === 'sent' || A.state === 'aboard') { if (this.artMesh) this.artMesh.visible = false; return; }
      if (!this.artMesh) {
        const g = new T.Group();
        const stone = new T.Mesh(new T.OctahedronGeometry(0.28, 0), mat(0x111827, { metalness: 0.7, roughness: 0.2, emissive: 0x0e7490, emissiveIntensity: 0.25 })); stone.scale.set(0.7, 1.6, 0.7); stone.position.y = 0.48; stone.castShadow = true; g.add(stone);
        g.userData.rings = [];
        for (let i = 0; i < 3; i++) { const r = new T.Mesh(new T.TorusGeometry(0.3 + i * 0.08, 0.012, 6, 32), new T.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.8 })); r.position.y = 0.3 + i * 0.22; r.rotation.x = Math.PI / 2; g.add(r); g.userData.rings.push(r); }
        g.userData.light = new T.PointLight(0x22d3ee, 1.2, 3); g.userData.light.position.y = 0.6; g.add(g.userData.light);
        g.userData.stone = stone;
        this.scene.add(g); this.artMesh = g;
      }
      const g = this.artMesh; g.visible = true;
      let x = A.x, y = A.y, h = 0, sc = 1;
      if (A.state === 'carried') { const r = col.get(A.by); if (r) { const gm = this.meshes.get(r.id), u = gm && gm.userData; x = u && u.vx != null ? u.vx : r.x; y = u && u.vy != null ? u.vy : r.y; h = 0.3; sc = 0.55; } }
      if (A.state === 'tower') { const w = W(A.x, A.y); g.position.set(w.x + 0.75, this.tileHeight(A.x, A.y) + 0.34, w.z + 0.45); g.scale.setScalar(0.8); }
      else { const w = W(x, y); g.position.set(w.x, this.heightAt(x, y) + h, w.z); g.scale.setScalar(sc); }
      g.userData.stone.rotation.y += 0.01;
      g.userData.rings.forEach((r, i) => { r.rotation.z += 0.02 * (i % 2 ? -1 : 1); r.position.y = 0.3 + i * 0.22 + Math.sin(this.time * 2 + i) * 0.04; r.material.opacity = 0.5 + 0.4 * Math.sin(this.time * 3 + i); });
      g.userData.light.intensity = 0.8 + 0.5 * Math.sin(this.time * 3);
    }
    fadeTracks() {
      if (!this.tracks) return;
      for (const m of this.tracks) { const age = this.time - m.userData.born; m.material.opacity = Math.max(0, 0.5 * (1 - age / 90)); m.visible = m.material.opacity > 0.01; }
    }
    supply(x, y) { /* Landung zeigt jetzt der Startturm */ }
    supplyOld(x, y) {
      const r = model('rocket');
      r.userData.parts.scaffold.visible = false;
      this.scene.add(r);
      const wp = W(x - 2, y - 1);
      (this.fx = this.fx || []).push({ t: 0, x: wp.x, y: wp.z, h: this.tileHeight(x - 2, y - 1), rocket: r, type: 'supply' });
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
    setHover(tile) { if (!tile) { this.hover.visible = false; return; } const w = W(tile.x, tile.y); this.hover.visible = true; this.hover.position.set(w.x, this.tileHeight(tile.x, tile.y) + 0.05, w.z); }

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
        const mob = C.MOB(e.kind);
        const gh = mob ? this.heightAt(u.vx, u.vy) : this.tileHeight(e.x, e.y);
        const gw = W(u.vx, u.vy);
        if (mob) u.gh = u.gh == null ? gh : u.gh + (gh - u.gh) * (e.kind === 'rover' ? 0.25 : 0.1);
        g.position.set(gw.x, mob ? u.gh : gh, gw.z);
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
        if (e.kind === 'rover') {
          const driving = e.action && (e.action.type === 'c_drive' || e.action.type === 'c_drive_dir') && e.busy > 0 && !e.error;
          let dh = (-(e.heading || 0)) - P.body.rotation.y; while (dh > Math.PI) dh -= 2 * Math.PI; while (dh < -Math.PI) dh += 2 * Math.PI;
          P.body.rotation.y += dh * 0.2;
          if (driving) P.wheels.forEach(w => { w.rotation.y += 0.25; });
          P.body.position.y = driving ? Math.sin(t * 14) * 0.008 : 0;
          const probing = e.action && e.action.type === 'c_probe' && e.busy > 0;
          P.drill.position.y = probing ? 0.02 + Math.sin(t * 12) * 0.02 : 0.12; if (probing) P.drill.rotation.y += 0.6;
          P.eye.material.emissiveIntensity = 0.6 + Math.sin(t * 4) * 0.4;
          P.light.material.color.set(e.error ? 0xef4444 : e.battery < 25 ? 0xfbbf24 : 0x22c55e);
          P.light.material.emissive.copy(P.light.material.color);
          // Fahrspuren im Staub
          if (!u.track) u.track = { x: gw.x, z: gw.z };
          const mv = Math.hypot(gw.x - u.track.x, gw.z - u.track.z);
          if (mv > 0.12) { this.addTrack(u.track.x, u.track.z, gw.x, gw.z, (mob ? u.gh : gh)); u.track = { x: gw.x, z: gw.z }; }
        }
        if (e.kind === 'comms') {
          const R = col.rocket, wait = R && R.phase === 'wait';
          P.dishYaw.rotation.y += wait ? 0.02 : 0.003;                 // sucht den Himmel ab, schneller bei Empfang
          P.feed.material.emissiveIntensity = wait ? 0.8 + 0.8 * Math.sin(t * 8) : 0.3;
          P.blink.material.emissiveIntensity = Math.sin(t * 3) > 0.6 ? 1.6 : 0.15;
        }
        if (e.kind === 'tower') {
          const R = col.rocket || { phase: 'none' }, closed = e.arms === 'closed';
          P.arms.forEach(A => { const want = closed ? -A.side * 0.12 : A.side * 0.9; A.pv.rotation.y += (want - A.pv.rotation.y) * 0.12; });
          P.beacon.material.emissiveIntensity = (Math.sin(t * 5) > 0) ? 1.6 : 0.2;
          // Rakete
          if (!this.ship) { this.ship = model('starship'); this.ship.userData.parts.scaffold.visible = false; this.ship.userData.parts.hit.visible = false; this.scene.add(this.ship); }
          const show = R.phase !== 'none';
          this.ship.visible = show;
          if (show) {
            const base = gh + 0.34, catchY = 3.0 - 1.9;   // Rakete an den Armen: Mitte der Hülle auf Armhöhe
            const altW = (R.alt || 0) * 0.16;
            let y = base + altW + (R.phase === 'landed' && closed ? catchY : 0);
            if (R.phase === 'landed' && !closed) y = base;
            u.shipY = u.shipY == null ? y : u.shipY + (y - u.shipY) * 0.2;
            this.ship.position.set(gw.x + 0.75, u.shipY, gw.z);
            const burn = R.phase === 'descent' || R.phase === 'abort' || R.phase === 'launch' || R.phase === 'leave';
            this.ship.userData.parts.flame.visible = burn;
            if (burn) this.ship.userData.parts.flame.scale.y = 0.8 + Math.random() * 0.5;
          }
        }
        if (e.kind === 'depot') {
          // Füllstand des ganzen Lagerverbunds, gleichmäßig auf die Stellplätze verteilt
          const S = col.stor(e), keys = Object.keys(S.store).filter(r => S.store[r] >= 1);
          const top = keys.sort((a, b) => S.store[b] - S.store[a])[0] || 'erz', tot = C.siloTotal(S);
          fillCrates(P.crates, top, Math.min(12, Math.ceil(tot / (S.groupSize || 1) / 6.7)), 0.18, 2, 3);
          // Kran: fährt bei jeder Ein-/Auslagerung zwischen Anschluss und Stapel
          if (u.lastTot == null) u.lastTot = tot;
          if (tot !== u.lastTot) { u.craneT = this.time; u.craneIn = tot > u.lastTot; u.lastTot = tot; u.craneRes = top; }
          const ck = u.craneT ? Math.min(1, (this.time - u.craneT) / 1.2) : 1;
          const ph = ck < 1 ? Math.sin(ck * Math.PI) : 0;           // 0 = über dem Stapel, 1 = am Band
          P.trolley.position.x = -0.05 + ph * 0.42;
          P.hook.scale.y = 1 + (ck < 1 ? Math.abs(Math.sin(ck * Math.PI * 2)) * 0.6 : 0);
          P.hookCrate.visible = ck < 1 && ((u.craneIn && ck < 0.5) || (!u.craneIn && ck >= 0.5));
          if (P.hookCrate.visible && u.craneRes) P.hookBand.material = M['res_' + u.craneRes] || M.orange;
          P.craneBeam.parent.rotation.y = -dirAngle(S.pout != null && !u.craneIn ? S.pout : (S.pin != null ? S.pin : 0));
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
          // Staub färbt das Paneel rotbraun
          const dk = Math.round((e.dust || 0) / 10);
          if (e.hp <= 0) P.panel.material = M.panelBroken;
          else if (!dk) P.panel.material = M.panel;
          else { if (!P.dustMat) P.dustMat = M.panel.clone(); if (u.dk !== dk) { u.dk = dk; P.dustMat.color.copy(M.panel.color).lerp(new T.Color(0xa0522d), Math.min(0.85, dk / 11)); } P.panel.material = P.dustMat; }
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
        if (e.kind === 'sorter') {
          g.rotation.y = -dirAngle(e.dir || 0);
          P.item.visible = !!e.item;
          if (e.item) P.item.material = M['res_' + e.item.res];
          // Arm zeigt zum ankommenden Band, solange er ein Teil hält, sonst zum zuletzt bedienten Ausgang
          const tgt = e.item ? (e.inFrom != null ? e.inFrom : (e.dir + 3) % 6) : (e.lastOut != null ? e.lastOut : e.dir);
          const want = -(dirAngle(tgt) - dirAngle(e.dir || 0));
          let cur = u.armA == null ? want : u.armA, dlt = want - cur;
          while (dlt > Math.PI) dlt -= 2 * Math.PI; while (dlt < -Math.PI) dlt += 2 * Math.PI;
          u.armA = cur + dlt * 0.2; P.arm.rotation.y = u.armA;
        }
        // Habitat-Verbund: Verbindungsröhren, Kuppel über der Kuppelstadt
        if (e.kind === 'habitat') {
          const key = (e.cluster || '-') + ':' + (e.links || []).join(',');
          if (u.habKey !== key) {
            u.habKey = key; if (P.links) g.remove(P.links);
            const grp = new T.Group(); P.links = grp; g.add(grp);
            const me = W(e.x, e.y);
            for (const id of e.links || []) {
              if (id < e.id) continue; const o = col.get(id); if (!o) continue;
              const ow = W(o.x, o.y), dx = ow.x - me.x, dz = ow.z - me.z, L = Math.hypot(dx, dz);
              const tube = cyl(0.11, 0.11, L, M.glass, 10); tube.rotation.z = Math.PI / 2; tube.rotation.y = -Math.atan2(dz, dx);
              tube.position.set(dx / 2, 0.22 + (this.tileHeight(o.x, o.y) - this.tileHeight(e.x, e.y)) / 2, dz / 2); grp.add(tube);
              const ring = cyl(0.13, 0.13, 0.05, M.orange, 10); ring.rotation.copy(tube.rotation); ring.position.copy(tube.position); grp.add(ring);
            }
            if (e.cluster === 'stadt' && (e.links || []).length === 6) {
              const dome = new T.Mesh(new T.SphereGeometry(1.45, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), mat(0xbfdbfe, { transparent: true, opacity: 0.22, roughness: 0.1, depthWrite: false }));
              dome.position.y = 0.05; grp.add(dome);
            }
          }
        }
        if (P.grabbers && P.grabbers.length) {
          const tot = C.siloTotal(col.stor(e)); if (u.lastTot == null) u.lastTot = tot;
          if (tot !== u.lastTot) { u.swing = this.time; u.swingIn = tot > u.lastTot; u.lastTot = tot; }
          const k = u.swing ? Math.max(0, 1 - (this.time - u.swing) / 0.6) : 0;
          P.grabbers.forEach(G => { const act = G.isIn === u.swingIn && k > 0; G.arm.rotation.y = act ? Math.sin(k * Math.PI) * 2.6 : 0; G.crate.visible = act; });
        }
        if (e.kind === 'base' && u.lv !== (e.level || 1)) {
          u.lv = e.level || 1; if (P.lv) g.remove(P.lv);
          const L = new T.Group(); P.lv = L; g.add(L);
          if (u.lv >= 2) {   // Stufe 2: Lagertanks und Aufbau
            for (const a of [2.4, 3.9]) { const tk = cyl(0.12, 0.12, 0.34, M.white, 12); tk.position.set(Math.cos(a) * 0.56, 0.17, Math.sin(a) * 0.56); L.add(tk); L.add(at(cyl(0.125, 0.125, 0.04, M.orange, 12), tk.position.x, 0.3, tk.position.z)); }
            L.add(at(cyl(0.2, 0.24, 0.12, M.white, 14), 0, 0.6, 0));
          }
          if (u.lv >= 3) {   // Stufe 3: Ringhalle, Lagerhalle, hoher Funkmast
            const ring = new T.Mesh(new T.TorusGeometry(0.62, 0.05, 6, 24), M.orange); ring.rotation.x = Math.PI / 2; ring.position.y = 0.06; L.add(ring);
            L.add(at(box(0.36, 0.26, 0.24, M.white), -0.48, 0.13, 0.32)); L.add(at(box(0.38, 0.04, 0.26, M.orange), -0.48, 0.27, 0.32));
            L.add(at(cyl(0.02, 0.03, 1.3, M.metal, 6), -0.35, 0.65, -0.35));
            L.add(at(new T.Mesh(new T.SphereGeometry(0.04, 8, 6), mat(0xef4444, { emissive: 0xef4444, emissiveIntensity: 1 })), -0.35, 1.32, -0.35));
          }
        }
        // Anschlüsse (Eingang blau, Ausgang orange) mit Kontrolllampe
        if (e.pin != null || e.pout != null) {
          const ps = col.portState(e), key = e.pin + ':' + e.pout + ':' + ps.in + ':' + ps.out;
          if (u.portKey !== key) { u.portKey = key; buildPorts(P, g, e, ps); }
        }
        if (e.kind === 'belt') {
          // Verlauf neu bauen, wenn sich Ein- oder Ausgang geändert hat (Bogen durchs Sechseck)
          if (col.tick !== u.beltTick || u.beltDir !== e.dir || u.beltN !== col.entities.length || !P.curve) {
            u.beltTick = col.tick; u.beltDir = e.dir; u.beltN = col.entities.length;
            const inK = e.shape === 'y' ? yside(col, e) : beltIn(col, e), key = inK + ':' + e.dir + ':' + (e.shape || '');
            if (u.beltKey !== key) { u.beltKey = key; buildBelt(P, inK, e.dir, e.shape, e.shape === 'y' ? inK : null); }
          }
          g.rotation.y = 0;
          P.item.visible = !!e.item;
          if (e.item) { P.item.material = M['res_' + e.item.res]; const c = curveAt(P.curve, e.item.p); P.item.position.set(c.x, BELT_H + 0.13, c.z); P.item.rotation.y = -c.ang; }
          P.chev.forEach((m, i) => { const c = curveAt(P.curves[i % P.curves.length], (t * 0.5 + i / 3) % 1); m.position.x = c.x; m.position.z = c.z; m.rotation.y = -c.ang; });
        }
        if (e.kind === 'electrolysis') { const on = e.action && e.action.type === 'c_split' && e.busy > 0 && e.need; P.bub.visible = !!on; if (on) P.bub.position.y = 0.75 + ((t * 0.8) % 1) * 0.4; }
        if (e.kind === 'greenhouse') {
          const on = !!e.lamp, dark = 1 - col.daylight();
          P.lamp.material.emissiveIntensity = on ? 1.6 : 0;
          P.glow.material.opacity = on ? 0.18 + 0.32 * dark : 0;     // nachts leuchtet das ganze Gewächshaus
          P.plight.intensity = on ? 0.6 + 1.6 * dark : 0;
          const ph = e.plants == null ? 100 : e.plants, key = Math.round(ph / 10) + (e.plantState || '');
          if (u.plKey !== key) {
            u.plKey = key;
            const c = new T.Color(0x65a30d).lerp(new T.Color(e.plantState === 'cold' ? 0x93c5fd : 0xa16207), (100 - ph) / 110);
            P.plants.forEach(pl => { if (!pl.userData.own) { pl.material = pl.material.clone(); pl.userData.own = true; } pl.material.color.copy(c); pl.scale.setScalar(0.5 + ph / 200); });
          }
        }
        if (e.kind === 'silo') { const S = col.stor(e), k = Math.max(0.05, C.siloTotal(S) / col.storCap(S)); P.level.scale.y = k; P.level.position.y = 0.08 + 0.3 * k; }
                if (e.kind === 'lab') P.light.material.emissiveIntensity = e.researching ? 1 + Math.sin(t * 6) * 0.5 : 0;
        if (e.kind === 'radio') { P.light.material.emissiveIntensity = Math.sin(t * 3) > 0.5 ? 1.5 : 0.1; const k = this.col.lastSignal != null ? (this.col.tick - this.col.lastSignal) / 6 : 9; P.wave.material.opacity = k < 1 ? 0.8 * (1 - k) : 0; P.wave.scale.setScalar(1 + Math.max(0, Math.min(1, k)) * 4); }
        // Schaden
        const dmg = e.hp < 50 && !C.MOB(e.kind) && e.kind !== 'belt';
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
        const colA = this.terrain.geometry.attributes.color, N = col.size, bc = this.baseColors;
        for (let k = 0; k < N * N; k++) {
          const start = this.tileVerts[k * 2]; if (start < 0) continue;
          const seen = !!col.explored[k], f = seen ? 1 : 0.16, fb = seen ? 1 : 0.26;
          for (let v = start; v < start + this.tileVerts[k * 2 + 1]; v++) colA.setXYZ(v, bc[v * 3] * f, bc[v * 3 + 1] * f, bc[v * 3 + 2] * fb);
        }
        colA.needsUpdate = true;
        for (const r of this.rocks.children) r.visible = col.isExplored(r.userData.tile.x, r.userData.tile.y);
        for (const d of this.depMeshes) d.userData.last = -1;
      }
      // Vorkommen schrumpfen
      for (const d of this.depMeshes) {
        const t = d.userData.tile;
        if (t.amount === d.userData.last) continue;
        if (!col.isExplored(d.userData.x, d.userData.y) || t.hidden) { d.visible = false; d.userData.last = t.amount; continue; }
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
      const flareK = this.flareK = (this.flareK || 0) + ((col.superflareActive && col.superflareActive() ? 1 : 0) - (this.flareK || 0)) * 0.05;
      const EU = col.world === 'europa';
      this.sun.intensity = (EU ? 0.9 : 1.8) * light * (1 - 0.75 * stormK) + flareK * (1.5 + Math.random() * 1.2);
      this.sun.color.setHSL(0.08, 0.6, 0.55 + 0.3 * light);
      this.hemi.intensity = 1.0 - 0.1 * light;
      this.hemi.color.setHSL(0.07 + 0.55 * (1 - Math.min(1, light * 4)) * 0, 0.35 + 0.15 * light, 0.42 + 0.2 * light).lerp(new T.Color(0x6b7fb8), (1 - Math.min(1, light * 4)) * 0.6);
      const sky = new T.Color().setHSL(light > 0.02 ? 0.06 : 0.65, 0.5 - 0.2 * stormK, 0.04 + 0.22 * light).lerp(new T.Color(0x7c4a22), stormK * 0.6).lerp(new T.Color(0xfde68a), (this.flareK || 0) * 0.45);
      if (this.jupiter) { this.jupiter.visible = EU; this.stars.visible = EU; }
      if (EU) {
        // schwarzer Himmel, Jupiter groß am Horizont, Sterne
        sky.setRGB(0.01, 0.012, 0.03).lerp(new T.Color(0x1e293b), 0.25 * light);
        this.hemi.color.set(0xcfe3ff); this.hemi.groundColor.set(0x1e293b); this.hemi.intensity = 0.75; this.sun.color.set(0xf8fafc);
        if (!this.jupiter) {
          const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128; const x = cv.getContext('2d');
          const bands = ['#e8d5b0', '#c49a6c', '#f0e2c4', '#a8744a', '#ead7b5', '#b9875a', '#f2e6cc', '#c99f74', '#e4cfa8'];
          bands.forEach((c, i) => { x.fillStyle = c; x.fillRect(0, i * 128 / bands.length, 256, 128 / bands.length + 1); });
          x.fillStyle = '#b5523a'; x.beginPath(); x.ellipse(170, 80, 18, 9, 0, 0, Math.PI * 2); x.fill();
          const tex = new T.CanvasTexture(cv);
          // Jupiter steht groß über dem Horizont: als Bild am oberen Bildrand, über der fernen Eiswüste
          const disc = document.createElement('canvas'); disc.width = disc.height = 256; const d = disc.getContext('2d');
          d.save(); d.beginPath(); d.arc(128, 128, 120, 0, Math.PI * 2); d.clip(); d.drawImage(cv, 0, 0, 256, 128, -20, 0, 296, 256);
          const shade = d.createRadialGradient(90, 90, 20, 128, 128, 130); shade.addColorStop(0, 'rgba(0,0,0,0)'); shade.addColorStop(1, 'rgba(0,0,10,0.75)'); d.fillStyle = shade; d.fillRect(0, 0, 256, 256); d.restore();
          const glow = d.createRadialGradient(128, 128, 118, 128, 128, 128); glow.addColorStop(0, 'rgba(255,235,200,0.5)'); glow.addColorStop(1, 'rgba(255,235,200,0)'); d.fillStyle = glow; d.beginPath(); d.arc(128, 128, 128, 0, Math.PI * 2); d.fill();
          this.jupiter = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(disc), depthTest: false, depthWrite: false, fog: false, transparent: true, opacity: 0.85, toneMapped: false }));
          this.jupiter.renderOrder = 999; this.camera.add(this.jupiter); if (!this.camera.parent) this.scene.add(this.camera);
          const st = new T.BufferGeometry(), pts = [];
          for (let i = 0; i < 900; i++) { const a = Math.random() * Math.PI * 2, e = Math.random() * 1.2 + 0.1, R = 260; pts.push(Math.cos(a) * Math.cos(e) * R, Math.sin(e) * R, Math.sin(a) * Math.cos(e) * R); }
          st.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
          this.stars = new T.Points(st, new T.PointsMaterial({ color: 0xffffff, size: 1.2, sizeAttenuation: false, fog: false })); this.scene.add(this.stars);
        }
        const zz = this.zoom, asp = this._w / this._h;
        this.jupiter.scale.setScalar(zz * 0.55); this.jupiter.position.set(zz * asp * 0.62, zz * 0.72, -60);
        this.stars.visible = false;
      }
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
      this.updateFx(dt); this.fadeTracks(); this.updateBlast(dt); this.updateArtifact();
      this.renderer.render(this.scene, this.camera);
    }
  }
  C.View = View;
})(typeof window !== 'undefined' ? window : globalThis);
