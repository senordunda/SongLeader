"""Catalog recovery regression tests. Run with Python 3.10+ and Playwright.

    python -m pip install playwright
    python -m playwright install chromium
    python tests/catalog-recovery.py

Set CHROME to use an existing Chromium executable. Fresh, signed-out profiles
use only local checkout files. External requests and service workers are blocked.
"""
import json
import mimetypes
import os
import unittest
from collections import Counter
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
ORIGIN = 'http://127.0.0.1:47832'


class CatalogRecovery(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.playwright = sync_playwright().start()
        cls.browser = cls.playwright.chromium.launch(
            executable_path=os.getenv('CHROME') or None,
            args=['--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND'],
        )

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.playwright.stop()

    def setUp(self):
        self.context = self.browser.new_context(
            service_workers='block', viewport={'width': 1280, 'height': 900}
        )
        self.addCleanup(self.context.close)
        self.errors, self.pending = [], []
        self.count, self.responses = Counter(), {}
        self.context.route('**/*', self.route)
        self.page = self.context.new_page()
        self.page.set_default_timeout(7000)
        self.page.on('pageerror', lambda error: self.errors.append(str(error)))
        self.page.goto(ORIGIN + '/')
        self.rows = self.page.locator('.hymn-row')
        self.banner = self.page.locator('#loadErrorBanner')
        self.retry_ss = self.banner.get_by_role('button', name='Retry SS, Sacred Selections')

    def tearDown(self):
        self.assertEqual(self.errors, [])

    def route(self, route):
        request = route.request
        if request.method != 'GET' or not request.url.startswith(ORIGIN + '/'):
            route.abort()
            return
        name = urlsplit(request.url).path.lstrip('/') or 'index.html'
        local = (ROOT / name).resolve()
        if not local.is_relative_to(ROOT) or not local.is_file():
            route.abort()
            return
        if name.endswith('_hymns.json'):
            book = name.removesuffix('_hymns.json')
            self.count[book] += 1
            action = self.responses.get(book)
            if action == 'fail':
                route.fulfill(status=503, body='Unavailable')
                return
            if action == 'delay':
                self.pending.append((route, local))
                return
            if action == 'wrong':
                local = ROOT / 'pftl_hymns.json'
            if action == 'mixed':
                data = json.loads(local.read_bytes())
                data[-1]['id'] = '1'
                route.fulfill(json=data)
                return
        route.fulfill(path=local, content_type=mimetypes.guess_type(name)[0])

    def choose(self, book):
        self.page.click(f'button[data-book="{book}"]')
        self.page.click('#onboardingStartBtn')

    def settings(self):
        self.page.click('.nav-item[data-tab=settings]')
        if not self.page.is_visible('#primaryHymnalSelect'):
            self.page.click('details:has(#primaryHymnalSelect) > summary')

    def browse(self):
        self.page.click('.nav-item[data-tab=hymnal]')

    def test_failed_edition_rejects_mislabeled_responses_before_publishing(self):
        self.responses['ss'] = 'fail'
        self.choose('ss')
        expect(self.retry_ss).to_be_visible()
        expect(self.page.locator('#manualJsonInput')).to_have_count(0)
        for response in ['wrong', 'mixed']:
            self.responses['ss'] = response
            self.retry_ss.click()
            expect(self.retry_ss).to_be_visible()
            expect(self.rows).to_have_count(0)
        self.responses.clear()
        self.retry_ss.click()
        expect(self.rows).to_have_count(669)
        expect(self.banner).to_be_hidden()
        expect(self.rows.first).to_have_attribute('data-id', 'ss:1')
        self.rows.first.click()
        selected = self.page.inner_text('#detailTitle')
        self.page.click('#detailFavBtn')
        self.page.reload()
        self.rows.first.click()
        expect(self.page.locator('#detailTitle')).to_have_text(selected)
        expect(self.page.locator('#detailFavBtn')).to_have_attribute('aria-pressed', 'true')
        self.assertEqual(self.count, {'ss': 5})

    def test_already_selected_edition_fails_then_user_switches(self):
        self.choose('ss')
        self.responses['ss'] = 'fail'
        self.page.reload()
        expect(self.retry_ss).to_be_visible()
        expect(self.rows).to_have_count(0)
        self.settings()
        expect(self.page.locator('#primaryHymnalSelect')).to_have_value('ss')
        self.page.select_option('#primaryHymnalSelect', 'pftl')
        self.browse()
        expect(self.banner).to_be_hidden()
        expect(self.rows).to_have_count(900)
        expect(self.rows.first).to_have_attribute('data-id', '1')

    def test_partial_load_preserves_other_books_and_retries_only_one(self):
        self.choose('pftl')
        self.responses.update(ss='fail', sfp='fail')
        self.settings()
        self.page.check('#multiBookToggle')
        for book in ['ss', 'sfp']:
            self.page.check(f'.multibook-cb[value="{book}"]')
        self.browse()
        expect(self.banner.locator('button')).to_have_count(2)
        expect(self.rows).to_have_count(900)
        attempts = self.count['sfp']
        self.page.select_option('#bookFilterSelect', 'ss')
        expect(self.rows).to_have_count(0)
        self.responses.pop('ss')
        self.retry_ss.click()
        expect(self.rows).to_have_count(669)
        expect(self.page.locator('#bookFilterSelect')).to_have_value('ss')
        expect(self.banner.locator('button')).to_have_count(1)
        self.assertEqual(self.count['sfp'], attempts)
        self.page.select_option('#bookFilterSelect', 'all')
        expect(self.rows).to_have_count(1569)

    def test_older_request_cannot_replace_new_selection(self):
        self.choose('cgsh')
        self.responses['pftl'] = 'delay'
        self.settings()
        with self.page.expect_request('**/pftl_hymns.json'):
            self.page.select_option('#primaryHymnalSelect', 'pftl')
        expect(self.rows).to_have_count(0)
        for book in ['cgsh', 'pftl', 'ss']:
            self.page.select_option('#primaryHymnalSelect', book)
        self.browse()
        expect(self.rows).to_have_count(669)
        self.assertEqual(len(self.pending), 1)
        route, local = self.pending[0]
        with self.page.expect_event('requestfinished', predicate=lambda req: req.url.endswith('/pftl_hymns.json')):
            route.fulfill(path=local, content_type='application/json')
        self.page.evaluate('new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))')
        expect(self.rows).to_have_count(669)
        expect(self.rows.first).to_have_attribute('data-id', 'ss:1')
        expect(self.page.locator('#brandTitle')).to_have_text('Sacred Selections')
        expect(self.banner).to_be_hidden()

    def test_delayed_good_response_after_fast_failure_and_secondary_retry(self):
        self.choose('pftl')
        self.settings()
        self.page.check('#multiBookToggle')
        self.page.check('.multibook-cb[value="ss"]')
        self.responses.update(ss='fail', pftl='delay')
        self.page.reload()
        expect(self.retry_ss).to_be_visible()
        expect(self.rows).to_have_count(0)
        route, local = self.pending.pop()
        route.fulfill(path=local, content_type='application/json')
        expect(self.rows).to_have_count(900)
        expect(self.retry_ss).to_be_visible()
        self.rows.first.click()
        self.responses.clear()
        self.page.locator('#detailAlsoIn button').filter(has_text='SS #103').click()
        expect(self.banner).to_be_hidden()
        expect(self.rows).to_have_count(1569)
        expect(self.page.locator('#detailNumber')).to_have_text('#103')
        expect(self.page.locator('#detailBookBadge')).to_have_text('SS')

    def test_many_failures_fit_on_narrow_screens(self):
        self.choose('pftl')
        self.settings()
        self.page.check('#multiBookToggle')
        for box in self.page.locator('.multibook-cb').all():
            box.check()
        expect(self.rows).to_have_count(7373)
        self.responses.update({book: 'fail' for book in self.count})
        self.page.set_viewport_size({'width': 320, 'height': 568})
        self.page.reload()
        expect(self.banner.locator('button')).to_have_count(9)
        self.assertTrue(self.banner.evaluate('el => el.scrollHeight > el.clientHeight'))
        self.responses.clear()
        self.retry_ss.click()
        expect(self.rows).to_have_count(669)
        expect(self.banner.locator('button')).to_have_count(8)
        expect(self.rows.first).to_be_in_viewport()

    def test_unavailable_saved_songs_recover_without_enabling_the_book(self):
        self.choose('ss')
        self.page.click('.nav-item[data-tab=setlists]')
        self.page.click('#newSetlistBtn')
        self.page.click('#addSongToSetlistBtn')
        self.page.click('#pickSongFromAddBtn')
        self.page.fill('#songPickerInput', '1')
        self.page.locator('#songPickerResults button').first.click()
        self.page.click('#logSetlistSungBtn')
        self.page.click('#saveFinishServiceBtn')
        self.settings()
        self.page.select_option('#primaryHymnalSelect', 'pftl')
        expect(self.rows).to_have_count(900)
        self.responses['ss'] = 'fail'
        self.page.reload()
        expect(self.retry_ss).to_be_visible()
        expect(self.banner).to_contain_text('Saved songs')
        expect(self.rows).to_have_count(900)
        self.responses.clear()
        self.retry_ss.click()
        expect(self.banner).to_be_hidden()
        expect(self.rows).to_have_count(900)
        expect(self.page.locator('#brandTitle')).to_have_text('Praise for the Lord')
        self.page.click('.nav-item[data-tab=history]')
        expect(self.page.locator('.history-entry-num')).to_have_text('SS #1')
        self.page.click('.nav-item[data-tab=setlists]')
        self.page.click('.setlist-card')
        expect(self.page.locator('.setlist-song-num')).to_have_text('SS #1')


if __name__ == '__main__':
    unittest.main(verbosity=2)
