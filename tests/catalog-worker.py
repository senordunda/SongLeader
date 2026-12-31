"""Real worker + cold offline restarts. Run with python tests/catalog-worker.py.

Uses Playwright Chromium (or CHROME), temporary profiles and synthetic catalogs.
The loopback server shuts down for offline checks, including worker fetches.
"""
import json
import mimetypes
import os
import re
import tempfile
import unittest
from collections import Counter
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import urlsplit

from playwright.sync_api import Error, expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
SS = 'ss_hymns.json'


class LocalApp(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_GET(self):
        name = urlsplit(self.path).path.lstrip('/') or 'index.html'
        mode = self.server.mode if name == SS else 'good'
        if name.endswith('_hymns.json'):
            self.server.hits[name] += 1
            book = name.split('_')[0]
            prefix = '' if book == 'pftl' else book + ':'
            rows = [dict(id=prefix + str(i), number=i, number_str=str(i), title=f'Test {i}')
                    for i in (1, 2)]
            if mode == 'wrong':
                rows[-1]['id'] = 'pftl:2'
            if mode == 'duplicate':
                rows[1] = rows[0]
            data = b'{' if mode == 'malformed' else json.dumps(rows).encode()
        elif name == 'seed':
            data = b'<!doctype html><title>Fixture</title>'
        elif name in ('vendor/soundfont-player.min.js', 'manifest.json', 'icon-192.png', 'icon-512.png'):
            data = (ROOT / name).read_bytes()
        elif name in ('pd_lyrics.json', 'pd_midi_index.json'):
            data = b'{}'
        elif re.fullmatch(r'[a-z0-9_-]+\.js|index\.html|styles\.css', name) and (ROOT / name).is_file():
            data = (ROOT / name).read_bytes()
        else:
            return self.send_error(404)
        mime = mimetypes.guess_type(name)[0] or 'text/html'
        # Served with HTTP 200, as happens when a host has mixed versions
        # or returns an authentication page instead of an asset.
        fault = self.server.shell_fault
        if fault == 'bootstrap' and name == 'sw.js':
            data = b"self.onactivate = e => e.waitUntil(self.clients.claim());"
        elif fault == 'old-entry' and self.path == '/index.html':
            data = re.sub(rb'app\.js\?v=\d+', b'app.js?v=63', data)
        elif fault == 'old-script' and name == 'app.js':
            data = re.sub(rb'Song Leader build \d+', b'Song Leader build 63', data)
        elif fault == 'wrong-type' and name == 'styles.css':
            mime = 'text/html'
        elif fault == 'sign-in' and self.path == '/':
            data = b'<!doctype html><title>Please sign in</title>'
        elif fault == 'bad-manifest' and name == 'manifest.json':
            data = b'{"start_url":"/elsewhere","scope":"./"}'
        self.send_response(503 if mode == 'unavailable' else 200)
        self.send_header('Content-Type', mime)
        self.send_header('Content-Length', str(len(data)))
        self.send_header('Cache-Control', 'no-store')
        if mode == 'blocked':
            self.send_header('Vary', '*')  # Cache.put must reject this otherwise valid response.
        self.end_headers()
        self.wfile.write(data)


class WorkerRecovery(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.pw = sync_playwright().start()
        cls.addClassCleanup(cls.pw.stop)

    def setUp(self):
        profile = tempfile.TemporaryDirectory()
        self.addCleanup(profile.cleanup)
        self.profile = profile.name
        self.server = None
        self.port = 0
        self.hits = Counter()
        self.errors = []
        self.addCleanup(self.stop)
        self.start()
        self.open_browser()
        self.page.goto(self.origin + 'seed')
        self.page.evaluate("""async () => {
          await (await caches.open('unrelated-test')).put('ss_hymns.json', new Response('other'));
          await (await caches.open('songleader-sheets-v1')).put('sheet', new Response('scan'));
          await caches.open('songleader-core-v63');
        }""")

    def start(self):
        self.server = ThreadingHTTPServer(('127.0.0.1', self.port), LocalApp)
        self.server.mode = 'good'
        self.server.shell_fault = None
        self.server.hits = self.hits
        self.port = self.server.server_port
        self.origin = f'http://127.0.0.1:{self.port}/'
        Thread(target=self.server.serve_forever, args=(0.05,), daemon=True).start()

    def stop(self):
        if self.server:
            self.server.shutdown()
            self.server.server_close()
            self.server = None

    def open_browser(self, offline=False):
        self.ctx = self.pw.chromium.launch_persistent_context(
            self.profile, executable_path=os.getenv('CHROME') or None, offline=offline,
            args=['--disable-background-networking', '--disable-sync',
                  '--host-resolver-rules=MAP * ~NOTFOUND,EXCLUDE 127.0.0.1',
                  '--proxy-server=http://127.0.0.1:9', '--proxy-bypass-list=127.0.0.1'])
        self.addCleanup(self.ctx.close)
        self.ctx.set_default_timeout(10000)
        self.page = self.ctx.pages[0]
        self.page.on('pageerror', lambda error: self.errors.append(str(error)))
        self.rows = self.page.locator('.hymn-row')
        self.retry = self.page.get_by_role('button', name='Retry SS, Sacred Selections')

    def install(self):
        self.page.goto(self.origin)
        self.page.wait_for_function('navigator.serviceWorker.controller?.state === "activated"')
        names = self.page.evaluate('caches.keys()')
        self.assertIn('unrelated-test', names)
        self.assertIn('songleader-sheets-v1', names)
        self.assertNotIn('songleader-core-v63', names)
        self.core, = [name for name in names if name.startswith('songleader-core-v')]
        self.page.click('button[data-book="ss"]')
        self.page.click('#onboardingStartBtn')

    def cached(self, name=SS):
        return self.page.evaluate("""async ([cache, file]) => {
          const copy = await (await caches.open(cache)).match(file);
          return copy ? copy.text() : null;
        }""", [self.core, name])

    def recovery(self, damage):
        self.install()
        expect(self.rows).to_have_count(2)
        expected = self.cached()
        healthy = self.cached('pftl_hymns.json')
        self.rows.first.click()
        self.page.click('#detailFavBtn')
        expect(self.page.locator('#detailFavBtn')).to_have_attribute('aria-pressed', 'true')
        self.page.click('.nav-item[data-tab=setlists]')
        self.page.click('#newSetlistBtn')
        self.page.click('#addSongToSetlistBtn')
        self.page.click('#pickSongFromAddBtn')
        self.page.fill('#songPickerInput', '1')
        self.page.locator('#songPickerResults button').first.click()
        expect(self.page.locator('.setlist-song-num')).to_have_text('#1')

        self.page.evaluate("""async ([cache, file, bad]) => {
          const c = await caches.open(cache);
          if (bad === null) await c.delete(file);
          else await c.put(file, new Response(bad));
        }""", [self.core, SS, damage])
        self.stop()
        self.ctx.set_offline(True)
        self.page.reload()
        expect(self.retry).to_be_visible()
        expect(self.rows).to_have_count(0)
        self.start()
        self.ctx.set_offline(False)
        counts = self.hits.copy()
        for mode in ['wrong', 'duplicate', 'malformed', 'unavailable', 'good']:
            self.server.mode = mode
            self.retry.evaluate('b => { window.oldRetry = b; }')
            self.retry.click()
            self.page.wait_for_function('!window.oldRetry.isConnected')
            counts[SS] += 1
            if mode != 'good':
                expect(self.retry).to_be_visible()
                expect(self.rows).to_have_count(0)
                self.assertEqual(self.cached(), damage)
            else:
                expect(self.rows).to_have_count(2)
                expect(self.retry).to_be_hidden()
                self.assertEqual(self.cached(), expected)
            self.assertEqual(self.hits, counts)
        self.assertEqual(self.cached('pftl_hymns.json'), healthy)
        self.page.reload()
        expect(self.rows).to_have_count(2)
        self.assertEqual(self.hits, counts)
        self.ctx.close()

        self.stop()
        self.open_browser(offline=True)
        self.assertTrue(self.page.goto(self.origin).from_service_worker)
        # Browser-imposed cache modes must not look like explicit repairs.
        self.assertEqual(self.page.evaluate("""async () =>
            (await (await fetch('ss_hymns.json',{cache:'reload'})).json()).length"""), 2)
        expect(self.rows).to_have_count(2)
        self.rows.first.click()
        expect(self.page.locator('#detailFavBtn')).to_have_attribute('aria-pressed', 'true')
        self.page.click('.nav-item[data-tab=setlists]')
        self.page.click('.setlist-card')
        expect(self.page.locator('.setlist-song-num')).to_have_text('#1')
        self.assertEqual(self.errors, [])

    def test_missing(self):
        self.recovery(None)

    def test_corrupt(self):
        self.recovery('[]')

    def test_inconsistent_shell_rejected_then_retry(self):
        # Keep the same registration throughout. A clean retry must not
        # require clearing site data or changing the new worker's bytes.
        self.server.shell_fault = 'bootstrap'
        self.page.evaluate("navigator.serviceWorker.register('./sw.js').then(() => true)")
        self.page.wait_for_function('navigator.serviceWorker.controller?.state === "activated"')
        for fault in ('old-entry', 'old-script', 'sign-in', 'wrong-type', 'bad-manifest', None):
            self.server.shell_fault = fault
            result = self.page.evaluate("""async () => {
                const reg = await navigator.serviceWorker.ready;
                return new Promise((resolve, reject) => {
                    const timer = setTimeout(() => reject(Error('No update result')), 15000);
                    reg.addEventListener('updatefound', () => {
                        const worker = reg.installing;
                        worker.addEventListener('statechange', () => {
                            if (['activated','redundant'].includes(worker.state)) {
                                clearTimeout(timer);
                                resolve(worker.state);
                            }
                        });
                    }, { once: true });
                    reg.update().catch(reject);
                });
            }""")
            self.assertEqual(result, 'redundant' if fault else 'activated', fault)
            names = self.page.evaluate('caches.keys()')
            cores = [name for name in names if name.startswith('songleader-core-v')]
            self.assertEqual(len(cores), 1, fault)
            self.assertEqual(cores[0] == 'songleader-core-v63', bool(fault), fault)
        self.ctx.close()
        self.stop()
        self.open_browser(offline=True)
        self.assertTrue(self.page.goto(self.origin + 'index.html').from_service_worker)
        self.page.click('button[data-book="ss"]')
        self.page.click('#onboardingStartBtn')
        expect(self.rows).to_have_count(2)

    def test_tracked_entry_offline(self):
        self.install()
        self.ctx.close()
        self.stop()
        self.open_browser(offline=True)
        for path in ('?utm_source=a&utm_medium=b', 'index.html?fbclid=sample'):
            self.assertTrue(self.page.goto(self.origin + path).from_service_worker)
            expect(self.rows).to_have_count(2)
            self.assertEqual(self.page.url, self.origin + path)
        # No query stripping on subresource requests, even for a page URL.
        self.assertFalse(self.page.evaluate("fetch('./?utm_source=a').then(() => true, () => false)"))
        for path in ('?utm_source=a&code=sample', 'index.html?other=x',
                     'app.js?utm_source=a', 'elsewhere?utm_source=a'):
            with self.assertRaises(Error, msg=path):
                self.page.goto(self.origin + path)

    def test_partial_first_install_and_storage_denied(self):
        self.server.mode = 'wrong'
        self.install()
        expect(self.retry).to_be_visible()
        self.assertIsNone(self.cached())
        self.assertTrue(self.cached('pftl_hymns.json'))
        self.server.mode = 'blocked'
        self.retry.click()
        expect(self.rows).to_have_count(2)
        expect(self.page.locator('#appToast')).to_contain_text("couldn't be saved offline")
        self.assertIsNone(self.cached())
        self.server.mode = 'good'
        self.page.reload()
        expect(self.rows).to_have_count(2)
        self.assertEqual(len(json.loads(self.cached())), 2)
        self.assertEqual(self.errors, [])


if __name__ == '__main__':
    unittest.main(verbosity=2)
