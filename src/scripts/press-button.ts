// One source frame per 1/30 s. The reveal plays once. Only the variable
// scanlines and line ends are stored; the type and rule are drawn at 3x.
const reveal=[
  '', 'P','PP','Pn','PrP','Pro','Preu','PresP','Prest','PressP',
  'Presst','Press P','Press P','Press AP','Press As','Press AnP',
  'Press Any','Press Anye','Press AnyP','Press Any P','Press Any BP',
  'Press Any BP','Press Any But','Press Any BuP','Press Any ButP',
  'Press Any ButtP','Press Any ButtP','Press Any ButtoB'
];
const frames=324,columns=8,width=400,height=28,mid=width/2;
export function pressButton(button:HTMLButtonElement,reduced:boolean){
  const canvas=button.querySelector('canvas')!;
  const label=button.querySelector('span')!.textContent!.trim();
  const c=canvas.getContext('2d');
  if(!c || reduced)return (_age:number)=>{};
  const atlas=new Image();
  atlas.decoding='async';
  atlas.src='/textures/press-trails.png';
  canvas.width=width*3;canvas.height=height*3;
  c.scale(3,3);
  c.font='17px Arial, sans-serif';
  c.textAlign='center';
  const stretch=138/c.measureText(label).width;
  let last=-1;
  return (age:number)=>{
    const step=Math.max(0,Math.floor(age*30));
    const n=step<frames?step:reveal.length+(step-frames)%(frames-reveal.length);
    if(last===n)return;
    if(last<0)button.classList.add('printed');
    last=n;
    c.clearRect(0,0,width,height);
    // A very short expansion on entry. The two pins stay fixed at rest.
    const span=[116,126,129,131][Math.min(n,3)];
    c.globalAlpha=n===0 ? .17 : n===1 ? .72 : 1;
    c.fillStyle='#f8f4ea';
    c.fillRect(mid-span+4,22.2,2*span-8,1.55);
    for(const side of [-1,1]){
      c.beginPath();c.arc(mid+side*span,23,2,0,Math.PI*2);c.fill();
    }
    if(atlas.naturalWidth){
      c.globalAlpha=1;
      c.drawImage(atlas,(n%columns)*width,Math.floor(n/columns)*height,width,height,
        0,0,width,height);
    }
    c.save();
    c.translate(mid,15);
    c.scale(stretch,1);
    c.globalAlpha=n===1 ? .8 : .97;
    c.fillText(reveal[n]??label,0,0);
    c.restore();
  };
}
