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
test('simulated watch page enables CC, renders English and restores CC',async()=>{
  const vm=require('node:vm'),fs=require('node:fs');
  let tick,ccOn=false,cue='',destroyed=false;
  const controls={};
  const root={querySelector:key=>controls[key]??={setAttribute(){}}};
  const host={attachShadow:()=>root};
  const video={},cc={isConnected:true,click(){ccOn=!ccOn},getAttribute(){return String(ccOn)}};
  const player={append(el){el.parentNode=this},querySelector:s=>s==='video'?video:cc,
    querySelectorAll:()=>[{textContent:cue}],classList:{contains:()=>false}};
  const sandbox={createCueQueue:queue,location:{pathname:'/watch',href:'https://www.youtube.com/watch?v=1'},
    document:{createElement:()=>host,querySelector:()=>player},URL,setInterval:f=>tick=f,
    setTimeout(){},clearTimeout(){},chrome:{runtime:{onMessage:{addListener(){}}}},
    Translator:{availability:async()=> 'available',create:async pair=>{
      assert.equal(pair.sourceLanguage,'hi');assert.equal(pair.targetLanguage,'en');
      return {translate:async x=>x==='नमस्ते'?'Hello':'unexpected',destroy(){destroyed=true}};
    }}};
  vm.runInNewContext(fs.readFileSync('player.js','utf8'),sandbox);
  const toggle=()=>controls['#power'].onclick({stopPropagation(){}});
  await toggle();assert.ok(ccOn);
  cue='नमस्ते';tick();await new Promise(r=>setTimeout(r,125));tick();await flush();
  assert.equal(controls['#cue span'].textContent,'Hello');
  cue='English';tick();assert.ok(controls['#cue'].hidden);
  await toggle();assert.ok(!ccOn && destroyed);
});
