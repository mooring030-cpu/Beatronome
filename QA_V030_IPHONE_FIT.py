"""Beatronome v0.30: metronome console on real phone conditions (Chromium emulation, local HTTP).
Safe areas, the installed-app window that ends above the home bar, 1-16 beats, and iOS-like default button padding.
Usage: python3 QA_V030_IPHONE_FIT.py [ROOT]"""
import sys, json, threading, functools, http.server, socketserver
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parent


class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        if 'beatronome.bundle.css' in self.path:  # simulate the iOS default: a UA-like rule before every author rule
            b = (b':where(button){padding:0 1em}\n' + (ROOT / 'beatronome.bundle.css').read_bytes())
            self.send_response(200); self.send_header('Content-Type', 'text/css'); self.send_header('Content-Length', str(len(b))); self.end_headers(); self.wfile.write(b); return
        super().do_GET()


# name, width, window height, screen height, safe top, safe bottom
VIEWS = [('12-mini app (user photo)', 375, 762, 812, 50, 34), ('12-mini app full', 375, 812, 812, 50, 34), ('12-mini Safari', 375, 629, 812, 0, 0), ('SE app', 375, 667, 667, 20, 0), ('SE Safari', 375, 553, 667, 0, 0),
         ('13/14 app', 390, 844, 844, 47, 34), ('13/14 app short', 390, 797, 844, 47, 34), ('15 app', 393, 852, 852, 59, 34), ('16 Pro app', 402, 874, 874, 62, 34), ('Pro Max app', 430, 932, 932, 59, 34), ('Pro Max app short', 430, 873, 932, 59, 34), ('small Android', 320, 568, 568, 0, 0), ('Android', 360, 740, 780, 0, 0)]
JS = r"""()=>{const o=[],R=e=>e.getBoundingClientRect(),q=s=>document.querySelector(s),main=R(q('.m22-main')),nav=R(q('.bottom-nav'));
for(const s of ['#minusBpm','#playButton','#plusBpm','#bpmValue','#beatGrid','#tempoName','#bpmLock','#homeLogoButton']){const r=R(q(s));if(r.top<main.top-.5||r.bottom>main.bottom+.5||r.left<main.left-.5||r.right>main.right+.5)o.push(s+' outside the console by '+Math.round(Math.max(r.bottom-main.bottom,main.top-r.top,r.right-main.right)));}
const play=R(q('#playButton')),grid=R(q('#beatGrid')),bpm=R(q('#bpmValue'));if(play.height<64)o.push('START '+play.height);if(grid.bottom>bpm.top+6)o.push('beats over BPM');if(grid.height<40)o.push('beats '+grid.height);
const cells=[...document.querySelectorAll('.m22-stepper>*,.m22-seg button,.m22-action,.m22-tap')].filter(e=>e.offsetParent&&!e.matches('select'));
for(const e of cells){const r=R(e),p=R(e.parentElement);if(r.right>p.right+1||r.left<p.left-1)o.push((e.id||e.textContent.trim())+' wider than its cell');}
for(const row of document.querySelectorAll('.m22-stepper,.m22-seg,.m22-actions')){const k=[...row.children].filter(e=>e.offsetParent&&R(e).width>2).map(R);for(let i=1;i<k.length;i++)if(k[i].left<k[i-1].right-1&&k[i].top<k[i-1].bottom-1)o.push('overlap in '+row.className);}
const cut=[...document.querySelectorAll('.m22-action b')].filter(e=>e.offsetParent&&e.scrollWidth>e.clientWidth+1).map(e=>e.textContent);if(cut.length&&innerWidth>=375)o.push('cut '+cut);
if(document.documentElement.scrollWidth>innerWidth)o.push('sideways scroll');
window.scrollTo(0,1e5);const last=[...document.querySelectorAll('.m22-side>*')].filter(e=>e.offsetParent).pop();if(R(last).bottom>nav.top+1)o.push('last row under the menu');const scroll=Math.round(scrollY);window.scrollTo(0,0);
return {o,scroll,main:Math.round(main.height),play:Math.round(play.height),beats:Math.round(grid.height)};}"""


def main():
    srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(Q, directory=str(ROOT))); srv.daemon_threads = True
    threading.Thread(target=srv.serve_forever, daemon=True).start(); url = f'http://127.0.0.1:{srv.server_address[1]}/index.html'; bad = n = 0
    with sync_playwright() as p:
        b = p.chromium.launch()
        for name, w, h, sh, top, bot in VIEWS:
            for beats in (2, 4, 7, 16):
                c = b.new_context(viewport={'width': w, 'height': h}, screen={'width': w, 'height': sh}, is_mobile=True, has_touch=True, service_workers='block'); g = c.new_page()
                s = json.dumps({'bpm': 160, 'beatsPerBar': beats, 'pattern': ['accent'] + ['normal'] * (beats - 1), 'playbackMode': 'metro'})
                g.add_init_script(("Object.defineProperty(navigator,'standalone',{value:true});" if 'app' in name else '') + "localStorage.setItem('beatronome-onboarding-done','1');localStorage.setItem('beatronome-settings-v3',%s)" % json.dumps(s))
                c.new_cdp_session(g).send('Emulation.setSafeAreaInsetsOverride', {'insets': {'top': top, 'bottom': bot, 'left': 0, 'right': 0}})
                g.goto(url); g.wait_for_timeout(700)
                for state in ('normal', 'recovery row'):
                    if state != 'normal': g.evaluate("document.getElementById('audioRecoveryRow').classList.remove('hidden')"); g.wait_for_timeout(100)
                    r = g.evaluate(JS); n += 1; bad += bool(r['o'])
                    if r['o'] or (beats == 2 and state == 'normal'): print('FAIL' if r['o'] else 'PASS', name, f'{w}x{h}', f'{beats} beats', state, r)
                if name.startswith('12-mini app (') and beats == 2: g.evaluate("document.getElementById('audioRecoveryRow').classList.add('hidden')"); g.screenshot(path=str(ROOT / 'QA_v030_12MINI.png'))
                c.close()
        b.close()
    print(f'{n} phone conditions, {bad} failed'); sys.exit(1 if bad else 0)


if __name__ == '__main__': main()
