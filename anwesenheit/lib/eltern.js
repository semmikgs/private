/* Elternseite: Anmelden mit Code (QR), Zu-/Absagen, Mannschaft sehen */
(function () {
'use strict';
const { $, esc, toast, rpcAnon, ARTPILL, ART, GRUENDE, titel, zeit, wdLang, kurz, zeitpunkt, datumBox, wochenStart, plusTage, monat } = window.ANW;
const K = window.Kal;
const LS_CODES = 'anw_codes', LS_AKTIV = 'anw_aktiv', LS_CACHE = 'anw_cache_';

const lies = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } };
const schreib = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
const norm = c => { const s = String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); return s.length === 11 && s.startsWith('ANW') ? 'ANW-' + s.slice(3, 7) + '-' + s.slice(7) : s; };

let codes = lies(LS_CODES, []), aktiv = lies(LS_AKTIV, null), daten = null, offline = false, ansicht = 'liste', offenTeam = new Set(), versatz = 0;

// ---------- Code aus dem Link (QR) übernehmen ----------
const url = new URL(location.href), linkCode = url.searchParams.get('code') || url.searchParams.get('c');
if (linkCode) {
  url.searchParams.delete('code'); url.searchParams.delete('c');
  history.replaceState(null, '', url.pathname + url.search + url.hash);
}

const jetzt = () => new Date(Date.now() + versatz);

async function laden(code) {
  const d = await rpcAnon('anw_eltern', { p_code: code });
  versatz = new Date(d.jetzt) - Date.now();
  await vereinLaden(code);
  return d;
}
// Aussehen nach dem Verein des Trainers (nur Name, Farben, Layout-Logo). Kopie im Gerät für die Anzeige ohne Netz.
async function vereinLaden(code) {
  const k = 'anw_layout_' + code;
  let v;
  try { v = await rpcAnon('anw_eltern_layout', { p_code: code }); localStorage.setItem(k, JSON.stringify(v)); }
  catch (e) {
    try { v = JSON.parse(localStorage.getItem(k)); } catch (x) { v = null; }
    if (v === null && !e.offline && /anw_eltern_layout|function|404/i.test(e.message)) v = { kennung: 'mtv' };   // Server noch ohne 002: wie bisher MTV
  }
  window.ANW.vereinSetzen(v || null);
  window.ANW.layout('anwesenheit-eltern', v && v.kennung !== 'mtv' ? v.farben : v ? { haupt: '#c8102e', akzent: '#ffffff', text: '#1a1a1a', hintergrund: '#ffffff' } : null);
}

async function anmelden(code, still) {
  code = norm(code);
  if (code.length < 6) { toast('Bitte den Code vollständig eingeben.'); return false; }
  try {
    const d = await laden(code);
    codes = codes.filter(c => c.code !== code);
    codes.push({ code, name: d.spieler.anzeige, gruppe: d.gruppe.name });
    schreib(LS_CODES, codes); aktiv = code; schreib(LS_AKTIV, code);
    daten = d; offline = false; schreib(LS_CACHE + code, { d, am: Date.now() });
    if (!still) toast('Angemeldet: ' + d.spieler.anzeige);
    zeichnen(); return true;
  } catch (e) { toast(e.message === 'Code ungültig' ? 'Dieser Code ist ungültig oder wurde ersetzt.' : e.message); return false; }
}

async function aktualisieren() {
  if (!aktiv) return zeichnen();
  try {
    daten = await laden(aktiv); offline = false;
    schreib(LS_CACHE + aktiv, { d: daten, am: Date.now() });
    const c = codes.find(c => c.code === aktiv); if (c) { c.name = daten.spieler.anzeige; c.gruppe = daten.gruppe.name; schreib(LS_CODES, codes); }
  } catch (e) {
    if (e.offline) { const c = lies(LS_CACHE + aktiv, null); daten = c && c.d; offline = c ? c.am : true; }
    else if (/ungültig/.test(e.message)) {
      toast('Der Code für ' + ((codes.find(c => c.code === aktiv) || {}).name || 'dieses Kind') + ' gilt nicht mehr. Bitte neuen Code beim Trainer holen.');
      codes = codes.filter(c => c.code !== aktiv); schreib(LS_CODES, codes); schreib(LS_CACHE + aktiv, null);
      aktiv = codes[0] ? codes[0].code : null; schreib(LS_AKTIV, aktiv); daten = null;
      if (aktiv) return aktualisieren();
    } else toast(e.message);
  }
  zeichnen();
}

