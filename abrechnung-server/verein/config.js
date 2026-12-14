/* Übungsleiter-Abrechnung für alle Vereine (neutrale Version) – fertig für lehrkram.de, auf dem Server nichts ausfüllen.
   Name, Logo, Farben, Ort und Standard-Stundensatz kommen vom Verein (lehrkram-Konto › Mein Verein + Einstellungen des Vertreters). */
window.APP_CONFIG = {
  supabaseUrl: location.origin,
  supabaseKey: 'sb_publishable_2IKhZPx5TxakrvJ4HjC0sT_l_j3Mfn2',
  prefix: 'abr',                       // Tabellen/Funktionen: abr_users, abr_get, … · Codes ABR-XXXX-XXXX
  verein: { kurz: '', lang: '', ort: '', logo: '/lib/lehrkram-logo.svg', pdfLogo: '', farbe: '#2f5d8a' },   // wird nach der Anmeldung ersetzt
  pdf: 'neutral',                      // Formular wird mit Logo, Farbe und Vereinsname erzeugt
  kontakt: 'deinem Verein',            // „Bitte neuen Code bei … anfragen“
  satz: 7.5                            // Standard-Stundensatz (der Verein kann ihn ändern)
};
