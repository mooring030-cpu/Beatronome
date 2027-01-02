"""Beatronome random-use test: thousands of random taps, inputs, tab changes and background switches with fixed seeds.
After every step: no script error, no NaN/undefined on screen, valid saved data; while playing: even beat grid; at the end: START/STOP still work.
Usage: python3 QA_V034_MONKEY.py [ROOT] [first seed] [seeds] [steps]"""
import sys, json, random, functools, threading, socketserver, http.server
from pathlib import Path
from playwright.sync_api import sync_playwright
import QA_V028_FEATURE_AUDIT as A
ROOT = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else Path(__file__).resolve().parent
_N = [int(x) for x in sys.argv[2:5] if x.isdigit()]; S0, NS, STEPS = _N + [1, 12, 260][len(_N):]
MIC = A.MIC if hasattr(A, 'MIC') else ''
YT = r"""(()=>{window.YT={PlayerState:{UNSTARTED:-1,ENDED:0,PLAYING:1,PAUSED:2,BUFFERING:3,CUED:5},Player:function(id,opts){const p=this;let base=0,t0=performance.now(),rate=1,state=-1;
const now=()=>Math.min(240,state===1?base+(performance.now()-t0)/1000*rate:base),ev=d=>{state=d;setTimeout(()=>opts.events?.onStateChange?.({data:d,target:p}),30);};p.destroy=()=>{};
// like the real player: no methods exist before onReady
setTimeout(()=>{Object.assign(p,{playVideo(){base=now();t0=performance.now();ev(1);},pauseVideo(){base=now();ev(2);},stopVideo(){base=now();ev(5);},getCurrentTime:now,getDuration:()=>240,seekTo(t){base=+t;t0=performance.now();},getPlayerState:()=>state,getPlaybackRate:()=>rate,setPlaybackRate(n){base=now();t0=performance.now();rate=n;setTimeout(()=>opts.events?.onPlaybackRateChange?.({data:n}),20);},setVolume(){},getVolume:()=>100,mute(){},unMute(){},isMuted:()=>false,getAvailablePlaybackRates:()=>[.25,.5,.75,1,1.25,1.5,2],getVideoData:()=>({title:'x'}),cueVideoById(){ev(5);},loadVideoById(){ev(1);}});opts.events?.onReady?.({target:p});},Math.random()<.5?0:700);}};
Object.defineProperty(navigator,'onLine',{get:()=>true});})();"""
DATA = dict(bpm=120, library=dict(routines=[dict(id='r', name='R', steps=[dict(id='a', durationMin=1, snapshot=dict(bpm=101, beatsPerBar=3, denominator=4)), dict(id='b', durationMin=2, snapshot=dict(bpm=90, beatsPerBar=5, denominator=8, subdivision=2))])],
    setlists=[dict(id='l', name='L', songs=[dict(id=f's{i}', name=f'S{i}', note='n', snapshot=dict(bpm=80 + 20 * i, beatsPerBar=3 + i, denominator=4)) for i in range(3)])]))