// ---------- Anzeige ----------
function anmeldeKarte() {
  $('#unter').textContent = [window.APP_CONFIG.verein.kurz, window.APP_CONFIG.verein.sparte].filter(Boolean).join(' · ');
  $('#b-kind').hidden = true;
  $('#app').innerHTML = `<div class="card" style="max-width:420px;margin:20px auto">
    <h2>Willkommen!</h2>
    <p class="muted">Hier sagt ihr für euer Kind zu Training und Spielen zu oder ab. Den Code bzw. QR-Code bekommt ihr vom Trainer – einfach den QR-Code mit der Handykamera scannen oder den Code hier eingeben.</p>
    <form id="f-code" class="row"><input name="code" class="grow" placeholder="ANW-XXXX-XXXX" autocapitalize="characters" autocomplete="off" spellcheck="false" aria-label="Code"><button class="btn pri">Anmelden</button></form>
    <p class="hinweis">Das Gerät merkt sich den Code. Mehrere Kinder? Danach einfach weitere Codes hinzufügen.</p></div>`;
  $('#f-code').addEventListener('submit', e => { e.preventDefault(); anmelden(e.target.code.value); });
}

function status(t) {
  const n = jetzt(), beginnt = new Date(t.beginnt), frist = new Date(t.frist);
  return { vorbei: n >= beginnt, nachFrist: n > frist, frist, beginnt };
}

// Modus 'anwesend': ohne Rückmeldung automatisch dabei
const auto = t => t.modus === 'anwesend';
const effA = (t, a) => a || (auto(t) ? 'ja' : null);

