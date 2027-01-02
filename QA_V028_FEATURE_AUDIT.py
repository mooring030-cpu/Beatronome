"""Beatronome v0.28 feature audit (Chromium, local HTTP): areas the v0.26 tempo simulation did not cover.

Meter Chain editing while playing, what a preset/set list may overwrite, routine pause/resume, tuner microphone
races, mute state, groove preset and theory practice during playback, damaged saved data, keyboard shortcuts behind
dialogs, practice time when the app is closed, undo, backup round trip, and pitch detection of every tuning.
Usage: python3 QA_V028_FEATURE_AUDIT.py [ROOT] [filter]
"""
import sys, json, functools, http.server, socketserver, threading, tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parent
FILTER = sys.argv[2] if len(sys.argv) > 2 else ''
SK, PK, BK = 'beatronome-settings-v3', 'beatronome-presets-v3', 'beatronome-backing-v1'
INIT = r"""(()=>{window.__beatronomeQaLog=[];const real=Date.now.bind(Date);window.__skew=0;Date.now=()=>real()+window.__skew;
try{localStorage.setItem('beatronome-onboarding-done','1');localStorage.setItem('beatronome-onboarded-v11','1');}catch(e){}})();"""
API = 'window.BeatronomeAPI'
CLICK = "id=>document.getElementById(id).click()"
TESTS = []
TZ = __import__('os').environ.get('QA_TZ')  # e.g. Pacific/Kiritimati: local date differs from UTC for 14 hours a day


def test(f): TESTS.append(f); return f


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass


class Page:
    def __init__(self, ctx, url, seed=None, presets=None, backing=None, raw=None, init=''):
        self.pg = ctx.new_page(); self.errs = []; self.pg.on('pageerror', lambda e: self.errs.append(str(e)))
        self.pg.add_init_script(INIT + init); self.pg.goto(url)
        self.pg.evaluate("""([sk,pk,bk,s,p,b,raw])=>{localStorage.removeItem(pk);localStorage.removeItem(bk);
          const o={};for(const [a,v] of Object.entries(s||{}))o[a]=v;localStorage.setItem(sk,JSON.stringify(o));
          if(p!==null)localStorage.setItem(pk,JSON.stringify(p));if(b!==null)localStorage.setItem(bk,JSON.stringify(b));
          for(const [k,v] of Object.entries(raw||{}))localStorage.setItem(k,v);window.__seeded=true;}""", [SK, PK, BK, seed or {}, presets, backing, raw])
        # keep the seed: the leaving page must not write its own state over it
        keep = self.pg.evaluate("()=>JSON.stringify(Object.fromEntries(Object.entries(localStorage)))")
        self.pg.goto('about:blank')
        self.pg.add_init_script("if(location.protocol==='http:'&&!sessionStorage.getItem('qa')){sessionStorage.setItem('qa','1');localStorage.clear();for(const [k,v] of Object.entries(JSON.parse(%s)))localStorage.setItem(k,v);}" % json.dumps(keep))
        self.pg.goto(url); self.pg.wait_for_timeout(900)

    def ev(self, js, arg=None): return self.pg.evaluate(js, arg)
    def click(self, i): self.ev(CLICK, i)
    def wait(self, ms): self.pg.wait_for_timeout(ms)
    def st(self): return self.ev(f"()=>JSON.parse(localStorage.getItem('{SK}'))")
    def start(self): self.ev(f'{API}.start()'); self.wait(500)
    def stop(self): self.ev(f'{API}.stop()'); self.wait(100)
    def playing(self): return self.ev(f'{API}.isPlaying()')
    def bpm(self): return self.ev(f'{API}.getBpm()')


CHAIN = [dict(id=f'm{i}', beats=b, denominator=4, repeatBars=8, pattern=['accent'] + ['normal'] * (b - 1)) for i, b in enumerate((4, 3, 5))]


