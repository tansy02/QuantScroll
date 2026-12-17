// QuantScroll offline service worker. GENERATED at build time from sw/sw.template.js:
// __VERSION__ is replaced with a hash of the built index.html, so every release has a
// byte-different sw.js. The browser then installs the new worker, which precaches the
// new files into a NEW cache while the old worker keeps serving the old one. The page
// shows an "Update ready" banner; tapping it sends SKIP_WAITING, the new worker takes
// over, deletes old caches, and the page reloads. Nothing is fetched from the network
// while serving, so the app opens identically with or without a connection.
const VERSION = '0c5003154660'
const CACHE = 'quantscroll-' + VERSION
const FILES = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png']

self.addEventListener('install', (e) => {
  // cache: 'reload' bypasses the HTTP cache so a new worker never precaches a stale copy
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))))
})

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('quantscroll-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('message', (e) => {
  if (e.data === 'SKIP_WAITING') self.skipWaiting()
  if (e.data === 'VERSION' && e.ports[0]) e.ports[0].postMessage(VERSION)
})

self.addEventListener('fetch', (e) => {
  const req = e.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== location.origin) return
  e.respondWith(
    (async () => {
      const c = await caches.open(CACHE)
      const key = req.mode === 'navigate' ? './index.html' : req
      const hit = await c.match(key, { ignoreSearch: true })
      if (hit) return hit
      // Not precached (or the cache was evicted): try the network, and fall back to any
      // older QuantScroll cache so a half-evicted install still opens.
      try {
        return await fetch(req)
      } catch {
        for (const k of await caches.keys()) {
          if (!k.startsWith('quantscroll-')) continue
          const old = await (await caches.open(k)).match(key, { ignoreSearch: true })
          if (old) return old
        }
        return new Response('QuantScroll is offline and this file was never cached. Open the app once while online.', { status: 503, headers: { 'Content-Type': 'text/plain' } })
      }
    })(),
  )
})
