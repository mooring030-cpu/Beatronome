"""Beatronome v0.29: 2·4 backbeat click, bar counter, chord progression practice (Chromium, local HTTP).
Usage: python3 QA_V029_CHORDS_BACKBEAT.py [ROOT] [filter]"""
import sys, re
import QA_V028_FEATURE_AUDIT as A
from QA_V028_FEATURE_AUDIT import API, SK
A.TESTS.clear()
PC = dict(C=0, D=2, E=4, F=5, G=7, A=9, B=11)
pc = lambda n: (PC[n[0]] + n.count('♯') + n.count('#') - n.count('♭') - n[1:].count('b')) % 12
root = lambda c: re.match(r'[A-G][♯♭]?', c).group(0)


def kept(log): return [e for i, e in enumerate(log) if e['k'] == 'step' and not any(c['k'] == 'cancel' and c['t'] < e['t'] for c in log[i + 1:])]


@A.test
def backbeat_only_two_and_four(P):
    out = []
    for beats, den, sub, want in ((4, 4, 1, {1, 3}), (4, 4, 4, {1, 3}), (3, 4, 2, {1}), (5, 4, 1, {1, 3}), (6, 8, 1, {1, 3, 5}), (1, 4, 1, {0})):
        p = P(dict(bpm=280, beatsPerBar=beats, denominator=den, subdivision=sub, clickBeats='backbeat', pattern=['accent'] + ['normal'] * (beats - 1), practice={'countInBars': 1})); p.start(); p.wait(2600)
        log = p.ev('window.__beatronomeQaLog'); st = kept(log); got = {(e['beat'], e['sub']) for e in st if e['aud']}
        if got != {(b, 0) for b in want}: out.append(f'{beats}/{den} sub{sub}: {sorted(got)}')
        if sum(e['k'] == 'countin' for e in log) != beats: out.append(f'{beats}/{den}: count-in incomplete')
        if A.grid(log)[0]: out.append(f'{beats}/{den}: grid')
    return out


@A.test
def backbeat_toggle_live_and_saved(P):
    out = []; p = P(dict(bpm=200, playbackMode='metro', practice={'countInBars': 0})); p.start(); p.wait(1500)
    p.ev("()=>document.querySelector('.m22-action[data-backbeat]').click()"); p.wait(2000); mid = p.ev('window.__beatronomeQaLog.length')
    p.ev("()=>document.querySelector('.m22-action[data-backbeat]').click()"); p.wait(1500)
    log = p.ev('window.__beatronomeQaLog'); st = kept(log)
    if A.grid(log)[0]: out.append('tempo moved')
    for a, b in zip(st, st[1:]):
        if b['beat'] != (a['beat'] + 1) % 4: out.append(f"order {a['beat']}->{b['beat']}"); break
    s = ''.join('x' if e['aud'] else '.' for e in st)
    if '.x.x.x' not in s or 'xxxx' not in s[:5] or 'xxx' not in s[-4:]: out.append(s)
    p.ev("()=>document.querySelector('.m22-action[data-backbeat]').click()"); p.stop()
    if p.st()['clickBeats'] != 'backbeat' or p.st()['pattern'] != ['accent', 'normal', 'normal', 'normal']: out.append('not saved, or pattern changed')
    p = P({}, [dict(id='x', name='jazz', bpm=90, clickBeats='backbeat')]); p.ev(f"{API}.loadPresetById('x')"); p.wait(150)
    if not p.ev("()=>document.body.classList.contains('backbeat-on')"): out.append('preset does not bring the setting')
    if P(dict(clickBeats=7)).st().get('clickBeats') not in ('all', 7): out.append('bad value')
    return out


