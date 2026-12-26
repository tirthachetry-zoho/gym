/* Kaustav Fitness service worker: app shell + hashed assets, offline navigation.
 * The backend (/rest, /auth) is never cached here; the app keeps its own
 * per-account snapshot and offline check-in queue in localStorage.
 */
const VERSION = 'kaustav-fitness-v1'
const SHELL_CACHE = `${VERSION}-shell`
const ASSET_CACHE = `${VERSION}-assets`
const SHELL = [
  '/index.html',
  '/manifest.webmanifest',
  '/favicon.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/apple-touch-icon.png',
]

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => !key.startsWith(VERSION)).map((key) => caches.delete(key))),
      )
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  if (url.pathname.startsWith('/rest') || url.pathname.startsWith('/auth')) return

  if (request.mode === 'navigate') {
    // Network first so a new deployment is picked up; the cached shell is the
    // offline fallback for every route (the app is a single-page app).
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone()
            caches
              .open(SHELL_CACHE)
              .then((cache) => cache.put('/index.html', copy))
              .catch(() => {})
          }
          return response
        })
        .catch(async () => {
          const cached = (await caches.match('/index.html')) || (await caches.match('/'))
          return cached || Response.error()
        }),
    )
    return
  }

  // Static assets: cache first, then network. Hashed /assets files never change.
  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached
      return fetch(request).then((response) => {
        const cacheable =
          response &&
          response.ok &&
          (url.pathname.startsWith('/assets/') ||
            url.pathname.startsWith('/icons/') ||
            url.pathname === '/favicon.svg' ||
            url.pathname === '/apple-touch-icon.png' ||
            url.pathname === '/manifest.webmanifest')
        if (cacheable) {
          const copy = response.clone()
          caches
            .open(ASSET_CACHE)
            .then((cache) => cache.put(request, copy))
            .catch(() => {})
        }
        return response
      })
    }),
  )
})
