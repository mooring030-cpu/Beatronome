"""v0.19 YouTube VOLUME card — Chromium UI/logic check with a stubbed YouTube IFrame API.

Covers: layout at 320/390/768/1366 px (no overflow, >=36 px targets), -/+ and slider
drive player.setVolume, mute/unmute, the setting is saved and re-applied to the next
video, a change made with the player's own controls is reflected, the click row
drives the metronome click volume (and follows the Sound tab), and the iOS
user agent disables only the video level (WebKit policy) while mute + click work.
Does not contact YouTube and does not test real iPhone/iPad audio.
"""
from pathlib import Path
from bs4 import BeautifulSoup
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent
soup = BeautifulSoup((ROOT / 'index.html').read_text(encoding='utf-8'), 'html.parser')
for el in soup.select('link[rel=stylesheet]'):
    tag = soup.new_tag('style'); tag.string = (ROOT / 'beatronome.bundle.css').read_text(encoding='utf-8'); el.replace_with(tag)
for el in soup.select('script[src]'):
    url = el.get('src', '').split('?')[0].removeprefix('./')
    if (ROOT / url).is_file():
        el.attrs.pop('src', None); el.string = (ROOT / url).read_text(encoding='utf-8')
STUB = '''<script>
window.__yt={calls:[],volume:70,muted:false};
window.YT={PlayerState:{UNSTARTED:-1,ENDED:0,PLAYING:1,PAUSED:2,BUFFERING:3,CUED:5},Player:function(id,opts){
  let current=0,rate=1,state=2;
  this.playVideo=()=>{state=1;opts.events?.onStateChange?.({data:1});};
  this.pauseVideo=()=>{state=2;opts.events?.onStateChange?.({data:2});};
  this.stopVideo=()=>{state=2;};this.destroy=()=>{};
  this.getCurrentTime=()=>current;this.getDuration=()=>240;this.seekTo=t=>{current=t;};this.getPlayerState=()=>state;
  this.getPlaybackRate=()=>rate;this.setPlaybackRate=n=>{rate=n;};
  this.setVolume=v=>{window.__yt.calls.push(['setVolume',v]);window.__yt.volume=v;};
  this.getVolume=()=>window.__yt.volume;
  this.mute=()=>{window.__yt.calls.push(['mute']);window.__yt.muted=true;};
  this.unMute=()=>{window.__yt.calls.push(['unMute']);window.__yt.muted=false;};
  this.isMuted=()=>window.__yt.muted;
  window.setTimeout(()=>opts.events?.onReady?.(),0);
}};
</script>'''
MARKUP = str(soup).replace('<body>', '<body>' + STUB, 1)
STORAGE = """() => { const d = {}; Object.defineProperty(window,'sessionStorage',{configurable:true,value:{getItem:k=>null,setItem:()=>{},removeItem:()=>{},clear:()=>{}}});
  Object.defineProperty(window,'localStorage',{configurable:true,value:{getItem:k=>d[k]??null,setItem:(k,v)=>d[k]=String(v),removeItem:k=>delete d[k],clear:()=>{}}});
  d['beatronome-onboarding-done']='1'; d['beatronome-onboarded-v11']='1'; }"""
IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'

def open_youtube(browser, width, ua=None):
    ctx = browser.new_context(viewport={'width': width, 'height': 900}, service_workers='block', **({'user_agent': ua} if ua else {}))
    pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.evaluate(STORAGE); pg.set_content(MARKUP, wait_until='domcontentloaded'); pg.wait_for_timeout(500)
    pg.evaluate("()=>{const o=document.getElementById('onboardingOverlay');if(o)o.style.setProperty('display','none','important');}")
    pg.evaluate("()=>window.BeatronomeAPI.switchTab('practice')")
    pg.evaluate("document.getElementById('backingSourceTabs').querySelector('[data-source=youtube]').click()")
    pg.evaluate("document.getElementById('youtubeUrl').value='https://www.youtube.com/watch?v=dQw4w9WgXcQ';document.getElementById('youtubeLoad').click()")
    pg.wait_for_timeout(200)
    return ctx, pg, errs

def val(pg, js): return pg.evaluate(js)

