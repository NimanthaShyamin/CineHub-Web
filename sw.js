/**
 * Cinehub Service Worker — PWA Offline Shell & Resilient Caching
 * Rules 1, 2, 5 & 6 Compliant
 *
 * Strategies:
 * - Static Assets: Stale-While-Revalidate
 * - API /api/v1/movies: Network-First with Cache Fallback
 * - Streams (.m3u8, .ts, /api/v1/proxy): Network-Only (no chunk caching)
 */

const CACHE_VERSION = 'cinehub-v1.27.0';
const STATIC_CACHE = `cinehub-static-${CACHE_VERSION}`;
const API_CACHE = `cinehub-api-${CACHE_VERSION}`;

const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/movie.html',
  '/manifest.json',
  '/css/variables.css',
  '/css/layout.css',
  '/css/glassmorphism.css',
  '/css/player.css',
  '/css/movie-page.css',
  '/css/style.css',
  '/js/app.js',
  '/js/movie-page.js',
  '/js/catalog.js',
  '/js/taxonomy.js',
  '/js/validation.js',
  '/js/glass-select.js',
  '/js/countries.js',
  '/js/homepage-defaults.js',
  '/js/data-mode.js',
  '/js/search.js',
  '/js/adblock.js',
  '/js/player.js',
  '/assets/icons/logo.svg',
];

// Install: pre-cache application shell
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then((cache) => {
      return cache.addAll(STATIC_ASSETS);
    }).then(() => self.skipWaiting())
  );
});

// Activate: purge older version caches
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys
          .filter((k) => k !== STATIC_CACHE && k !== API_CACHE)
          .map((k) => caches.delete(k))
      );
    }).then(() => self.clients.claim())
  );
});

// Fetch: route according to asset type
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // Bypass non-GET requests
  if (event.request.method !== 'GET') return;

  // 1. Bypass video segments, proxy requests, and Admin CMS routes (Network Only)
  if (
    url.pathname.endsWith('.m3u8') ||
    url.pathname.endsWith('.ts') ||
    url.pathname.includes('/api/v1/proxy') ||
    url.pathname.includes('admin')
  ) {
    return;
  }

  // 2. API Routes (/api/v1/movies) -> Network-First with Cache Fallback
  if (url.pathname.startsWith('/api/v1/movies')) {
    event.respondWith(
      fetch(event.request)
        .then((response) => {
          if (response && response.status === 200) {
            const clone = response.clone();
            caches.open(API_CACHE).then((cache) => cache.put(event.request, clone));
          }
          return response;
        })
        .catch(() => caches.match(event.request))
    );
    return;
  }

  // 3. Static Shell Assets -> Stale-While-Revalidate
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
