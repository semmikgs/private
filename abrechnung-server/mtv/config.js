/* Einstellungen dieser Installation – beim Einrichten anpassen */
window.APP_CONFIG = {
  // Lokales Supabase: öffentlich erreichbare API-Adresse (z. B. über Cloudflare Tunnel) und ANON_KEY aus der .env
  supabaseUrl: 'https://SUPABASE-URL-HIER',
  supabaseKey: 'ANON-KEY-HIER',
  prefix: 'mtv',                       // Tabellen/Funktionen in Supabase: mtv_users, mtv_get, …

  verein: {
    kurz: 'MTV Schwarmstedt',          // Kopfzeile, Dateinamen
    lang: 'Männerturnverein von 1909 e.V. Schwarmstedt',  // nur neutrales PDF
    ort: 'Schwarmstedt',               // „<Ort>, den …“ auf dem Formular
    logo: 'lib/mtv_logo.png',          // PNG oder JPG
    farbe: '#c8102e'                   // Hauptfarbe (Hex)
  },
  pdf: 'vorlage',                      // 'vorlage' = lib/vorlage.pdf (Original-MTV-Formular) befüllen · 'neutral' = Formular selbst erzeugen
  kontakt: 'Ole',                      // „Bitte neuen Code bei … anfragen“
  satz: 7.5                            // Standard-Stundensatz für neue Gruppen (€)
};
