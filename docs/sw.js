// Offline support. Bump VERSION whenever any file in docs/ changes.
const VERSION = 'shpritzer-v38';
const FILES = ['./', 'index.html', 'config.js?v=38', 'styles.css?v=38', 'app.js?v=38', 'words.js?v=38', 'kids-words.js?v=38', 'kids-stories.js?v=38', 'english-data.js?v=38', 'tenth-data.js?v=38', 'luli-english.js?v=38', 'luli-plan.js?v=38', 'luli-math.js?v=38', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== VERSION && /^(wordgames|shpritzer)-/.test(k)).map(k => caches.delete(k))))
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
