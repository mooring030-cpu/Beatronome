"""v0.18 real Service Worker check (Chromium, local HTTP = secure context).

Pre-creates offline caches left by older Beatronome releases plus a cache that
belongs to another app on the same origin, opens the app, and verifies that:
  * the current version's offline cache becomes complete (OFFLINE READY),
  * older 'beatronome-offline-v*' caches are deleted,
  * the other app's cache is left untouched.
It does not measure iOS storage quota or eviction.
"""
import functools, http.server, socketserver, threading, re, json
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent
VERSION = re.search(r"const VERSION = '([^']+)'", (ROOT / 'sw.js').read_text(encoding='utf-8')).group(1)
SETTINGS_KEY = re.search(r"SETTINGS_KEY\s*=\s*'([^']+)'", (ROOT / 'app.js').read_text(encoding='utf-8')).group(1)

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass

def main():
    srv = socketserver.TCPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(ROOT)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f'http://127.0.0.1:{srv.server_address[1]}'
    old = ['beatronome-offline-v0.17.10', 'beatronome-offline-v0.17.11']
    foreign = 'yomian-english-cache-v1'
    with sync_playwright() as pw:
        b = pw.chromium.launch(headless=True, args=['--no-sandbox'])
        ctx = b.new_context(viewport={'width': 390, 'height': 820}, service_workers='allow')
        pg = ctx.new_page()
        errors = []; pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.goto(base + '/THIRD_PARTY_NOTICES.txt')
        pg.evaluate("""async ([names, key]) => {
            for (const n of names) { const c = await caches.open(n); await c.put('./qa-marker', new Response('x')); }
            localStorage.setItem('beatronome-onboarding-done','1'); localStorage.setItem('beatronome-onboarded-v11','1');
        }""", [old + [foreign], SETTINGS_KEY])
        before = pg.evaluate("caches.keys()")
        pg.goto(base + '/index.html', wait_until='load')
        current = f'beatronome-offline-v{VERSION}'
        keys = []
        for _ in range(60):
            pg.wait_for_timeout(500)
            keys = pg.evaluate("caches.keys()")
            if current in keys and not any(k in keys for k in old):
                break
        status = pg.evaluate("""async () => {
            const c = await caches.open(%s); return (await c.keys()).length; }""" % json.dumps(current))
        title = pg.evaluate("document.getElementById('offlineReadyTitle')?.textContent||''")
        b.close()
    srv.shutdown()
    print(json.dumps({'version': VERSION, 'before': before, 'after': keys,
                      'current_cache_entries': status, 'offline_title': title, 'errors': errors},
                     ensure_ascii=False))
    assert set(old) <= set(before) and foreign in before, before
    assert current in keys, ('current cache missing', keys)
    assert not any(k in keys for k in old), ('old Beatronome caches not removed', keys)
    assert foreign in keys, ('another app cache was deleted', keys)
    assert status >= 30, ('current offline cache incomplete', status)
    assert not errors, errors
    print(f'PASS: real Service Worker kept {current} ({status} entries) + other app cache, removed {len(old)} old Beatronome caches')

if __name__ == '__main__':
    main()
