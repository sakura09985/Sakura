const CACHE_NAME = 'sakura-dry-cleaners-v23-43';
const ASSETS = [
  './',
  './index.html',
  './styles.css',
  './manifest.json',
  './privacy.html',
  './icon-192.png',
  './icon-512.png',
  './icon-dark.png',
  './js/catalog-data.js',
  './js/core.js',
  './js/map.js',
  './js/map-satellite.js',
  './js/weather.js',
  './js/customer.js',
  './js/chatbot.js',
  './js/boot.js',
  './js/ai-ops-bot.js',
  './js/ai-ops-config.json'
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

  // NEVER intercept external domains (Map tiles, Firebase, Weather, SheetJS)
  try {
    const reqUrl = new URL(event.request.url);
    if (reqUrl.origin !== self.location.origin || /\/go\.html$/i.test(reqUrl.pathname)) {
      return;
    }
  } catch (e) {
    return;
  }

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
        caches.match(event.request, { ignoreSearch: true }).then((cached) => cached || new Response('', { status: 503 }))
      )
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = (event.notification && event.notification.data) || {};
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (let i = 0; i < clientList.length; i++) {
        const client = clientList[i];
        if ('focus' in client) {
          client.focus();
          client.postMessage({
            type: 'SAKURA_NOTIF_CLICK',
            targetRole: data.targetRole || '',
            orderId: data.orderId || ''
          });
          return;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow('./');
      }
    })
  );
});
