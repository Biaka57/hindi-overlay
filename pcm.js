// Downmix and resample to Whisper's 16 kHz input, 100 ms per message.
class Sampler extends AudioWorkletProcessor{
  constructor(){
    super(); this.phase=0; this.sum=0; this.n=0; this.pos=0;this.buf=new Float32Array(1600);
  }
  process(inputs){
    const channels=inputs[0];
    if(!channels.length)return true;
    for(let i=0;i<channels[0].length;i++){
      let v=0;
      for(const ch of channels)v+=ch[i];
      this.sum+=v/channels.length; this.n++;
      this.phase+=16000;
      if(this.phase>=sampleRate){
        this.phase-=sampleRate;
        this.buf[this.pos++]=this.sum/this.n;
        this.sum=this.n=0;
        if(this.pos===1600){
          this.port.postMessage(this.buf,[this.buf.buffer]);
          this.buf=new Float32Array(1600); this.pos=0;
        }
      }
    }
    return true;
  }
}
registerProcessor('hi-sampler',Sampler);
