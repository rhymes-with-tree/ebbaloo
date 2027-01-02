// Offline support: serve from network when possible, fall back to the last cached copy.
const CACHE = 'tracker-v47'
// The recorded sounds are kept from the start, so they play offline. If one can't be had now, the app still installs,
// and it's kept the first time it plays.
const SOUNDS = ['sounds/rain.m4a', 'sounds/fire.m4a', 'sounds/purr.m4a']
self.addEventListener('install', (e) => {
  self.skipWaiting()
  e.waitUntil(caches.open(CACHE).then((c) => Promise.allSettled(SOUNDS.map(async (s) => {
    const res = (await caches.match(s)) || (await fetch(s))
    if (res.ok) await c.put(s, res)
  }))))
})
// A new cache name drops this app's old copies, so phones load the latest version. Only names starting tracker- are
// this app's: other projects at the same web address keep their offline copies here too.
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('tracker-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
))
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
/** The last copy kept on the device. A page this app doesn't have a copy of opens as the app itself. */
const savedCopy = async (req) => {
  const c = await caches.open(CACHE)
  return (await c.match(req)) || (req.mode === 'navigate' ? c.match(self.registration.scope) : undefined)
}
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return
  if (new URL(e.request.url).origin !== location.origin) return
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        if (res.status === 404 && e.request.mode === 'navigate' && self.registration.scope.includes('/symptom-tracker/')) return moved()
        // If this address is ever taken down (the app moved, or its code was made private), open the saved copy instead of
        // the "not found" page. What's logged is still on the device, and this is the way in to save a backup of it.
        if (res.status === 404) return savedCopy(e.request).then((r) => r || res)
        if (!res.ok) return res
        const copy = res.clone()
        caches.open(CACHE).then((c) => c.put(e.request, copy))
        return res
      })
      .catch(() => caches.match(e.request).then((r) => r || caches.match(self.registration.scope))),
  )
})