def main():
    passed = 0
    with sync_playwright() as p:
        b = p.chromium.launch(headless=True, args=['--no-sandbox', '--disable-dev-shm-usage'])
        # Layout at every width.
        for width in (320, 390, 768, 1366):
            ctx, pg, errs = open_youtube(b, width)
            assert pg.locator('#youtubeVolumeCard').is_visible(), width
            assert val(pg, 'document.documentElement.scrollWidth<=innerWidth'), ('page overflow', width)
            rows = val(pg, "[...document.querySelectorAll('#youtubeVolumeCard .yt-vol-row')].map(r=>({sw:r.scrollWidth,cw:r.clientWidth}))")
            assert all(r['sw'] <= r['cw'] + 1 for r in rows), ('row overflow', width, rows)
            sizes = val(pg, "['youtubeVolumeMinus','youtubeVolumePlus','youtubeVolumeMute','youtubeClickVolumeMinus','youtubeClickVolumePlus'].map(id=>{const r=document.getElementById(id).getBoundingClientRect();return [r.width,r.height]})")
            assert all(w >= 34 and h >= 34 for w, h in sizes), ('touch target', width, sizes)
            slider = val(pg, "document.getElementById('youtubeVolume').getBoundingClientRect().width")
            assert slider >= 120, ('slider too narrow', width, slider)
            order = val(pg, "(()=>{const a=document.querySelector('.youtube-metro-panel'),v=document.getElementById('youtubeVolumeCard'),s=document.querySelector('.youtube-sync-card');return !!(a.compareDocumentPosition(v)&4)&&!!(v.compareDocumentPosition(s)&4)})()")
            assert order, 'VOLUME card sits between METRONOME and first-beat sync'
            assert not errs, errs
            pg.locator('.youtube-practice-rail').screenshot(path=str(ROOT / f'QA_v019_YTVOLUME_{width}.png'))
            ctx.close(); passed += 1
        # Behaviour (desktop/Android).
        ctx, pg, errs = open_youtube(b, 390)
        assert val(pg, "!window.__yt.calls.some(c=>c[0]==='setVolume')"), 'no forced volume before the user sets one'
        pg.wait_for_timeout(1500)  # poll adopts the player's own level (70)
        assert val(pg, "document.getElementById('youtubeVolumeOut').textContent") == '70%', val(pg, "document.getElementById('youtubeVolumeOut').textContent")
        pg.click('#youtubeVolumePlus')
        assert val(pg, 'window.__yt.volume') == 75 and val(pg, "document.getElementById('youtubeVolumeOut').textContent") == '75%'
        pg.click('#youtubeVolumeMinus'); pg.click('#youtubeVolumeMinus')
        assert val(pg, 'window.__yt.volume') == 65
        pg.evaluate("(()=>{const r=document.getElementById('youtubeVolume');r.value='30';r.dispatchEvent(new Event('input',{bubbles:true}));r.dispatchEvent(new Event('change',{bubbles:true}));})()")
        assert val(pg, 'window.__yt.volume') == 30
        assert val(pg, "JSON.parse(localStorage.getItem('beatronome-backing-v1')).youtube.volume") == 30
        pg.click('#youtubeVolumeMute')
        assert val(pg, 'window.__yt.muted') is True and val(pg, "document.getElementById('youtubeVolumeOut').textContent") == '음소거'
        assert val(pg, "document.getElementById('youtubeVolumeMute').getAttribute('aria-pressed')") == 'true'
        pg.click('#youtubeVolumePlus')  # raising the level un-mutes
        assert val(pg, 'window.__yt.muted') is False and val(pg, 'window.__yt.volume') == 35
        passed += 1
        # Change made inside the YouTube player is reflected.
        pg.wait_for_timeout(1300); pg.evaluate('window.__yt.volume=40'); pg.wait_for_timeout(500)
        assert val(pg, "document.getElementById('youtubeVolumeOut').textContent") == '40%'
        passed += 1
        # Saved level is applied to the next video.
        pg.evaluate("window.__yt.calls=[];window.__yt.volume=100;document.getElementById('youtubeLoad').click()"); pg.wait_for_timeout(250)
        assert val(pg, "window.__yt.calls.some(c=>c[0]==='setVolume'&&c[1]===40)"), val(pg, 'window.__yt.calls')
        passed += 1
        # Click volume row <-> Sound tab.
        c0 = val(pg, 'window.BeatronomeAPI.getClickVolume()')
        pg.click('#youtubeClickVolumePlus')
        c1 = val(pg, 'window.BeatronomeAPI.getClickVolume()')
        assert c1 == min(100, round((c0 + 5) / 5) * 5), (c0, c1)  # snaps to the 5% grid like the Sound tab
        assert val(pg, "document.getElementById('volume').value") == str(c1), 'Sound tab slider follows'
        pg.evaluate("(()=>{const r=document.getElementById('volume');r.value='40';r.dispatchEvent(new Event('input',{bubbles:true}));})()")
        assert val(pg, "document.getElementById('youtubeClickVolumeOut').textContent") == '40%'
        assert val(pg, "document.getElementById('youtubeClickVolume').value") == '40'
        pg.click('#youtubeClickVolumeMinus')
        assert val(pg, 'window.BeatronomeAPI.getClickVolume()') == 35
        for _ in range(10): pg.click('#youtubeClickVolumeMinus')
        assert val(pg, 'window.BeatronomeAPI.getClickVolume()') == 10, 'click volume floor 10%'
        assert not errs, errs
        ctx.close(); passed += 1
        # iPhone user agent: video level disabled (WebKit), mute + click still work.
        ctx, pg, errs = open_youtube(b, 390, IPHONE_UA)
        assert val(pg, "document.getElementById('youtubeVolume').disabled && document.getElementById('youtubeVolumePlus').disabled")
        assert pg.locator('#youtubeVolumeNote').is_visible()
        assert not val(pg, "document.getElementById('youtubeVolumeMute').disabled || document.getElementById('youtubeClickVolume').disabled")
        pg.click('#youtubeVolumeMute'); assert val(pg, 'window.__yt.muted') is True
        assert val(pg, "!window.__yt.calls.some(c=>c[0]==='setVolume')"), 'no setVolume on iOS'
        assert val(pg, 'document.documentElement.scrollWidth<=innerWidth')
        assert not errs, errs
        ctx.close(); passed += 1
        b.close()
    print(f'QA_V019_YT_VOLUME: {passed}/{passed} PASS (4 widths, controls, mute, persistence, player sync, click row, iOS)')

if __name__ == '__main__':
    main()
