"""Real interactive Chromium DOM/runtime smoke tests using an injected in-memory
page. This sandbox disallows HTTP/file navigation, so no genuine Safari, external
YouTube, Instagram, Supabase or Service Worker tests are claimed. The complete
Beatronome scripts run in browser; localStorage is simulated for opaque origin.
"""
from pathlib import Path
from playwright.sync_api import sync_playwright
from bs4 import BeautifulSoup
import base64, json, traceback, sys, re

ROOT=Path(__file__).resolve().parent
VER='0.17.9'
RAW=(ROOT/'index.html').read_text(encoding='utf-8')
soup=BeautifulSoup(RAW,'html.parser')
for el in soup.select('script[src],link[href]'): el.decompose()
for img in soup.select('img[src]'):
 src=img.get('src','').removeprefix('./').split('?')[0]
 if (ROOT/src).is_file():
  mimetype='image/png' if src.endswith('.png') else 'image/svg+xml'
  img['src']='data:'+mimetype+';base64,'+base64.b64encode((ROOT/src).read_bytes()).decode('ascii')
style=soup.new_tag('style');style.string=re.sub(r'@import\s+url\([^;]+;', '',(ROOT/'beatronome.bundle.css').read_text(encoding='utf-8'), count=1);soup.head.append(style)
FIXTURE=str(soup)
SCRIPTS=['cloud-config.js','app.js','pitch-shifter.js','backing.js','knowledge.js','quality.js','ux-v016.js']
CONTACTS=[('anthonic0123','DEVELOPER','Anthonic','https://www.instagram.com/anthonic0123/'),
 ('hanjazzbass','FEATURED ARTIST','이한범','https://www.instagram.com/hanjazzbass/'),
 ('neuf_bass','BASS WORKSHOP','Neuf Bass','https://www.instagram.com/neuf_bass/')]
PASS=[];FAIL=[];WARNING=[];PAGES=[]
def check(test, name, detail=None):
 (PASS if test else FAIL).append(name+(f': {detail}' if detail else ''))

