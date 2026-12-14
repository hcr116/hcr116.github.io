import {gameDemoItems} from '../data/game-demo';
import {vfxItems} from '../data/vfx';

export function initPreview(initial: string) {
  const root = document.querySelector<HTMLElement>('.preview')!;
  const main = root.closest('main')!;
  const video = root.querySelector('video')!;
  const clips = new Map([['game-demo',gameDemoItems[1]],['vfx',vfxItems[0]]]);
  const label = root.querySelector('.scope span')!;
  video.muted = true;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const sync = () => {
    const visible = !main.classList.contains('is-vfx') && !document.hidden;
    if (motion.matches || !visible || !video.hasAttribute('src')) video.pause();
    else void video.play().catch(() => { /* Poster remains visible when autoplay is blocked. */ });
  };
  motion.addEventListener('change', sync);
  new MutationObserver(sync).observe(main,{attributes:true,attributeFilter:['class']});
  document.addEventListener('visibilitychange',sync);
  const show = (key = '') => {
    if (key === root.dataset.scene) return;
    root.dataset.scene = key;
    const clip = clips.get(key);
    root.querySelectorAll<HTMLElement>('[data-graphic]').forEach(g => g.classList.toggle('live',g.dataset.graphic === key));
    root.classList.toggle('has-diagram',['monster','combat','character','other'].includes(key));
    video.hidden = !clip;
    video.pause();
    if (clip) {
      video.poster = clip.poster;
      video.src = clip.src;
    } else if (video.hasAttribute('src')) {
      video.removeAttribute('src');
      video.load();
    }
    label.textContent = clip ? clip.label + '  /  ' + clip.dur : key.toUpperCase();
    if (!motion.matches) root.animate([{opacity:0, transform:'translateX(14px)'},{opacity:1, transform:'translateX(0)'}],{duration:450});
    sync();
  };
  show(initial);
  let timer = 0;
  return (key = '') => {
    clearTimeout(timer);
    timer = window.setTimeout(() => show(key), main.classList.contains('is-vfx') ? 0 : 86);
  };
}