@test
def chain_edit_while_playing(P):
    """Editing the shown Meter Chain item during playback changes that item, not the first one."""
    out = []
    ch = [dict(c, repeatBars=1 if i == 0 else 8) for i, c in enumerate(CHAIN)]
    def go(action):
        p = P(dict(bpm=240, meterChainEnabled=True, meterChain=ch, practice={'countInBars': 0}))
        p.start(); p.wait(1300)  # first item (1 bar = 1 s) is over, item 2 (3/4) is shown
        shown = p.ev("()=>document.getElementById('chainEditBeats').value")
        if shown != '3': out.append(f'setup: item shown {shown}'); return []
        action(p); p.wait(200)
        r = [(m['id'][:2], m['beats'], m['repeatBars']) for m in p.st()['meterChain']]
        return r
    r = go(lambda p: p.click('chainRepeatMinus'))
    if r and [x[2] for x in r] != [1, 7, 8]: out.append(f'repeat -: {r}')
    r = go(lambda p: p.ev("()=>{const e=document.getElementById('chainEditBeats');e.value='7';e.onchange({target:e});}"))
    if r and [x[1] for x in r] != [4, 7, 5]: out.append(f'edit beats: {r}')
    r = go(lambda p: p.click('chainDelete'))
    if r and [x[1] for x in r] != [4, 5]: out.append(f'delete: {r}')
    r = go(lambda p: p.click('chainDuplicate'))
    if r and [x[1] for x in r] != [4, 3, 3, 5]: out.append(f'duplicate: {r}')
    r = go(lambda p: p.click('chainMoveRight'))
    if r and [x[1] for x in r] != [4, 5, 3]: out.append(f'move: {r}')
    return out


@test
def preset_keeps_device_settings(P):
    """Loading a preset changes music settings only: custom tunings, tuner calibration and screen preferences stay."""
    preset = dict(id='p1', name='old', bpm=77, beatsPerBar=3, denominator=4, tuner={'instrument': 'bass4', 'tuning': 'standard', 'referenceA': 440, 'custom': {}},
                  ui={'theme': 'jazz', 'quickActions': ['training', 'tuner', 'presets'], 'stagePulse': True, 'performanceMode': False, 'changeApply': 'now'}, practice={'flash': False, 'vibrate': False}, savedAt=1, updatedAt=1)
    seed = dict(bpm=120, tuner={'instrument': 'electric', 'tuning': 'custom', 'referenceA': 442, 'custom': {'electric': [38, 45, 50, 55, 59, 62]}, 'displayMode': 'strobe', 'sensitivity': 'high', 'noiseGate': 15},
                ui={'theme': 'studio', 'quickActions': ['stage', 'sound', 'timer'], 'stagePulse': False, 'performanceMode': True, 'changeApply': 'nextBar', 'bpmLocked': False})
    p = P(seed, [preset]); p.ev(f"{API}.loadPresetById('p1')"); p.wait(200); s = p.st(); out = []
    if s['bpm'] != 77 or s['beatsPerBar'] != 3: out.append(f"preset not applied {s['bpm']} {s['beatsPerBar']}")
    if s['tuner']['custom'].get('electric') != [38, 45, 50, 55, 59, 62]: out.append(f"custom tuning lost: {s['tuner']['custom'].get('electric')}")
    for k in ('referenceA', 'displayMode', 'sensitivity', 'noiseGate'):
        if s['tuner'][k] != seed['tuner'][k]: out.append(f"tuner.{k} {seed['tuner'][k]} -> {s['tuner'][k]}")
    for k in ('theme', 'quickActions', 'stagePulse', 'performanceMode', 'changeApply'):
        if s['ui'][k] != seed['ui'][k]: out.append(f"ui.{k} {seed['ui'][k]} -> {s['ui'][k]}")
    return out


ROUTINE = dict(id='r1', name='R', steps=[dict(id='s1', durationMin=1, snapshot=dict(bpm=101)), dict(id='s2', durationMin=1, snapshot=dict(bpm=102))])


@test
def routine_pause_resume(P):
    """STOP pauses the routine step; START continues the remaining time and the next step still comes automatically."""
    out = []; p = P(dict(library={'routines': [ROUTINE]}))
    p.ev("()=>document.querySelector('#routineList [data-start]').click()"); p.wait(700)
    if p.bpm() != 101 or not p.playing(): return [f'setup {p.bpm()} {p.playing()}']
    p.ev('window.__skew+=40000'); p.wait(1500); p.stop(); p.ev('window.__skew+=600000'); p.start(); p.wait(1500)
    if p.bpm() != 101: out.append('paused time was counted')
    p.ev('window.__skew+=10000'); p.wait(1500)
    if p.bpm() != 101: out.append('advanced too early')
    p.ev('window.__skew+=12000'); p.wait(1800)
    if p.bpm() != 102 or not p.playing(): out.append(f'no automatic advance after STOP/START (bpm {p.bpm()}, playing {p.playing()})')
    p.ev('window.__skew+=61000'); p.wait(1800)
    if p.playing(): out.append('routine did not finish')
    return out


