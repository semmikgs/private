/* Systemwerk – Mars-Kolonie: Tutorial
   Jeder Schritt baut eine eigene, vorbereitete Umgebung auf und erklärt eine Komponente.
   setup(col) richtet die Karte ein, check(col, t) meldet Fortschritt und ob der Schritt geschafft ist. */
(function (global) {
  'use strict';
  const SW = global.SW = global.SW || {};
  const C = SW.Colony;
  const HX = C.HEX;

  // Hilfen für die Vorbereitung
  function prep(col, r, keep) {
    const b = col.base(), N = col.size;
    keep = (keep || []).concat(['drone']);
    col.entities = col.entities.filter(e => e === b || keep.includes(e.kind) || HX.steps(e.x, e.y, b.x, b.y) > r);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const t = col.map.tiles[y * N + x]; if (!t) continue;
      if (HX.steps(x, y, b.x, b.y) <= r) { t.dep = null; t.hidden = false; t.found = false; t.type = 'sand'; t.h = 0.45; }
    }
    col.reveal(b.x, b.y, r + 2); col.exploredVersion = (col.exploredVersion || 0) + 1;
    col.nextSupply = 1e9; col.rocket = { phase: 'none' }; col.cipher = null;
    col.notes = [];
    return b;
  }
  function dep(col, x, y, res, amount, hidden) { const t = col.tileAt(x, y); if (t) { t.dep = res; t.amount = amount || 60; t.hidden = !!hidden; t.type = 'sand'; } }
  function place(col, kind, x, y, dir, extra) {
    const r = col.build(kind, x, y, dir); if (!r.ok) { console.warn('Tutorial: ' + kind, r.msg); return null; }
    r.entity.building = 0; if (extra) Object.assign(r.entity, extra);
    return r.entity;
  }
  const n = (k, v) => ({ type: k, ...v });
  const forever = body => [n('forever', { body, id: 'f' })];

  C.TUTORIAL = [
    {
      title: 'Die Drohne',
      text: 'Die Drohne ist dein wichtigstes Werkzeug. Sie fliegt zu Zielen, baut Rohstoffe ab und bringt sie zur Basis. Was sie tut, bestimmst du mit Programmbausteinen.',
      task: 'Tippe die Drohne an und baue dieses Programm: 🚁 fliege zu „nächstes Eis-Vorkommen“ → ⛏ baue ab → 🚁 fliege zu „Basis“ → 📥 lade ab. Dann „Starten“.',
      hint: 'Die Bausteine findest du in der Rubrik „Drohne“. Ziehe sie unter den START-Block, bis sie einrasten.',
      setup(col) { const b = prep(col, 6); dep(col, b.x + 3, b.y, 'eis', 80); dep(col, b.x + 3, b.y + 1, 'eis', 80); place(col, 'solar', b.x - 2, b.y + 1, 0, { open: true }); col.stock.eis = 0; },
      check(col) { const n2 = Math.floor((col.stats.delivered || {}).eis || 0); return { done: n2 >= 1, text: n2 + ' / 1 Eis an der Basis' }; },
      focus: 'drone'
    },
    {
      title: 'Schleifen',
      text: 'Ein Programm läuft einmal von oben nach unten. Soll die Drohne immer weiterarbeiten, setzt du die Befehle in eine Schleife („wiederhole fortlaufend“).',
      task: 'Bringe 10 Eis zur Basis – ohne jedes Mal neu zu starten. Packe dein Programm in „wiederhole fortlaufend“.',
      hint: 'Die Schleife liegt in der Rubrik „Steuerung“. Ziehe sie unter START und die vier Befehle hinein. Mit 2× oder 4× geht es schneller.',
      setup(col) { const b = prep(col, 6); dep(col, b.x + 3, b.y, 'eis', 120); dep(col, b.x + 3, b.y + 1, 'eis', 120); place(col, 'solar', b.x - 2, b.y + 1, 0, { open: true }); col.stock.eis = 0; },
      check(col) { const n2 = Math.floor((col.stats.delivered || {}).eis || 0); return { done: n2 >= 10, text: Math.min(10, n2) + ' / 10 Eis' }; },
      focus: 'drone'
    },
    {
      title: 'Strom & Nacht',
      text: 'Solarfelder liefern nur bei Tag Strom. Was übrig bleibt, wandert in den Speicher – ein Akku vergrößert ihn. Ist der Speicher leer, bleibt alles stehen.',
      task: 'Es wird bald Nacht, und das Habitat heizt. Baue zwei Akkus (Bauleiste links) und ein weiteres Solarfeld, damit der Strom bis zum Morgen reicht.',
      hint: 'Akkus und Solarfelder kosten Stahl und Solarzellen – genug liegt in der Basis. Gebaut wird durch Antippen eines freien Felds.',
      setup(col) {
        const b = prep(col, 6); place(col, 'solar', b.x - 2, b.y + 1, 0, { open: true });
        while (col.daylight() < 0.95) col.step(); while (col.daylight() > 0.55) col.step();
        const h = place(col, 'habitat', b.x + 3, b.y, 0, { heat: 70, temp: 20 }); col.stock.wasser = 40;   // Verbraucher: geheiztes Habitat
        col.grid.stored = Math.min(col.grid.stored, 40); col.stock.stahl = 30; col.stock.zelle = 8;
        col.tut = { night: false, empty: false };
      },
      check(col) {
        const T = col.tut || (col.tut = {}), bat = col.entities.filter(e => e.kind === 'battery' && !e.building).length;
        if (col.daylight() < 0.05) T.night = true;
        if (T.night && col.grid.stored < 0.5) T.empty = true;
        if (T.empty) return { done: false, text: '⚠ Der Strom war leer – „Neu starten“ und mehr Speicher bauen', bad: true };
        const done = T.night && col.daylight() > 0.4 && bat >= 2;
        const morning = T.night && col.daylight() > 0.4;
        return { done, text: bat + ' / 2 Akkus · ' + (morning ? (done ? 'Nacht überstanden!' : 'Morgen – aber es fehlen noch Akkus') : T.night ? 'Nacht läuft …' : 'warte auf die Nacht (ruhig 4× schneller)') };
      }
    },
    {
      title: 'Bohrer & Förderband',
      text: 'Ein Bohrer baut von selbst ab und gibt das Material an seinem Ausgang (oranger Anschluss) aufs Band. Förderbänder bringen es zum Eingang (blauer Anschluss) eines anderen Gebäudes.',
      task: 'Lege ein Förderband vom Bohrer zur Raffinerie: „Förderband“ wählen, zuerst in den Bohrer tippen, dann in die Raffinerie. Bringe so 3 Erz in die Raffinerie.',
      hint: 'Im Gebäude starten und im Gebäude enden – dann werden Ausgang und Eingang automatisch angeschlossen. Grüne Lämpchen = verbunden.',
      setup(col) {
        const b = prep(col, 7); place(col, 'solar', b.x - 2, b.y + 1, 0, { open: true }); place(col, 'battery', b.x - 2, b.y + 2);
        dep(col, b.x + 2, b.y - 3, 'erz', 200);
        const d = place(col, 'drill', b.x + 2, b.y - 3);
        place(col, 'refinery', b.x + 5, b.y - 3);
        if (d) col.setProgram(d.id, forever([n('c_drill', { id: 'a' }), n('c_output', { id: 'b' })]));
        col.stock.stahl = 20;
      },
      check(col) { const r = col.entities.find(e => e.kind === 'refinery'); const k = r ? Math.floor(r.input.erz || 0) : 0; return { done: k >= 3, text: Math.min(3, k) + ' / 3 Erz in der Raffinerie' }; },
      focus: 'drill'
    },
    {
      title: 'Die Raffinerie',
      text: 'Die Raffinerie verarbeitet Rohstoffe nach Rezepten – z. B. 2 Erz zu 1 Stahl. Was sie herstellt, legst du mit „verarbeite“ fest. Fehlt etwas, ist sie blockiert.',
      task: 'Programmiere die Raffinerie: wiederhole fortlaufend → ⚙ verarbeite „Stahl“. Stelle 3 Stahl her.',
      hint: 'Tippe die Raffinerie an. Ihr Panel zeigt die Rezepte und was im Eingang liegt.',
      setup(col) { const b = prep(col, 6); place(col, 'solar', b.x - 2, b.y + 1, 0, { open: true }); place(col, 'battery', b.x - 2, b.y + 2); const r = place(col, 'refinery', b.x + 3, b.y); if (r) r.input.erz = 12; col.grid.stored = col.grid.cap; },
      check(col) { const r = col.entities.find(e => e.kind === 'refinery'); const k = (col.stats.produced || {}).stahl || 0; return { done: k >= 3, text: Math.min(3, k) + ' / 3 Stahl' + (r && r.status ? ' · ' + r.status : '') }; },
      focus: 'refinery'
    },
    {
      title: 'Sensoren & Bedingungen',
      text: 'Sensoren messen etwas (Temperatur, Akku, Ladung …). Mit „falls … sonst …“ entscheidet ein Programm je nach Messwert. Das Habitat muss zwischen 15 und 28 °C bleiben.',
      task: 'Programmiere das Habitat: wiederhole fortlaufend → falls Innentemperatur < 20 → Heizung auf 100 %, sonst → Heizung auf 0 %. Halte es 30 Sekunden im grünen Bereich.',
      hint: '„falls … sonst“ liegt in „Bedingungen“, der Vergleich „<“ auch. Die Innentemperatur findest du unter „Sensoren“, Zahlen unter „Variablen & Zahlen“.',
      setup(col) { const b = prep(col, 6); place(col, 'solar', b.x - 2, b.y + 1, 0, { open: true }); place(col, 'battery', b.x - 2, b.y + 2); place(col, 'battery', b.x - 1, b.y + 2); const h = place(col, 'habitat', b.x + 3, b.y); if (h) h.temp = 6; col.grid.stored = col.grid.cap; col.stock.wasser = 40; col.tut = { ok: 0 }; },
      check(col) {
        const h = col.entities.find(e => e.kind === 'habitat'), T = col.tut || (col.tut = { ok: 0 });
        if (!h) return { done: false, text: 'Habitat fehlt' };
        if (col.tick !== T.last) { T.last = col.tick; T.ok = h.temp >= 15 && h.temp <= 28 ? (T.ok || 0) + 1 : 0; }
        return { done: T.ok >= 60, text: Math.round(h.temp) + ' °C · ' + Math.min(30, Math.floor(T.ok / 2)) + ' / 30 s im grünen Bereich' };
      },
      focus: 'habitat'
    },
    {
      title: 'Der Sortierer',
      text: 'Ein Sortierer sitzt mitten im Band. Sein Greifarm nimmt jedes Teil und legt es – je nach Programm – auf ein anderes Band. So trennst du Rohstoffe.',
      task: 'Setze einen Sortierer auf das markierte Band (Förderband → Sortierer, dann aufs Band tippen) und programmiere: falls Teil ist Eis → lege halb links, sonst → lege halb rechts. 4 Eis und 4 Erz sollen getrennt ankommen.',
      hint: 'Der Pfeil des Sortierers zeigt „geradeaus“. Halb links führt zum oberen Kistenlager, halb rechts zum unteren.',
      setup(col) {
        const b = prep(col, 8); place(col, 'solar', b.x - 2, b.y + 1, 0, { open: true }); place(col, 'battery', b.x - 2, b.y + 2);
        const y0 = b.y + 3;
        const A = place(col, 'depot', b.x + 2, y0 - 2), B = place(col, 'depot', b.x, y0 + 2);
        const s = place(col, 'silo', b.x - 4, y0);
        if (s) { s.pout = 0; s.store = { eis: 30, erz: 30 }; }
        for (let x = b.x - 3; x <= b.x; x++) place(col, 'belt', x, y0, 0);
        place(col, 'belt', b.x + 1, y0 - 1, 5); place(col, 'belt', b.x, y0 + 1, 1);
        if (A) A.pin = 2; if (B) B.pin = 4;
        if (s) col.setProgram(s.id, forever([n('c_store_out', { res: 'eis', id: 'a' }), n('wait', { ticks: 3, id: 'w' }), n('c_store_out', { res: 'erz', id: 'b' }), n('wait', { ticks: 3, id: 'w2' })]));
        col.tut = { A: A && A.id, B: B && B.id };
        col.stock.stahl = 20;
      },
      check(col) {
        const A = col.get(col.tut.A), B = col.get(col.tut.B); if (!A || !B) return { done: false, text: 'Kistenlager fehlt' };
        const ae = A.store.eis || 0, ar = A.store.erz || 0, be = B.store.eis || 0, br = B.store.erz || 0;
        const mixed = (ae && ar) || (be && br);
        return { done: !mixed && Math.max(ae, be) >= 4 && Math.max(ar, br) >= 4 && ((ae && br) || (ar && be)), text: 'oben: ' + ae + ' Eis, ' + ar + ' Erz · unten: ' + be + ' Eis, ' + br + ' Erz' + (mixed ? ' – gemischt! „Neu starten“' : ''), bad: !!mixed };
      }
    },
    {
      title: 'Der Rover',
      text: 'Nicht alle Vorkommen sind sichtbar. Der Rover misst Signale verborgener Vorkommen (0–100, je näher, desto stärker) und deckt sie mit einer Bohrprobe auf.',
      task: 'Baue einen Rover und programmiere ihn: wiederhole, bis „letzte Probe fündig?“ → fahre 2 Felder „zum Eis-Signal“ → nimm Bohrprobe. Finde das verborgene Eis. (Nur im Tutorial peilt der Rover selbst – in der Kampagne musst du die Richtung über den Signalvergleich finden.)',
      hint: 'Rover findest du in der Bauleiste. Bausteine: Rubrik „Rover“; „wiederhole bis“ in „Steuerung“; „letzte Probe fündig?“ in „Sensoren“.',
      setup(col) { const b = prep(col, 12); place(col, 'solar', b.x - 2, b.y + 1, 0, { open: true }); place(col, 'battery', b.x - 2, b.y + 2); for (const [dx, dy] of [[7, -4], [8, -4], [7, -3]]) dep(col, b.x + dx, b.y + dy, 'eis', 200, true); col.stock.stahl = 20; col.stock.zelle = 6; col.stats.found = 0; },
      check(col) { const k = col.stats.found || 0; const r = col.entities.find(e => e.kind === 'rover'); return { done: k >= 1, text: k ? 'Eis entdeckt! 🧪' : r ? 'Eis-Signal: ' + col.signal(r, 'eis') : 'Rover bauen' }; }
    },
    {
      title: 'Funk entschlüsseln',
      text: 'Die Nachschub-Rakete funkt eine verschlüsselte Landeanfrage. Die Kommunikationszentrale verschiebt jeden Buchstaben um den Schlüssel zurück (Caesar) und sendet den Klartext als Landefreigabe.',
      task: 'Programmiere die Kommunikationszentrale: falls Landeanfrage wartet → leere Ausgabe · für jeden Buchstaben: falls ist Buchstabe → schreibe (verschiebe Buchstabe um 0 − Schlüssel), sonst → schreibe Buchstabe · sende Ausgabe als Landefreigabe.',
      hint: 'Oben in der Leiste siehst du die Nachricht: rot = noch falsch, grün = richtig entschlüsselt. Textbausteine: Rubrik „Text & Schlüssel“.',
      setup(col) { prep(col, 6, ['tower', 'comms']); col.stats.landings = 0; col.nextSupply = col.tick + 1; col.step(); col.step(); },
      check(col) { const R = col.rocket || {}; const ok = (col.stats.decoded || 0) >= 1; return { done: ok, text: ok ? 'Landung freigegeben ✅' : R.msg ? 'empfangen: ' + R.msg.enc + ' · Schlüssel ' + R.msg.key : 'warte auf Rakete' }; },
      focus: 'comms'
    },
    {
      title: 'Rakete fangen',
      text: 'Der Startturm fängt die Rakete mit zwei Armen. Die Arme dürfen erst schließen, wenn die Rakete höchstens 8 m hoch ist – zu früh bricht sie ab, zu spät gibt es eine harte Landung.',
      task: 'Programmiere den Startturm: wiederhole fortlaufend → falls Raketenhöhe ≤ 6 und Raketenhöhe ≥ 1 → Fangarme schließen. Fange die Rakete!',
      hint: '„und“ liegt in „Bedingungen“, „Raketenhöhe“ in „Sensoren“. Die Freigabe ist schon erteilt – die Rakete sinkt gleich.',
      setup(col) {
        prep(col, 6, ['tower', 'comms']); col.stats.landings = 0; col.nextSupply = col.tick + 1; col.step(); col.step();
        const R = col.rocket; R.phase = 'descent'; R.alt = 120; col.stats.caughtProg = 0;
        col.tut = { hold: true };
      },
      check(col) {
        const R = col.rocket || {}, T = col.tut || {};
        const tw = col.tower();
        if (T.hold && !(tw && tw.running)) { R.alt = 120; return { done: false, text: 'Die Rakete wartet in 120 m, bis der Turm ein Programm hat.' }; }
        T.hold = false;
        const ok = (col.stats.caughtProg || 0) >= 1;
        return { done: ok, text: ok ? 'Gefangen! 🦾' : R.phase === 'landed' ? 'Harte Landung – „Neu starten“' : 'Höhe ' + Math.round(R.alt || 0) + ' m', bad: R.phase === 'landed' && !ok };
      },
      focus: 'tower'
    }
  ];
})(typeof window !== 'undefined' ? window : globalThis);
