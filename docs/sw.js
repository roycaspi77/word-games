// Offline support. Bump VERSION whenever any file in docs/ changes.
const VERSION = 'wordgames-v36';
const FILES = ['./', 'index.html', 'config.js?v=36', 'styles.css?v=36', 'app.js?v=36', 'words.js?v=36', 'kids-words.js?v=36', 'kids-stories.js?v=36', 'english-data.js?v=36', 'tenth-data.js?v=36', 'luli-english.js?v=36', 'luli-plan.js?v=36', 'luli-math.js?v=36', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Network first (so updates arrive), cache as fallback when offline. Google Fonts are cached too.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    fetch(e.request).then(res => {
      if (res.ok || res.type === 'opaque') {
        const copy = res.clone();
        caches.open(VERSION).then(c => c.put(e.request, copy));
      }
      return res;
    }).catch(() => caches.match(e.request).then(r => r || caches.match('index.html')))
  );
});
