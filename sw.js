// Service worker: makes the game work offline and installable.
//
// Every start asks the server for all files (unchanged ones cost a short "not modified").
// They wait in a second store until all of them arrived and are adopted only when a page
// starts, so a page never gets a mix of old and new files. Without a connection, or when
// the server takes too long, the game starts with the files it has; a slow download goes
// on in the background and is adopted by the next start.
const PREFIX = 'fisch-zahlen-detektiv-';   // other pages share this origin and its caches
const CACHE = PREFIX + 'v2';
const NEXT = PREFIX + 'next';
const COMPLETE = 'complete';   // marks a finished download in NEXT
const PATIENCE = 3000;         // ms a start waits for the server
const GIVE_UP = 60000;         // ms until a download that hangs is dropped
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
  'js/version.js',
  'manifest.webmanifest',
  'icons/icon.svg',
  'icons/icon-180.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
];

let running = null;

/** Download all files, past the browser's own cache, into NEXT. */
function download() {
  running ??= (async () => {
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), GIVE_UP);
    try {
      const files = await Promise.all(FILES.map(async file => {
        const response = await fetch(file, { cache: 'no-cache', signal: abort.signal });
        if (!response.ok) throw new Error(`${file}: ${response.status}`);
        // 'no-cache': the page must ask this worker again instead of keeping its own copy
        const headers = { 'Content-Type': response.headers.get('Content-Type') ?? '', 'Cache-Control': 'no-cache' };
        return [file, new Response(await response.blob(), { headers })];
      }));
      const next = await caches.open(NEXT);
      await Promise.all(files.map(([file, response]) => next.put(file, response)));
      await next.put(COMPLETE, new Response(''));
    } finally {
      clearTimeout(timer);
      running = null;
    }
  })();
  return running;
}

/** Take over a finished download, if there is one. */
async function adopt() {
  const next = await caches.open(NEXT);
  if (!await next.match(COMPLETE)) return;
  const cache = await caches.open(CACHE);
  await Promise.all(FILES.map(async file => cache.put(file, await next.match(file))));
  await caches.delete(NEXT);
}

async function update(event) {
  await adopt();
  const done = download().then(() => true, () => false);
  event.waitUntil(done);
  const inTime = await Promise.race([done, new Promise(resolve => setTimeout(resolve, PATIENCE, false))]);
  if (inTime) await adopt();
}

async function answer(event) {
  const { request } = event;
  // the game looks for a newer version
  if (request.cache === 'no-store' && request.mode !== 'navigate') return fetch(request);
  if (request.mode === 'navigate') await update(event).catch(() => {});
  const cache = await caches.open(CACHE);
  return await cache.match(request, { ignoreSearch: true }) ?? fetch(request);
}

self.addEventListener('install', event => {
  event.waitUntil(download().then(adopt).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key.startsWith(PREFIX) && key !== CACHE && key !== NEXT).map(key => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  event.respondWith(answer(event));
});
