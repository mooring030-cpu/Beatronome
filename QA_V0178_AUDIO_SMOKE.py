"""Chromium in-memory WebAudio smoke test; does not measure speaker output.
External file/HTTP navigation is blocked; audio sample loading may fall back
from WAV to synth, and physical iOS/Bluetooth remains untested.
"""
from pathlib import Path
from bs4 import BeautifulSoup
from playwright.sync_api import sync_playwright
import sys,json
p=Path(__file__).resolve().parent
s=BeautifulSoup((p/'index.html').read_text(encoding='utf-8'),'html.parser')
for x in s.select('script[src],link[href],img[src]'):x.decompose()
t=s.new_tag('style');t.string=(p/'beatronome.bundle.css').read_text(encoding='utf-8');s.head.append(t)
checks=[];issues=[]
with sync_playwright() as pw:
 b=pw.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
 pg=b.new_page(viewport={'width':1366,'height':900})
 errors=[]
 pg.on('pageerror',lambda e:errors.append(str(e)[:260]))
 pg.set_content(str(s))
 pg.evaluate('''()=>{let m=new Map();const st={getItem:k=>m.get(k)||null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k),clear:()=>m.clear()};Object.defineProperty(window,'localStorage',{configurable:true,value:st});Object.defineProperty(window,'sessionStorage',{configurable:true,value:st});st.setItem('beatronome-onboarding-done','1')}''')
 for file in ['cloud-config.js','app.js','pitch-shifter.js','backing.js','knowledge.js','quality.js','ux-v016.js']:pg.add_script_tag(content=(p/file).read_text())
 pg.locator('#playButton').click()
 pg.wait_for_timeout(400)
 running=pg.evaluate('window.BeatronomeAPI.isPlaying()');checks.append(('START sets playing',running))
 pg.locator('#plusBpm').click();pg.locator('#plusBpm').click();pg.wait_for_timeout(300)
 state=pg.evaluate('window.BeatronomeAPI.getDebugSnapshot()')
 checks.append(('BPM +2 while playing',state['bpm']==122))
 checks.append(('BPM change does not stop playback',bool(pg.evaluate('window.BeatronomeAPI.isPlaying()'))))
 pg.locator('#playButton').click();pg.wait_for_timeout(150)
 checks.append(('STOP clears playing',not pg.evaluate('window.BeatronomeAPI.isPlaying()')))
 checks.append(('No uncaught runtime exception',len(errors)==0))
 # update source assets load failed due about:blank, can't claim actual WAV output
 issues.extend(errors)
 b.close()
print('WebAudio UI smoke test:',sum(bool(x[1]) for x in checks),'/',len(checks))
for n,ok in checks:print('PASS' if ok else 'FAIL',n)
for e in issues:print('ERROR',e)
sys.exit(0 if all(x[1] for x in checks) else 1)
