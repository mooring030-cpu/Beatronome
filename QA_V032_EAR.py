"""Beatronome v0.32 ear training: sound pitch, quiz rules, statistics, interruptions, saving (Chromium, local HTTP).
Usage: python3 QA_V032_EAR.py [ROOT] [filter]"""
import QA_V028_FEATURE_AUDIT as A
from QA_V028_FEATURE_AUDIT import API
A.TESTS.clear()
Q = 'BeatronomeEar.qaQuiz()'
SPY = r"""(()=>{window.__src=[];const o=AudioBufferSourceNode.prototype.start;AudioBufferSourceNode.prototype.start=function(t,...a){window.__src.push({t,len:this.buffer?.duration});return o.call(this,t,...a);};})();"""


def openq(P, inst='bass', level=3, ear=None, **kw):
    p = P(dict(library={'ear': dict(inst=inst, level=level, **(ear or {}))}, **kw), init=SPY); p.ev(f"{API}.switchTab('ear')"); p.ev("()=>document.querySelector('[data-ear-mode=quiz]').click()"); return p


def give(p, right=True):
    """answers the current question like a user: a key on the board or a choice button; returns the question"""
    return p.ev("""right=>{const q=BeatronomeEar.qaQuiz(),keys=[...document.querySelectorAll('.ear-key:not(:disabled)')].filter(k=>k.offsetParent),b=[...document.querySelectorAll('[data-ear-answer]')];
      const k=keys.length?keys.filter(k=>(k.dataset.midi%12===q.q.answer)===right):b.filter(x=>(x.dataset.earAnswer===q.q.answer)===right);if(!k.length)return null;k[Math.floor(Math.random()*k.length)].click();return q;}""", right)


def wait_n(p, n):
    for _ in range(60):
        q = p.ev(Q)
        if q and (q['n'] == n and q['phase'] == 'ask' or q['phase'] == 'result'): return q
        p.wait(100)


@A.test
def every_note_in_tune(P):
    """All board notes of all three instruments at 44.1/48 kHz are within 4 cents; A4 reference is followed; no clipping."""
    out = []; p = P({})
    r = p.ev(r"""()=>{const bad=[];let n=0,peak=0;for(const sr of [44100,48000])for(const [inst,a,b] of [['bass5',23,67],['guitar',40,76],['piano',36,84]])for(let m=a;m<=b;m++){const x=BeatronomeEar.qaRender(inst,m,sr).slice(2400,2400+16384);for(const v of x)peak=Math.max(peak,Math.abs(v));
      // energy at the harmonics of the expected pitch, compared with neighbours 1 semitone away, and fine tuning by parabolic search on the first 4 partials
      const f=440*2**((m-69)/12),mag=g=>{let c=0,s=0;const N=x.length;for(let i=0;i<N;i++){const w=.5-.5*Math.cos(2*Math.PI*i/N),t=2*Math.PI*g*i/sr;c+=x[i]*w*Math.cos(t);s+=x[i]*w*Math.sin(t);}return Math.hypot(c,s);};
      let best=0,at=0;for(let c=-60;c<=60;c+=2){const e=mag(f*2**(c/1200))+mag(2*f*2**(c/1200));if(e>best){best=e;at=c;}}n++;if(Math.abs(at)>4)bad.push([inst,m,sr,at]);}return {n,bad,peak};}""")
    print('   notes', r['n'], 'peak', round(r['peak'], 2))
    if r['bad']: out.append(str(r['bad'][:8]))
    if not .2 < r['peak'] <= .56: out.append(f"peak {r['peak']}")
    p = P(dict(tuner={'referenceA': 442})); p.ev(f"{API}.switchTab('ear')"); p.ev("()=>document.querySelector('[data-midi=\"33\"]').click()"); p.wait(200)
    if '55.3 Hz' not in p.ev("()=>document.getElementById('earInfo').textContent"): out.append('A4 442 not used')
    return out


