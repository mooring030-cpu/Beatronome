/* Beatronome chord progression practice (v0.29): turns the metronome's own bars into a moving chord chart.
   Progressions are generic harmonic forms written as scale degrees; no song charts are included. */
(()=>{
  'use strict';
  const $=id=>document.getElementById(id),T=window.BeatronomeTheory,B=window.BeatronomeBridge,API=window.BeatronomeAPI;
  if(!$('tabChords')||!T||!B?.getChordPractice||!API)return;

  // Chord types: the theory tab's definitions plus the altered dominants common in jazz charts.
  const TYPES={...T.CHORDS,
    dom7b9:{symbol:'7♭9',ints:[0,4,7,10,13],deg:[1,3,5,7,9]},dom7s9:{symbol:'7♯9',ints:[0,4,7,10,15],deg:[1,3,5,7,9]},
    dom7b5:{symbol:'7♭5',ints:[0,4,6,10],deg:[1,3,5,7]},dom7s5:{symbol:'7♯5',ints:[0,4,8,10],deg:[1,3,5,7]},
    dom7s11:{symbol:'7♯11',ints:[0,4,7,10,18],deg:[1,3,5,7,11]},dom7b13:{symbol:'7♭13',ints:[0,4,7,10,20],deg:[1,3,5,7,13]},
    dom7alt:{symbol:'7alt',ints:[0,4,10,13,20],deg:[1,3,7,9,13]},min11:{symbol:'m11',ints:[0,3,7,10,14,17],deg:[1,3,5,7,9,11]},
    sixNine:{symbol:'6/9',ints:[0,4,7,9,14],deg:[1,3,5,6,9]}};
  const SUFFIX={'':'maj',M:'maj',maj:'maj',m:'min',min:'min','-':'min',7:'dom7',maj7:'maj7',M7:'maj7','△':'maj7','△7':'maj7','Δ':'maj7','Δ7':'maj7',
    m7:'min7',min7:'min7','-7':'min7',m7b5:'m7b5',min7b5:'m7b5','-7b5':'m7b5','ø':'m7b5','ø7':'m7b5',dim:'dim','°':'dim',dim7:'dim7','°7':'dim7',o7:'dim7',
    aug:'aug','+':'aug',6:'six',m6:'min6','-6':'min6','m(maj7)':'mMaj7',mmaj7:'mMaj7',mM7:'mMaj7','-maj7':'mMaj7',sus2:'sus2',sus4:'sus4',sus:'sus4',add9:'add9',
    9:'nine',maj9:'maj9',M9:'maj9',m9:'min9','-9':'min9',11:'eleven',m11:'min11','-11':'min11',13:'thirteen','7sus4':'sevenSus','7sus':'sevenSus',
    '7b9':'dom7b9','7#9':'dom7s9','7b5':'dom7b5','7#5':'dom7s5','+7':'dom7s5',aug7:'dom7s5','7#11':'dom7s11','7b13':'dom7b13','7alt':'dom7alt',alt:'dom7alt','6/9':'sixNine',69:'sixNine'};
  // [scale degree, semitones above the key, type]; one inner list per bar.
  const c=(deg,semi,type)=>[deg,semi,type];
  const I=c(1,0,'maj7'),I7=c(1,0,'dom7'),ii=c(2,2,'min7'),iii=c(3,4,'min7'),IV7=c(4,5,'dom7'),V7=c(5,7,'dom7'),VI7=c(6,9,'dom7'),i7=c(1,0,'min7'),iv7=c(4,5,'min7'),dor=c(1,0,'min7'),dorUp=c(2,1,'min7');
  const rep=(x,n)=>Array.from({length:n},()=>[x]);
  const FORMS={
    major251:{name:'ii–V–I 메이저',bars:[[ii],[V7],[I],[I]]},
    minor251:{name:'ii–V–i 마이너',minor:true,bars:[[c(2,2,'m7b5')],[c(5,7,'dom7b9')],[c(1,0,'min6')],[c(1,0,'min6')]]},
    short251:{name:'ii–V–I 짧게 (2마디)',bars:[[ii,V7],[I]]},
    turnaround:{name:'I–VI–ii–V 턴어라운드',bars:[[I,VI7],[ii,V7]]},
    blues:{name:'블루스 12마디',bars:[...rep(I7,4),...rep(IV7,2),...rep(I7,2),[V7],[IV7],[I7],[V7]]},
    jazzBlues:{name:'재즈 블루스 12마디',bars:[[I7],[IV7],[I7],[c(5,7,'min7'),I7],[IV7],[c(4,6,'dim7')],[I7],[iii,VI7],[ii],[V7],[I7,VI7],[ii,V7]]},
    minorBlues:{name:'마이너 블루스 12마디',minor:true,bars:[...rep(i7,4),...rep(iv7,2),...rep(i7,2),[c(6,8,'dom7')],[V7],[i7],[V7]]},
    rhythmA:{name:'리듬 체인지 A (8마디)',bars:[[I,VI7],[ii,V7],[iii,VI7],[ii,V7],[c(5,7,'min7'),I7],[c(4,5,'maj7'),c(4,6,'dim7')],[iii,VI7],[ii,V7]]},
    bridge:{name:'도미넌트 브리지 III–VI–II–V',bars:[...rep(c(3,4,'dom7'),2),...rep(VI7,2),...rep(c(2,2,'dom7'),2),...rep(V7,2)]},
    modal:{name:'모달 AABA (32마디)',minor:true,bars:[...rep(dor,16),...rep(dorUp,8),...rep(dor,8)]},
    pop:{name:'팝 I–V–vi–IV',bars:[[c(1,0,'maj')],[c(5,7,'maj')],[c(6,9,'min')],[c(4,5,'maj')]]}
  };
  const MAJOR=['C','Db','D','Eb','E','F','Gb','G','Ab','A','Bb','B'],MINOR=['C','C#','D','Eb','E','F','F#','G','G#','A','Bb','B'];
  const MOVES={0:'키 고정',5:'코러스마다 4도 위',1:'코러스마다 반음 위',10:'코러스마다 온음 아래'};
  const PC={C:0,D:2,E:4,F:5,G:7,A:9,B:11};
  const pcOf=n=>{let p=PC[n[0]];for(const a of n.slice(1))p+=a==='#'?1:-1;return (p+12)%12;};
  const pretty=n=>n.replace(/#/g,'♯').replace(/b/g,'♭');
  const mark=n=>pretty(n).replace(/[♭♯]|𝄫/gu,x=>`<i class="acc">${x}</i>`); // names contain only letters, digits and signs from the tables above
  const HARD={'E#':'F','B#':'C','Cb':'B','Fb':'E'};
  const easy=n=>n.length>2?MAJOR[pcOf(n)]:HARD[n]||n; // chart roots stay readable (no double accidentals)
  const DEG_LABEL={1:{0:'R'},2:{2:'2'},3:{3:'♭3',4:'3'},4:{5:'4'},5:{6:'♭5',7:'5',8:'♯5'},6:{9:'6'},7:{9:'𝄫7',10:'♭7',11:'7'},9:{13:'♭9',14:'9',15:'♯9'},11:{17:'11',18:'♯11'},13:{20:'♭13',21:'13'}};

  function parseChart(text){
    const bars=[];let bad='';
    for(const raw of String(text||'').replace(/♯/g,'#').replace(/♭/g,'b').split(/[|\n]/)){
      const cell=raw.replace(/^\s*:|:\s*$/g,'').trim();if(!cell)continue;
      if(/^[%\/]$/.test(cell)){if(!bars.length)return {error:'첫 마디에는 %를 쓸 수 없습니다.'};bars.push(bars[bars.length-1]);continue;}
      const list=cell.split(/[\s,]+/).map(tok=>{
        const m=/^([A-G])([#b]?)(.*)$/.exec(tok);if(!m){bad=bad||tok;return null;}
        let rest=m[3],bass='';const s=/^(.*)\/([A-G][#b]?)$/.exec(rest);if(s){rest=s[1];bass=s[2];}
        const type=Object.prototype.hasOwnProperty.call(SUFFIX,rest)?SUFFIX[rest]:null;if(!type){bad=bad||tok;return null;}
        return {root:m[1]+m[2],type,bass};
      });
      if(bad)return {error:`‘${bad}’ 코드를 읽을 수 없습니다. 예: Dm7, G7, Cmaj7, Bm7b5`};
      if(list.length>4)return {error:'한 마디에는 코드를 4개까지 넣을 수 있습니다.'};
      bars.push(list);
    }
    if(!bars.length)return {error:'코드를 입력해주세요. 예: Dm7 | G7 | Cmaj7 | %'};
    if(bars.length>64)return {error:'64마디까지 입력할 수 있습니다.'};
    return {bars};
  }

  let set=B.getChordPractice(),anchor=0,bar=0,beat=-1,countIn=false,editing=false,drawn='';
  const charts=()=>B.getChordCharts();
  function current(){
    const own=charts().find(x=>x.id===set.id);
    if(own){const p=parseChart(own.text);if(p.bars)return {name:own.name,own,bars:p.bars};}
    const id=FORMS[set.id]?set.id:'major251';return {...FORMS[id],id};
  }
  // Chords of one bar in one chorus, with the key movement applied.
  function chordsAt(form,index,chorus){
    const shift=(set.move*chorus)%12;
    if(form.own)return form.bars[index].map(x=>{const mv=n=>shift?MAJOR[(pcOf(n)+shift)%12]:n;return {root:mv(x.root),type:x.type,bass:x.bass&&mv(x.bass)};});
    const key=(form.minor?MINOR:MAJOR)[(set.key+shift)%12];
    return form.bars[index].map(([deg,semi,type])=>({root:easy(T.spellDegree(key,deg,semi)),type,bass:''}));
  }
  const nameOf=x=>`${pretty(x.root)}${TYPES[x.type].symbol}${x.bass?'/'+pretty(x.bass):''}`;
  const sizeOf=()=>current().bars.length;
  function position(){const form=current(),n=form.bars.length,rel=Math.max(0,bar-anchor);return {form,n,index:rel%n,chorus:Math.floor(rel/n)};}
  function slot(count){const beats=Math.max(1,meter.beats);return Math.min(count-1,Math.floor(Math.max(0,beat)*count/beats));}
  let meter={beats:4};

  function nextOf(p,k){
    const now=chordsAt(p.form,p.index,p.chorus);if(k+1<now.length)return {chord:now[k+1],same:false};
    const same=(a,b)=>nameOf(a)===nameOf(b);
    for(let s=1;s<=p.n;s++){const abs=p.index+s,list=chordsAt(p.form,abs%p.n,p.chorus+Math.floor(abs/p.n));if(!same(list[0],now[k]))return {chord:list[0],bars:s};if(list.length>1)return {chord:list[1],bars:s};}
    return {chord:now[k],bars:p.n};
  }
  function renderNow(){
    const p=position(),list=chordsAt(p.form,p.index,p.chorus),k=slot(list.length),x=list[k],d=TYPES[x.type],next=nextOf(p,k);
    const live=API.isPlaying(),id=`${p.index}.${k}.${p.chorus}.${nameOf(x)}.${countIn}.${live}`;
    if(id!==drawn){
      drawn=id;$('chordNowName').innerHTML=mark(nameOf(x));$('chordNextName').innerHTML=mark(nameOf(next.chord));$('chordNowName').classList.toggle('long',nameOf(x).length>6);fit($('chordNowName'));fit($('chordNextName'));
      $('chordTones').innerHTML=T.notesForDef(x.root,d).map((n,i)=>`<span class="${i===0?'root':''}"><b>${mark(n)}</b><small>${DEG_LABEL[d.deg[i]]?.[d.ints[i]]||d.deg[i]}</small></span>`).join('');
      const key=p.form.own?'':` · ${pretty((p.form.minor?MINOR:MAJOR)[(set.key+set.move*p.chorus)%12])}${p.form.minor?'m':''} 키`;
      $('chordPlace').textContent=countIn&&live?'카운트인':`${p.chorus+1}코러스 · ${p.index+1}/${p.n}마디${key}`;
    }
    const lamps=$('chordLamps');if(lamps.children.length!==meter.beats)lamps.innerHTML='<i></i>'.repeat(meter.beats);
    Array.from(lamps.children).forEach((el,i)=>el.classList.toggle('on',live&&i===beat));
    markChart(p);
  }
  // Long names (B♭m(maj7)/A♭) shrink to their box instead of being cut off.
  function fit(el,room=el.clientWidth){el.style.fontSize='';if(!room)return;const w=el.scrollWidth;if(w>room+1)el.style.fontSize=`${Math.max(9,Math.floor(parseFloat(getComputedStyle(el).fontSize)*room/w*10)/10)}px`;}
  let chartKey='';
  function markChart(p=position()){
    const live=API.isPlaying(),key=`${set.id}.${set.key}.${set.move}.${p.chorus}.${p.form.own?.text||''}`;
    const box=$('chordChart');
    if(key!==chartKey){chartKey=key;box.innerHTML=p.form.bars.map((_,i)=>`<div class="chord-bar"><small>${i+1}</small>${chordsAt(p.form,i,p.chorus).map(x=>`<b></b>`).join('')}</div>`).join('');
      Array.from(box.children).forEach((el,i)=>{const names=chordsAt(p.form,i,p.chorus).map(nameOf);el.dataset.count=String(names.length);el.querySelectorAll('b').forEach((b,j)=>{b.innerHTML=mark(names[j]);fit(b,el.clientWidth-8);});});}
    Array.from(box.children).forEach((el,i)=>{const on=live&&!countIn&&i===p.index;if(on!==el.classList.contains('now')){el.classList.toggle('now',on);if(on&&box.scrollHeight>box.clientHeight+4)box.scrollTop=Math.max(0,el.offsetTop-box.offsetTop-el.offsetHeight);}});
  }
  function renderControls(){
    const sel=$('chordForm'),own=charts(),keep=current().own?.id||current().id;sel.innerHTML='';
    const group=(label,items)=>{const g=document.createElement('optgroup');g.label=label;items.forEach(([v,t])=>{const o=document.createElement('option');o.value=v;o.textContent=t;g.appendChild(o);});sel.appendChild(g);};
    group('기본 진행',Object.entries(FORMS).map(([k,v])=>[k,v.name]));if(own.length)group('내 진행',own.map(x=>[x.id,x.name]));
    sel.value=keep;
    const form=current(),names=form.minor?MINOR:MAJOR,ks=$('chordKey');
    ks.innerHTML=names.map((n,i)=>`<option value="${i}">${pretty(n)}${form.minor?'m':''}</option>`).join('');ks.value=String(set.key);ks.disabled=!!form.own;
    if(form.own)ks.innerHTML='<option>입력한 코드</option>';
    $('chordMove').value=String(set.move);$('chordEdit').textContent=form.own?'수정':'＋ 직접 입력';
    $('chordTones').classList.toggle('hidden',!set.tones);$('chordTonesToggle').classList.toggle('on',set.tones);$('chordTonesToggle').setAttribute('aria-pressed',String(set.tones));
    $('chordEditor').classList.toggle('hidden',!editing);$('chordDelete').classList.toggle('hidden',!(editing&&form.own));
  }
  function render(){drawn=chartKey='';renderControls();renderNow();}
  function change(patch){set=B.setChordPractice(patch);anchor=bar;render();} // a new form or key starts at its first bar
  function refresh(){set=B.getChordPractice();meter=API.getMeter();if(!API.isPlaying()){bar=anchor=0;beat=-1;countIn=false;}render();}

  $('chordMove').innerHTML=Object.entries(MOVES).map(([k,v])=>`<option value="${k}">${v}</option>`).join('');
  $('chordForm').onchange=e=>{editing=false;change({id:e.target.value});};
  $('chordKey').onchange=e=>change({key:Number(e.target.value)});
  $('chordMove').onchange=e=>change({move:Number(e.target.value)});
  $('chordTonesToggle').onclick=()=>{set=B.setChordPractice({tones:!set.tones});render();};
  $('chordEdit').onclick=()=>{
    const own=current().own;editing=!editing;$('chordError').textContent='';
    $('chordChartName').value=own?.name||'';$('chordText').value=own?.text||'';renderControls();
    if(editing)$('chordEditor').scrollIntoView({behavior:'auto',block:'center'});
  };
  $('chordCancel').onclick=()=>{editing=false;renderControls();};
  $('chordSave').onclick=()=>{
    const text=$('chordText').value.trim(),r=parseChart(text);if(r.error){$('chordError').textContent=r.error;return;}
    const own=current().own,name=$('chordChartName').value.trim()||own?.name||`내 진행 ${charts().length+1}`;
    editing=false;change({id:B.saveChordChart({id:own?.id,name,text})});API.notify('코드 진행을 저장했습니다.');
  };
  $('chordDelete').onclick=()=>{const own=current().own;if(!own)return;editing=false;B.deleteChordChart(own.id);change({id:'major251'});};
  document.querySelectorAll('[data-chord-form]').forEach(b=>b.addEventListener('click',()=>{change({id:b.dataset.chordForm});API.switchTab('chords');}));

  document.addEventListener('beatronome:beat',e=>{const d=e.detail;bar=d.bar;beat=d.beat;countIn=!!d.countIn;meter={beats:d.beats};if(countIn)bar=0;if($('tabChords').classList.contains('active'))renderNow();});
  document.addEventListener('beatronome:stopped',()=>{bar=anchor=0;beat=-1;countIn=false;drawn='';renderNow();});
  document.addEventListener('beatronome:rendered',refresh);
  window.addEventListener('resize',()=>{if($('tabChords').classList.contains('active')){drawn=chartKey='';renderNow();}});
  window.BeatronomeChords={qaParse:parseChart,qaForms:()=>Object.fromEntries(Object.keys(FORMS).map(k=>[k,FORMS[k].name])),qaChart:(id,key)=>FORMS[id].bars.map((_,i)=>{const o=set;set={...set,id,key,move:0};try{return chordsAt({...FORMS[id],id},i,0).map(nameOf);}finally{set=o;}}),qaTones:(root,type)=>T.notesForDef(root,TYPES[type]),size:sizeOf};
  refresh();
})();
