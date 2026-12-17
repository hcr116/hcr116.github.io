// One pulse drives the SVG cuts, the actual sky positions and the light in
// front of the lettering. Coordinates are in the foreground canvas's pixels.
export type Pulse={
  x:number; y:number; width:number; height:number; dx:number;
  light:number; gather:number;
  paint:(ctx:CanvasRenderingContext2D)=>void;
};
type Kind='idle'|'hover'|'confirm';
const clamp=(v:number)=>Math.min(1,Math.max(0,v));
const ease=(v:number)=>clamp(v)**2*(3-2*clamp(v));
const rand=(a:number,b:number)=>a+(b-a)*Math.random();
const pick=<T>(a:T[])=>a[Math.floor(Math.random()*a.length)];
const menuLetters=[0,2,5,9,11];

export function titleFracture(title:HTMLElement,fast:boolean,reduced:boolean){
  const layer=(name:string)=>title.querySelector<HTMLElement>('.'+name)!;
  const ink=layer('ink'),slab=layer('slab'),cut=layer('cut'),echo=layer('echo'),tear=layer('tear');
  const edges=title.dataset.edges!.split(',').map(Number);
  const view=ink.querySelector('svg')!.viewBox.baseVal;
  const letters=Array.from(ink.querySelectorAll('#signature-letters path'),(glyph,i)=>({
    left:edges[i],width:edges[i+1]-edges[i],path:new Path2D(glyph.getAttribute('d')!)
  }));
  const probe=document.createElement('canvas').getContext('2d')!;
  const crop=(l:number,t:number,w:number,h:number)=>
    'inset('+t+'% '+(100-l-w)+'% '+(100-t-h)+'% '+l+'%)';
  function clear(){
    for(const el of [ink,slab,cut,echo,tear])el.removeAttribute('style');
    title.classList.remove('fractured');
  }

  // Sample inside the actual damaged strokes, excluding counters and gaps.
  function fragments(index:number,centre:number,thickness:number,count:number){
    const a=letters[index],points=[];
    for(let i=0;i<count*14 && points.length<count;i++){
      const x=rand(0,a.width),y=centre+rand(-.5,.5)*thickness;
      if(!probe.isPointInPath(a.path,x,y+view.y,'evenodd'))continue;
      points.push({x:x+a.left,y,drift:rand(-1,1),rise:rand(-1,1),
        size:rand(.8,2.5),lag:rand(0,.14),phase:rand(0,6.28)});
    }
    return points;
  }

  let next=fast?17.56:12.94,first=true;
  function create(t:number,index:number,kind:Kind,lead=0){
    const confirm=kind==='confirm',hover=kind==='hover';
    const hard=confirm || (!hover && (first||Math.random()<.57));
    const power=confirm ? 1.45 : hover ? .56 : hard ? 1 : .7;
    const a=letters[index];
    const centre=rand(69,93),thickness=hard?35:19;
    const points=fragments(index,centre,thickness,confirm?82:hover?18:41);
    // Land on the nearest stroke, even when the centre of the glyph is hollow.
    const mid=a.left+a.width*.5;
    const distance=(p:{x:number;y:number})=>(p.x-mid)**2+(p.y-centre)**2;
    const anchor=points.length ? points.reduce((a,b)=>distance(a)<distance(b)?a:b) : {x:mid,y:centre};
    const sign=Math.random()<.5?-1:1;
    const sequence=hover?[.047,.112]:hard?[.05,.126,.17,.218]:[.055,.126];
    const tail=confirm ? .32:hover ? .31:.51;
    const start=t+lead;
    const l=a.left*100/view.width,w=a.width*100/view.width;
    const middle=centre*100/view.height;
    let stage=-1,dx=0;
    function damage(step:number){
      const peak=hard && step===1;
      const h=peak?22:rand(6,12);
      const top=middle-h/2+rand(-2,2);
      const b=peak?pick(letters.filter(v=>v!==a&&v.width>a.width*.7)):a;
      dx=sign*(step%2?1:-1)*power*(peak?1.8:step>1 ? .57:.95);
      const source=b.left*100/view.width;
      const left=l+'%',right=l+w+'%',up=top+'%',down=top+h+'%';
      ink.style.clipPath='polygon(evenodd,0 0,100% 0,100% 100%,0 100%,0 0,'+
        left+' '+up+','+right+' '+up+','+right+' '+down+','+left+' '+down+','+left+' '+up+')';
      cut.style.clipPath=crop(source,top,w,h);
      cut.style.transform='translate('+(l-source+dx)+'%,'+(peak?sign*5:0)+'%)';
      echo.style.clipPath=crop(l-2,top+h-2,w+4,2.5);
      echo.style.transform='translateX('+(-dx*2.2)+'%)';
      tear.style.clipPath=crop(l-6,top-2,w+13,1.25);
      tear.style.transform='translateX('+(dx*3.4)+'%)';
      // One short stepped inversion follows the same strip as the particles.
      const x=l+w*rand(.15,.48),y=top+rand(-2,2);
      const width=Math.min(w,peak?7:3.2),height=peak?18:9;
      const corner=(i:number,j:number)=>(x+i*width)+'% '+(y+j*height)+'%';
      slab.style.clipPath='polygon('+[corner(0,0),corner(.72,0),corner(.72,.24),corner(1,.24),
        corner(1,.7),corner(.53,.7),corner(.53,1),corner(-.23,1),corner(-.23,.58),corner(0,.58)].join(',')+')';
      slab.style.transform='translateX('+(dx*.39)+'%)';
      title.classList.add('fractured');
    }

    return (now:number,ratio:number):Pulse|undefined=>{
      const age=now-start;
      const phase=sequence.findIndex(end=>age<end);
      if(age>=tail){
        if(stage>=0)clear();
        return;
      }
      const rect=title.getBoundingClientRect();
      const scale=rect.width*ratio/view.width;
      const ox=rect.left*ratio,oy=rect.top*ratio;
      const x=ox+anchor.x*scale,y=oy+anchor.y*scale;
      if(age>=0 && phase!==stage){
        stage=phase;
        if(phase<0){clear();dx=0}
        else damage(phase);
      }
      const progress=clamp(age/tail);
      const light=age<0?0:power*(1-ease((progress-.23)/.77));
      // A single low glint passes through the glyph just before an idle strike.
      const passing=lead?clamp(1+age/lead):1;
      const flash=age<0?ease(passing):1-ease(age/.17);
      const gather=confirm?ease(progress*2)*(1-ease((progress-.55)/.45)):0;
      return {
        x,y,width:scale*(confirm?235:hover?112:170),
        height:scale*(hard?37:25),dx:dx*.01*rect.width*ratio,light,gather,
        paint(c){
          c.save();
          c.translate(ox,oy);c.scale(scale,scale);
          const starX=anchor.x-sign*(1-passing)*134;
          const starY=anchor.y+(1-passing)*25;
          if(flash>0){
            const radius=hover?14:confirm?38:25;
            const glow=c.createRadialGradient(starX,starY,0,starX,starY,radius);
            glow.addColorStop(0,'#fffce6');glow.addColorStop(.15,'#ffeac092');
            glow.addColorStop(.46,'#c3dcff40');glow.addColorStop(1,'#adcfff00');
            c.globalAlpha=flash*(hover ? .57:.95);
            c.fillStyle=glow;
            c.fillRect(starX-radius,starY-radius,radius*2,radius*2);
            c.translate(starX,starY);
            c.fillStyle='#fffce9';
            const ray=2+flash*power*7;
            c.beginPath();c.moveTo(-ray*2,0);c.lineTo(-1,-1);c.lineTo(0,-ray);
            c.lineTo(1,-1);c.lineTo(ray*2,0);c.lineTo(1,1);c.lineTo(0,ray);c.lineTo(-1,1);c.fill();
            c.translate(-starX,-starY);
          }
          if(age>=0){
            for(const p of points){
              const u=clamp((progress-p.lag)/(1-p.lag));
              if(u===0 || u===1)continue;
              const spread=ease(u*5)*(1-ease((u-.22)/.78));
              const run=spread*power;
              const px=p.x+(p.drift*91+sign*20)*run;
              const py=p.y+(p.rise*28+Math.sin(p.phase+u*5)*6)*run;
              const size=p.size*(hover ? .78:1);
              c.globalAlpha=(.66+.32*Math.sin(p.phase+u*12))*(1-ease((u-.62)/.38));
              c.fillStyle=p.drift>.3?'#ffefcf':'#e1edff';
              c.fillRect(px,py,size*(1+spread*(u<.3?2.7:.24)),size*.78);
            }
          }
          c.restore();
        }
      };
    };
  }
  let current:ReturnType<typeof create>|undefined;
  let lockedUntil=0,pending=-1;
  function trigger(t:number,kind:'hover'|'confirm',selection:number){
    if(reduced)return;
    // Keep only the latest hover during a sweep. Leaving or confirming cancels it.
    pending=-1;
    if(kind==='hover'){
      if(selection<0)return;
      if(t<lockedUntil){pending=selection;return}
    }
    clear();
    lockedUntil=t+(kind==='hover' ? .13 : .32);
    current=create(t,menuLetters[selection]??9,kind);
    next=t+rand(1.9,3.1);
  }
  return {
    trigger,
    tick(t:number,ratio:number){
      if(reduced)return;
      if(pending>=0 && t>=lockedUntil)trigger(t,'hover',pending);
      if(t>=next-.42){
        clear();
        current=create(t,first?9:pick([0,1,2,4,5,6,7,8,9,9,10,11]),'idle',.42);
        first=false;
        next=t+rand(2.18,3.78);
      }
      const pulse=current?.(t,ratio);
      if(!pulse)current=undefined;
      return pulse;
    }
  };
}
