/* Gemeinsame Helfer für Eltern- und Trainerseite (window.ANW) */
(function () {
'use strict';
const A = window.APP_CONFIG, K = window.Kal;

/* Verein (lehrkram sql/008): MTV-Mitglieder bekommen die MTV-Version (Logo, PDF im MTV-Layout, MTV-Texte),
   alle anderen die neutrale Version mit Name, Farben und Logos des eigenen Vereins – oder ganz neutral.
   Trainer: Verein des eigenen Kontos. Eltern: Verein des Gruppenbesitzers (anw_eltern_layout). */
const MTV = Object.freeze(Object.assign({}, A.verein));          // config.js enthält die MTV-Angaben
const NEUTRAL_LOGO = '/lib/lehrkram-logo.svg';
const LOGO_OK = /^(data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+|\/(?!\/)[A-Za-z0-9_./-]+)$/;
const okLogo = (u) => (typeof u === 'string' && LOGO_OK.test(u) ? u : '');
function vereinSetzen(v) {
  const L = window.Lehrkram;
  A.istMtv = !!(v && v.kennung === 'mtv');
  if (A.istMtv) A.verein = Object.assign({}, MTV, { kopfLogo: MTV.logo, pdfLogo: MTV.logo });
  else {
    const f = L && L.layout ? L.layout.farbenPruefen(v && v.farben) : { haupt: '#2f5d8a' };
    A.verein = {
      kurz: v ? (v.kurz || v.name) : '', name: v ? v.name : '', sparte: 'Handball', farbe: f.haupt,
      kopfLogo: okLogo(v && v.logo_layout) || NEUTRAL_LOGO,
      pdfLogo: okLogo(v && v.logo_offiziell) || okLogo(v && v.logo_layout)            // ohne Logo: PDF ohne Logo
    };
  }
  document.querySelectorAll('img[data-anw-logo]').forEach((el) => { el.src = A.verein.kopfLogo; el.alt = A.verein.kurz || 'Logo'; });
  document.querySelectorAll('link[data-anw-logo]').forEach((el) => { el.href = A.verein.kopfLogo; });
  const kl = document.querySelector('.lk-kopf .lk-marke img'); if (kl) kl.src = A.verein.kopfLogo;   // Logo des Vereins auch in der Kopfzeile
  return A.verein;
}
// Farben (hell/dunkel) über Lehrkram.layout; tool = 'anwesenheit' bzw. 'anwesenheit-eltern'
function layout(tool, farben) {
  const L = window.Lehrkram;
  if (!L || !L.layout) return;
  const opt = farben === undefined ? undefined : { ersatz: farben || null };
  L.layout.anwenden(tool, opt);
  document.querySelectorAll('[data-lk-schalter]:empty').forEach((el) => L.layout.modusSchalter(el, tool));
}
vereinSetzen(null);
// Einheitliche Kopfzeile mit Kontomenü (Lehrkram.kopf); ersetzt Logo und Titel der Seite (data-kopf-ersetzt)
let kopfPlatz = null;
function kopf(tool, titel, untertitel, opt) {
  const L = window.Lehrkram;
  if (!L || !L.kopf) return;
  if (!kopfPlatz) {
    document.querySelectorAll('[data-kopf-ersetzt]').forEach((e) => e.remove());
    kopfPlatz = document.createElement('div'); document.body.insertBefore(kopfPlatz, document.body.firstChild);
  }
  L.kopf(kopfPlatz, Object.assign({ tool, titel, untertitel, welt: 'handball' }, opt || {}));
  const kl = kopfPlatz.querySelector('.lk-marke img'); if (kl && A.verein.kopfLogo) kl.src = A.verein.kopfLogo;
  if (L.angemeldet()) document.querySelectorAll('[data-lk-schalter]').forEach((e) => { e.hidden = true; });
}

const $ = (s, r) => (r || document).querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function toast(t) {
  let e = $('#toast'); if (!e) { e = document.createElement('div'); e.id = 'toast'; document.body.appendChild(e); }
  e.textContent = t; e.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('show'), 2600);
}

// RPC ohne Konto (Eltern mit Code)
async function rpcAnon(fn, args) {
  let r;
  try {
    r = await fetch(A.supabaseUrl + '/rest/v1/rpc/' + fn, {
      method: 'POST', cache: 'no-store',
      headers: { apikey: A.supabaseKey, 'Content-Type': 'application/json' },
      body: JSON.stringify(args || {})
    });
  } catch (e) { const x = new Error('Keine Verbindung zum Server.'); x.offline = true; throw x; }
  const t = await r.text(); const d = t ? JSON.parse(t) : null;
  if (!r.ok) throw new Error((d && (d.message || d.error_description)) || ('Fehler ' + r.status));
  return d;
}

const ART = { training: 'Training', spiel: 'Spiel', sonstiges: 'Termin' };
const ARTPILL = { training: 'tr', spiel: 'sp', sonstiges: 'so' };
const GRUENDE = { krank: 'krank', verletzt: 'verletzt', schule: 'Schule', familie: 'Familie', urlaub: 'Urlaub', sonstiges: 'Sonstiges' };
const MON = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];

