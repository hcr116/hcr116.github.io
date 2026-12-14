import {constellations} from './sky-focus';
// An offline, seeded sky. Compute the dust band just once, then refract the
// current sky in shallow strips so the reflected light follows its source.
const clamp=(v:number)=>Math.max(0,Math.min(1,v));
const smooth=(v:number)=>clamp(v)**2*(3-2*clamp(v));
const tau=Math.PI*2;
export function makeTide(canvas:HTMLCanvasElement) {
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
  const stars=Array.from({length:1320},()=>({x:r(),y:r(),z:r()**3,k:r()*tau,p:r(),sx:0,sy:0}));
  const skyMap=constellations(stars);
  const waves=Array.from({length:1500},()=>({x:(r()+r()-1),y:r(),k:r()*tau,w:r()}));
  let w=0,h=0,line=0,px=1;
  function resize(){
    px=Math.min(devicePixelRatio,1.6,2050/innerWidth);
    w=canvas.width=sky.width=Math.round(innerWidth*px);
    h=canvas.height=Math.round(innerHeight*px);
    line=sky.height=Math.round(h*.559);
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
  let lastTime=0;
  return (time:number, reveal:number, mx:number,my:number, burst:number, target=-1, still=false)=>{
    const dt=Math.min(.1,Math.max(0,time-lastTime));
    lastTime=time;
    const t=time,cx=w*.5+mx*5*px;
    const bg=s.createLinearGradient(0,0,0,line);
    bg.addColorStop(0,'#04060c');bg.addColorStop(.55,'#0a0e17');
    bg.addColorStop(.91,'#151b27');bg.addColorStop(1,'#3b4351');
    s.fillStyle=bg;s.fillRect(0,0,w,line);
    s.drawImage(dust,-w*.04+mx*3,-line*.04+my*3,w*1.08,line*1.08);
    const radius=Math.min(w*.36,h*.42)*(1.026-.026*reveal);
    // A low, broken arc leaves the central lettering clear.
    s.save();s.translate(cx,line);s.lineWidth=px*.65;
    const angle=t*.003;
    for(let k=0;k<3;k++) {
      s.strokeStyle=['#f2eece5e','#dbe3ef26','#cce2ff1a'][k];
      s.beginPath();s.arc(0,0,radius+px*[0,5,26][k],Math.PI,tau);s.stroke();
    }
    for(let k=0;k<210;k++){
      const a=k*Math.PI/210+angle%Math.PI;
      const length=k%15?2:7;
      s.strokeStyle=k%15?'#cfdcf238':'#f4edd581';
      s.beginPath();s.moveTo(-Math.cos(a)*(radius+6*px),-Math.sin(a)*(radius+6*px));
      s.lineTo(-Math.cos(a)*(radius+(6+length)*px),-Math.sin(a)*(radius+(6+length)*px));s.stroke();
    }
    s.restore();
    const ax=cx+Math.cos(4.12+angle)*radius,ay=line+Math.sin(4.12+angle)*radius;
    glow(s,ax,ay,36*px,.68);glow(s,ax,ay,85*px,.64,.018);
    s.fillStyle='#fff7dc';s.fillRect(ax-1.2*px,ay-1.2*px,2.4*px,2.4*px);
    for(const a of stars) {
      const z=a.z,scale=1+z*(.05*reveal+.022*Math.sin(.052*t+a.k));
      const x=w*(.5+(a.x-.5)*scale)+mx*z*17*px;
      const y=line*(.52+(a.y-.52)*scale)+z*(my*12+Math.sin(.13*t+a.k)*5)*px;
      const pulse=.68+.29*Math.sin(t*(.47+a.p)+a.k);
      const sz=Math.max(.8,(.42+z*1.26)*px);
      s.globalAlpha=pulse*(.26+.72*z)*(.7+burst*.3);
      s.fillStyle=a.p>.74?'#ffeacb':'#ddeaff';
      if(z>.93 && a.p>.4)glow(s,x,y,px*(4+a.p*9),.62);
      a.sx=x+sz*.5;a.sy=y+sz*.5;
      s.fillRect(x,y,sz,sz);
    }
    s.globalAlpha=1;
    skyMap.paint(s,target,t,dt,px,still);
    glow(s,cx,line,w*.45,.38,.16);
    glow(s,cx,line,w*.235,.72,.052);
    glow(s,cx,line,px*64,.98,.22);
    // Distant shores in atmospheric perspective.
    for(let j=0;j<3;j++){
      s.beginPath();s.moveTo(0,line);
      for(let x=0;x<=w+2;x+=2) {
        const f=x/w;
        const height=(sample(f*14,21+j)*.72+sample(f*48,93+j)*.3+sample(f*169,50+j)*.1)*Math.abs(f-.5)*(.21-j*.043);
        s.lineTo(x,line-height*h);
      }
      s.lineTo(w,line);s.fillStyle=['#161e2b69','#111826a3','#0a0f18'][j];s.fill();
    }
    g.drawImage(sky,0,0);
    g.fillStyle='#060811';g.fillRect(0,line,w,h-line);
    g.globalAlpha=.5;
    for(let y=0;y<h-line;) {
      const depth=y/(h-line),step=Math.max(1,Math.ceil(depth*4*px));
      const f=Math.sin(18*Math.sqrt(y+1)+t*1.4)+Math.sin(y*.27-t*.87);
      const dx=f*(2+depth*22)*px;
      const sy=Math.max(0,Math.min(line-2,line-2-y*(.9+.08*f)));
      g.drawImage(sky,0,sy,w,2,dx-60*px,line+y,w+120*px,step);
      y+=step;
    }
    const shade=g.createLinearGradient(0,line,0,h);
    shade.addColorStop(0,'#080c1555');shade.addColorStop(.8,'#04060ede');shade.addColorStop(1,'#030407');
    g.globalAlpha=1;g.fillStyle=shade;g.fillRect(0,line,w,h-line);
    for(const a of waves) {
      const depth=a.y*a.y,y=line+depth*(h-line);
      const x=cx+a.x*w*(.12+depth*.8)+Math.sin(t*.4+a.k)*6*px;
      const light=Math.exp(-Math.abs(x-cx)/(w*(.023+depth*.115)));
      g.globalAlpha=(.025+.4*light)*(1-depth)**1.9*(.52+.47*Math.sin(a.k+t*(.7+a.w)));
      g.fillStyle='#faf0d9';g.fillRect(x,y,(.9+depth*9)*px*(.4+a.w),(.45+depth)*px);
    }
    g.globalAlpha=1;
    glow(g,cx,line,.38*w,.69,.008);glow(g,cx,line,90*px,.72,.08);
    g.fillStyle='#faf6ec6b';g.fillRect(0,line,w,1);
    g.fillStyle='#fffbe9';g.save();g.translate(cx,line);g.rotate(Math.PI/4);g.fillRect(-2*px,-2*px,4*px,4*px);g.restore();
    if(burst>0) {
      for(let k=0;k<11;k++){
        const y=r()*line,hh=Math.max(1,r()**3*15*px);
        g.drawImage(sky,0,y,w,hh,(r()-.5)*burst*54*px,y,w,hh);
      }
    }
  };
}
