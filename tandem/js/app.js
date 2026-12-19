// ─────────────────────────────────────────────────────────────
// TANDEM — écrans et navigation
// ─────────────────────────────────────────────────────────────
import { PLAYERS, ROUTES, SEASON, BADGES, SKINS, CHALLENGE_IDEAS, REWARDS, MISSIONS, CHEERS, DIFF_LABEL, LEVEL_NAMES, other } from './data.js';
import * as store from './store.js';
import { icon, blob, trackEyes, $, $$, h, fmtNum, fmtPace, fmtDur, fmtSleep, ago, dayShort, haptic, toast, sheet, confetti, ring, countUp } from './ui.js';
import { openRun } from './run.js';
import * as integ from './integrations.js';

const app = $('#app');
const view = $('#view');
let current = 'home';
let map = null;

const S = () => store.get();
const ME = () => PLAYERS[S().me];
const THEM = () => PLAYERS[other(S().me)];
const skinColor = (who) => SKINS[S().players[who].skin]?.color || PLAYERS[who].blob;

// ═══ Démarrage ═══════════════════════════════════════════════
async function boot() {
  trackEyes();
  try {
    const r = await integ.handleRedirect();
    if (r) toast(r === 'fitbit' ? 'Bracelet connecté ✓ Données importées' : 'Strava connecté ✓');
  } catch (e) { toast(e.message); }
  if (!S().me) return onboarding();
  start();
}

function start() {
  document.documentElement.style.setProperty('--me', ME().color);
  document.documentElement.style.setProperty('--me-soft', ME().soft);
  document.documentElement.style.setProperty('--them', THEM().color);
  buildTabbar();
  go(location.hash.slice(1) || 'home');
  const refresh = () => integ.syncNow().then((ok) => { if (!ok) return; notifyCheers(); if (current !== 'map') rerender(); });
  refresh();
  setInterval(refresh, 60000);
}

// Affiche les nouveaux encouragements reçus de l'autre
function notifyCheers() {
  const s = S();
  const fresh = s.feed.filter((f) => f.who !== s.me && (f.kind === 'cheer' || f.kind === 'invite' || f.kind === 'goal') && f.t > (s.sync.cheerSeen || 0));
  if (!fresh.length) return;
  const f = fresh[0];
  toast(`💛 <b>${THEM().name}</b> ${feedText(f, s)}`, 4200);
  haptic([20, 60, 20]);
  store.update((st) => (st.sync.cheerSeen = Date.now()));
}

function onboarding() {
  view.innerHTML = '';
  const el = h(`
  <section class="onb">
    <div class="onb-top">
      <div class="logo">TAN<span>DEM</span></div>
      <p class="onb-kicker">Courir à deux. Se dépasser à deux.</p>
    </div>
    <div class="onb-blobs">${blob({ color: PLAYERS.isaac.blob, size: 150, cls: 'b1' })}${blob({ color: PLAYERS.justine.blob, size: 130, cls: 'b2' })}</div>
    <h1>Qui es-tu&nbsp;?</h1>
    <div class="onb-pick">
      <button data-who="isaac" style="--c:${PLAYERS.isaac.color}"><span>Isaac</span>${icon('chev')}</button>
      <button data-who="justine" style="--c:${PLAYERS.justine.color}"><span>Justine</span>${icon('chev')}</button>
    </div>
    <p class="onb-note">Un cadeau pour vous deux 💛 — chacun installe l'app sur son téléphone.</p>
  </section>`);
  view.appendChild(el);
  el.querySelectorAll('[data-who]').forEach((b) => (b.onclick = () => {
    haptic(20);
    store.update((s) => (s.me = b.dataset.who));
    el.classList.add('out');
    setTimeout(() => { start(); setTimeout(welcomeSheet, 500); }, 350);
  }));
}

function welcomeSheet() {
  sheet(`
    <div class="welcome">
      ${blob({ color: ME().blob, mood: 'wow', size: 110 })}
      <h2>Salut ${ME().name} !</h2>
      <p>Ici, chaque pas, chaque nuit de sommeil et chaque footing te font gagner de l'XP. Ici on ne se compare qu'à soi-même : ${THEM().name} et toi formez une équipe. Découvrez les parcours de Bruxelles, encouragez-vous, et bouclez la saison ensemble avant le grand départ pour Paris.</p>
      <ol class="steps">
        <li><b>1</b> Lie ton téléphone à celui de ${THEM().name} (onglet Profil)</li>
        <li><b>2</b> Connecte Strava pour y envoyer tes courses</li>
        <li><b>3</b> Choisis un parcours sur la carte et cours !</li>
      </ol>
      <p class="muted small">En attendant, l'app affiche des données d'exemple pour que tu puisses tout explorer.</p>
      <button class="btn" data-close>C'est parti</button>
    </div>`);
}

// ═══ Barre d'onglets ═════════════════════════════════════════
const TABS = [
  ['home', 'Accueil', 'home'], ['map', 'Carte', 'map'], ['run', '', 'run'], ['duo', 'Duo', 'duo'], ['me', 'Profil', 'user'],
];
function buildTabbar() {
  $('#tabbar')?.remove();
  const bar = h(`<nav id="tabbar">${TABS.map(([id, label, ic]) => id === 'run'
    ? `<button class="tab-run" data-tab="run" aria-label="Courir">${icon('run', 28, 2.2)}</button>`
    : `<button data-tab="${id}">${icon(ic, 22)}<span>${label}</span></button>`).join('')}</nav>`);
  app.appendChild(bar);
  bar.onclick = (e) => {
    const t = e.target.closest('[data-tab]')?.dataset.tab;
    if (!t) return;
    haptic(8);
    if (t === 'run') return pickRunSheet();
    go(t);
  };
}

