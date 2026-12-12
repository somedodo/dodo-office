// office3d.js — AI 办公室布景（定稿：阵容一为底 + 流水线大屏 + 参谋席；全部英文）。原来的蜘蛛轨道网 / 蛛丝 / 网结 / 锚丝已删（换成 orbs3d.js 的粒子球），旧版在 _bak-spider/。
// 房间：x -12..12，z -7..7.5，地面 y=0；背墙在 z=-7、左墙在 x=-12，正视角时右墙在 x=12（剖面玩具屋：前面不砌墙，镜头正对房间略俯视；?iso=1 时不砌右墙，镜头从右前上方斜俯视）。
// 静态件全部放进 ST 组，最后 bake() 按材质合并成少数几个网格；会动的件单独放进 scene，返回给 main.js 驱动。
// 全息屏不在这里（holo3d.js），这里只给出每块全息屏的位置 HOLO_AT。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mat } from './cast3d.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { textTex } from './props3d.js';
import { buildCouncilDeck, NEON_DECK, DAY_DECK } from './scenes/council-deck.js';

const TAU = Math.PI * 2;
// 把 parent 里第 n0 个之后新加的子物体整体平移（家具按原来的绝对坐标搭，搭完挪到新站位）
export function shiftNew(parent, n0, dx, dz) { for (const c of parent.children.slice(n0)) { c.position.x += dx; c.position.z += dz; } }
export const FONT = { round: 'Fredoka,"Avenir Next",sans-serif', sans: '"Avenir Next","Helvetica Neue",Arial,sans-serif', cond: '"Avenir Next Condensed","Avenir Next",sans-serif', mono: 'Menlo,Monaco,monospace' };
const INK = '#1b1422';

// 布景用的圆角方块：圆角细分 2 段（家具离镜头远，看不出差别，三角形少一大半）
const rbox = (w, h, d, r, m) => { const o = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, Math.min(w, h, d) < .3 ? 1 : 2, Math.min(r, w / 2, h / 2, d / 2)), m);   // 小件圆角只分 1 段（和 scenes/kit.js 一样）
  o.castShadow = o.receiveShadow = true; return o; };

// ===================== 站位（2026-10-25 重新规划）=====================
// 四个区一眼分得清：左后角「参谋角」（小圆桌）· 中间「创作排」（往右、往后挪，背墙中段留白）· 前排正中「Dodo」· 右前「客厅」。
// 创作排和前排之间留一条 ≥2 m 的通道（z ≈ 2–4）。全景里创作排的屏和参谋角互不遮挡（自查：屏幕空间重叠 0 px²）。
//
// 二楼参谋席（外部 AI：GPT / Gemini / Qwen / Grok；2026-10-25 Evan 从两个样板里挑定的方案 B）：
//   沿背墙左段一层挑台（台面高 y），四人在楼上一字排开、一人一张小桌 + 背墙上一块自己的屏；楼梯沿左墙下来；楼下地面全空，挑台下面靠墙摆一排场景自己的东西（档案柜 / 储物格 / 书架…）。
//   每人一个专属色（屏框、名牌、桌上道具都用它）：GPT 绿青、Gemini 蓝紫、Qwen 紫、Grok 银。家具由 scenes/council-deck.js 按场景风格搭。
export const COUNCIL = {
  y: 2.4, deck: { x0: -11.95, x1: -4.75, z0: -7, z1: -5.25 },
  seat: { gpt: [-10.95, -6.15], gemini: [-9.35, -6.15], qwen: [-7.75, -6.15], grok: [-6.15, -6.15] },
  scr: { y: 4.08, z: -6.8, w: 1.36, h: .74 }, kbD: .53, deskD: .55,
  stair: { n: 8, run: .46, w: .95 },
  col: { gpt: '#22d3a6', gemini: '#6f86ff', qwen: '#a45cff', grok: '#c9d1dc' }, col2: { gpt: '#7af0d0', gemini: '#b07aff', qwen: '#d4a8ff', grok: '#ffffff' },
  label: { gpt: 'GPT · CODEX', gemini: 'GEMINI', qwen: 'QWEN · LOCAL', grok: 'GROK' },
};
// 参谋 k 面前 d 米处（键盘 / 桌子）；y = 挑台面
export const councilAt = (k, d = COUNCIL.kbD) => { const [x, z] = COUNCIL.seat[k]; return { x, z: z + d, ry: 0, sx: x, sz: z, y: COUNCIL.y }; };
// 创作排：相对原来（2026-10-21 定稿）的位置整体平移 [dx, dz]（家具文件里原来的绝对坐标一律过 crewX / crewZ）
export const CREW_SHIFT = { mireya: [2.0, -.5], cici: [.95, -.5], diandian: [0, -.5], eva: [0, -.5] };
export const crewX = (k, x) => x + CREW_SHIFT[k][0], crewZ = (k, z) => z + CREW_SHIFT[k][1];
// 每块全息屏的位置：[x, y(中心), z, 宽, 高, ry]
export const HOLO_AT = {
  dodo: [-1.5, 2.2, 4.3, 1.7, 1.0, 0],   // 2026-10-25 低一点、小一号：全景里不再挡住后面创作排的人
  mireya: [crewX('mireya', -7.4), 2.75, crewZ('mireya', -.5), 2.0, 1.25, 0],
  cici: [crewX('cici', -3.55), 2.65, crewZ('cici', -.5), 2.0, 1.25, 0],
  diandian: [crewX('diandian', .5), 2.75, crewZ('diandian', -.5), 2.0, 1.25, 0],
  eva: [crewX('eva', 4.6), 3.35, crewZ('eva', -.5), 2.4, 1.35, 0],
  grey: [7.9, 2.55, -5.3, 1.6, 1.1, .3],
  size: [11.0, 2.45, -2.9, 1.5, 1.0, -.35],
  xiaoshan: [-6.75, 1.95, 4.5, .82, 1.4, .25],
  bully: [10.1, 3.45, 4.0, 1.4, .8, -.5],
  // 二楼参谋席：每人背后墙上一块自己的屏（见 COUNCIL）
  ...Object.fromEntries(['gpt', 'gemini', 'qwen', 'grok'].map(k => [k, [COUNCIL.seat[k][0], COUNCIL.scr.y, COUNCIL.scr.z, COUNCIL.scr.w, COUNCIL.scr.h, 0]])),
};
export const ADVISORS = ['gpt', 'gemini', 'qwen', 'grok'];
// 每个人站哪（工位）：和 buildOffice 里 S(...) 一模一样；场景自己造家具时（比如太空）直接用这张表，保证角色、键盘、走位都对得上
// （Evan 不在这里：他是坐在屏幕前看办公室的人，不是员工 —— 2026-10-25 老板室和他的角色一起拆掉了）
const _st = (k, x, z, ry) => ({ x: crewX(k, x), z: crewZ(k, z), ry, y: 0 });
export const STATIONS = {
  grey: { x: 9.7, z: -4.9, ry: -.15, y: 0 }, size: { x: 10.55, z: -1.95, ry: -.35, y: 0 }, dodo: { x: -1.6, z: 5.3, ry: 0, y: 0 },
  ...Object.fromEntries(ADVISORS.map(k => [k, { x: COUNCIL.seat[k][0], z: COUNCIL.seat[k][1], ry: 0, y: COUNCIL.y }])),
  mireya: _st('mireya', -7.3, .45, .2), cici: _st('cici', -3.55, 1.35, -.35), diandian: _st('diandian', .45, .65, .15), eva: _st('eva', 4.6, .45, -.05),
  xiaoshan: { x: -8.0, z: 5.0, ry: .3, y: .5 }, bully: { x: 7.9, z: 5.1, ry: -.25, y: .5 },
};
export const PIPE = { x: -1.1, y: 3.74, z: -6.9, w: 7.2, h: 2.16 };      // 流水线大屏（缩小一号、往上挪：底下留给参谋席）
export const WEBWIN = { x: 6.2, y: 3.0, z: -6.92, w: 3.0, h: 1.8 };     // 互联网窗 Research Port（粒子球做调研时拉一缕粒子流进去）

