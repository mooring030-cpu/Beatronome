/* Beatronome ear training (v0.32): listen on a 4-string bass, guitar or piano, then a 10-question quiz.
   The quiz trains relative pitch: a reference note is heard first and the octave of the answer does not matter.
   All sounds are synthesised here; there are no recordings. */
(()=>{
  'use strict';
  const $=id=>document.getElementById(id),B=window.BeatronomeBridge,API=window.BeatronomeAPI;
  if(!$('tabEar')||!B?.getEar||!API)return;

  const NAMES=['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'],FLAT={1:'D♭',3:'E♭',6:'G♭',8:'A♭',10:'B♭'};
  const INST={bass:{name:'베이스',strings:[43,38,33,28],labels:['G','D','A','E'],ref:36,low:31,frets:24},
    bass5:{name:'베이스 5현',strings:[43,38,33,28,23],labels:['G','D','A','E','B'],ref:36,low:26,frets:24}, // low B0 = 30.9 Hz (v0.33)
    guitar:{name:'기타',strings:[64,59,55,50,45,40],labels:['E','B','G','D','A','E'],ref:48,low:43,frets:12},
    piano:{name:'피아노',ref:60,low:55}};
  const STEPS=['같은 음','단2도','장2도','단3도','장3도','완전4도','증4도','완전5도','단6도','장6도','단7도','장7도','옥타브'];
  const DEGREE=['1','♭2','2','♭3','3','4','♯4','5','♭6','6','♭7','7'];
  const CHORDS={maj7:{name:'maj7',ints:[0,4,7,11]},m7:{name:'m7',ints:[0,3,7,10]},dom7:{name:'7',ints:[0,4,7,10]},m7b5:{name:'m7♭5',ints:[0,3,6,10]}};
  const LEVELS={
    1:{name:'높낮이',help:'두 음을 듣고 어느 쪽이 더 높은지 고르세요.',set:[1,2,3,4,5,6,7]},
    2:{name:'도·미·솔',help:'기준음 C를 듣고, 이어지는 음(C·E·G 중 하나)을 누르세요.',set:[0,4,7]},
    3:{name:'7음',help:'기준음 C를 듣고, 이어지는 C 메이저 음을 누르세요.',set:[0,2,4,5,7,9,11]},
    4:{name:'12음',help:'기준음은 문제마다 바뀝니다. 이어지는 음을 누르세요.',set:[0,1,2,3,4,5,6,7,8,9,10,11]},
    5:{name:'코드',help:'코드를 듣고 종류를 고르세요.',set:['maj7','m7','dom7','m7b5']}};
  const ROUND=10,PASS=8;
  const pcName=m=>NAMES[((m%12)+12)%12],octave=m=>Math.floor(m/12)-1;
  const both=m=>{const p=((m%12)+12)%12;return FLAT[p]?`${NAMES[p]} (${FLAT[p]})`:NAMES[p];};
  const acc=t=>String(t).replace(/♭/g,'<i class="acc">♭</i>'); // only for the fixed texts of this file
  const isBass=()=>ear.inst.startsWith('bass');
  const freq=m=>B.earReferenceA()*2**((m-69)/12);

  /* ---------- sound ---------- */
  // One damped oscillator per partial (y = 2r·cos w·y1 − r²·y2): exact pitch and quick to render on a phone.
  function render(inst,f,sr){
    const bass=inst.startsWith('bass');
    const secs=bass?2.4:2.2,n=Math.floor(sr*secs),out=new Float32Array(n);
    const piano=inst==='piano',spot=bass?.23:inst==='guitar'?.17:.12,stiff=piano?.00025:0;
    const life=piano?Math.min(1.5,1.1*Math.sqrt(262/f)):bass?Math.min(1.05,1.05*Math.sqrt(196/f)):Math.min(1.2,.9*Math.sqrt(196/f));
    for(let h=1;h<=(bass?Math.max(14,Math.ceil(900/f)):16);h++){
      const fh=f*h*Math.sqrt((1+stiff*h*h)/(1+stiff));if(fh>sr*.42||fh>9000)break;
      let a=Math.abs(Math.sin(Math.PI*h*spot))/(piano?h**1.35:bass?h**.95:h**1.15);
      if(bass&&h===1)a*=.8; // small speakers carry the second to fifth partials, so the lowest strings stay recognisable
      const t=life/(1+(piano?.32:bass?.38:.3)*(h-1)),r=Math.exp(-1/(sr*t));
      for(const cents of piano&&h<6?[-.5,.5]:[0]){
        const w=2*Math.PI*fh*2**(cents/1200)/sr,k=2*r*Math.cos(w),rr=r*r;let y1=0,y2=-a*Math.sin(w)/r/(cents?2:1);
        for(let i=0;i<n;i++){const y=k*y1-rr*y2;out[i]+=y1;y2=y1;y1=y;}
      }
    }
    // finger, pick or hammer touch: a few milliseconds of soft noise (fixed seed, so a note always sounds the same)
    let seed=7,low=0;const touch=Math.floor(sr*.012);
    for(let i=0;i<touch;i++){seed=(seed*16807)%2147483647;low+=((seed/1073741823.5-1)-low)*(bass?.08:.25);out[i]+=low*.12*(1-i/touch);}
    const fadeIn=Math.floor(sr*.002),fadeOut=Math.floor(sr*.25);let peak=0;
    for(let i=0;i<n;i++){if(i<fadeIn)out[i]*=i/fadeIn;if(i>n-fadeOut)out[i]*=(n-i)/fadeOut;peak=Math.max(peak,Math.abs(out[i]));}
    for(let i=0;i<n;i++)out[i]*=.55/peak;
    return out;
  }
  let cache=new Map(),cacheKey='',voices=[],token=0,timers=[];
  function bufferOf(ctx,inst,midi){
    const key=`${ctx.sampleRate}|${B.earReferenceA()}`;if(key!==cacheKey){cache=new Map();cacheKey=key;}
    const id=`${inst}${midi}`;let data=cache.get(id);
    if(!data){data=render(inst,freq(midi),ctx.sampleRate);if(cache.size>60)cache.delete(cache.keys().next().value);cache.set(id,data);}
    const b=ctx.createBuffer(1,data.length,ctx.sampleRate);b.getChannelData(0).set(data);return b;
  }
  function silence(){
    token++;timers.forEach(clearTimeout);timers=[];
    for(const v of voices){try{const t=v.ctx.currentTime;v.gain.gain.cancelScheduledValues(t);v.gain.gain.setTargetAtTime(0,t,.012);v.src.stop(t+.08);}catch{}}
    voices=[];markPlaying(null);
  }
  const later=(fn,ms)=>timers.push(setTimeout(fn,ms));
  // notes: [{at:seconds, midi, inst, gain, mark}] — returns the length in ms, or 0 when the sound could not start.
  async function play(notes){
    silence();const mine=token;let audio;
    try{audio=await B.earAudio();}catch(e){console.warn('ear audio',e);if(mine===token)API.notify('소리를 시작하지 못했습니다. 다시 눌러주세요.');return 0;}
    if(mine!==token)return 0;
    const {ctx,out}=audio,t0=ctx.currentTime+.04;let end=0;
    for(const x of notes){
      const src=ctx.createBufferSource(),gain=ctx.createGain();src.buffer=bufferOf(ctx,x.inst||ear.inst,x.midi);gain.gain.value=x.gain??.9;
      src.connect(gain);gain.connect(out);src.start(t0+x.at);if(x.len){gain.gain.setValueAtTime(x.gain??.9,t0+x.at+x.len);gain.gain.setTargetAtTime(0,t0+x.at+x.len,.05);}
      const v={ctx,src,gain};voices.push(v);src.onended=()=>{try{src.disconnect();gain.disconnect();}catch{}voices=voices.filter(y=>y!==v);};
      if(x.mark!==undefined)later(()=>markPlaying(x.mark),x.at*1000+40);end=Math.max(end,x.at+(x.len||.9));
    }
    later(()=>markPlaying(null),end*1000+40);return end*1000;
  }

  /* ---------- state ---------- */
  let ear=B.getEar(),mode='listen',pos=0,pianoOct=4,last=null,quiz=null;
  const save=patch=>{ear=B.setEar(patch);};
  const statOf=(level,key)=>ear.stats[`${level}:${key}`]||[0,0];
  // Unknown and often missed answers come up more; the same answer never comes three times in a row.
  function choose(level,recent){
    let set=LEVELS[level].set;const [a,b]=recent.slice(-2);if(a!==undefined&&a===b&&set.length>1)set=set.filter(x=>x!==a);
    const w=set.map(k=>{const [r,t]=statOf(level,k);return 1+4*(1-(r+1)/(t+2));});
    let x=Math.random()*w.reduce((p,q)=>p+q,0);for(let i=0;i<set.length;i++){x-=w[i];if(x<=0)return set[i];}return set[set.length-1];
  }
  const rnd=(a,b)=>a+Math.floor(Math.random()*(b-a+1));
  const upper=()=>isBass()&&Math.random()<.35?12:0; // 24 frets: part of the free-range questions sit an octave higher
  function makeQuestion(){
    const L=ear.level,I=INST[ear.inst],answer=choose(L,quiz.recent);quiz.recent.push(answer);
    if(L===1){const a=rnd(I.low,I.low+12)+upper(),up=Math.random()<.5,lowNote=a,high=a+answer;return {key:answer,first:up?lowNote:high,second:up?high:lowNote,answer:up?'second':'first'};}
    if(L===5)return {key:answer,root:rnd(I.low+(isBass()?9:4),I.low+(isBass()?14:12)),answer};
    const ref=L===4?rnd(I.low,I.low+11)+upper():I.ref;let target=ref+answer;
    if(L===4&&answer&&target-12>=I.low-3&&Math.random()<.4)target-=12;
    return {key:answer,ref,target,answer:((target%12)+12)%12};
  }
  const chordNotes=(root,type,at=0)=>{
    const ints=CHORDS[type].ints,arp=ints.map((n,i)=>({at:at+i*.3,midi:root+n,gain:.8,len:isBass()?.3:undefined}));
    return isBass()?arp:[...arp.map(x=>({...x,len:.32})),...ints.map(n=>({at:at+1.4,midi:root+n,gain:.42}))]; // low bass chords blur, so they stay broken
  };
  function questionNotes(q){
    if(ear.level===1)return [{at:0,midi:q.first,len:.75},{at:.9,midi:q.second}];
    if(ear.level===5)return chordNotes(q.root,q.answer);
    return ear.useRef?[{at:0,midi:q.ref,len:.85,mark:q.ref},{at:1.05,midi:q.target}]:[{at:0,midi:q.target}];
  }
  function logTime(){if(quiz?.askedAt){B.logEar(Math.min(30,Math.round((Date.now()-quiz.askedAt)/1000)));quiz.askedAt=0;}}

  /* ---------- quiz ---------- */
  function startQuiz(){
    if(API.isPlaying()){API.stop();API.notify('퀴즈를 위해 메트로놈을 정지했습니다.');}
    quiz={n:0,right:0,recent:[],q:null,done:false,phase:'ask',askedAt:0};nextQuestion();
  }
  function nextQuestion(){
    if(!quiz)return;if(quiz.n>=ROUND){finish();return;}
    quiz.n++;quiz.q=makeQuestion();quiz.phase='ask';quiz.picked=null;quiz.askedAt=Date.now();renderPage();play(questionNotes(quiz.q));
  }
  function finish(){
    silence();quiz.phase='result';const L=ear.level,better=quiz.right>(ear.best[L]||0);
    quiz.newBest=better;if(better)save({best:{...ear.best,[L]:quiz.right}});renderPage();
  }
  function quit(){if(!quiz)return;logTime();silence();quiz=null;renderPage();}
  function answer(value,midi){
    if(!quiz||quiz.phase!=='ask')return;
    const q=quiz.q,L=ear.level,ok=value===q.answer,k=`${L}:${q.key}`,[r,t]=statOf(L,q.key);
    logTime();quiz.phase='feedback';quiz.ok=ok;quiz.picked=value;if(ok)quiz.right++;
    save({stats:{...ear.stats,[k]:[r+(ok?1:0),t+1]}});renderPage();
    if(ok){const n=quiz.n;play(L===1||L===5?[]:[{at:0,midi:q.target,gain:.8}]);later(()=>{if(quiz&&quiz.phase==='feedback'&&quiz.n===n)nextQuestion();},1100);}
    else compare(midi);
  }
  // A wrong answer is compared by ear: your choice, the right one, twice.
  function compare(midi){
    const q=quiz.q,L=ear.level;if(midi!==undefined)quiz.pickedMidi=midi;
    if(L===1){play([{at:0,midi:q.first,len:.75},{at:.9,midi:q.second,len:.75},{at:2,midi:q.first,len:.75},{at:2.9,midi:q.second}]);return;}
    if(L===5){const gap=isBass()?1.6:2.6;play([...chordNotes(q.root,quiz.picked,0),...chordNotes(q.root,q.answer,gap)]);return;}
    // the choice is played in the octave nearest to the answer
    let mine=q.target-((q.target-quiz.pickedMidi)%12+12)%12;if(q.target-mine>6)mine+=12;
    play([{at:0,midi:mine,len:.75,mark:mine},{at:.9,midi:q.target,len:.75,mark:q.target},{at:2,midi:mine,len:.75,mark:mine},{at:2.9,midi:q.target,mark:q.target}]);
  }

  /* ---------- screen ---------- */
  function markPlaying(midi){document.querySelectorAll('#earBoard .ear-key').forEach(k=>k.classList.toggle('sounding',midi!==null&&midi!==undefined&&(quiz?(Number(k.dataset.midi)-midi)%12===0:Number(k.dataset.midi)===midi)));}
  // Seven frets fit a phone with 40 px cells, thirteen a wide screen; a quiz needs only the first window (all 12 notes are in it).
  const wide=window.matchMedia('(min-width:760px) and (min-height:501px)'),span=()=>wide.matches?12:6;
  function drawPositions(){
    const box=$('earPositions'),n=ear.inst==='piano'?0:INST[ear.inst].frets/span();pos=Math.min(pos,Math.max(0,n-1));
    box.classList.toggle('hidden',n<2||!!quiz);box.classList.toggle('four',n>2);
    box.innerHTML=n<2?'':Array.from({length:n},(_,i)=>`<button type="button" data-ear-pos="${i}" class="${i===pos?'on':''}" aria-pressed="${i===pos}" aria-label="${i*span()}에서 ${(i+1)*span()}프렛">${i*span()}–${(i+1)*span()}${n>2?'':' 프렛'}</button>`).join('');
  }
  function drawBoard(){
    const box=$('earBoard'),I=INST[ear.inst];box.className=`ear-board ${ear.inst==='piano'?'piano':'frets'}`;
    if(ear.inst==='piano'){
      const base=(pianoOct+1)*12,white=[0,2,4,5,7,9,11,12],black=[[1,1],[3,2],[6,4],[8,5],[10,6]];
      box.innerHTML=`<div class="ear-whites">${white.map(n=>key(base+n,'white')).join('')}</div>${black.map(([n,p])=>key(base+n,'black',`left:${p*12.5}%`)).join('')}`;
    }else{const from=quiz?0:pos*span(),shown=Array.from({length:span()+1},(_,i)=>from+i);box.innerHTML=I.strings.map((open,s)=>`<div class="ear-string"><span class="ear-string-name">${I.labels[s]}</span>${shown.map(f=>key(open+f,`fret f${f}`,'',`${I.labels[s]}현 ${f}프렛 ${pcName(open+f)}`)).join('')}</div>`).join('')+
      `<div class="ear-string ear-numbers" aria-hidden="true"><span class="ear-string-name"></span>${shown.map(f=>`<span class="fret f${f}${[3,5,7,9,12,15,17,19,21,24].includes(f)?' dot':''}">${f}</span>`).join('')}</div>`;}
    paintBoard();
  }
  const key=(midi,cls,style='',label)=>`<button type="button" class="ear-key ${cls}" data-midi="${midi}"${style?` style="${style}"`:''} aria-label="${label||pcName(midi)+octave(midi)}"><span>${pcName(midi)}</span></button>`;
  function paintBoard(){
    const q=quiz?.q,show=quiz&&quiz.phase==='feedback'&&ear.level>1&&ear.level<5,ask=quiz&&quiz.phase!=='result'&&ear.level>1&&ear.level<5;
    const allowed=ask&&ear.level<4?LEVELS[ear.level].set:null;
    document.querySelectorAll('#earBoard .ear-key').forEach(k=>{const p=Number(k.dataset.midi)%12;
      k.classList.toggle('right',!!show&&p===q.answer);k.classList.toggle('wrong',!!show&&!quiz.ok&&p===quiz.picked);
      k.classList.toggle('home',!!ask&&ear.useRef&&p===((q.ref%12)+12)%12);k.disabled=!!allowed&&!allowed.includes(p);});
  }
  function tapKey(midi){
    if(mode==='quiz'){if(ear.level===1||ear.level===5)return;if(quiz?.phase==='ask')answer(((midi%12)+12)%12,midi);else if(quiz?.phase==='feedback'&&!quiz.ok)play([{at:0,midi,mark:midi}]);return;}
    const diff=last===null?null:midi-last;last=midi;play([{at:0,midi,mark:midi}]);
    $('earName').innerHTML=acc(both(midi));$('earInfo').textContent=`${pcName(midi)}${octave(midi)} · ${freq(midi).toFixed(1)} Hz`;
    const d=Math.abs(diff??0);$('earStep').textContent=diff===null?'다른 음을 이어서 누르면 두 음의 간격을 알려줍니다.':diff===0?'직전 음과 같은 음':`직전 음에서 ${diff>0?'↑':'↓'} ${d<=12?STEPS[d]:`${Math.floor(d/12)}옥타브${d%12?' + '+STEPS[d%12]:''}`}`;
  }
  const keyName=k=>ear.level===1?`${STEPS[k]} 차이`:ear.level===5?CHORDS[k].name:ear.level<4?`${NAMES[k]} (${DEGREE[k]})`:`${DEGREE[k]} · ${STEPS[k]}`;
  function drawStats(){
    const rows=LEVELS[ear.level].set.map(k=>[k,...statOf(ear.level,k)]),total=rows.reduce((a,x)=>a+x[2],0);
    $('earStats').innerHTML=total?rows.map(([k,r,t])=>`<div class="ear-stat"><b>${acc(keyName(k))}</b><i><em style="width:${t?Math.round(r/t*100):0}%"></em></i><span>${t?`${Math.round(r/t*100)}% · ${r}/${t}`:'—'}</span></div>`).join(''):'<p class="chord-help">퀴즈를 풀면 항목별 정답률이 쌓이고, 자주 틀리는 항목이 더 자주 나옵니다.</p>';
    $('earStatsReset').classList.toggle('hidden',!total);
  }
  function renderPage(){
    const L=ear.level,phase=mode==='quiz'?(quiz?.phase||'idle'):'listen',active=phase==='ask'||phase==='feedback',board=mode==='listen'||(active&&L>1&&L<5);
    document.querySelectorAll('[data-ear-mode]').forEach(b=>{const on=b.dataset.earMode===mode;b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on));});
    document.querySelectorAll('[data-ear-inst]').forEach(b=>{const on=b.dataset.earInst===ear.inst;b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on));b.disabled=active;});
    document.querySelectorAll('[data-ear-level]').forEach(b=>{const n=Number(b.dataset.earLevel),on=n===L;b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on));b.querySelector('small').textContent=ear.best[n]?`최고 ${ear.best[n]}/${ROUND}`:'기록 없음';});
    $('earListen').classList.toggle('hidden',mode!=='listen');$('earIdle').classList.toggle('hidden',phase!=='idle');$('earAsk').classList.toggle('hidden',!active);$('earResult').classList.toggle('hidden',phase!=='result');
    $('earBoardCard').classList.toggle('hidden',!board);$('earStatsCard').classList.toggle('hidden',phase!=='idle'&&phase!=='result');
    drawPositions();document.querySelectorAll('#tabEar>.ear-seg').forEach(x=>x.classList.toggle('hidden',active));$('earOctaves').classList.toggle('hidden',ear.inst!=='piano'||mode!=='listen');
    $('earOctave').textContent=`C${pianoOct}–C${pianoOct+1}`;$('earOctDown').disabled=pianoOct<=2;$('earOctUp').disabled=pianoOct>=5;
    $('earHelp').textContent=LEVELS[L].help;$('earRefRow').classList.toggle('hidden',L===1||L===5);
    $('earNoRef').classList.toggle('on',!ear.useRef);$('earNoRef').setAttribute('aria-pressed',String(!ear.useRef));
    if(active){
      const q=quiz.q,fb=phase==='feedback';$('earProgress').textContent=`${quiz.n} / ${ROUND} · 정답 ${quiz.right}`;$('earBar').style.width=`${(quiz.n-(fb?0:1))/ROUND*100}%`;
      const name=L===1?(q.answer==='first'?'첫 번째 음이 높습니다':'두 번째 음이 높습니다'):L===5?CHORDS[q.answer].name:both(q.target);
      const v=$('earVerdict');v.className=`ear-verdict ${fb?(quiz.ok?'ok':'no'):''}`;
      v.innerHTML=acc(!fb?LEVELS[L].help:quiz.ok?`정답 · ${name}`:`정답은 ${name}`);
      $('earDetail').innerHTML=acc(!fb?(L>1&&L<5&&ear.useRef?`기준음 ${both(q.ref)}`:L>1&&L<5?'기준음 없이 맞히는 중':' '):L===1?`${STEPS[q.key]} 차이`:L===5?(quiz.ok?' ':'내가 고른 코드 → 정답 순서로 들려줍니다.'):`${ear.useRef?`기준음에서 ${q.target>=q.ref?'↑':'↓'} ${STEPS[Math.abs(q.target-q.ref)]}`:''}${quiz.ok?'':' · 고른 음 → 정답 순서'}`);
      const c=$('earChoices');c.classList.toggle('hidden',L>1&&L<5);
      const list=L===1?[['first','첫 번째 음이 높다'],['second','두 번째 음이 높다']]:L===5?Object.entries(CHORDS).map(([k,x])=>[k,x.name]):[];
      c.innerHTML=list.map(([k,t])=>`<button type="button" data-ear-answer="${k}" class="${fb&&k===q.answer?'right':fb&&k===quiz.picked?'wrong':''}">${acc(t)}</button>`).join('');
      $('earNext').classList.toggle('hidden',!fb||quiz.ok);$('earReplay').textContent=fb&&!quiz.ok?'비교 다시 듣기':'다시 듣기';$('earNext').textContent=quiz.n>=ROUND?'결과 보기':'다음 문제';
    }
    if(phase==='result'){
      const pass=quiz.right>=PASS;$('earScore').textContent=`${quiz.right} / ${ROUND}`;
      $('earScoreText').textContent=pass?(L<5?'좋습니다. 다음 단계로 넘어가도 됩니다.':'마지막 단계까지 잘 듣고 있습니다.'):`${PASS}개 이상 맞히면 다음 단계를 추천합니다.`;
      $('earScoreBest').textContent=quiz.newBest?'최고 기록입니다.':`최고 기록 ${ear.best[L]||0}/${ROUND}`;$('earNextLevel').classList.toggle('hidden',!pass||L>=5);
    }
    if(board)drawBoard();if(phase==='idle'||phase==='result')drawStats();
  }
  function setMode(m){if(mode===m)return;if(quiz)logTime();silence();quiz=null;mode=m;last=null;renderPage();}

  document.querySelectorAll('[data-ear-mode]').forEach(b=>b.onclick=()=>setMode(b.dataset.earMode));
  document.querySelectorAll('[data-ear-inst]').forEach(b=>b.onclick=()=>{silence();save({inst:b.dataset.earInst});last=null;pos=0;renderPage();});
  document.querySelectorAll('[data-ear-level]').forEach(b=>b.onclick=()=>{save({level:Number(b.dataset.earLevel)});renderPage();});
  $('earPositions').addEventListener('click',e=>{const b=e.target.closest('[data-ear-pos]');if(b){pos=Number(b.dataset.earPos);renderPage();}});
  wide.addEventListener?.('change',()=>{pos=0;if($('tabEar').classList.contains('active'))renderPage();});
  $('earOctDown').onclick=()=>{pianoOct=Math.max(2,pianoOct-1);renderPage();};$('earOctUp').onclick=()=>{pianoOct=Math.min(5,pianoOct+1);renderPage();};
  $('earNoRef').onclick=()=>{save({useRef:!ear.useRef});renderPage();};
  $('earBoard').addEventListener('click',e=>{const k=e.target.closest('.ear-key');if(k&&!k.disabled)tapKey(Number(k.dataset.midi));});
  $('earChoices').addEventListener('click',e=>{const b=e.target.closest('[data-ear-answer]');if(b)answer(b.dataset.earAnswer);});
  $('earStart').onclick=startQuiz;$('earRetry').onclick=startQuiz;$('earQuit').onclick=quit;$('earDone').onclick=quit;
  $('earNextLevel').onclick=()=>{save({level:Math.min(5,ear.level+1)});startQuiz();};
  $('earReplay').onclick=()=>{if(!quiz?.q)return;if(quiz.phase==='feedback'){if(!quiz.ok)compare();}else play(questionNotes(quiz.q));};
  $('earNext').onclick=()=>{if(quiz?.phase==='feedback')nextQuestion();};
  $('earStatsReset').onclick=()=>{if(!window.confirm('음감 연습 정답률과 최고 기록을 모두 지울까요?'))return;save({stats:{},best:{}});renderPage();};

  // Leaving the page or the app never leaves a sound or a hidden automatic next question behind.
  document.addEventListener('beatronome:tab',e=>{if(e.detail?.name==='ear'){ear=B.getEar();renderPage();}else if(quiz||voices.length){logTime();silence();quiz=null;}});
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'){logTime();silence();if(quiz?.phase==='feedback'&&quiz.ok){quiz.ok=false;quiz.paused=true;}}else if(quiz?.paused){quiz.paused=false;quiz.ok=true;nextQuestion();}});
  document.addEventListener('beatronome:rendered',()=>{ear=B.getEar();if(!quiz)renderPage();});
  window.BeatronomeEar={qaRender:(inst,midi,sr)=>Array.from(render(inst,freq(midi),sr).subarray(0,16384+2400)),qaQuiz:()=>quiz&&{...quiz,q:{...quiz.q}},qaVoices:()=>voices.length,qaChoose:(level,recent)=>choose(level,recent),qaMake:()=>{const keep=quiz;quiz={recent:[]};try{return makeQuestion();}finally{quiz=keep;}}};
  renderPage();
})();
