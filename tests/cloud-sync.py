"""Browser tests for profile changes, cloud coordination and failure recovery.

From the checkout, run python tests/cloud-sync.py after installing Playwright
and Chromium (or set CHROME). The app, storage and coordinator run unmodified.
Only the Firebase imports/initializers are replaced by the in-memory fixture.
All network requests are intercepted. See firebase/ for real SDK/rules tests.
"""
import copy
import json
import mimetypes
import os
from pathlib import Path
import unittest
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
SITE = 'http://127.0.0.1:47912/'
SDK = """
const identity = uid => uid ? {uid, email: uid + "@example.invalid"} : null;
const auth = { currentUser: identity(localStorage.fixtureUID) };
const db = {}, provider = {};
window.expireFixtureSession = () => { auth.currentUser = null; };
function onAuthStateChanged(_, cb) {
  window.switchAccount = uid => {
    localStorage.fixtureUID = uid || "";
    auth.currentUser = identity(uid);
    return cb(auth.currentUser);
  };
  cb(auth.currentUser);
}
const signOut = () => window.switchAccount(null);
const signInWithPopup = () => window.switchAccount("A");
const doc = (_, ...parts) => parts.join("/");
class Timestamp {}
const serverTimestamp = () => ({ seconds: 1800000000, nanoseconds: 0 });
async function runTransaction(_, run) {
  const owner = auth.currentUser.uid;
  const reads = {}, changes = [];
  const result = await run({
    async get(ref) {
      if (changes.length) throw Error("Read after write");
      const {raw, denied} = await fixtureGet(owner, ref);
      if (denied) throw Object.assign(Error("Read refused"), {code: "permission-denied"});
      if (raw?.updatedAt?.seconds === 1800000000 && raw.updatedAt.nanoseconds === 0) {
        Object.setPrototypeOf(raw.updatedAt, Timestamp.prototype);
      }
      reads[ref] = raw;
      if (window.pauseRead === true || window.pauseRead === ref) {
        await new Promise(resolve => window.resumeRead = resolve);
      }
      if (window.disconnected) throw Error("Synthetic outage");
      return {exists: () => raw !== null, data: () => raw};
    },
    set(ref, value) { changes.push(["set", ref, value]); },
    delete(ref) { changes.push(["delete", ref]); }
  });
  if (changes.length && window.pauseCommit) {
    await new Promise(resolve => window.resumeCommit = resolve);
  }
  if (changes.length && !(await fixtureCommit(owner, reads, changes))) {
    throw Object.assign(Error("Stale write"), {code: "permission-denied"});
  }
  if (window.pauseAck) await new Promise(resolve => window.resumeAck = resolve);
  return result;
}
"""
CODE = (ROOT / 'cloud-sync.js').read_text().split('// Account session and sync coordinator', 1)[1]
LEGACY = {'version': 2, 'app': 'pftl-song-leader', 'updatedAt': '2040-01-01T00:00:00Z'}
PAYLOAD = 'SongLeaderCloudBridge.getBackupPayload().data'
READY = """() => window.SongLeaderStore && window.switchAccount &&
    document.querySelectorAll('.hymn-row').length > 0 &&
    !cloudSyncNowBtn.disabled &&
    (!cloudSignedOutBox.classList.contains('hidden') ||
     (!cloudSignedInBox.classList.contains('hidden') && !!cloudSyncStatus.textContent))"""


def click(page, name):
    page.evaluate('id => document.getElementById(id).click()', name)


def sync(page, name='cloudSyncNowBtn'):
    click(page, name)
    page.wait_for_function(READY)
    return page.evaluate(PAYLOAD)


def favorite(page, song):
    page.locator('.hymn-row[data-id="' + song + '"]').first.evaluate('el => el.click()')
    click(page, 'detailFavBtn')


def note(page, value):
    page.locator('.hymn-row[data-id="12"]').first.evaluate('el => el.click()')
    page.locator('#songNotesInput').evaluate("""(el, value) => {
        el.value = value;
        el.dispatchEvent(new Event("input", {bubbles: true}));
    }""", value)


class CloudTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.pw = sync_playwright().start()
        cls.browser = cls.pw.chromium.launch(executable_path=os.getenv('CHROME') or None,
            args=['--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND'])

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.pw.stop()

    def setUp(self):
        self.cloud, self.writes, self.errors = {}, [], []
        self.legacy, self.reads, self.denied = {}, [], set()
        self.refusals = 0

    def tearDown(self):
        for context in self.browser.contexts:
            context.close()
        self.assertEqual(self.errors, [])

    def seed(self, uid='A', **data):
        self.legacy[uid] = dict(LEGACY, data=data)

    def read(self, uid, path):
        self.reads.append(path)
        current = f'users/{uid}/backups/v3'
        legacy = f'users/{uid}/backups/main'
        if path not in (current, legacy):
            self.errors.append(f'Unexpected read for {uid}: {path}')
            return {'denied': True}
        if path in self.denied or (uid in self.cloud and (path == legacy or uid in self.legacy)):
            return {'denied': True}
        return {'raw': (self.cloud if path == current else self.legacy).get(uid)}

    def commit(self, uid, reads, changes):
        # Verify both preconditions before changing either document. A competing
        # migration can win after this browser has read both old snapshots.
        current = f'users/{uid}/backups/v3'
        legacy = f'users/{uid}/backups/main'
        expected = {current: self.cloud.get(uid)}
        if uid not in self.cloud:
            expected[legacy] = self.legacy.get(uid)
        if reads != expected:
            return False
        retirement = [['delete', legacy]] if uid in self.legacy else []
        if changes[0][:2] != ['set', current] or changes[1:] != retirement:
            self.errors.append(f'Invalid transaction for {uid}: {[op[:2] for op in changes]}')
            return False
        if self.refusals:
            self.refusals -= 1
            return False
        self.cloud[uid] = changes[0][2]
        self.legacy.pop(uid, None)
        self.writes.append(uid)
        return True

    def device(self, uid='A', guest=None, prompt=False):
        ctx = self.browser.new_context(service_workers='block', viewport={'width': 390, 'height': 844})
        ctx.expose_function('fixtureGet', self.read)
        ctx.expose_function('fixtureCommit', self.commit)
        initial = {'fixtureUID': uid, 'pftl_onboarded_v1': 'true',
                   'songleader_onboarding_seen_v1': '1', **(guest or {})}
        ctx.add_init_script('if (localStorage.fixtureUID === undefined) Object.assign(localStorage, ' +
                            json.dumps(initial) + ');')

        def route(r):
            if not r.request.url.startswith(SITE) or r.request.method != 'GET':
                return r.abort()
            f = (ROOT / (urlsplit(r.request.url).path.strip('/') or 'index.html')).resolve()
            if not f.is_relative_to(ROOT) or not f.is_file():
                return r.abort()
            if f.name == 'cloud-sync.js':
                return r.fulfill(body=SDK + CODE, content_type='text/javascript')
            return r.fulfill(path=f, content_type=mimetypes.guess_type(f)[0])

        ctx.route('**/*', route)
        p = ctx.new_page()
        p.set_default_timeout(6500)
        p.on('pageerror', lambda e: self.errors.append(str(e)))
        p.on('dialog', lambda d: d.accept())
        p.goto(SITE, wait_until='commit')
        p.wait_for_function('() => window.guestLibraryDialog?.open' if prompt else READY)
        return p

    def _warm_reconnect(self, during_service):
        # A fresh synthetic baseline. The revision number is specific to this
        # fixture, independent of the one shown on a physical device.
        favorites = {'12', '15', '18', '21'}
        service = {'id': 'practice', 'date': '2026-12-30', 'name': 'Practice',
                   'notes': '', 'loggedAt': None, 'items': [
                       {'hymnId': '778', 'slot': 'Opening', 'cue': ''},
                       {'hymnId': '501', 'slot': 'Closing', 'cue': ''}]}
        self.seed(favorites=sorted(favorites), setlists=[service])
        phone, other = self.device(), self.device()
        baseline = copy.deepcopy(self.cloud['A'])
        revision = baseline['revision']
        self.assertEqual(baseline['data']['setlists'], [service])
        self.assertEqual(phone.evaluate(PAYLOAD), other.evaluate(PAYLOAD))
        self.writes.clear()

        # Chromium generates the connectivity events. Tie the in-memory
        # transaction fixture's disconnect switch to the browser's state.
        phone.evaluate("""() => {
            Object.defineProperty(window, 'disconnected', {get: () => !navigator.onLine});
            window.networkEvents = [];
            for (const event of ['offline', 'online']) {
                addEventListener(event, () => networkEvents.push(event));
            }
        }""")
        phone.context.set_offline(True)
        phone.wait_for_function("!navigator.onLine && networkEvents[0] === 'offline'")
        favorite(phone, '24')
        phone.wait_for_function("cloudSyncStatus.textContent.includes('Sync incomplete')",
                                timeout=12000)
        self.assertEqual(self.cloud['A'], baseline)
        self.assertEqual(set(phone.evaluate(PAYLOAD)['favorites']), favorites | {'24'})
        self.assertEqual(phone.evaluate('SongLeaderStore.checkpoint().revision'), revision)
        favorite(other, '27')
        self.assertEqual(set(sync(other)['favorites']), favorites | {'27'})
        self.assertEqual(self.cloud['A']['revision'], revision + 1)
        self.assertEqual(self.writes, ['A'])

        if during_service:
            click(phone, 'backToListBtn')
            phone.locator('[data-tab="setlists"]').click()
            phone.locator('.setlist-card[data-setlist-id="practice"]').click()
            phone.locator('#startPodiumBtn').click()
            phone.locator('#runnerNextBtn').click()
            self.assertTrue(phone.evaluate('SongLeaderCloudBridge.inService()'))
            self.assertIn('501', phone.inner_text('#detailNumber'))

        # No phone reload, button click or foreground change to trigger sync.
        phone.context.set_offline(False)
        if during_service:
            phone.wait_for_function("cloudSyncStatus.textContent.includes('after the service')")
            self.assertEqual(self.writes, ['A'])
            self.assertIn('501', phone.inner_text('#detailNumber'))
            self.assertIn('2 of 2', phone.inner_text('#runnerPosLabel'))
            phone.locator('#runnerCloseBtn').click()
        final = revision + 2
        phone.wait_for_function("n => cloudSyncStatus.textContent === 'Up to date. Cloud revision ' + n + '.'",
                                arg=final)
        self.assertEqual(phone.evaluate('networkEvents'), ['offline', 'online'])
        self.assertEqual(self.cloud['A']['revision'], final)
        data = self.cloud['A']['data']
        self.assertEqual(set(data['favorites']), favorites | {'24', '27'})
        self.assertEqual(data['setlists'], [service])
        self.assertEqual(phone.evaluate(PAYLOAD), data)
        self.assertEqual(sync(other), data)
        self.assertEqual(other.evaluate('SongLeaderStore.checkpoint().revision'), final)
        self.assertEqual(sync(phone), data)
        self.assertEqual(self.writes, ['A', 'A'])

    def test_warm_reconnect_merges_both_favorites_without_manual_sync(self):
        self._warm_reconnect(during_service=False)

    def test_warm_reconnect_defers_until_lead_service_exits(self):
        self._warm_reconnect(during_service=True)

    def test_migration_race_rechecks_current_path_before_retrying(self):
        first, second = self.device(), self.device()
        self.seed(favorites=['12'])
        self.reads.clear()
        first.evaluate('window.pauseCommit = true')
        click(first, 'cloudSyncNowBtn')
        first.wait_for_function('!!window.resumeCommit')
        self.assertEqual(self.reads, ['users/A/backups/v3', 'users/A/backups/main'])
        self.assertEqual(sync(second)['favorites'], ['12'])
        winner = copy.deepcopy(self.cloud['A'])
        self.assertEqual(winner['revision'], 1)
        self.assertEqual(self.legacy, {})
        self.reads.clear()
        first.evaluate('window.pauseCommit = false; resumeCommit()')
        first.wait_for_function(READY)
        self.assertEqual(self.reads, ['users/A/backups/v3'])
        self.assertEqual(self.writes, ['A'])
        self.assertEqual(self.cloud['A'], winner)
        self.assertEqual(first.evaluate(PAYLOAD), winner['data'])
        self.assertEqual(first.evaluate('SongLeaderStore.checkpoint().epoch'), winner['epoch'])

    def test_denied_primary_read_does_not_fall_back_to_legacy(self):
        self.seed(favorites=['12'])
        self.denied.add('users/A/backups/v3')
        p = self.device()
        self.assertIn('refused', p.inner_text('#cloudSyncStatus'))
        self.assertEqual(self.reads, ['users/A/backups/v3'])
        self.assertEqual(p.evaluate(PAYLOAD)['favorites'], [])
        self.assertEqual(self.writes, [])
        self.assertEqual(self.legacy['A']['data'], {'favorites': ['12']})
        self.denied.clear()
        self.assertEqual(sync(p)['favorites'], ['12'])
        self.assertEqual(self.legacy, {})
        self.assertEqual(self.writes, ['A'])

    def test_v3_in_main_and_v2_in_v3_block_restore(self):
        self.seed(favorites=['12'])
        self.device().context.close()
        v3 = self.cloud.pop('A')
        self.legacy['A'] = copy.deepcopy(v3)
        self.cloud['B'] = dict(LEGACY, data={'favorites': ['15']})
        self.writes.clear()
        self.reads.clear()
        for uid in ('A', 'B'):
            q = self.device(uid)
            self.assertIn('Unrecognized', q.inner_text('#cloudSyncStatus'))
            self.assertEqual(q.evaluate(PAYLOAD)['favorites'], [])
            self.assertIsNone(q.evaluate('SongLeaderStore.checkpoint()'))
        self.assertEqual(self.reads, ['users/A/backups/v3', 'users/A/backups/main',
                                      'users/B/backups/v3'])
        self.assertEqual(self.writes, [])
        self.assertEqual(self.legacy, {'A': v3})
        self.assertEqual(self.cloud['B']['version'], 2)

    def test_expired_session_during_legacy_read_cannot_retire_source(self):
        p = self.device()
        self.seed(favorites=['12'])
        p.evaluate("window.pauseRead = 'users/A/backups/main'")
        click(p, 'cloudSyncNowBtn')
        p.wait_for_function('!!window.resumeRead')
        p.evaluate('expireFixtureSession(); resumeRead()')
        p.wait_for_function(READY)
        self.assertEqual(self.writes, [])
        self.assertEqual(self.cloud, {})
        self.assertEqual(self.legacy['A']['data'], {'favorites': ['12']})
        self.assertEqual(p.evaluate(PAYLOAD)['favorites'], [])
        self.assertIsNone(p.evaluate('SongLeaderStore.checkpoint()'))

    def test_interrupted_first_migration_keeps_old_copy_until_review(self):
        p = self.device()
        self.seed(favorites=['12'])
        p.evaluate('window.pauseCommit = true')
        click(p, 'cloudSyncNowBtn')
        p.wait_for_function('!!window.resumeCommit')
        self.assertEqual(p.evaluate('SongLeaderStore.checkpoint().paused'), 'interrupted')
        p.reload()
        p.wait_for_function(READY)
        self.assertEqual(self.cloud, {})
        self.assertEqual(self.writes, [])
        self.assertEqual(self.legacy['A']['data'], {'favorites': ['12']})
        self.assertEqual(p.evaluate(PAYLOAD)['favorites'], [])
        self.assertFalse(p.evaluate('cloudReview.classList.contains("hidden")'))
        self.assertEqual(sync(p, 'useRemoteBtn')['favorites'], ['12'])
        self.assertEqual(self.writes, ['A'])
        self.assertEqual(self.legacy, {})

    def test_guest_is_separate_until_explicitly_moved(self):
        p = self.device(guest={'pftl_favorites_v1': '[12]'}, prompt=True)
        self.assertEqual(self.cloud, {})
        p.locator('dialog [value=separate]').click()
        p.wait_for_function(READY)
        self.assertEqual(p.evaluate(PAYLOAD)['favorites'], [])
        self.assertEqual(self.writes, [])
        click(p, 'cloudSignOutBtn')
        p.wait_for_function('() => window.SongLeaderStore?.uid === null && !!window.switchAccount')
        self.assertEqual(p.evaluate(PAYLOAD)['favorites'], ['12'])
        p.evaluate('void switchAccount("B")')
        p.locator('dialog [value=move]').click()
        # The old signed-out page can still be ready before the profile reload.
        p.wait_for_function("() => window.SongLeaderStore?.uid === 'B' && (" + READY + ")()")
        self.assertEqual(self.cloud['B']['data']['favorites'], ['12'])
        self.assertIsNone(p.evaluate('localStorage.getItem("pftl_favorites_v1")'))
        self.assertNotIn('A', self.cloud)

    def test_account_switch_before_debounce_and_older_cloud(self):
        self.seed('A', favorites=['12'])
        self.seed('B', favorites=['13'])
        p = self.device()
        favorite(p, '15')
        p.evaluate('switchAccount("B")')
        p.wait_for_function(READY)
        self.assertEqual(p.evaluate(PAYLOAD)['favorites'], ['13'])
        p.evaluate('switchAccount("C")')
        p.wait_for_function(READY)
        self.assertEqual(p.evaluate(PAYLOAD)['favorites'], [])
        self.assertNotIn('C', self.cloud)
        p.evaluate('switchAccount("A")')
        p.wait_for_function(READY)
        self.assertEqual(self.cloud['A']['data']['favorites'], ['12', '15'])
        self.assertEqual(self.cloud['B']['data']['favorites'], ['13'])

    def test_clean_reload_disjoint_favorites_and_setting(self):
        self.seed(favorites=['12'])
        p, q = self.device(), self.device()
        p.reload()
        p.wait_for_function(READY)
        self.assertEqual(self.writes, ['A'])
        favorite(p, '15')
        favorite(q, '18')
        click(q, 'darkModeToggle')
        sync(p)
        second = sync(q)
        self.assertEqual(set(second['favorites']), {'12', '15', '18'})
        self.assertTrue(second['darkMode'])
        self.assertEqual(sync(p), second)
        self.assertEqual(len(self.writes), 3)

    def test_deleted_stays_deleted_stale_device_and_manual_restart(self):
        self.seed(favorites=['12'])
        p, q, r = self.device(), self.device(), self.device()
        favorite(p, '18')
        favorite(q, '15')
        sync(p, 'cloudDeleteBtn')
        marker = copy.deepcopy(self.cloud['A'])
        self.assertEqual(marker['status'], 'deleted')
        self.assertNotIn('data', marker)
        sync(q)
        p.reload()
        p.wait_for_function(READY)
        self.assertEqual(self.cloud['A'], marker)
        self.assertFalse(p.evaluate('resumeCloudBtn.classList.contains("hidden")'))
        sync(p, 'resumeCloudBtn')
        self.assertNotEqual(self.cloud['A']['epoch'], marker['epoch'])
        sync(r)
        self.assertIn('restarted', r.inner_text('#cloudSyncStatus'))
        self.assertTrue(r.evaluate('useDeviceBtn.classList.contains("hidden")'))
        sync(q)
        self.assertEqual(self.cloud['A']['data']['favorites'], ['12', '18'])
        self.assertEqual(len(self.writes), 3)

    def test_device_reset_theme_change_and_reload_preserve_remote(self):
        self.seed(favorites=['12'])
        p = self.device()
        before = copy.deepcopy(self.cloud)
        click(p, 'clearDataBtn')
        click(p, 'darkModeToggle')
        self.assertEqual(sync(p)['favorites'], [])
        p.reload()
        p.wait_for_function(READY)
        self.assertEqual(self.cloud, before)
        self.assertEqual(p.evaluate(PAYLOAD)['favorites'], [])
        self.assertEqual(sync(p, 'useRemoteBtn')['favorites'], ['12'])
        self.assertEqual(self.cloud, before)

    def test_conflicting_notes_and_conditional_choice(self):
        self.seed(favorites=['12'], notes={'12': 'base'})
        p, q = self.device(), self.device()
        note(p, 'phone')
        note(q, 'tablet')
        sync(p)
        self.assertEqual(sync(q)['notes']['12'], 'tablet')
        self.assertIn('same record', q.inner_text('#cloudSyncStatus'))
        self.assertEqual(self.cloud['A']['data']['notes']['12'], 'phone')
        note(p, 'newer')
        sync(p)
        sync(q, 'useDeviceBtn')
        self.assertIn('changed again', q.inner_text('#cloudSyncStatus'))
        self.assertEqual(self.cloud['A']['data']['notes']['12'], 'newer')
        self.assertEqual(sync(q, 'useRemoteBtn')['notes']['12'], 'newer')
        self.assertEqual(q.evaluate('SongLeaderStore.recovery().notes["12"]'), 'tablet')

    def test_edit_during_commit_and_delete_during_read(self):
        self.seed(favorites=['12'])
        p = self.device()
        favorite(p, '15')
        p.evaluate('window.pauseAck = true')
        click(p, 'cloudSyncNowBtn')
        p.wait_for_function('!!window.resumeAck')
        favorite(p, '18')
        p.evaluate('window.pauseAck = false; resumeAck()')
        p.wait_for_function(READY)
        self.assertEqual(sync(p)['favorites'], ['12', '15', '18'])
        favorite(p, '19')
        p.evaluate('window.pauseRead = true')
        click(p, 'cloudSyncNowBtn')
        p.wait_for_function('!!window.resumeRead')
        p.evaluate('window.pauseRead = false')
        sync(p, 'cloudDeleteBtn')
        p.evaluate('resumeRead()')
        p.wait_for_timeout(100)
        self.assertEqual(self.cloud['A']['status'], 'deleted')
        self.assertEqual(p.evaluate('SongLeaderStore.checkpoint().paused'), 'deleted')

    def test_disconnect_and_failed_delete_remain_paused(self):
        self.seed(favorites=['12'])
        p = self.device()
        favorite(p, '15')
        p.evaluate('window.disconnected = true')
        sync(p)
        self.assertIn('incomplete', p.inner_text('#cloudSyncStatus'))
        sync(p, 'cloudDeleteBtn')
        p.reload()
        p.wait_for_function(READY)
        self.assertEqual(p.evaluate('SongLeaderStore.checkpoint().paused'), 'deleting')
        self.assertEqual(self.cloud['A']['data']['favorites'], ['12'])
        sync(p, 'cloudDeleteBtn')
        self.assertEqual(self.cloud['A']['status'], 'deleted')

    def test_offline_guest_switch_finishes_sign_out_before_any_sync(self):
        self.seed(favorites=['12'])
        p = self.device()
        favorite(p, '15')
        p.context.route('**/cloud-sync.js*', lambda route: route.abort())
        p.reload()
        p.wait_for_function('window.SongLeaderStore && !leaveOfflineBtn.classList.contains("hidden")')
        click(p, 'leaveOfflineBtn')
        p.wait_for_function('window.SongLeaderStore?.uid === null')
        self.assertEqual(p.evaluate(PAYLOAD)['favorites'], [])
        self.assertEqual(p.evaluate('SongLeaderStore.pendingSignOut()'), 'A')
        p.context.unroute('**/cloud-sync.js*')
        p.reload()
        p.wait_for_function('window.switchAccount && !cloudSignedOutBox.classList.contains("hidden")')
        self.assertEqual(p.evaluate('localStorage.fixtureUID'), '')
        self.assertIsNone(p.evaluate('SongLeaderStore.pendingSignOut()'))
        self.assertEqual(self.cloud['A']['data']['favorites'], ['12'])
        self.assertEqual(self.writes, ['A'])

    def test_undo_during_service_survives_reload_after_ack(self):
        self.seed(favorites=['12'])
        p, q = self.device(), self.device()
        click(q, 'darkModeToggle')
        sync(q)
        favorite(p, '15')
        p.evaluate('window.pauseAck = true')
        click(p, 'cloudSyncNowBtn')
        p.wait_for_function('!!window.resumeAck')
        favorite(p, '15')
        p.evaluate('SongLeaderCloudBridge.inService = () => true; resumeAck()')
        p.wait_for_function(READY)
        self.assertEqual(p.evaluate(PAYLOAD)['favorites'], ['12'])
        self.assertFalse(p.evaluate(PAYLOAD)['darkMode'])
        p.reload()
        p.wait_for_function(READY)
        self.assertEqual(self.cloud['A']['data']['favorites'], ['12'])
        self.assertTrue(p.evaluate(PAYLOAD)['darkMode'])

    def test_retry_cannot_delete_a_new_generation(self):
        self.seed(favorites=['12'])
        p, q = self.device(), self.device()
        p.evaluate('window.disconnected = true')
        sync(p, 'cloudDeleteBtn')
        sync(q, 'cloudDeleteBtn')
        sync(q)
        sync(q, 'resumeCloudBtn')
        fresh = copy.deepcopy(self.cloud['A'])
        p.evaluate('window.disconnected = false')
        sync(p, 'cloudDeleteBtn')
        self.assertIn('Deletion canceled', p.inner_text('#cloudSyncStatus'))
        self.assertEqual(self.cloud['A'], fresh)

    def test_tab_closed_after_commit_preserves_unconfirmed_changes(self):
        self.seed(favorites=['12'])
        p = self.device()
        favorite(p, '15')
        p.evaluate('window.pauseAck = true')
        click(p, 'cloudSyncNowBtn')
        p.wait_for_function('!!window.resumeAck')
        favorite(p, '18')
        p.reload()
        p.wait_for_function(READY)
        self.assertIn('interrupted', p.inner_text('#cloudSyncStatus'))
        self.assertEqual(p.evaluate(PAYLOAD)['favorites'], ['12', '15', '18'])
        self.assertEqual(self.cloud['A']['data']['favorites'], ['12', '15'])
        sync(p, 'useDeviceBtn')
        self.assertEqual(self.cloud['A']['data']['favorites'], ['12', '15', '18'])

    def test_guest_claim_requires_fresh_consent(self):
        p = self.device(guest={'pftl_favorites_v1': '[12]'}, prompt=True)
        p.evaluate('localStorage.pftl_favorites_v1 = "[12, 15]"')
        p.locator('dialog [value=move]').click()
        p.wait_for_function('window.guestLibraryDialog?.open && guestLibrarySummary.textContent.includes("2 favorites")')
        self.assertEqual(self.writes, [])
        self.assertIsNone(p.evaluate('SongLeaderStore.uid'))
        self.assertEqual(p.evaluate('localStorage.pftl_favorites_v1'), '[12, 15]')

    def test_unknown_backup_and_damaged_local_never_upload_defaults(self):
        self.cloud['A'] = dict(LEGACY, data={}, version=99)
        p = self.device()
        self.assertIn('Unrecognized', p.inner_text('#cloudSyncStatus'))
        self.assertEqual(self.writes, [])
        q = self.device(uid='', guest={'pftl_setlists_v1': 'null'})
        self.assertFalse(q.evaluate('libraryWarning.hidden'))
        self.assertFalse(q.evaluate('SongLeaderStore.current()'))
        self.assertEqual(q.evaluate('localStorage.pftl_setlists_v1'), 'null')
        self.assertEqual(self.writes, [])


    def test_rejected_upgrade_exports_both_copies_and_recovers(self):
        self.seed(favorites=['12'], notes={'12': 'Only on server'})
        before = copy.deepcopy(self.legacy)
        self.refusals = 2
        p = self.device()
        self.assertEqual(self.refusals, 0)
        self.assertEqual(self.cloud, {})
        self.assertEqual(self.legacy, before)
        self.assertEqual(self.writes, [])
        self.assertIsNone(p.evaluate('SongLeaderStore.checkpoint()'))
        self.assertTrue(p.is_visible('#syncNotice'))
        self.assertIn('refused', p.inner_text('#syncSummary'))
        p.set_viewport_size({'width': 320, 'height': 568})
        self.assertTrue(p.evaluate('syncNotice.scrollWidth <= syncNotice.clientWidth'))
        with p.expect_download() as result:
            p.click('#syncExport')
        self.assertEqual(json.loads(result.value.path().read_text())['data']['favorites'], [])
        p.click('#syncDetails')
        self.assertTrue(p.is_visible('#cloudSyncStatus'))
        p.evaluate('window.disconnected = true')
        sync(p)
        self.assertTrue(p.is_visible('#exportLegacyBtn'))
        p.evaluate('window.disconnected = false')
        with p.expect_download() as result:
            p.click('#exportLegacyBtn')
        self.assertEqual(json.loads(result.value.path().read_text())['data']['notes'], {'12': 'Only on server'})
        self.assertEqual(sync(p)['favorites'], ['12'])
        self.assertTrue(p.is_hidden('#syncNotice'))
        self.assertTrue(p.is_hidden('#exportLegacyBtn'))
        self.assertEqual(self.writes, ['A'])
        self.assertEqual(self.legacy, {})

    def test_denied_edit_preserves_ancestor_and_reconciles_again(self):
        self.seed(favorites=['12'])
        p, q = self.device(), self.device()
        favorite(p, '18')
        before = p.evaluate('SongLeaderStore.checkpoint()')
        self.refusals = 2
        sync(p)
        self.assertEqual(p.evaluate('SongLeaderStore.checkpoint()'), before)
        self.assertEqual(self.cloud['A']['data']['favorites'], ['12'])
        favorite(q, '15')
        sync(q)
        self.assertEqual(set(sync(p)['favorites']), {'12', '15', '18'})
        self.assertTrue(p.is_hidden('#syncNotice'))

    def test_large_warning_and_over_limit_edits_preserve_cloud(self):
        self.seed(favorites=['12'])
        p = self.device()
        # Bypass the editor's normal input length to represent a large import.
        p.evaluate("""() => {
            const data = SongLeaderCloudBridge.getBackupPayload().data;
            data.notes = {'12': 'ñ'.repeat(270 * 1024)};
            return SongLeaderCloudBridge.applyCloudData(data, SongLeaderStore.checkpoint());
        }""")
        sync(p)
        self.assertIn('Large backup', p.inner_text('#syncSummary'))
        self.assertIn('KiB', p.inner_text('#backupSize'))
        self.assertEqual(len(self.cloud['A']['data']['notes']['12']), 270 * 1024)
        saved = copy.deepcopy(self.cloud)
        p.evaluate("""() => {
            const data = SongLeaderCloudBridge.getBackupPayload().data;
            data.notes = {'12': 'ñ'.repeat(530 * 1024)};
            return SongLeaderCloudBridge.applyCloudData(data, SongLeaderStore.checkpoint());
        }""")
        sync(p)
        self.assertIn('too large', p.inner_text('#syncSummary'))
        self.assertEqual(self.cloud, saved)
        self.assertEqual(p.evaluate("SongLeaderStore.checkpoint().revision"), 2)
        self.assertEqual(p.evaluate(PAYLOAD + ".notes['12'].length"), 530 * 1024)
        note(p, 'Shortened')
        sync(p)
        self.assertEqual(self.cloud['A']['data']['notes']['12'], 'Shortened')
        self.assertTrue(p.is_hidden('#syncNotice'))

    def test_language_survives_interleaved_edits_and_export(self):
        self.seed(favorites=['12'])
        p, q = self.device(), self.device()
        def import_choice(language):
            obj = {'app': LEGACY['app'], 'version': 2, 'data': {'uiLanguage': language}}
            p.set_input_files('#importBackupInput', {
                'name': 'preferences.json', 'mimeType': 'application/json',
                'buffer': json.dumps(obj).encode()
            })
        import_choice('es')
        p.wait_for_function(PAYLOAD + ".uiLanguage === 'es'")
        favorite(q, '18')
        sync(q)
        updated = sync(p)
        self.assertEqual(updated['favorites'], ['12','18'])
        self.assertEqual(updated['primaryHymnal'], 'pftl')
        self.assertEqual(updated['uiLanguage'], 'es')
        self.assertEqual(sync(q), updated)
        q.reload()
        q.wait_for_function(READY)
        with q.expect_download() as result:
            click(q, 'exportBackupBtn')
        self.assertEqual(json.loads(result.value.path().read_text())['data']['uiLanguage'], 'es')
        import_choice('unsupported')
        p.wait_for_function('backupStatusMsg.textContent.includes("Import failed")')
        self.assertEqual(p.evaluate(PAYLOAD), updated)
        self.assertEqual(len(self.writes), 3)


if __name__ == '__main__':
    unittest.main(verbosity=2)
