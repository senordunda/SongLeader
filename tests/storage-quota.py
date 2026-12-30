"""Exercise real Chromium localStorage limits on standalone copies of the app.

Run python tests/storage-quota.py with Playwright and Chromium or set CHROME.
The cloud-sync.py fixture isolates every request and simulates two identities
and the server. Local storage, FileReader, application code and downloads are
real. Service worker caching and physical device storage are separate checks.
"""
from contextlib import contextmanager
import importlib.util
import json
from pathlib import Path
import unittest


spec = importlib.util.spec_from_file_location('sync_fixture', Path(__file__).with_name('cloud-sync.py'))
fixture = importlib.util.module_from_spec(spec)
spec.loader.exec_module(fixture)
PAYLOAD = fixture.PAYLOAD
READY = fixture.READY
OLD = {'favorites': ['12'], 'notes': {'12': 'old'}}
RESTORE = {'favorites': ['15'], 'notes': {'12': 'synthetic' * 2000},
           'uiLanguage': 'es', 'darkMode': True}


def exhaust_storage(page, reserve=0):
    """Fill a disposable profile with small chunks until native writes fail."""
    page.context.set_offline(True)
    page.evaluate("""reserve => {
        window.disconnected = true;
        if (navigator.onLine) throw Error('Browser is still online');
        localStorage.setItem('quota-test-space', 'x'.repeat(reserve));
        let index = 0;
        for (const size of [262144, 16384, 1024, 64, 1]) {
            while (index < 160) {
                try {
                    localStorage.setItem('quota-test-' + index, 'x'.repeat(size));
                    index++;
                } catch (e) {
                    if (e.name !== 'QuotaExceededError') throw e;
                    break;
                }
            }
            if (index >= 160) throw Error('Did not encounter the expected Chromium quota');
        }
        localStorage.removeItem('quota-test-space');
    }""", reserve)


def free_storage(page):
    page.evaluate("""() => {
        for (const key of Object.keys(localStorage))
            if (key.startsWith('quota-test-')) localStorage.removeItem(key);
    }""")


def disk_snapshot(page):
    return page.evaluate("""() => Object.fromEntries(Object.entries(localStorage)
        .filter(([key]) => !key.startsWith('quota-test-')))""")


def restore(page, payload):
    page.set_input_files('#importBackupInput', {
        'name': 'quota-test.json', 'mimeType': 'application/json',
        'buffer': json.dumps({'app': 'pftl-song-leader', 'version': 2, 'data': payload}).encode()
    })
    page.wait_for_function("""() => /Import failed|Backup restored/.test(backupStatusMsg.textContent)""")
    return page.inner_text('#backupStatusMsg')


def export(page):
    with page.expect_download() as result:
        fixture.click(page, 'exportBackupBtn')
    return json.loads(result.value.path().read_text())['data']


class StorageQuota(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        fixture.CloudTests.setUpClass()

    @classmethod
    def tearDownClass(cls):
        fixture.CloudTests.tearDownClass()

    @contextmanager
    def profile(self, signed_in=True):
        test = fixture.CloudTests()
        test.setUp()
        try:
            if signed_in:
                test.seed(**OLD)
                page = test.device()
            else:
                page = test.device(uid='', guest={'pftl_favorites_v1': '["12"]',
                                                  'pftl_notes_v1': '{"12":"old"}'})
            yield test, page
        finally:
            test.tearDown()

    def check_import_failure(self, signed_in):
        with self.profile(signed_in) as (test, page):
            before = page.evaluate(PAYLOAD)
            writes = test.writes.copy()
            exhaust_storage(page, reserve=2048)
            saved = disk_snapshot(page)
            self.assertIn('Import failed', restore(page, RESTORE))
            self.assertEqual(page.evaluate(PAYLOAD), before)
            self.assertEqual(disk_snapshot(page), saved)
            self.assertTrue(page.evaluate('SongLeaderStore.current()'))
            free_storage(page)
            page.context.set_offline(False)
            page.reload()
            page.wait_for_function(READY)
            self.assertEqual(page.evaluate(PAYLOAD), before)
            self.assertEqual(test.writes, writes)
            self.assertIn('Backup restored', restore(page, RESTORE))
            expected = {**before, **RESTORE}
            self.assertEqual(page.evaluate(PAYLOAD), expected)
            if signed_in:
                fixture.sync(page)
                self.assertEqual(test.cloud['A']['data'], expected)
                self.assertEqual(test.writes, writes + ['A'])
            page.reload()
            page.wait_for_function(READY)
            self.assertEqual(page.evaluate(PAYLOAD), expected)

    def test_account_import_is_all_or_nothing_and_retries(self):
        self.check_import_failure(True)

    def test_guest_import_undoes_earlier_writes_and_retries(self):
        self.check_import_failure(False)

    def test_offline_edit_remains_exportable_and_recoverable(self):
        with self.profile() as (test, page):
            before = page.evaluate(PAYLOAD)
            saved = disk_snapshot(page)
            writes = test.writes.copy()
            exhaust_storage(page)
            text = 'Prueba de edición sin conexión. ' * 8
            fixture.note(page, text)
            self.assertTrue(page.is_visible('#libraryWarning'))
            self.assertIn('Export', page.inner_text('#libraryWarning'))
            self.assertFalse(page.evaluate('SongLeaderStore.current()'))
            self.assertEqual(disk_snapshot(page), saved)
            backup = export(page)
            self.assertEqual(backup, {**before, 'notes': {'12': text}})
            free_storage(page)
            page.evaluate('window.disconnected = false')
            page.context.set_offline(False)
            fixture.sync(page)
            self.assertEqual(test.writes, writes)
            page.reload()
            page.wait_for_function(READY)
            self.assertEqual(page.evaluate(PAYLOAD), before)
            self.assertIn('Backup restored', restore(page, backup))
            fixture.sync(page)
            self.assertEqual(test.cloud['A']['data'], backup)
            self.assertEqual(test.writes, writes + ['A'])


if __name__ == '__main__':
    unittest.main(verbosity=2)
