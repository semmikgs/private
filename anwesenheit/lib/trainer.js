/* Trainerbereich: Gruppen, Termine, Spieler (Codes/QR), Anwesenheit, Statistik, Sparte, Admin */
import qrcode from './qrcode.mjs';

const { $, esc, toast, ART, ARTPILL, GRUENDE, MON, titel, zeit, kurz, datumBox, plusTage, saisonStart, monat } = window.ANW;
const K = window.Kal, L = window.Lehrkram, A = window.APP_CONFIG;
const ELTERN_URL = new URL('./', location.href).href;
window.ANW.layout('anwesenheit');
window.ANW.kopf('anwesenheit', 'Anwesenheit', 'Trainerbereich');
const MODI = { abwesend: 'Alle abwesend – Eltern sagen aktiv zu', anwesend: 'Alle anwesend – Eltern sagen aktiv ab' };
const WT = ['', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];

let ich = null, gid = null, tab = 'start', D = null, zeigVergangen = false, kalStart = null, auswahl = new Set();
let statZeit = 'saison', statArt = 'alle', statSort = 'quote', spartZeit = 'saison', neueCodes = null;

const rpc = (fn, args) => {
  if (!L.angemeldet()) return Promise.reject(new Error('Sitzung abgelaufen – bitte neu anmelden.'));
  return L.lehrkraft.rpc(fn, args || {}, 'public');
};
const gruppe = () => ich && ich.gruppen.find(g => g.id === gid);
const rw = () => !!(gruppe() && gruppe().schreiben);
const jetzt = () => new Date(Date.now() + (D ? D.versatz : 0));
const vorbei = t => jetzt() >= new Date(t.beginnt);
const dm = s => s ? new Date(s).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: '2-digit' }) : '–';

function qrSvg(text) {
  const q = qrcode(0, 'M'); q.addData(text); q.make();
  const n = q.getModuleCount(); let p = '';
  for (let z = 0; z < n; z++) for (let s = 0; s < n; s++) if (q.isDark(z, s)) p += `M${s} ${z}h1v1h-1z`;
  return `<svg viewBox="-2 -2 ${n + 4} ${n + 4}" shape-rendering="crispEdges"><rect x="-2" y="-2" width="${n + 4}" height="${n + 4}" fill="#fff"/><path d="${p}" fill="#111"/></svg>`;
}
async function knopf(b, fn) { if (b) b.disabled = true; try { return await fn(); } catch (e) { toast(e.message); } finally { if (b) b.disabled = false; } }

// ============================================================
//  Anmeldung
// ============================================================
// Anmelden nur noch an einer Stelle: Kopfzeile bzw. /konto/ (mit Rücksprung hierher)
function loginMaske(meldung) {
  const zu = '/konto/?zurueck=' + encodeURIComponent(location.pathname + location.search);
  $('#app').innerHTML = `<div class="card" style="max-width:420px;margin:24px auto;border-top:4px solid var(--red)">
    <h2>Trainerbereich</h2><p class="muted">Bitte mit deinem lehrkram-Konto anmelden. Noch kein Konto oder keine Freigabe? Unter <a href="/konto/">Konto</a> registrieren bzw. beantragen.</p>
    <a class="btn pri" style="display:block;text-align:center" href="${esc(zu)}">Anmelden</a>${meldung ? `<p class="hinweis warn">${esc(meldung)}</p>` : ''}</div>`;
}

async function start() {
  if (!L.angemeldet()) return loginMaske();
  try { ich = await rpc('anw_t_start'); }
  catch (e) { if (/Sitzung|JWT|401/.test(e.message)) { L.abmelden(); return loginMaske('Bitte neu anmelden.'); } return loginMaske(e.message); }
  // MTV-Mitglied → MTV-Version, sonst neutral mit dem eigenen Verein (Farben, Logos)
  try { window.ANW.vereinSetzen(await L.verein()); } catch (e) { window.ANW.vereinSetzen(L.layout ? L.layout.verein() : null); }
  window.ANW.layout('anwesenheit');
  window.ANW.kopf('anwesenheit', 'Anwesenheit', 'Trainerbereich');
  $('#unter').textContent = 'Trainerbereich';
  const gespeichert = localStorage.getItem('anw_t_gruppe');
  if (!gid || !ich.gruppen.some(g => g.id === gid)) gid = (ich.gruppen.find(g => g.id === gespeichert) || ich.gruppen.find(g => g.eigene) || ich.gruppen[0] || {}).id || null;
  if (!gid && tab !== 'admin' && tab !== 'sparte') tab = ich.trainer ? 'neu' : (ich.sparte ? 'sparte' : 'neu');
  kopf(); await laden();
}

const ICON = {
  start: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  termine: '<path d="M8 6h13M8 12h13M8 18h13"/><circle cx="3.5" cy="6" r="1"/><circle cx="3.5" cy="12" r="1"/><circle cx="3.5" cy="18" r="1"/>',
  kalender: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  spieler: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18.5 14.8c1.6.8 2.6 2.6 3 5.2"/>',
  statistik: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'
};
const HAUPT = [['start', 'Start'], ['termine', 'Termine'], ['kalender', 'Kalender'], ['spieler', 'Spieler'], ['statistik', 'Statistik']];
function kopf() {
  const g = gruppe(), bg = $('#b-gruppe');
  bg.hidden = !ich.gruppen.length && !ich.trainer;
  bg.innerHTML = `<span>${esc(g ? g.name : 'Gruppe wählen')}</span>${g && !g.schreiben ? '<small>👁</small>' : ''}<b>▾</b>`;
  $('#b-menu').hidden = false;
  const tb = $('#tabbar');
  tb.hidden = !gid; document.body.classList.toggle('mit-tabbar', !!gid);
  tb.innerHTML = HAUPT.map(([k, v]) => `<button data-tab="${k}" class="${tab === k ? 'on' : ''}"><svg viewBox="0 0 24 24">${ICON[k]}</svg>${v}</button>`).join('');
}
function sheet(html) { $('#sheet-in').innerHTML = html; const d = $('#dlg-sheet'); if (!d.open) d.showModal(); return d; }
$('#dlg-sheet').addEventListener('click', e => { if (e.target === e.currentTarget) e.currentTarget.close(); });   // Tipp daneben schließt

async function laden() {
  if (gid && !['sparte', 'admin', 'neu'].includes(tab)) {
    try {
      const d = await rpc('anw_t_daten', { p_gruppe: gid, p_von: '2000-01-01', p_bis: '2100-12-31' });
      d.versatz = new Date(d.jetzt) - Date.now();
      d.tn = new Map(d.teilnahme.map(x => [x.t + '|' + x.s, x]));
      D = d;
    } catch (e) { toast(e.message); }
  }
  zeichnen();
}

function zeichnen() {
  kopf();
  const f = { start: vStart, termine: vTermine, kalender: vKalender, spieler: vSpieler, statistik: vStatistik, gruppe: vGruppe, sparte: vSparte, admin: vAdmin, neu: vNeu }[tab] || vTermine;
  f();
}

function gehe(t) { tab = t; auswahl.clear(); window.scrollTo(0, 0); laden(); }
$('#tabbar').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) gehe(b.dataset.tab); });

// ☰-Menü: Selteneres (Gruppe, PDF, Sparte, Admin, Konto)
$('#b-menu').addEventListener('click', () => {
  const g = gruppe(), p = (id, ic, t, u, sonst = '') => `<button data-m="${id}" ${sonst}><span class="ic">${ic}</span><span>${t}${u ? `<small>${u}</small>` : ''}</span></button>`;
  const d = sheet(`<h3 style="margin-bottom:4px">Menü</h3><p class="muted" style="margin:0 0 6px">${esc(ich.email)}${ich.sparte ? ' · Spartenleitung' : ''}${ich.admin ? ' · Admin' : ''}</p>
    <div class="mlist">
      ${g ? p('gruppe', '⚙️', 'Gruppe & Einstellungen', 'Name, Trainingszeiten, Modus, Frist, Co-Trainer') : ''}
      ${g && rw() ? p('saison', '🗓️', 'Saison einrichten', 'Trainings, Ferien und Spiele in einem Rutsch') : ''}
      ${g ? p('pdf', '📄', 'Monatsliste (PDF)', A.istMtv ? 'Anwesenheitsliste im MTV-Layout' : 'Anwesenheitsliste zum Drucken') : ''}
      ${g ? p('teilen', '🔗', 'Eltern-Link teilen', '') : ''}
      ${ich.sparte ? p('sparte', '📊', 'Spartenübersicht', 'alle Gruppen') : ''}
      ${ich.admin ? p('admin', '🛡️', 'Admin', 'Spartenleitung festlegen') : ''}
      <a href="./"><span class="ic">👪</span><span>Elternansicht</span></a>
      <a href="/konto/"><span class="ic">👤</span><span>lehrkram-Konto</span></a>
    </div><div class="row" style="margin-top:12px"><button class="btn" data-m="zu">Schließen</button></div>`);
  $('#sheet-in').querySelectorAll('[data-m]').forEach(b => b.onclick = () => {
    const m = b.dataset.m; d.close();
    if (m === 'pdf') monatsDialog();
    else if (m === 'saison') saisonAssistent();
    else if (m === 'teilen') teilen(`Zu- und Absagen für ${g.name} (${A.verein.kurz}): ${ELTERN_URL}\nDen persönlichen Code/QR für euer Kind bekommt ihr von mir.`);
    else if (m !== 'zu') gehe(m);
  });
});

// Gruppenwechsel als große Karten
$('#b-gruppe').addEventListener('click', () => {
  const d = sheet(`<h3>Gruppe wählen</h3>
    ${ich.gruppen.map(g => `<button class="gkarte ${g.id === gid ? 'on' : ''}" data-g="${g.id}"><span class="ic" style="font-size:24px">${g.eigene ? '🤾' : g.schreiben ? '🤝' : '👁'}</span>
      <span class="grow"><b>${esc(g.name)}</b><small>${g.spieler} Spieler · ${g.modus === 'anwesend' ? 'alle anwesend' : 'Zusage nötig'}${g.eigene ? '' : g.schreiben ? ' · Co-Trainer' : ' · nur lesen (' + esc(g.trainer || '') + ')'}</small></span>${g.id === gid ? '✓' : ''}</button>`).join('')}
    ${ich.trainer ? '<button class="gkarte" data-g="+"><span class="ic" style="font-size:24px">＋</span><span class="grow"><b>Neue Gruppe anlegen</b></span></button>' : ''}
    <div class="row" style="margin-top:6px"><button class="btn" data-g="zu">Schließen</button></div>`);
  $('#sheet-in').querySelectorAll('[data-g]').forEach(b => b.onclick = () => {
    const v = b.dataset.g; d.close();
    if (v === 'zu') return;
    if (v === '+') { tab = 'neu'; zeichnen(); return; }
    gid = v; localStorage.setItem('anw_t_gruppe', gid);
    if (['neu', 'sparte', 'admin'].includes(tab)) tab = 'start';
    laden();
  });
});

// ============================================================
//  Neue Gruppe
// ============================================================
// ---------- Gemeinsame Gruppen (Konto › Gruppen & Teams) ----------
const GRUPPEN_URL = '/konto/?zurueck=' + encodeURIComponent(location.pathname) + '#gruppen';
async function kontoGruppen() {
  try { return await L.lerngruppen({ bereiche: ['handball'] }); }          // nur Handball-Gruppen (Klassen nicht)
  catch (e) { toast('Gruppen & Teams nicht erreichbar: ' + e.message); return []; }
}
// Spielerliste (Gruppen & Teams) verwaltet nur der Trainer, der die Gruppe angelegt hat – Co-Trainer nicht
const istTrainer = () => !!(gruppe() && gruppe().eigene);
const NUR_TRAINER = 'Spieler und Namen verwaltet der Trainer unter Gruppen &amp; Teams.';
const belegt = () => new Set(ich.gruppen.map(g => g.lerngruppe).filter(Boolean));
const zeileZerlegen = z => { const m = z.match(/^(.*?)[\s,;]+(\d{1,3})$/); return { alias: (m ? m[1] : z).trim(), nummer: m ? m[2] : '' }; };
// Trikotnummern nach dem Anlegen über die Mitglied-ID setzen (Nummer gehört der Anwesenheit, Name der Konto-Gruppe)
async function nummernSetzen(paare) {
  if (!paare.some(x => x.nummer)) return;
  const d = await rpc('anw_t_daten', { p_gruppe: gid, p_von: '2000-01-01', p_bis: '2000-01-01' });
  for (const x of paare.filter(x => x.nummer)) {
    const sp = d.spieler.find(s => s.mitglied === x.mitglied);
    if (sp) await rpc('anw_t_spieler', { p: { id: sp.id, anzeige: sp.anzeige, nummer: x.nummer } });
  }
}

