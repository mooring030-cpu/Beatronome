"""Beatronome v0.22 metronome full-screen layout + Stage mode check (Chromium, local HTTP).

For 7 viewports (iPhone SE .. 1920x1080):
  - the metronome tab fills the screen with no page scroll and no horizontal overflow,
  - every main control is fully on screen, above the bottom navigation, and not covered,
  - touch targets: START >= 76 px, -/+ >= 56 px, TAP / meter / subdivision buttons >= 36 px wide and 42 px tall,
  - beat cells are at least 72 px tall (v0.21 was 56-60 px).
Stage mode (390 and 1366): BPM -/+, TAP, beats -/+, denominator and subdivision cycle,
pulse flashes on the beat while playing and stops when PULSE is turned off; BPM Lock blocks meter edits.
Chromium emulation only — not a real iPhone/iPad.
"""
import sys, json, functools, http.server, socketserver, threading
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parent
SIZES = [('se', 375, 667), ('i15', 390, 844), ('max', 430, 932), ('ipad', 820, 1180), ('ipadL', 1180, 820), ('laptop', 1366, 768), ('fhd', 1920, 1080)]
CONTROLS = ['#minusBpm', '#playButton', '#plusBpm', '#tapTempo', '#beatsMinus', '#beatsPlus', '.m22-select-face',
            '#denominatorSeg [data-den="16"]', '#subdivisionSeg [data-sub="6"]', '#openMeterChainSheet', '#openQuickSetupSheet', '#openStageMode']


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


GEOM = """(sels)=>{const nav=document.querySelector('.bottom-nav').getBoundingClientRect().top;const out={};
for(const s of sels){const e=document.querySelector(s);const r=e.getBoundingClientRect();const cx=r.left+r.width/2,cy=r.top+r.height/2;
 const hit=document.elementFromPoint(cx,cy);out[s]={w:Math.round(r.width),h:Math.round(r.height),top:Math.round(r.top),bottom:Math.round(r.bottom),
 left:Math.round(r.left),right:Math.round(r.right),covered:!(hit&&(hit===e||e.contains(hit)||hit.contains(e)))};}
const dots=[...document.querySelectorAll('#beatGrid .beat-dot')].map(d=>Math.round(d.getBoundingClientRect().height));
return {nav,scrollH:document.documentElement.scrollHeight,scrollW:document.documentElement.scrollWidth,innerH:innerHeight,innerW:innerWidth,c:out,dots};}"""