@test
def routine_resumed_session(P):
    """A routine restored after relaunch also advances once START is pressed."""
    p = P(dict(bpm=101, library={'routines': [ROUTINE]}, practice={'resumeSession': {'type': 'routine', 'id': 'r1', 'index': 0}}))
    p.start(); p.ev('window.__skew+=61000'); p.wait(1800)
    return [] if p.bpm() == 102 else [f'no advance after restore (bpm {p.bpm()})']


MIC = r"""(()=>{window.__streams=[];window.__delay=700;const md=navigator.mediaDevices;md.getUserMedia=()=>new Promise(r=>setTimeout(()=>{
const c=new AudioContext(),d=c.createMediaStreamDestination(),o=c.createOscillator();o.connect(d);o.start();window.__streams.push(d.stream);r(d.stream);},window.__delay));
window.__live=()=>window.__streams.filter(s=>s.getTracks().some(t=>t.readyState==='live')).length;})();"""


@test
def tuner_mic_races(P):
    """Double tap, leaving the tab or START during the permission prompt never leaves a microphone on."""
    out = []
    p = P({}, init=MIC); p.ev(f"{API}.switchTab('tuner')"); p.click('toggleTunerMic'); p.wait(100); p.click('toggleTunerMic'); p.wait(1800)
    n = p.ev('window.__live()'); on = p.ev(f'{API}.getDebugSnapshot().tunerActive')
    if n != (1 if on else 0): out.append(f'double tap: {n} live streams, tuner {on}')
    p.ev(f"{API}.switchTab('metronome')"); p.wait(200)
    if p.ev('window.__live()'): out.append('double tap: microphone still on after leaving the tuner')
    p = P({}, init=MIC); p.ev(f"{API}.switchTab('tuner')"); p.click('toggleTunerMic'); p.wait(150); p.ev(f"{API}.switchTab('metronome')"); p.wait(1500)
    if p.ev('window.__live()'): out.append('left tab during prompt: microphone on')
    p = P({}, init=MIC); p.ev(f"{API}.switchTab('tuner')"); p.click('toggleTunerMic'); p.wait(150); p.ev(f'{API}.start()'); p.wait(1500)
    if p.ev('window.__live()') and p.playing(): out.append('START during prompt: metronome and microphone both on')
    p = P({}, init=MIC); p.ev(f"{API}.switchTab('tuner')"); p.click('toggleTunerMic'); p.wait(1500)
    if p.ev('window.__live()') != 1: out.append('normal start failed')
    p.click('toggleTunerMic'); p.wait(200)
    if p.ev('window.__live()'): out.append('normal stop failed')
    return out


@test
def mute_never_stays_hidden(P):
    """Mute from the mini player / M key is visible or cleared; the full screen can never be silently muted."""
    out = []; p = P({}); p.ev("()=>document.body.classList.add('mini-mode')"); p.click('miniMute')
    p.click('closeMiniMode'); p.wait(150)
    lab = p.ev("()=>document.getElementById('miniMute').textContent+'|'+document.getElementById('miniMute').className")
    if 'UNMUTE' in lab.upper() or 'muted' in lab or 'on' in lab.split('|')[1].split(): out.append(f'still muted after closing mini mode: {lab}')
    p.pg.keyboard.press('m'); p.wait(100)
    if p.ev("()=>document.getElementById('toast').classList.contains('hidden')||!/음소거/.test(document.getElementById('toast').textContent)"): out.append('M key mutes without any message')
    return out


def grid(log):
    bad = []; st = []
    for i, e in enumerate(log):
        if e['k'] == 'step' and not any(c['k'] == 'cancel' and c['t'] < e['t'] for c in log[i + 1:]): st.append(e)
    for a, b in zip(st, st[1:]):
        dt = b['t'] - a['t']; c = [60 / x * 4 / a['den'] / a['count'] for x in {a['bpm'], b['bpm']}]
        if not any(abs(dt - y) < .0015 for y in c): bad.append((round(dt, 4), [round(y, 4) for y in c]))
    return bad, st


