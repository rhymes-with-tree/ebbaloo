// Offline support: serve from network when possible, fall back to the last cached copy.
const CACHE = 'tracker-v39'
self.addEventListener('install', () => self.skipWaiting())
// A new cache name drops the old copies, so phones load the latest version.
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
))
// The glyph font on My Word Support comes from Google Fonts: keep the first copy so glyphs still show offline.
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com']
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return
  if (FONT_HOSTS.includes(new URL(e.request.url).hostname)) {
    e.respondWith(caches.match(e.request).then((r) => r || fetch(e.request).then((res) => {
      const copy = res.clone()
      caches.open(CACHE).then((c) => c.put(e.request, copy))
      return res
    })))
    return
  }
  if (new URL(e.request.url).origin !== location.origin) return
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        const copy = res.clone()
        caches.open(CACHE).then((c) => c.put(e.request, copy))
        return res
      })
      .catch(() => caches.match(e.request).then((r) => r || caches.match(self.registration.scope))),
  )
})
