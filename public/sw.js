/*
 * Offline shell for the gym. Caches the app page and immutable build assets so
 * Today opens with no signal. Workout data lives in IndexedDB, never here.
 * API responses and auth routes are never cached.
 */
const VERSION = 'form-v3';
const SHELL = '/';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(VERSION)
      .then((cache) => cache.add(new Request(SHELL, { credentials: 'same-origin', redirect: 'manual' })).catch(() => {}))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key !== VERSION) await caches.delete(key);
    await self.clients.claim();
  })());
});

function isStaticAsset(url) {
  return url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/exercises/') || /^\/(icon[\w-]*\.(png|svg)|manifest\.webmanifest)$/.test(url.pathname);
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/auth/') || url.pathname === '/login') return;

  // The app page: network first, fall back to the cached shell when offline.
  if (request.mode === 'navigate' && url.pathname === SHELL) {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        // Only cache a real page, never a redirect to /login.
        if (response.ok && !response.redirected && response.type === 'basic') {
          const cache = await caches.open(VERSION);
          await cache.put(SHELL, response.clone());
        }
        return response;
      } catch {
        const cached = await caches.match(SHELL);
        return cached ?? new Response('Offline', { status: 503, headers: { 'Content-Type': 'text/plain' } });
      }
    })());
    return;
  }

  // Hashed build assets never change: cache first.
  if (isStaticAsset(url)) {
    event.respondWith((async () => {
      const cached = await caches.match(request);
      if (cached) return cached;
      const response = await fetch(request);
      if (response.ok) {
        const cache = await caches.open(VERSION);
        await cache.put(request, response.clone());
      }
      return response;
    })());
  }
});
