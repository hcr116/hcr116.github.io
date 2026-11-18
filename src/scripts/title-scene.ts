/* 降级已移除：这个站永远走完整动效（用户明确要求：有且只有动效）。 */
const reduce = false;

/*
 * 星空用画布绘制，较亮的星点加一圈径向渐变。
 * 进入标题前的乱码按进度逐步锁定。
 */

type Star = {
  x: number;
  y: number;
  r: number;
  base: number;
  tw: number;
  ph: number;
  glow: number;
};

const POOL = 'ΑΒΓΔΘΛΞΠΣΦΨΩαβγδθλξπσφψω▓▒░█▌▐▄▀¦‖‡†ø×÷≡≈≥≤∅∈∑√∂';

function rnd(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

/** 屏幕上的星空：只画地平线以上，星星慢慢往左上飘 */
export function initSky(canvas: HTMLCanvasElement, horizon = 0.503): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  let stars: Star[] = [];
  let w = 0;
  let h = 0;
  let dpr = 1;

  const build = () => {
    const rect = canvas.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = Math.max(1, Math.round(rect.width));
    h = Math.max(1, Math.round(rect.height));
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const count = Math.round(w < 700 ? 120 : 240);
    const skyH = h * horizon;
    stars = Array.from({ length: count }, () => {
      const glow = Math.random();
      return {
        x: rnd(-0.02, 1.02) * w,
        y: Math.pow(Math.random(), 1.25) * skyH,
        r: glow > 0.94 ? rnd(1.5, 2.6) : rnd(0.35, 1.05),
        base: glow > 0.94 ? rnd(0.9, 1) : rnd(0.2, 0.8),
        tw: rnd(2.4, 7.5),
        ph: rnd(0, Math.PI * 2),
        glow: glow > 0.94 ? rnd(0.5, 1) : 0,
      };
    });

    // 地平线附近那层薄雾，让分割线不至于是硬切
    const g = ctx.createLinearGradient(0, skyH - h * 0.12, 0, skyH);
    g.addColorStop(0, 'rgba(120,145,190,0)');
    g.addColorStop(1, 'rgba(130,155,200,0.07)');
    ctx.fillStyle = g;
    ctx.fillRect(0, skyH - h * 0.12, w, h * 0.12);
  };

  const draw = (t: number) => {
    ctx.clearRect(0, 0, w, h);
    const speed = reduce ? 0 : 0.0007;
    const dx = Math.sin(t * speed) * 16;
    const dy = Math.cos(t * speed * 0.75) * 5;

    for (const s of stars) {
      const blink = reduce ? 1 : 0.62 + 0.38 * Math.sin(t * 0.001 * (6.28 / s.tw) + s.ph);
      const alpha = Math.max(0, s.base * blink);
      const x = s.x + dx;
      const y = s.y - dy;

      if (s.glow > 0) {
        const g = ctx.createRadialGradient(x, y, 0, x, y, s.r * 5);
        g.addColorStop(0, `rgba(255,255,255,${alpha.toFixed(3)})`);
        g.addColorStop(0.24, `rgba(226,238,255,${(alpha * 0.3).toFixed(3)})`);
        g.addColorStop(1, 'rgba(210,228,255,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, s.r * 5, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = `rgba(255,255,255,${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(x, y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  build();

  let raf = 0;
  const loop = (t: number) => {
    if (!document.hidden) draw(t);
    raf = window.requestAnimationFrame(loop);
  };

  if (reduce) {
    draw(0);
  } else {
    raf = window.requestAnimationFrame(loop);
  }

  let resizeTimer = 0;
  window.addEventListener('resize', () => {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      build();
      if (reduce) draw(0);
    }, 180);
  });

  window.addEventListener('pagehide', () => window.cancelAnimationFrame(raf), { once: true });
}

/** 乱码行：每隔几十毫秒换字，正式开场在结束前逐字锁定。 */
export function startFault(el: HTMLElement, text: string, lockMs = Infinity): () => void {
  if (reduce) {
    el.textContent = text;
    return () => {};
  }

  let stop = false;
  const base = [...text];
  const started = performance.now();

  const tick = () => {
    if (stop) return;
    const locked = Math.floor(((performance.now() - started) / lockMs) * base.length);
    const chars = base.map((ch, index) => {
      if (ch === ' ' || index < locked) return ch;
      return Math.random() < 0.42 ? POOL[Math.floor(Math.random() * POOL.length)] : ch;
    });
    el.textContent = chars.join('');
    if (locked < base.length) window.setTimeout(tick, 55 + Math.random() * 70);
  };

  tick();
  return () => {
    stop = true;
  };
}


