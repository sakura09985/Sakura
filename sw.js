const CACHE_NAME = 'sakura-dry-cleaners-v16-3';
const ASSETS = [
  './',
  './index.html',
  './styles.css?v=16',
  './manifest.json',
  './icon-192.png?v=16',
  './icon-512.png?v=16',
  './js/core.js?v=16-3',
  './js/weather.js?v=16-2',
  './js/customer.js?v=16',
  './js/app.js?v=16-3'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  // NEVER intercept external domains (Map tiles, Leaflet CDN, Firebase, Weather, IP lookup)
  try {
    const reqUrl = new URL(event.request.url);
    if (reqUrl.origin !== self.location.origin) {
      return;
    }
  } catch (e) {
    return;
  }

  // Same-origin app shell: network-first with safe cache fallback
  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res && res.ok) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone)).catch(() => {});
        }
        return res;
      })
      .catch(() =>
        caches.match(event.request).then((cached) => cached || new Response('', { status: 503 }))
      )
  );
});
