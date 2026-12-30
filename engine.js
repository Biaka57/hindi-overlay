import {pipeline,env} from './vendor/transformers.min.js';
env.allowRemoteModels=false;
env.allowLocalModels=true;
env.useBrowserCache=false;
env.localModelPath=new URL('./models/',import.meta.url).href;
env.backends.onnx.wasm.wasmPaths=new URL('./vendor/',import.meta.url).href;
env.backends.onnx.wasm.numThreads=self.crossOriginIsolated ? Math.min(4,navigator.hardwareConcurrency||2) : 1;
env.backends.onnx.wasm.proxy=false;
let model;
self.onmessage=async({data})=>{
  try{
    if(data.kind==='init'){
      model=await pipeline('automatic-speech-recognition','onnx-community/whisper-small',
        {dtype:'q8',device:'wasm',local_files_only:true});
      self.postMessage({kind:'ready'});return;
    }
    const {text}=await model(data.samples,{language:'hindi',task:'translate',max_new_tokens:64,do_sample:false});
    self.postMessage({kind:'result',text:text.trim()});
  }catch(e){self.postMessage({kind:'error',reason:'Speech model: '+e.message})}
};
