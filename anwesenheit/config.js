/* Einstellungen – fertig für lehrkram.de, auf dem Server nichts ausfüllen */
window.APP_CONFIG = {
  // Die API liegt unter derselben Adresse wie die App (/rest/v1, /auth/v1). Der Schlüssel ist öffentlich.
  supabaseUrl: location.origin,
  supabaseKey: 'sb_publishable_2IKhZPx5TxakrvJ4HjC0sT_l_j3Mfn2',
  verein: {
    kurz: 'MTV Schwarmstedt',
    sparte: 'Handball',
    logo: 'lib/mtv_logo.png',
    farbe: '#c8102e'
  },
  kontakt: 'deinem Trainer'           // „Code verloren? Bitte bei … melden“
};
