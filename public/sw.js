/*
 * Eyadix service worker: keeps the app's own files on the device so the installed
 * app opens quickly, and still opens (with an offline notice) when the internet drops.
 *
 * It never stores API responses: patient and clinic data always come from the server.
 * Only this site's files (the page, its scripts and styles, icons) are kept.
 */
const SHELL = 'eyadix-shell'
const ASSETS = 'eyadix-assets'

// Built files are the same whoever asks; a server's `Vary: Origin` must not make them miss.
const MATCH = { ignoreVary: true }

const assetsIn = (html) => [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((match) => match[1])

/** Keeps the latest page and exactly the files it loads; older builds' files are dropped. */
async function keepShell(response) {
  const html = await response.clone().text()
  const shell = await caches.open(SHELL)
  await shell.put('/', response.clone())
  const wanted = new Set(assetsIn(html).map((path) => new URL(path, self.location.origin).href))
  const assets = await caches.open(ASSETS)
  for (const request of await assets.keys()) {
    if (!wanted.has(request.url)) await assets.delete(request)
  }
  const missing = []
  for (const url of wanted) {
    if (!(await assets.match(url, MATCH))) missing.push(url)
  }
  await assets.addAll(missing)
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    fetch('/', { cache: 'no-store' })
      .then((response) => (response.ok ? keepShell(response) : undefined))
      .catch(() => undefined)
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(names.filter((name) => name !== SHELL && name !== ASSETS).map((name) => caches.delete(name))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  // Other sites (the API, fonts) are left to the browser.
  if (url.origin !== self.location.origin) return

  // Pages: always the newest from the server; the kept copy only when offline.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok && (response.headers.get('content-type') ?? '').includes('text/html')) {
            event.waitUntil(keepShell(response.clone()).catch(() => undefined))
          }
          return response
        })
        .catch(async () => (await caches.match('/', { ...MATCH, cacheName: SHELL })) ?? Response.error()),
    )
    return
  }

  // Built files have a content hash in their name, so a kept copy is never stale.
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.match(request, { ...MATCH, cacheName: ASSETS }).then((kept) => kept ?? fetch(request).then(async (response) => {
        if (response.ok) await (await caches.open(ASSETS)).put(request, response.clone())
        return response
      })),
    )
  }
})
