/* Systemwerk – Oberfläche, Spielablauf, Speicherstand */
(function () {
  'use strict';
  const SW = window.SW;
  const $ = id => document.getElementById(id);

  /* ---------- Speicherstand (nur dieses Gerät) ---------- */
  const STORE_KEY = 'systemwerk.v1';
  let save = { stars: {}, programs: {}, builds: {}, unlockAll: false, sound: true };
  try { Object.assign(save, JSON.parse(localStorage.getItem(STORE_KEY) || '{}')); } catch (e) { /* ohne Speicher weiter */ }
  function persist() { try { localStorage.setItem(STORE_KEY, JSON.stringify(save)); } catch (e) { /* ignorieren */ } }
  // Lehrkraft-Modus nur mit geprüftem lehrkram-Konto (siehe lehrkraftPruefen)
  let lehrkraft = false;

  /* ---------- Ton (kurze Synth-Signale, kein Download nötig) ---------- */
  let actx = null;
  function beep(freq, dur, type, vol, slide) {
    if (!save.sound) return;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      const o = actx.createOscillator(), g = actx.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(freq, actx.currentTime);
      if (slide) o.frequency.exponentialRampToValueAtTime(slide, actx.currentTime + dur);
      g.gain.setValueAtTime(vol || 0.06, actx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + dur);
      o.connect(g); g.connect(actx.destination);
      o.start(); o.stop(actx.currentTime + dur);
    } catch (e) { /* ohne Ton weiter */ }
  }
  const sfx = {
    deliver: () => { beep(660, 0.12, 'triangle', 0.07); setTimeout(() => beep(990, 0.16, 'triangle', 0.07), 90); },
    processed: () => beep(420, 0.08, 'square', 0.03),
    fail: () => beep(220, 0.35, 'sawtooth', 0.05, 90),
    won: () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => beep(f, 0.18, 'triangle', 0.07), i * 110))
  };

  /* ---------- Startseite ---------- */
  function levelsOf(worldId) { return SW.LEVELS.filter(l => l.world === worldId); }
  function isUnlocked(level) {
    if (save.unlockAll && lehrkraft) return true;
    const list = levelsOf(level.world);
    const i = list.indexOf(level);
    return i === 0 || (save.stars[list[i - 1].id] || 0) > 0;
  }

  function renderHome() {
    const box = $('worlds');
    box.innerHTML = '';
    SW.WORLDS.forEach((w, wi) => {
      const el = document.createElement('div');
      const lv = levelsOf(w.id);
      el.className = 'world ' + (lv.length ? 'open' : 'locked');
      el.style.setProperty('--wc', w.color);
      el.innerHTML =
        '<div class="nr">WELT ' + (wi + 1) + '</div>' +
        '<h2></h2><p class="sub"></p>' +
        '<span class="badge">' + (w.core ? 'Kern' : 'Erweiterung') + (w.planned ? ' · in Planung' : '') + '</span>' +
        '<div class="levels"></div>';
      el.querySelector('h2').textContent = w.title;
      el.querySelector('.sub').textContent = w.subtitle;
      const lvBox = el.querySelector('.levels');
      lv.forEach(l => {
        const b = document.createElement('button');
        const st = save.stars[l.id] || 0;
        b.className = 'lv' + (st ? ' done' : '') + (l.extension ? ' ext' : '');
        b.disabled = !isUnlocked(l);
        b.title = l.title + (l.extension ? ' (Erweiterung)' : '');
        b.innerHTML = l.nr + '<span class="s">' + (st ? '★'.repeat(st) : '') + '</span>';
        b.onclick = () => openLevel(l.id);
        lvBox.appendChild(b);
      });
      box.appendChild(el);
    });
    $('unlockAll').checked = !!save.unlockAll;
    renderLogin();
  }

  /* ---------- Anmeldung mit Code (Fortschritt für die Lehrkraft) ---------- */
  const Cloud = SW.Cloud;
  function renderLogin() {
    const box = $('loginBox'); if (!box || !Cloud) return;
    const st = Cloud.sitzung(), on = Cloud.angemeldet();
    $('unlockAll').parentNode.style.display = lehrkraft ? '' : 'none';
    kolonieLink();
    $('resetProgress').style.display = on ? 'none' : '';
    if (on) {
      box.innerHTML = '<span class="who">👤 <b></b><small></small></span><button class="btn ghost" id="btnLogout">Abmelden</button>';
      box.querySelector('b').textContent = st.code;
      box.querySelector('small').textContent = st.klasse ? ' · Klasse ' + st.klasse : '';
      $('btnLogout').onclick = () => {
        if (!confirm('Abmelden? Dein Fortschritt ist gespeichert und beim nächsten Anmelden wieder da.')) return;
        Cloud.abmelden(); save.stars = {}; save.programs = {}; save.builds = {}; save.owner = null; persist(); renderHome();
      };
    } else {
      box.innerHTML = '<input id="codeIn" placeholder="Zugangscode" autocomplete="off" autocapitalize="characters" maxlength="12"><button class="btn primary" id="btnLogin">Anmelden</button><span class="msg" id="loginMsg">Ohne Code wird nur auf diesem Gerät gespeichert.</span>';
      $('btnLogin').onclick = () => login($('codeIn').value);
      $('codeIn').onkeydown = e => { if (e.key === 'Enter') login($('codeIn').value); };
    }
  }
  async function login(code) {
    const msg = $('loginMsg');
    try {
      if (msg) { msg.textContent = 'Anmelden …'; msg.classList.remove('err'); }
      const st = await Cloud.mitCode(code);
      await syncFromCloud(st);
      renderHome();
    } catch (e) { if (msg) { msg.textContent = '⚠ ' + e.message; msg.classList.add('err'); } }
  }
  // Stand aus der Datenbank übernehmen (anderes Gerät, oder Gerät wird geteilt)
  async function syncFromCloud(st) {
    if (save.owner !== st.code) { save.stars = {}; save.programs = {}; save.builds = {}; save.owner = st.code; save.unlockAll = false; }
    try {
      const rows = await Cloud.meineLoesungen();
      for (const r of rows || []) {
        if ((r.sterne || 0) > (save.stars[r.level] || 0)) save.stars[r.level] = r.sterne;
        if (r.programm && !save.programs[r.level]) save.programs[r.level] = r.programm;
        if (r.bau && !save.builds[r.level]) save.builds[r.level] = r.bau;
      }
    } catch (e) { /* offline: lokaler Stand */ }
    persist();
  }
  $('unlockAll').onchange = e => { if (!lehrkraft) return; save.unlockAll = e.target.checked; persist(); renderHome(); };

  /* ---------- Lehrkraft-Modus und Mars-Freigabe ---------- */
  // Lehrkraft-Modus: nur, wenn im Browser eine freigeschaltete Lehrkraft (lehrkram-Konto) angemeldet ist
  function lehrkraftPruefen() {
    if (!Cloud) return;
    Cloud.istLehrkraft().then(ok => {
      lehrkraft = ok;
      if (ok && /[?&]lehrer/.test(location.search)) { save.unlockAll = true; persist(); }
      renderHome();
    });
  }
  // Mars-Kolonie: mit Code nur, wenn die Lehrkraft sie für die Lerngruppe freigegeben hat
  let kolonieStand = null;
  function kolonieLink() {
    const a = document.querySelector('.colony-link'); if (!a || !Cloud) return;
    const st = Cloud.sitzung(), key = st ? st.id : '';
    const setze = frei => {
      a.classList.toggle('gesperrt', !frei);
      a.setAttribute('href', frei ? 'colony.html' : '#');
      a.querySelector('small').textContent = frei ? 'Freies Spiel: Baue und programmiere eine ganze Kolonie' : '🔒 Noch nicht freigegeben – deine Lehrkraft schaltet die Mission frei.';
    };
    if (kolonieStand && kolonieStand.key === key) { setze(kolonieStand.frei); return; }
    setze(!st);
    Cloud.kolonieFrei().then(frei => { kolonieStand = { key, frei }; setze(frei); });
  }
  document.querySelector('.colony-link') && document.querySelector('.colony-link').addEventListener('click', e => {
    if (e.currentTarget.classList.contains('gesperrt')) e.preventDefault();
  });
  $('resetProgress').onclick = () => {
    if (!confirm('Gesamten Fortschritt und alle Programme auf diesem Gerät löschen?')) return;
    save.stars = {}; save.programs = {}; persist(); renderHome();
  };

  function show(screen) {
    document.querySelectorAll('.screen').forEach(s => s.classList.toggle('active', s.id === screen));
  }

  /* ---------- Spielzustand ---------- */
  let level = null, baseLevel = null, world = null, stage = null, ws = null;
  const tool = { kind: 'belt', dir: 1 };
  let currentAgent = null;
  let running = false, acc = 0, lastT = 0, stepTarget = null;
  let hintsShown = 0;
  let lastHighlight = null;
  const SPEEDS = [0.25, 0.5, 1, 2, 4, 8];
  const BASE_TPS = 10; // Takte pro Sekunde bei 1×
  let speed = 1;

  SW.initBlocks();

  function programmable(lv) {
    // Schwarm: ein gemeinsames Programm für alle Drohnen
    if (lv.swarm) {
      const n = lv.agents.filter(a => a.kind === 'drone').length;
      return [{ id: 'SWARM', kind: 'drone', label: 'Schwarm · ' + n + ' Drohnen', swarm: true }];
    }
    return lv.agents.filter(a => ['drone', 'arm', 'machine', 'rover', 'station', 'car', 'cipher', 'robot', 'rocket', 'router', 'ledger'].includes(a.kind));
  }
  const deviceDef = id => programmable(level).find(a => a.id === id);

  function stateFor(agentDef) {
    const p = save.programs[level.id] || {};
    if (p[agentDef.id]) return p[agentDef.id];
    if (level.starter && level.starter[agentDef.id]) return specToState(level.starter[agentDef.id], agentDef.label || agentDef.id);
    return SW.emptyState(agentDef.label || agentDef.id);
  }
  // vorgegebenes Startprogramm (Kurzform {t, f, s}) → Blockly-Zustand
  function specToState(list, label) {
    const chain = arr => {
      let first = null, prev = null;
      for (const d of arr) {
        const b = { type: d.t };
        if (d.f) b.fields = Object.assign({}, d.f);
        if (d.s) { b.inputs = {}; for (const k in d.s) { const sub = chain(d.s[k]); if (sub) b.inputs[k] = { block: sub }; } }
        if (!first) first = b; else prev.next = { block: b };
        prev = b;
      }
      return first;
    };
    const start = { type: 'sw_start', x: 30, y: 30, fields: { LABEL: label } };
    const body = chain(list);
    if (body) start.next = { block: body };
    return { blocks: { languageVersion: 0, blocks: [start] } };
  }

  function storeCurrent() {
    if (!ws || !currentAgent) return;
    save.programs[level.id] = save.programs[level.id] || {};
    save.programs[level.id][currentAgent] = Blockly.serialization.workspaces.save(ws);
    persist();
  }

  function allPrograms() {
    storeCurrent();
    const out = {};
    for (const a of programmable(level)) out[a.id] = SW.programFromState(stateFor(a));
    return out;
  }

  function openLevel(id) {
    baseLevel = SW.LEVELS.find(l => l.id === id);
    if (!baseLevel) return;
    level = baseLevel.build ? SW.buildLevel(baseLevel, save.builds[id] || []) : baseLevel;
    tool.kind = 'belt'; tool.dir = 1;
    renderBuildbar();
    show('game');
    const wIdx = SW.WORLDS.findIndex(w => w.id === level.world);
    $('lvWorld').textContent = 'WELT ' + (wIdx + 1) + ' · LEVEL ' + level.nr;
    $('lvTitle').textContent = level.title;
    $('lvConcept').textContent = level.concept + (level.extension ? ' · ⊕ Erweiterung' : '');
    $('lvGoal').textContent = level.goal;
    $('lvStory').textContent = level.story;
    const devs = programmable(level);
    const multiHint = level.swarm
      ? ['<p class="multi-hint">🛸 <b>Ein Programm für alle:</b> Dein Programm läuft gleichzeitig auf allen ' + level.agents.filter(a => a.kind === 'drone').length + ' Drohnen. Jede hat ihr eigenes Gedächtnis.</p>']
      : devs.length > 1
      ? ['<p class="multi-hint">🔀 Dieses Level hat <b>' + devs.length + ' Programme</b>: ' + devs.map(a => a.label || a.id).join(' und ') + '. Wechsle oben über die Tabs zwischen den Geräten – jedes hat eigene Blöcke.</p>']
      : [];
    $('lvInfo').innerHTML = multiHint.concat((level.info || []).map(t => '<p>' + t + '</p>')).join('');
    hintsShown = 0;
    $('hintList').innerHTML = '';
    $('btnHint').disabled = !(level.hints && level.hints.length);
    drawGoalItem();
    renderStars($('lvStars'), save.stars[level.id] || 0);
    buildTabs();
    if (!ws) createWorkspace();
    // Erst nach dem Layout laden: Blockly braucht die echte Größe des sichtbaren Editors
    Blockly.svgResize(ws);
    const first = programmable(level)[0];
    if (first) selectAgent(first.id, true); else clearEditor();
    const list = levelsOf(level.world), i = list.findIndex(l => l.id === level.id);
    $('btnPrev').disabled = i <= 0;
    $('btnNext').disabled = i >= list.length - 1 || !isUnlocked(list[i + 1]);
    resetWorld();
    afterLayout(() => { refreshEditor(); stage.resize(); });
  }

  function drawGoalItem() {
    const sinkDef = Object.values(level.legend || {}).find(d => d.type === 'sink');
    const cv = $('goalItem');
    cv.style.display = sinkDef ? '' : 'none';
    if (sinkDef) SW.drawItemPreview(cv, sinkDef.accepts || []);
    cv.title = 'Gewünschtes Teil: ' + SW.describeSteps(sinkDef && sinkDef.accepts || []);
  }

  function renderStars(el, n) {
    el.innerHTML = [0, 1, 2].map(i => '<span class="' + (i < n ? 'on' : '') + '">★</span>').join('');
  }

  const KIND_ICON = { drone: { c: '#22d3ee', t: 'Drohne' }, arm: { c: '#fbbf24', t: 'Greifarm' }, machine: { c: '#f472b6', t: 'Maschine' }, rover: { c: '#fb923c', t: 'Rover' }, station: { c: '#38bdf8', t: 'Station' }, car: { c: '#34d399', t: 'Auto' }, cipher: { c: '#c084fc', t: 'Chiffriermaschine' }, robot: { c: '#fbbf24', t: 'Roboter' }, rocket: { c: '#ef4444', t: 'Rakete' }, router: { c: '#2dd4bf', t: 'Router' }, ledger: { c: '#e879f9', t: 'Knoten' } };
  const KIND_SYMBOL = { swarm: '🛸', drone: '🚁', arm: '🦾', machine: '⚙️', rover: '🚙', station: '🛰️', car: '🚗', cipher: '🔐', robot: '🤖', rocket: '🚀', router: '📡', ledger: '⛓️' };
  function buildTabs() {
    const box = $('deviceTabs');
    box.innerHTML = '';
    const n = programmable(level).length;
    box.classList.toggle('multi', n > 1);
    if (n === 0) {
      const hint = document.createElement('span');
      hint.className = 'tabs-hint';
      hint.textContent = 'Noch kein programmierbares Gerät – baue zuerst deine Anlage.';
      box.appendChild(hint);
    }
    if (n > 1) {
      const hint = document.createElement('span');
      hint.className = 'tabs-hint';
      hint.textContent = n + ' Geräte · ' + n + ' Programme';
      box.appendChild(hint);
    }
    for (const a of programmable(level)) {
      const b = document.createElement('button');
      b.className = 'tab';
      b.dataset.agent = a.id;
      b.style.setProperty('--kc', KIND_ICON[a.kind].c);
      b.innerHTML = '<span class="ico"></span><span class="name"></span><span class="empty">leer</span>';
      b.querySelector('.ico').textContent = (a.swarm ? KIND_SYMBOL.swarm : KIND_SYMBOL[a.kind]) || '●';
      b.querySelector('.name').textContent = a.label || (KIND_ICON[a.kind].t + ' ' + a.id);
      b.title = 'Programm für ' + (a.label || a.id);
      b.onclick = () => selectAgent(a.id);
      box.insertBefore(b, box.querySelector('.tabs-hint'));
    }
  }
  // Tabs markieren, deren Programm noch leer ist
  function updateTabMarks() {
    document.querySelectorAll('#deviceTabs .tab').forEach(t => {
      const def = deviceDef(t.dataset.agent);
      const prog = def.id === currentAgent && ws ? SW.programFromWorkspace(ws) : SW.programFromState(stateFor(def));
      t.classList.toggle('is-empty', prog.length === 0);
    });
  }

  /* ---------- Bau-Modus (Fabrikplaner) ---------- */
  const TOOLS = [
    { kind: 'belt', label: 'Band', icon: '➜' },
    { kind: 'machine', label: 'Universalmaschine', icon: '⚙️' },
    { kind: 'arm', label: 'Greifarm', icon: '🦾' },
    { kind: 'erase', label: 'Entfernen', icon: '✖' }
  ];
  const DIR_ARROW = ['↑', '→', '↓', '←'];
  function buildItems() { return save.builds[baseLevel.id] || (save.builds[baseLevel.id] = []); }
  function renderBuildbar() {
    const bar = $('buildbar');
    if (!baseLevel || !baseLevel.build) { bar.style.display = 'none'; return; }
    bar.style.display = '';
    const used = SW.buildCount(buildItems()), budget = baseLevel.build.budget;
    bar.innerHTML = '<span class="bb-title">BAU-MODUS</span>';
    for (const t of TOOLS) {
      const b = document.createElement('button');
      b.className = 'btn small' + (tool.kind === t.kind ? ' active' : '');
      const left = budget[t.kind] != null ? ' ' + (budget[t.kind] - used[t.kind]) : '';
      b.textContent = t.icon + ' ' + t.label + left;
      b.title = budget[t.kind] != null ? 'noch ' + (budget[t.kind] - used[t.kind]) + ' von ' + budget[t.kind] : t.label;
      b.onclick = () => { tool.kind = t.kind; renderBuildbar(); };
      bar.appendChild(b);
    }
    const rot = document.createElement('button');
    rot.className = 'btn small';
    rot.textContent = '⟳ Richtung ' + DIR_ARROW[tool.dir];
    rot.onclick = () => { tool.dir = (tool.dir + 1) % 4; renderBuildbar(); };
    bar.appendChild(rot);
    const clr = document.createElement('button');
    clr.className = 'btn small ghost';
    clr.textContent = 'Halle leeren';
    clr.onclick = () => { if (confirm('Alle Bauteile entfernen?')) { save.builds[baseLevel.id] = []; afterBuildChange(); } };
    bar.appendChild(clr);
  }
  function nextId(prefix, items) { let i = 1; while (items.some(it => it.id === prefix + i)) i++; return prefix + i; }
  function applyTool(x, y) {
    const area = baseLevel.build.area;
    if (x < area[0] || x > area[2] || y < area[1] || y > area[3]) return;
    const items = buildItems();
    const at = items.findIndex(it => it.x === x && it.y === y);
    if (tool.kind === 'erase') { if (at >= 0) items.splice(at, 1); return afterBuildChange(); }
    if (at >= 0 && items[at].kind === tool.kind) { items[at].dir = (items[at].dir + 1) % 4; return afterBuildChange(); }  // erneut klicken = drehen
    const budget = baseLevel.build.budget, used = SW.buildCount(items.filter((_, i) => i !== at));
    if (used[tool.kind] >= budget[tool.kind]) { setStatus('info', 'Budget aufgebraucht: keine weiteren Bauteile dieser Art.'); return; }
    const it = { kind: tool.kind, x, y, dir: tool.dir };
    if (tool.kind === 'arm') it.id = nextId('A', items);
    if (tool.kind === 'machine') it.id = nextId('M', items);
    if (at >= 0) items.splice(at, 1, it); else items.push(it);
    afterBuildChange();
  }
  function afterBuildChange() {
    persist();
    storeCurrent();
    level = SW.buildLevel(baseLevel, buildItems());
    buildTabs();
    const devs = programmable(level);
    if (devs.some(d => d.id === currentAgent)) selectAgent(currentAgent, true);
    else if (devs[0]) selectAgent(devs[0].id, true);
    else clearEditor();
    resetWorld();
    renderBuildbar();
  }
  $('stage').addEventListener('click', e => {
    if (!baseLevel || !baseLevel.build || !stage) return;
    if (world.status !== 'ready') resetWorld();
    const c = stage.cellAt(e.clientX, e.clientY);
    if (c) applyTool(c.x, c.y);
  });
  $('stage').addEventListener('mousemove', e => {
    if (!baseLevel || !baseLevel.build || !stage) return;
    stage.hover = stage.cellAt(e.clientX, e.clientY);
  });
  $('stage').addEventListener('mouseleave', () => { if (stage) stage.hover = null; });

  // zwei Frames warten, bis der Browser das Layout wirklich berechnet hat (wichtig für Safari/iPad)
  function afterLayout(fn) { requestAnimationFrame(() => requestAnimationFrame(fn)); }

  // Editor neu vermessen; ist er beim ersten Laden ohne Größe gewesen, Inhalt neu aufbauen
  function refreshEditor() {
    if (!ws || !currentAgent) return;
    const box = $('blockly').getBoundingClientRect();
    if (box.width < 50 || box.height < 50) { afterLayout(refreshEditor); return; }
    Blockly.svgResize(ws);
    const metrics = ws.getMetrics && ws.getMetrics();
    const flyout = ws.getFlyout && ws.getFlyout();
    const flyoutEmpty = flyout && flyout.getWorkspace().getTopBlocks(false).length === 0;
    if (flyoutEmpty || (metrics && metrics.viewWidth < 50)) selectAgent(currentAgent, true);
    else if (flyout && flyout.reflow) flyout.reflow();
    const start = ws.getTopBlocks(false).find(b => b.type === 'sw_start');
    if (start) {
      // Startblock sichtbar halten
      const xy = start.getRelativeToSurfaceXY(), m = ws.getMetrics();
      const sx = xy.x * ws.scale, sy = xy.y * ws.scale;
      if (sx < m.viewLeft || sy < m.viewTop || sx > m.viewLeft + m.viewWidth - 40 || sy > m.viewTop + m.viewHeight - 40) ws.scroll(-xy.x * ws.scale + 40, -xy.y * ws.scale + 40);
    }
  }

  function createWorkspace() {
    ws = Blockly.inject('blockly', {
      toolbox: { kind: 'flyoutToolbox', contents: [] },
      theme: SW.theme,
      renderer: 'zelos',
      grid: { spacing: 28, length: 2, colour: '#1b2944', snap: true },
      zoom: { controls: true, wheel: true, startScale: 0.85, maxScale: 1.6, minScale: 0.4, scaleSpeed: 1.15 },
      trashcan: true,
      move: { scrollbars: true, drag: true, wheel: false },
      sounds: false,
      media: 'vendor/media/'
    });
    ws.addChangeListener(onWorkspaceChange);
    SW.registerWorkspaceButtons(ws);
    window.addEventListener('resize', () => { Blockly.svgResize(ws); stage && stage.resize(); });
    // Größenänderungen des Editors/der Bühne (Drehen des iPads, Fenster, Layout-Wechsel) sofort übernehmen
    if (window.ResizeObserver) {
      new ResizeObserver(() => { if (ws) Blockly.svgResize(ws); }).observe($('blockly'));
      new ResizeObserver(() => { if (stage) stage.resize(); }).observe($('stage'));
    }
  }

  let loading = false;
  // Kein programmierbares Gerät (z. B. leere Fabrikhalle): Editor leeren
  function clearEditor() {
    currentAgent = null;
    loading = true;
    ws.updateToolbox({ kind: 'flyoutToolbox', contents: [{ kind: 'label', text: 'Platziere zuerst eine Maschine oder einen Greifarm.' }] });
    ws.clear();
    loading = false;
    updateBlockCount();
  }

  function selectAgent(id, force) {
    if (!force && id === currentAgent) return;
    if (!deviceDef(id)) return;
    if (!force) storeCurrent();
    currentAgent = id;
    const def = deviceDef(id);
    document.querySelectorAll('#deviceTabs .tab').forEach(t => t.classList.toggle('active', t.dataset.agent === id));
    loading = true;
    ws.updateToolbox(SW.toolboxFor(def.kind, level));
    ws.clear();
    Blockly.serialization.workspaces.load(stateFor(def), ws);
    for (const v of level.vars || []) {
      try { if (!ws.getVariableMap().getVariable(v)) ws.getVariableMap().createVariable(v); } catch (e) { /* ältere API */ }
    }
    // Startblock sicherstellen
    if (!ws.getTopBlocks(false).some(b => b.type === 'sw_start')) {
      Blockly.serialization.blocks.append({ type: 'sw_start', x: 30, y: 30, fields: { LABEL: def.label || def.id } }, ws);
    }
    loading = false;
    lastHighlight = null;
    updateBlockCount();
  }

  function onWorkspaceChange(e) {
    if (loading || e.isUiEvent) return;
    storeCurrent();
    updateBlockCount();
    if (world && world.status !== 'ready') {
      resetWorld();
      setStatus('info', 'Programm geändert – die Simulation wurde zurückgesetzt.');
    }
  }

  function updateBlockCount() {
    if (!level) return;
    let n = 0;
    for (const a of programmable(level)) n += SW.countBlocks(a.id === currentAgent && ws ? SW.programFromWorkspace(ws) : SW.programFromState(stateFor(a)));
    $('hudBlocks').textContent = n + (level.par && level.par.blocks ? ' / ' + level.par.blocks : '');
    updateTabMarks();
  }

  /* ---------- Simulation ---------- */
  let variant = 0, variantTicks = 0, variantTimer = null;
  function worldTheme() { const w = SW.WORLDS.find(x => x.id === level.world); return (w && w.theme) || 'factory'; }
  function resetWorld() {
    running = false; stepTarget = null; acc = 0;
    variant = 0; variantTicks = 0;
    clearTimeout(variantTimer);
    loadVariant();
  }
  function loadVariant() {
    world = new SW.World(level, variant);
    if (!stage) stage = new SW.Stage($('stage'));
    stage.setWorld(world, worldTheme());
    setRunButton();
    setStatus(null);
    highlight(null);
    updateHud();
  }

  function prepareRun() {
    if (world.status === 'ready') {
      const progs = allPrograms();
      for (const id in progs) world.setProgram(id, progs[id]);
      world.start();
      lastRunPrograms = progs;
    }
  }
  let lastRunPrograms = null;

  function run() {
    if (running) { running = false; setRunButton(); return; }
    if (world.status === 'won' || world.status === 'failed') resetWorld();
    prepareRun();
    running = true; stepTarget = null;
    setStatus(null);
    setRunButton();
  }

  function stepOnce() {
    if (world.status === 'won' || world.status === 'failed') resetWorld();
    prepareRun();
    running = true;
    const sig = world.agents.map(a => a.blockId + ':' + a.busy + ':' + a.waiting).join('|');
    stepTarget = { sig, ticks: 0 };
    setRunButton();
  }

  function setRunButton() {
    const b = $('btnRun');
    if (running && !stepTarget) { b.textContent = '⏸ Pause'; b.classList.add('stop'); }
    else { b.textContent = world && world.status === 'running' ? '▶ Weiter' : '▶ Start'; b.classList.remove('stop'); }
  }

  function tickWorld() {
    world.step();
    stage.handleEvents(world.events);
    for (const e of world.events) {
      if (e.type === 'deliver') sfx.deliver();
      else if (e.type === 'processed' || e.type === 'mine') sfx.processed();
      else if (e.type === 'stormStart') beep(140, 0.6, 'sawtooth', 0.04, 70);
      else if (e.type === 'write') beep(880, 0.04, 'square', 0.02);
    }
    if (world.status === 'won' && variant < SW.variantCount(level) - 1) onVariantPassed();
    else if (world.status === 'won') onWon();
    else if (world.status === 'failed') onFailed();
  }

  function loop(t) {
    const dt = Math.min(0.1, (t - lastT) / 1000 || 0);
    lastT = t;
    if (running && world && world.status === 'running') {
      if (stepTarget) {
        // Einzelschritt: so lange rechnen, bis ein Gerät den nächsten Befehl beginnt
        acc += dt * BASE_TPS * Math.max(1, speed);
        while (acc >= 1 && running) {
          acc -= 1;
          tickWorld();
          stepTarget.ticks++;
          const busyFree = world.agents.every(a => a.done || a.busy === 0);
          const sig = world.agents.map(a => a.blockId + ':' + a.busy + ':' + a.waiting).join('|');
          if (world.status !== 'running' || (busyFree && sig !== stepTarget.sig) || stepTarget.ticks > 300) {
            running = false; stepTarget = null; acc = 0; setRunButton();
          }
        }
      } else {
        acc += dt * BASE_TPS * speed;
        let n = 0;
        while (acc >= 1 && running && n++ < 200) { acc -= 1; tickWorld(); }
      }
      updateHud();
    }
    if (stage && world) {
      const frac = running && world.status === 'running' ? Math.min(0.999, acc) : 0;
      // Ein Zeichenfehler darf die Bühne nie dauerhaft anhalten
      const build = baseLevel && baseLevel.build && world.status === 'ready' ? { area: baseLevel.build.area, tool } : null;
      try { stage.draw(world.tick + frac, dt, { labels: world.status !== 'ready', build }); }
      catch (e) { if (!loop.warned) { console.error('Zeichenfehler', e); loop.warned = true; } stage.resize(); }
      try { syncHighlight(); } catch (e) { /* Block evtl. gerade gelöscht */ }
    }
  }
  // Bildschleife: nächsten Frame immer zuerst anmelden, damit sie nach einem Fehler weiterläuft
  function frame(t) {
    requestAnimationFrame(frame);
    try { loop(t); } catch (e) { if (!frame.warned) { console.error(e); frame.warned = true; } }
  }

  function syncHighlight() {
    if (!ws || !world) return;
    const a = level.swarm ? world.agents.find(x => x.kind === 'drone' && !x.done) : world.agent(currentAgent);
    let id = null;
    const mine = world.error && (world.error.agentId === currentAgent || (level.swarm && world.error.agentId));
    if (world.status === 'failed' && mine) id = world.error.blockId;
    else if (a && !a.done && world.status === 'running') id = a.blockId;
    if (id !== lastHighlight) { highlight(id); }
  }
  function highlight(id) {
    lastHighlight = id;
    if (!ws) return;
    try { ws.highlightBlock(id || null); } catch (e) { /* Block evtl. gelöscht */ }
  }

  function updateHud() {
    if (!$('hudVariant') || !$('hudGoalLabel')) return; // alte, zwischengespeicherte Seite → nicht abstürzen
    const p = world.winProgress();
    $('hudGoalLabel').textContent = p.label;
    $('hudDelivered').textContent = p.text;
    $('hudTick').textContent = variantTicks + world.tick;
    const n = SW.variantCount(level);
    $('hudVariant').parentNode.style.display = n > 1 ? '' : 'none';
    $('hudVariant').textContent = (variant + 1) + ' / ' + n;
  }

  function setStatus(kind, msg) {
    const el = $('status');
    el.className = 'status' + (kind ? ' show ' + kind : '');
    el.textContent = msg || '';
  }

  function onFailed() {
    running = false; stepTarget = null; setRunButton();
    sfx.fail();
    const n = SW.variantCount(level);
    setStatus('err', '⚠ ' + (n > 1 ? 'Testkarte ' + (variant + 1) + ': ' : '') + world.message);
    if (Cloud && Cloud.angemeldet()) Cloud.versuch(level.id, false, world.message, { testkarte: variant, takte: world.tick });
    if (!level.swarm && world.error && world.error.agentId && world.error.agentId !== currentAgent && deviceDef(world.error.agentId)) {
      const errAgent = world.error.agentId;
      selectAgent(errAgent);
    }
  }

  // Testkarte bestanden → nächste Karte mit demselben Programm
  function onVariantPassed() {
    running = false; stepTarget = null; setRunButton();
    sfx.deliver();
    variantTicks += world.tick;
    const n = SW.variantCount(level);
    setStatus('ok', '✓ Testkarte ' + (variant + 1) + ' von ' + n + ' bestanden – weiter mit Karte ' + (variant + 2) + ' …');
    variantTimer = setTimeout(() => {
      variant++;
      const progs = lastRunPrograms || allPrograms();
      loadVariant();
      for (const id in progs) world.setProgram(id, progs[id]);
      world.start();
      running = true; setRunButton();
      setStatus('info', 'Testkarte ' + (variant + 1) + ' von ' + n);
    }, 1100);
  }

  function onWon() {
    running = false; stepTarget = null; setRunButton();
    sfx.won();
    const res = world.result();
    res.tick += variantTicks;
    const progs = lastRunPrograms || allPrograms();
    const st = SW.stars(level, res, progs);
    let blocks = 0; for (const id in progs) blocks += SW.countBlocks(progs[id]);
    const prev = save.stars[level.id] || 0;
    if (st > prev) { save.stars[level.id] = st; persist(); }
    if (Cloud && Cloud.angemeldet()) {
      Cloud.versuch(level.id, true, null, { takte: res.tick, bloecke: blocks, testkarte: variant });
      if (st >= prev) Cloud.loesung(level.id, st, res.tick, blocks, save.programs[level.id] || null, save.builds[level.id] || null);
    }
    renderStars($('lvStars'), save.stars[level.id] || 0);
    setStatus('ok', '✓ ' + world.message);
    const par = level.par || {};
    renderStars($('resStars'), st);
    $('resList').innerHTML = '';
    const rows = [
      [true, 'Auftrag erfüllt', res.delivered + ' / ' + res.target],
      [par.blocks == null || blocks <= par.blocks, 'Kurzes Programm', blocks + ' Blöcke' + (par.blocks ? ' (Ziel ≤ ' + par.blocks + ')' : '')],
      [par.ticks == null || res.tick <= par.ticks, 'Schnelles System', res.tick + ' Takte' + (par.ticks ? ' (Ziel ≤ ' + par.ticks + ')' : '')]
    ];
    for (const [ok, label, val] of rows) {
      const li = document.createElement('li');
      li.className = ok ? 'ok' : 'no';
      li.innerHTML = '<span></span><b></b>';
      li.firstChild.textContent = label; li.lastChild.textContent = val;
      $('resList').appendChild(li);
    }
    const list = levelsOf(level.world), i = list.findIndex(l => l.id === level.id);
    const next = list[i + 1];
    $('resNext').style.display = next ? '' : 'none';
    $('btnNext').disabled = !next;
    setTimeout(() => $('result').classList.add('show'), 700);
  }

  /* ---------- Bedienelemente ---------- */
  $('btnRun').onclick = run;
  $('btnStep').onclick = stepOnce;
  $('btnReset').onclick = resetWorld;
  $('btnHome').onclick = () => { storeCurrent(); running = false; renderHome(); show('home'); };
  $('btnHint').onclick = () => {
    if (!level.hints || hintsShown >= level.hints.length) return;
    const li = document.createElement('li');
    li.textContent = level.hints[hintsShown++];
    $('hintList').appendChild(li);
    if (hintsShown >= level.hints.length) $('btnHint').disabled = true;
  };
  const moveLevel = d => {
    const list = levelsOf(level.world), i = list.findIndex(l => l.id === level.id) + d;
    if (list[i] && isUnlocked(list[i])) { storeCurrent(); openLevel(list[i].id); }
  };
  $('btnPrev').onclick = () => moveLevel(-1);
  $('btnNext').onclick = () => moveLevel(1);
  $('resRetry').onclick = () => { $('result').classList.remove('show'); resetWorld(); };
  $('resNext').onclick = () => { $('result').classList.remove('show'); moveLevel(1); };
  $('speed').oninput = e => { speed = SPEEDS[+e.target.value]; $('speedLabel').textContent = speed + '×'; };
  const setSoundBtn = () => { $('btnSound').textContent = save.sound ? '🔊' : '🔇'; };
  $('btnSound').onclick = () => { save.sound = !save.sound; persist(); setSoundBtn(); };
  setSoundBtn();
  document.addEventListener('keydown', e => {
    if (!$('game').classList.contains('active')) return;
    if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
    if (e.key === 'F5' && !e.ctrlKey) { e.preventDefault(); run(); }
    if (e.key === 'Escape') $('result').classList.remove('show');
  });

  renderHome();
  lehrkraftPruefen();
  requestAnimationFrame(frame);
  // QR-Code mit ?code=… meldet direkt an
  (function () {
    const m = /[?&]code=([A-Za-z0-9]+)/.exec(location.search);
    if (m && Cloud) { history.replaceState(null, '', location.pathname); login(m[1]); }
    else if (Cloud && Cloud.angemeldet()) syncFromCloud(Cloud.sitzung()).then(renderHome);
  })();
  // Schriften nachladen → Bühne neu messen
  if (document.fonts) document.fonts.ready.then(() => {
    stage && stage.resize();
    if (ws && currentAgent && $('game').classList.contains('active')) selectAgent(currentAgent, true);
  });
})();