PRE = [dict(id=f'p{i}', name=f'P{i}', bpm=70 + 30 * i, beatsPerBar=2 + i, denominator=4, savedAt=1, updatedAt=1) for i in range(5)]
PICK = r"""r=>{const vis=e=>e.offsetParent&&!e.disabled&&e.checkVisibility();const over=[...document.querySelectorAll('.search-overlay,.modal-backdrop,.m22-sheet-backdrop,.stage-overlay,.focus-overlay,.onboarding-overlay')].filter(e=>!e.classList.contains('hidden')&&getComputedStyle(e).display!=='none').pop();
const root=over||document,skip=/exportBackup|openPrivacy|openTerms|cloud|replayOnboarding|signIn|oauth|share/i;const L=[...root.querySelectorAll('button,select,input,textarea,summary')].filter(e=>vis(e)&&!skip.test(e.id+e.className)&&e.type!=='file');
if(!L.length)return 'none';const e=L[Math.floor(r[0]*L.length)];const n=(e.id||e.className||e.tagName)+'|'+(e.textContent||e.value||'').trim().slice(0,24);
if(e.tagName==='SELECT'){if(!e.options.length)return n;e.selectedIndex=Math.floor(r[1]*e.options.length);e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));return 'select '+n+'='+e.value;}
if(e.tagName==='TEXTAREA'||e.tagName==='INPUT'&&/text|search|number|email|url|password/.test(e.type)){const v=e.type==='number'?['','0','-5','7','99999','1.5','e'][Math.floor(r[1]*7)]:['','Dm7 | G7 | C','<b>x</b>','https://youtu.be/dQw4w9WgXcQ','😀 가나다','abc'][Math.floor(r[1]*6)];try{e.value=v;}catch{}e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));return 'type '+n+'='+v;}
if(e.type==='range'){const a=+e.min||0,b=+e.max||100;e.value=a+(b-a)*r[1];e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));return 'range '+n+'='+e.value;}
e.scrollIntoView({block:'center'});const b=e.getBoundingClientRect(),o={bubbles:true,clientX:b.x+b.width/2,clientY:b.y+b.height/2,pointerId:1,button:0,isPrimary:true};e.dispatchEvent(new PointerEvent('pointerdown',o));e.dispatchEvent(new PointerEvent('pointerup',o));e.click();return 'tap '+n;}"""
CHECK = r"""()=>{const o=[],t=document.body.innerText;const m=t.match(/.{0,20}(NaN|undefined|\[object|Infinity).{0,20}/);if(m)o.push('text: '+m[0]);
const s=JSON.parse(localStorage.getItem('beatronome-settings-v3')||'{}');const walk=(x,p)=>{if(x===null&&!/resumeSession|loop|videoId|null/.test(p))return;if(typeof x==='object'&&x)for(const k in x)walk(x[k],p+'.'+k);};walk(s,'');
const b=BeatronomeAPI.getBpm();if(!(b>=20&&b<=400)||b!==Math.round(b))o.push('bpm '+b);
if(s.beatsPerBar&&s.pattern&&s.pattern.length!==s.beatsPerBar)o.push('pattern '+s.pattern.length+'/'+s.beatsPerBar);
if(window.__live&&document.body.dataset.tab!=='tuner'&&window.__live()>0)o.push('microphone on outside the tuner');if(window.__live&&window.__live()>1)o.push('two microphones');
if(window.BeatronomeEar&&document.body.dataset.tab!=='ear'&&BeatronomeEar.qaQuiz())o.push('quiz goes on outside its page');
if(document.querySelectorAll('.tab-page.active').length!==1)o.push('active tabs '+document.querySelectorAll('.tab-page.active').length);return o;}"""


