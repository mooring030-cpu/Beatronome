"""Beatronome v0.26 scenario simulation (Chromium, local HTTP, real AudioContext).

Runs the real scheduler through many settings combinations and live actions, reads its own QA log
(window.__beatronomeQaLog: every scheduled step / count-in / cancellation) and checks invariants:
  G  grid   : the gap between consecutive steps equals 60/BPM * 4/denominator / count (old or new BPM at a change)
  O  order  : (beat, sub) advances 0..beats-1 / 0..count-1 without skips (except after an explicit reschedule)
  A  audible: a step sounds exactly when the beat is not muted, the subdivision mask allows it and no
              training mute applies; accents are on accented beats
  R  range  : BPM always 30..300 and finite; meters valid
  U  UI     : the BPM number and meter label shown equal the engine state after the run
  E  errors : no uncaught page errors
plus scenario-specific checks (count-in, internal clock, random mute ratio, Auto Tempo steps, stop/start,
corrupted settings and presets, live changes, hidden tab, TAP edges).
Usage: python3 QA_V026_SIMULATION.py [ROOT] [scenario-name-filter]
"""
import sys, json, math, functools, http.server, socketserver, threading
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parent
FILTER = sys.argv[2] if len(sys.argv) > 2 else ''
KEY = 'beatronome-settings-v3'
INIT = r"""(()=>{window.__beatronomeQaLog=[];try{localStorage.setItem('beatronome-onboarding-done','1');localStorage.setItem('beatronome-onboarded-v11','1');}catch(e){}})();"""
NEXT_SEED = {}


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def base_seed(**kw):
    s = dict(bpm=180, beatsPerBar=4, denominator=4, subdivision=1, sound='wood', playbackMode='metro', meterChainEnabled=False,
             pattern=['accent', 'normal', 'normal', 'normal'], practice={'simpleMode': False, 'trainingExpanded': True, 'countInBars': 0},
             training={'autoTempoEnabled': False, 'internalEnabled': False, 'randomMuteEnabled': False, 'gradualEnabled': False, 'timerEnabled': False},
             ui={'changeApply': 'now', 'bpmLocked': False})
    for k, v in kw.items():
        if isinstance(v, dict) and isinstance(s.get(k), dict): s[k] = {**s[k], **v}
        else: s[k] = v
    if 'beatsPerBar' in kw and 'pattern' not in kw: s['pattern'] = ['accent'] + ['normal'] * (int(kw['beatsPerBar']) - 1)
    return s


def kept_steps(log):
    """Steps that really sounded/were kept: drop steps scheduled before a later cancellation at or after their time."""
    out = []
    for i, e in enumerate(log):
        if e['k'] != 'step': continue
        cancelled = any(c['k'] == 'cancel' and c['t'] < e['t'] for c in log[i + 1:])
        out.append({**e, 'i': i, 'cancelled': cancelled})
    return [e for e in out if not e['cancelled']]


def resched_between(log, a, b):
    return any(x['k'] == 'cancel' for x in log[a['i'] + 1:b['i']])


def generic_checks(name, log, opts):
    f = []
    steps = kept_steps(log)
    if len(steps) < opts.get('min_steps', 6): f.append(f'{name}: only {len(steps)} steps')
    for e in steps:
        if not (30 <= e['bpm'] <= 300) or not math.isfinite(e['bpm']): f.append(f'{name}: BPM out of range {e["bpm"]}'); break
        if e['den'] not in (2, 4, 8, 16) or not (1 <= e['beats'] <= 16) or e['beats'] != int(e['beats']): f.append(f'{name}: bad meter {e}'); break
    allow_change = opts.get('allow_reschedule', False)
    for a, b in zip(steps, steps[1:]):
        if resched_between(log, a, b): continue
        dt = b['t'] - a['t']
        cands = [60 / x * 4 / a['den'] / a['count'] for x in {a['bpm'], b['bpm']}]
        if not any(abs(dt - c) < 0.0006 for c in cands):
            if not allow_change: f.append(f'{name}: G gap {dt:.4f} expected {[round(c, 4) for c in cands]} at beat {a["beat"]}.{a["sub"]} bar {a["bar"]}'); break
        # order
        if a['count'] == b['count'] and a['beats'] == b['beats']:
            exp = (a['beat'], a['sub'] + 1) if a['sub'] + 1 < a['count'] else ((a['beat'] + 1, 0) if a['beat'] + 1 < a['beats'] else (0, 0))
            if (b['beat'], b['sub']) != exp and not allow_change: f.append(f'{name}: O order {a["beat"]}.{a["sub"]} -> {b["beat"]}.{b["sub"]}'); break
    if opts.get('mode', 'metro') in ('metro', 'both'):
        for e in steps:
            want = e['pat'] != 'mute' and e['mask'][e['sub']] == '1' and not e['tm']
            if e['aud'] != want: f.append(f'{name}: A audible {e}'); break
    return f, steps


