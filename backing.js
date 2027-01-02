(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  if (!$('backingTrackCard')) return;
  const STORE_KEY='beatronome-backing-v1'; // Keep the existing storage key to preserve prior settings.
  const defaults={recentFiles:[],fileProfiles:{},source:'local',speed:100,key:0,volume:90,loopA:null,loopB:null,loopOn:false,trackBpm:120,metroTogether:false,localSyncOffsetMs:0,markers:{},youtube:{url:'',videoId:'',rate:1,loopA:null,loopB:null,loopOn:false,metroTogether:false,syncOffsetMs:0},trainer:{speedOn:false,speedStart:70,speedEnd:100,speedStep:5,speedLoops:2,keyOn:false,keyStart:0,keyStep:1,keyLoops:2}};
  const load=()=>{try{return {...defaults,...JSON.parse(localStorage.getItem(STORE_KEY)||'{}'),youtube:{...defaults.youtube,...(JSON.parse(localStorage.getItem(STORE_KEY)||'{}').youtube||{})},trainer:{...defaults.trainer,...(JSON.parse(localStorage.getItem(STORE_KEY)||'{}').trainer||{})}}}catch{return structuredClone(defaults)}};
  // v0.28: damaged saved data (null markers, text where a time is expected) must not stop the practice tab.
  function clean(d){
    const obj=x=>!!x&&typeof x==='object'&&!Array.isArray(x),markers={};
    for(const [k,v] of Object.entries(obj(d.markers)?d.markers:{}))if(Array.isArray(v))markers[k]=v.filter(m=>obj(m)&&Number.isFinite(Number(m.time))).map(m=>({...m,name:String(m.name||'Marker'),time:Number(m.time)}));
    d.markers=markers;const y=d.youtube;
    for(const k of ['loopA','loopB'])if(typeof y[k]!=='number'||!Number.isFinite(y[k]))y[k]=null;
    if(!Number.isFinite(Number(y.rate))||Number(y.rate)<=0)y.rate=1;y.rate=Number(y.rate);y.videoId=typeof y.videoId==='string'?y.videoId:'';y.url=typeof y.url==='string'?y.url:'';
    if(!Number.isFinite(Number(y.syncOffsetMs)))y.syncOffsetMs=0;
    return d;
  }
  // v0.24: MY FILE (local audio/video player) was removed at the user's request. The storage key and any
  // saved MY FILE fields (recentFiles, fileProfiles, speed, key, volume, loop, trainer) are kept untouched.
  let s=clean(load()), ytTrackKey=s.youtube?.videoId?`yt:${s.youtube.videoId}`:'', ytPlayer=null, ytTimer=null, ytMetroStarted=false, ytMetroStarting=null, ytLoadGeneration=0, ytMetroToken=0;
  function save(){try{localStorage.setItem(STORE_KEY,JSON.stringify(s));}catch(e){console.warn('Backing preferences not saved',e);}}
  const notify=m=>window.BeatronomeAPI?.notify?.(m);
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const fmt=t=>{t=Math.max(0,Number(t)||0);const h=Math.floor(t/3600),m=Math.floor((t%3600)/60),sec=Math.floor(t%60);return h?`${h}:${String(m).padStart(2,'0')}:${String(sec).padStart(2,'0')}`:`${m}:${String(sec).padStart(2,'0')}`};

  function markersFor(key){return key?(s.markers[key]||(s.markers[key]=[])):[]}
  function renderMarkers(){const key=ytTrackKey,box=$('youtubeMarkerList'),arr=markersFor(key);box.innerHTML='';if(!key){box.innerHTML='<span class="backing-empty">영상을 먼저 불러오세요.</span>';return;}if(!arr.length){box.innerHTML='<span class="backing-empty">저장된 마커가 없습니다.</span>';return;}arr.sort((a,b)=>a.time-b.time).forEach((m,i)=>{const b=document.createElement('button');b.className='backing-marker';b.innerHTML=`<b>${escapeHtml(m.name)}</b><span>${fmt(m.time)}</span><i>×</i>`;b.onclick=e=>{if(e.target.tagName==='I'){arr.splice(i,1);save();renderMarkers();return;}ytSeek(m.time);};box.appendChild(b);});}
  function escapeHtml(x){return String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[c]));}
  function addMarker(){const key=ytTrackKey,time=ytPlayer?.getCurrentTime?.()||0;if(!key){notify('영상을 먼저 불러오세요.');return;}if(!youtubeReady())return;const name=(prompt('마커 이름','Marker')||'').trim();if(!name)return;markersFor(key).push({name,time});save();renderMarkers();}

  // YouTube official IFrame API
  let ytApiPromise=null;
  function loadYouTubeApi(){
    if(window.YT?.Player)return Promise.resolve();
    if(ytApiPromise)return ytApiPromise;
    ytApiPromise=new Promise((resolve,reject)=>{
      let settled=false,poller=null,deadline=null;
      const previous=window.onYouTubeIframeAPIReady;
      const sc=document.createElement('script');sc.id='beatronome-youtube-iframe-api';
      const cleanup=()=>{clearInterval(poller);clearTimeout(deadline);};
      const complete=(ok,reason)=>{
        if(settled)return;settled=true;cleanup();
        if(ok){resolve();return;}
        sc.remove();if(window.onYouTubeIframeAPIReady===onReady)window.onYouTubeIframeAPIReady=previous;
        ytApiPromise=null;reject(new Error(reason||'YouTube API 연결 실패'));
      };
      const onReady=()=>{try{previous?.();}catch{}if(window.YT?.Player)complete(true);};
      window.onYouTubeIframeAPIReady=onReady;
      document.getElementById(sc.id)?.remove();
      sc.src='https://www.youtube.com/iframe_api';sc.async=true;
      sc.onerror=()=>complete(false,'YouTube API 네트워크 오류');
      document.head.appendChild(sc);
      poller=setInterval(()=>{if(window.YT?.Player)complete(true);},250);
      deadline=setTimeout(()=>complete(false,'YouTube API 응답 시간 초과'),12000);
    });
    return ytApiPromise;
  }
  function extractYouTubeId(url){try{const u=new URL(url.trim());if(u.hostname.includes('youtu.be'))return u.pathname.split('/').filter(Boolean)[0]||'';if(u.hostname.includes('youtube.com')){if(u.pathname.startsWith('/shorts/')||u.pathname.startsWith('/embed/'))return u.pathname.split('/')[2]||'';return u.searchParams.get('v')||'';}}catch{}return /^[\w-]{11}$/.test(url.trim())?url.trim():'';}
  function youtubeMetroStatus(message,warning=false){
    const el=$('youtubeMetroStatus');if(!el)return;
    el.textContent=message;el.classList.toggle('warning',warning);
    const running=!!window.BeatronomeAPI?.isPlaying?.();
    $('youtubeMetroStop')?.classList.toggle('metro-running',running);
    $('youtubePlayTogether')?.classList.toggle('metro-running',running && !!s.youtube.metroTogether);
  }
  function stopYoutubeMetro(){
    // Invalidate a pending asynchronous start so clearing/pausing a video cannot
    // turn its metronome back on after it has already been removed.
    ytMetroToken++;
    // Never stop a metronome the user had started independently.
    if(ytMetroStarted&&window.BeatronomeAPI?.isPlaying?.())window.BeatronomeAPI.stop();
    ytMetroStarted=false;
    ytMetroStarting=null;
    youtubeMetroStatus(s.youtube.metroTogether?'영상 + 메트로놈: 일시 정지':'메트로놈 함께 재생 OFF');
  }
  function startYoutubeMetro(){
    if(!s.youtube.metroTogether)return Promise.resolve(false);
    const metro=window.BeatronomeAPI;
    if(!metro?.start){youtubeMetroStatus('메트로놈 연결을 확인할 수 없습니다.',true);return Promise.resolve(false);}
    if(metro.isPlaying()){
      // It was already running before this video. We must not own/stop it.
      // YouTube can steal audio focus on some browsers; resume while this
      // combined button still has a user-activation token.
      const wasSuspended=metro.getDebugSnapshot?.().audioState==='suspended';
      if(wasSuspended){
        return Promise.resolve(metro.resumeAudio?.()).then(ok=>{
          youtubeMetroStatus(ok?'메트로놈 오디오 복구됨 · 영상과 박자를 확인하세요.':'오디오 포커스가 제한됩니다. 영상 + 메트로놈을 다시 눌러주세요.',!ok);
          return !!ok;
        }).catch(()=>{youtubeMetroStatus('오디오 포커스 복구가 차단되었습니다.',true);return false;});
      }
      youtubeMetroStatus('메트로놈 재생 중 · 영상의 첫 박과 수동으로 맞춰주세요.');
      return Promise.resolve(true);
    }
    if(ytMetroStarting)return ytMetroStarting;
    youtubeMetroStatus('메트로놈 오디오 시작 중…');
    // Call .start() synchronously inside this user gesture. Delaying it until
    // the asynchronous YouTube iframe PLAYING event prevents WebAudio from
    // being unlocked on iOS/Safari and other autoplay-restricted browsers.
    const token=++ytMetroToken;
    const promise=metro.start();
    const tracked=Promise.resolve(promise).then(()=>{
      if(token!==ytMetroToken||!s.youtube.metroTogether||!ytPlayer){
        // This request started with an unloaded/old video and was cancelled.
        if(metro.isPlaying()&&!ytMetroStarted)metro.stop();
        return false;
      }
      ytMetroStarted=metro.isPlaying();if(ytMetroStarted)scheduleAlign(250);
      if(ytMetroStarted)youtubeMetroStatus(beatOneAt()===null?'영상 + 메트로놈 재생 중 · “여기가 1박”을 누르면 영상 박자에 맞춥니다.':'영상 + 메트로놈 재생 중 · 1박 기준에 맞춤');
      else youtubeMetroStatus('오디오 시작이 차단되었습니다. “영상 + 메트로놈”을 다시 누르세요.',true);
      return ytMetroStarted;
    }).catch(err=>{
      console.warn('YouTube metronome start was blocked',err);
      ytMetroStarted=false;
      youtubeMetroStatus('브라우저가 소리를 차단했습니다. “영상 + 메트로놈”을 다시 누르세요.',true);
      return false;
    }).finally(()=>{if(ytMetroStarting===tracked)ytMetroStarting=null;});
    ytMetroStarting=tracked;
    return tracked;
  }
  // YT.Player replaces #youtubePlayer with an iframe. Re-create the target
  // before each load so "clear -> load" works even after destroy().
  function createYouTubeTarget(){
    const wrap=$('youtubePlayerWrap');
    wrap.querySelector('#youtubePlayer')?.remove();
    const target=document.createElement('div');target.id='youtubePlayer';
    wrap.prepend(target);
  }
  function syncYouTubeClearButton(){
    $('youtubeClear').disabled=!ytPlayer&&!s.youtube.videoId&&!$('youtubeUrl').value.trim();
  }
  function clearYouTube(){
    // Prevent late API/iframe events from reviving a cleared video.
    ++ytLoadGeneration;
    stopYoutubeMetro();
    clearInterval(ytTimer);ytTimer=null;
    clearTimeout(youtubeRateTimer);clearTimeout(youtubeRateStatusTimer);
    try{ytPlayer?.stopVideo?.();}catch{}
    try{ytPlayer?.destroy?.();}catch{}
    ytPlayer=null;
    createYouTubeTarget();
    s.youtube.url='';s.youtube.videoId='';
    s.youtube.loopA=null;s.youtube.loopB=null;s.youtube.loopOn=false;
    ytTrackKey='';
    $('youtubeUrl').value='';
    $('youtubePlaceholder').classList.remove('hidden');
    $('youtubeCurrentTime').textContent='00:00';
    $('youtubeDuration').textContent='00:00';
    $('youtubeSeek').value='0';
    $('youtubePlay').textContent='▶ PLAY';$('youtubeRetry').classList.add('hidden');
    renderYoutubeLoop();renderMarkers('youtube');renderYoutubeRate();
    youtubeMetroStatus('영상 초기화 완료 · 다른 링크를 입력해 주세요.');
    save();syncYouTubeClearButton();
  }
  async function loadYouTube(){
    if(!navigator.onLine){notify('YouTube는 인터넷 연결이 필요합니다.');return;}
    const id=extractYouTubeId($('youtubeUrl').value);
    if(!id){notify('올바른 YouTube 링크를 입력하세요.');return;}
    const generation=++ytLoadGeneration;
    // Do not apply an old video's A/B times to a newly loaded video.
    if(s.youtube.videoId!==id){s.youtube.loopA=null;s.youtube.loopB=null;s.youtube.loopOn=false;}
    s.youtube.url=$('youtubeUrl').value.trim();s.youtube.videoId=id;
    ytTrackKey=`yt:${id}`;save();renderYoutubeLoop();syncYouTubeClearButton();
    try{
      $('youtubeRetry').classList.add('hidden');
      await loadYouTubeApi();
      if(generation!==ytLoadGeneration)return; // cleared during pending API load
      stopYoutubeMetro();
      try{ytPlayer?.destroy?.();}catch{}
      ytPlayer=null;
      clearInterval(ytTimer);ytTimer=null;
      createYouTubeTarget();
      $('youtubePlaceholder').classList.add('hidden');
      ytPlayer=new YT.Player('youtubePlayer',{
        videoId:id,width:'100%',height:'100%',
        playerVars:{playsinline:1,rel:0,enablejsapi:1,origin:window.location.origin},
        events:{
          onReady:()=>{
            if(generation!==ytLoadGeneration)return;
            renderYoutubeLoop();renderMarkers('youtube');requestYoutubePlaybackRate();
            renderYoutubeRate();startYtTimer();
            applyYoutubeVolumeToPlayer();renderYoutubeVolume();
            youtubeMetroStatus('영상 준비됨 · 함께 재생 버튼을 누르면 두 소리를 시작합니다.');$('youtubeRetry').classList.add('hidden');
          },
          onPlaybackRateChange:()=>{if(generation===ytLoadGeneration){renderYoutubeRate();scheduleAlign(200);}},
          onError:e=>{if(generation===ytLoadGeneration){youtubeMetroStatus(`YouTube 영상 오류 (${e.data}). 영상 재생 가능 여부를 확인하세요.`,true);$('youtubeRetry').classList.remove('hidden');}},
          onStateChange:e=>{
            if(generation!==ytLoadGeneration)return;
            if(e.data===YT.PlayerState.PLAYING){
              $('youtubePlay').textContent='Ⅱ PAUSE';scheduleAlign();
              // Embedded iframe click is outside our user activation. Best
              // effort only; the combined button is the reliable path.
              if(s.youtube.metroTogether&&!window.BeatronomeAPI?.isPlaying?.())startYoutubeMetro();
              else if(s.youtube.metroTogether&&window.BeatronomeAPI?.isPlaying?.())youtubeMetroStatus(beatOneAt()===null?'영상 + 메트로놈 재생 중 · “여기가 1박”을 누르면 영상 박자에 맞춥니다.':'영상 + 메트로놈 재생 중 · 1박 기준에 맞춤');
            }else if(e.data===YT.PlayerState.PAUSED||e.data===YT.PlayerState.ENDED){
              $('youtubePlay').textContent='▶ PLAY';
              stopYoutubeMetro();
            }
          }
        }
      });
    }catch(err){
      if(generation!==ytLoadGeneration)return;
      console.warn('YouTube embed failed',err);
      youtubeMetroStatus(`YouTube 불러오기 실패: ${err.message||'네트워크 오류'} · 다시 시도하세요.`,true);$('youtubeRetry').classList.remove('hidden');
    }
  }
  function startYtTimer(){clearInterval(ytTimer);ytTimer=setInterval(()=>{if(!ytPlayer?.getCurrentTime)return;const cur=ytPlayer.getCurrentTime()||0,dur=ytPlayer.getDuration()||0;$('youtubeCurrentTime').textContent=fmt(cur);$('youtubeDuration').textContent=fmt(dur);$('youtubeSeek').value=dur?Math.round(cur/dur*1000):0;if(s.youtube.loopOn&&Number.isFinite(s.youtube.loopA)&&Number.isFinite(s.youtube.loopB)&&cur>=s.youtube.loopB-.08)ytSeek(s.youtube.loopA);pollYoutubeVolume();},120);}
  // YouTube IFrame API only promises video-specific available playback rates.
  // The 5% input is a *request*, not a guarantee that the iframe can play it.
  let youtubeRateTimer=null, youtubeRateStatusTimer=null;
  function normalizeYoutubePercent(value){
    const n=value===''?NaN:Number(value);
    if(!Number.isFinite(n))return 100;
    return clamp(Math.round(n/5)*5,25,200);
  }
  function youtubePlaybackRate(){
    if(!ytPlayer?.getPlaybackRate)return null;
    try{const rate=Number(ytPlayer.getPlaybackRate());return Number.isFinite(rate)&&rate>0?rate:null;}catch{return null;}
  }
  function renderYoutubeRate(){
    const requested=normalizeYoutubePercent(s.youtube.rate*100);
    $('youtubeSpeedRange').value=String(requested);
    $('youtubeSpeedNumber').value=String(requested);
    const status=$('youtubeSpeedStatus'),actual=youtubePlaybackRate();
    if(actual===null){status.textContent=`요청 ${requested}% · 영상 로드 후 적용`;status.classList.remove('rate-limited');return;}
    const applied=Math.round(actual*100);
    if(Math.abs(actual*100-requested)<.5){
      status.textContent=`실제 재생 ${applied}%`;
      status.classList.remove('rate-limited');
    }else{
      status.textContent=`요청 ${requested}% · 실제 재생 ${applied}% (YouTube 지원 속도 제한)`;
      status.classList.add('rate-limited');
    }
  }
  function requestYoutubePlaybackRate(){
    if(!ytPlayer?.setPlaybackRate)return;
    try{ytPlayer.setPlaybackRate(s.youtube.rate);}catch(e){console.warn('YouTube playback rate request',e);}
    clearTimeout(youtubeRateStatusTimer);
    // setPlaybackRate is asynchronous; read back what the player ACTUALLY used.
    youtubeRateStatusTimer=setTimeout(renderYoutubeRate,450);
  }
  function applyYoutubeRate(percent,delay=0){
    const normalized=normalizeYoutubePercent(percent);
    s.youtube.rate=normalized/100;
    save();renderYoutubeRate();
    clearTimeout(youtubeRateTimer);
    if(ytPlayer?.setPlaybackRate){
      if(delay>0)youtubeRateTimer=setTimeout(requestYoutubePlaybackRate,delay);
      else requestYoutubePlaybackRate();
    }
  }
  // Old saved values (0.5, 1.25, etc.) continue to work after upgrading.
  s.youtube.rate=normalizeYoutubePercent((Number(s.youtube.rate)||1)*100)/100;
  function syncOffsetValue(){return clamp(Math.round(Number(s.youtube.syncOffsetMs)||0),-500,500);}
  function applySyncControls(){$('youtubeSyncOffset').value=syncOffsetValue();$('youtubeSyncOffsetOut').textContent=`${syncOffsetValue()} ms`;renderBeatOne();}
  // v0.24 '여기가 1박': the user marks one moment of the video as beat 1. While video + metronome play,
  // every play / seek / loop jump / speed change re-places the clicks on that grid:
  //   video seconds per beat = (60/BPM)*(4/denominator) * playbackRate
  //   next beat k after the current video time t: T + k*beat, delay = (that - t)/rate (+ manual offset)
  function beatOneAt(){const v=s.youtube.beatOne?.[s.youtube.videoId];return Number.isFinite(v)?v:null;}
  function renderBeatOne(){
    const t=beatOneAt(),box=$('youtubeBeatOneStatus');if(!box)return;
    box.textContent=t===null?'영상에서 첫 박이 나오는 순간 “여기가 1박”을 누르세요.':`1박 기준 ${fmtPrecise(t)} · 재생·이동·LOOP 때 자동으로 맞춥니다`;
    $('youtubeBeatOneClear').disabled=t===null;$('youtubeBeatOneCard')?.classList.toggle('has-beat-one',t!==null);
  }
  const fmtPrecise=t=>`${fmt(t)}.${String(Math.floor((t%1)*100)).padStart(2,'0')}`;
  function youtubeRateNow(){return youtubePlaybackRate()||s.youtube.rate||1;}
  let alignTimer=null;
  function alignToVideo(){
    const metro=window.BeatronomeAPI,T=beatOneAt();
    if(T===null||!ytPlayer?.getCurrentTime||!metro?.isPlaying?.()||!metro.alignBeatAt)return false;
    if(ytPlayer.getPlayerState?.()!==window.YT?.PlayerState?.PLAYING)return false;
    const {beat,beats}=metro.getBeatSeconds(),rate=youtubeRateNow(),cur=Number(ytPlayer.getCurrentTime())||0,beatVideo=beat*rate,offset=syncOffsetValue()/1000;
    let k=Math.ceil((cur-T)/beatVideo-1e-6),delay=(T+k*beatVideo-cur)/rate+offset;
    if(delay<0){k++;delay+=beat;}
    const idx=((k%beats)+beats)%beats;
    return metro.alignBeatAt(delay,idx);
  }
  function scheduleAlign(ms=350){clearTimeout(alignTimer);if(beatOneAt()===null)return;alignTimer=setTimeout(alignToVideo,ms);}
  function ytSeek(t){if(!ytPlayer?.seekTo)return;ytPlayer.seekTo(Math.max(0,t),true);scheduleAlign();}
  function manualResync(){
    const metro=window.BeatronomeAPI;if(!metro)return;
    if(beatOneAt()!==null&&metro.isPlaying?.()){notify(alignToVideo()?'영상의 1박에 다시 맞췄습니다.':'영상과 메트로놈이 모두 재생 중일 때 맞출 수 있습니다.');return;}
    const offset=syncOffsetValue();
    Promise.resolve(metro.syncFirstBeat?.(offset)).then(ok=>notify(ok?`첫 박 정렬 ${offset} ms`:'메트로놈 재생을 확인하세요.'));
  }
  $('youtubeSyncOffset').oninput=e=>{s.youtube.syncOffsetMs=clamp(Number(e.target.value)||0,-500,500);save();applySyncControls();};
  $('youtubeSyncOffset').onchange=()=>scheduleAlign(50);
  $('youtubeResync').onclick=manualResync;
  $('youtubeTapSync').onclick=() => window.BeatronomeAPI?.tapTempo?.();
  $('youtubeBeatOneSet').onclick=()=>{
    if(!ytPlayer?.getCurrentTime||!s.youtube.videoId){notify('영상을 먼저 불러오세요.');return;}
    const t=Number(ytPlayer.getCurrentTime())||0;s.youtube.beatOne={...(s.youtube.beatOne||{}),[s.youtube.videoId]:t};save();renderBeatOne();
    notify(`1박 기준을 ${fmtPrecise(t)}로 저장했습니다.`);scheduleAlign(30);
  };
  $('youtubeBeatOneClear').onclick=()=>{if(s.youtube.beatOne)delete s.youtube.beatOne[s.youtube.videoId];save();renderBeatOne();notify('1박 기준을 지웠습니다.');};
  document.addEventListener('beatronome:bpm-change',()=>scheduleAlign(120));
  applySyncControls();
  $('youtubeSpeedMinus').addEventListener('click',()=>applyYoutubeRate(s.youtube.rate*100-5));
  $('youtubeSpeedPlus').addEventListener('click',()=>applyYoutubeRate(s.youtube.rate*100+5));
  $('youtubeSpeedRange').addEventListener('input',e=>applyYoutubeRate(e.target.value,140));
  $('youtubeSpeedRange').addEventListener('change',e=>applyYoutubeRate(e.target.value));
  $('youtubeSpeedNumber').addEventListener('change',e=>applyYoutubeRate(e.target.value));
  $('youtubeSpeedNumber').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();e.currentTarget.blur();}});
  renderYoutubeRate();
  // v0.19 YouTube VOLUME card. The embedded player's own volume bar is tiny,
  // hover-only on desktop and absent on phones. Large -/+ steps, a wide slider,
  // mute, and the metronome click level sit together so the two can be balanced.
  // iOS/iPadOS: WebKit does not let pages change media volume (hardware buttons
  // only), so only mute is offered for the video there; click volume still works.
  const ytVolumeIOS=/iPad|iPhone|iPod/.test(navigator.userAgent||'')||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  let ytVolumeLocalAt=0, ytVolumeDragging=false;
  function ytVolumeValue(){const v=Number(s.youtube.volume);return s.youtube.volume!==null&&s.youtube.volume!==undefined&&Number.isFinite(v)?clamp(Math.round(v),0,100):null;}
  function renderYoutubeVolume(){
    const v=ytVolumeValue(),shown=v===null?100:v,muted=!!s.youtube.muted;
    if(!ytVolumeDragging)$('youtubeVolume').value=String(shown);
    paintVolumeRange($('youtubeVolume'));
    $('youtubeVolumeOut').textContent=muted?'음소거':`${shown}%`;
    const m=$('youtubeVolumeMute');m.textContent=(muted||shown===0)?'🔇':'🔊';m.setAttribute('aria-pressed',String(muted));m.setAttribute('aria-label',muted?'영상 음소거 해제':'영상 음소거');
    $('youtubeVolumeCard').classList.toggle('yt-muted',muted);
    for(const id of ['youtubeVolume','youtubeVolumeMinus','youtubeVolumePlus'])$(id).disabled=ytVolumeIOS;
    $('youtubeVolumeNote').classList.toggle('hidden',!ytVolumeIOS);
    renderClickRows();
  }
  function paintVolumeRange(el){const min=Number(el.min)||0,max=Number(el.max)||100;el.style.setProperty('--pct',`${clamp((Number(el.value)-min)/(max-min||1),0,1)*100}%`);}
  function applyYoutubeVolumeToPlayer(){
    if(!ytPlayer?.setVolume)return;
    try{
      const v=ytVolumeValue();
      if(v!==null&&!ytVolumeIOS)ytPlayer.setVolume(v);
      if(s.youtube.muted===true)ytPlayer.mute();else if(s.youtube.muted===false)ytPlayer.unMute();
      ytVolumeLocalAt=Date.now();
    }catch(e){console.warn('YouTube volume',e);}
  }
  function setYoutubeVolume(v,persistNow=true){
    s.youtube.volume=clamp(Math.round(Number(v)||0),0,100);
    if(s.youtube.volume>0&&s.youtube.muted)s.youtube.muted=false; // raising the level un-mutes
    applyYoutubeVolumeToPlayer();if(persistNow)save();renderYoutubeVolume();
  }
  function toggleYoutubeMute(){
    s.youtube.muted=!s.youtube.muted;
    if(!s.youtube.muted&&ytVolumeValue()===0&&!ytVolumeIOS)s.youtube.volume=50;
    applyYoutubeVolumeToPlayer();save();renderYoutubeVolume();
  }
  // Reflect changes made with the player's own controls (polled from ytTimer).
  function pollYoutubeVolume(){
    if(!ytPlayer?.getVolume||ytVolumeDragging||Date.now()-ytVolumeLocalAt<1200)return;
    try{
      const pm=!!ytPlayer.isMuted?.(),pv=Math.round(Number(ytPlayer.getVolume()));
      let changed=false;
      if(pm!==!!s.youtube.muted){s.youtube.muted=pm;changed=true;}
      if(!ytVolumeIOS&&Number.isFinite(pv)&&pv!==ytVolumeValue()&&(ytVolumeValue()!==null||pv!==100)){s.youtube.volume=clamp(pv,0,100);changed=true;}
      if(changed){save();renderYoutubeVolume();}
    }catch{}
  }
  // Metronome click level rows (YouTube card + MY FILE card) share one source
  // of truth: BeatronomeAPI click volume, which is the Sound tab's volume.
  const clickRows=[{range:'youtubeClickVolume',out:'youtubeClickVolumeOut',minus:'youtubeClickVolumeMinus',plus:'youtubeClickVolumePlus',dragging:false}];
  function renderClickRows(){
    const c=Number(window.BeatronomeAPI?.getClickVolume?.());if(!Number.isFinite(c))return;
    for(const r of clickRows){const el=$(r.range);if(!el)continue;if(!r.dragging)el.value=String(c);$(r.out).textContent=`${c}%`;paintVolumeRange(el);}
  }
  function stepClickVolume(delta){const c=Number(window.BeatronomeAPI?.getClickVolume?.());if(Number.isFinite(c))window.BeatronomeAPI?.setClickVolume?.(c+delta);renderClickRows();}
  for(const r of clickRows){
    const el=$(r.range);if(!el)continue;
    el.addEventListener('input',e=>{r.dragging=true;paintVolumeRange(e.target);window.BeatronomeAPI?.setClickVolume?.(e.target.value);$(r.out).textContent=`${window.BeatronomeAPI?.getClickVolume?.()??e.target.value}%`;});
    el.addEventListener('change',()=>{r.dragging=false;renderClickRows();});
    for(const t of ['pointerup','pointercancel','blur'])el.addEventListener(t,()=>{r.dragging=false;});
    $(r.minus).addEventListener('click',()=>stepClickVolume(-5));$(r.plus).addEventListener('click',()=>stepClickVolume(5));
  }
  $('youtubeVolume').addEventListener('pointerdown',()=>{ytVolumeDragging=true;});
  $('youtubeVolume').addEventListener('input',e=>{ytVolumeDragging=true;paintVolumeRange(e.target);setYoutubeVolume(e.target.value,false);});
  $('youtubeVolume').addEventListener('change',e=>{ytVolumeDragging=false;setYoutubeVolume(e.target.value,true);});
  for(const t of ['pointerup','pointercancel','blur'])$('youtubeVolume').addEventListener(t,()=>{ytVolumeDragging=false;});
  $('youtubeVolumeMinus').addEventListener('click',()=>setYoutubeVolume((ytVolumeValue()??100)-5));
  $('youtubeVolumePlus').addEventListener('click',()=>setYoutubeVolume((ytVolumeValue()??100)+5));
  $('youtubeVolumeMute').addEventListener('click',toggleYoutubeMute);
  document.addEventListener('beatronome:click-volume',()=>renderClickRows());
  renderYoutubeVolume();
  // User-facing loop timing is mm:ss or hh:mm:ss, not fractional seconds.
  const formatLoopTime=value=>{
    const n=Math.max(0,Math.floor(Number(value)||0)),h=Math.floor(n/3600),m=Math.floor(n%3600/60),sec=n%60;
    return h?`${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:${String(sec).padStart(2,'0')}`:`${String(m).padStart(2,'0')}:${String(sec).padStart(2,'0')}`;
  };
  function parseLoopTime(value){
    const raw=String(value||'').trim();
    if(!/^\d{1,3}:\d{1,2}(?::\d{1,2})?$/.test(raw))return NaN;
    const items=raw.split(':').map(Number);
    if(items.slice(1).some(v=>v>=60))return NaN;
    return items.reduce((a,v)=>a*60+v,0);
  };
  function renderYoutubeLoop(){
    const y=s.youtube,ok=Number.isFinite(y.loopA)&&Number.isFinite(y.loopB)&&y.loopB>y.loopA+.05;
    $('youtubeLoopToggle').disabled=!ok;
    $('youtubeLoopToggle').textContent=y.loopOn&&ok?'LOOP ON':'LOOP OFF';
    $('youtubeLoopToggle').classList.toggle('active',y.loopOn&&ok);
    $('youtubeLoopToggle').setAttribute('aria-pressed',String(!!(y.loopOn&&ok)));
    $('youtubeLoopText').textContent=ok?`${formatLoopTime(y.loopA)} → ${formatLoopTime(y.loopB)}`:'구간 미설정';
    if(document.activeElement!==$('youtubeLoopStartSeconds'))$('youtubeLoopStartSeconds').value=Number.isFinite(y.loopA)?formatLoopTime(y.loopA):'';
    if(document.activeElement!==$('youtubeLoopEndSeconds'))$('youtubeLoopEndSeconds').value=Number.isFinite(y.loopB)?formatLoopTime(y.loopB):'';
    $('youtubeMetroTogether').checked=!!y.metroTogether;
    $('youtubeLoopFoldLabel').textContent=ok?`${formatLoopTime(y.loopA)}–${formatLoopTime(y.loopB)}`:'구간 반복 설정';
  }
  // v0.20: on phones the open LOOP editor separated PLAY from the metronome
  // controls. It now starts open only when a loop exists, or on wide (2-column)
  // layouts, unless the user opened/closed it before (remembered).
  (()=>{const d=$('youtubeLoopDrawer');if(!d)return;const y=s.youtube;
    const hasLoop=Number.isFinite(y.loopA)&&Number.isFinite(y.loopB)&&y.loopB>y.loopA;
    d.open=typeof y.loopDrawerOpen==='boolean'?y.loopDrawerOpen:(hasLoop||window.matchMedia?.('(min-width:660px)').matches===true);
    d.addEventListener('toggle',()=>{if(s.youtube.loopDrawerOpen!==d.open){s.youtube.loopDrawerOpen=d.open;save();}});
  })();
  function applyYoutubeLoopSeconds(){
    if(!ytPlayer){notify('영상을 먼저 불러온 후 구간을 설정하세요.');return false;}
    const rawA=$('youtubeLoopStartSeconds').value.trim(),rawB=$('youtubeLoopEndSeconds').value.trim();
    if(!rawA||!rawB){notify('START와 END를 00:00 형식으로 입력하세요.');return false;}
    const a=parseLoopTime(rawA),b=parseLoopTime(rawB),duration=Number(ytPlayer.getDuration?.())||0;
    if(!Number.isFinite(a)||!Number.isFinite(b)||a<0||b<=a+0.05){
      notify('00:00 형식으로 입력하고 END를 START보다 뒤로 설정하세요.');return false;
    }
    if(duration>0&&b>duration+0.05){
      notify(`종료 시간은 영상 길이 ${fmt(duration)}를 넘을 수 없습니다.`);return false;
    }
    s.youtube.loopA=a;
    s.youtube.loopB=b;
    // Applying the segment is a deliberate action: enable looping and play from START immediately (v0.24).
    s.youtube.loopOn=true;save();renderYoutubeLoop();
    if(s.youtube.metroTogether)startYoutubeMetro(); // inside the tap, before the cross-origin play call
    ytSeek(a);try{ytPlayer.playVideo();}catch{}
    notify(`Loop ${formatLoopTime(s.youtube.loopA)} → ${formatLoopTime(s.youtube.loopB)} · 시작 위치부터 재생`);
    return true;
  }
  $('youtubeLoopApply').onclick=applyYoutubeLoopSeconds;
  ['youtubeLoopStartSeconds','youtubeLoopEndSeconds'].forEach(id=>{
    $(id).addEventListener('keydown',e=>{
      if(e.key==='Enter'){e.preventDefault();applyYoutubeLoopSeconds();e.currentTarget.blur();}
    });
  });
  $('youtubeLoad').onclick=loadYouTube;
  $('youtubeRetry').onclick=loadYouTube;
  $('youtubeClear').onclick=clearYouTube;
  $('youtubeUrl').value=s.youtube.url||'';
  $('youtubeUrl').addEventListener('input',syncYouTubeClearButton);
  syncYouTubeClearButton();
  // v0.34: the player object exists before its functions do. Tapping in that second stopped with an error
  // (and “영상 + 메트로놈” started the click without the video).
  function youtubeReady(){
    if(typeof ytPlayer?.getPlayerState==='function'&&typeof ytPlayer.playVideo==='function')return true;
    notify(ytPlayer?'영상을 준비하고 있습니다. 잠시 후 다시 눌러주세요.':'YouTube 영상을 먼저 불러오세요.');return false;
  }
  $('youtubePlay').onclick=()=>{
    if(!youtubeReady())return;
    const isPlaying=ytPlayer.getPlayerState()===YT.PlayerState.PLAYING;
    if(isPlaying){ytPlayer.pauseVideo();stopYoutubeMetro();}
    else{
      if(s.youtube.metroTogether)startYoutubeMetro(); // must precede cross-origin playVideo()
      ytPlayer.playVideo();
    }
  };
  $('youtubePlayTogether').onclick=()=>{
    if(!youtubeReady())return;
    s.youtube.metroTogether=true;
    save();renderYoutubeLoop();
    startYoutubeMetro(); // must begin synchronously within the tap gesture
    ytPlayer.playVideo();
  };
  $('youtubeMetroStop').onclick=()=>{
    // Explicitly switch off clicking without pausing/restarting the video.
    s.youtube.metroTogether=false;save();
    stopYoutubeMetro();
    try{if(window.BeatronomeAPI?.isPlaying?.())window.BeatronomeAPI.stop();}
    catch(e){console.warn('YouTube metronome stop',e);}
    renderYoutubeLoop();
    youtubeMetroStatus('메트로놈 OFF · 영상은 계속 재생됩니다.');
  };
  $('youtubeBack5').onclick=()=>ytSeek((ytPlayer?.getCurrentTime?.()||0)-5);$('youtubeForward5').onclick=()=>ytSeek((ytPlayer?.getCurrentTime?.()||0)+5);$('youtubeSeek').oninput=e=>{const d=ytPlayer?.getDuration?.()||0;if(d)ytSeek(Number(e.target.value)/1000*d);};$('youtubeSetA').onclick=()=>{if(!youtubeReady())return;s.youtube.loopA=ytPlayer.getCurrentTime();if(Number.isFinite(s.youtube.loopB)&&s.youtube.loopB<=s.youtube.loopA)s.youtube.loopB=null;save();renderYoutubeLoop();};$('youtubeSetB').onclick=()=>{if(!youtubeReady())return;s.youtube.loopB=ytPlayer.getCurrentTime();if(!Number.isFinite(s.youtube.loopA))s.youtube.loopA=0;if(s.youtube.loopB<=s.youtube.loopA+.05){notify('END는 START보다 뒤여야 합니다.');s.youtube.loopB=null;}save();renderYoutubeLoop();};$('youtubeLoopToggle').onclick=()=>{s.youtube.loopOn=!s.youtube.loopOn;save();renderYoutubeLoop();};$('youtubeLoopClear').onclick=()=>{s.youtube.loopA=s.youtube.loopB=null;s.youtube.loopOn=false;save();renderYoutubeLoop();};$('youtubeMetroTogether').onchange=e=>{
    s.youtube.metroTogether=e.target.checked;save();
    if(!s.youtube.metroTogether)stopYoutubeMetro();
    else if(window.YT?.PlayerState&&ytPlayer?.getPlayerState?.()===window.YT.PlayerState.PLAYING)startYoutubeMetro();
    else youtubeMetroStatus('ON · “영상 + 메트로놈”을 누르면 두 소리를 시작합니다.');
  };$('youtubeAddMarker').onclick=addMarker;

  function validateBackup(data){
    if(!data||typeof data!=='object'||Array.isArray(data))return false;
    if(data.recentFiles!==undefined&&!Array.isArray(data.recentFiles))return false;
    if(data.fileProfiles!==undefined&&(typeof data.fileProfiles!=='object'||Array.isArray(data.fileProfiles)))return false;
    if(data.markers!==undefined&&(typeof data.markers!=='object'||Array.isArray(data.markers)))return false;
    if(data.youtube!==undefined&&(typeof data.youtube!=='object'||Array.isArray(data.youtube)))return false;
    return true;
  }
  window.BeatronomeBackingAPI={
    // v0.20: tells the auto-updater why a reload would interrupt the user.
    getUpdateBlocker:()=>{
      try{
        // (both sides are undefined before a player exists — compare only a real state)
        const yState=ytPlayer&&typeof ytPlayer.getPlayerState==='function'?ytPlayer.getPlayerState():null;
        if(yState!==null&&yState===window.YT?.PlayerState?.PLAYING)return 'YouTube 재생 중';
      }catch{}
      return '';
    },
    getBackupData:()=>JSON.parse(JSON.stringify(s)),
    validateBackup,
    restoreBackup:(data)=>{
      if(!validateBackup(data))throw new Error('잘못된 Backing 데이터');
      s=clean({...structuredClone(defaults),...JSON.parse(JSON.stringify(data)),
        youtube:{...defaults.youtube,...data.youtube},trainer:{...defaults.trainer,...data.trainer}});
      stopYoutubeMetro();clearInterval(ytTimer);ytTimer=null;
      try{ytPlayer?.destroy?.();}catch{}ytPlayer=null;createYouTubeTarget();
      // Preserve YouTube URL metadata, but loading requires a fresh explicit user action.
      $('youtubeUrl').value=s.youtube.url||'';
      ytTrackKey=s.youtube.videoId?`yt:${s.youtube.videoId}`:'';
      $('youtubePlaceholder').classList.remove('hidden');
      save();renderMarkers();renderYoutubeLoop();renderYoutubeRate();applySyncControls();syncYouTubeClearButton();
      return true;
    },
    // QA hooks (no network): exercise the beat-1 grid maths with a stub player.
    qaAlign:(player)=>{const saved=ytPlayer;ytPlayer=player;try{return alignToVideo();}finally{ytPlayer=saved;}},
    qaSetBeatOne:(videoId,t)=>{s.youtube.videoId=videoId;s.youtube.beatOne={...(s.youtube.beatOne||{}),[videoId]:t};renderBeatOne();}
  };
  // initialize
  renderYoutubeLoop();renderMarkers();syncYouTubeClearButton();
  window.addEventListener('beforeunload',()=>{stopYoutubeMetro();clearInterval(ytTimer);clearTimeout(youtubeRateTimer);clearTimeout(youtubeRateStatusTimer);});
})();
