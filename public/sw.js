// Çevrimdışı açılış ve anında güncelleme. Derleme kimliği ve dosya listesi scripts/stamp-sw.mjs ile yazılır;
// her yayında bu dosya değiştiği için tarayıcı yeni sürümü hemen fark eder.
const BUILD = 'gelistirme';
const ASSETS = /*liste*/ [] /*son*/;
const CACHE = `zk-${BUILD}`;

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(
    caches.open(CACHE).then((c) =>
      // Bir dosya alınamazsa kurulum yine de biter; eksik dosya ilk istekte alınır.
      Promise.allSettled(['/', ...ASSETS].map((u) => fetch(u, { cache: 'reload' }).then((r) => (r.ok ? c.put(u, r) : undefined)))),
    ),
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('zk-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

const keep = async (request, response) => {
  if (response.ok && response.type === 'basic') {
    const c = await caches.open(CACHE);
    await c.put(request, response.clone());
  }
  return response;
};

self.addEventListener('fetch', (e) => {
  const { request } = e;
  const url = new URL(request.url);
  // Başka adresler (Supabase) ve sunucu uçları hiçbir zaman önbelleğe girmez.
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/') || url.pathname === '/sw.js') return;

  if (request.mode === 'navigate') {
    const fresh = () =>
      fetch(request).then((r) => {
        if (r.ok) {
          const copy = r.clone();
          void caches.open(CACHE).then((c) => c.put('/', copy));
        }
        return r;
      });
    if (url.searchParams.has('quick') || url.searchParams.has('view')) {
      // Kestirme: saklanan sayfa hemen açılır, yenisi arkadan alınır (yeni sürüm varsa uygulama kendini yeniler).
      const net = fresh();
      e.respondWith(caches.match('/').then((hit) => hit ?? net));
      e.waitUntil(net.catch(() => {}));
      return;
    }
    // Sayfa: önce ağ (her zaman en yeni sürüm), çevrimdışıysa saklanan kopya.
    e.respondWith(
      fresh().catch(async () => (await caches.match('/')) ?? Response.error()),
    );
    return;
  }
  if (/^\/(_expo\/static|icons|assets)\//.test(url.pathname) || /^\/characters\/.+\.(png|webp)$/.test(url.pathname)) {
    // Adı içeriğe bağlı dosyalar: önce önbellek.
    e.respondWith(caches.match(request).then((hit) => hit ?? fetch(request).then((r) => keep(request, r))));
    return;
  }
  // Diğerleri (karakter listesi, manifest): önce ağ.
  e.respondWith(
    fetch(request)
      .then((r) => keep(request, r))
      .catch(async () => (await caches.match(request)) ?? Response.error()),
  );
});
