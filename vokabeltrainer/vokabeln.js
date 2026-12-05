// Vokabeldaten für den Vokabeltrainer
// Format je Kapitel:
//   id      – eindeutiges Kürzel (nie ändern, sonst geht der Lernstand dieses Kapitels verloren)
//   titel   – Anzeigename
//   quelle  – z. B. Buchseite
//   archiv  – true = startet im Archiv (kann in der App wieder aktiviert werden)
//   woerter – Liste aus [englisch, deutsch]
// Mehrere gültige Bedeutungen mit ";" trennen. Klammern = optionaler Teil, z. B. "capital (city)".

window.VOKABELN = [
  {
    id: "media-smart",
    titel: "Media smart",
    quelle: "S. 223 (Ende)",
    archiv: false,
    woerter: [
      ["admission", "Eintritt"],
      ["child", "Kind"],
      ["children", "Kinder"],
      ["booking", "Buchung; Reservierung"],
      ["outdoor", "Freiluft-; Outdoor-"]
    ]
  },
  {
    id: "across-cultures-1",
    titel: "Across cultures 1 – London",
    quelle: "S. 223",
    archiv: false,
    woerter: [
      ["look", "Blick"],
      ["city", "Stadt; Großstadt"],
      ["famous", "berühmt"],
      ["sight", "Sehenswürdigkeit"],
      ["attraction", "Attraktion; Sehenswürdigkeit"],
      ["business", "Geschäft; Business"],
      ["capital (city)", "Hauptstadt"],
      ["century", "Jahrhundert"],
      ["culture", "Kultur"],
      ["politics", "Politik"],
      ["international", "international"],
      ["neighbourhood", "Nachbarschaft; Viertel"],
      ["to name", "nennen; benennen"],
      ["feature", "Eigenschaft; Merkmal"],
      ["fact", "Fakt; Tatsache"]
    ]
  }
];
