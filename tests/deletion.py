"""Offline deletion, re-enrollment and local resets. Use only the isolated cloud-sync fixture."""

from pathlib import Path
import importlib.util, copy, unittest

root = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("fixture", root / "tests/cloud-sync.py")
fx = importlib.util.module_from_spec(spec)
spec.loader.exec_module(fx)
sync = fx.sync
click = fx.click
fav = fx.favorite
READY = fx.READY
PAYLOAD = fx.PAYLOAD
if not __debug__:
    raise RuntimeError("Assertions must be enabled")


class Recheck(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        fx.CloudTests.setUpClass()

    @classmethod
    def tearDownClass(cls):
        fx.CloudTests.tearDownClass()

    def setUp(self):
        x = self.server = fx.CloudTests()
        x.setUp()
        self.addCleanup(x.tearDown)
        x.seed(favorites=["12"], notes={"12": "trial"})
        self.a, self.b = x.device(), x.device()
        x.writes.clear()

    def test_known_marker_then_reenable(self):
        a, b = self.a, self.b
        s = self.server
        sync(a, "cloudDeleteBtn")
        sync(b)
        assert b.evaluate("SongLeaderStore.checkpoint()?.paused") == "deleted"
        sync(a)
        fav(a, "18")
        sync(a, "resumeCloudBtn")
        fresh = copy.deepcopy(s.cloud["A"])
        assert fresh["data"]["favorites"] == ["12", "18"]
        sync(b)
        assert b.evaluate('!useRemoteBtn.classList.contains("hidden")')
        sync(b, "useRemoteBtn")
        assert s.cloud["A"] == fresh and s.writes == ["A", "A"]
        assert b.evaluate(PAYLOAD) == fresh["data"]

    def test_unseen_marker_then_reenable(self):
        a, b = self.a, self.b
        s = self.server
        sync(a, "cloudDeleteBtn")
        sync(a)
        fav(a, "18")
        sync(a, "resumeCloudBtn")
        fresh = copy.deepcopy(s.cloud["A"])
        assert fresh["data"]["favorites"] == ["12", "18"]
        sync(b)
        assert b.evaluate('!useRemoteBtn.classList.contains("hidden")')
        sync(b, "useRemoteBtn")
        assert s.cloud["A"] == fresh and s.writes == ["A", "A"]
        assert b.evaluate(PAYLOAD) == fresh["data"]

    def test_observer_cancel_and_new_review(self):
        a, b = self.a, self.b
        s = self.server
        sync(a, "cloudDeleteBtn")
        sync(b)
        fav(b, "24")
        local = copy.deepcopy(b.evaluate(PAYLOAD))
        sync(a)
        fav(a, "18")
        sync(a, "resumeCloudBtn")
        remote = copy.deepcopy(s.cloud["A"])
        sync(b)
        assert b.evaluate('!useRemoteBtn.classList.contains("hidden")')
        b.evaluate("window.confirm=()=> false")
        sync(b, "useRemoteBtn")
        assert b.evaluate(PAYLOAD) == local and s.cloud["A"] == remote and s.writes == ["A", "A"]
        b.evaluate("window.confirm=()=> true")
        fav(a, "21")
        sync(a)
        newest = copy.deepcopy(s.cloud["A"])
        sync(b, "useRemoteBtn")
        assert b.evaluate(PAYLOAD) == local and s.cloud["A"] == newest
        assert "changed again" in b.inner_text("#cloudSyncStatus")
        assert b.evaluate('!useRemoteBtn.classList.contains("hidden")')
        sync(b, "useRemoteBtn")
        assert s.cloud["A"] == newest and s.writes == ["A", "A", "A"]
        assert b.evaluate(PAYLOAD) == newest["data"]
        assert b.evaluate("SongLeaderStore.recovery()") == local

    def test_offline_signed_out(self):
        a, b = self.a, self.b
        s = self.server
        b.context.route("**/cloud-sync.js*", lambda route: route.abort())
        b.reload()
        b.wait_for_function(
            'window.SongLeaderStore && !leaveOfflineBtn.classList.contains("hidden")'
        )
        b.wait_for_function('document.querySelectorAll(".hymn-row").length>0')
        fav(b, "15")
        local = copy.deepcopy(b.evaluate(PAYLOAD))
        click(b, "leaveOfflineBtn")
        b.wait_for_function("window.SongLeaderStore?.uid === null")
        assert b.evaluate(PAYLOAD)["favorites"] == []
        assert b.evaluate("SongLeaderStore.pendingSignOut()") == "A"
        sync(a, "cloudDeleteBtn")
        marker = copy.deepcopy(s.cloud["A"])
        b.context.unroute("**/cloud-sync.js*")
        b.reload()
        b.wait_for_function(
            'window.switchAccount && !cloudSignedOutBox.classList.contains("hidden")'
        )
        assert b.evaluate("localStorage.fixtureUID") == ""
        assert b.evaluate("SongLeaderStore.pendingSignOut()") == None
        assert b.evaluate('SongLeaderStore.hasProfile("A")')
        assert s.cloud["A"] == marker
        click(b, "cloudSignInBtn")
        b.wait_for_function(READY)
        assert b.evaluate(PAYLOAD) == local
        assert b.evaluate("SongLeaderStore.checkpoint()?.paused") == "deleted"
        assert s.cloud["A"] == marker and s.writes == ["A"]

    def test_unknown_generation_on_resignin(self):
        a, b = self.a, self.b
        s = self.server
        sync(a, "cloudDeleteBtn")
        click(a, "cloudSignOutBtn")
        a.wait_for_function(READY)
        assert a.evaluate('SongLeaderStore.uid === null && SongLeaderStore.hasProfile("A")')
        assert a.evaluate(PAYLOAD)["favorites"] == []
        sync(b)
        fav(b, "18")
        sync(b, "resumeCloudBtn")
        fresh = copy.deepcopy(s.cloud["A"])
        click(a, "cloudSignInBtn")
        a.wait_for_function(READY)
        assert "restarted" in a.inner_text("#cloudSyncStatus")
        assert a.evaluate('!useRemoteBtn.classList.contains("hidden")')
        sync(a, "useRemoteBtn")
        assert s.cloud["A"] == fresh and s.writes == ["A", "A"]
        assert a.evaluate(PAYLOAD) == fresh["data"]

    def test_offline_denied_retry(self):
        a, b = self.a, self.b
        s = self.server
        a.evaluate("Object.defineProperty(window,'disconnected',{get:()=>!navigator.onLine})")
        a.context.set_offline(True)
        a.wait_for_function("!navigator.onLine")
        sync(a, "cloudDeleteBtn")
        assert a.evaluate("SongLeaderStore.checkpoint()?.paused") == "deleting"
        fav(b, "21")
        sync(b)
        fresh = copy.deepcopy(s.cloud["A"])
        a.context.set_offline(False)
        a.wait_for_function("navigator.onLine")
        sync(a, "cloudDeleteBtn")
        assert (
            "Deletion canceled" in a.inner_text("#cloudSyncStatus")
            and s.cloud["A"] == fresh
            and s.writes == ["A"]
        )

    def test_noncloud_retention(self):
        a, b = self.a, self.b
        s = self.server
        fx.note(a, "temporary A")
        fx.note(b, "temporary B")
        sync(a)
        sync(b)
        sync(b, "useRemoteBtn")
        assert b.evaluate('SongLeaderStore.recovery().notes["12"]') == "temporary B"
        local = copy.deepcopy(b.evaluate(PAYLOAD))
        sync(b, "cloudDeleteBtn")
        assert set(s.cloud["A"]) == {"app", "version", "epoch", "revision", "status", "updatedAt"}
        assert s.cloud["A"]["status"] == "deleted"
        assert (
            b.evaluate(PAYLOAD) == local
            and b.evaluate('SongLeaderStore.recovery().notes["12"]') == "temporary B"
        )
        click(b, "cloudSignOutBtn")
        b.wait_for_function(READY)
        assert b.evaluate(PAYLOAD)["notes"] == {}
        assert b.evaluate('SongLeaderStore.hasProfile("A")')
        click(b, "cloudSignInBtn")
        b.wait_for_function(READY)
        assert (
            b.evaluate(PAYLOAD) == local
            and b.evaluate('SongLeaderStore.recovery().notes["12"]') == "temporary B"
        )
        click(b, "clearDataBtn")
        assert b.evaluate(PAYLOAD)["notes"] == {} and b.evaluate("!SongLeaderStore.recovery()")
        assert s.cloud["A"]["status"] == "deleted"

    def test_interrupted_copy_and_reset(self):
        a, b = self.a, self.b
        s = self.server
        fx.note(a, "prior cloud A")
        fx.note(b, "prior B")
        sync(a)
        sync(b)
        sync(b, "useRemoteBtn")
        fx.note(a, "cloud A")
        fx.note(b, "device B")
        sync(a)
        sync(b)
        b.evaluate("window.pauseCommit=true")
        click(b, "useDeviceBtn")
        b.wait_for_function("!!window.resumeCommit")
        b.reload()
        b.wait_for_function(READY)
        assert b.evaluate('SongLeaderStore.recovery().notes["12"]') == "prior B"
        assert b.evaluate('SongLeaderStore.pendingRecovery().before.notes["12"]') == "cloud A"
        fresh = copy.deepcopy(s.cloud["A"])
        b.evaluate("window.confirm=m=>{window.promptText=m;return true}")
        click(b, "clearDataBtn")
        assert b.evaluate(PAYLOAD)["notes"] == {} and b.evaluate(
            "!SongLeaderStore.recovery() && !SongLeaderStore.pendingRecovery()"
        )
        assert s.cloud["A"] == fresh

    def test_unsupported_legacy_recoverability(self):
        s = self.server
        s.seed("C", unrecognizedField=True, favorites=["12"])
        c = s.device("C")
        assert c.evaluate('cloudDeleteBtn.classList.contains("hidden")')
        assert c.evaluate('exportLegacyBtn.classList.contains("hidden")')
        assert "Unrecognized backup data" in c.inner_text("#cloudSyncStatus")
        self.assertIn("Cloud deletion help", c.inner_text("#cloudSyncStatus"))
        self.assertEqual(
            c.locator("#cloudDeletionHelp a").get_attribute("href"), "mailto:help@songleaderapp.com"
        )
        assert s.legacy["C"]["data"]["favorites"] == ["12"] and "C" not in s.cloud

    def test_delete_pause_failure_blocks_queued_upload_and_allows_only_manual_retry(self):
        a = self.a
        fav(a, "18")
        before = copy.deepcopy(self.server.cloud)
        a.evaluate("""() => {
    const put = Storage.prototype.setItem;
    Storage.prototype.setItem = function(k, value) {
      if(k.startsWith('songleader.library.') && JSON.parse(value).checkpoint?.paused==='deleting') {
        Storage.prototype.setItem=put;
        throw new DOMException('Full', 'QuotaExceededError');
      }
      return put.call(this,k,value);
    };
  }""")
        sync(a, "cloudDeleteBtn")
        self.assertIn("No deletion was requested", a.inner_text("#cloudSyncStatus"))
        # Neither a reconnect nor a manual check can silently upload the edit.
        a.evaluate("dispatchEvent(new Event('online'))")
        sync(a)
        self.assertEqual(self.server.cloud, before)
        self.assertEqual(self.server.writes, [])
        sync(a, "cloudDeleteBtn")
        self.assertEqual(self.server.writes, ["A"])
        self.assertEqual(self.server.cloud["A"]["status"], "deleted")
        self.assertEqual(a.evaluate(PAYLOAD)["favorites"], ["12", "18"])

    def test_failed_delete_stays_paused_past_auto_save_and_reload(self):
        a = self.a
        fav(a, "18")
        before = copy.deepcopy(self.server.cloud)
        self.server.refusals = 2
        sync(a, "cloudDeleteBtn")
        a.evaluate("dispatchEvent(new Event('online'))")
        a.wait_for_timeout(4300)
        self.assertIn("Deletion not confirmed", a.inner_text("#cloudSyncStatus"))
        self.assertEqual(self.server.cloud, before)
        a.reload()
        a.wait_for_function(READY)
        self.assertEqual(a.evaluate("SongLeaderStore.checkpoint().paused"), "deleting")
        self.assertEqual(a.evaluate(PAYLOAD)["favorites"], ["12", "18"])
        self.assertEqual(self.server.cloud, before)
        self.assertEqual(self.server.writes, [])

    def test_double_click_submits_once(self):
        a = self.a
        a.evaluate(
            "() => {window.pauseCommit=true; window.prompts=0;window.confirm=()=>{prompts++;return true}}"
        )
        click(a, "cloudDeleteBtn")
        a.wait_for_function("!!window.resumeCommit")
        self.assertTrue(a.evaluate("cloudDeleteBtn.disabled"))
        click(a, "cloudDeleteBtn")
        self.assertEqual(a.evaluate("prompts"), 1)
        a.evaluate("window.pauseCommit=false;resumeCommit()")
        a.wait_for_function(READY)
        self.assertEqual(self.server.writes, ["A"])
        self.assertEqual(self.server.cloud["A"]["status"], "deleted")
        self.assertFalse(a.evaluate("cloudDeleteBtn.disabled"))


class Reset(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        fx.CloudTests.setUpClass()

    @classmethod
    def tearDownClass(cls):
        fx.CloudTests.tearDownClass()

    def setUp(self):
        self.x = x = fx.CloudTests()
        x.setUp()
        self.addCleanup(x.tearDown)
        x.seed(favorites=["12"], notes={"12": "private fixture"}, darkMode=True, uiLanguage="es")
        self.page = x.device()
        self.baseline = copy.deepcopy(x.cloud)
        x.writes.clear()

    def profile(self, p):
        return p.evaluate(
            "Object.fromEntries(Object.entries(localStorage).filter(([k])=>k.startsWith('songleader.library.')||k.startsWith('pftl_')))"
        )

    def inject(self, p, n):
        p.evaluate(
            """n=>{const orig=Storage.prototype.setItem;window.calls=0;
   Storage.prototype.setItem=function(k,v){
    if((k.startsWith('songleader.library.')||k.startsWith('pftl_'))&&++window.calls===n)
     throw new DOMException("simulated write interruption","QuotaExceededError");
    return orig.call(this,k,v)
   }}""",
            n,
        )

    def test_local_failure_before_commit(self):
        p = self.page
        before = self.profile(p)
        local = p.evaluate(fx.PAYLOAD)
        self.inject(p, 1)
        fx.click(p, "clearDataBtn")
        self.assertEqual(self.profile(p), before)
        self.assertEqual(p.evaluate(fx.PAYLOAD), local)
        self.assertEqual(self.x.cloud, self.baseline)

    def test_account_single_commit(self):
        p = self.page
        self.inject(p, 4)
        fx.click(p, "clearDataBtn")
        calls = p.evaluate("calls")
        p.reload()
        p.wait_for_function(fx.READY)
        d = p.evaluate(fx.PAYLOAD)
        self.assertEqual(
            (calls, d["favorites"], d["notes"], d["uiLanguage"], d["darkMode"]),
            (1, [], {}, "es", True),
        )
        self.assertEqual(self.x.cloud, self.baseline)

    def test_guest_rollback(self):
        p = self.x.device(
            uid="", guest={"pftl_favorites_v1": '["12"]', "pftl_notes_v1": '{"12":"test"}'}
        )
        before = self.profile(p)
        local = p.evaluate(fx.PAYLOAD)
        self.inject(p, 4)
        fx.click(p, "clearDataBtn")
        self.assertEqual(self.profile(p), before)
        self.assertEqual(p.evaluate(fx.PAYLOAD), local)
        self.assertEqual(self.x.cloud, self.baseline)

    def test_reset_warning_and_cancel(self):
        p = self.page
        p.evaluate("""()=>{const d=SongLeaderCloudBridge.getBackupPayload().data;
    SongLeaderStore.saveRecovery(d);SongLeaderStore.prepareReplacement({paused:'interrupted'}, {before:d,after:d});
    window.confirm=msg=>{window.resetMessage=msg;return false}}""")
        before = self.profile(p)
        fx.click(p, "clearDataBtn")
        self.assertEqual(self.profile(p), before)
        self.assertEqual(self.x.cloud, self.baseline)
        for w in ("previous", "interrupted", "separate"):
            self.assertIn(w, p.evaluate("resetMessage").lower())

    def test_busy_sync(self):
        p = self.page
        before = self.profile(p)
        p.evaluate("window.pauseRead=true")
        fx.click(p, "cloudSyncNowBtn")
        p.wait_for_function("!!window.resumeRead")
        fx.click(p, "clearDataBtn")
        p.evaluate("window.resumeRead()")
        p.wait_for_function(fx.READY)
        self.assertEqual(self.profile(p), before)
        self.assertEqual(self.x.cloud, self.baseline)


if __name__ == "__main__":
    unittest.main(verbosity=2)
