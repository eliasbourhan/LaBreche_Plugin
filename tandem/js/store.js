// ─────────────────────────────────────────────────────────────
// TANDEM — état, persistance, XP, quêtes, séries
// ─────────────────────────────────────────────────────────────
import { ROUTES, QUEST_POOL, SEASON, BADGES, MISSIONS, other } from './data.js';

const KEY = 'tandem.v1';
const listeners = new Set();

export const today = (d = new Date()) => {
  const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return z.toISOString().slice(0, 10);
};
export const addDays = (iso, n) => {
  const d = new Date(iso + 'T12:00:00');
  d.setDate(d.getDate() + n);
  return today(d);
};

const blankPlayer = () => ({
  days: {},          // 'YYYY-MM-DD' -> { steps, sleepMin, azm, rhr, bedtime, runKm }
  runs: [],          // { id, date, start, km, sec, routeId, source, path? , strava? }
  xp: 0,
  claimed: {},       // nodes de saison / quêtes réclamées : 'q:2026-12-19:steps' -> true
  badges: {},
  skin: 'base',
  skins: { base: true },
  cheersSent: 0,
});

const fresh = () => ({
  me: null,                       // 'isaac' | 'justine'
  demo: true,
  players: { isaac: blankPlayer(), justine: blankPlayer() },
  challenges: [],                 // objectifs proposés : { id, from, to, text, kind, goal, reward, created, due }
  feed: [],                       // { t, who, kind: run|cheer|goal|invite, ... }
  connections: { fitbit: null, strava: null }, // tokens (par appareil = par joueur)
  sync: { duoCode: '', last: 0, cheerSeen: Date.now() },
});

let state = load();

function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && s.players) return s;
  } catch {}
  const s = fresh();
  seedDemo(s);
  return s;
}

export const get = () => state;
export function save() {
  localStorage.setItem(KEY, JSON.stringify(state));
  listeners.forEach((fn) => fn(state));
}
export const subscribe = (fn) => (listeners.add(fn), () => listeners.delete(fn));
export function update(fn) { fn(state); save(); }
export function reset() { state = fresh(); seedDemo(state); save(); }

export const me = () => state.players[state.me];
export const them = () => state.players[other(state.me)];

// ─── Niveaux ─────────────────────────────────────────────────
// niveau n atteint à 150 * n^1.5 XP cumulés (n >= 1)
export const xpForLevel = (n) => (n <= 1 ? 0 : Math.round(150 * Math.pow(n - 1, 1.5)));
export function levelOf(xp) {
  let n = 1;
  while (xp >= xpForLevel(n + 1)) n++;
  const lo = xpForLevel(n), hi = xpForLevel(n + 1);
  return { level: n, into: xp - lo, span: hi - lo, pct: (xp - lo) / (hi - lo) };
}

// ─── Quêtes du jour ──────────────────────────────────────────
// 3 quêtes par jour, tirées de façon déterministe à partir de la date
export function questsFor(date) {
  let h = 0;
  for (const c of date) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const pool = [...QUEST_POOL];
  const out = [];
  while (out.length < 3) out.push(pool.splice(h % pool.length, 1)[0]), (h = (h * 1103515245 + 12345) >>> 0);
  return out;
}

export function questProgress(p, q, date) {
  const d = p.days[date] || {};
  let v = 0;
  if (q.metric === 'runKm') v = p.runs.filter((r) => r.date === date).reduce((a, r) => a + r.km, 0);
  else if (q.metric === 'bedOk') v = d.bedtime != null && d.bedtime < 24 * 60 ? 1 : 0;
  else if (q.metric === 'rhrOk') v = d.rhr && d.rhr < 60 ? 1 : 0;
  else v = d[q.metric] || 0;
  return { value: v, pct: Math.min(1, v / q.goal), done: v >= q.goal };
}

// ─── Séries (streak) : un jour compte si ≥ 2 quêtes terminées
export function streakOf(p, upTo = today()) {
  let n = 0, d = upTo;
  const ok = (date) => questsFor(date).filter((q) => questProgress(p, q, date).done).length >= 2;
  if (!ok(d)) d = addDays(d, -1); // la journée en cours ne casse pas la série
  while (ok(d) && n < 400) n++, (d = addDays(d, -1));
  return n;
}

