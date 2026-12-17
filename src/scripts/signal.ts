import {titleFracture} from './title-fracture';
import {pressButton} from './press-button';
import {makeTide} from './tide';
import {sceneClock} from './scene-clock';
const find=<T extends HTMLElement=HTMLElement>(sel:string)=>document.querySelector<T>(sel)!;
const scene=find('#signal'), word=find('#word'), terminal=find('.console'), sub=find('#sub'), code=find('#decode');
const button=find<HTMLButtonElement>('#start'), menu=find('nav'), footer=find('footer');
const links=[...menu.querySelectorAll('a')];
const rows=[...terminal.querySelectorAll('li')];
const source=rows.map(li=>li.lastChild!.textContent!);
const pct=find('aside strong'),strip=find('.strip');
const reduced=matchMedia('(prefers-reduced-motion:reduce)').matches;
const params = new URLSearchParams(location.search);
const resume = params.get('start') === 'menu' || (!params.has('start') && params.get('boot') === '0');
const fast = reduced || resume || params.get('start') === 'title';
const sea=find<HTMLCanvasElement>('#sea');
const draw=makeTide(sea,find<HTMLCanvasElement>('#foreground'));
const printPrompt=pressButton(button,reduced);
let promptAt=fast?17:15.25;
const clamp=(x:number)=>Math.max(0,Math.min(x,1));
const ease=(x:number)=>clamp(x)**2*(3-2*clamp(x));
const mix='▒░∴△◇≡×ルアクヌ0#λ=∷┘';
function cipher(text:string,ratio:number){
  return [...text].map((c,i)=>i<ratio*text.length || c===' '?c:mix[Math.floor(Math.random()*mix.length)]).join('');
}
let clock=fast?17:0, stamp=performance.now(),last=-1,burst=0,changedAt=0,selected=0;
let x=0,y=0,mx=0,my=0,mode='boot',waiting=false;
const cycle=sceneClock(scene,reduced,()=>{waiting=false});
const satellite=word.querySelector<SVGGElement>('.satellite')!;
const disturb=titleFracture(find('h1'),fast,reduced);
let focusIndex=-1,dialTarget=-1,sweepUntil=0;
function pointDial(i:number){
  if(i===dialTarget)return;
  if(i>=0)cycle.sound.shift(i);
  dialTarget=i;
  sweepUntil=clock+.85;
  waiting=false;
}
// Only the five main links have constellations. The start and replay
// controls also turn the dial, without selecting a menu entry.
[button,footer.querySelector('a')!].forEach((control,i)=>{
  const id=5+i;
  const enter=()=>pointDial(id);
  const leave=()=>{if(dialTarget===id)pointDial(focusIndex)};
  control.addEventListener('pointerenter',enter);
  control.addEventListener('focus',enter);
  control.addEventListener('pointerleave',leave);
  control.addEventListener('blur',leave);
});
function illuminate(i:number){
  if(i>=0 || dialTarget<5)pointDial(i);
  if(focusIndex===i)return;
  if(i<0 || mode==='menu')disturb.trigger(clock,'hover',i);
  focusIndex=i;
  waiting=false;
}
// Keep the current constellation across the gaps between menu entries.
menu.addEventListener('pointerleave',()=>illuminate(-1));
menu.addEventListener('focusout',event=>{
  if(!menu.contains(event.relatedTarget as Node|null))illuminate(-1);
});

