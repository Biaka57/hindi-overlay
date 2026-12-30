const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
test('manifest starts capture only from toolbar and does not request microphone access',()=>{
  const m=require('./manifest.json');
  assert.ok(m.permissions.includes('tabCapture'));
  assert.equal(m.permissions.includes('audioCapture'),false);
  assert.deepEqual(m.content_scripts[0].matches,['https://www.youtube.com/*']);
  for(const file of [m.background.service_worker,...m.content_scripts[0].js])assert.ok(fs.existsSync(file));
});
test('stereo audio at 48 and 44.1 kHz becomes 16 kHz mono',()=>{
  for(const rate of [48000,44100]){
    const blocks=[];
    const ctx={sampleRate:rate,AudioWorkletProcessor:class{port={postMessage:x=>blocks.push(x)}},
      registerProcessor:(_,Impl)=>ctx.proc=new Impl()};
    vm.runInNewContext(fs.readFileSync('pcm.js','utf8'),ctx);
    ctx.proc.process([[new Float32Array(rate).fill(.5),new Float32Array(rate)]]);
    assert.equal(blocks.length,10);assert.equal(blocks[0].length,1600);
    assert.ok(blocks.every(x=>x.every(v=>v===.25)));
  }
});
test('silence is ignored, a pause flushes voice and long speech is bounded',async()=>{
  const {segmenter}=await import('./segment.mjs');
  const output=[],s=segmenter(x=>output.push(x.length));
  const feed=(n,v)=>{for(let i=0;i<n;i++)s.push(new Float32Array(1600).fill(v))};
  feed(60,0);s.flush();assert.equal(output.length,0);
  feed(20,.2);feed(4,0);assert.equal(output[0],38400);
  feed(60,.3);assert.equal(output[1],96000);
  feed(12,.2);s.reset();s.flush();assert.equal(output.length,2);
});
test('no reliance on caption segments or Chrome Translator',()=>{
  const js=fs.readFileSync('player.js','utf8');
  assert.doesNotMatch(js,/ytp-caption|ytp-subtitles|Translator\./);
  const engine=fs.readFileSync('engine.js','utf8');
  assert.match(engine,/language:'hindi',task:'translate'/);assert.match(engine,/allowRemoteModels=false/);
});

test('offscreen capture document runs without cross-origin isolation',()=>{
  const m=require('./manifest.json');
  assert.equal(m.cross_origin_embedder_policy,undefined);
  assert.equal(m.cross_origin_opener_policy,undefined);
});
async function startWithCapture(scenario){
  const seen=[],session={};
  let start,finish,reason;
  const done=new Promise(r=>finish=r);
  const chrome={
    storage:{session:{get:async()=>session,set:async values=>Object.assign(session,values),remove:async key=>delete session[key]}},
    action:{onClicked:{addListener:fn=>start=fn},setBadgeText:async({text})=>{
      if(['ON','!'].includes(text))finish({seen,text,session,reason});
    }},
    runtime:{getURL:x=>x,onMessage:{addListener(){}},sendMessage:async m=>{
      if(m.kind==='ping')return {ready:true,helper:seen.includes('recovery')};
      if(m.kind==='shutdown')return {ok:true};
      seen.push(m.direct?'local engine':'tab engine');
      if(m.direct||scenario==='normal')return {ok:true};
      return {error:'AbortError · Error starting tab capture'};
    }},
    tabs:{create:async({url,active})=>{
      assert.equal(url,'recovery.html');assert.equal(active,false);seen.push('recovery');return {id:123};
    },sendMessage:async(id,m)=>{
      if(m.kind==='closed')reason=m.reason;
      seen.push(m.kind);
      if(m.kind==='check')return {url:'demo'};
      if(m.kind==='direct')return scenario==='neither'?{error:'no media'}:{ok:true};
    },onRemoved:{addListener(){}},onUpdated:{addListener(){}}},
    tabCapture:{getMediaStreamId:async()=>{if(scenario==='no-id')throw Error('capture unavailable');return 'test'}},
    offscreen:{createDocument:async()=>{if(scenario==='page-fail')throw Error('Page failed to load.')},closeDocument:async()=>{}}
  };
  vm.runInNewContext(fs.readFileSync('background.js','utf8'),{
    chrome,crypto:require('node:crypto'),console,setTimeout,
    fetch:async url=>({ok:!(scenario==='incomplete'&&url==='engine.js'||scenario==='missing-html'&&url==='audio.html'),
                     headers:{get:()=>null}})
  });
  start({id:42,url:'https://www.youtube.com/watch?v=demo'});
  return done;
}
test('normal capture uses the tab once',async()=>{
  const {seen,text}=await startWithCapture('normal');
  assert.equal(text,'ON'); assert.deepEqual(seen,['check','open','loading','tab engine']);
});
test('both stream ID and tab start errors switch to player audio',async()=>{
  for(const failure of ['no-id','abort']){
    const {seen,text}=await startWithCapture(failure);
    assert.equal(text,'ON');assert.deepEqual(seen.slice(-2),['direct','local engine']);
  }
});
test('if neither path works, clear the session and release the player',async()=>{
  const {seen,text,session}=await startWithCapture('neither');
  assert.equal(text,'!');assert.equal(session.active,undefined);assert.equal(seen.at(-1),'closed');
});

test('a missing or failed offscreen page starts the helper with player audio',async()=>{
  for(const scenario of ['page-fail','missing-html']){
    const {seen,text,session}=await startWithCapture(scenario);
    assert.equal(text,'ON');assert.equal(session.active.helper,123);
    assert.deepEqual(seen,['check','open','recovery','loading','direct','local engine']);
  }
});
test('incomplete package identifies missing file and stops before capture',async()=>{
  const {seen,text,session,reason}=await startWithCapture('incomplete');
  assert.equal(text,'!');assert.equal(session.active,undefined);
  assert.deepEqual(seen,['check','open','closed']);
  assert.match(reason,/Missing engine.js.*complete 2.0.2 ZIP/);
});
test('both audio pages load the bundled module',()=>{
  for(const file of ['audio.html','recovery.html']){
    assert.match(fs.readFileSync(file,'utf8'),/type="module" src="audio.js"/);
  }
});
