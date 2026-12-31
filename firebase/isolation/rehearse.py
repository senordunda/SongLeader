"""Song Leader #46 · local integrated regression test with disposable demo accounts.

Invoke via run.py. No live Firebase registration or Google login is used.
The app's staging loader is deliberately replaced with a demo-only target.
All Firebase operations use the official 10.14.1 Web SDK against loopback.
"""

import json, secrets, urllib.request, urllib.error, re, sys, traceback, mimetypes, os
from pathlib import Path
from urllib.parse import urlsplit
from collections import Counter
from playwright.sync_api import sync_playwright

if not __debug__:
    raise RuntimeError("Assertions must be enabled")
ROOT = Path(sys.argv[1]).resolve()
CACHE = Path(__file__).resolve().parent / ".cache"
SITE = "http://localhost:48965/"
SDK = "https://www.gstatic.com/firebasejs/10.14.1/"
ASDK = SDK + "firebase-auth.js"
FSDK = SDK + "firebase-firestore.js"
USDK = SDK + "firebase-app.js"


def say(*args):
    print(*args, flush=True)


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


class Device:
    def __init__(self, b):
        self.ctx = b.new_context(
            service_workers="block", viewport={"width": 390, "height": 844}
        )
        self.ctx.add_init_script(
            "if(location.origin==='http://localhost:48965' && localStorage.pftl_onboarded_v1===undefined) Object.assign(localStorage,{pftl_onboarded_v1:'true',songleader_onboarding_seen_v1:'1'});"
        )
        self.ctx.route("**/*", self.route)
        self.err = []
        self.audit = Counter()
        self.off = False
        self.allowed = set()
        self.reads = []
        self.p = self.ctx.new_page()
        self.p.on("pageerror", lambda err: self.err.append(type(err).__name__))
        self.p.on(
            "dialog", lambda d: d.accept() if d.type == "confirm" else d.dismiss()
        )

    def route(self, r):
        url = r.request.url
        if r.request.method != "GET":
            return r.abort()
        if url in (ASDK, FSDK, USDK):
            return r.fulfill(
                path=CACHE / urlsplit(url).path.split("/")[-1],
                content_type="text/javascript",
                headers={"Access-Control-Allow-Origin": "*"},
            )
        if not url.startswith(SITE):
            return r.abort()
        rel = urlsplit(url).path.strip("/") or "index.html"
        if rel == "fixture":
            return r.fulfill(
                body="<!doctype html><title>Account setup</title>",
                content_type="text/html",
            )
        f = (ROOT / rel).resolve()
        if (
            not f.is_relative_to(ROOT)
            or not f.is_file()
            or (
                len(f.relative_to(ROOT).parts) > 1
                and rel != "vendor/soundfont-player.min.js"
            )
            or f.name.startswith(".")
            or rel.startswith("pd_")
        ):
            return r.fulfill(status=404, body="")
        return r.fulfill(path=f, content_type=mimetypes.guess_type(f)[0])

    def close(self):
        self.ctx.close()

    def read(self, uid, path='v3'):
        assert path in ('v3','main')
        assert uid in self.allowed
        return self.p.evaluate(
            """async ([uid,path])=>{ const m=await import('"""
            + FSDK
            + """'); const db=m.getFirestore();
    try{return await m.runTransaction(db,async tx=>{
     const snap=await tx.get(m.doc(db,'users',uid,'backups',path)); return snap.exists()?snap.data():null;
    },{maxAttempts:1})}catch(e){return {error:e.code}} }""",
            [uid, path],
        )


DEMO = {
    "projectId": "demo-song-leader",
    "apiKey": "demo-key-only",
    "appId": "1:999999:web:demo",
    "authDomain": "demo-song-leader.firebaseapp.com",
}
LOCAL = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect)
DATA = "SongLeaderCloudBridge.getBackupPayload().data"
READY = """() => window.SongLeaderStore?.uid && window.SongLeaderCloud && document.querySelectorAll('#hymnList .hymn-row').length>0 &&
!cloudSignedInBox.classList.contains('hidden') && !cloudSyncNowBtn.disabled && !!cloudSyncStatus.textContent"""