@test
def groove_preset_while_playing(P):
    """A groove preset during playback: no gap, beat numbers continue, engine and drums restart from one shared bar, BPM Lock respected."""
    out = []; p = P(dict(bpm=100, playbackMode='both', groove={'genreEnabled': True}, practice={'countInBars': 0})); p.start(); p.ev(f"{API}.switchTab('groove')"); p.wait(1500)
    p.ev("()=>{window.__bpmEvents=0;document.addEventListener('beatronome:bpm-change',()=>window.__bpmEvents++);const c=[...document.querySelectorAll('.groove-preset-card')].find(x=>!/^100 /.test(x.querySelector('span').textContent));c.click();}"); p.wait(3000)
    log = p.ev('window.__beatronomeQaLog'); bad, st = grid(log)
    if bad: out.append(f'grid {bad[:3]}')
    if p.bpm() == 100: out.append('BPM not changed')
    if not any(e['k'] == 'cancel' for e in log): out.append('already scheduled drums kept playing at the old tempo')
    if not p.ev('window.__bpmEvents'): out.append('YouTube sync is not told about the new BPM')
    p = P(dict(bpm=100, groove={'genreEnabled': True}, ui={'bpmLocked': True})); p.ev(f"{API}.switchTab('groove')")
    p.ev("()=>document.querySelectorAll('.groove-preset-card')[1].click()"); p.wait(150)
    if p.bpm() != 100: out.append('BPM Lock ignored by groove preset')
    return out


@test
def theory_practice_while_playing(P):
    """Starting practice from the theory tab during playback does not leave a mixed-tempo bar behind."""
    p = P(dict(bpm=200, practice={'countInBars': 0})); p.start(); p.wait(1000)
    p.ev("()=>window.BeatronomeBridge.startKnowledgePractice({label:'C',bpm:70,type:'scale'})"); p.wait(2500)
    bad, st = grid(p.ev('window.__beatronomeQaLog')); out = []
    if bad: out.append(f'grid {bad[:3]}')
    if p.bpm() != 70: out.append('BPM not applied')
    return out


@test
def damaged_data_boot(P):
    """Damaged presets, library, backing data and numbers never stop the app from starting."""
    out = []
    cases = {
        'presets object': dict(presets={'a': 1}), 'presets with null': dict(presets=[None, 5, dict(id='x', name='ok', bpm=90)]),
        'preset without name': dict(presets=[dict(id='x', bpm=90)]),
        'library': dict(seed=dict(library={'routines': [None, {}, {'name': 'r', 'steps': [None, {}]}], 'setlists': [None, {'name': 's'}, {'name': 't', 'songs': [{}]}], 'meterChainPresets': [None, {}], 'knowledgeRecent': [None], 'knowledgeFavorites': [None], 'practiceLogs': {'2026-12-22': None}})),
        'numbers': dict(seed=dict(outputBoost='x', groove={'volume': 'x', 'genre': 5}, bpm='x', volume=None)),
        'backing markers': dict(backing={'markers': None, 'youtube': {'videoId': 'abcdefghijk', 'loopA': 'x', 'rate': 'q'}}),
        'backing null': dict(backing={'youtube': None, 'markers': {'yt:abcdefghijk': [None, {}]}}),
        'settings null': dict(raw={SK: 'null'}), 'settings broken': dict(raw={SK: '{'}), 'presets broken': dict(raw={PK: '[{'}),
        'cloud meta': dict(raw={'beatronome-cloud-v1': 'null'}),
    }
    for name, kw in cases.items():
        p = P(kw.get('seed'), kw.get('presets'), kw.get('backing'), kw.get('raw'))
        try:
            ok = p.ev(f'!!{API}')
            if not ok: out.append(f'{name}: app did not start {p.errs[:1]}'); continue
            for t in ('presets', 'practice', 'practiceTools', 'knowledge', 'groove', 'tuner', 'metronome'): p.ev(f"{API}.switchTab('{t}')")
            p.start()
            if not p.playing(): out.append(f'{name}: START failed')
            b = p.ev("()=>document.getElementById('outputBoostOut').textContent+document.getElementById('drumVolumeOut').textContent+document.body.innerText")
            if 'NaN' in b or 'undefined' in b: out.append(f'{name}: NaN/undefined shown')
        except Exception as e: out.append(f'{name}: {str(e)[:140]}')
        if p.errs: out.append(f'{name}: {p.errs[0][:140]}')
    return out