@A.test
def boards_are_correct(P):
    out = []; p = P({}); p.ev(f"{API}.switchTab('ear')")
    g = lambda: p.ev("()=>[...document.querySelectorAll('#earBoard .ear-string')].filter(r=>r.querySelector('button')).map(r=>[...r.querySelectorAll('button')].map(b=>+b.dataset.midi))")
    def allpos(want, n, step=6):
        for i in range(n):
            p.ev("i=>document.querySelector(`[data-ear-pos=\"${i}\"]`).click()", i)
            if g() != [[o + f for f in range(i * step, (i + 1) * step + 1)] for o in want]: out.append(f'{want} position {i}: {g()}')
        if p.ev("()=>document.querySelectorAll('[data-ear-pos]').length") != n: out.append(f'{want}: number of positions')
    allpos((43, 38, 33, 28), 4)
    p.ev("()=>document.querySelector('[data-ear-inst=bass5]').click()")
    if g()[4] != list(range(23, 30)): out.append('5-string does not start at fret 0')
    allpos((43, 38, 33, 28, 23), 4)
    p.ev("()=>document.querySelector('[data-ear-pos=\"0\"]').click()"); p.ev("()=>document.querySelector('[data-midi=\"23\"]').click()"); p.wait(150)
    if 'B0 · 30.9 Hz' not in p.ev("()=>document.getElementById('earInfo').textContent"): out.append('low B')
    p.pg.set_viewport_size({'width': 1024, 'height': 768}); p.wait(200); allpos((43, 38, 33, 28, 23), 2, 12); p.pg.set_viewport_size({'width': 390, 'height': 844}); p.wait(200)
    p.ev("()=>document.querySelector('[data-ear-inst=guitar]').click()")
    allpos((64, 59, 55, 50, 45, 40), 2)
    p.ev("()=>document.querySelector('[data-ear-inst=piano]').click()")
    k = p.ev("()=>[...document.querySelectorAll('.ear-key')].map(b=>{const r=b.getBoundingClientRect();return [b.textContent,+b.dataset.midi,r.left+r.width/2];}).sort((a,b)=>a[2]-b[2])")
    if [x[1] for x in k] != list(range(60, 73)): out.append(f'piano order {k}')
    p.ev("()=>{document.querySelector('[data-midi=\"60\"]').click();document.querySelector('[data-midi=\"67\"]').click();}"); p.wait(150)
    if '↑ 완전5도' not in p.ev("()=>document.getElementById('earStep').textContent"): out.append('interval text')
    return out


@A.test
def questions_follow_the_rules(P):
    """300 questions per instrument and level: right note set, playable range, answer consistent, never three times in a row."""
    out = []; sets = {2: {0, 4, 7}, 3: {0, 2, 4, 5, 7, 9, 11}, 4: set(range(12))}
    for inst, lo, hi in (('bass', 28, 67), ('bass5', 23, 67), ('guitar', 40, 76), ('piano', 48, 84)):
        p = P({})
        for lv in range(1, 6):
            p.ev('([i,l])=>{BeatronomeBridge.setEar({inst:i,level:l});document.dispatchEvent(new CustomEvent("beatronome:rendered"));}', [inst, lv])
            qs = p.ev('()=>Array.from({length:300},()=>BeatronomeEar.qaMake())')
            for q in qs:
                if lv == 1 and ((q['second'] > q['first']) != (q['answer'] == 'second') or abs(q['second'] - q['first']) != q['key'] or not 1 <= q['key'] <= 7): out.append(f'{inst} L1 {q}')
                if 2 <= lv <= 4 and (q['target'] % 12 != q['answer'] or (q['target'] - q['ref']) % 12 != q['key'] or q['key'] not in sets[lv] or lv < 4 and q['ref'] % 12): out.append(f'{inst} L{lv} {q}')
                notes = [q[k] for k in ('first', 'second', 'ref', 'target', 'root') if k in q]
                if min(notes) < lo or max(notes) > hi: out.append(f'{inst} L{lv} range {q}')
            if len({q['key'] for q in qs}) != {1: 7, 2: 3, 3: 7, 4: 12, 5: 4}[lv]: out.append(f'{inst} L{lv}: not every answer appears')
        r = p.ev('()=>{const a=[];for(let i=0;i<2000;i++)a.push(BeatronomeEar.qaChoose(2,a));return a.some((x,i)=>i>1&&x===a[i-1]&&x===a[i-2]);}')
        if r: out.append('same answer three times')
    return out[:5]