function go(tab) {
  if (!['home', 'map', 'journey', 'duo', 'me'].includes(tab)) tab = 'home';
  current = tab;
  history.replaceState(null, '', '#' + tab);
  $$('#tabbar [data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab || (tab === 'journey' && b.dataset.tab === 'home')));
  if (tab !== 'map' && map) map.pause();
  app.dataset.tab = tab;
  rerender(true);
}

function rerender(animate) {
  if (!S().me) return;
  const render = { home: Home, map: MapView, journey: Journey, duo: Duo, me: Profile }[current];
  if (current === 'map' && map) { map.refresh(); map.resume(); return; }
  view.innerHTML = '';
  const el = render();
  if (animate) el.classList.add('enter');
  view.appendChild(el);
  view.scrollTop = 0;
}

// ═══ ACCUEIL ═════════════════════════════════════════════════
function Home() {
  const s = S(), p = store.me(), o = store.them();
  const t = store.today();
  const d = p.days[t] || {};
  const lv = store.levelOf(p.xp);
  const streak = store.streakOf(p);
  const quests = store.questsFor(t);
  const done = quests.filter((q) => store.questProgress(p, q, t).done).length;
  const hour = new Date().getHours();
  const hello = hour < 6 ? 'Encore debout' : hour < 12 ? 'Bonjour' : hour < 18 ? 'Salut' : 'Bonsoir';
  const mood = (d.sleepMin || 0) < 400 && hour < 12 ? 'sleepy' : done >= 2 ? 'fire' : 'happy';
  const seasonNodes = store.seasonState(p);
  const next = seasonNodes.find((n) => n.route && n.status.startsWith('current'));
  const nextRoute = next?.route ? ROUTES.find((r) => r.id === next.route) : null;
  const cmp = store.selfCompare(p);
  const lastCheer = s.feed.find((f) => f.kind === 'cheer' && f.who !== s.me);
  const missionsDone = MISSIONS.filter((m) => store.missionProgress(s, m).done).length;
  const teamKm = MISSIONS.find((m) => m.id === 'km');
  const teamPr = store.missionProgress(s, teamKm);
  const yday = store.addDays(t, -1);

  const el = h(`
  <section class="screen home">
    ${s.demo ? `<button class="demo-banner" data-go="me">${icon('watch', 16)} Données d'exemple · Lie vos téléphones ${icon('chev', 14)}</button>` : ''}
    <header class="top">
      <div class="avatar" style="--c:${ME().color}">${ME().name[0]}</div>
      <div class="lvl-pill"><b>Niv. ${lv.level}</b><span>${LEVEL_NAMES[Math.min(lv.level - 1, LEVEL_NAMES.length - 1)]}</span><i style="--p:${lv.pct}"></i></div>
      <div class="streak ${streak ? 'on' : ''}">${icon('flame', 18)}<b>${streak}</b></div>
    </header>

    <div class="hero">
      <h1>${hello}<br><span class="hl">${ME().name}.</span></h1>
      <p class="hero-sub">Tu as bouclé <mark class="m1">${done}/3 quêtes</mark> aujourd'hui${streak ? ` et tu tiens une série de <mark class="m2">${streak} jour${streak > 1 ? 's' : ''}</mark>` : ''}.</p>
      <div class="hero-blob">${blob({ color: skinColor(s.me), mood, size: 118 })}</div>
    </div>

    <div class="week">${Array.from({ length: 7 }, (_, i) => {
      const date = store.addDays(t, i - 6);
      const n = store.questsFor(date).filter((q) => store.questProgress(p, q, date).done).length;
      const st = date === t ? 'today' : n >= 2 ? 'ok' : n ? 'meh' : 'no';
      return `<div class="wd ${st}"><span class="wd-dot">${n >= 2 ? icon('check', 14, 3) : n}</span><span>${dayShort(date)}</span></div>`;
    }).join('')}</div>

    <h3 class="sec-t">Quêtes du jour <span>${done}/3</span></h3>
    <div class="quests">${quests.map((q) => {
      const pr = store.questProgress(p, q, t);
      const claimed = p.claimed[`q:${t}:${q.id}`];
      const val = q.metric === 'sleepMin' ? fmtSleep(pr.value) : q.metric === 'runKm' ? pr.value.toFixed(1) + ' km' : q.goal === 1 ? (pr.done ? 'OK' : '–') : fmtNum(pr.value);
      return `<div class="quest ${pr.done ? 'done' : ''}" data-q="${q.id}">
        ${ring(pr.pct, { size: 52, stroke: 6, color: pr.done ? '#0E0E12' : ME().color, inner: icon(q.icon, 20) })}
        <div class="q-txt"><b>${q.label}</b><span>${val}</span></div>
        ${pr.done ? (claimed ? `<span class="q-ok">${icon('check', 18, 3)}</span>` : `<button class="q-claim" data-claim="${q.id}">+${q.xp} XP</button>`) : `<span class="q-xp">+${q.xp}</span>`}
      </div>`;
    }).join('')}</div>

    <div class="tiles">
      <div class="tile t-sleep">
        <span class="t-k">${icon('moon', 16)} Sommeil</span>
        <b class="t-v">${fmtSleep(d.sleepMin)}</b>
        <div class="bars">${Array.from({ length: 7 }, (_, i) => { const v = p.days[store.addDays(t, i - 6)]?.sleepMin || 0; return `<i style="--h:${Math.min(1, v / 540)}"></i>`; }).join('')}</div>
      </div>
      <div class="tile t-steps">
        <span class="t-k">${icon('foot', 16)} Pas</span>
        <b class="t-v" data-count="${d.steps || 0}">0</b>
        <span class="t-s">hier ${fmtNum(p.days[yday]?.steps || 0)}</span>
      </div>
      <div class="tile t-heart">
        <span class="t-k">${icon('heart', 16)} FC repos</span>
        <b class="t-v">${d.rhr || '–'}<small>bpm</small></b>
        <span class="t-s">${d.azm || 0} min en zone active</span>
      </div>
    </div>

    ${progressCard(cmp)}

    ${nextRoute ? `
    <button class="next-card" data-route="${nextRoute.id}">
      <div class="nc-l"><span class="chip">${next.type === 'boss' ? 'BOSS' : 'Prochaine étape'}</span>
      <h2>${nextRoute.name}</h2><p>${nextRoute.area} · ${nextRoute.km} km · +${nextRoute.xp} XP</p></div>
      <div class="nc-r">${icon('chev', 28, 2.5)}</div>
    </button>` : ''}

    <button class="journey-card" data-go="journey">
      <div><span class="chip dark">${SEASON.name}</span><h2>Ta saison</h2><p>${seasonNodes.filter((n) => n.status === 'done').length}/${SEASON.nodes.length} étapes</p></div>
      <div class="jc-mini">${seasonNodes.slice(0, 8).map((n) => `<i class="${n.status}"></i>`).join('')}</div>
    </button>

    <button class="team-card" data-go="duo">
      <div class="tc-blobs">${blob({ color: skinColor(s.me), size: 58 })}${blob({ color: skinColor(other(s.me)), size: 58 })}</div>
      <div class="tc-t">
        <span>${ME().name} & ${THEM().name}</span>
        <b>${missionsDone}/${MISSIONS.length} missions duo</b>
        <div class="tc-bar"><i style="width:${teamPr.pct * 100}%"></i></div>
        <small>${teamPr.v.toFixed(1)} / ${teamKm.goal} km à deux cette semaine</small>
      </div>
    </button>
    ${lastCheer && Date.now() - lastCheer.t < 3 * 864e5 ? `<div class="cheer-in">${blob({ color: skinColor(other(s.me)), size: 44, mood: 'happy' })}<p><b>${THEM().name}</b> t'envoie : « ${lastCheer.text} »</p><time>${ago(lastCheer.t)}</time></div>` : ''}
  </section>`);

  el.querySelectorAll('[data-count]').forEach((n) => countUp(n, +n.dataset.count));
  el.onclick = (e) => {
    const g = e.target.closest('[data-go]')?.dataset.go;
    if (g) return go(g);
    const c = e.target.closest('[data-claim]')?.dataset.claim;
    if (c) {
      const q = quests.find((x) => x.id === c);
      store.claimQuest(q); haptic([20, 40, 20]);
      flyXP(e.target, q.xp);
      return setTimeout(() => rerender(), 650);
    }
    const r = e.target.closest('[data-route]')?.dataset.route;
    if (r) return routeSheet(r);
  };
  return el;
}

// Ta progression : uniquement par rapport à toi-même, toujours formulée positivement
function progressCard({ now, before }) {
  const line = (label, a, b, fmt, unit = '') => {
    const diff = a - b;
    const up = diff > 0.0001;
    const tag = !b ? 'nouveau' : up ? `+${fmt(diff)}${unit}` : 'à ton rythme';
    return `<div class="pg-row"><span>${label}</span><b>${fmt(a)}${unit}</b><em class="${up ? 'up' : ''}">${tag}</em></div>`;
  };
  const better = [now.km > before.km, now.steps > before.steps, now.sleepAvg > before.sleepAvg].filter(Boolean).length;
  const msg = better >= 2 ? 'Tu progresses par rapport à la semaine dernière 🔥' : better === 1 ? 'Ça avance, un pas après l\'autre.' : 'Semaine plus calme — le repos fait aussi partie de l\'entraînement.';
  return `<div class="progress-card">
    <div class="pg-h"><span class="chip">Toi vs toi</span><small>même période, semaine dernière</small></div>
    <p class="pg-msg">${msg}</p>
    ${line('Course', now.km, before.km, (v) => v.toFixed(1), ' km')}
    ${line('Pas', now.steps, before.steps, (v) => fmtNum(v))}
    ${line('Sommeil moyen', now.sleepAvg, before.sleepAvg, (v) => fmtSleep(v))}
  </div>`;
}

// Texte d'une entrée du fil, sans chiffres de performance
function feedText(f, s) {
  const mine = f.who === s.me;
  const r = f.route && ROUTES.find((x) => x.id === f.route);
  const other_ = PLAYERS[other(f.who)].name;
  if (f.kind === 'run') return `${mine ? 'as bouclé' : 'a bouclé'} un footing${r ? ` sur « ${r.name} »` : ''} 🎉`;
  if (f.kind === 'cheer') return mine ? `as encouragé ${other_} : « ${f.text} »` : `t'encourage : « ${f.text} »`;
  if (f.kind === 'goal') return mine ? `as proposé un objectif à ${other_} : « ${f.text} »` : `te propose un objectif : « ${f.text} »`;
  if (f.kind === 'invite') return mine ? `as proposé à ${other_} de courir « ${r?.name} » ensemble` : `te propose de courir « ${r?.name} » ensemble 🏃`;
  return f.text || '';
}

function flyXP(from, xp) {
  const r = from.getBoundingClientRect();
  const el = h(`<div class="fly-xp" style="left:${r.left + r.width / 2}px;top:${r.top}px">+${xp} XP</div>`);
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 1000);
}

// ═══ CARTE 3D ════════════════════════════════════════════════
function routeStatus(id) {
  const p = store.me(), o = store.them();
  const r = ROUTES.find((x) => x.id === id);
  const m = store.routeDone(p, id), t = store.routeDone(o, id);
  if (m && t) return { state: 'both' };
  if (m) return { state: 'mine' };
  if (t) return { state: 'theirs' };
  return { state: store.levelOf(p.xp).level >= r.level ? 'open' : 'locked' };
}

let mapEl = null;
function MapView() {
  if (mapEl) return mapEl;
  const p = store.me();
  const conquered = ROUTES.filter((r) => store.routeDone(p, r.id)).length;
  const el = h(`
  <section class="screen mapview">
    <div class="map-canvas"></div>
    <header class="map-head">
      <div class="map-title"><small>Bruxelles</small><b>Les parcours</b></div>
      <div class="map-count"><b>${conquered}</b>/${ROUTES.length}<span>conquis</span></div>
    </header>
    <div class="map-legend">
      <span><i style="background:var(--me)"></i>${ME().name}</span>
      <span><i style="background:var(--them)"></i>${THEM().name}</span>
      <span><i style="background:#C8EE2C"></i>Ensemble</span>
      <span><i style="background:#0E0E12"></i>À faire</span>
    </div>
    <div class="map-paris"><span>${icon('paris', 16)}</span>Paris — débloqué en fin de saison</div>
    <button class="map-reset icon-btn" aria-label="Vue d'ensemble">${icon('target', 20)}</button>
    <div class="map-loading">${blob({ color: ME().blob, size: 80 })}<span>On construit Bruxelles…</span></div>
  </section>`);
  mapEl = el;
  requestAnimationFrame(async () => {
    try {
      const { createMap } = await import('./map3d.js');
      map = createMap(el.querySelector('.map-canvas'), {
        statusOf: routeStatus,
        colors: { me: ME().color, them: THEM().color },
        onSelect: (id) => id && routeSheet(id, () => map.overview()),
      });
    } catch (e) {
      el.querySelector('.map-loading span').textContent = 'La carte 3D ne peut pas se charger sur cet appareil.';
      console.error(e);
      return;
    }
    el.querySelector('.map-loading').classList.add('gone');
  });
  el.querySelector('.map-reset').onclick = () => map?.overview();
  return el;
}

function routeSheet(id, onClose) {
  const r = ROUTES.find((x) => x.id === id);
  const p = store.me(), o = store.them();
  const st = routeStatus(id).state;
  const mb = store.bestOn(p, id);
  const md = store.routeDone(p, id), od = store.routeDone(o, id);
  const locked = st === 'locked';
  const close = sheet(`
    <div class="route-sheet ${r.boss ? 'boss' : ''}">
      <div class="rs-head">
        <span class="chip ${r.boss ? 'dark' : ''}">${r.tag}</span>
        <span class="diff">${'●'.repeat(r.diff)}<i>${'●'.repeat(4 - r.diff)}</i> ${DIFF_LABEL[r.diff]}</span>
      </div>
      <h2>${r.name}</h2>
      <p class="rs-area">${icon('pin', 16)} ${r.area}</p>
      <div class="rs-stats">
        <div><b>${r.km}</b><span>km</span></div>
        <div><b>${r.dplus}</b><span>m D+</span></div>
        <div><b class="lime-bg">+${r.xp}</b><span>XP</span></div>
      </div>
      <p class="rs-desc">${r.desc}</p>
      <div class="rs-team">
        <span class="${md ? 'on' : ''}" style="--c:var(--me)">${icon(md ? 'check' : 'run', 16, 2.5)} Toi</span>
        <span class="${od ? 'on' : ''}" style="--c:var(--them)">${icon(od ? 'check' : 'run', 16, 2.5)} ${THEM().name}</span>
        <em>${md && od ? 'Conquis à deux 💛' : md || od ? 'Plus qu\'un pour le conquérir à deux' : 'À découvrir ensemble'}</em>
      </div>
      ${mb ? `<p class="rs-record">${icon('star', 15)} Ton record ici : <b>${fmtPace(mb.sec / mb.km)}/km</b> — à toi de le battre</p>` : ''}
      ${locked
        ? `<button class="btn" disabled>${icon('lock', 18)} Débloqué au niveau ${r.level}</button>`
        : `<div class="rs-actions"><button class="btn go" data-start>${icon('play', 18)} Lancer ce parcours</button>
           <button class="btn light sq" data-invite aria-label="Proposer à ${THEM().name} de le courir ensemble">${icon('duo', 20)}</button></div>`}
      <a class="rs-link" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(r.area + ', Bruxelles')}">${icon('pin', 15)} Itinéraire vers le départ</a>
    </div>`, {
    onMount: (w, c) => {
      w.querySelector('[data-start]')?.addEventListener('click', () => { c(); openRun(id, () => { mapEl = null; map?.dispose(); map = null; rerender(); }); });
      w.querySelector('[data-invite]')?.addEventListener('click', () => {
        c();
        store.sendInvite(id);
        integ.pushSync().catch(() => {});
        toast(`Proposé à ${THEM().name} : on le court ensemble ? ${icon('send', 16)}`);
      });
      w.querySelector('.sheet-bg').addEventListener('click', () => onClose?.());
    },
  });
}

function pickRunSheet() {
  const p = store.me();
  const lvl = store.levelOf(p.xp).level;
  const list = ROUTES.filter((r) => lvl >= r.level);
  sheet(`
    <div class="pick-run">
      <h2>On court où&nbsp;?</h2>
      <button class="free-run" data-r="">${icon('run', 24)}<div><b>Course libre</b><span>Juste courir, l'XP suit les kilomètres</span></div>${icon('chev')}</button>
      <h3 class="sec-t">Parcours débloqués</h3>
      <div class="run-list">${list.map((r) => `
        <button data-r="${r.id}" class="${store.routeDone(p, r.id) ? 'done' : ''}">
          <span class="rl-km"><b>${r.km}</b>km</span>
          <span class="rl-t"><b>${r.name}</b><small>${r.area}</small></span>
          <span class="rl-xp">+${r.xp}</span>
        </button>`).join('')}</div>
    </div>`, {
    onMount: (w, c) => w.querySelectorAll('[data-r]').forEach((b) => (b.onclick = () => { c(); openRun(b.dataset.r || null, () => { mapEl = null; map?.dispose(); map = null; rerender(); }); })),
  });
}

// ═══ SAISON (Journey) ════════════════════════════════════════
function Journey() {
  const p = store.me();
  const nodes = store.seasonState(p);
  const W = Math.min(innerWidth, 480);
  const step = 92;
  const xs = [0.5, 0.72, 0.78, 0.6, 0.35, 0.22, 0.3, 0.5];
  const pos = nodes.map((n, i) => ({ x: xs[i % xs.length] * W, y: 120 + (nodes.length - 1 - i) * step }));
  const height = 120 + nodes.length * step + 40;
  const tile = (n) => {
    const kind = n.type === 'boss' ? 'boss' : n.type === 'chest' ? 'chest' : n.type === 'gift' ? 'gift' : n.type === 'route' ? 'route' : n.type === 'finale' ? 'finale' : n.type === 'start' ? 'start' : 'xp';
    const r = n.route ? ROUTES.find((x) => x.id === n.route) : null;
    const label = r ? r.name : n.type === 'xp' ? `${n.xp}` : n.label;
    const ic = { boss: 'crown', chest: 'chest', gift: 'gift', route: 'run', finale: 'paris', start: 'flame', xp: 'bolt' }[kind];
    return `<button class="node ${kind} ${n.status}" data-node="${n.i}" style="left:${pos[n.i].x}px;top:${pos[n.i].y}px">
      <span class="slab"><span class="slab-top">${icon(n.status === 'locked' ? 'lock' : ic, kind === 'xp' ? 18 : 24)}</span></span>
      ${kind === 'xp' ? `<span class="n-xp">${label}</span>` : `<span class="n-label">${label}</span>`}
      ${n.status === 'current' || n.status === 'current-locked' ? `<span class="you" style="--c:${skinColor(S().me)}">${blob({ color: skinColor(S().me), size: 46 })}</span>` : ''}
    </button>`;
  };
  const pathD = pos.map((q, i) => (i ? `L${q.x} ${q.y + 22}` : `M${q.x} ${q.y + 22}`)).join(' ');
  const el = h(`
  <section class="screen journey">
    <header class="j-head">
      <button class="icon-btn" data-back>${icon('back')}</button>
      <div><small>${SEASON.name}</small><b>${SEASON.subtitle}</b></div>
    </header>
    <div class="j-scroll" style="height:${height}px">
      <svg class="j-path" width="${W}" height="${height}"><path d="${pathD}" /></svg>
      ${nodes.map(tile).join('')}
    </div>
  </section>`);
  el.querySelector('[data-back]').onclick = () => go('home');
  el.onclick = (e) => {
    const b = e.target.closest('[data-node]');
    if (!b) return;
    const n = nodes[+b.dataset.node];
    haptic(10);
    if (n.status === 'claim') {
      store.claimNode(n.i);
      confetti();
      const msg = n.reward?.startsWith('skin:') ? `Nouveau look débloqué : <b>${SKINS[n.reward.slice(5)].name}</b>` : n.reward === 'duo' ? 'Bonus duo +50 XP — envoie un encouragement à ' + THEM().name : `+${n.xp} XP`;
      toast(msg);
      setTimeout(() => rerender(), 500);
    } else if (n.route && n.status !== 'locked') routeSheet(n.route);
    else if (n.type === 'finale') toast('Termine le boss pour débloquer Paris 🗼');
    else if (n.status === 'locked') toast('Avance dans la saison pour débloquer cette étape');
  };
  requestAnimationFrame(() => {
    const cur = el.querySelector('.node.current, .node.current-locked, .node.claim');
    cur?.scrollIntoView({ block: 'center' });
  });
  return el;
}

// ═══ DUO ═════════════════════════════════════════════════════
function Duo() {
  const s = S(), p = store.me(), o = store.them();
  const missions = MISSIONS.map((m) => ({ m, pr: store.missionProgress(s, m) }));
  const done = missions.filter((x) => x.pr.done).length;
  const routesTogether = ROUTES.filter((r) => store.routeDone(p, r.id) && store.routeDone(o, r.id)).length;
  const ch = s.challenges.filter((c) => store.today() <= store.addDays(c.due, 3));
  const el = h(`
  <section class="screen duo">
    <div class="team-board">
      <div class="tb-head"><span>${ME().name} & ${THEM().name}</span><span>Semaine en équipe</span></div>
      <div class="tb-blobs">${blob({ color: skinColor(s.me), size: 92, mood: done >= 2 ? 'fire' : 'happy' })}${blob({ color: skinColor(other(s.me)), size: 92, mood: done >= 2 ? 'fire' : 'happy' })}</div>
      <div class="tb-big"><span data-count="${done}">0</span><small>/${MISSIONS.length}</small></div>
      <p class="tb-sub">missions duo réussies cette semaine</p>
      <div class="tb-row"><div><b>${routesTogether}</b><span>parcours conquis à deux</span></div><div><b>${store.missionProgress(s, MISSIONS[0]).v}</b><span>footings ensemble</span></div></div>
    </div>

    <h3 class="sec-t">Missions duo <span>se gagnent à deux</span></h3>
    <div class="missions">${missions.map(({ m, pr }) => {
      const claimed = p.claimed[pr.key];
      const val = m.kind === 'kmSum' ? `${pr.v.toFixed(1)} / ${m.goal} km` : m.kind === 'stepsSum' ? `${fmtNum(pr.v)} / ${fmtNum(m.goal)}` : `${pr.v} / ${m.goal}`;
      return `<div class="mission ${pr.done ? 'done' : ''}">
        <span class="m-ic">${icon(m.icon, 20)}</span>
        <div class="m-t"><b>${m.text}</b><div class="m-bar"><i style="width:${pr.pct * 100}%"></i></div><small>${val}</small></div>
        ${pr.done ? (claimed ? `<span class="q-ok">${icon('check', 18, 3)}</span>` : `<button class="q-claim" data-mission="${m.id}">+${m.xp}</button>`) : `<span class="q-xp">+${m.xp}</span>`}
      </div>`;
    }).join('')}</div>

    <h3 class="sec-t">Encourager ${THEM().name}</h3>
    <div class="cheers">${CHEERS(s.me).map((c, i) => `<button data-cheer="${i}">${c}</button>`).join('')}</div>

    <div class="sec-row"><h3 class="sec-t">Coups de pouce</h3><button class="btn small" data-new>${icon('plus', 16)} Proposer</button></div>
    <div class="challenges">${ch.length ? ch.map((c) => {
      const pr = store.challengeProgress(s, c);
      const forMe = c.to === s.me;
      const late = store.today() > c.due;
      return `<div class="chal ${pr.done ? 'done' : ''} ${late && !pr.done ? 'late' : ''} ${forMe ? 'for-me' : 'by-me'}">
        <div class="chal-h"><span>${forMe ? `${PLAYERS[c.from].name} croit en toi` : `Proposé à ${PLAYERS[c.to].name}`}</span><span>${pr.done ? 'Réussi 🎉' : late ? 'On retente ?' : 'jusqu\'au ' + new Date(c.due + 'T12:00').toLocaleDateString('fr-BE', { weekday: 'short', day: 'numeric' })}</span></div>
        <b>${c.text}</b>
        <div class="chal-bar"><i style="width:${Math.min(100, (pr.v / pr.goal) * 100)}%"></i></div>
        <p class="stake">${icon('gift', 14)} ${forMe ? `Si tu réussis, ${PLAYERS[c.from].name} promet : « ${c.reward} »` : `Si ${PLAYERS[c.to].name} réussit, tu as promis : « ${c.reward} »`}</p>
        ${!forMe && pr.done ? `<button class="btn small go" data-cheer-goal="${c.id}">${icon('heart', 15)} Féliciter</button>` : ''}
      </div>`;
    }).join('') : `<p class="empty">Propose un petit objectif à ${THEM().name}, avec une récompense de ta part 💛</p>`}</div>

    <h3 class="sec-t">Fil d'équipe</h3>
    <div class="feed">${s.feed.slice(0, 12).map((f) => `
      <div class="fi"><span class="fi-dot" style="background:${PLAYERS[f.who].color}">${PLAYERS[f.who].name[0]}</span>
      <p><b>${f.who === s.me ? 'Tu' : PLAYERS[f.who].name}</b> ${feedText(f, s)}</p>
      ${f.who !== s.me && f.kind === 'run' ? `<button class="fi-clap" data-clap aria-label="Bravo">👏</button>` : `<time>${ago(f.t)}</time>`}</div>`).join('') || '<p class="empty">Rien pour l\'instant.</p>'}</div>
    <p class="privacy">${icon('lock', 14)} Ici, pas de classement : vous voyez ce que l'autre accomplit, jamais ses temps ni ses chiffres.</p>
  </section>`);
  el.querySelectorAll('[data-count]').forEach((n) => countUp(n, +n.dataset.count, { fmt: (v) => Math.round(v) }));
  el.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if ('new' in b.dataset) return newChallengeSheet();
    if (b.dataset.mission) {
      store.claimMission(MISSIONS.find((m) => m.id === b.dataset.mission));
      haptic([20, 40, 20]); flyXP(b, MISSIONS.find((m) => m.id === b.dataset.mission).xp); confetti();
      return setTimeout(() => rerender(), 650);
    }
    let msg = null;
    if (b.dataset.cheer) msg = CHEERS(s.me)[+b.dataset.cheer];
    if ('clap' in b.dataset) msg = 'Bravo ! 👏';
    if (b.dataset.cheerGoal) msg = 'Objectif réussi, bravo ! 🎉';
    if (msg) {
      const badge = store.sendCheer(msg);
      integ.pushSync().catch(() => {});
      haptic([15, 30, 15]);
      toast(`Envoyé à ${THEM().name} 💛`);
      if (badge) setTimeout(() => toast(`Nouveau badge : <b>${badge.name}</b>`), 1500);
      setTimeout(() => rerender(), 400);
    }
  };
  return el;
}

