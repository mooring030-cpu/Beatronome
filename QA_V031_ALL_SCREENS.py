"""Beatronome all-screens audit under real phone conditions (safe areas, iOS default button padding, short app window).
Every tab, sub-tab, sheet, overlay and settings category: nothing cut, overlapping, covered, off screen, or under the clock/home bar.
Usage: python3 QA_V031_ALL_SCREENS.py [ROOT] [view filter] [screen filter]   (SHOT=dir saves a picture of each failing screen)"""
import sys, os, json, threading, functools, socketserver
from pathlib import Path
from playwright.sync_api import sync_playwright
import QA_V030_IPHONE_FIT as F
F.ROOT = ROOT = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else Path(__file__).resolve().parent
VF, SF, SHOT = (sys.argv + ['', '', ''])[2], (sys.argv + ['', '', ''])[3], os.environ.get('SHOT')
VIEWS = [('mini app', 375, 762, 812, 50, 34, 0), ('SE app', 375, 667, 667, 20, 0, 0), ('small 320', 320, 568, 568, 0, 0, 0), ('16 Pro app', 402, 874, 874, 62, 34, 0), ('Pro Max app', 430, 932, 932, 59, 34, 0),
         ('mini landscape', 812, 375, 375, 0, 21, 50), ('Pro Max landscape', 932, 430, 430, 0, 21, 59), ('iPad app', 820, 1180, 1180, 24, 20, 0), ('iPad landscape', 1180, 820, 820, 24, 20, 0), ('desktop', 1440, 900, 900, 0, 0, 0)]
snap = dict(bpm=100, beatsPerBar=4, denominator=4)
LONG = '아주 긴 이름의 연습 프리셋 · Autumn practice with walking bass 120→180'
SEED = dict(bpm=160, beatsPerBar=7, pattern=['accent'] + ['normal'] * 6, playbackMode='both', library=dict(
    routines=[dict(id='r', name=LONG, steps=[dict(id='a', name=LONG, durationMin=5, snapshot=snap)] * 2)], setlists=[dict(id='l', name=LONG, songs=[dict(id=f's{i}', name=LONG, note=LONG * 2, snapshot=snap) for i in range(3)])],
    chordCharts=[dict(id='c', name=LONG, text='Bbm(maj7) Ebmaj7/Bb F#m7b5 Dbm7/Ab | Abm(maj7)/Eb | % | %')], practiceLogs={'2026-12-20': dict(total=36000, metronome=20000, groove=6000, tuner=10000)}),
    meterChainEnabled=False, meterChain=[dict(id=f'm{i}', beats=b, denominator=8, repeatBars=4, pattern=['accent'] + ['normal'] * (b - 1)) for i, b in enumerate((7, 5, 9, 11))])
