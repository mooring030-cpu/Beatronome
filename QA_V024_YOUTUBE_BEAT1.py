"""Beatronome v0.24 YouTube '여기가 1박' + LOOP 적용 check (Chromium, local HTTP, real AudioContext, stub YouTube player).

The YouTube IFrame API is replaced by a stub whose clock runs in real time (rate-aware), so the test can map every
scheduled metronome click to the video time at that instant. Checks:
  1. LOOP 적용 seeks to the loop START and starts playback immediately.
  2. After '여기가 1박' at T, clicks are HEARD (AudioContext.getOutputTimestamp mapping) on T + k*beat (beat = 60/BPM * playbackRate in video seconds) within 12 ms,
     and every 4th click (downbeat, Wood accent pitch) is a whole number of bars from T.
  3. The grid holds after +5 s seek, after a loop wrap-around and at 75 % speed.
Clicks cancelled by a realignment are excluded (only clicks that sound are checked). The stub reports exact time; the real YouTube player reports time in coarser steps (not measured here).
"""
import sys, json, functools, http.server, socketserver, threading
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parent
KEY = 'beatronome-settings-v3'
INIT = r"""(()=>{window.__clicks=[];window.__pairs=[];window.__ctx=null;
const N=window.AudioContext;window.AudioContext=function(...a){const c=new N(...a);window.__ctx=c;return c;};window.AudioContext.prototype=N.prototype;
const fAt=new Map();const sv=AudioParam.prototype.setValueAtTime;AudioParam.prototype.setValueAtTime=function(v,t){if(v===1180||v===880)fAt.set(t,v);return sv.call(this,v,t);};
const st=AudioScheduledSourceNode.prototype.start,sp=AudioScheduledSourceNode.prototype.stop;
AudioScheduledSourceNode.prototype.start=function(w,...r){if(this instanceof OscillatorNode&&fAt.has(w)){this.__click={t:w,accent:fAt.get(w)===1180,cancelled:false};fAt.delete(w);window.__clicks.push(this.__click);}return st.call(this,w,...r);};
AudioScheduledSourceNode.prototype.stop=function(...a){if(!a.length&&this.__click&&window.__ctx&&this.__click.t>window.__ctx.currentTime)this.__click.cancelled=true;return sp.apply(this,a);};
setInterval(()=>{const c=window.__ctx;if(!c)return;const ts=c.getOutputTimestamp?.();if(ts&&ts.contextTime>0)window.__pairs.push([ts.contextTime,ts.performanceTime]);},50);
window.__yt={plays:0,seeks:[],log:[]};
window.YT={PlayerState:{UNSTARTED:-1,ENDED:0,PLAYING:1,PAUSED:2,BUFFERING:3,CUED:5},Player:function(id,opts){
  let base=0,t0=performance.now(),rate=1,state=2;const now=()=>state===1?base+(performance.now()-t0)/1000*rate:base;
  const mark=()=>{window.__yt.log.push([performance.now(),now(),rate,state]);};
  this.playVideo=()=>{base=now();t0=performance.now();state=1;window.__yt.plays++;mark();setTimeout(()=>opts.events?.onStateChange?.({data:1}),30);};
  this.pauseVideo=()=>{base=now();state=2;mark();opts.events?.onStateChange?.({data:2});};
  this.stopVideo=()=>{state=2;};this.destroy=()=>{};
  this.getCurrentTime=()=>now();this.getDuration=()=>240;
  this.seekTo=t=>{base=t;t0=performance.now();window.__yt.seeks.push(t);mark();};this.getPlayerState=()=>state;
  this.getPlaybackRate=()=>rate;this.setPlaybackRate=n=>{base=now();t0=performance.now();rate=n;mark();setTimeout(()=>opts.events?.onPlaybackRateChange?.(),20);};
  this.setVolume=()=>{};this.getVolume=()=>100;this.mute=()=>{};this.unMute=()=>{};this.isMuted=()=>false;
  setTimeout(()=>opts.events?.onReady?.(),0);
}};
Object.defineProperty(navigator,'onLine',{get:()=>true});
try{localStorage.setItem('beatronome-onboarding-done','1');localStorage.setItem('beatronome-onboarded-v11','1');}catch(e){}})();"""


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def video_time(perf, log):
    seg = [e for e in log if e[0] <= perf]
    if not seg: return None
    p, v, rate, state = seg[-1]
    return v + ((perf - p) / 1000 * rate if state == 1 else 0)


def grid_errors(pg, T, bpm, beats, since_perf, until_perf):
    clicks = pg.evaluate('window.__clicks'); pairs = pg.evaluate('window.__pairs'); log = pg.evaluate('window.__yt.log')
    a0, p0 = pairs[-1]
    out = []
    for c in clicks:
        if c['cancelled']: continue
        t, accent = c['t'], c['accent']
        perf = p0 + (t - a0) * 1000
        if perf < since_perf or perf > until_perf: continue
        v = video_time(perf, log)
        if v is None: continue
        rate = [e for e in log if e[0] <= perf][-1][2]
        beat_v = 60 / bpm * rate
        k = (v - T) / beat_v
        out.append({'v': round(v, 3), 'err_ms': round((k - round(k)) * beat_v / rate * 1000, 1), 'beat': round(k) % beats, 'accent': accent})
    return out


