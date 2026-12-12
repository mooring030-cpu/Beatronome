"""Beatronome v0.24 Groove timing audit (Chromium, local HTTP, real AudioContext).

The Groove pattern is a 4/4 bar of sixteen 16th-note steps. Checks:
  1. Drum steps keep 16th-note length in every meter, so a kick on every quarter (steps 0,4,8,12) is
     on the quarter-note grid (0.5 s at 120 BPM) in 4/4, 3/4, 5/4, 6/8 and 7/8; the pattern restarts at each bar line
     (7/8 = 14 steps, so the last gap of the bar is a 0.25 s 8th).
     (v0.23 spread 16 steps over any bar: 3/4 at 120 BPM gave 0.375 s instead of 0.5 s.)
  2. Swing places the 8th upbeat (step 2) toward the triplet position: at Swing 75 a kick on steps 0 and 2
     lands 2/3 of a beat (0.333 s at 120 BPM) after the downbeat — triplet feel.
  3. Jazz/shuffle presets now write the swung upbeat on step 2 (v0.23 used step 3 + delay = 83 % of a beat).
Kick hits are timed from OscillatorNode.start() (sine kick), metronome clicks are off (DRUM mode).
"""
import sys, json, functools, http.server, socketserver, threading
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parent
KEY = 'beatronome-settings-v3'
INIT = r"""(()=>{window.__kicks=[];const st=AudioScheduledSourceNode.prototype.start;
AudioScheduledSourceNode.prototype.start=function(w,...r){if(this instanceof OscillatorNode&&this.type==='sine')window.__kicks.push(w||0);return st.call(this,w,...r);};
try{localStorage.setItem('beatronome-onboarding-done','1');localStorage.setItem('beatronome-onboarded-v11','1');}catch(e){}})();"""


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def run(url, beats, den, kick_steps, swing=0, secs=4.2, bpm=120):
    pattern = [1 if i in kick_steps else 0 for i in range(16)]
    empty = [0] * 16
    inst = {k: {'pattern': (pattern if k == 'kick' else empty), 'muted': False, 'volume': .8}
            for k in ['kick', 'snare', 'chh', 'ohh', 'ride', 'rim', 'clap', 'cowbell']}
    seed = {'bpm': bpm, 'beatsPerBar': beats, 'denominator': den, 'pattern': ['accent'] + ['normal'] * (beats - 1),
            'playbackMode': 'drum', 'subdivision': 1, 'meterChainEnabled': False,
            'groove': {'genreEnabled': True, 'swing': swing, 'humanize': 0, 'dropout': 0, 'kit': 'studio', 'instruments': inst}}
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--no-sandbox', '--autoplay-policy=no-user-gesture-required'])
        pg = b.new_page(service_workers='block'); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.add_init_script(INIT); pg.goto(url)
        pg.evaluate("""([k,seed])=>{const s=JSON.parse(localStorage.getItem(k)||'{}');for(const [a,v] of Object.entries(seed)){if(v&&typeof v==='object'&&!Array.isArray(v))s[a]=Object.assign(s[a]||{},v);else s[a]=v;}localStorage.setItem(k,JSON.stringify(s));}""", [KEY, seed])
        pg.reload(); pg.wait_for_timeout(300)
        pg.evaluate("window.__kicks=[]"); pg.evaluate('window.BeatronomeAPI.start()'); pg.wait_for_timeout(int(secs * 1000))
        kicks = sorted(set(round(x, 4) for x in pg.evaluate('window.__kicks')))
        pg.evaluate('window.BeatronomeAPI.stop()'); b.close()
    gaps = [round(b - a, 4) for a, b in zip(kicks, kicks[1:])]
    # the first oscillator is the audio-unlock blip, not a drum hit
    return {'kicks': len(kicks) - 1, 'gaps': gaps[1:15], 'errors': errs}


def expected_cycle(beats, den, kick_steps, bpm=120):
    n = beats * 16 // den; step = 60 / bpm / 4
    hits = [s for s in range(n) if s % 16 in kick_steps]
    return [round(((hits[(i + 1) % len(hits)] - hits[i]) % n or n) * step, 4) for i in range(len(hits))]


def matches(gaps, cycle):
    return any(all(abs(g - cycle[(o + i) % len(cycle)]) < .002 for i, g in enumerate(gaps)) for o in range(len(cycle)))


def main():
    srv = socketserver.TCPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(ROOT)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    url = f'http://127.0.0.1:{srv.server_address[1]}/index.html'
    fails, report = [], {}
    for beats, den in [(4, 4), (3, 4), (5, 4), (6, 8), (7, 8)]:
        r = run(url, beats, den, [0, 4, 8, 12]); report[f'{beats}/{den}'] = r
        cyc = expected_cycle(beats, den, [0, 4, 8, 12]); r['expected'] = cyc
        if r['kicks'] < 5 or not matches(r['gaps'], cyc): fails.append(f'{beats}/{den} quarter kicks off the beat grid: {r["gaps"]} expected cycle {cyc}')
        if r['errors']: fails.append(r['errors'][:2])
    r = run(url, 4, 4, [0, 2, 4, 6, 8, 10, 12, 14], swing=75); report['swing75'] = r
    ups = r['gaps'][0::2]
    if not ups or any(abs(g - 1 / 3) > 0.003 for g in ups): fails.append(f'swing 75 upbeat not at triplet position: {r["gaps"]}')
    app = (ROOT / 'app.js').read_text(encoding='utf-8')
    for name in ["name:'Swing'", "name:'Bebop'", "name:'Shuffle Rock'", "name:'Shuffle'", "name:'Slow Blues'"]:
        line = next(l for l in app.splitlines() if name in l)
        if '3,4,7' in line or '11,12,15' in line: fails.append(f'{name} still writes swung upbeats on step 3')
    srv.shutdown()
    print(json.dumps(report, ensure_ascii=False))
    if fails:
        print('FAIL', json.dumps(fails, ensure_ascii=False, indent=1)); sys.exit(1)
    print('QA_V024_GROOVE_TIMING: PASS (drum 16ths in time with the beat in 4/4·3/4·5/4·6/8·7/8, swing upbeat at triplet position, presets on 8th grid)')


if __name__ == '__main__':
    main()