async function vNeu() {
  if (!ich.trainer) { $('#app').innerHTML = '<div class="card leer">Du siehst als Spartenleitung alle Gruppen. Zum Anlegen eigener Gruppen brauchst du die Freigabe für Handball.</div>'; return; }
  $('#app').innerHTML = '<div class="leer">lädt Gruppen & Teams …</div>';
  const frei = (await kontoGruppen()).filter(g => !belegt().has(g.id));
  $('#app').innerHTML = `<div class="card" style="max-width:620px;margin:10px auto"><h2>${ich.gruppen.length ? 'Gruppe hinzufügen' : 'Willkommen! Welche Mannschaft willst du führen?'}</h2>
    <p class="muted">Mannschaften und Spieler kommen aus <b>Gruppen &amp; Teams</b> deines Kontos – dieselben wie im Kader von trainerwerk und in anderen Tools.</p>
    ${frei.length ? `<div class="wk">Aus Gruppen &amp; Teams übernehmen</div>${frei.map(g => `<button class="gkarte" data-lg="${g.id}"><span class="ic" style="font-size:22px">👥</span>
        <span class="grow"><b>${esc(g.name)}</b><small>${g.mitglieder.length} Spieler</small></span><b>Übernehmen ›</b></button>`).join('')}` : ''}
    <div class="wk">Neue Mannschaft anlegen</div>
    <form id="f-neu"><input name="n" placeholder="z. B. mJD – männliche D-Jugend" required style="width:100%;margin-bottom:8px">
      <textarea name="t" placeholder="Spieler, einer pro Zeile, optional mit Nummer:&#10;Ben 7&#10;Luca&#10;Mats K."></textarea>
      <div class="row" style="margin-top:8px"><button class="btn pri">Anlegen</button><a class="btn" href="${GRUPPEN_URL}">Gruppen &amp; Teams verwalten ›</a></div></form>
    <p class="hinweis">Die neue Mannschaft erscheint auch unter Konto › Gruppen &amp; Teams. Danach: Trainingszeiten (☰ → Gruppe), QR-Karten für die Eltern (Spieler).</p></div>`;
  const fertig = async (neu) => { gid = neu; localStorage.setItem('anw_t_gruppe', gid); tab = 'gruppe'; await start(); };
  $('#app').querySelectorAll('[data-lg]').forEach(b => b.onclick = () => knopf(b, async () => {
    await fertig(await rpc('anw_t_gruppe', { p: { lerngruppe: b.dataset.lg, frist_std: 2, zeiten: [] } }));
    toast('Übernommen – jetzt Trainingszeiten eintragen und QR-Karten drucken');
  }));
  $('#f-neu').addEventListener('submit', e => { e.preventDefault(); knopf(e.submitter, async () => {
    const liste = e.target.t.value.split('\n').map(z => z.trim()).filter(Boolean).map(zeileZerlegen);
    const lg = await L.lerngruppeAnlegen(e.target.n.value.trim(), 'handball', liste.map(x => ({ alias: x.alias })));
    await fertig(await rpc('anw_t_gruppe', { p: { lerngruppe: lg.id, frist_std: 2, zeiten: [] } }));
    const m = [...(lg.mitglieder || [])].sort((a, b) => a.position - b.position);
    await nummernSetzen(liste.map((x, i) => ({ mitglied: m[i] && m[i].id, nummer: x.nummer })));
    await laden(); toast('Mannschaft angelegt – jetzt Trainingszeiten eintragen');
  }); });
}
// Bestehende Gruppe verknüpfen: vorhandene Konto-Gruppe wählen (Zuordnung über gleiche Namen) oder neue anlegen
async function verknuepfenAnzeigen() {
  const box = $('#verkn-wahl'), frei = (await kontoGruppen()).filter(x => !belegt().has(x.id));
  const sp = D.spieler.filter(s => s.aktiv);
  box.innerHTML = `${frei.map(x => { const n = sp.filter(s => x.mitglieder.some(m => (m.alias || '').trim().toLowerCase() === s.anzeige.trim().toLowerCase())).length;
      return `<button class="gkarte" data-vk="${x.id}"><span class="grow"><b>${esc(x.name)}</b><small>${x.mitglieder.length} Mitglieder · ${n} von ${sp.length} Spielern gleichen Namens</small></span><b>Verknüpfen ›</b></button>`; }).join('')}
    <button class="gkarte" data-vk="+"><span class="grow"><b>Als neue Gruppe „${esc(gruppe().name)}“ anlegen</b><small>${sp.length} Spieler werden übernommen</small></span><b>Anlegen ›</b></button>`;
  box.querySelectorAll('[data-vk]').forEach(b => b.onclick = () => knopf(b, async () => {
    let lg;
    if (b.dataset.vk === '+') lg = await L.lerngruppeAnlegen(gruppe().name, 'handball', []);
    else lg = frei.find(x => x.id === b.dataset.vk);
    const mit = [...(lg.mitglieder || [])], frei2 = new Set(mit.map(m => m.id)), zuordnung = [], fehlen = [];
    for (const s of sp) {
      const m = mit.find(m => frei2.has(m.id) && (m.alias || '').trim().toLowerCase() === s.anzeige.trim().toLowerCase());
      if (m) { frei2.delete(m.id); zuordnung.push({ s: s.id, m: m.id }); } else fehlen.push(s);
    }
    if (b.dataset.vk !== '+' && !confirm(`Mit „${lg.name}“ verknüpfen?\n${zuordnung.length} Spieler gleichen Namens werden zugeordnet` +
        (fehlen.length ? `, ${fehlen.length} werden dort neu eingetragen (${fehlen.map(s => s.anzeige).join(', ')})` : '') +
        (frei2.size ? `, ${frei2.size} Mitglieder kommen hier neu dazu (noch ohne Code).` : '.'))) return;
    if (fehlen.length) {
      const neu = [...await L.mitgliederHinzufuegen(lg.id, fehlen.map(s => ({ alias: s.anzeige })))].sort((a, b) => a.position - b.position);
      fehlen.forEach((s, i) => { if (neu[i]) zuordnung.push({ s: s.id, m: neu[i].id }); });
    }
    await rpc('anw_t_verknuepfen', { p_gruppe: gid, p_lerngruppe: lg.id, p_zuordnung: zuordnung });
    await start(); toast('Verknüpft mit „' + lg.name + '“');
  }));
}