function terminKarte(t, gross) {
  const st = status(t), m = t.meine || {}, a = effA(t, m.antwort || null), aAuto = !m.antwort && auto(t);
  const nein = t.team.filter(x => x.a === 'nein').length;
  const ja = auto(t) ? daten.team.length - nein : t.team.filter(x => x.a === 'ja').length;
  const offen = Math.max(0, daten.team.length - ja - nein);
  const da = m.da != null ? m.da : (auto(t) && st.vorbei ? a === 'ja' : null);
  let hinweis = '', knoepfe = '';
  if (t.abgesagt) hinweis = '<div class="hinweis warn">Dieser Termin fällt aus.</div>';
  else if (st.vorbei) {
    hinweis = `<div class="hinweis">${a === 'ja' ? 'Zugesagt' : a === 'nein' ? 'Abgesagt' : 'Keine Rückmeldung'}${da === true ? ' · war da ✓' : da === false ? ' · nicht da' : ''}</div>`;
  } else {
    knoepfe = `<div class="antw"><button class="ja ${a === 'ja' ? 'on' : ''}" data-a="ja" ${st.nachFrist && a !== 'ja' ? 'disabled' : ''}>✓ Dabei${aAuto ? ' (auto)' : ''}</button>
      <button class="nein ${a === 'nein' ? 'on' : ''}" data-a="nein">✗ Absage</button></div>`;
    if (a === 'nein') hinweis = `<div class="hinweis">Abgesagt${m.grund ? ' (' + esc(GRUENDE[m.grund]) + ')' : ''}${m.spaet ? ' · kurzfristig' : ''}${m.notiz ? ' · „' + esc(m.notiz) + '“' : ''}</div>`;
    hinweis += auto(t)
      ? `<div class="hinweis">🟢 Alle sind automatisch angemeldet – bitte nur bei Verhinderung absagen.</div>`
      : `<div class="hinweis">⚪ Bitte aktiv zusagen – ohne Zusage zählt ${esc(daten.spieler.anzeige)} als nicht dabei.</div>`;
    if (st.nachFrist) hinweis += `<div class="hinweis warn">Rückmeldefrist abgelaufen – Absagen gehen noch, Zusagen bitte direkt beim Trainer.</div>`;
    else hinweis += `<div class="hinweis">Rückmeldung bis ${esc(zeitpunkt(t.frist))} Uhr${m.antwort ? ' · zum Ändern einfach antippen' : ''}</div>`;
  }
  const antw = new Map(t.team.map(x => [x.s, x.a]));
  const team = offenTeam.has(t.id) ? `<div class="team">${daten.team.map(s => {
      const x = effA(t, antw.get(s.id)); return `<span class="${x === 'ja' ? 'j' : x === 'nein' ? 'n' : ''}">${esc(s.anzeige)}${s.id === daten.spieler.id ? ' ★' : ''}</span>`;
    }).join('')}</div>` : '';
  return `<div class="card" id="t-${t.id}" data-t="${t.id}" ${gross ? 'style="border-left:4px solid var(--red)"' : ''}>
    ${gross ? '<div class="muted" style="font-weight:700;margin-bottom:6px">Nächster Termin</div>' : ''}
    <div class="term ${t.abgesagt ? 'aus' : ''}">${datumBox(t)}<div class="info">
      <div class="row" style="gap:6px">${t.art !== 'training' || t.titel ? `<span class="pill ${ARTPILL[t.art]}">${ART[t.art]}</span>` : ''}${t.abgesagt ? '<span class="pill aus">fällt aus</span>' : ''}${t.geaendert && Date.now() - Date.parse(t.geaendert) < 21 * 864e5 ? '<span class="pill warn" title="Zeit/Ort laut nuLiga geändert">verlegt</span>' : ''}${t.art === 'spiel' && t.heim != null ? `<span class="pill ${t.heim ? 'ok' : 'warn'}">${t.heim ? 'Heim' : 'Auswärts'}</span>` : ''}</div>
      <div class="titel">${esc(titel(t))}</div>
      <div class="sub">${esc([zeit(t), t.ort].filter(Boolean).join(' · '))}</div>
      ${t.notiz ? `<div class="sub">📝 ${esc(t.notiz)}</div>` : ''}
      ${t.abgesagt ? '' : `<div class="zahl"><span class="j">✓ ${ja}</span><span class="n">✗ ${nein}</span>${auto(t) ? '' : `<span class="o">? ${offen}</span>`}
        <button class="ib" data-team style="margin-left:auto;padding:3px 9px;font-size:12px">${offenTeam.has(t.id) ? 'ausblenden' : 'Wer kommt?'}</button></div>`}
    </div></div>${knoepfe}${hinweis}${team}</div>`;
}

function liste() {
  const T = daten.termine;
  if (!T.length) return '<div class="card leer">Noch keine Termine eingetragen.</div>';
  const n = jetzt(), naechster = T.find(t => !t.abgesagt && new Date(t.beginnt) > n);
  let h = '', woche = null;
  const heuteWS = wochenStart(K.today());
  for (const t of T) {
    if (naechster && t.id === naechster.id) { h += terminKarte(t, true); continue; }
    const ws = wochenStart(t.datum);
    if (ws !== woche) {
      woche = ws;
      const label = ws === heuteWS ? 'Diese Woche' : ws === plusTage(heuteWS, 7) ? 'Nächste Woche' : ws < heuteWS ? 'Letzte Woche' : kurz(ws) + ' – ' + kurz(plusTage(ws, 6));
      h += `<div class="wk">${label}</div>`;
    }
    h += terminKarte(t, false);
  }
  return h;
}

