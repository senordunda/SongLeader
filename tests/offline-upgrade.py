"""Run once per SL_PREVIOUS checkout (v64, v66, v67, v68, v71, v72 and v74). Local worker, no external network."""
from pathlib import Path
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from urllib.parse import urlsplit
from threading import Thread
from tempfile import TemporaryDirectory
from collections import Counter
import json, os, mimetypes, hashlib
from playwright.sync_api import sync_playwright

candidate = Path(__file__).resolve().parents[1]
if not __debug__:
    raise RuntimeError("Assertions must be enabled.")
previous = Path(os.environ['SL_PREVIOUS']).resolve()
old = (previous / "sw.js").read_text()
versions = [v for v in ('64', '66', '67', '68', '71', '72', '74') if f"songleader-core-v{v}'" in old]
if len(versions) != 1:
    raise RuntimeError("Set SL_PREVIOUS to a checkout of the v64, v66, v67, v68, v71, v72 or v74 client.")
version = versions[0]
review = version in ('66', '67', '68', '71', '72', '74')
previous_cache = 'songleader-core-v' + version
chrome = os.getenv("CHROME") or None
current = previous
# In synthetic mode neither checkout needs any real hymn data.
synthetic = os.getenv("SL_SYNTHETIC") == "1"
catalogs = {}
if synthetic:
    for book in ("pftl", "cgsh", "hfw", "phss", "sc21", "sfp", "sfwp", "sotc", "ss"):
        prefix = "" if book == "pftl" else book + ":"
        catalogs[book + "_hymns.json"] = json.dumps([
            dict(id=prefix + str(i), number=i, number_str=str(i),
                 title=f"Fixture {i}", has_scan=False)
            for i in range(1, 901)
        ]).encode()

requests, blocked, errors = [], Counter(), []
out = {'previous_version':version, 'synthetic_catalogs':synthetic, 'source_sha256':{f:hashlib.sha256((candidate/f).read_bytes()).hexdigest() for f in ['sw.js','index.html','cloud-plan.js','backup-size.js','cloud-target.js','app.js','library-store.js','library-merge.js','cloud-sync.js']}}
class LocalServer(BaseHTTPRequestHandler):
    def do_GET(self):
        path = urlsplit(self.path).path.lstrip('/') or 'index.html'
        requests.append([current.name,path])
        if path == 'seed':
            payload,typ=b'<!doctype html><title>Local fixture</title>', 'text/html'
        elif path in catalogs:
            payload,typ=catalogs[path],'application/json'
        elif path in {'pd_lyrics.json','pd_midi_index.json'}:
            payload,typ=b'{}','application/json'
        elif path in {'app.js','sw.js','index.html','cloud-sync.js','library-store.js','library-merge.js','cloud-plan.js','backup-size.js','cloud-target.js','styles.css','favicon.ico','icon-192.png','icon-512.png','logo-wide.png','manifest.json','vendor/soundfont-player.min.js','pd_lyrics.json','pd_midi_index.json'} or path in {x.name for x in current.glob('*_hymns.json')}:
            payload,typ=(current/path).read_bytes(),mimetypes.guess_type(path)[0] or 'application/octet-stream'
        else:
            self.send_error(404)
            return
        self.send_response(200)
        self.send_header('Content-Type',typ)
        self.send_header('Cache-Control','no-store')
        self.send_header('Content-Length',str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)
    def log_message(self,*args): pass

server=ThreadingHTTPServer(('127.0.0.1',0),LocalServer)
url='http://127.0.0.1:'+str(server.server_port)+'/'
Thread(target=server.serve_forever,daemon=True).start()

def block_external(route):
    if route.request.url.startswith(url):
        route.continue_()
    else:
        blocked[urlsplit(route.request.url).hostname]+=1
        route.abort('blockedbyclient')

def launch(pw, profile, offline=False):
    ctx=pw.chromium.launch_persistent_context(
        str(profile), executable_path=chrome, headless=True,timeout=10000,
        args=['--disable-background-networking','--disable-sync','--disable-quic',
              '--host-resolver-rules=MAP * ~NOTFOUND,EXCLUDE 127.0.0.1',
              '--proxy-server=http://127.0.0.1:9','--proxy-bypass-list=127.0.0.1'],
        viewport=({'width':390,'height':844} if review else {'width':1280,'height':900}), offline=offline, service_workers='allow')
    ctx.set_default_timeout(12000)
    ctx.route('**/*',block_external)
    page=ctx.pages[0]
    page.on('pageerror',lambda exc: errors.append(str(exc)))
    out['browser']=ctx.browser.version
    return ctx,page

