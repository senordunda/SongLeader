"""Confirm visible consent, deletion targets and recovery in disposable browsers.

Run python tests/confirmation.py from the checkout. Uses tests/cloud-sync.py,
including its simulated auth and transactional boundary. No live accounts.
"""
import copy
import importlib.util
import json
from pathlib import Path
import unittest

spec = importlib.util.spec_from_file_location("fixture", Path(__file__).with_name("cloud-sync.py"))
app = importlib.util.module_from_spec(spec)
spec.loader.exec_module(app)
sync, click, note = app.sync, app.click, app.note


class Confirmations(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        app.CloudTests.setUpClass()

    @classmethod
    def tearDownClass(cls):
        app.CloudTests.tearDownClass()

    def setUp(self):
        self.f = app.CloudTests()
        self.f.setUp()
        self.addCleanup(self.f.tearDown)
        self.f.seed(favorites=["12"], notes={"12": "base"})

    def pair(self):
        return self.f.device(), self.f.device()

    def conflict(self):
        phone, tablet = self.pair()
        note(phone, "phone")
        note(tablet, "tablet")
        sync(phone)
        sync(tablet)
        self.assertIn("same record", tablet.inner_text("#cloudSyncStatus"))
        tablet.evaluate("""() => {
          const previous = SongLeaderCloudBridge.getBackupPayload().data;
          previous.notes = {'12':'prior'};
          SongLeaderStore.saveRecovery(previous);
        }""")
        return phone, tablet

    def download(self, page, button):
        with page.expect_download() as file:
            click(page, button)
        return json.loads(file.value.path().read_text())["data"]["notes"]["12"]

    def test_guest_consent_export_is_frozen_and_dialog_reopens(self):
        p = self.f.device(guest={"pftl_favorites_v1":'["12"]'}, prompt=True)
        p.evaluate("""() => {
            localStorage.pftl_notes_v1 = JSON.stringify({'12':'other tab'});
        }""")
        with p.expect_download() as file:
            click(p, "guestExportBtn")
        self.assertEqual(json.loads(file.value.path().read_text())["data"]["notes"], {})
        p.locator("dialog [value=move]").click()
        p.wait_for_function("window.guestLibraryDialog?.open && guestLibrarySummary.textContent.includes('1 note')")
        self.assertEqual(self.f.writes, [])
        self.assertIsNone(p.evaluate("SongLeaderStore.uid"))
        self.assertEqual(self.download(p, "guestExportBtn"), "other tab")

    def test_switching_identity_cancels_only_the_previous_guest_prompt(self):
        p = self.f.device(guest={"pftl_favorites_v1":'["12"]'}, prompt=True)
        p.evaluate("void switchAccount('B')")
        p.wait_for_function("guestLibraryDialog.open && guestLibrarySummary.textContent.includes('B@example.invalid')")
        self.assertEqual(self.f.writes, [])
        self.assertIsNone(p.evaluate("SongLeaderStore.uid"))
        p.locator("dialog [value=move]").click()
        p.wait_for_function("window.SongLeaderStore?.uid === 'B' && SongLeaderStore.checkpoint()?.revision === 1")
        self.assertEqual(self.f.writes, ["B"])
        self.assertEqual(self.f.cloud["B"]["data"]["favorites"], ["12"])
        self.assertIsNone(p.evaluate("localStorage.getItem('songleader.library.v1.A')"))

    def test_hidden_delete_cannot_remove_reenrolled_library(self):
        a, b = self.pair()
        sync(a, "cloudDeleteBtn")
        sync(b)
        sync(b, "resumeCloudBtn")
        note(b, "new library")
        sync(b)
        before = copy.deepcopy(self.f.cloud)
        self.assertTrue(a.evaluate("cloudDeleteBtn.classList.contains('hidden')"))
        a.evaluate("window.confirm = m => { window.promptText = m; return true; }")
        sync(a, "cloudDeleteBtn")
        self.assertIsNone(a.evaluate("window.promptText"))
        self.assertEqual(self.f.cloud, before)
        sync(a)
        self.assertIn("restarted", a.inner_text("#cloudSyncStatus"))
        a.evaluate("window.confirm = m => { window.promptText = m; return false; }")
        sync(a, "cloudDeleteBtn")
        self.assertIn("replacement", a.evaluate("window.promptText"))
        self.assertIn(str(before["A"]["revision"]), a.evaluate("window.promptText"))
        self.assertEqual(self.f.cloud, before)

    def test_changed_replacement_never_offers_stale_device_upload(self):
        a, b = self.pair()
        original = b.evaluate(app.PAYLOAD)
        sync(a, "cloudDeleteBtn")
        sync(a)
        note(a, "new generation")
        sync(a, "resumeCloudBtn")
        sync(b)  # B never observed the deletion marker.
        self.assertTrue(b.evaluate("useDeviceBtn.classList.contains('hidden')"))
        note(a, "newer edit")
        sync(a)
        newest = copy.deepcopy(self.f.cloud)
        sync(b, "useRemoteBtn")
        self.assertIn("changed again", b.inner_text("#cloudSyncStatus"))
        self.assertTrue(b.evaluate("useDeviceBtn.classList.contains('hidden')"))
        self.assertEqual(b.evaluate(app.PAYLOAD), original)
        sync(b, "useDeviceBtn")  # A stale handler cannot bypass the guard.
        self.assertEqual(self.f.cloud, newest)
        self.assertEqual(sync(b, "useRemoteBtn"), newest["A"]["data"])
        self.assertEqual(b.evaluate("SongLeaderStore.recovery()"), original)
        self.assertEqual(self.f.cloud, newest)

    def test_delete_is_bound_to_the_displayed_revision_across_replay(self):
        a, b = self.pair()
        a.evaluate("window.pauseCommit=true")
        click(a, "cloudDeleteBtn")
        a.wait_for_function("!!window.resumeCommit")
        note(b, "edited during deletion")
        sync(b)
        saved = copy.deepcopy(self.f.cloud)
        a.evaluate("window.pauseCommit=false; resumeCommit()")
        a.wait_for_function(app.READY)
        self.assertIn("Deletion canceled", a.inner_text("#cloudSyncStatus"))
        self.assertEqual(self.f.cloud, saved)
        sync(a)
        sync(a, "cloudDeleteBtn")
        self.assertEqual(self.f.cloud["A"]["status"], "deleted")
        self.assertEqual(self.f.cloud["A"]["revision"], saved["A"]["revision"] + 1)

    def test_failed_choices_leave_both_recoverable_versions(self):
        phone, t = self.conflict()
        for mode in ("refused", "incomplete", "changed again"):
            if mode == "refused":
                self.f.refusals = 2
            if mode == "incomplete":
                t.evaluate("window.disconnected=true")
            if mode == "changed again":
                t.evaluate("window.disconnected=false")
                note(phone, "changed")
                sync(phone)
            saved = copy.deepcopy(self.f.cloud)
            sync(t, "useRemoteBtn" if mode == "incomplete" else "useDeviceBtn")
            self.assertIn(mode, t.inner_text("#cloudSyncStatus"))
            self.assertEqual(self.f.cloud, saved)
            self.assertEqual(t.evaluate(app.PAYLOAD)["notes"]["12"], "tablet")
            self.assertEqual(self.download(t, "previousCopyBtn"), "prior")
            self.assertIsNone(t.evaluate("SongLeaderStore.pendingRecovery()"))
        t.reload()
        t.wait_for_function(app.READY)
        self.assertEqual(self.download(t, "previousCopyBtn"), "prior")
        sync(t, "useDeviceBtn")
        self.assertEqual(self.download(t, "previousCopyBtn"), "changed")
        self.assertEqual(self.f.cloud["A"]["data"]["notes"]["12"], "tablet")

    def test_reset_discards_earlier_file_reads_and_import_text(self):
        p = self.f.device()
        saved = copy.deepcopy(self.f.cloud)
        p.evaluate("""() => {
          importFavText.value = "12, 18";
          importFavTextBtn.click();
          window.delayedReads = [];
          const read = FileReader.prototype.readAsText;
          FileReader.prototype.readAsText = function(file) {
            delayedReads.push(() => new Promise(resolve => {
              this.addEventListener("loadend", resolve, { once: true });
              read.call(this, file);
            }));
          };
        }""")
        p.set_input_files("#importBackupInput", {
            "name": "trial.json", "mimeType": "application/json",
            "buffer": b'{"notes":{"12":"delayed"},"favorites":["12"]}',
        })
        p.set_input_files("#importFavCsvInput", {
            "name": "trial.csv", "mimeType": "text/csv", "buffer": b"18",
        })
        self.assertEqual(p.evaluate("delayedReads.length"), 2)
        click(p, "clearDataBtn")
        self.assertEqual(p.input_value("#importFavText"), "")
        p.evaluate("async () => { for (const read of delayedReads) await read(); }")
        self.assertEqual(p.input_value("#importFavText"), "")
        self.assertEqual(p.evaluate(app.PAYLOAD)["favorites"], [])
        p.reload()
        p.wait_for_function(app.READY)
        self.assertEqual(p.evaluate(app.PAYLOAD)["notes"], {})
        self.assertEqual(p.evaluate(app.PAYLOAD)["favorites"], [])
        self.assertEqual(self.f.cloud, saved)

    def test_quota_fails_before_upload_or_local_replacement(self):
        _, t = self.conflict()
        saved = copy.deepcopy(self.f.cloud)
        t.evaluate("""() => {
          const write = Storage.prototype.setItem;
          Storage.prototype.setItem = function(k,v) {
            if (k.startsWith('songleader.library.')) throw new DOMException('Full','QuotaExceededError');
            return write.call(this,k,v);
          }
        }""")
        for choice in ("useDeviceBtn", "useRemoteBtn"):
            sync(t, choice)
            self.assertIn("storage is full", t.inner_text("#cloudSyncStatus"))
            self.assertEqual(self.f.cloud, saved)
            self.assertEqual(t.evaluate(app.PAYLOAD)["notes"]["12"], "tablet")
            self.assertEqual(self.download(t, "previousCopyBtn"), "prior")
            self.assertIsNone(t.evaluate("SongLeaderStore.pendingRecovery()"))

    def test_service_during_cloud_choice_requires_new_confirmation(self):
        _, t = self.conflict()
        t.evaluate("window.pauseRead=true")
        click(t, "useRemoteBtn")
        t.wait_for_function("!!window.resumeRead")
        t.evaluate("SongLeaderCloudBridge.inService=()=>true; window.pauseRead=false; resumeRead()")
        t.wait_for_function(app.READY)
        self.assertIn("Service started", t.inner_text("#cloudSyncStatus"))
        t.evaluate("SongLeaderCloudBridge.inService=()=>false; SongLeaderCloud.afterService()")
        t.wait_for_function(app.READY)
        self.assertEqual(t.evaluate(app.PAYLOAD)["notes"]["12"], "tablet")
        self.assertEqual(self.download(t, "previousCopyBtn"), "prior")
        sync(t, "useRemoteBtn")
        self.assertEqual(t.evaluate(app.PAYLOAD)["notes"]["12"], "phone")
        self.assertEqual(self.download(t, "previousCopyBtn"), "tablet")

    def test_unrelated_later_write_cannot_promote_an_interrupted_copy(self):
        _, t = self.conflict()
        t.evaluate("window.pauseCommit=true")
        click(t, "useDeviceBtn")
        t.wait_for_function("!!window.resumeCommit")
        t.reload()
        t.wait_for_function(app.READY)
        sync(t, "useRemoteBtn")
        self.assertEqual(self.download(t, "previousCopyBtn"), "tablet")
        note(t, "tablet")
        sync(t)
        sync(t)
        self.assertEqual(self.download(t, "previousCopyBtn"), "tablet")
        self.assertEqual(self.download(t, "pendingCopyBtn"), "phone")

    def test_lost_ack_recovers_only_after_matching_cloud_read(self):
        _, t = self.conflict()
        t.evaluate("window.pauseAck = true")
        click(t, "useDeviceBtn")
        t.wait_for_function("!!window.resumeAck")
        self.assertEqual(t.evaluate("SongLeaderStore.pendingRecovery().before.notes['12']"), "phone")
        self.assertEqual(t.evaluate("SongLeaderStore.recovery().notes['12']"), "prior")
        self.assertEqual(self.f.cloud["A"]["data"]["notes"]["12"], "tablet")
        saved = copy.deepcopy(self.f.cloud)
        t.reload()
        t.wait_for_function(app.READY)
        self.assertIsNone(t.evaluate("SongLeaderStore.pendingRecovery()"))
        self.assertEqual(self.download(t, "previousCopyBtn"), "phone")
        self.assertEqual(self.f.cloud, saved)

    def test_uncertain_commit_retains_both_exports_until_explicit_discard(self):
        phone, t = self.conflict()
        t.evaluate("window.pauseCommit = true")
        click(t, "useDeviceBtn")
        t.wait_for_function("!!window.resumeCommit")
        note(phone, "competing edit")
        sync(phone)
        self.assertEqual(self.f.cloud["A"]["data"]["notes"]["12"], "competing edit")
        t.reload()
        t.wait_for_function(app.READY)
        saved = copy.deepcopy(self.f.cloud)
        self.assertEqual(self.download(t, "pendingCopyBtn"), "phone")
        self.assertEqual(self.download(t, "previousCopyBtn"), "prior")
        sync(t, "useDeviceBtn")
        self.assertEqual(self.f.cloud, saved)
        self.assertIn("interrupted copy", t.inner_text("#cloudSyncStatus"))
        click(t, "clearPendingBtn")
        self.assertIsNone(t.evaluate("SongLeaderStore.pendingRecovery()"))
        self.assertEqual(self.download(t, "previousCopyBtn"), "prior")
        sync(t, "useDeviceBtn")
        self.assertEqual(self.download(t, "previousCopyBtn"), "competing edit")
        self.assertEqual(self.f.cloud["A"]["data"]["notes"]["12"], "tablet")


if __name__ == "__main__":
    unittest.main(verbosity=2)
