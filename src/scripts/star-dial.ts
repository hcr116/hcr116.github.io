const rad=Math.PI/180;
const turn=Math.PI*2;
// Five menu entries, then Start and Replay. Leave clearance over the name.
const stops=[-50,-25,0,25,50,39,-40].map(a=>a*rad);
const idle=.68*rad;

// The two jewels are antipodal. Pick the one that gives a distinct sweep,
// avoiding a full turn on a small change of direction.
export function starDial(){
  let angle=-33*rad,velocity=idle,goal=angle,last=-1,focus=0;
  function advance(target:number,dt:number,still:boolean){
    if(last!==target && target>=0){
      const delta=stops[target]-angle;
      let distance=Math.atan2(Math.sin(delta),Math.cos(delta));
      // During a quick sweep keep the current direction rather than
      // turning back through a whole semicircle at the next index.
      if(Math.abs(distance)>125*rad)distance-=Math.sign(distance)*Math.PI;
      if(Math.abs(distance)<19*rad && Math.abs(velocity)<.25){
        distance+=(distance>0?-1:1)*Math.PI;
      }
      goal=angle+distance;
    }
    last=target;
    if(still){
      angle=target<0?-33*rad:stops[target];
      velocity=0;
    }else if(target<0){
      // Coast without snapping back when crossing the gaps between buttons.
      const decay=Math.exp(-10*dt);
      angle+=idle*dt+(velocity-idle)*(1-decay)/10;
      velocity=idle+(velocity-idle)*decay;
    }else{
      // Closed form of a critically damped spring. A change of target keeps
      // the previous angular velocity even on a missed frame.
      const k=11,offset=angle-goal,b=velocity+k*offset,decay=Math.exp(-k*dt);
      angle=goal+(offset+b*dt)*decay;
      velocity=(velocity-k*b*dt)*decay;
    }
  }

  // Engrave once in local coordinates. The face and outer rail have
  // different bearings; the grazing light stays fixed in camera space.
  const ticks=[new Path2D(),new Path2D(),new Path2D()];
  const segments=new Path2D(), outer=new Path2D(), diamonds=new Path2D();
  for(let i=0;i<360;i++){
    const a=i*rad,x=Math.sin(a),y=-Math.cos(a);
    const level=i%15===0?2:i%5===0?1:0;
    const end=303+[3,6.5,11][level];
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
          target:number,dt:number,still:boolean,mx:number,my:number)=>{
    advance(target,dt,still);
    // Yield to the constellation before its first edge appears. Recover
    // more slowly so crossing narrow gaps doesn't flash the dial.
    const active=target>=0 && target<5;
    focus=still?Number(active):focus+(Number(active)-focus)*(1-Math.exp(-dt*(active?19:3)));
    const exposure=.55-.33*focus;
    const scale=radius/300;
    const tilt=still?0:mx*.044;
    const weight=Math.max(1,Math.min(1.48,1/scale));
    c.save();c.translate(cx,cy);
    c.transform(scale,0,scale*tilt,scale*(1+(still?0:my*.022)),0,0);
    const light=c.createLinearGradient(-315,-70,300,-255);
    light.addColorStop(0,'#8794a7');light.addColorStop(.27,'#fff5d9');
    light.addColorStop(.55,'#b8bdd0');light.addColorStop(.86,'#fff6dd');
    light.addColorStop(1,'#95a4bc');
    c.strokeStyle=light;
    function rim(r:number,width:number,alpha:number){
      c.lineWidth=width*weight;c.globalAlpha=alpha*exposure;
      c.beginPath();c.arc(0,0,r,0,turn);c.stroke();
    }
    // Open index rail: leave the underlying stars visible between the strokes.
    rim(300,1.1,.72);rim(302,.6,.35);rim(315,.65,.32);rim(328,.55,.22);
    c.save();c.rotate(angle);
    for(let i=0;i<3;i++){
      c.lineWidth=[.7,.9,1.25][i]*weight;c.globalAlpha=[.4,.69,.91][i]*exposure;c.stroke(ticks[i]);
    }
    c.lineWidth=1.45;c.globalAlpha=.62*exposure;c.stroke(segments);
    c.restore();

    c.save();c.rotate(-angle*.42+.13);
    c.lineWidth=.85*weight;c.globalAlpha=.53*exposure;c.stroke(outer);
    c.globalAlpha=.68*exposure;c.stroke(diamonds);
    c.restore();
    for(const a of [angle,angle+Math.PI]){
      const x=Math.sin(a)*300,y=-Math.cos(a)*300;
      if(y>36)continue;
      c.save();c.translate(x,y);
      const gleam=c.createRadialGradient(0,0,0,0,0,34);
      gleam.addColorStop(0,'#fffdec');gleam.addColorStop(.12,'#fff4c593');
      gleam.addColorStop(.43,'#cfddff2b');gleam.addColorStop(1,'#a9c4ff00');
      const lightLevel=Math.min(1,(36-y)/72)*(.58-.48*focus);
      c.globalAlpha=lightLevel;
      c.fillStyle=gleam;
      c.fillRect(-34,-34,68,68);
      c.save();c.globalAlpha*=1-focus;c.scale(1.9,.036);c.fillRect(-34,-34,68,68);c.restore();
      c.rotate(a);
      c.fillStyle='#fffbe8';
      c.beginPath();c.moveTo(0,-7);c.lineTo(2.5,0);c.lineTo(0,7);c.lineTo(-2.5,0);c.fill();
      c.strokeStyle='#fff4d8';c.lineWidth=1;
      c.beginPath();c.moveTo(-3.2,-16);c.lineTo(0,-11);c.lineTo(3.2,-16);c.stroke();
      c.restore();
    }
    c.restore();
    return angle;
  };
}