// ─── Parcours terminés ───────────────────────────────────────
export const routeDone = (p, id) => p.runs.some((r) => r.routeId === id);
export const bestOn = (p, id) => {
  const rs = p.runs.filter((r) => r.routeId === id);
  return rs.length ? rs.reduce((a, r) => (r.sec / r.km < a.sec / a.km ? r : a)) : null;
};

// Progression saison : nœud atteint si tous les parcours précédents sont faits
// et que le niveau est suffisant.
export function seasonState(p) {
  const lvl = levelOf(p.xp).level;
  let blocked = false;
  return SEASON.nodes.map((n, i) => {
    let status;
    if (blocked) status = 'locked';
    else if (n.type === 'start') status = 'done';
    else if (n.type === 'route' || n.type === 'boss') {
      const r = ROUTES.find((x) => x.id === n.route);
      if (routeDone(p, n.route)) status = 'done';
      else { status = lvl >= r.level ? 'current' : 'current-locked'; blocked = true; }
    } else if (n.type === 'finale') status = 'locked';
    else status = p.claimed['n:' + i] ? 'done' : 'claim';
    return { ...n, i, status };
  });
}

export function claimNode(i) {
  update((s) => {
    const p = s.players[s.me];
    const n = SEASON.nodes[i];
    if (p.claimed['n:' + i]) return;
    p.claimed['n:' + i] = true;
    if (n.xp) p.xp += n.xp;
    if (n.reward?.startsWith('skin:')) p.skins[n.reward.slice(5)] = true;
    if (n.reward === 'duo') p.xp += 50;
  });
}

export function claimQuest(q, date = today()) {
  const key = `q:${date}:${q.id}`;
  update((s) => {
    const p = s.players[s.me];
    if (p.claimed[key]) return;
    p.claimed[key] = true;
    p.xp += q.xp;
  });
}

// ─── Enregistrer une course ─────────────────────────────────
export function addRun(who, run) {
  let gained = 0, newBadges = [];
  update((s) => {
    const p = s.players[who];
    const r = { id: 'r' + Date.now().toString(36), date: today(new Date(run.start)), ...run };
    // validation d'un parcours : ≥ 90 % de sa distance
    if (r.routeId) {
      const route = ROUTES.find((x) => x.id === r.routeId);
      if (!route || r.km < route.km * 0.9) r.routeId = null;
    }
    p.runs.unshift(r);
    gained = Math.round(r.km * 25);
    if (r.routeId) {
      const route = ROUTES.find((x) => x.id === r.routeId);
      const first = p.runs.filter((x) => x.routeId === r.routeId).length === 1;
      gained += first ? route.xp : Math.round(route.xp / 3);
    }
    p.xp += gained;
    newBadges = checkBadges(s, who);
    s.feed.unshift({ t: Date.now(), who, kind: 'run', route: r.routeId || null });
    s.feed = s.feed.slice(0, 40);
  });
  return { gained, newBadges };
}

function checkBadges(s, who) {
  const p = s.players[who], o = s.players[other(who)];
  const got = [];
  const give = (id) => { if (!p.badges[id]) { p.badges[id] = Date.now(); got.push(BADGES.find((b) => b.id === id)); } };
  if (p.runs.length) give('first');
  if (p.runs.some((r) => r.km >= 10)) give('k10');
  if (p.runs.some((r) => new Date(r.start).getHours() < 7)) give('early');
  if (routeDone(p, 'atomium')) give('atomium');
  if (routeDone(p, 'soignes')) give('boss');
  if (new Set(p.runs.filter((r) => r.routeId).map((r) => r.routeId)).size >= 5) give('conquer');
  if (p.runs.some((r) => r.routeId && o.runs.some((x) => x.routeId === r.routeId && x.date === r.date))) give('duo');
  if (streakOf(p) >= 7) give('streak7');
  if ((p.cheersSent || 0) >= 10) give('cheer');
  let nights = 0;
  for (let i = 0; i < 7; i++) if ((p.days[addDays(today(), -i)]?.sleepMin || 0) >= 450) nights++;
  if (nights >= 7) give('sleep7');
  return got;
}

