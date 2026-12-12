"""Beatronome v0.22 click sound QA.

Checks
  1. Only Basic / Wood / Digital / Clave remain.
  2. A saved setting that still names a retired sound (classic, cowbell, rim, beep) migrates to Basic.
  3. Each synthesized voice (wood, digital, clave) is rendered offline for the strong / normal / weak roles:
     - accent, main beat and subdivision have clearly different pitches (>= 12 % apart),
     - fast attack (peak within 4 ms of onset), short tail (< 110 ms to -40 dB), no clipping,
     - level stays in a sane window so switching sounds does not jump in loudness.
Optional: python3 QA_V022_CLICK_SOUNDS.py [ROOT] [OUT_WAV] renders a demo bar of every voice.
"""
import sys, json, math, functools, http.server, socketserver, threading, wave, struct
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parent
OUT_WAV = Path(sys.argv[2]) if len(sys.argv) > 2 else None
SR = 48000
ROLES = ['strong', 'normal', 'weak']


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def dominant_freq(x):
    import numpy as np
    a = np.asarray(x, dtype=float)
    n = 1 << 14
    seg = a[:n] if len(a) >= n else np.pad(a, (0, n - len(a)))
    spec = np.abs(np.fft.rfft(seg * np.hanning(n)))
    freqs = np.fft.rfftfreq(n, 1 / SR)
    lo = int(300 * n / SR)
    k = lo + int(spec[lo:].argmax())
    return float(freqs[k])


def analyse(x):
    import numpy as np
    a = np.abs(np.asarray(x, dtype=float))
    peak = float(a.max())
    onset = int(np.argmax(a > peak * 0.05))
    peak_i = int(a.argmax())
    env_thr = peak * 0.01
    above = np.where(a > env_thr)[0]
    tail = (above[-1] - onset) / SR if len(above) else 0
    return {'peak': round(peak, 3), 'attack_ms': round((peak_i - onset) / SR * 1000, 2),
            'tail_ms': round(tail * 1000, 1), 'freq': round(dominant_freq(x), 1)}


def write_wav(path, samples):
    import numpy as np
    a = np.clip(np.asarray(samples), -1, 1)
    with wave.open(str(path), 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes(b''.join(struct.pack('<h', int(v * 32767)) for v in a))


def main():
    srv = socketserver.TCPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(ROOT)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    url = f'http://127.0.0.1:{srv.server_address[1]}/index.html'
    fails, report = [], {}
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--no-sandbox'])
        ctx = b.new_context(service_workers='block')
        pg = ctx.new_page()
        pg.add_init_script("try{localStorage.setItem('beatronome-onboarding-done','1');localStorage.setItem('beatronome-onboarded-v11','1');}catch(e){}")
        pg.goto(url); pg.wait_for_timeout(400)
        sounds = pg.evaluate('window.BeatronomeAPI.getSoundList()')
        if sounds != ['basic', 'wood', 'digital', 'clave']:
            fails.append(f'sound list {sounds}')
        grid = pg.evaluate("[...document.querySelectorAll('#soundGrid [data-sound]')].map(b=>b.dataset.sound)")
        quick = pg.evaluate("[...document.querySelectorAll('#quickSoundSelect option')].map(o=>o.value)")
        if grid and grid != sounds: fails.append(f'sound grid {grid}')
        if quick != sounds: fails.append(f'quick select {quick}')
        for retired in ['classic', 'cowbell', 'rim', 'beep']:
            pg.evaluate(f"()=>{{const k='beatronome-settings-v3';const s=JSON.parse(localStorage.getItem(k)||'{{}}');s.sound='{retired}';localStorage.setItem(k,JSON.stringify(s));}}")
            pg.reload(); pg.wait_for_timeout(300)
            got = pg.evaluate('window.BeatronomeAPI.getSound()')
            if got != 'basic': fails.append(f'{retired} migrated to {got}')
        report['migration'] = 'classic/cowbell/rim/beep -> basic'
        demo = {}
        for snd in ['wood', 'digital', 'clave']:
            res = {}
            for role in ROLES:
                x = pg.evaluate(f"window.BeatronomeAPI.qaRenderClick('{snd}','{role}',{SR},.25)")
                res[role] = analyse(x); demo[(snd, role)] = x
                r = res[role]
                if not (0.12 <= r['peak'] <= 0.98): fails.append(f'{snd}/{role} peak {r["peak"]}')
                if r['attack_ms'] > 4: fails.append(f'{snd}/{role} slow attack {r["attack_ms"]}ms')
                if r['tail_ms'] > 110: fails.append(f'{snd}/{role} long tail {r["tail_ms"]}ms')
            f = [res[r]['freq'] for r in ROLES]
            if not (f[0] > f[1] * 1.12 and f[1] > f[2] * 1.12):
                fails.append(f'{snd} role pitches not distinct {f}')
            report[snd] = res
        b.close()
    srv.shutdown()
    print(json.dumps(report, ensure_ascii=False, indent=1))
    if OUT_WAV:
        import numpy as np
        out = []
        pattern = ['strong', 'weak', 'normal', 'weak', 'normal', 'weak', 'normal', 'weak']
        for snd in ['wood', 'digital', 'clave']:
            bar = np.zeros(int(SR * 2.4))
            for i, role in enumerate(pattern):
                x = np.asarray(demo[(snd, role)]); at = int(i * 0.25 * SR)
                bar[at:at + len(x)] += x[:len(bar) - at]
            out.append(bar)
        write_wav(OUT_WAV, np.concatenate(out))
        print('demo wav', OUT_WAV)
    if fails:
        print('FAIL', fails); sys.exit(1)
    print('PASS v0.22 click sounds: 4 sounds, retired sounds migrate to Basic, wood/digital/clave roles distinct, short and clean')


if __name__ == '__main__':
    main()
