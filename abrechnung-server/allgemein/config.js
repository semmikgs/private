/* Einstellungen dieser Installation – beim Einrichten anpassen */
window.APP_CONFIG = {
  // Lokales Supabase: öffentlich erreichbare API-Adresse (z. B. über Cloudflare Tunnel) und ANON_KEY aus der .env
  supabaseUrl: 'https://SUPABASE-URL-HIER',
  supabaseKey: 'ANON-KEY-HIER',
  prefix: 'abr',                       // Tabellen/Funktionen in Supabase: abr_users, abr_get, … (3 Buchstaben = Code-Anfang ABR-…)

  verein: {
    kurz: 'SV Musterstadt',            // Kopfzeile, Dateinamen
    lang: 'Sportverein Musterstadt e.V.',  // Kopf des PDF-Formulars
    ort: 'Musterstadt',                // „<Ort>, den …“ auf dem Formular (leer lassen = nur „den …“)
    logo: 'lib/logo.png',              // eigenes Logo als PNG oder JPG in lib/ ablegen und hier eintragen
    farbe: '#1d4ed8'                   // Hauptfarbe (Hex), z. B. '#c8102e' rot, '#15803d' grün
  },
  pdf: 'neutral',                      // Formular wird mit Logo, Farbe und Vereinsname erzeugt
  kontakt: 'der Vereinsverwaltung',    // „Bitte neuen Code bei … anfragen“
  satz: 7.5                            // Standard-Stundensatz für neue Gruppen (€)
};