PRE = [dict(id=f'p{i}', name=LONG if i % 2 else f'P{i}', bpm=90 + i, savedAt=9 - i, updatedAt=9 - i) for i in range(6)]
T = lambda t: f"BeatronomeAPI.switchTab('{t}')"
C = lambda s: f"document.querySelector('{s}').click()"
SET = "document.getElementById('moreSettings').click()"
SCREENS = [('metronome', T('metronome'), 'full'), ('metronome chain', T('metronome') + ";document.getElementById('meterChainToggle').click()", 'full'), ('metronome playing', T('metronome') + ';BeatronomeAPI.start()', 'full'),
           ('metronome large text', T('metronome') + ";(e=>{e.value='large';e.dispatchEvent(new Event('change'));})(document.getElementById('interfaceSize'))", 'full'),
           ('metronome one hand', T('metronome') + ";document.getElementById('oneHandToggle').click()", ''),
           ('groove drums', T('groove') + ';' + C('[data-groove-view=drums]'), ''), ('groove metro', T('groove') + ';' + C('[data-groove-view=metro]'), ''), ('tuner', T('tuner'), 'full'),
           ('tuner settings', T('tuner') + ";document.querySelectorAll('#tabTuner details').forEach(d=>d.open=true)", ''),
           ('tuner bass6', T('tuner') + ";(e=>{e.value='bass6';e.dispatchEvent(new Event('change'));})(document.getElementById('tunerInstrument'))", 'full'),
           ('practice', T('practice') + ";document.querySelectorAll('#tabPractice details').forEach(d=>d.open=true)", ''),
           *[(f'tools {i}', T('practiceTools') + f";document.querySelectorAll('#practiceToolsNav button')[{i}]?.click()", '') for i in range(4)],
           ('set list running', T('practiceTools') + ";document.querySelector('#setlistList [data-start]').click();" + T('metronome'), ''), ('set list on groove', "document.querySelector('#setlistList [data-start]').click();" + T('groove'), ''),
           ('more', T('more'), ''), ('presets', T('presets'), ''), ('sound', T('sound'), ''), ('manual', T('manual'), ''), ('chords', T('chords') + ";(s=>{s.value='c';s.onchange({target:s});})(document.getElementById('chordForm'));document.getElementById('chordEdit').click()", ''),
           *[(f'theory {i}', T('knowledge') + f";document.querySelectorAll('#knowledgeNav button')[{i}].click()", '') for i in range(4)],
           *[(f'ear {i}', T('ear') + f";document.querySelector('[data-ear-inst={i}]').click()", '') for i in ('bass', 'bass5', 'guitar', 'piano')], ('ear quiz menu', T('ear') + ';' + C('[data-ear-mode=quiz]'), ''),
           *[(f'ear quiz {i} {l}', T('ear') + f";document.querySelector('[data-ear-mode=quiz]').click();document.querySelector('[data-ear-inst={i}]').click();document.querySelector('[data-ear-level=\"{l}\"]').click();document.getElementById('earStart').click();const q=BeatronomeEar.qaQuiz().q,k=[...document.querySelectorAll('.ear-key:not(:disabled)')].find(x=>x.offsetParent&&x.dataset.midi%12!==q.answer);(k||[...document.querySelectorAll('[data-ear-answer]')].find(x=>x.dataset.earAnswer!==q.answer)).click()", '') for i, l in (('bass5', 3), ('guitar', 4), ('piano', 4), ('bass', 1), ('piano', 5))],
           ('chain sheet', T('metronome') + ';' + C('#openMeterChainSheet') + ";document.getElementById('meterChainToggle').click()", 'over:#meterChainSheet'),
           ('quick sheet', T('metronome') + ';' + C('#openQuickSetupSheet'), 'over:#quickSetupSheet'), ('quick sheet advanced', T('metronome') + ';' + C('#openQuickSetupSheet') + ";document.getElementById('toggleSimpleMode').click()", 'over:#quickSetupSheet'),
           ('stage', C('#moreStageMode'), 'over:#stageOverlay'), ('stage with set list', "document.querySelector('#setlistList [data-start]').click();" + C('#moreStageMode'), 'over:#stageOverlay'), ('focus', C('#focusModeButton'), 'over:#focusOverlay'),
           ('search', C('#openGlobalSearch'), 'over:#globalSearchOverlay'), ('onboarding', "document.getElementById('replayOnboarding').click()", 'over:#onboardingOverlay'), ('mini player', "document.getElementById('settingsMiniMode').click()", 'over:#miniPlayer'),
           *[(f'settings {c}', SET + f";document.querySelector('[data-setting-category=\"{c}\"]').click()", 'over:#settingsModal') for c in ('display', 'audio', 'practice', 'data', 'app')],
           ('preset menu', T('presets') + ";(e=>e?.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,clientX:100,clientY:300})))(document.querySelector('.preset-card .preset-main'))", 'over:#presetContextBackdrop'),
           ('undo bar', T('presets') + ";BeatronomeAPI.deletePresetById('p0')", '')]
