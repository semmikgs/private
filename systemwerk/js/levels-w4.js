/* Systemwerk – Welt 4: Kryptografie
 * Neue Konzepte: Schleife über Text, Zeichen ↔ Zahl, Verschiebung, Rest (mod), Zählschleife, Akkumulator.
 * Jede Testkarte ist eine Nachricht; die Ausgabe muss exakt stimmen.
 * Kern (alle Schulformen): Level 1–5 · Erweiterung: Level 6–8
 */
(function (global) {
  'use strict';
  const SW = global.SW = global.SW || {};
  SW.LEVELS = SW.LEVELS || [];

  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const isL = c => A.indexOf(c) >= 0;
  const caesar = (t, k) => [...t].map(c => isL(c) ? A[(((A.indexOf(c) + k) % 26) + 26) % 26] : c).join('');
  function vigenere(t, key) {
    let i = 0;
    return [...t].map(c => {
      if (!isL(c)) return c;
      const k = A.indexOf(key[i % key.length]); i++;
      return A[(A.indexOf(c) + k) % 26];
    }).join('');
  }
  const countE = t => [...t].filter(c => c === 'E').length;
  const checksum = t => [...t].reduce((s, c) => s + (isL(c) ? A.indexOf(c) + 1 : 0), 0) % 100;

  const MACHINE = [{ id: 'K1', kind: 'cipher', x: 0, y: 0, label: 'Chiffriermaschine' }];
  const base = { map: ['.'], legend: {}, agents: MACHINE, win: { type: 'output' }, maxTicks: 6000 };
  const cards = list => list.map(([message, expected, presetVars]) => ({ message, expected, presetVars }));
  function level(def) {
    const v = def.variants;
    return Object.assign({}, base, def, { message: v[0].message, expected: v[0].expected, presetVars: v[0].presetVars });
  }

  const P1 = ['HALLO MARS', 'STATION BEREIT', 'FUNKKONTAKT HERGESTELLT'];
  const P2 = ['TREFFEN AM KRATER', 'ROVER STARTET', 'EIS GEFUNDEN!'];
  const P3 = ['LANDUNG UM ACHT', 'SAUERSTOFF REICHT', 'SIGNAL VERSTANDEN'];
  const P4 = [['NEUE KOORDINATEN', 5], ['ANTENNE AUSRICHTEN', 11], ['ALLES IN ORDNUNG', 20]];
  const P5 = ['DIESE NACHRICHT ENTHAELT VIELE E', 'STURM ZIEHT AUF', 'WIR SEHEN UNS BEI DER BASIS'];
  const P6 = [['ZIEL IST MARS', 7], ['RUECKFLUG VOM MARS', 19], ['MARS RUFT ERDE', 2]];
  const P7 = ['GEHEIME BOTSCHAFT', 'ROVER ZWEI MELDET SICH', 'KEINE GEFAHR'];
  const P8 = ['ZAHLE DREI KISTEN', 'ZAHLE DREI KISTEM', 'ENERGIE BEI ACHTZIG PROZENT'];

  SW.LEVELS.push(
    level({
      id: 'w4-l1', world: 'w4', nr: 1,
      title: 'Funkspruch', concept: 'Schleife über Text',
      story: 'Die Funkzentrale empfängt Nachrichten vom Mars. Die Chiffriermaschine soll sie weiterleiten – Zeichen für Zeichen.',
      goal: 'Übertrage jede Nachricht unverändert in die Ausgabe.',
      info: [
        'Ein <b>Text</b> ist eine Kette aus Zeichen: Buchstaben, Leerzeichen, Satzzeichen.',
        '<b>für jeden Buchstaben der Nachricht</b> geht die Nachricht von vorne nach hinten durch. Im Inneren ist <b>Buchstabe</b> das aktuelle Zeichen.',
        'Das Programm wird mit drei verschiedenen Nachrichten getestet.'
      ],
      variants: cards(P1.map(p => [p, p])),
      blocks: ['sw_foreach', 'sw_write', 'sw_letter', 'sw_text'],
      par: { blocks: 2, ticks: 200 },
      hints: ['Du brauchst nur zwei Befehle.', 'Schreibe in der Schleife das aktuelle Zeichen in die Ausgabe.', 'für jeden Buchstaben: schreibe Buchstabe']
    }),
    level({
      id: 'w4-l2', world: 'w4', nr: 2,
      title: 'Caesar', concept: 'Zeichen verändern',
      story: 'Schon Julius Caesar verschlüsselte Botschaften: Jeder Buchstabe wird im Alphabet um 3 Stellen verschoben. Aus A wird D, aus B wird E … und aus X wird A.',
      goal: 'Verschlüssele jede Nachricht mit der Caesar-Verschiebung 3.',
      info: [
        '<b>verschiebe … um 3</b> macht aus einem Buchstaben den Buchstaben 3 Stellen weiter. Nach Z geht es wieder bei A los.',
        'Achtung: Leerzeichen und Satzzeichen (z. B. „!“) kann man nicht verschieben – sie bleiben, wie sie sind. Eine Testkarte enthält ein Ausrufezeichen.',
        'Mit <b>falls … ist Buchstabe?</b> unterscheidest du die beiden Fälle.'
      ],
      variants: cards(P2.map(p => [p, caesar(p, 3)])),
      blocks: ['sw_foreach', 'sw_write', 'sw_letter', 'sw_shift', 'sw_num', 'sw_if_else', 'sw_isletter', 'sw_text'],
      par: { blocks: 4, ticks: 190 },
      hints: ['Probiere zuerst nur „schreibe verschiebe Buchstabe um 3“ – was passiert beim Leerzeichen?', 'Unterscheide: Ist es ein Buchstabe, verschiebe ihn – sonst schreibe ihn unverändert.', 'für jeden Buchstaben: [falls Buchstabe ist Buchstabe?: schreibe verschiebe Buchstabe um 3 – sonst: schreibe Buchstabe]']
    }),
    level({
      id: 'w4-l3', world: 'w4', nr: 3,
      title: 'Entschlüsseln', concept: 'Umkehrung',
      story: 'Die Basis antwortet verschlüsselt mit Caesar 3. Jetzt musst du die Nachricht lesbar machen.',
      goal: 'Entschlüssele die empfangenen Nachrichten.',
      info: [
        'Entschlüsseln ist der umgekehrte Weg: Wer um 3 nach vorne verschoben hat, muss um 3 <b>zurück</b> verschieben.',
        'Zurück verschieben heißt: um <b>−3</b> verschieben. (Um 23 nach vorne geht übrigens auch – warum?)'
      ],
      variants: cards(P3.map(p => [caesar(p, 3), p])),
      blocks: ['sw_foreach', 'sw_write', 'sw_letter', 'sw_shift', 'sw_num', 'sw_if_else', 'sw_isletter'],
      par: { blocks: 4, ticks: 215 },
      hints: ['Das Programm aus Level 2 ist fast richtig.', 'Ändere nur die Verschiebung.', 'verschiebe Buchstabe um −3 (oder um 23)']
    }),
    level({
      id: 'w4-l4', world: 'w4', nr: 4,
      title: 'Geheimer Schlüssel', concept: 'Variable als Schlüssel',
      story: 'Caesar 3 ist zu leicht zu erraten. Ab jetzt wird jede Nachricht mit einem anderen Schlüssel verschlüsselt. Der Schlüssel steht in der Variable <i>schlüssel</i>.',
      goal: 'Verschlüssele jede Nachricht mit dem Schlüssel aus der Variable.',
      info: [
        'Auf jeder Testkarte hat <b>schlüssel</b> einen anderen Wert – du siehst ihn rechts in der Anzeige.',
        'Statt einer festen Zahl setzt du die Variable in den Verschiebe-Block. So funktioniert dein Programm mit <b>jedem</b> Schlüssel.',
        'Genau so arbeitet echte Verschlüsselung: Das Verfahren ist bekannt, geheim ist nur der Schlüssel.'
      ],
      variants: cards(P4.map(([p, k]) => [p, caesar(p, k), { 'schlüssel': k }])),
      vars: ['schlüssel'],
      blocks: ['sw_foreach', 'sw_write', 'sw_letter', 'sw_shift', 'sw_num', 'sw_var', 'sw_if_else', 'sw_isletter'],
      par: { blocks: 4, ticks: 215 },
      hints: ['Das Programm aus Level 2 ist die Grundlage.', 'Ersetze die 3 durch den Variablenblock „schlüssel“.', 'falls Buchstabe ist Buchstabe?: schreibe verschiebe Buchstabe um schlüssel – sonst: schreibe Buchstabe']
    }),
    level({
      id: 'w4-l5', world: 'w4', nr: 5,
      title: 'Häufigkeit', concept: 'Zähler · Bedingung',
      story: 'Wie knackt man eine Verschlüsselung ohne Schlüssel? Im Deutschen ist E der häufigste Buchstabe. Wer zählt, findet Spuren.',
      goal: 'Zähle, wie oft der Buchstabe E in der Nachricht vorkommt, und schreibe die Anzahl in die Ausgabe.',
      info: [
        'Eine Variable als <b>Zähler</b>: Am Anfang auf 0 setzen, bei jedem Treffer um 1 erhöhen.',
        'Vergleiche den aktuellen Buchstaben mit dem Text <b>„E“</b>.',
        'Erst wenn die Schleife fertig ist, schreibst du das Ergebnis in die Ausgabe.'
      ],
      variants: cards(P5.map(p => [p, String(countE(p))])),
      vars: ['anzahl'],
      blocks: ['sw_foreach', 'sw_write', 'sw_letter', 'sw_text', 'sw_if', 'sw_compare', 'sw_set_var', 'sw_change_var', 'sw_var', 'sw_num'],
      par: { blocks: 5, ticks: 170 },
      hints: ['Setze den Zähler vor der Schleife auf 0.', 'In der Schleife: falls Buchstabe = „E“ → ändere anzahl um 1.', 'setze anzahl auf 0 · für jeden Buchstaben: [falls Buchstabe = „E“: ändere anzahl um 1] · schreibe anzahl']
    }),
    level({
      id: 'w4-l6', world: 'w4', nr: 6, extension: true,
      title: 'Brute Force', concept: 'verschachtelte Schleifen',
      story: 'Ein abgefangener Funkspruch mit unbekanntem Schlüssel. Bekannt ist nur: Das Wort MARS kommt darin vor.',
      goal: 'Probiere alle Schlüssel durch, bis MARS in der Ausgabe steht – dann stoppe.',
      info: [
        'Eine <b>Zählschleife</b> „zähle k von 1 bis 25“ probiert jeden möglichen Schlüssel.',
        'Für jeden Versuch: Ausgabe leeren, ganze Nachricht mit −k entschlüsseln, prüfen ob <b>„MARS“</b> enthalten ist.',
        'Eine Schleife in einer Schleife – das nennt man <b>verschachtelt</b>. Computer knacken so kurze Schlüssel in Sekundenbruchteilen.'
      ],
      variants: cards(P6.map(([p, k]) => [caesar(p, k), p])),
      liveCheck: false,
      vars: ['k'],
      blocks: ['sw_for', 'sw_foreach', 'sw_write', 'sw_clear', 'sw_stop', 'sw_letter', 'sw_text', 'sw_shift', 'sw_num', 'sw_var',
        'sw_arith', 'sw_if', 'sw_if_else', 'sw_isletter', 'sw_outcontains'],
      maxTicks: 12000,
      par: { blocks: 8, ticks: 2000 },
      hints: ['Außen: zähle k von 1 bis 25. Innen: das Entschlüssel-Programm aus Level 3 mit −k.', 'Vor jedem Versuch die Ausgabe leeren, nach jedem Versuch prüfen.', 'zähle k von 1 bis 25: [leere Ausgabe · für jeden Buchstaben: (…verschiebe um 0 − k…) · falls Ausgabe enthält „MARS“: stoppe]']
    }),
    level({
      id: 'w4-l7', world: 'w4', nr: 7, extension: true,
      title: 'Vigenère', concept: 'Rest (mod) · Index',
      story: 'Im 16. Jahrhundert galt sie als unknackbar: Jeder Buchstabe wird mit einem anderen Schlüssel verschoben – reihum aus dem Schlüsselwort.',
      goal: 'Verschlüssele mit dem Schlüsselwort aus der Variable <i>wort</i> (Leerzeichen bleiben, sie zählen nicht mit).',
      info: [
        'Schlüsselwort <b>KEY</b>: 1. Buchstabe um K (=10), 2. um E (=4), 3. um Y (=24), 4. wieder um K …',
        '<b>Position von</b> liefert die Stelle im Alphabet: A = 0, B = 1 … Z = 25.',
        'Mit <b>i mod 3</b> („Rest beim Teilen durch 3“) läuft ein Zähler immer im Kreis: 0, 1, 2, 0, 1, 2 …'
      ],
      variants: cards(P7.map(p => [p, vigenere(p, 'KEY'), { wort: 'KEY' }])),
      vars: ['i', 'wort'],
      blocks: ['sw_foreach', 'sw_write', 'sw_letter', 'sw_shift', 'sw_pos', 'sw_charat', 'sw_len', 'sw_num', 'sw_text', 'sw_var',
        'sw_arith', 'sw_if_else', 'sw_isletter', 'sw_set_var', 'sw_change_var'],
      par: { blocks: 6, ticks: 220 },
      hints: ['Du brauchst einen Zähler i, der nur bei Buchstaben weiterzählt.', 'Der Schlüsselbuchstabe ist: Zeichen (i mod Länge von wort) + 1 von wort.', 'schreibe verschiebe Buchstabe um Position von (Zeichen ((i mod Länge von wort) + 1) von wort) · ändere i um 1']
    }),
    level({
      id: 'w4-l8', world: 'w4', nr: 8, extension: true,
      title: 'Prüfsumme', concept: 'Akkumulator',
      story: 'Wurde die Nachricht unterwegs verändert? Eine Prüfsumme verrät es: Sender und Empfänger rechnen dieselbe Zahl aus.',
      goal: 'Berechne die Prüfsumme: Summe aller Buchstabenwerte (A = 1 … Z = 26), davon der Rest bei Division durch 100.',
      info: [
        'Eine Variable, die Werte <b>aufsammelt</b>, heißt Akkumulator: Start bei 0, bei jedem Buchstaben etwas dazu.',
        'Testkarte 1 und 2 unterscheiden sich nur in einem Buchstaben – die Prüfsumme deckt die Manipulation auf.',
        'Diese Idee steckt auch in Blockchains: Jeder Block enthält eine Prüfzahl seines Inhalts.'
      ],
      variants: cards(P8.map(p => [p, String(checksum(p))])),
      vars: ['summe'],
      blocks: ['sw_foreach', 'sw_write', 'sw_letter', 'sw_pos', 'sw_num', 'sw_var', 'sw_arith', 'sw_if', 'sw_isletter', 'sw_set_var', 'sw_change_var'],
      par: { blocks: 5, ticks: 150 },
      hints: ['Setze summe auf 0 und erhöhe sie nur bei Buchstaben.', 'Der Wert eines Buchstabens ist Position von Buchstabe + 1.', 'setze summe auf 0 · für jeden Buchstaben: [falls ist Buchstabe: ändere summe um (Position + 1)] · schreibe summe mod 100']
    })
  );
})(typeof window !== 'undefined' ? window : globalThis);