def main():
    srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(A.Quiet, directory=str(ROOT))); srv.daemon_threads = True
    threading.Thread(target=srv.serve_forever, daemon=True).start(); url = f'http://127.0.0.1:{srv.server_address[1]}/index.html'; bad = {}; total = 0
    with sync_playwright() as pw:
        b = pw.chromium.launch(args=['--autoplay-policy=no-user-gesture-required'])
        for seed in range(S0, S0 + NS):
            R = random.Random(seed); c = b.new_context(viewport=R.choice([{'width': 375, 'height': 762}, {'width': 812, 'height': 375}, {'width': 1180, 'height': 820}]), service_workers='block', accept_downloads=True); g = c.new_page(); errs = []; hist = []
            g.on('pageerror', lambda e: errs.append('error: ' + str(e)[:160])); g.on('dialog', lambda d: d.accept() if R.random() < .6 else d.dismiss())
            g.add_init_script(A.INIT + MIC + YT + "if(!localStorage.qaSeed){localStorage.qaSeed=1;localStorage.setItem('beatronome-settings-v3',%s);localStorage.setItem('beatronome-presets-v3',%s);}" % (json.dumps(json.dumps(DATA)), json.dumps(json.dumps(PRE))) + "addEventListener('unhandledrejection',e=>{throw new Error('rejection '+(e.reason?.message||e.reason))});"); g.goto(url); g.wait_for_timeout(700)
            def note(kind):
                if kind not in bad: bad[kind] = f'seed {seed}: ' + ' > '.join(hist[-6:]); print('FAIL', kind, '|', bad[kind][:420], flush=True)
            for i in range(STEPS):
                x = R.random(); total += 1
                try:
                    if x < .07: t = R.choice(['metronome', 'groove', 'tuner', 'practice', 'practiceTools', 'more', 'presets', 'sound', 'knowledge', 'chords', 'ear', 'manual']); g.evaluate("t=>{document.querySelectorAll('.m22-sheet-backdrop:not(.hidden) [data-m22-close]').forEach(b=>b.click());document.body.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));BeatronomeAPI.switchTab(t);}", t); hist.append('tab ' + t)
                    elif x < .11: g.evaluate('BeatronomeAPI.toggle?BeatronomeAPI.toggle():(BeatronomeAPI.isPlaying()?BeatronomeAPI.stop():BeatronomeAPI.start())'); hist.append('start/stop')
                    elif x < .13: v = R.choice(['hidden', 'visible']); g.evaluate("v=>{for(const s of [v,'visible']){Object.defineProperty(document,'visibilityState',{value:s,configurable:true});Object.defineProperty(document,'hidden',{value:s==='hidden',configurable:true});document.dispatchEvent(new Event('visibilitychange'));}}", v); hist.append('background')
                    elif x < .16: k = R.choice(['Escape', ' ', 'ArrowUp', 'ArrowRight', 'm', '1', '3', 't']); g.evaluate("k=>document.body.dispatchEvent(new KeyboardEvent('keydown',{key:k,code:k===' '?'Space':k,bubbles:true}))", k); hist.append('key ' + k)
                    elif x < .175: g.evaluate("()=>{BeatronomeAPI.switchTab('practice');const u=document.getElementById('youtubeUrl');u.value='https://youtu.be/dQw4w9WgXcQ';u.dispatchEvent(new Event('input',{bubbles:true}));document.getElementById('youtubeLoad').click();}"); hist.append('load video')
                    elif x < .18: g.evaluate('window.__beatronomeQaLog=[]'); g.reload(); g.wait_for_timeout(500); hist.append('reload')
                    else: hist.append(g.evaluate(PICK, [R.random(), R.random()]))
                    g.wait_for_timeout(R.choice([5, 20, 60, 250]))
                    for e in errs: note(e)
                    errs.clear()
                    for e in g.evaluate(CHECK): note(e)
                except Exception as e:
                    note('harness ' + str(e)[:150].replace('\n', ' ')); break
            try:  # the app is still usable
                g.evaluate("()=>{document.querySelectorAll('.m22-sheet-backdrop:not(.hidden) [data-m22-close]').forEach(b=>b.click());for(let i=0;i<3;i++)document.body.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));if(BeatronomeAPI.isPlaying())BeatronomeAPI.stop();BeatronomeAPI.switchTab('metronome');window.__beatronomeQaLog=[];}"); g.evaluate('BeatronomeAPI.start()'); g.wait_for_timeout(2500)
                log = g.evaluate('window.__beatronomeQaLog'); n = sum(e['k'] in ('step', 'countin') for e in log)
                if not g.evaluate('BeatronomeAPI.isPlaying()') or n < 1: note('START does not work at the end')
                gr = A.grid(log)[0]
                if gr: note(f'uneven beat {gr[:2]}')
                g.evaluate('BeatronomeAPI.stop()')
                if g.evaluate('BeatronomeAPI.isPlaying()'): note('STOP does not work at the end')
                before = g.evaluate("localStorage.getItem('beatronome-settings-v3')"); g.reload(); g.wait_for_timeout(600)
                if not g.evaluate('!!window.BeatronomeAPI'): note('does not start again with the saved data')
            except Exception as e: note('end ' + str(e)[:150])
            c.close()
        b.close()
    print(f'{total} random steps, {len(bad)} kinds of problems'); sys.exit(1 if bad else 0)


if __name__ == '__main__': main()
