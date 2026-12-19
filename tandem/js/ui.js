// ─────────────────────────────────────────────────────────────
// TANDEM — icônes, mascotte, helpers d'interface
// ─────────────────────────────────────────────────────────────

const P = {
  home:   '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  map:    '<path d="m9 4-6 2.5v13.5l6-2.5 6 2.5 6-2.5V4l-6 2.5z"/><path d="M9 4v13.5M15 6.5V20"/>',
  path:   '<circle cx="6" cy="19" r="2.5"/><circle cx="18" cy="5" r="2.5"/><path d="M8.5 19H16a3.5 3.5 0 0 0 0-7H8a3.5 3.5 0 0 1 0-7h7.5"/>',
  duo:    '<circle cx="8" cy="8" r="3.5"/><circle cx="17" cy="9" r="2.8"/><path d="M2 20c.5-3.5 3-5.5 6-5.5s5.5 2 6 5.5M14.5 14.6c3.5-.6 6.6 1.3 7.5 5.4"/>',
  user:   '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4.5 4.2-6.5 8-6.5s7 2 8 6.5"/>',
  run:    '<circle cx="14" cy="4.5" r="2"/><path d="m7 21 3.5-6 3 2.5V22M5.5 12.5 8 9l4-1 3 3.5 3.5 1M10.5 15 12 8"/>',
  foot:   '<path d="M8 3c2 0 3 2 3 5s-1 5-3 5-3-2-3-5 1-5 3-5zM5.5 16h5v2a2.5 2.5 0 0 1-5 0zM16 7c2 0 3 2 3 5s-1 5-3 5-3-2-3-5 1-5 3-5zM13.5 20h5"/>',
  moon:   '<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z"/>',
  bolt:   '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
  bed:    '<path d="M3 18V6M3 13h18v5M21 13a4 4 0 0 0-4-4h-6v4"/><circle cx="7" cy="10" r="1.6"/>',
  heart:  '<path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20z"/>',
  flame:  '<path d="M12 22c4 0 7-2.8 7-6.8 0-4.6-4-6.7-4.5-11.2-2.7 1.8-4 4.4-3.9 7.4C9 10.6 8.4 9 8.6 7.3 6.4 9 5 11.7 5 15.2 5 19.2 8 22 12 22z"/>',
  bell:   '<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4"/>',
  play:   '<path d="M7 4.5v15a1 1 0 0 0 1.5.9l12-7.5a1 1 0 0 0 0-1.8l-12-7.5A1 1 0 0 0 7 4.5z" fill="currentColor"/>',
  pause:  '<path d="M7 4h3.5v16H7zM13.5 4H17v16h-3.5z" fill="currentColor"/>',
  stop:   '<rect x="5" y="5" width="14" height="14" rx="3" fill="currentColor"/>',
  x:      '<path d="M6 6l12 12M18 6 6 18"/>',
  chev:   '<path d="m9 5 7 7-7 7"/>',
  back:   '<path d="m15 5-7 7 7 7"/>',
  lock:   '<rect x="5" y="11" width="14" height="10" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  check:  '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  gift:   '<rect x="3.5" y="9" width="17" height="11.5" rx="1.5"/><path d="M2.5 9h19M12 9v11.5M12 9C9 9 7 7.8 7 6s1.5-2.6 3-2c1.3.5 2 3 2 5 0-2 .7-4.5 2-5 1.5-.6 3 .2 3 2s-2 3-5 3"/>',
  chest:  '<path d="M3 10h18v9.5a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 19.5zM3 10a6 6 0 0 1 6-6h6a6 6 0 0 1 6 6"/><rect x="10" y="9" width="4" height="5" rx="1"/>',
  crown:  '<path d="m3 8 4.5 4L12 5l4.5 7L21 8l-2 11H5z"/>',
  swords: '<path d="M14.5 17.5 3 6V3h3l11.5 11.5M13 19l6-6M16 16l4 4M19 21l2-2M9.5 17.5 21 6V3h-3L6.5 14.5M11 19l-6-6M8 16l-4 4M5 21l-2-2"/>',
  pin:    '<path d="M12 22s7-6.5 7-12.5a7 7 0 0 0-14 0C5 15.5 12 22 12 22z"/><circle cx="12" cy="9.5" r="2.5"/>',
  mount:  '<path d="m2 20 7-12 4 6 3-4 6 10z"/>',
  clock:  '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  link:   '<path d="M10 14a4.5 4.5 0 0 0 6.4 0l3.2-3.2a4.5 4.5 0 0 0-6.4-6.4L12 5.6M14 10a4.5 4.5 0 0 0-6.4 0l-3.2 3.2a4.5 4.5 0 0 0 6.4 6.4l1.2-1.2"/>',
  watch:  '<rect x="7" y="6" width="10" height="12" rx="3"/><path d="M9 6V2.5h6V6M9 18v3.5h6V18M12 10v2.5l1.5 1"/>',
  sync:   '<path d="M20 11a8 8 0 0 0-14.5-4.5L3 9M3 4v5h5M4 13a8 8 0 0 0 14.5 4.5L21 15M21 20v-5h-5"/>',
  send:   '<path d="M21 3 10 14M21 3l-7 18-4-7-7-4z"/>',
  star:   '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/>',
  paris:  '<path d="M12 2v3M8.5 22 11 9h2l2.5 13M7 22h10M9.6 15h4.8M10.5 9h3l-1.5-4z"/>',
  plus:   '<path d="M12 5v14M5 12h14"/>',
};

