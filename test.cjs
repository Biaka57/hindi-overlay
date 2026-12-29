const test = require('node:test');
const assert = require('node:assert/strict');
const queue = require('./captions.js');
const flush=()=>new Promise(r=>setImmediate(r));
test('normalizes duplicates and reuses completed results',async()=>{
  let calls=0;
  const out=[], q=queue(async x=>{calls++;return 'Hello'},x=>out.push(x),assert.fail);
  q.update(' नमस्ते ');q.update('नमस्ते');await flush();q.update('');q.update('नमस्ते');
  assert.equal(calls,1);assert.deepEqual(out,['Hello','','Hello']);
});
test('discards delayed output and skips intermediate work',async()=>{
  let finish;
  const work=[],out=[], q=queue(x=>{work.push(x);return new Promise(r=>finish=r)},x=>out.push(x),assert.fail);
  q.update('A');q.update('B');q.update('C');finish('old');await flush();
  assert.deepEqual(work,['A','C']);finish('latest');await flush();assert.deepEqual(out,['latest']);
});
test('navigation invalidates pending translations',async()=>{
  const out=[],q=queue(async x=>'old',x=>out.push(x),assert.fail);
  q.update('A');q.reset();await flush();assert.deepEqual(out,['']);
});
test('recovers after a failed cue',async()=>{
  const out=[],q=queue(async x=>{if(x==='A')throw Error();return 'ok'},x=>out.push(x),()=>out.push('error'));
  q.update('A');await flush();q.update('B');await flush();assert.deepEqual(out,['error','ok']);
});

const vm = require('node:vm'), fs = require('node:fs');
function watch() {
  const controls={}, inputs=[];
  let tick, now=1000;
  const state={ad:false,cc:false,ccClicks:0,ready:true,text:'',transcript:'',visible:true};
  function element(tag){
    return {tag, setAttribute(k,v){this[k]=v}, attachShadow:()=>element('shadow'),
      append(el){ el.parentNode=this; if (el.id) controls[el.id]=el; if(el.tag==='span')controls.line=el; }};
  }
  const video={};
  const cc={isConnected:true,click(){state.ccClicks++;state.cc=!state.cc},
    getClientRects:()=>[1],getAttribute:k=>k==='aria-pressed'?String(state.cc):null};
  const player={append(el){el.parentNode=this},contains:el=>el===cc,
    querySelector:s=>s==='video'?video:state.ready?cc:null,
    querySelectorAll:s=>s==='.ytp-caption-segment'?[{textContent:state.text,getClientRects:()=>[1]}]:[],
    classList:{contains:k=>state.ad&&k==='ad-showing'}};
  const transcript={
    getClientRects:()=>state.visible?[1]:[],
    querySelector:s=>s.includes('span.ytAttributedStringHost')?{innerText:state.transcript}:null
  };
  const ctx={location:{pathname:'/watch',href:'https://www.youtube.com/watch?v=1'},
    document:{createElement:element,querySelector:s=>s==='#movie_player'?player:
      s.includes('transcript-segment-view-model.ytwTranscriptSegmentViewModelHostActive')?transcript:null},
    URL, Date:{now:()=>now}, setInterval:f=>tick=f, setTimeout(){},clearTimeout(){},
    chrome:{runtime:{onMessage:{addListener(){}}}},
    Translator:{availability:async()=> 'available',create:async pair=>{
      assert.equal(pair.sourceLanguage,'hi');assert.equal(pair.targetLanguage,'en');
      return {translate:async x=>{inputs.push(x);return 'English '+inputs.length},destroy(){state.destroyed=true}};
    }}};
  vm.createContext(ctx);
  for(const f of ['captions.js','player.js']) vm.runInContext(fs.readFileSync(f,'utf8'),ctx);
  return {ctx,controls,state,inputs,video,press:(k='power')=>controls[k].onclick({stopPropagation(){}}),
    step:async(ms=120)=>{now+=ms;tick();await flush()}};
}
test('enables captions, shows output, and restores initial CC state',async()=>{
  const w=watch();await w.press();assert.ok(w.state.cc);
  w.state.text='नमस्ते';await w.step();
  assert.equal(w.controls.line.textContent,'English 1');
  w.state.text='English';await w.step();assert.ok(w.controls.cue.hidden);
  await w.press();assert.ok(!w.state.cc && w.state.destroyed);
});
test('ad playback never toggles CC and main playback retries missing controls',async()=>{
  const w=watch();w.state.ad=true;await w.press();await w.step();
  assert.equal(w.state.ccClicks,0);
  w.state.ad=false;w.state.ready=false;await w.step();
  w.state.ready=true;await w.step(800);assert.equal(w.state.ccClicks,1);
  w.state.cc=false;await w.step(1000);assert.equal(w.state.ccClicks,1);
});
test('transcript fallback follows a seek and ignores hidden lines',async()=>{
  const w=watch();w.state.cc=true;await w.press();
  w.state.text='English track';w.state.transcript='अप्रैल 2025';await w.step();
  w.video.seeking=true;await w.step();assert.ok(w.controls.cue.hidden);
  w.video.seeking=false;w.state.transcript='बेहद दर्द';await w.step();
  assert.deepEqual(w.inputs,['अप्रैल 2025','बेहद दर्द']);
  w.state.visible=false;await w.step();assert.ok(w.controls.cue.hidden);
  await w.press();assert.equal(w.state.ccClicks,0);
});
test('live Hindi caption wins over transcript and clears for an ad',async()=>{
  const w=watch();await w.press();w.state.text='धन्यवाद';w.state.transcript='नमस्ते';
  await w.step();assert.deepEqual(w.inputs,['धन्यवाद']);
  w.state.ad=true;await w.step();assert.ok(w.controls.cue.hidden);
});
test('rapid rolling auto-captions are translated without a pause',async()=>{
  const w=watch();await w.press();
  for(let i=0;i<10;i++){w.state.text='शब्द '+i;await w.step()}
  assert.ok(w.inputs.length>=3);
});
test('an existing English caption can be shown without Chrome Translator',async()=>{
  const w=watch();delete w.ctx.Translator;await w.press();
  assert.match(w.controls.notice.textContent,/unavailable/);
  await w.press('mirror');w.state.text='Hello';await w.step();
  assert.equal(w.controls.line.textContent,'Hello');assert.deepEqual(w.inputs,[]);
  await w.press('mirror');assert.ok(w.controls.cue.hidden);
});