function kalender() {
  const tage = {};
  for (const t of daten.termine) {
    const a = effA(t, t.meine && t.meine.antwort);
    const cls = t.abgesagt ? 'aus' : a === 'ja' ? 'ja' : a === 'nein' ? 'nein' : t.art === 'spiel' ? 'sp' : 'tr';
    if (tage[t.datum]) tage[t.datum].cls += ' mehr'; else tage[t.datum] = { cls, title: ART[t.art] + ' ' + (t.beginn || '') };
  }
  const d = new Date(); let h = '<div class="card"><div class="months">';
  for (let i = 0; i < 3; i++) { const x = new Date(d.getFullYear(), d.getMonth() + i, 1); h += monat(x.getFullYear(), x.getMonth(), tage); }
  return h + `</div><div class="legend"><span><i style="border:2px solid var(--red)"></i>Training offen</span><span><i style="background:var(--dark)"></i>Spiel offen</span>
    <span><i style="background:var(--ok)"></i>zugesagt</span><span><i style="background:var(--red)"></i>abgesagt</span><span><i style="background:#eee"></i>fällt aus</span>
    <span><i style="background:repeating-linear-gradient(135deg,#ddd 0 3px,#f8f8f8 3px 6px)"></i>Ferien/Feiertag</span></div>
    <p class="hinweis">Termintag antippen = schnell zu- oder absagen.</p></div>`;
}

function zeichnen() {
  if (!aktiv || !daten) return anmeldeKarte();
  $('#unter').textContent = daten.spieler.anzeige + ' · ' + daten.gruppe.name;
  $('#b-kind').hidden = false; $('#b-kind').textContent = codes.length > 1 ? 'Kind ▾' : '+ Kind';
  const b = daten.bilanz || {};
  let h = '';
  if (offline) h += `<div class="card" style="background:#fff4e5;border-color:#f5c27a">Keine Verbindung – Stand vom ${typeof offline === 'number' ? new Date(offline).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' }) : '–'}. Antworten gehen erst wieder mit Netz.</div>`;
  if (codes.length > 1) h += `<div class="tabs">${codes.map(c => `<button data-kind="${esc(c.code)}" class="${c.code === aktiv ? 'on' : ''}">${esc(c.name)}</button>`).join('')}</div>`;
  h += `<div class="tabs"><button data-v="liste" class="${ansicht === 'liste' ? 'on' : ''}">Termine</button><button data-v="kal" class="${ansicht === 'kal' ? 'on' : ''}">Kalender</button></div>`;
  h += ansicht === 'kal' ? kalender() : liste();
  if (b.termine) h += `<div class="card"><b>Saison bisher</b><div class="muted">${b.termine} Termine · ${b.zusagen}× zugesagt · ${b.absagen}× abgesagt${b.erfasst ? ` · ${b.da} von ${b.erfasst} erfassten Terminen da` : ''}</div></div>`;
  $('#app').innerHTML = h;
}

// ---------- Antworten ----------
let dlgTermin = null, dlgGrund = null;
async function antworten(tid, antwort, grund, notiz) {
  try {
    const r = await rpcAnon('anw_eltern_antwort', { p_code: aktiv, p_termin: tid, p_antwort: antwort, p_grund: grund || null, p_notiz: notiz || null });
    toast(antwort === 'ja' ? '✓ Zugesagt' : antwort === 'nein' ? (r.spaet ? 'Abgesagt (kurzfristig)' : 'Abgesagt') : auto(daten.termine.find(x => x.id === tid) || {}) ? '✓ Wieder dabei' : 'Rückmeldung zurückgenommen');
  } catch (e) { toast(e.message); }
  await aktualisieren();
  if ($('#dlg-tag').open && tagOffen) tagInhalt(tagOffen);
}

