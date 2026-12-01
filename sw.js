/**
 * Cinehub Service Worker — PWA Offline Shell & Resilient Caching
 * Rules 1, 2, 5 & 6 Compliant
 *
 * Strategies:
 * - API Routes (/api/*): 100% Network-Only (never cache live catalog or Admin config flags)
 * - HTML & JS Modules (/, *.html, *.js): Network-First with Cache Fallback
 * - Other Static Assets (CSS, icons, manifest): Stale-While-Revalidate
 * - Streams (.m3u8, .ts): Network-Only
 */

const CACHE_VERSION = 'cinehub-v1.63.0';
const STATIC_CACHE = `cinehub-static-${CACHE_VERSION}`;

const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/css/variables.css',
  '/css/layout.css',
  '/css/glassmorphism.css',
  '/css/player.css',
  '/css/movie-page.css',
  '/css/style.css',
  '/js/app.js',
  '/js/ui-utils.js',
  '/js/ui-scroll.js',
  '/js/watch-state.js',
  '/js/ui-downloads.js',
  '/js/catalog.js',
  '/js/taxonomy.js',
  '/js/validation.js',
  '/js/glass-select.js',
  '/js/countries.js',
  '/js/homepage-defaults.js',
  '/js/data-mode.js',
  '/js/search.js',
  '/js/client-guard.js',
  '/js/player.js',
  '/assets/icons/logo.svg',
  '/assets/icons/icon-192.png',
  '/assets/icons/icon-512.png',
];

// Install: pre-cache application shell
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then((cache) => {
      return cache.addAll([...new Set(STATIC_ASSETS)]);
    }).then(() => self.skipWaiting())
  );
});

// Activate: purge ALL older version caches (including legacy API caches)
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys
          .filter((k) => k !== STATIC_CACHE)
          .map((k) => caches.delete(k))
      );
    }).then(() => self.clients.claim())
  );
});

// Fetch: route according to asset type
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // Bypass non-GET requests and cross-origin probes (so ad probes hit network directly)
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return;

  // 1. ALL API Routes, bait scripts, video segments & Admin CMS routes -> STRICT Network-Only
  if (
    url.pathname.startsWith('/api/') ||
    url.pathname.includes('m3u8-proxy') ||
    url.pathname.includes('peertube') ||
    url.pathname.startsWith('/ads/') ||
    url.pathname.includes('prebid-ads') ||
    url.pathname.endsWith('.m3u8') ||
    url.pathname.endsWith('.ts') ||
    url.pathname.endsWith('.m4s') ||
    url.pathname.includes('admin')
  ) {
    return;
  }

  // 2. Document & JS Modules -> Network-First with Cache Fallback (+ Unified SPA Route Mapping)
  const isSpaShellRoute =
    event.request.mode === 'navigate' ||
    url.pathname === '/' ||
    url.pathname === '/index.html' ||
    url.pathname === '/movie.html' ||
    url.pathname === '/movie' ||
    url.pathname.startsWith('/movie/') ||
    url.pathname.startsWith('/watch/');

  const isDocOrScript =
    isSpaShellRoute ||
    url.pathname.endsWith('.html') ||
    url.pathname.endsWith('.js');

  if (isDocOrScript) {
    event.respondWith(
      fetch(event.request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const clone = networkResponse.clone();
            caches.open(STATIC_CACHE).then((cache) => cache.put(event.request, clone));
          }
          return networkResponse;
        })
        .catch(() =>
          caches.match(event.request).then((cached) => {
            if (cached) return cached;
            if (isSpaShellRoute) {
              return caches.match('/index.html').then((idx) => idx || caches.match('/'));
            }
            return undefined;
          })
        )
    );
    return;
  }

  // 3. Other Static Shell Assets (CSS, SVG, Manifest) -> Stale-While-Revalidate
  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      const fetchPromise = fetch(event.request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const clone = networkResponse.clone();
            caches.open(STATIC_CACHE).then((cache) => cache.put(event.request, clone));
          }
          return networkResponse;
        })
        .catch(() => cachedResponse);

      return cachedResponse || fetchPromise;
    })
  );
});
