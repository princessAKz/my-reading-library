const CACHE = 'my-reading-library-v17';
const CORE = [
  './', './index.html', './book-import.js?v=13', './manifest.webmanifest?v=15', './princess.css?v=17',
  './princess-opening.webp', './princess-icon-180.png', './princess-icon-192.png', './princess-icon-512.png',
  './fonts/geist-latin.woff2', './fonts/geist-latin-ext.woff2', './fonts/instrument-serif.woff2'
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(CORE.map(path =>
    new Request(path, {cache: 'reload'})))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(key => key.startsWith('my-reading-library-') && key !== CACHE)
    .map(key => caches.delete(key)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;

  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(async () => (await caches.open(CACHE)).match('./index.html')));
    return;
  }

  event.respondWith(caches.open(CACHE).then(async cache => (await cache.match(request)) || fetch(request)));
});
