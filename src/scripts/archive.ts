import { travel } from './xfer';
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/**
 * 就地展开的存档层（XMB 式）—— 数据驱动版
 * ------------------------------------------------------------------
 * P3：一套网格服务多个频道。卡片不再写死在 HTML 里，而是由这里按数据渲染。
 *
 * 频道 = { id, items, emptyText }
 *   有内容 → 2×2 一屏四张，可翻卡、翻组
 *   没内容 → 网格位置留空，中央一行灰字（默认「还没有内容」）
 *
 * 卡片有两种：
 *   video —— 缩略视频，点开全屏播放（特效作品）
 *   link  —— 文字卡，点开跳 href（文章、以后的其它方向）
 *
 * 它负责：开 / 关、分页、焦点框、背景交叉淡入、播放层、四种返回方式
 * 它不负责：频道条里哪一格亮着（onToggle）、卡片的业务含义
 */

export type ArchiveItem = {
  id: string;
  kind: 'video' | 'link';
  /** 主标题，比如「命中」或文章标题 */
  title: string;
  /** 副标，比如「2023年11月」或「怪物 · 3/9」 */
  sub?: string;
  /** 左上角小标签，比如「VFX 01」 */
  tag?: string;
  /** 右上角时长，只有视频用 */
  dur?: string;
  /** 视频封面 / 视频地址 */
  poster?: string;
  src?: string;
  /** link 卡跳哪 */
  href?: string;
};

export type ArchiveChannel = {
  id: string;
  /** 面包屑里显示的名字 */
  title?: string;
  items: ArchiveItem[];
  /** 没内容时显示什么，默认「还没有内容」 */
  emptyText?: string;
};

export type ArchiveOptions = {
  root: HTMLElement | null;
  grid: HTMLElement | null;
  pager?: HTMLElement | null;
  focus?: HTMLElement | null;
  bgLayers?: HTMLElement[];
  legend?: HTMLElement | null;
  crumbs?: { host: HTMLElement; html: (channel: ArchiveChannel) => string } | null;
  player?: { box: HTMLElement; video: HTMLVideoElement } | null;
  channels: Record<string, ArchiveChannel>;
  pageSize?: number;
  urlParam?: string;
  baseUrl?: string;
  onToggle?: (open: boolean, channel: ArchiveChannel) => void;
  onSelect?: (item: ArchiveItem, index: number) => void;
  /** 没内容时的那句话，默认「还没有内容」 */
  emptyText?: string;
  /**
   * 动效版本：v1 = 老的一层淡入（文章页还在用）；
   * v2 = 上浮式入场 + 反放退场 + 换频道整排推出推入（先在作品页试）
   */
  motion?: 'v1' | 'v2';
};

export type ArchiveHandle = {
  /** 存档层是否开着 */
  readonly opened: boolean;
  readonly index: number;
  readonly channelId: string;
  open: (channelId: string, animate?: boolean) => void;
  close: () => void;
  goTo: (i: number) => void;
  goPage: (delta: number) => void;
};

const CARD_HINT_PLAY = 'Enter 播放';
const CARD_HINT_OPEN = 'Enter 打开';

