"""v0.21 tuner reference tones — every instrument, every preset tuning, every string.

Renders each reference tone offline through the app's own synth
(BeatronomeAPI.qaRenderReferenceTone, OfflineAudioContext) and checks:
  1. the app's own pitch detector reads the exact target (|error| <= 3 cents),
  2. "phone speaker" simulation — 4th-order high-pass at 250 Hz, roughly what a
     phone/tablet speaker can reproduce — still carries enough level AND the
     detector still reads the right pitch from the overtones alone.
The old pure-sine tone is computed alongside for the record (fails 2 on low strings).
No real speaker is measured.
"""
import json, functools, http.server, socketserver, threading, math
from pathlib import Path
import numpy as np
from scipy.signal import butter, sosfilt
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent
SR = 48000

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass

def cents(f, target): return 1200 * math.log2(f / target) if f else None

def main():
    srv = socketserver.TCPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(ROOT)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    hp = butter(4, 250, 'highpass', fs=SR, output='sos')
    rows, fails = [], []
    with sync_playwright() as p:
        b = p.chromium.launch(headless=True, args=['--no-sandbox'])
        pg = b.new_page(service_workers='block'); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.add_init_script("try{localStorage.setItem('beatronome-onboarding-done','1');localStorage.setItem('beatronome-onboarded-v11','1');}catch(e){}")
        pg.goto(f'http://127.0.0.1:{srv.server_address[1]}/index.html', wait_until='load')
        table = pg.evaluate('window.BeatronomeAPI.qaTuningTable()')
        for inst, tunings in table.items():
            # instrument choice affects the timbre class (bass vs guitar)
            pg.evaluate("(i)=>{const s=JSON.parse(localStorage.getItem('beatronome-settings-v3')||'{}');}", inst)
            pg.evaluate("(i)=>{document.querySelectorAll('[data-instrument]').forEach(b=>{if(b.dataset.instrument===i)b.click();});}", inst)
            notes = sorted({m for _, _, ns in tunings for m in ns})
            for m in notes:
                f = 440 * 2 ** ((m - 69) / 12)
                sig = np.array(pg.evaluate('([m,sr])=>window.BeatronomeAPI.qaRenderReferenceTone(m,sr,1.2)', [m, SR]), dtype=np.float32)
                n = 16384 if inst.startswith('bass') else 8192
                win = sig[int(.15 * SR):int(.15 * SR) + n]
                det = pg.evaluate('([a,sr])=>window.BeatronomeAPI.qaDetectPitch(a,sr)', [win.tolist(), SR])
                phone = sosfilt(hp, sig).astype(np.float32); pw = phone[int(.15 * SR):int(.15 * SR) + n]
                det_phone = pg.evaluate('([a,sr])=>window.BeatronomeAPI.qaDetectPitch(a,sr)', [pw.tolist(), SR])
                rms_full = float(np.sqrt(np.mean(win ** 2))); rms_phone = float(np.sqrt(np.mean(pw ** 2)))
                # old v0.20 tone for comparison: pure sine, same window
                t = np.arange(len(sig)) / SR; old = (np.sin(2 * np.pi * f * t) * .28).astype(np.float32)
                old_phone = sosfilt(hp, old)[int(.15 * SR):int(.15 * SR) + n]
                old_ratio = float(np.sqrt(np.mean(old_phone ** 2)) / np.sqrt(np.mean(old[int(.15 * SR):int(.15 * SR) + n] ** 2)))
                r = {'inst': inst, 'midi': m, 'hz': round(f, 2), 'cents': None if det is None else round(cents(det, f), 2),
                     'phone_cents': None if det_phone is None else round(cents(det_phone, f), 2),
                     'phone_level': round(rms_phone / rms_full, 3), 'old_sine_phone_level': round(old_ratio, 4)}
                rows.append(r)
                if r['cents'] is None or abs(r['cents']) > 3: fails.append(('pitch', r))
                if r['phone_cents'] is None or abs(r['phone_cents']) > 3: fails.append(('phone pitch', r))
                if r['phone_level'] < 0.3: fails.append(('phone level', r))
        assert not errs, errs
        b.close()
    srv.shutdown()
    low = [r for r in rows if r['midi'] <= 33]
    print(json.dumps(low[:8], ensure_ascii=False))
    print('instruments', sorted({r['inst'] for r in rows}), 'tones', len(rows))
    print('worst pitch error (cents)', max(abs(r['cents'] or 99) for r in rows), '| worst on phone sim', max(abs(r['phone_cents'] or 99) for r in rows))
    print('min phone-band level new', min(r['phone_level'] for r in rows), '| old sine at lowest strings', min(r['old_sine_phone_level'] for r in rows))
    assert not fails, fails[:6]
    print(f'QA_V021_TUNER_TONES: PASS ({len(rows)} reference tones across {len({r["inst"] for r in rows})} instruments: exact pitch, audible on phone-speaker band)')

if __name__ == '__main__':
    main()
