/* Systemwerk – Lehrerbereich: Zugänge, Übersicht, Programme, Kolonie, Fehlerhäufigkeit */
(function () {
  'use strict';
  const SW = window.SW, Cloud = SW.Cloud, B = window.Blockly;
  const $ = id => document.getElementById(id);
  const esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const NKEY = 'systemwerk.namen';
  const namen = (() => { try { return JSON.parse(localStorage.getItem(NKEY) || '{}'); } catch (e) { return {}; } })();
  const namenSpeichern = () => { try { localStorage.setItem(NKEY, JSON.stringify(namen)); } catch (e) { /* */ } };
  const nameVon = p => p.name || namen[p.code] || p.code;
  const LEVELS = SW.LEVELS.slice().sort((a, b) => SW.WORLDS.findIndex(w => w.id === a.world) - SW.WORLDS.findIndex(w => w.id === b.world) || a.nr - b.nr);
  const levelById = id => LEVELS.find(l => l.id === id);
  const z = { gruppen: {}, profile: [], klasse: '', loesungen: [], versuche: [], kolonien: [], letzteCodes: [] };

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
    // Nur ein freigeschaltetes lehrkram-Konto (Bereich Schule) kommt in den Lehrerbereich
    if (!await Cloud.istLehrkraft()) {
      Cloud.lehrerAbmelden();
      $('haupt').hidden = true; $('anmeldung').hidden = false;
      $('anmFehler').textContent = 'Dieses Konto ist (noch) nicht als Lehrkraft freigeschaltet. Freischaltung unter /konto/ beantragen.';
      $('anmFehler').hidden = false;
      return;
    }
    $('anmeldung').hidden = true; $('haupt').hidden = false;
    await profileLaden();
  }

  /* ---------- Daten ---------- */
  async function profileLaden(klasseWunsch) {
    status('Lade …');
    try {
      z.profile = await Cloud.profile();
      try { z.gruppen = await Cloud.gruppen(); } catch (e) { z.gruppen = {}; }
    } catch (e) {
      if (/^401|JWT|anmelden/i.test(e.message)) { Cloud.lehrerAbmelden(); $('haupt').hidden = true; $('anmeldung').hidden = false; return; }
      status('Fehler beim Laden: ' + e.message, true); return;
    }
    const klassen = [...new Set(z.profile.map(p => p.klasse))].sort((a, b) => a.localeCompare(b, 'de', { numeric: true }));
    z.klasse = klasseWunsch || z.klasse || klassen[0] || '';
    $('klasseWahl').innerHTML = klassen.length ? klassen.map(k => '<option' + (k === z.klasse ? ' selected' : '') + '>' + esc(k) + '</option>').join('') : '<option value="">– noch keine –</option>';
    await klasseLaden();
  }
  const klassenProfile = () => z.profile.filter(p => p.klasse === z.klasse);
  async function klasseLaden() {
    const ps = klassenProfile();
    if (!ps.length) { z.loesungen = []; z.versuche = []; z.kolonien = []; alleZeichnen(); status(z.profile.length ? '' : 'Noch keine Systemwerk-Zugänge – unter /konto/ eine Lerngruppe anlegen und Codes für Systemwerk erzeugen.'); return; }
    const ids = 'in.(' + ps.map(p => p.id).join(',') + ')';
    try {
      [z.loesungen, z.versuche, z.kolonien] = await Promise.all([
        Cloud.rest('loesung?nutzer=' + ids + '&select=nutzer,level,sterne,takte,bloecke,geloest,aktualisiert'),
        Cloud.rest('versuch?nutzer=' + ids + '&select=nutzer,level,geschafft,meldung,erstellt&order=erstellt.desc&limit=20000'),
        Cloud.rest('kolonie?nutzer=' + ids + '&select=nutzer,modus,schwierigkeit,kapitel,sol,crew,ziele,ziele_gesamt,forschung,objekte,aktualisiert')
      ]);
      status(z.klasse + ': ' + ps.length + ' Zugänge · Stand ' + new Date().toLocaleTimeString('de-DE'));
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
      h += '<tr><td>' + esc(nameVon(p)) + '</td>' + (k ? ('<td>' + (k.modus === 'campaign' ? 'Kampagne' : 'Frei') + '</td><td>' + esc(k.schwierigkeit) + '</td><td>' + (k.kapitel ? k.kapitel + ' / 12' : '–') + '</td><td>' + k.sol + '</td><td>' + k.crew + '</td><td>' + k.ziele + ' / ' + k.ziele_gesamt + '</td><td>' + k.forschung + '</td><td>' + k.objekte + '</td><td class="klein">' + datum(k.aktualisiert) + '</td>') : '<td colspan="9" class="muted">noch nicht gespielt</td>') + '</tr>';
    }
    $('kolonieTab').innerHTML = h + '</tbody>';
    freigabeZeichnen();
  }

  /* ---------- Mars-Kolonie freigeben (je Lerngruppe) ---------- */
  function freigabeZeichnen() {
    const box = $('kolonieFreigabe'), ps = klassenProfile();
    const gruppe = ps.length ? ps[0].gruppe : '';
    if (!gruppe) { box.innerHTML = ''; return; }
    const frei = !!(z.gruppen[gruppe] && z.gruppen[gruppe].kolonie);
    box.innerHTML = '<label class="schalter"><input type="checkbox" id="kolonieFrei"' + (frei ? ' checked' : '') + '> ' +
      '<b>Mars-Kolonie für ' + esc(z.klasse) + ' freigegeben</b></label> ' +
      '<span class="muted klein">' + (frei ? 'Die Schüler dieser Lerngruppe können die Mars-Mission starten.' : 'Gesperrt: Schüler mit Code sehen die Mars-Mission nur als gesperrt.') + '</span>';
    $('kolonieFrei').onchange = async e => {
      const an = e.target.checked; e.target.disabled = true;
      try {
        await Cloud.kolonieFreigeben(gruppe, an);
        z.gruppen[gruppe] = { lerngruppe: gruppe, kolonie: an };
        status('Mars-Kolonie für ' + z.klasse + (an ? ' freigegeben.' : ' gesperrt.'));
      } catch (err) { status('Fehler beim Speichern: ' + err.message, true); }
      freigabeZeichnen();
    };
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

  /* ---------- Zugänge (Verwaltung unter /konto/) ---------- */
  function kontenZeichnen() {
    const ps = klassenProfile();
    let h = '<thead><tr><th>Name</th><th>Code</th><th>angelegt</th><th>Status</th><th></th></tr></thead><tbody>';
    for (const p of ps) h += '<tr' + (p.aktiv ? '' : ' class="inaktiv"') + '><td>' + esc(p.name || namen[p.code] || '–') + '</td><td class="code">' + esc(p.code) + '</td><td class="klein">' + datum(p.erstellt) + '</td><td>' + (p.aktiv ? 'aktiv' : 'gesperrt') + '</td><td class="knopfreihe">' +
      '<button class="btn ghost" data-a="neu" data-id="' + p.id + '">Neuer Code</button><button class="btn ghost" data-a="sperre" data-id="' + p.id + '">' + (p.aktiv ? 'Sperren' : 'Freigeben') + '</button><button class="btn ghost" data-a="weg" data-id="' + p.id + '">Löschen</button></td></tr>';
    $('kontenTab').innerHTML = h + '</tbody>';
    for (const b of $('kontenTab').querySelectorAll('button')) b.onclick = () => kontoAktion(b.dataset.a, b.dataset.id);
  }
  async function kontoAktion(a, id) {
    const p = z.profile.find(x => x.id === id);
    try {
      if (a === 'neu') {
        if (!confirm('Neuen Code für ' + nameVon(p) + ' erzeugen? Der alte Code funktioniert danach nicht mehr. Der Fortschritt bleibt.')) return;
        const r = await Cloud.codeNeu(id);
        status('Neuer Code: ' + r.code);
      }
      if (a === 'sperre') await Cloud.sperren(id, !p.aktiv);
      if (a === 'weg') {
        if (!confirm('Konto ' + p.code + ' (' + nameVon(p) + ') endgültig löschen – mit allen Ergebnissen?')) return;
        await Cloud.entfernen(id);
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
