"""Beatronome v0.34 fixes: YouTube buttons before the player is ready, practice across midnight, local dates, labels.
Usage: python3 QA_V034_FIXES.py [ROOT] [filter]"""
import QA_V028_FEATURE_AUDIT as A
import QA_V034_MONKEY as M
from QA_V028_FEATURE_AUDIT import API
A.TESTS.clear()
SLOW = M.YT.replace('Math.random()<.5?0:700', '900')
LOAD = "()=>{BeatronomeAPI.switchTab('practice');const u=document.getElementById('youtubeUrl');u.value='https://youtu.be/dQw4w9WgXcQ';u.dispatchEvent(new Event('input',{bubbles:true}));document.getElementById('youtubeLoad').click();}"
clock = lambda y, m, d, hh, mm, ss: f"(()=>{{const R=Date,off=new R({y},{m - 1},{d},{hh},{mm},{ss}).getTime()-R.now();class D extends R{{constructor(...a){{a.length?super(...a):super(R.now()+off);}}static now(){{return R.now()+off;}}}}window.Date=D;}})();"


@A.test
def youtube_before_ready(P):
    """Every player button in the second before the video is ready: no error, no click without the video; afterwards it works."""
    out = []
    for b in ('youtubePlay', 'youtubePlayTogether', 'youtubeSetA', 'youtubeSetB', 'youtubeBack5', 'youtubeForward5', 'youtubeAddMarker', 'youtubeBeatOneSet', 'youtubeLoopApply', 'youtubeResync'):
        p = P(dict(playbackMode='metro'), init=SLOW); p.pg.on('dialog', lambda d: d.accept()); p.ev(LOAD); p.wait(250); p.click(b); p.wait(250)
        if p.errs: out.append(f'{b}: {p.errs[0][:80]}')
        if p.playing() and b not in ('youtubeLoopApply', 'youtubeResync'): out.append(f'{b}: metronome runs without the video')
        p.wait(900); p.click('youtubePlayTogether'); p.wait(500)
        if not p.playing(): out.append(f'{b}: video + metronome does not work afterwards')
    p = P({}); p.ev(f"{API}.switchTab('practice')"); p.ev("()=>{const e=document.getElementById('youtubeMetroTogether');for(const v of [false,true]){e.checked=v;e.dispatchEvent(new Event('change',{bubbles:true}));}}")
    if p.errs: out.append(f'switch without a video: {p.errs[0][:80]}')
    return out


@A.test
def practice_across_midnight(P):
    out = []; p = P(dict(playbackMode='metro'), init=clock(2027, 1, 1, 23, 50, 0)); p.start(); p.ev('window.__skew+=1500000'); p.stop(); L = p.st()['library']['practiceLogs']
    a, b = L.get('2027-01-01', {}).get('total', 0), L.get('2027-01-02', {}).get('total', 0)
    if not 590 <= a <= 606 or not 895 <= b <= 910: out.append(f'10 + 15 minutes stored as {a} + {b} s')
    if L.get('2027-01-01', {}).get('metronome') != a: out.append('mode total')
    return out


@A.test
def new_year_week_and_ear_time(P):
    d = {f'2026-12-{i}': dict(total=60 * i, metronome=60 * i) for i in (28, 29, 30, 31)}; d['2027-01-02'] = dict(total=600, ear=600)
    p = P(dict(library={'practiceLogs': d}), init=clock(2027, 1, 2, 9, 0, 0)); p.ev(f"{API}.switchTab('practiceTools')")
    w = p.ev("()=>[...document.querySelectorAll('#practiceWeekBars>div')].map(x=>x.querySelector('b').textContent+x.querySelector('span').textContent)"); out = []
    if w != ['0일', '28월', '29화', '30수', '31목', '0금', '10토']: out.append(str(w))
    if '10음감' not in p.ev("()=>document.getElementById('todayPracticeStats').textContent"): out.append('ear training time not shown')
    return out


@A.test
def backup_name_has_the_local_date(P):
    p = P({}, init="Date.prototype.toISOString=(f=>function(){return f.call(this);})(Date.prototype.toISOString);")
    want = p.ev("()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;}")
    with p.pg.expect_download() as d: p.click('exportBackup')
    return [] if want in d.value.suggested_filename else [f'{d.value.suggested_filename}, local date {want}']


@A.test
def every_control_has_a_name(P):
    p = P({}); out = []
    for t in ('metronome', 'groove', 'practiceTools', 'ear', 'chords', 'sound'): p.ev(f"{API}.switchTab('{t}')")
    r = p.ev("()=>[...document.querySelectorAll('button,select,input,textarea')].filter(e=>e.type!=='file'&&!(e.getAttribute('aria-label')||e.title||e.placeholder||e.labels?.length||e.tagName==='BUTTON'&&e.textContent.trim())).map(e=>e.id||e.className)")
    return [str(r[:10])] if r else []


if __name__ == '__main__': A.main()
