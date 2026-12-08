"""v0.20 real Service Worker auto-update check (Chromium, local HTTP, no manual refresh).

A local server first serves this build (version X). After the app is installed and
controlled by its service worker, the server switches to an identical build whose
version is X+'.9' (a simulated GitHub Pages deploy). The page is never reloaded by
the test; the app must do it itself:
  1. idle app             -> reloads by itself into the new version,
  2. metronome playing    -> no reload, banner explains why; after STOP -> reloads,
  3. MY FILE file open    -> no reload (file would be lost), banner; tapping
                             '지금 업데이트' reloads immediately.
Does not test iOS Safari's background/resume timing.
"""
import functools, http.server, socketserver, threading, shutil, tempfile, re, math, struct, json
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent
BASE_VER = re.search(r"const VERSION = '([^']+)'", (ROOT / 'sw.js').read_text(encoding='utf-8')).group(1)
NEW_VER = BASE_VER + '.9'

class SwitchableHandler(http.server.SimpleHTTPRequestHandler):
    root = None
    def __init__(self, *a, **k): super().__init__(*a, directory=str(SwitchableHandler.root), **k)
    def log_message(self, *a): pass
    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache'); super().end_headers()

def build_new(src):
    dst = Path(tempfile.mkdtemp()) / 'new'
    shutil.copytree(src, dst, ignore=shutil.ignore_patterns('.git', '__pycache__', 'HISTORICAL_TESTS', 'PROJECT_HISTORY', 'QA_*.png'))
    v = re.escape(BASE_VER)
    for name, pats in {'sw.js': [(rf"const VERSION = '{v}'", f"const VERSION = '{NEW_VER}'")],
                       'app.js': [(rf"APP_VERSION='{v}'", f"APP_VERSION='{NEW_VER}'"), (rf"\?v={v}'", f"?v={NEW_VER}'")],
                       'index.html': [(rf'\?v={v}"', f'?v={NEW_VER}"'), (rf'>v{v}<', f'>v{NEW_VER}<')]}.items():
        t = (dst / name).read_text(encoding='utf-8')
        for a, b2 in pats:
            t, n = re.subn(a, b2, t); assert n, (name, a)
        (dst / name).write_text(t, encoding='utf-8')
    return dst

def wav():
    p = Path(tempfile.mkdtemp()) / 'song.wav'; n = 22050 * 4
    p.write_bytes(b'RIFF' + struct.pack('<I', 36 + n * 2) + b'WAVEfmt ' + struct.pack('<IHHIIHH', 16, 1, 1, 22050, 44100, 2, 16) + b'data' + struct.pack('<I', n * 2) + b''.join(struct.pack('<h', int(6000 * math.sin(i / 6))) for i in range(n)))
    return p

def version(pg):
    try: return pg.evaluate("window.BeatronomeAPI?.getVersion?.()")
    except Exception: return None

