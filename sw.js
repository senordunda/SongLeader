const CACHE_NAME = 'songleader-core-v72';
const SHEET_MUSIC_CACHE = 'songleader-sheets-v1';

const BUILD = CACHE_NAME.split('-v').pop();
const PREVIEW = self.location.origin === 'https://deploy-preview-46--songleader-z8gz.netlify.app';
const MANIFEST = PREVIEW ? './manifest-review.json' : './manifest.json';
const ENTRIES = ['./', './index.html'];
const STYLE = `styles.css?v=${BUILD}`;
const TARGET = `./cloud-target.js?v=${BUILD}`;
const SCRIPTS = [
  'vendor/soundfont-player.min.js',
  ...['library-store', 'library-merge', 'backup-size', 'cloud-plan', 'app', 'cloud-sync']
    .map(name => `${name}.js?v=${BUILD}`),
];
const CORE_ASSETS = [
  ...ENTRIES,
  STYLE,
  ...SCRIPTS,
  TARGET,
  MANIFEST,
  './icon-192.png',
  './icon-512.png',
  './hfw_hymns.json',
  './pftl_hymns.json',
  './phss_hymns.json',
  './sfp_hymns.json',
  './sotc_hymns.json',
  './ss_hymns.json',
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
  if (response.status !== 200) throw new Error('http-' + response.status);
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

// A successful HTTP status can still be a stale page or a login interstitial.
// Workers have no DOMParser. Match this app's static entry tags in load order.
function validEntry(html) {
  const scripts = [...html.matchAll(/<script\b[^>]*?\ssrc="([^"]*)"/gi)].map(m => m[1]);
  return scripts.length === SCRIPTS.length && scripts.every((src, i) => src === SCRIPTS[i])
    && html.includes(`<link rel="stylesheet" href="${STYLE}"`)
    && html.includes('<link rel="manifest" href="./manifest.json"')
    && (!PREVIEW || html.includes(`manifest.href = "${MANIFEST}"`))
    && !/<base\b/i.test(html) && /<\/html>\s*$/i.test(html);
}

// The team preview can insert a toolbar just inside head or body. Cache only
// the checked-in document, never the overlay. A stale core, access challenge,
// or modification inside either marked block still fails the entire upgrade.
const PREVIEW_SHA256 = 'c433adbe5835a35ab699d3f5d8fc0cbe85aa8075ed2323456e71fc91aaf2de61';

async function previewEntry(html) {
  function block(name) {
    const start = '<!-- sl-' + name + '-start -->';
    const end = '<!-- sl-' + name + '-end -->';
    const a = html.indexOf(start);
    const b = html.indexOf(end);
    if (a === -1 || b < a || a !== html.lastIndexOf(start) || b !== html.lastIndexOf(end)) {
      throw Error('entry-markers');
    }
    return html.slice(a, b + end.length);
  }
  const clean = ['<!DOCTYPE html>', '<html lang="en">', '<head>', block('head'),
    '</head>', '<body>', block('body'), '</body>', '</html>', ''].join('\n');
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(clean));
  const hex = Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, '0')).join('');
  if (hex !== PREVIEW_SHA256) throw Error('entry-changed');
  return clean;
}

// Only the dedicated preview page receives install diagnostics. Send fixed
// asset names and short status codes, never document text, URLs or exceptions.
async function reportInstall(code, asset = '') {
  if (!PREVIEW) return;
  try {
    const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of clients) {
      if (/^\/update-check(?:\.html)?\/?$/.test(new URL(client.url).pathname)) {
        client.postMessage({ type: 'sl-install', build: BUILD, code, asset });
      }
    }
  } catch (_) { /* Diagnostics cannot prevent activation. */ }
}

async function checkedAsset(name, action) {
  try {
    return await action();
  } catch (err) {
    const allowed = /^(?:http-\d{3}|entry-changed|entry-markers|wrong-type|redirect|invalid|cache-write)$/;
    const code = err?.name === 'QuotaExceededError' ? 'storage-full' :
      allowed.test(err?.message) ? err.message : 'download-or-storage';
    await reportInstall(code, name);
    throw err;
  }
}