def run(b, url, name, seed, actions, secs, check=None, opts=None, presets=None):
    opts = opts or {}
    pg = b.new_page(viewport={'width': 390, 'height': 844}, service_workers='block'); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.add_init_script(INIT); pg.goto(url)
    pg.evaluate("""([k,s,p])=>{const o=JSON.parse(localStorage.getItem(k)||'{}');for(const [a,v] of Object.entries(s)){if(v&&typeof v==='object'&&!Array.isArray(v))o[a]=Object.assign(o[a]||{},v);else o[a]=v;}localStorage.setItem(k,JSON.stringify(o));if(p)localStorage.setItem('beatronome-presets-v3',JSON.stringify(p));}""", [KEY, seed, presets])
    pg.reload(); pg.wait_for_timeout(1200)
    pg.evaluate('window.__beatronomeQaLog=[]')
    t0 = 0
    for at, js in sorted(actions, key=lambda x: x[0]):
        pg.wait_for_timeout(max(0, int((at - t0) * 1000))); t0 = at
        pg.evaluate(js)
    pg.wait_for_timeout(max(0, int((secs - t0) * 1000)))
    log = pg.evaluate('window.__beatronomeQaLog')
    playing = pg.evaluate('window.BeatronomeAPI.isPlaying()')
    if playing: pg.evaluate('window.BeatronomeAPI.stop()')
    pg.wait_for_timeout(250)
    ui = pg.evaluate("""()=>({bpm:window.BeatronomeAPI.getBpm(),shown:document.getElementById('bpmValue').textContent.trim(),meter:window.BeatronomeAPI.getDebugSnapshot().meter,label:document.getElementById('visualMeterLabel').textContent.trim(),settings:JSON.parse(localStorage.getItem('%s'))})""" % KEY)
    after_stop = pg.evaluate('window.__beatronomeQaLog.length')
    pg.wait_for_timeout(500)
    later = pg.evaluate(f'window.__beatronomeQaLog.slice({after_stop})')
    pg.close()
    fails, steps = generic_checks(name, log, opts)
    if str(ui['bpm']) != ui['shown']: fails.append(f'{name}: U BPM shown {ui["shown"]} vs engine {ui["bpm"]}')
    if ui['meter'] != ui['label'] and not ui['label'].startswith(ui['meter']): fails.append(f'{name}: U meter shown {ui["label"]} vs {ui["meter"]}')
    if any(e['k'] == 'step' for e in later): fails.append(f'{name}: steps scheduled after STOP')
    if errs: fails.append(f'{name}: E {errs[:2]}')
    if check:
        try:
            r = check(log, steps, ui)
            if r: fails.extend(f'{name}: {x}' for x in (r if isinstance(r, list) else [r]))
        except Exception as ex:
            fails.append(f'{name}: check crashed {ex!r}')
    return fails, {'steps': len(steps), 'bpm_end': ui['bpm']}


API = 'window.BeatronomeAPI'
START = f'{API}.start()'
STOP = f'{API}.stop()'