JS = r"""([mode,top,bot])=>{const out=[],R=e=>e.getBoundingClientRect(),H=innerHeight,W=innerWidth,cs=e=>getComputedStyle(e);
const over=mode.startsWith('over:')?document.querySelector(mode.slice(5)):null;if(mode.startsWith('over:')&&(!over||cs(over).display==='none'))return ['did not open'];
const root=over||document.querySelector('.tab-page.active');
const nm=e=>(e.id?'#'+e.id:(e.className&&e.className.baseVal===undefined?'.'+String(e.className).trim().split(/\s+/).slice(0,2).join('.'):e.tagName))+' “'+(e.textContent||e.value||'').trim().replace(/\s+/g,' ').slice(0,22)+'”';
const vis=e=>{if(e.checkVisibility&&!e.checkVisibility())return false;if(!e.offsetParent&&cs(e).position!=='fixed')return false;const r=R(e);if(r.width<6||r.height<6)return false;for(let x=e;x&&x!==document.body;x=x.parentElement){const c=cs(x);if(+c.opacity<.05||c.visibility==='hidden')return false;}return true;};
const els=[...root.querySelectorAll('button,select,input,textarea,a,summary')].filter(vis);
const extra=over?[]:[...document.querySelectorAll('.global-practice-bar,.one-hand-dock,.mobile-scroll-dock')].filter(e=>vis(e));
const scrollable=x=>{const c=cs(x);return /auto|scroll/.test(c.overflowX+c.overflowY);};
if(document.documentElement.scrollWidth>W+1)out.push('page scrolls sideways '+document.documentElement.scrollWidth);
// cut off by a container that cannot scroll
for(const e of [...els,...root.querySelectorAll('strong,b,h2,h3,small,label,p,span')].filter(vis)){const r=R(e);for(let x=e.parentElement;x&&x!==document.documentElement;x=x.parentElement){if(scrollable(x))break;const c=cs(x);if(/hidden|clip/.test(c.overflowX+c.overflowY)&&c.textOverflow!=='ellipsis'){const p=R(x);if(r.right>p.right+2||r.left<p.left-2||r.bottom>p.bottom+2||r.top<p.top-2){out.push('cut: '+nm(e));break;}}if(cs(x).position==='fixed')break;}}
// controls overlapping one another
for(let i=0;i<els.length;i++)for(let j=i+1;j<els.length;j++){const a=els[i],b=els[j];if(a.contains(b)||b.contains(a)||a.matches('.ear-key')&&b.matches('.ear-key.black')||a.labels&&[...a.labels].some(l=>l.contains(b)))continue;const p=R(a),q=R(b);if(Math.min(p.right,q.right)-Math.max(p.left,q.left)>2&&Math.min(p.bottom,q.bottom)-Math.max(p.top,q.top)>2&&cs(a).position!=='sticky'&&cs(b).position!=='sticky'&&!a.closest('.knowledge-nav,.practice-tools-nav')&&!b.closest('.knowledge-nav,.practice-tools-nav'))out.push('overlap: '+nm(a)+' / '+nm(b));}
// text wider than its button / box
for(const e of els)if(e.tagName==='BUTTON'&&e.scrollWidth>e.clientWidth+2&&cs(e).textOverflow!=='ellipsis')out.push('text wider than button: '+nm(e));
for(const e of root.querySelectorAll('button b,button small,button strong,button span')){if(vis(e)&&e.scrollWidth>e.clientWidth+1&&cs(e).textOverflow==='ellipsis'&&/hidden/.test(cs(e).overflowX)&&!/아주 긴/.test(e.textContent))out.push('shortened: '+nm(e));}
// clock and home bar
if(over){for(const e of els){let s=false;for(let x=e.parentElement;x&&x!==over.parentElement;x=x.parentElement)if(scrollable(x)&&(x.scrollHeight>x.clientHeight+1||x.scrollWidth>x.clientWidth+1))s=true;const r=R(e);if(!s&&(r.top<top-1||r.bottom>H-bot+1&&bot<30||r.bottom>H+1||r.left<-1||r.right>W+1))out.push('off the safe screen: '+nm(e)+' '+Math.round(r.top)+'-'+Math.round(r.bottom));}}
else{scrollTo(0,0);const f=[...root.querySelectorAll('h2,.eyebrow,button,select,strong')].filter(vis).sort((a,b)=>R(a).top-R(b).top)[0];if(f&&R(f).top<top-1)out.push('under the clock: '+nm(f)+' '+Math.round(R(f).top));
 const nav=document.querySelector('.bottom-nav'),limit=Math.min(R(nav).top,...extra.map(e=>R(e).top));scrollTo(0,1e6);const l=els.filter(e=>cs(e).position!=='fixed').sort((a,b)=>R(b).bottom-R(a).bottom)[0];if(l&&R(l).bottom>limit+1)out.push('end of page covered: '+nm(l)+' by '+Math.round(R(l).bottom-limit));
 for(const e of extra)if(R(e).bottom>R(nav).top+1)out.push('bar over the menu: '+nm(e));scrollTo(0,0);}
// can really be tapped
for(const e of els){if(e.disabled)continue;e.scrollIntoView({block:'center',inline:'center',behavior:'instant'});const r=R(e),x=r.left+r.width/2,y=r.top+r.height/2,h=document.elementFromPoint(x,y);if(!h||!(e.contains(h)||h.contains(e)&&h.tagName==='LABEL'||e.labels&&[...e.labels].some(l=>l.contains(h)))){if(cs(e).pointerEvents==='none')continue;if(h&&h.closest('.undo-bar')&&/homeLogoButton|bpmLock/.test(e.id))continue; // 5 seconds, not needed right after an edit
 if(h&&h.closest('.undo-bar')&&!over&&document.documentElement.scrollHeight>H+4)continue;out.push('covered: '+nm(e)+' by '+(h?nm(h):'nothing'));}
 if(e.tagName==='BUTTON'&&/^rgb\((239, 239, 239|240, 240, 240)\)$/.test(cs(e).backgroundColor))out.push('unstyled white button: '+nm(e));
 if(r.height<28&&e.tagName==='BUTTON')out.push('small: '+nm(e)+' '+Math.round(r.height));}
return [...new Set(out)];}"""