export const icon = (name, size = 22, stroke = 2) =>
  `<svg class="ic" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || ''}</svg>`;

// ─── Mascotte « Bloop » : une goutte avec de gros yeux ───────
// mood : happy | sleepy | fire | sad | wow
export function blob({ color = '#4B5BFF', mood = 'happy', size = 120, cls = '' } = {}) {
  const id = 'g' + Math.random().toString(36).slice(2, 8);
  const eyeY = mood === 'sleepy' ? 50 : 46;
  const lid = mood === 'sleepy'
    ? `<path d="M28 46h20M60 46h20" stroke="#0E0E12" stroke-width="4" stroke-linecap="round"/>`
    : '';
  const eyes = mood === 'sleepy' ? '' : `
    <g class="eye"><ellipse cx="38" cy="${eyeY}" rx="12" ry="${mood === 'wow' ? 14 : 13}" fill="#fff"/><circle class="pupil" cx="40" cy="${eyeY + 2}" r="6.5" fill="#0E0E12"/><circle cx="42.5" cy="${eyeY - 1}" r="2" fill="#fff"/></g>
    <g class="eye"><ellipse cx="70" cy="${eyeY}" rx="12" ry="${mood === 'wow' ? 14 : 13}" fill="#fff"/><circle class="pupil" cx="72" cy="${eyeY + 2}" r="6.5" fill="#0E0E12"/><circle cx="74.5" cy="${eyeY - 1}" r="2" fill="#fff"/></g>`;
  const mouth = {
    happy: '<path d="M46 66q8 7 16 0" stroke="#0E0E12" stroke-width="3.5" fill="none" stroke-linecap="round"/>',
    sleepy: '<ellipse cx="54" cy="66" rx="4" ry="3" fill="#0E0E12"/>',
    fire: '<path d="M44 63q10 12 20 0z" fill="#0E0E12"/>',
    sad: '<path d="M47 69q7-6 14 0" stroke="#0E0E12" stroke-width="3.5" fill="none" stroke-linecap="round"/>',
    wow: '<ellipse cx="54" cy="68" rx="5" ry="6" fill="#0E0E12"/>',
  }[mood];
  const extra = mood === 'sleepy' ? '<text x="84" y="22" font-size="14" font-weight="800" fill="#0E0E12" opacity=".7">z</text><text x="94" y="12" font-size="10" font-weight="800" fill="#0E0E12" opacity=".5">z</text>' : '';
  return `<svg class="blob ${cls}" width="${size}" height="${size}" viewBox="0 0 108 100" aria-hidden="true">
    <defs><radialGradient id="${id}" cx="35%" cy="28%" r="80%"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset=".45" stop-color="${color}" stop-opacity="0"/></radialGradient></defs>
    <path class="blob-body" d="M54 6c22 0 40 16 42 40 2 22-4 46-42 46S10 70 12 46C14 22 32 6 54 6z" fill="${color}"/>
    <path d="M54 6c22 0 40 16 42 40 2 22-4 46-42 46S10 70 12 46C14 22 32 6 54 6z" fill="url(#${id})"/>
    <ellipse cx="30" cy="62" rx="6" ry="3.5" fill="#fff" opacity=".28"/><ellipse cx="78" cy="62" rx="6" ry="3.5" fill="#fff" opacity=".28"/>
    ${eyes}${lid}${mouth}${extra}
  </svg>`;
}

// Fait suivre le doigt / la souris aux pupilles
export function trackEyes(root = document) {
  const move = (x, y) => {
    root.querySelectorAll('.blob').forEach((svg) => {
      const r = svg.getBoundingClientRect();
      const dx = x - (r.left + r.width / 2), dy = y - (r.top + r.height / 2);
      const m = Math.hypot(dx, dy) || 1;
      const k = Math.min(1, m / 300) * 3.2;
      svg.querySelectorAll('.pupil').forEach((p) => (p.style.transform = `translate(${(dx / m) * k}px, ${(dy / m) * k}px)`));
    });
  };
  window.addEventListener('pointermove', (e) => move(e.clientX, e.clientY), { passive: true });
  window.addEventListener('deviceorientation', (e) => {
    if (e.gamma == null) return;
    move(innerWidth / 2 + e.gamma * 8, innerHeight / 3 + (e.beta - 45) * 6);
  }, { passive: true });
}

