// Five small asterisms. Coordinates describe their relative shapes, not a sky atlas.
// A few members of the regular star field take these locations even at rest.
type Star = { x:number; y:number; z:number; k:number; p:number; sx:number; sy:number };
type Group = {points:[number,number][], paths:number[][], bright:number[]};
const figures:Group[] = [
  // Cassiopeia
  {points:[[-1,-.26],[-.65,.39],[-.07,-.13],[.43,.16],[1,-.48]],
    paths:[[0,1,2,3,4]],bright:[1,2]},
  // The seven stars of the Dipper
  {points:[[-1,-.43],[-.68,-.36],[-.41,-.12],[-.1,-.03],[.18,.47],[.88,.35],[1,-.24]],
    paths:[[0,1,2,3,4,5,6,3]],bright:[0,5]},
  // Cygnus
  {points:[[-.87,.43],[-.38,.24],[.09,-.04],[.47,-.26],[.98,-.44],[-.28,-.54],[-.61,-.58],[.48,.43],[.8,.48]],
    paths:[[0,1,2,3,4],[2,5,6],[2,7,8]],bright:[2,4]},
  // Lyra
  {points:[[-.8,-.56],[-.61,-.21],[-.24,-.45],[-.13,.06],[.34,-.17],[.9,.33],[.42,.58]],
    paths:[[0,1,2,0],[1,3,4,5,6,3]],bright:[0]},
  // Scorpius
  {points:[[-.96,-.12],[-.64,-.14],[-.52,-.38],[-.78,-.46],[-.28,-.05],[-.14,.29],[.13,.55],[.53,.51],[.79,.26],[.88,-.03],[.66,-.12]],
    paths:[[0,1,2,3],[1,4,5,6,7,8,9,10]],bright:[4,9]}
];

export function constellations(stars:Star[]) {
  let cursor=0;
  const groups=figures.map(f=>{
    const members=stars.slice(cursor,cursor+f.points.length);
    cursor+=members.length;
    const edges=f.paths.flatMap(path=>path.slice(1).map((to,i)=>[path[i],to]));
    return {...f,members,edges,age:0,light:0};
  });
  function arrange(w:number,h:number) {
    const size=Math.min(w*.206,h*.185);
    const span=Math.min(w*.316,w*.46-size);
    groups.forEach(({members,points},id)=>{
      const cx=w*.5+(id-2)*span*.5;
      const cy=h*[.207,.147,.174,.165,.195][id];
      members.forEach((a,i)=>{
        a.x=(cx+points[i][0]*size)/w;
        a.y=(cy+points[i][1]*size)/(h*.559);
        a.z=.24+a.p*.18;
      });
    });
  }
  function paint(c:CanvasRenderingContext2D,chosen:number,t:number,dt:number,px:number,still:boolean) {
    c.save();
    c.lineWidth=Math.max(.72*px,.64);
    for(const [id,group] of groups.entries()){
      const {members,bright,edges}=group;
      const on=chosen===id;
      if(on)group.age=still?2:group.age+dt;
      group.light=still?Number(on):Math.min(1,Math.max(0,group.light+(on?4.4:-3.4)*dt));
      if(group.light<=0){group.age=0;continue}
      const progress=group.age;
      c.strokeStyle='#e2eaf4';
      edges.forEach(([ia,ib],i)=>{
        const a=members[ia],b=members[ib];
        const f=Math.min(1,Math.max(0,(progress-.05-.29*i/edges.length)*5.1));
        if(!f)return;
        const dx=b.sx-a.sx,dy=b.sy-a.sy;
        const gap=Math.min(.18,3.8*px/Math.max(1,Math.hypot(dx,dy)));
        const end=gap+(1-2*gap)*f;
        c.globalAlpha=group.light*(.58+.055*Math.sin(t*.7+i));
        c.beginPath();c.moveTo(a.sx+dx*gap,a.sy+dy*gap);c.lineTo(a.sx+dx*end,a.sy+dy*end);c.stroke();
      });
      members.forEach((a,i)=>{
        const primary=bright.includes(i);
        const blink=Math.exp(-(((progress-.09-.27*i/members.length)*10)**2));
        const strength=group.light*(.83+.12*Math.sin(t*1.41+a.k));
        const radius=px*((primary?1.78:1.04)+blink*.6);
        const halo=radius*(primary?11:7);
        c.globalAlpha=strength;
        const haze=c.createRadialGradient(a.sx,a.sy,0,a.sx,a.sy,halo);
        haze.addColorStop(0,'#fffcef');haze.addColorStop(.16,'#cde0ff70');
        haze.addColorStop(.49,'#bdd7ff22');haze.addColorStop(1,'#bacfff00');
        c.fillStyle=haze;c.fillRect(a.sx-halo,a.sy-halo,2*halo,2*halo);
        c.fillStyle='#fffdf1';c.beginPath();c.arc(a.sx,a.sy,radius,0,Math.PI*2);c.fill();
      });
    }
    c.restore();
  }
  return {arrange,paint,get lit(){return groups.some(group=>group.light>0)}};
}
