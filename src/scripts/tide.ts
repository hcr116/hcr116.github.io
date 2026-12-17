import {starDial} from './star-dial';
import {coastline} from './coast';
import {daylight,makeClouds,sunshine} from './daylight';
import type {Pulse} from './title-fracture';
import {constellations} from './sky-focus';
// An offline, seeded sky. Compute the dust band just once, then refract the
// current sky in shallow strips so the reflected light follows its source.
const clamp=(v:number)=>Math.max(0,Math.min(1,v));
const smooth=(v:number)=>clamp(v)**2*(3-2*clamp(v));
const tau=Math.PI*2;
// Soft ends confine the stepped displacement to the same row as the cut.
function weight(p:Pulse,x:number,y:number){
  const dy=Math.abs(y-p.y)/p.height;
  if(dy>1)return 0;
  return smooth(1-Math.abs(x-p.x)/p.width)*smooth(1-dy);
}
export function makeTide(canvas:HTMLCanvasElement,foreground:HTMLCanvasElement) {
  const dial=starDial();
  const front=foreground.getContext('2d')!;
  const g=canvas.getContext('2d',{alpha:false})!;
  const sky=document.createElement('canvas'), s=sky.getContext('2d')!;
  const dust=document.createElement('canvas'), d=dust.getContext('2d')!;
  let seed=116;
  const r=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const noise=Float32Array.from({length:65536},r);
  const lerp=(a:number,b:number,f:number)=>a+(b-a)*f;
  function sample(x:number,y:number) {
    const i=Math.floor(x),j=Math.floor(y);
    const k=(x:number,y:number)=>noise[(x&255)+((y&255)<<8)];
    const fx=smooth(x-i),fy=smooth(y-j);
    return lerp(lerp(k(i,j),k(i+1,j),fx),lerp(k(i,j+1),k(i+1,j+1),fx),fy);
  }
  dust.width=640;dust.height=320;
  const cloud=d.createImageData(640,320);
  for(let i=0;i<640*320;i++) {
    const x=i%640,y=Math.floor(i/640);
    let v=0;
    for(let j=1;j<=64;j*=2) v+=(sample(j*x/100,j*y/49)-.47)/Math.pow(j,.56);
    const band=Math.exp(-(((y-224+.32*x+v*72)/82)**2));
    cloud.data.set([163,180,203,Math.min(60,Math.max(0,(v+.48)*band*37))],i*4);
  }
  d.putImageData(cloud,0,0);
  let clouds:HTMLCanvasElement|undefined;
  const stars=Array.from({length:1320},()=>({x:r(),y:r(),z:r()**3,k:r()*tau,p:r(),sx:0,sy:0}));
  const skyMap=constellations(stars);
  const waves=Array.from({length:1500},()=>({x:(r()+r()-1),y:r(),k:r()*tau,w:r()}));
  // Keep the existing star atlas, sea and signal glitches on their original seed.
  let skySeed=731;
  const random=()=>((skySeed=Math.imul(skySeed,1664525)+1013904223)>>>0)/4294967296;
  // Resolve the distant dust into many smaller pinpoints. Cache them with
  // the cloud so the faintest stars never crawl independently of the band.
  d.fillStyle='#c9dcff';
  for(let i=0;i<5200;i++){
    const x=random()*640,y=random()*320;
    const density=cloud.data[(Math.floor(y)*640+Math.floor(x))*4+3]/60;
    if(density<.08)continue;
    d.globalAlpha=density*(.09+.37*random()**3);
    const size=.35+.52*random();
    d.fillRect(x,y,size,size);
  }
  const lens=document.createElement('canvas');
  lens.width=lens.height=96;
  const l=lens.getContext('2d')!;
  const disc=l.createRadialGradient(48,48,0,48,48,48);
  disc.addColorStop(0,'#fff9e9');
  disc.addColorStop(.18,'#f5f4e8d2');
  disc.addColorStop(.34,'#dce6ff6b');
  disc.addColorStop(.56,'#aecfff20');
  disc.addColorStop(1,'#809fff00');
  l.fillStyle=disc;l.fillRect(0,0,96,96);
  const near=Array.from({length:42},(_,i)=>({
    x:(i*.618034+.076)%1,y:random(),phase:random(),size:random(),light:random()
  }));
  // These few soft points are physically in front of the HTML name. Avoid
  // putting them on the interaction plane or reflecting them in the water.
  const close=Array.from({length:24},(_,i)=>({
    x:(i*.381966+.18)%1,y:(i*.618034*.77+.17)%1,
    phase:random(),size:random(),light:random()
  }));
  let w=0,h=0,line=0,px=1;
  let coast:ReturnType<typeof coastline>;
  function resize(){
    px=Math.min(devicePixelRatio,1.6,2050/innerWidth);
    w=canvas.width=sky.width=Math.round(innerWidth*px);
    h=canvas.height=Math.round(innerHeight*px);
    line=sky.height=Math.round(h*.559);
    foreground.width=w;foreground.height=h;
    coast=coastline(w,h,line,sample);
    skyMap.arrange(w,h);
  }
  resize();window.addEventListener('resize',resize);
  const glow=(c:CanvasRenderingContext2D,x:number,y:number,radius:number,alpha:number,squash=1)=>{
    c.save();c.translate(x,y);c.scale(1,squash);
    const gr=c.createRadialGradient(0,0,0,0,0,radius);
    gr.addColorStop(0,'rgba(255,248,227,'+alpha+')');
    gr.addColorStop(.17,'rgba(224,227,233,'+alpha*.48+')');
    gr.addColorStop(.48,'rgba(175,196,225,'+alpha*.14+')');
    gr.addColorStop(1,'rgba(136,162,206,0)');
    c.fillStyle=gr;c.fillRect(-radius,-radius,2*radius,2*radius);c.restore();
  };
  let lastTime=0,dialFade=1;
  return (time:number, reveal:number, mx:number,my:number, burst:number, target=-1, still=false, bearing=-1,
    pulse?:Pulse,day=daylight(40),position=40,place?:(x:number,y:number,r:number,interactive:boolean)=>void)=>{
    const dt=Math.min(.1,Math.max(0,time-lastTime));
    lastTime=time;
    const t=time,cx=w*.5+mx*5*px;
    const {tones,light:daylightAmount,sun,sunX,ink}=day;
    const night=1-daylightAmount;
    const reflectionX=lerp(cx,sunX*w,sun);
    const bg=s.createLinearGradient(0,0,0,line);
    bg.addColorStop(0,tones[0]);bg.addColorStop(.55,tones[1]);
    bg.addColorStop(.91,tones[2]);bg.addColorStop(1,tones[3]);
    s.fillStyle=bg;s.fillRect(0,0,w,line);
    // The same slow camera drift drives all layers. Parallax grows with
    // inverse distance, while the constellation stars stay in the middle.
    const unit=Math.max(.58,Math.min(1.5,Math.min(w/1280,h/720)/px))*px;
    const panX=still?0:(mx*49+Math.sin(t*.119)*10)*unit;
    const panY=still?0:(my*32+Math.sin(t*.086)*6)*unit;
    if(daylightAmount>0)sunshine(s,w,line,day,clouds??=makeClouds(sample),t);
    s.globalAlpha=night;
    s.drawImage(dust,-w*.04+panX*.048,-line*.04+panY*.048,w*1.08,line*1.08);
    const push=.045*reveal+.033*Math.sin((t-17)*.082);
    for(const a of stars) {
      const z=a.z,scale=1/(1-z*push);
      const parallax=.075+.59*z*z;
      const home=w*(.5+(a.x-.5)*scale)+panX*parallax;
      const y=line*(.74+(a.y-.74)*scale)+panY*parallax;
      const hit=pulse?weight(pulse,home,y):0;
      const light=pulse?hit*pulse.light:0;
      const x=pulse && hit?home+hit*(pulse.dx*(1.9+z*1.6)+(pulse.x-home)*pulse.gather*.58):home;
      const blink=.68+.29*Math.sin(t*(.47+a.p)+a.k);
      const sz=Math.max(.78,(.48+z*1.36)*px);
      if(light>.04){
        s.globalAlpha=Math.min(.76,light*1.25);
        s.fillStyle='#e7f0ff';
        s.fillRect(home,y,x-home,Math.max(.7,.68*px));
        glow(s,x,y,unit*(6+light*12),.78);
      }
      s.globalAlpha=Math.min(1,blink*(.29+.7*z)*(.82+burst*.18)*night+light*1.6);
      s.fillStyle=a.p>.74?'#ffeacb':'#ddeaff';
      if(z>.915 && a.p>.35)glow(s,x,y,unit*(6+a.p*15),.8);
      if(z>.98 && a.p>.56)glow(s,x,y,unit*32,.43);
      a.sx=x+sz*.5;a.sy=y+sz*.5;
      s.fillRect(x,y,sz+light*unit*1.7,sz+light*unit*.8);
    }
    s.globalAlpha=1;
    const radius=Math.min(w*.435,h*.408)*(1.026-.026*reveal);
    // On portrait screens raise the centre instead of flattening the dial.
    const lift=Math.min(radius*.54,Math.max(0,.238*h-.61*radius));
    const dialX=w*.5+mx*13*unit,dialY=line-lift+my*5*unit;
    // Never paint the dial and the constellation together, including reflections.
    if(still)dialFade=target>=0?0:1;
    else if(target>=0)dialFade=Math.max(0,dialFade-dt/.09);
    else if(!skyMap.lit)dialFade=Math.min(1,dialFade+dt/.36);
    place?.(dialX/px,dialY/px,radius/px,target<0 && dialFade>.4);
    const bearingAngle=dial(s,dialX,dialY,radius,bearing,dt,still,mx,my,position,ink,smooth(dialFade));

    // A very slow perspective pass. Each near point fades at both depth
    // boundaries, then recycles invisibly. Leave the lettering in focus.
    for(const a of near){
      const travel=(a.phase+t/102)%1;
      const depth=1/(1.29-travel*.65);
      let x=w*(.5+(a.x-.5)*depth)+panX*depth;
      const y=line*(.74+(a.y-.74)*depth)+panY*depth;
      if(pulse)x+=weight(pulse,x,y)*pulse.dx*2.2;
      const fade=smooth(travel/.14)*smooth((1-travel)/.2);
      const behindTitle=smooth((y/h-.255)/.095)*(1-smooth((Math.abs(x/w-.5)-.23)/.13));
      const light=(.2+.4*a.light)*(.82+.18*Math.sin(t*.47+a.phase*tau));
      const size=(3.6+11*a.size**2)*depth*depth*unit;
      s.globalAlpha=fade*light*(1-.92*behindTitle)*smooth((line-y)/(.16*line))*(.16+.84*night);
      s.drawImage(lens,x-size,y-size,size*2,size*2);
    }
    s.globalAlpha=1;
    if(dialFade===0 || still)skyMap.paint(s,target,t,dt,px,still);
    glow(s,cx,line,w*.45,.38*night,.16);
    glow(s,cx,line,w*.235,.72*night,.052);
    glow(s,cx,line,px*64,.98*night,.22);
    const camera=Math.min(w/1280,h/720);
    const shiftX=still?0:(mx*55+Math.sin(t*.16)*6)*camera;
    const shiftY=still?0:(my*29+Math.sin(t*.12)*3)*camera;
    coast.mountains(s,shiftX,shiftY,day);
    g.drawImage(sky,0,0);
    g.fillStyle=tones[4];g.fillRect(0,line,w,h-line);
    g.globalAlpha=.5+.28*daylightAmount;
    for(let y=0;y<h-line;) {
      const depth=y/(h-line),step=Math.max(1,Math.ceil(depth*4*px));
      const f=Math.sin(18*Math.sqrt(y+1)+t*1.4)+Math.sin(y*.27-t*.87);
      const spread=(.8+depth*26)*px;
      const dx=f*spread;
      const sy=Math.max(0,Math.min(line-2,line-2-y*(1.13+.09*f)));
      g.drawImage(sky,0,sy,w,2,dx-2*spread,line+y,w+4*spread,step);
      y+=step;
    }
    const shade=g.createLinearGradient(0,line,0,h);
    shade.addColorStop(0,tones[4]+'43');shade.addColorStop(.43,tones[4]+'df');
    shade.addColorStop(.82,tones[4]+'f4');shade.addColorStop(1,'#030509');
    g.globalAlpha=1;g.fillStyle=shade;g.fillRect(0,line,w,h-line);
    for(const a of waves) {
      const depth=a.y*a.y,y=line+depth*(h-line);
      const x=reflectionX+a.x*w*(.12+depth*.8)+Math.sin(t*.4+a.k)*6*px;
      const light=Math.exp(-Math.abs(x-reflectionX)/(w*(.023+depth*.115)));
      g.globalAlpha=(.025+(.4+.55*sun)*light)*(1-depth)**1.9*(.52+.47*Math.sin(a.k+t*(.7+a.w)));
      g.fillStyle='#faf0d9';g.fillRect(x,y,(.9+depth*9)*px*(.4+a.w),(.45+depth)*px);
    }
    g.globalAlpha=1;
    glow(g,reflectionX,line,.38*w,.69,.008);glow(g,reflectionX,line,90*px,.72,.08);
    const horizon=g.createLinearGradient(0,0,w,0);
    horizon.addColorStop(0,'#cce0f213');horizon.addColorStop(.5,'#faf6ec88');horizon.addColorStop(1,'#cce0f213');
    g.fillStyle=horizon;g.fillRect(0,line,w,1);
    g.fillStyle='#fffbe9';g.save();g.translate(reflectionX,line);g.rotate(Math.PI/4);g.fillRect(-2*px,-2*px,4*px,4*px);g.restore();
    coast.banks(g,shiftX,shiftY,day);
    front.clearRect(0,0,w,h);
    if(reveal>0){
      for(const a of close){
        const travel=(a.phase+t/89)%1;
        const depth=1/(1.32-.72*travel);
        let x=w*(.5+(a.x-.5)*depth)+panX*1.75*depth;
        const y=h*(.43+(a.y-.43)*depth)+panY*1.75*depth;
        if(pulse)x+=weight(pulse,x,y)*pulse.dx*3.1;
        const fade=smooth(travel/.18)*smooth((1-travel)/.24);
        const centre=1-smooth((Math.abs(x/w-.5)-.24)/.15);
        const mask=1-centre*smooth((y/h-.55)/.13);
        const size=(5+20*a.size**2)*unit*depth;
        front.globalAlpha=reveal*fade*mask*(.2+.29*a.light)*(.81+.19*Math.sin(t*.61+a.phase*tau))*(.32+.68*night);
        front.drawImage(lens,x-size,y-size,size*2,size*2);
        if(a.size<.5)glow(front,x,y,unit*2.4,.96);
      }
    }
    front.globalAlpha=reveal;
    if(reveal>0)coast.wings(front,shiftX,shiftY,day);
    front.globalAlpha=1;
    pulse?.paint(front);
    if(burst>0) {
      for(let k=0;k<11;k++){
        const y=r()*line,hh=Math.max(1,r()**3*15*px);
        g.drawImage(sky,0,y,w,hh,(r()-.5)*burst*54*px,y,w,hh);
      }
    }
    return bearingAngle;
  };
}
