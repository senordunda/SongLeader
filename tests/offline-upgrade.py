"""Local service-worker integration check. No direct or proxied internet traffic."""
from pathlib import Path
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from urllib.parse import urlsplit
from threading import Thread
from tempfile import TemporaryDirectory
from collections import Counter
import json, os, mimetypes, hashlib
from playwright.sync_api import sync_playwright

v66 = Path(__file__).resolve().parents[1]
v64 = Path(os.environ['SL_PREVIOUS']).resolve()
if not (v64 / "sw.js").is_file() or "songleader-core-v64" not in (v64 / "sw.js").read_text():
    raise RuntimeError("Set SL_PREVIOUS to a checkout of the v64 client.")
chrome = os.getenv("CHROME") or None
current = v64
requests, blocked, errors = [], Counter(), []
out = {'source_sha256':{f:hashlib.sha256((v66/f).read_bytes()).hexdigest() for f in ['sw.js','index.html','cloud-plan.js','backup-size.js','cloud-target.js','app.js','library-store.js','library-merge.js','cloud-sync.js']}}
class LocalServer(BaseHTTPRequestHandler):
    def do_GET(self):
        path = urlsplit(self.path).path.lstrip('/') or 'index.html'
        requests.append([current.name,path])
        if path == 'seed':
            payload,typ=b'<!doctype html><title>Local fixture</title>', 'text/html'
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
        viewport={'width':1280,'height':900}, offline=offline, service_workers='allow')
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
    out['v64']=check(p)
    assert 'songleader-core-v64' in out['v64']['caches']
    p.evaluate("""async ()=>{
      await (await caches.open('songleader-sheets-v1')).put('/future-sheet',new Response('sheet'));
      await (await caches.open('unrelated-smoke')).put('/test',new Response('other'));
      window.controlChanges=0;
      navigator.serviceWorker.addEventListener('controllerchange',()=>controlChanges++);
    }""")
    current=v66
    p.evaluate("navigator.serviceWorker.ready.then(r=>r.update()).then(()=>true)")
    p.wait_for_function("window.controlChanges>0")
    for _ in range(60):
        names=p.evaluate('caches.keys()')
        if 'songleader-core-v64' not in names and 'songleader-core-v66' in names: break
        p.wait_for_timeout(100)
    else: raise AssertionError('stale core caches '+str(names))
    out['v64_while_v66_activated']=check(p)
    assert out['v64_while_v66_activated']['version']=='app.js?v=64'
    # Already installed v64 copies pre-dating this notice also remain safe
    # under the backend rules. Only updated v64 pages can display this UI.
    if p.locator('#updateAvailable').count():
        p.locator('#updateAvailable').wait_for(state='visible')
        with p.expect_download() as export:
            p.locator('#updateExport').click()
        assert json.loads(export.value.path().read_text())['data']['favorites']==['12']
        out['legacy_export']=True
    out['v66_assets']=check_assets(p)
    assert out['v66_assets']['name']=='songleader-core-v66'
    assert len([u for u in out['v66_assets']['entries'] if u.endswith('_hymns.json')])==9
    assert all('/'+js+'.js?v=66' in out['v66_assets']['entries'] for js in ['app','library-store','library-merge','cloud-plan','cloud-sync','backup-size','cloud-target'])
    if out.get('legacy_export'):
        with p.expect_navigation():
            p.locator('#updateReload').click()
    else: p.reload()
    ready(p)
    assert p.locator('#updateAvailable').is_hidden()
    out['v66_guest']=check(p)
    assert out['v66_guest']['favorites']==['12']
    assert out['v66_guest']['version']=='app.js?v=66'
    assert p.evaluate("!!window.SongLeaderMerge && !!window.SongLeaderPlan")
    assert p.evaluate("caches.match('/future-sheet').then(r=>!!r)")
    assert p.evaluate("caches.match('/test').then(r=>!!r)")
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
      data.setlists=[{id:'synthetic',name:'Sunday AM',date:'2026-12-27',loggedAt:null,notes:'Original',items:[
        {hymnId:'45',slot:'Opening',cue:'One verse'},{type:'element',element:'Prayer',cue:'Test'}
      ]}];
      data.history=[{id:'hist_1',date:'2026-12-27',hymnId:'45',service:'AM',createdAt:123}];
      await SongLeaderCloudBridge.applyCloudData(data,{base:data,revision:11,epoch:'1'.repeat(32)});
    }""")
    out['stored_account']=check(p)
    assert out['stored_account']['favorites']==['45']
    assert out['stored_account']['checkpointRevision']==11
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
        assert result['checkpointRevision']==11
        assert result['checkpointNotes']==['Original']
        assert result['checkpointFavorites']==['45']
        assert result['historyCount']==1 and result['profileCurrent']
        assert p.is_visible('#syncNotice')
        assert p.evaluate('!leaveOfflineBtn.classList.contains("hidden")')
        if turn==1:
            p.locator('#hymnList .hymn-row[data-id="1"]').click()
            p.locator('#detailFavBtn').click()
            p.locator('[data-tab="setlists"]').click()
            p.locator('.setlist-card').click()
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
            out['storage']=stored
            root=p.goto(url)
            ready(p)
            out['root_offline']=root.from_service_worker
            assert root.from_service_worker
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