// ─── Bilan de la semaine (pour se comparer à SOI-MÊME) ─────
const mondayOf = (ref) => addDays(ref, -((new Date(ref + 'T12:00:00').getDay() + 6) % 7));
export function weekScore(p, ref = today()) {
  const monday = mondayOf(ref);
  let km = 0, steps = 0, sleep = 0, nights = 0, quests = 0;
  for (let i = 0; i < 7; i++) {
    const date = addDays(monday, i);
    if (date > ref) break;
    const day = p.days[date] || {};
    steps += day.steps || 0;
    if (day.sleepMin) sleep += day.sleepMin, nights++;
    quests += questsFor(date).filter((q) => questProgress(p, q, date).done).length;
  }
  p.runs.forEach((r) => { if (r.date >= monday && r.date <= ref) km += r.km; });
  return { km, steps, sleepAvg: nights ? sleep / nights : 0, quests, monday };
}
// cette semaine vs la même période la semaine dernière
export const selfCompare = (p) => ({ now: weekScore(p), before: weekScore(p, addDays(today(), -7)) });

// ─── Missions duo (progression commune) ─────────────────────
export function missionProgress(s, m) {
  const a = s.players.isaac, b = s.players.justine;
  const monday = mondayOf(today());
  const dates = Array.from({ length: 7 }, (_, i) => addDays(monday, i)).filter((d) => d <= today());
  let v = 0;
  if (m.kind === 'together') v = dates.filter((d) => a.runs.some((r) => r.date === d) && b.runs.some((r) => r.date === d)).length;
  if (m.kind === 'kmSum') v = [a, b].reduce((t, p) => t + p.runs.filter((r) => r.date >= monday).reduce((x, r) => x + r.km, 0), 0);
  if (m.kind === 'sleepBoth') v = dates.filter((d) => (a.days[d]?.sleepMin || 0) >= 420 && (b.days[d]?.sleepMin || 0) >= 420).length;
  if (m.kind === 'stepsSum') v = dates.reduce((t, d) => t + (a.days[d]?.steps || 0) + (b.days[d]?.steps || 0), 0);
  return { v, pct: Math.min(1, v / m.goal), done: v >= m.goal, key: `m:${monday}:${m.id}` };
}
export function claimMission(m) {
  update((s) => {
    const p = s.players[s.me];
    const { key, done } = missionProgress(s, m);
    if (!done || p.claimed[key]) return;
    p.claimed[key] = true;
    p.xp += m.xp;
    if (MISSIONS.every((x) => p.claimed[missionProgress(s, x).key]) && !p.badges.team) p.badges.team = Date.now();
  });
}

// ─── Objectifs proposés à l'autre & encouragements ──────────
export function sendChallenge(idea, reward) {
  update((s) => {
    s.challenges.unshift({
      id: 'c' + Date.now().toString(36), from: s.me, to: other(s.me), text: idea.text,
      kind: idea.kind, goal: idea.goal, reward, created: today(), due: addDays(today(), idea.days),
    });
    s.feed.unshift({ t: Date.now(), who: s.me, kind: 'goal', text: idea.text });
  });
}

export function sendCheer(msg, extra = {}) {
  let badge = null;
  update((s) => {
    const p = s.players[s.me];
    p.cheersSent = (p.cheersSent || 0) + 1;
    p.xp += 5; // encourager l'autre rapporte aussi
    s.feed.unshift({ t: Date.now(), who: s.me, kind: 'cheer', text: msg, ...extra });
    s.feed = s.feed.slice(0, 40);
    if (p.cheersSent >= 10 && !p.badges.cheer) { p.badges.cheer = Date.now(); badge = BADGES.find((b) => b.id === 'cheer'); }
  });
  return badge;
}

export function sendInvite(routeId) {
  update((s) => s.feed.unshift({ t: Date.now(), who: s.me, kind: 'invite', route: routeId }));
}

export function challengeProgress(s, c) {
  const p = s.players[c.to];
  const inWindow = (date) => date >= c.created && date <= c.due;
  const days = [];
  for (let d = c.created; d <= c.due; d = addDays(d, 1)) days.push(d);
  if (c.kind === 'runKm') {
    const v = p.runs.filter((r) => inWindow(r.date)).reduce((a, r) => a + r.km, 0);
    return { v, goal: c.goal, done: v >= c.goal };
  }
  if (c.kind === 'steps') {
    const v = days.filter((d) => (p.days[d]?.steps || 0) >= c.goal).length;
    return { v, goal: 3, done: v >= 3 };
  }
  if (c.kind === 'bed') {
    const v = days.filter((d) => { const b = p.days[d]?.bedtime; return b != null && b <= 23.5 * 60; }).length;
    return { v, goal: c.goal, done: v >= c.goal };
  }
  if (c.kind === 'sleep8') {
    const v = days.filter((d) => (p.days[d]?.sleepMin || 0) >= 480).length;
    return { v: Math.min(v, 1), goal: 1, done: v >= 1 };
  }
  if (c.kind === 'early') {
    const v = p.runs.filter((r) => inWindow(r.date) && new Date(r.start).getHours() < 8).length;
    return { v: Math.min(v, 1), goal: 1, done: v >= 1 };
  }
  return { v: 0, goal: 1, done: false };
}

