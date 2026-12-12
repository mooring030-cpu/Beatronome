"""v0.21 visual/audio sync while the tempo slows (Chromium, local HTTP, real AudioContext).

Records every scheduled click start (AudioScheduledSourceNode.start) and every beat-lamp
change and #bpmValue change (MutationObserver, stamped with audioCtx.currentTime), then:
  * each beat lamp change must match a click within +/-25 ms (12 ms early window + one frame) after removing the device
    output latency the app now compensates (getOutputTimestamp / outputLatency),
  * in Auto Tempo the BPM number must change when the slower bar is heard, never
    earlier (v0.20 changed it 0.3-1 s early, while scheduling ahead).
Scenarios: BPM 40, Auto Tempo 160->60 (-10 per bar), [-] taps, [-] long press.
Chromium's output latency only; real phones/Bluetooth not measured.
"""
import sys, json, re, bisect, functools, http.server, socketserver, threading
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent
KEY = re.search(r"SETTINGS_KEY\s*=\s*'([^']+)'", (ROOT / 'app.js').read_text(encoding='utf-8')).group(1)

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass

INIT = r"""(()=>{window.__clicks=[];window.__lamp=[];window.__bpm=[];window.__ctx=null;
const N=window.AudioContext;window.AudioContext=function(...a){const c=new N(...a);window.__ctx=c;return c;};window.AudioContext.prototype=N.prototype;
const st=AudioScheduledSourceNode.prototype.start;AudioScheduledSourceNode.prototype.start=function(w,...r){if(this instanceof AudioBufferSourceNode||this instanceof OscillatorNode)window.__clicks.push(w||0);return st.call(this,w,...r);};
let lastOn=-1;
window.__mo=new MutationObserver(()=>{if(!window.__ctx)return;let on=-1;document.querySelectorAll('.beat-dot').forEach((x,i)=>{if(x.classList.contains('active'))on=i;});
  if(on>=0&&on!==lastOn)window.__lamp.push(window.__ctx.currentTime);lastOn=on;});
window.__mb=new MutationObserver(()=>{if(window.__ctx)window.__bpm.push([window.__ctx.currentTime,Number(document.getElementById('bpmValue').textContent)]);});
document.addEventListener('DOMContentLoaded',()=>{window.__mo.observe(document.body,{subtree:true,attributes:true,attributeFilter:['class']});
  window.__mb.observe(document.getElementById('bpmValue'),{childList:true,characterData:true,subtree:true});});
try{localStorage.setItem('beatronome-onboarding-done','1');localStorage.setItem('beatronome-onboarded-v11','1');}catch(e){}})();"""

LAT_JS = """(()=>{const c=window.__ctx;try{const t=c.getOutputTimestamp();if(t&&t.contextTime>0){return c.currentTime-(t.contextTime+(performance.now()-t.performanceTime)/1000);}}catch(e){}
  return (c.outputLatency||0)+(c.baseLatency||0);})()"""

