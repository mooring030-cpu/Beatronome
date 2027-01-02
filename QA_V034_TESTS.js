/** v0.34 maintenance tests: no hidden AI engine, music volume stays enabled. */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=__dirname;
const read=name=>fs.readFileSync(path.join(root,name),'utf8');
const html=read('index.html'),back=read('backing.js'),app=read('app.js'),sw=read('sw.js'),css=read('beatronome.bundle.css');
let passed=0;
function test(name,fn){fn();console.log('PASS',name);passed++;}
test('v0.34 version alignment',()=>{
  assert.match(app,/const APP_VERSION='0\.34'/);
  assert.match(sw,/const VERSION = '0\.34'/);
  assert.match(html,/v0\.34/);
  assert.match(html,/beatronome\.bundle\.css\?v=0\.34/);
});
test('AI feature and PC server removed from published source',()=>{
  for(const f of ['stem-separation.js','stem-worker.js','fix-v0173.css','AI_BACKEND/server.py','AI_BACKEND/start_windows.bat'])
    assert.ok(!fs.existsSync(path.join(root,f)),f);
  for(const t of ['stemStudio','stemGenerate','stem-worker','stem-separation','AI_BACKEND','stemEngineStatus','stemMixer']){
    for(const [n,s] of Object.entries({html,back,sw}))assert.ok(!s.includes(t),`${t} in ${n}`);
  }
  assert.ok(!/\.(?:stem-|youtube-stem-|stemStudio)/i.test(css));
});
test('v0.24 MY FILE removed from screen and code; its saved data is left untouched',()=>{
  for(const id of ['backingLocalPane','backingFile','backingMedia','backingVolume','localVolumeCard','backingSourceTabs','localClickVolume','localResync'])assert.ok(!html.includes(`id="${id}"`),id);
  assert.ok(!html.includes('pitch-shifter.js')&&!sw.includes('pitch-shifter.js')&&!fs.existsSync(path.join(root,'pitch-shifter.js')));
  for(const k of ['startLocalMedia','createMediaElementSource','objectUrl','decodeWave','localGainValue','createBeatPitchShift'])assert.ok(!back.includes(k),k);
  assert.match(back,/const STORE_KEY='beatronome-backing-v1'/);
  assert.match(back,/const defaults=\{recentFiles:\[\],fileProfiles:\{\},source:'local',speed:100,key:0,volume:90/);
  assert.match(back,/function save\(\)\{try\{localStorage\.setItem\(STORE_KEY,JSON\.stringify\(s\)\);/,'whole object saved: old MY FILE fields survive');
});
test('YouTube transport, loop, metronome controls survive',()=>{
  for(const id of ['youtubeUrl','youtubeLoad','youtubeClear','youtubePlayTogether','youtubeMetroStop','youtubeLoopStartSeconds','youtubeLoopEndSeconds','youtubeLoopApply','youtubeResync','youtubeBeatOneSet','youtubeBeatOneClear','youtubeSyncOffset'])
    assert.ok(html.includes(`id="${id}"`),id);
  assert.match(back,/parseLoopTime/);
});
test('PWA does not precache removed AI artifacts',()=>{
  assert.ok(!sw.includes('stem-separation.js')&&!sw.includes('stem-worker.js'));
  for(const f of ['app.js','backing.js','quality.js','manifest.webmanifest'])assert.ok(sw.includes(`'${f}'`),f);
});
test('v0.34 deploy root has no stale app copies or stray QA harnesses',()=>{
  // Regression for v0.17.10 repo drift: AI files, an old v0.12.4 app copy with its own
  // service worker, and superseded QA scripts were still published from the repo root.
  assert.ok(!fs.existsSync(path.join(root,'beatronome-v0124-work')),'beatronome-v0124-work');
  const rootFiles=fs.readdirSync(root);
  // Audio/persistence harnesses shipped in the official v0.17.10 release stay at root.
  const keep=new Set(['QA_V0174_INTERACTION.py','QA_V0174_REGRESSION.js','QA_V0174_TESTS.js',
    'QA_V0176_AUDIO_GUARD.js','QA_V0176_BROWSER.py','QA_V0176_BROWSER_AUDIO.py','QA_V0176_INTERACTION.js',
    'QA_V0176_REGRESSION.js','QA_V0176_TESTS.js','QA_V0178_AUDIO_SMOKE.py','QA_V0178_PERSISTENCE.py',
    'QA_V018_FIRST_CLICK_AUDIO.py','QA_V018_SW_CACHE.py','QA_V019_YT_VOLUME.py',
    'QA_V020_AUTO_UPDATE.py','QA_V021_GROOVE_NODES.py','QA_V021_TUNER_TONES.py','QA_V021_VISUAL_SYNC.py','QA_V022_LAYOUT.py','QA_V022_CLICK_SOUNDS.py','QA_V024_GROOVE_TIMING.py','QA_V024_YOUTUBE_BEAT1.py','QA_V025_TEMPO_AUDIT.py','QA_V026_SIMULATION.py','QA_V027_TUNER_FIT.py','QA_V028_FEATURE_AUDIT.py','QA_V029_CHORDS_BACKBEAT.py','QA_V030_IPHONE_FIT.py','QA_V031_ALL_SCREENS.py','QA_V032_EAR.py']);
  const strayQa=rootFiles.filter(f=>/^QA_V\d+_.*\.(?:js|py)$/.test(f)&&!f.startsWith('QA_V034_')&&!keep.has(f));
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
  assert.match(back,/getUpdateBlocker:\(\)=>\{/);assert.match(back,/return 'YouTube 재생 중'/);
  assert.ok(html.includes('id="appUpdateBanner"')&&html.includes('id="appUpdateNow"'));
  assert.doesNotMatch(app,/다음 실행부터 새 버전이 자동 적용/);
});
test('v0.20 click row + practice layout fixes (YouTube)',()=>{
  assert.match(back,/range:'youtubeClickVolume'/);assert.ok(!back.includes("range:'localClickVolume'"));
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
test('v0.24 YouTube "여기가 1박": beat grid from the marked time, realigned on play/seek/loop/speed/BPM',()=>{
  const fn=back.slice(back.indexOf('function alignToVideo(){'),back.indexOf('function scheduleAlign('));
  assert.match(fn,/beatVideo=beat\*rate/);assert.match(fn,/let k=Math\.ceil\(\(cur-T\)\/beatVideo-1e-6\),delay=\(T\+k\*beatVideo-cur\)\/rate\+offset;/);
  assert.match(fn,/metro\.alignBeatAt\(delay,idx\)/);
  assert.match(back,/s\.youtube\.beatOne=\{\.\.\.\(s\.youtube\.beatOne\|\|\{\}\),\[s\.youtube\.videoId\]:t\}/,'saved per video');
  assert.match(back,/cur>=s\.youtube\.loopB-\.08\)ytSeek\(s\.youtube\.loopA\);/,'loop wrap realigns');
  assert.match(back,/\$\('youtubePlay'\)\.textContent='Ⅱ PAUSE';scheduleAlign\(\);/);
  assert.match(back,/onPlaybackRateChange:\(\)=>\{if\(generation===ytLoadGeneration\)\{renderYoutubeRate\(\);scheduleAlign\(200\);\}\}/);
  assert.match(back,/document\.addEventListener\('beatronome:bpm-change',\(\)=>scheduleAlign\(120\)\);/);
  assert.match(app,/function alignBeatAt\(delaySec,beatIndex=0\)\{/);
});
test('v0.24 LOOP 적용 plays from the loop START immediately',()=>{
  const fn=back.slice(back.indexOf('function applyYoutubeLoopSeconds(){'),back.indexOf("$('youtubeLoopApply').onclick"));
  assert.match(fn,/s\.youtube\.loopOn=true;save\(\);renderYoutubeLoop\(\);\n\s*if\(s\.youtube\.metroTogether\)startYoutubeMetro\(\);[^\n]*\n\s*ytSeek\(a\);try\{ytPlayer\.playVideo\(\);\}catch\{\}/);
});
test('v0.24 Groove: 16th steps keep their length in every meter; swing toward triplets; metronome view',()=>{
  assert.match(app,/function drumStepsInBar\(barDuration\)\{const q=60\/state\.bpm;return Math\.max\(1,Math\.round\(barDuration\/\(q\/4\)\)\);\}/);
  assert.match(app,/function swingOffset\(step,amount\)\{const r=clamp\(amount\/75,0,1\),q=step%4;return q===2\?r\*2\/3:\(q===1\|\|q===3\)\?r\/3:0;\}/);
  assert.match(app,/const firstDrumStep=Math\.round\(\(boundary\.beat\|\|0\)\*drumStepsInBar\(beatDuration\)\);/);
  for(const id of ['grooveMetroCard','grooveBpmValue','grooveBpmMinus','grooveBpmPlus','grooveBeatsMinus','grooveBeatsPlus','grooveDenSeg','grooveMetroPlay','grooveHeroPlay','grooveTap'])assert.ok(html.includes(`id="${id}"`),id);
  const card=html.slice(html.indexOf('id="grooveMetroCard"'),html.indexOf('</section>',html.indexOf('id="grooveMetroCard"')));
  assert.ok(!card.includes('subdivision')&&!card.includes('Sound'),'tempo + meter only');
});
test('v0.24 tuner fits one screen; practice tools rows fixed',()=>{
  assert.ok(html.includes('id="tunerSettingsToggle"')&&html.includes('id="tunerAdvanced"'));
  assert.ok(css.includes('/* SOURCE: fix-v024.css */'));
  assert.match(css,/\.draft-item>\.drag-grip,\.practice-item>\.drag-grip\{flex:0 0 28px!important/);
});
test('v0.25 Auto Tempo moves one step toward the target only (110 with target 60 no longer drops to 60)',()=>{
  const fn=app.slice(app.indexOf('function nextAutoTempoBpm(){'),app.indexOf('function autoTempoWarning(){'));
  assert.match(fn,/return bpm<target\?Math\.min\(target,bpm\+step\):bpm;/);
  assert.match(fn,/if\(t\.tempoMode==='down'\)return bpm>target\?Math\.max\(target,bpm-step\):bpm;/);
  assert.equal((app.match(/nextAutoTempoBpm\(\)/g)||[]).length,3,'both scheduler paths share it');
  assert.ok(!app.includes('next=Math.min(t.targetBpm,state.bpm+Math.abs(t.tempoStep))'));
  assert.ok(html.includes('id="autoTempoWarning"'));assert.ok(css.includes('/* SOURCE: fix-v025.css */'));
});
test('v0.26 simulation fixes: normalized settings, Auto Tempo restarts from manual BPM, chain display after STOP, QA log hook',()=>{
  assert.match(app,/merged\.bpm=num\(merged\.bpm,120,BPM_MIN,BPM_MAX\);/);
  assert.match(app,/training\.tempoStep=num\(training\.tempoStep,5,1,20\);training\.everyBars=num\(training\.everyBars,4,1,16\);/);
  assert.match(app,/const beats=clamp\(Math\.round\(Number\(m\?\.beats\)\)\|\|4,1,16\);/);
  assert.match(app,/if\(playing\)\{sessionBaseBpm=next;const t=state\.training;tempoDir=/);
  assert.match(app,/if\(state\.meterChainEnabled\)selectedChainIndex=0;/);
  assert.match(app,/function qaLog\(entry\)\{const log=window\.__beatronomeQaLog;if\(Array\.isArray\(log\)/);
});
test('v0.27 tuner fits above the menu on phones; nav height follows the iPhone home-bar padding',()=>{
  assert.match(css,/#tabTuner\.tuner24 \.tuner-display\{flex:1 1 0!important;min-height:0!important;overflow:hidden!important;container-type:size;/);
  assert.match(css,/#tabTuner\.tuner24 \.tuner-note\{font-size:clamp\(34px,24cqh,170px\)!important\}/);
  assert.match(app,/new ResizeObserver\(setNavH\)\.observe\(nav,\{box:'border-box'\}\)/);
});
test('v0.28 audit fixes stay in place (behaviour is checked by QA_V028_FEATURE_AUDIT.py)',()=>{
  const line=name=>{const i=app.indexOf(`function ${name}(`);assert.ok(i>0,name);return app.slice(i,app.indexOf('\n',i));};
  for(const f of ['duplicateSelectedMeter','moveSelectedMeter','deleteSelectedMeter','changeSelectedRepeat'])assert.match(line(f),/\{stopForChainEdit\(\);/);
  assert.match(app,/state\.ui=ui;\{const own=state\.tuner\.tuning==='custom'/);
  assert.match(app,/routineRemainMs=Math\.max\(0,routineDeadlineWallAt-Date\.now\(\)\)/);
  assert.match(app,/if\(token!==tunerMicToken\)\{stream\.getTracks\(\)\.forEach\(t=>t\.stop\(\)\);return;\}/);
  assert.match(app,/flushPendingBpmSave\(\);checkpointPracticeLogs\(\);/);
  assert.match(app,/presets=cleanPresets\(presets\);/);
  assert.match(back,/let s=clean\(load\(\)\),/);
  assert.ok(!app.includes("['백킹트랙'"),'removed feature is not searchable');
});
test('v0.29 2·4 click, bar counter and chord practice are wired (behaviour: QA_V029_CHORDS_BACKBEAT.py)',()=>{
  assert.match(app,/pat=backbeat&&beat%2===0\?'mute':meter\.pattern\[beat\]/);
  assert.match(app,/if\(Number\.isInteger\(boundary\.bar\)\)barIndex=boundary\.bar;/);
  assert.equal((app.match(/barIndex>lastAutoTempoBar/g)||[]).length,2);
  assert.ok(html.includes('id="tabChords"')&&html.includes('./chords.js?v=0.34')&&sw.includes("'chords.js'"));
  assert.ok(html.indexOf('knowledge.js?')<html.indexOf('chords.js?'),'theory data loads first');
  assert.ok(css.includes('/* SOURCE: fix-v029.css */'));
});
test('v0.30 phone fit rules stay in place (behaviour: QA_V030_IPHONE_FIT.py)',()=>{
  assert.ok(css.includes(':where(button){padding:1px 6px}'),'iOS default button padding is reset');
  assert.match(css,/\.m22-main\{container-type:size;min-height:262px\}/);
  assert.match(app,/classList\.toggle\('viewport-short'/);
});
test('v0.31 bars reserve their height and messages do not block taps (behaviour: QA_V031_ALL_SCREENS.py)',()=>{
  assert.ok(css.includes('.toast{pointer-events:none!important}'));
  assert.ok(app.includes("setProperty('--bt-dock-h'")&&css.includes('var(--bt-dock-h)'));
  assert.ok(css.includes(':where(button){background:#1b2936'));
});
test('v0.32 ear training is wired and kept with the library (behaviour: QA_V032_EAR.py)',()=>{
  assert.ok(html.includes('id="tabEar"')&&html.includes('./ear.js?v=0.34')&&sw.includes("'ear.js'"));
  assert.ok(app.includes('ear:cleanEar(obj?.library?.ear)'));
  assert.ok(css.includes('/* SOURCE: fix-v032.css */'));
});
test('v0.33 bass: 24 frets and a 5-string choice (behaviour: QA_V032_EAR.py)',()=>{assert.ok(html.includes('data-ear-inst="bass5"')&&app.includes("['bass','bass5','guitar','piano']"));});
test('v0.34 YouTube buttons wait for a ready player (behaviour: QA_V034_FIXES.py)',()=>{assert.ok((back.match(/if\(!youtubeReady\(\)\)return;/g)||[]).length>=5);assert.ok(!/===YT\.PlayerState\.PLAYING\)startYoutubeMetro/.test(back));assert.ok(css.includes('/* SOURCE: fix-v034.css */'));});
console.log(`v0.34 maintenance checks: ${passed}/${passed} PASS`);
