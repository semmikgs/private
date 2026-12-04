/* Systemwerk – Welt 8: Netzwerke
 * Neue Konzepte: Pakete, Adressen, Router, Weiterleiten nach Regeln, Routingtabelle, Firewall, TTL, Lastverteilung, Ausfallsicherheit.
 * Jeder programmierbare Router hat ein eigenes Programm (wie die Geräte in Welt 1).
 * Kern (alle Schulformen): Level 1–5 · Erweiterung: Level 6–8
 */
(function (global) {
  'use strict';
  const SW = global.SW = global.SW || {};
  SW.LEVELS = SW.LEVELS || [];

  // Router mit Programm → Gerät (Tab) im Editor
  const routers = (...ids) => ids.map(id => ({ id, kind: 'router', x: 0, y: 0, label: 'Router ' + id }));
  const base = { map: ['.'], legend: {}, win: { type: 'net' }, maxTicks: 600 };
  const L = def => Object.assign({}, base, def);
  const NET = ['sw_recv', 'sw_send', 'sw_num'];
  // n Pakete von „from“ nach den Zielen der Liste, alle „gap“ Takte
  const stream = (from, tos, gap, t0, extra) => tos.map((to, i) => [(t0 || 2) + i * (gap || 6), from, to, extra ? extra(to, i) : undefined]);

  SW.LEVELS.push(
    L({
      id: 'w8-l1', world: 'w8', nr: 1,
      title: 'Weiterleiten', concept: 'Paket · Port',
      story: 'Im Netzwerk reisen Daten in kleinen Paketen. Der Router R1 verbindet Rechner A mit Rechner B – aber nur, wenn du ihn programmierst.',
      goal: 'Leite alle 5 Pakete von A an B weiter.',
      info: [
        'Jede Leitung steckt an einem <b>Port</b> (Anschluss) des Routers. Die Nummern stehen an den Leitungen.',
        '<b>warte auf Paket</b> nimmt das nächste ankommende Paket an. <b>sende an Port</b> schickt es über die Leitung an diesem Port weiter.',
        'Ein Router bearbeitet immer ein Paket nach dem anderen.'
      ],
      net: {
        nodes: { A: { type: 'host', x: 12, y: 30 }, R1: { type: 'router', x: 50, y: 30 }, B: { type: 'host', x: 88, y: 30 } },
        links: [['A', 'R1:1'], ['R1:2', 'B']]
      },
      agents: routers('R1'),
      traffic: stream('A', ['B', 'B', 'B', 'B', 'B'], 6),
      blocks: NET.concat(['sw_repeat', 'sw_forever']),
      par: { blocks: 3, ticks: 40 },
      hints: ['Für jedes Paket: warte auf Paket, dann sende an Port 2.', 'wiederhole 5 mal: [warte auf Paket · sende an Port 2]']
    }),
    L({
      id: 'w8-l2', world: 'w8', nr: 2,
      title: 'Verzweigung', concept: 'Entscheidung nach Adresse',
      story: 'Jetzt hängen zwei Rechner hinter dem Router. Jedes Paket trägt seine Zieladresse – der Router muss sie lesen und richtig entscheiden.',
      goal: 'Stelle jedes Paket beim richtigen Rechner zu (B oder C).',
      info: [
        'Der Sensor <b>Ziel</b> liefert die Zieladresse des aktuellen Pakets, z. B. „B“.',
        'Vergleiche sie mit einem Text-Block: <b>Ziel = „B“</b>.',
        'Es wird mit mehreren Testkarten geprüft – die Reihenfolge der Pakete ändert sich.'
      ],
      net: {
        nodes: { A: { type: 'host', x: 12, y: 30 }, R1: { type: 'router', x: 50, y: 30 }, B: { type: 'host', x: 88, y: 12 }, C: { type: 'host', x: 88, y: 48 } },
        links: [['A', 'R1:1'], ['R1:2', 'B'], ['R1:3', 'C']]
      },
      agents: routers('R1'),
      traffic: stream('A', ['B', 'C', 'C', 'B', 'C', 'B'], 5),
      variants: [{}, { traffic: stream('A', ['C', 'C', 'B', 'C', 'B', 'B'], 5) }, { traffic: stream('A', ['B', 'B', 'B', 'C', 'C', 'C'], 5) }],
      blocks: NET.concat(['sw_forever', 'sw_repeat', 'sw_if', 'sw_if_else', 'sw_compare', 'sw_text', 'sw_s_pdest']),
      par: { blocks: 5, ticks: 120 },
      hints: ['wiederhole fortlaufend: warte auf Paket – dann entscheiden.', 'falls Ziel = „B“ → sende an Port 2, sonst → sende an Port 3']
    }),
    L({
      id: 'w8-l3', world: 'w8', nr: 3,
      title: 'Zwei Router', concept: 'verteiltes System',
      story: 'Zwei Gebäude, zwei Router. Pakete, die ins andere Gebäude müssen, gehen über die Verbindung zwischen R1 und R2.',
      goal: 'Programmiere beide Router so, dass alle Pakete ankommen.',
      info: [
        'Jeder Router hat sein eigenes Programm – wechsle oben über die Reiter.',
        'Ein Router muss nicht jeden Rechner einzeln kennen: Alles, was nicht bei ihm angeschlossen ist, schickt er zum anderen Router.',
        'Das ist eine <b>Standardroute</b>.'
      ],
      net: {
        nodes: {
          A: { type: 'host', x: 8, y: 12 }, B: { type: 'host', x: 8, y: 48 }, R1: { type: 'router', x: 32, y: 30 },
          R2: { type: 'router', x: 68, y: 30 }, C: { type: 'host', x: 92, y: 12 }, D: { type: 'host', x: 92, y: 48 }
        },
        links: [['A', 'R1:1'], ['B', 'R1:2'], ['R1:3', 'R2:3', { delay: 6 }], ['R2:1', 'C'], ['R2:2', 'D']]
      },
      agents: routers('R1', 'R2'),
      traffic: [[2, 'A', 'D'], [4, 'C', 'B'], [8, 'B', 'A'], [10, 'D', 'C'], [14, 'A', 'C'], [16, 'D', 'B'], [20, 'B', 'D'], [22, 'C', 'A']],
      variants: [{}, { traffic: [[2, 'B', 'C'], [3, 'D', 'A'], [8, 'A', 'B'], [10, 'C', 'D'], [14, 'B', 'D'], [16, 'C', 'A']] }],
      blocks: NET.concat(['sw_forever', 'sw_if', 'sw_if_else', 'sw_compare', 'sw_and', 'sw_text', 'sw_s_pdest']),
      par: { blocks: 14, ticks: 90 },
      hints: ['R1: falls Ziel = „A“ → Port 1, sonst falls Ziel = „B“ → Port 2, sonst → Port 3.', 'R2 genauso – mit C, D und Port 3 als Standardroute.']
    }),
    L({
      id: 'w8-l4', world: 'w8', nr: 4,
      title: 'Firewall', concept: 'Filterregeln · und/oder',
      story: 'Das Schulnetz hängt am Internet. Router R1 soll als Firewall arbeiten: Angriffe vom Absender HACKER und Spiele-Daten (Typ SPIEL) kommen nicht durch.',
      goal: 'Lass alle erwünschten Pakete zum Schulnetz durch und verwirf die unerwünschten.',
      info: [
        'Jedes Paket hat einen <b>Absender</b> und einen <b>Typ</b> (WEB, MAIL, SPIEL …).',
        '<b>verwirf Paket</b> löscht das aktuelle Paket. Aber Vorsicht: Wird ein erwünschtes Paket verworfen, ist das auch ein Fehler.',
        'Zwei Regeln lassen sich mit <b>oder</b> verbinden.'
      ],
      net: {
        nodes: { NET: { type: 'host', label: 'Internet', addr: 'INTERNET', x: 10, y: 30, cloud: true }, R1: { type: 'router', label: 'Firewall', x: 50, y: 30 }, SCHULE: { type: 'host', label: 'Schulnetz', x: 90, y: 30 } },
        links: [['NET', 'R1:1'], ['R1:2', 'SCHULE']]
      },
      agents: [{ id: 'R1', kind: 'router', x: 0, y: 0, label: 'Firewall R1' }],
      traffic: [
        [2, 'NET', 'SCHULE', { src: 'WIKI', type: 'WEB' }], [6, 'NET', 'SCHULE', { src: 'HACKER', type: 'WEB', bad: true }],
        [10, 'NET', 'SCHULE', { src: 'POST', type: 'MAIL' }], [14, 'NET', 'SCHULE', { src: 'GAMES', type: 'SPIEL', bad: true }],
        [18, 'NET', 'SCHULE', { src: 'HACKER', type: 'MAIL', bad: true }], [22, 'NET', 'SCHULE', { src: 'NEWS', type: 'WEB' }],
        [26, 'NET', 'SCHULE', { src: 'WIKI', type: 'SPIEL', bad: true }], [30, 'NET', 'SCHULE', { src: 'POST', type: 'MAIL' }]
      ],
      variants: [{}, { traffic: [
        [2, 'NET', 'SCHULE', { src: 'HACKER', type: 'SPIEL', bad: true }], [6, 'NET', 'SCHULE', { src: 'NEWS', type: 'MAIL' }],
        [10, 'NET', 'SCHULE', { src: 'GAMES', type: 'WEB' }], [14, 'NET', 'SCHULE', { src: 'HACKER', type: 'WEB', bad: true }],
        [18, 'NET', 'SCHULE', { src: 'WIKI', type: 'WEB' }], [22, 'NET', 'SCHULE', { src: 'POST', type: 'SPIEL', bad: true }]] }],
      blocks: NET.concat(['sw_pdrop', 'sw_forever', 'sw_if', 'sw_if_else', 'sw_compare', 'sw_and', 'sw_not', 'sw_text', 'sw_s_psrc', 'sw_s_ptype']),
      par: { blocks: 5, ticks: 75 },
      hints: ['falls Absender = „HACKER“ → verwirf Paket, sonst → sende an Port 2.', 'Verbinde die zweite Regel mit oder: Absender = „HACKER“ oder Typ = „SPIEL“.']
    }),
    L({
      id: 'w8-l5', world: 'w8', nr: 5,
      title: 'Routingtabelle', concept: 'Adressen · Netze · Standardroute',
      story: 'Ein echter Router verbindet ganze Netze. Die Adresse 2.7 bedeutet: Netz 2, Rechner 7. Der Router muss nur das Netz kennen.',
      goal: 'Stelle alle Pakete ins richtige Netz zu. Alles, was nicht zu Netz 1, 2 oder 3 gehört, geht ins Internet.',
      info: [
        'Der Sensor <b>Ziel-Netz</b> liefert die erste Zahl der Zieladresse (bei 2.7 also 2).',
        'Netz 1 → Port 1, Netz 2 → Port 2, Netz 3 → Port 3. Das ist die <b>Routingtabelle</b>.',
        'Alle anderen Ziele (z. B. 8.8 oder 142.5) gehen an Port 4 ins Internet: die <b>Standardroute</b>.'
      ],
      net: {
        nodes: {
          N1: { type: 'net', net: '1', label: 'Netz 1', x: 14, y: 12 }, N2: { type: 'net', net: '2', label: 'Netz 2', x: 14, y: 48 },
          R1: { type: 'router', x: 50, y: 30 }, N3: { type: 'net', net: '3', label: 'Netz 3', x: 86, y: 12 },
          WWW: { type: 'net', net: '*', label: 'Internet', x: 86, y: 48, cloud: true }
        },
        links: [['N1', 'R1:1'], ['N2', 'R1:2'], ['N3', 'R1:3'], ['WWW', 'R1:4']]
      },
      agents: routers('R1'),
      traffic: [[2, 'N1', '2.7'], [5, 'N2', '8.8'], [8, 'WWW', '3.1'], [11, 'N3', '1.4'], [14, 'N1', '142.5'], [17, 'WWW', '2.2'], [20, 'N2', '3.9'], [23, 'N3', '1.1']],
      variants: [{}, { traffic: [[2, 'WWW', '1.9'], [5, 'N3', '77.3'], [8, 'N1', '3.3'], [11, 'N2', '2.5'], [14, 'WWW', '3.6'], [17, 'N1', '9.9']] }],
      blocks: NET.concat(['sw_forever', 'sw_if', 'sw_if_else', 'sw_compare', 'sw_and', 'sw_s_pnet', 'sw_s_pdest']),
      par: { blocks: 5, ticks: 65 },
      hints: ['Ist Ziel-Netz ≤ 3, ist es eines der eigenen Netze – und die Portnummer ist gleich der Netznummer!', 'falls Ziel-Netz ≤ 3 → sende an Port (Ziel-Netz), sonst → sende an Port 4']
    }),
    L({
      id: 'w8-l6', world: 'w8', nr: 6, extension: true,
      title: 'Routing-Schleife', concept: 'TTL · Fehlersuche',
      story: 'Router R2 ist fest eingestellt: Er kennt nur Netz 2 und schickt alles andere zurück zu R1. Pakete an unbekannte Netze würden ewig hin- und herlaufen …',
      goal: 'Stelle alle Pakete zu und verwirf die Pakete an unbekannte Netze, bevor ihre Lebenszeit abläuft.',
      info: [
        'Jedes Paket hat eine <b>TTL</b> („time to live“): Bei jedem Router wird sie um 1 kleiner. Bei 0 ist das Paket tot – so entstehen keine endlosen Kreisläufe.',
        'Hier zählt eine abgelaufene TTL als Fehler. Dein Router R1 muss die kreisenden Pakete vorher erkennen.',
        'Es gibt zwei Ideen: die TTL prüfen – oder nur bekannte Netze (1 und 2) weiterleiten.'
      ],
      net: {
        nodes: {
          N1: { type: 'net', net: '1', label: 'Netz 1', x: 12, y: 30 }, R1: { type: 'router', x: 40, y: 30 },
          R2: { type: 'router', label: 'R2 (fest)', x: 70, y: 30, routes: { 2: 2, default: 1 } }, N2: { type: 'net', net: '2', label: 'Netz 2', x: 92, y: 30 }
        },
        links: [['N1', 'R1:1'], ['R1:2', 'R2:1', { delay: 5 }], ['R2:2', 'N2']]
      },
      agents: routers('R1'),
      traffic: [[2, 'N1', '2.4'], [6, 'N1', '5.1'], [10, 'N2', '1.3'], [14, 'N2', '7.7'], [18, 'N1', '2.9'], [22, 'N1', '6.2'], [26, 'N2', '1.8']],
      blocks: NET.concat(['sw_pdrop', 'sw_forever', 'sw_if', 'sw_if_else', 'sw_compare', 'sw_and', 'sw_s_pnet', 'sw_s_pttl', 'sw_s_pdest']),
      par: { blocks: 7, ticks: 50 },
      hints: ['Ein Paket, das schon einmal bei R2 war und wieder zurückkommt, hat eine kleinere TTL.', 'falls TTL < 6 → verwirf Paket, sonst: falls Ziel-Netz = 1 → Port 1, sonst → Port 2', 'Besser: Nur Ziel-Netz 1 und 2 sind bekannt – alles andere sofort verwerfen.']
    }),
    L({
      id: 'w8-l7', world: 'w8', nr: 7, extension: true,
      title: 'Lastverteilung', concept: 'Warteschlangen · Variable',
      story: 'Ein Video-Stream: Viele Pakete kommen schnell hintereinander. Eine Leitung allein schafft nur ein Paket alle 6 Takte – es gibt aber zwei Wege zum Ziel.',
      goal: 'Stelle alle 14 Pakete innerhalb der Zeit zu.',
      info: [
        'Der Sensor <b>Warteschlange an Port</b> zeigt, wie viele Pakete dort noch auf die Leitung warten.',
        'Verteile die Pakete abwechselnd oder dahin, wo gerade weniger los ist: <b>Lastverteilung</b>.',
        'Abwechseln geht z. B. mit einer Zähler-Variable und „mod 2“.'
      ],
      net: {
        nodes: {
          A: { type: 'host', label: 'Server', x: 10, y: 30 }, R1: { type: 'router', x: 38, y: 30 },
          R2: { type: 'router', label: 'R2 (fest)', x: 66, y: 50, routes: { default: 2 } }, B: { type: 'host', label: 'B', x: 92, y: 30 }
        },
        links: [['A', 'R1:1'], ['R1:2', 'B:1', { gap: 6, delay: 6 }], ['R1:3', 'R2:1', { gap: 6, delay: 3 }], ['R2:2', 'B:2', { gap: 6, delay: 3 }]]
      },
      agents: routers('R1'),
      traffic: stream('A', Array(14).fill('B'), 2),
      maxTicks: 75,
      blocks: NET.concat(['sw_forever', 'sw_if', 'sw_if_else', 'sw_compare', 'sw_arith', 'sw_set_var', 'sw_change_var', 'sw_var', 'sw_s_pqueue']),
      vars: ['zähler'],
      par: { blocks: 5, ticks: 60 },
      hints: ['Mit nur einer Leitung dauert es 14 × 6 = 84 Takte – zu lang.', 'falls Warteschlange an Port 2 ≤ Warteschlange an Port 3 → Port 2, sonst → Port 3', 'Oder: ändere zähler um 1 · sende an Port (zähler mod 2) + 2']
    }),
    L({
      id: 'w8-l8', world: 'w8', nr: 8, extension: true,
      title: 'Ausfallsicherheit', concept: 'System · frei',
      story: 'Das Internet wurde so gebaut, dass es auch funktioniert, wenn Leitungen ausfallen. Hier wird gleich ein Bagger eine Leitung durchtrennen …',
      goal: 'Stelle alle Pakete zu – auch nach dem Ausfall. Unerwünschte Pakete (Absender HACKER) verwirfst du.',
      info: [
        'Der Sensor <b>Port … aktiv?</b> prüft, ob die Leitung an diesem Port funktioniert.',
        'Der Weg über Port 2 ist schnell, der über Port 3 ein Umweg. Wenn Port 2 ausfällt, muss der Verkehr umgeleitet werden.',
        'Es gibt viele Lösungen – kombiniere, was du in dieser Welt gelernt hast.'
      ],
      net: {
        nodes: {
          A: { type: 'host', x: 8, y: 30 }, R1: { type: 'router', x: 30, y: 30 },
          R2: { type: 'router', label: 'R2 (fest)', x: 60, y: 10, routes: { default: 2 } },
          R3: { type: 'router', label: 'R3 (fest)', x: 60, y: 50, routes: { default: 2 } }, B: { type: 'host', x: 92, y: 30 }
        },
        links: [['A', 'R1:1'], ['R1:2', 'R2:1', { downAt: 45 }], ['R2:2', 'B:1'], ['R1:3', 'R3:1', { delay: 8 }], ['R3:2', 'B:2', { delay: 8 }]]
      },
      agents: routers('R1'),
      traffic: stream('A', Array(12).fill('B'), 7, 2, (to, i) => (i === 3 || i === 8 ? { src: 'HACKER', bad: true } : {})),
      blocks: NET.concat(['sw_pdrop', 'sw_forever', 'sw_if', 'sw_if_else', 'sw_compare', 'sw_and', 'sw_not', 'sw_text', 'sw_s_pdest', 'sw_s_psrc', 'sw_s_portup']),
      par: { blocks: 7, ticks: 110 },
      hints: ['Zuerst die Firewall-Regel: Absender = „HACKER“ → verwirf Paket.', 'sonst: falls Port 2 aktiv? → sende an Port 2, sonst → sende an Port 3']
    })
  );
})(typeof window !== 'undefined' ? window : globalThis);