// ---------- Kalender: Tag antippen → kurzes Overlay zum Zu-/Absagen ----------
let tagOffen = null;
function tagInhalt(datum) {
  tagOffen = datum;
  const ts = daten.termine.filter(t => t.datum === datum);
  $('#tag-titel').textContent = wdLang(datum) + ', ' + datum.slice(8, 10) + '.' + datum.slice(5, 7) + '.';
  $('#tag-in').innerHTML = ts.map(t => {
    const st = status(t), m = t.meine || {}, a = effA(t, m.antwort || null), zu = t.abgesagt || st.vorbei;
    return `<div class="tag-t" data-tt="${t.id}">
      <div class="row" style="gap:6px"><b class="grow">${esc(titel(t))}</b>${t.abgesagt ? '<span class="pill aus">fällt aus</span>' : ''}${t.geaendert && Date.now() - Date.parse(t.geaendert) < 21 * 864e5 ? '<span class="pill warn" title="Zeit/Ort laut nuLiga geändert">verlegt</span>' : ''}</div>
      <div class="sub muted">${esc([zeit(t), t.ort].filter(Boolean).join(' · '))}</div>
      ${zu ? `<div class="hinweis">${t.abgesagt ? 'Dieser Termin fällt aus.' : 'Termin hat schon begonnen.'}</div>` : `
      <div class="antw"><button class="ja ${a === 'ja' ? 'on' : ''}" data-ta="ja" ${st.nachFrist && a !== 'ja' ? 'disabled' : ''}>✓ Dabei${!m.antwort && auto(t) ? ' (auto)' : ''}</button>
        <button class="nein ${a === 'nein' ? 'on' : ''}" data-ta="nein">✗ Absage</button></div>
      ${a === 'nein' ? `<div class="hinweis">Grund (freiwillig, sieht nur der Trainer):</div><div class="chips" style="margin:4px 0 0">${Object.entries(GRUENDE).map(([k, v]) => `<button data-tg="${k}" class="${m.grund === k ? 'on' : ''}">${v}</button>`).join('')}</div>` : ''}
      <div class="hinweis ${st.nachFrist ? 'warn' : ''}">${auto(t) ? '🟢 automatisch angemeldet – nur bei Verhinderung absagen' : '⚪ bitte aktiv zusagen'}${st.nachFrist ? ' · Frist abgelaufen, nur noch Absage' : ' · bis ' + esc(zeitpunkt(t.frist)) + ' Uhr'}</div>`}
    </div>`;
  }).join('');
}
function tagOverlay(datum) {
  if (!daten.termine.some(t => t.datum === datum)) return;
  tagInhalt(datum); $('#dlg-tag').showModal();
}
$('#tag-in').addEventListener('click', e => {
  const box = e.target.closest('[data-tt]'); if (!box) return;
  const t = daten.termine.find(x => x.id === box.dataset.tt); if (!t) return;
  if (offline) { toast('Keine Verbindung.'); return; }
  const alt = t.meine && t.meine.antwort, nf = status(t).nachFrist;
  const g = e.target.closest('[data-tg]');
  if (g) return antworten(t.id, 'nein', t.meine && t.meine.grund === g.dataset.tg ? null : g.dataset.tg, t.meine && t.meine.notiz);
  const b = e.target.closest('[data-ta]'); if (!b || b.disabled) return;
  if (b.dataset.ta === 'ja') {
    if (auto(t)) { if (alt === 'nein') return antworten(t.id, null); toast('Ist schon zugesagt (automatisch).'); return; }
    return antworten(t.id, alt === 'ja' && !nf ? null : 'ja');
  }
  if (alt === 'nein') { if (!auto(t) && !nf) return antworten(t.id, null); return; }
  antworten(t.id, 'nein');
});
$('#tag-zu').addEventListener('click', () => $('#dlg-tag').close());
$('#tag-liste').addEventListener('click', () => {
  const t = daten.termine.find(x => x.datum === tagOffen); $('#dlg-tag').close(); if (!t) return;
  ansicht = 'liste'; zeichnen();
  const el = document.getElementById('t-' + t.id); el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  el.style.boxShadow = '0 0 0 3px #2563eb'; setTimeout(() => el.style.boxShadow = '', 1800);
});
$('#dlg-tag').addEventListener('click', e => { if (e.target === e.currentTarget) e.currentTarget.close(); });