function titel(t) {
  if (t.art === 'spiel') return (t.heim === false ? 'Auswärts' : t.heim === true ? 'Heim' : 'Spiel') + (t.titel ? ' gegen ' + t.titel : '');
  return t.titel || ART[t.art];
}
function zeit(t) {
  let s = t.beginn ? t.beginn + (t.ende ? '–' + t.ende : '') + ' Uhr' : '';
  if (t.treffpunkt) s = 'Treffpunkt ' + t.treffpunkt + (t.beginn ? ' · Anwurf ' + t.beginn : '') + ' Uhr';
  return s;
}
const wdLang = s => ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'][K.parse(s).getDay()];
const kurz = s => K.wd(s) + ' ' + s.slice(8, 10) + '.' + s.slice(5, 7) + '.';
function zeitpunkt(iso) {                // "Mo 18:30" bzw. "heute 16:30"
  const d = new Date(iso), s = K.iso(d), h = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  if (s === K.today()) return 'heute ' + h;
  return kurz(s) + ' ' + h;
}
function datumBox(t) {
  return `<div class="dt ${t.art === 'spiel' ? 'spiel' : ''}"><span>${K.wd(t.datum)}</span><b>${+t.datum.slice(8, 10)}</b><span>${MON[+t.datum.slice(5, 7) - 1].slice(0, 3)}</span></div>`;
}
// Montag der Woche
function wochenStart(s) { const d = K.parse(s), w = (d.getDay() + 6) % 7; d.setDate(d.getDate() - w); return K.iso(d); }
function plusTage(s, n) { const d = K.parse(s); d.setDate(d.getDate() + n); return K.iso(d); }
function saisonStart(s) { const y = +s.slice(0, 4), m = +s.slice(5, 7); return (m >= 8 ? y : y - 1) + '-08-01'; }

// Monatskalender: tage = {iso: {cls:'…', title:'…'}}
function monat(y, m, tage, opt) {
  opt = opt || {};
  const erster = new Date(y, m, 1), vor = (erster.getDay() + 6) % 7, n = new Date(y, m + 1, 0).getDate(), heute = K.today();
  let h = `<div class="month"><h3>${MON[m]} ${y}</h3><div class="grid">` + ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map(w => `<div class="wd">${w}</div>`).join('');
  for (let i = 0; i < vor; i++) h += '<div class="day out"></div>';
  for (let d = 1; d <= n; d++) {
    const s = K.iso(new Date(y, m, d)), info = tage[s] || {}, frei = K.frei(s);
    let c = 'day';
    if (info.cls) c += ' ' + info.cls; else if (frei) c += ' frei';
    if (K.feiertag(s)) c += ' ft';
    if (s === heute) c += ' today';
    if (opt.sel && opt.sel.has(s)) c += ' sel';
    h += `<button type="button" class="${c}" data-tag="${s}" title="${esc(info.title || frei || '')}">${d}</button>`;
  }
  return h + '</div></div>';
}

window.ANW = { vereinSetzen, layout, kopf, $, esc, toast, rpcAnon, ART, ARTPILL, GRUENDE, MON, titel, zeit, wdLang, kurz, zeitpunkt, datumBox,
  wochenStart, plusTage, saisonStart, monat };
})();
