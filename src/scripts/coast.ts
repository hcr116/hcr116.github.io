import {type Light,mix} from './daylight';
type Context=CanvasRenderingContext2D;
type Noise=(x:number,y:number)=>number;

// Keep the original three ridge profiles and their translucent colours.
// Build paths only on resize, including a margin for sideways camera movement.
export function coastline(w:number,h:number,line:number,sample:Noise){
  const span=Math.min(h,w*.93);
  const unit=Math.min(w/1280,h/720);
  const ridges=[105,163,255].map((alpha,j)=>{
    const path=new Path2D();
    path.moveTo(-Math.ceil(w*.04)*2,0);
    for(let x=-Math.ceil(w*.04)*2;x<=w*1.08+2;x+=2){
      const f=x/w;
      const height=(sample(f*14,21+j)*.72+sample(f*48,93+j)*.3+sample(f*169,50+j)*.1)*Math.abs(f-.5)*(.21-j*.043);
      path.lineTo(x,-height*h);
    }
    path.lineTo(w*1.08+2,0);path.closePath();
    return {path,alpha,j,pan:[.09,.27,.59][j],tilt:[.0008,.002,.004][j]};
  });
  function mountains(c:Context,x:number,y:number,day:Light){
    for(const {path,alpha,j,pan,tilt} of ridges){
      c.save();c.translate(x*pan,line);
      c.scale(1,1-y*tilt/unit);
      c.globalAlpha=(alpha+(255-alpha)*day.light*.6)/255;
      c.fillStyle=day.tones[5+j];c.fill(path);c.restore();
    }
  }

  // The headlands and near rocks use the same noise field as the distant hills.
  function shore(width:number,height:number,row:number){
    const path=new Path2D();
    path.moveTo(-.08*w,0);
    for(let x=-Math.ceil(.08*w);x<w*width;x+=2){
      const f=x/w;
      const relief=.26+.5*sample(f*16,row)+.25*sample(f*53,row+1)+.1*sample(f*183,row+2);
      path.lineTo(x,-height*span*relief*Math.pow(1-f/width,1.16));
    }
    path.lineTo(w*width,0);path.closePath();
    return path;
  }
  const shelves=[shore(.232,.102,115),shore(.292,.091,124)];
  const corners=[shore(.27,.31,131),shore(.302,.35,139)];
  function banks(c:Context,x:number,y:number,day:Light){
    for(const side of [0,1]){
      const depth=side ? .034 : .051;
      const base=line+depth*span+y*depth*4;
      c.save();c.translate(side*w+x*(side ? .85 : 1.08),base);c.scale(side?-1:1,1);
      c.save();c.scale(1,-.64);
      const reflection=c.createLinearGradient(0,0,0,-span*.085);
      reflection.addColorStop(0,'#040911d9');reflection.addColorStop(1,'#05091300');
      c.fillStyle=reflection;c.fill(shelves[side]);c.restore();
      c.fillStyle=mix('080d16',day.tones[7].slice(1),day.light*.66);c.fill(shelves[side]);
      c.fillStyle='#a9c6d627';
      for(let j=0;j<8;j++){
        const start=.055+((j*37)%13)*.013;
        c.fillRect(w*start,(j%4)*1.6*unit,w*(.054-j*.005),.75*unit);
      }
      c.restore();
    }
  }
  function wings(c:Context,x:number,y:number,day:Light){
    for(const side of [0,1]){
      c.save();c.translate(side*w+x*(side?1.78:2.14),h+.035*span+y*1.19);
      c.scale(side?-1:1,1);
      c.fillStyle=mix('020409',day.tones[7].slice(1),day.light*.24);c.fill(corners[side]);
      c.restore();
    }
  }
  return {mountains,banks,wings};
}
