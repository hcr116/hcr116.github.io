// Simulation is driven by a 60 Hz clock, independently of display refresh.
const el = <T extends HTMLElement = HTMLElement>(q: string) => document.querySelector<T>(q)!;
const canvas = el<HTMLCanvasElement>('.lab canvas');
const g = canvas.getContext('2d')!;
const sliders = Array.from(document.querySelectorAll<HTMLInputElement>('.tuner input'));
const strike = el<HTMLButtonElement>('.strike');
const slow = el<HTMLButtonElement>('.slow');
const presets = document.querySelectorAll<HTMLButtonElement>('[data-preset]');
const stage = el('#stage'), frames = el('#frames'), bar = el('.ticker i');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const meter = el('.timeline'), holdRange = el('#hold-range'), endFrame = el('#end-frame');
let bootTime = document.documentElement.matches('.xf-entering:not(.xf-run)') ? performance.now()+350 : performance.now();
document.addEventListener('reveal', () => {bootTime = performance.now();},{once:true});
let ready = reduced.matches;
const outcome = el('#outcome'), detail = el('#detail');
const values = () => sliders.map(s => s.valueAsNumber);
let [power, poise, freeze, shake] = values();
let running = false, speed = 1, elapsed = 0, last = 0, idle = 0;
function status(title:string, description:string) {
  outcome.textContent = title;
  detail.textContent = description;
}
function update(data?:number[]) {
  running = false;
  elapsed = 0;
  strike.disabled = false;
  sliders.forEach((input,i) => {
    if (data) input.value = String(data[i]);
    input.previousElementSibling!.textContent = input.value + input.dataset.unit;
  });
  [power, poise, freeze, shake] = values();
  presets.forEach(p => p.setAttribute('aria-pressed', String(p.dataset.preset === values().join(','))));
  const length = 72 + freeze;
  meter.style.setProperty('--impact',100*18/length+'%');
  meter.style.setProperty('--hold',100*freeze/length+'%');
  meter.style.setProperty('--tick',100/length+'%');
  holdRange.textContent = freeze ? '顿帧 018–'+String(17+freeze).padStart(3,'0')+' F' : '无顿帧';
  endFrame.textContent = '结束 '+String(length).padStart(3,'0')+' F';
  meter.classList.remove('hit');
  bar.style.width = '0';
  stage.textContent = '准备就绪';
  frames.textContent = '000 F　/　60 FPS';
  status('等待输入', '冲击力大于韧性时，怪物进入硬直。试试把两者调到相同数值。');
}
function attack() {
  if (running) return;
  ready = true;
  meter.classList.remove('hit');
  bar.style.width='0';
  elapsed = 0;
  last = performance.now();
  running = true;
  strike.disabled = true;
  status('突进中', '冲击力 ' + power + '　/　韧性 ' + poise);
}
presets.forEach(p => p.onclick = () => update(p.dataset.preset!.split(',').map(Number)));
sliders.forEach(s => s.oninput = () => update());
el('#reset').onclick = () => {
  speed = 1;
  slow.setAttribute('aria-pressed','false');
  update(sliders.map(s => Number(s.defaultValue)));
};
slow.onclick = () => {
  speed = speed === 1 ? .25 : 1;
  slow.setAttribute('aria-pressed',String(speed < 1));
};
strike.onclick = attack;
window.addEventListener('keydown', event => {
  if (event.code !== 'Space' || event.ctrlKey || event.altKey || event.metaKey) return;
  event.preventDefault();
  if (!event.repeat) attack();
});

