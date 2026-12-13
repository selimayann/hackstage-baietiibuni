// Owner: Denis. Service worker WAVEZ: aplicația se deschide și fără semnal (rețeaua pică des la festival).
// Înregistrat din components/layout/offline.ts, doar în build-ul de producție.
//
// - paginile: întâi rețeaua (ca un deploy nou să ajungă imediat), iar fără rețea ultima copie a aplicației;
// - /assets/*: numele au hash, deci nu se schimbă niciodată: din cache;
// - restul fișierelor statice (iconițe, fonturi, imagini): din cache, reîmprospătate în fundal;
// - API: DOAR rutele de mai jos, doar GET, întâi rețeaua (cu limită de timp), apoi ultima copie.
//   Nimic din coș, plată, poartă, asistent sau fluxul de notificări nu trece prin cache.
// - la login și logout, datele salvate ale contului se șterg (alt om poate folosi același telefon).
//
// Schimbă VERSION când schimbi regulile de aici: cache-urile vechi se șterg la activare.
const VERSION = 'v2'
const SHELL = `wavez-shell-${VERSION}`
const STATIC = `wavez-static-${VERSION}`
const API = `wavez-api-${VERSION}`
const NETWORK_TIMEOUT_MS = 4000
const STATIC_MAX = 80

const API_ALLOW = [
  /^\/api\/auth\/me$/, // cine e logat: fără el, biletele ar cere login offline
  /^\/api\/me\/(orders|tickets)$/,
  /^\/api\/tickets\/[A-Za-z0-9-]+$/, // biletul cu QR
  /^\/api\/wallet(\/menu)?$/,
  /^\/api\/events(\/[a-z0-9-]+)?$/, // programul
  /^\/api\/artists\/[a-z0-9-]+$/,
  /^\/api\/(places|locations|faq|regulament|lodging)$/, // harta, FAQ, regulament
]

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL)
      .then((c) => c.addAll(['/', '/manifest.webmanifest', '/favicon.svg', '/logo.svg', '/icon-192.png']))
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('wavez-') && ![SHELL, STATIC, API].includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('message', (event) => {
  if (event.data === 'clear-account') event.waitUntil(caches.delete(API))
})

self.addEventListener('fetch', (event) => {
  const req = event.request
  const url = new URL(req.url)
  if (url.origin !== self.location.origin) return
  // Video și audio se cer pe bucăți (Range → 206), iar Cache API nu primește răspunsuri parțiale: direct la rețea.
  if (req.headers.has('range')) return

  if (req.method !== 'GET') {
    // Contul se schimbă: nu lăsăm datele celui de dinainte în cache.
    if (/^\/api\/auth\/(login|logout|verify)$/.test(url.pathname)) event.waitUntil(caches.delete(API))
    return
  }

  if (req.mode === 'navigate') {
    event.respondWith(page(req))
    return
  }
  if (url.pathname.startsWith('/api/')) {
    if (API_ALLOW.some((re) => re.test(url.pathname))) event.respondWith(networkFirst(req, API))
    return
  }
  if (url.pathname.startsWith('/rest/')) return
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(cacheFirst(req))
    return
  }
  event.respondWith(staleWhileRevalidate(req))
})

async function page(req) {
  try {
    const res = await fetch(req)
    if (res.status === 200) {
      const copy = res.clone()
      caches.open(SHELL).then((c) => c.put('/', copy))
    }
    return res
  } catch {
    // react-router alege pagina din URL, deci aceeași copie a aplicației merge pentru orice rută.
    return (await caches.match('/', { cacheName: SHELL })) || Response.error()
  }
}

async function networkFirst(req, cacheName) {
  const cache = await caches.open(cacheName)
  const net = fetch(req).then((res) => {
    if (res.status === 200) cache.put(req, res.clone()).catch(() => {})
    return res
  })
  try {
    return await withTimeout(net, NETWORK_TIMEOUT_MS)
  } catch {
    const hit = await cache.match(req)
    // Fără copie: dacă rețeaua doar e lentă, tot o așteptăm.
    if (!hit) return net.catch(() => Response.error())
    // Pagina poate arăta că datele sunt din memoria telefonului.
    const headers = new Headers(hit.headers)
    headers.set('X-Wavez-Offline', '1')
    return new Response(hit.body, { status: hit.status, statusText: hit.statusText, headers })
  }
}

async function cacheFirst(req) {
  const hit = await caches.match(req)
  if (hit) return hit
  const res = await fetch(req)
  // doar răspunsurile întregi (200): un 206 ar arunca la put și ar strica și răspunsul trimis paginii
  if (res.status === 200) {
    const cache = await caches.open(STATIC)
    await cache.put(req, res.clone()).catch(() => {})
    trim(cache)
  }
  return res
}

async function staleWhileRevalidate(req) {
  const cache = await caches.open(STATIC)
  const hit = await cache.match(req)
  const fresh = fetch(req)
    .then((res) => {
      if (res.status === 200) cache.put(req, res.clone()).then(() => trim(cache), () => {})
      return res
    })
    .catch(() => hit || Response.error())
  return hit || fresh
}

// Fișierele de la deploy-urile vechi nu se mai cer: păstrăm doar ultimele STATIC_MAX.
async function trim(cache) {
  const keys = await cache.keys()
  await Promise.all(keys.slice(0, Math.max(0, keys.length - STATIC_MAX)).map((k) => cache.delete(k)))
}

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timeout')), ms)
    promise.then(
      (v) => (clearTimeout(t), resolve(v)),
      (e) => (clearTimeout(t), reject(e)),
    )
  })
}