@A.test
def bar_counter_exact(P):
    """Many live edits: the bar number still rises by exactly one per bar line."""
    out = []; p = P(dict(bpm=240, practice={'countInBars': 0})); p.start()
    for i in range(24): p.wait(170); p.ev(f'{API}.setBpm({240 + i % 5})' if i % 3 else f"()=>{{const s=document.getElementById('subdivision');s.value='{1 + i % 2}';s.dispatchEvent(new Event('change',{{bubbles:true}}));}}")
    p.wait(600); st = kept(p.ev('window.__beatronomeQaLog'))
    for a, b in zip(st, st[1:]):
        want = a['bar'] + (1 if b['beat'] < a['beat'] else 0)
        if b['bar'] != want: out.append(f"bar {a['bar']}.{a['beat']} -> {b['bar']}.{b['beat']}")
    return out[:4]


@A.test
def auto_tempo_single_step(P):
    """Live edits around the bar line never apply one Auto Tempo step twice."""
    p = P(dict(bpm=200, training={'autoTempoEnabled': True, 'tempoStep': 5, 'everyBars': 1, 'targetBpm': 260, 'tempoMode': 'up'}, practice={'simpleMode': False, 'trainingExpanded': True, 'countInBars': 0})); p.start()
    for i in range(20): p.wait(210); p.ev("()=>document.querySelector('.m22-action[data-backbeat]').click()")
    st = kept(p.ev('window.__beatronomeQaLog')); per = {}
    for e in st:
        if e['beat'] == 0: per.setdefault(e['bar'], e['bpm'])
    return [] if len(per) > 3 and all(v == 200 + 5 * b for b, v in per.items()) else [str(per)]


@A.test
def chart_theory(P):
    """Every form in every key: roots at the right distance, readable spelling, right chord tones."""
    out = []; p = P({}); forms = p.ev('BeatronomeChords.qaForms()')
    exp = {'major251': [2, 7, 0, 0], 'minor251': [2, 7, 0, 0], 'short251': [2, 7, 0], 'turnaround': [0, 9, 2, 7], 'blues': [0, 0, 0, 0, 5, 5, 0, 0, 7, 5, 0, 7], 'jazzBlues': [0, 5, 0, 7, 0, 5, 6, 0, 4, 9, 2, 7, 0, 9, 2, 7],
           'minorBlues': [0, 0, 0, 0, 5, 5, 0, 0, 8, 7, 0, 7], 'rhythmA': [0, 9, 2, 7, 4, 9, 2, 7, 7, 0, 5, 6, 4, 9, 2, 7], 'bridge': [4, 4, 9, 9, 2, 2, 7, 7], 'modal': [0] * 16 + [1] * 8 + [0] * 8, 'pop': [0, 7, 9, 5]}
    if set(exp) != set(forms): out.append(f'forms {set(forms) ^ set(exp)}')
    for f in exp:
        for k in range(12):
            ch = [c for bar in p.ev('([f,k])=>BeatronomeChords.qaChart(f,k)', [f, k]) for c in bar]
            if [(pc(root(c)) - k) % 12 for c in ch] != exp[f]: out.append(f'{f} {k} {ch}')
            if any(re.match(r'(E♯|B♯|C♭|F♭)|[A-G][♯♭]{2}', c) for c in ch): out.append(f'spelling {f} {k} {ch}')
    if p.ev("BeatronomeChords.qaChart('major251',10)") != [['Cm7'], ['F7'], ['B♭maj7'], ['B♭maj7']]: out.append('ii-V-I in Bb')
    for r, t, n in (('B', 'm7b5', ['B', 'D', 'F', 'A']), ('E', 'dom7b9', ['E', 'G#', 'B', 'D', 'F']), ('F#', 'dim7', ['F#', 'A', 'C', 'Eb']), ('Bb', 'maj7', ['Bb', 'D', 'F', 'A'])):
        g = p.ev('([r,t])=>BeatronomeChords.qaTones(r,t)', [r, t])
        if g != n: out.append(f'tones {r}{t} {g}')
    return out


