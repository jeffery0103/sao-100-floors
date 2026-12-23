// Cache only the assets needed by the local single-player floor.
const shellCacheName = 'floor-084-v1.1.0';
const dependencyCacheName = 'floor-084-dependencies-v1';
const legacyCacheName = 'floor-084-v1.0.0';
const local = new URL('./', self.location.href);
const sharedLogin = new URL('../../shared/link-start-login.js', local);
const shell = [
  './', './index.html', './floor.css', './runtime/index.js',
  './runtime/floor.config.js', './runtime/topology.js', './runtime/environment.js',
  './runtime/kitbash-zones.js', './runtime/combat-ai.js', './runtime/controls-camera.js',
  './runtime/hud-audio.js', sharedLogin.href,
];

function isDependency(url) {
  return url.origin === 'https://cdn.jsdelivr.net' &&
    /^\/npm\/(?:three@0\.187\.0\/|@dimforge\/rapier3d-compat@0\.21\.0\/)/.test(url.pathname);
}

self.addEventListener('install', event => {
  // Let the previous worker serve its own version until its last client closes.
  event.waitUntil(caches.open(shellCacheName).then(cache => cache.addAll(shell)));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    if (names.includes(legacyCacheName)) {
      const legacy = await caches.open(legacyCacheName);
      const dependencies = await caches.open(dependencyCacheName);
      for (const request of await legacy.keys()) {
        if (!isDependency(new URL(request.url)) || await dependencies.match(request)) continue;
        const response = await legacy.match(request);
        if (response) await dependencies.put(request, response);
      }
    }
    await Promise.all(names.filter(name =>
      name.startsWith('floor-084-v') && name !== shellCacheName).map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  const own = url.href.startsWith(local.href) || url.href === sharedLogin.href;
  const dependency = isDependency(url);
  if (!own && !dependency) return;
  event.respondWith((async () => {
    const cache = await caches.open(dependency ? dependencyCacheName : shellCacheName);
    const key = request.mode === 'navigate' ? new URL('./index.html', local).href : request;
    const existing = await cache.match(key);
    if (existing) return existing;
    const response = await fetch(request);
    if (response.ok && dependency) await cache.put(key, response.clone());
    return response;
  })());
});
