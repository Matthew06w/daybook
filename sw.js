// Offline support. The whole app is cached as one set, so files from different versions never mix.
// Bump VERSION with every change you publish, or phones keep the old version.
const PREFIX = 'daybook-';
const VERSION = `${PREFIX}v2`;
const SHELL = [
  './', './manifest.webmanifest', './css/app.css',
  './js/app.js', './js/dates.js', './js/demo.js', './js/graphs.js', './js/motion.js', './js/repeat.js', './js/sheets.js', './js/store.js', './js/ui.js',
  './icons/icon.svg', './icons/icon-180.png', './icons/icon-192.png', './icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  // Other apps on the same address have their own caches. Only clear ours.
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== VERSION).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(VERSION);
    return (await cache.match(req.mode === 'navigate' ? './' : req, { ignoreSearch: true })) || fetch(req);
  })());
});