// ============================================================
//  nuLiga: Spiele vorschlagen, Verlegungen melden (liest nur vorhandene Abrufdaten – kein eigener Abruf)
// ============================================================
const NL_LINK = l => (/^https:\/\/[a-z0-9.-]+\.liga\.nu\//.test(l || '') ? l : '');
const deDatum = x => (x ? K.wd(String(x).slice(0, 10)) + ' ' + String(x).slice(8, 10) + '.' + String(x).slice(5, 7) + '.' : '');
let NL = null;   // letzter Stand von anw_t_nuliga
async function nuligaLaden() {
  try { NL = await rpc('anw_t_nuliga', { p_gruppe: gid }); } catch (e) { NL = null; }
  return NL;
}
function nlZeile(x, auswahl) {
  const w = x.heim ? 'Heim gegen' : 'Auswärts bei';
  const wann = `${deDatum(x.datum)} ${esc(x.zeit || '')}`;
  if (x.status === 'neu') return `<label class="nl-z"><input type="checkbox" data-nl-neu="${esc(x.schluessel)}" ${auswahl && !x.vorhanden ? 'checked' : ''}>
      <span><b>${wann}</b> · ${w} ${esc(x.gegner || '?')}<small>${esc(x.ort || '')}</small>${x.vorhanden ? `<small style="color:#b45309">Am ${deDatum(x.datum)} gibt es schon ein Spiel – Übernehmen verbindet es (Zu-/Absagen bleiben).</small>` : ''}</span></label>`;
  const alt = x.alt ? `${deDatum(x.alt.datum)} ${esc(x.alt.zeit || '')}${x.alt.ort && x.alt.ort !== x.ort ? ' · ' + esc(x.alt.ort) : ''}` : '';
  return `<div class="nl-z warn"><span><b>${w} ${esc(x.gegner || '?')}</b>
      <small>${x.status === 'fehlt' ? `${wann} – steht nicht mehr in nuLiga (abgesetzt?)` : `bisher ${alt} → nuLiga: ${wann}${x.ort ? ' · ' + esc(x.ort) : ''}`}</small>
      <span class="row" style="margin-top:6px">${x.status === 'geaendert' ? `<button class="btn sm pri" data-nl-ok="${esc(x.schluessel)}">Übernehmen</button>` : ''}
        <button class="btn sm" data-nl-ign="${esc(x.termin)}">${x.status === 'fehlt' ? 'Verknüpfung lösen' : 'Ignorieren'}</button>
        ${x.status === 'fehlt' ? `<button class="btn sm" data-open="${esc(x.termin)}">Termin öffnen</button>` : ''}
        ${NL_LINK(NL && NL.link) ? `<a class="btn sm" href="${esc(NL.link)}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">auf nuLiga prüfen ↗</a>` : ''}</span></span></div>`;
}
async function nuligaBox(box) {
  if (!box) return;
  const d = await nuligaLaden();
  if (!d || !d.verbunden) {
    box.innerHTML = rw() ? `<div class="card"><b>Spiele aus nuLiga</b><p class="muted" style="margin:4px 0 8px">Mit nuLiga verbinden, dann stehen die Spiele hier zum Übernehmen bereit und Verlegungen werden gemeldet.</p><button class="btn sm" data-go="gruppe">Mit nuLiga verbinden ›</button></div>` : '';
    box.querySelectorAll('[data-go]').forEach(b => b.onclick = () => gehe('gruppe')); return;
  }
  const neu = d.spiele.filter(x => x.status === 'neu'), warn = d.spiele.filter(x => x.status === 'geaendert' || x.status === 'fehlt');
  const ok = d.spiele.filter(x => x.status === 'ok').length;
  const standTxt = d.stand ? new Date(d.stand).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' }) : '–';
  const linkNL = NL_LINK(d.link) ? ` <a href="${esc(d.link)}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">nuLiga-Seite ↗</a>` : '';
  if (d.daten_fehlen) {
    box.innerHTML = `<div class="card"><b>Spiele aus nuLiga · ${esc(d.team || '')}</b>
      <p class="muted" style="margin:4px 0 0">nuLiga-Daten sind gerade nicht verfügbar (Stand ${standTxt}). Übernommene Spiele bleiben unverändert; die Daten werden beim nächsten Abruf aktualisiert.${linkNL}</p></div>`;
    return;
  }
  box.innerHTML = `<div class="card" id="nl-karte"><div class="row"><b class="grow">Spiele aus nuLiga · ${esc(d.team || '')}</b>
      <span class="muted">Stand ${standTxt}</span></div>
    ${d.alt ? `<p class="hinweis" style="color:#b45309">nuLiga-Daten vom ${standTxt} – werden beim nächsten Abruf aktualisiert.${linkNL}</p>` : ''}
    ${warn.length ? `<div class="wk" style="color:#b45309">Änderungen prüfen (${warn.length})</div>${warn.map(x => nlZeile(x)).join('')}` : ''}
    ${neu.length ? `<div class="wk">Noch nicht übernommen (${neu.length})</div>${neu.map(x => nlZeile(x, true)).join('')}
       ${rw() ? '<div class="row" style="margin-top:8px"><button class="btn pri sm" id="nl-ueb">Ausgewählte als Spiele übernehmen</button><button class="btn sm" id="nl-alle">alle an/aus</button></div>' : ''}` : ''}
    ${!neu.length && !warn.length ? `<p class="muted">Alle ${ok} kommenden Spiele sind übernommen und aktuell. ✓</p>` : (ok ? `<p class="hinweis">${ok} Spiel(e) bereits übernommen und aktuell.</p>` : '')}
    <p class="hinweis">Die Daten kommen aus dem sparsamen nuLiga-Abruf (nur bei Bedarf, wenn jemand sie aufruft). Kurzfristige Verlegungen bitte auf nuLiga prüfen.</p></div>`;
  if (!rw()) box.querySelectorAll('button[data-nl-ok],button[data-nl-ign],input[data-nl-neu]').forEach(b => b.disabled = true);
  const nach = async (fn, txt) => { await knopf(null, async () => { await fn(); await laden(); toast(txt); }); };
  if ($('#nl-ueb')) $('#nl-ueb').onclick = () => {
    const sel = [...box.querySelectorAll('[data-nl-neu]:checked')].map(c => c.dataset.nlNeu);
    if (!sel.length) return toast('Nichts ausgewählt');
    nach(() => rpc('anw_t_nuliga_uebernehmen', { p_gruppe: gid, p_schluessel: sel }), sel.length + ' Spiel(e) übernommen');
  };
  if ($('#nl-alle')) $('#nl-alle').onclick = () => { const c = [...box.querySelectorAll('[data-nl-neu]')], an = !c.every(x => x.checked); c.forEach(x => x.checked = an); };
  box.querySelectorAll('[data-nl-ok]').forEach(b => b.onclick = () => nach(() => rpc('anw_t_nuliga_uebernehmen', { p_gruppe: gid, p_schluessel: [b.dataset.nlOk] }), 'Verlegung übernommen – Eltern sehen „verlegt“'));
  box.querySelectorAll('[data-nl-ign]').forEach(b => b.onclick = () => nach(() => rpc('anw_t_nuliga_ignorieren', { p_termin: b.dataset.nlIgn }), 'Gemerkt'));
}
async function nuligaStart() {
  const box = $('#nl-start'); if (!box || !gruppe() || !gruppe().nuliga_staffel) return;
  const d = await nuligaLaden(); if (!d || !d.verbunden || $('#nl-start') !== box) return;
  const warn = d.spiele.filter(x => x.status === 'geaendert' || x.status === 'fehlt'), neu = d.spiele.filter(x => x.status === 'neu');
  if (!warn.length && !(neu.length && rw())) return;
  box.innerHTML = `<div class="card" style="${warn.length ? 'background:#fff4e5;border-color:#f5c27a' : ''};cursor:pointer" id="nl-s">
    <b>${warn.length ? `⚠ nuLiga meldet ${warn.length} Änderung(en)` : `${neu.length} Spiel(e) aus nuLiga noch nicht übernommen`}</b>
    <div class="muted">${warn.length ? warn.map(x => `${x.heim ? 'vs.' : '@'} ${esc(x.gegner || '?')}`).join(', ') + ' – prüfen und bestätigen ›' : 'im Kalender ansehen und übernehmen ›'}</div></div>`;
  $('#nl-s').onclick = () => gehe('kalender');
}
async function nuligaWahl(box) {
  const g = gruppe(); if (!box) return;
  if (g.nuliga_staffel) {
    const d = await nuligaLaden();
    box.innerHTML = `<p>Verbunden mit <b>${esc(g.nuliga_team)}</b>${d && NL_LINK(d.link) ? ` · <a href="${esc(d.link)}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">nuLiga-Seite ↗</a>` : ''}.</p>
      <p class="muted">Spiele stehen unter „Kalender“ zum Übernehmen bereit; Verlegungen erscheinen dort, auf der Startseite und in trainerwerk.</p>
      ${rw() ? '<button class="btn sm del" id="nl-trennen">Verbindung trennen</button>' : ''}`;
    if ($('#nl-trennen')) $('#nl-trennen').onclick = e => knopf(e.target, async () => {
      if (!confirm('Verbindung zu nuLiga trennen? Übernommene Spiele bleiben als Termine erhalten.')) return;
      await rpc('anw_t_nuliga_setzen', { p_gruppe: gid, p_staffel: null, p_team: null }); await start(); toast('Getrennt');
    });
    return;
  }
  if (!rw()) { box.textContent = 'Nicht verbunden.'; return; }
  const wahl = [];
  try {                                                   // Mannschaft aus trainerwerk (eigene Einrichtung)
    const v = await L.speicher('trainerwerk').laden('verein', 'standard');
    if (v && v.nuligaId && v.nuligaTeam) wahl.push({ staffel: v.nuligaId, team: v.nuligaTeam, name: 'aus trainerwerk' + (v.mannschaft ? ': ' + v.mannschaft : '') });
  } catch (e) {}
  try { (await rpc('anw_t_nuliga_quellen')).forEach(q => { if (!wahl.some(w => w.staffel === q.staffel && w.team === q.team)) wahl.push({ staffel: q.staffel, team: q.team, name: q.name + (q.liga ? ' · ' + q.liga : '') }); }); } catch (e) {}
  box.innerHTML = wahl.length ? `<p class="muted">Welche nuLiga-Mannschaft gehört zu „${esc(g.name)}“? Es wird nichts zusätzlich abgerufen.</p>
      ${wahl.map((w, i) => `<button class="gkarte" data-nl="${i}"><span class="grow"><b>${esc(w.team)}</b><small>${esc(w.name)}</small></span><b>Verbinden ›</b></button>`).join('')}`
    : `<p class="muted">Keine nuLiga-Mannschaft gefunden. Trage sie zuerst in <a href="/handball/trainerwerk/einrichtung/">trainerwerk › Einrichtung</a> ein (nuLiga-Link und Teamname) – danach erscheint sie hier.</p>`;
  box.querySelectorAll('[data-nl]').forEach(b => b.onclick = () => knopf(b, async () => {
    const w = wahl[+b.dataset.nl];
    await rpc('anw_t_nuliga_setzen', { p_gruppe: gid, p_staffel: w.staffel, p_team: w.team }); await start(); toast('Mit nuLiga verbunden');
  }));
}

// ---------- Saison-Assistent: Trainingszeiten → Trainings bis Saisonende → Spiele (nuLiga oder Liste) ----------
async function saisonAssistent() {
  const g = gruppe(), zs = g.zeiten || [], heute = K.today();
  const bis = (+heute.slice(0, 4) + (+heute.slice(5, 7) >= 7 ? 1 : 0)) + '-06-30';
  const nl = g.nuliga_staffel ? await nuligaLaden() : null;
  const neu = nl && nl.verbunden ? nl.spiele.filter(x => x.status === 'neu') : [];
  const nlHinweis = nl && nl.verbunden && (nl.daten_fehlen || nl.alt) ? `<p class="hinweis" style="color:#b45309">${nl.daten_fehlen ? 'nuLiga-Daten sind gerade nicht verfügbar' : 'nuLiga-Daten vom ' + new Date(nl.stand).toLocaleDateString('de-DE')} – werden beim nächsten Abruf aktualisiert.</p>` : '';
  $('#info-in').innerHTML = `<h3>Saison einrichten · ${esc(g.name)}</h3>
    <div class="wk">1 · Trainingszeiten</div>
    <p>${zs.length ? zs.map(z => WT[z.tag] + ' ' + z.beginn + '–' + z.ende + (z.ort ? ' · ' + esc(z.ort) : '')).join('<br>') : '<span class="muted">Noch keine eingetragen.</span>'}</p>
    <button class="btn sm" id="sa-zeiten">Zeiten ${zs.length ? 'ändern' : 'eintragen'} ›</button>
    <div class="wk">2 · Trainings eintragen</div>
    ${zs.length ? `<form class="row" id="sa-serie"><label class="muted">von <input type="date" name="von" value="${heute}"></label><label class="muted">bis <input type="date" name="bis" value="${bis}"></label><button class="btn sm pri">Vorschau ›</button></form>
      <p class="hinweis">Ferien und Feiertage (Niedersachsen) werden ausgelassen, vorhandene Trainings nicht doppelt angelegt.</p>` : '<p class="muted">Erst Trainingszeiten eintragen.</p>'}
    <div class="wk">3 · Spiele</div>
    ${nlHinweis}${nl && nl.verbunden ? (neu.length ? `<p>${neu.length} Spiel(e) aus nuLiga noch nicht übernommen.</p><button class="btn sm pri" id="sa-nl">Alle ${neu.length} übernehmen</button>` : (nl.daten_fehlen ? '' : '<p class="muted">Alle Spiele aus nuLiga sind übernommen. ✓</p>'))
      : `<p class="muted">Nicht mit nuLiga verbunden – <a href="#" id="sa-verb">verbinden</a> oder Spiele hier einfügen (eine Zeile pro Spiel, z. B. aus dem nuLiga-Spielplan kopiert):</p>
         <textarea id="sa-liste" placeholder="Sa 17.01.2027 10:00 MTV Schwarmstedt – TSV Walsrode&#10;So 25.01.2027 14:30 HSG Heidmark – MTV Schwarmstedt"></textarea>
         <div class="row" style="margin-top:6px"><input id="sa-team" placeholder="Eigener Teamname (für Heim/Auswärts)" value="${esc(g.nuliga_team || '')}" class="grow"><button class="btn sm" id="sa-pruefen">Prüfen ›</button></div><div id="sa-vorschau"></div>`}
    <div class="row" style="margin-top:14px"><button class="btn" id="sa-zu">Fertig</button></div>`;
  const dlg = $('#dlg-info'); if (!dlg.open) dlg.showModal();
  $('#sa-zu').onclick = () => dlg.close();
  $('#sa-zeiten').onclick = () => { dlg.close(); gehe('gruppe'); };
  if ($('#sa-serie')) $('#sa-serie').onsubmit = e => { e.preventDefault(); dlg.close(); serieVorschau(e.target.von.value, e.target.bis.value); };
  if ($('#sa-verb')) $('#sa-verb').onclick = e => { e.preventDefault(); dlg.close(); gehe('gruppe'); };
  if ($('#sa-nl')) $('#sa-nl').onclick = e => knopf(e.target, async () => {
    await rpc('anw_t_nuliga_uebernehmen', { p_gruppe: gid, p_schluessel: neu.map(x => x.schluessel) }); await laden(); toast(neu.length + ' Spiel(e) übernommen'); saisonAssistent();
  });
  if ($('#sa-pruefen')) $('#sa-pruefen').onclick = () => {
    const team = $('#sa-team').value.trim().toLowerCase();
    const spiele = listeLesen($('#sa-liste').value, team);
    $('#sa-vorschau').innerHTML = spiele.length ? `<div style="max-height:30vh;overflow:auto;margin-top:8px">${spiele.map(x => `<div class="nl-z"><span><b>${deDatum(x.datum)} ${x.beginn || ''}</b> · ${x.heim === true ? 'Heim gegen' : x.heim === false ? 'Auswärts bei' : 'Spiel'} ${esc(x.titel || '?')}</span></div>`).join('')}</div>
      <button class="btn sm pri" id="sa-anlegen" style="margin-top:8px">${spiele.length} Spiel(e) anlegen</button>` : '<p class="hinweis warn">Keine Zeile mit Datum (TT.MM.JJJJ) gefunden.</p>';
    if ($('#sa-anlegen')) $('#sa-anlegen').onclick = e => knopf(e.target, async () => {
      await rpc('anw_t_termine', { p_gruppe: gid, p_termine: spiele.map(x => Object.assign({ art: 'spiel' }, x)) }); await laden(); toast(spiele.length + ' Spiel(e) angelegt'); dlg.close();
    });
  };
}
// Eingefügte Spielliste lesen: Datum (TT.MM.JJ[JJ]), optional Uhrzeit, Rest = „Heim – Gast“ oder Gegner
function listeLesen(text, team) {
  const out = [];
  for (const z of String(text || '').split('\n')) {
    const m = z.match(/(\d{1,2})\.(\d{1,2})\.(\d{2,4})/); if (!m) continue;
    const j = m[3].length === 2 ? '20' + m[3] : m[3], datum = `${j}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
    if (isNaN(Date.parse(datum))) continue;
    const zm = z.slice(m.index + m[0].length).match(/(\d{1,2}):(\d{2})/);
    let rest = z.slice(m.index + m[0].length).replace(/(\d{1,2}):(\d{2})\s*(Uhr)?/, '').replace(/\s+/g, ' ').trim();
    let heim = null, titel = rest;
    const teile = rest.split(/\s+[–—-]\s+|\s*\t\s*/).map(x => x.trim()).filter(Boolean);
    if (teile.length >= 2 && team) {
      if (teile[0].toLowerCase().includes(team)) { heim = true; titel = teile[1]; }
      else if (teile[1].toLowerCase().includes(team)) { heim = false; titel = teile[0]; }
    }
    out.push({ datum, beginn: zm ? zm[1].padStart(2, '0') + ':' + zm[2] : '', titel: titel.slice(0, 80), heim });
  }
  return out;
}

// ============================================================
//  Termine
// ============================================================
// Wirksamer Stand eines Spielers bei einem Termin (Modus 'anwesend': ohne Rückmeldung = dabei bzw. nach Beginn = da)
function eff(t, s) {
  const x = D.tn.get(t.id + '|' + s.id) || {}, auto = t.modus === 'anwesend';
  const a = x.a || (auto ? 'ja' : null);
  const da = x.da != null ? x.da : (auto && vorbei(t) ? a === 'ja' : null);
  return { x, a, aAuto: !x.a && auto, da, daAuto: x.da == null && da != null };
}
function zaehle(t) {
  const sp = D.spieler.filter(s => s.aktiv);
  let ja = 0, nein = 0, da = 0, erf = 0;
  for (const s of sp) { const e = eff(t, s); if (e.a === 'ja') ja++; if (e.a === 'nein') nein++; if (e.da != null) { erf++; if (e.da) da++; } }
  return { ja, nein, offen: sp.length - ja - nein, da, erf, n: sp.length };
}
function terminZeile(t) {
  const z = zaehle(t), alt = vorbei(t);
  return `<div class="card" data-open="${t.id}" style="cursor:pointer;padding:12px"><div class="term ${t.abgesagt ? 'aus' : ''}">${datumBox(t)}<div class="info">
    <div class="row" style="gap:6px">${t.art !== 'training' || t.titel ? `<span class="pill ${ARTPILL[t.art]}">${ART[t.art]}</span>` : ''}${t.abgesagt ? '<span class="pill aus">fällt aus</span>' : ''}${t.geaendert && Date.now() - Date.parse(t.geaendert) < 21 * 864e5 ? '<span class="pill warn" title="Zeit/Ort laut nuLiga geändert">verlegt</span>' : ''}${t.modus === 'anwesend' ? '<span class="pill ok" title="alle automatisch anwesend">auto ✓</span>' : ''}</div>
    <div class="titel">${esc(titel(t))}</div><div class="sub">${esc([zeit(t), t.ort].filter(Boolean).join(' · '))}</div>
    ${t.abgesagt ? '' : `<div class="zahl"><span class="j">✓ ${z.ja}</span><span class="n">✗ ${z.nein}</span>${t.modus === 'anwesend' ? '' : `<span class="o">? ${z.offen}</span>`}${alt ? `<span style="margin-left:auto" class="${z.erf ? '' : 'o'}">${z.erf ? `da ${z.da}/${z.n}` : 'Anwesenheit offen'}</span>` : ''}</div>`}
  </div></div></div>`;
}
function vTermine() {
  const heute = K.today();
  const kommend = D.termine.filter(t => !vorbei(t) || t.datum === heute);
  const alt = D.termine.filter(t => vorbei(t) && t.datum !== heute).reverse();
  const offenAnw = alt.filter(t => !t.abgesagt && zaehle(t).erf === 0 && t.datum >= plusTage(heute, -21));
  let h = rw() ? `<div class="row" style="margin-bottom:12px"><button class="btn pri" data-neu="training">+ Training</button><button class="btn pri" data-neu="spiel">+ Spiel</button><button class="btn" data-neu="sonstiges">+ Termin</button></div>` : '';
  if (rw() && offenAnw.length) h += `<div class="card" style="background:#fff4e5;border-color:#f5c27a"><b>Anwesenheit nachtragen</b><div class="muted">${offenAnw.length} Termin(e) der letzten 3 Wochen ohne Anwesenheit:</div>
    <div class="row" style="margin-top:6px">${offenAnw.slice(0, 6).map(t => `<button class="btn sm" data-open="${t.id}">${kurz(t.datum)} ${ART[t.art]}</button>`).join('')}</div></div>`;
  h += kommend.length ? kommend.slice(0, 40).map(terminZeile).join('') : '<div class="card leer">Keine kommenden Termine. Trainings am schnellsten über „Kalender“ → „Regelmäßige Trainings eintragen“.</div>';
  h += `<div class="row" style="justify-content:center;margin:8px 0"><button class="btn sm" id="b-alt">${zeigVergangen ? 'Vergangene ausblenden' : `Vergangene Termine (${alt.length})`}</button></div>`;
  if (zeigVergangen) h += alt.map(terminZeile).join('');
  $('#app').innerHTML = h;
  $('#b-alt').onclick = () => { zeigVergangen = !zeigVergangen; vTermine(); };
}
$('#app').addEventListener('click', e => {
  const o = e.target.closest('[data-open]'); if (o) { terminDetail(o.dataset.open); return; }
  const n = e.target.closest('[data-neu]'); if (n) { terminForm(null, n.dataset.neu); return; }
  if (e.target.closest('[data-pdf]')) monatsDialog();
});

// ============================================================
//  Start: Heute / nächster Termin / Offenes
// ============================================================
function vStart() {
  const g = gruppe(), heute = K.today(), n = jetzt();
  const kommend = D.termine.filter(t => !t.abgesagt && (new Date(t.beginnt) > n || t.datum === heute));
  const naechster = kommend[0], danach = kommend.slice(1, 4);
  const offenAnw = rw() ? D.termine.filter(t => !t.abgesagt && vorbei(t) && t.datum !== heute && t.datum >= plusTage(heute, -21) && t.modus !== 'anwesend' && zaehle(t).erf === 0) : [];
  const nieAng = D.spieler.filter(s => s.aktiv && !s.zuletzt).length;
  let h = '';
  if (naechster) {
    const z = zaehle(naechster), sp = D.spieler.filter(s => s.aktiv);
    const absagen = sp.filter(s => eff(naechster, s).a === 'nein').map(s => s.anzeige);
    const offen = naechster.modus === 'anwesend' ? [] : sp.filter(s => !eff(naechster, s).a).map(s => s.anzeige);
    h += `<div class="card start-k"><div class="muted" style="font-weight:700;margin-bottom:6px">${naechster.datum === heute ? 'Heute' : 'Nächster Termin'}</div>
      <div class="term" data-open="${naechster.id}" style="cursor:pointer">${datumBox(naechster)}<div class="info">
        <div class="titel">${esc(titel(naechster))}</div><div class="sub">${esc([zeit(naechster), naechster.ort].filter(Boolean).join(' · '))}</div>
        <div class="zahl" style="font-size:16px"><span class="j">✓ ${z.ja}</span><span class="n">✗ ${z.nein}</span>${naechster.modus === 'anwesend' ? '<span class="pill ok">auto ✓</span>' : `<span class="o">? ${z.offen}</span>`}</div></div></div>
      ${absagen.length ? `<div class="hinweis" style="font-size:13px">Abgesagt: ${esc(absagen.join(', '))}</div>` : ''}
      ${offen.length ? `<div class="hinweis" style="font-size:13px">Ohne Rückmeldung: ${esc(offen.join(', '))}</div>` : ''}
      <div class="row" style="margin-top:10px"><button class="btn pri sm" data-open="${naechster.id}">${naechster.datum === heute && rw() ? 'Anwesenheit / Details' : 'Details'}</button>
        ${rw() && offen.length ? `<button class="btn sm" id="s-erinn">Erinnerung teilen</button>` : ''}</div></div>`;
    if (rw() && offen.length) setTimeout(() => { const b = $('#s-erinn'); if (b) b.onclick = () => teilen(`${A.verein.kurz} ${g.name}: ${ART[naechster.art]} ${K.wd(naechster.datum)} ${naechster.datum.slice(8, 10)}.${naechster.datum.slice(5, 7)}.${naechster.beginn ? ' um ' + (naechster.treffpunkt || naechster.beginn) + ' Uhr' : ''}\nNoch keine Rückmeldung: ${offen.join(', ')}\nBitte kurz zu- oder absagen: ${ELTERN_URL}`); });
  } else h += `<div class="card leer">Keine kommenden Termine.${rw() ? ' Trainings anlegen über „Kalender“.' : ''}</div>`;
  h += '<div id="nl-start"></div>';
  if (offenAnw.length) h += `<div class="card" style="background:#fff4e5;border-color:#f5c27a"><b>Anwesenheit nachtragen</b>
    <div class="row" style="margin-top:6px">${offenAnw.slice(0, 8).map(t => `<button class="btn sm" data-open="${t.id}">${kurz(t.datum)} ${ART[t.art]}</button>`).join('')}</div></div>`;
  if (rw()) h += `<div class="schnell" style="margin-bottom:12px">
      <button data-neu="training"><span>＋</span>Training</button><button data-neu="spiel"><span>🤾</span>Spiel</button>
      <button data-s="kalender"><span>📅</span>Trainings planen</button><button data-s="pdf"><span>📄</span>Monatsliste</button></div>`;
  if (danach.length) h += `<div class="wk">Danach</div>` + danach.map(terminZeile).join('');
  if (rw() && nieAng) h += `<div class="card" data-s="spieler" style="cursor:pointer"><b>${nieAng} Familie(n) noch nicht angemeldet</b><div class="muted">QR-Karten unter „Spieler“ drucken oder Links teilen ›</div></div>`;
  if (!D.spieler.length && rw()) h += `<div class="card" data-s="spieler" style="cursor:pointer;border:2px dashed var(--red)"><b>Erste Schritte</b><div class="muted">1. ☰ → Gruppe: Trainingszeiten + Modus · 2. Spieler anlegen + QR-Karten · 3. Kalender: Trainings eintragen ›</div></div>`;
  $('#app').innerHTML = h;
  $('#app').querySelectorAll('[data-s]').forEach(b => b.onclick = () => b.dataset.s === 'pdf' ? monatsDialog() : gehe(b.dataset.s));
  nuligaStart();
}

// ---------- Termin-Detail: Zu-/Absagen + Anwesenheit ----------
function terminDetail(tid) {
  const t = D.termine.find(x => x.id === tid); if (!t) return;
  const z = zaehle(t), alt = vorbei(t), schreib = rw();
  const sp = D.spieler.filter(s => s.aktiv || D.tn.has(t.id + '|' + s.id));
  const autoM = t.modus === 'anwesend';
  const seg = (s, e) => `<div class="seg" data-s="${s.id}" data-k="a">
      <button class="j ${e.a === 'ja' ? 'on' : ''} ${e.aAuto ? 'auto' : ''}" data-v="ja" ${schreib ? '' : 'disabled'} title="zugesagt">✓</button>
      <button class="n ${e.a === 'nein' ? 'on' : ''}" data-v="nein" ${schreib ? '' : 'disabled'} title="abgesagt">✗</button>
      <button class="o ${!e.x.a ? 'on' : ''}" data-v="" ${schreib ? '' : 'disabled'} title="${autoM ? 'automatisch (dabei)' : 'keine Rückmeldung'}">${autoM ? 'auto' : '?'}</button></div>`;
  const segDa = (s, e) => `<div class="seg" data-s="${s.id}" data-k="da">
      <button class="j ${e.da === true ? 'on' : ''} ${e.daAuto ? 'auto' : ''}" data-v="true" ${schreib ? '' : 'disabled'} title="war da">da</button>
      <button class="n ${e.da === false ? 'on' : ''} ${e.daAuto ? 'auto' : ''}" data-v="false" ${schreib ? '' : 'disabled'} title="fehlte">fehlt</button></div>`;
  const zeilen = sp.map(s => {
    const e = eff(t, s), x = e.x.a || e.x.n ? e.x : null;
    const nt = x && (x.a === 'nein' || x.n) ? [x.g ? GRUENDE[x.g] : '', x.spaet && x.a === 'nein' ? 'kurzfristig' : '', x.n ? '„' + x.n + '“' : '', x.von === 'trainer' ? 'vom Trainer' : ''].filter(Boolean).join(' · ') : '';
    return `<tr><td class="nm">${s.nummer ? `<span class="muted">${esc(s.nummer)}</span> ` : ''}<b>${esc(s.anzeige)}</b>${s.aktiv ? '' : ' <span class="muted">(inaktiv)</span>'}${nt ? `<span class="nt">${esc(nt)}</span>` : ''}</td>
      <td>${seg(s, e)}</td>${alt || t.datum === K.today() ? `<td>${segDa(s, e)}</td>` : ''}</tr>`;
  }).join('');
  const offen = autoM ? [] : sp.filter(s => s.aktiv && !eff(t, s).a).map(s => s.anzeige);
  $('#termin-in').innerHTML = `<div class="term ${t.abgesagt ? 'aus' : ''}">${datumBox(t)}<div class="info">
      <div class="row" style="gap:6px">${t.art !== 'training' || t.titel ? `<span class="pill ${ARTPILL[t.art]}">${ART[t.art]}</span>` : ''}${t.abgesagt ? '<span class="pill aus">fällt aus</span>' : ''}${t.geaendert && Date.now() - Date.parse(t.geaendert) < 21 * 864e5 ? '<span class="pill warn" title="Zeit/Ort laut nuLiga geändert">verlegt</span>' : ''}</div>
      <div class="titel">${esc(titel(t))}</div><div class="sub">${esc([zeit(t), t.ort].filter(Boolean).join(' · '))}</div>
      ${t.notiz ? `<div class="sub">📝 ${esc(t.notiz)}</div>` : ''}
      <div class="zahl"><span class="j">✓ ${z.ja}</span><span class="n">✗ ${z.nein}</span><span class="o">? ${z.offen}</span>${z.erf ? `<span>da ${z.da}/${z.n}</span>` : ''}</div>
      <div class="hinweis">${autoM ? '🟢 alle automatisch anwesend, Eltern sagen ab' : '⚪ alle abwesend, Eltern sagen zu'}${t.modus_eigen ? ' (nur dieser Termin)' : ' (Gruppenstandard)'}</div>
      <div class="hinweis">Rückmeldefrist: ${esc(kurz(K.iso(new Date(t.frist))))} ${new Date(t.frist).toTimeString().slice(0, 5)} Uhr</div></div></div>
    ${schreib ? `<div class="row" style="margin:12px 0"><button class="btn sm" id="d-edit">Bearbeiten</button><button class="btn sm" id="d-aus">${t.abgesagt ? 'Findet doch statt' : 'Fällt aus'}</button>
      ${!t.abgesagt && !alt && offen.length ? '<button class="btn sm" id="d-erinn">Erinnerung teilen</button>' : ''}
      ${(alt || t.datum === K.today()) && !t.abgesagt && !autoM ? '<button class="btn sm pri" id="d-alle">Zusagen → da</button>' : ''}
      <button class="btn sm del" id="d-del">Löschen</button></div>` : ''}
    <table class="tl">${zeilen || '<tr><td class="muted">Noch keine Spieler in der Gruppe.</td></tr>'}</table>
    ${(alt || t.datum === K.today()) ? '<p class="hinweis">„da/fehlt“ = tatsächliche Anwesenheit (für die Statistik).</p>' : ''}
    <div class="row" style="margin-top:12px"><button class="btn" id="d-zu">Schließen</button></div>`;
  const dlg = $('#dlg-termin'); if (!dlg.open) dlg.showModal();
  $('#d-zu').onclick = () => dlg.close();
  if (!schreib) return;
  $('#d-edit').onclick = () => { dlg.close(); terminForm(t); };
  $('#d-aus').onclick = e => knopf(e.target, async () => {
    if (!t.abgesagt && !confirm('Termin als „fällt aus“ markieren? Die Eltern sehen das sofort.')) return;
    await rpc('anw_t_termine', { p_gruppe: gid, p_termine: [Object.assign({}, t, { abgesagt: !t.abgesagt, modus: t.modus_eigen || '' })] }); await laden(); terminDetail(tid);
  });
  $('#d-del').onclick = e => knopf(e.target, async () => {
    if (!confirm('Termin mit allen Zu-/Absagen endgültig löschen? (Tipp: „Fällt aus“ behält die Rückmeldungen.)')) return;
    await rpc('anw_t_termine_loeschen', { p_ids: [tid] }); dlg.close(); await laden(); toast('Gelöscht');
  });
  if ($('#d-alle')) $('#d-alle').onclick = e => knopf(e.target, async () => {
    const ein = sp.filter(s => s.aktiv).map(s => { const x = eff(t, s); return x.a === 'ja' ? { s: s.id, da: true } : x.a === 'nein' ? { s: s.id, da: false } : null; }).filter(Boolean);
    await rpc('anw_t_teilnahme', { p_termin: tid, p_eintraege: ein }); await laden(); terminDetail(tid); toast('Übernommen – Abweichungen einfach antippen');
  });
  if ($('#d-erinn')) $('#d-erinn').onclick = () => teilen(`${A.verein.kurz} ${gruppe().name}: ${ART[t.art]} ${K.wd(t.datum)} ${t.datum.slice(8, 10)}.${t.datum.slice(5, 7)}.${t.beginn ? ' um ' + (t.treffpunkt || t.beginn) + ' Uhr' : ''}\nNoch keine Rückmeldung: ${offen.join(', ')}\nBitte kurz zu- oder absagen: ${ELTERN_URL}`);
  $('#termin-in').querySelectorAll('.seg').forEach(sg => sg.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    const sid = sg.dataset.s, k = sg.dataset.k, x = D.tn.get(t.id + '|' + sid) || {};
    let ein;
    if (k === 'a') ein = { s: sid, a: b.dataset.v || null };
    else { const v = b.dataset.v === 'true'; ein = { s: sid, da: x.da === v ? null : v }; }
    await knopf(null, async () => { await rpc('anw_t_teilnahme', { p_termin: tid, p_eintraege: [ein] }); await laden(); terminDetail(tid); });
  }));
}

function teilen(text) {
  if (navigator.share) navigator.share({ text }).catch(() => {});
  else navigator.clipboard.writeText(text).then(() => toast('Text kopiert – z. B. in die WhatsApp-Gruppe einfügen'), () => prompt('Text kopieren:', text));
}

// ---------- Termin anlegen/bearbeiten ----------
function zeitFuer(datum) {
  const wt = ((K.parse(datum).getDay() + 6) % 7) + 1;
  return (gruppe().zeiten || []).find(z => +z.tag === wt) || null;
}
function terminForm(t, art) {
  const neu = !t;
  t = t || { art: art || 'training', datum: K.today(), beginn: '', ende: '', treffpunkt: '', ort: '', titel: '', heim: null, notiz: '' };
  if (neu && t.art === 'training') { const z = zeitFuer(t.datum) || (gruppe().zeiten || [])[0]; if (z) Object.assign(t, { beginn: z.beginn, ende: z.ende, ort: z.ort || '' }); }
  const f = $('#f-termin');
  f.innerHTML = `<h3>${neu ? 'Neuer Termin' : 'Termin bearbeiten'}</h3>
    <label>Art<select name="art">${Object.entries(ART).map(([k, v]) => `<option value="${k}" ${t.art === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
    <div class="row"><label class="grow">Datum<input type="date" name="datum" value="${t.datum}" required></label></div>
    <div class="row"><label class="grow" data-nur="spiel">Treffpunkt<input type="time" name="treffpunkt" value="${t.treffpunkt || ''}"></label>
      <label class="grow"><span data-txt="beginn">${t.art === 'spiel' ? 'Anwurf' : 'Beginn'}</span><input type="time" name="beginn" value="${t.beginn || ''}"></label>
      <label class="grow">Ende<input type="time" name="ende" value="${t.ende || ''}"></label></div>
    <label><span data-txt="titel">${t.art === 'spiel' ? 'Gegner' : 'Titel (optional)'}</span><input name="titel" value="${esc(t.titel || '')}" maxlength="80"></label>
    <label data-nur="spiel">Heim / Auswärts<select name="heim"><option value="">–</option><option value="true" ${t.heim === true ? 'selected' : ''}>Heim</option><option value="false" ${t.heim === false ? 'selected' : ''}>Auswärts</option></select></label>
    <label>Ort / Halle<input name="ort" value="${esc(t.ort || '')}" maxlength="120"></label>
    <label>Anwesenheit<select name="modus"><option value="">Gruppenstandard (${gruppe().modus === 'anwesend' ? 'alle anwesend' : 'alle abwesend'})</option>${Object.entries(MODI).map(([k, v]) => `<option value="${k}" ${t.modus_eigen === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
    <label>Hinweis für Eltern (optional)<input name="notiz" value="${esc(t.notiz || '')}" maxlength="200" placeholder="z. B. Fahrer gesucht, Trikots mitbringen"></label>
    ${neu ? '<label data-nur="spiel,sonstiges">Wiederholen<select name="wdh"><option value="0">nein</option><option value="1">jede Woche, 4×</option><option value="2">jede Woche, 8×</option></select></label>' : ''}
    <div class="row"><button class="btn pri" value="ok">Speichern</button><button class="btn" value="x" formnovalidate>Abbrechen</button></div>`;
  const sicht = () => {
    const a = f.art.value;
    f.querySelectorAll('[data-nur]').forEach(el => el.hidden = !el.dataset.nur.split(',').includes(a));
    f.querySelector('[data-txt=beginn]').textContent = a === 'spiel' ? 'Anwurf' : 'Beginn';
    f.querySelector('[data-txt=titel]').textContent = a === 'spiel' ? 'Gegner' : 'Titel (optional)';
  };
  sicht(); f.art.onchange = sicht;
  f.datum.onchange = () => { if (neu && f.art.value === 'training') { const z = zeitFuer(f.datum.value); if (z) { f.beginn.value = z.beginn; f.ende.value = z.ende; f.ort.value = z.ort || f.ort.value; } } };
  const dlg = $('#dlg-form');
  dlg.onclose = () => {
    if (dlg.returnValue !== 'ok') return;
    const a = f.art.value, basis = { id: neu ? null : t.id, art: a, datum: f.datum.value, beginn: f.beginn.value, ende: f.ende.value,
      treffpunkt: a === 'spiel' ? f.treffpunkt.value : '', titel: f.titel.value, heim: a === 'spiel' && f.heim.value ? f.heim.value === 'true' : null,
      ort: f.ort.value, notiz: f.notiz.value, abgesagt: neu ? false : t.abgesagt, modus: f.modus.value };
    const liste = [basis], wdh = neu && a !== 'training' ? +(f.wdh ? f.wdh.value : 0) * 4 : 0;
    for (let i = 1; i < wdh; i++) liste.push(Object.assign({}, basis, { datum: plusTage(basis.datum, 7 * i) }));
    knopf(null, async () => { await rpc('anw_t_termine', { p_gruppe: gid, p_termine: liste }); await laden(); toast(liste.length > 1 ? liste.length + ' Termine gespeichert' : 'Gespeichert'); });
  };
  dlg.returnValue = ''; dlg.showModal();
}

// ============================================================
//  Kalender (Mehrfachauswahl wie in der Abrechnung)
// ============================================================
function vKalender() {
  if (!kalStart) { const d = new Date(); kalStart = new Date(d.getFullYear(), d.getMonth(), 1); }
  const tage = {};
  for (const t of D.termine) {
    const cls = t.abgesagt ? 'aus' : t.art === 'spiel' ? 'sp' : 'tr';
    if (tage[t.datum]) tage[t.datum].cls += ' mehr'; else tage[t.datum] = { cls, title: ART[t.art] + ' ' + (t.beginn || '') };
  }
  let h = `<div class="card"><div class="row" style="margin-bottom:10px"><button class="btn sm" data-k="-3">‹</button><div class="grow" style="text-align:center;font-weight:700">${MON[kalStart.getMonth()]} – ${MON[(kalStart.getMonth() + 2) % 12]} ${new Date(kalStart.getFullYear(), kalStart.getMonth() + 2, 1).getFullYear()}</div><button class="btn sm" data-k="3">›</button></div><div class="months">`;
  for (let i = 0; i < 3; i++) { const x = new Date(kalStart.getFullYear(), kalStart.getMonth() + i, 1); h += monat(x.getFullYear(), x.getMonth(), tage, { sel: auswahl }); }
  h += `</div><div class="legend"><span><i style="border:2px solid var(--red)"></i>Training</span><span><i style="background:var(--dark)"></i>Spiel/Termin</span><span><i style="background:#eee"></i>fällt aus</span><span><i style="background:repeating-linear-gradient(135deg,#ddd 0 3px,#f8f8f8 3px 6px)"></i>Ferien/Feiertag</span><span><i style="box-shadow:0 0 0 2px #2563eb inset"></i>ausgewählt</span></div>
    <p class="hinweis">${rw() ? 'Freie Tage antippen = auswählen (mehrere möglich), dann unten „Training anlegen“. Tage mit Termin öffnen den Termin.' : 'Tage mit Termin antippen zum Öffnen.'}</p></div>`;
  if (rw()) h += `<div class="card"><b>Regelmäßige Trainings eintragen</b><div class="muted">${(gruppe().zeiten || []).length ? (gruppe().zeiten.map(z => WT[z.tag] + ' ' + z.beginn + '–' + z.ende).join(', ') + ' · Ferien und Feiertage (Niedersachsen) werden ausgelassen, vorhandene Trainings nicht doppelt angelegt.') : 'Zuerst unter „Gruppe“ die Trainingszeiten eintragen.'}</div>
    ${(gruppe().zeiten || []).length ? `<form class="row" id="f-serie" style="margin-top:8px"><label class="muted">von <input type="date" name="von" value="${K.today()}"></label><label class="muted">bis <input type="date" name="bis" value="${(+K.today().slice(0, 4) + (+K.today().slice(5, 7) >= 7 ? 1 : 0)) + '-06-30'}"></label><button class="btn pri">Vorschau</button></form>` : ''}</div>`;
  h += '<div id="nl-box"></div>';
  if (auswahl.size) {
    const zs = gruppe().zeiten || [];
    h += `<div class="selbar"><b>${auswahl.size} Tag(e)</b><select id="sel-zeit">${zs.map((z, i) => `<option value="${i}">${z.beginn}–${z.ende}${z.ort ? ' · ' + esc(z.ort) : ''}</option>`).join('')}<option value="x">andere Zeit …</option></select>
      <button class="btn sm pri" id="b-sel-ok">Training anlegen</button><button class="btn sm" id="b-sel-x">Auswahl leeren</button></div>`;
  }
  $('#app').innerHTML = h;
  $('#app').querySelectorAll('[data-k]').forEach(b => b.onclick = () => { kalStart = new Date(kalStart.getFullYear(), kalStart.getMonth() + +b.dataset.k, 1); vKalender(); });
  $('#app').querySelectorAll('[data-tag]').forEach(b => b.onclick = () => {
    const s = b.dataset.tag, ts = D.termine.filter(t => t.datum === s);
    if (ts.length === 1) return terminDetail(ts[0].id);
    if (ts.length > 1) return tagWahl(s, ts);
    if (!rw()) return;
    auswahl.has(s) ? auswahl.delete(s) : auswahl.add(s); vKalender();
  });
  if ($('#b-sel-x')) $('#b-sel-x').onclick = () => { auswahl.clear(); vKalender(); };
  if ($('#b-sel-ok')) $('#b-sel-ok').onclick = e => knopf(e.target, async () => {
    let z = (gruppe().zeiten || [])[+$('#sel-zeit').value];
    if (!z) {
      const b = prompt('Beginn (HH:MM)', '18:30'); if (!b) return; const en = prompt('Ende (HH:MM)', '20:00'); if (!en) return;
      z = { beginn: b, ende: en, ort: (gruppe().zeiten[0] || {}).ort || '' };
    }
    const liste = [...auswahl].sort().map(d => ({ art: 'training', datum: d, beginn: z.beginn, ende: z.ende, ort: z.ort || '' }));
    await rpc('anw_t_termine', { p_gruppe: gid, p_termine: liste }); auswahl.clear(); await laden(); toast(liste.length + ' Training(s) angelegt');
  });
  if ($('#f-serie')) $('#f-serie').onsubmit = e => { e.preventDefault(); serieVorschau(e.target.von.value, e.target.bis.value); };
  nuligaBox($('#nl-box'));
}
function tagWahl(s, ts) {
  $('#info-in').innerHTML = `<h3>${kurz(s)}</h3>${ts.map(t => `<button class="btn" style="width:100%;margin-bottom:6px;text-align:left" data-w="${t.id}">${ART[t.art]} · ${esc(titel(t))} ${t.beginn || ''}</button>`).join('')}<button class="btn" id="b-zu2">Schließen</button>`;
  $('#dlg-info').showModal();
  $('#info-in').querySelectorAll('[data-w]').forEach(b => b.onclick = () => { $('#dlg-info').close(); terminDetail(b.dataset.w); });
  $('#b-zu2').onclick = () => $('#dlg-info').close();
}
function serieVorschau(von, bis) {
  const zs = gruppe().zeiten || [], liste = [], frei = [];
  if (!von || !bis || bis < von) return toast('Zeitraum prüfen');
  const vorhanden = new Set(D.termine.filter(t => t.art === 'training').map(t => t.datum + '|' + (t.beginn || '')));
  for (let d = von; d <= bis; d = plusTage(d, 1)) {
    const wt = ((K.parse(d).getDay() + 6) % 7) + 1;
    for (const z of zs.filter(z => +z.tag === wt)) {
      if (K.frei(d)) { frei.push(d); continue; }
      if (vorhanden.has(d + '|' + z.beginn)) continue;
      if (d === K.today() && z.beginn && new Date(d + 'T' + z.beginn) < new Date()) continue;
      liste.push({ art: 'training', datum: d, beginn: z.beginn, ende: z.ende, ort: z.ort || '' });
    }
  }
  $('#info-in').innerHTML = `<h3>${liste.length} Trainings anlegen?</h3>
    <p class="muted">${kurz(von)} bis ${kurz(bis)} · ${frei.length} Termine fallen auf Ferien/Feiertage und werden ausgelassen.</p>
    <div style="max-height:40vh;overflow:auto;font-size:13px;columns:2">${liste.map(t => `<div>${kurz(t.datum)} ${t.beginn}</div>`).join('') || '<div class="muted">Nichts Neues anzulegen.</div>'}</div>
    <div class="row" style="margin-top:12px">${liste.length ? '<button class="btn pri" id="b-serie-ok">Anlegen</button>' : ''}<button class="btn" id="b-serie-x">Abbrechen</button></div>`;
  $('#dlg-info').showModal();
  $('#b-serie-x').onclick = () => $('#dlg-info').close();
  if ($('#b-serie-ok')) $('#b-serie-ok').onclick = e => knopf(e.target, async () => {
    for (let i = 0; i < liste.length; i += 100) await rpc('anw_t_termine', { p_gruppe: gid, p_termine: liste.slice(i, i + 100) });
    $('#dlg-info').close(); await laden(); toast(liste.length + ' Trainings angelegt');
  });
}

// ============================================================
//  Spieler + Codes/QR
// ============================================================
function vSpieler() {
  const sp = D.spieler;
  let h = '';
  if (neueCodes && neueCodes.length) {
    h += `<div class="card codebox"><b>Neue Zugänge (${neueCodes.length})</b><p class="muted" style="margin:4px 0 8px">Die Codes werden nur jetzt angezeigt (gespeichert ist nur eine Prüfsumme). Jetzt drucken oder teilen – geht ein Code verloren: „Neuer Code“.</p>
      <table class="list">${neueCodes.map((c, i) => `<tr><td><b>${esc(c.anzeige)}</b></td><td class="c"><span class="c">${c.code}</span></td><td class="r"><button class="btn sm" data-teil="${i}">Teilen</button></td></tr>`).join('')}</table>
      <div class="row" style="margin-top:10px"><button class="btn pri" id="b-druck">QR-Karten drucken</button><button class="btn" id="b-codes-x">Fertig</button></div></div>`;
  }
  const lg = D.lerngruppe;
  if (lg) h += `<div class="card" style="border-left:4px solid var(--lk-haupt,var(--red))"><b>👥 ${esc(lg.name)}</b> <span class="muted">aus Gruppen &amp; Teams</span>
    <p class="muted" style="margin:4px 0 8px">Namen und Spielerliste kommen aus deinem Konto und gelten auch in anderen Tools (z. B. Kader). Neue Spieler hier eintragen oder unter Gruppen &amp; Teams.</p>
    ${istTrainer() ? `<a class="btn sm" href="${GRUPPEN_URL}">Gruppen &amp; Teams öffnen ›</a>` : `<b>${NUR_TRAINER}</b>`}</div>`;
  else if (rw() && istTrainer()) h += `<div class="card" style="background:#fff4e5;border-color:#f5c27a"><b>Noch nicht mit Gruppen &amp; Teams verknüpft</b>
    <p class="muted" style="margin:4px 0 8px">Diese Gruppe hat eigene Spieler. Verknüpfe sie mit deinem Konto, dann nutzen Kader, Anwesenheit und andere Tools dieselbe Mannschaft.</p>
    <button class="btn sm pri" data-go="gruppe">Jetzt verknüpfen ›</button></div>`;
  if (rw() && (!lg || istTrainer())) h += `<div class="card"><b>Spieler hinzufügen</b><p class="muted" style="margin:2px 0 8px">Ein Spieler pro Zeile, optional mit Trikotnummer: <i>Ben 7</i>. Nur Vorname bzw. Spitzname – so sehen ihn auch die anderen Eltern.</p>
    <form id="f-sp"><textarea name="t" placeholder="Ben 7&#10;Luca&#10;Mats K."></textarea><div class="row" style="margin-top:8px"><button class="btn pri">Anlegen + Codes erzeugen</button></div></form></div>`;
  const aktiv = sp.filter(s => s.aktiv), nie = aktiv.filter(s => !s.zuletzt), ohneCode = aktiv.filter(s => !s.code);
  h += `<div class="card"><div class="row" style="margin-bottom:6px"><b class="grow">${aktiv.length} aktive Spieler</b>${rw() && aktiv.length ? `<button class="btn sm" id="b-alle-qr">QR-Karten für alle</button>${ohneCode.length ? `<button class="btn sm pri" id="b-ohne-qr">Codes für neue Spieler (${ohneCode.length})</button>` : ''}${nie.length && nie.length < aktiv.length ? `<button class="btn sm" id="b-nie-qr">nur noch nicht angemeldete (${nie.length})</button>` : ''}` : ''}</div>
    <table class="list"><tr><th>Nr</th><th>Name</th><th>Eltern angemeldet</th><th></th></tr>
    ${sp.map(s => `<tr style="${s.aktiv ? '' : 'opacity:.5'}"><td>${esc(s.nummer || '')}</td><td><b>${esc(s.anzeige)}</b>${s.aktiv ? '' : ' (inaktiv)'}</td>
      <td>${s.zuletzt ? '<span class="pill ok">✓ ' + dm(s.zuletzt) + '</span>' : s.code ? '<span class="pill warn">noch nicht</span>' : '<span class="pill no">kein Code</span>'}</td>
      <td class="r">${rw() ? `<button class="btn sm" data-sp="code" data-id="${s.id}">Neuer Code</button> <button class="btn sm" data-sp="edit" data-id="${s.id}">…</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">Noch keine Spieler.</td></tr>'}</table></div>`;
  $('#app').innerHTML = h;
  if ($('#f-sp')) $('#f-sp').onsubmit = e => { e.preventDefault(); knopf(e.submitter, async () => {
    const zeilen = e.target.t.value.split('\n').map(z => z.trim()).filter(Boolean); if (!zeilen.length) return;
    const neu = [];
    if (lg) {                                           // verknüpft: in der Konto-Gruppe anlegen, dann Codes erzeugen
      const liste = zeilen.map(zeileZerlegen);
      const m = [...await L.mitgliederHinzufuegen(lg.id, liste.map(x => ({ alias: x.alias })))].sort((a, b) => a.position - b.position);
      await nummernSetzen(liste.map((x, i) => ({ mitglied: m[i] && m[i].id, nummer: x.nummer })));
      const d = await rpc('anw_t_daten', { p_gruppe: gid, p_von: '2000-01-01', p_bis: '2000-01-01' });
      const ids = d.spieler.filter(s => m.some(x => x.id === s.mitglied)).map(s => s.id);
      const r = ids.length ? await rpc('anw_t_neue_codes', { p_ids: ids }) : [];
      r.forEach(x => neu.push({ id: x.id, anzeige: (d.spieler.find(s => s.id === x.id) || {}).anzeige, code: x.code }));
    } else for (const z of zeilen) {
      const x = zeileZerlegen(z);
      const r = await rpc('anw_t_spieler', { p: { gruppe: gid, anzeige: x.alias, nummer: x.nummer } });
      neu.push({ id: r.id, anzeige: x.alias, code: r.code });
    }
    neueCodes = neu; await laden(); toast(neu.length + ' Spieler angelegt');
  }); };
  if ($('#b-codes-x')) $('#b-codes-x').onclick = () => { if (confirm('Codes gedruckt bzw. weitergegeben? Danach sind sie nicht mehr sichtbar.')) { neueCodes = null; vSpieler(); } };
  if ($('#b-druck')) $('#b-druck').onclick = () => drucken(neueCodes);
  $('#app').querySelectorAll('[data-teil]').forEach(b => b.onclick = () => {
    const c = neueCodes[+b.dataset.teil];
    teilen(`Hallo! Hier ist der Zugang für ${c.anzeige} zur Anwesenheit (${A.verein.kurz} ${gruppe().name}):\n${ELTERN_URL}?code=${c.code}\n\nLink einmal öffnen, das Handy merkt sich den Zugang. Dort sagt ihr zu Training und Spielen zu oder ab. Code: ${c.code}`);
  });
  const massen = async (liste, b) => {
    if (!confirm(`Für ${liste.length} Spieler neue Codes erzeugen und QR-Karten drucken?\nDie alten Codes dieser Spieler gelten danach nicht mehr (Eltern müssen den neuen QR-Code einmal scannen).`)) return;
    await knopf(b, async () => {
      const r = await rpc('anw_t_neue_codes', { p_ids: liste.map(s => s.id) }), m = new Map(r.map(x => [x.id, x.code]));
      neueCodes = liste.map(s => ({ id: s.id, anzeige: s.anzeige, code: m.get(s.id) })); vSpieler(); drucken(neueCodes);
    });
  };
  if ($('#b-alle-qr')) $('#b-alle-qr').onclick = e => massen(aktiv, e.target);
  if ($('#b-nie-qr')) $('#b-nie-qr').onclick = e => massen(nie, e.target);
  if ($('#b-ohne-qr')) $('#b-ohne-qr').onclick = e => knopf(e.target, async () => {
    const r = await rpc('anw_t_neue_codes', { p_ids: ohneCode.map(s => s.id) }), m = new Map(r.map(x => [x.id, x.code]));
    neueCodes = ohneCode.map(s => ({ id: s.id, anzeige: s.anzeige, code: m.get(s.id) })); vSpieler();
  });
  $('#app').querySelectorAll('[data-go]').forEach(b => b.onclick = () => gehe(b.dataset.go));
  $('#app').querySelectorAll('[data-sp]').forEach(b => b.onclick = () => spielerAktion(b.dataset.sp, sp.find(s => s.id === b.dataset.id), b));
}
async function spielerAktion(a, s, b) {
  if (a === 'code') {
    if (!confirm(`Neuen Code für ${s.anzeige} erzeugen? Der alte Code gilt danach nicht mehr.`)) return;
    return knopf(b, async () => { const r = await rpc('anw_t_neue_codes', { p_ids: [s.id] }); neueCodes = [{ id: s.id, anzeige: s.anzeige, code: r[0].code }]; await laden(); });
  }
  $('#info-in').innerHTML = `<h3>${esc(s.anzeige)}</h3><form id="f-sp-ed"><label>Name (Vorname/Spitzname)<input name="a" value="${esc(s.anzeige)}" maxlength="40"></label>
    <label>Trikotnummer<input name="n" value="${esc(s.nummer || '')}" maxlength="3" inputmode="numeric"></label>
    <div class="row"><button class="btn pri">Speichern</button><button type="button" class="btn" id="sp-akt">${s.aktiv ? 'Inaktiv setzen' : 'Wieder aktiv'}</button><button type="button" class="btn del" id="sp-del">Löschen</button><button type="button" class="btn" id="sp-x">Abbrechen</button></div>
    <p class="hinweis">Inaktiv: Spieler verschwindet aus Listen und Zählung, Statistik bleibt erhalten, Code funktioniert nicht mehr. Löschen entfernt alle Daten des Spielers.</p></form>`;
  $('#dlg-info').showModal();
  const zu = () => $('#dlg-info').close();
  $('#sp-x').onclick = zu;
  if (s.mitglied) {                                      // Name gehört der Konto-Gruppe, Löschen nur dort
    $('#sp-del').hidden = true;
    if (!istTrainer()) { const a = $('#f-sp-ed').a; a.readOnly = true; a.title = 'Spieler und Namen verwaltet der Trainer unter Gruppen & Teams.'; }
    $('#f-sp-ed').querySelector('.hinweis').textContent = (istTrainer() ? '' : 'Spieler und Namen verwaltet der Trainer unter Gruppen & Teams. ') + 'Der Name gilt in allen Tools (Gruppen & Teams). Inaktiv: Spieler verschwindet hier aus Listen und Zählung, Code funktioniert nicht mehr. Ganz entfernen: unter Gruppen & Teams.';
  }
  $('#f-sp-ed').onsubmit = e => { e.preventDefault(); knopf(e.submitter, async () => {
    const name = e.target.a.value.trim();
    if (s.mitglied && name && name !== s.anzeige) await L.mitgliedAendern(s.mitglied, { alias: name });
    await rpc('anw_t_spieler', { p: { id: s.id, anzeige: s.mitglied ? s.anzeige : name, nummer: e.target.n.value } });
    zu(); await laden();
  }); };
  $('#sp-akt').onclick = e => knopf(e.target, async () => { await rpc('anw_t_spieler', { p: { id: s.id, aktiv: !s.aktiv } }); zu(); await laden(); });
  $('#sp-del').onclick = e => knopf(e.target, async () => { if (!confirm(`${s.anzeige} mit allen Zu-/Absagen endgültig löschen?`)) return; await rpc('anw_t_spieler_loeschen', { p_id: s.id }); zu(); await laden(); toast('Gelöscht'); });
}
function drucken(liste) {
  $('#druck').innerHTML = `<div class="karten">${liste.map(c => `<div class="karte"><div class="q">${qrSvg(ELTERN_URL + '?code=' + c.code)}</div>
    <div class="t"><img src="${esc(A.verein.kopfLogo)}" alt=""><div class="g">${esc(A.verein.kurz)} · ${esc(gruppe().name)}</div><b>${esc(c.anzeige)}</b>
    <div class="h">QR-Code mit der Handykamera scannen und zu Training &amp; Spielen zu- oder absagen. Das Handy merkt sich den Zugang.</div>
    <div class="cd">${c.code}</div><div class="h">${esc(ELTERN_URL.replace(/^https?:\/\//, ''))}</div></div></div>`).join('')}</div>`;
  setTimeout(() => window.print(), 150);
}

// ============================================================
//  Statistik
// ============================================================
function zeitraum(w) {
  const h = K.today(), y = +h.slice(0, 4), m = +h.slice(5, 7), q = Math.floor((m - 1) / 3);
  if (w === 'saison') return [saisonStart(h), h];
  if (w === 'vorsaison') { const s = saisonStart(h); return [(+s.slice(0, 4) - 1) + '-08-01', plusTage(s, -1)]; }
  if (w === '30') return [plusTage(h, -30), h];
  if (w === 'quartal') return [`${y}-${String(q * 3 + 1).padStart(2, '0')}-01`, h];
  return ['2000-01-01', h];
}
const ZR = { saison: 'Saison', quartal: 'Quartal', '30': '30 Tage', vorsaison: 'Vorsaison', alles: 'Alles' };
function statistik(termine, spieler) {
  const rows = spieler.map(s => {
    const r = { s, termine: 0, ja: 0, nein: 0, offen: 0, da: 0, erf: 0, spaet: 0, gr: {} };
    for (const t of termine) {
      if (t.datum < s.erstellt.slice(0, 10) && !D.tn.has(t.id + '|' + s.id)) continue;
      r.termine++;
      const e = eff(t, s), x = e.x;
      if (e.a === 'ja') r.ja++; else if (e.a === 'nein') { r.nein++; if (x.spaet) r.spaet++; if (x.g) r.gr[x.g] = (r.gr[x.g] || 0) + 1; } else r.offen++;
      if (e.da != null) { r.erf++; if (e.da) r.da++; }
    }
    r.quote = r.erf ? r.da / r.erf : r.termine ? r.ja / r.termine : 0;
    r.rueck = r.termine ? (r.ja + r.nein) / r.termine : 0;
    return r;
  });
  return rows;
}
function vStatistik() {
  const [von, bis] = zeitraum(statZeit);
  const termine = D.termine.filter(t => !t.abgesagt && vorbei(t) && t.datum >= von && t.datum <= bis && (statArt === 'alle' || t.art === statArt));
  const spieler = D.spieler.filter(s => s.aktiv);
  const rows = statistik(termine, spieler);
  const sortf = { quote: (a, b) => b.quote - a.quote, name: (a, b) => a.s.anzeige.localeCompare(b.s.anzeige), nein: (a, b) => b.nein - a.nein, offen: (a, b) => b.offen - a.offen }[statSort];
  rows.sort(sortf);
  const sum = rows.reduce((a, r) => { a.ja += r.ja; a.nein += r.nein; a.termine += r.termine; a.da += r.da; a.erf += r.erf; a.spaet += r.spaet; for (const k in r.gr) a.gr[k] = (a.gr[k] || 0) + r.gr[k]; return a; }, { ja: 0, nein: 0, termine: 0, da: 0, erf: 0, spaet: 0, gr: {} });
  const pct = v => isFinite(v) ? Math.round(v * 100) + ' %' : '–';
  const chips = (obj, akt, attr) => `<div class="tabs" style="margin-bottom:8px">${Object.entries(obj).map(([k, v]) => `<button ${attr}="${k}" class="${akt === k ? 'on' : ''}">${v}</button>`).join('')}</div>`;
  const verlauf = termine.slice(-16).map(t => { const z = zaehle(t); const v = z.erf ? z.da / z.n : z.ja / (z.n || 1);
    return `<div class="vl"><span>${kurz(t.datum)}</span><div class="bar ${t.art === 'spiel' ? '' : ''}"><i style="width:${Math.round(v * 100)}%;background:${t.art === 'spiel' ? 'var(--dark)' : 'var(--ok)'}"></i></div><span class="muted">${z.erf ? z.da : z.ja}/${z.n}</span></div>`; }).join('');
  let h = `<div class="card">${chips(ZR, statZeit, 'data-zr')}${chips({ alle: 'Alle Termine', training: 'Training', spiel: 'Spiele' }, statArt, 'data-art')}
    <div class="muted" style="margin-bottom:10px">${kurz(von)}${von.slice(0, 4)} – ${kurz(bis)}${bis.slice(0, 4)} · ${termine.length} stattgefundene Termine</div>
    <div class="kpi"><div><b>${termine.length ? (sum.ja / termine.length).toFixed(1) : '–'}</b><span>Ø Zusagen je Termin</span></div>
      <div><b>${pct((sum.ja + sum.nein) / sum.termine)}</b><span>Rückmeldequote</span></div>
      <div><b>${sum.erf ? pct(sum.da / sum.erf) : '–'}</b><span>Anwesenheit (erfasst)</span></div>
      <div><b>${sum.spaet}</b><span>kurzfristige Absagen</span></div></div></div>`;
  h += `<div class="card"><div class="row"><b class="grow">Spieler</b><button class="btn sm" id="b-csv">CSV</button></div>
    <table class="list sortbar"><tr><th data-so="name">Name</th><th class="c">Term.</th><th class="c" style="color:var(--ok)">✓</th><th class="c" data-so="nein" style="color:var(--red)">✗</th><th class="c" data-so="offen">?</th><th class="c">da</th><th data-so="quote">Quote ▾</th></tr>
    ${rows.map(r => `<tr><td><b>${esc(r.s.anzeige)}</b>${r.spaet ? ` <span class="pill warn" title="kurzfristige Absagen">${r.spaet}× kurzfr.</span>` : ''}</td><td class="c">${r.termine}</td><td class="c">${r.ja}</td><td class="c">${r.nein}</td><td class="c">${r.offen}</td><td class="c">${r.erf ? r.da + '/' + r.erf : '–'}</td>
      <td><div class="row" style="gap:6px;flex-wrap:nowrap"><div class="bar grow ${r.quote < .5 ? 'rot' : ''}"><i style="width:${Math.round(r.quote * 100)}%"></i></div><span class="muted" style="width:38px;text-align:right">${r.termine ? Math.round(r.quote * 100) + '%' : '–'}</span></div></td></tr>`).join('') || '<tr><td colspan="7" class="muted">Keine Daten im Zeitraum.</td></tr>'}</table>
    <p class="hinweis">Quote = tatsächlich da ÷ erfasste Termine; solange keine Anwesenheit erfasst ist: Zusagen ÷ Termine. Termine vor dem Anlegen eines Spielers zählen nicht.</p></div>`;
  h += `<div class="row" style="align-items:flex-start"><div class="card grow" style="min-width:260px"><b>Verlauf (letzte ${Math.min(16, termine.length)})</b><div style="margin-top:8px">${verlauf || '<span class="muted">–</span>'}</div></div>
    <div class="card grow" style="min-width:220px"><b>Absagegründe</b>${Object.keys(sum.gr).length ? `<table class="list">${Object.entries(sum.gr).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<tr><td>${GRUENDE[k]}</td><td class="r">${v}</td></tr>`).join('')}</table>` : '<p class="muted">Keine angegeben.</p>'}</div></div>`;
  $('#app').innerHTML = h;
  $('#app').querySelectorAll('[data-zr]').forEach(b => b.onclick = () => { statZeit = b.dataset.zr; vStatistik(); });
  $('#app').querySelectorAll('[data-art]').forEach(b => b.onclick = () => { statArt = b.dataset.art; vStatistik(); });
  $('#app').querySelectorAll('[data-so]').forEach(b => b.onclick = () => { statSort = b.dataset.so; vStatistik(); });
  $('#b-csv').onclick = () => {
    const kopf = ['Spieler', 'Nr', 'Termine', 'Zusagen', 'Absagen', 'offen', 'da', 'erfasst', 'kurzfristig', 'Quote %'];
    const z = rows.map(r => [r.s.anzeige, r.s.nummer || '', r.termine, r.ja, r.nein, r.offen, r.da, r.erf, r.spaet, Math.round(r.quote * 100)]);
    const csv = '﻿' + [kopf, ...z].map(l => l.map(v => '"' + String(v).replace(/"/g, '""') + '"').join(';')).join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = `Anwesenheit_${gruppe().name.replace(/[^\wäöüÄÖÜß-]+/g, '_')}_${von}_${bis}.csv`; a.click();
  };
}

// ============================================================
//  Monatliche Anwesenheitsliste als PDF (pdf-lib, lokal)
// ============================================================
function monatsDialog() {
  const f = $('#f-pdf'), heute = K.today(), monate = new Set([heute.slice(0, 7)]);
  D.termine.forEach(t => monate.add(t.datum.slice(0, 7)));
  const def = +heute.slice(8, 10) <= 5 && monate.has(plusTage(heute.slice(0, 8) + '01', -1).slice(0, 7)) ? plusTage(heute.slice(0, 8) + '01', -1).slice(0, 7) : heute.slice(0, 7);
  f.monat.innerHTML = [...monate].sort().reverse().map(m => `<option value="${m}" ${m === def ? 'selected' : ''}>${MON[+m.slice(5) - 1]} ${m.slice(0, 4)}</option>`).join('');
  f.trainer.value = localStorage.getItem('anw_trainer_name') || '';
  $('#pdf-fertig').hidden = true;
  const dlg = $('#dlg-pdf');
  $('#pdf-los').onclick = e => {
    e.preventDefault();
    const arten = ['training', 'spiel', 'sonstiges'].filter(a => f[a].checked);
    if (!arten.length) return toast('Mindestens eine Terminart wählen');
    localStorage.setItem('anw_trainer_name', f.trainer.value.trim());
    knopf(e.target, () => monatsPdf(f.monat.value, arten, f.trainer.value.trim()));
  };
  dlg.showModal();
}

let LOGO = null;
// beliebiges Bild (PNG/JPEG/WebP, auch data:-URL) über ein Canvas als PNG-Bytes
async function alsPng(src) {
  const img = await new Promise((ok, nein) => { const i = new Image(); i.onload = () => ok(i); i.onerror = nein; i.src = src; });
  const k = Math.min(1, 600 / Math.max(img.naturalWidth, img.naturalHeight));
  const cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round(img.naturalWidth * k)); cv.height = Math.max(1, Math.round(img.naturalHeight * k));
  cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
  return await (await fetch(cv.toDataURL('image/png'))).arrayBuffer();
}
const hex2rgb = h => { h = h.replace('#', ''); return [0, 2, 4].map(i => parseInt(h.substr(i, 2), 16) / 255); };
const dateiname = s => String(s || '').replace(/[^\wäöüÄÖÜß-]+/g, '_').replace(/^_|_$/g, '');
const de = s => s.slice(8, 10) + '.' + s.slice(5, 7) + '.' + s.slice(0, 4);

async function monatsPdf(monat, arten, trainerName) {
  if (!window.PDFLib) throw new Error('PDF-Bibliothek fehlt');
  const { PDFDocument, StandardFonts, rgb } = window.PDFLib, g = gruppe();
  const termine = D.termine.filter(t => t.datum.slice(0, 7) === monat && arten.includes(t.art));
  const aktiv = termine.filter(t => !t.abgesagt), ausgefallen = termine.filter(t => t.abgesagt);
  const spieler = D.spieler.filter(s => s.aktiv || aktiv.some(t => D.tn.has(t.id + '|' + s.id)))
    .sort((a, b) => (parseInt(a.nummer) || 999) - (parseInt(b.nummer) || 999) || a.anzeige.localeCompare(b.anzeige));
  const doc = await PDFDocument.create();
  const f = await doc.embedFont(StandardFonts.Helvetica), fb = await doc.embedFont(StandardFonts.HelveticaBold);
  // Logo: MTV-Version das MTV-Logo, sonst offizielles Logo des eigenen Vereins (oder keins). Für pdf-lib immer als PNG.
  if (A.verein.pdfLogo && (!LOGO || LOGO.quelle !== A.verein.pdfLogo)) {
    try { LOGO = { quelle: A.verein.pdfLogo, png: await alsPng(A.verein.pdfLogo) }; } catch (e) { LOGO = null; }
  }
  const logo = A.verein.pdfLogo && LOGO ? await doc.embedPng(LOGO.png) : null;
  const [cr, cg, cb] = hex2rgb(A.verein.farbe), col = rgb(cr, cg, cb), tint = rgb(1 - (1 - cr) * .12, 1 - (1 - cg) * .12, 1 - (1 - cb) * .12);
  const ink = rgb(.07, .07, .07), grey = rgb(.42, .42, .42), line = rgb(.71, .71, .71), zebra = rgb(.955, .955, .955), dark = rgb(.13, .15, .18);
  const gruen = rgb(.12, .55, .3), weiss = rgb(1, 1, 1);
  const T = (pg, s, x, y, o = {}) => { s = String(s == null ? '' : s); if (!s) return; const ft = o.bold ? fb : f; let sz = o.size || 9, w = ft.widthOfTextAtSize(s, sz);
    if (o.max && w > o.max) { sz = sz * o.max / w; w = o.max; }
    pg.drawText(s, { x: o.center ? x - w / 2 : o.right ? x - w : x, y, size: sz, font: ft, color: o.color || ink }); };
  const haken = (pg, x, y, s, c) => { pg.drawLine({ start: { x: x - s * .55, y: y }, end: { x: x - s * .15, y: y - s * .45 }, thickness: 1.6, color: c });
    pg.drawLine({ start: { x: x - s * .15, y: y - s * .45 }, end: { x: x + s * .6, y: y + s * .5 }, thickness: 1.6, color: c }); };

  const PW = 841.89, PH = 595.28, L = 36, R = PW - 36, W = R - L;
  const wNr = 22, wName = 118, wSum = 46, wQ = 40, n = Math.max(1, aktiv.length);
  const wT = Math.min(44, (W - wNr - wName - wSum - wQ) / n), tabW = wNr + wName + wT * aktiv.length + wSum + wQ;
  const xT = i => L + wNr + wName + i * wT;
  const rh = 17, hh = 36, proSeite = 17;
  const seiten = Math.max(1, Math.ceil(spieler.length / proSeite));
  // Werte je Zelle
  const zelle = (t, s) => {
    if (t.datum < s.erstellt.slice(0, 10) && !D.tn.has(t.id + '|' + s.id)) return 'nb';     // noch nicht in der Gruppe
    const e = eff(t, s);
    if (e.da === true) return 'da';
    if (e.da === false) return e.a === 'nein' ? 'E' : 'F';
    if (vorbei(t) && e.a === 'nein') return 'E';
    return '';
  };
  const summe = s => { let da = 0, erf = 0; for (const t of aktiv) { const z = zelle(t, s); if (z === 'da') { da++; erf++; } else if (z === 'E' || z === 'F') erf++; } return { da, erf }; };
  const MONAT = MON[+monat.slice(5) - 1] + ' ' + monat.slice(0, 4), heute = K.today();

  for (let p = 0; p < seiten; p++) {
    const pg = doc.addPage([PW, PH]), last = p === seiten - 1, rows = spieler.slice(p * proSeite, p * proSeite + proSeite);
    if (logo) { const lh = 42, lw = Math.min(160, logo.width * lh / logo.height); pg.drawImage(logo, { x: L, y: PH - 26 - lh, width: lw, height: lw * logo.height / logo.width }); }
    else if (A.verein.name) T(pg, A.verein.name, L, PH - 50, { bold: true, size: 14, color: col, max: 300 });
    T(pg, 'Anwesenheitsliste', R, PH - 50, { right: true, bold: true, size: 22, color: col });
    T(pg, [A.verein.kurz, A.verein.sparte].filter(Boolean).join(' · '), R, PH - 64, { right: true, size: 9, color: grey });
    pg.drawLine({ start: { x: L, y: PH - 78 }, end: { x: R, y: PH - 78 }, thickness: 1.5, color: col });
    let y = PH - 98;
    const feld = (lab, x, x2, val) => { T(pg, lab, x, y, { bold: true, size: 9.5 }); const xs = x + fb.widthOfTextAtSize(lab, 9.5) + 6;
      pg.drawLine({ start: { x: xs, y: y - 2 }, end: { x: x2, y: y - 2 }, thickness: .6, color: line }); T(pg, val, xs + 3, y + 1, { size: 10, max: x2 - xs - 6 }); };
    feld('Mannschaft:', L, L + 300, g.name); feld('Monat:', L + 320, L + 470, MONAT); feld('Trainer/in:', L + 490, R, trainerName);
    // Tabellenkopf
    let ty = y - 16;
    pg.drawRectangle({ x: L, y: ty - hh, width: tabW, height: hh, color: col });
    T(pg, 'Nr', L + wNr / 2, ty - hh / 2 - 3, { center: true, bold: true, color: weiss });
    T(pg, 'Spieler/in', L + wNr + 5, ty - hh / 2 - 3, { bold: true, color: weiss });
    aktiv.forEach((t, i) => {
      if (t.art !== 'training') pg.drawRectangle({ x: xT(i), y: ty - hh, width: wT, height: hh, color: dark });
      const cx = xT(i) + wT / 2;
      T(pg, K.wd(t.datum), cx, ty - 11, { center: true, size: 7.5, color: weiss });
      T(pg, t.datum.slice(8, 10) + '.' + t.datum.slice(5, 7) + '.', cx, ty - 21, { center: true, bold: true, size: 8.5, color: weiss, max: wT - 3 });
      T(pg, t.art === 'spiel' ? 'Spiel' : t.art === 'sonstiges' ? 'Termin' : (t.beginn || ''), cx, ty - 31, { center: true, size: 6.5, color: weiss, max: wT - 3 });
    });
    const xS = L + wNr + wName + wT * aktiv.length;
    T(pg, 'anwesend', xS + wSum / 2, ty - hh / 2 - 3, { center: true, bold: true, size: 7.5, color: weiss });
    T(pg, 'Quote', xS + wSum + wQ / 2, ty - hh / 2 - 3, { center: true, bold: true, size: 7.5, color: weiss });
    ty -= hh;
    // Zeilen
    rows.forEach((s, i) => {
      const yy = ty - (i + 1) * rh;
      if (i % 2) pg.drawRectangle({ x: L, y: yy, width: tabW, height: rh, color: zebra });
      T(pg, s.nummer || '', L + wNr / 2, yy + 5.5, { center: true, size: 8.5, color: grey });
      T(pg, s.anzeige + (s.aktiv ? '' : ' (inaktiv)'), L + wNr + 5, yy + 5.5, { size: 9.5, max: wName - 8 });
      aktiv.forEach((t, k) => {
        const z = zelle(t, s), cx = xT(k) + wT / 2;
        if (z === 'da') haken(pg, cx, yy + 8, 6, gruen);
        else if (z === 'E') T(pg, 'E', cx, yy + 5, { center: true, bold: true, size: 9, color: grey });
        else if (z === 'F') T(pg, 'F', cx, yy + 5, { center: true, bold: true, size: 9, color: col });
        else if (z === 'nb') T(pg, '–', cx, yy + 5, { center: true, size: 9, color: line });
      });
      const sm = summe(s);
      T(pg, sm.erf ? sm.da + ' / ' + sm.erf : '–', xS + wSum / 2, yy + 5.5, { center: true, bold: true, size: 9 });
      T(pg, sm.erf ? Math.round(sm.da / sm.erf * 100) + ' %' : '–', xS + wSum + wQ / 2, yy + 5.5, { center: true, size: 9 });
    });
    const tabH = rows.length * rh;
    // Gitter
    pg.drawRectangle({ x: L, y: ty - tabH, width: tabW, height: tabH, borderColor: line, borderWidth: .5 });
    for (let i = 1; i < rows.length; i++) pg.drawLine({ start: { x: L, y: ty - i * rh }, end: { x: L + tabW, y: ty - i * rh }, thickness: .3, color: line });
    [L + wNr, L + wNr + wName, ...aktiv.map((_, i) => xT(i + 1)), xS + wSum].forEach(x => pg.drawLine({ start: { x, y: ty - tabH }, end: { x, y: ty + hh }, thickness: .5, color: line }));
    ty -= tabH;
    // Summenzeile je Termin (auf jeder Seite für alle Spieler)
    pg.drawRectangle({ x: L, y: ty - rh - 2, width: tabW, height: rh + 2, color: tint, borderColor: line, borderWidth: .5 });
    T(pg, 'anwesend gesamt', L + wNr + 5, ty - rh + 4, { bold: true, size: 9, color: col });
    let gDa = 0, gErf = 0;
    aktiv.forEach((t, k) => { let da = 0, erf = 0; spieler.forEach(s => { const z = zelle(t, s); if (z === 'da') { da++; erf++; } else if (z === 'E' || z === 'F') erf++; });
      gDa += da; gErf += erf; T(pg, erf ? String(da) : '', xT(k) + wT / 2, ty - rh + 4, { center: true, bold: true, size: 9, color: col }); });
    T(pg, gErf ? Math.round(gDa / gErf * 100) + ' %' : '–', xS + wSum + wQ / 2, ty - rh + 4, { center: true, bold: true, size: 9, color: col });
    ty -= rh + 2;
    // Legende + Unterschriften
    let by = ty - 16;
    haken(pg, L + 5, by + 3, 5, gruen);
    T(pg, 'anwesend      E = entschuldigt (abgesagt)      F = fehlt ohne Abmeldung      – = noch nicht in der Gruppe      leer = nicht erfasst / noch offen', L + 14, by, { size: 7.5, color: grey });
    if (g.modus === 'anwesend' || aktiv.some(t => t.modus === 'anwesend')) { by -= 11; T(pg, 'Modus „alle anwesend“: ohne Abmeldung gilt ein Kind als anwesend, sofern der Trainer nichts anderes eingetragen hat.', L + 14, by, { size: 7.5, color: grey }); }
    if (ausgefallen.length) { by -= 11; T(pg, 'Ausgefallen: ' + ausgefallen.map(t => K.wd(t.datum) + ' ' + t.datum.slice(8, 10) + '.' + t.datum.slice(5, 7) + '. ' + ART[t.art]).join(', '), L + 14, by, { size: 7.5, color: grey, max: W - 14 }); }
    if (last) {
      by -= 30; const sw = 220;
      [[L, 'Datum, Unterschrift Trainer/in'], [R - sw, 'Datum, Unterschrift Spartenleitung']].forEach(([x0, lab]) => {
        pg.drawLine({ start: { x: x0, y: by }, end: { x: x0 + sw, y: by }, thickness: .7, color: ink });
        T(pg, lab, x0, by - 10, { size: 8, color: grey });
      });
    }
    T(pg, `${g.name} · ${MONAT} · erstellt ${de(heute)}`, L, 14, { size: 7, color: rgb(.6, .6, .6) });
    T(pg, `Seite ${p + 1}/${seiten}`, R, 14, { right: true, size: 7, color: rgb(.6, .6, .6) });
  }
  doc.setTitle(`${A.verein.kurz ? A.verein.kurz + ' ' : ''}Anwesenheitsliste ${g.name} ${MONAT}`); doc.setAuthor(trainerName || A.verein.kurz || 'Anwesenheit');
  const url = URL.createObjectURL(new Blob([await doc.save()], { type: 'application/pdf' }));
  const name = `${A.verein.kurz ? dateiname(A.verein.kurz) + '_' : ''}Anwesenheit_${dateiname(g.name)}_${monat}.pdf`.replace(/_+/g, '_');
  $('#pdf-open').href = url; $('#pdf-dl').href = url; $('#pdf-dl').download = name;
  $('#pdf-info').textContent = `${name} · ${aktiv.length} Termine · ${spieler.length} Spieler`;
  $('#pdf-fertig').hidden = false;
  $('#dlg-pdf').onclose = () => setTimeout(() => URL.revokeObjectURL(url), 60000);
}

// ============================================================
//  Gruppe: Name, Frist, Trainingszeiten, Co-Trainer
// ============================================================
function vGruppe() {
  const g = gruppe(), z = g.zeiten || [];
  if (!rw()) { $('#app').innerHTML = `<div class="card"><h2>${esc(g.name)}</h2><p class="muted">Trainer: ${esc(g.trainer)} · nur lesen (Spartenleitung)</p></div>`; return; }
  const zeile = i => { const x = z.filter(q => +q.tag === i); const a = x[0] || {};
    return `<tr><td><label><input type="checkbox" name="t${i}" ${x.length ? 'checked' : ''}>${WT[i].slice(0, 2)}</label></td>
      <td><input type="time" name="b${i}" value="${a.beginn || '18:30'}"></td><td><input type="time" name="e${i}" value="${a.ende || '20:00'}"></td>
      <td style="width:100%"><input type="text" name="o${i}" value="${esc(a.ort || '')}" placeholder="Halle"></td></tr>`; };
  $('#app').innerHTML = `<div class="card"><h2>Gruppe</h2><form id="f-gr">
      <label class="muted">Name<input name="n" value="${esc(g.name)}" style="width:100%;margin-top:3px" maxlength="60"></label>
      <div style="margin:12px 0 4px" class="muted">Rückmeldefrist</div>
      <select name="f">${[0, 1, 2, 3, 4, 6, 12, 24, 48].map(h => `<option value="${h}" ${g.frist_std === h ? 'selected' : ''}>${h ? h + ' Std. vor Beginn' : 'bis Beginn'}</option>`).join('')}</select>
      <p class="hinweis">Nach der Frist können Eltern nur noch absagen (wird als „kurzfristig“ markiert). Bei Spielen zählt der Treffpunkt.</p>
      <div style="margin:12px 0 4px" class="muted">Anwesenheit (Standard der Gruppe, je Termin änderbar)</div>
      <select name="m">${Object.entries(MODI).map(([k, v]) => `<option value="${k}" ${g.modus === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
      <p class="hinweis">„Alle anwesend“: Ohne Rückmeldung gilt das Kind als dabei und nach dem Termin als anwesend – du korrigierst nur Abweichungen. Die Eltern sehen den Modus bei jedem Termin.</p>
      <div style="margin:12px 0 4px" class="muted">Regelmäßige Trainingszeiten</div>
      <table class="zeiten">${[1, 2, 3, 4, 5, 6, 7].map(zeile).join('')}</table>
      <div class="row" style="margin-top:12px"><button class="btn pri">Speichern</button></div></form></div>
    <div class="card" id="k-nuliga"><h2>nuLiga</h2><div id="nl-wahl" class="muted">lädt …</div></div>
    <div class="card" id="k-verkn"><h2>Gruppen &amp; Teams</h2>${D && D.lerngruppe
      ? `<p class="muted">Verknüpft mit <b>${esc(D.lerngruppe.name)}</b>. Spieler und Namen kommen von dort und gelten in allen Tools.</p>
         ${istTrainer() ? `<div class="row"><a class="btn sm" href="${GRUPPEN_URL}">Gruppen &amp; Teams öffnen ›</a><button class="btn sm del" id="b-loesen">Verknüpfung lösen</button></div>` : `<p><b>${NUR_TRAINER}</b></p>`}`
      : istTrainer() ? `<p class="muted">Noch nicht verknüpft. Danach nutzen Anwesenheit, Kader und andere Tools dieselbe Mannschaft. Codes und Statistik bleiben erhalten. Nur Gruppen aus dem Bereich Handball.</p>
         <div id="verkn-wahl" class="muted">lädt …</div>` : `<p class="muted">Noch nicht verknüpft.</p><p><b>${NUR_TRAINER}</b></p>`}</div>
    <div class="card"><h2>Co-Trainer</h2><p class="muted">Co-Trainer können alles in dieser Gruppe bearbeiten. Sie brauchen ein freigeschaltetes lehrkram-Konto.</p>
      ${g.cotrainer.map(m => `<div class="row" style="padding:6px 0;border-bottom:1px solid var(--line)"><span class="grow">${esc(m)}</span>${g.eigene || ich.admin ? `<button class="btn sm del" data-co="${esc(m)}">entfernen</button>` : ''}</div>`).join('') || '<p class="muted">Keine.</p>'}
      ${g.eigene || ich.admin ? '<form class="row" id="f-co" style="margin-top:8px"><input type="email" name="m" class="grow" placeholder="E-Mail des Co-Trainers" required><button class="btn">Hinzufügen</button></form>' : ''}</div>
    <div class="card"><h2>Für die Eltern</h2><p class="muted">Elternseite: <b>${esc(ELTERN_URL)}</b> – jedes Kind bekommt einen eigenen Code/QR (Reiter „Spieler“). Eltern sehen Vornamen und Zu-/Absagen der Gruppe, Gründe und Nachrichten nur du.</p>
      <button class="btn sm" id="b-link">Link teilen</button></div>
    ${g.eigene || ich.admin ? `<div class="card"><button class="btn del" id="b-gr-del">Gruppe löschen</button> <span class="muted">löscht Spieler, Termine und Statistik dieser Gruppe</span></div>` : ''}`;
  $('#f-gr').onsubmit = e => { e.preventDefault(); const f = e.target; knopf(e.submitter, async () => {
    const zeiten = [1, 2, 3, 4, 5, 6, 7].filter(i => f['t' + i].checked).map(i => ({ tag: i, beginn: f['b' + i].value, ende: f['e' + i].value, ort: f['o' + i].value.trim() }));
    await rpc('anw_t_gruppe', { p: { id: gid, name: f.n.value, frist_std: +f.f.value, modus: f.m.value, zeiten } }); await start(); toast('Gespeichert');
  }); };
  if ($('#b-loesen')) $('#b-loesen').onclick = e => knopf(e.target, async () => {
    if (!confirm('Verknüpfung mit Gruppen & Teams lösen? Die Spieler bleiben hier, werden aber nicht mehr abgeglichen.')) return;
    await rpc('anw_t_verknuepfen', { p_gruppe: gid, p_lerngruppe: null, p_zuordnung: [] }); await start(); toast('Verknüpfung gelöst');
  });
  if ($('#verkn-wahl')) verknuepfenAnzeigen();
  nuligaWahl($('#nl-wahl'));
  if ($('#f-co')) $('#f-co').onsubmit = e => { e.preventDefault(); knopf(e.submitter, async () => { await rpc('anw_t_cotrainer', { p_gruppe: gid, p_email: e.target.m.value, p_an: true }); await start(); toast('Co-Trainer eingetragen'); }); };
  $('#app').querySelectorAll('[data-co]').forEach(b => b.onclick = () => knopf(b, async () => { await rpc('anw_t_cotrainer', { p_gruppe: gid, p_email: b.dataset.co, p_an: false }); await start(); }));
  $('#b-link').onclick = () => teilen(`Zu- und Absagen für ${g.name} (${A.verein.kurz}): ${ELTERN_URL}\nDen persönlichen Code/QR für euer Kind bekommt ihr von mir.`);
  if ($('#b-gr-del')) $('#b-gr-del').onclick = e => knopf(e.target, async () => {
    if (prompt(`Zum Löschen den Gruppennamen eingeben: ${g.name}`) !== g.name) return toast('Abgebrochen');
    await rpc('anw_t_gruppe_loeschen', { p_id: gid }); gid = null; tab = 'start'; await start(); toast('Gruppe gelöscht');
  });
}

// ============================================================
//  Sparte + Admin
// ============================================================
async function vSparte() {
  const [von, bis] = zeitraum(spartZeit);
  $('#app').innerHTML = '<div class="leer">lädt …</div>';
  let liste; try { liste = await rpc('anw_s_uebersicht', { p_von: von, p_bis: bis }); } catch (e) { $('#app').innerHTML = `<div class="card leer">${esc(e.message)}</div>`; return; }
  const pct = (a, b) => b ? Math.round(a / b * 100) + ' %' : '–';
  const t = liste.reduce((s, g) => { for (const k of ['spieler', 'training', 'spiele', 'plaetze', 'ja', 'nein', 'spaet', 'da', 'erfasst', 'antworten']) s[k] = (s[k] || 0) + g[k]; return s; }, {});
  $('#app').innerHTML = `<div class="card"><h2>Spartenübersicht Handball</h2>
    <div class="tabs">${Object.entries(ZR).map(([k, v]) => `<button data-sz="${k}" class="${spartZeit === k ? 'on' : ''}">${v}</button>`).join('')}</div>
    <div class="kpi"><div><b>${liste.length}</b><span>Gruppen</span></div><div><b>${t.spieler || 0}</b><span>aktive Spieler</span></div>
      <div><b>${(t.training || 0) + (t.spiele || 0)}</b><span>Termine (${t.training || 0} Tr. / ${t.spiele || 0} Sp.)</span></div><div><b>${pct(t.da, t.erfasst)}</b><span>Anwesenheit</span></div></div></div>
    <div class="card" style="overflow-x:auto"><table class="list"><tr><th>Gruppe</th><th>Trainer</th><th class="c">Spieler</th><th class="c">Training</th><th class="c">Spiele</th><th class="c">Zusagen</th><th class="c">Rückmeldung</th><th class="c">Anwesenheit</th><th class="c">kurzfr.</th><th>Gründe</th></tr>
    ${liste.map(g => `<tr data-gr="${g.id}" style="cursor:pointer"><td><b>${esc(g.name)}</b></td><td class="muted">${esc(g.trainer || '')}</td><td class="c">${g.spieler}</td><td class="c">${g.training}</td><td class="c">${g.spiele}</td>
      <td class="c">${pct(g.ja, g.plaetze)}</td><td class="c">${pct(g.antworten, g.plaetze)}</td><td class="c">${pct(g.da, g.erfasst)}</td><td class="c">${g.spaet}</td>
      <td class="muted" style="font-size:12px">${Object.entries(g.gruende || {}).map(([k, v]) => GRUENDE[k] + ' ' + v).join(', ')}</td></tr>`).join('') || '<tr><td colspan="10" class="muted">Noch keine Gruppen.</td></tr>'}</table>
    <p class="hinweis">Zeile antippen öffnet die Gruppe (nur lesen, sofern nicht deine eigene). Zusagen/Rückmeldung bezogen auf alle möglichen Teilnahmen (aktive Spieler × stattgefundene Termine).</p></div>`;
  $('#app').querySelectorAll('[data-sz]').forEach(b => b.onclick = () => { spartZeit = b.dataset.sz; vSparte(); });
  $('#app').querySelectorAll('[data-gr]').forEach(r => r.onclick = async () => { gid = r.dataset.gr; tab = 'statistik'; statZeit = spartZeit; await start(); });
}
async function vAdmin() {
  $('#app').innerHTML = '<div class="leer">lädt …</div>';
  let k; try { k = await rpc('anw_a_konten'); } catch (e) { $('#app').innerHTML = `<div class="card leer">${esc(e.message)}</div>`; return; }
  $('#app').innerHTML = `<div class="card"><h2>Spartenleitung festlegen</h2><p class="muted">Spartenleiter sehen alle Gruppen (nur lesen) und die Spartenübersicht. Trainer werden unter <a href="/konto/#admin">/konto/</a> für Handball freigeschaltet.</p>
    <table class="list">${k.map(u => `<tr><td>${esc(u.email)}${u.admin ? ' <span class="pill so">Admin</span>' : ''}</td><td class="r"><label style="display:inline-flex;gap:6px;align-items:center;font-size:14px"><input type="checkbox" data-sparte="${u.id}" ${u.sparte ? 'checked' : ''} style="width:20px;height:20px;accent-color:var(--red)">Spartenleitung</label></td></tr>`).join('')}</table></div>`;
  $('#app').querySelectorAll('[data-sparte]').forEach(c => c.onchange = () => knopf(null, async () => { await rpc('anw_a_sparte', { p_nutzer: c.dataset.sparte, p_an: c.checked }); toast('Gespeichert'); }));
}

start();
