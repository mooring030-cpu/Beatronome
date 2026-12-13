"""Beatronome v0.27 tuner fit check: string buttons and mic button stay above the bottom menu (no clipping)
for 6 sizes x 4 instruments. iPhone home-screen safe areas are emulated (top inset via --m22-top, home bar via
nav padding) and are applied AFTER load, so the border-box nav observer is exercised too. Chromium only."""
import sys,functools,http.server,socketserver,threading,json
from playwright.sync_api import sync_playwright
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a):pass
ROOT=sys.argv[1] if len(sys.argv)>1 else '.'
srv=socketserver.TCPServer(('127.0.0.1',0),functools.partial(Q,directory=ROOT));threading.Thread(target=srv.serve_forever,daemon=True).start()
# (name, w, h, top inset, bottom inset) — iPhone home-screen app safe areas emulated with CSS vars
SIZES=[('15ProMax_app',430,932,59,34),('15_app',393,852,59,34),('SE_app',375,667,20,0),('mini_app',375,812,50,34),('ipad',820,1180,24,20),('laptop',1366,768,0,0)]
fails=[]
with sync_playwright() as p:
    b=p.chromium.launch(args=['--no-sandbox'])
    for name,w,h,top,bot in SIZES:
        for inst in ['bass4','bass6','electric','chromatic']:
            pg=b.new_page(viewport={'width':w,'height':h},service_workers='block')
            pg.add_init_script("try{localStorage.setItem('beatronome-onboarding-done','1')}catch(e){}")
            pg.goto(f'http://127.0.0.1:{srv.server_address[1]}/index.html');pg.wait_for_timeout(300)
            pg.add_style_tag(content=f":root{{--m22-top:{max(10,top)}px!important}} .bottom-nav{{padding-bottom:{bot}px!important}}")
            pg.evaluate(f"()=>{{window.BeatronomeAPI.switchTab('tuner');const s=document.getElementById('tunerInstrument');s.value='{inst}';s.dispatchEvent(new Event('change'));document.getElementById('toast').style.display='none'}}");pg.wait_for_timeout(300)
            r=pg.evaluate("""()=>{const nav=document.querySelector('.bottom-nav').getBoundingClientRect().top;const strs=[...document.querySelectorAll('#tunerStrings>*')].map(e=>e.getBoundingClientRect());const mic=document.getElementById('toggleTunerMic').getBoundingClientRect();const note=document.getElementById('tunerNote').getBoundingClientRect();const d=document.querySelector('.tuner-display');return {nav:Math.round(nav),strBottom:Math.round(Math.max(...strs.map(r=>r.bottom))),n:strs.length,micBottom:Math.round(mic.bottom),noteH:Math.round(note.height),dispOverflow:d.scrollHeight>d.clientHeight+1,scroll:document.documentElement.scrollHeight>innerHeight+1}}""")
            ok=r['strBottom']<=r['nav'] and not r['dispOverflow'] and r['micBottom']<r['nav']
            pass
            if not ok:fails.append((name,inst,r))
            print(name,inst,'OK' if ok else 'CUT',r)
            pg.close()
    b.close()
srv.shutdown()
print('FAILS',len(fails))
if fails:
    sys.exit(1)
print('QA_V027_TUNER_FIT: PASS (6 sizes x 4 instruments, strings and mic above the menu, display not overflowing)')
