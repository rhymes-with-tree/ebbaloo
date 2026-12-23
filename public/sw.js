// Offline support: serve from network when possible, fall back to the last cached copy.
const CACHE = 'tracker-v42'
self.addEventListener('install', () => self.skipWaiting())
// A new cache name drops the old copies, so phones load the latest version.
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
))
// The glyph font on My Word Support comes from Google Fonts: keep the first copy so glyphs still show offline.
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com']
// The app moved from /symptom-tracker/ to /ebbaloo/ when the repo was renamed. GitHub doesn't forward
// the old address, so an app still opened from the old home-screen icon gets this page instead of a 404.
const NEW_HOME = 'https://rhymes-with-tree.github.io/ebbaloo/'
const moved = () => new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>Ebbaloo has moved</title></head>
<body style="font:600 20px system-ui;background:#f6f6f7;color:#343730;padding:32px;line-height:1.4">
<p>This app is now Ebbaloo, at a new address.</p>
<p><a href="${NEW_HOME}" style="color:#56705f">Open Ebbaloo</a></p>
<p style="font-weight:400;font-size:17px">Then add it to your home screen from there and restore your backup.</p>
</body></html>`, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })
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
        if (res.status === 404 && e.request.mode === 'navigate' && self.registration.scope.includes('/symptom-tracker/')) return moved()
        if (!res.ok) return res
        const copy = res.clone()
        caches.open(CACHE).then((c) => c.put(e.request, copy))
        return res
      })
      .catch(() => caches.match(e.request).then((r) => r || caches.match(self.registration.scope))),
  )
})