// opts：night（基础色板：夜班霓虹 / 白天）、rightWall（正视角补右墙）、
//       shell=false（不砌地板 / 墙 / 窗 / 霓虹灯带——场景自己造外壳，比如太空舱）、plants=false（不摆盆栽）、
//       P（覆盖色板：floor/plank/wall/wall2/trim/base/desk/deskLeg/sky）、skin（覆盖家具配色，键名见下面 K('…') 调用）、mat（覆盖材质参数：{ desk: { rough, metal } … }）
// 第一个参数是容器（场景模块的 root 组）：所有网格都挂在它下面，场景卸载时整组 dispose。
// step（可选）：分帧构建用的让步函数（scenes/kit.js 的 slicer），每搭完一片 await 一下，别一口气卡住一帧。
export async function buildOffice(scene, { night = true, rightWall = false, shell = true, plants = true, P: Pover = null, skin = null, step = null } = {}) {
  const Y = async () => { if (step) await step(); };
  const K = (k, d) => (skin && skin[k] !== undefined ? skin[k] : d);
  const ST = new THREE.Group(); scene.add(ST);
  const MC = new Map(), M = (col, o = {}) => { const k = col + JSON.stringify(o); if (!MC.has(k)) { const { metal, ...r } = o; MC.set(k, mat(col, metal != null ? { ...r, metalness: metal } : r)); } return MC.get(k); };
  const BC = new Map(), B = c => { if (!BC.has(c)) BC.set(c, new THREE.MeshBasicMaterial({ color: c })); return BC.get(c); };
  const put = (m, x, y, z, p = ST) => { m.position.set(x, y, z); p.add(m); return m; };
  const box = (w, h, d, r, col, x, y, z, p = ST, o) => put(rbox(w, h, d, r, typeof col === 'string' ? M(col, o) : col), x, y, z, p);
  // glow：屏幕类 true（夜里照样亮），招牌 'sign'（夜里略暗），纸张/木板默认（夜里压暗，免得被 bloom 糊成一片白）
  const plane = (w, h, tex, x, y, z, ry = 0, p = ST, glow = false) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, color: !night || glow === true ? K('screenTint', '#ffffff') : glow === 'sign' ? K('signTint', '#a8a0c0') : K('paperTint', '#6a6480') })); m.rotation.y = ry; return put(m, x, y, z, p); };
  const cyl = (rt, rb, h, col, x, y, z, seg = 20, p = ST) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), typeof col === 'string' ? M(col) : col); m.castShadow = m.receiveShadow = true; return put(m, x, y, z, p); };
  const sph = (r, col, x, y, z, p = ST) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 14), typeof col === 'string' ? M(col) : col); m.castShadow = m.receiveShadow = true; return put(m, x, y, z, p); };
  const grp = (x, z, ry = 0, p = ST) => { const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; p.add(g); return g; };
  const dyn = {};

  // ---------- 配色：白天奶油暖色 / 夜里暗色霓虹 ----------
  const P = night ? { floor: '#2e2850', plank: '#29234a', wall: '#262244', wall2: '#211d3e', trim: '#3c3668', base: '#17142a', desk: '#353052', deskLeg: '#262040', sky: '#0e1430' }
    : { floor: '#d8a872', plank: '#c8955e', wall: '#f6e6cc', wall2: '#efd9b8', trim: '#fff6e6', base: '#c49a6a', desk: '#f2d4a4', deskLeg: '#a87a50', sky: '#bfe4ff' };
  if (Pover) Object.assign(P, Pover);

  // ---------- 地板、墙、窗 ----------
  if (shell) {
  const floorTex = textTex(512, 512, (c, w, h) => { c.fillStyle = P.floor; c.fillRect(0, 0, w, h); for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? P.plank : P.floor; c.fillRect(0, i * 64, w, 64); c.fillStyle = 'rgba(0,0,0,.08)'; c.fillRect(0, i * 64, w, 3); c.fillRect(((i * 197) % 400) + 40, i * 64, 3, 64); } });
  floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping; floorTex.repeat.set(6, 4); floorTex.colorSpace = THREE.SRGBColorSpace;
  const slab = rbox(24.6, .4, 15.2, .15, M(P.floor, { map: floorTex, rough: night ? .55 : .8 })); put(slab, 0, -.2, .3);
  box(24.6, 5.2, .36, .08, P.wall, 0, 2.6, -7.18);
  box(.36, 5.2, 15.2, .08, P.wall2, -12.18, 2.6, .3);
  box(24.8, .22, .5, .06, P.trim, 0, 5.3, -7.18); box(.5, .22, 15.4, .06, P.trim, -12.18, 5.3, .3);
  box(24.4, .3, .1, .03, P.base, 0, .15, -6.98); box(.1, .3, 15, .03, P.base, -11.98, .15, .3);
  // rightWall：正视角时补一面右墙（和左墙镜像，窗户错开 Mr. Grey / SIZE / 机柜），画面左右对称；?iso=1 斜角机位不砌（会挡视线）
  if (rightWall) {
    box(.36, 5.2, 15.2, .08, P.wall2, 12.18, 2.6, .3); box(.5, .22, 15.4, .06, P.trim, 12.18, 5.3, .3); box(.1, .3, 15, .03, P.base, 11.98, .15, .3);
  }
  for (const [sx, z] of [[-1, .9], [-1, 4.6], ...(rightWall ? [[1, -4.9], [1, 1.1]] : [])]) {
    box(.16, 2.2, 2.6, .06, P.trim, sx * 11.96, 2.9, z);
    const sky = textTex(128, 128, (c, w, h) => { const g = c.createLinearGradient(0, 0, 0, h); if (night) { g.addColorStop(0, '#060a20'); g.addColorStop(1, '#1a2050'); } else { g.addColorStop(0, '#9fd4ff'); g.addColorStop(1, '#e8f6ff'); } c.fillStyle = g; c.fillRect(0, 0, w, h); if (night) { c.fillStyle = '#fff'; for (let i = 0; i < 14; i++) c.fillRect((i * 53) % w, (i * 31) % (h * .7), 2, 2); c.fillStyle = '#ffe9a8'; c.beginPath(); c.arc(92, 30, 12, 0, TAU); c.fill(); c.fillStyle = '#1a2050'; c.beginPath(); c.arc(98, 26, 11, 0, TAU); c.fill(); } else { c.fillStyle = '#ffffff'; c.beginPath(); c.ellipse(40, 50, 26, 10, 0, 0, TAU); c.ellipse(60, 44, 20, 12, 0, 0, TAU); c.fill(); } });
    plane(2.3, 1.9, sky, sx * 11.86, 2.9, z, -sx * Math.PI / 2, ST, true);
    box(.08, 1.9, .08, .02, P.trim, sx * 11.84, 2.9, z); box(.08, .08, 2.3, .02, P.trim, sx * 11.84, 2.9, z);
  }
  }

  await Y();
  // ---------- 通用家具 ----------
  function desk(x, z, w = 2.0, d = .95, h = .58, ry = 0, col = P.desk) {
    const g = grp(x, z, ry); box(w, .1, d, .04, col, 0, h - .05, 0, g);
    for (const sx of [-1, 1]) box(.1, h - .1, d * .86, .03, P.deskLeg, sx * (w / 2 - .12), (h - .1) / 2, 0, g);
    box(w - .3, .3, .06, .02, P.deskLeg, 0, h - .3, -d * .4, g);
    return g;
  }
  const keyboard = (x, y, z, ry = 0) => { const k = box(.7, .05, .24, .02, '#2a2430', x, y + .03, z); k.rotation.y = ry; return k; };
  function plant(x, z, s = 1) { const g = grp(x, z); g.scale.setScalar(s); cyl(.28, .22, .5, '#d0704a', 0, .25, 0, 16, g); sph(.42, '#5aa860', 0, .82, 0, g); sph(.3, '#6ec072', .2, 1.1, .1, g); sph(.26, '#4e9a56', -.2, 1.05, -.05, g); return g; }
  function sign(text, x, y, z, ry = 0, { w = 1.6, h = .42, bg = '#2a2430', fg = '#fff6e0', p = ST, font = FONT.round, wt = 700 } = {}) {
    const W = Math.round(256 * w / h), H = 256;
    const tex = textTex(W, H, (c) => { c.fillStyle = bg; c.beginPath(); c.roundRect(0, 0, W, H, H * .3); c.fill(); c.fillStyle = fg; let px = 150; c.font = `${wt} ${px}px ${font}`; while (c.measureText(text).width > W * .86 && px > 40) { px -= 6; c.font = `${wt} ${px}px ${font}`; } c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, W / 2, H / 2 + 8); });
    return plane(w, h, tex, x, y, z, ry, p, 'sign');
  }
  const pad = (x, y, z, r = .22, ry = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; ST.add(g); cyl(r, r * 1.1, .06, '#2a2430', 0, .03, 0, 20, g); const ring = new THREE.Mesh(new THREE.TorusGeometry(r * .82, .025, 6, 24), B('#7af0ff')); ring.rotation.x = -Math.PI / 2; ring.position.y = .065; g.add(ring); return g; };   // 全息投影座

  // 走马灯（墙顶）
  const tickerTex = textTex(2048, 64, (c, W, H) => { c.fillStyle = K('tickerBg', night ? '#0a0818' : '#2a2430'); c.fillRect(0, 0, W, H); c.font = `600 36px ${FONT.mono}`; c.textBaseline = 'middle'; const s = 'TOKENS TODAY 38% ▲   ·   RENDER EP8 64%   ·   RUNNING 2/3   ·   AWAITING YOUR CALL 1   ·   IDLE = 0 TOKENS   ·   '; c.fillStyle = K('tickerFg', night ? '#7af0ff' : '#ffd24a'); c.fillText(s + s, 10, H / 2 + 2); });
  tickerTex.wrapS = THREE.RepeatWrapping;
  const ticker = plane(16, .4, tickerTex, 2, 4.95, -6.96, 0, ST, true); dyn.ticker = tickerTex; ST.remove(ticker); scene.add(ticker);

  // 茶水间
  function teaRoom(x, z, ry = 0, seats = true) {
    const g = grp(x, z, ry);
    const tile = textTex(128, 128, (c) => { for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { c.fillStyle = (i + j) % 2 ? (K('tileA', night ? '#3a3458' : '#fff6e6')) : (K('tileB', night ? '#2e2a48' : '#9fd6c8')); c.fillRect(i * 32, j * 32, 32, 32); } });
    tile.wrapS = tile.wrapT = THREE.RepeatWrapping; tile.repeat.set(2, 1.5);
    const mt = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 2.6), M('#ffffff', { map: tile, rough: .7 })); mt.rotation.x = -Math.PI / 2; mt.receiveShadow = true; put(mt, 0, .012, 0, g);
    box(2.6, .9, .8, .06, K('counter', night ? '#3a3a5a' : '#ffffff'), -.4, .45, -.9, g); box(2.7, .08, .9, .03, K('counterTop', night ? '#6a5a9a' : '#e98a6a'), -.4, .94, -.9, g);
    box(.5, .62, .46, .08, '#3a3a46', -1.2, 1.29, -.95, g); cyl(.09, .09, .12, '#ffffff', -1.2, 1.04, -.75, 12, g);
    sph(.16, '#ff4d6d', -1.05, 1.5, -.72, g).material = B('#ff4d6d');
    cyl(.22, .2, .4, '#fff2c8', -.2, 1.18, -.95, 16, g); sph(.1, '#ffd24a', -.25, 1.42, -.95, g); sph(.1, '#ff7aa8', -.12, 1.43, -.9, g);
    for (let i = 0; i < 3; i++) cyl(.08, .07, .16, ['#ffd24a', '#8fc3e6', '#ff7aa8'][i], .35 + i * .22, 1.06, -.8, 12, g);
    box(.9, 1.9, .8, .12, K('fridge', night ? '#7a8ab8' : '#cfe8ff'), 1.35, .95, -.9, g); box(.06, .5, .06, .02, '#9aa0ac', 1.0, 1.2, -.48, g);
    if (seats) { cyl(.5, .5, .06, K('pantryTable', night ? '#6a5a9a' : '#f2d4a4'), .1, .62, .45, 24, g); cyl(.06, .06, .6, P.deskLeg, .1, .3, .45, 8, g);
      for (const sx of [-1, 1]) { cyl(.24, .24, .08, '#e8483a', .1 + sx * .8, .44, .55, 16, g); cyl(.04, .04, .4, P.deskLeg, .1 + sx * .8, .2, .55, 8, g); } }
    sign('PANTRY', -1.2, .62, -.47, 0, { w: 1.0, h: .3, bg: '#3fb8a8', p: g });   // 贴在柜台正面（原来立在柜台后上方 1.95 m，全景里正好叠在 Dodo 的屏和 Cici 的桌子之间）
    return g;
  }
  // Bully 的睡觉角 + 服务器柜
  function bullyCorner(x, z) {
    const g = grp(x, z);
    const rug = new THREE.Mesh(new THREE.CircleGeometry(2.1, 40), M(K('bullyRug', night ? '#3a2a5a' : '#b6a4ec'), { rough: 1 })); rug.rotation.x = -Math.PI / 2; rug.scale.y = .75; rug.receiveShadow = true; put(rug, 0, .012, 0, g);
    const bean = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), M('#ffb43a', { rough: .9 })); bean.scale.set(1.5, .45, 1.2); bean.castShadow = bean.receiveShadow = true; put(bean, -.1, .3, .1, g);
    const rk = grp(2.1, -1.0, -.5, g); box(1.1, 2.4, .9, .08, '#2a2430', 0, 1.2, 0, rk);
    // 机柜指示灯：一个 InstancedMesh（18 颗，1 次 draw call），每帧只改颜色
    const leds = new THREE.InstancedMesh(new THREE.SphereGeometry(.035, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffffff' }), 18);
    ST.updateMatrixWorld(true); const mm = new THREE.Matrix4(); let n = 0;
    for (let i = 0; i < 6; i++) { box(.9, .26, .04, .02, '#3a3a50', 0, .45 + i * .32, .46, rk); for (let k = 0; k < 3; k++) { const wp = rk.localToWorld(new THREE.Vector3(.25 + k * .1, .45 + i * .32, .49)); leds.setMatrixAt(n, mm.makeTranslation(wp.x, wp.y, wp.z)); leds.setColorAt(n++, new THREE.Color('#3aff8a')); } }
    scene.add(leds); dyn.leds = leds;
    sign('RENDER', 0, 2.62, .47, 0, { w: .9, h: .26, bg: '#5e52a0', p: rk });
    sign('NIGHT RENDER', 1.2, 1.55, -1.7, 0, { w: 1.6, h: .38, bg: '#5e52a0', p: g });
    box(.12, 1.4, .12, .03, P.deskLeg, 1.2, .7, -1.72, g);
    // Bully 渲染时按回车用的小键盘凳
    cyl(.3, .26, .42, K('bullyStool', night ? '#4a3a7a' : '#c8a0e0'), -.36, .21, 1.13, 16, g);
    // 机柜顶上的短投影杆（Bully 全息屏的投影座）
    cyl(.05, .05, .7, '#2a2430', 0, 2.4 + .35, 0, 8, rk);
    return g;
  }

  // ---------- 客厅 LOUNGE（茶水间右边，正视角里在画面前排）：长沙发、茶几、小圆墩、Eva 的充电座、落地灯、悬浮的霓虹牌 ----------
  // 员工没活时走过来休息（座位、路线在 crowd.js 里）。沙发背朝走廊：坐沙发的人从后面"翻过椅背"坐下。
  function lounge() {
    const sofaC = K('sofa', night ? '#5a3d9a' : '#e98a6a'), cushC = K('cush', night ? '#7352c0' : '#f6a888'), g = grp(0, 0);
    const rug = new THREE.Mesh(new THREE.CircleGeometry(1, 48), M(K('loungeRug', night ? '#3a2350' : '#f2c890'), { rough: 1 })); rug.rotation.x = -Math.PI / 2; rug.scale.set(2.9, 2.05, 1); rug.receiveShadow = true; put(rug, 3.9, .013, 5.75, g);
    // 长沙发 x -0.4..5.7，靠背在 z≈4.4，坐垫面高 0.45
    box(4.6, .32, 1.0, .1, sofaC, 3.9, .2, 4.8, g);
    box(4.6, .78, .26, .1, sofaC, 3.9, .72, 4.43, g);
    for (const x of [1.73, 6.07]) box(.26, .62, 1.0, .1, sofaC, x, .5, 4.8, g);
    for (let i = 0; i < 3; i++) box(1.36, .14, .8, .06, cushC, 2.45 + i * 1.45, .42, 4.9, g);
    for (const [x, c] of [[2.0, '#ffd24a'], [5.8, '#7af0ff']]) { const pl = box(.42, .38, .14, .08, c, x, .78, 4.6, g); pl.rotation.z = .2; }
    for (const x of [1.9, 5.9]) cyl(.05, .05, .1, P.deskLeg, x, .03, 5.25, 8, g);
    // 单人扶手椅（Mireya 看书）：放在长沙发左边隔开一段，客厅不再挤成一排
    box(1.15, .32, 1.0, .1, sofaC, -5.6, .2, 4.95, g); box(1.15, .74, .24, .1, sofaC, -5.6, .7, 4.5, g);
    for (const x of [-6.21, -4.99]) box(.22, .58, 1.0, .1, sofaC, x, .48, 4.95, g);
    box(.84, .14, .78, .06, cushC, -5.6, .42, 5.02, g);
    // 茶几 + 茶具 / 游戏机 / 书
    box(1.9, .08, .75, .04, K('coffeeTable', night ? '#6a5a9a' : '#f2d4a4'), 3.9, .4, 6.25, g);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(.07, .38, .07, .02, P.deskLeg, 3.9 + sx * .85, .19, 6.25 + sz * .3, g);
    cyl(.16, .14, .2, '#fff2c8', 3.3, .54, 6.2, 16, g); cyl(.03, .02, .14, '#fff2c8', 3.47, .58, 6.2, 6, g).rotation.z = -1.0;
    for (let i = 0; i < 3; i++) cyl(.06, .05, .09, ['#ffd24a', '#ff7aa8', '#8fc3e6'][i], 3.6 + i * .16, .49, 6.42, 10, g);
    box(.5, .08, .3, .03, '#2a2430', 4.3, .48, 6.15, g); box(.16, .05, .1, .02, '#e8483a', 4.63, .47, 6.42, g); box(.16, .05, .1, .02, '#4da3ff', 3.97, .47, 6.42, g);
    for (let i = 0; i < 3; i++) box(.34, .06, .24, .01, ['#e8483a', '#4da3ff', '#ffd24a'][i], 4.65, .47 + i * .06, 6.05, g);
    // Cici 的小圆墩
    cyl(.5, .52, .3, K('ciciPouf', night ? '#ff7ab8' : '#ff9ac0'), -4.3, .15, 7.1, 24, g);
    // Eva 的充电座（发光圈，充电时 main.js 让它呼吸）
    cyl(.75, .8, .06, '#2a2430', 7.0, .03, 7.0, 28, g);
    const padRing = new THREE.Mesh(new THREE.TorusGeometry(.62, .035, 8, 40), new THREE.MeshBasicMaterial({ color: '#7af0ff', transparent: true, opacity: .9 })); padRing.rotation.x = -Math.PI / 2; padRing.position.set(7.0, .075, 7.0); scene.add(padRing); dyn.evaPad = padRing;
    sign('CHARGING', 7.0, .02, 7.65, 0, { w: .9, h: .2, bg: '#2a8aa8', p: g }).rotation.x = -Math.PI / 2.4;
    // 落地灯（沙发右后角，夜里是暖光）
    if (K('floorLamp', true)) { cyl(.18, .2, .04, '#2a2430', 1.15, .02, 4.15, 16, g); cyl(.03, .03, 1.7, '#2a2430', 1.15, .87, 4.15, 8, g);
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(.18, .3, .34, 20, 1, true), new THREE.MeshBasicMaterial({ color: K('lampShade', night ? '#ffc47a' : '#fff0cc'), side: THREE.DoubleSide })); shade.position.set(1.15, 1.82, 4.15); ST.add(shade); }
    // 霓虹牌 LOUNGE：悬浮（原来吊在蛛丝轨道下，蛛丝已删）
    const lt = textTex(1024, 256, (c, W, H) => { c.fillStyle = K('loungeBg', night ? 'rgba(40,10,40,.85)' : '#3a2a30'); c.beginPath(); c.roundRect(6, 6, W - 12, H - 12, 60); c.fill(); c.strokeStyle = K('loungeLine', night ? '#ff8ad0' : '#ffd24a'); c.lineWidth = 10; c.stroke(); c.font = `700 150px ${FONT.round}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = K('loungeText', night ? '#ffc2ea' : '#ffd24a'); c.fillText('LOUNGE', W / 2, H / 2 + 8); });
    const ls = new THREE.Mesh(new THREE.PlaneGeometry(2.2, .55), new THREE.MeshBasicMaterial({ map: lt, transparent: true })); ls.position.set(3.9, 3.75, 4.62); ls.rotation.x = -.25; scene.add(ls); dyn.loungeSign = ls;
  }

  const stations = {};
  const S = (k, x, z, ry = 0, y = 0) => { stations[k] = { x, z, ry, y }; };

  await Y();

  await Y();
  // —— 背墙：流水线大屏、互联网窗、额度油表 ——
  box(PIPE.w + .3, PIPE.h + .3, .14, .06, '#17142a', PIPE.x, PIPE.y, -7.0);
  box(WEBWIN.w + .24, WEBWIN.h + .24, .14, .06, '#17142a', WEBWIN.x, WEBWIN.y, -7.0);
  const webTex = textTex(1000, 600, (c, W, H) => {
    c.fillStyle = K('webBg', night ? '#0a1430' : '#1e2a4a'); c.fillRect(0, 0, W, H);
    c.fillStyle = '#1a2a5a'; c.fillRect(0, 0, W, 76); ['Douyin', 'TikTok', 'YouTube', 'RedNote'].forEach((s, i) => { c.fillStyle = i === 0 ? '#ff2f8f' : '#2d4a8a'; c.beginPath(); c.roundRect(18 + i * 240, 14, 222, 50, 10); c.fill(); c.fillStyle = '#fff'; c.font = `600 32px ${FONT.sans}`; c.textBaseline = 'middle'; c.fillText(s, 36 + i * 240, 40); });
    c.fillStyle = '#7af0ff'; c.font = `700 64px ${FONT.cond}`; c.fillText('THE WEB · TRENDING', 36, 140);
    c.font = `600 36px ${FONT.sans}`; ['1  Milk-Cola Economics', '2  Peak-End Rule', '3  A Day of AI Staff', '4  Why Time Speeds Up'].forEach((s, i) => { c.fillStyle = '#ffffff'; c.fillText(s, 36, 228 + i * 78); c.fillStyle = ['#ff2f8f', '#ffd24a', '#7af0ff', '#9af5c8'][i]; c.fillRect(560, 212 + i * 78, 400 - i * 80, 30); });
    c.strokeStyle = '#3d6bff'; c.lineWidth = 3; for (let i = 0; i < 7; i++) { c.beginPath(); c.moveTo(W - 40, 100); c.lineTo(W - 40 - Math.cos(i * .26) * 300, 100 + Math.sin(i * .26) * 300); c.stroke(); }
    c.fillStyle = '#ff2f8f'; c.font = `700 30px ${FONT.mono}`; c.fillText('ORBS: ONLINE', 680, 560);
  });
  plane(WEBWIN.w, WEBWIN.h, webTex, WEBWIN.x, WEBWIN.y, WEBWIN.z, 0, ST, true).material.transparent = false;
  sign('RESEARCH PORT', WEBWIN.x, WEBWIN.y + 1.12, -6.9, 0, { w: 1.6, h: .3, bg: '#3d6bff' });
  // 额度油表（SIZE）
  const GX = 9.3, GY = 3.3;
  const gTex = textTex(256, 256, (c) => { c.fillStyle = '#fff8ec'; c.beginPath(); c.arc(128, 140, 118, 0, TAU); c.fill(); for (const [col, a, b] of [['#3aa86a', Math.PI, Math.PI * 1.5], ['#ffd24a', Math.PI * 1.5, Math.PI * 1.75], ['#e8483a', Math.PI * 1.75, Math.PI * 2]]) { c.strokeStyle = col; c.lineWidth = 26; c.beginPath(); c.arc(128, 140, 92, a, b); c.stroke(); } c.fillStyle = INK; c.font = `700 38px ${FONT.round}`; c.textAlign = 'center'; c.fillText('TOKENS', 128, 205); });
  box(2.0, 2.0, .12, .5, '#4da3ff', GX, GY, -7.0);
  plane(1.8, 1.8, gTex, GX, GY, -6.92, 0, ST, 'sign');
  const needle = new THREE.Group(); const nd = new THREE.Mesh(new THREE.BoxGeometry(.06, .7, .03), new THREE.MeshBasicMaterial({ color: '#1b1422' })); nd.position.y = .33; needle.add(nd); needle.position.set(GX, GY - 12 / 256 * 1.8, -6.86); scene.add(needle); dyn.needle = needle;

  await Y();
  // —— Mr. Grey 质检台（右后）——
  desk(9.7, -3.9, 2.2, 1.0, .62);
  const book = box(.7, .12, .5, .03, '#8a3a4a', 8.95, .68, -3.75); book.rotation.y = .3;
  sign('RULEBOOK', 8.95, .9, -3.45, 0, { w: .8, h: .22, bg: '#8a3a4a' });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(.12, .025, 8, 20), M('#c8a040')); ring.rotation.x = -Math.PI / 2; put(ring, 10.4, .64, -3.7);
  for (let i = 0; i < 2; i++) box(.06, .02, .3, .01, '#e8c060', 10.45 + i * .1, .65, -3.5 + i * .02);
  sign('QA · RULES', 9.7, .3, -3.38, 0, { w: 1.3, h: .32, bg: '#8a94a8' });
  pad(7.9, .0, -5.3, .26);
  S('grey', 9.7, -4.9, -.15);
  // —— SIZE：天平台 ——
  desk(10.0, -.9, 1.8, 1.0, .58);
  sign('TOKEN KEEPER', 10.0, .3, -.38, 0, { w: 1.3, h: .3, bg: '#2f7fd8' });
  pad(11.0, .0, -2.9, .24);
  S('size', 10.55, -1.95, -.35);
  // —— Dodo 调度台：搬到最前排（活基本都是他在干，离镜头最近）——
  desk(-1.6, 6.4, 2.8, 1.1, .62);
  box(.7, .12, .5, .04, '#e07a3c', -.7, .68, 6.5);
  for (let i = 0; i < 4; i++) box(.44, .02, .32, .01, '#fff8e6', -.7, .77 + i * .025, 6.5);
  sign('DISPATCH', -1.6, .32, 6.97, 0, { w: 1.2, h: .32, bg: '#d97757' });
  pad(-1.6, .0, 4.3, .3);
  S('dodo', -1.6, 5.3, 0);
  await Y();
  // —— 二楼参谋席（家具按场景风格：scenes/council-deck.js）——
  { const D = await buildCouncilDeck({ box, cyl, put, M, B, textTex, parent: ST, root: scene, step, tag: (text, x, y, z, ry, w, h, col, o = {}) => sign(text, x, y, z, ry, { w, h, bg: col, fg: o.fg || '#fff6e0' }) }, night ? NEON_DECK : DAY_DECK); Object.assign(dyn, D.dyn); }

  await Y();
  // —— 创作排 ——
  // （创作排的坐标是原来定稿时的位置；每个人那一段搭完整体平移 CREW_SHIFT —— 见 shiftNew）
  // Mireya：桌 + 分镜板
  let n0 = ST.children.length;
  desk(-7.4, 1.5, 2.0, .95, .58);
  const clip = box(.4, .03, .52, .02, '#c08040', -8.1, .6, 1.6); clip.rotation.y = .2;
  const sbTex = textTex(512, 360, (c) => { c.fillStyle = '#ffffff'; c.fillRect(0, 0, 512, 360); c.fillStyle = INK; c.font = `700 38px ${FONT.round}`; c.fillText('STORYBOARD · EP9', 20, 48); const nc = ['#ffd24a', '#ff9ac0', '#9af5c8', '#8fc3e6', '#ffd24a', '#ffb07a']; for (let i = 0; i < 6; i++) { const x = 20 + (i % 3) * 164, y = 80 + Math.floor(i / 3) * 136; c.fillStyle = nc[i]; c.fillRect(x, y, 148, 120); c.strokeStyle = INK; c.lineWidth = 4; c.strokeRect(x + 14, y + 14, 120, 64); c.fillStyle = INK; c.fillRect(x + 40 + i * 6, y + 40, 22, 30); c.fillRect(x + 20, y + 92, 90, 8); } });
  const sb = grp(-9.25, .9, .55); box(2.0, 1.45, .08, .04, '#ffffff', 0, 1.55, 0, sb); plane(1.9, 1.34, sbTex, 0, 1.55, .05, 0, sb);
  for (const sx of [-1, 1]) box(.08, 2.2, .08, .02, P.deskLeg, sx * .85, 1.1, -.05, sb);
  sign('WRITER / DIRECTOR', -7.4, .3, 2.0, 0, { w: 1.6, h: .32, bg: '#6a9fc8' });
  pad(-7.4, .0, -.5, .26);
  shiftNew(ST, n0, ...CREW_SHIFT.mireya);
  // Cici：画架 + 蜡笔桶
  n0 = ST.children.length;
  const draw = textTex(360, 300, (c, w, h) => { c.fillStyle = '#fffdf6'; c.fillRect(0, 0, w, h); c.lineCap = 'round'; c.lineJoin = 'round'; c.fillStyle = '#ffd24a'; c.beginPath(); c.arc(300, 60, 36, 0, TAU); c.fill(); c.strokeStyle = '#ffd24a'; c.lineWidth = 8; for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; c.beginPath(); c.moveTo(300 + Math.cos(a) * 46, 60 + Math.sin(a) * 46); c.lineTo(300 + Math.cos(a) * 66, 60 + Math.sin(a) * 66); c.stroke(); } c.fillStyle = '#d97757'; c.fillRect(70, 150, 120, 90); c.fillStyle = INK; c.fillRect(100, 170, 14, 30); c.fillRect(150, 170, 14, 30); for (const x of [80, 100, 160, 180]) c.fillRect(x, 240, 10, 22); c.fillStyle = '#ff5a7a'; for (const [x, y] of [[230, 200], [60, 70], [210, 120]]) { c.beginPath(); c.moveTo(x, y + 14); c.bezierCurveTo(x - 22, y, x - 14, y - 18, x, y - 6); c.bezierCurveTo(x + 14, y - 18, x + 22, y, x, y + 14); c.fill(); } c.strokeStyle = '#3aa86a'; c.lineWidth = 10; c.beginPath(); c.moveTo(0, 280); c.quadraticCurveTo(180, 250, 360, 285); c.stroke(); });
  const es = grp(-2.2, .5, -.45);
  for (const [x, a] of [[-.5, .12], [.5, -.12]]) { const l = box(.08, 2.0, .08, .02, P.deskLeg, x, 1.0, 0, es); l.rotation.z = a; }
  const back = box(.08, 1.9, .08, .02, P.deskLeg, 0, .95, -.5, es); back.rotation.x = -.28;
  box(1.4, .08, .25, .02, P.deskLeg, 0, .7, .06, es);
  box(1.36, 1.14, .06, .03, '#ffffff', 0, 1.35, .05, es); plane(1.28, 1.06, draw, 0, 1.35, .09, 0, es);
  cyl(.2, .17, .32, '#4da3ff', -2.15, .16, 2.35, 16);
  for (let i = 0; i < 5; i++) { const cr = cyl(.035, .035, .34, ['#ff5a7a', '#ffd24a', '#3aa86a', '#8a62d8', '#e8483a'][i], -2.15 + (i - 2) * .06, .45, 2.35 + ((i % 2) - .5) * .08, 8); cr.rotation.z = (i - 2) * .12; }
  desk(-3.75, 1.98, 1.3, .8, .5, -.35);
  sign('ARTIST', -3.89, .26, 2.39, -.35, { w: 1.0, h: .3, bg: '#e0906e' });
  pad(-3.55, .0, -.5, .26);
  shiftNew(ST, n0, ...CREW_SHIFT.cici);
  // Dot（点点）：混音台
  n0 = ST.children.length;
  desk(.5, 1.6, 2.3, 1.0, .6);
  const mixer = grp(1.22, 1.86, 0); box(.86, .14, .42, .05, '#2a2430', 0, .66, 0, mixer); mixer.children[0].rotation.x = -.18;
  for (let i = 0; i < 4; i++) { box(.05, .02, .26, .01, '#5a5a6a', -.3 + i * .2, .75, .02, mixer); box(.1, .06, .08, .02, ['#ff5a4a', '#ffd24a', '#3fb8a8', '#ff7aa8'][i], -.3 + i * .2, .77, -.06 + ((i * 37) % 5) * .03, mixer); }
  box(.42, .7, .4, .06, '#2a2430', -1.05, .35, 1.4); cyl(.12, .12, .05, '#5a5a6a', -1.05, .45, 1.61, 16).rotation.x = Math.PI / 2;
  sign('MUSIC & SFX', .5, .3, 2.12, 0, { w: 1.3, h: .32, bg: '#2a8a7e' });
  pad(.5, .0, -.5, .26);
  shiftNew(ST, n0, ...CREW_SHIFT.diandian);
  // Eva：工位（三屏换成一块大全息屏）
  n0 = ST.children.length;
  desk(4.6, 1.6, 2.6, 1.0, .58);
  sign('ENGINEER', 4.6, .3, 2.12, 0, { w: 1.1, h: .32, bg: '#2a8aa8' });
  pad(4.6, .0, -.5, .3);
  shiftNew(ST, n0, ...CREW_SHIFT.eva);

  await Y();
  // —— 前排 ——
  // Hilly（小山）：发布台 + 手机墙
  desk(-8.4, 5.0, 2.2, 1.0, .5);
  const pw = grp(-8.9, 4.7, .2); box(1.5, 1.1, .1, .05, '#2a2430', 0, 1.15, 0, pw);
  for (let i = 0; i < 6; i++) { const ph = textTex(64, 112, (c, w, h) => { c.fillStyle = ['#ffd6e4', '#d6f0ff', '#fff2c8', '#e0ffe8', '#ffd6e4', '#e8dcff'][i]; c.fillRect(0, 0, w, h); c.fillStyle = '#ff5a7a'; c.beginPath(); const x = 32, y = 52; c.moveTo(x, y + 14); c.bezierCurveTo(x - 22, y, x - 14, y - 18, x, y - 6); c.bezierCurveTo(x + 14, y - 18, x + 22, y, x, y + 14); c.fill(); c.fillStyle = '#1b1422'; c.font = `700 14px ${FONT.sans}`; c.fillText('♥ ' + (12 + i * 7) + 'k', 8, 98); }); plane(.38, .44, ph, -.48 + (i % 3) * .48, 1.38 - Math.floor(i / 3) * .5, .06, 0, pw, 'sign'); }
  for (const sx of [-1, 1]) box(.08, .6, .08, .02, '#2a2430', sx * .6, .6, -.02, pw);
  cyl(.16, .18, .1, '#e8483a', -7.6, .55, 5.2, 20);
  box(.3, .1, .2, .03, '#c8a040', -7.6, .52, 5.45);
  sign('PUBLISHING', -8.4, .26, 5.52, 0, { w: 1.3, h: .32, bg: '#9484cc' });
  S('xiaoshan', -8.0, 5.0, .3, .5);
  // 门口收件台
  { const rc = grp(-7.25, 7.15, .1); box(1.8, .85, .7, .1, '#e98a6a', 0, .43, 0, rc); box(1.9, .08, .8, .03, P.trim, 0, .88, 0, rc); box(.6, .12, .4, .03, '#e07a3c', -.4, .98, 0, rc); for (let i = 0; i < 3; i++) box(.4, .02, .3, .01, '#fff8e6', -.4, 1.05 + i * .025, 0, rc); sign('INBOX', .3, 1.25, .1, 0, { w: 1.0, h: .3, bg: '#e07a3c', p: rc }); }
  { const rg = new THREE.Mesh(new THREE.CircleGeometry(1, 48), M(K('floorRug', night ? '#29254a' : '#f4c27a'), { rough: 1 })); rg.rotation.x = -Math.PI / 2; rg.scale.set(6.6, 2.0, 1); rg.receiveShadow = true; put(rg, -.3, .011, .8); }
  await Y();
  teaRoom(-2.4, 5.4, 0, false);
  await Y();
  lounge();
  await Y();
  bullyCorner(8.0, 5.0);
  S('bully', 7.9, 5.1, -.25, .5);
  if (plants) { plant(11.4, -6.3, .9); plant(-.5, 7.1, .6); plant(-11.2, 6.6, 1.0); }

  await Y();
  // ---------- 天平（SIZE）----------
  {
    const bx = 9.5, bz = -.85, by = .58;
    cyl(.3, .36, .1, '#c8a040', bx, by + .05, bz, 20); cyl(.05, .05, 1.1, '#c8a040', bx, by + .6, bz, 10);
    const beam = new THREE.Group(); beam.position.set(bx, by + 1.15, bz); scene.add(beam);
    const bar = rbox(1.5, .07, .07, .03, M('#c8a040')); beam.add(bar);
    const pans = [];
    for (const sx of [-1, 1]) { const pg = new THREE.Group(); pg.position.x = sx * .72; beam.add(pg); const str = new THREE.Mesh(new THREE.CylinderGeometry(.01, .01, .5, 4), M('#2a2430')); str.position.y = -.25; pg.add(str); const pan = new THREE.Mesh(new THREE.SphereGeometry(.26, 20, 8, 0, TAU, Math.PI / 2, Math.PI / 2), M('#e8b84a', { side: THREE.DoubleSide })); pan.position.y = -.48; pan.castShadow = true; pg.add(pan); pans.push(pg); }
    const coins = new THREE.Group(); for (let i = 0; i < 4; i++) { const c = new THREE.Mesh(new THREE.CylinderGeometry(.1, .1, .04, 14), M('#ffd24a')); c.position.set((i % 2) * .08 - .04, -.5 + i * .04, 0); coins.add(c); } pans[0].add(coins);
    dyn.balance = { beam, pans };
  }

  // ---------- 夜里：霓虹灯带 ----------
  if (night && shell) {
    const neon = (w, h, d, c, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: c })); m.position.set(x, y, z); ST.add(m); return m; };
    neon(24.2, .05, .05, '#c0246f', 0, 5.06, -6.94); neon(.05, .05, 15, '#1f8fb0', -11.94, 5.06, .3);
    neon(24.2, .04, .04, '#1f8fb0', 0, .34, -6.9); neon(.04, .04, 15, '#ff2f8f', -11.9, .34, .3);
    if (rightWall) { neon(.05, .05, 15, '#1f8fb0', 11.94, 5.06, .3); neon(.04, .04, 15, '#ff2f8f', 11.9, .34, .3); }
    neon(24.6, .04, .04, '#8a6aff', 0, .02, 7.9); neon(.04, .04, 15.2, '#8a6aff', 12.3, .02, .3);
  }

  await Y();
  const stats = bake(ST);
  return { stations: { ...STATIONS }, dyn, stats, palette: P, root: scene, group: ST };
}

// 把 ST 组里的静态网格合并：没贴图、不发光的标准材质按「粗糙度 / 金属度 / 单双面」分桶、颜色烘进顶点色（几十种纯色 → 几个网格）；
// 有贴图的按材质分；透明件保留原样（2026-10-25 起和 scenes/kit.js 的 bake 一样用调色板模式：二楼参谋席加了不少专属色小件，不这么合 draw call 会超预算）
function bake(group) {
  group.updateMatrixWorld(true);
  const buckets = new Map(), keep = [], pal = new Map();
  const plain = m => m.isMeshStandardMaterial && !m.map && !m.emissiveMap && !m.normalMap && m.emissive.getHex() === 0 && !m.transparent && !m.vertexColors;
  group.traverse(o => {
    if (!o.isMesh) return;
    const m = o.material;
    if (Array.isArray(m) || (m.transparent && m.opacity < 1)) { keep.push(o); return; }
    if (plain(m)) { const key = `${m.roughness.toFixed(2)}|${m.metalness.toFixed(2)}|${m.side}`; if (!pal.has(key)) pal.set(key, { m: new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: m.roughness, metalness: m.metalness, side: m.side }), list: [], pal: true }); pal.get(key).list.push(o); return; }
    if (!buckets.has(m.uuid)) buckets.set(m.uuid, { m, list: [] });
    buckets.get(m.uuid).list.push(o);
  });
  let before = 0, after = 0;
  const out = new THREE.Group();
  for (const { m, list, pal: isPal } of [...buckets.values(), ...pal.values()]) {
    before += list.length;
    const geos = list.map(o => { let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      if (isPal) { const c = o.material.color, n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); }
      g.applyMatrix4(o.matrixWorld); return g; });
    const merged = mergeGeometries(geos, false); geos.forEach(g => g.dispose());
    const mesh = new THREE.Mesh(merged, m); mesh.castShadow = !(m.isMeshBasicMaterial); mesh.receiveShadow = true; out.add(mesh); after++;
  }
  for (const o of keep) { o.updateMatrixWorld(true); const c = o.clone(); c.matrixAutoUpdate = false; c.matrix.copy(o.matrixWorld); out.add(c); before++; after++; }
  group.clear(); group.add(out);
  return { before, after };
}
