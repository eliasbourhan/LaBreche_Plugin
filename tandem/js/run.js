// ─────────────────────────────────────────────────────────────
// TANDEM — enregistrement d'une course au GPS du téléphone
// ─────────────────────────────────────────────────────────────
import { ROUTES, PLAYERS, toKm } from './data.js';
import * as store from './store.js';
import { icon, blob, fmtPace, fmtDur, h, haptic, confetti, toast, $ } from './ui.js';
import { stravaUpload } from './integrations.js';

const hav = (a, b) => {
  const R = 6371, dLat = ((b.lat - a.lat) * Math.PI) / 180, dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
};

export function openRun(routeId = null, onDone) {
  const s = store.get();
  const P = PLAYERS[s.me];
  const route = ROUTES.find((r) => r.id === routeId);
  const el = h(`
  <div class="run-screen" style="--me:${P.color}">
    <header class="run-top">
      <button class="icon-btn ghost" data-act="close">${icon('x')}</button>
      <div class="run-title"><small>${route ? route.area : 'Course libre'}</small><b>${route ? route.name : 'Footing'}</b></div>
      <div class="gps"><i></i><span>GPS</span></div>
    </header>
    <canvas class="run-trace"></canvas>
    <div class="run-big"><span class="v" data-k="km">0.00</span><span class="u">km</span></div>
    ${route ? `<div class="run-goal"><div class="bar"><i style="width:0%"></i></div><span>Objectif ${route.km} km</span></div>` : ''}
    <div class="run-stats">
      <div><span class="v" data-k="time">0:00</span><span class="u">Durée</span></div>
      <div><span class="v" data-k="pace">–'––</span><span class="u">Allure /km</span></div>
      <div><span class="v" data-k="xp">0</span><span class="u">XP</span></div>
    </div>
    <div class="run-blob">${blob({ color: P.blob, mood: 'fire', size: 86 })}<p data-k="cheer">${s.me === 'justine' ? 'Prête' : 'Prêt'} ? On y va !</p></div>
    <div class="run-ctrl">
      <button class="run-btn sec" data-act="stop" hidden>${icon('stop', 26)}</button>
      <button class="run-btn main" data-act="toggle">${icon('play', 34)}</button>
      <button class="run-btn sec" data-act="lock" hidden>${icon('lock', 24)}</button>
    </div>
  </div>`);
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add('in'));

  const q = (k) => el.querySelector(`[data-k="${k}"]`);
  let watch = null, wake = null, tick = null, state = 'idle';
  let path = [], km = 0, sec = 0, startT = 0, lastT = 0, lastFix = null, lastSplit = 0;
  const cheers = ['Belle foulée 🔥', 'Garde ce rythme !', 'Tu voles là', 'Respire, relâche les épaules', 'Plus qu\'un petit bout !', s.me === 'isaac' ? 'Justine serait fière de toi' : 'Isaac serait fier de toi'];

  const canvas = el.querySelector('.run-trace');
  function draw() {
    const dpr = Math.min(2, devicePixelRatio);
    const w = canvas.clientWidth, hh = canvas.clientHeight;
    canvas.width = w * dpr; canvas.height = hh * dpr;
    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);
    const pts = [];
    if (route) route.path.forEach(([x, z]) => pts.push({ x, z, ref: true }));
    path.forEach((p) => { const k = toKm(p.lat, p.lng); pts.push({ x: k.x, z: k.z }); });
    if (!pts.length) return;
    const xs = pts.map((p) => p.x), zs = pts.map((p) => p.z);
    const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
    const sc = Math.min((w - 40) / (x1 - x0 || 1), (hh - 40) / (z1 - z0 || 1), 900);
    const tx = (x) => w / 2 + (x - (x0 + x1) / 2) * sc, tz = (z) => hh / 2 + (z - (z0 + z1) / 2) * sc;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (route) {
      ctx.setLineDash([2, 9]); ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 4; ctx.beginPath();
      route.path.forEach(([x, z], i) => (i ? ctx.lineTo(tx(x), tz(z)) : ctx.moveTo(tx(x), tz(z)))); ctx.stroke(); ctx.setLineDash([]);
    }
    if (path.length > 1) {
      ctx.strokeStyle = '#D7F542'; ctx.lineWidth = 6; ctx.beginPath();
      path.forEach((p, i) => { const k = toKm(p.lat, p.lng); i ? ctx.lineTo(tx(k.x), tz(k.z)) : ctx.moveTo(tx(k.x), tz(k.z)); });
      ctx.stroke();
      const k = toKm(path.at(-1).lat, path.at(-1).lng);
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(tx(k.x), tz(k.z), 7, 0, 7); ctx.fill();
    }
  }
  draw();

  function render() {
    q('km').textContent = km.toFixed(2);
    q('time').textContent = fmtDur(sec);
    q('pace').textContent = km > 0.05 ? fmtPace(sec / km) : "–'––";
    q('xp').textContent = Math.round(km * 25);
    if (route) el.querySelector('.run-goal i').style.width = Math.min(100, (km / route.km) * 100) + '%';
  }

  function onPos(pos) {
    const { latitude: lat, longitude: lng, accuracy } = pos.coords;
    el.querySelector('.gps').classList.toggle('ok', accuracy < 30);
    if (state !== 'running' || accuracy > 35) return;
    const fix = { lat, lng, t: pos.timestamp };
    if (lastFix) {
      const d = hav(lastFix, fix);
      const dt = (fix.t - lastFix.t) / 1000;
      if (d < 0.004 || (dt > 0 && d / dt > 0.012)) { if (d >= 0.004) lastFix = fix; return; } // bruit ou saut > 43 km/h
      km += d;
    }
    lastFix = fix; path.push(fix);
    if (Math.floor(km) > lastSplit) {
      lastSplit = Math.floor(km); haptic([30, 60, 30]);
      q('cheer').textContent = `Kilomètre ${lastSplit} en ${fmtPace(sec / km)} !`;
      speak(`Kilomètre ${lastSplit}. Allure ${Math.floor(sec / km / 60)} minutes ${Math.round((sec / km) % 60)}.`);
    }
    render(); draw();
  }

  async function start() {
    if (!('geolocation' in navigator)) return toast('GPS indisponible sur cet appareil');
    state = 'running'; haptic(20);
    if (!startT) startT = Date.now();
    lastT = Date.now();
    watch ??= navigator.geolocation.watchPosition(onPos, (e) => { if (e.code === 1) toast('Autorise la localisation pour TANDEM dans les réglages'); }, { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 });
    try { wake = await navigator.wakeLock?.request('screen'); } catch {}
    tick = setInterval(() => {
      const n = Date.now(); sec += (n - lastT) / 1000; lastT = n; render();
      if (Math.round(sec) % 90 === 0) q('cheer').textContent = cheers[(Math.random() * cheers.length) | 0];
    }, 1000);
    el.querySelector('[data-act="toggle"]').innerHTML = icon('pause', 32);
    el.querySelectorAll('.sec').forEach((b) => (b.hidden = false));
    el.classList.add('live');
    q('cheer').textContent = 'C\'est parti !';
  }
  function pause() {
    state = 'paused'; clearInterval(tick); haptic(20); lastFix = null;
    el.querySelector('[data-act="toggle"]').innerHTML = icon('play', 34);
    el.classList.remove('live');
    q('cheer').textContent = 'En pause — reprends quand tu veux';
  }
  function cleanup() {
    clearInterval(tick);
    if (watch != null) navigator.geolocation.clearWatch(watch);
    wake?.release?.().catch(() => {});
  }
  function close() { cleanup(); el.classList.remove('in'); setTimeout(() => el.remove(), 400); }

  async function finish() {
    cleanup();
    if (km < 0.2) { toast('Course trop courte pour être enregistrée'); return close(); }
    const run = { start: startT, km: +km.toFixed(2), sec: Math.round(sec), routeId, path, source: 'tandem', routeName: route?.name };
    const { gained, newBadges } = store.addRun(s.me, run);
    const saved = store.me().runs[0];
    confetti(); haptic([40, 80, 40]);
    const validated = route && saved.routeId === route.id;
    el.innerHTML = `
      <div class="run-done">
        ${blob({ color: P.blob, mood: 'wow', size: 130 })}
        <h2>${validated ? 'Parcours conquis !' : 'Bien joué !'}</h2>
        <div class="done-km">${run.km.toFixed(2)}<small>km</small></div>
        <div class="done-row"><div><b>${fmtDur(run.sec)}</b><span>Durée</span></div><div><b>${fmtPace(run.sec / run.km)}</b><span>Allure</span></div><div><b class="lime">+${gained}</b><span>XP</span></div></div>
        ${route && !validated ? `<p class="muted">Il manquait un peu de distance pour valider « ${route.name} » (90 % requis).</p>` : ''}
        ${newBadges.map((b) => `<div class="new-badge" style="--c:${b.color}">${icon('star', 18)} Nouveau badge : <b>${b.name}</b></div>`).join('')}
        <button class="btn strava" data-act="strava" ${store.get().connections.strava ? '' : 'disabled'}>${store.get().connections.strava ? 'Envoyer sur Strava' : 'Strava non connecté'}</button>
        <button class="btn light" data-act="close">Terminer</button>
      </div>`;
    el.querySelectorAll('[data-act="close"]').forEach((b) => (b.onclick = () => { close(); onDone?.(); }));
    const sb = el.querySelector('[data-act="strava"]');
    sb.onclick = async () => {
      sb.disabled = true; sb.textContent = 'Envoi…';
      try { await stravaUpload({ ...saved, path, routeName: route?.name }); sb.textContent = 'Envoyé sur Strava ✓'; }
      catch (e) { sb.textContent = 'Échec — réessayer'; sb.disabled = false; toast(e.message); }
    };
  }

  el.onclick = (e) => {
    const a = e.target.closest('[data-act]')?.dataset.act;
    if (!a) return;
    if (a === 'close') { if (state === 'idle' || confirm('Abandonner cette course ?')) close(); }
    if (a === 'toggle') state === 'running' ? pause() : start();
    if (a === 'stop') { if (confirm('Terminer la course ?')) finish(); }
    if (a === 'lock') { el.classList.toggle('locked'); toast(el.classList.contains('locked') ? 'Écran verrouillé — appui long pour déverrouiller' : 'Déverrouillé'); }
  };
  // appui long pour déverrouiller
  let lp;
  el.addEventListener('pointerdown', () => { if (el.classList.contains('locked')) lp = setTimeout(() => { el.classList.remove('locked'); haptic(30); }, 900); });
  el.addEventListener('pointerup', () => clearTimeout(lp));
}

function speak(text) {
  try {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'fr-FR'; u.rate = 1.05;
    speechSynthesis.speak(u);
  } catch {}
}