export function initArchive(options: ArchiveOptions): ArchiveHandle {
  const {
    root,
    grid,
    pager = null,
    focus = null,
    bgLayers = [],
    legend = null,
    crumbs = null,
    player = null,
    channels,
    pageSize = 4,
    urlParam = 'vfx',
    baseUrl = location.pathname,
    onToggle,
    onSelect,
    emptyText: emptyFallback = '还没有内容',
    motion = 'v1',
  } = options;

  /* v2 = 上浮式入场 / 反放退场 / 换频道整排推出推入（先在作品页试用） */
  const useMotion2 = motion === 'v2';
  if (useMotion2) root?.classList.add('is-motion-v2');

  /* v3 节奏：打开 ≈ 360ms、关闭 ≈ 220ms、换频道 ≈ 330ms */
  const CLOSE_MS = 220;
  const SWITCH_OUT_MS = 130;
  const SWITCH_IN_MS = 190;

  let closeTimer = 0, swapTimer = 0, settleTimer = 0;
  let pending = '';
  const parent = new URL(location.href);
  parent.searchParams.delete(urlParam);
  parent.searchParams.delete('card');
  parent.hash = '';
  const parentPath = baseUrl + parent.search;
  const slots = new Map<string, number>();
  const hero = root?.querySelector<HTMLElement>('.ws-hero, .ar-head');
  const back = document.querySelector<HTMLAnchorElement>('.mode-toggle');
  const tileFor = (id:string) => [...(root?.querySelectorAll<HTMLElement>('[data-tile]') ?? [])]
    .find(t => t.getAttribute('href') === '#' + id);
  const channelUrl = (id:string, pos:number) => {
    const url = new URL(parentPath, location.origin);
    url.searchParams.set(urlParam,id);
    if (pos > 0) url.searchParams.set('card', String(pos+1));
    return url.pathname + url.search;
  };


  const param = `?${urlParam}=1`;
  /** URL 里有没有这个参数（?ch=1 和 ?ch=vfx 都算有） */
  const hasParam = () => new URLSearchParams(location.search).has(urlParam);

  let isOpen = false;
  let index = 0;
  let channelId = '';
  let cards: HTMLElement[] = [];
  let crumbBackup = '';
  let bgTurn = 0;

  /* ---------------- 渲染卡片 ---------------- */

  const buildCard = (item: ArchiveItem, i: number): HTMLElement => {
    const el = document.createElement('article');
    el.className = 'ws-vfx-card';
    el.setAttribute('role', item.kind === 'video' ? 'button' : 'link');
    el.setAttribute('aria-label', [item.title,item.dur,item.sub].filter(Boolean).join(' · '));
    el.addEventListener('focus', () => {
      if (isOpen && !pending && !playerOpen && index !== i) goTo(i);
    });
    el.dataset.card = String(i);
    el.dataset.kind = item.kind;
    el.dataset.id = item.id;
    if (item.poster) el.dataset.poster = item.poster;
    if (item.src) el.dataset.src = item.src;
    if (item.href) el.dataset.href = item.href;

    if (item.kind === 'video') {
      const video = document.createElement('video');
      video.muted = true;
      video.loop = true;
      video.playsInline = true;
      video.preload = 'none';
      if (item.poster) video.poster = item.poster;
      video.setAttribute('aria-hidden', 'true');
      el.append(video);
    }

    if (item.tag) {
      const tag = document.createElement('span');
      tag.className = 'tag';
      tag.textContent = item.tag;
      el.append(tag);
    }

    if (item.dur) {
      const dur = document.createElement('span');
      dur.className = 'dur';
      dur.textContent = item.dur;
      el.append(dur);
    }

    const cap = document.createElement('div');
    cap.className = 'cap';
    const b = document.createElement('b');
    b.textContent = item.title;
    cap.append(b);
    if (item.sub) {
      const sub = document.createElement('span');
      sub.textContent = item.sub;
      cap.append(sub);
    }
    el.append(cap);

    const hint = document.createElement('span');
    hint.className = 'hint';
    hint.textContent = item.kind === 'video' ? CARD_HINT_PLAY : CARD_HINT_OPEN;
    el.append(hint);

    return el;
  };

  const renderChannel = (channel: ArchiveChannel): void => {
    if (!grid) return;

    for (const old of [...grid.querySelectorAll<HTMLElement>('.ws-vfx-card, .ws-vfx-empty')]) old.remove();
    cards = [];

    if (!channel.items.length) {
      grid.dataset.visible = '0';
      for (const btn of root?.querySelectorAll<HTMLButtonElement>('[data-zone]') ?? []) btn.disabled = true;
      const empty = document.createElement('div');
      empty.className = 'ws-vfx-empty';
      empty.textContent = channel.emptyText ?? emptyFallback;
      grid.append(empty);
      // 没内容：页码藏掉、两边热区都关掉、焦点框不画
      if (pager) pager.hidden = true;
      root?.classList.add('vfx-at-start', 'vfx-at-end');
      focus?.classList.remove('is-on');
      return;
    }

    for (const [i, item] of channel.items.entries()) {
      const card = buildCard(item, i);
      card.style.gridRow = String(Math.floor((i % pageSize) / 2) + 1);
      card.style.gridColumn = String(((i % pageSize) % 2) + 1);
      card.addEventListener('mouseenter', () => {
        if (isOpen && !playerOpen && !pending && i !== index) goTo(i);
      });
      card.addEventListener('click', () => {
        if (!isOpen || pending || playerOpen) return;
        if (i !== index) goTo(i);
        if (channel.items[i]?.kind === 'video') {
          const src = channel.items[i]?.src;
          if (src) openPlayer(src);
        } else {
          const href = channel.items[i]?.href;
          if (href && !pending) {
            card.classList.add('is-confirmed');
            const link = new URL(href,location.href);
            if (parent.searchParams.get('from') === 'combat') link.searchParams.set('from','combat');
            travel(link.href);
          }
        }
      });
      grid.append(card);
      cards.push(card);
    }
  };

  /* ---------------- 分页 ---------------- */

  const pageCount = () => Math.max(1, Math.ceil(cards.length / pageSize));

  const renderPage = (): void => {
    const page = Math.floor(index / pageSize);
    const count = Math.min(pageSize, cards.length - page * pageSize);
    if (grid) grid.dataset.visible = String(count);
    for (const [k, card] of cards.entries()) {
      const off = Math.floor(k / pageSize) !== page;
      card.classList.toggle('is-offpage', off);
      card.inert = off;
      card.tabIndex = k === index ? 0 : -1;
    }
    for (const btn of root?.querySelectorAll<HTMLButtonElement>('[data-zone]') ?? []) {
      btn.disabled = btn.dataset.zone === 'prev' ? page === 0 : page === pageCount()-1;
    }
    root?.classList.toggle('vfx-at-start', page === 0);
    root?.classList.toggle('vfx-at-end', page >= pageCount() - 1);
    if (pager) {
      pager.innerHTML =
        '<b>' + String(page + 1).padStart(2, '0') + '</b> / ' + String(pageCount()).padStart(2, '0');
      pager.hidden = pageCount() < 2;
    }
  };

  /* ---------------- 背景 / 焦点框 / 视频 ---------------- */

  const paintBg = (): void => {
    const poster = cards[index]?.getAttribute('data-poster');
    if (!poster || bgLayers.length < 2) {
      for (const layer of bgLayers) layer.classList.remove('is-on');
      return;
    }
    const incoming = bgLayers[bgTurn % 2];
    const outgoing = bgLayers[(bgTurn + 1) % 2];
    incoming.style.backgroundImage = 'url(' + poster + ')';
    incoming.classList.add('is-on');
    outgoing.classList.remove('is-on');
    bgTurn += 1;
  };

  const moveFocus = (animate = true): void => {
    const card = cards[index];
    if (!focus) return;
    if (!card || card.classList.contains('is-offpage')) {
      focus.classList.remove('is-on');
      return;
    }

    const apply = (): void => {
      focus.style.transform = 'translate(' + card.offsetLeft + 'px, ' + card.offsetTop + 'px)';
      focus.style.width = card.offsetWidth + 'px';
      focus.style.height = card.offsetHeight + 'px';
    };

    if (!animate) focus.style.transition = 'none';
    apply();
    focus.classList.add('is-on');

    requestAnimationFrame(() => {
      requestAnimationFrame(apply);
    });

    if (!animate) {
      void focus.offsetWidth;
      focus.style.transition = '';
    }
  };

  const syncVideo = (): void => {
    for (const [i, card] of cards.entries()) {
      const video = card.querySelector('video');
      const src = card.getAttribute('data-src');
      if (!video || !src) continue;
      if (i === index) {
        if (!video.getAttribute('src')) video.src = src;
        void video.play().catch(() => {
          /* 静音自动播放一般能成，被拦就停在封面 */
        });
      } else if (!video.paused) {
        video.pause();
      }
    }
  };

  /* ---------------- 选中某张 ---------------- */

  const goTo = (i: number): void => {
    if (!cards.length) return;
    const next = Math.max(0, Math.min(cards.length - 1, i));
    if (next === index && isOpen) return;
    index = next;
    slots.set(channelId, index);
    if (isOpen && !pending) history.replaceState(history.state, '', channelUrl(channelId, index));

    for (const [k, card] of cards.entries()) card.classList.toggle('is-on', k === next);

    renderPage();
    if (grid?.contains(document.activeElement)) cards[index]?.focus({ preventScroll:true });
    syncVideo();
    paintBg();
    moveFocus();

    const item = channels[channelId]?.items[next];
    if (item) onSelect?.(item, next);
  };

  const goPage = (delta: number): void => {
    const page = Math.floor(index / pageSize) + delta;
    if (page < 0 || page >= pageCount()) return;
    goTo(page * pageSize);
  };

  /* ---------------- 播放层 ---------------- */

  let playerOpen = false;
  let playerHideTimer = 0;

  let zoom: Animation | undefined;
  function zoomVideo(opening:boolean) {
    if (!player || reduced()) return;
    const card = cards[index];
    if (!card) return;
    const v = player.video;
    zoom?.cancel();
    const a = card.getBoundingClientRect(), b = v.getBoundingClientRect();
    if (!b.width || !b.height) return;
    const dx = a.x + a.width/2 - b.x - b.width/2;
    const dy = a.y + a.height/2 - b.y - b.height/2;
    const ratio = Math.min(a.width/b.width, a.height/b.height);
    zoom = v.animate([{transform:'translate('+dx+'px,'+dy+'px) scale('+ratio+')'}, {transform:'none'}],
      {duration:opening?350:250,direction:opening?'normal':'reverse',easing:opening?'cubic-bezier(.17,.78,.22,1)':'ease-in'});
  }
  const openPlayer = (src: string): void => {
    if (!player) return;
    window.clearTimeout(playerHideTimer);
    playerOpen = true;
    cards[index].classList.add('is-screening');
    document.documentElement.classList.add('is-vfx-playing');
    player.box.hidden = false;
    void player.box.offsetWidth;
    player.box.classList.add('is-on');
    const preview = cards[index].querySelector('video');
    preview?.pause();
    player.video.poster = preview?.poster || '';
    player.video.src = src;
    zoomVideo(true);
    void player.video.play().catch(() => {
      /* 点开就算手势 */
    });
  };

  const closePlayer = (): void => {
    if (!player || !playerOpen) return;
    playerOpen = false;
    document.documentElement.classList.remove('is-vfx-playing');
    zoomVideo(false);
    player.box.classList.remove('is-on');
    player.video.pause();
    playerHideTimer = window.setTimeout(() => {
      if (playerOpen || !player) return;
      for (const card of cards) card.classList.remove('is-screening');
      player.box.hidden = true;
      player.video.removeAttribute('src');
      player.video.load();
      if (isOpen) syncVideo();
    }, 255);
  };

  player?.box.addEventListener('click', (event) => {
    if (event.target === player.box) closePlayer();
  });

  /* ---------------- 开 / 关 ---------------- */

  function cancelSwitch() {
    clearTimeout(swapTimer);
    clearTimeout(settleTimer);
    pending = '';
    root?.classList.remove('is-vfx-switch-out','is-vfx-switch-in','is-rail-hidden');
  }

  function traceTile(start: DOMRect | undefined) {
    const dest = grid?.getBoundingClientRect();
    if (!start?.width || !dest?.width || reduced()) return;
    const frame = document.createElement('div');
    frame.className = 'channel-trace';
    document.body.append(frame);
    const dims = (box:DOMRect) => ({left:box.left+'px',top:box.top+'px',width:box.width+'px',height:box.height+'px'});
    const flight = frame.animate([{...dims(start),opacity:.85},{...dims(dest),opacity:0}],
      {duration:350,easing:'cubic-bezier(.22,.76,.2,1)',fill:'both'});
    flight.onfinish = () => frame.remove();
  }

  const open = (id: string, animate = true): void => {
    const channel = channels[id];
    if (!channel || playerOpen || (animate && isOpen && (pending || channelId) === id)) return;
    const wasOpen = isOpen;
    const start = tileFor(id)?.getBoundingClientRect();
    const moving = animate && useMotion2 && !reduced();
    clearTimeout(closeTimer);
    cancelSwitch();
    root?.classList.remove('is-vfx-closing');
    root?.classList.toggle('is-vfx-instant', !moving);
    if (!wasOpen) {
      isOpen = true;
      if (hero) hero.inert = true;
      const actionRow = root?.querySelector<HTMLElement>('.ar-actions');
      if (actionRow) actionRow.inert = true;
      root?.classList.add('is-vfx');
      if (legend) legend.hidden = false;
      if (crumbs) crumbBackup = crumbs.host.innerHTML;
    }
    const pos = animate ? slots.get(id) ?? 0 : Math.max(0,parseInt(new URL(location.href).searchParams.get('card') || '1',10)-1 || 0);
    const commit = () => {
      pending = '';
      channelId = id;
      const url = channelUrl(id,pos);
      if (!wasOpen && animate) history.pushState({archive:true},'',url);
      else history.replaceState(history.state,'',url);
      if (crumbs) {
        crumbs.host.innerHTML = crumbBackup;
        crumbs.host.insertAdjacentHTML('beforeend', crumbs.html(channel));
      }
      for (const old of cards) old.querySelector('video')?.pause();
      renderChannel(channel);
      index = -1;
      goTo(pos);
      onToggle?.(true, channel);
      const tile = tileFor(id);
      if (tile && innerWidth <= 900) tile.scrollIntoView({block:'nearest',inline:'nearest'});
      if (animate) cards[index]?.focus({preventScroll:true});
      grid?.closest('[data-vfx]')?.setAttribute('aria-label', channel.title || id);
    };
    if (moving && wasOpen && id !== channelId) {
      const order = [...(root?.querySelectorAll('[data-tile]') ?? [])].map(tile => tile.getAttribute('href')?.slice(1));
      const dir = order.indexOf(id) > order.indexOf(channelId) ? 1 : -1;
      root?.style.setProperty('--switch-x', (dir*34)+'px');
      pending = id;
      root?.classList.add('is-vfx-switch-out');
      swapTimer = window.setTimeout(() => {
        root?.classList.remove('is-vfx-switch-out');
        commit();
        root?.classList.add('is-vfx-switch-in');
        settleTimer = window.setTimeout(cancelSwitch, SWITCH_IN_MS);
      }, SWITCH_OUT_MS);
      return;
    }
    commit();
    if (!wasOpen && moving) {
      traceTile(start);
      root?.classList.add('is-rail-hidden');
      settleTimer = window.setTimeout(cancelSwitch,90);
    }
    if (!animate) { moveFocus(false); requestAnimationFrame(()=>root?.classList.remove('is-vfx-instant')); }
  };

  const close = (): void => {
    if (!isOpen) return;
    if (playerOpen) { closePlayer(); return; }
    isOpen = false;
    cancelSwitch();
    root?.classList.remove('is-vfx-instant');
    if (hasParam()) {
      if (history.state?.archive) history.back();
      else history.replaceState(null,'',parentPath);
    }
    const finish = () => {
      root?.classList.remove('is-vfx','is-vfx-closing');
      if (hero) hero.inert = false;
      const actionRow = root?.querySelector<HTMLElement>('.ar-actions');
      if (actionRow) actionRow.inert = false;
      if (legend) legend.hidden = true;
      if (crumbs) crumbs.host.innerHTML = crumbBackup;
      for (const card of cards) card.querySelector('video')?.pause();
      const tile = tileFor(channelId);
      tile?.focus({preventScroll:true});
      if (tile && innerWidth <= 900) requestAnimationFrame(() => tile.scrollIntoView({block:'nearest',inline:'center'}));
    };
    if (useMotion2 && !reduced()) {
      root?.classList.add('is-vfx-closing');
      closeTimer = window.setTimeout(finish,CLOSE_MS);
    } else finish();
  };

  back?.addEventListener('click', event => {
    if (!root?.classList.contains('is-vfx') || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    event.stopPropagation();
    close();
  });
  window.addEventListener('pageshow', () => {
    for (const card of cards) card.classList.remove('is-confirmed');
  });

  /* ---------------- 事件 ---------------- */

  for (const zone of document.querySelectorAll<HTMLElement>('[data-zone]')) {
    zone.addEventListener('click', (event) => {
      event.stopPropagation();
      goPage(zone.dataset.zone === 'next' ? 1 : -1);
    });
  }

  document.querySelector('[data-backdrop]')?.addEventListener('click', () => close());
  document.querySelector('[data-vfx-close]')?.addEventListener('click', () => close());

  /* 点空白处返回：除了这些"有自己活儿"的，点哪儿都返回 */
  document.addEventListener('click', (event) => {
    if (!isOpen) return;
    const target = event.target as Element | null;
    if (!target) return;
    if (
      target.closest('.ws-vfx-card') ||
      /* 频道方块：作品页是 .ws-tile、文章页是 .ar-tile，都带 data-tile */
      target.closest('[data-tile]') ||
      target.closest('.ws-tile') ||
      target.closest('.ar-tile') ||
      target.closest('.ws-vfx-zone') ||
      target.closest('.ws-vfx-legend') ||
      target.closest('[data-player]') ||
      target.closest('.site-header')
    ) {
      return;
    }
    close();
  });

  window.addEventListener('keydown', (event) => {
    if (event.defaultPrevented || !isOpen || document.fullscreenElement) return;
    if (pending && ['Enter',' ','ArrowRight','ArrowLeft','ArrowUp','ArrowDown'].includes(event.key)) {event.preventDefault();return;}
    if (event.key === 'Escape') {
      if (event.repeat) return;
      event.preventDefault();
      if (playerOpen) {
        closePlayer();
        return;
      }
      close();
    }
    /* 播放层开着时，方向键交给视频自己（快进 / 快退），别切卡片 */
    if (playerOpen) return;
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      const step = matchMedia('(max-width: 600px)').matches ? 1 : 2;
      goTo(index + (event.key === 'ArrowDown' ? step : -step));
      return;
    }
    if (event.key === 'Enter' && (event.target as Element)?.closest('[data-tile]')) return;
    if ((event.key === 'Enter' || (event.key === ' ' && (event.target as Element)?.closest('[data-card]'))) &&
        !(event.target as Element)?.closest('.site-header,button')) {
      event.preventDefault();
      if (!event.repeat) cards[index]?.click();
      return;
    }

    if (event.key === 'ArrowRight') {
      event.preventDefault();
      goTo(index + 1);
    }
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      goTo(index - 1);
    }
  });

  window.addEventListener('popstate', () => {
    if (playerOpen) closePlayer();
    if (hasParam()) {
      const wanted = new URLSearchParams(location.search).get('ch') ?? channelId;
      if (channels[wanted]) open(wanted, false);
      else if (channelId && channels[channelId]) open(channelId, false);
    } else {
      close();
    }
  });

  window.addEventListener('resize', () => {
    if (isOpen) moveFocus(false);
  });

  /* 带参数直达：直接是存档态，不演展开 */
  if (hasParam()) {
    const wanted = new URLSearchParams(location.search).get('ch');
    const first = wanted && channels[wanted] ? wanted : Object.keys(channels)[0];
    if (first) open(first, false);
  }

  return {
    get opened() {
      return isOpen;
    },
    get index() {
      return index;
    },
    get channelId() {
      return channelId;
    },
    open,
    close,
    goTo,
    goPage,
  };
}
