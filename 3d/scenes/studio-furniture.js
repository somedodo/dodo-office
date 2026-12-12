// scenes/studio-furniture.js — 游戏工作室「Game Studio」自己的整套家具和道具（美术设定 scenes/game-artbible.md）。位置沿用 STATIONS / KB / ROUTE，保证角色、键盘、走位不穿模。
//   桌子 → 橡木台面 + 石墨 A 字腿的开发桌（显示器支臂 + 小屏图集：Unity 场景 / 游戏视图、Blender、DAW、看板、性能分析、Git 图…）   椅子 → 电竞椅（侧边一道血月红）
//   沙发 → 灰布矮沙发 + 三只墨奇抱枕   扶手椅 → 电竞椅   皮墩 → 懒人豆袋   INBOX → 存档格（插着软盘）   发布台 → 里程碑讲台 + 甘特翻板
//   Bully 的懒人沙发 → Boone 的超大豆袋 + 构建服务器机柜（dyn.leds）+ 柜顶警示转灯   茶水间 → 零食吧（小冰箱 + 零食架 + 咖啡机）
//   背墙屏幕框 → 石墨框 + 选中蓝角线；TOKEN 表 → 性能分析器风的表盘；SIZE 的天平 → Rhea 桌上的「平衡天平」（一边一把剑、一边一面盾）
//   另有：概念美术墙（背墙右段，贴《万象星域》参考图）、REVENANT 战甲展示柜、白板星球路线图、状态机白板、动捕角、街机、测试台的电视 + 主机
// 返回 { dyn, stations, labels, anim }：dyn 是 main.js 每帧要动的东西（契约见 scenes/README.md），anim 是 studio.js 每帧要动的小东西。
import * as THREE from 'three';
import { buildCouncilDeck } from './council-deck.js';
import { STATIONS, HOLO_AT, PIPE, WEBWIN, CREW_SHIFT, crewX, crewZ, shiftNew, textTex, hash, COUNCIL } from './kit.js';

const TAU = Math.PI * 2, V = (x, y, z) => new THREE.Vector3(x, y, z);
const SIGN = '"Avenir Next Condensed","Avenir Next",sans-serif';
const RED = '#ff2a3d', BLUE = '#4d9be6', SEL = '#2c5d87';
// 参谋席（工作室版：玩家测试观察廊）：石墨楼板 + 烟灰玻璃 + 选中蓝灯带；kind 'studio' → 挑台下面的东西由这里自己摆（council-deck 不认识这个 kind，就不摆它自己的）
export const STUDIO_DECK = { kind: 'studio', night: true, top: '#2e3036', fascia: '#1b1c20', post: '#2a2c31', rail: 'glass', railCol: '#9fb8d8', hand: '#8f949c', stair: '#3a3c42', riser: '#1b1c20', desk: '#b88a5a', leg: '#1b1c20', stool: '#3a3c42', plate: '#0d0e10', strip: BLUE, lamp: '#2a4a6a', signBg: '#1b1c20', signFg: '#d2d2d2', metal: true };

// 标牌图集：石墨底 + 浅灰字 + 左边一道彩条（Unity 编辑器的面板标题那种）——一种材质 → 合批后 1 次 draw call
function labelAtlas() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 2048; const c = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const mat = new THREE.MeshBasicMaterial({ map: tex, color: '#c8c8c8' });
  let n = 0;
  const add = (text, w, h, { bg = '#1e1f23', fg = '#e2e6ec', bar = BLUE } = {}) => {
    const i = n++, cx = (i % 4) * 512, cy = Math.floor(i / 4) * 128, asp = w / h;
    c.save(); c.translate(cx, cy); c.beginPath(); c.rect(0, 0, 512, 128); c.clip();
    c.fillStyle = bg; c.fillRect(0, 0, 512, 128);
    if (bar) { c.fillStyle = bar; c.fillRect(0, 0, 14, 128); }
    c.strokeStyle = 'rgba(255,255,255,.12)'; c.lineWidth = 4; c.strokeRect(2, 2, 508, 124);
    c.scale(4 / asp, 1);
    const W = 512 * asp / 4; c.fillStyle = fg; let px = 68; c.font = `700 ${px}px ${SIGN}`;
    while (c.measureText(text).width > W * .84 - (bar ? 20 : 0) && px > 16) { px -= 3; c.font = `700 ${px}px ${SIGN}`; }
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, W / 2 + (bar ? 7 : 0), 68);
    c.restore(); tex.needsUpdate = true;
    const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, (cx + uv.getX(k) * 512) / 2048, 1 - (cy + (1 - uv.getY(k)) * 128) / 2048);
    const m = new THREE.Mesh(g, mat); m.castShadow = false; return m;
  };
  return { add, mat, tex };
}
// 小屏图集：12 种画面（Unity 场景视图 / 游戏视图 / 层级面板 / Blender 视口 / DAW / 看板 / 性能分析器 / Git 图 / 状态机 / 控制台 / 关卡灰盒俯视 / 动画曲线）——装饰图形，不写具体数字
function monAtlas() {
  const CW = 256, CH = 160, cv = document.createElement('canvas'); cv.width = CW * 4; cv.height = CH * 3; const c = cv.getContext('2d');
  for (let i = 0; i < 12; i++) {
    const x0 = (i % 4) * CW, y0 = Math.floor(i / 4) * CH; c.save(); c.translate(x0, y0); c.beginPath(); c.rect(0, 0, CW, CH); c.clip();
    c.fillStyle = '#383838'; c.fillRect(0, 0, CW, CH); c.fillStyle = '#191919'; c.fillRect(0, 0, CW, 12); c.fillStyle = '#282828'; c.fillRect(0, 12, CW, 10);
    for (let k = 0; k < 3; k++) { c.fillStyle = k === 0 ? '#383838' : '#2f2f2f'; c.fillRect(4 + k * 44, 13, 40, 9); } c.fillStyle = BLUE; c.fillRect(4, 13, 40, 2);
    const kind = i;
    if (kind === 0 || kind === 7) {   // 场景视图：网格 + 灰盒 + 选中物体的三色手柄
      c.fillStyle = '#4a4a4a'; c.fillRect(0, 22, CW, CH); c.strokeStyle = 'rgba(255,255,255,.12)'; for (let k = 0; k < 14; k++) { c.beginPath(); c.moveTo(128 + (k - 7) * 30, 160); c.lineTo(128 + (k - 7) * 8, 60); c.stroke(); } for (let k = 0; k < 6; k++) { c.beginPath(); c.moveTo(0, 70 + k * 16); c.lineTo(CW, 70 + k * 16); c.stroke(); }
      for (const [x, y, w, h] of [[60, 80, 40, 40], [120, 70, 30, 60], [170, 95, 50, 25]]) { c.fillStyle = '#9a9a9a'; c.fillRect(x, y, w, h); c.fillStyle = '#7a7a7a'; c.fillRect(x + w, y + 6, 8, h - 6); }
      c.lineWidth = 3; c.strokeStyle = '#d24a3a'; c.beginPath(); c.moveTo(135, 100); c.lineTo(165, 100); c.stroke(); c.strokeStyle = '#6fbf4a'; c.beginPath(); c.moveTo(135, 100); c.lineTo(135, 70); c.stroke(); c.strokeStyle = '#3a7ad2'; c.beginPath(); c.moveTo(135, 100); c.lineTo(120, 115); c.stroke();
    } else if (kind === 1 || kind === 8) {   // 游戏视图：血月 + 城堡剪影
      const g = c.createLinearGradient(0, 22, 0, CH); g.addColorStop(0, '#3a0a14'); g.addColorStop(1, '#120408'); c.fillStyle = g; c.fillRect(0, 22, CW, CH);
      c.fillStyle = '#ff2a3d'; c.beginPath(); c.arc(190, 55, 20, 0, TAU); c.fill(); c.fillStyle = '#0a0306'; for (let k = 0; k < 9; k++) { const x = 20 + k * 26, h = 30 + hash(k + i) * 50; c.fillRect(x, CH - h, 16, h); c.beginPath(); c.moveTo(x - 2, CH - h); c.lineTo(x + 8, CH - h - 18); c.lineTo(x + 18, CH - h); c.fill(); }
      c.fillStyle = 'rgba(255,42,61,.8)'; for (let k = 0; k < 14; k++) c.fillRect(24 + hash(k * 3) * 210, CH - 20 - hash(k * 7) * 50, 3, 5);
    } else if (kind === 2) {   // 层级面板
      for (let r = 0; r < 9; r++) { c.fillStyle = r === 3 ? SEL : 'transparent'; if (r === 3) c.fillRect(0, 26 + r * 14, CW, 13); c.fillStyle = '#d2d2d2'; c.fillRect(10 + (r % 3) * 10, 30 + r * 14, 70 + hash(r) * 80, 5); }
    } else if (kind === 3 || kind === 9) {   // Blender 视口：橙色选中轮廓
      c.fillStyle = '#3d3d3d'; c.fillRect(0, 22, CW, CH); c.strokeStyle = 'rgba(255,255,255,.08)'; for (let k = 0; k < 16; k++) { c.beginPath(); c.moveTo(k * 16, 22); c.lineTo(k * 16, CH); c.stroke(); }
      c.fillStyle = '#c8c4b8'; c.beginPath(); c.ellipse(128, 92, 34, 40, 0, 0, TAU); c.fill(); c.fillStyle = '#1b1c20'; c.fillRect(102, 88, 52, 16); c.fillStyle = '#ff1e2e'; c.fillRect(108, 93, 14, 4); c.fillRect(134, 93, 14, 4);
      c.strokeStyle = '#e87d0d'; c.lineWidth = 2; c.beginPath(); c.ellipse(128, 92, 36, 42, 0, 0, TAU); c.stroke();
    } else if (kind === 4) {   // DAW
      for (let r = 0; r < 5; r++) { c.fillStyle = ['#ff2a3d', '#ffd24a', BLUE, '#ff9ec4', '#3cff8a'][r]; for (let x = 40; x < CW - 6; x += 3) { const a = Math.abs(Math.sin(x * .2 + r) * Math.sin(x * .05 + r * 2)) * 10; c.fillRect(x, 34 + r * 25 - a, 2, a * 2); } c.fillStyle = '#2a2a2a'; c.fillRect(4, 26 + r * 25, 32, 20); }
    } else if (kind === 5) {   // 看板
      for (let col = 0; col < 3; col++) { c.fillStyle = '#2a2a2a'; c.fillRect(6 + col * 84, 28, 78, 126); for (let r = 0; r < 4 - col; r++) { c.fillStyle = ['#ff2a3d', BLUE, '#3cff8a', '#ffd24a'][(r + col) % 4]; c.fillRect(10 + col * 84, 34 + r * 28, 4, 22); c.fillStyle = '#d2d2d2'; c.fillRect(18 + col * 84, 36 + r * 28, 56, 5); c.fillRect(18 + col * 84, 46 + r * 28, 40, 4); } }
    } else if (kind === 6) {   // 性能分析器
      for (let x = 0; x < 120; x++) { const v = 20 + hash(x * .7) * 30 + (x % 37 === 0 ? 40 : 0); c.fillStyle = '#4d9be6'; c.fillRect(6 + x * 2, CH - 10 - v, 2, v * .6); c.fillStyle = '#ffd24a'; c.fillRect(6 + x * 2, CH - 10 - v * .4, 2, v * .4 - v * .2); }
      c.strokeStyle = '#3cff8a'; c.setLineDash([4, 4]); c.beginPath(); c.moveTo(0, 90); c.lineTo(CW, 90); c.stroke(); c.setLineDash([]);
    } else if (kind === 10) {   // Git 图
      c.lineWidth = 3; for (let r = 0; r < 8; r++) { const y = 32 + r * 16; c.fillStyle = r % 3 === 1 ? '#e87d0d' : BLUE; c.beginPath(); c.arc(24 + (r % 3 === 1 ? 16 : 0), y, 4, 0, TAU); c.fill(); c.fillStyle = '#d2d2d2'; c.fillRect(56, y - 2, 60 + hash(r + 3) * 120, 4); }
      c.strokeStyle = BLUE; c.beginPath(); c.moveTo(24, 32); c.lineTo(24, 144); c.stroke(); c.strokeStyle = '#e87d0d'; c.beginPath(); c.moveTo(24, 40); c.lineTo(40, 48); c.lineTo(40, 96); c.lineTo(24, 104); c.stroke();
    } else {   // 控制台
      for (let r = 0; r < 9; r++) { c.fillStyle = r === 4 ? '#ffd24a' : r === 7 ? '#ff5a6a' : '#d2d2d2'; c.fillRect(20, 30 + r * 14, 80 + hash(r * 3) * 140, 5); c.beginPath(); c.arc(10, 32 + r * 14, 3, 0, TAU); c.fill(); }
    }
    c.restore();
  }
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const mat = new THREE.MeshBasicMaterial({ map: tex, color: '#c8c8c8' });
  const plane = (w, h, i) => { const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv; const cx = (i % 4) / 4, cy = 1 - (Math.floor(i / 4) + 1) / 3; for (let k = 0; k < uv.count; k++) uv.setXY(k, cx + uv.getX(k) / 4, cy + uv.getY(k) / 3); const m = new THREE.Mesh(g, mat); m.castShadow = false; return m; };
  return { plane, mat, tex };
}
// 概念图图集（assets/studio-concept.jpg：4×4，1024×768，每格 256×192 —— 《万象星域》ref/ 里的图缩小拼的）
// 0 血月王城 1 狼人荒野 2 蛛母 3 血翼巨兽 4 吸血鬼 5 狼人 6 恶魔熔域 7 巨型蜘蛛森林 8 巨狼王 9 骨翼群落 10 血月区域图 11 无限宇宙图鉴 12 REVENANT 13 墨奇 14 血月贵族 15 恶魔
async function conceptAtlas(own) {   // 等贴图到了再往下搭（静帧 / 预热那一遍就能画出来）
  let tex; try { tex = await new THREE.TextureLoader().loadAsync('assets/studio-concept.jpg'); } catch { tex = new THREE.Texture(); } tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; own.push(tex);
  const mat = new THREE.MeshBasicMaterial({ map: tex, color: '#d8d4cc' });
  const plane = (w, h, i) => { const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv, cx = (i % 4) / 4, cy = 1 - (Math.floor(i / 4) + 1) / 4; for (let k = 0; k < uv.count; k++) uv.setXY(k, cx + uv.getX(k) / 4 * .98 + .0025, cy + uv.getY(k) / 4 * .98 + .0025); const m = new THREE.Mesh(g, mat); m.castShadow = false; return m; };
  return { plane, mat };
}
// 地板：Unity 场景视图的网格（深灰 + 1 m 细线 + 每 4 m 一道亮一点的线）+ 很淡的灰盒胶带痕
function floorTex() {
  const t = textTex(256, 256, (c, w, h) => { c.fillStyle = '#30333a'; c.fillRect(0, 0, w, h); for (let i = 0; i < 1600; i++) { c.fillStyle = hash(i) > .5 ? 'rgba(255,255,255,.02)' : 'rgba(0,0,0,.08)'; c.fillRect(hash(i * 3.1) * w, hash(i * 7.3) * h, 2, 1); }
    c.strokeStyle = 'rgba(160,170,185,.16)'; c.lineWidth = 2; for (let k = 0; k < 4; k++) { c.beginPath(); c.moveTo(k * 64, 0); c.lineTo(k * 64, h); c.stroke(); c.beginPath(); c.moveTo(0, k * 64); c.lineTo(w, k * 64); c.stroke(); }
    c.strokeStyle = 'rgba(170,180,195,.32)'; c.lineWidth = 3; c.beginPath(); c.moveTo(1, 0); c.lineTo(1, h); c.moveTo(0, 1); c.lineTo(w, 1); c.stroke(); });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(24.6 / 4, 15.2 / 4); return t;
}

