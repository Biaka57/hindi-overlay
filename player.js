(() => {
  let session,media,film,root,host,clockTimer,phase,mode,anchor,limit,output,bar,shade,info,live,stop;
  let lastTime=0, lastAt=0, outsideSeek=false, internalSeek=false, inAd=false, clearAt=0, started=0;
  let directSource=null,originalMute=false;
  function muteListening(on){
    if(directSource)media.muted=on?true:originalMute;
  }
  function releaseDirect(){
    if(!directSource)return;
    muteListening(false);
    directSource.dispose();directSource=null;
  }
  // Use a video element audio track only if Chrome rejects tab capture.
  // No video frames, screen picker, microphone, or external server.
  function directAudio(){
    const capture=media.captureStream();
    const track=capture.getAudioTracks()[0];
    for(const t of capture.getTracks())if(t!==track)t.stop();
    if(!track)throw Error('No playable audio track. Start playback before clicking the extension.');
    let ctx,source,tap;
    const dispose=()=>{
      track.onended=null;track.stop();
      if(tap){tap.onaudioprocess=null;tap.disconnect()}
      source?.disconnect();
      if(ctx)ctx.close().catch(()=>{});
    };
    try{
      ctx=new AudioContext({sampleRate:16000});
      source=ctx.createMediaStreamSource(new MediaStream([track]));
      // The fallback runs in an isolated content script. Do not inject
      // worklet code into the web page or make extension files public.
      tap=ctx.createScriptProcessor(2048,1,1);
      let offset=0,packet=new Float32Array(1600),seq=-1;
      tap.onaudioprocess=e=>{
        if(!session||stopping||ad()||media.paused||media.seeking||
            !['listen','live'].includes(phase)){offset=0;return}
        if(seq!==cycle){offset=0;seq=cycle}
        const samples=e.inputBuffer.getChannelData(0);
        for(let i=0;i<samples.length;i++){
          packet[offset++]=samples[i];
          if(offset===1600){post('samples',{frame:Array.from(packet)});offset=0}
        }
      };
      source.connect(tap);tap.connect(ctx.destination);
      const unlock=()=>ctx.resume().catch(()=>{});
      unlock();
      document.addEventListener('click',unlock,true);
      track.onended=()=>{if(session && directSource)end('The audio track changed. Play the video and click Hindi Overlay again.')};
      originalMute=media.muted;
      directSource={ctx,dispose:()=>{document.removeEventListener('click',unlock,true);dispose()}};
    }catch(e){dispose();throw e}
  }
  let autoResume=false, stopping=false, cycle=0;
  const id=()=>location.pathname==='/watch'?new URL(location.href).searchParams.get('v'):null;
  const player=()=>document.querySelector('#movie_player');
  const ad=()=>root.classList.contains('ad-showing')||root.classList.contains('ad-interrupting');
  function add(parent,tag,text=''){
    const el=document.createElement(tag);el.textContent=text;parent.append(el);return el;
  }
  function layout(){
    host=document.createElement('div');
    const ui=host.attachShadow({mode:'closed'});
    add(ui,'style',`
      :host{all:initial;display:block;position:absolute;inset:0;z-index:69;pointer-events:none;container-type:inline-size}
      [hidden]{display:none!important}
      .shade{position:absolute;inset:0 0 15%;background:linear-gradient(180deg,#0a1e2b,#122532 78%,transparent);display:grid;place-content:center;color:white;text-align:center;font:600 clamp(15px,2.8cqw,28px) system-ui;padding:6%}
      .bar{position:absolute;top:2%;right:2%;display:flex;align-items:center;gap:6px;font:600 13px system-ui;max-width:95%}
      button,small{color:white;font:inherit;background:#10202eea;border:1px solid #ffffff45;border-radius:22px;padding:7px 12px}
      small{font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}
      button{pointer-events:auto;cursor:pointer;white-space:nowrap}button:hover{background:#264c5e}
      button:last-child{color:#99f6df}
      .sub{position:absolute;top:16%;left:5%;width:90%;color:white;text-align:center;font:600 clamp(15px,3.1cqw,52px)/1.42 Arial;overflow-wrap:anywhere}
      .sub span{background:#05090de8;box-decoration-break:clone;-webkit-box-decoration-break:clone;padding:3px 7px;border-radius:5px}
    `);
    shade=add(ui,'div');shade.className='shade';
    bar=add(ui,'div');bar.className='bar';info=add(bar,'small','Hindi audio');
    live=add(bar,'button','Go live');stop=add(bar,'button','Stop');
    const box=add(ui,'div');box.className='sub';output=add(box,'span');output.lang='en';output.hidden=true;
    live.onclick=e=>{e.stopPropagation();switchMode()};
    stop.onclick=e=>{e.stopPropagation();end()};
    root.append(host);
  }
  function show(text=''){output.textContent=text;output.hidden=!text}
  function mask(message=''){shade.textContent=message;shade.hidden=!message}
  function post(kind,attrs={}){
    if(!session)return;
    chrome.runtime.sendMessage({dest:'audio',token:session,kind,cycle,...attrs}).catch(()=>{});
  }
  function seek(to){
    if(Math.abs(media.currentTime-to)<0.04)return;
    internalSeek=true;media.currentTime=to;
  }
  function onSeek(){if(!internalSeek)outsideSeek=true}
  function onSeeked(){internalSeek=false}
  function play(){media.play().catch(()=>{info.textContent='Press play to continue'})}
  function cleanup(reason=''){
    clearInterval(clockTimer);releaseDirect();
    media?.removeEventListener('seeking',onSeek);
    media?.removeEventListener('seeked',onSeeked);
    if(session && !ad() && mode==='sync' && ['listen','wait'].includes(phase) && id()===film && !outsideSeek){
      seek(anchor);if(phase==='wait'&&autoResume)play();
    }
    if(session && phase==='loading' && autoResume && id()===film)play();
    session=null;
    if(!host)return;
    if(!reason){host.remove();return}
    show();mask(reason);bar.hidden=true;
    const old=host;setTimeout(()=>old.remove(),9500);
  }
  function end(reason=''){
    if(stopping||!session)return;
    stopping=true;
    chrome.runtime.sendMessage({dest:'background',kind:'stop',token:session,reason}).catch(()=>cleanup());
  }
  function restart(){
    cycle++;show();clearAt=0;outsideSeek=false;
    anchor=media.currentTime;lastTime=anchor;lastAt=performance.now();
    phase=mode==='sync'?'listen':'live';
    muteListening(mode==='sync');
    post('reset',{sync:mode==='sync',anchor});
    mask();info.textContent=mode==='sync'?'Sync · listening':'Live · listening';
    live.textContent=mode==='sync'?'Go live':'Use sync';
  }
  function switchMode(){
    if(!session)return;
    if(mode==='sync' && ['listen','wait'].includes(phase) && !ad()){
      seek(anchor);if(phase==='wait'&&autoResume)play();
    }
    mode=mode==='sync'?'live':'sync';
    if(phase==='loading'){live.textContent=mode==='sync'?'Go live':'Use sync';return}
    restart();
  }
  function tick(){
    if(!session||stopping)return;
    if(id()!==film||player()!==root||!media.isConnected)return end();
    if(host.parentNode!==root)root.append(host);
    const now=performance.now(), t=media.currentTime;
    if(ad()){
      if(!inAd){muteListening(false);inAd=true;cycle++;post('reset',{sync:false,anchor:0});show();mask();info.textContent='Ad · waiting'}
      return;
    }
    if(inAd){inAd=false;if(phase!=='loading')restart()}
    if(phase==='loading'){
      if(now-started>120000)end('Model loading timed out. Check that the models and vendor folders were extracted.');
      return;
    }
    if(directSource && directSource.ctx.state==='suspended'){
      mask('Click inside the video to enable sound, then press play.');
      return;
    }
    if(outsideSeek){restart();return}
    if(media.seeking||internalSeek)return;
    if(phase==='wait'){
      if(!media.paused)media.pause();
      if(now-started>120000){info.textContent='Translation is slow · try live mode'}
      return;
    }
    if(phase==='replay'){
      if(t+0.025>=limit || media.ended){
        if(media.ended||limit>=media.duration-0.05){show();phase='done';end();return}
        restart();
      }
      return;
    }
    if(phase==='live'&&clearAt && now>=clearAt){show();clearAt=0}
    const moving=!media.paused&&!media.ended&&media.readyState>=2;
    if(phase==='listen'){
      const duration=Math.max(0,t-anchor);
      if(!moving&&!duration)mask('Press play to translate Hindi speech');
      else if(moving)mask('Listening to Hindi · '+Math.min(100,Math.floor(duration/7*100))+'%');
      else mask('Paused · press play to continue');
      if(duration>=7 || (media.ended && duration>0.15)){
        autoResume=true;limit=t;phase='wait';started=now;media.pause();
        mask('Translating on this device…');info.textContent='Sync · preparing subtitles';
        post('finish',{time:t});return;
      }
    }
    if(media.ended){end();return}
    const discontinuity=Math.abs(t-lastTime)>Math.max(1,(now-lastAt)/1000*media.playbackRate+0.65);
    if(discontinuity){restart();return}
    lastAt=now;lastTime=t;
    post('clock',{time:t,playing:moving,rate:media.playbackRate});
  }
  function begin(token){
    if(session)cleanup();
    root=player();media=root.querySelector('video.html5-main-video,video');film=id();
    session=token;stopping=false;inAd=false;outsideSeek=internalSeek=false;
    mode=Number.isFinite(media.duration)&&!root.classList.contains('ytp-live')?'sync':'live';
    phase='loading';started=performance.now();autoResume=!media.paused && !ad();
    if(autoResume)media.pause();
    layout();mask('Checking Hindi Overlay 2.0.2…');
    live.textContent=mode==='sync'?'Go live':'Use sync';
    media.addEventListener('seeking',onSeek);media.addEventListener('seeked',onSeeked);
    clockTimer=setInterval(tick,100);tick();
  }
  chrome.runtime.onMessage.addListener((m,sender,respond)=>{
    if(m.dest!=='player')return;
    if(m.kind==='check'){respond({url:player()?.querySelector('video')&&id()});return}
    if(m.kind==='open'){begin(m.token);respond({ok:true});return}
    if(m.kind==='closed'){cleanup(m.reason);return}
    if(m.token!==session||!session)return;
    if(m.kind==='loading'){mask('Loading the local speech model…');return}
    if(m.kind==='direct'){
      try{directAudio();mask('Using video audio · loading speech model…');respond({ok:true})}
      catch(e){respond({ok:false,error:e.message})}
      return;
    }
    if(m.kind==='ready'){
      if(ad()){phase='live';if(autoResume)play();return}
      restart();if(autoResume)play();tick();return;
    }
    if(m.cycle!==cycle||ad()||outsideSeek)return;
    if(m.kind==='status'){info.textContent=m.message;return}
    if(m.kind!=='subtitle')return;
    if(phase==='wait'){
      muteListening(false);phase='replay';mask();info.textContent=m.text?'Synced · English':'No clear speech';
      seek(anchor);show(m.text);play();
    }else if(phase==='live'&&m.text){
      info.textContent='Live · English';show(m.text);
      clearAt=performance.now()+Math.min(8500,Math.max(2800,m.text.length*63));
    }
  });
  window.addEventListener('pagehide',end);
})();
