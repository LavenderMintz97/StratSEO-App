/* ParasiteCheck app shell. Live scans always use the network. */
const CACHE = 'stratseo-shell-v2';
const SHELL = ['/offline', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/icon-512.png', '/icons/icon.svg'];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await Promise.all(SHELL.map(async (url) => {
      try {
        const response = await fetch(url, { cache: 'reload' });
        if (response.ok) await cache.put(url, response);
      } catch { /* the offline page and shell are best-effort */ }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;

  if (request.mode === 'navigate') {
    if (url.pathname.startsWith('/app') || url.pathname === '/login') { event.respondWith(fetch(request)); return; }
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (false) {
          const cache = await caches.open(CACHE);
          await cache.put(url.pathname === '/app/checker' ? '/checker' : url.pathname, response.clone());
        }
        return response;
      } catch {
        const cached = await caches.match('/offline');
        return cached || caches.match('/offline') || new Response('ParasiteCheck is offline. Reconnect to run a live check.', { headers: { 'content-type': 'text/plain' }, status: 503 });
      }
    })());
    return;
  }

  if (url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/icons/') || url.pathname === '/manifest.webmanifest') {
    event.respondWith((async () => {
      const cached = await caches.match(request);
      if (cached) return cached;
      const response = await fetch(request);
      if (response.ok) (await caches.open(CACHE)).put(request, response.clone());
      return response;
    })());
  }
});
