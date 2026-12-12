const cacheName = 'wandermap-map-bus-13';
const scope = self.registration.scope;
const local = [
  './', './index.html', './style.css?v=load-5', './manifest.webmanifest', './assets/app-192.png', './assets/logo.svg',
  './assets/app-512.png', './app.js?v=load-5', './bus.js?v=load-5', './trip.js?v=load-5',
  './languages.js?v=load-5', './live-bus.js?v=load-5', './bus-directions.js', './bus-times.js', './bus-catalog.js',
  './calendar.js?v=load-5', './gestures.js?v=load-5', './route-import.js', './google-route.js', './navigation.js', './cities/alicante-holidays.json',
  './walking.js', './theme.js', './assets/illustrations.js',
  './cities/alicante.js', './cities/santa-creu.js', './cities/alicante-intros.js?v=photos',
  './cities/alicante-photos.js?v=local', './cities/alicante-bus.json',
  './cities/alicante-metro.json', './cities/alicante-live-stops.json', './cities/alicante-vectalia-codes.json',
  './cities/alicante-platforms.json',
  './cities/alicante-bus-times.json.gz', './cities/alicante-metro-times.json.gz',
  './cities/alicante-walk.json'
].map(path => new URL(path, scope).href);
const core = new Set(local);

// A new version takes over as soon as its files are cached; the page reloads on controllerchange.
self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(
    local.map(url => new Request(url, {cache: 'reload'}))
  )).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith('wandermap-') && key !== cacheName) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const {request} = event;
  if (request.method !== 'GET' || !request.url.startsWith(scope)) return;
  const home = new URL('./', scope);
  const url = new URL(request.url);
  if (request.mode === 'navigate' && [home.pathname, home.pathname + 'index.html'].includes(url.pathname)) {
    event.respondWith(fetch(request).catch(() => caches.match(home.href)));
  } else if (core.has(request.url)) {
    event.respondWith((async () => {
      const cached = await caches.match(request);
      return cached || fetch(request);
    })());
  } else if (url.pathname === home.pathname + 'cities/alicante-events.json') {
    // Events change daily: use the network, fall back to the last copy when offline.
    event.respondWith((async () => {
      const cache = await caches.open(cacheName);
      try {
        const response = await fetch(request);
        if (response.ok) await cache.put(request, response.clone()).catch(() => {});
        return response;
      } catch {
        return (await cache.match(request)) || Response.error();
      }
    })());
  } else if ((url.pathname.startsWith(home.pathname + 'cities/province/') && /\.(?:json|json\.gz)$/.test(url.pathname)) ||
      /^cities\/province-[a-z]+\.js$|^assets\/places\/province\/[\w-]+\.jpg$/.test(url.pathname.slice(home.pathname.length))) {
    // Province transit, landmark modules and photos are cached on first use.
    event.respondWith((async () => {
      const cache = await caches.open(cacheName);
      const cached = await cache.match(request);
      if (cached) return cached;
      const response = await fetch(request);
      if (response.ok) await cache.put(request, response.clone()).catch(() => {});
      return response;
    })());
  }
});
