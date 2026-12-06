// Vokabeldaten für den Vokabeltrainer
// Format je Kapitel:
//   id      – eindeutiges Kürzel (nie ändern, sonst geht der Lernstand dieses Kapitels verloren)
//   titel   – Anzeigename
//   quelle  – z. B. Buchseite
//   archiv  – true = startet im Archiv (kann in der App wieder aktiviert werden)
//   woerter – Liste aus [englisch, deutsch]
// Mehrere gültige Bedeutungen mit ";" trennen. Klammern = optionaler Teil, z. B. "capital (city)".
//
// Grammatik-Kapitel: typ: "grammatik", regel (HTML für den Merkkasten), saetze: Liste aus
//   { de: deutscher Satz, en: englischer Satz mit [Lücke], hint: Hinweis in der Klammer, alt: [weitere richtige Übersetzungen] }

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
  },
  {
    id: "grammatik-going-to",
    typ: "grammatik",
    titel: "going to-future",
    quelle: "Unit 2, Station 1 (S. 39)",
    archiv: false,
    regel: "<h3>going to-future</h3>\n<p><b>Wann?</b> Für <b>Pläne und Absichten</b> („Ich habe vor, … zu tun“) und für <b>Vorhersagen</b>, wenn man schon Anzeichen sieht.</p>\n<p><b>Bildung:</b> <b>am / is / are + going to + Grundform</b> des Verbs</p>\n<table>\n<tr><td>+</td><td>I <b>am (’m) going to</b> play.<br>He / She / It <b>is (’s) going to</b> play.<br>We / You / They <b>are (’re) going to</b> play.</td></tr>\n<tr><td>−</td><td>I <b>’m not going to</b> play.<br>She <b>isn’t going to</b> play.<br>They <b>aren’t going to</b> play.</td></tr>\n<tr><td>?</td><td><b>Am</b> I <b>going to</b> play?<br><b>Is</b> she <b>going to</b> play? – Yes, she is. / No, she isn’t.<br><b>Are</b> they <b>going to</b> play? – Yes, they are. / No, they aren’t.</td></tr>\n</table>\n<div class=\"ex\">We’re going to meet your friends this afternoon. <span class=\"muted\">(Plan)</span></div>\n<div class=\"ex\">Look at the clouds! It’s going to rain. <span class=\"muted\">(Vorhersage)</span></div>",
    saetze: [
      { de: "Wir werden heute Nachmittag deine Freunde treffen.", en: "We [are going to meet] your friends this afternoon.", hint: "meet" },
      { de: "Wo werden wir sie treffen?", en: "Where [are we going to meet] them?", hint: "we / meet" },
      { de: "Ich werde heute den ganzen Tag meinen Rollstuhl benutzen.", en: "I [am going to use] my wheelchair all day today.", hint: "use" },
      { de: "Wir werden Mum helfen, sich fortzubewegen.", en: "We [are going to help] Mum get around.", hint: "help" },
      { de: "Ihr werdet euch heute nicht streiten.", en: "You [aren't going to fight] today.", hint: "not / fight" },
      { de: "Lily wird ihre Freunde in Covent Garden treffen.", en: "Lily [is going to meet] her friends in Covent Garden.", hint: "meet" },
      { de: "Er wird morgen Fußball spielen.", en: "He [is going to play] football tomorrow.", hint: "play", alt: ["Tomorrow he is going to play football."] },
      { de: "Ich werde nächstes Wochenende meine Oma besuchen.", en: "I [am going to visit] my grandma next weekend.", hint: "visit", alt: ["I am going to visit my gran next weekend.", "I am going to visit my granny next weekend.", "I am going to visit my grandmother next weekend."] },
      { de: "Sie werden mit dem Bus fahren.", en: "They [are going to take] the bus.", hint: "take", alt: ["They are going to go by bus.", "They are going to travel by bus."] },
      { de: "Wir werden das London Eye nicht besuchen.", en: "We [aren't going to visit] the London Eye.", hint: "not / visit" },
      { de: "Wirst du eine Führung buchen?", en: "[Are you going to book] a guided tour?", hint: "you / book" },
      { de: "Sophie wird ihrer Mutter helfen.", en: "Sophie [is going to help] her mum.", hint: "help", alt: ["Sophie is going to help her mother."] },
      { de: "Schau dir die Wolken an! Es wird regnen.", en: "Look at the clouds! It [is going to rain].", hint: "rain" },
      { de: "Was wirst du in den Ferien machen?", en: "What [are you going to do] in the holidays?", hint: "you / do" },
      { de: "Ich werde keine Pizza essen.", en: "I [am not going to eat] pizza.", hint: "not / eat", alt: ["I am not going to eat any pizza."] },
      { de: "Meine Freunde werden einen Ausflug nach London machen.", en: "My friends [are going to go] on a trip to London.", hint: "go", alt: ["My friends are going to take a trip to London.", "My friends are going to make a trip to London."] },
      { de: "Wird Tom mit dem Zug fahren?", en: "[Is Tom going to take] the train?", hint: "Tom / take", alt: ["Is Tom going to go by train?", "Is Tom going to travel by train?"] },
      { de: "Der Busfahrer wird nicht anhalten.", en: "The bus driver [isn't going to stop].", hint: "not / stop" },
      { de: "Wir werden die Treppe nehmen.", en: "We [are going to take] the stairs.", hint: "take" },
      { de: "Sie wird ein Taxi nehmen.", en: "She [is going to take] a taxi.", hint: "take", alt: ["She is going to take a cab."] },
      { de: "Wann werdet ihr nach Hause gehen?", en: "When [are you going to go] home?", hint: "you / go" },
      { de: "Ich werde mein Zimmer aufräumen.", en: "I [am going to tidy] my room.", hint: "tidy", alt: ["I am going to clean my room.", "I am going to tidy up my room."] },
      { de: "Mein Bruder wird heute nicht zur Schule gehen.", en: "My brother [isn't going to go] to school today.", hint: "not / go" },
      { de: "Werden sie das Schloss erkunden?", en: "[Are they going to explore] the castle?", hint: "they / explore" },
      { de: "Wir werden ein Picknick im Park machen.", en: "We [are going to have] a picnic in the park.", hint: "have" },
      { de: "Ich werde meine Chipkarte aufladen.", en: "I [am going to top up] my smartcard.", hint: "top up" },
      { de: "Er wird nicht mit dem Aufzug fahren.", en: "He [isn't going to take] the lift.", hint: "not / take" },
      { de: "Wird es heute schneien?", en: "[Is it going to snow] today?", hint: "it / snow" },
      { de: "Ihr werdet die Aussicht von der Brücke lieben.", en: "You [are going to love] the view from the bridge.", hint: "love" },
      { de: "Ich werde heute Abend nicht fernsehen.", en: "I [am not going to watch] TV tonight.", hint: "not / watch" }
    ]
  }
];

