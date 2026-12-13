// Service worker: makes the game work offline and installable.
// Network first, so a new version on GitHub Pages shows up on the next load;
// the cache is only the fallback when there is no connection.
const CACHE = 'fisch-zahlen-detektiv-v1';
const FILES = [
  './',
  'index.html',
  'css/style.css',
  'js/game.js',
  'js/recognizer.js',
  'js/templates.js',
  'js/fish.js',
  'js/pond.js',
  'js/practice.js',
  'js/guide.js',
  'js/audio.js',
  'js/store.js',
  'manifest.webmanifest',
  'icons/icon.svg',
  'icons/icon-180.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  event.respondWith(
    fetch(request)
      .then(response => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then(cache => cache.put(request, copy));
        }
        return response;
      })
      .catch(() => caches.match(request, { ignoreSearch: true }).then(hit => hit ?? Response.error())),
  );
});
