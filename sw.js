const CACHE = 'ae-mazra3a-cache-v6';
const INDEX = new URL('./index.html', self.registration.scope).href;
const ASK = './ask.js';
const MANIFEST = new URL('./manifest.webmanifest', self.registration.scope).href;
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll([INDEX, MANIFEST, ASK])).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k === 'mazra3a-v1' || (k.startsWith('ae-mazra3a-cache-') && k !== CACHE)).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  const root = new URL(self.registration.scope);
  if (e.request.method !== 'GET' || u.origin !== root.origin) return;
  if (e.request.mode === 'navigate' && [root.pathname, root.pathname + 'index.html'].includes(u.pathname)) {
    e.respondWith((async () => {
      const c = await caches.open(CACHE);
      try {
        const r = await fetch(e.request);
        if (r.ok && r.headers.get('content-type')?.includes('text/html')) await c.put(INDEX, r.clone()).catch(() => {});
        return r;
      } catch {
        return await c.match(INDEX) || new Response('Offline', {status:503});
      }
    })());
  } else if (u.href === MANIFEST) {
    e.respondWith(fetch(e.request).catch(() => caches.open(CACHE).then(c => c.match(MANIFEST))));
  }
});
