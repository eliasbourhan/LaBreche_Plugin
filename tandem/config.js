// ─────────────────────────────────────────────────────────────
// TANDEM — configuration (à remplir une fois, voir README.md)
// Ces valeurs sont publiques par nature (identifiants d'app OAuth,
// clé « anon » Supabase). Aucun secret ici : le secret Strava vit
// uniquement dans la fonction Supabase « strava-token ».
// ─────────────────────────────────────────────────────────────
export const CONFIG = {
  // Bracelet Google Fitbit Air → API Google Health (remplace l'ancienne API Fitbit).
  // ID client OAuth « Application Web » créé dans la Google Cloud Console (compte PERSONNEL),
  // origine JavaScript + URI de redirection = adresse de l'app. Voir README.
  GOOGLE_CLIENT_ID: '',

  // https://www.strava.com/settings/api → « Authorization Callback Domain » = domaine de l'app
  STRAVA_CLIENT_ID: '',

  // Projet Supabase (synchro entre les deux téléphones + échange de jeton Strava)
  SUPABASE_URL: 'https://picjglhegxuouapulsqo.supabase.co',
  SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBpY2pnbGhlZ3h1b3VhcHVsc3FvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc2NjY4MTQsImV4cCI6MjExMzI0MjgxNH0.YjlzDsDhI-YjHugEfidbloX3dFwFrsg0Qh1D58m3wgU', // clé publique « anon »
};
