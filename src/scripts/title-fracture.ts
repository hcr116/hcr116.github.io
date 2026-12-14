// Keep the actual text and its metrics untouched. A damaged band borrows ink
// from elsewhere on the same line, with a separate thin line out of register.
export function titleFracture(title:HTMLElement,fast:boolean,reduced:boolean){
  const layer=(name:string)=>title.querySelector<HTMLElement>('.'+name)!;
  const ink=layer('ink'),slab=layer('slab'),cut=layer('cut'),echo=layer('echo'),tear=layer('tear');
  const prints=[...ink.children];
  function measure(){
    const box=title.getBoundingClientRect();
    return prints.flatMap(span=>{
      const text=span.firstChild!;
      return [...(text.textContent||'')].map((char,i)=>{
        const range=document.createRange();
        range.setStart(text,i);range.setEnd(text,i+1);
        const b=range.getBoundingClientRect();
        return {char,l:(b.left-box.left)*100/box.width,w:b.width*100/box.width};
      });
    });
  }
  let letters=measure();
  function fit(){letters=measure()}
  new ResizeObserver(fit).observe(ink);
  document.fonts.ready.then(fit);
  const rand=(a:number,b:number)=>a+(b-a)*Math.random();
  const pick=<T>(a:T[])=>a[Math.floor(Math.random()*a.length)];
  const crop=(left:number,top:number,width:number,height:number)=>
    'inset('+top+'% '+(100-left-width)+'% '+(100-top-height)+'% '+left+'%)';
  function clear(){
    for(const el of [ink,slab,cut,echo,tear])el.removeAttribute('style');
    title.classList.remove('fractured');
  }
  let next=fast?17.48:12.94, index=9, since=0, stage=-1;
  let frames:number[]=[], strike=0, repeat=false, recoil=false, hard=false;
  function damage(step:number){
    const a=letters[index];
    if(!a)return;
    const strong=hard&&step===1;
    const sign=step%2===0?-1:1;
    const height=strong?rand(22,36):rand(5,16);
    const top=strong?rand(28,40):rand(35,67);
    const left=a.l-rand(0,.7);
    const width=a.w*rand(.83,1.15);
    const dx=sign*rand(.42,1.32)*(strong?1.5:1);
    const dy=strong?pick([-6,5,8]):pick([-1,0,1]);
    const b=strong ? pick(letters.filter(v=>v!==a&&v.w>a.w*.72))||a : a;
    // Cut a rectangular hole only where the new piece will appear.
    const l=left+'%',r=(left+width)+'%',u=top+'%',d=(top+height)+'%';
    ink.style.clipPath='polygon(evenodd,0 0,100% 0,100% 100%,0 100%,0 0,'+
      l+' '+u+','+r+' '+u+','+r+' '+d+','+l+' '+d+','+l+' '+u+')';
    cut.style.clipPath=crop(b.l,top,width,height);
    cut.style.transform='translate('+(left-b.l+dx)+'%,'+dy+'%)';
    echo.style.clipPath=crop(left-2,top+height-2,width+3.5,rand(2,4));
    echo.style.transform='translateX('+(-dx*2.3)+'%)';
    tear.style.clipPath=crop(left-6,top-4,width+rand(5,16),rand(.75,2.3));
    tear.style.transform='translateX('+(dx*3.5)+'%)';
    // Short stepped inversion. The dark strokes inside the patch remain legible.
    const x=a.l+a.w*rand(.05,.5),y=pick([26,38,46,57]);
    const w=strong?rand(5.4,8.1):rand(2.2,5.1),h=strong?rand(16,24):rand(6,13);
    const corner=(i:number,j:number)=>(x+i*w)+'% '+(y+j*h)+'%';
    slab.style.clipPath='polygon('+[corner(0,0),corner(.72,0),corner(.72,.24),corner(1,.24),
      corner(1,.7),corner(.53,.7),corner(.53,1),corner(-.23,1),corner(-.23,.58),corner(0,.58)].join(',')+')';
    slab.style.transform='translateX('+(dx*.39)+'%)';
    title.classList.add('fractured');
  }
  return function tick(t:number,force=false){
    if(reduced)return;
    if(force||t>=next){
      if(force)recoil=false;
      const lead=force||strike++===0;
      index=lead?9:recoil?Math.min(10,index+pick([-1,0,1])):pick([9,9,9,10,10,8,5,6,4,2,1]);
      index=Math.max(0,index);
      hard=lead||(!recoil&&Math.random()<.57);
      repeat=!recoil&&(lead||Math.random()<.41);
      const hold=rand(.047,.078);
      frames=hard?[hold,hold+rand(.06,.096),hold+.127,hold+.17]:[hold,hold+rand(.035,.065)];
      stage=-1;since=t;next=Infinity;
    }
    if(!frames.length)return;
    const phase=frames.findIndex(end=>t-since<end);
    if(phase===stage)return;
    stage=phase;
    if(phase===-1){
      clear();frames=[];recoil=repeat;
      next=t+(repeat?rand(.074,.22):rand(1.32,3.62));
    }else damage(phase);
  };
}
