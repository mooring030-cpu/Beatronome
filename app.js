(() => {
  'use strict';

  // Mobile scale is fixed by the viewport/CSS. Do not globally prevent touch events:
  // global preventDefault handlers can swallow taps on navigation and controls.

  const BPM_MIN = 30;
  const BPM_MAX = 300;
  const SETTINGS_KEY = 'beatronome-settings-v3';
  const OLD_SETTINGS_KEYS = ['beatronome-settings-v2', 'beatronome-settings-v1'];
  const PRESETS_KEY = 'beatronome-presets-v3';
  const OLD_PRESETS_KEYS = ['beatronome-presets-v2', 'beatronome-presets-v1'];
  const CLOUD_META_KEY = 'beatronome-cloud-v1';

  const SOUND_LABELS = {
    basic: 'Basic · Sample', wood: 'Wood Block', digital: 'Digital', clave: 'Clave'
  };
  // v0.22: Classic/Cowbell/Rim/Beep were retired. Old settings, presets and cloud data fall back to the recorded Basic kit.
  const normalizeSound=s=>Object.prototype.hasOwnProperty.call(SOUND_LABELS,s)?s:'basic';
  // Pitch per role (strong/normal/weak) so accent, main beat and subdivision are told apart by ear, not only by level.
  const CLICK_VOICES={
    wood:{strong:1180,normal:880,weak:700},
    clave:{strong:2960,normal:2500,weak:2100},
    digital:{strong:2093,normal:1568,weak:1175}
  };

  const SUBDIVISIONS = {
    1:{count:1,mask:[1],bank:1,label:'Quarter'},
    2:{count:2,mask:[1,1],bank:2,label:'8th'},
    3:{count:3,mask:[1,1,1],bank:3,label:'Triplet'},
    5:{count:3,mask:[1,0,1],bank:4,label:'Triplet 1·3'},
    4:{count:4,mask:[1,1,1,1],bank:5,label:'16th'},
    6:{count:4,mask:[1,0,0,1],bank:6,label:'16th 1·4'}
  };

  const TUNER_INSTRUMENTS = {
    electric:'일렉기타 · 6현', acoustic:'어쿠스틱기타 · 6현', bass4:'베이스 · 4현',
    bass5:'베이스 · 5현', bass6:'베이스 · 6현', chromatic:'Chromatic'
  };
  const TUNINGS = {
    electric:[
      ['standard','Standard',[40,45,50,55,59,64]],['half','½ Step Down',[39,44,49,54,58,63]],['whole','Whole Step Down',[38,43,48,53,57,62]],
      ['dropd','Drop D',[38,45,50,55,59,64]],['dropcs','Drop C#',[37,44,49,54,58,63]],['dropc','Drop C',[36,43,48,53,57,62]],['dropb','Drop B',[35,42,47,52,56,61]],
      ['dstd','D Standard',[38,43,48,53,57,62]],['csstd','C# Standard',[37,42,47,52,56,61]],['cstd','C Standard',[36,41,46,51,55,60]],
      ['openg','Open G',[38,43,50,55,59,62]],['opend','Open D',[38,45,50,54,57,62]],['opene','Open E',[40,47,52,56,59,64]],['dadgad','DADGAD',[38,45,50,55,57,62]]
    ],
    acoustic:[
      ['standard','Standard',[40,45,50,55,59,64]],['half','½ Step Down',[39,44,49,54,58,63]],['whole','Whole Step Down',[38,43,48,53,57,62]],
      ['dropd','Drop D',[38,45,50,55,59,64]],['dropc','Drop C',[36,43,48,53,57,62]],['dstd','D Standard',[38,43,48,53,57,62]],
      ['openg','Open G',[38,43,50,55,59,62]],['opend','Open D',[38,45,50,54,57,62]],['opene','Open E',[40,47,52,56,59,64]],['openc','Open C',[36,43,48,55,60,64]],['dadgad','DADGAD',[38,45,50,55,57,62]]
    ],
    bass4:[
      ['standard','Standard',[28,33,38,43]],['half','½ Step Down',[27,32,37,42]],['dstd','D Standard',[26,31,36,41]],['dropd','Drop D',[26,33,38,43]],['dropc','Drop C',[24,31,36,41]],['bead','BEAD',[23,28,33,38]]
    ],
    bass5:[
      ['standard','Standard B-E-A-D-G',[23,28,33,38,43]],['highc','High C E-A-D-G-C',[28,33,38,43,48]],['half','½ Step Down',[22,27,32,37,42]],['dropa','Drop A',[21,28,33,38,43]]
    ],
    bass6:[
      ['standard','Standard B-E-A-D-G-C',[23,28,33,38,43,48]],['half','½ Step Down',[22,27,32,37,42,47]],['dropa','Drop A',[21,28,33,38,43,48]],['lowfs','Low F# F#-B-E-A-D-G',[18,23,28,33,38,43]]
    ]
  };

  const DRUM_INSTRUMENTS = [
    ['kick','KICK'], ['snare','SNARE'], ['chh','CLOSED HH'], ['ohh','OPEN HH'],
    ['ride','RIDE'], ['rim','RIM'], ['clap','CLAP'], ['cowbell','COWBELL']
  ];

  const DRUM_KITS = {
    studio: 'Studio', vintage: 'Vintage', jazz: 'Jazz', funk: 'Funk',
    electronic: 'Electronic', brush: 'Brush', lofi: 'Lo-Fi'
  };

  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const $ = (id) => document.getElementById(id);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`);
  const empty16 = () => Array(16).fill(0);
  const steps = (...idx) => {
    const a = empty16();
    idx.flat().forEach(i => { if (i >= 0 && i < 16) a[i] = 1; });
    return a;
  };
  const load = (key, fallback) => {
    try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : fallback; }
    catch { return fallback; }
  };

  // v0.28: damaged entries (null, missing name/steps/songs) in saved, imported or synced data used to stop the app from starting.
  const isObj=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
  const finite=(v,def)=>v!==null&&v!==''&&Number.isFinite(Number(v))?Number(v):def;
  const cleanPresets=list=>(Array.isArray(list)?list:[]).filter(isObj).map((p,i)=>p.id&&typeof p.name==='string'&&p.name?p:{...p,id:p.id||uid(),name:String(p.name||`Preset ${i+1}`)});
  const cleanList=(list,items,label)=>(Array.isArray(list)?list:[]).filter(isObj).map((x,i)=>{
    const kept=(Array.isArray(x[items])?x[items]:[]).filter(e=>isObj(e)&&(items==='meters'||isObj(e.snapshot)))
      .map(e=>items==='songs'&&typeof e.name!=='string'?{...e,name:'Song'}:items==='steps'&&!(Number(e.durationMin)>0)?{...e,durationMin:1}:e);
    const same=x.id&&typeof x.name==='string'&&Array.isArray(x[items])&&kept.length===x[items].length&&kept.every((e,j)=>e===x[items][j]);
    return same?x:{...x,id:x.id||uid(),name:String(x.name||`${label} ${i+1}`),[items]:kept};
  });
  const cleanEar=e=>{
    const stats={},best={},src=isObj(e)?e:{};
    for(const [k,v] of Object.entries(isObj(src.stats)?src.stats:{}))if(/^[1-5]:[a-z0-9]{1,5}$/.test(k)&&Array.isArray(v)){const t=Math.max(0,Math.round(finite(v[1],0)));if(t)stats[k]=[clamp(Math.round(finite(v[0],0)),0,t),t];}
    for(let i=1;i<=5;i++){const n=Math.round(finite(isObj(src.best)?src.best[i]:0,0));if(n>0)best[i]=Math.min(10,n);}
    return {inst:['bass','bass5','guitar','piano'].includes(src.inst)?src.inst:'bass',level:clamp(Math.round(finite(src.level,2)),1,5),useRef:src.useRef!==false,stats,best};
  };
  const cleanChords=c=>({id:typeof c?.id==='string'&&c.id?c.id:'major251',key:clamp(Math.round(finite(c?.key,0)),0,11),move:[0,1,5,10].includes(Number(c?.move))?Number(c.move):0,tones:c?.tones!==false});
  const cleanItems=list=>(Array.isArray(list)?list:[]).filter(x=>isObj(x)&&x.id);

  const makePattern = beats => Array.from({length:beats},(_,i)=>i===0?'accent':'normal');
  const makeMeter = (beats=4, denominator=4, pattern, repeatBars=1) => ({
    id: uid(), beats, denominator, repeatBars: clamp(Number(repeatBars)||1,1,32),
    pattern: Array.isArray(pattern) ? pattern.slice(0,beats) : makePattern(beats)
  });
  const makeDrumInstrument = (pattern=empty16(), volume=.82) => ({ pattern: pattern.slice(0,16), muted:false, volume });
  const makeDefaultDrums = () => ({
    kick: makeDrumInstrument(steps(0,8), .9),
    snare: makeDrumInstrument(steps(4,12), .82),
    chh: makeDrumInstrument(steps(0,2,4,6,8,10,12,14), .56),
    ohh: makeDrumInstrument(empty16(), .5),
    ride: makeDrumInstrument(empty16(), .58),
    rim: makeDrumInstrument(empty16(), .62),
    clap: makeDrumInstrument(empty16(), .62),
    cowbell: makeDrumInstrument(empty16(), .58)
  });

  const GROOVE_PRESETS = [
    {genre:'Rock',name:'Basic Rock',bpm:110,kit:'studio',swing:0,p:{kick:[0,8],snare:[4,12],chh:[0,2,4,6,8,10,12,14]}},
    {genre:'Rock',name:'Hard Rock',bpm:128,kit:'studio',swing:0,p:{kick:[0,3,6,8,11,14],snare:[4,12],chh:[0,2,4,6,8,10,12,14],ohh:[14]}},
    {genre:'Rock',name:'Half Time',bpm:92,kit:'vintage',swing:0,p:{kick:[0,6,8,14],snare:[8],chh:[0,2,4,6,8,10,12,14]}},
    {genre:'Rock',name:'Shuffle Rock',bpm:118,kit:'vintage',swing:62,p:{kick:[0,6,8,14],snare:[4,12],chh:[0,2,4,6,8,10,12,14]}},

    {genre:'Jazz',name:'Swing',bpm:150,kit:'jazz',swing:66,p:{ride:[0,4,6,8,12,14],chh:[4,12],kick:[0,10],snare:[6,14]}},
    {genre:'Jazz',name:'Bebop',bpm:190,kit:'jazz',swing:60,p:{ride:[0,4,6,8,12,14],chh:[4,12],kick:[0,10],snare:[2,6,10,14]}},
    {genre:'Jazz',name:'Brush',bpm:105,kit:'brush',swing:58,p:{chh:[0,2,4,6,8,10,12,14],snare:[4,12],ride:[0,6,8,14]}},
    {genre:'Jazz',name:'Bossa Jazz',bpm:132,kit:'jazz',swing:0,p:{kick:[0,6,8,14],rim:[4,12],chh:[0,2,4,6,8,10,12,14],ride:[0,8]}},

    {genre:'Funk',name:'Basic Funk',bpm:102,kit:'funk',swing:8,p:{kick:[0,3,7,10],snare:[4,12],chh:[0,2,3,4,6,8,10,11,12,14],ohh:[7,15]}},
    {genre:'Funk',name:'16th Funk',bpm:108,kit:'funk',swing:10,p:{kick:[0,3,7,8,10,14],snare:[4,12],chh:[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15],ohh:[7,15]}},
    {genre:'Funk',name:'Syncopated',bpm:96,kit:'funk',swing:16,p:{kick:[0,3,6,10,13],snare:[4,11,12],chh:[0,2,4,5,7,8,10,12,14,15],rim:[9]}},

    {genre:'Blues',name:'Shuffle',bpm:88,kit:'vintage',swing:66,p:{kick:[0,8],snare:[4,12],chh:[0,2,4,6,8,10,12,14]}},
    {genre:'Blues',name:'Slow Blues',bpm:68,kit:'vintage',swing:64,p:{kick:[0,6,8],snare:[4,12],ride:[0,2,4,6,8,10,12,14]}},

    {genre:'Latin',name:'Bossa Nova',bpm:126,kit:'jazz',swing:0,p:{kick:[0,6,8,14],rim:[4,12],chh:[0,2,4,6,8,10,12,14],ride:[2,10]}},
    {genre:'Latin',name:'Samba',bpm:108,kit:'studio',swing:0,p:{kick:[0,3,6,8,11,14],snare:[4,7,12,15],chh:[0,2,4,6,8,10,12,14],cowbell:[0,3,6,9,12,15]}},
    {genre:'Latin',name:'Salsa',bpm:168,kit:'studio',swing:0,p:{kick:[0,10],rim:[4,7,12,15],cowbell:[0,3,6,8,11,14],chh:[2,6,10,14]}},

    {genre:'Pop',name:'Basic Pop',bpm:116,kit:'studio',swing:0,p:{kick:[0,8,10],snare:[4,12],chh:[0,2,4,6,8,10,12,14]}},
    {genre:'Pop',name:'Disco',bpm:124,kit:'electronic',swing:0,p:{kick:[0,4,8,12],snare:[4,12],clap:[4,12],chh:[0,2,4,6,8,10,12,14],ohh:[2,6,10,14]}},
    {genre:'Pop',name:'Ballad',bpm:76,kit:'studio',swing:0,p:{kick:[0,8],snare:[4,12],chh:[0,4,8,12]}},
    {genre:'Pop',name:'80s Pop',bpm:118,kit:'electronic',swing:0,p:{kick:[0,8,10],snare:[4,12],clap:[4,12],chh:[0,2,4,6,8,10,12,14]}},

    {genre:'R&B',name:'R&B Pocket',bpm:86,kit:'lofi',swing:14,p:{kick:[0,7,10],snare:[4,12],chh:[0,2,5,7,8,10,13,15],rim:[11]}},
    {genre:'R&B',name:'Neo Soul',bpm:78,kit:'lofi',swing:22,p:{kick:[0,3,7,10,14],snare:[4,12],chh:[0,2,5,7,8,11,13,15],rim:[9]}},
    {genre:'R&B',name:'Gospel',bpm:104,kit:'studio',swing:12,p:{kick:[0,3,6,8,11,14],snare:[4,12,15],chh:[0,2,4,6,8,10,12,14],clap:[4,12]}},
  ];

  const defaults = {
    bpm:120, beatsPerBar:4, denominator:4, subdivision:1, sound:'basic', volume:.82, outputBoost:1,
    pattern:makePattern(4), meterChainEnabled:false, meterChain:[],
    playbackMode:'both', clickBeats:'all', chords:{id:'major251',key:0,move:0,tones:true},
    groove:{
      genre:'Rock', genreEnabled:true, selectedName:'Basic Rock', kit:'studio', volume:.82, swing:0, humanize:0, dropout:0,
      instruments: makeDefaultDrums()
    },
    tuner:{instrument:'electric',tuning:'standard',referenceA:440,custom:{},displayMode:'normal',sensitivity:'normal',noiseGate:8},
    practice:{simpleMode:true,trainingExpanded:true,countInBars:0,flash:false,vibrate:false,resumeSession:null},
    ui:{bpmLocked:false,oneHand:false,stageTapPlay:false,stagePulse:true,interfaceSize:'normal',audioLatencyMs:0,lastTab:'metronome',theme:'jazz',performanceMode:false,changeApply:'now',quickActions:['training','tuner','presets']},
    library:{routines:[],setlists:[],meterChainPresets:[],knowledgeFavorites:[],knowledgeRecent:[],practiceLogs:{}},
    training:{
      randomMuteEnabled:false, randomMute:25, internalEnabled:false, soundBars:4, muteBars:2,
      autoTempoEnabled:false, tempoStep:5, everyBars:4, targetBpm:160, tempoMode:'up',
      timerEnabled:false, timerMinutes:10, gradualEnabled:false, gradualTarget:70, gradualSeconds:120
    }
  };

  function normalizePattern(pattern, beats){
    return Array.from({length:beats},(_,i)=>['accent','normal','mute'].includes(pattern?.[i])?pattern[i]:(i===0?'accent':'normal'));
  }
  function normalizeMeter(m){
    const beats=clamp(Math.round(Number(m?.beats))||4,1,16);
    const denominator=[2,4,8,16].includes(Number(m?.denominator))?Number(m.denominator):4;
    return {id:m?.id||uid(),beats,denominator,repeatBars:clamp(Math.round(Number(m?.repeatBars))||1,1,32),pattern:normalizePattern(m?.pattern,beats)};
  }
  function normalizeDrumInstrument(v, fallback){
    return {
      pattern:Array.from({length:16},(_,i)=>Array.isArray(v?.pattern)&&i<v.pattern.length?(v.pattern[i]?1:0):(fallback?.pattern?.[i]?1:0)),
      muted:!!v?.muted,
      volume:clamp(Number.isFinite(Number(v?.volume))?Number(v.volume):(fallback?.volume??.75),0,1)
    };
  }
  function deepMerge(base,obj){
    const merged={...base,...(obj||{}),training:{...base.training,...(obj?.training||{})},groove:{...base.groove,...(obj?.groove||{})},tuner:{...base.tuner,...(obj?.tuner||{}),custom:{...base.tuner.custom,...(obj?.tuner?.custom||{})}},practice:{...base.practice,...(obj?.practice||{})},ui:{...base.ui,...(obj?.ui||{})},library:{routines:cleanList(obj?.library?.routines,'steps','Routine'),setlists:cleanList(obj?.library?.setlists,'songs','Set List'),ear:cleanEar(obj?.library?.ear),chordCharts:(Array.isArray(obj?.library?.chordCharts)?obj.library.chordCharts:[]).filter(x=>isObj(x)&&x.id&&typeof x.text==='string').map(x=>typeof x.name==='string'&&x.name?x:{...x,name:'내 진행'}),meterChainPresets:cleanList(obj?.library?.meterChainPresets,'meters','Chain'),knowledgeFavorites:cleanItems(obj?.library?.knowledgeFavorites),knowledgeRecent:cleanItems(obj?.library?.knowledgeRecent),practiceLogs:isObj(obj?.library?.practiceLogs)?obj.library.practiceLogs:{}}};
    merged.beatsPerBar=clamp(Math.round(Number(merged.beatsPerBar))||4,1,16);
    merged.denominator=[2,4,8,16].includes(Number(merged.denominator))?Number(merged.denominator):4;
    merged.pattern=normalizePattern(obj?.pattern||base.pattern,merged.beatsPerBar);
    merged.meterChain=Array.isArray(obj?.meterChain)?obj.meterChain.map(normalizeMeter):[];
    merged.meterChainEnabled=!!obj?.meterChainEnabled;
    if(merged.meterChainEnabled&&!merged.meterChain.length) merged.meterChain=[normalizeMeter({beats:merged.beatsPerBar,denominator:merged.denominator,pattern:merged.pattern})];
    merged.playbackMode=['metro','drum','both'].includes(merged.playbackMode)?merged.playbackMode:'both';
    merged.outputBoost=clamp(finite(merged.outputBoost,base.outputBoost??1),.5,4);
    merged.groove.genreEnabled=merged.groove.genreEnabled!==false;
    if(!merged.groove.genreEnabled) merged.playbackMode='metro';
    merged.groove.volume=clamp(finite(merged.groove.volume,.82),0,1);
    if(typeof merged.groove.genre!=='string')merged.groove.genre=base.groove.genre;
    merged.groove.swing=clamp(Number(merged.groove.swing)||0,0,75);
    merged.groove.humanize=clamp(Number(merged.groove.humanize)||0,0,100);
    merged.groove.dropout=clamp(Number(merged.groove.dropout)||0,0,80);
    merged.groove.kit=DRUM_KITS[merged.groove.kit]?merged.groove.kit:'studio';
    merged.clickBeats=merged.clickBeats==='backbeat'?'backbeat':'all';
    merged.chords=cleanChords(obj?.chords);
    merged.subdivision=SUBDIVISIONS[Number(merged.subdivision)]?Number(merged.subdivision):1;
    merged.sound=normalizeSound(merged.sound);
    merged.tuner.instrument=TUNER_INSTRUMENTS[merged.tuner.instrument]?merged.tuner.instrument:'electric';
    merged.tuner.referenceA=clamp(Number(merged.tuner.referenceA)||440,430,450);
    merged.practice.simpleMode=merged.practice.simpleMode!==false;merged.practice.trainingExpanded=merged.practice.trainingExpanded!==false;merged.practice.countInBars=[0,1,2,4].includes(Number(merged.practice.countInBars))?Number(merged.practice.countInBars):0;merged.practice.flash=!!merged.practice.flash;merged.practice.vibrate=!!merged.practice.vibrate;merged.tuner.displayMode=['normal','strobe'].includes(merged.tuner.displayMode)?merged.tuner.displayMode:'normal';merged.tuner.sensitivity=['low','normal','high'].includes(merged.tuner.sensitivity)?merged.tuner.sensitivity:'normal';merged.tuner.noiseGate=clamp(Number(merged.tuner.noiseGate)||8,1,30);merged.ui.bpmLocked=!!merged.ui.bpmLocked;merged.ui.oneHand=!!merged.ui.oneHand;merged.ui.stageTapPlay=!!merged.ui.stageTapPlay;merged.ui.interfaceSize=['compact','normal','large'].includes(merged.ui.interfaceSize)?merged.ui.interfaceSize:'normal';merged.ui.audioLatencyMs=clamp(Number(merged.ui.audioLatencyMs)||0,-250,250);merged.ui.lastTab=String(merged.ui.lastTab||'metronome');merged.ui.theme=['jazz','studio'].includes(merged.ui.theme)?merged.ui.theme:'jazz';merged.ui.performanceMode=!!merged.ui.performanceMode;merged.ui.changeApply=['now','nextBeat','nextBar'].includes(merged.ui.changeApply)?merged.ui.changeApply:'now';const qaAllowed=['training','timer','randomMute','tuner','presets','stage','countIn','groove','knowledge','sound','practice'];merged.ui.quickActions=Array.isArray(merged.ui.quickActions)?merged.ui.quickActions.filter(x=>qaAllowed.includes(x)).slice(0,3):['training','tuner','presets'];while(merged.ui.quickActions.length<3)merged.ui.quickActions.push(['training','tuner','presets'][merged.ui.quickActions.length]);
    // A collapsed training pane must never leave an invisible Internal Clock running.
    // Normalize old saved states, imported presets and cloud-synced settings alike.
    const training=merged.training;
    for(const key of ['randomMuteEnabled','internalEnabled','autoTempoEnabled','timerEnabled','gradualEnabled'])training[key]=training[key]===true;
    // v0.25: every numeric/enum training value is validated here too, so presets, set lists, routines,
    // backups and cloud data can never feed NaN/0/out-of-range values into the scheduler.
    const num=(v,def,lo,hi)=>{const n=Math.round(Number(v));return clamp(Number.isFinite(n)?n:def,lo,hi);};
    training.tempoStep=num(training.tempoStep,5,1,20);training.everyBars=num(training.everyBars,4,1,16);training.targetBpm=num(training.targetBpm,160,BPM_MIN,BPM_MAX);
    training.tempoMode=['up','down','pyramid'].includes(training.tempoMode)?training.tempoMode:'up';
    training.randomMute=num(training.randomMute,25,0,90);training.gradualTarget=num(training.gradualTarget,70,10,100);training.gradualSeconds=num(training.gradualSeconds,120,10,3600);training.timerMinutes=num(training.timerMinutes,10,1,180);
    merged.bpm=num(merged.bpm,120,BPM_MIN,BPM_MAX);merged.volume=clamp(finite(merged.volume,.8),0,1);
    merged.ui.changeApply=['now','nextBeat','nextBar'].includes(merged.ui.changeApply)?merged.ui.changeApply:'now';
    training.soundBars=clamp(Math.round(Number(training.soundBars)||4),1,16);
    training.muteBars=clamp(Math.round(Number(training.muteBars)||2),1,16);
    if(merged.practice.simpleMode||!merged.practice.trainingExpanded)training.internalEnabled=false;
    const fallback=makeDefaultDrums();
    const source=merged.groove.instruments||{};
    merged.groove.instruments={};
    DRUM_INSTRUMENTS.forEach(([key])=>merged.groove.instruments[key]=normalizeDrumInstrument(source[key],fallback[key]));
    return merged;
  }

  let saved={};
  if(localStorage.getItem(SETTINGS_KEY)) saved=load(SETTINGS_KEY,{});
  else { for(const k of OLD_SETTINGS_KEYS){ if(localStorage.getItem(k)){saved=load(k,{});break;} } }
  let state=deepMerge(defaults,saved);
  // Repair legacy persisted states once so next launches and cloud snapshots agree.
  if(saved?.training?.internalEnabled===true&&state.training.internalEnabled===false){
    try{localStorage.setItem(SETTINGS_KEY,JSON.stringify(state));}catch(e){console.warn('Legacy setting repair deferred',e);}
  }
  let presets=[];
  if(localStorage.getItem(PRESETS_KEY)) presets=load(PRESETS_KEY,[]);
  else { for(const k of OLD_PRESETS_KEYS){ if(localStorage.getItem(k)){presets=load(k,[]);break;} } }
  presets=cleanPresets(presets);

  let cloudMeta=load(CLOUD_META_KEY,{session:null,lastSyncedAt:0,lastRemoteUpdatedAt:0,localChangedAt:0,dirty:false,autoSync:true});
  if(!isObj(cloudMeta))cloudMeta={session:null,lastSyncedAt:0,lastRemoteUpdatedAt:0,localChangedAt:0,dirty:false,autoSync:true};
  let cloudSyncTimer=null,cloudBusy=false,cloudApplyingRemote=false,cloudLastError='',localRevision=0;

  let playing=false,currentBeat=-1,currentDrumStep=-1,elapsed=0,trainingExpanded=state.practice.trainingExpanded,selectedChainIndex=0;
  let playbackChainIndex=0,playbackChainBarCount=0,visualChainIndex=-1,visualChainBarCount=0;
  let audioCtx=null,master=null,limiter=null,noiseCache=null,scheduler=null,nextNoteTime=0,stepIndex=0,barIndex=0,lastAutoTempoBar=0,startTime=0,sessionBaseBpm=state.bpm,tempoDir=1;
  let scheduledMetroSources=[],scheduledDrumSources=[];
  // v0.16.7: audio-thread heartbeat + worker fallback + adaptive future buffering.
  let clockWorker=null,clockWorkletNode=null,clockWorkletLoading=null,clockWorkletGain=null;
  let startPending=null,scheduleBusy=false,clockDriver='timeout';
  let startAttemptId=0,audioRecoveryCount=0,audioRecoveryNeeded=false;
  const isIOSDevice=()=>/iPad|iPhone|iPod/.test(navigator.userAgent||'') || (navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  // v0.16.7 timing telemetry: reports Web Audio scheduling intervals only.
  // This cannot measure physical speaker/Bluetooth latency.
  let clockLast=null,clockChecks=0,clockErrorSum=0,clockErrorMax=0,clockRecoveries=0;
  function trackScheduledClock(time,interval){
    if(clockLast){
      const error=(time-clockLast.time)-clockLast.interval;
      if(Math.abs(error)<1){clockChecks++;clockErrorSum+=Math.abs(error);clockErrorMax=Math.max(clockErrorMax,Math.abs(error));}
    }
    clockLast={time,interval};
  }
  function getTimingStats(){return {samples:clockChecks,meanIntervalErrorMs:clockChecks?Math.round(clockErrorSum/clockChecks*1000*100)/100:0,maxIntervalErrorMs:Math.round(clockErrorMax*1000*100)/100,recoveries:clockRecoveries,driver:clockDriver,hidden:document.hidden,scope:'Web Audio scheduled timestamps; hardware and OS background playback are not guaranteed'};}

  let wakeLock=null,visualQueue=[],drumVisualQueue=[],normalizeNextMainClick=false,rafId=null,tapTimes=[],toastTimer=null,drag=null,bpmPersistTimer=null;
  let selectedGenre=state.groove.genre||'Rock';
  let basicBuffers={},basicLoading=null,miniMuted=false;
  let tunerStream=null,tunerSource=null,tunerAnalyser=null,tunerRaf=null,tunerActiveString=-1;
  let countInEndTime=0,routineDraft=[],setlistDraft=[],activePractice=null,routineDeadline=0,routineDeadlineWallAt=0,routineRemainMs=null,practiceTimerEndsAt=0,deadlineWatchdog=null,deadlineBusy=false,focusMode=false,stageMode=false;
  let undoState=null,undoTimer=null,setlistEditingId=null,draggedDraftIndex=-1,practiceLogStart=0,practiceLogMode='metronome',tunerLogStart=0,onboardingIndex=0;

  function persist(){try{localStorage.setItem(SETTINGS_KEY,JSON.stringify(state));}catch(e){console.warn('Settings not saved',e);notify('기기 저장공간을 확인해주세요.');}if(!cloudApplyingRemote)cloudMarkLocalChange();}
  function persistPresets(){try{localStorage.setItem(PRESETS_KEY,JSON.stringify(presets));}catch(e){console.warn('Presets not saved',e);notify('프리셋 저장공간을 확인해주세요.');}if(!cloudApplyingRemote)cloudMarkLocalChange();}
  function persistCloudMeta(){try{localStorage.setItem(CLOUD_META_KEY,JSON.stringify(cloudMeta));}catch(e){console.warn('Cloud sync state not saved',e);}}
  function cloudConfig(){const c=window.BEATRONOME_SUPABASE||{};return{url:String(c.url||'').replace(/\/$/,''),key:String(c.anonKey||'')}}
  function cloudConfigured(){const c=cloudConfig();return /^https:\/\//.test(c.url)&&!!c.key;}
  function cloudSessionValid(){return !!cloudMeta.session?.access_token&&!!cloudMeta.session?.user?.id;}
  // v0.16.6: non-destructive cloud merge and local recovery snapshots. No credentials in backups.
  const CLOUD_SAFETY_KEY='beatronome-cloud-recovery-v1';
  function cloudSafetyBackup(reason){
    try{
      const all=load(CLOUD_SAFETY_KEY,[]);
      all.unshift({time:Date.now(),reason,settings:JSON.parse(JSON.stringify(state)),presets:JSON.parse(JSON.stringify(presets))});
      localStorage.setItem(CLOUD_SAFETY_KEY,JSON.stringify(all.slice(0,5)));
    }catch(e){console.warn('Recovery snapshot unavailable',e);}
  }
  function presetStamp(p){return Number(p?.updatedAt||p?.savedAt)||0;}
  function mergeCloudPresets(local,remote,localDeleted={},remoteDeleted={}){
    const tombstones={...remoteDeleted};
    for(const [id,at] of Object.entries(localDeleted||{}))tombstones[id]=Math.max(Number(at)||0,Number(tombstones[id])||0);
    const byId=new Map();
    for(const item of [...(Array.isArray(remote)?remote:[]),...(Array.isArray(local)?local:[])]){
      if(!item||typeof item!=='object')continue;
      const key=String(item.id||'');if(!key)continue;
      const current=byId.get(key);
      if(!current||presetStamp(item)>=presetStamp(current))byId.set(key,item);
    }
    const merged=Array.from(byId.values()).filter(item=>(Number(tombstones[item.id])||0)<presetStamp(item));
    merged.sort((a,b)=>presetStamp(b)-presetStamp(a));
    return {presets:merged,tombstones};
  }
  function cloudSaveMerged(remote,chooseLocalSettings){
    const before=JSON.stringify({state,presets}),boundary=chooseLocalSettings?null:liveChangeBoundary();
    cloudSafetyBackup('클라우드 데이터 병합 전 자동 백업');
    const remoteSettings=remote?.settings||{};
    const merged=mergeCloudPresets(presets,remote?.presets,state.cloudDeletedPresetIds,remoteSettings.cloudDeletedPresetIds);
    // v0.18: a storage exception here used to leave cloudApplyingRemote=true
    // forever, so later edits were silently never marked for sync.
    cloudApplyingRemote=true;
    try{
      state=deepMerge(defaults,chooseLocalSettings?state:remoteSettings);
      trainingExpanded=state.practice.trainingExpanded;
      state.cloudDeletedPresetIds=merged.tombstones;
      presets=cleanPresets(merged.presets);
      localStorage.setItem(SETTINGS_KEY,JSON.stringify(state));
      localStorage.setItem(PRESETS_KEY,JSON.stringify(presets));
    }finally{cloudApplyingRemote=false;}
    if(before!==JSON.stringify({state,presets})){selectedChainIndex=0;selectedGenre=state.groove.genre||'Rock';ensureNormalPattern();if(state.meterChainEnabled)ensureChain();renderAll();if(boundary)rescheduleLiveRhythm(boundary,{normalizeFirstClick:true});}
    return before!==JSON.stringify({state,presets});
  }
  function cloudSafetyBackupRemote(remote,reason){
    if(!remote?.settings)return;
    try{
      const all=load(CLOUD_SAFETY_KEY,[]);
      all.unshift({time:Date.now(),reason,settings:JSON.parse(JSON.stringify(remote.settings)),presets:JSON.parse(JSON.stringify(remote.presets||[]))});
      localStorage.setItem(CLOUD_SAFETY_KEY,JSON.stringify(all.slice(0,5)));
    }catch(e){console.warn('Remote conflict backup unavailable',e);}
  }
  function cloudDeletePreset(id){
    if(!id)return;
    state.cloudDeletedPresetIds=state.cloudDeletedPresetIds||{};
    state.cloudDeletedPresetIds[id]=Date.now();
    // Keep tombstones persisted alongside presets even without a connection.
    persist();
  }
  function exportLatestCloudSafetyBackup(){
    const snapshots=load(CLOUD_SAFETY_KEY,[]),item=snapshots.find(x=>x.reason?.includes('동시 편집'))||snapshots[0];
    if(!item){notify('현재 저장된 동기화 복구 지점이 없습니다.');return;}
    const data={app:'Beatronome',schema:2,version:APP_VERSION,exportedAt:new Date(item.time||Date.now()).toISOString(),
      settings:item.settings,presets:item.presets||[],recoveryReason:item.reason,excludes:['cloud login tokens','media binaries']};
    const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),a=document.createElement('a');
    a.href=URL.createObjectURL(blob);a.download=`Beatronome_Cloud_Recovery_${Date.now()}.json`;a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),1000);notify('동기화 복구 백업을 내보냈습니다. 가져오기에서 선택 복원이 가능합니다.');
  }
  function restoreLatestCloudBackup(){
    const item=load(CLOUD_SAFETY_KEY,[])[0];if(!item)return false;
    if(!confirm('이 기기에 남은 최신 동기화 전 백업을 복원할까요? 현재 설정은 별도로 백업됩니다.'))return false;
    cloudSafetyBackup('백업 복원 직전');
    cloudApplyingRemote=true;
    try{state=deepMerge(defaults,item.settings);trainingExpanded=state.practice.trainingExpanded;presets=cleanPresets(item.presets);
      localStorage.setItem(SETTINGS_KEY,JSON.stringify(state));localStorage.setItem(PRESETS_KEY,JSON.stringify(presets));
    }catch(e){console.warn('Recovery restore not saved',e);notify('기기 저장공간을 확인해주세요.');}
    finally{cloudApplyingRemote=false;}
    cloudMarkLocalChange();renderAll();return true;
  }
  function cloudMarkLocalChange(){localRevision++;cloudMeta.localChangedAt=Date.now();cloudMeta.dirty=true;persistCloudMeta();renderCloudUi();if(cloudMeta.autoSync)scheduleCloudSync();}
  function scheduleCloudSync(delay=1600){clearTimeout(cloudSyncTimer);if(!cloudSessionValid()||!navigator.onLine||!cloudMeta.autoSync)return;cloudSyncTimer=setTimeout(()=>syncCloud(false).catch(()=>{}),delay);}
  function cloudSetSession(session){if(session?.access_token){const expiresIn=Number(session.expires_in)||3600;cloudMeta.session={access_token:session.access_token,refresh_token:session.refresh_token||cloudMeta.session?.refresh_token||'',expires_at:Date.now()+expiresIn*1000,user:session.user||cloudMeta.session?.user||null};}else cloudMeta.session=null;persistCloudMeta();renderCloudUi();}
  async function cloudRaw(path,{method='GET',body,token,headers={}}={}){const c=cloudConfig();const res=await fetch(c.url+path,{method,headers:{apikey:c.key,'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`}:{}) ,...headers},body:body===undefined?undefined:JSON.stringify(body)});let data=null;const text=await res.text();if(text){try{data=JSON.parse(text)}catch{data=text}}if(!res.ok){const err=new Error(data?.msg||data?.message||data?.error_description||data?.hint||`Cloud error ${res.status}`);err.status=res.status;err.data=data;throw err;}return data;}
  async function refreshCloudSession(){const rt=cloudMeta.session?.refresh_token;if(!rt)return false;try{const data=await cloudRaw('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:{refresh_token:rt}});cloudSetSession(data);return true;}catch(e){cloudSetSession(null);cloudLastError='세션이 만료되었습니다. 다시 로그인해주세요.';return false;}}
  async function ensureCloudSession(){if(!cloudSessionValid())return false;if((cloudMeta.session.expires_at||0)>Date.now()+60000)return true;return refreshCloudSession();}
  async function cloudApi(path,opts={}){if(!await ensureCloudSession())throw new Error('로그인이 필요합니다.');try{return await cloudRaw(path,{...opts,token:cloudMeta.session.access_token});}catch(e){if(e.status===401&&await refreshCloudSession())return cloudRaw(path,{...opts,token:cloudMeta.session.access_token});throw e;}}
  function cloudFriendlyError(e){const txt=String(e?.message||'동기화 오류');if(e?.status===404||/relation|schema cache|beatronome_sync|PGRST205/i.test(JSON.stringify(e?.data||{})+txt))return 'SETUP_REQUIRED';if(/Invalid login credentials/i.test(txt))return '이메일 또는 비밀번호를 확인해주세요.';if(/Email not confirmed/i.test(txt))return '이메일 인증 후 로그인해주세요.';if(/already registered/i.test(txt))return '이미 가입된 이메일입니다. 로그인해주세요.';return txt;}
  async function cloudSignIn(){if(!cloudConfigured()){notify('Cloud 설정이 없습니다.');return;}const email=$('cloudEmail').value.trim(),password=$('cloudPassword').value;if(!email||!password){notify('이메일과 비밀번호를 입력해주세요.');return;}cloudBusy=true;renderCloudUi();try{const data=await cloudRaw('/auth/v1/token?grant_type=password',{method:'POST',body:{email,password}});cloudSetSession(data);cloudMeta.lastSyncedAt=0;cloudMeta.lastRemoteUpdatedAt=0;persistCloudMeta();cloudBusy=false;await syncCloud(true);notify(cloudLastError==='SETUP_REQUIRED'?'로그인됨 · Cloud 테이블 설정이 필요합니다.':'Cloud Sync에 로그인했습니다.');}catch(e){cloudLastError=cloudFriendlyError(e);notify(cloudLastError==='SETUP_REQUIRED'?'Cloud 테이블 설정이 필요합니다.':cloudLastError);}finally{cloudBusy=false;renderCloudUi();}}
  async function cloudSignUp(){if(!cloudConfigured()){notify('Cloud 설정이 없습니다.');return;}const email=$('cloudEmail').value.trim(),password=$('cloudPassword').value;if(!email||password.length<6){notify('이메일과 6자 이상 비밀번호를 입력해주세요.');return;}cloudBusy=true;renderCloudUi();try{const data=await cloudRaw('/auth/v1/signup',{method:'POST',body:{email,password}});if(data?.access_token){cloudSetSession(data);cloudMeta.lastSyncedAt=0;cloudMeta.lastRemoteUpdatedAt=0;persistCloudMeta();cloudBusy=false;await syncCloud(true);notify(cloudLastError==='SETUP_REQUIRED'?'가입됨 · Cloud 테이블 설정이 필요합니다.':'회원가입 및 로그인이 완료되었습니다.');}else notify('가입되었습니다. 이메일 인증 후 로그인해주세요.');}catch(e){cloudLastError=cloudFriendlyError(e);notify(cloudLastError);}finally{cloudBusy=false;renderCloudUi();}}
  async function cloudLogout(){clearTimeout(cloudSyncTimer);try{if(cloudSessionValid()&&navigator.onLine)await cloudApi('/auth/v1/logout',{method:'POST'});}catch{}cloudSetSession(null);cloudMeta.lastSyncedAt=0;cloudMeta.lastRemoteUpdatedAt=0;cloudMeta.dirty=false;persistCloudMeta();cloudLastError='';renderCloudUi();notify('로그아웃했습니다. 로컬 설정은 그대로 유지됩니다.');}
  async function cloudFetchRemote(){const uid=cloudMeta.session.user.id;const q=`/rest/v1/beatronome_sync?user_id=eq.${encodeURIComponent(uid)}&select=user_id,settings,presets,updated_at&limit=1`;const rows=await cloudApi(q);return Array.isArray(rows)&&rows.length?rows[0]:null;}
  async function cloudUploadLocal(){const uid=cloudMeta.session.user.id;const rows=await cloudApi('/rest/v1/beatronome_sync?on_conflict=user_id',{method:'POST',headers:{Prefer:'resolution=merge-duplicates,return=representation'},body:{user_id:uid,settings:state,presets}});return Array.isArray(rows)?rows[0]:rows;}
  function applyCloudRemote(remote){cloudApplyingRemote=true;try{state=deepMerge(defaults,remote?.settings||{});trainingExpanded=state.practice.trainingExpanded;presets=cleanPresets(remote?.presets);localStorage.setItem(SETTINGS_KEY,JSON.stringify(state));localStorage.setItem(PRESETS_KEY,JSON.stringify(presets));}finally{cloudApplyingRemote=false;}selectedChainIndex=0;selectedGenre=state.groove.genre||'Rock';ensureNormalPattern();if(state.meterChainEnabled)ensureChain();renderAll();}
  async function syncCloud(initial=false){
    if(cloudBusy||!cloudSessionValid())return;
    if(!navigator.onLine){cloudLastError='오프라인 · 변경사항은 기기에 저장됨';renderCloudUi();return;}
    cloudBusy=true;cloudLastError='';renderCloudUi();
    const syncStartRevision=localRevision;
    let syncSucceeded=false;
    try{
      let remote=await cloudFetchRemote();
      const changedDuringFetch=localRevision!==syncStartRevision;
      if(!remote){cloudSafetyBackup('최초 클라우드 업로드 전');remote=await cloudUploadLocal();cloudMeta.dirty=localRevision!==syncStartRevision;}
      else {
        const remoteTime=Date.parse(remote.updated_at)||0;
        const firstSync=!cloudMeta.lastSyncedAt;
        const remoteChanged=remoteTime>(cloudMeta.lastRemoteUpdatedAt||0);
        const localDirty=!!cloudMeta.dirty||changedDuringFetch;
        if(firstSync||remoteChanged||localDirty){
          // On first sign-in NEVER throw away local presets; merge by stable IDs.
          // If a device has unsynced edits, retain its settings; all other presets
          // and deleted-item tombstones are merged before upload.
          // Keep BOTH sides before a last-writer-wins settings merge.
          // Presets retain tombstones and are merged by stable id/timestamp.
          if(!firstSync&&remoteChanged&&localDirty){
            cloudSafetyBackupRemote(remote,'클라우드 동시 편집 충돌 · 원격 변경 보존');
            cloudLastError='여러 기기 동시 편집: 내 설정 우선 · 이전 클라우드 상태 백업됨';
            notify('다른 기기와 동시 수정했습니다. 설정은 이 기기 우선, 원격 내용은 안전 백업에 보관했습니다.');
          }
          const chooseLocal=localDirty&&(!firstSync||cloudMeta.localChangedAt>0);
          const mergedChanged=cloudSaveMerged(remote,chooseLocal);
          if(firstSync||localDirty||(remoteChanged&&mergedChanged)){remote=await cloudUploadLocal();}
          cloudMeta.dirty=localRevision!==syncStartRevision;
          if(firstSync&&chooseLocal)notify('기기 설정과 클라우드 프리셋을 안전하게 병합했습니다.');
        }
      }
      cloudMeta.lastSyncedAt=Date.now();cloudMeta.lastRemoteUpdatedAt=Date.parse(remote?.updated_at)||Date.now();persistCloudMeta();renderPresets();
      syncSucceeded=true;
      if(!initial)notify(cloudMeta.dirty?'클라우드에 추가 변경사항을 전송합니다.':'클라우드 동기화 완료');
    }catch(e){cloudLastError=cloudFriendlyError(e);console.warn('Beatronome cloud sync failed',e);if(!initial&&cloudLastError!=='SETUP_REQUIRED')notify(cloudLastError);}
    finally{cloudBusy=false;renderCloudUi();if(syncSucceeded&&cloudMeta.dirty&&cloudMeta.autoSync)scheduleCloudSync(1200);}
  }
  function renderCloudUi(){setTimeout(()=>{const t=$('cloudTopBadge');if(t){t.className='cloud-top '+(cloudBusy?'syncing':cloudSessionValid()?(cloudMeta.dirty?'dirty':'synced'):'');t.title=cloudSessionValid()?(cloudMeta.dirty?'Cloud: 로컬 변경 있음':'Cloud: 동기화 완료'):'Cloud: 로그인 안 됨';}},0);if(!$('cloudStatusText'))return;const signed=cloudSessionValid(),out=$('cloudSignedOut'),inn=$('cloudSignedIn'),status=$('cloudStatusText'),last=$('cloudLastSync'),badge=$('cloudStateBadge'),hint=$('cloudSetupHint');out.classList.toggle('hidden',signed);inn.classList.toggle('hidden',!signed);hint.classList.toggle('hidden',cloudLastError!=='SETUP_REQUIRED');if(!cloudConfigured()){status.textContent='Cloud 프로젝트 설정이 필요합니다.';last.textContent='cloud-config.js를 확인하세요.';return;}if(!signed){status.textContent='로그인하면 폰·Mac·태블릿에서 설정과 프리셋을 동기화합니다.';last.textContent='로그인하지 않아도 로컬/오프라인 사용 가능';return;}$('cloudUserEmail').textContent=cloudMeta.session.user?.email||'Beatronome User';$('cloudAutoSync').checked=cloudMeta.autoSync!==false;let text='모든 설정 동기화 완료',cls='';if(cloudBusy){text='동기화 중…';cls='syncing';}else if(!navigator.onLine){text='오프라인';cls='dirty';}else if(cloudMeta.dirty){text='기기 변경사항 저장됨';cls='dirty';}if(cloudLastError&&cloudLastError!=='SETUP_REQUIRED')text=cloudLastError;status.textContent=text;badge.textContent=cloudBusy?'SYNCING':cloudMeta.dirty?'LOCAL':'SYNCED';badge.className=cls;last.textContent=cloudMeta.lastSyncedAt?`마지막 동기화 ${new Date(cloudMeta.lastSyncedAt).toLocaleString('ko-KR')}`:'아직 동기화되지 않음';}

  const QUICK_ACTIONS={
    training:['TRAINING','Internal Clock'],timer:['TIMER','Practice Timer'],randomMute:['RANDOM','Random Mute'],
    tuner:['TUNER','Instrument Tuner'],presets:['PRESETS','My Presets'],stage:['STAGE','Performance'],
    countIn:['COUNT-IN','Count-in'],groove:['GROOVE','Drum Groove'],knowledge:['KNOWLEDGE','Theory'],sound:['SOUND','Click Sound'],practice:['PRACTICE','Routine / Set List']
  };
  function openTrainingTarget(kind){
    if(state.practice.simpleMode){state.practice.simpleMode=false;persist();renderUiExtras();}
    trainingExpanded=true;state.practice.trainingExpanded=true;persist();renderTraining();
    openM22Sheet('quickSetupSheet');const panel=document.querySelector('.training-panel');panel?.scrollIntoView({behavior:state.ui.performanceMode?'auto':'smooth',block:'start'});
    if(kind==='timer'){const sw=document.querySelector('[data-toggle="timerEnabled"]');if(sw&&!state.training.timerEnabled)sw.click();}
    if(kind==='randomMute'){const sw=document.querySelector('[data-toggle="randomMuteEnabled"]');if(sw&&!state.training.randomMuteEnabled)sw.click();}
  }
  function runQuickAction(id){
    if(id==='training')return openTrainingTarget('training');
    if(id==='timer')return openTrainingTarget('timer');
    if(id==='randomMute')return openTrainingTarget('randomMute');
    if(id==='tuner')return switchTab('tuner');
    if(id==='presets')return switchTab('presets');
    if(id==='stage')return setStageMode(true);
    if(id==='groove')return switchTab('groove');
    if(id==='knowledge')return switchTab('knowledge');
    if(id==='sound')return switchTab('sound');
    if(id==='practice')return switchTab('practice');
    if(id==='countIn'){const vals=[0,1,2,4],i=vals.indexOf(state.practice.countInBars);state.practice.countInBars=vals[(i+1)%vals.length];persist();renderUiExtras();renderCore();notify(`Count-in ${state.practice.countInBars?state.practice.countInBars+'마디':'OFF'}`);}
  }
  function renderQuickActions(){
    const wrap=$('quickActionStrip');if(!wrap)return;wrap.innerHTML='';
    state.ui.quickActions.forEach(id=>{const meta=QUICK_ACTIONS[id]||[id,id],b=document.createElement('button');b.className='quick-action-button';b.innerHTML=`<span>${meta[0]}</span><strong>${meta[1]}</strong>`;b.onclick=()=>runQuickAction(id);wrap.appendChild(b);});
    ['quickAction1','quickAction2','quickAction3'].forEach((sid,idx)=>{const sel=$(sid);if(!sel)return;const value=state.ui.quickActions[idx];if(!sel.options.length){Object.entries(QUICK_ACTIONS).forEach(([k,v])=>{const o=document.createElement('option');o.value=k;o.textContent=v[1];sel.appendChild(o);});}sel.value=value;});
  }
  function renderCoreSettingSummary(){const m=getSelectedMeter(),sub=(SUBDIVISIONS[state.subdivision]||SUBDIVISIONS[1]).label,sound=SOUND_LABELS[state.sound]||state.sound;if($('coreSettingSummary'))$('coreSettingSummary').textContent=`${m.beats}/${m.denominator} · ${sub} · ${sound}`;if($('coreSettingSub'))$('coreSettingSub').textContent=`Count-in ${state.practice.countInBars?state.practice.countInBars+'마디':'OFF'}${state.meterChainEnabled?' · Meter Chain':''}${state.training.internalEnabled?' · Internal ON':''}`;}
  function fmtTime(sec){sec=Math.max(0,Math.floor(sec));return `${String(Math.floor(sec/60)).padStart(2,'0')}:${String(sec%60).padStart(2,'0')}`;}
  function tempoName(b){return b<60?'LARGO':b<76?'ADAGIO':b<108?'ANDANTE':b<120?'MODERATO':b<168?'ALLEGRO':'PRESTO';}
  function notify(msg){$('toast').textContent=msg;$('toast').classList.remove('hidden');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.add('hidden'),1800);}
  // Store a single whole-configuration checkpoint for destructive user edits.
  // Do not save passwords/tokens; Cloud auth is a separate store.
  function showUndo(label='변경'){
    const bar=$('undoBar');if(!bar||!undoState)return;
    $('undoText').textContent=`${label} · 5초 동안 되돌릴 수 있습니다.`;
    bar.classList.remove('hidden');clearTimeout(undoTimer);
    undoTimer=setTimeout(()=>{undoState=null;bar.classList.add('hidden');},5000);
  }
  function captureUndo(label='설정 변경',includeBacking=false){
    undoState={state:JSON.parse(JSON.stringify(state)),presets:JSON.parse(JSON.stringify(presets)),selectedChainIndex,restoreLogs:includeBacking||label==='연습 기록 삭제'};
    // Only capture Backing for operations that replace Backing. A simple BPM
    // undo must not interrupt a user's local audio/video playback.
    if(includeBacking)undoState.backing=window.BeatronomeBackingAPI?.getBackupData?.()||null;
    showUndo(label);
  }
  function restoreUndo(){
    if(!undoState)return false;
    const old=undoState;undoState=null;clearTimeout(undoTimer);$('undoBar')?.classList.add('hidden');
    if(playing)stop();
    // v0.28: minutes practised since the change are kept (undoing a BPM edit used to erase them), and a preset brought
    // back by undo is newer than its delete mark, so a cloud merge cannot delete it again.
    const logs=state.library?.practiceLogs,earNow=state.library?.ear,alive=new Set(presets.map(p=>p.id));
    state=deepMerge(defaults,old.state);trainingExpanded=state.practice.trainingExpanded;
    if(!old.restoreLogs&&logs&&state.library){state.library.practiceLogs=logs;if(earNow)state.library.ear=earNow;}
    presets=old.presets.map(p=>alive.has(p.id)?p:{...p,updatedAt:Date.now()});selectedChainIndex=old.selectedChainIndex;
    selectedGenre=state.groove.genre||'Rock';ensureNormalPattern();if(state.meterChainEnabled)ensureChain();
    if(old.backing)try{window.BeatronomeBackingAPI?.restoreBackup?.(old.backing);}catch(err){console.warn('Backing Undo failed',err);}
    persist();persistPresets();renderAll();notify('이전 상태로 되돌렸습니다.');return true;
  }
  function escapeHtml(s){return String(s).replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[m]));}
  function setRangeStyle(el,min,max,val){const pct=(val-min)/(max-min)*100;el.style.setProperty('--pct',`${pct}%`);}
  function snapshotState(){const copy=JSON.parse(JSON.stringify(state));delete copy.library;delete copy.cloudDeletedPresetIds;return copy;}

  function applySnapshot(snapshot,{capture=false,label='설정 불러오기'}={}){if(capture)captureUndo(label);const library=state.library,cloudDeletedPresetIds=state.cloudDeletedPresetIds,uiPractice={...state.practice},chords=state.chords,ui={...state.ui},tuner={...state.tuner,custom:{...state.tuner.custom}};state=deepMerge(defaults,{...snapshot,library});state.sound=normalizeSound(state.sound);state.library=library;state.cloudDeletedPresetIds=cloudDeletedPresetIds;state.practice.simpleMode=uiPractice.simpleMode;state.practice.trainingExpanded=trainingExpanded;state.training.internalEnabled=state.training.internalEnabled&&!state.practice.simpleMode&&trainingExpanded;state.practice.resumeSession=uiPractice.resumeSession||null;
    // v0.28: screen preferences and tuner calibration belong to the device, not to a song. A preset brings only its
    // instrument/tuning; its own custom notes are used only when it was saved with the custom tuning selected.
    state.chords=chords;state.ui=ui;{const own=state.tuner.tuning==='custom'?state.tuner.custom?.[state.tuner.instrument]:null;state.tuner={...tuner,instrument:state.tuner.instrument,tuning:state.tuner.tuning,custom:{...state.tuner.custom,...tuner.custom,...(Array.isArray(own)?{[state.tuner.instrument]:own}:{})}};}
    persist();selectedChainIndex=0;selectedGenre=state.groove.genre||'Rock';ensureNormalPattern();if(state.meterChainEnabled)ensureChain();renderAll();}
  function saveCurrentPreset(name){const clean=(name||'').trim()||`Preset ${presets.length+1}`;presets.unshift({id:uid(),name:clean,...snapshotState(),savedAt:Date.now(),updatedAt:Date.now()});persistPresets();renderPresets();renderQuickPresets();notify('프리셋을 저장했습니다.');return presets[0];}
  function quickSaveCurrent(){const suggested=`${state.bpm} BPM · ${getSelectedMeter().beats}/${getSelectedMeter().denominator}`;const name=window.prompt('프리셋 이름을 입력하세요.',suggested);if(name!==null)saveCurrentPreset(name);}
  const STAGE_SUB_ORDER=[1,2,3,5,4,6],STAGE_SUB_LABEL={1:'♩ 4분',2:'♫ 8분',3:'³ 셋잇',5:'³ 1·3',4:'♬ 16분',6:'♬ 1·4'};
  function stagePulse(){const el=$('stageOverlay');if(!stageMode||!el||state.ui.stagePulse===false)return;const m=getPlaybackMeter(),kind=m?.pattern?.[currentBeat]||'normal';if(kind==='mute')return;el.classList.remove('pulse-accent','pulse-normal');void el.offsetWidth;el.classList.add(kind==='accent'?'pulse-accent':'pulse-normal');}
  function pulseBeat(){stagePulse();if(state.practice.flash){document.body.classList.remove('beat-flash');void document.body.offsetWidth;document.body.classList.add('beat-flash');setTimeout(()=>document.body.classList.remove('beat-flash'),130);}if(state.practice.vibrate&&navigator.vibrate){try{navigator.vibrate(currentBeat===0?18:8);}catch{}}}

  function ensureNormalPattern(){state.pattern=normalizePattern(state.pattern,state.beatsPerBar);}
  function ensureChain(){
    if(!state.meterChain.length) state.meterChain=[normalizeMeter({beats:state.beatsPerBar,denominator:state.denominator,pattern:state.pattern})];
    state.meterChain=state.meterChain.map(normalizeMeter);selectedChainIndex=clamp(selectedChainIndex,0,state.meterChain.length-1);
  }
  function getSelectedMeter(){if(state.meterChainEnabled){ensureChain();return state.meterChain[selectedChainIndex];}return{beats:state.beatsPerBar,denominator:state.denominator,pattern:state.pattern};}
  function getPlaybackMeter(){if(state.meterChainEnabled){ensureChain();playbackChainIndex=clamp(playbackChainIndex,0,state.meterChain.length-1);return state.meterChain[playbackChainIndex];}return{beats:state.beatsPerBar,denominator:state.denominator,pattern:state.pattern};}
  function setSelectedMeterField(key,value){
    const boundary=liveChangeBoundary();
    if(state.meterChainEnabled){ensureChain();const m=state.meterChain[selectedChainIndex];if(key==='beats'){m.beats=clamp(Number(value),1,16);m.pattern=normalizePattern(m.pattern,m.beats);}else m.denominator=Number(value);}
    else {if(key==='beats'){state.beatsPerBar=clamp(Number(value),1,16);ensureNormalPattern();}else state.denominator=Number(value);}persist();if(boundary)rescheduleLiveRhythm(boundary,{normalizeFirstClick:true});
  }
  function flushPendingBpmSave(){
    if(!bpmPersistTimer)return;
    clearTimeout(bpmPersistTimer);bpmPersistTimer=null;persist();
  }
  function persistBpmSoon(){clearTimeout(bpmPersistTimer);bpmPersistTimer=setTimeout(()=>{bpmPersistTimer=null;persist();},180);}
  function updateBpmUiOnly(shown=state.bpm){
    const meter=getSelectedMeter();
    if($('bpmValue'))$('bpmValue').textContent=shown;
    if($('grooveBpmValue'))$('grooveBpmValue').textContent=shown;
    if($('chordBpmValue'))$('chordBpmValue').textContent=shown;
    if($('tempoName'))$('tempoName').textContent=tempoName(shown);
    if($('mobileDockBpm'))$('mobileDockBpm').textContent=shown;
    if($('miniBpm'))$('miniBpm').textContent=shown;
    if($('focusBpm'))$('focusBpm').textContent=shown;
    if(stageMode&&$('stageBpm'))$('stageBpm').textContent=shown;
    if($('meterTop')&&!state.meterChainEnabled)$('meterTop').textContent=`${meter.beats}/${meter.denominator}`;
  }
  function liveChangeBoundary(){
    if(!playing||!audioCtx||audioCtx.state!=='running')return null;
    const now=audioCtx.currentTime;
    const minLead=.105; // same buffer safety margin as live BPM edits
    const mode=state.ui.changeApply||'now';
    // Reuse the NEXT actually scheduled main beat, never insert a fresh beat 1
    // at now+50ms. This avoids a stray strong click whenever subdivision or
    // meter changes in the middle of a measure.
    const next=visualQueue.filter(x=>!x.countIn&&x.time>=now+minLead&&
      (mode!=='nextBar'||x.beat===0)).sort((a,b)=>a.time-b.time)[0];
    if(next)return {time:next.time,beat:next.beat,bar:next.bar,chainIndex:next.chainIndex,chainBar:next.chainBar};
    if(!Number.isFinite(nextNoteTime))return null;
    const meter=getPlaybackMeter(),sub=SUBDIVISIONS[state.subdivision]||SUBDIVISIONS[1];
    const perBar=Math.max(1,meter.beats*sub.count);
    const idx=((stepIndex%perBar)+perBar)%perBar;
    let offset=mode==='nextBar'?(perBar-idx)%perBar:(sub.count-idx%sub.count)%sub.count;
    const duration=(60/state.bpm)*(4/meter.denominator)/sub.count;
    let when=nextNoteTime+offset*duration;
    const increment=mode==='nextBar'?perBar:sub.count;
    while(when<now+minLead){offset+=increment;when=nextNoteTime+offset*duration;}
    const beat=mode==='nextBar'?0:Math.floor((idx+offset)%perBar/sub.count);
    return {time:when,beat,bar:barIndex+Math.floor((idx+offset)/perBar),chainIndex:playbackChainIndex,chainBar:playbackChainBarCount};
  }
  // v0.17.6: a BPM edit must never create an extra, closely spaced click.
  // v0.17.6's "now + 50ms" boundary could land just after an already queued
  // click (especially during a long press repeating every 70ms).  Keep the
  // existing audio timeline and replace a *future scheduled* beat in place.
  function stableBpmChangeBoundary(){
    if(!playing||!audioCtx||audioCtx.state!=='running')return null;
    const now=audioCtx.currentTime;
    // Audio output already queued too close to 'now' cannot safely be replaced:
    // WebAudio cancellation and rescheduling need a little render headroom.
    const minLead=.105;
    const mode=state.ui.changeApply||'now';
    const upcoming=visualQueue.filter(e=>!e.countIn&&e.time>=now+minLead&&
      (mode!=='nextBar'||e.beat===0)).sort((a,b)=>a.time-b.time)[0];
    if(upcoming)return {time:upcoming.time,beat:upcoming.beat,bar:upcoming.bar,chainIndex:upcoming.chainIndex,chainBar:upcoming.chainBar};
    // Low BPM or background buffering can leave the next beat outside the
    // pre-scheduled visual queue. The scheduler's nextNoteTime is the first
    // unscheduled rhythmic step: never add a new click ahead of this time.
    if(!Number.isFinite(nextNoteTime)||nextNoteTime<now+minLead)return null;
    const meter=getPlaybackMeter(),sub=SUBDIVISIONS[state.subdivision]||SUBDIVISIONS[1];
    const stepsPerBar=Math.max(1,meter.beats*sub.count);
    const futureStep=clamp(stepIndex,0,stepsPerBar-1);
    const remaining=mode==='nextBar'?(stepsPerBar-futureStep)%stepsPerBar:0;
    const duration=(60/state.bpm)*(4/meter.denominator)/sub.count;
    const nextStep=mode==='nextBar'?0:futureStep;
    return {time:nextNoteTime+remaining*duration,step:nextStep,bar:barIndex+(remaining?1:0),
      beat:Math.floor(nextStep/sub.count),chainIndex:playbackChainIndex,chainBar:playbackChainBarCount};
  }
  function rescheduleLiveRhythm(boundary=liveChangeBoundary(),{normalizeFirstClick=false}={}){
    if(!boundary||!playing||!audioCtx||scheduleBusy)return;
    const time=Math.max(audioCtx.currentTime+.04,boundary.time);
    cancelFutureMetroSources(time);cancelFutureDrumSources(time);
    visualQueue=visualQueue.filter(e=>e.time<time-.002);
    drumVisualQueue=drumVisualQueue.filter(e=>e.time<time-.002);
    if(state.meterChainEnabled&&boundary.chainIndex>=0){playbackChainIndex=clamp(boundary.chainIndex,0,state.meterChain.length-1);playbackChainBarCount=boundary.chainBar||0;}
    const meter=getPlaybackMeter();
    const info=SUBDIVISIONS[state.subdivision]||SUBDIVISIONS[1];
    stepIndex=Number.isInteger(boundary.step)?clamp(boundary.step,0,meter.beats*info.count-1):
      clamp(boundary.beat||0,0,meter.beats-1)*info.count;
    // v0.29: steps queued past the boundary had already advanced the bar counter; every live edit near a bar line
    // shifted Internal Clock / Auto Tempo (and the chord chart) by one bar.
    if(Number.isInteger(boundary.bar))barIndex=boundary.bar;
    nextNoteTime=time;clockLast=null;
    // Explicit first-beat sync must override a pending live-edit normalization.
    normalizeNextMainClick=!!normalizeFirstClick;
    if(stepIndex>0&&['drum','both'].includes(state.playbackMode)){
      const beatDuration=(60/state.bpm)*(4/meter.denominator);
      const firstDrumStep=Math.round((boundary.beat||0)*drumStepsInBar(beatDuration));
      scheduleDrumBar(time-(boundary.beat||0)*beatDuration,beatDuration*meter.beats,firstDrumStep);
    }
    scheduleTick();
  }
  function setBpm(v,{userEdit=false,visualAt=null}={}){
    const next=clamp(Math.round(Number(v)||state.bpm),BPM_MIN,BPM_MAX);
    if(next===state.bpm)return;
    // Auto Tempo is decided while scheduling ahead (up to 1 s in the background):
    // show the new number when that bar is actually heard, not early.
    if(visualAt!==null&&playing&&!userEdit){state.bpm=next;persistBpmSoon();bpmVisualQueue.push({time:visualAt,bpm:next});return;}
    if(userEdit){bpmVisualQueue=[];
      // v0.26: a manual BPM change during Auto Tempo becomes the new starting point (Pyramid used to snap back
      // to the old start BPM, e.g. 150 → 180 in one bar).
      if(playing){sessionBaseBpm=next;const t=state.training;tempoDir=t.tempoMode==='down'||(t.tempoMode==='pyramid'&&t.targetBpm<next)?-1:1;}}
    // Preserve phase on user BPM edits; repeated +/- holds must not retrigger
    // a click every key-repeat interval or stack a second click over the first.
    const boundary=userEdit?stableBpmChangeBoundary():null;
    state.bpm=next;persistBpmSoon();updateBpmUiOnly();
    if(boundary)rescheduleLiveRhythm(boundary,{normalizeFirstClick:true});
  }
  function userSetBpm(v,{capture=false}={}){
    if(state.ui.bpmLocked){notify('BPM Lock이 켜져 있습니다.');return false;}
    const next=clamp(Math.round(Number(v)||state.bpm),BPM_MIN,BPM_MAX);if(next===state.bpm)return false;
    if(capture)captureUndo('BPM 변경');setBpm(next,{userEdit:true});try{document.dispatchEvent(new CustomEvent('beatronome:bpm-change',{detail:{bpm:next}}));}catch{}return true;
  }
  function setTraining(key,value){
    if(key==='internalEnabled'&&value){
      // A setting must not be ON while hidden. Explicit activation reveals its controls.
      state.practice.simpleMode=false;
      state.practice.trainingExpanded=true;
      trainingExpanded=true;
    }
    state.training[key]=value;
    if(playing&&['timerEnabled','timerMinutes'].includes(key)&&!activePractice)practiceTimerEndsAt=state.training.timerEnabled?Date.now()+state.training.timerMinutes*60000:0;
    persist();renderTraining();renderUiExtras();renderCore();
  }
  function setTrainingPaneOpen(open){
    trainingExpanded=!!open;
    state.practice.trainingExpanded=trainingExpanded;
    const hiddenClockWasOn=!trainingExpanded&&state.training.internalEnabled;
    if(hiddenClockWasOn)state.training.internalEnabled=false;
    persist();renderTraining();renderCore();
    if(hiddenClockWasOn)notify('Internal Clock OFF · 훈련 창을 접어 자동 해제했습니다.');
  }
  function setAdvancedFeaturesVisible(show){
    state.practice.simpleMode=!show;
    const hiddenClockWasOn=!show&&state.training.internalEnabled;
    if(hiddenClockWasOn)state.training.internalEnabled=false;
    persist();renderUiExtras();renderTraining();renderCore();
    if(hiddenClockWasOn)notify('Internal Clock OFF · 고급 기능을 접어 자동 해제했습니다.');
  }

  function updateSessionStatus(){let txt='READY';if(playing){if(audioCtx&&countInEndTime>audioCtx.currentTime)txt='COUNT-IN';else{const remain=practiceTimerEndsAt?Math.max(0,(practiceTimerEndsAt-Date.now())/1000):Math.max(0,state.training.timerMinutes*60-elapsed);txt=state.training.timerEnabled?`남은 ${fmtTime(remain)}`:`연습 ${fmtTime(elapsed)}`;}}if(activePractice?.type==='routine'&&playing&&routineDeadline&&audioCtx){const r=routineDeadlineWallAt?Math.max(0,(routineDeadlineWallAt-Date.now())/1000):Math.max(0,routineDeadline-audioCtx.currentTime);txt=`루틴 ${activePractice.index+1}/${activePractice.item.steps.length} · ${fmtTime(r)}`;}$('sessionStatus').textContent=txt;if($('miniTimer'))$('miniTimer').textContent=txt;if($('focusStatus'))$('focusStatus').textContent=txt;}
  function updateActiveBeat(){document.querySelectorAll('.beat-dot').forEach((el,i)=>el.classList.toggle('active',playing&&currentBeat===i));if($('grooveMetroLamps'))Array.from($('grooveMetroLamps').children).forEach((el,i)=>el.classList.toggle('active',playing&&currentBeat===i));renderVisualBeatActive();if(stageMode)updateStageBeat();}
  function syncMeterControls(){const m=getSelectedMeter();$('beatsPerBar').value=m.beats;$('denominator').value=m.denominator;
    if($('beatsFace'))$('beatsFace').textContent=m.beats;
    $$('#denominatorSeg [data-den]').forEach(b=>{const on=Number(b.dataset.den)===m.denominator;b.classList.toggle('selected',on);b.setAttribute('aria-pressed',String(on));});
    $$('#subdivisionSeg [data-sub]').forEach(b=>{const on=Number(b.dataset.sub)===state.subdivision;b.classList.toggle('selected',on);b.setAttribute('aria-pressed',String(on));});
    if($('beatsMinus'))$('beatsMinus').disabled=m.beats<=1;if($('beatsPlus'))$('beatsPlus').disabled=m.beats>=16;}
  // v0.22 metronome sheets (Meter Chain / Quick Setup). Each sheet has its own START/STOP.
  // v0.24 Groove: a metronome view inside the Groove tab (tempo + meter only) and a START on the Groove page.
  function renderGrooveMetroAndTuner(){renderGrooveMetro();renderTunerSettingsFold();}
  function renderGrooveMetro(){
    if(!$('grooveMetroCard'))return;const m=getPlaybackMeter?.()||getSelectedMeter(),view=state.ui.grooveView==='metro'?'metro':'drums';
    $$('[data-groove-view]').forEach(b=>{const on=b.dataset.grooveView===view;b.classList.toggle('active',on);b.setAttribute('aria-selected',String(on));});
    $('grooveMetroCard').classList.toggle('hidden',view!=='metro');$('grooveHeroPlay')?.classList.toggle('hidden',view==='metro');$$('#tabGroove .groove-drums-view').forEach(el=>el.classList.toggle('hidden',view==='metro'));
    const sel=getSelectedMeter();$('grooveBpmValue').textContent=state.bpm;$('grooveMeterLabel').textContent=`${sel.beats}/${sel.denominator}`;
    $$('#grooveDenSeg [data-den]').forEach(b=>{const on=Number(b.dataset.den)===sel.denominator;b.classList.toggle('selected',on);b.setAttribute('aria-pressed',String(on));});
    for(const id of ['grooveMetroPlay','grooveHeroPlay']){const b=$(id);if(!b)continue;b.textContent=playing?'Ⅱ STOP':'▶ START';b.classList.toggle('playing',playing);b.setAttribute('aria-pressed',String(playing));}
    const lamps=$('grooveMetroLamps');if(lamps.children.length!==sel.beats||lamps.dataset.pattern!==sel.pattern.join()){lamps.innerHTML='';lamps.dataset.pattern=sel.pattern.join();sel.pattern.forEach((p,i)=>{const d=document.createElement('i');d.className=p;d.textContent=i+1;lamps.appendChild(d);});}
    Array.from(lamps.children).forEach((el,i)=>el.classList.toggle('active',playing&&currentBeat===i));
  }
  function renderM22Extras(){renderGrooveMetroAndTuner();renderBackbeat();if($('chordBpmValue'))$('chordBpmValue').textContent=state.bpm;
    $$('[data-m22-play]').forEach(b=>{b.textContent=playing?'Ⅱ STOP':'▶ START';b.classList.toggle('playing',playing);b.setAttribute('aria-pressed',String(playing));});
    if($('meterChainActionState'))$('meterChainActionState').textContent=state.meterChainEnabled?`ON · ${state.meterChain.length}단계`:'OFF';
    $('openMeterChainSheet')?.classList.toggle('on',!!state.meterChainEnabled);document.body.classList.toggle('chain-on',!!state.meterChainEnabled);
    const apply={now:'즉시',nextBeat:'다음 박',nextBar:'다음 마디'}[state.ui.changeApply||'now']||'즉시';
    if($('quickSetupActionState'))$('quickSetupActionState').textContent=`${(SOUND_LABELS[state.sound]||'Basic').split(' ·')[0]} · ${apply}`;
  }
  let openSheetId=null;
  function openM22Sheet(id){closeM22Sheet();const el=$(id);if(!el)return;openSheetId=id;el.classList.remove('hidden');document.body.classList.add('m22-sheet-open');renderM22Extras();el.querySelector('[data-m22-close]')?.focus({preventScroll:true});}
  function closeM22Sheet(){if(!openSheetId)return;$(openSheetId)?.classList.add('hidden');openSheetId=null;document.body.classList.remove('m22-sheet-open');}
  function stepBeats(dir){const sel=$('beatsPerBar'),next=clamp(Number(sel.value)+dir,1,16);if(next===Number(sel.value))return;sel.value=String(next);sel.dispatchEvent(new Event('change',{bubbles:true}));}
  function pickSelect(id,value){const sel=$(id);if(!sel||String(sel.value)===String(value))return;sel.value=String(value);sel.dispatchEvent(new Event('change',{bubbles:true}));}

  function renderCore(){
    if(audioCtx&&audioCtx.state==='interrupted'&&playing)showAudioRecovery('iOS에서 오디오가 중단되었습니다. 앱으로 돌아와 다시 시도해주세요.');
    ensureNormalPattern();if(state.meterChainEnabled)ensureChain();
    const meter=getSelectedMeter();const chainPos=state.meterChainEnabled?` · ${selectedChainIndex+1}/${state.meterChain.length}`:'';
    $('bpmValue').textContent=state.bpm;$('tempoName').textContent=tempoName(state.bpm);$('meterTop').textContent=`${meter.beats}/${meter.denominator}${chainPos}`;if($('meterTitle'))$('meterTitle').textContent=`${meter.beats}/${meter.denominator}`;
    $('subdivision').value=state.subdivision;syncMeterControls();
    const subInfo=SUBDIVISIONS[state.subdivision]||SUBDIVISIONS[1],sub=subInfo.label;
    const mode=!state.groove.genreEnabled?'Metronome Only':state.playbackMode==='metro'?'Metro':state.playbackMode==='drum'?'Drum':`Metro + ${state.groove.selectedName||'Drum'}`;
    $('soundSummary').textContent=state.meterChainEnabled?`${mode} · ${sub} · Chain ${state.meterChain.length}`:`${mode} · ${sub}`;
    $('playButton').classList.toggle('playing',playing);$('playButton').setAttribute('aria-pressed',String(playing));$('playButton').setAttribute('aria-label',playing?'메트로놈 정지':'메트로놈 재생');$('playIcon').textContent=playing?'Ⅱ':'▶';$('playLabel').textContent=playing?'STOP':'START';
    if($('mobileDockBpm'))$('mobileDockBpm').textContent=state.bpm;if($('mobileDockPlay')){$('mobileDockPlay').textContent=playing?'Ⅱ':'▶';$('mobileDockPlay').classList.toggle('playing',playing);}
    if($('miniBpm')){$('miniBpm').textContent=state.bpm;$('miniMeter').textContent=`${meter.beats}/${meter.denominator}`;$('miniPlay').classList.toggle('playing',playing);$('miniPlayIcon').textContent=playing?'Ⅱ':'▶';$('miniPlayLabel').textContent=playing?'STOP':'START';$('miniModeText').textContent=!state.groove.genreEnabled?'METRONOME ONLY':state.playbackMode==='metro'?'METRO':state.playbackMode==='drum'?'DRUM':`METRO + ${state.groove.selectedName||'DRUM'}`;$('miniMute').classList.toggle('on',miniMuted);}
    document.body.classList.toggle('is-playing',playing);updateSessionStatus();renderUiExtras();renderCoreSettingSummary();renderQuickActions();
    renderBeats();renderMeterChain();renderM22Extras();
  }
  let beatPopoverIndex=-1;
  function setBeatState(index,value){const target=getSelectedMeter();if(!target?.pattern?.[index])return;captureUndo('박자 강약 변경');target.pattern[index]=value;if(!state.meterChainEnabled)state.pattern=target.pattern;persist();renderBeats();renderMeterChain();closeBeatStatePopover();}
  function openBeatStatePopover(index,anchor){beatPopoverIndex=index;const pop=$('beatStatePopover');if(!pop)return;$('beatStateTitle').textContent=`${index+1}박`;pop.classList.remove('hidden');const r=anchor.getBoundingClientRect(),pw=Math.min(270,window.innerWidth-24);pop.style.width=`${pw}px`;pop.style.left=`${clamp(r.left+r.width/2-pw/2,12,window.innerWidth-pw-12)}px`;pop.style.top=`${Math.min(window.innerHeight-190,r.bottom+8)}px`;}
  function closeBeatStatePopover(){beatPopoverIndex=-1;$('beatStatePopover')?.classList.add('hidden');}
  function bindBeatButton(button,index){let timer=null,longPress=false;button.addEventListener('pointerdown',()=>{longPress=false;timer=setTimeout(()=>{longPress=true;openBeatStatePopover(index,button);},480);});['pointerup','pointercancel','pointerleave'].forEach(ev=>button.addEventListener(ev,()=>clearTimeout(timer)));button.addEventListener('click',e=>{if(longPress){e.preventDefault();longPress=false;return;}const target=getSelectedMeter(),c=target.pattern[index];setBeatState(index,c==='accent'?'normal':c==='normal'?'mute':'accent');});}
  function renderBeats(){
    const meter=getSelectedMeter();meter.pattern=normalizePattern(meter.pattern,meter.beats);if(!state.meterChainEnabled)state.pattern=meter.pattern;
    const g=$('beatGrid');g.style.gridTemplateColumns=`repeat(${Math.min(meter.beats,8)},1fr)`;g.innerHTML='';
    meter.pattern.forEach((s,i)=>{const b=document.createElement('button');b.className=`beat-dot ${s}${playing&&currentBeat===i?' active':''}`;b.innerHTML=`<span>${i+1}</span><i>${s==='accent'?'A':s==='mute'?'×':'•'}</i>`;b.setAttribute('aria-label',`${i+1}박 ${s==='accent'?'강박':s==='mute'?'무음':'일반'}`);bindBeatButton(b,i);g.appendChild(b);});
  }
  function renderMeterChain(){
    $('meterChainToggle').classList.toggle('on',state.meterChainEnabled);$('meterChainToggle').setAttribute('aria-pressed',String(!!state.meterChainEnabled));$('meterChainBody').classList.toggle('hidden',!state.meterChainEnabled);if(!state.meterChainEnabled)return;ensureChain();
    const list=$('meterChainList');list.innerHTML='';if($('meterChainNowNext')){const curr=state.meterChain[playing?clamp(visualChainIndex,0,state.meterChain.length-1):selectedChainIndex];const next=state.meterChain[(playing?clamp(visualChainIndex,0,state.meterChain.length-1):selectedChainIndex)+1>=state.meterChain.length?0:(playing?clamp(visualChainIndex,0,state.meterChain.length-1):selectedChainIndex)+1];$('meterChainNowNext').textContent=`현재 ${curr.beats}/${curr.denominator} · 다음 ${next.beats}/${next.denominator}`;}state.meterChain.forEach((m,i)=>{const b=document.createElement('button');const accents=m.pattern.filter(x=>x==='accent').length,mutes=m.pattern.filter(x=>x==='mute').length;b.className=`meter-chain-chip${i===selectedChainIndex?' selected':''}${playing&&i===visualChainIndex?' playing-meter':''}`;b.setAttribute('aria-pressed',String(i===selectedChainIndex));const prog=playing&&i===visualChainIndex&&m.repeatBars>1?` · ${Math.min(visualChainBarCount+1,m.repeatBars)}/${m.repeatBars}`:'';b.innerHTML=`<span class="chain-number">${i+1}</span><strong>${m.beats}/${m.denominator}</strong><em>×${m.repeatBars}마디${prog}</em><small>${accents}A${mutes?` · ${mutes}M`:''}</small>`;b.onclick=()=>{if(playing)stop();selectedChainIndex=i;currentBeat=-1;renderCore();};list.appendChild(b);});
    $('chainEditBeats').value=String(state.meterChain[selectedChainIndex].beats);$('chainEditDenominator').value=String(state.meterChain[selectedChainIndex].denominator);
    $('chainMoveLeft').disabled=selectedChainIndex<=0;$('chainMoveRight').disabled=selectedChainIndex>=state.meterChain.length-1;$('chainDelete').disabled=state.meterChain.length<=1;$('chainRepeatValue').textContent=`${state.meterChain[selectedChainIndex].repeatBars}마디`;$('chainRepeatMinus').disabled=state.meterChain[selectedChainIndex].repeatBars<=1;$('chainRepeatPlus').disabled=state.meterChain[selectedChainIndex].repeatBars>=32;renderChainPresets();
  }
  function renderChainPresets(){
    const select=$('chainPatternPreset');if(!select)return;
    const old=select.value,arr=state.library.meterChainPresets||[];
    const nextKeys=['',...arr.map(x=>String(x.id))];
    if(Array.from(select.options).map(x=>x.value).join('\0')===nextKeys.join('\0')&&
      Array.from(select.options).slice(1).every((x,i)=>x.textContent===arr[i]?.name))return;
    select.innerHTML='';
    const empty=document.createElement('option');empty.value='';empty.textContent='저장된 패턴 선택';select.appendChild(empty);
    arr.forEach(item=>{const o=document.createElement('option');o.value=item.id;o.textContent=item.name;select.appendChild(o);});
    if(arr.some(x=>x.id===old))select.value=old;
  }
  function saveChainPreset(){
    ensureChain();const name=(prompt('Meter Chain 패턴 이름',`Chain ${state.meterChain.length}단계`)||'').trim();if(!name)return;
    captureUndo('Meter Chain 패턴 저장');
    state.library.meterChainPresets=state.library.meterChainPresets||[];
    state.library.meterChainPresets.unshift({id:uid(),name,meters:JSON.parse(JSON.stringify(state.meterChain)),updatedAt:Date.now()});
    persist();renderChainPresets();notify('Meter Chain 패턴을 저장했습니다.');
  }
  function loadChainPreset(){
    const item=(state.library.meterChainPresets||[]).find(x=>x.id===$('chainPatternPreset').value);
    if(!item)return notify('저장된 패턴을 선택하세요.');
    if(playing)stop();captureUndo('Meter Chain 패턴 불러오기');
    state.meterChain=item.meters.map(m=>({...normalizeMeter(m),id:uid()}));
    state.meterChainEnabled=true;selectedChainIndex=0;persist();renderCore();notify('Meter Chain 패턴을 불러왔습니다.');
  }
  function deleteChainPreset(){
    const id=$('chainPatternPreset').value;if(!id)return;
    captureUndo('Meter Chain 패턴 삭제');
    state.library.meterChainPresets=(state.library.meterChainPresets||[]).filter(x=>x.id!==id);
    persist();renderChainPresets();notify('저장된 패턴을 삭제했습니다.');
  }
  // v0.29 '2·4박만 클릭': only beats 2, 4 (6, 8…) click; beats, lamps, drums and the A·•·× pattern stay as they are.
  function toggleBackbeat(){
    const boundary=liveChangeBoundary();
    state.clickBeats=state.clickBeats==='backbeat'?'all':'backbeat';persist();
    if(boundary)rescheduleLiveRhythm(boundary,{normalizeFirstClick:true});renderCore();
    const m=getSelectedMeter(),on=state.clickBeats==='backbeat';
    notify(!on?'모든 박에서 클릭합니다.':m.beats<2?'1박 박자에서는 그대로 클릭합니다.':m.pattern.every((x,i)=>i%2===0||x==='mute')?'2·4박이 무음(×)으로 되어 있어 클릭이 들리지 않습니다.':state.playbackMode==='drum'?'2·4박 클릭을 켰습니다. 지금은 드럼만 재생 중입니다.':'2박과 4박에서만 클릭합니다.');
  }
  function renderBackbeat(){const on=state.clickBeats==='backbeat'&&getSelectedMeter().beats>1;document.body.classList.toggle('backbeat-on',on);$$('[data-backbeat]').forEach(b=>{const v=state.clickBeats==='backbeat';b.classList.toggle('on',v);b.setAttribute('aria-pressed',String(v));const t=b.querySelector('small');if(t)t.textContent=v?'2·4박만':'모든 박';});}
  function addMeter(beats,den){if(playing)stop();captureUndo('Meter Chain 변경');ensureChain();state.meterChain.push(makeMeter(beats,den));selectedChainIndex=state.meterChain.length-1;persist();renderCore();notify(`${beats}/${den} 박자를 추가했습니다.`);}
  // v0.28: STOP shows the first chain item again (v0.26), so remember which item was being edited.
  function stopForChainEdit(){if(!playing)return;const i=selectedChainIndex;stop();selectedChainIndex=i;}
  function duplicateSelectedMeter(){stopForChainEdit();captureUndo('Meter Chain 변경');ensureChain();const s=state.meterChain[selectedChainIndex],c=makeMeter(s.beats,s.denominator,s.pattern,s.repeatBars);state.meterChain.splice(selectedChainIndex+1,0,c);selectedChainIndex++;persist();renderCore();}
  function moveSelectedMeter(dir){stopForChainEdit();captureUndo('Meter Chain 순서 변경');ensureChain();const n=selectedChainIndex+dir;if(n<0||n>=state.meterChain.length)return;const[item]=state.meterChain.splice(selectedChainIndex,1);state.meterChain.splice(n,0,item);selectedChainIndex=n;persist();renderCore();}
  function deleteSelectedMeter(){stopForChainEdit();captureUndo('Meter Chain 변경');ensureChain();if(state.meterChain.length<=1){notify('Meter Chain에는 최소 1개의 박자가 필요합니다.');return;}state.meterChain.splice(selectedChainIndex,1);selectedChainIndex=clamp(selectedChainIndex,0,state.meterChain.length-1);persist();renderCore();}
  function changeSelectedRepeat(delta){stopForChainEdit();captureUndo('Meter 반복 변경');ensureChain();const m=state.meterChain[selectedChainIndex];m.repeatBars=clamp((Number(m.repeatBars)||1)+delta,1,32);persist();renderCore();}

  function renderVisualBeat(){const meter=getSelectedMeter(),containers=[$('visualBeatLamps'),$('focusLamps')].filter(Boolean),subInfo=SUBDIVISIONS[state.subdivision]||SUBDIVISIONS[1];if($('visualMeterLabel'))$('visualMeterLabel').textContent=`${meter.beats}/${meter.denominator}`;if($('heroSubdivisionLabel'))$('heroSubdivisionLabel').textContent=subInfo.label;if($('focusMeter'))$('focusMeter').textContent=`${meter.beats}/${meter.denominator}`;containers.forEach(c=>{c.innerHTML='';c.style.setProperty('--hero-columns',String(Math.min(meter.beats,8)));for(let i=0;i<meter.beats;i++){const x=document.createElement('i');x.className=`visual-lamp ${i===0?'accent':'normal'}${playing&&currentBeat===i?' on':''}`;x.textContent=String(i+1);x.setAttribute('aria-label',`${i+1}박`);c.appendChild(x);}});}
  function renderVisualBeatActive(){[$('visualBeatLamps'),$('focusLamps')].filter(Boolean).forEach(c=>Array.from(c.children).forEach((x,i)=>x.classList.toggle('on',playing&&currentBeat===i)));}
  function renderQuickPresets(){const wrap=$('quickPresetList');if(!wrap)return;const strip=wrap.closest('.quick-preset-strip');wrap.innerHTML='';strip?.classList.toggle('empty',!presets.length);if(!presets.length){wrap.innerHTML='<span class="quick-preset-empty">저장된 프리셋 없음</span>';return;}presets.slice(0,3).forEach((p,i)=>{const b=document.createElement('button');b.dataset.presetId=p.id;b.textContent=`${i+1}. ${p.name}`;b.onclick=()=>loadPreset(p);wrap.appendChild(b);});}
  function renderUiExtras(){document.body.classList.toggle('simple-ui',state.practice.simpleMode);document.body.classList.toggle('one-hand-mode',state.ui.oneHand);document.body.dataset.theme=state.ui.theme;document.body.classList.toggle('performance-ui',state.ui.performanceMode);document.body.classList.remove('ui-compact','ui-large');if(state.ui.interfaceSize==='compact')document.body.classList.add('ui-compact');if(state.ui.interfaceSize==='large')document.body.classList.add('ui-large');if($('toggleSimpleMode')){$('toggleSimpleMode').textContent=state.practice.simpleMode?'고급 기능 펼치기':'고급 기능 접기';$('toggleSimpleMode').setAttribute('aria-pressed',String(!state.practice.simpleMode));}if($('countInBars'))$('countInBars').value=state.practice.countInBars;if($('flashToggle')){$('flashToggle').classList.toggle('on',state.practice.flash);$('flashToggle').setAttribute('aria-pressed',String(state.practice.flash));}if($('vibrateToggle')){$('vibrateToggle').classList.toggle('on',state.practice.vibrate);$('vibrateToggle').setAttribute('aria-pressed',String(state.practice.vibrate));}if($('focusBpm'))$('focusBpm').textContent=state.bpm;if($('focusPlay'))$('focusPlay').textContent=playing?'Ⅱ STOP':'▶ START';if($('focusOverlay'))$('focusOverlay').classList.toggle('playing',playing);if($('bpmLock')){$('bpmLock').textContent=state.ui.bpmLocked?'LOCKED':'UNLOCKED';$('bpmLock').classList.toggle('locked',state.ui.bpmLocked);}if($('interfaceSize'))$('interfaceSize').value=state.ui.interfaceSize;if($('themeSelect'))$('themeSelect').value=state.ui.theme;if($('performanceToggle'))$('performanceToggle').classList.toggle('on',state.ui.performanceMode);renderQuickActions();renderCoreSettingSummary();if($('oneHandToggle'))$('oneHandToggle').classList.toggle('on',state.ui.oneHand);if($('stageTapToggle'))$('stageTapToggle').classList.toggle('on',state.ui.stageTapPlay);if($('oneHandDock'))$('oneHandDock').classList.toggle('hidden',!state.ui.oneHand);if($('oneHandPlay'))$('oneHandPlay').textContent=playing?'Ⅱ':'▶';if($('oneHandLock'))$('oneHandLock').classList.toggle('locked',state.ui.bpmLocked);if($('liveChangeApply'))$('liveChangeApply').value=state.ui.changeApply||'now';if($('latencyCalibration')){$('latencyCalibration').value=state.ui.audioLatencyMs;$('latencyCalibrationOut').textContent=`${state.ui.audioLatencyMs>0?'+':''}${state.ui.audioLatencyMs} ms`;}if(stageMode)renderStage();renderVisualBeat();renderQuickPresets();if($('quickSoundSelect')){$('quickSoundSelect').value=state.sound;}if($('vibrateToggle')){const supported=typeof navigator.vibrate==='function';$('vibrateToggle').disabled=!supported;$('vibrateToggle').setAttribute('aria-label',supported?'진동 켜기 또는 끄기':'이 기기에서 진동 미지원');if($('vibrateAvailability'))$('vibrateAvailability').textContent=supported?'':'이 브라우저는 웹 진동을 지원하지 않습니다.';}$$('[data-core-tab]').forEach(b=>b.classList.toggle('selected',document.querySelector(`#tab${b.dataset.coreTab[0].toUpperCase()+b.dataset.coreTab.slice(1)}`)?.classList.contains('active')));renderM22Extras();}
  function renderTraining(){
    {const w=autoTempoWarning(),el=$('autoTempoWarning');if(el){el.textContent=w;el.classList.toggle('hidden',!w);}}
    const t=state.training;$$('[data-toggle]').forEach(btn=>{const k=btn.dataset.toggle;btn.classList.toggle('on',!!t[k]);btn.setAttribute('aria-pressed',String(!!t[k]));btn.setAttribute('aria-label',`${btn.closest('.training-row')?.querySelector('.training-row-copy strong')?.textContent||k} ${t[k]?'켜짐':'꺼짐'}`);const body=document.querySelector(`[data-body="${k}"]`);if(body)body.classList.toggle('hidden',!t[k]);btn.closest('.training-row')?.classList.toggle('enabled',!!t[k]);});
    $('randomMute').value=t.randomMute;$('randomMuteOut').textContent=`${t.randomMute}%`;setRangeStyle($('randomMute'),0,90,t.randomMute);
    $('gradualTarget').value=t.gradualTarget;$('gradualTargetOut').textContent=`${t.gradualTarget}% 목표`;setRangeStyle($('gradualTarget'),10,100,t.gradualTarget);
    $$('#tempoMode button').forEach(b=>b.classList.toggle('selected',b.dataset.mode===t.tempoMode));$$('#gradualSeconds button').forEach(b=>b.classList.toggle('selected',Number(b.dataset.sec)===t.gradualSeconds));$$('#timerMinutes button').forEach(b=>b.classList.toggle('selected',Number(b.dataset.min)===t.timerMinutes));
    const vals={soundBars:t.soundBars,muteBars:t.muteBars,tempoStep:t.tempoStep,everyBars:t.everyBars,targetBpm:t.targetBpm};$$('.stepper').forEach(s=>{const k=s.dataset.stepper;s.querySelector('[data-value]').textContent=k==='everyBars'?`${vals[k]}마디`:k==='tempoStep'?`${t.tempoMode==='down'?'-':'+'}${vals[k]}`:vals[k];});
    const count=['randomMuteEnabled','internalEnabled','autoTempoEnabled','timerEnabled','gradualEnabled'].filter(k=>t[k]).length;$('trainingCount').textContent=count;$('trainingCount').classList.toggle('hidden',count===0);$('trainingList').classList.toggle('hidden',!trainingExpanded);$('trainingToggle').setAttribute('aria-expanded',String(trainingExpanded));$('trainingChevron').textContent=trainingExpanded?'⌃':'⌄';
  }
  function renderSound(){
    const g=$('soundGrid');g.innerHTML='';Object.entries(SOUND_LABELS).forEach(([key,label])=>{const b=document.createElement('button');b.dataset.sound=key;b.className=`sound-card card ${state.sound===key?'selected':''}`;b.innerHTML=`<span class="sound-symbol">${key==='basic'?'◉':'♪'}</span><strong>${label}</strong><span>${state.sound===key?'✓ 사용 중':key==='basic'?'녹음 샘플 · 강/약/일반':'미리듣기'}</span>`;b.onclick=async()=>{captureUndo('음색 변경');
      // v0.18: switching to the recorded kit mid-playback must not play a few
      // synth fallback clicks first — decode the WAVs, then swap at a beat.
      if(key==='basic'&&playing&&!basicSamplesReady()){try{await Promise.race([loadBasicSamples(),new Promise(r=>setTimeout(r,BASIC_SAMPLE_WAIT_MS))]);}catch{}}
      const boundary=liveChangeBoundary();state.sound=key;persist();if(boundary)rescheduleLiveRhythm(boundary,{normalizeFirstClick:true});renderSound();renderCore();await ensureAudio();if(key==='basic')await loadBasicSamples();synthClick(audioCtx.currentTime+.03,key,true,state.volume,'strong',SUBDIVISIONS[state.subdivision]?.bank||1);};g.appendChild(b);});$('volume').value=Math.round(state.volume*100);$('volumeOut').textContent=`${Math.round(state.volume*100)}%`;setRangeStyle($('volume'),10,100,Math.round(state.volume*100));if($('outputBoost')){$('outputBoost').value=Math.round(state.outputBoost*100);$('outputBoostOut').textContent=`${Math.round(state.outputBoost*100)}%${state.outputBoost>=2.5?' ⚠':''}`;setRangeStyle($('outputBoost'),50,400,Math.round(state.outputBoost*100));$$('#boostPresets [data-boost]').forEach(b=>b.classList.toggle('selected',Number(b.dataset.boost)===state.outputBoost));}
  }

  function applyGroovePreset(preset){
    captureUndo('Groove 프리셋');
    // v0.28: while playing, switch click and drums together at one beat (the queued drums used to go on at the old tempo).
    const boundary=liveChangeBoundary(),bpmChanged=!state.ui.bpmLocked&&state.bpm!==preset.bpm,meterChanged=!state.meterChainEnabled&&(state.beatsPerBar!==4||state.denominator!==4);
    if(bpmChanged){state.bpm=preset.bpm;bpmVisualQueue=[];if(playing){const t=state.training;sessionBaseBpm=preset.bpm;tempoDir=t.tempoMode==='down'||(t.tempoMode==='pyramid'&&t.targetBpm<preset.bpm)?-1:1;}}
    state.groove.genreEnabled=true;state.playbackMode='both';state.groove.genre=preset.genre;selectedGenre=preset.genre;state.groove.selectedName=preset.name;state.groove.kit=preset.kit;state.groove.swing=preset.swing;
    const base=makeDefaultDrums();DRUM_INSTRUMENTS.forEach(([key])=>{base[key].pattern=steps(...(preset.p[key]||[]));base[key].muted=false;});state.groove.instruments=base;
    let meterNote='';if(meterChanged){state.beatsPerBar=4;state.denominator=4;state.pattern=normalizePattern(state.pattern,4);meterNote=' · 4/4 패턴이라 박자를 4/4로 맞췄습니다';}
    if(state.ui.bpmLocked&&state.bpm!==preset.bpm)meterNote+=` · BPM 잠금으로 ${state.bpm} 유지`;
    persist();if(boundary)rescheduleLiveRhythm(meterChanged?{...boundary,beat:0}:boundary,{normalizeFirstClick:!meterChanged});
    if(bpmChanged)try{document.dispatchEvent(new CustomEvent('beatronome:bpm-change',{detail:{bpm:state.bpm}}));}catch{}
    renderAll();notify(`${preset.genre} · ${preset.name} 적용${meterNote}`);
  }
  function renderGroove(){
    const enabled=state.groove.genreEnabled!==false;
    const genres=[...new Set(GROOVE_PRESETS.map(p=>p.genre))],chips=$('genreChips');chips.innerHTML='';
    const none=document.createElement('button');none.textContent='없음 · 메트로놈만';none.className=!enabled?'selected genre-none':'';none.onclick=()=>{if(playing)stop();state.groove.genreEnabled=false;state.playbackMode='metro';persist();renderGroove();renderCore();notify('장르 없이 메트로놈만 재생합니다.');};chips.appendChild(none);
    genres.forEach(g=>{const b=document.createElement('button');b.textContent=g;b.className=enabled&&g===selectedGenre?'selected':'';b.onclick=()=>{state.groove.genreEnabled=true;selectedGenre=g;state.groove.genre=g;persist();renderGroove();renderCore();};chips.appendChild(b);});
    const grid=$('groovePresetGrid');grid.innerHTML='';
    if(!enabled){grid.innerHTML='<div class="genre-off-card"><strong>PURE METRONOME</strong><span>장르·드럼 패턴을 사용하지 않고 클릭 메트로놈만 재생합니다.<br>기존 Groove 설정은 그대로 보관됩니다.</span></div>';}
    else GROOVE_PRESETS.filter(p=>p.genre===selectedGenre).forEach(p=>{const b=document.createElement('button');b.className=`groove-preset-card${state.groove.selectedName===p.name&&state.groove.genre===p.genre?' selected':''}`;b.innerHTML=`<strong>${p.name}</strong><span>${p.bpm} BPM · ${DRUM_KITS[p.kit]}${p.swing?` · Swing ${p.swing}`:''}</span>`;b.onclick=()=>applyGroovePreset(p);grid.appendChild(b);});
    $$('#playbackMode button').forEach(b=>{const isMetro=b.dataset.playback==='metro';b.disabled=!enabled&&!isMetro;b.classList.toggle('selected',b.dataset.playback===state.playbackMode);});
    $('grooveStatusBadge').textContent=!enabled?'METRO ONLY':state.playbackMode.toUpperCase();$('selectedGrooveName').textContent=!enabled?'장르 없음 · 메트로놈만':`${state.groove.genre} · ${state.groove.selectedName||'Custom'}`;
    $('grooveControlsCard')?.classList.toggle('hidden',!enabled);$('sequencerCard')?.classList.toggle('hidden',!enabled);
    const kit=$('drumKit');if(!kit.options.length)Object.entries(DRUM_KITS).forEach(([k,v])=>{const o=document.createElement('option');o.value=k;o.textContent=v;kit.appendChild(o);});kit.value=state.groove.kit;
    const controls=[['drumVolume',0,100,Math.round(state.groove.volume*100),'drumVolumeOut','%'],['swingAmount',0,75,state.groove.swing,'swingAmountOut','%'],['humanizeAmount',0,100,state.groove.humanize,'humanizeAmountOut','%'],['drumDropout',0,80,state.groove.dropout,'drumDropoutOut','%']];controls.forEach(([id,min,max,val,out,sfx])=>{$(id).value=val;$(out).textContent=`${val}${sfx}`;setRangeStyle($(id),min,max,val);});
    if(enabled)renderSequencer();
  }
  function renderSequencer(){
    const wrap=$('sequencer');wrap.innerHTML='';
    const header=document.createElement('div');header.className='seq-header-row';header.innerHTML='<div class="seq-spacer">INSTRUMENT</div><div class="seq-grid seq-numbers">'+Array.from({length:16},(_,i)=>`<span class="${[0,4,8,12].includes(i)?'downbeat':''}">${i+1}</span>`).join('')+'</div>';wrap.appendChild(header);
    DRUM_INSTRUMENTS.forEach(([key,label])=>{const inst=state.groove.instruments[key];const row=document.createElement('div');row.className='seq-row';const controls=document.createElement('div');controls.className='seq-inst-controls';controls.innerHTML=`<strong>${label}</strong><div class="seq-inst-tools"><button class="seq-mute ${inst.muted?'on':''}" title="Mute">M</button><input class="seq-vol" type="range" min="0" max="100" step="5" value="${Math.round(inst.volume*100)}" title="Volume"><span>${Math.round(inst.volume*100)}</span></div>`;controls.querySelector('.seq-mute').onclick=()=>{inst.muted=!inst.muted;persist();renderSequencer();};const vol=controls.querySelector('.seq-vol');vol.oninput=e=>{inst.volume=Number(e.target.value)/100;controls.querySelector('.seq-inst-tools span').textContent=e.target.value;persist();};
      const sg=document.createElement('div');sg.className='seq-grid';inst.pattern.forEach((on,i)=>{const b=document.createElement('button');b.className=`seq-step${on?' on':''}${[0,4,8,12].includes(i)?' downbeat':''}${currentDrumStep===i&&playing?' current':''}`;b.dataset.step=i;b.dataset.instrument=key;b.setAttribute('aria-label',`${label} ${i+1}번째 칸`);b.setAttribute('aria-pressed',String(!!on));b.onclick=()=>{inst.pattern[i]=inst.pattern[i]?0:1;state.groove.selectedName='Custom';persist();b.classList.toggle('on',!!inst.pattern[i]);b.setAttribute('aria-pressed',String(!!inst.pattern[i]));$('selectedGrooveName').textContent=`${state.groove.genre} · Custom`;};sg.appendChild(b);});row.append(controls,sg);wrap.appendChild(row);});
  }
  function updateDrumStepVisual(){document.querySelectorAll('.seq-step').forEach(el=>el.classList.toggle('current',playing&&Number(el.dataset.step)===currentDrumStep));}

  const NOTE_NAMES=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
  function noteName(midi){midi=Math.round(midi);return `${NOTE_NAMES[(midi%12+12)%12]}${Math.floor(midi/12)-1}`;}
  function midiFreq(midi,a4=440){return a4*Math.pow(2,(midi-69)/12);}
  function getInstrumentTunings(inst=state.tuner.instrument){return TUNINGS[inst]||[];}
  function ensureTunerSelection(){
    const inst=state.tuner.instrument;if(inst==='chromatic')return;
    const list=getInstrumentTunings(inst),valid=list.some(x=>x[0]===state.tuner.tuning)||state.tuner.tuning==='custom';
    if(!valid)state.tuner.tuning=list[0]?.[0]||'standard';
    if(!state.tuner.custom[inst])state.tuner.custom[inst]=(list[0]?.[2]||[]).slice();
  }
  function currentTuningNotes(){
    ensureTunerSelection();if(state.tuner.instrument==='chromatic')return[];
    if(state.tuner.tuning==='custom')return state.tuner.custom[state.tuner.instrument]||[];
    return (getInstrumentTunings().find(x=>x[0]===state.tuner.tuning)?.[2]||[]).slice();
  }
  function currentTuningName(){if(state.tuner.instrument==='chromatic')return'Chromatic';if(state.tuner.tuning==='custom')return'Custom';return getInstrumentTunings().find(x=>x[0]===state.tuner.tuning)?.[1]||'Standard';}
  function renderTuner(){
    if(!$('tunerInstrument'))return;ensureTunerSelection();$('tunerInstrument').value=state.tuner.instrument;$('tunerAValue').textContent=`${state.tuner.referenceA} Hz`;if($('tunerSettingsSummary'))$('tunerSettingsSummary').textContent=`${state.tuner.referenceA} Hz`;if($('tunerDisplayMode'))$('tunerDisplayMode').value=state.tuner.displayMode;if($('tunerSensitivity'))$('tunerSensitivity').value=state.tuner.sensitivity;if($('tunerNoiseGate')){$('tunerNoiseGate').value=state.tuner.noiseGate;$('tunerNoiseGateOut').textContent=state.tuner.noiseGate;}if($('strobeLane'))$('strobeLane').classList.toggle('hidden',state.tuner.displayMode!=='strobe');
    const wrap=$('tuningSelectWrap'),sel=$('tunerTuning');wrap.classList.toggle('hidden',state.tuner.instrument==='chromatic');sel.innerHTML='';
    if(state.tuner.instrument!=='chromatic'){
      getInstrumentTunings().forEach(([id,name])=>{const o=document.createElement('option');o.value=id;o.textContent=name;sel.appendChild(o);});const c=document.createElement('option');c.value='custom';c.textContent='Custom';sel.appendChild(c);sel.value=state.tuner.tuning;
    }
    $('tuningTitle').textContent=currentTuningName();if($('tunerInstrumentBadge'))$('tunerInstrumentBadge').textContent=`${TUNER_INSTRUMENTS[state.tuner.instrument]||'Chromatic'} · ${currentTuningName()}`;document.body.classList.toggle('tuner-bass',state.tuner.instrument.startsWith('bass'));document.body.classList.toggle('tuner-guitar',state.tuner.instrument==='electric'||state.tuner.instrument==='acoustic');const notes=currentTuningNotes(),grid=$('tunerStrings');grid.innerHTML='';
    if(state.tuner.instrument==='chromatic'){grid.innerHTML='<div class="empty-state" style="grid-column:1/-1;padding:28px 18px"><strong>Chromatic Mode</strong><span>특정 줄에 제한하지 않고 가장 가까운 반음으로 튜닝합니다.</span></div>';}else{
      const total=notes.length;notes.forEach((m,i)=>{const b=document.createElement('button');b.className=`tuner-string${i===tunerActiveString?' active':''}`;b.innerHTML=`<em>${total-i}현</em><strong>${NOTE_NAMES[(m%12+12)%12]}</strong><span>${noteName(m)}<i class="tuner-string-hz"> · ${midiFreq(m,state.tuner.referenceA).toFixed(1)} Hz</i></span>`;b.onclick=()=>playReferenceTone(m,i);grid.appendChild(b);});
    }
    $('customTuningCard').classList.toggle('hidden',state.tuner.instrument==='chromatic'||state.tuner.tuning!=='custom');const custom=$('customTuningList');custom.innerHTML='';
    if(state.tuner.instrument!=='chromatic'&&state.tuner.tuning==='custom')notes.forEach((m,i)=>{const row=document.createElement('div');row.className='custom-tune-row';row.innerHTML=`<span>${notes.length-i}현</span><div class="custom-tune-step"><button data-d="-1">−</button><strong>${noteName(m)}</strong><button data-d="1">＋</button></div>`;row.querySelectorAll('button').forEach(b=>b.onclick=()=>{state.tuner.custom[state.tuner.instrument][i]=clamp(m+Number(b.dataset.d),12,84);persist();renderTuner();});custom.appendChild(row);});
  }
  // v0.21: tuner reference tones. A pure sine at the fundamental was inaudible
  // on phone/tablet speakers for bass strings (B0 31 Hz, E1 41 Hz, even E2
  // 82 Hz is weak) — only the attack "thump" was heard. A plucked-string tone
  // made of exact harmonics (PeriodicWave, so the period stays exactly 1/f for
  // tuning) lets small speakers carry the pitch through its overtones.
  let referenceVoice=null;
  function scheduleReferencePluck(ctx,dest,when,freq,low){
    const nyq=ctx.sampleRate/2,maxN=Math.max(1,Math.min(low?32:24,Math.floor(nyq*.9/freq)));
    const real=new Float32Array(maxN+1),imag=new Float32Array(maxN+1),pick=low?.2:.13;
    for(let n=1;n<=maxN;n++){
      // bass: strong 2nd-8th partials carry pitch on small speakers; guitar: brighter 1/n^0.9
      const base=low?(n===1?1:.95/Math.pow(n,.55)):1/Math.pow(n,.9);
      imag[n]=base*(Math.abs(Math.sin(Math.PI*n*pick))*.85+.15); // pluck position
    }
    const osc=ctx.createOscillator(),lp=ctx.createBiquadFilter(),g=ctx.createGain();
    osc.setPeriodicWave(ctx.createPeriodicWave(real,imag));osc.frequency.value=freq;
    const dur=low?2.6:2.0,peak=low?.5:.4;
    lp.type='lowpass';lp.Q.value=.5;
    lp.frequency.setValueAtTime(Math.min(nyq*.9,Math.max(low?1400:2600,freq*(low?30:16))),when);
    lp.frequency.exponentialRampToValueAtTime(Math.min(nyq*.9,Math.max(low?450:600,freq*(low?9:5))),when+dur*.8);
    g.gain.setValueAtTime(.0001,when);g.gain.linearRampToValueAtTime(peak,when+.006);
    g.gain.exponentialRampToValueAtTime(peak*.42,when+.35);g.gain.exponentialRampToValueAtTime(.0001,when+dur);
    osc.connect(lp).connect(g).connect(dest);osc.start(when);osc.stop(when+dur+.03);
    return {osc,nodes:[lp,g],gain:g};
  }
  function referenceToneIsLow(midi){return midi<48||String(state.tuner.instrument||'').startsWith('bass');}
  async function playReferenceTone(midi,index=-1){
    await ensureAudio();const when=audioCtx.currentTime+.02;
    // A new tap replaces the ringing previous note instead of stacking on it.
    if(referenceVoice){try{referenceVoice.gain.gain.cancelScheduledValues(when);referenceVoice.gain.gain.setTargetAtTime(.0001,when,.012);referenceVoice.osc.stop(when+.08);}catch{}}
    const v=scheduleReferencePluck(audioCtx,master,when,midiFreq(midi,state.tuner.referenceA),referenceToneIsLow(midi));
    referenceVoice=v;releaseWhenDone([v.osc],v.nodes);v.osc.addEventListener('ended',()=>{if(referenceVoice===v)referenceVoice=null;});
    tunerActiveString=index;renderTuner();setTimeout(()=>{if(!tunerStream){tunerActiveString=-1;renderTuner();}},850);
  }
  // QA hook: render a reference tone offline (no speaker) for automated checks.
  // QA: render one click voice offline (no audible output). Swaps the scheduler's context for the duration of the call.
  async function renderClickForQa(sound,role='normal',sampleRate=48000,secs=.25){
    const ctx=new (window.OfflineAudioContext||window.webkitOfflineAudioContext)(1,Math.round(sampleRate*secs),sampleRate);
    const saved=[audioCtx,master,noiseCache];audioCtx=ctx;master=ctx.destination;noiseCache=null;
    try{synthClick(.01,sound,role==='strong',state.volume*(role==='weak'?.38:role==='strong'?1.18:.86),role,SUBDIVISIONS[state.subdivision]?.bank||1);}finally{[audioCtx,master,noiseCache]=saved;}
    return Array.from((await ctx.startRendering()).getChannelData(0));
  }
  async function renderReferenceToneForQa(midi,sampleRate=48000,secs=1.2){
    const ctx=new (window.OfflineAudioContext||window.webkitOfflineAudioContext)(1,Math.round(sampleRate*secs),sampleRate);
    scheduleReferencePluck(ctx,ctx.destination,0,midiFreq(midi,state.tuner.referenceA),referenceToneIsLow(midi));
    return Array.from((await ctx.startRendering()).getChannelData(0));
  }
  function detectPitch(buffer,sampleRate){
    let rms=0;for(let i=0;i<buffer.length;i++)rms+=buffer[i]*buffer[i];rms=Math.sqrt(rms/buffer.length);const gate=(state.tuner.noiseGate||8)/1000;if(rms<gate)return null;
    const ds=2,n=Math.floor(buffer.length/ds),x=new Float32Array(n);for(let i=0;i<n;i++)x[i]=buffer[i*ds];const sr=sampleRate/ds;
    const minLag=Math.max(2,Math.floor(sr/1200)),maxLag=Math.min(n-2,Math.floor(sr/20)),limit=Math.min(n-maxLag,1800);if(limit<128)return null;
    const diff=new Float32Array(maxLag+1),cmnd=new Float32Array(maxLag+1);let running=0,best=-1;
    for(let tau=1;tau<=maxLag;tau++){let d=0;for(let i=0;i<limit;i++){const v=x[i]-x[i+tau];d+=v*v;}diff[tau]=d;running+=d;cmnd[tau]=running?d*tau/running:1;}
    const threshold=state.tuner.sensitivity==='high'?.22:state.tuner.sensitivity==='low'?.11:.16;for(let tau=minLag;tau<maxLag-1;tau++){if(cmnd[tau]<threshold){while(tau+1<maxLag&&cmnd[tau+1]<cmnd[tau])tau++;best=tau;break;}}
    if(best<0){let min=1;for(let tau=minLag;tau<=maxLag;tau++)if(cmnd[tau]<min){min=cmnd[tau];best=tau;}if(min>.28)return null;}
    const a=cmnd[Math.max(1,best-1)],b=cmnd[best],c=cmnd[Math.min(maxLag,best+1)],den=(a-2*b+c);const shift=Math.abs(den)>1e-6?.5*(a-c)/den:0;const lag=best+clamp(shift,-1,1),freq=sr/lag;return freq>=20&&freq<=1200?freq:null;
  }
  function nearestTunerTarget(freq){
    const ref=state.tuner.referenceA;
    if(state.tuner.instrument==='chromatic'){
      const midi=Math.round(69+12*Math.log2(freq/ref));
      return{midi,index:-1,freq:midiFreq(midi,ref),baseMidi:midi,octaveShift:0};
    }
    // Instrument mode is octave-aware: a string's 12th/24th-fret octave must still
    // resolve to that same string instead of being compared only with open strings.
    const notes=currentTuningNotes();
    let best={midi:notes[0],baseMidi:notes[0],index:0,octaveShift:0,d:Infinity,freq:midiFreq(notes[0],ref)};
    notes.forEach((openMidi,i)=>{
      for(let octaveShift=0;octaveShift<=4;octaveShift++){
        const midi=openMidi+12*octaveShift;
        if(midi>100)break;
        const f=midiFreq(midi,ref),d=Math.abs(1200*Math.log2(freq/f));
        // If two strings produce exactly the same pitch, prefer the candidate closer
        // to its open-string register. This keeps open/high strings intuitive.
        if(d<best.d-.01||(Math.abs(d-best.d)<=.01&&octaveShift<best.octaveShift)){
          best={midi,baseMidi:openMidi,index:i,octaveShift,d,freq:f};
        }
      }
    });
    return best;
  }
  let tunerPitchHistory=[];
  function stabilizeTunerFrequency(freq){
    if(!Number.isFinite(freq)||freq<=0){tunerPitchHistory=[];return null;}
    const last=tunerPitchHistory.at(-1);
    // Break the window on actual note changes; do not smear across notes.
    if(last&&Math.abs(1200*Math.log2(freq/last))>180)tunerPitchHistory=[];
    tunerPitchHistory.push(freq);if(tunerPitchHistory.length>5)tunerPitchHistory.shift();
    const sorted=[...tunerPitchHistory].sort((a,b)=>a-b);
    return sorted[Math.floor(sorted.length/2)];
  }
  function updateTunerDisplay(freq){
    if(!freq){$('tunerFreq').textContent='0.0';$('tunerTargetText').textContent='소리를 기다리는 중';return;}
    const target=nearestTunerTarget(freq),cents=clamp(1200*Math.log2(freq/target.freq),-99,99),fullDisplay=noteName(target.midi),pitchClass=NOTE_NAMES[(target.midi%12+12)%12];
    tunerActiveString=target.index;
    // For guitar/bass, emphasize pitch class so octave harmonics do not look like a
    // completely different target. The detected frequency still remains visible.
    $('tunerNote').textContent=state.tuner.instrument==='chromatic'?fullDisplay:pitchClass;
    $('tunerFreq').textContent=freq.toFixed(1);
    $('tunerCents').textContent=`${Math.abs(cents)<=5?'IN TUNE':cents<0?'LOW':'HIGH'} · ${cents>=0?'+':''}${cents.toFixed(1)} cents`;
    if($('strobeStripes')){$('strobeStripes').style.setProperty('--strobe-speed',`${clamp(Math.abs(cents)/12,.12,3)}s`);$('strobeStripes').style.setProperty('--strobe-dir',cents<0?'-1':'1');$('strobeStripes').classList.toggle('stopped',Math.abs(cents)<=3);}
    $('tunerNeedle').style.left=`${clamp(50+cents,0,100)}%`;$('tunerNeedle').classList.toggle('in-tune',Math.abs(cents)<=5);$('tunerCents').classList.toggle('good',Math.abs(cents)<=5);$('tunerNote').closest('.tuner-display')?.classList.toggle('in-tune',Math.abs(cents)<=5);
    if(state.tuner.instrument==='chromatic')$('tunerTargetText').textContent=`가장 가까운 음 ${fullDisplay}`;
    else{
      const stringNo=currentTuningNotes().length-target.index;
      const fretText=target.octaveShift>0?` · ${target.octaveShift*12}F`:' · OPEN';
      $('tunerTargetText').textContent=`${stringNo}현 ${pitchClass}${fretText} · ${currentTuningName()}`;
    }
    renderTunerStringsOnly();
  }
  function renderTunerStringsOnly(){if(state.tuner.instrument==='chromatic')return;$$('#tunerStrings .tuner-string').forEach((b,i)=>b.classList.toggle('active',i===tunerActiveString));}
  // v0.28: one request at a time. Leaving the tuner, START or a second tap while the permission prompt is open cancels
  // the request, and a microphone granted too late is closed at once (it used to stay on without any control).
  let tunerMicToken=0,tunerMicPending=false;
  const tunerFftSize=()=>state.tuner.instrument.startsWith('bass')?16384:8192;
  async function startTunerMic(){
    if(tunerStream||tunerMicPending)return;if(playing)stop();
    if(!navigator.mediaDevices?.getUserMedia){notify('이 브라우저는 마이크 튜너를 지원하지 않습니다.');return;}
    const token=++tunerMicToken;tunerMicPending=true;
    try{
      await ensureAudio();if(token!==tunerMicToken)return;
      configureIOSAudioSession('play-and-record');
      const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}});
      if(token!==tunerMicToken){stream.getTracks().forEach(t=>t.stop());return;}
      tunerStream=stream;tunerMicPending=false;tunerLogStart=Date.now();
      stream.getTracks().forEach(t=>t.addEventListener('ended',()=>{if(tunerStream===stream){stopTunerMic();notify('마이크 연결이 끊겨 튜너를 정지했습니다.');}}));
      tunerSource=audioCtx.createMediaStreamSource(stream);tunerAnalyser=audioCtx.createAnalyser();tunerAnalyser.fftSize=tunerFftSize();tunerAnalyser.smoothingTimeConstant=.1;tunerSource.connect(tunerAnalyser);
      $('tunerMicState').textContent='MIC ON';$('tunerMicState').classList.add('on');$('toggleTunerMic').textContent='튜너 정지';$('toggleTunerMic').classList.add('on');
      let buf=new Float32Array(tunerAnalyser.fftSize),last=0;
      const loop=ts=>{if(!tunerStream)return;if(ts-last>(state.tuner.instrument.startsWith('bass')?115:95)){if(buf.length!==tunerFftSize()){tunerAnalyser.fftSize=tunerFftSize();buf=new Float32Array(tunerAnalyser.fftSize);}tunerAnalyser.getFloatTimeDomainData(buf);updateTunerDisplay(stabilizeTunerFrequency(detectPitch(buf,audioCtx.sampleRate)));last=ts;}tunerRaf=requestAnimationFrame(loop);};
      tunerRaf=requestAnimationFrame(loop);
    }catch(e){if(token!==tunerMicToken)return;console.warn(e);notify('마이크 권한을 허용해주세요.');stopTunerMic();}
  }
  function stopTunerMic(){tunerMicToken++;tunerMicPending=false;if(tunerLogStart){addPracticeSeconds('tuner',Math.round((Date.now()-tunerLogStart)/1000));tunerLogStart=0;}configureIOSAudioSession('playback');if(tunerRaf)cancelAnimationFrame(tunerRaf);tunerRaf=null;tunerPitchHistory=[];try{tunerSource?.disconnect();}catch{}tunerSource=null;tunerAnalyser=null;if(tunerStream)tunerStream.getTracks().forEach(t=>t.stop());tunerStream=null;tunerActiveString=-1;if($('tunerMicState')){$('tunerMicState').textContent='MIC OFF';$('tunerMicState').classList.remove('on');$('toggleTunerMic').textContent='마이크로 튜닝 시작';$('toggleTunerMic').classList.remove('on');$('tunerTargetText').textContent='목표음을 선택하거나 마이크를 시작하세요';$('tunerNeedle').style.left='50%';$('tunerNeedle').classList.remove('in-tune');$('tunerCents').textContent='0 cents';renderTunerStringsOnly();}}

  function setMiniMode(on){if(!on&&miniMuted)toggleMiniMute();document.body.classList.toggle('mini-mode',!!on);$('settingsModal')?.classList.add('hidden');renderCore();}
  function toggleMiniMute(){miniMuted=!miniMuted;if(master&&audioCtx)master.gain.setTargetAtTime(miniMuted?0:state.outputBoost,audioCtx.currentTime,.015);renderCore();notify(miniMuted?'음소거 · 다시 누르면 소리가 켜집니다.':'음소거를 해제했습니다.');}

  function renderPresets(){
    renderQuickPresets();const list=$('presetList');list.innerHTML='';if(!presets.length){list.innerHTML='<div class="empty-state"><div class="big">☆</div><strong>아직 저장된 프리셋이 없습니다.</strong><span>Meter Chain · Training · Groove 패턴까지 함께 저장됩니다.</span></div>';return;}
    presets.forEach(p=>{const n=deepMerge(defaults,p),a=document.createElement('article');a.className='preset-card card';a.dataset.presetId=p.id;const detail=n.meterChainEnabled&&n.meterChain.length?n.meterChain.slice(0,4).map(m=>`${m.beats}/${m.denominator}${m.repeatBars>1?`×${m.repeatBars}`:''}`).join(' → ')+(n.meterChain.length>4?' → …':''):`${n.beatsPerBar}/${n.denominator}`;const grooveText=n.groove.genreEnabled===false?'Metronome Only':`${n.groove.genre}/${n.groove.selectedName||'Custom'} · ${n.playbackMode.toUpperCase()}`;a.innerHTML=`<button class="preset-main"><div class="preset-bpm">${n.bpm}<small>BPM</small></div><div class="preset-copy"><strong>${escapeHtml(p.name)}${cloudSessionValid()?'<i class="preset-cloud">☁</i>':''}</strong><span>${detail} · ${grooveText}</span></div></button><button class="danger-icon">×</button>`;a.querySelector('.preset-main').onclick=()=>loadPreset(p);a.querySelector('.danger-icon').onclick=()=>{if(!window.confirm(`프리셋 '${p.name}'을(를) 삭제할까요?`))return;cloudDeletePreset(p.id);presets=presets.filter(x=>x.id!==p.id);persistPresets();renderPresets();};list.appendChild(a);});
  }
  function renderAll(){renderCore();renderTraining();renderSound();renderGroove();renderTuner();renderPresets();renderPractice();renderUiExtras();renderKnowledgeMemory();document.dispatchEvent(new CustomEvent('beatronome:rendered'));}

  function configureIOSAudioSession(mode='playback',forceCycle=false){
    try{
      const session=navigator.audioSession;
      if(!session)return;
      // Avoid toggling ambient/playback while starting. On iOS this can
      // interrupt a just-unlocked AudioContext. Explicit recovery can cycle.
      if(forceCycle&&mode==='playback'){
        try{session.type='ambient';}catch{}
        setTimeout(()=>{try{session.type='playback';}catch{}},0);
      }else if(session.type!==mode)session.type=mode;
    }catch{}
  }
  function showAudioRecovery(message){
    audioRecoveryNeeded=true;
    const row=$('audioRecoveryRow');if(row)row.classList.remove('hidden');
    if(message)notify(message);
  }
  function updateAudioRecoveryUi(){
    const row=$('audioRecoveryRow');if(row)row.classList.toggle('hidden',!isIOSDevice()&&!audioRecoveryNeeded);
  }
  function applyOutputBoost(){if(master&&audioCtx&&audioCtx.state!=='closed')master.gain.setTargetAtTime(miniMuted?0:state.outputBoost,audioCtx.currentTime,.012);}
  function releaseAudioContext(){
    const old=audioCtx;
    try{clockWorkletNode?.port.postMessage({type:'stop'});clockWorkletNode?.disconnect();}catch{}
    try{clockWorkletGain?.disconnect();}catch{}
    clockWorkletNode=null;clockWorkletGain=null;clockWorkletLoading=null;
    audioCtx=null;master=null;limiter=null;noiseCache=null;basicLoading=null;
    // No await: next AudioContext must be created inside the user's tap.
    if(old&&old.state!=='closed')Promise.resolve(old.close()).catch(e=>console.warn('Previous audio context close',e));
  }
  function createAudioContext(){
    const Ctx=window.AudioContext||window.webkitAudioContext;
    if(!Ctx)throw new Error('Web Audio unavailable');
    const context=new Ctx({latencyHint:'interactive'});
    audioCtx=context;
    master=context.createGain();master.gain.value=miniMuted?0:state.outputBoost;
    limiter=context.createDynamicsCompressor();
    limiter.threshold.value=-1;limiter.knee.value=3;limiter.ratio.value=8;limiter.attack.value=.001;limiter.release.value=.08;
    master.connect(limiter).connect(context.destination);
    // AudioContext.state can transition to "interrupted" in iOS Safari.
    // Recover scheduling only after the audio rendering thread is running.
    context.addEventListener?.('statechange',()=>{
      if(context!==audioCtx||!playing)return;
      if(context.state==='running'){
        audioRecoveryNeeded=false;updateAudioRecoveryUi();scheduleTick();
      }else if(document.visibilityState==='visible'){
        showAudioRecovery('오디오 출력이 중단되었습니다. 소리 복구를 눌러주세요.');
      }
    });
    // A very short, near-silent source started in the user gesture primes
    // WebKit's audio output. This is not an OS background-play workaround.
    try{
      const src=context.createOscillator(),gain=context.createGain();
      gain.gain.value=.000001;src.connect(gain).connect(context.destination);
      src.start();src.stop(context.currentTime+.02);
    }catch(e){console.warn('Audio unlock primer',e);}
    return context;
  }
  async function resumeAudioContext(context){
    if(context.state==='running')return true;
    if(context.state==='closed')throw new Error('AudioContext is closed');
    // Promise may remain pending on iOS while a call, another app or browser
    // audio-focus restriction holds the session. Don't leave START stuck.
    let resumeResult;
    try{resumeResult=context.resume();}catch(e){throw e;}
    const settled=await Promise.race([
      Promise.resolve(resumeResult).then(()=>true).catch(()=>false),
      new Promise(resolve=>setTimeout(()=>resolve(false),1200))
    ]);
    return settled&&context===audioCtx&&context.state==='running';
  }
  async function ensureAudio(){
    configureIOSAudioSession(tunerStream?'play-and-record':'playback'); // v0.28: a reference tone must not switch the tuner mic off on iOS
    // A newly tapped PLAY is allowed to replace an iOS context that never
    // recovered from an external interruption (rather than only testing
    // for "suspended" as in v0.16.7).
    if(audioCtx?.state==='closed'||(!playing&&isIOSDevice()&&audioCtx?.state==='interrupted'))releaseAudioContext();
    if(!audioCtx)createAudioContext();
    const context=audioCtx;
    if(!await resumeAudioContext(context))throw new Error(`AudioContext not running (${context.state})`);
    applyOutputBoost();
    configureIOSAudioSession(tunerStream?'play-and-record':'playback'); // v0.28: a reference tone must not switch the tuner mic off on iOS
    // Don't block first playback on 18 sequential WAV fetches, which can
    // outlast a Safari user-activation window. synthClick has a fallback.
    if(state.sound==='basic')void loadBasicSamples();
    audioRecoveryNeeded=false;updateAudioRecoveryUi();
  }
  const BASIC_SAMPLE_WAIT_MS=1500;
  function basicSamplesReady(){return Object.keys(basicBuffers).length>=18;}
  async function loadBasicSamples(){
    if(basicSamplesReady())return basicBuffers;
    if(basicLoading)return basicLoading;
    const context=audioCtx;
    if(!context||context.state==='closed')return basicBuffers;
    const roles=['strong','weak','normal'];
    const keys=[];for(let bank=1;bank<=6;bank++)for(const role of roles)keys.push([bank,role]);
    const loading=Promise.all(keys.map(async([bank,role])=>{
      const key=`${bank}:${role}`;
      if(basicBuffers[key])return;
      try{
        const res=await fetch(`./audio/basic/bank${bank}_${role}.wav`,{cache:'force-cache'});
        if(!res.ok)throw new Error(`Basic sample ${key} failed: ${res.status}`);
        const buffer=await context.decodeAudioData(await res.arrayBuffer());
        if(audioCtx===context)basicBuffers[key]=buffer;
      }catch(err){console.warn('Basic sample load',key,err);}
    })).then(()=>basicBuffers).finally(()=>{if(basicLoading===loading)basicLoading=null;});
    basicLoading=loading;
    return loading;
  }
  // v0.21: every click/drum hit builds a small node graph (sources, gains,
  // filters) that was never disconnected. Grooves create ~50 nodes/second;
  // WebKit (iPhone/iPad Safari) does not reliably collect nodes that are still
  // connected, so long Groove sessions could choke the audio thread until the
  // sound dropped out. Disconnect the whole hit once all its sources ended
  // (also fires for hits cancelled with stop()).
  let liveVoiceNodes=0;
  function releaseWhenDone(sources,nodes){
    liveVoiceNodes+=nodes.length+sources.length;
    if(!sources.length){for(const n of nodes){try{n.disconnect();}catch{}}liveVoiceNodes-=nodes.length;return;}
    let left=sources.length,released=false;
    const done=()=>{if(--left>0||released)return;released=true;
      for(const n of sources){try{n.onended=null;n.disconnect();}catch{}}
      for(const n of nodes){try{n.disconnect();}catch{}}
      liveVoiceNodes-=nodes.length+sources.length;};
    for(const src of sources)src.onended=done;
  }
  function noiseBuffer(){if(noiseCache)return noiseCache;const len=Math.max(1,Math.floor(audioCtx.sampleRate*.5)),buf=audioCtx.createBuffer(1,len,audioCtx.sampleRate),data=buf.getChannelData(0);for(let i=0;i<len;i++)data[i]=Math.random()*2-1;noiseCache=buf;return noiseCache;}
  function synthClick(when,sound,accent=false,volume=.8,role=null,bank=1){
    if(!audioCtx||!master)return [];
    const sources=[];sound=normalizeSound(sound);
    if(sound==='basic'){
      const r=role||(accent?'strong':'normal');
      // Keep every downbeat/main beat timbre identical across quarter/8th/triplet/16th modes.
      // Only subdivision (weak) clicks use their subdivision-specific sample bank.
      const sampleBank=r==='weak'?bank:1;
      const buf=basicBuffers[`${sampleBank}:${r}`]||basicBuffers[`1:${r}`];
      if(buf){const src=audioCtx.createBufferSource(),g=audioCtx.createGain();src.buffer=buf;g.gain.value=Math.max(.001,volume);src.connect(g).connect(master);src.start(when);sources.push(src);releaseWhenDone(sources,[g]);return sources;}
    }
    const r=role||(accent?'strong':'normal'),voice=CLICK_VOICES[sound],f=voice?(voice[r]||voice.normal):0;
    const dur=sound==='wood'?.095:sound==='clave'?.075:sound==='digital'?.05:.07;
    const out=audioCtx.createGain(),nodes=[out];out.gain.setValueAtTime(.0001,when);out.gain.exponentialRampToValueAtTime(Math.max(.0002,volume),when+.0015);out.gain.setValueAtTime(Math.max(.0002,volume),when+dur*.45);out.gain.exponentialRampToValueAtTime(.0001,when+dur);out.connect(master);
    const osc=(type,f0,f1,end,gain=1)=>{const o=audioCtx.createOscillator(),g=audioCtx.createGain();nodes.push(g);o.type=type;o.frequency.setValueAtTime(f0,when);if(f1)o.frequency.exponentialRampToValueAtTime(f1,when+end);g.gain.setValueAtTime(gain,when);g.gain.exponentialRampToValueAtTime(.0001,when+end);o.connect(g).connect(out);o.start(when);o.stop(when+end+.02);sources.push(o);};
    const noise=(end,gain=.25,hp=1200)=>{const src=audioCtx.createBufferSource(),flt=audioCtx.createBiquadFilter(),g=audioCtx.createGain();nodes.push(flt,g);src.buffer=noiseBuffer(end);flt.type='highpass';flt.frequency.value=hp;g.gain.setValueAtTime(gain,when);g.gain.exponentialRampToValueAtTime(.0001,when+end);src.connect(flt).connect(g).connect(out);src.start(when);sources.push(src);};
    switch(sound){
      // Wood block: hollow body tone with a slight pitch settle, one inharmonic overtone and a short stick transient.
      case'wood':osc('sine',f,f*.965,.085,.95);osc('sine',f*2.76,f*2.7,.028,.3);noise(.007,.32,2600);break;
      // Clave: bright, pure and very short — cuts through a band.
      case'clave':osc('sine',f,f*.985,.065,1);osc('sine',f*2.1,null,.018,.12);noise(.004,.25,5200);break;
      // Digital: steady pitched beep with a hard edge, like a hardware metronome.
      case'digital':osc('square',f,null,.04,.2);osc('sine',f,null,.045,.55);break;
      // Fallback only while the Basic WAV kit is still loading.
      default:osc('triangle',1900*(accent?1.22:1),800*(accent?1.22:1),.045,.75);noise(.025,.18,2200);
    }
    releaseWhenDone(sources,nodes);
    return sources;
  }

  function rememberMetroSources(time,sources){
    if(!sources?.length)return;
    scheduledMetroSources.push({time,sources});
    const cutoff=(audioCtx?.currentTime||0)-.5;
    if(scheduledMetroSources.length>96)scheduledMetroSources=scheduledMetroSources.filter(x=>x.time>cutoff);
  }
  // QA only: when a test page sets window.__beatronomeQaLog = [], the scheduler records what it plays.
  function qaLog(entry){const log=window.__beatronomeQaLog;if(Array.isArray(log)&&log.length<20000)log.push(entry);}
  function cancelFutureMetroSources(fromTime=null){
    if(!audioCtx){scheduledMetroSources=[];return;}
    const now=fromTime===null?audioCtx.currentTime+.006:fromTime-.002;qaLog({k:'cancel',t:now});
    scheduledMetroSources.forEach(entry=>{
      if(entry.time>now)entry.sources.forEach(node=>{try{node.stop();}catch{}});
    });
    scheduledMetroSources=scheduledMetroSources.filter(entry=>entry.time<=now);
  }
  function changeSubdivisionLive(value){
    const next=Number(value);if(!SUBDIVISIONS[next]||next===state.subdivision)return;
    captureUndo('분할 변경');const boundary=liveChangeBoundary();
    state.subdivision=next;persist();
    if(boundary)rescheduleLiveRhythm(boundary,{normalizeFirstClick:true});
    renderCore();
  }

  function synthDrum(type,when,velocity=1){
    if(!audioCtx||!master)return [];
    const sources=[];const kit=state.groove.kit,h=state.groove.humanize/100;velocity=clamp(velocity*(1+(Math.random()-.5)*.28*h),.15,1.2);const kg=kit==='lofi'?.76:kit==='electronic'?1.02:kit==='brush'?.62:1;
    const out=audioCtx.createGain(),nodes=[out];out.gain.setValueAtTime(Math.max(.0001,state.groove.volume*velocity*kg),when);out.connect(master);
    const osc=(wave,f0,f1,dur,gain=1)=>{const o=audioCtx.createOscillator(),g=audioCtx.createGain();nodes.push(g);o.type=wave;o.frequency.setValueAtTime(f0,when);if(f1)o.frequency.exponentialRampToValueAtTime(Math.max(1,f1),when+dur);g.gain.setValueAtTime(gain,when);g.gain.exponentialRampToValueAtTime(.0001,when+dur);o.connect(g).connect(out);o.start(when);o.stop(when+dur+.03);sources.push(o);};
    const noise=(dur,gain=.5,hp=1000,lp=18000)=>{const src=audioCtx.createBufferSource(),hpF=audioCtx.createBiquadFilter(),lpF=audioCtx.createBiquadFilter(),g=audioCtx.createGain();nodes.push(hpF,lpF,g);src.buffer=noiseBuffer(dur);hpF.type='highpass';hpF.frequency.value=hp;lpF.type='lowpass';lpF.frequency.value=kit==='lofi'?Math.min(lp,6500):lp;g.gain.setValueAtTime(gain,when);g.gain.exponentialRampToValueAtTime(.0001,when+dur);src.connect(hpF).connect(lpF).connect(g).connect(out);src.start(when);sources.push(src);};
    const decayMul=kit==='vintage'?1.18:kit==='electronic'?.82:kit==='brush'?1.35:1;
    if(type==='kick'){const start=kit==='electronic'?165:kit==='jazz'?105:135;const end=kit==='electronic'?52:42;osc('sine',start,end,.16*decayMul,.95);if(kit==='studio'||kit==='funk')noise(.018,.12,1200,6500);}
    else if(type==='snare'){noise((kit==='brush'?.22:.13)*decayMul,kit==='brush'?.55:.72,kit==='brush'?900:1200,kit==='lofi'?5200:12000);osc('triangle',kit==='electronic'?220:185,120,.08,.24);}
    else if(type==='chh'){noise(.045*decayMul,.38,kit==='lofi'?4300:6500,15000);}
    else if(type==='ohh'){noise(.25*decayMul,.34,5200,15000);}
    else if(type==='ride'){noise(.32*decayMul,.22,3800,15000);osc('sine',kit==='jazz'?860:720,null,.27,.12);}
    else if(type==='rim'){noise(.04,.36,1800,11000);osc('triangle',1250,780,.04,.28);}
    else if(type==='clap'){noise(.09,.46,900,11000);}
    else if(type==='cowbell'){osc('square',560,null,.13,.28);osc('square',845,null,.11,.20);}
    releaseWhenDone(sources,nodes);
    return sources;
  }

  function rememberDrumSources(time,sources){
    if(!sources?.length)return;
    scheduledDrumSources.push({time,sources});
    const cutoff=(audioCtx?.currentTime||0)-.5;
    if(scheduledDrumSources.length>500)scheduledDrumSources=scheduledDrumSources.filter(e=>e.time>cutoff);
  }
  function cancelFutureDrumSources(fromTime=null){
    if(!audioCtx){scheduledDrumSources=[];return;}
    const now=fromTime===null?audioCtx.currentTime+.006:fromTime-.002;
    scheduledDrumSources.forEach(e=>{if(e.time>now)e.sources.forEach(src=>{try{src.stop();}catch{}});});
    scheduledDrumSources=scheduledDrumSources.filter(e=>e.time<=now);
  }
  // v0.24 Groove fixes:
  //  - The 16-step pattern is a 4/4 bar of 16th notes. Steps now always last a 16th of a quarter note, so drums
  //    stay in time with the click in 3/4, 5/4, 6/8, 7/8 … (the bar plays pattern steps 0..n-1, repeating after 16).
  //    v0.23 stretched/squeezed all 16 steps over any bar, e.g. in 3/4 the drums ran 4/3 faster than the click.
  //  - Swing moves the off-beats toward triplet positions: the 8th upbeat (step 2 of a beat) up to 2/3 of a 16th
  //    later, the 16th off-beats (steps 1 and 3) up to 1/3 later. v0.23 delayed only odd steps, so jazz/shuffle
  //    upbeats written on step 3 landed at 83 % of the beat instead of the triplet 67 %.
  function drumStepsInBar(barDuration){const q=60/state.bpm;return Math.max(1,Math.round(barDuration/(q/4)));}
  function swingOffset(step,amount){const r=clamp(amount/75,0,1),q=step%4;return q===2?r*2/3:(q===1||q===3)?r/3:0;}
  function scheduleDrumBar(barStart,barDuration,fromStep=0){
    if(!['drum','both'].includes(state.playbackMode))return;const g=state.groove,total=drumStepsInBar(barDuration),stepDur=barDuration/total,h=g.humanize/100;
    for(let s=Math.max(0,fromStep);s<total;s++){
      const ps=s%16;
      let t=barStart+(s+swingOffset(s,g.swing))*stepDur+(Math.random()-.5)*.012*h;t=Math.max(barStart,t);drumVisualQueue.push({time:t,step:ps});
      DRUM_INSTRUMENTS.forEach(([key])=>{const inst=g.instruments[key];if(!inst||inst.muted||!inst.pattern[ps])return;if(g.dropout>0&&Math.random()*100<g.dropout)return;rememberDrumSources(t,synthDrum(key,t,inst.volume));});
    }
  }

  function scheduleStep(time){
    const t=state.training,meter=getPlaybackMeter(),subInfo=SUBDIVISIONS[state.subdivision]||SUBDIVISIONS[1],count=subInfo.count,chainIndex=state.meterChainEnabled?playbackChainIndex:-1,chainBar=state.meterChainEnabled?playbackChainBarCount:0,step=stepIndex,beat=Math.floor(step/count),sub=step%count,isMain=sub===0,backbeat=state.clickBeats==='backbeat'&&meter.beats>1,mask=backbeat?subInfo.mask.map((x,i)=>i?0:x):subInfo.mask,pat=backbeat&&beat%2===0?'mute':meter.pattern[beat]||'normal',subAudible=!!mask[sub];
    const beatDuration=(60/state.bpm)*(4/meter.denominator);
    trackScheduledClock(time,beatDuration/count);
    if(step===0)scheduleDrumBar(time,beatDuration*meter.beats);
    let audible=pat!=='mute'&&subAudible,trainingMuted=false;if(t.internalEnabled){const cycle=Math.max(1,t.soundBars+t.muteBars),phase=barIndex%cycle;if(phase>=t.soundBars)trainingMuted=true;}
    let mutePct=t.randomMuteEnabled?t.randomMute:0;if(t.gradualEnabled){const sec=Math.max(0,audioCtx.currentTime-startTime),ratio=clamp(sec/Math.max(1,t.gradualSeconds),0,1);mutePct=Math.max(mutePct,t.gradualTarget*ratio);}if(audible&&!trainingMuted&&mutePct>0&&Math.random()*100<mutePct)trainingMuted=true;audible=audible&&!trainingMuted;
    if(audible&&['metro','both'].includes(state.playbackMode)){
      // A live BPM/subdivision edit should not synthesize a one-off strong
      // sample for the FIRST resumed click. Use the same normal click as the
      // following main beats, then restore explicit user Accent(A) patterns.
      const neutralizeFirst=isMain&&normalizeNextMainClick;
      const role=isMain?(neutralizeFirst?'normal':pat==='accent'?'strong':'normal'):'weak';
      if(neutralizeFirst)normalizeNextMainClick=false;
      const roleGain=role==='strong'?1.18:role==='normal'?.86:.38;
      rememberMetroSources(time,synthClick(time,state.sound,role==='strong',state.volume*roleGain,role,subInfo.bank));
    }
    qaLog({k:'step',t:time,beat,sub,main:isMain,aud:audible&&['metro','both'].includes(state.playbackMode),pat,bpm:state.bpm,den:meter.denominator,beats:meter.beats,count,mask:mask.join(''),bar:barIndex,chain:chainIndex,tm:trainingMuted});
    if(isMain)visualQueue.push({time,beat,chainIndex,chainBar,bar:barIndex});stepIndex++;const perBar=meter.beats*count;
    if(stepIndex>=perBar){stepIndex=0;barIndex++;
      if(state.meterChainEnabled&&state.meterChain.length){playbackChainBarCount++;const repeat=Math.max(1,Number(meter.repeatBars)||1);if(playbackChainBarCount>=repeat){playbackChainBarCount=0;playbackChainIndex=(playbackChainIndex+1)%state.meterChain.length;}}
      if(t.autoTempoEnabled&&barIndex>lastAutoTempoBar&&barIndex%Math.max(1,t.everyBars)===0){lastAutoTempoBar=barIndex;const next=nextAutoTempoBpm();if(next!==state.bpm)setBpm(next,{visualAt:time+(60/clamp(Math.round(next),BPM_MIN,BPM_MAX))*(4/meter.denominator)/count});} // the scheduler advances to the next bar with the NEW tempo
    }
    return meter;
  }

  function ensureClockDrivers(){
    if(!audioCtx)return;
    // AudioWorklet callbacks are driven by the audio renderer, rather than a
    // visibility-throttled window.setTimeout timer. They only ask the main
    // thread to prepare future audio nodes; actual clicks remain Web Audio.
    if(!clockWorkletNode&&!clockWorkletLoading&&audioCtx.audioWorklet&&window.AudioWorkletNode){
      const workletContext=audioCtx;
      clockWorkletLoading=workletContext.audioWorklet.addModule('./audio-clock-worklet.js?v=0.34')
        .then(()=>{
          if(audioCtx!==workletContext||clockWorkletNode)return;
          clockWorkletNode=new AudioWorkletNode(audioCtx,'beatronome-audio-clock');
          clockWorkletGain=audioCtx.createGain();clockWorkletGain.gain.value=0;
          clockWorkletGain.connect(audioCtx.destination);
          if(playing)clockWorkletNode.connect(clockWorkletGain);
          clockWorkletNode.port.onmessage=()=>{if(playing){clockDriver='audio-worklet';scheduleTick();}};
          if(playing)clockWorkletNode.port.postMessage({type:'start'});
        })
        .catch(err=>{console.warn('Audio clock worklet unavailable, using fallbacks',err);})
        .finally(()=>{if(audioCtx===workletContext)clockWorkletLoading=null;});
    }
    if(!clockWorker&&typeof Worker!=='undefined'){
      try{clockWorker=new Worker('./clock-worker.js?v=0.34');
        clockWorker.onmessage=()=>{if(playing){if(clockDriver!=='audio-worklet')clockDriver='worker';scheduleTick();}};
        clockWorker.onerror=e=>{console.warn('Scheduler worker unavailable',e.message);clockWorker?.terminate();clockWorker=null;};
      }catch(e){console.warn('Scheduler worker unavailable',e);}
    }
    if(clockWorkletNode&&clockWorkletGain){try{clockWorkletNode.disconnect();}catch{}clockWorkletNode.connect(clockWorkletGain);}
    clockWorkletNode?.port.postMessage({type:'start'});
    clockWorker?.postMessage({type:'start'});
  }
  // v0.25 Auto Tempo: one rule for both scheduler paths. It only ever moves ONE step toward the target.
  // v0.24 and earlier used min(target, bpm+step) for '증가': with a target BELOW the current tempo
  // (e.g. 110 → target 60) the first change jumped straight down to the target, so '증가' made it slower.
  function nextAutoTempoBpm(){
    const t=state.training,step=Math.max(1,Math.abs(Number(t.tempoStep)||1)),bpm=state.bpm,target=clamp(Math.round(Number(t.targetBpm)||bpm),BPM_MIN,BPM_MAX);
    if(t.tempoMode==='down')return bpm>target?Math.max(target,bpm-step):bpm;
    if(t.tempoMode==='pyramid'){
      const lo=Math.min(sessionBaseBpm,target),hi=Math.max(sessionBaseBpm,target);if(lo===hi)return bpm;
      let next=bpm+step*tempoDir;
      if(next>=hi){next=hi;tempoDir=-1;}else if(next<=lo){next=lo;tempoDir=1;}
      return next;
    }
    return bpm<target?Math.min(target,bpm+step):bpm;
  }
  function autoTempoWarning(){
    const t=state.training;if(!t.autoTempoEnabled)return '';
    if(t.tempoMode==='up'&&t.targetBpm<=state.bpm)return `목표 ${t.targetBpm} BPM이 현재 ${state.bpm} BPM보다 낮아 '증가'가 진행되지 않습니다. 목표를 올리거나 '감소'를 고르세요.`;
    if(t.tempoMode==='down'&&t.targetBpm>=state.bpm)return `목표 ${t.targetBpm} BPM이 현재 ${state.bpm} BPM보다 높아 '감소'가 진행되지 않습니다. 목표를 내리거나 '증가'를 고르세요.`;
    return '';
  }
  function advanceMissedStep(){
    const meter=getPlaybackMeter(),sub=(SUBDIVISIONS[state.subdivision]||SUBDIVISIONS[1]);
    stepIndex++;
    if(stepIndex>=meter.beats*sub.count){
      stepIndex=0;barIndex++;
      if(state.meterChainEnabled&&state.meterChain.length){
        playbackChainBarCount++;
        if(playbackChainBarCount>=Math.max(1,Number(meter.repeatBars)||1)){
          playbackChainBarCount=0;playbackChainIndex=(playbackChainIndex+1)%state.meterChain.length;
        }
      }
      const t=state.training;
      if(t.autoTempoEnabled&&barIndex>lastAutoTempoBar&&barIndex%Math.max(1,t.everyBars)===0){lastAutoTempoBar=barIndex;
        const next=nextAutoTempoBpm();if(next!==state.bpm)setBpm(next);
      }
    }
    return (60/state.bpm)*(4/meter.denominator)/sub.count;
  }
  function scheduleTick(){
    settleDeadlines();
    if(scheduleBusy||!playing||!audioCtx||audioCtx.state!=='running')return;
    scheduleBusy=true;
    try{
      const now=audioCtx.currentTime;
      // v0.21: no animation frames run while hidden, so drain stale visual
      // events here (they used to pile up for the whole background session).
      if(document.hidden){const cut=now-.5;if(visualQueue.length>64)visualQueue=visualQueue.filter(e=>e.time>cut);if(drumVisualQueue.length>128)drumVisualQueue=drumVisualQueue.filter(e=>e.time>cut);
        if(bpmVisualQueue.length&&bpmVisualQueue[0].time<=now){const due=bpmVisualQueue.filter(e=>e.time<=now);bpmVisualQueue=bpmVisualQueue.filter(e=>e.time>now);updateBpmUiOnly(due[due.length-1].bpm);}}
      // An inactive window may only receive a timer once a second. Pre-buffer
      // complete metronome beats into the audio timeline before that occurs.
      // Auto Tempo uses a shorter horizon to avoid showing a future BPM early.
      const horizon=document.hidden?(state.training.autoTempoEnabled?1.0:3.0):.32;
      if(nextNoteTime<now-.10){
        clockRecoveries++;clockLast=null;
        let skipped=0;
        while(nextNoteTime<now+.04&&skipped<2500){
          nextNoteTime+=advanceMissedStep();skipped++;
        }
        if(skipped>=2500)nextNoteTime=now+.04;
        visualQueue=visualQueue.filter(e=>e.time>=now-.03);
        drumVisualQueue=drumVisualQueue.filter(e=>e.time>=now-.03);
      }
      let steps=0;
      while(playing&&nextNoteTime<now+horizon&&steps<350){
        const meter=scheduleStep(nextNoteTime);
        const sub=SUBDIVISIONS[state.subdivision]||SUBDIVISIONS[1];
        nextNoteTime+=(60/state.bpm)*(4/meter.denominator)/sub.count;
        steps++;
      }
    }finally{scheduleBusy=false;}
  }
  async function startCore(attempt){
    clockLast=null;clockChecks=0;clockErrorSum=0;clockErrorMax=0;clockRecoveries=0;clockDriver='timeout';
    // Keep the playback category stable during the initial iOS unlock.
    configureIOSAudioSession('playback');
    if(tunerStream||tunerMicPending)stopTunerMic();
    await ensureAudio();
    if(attempt!==startAttemptId)return false; // STOP or reset during async resume
    // v0.18: the first START after opening the app used to schedule its first
    // clicks before the recorded 'basic' WAVs were decoded, so they fell back
    // to the synth click and sounded different. The AudioContext is already
    // resumed here (user activation no longer needed), so wait — bounded — for
    // the samples before scheduling anything.
    if(state.sound==='basic'&&!basicSamplesReady()){
      await Promise.race([loadBasicSamples(),new Promise(resolve=>setTimeout(resolve,BASIC_SAMPLE_WAIT_MS))]);
      if(attempt!==startAttemptId)return false;
      if(!audioCtx||audioCtx.state!=='running')throw new Error(`AudioContext not running after sample load (${audioCtx?.state})`);
    }
    ensureNormalPattern();if(state.meterChainEnabled)ensureChain();
    stepIndex=0;barIndex=0;lastAutoTempoBar=0;normalizeNextMainClick=false;playbackChainIndex=0;playbackChainBarCount=0;
    visualChainIndex=state.meterChainEnabled?0:-1;visualChainBarCount=0;
    selectedChainIndex=state.meterChainEnabled?0:selectedChainIndex;
    sessionBaseBpm=state.bpm;tempoDir=state.training.tempoMode==='down'||(state.training.tempoMode==='pyramid'&&state.training.targetBpm<state.bpm)?-1:1;{const w=autoTempoWarning();if(w)setTimeout(()=>notify(w),400);}
    const firstTime=audioCtx.currentTime+.07,firstMeter=getPlaybackMeter();
    const firstBeatDur=(60/state.bpm)*(4/firstMeter.denominator),ci=state.practice.countInBars||0;
    visualQueue=[];drumVisualQueue=[];
    if(ci>0){
      for(let b=0;b<ci;b++)for(let beat=0;beat<firstMeter.beats;beat++){
        const time=firstTime+(b*firstMeter.beats+beat)*firstBeatDur;
        rememberMetroSources(time,synthClick(time,state.sound,beat===0,state.volume,beat===0?'strong':'normal',1));
        visualQueue.push({time,beat,chainIndex:-1,chainBar:0,countIn:true});qaLog({k:'countin',t:time,beat,beats:firstMeter.beats,bpm:state.bpm,den:firstMeter.denominator});
      }
    }
    nextNoteTime=firstTime+ci*firstMeter.beats*firstBeatDur;
    practiceTimerEndsAt=state.training.timerEnabled&&!activePractice?Date.now()+state.training.timerMinutes*60000+ci*firstMeter.beats*firstBeatDur*1000:0;
    if(deadlineWatchdog)clearInterval(deadlineWatchdog);deadlineWatchdog=setInterval(settleDeadlines,500);
    countInEndTime=ci>0?nextNoteTime:0;
    startTime=nextNoteTime;elapsed=0;playing=true;
    if(activePractice?.type==='routine'){const st=activePractice.item.steps?.[activePractice.index],left=routineRemainMs??(Number(st?.durationMin)||1)*60000;routineRemainMs=null;routineDeadlineWallAt=Date.now()+left;routineDeadline=audioCtx.currentTime+left/1000;}
    currentBeat=-1;currentDrumStep=-1;
    requestWakeLock();startPracticeLog(!state.groove.genreEnabled||state.playbackMode==='metro'?'metronome':'groove');
    ensureClockDrivers();
    scheduleTick();
    // setTimeout remains a portable fallback for browsers without AudioWorklet
    // and when a worker is suspended by the operating system.
    const fallbackTick=()=>{
      if(!playing)return;
      scheduleTick();
      scheduler=setTimeout(fallbackTick,document.hidden?240:32);
    };
    scheduler=setTimeout(fallbackTick,32);
    if(miniMuted&&!document.body.classList.contains('mini-mode'))notify('음소거 상태입니다. M 키를 누르면 소리가 켜집니다.');
    renderCore();startVisualLoop();
    return true;
  }
  function start(){
    if(playing)return Promise.resolve(true);
    if(startPending)return startPending;
    const attempt=++startAttemptId;
    const pending=startCore(attempt).catch(err=>{
      if(attempt!==startAttemptId)return false;
      console.warn('Metronome audio start failed',err);
      if(playing)stop();
      showAudioRecovery('소리를 시작하지 못했습니다. 오디오 복구를 눌러 다시 시도하세요.');
      return false; // click handlers should not create an unhandled rejection
    }).finally(()=>{if(startPending===pending)startPending=null;});
    startPending=pending;
    return pending;
  }
  function syncFirstBeat(offsetMs=0){
    const requested=clamp(Math.round(Number(offsetMs)||0),-500,500);
    if(!playing){return start();}
    if(!audioCtx||audioCtx.state!=='running')return Promise.resolve(false);
    const boundary={time:Math.max(audioCtx.currentTime+.04,audioCtx.currentTime+.18+requested/1000),beat:0,chainIndex:playbackChainIndex,chainBar:0};
    rescheduleLiveRhythm(boundary);
    return Promise.resolve(true);
  }
  // v0.24 YouTube '여기가 1박': make main beat #beatIndex be HEARD delaySec from now (the moment the video frame is
  // shown). The base is the audible clock (getOutputTimestamp / output latency), not currentTime, which runs ahead
  // by a render block and the output latency. Clicks already queued from the old phase are cancelled, so the
  // realignment is a short rest, never a double click.
  function alignBeatAt(delaySec,beatIndex=0){
    if(!playing||!audioCtx||audioCtx.state!=='running'||scheduleBusy)return false;
    const now=audioCtx.currentTime,m=getPlaybackMeter(),beat=(60/state.bpm)*(4/m.denominator);
    let t=audibleAudioTime()+Math.max(0,Number(delaySec)||0),idx=Math.max(0,Math.floor(beatIndex))%m.beats;
    while(t<now+.05){t+=beat;idx=(idx+1)%m.beats;}
    cancelFutureMetroSources(now+.03);cancelFutureDrumSources(now+.03);
    visualQueue=visualQueue.filter(e=>e.time<now+.03);drumVisualQueue=drumVisualQueue.filter(e=>e.time<now+.03);
    rescheduleLiveRhythm({time:t,beat:idx,chainIndex:playbackChainIndex,chainBar:playbackChainBarCount});
    return true;
  }
  function stop(){bpmVisualQueue=[];
    ++startAttemptId; // cancel a pending iOS unlock/first-start operation
    startPending=null; // a new user tap must not reuse a cancelled unlock
    stopPracticeLog();playing=false;normalizeNextMainClick=false;practiceTimerEndsAt=0;
    // v0.28: STOP pauses a routine step. START continues its remaining time (automatic advance used to be lost).
    if(routineDeadlineWallAt)routineRemainMs=Math.max(0,routineDeadlineWallAt-Date.now());routineDeadlineWallAt=0;
    if(deadlineWatchdog)clearInterval(deadlineWatchdog);deadlineWatchdog=null;
    if(scheduler)clearTimeout(scheduler);scheduler=null;
    clockWorker?.postMessage({type:'stop'});
    clockWorkletNode?.port.postMessage({type:'stop'});
    try{clockWorkletNode?.disconnect();}catch{}
    cancelFutureMetroSources();cancelFutureDrumSources();scheduledMetroSources=[];scheduledDrumSources=[];cancelAnimationFrame(rafId);
    stepIndex=0;barIndex=0;lastAutoTempoBar=0;normalizeNextMainClick=false;playbackChainIndex=0;playbackChainBarCount=0;
    visualChainIndex=-1;visualChainBarCount=0;visualQueue=[];drumVisualQueue=[];
    // v0.26: START always begins at the first chain item, so STOP shows that item again (it kept showing the last played one).
    if(state.meterChainEnabled)selectedChainIndex=0;
    currentBeat=-1;currentDrumStep=-1;elapsed=0;countInEndTime=0;
    renderCore();updateDrumStepVisual();document.dispatchEvent(new CustomEvent('beatronome:stopped'));
  }
  async function recoverAudioPlayback(){
    const wasPlaying=playing;
    // User-tapped recovery recreates Web Audio if Safari reports "running"
    // but nothing is audible; without changing saved BPM, sound or presets.
    if(wasPlaying)stop();
    else{++startAttemptId;startPending=null;}
    configureIOSAudioSession('playback',true); // WebKit audio-category workaround only on explicit recovery
    releaseAudioContext();
    audioRecoveryCount++;
    if(wasPlaying){return start();}
    // The new context and resume are invoked in this same click event.
    try{await ensureAudio();notify('오디오를 복구했습니다. START를 눌러 확인하세요.');return true;}
    catch(err){console.warn('Manual audio recovery failed',err);showAudioRecovery('오디오 복구가 차단되었습니다. 다른 음원 재생을 중단하고 다시 눌러주세요.');return false;}
  }
  function resumePlayingOnReturn(){
    if(!playing||!audioCtx)return;
    if(audioCtx.state==='running'){scheduleTick();updateAudioRecoveryUi();return;}
    // The resume request can be rejected without a user gesture. Keep the
    // original playing intent and show the manual action as fallback.
    resumeAudioContext(audioCtx).then(ok=>{
      if(!playing)return;
      if(ok){audioRecoveryNeeded=false;updateAudioRecoveryUi();scheduleTick();}
      else showAudioRecovery('오디오가 일시 중단되었습니다. 소리 복구를 눌러주세요.');
    }).catch(()=>showAudioRecovery('오디오가 일시 중단되었습니다. 소리 복구를 눌러주세요.'));
  }
  function settleDeadlines(){
    if(!playing||deadlineBusy)return;
    const now=Date.now();
    if(activePractice?.type==='routine'&&routineDeadlineWallAt&&now>=routineDeadlineWallAt){
      deadlineBusy=true;
      // Account for several missed routine steps if iOS suspended the page.
      const steps=activePractice.item.steps||[];
      let index=activePractice.index,deadline=routineDeadlineWallAt;
      while(index<steps.length-1&&now>=deadline){
        index++;deadline+=Math.max(1,Number(steps[index].durationMin)||1)*60000;
      }
      if(index===steps.length-1&&now>=deadline){
        stop();activePractice=null;routineDeadlineWallAt=0;routineDeadline=0;
        state.practice.resumeSession=null;persist();renderActivePractice();notify('연습 루틴을 완료했습니다.');deadlineBusy=false;return;
      }
      activePractice.index=index;saveResumeSession();
      runRoutineStep().then(()=>{if(!playing||activePractice?.index!==index)return;routineDeadlineWallAt=deadline;routineDeadline=(audioCtx?.currentTime||0)+Math.max(0,(deadline-Date.now())/1000);}).catch(e=>console.warn('Routine resume',e)).finally(()=>{deadlineBusy=false;});
      return;
    }
    if(practiceTimerEndsAt&&now>=practiceTimerEndsAt){
      notify('연습 시간이 끝났습니다.');stop();
    }
  }
  // v0.21: visuals follow the moment a click is HEARD, not the moment it is
  // rendered. audioCtx.currentTime runs ahead of the speaker by the device
  // output latency (phones: tens of ms, Bluetooth: 150-300 ms), so the beat
  // flash/lamp fired early — most noticeable at slow tempos. Use the browser's
  // output timestamp (or outputLatency) when available; the manual calibration
  // slider still adds on top.
  let bpmVisualQueue=[];
  function audibleAudioTime(){
    const ctx=audioCtx,now=ctx.currentTime;
    try{
      if(typeof ctx.getOutputTimestamp==='function'){
        const ts=ctx.getOutputTimestamp();
        if(ts&&ts.contextTime>0&&ts.performanceTime>0){
          const t=ts.contextTime+(performance.now()-ts.performanceTime)/1000;
          if(t<=now+.02&&t>=now-.6)return t;
        }
      }
    }catch{}
    const lat=(Number(ctx.outputLatency)||0)+(Number(ctx.baseLatency)||0);
    return lat>0&&lat<.6?now-lat:now;
  }
  // v0.29: the chord chart follows the beats that are heard, not the ones being scheduled.
  function announceBeat(e){document.dispatchEvent(new CustomEvent('beatronome:beat',{detail:{beat:e.beat,bar:e.bar||0,beats:getSelectedMeter().beats,countIn:!!e.countIn}}));}
  function startVisualLoop(){
    cancelAnimationFrame(rafId);
    if(document.hidden)return;
    let lastUi=0;const draw=()=>{if(!playing||!audioCtx)return;const now=audioCtx.currentTime;const visualNow=audibleAudioTime()-(state.ui.audioLatencyMs||0)/1000;elapsed=Math.max(0,now-startTime);let beatChanged=false,chainChanged=false,drumChanged=false;
      while(visualQueue.length&&visualQueue[0].time<=visualNow+.012){const e=visualQueue.shift();currentBeat=e.beat;beatChanged=true;announceBeat(e);if(state.meterChainEnabled){const mc=e.chainIndex!==visualChainIndex,rc=e.chainBar!==visualChainBarCount;visualChainIndex=e.chainIndex;visualChainBarCount=e.chainBar||0;if(mc){selectedChainIndex=clamp(e.chainIndex,0,state.meterChain.length-1);chainChanged=true;}else if(rc)renderMeterChain();}}
      while(drumVisualQueue.length&&drumVisualQueue[0].time<=visualNow+.012){currentDrumStep=drumVisualQueue.shift().step;drumChanged=true;}
      while(bpmVisualQueue.length&&bpmVisualQueue[0].time<=visualNow+.012){updateBpmUiOnly(bpmVisualQueue.shift().bpm);}
      if(chainChanged)renderCore();else if(beatChanged){updateActiveBeat();if(state.meterChainEnabled&&currentBeat===0)renderMeterChain();pulseBeat();}if(drumChanged)updateDrumStepVisual();visualQueue=visualQueue.filter(e=>e.time>now-.3);drumVisualQueue=drumVisualQueue.filter(e=>e.time>now-.3);
      settleDeadlines();if(!playing)return;if(performance.now()-lastUi>100){updateSessionStatus();lastUi=performance.now();}rafId=requestAnimationFrame(draw);
    };rafId=requestAnimationFrame(draw);
  }
  async function requestWakeLock(){
    try{
      if(document.visibilityState!=='visible'||!('wakeLock' in navigator))return;
      if(wakeLock&&!wakeLock.released)return;
      wakeLock=await navigator.wakeLock.request('screen');
      wakeLock.addEventListener?.('release',()=>{
        wakeLock=null;
        if(document.visibilityState==='visible')setTimeout(()=>requestWakeLock(),400);
      },{once:true});
    }catch{}
  }
  async function releaseWakeLock(){try{await wakeLock?.release();}catch{}wakeLock=null;}

  function savePreset(){const name=$('presetName').value.trim()||`Preset ${presets.length+1}`;saveCurrentPreset(name);$('presetName').value='';}
  function loadPreset(p){if(playing)stop();applySnapshot(p,{capture:true,label:'프리셋 불러오기'});switchTab('metronome');notify(`${p.name} 불러오기 완료`);}
  function switchTab(name){if(name!=='tuner'&&(tunerStream||tunerMicPending))stopTunerMic();closeM22Sheet();document.body.dataset.tab=name;state.ui.lastTab=name;try{localStorage.setItem(SETTINGS_KEY,JSON.stringify(state));}catch(e){console.warn('Tab not saved',e);}document.dispatchEvent(new CustomEvent('beatronome:tab',{detail:{name}}));$$('.tab-page').forEach(x=>x.classList.remove('active'));const page=$(`tab${name[0].toUpperCase()+name.slice(1)}`);if(page)page.classList.add('active');const direct=name==='practiceTools'?'practice':(['metronome','groove','tuner','practice','more'].includes(name)?name:'more');$$('.bottom-nav button').forEach(b=>b.classList.toggle('active',b.dataset.tab===direct));if(name==='sound')renderSound();if(name==='groove')renderGroove();if(name==='tuner')renderTuner();if(name==='presets')renderPresets();if(name==='practice'||name==='practiceTools')renderPractice();else if(activePractice)renderActivePractice();renderUiExtras();if(name==='chords')document.dispatchEvent(new CustomEvent('beatronome:rendered'));window.scrollTo(0,0);}
  function updateMobileScrollDock(){const dock=$('mobileScrollDock');if(dock)dock.classList.add('hidden');document.body.classList.remove('mobile-dock-visible');}

  function moveDraft(arr,index,dir){const n=index+dir;if(n<0||n>=arr.length)return;[arr[index],arr[n]]=[arr[n],arr[index]];renderPractice();}
  function draftItemHtml(title,detail,index,type){return `<div class="drag-grip">☰</div><div><strong>${escapeHtml(title)}</strong><span>${escapeHtml(detail)}</span></div><button data-act="up">↑</button><button data-act="down">↓</button><button data-act="del">×</button>`;}
  function wireDraftRow(row,arr,index){row.draggable=true;row.dataset.index=index;row.ondragstart=()=>{draggedDraftIndex=index;row.classList.add('dragging');};row.ondragend=()=>row.classList.remove('dragging');row.ondragover=e=>e.preventDefault();row.ondrop=e=>{e.preventDefault();if(draggedDraftIndex<0||draggedDraftIndex===index)return;const [m]=arr.splice(draggedDraftIndex,1);arr.splice(index,0,m);draggedDraftIndex=-1;renderPractice();};row.querySelector('[data-act="up"]').onclick=()=>moveDraft(arr,index,-1);row.querySelector('[data-act="down"]').onclick=()=>moveDraft(arr,index,1);row.querySelector('[data-act="del"]').onclick=()=>{arr.splice(index,1);renderPractice();};}
  function renderPractice(){if(!$('routineDraftList'))return;const rd=$('routineDraftList');rd.innerHTML='';routineDraft.forEach((x,i)=>{const row=document.createElement('div');row.className='draft-item';row.innerHTML=draftItemHtml(`${x.snapshot.bpm} BPM · ${x.snapshot.beatsPerBar}/${x.snapshot.denominator}`,`${x.durationMin}분 · ${x.snapshot.groove?.genreEnabled===false?'Metronome':x.snapshot.groove?.selectedName||'Groove'}`,i,'routine');wireDraftRow(row,routineDraft,i);rd.appendChild(row);});if(!routineDraft.length)rd.innerHTML='<div class="quick-preset-empty">현재 설정을 단계로 추가하세요.</div>';
    const sd=$('setlistDraftList');sd.innerHTML='';setlistDraft.forEach((x,i)=>{const row=document.createElement('div');row.className='draft-item';row.innerHTML=draftItemHtml(x.name,`${x.snapshot.bpm} BPM · ${x.snapshot.beatsPerBar}/${x.snapshot.denominator}${x.note?` · ${x.note}`:''}`,i,'setlist');wireDraftRow(row,setlistDraft,i);sd.appendChild(row);});if(!setlistDraft.length)sd.innerHTML='<div class="quick-preset-empty">곡 이름을 입력하고 현재 설정을 추가하세요.</div>';
    const rl=$('routineList');rl.innerHTML='';(state.library.routines||[]).forEach(r=>{const row=document.createElement('div');row.className='practice-item';row.innerHTML=`<div><strong>${escapeHtml(r.name)}</strong><span>${r.steps.length}단계 · 총 ${r.steps.reduce((a,b)=>a+Number(b.durationMin||0),0)}분</span></div><button data-start>START</button><button data-del class="danger">삭제</button>`;row.querySelector('[data-start]').onclick=()=>startRoutine(r);row.querySelector('[data-del]').onclick=()=>{captureUndo('루틴 삭제');state.library.routines=state.library.routines.filter(x=>x.id!==r.id);persist();renderPractice();};rl.appendChild(row);});if(!state.library.routines.length)rl.innerHTML='<div class="quick-preset-empty">저장된 루틴이 없습니다.</div>';
    const sl=$('setlistList');sl.innerHTML='';(state.library.setlists||[]).forEach(r=>{const row=document.createElement('div');row.className='practice-item';row.innerHTML=`<div><strong>${escapeHtml(r.name)}</strong><span>${r.songs.length}곡 · ${escapeHtml(r.songs.map(x=>x.name).slice(0,3).join(' / '))}</span></div><button data-start>OPEN</button><button data-edit>편집</button><button data-del class="danger">삭제</button>`;row.querySelector('[data-start]').onclick=()=>startSetlist(r);row.querySelector('[data-edit]').onclick=()=>{setlistEditingId=r.id;setlistDraft=JSON.parse(JSON.stringify(r.songs));$('setlistName').value=r.name;renderPractice();$('setlistName').scrollIntoView({behavior:'auto',block:'center'});notify('세트리스트 편집 모드');};row.querySelector('[data-del]').onclick=()=>{captureUndo('세트리스트 삭제');state.library.setlists=state.library.setlists.filter(x=>x.id!==r.id);persist();renderPractice();};sl.appendChild(row);});if(!state.library.setlists.length)sl.innerHTML='<div class="quick-preset-empty">저장된 세트리스트가 없습니다.</div>';if($('saveSetlist'))$('saveSetlist').textContent=setlistEditingId?'세트리스트 수정 저장':'세트리스트 저장';renderActivePractice();renderPracticeStats();}
  function renderActivePractice(){const card=$('activePracticeSession'),global=$('globalPracticeBar');if(card)card.classList.toggle('hidden',!activePractice);if(global)global.classList.toggle('hidden',!activePractice||!!$('tabPractice')?.classList.contains('active'));if(!activePractice)return;const item=activePractice.item,index=activePractice.index;let title='',detail='';if(activePractice.type==='routine'){const st=item.steps[index];title=`${item.name} · ${index+1}/${item.steps.length}`;detail=`${st.snapshot.bpm} BPM · ${st.durationMin}분 · 자동 진행`;}else{const song=item.songs[index];title=`${item.name} · ${index+1}/${item.songs.length}`;detail=`${song.name} · ${song.snapshot.bpm} BPM · ${song.snapshot.beatsPerBar}/${song.snapshot.denominator}${song.note?` · ${song.note}`:''}`;}if($('activePracticeTitle'))$('activePracticeTitle').textContent=title;if($('activePracticeDetail'))$('activePracticeDetail').textContent=detail;if($('globalPracticeTitle'))$('globalPracticeTitle').textContent=title;if($('globalPracticeDetail'))$('globalPracticeDetail').textContent=detail;renderStage();}
  async function runRoutineStep(){const st=activePractice?.item?.steps?.[activePractice.index];if(!st)return;if(playing)stop();routineRemainMs=null;applySnapshot(st.snapshot,{capture:false});switchTab('metronome');await start();renderActivePractice();}
  async function startRoutine(r){if(!r.steps?.length)return;activePractice={type:'routine',item:r,index:0};saveResumeSession();await runRoutineStep();notify(`${r.name} 루틴 시작`);}
  function startSetlist(r){if(!r.songs?.length)return;if(playing)stop();activePractice={type:'setlist',item:r,index:0};saveResumeSession();applySnapshot(r.songs[0].snapshot,{capture:true,label:'세트리스트 시작'});renderActivePractice();switchTab('metronome');notify(`${r.name} 세트리스트 열기`);}
  async function stepActivePractice(dir){if(!activePractice)return;const arr=activePractice.type==='routine'?activePractice.item.steps:activePractice.item.songs;const n=activePractice.index+dir;if(n<0||n>=arr.length){if(dir>0&&activePractice.type==='routine'){stop();notify('연습 루틴을 완료했습니다.');activePractice=null;routineDeadline=0;state.practice.resumeSession=null;persist();renderActivePractice();}return;}activePractice.index=n;saveResumeSession();if(activePractice.type==='routine')await runRoutineStep();else{if(playing)stop();applySnapshot(arr[n].snapshot,{capture:true,label:'곡 전환'});renderActivePractice();switchTab('metronome');}}
  function stopPracticeSession(){if(playing)stop();activePractice=null;routineDeadline=0;state.practice.resumeSession=null;persist();renderActivePractice();notify('연습 세션을 종료했습니다.');}
  // v2 portable backup also includes the Backing Track preferences/markers.
  // Raw audio/video bytes, Cloud passwords and tokens must never be exported.
  function exportBackup(){
    flushPendingBpmSave();
    const data={app:'Beatronome',schema:2,version:APP_VERSION,exportedAt:new Date().toISOString(),
      settings:JSON.parse(JSON.stringify(state)),presets:JSON.parse(JSON.stringify(presets)),
      backing:window.BeatronomeBackingAPI?.getBackupData?.()||null,
      excludes:['locally selected audio/video files (reselect on destination)','cloud authentication/session']};
    const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),a=document.createElement('a');
    a.href=URL.createObjectURL(blob);a.download=`Beatronome_Full_Backup_${practiceDateKey()}.json`;
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);notify('전체 설정/마커 백업을 저장했습니다.');
  }
  let backupPreview=null;
  function closeBackupPreview(){backupPreview=null;$('backupPreview')?.classList.add('hidden');}
  async function importBackupFile(file){
    try{
      if(file.size>5*1024*1024)throw new Error('5MB 초과');
      const data=JSON.parse(await file.text());
      if(data?.app!=='Beatronome'||!data.settings||typeof data.settings!=='object'||Array.isArray(data.settings))throw new Error('지원하지 않는 파일');
      if(data.presets!==undefined&&!Array.isArray(data.presets))throw new Error('프리셋 형식 오류');
      if(data.backing!==undefined&&data.backing!==null&&!window.BeatronomeBackingAPI?.validateBackup?.(data.backing))throw new Error('Backing 형식 오류');
      backupPreview=data;
      $('backupPreviewDescription').textContent=`${data.version||'이전 버전'} · 프리셋 ${(data.presets||[]).length}개 · ${data.backing?'Backing 포함':'Backing 없음'} · ${(data.exportedAt||'날짜 미기록').slice(0,10)}`;
      $('backupRestoreBacking').disabled=!data.backing;$('backupRestoreBacking').checked=!!data.backing;
      $('backupRestorePresets').disabled=!Array.isArray(data.presets);$('backupRestorePresets').checked=Array.isArray(data.presets);
      $('backupRestoreSettings').checked=true;
      $('backupPreview').classList.remove('hidden');
      $('backupPreview').scrollIntoView({behavior:'smooth',block:'center'});
    }catch(e){console.warn('Backup preview failed',e);notify(`백업 확인 실패: ${e.message}`);}
  }
  function confirmBackupRestore(){
    const data=backupPreview;if(!data)return;
    const selected={settings:$('backupRestoreSettings').checked,presets:$('backupRestorePresets').checked,backing:$('backupRestoreBacking').checked};
    if(!Object.values(selected).some(Boolean))return notify('복원할 항목을 선택하세요.');
    if(!confirm('선택한 항목의 현재 데이터를 덮어씁니다. 계속할까요?'))return;
    const oldState=JSON.parse(JSON.stringify(state)),oldPresets=JSON.parse(JSON.stringify(presets)),oldBacking=window.BeatronomeBackingAPI?.getBackupData?.();
    try{
      if(playing)stop();captureUndo('백업 복원',true);cloudSafetyBackup('파일 백업 복원 전');
      if(selected.settings){state=deepMerge(defaults,data.settings);trainingExpanded=state.practice.trainingExpanded;selectedChainIndex=0;selectedGenre=state.groove.genre||'Rock';}
      if(selected.presets)presets=cleanPresets(data.presets).map(item=>({...item}));
      if(selected.backing)window.BeatronomeBackingAPI?.restoreBackup?.(data.backing);
      if(selected.settings)localStorage.setItem(SETTINGS_KEY,JSON.stringify(state));
      if(selected.presets)localStorage.setItem(PRESETS_KEY,JSON.stringify(presets));
      cloudMarkLocalChange();renderAll();closeBackupPreview();notify('선택한 항목을 복원했습니다.');
    }catch(err){
      console.warn('Backup restore rollback',err);
      state=deepMerge(defaults,oldState);presets=oldPresets;trainingExpanded=state.practice.trainingExpanded;
      try{localStorage.setItem(SETTINGS_KEY,JSON.stringify(oldState));localStorage.setItem(PRESETS_KEY,JSON.stringify(oldPresets));if(oldBacking)window.BeatronomeBackingAPI?.restoreBackup?.(oldBacking);}catch{}
      renderAll();notify('복원 실패 · 기존 데이터로 복구했습니다.');
    }
  }
  $('backupPreviewCancel').onclick=closeBackupPreview;
  $('backupPreviewConfirm').onclick=confirmBackupRestore;
  // v0.29: full screen starts a moment after it is requested. Closing Stage/Focus before that left the browser in full
  // screen on a hidden overlay: an empty page that ignored every tap. Leave again if the screen was closed meanwhile.
  function leaveFullscreen(){try{if(document.fullscreenElement)Promise.resolve(document.exitFullscreen?.()).catch(()=>{});}catch{}}
  function enterFullscreen(id,stillOpen){try{Promise.resolve($(id)?.requestFullscreen?.()).then(()=>{if(!stillOpen()&&document.fullscreenElement===$(id))leaveFullscreen();}).catch(()=>{});}catch{}}
  function setFocusMode(on){focusMode=!!on;$('focusOverlay')?.classList.toggle('hidden',!focusMode);renderUiExtras();if(on)enterFullscreen('focusOverlay',()=>focusMode);else leaveFullscreen();}
  function handleTapTempo(){if(state.ui.bpmLocked){notify('BPM Lock이 켜져 있습니다.');return;}const now=performance.now();tapTimes=tapTimes.filter(t=>now-t<2600);tapTimes.push(now);tapTimes=tapTimes.slice(-8);if(tapTimes.length===2)captureUndo('Tap Tempo');if($('tapHint'))$('tapHint').textContent=`${tapTimes.length}회 탭`;if(tapTimes.length>=2){const ints=tapTimes.slice(1).map((t,i)=>t-tapTimes[i]);const sorted=[...ints].sort((a,b)=>a-b),median=sorted[Math.floor(sorted.length/2)];const good=ints.filter(x=>Math.abs(x-median)/median<.22);const use=good.length?good:ints;let total=0,weight=0;use.forEach((x,i)=>{const w=i+1;total+=x*w;weight+=w;});userSetBpm(60000/(total/weight));}clearTimeout(handleTapTempo._t);handleTapTempo._t=setTimeout(()=>{tapTimes=[];if($('tapHint'))$('tapHint').textContent='4회 정도 탭';},2600);}

  function toggleBpmLock(){state.ui.bpmLocked=!state.ui.bpmLocked;persist();renderUiExtras();notify(state.ui.bpmLocked?'BPM을 잠갔습니다.':'BPM 잠금을 해제했습니다.');}
  function bindHoldAction(button,action,ms=550){let timer=null,done=false;const clear=()=>{clearTimeout(timer);timer=null;button.classList.remove('holding');};button.addEventListener('pointerdown',e=>{e.preventDefault();done=false;button.classList.add('holding');timer=setTimeout(()=>{done=true;clear();action();},ms);});['pointerup','pointercancel','pointerleave'].forEach(ev=>button.addEventListener(ev,()=>{if(!done)clear();}));}
  function setStageMode(on){stageMode=!!on;$('stageOverlay')?.classList.toggle('hidden',!stageMode);renderStage();if(stageMode){requestWakeLock();enterFullscreen('stageOverlay',()=>stageMode);}else{try{if(document.fullscreenElement=== $('stageOverlay'))document.exitFullscreen?.();}catch{}}}
  function renderStage(){if(!$('stageOverlay'))return;const m=getSelectedMeter();$('stageBpm').textContent=state.bpm;$('stageMeter').textContent=`${m.beats}/${m.denominator}`;$('stagePlay').textContent=playing?'Ⅱ STOP':'▶ START';$('stageLock').textContent=state.ui.bpmLocked?'BPM LOCKED':'BPM LOCK';$('stageLock').classList.toggle('locked',state.ui.bpmLocked);let title='PERFORMANCE MODE',note='BPM Lock으로 공연 중 실수 조작을 막을 수 있습니다.';if(activePractice?.type==='setlist'){const song=activePractice.item.songs[activePractice.index];title=`${activePractice.index+1}/${activePractice.item.songs.length} · ${song?.name||''}`;note=song?.note||'메모 없음';}else if(activePractice?.type==='routine'){title=`${activePractice.item.name} · ${activePractice.index+1}/${activePractice.item.steps.length}`;note='연습 루틴 자동 진행 중';}$('stageSongTitle').textContent=title;if($('stageDen'))$('stageDen').textContent=`/${m.denominator}`;if($('stageSub'))$('stageSub').textContent=STAGE_SUB_LABEL[state.subdivision]||'♩ 4분';if($('stagePulseToggle')){const on=state.ui.stagePulse!==false;$('stagePulseToggle').textContent=on?'PULSE ON':'PULSE OFF';$('stagePulseToggle').classList.toggle('on',on);$('stagePulseToggle').setAttribute('aria-pressed',String(on));}$('stageOverlay').classList.toggle('locked',!!state.ui.bpmLocked);$('stageSongNote').textContent=note;$('stagePrev').disabled=!activePractice||activePractice.index<=0;$('stageNext').disabled=!activePractice||activePractice.index>=(activePractice.type==='routine'?activePractice.item.steps.length:activePractice.item.songs.length)-1;const lamps=$('stageLamps');lamps.innerHTML='';m.pattern=normalizePattern(m.pattern,m.beats);for(let i=0;i<m.beats;i++){const d=document.createElement('i');const s=m.pattern[i];d.className=`stage-beat ${s}${playing&&i===currentBeat?' active':''}`;d.innerHTML=`<span>${i+1}</span><b>${s==='accent'?'A':s==='mute'?'×':'•'}</b>`;lamps.appendChild(d);}}

  function updateStageBeat(){if(!stageMode||!$('stageLamps'))return;const m=getSelectedMeter(),lamps=$('stageLamps');if(lamps.children.length!==m.beats){renderStage();return;}Array.from(lamps.children).forEach((el,i)=>el.classList.toggle('active',playing&&i===currentBeat));if($('stageBpm'))$('stageBpm').textContent=state.bpm;if($('stagePlay'))$('stagePlay').textContent=playing?'Ⅱ STOP':'▶ START';}

  function practiceDateKey(d=new Date()){const y=d.getFullYear(),m=String(d.getMonth()+1).padStart(2,'0'),day=String(d.getDate()).padStart(2,'0');return `${y}-${m}-${day}`;}
  function addPracticeSeconds(mode,seconds){if(!seconds||seconds<1)return;
    // v0.34: practice across midnight belongs to both days (all of it used to go to the new day).
    const now=new Date(),today=Math.floor((now-new Date(now.getFullYear(),now.getMonth(),now.getDate()))/1000);
    if(seconds>today&&seconds<86400){const y=new Date(now.getFullYear(),now.getMonth(),now.getDate()-1),before=seconds-today;addPracticeRow(practiceDateKey(y),mode,before);addPracticeRow(practiceDateKey(now),mode,today);}
    else addPracticeRow(practiceDateKey(now),mode,seconds);
    persist();renderPracticeStats();
  }
  function addPracticeRow(key,mode,seconds){if(seconds<1)return;const logs=state.library.practiceLogs||(state.library.practiceLogs={}),row=logs[key]||(logs[key]={metronome:0,groove:0,tuner:0,total:0});row[mode]=(row[mode]||0)+seconds;row.total=(row.total||0)+seconds;}
  function startPracticeLog(mode){if(practiceLogStart)return;practiceLogStart=Date.now();practiceLogMode=mode;}
  function stopPracticeLog(){if(!practiceLogStart)return;addPracticeSeconds(practiceLogMode,Math.round((Date.now()-practiceLogStart)/1000));practiceLogStart=0;}
  // v0.28: iOS may end the app in the background without any event, which lost the whole session's minutes.
  function checkpointPracticeLogs(){
    if(practiceLogStart){const mode=practiceLogMode;stopPracticeLog();if(playing)startPracticeLog(mode);}
    if(tunerLogStart){addPracticeSeconds('tuner',Math.round((Date.now()-tunerLogStart)/1000));tunerLogStart=0;} // restarted when visible again
  }
  function renderPracticeStats(){if(!$('todayPracticeStats'))return;const logs=state.library.practiceLogs||{},today=logs[practiceDateKey()]||{};const min=x=>Math.round((x||0)/60);$('todayPracticeStats').innerHTML=`<div><b>${min(today.total)}</b><span>오늘 총 분</span></div><div><b>${min(today.metronome)}</b><span>Metronome</span></div><div><b>${min(today.groove)}</b><span>Groove</span></div><div><b>${min(today.tuner)}</b><span>Tuner</span></div><div><b>${min(today.ear)}</b><span>음감</span></div>`;const wrap=$('practiceWeekBars');wrap.innerHTML='';const days=[];for(let i=6;i>=0;i--){const d=new Date();d.setDate(d.getDate()-i);days.push(d);}const max=Math.max(60,...days.map(d=>(logs[practiceDateKey(d)]?.total||0)));days.forEach(d=>{const sec=logs[practiceDateKey(d)]?.total||0,el=document.createElement('div');el.innerHTML=`<i style="height:${Math.max(4,sec/max*100)}%"></i><b>${Math.round(sec/60)}</b><span>${['일','월','화','수','목','금','토'][d.getDay()]}</span>`;wrap.appendChild(el);});}

  function saveResumeSession(){if(!activePractice){state.practice.resumeSession=null;}else state.practice.resumeSession={type:activePractice.type,id:activePractice.item.id,index:activePractice.index};persist();}
  function restoreResumeSession(){const r=state.practice.resumeSession;if(!r)return;const list=r.type==='routine'?state.library.routines:state.library.setlists,item=list.find(x=>x.id===r.id);if(!item)return;const max=(r.type==='routine'?item.steps:item.songs).length-1;activePractice={type:r.type,item,index:clamp(Number(r.index)||0,0,Math.max(0,max))};renderActivePractice();notify('지난 연습 세션을 복원했습니다.');}

  function renderGlobalSearch(q=''){const box=$('globalSearchResults');if(!box)return;const query=q.trim().toLowerCase();const items=[
    ['메트로놈','BPM · 박자 · Training','metronome'],['그루브','Jazz · Rock · Funk · Drum','groove'],['튜너','기타 · 베이스 · Drop tuning','tuner'],['유튜브 연습','YouTube · Speed · Loop · 여기가 1박','practice'],['연습 도구','Routine · Set List · 기록','practiceTools'],['코드 진행 연습','ii–V–I · 블루스 · 직접 입력','chords'],['음감 연습','베이스 4·5현 · 기타 · 피아노 · 퀴즈','ear'],['2·4박 클릭','재즈 연습용 백비트 클릭','metronome'],['뮤직 지식','코드 · 스케일 · 재즈','knowledge'],['매뉴얼','기능 사용법','manual'],['클릭 사운드','Basic · Digital · Boost','sound'],['프리셋','저장된 설정','presets']
  ];presets.forEach((p,i)=>items.push([p.name,`${p.bpm} BPM · Preset`,()=>loadPreset(p)]));state.library.routines.forEach(r=>items.push([r.name,`${r.steps.length}단계 · Routine`,()=>startRoutine(r)]));state.library.setlists.forEach(r=>items.push([r.name,`${r.songs.length}곡 · Set List`,()=>startSetlist(r)]));const filtered=items.filter(x=>!query||(x[0]+' '+x[1]).toLowerCase().includes(query)).slice(0,18);box.innerHTML='';filtered.forEach(([title,sub,action])=>{const b=document.createElement('button');b.innerHTML=`<strong>${escapeHtml(title)}</strong><span>${escapeHtml(sub)}</span>`;b.onclick=()=>{closeGlobalSearch();if(typeof action==='function')action();else switchTab(action);};box.appendChild(b);});if(query&&filtered.length<8){const b=document.createElement('button');b.innerHTML=`<strong>뮤직 지식에서 “${escapeHtml(q)}” 검색</strong><span>코드·스케일·뮤지션·이론 검색</span>`;b.onclick=()=>{closeGlobalSearch();switchTab('knowledge');setTimeout(()=>{if($('knowledgeSearch')){$('knowledgeSearch').value=q;$('knowledgeSearch').dispatchEvent(new Event('input'));}},40);};box.appendChild(b);}}
  function openGlobalSearch(){if(!$('globalSearchOverlay'))return;$('globalSearchOverlay').classList.remove('hidden');$('globalSearchInput').value='';renderGlobalSearch('');setTimeout(()=>$('globalSearchInput').focus(),40);}
  function closeGlobalSearch(){$('globalSearchOverlay')?.classList.add('hidden');}

  const ONBOARDING=[
    ['120','BPM을 빠르게 조절하세요','숫자를 드래그하거나 START 좌우 +/−를 짧게 눌러 ±1, 길게 눌러 ±10씩 조절하거나 TAP으로 템포를 맞춥니다.'],
    ['◎','내부 박자를 훈련하세요','Random Mute와 Internal Clock으로 클릭이 사라져도 템포를 유지하는 연습을 할 수 있습니다.'],
    ['♬','Groove와 Tuner를 함께 쓰세요','장르별 드럼 그루브와 기타·베이스 튜너를 한 앱에서 바로 전환합니다.'],
    ['♯','지식을 연습으로 연결하세요','코드·스케일을 확인한 뒤 “이 설정으로 연습”을 눌러 바로 메트로놈 연습으로 이어갈 수 있습니다.']
  ];
  const ONBOARDING_DONE_KEY='beatronome-onboarding-done';
  const LEGACY_ONBOARDING_KEY='beatronome-onboarded-v11';
  function onboardingDisabled(){return localStorage.getItem(ONBOARDING_DONE_KEY)==='1'||localStorage.getItem(LEGACY_ONBOARDING_KEY)==='1';}
  function renderOnboarding(){const d=ONBOARDING[onboardingIndex];if(!d)return;$('onboardingProgress').textContent=`${onboardingIndex+1} / ${ONBOARDING.length}`;$('onboardingIcon').textContent=d[0];$('onboardingTitle').textContent=d[1];$('onboardingText').textContent=d[2];$('nextOnboarding').textContent=onboardingIndex===ONBOARDING.length-1?'시작하기':'다음';}
  function openOnboarding(){onboardingIndex=0;$('onboardingOverlay')?.classList.remove('hidden');renderOnboarding();}
  function hideOnboarding(){$('onboardingOverlay')?.classList.add('hidden');}
  function completeOnboarding(){try{localStorage.setItem(ONBOARDING_DONE_KEY,'1');localStorage.setItem(LEGACY_ONBOARDING_KEY,'1');}catch(e){console.warn('Onboarding flag not saved',e);}hideOnboarding();}
  function deferOnboarding(){sessionStorage.setItem('beatronome-onboarding-deferred','1');hideOnboarding();}

  function renderKnowledgeMemory(){const fav=$('knowledgeFavorites'),rec=$('knowledgeRecent');if(!fav||!rec)return;const draw=(el,arr,empty)=>{el.innerHTML='';if(!arr.length){el.innerHTML=`<span class="knowledge-memory-empty">${empty}</span>`;return;}arr.slice(0,6).forEach(x=>{const b=document.createElement('button');b.textContent=x.label;b.onclick=()=>{switchTab('knowledge');window.BeatronomeKnowledgeFocus?.(x);};el.appendChild(b);});};draw(fav,state.library.knowledgeFavorites||[],'☆로 저장한 항목이 없습니다.');draw(rec,state.library.knowledgeRecent||[],'최근 본 항목이 없습니다.');}
  function knowledgeRecord(item){if(!item?.id)return;const arr=state.library.knowledgeRecent||(state.library.knowledgeRecent=[]);state.library.knowledgeRecent=[item,...arr.filter(x=>x.id!==item.id)].slice(0,10);persist();renderKnowledgeMemory();}
  function knowledgeToggleFavorite(item){if(!item?.id)return false;const arr=state.library.knowledgeFavorites||(state.library.knowledgeFavorites=[]),exists=arr.some(x=>x.id===item.id);state.library.knowledgeFavorites=exists?arr.filter(x=>x.id!==item.id):[item,...arr].slice(0,30);persist();renderKnowledgeMemory();notify(exists?'즐겨찾기에서 제거했습니다.':'즐겨찾기에 저장했습니다.');return !exists;}
  function knowledgePractice(item){if(playing)stop();captureUndo('Knowledge 연습 시작');state.groove.genreEnabled=false;state.playbackMode='metro';if(!state.ui.bpmLocked)state.bpm=clamp(Number(item?.bpm)||100,BPM_MIN,BPM_MAX);state.subdivision=item?.type==='scale'?2:1;state.practice.countInBars=1;persist();renderAll();switchTab('metronome');notify(`${item?.label||'이론'} · ${state.bpm} BPM 연습`);}
  window.BeatronomeBridge={recordKnowledge:knowledgeRecord,toggleKnowledgeFavorite:knowledgeToggleFavorite,startKnowledgePractice:knowledgePractice,isKnowledgeFavorite:id=>(state.library.knowledgeFavorites||[]).some(x=>x.id===id),refreshKnowledgeMemory:renderKnowledgeMemory,
    getEar:()=>JSON.parse(JSON.stringify(cleanEar(state.library.ear))),setEar:patch=>{state.library.ear=cleanEar({...cleanEar(state.library.ear),...patch});persist();return JSON.parse(JSON.stringify(state.library.ear));},
    earAudio:async()=>{await ensureAudio();return {ctx:audioCtx,out:master};},earReferenceA:()=>state.tuner.referenceA,logEar:seconds=>addPracticeSeconds('ear',seconds),
    getChordPractice:()=>({...state.chords}),setChordPractice:patch=>{state.chords=cleanChords({...state.chords,...patch});persist();return {...state.chords};},
    getChordCharts:()=>state.library.chordCharts||[],
    saveChordChart:({id,name,text})=>{captureUndo('코드 진행 저장');const list=state.library.chordCharts||[],item={id:id||uid(),name:String(name).slice(0,60),text:String(text).slice(0,2000),updatedAt:Date.now()};state.library.chordCharts=list.some(x=>x.id===item.id)?list.map(x=>x.id===item.id?item:x):[item,...list];persist();return item.id;},
    deleteChordChart:id=>{captureUndo('코드 진행 삭제');state.library.chordCharts=(state.library.chordCharts||[]).filter(x=>x.id!==id);persist();}};

  const APP_VERSION='0.34';
  let swRegistration=null;
  let offlinePreparing=false;
  let updateWorker=null;
  // v0.20 auto-apply: a new version used to be applied only on the "next launch",
  // but iOS home-screen apps are usually resumed, not relaunched, so users kept
  // seeing the old version until a manual refresh. Now, once the new service
  // worker controls this page, the page reloads itself at the first moment it
  // would not interrupt anything (no playback, tuner, open local file or typing).
  const UPDATE_RELOAD_KEY='beatronome-update-reload-for';
  let pendingUpdateVersion='',updateRetryTimer=null,updateReloading=false;
  function updateBlocker(){
    if(playing||startPending)return '메트로놈 재생 중';
    if(tunerStream)return '튜너 사용 중';
    const backing=window.BeatronomeBackingAPI?.getUpdateBlocker?.();if(backing)return backing;
    const a=document.activeElement;
    if(a&&(a.tagName==='TEXTAREA'||a.isContentEditable||(a.tagName==='INPUT'&&!['range','checkbox','radio','button','submit','file'].includes(a.type))))return '입력 중';
    return '';
  }
  function showUpdateBanner(blocker){
    const bar=$('appUpdateBanner');if(!bar)return;
    $('appUpdateBannerText').textContent=blocker?`새 버전 v${pendingUpdateVersion} 준비됨 · ${blocker} — 끝나면 자동 적용`:`새 버전 v${pendingUpdateVersion} 준비됨`;
    bar.classList.remove('hidden');
  }
  function hideUpdateBanner(){$('appUpdateBanner')?.classList.add('hidden');}
  function applyUpdateNow(manual=false){
    if(updateReloading)return;
    let tried='';try{tried=sessionStorage.getItem(UPDATE_RELOAD_KEY)||'';}catch{}
    if(!manual&&tried===pendingUpdateVersion){showUpdateBanner('');return;} // never loop automatically
    updateReloading=true;flushPendingBpmSave();hideUpdateBanner();
    notify(`새 버전 v${pendingUpdateVersion}로 업데이트합니다.`);
    setTimeout(()=>{
      if(!manual&&updateBlocker()){updateReloading=false;showUpdateBanner(updateBlocker());return;} // user started something
      try{sessionStorage.setItem(UPDATE_RELOAD_KEY,pendingUpdateVersion);}catch{} // mark only when really reloading
      location.reload();
    },manual?150:700);
  }
  function tryApplyUpdate(){
    if(!pendingUpdateVersion||updateReloading)return false;
    const blocker=updateBlocker();
    if(blocker){showUpdateBanner(blocker);return false;}
    applyUpdateNow(false);return true;
  }
  $('appUpdateNow')?.addEventListener('click',()=>{if(playing)stop();applyUpdateNow(true);});
  async function onServiceWorkerControllerChange(){
    const st=await swRequest('GET_OFFLINE_STATUS');const v=st?.version;
    if(!v||v===APP_VERSION)return;
    pendingUpdateVersion=v;setUpdateUi('ready');
    if(!updateRetryTimer)updateRetryTimer=setInterval(tryApplyUpdate,4000);
    tryApplyUpdate();
  }
  let updateReady=false;
  function networkLabel(){return navigator.onLine?'인터넷 연결됨 · 저장본 우선 실행':'현재 오프라인 · 저장된 앱으로 실행 중';}
  function setUpdateUi(mode='checking'){
    const title=$('appUpdateTitle'),text=$('appUpdateText'),hint=$('appUpdateHint'),badge=document.querySelector('.version-badge');
    if(!title||!text||!hint)return;
    if(mode==='ready'){title.textContent='업데이트 준비 완료';text.textContent='새 버전을 백그라운드에 받아두었습니다.';hint.textContent='재생·튜너·열린 음원이 없으면 바로, 사용 중이면 끝난 뒤 자동으로 적용됩니다. 새로고침은 필요 없습니다.';badge?.classList.add('update-ready');badge?.setAttribute('title','새 버전 준비됨 · 사용이 끝나면 자동 적용');}
    else if(mode==='latest'){title.textContent='앱 업데이트';text.textContent=`현재 v${APP_VERSION} · 최신 상태`;hint.textContent='새 버전은 백그라운드에서 받아 두었다가, 재생 중이 아닐 때 자동으로 적용됩니다.';badge?.classList.remove('update-ready');badge?.setAttribute('title',`Beatronome v${APP_VERSION}`);}
    else if(mode==='offline'){title.textContent='앱 업데이트';text.textContent=`현재 v${APP_VERSION} · 오프라인`;hint.textContent='인터넷이 연결되면 새 버전을 자동 확인합니다.';}
    else{title.textContent='앱 업데이트';text.textContent='새 버전을 확인하는 중입니다.';hint.textContent='업데이트가 있어도 현재 연주/튜너 화면은 바뀌지 않습니다.';}
  }
  function markUpdateReady(worker){
    if(!worker)return;updateWorker=worker;updateReady=true;setUpdateUi('ready');
  }
  function watchServiceWorkerRegistration(reg){
    if(!reg)return;if(reg.waiting)markUpdateReady(reg.waiting);
    reg.addEventListener('updatefound',()=>{const worker=reg.installing;if(!worker)return;worker.addEventListener('statechange',()=>{if(worker.state==='installed'&&navigator.serviceWorker.controller)markUpdateReady(reg.waiting||worker);});});
  }
  async function checkForAppUpdate(){
    if(!swRegistration||!navigator.onLine){setUpdateUi(navigator.onLine?'checking':'offline');return;}
    try{setUpdateUi(updateReady?'ready':'checking');await swRegistration.update();if(swRegistration.waiting)markUpdateReady(swRegistration.waiting);else if(!updateReady)setUpdateUi('latest');}
    catch(e){console.warn('Beatronome update check failed',e);if(!updateReady)setUpdateUi('latest');}
  }
  function setOfflineUi(status){
    const title=$('offlineReadyTitle'),text=$('offlineStatusText'),bar=$('offlineProgressBar'),conn=$('offlineConnectionText'),btn=$('prepareOffline');
    if(!title||!text||!bar||!conn||!btn)return;
    conn.textContent=networkLabel();
    if(!('serviceWorker' in navigator)){
      title.textContent='오프라인 사용 미지원';title.className='offline';text.textContent='이 브라우저에서는 Service Worker를 사용할 수 없습니다.';bar.style.width='0%';btn.disabled=true;return;
    }
    if(!status){title.textContent='오프라인 사용 준비';title.className='partial';text.textContent='오프라인 데이터 상태를 확인하는 중입니다.';bar.style.width='0%';return;}
    const pct=status.total?Math.round(status.cached/status.total*100):0;bar.style.width=`${pct}%`;
    if(status.ready){title.textContent='OFFLINE READY ✓';title.className='ready';text.textContent=`앱·아이콘·Basic 음원 ${status.cached}/${status.total}개 저장 완료 · 비행기 모드 사용 가능`;btn.textContent='다시 확인';btn.disabled=false;}
    else{title.textContent=navigator.onLine?'오프라인 준비 필요':'오프라인 데이터 불완전';title.className=navigator.onLine?'partial':'offline';text.textContent=`${status.cached}/${status.total}개 저장됨 · ${status.total-status.cached}개 남음`;btn.textContent=navigator.onLine?'준비하기':'연결 후 준비';btn.disabled=!navigator.onLine;}
  }
  async function swRequest(type){
    if(!('serviceWorker' in navigator))return null;
    try{
      const reg=swRegistration||await navigator.serviceWorker.ready;const target=navigator.serviceWorker.controller||reg.active||reg.waiting;
      if(!target)return null;
      return await new Promise((resolve,reject)=>{const channel=new MessageChannel();const timer=setTimeout(()=>reject(new Error('service worker timeout')),15000);channel.port1.onmessage=e=>{clearTimeout(timer);resolve(e.data||null);};target.postMessage({type},[channel.port2]);});
    }catch(e){console.warn('Beatronome SW request failed',e);return null;}
  }
  async function refreshOfflineStatus(){setOfflineUi(null);const status=await swRequest('GET_OFFLINE_STATUS');setOfflineUi(status);return status;}
  async function prepareOffline(userTriggered=true){
    if(offlinePreparing)return;if(!navigator.onLine){notify('인터넷 연결 후 오프라인 데이터를 준비해주세요.');setOfflineUi(await swRequest('GET_OFFLINE_STATUS'));return;}
    offlinePreparing=true;const btn=$('prepareOffline');if(btn){btn.disabled=true;btn.textContent='저장 중…';}
    if(userTriggered&&navigator.storage?.persist){try{await navigator.storage.persist();}catch{}}
    const status=await swRequest('PREPARE_OFFLINE');offlinePreparing=false;setOfflineUi(status);
    if(userTriggered)notify(status?.ready?'오프라인 사용 준비가 완료되었습니다.':'일부 파일을 받지 못했습니다. 연결 상태를 확인해주세요.');
  }
  async function registerOfflineWorker(){
    if(!('serviceWorker' in navigator)){setOfflineUi(null);setUpdateUi('offline');return;}
    try{
      navigator.serviceWorker.addEventListener('controllerchange',()=>{onServiceWorkerControllerChange();});
      swRegistration=await navigator.serviceWorker.register(`./sw.js?v=${APP_VERSION}`,{updateViaCache:'none'});
      watchServiceWorkerRegistration(swRegistration);
      await navigator.serviceWorker.ready;
      await checkForAppUpdate();
      let status=await refreshOfflineStatus();
      if(status&&!status.ready&&navigator.onLine){await prepareOffline(false);status=await refreshOfflineStatus();}
      // v0.18: the cleanup message existed but was never sent, so every release
      // left another ~1.3 MB offline cache behind (shared origin quota). Only
      // when THIS page's version owns a complete cache are older Beatronome
      // caches removed; other apps on the same github.io origin are untouched.
      try{if(sessionStorage.getItem(UPDATE_RELOAD_KEY)===APP_VERSION)sessionStorage.removeItem(UPDATE_RELOAD_KEY);}catch{}
      if(status?.ready&&status.version===APP_VERSION){const r=await swRequest('CLEANUP_OLD_OFFLINE_CACHES');if(r?.deleted)console.info(`Beatronome removed ${r.deleted} old offline cache(s)`);}
    }catch(e){console.warn('Beatronome service worker registration failed',e);setOfflineUi(null);setUpdateUi(navigator.onLine?'latest':'offline');}
  }
  function resetSettings(){if(playing)stop();if(tunerStream||tunerMicPending)stopTunerMic();captureUndo('설정 초기화');const library=state.library,cloudDeletedPresetIds=state.cloudDeletedPresetIds;state=deepMerge(defaults,{library,cloudDeletedPresetIds});trainingExpanded=state.practice.trainingExpanded;selectedChainIndex=0;selectedGenre='Rock';persist();renderAll();notify('기본값으로 초기화했습니다.');}

  // Native selects are shared by the live metronome and Meter Chain editors.
  for(let i=1;i<=16;i++){
    for(const id of ['beatsPerBar','chainEditBeats','chainAddBeats']){
      const o=document.createElement('option');o.value=o.textContent=String(i);$(id).appendChild(o);
    }
  }
  $('chainAddBeats').value='4';
  $('liveChangeApply').onchange=e=>{state.ui.changeApply=e.target.value;persist();renderUiExtras();};
  $('chainPatternSave').onclick=saveChainPreset; $('chainPatternLoad').onclick=loadChainPreset; $('chainPatternDelete').onclick=deleteChainPreset;
  $('beatsPerBar').onchange=e=>{const next=Number(e.target.value);captureUndo('박자 변경');setSelectedMeterField('beats',next);renderCore();};
  $('denominator').onchange=e=>{const next=Number(e.target.value);captureUndo('박자 변경');setSelectedMeterField('denominator',next);renderCore();};
  $('subdivision').onchange=e=>{const next=Number(e.target.value);changeSubdivisionLive(next);};
  $('beatsMinus').onclick=()=>stepBeats(-1);$('beatsPlus').onclick=()=>stepBeats(1);
  // v0.24 tuner: secondary settings fold away so note, needle, mic button and strings fit one screen.
  function renderTunerSettingsFold(){const open=!!state.ui.tunerSettingsOpen,b=$('tunerSettingsToggle');if(!b)return;b.setAttribute('aria-expanded',String(open));$('tabTuner').classList.toggle('tuner-settings-open',open);$('tunerSettingsSummary').textContent=`${state.tuner.referenceA} Hz`;}
  $('tunerSettingsToggle').onclick=()=>{state.ui.tunerSettingsOpen=!state.ui.tunerSettingsOpen;persist();renderTunerSettingsFold();};
  $$('[data-groove-view]').forEach(b=>b.onclick=()=>{state.ui.grooveView=b.dataset.grooveView;persist();renderGrooveMetro();});
  $('grooveBeatsMinus').onclick=()=>stepBeats(-1);$('grooveBeatsPlus').onclick=()=>stepBeats(1);
  $$('#grooveDenSeg [data-den]').forEach(b=>b.onclick=()=>pickSelect('denominator',b.dataset.den));
  bindMainBpmStep($('grooveBpmMinus'),-1);bindMainBpmStep($('grooveBpmPlus'),1);$('grooveTap').onclick=handleTapTempo;
  $('grooveMetroPlay').onclick=()=>playing?stop():start();$('grooveHeroPlay').onclick=()=>playing?stop():start();
  $$('#denominatorSeg [data-den]').forEach(b=>b.onclick=()=>pickSelect('denominator',b.dataset.den));
  $$('#subdivisionSeg [data-sub]').forEach(b=>b.onclick=()=>pickSelect('subdivision',b.dataset.sub));
  $('openMeterChainSheet').onclick=()=>openM22Sheet('meterChainSheet');$('openQuickSetupSheet').onclick=()=>openM22Sheet('quickSetupSheet');
  $$('.m22-sheet-backdrop').forEach(el=>el.addEventListener('click',e=>{if(e.target===el)closeM22Sheet();}));
  $$('[data-m22-close]').forEach(b=>b.onclick=closeM22Sheet);
  $$('[data-backbeat]').forEach(b=>b.onclick=toggleBackbeat);bindMainBpmStep($('chordBpmMinus'),-1);bindMainBpmStep($('chordBpmPlus'),1);
  $$('[data-m22-play]').forEach(b=>b.onclick=()=>playing?stop():start());
  // v0.30: an installed iPhone app may get a window that stops above the home bar (screen 812, window 762 on a 12 mini)
  // while still reporting the home-bar inset; the menu then wasted 34px that START needed.
  const markShortViewport=()=>{const app=navigator.standalone===true||window.matchMedia?.('(display-mode: standalone)').matches;document.body.classList.toggle('viewport-short',!!app&&window.innerHeight>window.innerWidth&&screen.height-window.innerHeight>=34);};
  try{const nav=document.querySelector('.bottom-nav');const setNavH=()=>{markShortViewport();return document.documentElement.style.setProperty('--m22-nav-h',`${Math.ceil(nav?.getBoundingClientRect().height||76)}px`);};setNavH();
    // v0.27: watch the border box — the iPhone home-bar inset is nav PADDING (env(safe-area-inset-bottom)), which a
    // content-box observer never reports, so the full-screen tabs could end up taller than the space above the menu.
    if(window.ResizeObserver&&nav){try{new ResizeObserver(setNavH).observe(nav,{box:'border-box'});}catch{new ResizeObserver(setNavH).observe(nav);}}
    ['resize','orientationchange','pageshow','load'].forEach(ev=>window.addEventListener(ev,setNavH));
    // v0.31: the practice bar and the one-hand bar stay on screen, so pages keep their height free (they used to cover buttons).
    const bars=['globalPracticeBar','oneHandDock'].map($).filter(Boolean),setDocks=()=>{
      const h=bars.map(el=>el.classList.contains('hidden')?0:Math.ceil(el.getBoundingClientRect().height)),root=document.documentElement.style;
      document.body.classList.toggle('bt-practice-bar',h[0]>0);root.setProperty('--bt-practice-h',`${h[0]}px`);
      root.setProperty('--bt-dock-h',`${h.reduce((n,x)=>n+(x?x+6:0),0)}px`);};
    setDocks();bars.forEach(el=>{new MutationObserver(setDocks).observe(el,{attributes:true,attributeFilter:['class']});if(window.ResizeObserver)new ResizeObserver(setDocks).observe(el);});window.visualViewport?.addEventListener('resize',setNavH);[300,1200,3000].forEach(ms=>setTimeout(setNavH,ms));}catch{}
  $('meterChainToggle').onclick=()=>{if(playing)stop();captureUndo('Meter Chain 전환');state.meterChainEnabled=!state.meterChainEnabled;if(state.meterChainEnabled){ensureChain();selectedChainIndex=0;notify('Meter Chain을 켰습니다.');}persist();renderCore();};
  $$('#commonMeterRow [data-meter]').forEach(btn=>btn.onclick=()=>{const[b,d]=btn.dataset.meter.split('/').map(Number);addMeter(b,d);});
  $('chainMoveLeft').onclick=()=>moveSelectedMeter(-1);$('chainMoveRight').onclick=()=>moveSelectedMeter(1);$('chainDuplicate').onclick=duplicateSelectedMeter;$('chainDelete').onclick=deleteSelectedMeter;$('chainRepeatMinus').onclick=()=>changeSelectedRepeat(-1);$('chainRepeatPlus').onclick=()=>changeSelectedRepeat(1);
  for(const [id,field] of [['chainEditBeats','beats'],['chainEditDenominator','denominator']]){
    $(id).onchange=e=>{
      if(!state.meterChainEnabled)return;
      const selected=getSelectedMeter();const next=Number(e.target.value);
      if(next===Number(selected[field]))return;
      stopForChainEdit();captureUndo('Meter Chain 박자 수정');setSelectedMeterField(field,next);renderCore();
    };
  }
  $('chainAddCustom').onclick=()=>addMeter(Number($('chainAddBeats').value),Number($('chainAddDenominator').value));
  $('playButton').onclick=()=>playing?(audioCtx?.state==='running'?stop():recoverAudioPlayback()):start();
  $('audioRecoveryButton').onclick=recoverAudioPlayback;
  updateAudioRecoveryUi();
  // iOS Safari long-press should activate app controls, not text selection/copy.
  // Exempt editable inputs and contenteditable to preserve normal text editing.
  const isEditableTarget=el=>!!el?.closest?.('input,textarea,[contenteditable=""],[contenteditable="true"]');
  const isUiTouchControl=el=>!!el?.closest?.('button,.bpm-drag,.bottom-nav,.beat-grid,.meter-chain-panel .meter-chain-list');
  document.addEventListener('contextmenu',e=>{if(!isEditableTarget(e.target)&&isUiTouchControl(e.target))e.preventDefault();});
  document.addEventListener('selectstart',e=>{if(!isEditableTarget(e.target)&&isUiTouchControl(e.target))e.preventDefault();});
  $('tapTempo').onclick=handleTapTempo;
  // Short tap = 1 BPM, long press = 10 BPM on each repeat tick.
  // Do not add an immediate 1 BPM step when a finger initially touches down:
  // on iOS a 450ms hold must start with exactly +/-10, not +/-1 then +/-10.
  function bindMainBpmStep(button,dir){
    const HOLD_MS=450, REPEAT_MS=180;
    let pressed=false,held=false,delay=null,interval=null,activePointer=null,undoCaptured=false;
    // Touch-generated click events may have detail=0 (same as keyboard clicks).
    // Consume only the corresponding native click after the pointerup step.
    let pointerClickPending=false,pointerClickResetTimer=null;
    const armPointerClick=()=>{
      pointerClickPending=true;
      clearTimeout(pointerClickResetTimer);
      pointerClickResetTimer=setTimeout(()=>{pointerClickPending=false;},800);
    };
    const clearPointerClick=()=>{
      pointerClickPending=false;
      clearTimeout(pointerClickResetTimer);
      pointerClickResetTimer=null;
    };
    const change=step=>{
      const next=clamp(state.bpm+dir*step,BPM_MIN,BPM_MAX);
      if(next===state.bpm)return false;
      const changed=userSetBpm(next,{capture:!undoCaptured});
      if(changed)undoCaptured=true;
      return changed;
    };
    const clear=()=>{clearTimeout(delay);clearInterval(interval);delay=null;interval=null;button.classList.remove('holding');};
    const flush=()=>{if(bpmPersistTimer){clearTimeout(bpmPersistTimer);bpmPersistTimer=null;persist();}};
    button.addEventListener('pointerdown',e=>{
      if(e.button!==0||pressed)return;
      if(state.ui.bpmLocked){notify('BPM Lock이 켜져 있습니다.');return;}
      armPointerClick();
      e.preventDefault();clear();pressed=true;held=false;undoCaptured=false;activePointer=e.pointerId;
      try{button.setPointerCapture(e.pointerId);}catch{}
      delay=setTimeout(()=>{
        if(!pressed)return;
        held=true;button.classList.add('holding');
        if(!change(10))return; // already at the BPM limit
        interval=setInterval(()=>{if(!change(10))clearInterval(interval);},REPEAT_MS);
      },HOLD_MS);
    });
    const finish=(e,cancel=false)=>{
      if(!pressed||(activePointer!==null&&e.pointerId!==activePointer))return;
      const tapped=!held&&!cancel;
      if(cancel)clearPointerClick();
      pressed=false;activePointer=null;clear();
      if(tapped)change(1);
      flush();
    };
    button.addEventListener('pointerup',e=>finish(e));
    button.addEventListener('pointercancel',e=>finish(e,true));
    button.addEventListener('lostpointercapture',e=>finish(e,true));
    // Keyboard/assistive tech generate click with detail=0. Chromium touch
    // also generates a trusted click with detail=0 after pointerup; native
    // pointer clicks are already handled and must not double-adjust BPM.
    button.addEventListener('click',e=>{
      e.preventDefault();
      if(pointerClickPending){clearPointerClick();return;}
      if(e.detail===0){if(change(1))flush();}
    });
    window.addEventListener('blur',()=>{if(pressed){pressed=false;activePointer=null;clear();flush();}clearPointerClick();});
    document.addEventListener('visibilitychange',()=>{if(document.hidden&&pressed){pressed=false;activePointer=null;clear();flush();}});
  }
  bindMainBpmStep($('minusBpm'),-1);
  bindMainBpmStep($('plusBpm'),1);
  $('bpmDrag').onpointerdown=e=>{if(state.ui.bpmLocked){notify('BPM Lock이 켜져 있습니다.');return;}const mobile=window.matchMedia('(max-width: 700px)').matches;drag={x:e.clientX,y:e.clientY,bpm:state.bpm,mobile,mode:null,undo:false};if(!mobile)$('bpmDrag').setPointerCapture?.(e.pointerId);};$('bpmDrag').onpointermove=e=>{if(!drag)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(drag.mobile){if(!drag.mode){if(Math.abs(dy)>Math.abs(dx)&&Math.abs(dy)>5)return;if(Math.abs(dx)<8)return;drag.mode='horizontal';if(!drag.undo){captureUndo('BPM 드래그');drag.undo=true;}}if(drag.mode!=='horizontal')return;userSetBpm(drag.bpm+Math.round(dx/6));}else{if(!drag.undo){captureUndo('BPM 드래그');drag.undo=true;}userSetBpm(drag.bpm+Math.round((dx-dy*.65)/6));}};$('bpmDrag').onpointerup=$('bpmDrag').onpointercancel=()=>{if(drag?.undo&&bpmPersistTimer){clearTimeout(bpmPersistTimer);bpmPersistTimer=null;persist();}drag=null;};$('bpmDrag').onwheel=e=>{if(!e.altKey)return;e.preventDefault();userSetBpm(state.bpm+(e.deltaY<0?1:-1),{capture:true});};
  $('trainingToggle').onclick=()=>setTrainingPaneOpen(!trainingExpanded);$$('[data-toggle]').forEach(btn=>btn.onclick=()=>setTraining(btn.dataset.toggle,!state.training[btn.dataset.toggle]));$('randomMute').oninput=e=>setTraining('randomMute',Number(e.target.value));$('gradualTarget').oninput=e=>setTraining('gradualTarget',Number(e.target.value));$('volume').oninput=e=>{state.volume=Number(e.target.value)/100;persist();renderSound();announceClickVolume();};$('outputBoost').oninput=e=>{state.outputBoost=Number(e.target.value)/100;persist();applyOutputBoost();renderSound();};$$('#boostPresets [data-boost]').forEach(btn=>btn.onclick=()=>{state.outputBoost=clamp(Number(btn.dataset.boost),.5,4);persist();applyOutputBoost();renderSound();notify(`전체 출력 ${Math.round(state.outputBoost*100)}%`);});
  $$('.stepper').forEach(s=>s.querySelectorAll('[data-step]').forEach(btn=>btn.onclick=()=>{const k=s.dataset.stepper,delta=Number(btn.dataset.step),bounds={soundBars:[1,16],muteBars:[1,16],tempoStep:[1,20],everyBars:[1,16],targetBpm:[30,300]}[k];setTraining(k,clamp(state.training[k]+delta,bounds[0],bounds[1]));}));
  $$('#tempoMode button').forEach(b=>b.onclick=()=>setTraining('tempoMode',b.dataset.mode));$$('#gradualSeconds button').forEach(b=>b.onclick=()=>setTraining('gradualSeconds',Number(b.dataset.sec)));$$('#timerMinutes button').forEach(b=>b.onclick=()=>setTraining('timerMinutes',Number(b.dataset.min)));

  $$('#playbackMode button').forEach(b=>b.onclick=()=>{if(state.groove.genreEnabled===false&&b.dataset.playback!=='metro')return;state.playbackMode=b.dataset.playback;persist();renderGroove();renderCore();});
  $('drumKit').onchange=e=>{state.groove.kit=e.target.value;state.groove.selectedName='Custom';persist();renderGroove();};
  $('drumVolume').oninput=e=>{state.groove.volume=Number(e.target.value)/100;persist();renderGroove();};
  $('swingAmount').oninput=e=>{state.groove.swing=Number(e.target.value);state.groove.selectedName='Custom';persist();renderGroove();};
  $('humanizeAmount').oninput=e=>{state.groove.humanize=Number(e.target.value);persist();renderGroove();};
  $('drumDropout').oninput=e=>{state.groove.dropout=Number(e.target.value);persist();renderGroove();};
  $('clearDrums').onclick=()=>{DRUM_INSTRUMENTS.forEach(([k])=>state.groove.instruments[k].pattern=empty16());state.groove.selectedName='Custom';persist();renderGroove();notify('드럼 패턴을 비웠습니다.');};

  $('tunerInstrument').onchange=e=>{state.tuner.instrument=e.target.value;state.tuner.tuning=state.tuner.instrument==='chromatic'?'standard':(getInstrumentTunings(state.tuner.instrument)[0]?.[0]||'standard');tunerActiveString=-1;persist();renderTuner();};
  $('tunerTuning').onchange=e=>{state.tuner.tuning=e.target.value;if(state.tuner.tuning==='custom'&&!state.tuner.custom[state.tuner.instrument])state.tuner.custom[state.tuner.instrument]=(getInstrumentTunings()[0]?.[2]||[]).slice();tunerActiveString=-1;persist();renderTuner();};
  $('tunerAminus').onclick=()=>{state.tuner.referenceA=clamp(state.tuner.referenceA-1,430,450);persist();renderTuner();};$('tunerAplus').onclick=()=>{state.tuner.referenceA=clamp(state.tuner.referenceA+1,430,450);persist();renderTuner();};
  $('toggleTunerMic').onclick=()=>tunerStream?stopTunerMic():startTunerMic();
  $('tunerDisplayMode').onchange=e=>{state.tuner.displayMode=e.target.value;persist();renderTuner();};$('tunerSensitivity').onchange=e=>{state.tuner.sensitivity=e.target.value;persist();renderTuner();};$('tunerNoiseGate').oninput=e=>{state.tuner.noiseGate=Number(e.target.value);persist();renderTuner();};

  if($('openMiniMode'))$('openMiniMode').onclick=()=>setMiniMode(true);$('settingsMiniMode').onclick=()=>setMiniMode(true);$('closeMiniMode').onclick=()=>setMiniMode(false);$('miniPlay').onclick=()=>playing?stop():start();$('miniTap').onclick=()=>$('tapTempo').click();bindMainBpmStep($('miniMinus'),-1);bindMainBpmStep($('miniPlus'),1);$('miniMute').onclick=toggleMiniMute;
  // Legacy mobile scroll dock was removed in v0.12.0; no bindings should target it.
  $('beatStatePopover').querySelectorAll('[data-beat-state]').forEach(b=>b.onclick=()=>setBeatState(beatPopoverIndex,b.dataset.beatState));
  document.addEventListener('pointerdown',e=>{const pop=$('beatStatePopover');if(pop&&!pop.classList.contains('hidden')&&!pop.contains(e.target)&&!e.target.closest('.beat-dot'))closeBeatStatePopover();});
  $('themeSelect').onchange=e=>{state.ui.theme=e.target.value;persist();renderUiExtras();};
  $('performanceToggle').onclick=()=>{state.ui.performanceMode=!state.ui.performanceMode;persist();renderUiExtras();notify(state.ui.performanceMode?'성능 모드 ON':'성능 모드 OFF');};
  ['quickAction1','quickAction2','quickAction3'].forEach((id,idx)=>{const el=$(id);if(el)el.onchange=e=>{state.ui.quickActions[idx]=e.target.value;persist();renderQuickActions();};});
  $('bpmLock').onclick=toggleBpmLock;if($('openStageMode'))$('openStageMode').onclick=()=>setStageMode(true);if($('moreStageMode'))$('moreStageMode').onclick=()=>setStageMode(true);$('closeStageMode').onclick=()=>setStageMode(false);$('stagePlay').onclick=()=>playing?stop():start();bindMainBpmStep($('stageMinus'),-1);bindMainBpmStep($('stagePlus'),1);$('stageTap').onclick=handleTapTempo;
  const stageGuard=()=>{if(state.ui.bpmLocked){notify('BPM Lock 중에는 박자를 바꿀 수 없습니다.');return false;}return true;};
  $('stageBeatsMinus').onclick=()=>{if(stageGuard())stepBeats(-1);};$('stageBeatsPlus').onclick=()=>{if(stageGuard())stepBeats(1);};
  $('stageDen').onclick=()=>{if(!stageGuard())return;const d=[2,4,8,16],cur=getSelectedMeter().denominator;pickSelect('denominator',d[(d.indexOf(cur)+1)%d.length]);};
  $('stageSub').onclick=()=>{if(!stageGuard())return;const i=STAGE_SUB_ORDER.indexOf(state.subdivision);pickSelect('subdivision',STAGE_SUB_ORDER[(i+1)%STAGE_SUB_ORDER.length]);};
  $('stagePulseToggle').onclick=()=>{state.ui.stagePulse=state.ui.stagePulse===false;persist();renderStage();};$('stageLock').onclick=toggleBpmLock;$('stageOverlay').onclick=e=>{if(!state.ui.stageTapPlay||e.target.closest('button'))return;playing?stop():start();};bindHoldAction($('stagePrev'),()=>stepActivePractice(-1));bindHoldAction($('stageNext'),()=>stepActivePractice(1));$('oneHandPlay').onclick=()=>playing?stop():start();$('oneHandTap').onclick=handleTapTempo;$('oneHandMinus').onclick=()=>userSetBpm(state.bpm-1,{capture:true});$('oneHandPlus').onclick=()=>userSetBpm(state.bpm+1,{capture:true});$('oneHandLock').onclick=toggleBpmLock;$('undoAction').onclick=restoreUndo;$('openGlobalSearch').onclick=openGlobalSearch;$('closeGlobalSearch').onclick=closeGlobalSearch;$('globalSearchOverlay').onclick=e=>{if(e.target===$('globalSearchOverlay'))closeGlobalSearch();};$('globalSearchInput').oninput=e=>renderGlobalSearch(e.target.value);$('interfaceSize').onchange=e=>{state.ui.interfaceSize=e.target.value;persist();renderUiExtras();};$('oneHandToggle').onclick=()=>{state.ui.oneHand=!state.ui.oneHand;persist();renderUiExtras();};$('stageTapToggle').onclick=()=>{state.ui.stageTapPlay=!state.ui.stageTapPlay;persist();renderUiExtras();};$('latencyCalibration').oninput=e=>{state.ui.audioLatencyMs=Number(e.target.value);persist();renderUiExtras();};$('replayOnboarding').onclick=()=>{$('settingsModal').classList.add('hidden');openOnboarding();};$('skipOnboarding').onclick=deferOnboarding;$('neverOnboarding').onclick=()=>{completeOnboarding();notify('처음 사용 안내를 다시 표시하지 않습니다.');};$('nextOnboarding').onclick=()=>{if(onboardingIndex>=ONBOARDING.length-1)completeOnboarding();else{onboardingIndex++;renderOnboarding();}};

  // v0.9 UX controls
  Object.entries(SOUND_LABELS).forEach(([k,v])=>{const o=document.createElement('option');o.value=k;o.textContent=v;$('quickSoundSelect')?.appendChild(o);});
  $('quickSoundSelect').onchange=e=>{state.sound=e.target.value;persist();renderAll();};
  $('countInBars').onchange=e=>{state.practice.countInBars=Number(e.target.value);persist();renderUiExtras();};
  $('toggleSimpleMode').onclick=()=>setAdvancedFeaturesVisible(state.practice.simpleMode);
  $('flashToggle').onclick=()=>{state.practice.flash=!state.practice.flash;persist();renderUiExtras();};
  $('vibrateToggle').onclick=()=>{state.practice.vibrate=!state.practice.vibrate;persist();renderUiExtras();};
  ['focusModeButton','transportFocus'].forEach(id=>{const el=$(id);if(el)el.onclick=()=>setFocusMode(true);});$('closeFocus').onclick=()=>setFocusMode(false);$('focusPlay').onclick=()=>playing?stop():start();$('focusTap').onclick=handleTapTempo;$('focusMinus').onclick=()=>userSetBpm(state.bpm-1,{capture:true});$('focusPlus').onclick=()=>userSetBpm(state.bpm+1,{capture:true});
  ['quickSavePreset','quickSaveTop','transportSave'].forEach(id=>{const el=$(id);if(el)el.onclick=quickSaveCurrent;});
  $$('[data-core-tab]').forEach(b=>b.onclick=()=>switchTab(b.dataset.coreTab));
  $$('.more-launch[data-open-tab]').forEach(b=>b.onclick=()=>switchTab(b.dataset.openTab));$$('[data-return-more]').forEach(b=>b.onclick=()=>switchTab('more'));const practiceToolsClose=$('tabPracticeTools')?.querySelector('[data-return-more]');if(practiceToolsClose)practiceToolsClose.onclick=()=>switchTab($('backPracticePlayer')?.dataset.returnTo||'practice');$$('[data-return-metronome]').forEach(b=>b.onclick=()=>switchTab('metronome'));if($('openPracticeTools'))$('openPracticeTools').onclick=()=>{const back=$('backPracticePlayer');if(back){back.dataset.returnTo='practice';back.textContent='← PLAYER';}switchTab('practiceTools');};if($('morePracticeTools'))$('morePracticeTools').onclick=()=>{const back=$('backPracticePlayer');if(back){back.dataset.returnTo='more';back.textContent='✕ 닫기';}switchTab('practiceTools');};if($('backPracticePlayer'))$('backPracticePlayer').onclick=()=>switchTab($('backPracticePlayer').dataset.returnTo||'practice');$$('[data-practice-tool]').forEach(btn=>btn.onclick=()=>{const name=btn.dataset.practiceTool;$$('[data-practice-tool]').forEach(b=>b.classList.toggle('active',b===btn));$$('.practice-tool-panel').forEach(p=>p.classList.remove('active'));const panel=$(`practiceTool${name[0].toUpperCase()+name.slice(1)}`);if(panel)panel.classList.add('active');window.scrollTo(0,0);});$('moreSettings').onclick=()=>{$('settingsModal').classList.remove('hidden');refreshOfflineStatus();renderCloudUi();};
  $('settingsManual').onclick=()=>{$('settingsModal').classList.add('hidden');switchTab('manual');};
  $('manualSearch').oninput=e=>{const q=e.target.value.trim().toLowerCase();$$('.manual-card').forEach(c=>c.classList.toggle('hidden',!!q&&!((c.dataset.manual||'')+' '+c.textContent).toLowerCase().includes(q)));};
  $('addRoutineStep').onclick=()=>{routineDraft.push({id:uid(),durationMin:Number($('routineStepMinutes').value),snapshot:snapshotState()});renderPractice();};
  $('saveRoutine').onclick=()=>{if(!routineDraft.length){notify('루틴 단계를 먼저 추가해주세요.');return;}const name=$('routineName').value.trim()||`Routine ${state.library.routines.length+1}`;state.library.routines.unshift({id:uid(),name,steps:JSON.parse(JSON.stringify(routineDraft)),updatedAt:Date.now()});routineDraft=[];$('routineName').value='';persist();renderPractice();notify('연습 루틴을 저장했습니다.');};
  $('addSetlistSong').onclick=()=>{const name=$('songName').value.trim()||`Song ${setlistDraft.length+1}`,note=$('songNote').value.trim();setlistDraft.push({id:uid(),name,note,snapshot:snapshotState()});$('songName').value='';$('songNote').value='';renderPractice();};
  $('saveSetlist').onclick=()=>{if(!setlistDraft.length){notify('곡을 먼저 추가해주세요.');return;}const name=$('setlistName').value.trim()||`Set List ${state.library.setlists.length+1}`,payload={id:setlistEditingId||uid(),name,songs:JSON.parse(JSON.stringify(setlistDraft)),updatedAt:Date.now()};if(setlistEditingId){const i=state.library.setlists.findIndex(x=>x.id===setlistEditingId);if(i>=0)state.library.setlists[i]=payload;else state.library.setlists.unshift(payload);}else state.library.setlists.unshift(payload);setlistEditingId=null;setlistDraft=[];$('setlistName').value='';persist();renderPractice();notify('세트리스트를 저장했습니다.');};
  $('practicePrev').onclick=()=>stepActivePractice(-1);$('practiceNext').onclick=()=>stepActivePractice(1);$('practiceStop').onclick=stopPracticeSession;$('globalPracticePrev').onclick=()=>stepActivePractice(-1);$('globalPracticeNext').onclick=()=>stepActivePractice(1);$('globalPracticeClose').onclick=stopPracticeSession;
  $('clearPracticeLog').onclick=()=>{if(confirm('연습 기록을 모두 지울까요?')){captureUndo('연습 기록 삭제');state.library.practiceLogs={};persist();renderPracticeStats();}};$('exportBackup').onclick=exportBackup;$('importBackupButton').onclick=()=>$('importBackupFile').click();$('importBackupFile').onchange=e=>{const f=e.target.files?.[0];if(f)importBackupFile(f);e.target.value='';};
  if($('cloudTopBadge'))$('cloudTopBadge').onclick=()=>{$('settingsModal').classList.remove('hidden');refreshOfflineStatus();renderCloudUi();};
  $('homeLogoButton').onclick=()=>{closeGlobalSearch();if(stageMode)setStageMode(false);if(focusMode)setFocusMode(false);$('settingsModal')?.classList.add('hidden');switchTab('metronome');window.scrollTo({top:0,left:0,behavior:'auto'});};

  function collectAudioDiagnostics(){
    return {version:APP_VERSION,collectedAt:new Date().toISOString(),platform:/iPad|iPhone|iPod/.test(navigator.userAgent)?'iOS':'browser',
      playing,visibility:document.visibilityState,context:audioCtx?.state||'not-created',
      driver:clockDriver,recoveryNeeded:audioRecoveryNeeded,recoveryAttempts:audioRecoveryCount,
      bpm:state.bpm,meter:`${getPlaybackMeter().beats}/${getPlaybackMeter().denominator}`,
      subdivision:state.subdivision,liveApply:state.ui.changeApply,timing:getTimingStats(),
      note:'AudioContext schedule stats are NOT physical sound output measurements. No login tokens or browsing history included.'};
  }
  function renderAudioDiagnostics(){
    if(!$('audioStatusValue'))return;
    const info=collectAudioDiagnostics();$('audioStatusValue').textContent=`${info.context}${info.recoveryNeeded?' · 복구 필요':''}`;
    $('audioClockValue').textContent=`${info.driver} · ${info.timing.samples}샘플`;
    $('audioRecoveryCounter').textContent=String(info.recoveryAttempts);
  }
  function downloadDiagnostics(){
    const data=collectAudioDiagnostics(),blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),a=document.createElement('a');
    a.href=URL.createObjectURL(blob);a.download=`Beatronome_Audio_Diagnostics_${practiceDateKey()}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),800);
  }
  $('audioDiagnoseRefresh').onclick=renderAudioDiagnostics;
  $('exportCloudRecovery').onclick=exportLatestCloudSafetyBackup;
  $('audioDebugExport').onclick=downloadDiagnostics;
  setInterval(()=>{if(document.visibilityState==='visible')renderAudioDiagnostics();},1400);
  // v0.19: click volume shared with the YouTube VOLUME card (practice tab).
  function clickVolumePercent(){return Math.round(clamp(Number(state.volume)||0,0.1,1)*100);}
  function announceClickVolume(){document.dispatchEvent(new CustomEvent('beatronome:click-volume',{detail:{percent:clickVolumePercent()}}));}
  function setClickVolumePercent(v){
    const pct=clamp(Math.round((Number(v)||0)/5)*5,10,100);
    if(pct===clickVolumePercent())return pct;
    state.volume=pct/100;persist();renderSound();announceClickVolume();return pct;
  }
  window.BeatronomeAPI={
    getAudioNodeStats:()=>({liveVoiceNodes}),
    qaRenderReferenceTone:(midi,sr,secs)=>renderReferenceToneForQa(midi,sr,secs),qaRenderClick:(sound,role,sr,secs)=>renderClickForQa(sound,role,sr,secs),getSoundList:()=>Object.keys(SOUND_LABELS),getSound:()=>state.sound,qaDetectPitch:(arr,sr)=>detectPitch(Float32Array.from(arr),sr),qaTuningTable:()=>JSON.parse(JSON.stringify(TUNINGS)),
    getClickVolume:()=>clickVolumePercent(),setClickVolume:(v)=>setClickVolumePercent(v),
    isPlaying:()=>playing,getMeter:()=>{const m=getSelectedMeter();return {beats:m.beats,denominator:m.denominator};},
    start:()=>start(),
    syncFirstBeat:(offset=0)=>syncFirstBeat(offset),
    alignBeatAt:(delaySec,beatIndex)=>alignBeatAt(delaySec,beatIndex),getBeatSeconds:()=>{const m=getPlaybackMeter();return {beat:(60/state.bpm)*(4/m.denominator),beats:m.beats};},
    tapTempo:()=>handleTapTempo(),
    getDiagnostics:()=>collectAudioDiagnostics(),
    resumeAudio:()=>ensureAudio().then(()=>{if(playing)scheduleTick();return audioCtx?.state==='running';}).catch(()=>false),
    recoverAudio:()=>recoverAudioPlayback(),
    stop:()=>stop(),
    getBpm:()=>state.bpm,
    setBpm:(value)=>userSetBpm(clamp(Number(value)||state.bpm,BPM_MIN,BPM_MAX),{capture:true}),
    switchTab:(name)=>switchTab(name),
    notify:(message)=>notify(message),
    getVersion:()=>APP_VERSION,
    getDebugSnapshot:()=>({version:APP_VERSION,playing,bpm:state.bpm,meter:`${getPlaybackMeter().beats}/${getPlaybackMeter().denominator}`,subdivision:state.subdivision,tab:state.ui.lastTab,tunerActive:!!tunerStream,audioState:audioCtx?.state||'not-created',audioRecoveryNeeded,audioRecoveryCount,cloudConnected:cloudSessionValid(),offline:!navigator.onLine}),
    restoreCloudSafetyBackup:()=>restoreLatestCloudBackup(),
    getRecoveryCount:()=>load(CLOUD_SAFETY_KEY,[]).length,
    getTimingStats:()=>getTimingStats(),
    getPracticeState:()=>({simpleMode:state.practice.simpleMode,trainingExpanded,training:{...state.training},bpm:state.bpm,subdivision:state.subdivision}),
    // Stable operations for v0.16 preset context sheet. Data stays in the original
    // local-first / cloud-sync stores, not duplicated in the UI layer.
    listPresetSummaries:()=>presets.map(p=>({id:p.id,name:p.name})),
    loadPresetById:(id)=>{const item=presets.find(p=>p.id===id);if(!item)return false;loadPreset(item);return true;},
    renamePresetById:(id,newName)=>{const item=presets.find(p=>p.id===id),name=String(newName||'').trim();if(!item||!name)return false;item.name=name;item.updatedAt=Date.now();persistPresets();renderPresets();notify('프리셋 이름을 변경했습니다.');return true;},
    duplicatePresetById:(id)=>{const src=presets.find(p=>p.id===id);if(!src)return false;const now=Date.now();presets.unshift({...JSON.parse(JSON.stringify(src)),id:uid(),name:`${src.name} 복사본`,savedAt:now,updatedAt:now});persistPresets();renderPresets();notify('프리셋을 복제했습니다.');return true;},
    deletePresetById:(id)=>{captureUndo('프리셋 삭제');const before=presets.length;presets=presets.filter(p=>p.id!==id);if(presets.length===before)return false;cloudDeletePreset(id);persistPresets();renderPresets();notify('프리셋을 삭제했습니다.');return true;}
  };

  // Desktop scrolling uses the browser's native wheel/trackpad behavior.
  // v0.28: shortcuts must not change the metronome behind an open window; Escape also closes settings and focus mode.
  function dialogOpen(){return document.body.classList.contains('bt-preset-open')||$$('.modal-backdrop,.search-overlay,.onboarding-overlay').some(el=>!el.classList.contains('hidden'));}
  document.addEventListener('keydown',e=>{if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();openGlobalSearch();return;}if(e.key==='Escape'){closeGlobalSearch();$('settingsModal')?.classList.add('hidden');closeM22Sheet();if(stageMode)setStageMode(false);if(focusMode)setFocusMode(false);return;}if(e.target?.matches('input,textarea,select')||dialogOpen()||e.metaKey||e.ctrlKey||e.altKey)return;const k=e.key.toLowerCase();if(e.code==='Space'){e.preventDefault();playing?stop():start();}else if(e.key==='ArrowUp'){e.preventDefault();userSetBpm(state.bpm+(e.shiftKey?5:1),{capture:true});}else if(e.key==='ArrowDown'){e.preventDefault();userSetBpm(state.bpm-(e.shiftKey?5:1),{capture:true});}else if(k==='t'){e.preventDefault();handleTapTempo();}else if(k==='m'){e.preventDefault();toggleMiniMute();}else if(k==='f'){e.preventDefault();setFocusMode(!focusMode);}else if(k==='l'){e.preventDefault();toggleBpmLock();}else if(k==='s'){e.preventDefault();setStageMode(!stageMode);}else if(/^[1-9]$/.test(e.key)){const p=presets[Number(e.key)-1];if(p)loadPreset(p);}});
  $$('.bottom-nav button').forEach(b=>b.onclick=()=>switchTab(b.dataset.tab));$('savePreset').onclick=savePreset;if($('openSettings'))$('openSettings').onclick=()=>{$('settingsModal').classList.remove('hidden');refreshOfflineStatus();renderCloudUi();};$('closeSettings').onclick=()=>$('settingsModal').classList.add('hidden');$('settingsModal').onclick=e=>{if(e.target===$('settingsModal'))$('settingsModal').classList.add('hidden');};$('resetSettings').onclick=resetSettings;$('prepareOffline').onclick=()=>{if(offlinePreparing)return;if($('prepareOffline').textContent==='다시 확인')refreshOfflineStatus();else prepareOffline(true);};
  $('cloudLogin').onclick=cloudSignIn;$('cloudSignup').onclick=cloudSignUp;$('cloudSyncNow').onclick=()=>syncCloud(false);$('cloudLogout').onclick=cloudLogout;$('cloudAutoSync').onchange=e=>{cloudMeta.autoSync=!!e.target.checked;persistCloudMeta();renderCloudUi();if(cloudMeta.autoSync)scheduleCloudSync(200);};
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'){settleDeadlines();if(tunerStream)tunerLogStart=Date.now();configureIOSAudioSession(tunerStream?'play-and-record':'playback');if(playing){resumePlayingOnReturn();startVisualLoop();}requestWakeLock();refreshOfflineStatus();checkForAppUpdate();setTimeout(tryApplyUpdate,300);if(cloudSessionValid()&&navigator.onLine)scheduleCloudSync(300);}else{flushPendingBpmSave();checkpointPracticeLogs();if(playing){scheduleTick();cancelAnimationFrame(rafId);}wakeLock=null;}});window.addEventListener('pagehide',flushPendingBpmSave);window.addEventListener('pageshow',()=>{settleDeadlines();configureIOSAudioSession(tunerStream||tunerMicPending?'play-and-record':'playback');resumePlayingOnReturn();requestWakeLock();refreshOfflineStatus();checkForAppUpdate();renderCloudUi();if(cloudSessionValid()&&navigator.onLine)scheduleCloudSync(300);});window.addEventListener('online',()=>{refreshOfflineStatus().then(st=>{if(st&&!st.ready)prepareOffline(false);});checkForAppUpdate();if(cloudSessionValid())syncCloud(false);});window.addEventListener('offline',()=>{refreshOfflineStatus();setUpdateUi(updateReady?'ready':'offline');});window.addEventListener('beforeunload',()=>{releaseWakeLock();flushPendingBpmSave();stopPracticeLog();if(scheduler)clearTimeout(scheduler);clockWorker?.terminate();clockWorkletNode?.disconnect();if(tunerStream)stopTunerMic();if(audioCtx)audioCtx.close();});

  ensureNormalPattern();if(state.meterChainEnabled)ensureChain();renderAll();renderAudioDiagnostics();renderCloudUi();setOfflineUi(null);requestWakeLock();document.addEventListener('pointerdown',requestWakeLock,{once:true,passive:true});restoreResumeSession();const initialTab=document.getElementById(`tab${(state.ui.lastTab||'metronome')[0].toUpperCase()+(state.ui.lastTab||'metronome').slice(1)}`)?state.ui.lastTab:'metronome';switchTab(initialTab);registerOfflineWorker();if(!onboardingDisabled()&&!sessionStorage.getItem('beatronome-onboarding-deferred'))setTimeout(openOnboarding,450);else if(localStorage.getItem(SETTINGS_KEY))setTimeout(()=>notify('지난 세션 설정을 복원했습니다.'),350);if(cloudSessionValid()&&navigator.onLine){ensureCloudSession().then(ok=>{renderCloudUi();if(ok)syncCloud(true);});}
})();


// v0.14.3: keep background fixed while any full-screen overlay is open,
// while allowing the overlay's own scroll container to remain touch-scrollable.
(() => {
  const overlaySelectors = [
    '.modal-backdrop',
    '.search-overlay',
    '.onboarding-overlay'
  ];
  const syncOverlayOpenState = () => {
    const open = overlaySelectors.some(sel =>
      Array.from(document.querySelectorAll(sel)).some(el => !el.classList.contains('hidden'))
    );
    document.body.classList.toggle('overlay-open', open);
  };
  const observed = overlaySelectors.flatMap(sel => Array.from(document.querySelectorAll(sel)));
  const observer = new MutationObserver(syncOverlayOpenState);
  observed.forEach(el => observer.observe(el,{attributes:true,attributeFilter:['class']}));
  window.addEventListener('pageshow',syncOverlayOpenState);
  syncOverlayOpenState();
})();