@A.test
def chart_input(P):
    out = []; p = P({}); q = lambda t: p.ev('t=>BeatronomeChords.qaParse(t)', t)
    ok = q('| Dm7 G7 | Cmaj7 | % | Bm7b5 E7b9 | Am(maj7) | B♭7#11 | F#ø | C/E | Eb6/9 | G7alt | Bbm7/Ab ||')
    if 'bars' not in ok or len(ok['bars']) != 11 or ok['bars'][2] != ok['bars'][1] or ok['bars'][7][0] != {'root': 'C', 'type': 'maj', 'bass': 'E'} or ok['bars'][8][0]['type'] != 'sixNine': out.append(str(ok)[:300])
    for bad in ('', '%', 'H7', 'Cfoo', 'C constructor', '<img src=x>', 'C D E F G', '|'.join(['C'] * 65)):
        if 'error' not in q(bad): out.append(f'accepted {bad[:20]!r}')
    p.ev(f"{API}.switchTab('chords')"); p.click('chordEdit'); p.pg.fill('#chordChartName', '<b>내 곡</b>'); p.pg.fill('#chordText', 'Dm7 | Q7'); p.click('chordSave')
    if 'Q7' not in p.ev("()=>document.getElementById('chordError').textContent"): out.append('no error message')
    p.pg.fill('#chordText', 'Dm7 | G7 | Cmaj7 | %'); p.click('chordSave'); p.pg.reload(); p.wait(900); s = p.st()
    if len(s['library']['chordCharts']) != 1 or s['chords']['id'] != s['library']['chordCharts'][0]['id']: out.append('not saved')
    if p.ev("()=>[...document.querySelectorAll('.chord-bar')].map(x=>x.textContent).join()") != '1Dm7,2G7,3Cmaj7,4Cmaj7': out.append('chart after reload')
    if p.ev("()=>document.querySelector('#chordForm b')"): out.append('name rendered as HTML')
    p.click('chordEdit'); p.click('chordDelete'); p.wait(100)
    if p.st()['library']['chordCharts'] or p.st()['chords']['id'] != 'major251': out.append('delete')
    p.click('undoAction'); p.wait(200)
    if len(p.st()['library']['chordCharts']) != 1 or p.ev("()=>document.getElementById('chordForm').selectedOptions[0].textContent") != '<b>내 곡</b>': out.append('undo')
    p = P(dict(chords=5, library={'chordCharts': [None, {'id': 'a'}, {'id': 'b', 'text': '???'}]})); p.ev(f"{API}.switchTab('chords')")
    p.ev("()=>{const s=document.getElementById('chordForm');s.value='b';s.onchange({target:s});}")
    if p.errs or not p.ev("()=>document.getElementById('chordNowName').textContent"): out.append(f'damaged data {p.errs[:1]}')
    return out