@test
def keyboard_behind_dialogs(P):
    """Escape closes focus and settings; number/space shortcuts do nothing while a dialog is open."""
    out = []; pr = [dict(id='x', name='ok', bpm=90)]; k = lambda p, x: (p.pg.keyboard.press(x), p.wait(150))
    hid = lambda p, i: p.ev("i=>document.getElementById(i).classList.contains('hidden')", i)
    p = P(dict(bpm=120), pr); p.click('focusModeButton'); p.wait(150); k(p, 'Escape')
    if not hid(p, 'focusOverlay'): out.append('Escape does not close focus mode')
    p.click('moreSettings'); k(p, '1')
    if p.bpm() == 90: out.append('a preset was loaded behind the settings window')
    p.ev("()=>document.activeElement?.blur()"); k(p, 'Space')
    if p.playing(): out.append('Space started playback behind the settings window')
    k(p, 'Escape')
    if not hid(p, 'settingsModal'): out.append('Escape does not close settings')
    p.stop(); k(p, '1')
    if p.bpm() != 90: out.append('preset shortcut broken in the normal screen')
    return out


@test
def practice_time_survives_closing(P):
    """Practice minutes are stored when the app goes to the background, once, and stay after undo."""
    out = []; p = P(dict(library={'practiceLogs': {}})); tot = lambda: sum(x['total'] for x in p.st()['library']['practiceLogs'].values())
    hide = "v=>{Object.defineProperty(document,'visibilityState',{value:v,configurable:true});Object.defineProperty(document,'hidden',{value:v==='hidden',configurable:true});document.dispatchEvent(new Event('visibilitychange'));}"
    p.start(); p.ev('window.__skew+=300000'); p.ev(hide, 'hidden'); p.wait(150)
    if tot() < 299: out.append(f'only {tot()}s stored when the app was hidden')
    p.ev(hide, 'visible'); p.ev('window.__skew+=60000'); p.stop()
    if not 358 <= tot() <= 368: out.append(f'total {tot()}s, expected about 361')
    p.ev(f'{API}.setBpm(150)'); p.start(); p.ev('window.__skew+=1000'); p.wait(200); p.ev(f'{API}.setBpm(151)'); p.ev('window.__skew+=100000')
    p.ev("()=>document.getElementById('undoAction').click()"); p.wait(200); p.stop()
    if tot() < 455: out.append(f'undo removed practice time ({tot()}s, expected about 462)')
    return out


@test
def backup_round_trip(P):
    """Export -> change everything -> import restores settings, presets, library and markers exactly."""
    out = []; pr = [dict(id='x', name='A <b>', bpm=90, updatedAt=5, savedAt=5)]
    p = P(dict(bpm=133, library={'routines': [ROUTINE]}, tuner={'custom': {'electric': [38, 45, 50, 55, 59, 62]}}), pr, dict(markers={'yt:abcdefghijk': [dict(name='m', time=12)]}))
    with p.pg.expect_download() as d: p.click('exportBackup')
    f = Path(tempfile.mkdtemp()) / 'b.json'; d.value.save_as(f); before = p.st()
    q = P({}); q.pg.on('dialog', lambda x: x.accept()); q.pg.set_input_files('#importBackupFile', str(f)); q.wait(400); q.click('backupPreviewConfirm'); q.wait(400); a = q.st()
    if a['bpm'] != 133 or a['library']['routines'] != before['library']['routines'] or a['tuner']['custom'] != before['tuner']['custom']: out.append('settings differ')
    if q.ev(f"()=>JSON.parse(localStorage.getItem('{PK}'))")[0]['name'] != 'A <b>': out.append('preset differs')
    if q.ev(f"()=>JSON.parse(localStorage.getItem('{BK}')).markers['yt:abcdefghijk'][0].time") != 12: out.append('marker differs')
    if '로컬 미디어' in q.ev("()=>document.getElementById('toast').textContent"): out.append('message still mentions the removed MY FILE')
    bad = Path(f.parent) / 'bad.json'; j = json.loads(f.read_text()); j['presets'] = [None, 3, {'id': 'y', 'name': 'keep', 'bpm': 70}]; j['settings']['library']['routines'] = [None, {'name': 'x'}]; bad.write_text(json.dumps(j))
    q.pg.set_input_files('#importBackupFile', str(bad)); q.wait(300); q.click('backupPreviewConfirm'); q.wait(400)
    if q.ev(f"{API}.listPresetSummaries()") != [{'id': 'y', 'name': 'keep'}]: out.append('damaged backup entries not filtered')
    if q.errs: out.append(q.errs[0][:120])
    return out


