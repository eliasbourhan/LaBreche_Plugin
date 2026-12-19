// ─────────────────────────────────────────────────────────────
// TANDEM — configuration (à remplir une fois, voir README.md)
// Ces valeurs sont publiques par nature (identifiants d'app OAuth,
// clé « anon » Supabase). Aucun secret ici : le secret Strava vit
// uniquement dans la fonction Supabase « strava-token ».
// ─────────────────────────────────────────────────────────────
export const CONFIG = {
  // https://dev.fitbit.com/apps/new → type « Client », URL de redirection = adresse de l'app
  FITBIT_CLIENT_ID: '',

  // https://www.strava.com/settings/api → « Authorization Callback Domain » = domaine de l'app
  STRAVA_CLIENT_ID: '',

  // Projet Supabase (synchro entre les deux téléphones + échange de jeton Strava)
  SUPABASE_URL: '',       // ex. https://abcd1234.supabase.co
  SUPABASE_ANON_KEY: '',  // clé publique « anon » / « publishable »
};
