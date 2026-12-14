/* Systemwerk – Anmeldung mit Code und Fortschritt in der Datenbank (lehrkram-Plattform)
 *
 * Nutzt die gemeinsame Anmeldung /lib/lehrkram.js (muss vorher eingebunden sein).
 * Lerngruppen, Namen und Codes verwaltet die Lehrkraft unter /konto/.
 * Nach außen bietet SW.Cloud dieselben Funktionen wie die frühere Supabase-Fassung,
 * damit Spiel, Kolonie und Lehrerbereich unverändert weiterlaufen.
 * Fällt das Netz aus, werden Ergebnisse auf dem Gerät gesammelt und später nachgereicht.
 */
(function (global) {
  'use strict';
  const SW = global.SW = global.SW || {};
  const L = global.Lehrkram;
  if (!L) { console.warn('Systemwerk: /lib/lehrkram.js fehlt – Anmeldung nicht verfügbar.'); return; }

  const TOOL = 'systemwerk', SCHEMA = 'systemwerk';
  const QKEY = 'systemwerk.warteschlange';
  const lies = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } };
  const schreib = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignorieren */ } };

  const Z = L.zugang(TOOL);          // Schüler-Sitzung (nur für Systemwerk)
  const LK = L.lehrkraft;           // gemeinsame Lehrkraft-Sitzung (aus /konto/)
  let queue = lies(QKEY, []);

  // Sitzung im früheren Format: { id, code, klasse, rolle }
  const sitzung = () => { const s = Z.get(); return s ? { id: s.id, code: s.code, klasse: '', rolle: 'schueler', token: s.token } : null; };

  // Warteschlange: Schreibvorgänge gehen nie verloren, auch ohne Netz
  async function flush() {
    const s = Z.get();
    if (!s || !queue.length || flush.busy) return;
    flush.busy = true;
    try {
      while (queue.length) {
        const job = queue[0];
        if (job.user !== s.id) { queue.shift(); continue; }
        await Z.rest(job.pfad, { method: 'POST', body: JSON.stringify(job.body),
          headers: job.upsert ? { Prefer: 'resolution=merge-duplicates,return=minimal' } : { Prefer: 'return=minimal' } }, SCHEMA);
        queue.shift(); schreib(QKEY, queue);
      }
    } catch (e) {
      // Gesperrter Zugang: Job verwerfen statt endlos zu wiederholen
      if (/row-level security/i.test(e.message)) { queue.shift(); schreib(QKEY, queue); }
    }
    flush.busy = false;
  }
  function push(pfad, body, upsert) {
    if (!Cloud.angemeldet()) return;
    if (upsert) queue = queue.filter(j => !(j.upsert && j.pfad === pfad && j.key === upsert));
    queue.push({ pfad, body, upsert: upsert || null, key: upsert || null, user: Z.get().id });
    if (queue.length > 300) queue = queue.slice(-300);
    schreib(QKEY, queue);
    flush();
  }
  setInterval(flush, 20000);
  global.addEventListener && global.addEventListener('online', flush);

  const Cloud = {
    sitzung,
    angemeldet: () => !!Z.get(),
    async mitCode(eingabe) {
      await L.mitCode(TOOL, eingabe, 'systemwerk.local');
      flush();
      return sitzung();
    },
    abmelden() { L.codeAbmelden(TOOL); },

    async meineLoesungen() {
      const s = Z.get(); if (!s) return [];
      return await Z.rest('loesung?nutzer=eq.' + s.id + '&select=level,sterne,takte,bloecke,programm,bau', null, SCHEMA);
    },
    versuch(level, geschafft, meldung, extra) {
      const s = Z.get();
      push('versuch', Object.assign({ nutzer: s && s.id, level, geschafft, meldung: meldung ? String(meldung).slice(0, 300) : null }, extra || {}));
    },
    loesung(level, sterne, takte, bloecke, programm, bau) {
      const s = Z.get();
      push('loesung?on_conflict=nutzer,level', { nutzer: s && s.id, level, sterne, takte, bloecke, programm, bau: bau || null, aktualisiert: new Date().toISOString() }, 'loesung:' + level);
    },
    kolonie(info, spielstand) {
      const s = Z.get();
      push('kolonie?on_conflict=nutzer', Object.assign({ nutzer: s && s.id, spielstand, aktualisiert: new Date().toISOString() }, info), 'kolonie');
    },
    async meineKolonie() {
      const s = Z.get(); if (!s) return null;
      const r = await Z.rest('kolonie?nutzer=eq.' + s.id + '&select=spielstand,aktualisiert', null, SCHEMA);
      return r && r[0] ? r[0] : null;
    },
    wartend: () => queue.length,

    // --- Mars-Kolonie: Freigabe der Lehrkraft je Lerngruppe ---
    // Ohne Code (offline) ist die Kolonie offen. Mit Code entscheidet die Lehrkraft.
    // Letzte Antwort wird je Zugang gemerkt, damit es ohne Netz weitergeht.
    async kolonieFrei() {
      const s = Z.get();
      if (!s) return true;
      if (await Cloud.istLehrkraft()) return true;
      const k = 'systemwerk.koloniefrei.' + s.id;
      try {
        const frei = await Z.rpc('kolonie_frei', {}, SCHEMA) === true;
        schreib(k, frei);
        return frei;
      } catch (e) { return lies(k, false) === true; }
    },

    // Ist im Browser eine freigeschaltete Lehrkraft (lehrkram-Konto) angemeldet?
    // Wird beim Server nachgefragt – ein Eintrag im Browser allein reicht nicht.
    istLehrkraft() {
      if (!LK.get()) return Promise.resolve(false);
      if (!Cloud._lk) {
        Cloud._lk = L.status()
          .then(st => !!st && st.art === 'lehrkraft' && st.konto === 'aktiv')
          .catch(() => false);
      }
      return Cloud._lk;
    },

    // --- Lehrerbereich (gemeinsame Lehrkraft-Anmeldung aus /konto/) ---
    async alsLehrkraft(email, pw) { Cloud._lk = null; return await L.anmelden(email, pw); },
    lehrerSitzung: () => LK.get(),
    lehrerAbmelden() { Cloud._lk = null; L.abmelden(); },
    // Ergebnisse (Schema systemwerk)
    rest: (pfad, opt) => LK.rest(pfad, opt, SCHEMA),
    // Zugänge der eigenen Lerngruppen für Systemwerk, im früheren "profil"-Format
    async profile() {
      const rows = await LK.rest('zugang?tool=eq.' + TOOL + '&select=id,code,aktiv,erstellt,mitglied(alias,position,lerngruppe(id,name))', null, 'kern');
      return rows.map(r => ({
        id: r.id, code: r.code, aktiv: r.aktiv, erstellt: r.erstellt,
        klasse: r.mitglied && r.mitglied.lerngruppe ? r.mitglied.lerngruppe.name : '',
        gruppe: r.mitglied && r.mitglied.lerngruppe ? r.mitglied.lerngruppe.id : '',
        name: r.mitglied && r.mitglied.alias ? r.mitglied.alias : '',
        position: r.mitglied ? r.mitglied.position : 0
      })).sort((a, b) => a.klasse.localeCompare(b.klasse, 'de', { numeric: true }) || a.position - b.position);
    },
    // Einstellungen je Lerngruppe: { <lerngruppe>: { kolonie } }
    async gruppen() {
      const rows = await LK.rest('gruppe?select=lerngruppe,kolonie', null, SCHEMA);
      const m = {}; for (const r of rows || []) m[r.lerngruppe] = r; return m;
    },
    kolonieFreigeben: (gruppe, frei) => LK.rest('gruppe?on_conflict=lerngruppe', {
      method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({ lerngruppe: gruppe, kolonie: !!frei, geaendert: new Date().toISOString() })
    }, SCHEMA),
    sperren: (id, aktiv) => LK.rest('zugang?id=eq.' + id, { method: 'PATCH', body: JSON.stringify({ aktiv }) }, 'kern'),
    codeNeu: (id) => LK.funktion({ aktion: 'code_neu', zugang: id }),
    entfernen: (id) => LK.funktion({ aktion: 'entfernen', zugang: id })
  };
  SW.Cloud = Cloud;
})(typeof window !== 'undefined' ? window : globalThis);
