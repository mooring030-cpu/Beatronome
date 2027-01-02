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
VER='0.33'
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
SCRIPTS=['cloud-config.js','app.js','backing.js','knowledge.js','chords.js','ear.js','quality.js','ux-v016.js']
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
 # v0.22 one-tap meter/subdivision controls
 page.locator('#beatsPlus').click()
 check(page.evaluate('window.BeatronomeAPI.getDebugSnapshot().meter')=='5/4',f'{label}: beats + stepper')
 page.locator('#beatsMinus').click()
 page.locator('#denominatorSeg [data-den="8"]').click()
 check(page.evaluate('window.BeatronomeAPI.getDebugSnapshot().meter')=='4/8',f'{label}: denominator one tap')
 page.locator('#denominatorSeg [data-den="4"]').click()
 page.locator('#subdivisionSeg [data-sub="3"]').click()
 check(page.evaluate('window.BeatronomeAPI.getDebugSnapshot().subdivision')==3,f'{label}: subdivision one tap')
 page.locator('#subdivisionSeg [data-sub="1"]').click()
 check(page.evaluate("getComputedStyle(document.body).userSelect")=='none',f'{label}: UI text not selectable')
 # Meter Chain button sits before Quick Setup; both open sheets with their own START
 check(page.evaluate('''()=>{
  const a=document.getElementById('openMeterChainSheet'),b=document.getElementById('openQuickSetupSheet');
  return !!(a.compareDocumentPosition(b)&Node.DOCUMENT_POSITION_FOLLOWING)&&a.getBoundingClientRect().left<b.getBoundingClientRect().left}'''),f'{label}: Meter Chain before Quick Setup')
 page.locator('#openMeterChainSheet').click()
 page.locator('#meterChainToggle').click()
 check(not page.locator('#meterChainBody').evaluate('e=>e.classList.contains("hidden")'),f'{label}: Meter Chain opens')
 page.locator('#meterChainToggle').click()
 page.locator('#meterChainSheet [data-m22-close]').click()
 check(page.locator('#meterChainSheet').evaluate('e=>e.classList.contains("hidden")'),f'{label}: Meter Chain sheet closes')
 page.locator('#openQuickSetupSheet').click()
 check(page.locator('#quickSoundSelect').is_visible() and page.locator('#liveChangeApply').is_visible(),f'{label}: Quick Setup sheet shows sound + apply timing')
 page.keyboard.press('Escape')
 check(page.locator('#quickSetupSheet').evaluate('e=>e.classList.contains("hidden")'),f'{label}: Escape closes Quick Setup')
 page.screenshot(path=str(ROOT/f'QA_v033_METRONOME_{width}.png'),full_page=False)
 nav('groove');nav('tuner');nav('practice')
 # v0.24: MY FILE removed; YouTube controls + '여기가 1박' present; AI feature absent
 check(page.locator('#backingFile').count()==0 and page.locator('#backingLocalPane').count()==0,f'{label}: MY FILE removed')
 check(page.locator('#youtubeBeatOneSet').is_visible(),f'{label}: 여기가 1박 button visible')
 # Groove metronome view: tempo + meter only
 nav('groove')
 page.locator('[data-groove-view="metro"]').click()
 check(page.locator('#grooveMetroCard').is_visible() and not page.locator('#sequencerCard').is_visible(),f'{label}: Groove metronome view')
 b0=int(page.locator('#grooveBpmValue').inner_text());page.locator('#grooveBpmPlus').click()
 check(int(page.locator('#grooveBpmValue').inner_text())==b0+1 and int(page.locator('#bpmValue').inner_text())==b0+1,f'{label}: Groove BPM + shared with metronome')
 page.locator('#grooveBpmMinus').click()
 page.locator('#grooveDenSeg [data-den="8"]').click()
 check(page.evaluate('window.BeatronomeAPI.getDebugSnapshot().meter')=='4/8',f'{label}: Groove denominator')
 page.locator('#grooveDenSeg [data-den="4"]').click()
 page.locator('[data-groove-view="drums"]').click()
 check(page.locator('#sequencerCard').is_visible(),f'{label}: Groove drums view back')
 nav('practice')
 check(page.locator('#youtubePlayTogether').count()==1 and page.locator('#youtubeMetroStop').count()==1,f'{label}: YouTube and click-only stop controls')
 check(page.locator('#youtubeLoopStartSeconds').get_attribute('placeholder')=='00:00',f'{label}: YouTube loop timecode input')
 check(page.locator('#stemGenerate').count()==0,f'{label}: AI feature stays removed')
 page.screenshot(path=str(ROOT/f'QA_v033_PRACTICE_{width}.png'),full_page=False)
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
 # v0.17.10: explicit return buttons for every More submenu.
 check(page.locator('#tabMore .more-subview-close').count()==1,f'{label}: More page close button exists')
 for tabname, tabid in [('sound','tabSound'),('presets','tabPresets'),('knowledge','tabKnowledge'),('manual','tabManual')]:
  page.locator(f'#tabMore [data-open-tab="{tabname}"]').click()
  check(page.locator('#'+tabid).evaluate("e=>e.classList.contains('active')"),f'{label}: {tabname} page opens from More')
  back=page.locator('#'+tabid+' .more-subview-close')
  check(back.is_visible() and '닫기' in back.inner_text(),f'{label}: {tabname} visible close label')
  check((back.bounding_box() or {}).get('height',0)>=39,f'{label}: {tabname} close tap target >=39px')
  back.click()
  check(page.locator('#tabMore').evaluate("e=>e.classList.contains('active')"),f'{label}: {tabname} closes to More')
 # Practice Tools can be reached from both More and Practice; back target must follow the entry.
 page.locator('#morePracticeTools').click()
 check(page.locator('#tabPracticeTools').evaluate("e=>e.classList.contains('active')"),f'{label}: practice tools opens from More')
 check('닫기' in page.locator('#backPracticePlayer').inner_text(),f'{label}: practice tools contextual back says close')
 page.locator('#backPracticePlayer').click()
 check(page.locator('#tabMore').evaluate("e=>e.classList.contains('active')"),f'{label}: practice tools contextual close returns More')
 page.locator('#morePracticeTools').click()
 page.locator('#tabPracticeTools .more-subview-close').click()
 check(page.locator('#tabMore').evaluate("e=>e.classList.contains('active')"),f'{label}: practice tools top close returns More')
 page.locator('.bottom-nav button[data-tab="practice"]').click()
 page.locator('#openPracticeTools').click()
 check('PLAYER' in page.locator('#backPracticePlayer').inner_text(),f'{label}: practice tools entered from Practice keeps Player return')
 page.locator('#backPracticePlayer').click()
 check(page.locator('#tabPractice').evaluate("e=>e.classList.contains('active')"),f'{label}: practice tools returns Practice')
 page.locator('#openPracticeTools').click()
 page.locator('#tabPracticeTools .more-subview-close').click()
 check(page.locator('#tabPractice').evaluate("e=>e.classList.contains('active')"),f'{label}: practice tools top close returns Practice origin')
 page.locator('.bottom-nav button[data-tab="more"]').click()
 # More itself can be dismissed to Metronome.
 page.locator('#tabMore [data-return-metronome]').click()
 check(page.locator('#tabMetronome').evaluate("e=>e.classList.contains('active')"),f'{label}: More close returns Metronome')
 page.locator('.bottom-nav button[data-tab="more"]').click()
 # Existing overlay close controls stay functional and accessible.
 page.locator('#openGlobalSearch').click()
 check(not page.locator('#globalSearchOverlay').evaluate("e=>e.classList.contains('hidden')"),f'{label}: Search overlay opens')
 page.locator('#closeGlobalSearch').click()
 check(page.locator('#globalSearchOverlay').evaluate("e=>e.classList.contains('hidden')"),f'{label}: Search overlay closes')
 page.locator('#moreStageMode').click()
 check(not page.locator('#stageOverlay').evaluate("e=>e.classList.contains('hidden')"),f'{label}: Stage overlay opens')
 page.locator('#closeStageMode').click()
 check(page.locator('#stageOverlay').evaluate("e=>e.classList.contains('hidden')"),f'{label}: Stage overlay closes')
 # Tablet/desktop bug: settings items with selects or buttons were auto-placed in 0px columns,
 # causing Korean/English text to stack vertically. Check EVERY category, at EVERY viewport.
 page.locator('#moreSettings').click()
 check('닫기' in page.locator('#closeSettings').inner_text(),f'{label}: Settings explicit close label')
 for category in ['display','audio','practice','data','app']:
  page.locator(f'[data-setting-category="{category}"]').click()
  records=page.evaluate('''() => [...document.querySelectorAll('.settings-category-panel.active .settings-item')].map(el=>{
      const div=el.querySelector(':scope>div'), title=div?.querySelector('strong');
      const d=div?.getBoundingClientRect(), t=title?.getBoundingClientRect();
      return {name:title?.textContent?.trim()||'unnamed',contentWidth:Math.round(d?.width||0),
        titleWidth:Math.round(t?.width||0),titleHeight:Math.round(t?.height||0),
        overflow:Math.max(0,el.scrollWidth-el.clientWidth),row:getComputedStyle(div).gridRowStart};
    })''')
  for item in records:
   check(item['contentWidth']>=90 and item['titleWidth']>=90,
      f'{label}: {category} / {item["name"]} readable horizontal width',
      str(item) if item['contentWidth']<90 or item['titleWidth']<90 else None)
   check(item['overflow']<=2,f'{label}: {category} / {item["name"]} no row clipping',str(item) if item['overflow']>2 else None)
   check(item['titleHeight']<85,f'{label}: {category} / {item["name"]} no vertical letter stacking',
      str(item) if item['titleHeight']>=85 else None)
 if label in ['small-phone-320','iphone-width-390-chromium','tablet-768-chromium','desktop-1366']:
  page.locator('[data-setting-category="display"]').click()
  page.screenshot(path=str(ROOT/f'QA_v033_SETTINGS_{width}.png'),full_page=False)
 # Exercise theme / interface size and retest display text.
 page.locator('[data-setting-category="display"]').click()
 page.locator('#themeSelect').select_option('studio')
 page.locator('#interfaceSize').select_option('large')
 size_w=page.locator('#themeSelect').evaluate('e=>e.getBoundingClientRect().width')
 check(size_w>=90,f'{label}: large UI theme selector still usable',str(size_w))
 check(page.locator('#settings-category-display').evaluate("e=>e.scrollWidth<=e.clientWidth+2"),f'{label}: large UI no display overflow')
 page.locator('#interfaceSize').select_option('normal')
 page.locator('#closeSettings').click()
 check(page.locator('#settingsModal').evaluate("e=>e.classList.contains('hidden')"),f'{label}: settings sheet closes after category switch')
 # Copy/text label changes without changing Instagram hrefs.
 artist=page.locator('.community-link[href="https://www.instagram.com/hanjazzbass/"] .community-link-copy strong')
 workshop=page.locator('.community-link[href="https://www.instagram.com/neuf_bass/"] .community-link-copy strong')
 check(artist.inner_text().strip()=='이한범 hanjazzbass',f'{label}: artist label exactly hanjazzbass',artist.inner_text())
 check(workshop.inner_text().strip()=='네프베이스 Neuf Bass',f'{label}: workshop Korean name first',workshop.inner_text())
 page.evaluate('window.scrollTo(0,0)')
 page.screenshot(path=str(ROOT/f'QA_v033_MORE_{width}.png'),full_page=True)
 check(len(errors)==0,f'{label}: no uncaught JavaScript exceptions',str(errors[:4]) if errors else None)
 if warnings:WARNING.append(f'{label}: {len(warnings)} console errors, sample={warnings[:2]}')
 PAGES.append({'viewport':label,'width':width,'height':height,'pageerrors':errors,'console_errors':warnings[:3]})
 ctx.close()

mobile_ua='Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1'
android_ua='Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36'
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,args=['--no-sandbox'],**({'executable_path':'/usr/bin/chromium'} if Path('/usr/bin/chromium').exists() else {}))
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
(ROOT/('QA_V033_BROWSER_RESULTS'+('_'+('_'.join(sys.argv[1:])) if len(sys.argv)>1 else '')+'.json')).write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
print('QA V033 LIVE BROWSER:',len(PASS),'PASS,',len(FAIL),'FAIL')
for f in FAIL:print('FAIL:',f)
for w in WARNING:print('WARNING:',w)
sys.exit(0 if not FAIL else 1)
