import {daylight,teeth,wrap,mix} from './daylight';
import {escapement} from './escapement';
import {stepAt} from './star-dial';

export function sceneClock(scene:HTMLElement,reduced:boolean,invalidate:()=>void){
  const hour=scene.querySelector<HTMLElement>('#hour')!;
  const flow=scene.querySelector<HTMLButtonElement>('#flow')!;
  const arc=scene.querySelector<SVGSVGElement>('#time-arc')!;
  const sound=escapement(scene.querySelector<HTMLButtonElement>('#sound')!);
  const stops=scene.querySelectorAll<SVGStopElement>('#moonlight stop');
  const inkStops=scene.querySelectorAll<SVGStopElement>('#day-ink stop');
  const edge=scene.querySelector('#terminator rect')!;
  const foil=scene.querySelector('#solar-foil')!,brush=scene.querySelector('#sun-brush')!;
  const preset=new URLSearchParams(location.search).get('time')?.match(/^([01]\d|2[0-3]):([0-5]\d)$/);
  let pos=preset?Number(preset[1])*10+Math.floor(Number(preset[2])/6):40;
  let elapsed=0,active=false,paused=reduced || !!preset,drag=-1;
  let lastTime=0,prev=0,fine=0,beat=false,lastPosition=NaN;
  let sky=daylight(pos);
  const pad=(n:number)=>String(n).padStart(2,'0');
  function readout(){
    const n=wrap(pos),text=pad(Math.floor(n/10))+':'+pad(n%10*6);
    hour.textContent=text;
    hour.setAttribute('aria-valuenow',String(n));hour.setAttribute('aria-valuetext',text);
    flow.classList.toggle('paused',paused);
    flow.title=paused?'继续走时':'暂停时间';flow.setAttribute('aria-label',flow.title);
  }
  function title(){
    const {time,sunX,sun,light,amber,noon}=sky;
    const ratio=Math.max(0,Math.min(1,(time-55)/3,(184-time)/3));
    scene.classList.toggle('sunlit',ratio>0);
    const cast=ratio*(.5-sunX)*18;
    scene.style.setProperty('--cast',cast.toFixed(2)+'px');
    const night=['fff9e7','f7f5ee','e0e3e7','9eaab9'],gold=['fff6dc','ffe3b1','ffc487','be8476'];
    const bronze=['3e2c38','281f30','251f33','664649'],blue=['314961','172941','112339','47637a'];
    stops.forEach((el,i)=>el.setAttribute('stop-color',mix(night[i],gold[i],light)));
    inkStops.forEach((el,i)=>el.setAttribute('stop-color',mix(bronze[i],blue[i],noon)));
    // At the two crossings each stroke switches polarity under a moving glint.
    const sweep=ratio>0 && ratio<1;
    edge.setAttribute('width',String(ratio*904));
    foil.setAttribute('gradientTransform','translate('+(sweep?ratio*904:(sunX-.17)*1360-12)+' 0)');
    brush.setAttribute('opacity',String(sweep ? .94 : sun*(.38+.48*amber)));
    scene.classList.toggle('warm-horizon',time>=51 && time<=191);
  }
  function step(n:number,manual:boolean){
    if(n===pos)return;
    pos=n;readout();invalidate();
    sound.tooth(pos,manual);
    if(!manual && (wrap(pos)===60 || wrap(pos)===180))sound.chime(wrap(pos)===60);
  }
  function adjust(n:number){
    beat=false;elapsed=0;step(n,true);
  }
  function toggle(){
    if(drag>=0)return;
    paused=!paused;elapsed=0;beat=false;
    readout();sound.latch();invalidate();
  }
  flow.addEventListener('click',toggle);
  scene.querySelector('#time-panel')!.addEventListener('click',e=>{
    if((e as MouseEvent).detail>0)(e.target as Element).closest('button')?.blur();
  });
  hour.addEventListener('keydown',e=>{
    const jumps:Record<string,number>={ArrowRight:1,ArrowUp:1,ArrowDown:-1,ArrowLeft:-1,PageUp:10,PageDown:-10,Home:-wrap(pos),End:239-wrap(pos)};
    if(e.key in jumps){e.preventDefault();adjust(pos+jumps[e.key])}
    if(e.key===' ' || e.key==='Enter'){e.preventDefault();if(!e.repeat)toggle()}
  });
  const ring=arc.querySelector('path')!;
  for(const el of [hour,ring] as Element[]){
    let cx=0,cy=0;
    function value(e:PointerEvent){
      return el===hour?e.clientX:Math.atan2(e.clientY-cy,e.clientX-cx);
    }
    function begin(e:PointerEvent){
      if(!active || drag>=0 || !e.isPrimary || e.button!==0)return;
      e.preventDefault();el.setPointerCapture(e.pointerId);drag=e.pointerId;
      const box=arc.getBoundingClientRect();
      cx=box.left+box.width/2;cy=box.top+box.height/2;
      prev=value(e);fine=pos;beat=false;elapsed=0;
      scene.classList.add('adjusting');sound.latch();invalidate();
    }
    function move(e:PointerEvent){
      if(drag!==e.pointerId)return;
      if(el===ring && Math.hypot(e.clientX-cx,e.clientY-cy)<30)return;
      const next=value(e),d=next-prev;
      fine+=el===hour?d/Math.min(4,innerWidth/160):Math.atan2(Math.sin(d),Math.cos(d))*teeth/(2*Math.PI);
      prev=next;adjust(Math.round(fine));
    }
    function release(e:PointerEvent){
      if(drag!==e.pointerId)return;
      drag=-1;elapsed=0;scene.classList.remove('adjusting');sound.latch();invalidate();
    }
    el.addEventListener('pointerdown',begin as EventListener);
    el.addEventListener('pointermove',move as EventListener);
    for(const type of ['pointerup','pointercancel','lostpointercapture'])el.addEventListener(type,release as EventListener);
    el.addEventListener('wheel',((e:WheelEvent)=>{
      if(!active || drag>=0 || e.ctrlKey || !e.deltaY)return;
      e.preventDefault();adjust(pos-Math.sign(e.deltaY)*(e.shiftKey?10:1));
    }) as EventListener,{passive:false});
  }
  readout();
  return {
    sound,
    get dragging(){return drag>=0},
    tick(t:number,enabled:boolean){
      if(enabled && !active){active=true;lastTime=t}
      if(active && !paused && drag<0){
        elapsed+=Math.max(0,t-lastTime);
        if(elapsed>=1){
          const count=Math.floor(elapsed);elapsed-=count;beat=true;
          step(pos+count,false);
        }
      }
      lastTime=t;
      const moving=beat && !reduced;
      const dial=pos-(moving?1-stepAt(elapsed):0);
      const u=Math.min(1,elapsed/.92);
      const position=pos-(moving?1-u*u*(3-2*u):0);
      if(position!==lastPosition){
        const dark=sky.light===0 && Number.isFinite(lastPosition);
        lastPosition=position;sky=daylight(position);
        if(!dark || sky.light>0)title();
        if(reduced)invalidate();
      }
      return {sky,dial,fast:drag>=0 || (moving && elapsed<.19)};
    },
    place(cx:number,cy:number,radius:number,interactive:boolean){
      if(!active || drag>=0)return;
      arc.toggleAttribute('hidden',!interactive);
      if(!interactive)return;
      arc.style.left=cx+'px';arc.style.top=cy+'px';
      arc.style.width=arc.style.height=radius*2.08+'px';
    }
  };
}
