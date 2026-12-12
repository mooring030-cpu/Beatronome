"""v0.21 Groove long-run check (Chromium, local HTTP, real AudioContext).

Plays Metro + Drum, switches the drum preset every 8 s and taps [-] BPM every other
change (cancels/reschedules), for 64 s. Measures:
  * live (still-connected) voice nodes reported by the app — must stay bounded,
    i.e. finished drum/click hits are disconnected (v0.20 left every node connected:
    ~50 per second, which WebKit does not reliably collect),
  * output level per second (ScriptProcessor tap) — must not fade over time.
Chromium cannot reproduce WebKit's garbage-collection behaviour; this checks the fix.
"""
import json, re, functools, http.server, socketserver, threading
from pathlib import Path
import numpy as np
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent
KEY = re.search(r"SETTINGS_KEY\s*=\s*'([^']+)'", (ROOT / 'app.js').read_text(encoding='utf-8')).group(1)
SECS = 64

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass

TAP = r"""(()=>{const N=window.AudioContext;window.__lv=[];window.__created=0;
window.AudioContext=function(...a){const c=new N(...a);const t=c.createScriptProcessor(4096,1,1);let acc=0,n=0;
t.onaudioprocess=e=>{const d=e.inputBuffer.getChannelData(0);for(let i=0;i<d.length;i++)acc+=d[i]*d[i];n+=d.length;if(n>=c.sampleRate){window.__lv.push(Math.sqrt(acc/n));acc=0;n=0;}};
const s=c.createGain();s.gain.value=0;t.connect(s);s.connect(c.destination);c.__tap=t;
for(const m of ['createGain','createOscillator','createBufferSource','createBiquadFilter']){const o=c[m].bind(c);c[m]=(...x)=>{window.__created++;return o(...x);};}
return c;};window.AudioContext.prototype=N.prototype;
const oc=AudioNode.prototype.connect;AudioNode.prototype.connect=function(d,...r){const x=oc.call(this,d,...r);if(this.context&&this.context.__tap&&d===this.context.destination&&this!==this.context.__tap){try{oc.call(this,this.context.__tap)}catch(e){}}return x;};
try{localStorage.setItem('beatronome-onboarding-done','1');localStorage.setItem('beatronome-onboarded-v11','1');}catch(e){}})();"""

def main():
    srv = socketserver.TCPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(ROOT)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    live = []
    with sync_playwright() as p:
        b = p.chromium.launch(headless=True, args=['--no-sandbox', '--autoplay-policy=no-user-gesture-required'])
        pg = b.new_page(service_workers='block'); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.add_init_script(TAP)
        pg.goto(f'http://127.0.0.1:{srv.server_address[1]}/index.html', wait_until='load')
        pg.evaluate("""(k)=>{const s=JSON.parse(localStorage.getItem(k)||'{}');s.playbackMode='both';s.bpm=120;s.groove=Object.assign(s.groove||{},{genreEnabled:true});localStorage.setItem(k,JSON.stringify(s));}""", KEY)
        pg.reload(wait_until='load')
        pg.evaluate("()=>{const o=document.getElementById('onboardingOverlay');if(o)o.style.setProperty('display','none','important');}")
        pg.click('#playButton'); pg.wait_for_timeout(300)
        pg.evaluate("window.BeatronomeAPI.switchTab('groove')")
        assert pg.evaluate("document.querySelectorAll('#groovePresetGrid .groove-preset-card').length") >= 2
        for i in range(1, SECS // 8 + 1):
            pg.wait_for_timeout(8000)
            pg.evaluate(f"(()=>{{const c=document.querySelectorAll('#groovePresetGrid .groove-preset-card');c[{i}%c.length].click();}})()")
            if i % 2: pg.evaluate("document.getElementById('minusBpm').click()")
            live.append(pg.evaluate('window.BeatronomeAPI.getAudioNodeStats().liveVoiceNodes'))
        lv = pg.evaluate('window.__lv'); created = pg.evaluate('window.__created'); playing = pg.evaluate('window.BeatronomeAPI.isPlaying()')
        b.close()
    srv.shutdown()
    lv = np.array(lv); first, last = float(np.mean(lv[2:12])), float(np.mean(lv[-10:]))
    print(json.dumps({'created_nodes': created, 'live_voice_nodes_every_8s': live, 'rms_first10s': round(first, 4), 'rms_last10s': round(last, 4), 'errors': errs}))
    assert playing and not errs, errs
    assert created > 1500, created
    assert max(live) < 400, ('connected voice nodes keep growing', live)
    assert last > first * 0.5, ('drum/click level faded over time', first, last)
    print(f'QA_V021_GROOVE_NODES: PASS ({created} nodes created in {SECS}s, at most {max(live)} still connected; level {first:.3f} -> {last:.3f})')

if __name__ == '__main__':
    main()
