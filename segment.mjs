// Bound live latency by cutting at a pause or after six seconds.
export function segmenter(emit){
  let frames=[],spoken=0,quiet=0;
  function reset(){frames=[];spoken=quiet=0}
  function flush(){
    if(spoken>=4){
      const samples=new Float32Array(frames.length*1600);
      frames.forEach((frame,i)=>samples.set(frame,i*1600));
      emit(samples);
    }
    reset();
  }
  function push(frame){
    let energy=0;
    for(const x of frame)energy+=x*x;
    const voice=energy/frame.length>0.000012;
    if(voice){spoken++;quiet=0}else quiet++;
    frames.push(frame);
    if(!spoken && frames.length>2)frames.shift();
    if(frames.length>=60 || (spoken && quiet>=4 && frames.length>=22) || quiet>=11)flush();
  }
  return {push,reset,flush};
}