export async function buildStudioFurniture(root, SH, H) {
  const { M, box, cyl, put, basic, step, own } = H;
  const LB = labelAtlas(), MN = monAtlas(), CA = await conceptAtlas(own);
  const oak = M('#b88a5a', { rough: .6 }), oakD = M('#8a6440', { rough: .6 }), gph = M('#24262b', { rough: .6 }), gphD = M('#1b1c20', { rough: .6 }), metal = M('#8f949c', { rough: .3, metal: .8 });
  const fabric = M('#4a4d55', { rough: .9 }), fabricD = M('#3a3c42', { rough: .9 }), ivory = M('#e9e2d0', { rough: .4 }), white = M('#eef0f2', { rough: .5 }), redM = M('#c8222f', { rough: .5 });
  const dyn = {}, anim = { beacon: null, turntable: null, mocap: [], arcade: null };
  const AO = [], ao = (x, z, w, d, ry = 0) => AO.push([x, z, w, d, ry]);
  const grp = (x, z, ry = 0, y = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; SH.add(g); return g; };
  const label = (text, x, y, z, ry, w, h, o, parent = SH, rx = 0) => { const m = LB.add(text, w, h, o); m.position.set(x, y, z); m.rotation.set(rx, ry, 0); parent.add(m); return m; };
  const ball = (r, mat, x, y, z, parent = SH, seg = 10) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.max(6, seg * .6 | 0)), mat); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m; };
  const blue = basic(BLUE), red = basic(RED);
  let mi = 0;
  // 显示器：支臂 + 黑框 + 图集画面（朝 +z）
  const mon = (g, x, y, z, w = .56, h = .34, ry = 0, pole = .3) => { const t = new THREE.Group(); t.position.set(x, y, z); t.rotation.y = ry; g.add(t); box(w + .04, h + .04, .035, .01, gphD, 0, 0, 0, t); const p = MN.plane(w, h, (mi++ * 7) % 12); p.position.z = .02; t.add(p); box(.03, pole, .03, .01, gphD, 0, -pole / 2, -.04, t).castShadow = false; return t; };

  // ---------- 开发桌：橡木台面 + 石墨 A 字腿 + 横梁 + 理线槽 + 桌下一道选中蓝灯带 + 支臂上的显示器 + 前沿名牌 ----------
  function devDesk(x, z, w, d, h, ry, { lab = null, labCol = BLUE, mons = 2, lamp = false } = {}) {
    const g = grp(x, z, ry); ao(x, z, w * 1.1, d * 1.4, ry);
    box(w, .06, d, .02, oak, 0, h - .03, 0, g);
    box(w + .02, .05, .04, .01, oakD, 0, h - .035, d / 2, g);
    for (const s of [-1, 1]) { const lx = s * (w / 2 - .12); for (const dz of [-1, 1]) { const l = box(.06, h - .06, .06, .01, gph, lx, (h - .06) / 2, dz * d * .32, g); l.rotation.x = -dz * .12; } box(.06, .06, d * .7, .01, gph, lx, .05, 0, g); }
    box(w - .3, .05, .05, .01, gph, 0, h * .35, -d * .3, g);
    box(w - .4, .08, .16, .02, gphD, 0, h - .12, -d * .3, g);   // 理线槽
    const strip = new THREE.Mesh(new THREE.BoxGeometry(w - .3, .015, .015), blue); strip.position.set(0, h - .075, d / 2 - .06); g.add(strip);
    if (mons) { const sx = w / 2 - .34; mon(g, -sx, h + .32, -d * .22, .56, .34, .3); if (mons >= 2) mon(g, sx, h + .32, -d * .22, .56, .34, -.3); if (mons >= 3) mon(g, -sx - .5, h + .32, -d * .22 + .12, .5, .32, .62); if (mons >= 4) mon(g, sx + .5, h + .32, -d * .22 + .12, .5, .32, -.62); }
    if (lamp) { const lx = -w / 2 + .2; cyl(.08, .1, .03, gphD, lx, h + .015, d * .2, 12, g); const arm = cyl(.012, .012, .5, metal, lx, h + .26, d * .2, 6, g); arm.rotation.z = .2; const sh = new THREE.Mesh(new THREE.ConeGeometry(.1, .14, 14, 1, true), M('#1b1c20', { rough: .4, side: THREE.DoubleSide })); sh.position.set(lx + .08, h + .5, d * .2); sh.rotation.z = Math.PI - .5; g.add(sh); }
    if (lab) label(lab, w * .12, h - .07, d / 2 + .024, 0, Math.min(1.2, w * .44), .12, { bar: labCol }, g);
    return g;
  }
  // 电竞椅：在人身后半步（人站着办公，椅子露出靠背）——石墨 + 侧边一道血月红
  const chair = (s) => { const bx = s.x - Math.sin(s.ry) * .7, bz = s.z - Math.cos(s.ry) * .7; const g = grp(bx, bz, s.ry); cyl(.04, .04, .4, metal, 0, .22, 0, 8, g); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU, l = box(.36, .03, .05, .01, gphD, Math.cos(a) * .17, .04, Math.sin(a) * .17, g); l.rotation.y = -a; } box(.56, .1, .52, .05, gph, 0, .45, 0, g); box(.54, .78, .1, .06, gph, 0, .92, -.25, g); for (const sx of [-1, 1]) box(.06, .7, .11, .02, redM, sx * .25, .92, -.25, g); box(.3, .14, .1, .05, gph, 0, 1.38, -.25, g); };
  // 屏幕支架：石墨细杆 + 选中蓝细环 + 圆底座（屏幕是实物，不漂）
  const mast = (k) => { const [x, y, z, w, hh] = HOLO_AT[k]; const top = y - hh / 2 - .02; cyl(.03, .036, top, gphD, x, top / 2, z, 8); cyl(.042, .042, .04, blue, x, top - .14, z, 8); cyl(.17, .2, .04, gph, x, .02, z, 14); box(Math.min(.62, w * .3), .04, .06, .02, gphD, x, top, z); };
  // 盆栽：龟背竹（石墨方盆）
  const planter = (x, z, s = 1) => {
    const g = grp(x, z, hash(x + z) * 6); g.scale.setScalar(s); ao(x, z, .9 * s, .9 * s);
    box(.56, .56, .56, .05, gph, 0, .28, 0, g); box(.5, .02, .5, .01, M('#2a1c12', { rough: 1 }), 0, .57, 0, g);
    const leaf = M('#2f6a3a', { rough: .75 });
    for (let i = 0; i < 9; i++) { const a = i / 9 * TAU, st = cyl(.015, .02, .7 + hash(i) * .5, M('#3d5a2a'), Math.cos(a) * .1, .9 + hash(i) * .2, Math.sin(a) * .1, 5, g); st.rotation.set(Math.sin(a) * .5, 0, -Math.cos(a) * .5); const l = new THREE.Mesh(new THREE.CircleGeometry(.24, 10), M('#2f6a3a', { rough: .75, side: THREE.DoubleSide })); l.position.set(Math.cos(a) * .42, 1.25 + hash(i * 3) * .35, Math.sin(a) * .42); l.rotation.set(-1.1 + hash(i) * .6, a, 0); l.castShadow = true; g.add(l); }
  };

  // ===== 工位 =====
  devDesk(-1.6, 6.4, 3.0, 1.1, .62, 0, { lab: 'DODO · EXEC PRODUCER', labCol: RED, mons: 4, lamp: true });
  // Dodo 桌上：一只 REVENANT 小手办 + 一副耳机挂架
  { const g = grp(-.45, 6.55, -.3, .62); box(.16, .03, .16, .02, gphD, 0, .015, 0, g); box(.11, .14, .08, .03, ivory, 0, .1, 0, g); ball(.055, ivory, 0, .21, 0, g, 10); box(.07, .02, .02, .005, red, 0, .21, .05, g); box(.1, .1, .02, .01, M('#5a1a1e', { rough: .9 }), 0, .1, -.05, g);
    const hg = grp(-2.8, 6.45, .2, .62); cyl(.06, .07, .02, gphD, 0, .01, 0, 10, hg); cyl(.012, .012, .3, metal, 0, .16, 0, 6, hg); const band = new THREE.Mesh(new THREE.TorusGeometry(.08, .015, 6, 14, Math.PI), gphD); band.position.y = .3; hg.add(band); }
  devDesk(crewX('mireya', -7.4), crewZ('mireya', 1.5), 2.4, .95, .58, 0, { lab: 'CREATIVE · NARRATIVE', labCol: RED, mons: 2 });
  devDesk(crewX('cici', -3.75), crewZ('cici', 1.98), 1.5, .8, .5, -.35, { lab: 'TECH ART · BLENDER', labCol: '#e87d0d', mons: 1 });
  devDesk(crewX('diandian', .5), crewZ('diandian', 1.6), 2.6, 1.0, .6, 0, { lab: 'AUDIO', labCol: '#ffd24a', mons: 2 });
  devDesk(crewX('eva', 4.6), crewZ('eva', 1.6), 3.0, 1.0, .58, 0, { lab: 'GAMEPLAY · C#', labCol: BLUE, mons: 2 });
  devDesk(10.0, -.9, 2.0, 1.0, .58, 0, { lab: 'LEVEL DESIGN', labCol: '#ff9a3a', mons: 1 });
  // QA 测试台：一张长桌 + 一台电视（立在桌上）+ 主机 + 两只手柄 + 软木板贴满 BUG 便利贴
  { const g = devDesk(9.7, -3.9, 2.4, 1.0, .62, 0, { lab: 'QA · PLAYTEST BENCH', labCol: '#3cff8a', mons: 0, lamp: true });
    const tv = new THREE.Group(); tv.position.set(.35, .62, -.2); g.add(tv); box(1.1, .66, .05, .02, gphD, 0, .42, 0, tv); box(.3, .06, .2, .02, gphD, 0, .03, 0, tv); box(.05, .1, .05, .01, gphD, 0, .1, 0, tv);
    const scr = MN.plane(1.02, .58, 8); scr.position.set(0, .42, .03); tv.add(scr);
    box(.42, .07, .32, .02, M('#e8eaee', { rough: .4 }), -.7, .655, .05, g); box(.38, .01, .01, .004, blue, -.7, .69, .21, g);
    const pad = (x, ry) => { const p = new THREE.Group(); p.position.set(x, .66, .3); p.rotation.y = ry; g.add(p); box(.24, .05, .13, .03, gphD, 0, 0, 0, p); for (const s of [-1, 1]) box(.07, .05, .12, .03, gphD, s * .1, -.01, .06, p); };
    pad(-.2, .3); pad(.95, -.2);
    const cork = textTex(256, 180, (c, w, h) => { c.fillStyle = '#b08a5a'; c.fillRect(0, 0, w, h); for (let i = 0; i < 500; i++) { c.fillStyle = `rgba(80,50,20,${.1 + hash(i) * .2})`; c.fillRect(hash(i * 3) * w, hash(i * 5) * h, 2, 2); } const notes = ['BUG #12 clip', 'softlock?', 'glide fps', 'cape pink!', 'portal 30s', 'repro 5/5', 'save ok', 'wolf stuck']; notes.forEach((t, i) => { const x = 10 + (i % 4) * 61, y = 12 + Math.floor(i / 4) * 82; c.save(); c.translate(x + 26, y + 30); c.rotate((hash(i) - .5) * .2); c.fillStyle = ['#ffe27a', '#ffb3c8', '#a8e8ff', '#c8ffb0'][i % 4]; c.fillRect(-26, -30, 54, 58); c.fillStyle = '#2a2a2a'; c.font = '700 9.5px sans-serif'; c.fillText(t, -22, -6); c.fillStyle = RED; c.beginPath(); c.arc(0, -26, 3.5, 0, TAU); c.fill(); c.restore(); }); });
    box(1.2, .82, .04, .02, oakD, -.6, 1.75, -.48, g); const cp = new THREE.Mesh(new THREE.PlaneGeometry(1.12, .74), new THREE.MeshStandardMaterial({ map: cork, roughness: .9 })); cp.position.set(-.6, 1.75, -.455); g.add(cp); for (const s of [-1, 1]) box(.04, 1.2, .04, .01, gphD, -.6 + s * .55, 1.0, -.48, g); }
  // 二楼参谋席（工作室版：玩家测试观察廊）
  { const D = await buildCouncilDeck({ box, cyl, put, M, B: basic, textTex, parent: SH, root, step, tag: (text, x, y, z, ry, w, h, col, o) => label(text, x, y, z, ry, w, h, { bar: col, ...(o?.fg && o.fg !== '#ffffff' ? { fg: o.fg } : {}) }) }, STUDIO_DECK); Object.assign(dyn, D.dyn); underDeck(); }
  for (const [k, s] of Object.entries(STATIONS)) if (s.y === 0 && k !== 'dodo' && !['gpt', 'gemini', 'qwen', 'grok'].includes(k)) chair(s);
  for (const k of ['dodo', 'mireya', 'cici', 'diandian', 'eva', 'grey', 'size', 'xiaoshan']) mast(k);
  await step();

  // —— 挑台下面（只用背墙那一条 0.6 m 深的地方）：一排装满设定集和游戏盒的书架 + 一台老 CRT + 一盆龟背竹 ——
  function underDeck() {
    const { x0, z0 } = COUNCIL.deck, zc = z0 + .32;
    box(3.0, 1.5, .46, .03, gph, -10.2, .75, zc); for (const y of [.52, 1.0]) box(2.92, .03, .42, .01, oakD, -10.2, y, zc + .01);
    const sp = ['#c8222f', '#2c5d87', '#e87d0d', '#e9e2d0', '#3a3c42', '#7cc8b0', '#ff9ec4', '#ffd24a']; for (let r = 0; r < 3; r++) for (let i = 0; i < 10; i++) { const b = box(.1 + (i % 3) * .05, .32 + ((i + r) % 3) * .05, .3, .01, M(sp[(i * 3 + r) % 8], { rough: .7 }), -11.5 + i * .28, .3 + r * .48, zc + .05); if (i % 7 === 6) b.rotation.z = .2; }
    label('ARTBOOKS · GAMES · REFS', -10.2, 1.6, zc + .24, 0, 1.4, .16, { bar: RED });
    // 老 CRT 电视（屏里是游戏视图）+ 一台老主机
    { const tx = -7.9; box(.9, .5, .55, .03, gph, tx, .25, zc); box(.8, .66, .62, .08, M('#8a8478', { rough: .6 }), tx, .84, zc); const s = MN.plane(.6, .46, 1); s.position.set(tx, .86, zc + .315); SH.add(s); box(.5, .08, .3, .02, M('#5a5a5e'), tx, .54, zc + .1); }
    planter(-5.9, zc + .05, .85); void x0;
  }

  const _nmireya = [SH, root].map(p => p.children.length);
  // Selene：故事板（软木板：REVENANT / 墨奇 / 血月贵族三张设定 + 七重封印的故事卡）
  { const g = grp(-9.35, .9, .55);
    box(2.0, 1.45, .07, .03, gphD, 0, 1.6, -.02, g); box(2.06, 1.51, .04, .02, redM, 0, 1.6, -.06, g);
    const cork = textTex(512, 360, (c) => { c.fillStyle = '#9a7650'; c.fillRect(0, 0, 512, 360); for (let i = 0; i < 900; i++) { c.fillStyle = `rgba(60,40,20,${.08 + hash(i) * .18})`; c.fillRect(hash(i * 3) * 512, hash(i * 5) * 360, 2, 2); }
      c.fillStyle = '#1b1c20'; c.font = `700 30px ${SIGN}`; c.fillText('THE SEVEN SEALS · STORY', 18, 40);
      const beats = ['SEAL I · BLOOD MOON', 'who hired REVENANT?', 'MOCHI feels the relic', 'the exit portal is hidden', 'release or re-seal?'];
      beats.forEach((t, i) => { const x = 330, y = 64 + i * 56; c.save(); c.translate(x + 80, y + 22); c.rotate((hash(i) - .5) * .05); c.fillStyle = '#f2ead8'; c.fillRect(-80, -22, 164, 46); c.fillStyle = '#1b1c20'; c.font = '600 15px sans-serif'; c.fillText(t, -72, 6); c.fillStyle = RED; c.beginPath(); c.arc(0, -20, 5, 0, TAU); c.fill(); c.restore(); }); });
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(1.88, 1.33), new THREE.MeshStandardMaterial({ map: cork, roughness: .85 })); pl.position.set(0, 1.6, .02); g.add(pl);
    [[12, -.68], [13, -.24], [14, -.68]].forEach(([i, x], k) => { const p = CA.plane(.4, .52, i); p.position.set(x + (k === 2 ? .44 : 0), k === 2 ? 1.36 : 1.77, .03); p.rotation.z = (hash(i) - .5) * .06; g.add(p); });
    for (const s of [-1, 1]) box(.06, 2.4, .06, .02, gphD, s * .7, 1.2, .1, g);
    box(1.6, .05, .4, .02, oak, 0, .86, .08, g); for (let i = 0; i < 3; i++) box(.34, .05, .26, .01, M(['#1b1c20', '#f2ead8', '#5a1a1e'][i], { rough: .8 }), -.4, .91 + i * .05, .1, g); }
  [SH, root].forEach((p, i) => shiftNew(p, _nmireya[i], ...CREW_SHIFT.mireya));
  const _ncici = [SH, root].map(p => p.children.length);
  // Mika：雕刻转台（一只 REVENANT 头盔胸像，慢慢转）+ 一筒数位笔
  { const g = grp(-2.15, .5, -.45);
    cyl(.32, .36, .7, gph, 0, .35, .05, 18, g); cyl(.34, .34, .03, metal, 0, .71, .05, 18, g);
    const tt = new THREE.Group(); tt.position.set(-2.15, .72, .55); root.add(tt); anim.turntable = tt;
    const iv = new THREE.MeshStandardMaterial({ color: '#e9e2d0', roughness: .45 }), dk = new THREE.MeshStandardMaterial({ color: '#1b1c20', roughness: .4 });
    const head = new THREE.Mesh(new THREE.SphereGeometry(.2, 18, 14), iv); head.scale.set(1, 1.1, 1.05); head.position.y = .32; head.castShadow = true; tt.add(head);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(.12, .17, .14, 14), dk); neck.position.y = .08; tt.add(neck);
    const vis = new THREE.Mesh(new THREE.BoxGeometry(.3, .08, .1), dk); vis.position.set(0, .3, .16); tt.add(vis);
    for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.BoxGeometry(.08, .02, .02), new THREE.MeshBasicMaterial({ color: '#ff1e2e' })); e.position.set(s * .07, .31, .215); tt.add(e); }
    const ring = new THREE.Mesh(new THREE.TorusGeometry(.035, .01, 6, 14), new THREE.MeshBasicMaterial({ color: '#ff1e2e' })); ring.position.set(0, .44, .17); tt.add(ring);
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(.008, .008, .16, 5), dk); ant.position.set(.13, .5, -.02); ant.rotation.z = -.4; tt.add(ant); }
  [SH, root].forEach((p, i) => shiftNew(p, _ncici[i], ...CREW_SHIFT.cici));
  const _ndiandian = [SH, root].map(p => p.children.length);
  // Theo：MIDI 键盘 + 一对监听音箱（桌角）
  { const g = grp(1.3, 1.86, 0);
    const kb = textTex(256, 48, (c, w, h) => { c.fillStyle = '#f4f4f2'; c.fillRect(0, 0, w, h); c.fillStyle = '#1b1c20'; for (let i = 0; i <= 25; i++) c.fillRect(i * w / 25, 0, 1.5, h); for (let i = 0; i < 25; i++) if ([1, 2, 4, 5, 6].includes(i % 7)) c.fillRect(i * w / 25 - 3, 0, 6, h * .6); });
    box(.86, .06, .26, .02, gphD, -.15, .63, .1, g); const k = new THREE.Mesh(new THREE.PlaneGeometry(.78, .14), new THREE.MeshStandardMaterial({ map: kb, roughness: .5 })); k.rotation.x = -Math.PI / 2; k.position.set(-.15, .665, .14); g.add(k);
    for (const sx of [-.75, .55]) { box(.24, .38, .26, .03, gphD, sx, .79, -.25, g); const cone = cyl(.08, .08, .02, M('#2a2c31'), sx, .76, -.115, 14, g); cone.rotation.x = Math.PI / 2; cyl(.035, .035, .02, M('#2a2c31'), sx, .9, -.115, 10, g).rotation.x = Math.PI / 2; } }
  [SH, root].forEach((p, i) => shiftNew(p, _ndiandian[i], ...CREW_SHIFT.diandian));
  const _neva = [SH, root].map(p => p.children.length);
  // PATCH-7：带轮子的白板「怪物状态机」（照 01 文档的感知 / 状态机）
  { const g = grp(2.2, -2.3, .25);
    const wb = textTex(600, 400, (c, w, h) => { c.fillStyle = '#f7f7f4'; c.fillRect(0, 0, w, h); c.font = '700 26px "Marker Felt","Chalkboard SE",sans-serif'; c.fillStyle = '#1b3a8a'; c.fillText('MonsterBrain · states', 20, 36);
      const st = [['IDLE', 70, 110], ['SUSPICIOUS', 240, 90], ['ALERT', 430, 130], ['HUNT', 430, 270], ['SEARCH', 210, 290]];
      c.lineWidth = 3; st.forEach(([t, x, y], i) => { c.strokeStyle = i === 3 ? '#c8102e' : '#1b3a8a'; c.beginPath(); c.ellipse(x, y, 70, 30, 0, 0, TAU); c.stroke(); c.fillStyle = c.strokeStyle; c.font = '700 20px "Marker Felt","Chalkboard SE",sans-serif'; c.textAlign = 'center'; c.fillText(t, x, y + 7); c.textAlign = 'left'; });
      c.strokeStyle = '#333'; const ar = (a, b) => { c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke(); }; ar([140, 105], [170, 98]); ar([310, 100], [365, 120]); ar([430, 160], [430, 240]); ar([360, 280], [280, 288]); ar([150, 270], [80, 140]);
      c.font = '600 17px "Marker Felt","Chalkboard SE",sans-serif'; c.fillStyle = '#555'; c.fillText('sight · hearing · smell · tremor', 20, 380);
      c.fillStyle = '#ffe27a'; c.fillRect(470, 300, 110, 80); c.fillStyle = '#333'; c.font = '600 16px sans-serif'; c.fillText('MOCHI reads', 478, 330); c.fillText('emotion!', 478, 352); });
    box(1.9, 1.3, .05, .02, M('#d8dadf', { rough: .4, metal: .8 }), 0, 1.6, -.03, g);
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.2), new THREE.MeshStandardMaterial({ map: wb, roughness: .5 })); pl.position.set(0, 1.6, 0); g.add(pl);
    for (const s of [-1, 1]) { box(.05, 2.25, .05, .01, metal, s * .9, 1.12, -.06, g); box(.05, .05, .7, .01, metal, s * .9, .1, -.06, g); for (const dz of [-.3, .2]) ball(.05, gphD, s * .9, .05, -.06 + dz, g, 8); }
    box(1.6, .04, .1, .01, metal, 0, .97, .03, g); }
  [SH, root].forEach((p, i) => shiftNew(p, _neva[i], ...CREW_SHIFT.eva));
  await step();

  // Juno：里程碑讲台（人站在上面，台面高 .5）+ 一块甘特翻板（P0–P3，日期照 00 总纲 §5）
  { const g = grp(-8.4, 5.0, 0); ao(-8.4, 5.0, 2.4, 1.3);
    box(2.2, .5, 1.0, .04, gph, 0, .25, 0, g); box(2.24, .05, 1.04, .02, oak, 0, .505, 0, g); box(2.2, .03, .03, .01, blue, 0, .05, .51, g);
    label('MILESTONES · PRODUCER', .1, .3, .512, 0, 1.3, .16, { bar: '#7cc8b0' }, g); }
  { const g = grp(-9.15, 4.55, .25);
    const gt = textTex(360, 300, (c, w, h) => { c.fillStyle = '#f7f7f4'; c.fillRect(0, 0, w, h); c.fillStyle = '#1b1c20'; c.font = `700 24px ${SIGN}`; c.fillText('ROADMAP · 万象星域', 14, 30);
      const rows = [['P0 vista + tour', 0, 40, '#3cb371'], ['P1 three cores + blood moon', 30, 140, '#2c5d87'], ['P2 zombie planet', 170, 90, '#e87d0d'], ['P3 steam demo', 255, 50, '#c8222f']];
      rows.forEach(([t, x, wd, col], i) => { const y = 64 + i * 52; c.fillStyle = col; c.fillRect(20 + x, y, wd, 20); c.fillStyle = '#333'; c.font = '600 14px sans-serif'; c.fillText(t, 20, y + 38); });
      c.strokeStyle = '#c8222f'; c.lineWidth = 2; c.setLineDash([5, 4]); c.beginPath(); c.moveTo(56, 50); c.lineTo(56, 280); c.stroke(); c.setLineDash([]); c.fillStyle = '#c8222f'; c.font = '700 12px sans-serif'; c.fillText('today', 60, 290);
      c.fillStyle = '#555'; c.font = '600 12px Menlo,monospace'; c.fillText('10-18     12-31     03-15   04', 20, 56); });
    for (const s of [-1, 1]) { const l = box(.05, 1.75, .05, .01, gphD, s * .42, .87, .15, g); l.rotation.x = -.12; } box(.05, 1.6, .05, .01, gphD, 0, .78, -.3, g).rotation.x = .3;
    box(.96, .8, .03, .01, gphD, 0, 1.35, .05, g); const p = new THREE.Mesh(new THREE.PlaneGeometry(.9, .75), new THREE.MeshStandardMaterial({ map: gt, roughness: .8 })); p.position.set(0, 1.35, .07); g.add(p); }
  // 门口收件台 → 存档格（2×3 个格子，插着 3.5 寸软盘 + 小号码牌）
  { const g = grp(-7.25, 7.15, .1);
    box(1.9, 1.1, .72, .04, gph, 0, .55, 0, g); box(1.96, .05, .76, .02, oak, 0, 1.12, 0, g);
    const fc = ['#2c5d87', '#c8222f', '#e87d0d', '#3a3c42', '#7cc8b0', '#e9e2d0'];
    for (let i = 0; i < 6; i++) { const x = -.62 + (i % 3) * .62, y = .32 + Math.floor(i / 3) * .46; box(.5, .34, .04, .02, gphD, x, y, .35, g); box(.1, .05, .01, .005, blue, x, y + .2, .372, g); if (i !== 4) for (let k = 0; k < 2; k++) { const f = box(.2, .2, .02, .005, M(fc[(i + k) % 6], { rough: .5 }), x - .06 + k * .1, y + .02, .37 + k * .01, g); f.rotation.z = (hash(i * 3 + k) - .5) * .25; box(.12, .06, .005, .002, white, x - .06 + k * .1, y - .03, .382 + k * .01, g).rotation.z = f.rotation.z; } }
    label('SAVE SLOTS · INBOX', 0, 1.3, .1, 0, 1.2, .2, { bar: BLUE }, g); for (const s of [-1, 1]) box(.03, .2, .03, .01, metal, s * .5, 1.2, .1, g); }
  await step();

  // ===== 茶水间 → 零食吧：石墨柜 + 橡木台面 + 玻璃门小冰箱（一排汽水）+ 咖啡机 + 零食架（顶不过 1.75：别挡 Dodo 的屏幕）=====
  { const g = grp(-2.4, 5.4, 0);
    box(2.6, .86, .78, .04, gph, -.4, .43, -.9, g); box(2.72, .08, .9, .03, oak, -.4, .9, -.9, g);
    // 小冰箱（柜子右半边，玻璃门里一排排罐子）
    box(.62, .8, .05, .02, M('#9fb8d8', { rough: .1, metal: .3 }), .55, .44, -.49, g); for (let r = 0; r < 3; r++) for (let i = 0; i < 4; i++) cyl(.04, .04, .14, M(['#c8222f', '#2c5d87', '#3cb371', '#ffd24a'][(i + r) % 4], { rough: .3 }), .37 + i * .12, .18 + r * .24, -.6, 8, g);
    box(.6, .02, .02, .005, blue, .55, .84, -.47, g);
    // 咖啡机 + 杯子
    box(.42, .5, .4, .05, gphD, -.2, 1.19, -1.0, g); box(.3, .12, .04, .02, metal, -.2, 1.3, -.79, g); cyl(.045, .035, .08, white, -.2, .98, -.82, 10, g); cyl(.045, .035, .08, M('#e87d0d', { rough: .4 }), .05, .98, -.75, 10, g);
    // 零食架
    box(.06, .74, .3, .02, oak, -1.5, 1.3, -1.12, g); box(.06, .74, .3, .02, oak, -.75, 1.3, -1.12, g); for (const y of [1.28, 1.66]) box(.8, .04, .32, .02, oak, -1.12, y, -1.12, g);
    for (let i = 0; i < 4; i++) { box(.14, .2, .1, .02, M(['#ff9ec4', '#ffd24a', '#c8222f', '#7cc8b0'][i], { rough: .6 }), -1.38 + i * .18, 1.4, -1.12, g); box(.12, .1, .1, .03, M(['#e87d0d', '#2c5d87', '#e9e2d0', '#3cb371'][i], { rough: .6 }), -1.38 + i * .18, 1.73, -1.12, g); }
    label('SNACK BAR · FUEL', -.4, .64, -.49, 0, .95, .2, { bar: RED }, g); }
  await step();

  // ===== 客厅 PLAYTEST LOUNGE：灰布矮沙发（三座）+ 三只墨奇抱枕 + 电竞椅 + 懒人豆袋 + 矮茶几（手柄、零食、设定集）+ 地毯 + PATCH-7 的充电座 + 街机 =====
  // 长沙发：x 1.25…6.55，座面顶 ≈ .45，靠背顶 ≤ .95（走位从后面跳过来）
  { const g = grp(3.9, 4.95, 0); ao(3.9, 4.85, 5.8, 1.6);
    box(5.0, .26, .95, .06, fabricD, 0, .15, .05, g);
    for (let i = 0; i < 3; i++) box(1.62, .17, .88, .08, fabric, -1.66 + i * 1.66, .36, .07, g);
    box(5.3, .5, .3, .12, fabric, 0, .66, -.47, g);
    for (const s of [-1, 1]) box(.36, .5, 1.0, .12, fabric, s * 2.62, .38, 0, g);
    for (const x of [-2.3, 2.3]) for (const z of [-.4, .4]) cyl(.03, .03, .05, metal, x, .025, z, 8, g); }
  // 墨奇抱枕：白灰毛的圆脸 + 两只粉色半透明大蝠耳 + 两颗红眼（沙发靠背前三只、Boone 豆袋上一只）
  const earM = M('#ff9ec4', { rough: .6 }), furM = M('#e8e6ea', { rough: .9 }), eyeM = basic('#ff2a3d');
  const mochi = (x, y, z, ry = 0, s = 1) => { const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; g.scale.setScalar(s); SH.add(g);
    const b = new THREE.Mesh(new THREE.SphereGeometry(.22, 14, 10), furM); b.scale.set(1.15, .95, .7); b.castShadow = true; g.add(b);
    for (const sx of [-1, 1]) { const e = new THREE.Mesh(new THREE.ConeGeometry(.12, .34, 3), earM); e.scale.z = .25; e.position.set(sx * .17, .26, 0); e.rotation.z = -sx * .55; g.add(e); const ey = new THREE.Mesh(new THREE.SphereGeometry(.028, 8, 6), eyeM); ey.position.set(sx * .075, .02, .15); g.add(ey); }
    const n = new THREE.Mesh(new THREE.SphereGeometry(.018, 6, 5), basic('#2a2024')); n.position.set(0, -.04, .155); g.add(n); return g; };
  mochi(2.45, .66, 4.72, .05); mochi(3.95, .66, 4.72, 0, 1.05); mochi(5.35, .66, 4.72, -.05);
  // Selene 的电竞椅（座面 .45）
  { const g = grp(-5.6, 4.95, .2); ao(-5.6, 4.85, 1.4, 1.3);
    cyl(.05, .05, .3, metal, 0, .2, 0, 8, g); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU, l = box(.5, .04, .07, .01, gphD, Math.cos(a) * .24, .05, Math.sin(a) * .24, g); l.rotation.y = -a; }
    box(1.0, .14, .85, .07, gph, 0, .38, .05, g); box(1.0, 1.05, .2, .1, gph, 0, .95, -.38, g); for (const s of [-1, 1]) { box(.1, .95, .21, .03, redM, s * .38, .95, -.38, g); box(.14, .26, .7, .05, gph, s * .52, .55, 0, g); }
    box(.5, .18, .12, .06, redM, 0, 1.42, -.38, g); }
  // Mika 的懒人豆袋（座面 .3）
  { const b = new THREE.Mesh(new THREE.SphereGeometry(.55, 16, 10), M('#e87d0d', { rough: .9 })); b.scale.set(1, .5, 1); b.position.set(-4.3, .22, 7.1); b.castShadow = b.receiveShadow = true; SH.add(b); ao(-4.3, 7.1, 1.2, 1.2); }
  // 地毯（深色，中间一轮像素血月 + 一圈选中蓝）
  { const rt = textTex(512, 256, (c, w, h) => { c.fillStyle = '#2a2c34'; c.fillRect(0, 0, w, h); c.strokeStyle = BLUE; c.lineWidth = 6; c.strokeRect(14, 14, w - 28, h - 28); const px = 12; for (let y = -6; y <= 6; y++) for (let x = -6; x <= 6; x++) if (x * x + y * y <= 36) { c.fillStyle = (x + y) % 3 === 0 ? '#ff2a3d' : '#c8222f'; c.fillRect(w / 2 + x * px - px / 2, h / 2 + y * px - px / 2, px - 1, px - 1); } for (let i = 0; i < 1200; i++) { c.fillStyle = 'rgba(0,0,0,.12)'; c.fillRect(hash(i) * w, hash(i * 3) * h, 2, 2); } });
    const m = new THREE.Mesh(new THREE.BoxGeometry(6.4, .02, 3.2), M('#ffffff', { map: rt, rough: 1 })); m.receiveShadow = true; put(m, 3.9, .012, 6.1); }
  label('PLAYTEST LOUNGE', 3.9, .05, 7.6, 0, 1.6, .3, { bar: RED }, SH, -Math.PI / 2.3);
  // 矮茶几：橡木 + 两只手柄 + 一碗零食 + 一本设定集
  { const g = grp(3.9, 6.25, 0); box(1.5, .06, .85, .03, oak, 0, .36, 0, g); for (const x of [-.65, .65]) for (const z of [-.35, .35]) box(.05, .34, .05, .01, gphD, x, .17, z, g);
    const pad = (x, z, ry, col) => { const p = new THREE.Group(); p.position.set(x, .4, z); p.rotation.y = ry; g.add(p); box(.26, .05, .14, .03, M(col, { rough: .45 }), 0, 0, 0, p); for (const s of [-1, 1]) box(.08, .05, .13, .03, M(col, { rough: .45 }), s * .11, -.01, .06, p); };
    pad(-.4, .12, .4, '#2a2c31'); pad(-.05, -.15, -.3, '#e9e2d0');
    cyl(.16, .1, .1, white, .45, .44, .1, 14, g); for (let i = 0; i < 6; i++) ball(.035, M(['#ffd24a', '#e87d0d', '#c8222f'][i % 3], { rough: .7 }), .45 + Math.cos(i) * .07, .5, .1 + Math.sin(i) * .07, g, 6);
    box(.46, .04, .34, .01, M('#1b1c20', { rough: .6 }), .3, .41, -.22, g).rotation.y = .3; box(.3, .005, .06, .002, red, .3, .433, -.22, g).rotation.y = .3; }
  // PATCH-7 的充电座：石墨圆台 + 金属圈 + 选中蓝发光圈（充电时 main.js 让它呼吸）
  { cyl(.8, .86, .1, gph, 7.0, .05, 7.0, 28); const r2 = new THREE.Mesh(new THREE.TorusGeometry(.8, .03, 8, 40), metal); r2.rotation.x = -Math.PI / 2; r2.position.set(7.0, .1, 7.0); SH.add(r2);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(.6, .035, 8, 40), new THREE.MeshBasicMaterial({ color: BLUE, transparent: true, opacity: .9 })); ring.rotation.x = -Math.PI / 2; ring.position.set(7.0, .12, 7.0); root.add(ring); dyn.evaPad = ring;
    label('PATCH-7 · CHARGING DOCK', 7.0, .02, 7.98, 0, 1.1, .2, { bar: BLUE }, SH, -Math.PI / 2.4); }
  // 街机（右前角）：石墨机身 + 血月侧板 + 一块发光的屏 + 两个摇杆 + 顶上的灯箱
  { const g = grp(11.35, 6.85, -.75); g.scale.setScalar(.72); ao(11.35, 6.85, 1.0, .9, -.75);   // 0.72：和人的比例对上（原尺寸比人高一截）
    box(.9, 1.8, .8, .16, gphD, 0, .9, 0, g);
    const side = textTex(128, 256, (c, w, h) => { c.fillStyle = '#16171a'; c.fillRect(0, 0, w, h); c.fillStyle = '#ff2a3d'; c.beginPath(); c.arc(w * .6, h * .3, 34, 0, TAU); c.fill(); c.fillStyle = '#0a0306'; for (let k = 0; k < 5; k++) { const x = 10 + k * 24, hh = 40 + hash(k) * 60; c.fillRect(x, h * .62 - hh, 16, hh); } c.fillStyle = BLUE; c.fillRect(0, h - 20, w, 6); });
    for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(.8, 1.78), new THREE.MeshStandardMaterial({ map: side, roughness: .6 })); p.position.set(s * .456, .9, 0); p.rotation.y = s * Math.PI / 2; g.add(p); }
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(.66, .5), new THREE.MeshBasicMaterial({ map: textTex(160, 120, (c, w, h) => { c.fillStyle = '#05060a'; c.fillRect(0, 0, w, h); c.fillStyle = '#ff2a3d'; c.font = '800 20px Menlo,monospace'; c.textAlign = 'center'; c.fillText('SEVEN', w / 2, 34); c.fillText('SEALS', w / 2, 56); c.fillStyle = '#ffd24a'; c.font = '700 11px Menlo,monospace'; c.fillText('INSERT COIN', w / 2, 92); c.fillStyle = BLUE; for (let i = 0; i < 9; i++) c.fillRect(20 + i * 14, 100, 8, 4); }) }));
    scr.position.set(0, 1.32, .41); scr.rotation.x = -.15; root.add(scr); scr.updateMatrix(); g.updateMatrixWorld(true); scr.applyMatrix4(g.matrixWorld); anim.arcade = scr.material;
    box(.86, .16, .3, .07, gph, 0, .98, .48, g); for (const x of [-.18, .12]) { cyl(.012, .012, .1, metal, x, 1.1, .5, 6, g); ball(.035, red, x, 1.16, .5, g, 8); } for (let i = 0; i < 3; i++) cyl(.025, .025, .02, M(['#ffd24a', '#3cff8a', BLUE][i], { rough: .3 }), .25 + i * .07, 1.07, .48, 8, g);
    box(.9, .24, .2, .1, M('#ff2a3d', { rough: .4 }), 0, 1.92, .32, g); }
  // 吊牌 PLAYTEST LOUNGE（只在全景 / 客厅近景显示）
  { const lt = textTex(1024, 256, (c, W, Hh) => { c.fillStyle = '#1b1c20'; c.beginPath(); c.roundRect(6, 6, W - 12, Hh - 12, 24); c.fill(); c.strokeStyle = BLUE; c.lineWidth = 10; c.beginPath(); c.roundRect(20, 20, W - 40, Hh - 40, 16); c.stroke(); c.font = `700 104px ${SIGN}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#e8eef6'; c.fillText('PLAYTEST LOUNGE', W / 2, Hh / 2 + 6); c.fillStyle = RED; c.beginPath(); c.arc(80, Hh / 2, 22, 0, TAU); c.fill(); });
    const ls = new THREE.Group(); ls.position.set(3.9, 3.75, 4.62); ls.rotation.x = -.25; root.add(ls);
    ls.add(new THREE.Mesh(new THREE.PlaneGeometry(2.4, .6), new THREE.MeshBasicMaterial({ map: lt, transparent: true, color: '#e0e0e0' })));
    for (const s of [-1, 1]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(.008, .008, 1.4, 4), new THREE.MeshBasicMaterial({ color: '#5a5e66' })); r.position.set(s * 1.0, 1.0, 0); ls.add(r); }
    dyn.loungeSign = ls; }
  await step();

  // ===== Boone：超大豆袋（人坐在上面 .5）+ 构建服务器机柜（18 颗灯 = dyn.leds）+ 柜顶警示转灯（命令出结果时转起来）=====
  { const g = grp(8.0, 5.0); ao(7.9, 5.1, 3.0, 2.4);
    const bag = new THREE.Mesh(new THREE.SphereGeometry(1.2, 20, 12), M('#33456e', { rough: .9 })); bag.scale.set(1.25, .42, .95); bag.position.set(0, .2, .1); bag.castShadow = bag.receiveShadow = true; g.add(bag);
    const back = new THREE.Mesh(new THREE.SphereGeometry(.9, 16, 10), M('#2a3a5e', { rough: .9 })); back.scale.set(1.5, .7, .5); back.position.set(0, .6, -.8); back.castShadow = true; g.add(back);
    mochi(8.95, .62, 5.35, -.5, .9);
    const rk = new THREE.Group(); rk.position.set(2.1, 0, -1.0); rk.rotation.y = -.5; rk.scale.setScalar(.82); g.add(rk);
    box(1.1, 2.4, .8, .14, gphD, 0, 1.2, 0, rk); box(1.0, .06, .7, .03, metal, 0, 2.42, 0, rk);   // 圆角大一点：和方块小人的玩具感对上
    const leds = new THREE.InstancedMesh(new THREE.SphereGeometry(.03, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffffff' }), 18);
    SH.updateMatrixWorld(true); const mm = new THREE.Matrix4(); let n = 0;
    for (let i = 0; i < 6; i++) { box(.9, .3, .04, .02, gph, 0, .32 + i * .36, .41, rk); for (let k = 0; k < 8; k++) box(.02, .2, .01, .004, M('#2a2d36'), -.36 + k * .06, .32 + i * .36, .435, rk); for (let k = 0; k < 3; k++) { const wp = rk.localToWorld(V(.18 + k * .09, .32 + i * .36, .44)); leds.setMatrixAt(n, mm.makeTranslation(wp.x, wp.y, wp.z)); leds.setColorAt(n++, new THREE.Color('#3aff8a')); } }
    root.add(leds); dyn.leds = leds;
    // 警示转灯：红色灯罩 + 里面一片转的反光板（anim.beacon）
    const bp = rk.localToWorld(V(0, 2.45, 0)); const bc = new THREE.Group(); bc.position.copy(bp); root.add(bc);
    const dome = new THREE.Mesh(new THREE.CylinderGeometry(.13, .15, .22, 16), new THREE.MeshStandardMaterial({ color: '#ff2a3d', emissive: new THREE.Color('#ff2a3d'), emissiveIntensity: .25, transparent: true, opacity: .85, roughness: .2 })); dome.position.y = .14; bc.add(dome);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(.16, .16, .05, 16), new THREE.MeshStandardMaterial({ color: '#1b1c20', roughness: .5 })); base.position.y = .025; bc.add(base);
    const fan = new THREE.Mesh(new THREE.PlaneGeometry(.5, .16), new THREE.MeshBasicMaterial({ color: '#ff5a6a', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); fan.position.y = .14; bc.add(fan);
    anim.beacon = { g: bc, dome: dome.material, fan, t: -99 };
    label('BUILD FARM', 0, 2.65, .3, 0, .95, .2, { bar: '#9fb8ff' }, rk);
    label('BUILD FARM · NIGHTLY · DO NOT WAKE', 1.0, 1.75, -1.62, 0, 1.9, .26, { bar: '#9fb8ff' }, g); box(.06, 1.6, .06, .02, gphD, 1.0, .8, -1.66, g); }
  await step();

  // ===== REVENANT 战甲展示柜（标志道具 #3）：二楼楼梯脚下、左墙边 —— 象牙白底座 + 玻璃柜 + 1:4 手办 + 柜顶射灯 =====
  { const g = grp(-11.1, -.6, .9); ao(-11.1, -.6, 1.3, 1.1, .9);
    box(1.0, .7, .8, .04, gphD, 0, .35, 0, g); box(1.04, .05, .84, .02, ivory, 0, .72, 0, g);
    label('REVENANT · 1:4 · v5', 0, .45, .41, 0, .8, .15, { bar: RED }, g);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(.92, 1.5, .74), new THREE.MeshStandardMaterial({ color: '#cfe0f0', transparent: true, opacity: .14, roughness: .05, depthWrite: false })); glass.position.set(0, 1.5, 0); glass.userData.keep = true; g.add(glass);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(.03, 1.5, .03, .005, metal, sx * .46, 1.5, sz * .37, g);
    box(.96, .06, .78, .02, gphD, 0, 2.27, 0, g);
    // 手办（照三视图：象牙白甲片 + 黑内衬 + 圆头盔 + 两颗红眼 + 额头红环 + 短天线 + 破旧暗红披风 + 背后斜挂长枪）
    const f = new THREE.Group(); f.position.set(0, .75, 0); g.add(f);
    const iv = M('#e9e2d0', { rough: .4 }), bk = M('#1b1c20', { rough: .6 }), cape = M('#5a1a1e', { rough: .9 }), lea = M('#6a4a2e', { rough: .7 });
    for (const s of [-1, 1]) { box(.1, .34, .11, .03, bk, s * .07, .17, 0, f); box(.12, .16, .13, .03, iv, s * .07, .26, .01, f); box(.12, .06, .16, .02, bk, s * .07, .03, .02, f); }
    box(.26, .14, .16, .03, bk, 0, .4, 0, f); box(.3, .26, .18, .05, iv, 0, .58, 0, f); box(.32, .04, .2, .01, lea, 0, .45, 0, f);
    for (const s of [-1, 1]) { box(.14, .1, .16, .04, iv, s * .2, .7, 0, f); box(.08, .26, .09, .03, bk, s * .21, .52, 0, f); box(.09, .1, .1, .03, iv, s * .21, .4, .01, f); }
    ball(.11, iv, 0, .84, .0, f, 14); box(.16, .05, .04, .01, bk, 0, .84, .09, f); for (const s of [-1, 1]) box(.035, .015, .01, .004, basic('#ff1e2e'), s * .035, .845, .112, f);
    const rg = new THREE.Mesh(new THREE.TorusGeometry(.022, .006, 6, 12), basic('#ff1e2e')); rg.position.set(0, .91, .09); f.add(rg); cyl(.004, .004, .08, bk, .07, .97, -.02, 4, f).rotation.z = -.4;
    box(.3, .4, .02, .01, cape, 0, .45, -.11, f); for (let i = 0; i < 4; i++) box(.07, .06 + (i % 2) * .05, .02, .005, cape, -.11 + i * .075, .22, -.11, f);
    const gun = box(.03, .55, .04, .01, M('#3a3c42', { rough: .4, metal: .8 }), .05, .62, -.13, f); gun.rotation.z = .55;
    const spot = new THREE.Mesh(new THREE.ConeGeometry(.34, .9, 18, 1, true), new THREE.MeshBasicMaterial({ color: '#fff2dc', transparent: true, opacity: .06, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })); spot.position.set(-11.1, 1.8, -.6); root.add(spot); }
  await step();

  // ===== 动捕角（右侧走道外）：一块带网格的灰色表演区 + 四台三脚架红外相机（每台一颗红灯）+ 一套挂在架子上的动捕服 =====
  { const px = 10.65, pz = 1.95;
    const pad = new THREE.Mesh(new THREE.BoxGeometry(2.3, .02, 1.5), M('#ffffff', { rough: .95, map: textTex(256, 168, (c, w, h) => { c.fillStyle = '#56595f'; c.fillRect(0, 0, w, h); c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 2; for (let x = 0; x <= w; x += w / 8) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); } for (let y = 0; y <= h; y += h / 5) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); } c.strokeStyle = '#ffd24a'; c.lineWidth = 6; c.strokeRect(3, 3, w - 6, h - 6); c.fillStyle = '#ffd24a'; c.font = '700 16px sans-serif'; c.fillText('MOCAP VOLUME', 10, h - 10); }) }));
    pad.receiveShadow = true; put(pad, px, .013, pz);
    for (const [dx, dz] of [[-1.25, -.85], [1.25, -.85], [-1.25, .85], [1.25, .85]]) { const g = grp(px + dx, pz + dz, Math.atan2(-dx, -dz)); for (let i = 0; i < 3; i++) { const a = i / 3 * TAU, l = cyl(.012, .012, 1.9, gphD, Math.cos(a) * .14, .93, Math.sin(a) * .14, 4, g); l.rotation.set(Math.sin(a) * .15, 0, -Math.cos(a) * .15); } box(.16, .12, .2, .03, gphD, 0, 1.92, 0, g); g.updateMatrixWorld(true); const led = ball(.025, red, 0, 0, 0, root, 6); led.position.copy(g.localToWorld(V(0, 1.92, .11))); led.castShadow = false; anim.mocap.push(led); }
    { const g = grp(px + .2, pz + .1, -.2); cyl(.2, .2, .03, gphD, 0, .015, 0, 12, g); cyl(.015, .015, 1.5, metal, 0, .75, 0, 6, g); box(.5, .03, .03, .01, metal, 0, 1.45, 0, g);
      const suit = M('#1b1c20', { rough: .8 }); box(.42, .55, .16, .06, suit, 0, 1.15, 0, g); for (const s of [-1, 1]) { box(.12, .5, .12, .04, suit, s * .28, 1.1, 0, g); box(.13, .55, .13, .04, suit, s * .1, .6, 0, g); }
      for (let i = 0; i < 14; i++) ball(.022, white, (hash(i) - .5) * .6, .4 + hash(i * 3) * 1.0, .08, g, 6); }
    label('MOCAP', px, .03, pz + .78, 0, .7, .16, { bar: '#ffd24a' }, SH, -Math.PI / 2.3); }
  // ===== 白板星球路线图（标志道具 #4）：七颗星绕着打了锁的万妖星，日期照 00 总纲 §5 =====
  { const g = grp(11.85, .2, -1.15);
    const wb = textTex(600, 400, (c, w, h) => { c.fillStyle = '#f7f7f4'; c.fillRect(0, 0, w, h); c.fillStyle = '#1b3a8a'; c.font = '700 26px "Marker Felt","Chalkboard SE",sans-serif'; c.fillText('THE SEVEN SEALS · route', 20, 36);
      const P = [['血月', '#c8102e', 'P1 12-31 ✓'], ['丧尸', '#3a7a3a', 'P2 03-15'], ['恐龙', '#8a5a2a', ''], ['机械', '#4a5a7a', ''], ['真菌', '#6a3a8a', ''], ['末日', '#8a6a2a', ''], ['巨构', '#2a5a8a', '']];
      const cx = 300, cy = 220, rx = 220, ry = 130;
      c.strokeStyle = '#999'; c.setLineDash([8, 6]); c.lineWidth = 2; c.beginPath(); c.ellipse(cx, cy, rx, ry, 0, 0, TAU); c.stroke(); c.setLineDash([]);
      P.forEach(([n, col, d], i) => { const a = -Math.PI / 2 + i / 7 * TAU, x = cx + Math.cos(a) * rx, y = cy + Math.sin(a) * ry; c.fillStyle = col; c.beginPath(); c.arc(x, y, 22, 0, TAU); c.fill(); c.fillStyle = '#222'; c.font = '700 20px "PingFang SC",sans-serif'; c.textAlign = 'center'; c.fillText(n, x, y + 44); if (d) { c.fillStyle = '#c8102e'; c.font = '700 15px "Marker Felt",sans-serif'; c.fillText(d, x, y - 30); } c.textAlign = 'left'; });
      c.strokeStyle = '#c8102e'; c.lineWidth = 4; c.beginPath(); c.arc(cx, cy, 34, 0, TAU); c.stroke(); c.fillStyle = '#222'; c.font = '700 18px "PingFang SC",sans-serif'; c.textAlign = 'center'; c.fillText('🔒万妖', cx, cy + 7); c.textAlign = 'left';
      c.fillStyle = '#ffe27a'; c.fillRect(470, 300, 116, 84); c.fillStyle = '#333'; c.font = '600 15px sans-serif'; c.fillText('STEAM DEMO', 478, 328); c.fillText('2027-04', 478, 350); c.fillText('portal, no ship', 478, 372); });
    box(1.9, 1.3, .05, .02, M('#d8dadf', { rough: .4, metal: .8 }), 0, 1.6, -.03, g);
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.2), new THREE.MeshStandardMaterial({ map: wb, roughness: .5 })); pl.position.set(0, 1.6, 0); g.add(pl);
    for (const s of [-1, 1]) { box(.05, 2.25, .05, .01, metal, s * .9, 1.12, -.06, g); box(.05, .05, .7, .01, metal, s * .9, .1, -.06, g); for (const dz of [-.3, .2]) ball(.05, gphD, s * .9, .05, -.06 + dz, g, 8); } }
  await step();

  // ===== 背墙：任务板 / 参考端口的石墨框 + 选中蓝角线 =====
  const frame = (x, y, z, w, h) => {
    box(w + .3, h + .3, .1, .04, gphD, x, y, z - .07); box(w + .14, h + .14, .04, .02, M('#2a2c31'), x, y, z - .03);
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { box(.22, .03, .03, .01, blue, x + sx * (w / 2 + .05), y + sy * (h / 2 + .13), z - .005); box(.03, .22, .03, .01, blue, x + sx * (w / 2 + .13), y + sy * (h / 2 + .05), z - .005); }
  };
  frame(PIPE.x, PIPE.y, -6.92, PIPE.w, PIPE.h);
  frame(WEBWIN.x, WEBWIN.y, -6.92, WEBWIN.w, WEBWIN.h);
  { const webTex = textTex(1000, 600, (c, W, Hh) => { c.fillStyle = '#383838'; c.fillRect(0, 0, W, Hh); c.fillStyle = '#191919'; c.fillRect(0, 0, W, 64); c.fillStyle = '#2a2a2a'; c.beginPath(); c.roundRect(200, 14, 600, 36, 18); c.fill(); c.fillStyle = '#d2d2d2'; c.font = '600 22px Menlo,monospace'; c.fillText('refs://  bounty hunter · monster ecology · portals', 220, 40);
      for (let i = 0; i < 8; i++) { const x = 28 + (i % 4) * 238, y = 90 + Math.floor(i / 4) * 230; c.fillStyle = ['#3a0a14', '#14202e', '#2a1a10', '#1a2a1a'][i % 4]; c.fillRect(x, y, 220, 160); c.fillStyle = ['#ff2a3d', BLUE, '#e87d0d', '#3cb371'][i % 4]; c.beginPath(); c.arc(x + 150, y + 50, 22, 0, TAU); c.fill(); c.fillStyle = '#d2d2d2'; c.fillRect(x, y + 172, 160, 10); c.fillStyle = '#8a8a8a'; c.fillRect(x, y + 190, 100, 8); }
      c.fillStyle = '#ff9ec4'; c.font = '600 22px Menlo,monospace'; c.fillText('SPRITES ONLINE · WAITING FOR A QUERY', 28, 584); });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(WEBWIN.w, WEBWIN.h), new THREE.MeshBasicMaterial({ map: webTex, color: '#c8c8c8' })); m.position.set(WEBWIN.x, WEBWIN.y, WEBWIN.z); SH.add(m);
    label('REFERENCE PORT · RESEARCH', WEBWIN.x, WEBWIN.y + 1.2, -6.86, 0, 1.9, .26, { bar: '#ff9ec4' }); }
  // TOKEN 表 → 性能分析器风的表盘「TOKEN SPEND」（深灰表盘 + 绿 / 黄 / 红三段弧 + 指针 dyn.needle）
  { const GX = 3.6, GY = 3.25;
    const gTex = textTex(256, 256, (c) => { c.fillStyle = '#2a2a2a'; c.beginPath(); c.arc(128, 140, 118, 0, TAU); c.fill();
      for (const [col, a, b] of [['#3cff8a', Math.PI, Math.PI * 1.5], ['#ffd24a', Math.PI * 1.5, Math.PI * 1.75], ['#ff2a3d', Math.PI * 1.75, Math.PI * 2]]) { c.strokeStyle = col; c.lineWidth = 14; c.beginPath(); c.arc(128, 140, 92, a, b); c.stroke(); }
      for (let i = 0; i <= 10; i++) { const a = Math.PI + i / 10 * Math.PI; c.strokeStyle = '#d2d2d2'; c.lineWidth = i % 5 ? 2 : 4; c.beginPath(); c.moveTo(128 + Math.cos(a) * 66, 140 + Math.sin(a) * 66); c.lineTo(128 + Math.cos(a) * 78, 140 + Math.sin(a) * 78); c.stroke(); }
      c.fillStyle = '#e8eef6'; c.font = `700 22px ${SIGN}`; c.textAlign = 'center'; c.fillText('TOKEN SPEND', 128, 196); c.font = '600 14px Menlo,monospace'; c.fillStyle = 'rgba(210,210,210,.7)'; c.fillText('× USUAL', 128, 222); c.fillText('1×', 128, 66); });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(.78, .07, 10, 40), M(SEL, { rough: .4, metal: .8 })); ring.position.set(GX, GY, -6.95); SH.add(ring);
    cyl(.84, .84, .08, gphD, GX, GY, -7.0, 32).rotation.x = Math.PI / 2;
    const face = new THREE.Mesh(new THREE.CircleGeometry(.72, 40), new THREE.MeshBasicMaterial({ map: gTex, color: '#d8d8d8' })); face.position.set(GX, GY, -6.92); SH.add(face);
    const needle = new THREE.Group(); const nd = new THREE.Mesh(new THREE.BoxGeometry(.035, .5, .02), new THREE.MeshBasicMaterial({ color: BLUE })); nd.position.y = .24; needle.add(nd); const nc = new THREE.Mesh(new THREE.CircleGeometry(.05, 16), new THREE.MeshBasicMaterial({ color: '#e8eef6' })); nc.position.z = .012; needle.add(nc); needle.position.set(GX, GY - 12 / 256 * 1.44, -6.86); root.add(needle); dyn.needle = needle; }
  // 滚动控制台条（背墙顶一条：dyn.ticker；live 时 main.js 往里画真实数字）
  { const tickerTex = textTex(2048, 64, (c, W, Hh) => { c.fillStyle = '#191919'; c.fillRect(0, 0, W, Hh); c.font = '700 34px Menlo,monospace'; c.textBaseline = 'middle'; c.fillStyle = '#d2d2d2'; const s = 'DODO INTERACTIVE · THE SEVEN SEALS · READ-ONLY DESK   ·   ', w = c.measureText(s).width; for (let x = 10; x < W; x += w) c.fillText(s, x, Hh / 2 + 2); });
    tickerTex.wrapS = THREE.RepeatWrapping;
    const t = new THREE.Mesh(new THREE.PlaneGeometry(15, .38), new THREE.MeshBasicMaterial({ map: tickerTex, transparent: true })); t.position.set(3.0, 4.97, -6.82); root.add(t); dyn.ticker = tickerTex;
    box(15.3, .5, .08, .03, gphD, 3.0, 4.97, -6.88); box(15.3, .025, .02, .005, blue, 3.0, 5.22, -6.84); box(15.3, .025, .02, .005, blue, 3.0, 4.72, -6.84); }
  // 概念美术墙（标志道具 #2）：背墙右段一整面软木板，12 张《万象星域》参考图，每张一颗红图钉，上面一盏画廊射灯
  { const KX = 10.55, KY = 3.05, KW = 3.3, KH = 2.15;
    const cork = new THREE.Mesh(new THREE.PlaneGeometry(KW, KH), new THREE.MeshStandardMaterial({ roughness: .95, map: textTex(256, 168, (c, w, h) => { c.fillStyle = '#8a6a48'; c.fillRect(0, 0, w, h); for (let i = 0; i < 900; i++) { c.fillStyle = `rgba(50,30,15,${.08 + hash(i) * .2})`; c.fillRect(hash(i * 3) * w, hash(i * 5) * h, 2, 2); } }) }));
    cork.position.set(KX, KY, -6.93); SH.add(cork); box(KW + .12, KH + .12, .06, .02, gphD, KX, KY, -6.97);
    const pick = [0, 1, 3, 4, 5, 6, 7, 8, 9, 10, 2, 15];
    pick.forEach((ci, i) => { const col = i % 4, row = Math.floor(i / 4), w = .72, h = .54, x = KX - KW / 2 + .2 + w / 2 + col * (w + .08) + (row % 2) * .04, y = KY + KH / 2 - .2 - h / 2 - row * (h + .1);
      const p = CA.plane(w, h, ci); p.position.set(x, y, -6.9 + i * .0005); p.rotation.z = (hash(i * 7) - .5) * .05; SH.add(p); ball(.025, red, x, y + h / 2 - .04, -6.885, SH, 6); });
    label('CONCEPT ART · THE SEVEN SEALS', KX, KY - KH / 2 - .22, -6.92, 0, 2.0, .2, { bar: RED });
    for (const dx of [-1, 1]) { const arm = box(.03, .03, .5, .01, gphD, KX + dx * .9, KY + KH / 2 + .32, -6.7); void arm; const h = new THREE.Mesh(new THREE.CylinderGeometry(.06, .09, .16, 12), M('#1b1c20', { rough: .4 })); h.position.set(KX + dx * .9, KY + KH / 2 + .28, -6.45); h.rotation.x = -1.0; SH.add(h); } }
  // 吸音板（六角毛毡：深灰 + 血月红点缀）—— 左墙前段传送门两边
  { const hexG = new THREE.CylinderGeometry(.24, .24, .04, 6); hexG.rotateZ(Math.PI / 2); const hm = [M('#33353b', { rough: .95 }), M('#3c3e45', { rough: .95 }), M('#8a1c2a', { rough: .95 })];
    const cells = []; for (let r = 0; r < 6; r++) for (let c = 0; c < 5; c++) cells.push([r, c]);
    for (const [r, c] of cells) for (const z0 of [-1.15, 5.95]) { const z = z0 + c * .42 + (r % 2) * .21, y = 1.25 + r * .36; if (z > 7.6 || hash(r * 9 + c + z0) > .82) continue; const m = new THREE.Mesh(hexG, hm[hash(r * 3 + c * 7 + z0) > .86 ? 2 : (r + c) % 2]); m.position.set(-12.2, y, z); m.rotation.x = Math.PI / 2; m.rotation.y = 0; m.castShadow = false; m.receiveShadow = true; SH.add(m); } }
  // Rhea 桌上的「平衡天平」（dyn.balance）：一边一把剑、一边一面盾 —— 玩法平衡
  { const bx = 9.35, bz = -.85, by = .58;
    cyl(.22, .27, .07, gph, bx, by + .035, bz, 18); cyl(.03, .04, 1.05, metal, bx, by + .58, bz, 10); ball(.05, metal, bx, by + 1.16, bz);
    const beam = new THREE.Group(); beam.position.set(bx, by + 1.12, bz); root.add(beam);
    const mt = new THREE.MeshStandardMaterial({ color: '#8f949c', roughness: .3, metalness: .8 });
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.4, .04, .04), mt); bar.castShadow = true; beam.add(bar);
    const pans = [];
    for (const sx of [-1, 1]) { const pg = new THREE.Group(); pg.position.x = sx * .66; beam.add(pg); for (const a of [0, 2.1, 4.2]) { const str = new THREE.Mesh(new THREE.CylinderGeometry(.005, .005, .42, 4), mt); str.position.set(Math.cos(a) * .07, -.21, Math.sin(a) * .07); pg.add(str); }
      const bowl = new THREE.Mesh(new THREE.SphereGeometry(.16, 16, 8, 0, TAU, Math.PI / 2, Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#8f949c', roughness: .3, metalness: .8, side: THREE.DoubleSide })); bowl.position.y = -.36; bowl.castShadow = true; pg.add(bowl);
      if (sx < 0) { const sw = new THREE.Mesh(new THREE.BoxGeometry(.03, .26, .01), new THREE.MeshStandardMaterial({ color: '#d8dade', roughness: .2, metalness: .9 })); sw.position.set(0, -.22, 0); sw.rotation.z = .5; pg.add(sw); const hl = new THREE.Mesh(new THREE.BoxGeometry(.1, .02, .02), new THREE.MeshStandardMaterial({ color: '#c8222f' })); hl.position.set(.05, -.3, 0); hl.rotation.z = .5; pg.add(hl); }
      else { const sh = new THREE.Mesh(new THREE.CylinderGeometry(.09, .09, .02, 6), new THREE.MeshStandardMaterial({ color: '#2c5d87', roughness: .4, metalness: .5 })); sh.rotation.x = Math.PI / 2; sh.position.y = -.24; pg.add(sh); }
      pans.push(pg); }
    dyn.balance = { beam, pans };
    // 桌上一摞灰盒方块（关卡设计的 blockout）
    for (let i = 0; i < 5; i++) box(.12 + hash(i) * .1, .08 + hash(i * 3) * .12, .12, .01, M('#9a9a9a', { rough: .8 }), 10.4 + (i % 3) * .2, .58 + .05 + Math.floor(i / 3) * .1, -.75 + (i % 2) * .15); }
  await step();

  // ===== 盆栽 =====
  planter(-11.3, 7.0, 1.05); planter(11.3, 3.6, .9); planter(7.7, -6.5, .95);
  // 接地阴影
  ao(3.9, 6.25, 1.8, 1.1); ao(-2.8, 4.5, 3.0, 1.1); ao(-7.25, 7.15, 2.3, 1.0, .1); ao(-9.15, 4.55, 1.1, .7, .25); ao(2.2, -2.3, 2.2, .9, .25); ao(11.85, .2, 2.0, .8, -1.15);
  { const t = textTex(128, 128, (c, w, h) => { const g = c.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(.55, 'rgba(0,0,0,.55)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h); });
    const parts = AO.map(([x, z, w, d, ry]) => { const g = new THREE.PlaneGeometry(w, d); g.rotateX(-Math.PI / 2); g.rotateY(ry); g.translate(x, .026, z); return g; });
    const pos = [], uv = [], idx = []; let off = 0; for (const g of parts) { pos.push(...g.attributes.position.array); uv.push(...g.attributes.uv.array); for (const i of g.index.array) idx.push(i + off); off += g.attributes.position.count; g.dispose(); }
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); G.setIndex(idx);
    const m = new THREE.Mesh(G, new THREE.MeshBasicMaterial({ map: t, color: '#000000', transparent: true, opacity: .45, depthWrite: false })); m.renderOrder = 1; m.castShadow = m.receiveShadow = false; root.add(m); }
  return { dyn, stations: STATIONS, labels: LB, anim, floor: floorTex };
}
