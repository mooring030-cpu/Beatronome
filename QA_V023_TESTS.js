/** v0.23 maintenance tests: no hidden AI engine, music volume stays enabled. */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=__dirname;
const read=name=>fs.readFileSync(path.join(root,name),'utf8');
const html=read('index.html'),back=read('backing.js'),app=read('app.js'),sw=read('sw.js'),css=read('beatronome.bundle.css');
let passed=0;
function test(name,fn){fn();console.log('PASS',name);passed++;}
test('v0.23 version alignment',()=>{
  assert.match(app,/const APP_VERSION='0\.23'/);
  assert.match(sw,/const VERSION = '0\.23'/);
  assert.match(html,/v0\.23/);
  assert.match(html,/beatronome\.bundle\.css\?v=0\.23/);
});
test('AI feature and PC server removed from published source',()=>{
  for(const f of ['stem-separation.js','stem-worker.js','fix-v0173.css','AI_BACKEND/server.py','AI_BACKEND/start_windows.bat'])
    assert.ok(!fs.existsSync(path.join(root,f)),f);
  for(const t of ['stemStudio','stemGenerate','stem-worker','stem-separation','AI_BACKEND','stemEngineStatus','stemMixer']){
    for(const [n,s] of Object.entries({html,back,sw}))assert.ok(!s.includes(t),`${t} in ${n}`);
  }
  assert.ok(!/\.(?:stem-|youtube-stem-|stemStudio)/i.test(css));
});
test('MY FILE master volume and saved settings remain',()=>{
  assert.match(html,/id="backingVolume"/);
  assert.match(html,/id="backingVolumeValue"/);
  assert.match(html,/min="0" max="100" value="90" step="1"/);
  assert.match(back,/volume:90/);
  assert.match(back,/s\.fileProfiles\[localTrackKey\]=\{speed:s\.speed,key:s\.key,volume:s\.volume/);
  assert.match(back,/\$\('backingVolume'\)\.oninput=/);
  assert.match(back,/gain\.gain\.setTargetAtTime\(localGainValue\(\),ctx\.currentTime/);assert.match(back,/s\.localMuted\?0:clamp\(Number\(s\.volume\)\|\|0,0,100\)\/100/);
  assert.match(back,/const STORE_KEY='beatronome-backing-v1'/);
});
test('Original audio source connects directly to pitch and master gain',()=>{
  assert.match(back,/mediaSource\.connect\(pitch\.input\);pitch\.output\.connect\(gain\);gain\.connect\(ctx\.destination\)/);
  assert.ok(!back.includes('originalGain')&&!back.includes('stemTracks'));
  assert.match(back,/const mediaPromise=m\.play\(\)/);
  assert.match(back,/Promise\.resolve\(mediaPromise\)/);
});
test('YouTube and MY FILE transport, loop, metronome controls survive',()=>{
  for(const id of ['youtubeUrl','youtubeLoad','youtubeClear','youtubePlayTogether','youtubeMetroStop','youtubeLoopStartSeconds','youtubeLoopEndSeconds','youtubeLoopApply','youtubeResync','backingFile','backingSpeed','backingKey','backingPlay','backingPlayTogether','backingMetroStop','backingLoopToggle','localResync'])
    assert.ok(html.includes(`id="${id}"`),id);
  assert.match(back,/parseLoopTime/);
  assert.match(back,/function startLocalMedia\(withMetro=false\)/);
});
test('PWA does not precache removed AI artifacts',()=>{
  assert.ok(!sw.includes('stem-separation.js')&&!sw.includes('stem-worker.js'));
  for(const f of ['app.js','backing.js','quality.js','manifest.webmanifest'])assert.ok(sw.includes(`'${f}'`),f);
});
test('v0.23 deploy root has no stale app copies or stray QA harnesses',()=>{
  // Regression for v0.17.10 repo drift: AI files, an old v0.12.4 app copy with its own
  // service worker, and superseded QA scripts were still published from the repo root.
  assert.ok(!fs.existsSync(path.join(root,'beatronome-v0124-work')),'beatronome-v0124-work');
  const rootFiles=fs.readdirSync(root);
  // Audio/persistence harnesses shipped in the official v0.17.10 release stay at root.
  const keep=new Set(['QA_V0174_AUDIO.py','QA_V0174_INTERACTION.py','QA_V0174_REGRESSION.js','QA_V0174_TESTS.js',
    'QA_V0176_AUDIO_GUARD.js','QA_V0176_BROWSER.py','QA_V0176_BROWSER_AUDIO.py','QA_V0176_INTERACTION.js',
    'QA_V0176_REGRESSION.js','QA_V0176_TESTS.js','QA_V0178_AUDIO_SMOKE.py','QA_V0178_PERSISTENCE.py',
    'QA_V018_FIRST_CLICK_AUDIO.py','QA_V018_SW_CACHE.py','QA_V018_WAVEFORM.py','QA_V019_YT_VOLUME.py',
    'QA_V020_AUTO_UPDATE.py','QA_V020_PRACTICE_UI.py','QA_V021_GROOVE_NODES.py','QA_V021_TUNER_TONES.py','QA_V021_VISUAL_SYNC.py','QA_V022_LAYOUT.py','QA_V022_CLICK_SOUNDS.py']);
  const strayQa=rootFiles.filter(f=>/^QA_V\d+_.*\.(?:js|py)$/.test(f)&&!f.startsWith('QA_V023_')&&!keep.has(f));
  assert.deepEqual(strayQa,[],'only current/approved QA harnesses at root');
  for(const f of ['audio_browser_qa.py','browser_dom_qa.py','browser_functional_qa.py'])
    assert.ok(!fs.existsSync(path.join(root,f)),f);
  const swFiles=rootFiles.filter(f=>/^sw.*\.js$/.test(f));
  assert.deepEqual(swFiles,['sw.js'],'single service worker');
});
// ---- v0.18 stability patch (static guards; behaviour is covered by the
// QA_V018_FIRST_CLICK_AUDIO / QA_V018_SW_CACHE / QA_V018_WAVEFORM browser runs)
test('v0.18 first START waits (bounded) for recorded samples before scheduling',()=>{
  const core=app.slice(app.indexOf('async function startCore'),app.indexOf('function start(){'));
  const ensure=core.indexOf('await ensureAudio()'),wait=core.indexOf('basicSamplesReady()'),firstClick=core.indexOf('const firstTime=');
  assert.ok(ensure>0&&wait>ensure&&firstClick>wait,'sample wait must sit between resume and first click');
  assert.match(core,/Promise\.race\(\[loadBasicSamples\(\),new Promise\(resolve=>setTimeout\(resolve,BASIC_SAMPLE_WAIT_MS\)\)\]\)/);
  assert.match(core,/if\(attempt!==startAttemptId\)return false;\s*if\(!audioCtx\|\|audioCtx\.state!=='running'\)/);
  assert.match(app,/const BASIC_SAMPLE_WAIT_MS=1500;/);
});
test('v0.18 waveform decode is offline, size-budgeted and does not retain PCM',()=>{
  const dw=back.slice(back.indexOf('async function decodeWave'),back.indexOf('async function decodeWave')+1600);
  assert.ok(!/new \(window\.AudioContext\|\|window\.webkitAudioContext\)\(\);const arr/.test(back),'no extra realtime AudioContext for waveform');
  assert.ok(!back.includes('arr.slice(0)'),'no duplicate copy of the file');
  assert.ok(!back.includes('decodedBuffer=buffer'),'PCM must not be kept after drawing');
  assert.match(back,/OfflineAudioContext/);assert.match(back,/WAVE_PCM_BUDGET=48\*1024\*1024/);
  assert.match(dw,/token!==waveToken/);
});
test('v0.18 old offline caches cleaned only by a matching, complete version',()=>{
  assert.match(app,/status\?\.ready&&status\.version===APP_VERSION\)\{const r=await swRequest\('CLEANUP_OLD_OFFLINE_CACHES'\)/);
  assert.match(sw,/n\.startsWith\('beatronome-offline-v'\)&&n!==CACHE/);
});
test('v0.18 setlist song names are HTML-escaped',()=>{
  assert.ok(app.includes("${escapeHtml(r.songs.map(x=>x.name).slice(0,3).join(' / '))}"));
  assert.ok(!app.includes("${r.songs.map(x=>x.name).slice(0,3).join(' / ')}"));
});
test('v0.18 cloud apply flag always resets; stray storage writes guarded',()=>{
  const n=(app.match(/cloudApplyingRemote=true;/g)||[]).length,f=(app.match(/finally\{cloudApplyingRemote=false;\}/g)||[]).length;
  assert.equal(n,3);assert.equal(f,3,'every remote apply resets its flag in finally');
  assert.match(app,/function persistCloudMeta\(\)\{try\{localStorage\.setItem/);
  assert.match(app,/state\.ui\.lastTab=name;try\{localStorage\.setItem/);
});
test('v0.19 YouTube VOLUME card: markup, player control, click link, iOS policy',()=>{
  const card=html.slice(html.indexOf('id="youtubeVolumeCard"'),html.indexOf('<div class="youtube-sync-card">'));
  for(const id of ['youtubeVolume','youtubeVolumeMinus','youtubeVolumePlus','youtubeVolumeMute','youtubeVolumeOut','youtubeClickVolume','youtubeClickVolumeMinus','youtubeClickVolumePlus','youtubeClickVolumeOut','youtubeVolumeNote'])
    assert.ok(card.includes(`id="${id}"`),id);
  assert.ok(html.indexOf('class="youtube-metro-panel"')<html.indexOf('id="youtubeVolumeCard"'),'card below METRONOME');
  assert.match(back,/ytPlayer\.setVolume\(v\)/);assert.match(back,/ytPlayer\.mute\(\)/);assert.match(back,/ytPlayer\.unMute\(\)/);
  assert.match(back,/if\(v!==null&&!ytVolumeIOS\)ytPlayer\.setVolume\(v\)/,'no setVolume on iOS');
  assert.match(back,/pollYoutubeVolume\(\);\},120\);\}/,'player-side changes reflected');
  assert.match(app,/getClickVolume:\(\)=>clickVolumePercent\(\),setClickVolume:\(v\)=>setClickVolumePercent\(v\)/);
  assert.match(app,/renderSound\(\);announceClickVolume\(\);/,'Sound tab slider notifies the card');
  assert.ok(css.includes('/* SOURCE: fix-v019.css */'));
});
test('v0.20 new version is applied automatically when idle (no manual refresh)',()=>{
  assert.match(app,/addEventListener\('controllerchange',\(\)=>\{onServiceWorkerControllerChange\(\);\}\)/);
  const fn=app.slice(app.indexOf('function updateBlocker()'),app.indexOf('function showUpdateBanner'));
  for(const k of ['playing||startPending','tunerStream','getUpdateBlocker','TEXTAREA'])assert.ok(fn.includes(k),k);
  assert.match(app,/if\(!v\|\|v===APP_VERSION\)return;/,'reload only for a different version');
  assert.match(app,/if\(!manual&&tried===pendingUpdateVersion\)\{showUpdateBanner\(''\);return;\}/,'no reload loop');
  assert.match(app,/setInterval\(tryApplyUpdate,4000\)/);assert.match(app,/setTimeout\(tryApplyUpdate,300\)/);
  assert.match(back,/getUpdateBlocker:\(\)=>\{/);assert.match(back,/if\(objectUrl\)return 'MY FILE 음원이 열려 있음'/);
  assert.ok(html.includes('id="appUpdateBanner"')&&html.includes('id="appUpdateNow"'));
  assert.doesNotMatch(app,/다음 실행부터 새 버전이 자동 적용/);
});
test('v0.20 MY FILE VOLUME card + shared click rows; practice layout fixes',()=>{
  const card=html.slice(html.indexOf('id="localVolumeCard"'),html.indexOf('<div class="backing-sync-control">'));
  for(const id of ['backingMuteToggle','backingVolumeMinus','backingVolume','backingVolumePlus','backingVolumeValue','localClickVolume','localClickVolumeMinus','localClickVolumePlus','localClickVolumeOut'])assert.ok(card.includes(`id="${id}"`),id);
  assert.ok(!html.includes('backing-master-volume'),'old lone music volume block removed');
  assert.match(back,/function localGainValue\(\)\{return s\.localMuted\?0:/);
  assert.equal((back.match(/localGainValue\(\)/g)||[]).length,4,'gain uses mute-aware value at all sites');
  assert.match(back,/range:'localClickVolume'/);assert.match(back,/range:'youtubeClickVolume'/);
  assert.ok(html.indexOf('id="youtubeLoopDrawer"')<html.indexOf('id="youtubePlayerWrap"'),'YouTube LOOP stays above the player (earlier user request)');
  assert.match(back,/d\.open=typeof y\.loopDrawerOpen==='boolean'\?y\.loopDrawerOpen:\(hasLoop\|\|/);
  assert.ok(!html.includes('<details class="youtube-loop-drawer" open>'));
  assert.ok(css.includes('/* SOURCE: fix-v020.css */'));
});
test('v0.21 click/drum/reference voices are disconnected when they end',()=>{
  assert.match(app,/function releaseWhenDone\(sources,nodes\)\{/);
  assert.equal((app.match(/releaseWhenDone\(/g)||[]).length,5,'definition + basic sample + synth click + drum + reference tone');
  const drum=app.slice(app.indexOf('function synthDrum('),app.indexOf('function rememberDrumSources('));
  assert.ok(drum.includes('nodes.push(hpF,lpF,g)')&&drum.includes('nodes.push(g)')&&drum.includes('releaseWhenDone(sources,nodes)'));
  assert.match(app,/for\(const src of sources\)src\.onended=done;/);
});
test('v0.21 visuals follow the heard click; Auto Tempo BPM shown on its bar',()=>{
  assert.match(app,/function audibleAudioTime\(\)\{/);assert.match(app,/getOutputTimestamp\(\)/);assert.match(app,/ctx\.outputLatency/);
  assert.match(app,/const visualNow=audibleAudioTime\(\)-\(state\.ui\.audioLatencyMs\|\|0\)\/1000;/);
  assert.match(app,/setBpm\(next,\{visualAt:time\+\(60\/clamp\(Math\.round\(next\),BPM_MIN,BPM_MAX\)\)\*\(4\/meter\.denominator\)\/count\}\)/);
  assert.match(app,/bpmVisualQueue\.push\(\{time:visualAt,bpm:next\}\)/);
  assert.match(app,/function stop\(\)\{bpmVisualQueue=\[\];/);
});
test('v0.21 tuner reference tone = exact-harmonic pluck, not a bare sine',()=>{
  const fn=app.slice(app.indexOf('function scheduleReferencePluck('),app.indexOf('function referenceToneIsLow('));
  assert.match(fn,/osc\.setPeriodicWave\(ctx\.createPeriodicWave\(real,imag\)\)/);
  assert.ok(!app.slice(app.indexOf('async function playReferenceTone('),app.indexOf('async function playReferenceTone(')+600).includes("o.type='sine'"));
  assert.match(app,/function referenceToneIsLow\(midi\)\{return midi<48\|\|/);
});
test('v0.22 only Basic/Wood/Digital/Clave remain; retired sounds migrate to Basic',()=>{
  const labels=app.slice(app.indexOf('const SOUND_LABELS = {'),app.indexOf('};',app.indexOf('const SOUND_LABELS = {')));
  for(const k of ['basic:','wood:','digital:','clave:'])assert.ok(labels.includes(k),k);
  for(const k of ['classic:','cowbell:','rim:','beep:'])assert.ok(!labels.includes(k),k);
  assert.match(app,/sound:'basic', volume/);
  assert.match(app,/merged\.sound=normalizeSound\(merged\.sound\);/);
  assert.match(app,/state=deepMerge\(defaults,\{\.\.\.snapshot,library\}\);state\.sound=normalizeSound\(state\.sound\);/);
  assert.match(app,/const sources=\[\];sound=normalizeSound\(sound\);/);
  assert.match(app,/wood:\{strong:1180,normal:880,weak:700\}/);
});
test('v0.22 long-press text selection is disabled outside inputs',()=>{
  assert.ok(css.includes('/* SOURCE: fix-v022.css */'));
  assert.match(css,/html,body,#app\{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none\}/);
  assert.match(css,/input,textarea,\[contenteditable="true"\][^{]*\{-webkit-user-select:text;user-select:text/);
});
test('v0.22 metronome: big controls, one-tap meter/subdivision, sheets with START, Meter Chain before Quick Setup',()=>{
  const tab=html.slice(html.indexOf('<section id="tabMetronome"'),html.indexOf('<section id="tabSound"'));
  for(const id of ['beatsMinus','beatsPlus','beatsFace','denominatorSeg','subdivisionSeg','tapTempo','openMeterChainSheet','openQuickSetupSheet','openStageMode','minusBpm','playButton','plusBpm'])assert.ok(tab.includes(`id="${id}"`),id);
  assert.equal((tab.match(/data-den="/g)||[]).length,4);assert.equal((tab.match(/data-sub="/g)||[]).length,6);
  assert.ok(tab.indexOf('id="openMeterChainSheet"')<tab.indexOf('id="openQuickSetupSheet"'));
  assert.ok(html.indexOf('id="meterChainSheet"')<html.indexOf('id="quickSetupSheet"'));
  const chainSheet=html.slice(html.indexOf('id="meterChainSheet"'),html.indexOf('id="quickSetupSheet"'));
  assert.ok(chainSheet.includes('id="meterChainToggle"')&&chainSheet.includes('data-m22-play'));
  const quick=html.slice(html.indexOf('id="quickSetupSheet"'),html.indexOf('<nav class="bottom-nav">'));
  for(const id of ['quickSoundSelect','liveChangeApply','toggleSimpleMode','focusModeButton','trainingToggle'])assert.ok(quick.includes(`id="${id}"`),id);
  assert.ok(quick.includes('data-m22-play'));
  assert.match(app,/\$\$\('\[data-m22-play\]'\)\.forEach\(b=>b\.onclick=\(\)=>playing\?stop\(\):start\(\)\);/);
});
test('v0.22 Stage mode: pulse + BPM/TAP/meter/denominator/subdivision controls',()=>{
  for(const id of ['stagePulseToggle','stageMinus','stagePlus','stageTap','stageBeatsMinus','stageBeatsPlus','stageDen','stageSub'])assert.ok(html.includes(`id="${id}"`),id);
  assert.match(app,/stagePulse:true/);assert.match(app,/function stagePulse\(\)\{/);assert.match(app,/function pulseBeat\(\)\{stagePulse\(\);/);
  assert.match(css,/\.stage-overlay\.pulse-accent\{animation:m22StageAccent/);
});
test('v0.23 sheet sections keep their height (advanced options no longer squeeze Quick Setup)',()=>{
  assert.match(css,/\.m22-sheet-body>\*\{flex:0 0 auto!important;min-height:auto!important;max-height:none!important\}/);
});
console.log(`v0.23 maintenance checks: ${passed}/${passed} PASS`);
