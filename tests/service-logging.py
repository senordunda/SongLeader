"""Run python tests/service-logging.py with Chromium. Uses only disposable profiles."""
import importlib.util
import json
from pathlib import Path
import unittest


spec = importlib.util.spec_from_file_location('quota', Path(__file__).with_name('storage-quota.py'))
quota = importlib.util.module_from_spec(spec)
spec.loader.exec_module(quota)
app = quota.fixture

SERVICE = {'id': 'practice', 'date': '2026-12-30', 'name': 'Practice',
           'loggedAt': None, 'notes': '', 'items': [
               {'hymnId': '778', 'slot': 'Opening', 'cue': ''},
               {'hymnId': '501', 'slot': 'Closing', 'cue': ''}]}


class ServiceLogging(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        app.CloudTests.setUpClass()

    @classmethod
    def tearDownClass(cls):
        app.CloudTests.tearDownClass()

    def setUp(self):
        self.server = app.CloudTests()
        self.server.setUp()
        self.addCleanup(self.server.tearDown)

    def exercise(self, signed_in):
        if signed_in:
            self.server.seed(setlists=[SERVICE])
            page = self.server.device()
        else:
            page = self.server.device(uid='', guest={'pftl_setlists_v1': json.dumps([SERVICE])})
        before = page.evaluate(app.PAYLOAD)
        writes = self.server.writes.copy()
        page.locator('[data-tab="setlists"]').click()
        page.locator('.setlist-card[data-setlist-id="practice"]').click()
        if signed_in:
            page.click('#startPodiumBtn')
            page.click('#runnerNextBtn')
            page.click('#runnerNextBtn')
        else:
            page.click('#logSetlistSungBtn')
            page.uncheck('#finishSongList input[value="501"]')

        quota.exhaust_storage(page, reserve=64)
        saved = quota.disk_snapshot(page)
        page.click('#saveFinishServiceBtn')
        self.assertTrue(page.is_visible('#finishServiceModal'))
        self.assertTrue(page.is_visible('#finishServiceWarning'))
        self.assertIn('storage', page.inner_text('#finishServiceWarning'))
        self.assertNotIn('Logged', page.inner_text('#setlistStatusMsg'))
        self.assertEqual(page.evaluate(app.PAYLOAD), before)
        self.assertEqual(quota.disk_snapshot(page), saved)
        self.assertEqual(self.server.writes, writes)
        self.assertTrue(page.evaluate('SongLeaderCloudBridge.inService()'))
        if signed_in:
            self.assertIn('2 of 2', page.inner_text('#runnerPosLabel'))

        # Retry in the same dialog while still offline. Keep the original selection.
        quota.free_storage(page)
        page.click('#saveFinishServiceBtn')
        self.assertFalse(page.is_visible('#finishServiceModal'))
        self.assertFalse(page.evaluate('SongLeaderCloudBridge.inService()'))
        after = page.evaluate(app.PAYLOAD)
        songs = ['501', '778'] if signed_in else ['778']
        self.assertEqual(sorted(row['hymnId'] for row in after['history']), songs)
        self.assertTrue(after['setlists'][0]['loggedAt'])
        self.assertEqual(after['setlists'][0]['items'], before['setlists'][0]['items'])
        self.assertIn(f'Logged {len(songs)} song', page.inner_text('#setlistStatusMsg'))
        page.evaluate('window.disconnected = false')
        page.context.set_offline(False)
        if signed_in:
            page.wait_for_function("cloudSyncStatus.textContent.includes('Cloud revision 2.')")
            self.assertEqual(self.server.cloud['A']['data'], after)
            self.assertEqual(self.server.writes, writes + ['A'])
        else:
            self.assertEqual(self.server.writes, [])
        page.reload()
        page.wait_for_function(app.READY)
        self.assertEqual(page.evaluate(app.PAYLOAD), after)

    def test_guest_selection_and_rollback(self):
        self.exercise(False)

    def test_account_in_service_and_resync(self):
        self.exercise(True)


if __name__ == '__main__':
    unittest.main(verbosity=2)
