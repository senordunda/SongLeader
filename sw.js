const CACHE_NAME = 'songleader-core-v65';
const SHEET_MUSIC_CACHE = 'songleader-sheets-v1';

// 1. Add the exact relative paths to all your JSON data files here
const CORE_ASSETS = [
  './',
  './index.html',
  './styles.css?v=65',
  './library-store.js?v=65',
  './library-merge.js?v=65',
  './cloud-plan.js?v=65',
  './app.js?v=65',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './hfw_hymns.json',
  './pftl_hymns.json',
  './phss_hymns.json',
  './sfp_hymns.json',
  './sotc_hymns.json',
  './ss_hymns.json',
  './cloud-sync.js?v=65',
  './cgsh_hymns.json',
  './sc21_hymns.json',
  './sfwp_hymns.json',
];

// Install: Cache core app shell and JSON data
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => Promise.all([
      cache.addAll(CORE_ASSETS),
      // Keep lyric search available offline without making it a requirement for installation.
      cache.add('./pd_lyrics.json').catch(() => {}),
    ]))
  );
  self.skipWaiting();
});

// Activate: Clean up outdated core caches when you bump CACHE_NAME
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key.startsWith('songleader-core-') && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

// Fetch: Handle offline core files + on-demand sheet music caching
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // Skip YouTube embeds and non-GET requests
  if (event.request.method !== 'GET' || url.hostname.includes('youtube.com') || url.hostname.includes('youtu.be')) {
    return;
  }

  // A cache-only probe lets the app verify the bytes of an opaque image
  // without accepting an online response or a previously decoded image.
  if (event.request.destination === 'image' && url.searchParams.has('__sl_verify')) {
    url.searchParams.delete('__sl_verify');
    event.respondWith(
      caches.open(SHEET_MUSIC_CACHE)
        .then((cache) => cache.match(url.href))
        .then((response) => response || Response.error())
    );
    return;
  }

  // After a restart the app may request low-res first. Prefer the prepared
  // high-res scan for that page, even when a low-res image is already stored.
  if (event.request.destination === 'image' &&
      (url.origin !== self.location.origin || url.pathname.includes('/low/'))) {
    event.respondWith((async () => {
      let cache;
      try {
        cache = await caches.open(SHEET_MUSIC_CACHE);
        if (url.pathname.includes('/low/')) {
          const high = await cache.match(url.href.replace('/low/', '/high/'));
          if (high) return high;
        }
        const cached = await cache.match(event.request);
        if (cached) return cached;
      } catch (_) {
        // Storage can be blocked. Still allow online viewing.
      }
      const response = await fetch(event.request);
      // Opaque pages are stored explicitly by Prepare for Offline, where
      // their contents are checked by the image decoder before reporting.
      if (cache && response.ok) {
        try { await cache.put(event.request, response.clone()); } catch (_) {}
      }
      return response;
    })());
    return;
  }

  // Strategy B1: Network-first for public content pages so updates surface promptly
  const NETWORK_FIRST_PAGES = ['/changelog.html', '/guide.html',
    '/praise-for-the-lord-song-index.html',
    '/songs-of-faith-and-praise-song-index.html',
    '/hymns-for-worship-song-index.html',
    '/sacred-selections-song-index.html',
    '/psalms-hymns-and-spiritual-songs-song-index.html',
    '/songs-of-the-church-song-index.html'];
  if (url.origin === self.location.origin && NETWORK_FIRST_PAGES.includes(url.pathname)) {
    event.respondWith(
      fetch(event.request)
        .then((networkResponse) => {
          if (networkResponse.ok) {
            const copy = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
          return networkResponse;
        })
        .catch(() => caches.match(event.request))
    );
    return;
  }

  // Strategy B2: Cache-first for local app files & JSON data
  if (url.origin === self.location.origin) {
    event.respondWith((async () => {
      const cached = await caches.match(event.request);
      if (cached) return cached;
      const response = await fetch(event.request);
      // A retry can recover the optional lyrics file after a failed install download.
      if (response.ok && url.href === new URL('./pd_lyrics.json', self.registration.scope).href) {
        try {
          const core = await caches.open(CACHE_NAME);
          await core.put(event.request, response.clone());
        } catch (_) { /* Still serve the response if storage is full. */ }
      }
      return response;
    })());
  }
});
