"""v0.18 real-audio check: the FIRST click after START must sound like later clicks of the same role.

Serves the app over local HTTP (so ./audio/basic/*.wav really load), records the
actual Web Audio output in Chromium via a ScriptProcessor tap on the destination,
splits it into clicks, and compares each START's first downbeat with the later
downbeats of the same run (peak level + waveform correlation).
Chromium only: this does not measure an iPhone/iPad speaker.
Usage: python3 QA_V018_FIRST_CLICK_AUDIO.py [--report]
"""
import json, sys, threading, functools, http.server, socketserver
from pathlib import Path
import numpy as np
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent
REPORT = '--report' in sys.argv

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass

def serve():
    handler = functools.partial(Quiet, directory=str(ROOT))
    srv = socketserver.TCPServer(('127.0.0.1', 0), handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv

SEED_JS = "window.__QA_SETTINGS_KEY=%s;window.__QA_SEED=%s;"
TAP = r"""
(() => {
  const NativeCtx = window.AudioContext;
  window.__rec = { chunks: [], rate: 0 };
  window.AudioContext = function (...args) {
    const ctx = new NativeCtx(...args);
    window.__rec.rate = ctx.sampleRate; window.__rec.chunks = [];
    const tap = ctx.createScriptProcessor(1024, 1, 1);
    tap.onaudioprocess = e => {
      window.__rec.chunks.push({ t: e.playbackTime, d: Array.from(e.inputBuffer.getChannelData(0)) });
    };
    const sink = ctx.createGain(); sink.gain.value = 0;
    tap.connect(sink); sink.connect(ctx.destination);
    ctx.__tap = tap;
    return ctx;
  };
  window.AudioContext.prototype = NativeCtx.prototype;
  const oldConnect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (dest, ...rest) {
    const r = oldConnect.call(this, dest, ...rest);
    const ctx = this.context;
    if (ctx && ctx.__tap && dest === ctx.destination && this !== ctx.__tap) {
      try { oldConnect.call(this, ctx.__tap); } catch (e) {}
    }
    return r;
  };
  try {
    localStorage.setItem('beatronome-onboarding-done', '1'); localStorage.setItem('beatronome-onboarded-v11', '1');
    if (!sessionStorage.getItem('qa-seeded')) {
      sessionStorage.setItem('qa-seeded', '1');
      localStorage.setItem(window.__QA_SETTINGS_KEY, JSON.stringify(window.__QA_SEED));
    }
  } catch (e) {}
})();
"""

def clicks(rec):
    rate = rec['rate']
    chunks = sorted(rec['chunks'], key=lambda c: c['t'])
    if not chunks: return [], rate
    t0 = chunks[0]['t']
    sig = np.concatenate([np.asarray(c['d'], dtype=np.float32) for c in chunks])
    env = np.abs(sig)
    thr = max(1e-3, env.max() * 0.08)
    out, i, n = [], 0, len(sig)
    win = int(rate * 0.04)
    while i < n:
        if env[i] > thr:
            seg = sig[i:i + win]
            out.append({'t': t0 + i / rate, 'seg': seg, 'peak': float(np.abs(seg).max()),
                        'rms': float(np.sqrt(np.mean(seg ** 2)))})
            i += int(rate * 0.12)
        else:
            i += 1
    return out, rate

def corr(a, b, maxlag=96):
    """Best normalized correlation over +/-maxlag samples (onset detection jitter)."""
    best = -1.0
    for lag in range(-maxlag, maxlag + 1):
        x, y = (a[lag:], b) if lag >= 0 else (a, b[-lag:])
        m = min(len(x), len(y)) - 8
        if m <= 0: continue
        x, y = x[:m], y[:m]
        dx, dy = np.linalg.norm(x), np.linalg.norm(y)
        if dx and dy: best = max(best, float(np.dot(x, y) / (dx * dy)))
    return best

def run_case(pg, sound, bpm_changes):
    """Start/stop several times; return per-run click lists keyed by run index."""
    pg.evaluate("(s)=>window.BeatronomeAPI.setSound ? window.BeatronomeAPI.setSound(s) : null", sound)
    runs = []
    for bpm in bpm_changes:
        pg.evaluate("(b)=>window.BeatronomeAPI.setBpm(b)", bpm)
        pg.wait_for_timeout(700)               # idle like a user changing BPM
        pg.evaluate("()=>{window.__rec.chunks=[];}")
        pg.locator('#playButton').click()
        pg.wait_for_timeout(int(60000 / bpm * 9))  # >2 bars of 4/4
        pg.locator('#playButton').click()
        pg.wait_for_timeout(250)
        rec = pg.evaluate("()=>window.__rec")
        cl, rate = clicks(rec)
        runs.append({'bpm': bpm, 'clicks': cl})
    return runs

def analyse(runs, beats=4):
    rows, worst = [], 1.0
    for r in runs:
        # Drop spurious onsets (capture glitches) closer than 60% of a beat to the
        # previous click, so downbeat grouping (every 4th click) stays aligned.
        gap = 0.6 * 60.0 / r['bpm']; cl = []
        for c in r['clicks']:
            if not cl or c['t'] - cl[-1]['t'] >= gap: cl.append(c)
        if len(cl) < beats * 2 + 1:
            rows.append({'bpm': r['bpm'], 'error': f'only {len(cl)} clicks'}); worst = 0; continue
        downs = cl[0::beats]                     # beat 1 of each bar (accent role)
        others = [c for k, c in enumerate(cl) if k % beats]
        first = downs[0]
        ref = downs[1:]
        c_first = float(np.mean([corr(first['seg'], x['seg']) for x in ref]))
        c_ref = float(np.mean([corr(ref[0]['seg'], x['seg']) for x in ref[1:]])) if len(ref) > 1 else 1.0
        p_ratio = first['peak'] / float(np.median([x['peak'] for x in ref]))
        # second click of the run vs later non-downbeats (normal role)
        c_second = float(np.mean([corr(others[0]['seg'], x['seg']) for x in others[1:]]))
        rows.append({'bpm': r['bpm'], 'n': len(cl), 'first_vs_downbeats_corr': round(c_first, 4),
                     'downbeat_self_corr': round(c_ref, 4), 'first_peak_ratio': round(p_ratio, 3),
                     'second_click_corr': round(c_second, 4),
                     'peaks': [round(c['peak'], 3) for c in cl[:9]]})
        worst = min(worst, c_first)
    return rows, worst

def open_page(pw, port, seed, slow_wav_ms=0):
    import re, time
    key = re.search(r"SETTINGS_KEY\s*=\s*'([^']+)'", (ROOT/'app.js').read_text(encoding='utf-8')).group(1)
    b = pw.chromium.launch(headless=True, args=['--no-sandbox', '--autoplay-policy=no-user-gesture-required'])
    pg = b.new_page(viewport={'width': 390, 'height': 820}, service_workers='block')
    errors = []; pg.on('pageerror', lambda e: errors.append(str(e)))
    if slow_wav_ms:
        # Simulates a phone that decodes/fetches the 18 recorded WAVs slower
        # than the 70 ms first-click lead time (the v0.17.11 bug condition).
        pg.route('**/audio/basic/*.wav', lambda route: (time.sleep(slow_wav_ms / 1000), route.continue_()))
    pg.add_init_script(SEED_JS % (json.dumps(key), json.dumps(seed)))
    pg.add_init_script(TAP)
    pg.goto(f'http://127.0.0.1:{port}/index.html', wait_until='load')
    pg.evaluate("()=>{const o=document.getElementById('onboardingOverlay');if(o)o.style.setProperty('display','none','important');}")
    return b, pg, errors

def main():
    srv = serve(); port = srv.server_address[1]
    results = {}; errors = []
    with sync_playwright() as pw:
        # 1) The reported bug: app just opened, recorded kit, BPM changed, first START.
        b, pg, e1 = open_page(pw, port, {'playbackMode': 'metro', 'sound': 'basic', 'bpm': 120}, slow_wav_ms=250)
        runs = run_case(pg, 'basic', [100, 100])
        results['basic_cold_start_slow_wav'] = {'runs': analyse(runs)[0]}
        b.close(); errors += e1
        # 2) Repeated START/STOP with BPM changes, synth and recorded kits.
        b, pg, e2 = open_page(pw, port, {'playbackMode': 'metro', 'sound': 'classic', 'bpm': 120})
        for sound in ['classic', 'basic']:
            pg.evaluate("(s)=>{const b=document.querySelector(`[data-sound=\"${s}\"]`);if(b)b.click();}", sound)
            pg.wait_for_timeout(400)
            results[sound] = {'runs': analyse(run_case(pg, sound, [120, 96, 140, 140]))[0]}
        b.close(); errors += e2
    srv.shutdown()
    results['page_errors'] = errors
    print(json.dumps(results, ensure_ascii=False, indent=1))
    if REPORT: return
    bad = []
    for name in ['basic_cold_start_slow_wav', 'classic', 'basic']:
        for r in results[name]['runs']:
            if 'error' in r: bad.append((name, r)); continue
            # 'classic' is synthesized; consecutive downbeats already differ slightly
            # (noise + sub-sample start), so compare against that natural spread.
            # Real-time capture in headless Chromium (ScriptProcessor) occasionally
            # glitches a chunk (seen on v0.19 too: corr ~0.94, peak ~0.80). The bug
            # this guards against measured corr 0.35 / peak 0.50, so the bar sits
            # well between capture noise and the real defect (v0.20, 2026-12-08).
            floor = 0.90 if name != 'classic' else min(0.90, r['downbeat_self_corr'] - 0.05)
            if r['first_vs_downbeats_corr'] < floor or not (0.78 <= r['first_peak_ratio'] <= 1.22):
                bad.append((name, r))
    assert not errors, errors
    assert not bad, ('first click after START differs from later downbeats', bad)
    print('PASS: first click after START matches later downbeats '
          '(recorded kit cold start with slow WAV load + classic/basic x4 starts)')

if __name__ == '__main__':
    # One retry: live capture can drop a ScriptProcessor chunk at random (peak
    # unchanged, shape match dips to ~0.88-0.95). The real defect is
    # deterministic (corr ~0.35, peak ~0.50) and fails both attempts.
    try:
        main()
    except AssertionError as first:
        print('retrying once after capture mismatch:', str(first)[:160])
        main()