// ─── Données de démonstration ───────────────────────────────
// Remplacées par les vraies données dès la connexion Fitbit / Strava.
function seedDemo(s) {
  const rnd = mulberry(7);
  const t = today();
  for (const who of ['isaac', 'justine']) {
    const p = s.players[who];
    for (let i = 13; i >= 0; i--) {
      const date = addDays(t, -i);
      const partial = i === 0 ? 0.55 : 1;
      p.days[date] = {
        steps: Math.round((7000 + rnd() * 6500) * partial),
        sleepMin: Math.round(380 + rnd() * 110),
        azm: Math.round((15 + rnd() * 40) * partial),
        rhr: Math.round(who === 'isaac' ? 54 + rnd() * 7 : 56 + rnd() * 7),
        bedtime: Math.round(22.5 * 60 + rnd() * 120),
      };
    }
  }
  const run = (who, daysAgo, km, pace, routeId, h = 18) => {
    const d = new Date(addDays(t, -daysAgo) + 'T00:00:00');
    d.setHours(h, 10);
    s.players[who].runs.push({ id: 'demo' + who + daysAgo, date: addDays(t, -daysAgo), start: d.getTime(), km, sec: Math.round(km * pace), routeId, source: 'demo' });
  };
  run('isaac', 1, 5.2, 312, 'cinquante');
  run('isaac', 4, 3.3, 298, 'cambre');
  run('isaac', 6, 2.5, 330, 'etangs', 7);
  run('isaac', 10, 6.1, 305, null);
  run('justine', 1, 5.3, 326, 'cinquante');
  run('justine', 3, 4.1, 340, 'josaphat');
  run('justine', 4, 3.3, 318, 'cambre');
  run('justine', 6, 2.5, 335, 'etangs', 7);
  run('justine', 8, 7.0, 330, null);
  for (const who of ['isaac', 'justine']) {
    const p = s.players[who];
    p.runs.sort((a, b) => b.start - a.start);
    p.xp = p.runs.reduce((a, r) => a + Math.round(r.km * 25) + (r.routeId ? ROUTES.find((x) => x.id === r.routeId).xp : 0), 0);
    p.xp += who === 'isaac' ? 120 : 190;
  }
  s.challenges = [
    { id: 'cdemo', from: 'justine', to: 'isaac', text: 'Au lit avant 23 h 30 trois soirs', kind: 'bed', goal: 3, reward: 'je prépare le brunch', created: addDays(t, -2), due: addDays(t, 3) },
    { id: 'cdemo2', from: 'isaac', to: 'justine', text: 'Un footing au lever du soleil', kind: 'early', goal: 1, reward: 'massage de 15 minutes', created: addDays(t, -1), due: addDays(t, 6) },
  ];
  s.feed = [
    { t: Date.now() - 3 * 36e5, who: 'justine', kind: 'cheer', text: 'Tu gères 🔥' },
    { t: Date.now() - 864e5, who: 'justine', kind: 'run', route: 'cinquante' },
    { t: Date.now() - 864e5 - 4e6, who: 'isaac', kind: 'run', route: 'cinquante' },
    { t: Date.now() - 2 * 864e5, who: 'justine', kind: 'goal', text: 'Au lit avant 23 h 30 trois soirs' },
  ];

  s.players.isaac.badges = { first: 1, duo: 1 };
  s.players.justine.badges = { first: 1, duo: 1 };
}

function mulberry(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Efface les données de démo (appelé à la 1re synchro réelle)
export function clearDemo() {
  update((s) => {
    if (!s.demo) return;
    s.demo = false;
    for (const who of ['isaac', 'justine']) {
      const p = s.players[who];
      p.days = {};
      p.runs = p.runs.filter((r) => r.source !== 'demo');
      p.xp = 0; p.badges = {}; p.claimed = {};
    }
    s.challenges = []; s.feed = [];
  });
}