async function downloadShellAsset(path) {
  const url = new URL(path, self.registration.scope);
  const response = await fetch(url, { cache: 'reload', mode: 'same-origin' });
  const mime = response.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase();
  const entry = ENTRIES.includes(path);
  const invalid = (code = 'invalid') => { throw new Error(code); };
  if (response.status !== 200) invalid('http-' + response.status);
  if (response.url !== url.href &&
      !(entry && ENTRIES.some(p => new URL(p, self.registration.scope).href === response.url))) invalid('redirect');
  if (entry) {
    if (mime !== 'text/html') invalid('wrong-type');
    const original = await response.clone().text();
    if (PREVIEW) {
      const clean = await previewEntry(original.replace(/\r\n/g, '\n'));
      if (!validEntry(clean)) invalid();
      const headers = new Headers(response.headers);
      for (const key of ['Content-Encoding', 'Content-Length', 'ETag', 'Content-MD5', 'Digest']) {
        headers.delete(key);
      }
      headers.set('Content-Type', 'text/html; charset=utf-8');
      return [url.href, new Response(clean, { headers })];
    }
    if (!validEntry(original)) invalid();
  } else if (path === MANIFEST) {
    if (!['application/json', 'application/manifest+json'].includes(mime)) invalid('wrong-type');
    const manifest = await response.clone().json();
    if (manifest.start_url !== (PREVIEW ? '/' : './index.html') || manifest.scope !== './') invalid();
  } else if (path === STYLE) {
    if (mime !== 'text/css') invalid('wrong-type');
  } else if (path.endsWith('.png')) {
    if (mime !== 'image/png') invalid('wrong-type');
  } else {
    if (!['application/javascript', 'text/javascript'].includes(mime)) invalid('wrong-type');
    const js = await response.clone().text();
    if (!js.trim() || /^\s*</.test(js)) invalid();
    // Check the bodies of the version-sensitive modules too. A CDN can return
    // yesterday's script even when the request has the correct version query.
    if (/^(app|library-store|cloud-plan)\.js\?/.test(path)
        && js.split(/\r?\n/, 1)[0] !== `// Song Leader build ${BUILD}`) invalid();
    if (path.startsWith('cloud-sync.js?') && !js.includes(`from "${TARGET}"`)) invalid();
  }
  // Some hosts canonicalize /index.html to /. Don't replay a redirect for
  // an offline navigation that requires a non-redirected response.
  const copy = response.redirected ? new Response(response.body, { headers: response.headers }) : response;
  return [url.href, copy];
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    await reportInstall('checking');
    const assets = await Promise.all(SHELL.map(path =>
      checkedAsset(path, () => downloadShellAsset(path))));
    const existed = await caches.has(CACHE_NAME);
    const cache = await checkedAsset('core', () => caches.open(CACHE_NAME));
    await reportInstall('saving');
    try {
      await Promise.all([
        ...assets.map(([url, response], i) => checkedAsset(SHELL[i], async () => {
          try { await cache.put(url, response); }
          catch (error) {
            if (error.name === 'QuotaExceededError') throw error;
            throw Error('cache-write');
          }
        })),
        ...Array.from(BOOKS.keys(), async url => {
          try {
            await checkedAsset(new URL(url).pathname, () => fetchBook(url, cache, true));
          } catch (error) {
            // Keep a working older release. On first install allow book retry.
            if (self.registration.active) throw error;
          }
        }),
        cache.add('./pd_lyrics.json').catch(() => {}),
      ]);
    } catch (error) {
      if (!existed) await caches.delete(CACHE_NAME);
      throw error;
    }
    await reportInstall('activating');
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

  // Treat only known campaign-only navigations as the matching entry.
  // Keep the visible URL. Never drop authentication, asset or unknown queries.
  if (event.request.mode === 'navigate' && url.origin === self.location.origin && url.search &&
      [...url.searchParams.keys()].every(k =>
        /^(utm_(source|medium|campaign|content|term|id)|fbclid|gclid)$/.test(k))) {
    const entry = ENTRIES.find(p => new URL(p, self.registration.scope).pathname === url.pathname);
    if (entry) {
      const key = new URL(entry, self.registration.scope).href;
      event.respondWith(caches.match(key, { cacheName: CACHE_NAME })
        .then(cached => cached || fetch(event.request)));
      return;
    }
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