class Client(Device):
    def __init__(self, b):
        super().__init__(b)
        self.p.set_default_timeout(26000)
        self.ctx.add_init_script(
            "window.__FIREBASE_DEFAULTS__={emulatorHosts:{auth:'127.0.0.1:19099',firestore:'127.0.0.1:18080'}}"
        )

    def route(self, r):
        u = r.request.url
        if self.off:
            return r.abort("internetdisconnected")
        if u.startswith(("http://127.0.0.1:19099/", "http://127.0.0.1:18080/")):
            if u.endswith(":batchGet") and r.request.method == "POST":
                self.reads.extend(name.rsplit("/", 1)[1] for name in
                                  r.request.post_data_json["documents"])
            self.audit["local " + urlsplit(u).path.split("/")[-1]] += 1
            return r.continue_()
        if u.startswith(SITE + "cloud-target.js"):
            return r.fulfill(
                body="export async function stagingConfig(){return "
                + json.dumps(DEMO)
                + ";}",
                content_type="text/javascript",
            )
        if u.startswith(SITE + "firebase/"):
            return r.abort()
        if u.startswith(SITE) or u in [USDK, ASDK, FSDK]:
            return super().route(r)
        self.audit["blocked-" + str(urlsplit(u).hostname)] += 1
        return r.abort()

    def account(self, pair, create=False, drop=False):
        p = self.p
        p.goto(SITE + "fixture")
        result = p.evaluate(
            """async ([email,pw,create,drop])=>{
    const app=await import('"""
            + USDK
            + """'), sdk=await import('"""
            + ASDK
            + """');
    const config=await (await import('./cloud-target.js?v=71')).stagingConfig(location,fetch);
    if(config?.projectId!=='demo-song-leader')throw Error('Unexpected target');
    const a=sdk.getAuth(app.initializeApp(config));await a.authStateReady();
    try{
     const login=create?sdk.createUserWithEmailAndPassword:sdk.signInWithEmailAndPassword;
     const {user}=await login(a,email,pw);
     if(user.email!==email) throw Error('Unexpected identity');
     if(drop){if(user.uid!==drop)throw Error('ID mismatch');await sdk.deleteUser(user);}
     return {uid:user.uid};
    }catch(e){return {error:e.code||'failed'};}
  }""",
            [pair[0], pair[1], create, drop],
        )
        if "error" in result:
            say("Auth error", result["error"])
            raise RuntimeError("auth")
        uid = result["uid"]
        assert re.fullmatch(r"[a-zA-Z0-9_-]{12,60}", uid)
        self.allowed.add(uid)
        return uid

    def open(self, uid):
        p = self.p
        p.goto(SITE, wait_until="domcontentloaded")
        p.wait_for_function(READY)
        assert p.evaluate("SongLeaderStore.uid") == uid
        return self.data()

    def data(self):
        return self.p.evaluate(DATA)

    def status(self):
        return self.p.evaluate("cloudSyncStatus.textContent")

    def click(self, id):
        self.p.evaluate("id=>document.getElementById(id).click()", id)

    def sync(self, id="cloudSyncNowBtn"):
        self.p.wait_for_function(READY)
        self.click(id)
        self.p.wait_for_function(READY)
        return self.data()

    def fav(self, n):
        self.p.locator('.hymn-row[data-id="' + str(n) + '"]').first.evaluate(
            "el=>el.click()"
        )
        self.click("detailFavBtn")

    def note(self, note):
        self.p.locator('.hymn-row[data-id="12"]').first.evaluate("el=>el.click()")
        self.p.locator("#songNotesInput").evaluate(
            "(el,v)=>{el.value=v;el.dispatchEvent(new Event('input',{bubbles:true}));}",
            note,
        )

    def offline(self, v):
        self.off = v
        self.ctx.set_offline(v)

    def spanish(self):
        data = json.dumps(
            {"app": "pftl-song-leader", "version": 2, "data": {"uiLanguage": "es"}}
        ).encode()
        self.p.set_input_files(
            "#importBackupInput",
            {"name": "prefs.json", "mimeType": "application/json", "buffer": data},
        )
        self.p.wait_for_function(DATA + ".uiLanguage==='es'")

    def verify_legacy_client_denial(self, uid):
        assert uid in self.allowed
        return self.p.evaluate(
            """async uid=>{const m=await import('"""
            + FSDK
            + """');const db=m.getFirestore();
  const ref=m.doc(db,'users',uid,'backups','main');
  let denials=[];
  for(const kind of ['legacy','delete']){
   try{await m.runTransaction(db,async tx=>{
    if(kind==='legacy')tx.set(ref,{app:'pftl-song-leader',version:2,updatedAt:'2026-06-10T00:00:00Z',data:{favorites:['18']}});else tx.delete(ref);
   },{maxAttempts:1});denials.push('allowed');}catch(e){denials.push(e.code);}
  }return denials;}""",
            uid,
        )