@test
def deleted_preset_undo_survives_sync(P):
    """Undoing a preset delete gives it a newer time than the delete mark, so cloud merge does not delete it again."""
    p = P({}, [dict(id='x', name='A', bpm=90, updatedAt=5, savedAt=5)]); p.ev(f"{API}.deletePresetById('x')"); t = p.ev('Date.now()'); p.wait(100)
    p.ev("()=>document.getElementById('undoAction').click()"); p.wait(150)
    r = p.ev(f"()=>JSON.parse(localStorage.getItem('{PK}'))")
    return [] if r and r[0]['updatedAt'] >= t else [f'restored preset is older than the delete mark: {r}']


@test
def custom_tuning_preset_recall(P):
    """A preset saved with the custom tuning selected brings its own custom notes for that instrument only."""
    pr = dict(id='p', name='c', bpm=90, tuner={'instrument': 'electric', 'tuning': 'custom', 'custom': {'electric': [36, 43, 48, 53, 57, 62], 'bass4': [28, 33, 38, 43]}})
    p = P(dict(tuner={'instrument': 'bass4', 'tuning': 'custom', 'custom': {'electric': [40, 45, 50, 55, 59, 64], 'bass4': [26, 33, 38, 43]}}), [pr])
    p.ev(f"{API}.loadPresetById('p')"); p.wait(150); t = p.st()['tuner']
    return [] if t['custom']['electric'] == [36, 43, 48, 53, 57, 62] and t['custom']['bass4'] == [26, 33, 38, 43] and t['tuning'] == 'custom' else [str(t)]


@test
def tuner_audio_session(P):
    """iOS audio session (stubbed): returning to the app or a reference tone keeps the recording mode while the mic is on."""
    out = []; stub = "Object.defineProperty(navigator,'audioSession',{value:{type:'auto'},configurable:true});"
    p = P({}, init=MIC + stub); p.ev(f"{API}.switchTab('tuner')"); p.click('toggleTunerMic'); p.wait(1300); t = lambda: p.ev('navigator.audioSession.type')
    if t() != 'play-and-record': out.append(f'mic on: {t()}')
    p.ev("()=>document.dispatchEvent(new Event('visibilitychange'))"); p.wait(100)
    if t() != 'play-and-record': out.append(f'after return: {t()}')
    p.ev("()=>document.querySelector('#tunerStrings .tuner-string').click()"); p.wait(300)
    if t() != 'play-and-record': out.append(f'after reference tone: {t()}')
    p.click('toggleTunerMic'); p.wait(100)
    if t() != 'playback': out.append(f'mic off: {t()}')
    return out


@test
def setlist_and_timer(P):
    """Set list: open, next, previous, end, edit, resume after relaunch. Timer stops the metronome on time."""
    out = []; songs = [dict(id=f's{i}', name=f'S{i}', note=f'n{i}', snapshot=dict(bpm=100 + i, beatsPerBar=3 + i, denominator=4)) for i in range(3)]
    lib = {'setlists': [dict(id='l', name='L', songs=songs)]}
    p = P(dict(library=lib)); p.ev("()=>document.querySelector('#setlistList [data-start]').click()"); p.wait(150)
    seq = [p.bpm()]
    for b in ('globalPracticeNext', 'globalPracticeNext', 'globalPracticeNext', 'globalPracticePrev'): p.click(b); p.wait(120); seq.append(p.bpm())
    if seq != [100, 101, 102, 102, 101]: out.append(f'order {seq}')
    s = p.st()
    if s['beatsPerBar'] != 4 or s['practice']['resumeSession'] != {'type': 'setlist', 'id': 'l', 'index': 1}: out.append(f"state {s['beatsPerBar']} {s['practice']['resumeSession']}")
    p.pg.reload(); p.wait(900)
    if '2/3' not in p.ev("()=>document.getElementById('globalPracticeTitle').textContent"): out.append('session not restored')
    p.click('globalPracticeClose'); p.ev("()=>document.querySelector('#setlistList [data-edit]').click()"); p.ev("()=>document.querySelector('#setlistDraftList [data-act=del]').click()"); p.click('saveSetlist'); p.wait(150)
    r = p.st()['library']['setlists']
    if len(r) != 1 or [x['name'] for x in r[0]['songs']] != ['S1', 'S2']: out.append(f'edit {r}')
    p = P(dict(training={'timerEnabled': True, 'timerMinutes': 5})); p.start(); p.ev('window.__skew+=296000'); p.wait(500)
    if not p.playing(): out.append('timer ended early')
    p.ev('window.__skew+=5000'); p.wait(1000)
    if p.playing(): out.append('timer did not stop')
    return out


