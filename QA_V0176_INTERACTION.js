/** v0.17.6: new physical button semantics and click-timbre continuity. */
'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const app=fs.readFileSync(path.join(__dirname,'app.js'),'utf8');
const html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
const css=fs.readFileSync(path.join(__dirname,'beatronome.bundle.css'),'utf8');
const section=(start,end)=>{const i=app.indexOf(start),j=app.indexOf(end,i+start.length);assert(i>=0&&j>i,`Missing section ${start}`);return app.slice(i,j);};
const noop=()=>{};
let passed=0;
function test(label,fn){fn();passed++;console.log('PASS',label);}
function holdFixture(bpm=120){
 let time=0,id=0;const jobs=new Map();
 const schedule=(fn,delay,period=0)=>{const i=++id;jobs.set(i,{fn,due:time+delay,period});return i;};
 const advance=(ms)=>{const target=time+ms;let guard=0;while(true){const next=[...jobs.entries()].sort((a,b)=>a[1].due-b[1].due)[0];if(!next||next[1].due>target)break;if(++guard>10000)throw Error('timer runaway');time=next[1].due;
   const job=jobs.get(next[0]);if(!job)continue;if(job.period)job.due+=job.period;else jobs.delete(next[0]);job.fn();}time=target;};
 const ctx={state:{bpm,ui:{bpmLocked:false}},BPM_MIN:20,BPM_MAX:400,clamp:(n,lo,hi)=>Math.max(lo,Math.min(hi,n)),
  setTimeout:fn=>schedule(fn,450),clearTimeout:i=>jobs.delete(i),setInterval:(fn,ms)=>schedule(fn,ms,ms),clearInterval:i=>jobs.delete(i),
  userSetBpm(n){if(ctx.state.ui.bpmLocked)return false;const old=ctx.state.bpm;ctx.state.bpm=n;return n!==old;},
  persist:noop,notify:noop,bpmPersistTimer:null,
  window:{addEventListener:noop},document:{addEventListener:noop}};
 const events={};const button={addEventListener(name,fn){(events[name]||(events[name]=[])).push(fn);},
  classList:{add:noop,remove:noop},setPointerCapture:noop};
 vm.createContext(ctx);vm.runInContext(section('  function bindMainBpmStep(button,dir){',"  bindMainBpmStep($('minusBpm'),-1);"),ctx);
 ctx.bindMainBpmStep(button,1);
 const dispatch=(name,props={})=>(events[name]||[]).forEach(fn=>fn({button:0,pointerId:1,detail:1,preventDefault:noop,...props}));
 return {ctx,advance,dispatch,jobs};
}
test('one large - on LEFT, START middle, one large + on RIGHT; no ROTATE/duplicate',()=>{
 const row=html.match(/<div class="tempo-action-row tempo-transport"[\s\S]*?<\/div>/)?.[0]||'';
 assert.ok(row.indexOf('id="minusBpm"')<row.indexOf('id="playButton"'));
 assert.ok(row.indexOf('id="playButton"')<row.indexOf('id="plusBpm"'));
 for(const id of ['minusBpm','plusBpm'])assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1);
 assert.ok(!html.includes('ROTATE')&&!html.includes('id="tempoDial"'));
 assert.ok(css.includes('.tempo-action-row.tempo-transport'));
 assert.ok(!app.includes('tempoDial'));
});
test('short tap changes +1 exactly once; following native click does not double-change',()=>{
 const h=holdFixture();h.dispatch('pointerdown');h.advance(100);h.dispatch('pointerup');h.dispatch('click');
 assert.equal(h.ctx.state.bpm,121);h.advance(700);assert.equal(h.ctx.state.bpm,121);
});
test('long press first changes +10, then another +10 every 180ms; never +1',()=>{
 const h=holdFixture();h.dispatch('pointerdown');h.advance(449);assert.equal(h.ctx.state.bpm,120);
 h.advance(1);assert.equal(h.ctx.state.bpm,130);h.advance(360);assert.equal(h.ctx.state.bpm,150);
 h.dispatch('pointerup');h.dispatch('click');h.advance(600);assert.equal(h.ctx.state.bpm,150);
});
test('pointercancel before hold does not change BPM',()=>{
 const h=holdFixture();h.dispatch('pointerdown');h.advance(80);h.dispatch('pointercancel');h.advance(1000);assert.equal(h.ctx.state.bpm,120);
});
test('keyboard or screen-reader activation changes one BPM; locked control is inert',()=>{
 const h=holdFixture();h.dispatch('click',{detail:0});assert.equal(h.ctx.state.bpm,121);
 h.ctx.state.ui.bpmLocked=true;h.dispatch('pointerdown');h.advance(1000);h.dispatch('pointerup');h.dispatch('click',{detail:0});assert.equal(h.ctx.state.bpm,121);
});
test('live rhythm edit preserves the next scheduled real beat instead of artificial accent',()=>{
 const c={playing:true,audioCtx:{currentTime:10,state:'running'},state:{bpm:120,subdivision:2,ui:{changeApply:'now'}},
  visualQueue:[{time:10.03,beat:0},{time:10.38,beat:1},{time:10.88,beat:2}],
  nextNoteTime:11.25,stepIndex:7,playbackChainIndex:0,playbackChainBarCount:0,
  getPlaybackMeter:()=>({beats:4,denominator:4}),SUBDIVISIONS:{2:{count:2}},
  clamp:(n,lo,hi)=>Math.max(lo,Math.min(hi,n))};
 vm.createContext(c);vm.runInContext(section('  function liveChangeBoundary(){','  // v0.17.6: a BPM edit'),c);
 const b=c.liveChangeBoundary();assert.equal(b.time,10.38);assert.equal(b.beat,1);
 c.visualQueue=[];c.stepIndex=5;c.nextNoteTime=11.25;
 assert.equal(c.liveChangeBoundary().beat,3); // from subdivision index 5 to next main beat 3
 c.state.ui.changeApply='nextBar';const bar=c.liveChangeBoundary();assert.equal(bar.beat,0);
});
test('first audible main click after reschedule uses normal sample, next strong accent preserved',()=>{
 const events=[];
 const ctx={state:{bpm:120,subdivision:1,sound:'basic',volume:1,playbackMode:'metro',meterChainEnabled:false,
   training:{internalEnabled:false,randomMuteEnabled:false,gradualEnabled:false,autoTempoEnabled:false}},
  normalizeNextMainClick:true,stepIndex:0,barIndex:0,playbackChainIndex:0,playbackChainBarCount:0,
  audioCtx:{currentTime:0},startTime:0,visualQueue:[],SUBDIVISIONS:{1:{count:1,mask:[1],bank:1}},
  getPlaybackMeter:()=>({beats:4,denominator:4,pattern:['accent','normal','normal','normal']}),
  trackScheduledClock:noop,scheduleDrumBar:noop,
  synthClick:(time,sound,accent,gain,role,bank)=>{events.push({time,accent,gain,role,bank});return [];},
  rememberMetroSources:noop,clamp:(v,lo,hi)=>Math.max(lo,Math.min(hi,v))};
 vm.createContext(ctx);vm.runInContext(section('  function scheduleStep(time){','  function ensureClockDrivers(){'),ctx);
 for(let i=0;i<5;i++)ctx.scheduleStep(.5+i*.5);
 assert.equal(events.length,5);
 assert.equal(events[0].role,'normal');assert.equal(events[1].role,'normal');
 assert.equal(events[0].gain,events[1].gain);
 assert.equal(events[4].role,'strong'); // intentional user-configured A is NOT lost
});
test('manual first-beat reset overrides pending edit and keeps intended Accent(A)',()=>{
 const c={playing:true,audioCtx:{currentTime:10,state:'running'},scheduleBusy:false,
   visualQueue:[{time:10.5,beat:0}],drumVisualQueue:[],state:{bpm:120,subdivision:1,meterChainEnabled:false,playbackMode:'metro'},
   stepIndex:2,nextNoteTime:11,normalizeNextMainClick:true,clockLast:null,
   SUBDIVISIONS:{1:{count:1}},getPlaybackMeter:()=>({beats:4,denominator:4}),
   cancelFutureMetroSources:noop,cancelFutureDrumSources:noop,scheduleTick:noop,clamp:(v,a,b)=>Math.max(a,Math.min(b,v))};
 vm.createContext(c);vm.runInContext(section('  function rescheduleLiveRhythm(boundary=liveChangeBoundary(),{normalizeFirstClick=false}={}){','  function setBpm(v,'),c);
 const boundary={time:10.5,beat:0,chainIndex:-1,chainBar:0};
 c.rescheduleLiveRhythm(boundary,{normalizeFirstClick:false});assert.equal(c.normalizeNextMainClick,false);
 c.rescheduleLiveRhythm(boundary,{normalizeFirstClick:true});assert.equal(c.normalizeNextMainClick,true);
});
console.log(`${passed}/${passed} v0.17.6 unit tests pass`);