$('#app').addEventListener('click', e => {
  const v = e.target.closest('[data-v]'); if (v) { ansicht = v.dataset.v; zeichnen(); return; }
  const k = e.target.closest('[data-kind]'); if (k) { aktiv = k.dataset.kind; schreib(LS_AKTIV, aktiv); const c = lies(LS_CACHE + aktiv, null); daten = c && c.d; zeichnen(); aktualisieren(); return; }
  const tag = e.target.closest('[data-tag]');
  if (tag) { tagOverlay(tag.dataset.tag); return; }
  const karte = e.target.closest('[data-t]'); if (!karte) return;
  const tid = karte.dataset.t, t = daten.termine.find(x => x.id === tid);
  if (e.target.closest('[data-team]')) { offenTeam.has(tid) ? offenTeam.delete(tid) : offenTeam.add(tid); zeichnen(); return; }
  const b = e.target.closest('[data-a]'); if (!b || b.disabled) return;
  if (offline) { toast('Keine Verbindung.'); return; }
  const alt = t.meine && t.meine.antwort, neu = b.dataset.a;
  if (neu === 'ja') {
    if (auto(t)) { if (alt === 'nein') return antworten(tid, null); toast('Ist schon zugesagt (automatisch).'); return; }
    return antworten(tid, alt === 'ja' && !status(t).nachFrist ? null : 'ja');
  }
  if (alt === 'nein') { if (!auto(t) && !status(t).nachFrist) return antworten(tid, null); return; }
  dlgTermin = tid; dlgGrund = null;
  $('#ab-was').textContent = kurz(t.datum) + ' · ' + titel(t);
  $('#ab-gruende').innerHTML = Object.entries(GRUENDE).map(([k, v]) => `<button type="button" data-g="${k}">${v}</button>`).join('');
  $('#dlg-ab').querySelector('textarea').value = '';
  $('#dlg-ab').showModal();
});
$('#ab-gruende').addEventListener('click', e => {
  const b = e.target.closest('[data-g]'); if (!b) return;
  dlgGrund = dlgGrund === b.dataset.g ? null : b.dataset.g;
  $('#ab-gruende').querySelectorAll('button').forEach(x => x.classList.toggle('on', x.dataset.g === dlgGrund));
});
$('#dlg-ab').addEventListener('close', () => {
  if ($('#dlg-ab').returnValue === 'ok' && dlgTermin) antworten(dlgTermin, 'nein', dlgGrund, $('#dlg-ab').querySelector('textarea').value);
  dlgTermin = null;
});

// ---------- Kinder verwalten ----------
function kinderListe() {
  $('#kind-liste').innerHTML = codes.map(c => `<div class="row" style="border-bottom:1px solid var(--line);padding:8px 0">
    <div class="grow"><b>${esc(c.name)}</b><div class="muted">${esc(c.gruppe || '')}</div></div>
    <button class="btn sm" data-zeig="${esc(c.code)}">Anzeigen</button><button class="btn sm del" data-weg="${esc(c.code)}">Entfernen</button></div>`).join('') || '<p class="muted">Noch kein Kind.</p>';
}
$('#b-kind').addEventListener('click', () => { kinderListe(); $('#dlg-kind').showModal(); });
$('#kind-zu').addEventListener('click', () => $('#dlg-kind').close());
$('#kind-liste').addEventListener('click', e => {
  const z = e.target.dataset.zeig, w = e.target.dataset.weg;
  if (z) { aktiv = z; schreib(LS_AKTIV, z); $('#dlg-kind').close(); aktualisieren(); }
  if (w && confirm('Dieses Kind von diesem Gerät entfernen? (Den Code braucht ihr zum erneuten Anmelden.)')) {
    codes = codes.filter(c => c.code !== w); schreib(LS_CODES, codes); schreib(LS_CACHE + w, null);
    if (aktiv === w) { aktiv = codes[0] ? codes[0].code : null; schreib(LS_AKTIV, aktiv); daten = null; }
    kinderListe(); aktualisieren();
  }
});
$('#f-kind2').addEventListener('submit', async e => {
  e.preventDefault(); if (await anmelden(e.target.code.value)) { e.target.reset(); $('#dlg-kind').close(); }
});

document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && aktiv) aktualisieren(); });

// ---------- Start ----------
if (linkCode) anmelden(linkCode);
else if (aktiv) { const c = lies(LS_CACHE + aktiv, null); daten = c && c.d; if (daten) zeichnen(); aktualisieren(); }
else zeichnen();
})();
window.ANW.layout('anwesenheit-eltern', null);
window.ANW.kopf('anwesenheit-eltern', 'Anwesenheit', 'Zu- und Absagen', { ohneAnmelden: true });   // Eltern brauchen kein Konto