def path_url(uid, path):
    assert re.fullmatch(r"[a-zA-Z0-9_-]{12,60}", uid) and path in ("main", "v3")
    return ("http://127.0.0.1:18080/v1/projects/demo-song-leader/databases/(default)"
            + "/documents/users/" + uid + "/backups/" + path)


def inspect(uid, path):
    try:
        with LOCAL.open(urllib.request.Request(path_url(uid, path), headers={
            "Authorization": "Bearer owner"}), timeout=8) as r:
            return json.load(r)
    except urllib.error.HTTPError as error:
        if error.code == 404:
            return None
        raise


def discard_duplicate(uid, fixture):
    # Remove only the immutable emulator fixture created by this test.
    assert fixture["fields"]["version"] == {"integerValue": "2"}
    scope = "http://127.0.0.1:18080/v1/"
    assert fixture["name"] == path_url(uid, "main").removeprefix(scope)
    url = scope + "projects/demo-song-leader/databases/(default)/documents:commit"
    write = {"delete": fixture["name"],
             "currentDocument": {"updateTime": fixture["updateTime"]}}
    with LOCAL.open(urllib.request.Request(
        url, method="POST", data=json.dumps({"writes": [write]}).encode(),
        headers={"Authorization": "Bearer owner", "Content-Type": "application/json"}
    ), timeout=8) as r:
        assert r.status == 200
    assert inspect(uid, "main") is None


def fixture_v2(uid):
    # Deliberately restricted to the local demo emulator.
    fields = {
        "version": {"integerValue": "2"},
        "app": {"stringValue": "pftl-song-leader"},
        "updatedAt": {"stringValue": "2026-01-01T00:00:00Z"},
        "data": {
            "mapValue": {
                "fields": {
                    "favorites": {"arrayValue": {"values": [{"stringValue": "12"}]}}
                }
            }
        },
    }
    seed_main(uid, fields)


def seed_main(uid, fields, replacing=False):
    url = path_url(uid, "main") + "?currentDocument.exists=" + ("true" if replacing else "false")
    r = LOCAL.open(
        urllib.request.Request(
            url,
            data=json.dumps({"fields": fields}).encode(),
            headers={
                "Authorization": "Bearer owner",
                "Content-Type": "application/json",
            },
            method="PATCH",
        ),
        timeout=8,
    )
    assert r.status == 200