const PI = Math.PI;
function path(pts:number[], color:string, width=1, fill=false) {
  g.beginPath();
  g.moveTo(pts[0],pts[1]);
  for (let i=2;i<pts.length;i+=2) g.lineTo(pts[i],pts[i+1]);
  g.lineWidth=width;
  if (fill) {g.fillStyle=color;g.fill()}
  else {g.strokeStyle=color;g.stroke()}
}
function arc(x:number,y:number,r:number,c:string,width=1,a=0,b=2*PI) {
  g.strokeStyle=c;g.lineWidth=width;g.beginPath();g.arc(x,y,r,a,b);g.stroke();
}
function diamond(size:number, color:string) {
  path([-size,0,0,-size,size,0,0,size,-size,0],color,1,true);
}
const clamp=(n:number)=>Math.min(1,Math.max(0,n));
const ease=(n:number)=>1-(1-clamp(n))**3;
function draw(f:number, phase:number, intro:number) {
  const hit = f >= 18 && running;
  const t = Math.max(0,f-18-freeze);
  const broken = power > poise;
  const shakeAmount = hit && !reduced.matches ? shake * 2.3 * (1-clamp((f-18)/16))**2 : 0;
  const contact = hit ? 1-clamp(t/16) : 0;
  const lunge = clamp((f-7)/11)**2 - ease((t-4)/28);
  const player = 211 + 314*lunge - 28*Math.sin(PI*clamp(f/9));
  const knock = broken ? (53 + 14*(power-poise))*ease(t/11)*(1-ease((t-26)/23)) : 0;
  const enemy = 605 + knock;
  const y = 198+Math.sin(phase)*5;
  g.clearRect(0,0,900,470);
  // Compensate for non-16:9 viewports without stretching the two actors.
  const aspect = canvas.clientWidth / Math.max(1,canvas.clientHeight);
  const sy = Math.min(1,aspect * 470 / 900), sx = Math.min(1,1/(aspect * 470 / 900));
  g.save();
  g.translate(Math.sin(f*2.5)*shakeAmount, Math.cos(f*3.2)*shakeAmount*.67);
  g.save();
  g.beginPath();g.rect(0,300,900,180*ease(intro/.48));g.clip();
  for(let x=-18;x<=18;x++)path([450+x*29,303,450+x*102,470],'#789ec323');
  for(let i=0;i<14;i++)path([0,303+i*i*1.3,900,303+i*i*1.3],'#90b8d322');
  path([0,303,900,303],'#b5d7f455');
  g.restore();
  const scan = clamp((intro-.24)/.49);
  if (scan < 1 && scan > 0) {
    g.save();
    g.shadowColor='#99cafb';g.shadowBlur=8;
    const row=85+scan*220;
    path([82,row,768,row],'#dbefffad',1.2);g.restore();
  }
  for(let i=0;i<84;i++) {
    const x=(i*139.8 + phase*3)%910;
    g.fillStyle='#cde4ff55';g.fillRect(x,80+(i**2*67)%210,1.8,1.8);
  }
  if (scan<1) {
    g.beginPath();g.rect(0,0,900,85+scan*220);g.clip();
  }
  for(const x of [player,enemy]) {
    g.save();g.translate(x,350);g.scale(1,.19);
    arc(0,0,78,'#a9c9ea44',2);arc(0,0,50,'#c1d7ee55',4);
    g.restore();
  }
  if(lunge>.01) {
    for(let i=0;i<7;i++) {
      const h=y-28+i*9;
      path([player-(176+i*24)*lunge,h,player,h],'#d6f4ff66',1+i%3);
    }
  }
  g.save();g.translate(player,y);g.scale(sx,sy);
  g.shadowColor='#9fd5ff';g.shadowBlur=23;
  diamond(38,'#e1f0ff');g.shadowBlur=0;diamond(27,'#233345');diamond(17,'#eff9ff');
  path([-33,-23,-55,0,-33,23],'#b1cbde',4);
  path([40,-11,57,0,40,11],'white',1,true);g.restore();
  g.save();g.translate(enemy,198-Math.sin(phase)*4-12*Math.sin(clamp(t/18)*PI)*(broken?1:0));
  g.scale(sx,sy);
  g.rotate(knock/130);
  const copper = contact > .7 ? '#fff3d9':'#f1ae88';
  for(let i=0;i<8;i++) {
    g.save();g.rotate(i*PI/4+phase*.16);
    arc(0,0,67+contact*(broken?20:0),'#cf987c99',2,0,.56);
    if (i<poise) {
      const split = broken && hit && !reduced.matches ? ease(t/19) : 0;
      const settle = ease((t-31)/19);
      if (split>0 && settle<1) {
        g.save();g.globalAlpha=1-split;
        g.rotate(split*(i%2 ? .7 : -.9));
        arc(0,0,55+split*(82+i*8),copper,5,0,.27);
        arc(0,0,55+split*(122-i*6),copper,4,.34,.65);
        g.restore();
      }
      g.globalAlpha=1-split*(1-settle);
      arc(0,0,55,contact>0 && !broken ? '#ffce84' : copper,6+(!broken?contact*6:0),0,.65);
      g.globalAlpha=1;
    }
    g.restore();
  }
  g.shadowBlur=19;g.shadowColor='#f48555';
  diamond(42,copper);g.shadowBlur=0;diamond(33,'#46282a');diamond(19,copper);g.restore();
  if(contact>0){
    const shock=1-contact;
    g.globalAlpha=contact;
    arc(556,y,20+shock*106,'#fff4d6',3*contact);
    for(let i=0;i<25;i++){
      const a=i*2.4, r=18+shock*(90+(i*29)%131);
      const x=556+Math.cos(a)*r, sy=y+Math.sin(a)*r+shock**2*56;
      path([x,sy,x+Math.cos(a)*(14+i),sy+Math.sin(a)*(14+i)],i%3?'#ffcea6':'#fff',1+i%4);
    }
    g.globalAlpha=1;
  }
  g.restore();
}
function tick(now:number) {
  const dt=Math.max(0,Math.min(100,now-last));
  last=now;
  if(running) {
    const before=elapsed;
    elapsed=Math.min(72+freeze,elapsed+dt*.06*speed);
    if (before<18 && elapsed>=18) {
      meter.classList.add('hit');
      if (power===poise && !reduced.matches) {
        for (const output of document.querySelectorAll('.tuner output[for=power],.tuner output[for=poise]'))
          output.animate([{background:'#ffdcac',color:'#14171b'},{background:'transparent',color:'#f1c9ad'}],{duration:500});
      }
      const breakable=power>poise;
      status(breakable?'受击硬直':power===poise?'临界 · 未打断':'未打断', '冲击力 '+power+(breakable?' > ':power===poise?' = ':' < ')+'韧性 '+poise+
        (breakable?'，怪物后退。':'，怪物保持原有动作。')+'顿帧 '+freeze+' F（约 '+Math.round(freeze*1000/60)+' ms）。');
    }
    stage.textContent=elapsed<18?'前摇':elapsed<18+freeze?'命中 · 顿帧':elapsed<42+freeze?'受击反馈':'收招';
    frames.textContent=String(Math.floor(elapsed)).padStart(3,'0')+' F　/　60 FPS';
    bar.style.width=elapsed/(72+freeze)*100+'%';
    if(elapsed>=72+freeze){
      running=false;strike.disabled=false;stage.textContent='测试完成';
    }
  }
  if(!running || elapsed<18 || elapsed>=18+freeze) idle+=dt*.0012*(running?speed:1);
  const intro = ready || reduced.matches ? 1 : clamp((now-bootTime)/870);
  if (!ready && !running) {
    const target = '准备就绪';
    stage.textContent = intro<.67 ? '扫描中' : [...target].map((c,i)=>intro>=.755+i*.08 ? c : '░×∷◇'[i]).join('');
    if (intro===1) {ready=true;stage.textContent=target;}
  }
  draw(running?elapsed:0,idle,intro);
  requestAnimationFrame(tick);
}
update();
requestAnimationFrame(tick);
