/* Systemwerk – Welt 9: Blockchain
 * Neue Konzepte: Listen durchlaufen, Summe/Akkumulator, Hash als Fingerabdruck, Verkettung, Proof of Work,
 * Maximum suchen (Konsens), Validierung.
 * Jede Testkarte hat andere Daten – das Programm muss allgemein funktionieren.
 * Kern (alle Schulformen): Level 1–5 · Erweiterung: Level 6–8
 */
(function (global) {
  'use strict';
  const SW = global.SW = global.SW || {};
  SW.LEVELS = SW.LEVELS || [];
  const H = SW.hash, BH = SW.blockHash;

  const NODE = [{ id: 'K1', kind: 'ledger', x: 0, y: 0, label: 'Knoten K1' }];
  const base = { map: ['.'], legend: {}, agents: NODE, win: { type: 'output' }, liveCheck: false, message: '', maxTicks: 3000 };
  function level(def) {
    const v = def.variants;
    return Object.assign({}, base, def, { ledger: v[0].ledger, expected: v[0].expected });
  }
  const tx = list => list.map(([from, to, amount]) => ({ from, to, amount }));
  const sum = l => l.reduce((s, t) => s + t.amount, 0);
  function balance(l, who, start) { let k = start; for (const t of l) { if (t.to === who) k += t.amount; if (t.from === who) k -= t.amount; } return k; }
  // gültige Kette bauen (optional mit Proof of Work)
  function chain(datas, pow) {
    const out = []; let prev = 0;
    for (const data of datas) {
      const b = { data, prev, nonce: pow ? 0 : '' };
      if (pow) while (BH(b) >= pow) b.nonce++;
      b.hash = BH(b); out.push(b); prev = b.hash;
    }
    return out;
  }
  const mine = (data, limit) => { let n = 0; while (H(data + n) >= limit) n++; return n; };

  const TX1 = tx([['ALI', 'BEN', 5], ['BEN', 'CARA', 3], ['CARA', 'ALI', 8], ['ALI', 'DANA', 2], ['DANA', 'BEN', 6]]);
  const TX2 = tx([['BEN', 'ALI', 12], ['ALI', 'CARA', 4], ['CARA', 'DANA', 9], ['DANA', 'ALI', 1], ['ALI', 'BEN', 7], ['BEN', 'CARA', 2], ['CARA', 'ALI', 5]]);
  const TX3 = tx([['DANA', 'CARA', 10], ['CARA', 'BEN', 4], ['ALI', 'CARA', 6]]);

  const DATA = ['ALI AN BEN 5', 'BEN AN CARA 3', 'CARA AN ALI 8', 'ALI AN DANA 2', 'DANA AN BEN 6', 'BEN AN ALI 1'];
  function tampered(i, newData, rehash) {
    const c = chain(DATA);
    c[i - 1].data = newData;
    if (rehash) c[i - 1].hash = BH(c[i - 1]);
    return { ledger: { blocks: c }, expected: String(i) };
  }
  function firstOverspend(l, who, start) {
    let k = start;
    for (let i = 0; i < l.length; i++) {
      const t = l[i];
      if (t.from === who) { if (t.amount > k) return i + 1; k -= t.amount; }
      if (t.to === who) k += t.amount;
    }
    return null;
  }
  const chains = list => list.map(([len, valid]) => ({ len, valid }));
  const bestChain = l => { let best = -1, nr = 0; l.forEach((c, i) => { if (c.valid && c.len > best) { best = c.len; nr = i + 1; } }); return String(nr); };

  // Level 8: gemischte Fehler in einer Kette mit Proof of Work (Hash < 100)
  const D8 = ['START', 'ALI AN BEN 5', 'BEN AN CARA 3', 'CARA AN ALI 8', 'ALI AN DANA 2', 'DANA AN BEN 6'];
  function broken8(kind, i) {
    const c = chain(D8, 100), b = c[i - 1];
    if (kind === 'data') b.data = b.data.replace(/\d+$/, '50');
    if (kind === 'nonce') b.nonce += 1;
    if (kind === 'nopow') {   // Daten geändert, Hash neu berechnet – aber ohne Arbeitsnachweis
      b.data = b.data.replace(/\d+$/, '90');
      let k = 0; while (BH(b) < 100) { b.data = b.data.replace(/\d+$/, String(90 + (++k))); }
      b.hash = BH(b);
    }
    return { ledger: { blocks: c }, expected: String(i) };
  }

  SW.LEVELS.push(
    level({
      id: 'w9-l1', world: 'w9', nr: 1,
      title: 'Kassenbuch', concept: 'Liste durchlaufen · Summe',
      story: 'Eine Kryptowährung ist zuerst einmal ein Kassenbuch: eine Liste von Überweisungen. Wie viele Coins wurden insgesamt bewegt?',
      goal: 'Berechne die Summe aller Beträge und schreibe sie in die Ausgabe.',
      info: [
        'Die Transaktionen sind nummeriert: Nr. 1, Nr. 2 … <b>Anzahl Transaktionen</b> sagt, wie viele es sind.',
        'Mit <b>zähle i von 1 bis Anzahl</b> kommst du an jede Transaktion: <b>Transaktion Nr. i · Betrag</b>.',
        'Addiere alles in einer Variable <b>summe</b> – und schreibe sie am Ende.'
      ],
      variants: [{ ledger: { tx: TX1 }, expected: String(sum(TX1)) }, { ledger: { tx: TX2 }, expected: String(sum(TX2)) }, { ledger: { tx: TX3 }, expected: String(sum(TX3)) }],
      vars: ['i', 'summe'],
      blocks: ['sw_for', 'sw_set_var', 'sw_change_var', 'sw_var', 'sw_num', 'sw_tx_count', 'sw_tx_get', 'sw_write'],
      par: { blocks: 4, ticks: 40 },
      hints: ['setze summe auf 0 · zähle i von 1 bis Anzahl Transaktionen: […] · schreibe summe', 'In der Schleife: ändere summe um (Transaktion Nr. i · Betrag).']
    }),
    level({
      id: 'w9-l2', world: 'w9', nr: 2,
      title: 'Kontostand', concept: 'Liste · Bedingung',
      story: 'Es gibt keine Bank, die Kontostände speichert. Jeder Knoten rechnet sie selbst aus dem Kassenbuch aus.',
      goal: 'ALI hatte am Anfang 20 Coins. Berechne den Kontostand von ALI nach allen Transaktionen.',
      info: [
        'Bekommt ALI Coins (<b>Empfänger</b> = „ALI“), steigt der Kontostand. Schickt ALI Coins (<b>Absender</b> = „ALI“), sinkt er.',
        'Alle anderen Transaktionen ändern ALIs Konto nicht.'
      ],
      variants: [{ ledger: { tx: TX1 }, expected: String(balance(TX1, 'ALI', 20)) }, { ledger: { tx: TX2 }, expected: String(balance(TX2, 'ALI', 20)) }, { ledger: { tx: TX3 }, expected: String(balance(TX3, 'ALI', 20)) }],
      vars: ['i', 'konto'],
      blocks: ['sw_for', 'sw_if', 'sw_compare', 'sw_text', 'sw_set_var', 'sw_change_var', 'sw_var', 'sw_num', 'sw_arith', 'sw_tx_count', 'sw_tx_get', 'sw_write'],
      par: { blocks: 7, ticks: 50 },
      hints: ['setze konto auf 20 – dann alle Transaktionen durchgehen.', 'falls Transaktion Nr. i · Empfänger = „ALI“ → ändere konto um Betrag', 'falls … Absender = „ALI“ → ändere konto um 0 − Betrag']
    }),
    level({
      id: 'w9-l3', world: 'w9', nr: 3,
      title: 'Fingerabdruck', concept: 'Hash · Vergleich',
      story: 'Die Einträge werden in Blöcken gespeichert. Jeder Block hat einen Hash – eine Prüfzahl, die aus seinem Inhalt berechnet wird. Ändert jemand nur ein Zeichen, passt der Hash nicht mehr.',
      goal: 'Ein Betrüger hat einen Block verändert. Finde ihn und schreibe seine Nummer.',
      info: [
        '<b>gespeicherter Hash</b>: die Prüfzahl, die beim Anlegen des Blocks gespeichert wurde.',
        '<b>berechneter Hash</b>: die Prüfzahl, die sich jetzt aus dem Inhalt ergibt.',
        'Stimmen beide nicht überein, wurde der Block nachträglich verändert.'
      ],
      variants: [tampered(3, 'CARA AN ALI 80'), tampered(5, 'DANA AN ALI 6'), tampered(2, 'BEN AN CARA 30')],
      vars: ['i'],
      blocks: ['sw_for', 'sw_if', 'sw_compare', 'sw_var', 'sw_num', 'sw_bl_count', 'sw_bl_get', 'sw_write'],
      par: { blocks: 3, ticks: 30 },
      hints: ['Gehe alle Blöcke durch und vergleiche die beiden Hash-Werte.', 'falls Block Nr. i · gespeicherter Hash ≠ Block Nr. i · berechneter Hash → schreibe i']
    }),
    level({
      id: 'w9-l4', world: 'w9', nr: 4,
      title: 'Verkettung', concept: 'Kette · Vorgänger',
      story: 'Der Betrüger hat dazugelernt: Er ändert einen Block und berechnet den Hash einfach neu. Aber jeder Block speichert auch den Hash seines Vorgängers – das ist die Kette.',
      goal: 'Finde den veränderten Block und schreibe seine Nummer.',
      info: [
        'Block 1 hat den Vorgänger 0. Ab Block 2 muss <b>Vorgänger</b> genau dem gespeicherten Hash des Blocks davor entsprechen.',
        'Wird ein Block verändert, passt der Vorgänger im <b>nächsten</b> Block nicht mehr. Welche Nummer musst du dann schreiben?',
        'Darum ist eine Blockchain so schwer zu fälschen: Man müsste alle folgenden Blöcke mitändern.'
      ],
      variants: [tampered(3, 'CARA AN ALI 80', true), tampered(1, 'ALI AN BEN 50', true), tampered(5, 'DANA AN ALI 6', true)],
      vars: ['i'],
      blocks: ['sw_for', 'sw_if', 'sw_compare', 'sw_var', 'sw_num', 'sw_arith', 'sw_bl_count', 'sw_bl_get', 'sw_write'],
      par: { blocks: 3, ticks: 30 },
      hints: ['Vergleiche den Vorgänger von Block i mit dem gespeicherten Hash von Block i − 1.', 'zähle i von 2 bis Anzahl Blöcke: falls Block Nr. i · Vorgänger ≠ Block Nr. (i − 1) · gespeicherter Hash → schreibe i − 1']
    }),
    level({
      id: 'w9-l5', world: 'w9', nr: 5,
      title: 'Mining', concept: 'Proof of Work · Schleife mit Bedingung',
      story: 'Damit niemand die Kette einfach neu berechnen kann, muss jeder neue Block „Arbeit“ beweisen: Man sucht eine Zahl (Nonce), sodass der Hash von Daten + Nonce kleiner als 100 ist. Das geht nur durch Ausprobieren.',
      goal: 'Finde die kleinste Nonce (ab 0), für die Hash(Daten verbunden mit Nonce) < 100 ist, und schreibe sie.',
      info: [
        '<b>Hash von …</b> berechnet die Prüfzahl (0 bis 999) für einen beliebigen Text.',
        '<b>verbinde</b> hängt zwei Werte aneinander: verbinde „ABC“ und 7 → „ABC7“.',
        'Probiere 0, 1, 2, 3 … – bis der Hash klein genug ist. Genau das machen Miner millionenfach pro Sekunde.'
      ],
      variants: ['BEN AN CARA 3', 'ALI AN DANA 2', 'CARA AN BEN 7'].map(d => ({ ledger: { blocks: [{ data: d, prev: 0, nonce: '', hash: '' }] }, expected: String(mine(d, 100)) })),
      vars: ['n'],
      blocks: ['sw_until', 'sw_compare', 'sw_set_var', 'sw_change_var', 'sw_var', 'sw_num', 'sw_hash', 'sw_join', 'sw_bl_get', 'sw_write'],
      maxTicks: 4000,
      par: { blocks: 4, ticks: 170 },
      hints: ['setze n auf 0 · wiederhole bis Hash(verbinde(Daten, n)) < 100: ändere n um 1 · schreibe n', 'Die Daten: Block Nr. 1 · Daten']
    }),
    level({
      id: 'w9-l6', world: 'w9', nr: 6, extension: true,
      title: 'Doppelt ausgeben', concept: 'Validierung · Abbruch',
      story: 'ALI versucht zu betrügen: Er gibt dieselben Coins zweimal aus (Double Spend). Jeder Knoten muss das erkennen und die ungültige Transaktion ablehnen.',
      goal: 'ALI startet mit 10 Coins. Finde die erste Transaktion, bei der ALI mehr ausgibt, als er hat. Schreibe ihre Nummer – nur diese eine.',
      info: [
        'Gehe die Transaktionen der Reihe nach durch und führe ALIs Kontostand mit.',
        'Ist ALI Absender und der Betrag größer als sein Kontostand: Nummer schreiben und <b>stoppe</b>.'
      ],
      variants: [
        tx([['ALI', 'BEN', 6], ['CARA', 'ALI', 2], ['ALI', 'DANA', 7], ['BEN', 'ALI', 3]]),
        tx([['BEN', 'ALI', 5], ['ALI', 'CARA', 12], ['ALI', 'BEN', 3], ['ALI', 'DANA', 1], ['DANA', 'CARA', 4], ['ALI', 'BEN', 2]]),
        tx([['ALI', 'CARA', 10], ['BEN', 'ALI', 4], ['ALI', 'DANA', 5]])
      ].map(l => ({ ledger: { tx: l }, expected: String(firstOverspend(l, 'ALI', 10)) })),
      vars: ['i', 'konto'],
      blocks: ['sw_for', 'sw_if', 'sw_if_else', 'sw_compare', 'sw_and', 'sw_text', 'sw_set_var', 'sw_change_var', 'sw_var', 'sw_num', 'sw_arith', 'sw_tx_count', 'sw_tx_get', 'sw_write', 'sw_stop'],
      par: { blocks: 9, ticks: 40 },
      hints: ['Erst prüfen, dann abbuchen: falls Absender = „ALI“ und Betrag > konto → schreibe i · stoppe', 'Sonst den Kontostand wie in Level 2 anpassen.']
    }),
    level({
      id: 'w9-l7', world: 'w9', nr: 7, extension: true,
      title: 'Konsens', concept: 'Maximum suchen',
      story: 'Mehrere Knoten haben unterschiedliche Versionen der Kette. Die Regel im Netz: Es gilt die längste gültige Kette – denn in ihr steckt die meiste Arbeit.',
      goal: 'Schreibe die Nummer der längsten gültigen Kette.',
      info: [
        '<b>Kette Nr. k · Länge</b> und <b>Kette Nr. k · gültig</b> beschreiben jede Version.',
        'Merke dir in Variablen die bisher beste Länge und ihre Nummer. Ungültige Ketten werden übersprungen.'
      ],
      variants: [chains([[5, true], [7, false], [6, true], [4, true]]), chains([[9, true], [3, true], [8, true]]), chains([[2, false], [4, true], [9, false], [5, true], [3, true]])]
        .map(l => ({ ledger: { chains: l }, expected: bestChain(l) })),
      vars: ['k', 'beste', 'nr'],
      blocks: ['sw_for', 'sw_if', 'sw_compare', 'sw_and', 'sw_set_var', 'sw_var', 'sw_num', 'sw_ch_count', 'sw_ch_get', 'sw_write'],
      par: { blocks: 7, ticks: 30 },
      hints: ['setze beste auf 0 · zähle k …: falls gültig und Länge > beste → setze beste auf Länge, setze nr auf k', 'Am Ende: schreibe nr']
    }),
    level({
      id: 'w9-l8', world: 'w9', nr: 8, extension: true,
      title: 'Blockchain-Prüfer', concept: 'System · frei',
      story: 'Dein Knoten bekommt eine Kette mit Arbeitsnachweis. Ein Block ist nur gültig, wenn alles stimmt: Hash, Verkettung und Proof of Work.',
      goal: 'Schreibe die Nummer des ersten ungültigen Blocks.',
      info: [
        'Ein Block ist gültig, wenn: gespeicherter Hash = berechneter Hash, Vorgänger = gespeicherter Hash des Blocks davor (bei Block 1: 0) und der Hash kleiner als 100 ist.',
        'Der berechnete Hash enthält jetzt auch die <b>Nonce</b>.',
        'Es gibt viele Lösungen – auch eigene Blöcke helfen.'
      ],
      variants: [broken8('data', 3), broken8('nopow', 4), broken8('nonce', 2), broken8('data', 6)],
      vars: ['i', 'vorher'],
      blocks: ['sw_for', 'sw_if', 'sw_if_else', 'sw_compare', 'sw_and', 'sw_not', 'sw_set_var', 'sw_var', 'sw_num', 'sw_arith', 'sw_bl_count', 'sw_bl_get', 'sw_write', 'sw_stop', 'sw_def', 'sw_call'],
      par: { blocks: 9, ticks: 30 },
      hints: ['setze vorher auf 0 · zähle i …: falls Block ungültig → schreibe i · stoppe · sonst: setze vorher auf gespeicherten Hash', 'ungültig = (gespeichert ≠ berechnet) oder (Vorgänger ≠ vorher) oder (gespeichert ≥ 100)']
    })
  );
})(typeof window !== 'undefined' ? window : globalThis);
