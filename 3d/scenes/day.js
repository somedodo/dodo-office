// scenes/day.js — 白天版（原来的 ?day=1）：奶油暖色、无点光、普通混合的全息屏。画面和迁移前逐像素一致。
import { buildOffice, drawStamp, svg } from './kit.js';

export default {
  id: 'day', name: 'Day Shift', icon: svg('<circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/>'),
  accent: '#ffb347', shift: 'DAY SHIFT',
  tone: 'light',
  look: {
    background: '#f3e6cf', exposure: 1.05, bloom: { strength: .14, radius: .45, threshold: .95 }, fog: null,
    hemi: ['#fff1dc', '#a8825e', 1.55], key: ['#ffe2c0', 2.5], fill: ['#ffd8b0', .5], points: [],
  },
  ui: { cls: 'day', bodyBg: '#e7e3dc' },
  orbs: null, mail: null,
  keyGlow: '#ff6a1a',   // 按键辉光 / 涟漪色：主色 #ffb347 在奶油墙前太淡，压深一档
  keys: 'membrane',   // 按键音：白天办公室的薄膜键盘（keysound.js）
  labels: { ink: '#2a1e22', ticker: ['#2a2430', '#ffd24a'], glow: .4 },
  tags: { style: 'legacy', light: true },   // 标签主题：白天版 —— 名牌照旧是角色色胶囊；状态签 / 纸飞机签用白天版的奶油底 + 深色字（和左下角状态条、粒子球想法签同一套）
  stamp: { label: 'DAY SHIFT', draw: (c, S) => drawStamp(c, S, { shape: 'rect', ink: '#c4643f', top: 'SUNNY SIDE · FLOOR 1', bottom: 'COFFEE ✓ PLANTS ✓', mid: 'DAY SHIFT', date: '09:00', icon: (c, x, y, r) => { c.beginPath(); c.arc(x, y, r * .55, 0, 6.283); c.fill(); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; c.beginPath(); c.moveTo(x + Math.cos(a) * r * .8, y + Math.sin(a) * r * .8); c.lineTo(x + Math.cos(a) * r * 1.15, y + Math.sin(a) * r * 1.15); c.stroke(); } } }) },
  async build(ctx) {
    const OF = await buildOffice(ctx.root, { step: ctx.step, night: false, rightWall: ctx.rightWall });
    return { dyn: OF.dyn, stations: OF.stations, stats: OF.stats };
  },
};