def main():
    srv = socketserver.TCPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(ROOT)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    url = f'http://127.0.0.1:{srv.server_address[1]}/index.html'
    fails, report = [], {}
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--no-sandbox', '--autoplay-policy=no-user-gesture-required'])
        pg = b.new_page(viewport={'width': 1366, 'height': 900}, service_workers='block'); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.add_init_script(INIT); pg.goto(url)
        pg.evaluate("""(k)=>{const s=JSON.parse(localStorage.getItem(k)||'{}');Object.assign(s,{bpm:120,beatsPerBar:4,denominator:4,subdivision:1,sound:'wood',playbackMode:'metro',pattern:['accent','normal','normal','normal'],meterChainEnabled:false});localStorage.setItem(k,JSON.stringify(s));}""", KEY)
        pg.reload(); pg.wait_for_timeout(300)
        pg.evaluate("window.BeatronomeAPI.switchTab('practice')")
        pg.fill('#youtubeUrl', 'https://youtu.be/dQw4w9WgXcQ'); pg.click('#youtubeLoad'); pg.wait_for_timeout(300)
        # 1. LOOP 적용 → seek to START + play
        pg.evaluate("document.getElementById('youtubeLoopDrawer').open=true")
        pg.fill('#youtubeLoopStartSeconds', '00:10'); pg.fill('#youtubeLoopEndSeconds', '00:16'); pg.click('#youtubeLoopApply'); pg.wait_for_timeout(250)
        yt = pg.evaluate('window.__yt'); cur = pg.evaluate("window.__yt.log.at(-1)[1]")
        report['loop_apply'] = {'seeks': yt['seeks'], 'plays': yt['plays']}
        if 10 not in yt['seeks'] or yt['plays'] < 1: fails.append(f'LOOP 적용 did not seek to START and play: {yt}')
        # 2. mark beat 1 at T (shortly after 10 s), start video + metronome
        pg.wait_for_timeout(330); pg.click('#youtubeBeatOneSet')
        T = pg.evaluate("JSON.parse(localStorage.getItem('beatronome-backing-v1')).youtube.beatOne['dQw4w9WgXcQ']")
        report['beat_one'] = round(T, 3)
        pg.click('#youtubePlayTogether'); t_start = pg.evaluate('performance.now()'); pg.wait_for_timeout(3200)
        g = grid_errors(pg, T, 120, 4, t_start + 700, t_start + 3200)
        report['grid'] = {'n': len(g), 'max_err_ms': max([abs(x['err_ms']) for x in g] or [None]), 'accents_on_beat1': all(x['accent'] == (x['beat'] == 0) for x in g)}
        if len(g) < 4 or report['grid']['max_err_ms'] > 12: fails.append(f'grid after start: {g[:8]}')
        if not report['grid']['accents_on_beat1']: fails.append(f'downbeat not on bar from T: {g[:8]}')
        # 3a. seek +5 s
        seeks_before = len(pg.evaluate('window.__yt.seeks'))
        t1 = pg.evaluate('performance.now()'); pg.click('#youtubeForward5'); pg.wait_for_timeout(2200)
        g = grid_errors(pg, T, 120, 4, t1 + 700, t1 + 2200); report['after_seek'] = max([abs(x['err_ms']) for x in g] or [None])
        if len(g) < 2 or report['after_seek'] > 12 or not all(x['accent'] == (x['beat'] == 0) for x in g): fails.append(f'grid after +5s: {g[:6]}')
        # 3b. loop wrap (end 16 s; we are past it after +5s → jumps back to 10)
        pg.wait_for_timeout(800)
        wraps = [x for x in pg.evaluate('window.__yt.seeks')[seeks_before:] if abs(x - 10) < .01]
        t2 = pg.evaluate('performance.now()'); pg.wait_for_timeout(1800)
        g = grid_errors(pg, T, 120, 4, t2 + 500, t2 + 1800); report['after_loop_wrap'] = {'wrap_seeks': wraps, 'max_err_ms': max([abs(x['err_ms']) for x in g] or [None])}
        if not wraps or len(g) < 2 or report['after_loop_wrap']['max_err_ms'] > 12: fails.append(f'grid after loop wrap: {wraps} {g[:6]}')
        # 3c. 75 % speed
        pg.evaluate("document.getElementById('youtubeLoopToggle').click()")  # loop off for the speed check
        t3 = pg.evaluate('performance.now()'); pg.evaluate("document.querySelector('#youtubeSpeedNumber').value='75';document.querySelector('#youtubeSpeedNumber').dispatchEvent(new Event('change'))")
        pg.wait_for_timeout(2600)
        g = grid_errors(pg, T, 120, 4, t3 + 1100, t3 + 2600); report['speed75'] = max([abs(x['err_ms']) for x in g] or [None])
        if len(g) < 2 or report['speed75'] > 12: fails.append(f'grid at 75%: {g[:6]}')
        report['errors'] = errs
        if errs: fails.append(errs[:2])
        b.close()
    srv.shutdown()
    print(json.dumps(report, ensure_ascii=False))
    if fails:
        print('FAIL', json.dumps(fails, ensure_ascii=False, indent=1)); sys.exit(1)
    print('QA_V024_YOUTUBE_BEAT1: PASS (LOOP 적용 plays from START; clicks on the 여기가 1박 grid ≤12 ms after start, +5 s seek, loop wrap and 75 % speed; downbeats on the bar)')


if __name__ == '__main__':
    main()
