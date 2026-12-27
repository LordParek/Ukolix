// Webová verze se otevře i bez signálu.
const CACHE = 'ukolix-1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const fresh = () => fetch(e.request).then((r) => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then((x) => x.put(e.request, c)); } return r; });
  e.respondWith(u.pathname.includes('/assets/') ? caches.match(e.request).then((r) => r ?? fresh()) : fresh().catch(() => caches.match(e.request).then((r) => r ?? caches.match('./'))));
});
