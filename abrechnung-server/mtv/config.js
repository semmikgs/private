/* Einstellungen – fertig für lehrkram.de, auf dem Server nichts ausfüllen */
window.APP_CONFIG = {
  // Die API liegt unter derselben Adresse wie die App (/rest/v1, /auth/v1). Der Schlüssel ist öffentlich.
  supabaseUrl: location.origin,
  supabaseKey: 'sb_publishable_2IKhZPx5TxakrvJ4HjC0sT_l_j3Mfn2',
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