def ready(p):
    p.wait_for_function('document.querySelectorAll("#hymnList .hymn-row").length===900')
    p.wait_for_function('navigator.serviceWorker.controller !== null')
    p.wait_for_function('navigator.serviceWorker.controller.state==="activated"')

def check(p):
    return p.evaluate("""async ()=>{
        const record=window.SongLeaderStore?.checkpoint();
        const d=window.SongLeaderCloudBridge.getBackupPayload().data;
        return {
          online:navigator.onLine,
          controlled:!!navigator.serviceWorker.controller,
          caches:await caches.keys(),
          version:document.querySelector('script[src^="app.js"]').getAttribute('src'),
          count:document.querySelectorAll('#hymnList .hymn-row').length,
          activeUid:window.SongLeaderStore?.uid||null,
          favorites:d.favorites, notes:d.setlists.map(sl=>sl.notes),
          language:d.uiLanguage,
          recovery:window.SongLeaderStore?.recovery()?.favorites,
          checkpointEpoch:record?.epoch,
          historyCount:d.history.length,
          checkpointRevision:record?.revision,
          checkpointFavorites:record?.base?.favorites,
          checkpointNotes:record?.base?.setlists.map(sl=>sl.notes),
          cloudMessage:document.getElementById('cloudAvailability')?.textContent,
          signInBoxHidden:document.getElementById('cloudSignedOutBox')?.classList.contains('hidden'),
          signOutBoxHidden:document.getElementById('cloudSignedInBox')?.classList.contains('hidden'),
          profileCurrent:window.SongLeaderStore?.current(),
          errorsVisible:!document.getElementById('loadErrorBanner')?.classList.contains('hidden')
        }
    }""")

def check_assets(p):
    return p.evaluate("""async ()=> {
      const name=(await caches.keys()).find(k=>k.startsWith("songleader-core-"));
      const c=await caches.open(name);
      const entries=(await c.keys()).map(k=>k.url.substring(location.origin.length)).sort();
      return {name,entries};
    }""")

def seed_account(p):
    # Simulate a known local account record, without performing any Auth action.
    p.evaluate("""()=>{
       localStorage['songleader.library.v1.fixture']=JSON.stringify({values:{
          pftl_onboarded_v1:'true',songleader_onboarding_seen_v1:'1'
       },checkpoint:null});
       localStorage['songleader.active-account.v1']='fixture';
    }""")
    p.reload()
    ready(p)
    p.evaluate("""async ()=>{
      const data=structuredClone(SongLeaderPlan.defaults);
      data.favorites=['45'];
      data.uiLanguage='es';
      data.setlists=[{id:'synthetic',name:'Sunday AM',date:'2026-12-27',loggedAt:null,notes:'Original',items:[
        {hymnId:'778',slot:'Opening',cue:'First'},{hymnId:'501',slot:'Closing',cue:'Last'}
      ]}];
      data.history=[{id:'hist_1',date:'2026-12-27',hymnId:'45',service:'AM',createdAt:123}];
      SongLeaderStore.saveRecovery({...data, favorites:['15']});
      await SongLeaderCloudBridge.applyCloudData(data,{base:data,revision:11,epoch:'1'.repeat(32)});
    }""")

def show_service(p):
    p.locator('[data-tab="setlists"]').click()
    p.locator('.setlist-card[data-setlist-id="synthetic"]').click()

def lead_service(p):
    p.locator('#startPodiumBtn').click()
    assert '778' in p.inner_text('#detailNumber')
    p.locator('#runnerNextBtn').click()
    assert_in_service(p)

def assert_in_service(p):
    assert p.evaluate('SongLeaderCloudBridge.inService()')
    assert '2 of 2' in p.inner_text('#runnerPosLabel')
    assert '501' in p.inner_text('#detailNumber')

def verify_cached_sources(p):
    # Cache key names alone do not rule out a response body from an older deployment.
    actual = p.evaluate("""async () => {
        const cache = await caches.open("songleader-core-v75");
        const hashes = {};
        for (const req of await cache.keys()) {
          const path = new URL(req.url).pathname.slice(1) || 'index.html';
          if (!path.endsWith('.js') && !path.endsWith('.html') && !path.endsWith('.css')) continue;
          const payload = await (await cache.match(req)).arrayBuffer();
          const h = await crypto.subtle.digest('SHA-256', payload);
          hashes[req.url.slice(location.origin.length)] =
            Array.from(new Uint8Array(h), b => b.toString(16).padStart(2, '0')).join('');
        }
        return hashes;
    }""")
    assert '/' in actual and '/index.html' in actual and '/styles.css?v=75' in actual
    for key, digest in actual.items():
        name = urlsplit(key).path.lstrip('/') or 'index.html'
        assert digest == hashlib.sha256((candidate / name).read_bytes()).hexdigest(), key
    out['verified_cached_sources'] = len(actual)