def run_view(browser,width,height,label,mobile=False,touch=False,user_agent=None):
 opts={'viewport':{'width':width,'height':height},'device_scale_factor':1,'is_mobile':mobile,'has_touch':touch,'reduced_motion':'reduce'}
 if user_agent:opts['user_agent']=user_agent
 ctx=browser.new_context(**opts)
 page=ctx.new_page()
 page.set_default_timeout(6000)
 errors=[];warnings=[]
 page.on('pageerror', lambda e:errors.append(str(e)[:330]))
 page.on('console', lambda m: warnings.append(m.text[:300]) if m.type=='error' else None)
 page.set_content(FIXTURE,wait_until='domcontentloaded',timeout=30000)
 page.evaluate('''() => {
  const makeStorage=()=>{const map=new Map();return {getItem(k){return map.has(k)?map.get(k):null},setItem(k,v){map.set(k,String(v))},removeItem(k){map.delete(k)},clear(){map.clear()},key(i){return Array.from(map.keys())[i]},get length(){return map.size}};};
  Object.defineProperty(window,'localStorage',{configurable:true,value:makeStorage()});
  Object.defineProperty(window,'sessionStorage',{configurable:true,value:makeStorage()});
  localStorage.setItem('beatronome-onboarding-done','1');
 }''')
 for fn in SCRIPTS:
  page.add_script_tag(content=(ROOT/fn).read_text(encoding='utf-8'))
 check(page.evaluate('window.BeatronomeAPI?.getVersion?.()')==VER,f'{label}: live app JavaScript loaded')
 check(page.evaluate('!!window.BeatronomeBackingAPI'),f'{label}: backing player JavaScript loaded')
 check(page.locator('.bottom-nav button').count()==5,f'{label}: five primary tabs')
 def nav(tab):
  page.locator(f'.bottom-nav button[data-tab="{tab}"]').click()
  check(page.locator(f'#tab{tab[0].upper()+tab[1:]}').evaluate("e=>e.classList.contains('active')"),f'{label}: {tab} navigation')
  off=page.evaluate('''() => ({doc:document.documentElement.scrollWidth,inner:window.innerWidth,
  body:document.body.scrollWidth,viewport:document.documentElement.clientWidth})''')
  check(off['doc']<=off['inner']+2,f'{label}: {tab} no horizontal overflow',str(off) if off['doc']>off['inner']+2 else None)

 # CORE METRONOME
 check(page.evaluate("getComputedStyle(document.body).fontFamily.includes('Pretendard Variable')"),f'{label}: Pretendard font stack')
 check(page.evaluate("parseFloat(getComputedStyle(document.querySelector('.hero-version')).fontSize)>=12"),f'{label}: metronome version label enlarged')
 check(page.locator('#bpmValue').inner_text().strip()=='120',f'{label}: BPM display initializes')
 before=int(page.locator('#bpmValue').inner_text())
 if touch:
  box=page.locator('#plusBpm').bounding_box();page.touchscreen.tap(box['x']+box['width']/2,box['y']+box['height']/2)
 else:page.locator('#plusBpm').click()
 after=int(page.locator('#bpmValue').inner_text())
 check(after==before+1,f'{label}: +1 BPM touch/click',f'{before}->{after}' if after!=before+1 else None)
 # A rapid keyboard/screen-reader activation after a finger tap must also work.
 if touch:
  page.locator('#plusBpm').focus();page.keyboard.press('Enter')
  check(page.locator('#bpmValue').inner_text().strip()=='122',f'{label}: immediate keyboard activation after touch')
  page.locator('#minusBpm').click()
 page.locator('#minusBpm').click()
 check(page.locator('#bpmValue').inner_text().strip()=='120',f'{label}: -1 BPM')
 page.locator('#bpmLock').click();page.locator('#plusBpm').click()
 check(page.locator('#bpmValue').inner_text().strip()=='120',f'{label}: BPM Lock prevents edits')
 page.locator('#bpmLock').click()
 page.locator('#beatsPerBar').select_option('7')
 page.locator('#denominator').select_option('8')
 snap=page.evaluate('window.BeatronomeAPI.getDebugSnapshot()')
 check(snap['meter']=='7/8',f'{label}: meter numerator/denominator controls',snap['meter'])
 page.locator('#beatsPerBar').select_option('4');page.locator('#denominator').select_option('4')
 page.locator('#subdivision').select_option('2')
 check(page.evaluate('window.BeatronomeAPI.getDebugSnapshot().subdivision')==2,f'{label}: subdivision controls')
 page.locator('#subdivision').select_option('1')
 # The original iOS long-press copy issue is testable only as event cancellation
 prevented=page.locator('#plusBpm').evaluate('''e=>{const event=new MouseEvent('contextmenu',{bubbles:true,cancelable:true});e.dispatchEvent(event);return event.defaultPrevented}''')
 check(prevented,f'{label}: app BPM control suppresses context-menu event')
 check(page.evaluate('''() => !document.querySelector('#backingFile').closest('button')'''),f'{label}: file selector remains native')
 # Meter Chain is above Quick Setup and still interactive
 check(page.evaluate('''()=>{
  const a=document.querySelector('.meter-chain-panel'),b=document.querySelector('.inline-core-settings');
  return !!(a.compareDocumentPosition(b)&Node.DOCUMENT_POSITION_FOLLOWING)}'''),f'{label}: Meter Chain before Quick Setup')
 page.locator('#meterChainToggle').click()
 check(not page.locator('#meterChainBody').evaluate('e=>e.classList.contains("hidden")'),f'{label}: Meter Chain opens')
 page.locator('#meterChainToggle').click()
 page.screenshot(path=str(ROOT/f'QA_v0179_METRONOME_{width}.png'),full_page=False)
 nav('groove');nav('tuner');nav('practice')
 # MY FILE and YouTube controls persist; AI feature absent
 check(page.locator('#backingVolume').count()==1,f'{label}: MY FILE volume present')
 page.locator('#backingVolume').fill('47')
 page.locator('#backingVolume').dispatch_event('input')
 check('47' in page.locator('#backingVolumeValue').inner_text(),f'{label}: MY FILE volume interaction')
 check(page.locator('#youtubePlayTogether').count()==1 and page.locator('#youtubeMetroStop').count()==1,f'{label}: YouTube and click-only stop controls')
 check(page.locator('#youtubeLoopStartSeconds').get_attribute('placeholder')=='00:00',f'{label}: YouTube loop timecode input')
 check(page.locator('#stemGenerate').count()==0,f'{label}: AI feature stays removed')
 page.screenshot(path=str(ROOT/f'QA_v0179_PRACTICE_{width}.png'),full_page=False)
 nav('more')
 heading=page.locator('#communityHeading').inner_text()
 check(heading=='Community',f'{label}: community title')
 check(page.evaluate("parseFloat(getComputedStyle(document.querySelector('.community-link-copy small')).fontSize)>=11"),f'{label}: Community role type enlarged')
 check(page.evaluate("parseFloat(getComputedStyle(document.querySelector('.community-link-copy strong')).fontSize)>=15"),f'{label}: Community names legible')
 check(page.locator('#tabMore .community-link').count()==3,f'{label}: three Instagram cards')
 check('최고의 베이시스트' not in page.locator('#tabMore').inner_text() and '최고의 베이스 공방' not in page.locator('#tabMore').inner_text(),f'{label}: subjective superlatives removed')
 cards=page.locator('#tabMore .community-link')
 for handle,role,name,url in CONTACTS:
  card=page.locator(f'#tabMore .community-link[href="{url}"]')
  check(card.count()==1 and card.is_visible(),f'{label}: {handle} link present')
  if card.count()!=1:continue
  check(role in card.inner_text() and name in card.inner_text(),f'{label}: {handle} label & name')
  check(card.get_attribute('target')=='_blank' and {'noopener','noreferrer'}<=set(card.get_attribute('rel').split()),f'{label}: {handle} secure link')
  check(bool(card.get_attribute('aria-label')),f'{label}: {handle} screen-reader label')
  box=card.bounding_box()
  check(box is not None and box['height']>=44,f'{label}: {handle} tap target >=44px',str(box) if box is None or box['height']<44 else None)
  chk=card.evaluate('''e => ({width:e.clientWidth,scroll:e.scrollWidth,computed:getComputedStyle(e).userSelect})''')
  check(chk['scroll']<=chk['width']+2,f'{label}: {handle} no card text clipping',str(chk) if chk['scroll']>chk['width']+2 else None)
 # Verify pointer/touch icon and card links fire the intended target without launching external site
 page.evaluate('''()=>{window.__out=[];document.querySelectorAll('#tabMore .community-link').forEach(a=>a.addEventListener('click',e=>{e.preventDefault();window.__out.push(e.currentTarget.href)},true));}''')
 first=page.locator('a[href="https://www.instagram.com/anthonic0123/"]')
 if touch:first.locator('.community-link-icon').tap()
 else:first.locator('.community-link-icon').click()
 check(page.evaluate('window.__out[0]')==CONTACTS[0][3],f'{label}: Instagram icon target')
 page.locator('a[href="https://www.instagram.com/hanjazzbass/"]').click()
 check(page.evaluate('window.__out[1]')==CONTACTS[1][3],f'{label}: Instagram full card click')
 last=page.locator('a[href="https://www.instagram.com/neuf_bass/"]')
 last.focus();page.keyboard.press('Enter')
 check(page.evaluate('window.__out[2]')==CONTACTS[2][3],f'{label}: keyboard accessible Instagram link')
 rights=page.locator('#tabMore details.community-rights')
 check(not rights.evaluate('e=>e.open'),f'{label}: license disclosure starts collapsed')
 rights.locator('summary').click()
 check(rights.evaluate('e=>e.open'),f'{label}: license disclosure opens')
 check(rights.locator('a[href="./THIRD_PARTY_NOTICES.txt"]').count()==1,f'{label}: license notice linked')
 rights.locator('summary').click()
 # App settings modal and close button
 page.locator('#moreSettings').click()
 check(not page.locator('#settingsModal').evaluate('e=>e.classList.contains("hidden")'),f'{label}: More settings opens')
 page.locator('#closeSettings').click()
 check(page.locator('#settingsModal').evaluate('e=>e.classList.contains("hidden")'),f'{label}: More settings closes')
 page.evaluate('window.scrollTo(0,0)')
 page.screenshot(path=str(ROOT/f'QA_v0179_MORE_{width}.png'),full_page=True)
 check(len(errors)==0,f'{label}: no uncaught JavaScript exceptions',str(errors[:4]) if errors else None)
 if warnings:WARNING.append(f'{label}: {len(warnings)} console errors, sample={warnings[:2]}')
 PAGES.append({'viewport':label,'width':width,'height':height,'pageerrors':errors,'console_errors':warnings[:3]})
 ctx.close()

