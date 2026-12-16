// QuantScroll offline cache. The whole app is one HTML file plus a few icons, so we
// cache them on install and serve from cache first. Each launch quietly fetches a
// fresh copy in the background, so an update shows up on the next launch.
const CACHE = 'quantscroll-v1'
const FILES = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png']

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()))
})

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (e) => {
  const req = e.request
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return
  const key = req.mode === 'navigate' ? './index.html' : req
  e.respondWith(
    caches.open(CACHE).then(async (c) => {
      const hit = await c.match(key, { ignoreSearch: true })
      const fresh = fetch(req)
        .then((res) => {
          if (res.ok) c.put(key, res.clone())
          return res
        })
        .catch(() => undefined)
      if (hit) {
        e.waitUntil(fresh)
        return hit
      }
      return (await fresh) || new Response('Offline', { status: 503 })
    }),
  )
})