function glitch(){
  if (reduced) return;
  burst=1;word.classList.remove('break');void word.offsetWidth;word.classList.add('break');
}
function frame(now:number) {
  clock+=Math.min(.13,Math.max(0,(now-stamp)/1000));stamp=now;
  const t=clock;
  const day=cycle.tick(t,t>=17);
  const pulse=disturb.tick(t,sea.width/innerWidth);
  const sweeping=!!pulse || day.fast || t<sweepUntil;
  if (t-last>=(reduced ? .4 : sweeping ? 1/60-.001 : 1/40) || last<0 || !waiting) {
    const follow=reduced?0:1-Math.exp(-1.38*Math.min(.1,t-last));
    last=t;x+=(mx-x)*follow;y+=(my-y)*follow;
    if(t<17){
      const loading=clamp((t-.37)/7.72);
      rows.forEach((row,i)=>{
        const a=(t-.52-i*.645);
        const noisy=a>=0 && (a<.17 || Math.sin(i*81+Math.floor(t*12))>.997);
        row.classList.toggle('written',a>=0);
        row.classList.toggle('noise',noisy);
        if(a>=0) row.lastChild!.textContent=noisy?cipher(source[i],clamp(a/.17)*.6):source[i];
      });
      pct.textContent=String(Math.floor(loading*100)).padStart(3,'0');
      strip.style.transform='scaleX('+loading+')';
      terminal.style.opacity=String(1-ease((t-7.99)/.78));
      if(t>=8.3 && t<11.55){
        const part=clamp((t-8.72)/2.4);
        code.textContent=cipher('HCR   /   COMBAT DESIGN   /   116',part);
        code.style.opacity=String(ease((t-8.3)/.55)*(1-ease((t-10.98)/.57)));
      }else code.textContent='';
      if(!reduced && t>8.25 && t<11.5 && now>changedAt){burst=1;changedAt=now+320+Math.random()*410}
      const formation=ease((t-11.3)/2.64);
      word.style.opacity=String(.072*ease(t/3)*(1-ease((t-7.1)/1.06))+formation);
      word.style.scale=String(.966+.034*formation);
      word.style.filter='blur('+((1-formation)*3).toFixed(2)+'px)';
      sub.style.opacity=String(ease((t-13.2)/1.3));
      if(t>=promptAt)button.hidden=false;
    }else if(mode==='boot'){
      terminal.hidden=true;code.textContent='';word.removeAttribute('style');word.style.opacity='1';sub.style.opacity='1';
      button.hidden=false;footer.hidden=false;mode='title';
      if(resume){
        selected=Math.max(0,links.findIndex(link=>link.pathname==='/'+params.get('focus')+'/'));
        start();
      }
    }
    if(!reduced || !waiting) {
      draw(reduced?0:t,ease((t-9)/7),x,y,burst,focusIndex,reduced,dialTarget,pulse,day.sky,day.dial,cycle.place);
      // The C traces one solar orbit, with the satellite at the top at noon.
      satellite.setAttribute('transform','rotate('+(day.dial*1.5+90)+')');
      sea.style.opacity=String(.075+.925*ease((t-9.3)/4.9));
      burst*=.69;if (burst<.07) burst=0;
      waiting=true;
    }
  }
  if(!button.hidden)printPrompt(t-promptAt);
  requestAnimationFrame(frame);
}
window.addEventListener('resize',()=>{waiting=false});
document.addEventListener('visibilitychange',()=>{stamp=performance.now()});
window.addEventListener('pointermove',e=>{
  if(!cycle.dragging){mx=e.clientX/innerWidth-.5;my=e.clientY/innerHeight-.5}
});
function select(i:number,focus=false){
  selected=(i+links.length)%links.length;
  links.forEach((a,n)=>a.classList.toggle('selected',n===selected));
  if (focus) {
    illuminate(selected);
    links[selected].focus({preventScroll:true});
  }
}
function start(){
  if (mode!=='title' && !(mode==='boot' && clock>=15.25))return;
  if(mode==='title')cycle.sound.latch();
  pointDial(-1);
  clock=Math.max(clock,17);mode='menu';button.hidden=true;menu.hidden=false;footer.hidden=false;
  terminal.hidden=true;word.style.filter='';select(selected);disturb.trigger(clock,'confirm',-1);
}
scene.addEventListener('click',event=>{
  if(!(event.target as Element).closest('a,#time-panel,#time-arc'))start();
});
for (const link of links) {
  const highlight=()=>{
    if(mode!=='menu')return;
    const i=links.indexOf(link);
    select(i);illuminate(i);
  };
  link.addEventListener('pointerenter',highlight);
  link.addEventListener('focus',highlight);
  link.addEventListener('pointermove',()=>{
    if(links[focusIndex]!==link)highlight();
  });
  link.addEventListener('click',event=>{
    if (link.hash!=='#signal' && (event.ctrlKey || event.metaKey || event.shiftKey)) return;
    event.preventDefault();
    if(mode!=='menu')return;
    mode='locked';link.classList.add('confirmed');
    cycle.sound.latch();
    disturb.trigger(clock,'confirm',links.indexOf(link));
    if (link.hash==='#signal') {
      glitch();
      const label=link.querySelector('span')!;
      let i=0;
      const timer=setInterval(()=>{
        label.textContent=i<7?cipher('阿比斯',0):'失联';
        if(++i===14){
          clearInterval(timer);link.remove();links.splice(links.indexOf(link),1);mode='menu';select(links.length-1,true);
        }
      },reduced?1:65);
      return;
    }
    setTimeout(()=>scene.classList.add('leaving'),reduced?0:115);
    setTimeout(()=>location.assign(link.href),reduced?0:420);
  });
}
window.addEventListener('pageshow',e=>{
  if(e.persisted){illuminate(-1);mode='menu';scene.classList.remove('leaving');links.forEach(a=>a.classList.remove('confirmed'))}
});
window.addEventListener('keydown',e=>{
  if((e.target as Element)?.closest?.('#time-panel')){
    if(e.key==='Escape')(document.activeElement as HTMLElement)?.blur();
    return;
  }
  if(e.repeat || e.metaKey || e.altKey || e.ctrlKey || ['Tab','Shift','Control','Alt','Meta'].includes(e.key))return;
  if(document.activeElement?.closest('footer') && e.key==='Enter')return;
  if(mode==='title' || mode==='boot'){
    if(e.key.startsWith('F') && e.key.length>1)return;
    e.preventDefault();start();return;
  }
  if(mode!=='menu')return;
  if(e.key==='Escape'){mode='title';illuminate(-1);menu.hidden=true;promptAt=clock;button.hidden=false;return}
  if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){
    e.preventDefault();select(selected+(['ArrowLeft','ArrowUp'].includes(e.key)?-1:1),true)
  }
  if(['Enter',' '].includes(e.key)){e.preventDefault();links[selected].click()}
});
requestAnimationFrame(frame);
