/* Topper Study Timetable — offline app shell */
const VERSION = 'v26'
const CACHE = `topper-timetable-${VERSION}`
const CORE = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-180.png',
  '/textures/moon.jpg',
  '/textures/sun.jpg',
  '/textures/cloud-cumulus.webp',
  '/textures/cloud-real-b.webp',
  '/textures/cloud-cirrus.webp',
  '/textures/milky-way.webp',
]

async function precache() {
  const cache = await caches.open(CACHE)

  await Promise.all(
    CORE.map(async (url) => {
      try {
        const response = await fetch(new Request(url, { cache: 'reload' }))
        if (response.ok) await cache.put(url, response.clone())
      } catch (error) {
        /* skip what we cannot fetch right now */
      }
    })
  )

  // The shell points at hashed bundles; cache them so the first offline open works.
  try {
    const shell = await cache.match('/index.html')
    if (!shell) return
    const html = await shell.text()
    const urls = [...html.matchAll(/(?:src|href)="(\/(?:assets|icons)\/[^"]+)"/g)].map(
      (match) => match[1]
    )
    await Promise.all(
      urls.map(async (url) => {
        if (await cache.match(url)) return
        try {
          const response = await fetch(new Request(url, { cache: 'reload' }))
          if (response.ok) await cache.put(url, response.clone())
        } catch (error) {
          /* optional asset */
        }
      })
    )
  } catch (error) {
    /* precache is best effort */
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      await precache()
      self.skipWaiting()
    })()
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys()
      await Promise.all(
        keys
          .filter((key) => key.startsWith('topper-timetable-') && key !== CACHE)
          .map((key) => caches.delete(key))
      )
      await self.clients.claim()
    })()
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return

  const url = new URL(request.url)

  // Pages: network first, cached shell when offline. `cache: 'reload'` skips
  // the browser's HTTP cache so a new deployment is never hidden behind it.
  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const fresh = await fetch(new Request(request, { cache: 'reload' }))
          const cache = await caches.open(CACHE)
          cache.put('/index.html', fresh.clone())
          return fresh
        } catch (error) {
          const cache = await caches.open(CACHE)
          return (
            (await cache.match('/index.html')) ||
            (await cache.match('/')) ||
            new Response('Offline', { status: 503, headers: { 'Content-Type': 'text/plain' } })
          )
        }
      })()
    )
    return
  }

  // Same-origin assets: serve from cache, refresh in the background.
  if (url.origin === self.location.origin) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE)
        const cached = await cache.match(request)
        const network = fetch(request)
          .then((response) => {
            if (response && response.ok) cache.put(request, response.clone())
            return response
          })
          .catch(() => null)
        return cached || (await network) || Response.error()
      })()
    )
    return
  }

  // Web fonts: cache first so the first online visit makes later offline visits pretty.
  if (url.hostname.endsWith('fonts.googleapis.com') || url.hostname.endsWith('fonts.gstatic.com')) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE)
        const cached = await cache.match(request)
        if (cached) return cached
        try {
          const response = await fetch(request)
          if (response) cache.put(request, response.clone())
          return response
        } catch (error) {
          return new Response('', { status: 504 })
        }
      })()
    )
  }
})
