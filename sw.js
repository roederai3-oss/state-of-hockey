/* Offline support. Game files: network first (so updates show up right away), cache when offline.
   Voice clips (voice/*.mp3) and other files from elsewhere: cache first, since they never change. */
const CACHE = 'soh-v5';
const FILES = ['./', './index.html', './css/style.css', './vendor/three.min.js', './js/core.js', './js/data.js', './js/audio.js', './js/models.js', './js/game.js', './js/showroom.js', './js/minigames.js', './js/ui.js', './manifest.webmanifest', './icon-192.png', './icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
function store(req, res) {
  if (res.ok && new URL(req.url).origin === location.origin) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
  return res;
}
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const sameOrigin = url.origin === location.origin;
  if (sameOrigin && !/\/voice\/.+\.mp3$/.test(url.pathname)) {
    e.respondWith(fetch(req).then(res => store(req, res)).catch(() => caches.match(req).then(hit => hit || caches.match('./index.html'))));
    return;
  }
  e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => store(req, res))));
});
