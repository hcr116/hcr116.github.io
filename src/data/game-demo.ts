/**
 * 游戏 DEMO（GAME DEMO）的条目
 * ------------------------------------------------------------------
 * 和 src/data/vfx.ts 一个套路：视频在 public/video/game-demo/，
 * 由 scripts/vfx.mjs 压出来（或手动 ffmpeg），压完把文件名抄到这里。
 *
 *   node scripts/vfx.mjs "<源目录>" --out public/video/game-demo --crf 28
 *
 * 显示规则：格子下写 `date`，标题写 `label`；点开全屏播放（走 archive.ts 的播放层）。
 * `note` 现在卡片上不显示，留给以后做详情页用。
 */

export type GameDemoItem = {
  /** 编号，显示成 DEMO 01 */
  id: string;
  /** 时间 */
  date: string;
  /** 标题 */
  label: string;
  /** 一行说明：这是什么 / 解决什么问题 */
  note: string;
  /** 时长标签 */
  dur: string;
  /** 视频路径 */
  src: string;
  /** 封面 */
  poster: string;
  /** 文件是否已经到位 */
  ready: boolean;
};

export const gameDemoItems: GameDemoItem[] = [
  {
    id: '01',
    date: '2026年12月',
    label: '立体书',
    note: '待补：怎么做的',
    dur: '0:17',
    src: '/video/game-demo/popup-book.mp4',
    poster: '/video/game-demo/popup-book.jpg',
    ready: true,
  },
  {
    id: '02',
    date: '2026年12月',
    label: '棋盘 Boss',
    note: '待补：怎么做的',
    dur: '0:52',
    src: '/video/game-demo/boss-chess.mp4',
    poster: '/video/game-demo/boss-chess.jpg',
    ready: true,
  },
];

/** 已经到位的条目数（作品页那句「已导入 N 个」用它） */
export function countGameDemo(): number {
  return gameDemoItems.filter((v) => v.ready && v.src).length;
}
