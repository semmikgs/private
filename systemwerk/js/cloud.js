/* Systemwerk – Anmeldung mit Code und Fortschritt in der Datenbank (Supabase, wie beim Zahlenwerk)
 *
 * Der anon-Schlüssel darf öffentlich im Repository stehen – den Zugriff regeln die Richtlinien
 * in der Datenbank. Der service_role-Schlüssel gehört NIEMALS hierher.
 * In der Datenbank stehen nur Codes und Ergebnisse, keine Namen.
 * Fällt das Netz aus, werden Ergebnisse auf dem Gerät gesammelt und später nachgereicht.
 */
(function (global) {
  'use strict';
  const SW = global.SW = global.SW || {};
  const CONFIG = {
    url: 'https://xzhxqbyobdlyqkyyjcxc.supabase.co',
    key: 'sb_publishable_TlasNLd2Yxq8nxrkgHMnlA_J5-IezYg',
    schema: 'systemwerk',
    domain: 'systemwerk.local',
    fn: 'systemwerk-schueler'
  };
  const KEY = 'systemwerk.sitzung', QKEY = 'systemwerk.warteschlange';
  const lies = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } };
  const schreib = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignorieren */ } };
  let sitzung = lies(KEY, null);
  let queue = lies(QKEY, []);

  const kopf = (schreibend) => {
    const h = { apikey: CONFIG.key, 'Content-Type': 'application/json', 'Accept-Profile': CONFIG.schema };
    if (schreibend) h['Content-Profile'] = CONFIG.schema;
    if (sitzung && sitzung.token) h.Authorization = 'Bearer ' + sitzung.token;
    return h;
  };
  async function erneuern() {
    if (!sitzung || !sitzung.refresh) return false;
    const r = await fetch(CONFIG.url + '/auth/v1/token?grant_type=refresh_token', {
      method: 'POST', headers: { apikey: CONFIG.key, 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: sitzung.refresh })
    });
    if (!r.ok) return false;
    const d = await r.json();
    sitzung.token = d.access_token; sitzung.refresh = d.refresh_token; schreib(sitzung.rolle === 'lehrer' ? KEY + '.lehrer' : KEY, sitzung);
    return true;
  }
  async function rest(pfad, opt, zweit) {
    opt = opt || {};
    const schreibend = !!opt.method && opt.method !== 'GET';
    const r = await fetch(CONFIG.url + '/rest/v1/' + pfad, Object.assign({}, opt, { cache: 'no-store', headers: Object.assign(kopf(schreibend), opt.headers || {}) }));
    if (r.status === 401 && !zweit && await erneuern()) return rest(pfad, opt, true);
    if (!r.ok) throw new Error(r.status + ': ' + await r.text());
    const t = await r.text();
    return t ? JSON.parse(t) : null;
  }
  async function token(email, pw) {
    const r = await fetch(CONFIG.url + '/auth/v1/token?grant_type=password', {
      method: 'POST', headers: { apikey: CONFIG.key, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: pw })
    });
    return r.ok ? r.json() : null;
  }

  // Warteschlange: Schreibvorgänge gehen nie verloren, auch ohne Netz
  async function flush() {
    if (!sitzung || !sitzung.token || !queue.length || flush.busy) return;
    flush.busy = true;
    try {
      while (queue.length) {
        const job = queue[0];
        if (job.user !== sitzung.id) { queue.shift(); continue; }
        await rest(job.pfad, { method: 'POST', body: JSON.stringify(job.body), headers: job.upsert ? { Prefer: 'resolution=merge-duplicates,return=minimal' } : { Prefer: 'return=minimal' } });
        queue.shift(); schreib(QKEY, queue);
      }
    } catch (e) { /* später erneut */ }
    flush.busy = false;
  }
  function push(pfad, body, upsert) {
    if (!Cloud.angemeldet()) return;
    // gleiche Zeile (Upsert) ersetzt einen noch wartenden älteren Stand
    if (upsert) queue = queue.filter(j => !(j.upsert && j.pfad === pfad && j.key === upsert));
    queue.push({ pfad, body, upsert: upsert || null, key: upsert || null, user: sitzung.id });
    if (queue.length > 300) queue = queue.slice(-300);
    schreib(QKEY, queue);
    flush();
  }
  setInterval(flush, 20000);
  global.addEventListener && global.addEventListener('online', flush);

  const Cloud = {
    CONFIG,
    sitzung: () => sitzung,
    angemeldet: () => !!(sitzung && sitzung.token && sitzung.rolle === 'schueler'),
    async mitCode(eingabe) {
      const code = String(eingabe || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (code.length < 6) throw new Error('Der Code ist zu kurz.');
      const d = await token(code.toLowerCase() + '@' + CONFIG.domain, code);
      if (!d) throw new Error('Diesen Code kennt Systemwerk nicht.');
      sitzung = { id: d.user.id, code, token: d.access_token, refresh: d.refresh_token, klasse: '', rolle: 'schueler' };
      try {
        const p = await rest('profil?id=eq.' + d.user.id + '&select=code,klasse,rolle,aktiv');
        if (p && p[0]) Object.assign(sitzung, p[0]);
      } catch (e) { /* Profil später */ }
      if (sitzung.aktiv === false) { sitzung = null; schreib(KEY, null); throw new Error('Dieser Zugang ist gesperrt.'); }
      schreib(KEY, sitzung);
      flush();
      return sitzung;
    },
    async alsLehrkraft(email, pw) {
      const d = await token(String(email).trim().toLowerCase(), pw);
      if (!d) throw new Error('E-Mail oder Passwort stimmt nicht.');
      sitzung = { id: d.user.id, name: email, token: d.access_token, refresh: d.refresh_token, rolle: 'schueler' };
      const p = await rest('profil?id=eq.' + d.user.id + '&select=rolle,klasse');
      if (p && p[0]) Object.assign(sitzung, p[0]);
      if (sitzung.rolle !== 'lehrer') { sitzung = null; throw new Error('Dieser Zugang hat keine Lehrerrechte für Systemwerk. (SQL-Abschnitt 6 ausführen)'); }
      schreib(KEY + '.lehrer', sitzung);
      return sitzung;
    },
    lehrerSitzung() { const s = lies(KEY + '.lehrer', null); if (s) sitzung = s; return s; },
    abmelden() { sitzung = null; schreib(KEY, null); },
    lehrerAbmelden() { sitzung = null; schreib(KEY + '.lehrer', null); },

    // Alle eigenen Lösungen holen (für ein anderes Gerät)
    async meineLoesungen() {
      if (!this.angemeldet()) return [];
      return await rest('loesung?nutzer=eq.' + sitzung.id + '&select=level,sterne,takte,bloecke,programm,bau');
    },
    versuch(level, geschafft, meldung, extra) {
      push('versuch', Object.assign({ nutzer: sitzung && sitzung.id, level, geschafft, meldung: meldung ? String(meldung).slice(0, 300) : null }, extra || {}));
    },
    loesung(level, sterne, takte, bloecke, programm, bau) {
      push('loesung?on_conflict=nutzer,level', { nutzer: sitzung && sitzung.id, level, sterne, takte, bloecke, programm, bau: bau || null, aktualisiert: new Date().toISOString() }, 'loesung:' + level);
    },
    kolonie(info, spielstand) {
      push('kolonie?on_conflict=nutzer', Object.assign({ nutzer: sitzung && sitzung.id, spielstand, aktualisiert: new Date().toISOString() }, info), 'kolonie');
    },
    async meineKolonie() {
      if (!this.angemeldet()) return null;
      const r = await rest('kolonie?nutzer=eq.' + sitzung.id + '&select=spielstand,aktualisiert');
      return r && r[0] ? r[0] : null;
    },
    wartend: () => queue.length,

    // --- Lehrerbereich ---
    rest,
    async funktion(koerper) {
      const r = await fetch(CONFIG.url + '/functions/v1/' + CONFIG.fn, {
        method: 'POST', headers: { apikey: CONFIG.key, 'Content-Type': 'application/json', Authorization: 'Bearer ' + (sitzung && sitzung.token || '') }, body: JSON.stringify(koerper)
      });
      const d = await r.json().catch(() => ({}));
      if (r.status === 401 && await erneuern()) return this.funktion(koerper);
      if (!r.ok) throw new Error((d.fehler || 'Fehler ' + r.status) + (d.hinweis ? ' ' + d.hinweis : ''));
      return d;
    }
  };
  SW.Cloud = Cloud;
})(typeof window !== 'undefined' ? window : globalThis);