@A.test
def weak_notes_come_more(P):
    p = P(dict(library={'ear': dict(level=3, stats={**{f'3:{k}': [20, 20] for k in (0, 2, 4, 5, 7, 9)}, '3:11': [2, 20]})}))
    n = p.ev('()=>{let n=0;for(let i=0;i<4000;i++)if(BeatronomeEar.qaChoose(3,[])===11)n++;return n/4000;}')
    return [] if n > .3 else [f'missed note only {n:.2f} (even share .14)']


@A.test
def full_rounds(P):
    """A whole 10-question round by tapping, for each level: score, best, statistics, next level, practice time."""
    out = []
    for inst, lv in (('bass', 1), ('piano', 2), ('bass5', 3), ('guitar', 4), ('guitar', 5)):
        p = openq(P, inst, lv); p.click('earStart'); p.wait(150); right = 0
        for n in range(1, 11):
            q = wait_n(p, n)
            if not q or q['n'] != n: out.append(f'{inst} L{lv}: question {n} did not come ({q and q["n"]}, {q and q["phase"]})'); break
            p.ev('window.__skew+=4000'); ok = n not in (3, 6); give(p, ok); right += ok; p.wait(80); f = p.ev(Q)
            if f['phase'] != 'feedback' or f['ok'] != ok: out.append(f'{inst} L{lv} q{n}: judged {f["ok"]}, expected {ok}')
            if not ok:
                if p.ev("()=>document.getElementById('earNext').classList.contains('hidden')"): out.append('no next button after a wrong answer')
                p.wait(1500)
                if p.ev(Q)['n'] != n: out.append('went on by itself after a wrong answer')
                give(p, True); p.wait(50)
                if p.ev(Q)['right'] != f['right']: out.append('a second tap changed the score')
                p.click('earNext')
        wait_n(p, 99); s = p.st()['library']; e = s['ear']; tx = p.ev("()=>document.getElementById('earScore').textContent")
        if tx != '8 / 10' or e['best'].get(str(lv)) != 8: out.append(f'{inst} L{lv}: score {tx}, best {e["best"]}')
        if sum(v[1] for v in e['stats'].values()) != 10 or sum(v[0] for v in e['stats'].values()) != 8: out.append(f'stats {e["stats"]}')
        t = sum(x.get('ear', 0) for x in s['practiceLogs'].values())
        if not 35 <= t <= 70: out.append(f'practice time {t}')
        nx = p.ev("()=>!document.getElementById('earNextLevel').classList.contains('hidden')")
        if nx != (lv < 5): out.append(f'L{lv} next level button {nx}')
        if lv == 3:
            p.click('earNextLevel'); p.wait(150)
            if p.ev(Q)['n'] != 1 or p.st()['library']['ear']['level'] != 4: out.append('next level did not start')
        if p.errs: out.append(p.errs[0])
    return out


@A.test
def what_is_played(P):
    """Reference then answer; without reference only one note; a wrong answer replays choice and answer twice; replay is free."""
    out = []; p = openq(P, 'bass', 3); p.click('earStart'); p.wait(300); a = p.ev('window.__src')
    if len(a) != 2 or not 1 < a[1]['t'] - a[0]['t'] < 1.1: out.append(f'question {a}')
    p.click('earReplay'); p.wait(200)
    if len(p.ev('window.__src')) != 4 or p.st()['library']['ear']['stats']: out.append('replay')
    give(p, False); p.wait(200)
    if len(p.ev('window.__src')) != 8: out.append('wrong answer comparison')
    p = openq(P, 'bass', 3, {'useRef': False}); p.click('earStart'); p.wait(300)
    if len(p.ev('window.__src')) != 1: out.append('no-reference mode plays more than one note')
    if p.ev("()=>document.querySelector('.ear-key.home')"): out.append('reference shown in no-reference mode')
    p = openq(P, 'piano', 5); p.click('earStart'); p.wait(300)
    if len(p.ev('window.__src')) != 8: out.append('piano chord')
    return out


