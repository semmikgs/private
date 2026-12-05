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
  },
  {
    id: "unit2-checkin",
    titel: "Unit 2 – Check-in",
    quelle: "S. 225–226",
    archiv: false,
    woerter: [
      ["statue", "Statue; Standbild"],
      ["top", "Spitze; oberer Teil; oberes Ende"],
      ["column", "Säule"],
      ["artist", "Künstler/-in"],
      ["bridge", "Brücke"],
      ["view", "Aussicht; Sicht; Ausblick; Blick"],
      ["cathedral", "Kathedrale"],
      ["royal", "königlich"],
      ["wedding", "Hochzeit"],
      ["central", "zentral; Zentral-"],
      ["battle", "Schlacht; Kampf"],
      ["both", "beide"],
      ["stop", "Haltestelle; Halt"],
      ["transport", "Verkehrsmittel; Transport"],
      ["cheap", "billig; preiswert"],
      ["way", "Art und Weise"],
      ["to travel", "fahren; reisen"],
      ["cab", "Taxi"],
      ["public transport", "öffentliche Verkehrsmittel"],
      ["smartcard", "Chipkarte"],
      ["to top up", "aufladen"],
      ["credit", "Guthaben"]
    ]
  },
  {
    id: "unit2-station1",
    titel: "Unit 2 – Station 1",
    quelle: "S. 226–227",
    archiv: false,
    woerter: [
      ["cobblestone", "Kopfsteinpflaster; mit Kopfsteinpflaster gepflastert"],
      ["access", "Zugang; Zutritt"],
      ["MS (multiple sclerosis)", "MS (Multiple Sklerose)"],
      ["still", "dennoch; trotzdem"],
      ["to get around", "sich fortbewegen"],
      ["selfish", "selbstsüchtig; egoistisch"],
      ["to fight", "(sich) streiten; kämpfen"],
      ["tight", "knapp; eng"],
      ["area", "Areal; Gebiet; Fläche"],
      ["to agree (with)", "einer Meinung sein (mit); zustimmen"],
      ["guide dog", "Blindenhund"],
      ["blind", "blind"],
      ["building", "Gebäude"],
      ["driver", "Fahrer/-in"],
      ["lift", "Lift; Aufzug"],
      ["passenger", "Passagier/-in; Fahrgast"],
      ["ramp", "Rampe"],
      ["stairs", "Treppe"],
      ["also", "auch"],
      ["to get into", "einsteigen; hineingelangen"],
      ["air", "Luft"],
      ["chippie", "Fish-and-Chips-Bude"],
      ["detail", "Detail; Einzelheit"]
    ]
  },
  {
    id: "unit2-transport-tourism",
    titel: "Unit 2 – Transport and tourism",
    quelle: "S. 227 (Wortfeld)",
    archiv: false,
    woerter: [
      ["guide", "Führer/-in"],
      ["tourist", "Tourist/-in"],
      ["visitor", "Besucher/-in"],
      ["information desk", "Infotheke"],
      ["tourist information centre", "Touristeninformation"],
      ["to book", "buchen"],
      ["to explore", "erforschen"],
      ["sightseeing", "Sightseeing"],
      ["travel", "Reise"],
      ["trip", "Reise; Ausflug; Fahrt"],
      ["journey", "Reise; Fahrt"],
      ["visit", "Besuch"],
      ["to visit", "besuchen"],
      ["guided tour", "Führung"],
      ["castle", "Schloss"],
      ["market", "Markt"],
      ["museum", "Museum"],
      ["park", "Park"],
      ["skyscraper", "Wolkenkratzer"],
      ["airport", "Flughafen"],
      ["bus", "Bus"],
      ["car", "Auto"],
      ["plane", "Flugzeug"],
      ["ship", "Schiff"],
      ["station", "Bahnhof"],
      ["taxi", "Taxi"],
      ["train", "Zug"],
      ["underground; Tube", "U-Bahn"],
      ["harbour", "Hafen"],
      ["ferry", "Fähre"]
    ]
  },
  {
    id: "unit2-station2",
    titel: "Unit 2 – Station 2",
    quelle: "S. 227",
    archiv: false,
    woerter: [
      ["high", "hoch; groß"],
      ["beautiful", "schön; hübsch; wunderbar"]
    ]
  }
];
