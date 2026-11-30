/** v0.17.6: reproducible no-burst tests for live BPM changes. */
'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const app=fs.readFileSync(path.join(__dirname,'app.js'),'utf8');
const section=(start,end)=>{const a=app.indexOf(start),b=app.indexOf(end,a+start.length);assert(a>=0&&b>a);return app.slice(a,b);};
const code=section('  function stableBpmChangeBoundary(){','  function setTraining(key,value){');
const noop=()=>{};
let passed=0;
function test(name,fn){fn();passed++;console.log('PASS',name);}
function make(options={}){
  const now=options.now??10;
  let scheduled=(options.scheduled??[10.04,10.28,10.53,10.78,11.03,11.28]).map((t,i)=>typeof t==='number'?({time:t,beat:i%4,chainIndex:-1,chainBar:0}):({...t}));
  const ctx={playing:true,audioCtx:{currentTime:now,state:'running'},scheduleBusy:false,
    state:{bpm:120,meterChainEnabled:false,subdivision:1,playbackMode:'metro',ui:{changeApply:options.mode||'now'}},
    visualQueue:scheduled.map(o=>({...o})),drumVisualQueue:[],scheduled,stepIndex:2,nextNoteTime:11.53,
    playbackChainIndex:0,playbackChainBarCount:0,clockLast:null,barIndex:0,normalizeNextMainClick:false,
    SUBDIVISIONS:{1:{count:1}},
    clamp:(x,a,b)=>Math.min(b,Math.max(a,x)),BPM_MIN:20,BPM_MAX:400,
    getPlaybackMeter:()=>({beats:4,denominator:4}),
    cancelFutureMetroSources(fromTime){ctx.scheduled=ctx.scheduled.filter(e=>e.time<=fromTime-.002);},
    cancelFutureDrumSources:noop,scheduleDrumBar:noop,
    scheduleTick(){
      // Schedule mock main beats at the reconstructed boundary (the value
      // that became a loud extra click in v0.17.4). Only capture distinct taps.
      let t=ctx.nextNoteTime,step=ctx.stepIndex;
      for(let i=0;i<5;i++){
        if(t<=ctx.audioCtx.currentTime+.8){const ev={time:t,beat:step%4,chainIndex:-1,chainBar:0};
          ctx.scheduled.push(ev);ctx.visualQueue.push({...ev});}
        t+=60/ctx.state.bpm;step=(step+1)%4;
      }
      ctx.nextNoteTime=t;ctx.stepIndex=step;
    },
    persistBpmSoon:noop,updateBpmUiOnly:noop,captureUndo:noop,
    notify:noop};
  vm.createContext(ctx);vm.runInContext(code,ctx);
  return ctx;
}
test('BPM change keeps the already queued near click; no new 50ms strike',()=>{
  const c=make();c.setBpm(125,{userEdit:true});
  assert.equal(c.state.bpm,125);
  assert.ok(c.scheduled.some(e=>Math.abs(e.time-10.04)<1e-9),'original imminent click survived');
  assert.ok(!c.scheduled.some(e=>e.time>10.045&&e.time<10.15),'no spurious accent after imminent click');
  assert.equal(c.scheduled.filter(e=>Math.abs(e.time-10.28)<1e-9).length,1,'replaced future beat once');
});
test('long press / 12 fast BPM updates never creates overlapping beats',()=>{
  const c=make();
  for(let i=0;i<12;i++){
    c.audioCtx.currentTime=10+i*.07;
    c.visualQueue=c.visualQueue.filter(e=>e.time>c.audioCtx.currentTime-.01);
    c.scheduled=c.scheduled.filter(e=>e.time>c.audioCtx.currentTime-.01);
    c.setBpm(121+i,{userEdit:true});
    const future=[...c.scheduled].sort((a,b)=>a.time-b.time).map(x=>x.time);
    for(let j=1;j<future.length;j++){
      assert.ok(future[j]-future[j-1]>.095,`rapid BPM overlap ${future[j-1]} / ${future[j]}`);
    }
  }
});
test('nextBar mode does not add an extra beat before the intended bar',()=>{
  const c=make({mode:'nextBar',scheduled:[10.04,10.28,10.53,10.78,11.03,11.28,11.53,11.78]});
  const b=c.stableBpmChangeBoundary();assert.ok(b.time>=10.105);assert.equal(b.beat,0);
});
test('low BPM / no buffered next main beat uses next *unscheduled* step',()=>{
  const c=make({now:10,scheduled:[{time:9.9,beat:0,chainIndex:-1,chainBar:0}]});
  c.state.subdivision=2;c.SUBDIVISIONS[2]={count:2};c.nextNoteTime=11.8;c.stepIndex=5;
  const b=c.stableBpmChangeBoundary();assert.equal(b.time,11.8);assert.equal(b.step,5);
  c.setBpm(85,{userEdit:true});assert.equal(c.stepIndex>=0,true);
});
test('if no safe boundary is available, do not retrigger a click',()=>{
  const c=make({now:10,scheduled:[]});c.nextNoteTime=10.05;
  const b=c.stableBpmChangeBoundary();assert.equal(b,null);
  c.setBpm(140,{userEdit:true});assert.equal(c.state.bpm,140);
  assert.equal(c.scheduled.length,0);
});
test('user BPM edits do not change volume or output boost',()=>{
  const c=make();c.state.volume=.87;c.state.outputBoost=1.25;
  c.setBpm(200,{userEdit:true});assert.equal(c.state.volume,.87);assert.equal(c.state.outputBoost,1.25);
});
test('other rhythm edit semantics remain on the original boundary function',()=>{
  assert.ok(app.includes('const boundary=liveChangeBoundary();\n    state.subdivision=next;'));
  assert.ok(app.includes("const boundary=userEdit?stableBpmChangeBoundary():null;"));
  assert.ok(!app.includes('const boundary=userEdit?liveChangeBoundary():null;'));
});
console.log(`Beatronome 0.17.6 BPM peak guard: ${passed}/${passed} PASS`);