def preview_test(b, pair, made, fields, outsider, deleted):
    client, peer = Client(b), Client(b)
    try:
        uid = client.account(pair, True)
        made.append((pair, uid))
        seed_main(uid, fields)
        original = inspect(uid, "main")
        empty = client.open(uid)
        assert empty["favorites"] == [] and inspect(uid, "v3") is None
        assert inspect(uid, "main") == original
        assert client.p.evaluate("SongLeaderStore.checkpoint()") is None
        if "--transition" not in sys.argv[2:]:
            assert "refused" in client.status()
            assert client.p.evaluate("upgradeStagingBtn.classList.contains('hidden')")
            say("PASS strict policy isolated old-path v3", "marker" if deleted else "library")
            return
        assert "Upgrade test backup" in client.status(), client.status()
        assert client.p.evaluate("cloudDeleteBtn.classList.contains('hidden')")
        assert client.p.evaluate("exportLegacyBtn.classList.contains('hidden')") == deleted
        outsider.allowed.add(uid)
        assert outsider.read(uid, "main") == {"error": "permission-denied"}
        # Exercise the real policy with owner requests, independent of the UI.
        blocked = client.p.evaluate("""async uid=>{
          const sdk=await import('""" + FSDK + """'), db=sdk.getFirestore();
          const main=sdk.doc(db,'users',uid,'backups','main');
          const next=sdk.doc(db,'users',uid,'backups','v3');
          const denied=[];
          for(const kind of ['copy','retire','revision','time','epoch','contents']) {
            try {
              await sdk.runTransaction(db,async tx=>{
                const d=(await tx.get(main)).data();
                if(kind==='revision')d.revision++;
                if(kind==='time')d.updatedAt=sdk.serverTimestamp();
                if(kind==='epoch')d.epoch='e'.repeat(32);
                if(kind==='contents') {
                  if(d.data)d.data.darkMode=!d.data.darkMode;
                  else d.status='active';
                }
                if(kind!=='retire')tx.set(next,d);
                if(kind!=='copy')tx.delete(main);
              },{maxAttempts:1});
              denied.push('allowed');
            } catch(e){denied.push(e.code);}
          }
          return denied;
        }""", uid)
        assert blocked == ["permission-denied"] * 6, blocked
        assert inspect(uid, "main") == original and inspect(uid, "v3") is None
        if not deleted:
            with client.p.expect_download() as download:
                client.click("exportLegacyBtn")
            assert json.loads(download.value.path().read_text())["data"] == client.read(uid, "main")["data"]
            newer = json.loads(json.dumps(fields))
            newer["revision"]["integerValue"] = str(int(fields["revision"]["integerValue"]) + 1)
            seed_main(uid, newer, True)
            original = inspect(uid, "main")
            assert client.sync("upgradeStagingBtn") == empty
            assert inspect(uid, "main") == original and inspect(uid, "v3") is None
            assert "revision " + newer["revision"]["integerValue"] in client.status()
            say("PASS pre-move export, stale approval rejected and new review required")
        assert peer.account(pair) == uid and peer.open(uid) == empty
        assert "Upgrade test backup" in peer.status()
        moved = client.sync("upgradeStagingBtn")
        assert inspect(uid, "main") is None
        current = inspect(uid, "v3")
        assert current["fields"] == original["fields"]
        assert client.read(uid, "main") == {"error": "permission-denied"}
        assert client.p.evaluate("upgradeStagingBtn.classList.contains('hidden')")
        assert peer.sync("upgradeStagingBtn") == empty and "another device" in peer.status()
        assert peer.sync() == moved and inspect(uid, "v3") == current
        if deleted:
            assert moved == empty and "deleted" in client.status()
            assert client.p.evaluate("SongLeaderStore.checkpoint().paused") == "deleted"
        else:
            assert moved["uiLanguage"] == "es" and moved == client.read(uid)["data"]
            assert client.p.evaluate("SongLeaderStore.checkpoint().revision") == int(
                original["fields"]["revision"]["integerValue"])
        assert not client.err and not peer.err
        say("PASS owner-only verified move, no overwrite by second approval, unchanged",
            "marker" if deleted else "library", "including revision, epoch and timestamp")
    finally:
        client.close()
        peer.close()


