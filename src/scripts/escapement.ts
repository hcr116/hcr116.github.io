// The title scene owns this bus. It stays silent until the first user gesture.
export function escapement(button:HTMLButtonElement){
  let context:AudioContext|undefined,bus:GainNode,noise:AudioBuffer;
  let muted=false,lastTooth=-1,lastSweep=-1,lastIndex=0;
  try{muted=localStorage.getItem('tide-muted')==='yes'}catch{}
  function indicator(){
    button.setAttribute('aria-pressed',String(!muted));
    button.title=muted?'开启音效':'关闭音效';
  }
  indicator();
  function unlock(){
    if(muted || !window.AudioContext)return;
    if(!context){
      try{context=new AudioContext()}catch{return}
      bus=context.createGain();bus.gain.value=.48;bus.connect(context.destination);
      noise=context.createBuffer(1,Math.ceil(context.sampleRate*.4),context.sampleRate);
      const data=noise.getChannelData(0);
      for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
    }
    if(context.state==='suspended')void context.resume().catch(()=>{});
  }
  window.addEventListener('pointerdown',unlock,true);
  window.addEventListener('keydown',unlock,true);
  function voice(hz:number,to:number,volume:number,duration:number,delay=0,dust=false,attack=.002){
    const c=context;
    if(!c || muted || document.hidden || c.state==='closed')return;
    const at=c.currentTime+delay,end=at+duration;
    const env=c.createGain();
    env.gain.setValueAtTime(0,at);
    env.gain.linearRampToValueAtTime(volume,at+attack);
    env.gain.exponentialRampToValueAtTime(.00001,end);
    env.connect(bus);
    let source:AudioScheduledSourceNode;
    if(dust){
      const src=c.createBufferSource(),filter=c.createBiquadFilter();
      src.buffer=noise;filter.type='bandpass';filter.Q.value=1.55;
      filter.frequency.setValueAtTime(hz,at);filter.frequency.exponentialRampToValueAtTime(to,end);
      src.connect(filter);filter.connect(env);source=src;
    }else{
      const osc=c.createOscillator();
      osc.frequency.setValueAtTime(hz,at);osc.frequency.exponentialRampToValueAtTime(to,end);
      osc.connect(env);source=osc;
    }
    source.start(at);source.stop(end+.01);
  }
  function tooth(index:number,manual:boolean){
    if(!context || context.currentTime-lastTooth<.042)return;
    const interval=context.currentTime-lastTooth;
    const speed=Math.min(1,Math.abs(index-lastIndex)/interval/68);
    const direction=Math.sign(index-lastIndex);
    lastIndex=index;lastTooth=context.currentTime;
    const k=manual?1.33:1,base=index%2?1480:1210;
    voice(base*2.3,base,.115*k,.032,0,true);
    voice(base,base*.74,.041*k,.041);
    voice(244,105,.065*k,.104,.014);
    if(!manual)voice(base*1.28,base*.86,.038,.044,.048,true);
    else{
      const resonance=425+speed*260;
      voice(resonance,resonance*(1+direction*.19),.032,.17,.005);
      voice(resonance*2.014,resonance*2,.017,.22,.011);
      voice(530+speed*1200,350,.061,.118,.004,true);
    }
  }
  function latch(){
    voice(730,310,.15,.085,0,true);
    voice(183,92,.146,.19);
    voice(2400,1200,.105,.046,.033,true);
    voice(1060,1040,.04,.24,.035);
  }
  function shift(index:number){
    if(!context || context.currentTime-lastSweep<.09)return;
    lastSweep=context.currentTime;
    voice(362,1630,.078,.2,0,true,.021);
    voice(189,82,.06,.23);
    const note=[392,440,523.25,587.33,659.25,330,294][index]??330;
    voice(note*2,note*1.985,.057,.176,.019);
  }
  function chime(rising:boolean){
    const notes=rising?[392,587.33,784]:[659.25,493.88,329.63];
    notes.forEach((hz,i)=>{
      voice(hz,hz,.074,1.66,i*.13,false,.018);
      voice(hz*2.006,hz*2,.018,1.21,i*.13,false,.012);
    });
  }
  button.addEventListener('click',()=>{
    muted=!muted;indicator();
    try{localStorage.setItem('tide-muted',muted?'yes':'no')}catch{}
    if(!muted)unlock();
    if(context)bus.gain.setTargetAtTime(muted?0:.48,context.currentTime,.008);
    if(!muted)latch();
  });
  return {tooth,latch,shift,chime};
}