function runRow(r) {
  const rt = r.routeId && ROUTES.find((x) => x.id === r.routeId);
  return `<div class="run-row"><div class="rr-km"><b>${r.km.toFixed(1)}</b><span>km</span></div>
    <div class="rr-t"><b>${rt ? rt.name : 'Course libre'}</b><span>${new Date(r.start).toLocaleDateString('fr-BE', { weekday: 'long', day: 'numeric', month: 'short' })} · ${fmtDur(r.sec)}</span></div>
    <div class="rr-p">${fmtPace(r.sec / r.km)}<small>/km</small></div></div>`;
}

function newChallengeSheet() {
  let pick = 0, reward = 0;
  const she = S().me === 'isaac';
  sheet(`
    <div class="new-chal">
      <h2>Un coup de pouce pour ${THEM().name}</h2>
      <p class="muted small">Un petit objectif bienveillant, adapté à ${she ? 'elle' : 'lui'} — pas une compétition.</p>
      <div class="opts">${CHALLENGE_IDEAS.map((c, i) => `<button data-i="${i}" class="${i ? '' : 'on'}">${c.text}<small>${c.days} jours</small></button>`).join('')}</div>
      <h3 class="sec-t">Ta récompense si ${she ? 'elle' : 'il'} réussit</h3>
      <div class="stakes">${REWARDS.map((t, i) => `<button data-s="${i}" class="${i ? '' : 'on'}">${t[0].toUpperCase() + t.slice(1)}</button>`).join('')}</div>
      <button class="btn go" data-send>${icon('send', 18)} Envoyer à ${THEM().name}</button>
    </div>`, {
    onMount: (w, close) => {
      w.querySelectorAll('[data-i]').forEach((b) => (b.onclick = () => { pick = +b.dataset.i; w.querySelectorAll('[data-i]').forEach((x) => x.classList.toggle('on', x === b)); }));
      w.querySelectorAll('[data-s]').forEach((b) => (b.onclick = () => { reward = +b.dataset.s; w.querySelectorAll('[data-s]').forEach((x) => x.classList.toggle('on', x === b)); }));
      w.querySelector('[data-send]').onclick = () => {
        store.sendChallenge(CHALLENGE_IDEAS[pick], REWARDS[reward]);
        integ.pushSync().catch(() => {});
        haptic([20, 40, 20]); close();
        toast(`Envoyé à ${THEM().name} 💛`);
        rerender();
      };
    },
  });
}

