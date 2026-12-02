"""Browser runtime persistence roundtrip with mocked localStorage only."""
from pathlib import Path
from bs4 import BeautifulSoup
from playwright.sync_api import sync_playwright
import json,sys
root=Path(__file__).resolve().parent
s=BeautifulSoup((root/'index.html').read_text(encoding='utf-8'),'html.parser')
for el in s.select('script[src],link[href],img[src]'):el.decompose()
st=s.new_tag('style');st.string=(root/'beatronome.bundle.css').read_text(encoding='utf-8');s.head.append(st)
html=str(s)
files=['cloud-config.js','app.js','pitch-shifter.js','backing.js','knowledge.js','quality.js','ux-v016.js']
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 context=browser.new_context(viewport={'width':390,'height':844},is_mobile=True,has_touch=True)
 def build(seed):
  page=context.new_page();page.set_content(html)
  page.evaluate('''seed=>{const m=new Map(Object.entries(seed));const st={getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k),clear:()=>m.clear(),get length(){return m.size}};Object.defineProperty(window,'localStorage',{configurable:true,value:st});Object.defineProperty(window,'sessionStorage',{configurable:true,value:{getItem:()=>null,setItem:()=>{}}});window.__backup=()=>Object.fromEntries(m);st.setItem('beatronome-onboarding-done','1');}''',seed)
  for fn in files:page.add_script_tag(content=(root/fn).read_text(encoding='utf-8'))
  return page
 page=build({})
 for _ in range(3):page.locator('#plusBpm').tap()
 page.locator('#beatsPerBar').select_option('5');page.locator('#denominator').select_option('8');page.locator('#subdivision').select_option('2')
 page.wait_for_timeout(600)
 saved=page.evaluate('window.__backup()')
 assert 'beatronome-settings-v3' in saved,'settings must be saved'
 live=page.evaluate('window.BeatronomeAPI.getDebugSnapshot()')
 print('STATE saved',live['bpm'],live['meter'],live['subdivision'])
 assert live['bpm']==123 and live['meter']=='5/8' and live['subdivision']==2
 page.close()
 page2=build(saved)
 restored=page2.evaluate('window.BeatronomeAPI.getDebugSnapshot()')
 print('STATE reloaded',restored['bpm'],restored['meter'],restored['subdivision'])
 assert restored['bpm']==123 and restored['meter']=='5/8' and restored['subdivision']==2
 page2.close();context.close();browser.close()
print('PASS persisted BPM/meter/subdivision restored in a fresh app instance (mock localStorage)')