def suite(b):
    first, second, other = [Client(b) for _ in range(3)]

    def disposable():
        return (
            "sl-" + secrets.token_hex(10) + "@example.invalid",
            secrets.token_urlsafe(23) + "Z!6a",
        )

    acctA = disposable()
    acctB = disposable()
    made = []
    try:
        u = first.account(acctA, True)
        made.append((acctA, u))
        assert second.account(acctA) == u
        v = other.account(acctB, True)
        made.append((acctB, v))
        assert u != v
        say("PASS two disposable Auth identities on separate browser profiles")
        fixture_v2(u)
        data1 = first.open(u)
        assert data1["favorites"] == ["12"]
        say("PASS UI restored legacy v2 seed")
        assert first.reads == ["v3", "main"], first.reads
        assert first.read(u, "main") == {"error": "permission-denied"}
        assert inspect(u, "main") is None
        say("PASS one read of v3 and one of main, old client denied after migration")
        doc = first.read(u)
        assert (
            doc["version"] == 3
            and doc["revision"] == 1
            and doc["data"]["favorites"] == ["12"]
        )
        say("PASS first v3 backup at revision 1")
        assert second.open(u) == first.data()
        assert second.reads == ["v3"], second.reads
        checkpoint = second.p.evaluate("SongLeaderStore.checkpoint()")
        snapshot = inspect(u, "v3")
        second.sync()
        assert second.reads == ["v3", "v3"] and inspect(u, "v3") == snapshot
        say("PASS clean sync reads only v3 with no document change")
        # Inconsistent source created by a simulated privileged writer. A new
        # device must not silently restore the v3 document or fall back to v2.
        fixture_v2(u)
        legacy = inspect(u, "main")
        blank = Client(b)
        try:
            assert blank.account(acctA) == u
            assert blank.open(u)["favorites"] == []
            assert "refused" in blank.status() and blank.reads == ["v3"]
            assert blank.p.evaluate("SongLeaderStore.checkpoint()") is None
        finally:
            blank.close()
        assert second.sync() == first.data() and "refused" in second.status()
        assert second.p.evaluate("SongLeaderStore.checkpoint()") == checkpoint
        assert inspect(u, "v3") == snapshot and inspect(u, "main") == legacy
        discard_duplicate(u, legacy)
        assert second.sync() == first.data() and "revision 1." in second.status()
        say("PASS duplicate blocks both new restore and returning client, no fallback or checkpoint loss")
        assert other.open(v)["favorites"] == [] and other.read(v) is None
        other.allowed.add(u)
        assert other.read(u) == {"error": "permission-denied"}
        say(
            "PASS second profile restore, empty account B and cross-account read denial"
        )
        first.click("darkModeToggle")
        first.sync()
        assert second.sync()["darkMode"]
        assert first.read(u)["revision"] == 2
        say("PASS settings-only change on second profile without redundant revision")
        second.offline(True)
        second.fav(18)
        assert "18" in second.data()["favorites"]
        first.fav(15)
        first.spanish()
        first.sync()
        assert first.read(u)["revision"] == 3
        second.offline(False)
        second.p.wait_for_function(
            DATA + ".uiLanguage==='es' && !cloudSyncNowBtn.disabled"
        )
        combined = first.sync()
        assert (
            combined == second.data()
            and set(combined["favorites"]) == {"12", "15", "18"}
            and combined["uiLanguage"] == "es"
            and combined["primaryHymnal"] == "pftl"
        )
        assert first.read(u)["revision"] == 4
        say(
            "PASS offline favorite merged on reconnect with other favorite and Spanish setting"
        )
        second.offline(True)
        second.note("tablet")
        first.note("phone")
        first.sync()
        second.offline(False)
        second.p.wait_for_function(
            "cloudSyncStatus.textContent.includes('same record')"
        )
        assert (
            second.data()["notes"]["12"] == "tablet"
            and first.read(u)["data"]["notes"]["12"] == "phone"
        )
        first.note("newer")
        first.sync()
        second.sync("useDeviceBtn")
        assert "changed again" in second.status()
        assert second.sync("useRemoteBtn")["notes"]["12"] == "newer"
        assert second.p.evaluate('SongLeaderStore.recovery().notes["12"]') == "tablet"
        say(
            "PASS conflict pause, stale choice rejected, reviewed version restored, prior copy recoverable"
        )
        before = first.read(u)
        active_fields = inspect(u, "v3")["fields"]
        assert first.verify_legacy_client_denial(u) == [
            "permission-denied",
            "permission-denied",
        ]
        assert first.read(u) == before
        say(
            "PASS v2 overwrite and physical delete refused by rules, document unchanged"
        )
        second.offline(True)
        second.fav(19)
        first.sync("cloudDeleteBtn")
        marker = first.read(u)
        assert marker["status"] == "deleted" and "data" not in marker
        assert first.read(u, "main") == {"error": "permission-denied"}
        assert (
            marker["epoch"] != before["epoch"]
            and marker["revision"] == before["revision"] + 1
        )
        second.offline(False)
        second.p.wait_for_function("cloudSyncStatus.textContent.includes('deleted')")
        assert first.read(u) == marker
        say("PASS metadata-only deletion and stale offline profile cannot republish")
        first.sync()
        first.sync("resumeCloudBtn")
        new = first.read(u)
        assert (
            new["epoch"] != marker["epoch"]
            and new["status"] == "active"
            and "19" not in new["data"]["favorites"]
        )
        second.sync()
        assert "restarted" in second.status() or "deleted" in second.status()
        assert second.p.evaluate("useDeviceBtn.classList.contains('hidden')")
        say("PASS deliberate re-enrollment and old-device guard")
        second.click("cloudSignOutBtn")
        second.p.wait_for_function(
            "window.SongLeaderStore?.uid===null && !!window.SongLeaderCloud && !cloudSignedOutBox.classList.contains('hidden')"
        )
        assert second.data()["favorites"] == []
        assert second.account(acctB) == v
        assert second.open(v)["favorites"] == [] and second.read(v) is None
        say("PASS sign-out and account switch restore an empty guest and empty B")
        first.sync("cloudDeleteBtn")
        last = first.read(u)
        assert last["status"] == "deleted" and "data" not in last
        assert all(not client.err for client in [first, second, other])
        say("PASS final deletion marker holds no library payload, zero page errors")
        preview_test(b, disposable(), made, active_fields, other, False)
        preview_test(b, disposable(), made, inspect(u, "v3")["fields"], other, True)
    except Exception:
        for client in [first, second, other]:
            try:
                say("State", client.status()[:82])
            except:
                pass
            say("calls", str(dict(client.audit))[:330])
        raise
    finally:
        for client in [first, second, other]:
            client.close()
        for pair, uid in made:
            clean = Client(b)
            try:
                assert clean.account(pair, drop=uid) == uid
                say("PASS removed disposable Auth identity")
            except Exception:
                raise RuntimeError("Demo account cleanup failed")
            finally:
                clean.close()


if __name__ == "__main__":
    try:
        with sync_playwright() as pw:
            b = pw.chromium.launch(
                executable_path=os.environ.get("CHROME") or None,
                args=[
                    "--no-proxy-server",
                    "--host-resolver-rules=MAP * ~NOTFOUND,EXCLUDE 127.0.0.1",
                    "--disable-background-networking",
                ],
            )
            try:
                suite(b)
            finally:
                b.close()
    except Exception as e:
        if isinstance(e, AssertionError): say("Check failed", str(e)[:120])
        say(
            type(e).__name__,
            [
                (x.name, x.lineno)
                for x in traceback.extract_tb(e.__traceback__)
                if x.filename.endswith("rehearse.py")
            ],
        )
        sys.exit(1)