// ═══ PROFIL ══════════════════════════════════════════════════
function Profile() {
  const s = S(), p = store.me();
  const lv = store.levelOf(p.xp);
  const totalKm = p.runs.reduce((a, r) => a + r.km, 0);
  const el = h(`
  <section class="screen profile">
    <div class="pf-card" style="--c:${ME().color}">
      <div class="pf-blob">${blob({ color: skinColor(s.me), size: 120 })}</div>
      <h1>${ME().name}</h1>
      <p>Niveau ${lv.level} · ${LEVEL_NAMES[Math.min(lv.level - 1, LEVEL_NAMES.length - 1)]}</p>
      <div class="pf-xp"><i style="width:${lv.pct * 100}%"></i></div>
      <small>${fmtNum(lv.into)} / ${fmtNum(lv.span)} XP vers le niveau ${lv.level + 1}</small>
      <div class="pf-stats"><div><b>${totalKm.toFixed(0)}</b><span>km au total</span></div><div><b>${p.runs.length}</b><span>courses</span></div><div><b>${store.streakOf(p)}</b><span>jours de série</span></div></div>
    </div>

    <h3 class="sec-t">Connexions</h3>
    <div class="conns">
      ${conn('fitbit', 'Fitbit Air', integ.configured.fitbit() ? 'Pas, sommeil, cardio (via Google Health)' : 'Bientôt : pas, sommeil, cardio', s.connections.fitbit, integ.configured.fitbit())}
      ${conn('strava', 'Strava', s.connections.strava ? `Connecté${s.connections.strava.athlete ? ' · ' + s.connections.strava.athlete : ''}` : 'Envoie et importe tes courses', s.connections.strava, integ.configured.strava())}
      <div class="conn">
        <span class="c-ic sync">${icon('duo', 22)}</span>
        <div class="c-t"><b>Synchro duo</b><span>${integ.configured.sync() ? (s.sync.duoCode ? `Code : <code>${s.sync.duoCode}</code>` : 'Partage tes progrès avec ' + THEM().name) : 'Serveur pas encore configuré'}</span></div>
        <button class="btn small ${s.sync.duoCode ? 'light' : ''}" data-duo ${integ.configured.sync() ? '' : 'disabled'}>${s.sync.duoCode ? 'Changer' : 'Lier'}</button>
      </div>
    </div>

    <h3 class="sec-t">Look de Bloop</h3>
    <div class="skins">${Object.entries(SKINS).map(([k, v]) => `
      <button data-skin="${k}" class="${p.skin === k ? 'on' : ''} ${p.skins[k] ? '' : 'locked'}">${blob({ color: v.color || ME().blob, size: 54 })}<span>${p.skins[k] ? v.name : icon('lock', 14)}</span></button>`).join('')}</div>

    <h3 class="sec-t">Badges <span>${Object.keys(p.badges).length}/${BADGES.length}</span></h3>
    <div class="badges">${BADGES.map((b) => `
      <div class="badge ${p.badges[b.id] ? 'on' : ''}" style="--c:${b.color}"><span class="bd-ic">${icon(p.badges[b.id] ? 'star' : 'lock', 22)}</span><b>${b.name}</b><small>${b.desc}</small></div>`).join('')}</div>

    <h3 class="sec-t">Mes courses</h3>
    <div class="runs">${p.runs.slice(0, 8).map(runRow).join('') || '<p class="empty">Pas encore de course.</p>'}</div>

    <div class="pf-foot">
      <button class="btn ghost" data-switch>Ce n'est pas moi — changer de joueur</button>
      ${s.demo ? '' : '<button class="btn ghost danger" data-reset>Réinitialiser l\'app</button>'}
      <p class="muted small">TANDEM · fait avec amour pour Isaac & Justine</p>
    </div>
  </section>`);
  el.onclick = async (e) => {
    const t = e.target.closest('button');
    if (!t) return;
    if (t.dataset.conn === 'fitbit') return s.connections.fitbit ? syncFitbit(t) : integ.fitbitConnect();
    if (t.dataset.conn === 'strava') return s.connections.strava ? importStrava(t) : integ.stravaConnect();
    if (t.dataset.how) return setupHelp(t.dataset.how);
    if (t.dataset.skin) {
      if (!p.skins[t.dataset.skin]) return toast('Ce look se gagne dans les coffres de la saison');
      store.update((st) => (st.players[st.me].skin = t.dataset.skin)); haptic(10); return rerender();
    }
    if ('duo' in t.dataset) return duoSheet();
    if ('switch' in t.dataset) { store.update((st) => (st.me = null)); $('#tabbar')?.remove(); mapEl = null; map?.dispose(); map = null; return onboarding(); }
    if ('reset' in t.dataset && confirm('Tout effacer sur ce téléphone ?')) { store.reset(); location.reload(); }
  };
  return el;
}

