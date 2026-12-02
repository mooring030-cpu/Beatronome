"""DOM/CSS-only browser QA for Beatronome v0.17.7.
File/local host navigation is blocked in this environment. Instead inject the
actual HTML + bundled CSS, expose More, and test the markup/visual interactions.
Does not claim real app JS or external Instagram navigation tests.
"""
from pathlib import Path
import re,sys
from playwright.sync_api import sync_playwright
from bs4 import BeautifulSoup

ROOT=Path(__file__).resolve().parent
EXPECTED={
  'anthonic0123':'https://www.instagram.com/anthonic0123/',
  'hanjazzbass':'https://www.instagram.com/hanjazzbass/',
  'neuf_bass':'https://www.instagram.com/neuf_bass/',
}
PASS=[];FAIL=[]
def check(cond,name):(PASS if cond else FAIL).append(name)
html=(ROOT/'index.html').read_text('utf-8')
css=(ROOT/'beatronome.bundle.css').read_text('utf-8')
# Do not run app JS: rendering-only fixture, and no network navigation.
soup=BeautifulSoup(html,'html.parser')
for elem in soup.select('script[src],link[rel~=manifest],link[rel~=stylesheet]'):
    elem.decompose()
for img in soup.select('img[src]'): img.decompose()
more=soup.select_one('#tabMore');more['class']=['tab-page','active']
for tab in soup.select('.tab-page'):
    if tab is not more:tab['class']=[s for s in tab.get('class',[]) if s!='active']
for nav in soup.select('.bottom-nav button'):
    classes=nav.get('class',[])
    nav['class']=[x for x in classes if x!='active']+(['active'] if nav.get('data-tab')=='more' else [])
style=soup.new_tag('style');style.string=css
soup.head.append(style)
fixture=str(soup)

with sync_playwright() as p:
  browser=p.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox'])
  for width in [320,390,768,1366]:
    ctx=browser.new_context(viewport={'width':width,'height':850},device_scale_factor=1,is_mobile=width<600,has_touch=width<600)
    page=ctx.new_page()
    page.set_content(fixture,wait_until='domcontentloaded',timeout=45000)
    linklist=page.locator('#tabMore .community-link')
    check(linklist.count()==3, f'{width}px: three cards')
    for handle,url in EXPECTED.items():
      a=page.locator(f'#tabMore .community-link[href="{url}"]')
      check(a.count()==1 and a.is_visible(),f'{width}px: {handle} visible')
      check(a.get_attribute('target')=='_blank' and {'noopener','noreferrer'}<=set(a.get_attribute('rel').split()),f'{width}px: secure link {handle}')
      check(a.bounding_box()['height']>=44,f'{width}px: touch target {handle}')
    check(page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'),f'{width}px: no horizontal overflow')
    rights=page.locator('#tabMore .community-rights')
    check(not rights.evaluate('e=>e.open'),f'{width}px: credits initially closed')
    rights.locator('summary').click()
    check(rights.evaluate('e=>e.open'),f'{width}px: credits expand')
    check(rights.locator('a[href="./THIRD_PARTY_NOTICES.txt"]').is_visible(),f'{width}px: license link visible')
    rights.locator('summary').click()
    # Verify click propagation without contacting an external service.
    page.evaluate('''() => {
      window._communityClicked = '';
      document.querySelectorAll('.community-link').forEach(el =>
        el.addEventListener('click', e=> { e.preventDefault();window._communityClicked=el.href; })
      );
    }''')
    page.locator('#tabMore a[href="https://www.instagram.com/hanjazzbass/"]').click()
    check(page.evaluate('window._communityClicked')==EXPECTED['hanjazzbass'],f'{width}px: profile click target')
    # restore scroll position before screenshot
    page.evaluate('window.scrollTo(0, 0)')
    page.screenshot(path=str(ROOT/f'QA_v0177_MORE_{width}.png'),full_page=True)
    ctx.close()
  browser.close()
print('DOM + CSS RENDER QA:',len(PASS),'PASS /',len(FAIL),'FAIL')
for msg in FAIL:print('FAIL',msg)
if FAIL:sys.exit(1)
print('PASS: 4 viewports, 3 links, touch area, disclosure & overflow. App runtime / Instagram actual navigation NOT tested.')
