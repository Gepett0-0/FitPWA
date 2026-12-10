// Fit Günlüğüm service worker: uygulama dosyalarını önbelleğe alır, çevrimdışı açılmayı sağlar.
// Uygulama dosyalarını değiştirdiğinde VERSION'u artır ki telefonlar yeni sürümü alsın.
const VERSION = 'fit-v1';
const SHELL = [
  './',
  './index.html',
  './dashboard.html',
  './manifest.webmanifest',
  './css/app.css',
  './css/dashboard.css',
  './js/config.js',
  './js/db.js',
  './js/account.js',
  './js/calc.js',
  './js/exercise.js',
  './js/foods.js',
  './js/gemini.js',
  './js/charts.js',
  './js/ui.js',
  './js/app.js',
  './js/dashboard.js',
  './js/stats.js',
  './icons/icon-180.png',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Firebase SDK dosyaları (sürümlü, değişmez): önce önbellek.
  if (url.hostname === 'www.gstatic.com' && url.pathname.startsWith('/firebasejs/')) {
    event.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => {
        const copy = res.clone();
        caches.open(VERSION).then((c) => c.put(req, copy));
        return res;
      }))
    );
    return;
  }

  // Kendi dosyalarımız: önce ağ (güncel kalsın), ağ yoksa önbellek.
  if (url.origin === self.location.origin) {
    event.respondWith(
      fetch(req).then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(VERSION).then((c) => c.put(req, copy));
        }
        return res;
      }).catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || caches.match('./index.html')))
    );
  }
  // Diğer istekler (Gemini, Firestore) doğrudan ağa gider.
});