function conn(id, name, sub, on, ok) {
  return `<div class="conn">
    <span class="c-ic ${id}">${icon(id === 'fitbit' ? 'watch' : 'mount', 22)}</span>
    <div class="c-t"><b>${name}</b><span>${sub}</span></div>
    ${!ok ? `<button class="btn small light" data-how="${id}">Comment ?</button>`
      : on ? `<button class="btn small light" data-conn="${id}">${icon('sync', 16)} Synchro</button>`
      : `<button class="btn small" data-conn="${id}">Connecter</button>`}
  </div>`;
}

async function syncFitbit(btn) {
  btn.disabled = true; btn.classList.add('spin');
  try { await integ.fitbitSync(7); toast('Bracelet synchronisé ✓'); rerender(); }
  catch (e) {
    if (e.reauth) return integ.fitbitConnect(); // jeton Google expiré (1 h) : on repasse par Google
    toast(e.message); btn.disabled = false; btn.classList.remove('spin');
  }
}
async function importStrava(btn) {
  btn.disabled = true; btn.classList.add('spin');
  try { const n = await integ.stravaImport(14); toast(n ? `${n} course${n > 1 ? 's' : ''} importée${n > 1 ? 's' : ''} depuis Strava` : 'Tout est à jour ✓'); rerender(); }
  catch (e) { toast(e.message); btn.disabled = false; btn.classList.remove('spin'); }
}