def main():
    srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(F.Q, directory=str(ROOT))); srv.daemon_threads = True
    threading.Thread(target=srv.serve_forever, daemon=True).start(); url = f'http://127.0.0.1:{srv.server_address[1]}/index.html'; n = bad = 0; seen = {}
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required'])
        for v, w, h, sh, top, bot, side in VIEWS:
            if VF not in v: continue
            for name, act, mode in SCREENS:
                if SF not in name: continue
                c = b.new_context(viewport={'width': w, 'height': h}, screen={'width': w, 'height': sh}, is_mobile=w < 1400, has_touch=w < 1400, service_workers='block'); g = c.new_page(); er = []; g.on('pageerror', lambda e: er.append(str(e)))
                g.add_init_script(("Object.defineProperty(navigator,'standalone',{value:true});" if 'app' in v or 'land' in v else '') + "Element.prototype.requestFullscreen=()=>Promise.reject();localStorage.setItem('beatronome-onboarding-done','1');localStorage.setItem('beatronome-settings-v3',%s);localStorage.setItem('beatronome-presets-v3',%s)" % (json.dumps(json.dumps(SEED)), json.dumps(json.dumps(PRE))))
                c.new_cdp_session(g).send('Emulation.setSafeAreaInsetsOverride', {'insets': {'top': top, 'bottom': bot, 'left': side, 'right': side}})
                g.goto(url); g.wait_for_timeout(450)
                try: g.evaluate('()=>{' + act + '}'); g.wait_for_timeout(450); r = g.evaluate(JS, [mode, top, bot])
                except Exception as e: r = ['crash ' + str(e)[:200]]
                r += er; n += 1; bad += bool(r)
                for x in r: seen.setdefault((name, x), []).append(v)
                if r and SHOT:
                    g.evaluate('scrollTo(0,0)'); g.screenshot(path=f'{SHOT}/{v}_{name}.png'.replace(' ', '_'))
                c.close()
        b.close()
    for (name, x), v in seen.items(): print('FAIL', name, '|', x, '|', ', '.join(v))
    print(f'{n} screens checked, {bad} with problems'); sys.exit(1 if bad else 0)


if __name__ == '__main__': main()
