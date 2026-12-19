// ─────────────────────────────────────────────────────────────
// TANDEM — connexions : Fitbit (OAuth PKCE), Strava, synchro duo
// ─────────────────────────────────────────────────────────────
import { CONFIG } from '../config.js';
import * as store from './store.js';
import { other } from './data.js';

const REDIRECT = location.origin + location.pathname;
const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export const configured = {
  fitbit: () => !!CONFIG.GOOGLE_CLIENT_ID,
  strava: () => !!CONFIG.STRAVA_CLIENT_ID && !!CONFIG.SUPABASE_URL,
  sync: () => !!CONFIG.SUPABASE_URL && !!CONFIG.SUPABASE_ANON_KEY,
};

// ═══ BRACELET GOOGLE FITBIT AIR → API Google Health ══════════
// Le bracelet se synchronise avec l'app Google Health ; TANDEM lit les
// données dans le cloud via l'API Google Health (OAuth Google, côté
// navigateur, sans secret). Doc : developers.google.com/health
const HEALTH = 'https://health.googleapis.com/v4/users/me/dataTypes/';
const SCOPES = [
  'https://www.googleapis.com/auth/googlehealth.activity_and_fitness.readonly',
  'https://www.googleapis.com/auth/googlehealth.sleep.readonly',
  'https://www.googleapis.com/auth/googlehealth.health_metrics_and_measurements.readonly',
].join(' ');

export function fitbitConnect() {
  const q = new URLSearchParams({
    client_id: CONFIG.GOOGLE_CLIENT_ID, redirect_uri: REDIRECT, response_type: 'token',
    scope: SCOPES, include_granted_scopes: 'true', state: 'google',
  });
  location.href = 'https://accounts.google.com/o/oauth2/v2/auth?' + q;
}

async function healthList(type, filter, pageSize = 10000) {
  const c = store.get().connections.fitbit;
  if (!c || Date.now() > c.exp) { const e = new Error('Reconnexion Google nécessaire'); e.reauth = true; throw e; }
  const out = [];
  let token = '';
  do {
    const q = new URLSearchParams({ filter, pageSize: String(pageSize) });
    if (token) q.set('pageToken', token);
    const r = await fetch(HEALTH + type + '/dataPoints?' + q, { headers: { Authorization: 'Bearer ' + c.access, Accept: 'application/json' } });
    if (r.status === 401) { const e = new Error('Reconnexion Google nécessaire'); e.reauth = true; throw e; }
    if (!r.ok) throw new Error(`Google Health (${type}) : ${r.status}`);
    const j = await r.json();
    out.push(...(j.dataPoints || []));
    token = j.nextPageToken || '';
  } while (token && out.length < 50000);
  return out;
}

const civil = (c) => c?.date ? `${c.date.year}-${String(c.date.month).padStart(2, '0')}-${String(c.date.day).padStart(2, '0')}` : null;
const ymd = (d) => d ? `${d.year}-${String(d.month).padStart(2, '0')}-${String(d.day).padStart(2, '0')}` : null;

// Récupère les N derniers jours : pas, minutes en zone active, FC repos, sommeil, courses
export async function fitbitSync(days = 7) {
  const s = store.get();
  const who = s.me;
  const start = store.addDays(store.today(), -(days - 1));
  const startZ = new Date(start + 'T00:00:00').toISOString();
  const settle = (p) => p.catch((e) => { if (e.reauth) throw e; console.warn(e); return []; });
  const [steps, azm, rhr, sleep, exo] = await Promise.all([
    settle(healthList('steps', `steps.interval.civil_start_time >= "${start}"`)),
    settle(healthList('active-zone-minutes', `activeZoneMinutes.interval.civil_start_time >= "${start}"`)),
    settle(healthList('daily-resting-heart-rate', `dailyRestingHeartRate.date >= "${start}"`)),
    settle(healthList('sleep', `sleep.interval.end_time >= "${startZ}"`, 25)),
    settle(healthList('exercise', `exercise.interval.civil_start_time >= "${start}"`, 25)),
  ]);
  if (store.get().demo) store.clearDemo();
  store.update((st) => {
    const p = st.players[who];
    const day = (d) => (p.days[d] ||= {});
    const stepSum = {}, azmSum = {};
    steps.forEach((x) => { const d = civil(x.steps?.interval?.civilStartTime); if (d) stepSum[d] = (stepSum[d] || 0) + +x.steps.count; });
    azm.forEach((x) => { const d = civil(x.activeZoneMinutes?.interval?.civilStartTime); if (d) azmSum[d] = (azmSum[d] || 0) + +x.activeZoneMinutes.activeZoneMinutes; });
    Object.entries(stepSum).forEach(([d, v]) => (day(d).steps = v));
    Object.entries(azmSum).forEach(([d, v]) => (day(d).azm = v));
    rhr.forEach((x) => { const d = ymd(x.dailyRestingHeartRate?.date); if (d) day(d).rhr = +x.dailyRestingHeartRate.beatsPerMinute; });
    sleep.filter((x) => x.sleep?.metadata?.mainSleep !== false).forEach((x) => {
      const it = x.sleep.interval;
      const d = civil(it.civilEndTime) || it.endTime?.slice(0, 10);
      if (!d) return;
      day(d).sleepMin = +(x.sleep.summary?.minutesAsleep || 0);
      const st0 = new Date(it.startTime);
      let m = st0.getHours() * 60 + st0.getMinutes();
      if (m < 12 * 60) m += 24 * 60; // coucher après minuit
      day(d).bedtime = m;
    });
    exo.filter((x) => /RUN/i.test(x.exercise?.exerciseType || '')).forEach((x) => {
      const id = 'gh' + x.name.split('/').pop();
      if (p.runs.some((r) => r.id === id)) return;
      const km = (+x.exercise.metricsSummary?.distanceMillimeters || 0) / 1e6;
      if (km < 0.5) return;
      const startT = new Date(x.exercise.interval.startTime).getTime();
      p.runs.push({ id, date: civil(x.exercise.interval.civilStartTime) || store.today(new Date(startT)), start: startT, km, sec: parseInt(x.exercise.activeDuration) || 0, routeId: null, source: 'fitbit' });
      p.xp += Math.round(km * 25);
    });
    p.runs.sort((a, b) => b.start - a.start);
    p.lastHealthSync = Date.now();
  });
  await pushSync().catch(() => {});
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
  // Google (flux navigateur) : le jeton revient dans le fragment #access_token=…
  const hp = new URLSearchParams(location.hash.slice(1));
  if (hp.get('access_token') && hp.get('state') === 'google') {
    history.replaceState(null, '', REDIRECT);
    store.update((s) => (s.connections.fitbit = { access: hp.get('access_token'), exp: Date.now() + (+hp.get('expires_in') || 3600) * 1000 - 60000 }));
    await fitbitSync(14);
    return 'fitbit';
  }
  if (hp.get('error') && hp.get('state') === 'google') { history.replaceState(null, '', REDIRECT); throw new Error('Connexion Google annulée'); }
  const q = new URLSearchParams(location.search);
  const code = q.get('code'), state = q.get('state');
  if (!code || !state) return null;
  history.replaceState(null, '', REDIRECT);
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
