from pathlib import Path
from bs4 import BeautifulSoup
import base64, mimetypes
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parent
soup=BeautifulSoup((root/'index.html').read_text(encoding='utf-8'),'html.parser')
for tag in list(soup.select('link[rel=stylesheet]')):
    st=soup.new_tag('style');st.string=(root/'beatronome.bundle.css').read_text(encoding='utf-8');tag.replace_with(st)
for tag in list(soup.select('script[src]')):
    local=(tag.get('src') or '').split('?')[0].removeprefix('./')
    if (root/local).is_file():tag.attrs.pop('src',None);tag.string=(root/local).read_text(encoding='utf-8')
for tag in list(soup.select('img[src]')):
    local=(tag.get('src') or '').split('?')[0].removeprefix('./')
    if (root/local).is_file():
        tag['src']='data:'+str(mimetypes.guess_type(local)[0] or 'application/octet-stream')+';base64,'+base64.b64encode((root/local).read_bytes()).decode('ascii')
markup=str(soup)
with sync_playwright() as p:
  browser=p.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
  for width in (320,390,768,1366):
   page=browser.new_page(viewport={'width':width,'height':900}, device_scale_factor=1,service_workers='block')
   failures=[]
   page.on('pageerror',lambda e:failures.append(str(e)))
   page.evaluate("""() => {const d={};for(const k of ['localStorage','sessionStorage'])Object.defineProperty(window,k,{configurable:true,value:{getItem:key=>d[key]??null,setItem:(key,val)=>d[key]=String(val),removeItem:key=>delete d[key],clear:()=>{}}});}""");page.set_content(markup,wait_until='domcontentloaded')
   page.wait_for_timeout(700)
   page.evaluate("()=>{document.getElementById('onboardingOverlay')?.classList.add('hidden');document.getElementById('toast')?.classList.add('hidden')}")
   controls=page.locator('.tempo-action-row.tempo-transport')
   controls.scroll_into_view_if_needed()
   bounds={key:page.locator('#'+key).bounding_box() for key in ['minusBpm','playButton','plusBpm']}
   overflow=page.evaluate("()=>document.documentElement.scrollWidth > window.innerWidth")
   assert bounds['minusBpm']['x'] < bounds['playButton']['x'] < bounds['plusBpm']['x'],bounds
   assert not overflow, f'{width} horizontal overflow'
   page.screenshot(path=str(root/f'QA_v0176_{width}.png'),full_page=False)
   print('LAYOUT',width,'controls',[(k,round(v['x']),round(v['width'])) for k,v in bounds.items()],'overflow',overflow,'errors',failures[:3])
   assert not failures,failures
   if width==390:
    page.locator('#bpmValue').wait_for()
    before=int(page.locator('#bpmValue').inner_text())
    m=page.locator('#plusBpm');m.click();page.wait_for_timeout(80)
    print('SHORT TAP', before,'to',page.locator('#bpmValue').inner_text())
    assert int(page.locator('#bpmValue').inner_text())==before+1
    box=m.bounding_box(); x=box['x']+box['width']/2;y=box['y']+box['height']/2
    page.mouse.move(x,y);page.mouse.down();page.wait_for_timeout(630);page.mouse.up();page.wait_for_timeout(60)
    held=int(page.locator('#bpmValue').inner_text())
    print('HOLD', before+1,'to',held)
    assert held >= before+11 and (held-(before+1))%10==0,held
    page.locator('#bpmLock').click();lockb=int(page.locator('#bpmValue').inner_text());page.locator('#plusBpm').click();page.wait_for_timeout(80)
    assert int(page.locator('#bpmValue').inner_text())==lockb
   page.close()
  browser.close()