@A.test
def chart_follows_the_beat(P):
    """The shown chord equals the bar being heard, including live tempo changes, chorus key moves and STOP."""
    out = []; p = P(dict(bpm=200, practice={'countInBars': 1}, chords={'id': 'short251', 'key': 0, 'move': 5})); p.ev(f"{API}.switchTab('chords')")
    p.ev("()=>{window.__seen=[];document.addEventListener('beatronome:beat',e=>setTimeout(()=>window.__seen.push([e.detail.countIn,e.detail.bar,e.detail.beat,document.getElementById('chordNowName').textContent,document.getElementById('chordNextName').textContent,document.getElementById('chordPlace').textContent,[...document.querySelectorAll('.chord-bar')].findIndex(x=>x.classList.contains('now'))]),0));}")
    p.start(); p.wait(3500); p.ev(f'{API}.setBpm(260)'); p.wait(3500); seen = p.ev('window.__seen')
    want = [('Dm7', 'G7'), ('G7', 'Cmaj7'), ('Cmaj7', 'Gm7'), ('Gm7', 'C7'), ('C7', 'Fmaj7'), ('Fmaj7', 'Cm7'), ('Cm7', 'F7'), ('F7', 'B♭maj7'), ('B♭maj7', 'Fm7')]
    for ci, b, beat, now, nxt, place, mark in seen:
        if ci:
            if '카운트인' not in place or mark != -1: out.append(f'count-in {place}')
            continue
        i = (b // 2) * 3 + (0 if b % 2 == 0 and beat < 2 else 1 if b % 2 == 0 else 2)
        if i < len(want) and (now, nxt) != want[i]: out.append(f'bar {b}.{beat}: {now}->{nxt}, expected {want[i]}')
        if mark != b % 2: out.append(f'highlight {mark} at bar {b}')
    if len(seen) < 20: out.append(f'only {len(seen)} beats')
    p.ev("()=>{const s=document.getElementById('chordForm');s.value='pop';s.onchange({target:s});}")
    pl = p.ev("()=>{const s=document.getElementById('chordForm');s.value='pop';s.onchange({target:s});return document.getElementById('chordPlace').textContent;}")
    if not pl.startswith('1코러스 · 1/4'): out.append(f'new form does not start at bar 1: {pl}')
    p.stop()
    if p.ev("()=>document.querySelector('.chord-bar.now')"): out.append('highlight stays after STOP')
    return out[:6]


@A.test
def chord_choice_stays_on_preset_load(P):
    p = P(dict(chords={'id': 'blues', 'key': 5, 'move': 0}), [dict(id='x', name='a', bpm=90, chords={'id': 'pop', 'key': 1})]); p.ev(f"{API}.loadPresetById('x')"); p.wait(150)
    return [] if p.st()['chords']['id'] == 'blues' and p.ev("()=>document.getElementById('chordForm').value") == 'blues' else ['changed']


@A.test
def fullscreen_closed_quickly(P):
    """Closing Stage or Focus right after opening never leaves an empty full screen that ignores taps."""
    out = []; p = P({}); p.ev(f"{API}.switchTab('more')")
    for name, a, b in (('stage', 'moreStageMode', 'closeStageMode'), ('focus', 'focusModeButton', 'closeFocus')):
        for gap in (0, 5, 30, 400):
            p.pg.locator('.bottom-nav button[data-tab="more"]').click(); p.ev("([a,b,gap])=>{const f=()=>document.getElementById(b).click();document.getElementById(a).click();gap?setTimeout(f,gap):f();}", [a, b, gap]); p.wait(1000)
            if p.ev('!!document.fullscreenElement'): out.append(f'{name} closed after {gap} ms: still full screen'); p.ev('document.exitFullscreen()'); p.wait(500)
    return out


@A.test
def layout(P):
    """No sideways scrolling or clipped chord names from 320 px phones to desktop; the metronome row keeps four readable buttons."""
    out = []
    for w, h in ((320, 568), (375, 667), (390, 844), (430, 932), (820, 1180), (1366, 768), (1920, 1080)):
        p = P(dict(chords={'id': 'jazzBlues', 'key': 6, 'move': 0}, library={'chordCharts': [{'id': 'z', 'name': 'long', 'text': 'Bbm(maj7) Ebmaj7/Bb F#m7b5 Dbm7/Ab | Abm(maj7)/Eb'}]})); p.pg.set_viewport_size({'width': w, 'height': h}); p.wait(200)
        r = p.ev("()=>[...document.querySelectorAll('.m22-action b,.m22-action small')].filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.textContent)")
        if r and w >= 375: out.append(f'{w}: metronome text cut {r}')
        p.ev(f"{API}.switchTab('chords')")
        for f in ('jazzBlues', 'rhythmA', 'z'):
            p.ev("f=>{const s=document.getElementById('chordForm');s.value=f;s.onchange({target:s});}", f); p.wait(60)
            r = p.ev("()=>{const o=[];if(document.documentElement.scrollWidth>innerWidth)o.push('page');for(const id of ['chordNowName','chordNextName']){const e=document.getElementById(id);if(e.scrollWidth>e.parentElement.clientWidth+2)o.push(id+e.textContent);}for(const e of document.querySelectorAll('.chord-bar'))if(e.scrollWidth>e.clientWidth+2)o.push('bar '+e.textContent);const m=[...document.querySelectorAll('#tabChords button:not(.hidden)')].filter(e=>e.offsetParent&&!e.matches('.more-subview-close')&&e.getBoundingClientRect().height<43).map(e=>e.id||e.textContent);return o.concat(m);}")
            if r: out.append(f'{w} {f}: {r}')
        if p.errs: out.append(p.errs[0])
    return out


if __name__ == '__main__': A.main()
