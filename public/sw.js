/* Only immutable application bundles and public icons are cached. Never cache pages or API responses. */
const CACHE = 'form-public-assets-v1';
const publicAsset = (request) => {
  if (request.method !== 'GET' || request.headers.has('authorization')) return false;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.search) return false;
  return /^\/_next\/static\/[A-Za-z0-9_./-]+\.(?:js|css|woff2?)$/.test(url.pathname) || /^\/icon-(?:180|192|512)\.png$/.test(url.pathname);
};
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil((async () => {
  for (const name of await caches.keys()) if (name.startsWith('form-public-assets-') && name !== CACHE) await caches.delete(name);
  await self.clients.claim();
})()));
self.addEventListener('fetch', event => {
  if (!publicAsset(event.request)) return;
  event.respondWith((async () => {
    let cache;
    try { cache = await caches.open(CACHE); } catch { return fetch(event.request); }
    // A fresh request key contains no caller headers, credentials, or health data.
    const key = new Request(event.request.url, { method: 'GET', credentials: 'omit' });
    const cached = await cache.match(key).catch(() => undefined);
    if (cached) return cached;
    const response = await fetch(event.request);
    const type = response.headers.get('content-type') || '';
    if (response.ok && /^(?:application\/(?:javascript|x-javascript)|text\/(?:javascript|css)|font\/|image\/png)/i.test(type)) {
      try {
        const bytes = await response.clone().arrayBuffer();
        const sanitized = new Response(bytes, { status: 200, headers: { 'Content-Type': type } });
        await cache.put(key, sanitized);
      } catch {}
    }
    return response;
  })());
});
