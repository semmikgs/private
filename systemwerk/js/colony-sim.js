/* Systemwerk – Mars-Kolonie (freies Spiel): Simulation
 * Läuft ohne Grafik (testbar mit Node). Jedes Objekt der Kolonie hat ein eigenes Blockly-Programm,
 * alle Programme laufen gleichzeitig. Die Programmausführung nutzt die Generatoren der Systemwerk-Engine.
 */
(function (global) {
  'use strict';
  const SW = global.SW = global.SW || {};
  const C = SW.Colony = SW.Colony || {};

  /* ---------- Konstanten ---------- */
  const REF_IN = 20, SILO_CAP = 60, DEPOT_CAP = 80;
  // Basislager in Ausbaustufen: 40 / 60 / 80 je Sorte
  const GH_CAP = 10, HAB_FOOD = 20;   // Nahrung: Gewächshaus-Puffer, Vorrat je Habitat
  const BLAST_R = 7, BLAST_ALT = 36;   // Staubwolke der Rakete: Radius (Felder) und Höhe, ab der sie entsteht
  const BASE_CAPS = [0, 40, 60, 80], BASE_UP = { 2: { stahl: 15, zelle: 4 }, 3: { stahl: 30, zelle: 8, silizium: 6 } };
  // Anschlüsse: je Gebäude genau ein Eingang und ein Ausgang (Richtung 0–5)
  const PORTS = { greenhouse: { out: 0 }, habitat: { in: 3 }, drill: { out: 0 }, refinery: { in: 3, out: 0 }, silo: { in: 3, out: 0 }, depot: { in: 3, out: 0 }, base: { in: 3, out: 0 } };
  const siloTotal = s => Object.values(s.store || {}).reduce((a, b) => a + b, 0);

  const SOL = 300;                 // Takte pro Sol (Marstag)
  const RES = {
    eis: { name: 'Eis', color: '#bae6fd' }, erz: { name: 'Eisenerz', color: '#b45309' }, silizium: { name: 'Silizium', color: '#a78bfa' },
    stahl: { name: 'Stahl', color: '#cbd5e1' }, wasser: { name: 'Wasser', color: '#38bdf8' }, zelle: { name: 'Solarzelle', color: '#1d4ed8' },
    o2: { name: 'Sauerstoff', color: '#a5f3fc' }, nahrung: { name: 'Nahrung', color: '#84cc16' }
  };
  const RAW = ['eis', 'erz', 'silizium'];
  const RECIPES = {
    stahl: { name: 'Stahl', input: { erz: 2 }, out: 1, ticks: 20, energy: 3 },
    wasser: { name: 'Wasser', input: { eis: 1 }, out: 1, ticks: 10, energy: 1.5 },
    zelle: { name: 'Solarzelle', input: { silizium: 2 }, out: 1, ticks: 30, energy: 4 }
  };
  const KINDS = {
    base: { name: 'Basis', icon: '🏠', cost: null, programmable: true, info: 'Zentrallager und Ladestation. Drohnen liefern hier ab und holen mit „nimm aus Lager“ Material. Per Programm gibt die Basis Material auf ein Band aus.' },
    silo: { name: 'Lagersilo', icon: '🛢️', cost: { stahl: 6 }, programmable: true, info: 'Zwischenlager für 60 Einheiten, z. B. neben einer Fabrik. Bänder liefern hinein, „gib aufs Band“ gibt aus, Drohnen laden ab oder holen.' },
    drone: { name: 'Drohne', icon: '🚁', cost: { stahl: 4, zelle: 1 }, programmable: true, mobile: true, info: 'Fliegt, baut ab und transportiert bis zu 5 Einheiten. Braucht Akku.' },
    rover: { name: 'Rover', icon: '🚙', cost: { stahl: 8, zelle: 2 }, programmable: true, mobile: true, info: 'Erkundungsfahrzeug mit Sensoren: misst Signale von verborgenen Vorkommen und nimmt Bohrproben. Nur so findest du neue Eis-, Erz- und Silizium-Vorkommen. Fährt langsam, braucht wenig Akku.' },
    tower: { name: 'Startturm', icon: '🗼', cost: null, programmable: true, info: 'Start- und Landeturm für die Nachschub-Rakete: fängt die Rakete mit seinen Armen, entlädt und belädt sie und startet sie wieder. Die Landefreigabe kommt von der Kommunikationszentrale.' },
    comms: { name: 'Kommunikationszentrale', icon: '📡', cost: null, programmable: true, info: 'Empfängt die verschlüsselte Landeanfrage der Rakete. Ihr Programm entschlüsselt die Nachricht und sendet die Landefreigabe.' },
    depot: { name: 'Kistenlager', icon: '📦', cost: { stahl: 4 }, programmable: true, info: 'Stellplatz für bis zu 80 Teile in Kisten. Drohnen laden hier ab. Liegt ein Band daneben, nimmt ein kleiner Greifarm Kisten vom Band und legt auf Befehl Kisten aufs Band.' },
    drill: { name: 'Bohrer', icon: '⛏️', cost: { stahl: 5 }, programmable: true, onDeposit: true, info: 'Steht auf einem Vorkommen und bohrt Rohstoffe in seinen Puffer (max. 10).' },
    solar: { name: 'Solarfeld', icon: '☀️', cost: { stahl: 3, zelle: 2 }, programmable: true, info: 'Erzeugt tagsüber Strom. Im Sturm einklappen, sonst wird es beschädigt.' },
    battery: { name: 'Akku', icon: '🔋', cost: { stahl: 4, zelle: 1 }, programmable: false, info: 'Speichert 200 Energie für die Nacht.' },
    refinery: { name: 'Raffinerie', icon: '🏭', cost: { stahl: 8, zelle: 2 }, programmable: true, info: 'Verarbeitet Rohstoffe: Erz → Stahl, Eis → Wasser, Silizium → Solarzelle.' },
    habitat: { name: 'Habitat', icon: '🛖', cost: { stahl: 10, zelle: 2 }, programmable: true, info: 'Wohnmodul für 2 Kolonisten. Braucht Wasser für die Lebenserhaltung und 15–28 °C (Heizung kostet Strom). 3 Habitate, die sich gegenseitig berühren, werden zum Großhabitat (3 Plätze je Modul, hält Wärme besser); 7 als Blume zur Kuppelstadt (4 Plätze).' },
    belt: { name: 'Förderband', icon: '➡️', cost: { stahl: 1 }, programmable: false, directional: true, info: 'Transportiert Material in Pfeilrichtung. Bohrer und Raffinerie legen mit „gib aus“ darauf ab.' },
    sorter: { name: 'Sortierer', icon: '🦾', cost: { stahl: 3, zelle: 1 }, programmable: true, directional: true, info: 'Sortierer mit Greifarm – Verbindungsstück zwischen Bändern: Er nimmt Teile vom ankommenden Band und legt sie auf ein angrenzendes wegführendes Band – welches, bestimmt sein Programm. Ohne Programm: geradeaus.' },
    electrolysis: { name: 'Elektrolyse', icon: '🫧', cost: { stahl: 6, zelle: 2 }, programmable: true, info: 'Spaltet Wasser aus dem Lager in Sauerstoff für die Crew. Braucht viel Strom.' },
    lab: { name: 'Labor', icon: '🔬', cost: { stahl: 8, zelle: 3 }, programmable: true, info: 'Hier forscht die Crew (mindestens 1 Kolonist nötig). Forschungspunkte schalten neue Technik frei.' },
    radio: { name: 'Funkmast', icon: '📡', cost: { stahl: 4, zelle: 2 }, programmable: false, info: 'Mit einem Funkmast können sich alle Objekte Signale schicken.' },
    rtg: { name: 'Kernbatterie', icon: '☢️', cost: { stahl: 10, zelle: 4 }, programmable: false, info: 'Liefert Tag und Nacht gleichmäßig Strom – auch im Sturm.' },
    greenhouse: { name: 'Gewächshaus', icon: '🌱', cost: { stahl: 6, zelle: 1 }, programmable: true, info: 'Lässt mit Wasser und Licht Nahrung wachsen. Die Nahrung muss ins Habitat gebracht werden (Band am Ausgang oder Drohne). Pflanzenlampe: nachts an, sonst erfrieren die Pflanzen – tagsüber aus, sonst verbrennen sie.' },
  };
  const DIFF = {
    entdecker: { name: 'Entdecker', stock: { stahl: 30, zelle: 8, wasser: 6, o2: 10, nahrung: 8 }, stormEvery: [3, 5], stormLen: [40, 70], damage: 0.5, rewind: true, events: 0.5, crew: 0.6, supply: { stahl: 8, zelle: 3, nahrung: 4 } },
    kolonist: { name: 'Kolonist', stock: { stahl: 22, zelle: 5, wasser: 4, o2: 6, nahrung: 5 }, stormEvery: [2, 4], stormLen: [50, 90], damage: 0.8, rewind: true, events: 1, crew: 1, supply: { stahl: 6, zelle: 2, nahrung: 2 } },
    hardcore: { name: 'Hardcore', stock: { stahl: 16, zelle: 4, wasser: 2, o2: 4, nahrung: 3 }, stormEvery: [1.5, 3], stormLen: [60, 110], damage: 1.2, rewind: false, events: 1.6, crew: 1.4, supply: { stahl: 4, zelle: 1, nahrung: 1 } }
  };
  const TARGETS = {
    base: 'Basis', tower: 'Startturm', depot: 'Kistenlager', drill: 'nächster Bohrer', drill_full: 'vollster Bohrer', refinery: 'Raffinerie', silo: 'Lagersilo', habitat: 'Habitat', damaged: 'beschädigtes Gebäude', unexplored: 'unerforschtes Gebiet',
    eis: 'nächstes Eis-Vorkommen', erz: 'nächstes Erz-Vorkommen', silizium: 'nächstes Silizium-Vorkommen', artifact: 'gefundenes Artefakt'
  };
  // Hex-Raster (axiale Koordinaten q = x, r = y, Spitze oben). Nachbarn im Uhrzeigersinn, beginnend im Osten.
  const MOB = k => !!(KINDS[k] && KINDS[k].mobile);   // Drohne, Rover
  const DIRS = [{ x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 1 }, { x: -1, y: 0 }, { x: 0, y: -1 }, { x: 1, y: -1 }];   // O, SO, SW, W, NW, NO
  const SQ = Math.sqrt(3) / 2;
  const HEX = {
    wx: (q, r) => q + r / 2, wz: (q, r) => r * SQ,                       // Weltkoordinaten (Abstand der Feldmitten = 1)
    fromWorld: (x, z) => { const r = z / SQ; return { x: x - r / 2, y: r }; },
    round(q, r) {                                                         // nächstes Feld (Würfel-Rundung)
      const x = q, z = r, y = -x - z;
      let rx = Math.round(x), ry = Math.round(y), rz = Math.round(z);
      const dx = Math.abs(rx - x), dy = Math.abs(ry - y), dz = Math.abs(rz - z);
      if (dx > dy && dx > dz) rx = -ry - rz; else if (dy > dz) ry = -rx - rz; else rz = -rx - ry;
      return { x: rx, y: rz };
    },
    steps: (q1, r1, q2, r2) => (Math.abs(q1 - q2) + Math.abs(q1 + r1 - q2 - r2) + Math.abs(r1 - r2)) / 2,
    dist: (q1, r1, q2, r2) => Math.hypot((q1 - q2) + (r1 - r2) / 2, (r1 - r2) * SQ)
  };
  C.HEX = HEX;
  const NAMES = ['Ada', 'Ben', 'Cem', 'Dana', 'Emil', 'Fatma', 'Gina', 'Hugo', 'Ines', 'Jonas', 'Kira', 'Leon', 'Mia', 'Noah', 'Olga', 'Paul'];
  // Katastrophen: Abstand in Sol (wird mit der Schwierigkeit verkürzt), Vorwarnzeit, Dauer
  const EVENTS = {
    meteor: { name: 'Meteoritenschauer', every: [3, 6], warn: 40, len: 20 },
    cold: { name: 'Kältewelle', every: [4, 7], warn: 60, len: 300 },
    flare: { name: 'Sonneneruption', every: [3, 6], warn: 40, len: 50 },
    defect: { name: 'Defekt', every: [2, 4], warn: 0, len: 1 }
  };
  const TECH = {
    solar2: { name: 'Effiziente Solarzellen', cost: 12, text: 'Solarfelder liefern 30 % mehr Strom.' },
    cargo: { name: 'Große Laderäume', cost: 12, text: 'Drohnen tragen 8 statt 5 Einheiten.' },
    insul: { name: 'Isolierung', cost: 14, text: 'Habitate verlieren nur halb so viel Wärme.' },
    belt2: { name: 'Schnelle Bänder', cost: 14, text: 'Förderbänder laufen fast doppelt so schnell.' },
    radio: { name: 'Funktechnik', cost: 16, text: 'Schaltet den Funkmast frei: Objekte können sich Signale schicken.' },
    recycle: { name: 'Wasserrecycling', cost: 18, req: 'insul', text: 'Die Crew braucht 40 % weniger Wasser.' },
    rtg: { name: 'Kernbatterie', cost: 24, req: 'solar2', text: 'Schaltet die Kernbatterie frei: Dauerstrom auch nachts und im Sturm.' },
    armor: { name: 'Panzerung', cost: 24, req: 'radio', text: 'Meteoriten richten nur halb so viel Schaden an.' }
  };
  // Kampagne: Kapitel schalten Gebäude frei und bringen neue Ziele
  const CHAPTERS = [
    { title: 'Landung', story: 'Der Lander ist sicher aufgesetzt. An Bord: eine Drohne und ein Solarfeld. Programmiere die Drohne, damit die Kolonie Rohstoffe bekommt – und sorge dafür, dass nachts der Strom reicht.',
      unlock: ['drone', 'solar', 'battery'], goals: ['fracht', 'nacht'], storms: false, events: false },
    { title: 'Industrie', story: 'Von Hand abbauen dauert zu lange. Baue Bohrer, eine Raffinerie, Förderbänder und Lager – eine echte Produktionskette.',
      unlock: ['drill', 'refinery', 'belt', 'silo', 'depot'], goals: ['bohrer', 'stahl', 'band'], storms: false, events: false },
    { title: 'Erdshuttle', story: 'Das erste Shuttle von der Erde ist unterwegs! Ab jetzt muss der Startturm programmiert werden: Landeanfrage entschlüsseln, Landung freigeben, Rakete mit den Armen fangen, Fracht entladen – und die Solarfelder vor dem Triebwerksstaub schützen.',
      unlock: [], goals: ['shuttle', 'entladen', 'staubfrei'], storms: false, events: false, supplySoon: true },
    { title: 'Atemluft', story: 'Die ersten Kolonisten kommen bald. Sie brauchen ein warmes Habitat und Sauerstoff – den liefert die Elektrolyse aus Wasser. Und ab jetzt ziehen Staubstürme auf.',
      unlock: ['habitat', 'electrolysis'], goals: ['warm', 'luft', 'sturm'], storms: true, events: false },
    { title: 'Expansion', story: 'Die Vorkommen am Landeplatz gehen zur Neige – für die nächsten Missionen reichen sie nicht. Baue einen Rover: Er misst Signale verborgener Vorkommen. Finde heraus, in welcher Richtung das Signal stärker wird – und nimm dort eine Bohrprobe.',
      unlock: ['rover'], goals: ['fund', 'neuabbau'], storms: true, events: false },
    { title: 'Nahrung', story: 'Kolonisten wollen essen. Baue ein Gewächshaus, achte auf das richtige Licht – und bringe die Ernte ins Habitat.',
      unlock: ['greenhouse'], goals: ['ernte', 'crew'], storms: true, events: false },
    { title: 'Forschung & Funk', story: 'Im Labor wird geforscht, Funk verbindet die Systeme. Doch der Mars zeigt sich von seiner harten Seite: Meteoriten, Kältewellen, Defekte.',
      unlock: ['lab'], goals: ['forschung', 'funk', 'reparatur'], storms: true, events: true },
    { title: 'Logistikzentrum', story: 'Zu viel Handarbeit! Ein Sortierer soll Eis, Erz und Silizium vom Band automatisch in drei getrennte Lager verteilen.',
      unlock: ['sorter'], goals: ['sortiert', 'drei_lager'], storms: true, events: true },
    { title: 'Sonnensturm', story: 'Die Sonde im Orbit meldet: Ein gewaltiger Sonnensturm rast auf den Mars zu. Die Strahlung zerstört offene Solarfelder und fliegende Drohnen. Bringe alles rechtzeitig in Sicherheit – am besten per Funksignal.',
      unlock: [], goals: ['sonnensturm'], storms: false, events: false, superflare: true },
    { title: 'Kuppelstadt', story: 'Aus der Station wird eine Stadt: Sieben Habitate als Blume bilden eine Kuppelstadt. Versorge mindestens 6 Kolonisten.',
      unlock: [], goals: ['stadt'], storms: true, events: true },
    { title: 'Das Artefakt', story: 'Die Rover messen eine fremde Energiequelle – etwas, das nicht vom Mars stammt! Finde das Artefakt, birg es mit dem Rover, bringe es zum Startturm und schicke es mit dem Shuttle zur Erde.',
      unlock: [], goals: ['artefakt'], storms: true, events: false, artifact: true },
    { title: 'Autarkie', story: 'Letzte Prüfung: Die Kolonie soll sich selbst versorgen. Halte mindestens 4 Kolonisten 3 Sol lang gesund – egal, was der Mars schickt.',
      unlock: [], goals: ['autark'], storms: true, events: true }
  ];
  const ALWAYS = ['base'];
  // Welten: Mars und (nach der Kampagne) der Jupitermond Europa
  const WORLDS = {
    mars: { name: 'Mars', light: 1, temp: 0, storms: true, dep: { eis: 4, erz: 4, silizium: 3 } },
    europa: { name: 'Europa', light: 0.35, temp: -80, storms: false, dep: { eis: 9, erz: 2, silizium: 2 },
      story: 'Willkommen auf Europa! Die Sonne ist fünfmal weiter weg – Solarfelder liefern kaum Strom, es ist bitterkalt. Dafür gibt es Eis im Überfluss. Jupiters Strahlung ersetzt die Staubstürme.' }
  };
  Object.assign(C, { WORLDS, GH_CAP, HAB_FOOD, BLAST_R, BLAST_ALT, REF_IN, SILO_CAP, DEPOT_CAP, BASE_CAPS, BASE_UP, PORTS, MOB, siloTotal, SOL, RES, RAW, RECIPES, KINDS, DIFF, TARGETS, DIRS, EVENTS, TECH, CHAPTERS });

  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const dist = (a, b) => HEX.dist(a.x, a.y, b.x, b.y);
  const wd = (x1, y1, x2, y2) => HEX.dist(x1, y1, x2, y2);

  /* ---------- Karte ---------- */
  function makeMap(seed, size, world) {
    const WD = WORLDS[world || 'mars'];
    const rnd = mulberry32(seed);
    const N = size, R = (N - 1) / 2;
    // Value-Noise mit zwei Oktaven (auf Weltkoordinaten)
    const grid = (g) => { const a = []; for (let i = 0; i <= g; i++) { a.push([]); for (let j = 0; j <= g; j++) a[i].push(rnd()); } return a; };
    const g1 = grid(5), g2 = grid(11);
    const sample = (g, n, x, y) => {
      const fx = clamp(x / N * n, 0, n - 0.001), fy = clamp(y / N * n, 0, n - 0.001), ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
      const s = t => t * t * (3 - 2 * t);
      const a = g[iy][ix], b = g[iy][ix + 1], c = g[iy + 1][ix], d = g[iy + 1][ix + 1];
      return (a + (b - a) * s(tx)) * (1 - s(ty)) + (c + (d - c) * s(tx)) * s(ty);
    };
    const tiles = [];
    const c = R;   // Mitte (q = r = R)
    const inMap = (x, y) => x >= 0 && y >= 0 && x < N && y < N && HEX.steps(x, y, c, c) <= R;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      if (!inMap(x, y)) { tiles.push(null); continue; }
      const sx = (HEX.wx(x, y) - R / 2) , sy = HEX.wz(x, y) / SQ;
      let h = sample(g1, 5, sx, sy) * 0.75 + sample(g2, 11, sx, sy) * 0.35;
      const dc = wd(x, y, c, c);
      if (dc < 6) h = h * (dc / 6) + 0.45 * (1 - dc / 6);   // flacher Landeplatz in der Mitte
      tiles.push({ h, type: h > 0.86 ? 'rock' : 'sand', dep: null, amount: 0 });
    }
    const T = (x, y) => inMap(x, y) ? tiles[y * N + x] : null;
    // Krater
    for (let k = 0; k < Math.round(6 * N * N / 1600); k++) {
      const kx = Math.round(rnd() * (N - 1)), ky = Math.round(rnd() * (N - 1)), r = 2 + rnd() * 3;
      if (!inMap(kx, ky) || wd(kx, ky, c, c) < 9) continue;
      for (let y = Math.floor(ky - r - 2); y <= ky + r + 2; y++) for (let x = Math.floor(kx - r - 2); x <= kx + r + 2; x++) {
        const t = T(x, y); if (!t) continue;
        const d = wd(x, y, kx, ky);
        if (d < r) { t.h -= 0.25 * (1 - d / r); t.type = 'sand'; }
        else if (d < r + 1) t.h += 0.08;
      }
    }
    // Vorkommen (Cluster), das erste jeder Sorte in Reichweite der Basis
    const cw = { x: HEX.wx(c, c), z: HEX.wz(c, c) };
    const place = (dep, count, near) => {
      for (let k = 0; k < count; k++) {
        let p, tries = 0;
        do {
          const ang = rnd() * Math.PI * 2, r = near && k === 0 ? 6 + rnd() * 3 : 8 + rnd() * (R - 10);
          const a = HEX.fromWorld(cw.x + Math.cos(ang) * r, cw.z + Math.sin(ang) * r); p = HEX.round(a.x, a.y); tries++;
        } while (tries < 50 && (!T(p.x, p.y) || HEX.steps(p.x, p.y, c, c) > R - 2 || T(p.x, p.y).dep));
        const n = 3 + Math.floor(rnd() * 4);
        for (let i = 0; i < n; i++) {
          const d = DIRS[Math.floor(rnd() * 6)], x = p.x + (i ? d.x : 0), y = p.y + (i ? d.y : 0);
          const t = T(x, y);
          if (!t || wd(x, y, c, c) < 3) continue;
          t.type = 'sand'; t.dep = dep; t.amount = (near && k === 0) ? 70 + Math.floor(rnd() * 50) : 200 + Math.floor(rnd() * 200);   // Landeplatz-Vorkommen sind klein
          t.hidden = !(near && k === 0);   // nur das Landefeld-Vorkommen ist bekannt, den Rest findet der Rover
        }
      }
    };
    const m = Math.max(1, Math.round(N / 40));
    place('eis', WD.dep.eis * m, true); place('erz', WD.dep.erz * m, true); place('silizium', WD.dep.silizium * m, true);
    return { size: N, tiles, center: c };
  }

  /* ---------- Kolonie ---------- */
  class Colony {
    constructor(opts) {
      opts = opts || {};
      this.seed = opts.seed || 1234;
      this.size = opts.size || 73;   // Sechseck mit Radius 36
      this.diffKey = opts.difficulty || 'entdecker';
      this.world = WORLDS[opts.world] ? opts.world : 'mars'; this.W = WORLDS[this.world];
      this.mode = this.world === 'europa' ? 'free' : (opts.mode || 'free');
      this.chapter = 0;
      this.research = { points: 0, done: [] };
      this.signals = {};
      this.diff = DIFF[this.diffKey];
      this.map = makeMap(this.seed, this.size, this.world);
      this.rng = mulberry32(this.seed ^ 0x5eed);
      this.tick = Math.round(SOL * 0.25);   // Start am Morgen
      this.stock = { eis: 0, erz: 0, silizium: 0, stahl: 0, wasser: 0, zelle: 0, o2: 0, nahrung: 0 };
      Object.assign(this.stock, this.diff.stock);
      this.grid = { stored: 80, cap: 100, prod: 0, use: 0, short: false };
      this.entities = [];
      this.nextId = 1;
      this.log = [];
      this.events = [];
      this.storm = null;           // { start, end }
      this.nextStorm = this.tick + this.rollStormGap();
      this.stats = { delivered: {}, produced: {}, shortTicks: 0, beltIn: 0, repaired: 0, o2made: 0, crewDays: 0, died: 0 };
      this.crew = [];
      this.nextSupply = this.tick + Math.round(1.75 * SOL);
      this.ev = {};
      for (const k in EVENTS) this.ev[k] = { next: this.tick + this.rollEvent(k) + SOL, active: null };
      this.crisisCool = 0;
      this.shared = {};
      this.explored = new Uint8Array(this.size * this.size);
      this.goals = C.GOALS ? C.GOALS.map(g => ({ id: g.id, done: false, progress: 0 })) : [];
      if (this.mode === 'campaign') this.nextStorm = this.tick + 99 * SOL;
      const c = this.map.center;
      this.add('base', c, c);
      this.add('drone', c + 1, c);
      this.add('solar', c - 2, c + 1);
      { const tt = this.tileAt(c + 3, c - 2); if (tt) { tt.dep = null; tt.hidden = false; tt.type = 'sand'; } this.add('tower', c + 3, c - 2); }
      { const tt = this.tileAt(c, c - 2); if (tt) { tt.dep = null; tt.hidden = false; tt.type = 'sand'; } this.add('comms', c, c - 2); }
      this.reveal(c, c, 10);
    }

    /* --- Freischaltungen, Forschung, Kapitel --- */
    has(tech) { return this.research.done.includes(tech); }
    unlocked(kind) {
      if (kind === 'radio' && !this.has('radio')) return false;
      if (kind === 'rtg' && !this.has('rtg')) return false;
      if (this.mode !== 'campaign' || kind === 'radio' || kind === 'rtg') return true;
      return ALWAYS.includes(kind) || CHAPTERS.slice(0, this.chapter + 1).some(ch => ch.unlock.includes(kind));
    }
    hazards() {
      if (this.mode === 'tutorial') return { storms: false, events: false };
      if (this.mode !== 'campaign') return { storms: this.W.storms, events: true };
      const ch = CHAPTERS[Math.min(this.chapter, CHAPTERS.length - 1)];
      return { storms: ch.storms, events: ch.events };
    }
    activeGoals() {
      if (this.mode === 'tutorial') return [];
      if (this.mode !== 'campaign') return this.goals;
      const ch = CHAPTERS[this.chapter]; if (!ch) return [];
      return this.goals.filter(g => ch.goals.includes(g.id));
    }
    checkChapter() {
      if (this.mode !== 'campaign' || this.chapter >= CHAPTERS.length) return;
      const ch = CHAPTERS[this.chapter];
      if (!ch.goals.every(id => (this.goals.find(g => g.id === id) || {}).done)) return;
      this.chapter++;
      const next = CHAPTERS[this.chapter];
      if (next) {
        if (next.storms && !ch.storms) this.nextStorm = this.tick + SOL;
        if (next.events && !ch.events) for (const k in this.ev) this.ev[k].next = this.tick + Math.round(SOL * (1 + this.rng())) ;
        if (next.supplySoon && (!this.rocket || this.rocket.phase === 'none')) this.nextSupply = Math.min(this.nextSupply, this.tick + Math.round(SOL / 3));
        if (next.superflare) this.superflare = { warnAt: this.tick + Math.round(SOL * 0.6), start: this.tick + Math.round(SOL * 1.1), len: 120 };
        if (next.artifact) this.placeArtifact();
        this.note('📖 Kapitel ' + (this.chapter + 1) + ': ' + next.title, 'good');
      } else { this.note('🏆 Kampagne geschafft! Die Kolonie ist autark. Neue Welt freigeschaltet: Europa (Jupitermond).', 'good'); this.emit('campaignDone', {}); }
      this.emit('chapter', { n: this.chapter });
    }
    buyTech(id) {
      const t = TECH[id];
      if (!t || this.has(id)) return 'schon erforscht';
      if (t.req && !this.has(t.req)) return 'Zuerst: ' + TECH[t.req].name;
      if (this.research.points < t.cost) return 'Zu wenig Forschungspunkte';
      this.research.points -= t.cost; this.research.done.push(id);
      this.note('🔬 Erforscht: ' + t.name, 'good'); this.emit('tech', { id });
      return null;
    }
    speed(e) { return e.kind === 'rover' ? 0.3 : 0.5; }
    cargoCap(e) { return this.has('cargo') ? 8 : 5; }
    radioOk() { return this.entities.some(e => e.kind === 'radio' && !e.building && e.hp > 0); }
    rollEvent(k) { const [a, b] = EVENTS[k].every; return Math.round((a + this.rng() * (b - a)) * SOL / this.diff.events); }
    rollStormGap() { const [a, b] = this.diff.stormEvery; return Math.round((a + this.rng() * (b - a)) * SOL); }

    /* --- Karte --- */
    tileAt(x, y) { const p = HEX.round(x, y); if (p.x < 0 || p.y < 0 || p.x >= this.size || p.y >= this.size) return null; return this.map.tiles[p.y * this.size + p.x]; }
    entityAt(x, y) { const p = HEX.round(x, y); return this.entities.find(e => !MOB(e.kind) && e.x === p.x && e.y === p.y); }
    canBuild(kind, x, y) {
      const t = this.tileAt(x, y), k = KINDS[kind];
      if (!this.unlocked(kind)) return KINDS[kind].name + ' ist noch nicht freigeschaltet';
      if (MOB(kind)) return null;
      if (!t) return 'außerhalb der Karte';
      if (this.explored && !this.isExplored(x, y)) return 'Dieses Gebiet ist noch nicht erkundet';
      if (t.type === 'rock') return 'Felsen – hier kann nicht gebaut werden';
      if (this.entityAt(x, y)) return 'Feld ist belegt';
      if (k.onDeposit && (!t.dep || t.hidden)) return 'Ein Bohrer muss auf einem bekannten Vorkommen stehen';
      if (!k.onDeposit && t.dep) return 'Auf Vorkommen kann nur ein Bohrer gebaut werden';
      return null;
    }
    affordable(kind) { const cost = KINDS[kind].cost || {}; return Object.keys(cost).every(r => this.stock[r] >= cost[r]); }
    build(kind, x, y, dir, shape) {
      const why = this.canBuild(kind, x, y);
      if (why) return { ok: false, msg: why };
      if (!this.affordable(kind)) return { ok: false, msg: 'Nicht genug Material' };
      const cost = KINDS[kind].cost || {};
      for (const r in cost) this.stock[r] -= cost[r];
      let e;
      if (MOB(kind)) { const b = this.base(), d = DIRS[Math.floor(this.rng() * 6)]; e = this.add(kind, b.x + d.x * 0.6, b.y + d.y * 0.6); }
      else { const p = HEX.round(x, y); e = this.add(kind, p.x, p.y, KINDS[kind].directional ? Object.assign({ dir: (dir || 0) % 6 }, shape ? { shape } : {}) : null); e.building = kind === 'belt' ? 3 : 30; }
      if (this.shareOff && this.shareOff[kind]) e.own = true;
      if (kind === 'belt') this.autoPorts(e);
      if (!e.own && this.shared[kind] && this.shared[kind].state && this.compile) { try { this.setProgram(e.id, this.compile(this.shared[kind].state), this.shared[kind].state); } catch (err) { /* */ } }
      this.note('🛠 ' + e.label + ' gebaut.' + (this.shared[kind] && !e.own ? ' Es übernimmt das gemeinsame Programm.' : ''));
      this.emit('build', { id: e.id });
      return { ok: true, entity: e };
    }
    // Sortierer oder Y-Weiche in einen bestehenden Bandstrang einsetzen: ersetzt das Band, übernimmt seine Richtung
    insertInto(kind, x, y, shape) {
      const old = this.entities.find(e => e.kind === 'belt' && e.x === x && e.y === y && !e.building);
      if (!old) return null;
      const cost = KINDS[kind].cost || {}, back = KINDS.belt.cost || {};
      for (const r in cost) if ((this.stock[r] || 0) + (back[r] || 0) < cost[r]) return { ok: false, msg: 'Nicht genug Material' };
      for (const r in back) this.stock[r] += back[r];          // Band voll zurück
      const item = old.item;
      this.entities = this.entities.filter(e => e !== old);
      const r = this.build(kind, x, y, old.dir, shape);
      if (r.ok) { r.entity.item = item || null; r.entity.building = Math.min(r.entity.building, 6); }
      return r;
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
      if (MOB(kind)) Object.assign(e, { battery: 100, cargo: null, target: null, heading: 0 });
      if (kind === 'drill') Object.assign(e, { buffer: 0, res: (this.tileAt(x, y) || {}).dep, drilling: false });
      if (kind === 'solar') Object.assign(e, { open: true });
      if (kind === 'refinery') Object.assign(e, { input: { eis: 0, erz: 0, silizium: 0 }, output: null, outN: 0, recipe: null });
      if (kind === 'silo' || kind === 'depot') Object.assign(e, { store: {} });
      if (kind === 'habitat') Object.assign(e, { temp: 18, heat: 0 });
      if (kind === 'tower') Object.assign(e, { arms: 'open' });
      if (kind === 'base') e.level = 1;
      if (kind === 'belt' || kind === 'sorter') Object.assign(e, { dir: e.dir || 0, item: null });
      if (PORTS[kind]) { if (PORTS[kind].in != null && e.pin == null) e.pin = PORTS[kind].in; if (e.pout == null) e.pout = PORTS[kind].out; }
      if (kind === 'greenhouse') Object.assign(e, { lamp: false, growth: 0, food: 0, plants: 100 });
      if (kind === 'habitat') e.food = 0;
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
    sunlight() { return this.daylight() * this.W.light; }   // was an Licht ankommt (Europa: schwach)
    outsideTemp() { return this.W.temp - 80 + 60 * this.daylight() - (this.storm ? 10 : 0) - (this.ev && this.ev.cold.active ? 30 : 0); }
    stormActive() { return !!this.storm; }
    stormWarning() { return !this.storm && this.nextStorm - this.tick <= 60; }

    updateWeather() {
      if (!this.storm && !this.hazards().storms) { if (this.nextStorm - this.tick < SOL) this.nextStorm = this.tick + SOL; return; }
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
      const light = this.sunlight() * (this.storm ? 0.15 : 1);
      for (const e of this.entities) {
        if (e.building) continue;
        if (e.kind === 'solar' && e.open && e.hp > 0) p += 0.55 * (this.has('solar2') ? 1.3 : 1) * light * e.hp / 100 * (1 - 0.8 * (e.dust || 0) / 100);   // Staub schluckt Licht
        if (e.kind === 'rtg' && e.hp > 0) p += 0.4 * e.hp / 100;
        if (e.kind === 'solar' && e.open && this.storm && e.hp > 0) {
          e.hp = Math.max(0, e.hp - this.diff.damage);
          if (e.hp === 0) { this.note('💥 ' + e.label + ' wurde vom Sturm zerstört! (Reparieren kostet Stahl)', 'bad'); this.emit('broken', { id: e.id }); }
          this.stormDamage = true;
        }
      }
      g.prod = p;
      g.stored = Math.min(g.cap, g.stored + p);
      // Grundverbrauch
      const idle = { refinery: 0.03, drill: 0.01, habitat: 0.02, electrolysis: 0.02, greenhouse: 0.01, sorter: 0.005, lab: 0.02, radio: 0.01 };
      for (const e of this.entities) {
        if (e.building) continue;
        if (idle[e.kind]) this.draw(idle[e.kind]);
        if (e.kind === 'greenhouse' && e.lamp) this.draw(0.06);
        if (e.kind === 'greenhouse' && !e.building) {
          const day = this.sunlight() >= 0.3 && !this.storm, lit = e.lamp && this.grid.stored > 0.5;
          const was = e.plantState;
          if (day && lit) { e.plants = Math.max(0, e.plants - 0.25); e.plantState = 'hot'; }
          else if (!day && !lit) { e.plants = Math.max(0, e.plants - 0.2); e.plantState = 'cold'; }
          else { e.plants = Math.min(100, e.plants + 0.05); e.plantState = 'ok'; }
          if (e.plantState !== 'ok' && was !== e.plantState && e.plants < 90) this.note(e.plantState === 'hot' ? '🔆 ' + e.label + ': Lampe am Tag – die Pflanzen verbrennen!' : '🥶 ' + e.label + ': nachts ohne Lampe – die Pflanzen erfrieren!', 'warn');
        }
      }
    }

    /* --- Programme --- */
    // Programm für alle Objekte dieser Art (außer denen mit eigenem Programm)
    setSharedProgram(kind, program, state) {
      this.shared[kind] = { state };
      for (const e of this.entities) if (e.kind === kind && !e.own) { e.draft = null; e.dirty = false; this.setProgram(e.id, program, state); }
    }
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
      if (e.hp <= 0 && !MOB(e.kind)) { e.status = 'defekt – Reparatur nötig'; return; }
      if (e.busy > 0) {
        if (!this.continueAction(e)) return;
        e.busy--;
        if (e.busy > 0) return;
        if (e.retry) {
          if (e.abortAfter && e.blockedSince != null && this.tick - e.blockedSince >= e.abortAfter) {
            // Abbruch-Regel: blockierten Auftrag aufgeben, Programm läuft weiter
            this.note('⛔ ' + e.label + ': Auftrag abgebrochen (' + (e.status || 'blockiert') + ')', 'warn');
            this.stats.aborted = (this.stats.aborted || 0) + 1;
            e.retry = false; e.status = null; e.blockedSince = null; e.action = { type: 'aborted' };
          } else {
            e.retry = false; this.beginAction(e, e.action); e.workTotal = e.busy;
            if (e.status && e.blockedSince == null) e.blockedSince = this.tick; else if (!e.status) e.blockedSince = null;
            return;
          }
        }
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
      e.workTotal = e.busy;   // für die Fortschrittsanzeige
      e.blockedSince = e.retry && e.status ? this.tick : null;
    }

    // Ziele für Drohnen
    findTarget(e, t) {
      const list = this.entities.filter(x => !x.building);
      const nearest = arr => arr.sort((a, b) => dist(e, a) - dist(e, b))[0] || null;
      if (t === 'base') return this.base();
      if (t === 'drill') return nearest(list.filter(x => x.kind === 'drill'));
      if (t === 'drill_full') return list.filter(x => x.kind === 'drill').sort((a, b) => b.buffer - a.buffer || dist(e, a) - dist(e, b))[0] || null;
      if (t === 'silo') return nearest(list.filter(x => x.kind === 'silo'));
      if (t === 'depot') return nearest(list.filter(x => x.kind === 'depot'));
      if (t === 'tower') return nearest(list.filter(x => x.kind === 'tower'));
      if (t === 'artifact') { const A = this.artifact; return A && A.state === 'found' ? { x: A.x, y: A.y } : null; }
      if (t === 'refinery') return nearest(list.filter(x => x.kind === 'refinery'));
      if (t === 'habitat') return nearest(list.filter(x => x.kind === 'habitat'));
      if (t === 'unexplored') {
        // nächstes unerforschtes Feld am Rand des Bekannten (nahe der Drohne)
        const N = this.size; let best = null, bd = 1e9;
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
          if (!this.map.tiles[y * N + x] || this.explored[y * N + x]) continue;
          const d = wd(x, y, e.x, e.y) + 0.3 * wd(x, y, this.base().x, this.base().y);
          if (d < bd) { bd = d; best = { x, y }; }
        }
        return best;
      }
      if (t === 'damaged') return list.filter(x => !MOB(x.kind) && x.kind !== 'belt' && x.hp < 100).sort((a, b) => a.hp - b.hp || dist(e, a) - dist(e, b))[0] || null;
      if (RAW.includes(t)) {
        let best = null, bd = 1e9;
        for (let y = 0; y < this.size; y++) for (let x = 0; x < this.size; x++) {
          const tile = this.map.tiles[y * this.size + x];
          if (tile && tile.dep === t && !tile.hidden && tile.amount > 0 && this.explored[y * this.size + x] && !this.entityAt(x, y)) { const d = wd(x, y, e.x, e.y); if (d < bd) { bd = d; best = { x, y, deposit: true }; } }
        }
        return best;
      }
      return null;
    }
    /* --- Erkundung --- */
    isExplored(x, y) { const p = HEX.round(x, y); return p.x >= 0 && p.y >= 0 && p.x < this.size && p.y < this.size && !!this.explored[p.y * this.size + p.x]; }
    reveal(cx, cy, r) {
      const N = this.size; let n = 0;
      for (let y = Math.max(0, Math.floor(cy - r - 1)); y <= Math.min(N - 1, Math.ceil(cy + r + 1)); y++)
        for (let x = Math.max(0, Math.floor(cx - r - 1)); x <= Math.min(N - 1, Math.ceil(cx + r + 1)); x++)
          if (!this.explored[y * N + x] && this.map.tiles[y * N + x] && wd(x, y, cx, cy) <= r) { this.explored[y * N + x] = 1; n++; }
      if (n) { this.exploredVersion = (this.exploredVersion || 0) + 1; this.stats.explored = (this.stats.explored || 0) + n; }
    }
    updateReveal() {
      if (this.tick % 2) return;
      for (const e of this.entities) {
        if (e.building) continue;
        const r = e.kind === 'base' ? 10 : e.kind === 'drone' ? 3.5 : e.kind === 'rover' ? 4 : e.kind === 'radio' ? 8 : 2.5;
        this.reveal(e.x, e.y, r);
      }
    }
    // Gebäude, an dem die Drohne gerade steht
    hereBuilding(e) { return this.entities.find(x => !MOB(x.kind) && !x.building && wd(x.x, x.y, e.x, e.y) < 0.6) || null; }

    beginAction(e, n) {
      e.action = n; e.blockId = n.id;
      const err = msg => this.fault(e, msg, n.id);
      const drone = e.kind === 'drone', mobile = MOB(e.kind);
      switch (n.type) {
        case 'tick': e.busy = 1; return;
        case 'wait': e.busy = Math.max(1, Math.round(n.ticks || 1)); return;
        case 'stop': this.stopProgram(e); return;
        case 'c_fly': case 'c_drive': case 'c_drive_dir': {
          if (n.type === 'c_fly' && e.kind !== 'drone') return err(e.kind === 'rover' ? 'Ein Rover kann nicht fliegen – nimm „fahre zu“.' : 'Nur Drohnen können fliegen.');
          if (n.type !== 'c_fly' && e.kind !== 'rover') return err(e.kind === 'drone' ? 'Eine Drohne fährt nicht – nimm „fliege zu“.' : 'Nur ein Rover kann fahren.');
          const t = n.type === 'c_drive_dir' ? this.driveTarget(e, n) : this.findTarget(e, n.target);
          if (t && t.error) return err(t.error);
          if (!t) { e.retry = true; e.busy = 5; e.status = 'wartet: kein Ziel „' + (TARGETS[n.target] || n.target) + '“'; return; }
          e.status = null;
          e.target = { x: t.x, y: t.y };
          const d = wd(t.x, t.y, e.x, e.y);
          e.busy = Math.max(1, Math.ceil(d / this.speed(e)));
          if (d > 0.01) e.heading = Math.atan2(HEX.wz(t.x, t.y) - HEX.wz(e.x, e.y), HEX.wx(t.x, t.y) - HEX.wx(e.x, e.y));
          return;
        }
        case 'c_mine': {
          if (!drone) return err('Nur Drohnen können abbauen.');
          const tile = this.tileAt(e.x, e.y);
          const pr = HEX.round(e.x, e.y);
          if (!tile || !tile.dep || tile.hidden || wd(pr.x, pr.y, e.x, e.y) > 0.3) return err('Hier ist kein Vorkommen – fliege zuerst zu einem.');
          if (tile.amount <= 0) return err('Dieses Vorkommen ist erschöpft.');
          if (e.cargo && (e.cargo.res !== tile.dep)) return err('Die Drohne' + ' hat schon ' + RES[e.cargo.res].name + ' geladen.');
          if (e.cargo && e.cargo.n >= this.cargoCap(e)) return err('Der Laderaum ist voll (' + this.cargoCap(e) + ').');
          if (e.battery < 2) return err('Der Akku ist zu leer zum Abbauen.');
          e.battery -= 2;
          e.busy = 12;
          return;
        }
        case 'c_pickup': {
          if (!drone) return err('Nur Drohnen können eine Kiste aufnehmen.');
          const b = this.hereBuilding(e);
          if (!b) { const t = this.tileAt(e.x, e.y); return err(t && t.dep ? '„baue ab“ lädt das Material schon selbst ein. „nimm Kiste auf“ brauchst du nur an einem Bohrer oder einer Raffinerie.' : 'Hier steht kein Gebäude, von dem du eine Kiste aufnehmen kannst (Bohrer oder Raffinerie).'); }
          let res = null, avail = 0;
          if (b.kind === 'drill') { res = b.res; avail = b.buffer; }
          else if (b.kind === 'depot' || b.kind === 'silo') return err('Aus ' + b.label + ' holst du mit „nimm aus Lager …“ – dort wählst du, was.');
          else if (b.kind === 'refinery') { res = b.output; avail = b.outN; }
          else if (b.kind === 'greenhouse') { res = 'nahrung'; avail = Math.floor(b.food || 0); }
          else if (b.kind === 'base') return err('Aus der Basis kann nichts aufgenommen werden – sie ist das Lager.');
          else return err(b.label + ' hat nichts zum Aufnehmen.');
          if (!avail) { e.busy = 1; return; }    // nichts da: kurz warten, nichts passiert
          if (e.cargo && e.cargo.res !== res) return err('Die Drohne' + ' hat schon ' + RES[e.cargo.res].name + ' geladen.');
          const n2 = Math.min(avail, this.cargoCap(e) - (e.cargo ? e.cargo.n : 0));
          if (n2 <= 0) return err('Der Laderaum ist voll (' + this.cargoCap(e) + ').');
          if (b.kind === 'drill') b.buffer -= n2; else if (b.kind === 'greenhouse') b.food -= n2; else { b.outN -= n2; if (!b.outN) b.output = null; }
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
            const room = this.baseRoom(e.cargo.res);
            if (room < 1) { e.busy = 2; e.retry = true; e.status = 'blockiert: Basislager voll (' + this.baseCap() + ' ' + RES[e.cargo.res].name + ') – baue ein Lagersilo'; return; }
            const n2 = Math.min(room, e.cargo.n);
            this.stock[e.cargo.res] += n2;
            this.stats.delivered[e.cargo.res] = (this.stats.delivered[e.cargo.res] || 0) + n2;
            this.emit('deliver', { res: e.cargo.res, n: n2 });
            e.status = null;
            if (n2 < e.cargo.n) { e.cargo.n -= n2; e.busy = 4; e.retry = true; return; }   // Rest später
          } else if (b.kind === 'refinery') {
            if (!RAW.includes(e.cargo.res)) return err('Die Raffinerie nimmt nur Rohstoffe an (Eis, Erz, Silizium).');
            if (b.input[e.cargo.res] + e.cargo.n > REF_IN) return err('Der Eingang der Raffinerie ist voll (' + REF_IN + ' ' + RES[e.cargo.res].name + ').');
            b.input[e.cargo.res] += e.cargo.n;
          } else if (b.kind === 'habitat') {
            if (e.cargo.res !== 'nahrung') return err('Ins Habitat kommt nur Nahrung.');
            const room = HAB_FOOD - Math.floor(b.food || 0); if (room < 1) { e.busy = 2; e.retry = true; e.status = 'blockiert: Vorratsraum im ' + b.label + ' voll'; return; }
            const n2 = Math.min(room, e.cargo.n); b.food = (b.food || 0) + n2; e.status = null; this.stats.fedHab = (this.stats.fedHab || 0) + n2;
            if (n2 < e.cargo.n) { e.cargo.n -= n2; e.busy = 4; return; }
          } else if (b.kind === 'silo' || b.kind === 'depot') {
            const S = this.stor(b), cap = this.storCap(S);
            if (siloTotal(S) + e.cargo.n > cap) return err(S.label + ' ist voll (' + cap + ').');
            S.store[e.cargo.res] = (S.store[e.cargo.res] || 0) + e.cargo.n;
          } else return err(b.label + ' nimmt nichts an. Abladen geht an der Basis, einem Lagersilo, einem Kistenlager oder der Raffinerie.');
          e.cargo = null;
          e.busy = 4;
          return;
        }
        case 'c_take': {
          if (!drone) return err('Nur Drohnen können etwas aus dem Lager holen.');
          const b = this.hereBuilding(e);
          if (!b || !['base', 'silo', 'depot'].includes(b.kind)) return err('Aus dem Lager holen geht nur an der Basis, einem Lagersilo oder einem Kistenlager.');
          const res = n.res;
          if (e.cargo && e.cargo.res !== res) return err('Die Drohne' + ' hat schon ' + RES[e.cargo.res].name + ' geladen.');
          const S = this.stor(b), have = b.kind === 'base' ? Math.floor(this.stock[res]) : (S.store[res] || 0);
          const n2 = Math.min(have, this.cargoCap(e) - (e.cargo ? e.cargo.n : 0));
          if (n2 <= 0) { e.busy = 2; e.status = have ? 'Laderaum voll' : 'wartet: kein ' + RES[res].name + ' im Lager'; return; }
          e.status = null;
          if (b.kind === 'base') this.stock[res] -= n2; else S.store[res] -= n2;
          e.cargo = { res, n: (e.cargo ? e.cargo.n : 0) + n2 };
          e.busy = 4;
          return;
        }
        case 'c_store_out': {
          if (!['base', 'silo', 'depot'].includes(e.kind)) return err('Nur die Basis und Lager geben Material aufs Band.');
          const res = n.res;
          const S = this.stor(e), have = e.kind === 'base' ? Math.floor(this.stock[res]) : (S.store[res] || 0);
          if (have < 1) { e.busy = 2; e.status = 'wartet: kein ' + RES[res].name + ' im Lager'; return; }
          const belt = this.outBelt(S);
          if (!belt) { e.busy = 2; e.retry = true; e.status = 'blockiert: kein Förderband am Ausgang von ' + S.label; return; }
          e.status = null;
          if (belt.item || belt.building) { e.busy = 1; e.status = 'wartet: Band belegt'; return; }
          e.status = null;
          if (e.kind === 'base') this.stock[res] -= 1; else S.store[res] -= 1;
          belt.item = { res, p: 0 };
          e.busy = 3;
          return;
        }
        case 'c_charge': {
          if (!mobile) return err('Nur Drohnen und Rover haben einen Akku.');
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
          e.busy = this.slow(e, 10); e.needTicks = e.busy; e.need = 1.5; e.drilling = true;
          return;
        }
        case 'c_panels': {
          if (e.kind !== 'solar') return err('Nur ein Solarfeld kann sich ein- und ausklappen.');
          const open = n.state === 'out';
          if (e.open !== open) { e.open = open; e.anim = { start: this.tick, open }; e.busy = 5; if (open && e.dust) e.dust = Math.round(e.dust * 0.3); } else e.busy = 1;   // Einfahren schüttelt Staub ab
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
        case 'c_research': {
          if (e.kind !== 'lab') return err('Nur im Labor kann geforscht werden.');
          if (!this.crew.length) { e.busy = 5; e.status = 'wartet: keine Crew zum Forschen'; return; }
          e.status = null; e.need = 3; e.needTicks = this.slow(e, 30); e.busy = e.needTicks; e.researching = true;
          return;
        }
        case 'c_signal': {
          if (!this.radioOk()) return err('Ohne Funkmast können keine Signale gesendet werden.');
          const nm = String(n.name || 'signal');
          const sg = this.signals[nm] = this.signals[nm] || { count: 0, last: -99 };
          sg.count++; sg.last = this.tick;
          this.stats.signals = (this.stats.signals || 0) + 1;
          this.emit('signal', { id: e.id, name: nm }); this.lastSignal = this.tick;
          e.busy = 1;
          return;
        }
        case 'c_wait_signal': {
          if (!this.radioOk()) return err('Ohne Funkmast kommen keine Signale an.');
          const nm = String(n.name || 'signal');
          e.waitFrom = (this.signals[nm] || { count: 0 }).count;
          e.waiting = true; e.status = 'wartet auf Signal „' + nm + '“';
          return;
        }
        case 'c_output': {
          if (e.kind !== 'drill' && e.kind !== 'refinery') return err('Nur Bohrer und Raffinerie können etwas ausgeben.');
          const has = e.kind === 'drill' ? e.buffer : e.outN;
          if (!has) { e.busy = 1; return; }
          const belt = this.outBelt(e);
          // kein Band am Ausgang: warten (blockiert) statt abbrechen – sobald ein Band angeschlossen wird, geht es weiter
          if (!belt) { e.busy = 2; e.retry = true; e.status = 'blockiert: kein Förderband am Ausgang (oranger Anschluss)'; return; }
          e.status = null;
          if (belt.item || belt.building) { e.busy = 1; return; }   // Band belegt: warten
          const res = e.kind === 'drill' ? e.res : e.output;
          if (e.kind === 'drill') e.buffer--; else { e.outN--; if (!e.outN) e.output = null; }
          belt.item = { res, p: 0 };
          e.busy = 3;
          return;
        }
        case 'c_sort': {
          if (e.kind !== 'sorter') return err('Nur ein Sortierer kann Teile weitergeben.');
          if (!e.item) { e.busy = 1; return; }
          let ok = false;
          if (n.way === 'any') {   // nächstes freie, wegführende Band (reihum)
            for (let k = 1; k <= 6 && !ok; k++) { const d = ((e.lastOut == null ? e.dir - 1 : e.lastOut) + k + 6) % 6; if (d === e.inFrom) continue; if (this.pushFrom(e, d)) { ok = true; e.lastOut = d; } }
          } else {
            const d = (e.dir + ({ straight: 0, right: 1, sharp_right: 2, left: 5, sharp_left: 4 })[n.way]) % 6;
            ok = this.pushFrom(e, d); if (ok) e.lastOut = d;
          }
          if (!ok) { e.busy = 1; return; }
          this.stats.sorted = (this.stats.sorted || 0) + 1;
          e.busy = 2;
          return;
        }
        case 'c_split': {
          if (e.kind !== 'electrolysis') return err('Nur die Elektrolyse kann Wasser spalten.');
          if (this.stock.wasser < 1) { e.busy = 1; e.status = 'wartet: kein Wasser im Lager'; return; }
          e.status = null;
          this.stock.wasser -= 1; e.need = 4; e.busy = this.slow(e, 15);
          return;
        }
        case 'c_grow': {
          if (e.kind !== 'greenhouse') return err('Nur im Gewächshaus wächst etwas.');
          if (this.stock.wasser < 1) { e.busy = 1; e.status = 'wartet: kein Wasser im Lager'; return; }
          if (!this.plantLight(e)) { e.busy = 1; e.status = 'wartet: zu dunkel'; return; }
          if ((e.plants || 0) < 5) { e.busy = 2; e.status = 'wartet: Pflanzen müssen sich erholen'; return; }
          if ((e.food || 0) >= GH_CAP) { e.busy = 2; e.retry = true; e.status = 'blockiert: Ernte abholen (' + GH_CAP + ' Nahrung im Gewächshaus)'; return; }
          e.status = null;
          this.stock.wasser -= 1; e.busy = this.slow(e, 40); e.growing = true;
          return;
        }
        case 'c_lamp': {
          if (e.kind !== 'greenhouse') return err('Nur das Gewächshaus hat eine Pflanzenlampe.');
          e.lamp = n.on; e.busy = 1;
          return;
        }
        case 'c_repair': {
          if (!drone) return err('Nur Drohnen können reparieren.');
          const b = this.hereBuilding(e);
          if (!b) return err('Hier steht kein Gebäude zum Reparieren.');
          if (b.hp >= 100) { e.busy = 1; return; }
          if (this.stock.stahl < 1) return err('Für die Reparatur fehlt Stahl im Lager.');
          if (e.battery < 2) return err('Der Akku ist zu leer zum Reparieren.');
          this.stock.stahl -= 1; e.battery -= 2; e.repairing = b.id;
          e.busy = 10;
          return;
        }
        case 'read': e.busy = 1; return;
        case 'write': if (this.cipher) this.cipher.output += n.text; e.busy = 1; return;
        case 'clear': if (this.cipher) this.cipher.output = ''; e.busy = 1; return;
        case 'c_clearance': case 'c_catch': case 'c_arms_open': case 'c_unload_rocket': case 'c_load_rocket': case 'c_launch': case 'c_load_artifact': {
          if (n.type === 'c_clearance' && e.kind !== 'comms') return err('Die Landefreigabe sendet die Kommunikationszentrale.');
          if (n.type !== 'c_clearance' && e.kind !== 'tower') return err('Das kann nur der Startturm.');
          const R = this.rocket || { phase: 'none' };
          if (n.type === 'c_clearance') {
            if (R.phase !== 'wait') { e.busy = 2; e.retry = true; e.status = 'wartet: keine Landeanfrage'; return; }
            e.status = null;
            const got = (this.cipher ? this.cipher.output : '').trim().toUpperCase();
            R.lastSent = got; R.lastOk = got === R.msg.plain; R.sentAt = this.tick;
            if (got === R.msg.plain) { R.phase = 'descent'; R.alt = 120; this.note('✅ Landefreigabe korrekt: „' + got + '“ – die Rakete sinkt. Fangarme rechtzeitig schließen!', 'good'); this.stats.decoded = (this.stats.decoded || 0) + 1; }
            else { R.fails++; this.note('❌ Falsche Landefreigabe „' + got + '“ – die Rakete wartet weiter.', 'warn'); if (this.cipher) this.cipher.output = ''; }
            e.busy = 4; return;
          }
          if (n.type === 'c_catch') { e.arms = 'closed'; e.busy = 1; return; }
          if (n.type === 'c_arms_open') { e.arms = 'open'; e.busy = 2; return; }
          if (n.type === 'c_launch') {
            if (R.phase !== 'landed') { e.busy = 2; e.retry = true; e.status = 'wartet: keine Rakete am Turm'; return; }
            e.status = null; R.phase = 'launch'; e.arms = 'open';
            const sent = R.samples || 0; if (sent) { this.research.points += sent * 2; this.note('🚀 Rakete gestartet – ' + sent + ' Probenkisten zur Erde (+' + (sent * 2) + ' Forschungspunkte).', 'good'); } else this.note('🚀 Rakete gestartet.', 'info');
            if (R.artifact) { R.artifact = false; if (this.artifact) this.artifact.state = 'sent'; this.stats.artifactSent = 1; this.note('🌍 Das Artefakt ist auf dem Weg zur Erde! Die ganze Menschheit schaut auf eure Kolonie.', 'good'); this.emit('artifact', {}); }
            R.samples = 0; e.busy = 4; return;
          }
          if (R.phase !== 'landed') { e.busy = 2; e.retry = true; e.status = 'wartet: keine Rakete am Turm'; return; }
          e.status = null;
          if (n.type === 'c_unload_rocket') {
            const left = Object.keys(R.cargo).filter(r => R.cargo[r] > 0);
            if (!left.length) { e.busy = 1; return; }
            const r = left[0];
            let dest = null, room = 0;
            if (n.dest === 'base') { dest = this.base(); room = this.baseRoom(r); }
            else { dest = this.stor(this.findTarget(e, n.dest)); if (dest) room = this.storCap(dest) - siloTotal(dest); }
            if (!dest) return err('Es gibt kein Ziel „' + TARGETS[n.dest] + '“.');
            const k = Math.min(10, R.cargo[r], room);
            if (k <= 0) { e.busy = 2; e.retry = true; e.status = 'blockiert: ' + TARGETS[n.dest] + ' voll'; return; }
            R.cargo[r] -= k;
            if (n.dest === 'base') this.stock[r] += k; else dest.store[r] = (dest.store[r] || 0) + k;
            this.stats.unloaded = (this.stats.unloaded || 0) + k;
            e.busy = 6; return;
          }
          if (n.type === 'c_load_artifact') {
            const A = this.artifact;
            if (!A || A.state !== 'tower') return err('An der Startrampe steht kein Artefakt – der Rover muss es bringen.');
            A.state = 'aboard'; R.artifact = true; e.busy = 12; this.note('🛸 Artefakt verladen. Jetzt die Rakete starten!', 'good'); return;
          }
          if (n.type === 'c_load_rocket') {
            const r = n.res;
            if (Math.floor(this.stock[r]) < 5) { e.busy = 2; e.retry = true; e.status = 'blockiert: zu wenig ' + RES[r].name + ' im Lager (5 nötig)'; return; }
            e.status = null; this.stock[r] -= 5; R.samples = (R.samples || 0) + 1; e.busy = 6; return;
          }
          return;
        }
        case 'c_drive_alien': {
          if (e.kind !== 'rover') return err('Nur ein Rover kann fahren.');
          const A = this.artifact; if (!A || !['hidden', 'found'].includes(A.state)) return err('Kein Alien-Signal.');
          const p = HEX.round(e.x, e.y), ang = Math.atan2(HEX.wz(A.x, A.y) - HEX.wz(p.x, p.y), HEX.wx(A.x, A.y) - HEX.wx(p.x, p.y));
          return this.beginAction(e, { type: 'c_drive_dir', n: n.n, dir: String(((Math.round(ang / (Math.PI / 3)) % 6) + 6) % 6), id: n.id });
        }
        case 'c_grab': {
          if (e.kind !== 'rover') return err('Nur ein Rover kann das Artefakt tragen.');
          const A = this.artifact;
          if (!A || A.state !== 'found' || wd(A.x, A.y, e.x, e.y) > 0.8) return err('Hier liegt kein gefundenes Artefakt. Erst finden (Bohrprobe), dann genau hinfahren.');
          A.state = 'carried'; A.by = e.id; e.busy = 10; this.note('🛸 ' + e.label + ' hat das Artefakt geladen. Ab zum Startturm!', 'good');
          return;
        }
        case 'c_drop': {
          if (e.kind !== 'rover') return err('Nur ein Rover trägt das Artefakt.');
          const A = this.artifact; if (!A || A.state !== 'carried' || A.by !== e.id) return err('Der Rover trägt kein Artefakt.');
          const tw = this.tower(), p = HEX.round(e.x, e.y);
          if (tw && wd(tw.x, tw.y, e.x, e.y) <= 1.6) { A.state = 'tower'; A.x = tw.x; A.y = tw.y; this.note('🛸 Das Artefakt steht an der Startrampe. Der Startturm kann es in die Rakete laden.', 'good'); }
          else { A.state = 'found'; A.x = p.x; A.y = p.y; }
          A.by = null; e.busy = 8; return;
        }
        case 'c_turn': {
          if (e.kind !== 'rover') return err('Nur ein Rover kann sich drehen.');
          e.rdir = ((e.rdir || 0) + ({ right: 1, left: 5, back: 3 })[n.way] + 6) % 6;
          e.heading = e.rdir * Math.PI / 3; e.busy = 2; return;
        }
        case 'c_probe': {
          if (e.kind !== 'rover') return err('Nur ein Rover kann Bohrproben nehmen.');
          e.battery -= 1; e.busy = 10; e.probing = true;
          return;
        }
        case 'c_abort_after': {
          e.abortAfter = Math.max(1, Math.round(Number(n.secs) || 0) * 2); e.busy = 1;   // 2 Takte = 1 s
          return;
        }
        case 'c_process': {
          if (e.kind !== 'refinery') return err('Nur die Raffinerie kann verarbeiten.');
          const r = RECIPES[n.recipe];
          if (e.output && e.output !== n.recipe) { e.busy = 1; e.retry = true; e.status = 'blockiert: Ausgang erst leeren (' + RES[e.output].name + ')'; return; }
          if (e.outN >= 10) { e.busy = 1; e.retry = true; e.status = 'blockiert: Ausgang voll'; return; }
          const fehlt = Object.keys(r.input).filter(k => e.input[k] < r.input[k]);
          if (fehlt.length) { e.busy = 1; e.retry = true; e.status = 'blockiert: fehlt ' + fehlt.map(k => (r.input[k] - e.input[k]) + ' ' + RES[k].name).join(', '); return; }
          e.status = null;
          for (const k in r.input) e.input[k] -= r.input[k];
          e.recipe = n.recipe; e.need = r.energy;
          e.busy = this.slow(e, r.ticks); e.needTicks = e.busy;
          return;
        }
        default: return err('Diesen Befehl kann ' + e.label + ' nicht ausführen.');
      }
    }

    // Energie während der Aktion; false = diesen Takt angehalten (z. B. kein Strom)
    continueAction(e) {
      const n = e.action;
      if (!n) return true;
      if (n.type === 'c_fly' || n.type === 'c_drive' || n.type === 'c_drive_dir') {
        if (e.retry || !e.target) return true;
        const cost = e.kind === 'rover' ? (this.storm ? 0.05 : 0.025) : (this.storm ? 0.16 : 0.08);
        if (e.battery <= 0) {
          e.battery = 0;
          this.fault(e, e.kind === 'rover' ? 'Akku leer – der Rover bleibt stehen. („Bergen“ holt ihn zurück.)' : 'Akku leer – die Drohne ist notgelandet. (Im Menü „Bergen“ holt sie zurück.)');
          e.crashed = true;
          return false;
        }
        e.battery = Math.max(0, e.battery - cost);
        const t = e.target, d = wd(t.x, t.y, e.x, e.y);
        const sp = this.speed(e);
        if (d <= sp) { e.x = t.x; e.y = t.y; } else { e.x += (t.x - e.x) / d * sp; e.y += (t.y - e.y) / d * sp; }   // linear in axialen Koordinaten = gerade Linie
        return true;
      }
      if (n.type === 'c_split' && e.need) {
        if (!this.draw(e.need / 15)) { e.noPower = true; return false; }
        e.noPower = false;
      }
      if (n.type === 'c_grow' && e.growing) {
        if (!this.plantLight(e)) { e.status = 'wächst nicht: zu dunkel'; return false; }
        e.status = null;
      }
      if ((n.type === 'c_drill' || n.type === 'c_process' || n.type === 'c_research') && e.need) {
        const step = e.need / (e.needTicks || 10);
        if (!this.draw(step)) { e.noPower = true; return false; }
        e.noPower = false;
      }
      return true;
    }
    finishAction(e) {
      const n = e.action;
      if (!n) return;
      if ((n.type === 'c_fly' || n.type === 'c_drive' || n.type === 'c_drive_dir') && e.target) { e.x = e.target.x; e.y = e.target.y; e.target = null; }
      if (n.type === 'c_probe' && e.probing) { e.probing = false; this.probe(e); }
      if (n.type === 'c_mine') {
        const tile = this.tileAt(e.x, e.y);
        if (tile && tile.amount > 0) { tile.amount--; e.cargo = { res: tile.dep, n: (e.cargo ? e.cargo.n : 0) + 1 }; if (tile.found) this.stats.minedNew = (this.stats.minedNew || 0) + 1; }
      }
      if (n.type === 'c_drill' && e.drilling) {
        const tile = this.tileAt(e.x, e.y);
        if (tile.amount > 0) { tile.amount--; e.buffer++; this.stats.drilled = (this.stats.drilled || 0) + 1; if (tile.found) this.stats.minedNew = (this.stats.minedNew || 0) + 1; }
        e.drilling = false; e.need = 0;
      }
      if (n.type === 'c_research' && e.researching) { this.research.points += 2; e.researching = false; e.need = 0; }
      if (n.type === 'c_split' && e.need) { this.stock.o2 += 3; this.stats.o2made += 3; e.need = 0; }
      if (n.type === 'c_grow' && e.growing) { const k = e.plants >= 50 ? 2 : 1; e.food = Math.min(GH_CAP, (e.food || 0) + k); this.stats.produced.nahrung = (this.stats.produced.nahrung || 0) + k; e.growing = false; }
      if (n.type === 'c_repair' && e.repairing) {
        const b = this.get(e.repairing);
        if (b) { const was = b.hp; b.hp = Math.min(100, b.hp + 25); if (was <= 0) this.note('🔧 ' + b.label + ' läuft wieder.', 'good'); this.stats.repaired++; }
        e.repairing = null;
      }
      if (n.type === 'c_process' && e.recipe) {
        e.output = e.recipe; e.outN++;
        this.stats.produced[e.recipe] = (this.stats.produced[e.recipe] || 0) + 1;
        e.recipe = null; e.need = 0;
      }
    }
    waitDone(e) {
      const n = e.action;
      if (n.type === 'c_wait_signal') {
        const sg = this.signals[String(n.name || 'signal')];
        if (sg && sg.count > e.waitFrom) { e.status = null; this.stats.signalsGot = (this.stats.signalsGot || 0) + 1; return true; }
        return false;
      }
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
        case 'c_blocked': return !!(e.retry && e.status);
        case 'c_key': { const R = this.rocket; return R && R.msg && R.phase === 'wait' && R.msg.lvl < 3 ? R.msg.key : 0; }
        case 'c_rocket_alt': { const R = this.rocket; return R && R.phase !== 'none' ? Math.round(R.alt) : -1; }
        case 'c_rocket_wait': return !!(this.rocket && this.rocket.phase === 'wait');
        case 'c_rocket_landed': return !!(this.rocket && this.rocket.phase === 'landed');
        case 'c_rocket_cargo': { const R = this.rocket; return R && R.phase === 'landed' ? Object.values(R.cargo).reduce((a, b) => a + b, 0) : 0; }
        case 'c_scan': return e.kind === 'rover' ? this.signal(e, arg) : 0;
        case 'c_found': return !!e.lastProbe;
        case 'c_heading': return e.rdir || 0;
        case 'c_alien': return e.kind === 'rover' ? this.alienSignal(e) : 0;
        case 'c_carry': return !!(this.artifact && this.artifact.state === 'carried' && this.artifact.by === e.id);
        case 'c_at_artifact': { const A = this.artifact; return !!(A && A.state === 'found' && wd(A.x, A.y, e.x, e.y) <= 0.8); }
        case 'c_artifact_ready': return !!(this.artifact && this.artifact.state === 'tower');
        case 'c_battery': return MOB(e.kind) ? Math.round(e.battery) : 0;
        case 'c_cargo': return e.cargo ? e.cargo.n : 0;
        case 'c_cargo_full': return !!e.cargo && e.cargo.n >= this.cargoCap(e);
        case 'c_got_signal': { const sg = this.signals[String(arg)]; return !!sg && this.tick - sg.last <= 10; }
        case 'c_points': return Math.floor(this.research.points);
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
        case 'c_can_make': { if (e.kind !== 'refinery') return false; const r = RECIPES[arg]; return Object.keys(r.input).every(k => e.input[k] >= r.input[k]) && e.outN < 10 && (!e.output || e.output === arg); }
        case 'c_out_full': return e.kind === 'refinery' ? e.outN >= 10 : e.kind === 'drill' ? e.buffer >= 10 : (e.kind === 'silo' || e.kind === 'depot') ? siloTotal(this.stor(e)) >= this.storCap(e) : false;
        case 'c_silo': {
          let h = e;
          if (MOB(e.kind)) { h = this.hereBuilding(e); if (!h) return 0; }   // Drohne: Lager, an dem sie steht
          return (h.kind === 'silo' || h.kind === 'depot') ? (this.stor(h).store[arg] || 0) : h.kind === 'base' ? Math.floor(this.stock[arg] || 0) : 0;
        }
        case 'c_hp': return Math.round(e.hp);
        case 'c_temp_in': return e.kind === 'habitat' ? Math.round(e.temp * 10) / 10 : 0;
        case 'c_temp_out': return Math.round(this.outsideTemp());
        case 'c_open': return !!e.open;
        case 'c_dust': return Math.round(e.dust || 0);
        case 'c_food': return Math.floor(e.food || 0);
        case 'c_plants': return Math.round(e.plants == null ? 100 : e.plants);
        case 'c_rocket_near': { const R = this.rocket, tw = this.tower(); return !!(R && tw && ['wait', 'descent', 'abort', 'launch', 'leave'].includes(R.phase) && wd(e.x, e.y, tw.x, tw.y) <= BLAST_R); }
        case 'c_item': return !!e.item;
        case 'c_item_is': return !!e.item && e.item.res === arg;
        case 'c_lamp_on': return !!e.lamp;
        case 'c_meteor_warn': return this.eventSoon('meteor');
        case 'c_flare': return this.eventSoon('flare') || !!(this.superflare && this.tick >= this.superflare.warnAt && this.tick < this.superflare.start + this.superflare.len);
        case 'c_cold': return !!this.ev.cold.active;
        case 'c_crew': return this.crew.length;
        case 'c_damaged': return this.entities.some(x => !MOB(x.kind) && x.kind !== 'belt' && !x.building && x.hp < 100);
        default: throw new SW.SWError('Diesen Sensor kennt ' + e.label + ' nicht.', e.id);
      }
    }

    /* --- Habitat --- */
    // Verbund: 3 Habitate, die sich gegenseitig berühren (Dreieck) = Großhabitat; 7 als Blume = Kuppelstadt
    habitatGroups() {
      const habs = this.entities.filter(e => e.kind === 'habitat' && !e.building && e.hp > 0);
      const key = habs.map(h => h.id + ':' + h.x + ',' + h.y).join('|');
      if (this._habKey === key) return; this._habKey = key;
      const at = (x, y) => habs.find(h => h.x === x && h.y === y);
      for (const h of habs) { h.cluster = null; h.links = []; }
      // Blumen zuerst
      for (const c of habs) {
        const ring = DIRS.map(d => at(c.x + d.x, c.y + d.y));
        if (ring.every(Boolean) && [c, ...ring].every(h => !h.cluster)) for (const h of [c, ...ring]) { h.cluster = 'stadt'; h.links = [c, ...ring].filter(o => o !== h && wd(o.x, o.y, h.x, h.y) < 1.1).map(o => o.id); }
      }
      // Dreiecke: Nachbarn in Richtung d und d+1 bilden ein Dreieck
      for (const h of habs) {
        if (h.cluster) continue;
        for (let d = 0; d < 6 && !h.cluster; d++) {
          const a = at(h.x + DIRS[d].x, h.y + DIRS[d].y), b = at(h.x + DIRS[(d + 1) % 6].x, h.y + DIRS[(d + 1) % 6].y);
          if (a && b && !a.cluster && !b.cluster) for (const m of [h, a, b]) { m.cluster = 'gross'; m.links = [h, a, b].filter(o => o !== m).map(o => o.id); }
        }
      }
    }
    /* --- Lagerverbund: nebeneinander gebaute Lager gleicher Art bilden ein Lager mit nur einem Ein- und Ausgang --- */
    storageGroups() {
      const st = this.entities.filter(e => (e.kind === 'silo' || e.kind === 'depot') && !e.building);
      const key = st.map(e => e.id + ':' + e.x + ',' + e.y).join('|');
      if (this._stKey === key) return; this._stKey = key;
      const seen = new Set();
      for (const e of st) {
        if (seen.has(e)) continue;
        const grp = [e], q = [e]; seen.add(e);
        while (q.length) { const a = q.pop(); for (const d of DIRS) { const n = st.find(o => !seen.has(o) && o.kind === a.kind && o.x === a.x + d.x && o.y === a.y + d.y); if (n) { seen.add(n); grp.push(n); q.push(n); } } }
        grp.sort((a, b) => a.id - b.id);
        const m = grp[0];
        if (m.pin == null) m.pin = PORTS[m.kind].in; if (m.pout == null) m.pout = PORTS[m.kind].out;
        m.master = null; m.groupSize = grp.length; m.members = grp.map(o => o.id);
        // Anschlüsse dürfen nicht in ein anderes Lager des Verbunds zeigen
        const inner = k => grp.some(o => o !== m && o.x === m.x + DIRS[k].x && o.y === m.y + DIRS[k].y);
        const freeDir = (start, not) => { for (let i = 0; i < 6; i++) { const k = (start + i) % 6; if (!inner(k) && k !== not) return k; } return start; };
        if (inner(m.pout)) m.pout = freeDir((m.pout + 3) % 6, m.pin);
        if (inner(m.pin)) m.pin = freeDir((m.pin + 3) % 6, m.pout);
        for (const o of grp.slice(1)) {
          o.master = m.id; o.groupSize = grp.length; o.pin = null; o.pout = null;
          for (const r in o.store || {}) { m.store[r] = (m.store[r] || 0) + o.store[r]; } o.store = {};
        }
      }
    }
    stor(b) { if (!b || (b.kind !== 'silo' && b.kind !== 'depot')) return b; this.storageGroups(); return b.master ? this.get(b.master) || b : b; }
    storCap(b) { const m = this.stor(b); return (m.kind === 'depot' ? DEPOT_CAP : SILO_CAP) * (m.groupSize || 1); }
    habCap(h) { return h.cluster === 'stadt' ? 4 : h.cluster === 'gross' ? 3 : 2; }
    updateHabitats() {
      const out = this.outsideTemp();
      this.habitatGroups();
      for (const e of this.entities) {
        if (e.kind !== 'habitat' || e.building) continue;
        let heat = e.heat;
        if (heat > 0 && !this.draw(heat / 100 * 0.35)) { heat = 0; e.noPower = true; } else e.noPower = false;
        const loss = (this.has('insul') ? 0.004 : 0.008) * (e.cluster === 'stadt' ? 0.45 : e.cluster === 'gross' ? 0.65 : 1);
        e.temp += (out - e.temp) * loss + heat / 100 * 0.95;
        // Lebenserhaltung braucht Wasser
        const w = 0.003;
        if (this.stock.wasser >= w) { this.stock.wasser -= w; e.dry = false; }
        else { e.dry = true; e.hp = Math.max(0, e.hp - 0.03 * this.diff.damage); if (!e.dryWarned) { this.note('💧 ' + e.label + ': kein Wasser für die Lebenserhaltung!', 'warn'); e.dryWarned = true; } }
        if (!e.dry) e.dryWarned = false;
        e.comfort = e.temp >= 15 && e.temp <= 28 && !e.dry;
        if (e.temp < 5 || e.temp > 35) {
          e.hp = Math.max(0, e.hp - 0.15 * this.diff.damage);
          if (!e.warned) { this.note('🌡 ' + e.label + ': ' + (e.temp < 5 ? 'zu kalt – Leitungen frieren ein!' : 'überhitzt!'), 'warn'); e.warned = true; }
        } else e.warned = false;
      }
    }

    slow(e, t) { return e.hp < 50 ? t * 2 : t; }
    plantLight(e) {
      if (this.sunlight() >= 0.3 && !this.storm) return true;
      return !!e.lamp && this.grid.stored > 0.5;
    }
    eventSoon(k) { const v = this.ev[k]; return !!v.active || (v.next - this.tick <= EVENTS[k].warn && v.next - this.tick >= 0); }

    /* --- Förderbänder --- */
    at(x, y) { return this.entities.find(e => !MOB(e.kind) && e.x === x && e.y === y && !e.building); }
    // Band neben einem Gebäude, das von ihm wegführt
    outBelt(b) {
      if (b.pout == null) return null;
      const d = b.pout, x = b.x + DIRS[d].x, y = b.y + DIRS[d].y;
      const t = this.entities.find(e => (e.kind === 'belt' || e.kind === 'sorter') && e.x === x && e.y === y);
      if (!t) return null;
      if (t.kind === 'sorter') return t;
      return t.dir === (d + 3) % 6 ? null : t;     // jedes Band am Ausgang, das nicht zurück zeigt
    }
    // Ist das Gebäude an Ein-/Ausgang angeschlossen? (für Anzeige)
    portState(b) {
      const r = {};
      if (b.pout != null) r.out = !!this.outBelt(b);
      if (b.pin != null) { const d = b.pin, t = this.entities.find(e => (e.kind === 'belt' || e.kind === 'sorter') && e.x === b.x + DIRS[d].x && e.y === b.y + DIRS[d].y); r.in = !!t && (t.kind === 'sorter' || t.dir === (d + 3) % 6); }
      return r;
    }
    /* --- Rover: Signale, Fahrten, Bohrproben --- */
    nearestHidden(e, res, maxD) {
      let best = null, bd = maxD || 1e9; const N = this.size;
      for (let i = 0; i < this.map.tiles.length; i++) {
        const t = this.map.tiles[i]; if (!t || !t.hidden || t.dep !== res || t.amount <= 0) continue;
        const x = i % N, y = Math.floor(i / N), d = wd(x, y, e.x, e.y);
        if (d < bd) { bd = d; best = { x, y, d }; }
      }
      return best;
    }
    signal(e, res) { const h = this.nearestHidden(e, res, 14); return h ? Math.round(100 * Math.max(0, 1 - h.d / 14)) : 0; }
    driveTarget(e, n) {
      let d = n.dir;
      const p = HEX.round(e.x, e.y);
      if (/^sig_/.test(d)) {
        const res = d.slice(4), h = this.nearestHidden(e, res, 14);
        if (!h) return { error: 'Kein ' + RES[res].name + '-Signal in Reichweite. Fahre woanders hin.' };
        const ang = Math.atan2(HEX.wz(h.x, h.y) - HEX.wz(p.x, p.y), HEX.wx(h.x, h.y) - HEX.wx(p.x, p.y));
        d = ((Math.round(ang / (Math.PI / 3)) % 6) + 6) % 6;
      } else if (d === 'rnd') d = Math.floor(this.rng() * 6);
      else if (d === 'fwd') d = e.rdir || 0;
      else d = +d;
      e.rdir = d;   // Rover schaut danach in diese Richtung
      let x = p.x, y = p.y;
      for (let i = 0; i < Math.max(1, Math.min(20, Math.round(n.n || 1))); i++) { const nx = x + DIRS[d].x, ny = y + DIRS[d].y; if (!this.tileAt(nx, ny)) break; x = nx; y = ny; }
      return { x, y };
    }
    probe(e) {
      const p = HEX.round(e.x, e.y), N = this.size, found = new Set();
      for (let i = 0; i < this.map.tiles.length; i++) {
        const t = this.map.tiles[i]; if (!t || !t.hidden) continue;
        const x = i % N, y = Math.floor(i / N);
        if (wd(x, y, p.x, p.y) <= 1.5) found.add(t.dep);
      }
      // ganzes Vorkommen (zusammenhängende Felder gleicher Sorte) aufdecken
      for (const res of found) {
        if (res === 'artefakt') continue;
        const st = [];
        for (let i = 0; i < this.map.tiles.length; i++) { const t = this.map.tiles[i]; if (t && t.hidden && t.dep === res && wd(i % N, Math.floor(i / N), p.x, p.y) <= 1.5) st.push(i); }
        while (st.length) {
          const i = st.pop(), t = this.map.tiles[i]; if (!t.hidden) continue; t.hidden = false; t.found = true;
          const x = i % N, y = Math.floor(i / N); this.reveal(x, y, 1.5);
          for (const dd of DIRS) { const j = (y + dd.y) * N + x + dd.x, u = this.tileAt(x + dd.x, y + dd.y); if (u && u.hidden && u.dep === res) st.push(j); }
        }
        this.stats.found = (this.stats.found || 0) + 1;
        this.note('🧪 ' + e.label + ' hat ein neues ' + RES[res].name + '-Vorkommen entdeckt!', 'good');
        this.emit('found', { res, x: p.x, y: p.y });
        this.exploredVersion = (this.exploredVersion || 0) + 1;
      }
      const A = this.artifact;
      if (A && A.state === 'hidden' && wd(A.x, A.y, p.x, p.y) <= 1.5) {
        A.state = 'found'; this.reveal(A.x, A.y, 3); this.exploredVersion = (this.exploredVersion || 0) + 1;
        this.note('🛸 ' + e.label + ' hat das ARTEFAKT gefunden! Hebe es mit „hebe Artefakt“ auf und bringe es zum Startturm.', 'good');
        this.emit('found', { res: 'artefakt', x: A.x, y: A.y }); found.add('artefakt');
      }
      e.lastProbe = found.size > 0; e.probeAt = this.tick;
      if (!found.size) {   // Rückmeldung auch bei leerer Probe – mit den aktuellen Signalen als Hinweis
        const sig = ['eis', 'erz', 'silizium'].map(r => [r, this.signal(e, r)]).filter(x => x[1] > 0);
        this.note('🧪 ' + e.label + ': Probe ohne Fund.' + (sig.length ? ' Signale hier: ' + sig.map(x => RES[x[0]].name + ' ' + x[1]).join(', ') + ' – näher heranfahren (ab ca. 90 liegt es direkt nebenan).' : ' Kein Signal in Reichweite.'), 'info');
        this.emit('probe', { x: p.x, y: p.y, ok: false });
      }
      return found.size;
    }
    // Neues Band neben einem Gebäude: freien Ein-/Ausgang automatisch dorthin drehen
    autoPorts(belt) {
      for (let d = 0; d < 6; d++) {
        const b = this.entities.find(x => PORTS[x.kind] && x.x === belt.x - DIRS[d].x && x.y === belt.y - DIRS[d].y);
        if (!b) continue;                       // Band liegt in Richtung d vom Gebäude aus
        const st = this.portState(b), rel = (belt.dir - d + 6) % 6;   // 3 = zeigt genau aufs Gebäude, 0 = genau weg
        const free = k => { for (const c of [(k + 3) % 6, (k + 2) % 6, (k + 4) % 6, (k + 1) % 6, (k + 5) % 6]) if (c !== b.pin && c !== b.pout) return c; return (k + 3) % 6; };
        if (rel >= 2 && rel <= 4) {
          // Band zeigt (schräg) aufs Gebäude → Eingang, Band genau ausrichten
          if (b.pin == null) continue;
          if (b.pin === d) { belt.dir = (d + 3) % 6; continue; }
          if (st.in) continue;                                   // Eingang ist schon belegt – nichts verdrehen
          if (b.pout === d) { if (st.out) continue; b.pout = free(d); }
          b.pin = d; belt.dir = (d + 3) % 6;
        } else {
          // Band zeigt vom Gebäude weg → Ausgang
          if (b.pout == null || b.pout === d || st.out) continue;
          if (b.pin === d) { if (st.in) continue; b.pin = free(d); }
          b.pout = d;
        }
      }
    }
    // Ein-/Ausgang drehen (zum nächsten freien Feld)
    rotatePort(b, which) {
      const key = which === 'in' ? 'pin' : 'pout', other = which === 'in' ? 'pout' : 'pin';
      if (b[key] == null) return;
      do b[key] = (b[key] + 1) % 6; while (b[key] === b[other]);
    }
    // Kapazität der Basis
    baseCap() { const b = this.base(); return BASE_CAPS[(b && b.level) || 1]; }
    baseRoom(res) { return Math.max(0, this.baseCap() - Math.floor(this.stock[res] || 0)); }
    upgradeBase() {
      const b = this.base(), lv = (b.level || 1) + 1, cost = BASE_UP[lv];
      if (!cost) return { ok: false, msg: 'Die Basis ist schon voll ausgebaut.' };
      for (const r in cost) if ((this.stock[r] || 0) < cost[r]) return { ok: false, msg: 'Nicht genug ' + RES[r].name + ' (' + cost[r] + ' nötig)' };
      for (const r in cost) this.stock[r] -= cost[r];
      b.level = lv; this.note('🏗 Basis auf Stufe ' + lv + ' ausgebaut – Lager jetzt ' + BASE_CAPS[lv] + ' je Sorte.', 'good');
      return { ok: true };
    }
    // Teil eines Bands/Sortierers in Richtung d weitergeben
    pushFrom(e, d) {
      const x = e.x + DIRS[d].x, y = e.y + DIRS[d].y;
      const t = this.at(x, y);
      if (!t || t.hp <= 0) return false;
      const it = e.item;
      if (t.pin != null && t.pin !== (d + 3) % 6) return false;   // nur über den Eingang
      if (t.kind === 'belt') { if (t.item || t.dir === (d + 3) % 6) return false; t.item = { res: it.res, p: 0 }; }
      else if (t.kind === 'sorter') { if (t.item) return false; t.item = { res: it.res, p: 0 }; t.inFrom = (d + 3) % 6; }
      else if (t.kind === 'base') { if (this.baseRoom(it.res) < 1) return false; this.stock[it.res] += 1; this.stats.delivered[it.res] = (this.stats.delivered[it.res] || 0) + 1; this.stats.beltIn++; this.emit('deliver', { res: it.res, n: 1 }); }
      else if (t.kind === 'refinery') { if (!RAW.includes(it.res) || t.input[it.res] >= REF_IN) return false; t.input[it.res]++; }
      else if (t.kind === 'habitat') { if (it.res !== 'nahrung' || (t.food || 0) >= HAB_FOOD) return false; t.food = (t.food || 0) + 1; this.stats.fedHab = (this.stats.fedHab || 0) + 1; }
      else if (t.kind === 'silo' || t.kind === 'depot') { const S = this.stor(t); if (siloTotal(S) >= this.storCap(S)) return false; S.store[it.res] = (S.store[it.res] || 0) + 1; }
      else return false;
      e.item = null;
      return true;
    }
    updateBelts() {
      const belts = this.entities.filter(e => e.kind === 'belt' && !e.building && e.item);
      // vorne zuerst bewegen, damit Ketten in einem Takt nachrücken
      const moved = new Set();
      for (let round = 0; round < 2; round++) for (const b of belts) {
        if (moved.has(b) || !b.item) continue;
        if (b.item.p < 1) { if (round === 0) b.item.p = Math.min(1, b.item.p + (this.has('belt2') ? 0.45 : 0.25)); continue; }
        if (this.pushFrom(b, b.dir)) moved.add(b);
      }
      // Gewächshaus legt Ernte selbst aufs Band am Ausgang
      for (const g of this.entities) if (g.kind === 'greenhouse' && !g.building && g.food >= 1) { const bt = this.outBelt(g); if (bt && !bt.item && !bt.building) { bt.item = { res: 'nahrung', p: 0 }; g.food -= 1; } }
      // Sortierer ohne laufendes Programm: geradeaus
      for (const s of this.entities) if (s.kind === 'sorter' && !s.building && s.item && !s.running && s.hp > 0) { if (this.pushFrom(s, s.dir)) s.lastOut = s.dir; }
    }

    /* --- Crew --- */
    housing() { this.habitatGroups(); return this.entities.filter(e => e.kind === 'habitat' && !e.building && e.hp > 0).reduce((a, h) => a + this.habCap(h), 0); }
    /* --- Nachschub-Rakete am Startturm ---
       Ablauf: Anflug mit verschlüsselter Landeanfrage → Turm sendet Freigabe (entschlüsselter Text)
       → Sinkflug → Turm schließt die Fangarme rechtzeitig → Rakete entladen → Rakete starten. */
    tower() { return this.entities.find(e => e.kind === 'tower' && !e.building); }
    comms() { return this.entities.find(e => e.kind === 'comms' && !e.building); }
    rocketLevel() { const n = this.stats.landings || 0; return n < 2 ? 1 : n < 4 ? 2 : 3; }
    autoTower() { return this.mode === 'campaign' && this.chapter < 2; }   // Einstieg: Turm arbeitet allein (bis zum Kapitel „Erdshuttle“)
    newRocketMessage() {
      const WORDS = ['MARS', 'KRATER', 'PHOBOS', 'DEIMOS', 'OLYMPUS', 'ROVER', 'KUPPEL', 'STAUB', 'TITAN', 'ORBIT', 'POLKAPPE', 'VALLES'];
      const lvl = this.artifact && this.artifact.state !== 'sent' ? 3 : this.rocketLevel(), word = WORDS[Math.floor(this.rng() * WORDS.length)];
      const plain = 'LANDE ' + word, key = lvl === 1 ? 3 : 1 + Math.floor(this.rng() * 25);
      const enc = plain.split('').map(ch => /[A-Z]/.test(ch) ? String.fromCharCode(65 + (ch.charCodeAt(0) - 65 + key) % 26) : ch).join('');
      return { plain, enc, key, lvl };
    }
    updateSupply() {
      const R = this.rocket || (this.rocket = { phase: 'none' });
      const tw = this.tower();
      if (R.phase === 'none') {
        if (this.tick < this.nextSupply) return;
        if (!tw) { this.nextSupply = this.tick + SOL; this.note('🚀 Die Rakete kann nicht landen: Es gibt keinen Startturm.', 'warn'); return; }
        const m = this.newRocketMessage();
        Object.assign(R, { phase: 'wait', alt: 120, msg: m, t: this.tick, fails: 0, cargo: Object.assign({}, this.diff.supply), samples: 0 });
        this.cipher = { input: m.enc.split(''), output: '' };
        this.note('📡 Rakete im Anflug! Landeanfrage (Stufe ' + m.lvl + '): „' + m.enc + '“ – die Kommunikationszentrale muss sie entschlüsseln und die Landung freigeben.', 'warn');
        this.emit('rocket', { phase: 'wait' });
        return;
      }
      if (R.phase === 'wait') {
        if (this.autoTower() && this.tick - R.t > 6) { R.phase = 'descent'; R.alt = 120; }
        else if (this.tick - R.t > 2 * SOL) { R.phase = 'leave'; this.note('🚀 Keine Landefreigabe von der Kommunikationszentrale – die Rakete fliegt zurück. Nächster Versuch in einem Sol.', 'bad'); }
        return;
      }
      if (R.phase === 'descent') {
        R.alt = Math.max(0, R.alt - 3);
        if (this.autoTower() && R.alt <= 6 && tw) tw.arms = 'closed';
        if (tw && tw.arms === 'closed') {
          if (R.alt > 8) { R.phase = 'abort'; tw.arms = 'open'; this.note('⚠ Fangarme zu früh geschlossen (Höhe ' + R.alt + ' m) – die Rakete bricht ab und setzt neu an.', 'warn'); this.stats.catchFails = (this.stats.catchFails || 0) + 1; return; }
          this.rocketLanded(true); return;
        }
        if (R.alt <= 0) this.rocketLanded(false);
        return;
      }
      if (R.phase === 'abort') { R.alt = Math.min(120, R.alt + 6); if (R.alt >= 120) R.phase = 'descent'; return; }
      if (R.phase === 'landed') {
        if (this.autoTower() && this.tick - R.t > 10) {
          for (const r in R.cargo) { const n = Math.min(R.cargo[r], this.baseRoom(r)); this.stock[r] += n; }
          R.cargo = {}; R.phase = 'launch';
        }
        return;
      }
      if (R.phase === 'launch' || R.phase === 'leave') {
        R.alt += 4;
        if (R.alt >= 120) { const ok = R.phase === 'launch'; R.phase = 'none'; this.cipher = null; this.nextSupply = this.tick + (ok ? 3 : 1) * SOL; if (tw) tw.arms = 'open'; }
        return;
      }
    }
    // Triebwerksstaub: Bei Landung und Start (unter 36 m) wirbelt der Gegenschub Staub auf.
    // Offene Solarfelder im Umkreis verschmutzen (weniger Strom) und nehmen Schaden – eingefahrene sind geschützt.
    rocketBlast() {
      const R = this.rocket, tw = this.tower();
      for (const e of this.entities) if (e.kind === 'solar' && e.dust > 0 && e.open && !this.storm) e.dust = Math.max(0, e.dust - 0.02);   // Wind räumt langsam ab
      this.blast = null;
      if (!R || !tw || !['descent', 'abort', 'launch', 'leave'].includes(R.phase) || R.alt > BLAST_ALT) return;
      const k = 1 - R.alt / BLAST_ALT;
      this.blast = { x: tw.x, y: tw.y, k };
      let hit = 0;
      for (const e of this.entities) {
        if (e.kind !== 'solar' || e.building || !e.open || e.hp <= 0) continue;
        const d = wd(e.x, e.y, tw.x, tw.y); if (d > BLAST_R) continue;
        const f = k * (1 - d / (BLAST_R + 1));
        e.dust = Math.min(100, (e.dust || 0) + 4 * f);
        e.hp = Math.max(0, e.hp - 0.35 * f * this.diff.damage);
        hit++;
      }
      if (hit && R.blastWarned !== R.t) { R.blastWarned = R.t; this.note('🌪 Triebwerksstaub! ' + hit + ' offene Solarfelder in Turmnähe verschmutzen – vor Landung und Start einfahren.', 'warn'); this.stats.blastHits = (this.stats.blastHits || 0) + 1; }
    }
    rocketLanded(caught) {
      const R = this.rocket, b = this.base(), tw = this.tower();
      R.phase = 'landed'; R.alt = 0; R.t = this.tick;
      if (!caught) {
        for (const r in R.cargo) R.cargo[r] = Math.floor(R.cargo[r] / 2);
        if (tw) tw.hp = Math.max(10, tw.hp - 40);
        this.note('💥 Harte Landung – die Fangarme haben nicht gegriffen. Die Hälfte der Fracht ist zerstört, der Turm beschädigt.', 'bad');
      } else {
        this.note('🦾 Rakete sicher gefangen!', 'good');
        if (!this.autoTower()) {
          this.stats.caughtProg = (this.stats.caughtProg || 0) + 1;
          const near = tw && this.entities.some(e => e.kind === 'solar' && !e.building && wd(e.x, e.y, tw.x, tw.y) <= BLAST_R);
          if (near && R.blastWarned !== R.t) this.stats.cleanLanding = (this.stats.cleanLanding || 0) + 1;
        }
      }
      this.stats.landings = (this.stats.landings || 0) + 1;
      const free = this.housing() - this.crew.length;
      const n = Math.max(0, Math.min(2, free));
      for (let i = 0; i < n; i++) this.crew.push({ name: NAMES[(this.stats.arrived = (this.stats.arrived || 0) + 1) % NAMES.length], health: 100 });
      this.note('🚀 Nachschub gelandet: ' + Object.keys(R.cargo).map(r => R.cargo[r] + ' ' + RES[r].name).join(', ') + (this.autoTower() ? '' : ' (noch in der Rakete – entladen!)') + (n ? ' – und ' + n + ' neue Kolonisten!' : (free <= 0 ? ' (keine Kolonisten: kein freies Habitat)' : '')), 'good');
      this.emit('supply', { x: (tw || b).x, y: (tw || b).y, crew: n });
    }
    updateCrew() {
      if (!this.crew.length) return;
      const n = this.crew.length, k = this.diff.crew;
      const need = { o2: 0.01, wasser: this.has('recycle') ? 0.003 : 0.005 };
      const lack = [];
      for (const r in need) {
        const want = need[r] * n;
        if (this.stock[r] >= want) this.stock[r] -= want; else { this.stock[r] = 0; lack.push(r); }
      }
      const habs = this.entities.filter(e => e.kind === 'habitat' && !e.building && e.hp > 0);
      // Nahrung wird im Habitat gegessen – sie muss dorthin gebracht werden
      let want = 0.004 * n; const tot = habs.reduce((a, h) => a + (h.food || 0), 0);
      if (tot >= want) { for (const h of habs) { const take = Math.min(h.food || 0, want); h.food -= take; want -= take; if (want <= 0) break; } } else { for (const h of habs) h.food = 0; lack.push('nahrung'); }
      const temp = habs.length ? habs.reduce((a, h) => a + h.temp, 0) / habs.length : -60;
      let dmg = 0;
      if (lack.includes('o2')) dmg += 0.6;
      if (lack.includes('wasser')) dmg += 0.06;
      if (lack.includes('nahrung')) dmg += 0.04;
      if (temp < 10 || temp > 32) dmg += 0.05;
      if (this.crew.length > this.housing()) dmg += 0.05;  // zu wenig Platz
      for (const p of this.crew) p.health = Math.max(0, Math.min(100, p.health - dmg * k + (dmg ? 0 : 0.02)));
      this.crewLack = lack; this.crewTemp = temp;
      const dead = this.crew.filter(p => p.health <= 0);
      if (dead.length) {
        this.crew = this.crew.filter(p => p.health > 0);
        this.stats.died += dead.length;
        for (const p of dead) this.note('✝ ' + p.name + ' hat nicht überlebt.', 'bad');
        this.emit('crisis', { reason: dead.map(p => p.name).join(', ') + ' ist gestorben.', death: true });
        if (!this.crew.length) this.emit('lost', {});
      } else if (this.crisisCool <= 0 && this.crew.some(p => p.health < 30)) {
        this.crisisCool = SOL;
        const why = lack.includes('o2') ? 'Der Sauerstoff ist aus!' : lack.includes('wasser') ? 'Es gibt kein Wasser mehr.' : lack.includes('nahrung') ? 'In den Habitaten gibt es keine Nahrung mehr.' : (temp < 10 ? 'Im Habitat ist es zu kalt.' : 'Im Habitat ist es zu heiß.');
        this.emit('crisis', { reason: 'Die Crew ist in Gefahr: ' + why });
      }
      if (this.crisisCool > 0) this.crisisCool--;
      if (this.tick % SOL === 0) this.stats.crewDays += this.crew.length;
    }

    /* --- Katastrophen --- */
    updateEvents() {
      const on = this.hazards().events;
      for (const k in EVENTS) {
        if (!on && !this.ev[k].active) { if (this.ev[k].next - this.tick < SOL) this.ev[k].next = this.tick + SOL; continue; }
        const v = this.ev[k], E = EVENTS[k];
        if (v.active && this.tick >= v.active.end) {
          v.active = null; v.next = this.tick + this.rollEvent(k);
          if (k === 'cold') this.note('🌡 Die Kältewelle ist vorbei.');
        }
        if (!v.active && E.warn && this.tick === v.next - E.warn) {
          const msg = { meteor: '☄ Warnung: Meteoritenschauer im Anflug! Drohnen in Sicherheit bringen.', cold: '🥶 Warnung: Eine Kältewelle zieht auf.', flare: '🌞 Warnung: Sonneneruption! Fliegende Drohnen verlieren Akku.' }[k];
          this.note(msg, 'warn'); this.emit('warn', { kind: k });
        }
        if (!v.active && this.tick >= v.next) {
          v.active = { start: this.tick, end: this.tick + E.len };
          if (k === 'defect') this.doDefect();
          else { this.note({ meteor: '☄ Meteoritenschauer!', cold: '🥶 Kältewelle: Es wird noch kälter.', flare: '🌞 Sonneneruption!' }[k], 'warn'); this.emit('event', { kind: k }); }
        }
        if (v.active && k === 'meteor' && this.rng() < 0.18) this.meteorHit();
        if (v.active && k === 'flare') for (const d of this.entities) if (d.kind === 'drone' && d.action && d.action.type === 'c_fly' && d.busy > 0) d.battery = Math.max(0, d.battery - 1.2);
      }
    }
    /* --- Großer Sonnensturm (Kapitel „Sonnensturm“) --- */
    superflareActive() { const f = this.superflare; return !!(f && this.tick >= f.start && this.tick < f.start + f.len); }
    updateSuperflare() {
      const f = this.superflare; if (!f) return;
      if (this.tick === f.warnAt) { this.note('☢ WARNUNG: Gewaltiger Sonnensturm in ' + Math.round((f.start - this.tick) / SOL * 24) + ' h! Solarfelder einfahren, Drohnen und Rover in die Basis.', 'bad'); this.emit('warn', { kind: 'superflare' }); }
      if (this.tick === f.start) { this.note('☢ Der Sonnensturm trifft die Kolonie!', 'bad'); f.damage = false; this.emit('event', { kind: 'superflare' }); }
      if (this.superflareActive()) {
        for (const e of this.entities) {
          if (e.building) continue;
          if (e.kind === 'solar' && e.open && e.hp > 0) { e.hp = Math.max(0, e.hp - 2.5); f.damage = true; }
          const moving = e.action && ['c_fly', 'c_drive', 'c_drive_dir', 'c_mine', 'c_probe'].includes(e.action.type) && e.busy > 0;
          if (MOB(e.kind) && (moving || !this.hereBuilding(e) || this.hereBuilding(e).kind !== 'base')) { if (moving || this.tick % 4 === 0) { e.battery = Math.max(0, e.battery - 1.5); f.damage = true; } }
        }
      }
      if (this.tick === f.start + f.len) {
        if (!f.damage) { f.survived = true; this.note('✅ Sonnensturm überstanden – ohne Schäden!', 'good'); }
        else { this.note('☢ Der Sonnensturm hat Schäden angerichtet. Die Sonde meldet schon den nächsten …', 'warn'); this.superflare = { warnAt: this.tick + Math.round(SOL * 0.8), start: this.tick + Math.round(SOL * 1.3), len: 120 }; }
      }
    }
    /* --- Das Artefakt --- */
    placeArtifact() {
      if (this.artifact) return;
      const b = this.base(), N = this.size; let best = null;
      for (let tries = 0; tries < 400 && !best; tries++) {
        const x = Math.floor(this.rng() * N), y = Math.floor(this.rng() * N), t = this.tileAt(x, y), d = wd(x, y, b.x, b.y);
        if (t && t.type !== 'rock' && !t.dep && d >= 16 && d <= 26 && !this.entityAt(x, y)) best = { x, y };
      }
      if (!best) best = { x: b.x + 10, y: b.y - 6 };
      this.artifact = { x: best.x, y: best.y, state: 'hidden' };
      this.note('🛸 Die Sensoren messen eine fremde Energiequelle! Programmiere einen Rover: „Alien-Signal“ messen, hinfahren, Bohrprobe.', 'warn');
    }
    alienSignal(e) {
      const A = this.artifact; if (!A || !['hidden', 'found'].includes(A.state)) return 0;
      return Math.round(100 * Math.max(0, 1 - wd(A.x, A.y, e.x, e.y) / 30));
    }
    meteorHit() {
      const bs = this.entities.filter(e => !MOB(e.kind));
      let x, y;
      if (bs.length && this.rng() < 0.55) { const b = bs[Math.floor(this.rng() * bs.length)]; x = b.x; y = b.y; }
      else { const b = this.base(), p = HEX.round(b.x + (this.rng() - 0.5) * 16, b.y + (this.rng() - 0.5) * 16); x = p.x; y = p.y; }
      this.emit('impact', { x, y });
      for (const e of this.entities) {
        if (wd(e.x, e.y, x, y) > 0.8) continue;
        if (e.kind === 'rover') continue;   // fährt am Boden
        if (e.kind === 'drone') {
          if (e.action && e.action.type === 'c_fly' && e.busy > 0) { this.fault(e, 'Von einem Meteoriten getroffen – notgelandet.'); e.crashed = true; }
          continue;
        }
        if (e.kind === 'base') { e.hp = Math.max(30, e.hp - 15); continue; }
        const was = e.hp;
        e.hp = Math.max(0, e.hp - 45 * this.diff.damage * (this.has('armor') ? 0.5 : 1));
        if (was > 0 && e.hp <= 0) { this.note('☄ ' + e.label + ' wurde zerstört und muss repariert werden.', 'bad'); this.emit('broken', { id: e.id }); }
        else this.note('☄ Treffer: ' + e.label + ' beschädigt (' + Math.round(e.hp) + ' %).', 'warn');
      }
    }
    doDefect() {
      const list = this.entities.filter(e => !['drone', 'rover', 'base', 'belt', 'tower', 'comms'].includes(e.kind) && !e.building && e.hp > 45);
      if (!list.length) return;
      const e = list[Math.floor(this.rng() * list.length)];
      e.hp = 45;
      this.note('⚙ Defekt: ' + e.label + ' arbeitet nur noch halb so schnell. Eine Drohne kann es reparieren.', 'warn');
      this.emit('event', { kind: 'defect', id: e.id });
    }

    /* --- Ein Takt --- */
    step() {
      this.tick++;
      this.events = [];
      this.grid.short = false;
      this.updateWeather();
      this.updateEvents();
      this.updateSupply();
      this.rocketBlast();
      this.updateSuperflare();
      this.updateEnergy();
      this.updateBelts();
      this.updateReveal();
      for (const e of this.entities) {
        if (e.building) { e.building--; if (!e.building) { this.recalcCap(); this.emit('built', { id: e.id }); } continue; }
        e.noPower = false;
        this.runEntity(e);
      }
      this.updateHabitats();
      this.storageGroups();
      this.updateCrew();
      // Basislager ist begrenzt: Überschuss geht verloren
      const cap = this.baseCap();
      for (const r in this.stock) if (this.stock[r] > cap) {
        this.stats.lost = (this.stats.lost || 0) + (this.stock[r] - cap);
        this.stock[r] = cap;
        if (!this.capWarned || this.tick - this.capWarned > SOL) { this.capWarned = this.tick; this.note('📦 Basislager voll (' + RES[r].name + ' ' + cap + ') – Überschuss geht verloren. Verteile auf Lager oder baue die Basis aus.', 'warn'); }
      }
      if (this.grid.short) { this.stats.shortTicks++; if (!this.wasShort) this.note('⚡ Stromknappheit! Verbraucher stehen still.', 'warn'); }
      this.wasShort = this.grid.short;
      if (C.checkGoals) C.checkGoals(this);
      this.checkChapter();
    }

    /* --- Speichern / Laden --- */
    serialize() {
      return {
        v: 2, world: this.world, seed: this.seed, size: this.size, difficulty: this.diffKey, tick: this.tick, stock: this.stock, grid: { stored: this.grid.stored },
        nextId: this.nextId, storm: this.storm, nextStorm: this.nextStorm, crew: this.crew, nextSupply: this.nextSupply, rocket: this.rocket || null, cipher: this.cipher || null, ev: this.ev, mode: this.mode, chapter: this.chapter, research: this.research, signals: this.signals, track: this.track || null, stats: this.stats, goals: this.goals, log: this.log.slice(-40),
        found: this.map.tiles.map(t => t && t.found ? 1 : 0).join(''), artifact: this.artifact || null, superflare: this.superflare || null,
        deposits: this.map.tiles.map(t => t && t.dep ? t.amount : null), hidden: this.map.tiles.map(t => t && t.hidden ? 1 : 0).join(''),
        shared: this.shared, shareOff: this.shareOff || {}, explored: Array.from(this.explored).join(''),
        entities: this.entities.map(e => {
          const o = { id: e.id, kind: e.kind, x: e.x, y: e.y, label: e.label, hp: e.hp, state: e.state, building: e.building };
          for (const k of ['battery', 'cargo', 'buffer', 'res', 'open', 'input', 'output', 'outN', 'temp', 'heat', 'crashed', 'draft', 'dirty', 'dir', 'item', 'lamp', 'own', 'store', 'pin', 'pout', 'abortAfter', 'arms', 'lastProbe', 'level', 'shape', 'dust', 'food', 'plants', 'rdir']) if (e[k] !== undefined) o[k] = e[k];
          return o;
        })
      };
    }
    static load(data, compile) {
      if ((data.v || 1) < 2) throw new Error('Alter Spielstand (vor dem Sechseck-Raster) – bitte eine neue Kolonie starten.');
      const c = new Colony({ seed: data.seed, size: data.size, difficulty: data.difficulty, mode: data.mode, world: data.world });
      if (data.chapter != null) c.chapter = data.chapter;
      if (data.research) c.research = JSON.parse(JSON.stringify(data.research));
      if (data.signals) c.signals = JSON.parse(JSON.stringify(data.signals));
      c.entities = []; c.nextId = data.nextId;
      if (data.crew) c.crew = data.crew;
      if (data.nextSupply) c.nextSupply = data.nextSupply;
      if (data.rocket) c.rocket = data.rocket; if (data.cipher) c.cipher = data.cipher;
      if (data.ev) Object.assign(c.ev, data.ev);
      c.track = data.track || null;
      Object.assign(c.stock, data.stock);
      Object.assign(c, { tick: data.tick, storm: data.storm, nextStorm: data.nextStorm, stats: data.stats, goals: data.goals || c.goals, log: data.log || [] });
      data.deposits.forEach((a, i) => { if (a != null) c.map.tiles[i].amount = a; });
      if (data.hidden) for (let i = 0; i < data.hidden.length; i++) if (c.map.tiles[i]) c.map.tiles[i].hidden = data.hidden[i] === '1';
      if (data.found) for (let i = 0; i < data.found.length; i++) if (c.map.tiles[i] && data.found[i] === '1') c.map.tiles[i].found = true;
      if (data.artifact) c.artifact = data.artifact; if (data.superflare) c.superflare = data.superflare;
      c.shared = JSON.parse(JSON.stringify(data.shared || {})); c.shareOff = Object.assign({}, data.shareOff || {});
      c.compile = compile;
      if (data.explored && data.explored.length === c.explored.length) for (let i = 0; i < c.explored.length; i++) c.explored[i] = data.explored.charCodeAt(i) === 49 ? 1 : 0;
      else c.explored.fill(1);   // alte Spielstände: alles sichtbar
      for (const o of data.entities) {
        if (o.kind === 'mech') { o.kind = 'rover'; delete o.cargo; delete o.state; delete o.draft; }   // ältere Spielstände
        if (!KINDS[o.kind]) continue;
        const e = c.add(o.kind, o.x, o.y);
        Object.assign(e, o);
        if (e.state && compile) { try { c.setProgram(e.id, compile(e.state), e.state); } catch (err) { /* defektes Programm: bleibt aus */ } }
      }
      c.nextId = data.nextId;
      if (!c.tower())   // ältere Spielstände bekommen den Startturm nachträglich
        { const m = c.map.center, tt = c.tileAt(m + 3, m - 2); if (tt) { tt.dep = null; tt.type = 'sand'; } if (!c.entityAt(m + 3, m - 2)) c.add('tower', m + 3, m - 2); }
      if (!c.comms()) {   // … und die Kommunikationszentrale
        const m = c.map.center; let p = null;
        for (const q of [[m, m - 2], [m - 2, m], [m - 1, m - 1], [m + 2, m + 1], [m - 3, m + 2]]) if (!c.entityAt(q[0], q[1]) && c.tileAt(q[0], q[1])) { p = q; break; }
        if (p) { const tt = c.tileAt(p[0], p[1]); tt.dep = null; tt.type = 'sand'; c.add('comms', p[0], p[1]); }
      }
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
      hint: 'Solarfeld: falls Sturmwarnung → einklappen, sonst → ausklappen' },
    { id: 'band', title: 'Fließband', text: 'Lass 10 Einheiten über Förderbänder in die Basis laufen.', reward: { stahl: 6 },
      hint: 'Bänder vom Bohrer zur Basis legen (Richtung mit ↻ drehen). Bohrer: wiederhole fortlaufend: bohre · gib aus' },
    { id: 'crew', title: 'Erste Siedler', text: 'Bring 2 Kolonisten durch einen ganzen Sol. Sie kommen mit dem Nachschub, wenn ein Habitat frei ist.', reward: { zelle: 3, nahrung: 4 },
      hint: 'Die Crew braucht Sauerstoff, Wasser, Nahrung und ein warmes Habitat.' },
    { id: 'luft', title: 'Atemluft', text: 'Erzeuge 15 Sauerstoff mit der Elektrolyse.', reward: { stahl: 6 },
      hint: 'Elektrolyse: wiederhole fortlaufend: spalte Wasser. Wasser kommt aus Eis (Raffinerie).' },
    { id: 'reparatur', title: 'Wartungsdienst', text: 'Lass eine Drohne 3 Reparaturen ausführen.', reward: { stahl: 8, zelle: 2 },
      hint: 'falls ein Gebäude beschädigt ist → fliege zu beschädigtes Gebäude · repariere' },
    { id: 'forschung', title: 'Wissenschaft', text: 'Erforsche 2 Technologien. Forschungspunkte gibt es im Labor (mit Crew).', reward: { zelle: 3 },
      hint: 'Labor: wiederhole fortlaufend: forsche. Dann oben auf 🔬 tippen.' },
    { id: 'funk', title: 'Funkverbindung', text: 'Baue einen Funkmast und lass Objekte 3-mal auf ein Signal reagieren.', reward: { stahl: 8 },
      hint: 'Bohrer: falls Puffer = 10 → sende Signal „voll“. Drohne: warte auf Signal „voll“ · fliege zu Bohrer …' },
    { id: 'sortiert', title: 'Sortieranlage', text: 'Lass einen Sortierer 10 Teile verteilen.', reward: { stahl: 6, zelle: 2 },
      hint: 'Sortierer: falls Teil ist Eis → schiebe nach rechts, sonst → schiebe geradeaus' },
    { id: 'shuttle', title: 'Landefreigabe', text: 'Programmiere den Startturm: Landeanfrage entschlüsseln, freigeben und die Rakete mit den Fangarmen fangen.', reward: { stahl: 6, zelle: 2 },
      hint: 'falls Landeanfrage wartet → leere Ausgabe · für jeden Buchstaben: schreibe (verschiebe Buchstabe um −Schlüssel) · sende Ausgabe als Landefreigabe. falls Raketenhöhe ≤ 6 → Fangarme schließen' },
    { id: 'entladen', title: 'Fracht löschen', text: 'Entlade 10 Teile Fracht aus der Rakete ins Lager.', reward: { stahl: 4 },
      hint: 'falls Rakete am Turm: falls Fracht > 0 → entlade nach Basis, sonst → Rakete starten' },
    { id: 'staubfrei', title: 'Staubschutz', text: 'Fange eine Rakete, während ein Solarfeld im Staubbereich steht – ohne dass es verstaubt.', reward: { zelle: 3 },
      hint: 'Solarfeld: falls Rakete landet/startet in der Nähe → einklappen, sonst → ausklappen' },
    { id: 'fund', title: 'Neuland', text: 'Entdecke mit dem Rover 3 neue Vorkommen.', reward: { stahl: 8, zelle: 2 },
      hint: 'Rover: merke Signal in „alt“ · wiederhole: fahre 2 Felder geradeaus · falls Signal < alt → drehe nach rechts · setze alt auf Signal · falls Signal ≥ 90 → nimm Bohrprobe. Kein Signal? Erst in eine zufällige Richtung fahren.' },
    { id: 'neuabbau', title: 'Neue Mine', text: 'Baue 10 Einheiten aus einem neu entdeckten Vorkommen ab.', reward: { stahl: 6 },
      hint: 'Bohrer auf das neue Vorkommen setzen oder die Drohne dorthin schicken.' },
    { id: 'ernte', title: 'Volle Teller', text: 'Bringe 10 Nahrung ins Habitat – per Band oder Drohne.', reward: { zelle: 2, nahrung: 4 },
      hint: 'Gewächshaus: falls Tageslicht → Lampe aus, sonst → Lampe an · wachsen lassen. Band vom Gewächshaus-Ausgang zum Habitat.' },
    { id: 'drei_lager', title: 'Ordnung im Lager', text: 'Lagere je mindestens 10 Eis, Erz und Silizium in drei getrennten Lagern (fast nur diese Sorte).', reward: { stahl: 10, zelle: 3 },
      hint: 'Sortierer: falls Teil ist Eis → lege halb rechts, sonst falls Teil ist Erz → lege halb links, sonst → geradeaus. Drei Bänder zu drei Lagern.' },
    { id: 'sonnensturm', title: 'Sonnensturm', text: 'Überstehe den großen Sonnensturm ohne Schäden an Solarfeldern, Drohnen und Rovern.', reward: { stahl: 12, zelle: 4 },
      hint: 'Sensor „Sonneneruption“: Solarfelder einklappen, Drohnen/Rover zur Basis. Mit Funk: ein Objekt sendet „Sturm“, alle reagieren.' },
    { id: 'stadt', title: 'Kuppelstadt', text: 'Baue 7 Habitate als Blume (eins in der Mitte, sechs drumherum) und halte 6 Kolonisten.', reward: { stahl: 15, zelle: 5 },
      hint: 'Die Mitte zuerst, dann rundherum. Genug Wasser, Nahrung und Wärme für alle!' },
    { id: 'artefakt', title: 'Das Artefakt', text: 'Finde das Artefakt mit dem Rover, bringe es zum Startturm und schicke es mit der Rakete zur Erde.', reward: { stahl: 20, zelle: 6 },
      hint: 'Rover: fahre zum Alien-Signal · Bohrprobe · hebe Artefakt · fahre zu Startturm · setze Artefakt ab. Turm: lade Artefakt · Rakete starten (Landeanfrage Stufe 3!)' },
    { id: 'autark', title: 'Autarkie', text: 'Halte mindestens 4 Kolonisten 3 Sol lang gesund (über 50 %).', reward: { stahl: 20, zelle: 6 },
      hint: 'Zwei Habitate, genug Sauerstoff, Wasser und Nahrung – und Programme, die bei Katastrophen richtig reagieren.' }
  ];
  C.checkGoals = function (c) {
    const active = c.activeGoals();
    const done = id => { const g = active.find(x => x.id === id); if (!g || g.done) return; g.done = true; const def = C.GOALS.find(x => x.id === id);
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
    if ((st.beltIn || 0) >= 10) done('band');
    if ((st.o2made || 0) >= 15) done('luft');
    if ((st.repaired || 0) >= 3) done('reparatur');
    if (c.crew.length >= 2) { c.crewSince = c.crewSince == null ? c.tick : c.crewSince; if (c.tick - c.crewSince >= SOL) done('crew'); } else c.crewSince = null;
    if (c.events.some(e => e.type === 'stormStart')) c.stormDamage = false;
    if (c.events.some(e => e.type === 'stormEnd') && !c.stormDamage) done('sturm');
    if (c.research.done.length >= 2) done('forschung');
    if ((st.caughtProg || 0) >= 1) done('shuttle');
    if ((st.unloaded || 0) >= 10) done('entladen');
    if ((st.cleanLanding || 0) >= 1) done('staubfrei');
    if ((st.found || 0) >= 3) done('fund');
    if ((st.minedNew || 0) >= 10) done('neuabbau');
    if ((st.fedHab || 0) >= 10) done('ernte');
    if (c.superflare && c.superflare.survived) done('sonnensturm');
    if (c.crew.length >= 6 && c.entities.some(e => e.kind === 'habitat' && e.cluster === 'stadt')) done('stadt');
    if (st.artifactSent) done('artefakt');
    if (c.tick % 10 === 0) {   // drei getrennte Lager für Eis, Erz und Silizium
      const groups = c.entities.filter(e => (e.kind === 'silo' || e.kind === 'depot') && !e.master && !e.building);
      const used = new Set(); let ok = 0;
      for (const r of ['eis', 'erz', 'silizium']) {
        const g = groups.find(x => !used.has(x) && (x.store[r] || 0) >= 10 && (x.store[r] || 0) >= 0.8 * siloTotal(x));
        if (g) { used.add(g); ok++; }
      }
      if (ok === 3) done('drei_lager');
    }
    if ((st.signalsGot || 0) >= 3) done('funk');
    if ((st.sorted || 0) >= 10) done('sortiert');
    if (c.crew.length >= 4 && c.crew.every(p => p.health >= 50)) { c.autarkSince = c.autarkSince == null ? c.tick : c.autarkSince; if (c.tick - c.autarkSince >= 3 * SOL) done('autark'); } else c.autarkSince = null;
  };
  C.Colony = Colony;
  C.makeMap = makeMap;
})(typeof window !== 'undefined' ? window : globalThis);
