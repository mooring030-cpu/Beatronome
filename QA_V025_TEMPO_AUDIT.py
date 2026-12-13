"""Beatronome v0.25 tempo audit (Chromium, local HTTP, real AudioContext).

User report: "16비트 110 BPM이 거의 60처럼 느리다" after toggling Auto Tempo (증가) off/on.
Cause found: Auto Tempo '증가' used min(target, bpm+step); with a target below the current tempo
(110 → target 60) the first change jumped straight to 60. The same in reverse for '감소'.

Checks (scheduled start times of every click, i.e. exactly what the audio engine plays):
  1. 110 BPM: quarter / 8th / triplet / 16th in x/4 and x/8 have the exact interval.
  2. Auto Tempo never moves more than one step and never against its direction:
     up→target below (no change + warning), up→above (+step per bar), down→below (−step),
     down→target above (no change + warning), pyramid between start and target.
  3. TAP at 545 ms gives 110 BPM; Meter Chain 4/4 → 3/4 keeps the beat length.
"""
import sys, json, functools, http.server, socketserver, threading, statistics as st
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parent
KEY = 'beatronome-settings-v3'
INIT = r"""(()=>{window.__t=[];const bs=AudioBufferSourceNode.prototype.start;
AudioBufferSourceNode.prototype.start=function(w,...r){if(this.buffer&&this.buffer.duration<1&&this.buffer.duration>.01)window.__t.push(w||0);return bs.call(this,w,...r);};
try{localStorage.setItem('beatronome-onboarding-done','1');localStorage.setItem('beatronome-onboarded-v11','1')}catch(e){}})();"""


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def page(b, url, seed):
    pg = b.new_page(service_workers='block'); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.add_init_script(INIT); pg.goto(url)
    base = dict(bpm=110, beatsPerBar=4, denominator=4, subdivision=1, sound='basic', playbackMode='metro', meterChainEnabled=False,
                pattern=['accent', 'normal', 'normal', 'normal'])
    base.update(seed)
    pg.evaluate("""([k,s])=>{const o=JSON.parse(localStorage.getItem(k)||'{}');for(const [a,v] of Object.entries(s)){if(v&&typeof v==='object'&&!Array.isArray(v))o[a]=Object.assign(o[a]||{},v);else o[a]=v;}localStorage.setItem(k,JSON.stringify(o));}""", [KEY, base])
    pg.reload(); pg.wait_for_timeout(1500)
    return pg, errs


def gaps(times):
    t = sorted(set(round(x, 5) for x in times))
    return [round(b - a, 4) for a, b in zip(t, t[1:])]


def main():
    srv = socketserver.TCPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(ROOT)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    url = f'http://127.0.0.1:{srv.server_address[1]}/index.html'
    fails, report = [], {}
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--no-sandbox', '--autoplay-policy=no-user-gesture-required'])
        # 1. subdivision x denominator grid
        for sub, count in [(1, 1), (2, 2), (3, 3), (4, 4)]:
            for den in (4, 8):
                pg, errs = page(b, url, {'subdivision': sub, 'denominator': den})
                pg.evaluate('window.__t=[]'); pg.evaluate('window.BeatronomeAPI.start()'); pg.wait_for_timeout(2600)
                g = gaps(pg.evaluate('window.__t')); pg.evaluate('window.BeatronomeAPI.stop()'); pg.close()
                exp = round(60 / 110 * 4 / den / count, 4)
                key = f'sub{sub}/den{den}'; report[key] = {'expected': exp, 'median': st.median(g) if g else None}
                if len(g) < 4 or any(abs(x - exp) > 0.0003 for x in g): fails.append(f'{key}: {sorted(set(g))[:5]} expected {exp}')
                if errs: fails.append(f'{key} errors {errs[:1]}')
        # 2. Auto Tempo (every bar, step 5)
        cases = [('up', 60, lambda seq: set(seq) == {110}, True), ('up', 130, lambda seq: seq[:3] == [110, 115, 120], False),
                 ('down', 60, lambda seq: seq[:3] == [110, 105, 100], False), ('down', 160, lambda seq: set(seq) == {110}, True),
                 ('pyramid', 120, lambda seq: seq[:5] == [110, 115, 120, 115, 110], False), ('pyramid', 100, lambda seq: seq[:4] == [110, 105, 100, 105], False)]
        for mode, target, ok, warn in cases:
            pg, errs = page(b, url, {'training': {'autoTempoEnabled': True, 'tempoMode': mode, 'targetBpm': target, 'tempoStep': 5, 'everyBars': 1}})
            pg.evaluate('window.__t=[]'); pg.evaluate('window.BeatronomeAPI.start()'); pg.wait_for_timeout(11000)
            t = sorted(set(round(x, 5) for x in pg.evaluate('window.__t'))); pg.evaluate('window.BeatronomeAPI.stop()')
            bars = [t[i:i + 4] for i in range(0, len(t) - 4, 4)]
            seq = [round(60 / ((bar[-1] - bar[0]) / 3)) for bar in bars if len(bar) == 4]
            seq = [x for i, x in enumerate(seq) if i == 0 or x != seq[i - 1]] if mode != 'pyramid' else [x for i, x in enumerate(seq) if i == 0 or x != seq[i - 1]]
            warning = pg.evaluate("document.getElementById('autoTempoWarning')?.textContent||''")
            pg.close()
            report[f'auto_{mode}_{target}'] = {'bpm_by_bar': seq[:6], 'warning': bool(warning)}
            if not ok(seq): fails.append(f'Auto Tempo {mode} target {target}: {seq[:8]}')
            if warn and not warning: fails.append(f'Auto Tempo {mode} target {target}: no warning shown')
            if errs: fails.append(errs[:1])
        # 3a. TAP
        pg, errs = page(b, url, {'bpm': 90})
        pg.evaluate("()=>new Promise(r=>{let n=0;const b=document.getElementById('tapTempo');const go=()=>{b.click();if(++n<6)setTimeout(go,545);else r();};go();})")  # in-page timer: no driver round-trip in the interval
        tap = pg.evaluate('window.BeatronomeAPI.getBpm()'); pg.close(); report['tap_545ms'] = tap
        if not 107 <= tap <= 112: fails.append(f'TAP 545 ms -> {tap}')
        # 3b. Meter Chain 4/4 x1 -> 3/4 x1: beat length constant
        chain = [{'beats': 4, 'denominator': 4, 'repeatBars': 1, 'pattern': ['accent', 'normal', 'normal', 'normal']},
                 {'beats': 3, 'denominator': 4, 'repeatBars': 1, 'pattern': ['accent', 'normal', 'normal']}]
        pg, errs = page(b, url, {'meterChainEnabled': True, 'meterChain': chain})
        pg.evaluate('window.__t=[]'); pg.evaluate('window.BeatronomeAPI.start()'); pg.wait_for_timeout(5200)
        g = gaps(pg.evaluate('window.__t')); pg.evaluate('window.BeatronomeAPI.stop()'); pg.close()
        report['meter_chain'] = sorted(set(g))
        if len(g) < 7 or any(abs(x - 0.5455) > 0.0003 for x in g): fails.append(f'Meter Chain beat length {sorted(set(g))}')
        b.close()
    srv.shutdown()
    print(json.dumps(report, ensure_ascii=False))
    if fails:
        print('FAIL', json.dumps(fails, ensure_ascii=False, indent=1)); sys.exit(1)
    print('QA_V025_TEMPO_AUDIT: PASS (8 subdivision/denominator grids exact at 110 BPM, Auto Tempo 6 cases one step toward target only, TAP, Meter Chain)')


if __name__ == '__main__':
    main()
