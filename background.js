// A toolbar click grants tabCapture for one particular tab. No microphone access.
const state=chrome.storage.session;
const send=(id,data)=>chrome.tabs.sendMessage(id,{dest:'player',...data});
const toAudio=msg=>chrome.runtime.sendMessage({dest:'audio',...msg});
const badge=(tabId,text)=>chrome.action.setBadgeText({tabId,text}).catch(()=>{});
let lock=Promise.resolve();
function serial(fn){lock=lock.then(fn,fn).catch(console.error)}
async function shutdown(reason=''){
  const {active}=await state.get('active');
  await state.remove('active');
  if(active){
    if(active.helper!=null)await toAudio({kind:'shutdown',token:active.token}).catch(()=>{});
    await send(active.id,{kind:'closed',reason}).catch(()=>{});
    await badge(active.id,'');
  }
  await chrome.offscreen.closeDocument().catch(()=>{});
}
const modelRoot='models/onnx-community/whisper-small/';
const files=['audio.js','segment.mjs','pcm.js','engine.js','vendor/transformers.min.js',
  'vendor/ort-wasm-simd-threaded.jsep.mjs','vendor/ort-wasm-simd-threaded.jsep.wasm',
  ...['tokenizer.json','tokenizer_config.json','preprocessor_config.json','generation_config.json',
    'config.json','onnx/encoder_model_quantized.onnx','onnx/decoder_model_merged_quantized.onnx'].map(f=>modelRoot+f)];
async function present(path){
  try{
    const r=await fetch(chrome.runtime.getURL(path));
    const valid=r.ok && r.headers.get('content-length')!=='0';
    if(r.body)r.body.cancel().catch(()=>{});
    return valid;
  }catch{return false}
}
async function checkFiles(){
  const ok=await Promise.all(files.map(present));
  const missing=ok.indexOf(false);
  if(missing!==-1)throw Error('Missing '+files[missing].split('/').pop()+'. Extract the complete 2.0.2 ZIP and load its folder, not the patch or source ZIP.');
}
async function waitForEngine(helper){
  for(let i=0;i<40;i++){
    const reply=await toAudio({kind:'ping'}).catch(()=>null);
    if(reply?.ready && !!reply.helper===helper)return true;
    await new Promise(resolve=>setTimeout(resolve,100));
  }
  return false;
}
async function openAudio(id,token,film){
  if(await present('audio.html')){
    try{
      await chrome.offscreen.createDocument({url:chrome.runtime.getURL('audio.html'),reasons:['USER_MEDIA','WORKERS'],
        justification:'Translate this YouTube tab locally and preserve speaker playback.'});
      if(await waitForEngine(false))return false;
    }catch(e){console.warn('Audio page unavailable:',e.message)}
    await chrome.offscreen.closeDocument().catch(()=>{});
  }
  if(!await present('recovery.html'))throw Error('Missing audio page. Reinstall the complete 2.0.2 ZIP.');
  const helper=await chrome.tabs.create({active:false,url:chrome.runtime.getURL('recovery.html')});
  await state.set({active:{id,token,film,helper:helper.id}});
  if(!await waitForEngine(true))throw Error('Audio helper could not start. Extract the complete ZIP in a new folder and reload Chrome.');
  return true;
}
chrome.action.onClicked.addListener(tab=>serial(async()=>{
  const id=tab.id;
  const {active}=await state.get('active');
  if(active?.id===id) return shutdown();
  if(!tab.url?.startsWith('https://www.youtube.com/watch?')){
    await badge(id,'YT');
    return;
  }
  await shutdown();
  const token=crypto.randomUUID();
  try{
    const media=await send(id,{kind:'check'});
    if(!media?.url)throw Error('Open a regular YouTube video and try again.');
    await state.set({active:{id,token,film:media.url}});
    await badge(id,'…');
    await send(id,{kind:'open',token});
    await checkFiles();
    const helper=await openAudio(id,token,media.url);
    await send(id,{kind:'loading',token});
    // Keep the one-use stream ID close to consumption. Only use the
    // fallback for capture errors, not failures of the translation worker.
    let captureError=helper?'Using the alternate audio page':'';
    if(!helper)try {
      const streamId=await chrome.tabCapture.getMediaStreamId({targetTabId:id});
      const result=await toAudio({kind:'start',streamId,token});
      if(!result?.ok)captureError=result?.error||'No tab audio';
    }catch(err){captureError=err.message||'Tab capture unavailable'}
    if(captureError){
      const direct=await send(id,{kind:'direct',token});
      if(!direct?.ok)throw Error('Tab audio: '+captureError+'. Video audio: '+(direct?.error||'unavailable')+'.');
      const init=await toAudio({kind:'start',direct:true,token});
      if(!init?.ok)throw Error(init?.error||'Audio processor did not start.');
    }
    await badge(id,'ON');
  }catch(e){
    await shutdown('Hindi Overlay 2.0.2 · '+ e.message);
    await badge(id,'!');
  }
}));
chrome.runtime.onMessage.addListener((msg,sender)=>{
  if(msg.dest!=='background')return;
  state.get('active').then(({active:a})=>{
    if(!a||a.token!==msg.token)return;
    if(sender.tab?.id===a.id && msg.kind==='stop') {
      serial(async()=>{if((await state.get('active')).active?.token===msg.token)await shutdown(msg.reason||'')});
    } else if((a.helper==null && sender.url===chrome.runtime.getURL('audio.html')) ||
              (a.helper!=null && sender.tab?.id===a.helper && sender.url===chrome.runtime.getURL('recovery.html'))){
      if(msg.kind==='error'){
        serial(async()=>{if((await state.get('active')).active?.token===msg.token)await shutdown(msg.reason)});
      } else send(a.id,msgAsPlayer(msg)).catch(()=>{});
    }
  });
});
function msgAsPlayer(msg){return {...msg,dest:'player'}}
function closeFor(id){
  serial(async()=>{if((await state.get('active')).active?.id===id)await shutdown()});
}
chrome.tabs.onRemoved.addListener(id=>serial(async()=>{
  const {active}=await state.get('active');
  if(active?.id===id || active?.helper===id)await shutdown();
}));
chrome.tabs.onUpdated.addListener((id,change)=>{
  if(change.status==='loading' && !change.url)closeFor(id);
  if(change.url)serial(async()=>{
    const {active:a}=await state.get('active');
    const u=new URL(change.url);
    if(a?.id===id && (u.origin!=='https://www.youtube.com'||u.pathname!=='/watch'||u.searchParams.get('v')!==a.film))await shutdown();
  });
});
