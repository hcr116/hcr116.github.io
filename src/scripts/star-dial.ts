import {teeth} from './daylight';
const rad=Math.PI/180;
const turn=Math.PI*2;
// Five menu entries, then Start and Replay. Leave clearance over the name.
const stops=[-50,-25,0,25,50,39,-40].map(a=>a*rad);
const pitch=turn/teeth;
// A short forward snap, a small rebound, then a hard stop against the tooth.
export function stepAt(age:number){
  if(age>=.17)return 1;
  if(age<.075)return 1.105*(1-Math.cos(Math.PI*age/.075))*.5;
  if(age<.13)return 1.105-.125*(1-Math.cos(Math.PI*(age-.075)/.055))*.5;
  return .98+.02*(1-Math.cos(Math.PI*(age-.13)/.04))*.5;
}

// The two jewels are antipodal. Pick the one that gives a distinct sweep,
// avoiding a full turn on a small change of direction.
export function starDial(){
  // The toothed ring follows time. Menu focus only moves the outer carriage.
  let offset=0,velocity=0,goal=0,last=-1;
  function advance(target:number,dt:number,still:boolean,base:number){
    if(last!==target){
      if(target<0){
        goal=Math.round(offset/Math.PI)*Math.PI;
      }else{
        const delta=stops[target]-base-offset;
        let distance=Math.atan2(Math.sin(delta),Math.cos(delta));
        if(Math.abs(distance)>125*rad)distance-=Math.sign(distance)*Math.PI;
        if(Math.abs(distance)<19*rad && Math.abs(velocity)<.25){
          distance+=(distance>0?-1:1)*Math.PI;
        }
        goal=offset+distance;
      }
    }
    last=target;
    if(still){offset=goal;velocity=0}
    else{
      const k=11,dist=offset-goal,b=velocity+k*dist,decay=Math.exp(-k*dt);
      offset=goal+(dist+b*dt)*decay;
      velocity=(velocity-k*b*dt)*decay;
    }
    return base+offset;
  }

  // Engrave once in local coordinates. The face and outer rail have
  // different bearings; the grazing light stays fixed in camera space.
  const ticks=[new Path2D(),new Path2D(),new Path2D()];
  const segments=new Path2D(), outer=new Path2D(), diamonds=new Path2D();
  for(let i=0;i<teeth;i++){
    const a=i*pitch,x=Math.sin(a),y=-Math.cos(a);
    const level=i%10===0?2:i%5===0?1:0;
    const end=303+[3.8,7,11][level];
    ticks[level].moveTo(x*303,y*303);ticks[level].lineTo(x*end,y*end);
  }
  for(let i=0;i<12;i++){
    const a=i*turn/12-Math.PI/2;
    const arc=(path:Path2D,r:number,from:number,to:number)=>{
      path.moveTo(Math.cos(from)*r,Math.sin(from)*r);
      path.arc(0,0,r,from,to);
    };
    arc(segments,297,a+rad*1.5,a+rad*(i%3?12:23));
    arc(outer,323,a+rad*1.3,a+rad*(i%2?20:28.7));
    const x=Math.cos(a),y=Math.sin(a);
    diamonds.moveTo(x*319,y*319);
    diamonds.lineTo(x*323-y*2.6,y*323+x*2.6);
    diamonds.lineTo(x*327,y*327);
    diamonds.lineTo(x*323+y*2.6,y*323-x*2.6);
    diamonds.closePath();
  }
  return (c:CanvasRenderingContext2D,cx:number,cy:number,radius:number,
          target:number,dt:number,still:boolean,mx:number,my:number,position:number,bright=false,visibility=1)=>{
    const base=-33*rad+(position-40)*pitch;
    const angle=advance(target,dt,still,base);
    // Keep the mechanism advancing even when it is completely out of view.
    if(visibility===0)return angle;
    const exposure=.55*visibility;
    const scale=radius/300;
    const tilt=still?0:mx*.044;
    const weight=Math.max(1,Math.min(1.48,1/scale));
    c.save();c.translate(cx,cy);
    c.transform(scale,0,scale*tilt,scale*(1+(still?0:my*.022)),0,0);
    const light=c.createLinearGradient(-315,-70,300,-255);
    light.addColorStop(0,'#8794a7');light.addColorStop(.27,'#fff5d9');
    light.addColorStop(.55,'#b8bdd0');light.addColorStop(.86,'#fff6dd');
    light.addColorStop(1,'#95a4bc');
    c.strokeStyle=bright?'#29415b':light;
    function rim(r:number,width:number,alpha:number){
      c.lineWidth=width*weight;c.globalAlpha=alpha*exposure;
      c.beginPath();c.arc(0,0,r,0,turn);c.stroke();
    }
    // Open index rail: leave the underlying stars visible between the strokes.
    rim(300,1.1,.72);rim(302,.6,.35);rim(315,.65,.32);rim(328,.55,.22);
    c.save();c.rotate(base);
    for(let i=0;i<3;i++){
      c.lineWidth=[.7,.9,1.25][i]*weight;c.globalAlpha=[.4,.69,.91][i]*exposure;c.stroke(ticks[i]);
    }
    c.lineWidth=1.45;c.globalAlpha=.62*exposure;c.stroke(segments);
    c.restore();

    c.save();c.rotate(-angle*.42+.13);
    c.lineWidth=.85*weight;c.globalAlpha=.53*exposure;c.stroke(outer);
    c.globalAlpha=.68*exposure;c.stroke(diamonds);
    c.restore();
    // A stationary index makes individual tooth advances legible at the crown.
    c.fillStyle=bright?'#1f3448':'#e6e3d6';c.globalAlpha=.8*exposure;
    c.beginPath();c.moveTo(-3.1,-321);c.lineTo(0,-315);c.lineTo(3.1,-321);c.fill();
    c.fillRect(-.5,-301,1,6);
    for(const a of [angle,angle+Math.PI]){
      const x=Math.sin(a)*300,y=-Math.cos(a)*300;
      if(y>36)continue;
      c.save();c.translate(x,y);
      const gleam=c.createRadialGradient(0,0,0,0,0,34);
      gleam.addColorStop(0,'#fffdec');gleam.addColorStop(.12,'#fff4c593');
      gleam.addColorStop(.43,'#cfddff2b');gleam.addColorStop(1,'#a9c4ff00');
      const lightLevel=Math.min(1,(36-y)/72)*.58*visibility;
      c.globalAlpha=lightLevel;
      c.fillStyle=gleam;
      c.fillRect(-34,-34,68,68);
      c.save();c.scale(1.9,.036);c.fillRect(-34,-34,68,68);c.restore();
      c.rotate(a);
      c.fillStyle=bright?'#223548':'#fffbe8';
      c.beginPath();c.moveTo(0,-7);c.lineTo(2.5,0);c.lineTo(0,7);c.lineTo(-2.5,0);c.fill();
      c.strokeStyle=bright?'#223548':'#fff4d8';c.lineWidth=1;
      c.beginPath();c.moveTo(-3.2,-16);c.lineTo(0,-11);c.lineTo(3.2,-16);c.stroke();
      c.restore();
    }
    c.restore();
    return angle;
  };
}