def main():
    srv = socketserver.TCPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(ROOT)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    url = f'http://127.0.0.1:{srv.server_address[1]}/index.html'
    fails, report = [], {}
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--no-sandbox', '--autoplay-policy=no-user-gesture-required'])
        for name, w, h in SIZES:
            ctx = b.new_context(viewport={'width': w, 'height': h}, has_touch=w < 1000, service_workers='block')
            pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
            pg.add_init_script("try{localStorage.setItem('beatronome-onboarding-done','1');localStorage.setItem('beatronome-onboarded-v11','1');}catch(e){}")
            pg.goto(url); pg.wait_for_timeout(500)
            pg.evaluate("()=>{for(const id of ['toast','undoBar'])document.getElementById(id)?.classList.add('hidden');}")
            g = pg.evaluate(GEOM, CONTROLS)
            r = {'scrollH': g['scrollH'], 'dots': g['dots']}
            if g['scrollH'] > g['innerH'] + 1: fails.append(f'{name}: page scrolls {g["scrollH"]}>{g["innerH"]}')
            if g['scrollW'] > g['innerW'] + 1: fails.append(f'{name}: horizontal overflow')
            for s, c in g['c'].items():
                if c['top'] < 0 or c['bottom'] > g['nav'] + 1 or c['left'] < 0 or c['right'] > g['innerW']:
                    fails.append(f'{name}: {s} off-screen/under nav {c}')
                if c['covered']: fails.append(f'{name}: {s} covered')
            c = g['c']
            if min(c['#playButton']['w'], c['#playButton']['h']) < 76: fails.append(f'{name}: START small {c["#playButton"]}')
            for s in ['#minusBpm', '#plusBpm']:
                if min(c[s]['w'], c[s]['h']) < 56: fails.append(f'{name}: {s} small')
            for s in ['#tapTempo', '#beatsMinus', '#beatsPlus', '#denominatorSeg [data-den="16"]', '#subdivisionSeg [data-sub="6"]']:
                if c[s]['w'] < 36 or c[s]['h'] < 42: fails.append(f'{name}: {s} touch target {c[s]["w"]}x{c[s]["h"]}')
            if min(g['dots']) < 72: fails.append(f'{name}: beat cells {g["dots"]}')
            r['play'] = c['#playButton']['w']; r['sub_btn'] = f'{c["#subdivisionSeg [data-sub=\"6\"]"]["w"]}x{c["#subdivisionSeg [data-sub=\"6\"]"]["h"]}'
            # sheets fit the viewport, head visible, START works inside the sheet
            for sheet, opener in [('#meterChainSheet', '#openMeterChainSheet'), ('#quickSetupSheet', '#openQuickSetupSheet')]:
                pg.click(opener); pg.wait_for_timeout(120)
                box = pg.locator(f'{sheet} .m22-sheet').bounding_box()
                if box['y'] < -1 or box['y'] + box['height'] > h + 1: fails.append(f'{name}: {sheet} exceeds viewport {box}')
                if not pg.locator(f'{sheet} [data-m22-play]').is_visible(): fails.append(f'{name}: {sheet} START hidden')
                pg.click(f'{sheet} [data-m22-close]')
            # v0.23 hotfix: with 고급 기능 open, sheet sections keep full height (body scrolls, nothing squeezed)
            pg.click('#openQuickSetupSheet'); pg.wait_for_timeout(100)
            if pg.evaluate('document.body.classList.contains("simple-ui")'): pg.click('#toggleSimpleMode'); pg.wait_for_timeout(200)
            sq = pg.evaluate("""()=>[...document.querySelectorAll('#quickSetupSheet .m22-sheet-body>*')].filter(e=>e.offsetParent).map(e=>({c:e.className.split(' ')[0],h:e.clientHeight,sh:e.scrollHeight}))""")
            for e in sq:
                if e['sh'] > e['h'] + 2: fails.append(f'{name}: quick setup section squeezed {e}')
            strip = pg.locator('#quickSetupSheet .core-setting-strip').bounding_box(); sel = pg.locator('#quickSoundSelect').bounding_box()
            if sel['x'] < strip['x'] or sel['y'] < strip['y'] or sel['y'] + sel['height'] > strip['y'] + strip['height'] + 1: fails.append(f'{name}: sound select outside its card')
            pg.click('#toggleSimpleMode'); pg.click('#quickSetupSheet [data-m22-close]')
            if errs: fails.append(f'{name}: errors {errs[:2]}')
            report[name] = r
            if name in ('i15', 'laptop'):
                pg.click('#openStageMode'); pg.wait_for_timeout(150)
                api = 'window.BeatronomeAPI'
                bpm0 = pg.evaluate(f'{api}.getBpm()'); pg.click('#stagePlus'); pg.click('#stagePlus'); pg.click('#stageMinus')
                if pg.evaluate(f'{api}.getBpm()') != bpm0 + 1: fails.append(f'{name}: stage BPM +/-')
                pg.click('#stageBeatsPlus')
                if pg.evaluate(f'{api}.getDebugSnapshot().meter') != '5/4': fails.append(f'{name}: stage beats +')
                pg.click('#stageBeatsMinus'); pg.click('#stageDen')
                if pg.evaluate(f'{api}.getDebugSnapshot().meter') != '4/8': fails.append(f'{name}: stage denominator cycle')
                pg.click('#stageDen'); pg.click('#stageDen'); pg.click('#stageDen')
                pg.click('#stageSub')
                if pg.evaluate(f'{api}.getDebugSnapshot().subdivision') != 2: fails.append(f'{name}: stage subdivision cycle')
                pg.click('#stageSub'); pg.click('#stageSub'); pg.click('#stageSub'); pg.click('#stageSub'); pg.click('#stageSub')
                if pg.evaluate(f'{api}.getDebugSnapshot().subdivision') != 1: fails.append(f'{name}: stage subdivision wraps')
                for i in range(4): pg.click('#stageTap'); pg.wait_for_timeout(400)
                tap_bpm = pg.evaluate(f'{api}.getBpm()')
                if not 135 <= tap_bpm <= 165: fails.append(f'{name}: stage TAP -> {tap_bpm}')
                pg.evaluate("""()=>{window.__pulses=0;new MutationObserver(m=>{for(const x of m){const c=x.target.className;if(/pulse-(accent|normal)/.test(c))window.__pulses++;}}).observe(document.getElementById('stageOverlay'),{attributes:true,attributeFilter:['class']});}""")
                pg.click('#stagePlay'); pg.wait_for_timeout(2200)
                on = pg.evaluate('window.__pulses')
                pg.click('#stagePulseToggle'); pg.evaluate('window.__pulses=0'); pg.wait_for_timeout(1500)
                off = pg.evaluate('window.__pulses')
                if on < 3: fails.append(f'{name}: stage pulse count {on}')
                if off != 0: fails.append(f'{name}: pulse still flashing when OFF ({off})')
                pg.click('#stagePulseToggle'); pg.click('#stagePlay')
                pg.click('#stageLock'); pg.click('#stageBeatsPlus')
                if pg.evaluate(f'{api}.getDebugSnapshot().meter') != '4/4': fails.append(f'{name}: BPM Lock did not block meter edit')
                pg.click('#stageLock')
                pg.screenshot(path=str(ROOT / f'QA_v022_STAGE_{w}.png'))
                pg.click('#closeStageMode')
                report[name]['stage'] = {'pulses_on': on, 'pulses_off': off, 'tap_bpm': tap_bpm}
            pg.screenshot(path=str(ROOT / f'QA_v022_LAYOUT_{w}x{h}.png'))
            ctx.close()
        b.close()
    srv.shutdown()
    print(json.dumps(report, ensure_ascii=False))
    if fails:
        print('FAIL', json.dumps(fails, ensure_ascii=False, indent=1)); sys.exit(1)
    print(f'QA_V022_LAYOUT: PASS ({len(SIZES)} viewports: no page scroll, all controls on screen and uncovered, big touch targets, tall beat cells; sheets fit; Stage controls + pulse)')


if __name__ == '__main__':
    main()