def scenarios():
    S = []
    # grids: every subdivision (beats 5, x/4) and every denominator (beats 7, triplets)
    for sub in [1, 2, 3, 5, 4, 6]:
        S.append((f'grid_sub{sub}_5-4', base_seed(subdivision=sub, beatsPerBar=5), [(0, START)], 3.0, None, {}))
    for den in [2, 8, 16]:
        S.append((f'grid_den{den}_7-{den}_triplet', base_seed(subdivision=3, beatsPerBar=7, denominator=den, bpm=120), [(0, START)], 3.0, None, {}))
    # pattern: accent / mute
    def pat_check(log, steps, ui):
        bad = [e for e in steps if e['main'] and ((e['beat'] == 1 or e['beat'] == 3) and e['aud'])]
        return f'muted beats sounded {len(bad)}' if bad else None
    S.append(('pattern_mute', base_seed(pattern=['accent', 'mute', 'normal', 'mute'], subdivision=2), [(0, START)], 2.5, pat_check, {}))
    # count-in
    def ci_check(log, steps, ui):
        ci = [e for e in log if e['k'] == 'countin']
        if len(ci) != 2 * 3: return f'count-in clicks {len(ci)} != 6'
        first = steps[0]; gap = first['t'] - ci[-1]['t']; exp = 60 / 200
        return None if abs(gap - exp) < 0.0006 else f'count-in → first beat gap {gap:.4f} != {exp:.4f}'
    S.append(('count_in_2bars_3-4', base_seed(bpm=200, beatsPerBar=3, practice={'countInBars': 2}), [(0, START)], 3.5, ci_check, {}))
    # internal clock: 1 bar sound, 1 bar mute
    def internal_check(log, steps, ui):
        for e in steps:
            want_mute = (e['bar'] % 2) == 1
            if e['tm'] != want_mute: return f'internal clock bar {e["bar"]} muted={e["tm"]}'
    S.append(('internal_clock_1on_1off', base_seed(bpm=240, training={'internalEnabled': True, 'soundBars': 1, 'muteBars': 1}), [(0, START)], 4.2, internal_check, {}))
    # random mute ratio
    def rm_check(log, steps, ui):
        mains = [e for e in steps if e['main']]; r = sum(e['tm'] for e in mains) / max(1, len(mains))
        return None if 0.25 <= r <= 0.75 else f'random mute ratio {r:.2f} for 50 %'
    S.append(('random_mute_50', base_seed(bpm=300, training={'randomMuteEnabled': True, 'randomMute': 50}), [(0, START)], 6.0, rm_check, {}))

    # Auto Tempo with a user BPM edit in the middle (pyramid / up / down)
    def at_check_factory(step=5):
        def chk(log, steps, ui):
            bpms = [e['bpm'] for e in steps]
            jumps = [(a, b2) for a, b2 in zip(bpms, bpms[1:]) if a != b2 and abs(a - b2) > step and not (a == 180 and b2 in (150, 90, 210)) and not (b2 in (150, 90, 210))]
            return f'Auto Tempo jumped {jumps[:4]}' if jumps else None
        return chk
    for mode, target, edit in [('pyramid', 210, 150), ('up', 220, 210), ('down', 120, 90), ('pyramid', 150, 210)]:
        S.append((f'autotempo_{mode}_t{target}_edit{edit}', base_seed(training={'autoTempoEnabled': True, 'tempoMode': mode, 'targetBpm': target, 'tempoStep': 5, 'everyBars': 1}),
                  [(0, START), (3.0, f'{API}.setBpm({edit})')], 8.0, at_check_factory(), {'allow_reschedule': False}))
    # Auto Tempo + Meter Chain with different denominators
    chain = [{'beats': 4, 'denominator': 4, 'repeatBars': 1, 'pattern': ['accent', 'normal', 'normal', 'normal']},
             {'beats': 6, 'denominator': 8, 'repeatBars': 2, 'pattern': ['accent', 'normal', 'normal', 'accent', 'normal', 'normal']},
             {'beats': 5, 'denominator': 16, 'repeatBars': 1, 'pattern': ['accent', 'normal', 'normal', 'normal', 'normal']}]
    def chain_check(log, steps, ui):
        seq = []
        for e in steps:
            if e['beat'] == 0 and e['sub'] == 0: seq.append((e['beats'], e['den']))
        want = [(4, 4), (6, 8), (6, 8), (5, 16)]
        got = seq[:8]
        exp = [want[i % 4] for i in range(len(got))]
        return None if got == exp else f'chain order {got} expected {exp}'
    S.append(('meterchain_autotempo_sub2', base_seed(bpm=150, subdivision=2, meterChainEnabled=True, meterChain=chain, training={'autoTempoEnabled': True, 'tempoMode': 'up', 'targetBpm': 200, 'tempoStep': 5, 'everyBars': 1}),
              [(0, START)], 7.0, chain_check, {}))
    # live changes
    for apply in ['now', 'nextBeat', 'nextBar']:
        S.append((f'live_bpm_{apply}', base_seed(bpm=150, subdivision=4, ui={'changeApply': apply}), [(0, START), (1.3, f'{API}.setBpm(200)'), (2.6, f'{API}.setBpm(120)')], 4.5, None, {}))
        S.append((f'live_sub_{apply}', base_seed(bpm=150, subdivision=2, ui={'changeApply': apply}),
                  [(0, START), (1.2, "(()=>{const s=document.getElementById('subdivision');s.value='3';s.dispatchEvent(new Event('change'))})()"),
                   (2.4, "(()=>{const s=document.getElementById('subdivision');s.value='6';s.dispatchEvent(new Event('change'))})()")], 4.0, None, {'allow_reschedule': False}))
        S.append((f'live_meter_{apply}', base_seed(bpm=150, subdivision=2, ui={'changeApply': apply}),
                  [(0, START), (1.1, "document.getElementById('beatsPlus').click()"), (2.2, "document.querySelector('#denominatorSeg [data-den=\"8\"]').click()"),
                   (3.0, "document.getElementById('beatsMinus').click();document.getElementById('beatsMinus').click()")], 4.6, None, {}))
    # stop/start rapidly
    acts = [(0, START)] + [(0.35 * i, STOP if i % 2 else START) for i in range(1, 10)] + [(3.4, START)]
    def rapid_check(log, steps, ui):
        # every START must restart cleanly: count-in of 3 clicks, then beat 0
        starts = [i for i, e in enumerate(log) if e['k'] == 'countin' and e['beat'] == 0]
        return None if len(starts) >= 5 else f'only {len(starts)} clean restarts'
    S.append(('stop_start_rapid', base_seed(bpm=200, beatsPerBar=3, practice={'countInBars': 1}), acts, 5.4, rapid_check, {'min_steps': 3}))
    # extremes
    S.append(('bpm_300_16th', base_seed(bpm=300, subdivision=4), [(0, START)], 2.0, None, {}))
    S.append(('bpm_30_quarter', base_seed(bpm=30, beatsPerBar=2), [(0, START)], 4.5, None, {'min_steps': 2}))
    # corrupted settings (old backups / cloud / hand-edited)
    def corrupt_check(log, steps, ui):
        s = ui['settings']; t = s.get('training', {})
        bad = []
        if not (30 <= s['bpm'] <= 300) or s['bpm'] != int(s['bpm']): bad.append(f'bpm {s["bpm"]}')
        if s['beatsPerBar'] != int(s['beatsPerBar']): bad.append(f'beats {s["beatsPerBar"]}')
        for k, lo, hi in [('everyBars', 1, 16), ('tempoStep', 1, 20), ('targetBpm', 30, 300)]:
            if not (lo <= t.get(k, -1) <= hi): bad.append(f'{k} {t.get(k)}')
        if t.get('tempoMode') not in ('up', 'down', 'pyramid'): bad.append(f'tempoMode {t.get("tempoMode")}')
        return bad or None
    S.append(('corrupt_settings', base_seed(bpm='abc', beatsPerBar=2.5, denominator=3, subdivision=9, sound='cowbell', pattern=['x'],
                                            training={'autoTempoEnabled': True, 'tempoMode': 'sideways', 'everyBars': 0, 'tempoStep': 'abc', 'targetBpm': 9999},
                                            ui={'changeApply': 'later'}),
              [(0, START)], 3.0, corrupt_check, {}))
    # a corrupted preset loaded from the quick preset strip
    bad_preset = [{'id': 'p1', 'name': 'Broken', 'bpm': 999, 'beatsPerBar': 0, 'denominator': 5, 'subdivision': 'x', 'sound': 'rim',
                   'training': {'autoTempoEnabled': True, 'everyBars': -3, 'tempoStep': 0, 'targetBpm': 'z', 'tempoMode': 'up'}, 'savedAt': 1, 'updatedAt': 1}]
    S.append(('corrupt_preset_load', base_seed(), [(0, "document.querySelector('#quickPresetList button')?.click()"), (0.4, START)], 3.2, corrupt_check, {}, bad_preset))
    # groove preset while playing in 3/4
    S.append(('groove_preset_while_playing', base_seed(bpm=150, beatsPerBar=3, playbackMode='both', subdivision=2),
              [(0, START), (1.2, "window.BeatronomeAPI.switchTab('groove');document.querySelector('.groove-preset, [data-preset], .preset-card')?.click()")], 3.5, None, {'allow_reschedule': True}))
    # hidden tab (visibilitychange): long horizon must not duplicate or skip
    hide = "Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>'hidden'});document.dispatchEvent(new Event('visibilitychange'))"
    show = "Object.defineProperty(document,'hidden',{configurable:true,get:()=>false});Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>'visible'});document.dispatchEvent(new Event('visibilitychange'))"
    S.append(('hidden_tab_autotempo', base_seed(bpm=180, subdivision=2, training={'autoTempoEnabled': True, 'tempoMode': 'up', 'targetBpm': 240, 'tempoStep': 5, 'everyBars': 1}),
              [(0, START), (1.0, hide), (4.0, show)], 6.0, at_check_factory(), {}))
    # TAP edges: 2 taps, then a long pause, then 4 taps at 400 ms
    def tap_check(log, steps, ui):
        return None if 145 <= ui['bpm'] <= 155 else f'TAP after pause gave {ui["bpm"]} (expected ~150)'
    tap = "(()=>new Promise(r=>{let n=0;const b=document.getElementById('tapTempo');const go=()=>{b.click();if(++n<4)setTimeout(go,400);else r();};go();}))()"
    S.append(('tap_after_pause', base_seed(bpm=100), [(0, START), (0.5, "document.getElementById('tapTempo').click()"), (0.8, "document.getElementById('tapTempo').click()"), (3.8, tap)], 6.4, tap_check, {'allow_reschedule': True}))
    # live edits during the count-in
    def ci_edit_check(log, steps, ui):
        ci = [e for e in log if e['k'] == 'countin']
        if not steps: return 'no steps after count-in'
        gap = steps[0]['t'] - max(e['t'] for e in ci if e['t'] < steps[0]['t'])
        ok = [60 / x * 4 / 4 for x in (steps[0]['bpm'], ci[-1]['bpm'])]
        return None if any(abs(gap - c) < 0.0006 for c in ok) else f'count-in → first beat gap {gap:.4f} not one beat of {ok}'
    S.append(('countin_bpm_edit', base_seed(bpm=150, practice={'countInBars': 2}), [(0, START), (0.8, f'{API}.setBpm(200)')], 4.5, ci_edit_check, {}))
    S.append(('countin_sub_edit', base_seed(bpm=150, practice={'countInBars': 1}),
              [(0, START), (0.5, "(()=>{const s=document.getElementById('subdivision');s.value='4';s.dispatchEvent(new Event('change'))})()")], 3.6, ci_edit_check, {}))
    # TAP while playing with next-bar apply
    tap4 = "(()=>new Promise(r=>{let n=0;const b=document.getElementById('tapTempo');const go=()=>{b.click();if(++n<4)setTimeout(go,300);else r();};go();}))()"
    S.append(('tap_while_playing_nextBar', base_seed(bpm=120, ui={'changeApply': 'nextBar'}), [(0, START), (1.0, tap4)], 4.5, lambda l, s, u: None if 195 <= u['bpm'] <= 205 else f'TAP 300 ms → {u["bpm"]}', {}))
    # editing the current Meter Chain item while it plays
    chain2 = [{'beats': 3, 'denominator': 4, 'repeatBars': 2, 'pattern': ['accent', 'normal', 'normal']},
              {'beats': 2, 'denominator': 4, 'repeatBars': 1, 'pattern': ['accent', 'normal']}]
    S.append(('chain_edit_while_playing', base_seed(bpm=180, meterChainEnabled=True, meterChain=chain2),
              [(0, START), (1.0, "document.getElementById('beatsPlus').click()"), (2.0, "document.querySelector('#denominatorSeg [data-den=\"8\"]').click()")], 4.0, None, {}))
    # Gradual mute: later beats are muted more often than early ones
    def gradual_check(log, steps, ui):
        mains = [e for e in steps if e['main']]; h = len(mains) // 2
        early = sum(e['tm'] for e in mains[:h]) / max(1, h); late = sum(e['tm'] for e in mains[h:]) / max(1, len(mains) - h)
        return None if late > early else f'gradual mute did not ramp (early {early:.2f}, late {late:.2f})'
    S.append(('gradual_mute_ramp', base_seed(bpm=300, training={'gradualEnabled': True, 'gradualTarget': 100, 'gradualSeconds': 10}), [(0, START)], 8.0, gradual_check, {}))
    # first beat muted, accent on 3, 1·4 subdivision mask
    S.append(('pattern_first_muted_sub6', base_seed(beatsPerBar=4, pattern=['mute', 'normal', 'accent', 'normal'], subdivision=6), [(0, START)], 2.5, None, {}))
    # DRUM-only mode with count-in: count-in clicks still play, scheduler steps silent
    def drum_only(log, steps, ui):
        return 'metronome audible in DRUM mode' if any(e['aud'] for e in steps) else None
    S.append(('drum_mode_countin', base_seed(bpm=160, playbackMode='drum', practice={'countInBars': 1}), [(0, START)], 3.0, drum_only, {'mode': 'drum', 'min_steps': 3}))
    # preset round trip: save a complex state, change everything, load it back
    chain3 = [{'beats': 5, 'denominator': 8, 'repeatBars': 2, 'pattern': ['accent', 'normal', 'mute', 'accent', 'normal']}]
    def preset_check(log, steps, ui):
        s = ui['settings']; t = s['training']; bad = []
        for k, v in [('bpm', 137), ('subdivision', 5), ('meterChainEnabled', True)]:
            if s.get(k) != v: bad.append(f'{k}={s.get(k)} (want {v})')
        if not s.get('meterChain') or s['meterChain'][0]['beats'] != 5 or s['meterChain'][0]['pattern'][2] != 'mute': bad.append(f'chain {s.get("meterChain")}')
        if t.get('tempoMode') != 'down' or t.get('targetBpm') != 99 or not t.get('autoTempoEnabled'): bad.append(f'training {t}')
        return bad or None
    save = "(()=>{window.prompt=()=> 'RT';document.getElementById('quickSavePreset').click();})()"
    change = f"{API}.setBpm(90);(()=>{{const s=document.getElementById('subdivision');s.value='2';s.dispatchEvent(new Event('change'))}})()"
    load = "document.querySelector('#quickPresetList button')?.click()"
    S.append(('preset_roundtrip', base_seed(bpm=137, subdivision=5, meterChainEnabled=True, meterChain=chain3,
                                            training={'autoTempoEnabled': True, 'tempoMode': 'down', 'targetBpm': 99, 'tempoStep': 3, 'everyBars': 8}),
              [(0, save), (0.3, change), (0.6, load)], 1.2, preset_check, {'min_steps': 0}))
    return S


def main():
    srv = socketserver.TCPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(ROOT)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    url = f'http://127.0.0.1:{srv.server_address[1]}/index.html'
    allf, report = [], {}
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--no-sandbox', '--autoplay-policy=no-user-gesture-required'])
        for sc in scenarios():
            name, seed, actions, secs, check, opts = sc[:6]
            presets = sc[6] if len(sc) > 6 else None
            if FILTER and FILTER not in name: continue
            f, r = run(b, url, name, seed, actions, secs, check, opts, presets)
            report[name] = 'PASS' if not f else 'FAIL'
            allf.extend(f)
            print(name, report[name], r, f[:2], flush=True)
        b.close()
    srv.shutdown()
    n = len(report); ok = sum(v == 'PASS' for v in report.values())
    if allf:
        print('FAIL', json.dumps(allf, ensure_ascii=False, indent=1)); print(f'QA_V026_SIMULATION: {ok}/{n} scenarios'); sys.exit(1)
    print(f'QA_V026_SIMULATION: PASS {ok}/{n} scenarios (grid, order, audibility, range, UI, errors + scenario checks)')


if __name__ == '__main__':
    main()