@A.test
def interruptions(P):
    """Quit, tab change, background, metronome and instrument change leave no sound, no late question and no crash."""
    out = []; hide = "v=>{Object.defineProperty(document,'visibilityState',{value:v,configurable:true});document.dispatchEvent(new Event('visibilitychange'));}"
    p = openq(P, 'bass', 3, playbackMode='metro'); p.start(); p.click('earStart'); p.wait(200)
    if p.playing(): out.append('metronome keeps playing under the quiz')
    p.click('earQuit'); p.wait(300)
    if p.ev('BeatronomeEar.qaVoices()') or p.ev(Q): out.append('quit leaves sound')
    p.click('earStart'); p.wait(200); give(p, True); p.ev(f"{API}.switchTab('metronome')"); n = len(p.ev('window.__src')); p.wait(1600)
    if p.ev(Q) or len(p.ev('window.__src')) != n or p.ev('BeatronomeEar.qaVoices()'): out.append('question after leaving the tab')
    p.ev(f"{API}.switchTab('ear')"); p.click('earStart'); p.wait(200); give(p, True); p.ev(hide, 'hidden'); p.wait(1500)
    if p.ev(Q)['n'] != 1: out.append('went on in the background')
    p.ev(hide, 'visible'); p.wait(300)
    if p.ev(Q)['n'] != 2: out.append('does not go on after coming back')
    if p.ev(Q)['right'] != 1: out.append('score changed in the background')
    p.click('earQuit'); p.ev("()=>{for(let i=0;i<12;i++){document.querySelector('[data-ear-mode='+(i%2?'quiz':'listen')+']').click();document.querySelectorAll('[data-ear-inst]')[i%3].click();}document.querySelector('[data-ear-mode=listen]').click();for(const k of document.querySelectorAll('.ear-key'))k.click();}"); p.wait(400)
    if p.ev('BeatronomeEar.qaVoices()') > 1: out.append(f"{p.ev('BeatronomeEar.qaVoices()')} notes at once after fast tapping")
    p.ev(f'{API}.start()'); p.wait(300); p.ev("()=>document.querySelector('.ear-key').click()"); p.wait(200)
    if not p.playing(): out.append('listening stops the metronome')
    if p.errs: out.append(p.errs[0])
    return out


@A.test
def saving(P):
    """Statistics survive preset load, undo, reset of settings and reload; damaged data is cleaned; clearing asks first."""
    out = []; st = {'3:0': [3, 5]}; p = P(dict(library={'ear': dict(inst='guitar', level=3, stats=st, best={'3': 7})}), [dict(id='x', name='a', bpm=90, library={'ear': {}})])
    get = lambda: p.st()['library']['ear']
    p.ev(f"{API}.loadPresetById('x')"); p.wait(150)
    if get()['stats'] != st: out.append('preset load')
    p.ev(f'{API}.setBpm(150)'); p.ev("()=>BeatronomeBridge.setEar({stats:{'3:0':[4,6]}})"); p.ev(f"{API}.deletePresetById('x')"); p.ev("()=>BeatronomeBridge.setEar({stats:{'3:0':[5,7]}})"); p.click('undoAction'); p.wait(200)
    if get()['stats'] != {'3:0': [5, 7]}: out.append(f"undo {get()['stats']}")
    p.pg.reload(); p.wait(900)
    if get()['stats'] != {'3:0': [5, 7]} or get()['inst'] != 'guitar': out.append('reload')
    ans = []; p.pg.on('dialog', lambda d: (ans.append(1), d.dismiss() if len(ans) == 1 else d.accept())); p.ev(f"{API}.switchTab('ear')"); p.ev("()=>document.querySelector('[data-ear-mode=quiz]').click()"); p.click('earStatsReset'); a = get()['stats']; p.click('earStatsReset')
    if not a or get()['stats'] or get()['best']: out.append('clear')
    for bad in (5, None, [], dict(inst='x', level=99, stats={'3:0': [9, 2], '9:1': [1, 1], '3:<b>': [1, 1], '3:2': 'q', '3:4': [None, 'x']}, best={'1': 99, '2': 'z'})):
        q = P(dict(library={'ear': bad})); q.ev(f"{API}.switchTab('ear')"); q.ev("()=>document.querySelector('[data-ear-mode=quiz]').click()"); e = q.ev('BeatronomeBridge.getEar()')
        if q.errs or e['inst'] != 'bass' or not 1 <= e['level'] <= 5: out.append(f'damaged {bad}: {q.errs[:1]} {e}')
        if isinstance(bad, dict) and (e['stats'] != {'3:0': [2, 2]} or e['best'] != {'1': 10}): out.append(f'cleaning {e}')
    return out


if __name__ == '__main__': A.main()