def main(pw,profile):
    global current
    c,p=launch(pw,profile)
    p.goto(url+'seed')
    p.evaluate("""()=>{
       localStorage.pftl_onboarded_v1='true';
       localStorage.songleader_onboarding_seen_v1='1';
       localStorage.pftl_favorites_v1='["12"]';
       localStorage.pftl_notes_v1='{"12":"Legacy guest"}';
       localStorage.pftl_last_cloud_sync_v1='2026-12-27T11:00:00.000Z';
    }""")
    p.goto(url+'index.html')
    ready(p)
    out['previous_guest']=check(p)
    assert previous_cache in out['previous_guest']['caches']
    assert out['previous_guest']['favorites'] == ['12']
    if review:
        seed_account(p)
        show_service(p)
        p.locator('#setlistNotesInput').fill('Unsynced before update')
        before_checkpoint = p.evaluate("SongLeaderStore.checkpoint()")
        before_recovery = p.evaluate("SongLeaderStore.recovery()")
        before_data = p.evaluate("SongLeaderCloudBridge.getBackupPayload().data")
        assert before_data['setlists'][0]['notes'] == 'Unsynced before update'
        assert before_checkpoint['base']['setlists'][0]['notes'] == 'Original'
        lead_service(p)
        out['previous_account'] = check(p)
    p.evaluate("""async ()=>{
      await (await caches.open('songleader-sheets-v1')).put('/future-sheet',new Response('sheet'));
      await (await caches.open('unrelated-smoke')).put('/test',new Response('other'));
      window.controlChanges=0;
      navigator.serviceWorker.addEventListener('controllerchange',()=>controlChanges++);
    }""")
    if version in ('68', '71', '72', '74'):
        paused = p.evaluate("""() => {
            const record = JSON.parse(localStorage['songleader.library.v1.fixture']);
            record.checkpoint = {paused: 'deleted'};
            record.values.pftl_favorites_v1 = '["18"]';
            return localStorage['songleader.library.v1.paused'] = JSON.stringify(record);
        }""")
    current=candidate
    p.evaluate("navigator.serviceWorker.ready.then(r=>r.update()).then(()=>true)")
    p.wait_for_function("window.controlChanges>0")
    for _ in range(60):
        names=p.evaluate('caches.keys()')
        if previous_cache not in names and 'songleader-core-v75' in names: break
        p.wait_for_timeout(100)
    else: raise AssertionError('stale core caches '+str(names))
    out['while_v75_activated']=check(p)
    assert out['while_v75_activated']['version']=='app.js?v=' + version
    if review:
        assert_in_service(p)
        p.locator('#runnerPrevBtn').click()
        assert '778' in p.inner_text('#detailNumber')
        p.locator('#runnerCloseBtn').click()
        out['service_uninterrupted'] = True
    # Already installed v64 copies pre-dating this notice also remain safe
    # under the backend rules. Only updated v64 pages can display this UI.
    if p.locator('#updateAvailable').count():
        p.locator('#updateAvailable').wait_for(state='visible')
        with p.expect_download() as export:
            p.locator('#updateExport').click()
        exported = json.loads(export.value.path().read_text())['data']
        if review:
            assert exported == before_data
        else:
            assert exported['favorites'] == ['12']
        out['legacy_export']=True
    if review:
        assert out.get('legacy_export')
    out['v75_assets']=check_assets(p)
    verify_cached_sources(p)
    assert out['v75_assets']['name']=='songleader-core-v75'
    assert len([u for u in out['v75_assets']['entries'] if u.endswith('_hymns.json')])==9
    assert all('/'+js+'.js?v=75' in out['v75_assets']['entries'] for js in ['app','library-store','library-merge','cloud-plan','cloud-sync','backup-size','cloud-target'])
    if out.get('legacy_export'):
        with p.expect_navigation():
            p.locator('#updateReload').click()
    else: p.reload()
    ready(p)
    assert p.locator('#updateAvailable').is_hidden()
    out['v75_after_reload']=check(p)
    assert out['v75_after_reload']['version']=='app.js?v=75'
    assert p.evaluate("!!window.SongLeaderMerge && !!window.SongLeaderPlan")
    assert p.evaluate("caches.match('/future-sheet').then(r=>!!r)")
    assert p.evaluate("caches.match('/test').then(r=>!!r)")
    if not review:
        assert out['v75_after_reload']['favorites'] == ['12']
        seed_account(p)
    else:
        assert out['v75_after_reload']['notes'] == ['Unsynced before update']
        assert p.evaluate("SongLeaderStore.checkpoint()") == before_checkpoint
        assert p.evaluate("SongLeaderStore.recovery()") == before_recovery
        assert p.evaluate("SongLeaderCloudBridge.getBackupPayload().data") == before_data
    out['stored_account']=check(p)
    assert out['stored_account']['favorites']==['45']
    assert out['stored_account']['checkpointRevision']==11
    # A different account may have seen a confirmed deletion before the
    # upgrade. Its device-only edits and pause must survive worker turnover.
    if version in ('68', '71', '72', '74'):
        assert p.evaluate("localStorage.getItem('songleader.library.v1.paused')") == paused
    c.close()
    # Shut down the origin as well as putting each new browser in offline mode.
    server.shutdown()
    server.server_close()
    state_count=len(requests)
    for turn in (1,2):
        c,p=launch(pw,profile,offline=True)
        response=p.goto(url+'index.html')
        ready(p)
        result=check(p)
        result['fromWorker']=response.from_service_worker
        out['cold_offline_'+str(turn)]=result
        assert result['count']==900 and not result['online'] and result['fromWorker']
        assert result['version']=='app.js?v=75'
        assert result['checkpointEpoch']=='1'*32 and result['checkpointRevision']==11
        assert result['language']=='es' and result['recovery']==['15']
        assert result['activeUid']=='fixture'
        if review:
            assert p.evaluate("SongLeaderStore.checkpoint()") == before_checkpoint
            assert p.evaluate("SongLeaderStore.recovery()") == before_recovery
        assert result['checkpointNotes']==['Original']
        assert result['checkpointFavorites']==['45']
        assert result['historyCount']==1 and result['profileCurrent']
        assert p.is_visible('#syncNotice')
        assert p.evaluate('!leaveOfflineBtn.classList.contains("hidden")')
        if turn==1:
            assert result['notes'] == (['Unsynced before update'] if review else ['Original'])
            p.locator('#hymnList .hymn-row[data-id="1"]').click()
            p.locator('#detailFavBtn').click()
            if review:
                p.locator('#backToListBtn').click()
            show_service(p)
            p.locator('#setlistNotesInput').fill('Saved offline')
            out['offline_after_edit']=check(p)
        else:
            assert result['favorites']==['45','1']
            assert result['notes']==['Saved offline']
            stored=p.evaluate("""()=>{
               const saved=JSON.parse(localStorage['songleader.library.v1.fixture']);
               return {
                 guest:JSON.parse(localStorage.pftl_favorites_v1),
                 account:JSON.parse(saved.values.pftl_favorites_v1),
                 plan:JSON.parse(saved.values.pftl_setlists_v1)[0].notes
               }
            }""")
            assert stored['guest']==['12']
            assert stored['account']==['45','1'] and stored['plan']=='Saved offline'
            out['storage']=stored
            show_service(p)
            lead_service(p)
            p.locator('#runnerPrevBtn').click()
            assert '778' in p.inner_text('#detailNumber')
            out['cold_service_navigation'] = True
            root=p.goto(url)
            ready(p)
            out['root_offline']=root.from_service_worker
            assert root.from_service_worker
            if version in ('68', '71', '72', '74'):
                assert p.evaluate("localStorage.getItem('songleader.library.v1.paused')") == paused
                p.evaluate("localStorage.setItem('songleader.active-account.v1','paused')")
                assert p.goto(url + '?utm_source=offline').from_service_worker
                ready(p)
                other = check(p)
                assert other['favorites'] == ['18'] and other['activeUid'] == 'paused'
                assert p.evaluate('SongLeaderStore.checkpoint()') == {'paused': 'deleted'}
                assert other['profileCurrent'] and not other['online']
                out['other_account_delete_pause_preserved'] = True
        c.close()
    assert len(requests)==state_count
    out['requests_after_server_shutdown']=len(requests)-state_count
    assert blocked['www.gstatic.com']>0
    assert not errors,errors

try:
    with TemporaryDirectory() as folder, sync_playwright() as pw:
        main(pw,Path(folder)/'profile')
    out['status']='pass'
finally:
    out['externals_aborted']=dict(blocked)
    out['exceptions']=errors
    print(json.dumps(out,indent=2))
