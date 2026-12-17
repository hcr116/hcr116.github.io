// One revolution is 24 hours, one detent six minutes.
export const teeth=240;
export const wrap=(v:number)=>((v%teeth)+teeth)%teeth;
const smooth=(x:number)=>{const u=Math.max(0,Math.min(1,x));return u*u*(3-2*u)};
// Zenith, upper sky, lower sky, horizon, near water, distant and middle ridges.
const night=['04060c','0a0e17','151b27','3b4351','060811','161e2b','111826','0a0f18'];
const keys:[number,string[]][]=[
  [0,night],[42,night],
  [51,['0a1126','27334c','956668','f4ac71','0b1021','47364e','2a253a','101320']],
  [60,['253458','8b8297','ffc28a','fff2c5','241c30','b88177','61445c','251f34']],
  [72,['476488','c0c8ce','ffe4b4','fff7da','192c44','b4988b','65657b','28364b']],
  [99,['275580','85b7d1','cfe4e6','fff7e1','113252','8caab5','527694','203d59']],
  [120,['225888','93c7e0','e0f1f0','fffbe1','103452','8badc0','547c98','214460']],
  [152,['2a5680','8eb1ca','f4dcc4','ffebba','132a44','a89295','626b85','233652']],
  [173,['3b4166','b58082','ffa861','ffe2a0','291e34','9a6566','613e55','271e35']],
  [183,['231d42','804963','e07657','ffc180','19142a','70384c','3b2540','1c1527']],
  [194,['12132d','302846','794156','d78566','0c0b1c','39213c','211c32','0e1020']],
  [207,night],[240,night]
];
export function mix(a:string,b:string,k:number){
  let value='#';
  for(let i=0;i<6;i+=2){
    const x=parseInt(a.slice(i,i+2),16),y=parseInt(b.slice(i,i+2),16);
    value+=Math.round(x+(y-x)*k).toString(16).padStart(2,'0');
  }
  return value;
}
export function daylight(position:number){
  const time=wrap(position),i=keys.findIndex(([at])=>at>time);
  const [from,a]=keys[i-1],[to,b]=keys[i];
  const tones=a.map((v,index)=>mix(v,b[index],(time-from)/(to-from)));
  const light=smooth((time-42)/27)*smooth((207-time)/35);
  const noon=smooth((time-63)/36)*smooth((174-time)/34);
  const amber=light*(1-noon);
  const phase=Math.PI*(time-60)/120;
  const sunX=.5-.323*Math.cos(phase),sunY=.99-.752*Math.sin(phase);
  const sun=smooth((time-55)/6)*smooth((185-time)/6);
  const ink=time>=57 && time<184;
  return {tones,light,noon,amber,sunX,sunY,sun,ink,time};
}
export type Light=ReturnType<typeof daylight>;

// A single low-frequency cloud sheet drifts across the sky, never over the UI.
export function makeClouds(sample:(x:number,y:number)=>number){
  const sheet=document.createElement('canvas');
  sheet.width=860;sheet.height=308;
  const c=sheet.getContext('2d')!,image=c.createImageData(sheet.width,sheet.height);
  for(let y=0;y<sheet.height;y++)for(let x=0;x<sheet.width;x++){
    const v=y/sheet.height;
    const u=x/98+v*2;
    const z=v*13+sample(u*.61,v*2)*1.9;
    let f=0;
    for(let n=1;n<=32;n*=2)f+=(sample(u*n+47,z*n+132)-.49)/Math.pow(n,.73);
    const strength=smooth((f-.025)*1.85)*(.24+.76*Math.sin(v*Math.PI));
    image.data.set([255,250,239,Math.round(137*strength)],(y*sheet.width+x)*4);
  }
  c.putImageData(image,0,0);
  return sheet;
}
export function sunshine(c:CanvasRenderingContext2D,w:number,h:number,day:Light,clouds:HTMLCanvasElement,t:number){
  if(!day.light)return;
  const {sunX,sunY,sun,noon,amber,light}=day;
  const x=w*sunX,y=h*sunY,unit=Math.min(h,w*.69);
  c.save();
  if(sun>0){
    const radius=unit*(.59+.35*amber);
    const haze=c.createRadialGradient(x,y,0,x,y,radius);
    haze.addColorStop(0,'#fffddaff');haze.addColorStop(.09,'#ffefd4bb');
    haze.addColorStop(.29,'#ffd19a52');haze.addColorStop(1,'#ffb57100');
    c.globalAlpha=sun;c.fillStyle=haze;c.fillRect(0,0,w,h);
    c.fillStyle='#fffdeb';c.beginPath();c.arc(x,y,unit*(.036+.02*amber),0,Math.PI*2);c.fill();
  }
  c.globalAlpha=light*(.45+.23*noon);
  c.drawImage(clouds,w*(-.14+.12*Math.sin(t*.012)),0,w*1.28,h);
  c.restore();
}
