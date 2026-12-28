// Offline support. Bump VERSION whenever any file in docs/ changes.
const VERSION = 'shpritzer-v39';
const FILES = ['./', 'index.html', 'config.js?v=39', 'styles.css?v=39', 'app.js?v=39', 'words.js?v=39', 'kids-words.js?v=39', 'kids-stories.js?v=39', 'english-data.js?v=39', 'tenth-data.js?v=39', 'luli-english.js?v=39', 'more-luli-duv.js?v=39', 'more-eng-ten.js?v=39', 'luli-plan.js?v=39', 'luli-math.js?v=39', 'manifest.webmanifest',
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
