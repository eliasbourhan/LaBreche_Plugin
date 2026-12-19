// ─────────────────────────────────────────────────────────────
// TANDEM — connexions : Fitbit (OAuth PKCE), Strava, synchro duo
// ─────────────────────────────────────────────────────────────
import { CONFIG } from '../config.js';
import * as store from './store.js';
import { other } from './data.js';

const REDIRECT = location.origin + location.pathname;
const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export const configured = {
  fitbit: () => !!CONFIG.FITBIT_CLIENT_ID,
  strava: () => !!CONFIG.STRAVA_CLIENT_ID && !!CONFIG.SUPABASE_URL,
  sync: () => !!CONFIG.SUPABASE_URL && !!CONFIG.SUPABASE_ANON_KEY,
};

// ═══ FITBIT ══════════════════════════════════════════════════
// Le bracelet se synchronise en Bluetooth avec l'app officielle Fitbit ;
// TANDEM lit ensuite les données dans le cloud Fitbit (Web API).
export async function fitbitConnect() {
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(48)));
  const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  sessionStorage.setItem('fitbit.verifier', verifier);
  const q = new URLSearchParams({
    client_id: CONFIG.FITBIT_CLIENT_ID, response_type: 'code', code_challenge: challenge, code_challenge_method: 'S256',
    scope: 'activity heartrate sleep profile location', redirect_uri: REDIRECT, state: 'fitbit',
  });
  location.href = 'https://www.fitbit.com/oauth2/authorize?' + q;
}

async function fitbitToken(body) {
  const r = await fetch('https://api.fitbit.com/oauth2/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: CONFIG.FITBIT_CLIENT_ID, ...body }),
  });
  if (!r.ok) throw new Error('Fitbit : ' + r.status);
  const t = await r.json();
  return { access: t.access_token, refresh: t.refresh_token, exp: Date.now() + t.expires_in * 1000 - 60000, user: t.user_id };
}

async function fitbitFetch(path) {
  const s = store.get();
  let c = s.connections.fitbit;
  if (!c) throw new Error('Fitbit non connecté');
  if (Date.now() > c.exp) {
    c = await fitbitToken({ grant_type: 'refresh_token', refresh_token: c.refresh });
    store.update((st) => (st.connections.fitbit = c));
  }
  const r = await fetch('https://api.fitbit.com' + path, { headers: { Authorization: 'Bearer ' + c.access, 'Accept-Language': 'fr_FR' } });
  if (r.status === 401) { store.update((st) => (st.connections.fitbit = null)); throw new Error('Session Fitbit expirée'); }
  if (!r.ok) throw new Error('Fitbit ' + r.status);
  return r.json();
}

// Récupère les N derniers jours : pas, minutes en zone active, FC repos, sommeil, courses
export async function fitbitSync(days = 7) {
  const s = store.get();
  if (s.demo) store.clearDemo();
  const who = s.me;
  const end = store.today(), start = store.addDays(end, -(days - 1));
  const [steps, azm, hr, sleep, acts] = await Promise.all([
    fitbitFetch(`/1/user/-/activities/steps/date/${start}/${end}.json`),
    fitbitFetch(`/1/user/-/activities/active-zone-minutes/date/${start}/${end}.json`).catch(() => null),
    fitbitFetch(`/1/user/-/activities/heart/date/${start}/${end}.json`).catch(() => null),
    fitbitFetch(`/1.2/user/-/sleep/date/${start}/${end}.json`).catch(() => null),
    fitbitFetch(`/1/user/-/activities/list.json?afterDate=${start}&sort=asc&limit=50&offset=0`).catch(() => null),
  ]);
  store.update((st) => {
    const p = st.players[who];
    const day = (d) => (p.days[d] ||= {});
    steps['activities-steps']?.forEach((x) => (day(x.dateTime).steps = +x.value));
    azm?.['activities-active-zone-minutes']?.forEach((x) => (day(x.dateTime).azm = x.value?.activeZoneMinutes || 0));
    hr?.['activities-heart']?.forEach((x) => x.value?.restingHeartRate && (day(x.dateTime).rhr = x.value.restingHeartRate));
    sleep?.sleep?.filter((x) => x.isMainSleep).forEach((x) => {
      const d = day(x.dateOfSleep);
      d.sleepMin = x.minutesAsleep;
      const st0 = new Date(x.startTime);
      let m = st0.getHours() * 60 + st0.getMinutes();
      if (m < 12 * 60) m += 24 * 60; // coucher après minuit
      d.bedtime = m;
    });
    acts?.activities?.filter((a) => /run|course|jog/i.test(a.activityName || '')).forEach((a) => {
      const id = 'fb' + a.logId;
      if (p.runs.some((r) => r.id === id)) return;
      const km = a.distanceUnit === 'Mile' ? a.distance * 1.609 : a.distance || 0;
      if (km < 0.5) return;
      p.runs.push({ id, date: a.startTime.slice(0, 10), start: new Date(a.startTime).getTime(), km, sec: Math.round(a.activeDuration / 1000), routeId: null, source: 'fitbit' });
      p.xp += Math.round(km * 25);
    });
    p.runs.sort((a, b) => b.start - a.start);
  });
  await pushSync();
}

