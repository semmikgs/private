/* Systemwerk – Mars-Kolonie: Oberfläche, Spielschleife, Speichern */
(function (global) {
  'use strict';
  const SW = global.SW, C = SW.Colony, B = global.Blockly;
  const $ = id => document.getElementById(id);
  const TPS = 2;   // 1× = 2 Takte pro Sekunde (1 Sol ≈ 2,5 Minuten)
  const SAVE_KEY = n => 'systemwerk-kolonie-' + n;

  let col = null, view = null, ws = null;
  let buildShape = null;   // 'y' = Y-Weiche
  let buildDir = 0, lineStart = null, snapshots = [], wsBase = null, selected = null, buildKind = null, speed = 1, acc = 0, lastT = 0, slot = 1, wsFor = null, loadingWs = false, lastSolSaved = 0;

  /* ---------- Hilfen ---------- */
  const fmtCost = cost => Object.keys(cost || {}).map(r => cost[r] + ' ' + C.RES[r].name).join(' · ');
  // Symbole: Stahl als Doppel-T-Träger, Solarzelle als Zelle mit Leiterbahnen
  const SVG_ICON = {
    stahl: '<svg class="ri" viewBox="0 0 20 20" aria-label="Stahl"><defs><linearGradient id="gSt" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f1f5f9"/><stop offset="1" stop-color="#64748b"/></linearGradient></defs>'
      + '<path d="M2 3h16v3h-6.2v8H18v3H2v-3h6.2V6H2z" fill="url(#gSt)" stroke="#334155" stroke-width=".8" stroke-linejoin="round"/></svg>',
    zelle: '<svg class="ri" viewBox="0 0 20 20" aria-label="Solarzelle"><rect x="2" y="2" width="16" height="16" rx="1.5" fill="#1e3a8a" stroke="#cbd5e1" stroke-width="1.2"/>'
      + '<path d="M2 7.3h16M2 12.7h16M7.3 2v16M12.7 2v16" stroke="#93c5fd" stroke-width=".7"/><path d="M4 4l3 3" stroke="#dbeafe" stroke-width=".8" opacity=".7"/></svg>'
  };
  const RES_EMOJI = { eis: '🧊', erz: '🪨', silizium: '💎', wasser: '💧', o2: '🫁', nahrung: '🥬' };
  const resIcon = r => SVG_ICON[r] || RES_EMOJI[r] || '';
  // Kosten mit Symbolen (Bauleiste)
  const costHtml = cost => Object.keys(cost || {}).map(r => '<span class="ci" title="' + C.RES[r].name + '">' + cost[r] + ' ' + resIcon(r) + '</span>').join('');
  function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('show'), 2600); }
  const compile = state => SW.programFromState(state);

  /* ---------- Start ---------- */
  function setAlpha(v) { $('panel').style.setProperty('--pa', v / 100); try { localStorage.setItem('systemwerk-kolonie-alpha', v); } catch (e) { /* */ } }
  function initAlpha() { const v = +(localStorage.getItem('systemwerk-kolonie-alpha') || 92); $('pAlpha').value = v; setAlpha(v); $('pAlpha').oninput = ev => setAlpha(+ev.target.value); }
  // Rubrik bleibt offen, bis man sie (oder eine andere) antippt: schließt Blockly sie automatisch, öffnen wir sie wieder.
  // (autoClose = false würde die Arbeitsfläche dauerhaft um die Breite der Leiste verschieben.)
  let lastCat = null, catClickAt = 0, catSwitching = false;
  function keepOpen() { lastCat = null; }
  function initKeepOpen() {
    // Letzter Zeiger-Druck: Rubrik, Leiste (Baustein herausziehen) oder Arbeitsfläche – und welche Taste
    let lastPtr = { t: 0, flyout: false, button: 0 };
    $('cblockly').addEventListener('pointerdown', ev => {
      const cl = sel => ev.target.closest && ev.target.closest(sel);
      if (cl('.blocklyToolboxCategory, .blocklyTreeRow, .swcat')) catClickAt = Date.now();
      lastPtr = { t: Date.now(), flyout: !!cl('.blocklyFlyout'), button: ev.button };
    }, true);
    ws.addChangeListener(ev => {
      if (ev.type !== B.Events.TOOLBOX_ITEM_SELECT || catSwitching) return;
      if (ev.newItem) lastCat = ev.newItem; else if (Date.now() - catClickAt < 400) lastCat = null;   // nur bewusstes Zuklappen vergisst die Rubrik
    });
    const tbx = ws.getToolbox(), f = tbx && tbx.getFlyout(); if (!f) return;
    const show = f.show.bind(f);
    // nur wenn die Rubrik bewusst geöffnet wurde: Programm einmal neben die Leiste rücken
    f.show = function (c) { const r = show(c); if (Date.now() - catClickAt < 400) setTimeout(clearOfFlyout, 0); return r; };
    const hide = f.hide.bind(f);
    f.hide = function () {
      hide();
      if (catSwitching || !lastCat || Date.now() - catClickAt < 400) return;
      // nur nach dem Herausziehen eines Bausteins oder einem Linksklick wieder öffnen – nie bei Rechtsklick (Kontextmenü)
      if (lastPtr.button !== 0 || document.querySelector('.blocklyContextMenu, .blocklyMenu')) return;
      const id = lastCat;
      setTimeout(() => {
        const t = ws.getToolbox(); if (!t || f.isVisible() || lastCat !== id || catSwitching) return;
        const sel = t.getSelectedItem();
        const nm = it => it && (it.getName ? it.getName() : it.getId());   // Ereignis liefert den Namen der Rubrik
        if (sel && nm(sel) === id) { if (sel.getContents) f.show(sel.getContents()); }
        else { const it = t.getToolboxItems().find(x => nm(x) === id); if (it) t.setSelectedItem(it); }
      }, 0);
    };
  }

  function init() {
    initAlpha();
    C.initBlocks();
    ws = B.inject('cblockly', {
      toolbox: C.toolboxFor('drone'), media: 'vendor/media/', renderer: 'zelos', theme: SW.theme, trashcan: true, sounds: false,
      zoom: { controls: true, wheel: true, startScale: 0.8, maxScale: 1.6, minScale: 0.4, scaleSpeed: 1.08 }, move: { scrollbars: true, drag: true, wheel: false }
    });
    SW.registerWorkspaceButtons(ws);
    // Rubrik bleibt offen, bis man sie erneut antippt oder eine andere öffnet
    initKeepOpen();
    ws.addChangeListener(ev => {
      if (loadingWs || ev.isUiEvent || !wsFor) return;
      const e = col && col.get(wsFor); if (!e) return;
      const st = B.serialization.workspaces.save(ws);
      const dirty = JSON.stringify(st) !== JSON.stringify(wsBase);
      if (dirty === !!e.dirty && !dirty) return;
      e.draft = dirty ? st : null; e.dirty = dirty;
      renderTools();
    });
    buildBar();
    bindUi();
    if (Cloud && Cloud.angemeldet()) {
      // neuerer Stand aus der Datenbank (anderes Gerät)?
      Cloud.meineKolonie().then(r => {
        if (!r || !r.spielstand) return;
        const local = JSON.parse(localStorage.getItem(SAVE_KEY('auto')) || 'null');
        if ((r.spielstand.v || 1) >= 2 && (!local || (r.spielstand.savedAt || 0) > (local.savedAt || 0) + 5000)) { loadGame(r.spielstand); toast('☁ Spielstand von einem anderen Gerät geladen'); }
      }).catch(() => {});
    }
    const auto = localStorage.getItem(SAVE_KEY('auto'));
    if (auto) { try { loadGame(JSON.parse(auto)); toast('Willkommen zurück auf dem Mars!'); } catch (err) { console.warn(err); newGame('entdecker', 1); openMenu(); if (/Alter Spielstand/.test(err.message)) toast('Neues Sechseck-Raster: alte Kolonie passt nicht mehr – bitte neu starten.'); } }
    else { newGame('entdecker', 1); openMenu(); }
    requestAnimationFrame(frame);
    freigabePruefen();
  }

  // Mit Code: Mars-Kolonie nur, wenn die Lehrkraft sie für die Lerngruppe freigegeben hat.
  // Ohne Code bleibt sie offen. Eine angemeldete Lehrkraft darf immer (und Europa per ?europa).
  let lehrkraftOk = false;
  function freigabePruefen() {
    if (!Cloud) return;
    Cloud.istLehrkraft().then(ok => { lehrkraftOk = ok; worldUi(); });
    if (!Cloud.angemeldet()) return;
    Cloud.kolonieFrei().then(frei => {
      if (frei) return;
      setSpeed(0);
      const d = document.createElement('div');
      d.id = 'sperre'; d.className = 'modal show sperre';
      d.innerHTML = '<div class="modal-card"><h2>🔒 Mars-Mission noch gesperrt</h2>' +
        '<p>Deine Lehrkraft hat die Mars-Kolonie für deine Lerngruppe noch nicht freigegeben.</p>' +
        '<p><a class="btn primary" href="index.html">◀ Zurück zu Systemwerk</a></p></div>';
      document.body.appendChild(d);
    });
  }

  // Welt-Name oben links, Europa im Menü erst nach der Kampagne wählbar
  function worldUi() {
    const eu = col && col.world === 'europa';
    $('topLogo').innerHTML = eu ? 'EUROPA<span>-KOLONIE</span>' : 'MARS<span>-KOLONIE</span>';
    document.body.classList.toggle('europa', !!eu);
    let open = false; try { open = localStorage.getItem('systemwerk-europa') === '1' || (lehrkraftOk && /europa/.test(location.search)); } catch (e) { /* */ }
    const opt = $('europaOpt'); if (opt) { opt.classList.toggle('locked', !open); opt.querySelector('input').disabled = !open; $('europaTxt').textContent = open ? 'Jupitermond: kaum Sonne, eisig, viel Eis' : '🔒 nach der Kampagne'; }
  }
  function attachView() {
    worldUi();
    if (!view) {
      view = new C.View($('view'), col);
      view.onTap = onTap;
      view.onHover = onHover;
      view.onCancel = () => {
        if (buildKind) { buildKind = null; lineStart = null; view.setGhost(null); updateBuildBar(); toast('Bauen beendet'); }
        else closePanel();
      };
    } else view.setColony(col);
  }
  function newGame(diff, seed, mode) {
    const world = mode === 'europa' ? 'europa' : 'mars';
    col = new C.Colony({ seed: seed || 1, difficulty: diff, mode: world === 'europa' ? 'free' : (mode || 'free'), world }); snapshots = [];
    col.compile = compile;
    selected = null; buildKind = null; closePanel();
    attachView();
    lastSolSaved = col.sol;
    renderGoals(); renderStockBar(); renderResearch();
  }
  /* ---------- Tutorial ---------- */
  let tutStep = 0, tutKey = '';
  function startTutorial(i) {
    tutStep = Math.max(0, Math.min(C.TUTORIAL.length - 1, i || 0));
    try { localStorage.setItem('systemwerk-kolonie-tutorial', tutStep); } catch (e) { /* */ }
    col = new C.Colony({ seed: 11, mode: 'tutorial' }); snapshots = [];
    col.compile = compile;
    selected = null; buildKind = null; closePanel();
    const st = C.TUTORIAL[tutStep];
    st.setup(col); col.tutDone = false;
    attachView(); renderGoals(); renderStockBar(); renderResearch(); updateBuildBar();
    const f = st.focus && col.entities.find(e => e.kind === st.focus);
    const b = f || col.base(); view.focus(b.x, b.y);
    tutKey = ''; renderTut(); setSpeed(1);
  }
  function renderTut() {
    const box = $('tutBox');
    if (!col || col.mode !== 'tutorial') { if (!box.hidden) { box.hidden = true; $('goalsBox').hidden = false; } return; }
    $('goalsBox').hidden = true; box.hidden = false;
    const st = C.TUTORIAL[tutStep], r = st.check(col) || {};
    if (r.done && !col.tutDone) { col.tutDone = true; toast('✅ Geschafft: ' + st.title); }
    const done = col.tutDone, last = tutStep >= C.TUTORIAL.length - 1;
    const key = tutStep + '|' + done + '|' + r.text + '|' + r.bad;
    if (key === tutKey) return; tutKey = key;
    box.innerHTML = '<div class="box-h">🎓 Tutorial ' + (tutStep + 1) + ' / ' + C.TUTORIAL.length + ' · ' + st.title + '</div>'
      + '<div class="tut-bar"><i style="width:' + Math.round((tutStep + (done ? 1 : 0)) / C.TUTORIAL.length * 100) + '%"></i></div>'
      + '<p class="tut-text">' + st.text + '</p>'
      + '<p class="tut-task"><b>Aufgabe:</b> ' + st.task + '</p>'
      + '<details class="tut-hint"><summary>💡 Tipp</summary>' + st.hint + '</details>'
      + '<div class="tut-state' + (done ? ' ok' : r.bad ? ' bad' : '') + '">' + (done ? '✅ ' : '') + (r.text || '') + '</div>'
      + '<div class="tut-btns"><button class="btn ghost" id="tutRe" title="Schritt neu starten">⟲ Neu</button>'
      + (tutStep > 0 ? '<button class="btn ghost" id="tutBack">◀</button>' : '')
      + '<button class="btn ' + (done ? 'primary' : 'ghost') + '" id="tutNext">' + (last ? (done ? '🏁 Zur Kampagne' : 'Überspringen') : done ? 'Weiter ▶' : 'Überspringen ▶') + '</button></div>';
    $('tutRe').onclick = () => startTutorial(tutStep);
    if ($('tutBack')) $('tutBack').onclick = () => startTutorial(tutStep - 1);
    $('tutNext').onclick = () => {
      if (!last) return startTutorial(tutStep + 1);
      newGame('entdecker', 1, 'campaign'); save('auto'); showChapter();
    };
  }
  function loadGame(data) {
    col = C.Colony.load(data, compile);
    selected = null; buildKind = null; closePanel();
    attachView();
    lastSolSaved = col.sol;
    renderGoals(); renderStockBar(); renderResearch();
  }
  function save(which) {
    if (col && col.mode === 'tutorial') return true;   // Tutorial wird nicht gespeichert
    const data = Object.assign(col.serialize(), { savedAt: Date.now() });
    if ((which || 'auto') === 'auto') cloudSave(data);
    try { localStorage.setItem(SAVE_KEY(which || 'auto'), JSON.stringify(data)); return true; }
    catch (err) { toast('Speichern fehlgeschlagen'); return false; }
  }
  // Mit Code angemeldet: Stand für die Lehrkraft und für andere Geräte mitschicken
  const Cloud = SW.Cloud;
  function cloudSave(data) {
    if (!Cloud || !Cloud.angemeldet()) return;
    Cloud.kolonie({
      modus: col.mode, schwierigkeit: col.diffKey, kapitel: col.mode === 'campaign' ? col.chapter + 1 : null, sol: col.sol,
      crew: col.crew.length, ziele: col.goals.filter(g => g.done).length, ziele_gesamt: col.goals.length,
      forschung: col.research.done.length, objekte: col.entities.length
    }, data);
  }

  /* ---------- Bauleiste ---------- */
  const BUILD = ['drone', 'rover', 'drill', 'belt', 'silo', 'depot', 'solar', 'battery', 'rtg', 'refinery', 'habitat', 'electrolysis', 'greenhouse', 'lab', 'radio'];
  const ARROWS = ['→', '↘', '↙', '←', '↖', '↗'];   // 6 Richtungen im Sechseck-Raster
  function buildBar() {
    const bb = $('buildbar'); bb.innerHTML = '';
    for (const k of BUILD) {
      const d = C.KINDS[k], b = document.createElement('button');
      b.className = 'bb'; b.dataset.kind = k; b.title = d.info;
      b.innerHTML = '<span class="ic">' + d.icon + '</span><span><span class="nm">' + d.name + '</span><span class="cs">' + costHtml(d.cost) + '</span></span>';
      b.onclick = () => {
        if (C.MOB(k)) {
          if (!col.unlocked(k)) return toast(d.name + ' ist noch nicht freigeschaltet');
          if (!col.affordable(k)) return toast('Nicht genug Material: ' + fmtCost(d.cost));
          if (!global.confirm('Neue' + (k === 'rover' ? 'n Rover' : ' Drohne') + ' bauen? Kosten: ' + fmtCost(d.cost))) return;
          const r = col.build(k); if (r.ok) select(r.entity.id); else toast(r.msg); return;
        }
        if (k === 'belt') return beltMenu(b);
        buildShape = null; buildKind = buildKind === k ? null : k; lineStart = null; updateBuildBar();
        if (buildKind) { closePanel(); toast(k === 'belt' ? 'Förderband: im Gebäude starten (z. B. Bohrer) und im Gebäude enden (z. B. Raffinerie) – dann ist es an Aus- und Eingang angeschlossen.' : d.name + ': tippe auf ein freies Feld' + (d.onDeposit ? ' mit Vorkommen' : '')); } else view.setGhost(null);
      };
      bb.appendChild(b);
    }
    const r = document.createElement('button');
    r.className = 'bb tool'; r.id = 'rotBtn'; r.title = 'Richtung für Band/Sortierer drehen (Taste R)';
    r.onclick = () => { buildDir = (buildDir + 1) % 6; updateBuildBar(); };
    bb.appendChild(r);
  }
  // Untermenü Förderband: normales Band, Y-Zusammenführung, Sortierer
  function beltMenu(btn) {
    let m = $('beltMenu');
    if (m) { m.remove(); return; }
    m = document.createElement('div'); m.id = 'beltMenu'; m.className = 'submenu';
    const items = [
      ['➡️', 'Förderband', 'Strecke legen: im Gebäude starten, im Gebäude enden', () => { buildKind = 'belt'; buildShape = null; toast('Förderband: im Gebäude starten (z. B. Bohrer) und im Gebäude enden (z. B. Raffinerie) – dann ist es an Aus- und Eingang angeschlossen.'); }],
      ['🔀', 'Y-Weiche', 'führt ein Seitenband in einen Strang – einfach auf ein vorhandenes Band tippen', () => { buildKind = 'belt'; buildShape = 'y'; toast('Y-Weiche: auf ein vorhandenes Band tippen – sie übernimmt dessen Richtung. Das Seitenband von schräg hinten anschließen.'); }],
      ['🦾', 'Sortierer', 'Greifarm verteilt Teile per Programm auf Bänder – auf ein vorhandenes Band tippen', () => { if (!col.unlocked('sorter')) return toast('Sortierer ist noch nicht freigeschaltet'); buildKind = 'sorter'; buildShape = null; toast('Sortierer: auf ein vorhandenes Band tippen – er übernimmt dessen Richtung (Pfeil = geradeaus).'); }]
    ];
    for (const [ic, nm, tip, fn] of items) {
      const k = nm === 'Sortierer' ? 'sorter' : 'belt', it = document.createElement('button');
      it.className = 'bb'; it.title = tip;
      it.innerHTML = '<span class="ic">' + ic + '</span><span><span class="nm">' + nm + '</span><span class="cs">' + costHtml(C.KINDS[k].cost) + '</span></span>';
      if (k === 'sorter' && !col.unlocked('sorter')) it.classList.add('no');
      it.onclick = () => { m.remove(); lineStart = null; closePanel(); fn(); updateBuildBar(); };
      m.appendChild(it);
    }
    const r = btn.getBoundingClientRect();
    m.style.left = (r.right + 6) + 'px'; m.style.top = r.top + 'px';
    document.body.appendChild(m);
  }
  function updateBuildBar() {
    const rb = $('rotBtn');
    if (rb) { rb.style.display = buildKind && C.KINDS[buildKind].directional && (buildKind !== 'belt' || buildShape) ? '' : 'none'; rb.textContent = '↻ Richtung ' + ARROWS[buildDir]; }
    for (const b of $('buildbar').children) {
      const k = b.dataset.kind;
      if (!k) continue;
      b.style.display = col.unlocked(k) ? '' : 'none';
      b.classList.toggle('on', buildKind === k || (k === 'belt' && buildKind === 'sorter'));
      b.classList.toggle('no', !col.affordable(k));
    }
  }

  /* ---------- Karte antippen ---------- */
  function onTap(x, y) {
    const hit = view.pick(x, y, buildKind ? null : selected);
    if (buildKind) {
      if (!hit) return;
      const tile = hit.tile || (hit.entity != null ? C.HEX.round(col.get(hit.entity).x, col.get(hit.entity).y) : null);
      if (!tile) return;
      // Sortierer / Y-Weiche auf ein vorhandenes Band: mit einem Klick einsetzen, Richtung vom Band
      if (buildKind === 'sorter' || (buildKind === 'belt' && buildShape === 'y')) {
        const ins = col.insertInto(buildKind, tile.x, tile.y, buildShape === 'y' ? 'y' : undefined);
        if (ins) { toast(ins.ok ? (buildKind === 'sorter' ? '🦾 Sortierer' : '🔀 Y-Weiche') + ' in den Bandstrang eingesetzt' : ins.msg); updateBuildBar(); return; }
      }
      if (buildKind === 'belt' && buildShape === 'y') { const r = col.build('belt', tile.x, tile.y, buildDir, 'y'); if (!r.ok) toast(r.msg); updateBuildBar(); return; }
      if (buildKind === 'belt') return beltTap(tile);
      const r = col.build(buildKind, tile.x, tile.y, buildDir);
      if (!r.ok) return toast(r.msg);
      if (!col.affordable(buildKind)) { buildKind = null; view.setGhost(null); }
      updateBuildBar();
      return;
    }
    if (hit && hit.entity != null) select(hit.entity);
    else if (hit && hit.tile) { const t = col.tileAt(hit.tile.x, hit.tile.y); if (t && t.dep) toast(C.RES[t.dep].name + '-Vorkommen: noch ' + t.amount + ' Einheiten'); closePanel(); }
    else closePanel();
  }
  // Band-Strecke: erst Start, dann Ende (gerade oder als L), Richtung ergibt sich aus der Strecke
  function beltPath(a, b) {
    // gerade Linie im Sechseck-Raster (Würfelkoordinaten interpolieren)
    const n = C.HEX.steps(a.x, a.y, b.x, b.y), pts = [];
    for (let i = 0; i <= n; i++) { const k = n ? i / n : 0; pts.push(C.HEX.round(a.x + (b.x - a.x) * k + 1e-6, a.y + (b.y - a.y) * k + 1e-6)); }
    for (let i = 0; i < pts.length; i++) {
      const nx = pts[i + 1] || null, p0 = pts[i - 1] || null;
      const dx = nx ? nx.x - pts[i].x : pts[i].x - p0.x, dy = nx ? nx.y - pts[i].y : pts[i].y - p0.y;
      pts[i].dir = Math.max(0, C.DIRS.findIndex(d => d.x === dx && d.y === dy));
    }
    return pts;
  }
  function beltTap(tile) {
    const bldAt = t => col.entities.find(e => !C.MOB(e.kind) && e.kind !== 'belt' && e.x === t.x && e.y === t.y);
    if (!lineStart) {
      lineStart = tile; const sb = bldAt(tile);
      toast(sb ? '▶ Start im ' + sb.label + ' – das Band wird an seinem Ausgang angeschlossen. Jetzt das Ziel antippen (am besten das Gebäude, in das es führen soll).'
        : 'Startfeld gesetzt. Jetzt das Endfeld antippen. Tipp: Damit ein Band angeschlossen ist, im Gebäude starten und im Gebäude enden.');
      return;
    }
    let pts = (lineStart.x === tile.x && lineStart.y === tile.y) ? [{ x: tile.x, y: tile.y, dir: buildDir }] : beltPath(lineStart, tile);
    // im Gebäude starten/enden: Gebäudefeld weglassen, Ausgang bzw. Eingang dorthin drehen
    const msgs = [];
    if (pts.length > 1) {
      const sb = bldAt(pts[0]), eb = bldAt(pts[pts.length - 1]);
      if (sb) { pts = pts.slice(1); if (sb.pout != null) { sb.pout = pts[0] ? C.DIRS.findIndex(d => d.x === pts[0].x - sb.x && d.y === pts[0].y - sb.y) : sb.pout; if (sb.pin === sb.pout) sb.pin = (sb.pout + 3) % 6; msgs.push('Ausgang von ' + sb.label + ' angeschlossen'); } }
      if (eb && pts.length) { pts = pts.slice(0, -1); const last = pts[pts.length - 1]; if (last && eb.pin != null) { eb.pin = C.DIRS.findIndex(d => d.x === last.x - eb.x && d.y === last.y - eb.y); if (eb.pout === eb.pin) eb.pout = (eb.pin + 3) % 6; msgs.push('Eingang von ' + eb.label + ' angeschlossen'); } else if (last) msgs.push('führt in ' + eb.label); }
      if (!pts.length) { lineStart = null; return toast('Zwischen den Gebäuden ist kein Platz für ein Band'); }
    }
    let n = 0, why = null;
    for (const p of pts) {
      const ex = col.entities.find(e => e.kind === 'belt' && e.x === p.x && e.y === p.y);
      if (ex) { ex.dir = p.dir; continue; }   // vorhandenes Band nur drehen
      const r = col.build('belt', p.x, p.y, p.dir);
      if (r.ok) n++; else { why = r.msg; if (r.msg === 'Nicht genug Material') break; }
    }
    lineStart = null;
    if (pts.length === 1 || n === pts.length) buildDir = pts[pts.length - 1].dir;
    toast(n + ' Förderband' + (n === 1 ? '' : 'stücke') + ' gelegt' + (msgs.length ? ' · ' + msgs.join(' · ') : ' · nicht an Gebäude angeschlossen – im Gebäude starten bzw. enden') + (why ? ' – ' + why : ''));
    updateBuildBar();
  }
  function onHover(x, y) {
    if (!buildKind) { view.setGhost(null); return; }
    const hit = view.pick(x, y);
    const tile = hit && (hit.tile || (hit.entity != null ? C.HEX.round(col.get(hit.entity).x, col.get(hit.entity).y) : null));
    if (!tile) return view.setGhost(null);
    let dir = buildDir;
    if (buildKind === 'belt' && lineStart && (lineStart.x !== tile.x || lineStart.y !== tile.y)) { const pts = beltPath(lineStart, tile); dir = pts[pts.length - 1].dir; }
    let ok = !col.canBuild(buildKind, tile.x, tile.y) && col.affordable(buildKind);
    if (buildKind === 'sorter' || (buildKind === 'belt' && buildShape)) {
      const old = col.entities.find(e => e.kind === 'belt' && e.x === tile.x && e.y === tile.y);
      if (old) { dir = old.dir; ok = true; }   // Vorschau übernimmt die Richtung des Bands
    }
    view.setGhost(buildKind === 'belt' && buildShape === 'y' ? 'belt_y' : buildKind, tile, ok, dir);
  }

  /* ---------- Objekt-Panel ---------- */
  function select(id) {
    const e = col.get(id); if (!e) return;
    buildKind = null; updateBuildBar(); view.setGhost(null);
    storeWs();
    selected = id;
    const k = C.KINDS[e.kind];
    $('pIcon').textContent = k.icon; $('pName').textContent = e.label;
    $('panel').classList.add('open'); document.body.classList.add('panel-open');
    $('panel').classList.toggle('noprog', !k.programmable);
    if (k.programmable) {
      loadingWs = true;
      catSwitching = true; lastCat = null;
      const tbx = ws.getToolbox(); if (tbx) tbx.clearSelection();
      ws.updateToolbox(C.toolboxFor(e.kind, col)); catSwitching = false;
      ws.clear();
      B.serialization.workspaces.load(e.state || SW.emptyState(e.label), ws);
      wsBase = B.serialization.workspaces.save(ws);
      if (e.draft) B.serialization.workspaces.load(e.draft, ws);
      loadingWs = false;
      wsFor = id;
      setTimeout(() => { B.svgResize(ws); scrollTop(); }, 280);
      setTimeout(() => { if (wsFor === id) { B.svgResize(ws); scrollTop(); } }, 700);
    } else wsFor = null;
    renderPanel(); renderTools();
    view.focus(e.x, e.y, 0.25);
    if (k.programmable && autoPause() && speed > 0) { resumeSpeed = speed; setSpeed(0); toast('⏸ Pause, solange du programmierst'); }
  }
  // Programm oben links anzeigen (Start-Block oben statt mittig)
  function flyoutPx() { const f = ws.getToolbox() && ws.getToolbox().getFlyout(); return f && f.isVisible() ? f.getWidth() : 0; }
  // Klappt eine Rubrik auf, rückt das Programm nach rechts, damit es nicht verdeckt wird
  function clearOfFlyout() {
    const f = ws.getToolbox() && ws.getToolbox().getFlyout(); if (!f || !f.isVisible()) return;
    const tops = ws.getTopBlocks(true); if (!tops.length) return;
    const bb = ws.getBlocksBoundingBox(), v = ws.getMetricsManager().getViewMetrics(true);
    const need = v.left + (f.getWidth() + 24) / ws.scale;
    if (bb.left >= need) return;
    const was = loadingWs; loadingWs = true; B.Events.disable();
    try { for (const b of tops) b.moveBy(need - bb.left, 0); } finally { B.Events.enable(); setTimeout(() => { loadingWs = was; }, 0); }
  }
  function scrollTop() {
    const tops = ws.getTopBlocks(true); if (!tops.length) return ws.scrollCenter();
    // Blöcke in die linke obere Ecke der Ansicht schieben (ohne „geändert“-Markierung)
    const bb = ws.getBlocksBoundingBox(), v = ws.getMetricsManager().getViewMetrics(true);
    const fw = (flyoutPx() + 24) / ws.scale;   // Platz für die aufgeklappte Rubrik lassen
    const dx = v.left + fw - bb.left, dy = v.top + 24 - bb.top;
    if (Math.abs(dx) < 2 && Math.abs(dy) < 2) return;
    const was = loadingWs; loadingWs = true; B.Events.disable();
    try { for (const b of tops) b.moveBy(dx, dy); } finally { B.Events.enable(); setTimeout(() => { loadingWs = was; }, 0); }
  }
  let resumeSpeed = 0;
  const autoPause = () => localStorage.getItem('systemwerk-kolonie-autopause') !== '0';
  function resume() { if (resumeSpeed) { setSpeed(resumeSpeed); resumeSpeed = 0; } }
  function storeWs() {
    if (wsFor == null) return;
    const e = col.get(wsFor);
    if (e && e.dirty) e.draft = B.serialization.workspaces.save(ws);
    wsFor = null;
  }
  function closePanel() {
    storeWs();
    selected = null;
    resume();
    $('panel').classList.remove('open'); document.body.classList.remove('panel-open');
  }
  function apply() {
    const e = col.get(selected); if (!e) return;
    const state = B.serialization.workspaces.save(ws);
    let prog;
    try { prog = SW.programFromWorkspace(ws); } catch (err) { return toast('Programm fehlerhaft'); }
    e.state = state; e.draft = null; e.dirty = false; wsBase = state;
    const same = col.entities.filter(x => x.kind === e.kind && !x.own);
    if (!e.own && same.length > 1) {
      col.setSharedProgram(e.kind, prog, state);
      for (const x of same) x.state = state;
      toast('▶ Programm läuft auf allen ' + same.length + ' ' + pluralOf(e.kind) + ' 🔗');
    } else {
      if (!e.own) col.shared[e.kind] = { state };
      col.setProgram(e.id, prog, state);
      toast('▶ ' + e.label + ': Programm läuft');
    }
    renderTools();
    resume();
  }
  const PLURAL = { rover: 'Rovern', drone: 'Drohnen', drill: 'Bohrern', solar: 'Solarfeldern', habitat: 'Habitaten', refinery: 'Raffinerien', sorter: 'Sortierern', electrolysis: 'Elektrolysen', greenhouse: 'Gewächshäusern', lab: 'Laboren' };
  const pluralOf = k => PLURAL[k] || C.KINDS[k].name;
  function renderTools() {
    const e = col.get(selected), box = $('pTools');
    if (!e) return;
    box.innerHTML = '';
    const btn = (txt, fn, cls, title) => { const b = document.createElement('button'); b.className = 'btn ' + (cls || 'ghost'); b.textContent = txt; b.onclick = fn; if (title) b.title = title; box.appendChild(b); return b; };
    const k = C.KINDS[e.kind];
    if (k.programmable) {
      btn(e.dirty ? '▶ Übernehmen & starten' : (e.running ? '↻ Neu starten' : '▶ Starten'), apply, e.dirty ? 'dirty' : 'primary', 'Programm übernehmen und von vorn starten');
      if (e.running) btn('■ Stopp', () => { col.stopProgram(e); renderTools(); });
      // gemeinsames Programm für alle Objekte dieser Art
      const lab = document.createElement('label'); if (e.kind === 'base' || e.kind === 'tower' || e.kind === 'comms') lab.style.display = 'none'; lab.className = 'share';
      const shareOn = !(col.shareOff || {})[e.kind];
      lab.innerHTML = '<input type="checkbox"' + (shareOn ? ' checked' : '') + '> 🔗 gleiches Programm für alle ' + pluralOf(e.kind);
      lab.title = 'An: Übernehmen gilt für alle ' + pluralOf(e.kind) + ' ohne eigenes Programm – auch für neu gebaute. Aus: nur für dieses Objekt.';
      lab.querySelector('input').onchange = ev => {
        // gilt für alle Objekte dieser Art
        const on = ev.target.checked;
        col.shareOff = col.shareOff || {}; if (on) delete col.shareOff[e.kind]; else col.shareOff[e.kind] = true;
        for (const x of col.entities) if (x.kind === e.kind) x.own = !on;
        toast(on ? '🔗 Ab jetzt gilt „Starten“ für alle ' + pluralOf(e.kind) : '✎ Jede(r) ' + C.KINDS[e.kind].name + ' hat jetzt ein eigenes Programm');
        renderTools();
      };
      box.appendChild(lab);
      const ap = document.createElement('label'); ap.className = 'share';
      ap.innerHTML = '<input type="checkbox"' + (autoPause() ? ' checked' : '') + '> ⏸ beim Programmieren pausieren';
      ap.querySelector('input').onchange = ev => localStorage.setItem('systemwerk-kolonie-autopause', ev.target.checked ? '1' : '0');
      box.appendChild(ap);
    }
    if (C.MOB(e.kind) && (e.crashed || e.battery < 5)) btn('🛟 Bergen', () => {
      const b = col.base(); Object.assign(e, { x: b.x + 1, y: b.y + 1, battery: 40, crashed: false, cargo: null, error: null, target: null });
      col.restart(e); toast('🛟 ' + e.label + ' ist zurück an der Basis (Akku 40 %)'); renderTools();
    }, 'primary', 'Holt sie kostenlos zur Basis zurück – die Ladung geht verloren.');
    if (e.hp < 100 && !C.MOB(e.kind)) btn('🔧 Reparieren (2 Stahl)', () => {
      if (col.stock.stahl < 2) return toast('Nicht genug Stahl');
      col.stock.stahl -= 2; e.hp = 100; toast(e.label + ' repariert'); renderTools();
    });
    if (e.kind === 'belt' || e.kind === 'sorter') btn('↻ Drehen', () => { e.dir = (e.dir + 1) % 6; renderPanel(); });
    if (e.kind === 'base' && C.BASE_UP[(e.level || 1) + 1]) { const lv = (e.level || 1) + 1; btn('🏗 Ausbauen auf Stufe ' + lv + ' (' + fmtCost(C.BASE_UP[lv]) + ')', () => { const r = col.upgradeBase(); toast(r.ok ? '🏗 Basis Stufe ' + lv + ': Lager ' + C.BASE_CAPS[lv] + ' je Sorte' : r.msg); renderPanel(); }, 'primary', 'Mehr Lagerplatz: Stufe 2 = 60, Stufe 3 = 80 je Sorte'); }
    if (e.pin != null) btn('↻ Eingang drehen', () => { col.rotatePort(e, 'in'); renderPanel(); }, 'ghost', 'Der Eingang (blauer Anschluss) wandert eine Seite weiter');
    if (e.pout != null) btn('↻ Ausgang drehen', () => { col.rotatePort(e, 'out'); renderPanel(); }, 'ghost', 'Der Ausgang (oranger Anschluss) wandert eine Seite weiter');
    if (e.kind !== 'base' && e.kind !== 'tower' && e.kind !== 'comms') btn('♻ Abbauen', () => { if (confirmDemolish(e)) { col.demolish(e.id); closePanel(); } }, 'ghost', 'Gibt die Hälfte des Materials zurück');
  }
  function confirmDemolish(e) { return global.confirm(e.label + ' wirklich abbauen?'); }

  // Arbeitsfortschritt (Raffinerie, Bohrer, Labor …): Anteil und Restzeit
  function work(e) {
    if (C.MOB(e.kind) || !e.running || !(e.busy > 0) || !(e.workTotal >= 8) || e.status) return null;
    const k = 1 - e.busy / e.workTotal;
    return { k, pct: Math.round(k * 100), rest: Math.ceil(e.busy / TPS) };
  }
  // Füllbalken
  const bar = (n, max, col) => '<span class="fbar"><i style="width:' + Math.min(100, Math.round(n / max * 100)) + '%;background:' + col + '"></i></span>';
  function refineryInfo(e) {
    let h = '<div class="rezepte">';
    for (const k in C.RECIPES) {
      const r = C.RECIPES[k];
      const ok = Object.keys(r.input).every(i => e.input[i] >= r.input[i]);
      const aktiv = e.recipe === k || (e.action && e.action.type === 'c_process' && e.action.recipe === k);
      h += '<div class="rz' + (aktiv ? ' aktiv' : '') + '"><b>' + C.RES[k].name + '</b><span>' +
        Object.keys(r.input).map(i => '<em class="' + (e.input[i] >= r.input[i] ? 'ok' : 'no') + '">' + r.input[i] + ' ' + C.RES[i].name + '</em>').join(' + ') +
        ' → 1 ' + C.RES[k].name + '</span><small>' + (r.ticks / 2) + ' s · ⚡ ' + r.energy + (ok ? ' · ✓ möglich' : '') + '</small></div>';
    }
    h += '</div><div class="kv wide"><span>Eingang</span>' + ['erz', 'eis', 'silizium'].map(i => C.RES[i].name + ' ' + e.input[i] + '/' + C.REF_IN + ' ' + bar(e.input[i], C.REF_IN, C.RES[i].color)).join(' &nbsp; ') + '</div>' +
      '<div class="kv wide"><span>Ausgang</span>' + (e.outN ? e.outN + ' ' + C.RES[e.output].name : 'leer') + ' /10 ' + bar(e.outN, 10, '#34d399') + '</div>' +
      '<div class="desc">Rohstoffe bringen Drohnen („lade ab“) oder Förderbänder. Fertiges holt eine Drohne mit „nimm auf“ – oder die Raffinerie legt es mit „gib aus aufs Band“ auf ein Band.</div>';
    return h;
  }
  function storeInfo(store, cap, titel) {
    const keys = Object.keys(C.RES).filter(r => (store[r] || 0) >= 1);
    const total = keys.reduce((a, r) => a + Math.floor(store[r]), 0);
    return '<div class="kv wide"><span>' + titel + '</span>' + (keys.length ? keys.map(r => C.RES[r].name + ' <b>' + Math.floor(store[r]) + '</b>').join(' · ') : 'leer') + (cap ? ' &nbsp; ' + total + '/' + cap + ' ' + bar(total, cap, '#fbbf24') : '') + '</div>';
  }
  function renderPanel() {
    const e = col.get(selected);
    if (!e) { closePanel(); return; }
    const kv = (k, v) => '<div class="kv"><span>' + k + '</span>' + v + '</div>';
    let h = '';
    const st = e.building ? '🏗 im Bau' : e.error ? '❌ Fehler' : e.noPower ? '⚡ kein Strom' : e.status ? '⏳ ' + e.status : e.running ? '▶ läuft' : C.KINDS[e.kind].programmable ? '⏸ kein Programm aktiv' : '';
    $('pState').textContent = st;
    const DN = ['Osten', 'Südosten', 'Südwesten', 'Westen', 'Nordwesten', 'Nordosten'];
    if (e.pin != null || e.pout != null) {
      const ps = col.portState(e), part = [];
      if (e.pin != null) part.push('<b style="color:#38bdf8">⮕ Eingang</b> ' + DN[e.pin] + (ps.in ? ' ✅' : ' <span style="color:#fbbf24">– kein Band</span>'));
      if (e.pout != null) part.push('<b style="color:#fb923c">⮕ Ausgang</b> ' + DN[e.pout] + (ps.out ? ' ✅' : ' <span style="color:#fbbf24">– kein Band</span>'));
      h += '<div class="kv wide"><span>Anschlüsse</span>' + part.join(' · ') + '</div>';
    }
    if (e.kind === 'greenhouse') h += kv('Ernte', Math.floor(e.food || 0) + ' / ' + C.GH_CAP + ' Nahrung') + kv('Pflanzen', Math.round(e.plants == null ? 100 : e.plants) + ' %' + (e.plantState === 'hot' ? ' <span style="color:#f87171">– Lampe am Tag verbrennt sie!</span>' : e.plantState === 'cold' ? ' <span style="color:#93c5fd">– nachts ohne Lampe: sie erfrieren!</span>' : '')) + kv('Lampe', e.lamp ? '💡 an' : 'aus');
    if (e.kind === 'habitat') h += kv('Nahrung', Math.floor(e.food || 0) + ' / ' + C.HAB_FOOD + ' (per Band oder Drohne anliefern)');
    if ((e.kind === 'silo' || e.kind === 'depot') && e.groupSize > 1) h += kv('Lagerverbund', e.groupSize + ' Lager, Kapazität ' + col.storCap(e) + (e.master ? ' – Ein-/Ausgang am ' + (col.get(e.master) || {}).label : ' – Ein- und Ausgang hier'));
    if (e.kind === 'habitat') h += kv('Verbund', e.cluster === 'stadt' ? '🏙 Kuppelstadt (4 Plätze)' : e.cluster === 'gross' ? '🏘 Großhabitat (3 Plätze)' : 'einzeln (2 Plätze) – 3 Habitate, die sich gegenseitig berühren, bilden ein Großhabitat') + kv('Wasser', e.dry ? '<span style="color:#f87171">fehlt!</span>' : 'versorgt');
    if (e.kind === 'tower') {
      const R = col.rocket || { phase: 'none' }, PH = { none: 'keine – nächste in ' + Math.max(0, Math.ceil((col.nextSupply - col.tick) / C.SOL * 24)) + ' h', wait: '📡 wartet auf Landefreigabe', descent: '⬇ Sinkflug', abort: '↗ Abbruch, setzt neu an', landed: '🛬 am Turm', launch: '🚀 startet', leave: '↗ fliegt zurück' };
      h += kv('Rakete', PH[R.phase] + (R.phase !== 'none' && R.phase !== 'landed' ? ' · ' + Math.round(R.alt) + ' m' : '')) + kv('Fangarme', e.arms === 'closed' ? 'geschlossen' : 'offen');
      if (R.phase === 'landed') h += kv('Fracht', Object.keys(R.cargo).filter(r => R.cargo[r] > 0).map(r => R.cargo[r] + ' ' + C.RES[r].name).join(', ') || 'leer');
      if (col.autoTower()) h += '<div class="kv wide"><span>Hinweis</span>In den ersten beiden Kapiteln arbeitet der Turm noch automatisch. Ab „Erdshuttle“ musst du ihn programmieren.</div>';
    }
    if (e.kind === 'comms') {
      const R = col.rocket || { phase: 'none' };
      if (R.phase === 'wait' && R.msg) {
        h += '<div class="kv wide"><span>Empfangen</span><code>' + R.msg.enc + '</code> · Stufe ' + R.msg.lvl + (R.msg.lvl < 3 ? ' (Schlüssel ' + R.msg.key + ')' : ' (Schlüssel geheim – probieren, Klartext beginnt mit „LANDE“)') + '</div>';
        h += '<div class="kv wide"><span>Ausgabe</span><code>' + ((col.cipher && col.cipher.output) || '–') + '</code></div>';
        if (R.lastSent != null) h += kv('Gesendet', R.lastSent + (R.lastOk ? ' ✅' : ' ❌ falsch'));
      } else h += kv('Funk', R.phase === 'none' ? 'keine Landeanfrage' : 'Landung freigegeben');
      if (col.autoTower()) h += '<div class="kv wide"><span>Hinweis</span>In den ersten beiden Kapiteln gibt die Zentrale die Landung noch selbst frei.</div>';
    }
    if (e.kind === 'base') {
      const lv = e.level || 1, up = C.BASE_UP[lv + 1];
      h += kv('Ausbaustufe', lv + ' von 3') + '<div class="kv wide"><span>Lager</span>höchstens ' + C.BASE_CAPS[lv] + ' je Sorte – Überschuss geht verloren. Verteile auf Lagersilos/Kistenlager' + (up ? ' oder baue die Basis aus.' : '.') + '</div>';
    }
    const w = work(e);
    if (w) h += '<div class="kv wide"><span>Arbeit</span>' + bar(w.pct, 100, '#22d3ee') + ' ' + w.pct + ' % · noch ' + w.rest + ' s</div>';
    if (e.kind === 'rover') h += kv('Akku', Math.round(e.battery) + ' %') + kv('Signale', ['eis', 'erz', 'silizium'].map(r => C.RES[r].name + ' ' + col.signal(e, r)).join(' · ')) + kv('letzte Probe', e.lastProbe == null ? '–' : e.lastProbe ? 'fündig ✅' : 'nichts');
    if (e.kind === 'drone') h += kv('Akku', Math.round(e.battery) + ' %') + kv('Ladung', (e.cargo ? e.cargo.n + ' ' + C.RES[e.cargo.res].name : 'leer') + ' / ' + col.cargoCap(e) + '');
    if (e.kind === 'drill') h += kv('Rohstoff', e.res ? C.RES[e.res].name : '–') + kv('Puffer', e.buffer + ' / 10') + kv('Vorkommen', (col.tileAt(e.x, e.y) || {}).amount);
    if (e.kind === 'solar') h += kv('Zustand', Math.round(e.hp) + ' %') + kv('Stellung', e.open ? 'ausgeklappt' : 'eingeklappt') + kv('Tageslicht', Math.round(col.daylight() * 100) + ' %');
    if (e.kind === 'refinery') h += refineryInfo(e);
    if (e.kind === 'silo') h += storeInfo(e.store, C.SILO_CAP, 'Lagersilo');
    if (e.kind === 'depot') h += storeInfo(e.store, C.DEPOT_CAP, 'Kisten');
    if (e.kind === 'base') h += storeInfo(col.stock, null, 'Zentrallager');
    if (e.kind === 'habitat') h += kv('Innen', e.temp.toFixed(1) + ' °C') + kv('Außen', Math.round(col.outsideTemp()) + ' °C') + kv('Heizung', e.heat + ' %') + kv('Zustand', Math.round(e.hp) + ' %');
    if (e.kind === 'battery' || e.kind === 'base') h += kv('Stromspeicher', Math.round(col.grid.stored) + ' / ' + col.grid.cap);
    if (e.kind === 'lab') h += kv('Forschungspunkte', Math.floor(col.research.points)) + kv('Crew', col.crew.length) + kv('Zustand', Math.round(e.hp) + ' %');
    if (e.kind === 'radio') h += kv('Signale gesendet', col.stats.signals || 0);
    if (e.kind === 'belt' || e.kind === 'sorter') h += kv('Richtung', ARROWS[e.dir]) + kv('Teil', e.item ? C.RES[e.item.res].name : '–');
    if (e.kind === 'electrolysis') h += kv('Wasser im Lager', Math.floor(col.stock.wasser)) + kv('Sauerstoff', Math.floor(col.stock.o2)) + kv('Zustand', Math.round(e.hp) + ' %');
    if (e.kind === 'greenhouse') h += kv('Lampe', e.lamp ? 'an' : 'aus') + kv('Licht', col.plantLight(e) ? 'genug' : 'zu dunkel') + kv('Nahrung', Math.floor(col.stock.nahrung)) + kv('Zustand', Math.round(e.hp) + ' %');
    if (e.kind === 'base') {
      h += kv('Crew', col.crew.length + ' / ' + col.housing() + ' Plätze') + kv('Nachschub in', Math.max(0, Math.ceil((col.nextSupply - col.tick) / C.SOL * 24)) + ' h');
      for (const p of col.crew) h += kv('🧑‍🚀 ' + p.name, Math.round(p.health) + ' %');
    }
    if (['drill', 'refinery', 'solar'].includes(e.kind) && e.hp < 100 && !h.includes('Zustand')) h += kv('Zustand', Math.round(e.hp) + ' %');
    h += '<div class="desc">' + C.KINDS[e.kind].info + '</div>';
    $('pInfo').innerHTML = h;
    const pe = $('pError');
    pe.classList.toggle('show', !!e.error);
    pe.textContent = e.error ? '❌ ' + e.error.msg : '';
    // laufenden Block hervorheben
    if (wsFor === e.id && !e.dirty) {
      const id = e.error ? e.error.blockId : e.blockId;
      if (id !== ws.__hl) { try { ws.highlightBlock(id && ws.getBlockById(id) ? id : null); } catch (_) {} ws.__hl = id; }
    }
  }

  /* ---------- Anzeigen ---------- */
  function renderStockBar() {
    const box = $('stock'); box.innerHTML = '';
    for (const r of ['eis', 'erz', 'silizium', 'stahl', 'zelle', 'wasser', 'o2', 'nahrung']) {
      const d = document.createElement('div'); d.className = 'res'; d.title = C.RES[r].name; d.dataset.r = r;
      d.innerHTML = resIcon(r) + '<span>' + C.RES[r].name + '</span><b>0</b>';
      box.appendChild(d);
    }
  }
  // Vorräte der Crew: reichen sie noch einen Sol?
  const warned = {};
  // Funk-Konsole: was die Rakete sendet, was der Turm antwortet, was zu tun ist
  let radioKey = '';
  function renderRadio() {
    const R = col.rocket, chip = $('rocketChip'), hud = $('radioHud');
    if (hud && !hud.hidden) hud.hidden = true;
    if (!R || R.phase === 'none') { if (!chip.hidden) chip.hidden = true; radioKey = ''; return; }
    const tw = col.tower(), cm = col.comms(), out = (col.cipher && col.cipher.output || '').trim();
    let h = '', cls = '', target = tw, tip = '';
    if (R.phase === 'wait') {
      const ok = out.toUpperCase() === R.msg.plain || R.lastOk;
      cls = ok ? 'ok' : 'bad'; target = cm;
      h = '📡 <code>' + R.msg.enc + '</code> → <code>' + (out || (cm && cm.running ? '…' : '?')) + '</code>';
      tip = 'Landeanfrage (Stufe ' + R.msg.lvl + '). ' + (col.autoTower() ? 'Wird noch automatisch freigegeben.' : !cm ? 'Keine Kommunikationszentrale!' : !cm.running ? 'Kommunikationszentrale hat kein laufendes Programm – antippen und programmieren.' : ok ? 'Richtig entschlüsselt.' : 'Noch nicht richtig entschlüsselt.') + ' Wartet noch ' + Math.max(0, Math.ceil((2 * C.SOL - (col.tick - R.t)) / C.SOL * 24)) + ' h.';
    } else if (R.phase === 'descent' || R.phase === 'abort') {
      cls = col.blast ? 'bad' : ''; h = (R.phase === 'abort' ? '↗' : '⬇') + ' 🚀 ' + Math.round(R.alt) + ' m' + (tw && tw.arms === 'closed' ? ' · Arme zu' : '') + (col.blast ? ' · 🌪' : '');
      tip = 'Sinkflug: Fangarme bei höchstens 8 m schließen. Zu früh → Abbruch, zu spät → harte Landung.';
    } else if (R.phase === 'landed') {
      const left = Object.values(R.cargo).reduce((a, b) => a + b, 0);
      h = '🛬 Rakete am Turm · ' + (left ? 'Fracht ' + left : 'leer – starten'); tip = left ? 'Fracht mit dem Startturm entladen.' : 'Rakete starten, damit die nächste kommen kann.';
    } else h = '🚀 ' + (R.phase === 'launch' ? 'Start' : 'fliegt zurück') + ' · ' + Math.round(R.alt) + ' m';
    const nearOpen = R.phase !== 'landed' ? col.entities.filter(x => x.kind === 'solar' && x.open && tw && C.HEX.dist(x.x, x.y, tw.x, tw.y) <= C.BLAST_R).length : 0;
    if (nearOpen) { h += ' · 🌪 ' + nearOpen + ' ☀'; tip += ' ' + nearOpen + ' offene Solarfelder im Staubbereich – einfahren!'; }
    const key = h + cls + tip;
    if (key === radioKey) return; radioKey = key;
    chip.innerHTML = h; chip.className = 'rchip ' + cls; chip.title = tip; chip.hidden = false;
    chip.onclick = () => { const t = target || tw; if (t) { select(t.id); view.focus(t.x, t.y); } };
  }
  function supplyWarnings() {
    const out = [], n = col.crew.length;
    const need = { o2: 0.01, wasser: col.has('recycle') ? 0.003 : 0.005, nahrung: 0.004 };
    if (n) for (const r in need) {
      const have = r === 'nahrung' ? col.entities.filter(h => h.kind === 'habitat').reduce((a, h) => a + (h.food || 0), 0) : col.stock[r];
      const sols = have / (need[r] * n * C.SOL);
      if (sols < 1) out.push({ r, txt: (r === 'nahrung' ? 'Nahrung in den Habitaten' : C.RES[r].name) + (have < 0.5 ? ' ist AUS!' : ' reicht nur noch ' + (sols * 24).toFixed(0) + ' h'), bad: sols < 0.35 });
    }
    if (col.superflare && col.tick >= col.superflare.warnAt && col.tick < col.superflare.start + col.superflare.len) {
      const act = col.superflareActive();
      out.push({ r: 'flare', txt: act ? '☢ Sonnensturm! Alles in Deckung' : '☢ Sonnensturm in ' + Math.max(0, Math.ceil((col.superflare.start - col.tick) / C.SOL * 24)) + ' h – Solarfelder einfahren, Drohnen/Rover zur Basis', bad: act });
    }
    const e = col.grid.stored / col.grid.cap;
    if (e < 0.15) out.push({ r: 'strom', txt: 'Strom fast leer (' + Math.round(e * 100) + ' %)', bad: e < 0.05 });
    if (col.crew.some(p => p.health < 50)) out.push({ r: 'crew', txt: 'Crew geschwächt (♥ ' + Math.round(Math.min(...col.crew.map(p => p.health))) + ' %)', bad: true });
    for (const w of out) if (!warned[w.r + w.bad]) { warned[w.r + w.bad] = true; toast('⚠ ' + w.txt); }
    for (const k in warned) if (!out.some(w => k === w.r + w.bad)) delete warned[k];
    const bar = $('warnBar');
    bar.innerHTML = out.map(w => '<span class="' + (w.bad ? 'bad' : '') + '">⚠ ' + w.txt + '</span>').join('');
    bar.classList.toggle('show', out.length > 0);
    for (const d of $('stock').children) d.classList.toggle('low', out.some(w => w.r === d.dataset.r));
  }
  function renderHud() {
    supplyWarnings();
    renderRadio();
    renderTut();
    const th = $('top').offsetHeight + 'px'; if (renderHud.th !== th) { renderHud.th = th; document.documentElement.style.setProperty('--topH', th); }
    const p = col.phase, hh = Math.floor(p * 24), mm = Math.floor((p * 24 - hh) * 60);
    $('tSol').textContent = 'Sol ' + col.sol;
    $('tClock').textContent = String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0');
    $('tWeather').textContent = col.stormActive() ? '🌪 Sturm' : col.stormWarning() ? '⚠ Sturmwarnung' : col.isNight() ? '🌙 ' + Math.round(col.outsideTemp()) + '°C' : '☀ ' + Math.round(col.outsideTemp()) + '°C';
    const g = col.grid, k = g.stored / g.cap;
    $('eFill').style.width = Math.round(k * 100) + '%';
    $('eFill').classList.toggle('low', k < 0.15);
    $('eText').textContent = Math.round(g.stored) + ' / ' + g.cap;
    $('eFlow').textContent = '+' + ((g.lastProd || 0) * TPS).toFixed(1) + ' −' + ((g.lastUse || 0) * TPS).toFixed(1);
    const cap = col.baseCap();
    for (const d of $('stock').children) { const v = Math.floor(col.stock[d.dataset.r]); d.querySelector('b').textContent = v; d.classList.toggle('full', v >= cap); d.title = (C.RES[d.dataset.r] || {}).name + ': ' + v + ' / ' + cap + ' (Basislager Stufe ' + (col.base().level || 1) + ')'; }
    const hp = col.crew.length ? Math.round(col.crew.reduce((a, p) => a + p.health, 0) / col.crew.length) : null;
    $('crewChip').innerHTML = '🧑‍🚀 ' + col.crew.length + '/' + col.housing() + (hp != null ? ' <span class="' + (hp < 40 ? 'bad' : hp < 70 ? 'warn' : 'ok') + '">♥ ' + hp + '%</span>' : '');
    $('crewChip').title = 'Crew / Plätze im Habitat' + (col.crewLack && col.crewLack.length ? ' – es fehlt: ' + col.crewLack.map(r => C.RES[r].name).join(', ') : '');
    updateBuildBar();
    // Protokoll
    const log = $('log'), last = col.log.slice(-6);
    const key = last.length + ':' + (last.length ? last[last.length - 1].tick + last[last.length - 1].msg : '');
    if (log.dataset.k !== key) { log.dataset.k = key; log.innerHTML = last.map(l => '<div class="l ' + l.kind + '">' + l.msg + '</div>').join(''); }
  }
  function renderGoals() {
    const box = $('goals'); box.innerHTML = '';
    let done = 0;
    const list = col.activeGoals();
    const camp = col.mode === 'campaign';
    $('goalsTitle').textContent = camp ? (col.chapter < C.CHAPTERS.length ? '📖 Kapitel ' + (col.chapter + 1) + ': ' + C.CHAPTERS[col.chapter].title : '🏆 Kampagne geschafft') : '🏅 Ziele';
    for (const g of list) {
      const def = C.GOALS.find(x => x.id === g.id); if (!def) continue;
      if (g.done) done++;
      const open = list.filter(x => !x.done).indexOf(g);
      const d = document.createElement('div'); d.className = 'g' + (g.done ? ' done' : open >= 2 ? ' later' : '');
      d.innerHTML = '<b>' + def.title + '</b>' + (g.done ? '' : def.text + '<div class="hint">💡 ' + def.hint + '</div>');
      d.onclick = () => d.classList.toggle('open');
      box.appendChild(d);
    }
    $('goalsCount').textContent = done + ' / ' + list.length;
    box.classList.add('collapsed');
  }
  const markers = new Map();
  function renderMarkers() {
    const host = $('markers'), seen = new Set();
    for (const e of col.entities) {
      let txt = null, cls = 'mk';
      if (e.error) { txt = '!'; cls += ' err'; }
      else if (e.building) txt = '🏗';
      else if (e.noPower) txt = '⚡';
      else if (C.MOB(e.kind) && e.battery < 20) txt = '🪫';
      else if (e.kind === 'rover' && e.probeAt != null && col.tick - e.probeAt < 8) { txt = e.lastProbe ? '🧪 Fund!' : '🧪 nichts – Eis ' + col.signal(e, 'eis'); cls = 'mk lbl'; }
      else if (e.kind === 'solar' && e.hp <= 0) txt = '💥';
      else if (e.kind === 'habitat') { txt = e.temp.toFixed(0) + ' °C'; cls += ' lbl'; }
      else if (e.status) txt = '⏳';
      const w = work(e);
      if (w && !e.error && !e.building && !e.noPower) { txt = (e.kind === 'refinery' && e.recipe ? '⚙ ' + C.RES[e.recipe].name + ' ' : '') + w.rest + ' s'; cls = 'mk lbl prog'; }
      else if (!txt && e.kind === 'refinery' && e.recipe) txt = '⚙ ' + C.RES[e.recipe].name;
      if (!txt) continue;
      const p = view.screenPos(e.x, e.y, e.kind === 'drone' ? 1.5 : e.kind === 'rover' ? 1.0 : e.kind === 'tower' ? 3.2 : 1.4);
      if (!p.vis) continue;
      seen.add(e.id);
      let m = markers.get(e.id);
      if (!m) { m = document.createElement('div'); host.appendChild(m); markers.set(e.id, m); }
      m.className = cls; m.textContent = txt;
      if (w && cls.includes('prog')) m.style.setProperty('--k', w.pct + '%');
      m.style.left = p.x + 'px'; m.style.top = p.y + 'px';
    }
    for (const [id, m] of markers) if (!seen.has(id)) { m.remove(); markers.delete(id); }
  }

  /* ---------- Menü / Spielstände ---------- */
  function openMenu() {
    worldUi();
    const box = $('slots');
    const st = Cloud && Cloud.angemeldet() ? Cloud.sitzung() : null;
    box.innerHTML = '<p class="muted">' + (st ? '👤 Angemeldet als <b>' + st.code + '</b> – dein Stand wird für deine Lehrkraft gespeichert.' : 'Nicht angemeldet: Der Stand bleibt auf diesem Gerät. (Anmelden mit Code auf der Systemwerk-Startseite.)') + '</p><h3>Spielstände</h3>';
    for (const n of ['auto', 1, 2, 3]) {
      const raw = localStorage.getItem(SAVE_KEY(n));
      const d = document.createElement('div'); d.className = 'slot';
      let info = '<b>' + (n === 'auto' ? 'Automatisch' : 'Platz ' + n) + '</b> – ';
      if (raw) { try { const s = JSON.parse(raw); info += (s.mode === 'campaign' ? 'Kampagne Kap. ' + ((s.chapter || 0) + 1) : 'Frei') + ' · Sol ' + (Math.floor(s.tick / C.SOL) + 1) + ' · ' + C.DIFF[s.difficulty].name + ' · Karte ' + s.seed + ' · ' + new Date(s.savedAt || 0).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' }); } catch (_) { info += 'beschädigt'; } }
      else info += 'leer';
      d.innerHTML = '<div class="si">' + info + '</div>';
      const b = (t, fn) => { const x = document.createElement('button'); x.className = 'btn ghost'; x.textContent = t; x.onclick = fn; d.appendChild(x); };
      if (n !== 'auto') b('Speichern', () => { if (save(n)) { toast('Gespeichert auf Platz ' + n); openMenu(); } });
      if (raw) b('Laden', () => { try { loadGame(JSON.parse(raw)); $('menu').classList.remove('show'); toast('Spielstand geladen'); } catch (err) { toast(/Alter Spielstand/.test(err.message) ? err.message : 'Laden fehlgeschlagen'); } });
      box.appendChild(d);
    }
    $('menu').classList.add('show');
  }

  function bindUi() {
    for (const b of document.querySelectorAll('.speed .btn')) b.onclick = () => setSpeed(+b.dataset.speed);
    setSpeed(1);
    $('btnMenu').onclick = () => { setSpeed(0); openMenu(); };
    $('btnCloseMenu').onclick = () => { $('menu').classList.remove('show'); setSpeed(1); };
    $('btnNew').onclick = () => {
      const diff = document.querySelector('input[name=diff]:checked').value, seed = Math.max(1, Math.min(99999, +$('seed').value || 1));
      const mode = document.querySelector('input[name=mode]:checked').value;
      if (col && col.tick > C.SOL * 0.3 && !global.confirm('Neue Kolonie starten? Der automatische Spielstand wird überschrieben.')) return;
      if (mode === 'tutorial') { $('menu').classList.remove('show'); let st = 0; try { st = +localStorage.getItem('systemwerk-kolonie-tutorial') || 0; } catch (e) { /* */ } if (st && !global.confirm('Beim letzten Tutorial-Schritt (' + (st + 1) + ') weitermachen? „Abbrechen“ startet von vorn.')) st = 0; return startTutorial(st); }
      newGame(diff, seed, mode); save('auto');
      $('menu').classList.remove('show');
      if (mode === 'campaign') showChapter(); else if (mode === 'europa') { setSpeed(1); toast('🪐 ' + C.WORLDS.europa.story); } else { setSpeed(1); toast('🚀 Gelandet! Wähle die Drohne aus und programmiere sie.'); }
    };
    $('pClose').onclick = closePanel;
    $('btnStoryOk').onclick = () => { $('story').classList.remove('show'); setSpeed(1); };
    $('btnResearch').onclick = () => { $('research').classList.add('show'); renderResearch(); };
    $('btnResearchClose').onclick = () => $('research').classList.remove('show');
    $('bbToggle').onclick = () => document.body.classList.toggle('bb-hidden');
    $('btnCrisisOk').onclick = () => { $('crisis').classList.remove('show'); setSpeed(1); };
    $('rotL').onclick = () => view.rotate(-1);
    $('rotR').onclick = () => view.rotate(1);
    $('homeCam').onclick = () => { const b = col.base(); view.focus(b.x, b.y); };
    $('goalsHead').onclick = () => $('goals').classList.toggle('collapsed');
    global.addEventListener('keydown', e => {
      if (e.target.closest && e.target.closest('#cblockly, input')) return;
      if (e.key === 'Escape') { buildKind = null; view.setGhost(null); updateBuildBar(); closePanel(); }
      if (e.key === 'r' || e.key === 'R') { buildDir = (buildDir + 1) % 6; updateBuildBar(); }
      if (e.key === 'q' || e.key === 'Q') view.rotate(-1);
      if (e.key === 'e' || e.key === 'E') view.rotate(1);
      if (e.key === ' ') { setSpeed(speed ? 0 : 1); e.preventDefault(); }
    });
    const topH = () => document.documentElement.style.setProperty('--topH', $('top').offsetHeight + 'px');
    topH();
    global.addEventListener('resize', () => { topH(); if (ws) B.svgResize(ws); });
    global.addEventListener('beforeunload', () => { storeWs(); save('auto'); });
  }
  function setSpeed(s) { speed = s; for (const b of document.querySelectorAll('.speed .btn')) b.classList.toggle('on', +b.dataset.speed === s); }

  /* ---------- Kampagne & Forschung ---------- */
  function showChapter() {
    setSpeed(0);
    const ch = C.CHAPTERS[col.chapter];
    if (!ch) {
      $('storyTitle').textContent = '🏆 Kampagne geschafft!';
      $('storyText').textContent = 'Deine Kolonie versorgt sich selbst und trotzt dem Mars. Du kannst frei weiterspielen und weiter forschen.';
      $('storyMeta').innerHTML = '';
    } else {
      $('storyTitle').textContent = 'Kapitel ' + (col.chapter + 1) + ': ' + ch.title;
      $('storyText').textContent = ch.story;
      $('storyMeta').innerHTML = (ch.unlock.length ? '<p><b>Neu:</b> ' + ch.unlock.map(k => C.KINDS[k].icon + ' ' + C.KINDS[k].name).join(' · ') + '</p>' : '') +
        '<p><b>Ziele:</b></p><ul>' + ch.goals.map(id => { const d = C.GOALS.find(g => g.id === id); return '<li><b>' + d.title + '</b> – ' + d.text + '</li>'; }).join('') + '</ul>' +
        (ch.events ? '<p class="warn">⚠ Ab jetzt: Meteoriten, Kältewellen, Sonneneruptionen und Defekte.</p>' : ch.storms ? '<p class="warn">⚠ Ab jetzt: Staubstürme.</p>' : '');
    }
    $('story').classList.add('show');
  }
  function renderResearch() {
    $('btnResearch').textContent = '🔬 ' + Math.floor(col.research.points);
    if (!$('research').classList.contains('show')) { renderResearch.key = null; return; }
    const key = Math.floor(col.research.points) + '|' + col.research.done.join();
    if (renderResearch.key === key) return;
    renderResearch.key = key;
    const box = $('techs'); box.innerHTML = '';
    $('rPoints').textContent = Math.floor(col.research.points);
    for (const id in C.TECH) {
      const t = C.TECH[id], done = col.has(id), locked = t.req && !col.has(t.req);
      const d = document.createElement('div'); d.className = 'tech' + (done ? ' done' : locked ? ' locked' : '');
      d.innerHTML = '<b>' + t.name + '</b><span>' + t.text + '</span><small>' + (done ? '✓ erforscht' : locked ? '🔒 zuerst: ' + C.TECH[t.req].name : t.cost + ' Punkte') + '</small>';
      if (!done && !locked) { const b = document.createElement('button'); b.className = 'btn ' + (col.research.points >= t.cost ? 'primary' : 'ghost'); b.textContent = 'Erforschen'; b.onclick = () => { const r = col.buyTech(id); if (r) toast(r); renderResearch(); updateBuildBar(); }; d.appendChild(b); }
      box.appendChild(d);
    }
  }

  /* ---------- Krise, Zurückspulen, Verlust ---------- */
  function crisis(ev) {
    if (col.diffKey === 'hardcore' && !ev.death) { toast('⚠ ' + ev.reason); return; }
    if (!col.crew.length && !col.diff.rewind) return lost();
    setSpeed(0);
    $('crisisTitle').textContent = 'KRISE';
    $('btnCrisisOk').textContent = 'Weiterspielen';
    $('btnCrisisOk').onclick = () => { $('crisis').classList.remove('show'); setSpeed(1); };
    const box = $('crisisText'); box.textContent = ev.reason;
    const tips = { o2: 'Elektrolyse spaltet Wasser in Sauerstoff.', wasser: 'Eis in der Raffinerie zu Wasser verarbeiten und zur Basis bringen.', nahrung: 'Das Gewächshaus braucht Wasser und Licht.' };
    $('crisisTip').textContent = (col.crewLack || []).map(r => '💡 ' + tips[r]).join(' ') || '💡 Prüfe Heizung, Strom und die Programme der Versorgung.';
    const rw = $('btnRewind');
    const snap = snapshots.length ? snapshots[0] : null;
    rw.style.display = col.diff.rewind && snap ? '' : 'none';
    if (snap) { const s0 = JSON.parse(snap); rw.textContent = '⏪ Zurück zu Sol ' + (Math.floor(s0.tick / C.SOL) + 1); rw.onclick = () => { storeWsSoft(); loadGame(s0); snapshots = []; $('crisis').classList.remove('show'); setSpeed(1); toast('⏪ Zurückgespult'); }; }
    $('crisis').classList.add('show');
  }
  function lost() {
    setSpeed(0);
    $('crisisTitle').textContent = 'Kolonie verloren';
    $('crisisText').textContent = 'Die Kolonie hat ' + col.sol + ' Sol durchgehalten. ' + col.stats.died + ' Kolonisten sind gestorben.';
    $('crisisTip').textContent = 'Im Hardcore-Modus gibt es kein Zurück. Starte eine neue Kolonie – vielleicht mit besseren Programmen für die Lebenserhaltung.';
    $('btnRewind').style.display = 'none';
    $('btnCrisisOk').textContent = 'Neue Kolonie';
    $('btnCrisisOk').onclick = () => { $('crisis').classList.remove('show'); openMenu(); };
    localStorage.removeItem(SAVE_KEY('auto'));
    $('crisis').classList.add('show');
  }

  /* ---------- Spielschleife ---------- */
  let uiT = 0;
  function frame(t) {
    requestAnimationFrame(frame);
    try {
      const dt = Math.min(0.1, (t - (lastT || t)) / 1000); lastT = t;
      acc += dt * TPS * speed;
      let n = 0, goalHit = false;
      while (acc >= 1 && n < 40) {
        col.step(); acc -= 1; n++;
        for (const ev of col.events) {
          if (ev.type === 'goal') { goalHit = true; const d = C.GOALS.find(g => g.id === ev.id); toast('🏅 Ziel erreicht: ' + d.title); }
          if (ev.type === 'stormWarn') toast('⚠ Sturmwarnung!');
          if (ev.type === 'stormStart') toast('🌪 Staubsturm!');
          if (ev.type === 'fault' && ev.id !== selected) toast('❌ ' + col.get(ev.id).label + ': Fehler im Programm');
          if (ev.type === 'warn') toast({ meteor: '☄ Meteoritenwarnung!', cold: '🥶 Kältewelle im Anmarsch', flare: '🌞 Sonneneruption droht!' }[ev.kind]);
          if (ev.type === 'event') toast({ meteor: '☄ Meteoritenschauer!', cold: '🥶 Kältewelle!', flare: '🌞 Sonneneruption!', defect: '⚙ Defekt in der Kolonie!' }[ev.kind]);
          if (ev.type === 'impact') view.impact(ev.x, ev.y);
          if (ev.type === 'campaignDone') { try { localStorage.setItem('systemwerk-europa', '1'); } catch (e) { /* */ } toast('🪐 Neue Welt freigeschaltet: Europa! Im Menü unter „Neue Kolonie“ wählbar.'); }
          if (ev.type === 'artifact') toast('🌍 Das Artefakt fliegt zur Erde!');
          if (ev.type === 'found' && ev.res === 'artefakt') toast('🛸 Artefakt gefunden!');
          else if (ev.type === 'found') toast('🧪 Neues ' + C.RES[ev.res].name + '-Vorkommen entdeckt!');
          if (ev.type === 'rocket' && ev.phase === 'wait') toast('📡 Rakete im Anflug – die Kommunikationszentrale muss die Landeanfrage entschlüsseln!');
          if (ev.type === 'supply') { view.supply(ev.x, ev.y); toast('🚀 Nachschub gelandet' + (ev.crew ? ' – ' + ev.crew + ' neue Kolonisten!' : '')); }
          if (ev.type === 'lost' && !col.diff.rewind) { lost(); break; }
          if (ev.type === 'crisis') { crisis(ev); break; }
          if (ev.type === 'chapter') { renderGoals(); updateBuildBar(); showChapter(); }
          if (ev.type === 'tech') { renderResearch(); if (selected != null) { const e = col.get(selected); if (e && C.KINDS[e.kind].programmable) ws.updateToolbox(C.toolboxFor(e.kind, col)); keepOpen(); } }
        }
      }
      if (acc > 40) acc = 0;
      if (goalHit) renderGoals();
      if (col.sol !== lastSolSaved) { lastSolSaved = col.sol; storeWsSoft(); save('auto'); snapshots.push(JSON.stringify(col.serialize())); if (snapshots.length > 3) snapshots.shift(); }
      view.render(dt, selected);
      uiT += dt;
      if (uiT > 0.2) { uiT = 0; renderHud(); renderResearch(); if (selected != null) { renderPanel(); if (renderTools.state !== stateKey()) { renderTools.state = stateKey(); renderTools(); } } }
      renderMarkers();
    } catch (err) { console.error(err); }
  }
  function stateKey() { const e = col.get(selected); return e ? [e.running, e.dirty, e.crashed, e.hp < 100, !!e.error].join() : ''; }
  function storeWsSoft() { if (wsFor != null) { const e = col.get(wsFor); if (e && e.dirty) e.draft = B.serialization.workspaces.save(ws); } }

  global.__colony = { col: () => col, view: () => view, ws: () => ws, select, setSpeed };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})(window);
