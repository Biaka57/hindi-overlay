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
