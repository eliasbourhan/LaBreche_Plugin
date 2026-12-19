// TANDEM — service worker : l'app s'ouvre même hors connexion
const CACHE = 'tandem-v1';
const CORE = ['./', 'index.html', 'css/app.css', 'config.js', 'js/app.js', 'js/data.js', 'js/store.js', 'js/ui.js', 'js/run.js', 'js/map3d.js', 'js/integrations.js',
  'vendor/three.module.min.js', 'vendor/MapControls.js', 'vendor/OrbitControls.js', 'manifest.webmanifest', 'icons/icon-192.png'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  // API (Fitbit, Strava, Supabase) : toujours le réseau
  if (/fitbit|strava|supabase/.test(u.host)) return;
  // réseau d'abord (mises à jour), cache en secours
  e.respondWith(fetch(e.request).then((r) => {
    if (r.ok && (u.origin === location.origin || u.host.includes('fonts'))) { const c = r.clone(); caches.open(CACHE).then((x) => x.put(e.request, c)); }
    return r;
  }).catch(() => caches.match(e.request)));
});