// ─── Petits helpers ─────────────────────────────────────────
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
export const fmtNum = (n) => Math.round(n).toLocaleString('fr-BE').replace(/\u202f|\u00a0/g, ' ');
export const fmtPace = (secPerKm) => !isFinite(secPerKm) || secPerKm <= 0 ? "–'––" : `${Math.floor(secPerKm / 60)}'${String(Math.round(secPerKm % 60)).padStart(2, '0')}`;
export const fmtDur = (sec) => {
  sec = Math.round(sec);
  const hh = Math.floor(sec / 3600), mm = Math.floor((sec % 3600) / 60), ss = sec % 60;
  return hh ? `${hh}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}` : `${mm}:${String(ss).padStart(2, '0')}`;
};
export const fmtSleep = (min) => (min ? `${Math.floor(min / 60)}h${String(Math.round(min % 60)).padStart(2, '0')}` : '–');
export const ago = (t) => {
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 60) return `il y a ${Math.max(1, m)} min`;
  if (m < 1440) return `il y a ${Math.round(m / 60)} h`;
  const d = Math.round(m / 1440);
  return d === 1 ? 'hier' : `il y a ${d} j`;
};
export const dayShort = (iso) => ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'][new Date(iso + 'T12:00:00').getDay()];

export function haptic(ms = 12) { try { navigator.vibrate?.(ms); } catch {} }

// Toast
export function toast(html, ms = 2600) {
  const el = h(`<div class="toast">${html}</div>`);
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add('in'));
  setTimeout(() => { el.classList.remove('in'); setTimeout(() => el.remove(), 400); }, ms);
}

// Feuille modale (bottom sheet)
export function sheet(html, { onMount, cls = '' } = {}) {
  const wrap = h(`<div class="sheet-wrap"><div class="sheet-bg"></div><div class="sheet ${cls}"><div class="grab"></div>${html}</div></div>`);
  document.body.appendChild(wrap);
  const close = () => { wrap.classList.remove('in'); setTimeout(() => wrap.remove(), 380); };
  wrap.querySelector('.sheet-bg').onclick = close;
  wrap.querySelectorAll('[data-close]').forEach((b) => (b.onclick = close));
  // glisser vers le bas pour fermer
  const s = wrap.querySelector('.sheet');
  let y0 = null, dy = 0;
  s.querySelector('.grab').addEventListener('pointerdown', (e) => { y0 = e.clientY; s.style.transition = 'none'; s.setPointerCapture(e.pointerId); });
  s.querySelector('.grab').addEventListener('pointermove', (e) => { if (y0 == null) return; dy = Math.max(0, e.clientY - y0); s.style.transform = `translateY(${dy}px)`; });
  s.querySelector('.grab').addEventListener('pointerup', () => { s.style.transition = ''; s.style.transform = ''; if (dy > 90) close(); y0 = null; dy = 0; });
  requestAnimationFrame(() => wrap.classList.add('in'));
  onMount?.(wrap, close);
  return close;
}

// Confettis
export function confetti(colors = ['#D7F542', '#2D3BFF', '#FF5B2E', '#FF8FC8', '#3EF2A8']) {
  const c = document.createElement('canvas');
  c.className = 'confetti';
  const dpr = Math.min(2, devicePixelRatio || 1);
  c.width = innerWidth * dpr; c.height = innerHeight * dpr;
  document.body.appendChild(c);
  const ctx = c.getContext('2d');
  ctx.scale(dpr, dpr);
  const parts = Array.from({ length: 110 }, () => ({
    x: innerWidth / 2 + (Math.random() - 0.5) * 80, y: innerHeight * 0.45,
    vx: (Math.random() - 0.5) * 14, vy: -8 - Math.random() * 11, r: Math.random() * Math.PI,
    vr: (Math.random() - 0.5) * 0.4, w: 6 + Math.random() * 7, h: 9 + Math.random() * 9,
    c: colors[(Math.random() * colors.length) | 0],
  }));
  let f = 0;
  (function tick() {
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    parts.forEach((p) => {
      p.vy += 0.38; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.r += p.vr;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c;
      ctx.beginPath(); ctx.roundRect(-p.w / 2, -p.h / 2, p.w, p.h, 2); ctx.fill(); ctx.restore();
    });
    if (++f < 150) requestAnimationFrame(tick); else c.remove();
  })();
}

// Anneau de progression SVG
export function ring(pct, { size = 64, stroke = 8, color = '#2D3BFF', track = 'rgba(14,14,18,.08)', inner = '' } = {}) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r;
  return `<div class="ring" style="width:${size}px;height:${size}px">
    <svg width="${size}" height="${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" stroke="${track}" stroke-width="${stroke}" fill="none"/>
    <circle class="ring-fg" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke="${color}" stroke-width="${stroke}" fill="none" stroke-linecap="round"
      stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - Math.min(1, pct))}" transform="rotate(-90 ${size / 2} ${size / 2})"/></svg>
    <div class="ring-in">${inner}</div></div>`;
}

// Compteur animé
export function countUp(el, to, { dur = 900, fmt = (v) => fmtNum(v) } = {}) {
  const t0 = performance.now();
  const step = (t) => {
    const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3);
    el.textContent = fmt(to * e);
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
