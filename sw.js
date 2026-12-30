const CACHE_NAME = 'songleader-core-v66';
const SHEET_MUSIC_CACHE = 'songleader-sheets-v1';

// 1. Add the exact relative paths to all your JSON data files here
const CORE_ASSETS = [
  './',
  './index.html',
  './styles.css?v=66',
  './library-store.js?v=66',
  './library-merge.js?v=66',
  './backup-size.js?v=66',
  './cloud-plan.js?v=66',
  './cloud-target.js?v=66',
  './app.js?v=66',
  self.location.origin === 'https://deploy-preview-46--songleader-z8gz.netlify.app' ? './manifest-review.json' : './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './hfw_hymns.json',
  './pftl_hymns.json',
  './phss_hymns.json',
  './sfp_hymns.json',
  './sotc_hymns.json',
  './ss_hymns.json',
  './cloud-sync.js?v=66',
  './cgsh_hymns.json',
  './sc21_hymns.json',
  './sfwp_hymns.json',
];

// Match only known editions in this scope. A retry replaces the canonical
// entry in this worker's own cache, never a lookalike in another app/cache.
const BOOKS = new Map();
const SHELL = CORE_ASSETS.filter(path => {
  const match = /^\.\/([a-z0-9]+)_hymns\.json$/.exec(path);
  if (!match) return true;
  BOOKS.set(new URL(path, self.registration.scope).href, match[1]);
  return false;
});

// The worker can install without a page. Check edition identity here before
// persisting, and independently in loadBook before publishing to the UI.
async function fetchBook(url, cache, installing = false) {
  const response = await fetch(url, { cache: 'reload', mode: 'same-origin' });
  if (response.status !== 200) throw new Error(`Hymnal request failed: ${response.status}`);
  const rows = await response.clone().json();
  const book = BOOKS.get(url);
  if (!Array.isArray(rows) || !rows.length) throw new Error(`Empty hymnal: ${book}`);
  const seen = new Set();
  for (const row of rows) {
    const number = row?.number_str;
    const expected = book === 'pftl' ? number : `${book}:${number}`;
    if (typeof number !== 'string' || !number.trim() || number.includes(':') ||
        row.id !== expected || seen.has(expected)) {
      throw new Error(`Invalid hymn ID in ${book}`);
    }
    seen.add(expected);
  }
  try {
    await cache.put(url, installing ? response : response.clone());
  } catch (error) {
    if (installing) throw error;
    // A full or blocked cache should not stop a service while online.
    const headers = new Headers(response.headers);
    headers.set('X-SongLeader-Offline', 'unavailable');
    return new Response(response.body, { headers });
  }
  return response;
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await Promise.all([
      cache.addAll(SHELL),
      ...Array.from(BOOKS.keys(), async url => {
        try {
          await fetchBook(url, cache, true);
        } catch (error) {
          // Don't displace an older working offline release with a partial
          // update. On first install, keep the other books and allow Retry.
          if (self.registration.active) throw error;
        }
      }),
      // Keep lyric search available offline without making it a requirement for installation.
      cache.add('./pd_lyrics.json').catch(() => {}),
    ]);
    await self.skipWaiting();
  })());
});

// Activate: Clean up outdated core caches when you bump CACHE_NAME
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => /^songleader-core-v\d+$/.test(key) && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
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

  if (BOOKS.has(url.href)) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME).catch(() => null);
      // Browsers can set 'reload' even on a normal offline launch. Only
      // bypass the edition when the app explicitly requests a repair.
      if (cache && event.request.headers.get('X-SongLeader-Refresh') !== '1') {
        const copy = await cache.match(url.href).catch(() => null);
        if (copy) return copy;
      }
      return fetchBook(url.href, cache);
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
        .catch(() => caches.match(event.request, { cacheName: CACHE_NAME }))
    );
    return;
  }

  // Strategy B2: Cache-first for local app files & JSON data
  if (url.origin === self.location.origin) {
    event.respondWith((async () => {
      const cached = await caches.match(event.request, { cacheName: CACHE_NAME });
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

// The page decides when to refresh so an update never interrupts a service.
self.addEventListener('message', event => {
  if (event.data?.type === 'songleader-build') {
    event.source?.postMessage({ type: 'songleader-build', version: CACHE_NAME.split('-v').pop() });
  }
});
