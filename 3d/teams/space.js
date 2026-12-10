// teams/space.js — 太空团队「Dodo Orbital」：任务控制 + 在轨值班（2026-12-10 起替换退役的视频团队，注册表里排第一 = 默认团队）。
// 场景：现成的太空舱 Orbital Watch（scenes/space.js，美术设定 scenes/space-artbible.md：被剖开的空间站舱段悬在地球边上、值夜班；E 飞出去看地球、F 天底穹顶窗）。
// 角色在 space-crew.js（Q 版、头部全盖住不露头发：头盔 / Snoopy 通讯帽 / 兜帽 / 头巾 / 毛线帽；IVA 工装 + DODO ORBITAL 任务徽章 + 名牌布条）；屏幕内容在 space-screens.js；
// 命令栏 / 演出 / 卡片在 space-desk.js（/iss 空间站在哪 · /launch 近期发射 · /neo 近地小行星 · /sun 太空天气 → 后端 live/spacedesk.py）。派活关键词 ~/.ai-office/roles-space.json（源文件 live/roles-space.json）。
// 工位、站位、走位、键盘、屏幕、纸飞机全部复用同一套机制 —— 只换人、换屏幕内容、换派活关键词。
import { SPACE_MAKERS } from './space-crew.js';
import { DRAW, drawCici, drawCode, drawCodeHead, GEN_SPACE, PAL_SPACE } from './space-screens.js';
import { route, run } from './space-desk.js';
const svg = b => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${b}</svg>`;

// 每个工位坐谁：name 短名（全息屏 / 任务板 / 超大屏）、full 全名、nick 外号、title 英文头衔、cn 中文头衔、h 头顶高度（未缩放，给标签定位）
// limb = 打字时伸出来的前臂颜色（= 袖子），tagCol = 名牌底色，tint = 全息屏 / 任务板 / 超大屏上的个人色
const R = {
  dodo: { name: 'Dodo', full: 'Dodo', title: 'Flight Director', cn: '飞行总监 · 总调度（Claude 拍板）', h: 2.6, limb: '#1f2a44', tagCol: '#c4643f', tint: '#ff9a4a' },
  mireya: { name: 'Amara', full: 'Amara Okoye', nick: 'CDR', title: 'Mission Commander', cn: '指令长', h: 2.7, limb: '#7aaed2', tagCol: '#2c5d87', tint: '#9fd0ff' },
  cici: { name: 'Yuki', full: 'Yuki Sato', nick: 'Hohmann', title: 'Orbital Mechanics', cn: '轨道力学', h: 1.85, limb: '#2c3b5e', tagCol: '#b85f0a', tint: '#ff8a3a' },
  diandian: { name: 'Leo', full: 'Leo Marchetti', nick: 'Loud & Clear', title: 'CAPCOM', cn: 'CAPCOM 通信', h: 2.3, limb: '#1f2a44', tagCol: '#2a7a4a', tint: '#86ffc0' },
  eva: { name: 'CASE-3', full: 'CASE-3', nick: 'Gyro', title: 'Guidance & Navigation', cn: '制导导航', h: 4.4, limb: '#dfe4ea', tagCol: '#3a4f6e', tint: '#8ff0ff' },
  grey: { name: 'Ingrid', full: 'Ingrid Halvorsen', nick: 'No-Go', title: 'Range Safety & Flight Rules', cn: '飞行安全', h: 4.95, limb: '#1f2a44', tagCol: '#a8322a', tint: '#ff9a8a' },
  xiaoshan: { name: 'Pip', full: 'Pip Navarro', nick: 'Logbook', title: 'Mission Log', cn: '任务日志发布', h: 1.75, limb: '#dfe4ea', tagCol: '#b04a7a', tint: '#ff9ad6' },
  bully: { name: 'Otto', full: 'Otto Brandt', nick: 'Night Pass', title: 'Ground Station · Telemetry', cn: '地面站遥测', h: 5.45, limb: '#1f2a44', tagCol: '#33456e', tint: '#9fb8ff' },
  size: { name: 'Noor', full: 'Noor Haddad', nick: 'Kp', title: 'Planetary Science & Space Weather', cn: '行星科学 · 太空天气', h: 2.4, limb: '#dfe4ea', tagCol: '#24506e', tint: '#ffd36a' },
};
const cnShort = r => r.cn.split(/[ （]/)[0];
const roster = Object.fromEntries(Object.entries(R).map(([k, r]) => [k, { ...r, make: SPACE_MAKERS[k], tag: `${r.name} · ${k === 'dodo' ? '飞行总监' : r.cn}` }]));

export default {
  id: 'space', name: 'Dodo Orbital', cn: '太空团队', tagline: 'Mission control · night shift in low Earth orbit',
  accent: '#4fb4ff',   // 太空蓝（12-10 Evan：保留蓝色）：和金融的琥珀、基因的青绿、游戏的血月红都拉开
  icon: svg('<ellipse cx="12" cy="12" rx="9.5" ry="4.2" transform="rotate(-28 12 12)"/><circle cx="12" cy="12" r="2.6"/><path d="M18.6 5.4l1.6-1.6M17.4 4.6l3 3"/>'),
  scenes: ['space'], defaultScene: 'space',
  roster,
  overrides: {
    names: { ...Object.fromEntries(Object.entries(R).map(([k, r]) => [k, r.name])), orbs: 'Probes' },
    jobs: { ...Object.fromEntries(Object.entries(R).map(([k, r]) => [k, `${r.title} · ${cnShort(r)}`])), orbs: 'Deep-space probes · research', dodo: 'Flight Director · 飞行总监' },
    limb: Object.fromEntries(Object.entries(R).map(([k, r]) => [k, r.limb])),
    tagCol: Object.fromEntries(Object.entries(R).map(([k, r]) => [k, r.tagCol])),
    tint: { ...Object.fromEntries(Object.entries(R).map(([k, r]) => [k, r.tint])), orbs: '#b8d8ff' },
  },
  // 背墙任务板：一格一个岗位（一条命令的先后：地面站接上信号 → 轨道 → 通信 → 制导 → 科学 → 乘组 → 飞行安全 → 深空探测器 → 日志发布）
  stages: [['TRACK', 'bully', '#9fb8ff'], ['ORBIT', 'cici', '#ff8a3a'], ['COMMS', 'diandian', '#86ffc0'], ['GNC', 'eva', '#8ff0ff'], ['SCIENCE', 'size', '#ffd36a'], ['CREW', 'mireya', '#9fd0ff'], ['RANGE', 'grey', '#ff9a8a'], ['PROBES', 'orbs', '#b8d8ff'], ['LOG', 'xiaoshan', '#ff9ad6']],
  // @全体成员：[名字, 岗位, description 开头的关键词, 英文]（关键词和 roles-space.json 对得上）
  crewAll: [['Amara Okoye', '指令长', '指令长', 'mission commander'], ['Yuki Sato', '轨道力学', '轨道', 'orbit'], ['Leo Marchetti', 'CAPCOM 通信', '通信', 'comms'], ['CASE-3', '制导导航', '制导', 'guidance'], ['Noor Haddad', '行星科学 · 太空天气', '行星', 'planetary science'], ['Ingrid Halvorsen', '飞行安全', '安全', 'range safety'], ['Otto Brandt', '地面站遥测', '遥测', 'telemetry'], ['Pip Navarro', '任务日志发布', '日志', 'mission log'], ['探测器 Probes', '深空探测 · 资料调研', '调研', 'research']],
  // 客厅闲聊（宇航员 / 飞控的梗；同一对人坐得近：Amara·Dodo、Pip·Leo、Ingrid·Leo）
  chat: { mireya: ['GO or NO-GO?', 'copy that.', 'suit up at 6', 'nice burn.'], xiaoshan: ['log posted ✓', 'Veggie pic!', 'GMT, not local', 'blog at 14Z'], diandian: ['loud and clear', 'LOS in 2', 'say again?', 'Houston, copy'], dodo: ['all consoles GO', 'quiet pass', 'Flight copies', '🛰️'], grey: ['NO-GO.', 'rule A2-12', 'winds 31 kt…', 'range is clear'] },
  screens: { draw: DRAW, cici: drawCici, code: drawCode, codeHead: drawCodeHead, tint: Object.fromEntries(Object.entries(R).map(([k, r]) => [k, r.tint])) },
  scroll: { gen: GEN_SPACE, pal: PAL_SPACE },
  hint: '/iss 空间站在哪 · /launch 近期发射 · /neo 近地小行星 · /sun 太空天气 — or tell Dodo…   @council 开参谋会 · @全体成员 全员干活',
  commands: { space: true },
  route, run,   // chat.js：命令栏先问团队包认不认（/iss /launch /neo /sun），认得就交给 space-desk.js
  logo(c, S) {   // 换公司时屏幕中央那张卡上的标志：一个倾斜的轨道椭圆 + 中间一颗蓝地球 + 轨道上一颗小卫星
    c.lineCap = 'round'; c.lineJoin = 'round';
    c.fillStyle = '#3f7fd8'; c.beginPath(); c.arc(S * .5, S * .52, S * .15, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#86d0a0'; c.beginPath(); c.ellipse(S * .46, S * .48, S * .05, S * .07, .5, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#4fb4ff'; c.shadowColor = '#4fb4ff'; c.shadowBlur = S * .05; c.lineWidth = S * .045;
    c.beginPath(); c.ellipse(S * .5, S * .52, S * .38, S * .14, -.42, 0, Math.PI * 2); c.stroke(); c.shadowBlur = 0;
    const a = -.9, x = S * .5 + Math.cos(a) * S * .38 * Math.cos(-.42) - Math.sin(a) * S * .14 * Math.sin(-.42), y = S * .52 + Math.cos(a) * S * .38 * Math.sin(-.42) + Math.sin(a) * S * .14 * Math.cos(-.42);
    c.save(); c.translate(x, y); c.rotate(-.42); c.fillStyle = '#e8eef6'; c.fillRect(-S * .035, -S * .025, S * .07, S * .05); c.fillStyle = '#8ff0ff'; c.fillRect(-S * .11, -S * .015, S * .065, S * .03); c.fillRect(S * .045, -S * .015, S * .065, S * .03); c.restore();
  },
};