mobile_ua='Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1'
android_ua='Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36'
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 for w,h,label,mobile,touch,ua in [
   (320,740,'small-phone-320',True,True,android_ua),
   (390,844,'iphone-width-390-chromium',True,True,mobile_ua),
   (430,932,'large-phone-430',True,True,android_ua),
   (768,1024,'tablet-768-chromium',True,True,mobile_ua),
   (1024,768,'tablet-landscape-1024',True,True,mobile_ua),
   (1366,900,'desktop-1366',False,False,None),
   (1920,1080,'desktop-wide-1920',False,False,None)
 ]:
  if len(sys.argv)>1 and label not in sys.argv[1:]:continue
  print('RUN',label,flush=True)
  try:run_view(browser,w,h,label,mobile,touch,ua)
  except Exception as e:
   FAIL.append(f'{label}: QA harness exception: {str(e).splitlines()[0][:220]}')
   print('EXCEPTION',label,str(e).splitlines()[0][:220])
 browser.close()
report={'version':VER,'pass':len(PASS),'fail':len(FAIL),'warnings':WARNING,'fail_details':FAIL,'pages':PAGES,'limits':[
 'Chromium viewport/touch/UA emulation is not real iOS Safari or iPadOS hardware.',
 'HTTP/file URL navigation is blocked in environment; loaded production JS in an in-memory DOM with simulated localStorage.',
 'Actual Instagram external navigation, YouTube playback, Supabase/cloud, Service Worker, microphones and physical speakers were not tested.'
]}
(ROOT/('QA_V0179_BROWSER_RESULTS'+('_'+('_'.join(sys.argv[1:])) if len(sys.argv)>1 else '')+'.json')).write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
print('QA V0179 LIVE BROWSER:',len(PASS),'PASS,',len(FAIL),'FAIL')
for f in FAIL:print('FAIL:',f)
for w in WARNING:print('WARNING:',w)
sys.exit(0 if not FAIL else 1)
