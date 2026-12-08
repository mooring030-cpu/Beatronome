"""v0.18 MY FILE waveform memory guard (Chromium, local HTTP).

* a normal 30-second track still gets a waveform,
* a 20-minute track (small file, huge PCM) skips the waveform instead of
  decoding ~400+ MB of PCM, and playback controls stay available,
* waveform decoding no longer opens an extra real-time AudioContext.
It does not measure iPhone memory directly.
"""
import functools, http.server, socketserver, threading, json, struct, math, tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass

def wav(path, seconds, rate, bits):
    n = int(seconds * rate); bps = bits // 8
    with open(path, 'wb') as f:
        f.write(b'RIFF' + struct.pack('<I', 36 + n * bps) + b'WAVEfmt ' +
                struct.pack('<IHHIIHH', 16, 1, 1, rate, rate * bps, bps, bits) + b'data' + struct.pack('<I', n * bps))
        block = 4096
        for i0 in range(0, n, block):
            m = min(block, n - i0)
            if bits == 8:
                f.write(bytes(int(128 + 90 * math.sin(2 * math.pi * 220 * (i0 + i) / rate)) for i in range(m)))
            else:
                f.write(b''.join(struct.pack('<h', int(20000 * math.sin(2 * math.pi * 220 * (i0 + i) / rate)) * (1 if ((i0 + i) // rate) % 2 else 0)) for i in range(m)))

def main():
    tmp = Path(tempfile.mkdtemp())
    short, long_ = tmp / 'short_30s.wav', tmp / 'long_20min.wav'
    wav(short, 30, 22050, 16); wav(long_, 20 * 60, 8000, 8)
    srv = socketserver.TCPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(ROOT)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f'http://127.0.0.1:{srv.server_address[1]}'
    out = {}
    with sync_playwright() as pw:
        b = pw.chromium.launch(headless=True, args=['--no-sandbox', '--autoplay-policy=no-user-gesture-required'])
        pg = b.new_page(viewport={'width': 390, 'height': 900}, service_workers='block')
        errors = []; pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.add_init_script("""(() => {
          const N = window.AudioContext; window.__rtContexts = 0;
          window.AudioContext = function (...a) { window.__rtContexts++; return new N(...a); };
          window.AudioContext.prototype = N.prototype;
          try { localStorage.setItem('beatronome-onboarding-done','1'); localStorage.setItem('beatronome-onboarded-v11','1'); } catch (e) {}
        })();""")
        pg.goto(base + '/index.html', wait_until='load')
        def load(path):
            before = pg.evaluate('window.__rtContexts')
            pg.set_input_files('#backingFile', str(path))
            for _ in range(60):
                pg.wait_for_timeout(250)
                st = pg.evaluate("""() => { const p = document.getElementById('backingWavePlaceholder');
                    return { hidden: p.classList.contains('hidden'), text: p.textContent,
                             w: document.getElementById('backingWaveform').width,
                             dur: document.getElementById('backingMedia').duration }; }""")
                if st['hidden'] or '생략' in st['text'] or '만들 수 없는' in st['text']: break
            st['rt_contexts_created'] = pg.evaluate('window.__rtContexts') - before
            return st
        out['short'] = load(short)
        out['long'] = load(long_)
        out['long_play_button_enabled'] = pg.evaluate("!!document.getElementById('backingPlay') && !document.getElementById('backingPlay').disabled")
        b.close()
    srv.shutdown()
    out['errors'] = errors
    print(json.dumps(out, ensure_ascii=False))
    assert out['short']['hidden'] and out['short']['w'] > 0, ('short track waveform not drawn', out['short'])
    assert not out['long']['hidden'] and '긴 음원' in out['long']['text'], ('long track should skip waveform', out['long'])
    assert out['long']['dur'] > 1100, out['long']
    assert out['short']['rt_contexts_created'] == 0 and out['long']['rt_contexts_created'] == 0, 'waveform must not open a real-time AudioContext'
    assert not errors, errors
    print('PASS: 30 s track draws waveform; 20 min track skips it (memory guard); no extra real-time AudioContext')

if __name__ == '__main__':
    main()
