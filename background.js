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
    await send(active.id,{kind:'closed',reason}).catch(()=>{});
    await badge(active.id,'');
  }
  await chrome.offscreen.closeDocument().catch(()=>{});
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
    await chrome.offscreen.createDocument({url:'audio.html',reasons:['USER_MEDIA','WORKERS'],
      justification:'Process only the selected tab audio in a local Whisper worker and preserve speaker playback.'});
    // Keep the one-use stream ID close to consumption. Only use the
    // fallback for capture errors, not failures of the translation worker.
    let captureError='';
    try {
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
    await shutdown('Start failed. '+ e.message+' Close other recording tools, play a standard video, then restart.');
    await badge(id,'!');
  }
}));
chrome.runtime.onMessage.addListener((msg,sender)=>{
  if(msg.dest!=='background')return;
  state.get('active').then(({active:a})=>{
    if(!a||a.token!==msg.token)return;
    if(sender.tab?.id===a.id && msg.kind==='stop') {
      serial(async()=>{if((await state.get('active')).active?.token===msg.token)await shutdown(msg.reason||'')});
    } else if(sender.url===chrome.runtime.getURL('audio.html')){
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
chrome.tabs.onRemoved.addListener(closeFor);
chrome.tabs.onUpdated.addListener((id,change)=>{
  if(change.status==='loading' && !change.url)closeFor(id);
  if(change.url)serial(async()=>{
    const {active:a}=await state.get('active');
    const u=new URL(change.url);
    if(a?.id===id && (u.origin!=='https://www.youtube.com'||u.pathname!=='/watch'||u.searchParams.get('v')!==a.film))await shutdown();
  });
});