def run(base_url, seed, actions, secs):
    with sync_playwright() as p:
        b = p.chromium.launch(headless=True, args=['--no-sandbox', '--autoplay-policy=no-user-gesture-required'])
        pg = b.new_page(service_workers='block'); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.add_init_script(INIT)
        pg.goto(base_url, wait_until='load')
        pg.evaluate("""([k,seed])=>{const s=JSON.parse(localStorage.getItem(k)||'{}');
            for(const [a,v] of Object.entries(seed)){if(v&&typeof v==='object'&&!Array.isArray(v))s[a]=Object.assign(s[a]||{},v);else s[a]=v;}
            localStorage.setItem(k,JSON.stringify(s));}""", [KEY, seed])
        pg.reload(wait_until='load')
        pg.evaluate("()=>{const o=document.getElementById('onboardingOverlay');if(o)o.style.setProperty('display','none','important');}")
        assert pg.evaluate('window.BeatronomeAPI.getBpm()') == seed['bpm']
        pg.click('#playButton'); t = 0
        for at, act in actions:
            pg.wait_for_timeout(int((at - t) * 1000)); t = at; pg.evaluate(act)
        pg.wait_for_timeout(int((secs - t) * 1000))
        lat = pg.evaluate(LAT_JS)
        clicks = sorted(set(round(x, 5) for x in pg.evaluate('window.__clicks')))
        lamps = pg.evaluate('window.__lamp'); bpm = pg.evaluate('window.__bpm')
        b.close()
    lags = []
    for f in lamps:
        i = bisect.bisect_left(clicks, f); cands = [clicks[j] for j in (i - 1, i) if 0 <= j < len(clicks)]
        lags.append(min((f - c - lat for c in cands), key=abs))
    return {'latency_ms': round(lat * 1000, 1), 'lamps': len(lamps), 'max_abs_lag_ms': round(max(map(abs, lags)) * 1000, 1) if lags else None,
            'lags_ms': [round(l * 1000) for l in lags[:24]], 'bpm_changes': bpm, 'clicks': clicks, 'errors': errs}

def main():
    srv = socketserver.TCPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(ROOT)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    url = f'http://127.0.0.1:{srv.server_address[1]}/index.html'
    # v0.22: Classic retired; Wood is an oscillator voice the harness can timestamp
    base = {'playbackMode': 'metro', 'sound': 'wood', 'beatsPerBar': 4, 'denominator': 4, 'subdivision': 1}
    minus = "document.getElementById('minusBpm')"
    cases = {
        'bpm40': (dict(base, bpm=40), [], 11),
        'autotempo_down': (dict(base, bpm=160, training={'autoTempoEnabled': True, 'tempoMode': 'down', 'targetBpm': 60, 'tempoStep': 10, 'everyBars': 1}), [], 20),
        'minus_taps': (dict(base, bpm=150), [(1.5 + k * 1.1, minus + '.click()') for k in range(10)], 15),
        'minus_hold': (dict(base, bpm=180), [(2, minus + ".dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerId:1}))"),
                                             (3.6, minus + ".dispatchEvent(new PointerEvent('pointerup',{bubbles:true,pointerId:1}))")], 11),
    }
    out = {}
    for name, (seed, acts, secs) in cases.items():
        out[name] = run(url, seed, acts, secs)
    srv.shutdown()
    for name, r in out.items():
        print(name, {k: v for k, v in r.items() if k not in ('clicks', 'bpm_changes')})
    # 1) lamps follow the heard click
    for name, r in out.items():
        # 25 ms = the app's 12 ms early window + one 60 Hz frame
        assert r['lamps'] >= 6 and r['max_abs_lag_ms'] <= 25, (name, r['max_abs_lag_ms'], r['lags_ms'])
        assert not r['errors'], (name, r['errors'])
    # 2) Auto Tempo: every displayed BPM change happens when its bar is heard
    r = out['autotempo_down']; lat = r['latency_ms'] / 1000; clicks = r['clicks']
    changes = [(t, v) for t, v in r['bpm_changes'] if v < 160]
    assert len(changes) >= 5 and changes[-1][1] <= 80, changes
    early = []
    for t, v in changes:
        # the bar start heard at click time c; display must not precede c+lat by more than 20 ms
        i = bisect.bisect_left(clicks, t - lat - 0.020)
        c = clicks[i] if i < len(clicks) else None
        if c is None or (t - (c + lat)) > 0.030 or (t - (c + lat)) < -0.020: early.append((round(t, 3), v, None if c is None else round((t - c - lat) * 1000)))
    assert not early, ('BPM number not aligned with the bar it belongs to', early)
    print(f'QA_V021_VISUAL_SYNC: PASS (4 slowing-tempo scenarios, lamps within 25 ms of heard click, Auto Tempo BPM shown on its bar; Chromium latency {out["bpm40"]["latency_ms"]} ms)')

if __name__ == '__main__':
    main()
