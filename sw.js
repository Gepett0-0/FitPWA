// Fit Günlüğüm service worker: uygulama dosyalarını önbelleğe alır, çevrimdışı açılmayı sağlar.
// Uygulama dosyalarını değiştirdiğinde VERSION'u artır ki telefonlar yeni sürümü alsın.
const VERSION = 'fit-v6';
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
  './js/push.js',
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
    // no-cache: tarayıcının 10 dakikalık önbelleğini atlayıp sunucuya "değişti mi?" diye sorar.
    const fresh = req.mode === 'navigate' ? fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }) : fetch(new Request(req, { cache: 'no-cache' }));
    event.respondWith(
      fresh.then((res) => {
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

// ---------- Hatırlatma bildirimleri ----------
self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = { body: event.data && event.data.text() }; }
  const title = data.title || 'Fit Günlüğüm';
  event.waitUntil(self.registration.showNotification(title, {
    body: data.body || 'Bugünü kaydetmeyi unutma 🙂',
    icon: './icons/icon-192.png',
    badge: './icons/icon-192.png',
    tag: data.tag || 'fit-hatirlatma',
    data: { url: data.url || './' }
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || './', self.registration.scope).href;
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of all) {
      if (c.url.startsWith(self.registration.scope)) {
        await c.focus();
        if ('navigate' in c) await c.navigate(target).catch(() => {});
        return;
      }
    }
    await self.clients.openWindow(target);
  })());
});
