// Service Worker : l'appli fonctionne hors connexion.
// - Fichiers de l'appli : réseau d'abord (mises à jour immédiates), copie locale si pas de réseau.
// - Librairies (versions figées, donc jamais modifiées) : copie locale d'abord.
// - API GitHub (synchro) : jamais interceptée.
const CACHE = 'marathon-app-v4';

const APP_FILES = ['./', './index.html', './plan_nantes_2027.js', './data_la_rochelle_2026.js', './manifest.json', './iconn2.png'];
const LIBS = [
  'https://cdn.tailwindcss.com/3.4.17',
  'https://cdn.jsdelivr.net/npm/canvas-confetti@1.9.3/dist/confetti.browser.min.js',
  'https://unpkg.com/lucide@1.89.0/dist/umd/lucide.min.js',
  'https://cdn.jsdelivr.net/npm/chart.js@4.6.3/dist/chart.umd.min.js'
];

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(APP_FILES);
    // Les librairies viennent d'autres sites : réponses "opaques", mises en cache une par une
    await Promise.all(LIBS.map(async (url) => {
      try { await cache.put(url, await fetch(url, { mode: 'no-cors' })); } catch (_) { /* réessayé au prochain chargement */ }
    }));
    self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.hostname === 'api.github.com') return; // synchro : toujours en direct

  if (LIBS.some(l => req.url.startsWith(l))) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const hit = await cache.match(req.url);
      if (hit) return hit;
      const res = await fetch(req);
      cache.put(req.url, res.clone());
      return res;
    })());
    return;
  }

  if (url.origin === self.location.origin) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      try {
        const res = await fetch(req, { cache: 'no-store' });
        if (res.ok) cache.put(req, res.clone());
        return res;
      } catch (_) {
        const hit = await cache.match(req, { ignoreSearch: true })
          || (req.mode === 'navigate' ? await cache.match('./index.html') : null);
        return hit || new Response('Hors connexion', { status: 503 });
      }
    })());
  }
});
