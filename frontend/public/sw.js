/* Service worker — coque applicative + bulletin consultable hors ligne.
 * Seules les requêtes GET same-origin sont gérées. Les réponses d'API ne sont
 * mises en cache que pour le bulletin et ses prérequis (profil, enfants,
 * années scolaires) ; ce cache est vidé à la
 * déconnexion (voir src/lib/pwa.ts) pour qu'un autre utilisateur du même
 * appareil ne puisse pas le relire. */
const VERSION = 'v1'
const SHELL_CACHE = `shell-${VERSION}`
const ASSET_CACHE = `assets-${VERSION}`
const API_CACHE = 'api-reportcard'
// Le serveur répond avec « Vary: Origin » : sans cela, les fichiers préchargés
// (requête du service worker) ne correspondraient pas aux requêtes de la page.
const MATCH_OPTIONS = { ignoreVary: true }

// Données strictement nécessaires pour ré-afficher le bulletin hors ligne.
const OFFLINE_API = [
  /^\/api\/grades\/student\/[^/]+\/report-card$/,
  /^\/api\/students\/me\/profile$/,
  /^\/api\/students\/my-children$/,
  /^\/api\/academic-years$/,
]

// Précharge la page d'entrée et les fichiers JS/CSS qu'elle référence : au tout
// premier chargement ceux-ci passent avant que le service worker ne contrôle
// la page, et seraient sinon absents du cache en cas de coupure immédiate.
async function precacheShell() {
  const shell = await caches.open(SHELL_CACHE)
  const assets = await caches.open(ASSET_CACHE)
  const response = await fetch('/', { cache: 'reload' })
  const html = await response.clone().text()
  await shell.put('/', response)
  const files = [...new Set(html.match(/\/assets\/[^"'\s>]+/g) ?? [])]
  await assets.addAll([...files, '/icons/icon-192.png', '/manifest.webmanifest'])
}

self.addEventListener('install', (event) => {
  event.waitUntil(precacheShell().then(() => self.skipWaiting()))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== SHELL_CACHE && k !== ASSET_CACHE && k !== API_CACHE)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  )
})

async function networkFirst(request, cacheName, fallbackKey) {
  const cache = await caches.open(cacheName)
  try {
    const response = await fetch(request)
    if (response.ok) cache.put(fallbackKey ?? request, response.clone())
    return response
  } catch (error) {
    const cached = await cache.match(fallbackKey ?? request, MATCH_OPTIONS)
    if (cached) return cached
    throw error
  }
}

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName)
  const cached = await cache.match(request, MATCH_OPTIONS)
  if (cached) return cached
  const response = await fetch(request)
  if (response.ok) cache.put(request, response.clone())
  return response
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return

  if (OFFLINE_API.some((re) => re.test(url.pathname))) {
    event.respondWith(networkFirst(request, API_CACHE))
    return
  }
  if (url.pathname.startsWith('/api/')) return

  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request, SHELL_CACHE, '/'))
    return
  }
  if (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/icons/')) {
    event.respondWith(cacheFirst(request, ASSET_CACHE))
  }
})
