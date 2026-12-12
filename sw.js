// SÜRÜM: sitede her değişiklik yayınlanmadan önce bu numarayı 1 artır (bkz. SURUM-NOTU.md).
const SURUM = '10';
const CACHE = 'pages-v' + SURUM;
const FILES = ['./', 'index.html', 'style.css', 'app.js', 'guncelle.js', 'ai.js', 'quota.js', 'quota.css', 'okuogren.js', 'kok.js', 'kelime.js', 'kelime.css', 'catalog.js', 'kitaplar-masal.json', 'cloud.js', 'cloud.css', 'firebase-config.js', 'manifest.json', 'favicon.png', 'pdf.min.js', 'pdf.worker.min.js',
  'icon-180.png', 'icon-192.png', 'icon-512.png'];

// reload: tarayıcının HTTP önbelleğini atla, her zaman sunucudaki güncel dosyayı al
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE)
    .then(c => Promise.all(FILES.map(f => fetch(new Request(f, { cache: 'reload' })).then(r => { if (r.ok) return c.put(f, r); }))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' }).then(r => {
      const copy = r.clone();
      caches.open(CACHE).then(c => c.put(e.request, copy)).catch(() => {});
      return r;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});

// sayfa sürüm numarasını sorarsa söyle
self.addEventListener('message', e => { if (e.data === 'surum' && e.ports[0]) e.ports[0].postMessage(SURUM); });
