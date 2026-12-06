const CACHE_NAME = 'webcognita-govcon-radar-v2.8.0-compliance-as-code-iirds';
const ASSETS = [
  '/govcon-radar/',
  '/govcon-radar/index.html',
  '/govcon-radar/govcon-corpus.json',
  '/govcon-radar/radar-bunker.wcgvlt',
  '/govcon-radar/manifest.webmanifest'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    const stale = keys.filter((k) => k !== CACHE_NAME);
    await Promise.all(stale.map((k) => caches.delete(k)));
    await self.clients.claim();
    if (stale.length > 0) {
      const winClients = await self.clients.matchAll({ type: 'window' });
      winClients.forEach((client) => {
        if (client.navigate) client.navigate(client.url);
      });
    }
  })());
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    fetch(event.request, { cache: 'no-store' })
      .then((networkResp) => {
        if (networkResp && networkResp.status === 200) {
          const clone = networkResp.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return networkResp;
      })
      .catch(() => caches.match(event.request))
  );
});