// Probearbeiten (je 10 Minuten). Vokabeln über das englische Wort, Grammatik über den kompletten englischen Satz (ohne Klammern).
window.PROBEARBEITEN = [
  {
    id: "pa1", titel: "Probearbeit 1", minuten: 10,
    teile: [
      { typ: "ed", liste: ["famous", "wedding", "cheap", "building", "skyscraper", "still"] },
      { typ: "de", liste: ["bridge", "century", "stairs", "air", "to travel", "harbour"] },
      { typ: "gap", liste: [
        "He is going to play football tomorrow.",
        "Where are we going to meet them?",
        "We aren't going to visit the London Eye.",
        "I am going to tidy my room.",
        "Look at the clouds! It is going to rain."
      ] },
      { typ: "trans", liste: [
        "She is going to take a taxi.",
        "Are you going to book a guided tour?",
        "I am not going to watch TV tonight."
      ] }
    ]
  },
  {
    id: "pa2", titel: "Probearbeit 2", minuten: 10,
    teile: [
      { typ: "ed", liste: ["neighbourhood", "royal", "selfish", "access", "journey", "beautiful"] },
      { typ: "de", liste: ["culture", "driver", "castle", "credit", "ferry", "cathedral"] },
      { typ: "gap", liste: [
        "Lily is going to meet her friends in Covent Garden.",
        "What are you going to do in the holidays?",
        "The bus driver isn't going to stop.",
        "Is it going to snow today?",
        "We are going to have a picnic in the park."
      ] },
      { typ: "trans", liste: [
        "We are going to take the stairs.",
        "Are they going to explore the castle?",
        "My brother isn't going to go to school today."
      ] }
    ]
  },
  {
    id: "pa3", titel: "Probearbeit 3", minuten: 10,
    teile: [
      { typ: "ed", liste: ["battle", "tight", "passenger", "sightseeing", "business", "admission"] },
      { typ: "de", liste: ["city", "column", "ramp", "train", "airport", "both"] },
      { typ: "gap", liste: [
        "I am going to use my wheelchair all day today.",
        "You aren't going to fight today.",
        "When are you going to go home?",
        "Sophie is going to help her mum.",
        "He isn't going to take the lift."
      ] },
      { typ: "trans", liste: [
        "I am going to top up my smartcard.",
        "Is Tom going to take the train?",
        "I am not going to eat pizza."
      ] }
    ]
  }
];