function setupHelp(id) {
  sheet(`<div class="help">
    <h2>${id === 'fitbit' ? 'Fitbit Air' : 'Connecter Strava'}</h2>
    ${id === 'fitbit'
      ? `<p>Ton bracelet se jumelle avec l'app <b>Google Health</b> de ton téléphone. La lecture de tes pas, de ton sommeil et de ton cardio dans TANDEM sera activée très bientôt.</p>
         <p class="muted">En attendant : le Fitbit Air n'a pas de GPS, il utilise celui du téléphone. Lance donc tes footings depuis TANDEM (bouton citron au centre) : distance, allure et parcours sont enregistrés, et tu peux les envoyer sur Strava.</p>`
      : `<p>La connexion Strava doit d'abord être activée une seule fois par la personne qui a installé TANDEM (voir le fichier README).</p>`}
    <button class="btn" data-close>Compris</button></div>`);
}

function duoSheet() {
  const s = S();
  sheet(`<div class="help">
    <h2>Lier vos deux téléphones</h2>
    <p>Choisissez ensemble un code secret (le même sur les deux téléphones). Vos missions duo, encouragements et parcours conquis seront partagés — jamais vos temps ni vos chiffres détaillés.</p>
    <input class="field" placeholder="ex. bruxelles-paris-2027" value="${s.sync.duoCode}" maxlength="40" autocapitalize="off" />
    <button class="btn go" data-save>Enregistrer</button></div>`, {
    onMount: (w, close) => w.querySelector('[data-save]').onclick = async () => {
      const v = w.querySelector('input').value.trim().toLowerCase().replace(/[^a-z0-9-]/g, '');
      if (v.length < 6) return toast('Au moins 6 caractères');
      store.update((st) => (st.sync.duoCode = v));
      close();
      if (store.get().demo) store.clearDemo();
      const ok = await integ.syncNow();
      toast(ok ? `Lié avec ${THEM().name} ✓` : `Code enregistré — en attente de ${THEM().name}`);
      rerender();
    },
  });
}

store.subscribe(() => {});
window.addEventListener('focus', () => integ.syncNow().then((ok) => { if (ok) { notifyCheers(); if (current !== 'map') rerender(); } }));
boot();

if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('./sw.js').catch(() => {});
