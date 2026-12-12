// scenes/neon.js — 夜班霓虹（默认场景）：原来 main.js / office3d.js 里 night=true 的那一套原样迁过来，画面和迁移前逐像素一致。
import { buildOffice, drawStamp, svg } from './kit.js';

export default {
  id: 'neon', name: 'Night Shift', icon: svg('<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/><path d="M17 3v3M15.5 4.5h3"/>'),
  accent: '#ff6ad0', shift: 'NIGHT SHIFT',
  tone: 'dark',
  look: {
    background: '#07061a', exposure: 1.16, bloom: { strength: .38, radius: .45, threshold: .82 }, fog: null,
    hemi: ['#7a6ad8', '#1e1238', 1.35], key: ['#8ea8ff', .8], fill: ['#ff6ad0', .3],
    points: [   // 全息屏和机柜是夜里的光源
      { color: '#ff6ab8', intensity: 6, distance: 6, pos: [-5.8, 2.4, .4] },    // Mireya / Cici 的粉蓝屏
      { color: '#5dffd0', intensity: 6, distance: 6, pos: [2.6, 2.6, .4] },     // Dot / Eva 的青绿屏
      { color: '#4d7dff', intensity: 8, distance: 9, pos: [-1.1, 3.0, -5.6] },  // 流水线大屏
      { color: '#3aff8a', intensity: 4, distance: 5, pos: [10.0, 1.8, 4.2] },   // 服务器柜
      { color: '#b48cff', intensity: 5, distance: 7, pos: [9.2, 2.6, -3.6] },   // Mr. Grey / SIZE
      { name: 'council', color: '#7af0ff', intensity: 3, distance: 8, pos: [-8.35, 3.9, -4.6] },  // 左后角：参谋席 GPT / Gemini 的屏（原来老板室的那盏，2026-10-25 老板室拆了）
      { color: '#ffb070', intensity: 6, distance: 7.5, pos: [2.6, 2.5, 5.6] },  // 客厅暖光
    ],
  },
  ui: { bodyBg: '#07061a' },
  orbs: null, mail: null,
  keys: 'mech',   // 按键音：RGB 机械键盘（keysound.js；不写也是 mech）
  labels: { ink: '#7af0ff', ticker: ['#0a0818', '#7af0ff'], glow: .55 },
  tags: null,   // 标签主题：null = 原来的样子（名牌是角色色胶囊、状态签是深色框 + 彩色细边 + 等宽字）
  stamp: { label: 'NIGHT SHIFT', draw: (c, S) => drawStamp(c, S, { shape: 'circle', ink: '#d0307a', top: 'NEON DISTRICT', bottom: 'OPEN ALL NIGHT', mid: 'NIGHT SHIFT', date: '23:41', icon: (c, x, y, r) => { c.beginPath(); c.arc(x, y, r, Math.PI * .25, Math.PI * 1.75); c.arc(x + r * .5, y - r * .2, r * .8, Math.PI * 1.6, Math.PI * .4, true); c.closePath(); c.fill(); } }) },
  async build(ctx) {
    const OF = await buildOffice(ctx.root, { step: ctx.step, night: true, rightWall: ctx.rightWall });
    return { dyn: OF.dyn, stations: OF.stations, stats: OF.stats };
  },
};
