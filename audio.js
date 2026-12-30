import {segmenter} from './segment.mjs';
let token,worker,context,source,node,stream,ready=false,playing=false,epoch=0,clock=0,rate=1,updated=0;
let cycle=0,sync=false,frames=[],monitor;
let busy=null,pending=null,quietAt=0,activeAt=0;
function notify(kind,attrs={}){
  chrome.runtime.sendMessage({dest:'background',kind,token,cycle,...attrs}).catch(()=>{});
}
function fail(reason){notify('error',{reason})}
function run(job){
  busy=job;
  worker.postMessage({kind:'infer',samples:job.samples},[job.samples.buffer]);
}
function enqueue(samples){
  if(!samples.length) {notify('subtitle',{text:''});return}
  const end=clock+Math.max(0,Math.min(0.4,(performance.now()-updated)/1000))*rate;
  const job={epoch,start:Math.max(0,end-samples.length/16000*rate),end,samples};
  if(!busy)run(job);
  else {
    if(pending)notify('status',{message:'Translation is falling behind. Try 0.75× playback.'});
    pending=job;
  }
}
const chunks=segmenter(enqueue);
function finish(){
  playing=false;
  const speech=frames.filter(f=>f.reduce((v,x)=>v+x*x,0)>0.015).length;
  if(speech<3){if(monitor)monitor.gain.value=1;frames=[];notify('subtitle',{text:''});return}
  const pcm=new Float32Array(frames.length*1600);
  frames.forEach((f,i)=>pcm.set(f,i*1600));
  frames=[];enqueue(pcm);
}
function reset(){epoch++;chunks.reset();pending=null;activeAt=performance.now();quietAt=activeAt}
let direct=false;
function acceptFrame(data){
    if(!ready||!playing||performance.now()-updated>1800)return;
    const now=performance.now();
    if(data.some(x=>Math.abs(x)>0.01))activeAt=now;
    if(now-Math.max(quietAt,activeAt)>9000){
      notify('status',{message:'No tab audio detected. Check video volume and playback.'});quietAt=now;
    }
    if(sync){if(frames.length<290)frames.push(data)}else chunks.push(data);
 }
function releaseCapture(){
  if(stream)for(const t of stream.getTracks()){ t.onended=null;t.stop() }
  node?.disconnect();source?.disconnect();
  if(context)context.close().catch(()=>{});
  stream=node=source=context=monitor=null;
}
async function start(m){
  token=m.token;direct=!!m.direct;
  if(!direct){
  stream=await navigator.mediaDevices.getUserMedia({audio:{mandatory:{chromeMediaSource:'tab',chromeMediaSourceId:m.streamId}},video:false});
  stream.getAudioTracks()[0].onended=()=>fail('Tab audio stopped. Click the extension to restart.');
  context=new AudioContext();
  source=context.createMediaStreamSource(stream);
  // tabCapture suppresses ordinary speaker output. Monitor at the original sample rate.
  monitor=context.createGain();
  source.connect(monitor).connect(context.destination);
  await context.resume();
  await context.audioWorklet.addModule('pcm.js');
  node=new AudioWorkletNode(context,'hi-sampler',{numberOfInputs:1,numberOfOutputs:0});
  node.port.onmessage=({data})=>acceptFrame(data);
  source.connect(node);
  }
  worker=new Worker('engine.js',{type:'module'});
  worker.onerror=e=>fail('Speech engine failed to load. '+(e.message||'Check the extracted files.'));
  worker.onmessage=({data})=>{
    if(data.kind==='error'){fail(data.reason);return}
    if(data.kind==='ready'){ready=true;reset();notify('ready');return}
    if(busy && busy.epoch===epoch){
      if(sync && monitor)monitor.gain.value=1;
      notify('subtitle',{text:data.text,start:busy.start,end:busy.end});
    }
    busy=null;
    if(pending){const next=pending;pending=null;run(next)}
  };
  worker.postMessage({kind:'init'});
}
chrome.runtime.onMessage.addListener((m,sender,respond)=>{
  if(m.dest!=='audio')return;
  if(m.kind==='ping' && !sender.tab){
    respond({ready:true,helper:location.pathname.endsWith('/recovery.html')});return;
  }
  if(m.kind==='shutdown' && !sender.tab && (!token||m.token===token)){
    releaseCapture();worker?.terminate();respond({ok:true});
    if(location.pathname.endsWith('/recovery.html'))window.close();
    return;
  }
  if(m.kind==='start' && !sender.tab){
    start(m).then(()=>respond({ok:true})).catch(e=>{
      releaseCapture();worker?.terminate();
      respond({error:e.name+' · '+e.message});
    });
    return true;
  }
  if(m.token!==token || !sender.tab || !ready)return;
  if(m.kind==='reset'){
    cycle=m.cycle;sync=m.sync;playing=false;reset();frames=[];
    if(monitor)monitor.gain.value=sync?0:1;
    clock=m.anchor;
    return;
  }
  if(cycle!==m.cycle)return;
  if(m.kind==='samples' && direct && m.frame?.length===1600){
    acceptFrame(Float32Array.from(m.frame));return;
  }
  if(m.kind==='finish' && sync){clock=m.time;finish();return}
  if(m.kind!=='clock')return;
  if(!sync && m.rate!==rate)reset();
  else if(!sync && playing&&!m.playing)chunks.flush();
  rate=m.rate;clock=m.time;updated=performance.now();playing=m.playing;
});
