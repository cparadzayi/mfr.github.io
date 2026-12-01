// MFR Field App — Service Worker
// Cache-first for app shell + Leaflet; cache-then-network for OSM tiles
const CACHE = 'mfr-v3';

const SHELL = [
  './mfr_field_app.html',
  'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css',
  'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js',
];

// Install: pre-cache app shell + Leaflet while online
self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())
  );
});

// Activate: take control of all open pages immediately
self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

// Fetch: serve from cache when possible
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);

  // OSM tiles — cache-first (tiles are immutable, cache forever)
  if (url.host === 'tile.openstreetmap.org') {
    e.respondWith(
      caches.match(e.request).then(cached => {
        if (cached) return cached;
        return fetch(e.request).then(res => {
          if (res.ok) {
            const clone = res.clone();
            caches.open(CACHE).then(c => c.put(e.request, clone));
          }
          return res;
        }).catch(() => new Response('', { status: 408 }));
      })
    );
    return;
  }

  // App shell + Leaflet CDN — cache-first, fall back to network
  if (
    url.host === self.location.host ||
    url.host === 'cdnjs.cloudflare.com'
  ) {
    e.respondWith(
      caches.match(e.request).then(cached => cached || fetch(e.request))
    );
    return;
  }

  // Everything else — network only
  e.respondWith(fetch(e.request).catch(() => new Response('Offline', { status: 503 })));
});
