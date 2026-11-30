"""Chromium WebAudio smoke: rapid live BPM updates must not create closely-spaced clicks.
WebAudio timestamp validation only; it does not measure actual iPhone speaker amplitude.
"""
from pathlib import Path
from playwright.sync_api import sync_playwright
from bs4 import BeautifulSoup
ROOT=Path(__file__).resolve().parent
soup=BeautifulSoup((ROOT/'index.html').read_text(),'html.parser')
for tag in list(soup.select('link[rel=stylesheet]')):
    new=soup.new_tag('style');new.string=(ROOT/'beatronome.bundle.css').read_text();tag.replace_with(new)
for tag in list(soup.select('script[src]')):
    local=(tag.get('src') or '').split('?')[0].removeprefix('./')
    if (ROOT/local).is_file():tag.attrs.pop('src',None);tag.string=(ROOT/local).read_text()
markup=str(soup)
with sync_playwright() as pw:
  b=pw.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage','--autoplay-policy=no-user-gesture-required'])
  pg=b.new_page(viewport={'width':390,'height':800},service_workers='block')
  errors=[];pg.on('pageerror',lambda e:errors.append(str(e)))
  pg.evaluate("""() => { const d={}; for(const nm of ['localStorage','sessionStorage']) Object.defineProperty(window,nm,{configurable:true,value:{getItem:k=>d[k]??null,setItem:(k,v)=>{d[k]=String(v)},removeItem:k=>delete d[k],clear:()=>{}}}); }""")
  pg.set_content(markup,wait_until='domcontentloaded')
  pg.evaluate('''() => {
    window.__soundQA={events:[],failed:[]};
    for(const k of ['OscillatorNode','AudioBufferSourceNode']){
      const klass=window[k];if(!klass)continue;
      const oldStart=klass.prototype.start,oldStop=klass.prototype.stop;
      klass.prototype.start=function(when){
        const v=(typeof when==='number')?when:this.context.currentTime;
        const e={when:v,kind:k,canceled:false,now:this.context.currentTime};
        this.__qaEvent=e;window.__soundQA.events.push(e);
        return oldStart.apply(this,arguments);
      };
      klass.prototype.stop=function(){
        if(this.__qaEvent&&this.context.currentTime<this.__qaEvent.when-.001)
          this.__qaEvent.canceled=true;
        return oldStop.apply(this,arguments);
      };
    }
    localStorage.setItem('beatronome-onboarding-done','1');
    localStorage.setItem('beatronome-onboarded-v11','1');
  }''')
  pg.evaluate("document.getElementById('onboardingOverlay').style.setProperty('display','none','important')")
  pg.locator('#playButton').click()
  pg.wait_for_timeout(400)
  assert pg.evaluate('window.BeatronomeAPI.isPlaying()'), 'metronome did not start'
  for i in range(16):
   pg.evaluate('(bpm) => window.BeatronomeAPI.setBpm(bpm)',121+i)
   pg.wait_for_timeout(68)
  pg.wait_for_timeout(500)
  r=pg.evaluate('''() => ({bpm:window.BeatronomeAPI.getBpm(),
       now:window.BeatronomeAPI.isPlaying(),events:window.__soundQA.events})''')
  active=sorted(set(round(e['when'],3) for e in r['events'] if not e['canceled'] and e['when']>0.05))
  near=[(x,y) for x,y in zip(active,active[1:]) if y-x<.085]
  assert len(r['events'])>2,'no Web Audio nodes were scheduled'
  assert r['bpm']==136,r['bpm']
  assert not near,('near-coincident Web Audio clicks',near,active)
  assert not errors,errors
  print('PASS: real Chromium AudioContext START + 16 BPM updates (~70 ms apart); no click timestamps closer than 85 ms')
  print('AUDIT: observed_nodes=%d, active_distinct_click_times=%d, closest_spacing_sec=%s'%(len(r['events']),len(active),round(min((y-x for x,y in zip(active,active[1:])),default=0),3)))
  pg.locator('#playButton').click()
  assert not pg.evaluate('window.BeatronomeAPI.isPlaying()'),'STOP failed'
  b.close()