// ═══ STRAVA ══════════════════════════════════════════════════
// Strava exige un « client secret » pour l'échange de jeton :
// il est gardé côté serveur (fonction Supabase strava-token).
export function stravaConnect() {
  const q = new URLSearchParams({
    client_id: CONFIG.STRAVA_CLIENT_ID, response_type: 'code', redirect_uri: REDIRECT,
    approval_prompt: 'auto', scope: 'read,activity:read_all,activity:write', state: 'strava',
  });
  location.href = 'https://www.strava.com/oauth/mobile/authorize?' + q;
}

async function stravaToken(body) {
  const r = await fetch(CONFIG.SUPABASE_URL + '/functions/v1/strava-token', {
    method: 'POST', headers: { 'Content-Type': 'application/json', apikey: CONFIG.SUPABASE_ANON_KEY, Authorization: 'Bearer ' + CONFIG.SUPABASE_ANON_KEY },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error('Strava : ' + r.status);
  const t = await r.json();
  return { access: t.access_token, refresh: t.refresh_token, exp: t.expires_at * 1000 - 60000, athlete: t.athlete?.firstname };
}

async function stravaAuth() {
  let c = store.get().connections.strava;
  if (!c) throw new Error('Strava non connecté');
  if (Date.now() > c.exp) {
    c = { ...c, ...(await stravaToken({ grant_type: 'refresh_token', refresh_token: c.refresh })) };
    store.update((st) => (st.connections.strava = c));
  }
  return 'Bearer ' + c.access;
}

// Envoie une course enregistrée dans TANDEM vers Strava (fichier GPX)
export async function stravaUpload(run) {
  const auth = await stravaAuth();
  const fd = new FormData();
  fd.append('data_type', 'gpx');
  fd.append('activity_type', 'run');
  fd.append('name', run.routeName ? `${run.routeName} · TANDEM` : 'Footing TANDEM');
  fd.append('description', 'Enregistré avec TANDEM 🏃');
  fd.append('external_id', 'tandem-' + run.id);
  fd.append('file', new Blob([toGPX(run)], { type: 'application/gpx+xml' }), run.id + '.gpx');
  const r = await fetch('https://www.strava.com/api/v3/uploads', { method: 'POST', headers: { Authorization: auth }, body: fd });
  if (!r.ok) throw new Error('Envoi Strava : ' + r.status);
  return r.json();
}

// Importe les courses Strava récentes (ex. celles enregistrées par la montre)
export async function stravaImport(days = 14) {
  const auth = await stravaAuth();
  const after = Math.floor((Date.now() - days * 864e5) / 1000);
  const r = await fetch(`https://www.strava.com/api/v3/athlete/activities?after=${after}&per_page=50`, { headers: { Authorization: auth } });
  if (!r.ok) throw new Error('Strava ' + r.status);
  const list = await r.json();
  const s = store.get();
  if (s.demo) store.clearDemo();
  let added = 0;
  store.update((st) => {
    const p = st.players[st.me];
    list.filter((a) => a.type === 'Run' || a.sport_type === 'Run' || a.sport_type === 'TrailRun').forEach((a) => {
      if (a.external_id?.startsWith('tandem-')) return; // déjà dans TANDEM
      const id = 'st' + a.id;
      if (p.runs.some((x) => x.id === id)) return;
      p.runs.push({ id, date: a.start_date_local.slice(0, 10), start: new Date(a.start_date).getTime(), km: a.distance / 1000, sec: a.moving_time, routeId: null, source: 'strava' });
      p.xp += Math.round((a.distance / 1000) * 25);
      added++;
    });
    p.runs.sort((a, b) => b.start - a.start);
  });
  await pushSync();
  return added;
}

function toGPX(run) {
  const pts = (run.path || []).map((p) => `<trkpt lat="${p.lat}" lon="${p.lng}"><time>${new Date(p.t).toISOString()}</time></trkpt>`).join('');
  return `<?xml version="1.0" encoding="UTF-8"?><gpx version="1.1" creator="TANDEM" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>TANDEM</name><type>running</type><trkseg>${pts}</trkseg></trk></gpx>`;
}

// ═══ Retour OAuth (Fitbit ou Strava) ═════════════════════════
export async function handleRedirect() {
  const q = new URLSearchParams(location.search);
  const code = q.get('code'), state = q.get('state');
  if (!code || !state) return null;
  history.replaceState(null, '', REDIRECT);
  if (state === 'fitbit') {
    const c = await fitbitToken({ grant_type: 'authorization_code', code, code_verifier: sessionStorage.getItem('fitbit.verifier'), redirect_uri: REDIRECT });
    store.update((s) => (s.connections.fitbit = c));
    await fitbitSync(14);
    return 'fitbit';
  }
  if (state === 'strava') {
    const c = await stravaToken({ grant_type: 'authorization_code', code });
    store.update((s) => (s.connections.strava = c));
    await stravaImport(30).catch(() => {});
    return 'strava';
  }
  return null;
}

// ═══ SYNCHRO DUO (Supabase REST) ═════════════════════════════
// Chaque téléphone publie le profil de son joueur + les défis ;
// il récupère celui de l'autre. Les deux partagent un « code duo ».
const sb = (path, opts = {}) => fetch(CONFIG.SUPABASE_URL + '/rest/v1/' + path, {
  ...opts,
  headers: { apikey: CONFIG.SUPABASE_ANON_KEY, Authorization: 'Bearer ' + CONFIG.SUPABASE_ANON_KEY, 'Content-Type': 'application/json', ...(opts.headers || {}) },
});

export async function pushSync() {
  const s = store.get();
  if (!configured.sync() || !s.sync.duoCode || !s.me || s.demo) return;
  const p = s.players[s.me];
  const payload = { days: p.days, runs: p.runs.map(({ path, ...r }) => r), xp: p.xp, badges: p.badges, skin: p.skin, claimed: p.claimed };
  await sb('rpc/tandem_push', {
    method: 'POST',
    body: JSON.stringify({ p_duo: s.sync.duoCode, p_player: s.me, p_data: payload, p_challenges: s.challenges.filter((c) => c.from === s.me), p_feed: s.feed.filter((f) => f.who === s.me).slice(0, 20) }),
  });
}

export async function pullSync() {
  const s = store.get();
  if (!configured.sync() || !s.sync.duoCode || !s.me) return false;
  const r = await sb('rpc/tandem_pull', { method: 'POST', body: JSON.stringify({ p_duo: s.sync.duoCode, p_player: other(s.me) }) });
  if (!r.ok) return false;
  const [row] = await r.json();
  if (!row) return false;
  store.update((st) => {
    if (st.demo) return;
    const o = other(st.me);
    Object.assign(st.players[o], row.data);
    // défis : ceux lancés par l'autre viennent de son téléphone, en gardant nos statuts locaux
    const mine = st.challenges.filter((c) => c.from === st.me);
    st.challenges = [...mine, ...(row.challenges || [])].sort((a, b) => (a.created < b.created ? 1 : -1));
    const ownFeed = st.feed.filter((f) => f.who === st.me);
    st.feed = [...ownFeed, ...(row.feed || [])].sort((a, b) => b.t - a.t).slice(0, 40);
    st.sync.last = Date.now();
  });
  return true;
}

export async function syncNow() {
  await pushSync().catch(() => {});
  return pullSync().catch(() => false);
}
