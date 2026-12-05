/* Systemwerk – Lehrerbereich: Zugänge, Übersicht, Programme, Kolonie, Fehlerhäufigkeit */
(function () {
  'use strict';
  const SW = window.SW, Cloud = SW.Cloud, B = window.Blockly;
  const $ = id => document.getElementById(id);
  const esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const NKEY = 'systemwerk.namen';
  const namen = (() => { try { return JSON.parse(localStorage.getItem(NKEY) || '{}'); } catch (e) { return {}; } })();
  const namenSpeichern = () => { try { localStorage.setItem(NKEY, JSON.stringify(namen)); } catch (e) { /* */ } };
  const nameVon = p => namen[p.code] || p.code;
  const LEVELS = SW.LEVELS.slice().sort((a, b) => SW.WORLDS.findIndex(w => w.id === a.world) - SW.WORLDS.findIndex(w => w.id === b.world) || a.nr - b.nr);
  const levelById = id => LEVELS.find(l => l.id === id);
  const z = { profile: [], klasse: '', loesungen: [], versuche: [], kolonien: [], letzteCodes: [] };

  function status(t, err) { const s = $('status'); s.textContent = t || ''; s.className = 'l-status' + (err ? ' err' : ''); }
  const datum = d => d ? new Date(d).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' }) : '–';

  /* ---------- Anmeldung ---------- */
  async function anmelden() {
    $('anmFehler').hidden = true;
    try { await Cloud.alsLehrkraft($('inMail').value, $('inPw').value); start(); }
    catch (e) { $('anmFehler').textContent = e.message; $('anmFehler').hidden = false; }
  }
  $('btnAnmelden').onclick = anmelden;
  $('inPw').onkeydown = e => { if (e.key === 'Enter') anmelden(); };
  $('btnAbmelden').onclick = () => { Cloud.lehrerAbmelden(); location.reload(); };

  async function start() {
    $('anmeldung').hidden = true; $('haupt').hidden = false;
    await profileLaden();
  }

  /* ---------- Daten ---------- */
  async function profileLaden(klasseWunsch) {
    status('Lade …');
    try {
      z.profile = await Cloud.rest('profil?rolle=eq.schueler&select=id,code,klasse,aktiv,erstellt&order=code');
    } catch (e) {
      if (/^401/.test(e.message)) { Cloud.lehrerAbmelden(); $('haupt').hidden = true; $('anmeldung').hidden = false; return; }
      status('Fehler beim Laden: ' + e.message + ' – ist das Schema „systemwerk“ unter Exposed schemas eingetragen und das SQL ausgeführt?', true); return;
    }
    const klassen = [...new Set(z.profile.map(p => p.klasse))].sort((a, b) => a.localeCompare(b, 'de', { numeric: true }));
    z.klasse = klasseWunsch || z.klasse || klassen[0] || '';
    $('klasseWahl').innerHTML = klassen.length ? klassen.map(k => '<option' + (k === z.klasse ? ' selected' : '') + '>' + esc(k) + '</option>').join('') : '<option value="">– noch keine –</option>';
    await klasseLaden();
  }
  const klassenProfile = () => z.profile.filter(p => p.klasse === z.klasse);
  async function klasseLaden() {
    const ps = klassenProfile();
    if (!ps.length) { z.loesungen = []; z.versuche = []; z.kolonien = []; alleZeichnen(); status(z.profile.length ? '' : 'Noch keine Schülerzugänge – lege unter „Zugänge“ welche an.'); return; }
    const ids = 'in.(' + ps.map(p => p.id).join(',') + ')';
    try {
      [z.loesungen, z.versuche, z.kolonien] = await Promise.all([
        Cloud.rest('loesung?nutzer=' + ids + '&select=nutzer,level,sterne,takte,bloecke,geloest,aktualisiert'),
        Cloud.rest('versuch?nutzer=' + ids + '&select=nutzer,level,geschafft,meldung,erstellt&order=erstellt.desc&limit=20000'),
        Cloud.rest('kolonie?nutzer=' + ids + '&select=nutzer,modus,schwierigkeit,kapitel,sol,crew,ziele,ziele_gesamt,forschung,objekte,aktualisiert')
      ]);
      status('Klasse ' + z.klasse + ': ' + ps.length + ' Zugänge · Stand ' + new Date().toLocaleTimeString('de-DE'));
    } catch (e) { status('Fehler: ' + e.message, true); }
    alleZeichnen();
  }
  $('klasseWahl').onchange = e => { z.klasse = e.target.value; klasseLaden(); };
  $('btnNeuLaden').onclick = () => profileLaden(z.klasse);
  $('nurKern').onchange = () => matrixZeichnen();

  function alleZeichnen() { matrixZeichnen(); kolonieZeichnen(); fehlerZeichnen(); kontenZeichnen(); }

  /* ---------- Übersicht ---------- */
  function matrixZeichnen() {
    const ps = klassenProfile(), nurKern = $('nurKern').checked;
    const lv = LEVELS.filter(l => !nurKern || !l.extension);
    const welten = SW.WORLDS.filter(w => lv.some(l => l.world === w.id));
    const los = {}; for (const r of z.loesungen) los[r.nutzer + '|' + r.level] = r;
    const vs = {}, last = {};
    for (const v of z.versuche) { const k = v.nutzer + '|' + v.level; vs[k] = (vs[k] || 0) + 1; if (!last[v.nutzer] || v.erstellt > last[v.nutzer]) last[v.nutzer] = v.erstellt; }
    let h = '<thead><tr><th class="name">Schüler</th>';
    for (const w of welten) h += '<th colspan="' + lv.filter(l => l.world === w.id).length + '" class="welt" style="--wc:' + w.color + '">' + esc(w.title) + '</th>';
    h += '<th>★</th><th>zuletzt</th></tr><tr><th></th>';
    for (const l of lv) h += '<th class="lvnr' + (l.extension ? ' ext' : '') + '" title="' + esc(l.title) + '">' + l.nr + '</th>';
    h += '<th></th><th></th></tr></thead><tbody>';
    for (const p of ps) {
      let sum = 0;
      h += '<tr' + (p.aktiv ? '' : ' class="inaktiv"') + '><td class="name" title="' + esc(p.code) + '">' + esc(nameVon(p)) + '</td>';
      for (const l of lv) {
        const r = los[p.id + '|' + l.id], n = vs[p.id + '|' + l.id] || 0;
        if (r) { sum += r.sterne; h += '<td class="zelle s' + r.sterne + '" data-n="' + p.id + '" data-l="' + l.id + '" title="' + esc(l.title + ': ' + r.sterne + '★, ' + n + ' Versuche') + '">' + '★'.repeat(r.sterne) + '</td>'; }
        else if (n) h += '<td class="zelle versucht" data-n="' + p.id + '" data-l="' + l.id + '" title="' + esc(l.title + ': ' + n + ' Versuche, noch nicht gelöst') + '">' + n + '</td>';
        else h += '<td class="zelle"></td>';
      }
      h += '<td class="sum">' + sum + '</td><td class="klein">' + datum(last[p.id]) + '</td></tr>';
    }
    h += '</tbody>';
    $('matrix').innerHTML = ps.length ? h : '<tr><td class="muted">Keine Daten.</td></tr>';
    for (const td of $('matrix').querySelectorAll('td[data-n]')) td.onclick = () => detail(td.dataset.n, td.dataset.l);
  }

  /* ---------- Detail: Programm + Fehler ---------- */
  let dws = null;
  async function detail(nutzer, levelId) {
    const p = z.profile.find(x => x.id === nutzer), l = levelById(levelId);
    $('dTitel').textContent = nameVon(p) + ' – ' + (SW.WORLDS.find(w => w.id === l.world) || {}).title + ' · Level ' + l.nr + ': ' + l.title;
    $('dInfo').textContent = 'Lade …';
    $('dTabs').innerHTML = ''; $('dFehler').innerHTML = '';
    $('detail').classList.add('show');
    let row = null;
    try { row = (await Cloud.rest('loesung?nutzer=eq.' + nutzer + '&level=eq.' + levelId + '&select=sterne,takte,bloecke,programm,geloest,aktualisiert'))[0]; } catch (e) { /* */ }
    const vs = z.versuche.filter(v => v.nutzer === nutzer && v.level === levelId);
    const fails = vs.filter(v => !v.geschafft);
    $('dInfo').textContent = row ? (row.sterne + '★ · ' + row.takte + ' Takte · ' + row.bloecke + ' Blöcke · gelöst ' + datum(row.geloest) + ' · ' + vs.length + ' Versuche (' + fails.length + ' gescheitert)')
      : 'Noch nicht gelöst · ' + vs.length + ' Versuche' + (vs.length ? '. Das Programm wird erst beim Lösen gespeichert.' : '');
    // Fehlermeldungen
    if (fails.length) {
      const cnt = {}; for (const f of fails) cnt[f.meldung || '?'] = (cnt[f.meldung || '?'] || 0) + 1;
      $('dFehler').innerHTML = '<h3>Fehlermeldungen</h3><ul>' + Object.entries(cnt).sort((a, b) => b[1] - a[1]).map(([m, n]) => '<li><b>' + n + '×</b> ' + esc(m) + '</li>').join('') + '</ul>';
    }
    // Programme je Gerät
    const progs = row && row.programm ? row.programm : null;
    if (!dws) {
      SW.initBlocks();
      dws = B.inject('dBlockly', { readOnly: true, renderer: 'zelos', theme: SW.theme, media: 'vendor/media/', zoom: { controls: true, startScale: 0.75 }, move: { scrollbars: true, drag: true, wheel: true } });
    }
    dws.clear();
    if (!progs) { $('dBlockly').classList.add('leer'); return; }
    $('dBlockly').classList.remove('leer');
    const ids = Object.keys(progs);
    const zeige = id => {
      for (const b of $('dTabs').children) b.classList.toggle('on', b.dataset.id === id);
      dws.clear();
      try { B.serialization.workspaces.load(progs[id], dws); } catch (e) { /* */ }
      setTimeout(() => { B.svgResize(dws); dws.scrollCenter(); }, 50);
    };
    $('dTabs').innerHTML = ids.length > 1 ? ids.map(id => { const a = (l.agents || []).find(x => x.id === id); return '<button data-id="' + esc(id) + '">' + esc(a ? (a.label || id) : id) + '</button>'; }).join('') : '';
    for (const b of $('dTabs').children) b.onclick = () => zeige(b.dataset.id);
    zeige(ids[0]);
  }
  $('dZu').onclick = () => $('detail').classList.remove('show');

  /* ---------- Kolonie ---------- */
  function kolonieZeichnen() {
    const ps = klassenProfile(), by = {}; for (const k of z.kolonien) by[k.nutzer] = k;
    let h = '<thead><tr><th>Schüler</th><th>Modus</th><th>Schwierigkeit</th><th>Kapitel</th><th>Sol</th><th>Crew</th><th>Ziele</th><th>Forschung</th><th>Objekte</th><th>zuletzt</th></tr></thead><tbody>';
    for (const p of ps) {
      const k = by[p.id];
      h += '<tr><td>' + esc(nameVon(p)) + '</td>' + (k ? ('<td>' + (k.modus === 'campaign' ? 'Kampagne' : 'Frei') + '</td><td>' + esc(k.schwierigkeit) + '</td><td>' + (k.kapitel ? k.kapitel + ' / 5' : '–') + '</td><td>' + k.sol + '</td><td>' + k.crew + '</td><td>' + k.ziele + ' / ' + k.ziele_gesamt + '</td><td>' + k.forschung + '</td><td>' + k.objekte + '</td><td class="klein">' + datum(k.aktualisiert) + '</td>') : '<td colspan="9" class="muted">noch nicht gespielt</td>') + '</tr>';
    }
    $('kolonieTab').innerHTML = h + '</tbody>';
  }

  /* ---------- Fehlerhäufigkeit ---------- */
  function fehlerZeichnen() {
    const ps = klassenProfile(); const n = ps.length || 1;
    const solved = {}; for (const r of z.loesungen) solved[r.level] = (solved[r.level] || 0) + 1;
    const per = {};
    for (const v of z.versuche) {
      const o = per[v.level] = per[v.level] || { versuche: 0, fail: 0, meld: {}, wer: new Set() };
      o.versuche++; o.wer.add(v.nutzer);
      if (!v.geschafft) { o.fail++; const m = (v.meldung || '?').replace(/(\s)\d+([.,]\d+)?/g, '$1…'); o.meld[m] = (o.meld[m] || 0) + 1; }
    }
    let h = '<thead><tr><th>Level</th><th>gelöst</th><th>versucht</th><th>Versuche</th><th>gescheitert</th><th>häufigste Meldungen</th></tr></thead><tbody>';
    for (const l of LEVELS) {
      const o = per[l.id]; if (!o) continue;
      const top = Object.entries(o.meld).sort((a, b) => b[1] - a[1]).slice(0, 3);
      const quote = o.versuche ? o.fail / o.versuche : 0;
      h += '<tr><td><b>' + esc((SW.WORLDS.find(w => w.id === l.world) || {}).title) + ' ' + l.nr + '</b><br><small>' + esc(l.title) + '</small></td>' +
        '<td>' + (solved[l.id] || 0) + ' / ' + n + '</td><td>' + o.wer.size + '</td><td>' + o.versuche + '</td>' +
        '<td><span class="qbar"><i style="width:' + Math.round(quote * 100) + '%"></i></span> ' + Math.round(quote * 100) + ' %</td>' +
        '<td class="meld">' + top.map(([m, c]) => '<div><b>' + c + '×</b> ' + esc(m) + '</div>').join('') + '</td></tr>';
    }
    $('fehlerTab').innerHTML = h + '</tbody>';
  }

  /* ---------- Zugänge ---------- */
  const SPIEL = location.href.replace(/lehrer\.html.*$/, '');
  function qrSvg(text) {
    const q = window.qrcode(0, 'M'); q.addData(text); q.make();
    const n = q.getModuleCount(); let d = '';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += 'M' + c + ' ' + r + 'h1v1h-1z';
    return '<svg viewBox="-2 -2 ' + (n + 4) + ' ' + (n + 4) + '" width="86" height="86" shape-rendering="crispEdges"><rect x="-2" y="-2" width="' + (n + 4) + '" height="' + (n + 4) + '" fill="#fff"/><path d="' + d + '" fill="#0b1322"/></svg>';
  }
  function streifen(klasse, liste) {
    const direkt = $('qrDirekt').checked;
    $('codeliste').hidden = false;
    $('codelisteTitel').textContent = 'Systemwerk – Zugangscodes ' + klasse;
    $('streifen').innerHTML = liste.map(s => s.code
      ? '<div><span class="st-text"><b>' + esc(s.name) + '</b><span class="code">' + esc(s.code) + '</span><small>' + esc(SPIEL.replace(/^https?:\/\//, '')) + '</small></span><span class="st-qr">' + qrSvg(direkt ? SPIEL + '?code=' + s.code : SPIEL) + '</span></div>'
      : '<div><span class="st-text" style="color:#b91c1c"><b>' + esc(s.name) + '</b>' + esc(s.fehler || 'fehlgeschlagen') + '</span></div>').join('');
    $('codeliste').scrollIntoView({ behavior: 'smooth' });
  }
  $('qrDirekt').onchange = () => { if (z.letzteCodes.length) streifen($('inKlasse').value.trim() || z.klasse, z.letzteCodes); };
  $('btnAnlegen').onclick = async () => {
    const liste = $('inNamen').value.split(/[\n,;\t]+/).map(s => s.trim()).filter(Boolean);
    const klasse = $('inKlasse').value.trim();
    const f = $('zugFehler'); f.hidden = true;
    if (!klasse) { f.textContent = 'Es fehlt die Klasse.'; f.hidden = false; return; }
    if (!liste.length) { f.textContent = 'Es fehlen die Namen.'; f.hidden = false; return; }
    if (liste.length > 40) { f.textContent = 'Höchstens 40 auf einmal.'; f.hidden = false; return; }
    if (!confirm(liste.length + ' Zugänge für die Klasse ' + klasse + ' anlegen?')) return;
    $('btnAnlegen').disabled = true; $('zugStand').textContent = 'Konten werden angelegt …';
    try {
      const r = await Cloud.funktion({ aktion: 'anlegen', klasse, namen: liste });
      z.letzteCodes = r.schueler;
      for (const s of r.schueler) if (s.code) namen[s.code] = s.name;
      namenSpeichern();
      streifen(klasse, r.schueler);
      $('zugStand').textContent = r.schueler.filter(s => s.code).length + ' Zugänge angelegt.';
      $('inNamen').value = '';
      await profileLaden(klasse);
    } catch (e) { f.textContent = e.message; f.hidden = false; $('zugStand').textContent = ''; }
    $('btnAnlegen').disabled = false;
  };
  $('btnDrucken').onclick = () => window.print();
  $('btnSichern').onclick = () => {
    const klasse = $('inKlasse').value.trim() || z.klasse;
    const liste = z.letzteCodes.length ? z.letzteCodes : klassenProfile().map(p => ({ code: p.code, name: nameVon(p) }));
    const txt = '# Systemwerk – Zuordnung Klasse ' + klasse + ', ' + new Date().toLocaleDateString('de-DE') + '\n' + liste.filter(s => s.code).map(s => s.code + ';' + s.name).join('\n') + '\n';
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'text/plain' }));
    a.download = 'systemwerk-zuordnung-' + klasse + '.txt'; a.click();
  };
  $('btnZuordnen').onclick = () => {
    let n = 0;
    for (const zeile of $('inZuordnung').value.split('\n')) {
      const m = /^\s*([A-Z0-9]{6,12})\s*[;,\t]\s*(.+?)\s*$/i.exec(zeile);
      if (m) { namen[m[1].toUpperCase()] = m[2]; n++; }
    }
    namenSpeichern(); alleZeichnen(); status(n + ' Namen zugeordnet (nur in diesem Browser).');
  };
  $('btnStreifenNeu').onclick = () => {
    const liste = klassenProfile().map(p => ({ code: p.code, name: nameVon(p) }));
    z.letzteCodes = liste; streifen(z.klasse, liste);
  };
  function kontenZeichnen() {
    const ps = klassenProfile();
    let h = '<thead><tr><th>Name (nur hier)</th><th>Code</th><th>angelegt</th><th>Status</th><th></th></tr></thead><tbody>';
    for (const p of ps) h += '<tr' + (p.aktiv ? '' : ' class="inaktiv"') + '><td>' + esc(namen[p.code] || '–') + '</td><td class="code">' + esc(p.code) + '</td><td class="klein">' + datum(p.erstellt) + '</td><td>' + (p.aktiv ? 'aktiv' : 'gesperrt') + '</td><td class="knopfreihe">' +
      '<button class="btn ghost" data-a="neu" data-id="' + p.id + '">Neuer Code</button><button class="btn ghost" data-a="sperre" data-id="' + p.id + '">' + (p.aktiv ? 'Sperren' : 'Freigeben') + '</button><button class="btn ghost" data-a="weg" data-id="' + p.id + '">Löschen</button></td></tr>';
    $('kontenTab').innerHTML = h + '</tbody>';
    for (const b of $('kontenTab').querySelectorAll('button')) b.onclick = () => kontoAktion(b.dataset.a, b.dataset.id);
  }
  async function kontoAktion(a, id) {
    const p = z.profile.find(x => x.id === id);
    try {
      if (a === 'neu') {
        if (!confirm('Neuen Code für ' + nameVon(p) + ' erzeugen? Der alte Code funktioniert danach nicht mehr. Der Fortschritt bleibt.')) return;
        const r = await Cloud.funktion({ aktion: 'code_neu', id });
        if (namen[p.code]) { namen[r.code] = namen[p.code]; delete namen[p.code]; namenSpeichern(); }
        status('Neuer Code: ' + r.code);
      }
      if (a === 'sperre') await Cloud.rest('profil?id=eq.' + id, { method: 'PATCH', body: JSON.stringify({ aktiv: !p.aktiv }) });
      if (a === 'weg') {
        if (!confirm('Konto ' + p.code + ' (' + nameVon(p) + ') endgültig löschen – mit allen Ergebnissen?')) return;
        await Cloud.funktion({ aktion: 'entfernen', id });
      }
      await profileLaden(z.klasse);
    } catch (e) { status('Fehler: ' + e.message, true); }
  }

  /* ---------- Tabs ---------- */
  for (const b of document.querySelectorAll('.l-tabs [data-blatt]')) b.onclick = () => {
    for (const x of document.querySelectorAll('.l-tabs [data-blatt]')) x.classList.toggle('on', x === b);
    for (const bl of document.querySelectorAll('.blatt')) bl.hidden = bl.id !== 'blatt-' + b.dataset.blatt;
  };

  // gespeicherte Lehrersitzung weiterverwenden
  if (Cloud.lehrerSitzung()) start();
})();
