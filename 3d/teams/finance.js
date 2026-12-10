// teams/finance.js — 金融团队「Dodo Capital」（研究股票）。美术设定见 scenes/finance-artbible.md；角色在 finance-crew.js；屏幕内容在 finance-screens.js。
// 工位、站位、走位、键盘、屏幕、纸飞机全部复用视频团队那一套机制 —— 只换人、换场景（交易大厅 trading）、换屏幕内容、换派活关键词（~/.ai-office/roles-finance.json）。
// 命令栏：金融团队激活时，输入股票代码（600519 / AAPL / $TSLA / 00700 / hk00700 / 「分析 600519」…）直接交给本机「炒股分析」（live/stockdesk.py），不经过 Opus。
import { FIN_MAKERS } from './finance-crew.js';
import { DRAW, drawChart, drawQuant, drawQuantHead, GEN_FIN, PAL_FIN } from './finance-screens.js';
const svg = b => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${b}</svg>`;
const K = (c, o, h, l, cl, x) => `<path d="M${x} ${h}v${l - h}"/><rect x="${x - 1.6}" y="${Math.min(o, cl)}" width="3.2" height="${Math.max(1, Math.abs(cl - o))}" rx=".5" fill="${c}"/>`;

// 每个工位坐谁：name 短名（全息屏 / 任务板 / 超大屏）、full 全名、title 英文头衔、cn 中文头衔、tag 名牌（英文名 + 中文头衔）、h 头顶高度（未缩放，给标签定位）
// limb = 打字时伸出来的前臂颜色（= 袖子），tagCol = 名牌底色，tint = 全息屏 / 任务板 / 超大屏上的个人色
const R = {
  dodo: { name: 'Dodo', full: 'Dodo', title: 'Chief Dispatcher', cn: '总调度 · Claude 拍板', h: 2.5, limb: '#1f2a44', tagCol: '#c4643f', tint: '#ff9a4a' },
  mireya: { name: 'Victoria', full: 'Victoria Lang', title: 'Chief Strategist', cn: '首席策略', h: 2.95, limb: '#33363f', tagCol: '#9a2836', tint: '#ff6a5a' },
  cici: { name: 'Kenji', full: 'Kenji Mori', title: 'Technical Analyst', cn: '技术面', h: 1.62, limb: '#2c3a4e', tagCol: '#2a7a4a', tint: '#3cff8a' },
  diandian: { name: 'Ravi', full: 'Ravi Menon', title: 'Macro Strategist', cn: '宏观', h: 2.35, limb: '#6b5a44', tagCol: '#8a6a32', tint: '#ffcf4a' },
  eva: { name: 'Q9', full: 'Q9', title: 'Quant', cn: '量化', h: 4.4, limb: '#3a3f48', tagCol: '#4a505c', tint: '#ffb000' },
  grey: { name: 'Harlan', full: 'Harlan Pike', title: 'Risk & Compliance', cn: '风控合规', h: 5.0, limb: '#1e2840', tagCol: '#2a3756', tint: '#ff5a5a' },
  xiaoshan: { name: 'Lulu', full: 'Lulu Park', title: 'Research Publishing', cn: '研报发布', h: 1.6, limb: '#7b6aa8', tagCol: '#6e5ea0', tint: '#c8a0ff' },
  bully: { name: 'Boris', full: 'Boris Volkov', title: 'Data & Backtest', cn: '数据回测', h: 5.25, limb: '#4d5a3c', tagCol: '#4f5f38', tint: '#7ad08a' },
  size: { name: 'Sana', full: 'Sana Okafor', title: 'Sector Research', cn: '行业研究', h: 2.4, limb: '#8a6a4a', tagCol: '#24847a', tint: '#4fe0c8' },
};
const roster = Object.fromEntries(Object.entries(R).map(([k, r]) => [k, { ...r, make: FIN_MAKERS[k], tag: `${r.name} · ${r.cn}` }]));

export default {
  id: 'finance', name: 'Dodo Capital', cn: '金融团队', tagline: 'Research & strategy desk · Floor 42',
  accent: '#ffb000', icon: svg(K('currentColor', 9, 4, 18, 14, 7) + K('none', 13, 6, 20, 9, 12) + K('currentColor', 7, 3, 15, 11, 17)),
  scenes: ['trading'], defaultScene: 'trading',
  roster,
  // 引擎里各张表的覆盖（main.js 切团队时先还原成视频团队的默认值，再套这里）
  overrides: {
    names: { ...Object.fromEntries(Object.entries(R).map(([k, r]) => [k, r.name])), orbs: 'Orbs' },
    jobs: { ...Object.fromEntries(Object.entries(R).map(([k, r]) => [k, `${r.title} · ${r.cn.split(' ·')[0]}`])), orbs: 'News & Research', dodo: 'Chief Dispatcher · 总调度' },
    limb: Object.fromEntries(Object.entries(R).map(([k, r]) => [k, r.limb])),
    tagCol: Object.fromEntries(Object.entries(R).map(([k, r]) => [k, r.tagCol])),
    tint: { ...Object.fromEntries(Object.entries(R).map(([k, r]) => [k, r.tint])), orbs: '#4fc3ff' },
  },
  // 背墙任务板：一格一个岗位（按一次股票分析的先后：拉数据 → 画图 → 新闻 → 宏观 → 行业 → 量化 → 观点 → 风控 → 研报）
  stages: [['DATA', 'bully', '#7ad08a'], ['CHART', 'cici', '#3cff8a'], ['NEWS', 'orbs', '#4fc3ff'], ['MACRO', 'diandian', '#ffcf4a'], ['SECTOR', 'size', '#4fe0c8'], ['QUANT', 'eva', '#ffb000'], ['VIEW', 'mireya', '#ff6a5a'], ['RISK', 'grey', '#ff5a5a'], ['NOTE', 'xiaoshan', '#c8a0ff']],
  // @全体成员：[名字, 岗位, description 开头的关键词, 英文]（关键词和 roles-finance.json 对得上）
  crewAll: [['Victoria Lang', '首席策略', '首席策略', 'strategy'], ['Ravi Menon', '宏观', '宏观', 'macro'], ['Sana Okafor', '行业研究', '行业研究', 'sector'], ['Kenji Mori', '技术面', '技术面', 'technical'], ['Q9', '量化', '量化', 'quant'], ['Harlan Pike', '风控合规', '风控合规', 'risk'], ['Lulu Park', '研报发布', '研报发布', 'publish'], ['Boris Volkov', '数据回测', '回测', 'backtest'], ['粒子球 Orbs', '新闻检索', '新闻', 'news']],
  // 客厅闲聊（同一对人坐得近：Victoria·Dodo、Lulu·Ravi、Harlan·Ravi）
  chat: { mireya: ['house view: hold', 'thesis first.', 'risk-on?', 'good note'], xiaoshan: ['note is live ✓', '9:30 sharp', 'morning brief?', 'typo-free!'], diandian: ['Fed: patient', 'CPI Tuesday', 'yields +4bp', 'dovish?'], dodo: ['espresso?', 'markets closed', 'good call', '☕'], grey: ['not advice.', 'stop-loss?', 'no orders. ever.', 'noted.'] },
  // 屏幕内容（每个工位画什么）+ 屏幕上的个人色
  screens: { draw: DRAW, cici: drawChart, code: drawQuant, codeHead: drawQuantHead, tint: { ...Object.fromEntries(Object.entries(R).map(([k, r]) => [k, r.tint])) } },
  // 演示 / 忙碌演示时屏幕上滚的生成内容（真活只滚真实记录）
  scroll: { gen: GEN_FIN, pal: PAL_FIN },
  hint: 'Type a ticker — 600519 · AAPL · $TSLA · 00700 — or tell Dodo…   @council 开参谋会 · @全体成员 全员干活',
  commands: { stock: true },
  logo(c, S) {   // 换公司时屏幕中央那张卡上的标志：三根 K 线 + 上扬的折线
    const k = (x, o, h, l, cl, up) => { c.strokeStyle = up ? '#ff4848' : '#3cff8a'; c.lineWidth = S * .025; c.beginPath(); c.moveTo(x, h); c.lineTo(x, l); c.stroke(); c.fillStyle = c.strokeStyle; c.fillRect(x - S * .045, Math.min(o, cl), S * .09, Math.max(S * .02, Math.abs(cl - o))); };
    k(S * .3, S * .62, S * .4, S * .78, S * .5, true); k(S * .5, S * .52, S * .34, S * .66, S * .6, false); k(S * .7, S * .48, S * .2, S * .56, S * .28, true);
    c.strokeStyle = '#ffb000'; c.lineWidth = S * .035; c.lineCap = 'round'; c.beginPath(); c.moveTo(S * .16, S * .72); c.lineTo(S * .4, S * .5); c.lineTo(S * .56, S * .58); c.lineTo(S * .84, S * .24); c.stroke();
  },
};