@test
def clear_log_undo(P):
    """Undo after "clear practice log" brings the minutes back."""
    p = P(dict(library={'practiceLogs': {'2026-01-01': {'total': 600, 'metronome': 600, 'groove': 0, 'tuner': 0}}})); p.pg.on('dialog', lambda d: d.accept())
    p.click('clearPracticeLog'); p.wait(100); a = p.st()['library']['practiceLogs']; p.click('undoAction'); p.wait(150); b = p.st()['library']['practiceLogs']
    return [] if a == {} and b.get('2026-01-01', {}).get('total') == 600 else [f'{a} {b}']


@test
def search_has_no_removed_features(P):
    p = P({}); p.ev("()=>{document.dispatchEvent(new KeyboardEvent('keydown',{key:'k',ctrlKey:true,bubbles:true}));const i=document.getElementById('globalSearchInput');i.value='백킹';i.dispatchEvent(new Event('input',{bubbles:true}));}"); p.wait(200)
    t = p.ev("()=>document.getElementById('globalSearchResults')?.textContent||''")
    return [f'search shows removed feature: {t[:80]}'] if 'Speed · Key' in t else []


@test
def pitch_every_string(P):
    """Every note used by every tuning (plus +/-20 cents) is detected within 3 cents, with a plucked-string spectrum."""
    p = P({}); r = p.ev(r"""()=>{const T=BeatronomeAPI.qaTuningTable(),notes={};for(const [inst,l] of Object.entries(T))for(const t of l)for(const m of t[2])(notes[m]??=inst.startsWith('bass')?16384:8192),notes[m]=Math.max(notes[m],inst.startsWith('bass')?16384:8192);
      const bad=[];let n=0;for(const sr of [44100,48000])for(const [m,N] of Object.entries(notes))for(const c of [-20,0,20])for(const amps of [[1,.6,.4,.25,.15],[.25,1,.6,.4,.2]]){const f=440*2**((m-69+c/100)/12),b=new Array(N);for(let i=0;i<N;i++){let v=0;for(let h=0;h<5;h++)v+=amps[h]*Math.sin(2*Math.PI*f*(h+1)*i/sr+h);b[i]=.12*v*Math.exp(-i/sr/1.5);}
      const g=BeatronomeAPI.qaDetectPitch(b,sr);n++;const e=g>0?1200*Math.log2(g/f):null;if(e===null||Math.abs(e)>3)bad.push([sr,+m,c,amps[0],e===null?null:+e.toFixed(1)]);}return {n,bad};}""")
    print('   pitch cases', r['n']); return [f"{len(r['bad'])} wrong: {r['bad'][:8]}"] if r['bad'] else []


def main():
    srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(ROOT))); srv.daemon_threads = True
    threading.Thread(target=srv.serve_forever, daemon=True).start(); url = f'http://127.0.0.1:{srv.server_address[1]}/index.html'; fails = 0
    with sync_playwright() as pw:
        b = pw.chromium.launch(args=['--autoplay-policy=no-user-gesture-required'])
        for t in TESTS:
            if FILTER not in t.__name__: continue
            ctxs = []
            def P(seed=None, presets=None, backing=None, raw=None, init=''):
                c = b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block', accept_downloads=True, timezone_id=TZ); ctxs.append(c)
                return Page(c, url, seed, presets, backing, raw, init)
            try: r = t(P)
            except Exception as e: r = [f'crashed: {str(e)[:300]}']
            for c in ctxs: c.close()
            print(('PASS ' if not r else 'FAIL ') + t.__name__, flush=True)
            for x in r: print('     -', x, flush=True)
            fails += bool(r)
        b.close()
    print(f'{len(TESTS)} feature audits, {fails} failed'); sys.exit(1 if fails else 0)


if __name__ == '__main__': main()