def wait_version(pg, v, ms):
    for _ in range(ms // 250):
        pg.wait_for_timeout(250)
        if version(pg) == v: return True
    return False

def scenario(browser, base, new_dir, setup, name):
    SwitchableHandler.root = ROOT
    ctx = browser.new_context(viewport={'width': 390, 'height': 844}, service_workers='allow')
    pg = ctx.new_page(); errors = []; pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.add_init_script("try{localStorage.setItem('beatronome-onboarding-done','1');localStorage.setItem('beatronome-onboarded-v11','1');}catch(e){}")
    navs = []; pg.on('framenavigated', lambda f: f == pg.main_frame and navs.append(f.url))
    pg.goto(base + '/index.html', wait_until='load')
    pg.evaluate("()=>{const o=document.getElementById('onboardingOverlay');if(o)o.style.setProperty('display','none','important');}")
    # First visit installs the worker; an installed app is controlled from its
    # next launch on, so simulate that launch once (this is not the update).
    pg.evaluate("navigator.serviceWorker.ready.then(()=>true)")
    pg.reload(wait_until='load')
    pg.evaluate("()=>{const o=document.getElementById('onboardingOverlay');if(o)o.style.setProperty('display','none','important');}")
    for _ in range(80):  # controlling + offline cache complete
        pg.wait_for_timeout(250)
        if pg.evaluate("!!navigator.serviceWorker.controller") and pg.evaluate("document.getElementById('offlineReadyTitle')?.textContent.includes('READY')"): break
    assert pg.evaluate("!!navigator.serviceWorker.controller"), 'app not controlled by its service worker'
    assert version(pg) == BASE_VER, version(pg)
    loads_before = len(navs)
    result = setup(pg)  # put the app in the scenario's state
    SwitchableHandler.root = new_dir  # simulated deploy
    pg.evaluate("window.dispatchEvent(new Event('online'))")  # same path as returning to the app
    out = {'scenario': name}
    out.update(result(pg) if callable(result) else {})
    out['final_version'] = version(pg); out['reloads'] = len(navs) - loads_before; out['errors'] = errors
    ctx.close()
    return out

def main():
    new_dir = build_new(ROOT); song = wav()
    srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), SwitchableHandler); srv.daemon_threads = True
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f'http://127.0.0.1:{srv.server_address[1]}'
    results = []
    with sync_playwright() as p:
        b = p.chromium.launch(headless=True, args=['--no-sandbox', '--autoplay-policy=no-user-gesture-required'])

        def idle(pg):
            def check(pg):
                ok = wait_version(pg, NEW_VER, 20000)
                d = {} if ok else pg.evaluate("({banner:document.getElementById('appUpdateBanner').className+' '+document.getElementById('appUpdateBanner').textContent,key:sessionStorage.getItem('beatronome-update-reload-for'),active:document.activeElement&&document.activeElement.tagName+'#'+document.activeElement.id,blocker:window.BeatronomeBackingAPI?.getUpdateBlocker?.(),title:document.getElementById('appUpdateTitle')?.textContent})")
                return {'updated_without_manual_refresh': ok, 'diag': d}
            return check
        results.append(scenario(b, base, new_dir, idle, 'idle'))

        def playing(pg):
            pg.click('#playButton'); pg.wait_for_timeout(400)
            assert pg.evaluate('window.BeatronomeAPI.isPlaying()')
            def check(pg):
                pg.wait_for_timeout(9000)
                held = version(pg) == BASE_VER and pg.evaluate('window.BeatronomeAPI.isPlaying()')
                banner = pg.evaluate("(()=>{const b=document.getElementById('appUpdateBanner');return b&&!b.classList.contains('hidden')?b.textContent:''})()")
                pg.click('#playButton')  # STOP
                after = wait_version(pg, NEW_VER, 15000)
                return {'kept_playing_no_reload': held, 'banner': banner, 'updated_after_stop': after}
            return check
        results.append(scenario(b, base, new_dir, playing, 'metronome playing'))

        def local_file(pg):
            pg.evaluate("window.BeatronomeAPI.switchTab('practice')")
            pg.evaluate("document.getElementById('backingSourceTabs').querySelector('[data-source=local]').click()")
            pg.set_input_files('#backingFile', str(song)); pg.wait_for_timeout(600)
            def check(pg):
                pg.wait_for_timeout(9000)
                held = version(pg) == BASE_VER
                banner = pg.evaluate("(()=>{const b=document.getElementById('appUpdateBanner');return b&&!b.classList.contains('hidden')?b.textContent:''})()")
                diag = pg.evaluate("({blocker:window.BeatronomeBackingAPI?.getUpdateBlocker?.(),ctrl:!!navigator.serviceWorker.controller,ver:window.BeatronomeAPI?.getVersion?.()})")
                if banner: pg.click('#appUpdateNow')
                after = wait_version(pg, NEW_VER, 15000)
                return {'kept_open_file_no_reload': held, 'banner': banner, 'updated_on_button': after, 'diag': diag}
            return check
        results.append(scenario(b, base, new_dir, local_file, 'MY FILE open'))
        b.close()
    srv.shutdown()
    print(json.dumps(results, ensure_ascii=False, indent=1))
    r0, r1, r2 = results
    assert r0['updated_without_manual_refresh'] and r0['final_version'] == NEW_VER, r0
    assert r1['kept_playing_no_reload'] and '메트로놈 재생 중' in r1['banner'] and r1['updated_after_stop'], r1
    assert r2['kept_open_file_no_reload'] and 'MY FILE' in r2['banner'] and r2['updated_on_button'], r2
    for r in results: assert not r['errors'], r
    print(f'QA_V020_AUTO_UPDATE: 3/3 PASS ({BASE_VER} -> {NEW_VER}: idle auto-reload, deferred while playing, deferred with open file + button)')

if __name__ == '__main__':
    main()
