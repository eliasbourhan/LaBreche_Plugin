// TANDEM — échange de jeton Strava (garde le client_secret côté serveur)
// Déploiement : supabase functions deploy strava-token --no-verify-jwt
// Secrets : supabase secrets set STRAVA_CLIENT_ID=... STRAVA_CLIENT_SECRET=...
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: cors });
  const { grant_type, code, refresh_token } = await req.json().catch(() => ({}));
  if (!['authorization_code', 'refresh_token'].includes(grant_type)) {
    return new Response(JSON.stringify({ error: 'grant_type invalide' }), { status: 400, headers: { ...cors, 'Content-Type': 'application/json' } });
  }
  const body = new URLSearchParams({
    client_id: Deno.env.get('STRAVA_CLIENT_ID') ?? '',
    client_secret: Deno.env.get('STRAVA_CLIENT_SECRET') ?? '',
    grant_type,
    ...(grant_type === 'authorization_code' ? { code: String(code ?? '') } : { refresh_token: String(refresh_token ?? '') }),
  });
  const r = await fetch('https://www.strava.com/oauth/token', { method: 'POST', body });
  const json = await r.json();
  // on ne renvoie que ce dont l'app a besoin
  const out = r.ok
    ? { access_token: json.access_token, refresh_token: json.refresh_token, expires_at: json.expires_at, athlete: json.athlete ? { firstname: json.athlete.firstname } : undefined }
    : { error: json.message ?? 'Erreur Strava' };
  return new Response(JSON.stringify(out), { status: r.status, headers: { ...cors, 'Content-Type': 'application/json' } });
});
