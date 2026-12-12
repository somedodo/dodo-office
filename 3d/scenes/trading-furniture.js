// scenes/trading-furniture.js — 金融团队「Trading Floor」自己的整套家具和道具（美术设定 scenes/finance-artbible.md）。位置沿用 STATIONS / KB / ROUTE，保证角色、键盘、走位不穿模。
//   桌子 → 黑漆交易台（胡桃木封边 + 黄铜踢脚 + 两端支臂上的小终端）   椅子 → 黑色网面办公椅   沙发 / 扶手椅 → 牛血红切斯特菲尔德 / 翼背椅 / 皮墩
//   INBOX → 交易单信格   发布台 → 研报台（打印机 + 麦克风）   Bully 的懒人沙发 → Boris 的皮躺椅 + 回测机柜   茶水间 → 意式咖啡吧
//   背墙屏幕框 → 黑框 + 黄铜角线；TOKEN 表 → 黄铜表盘「TOKEN SPEND」；SIZE 的天平 → 黄铜天平（牛 / 熊两只砝码）
// 返回 { dyn, stations, labels, anim }：dyn 是 main.js 每帧要动的东西（契约见 scenes/README.md），anim 是 trading.js 每帧要动的小东西。
import * as THREE from 'three';
import { buildCouncilDeck, FIN_DECK } from './council-deck.js';
import { STATIONS, HOLO_AT, PIPE, WEBWIN, CREW_SHIFT, crewX, crewZ, shiftNew, textTex, hash } from './kit.js';

const TAU = Math.PI * 2, V = (x, y, z) => new THREE.Vector3(x, y, z);
const SIGN = '"Avenir Next Condensed","Avenir Next",sans-serif';

// 标牌图集：黑底 + 琥珀字 + 黄铜细边（一种材质 → 合批后 1 次 draw call）
function labelAtlas() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 2048; const c = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const mat = new THREE.MeshBasicMaterial({ map: tex, color: '#cfc6b4' });
  let n = 0;
  const add = (text, w, h, { bg = '#0d0e12', fg = '#ffb000', bar = '#c9a25a' } = {}) => {
    const i = n++, cx = (i % 4) * 512, cy = Math.floor(i / 4) * 128, asp = w / h;
    c.save(); c.translate(cx, cy); c.beginPath(); c.rect(0, 0, 512, 128); c.clip();
    c.fillStyle = bg; c.fillRect(0, 0, 512, 128);
    if (bar) { c.fillStyle = bar; c.fillRect(0, 0, 14, 128); }
    c.strokeStyle = 'rgba(201,162,90,.7)'; c.lineWidth = 5; c.strokeRect(3, 3, 506, 122);
    c.scale(4 / asp, 1);
    const W = 512 * asp / 4; c.fillStyle = fg; let px = 70; c.font = `700 ${px}px ${SIGN}`;
    while (c.measureText(text).width > W * .84 - (bar ? 20 : 0) && px > 16) { px -= 3; c.font = `700 ${px}px ${SIGN}`; }
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, W / 2 + (bar ? 7 : 0), 68);
    c.restore(); tex.needsUpdate = true;
    const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, (cx + uv.getX(k) * 512) / 2048, 1 - (cy + (1 - uv.getY(k)) * 128) / 2048);
    const m = new THREE.Mesh(g, mat); m.castShadow = false; return m;
  };
  return { add, mat, tex };
}
// 小终端图集：12 种静态画面（K 线、表格、新闻、热力图、深度、终端命令行……）—— 都是装饰图形，不写具体数字
function termAtlas() {
  const CW = 256, CH = 160, cv = document.createElement('canvas'); cv.width = CW * 4; cv.height = CH * 3; const c = cv.getContext('2d');
  const A = '#ffb000', G = '#3cff8a', R = '#ff4848', B = '#4fc3ff', D = 'rgba(255,176,0,.45)';
  for (let i = 0; i < 12; i++) {
    const x0 = (i % 4) * CW, y0 = Math.floor(i / 4) * CH; c.save(); c.translate(x0, y0); c.beginPath(); c.rect(0, 0, CW, CH); c.clip();
    c.fillStyle = '#07080b'; c.fillRect(0, 0, CW, CH); c.fillStyle = A; c.fillRect(0, 0, CW, 14); c.fillStyle = '#07080b'; for (let k = 0; k < 4; k++) c.fillRect(8 + k * 42, 4, 30, 6);
    const kind = i % 6;
    if (kind === 0 || kind === 3) {   // K 线
      let p = 80 + hash(i) * 20; for (let k = 0; k < 22; k++) { const o = p, cl = p + (hash(i * 7 + k) - .48) * 18, hi = Math.max(o, cl) + hash(k + i) * 6, lo = Math.min(o, cl) - hash(k * 3 + i) * 6, x = 10 + k * 11, up = cl < o; c.strokeStyle = c.fillStyle = up ? G : R; c.beginPath(); c.moveTo(x + 3, hi); c.lineTo(x + 3, lo); c.stroke(); c.fillRect(x, Math.min(o, cl), 7, Math.max(2, Math.abs(cl - o))); p = cl; if (p < 40) p += 20; if (p > 140) p -= 20; }
      c.strokeStyle = A; c.lineWidth = 2; c.beginPath(); for (let k = 0; k < 22; k++) { const y = 90 + Math.sin(k * .4 + i) * 18; k ? c.lineTo(13 + k * 11, y) : c.moveTo(13, y); } c.stroke();
    } else if (kind === 1 || kind === 4) {   // 表格
      for (let r = 0; r < 9; r++) { c.fillStyle = D; c.fillRect(8, 24 + r * 14, 60, 7); c.fillStyle = A; c.fillRect(80, 24 + r * 14, 40 + hash(r + i) * 30, 7); c.fillStyle = hash(r * 3 + i) > .5 ? G : R; c.fillRect(170, 24 + r * 14, 30 + hash(r * 5 + i) * 40, 7); }
    } else if (kind === 2) {   // 新闻列表
      for (let r = 0; r < 7; r++) { c.fillStyle = r === 0 ? B : 'rgba(242,234,216,.75)'; c.fillRect(8, 24 + r * 18, 150 + hash(r + i) * 80, 8); c.fillStyle = D; c.fillRect(8, 34 + r * 18, 60, 4); }
    } else {   // 热力图
      for (let r = 0; r < 5; r++) for (let k = 0; k < 8; k++) { const v = hash(r * 9 + k + i * 3) - .5; c.fillStyle = v > 0 ? `rgba(60,255,138,${.25 + v})` : `rgba(255,72,72,${.25 - v})`; c.fillRect(6 + k * 31, 22 + r * 27, 28, 24); }
    }
    c.restore();
  }
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const mat = new THREE.MeshBasicMaterial({ map: tex, color: '#cfc7b8' });
  const plane = (w, h, i) => { const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv; const cx = (i % 4) / 4, cy = 1 - (Math.floor(i / 4) + 1) / 3; for (let k = 0; k < uv.count; k++) uv.setXY(k, cx + uv.getX(k) / 4, cy + uv.getY(k) / 3); const m = new THREE.Mesh(g, mat); m.castShadow = false; return m; };
  return { plane, mat, tex };
}
// 地毯拼块（深炭灰 + 接缝 + 很淡的织纹）
function carpetTex() {
  const t = textTex(256, 256, (c, w, h) => { c.fillStyle = '#2e323c'; c.fillRect(0, 0, w, h); for (let i = 0; i < 2600; i++) { c.fillStyle = hash(i) > .5 ? 'rgba(255,255,255,.035)' : 'rgba(0,0,0,.12)'; c.fillRect(hash(i * 3.1) * w, hash(i * 7.3) * h, 2, 1); } c.strokeStyle = 'rgba(0,0,0,.45)'; c.lineWidth = 2; c.strokeRect(1, 1, w - 2, h - 2); c.fillStyle = 'rgba(255,255,255,.025)'; c.fillRect(0, 0, w / 2, h / 2); c.fillRect(w / 2, h / 2, w / 2, h / 2); });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(12, 7.6); return t;
}
const marbleTex = () => textTex(256, 160, (c, w, h) => { c.fillStyle = '#e9e6df'; c.fillRect(0, 0, w, h); for (let i = 0; i < 14; i++) { c.strokeStyle = `rgba(110,110,120,${.08 + hash(i) * .2})`; c.lineWidth = .5 + hash(i * 3) * 2; c.beginPath(); let x = hash(i * 5) * w, y = 0; c.moveTo(x, y); for (let k = 0; k < 10; k++) { x += (hash(i * 11 + k) - .5) * 50; y += h / 10; c.lineTo(x, y); } c.stroke(); } });

export async function buildTradingFurniture(root, SH, H) {
  const { M, box, cyl, put, basic, step } = H;
  const LB = labelAtlas(), TM = termAtlas();
  const lac = M('#1c1f27', { rough: .35, metal: .15 }), lacD = M('#121419', { rough: .4 }), walnut = M('#4a2e1c', { rough: .6 }), walnutD = M('#33200f', { rough: .65 });
  const brass = M('#c9a25a', { rough: .3, metal: .8 }), chrome = M('#b8bcc4', { rough: .25, metal: .85 }), leather = M('#5e1e1e', { rough: .55 }), leatherD = M('#3f1212', { rough: .6 }), mesh = M('#23262e', { rough: .8 });
  const paper = M('#f2d3c2', { rough: .9 }), white = M('#f3f1ea', { rough: .5 });
  const dyn = {}, anim = { spin: [], clocks: null, bell: null, watch: null };
  const AO = [], ao = (x, z, w, d, ry = 0) => AO.push([x, z, w, d, ry]);
  const grp = (x, z, ry = 0, y = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; SH.add(g); return g; };
  const label = (text, x, y, z, ry, w, h, o, parent = SH, rx = 0) => { const m = LB.add(text, w, h, o); m.position.set(x, y, z); m.rotation.set(rx, ry, 0); parent.add(m); return m; };
  const ball = (r, mat, x, y, z, parent = SH, seg = 10) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.max(6, seg * .6 | 0)), mat); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m; };
  let ti = 0;
  // 小终端：支臂 + 黑框 + 图集画面（朝 +z，可以绕 y 转一点）
  const term = (g, x, y, z, w = .5, h = .32, ry = 0, pole = .3) => { const t = new THREE.Group(); t.position.set(x, y, z); t.rotation.y = ry; g.add(t); box(w + .05, h + .05, .04, .01, lacD, 0, 0, 0, t); const p = TM.plane(w, h, (ti++ * 5) % 12); p.position.z = .022; t.add(p); box(.035, pole, .035, .01, lacD, 0, -pole / 2, -.04, t).castShadow = false; return t; };

  // ---------- 交易台：黑漆台面（胡桃木前封边）+ 黑漆挡板 + 两个侧柜 + 黄铜踢脚 + 两端支臂上的小终端 + 前沿名牌 ----------
  function tradeDesk(x, z, w, d, h, ry, { lab = null, labCol = '#ffb000', mons = 2, lamp = false } = {}) {
    const g = grp(x, z, ry); ao(x, z, w * 1.1, d * 1.4, ry);
    box(w, .07, d, .03, lac, 0, h - .035, 0, g);
    box(w + .02, .08, .06, .02, walnut, 0, h - .04, d / 2, g);                       // 前沿胡桃木封边
    box(w - .1, h - .14, .05, .01, lacD, 0, (h - .14) / 2 + .06, -d / 2 + .06, g);   // 挡板
    for (const s of [-1, 1]) { box(.42, h - .08, d - .1, .02, lac, s * (w / 2 - .23), (h - .08) / 2, 0, g); box(.36, .04, .03, .01, brass, s * (w / 2 - .23), h * .55, d / 2 - .03, g); box(.44, .05, d - .08, .01, brass, s * (w / 2 - .23), .025, 0, g); }
    if (mons) { const sx = w / 2 - .32; if (mons >= 1) term(g, -sx, h + .3, -d * .2, .5, .32, .35, .3); if (mons >= 2) term(g, sx, h + .3, -d * .2, .5, .32, -.35, .3); if (mons >= 3) term(g, -sx - .5, h + .3, -d * .2 + .1, .5, .32, .6, .3); if (mons >= 4) term(g, sx + .5, h + .3, -d * .2 + .1, .5, .32, -.6, .3); }
    if (lamp) { const lx = -w / 2 + .2; cyl(.09, .11, .03, brass, lx, h + .015, d * .2, 12, g); const arm = cyl(.012, .012, .5, brass, lx, h + .26, d * .2, 6, g); arm.rotation.z = .2; const sh = new THREE.Mesh(new THREE.CylinderGeometry(.06, .13, .14, 14, 1, true), M('#1f5a3a', { rough: .4, side: THREE.DoubleSide })); sh.position.set(lx + .08, h + .5, d * .2); sh.rotation.z = -.5; g.add(sh); }
    if (lab) label(lab, w * .12, h - .055, d / 2 + .034, 0, Math.min(1.2, w * .44), .13, { bar: labCol }, g);
    return g;
  }
  // 网面办公椅：在人身后半步（人站着办公，椅子露出靠背）
  const chair = (s) => { const bx = s.x - Math.sin(s.ry) * .7, bz = s.z - Math.cos(s.ry) * .7; const g = grp(bx, bz, s.ry); cyl(.04, .04, .4, chrome, 0, .22, 0, 8, g); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU, l = box(.36, .03, .05, .01, chrome, Math.cos(a) * .17, .04, Math.sin(a) * .17, g); l.rotation.y = -a; } box(.56, .08, .5, .04, mesh, 0, .45, 0, g); box(.54, .62, .06, .05, mesh, 0, .82, -.24, g); box(.5, .05, .07, .02, lacD, 0, 1.13, -.24, g); };
  // 屏幕支架：一根黑漆细杆 + 黄铜箍 + 圆底座（屏幕是实物，不漂）
  const mast = (k) => { const [x, y, z, w, hh] = HOLO_AT[k]; const top = y - hh / 2 - .02; cyl(.03, .036, top, lacD, x, top / 2, z, 8); cyl(.045, .045, .05, brass, x, top - .12, z, 8); cyl(.17, .2, .04, lac, x, .02, z, 14); box(Math.min(.62, w * .3), .04, .06, .02, lacD, x, top, z); };
  // 盆栽（黑色方盆 + 天堂鸟 / 琴叶榕的大叶子）
  const planter = (x, z, s = 1, kind = 0) => {
    const g = grp(x, z, hash(x + z) * 6); g.scale.setScalar(s); ao(x, z, .9 * s, .9 * s);
    box(.6, .62, .6, .05, lac, 0, .31, 0, g); box(.64, .04, .64, .02, brass, 0, .62, 0, g); box(.54, .02, .54, .01, M('#2a1c12', { rough: 1 }), 0, .63, 0, g);
    const leaf = M(kind ? '#2f6a3a' : '#3d7a44', { rough: .75 });
    if (kind === 0) { cyl(.035, .045, 1.1, M('#4a3a2a'), 0, 1.15, 0, 6, g); for (let i = 0; i < 7; i++) { const l = new THREE.Mesh(new THREE.SphereGeometry(.2, 8, 6), leaf); l.scale.set(1, .5, .7); l.position.set(Math.cos(i * 1.7) * .22, 1.2 + i * .12, Math.sin(i * 1.7) * .22); l.rotation.set(.3, i, .4); l.castShadow = true; g.add(l); } }
    else for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, l = new THREE.Mesh(new THREE.ConeGeometry(.08, 1.1, 4), leaf); l.position.set(Math.cos(a) * .12, 1.15, Math.sin(a) * .12); l.rotation.set(Math.sin(a) * .5, 0, -Math.cos(a) * .5); l.scale.set(1, 1, .25); l.castShadow = true; g.add(l); }
  };

  // ===== 工位 =====
  tradeDesk(-1.6, 6.4, 3.0, 1.1, .62, 0, { lab: 'DODO · CHIEF DISPATCHER', mons: 4, lamp: true });
  box(.5, .03, .36, .02, M('#1b1d22'), -.5, .65, 6.5); box(.44, .01, .3, .005, M('#f2ead8', { rough: .9 }), -.5, .667, 6.5);   // 夹板上的派活单
  tradeDesk(crewX('mireya', -7.4), crewZ('mireya', 1.5), 2.4, .95, .58, 0, { lab: 'CHIEF STRATEGIST', labCol: '#ff6a5a', mons: 2 });
  tradeDesk(crewX('cici', -3.75), crewZ('cici', 1.98), 1.5, .8, .5, -.35, { lab: 'TECHNICALS', labCol: '#3cff8a', mons: 1 });
  tradeDesk(crewX('diandian', .5), crewZ('diandian', 1.6), 2.6, 1.0, .6, 0, { lab: 'MACRO', labCol: '#ffcf4a', mons: 2 });
  tradeDesk(crewX('eva', 4.6), crewZ('eva', 1.6), 3.0, 1.0, .58, 0, { lab: 'QUANT', labCol: '#ffb000', mons: 2 });
  tradeDesk(9.7, -3.9, 2.4, 1.0, .62, 0, { lab: 'RISK & COMPLIANCE', labCol: '#ff4848', mons: 2, lamp: true });
  tradeDesk(10.0, -.9, 2.0, 1.0, .58, 0, { lab: 'SECTOR RESEARCH', labCol: '#4fe0c8', mons: 2 });
  // 二楼参谋席（金融版：投资委员会挑台）
  { const D = await buildCouncilDeck({ box, cyl, put, M, B: basic, textTex, parent: SH, root, step, tag: (text, x, y, z, ry, w, h, col, o) => label(text, x, y, z, ry, w, h, { bar: col, ...(o?.fg ? { fg: o.fg === '#ffffff' ? '#f2ead8' : o.fg } : {}) }) }, FIN_DECK); Object.assign(dyn, D.dyn); }
  for (const [k, s] of Object.entries(STATIONS)) if (s.y === 0 && k !== 'dodo' && !['gpt', 'gemini', 'qwen', 'grok'].includes(k)) chair(s);
  for (const k of ['dodo', 'mireya', 'cici', 'diandian', 'eva', 'grey', 'size', 'xiaoshan']) mast(k);
  await step();

  const _nmireya = [SH, root].map(p => p.children.length);
  // Victoria：一块带框的「HOUSE VIEW」软木板 + 一摞策略报告
  { const g = grp(-9.35, .9, .55);
    const sb = textTex(512, 360, (c) => { c.fillStyle = '#121318'; c.fillRect(0, 0, 512, 360); c.fillStyle = '#ffb000'; c.font = `700 34px ${SIGN}`; c.fillText('HOUSE VIEW · THEMES', 22, 44);
      for (let i = 0; i < 6; i++) { const x = 22 + (i % 3) * 162, y = 66 + Math.floor(i / 3) * 140; c.fillStyle = ['#f2ead8', '#ffe2a8', '#f2d3c2'][i % 3]; c.save(); c.translate(x + 70, y + 60); c.rotate((hash(i) - .5) * .06); c.fillRect(-70, -58, 140, 116); c.fillStyle = '#1b1d22'; for (let k = 0; k < 5; k++) c.fillRect(-58, -40 + k * 18, 100 - (k % 2) * 30, 6); c.fillStyle = '#c8102e'; c.beginPath(); c.arc(0, -56, 6, 0, TAU); c.fill(); c.restore(); } });
    box(2.0, 1.45, .07, .03, lacD, 0, 1.6, -.02, g); box(2.08, 1.53, .04, .02, brass, 0, 1.6, -.06, g);
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(1.88, 1.33), new THREE.MeshStandardMaterial({ map: sb, roughness: .8 })); pl.position.set(0, 1.6, .02); g.add(pl);
    for (const s of [-1, 1]) box(.06, 2.4, .06, .02, lacD, s * .7, 1.2, .1, g);
    box(1.6, .05, .4, .02, walnut, 0, .86, .08, g); for (let i = 0; i < 4; i++) box(.34, .05, .26, .01, M(['#f2ead8', '#1b1d22', '#7a1f24', '#f2ead8'][i], { rough: .8 }), -.4, .91 + i * .05, .1, g); }
  [SH, root].forEach((p, i) => shiftNew(p, _nmireya[i], ...CREW_SHIFT.mireya));
  const _ncici = [SH, root].map(p => p.children.length);
  // Kenji：一块竖着的图纸板（坐标纸 + 手绘趋势线）+ 一筒红笔
  { const g = grp(-2.15, .5, -.45);
    for (const s of [-1, 1]) { const l = box(.06, 2.0, .06, .02, lacD, s * .45, 1.0, .05, g); l.rotation.z = s * .14; }
    box(1.2, .05, .12, .02, walnut, 0, .82, .1, g);
    const draw = textTex(360, 300, (c, w, h) => { c.fillStyle = '#f4f1e8'; c.fillRect(0, 0, w, h); c.strokeStyle = 'rgba(60,160,110,.25)'; c.lineWidth = 1; for (let x = 0; x < w; x += 15) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); } for (let y = 0; y < h; y += 15) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
      let p = 200; c.lineWidth = 3; for (let k = 0; k < 18; k++) { const o = p, cl = p - (hash(k * 3) - .42) * 26, x = 20 + k * 18; c.strokeStyle = c.fillStyle = cl < o ? '#1f8a4a' : '#c8102e'; c.beginPath(); c.moveTo(x + 4, Math.min(o, cl) - 8); c.lineTo(x + 4, Math.max(o, cl) + 8); c.stroke(); c.fillRect(x, Math.min(o, cl), 9, Math.max(3, Math.abs(cl - o))); p = cl; }
      c.strokeStyle = '#c8102e'; c.lineWidth = 4; c.setLineDash([12, 8]); c.beginPath(); c.moveTo(10, 250); c.lineTo(350, 70); c.stroke(); c.setLineDash([]); c.fillStyle = '#1b1d22'; c.font = '700 22px Menlo,monospace'; c.fillText('TREND ↗', 220, 40); });
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(1.1, .92), new THREE.MeshStandardMaterial({ map: draw, roughness: .9 })); pl.position.set(0, 1.35, .14); pl.rotation.x = -.08; g.add(pl);
    box(1.16, .98, .03, .01, lacD, 0, 1.35, .12, g).rotation.x = -.08;
    cyl(.12, .1, .26, lac, -2.15, .13, 2.35, 12); for (let i = 0; i < 5; i++) { const p = cyl(.022, .022, .4, M(i % 2 ? '#c8102e' : '#1b1d22'), -2.15 + (i - 2) * .05, .42, 2.35, 6); p.rotation.z = (i - 2) * .12; } }
  [SH, root].forEach((p, i) => shiftNew(p, _ncici[i], ...CREW_SHIFT.cici));
  const _ndiandian = [SH, root].map(p => p.children.length);
  // Ravi：一台复古收音机（听发布会）+ 一面小地球仪
  { const g = grp(1.3, 1.86, 0); box(.6, .34, .26, .05, walnut, -.1, .77, -.1, g); box(.36, .2, .02, .02, M('#c9b48a', { rough: .9 }), -.18, .78, .035, g); for (const dx of [.1, .2]) cyl(.035, .035, .04, brass, dx, .8, .04, 10, g).rotation.x = Math.PI / 2;
    cyl(.08, .1, .04, brass, .45, .62, -.2, 12, g); cyl(.01, .01, .2, brass, .45, .74, -.2, 6, g); ball(.13, M('#2a5a7a', { rough: .5 }), .45, .9, -.2, g, 14); }
  [SH, root].forEach((p, i) => shiftNew(p, _ndiandian[i], ...CREW_SHIFT.diandian));
  const _neva = [SH, root].map(p => p.children.length);
  // Q9：带轮子的白板「因子图」（标志道具 #5）
  { const g = grp(2.2, -2.3, .25);
    const wb = textTex(600, 400, (c, w, h) => { c.fillStyle = '#f7f7f4'; c.fillRect(0, 0, w, h); c.strokeStyle = '#1b3a8a'; c.fillStyle = '#1b3a8a'; c.lineWidth = 4; c.font = '700 30px "Marker Felt","Chalkboard SE",sans-serif';
      const bx = (x, y, t) => { c.strokeRect(x, y, 150, 56); c.fillText(t, x + 12, y + 38); };
      bx(30, 40, 'Momentum'); bx(30, 150, 'Value'); bx(30, 260, 'Quality'); c.strokeStyle = '#c8102e'; c.fillStyle = '#c8102e'; c.strokeRect(390, 140, 170, 80); c.font = '700 54px "Marker Felt","Chalkboard SE",sans-serif'; c.fillText('α', 455, 198);
      c.strokeStyle = '#1b3a8a'; for (const y of [68, 178, 288]) { c.beginPath(); c.moveTo(182, y); c.quadraticCurveTo(300, y, 388, 180); c.stroke(); }
      c.font = '600 22px "Marker Felt","Chalkboard SE",sans-serif'; c.fillStyle = '#333'; c.fillText('rank → z → neutralize', 200, 360);
      c.fillStyle = '#ffe27a'; c.fillRect(470, 20, 100, 80); c.fillStyle = '#ffb3c8'; c.fillRect(470, 280, 100, 80); c.fillStyle = '#333'; c.font = '600 18px sans-serif'; c.fillText('IC > 0.03?', 478, 62); c.fillText('no lookahead!', 474, 322); });
    box(1.9, 1.3, .05, .02, M('#d8dadf', { rough: .4, metal: .5 }), 0, 1.6, -.03, g);
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.2), new THREE.MeshStandardMaterial({ map: wb, roughness: .5 })); pl.position.set(0, 1.6, .0); g.add(pl);
    for (const s of [-1, 1]) { box(.05, 2.25, .05, .01, chrome, s * .9, 1.12, -.06, g); box(.05, .05, .7, .01, chrome, s * .9, .1, -.06, g); for (const dz of [-.3, .2]) ball(.05, lacD, s * .9, .05, -.06 + dz, g, 8); }
    box(1.6, .04, .1, .01, chrome, 0, .97, .03, g); }
  [SH, root].forEach((p, i) => shiftNew(p, _neva[i], ...CREW_SHIFT.eva));
  await step();

  // Lulu：研报台（人站在上面，台面高 .5）+ 一台吐纸的打印机 + 麦克风
  { const g = grp(-8.4, 5.0, 0); ao(-8.4, 5.0, 2.4, 1.3);
    box(2.2, .5, 1.0, .04, lac, 0, .25, 0, g); box(2.24, .05, 1.04, .02, walnut, 0, .505, 0, g); box(2.2, .05, .04, .01, brass, 0, .05, .5, g);
    label('RESEARCH DESK · PUBLISH', .1, .3, .512, 0, 1.3, .16, { bar: '#c8a0ff' }, g); }
  { const g = grp(-8.95, 4.7, .2);
    box(.62, .34, .46, .05, M('#d8d6d0', { rough: .5 }), 0, .17, 0, g); box(.5, .04, .3, .01, lacD, 0, .35, 0, g);
    const sheet = box(.4, .012, .5, .004, white, 0, .45, .2, g); sheet.rotation.x = -.6; const sheet2 = box(.4, .012, .4, .004, white, 0, .37, .4, g); sheet2.rotation.x = -.15;
    cyl(.012, .012, 1.0, chrome, .7, .5, 0, 6, g); ball(.06, M('#1b1d22'), .7, 1.03, .05, g, 10); cyl(.15, .15, .02, lacD, .7, .01, 0, 12, g); }
  // 门口收件台 → 交易单信格（2×3 个黑漆格子，格子里插着单子 + 黄铜号码牌）
  { const g = grp(-7.25, 7.15, .1);
    box(1.9, 1.1, .72, .04, lac, 0, .55, 0, g); box(1.96, .05, .76, .02, walnut, 0, 1.12, 0, g);
    for (let i = 0; i < 6; i++) { const x = -.62 + (i % 3) * .62, y = .32 + Math.floor(i / 3) * .46; box(.5, .34, .04, .02, lacD, x, y, .35, g); box(.1, .05, .01, .005, brass, x, y + .2, .372, g); if (i !== 2) { const lt = box(.34, .2, .03, .01, M(i % 2 ? '#f2ead8' : '#ffe2a8', { rough: .9 }), x, y + .04, .37, g); lt.rotation.z = (hash(i * 3) - .5) * .2; } }
    label('TRADE TICKETS · INBOX', 0, 1.3, .1, 0, 1.2, .2, { bar: '#ffb000' }, g); for (const s of [-1, 1]) box(.03, .2, .03, .01, brass, s * .5, 1.2, .1, g); }
  await step();

  // ===== 茶水间 → 意式咖啡吧：黑漆吧台 + 胡桃木台面 + 镀铬意式咖啡机 + 磨豆机 + 杯架（顶不过 1.75：别挡 Dodo 的屏幕）=====
  { const g = grp(-2.4, 5.4, 0);
    box(2.6, .86, .78, .04, lac, -.4, .43, -.9, g); for (let i = 0; i < 5; i++) box(.02, .7, .01, .005, brass, -1.4 + i * .5, .45, -.505, g);
    box(2.72, .08, .9, .03, walnut, -.4, .9, -.9, g);
    // 意式咖啡机
    box(.7, .46, .44, .05, chrome, .3, 1.17, -1.0, g); box(.72, .06, .46, .02, M('#1b1d22'), .3, 1.43, -1.0, g); for (const dx of [.12, .48]) { cyl(.05, .05, .1, M('#1b1d22'), dx, 1.02, -.76, 10, g); box(.04, .04, .16, .01, M('#1b1d22'), dx, 1.0, -.66, g); }
    cyl(.035, .035, .05, brass, .1, 1.3, -.77, 8, g).rotation.x = Math.PI / 2; cyl(.035, .035, .05, brass, .5, 1.3, -.77, 8, g).rotation.x = Math.PI / 2;
    for (let i = 0; i < 6; i++) cyl(.045, .035, .06, white, -.1 + (i % 3) * .1, 1.48, -1.08 + Math.floor(i / 3) * .1, 10, g);   // 机顶温杯
    // 磨豆机 + 杯架 + 两瓶糖浆
    box(.2, .3, .2, .04, M('#1b1d22'), -.35, 1.09, -1.0, g); const hop = new THREE.Mesh(new THREE.ConeGeometry(.12, .22, 12), new THREE.MeshStandardMaterial({ color: '#6a4a2a', transparent: true, opacity: .55, roughness: .2 })); hop.rotation.x = Math.PI; hop.position.set(-.35, 1.35, -1.0); g.add(hop);
    box(.06, .74, .3, .02, walnut, -1.5, 1.3, -1.12, g); box(.06, .74, .3, .02, walnut, -.75, 1.3, -1.12, g); for (const y of [1.28, 1.66]) box(.8, .04, .32, .02, walnut, -1.12, y, -1.12, g);
    for (let i = 0; i < 4; i++) { cyl(.05, .04, .08, white, -1.38 + i * .18, 1.34, -1.12, 10, g); cyl(.05, .05, .12, M(['#7a1f24', '#c9a25a', '#2c5a3a', '#4a2e1c'][i], { rough: .3 }), -1.38 + i * .18, 1.74, -1.12, 10, g); }
    label('ESPRESSO BAR', -.4, .64, -.49, 0, .95, .2, { bar: '#ffb000' }, g); }
  await step();

  // ===== 客厅 Investor Lounge：牛血红切斯特菲尔德（三座）+ 翼背扶手椅 + 皮墩 + 大理石茶几 + 地毯 + Q9 的充电座 =====
  // 长沙发：x 1.25…6.55，座面顶 ≈ .45，靠背顶 ≤ .95（走位从后面跳过来）
  { const g = grp(3.9, 4.95, 0); ao(3.9, 4.85, 5.8, 1.6);
    box(5.0, .3, .95, .06, leatherD, 0, .17, .05, g);
    for (let i = 0; i < 3; i++) box(1.62, .15, .88, .07, leather, -1.66 + i * 1.66, .38, .07, g);
    box(5.4, .5, .32, .1, leather, 0, .68, -.47, g); box(5.4, .1, .36, .05, leatherD, 0, .93, -.47, g);
    for (const s of [-1, 1]) { box(.4, .55, 1.05, .14, leather, s * 2.66, .38, 0, g); const roll = cyl(.17, .17, 1.05, leather, s * 2.66, .66, 0, 14, g); roll.rotation.x = Math.PI / 2; }
    for (let r = 0; r < 2; r++) for (let i = 0; i < 9; i++) ball(.022, leatherD, -2.2 + i * .55 + (r % 2) * .27, .55 + r * .2, -.3, g, 6);   // 拉扣
    for (const x of [-2.4, 2.4]) for (const z of [-.4, .4]) cyl(.04, .03, .06, brass, x, .03, z, 8, g); }
  // Victoria 的翼背扶手椅（座面 .45）
  { const g = grp(-5.6, 4.95, .2); ao(-5.6, 4.85, 1.5, 1.4);
    box(1.15, .32, .9, .06, leatherD, 0, .17, .05, g); box(1.0, .14, .82, .07, leather, 0, .38, .08, g);
    box(1.2, 1.0, .25, .1, leather, 0, .78, -.4, g); for (const s of [-1, 1]) { box(.22, .5, .9, .08, leather, s * .6, .45, 0, g); const w = box(.22, .55, .4, .08, leather, s * .58, 1.05, -.25, g); w.rotation.y = s * .2; }
    for (const x of [-.45, .45]) for (const z of [-.35, .4]) cyl(.035, .025, .06, brass, x, .03, z, 8, g); }
  // Kenji 的皮墩（座面 .3）
  { cyl(.46, .46, .26, leather, -4.3, .14, 7.1, 18); cyl(.47, .47, .04, brass, -4.3, .02, 7.1, 18); ball(.03, leatherD, -4.3, .28, 7.1); ao(-4.3, 7.1, 1.1, 1.1); }
  // 地毯（深色波斯纹）
  { const rt = textTex(512, 256, (c, w, h) => { c.fillStyle = '#3a1416'; c.fillRect(0, 0, w, h); c.strokeStyle = '#c9a25a'; c.lineWidth = 6; c.strokeRect(14, 14, w - 28, h - 28); c.strokeStyle = '#1b2a4a'; c.lineWidth = 14; c.strokeRect(32, 32, w - 64, h - 64); c.strokeStyle = 'rgba(201,162,90,.6)'; c.lineWidth = 3; c.beginPath(); c.ellipse(w / 2, h / 2, 120, 60, 0, 0, TAU); c.stroke(); for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; c.beginPath(); c.arc(w / 2 + Math.cos(a) * 160, h / 2 + Math.sin(a) * 76, 6, 0, TAU); c.fillStyle = '#c9a25a'; c.fill(); } for (let i = 0; i < 1200; i++) { c.fillStyle = 'rgba(0,0,0,.12)'; c.fillRect(hash(i) * w, hash(i * 3) * h, 2, 2); } });
    const m = new THREE.Mesh(new THREE.BoxGeometry(6.4, .02, 3.2), M('#ffffff', { map: rt, rough: 1 })); m.receiveShadow = true; put(m, 3.9, .012, 6.1); }
  label('INVESTOR LOUNGE', 3.9, .05, 7.6, 0, 1.6, .3, { bar: '#ffb000' }, SH, -Math.PI / 2.3);
  // 大理石茶几 + 粉色报纸 + 两杯意式 + 一个小地球仪
  { const g = grp(3.9, 6.25, 0); box(1.5, .06, .85, .03, M('#ffffff', { map: marbleTex(), rough: .25 }), 0, .38, 0, g); box(1.42, .03, .78, .01, brass, 0, .34, 0, g); for (const x of [-.65, .65]) for (const z of [-.35, .35]) box(.05, .34, .05, .01, brass, x, .17, z, g);
    const np = box(.6, .015, .42, .005, paper, -.35, .42, .05, g); np.rotation.y = .3; const np2 = box(.6, .015, .42, .005, paper, -.28, .435, .1, g); np2.rotation.y = -.1;
    for (const dx of [.3, .55]) { cyl(.1, .1, .012, white, dx, .42, .1 - dx * .2, 14, g); cyl(.045, .035, .06, white, dx, .455, .1 - dx * .2, 10, g); }
    cyl(.05, .07, .03, brass, .45, .43, -.22, 10, g); ball(.11, M('#2a5a7a', { rough: .5 }), .45, .58, -.22, g, 14); }
  // Q9 的充电座：黑漆圆台 + 黄铜圈 + 琥珀发光圈（充电时 main.js 让它呼吸）+ 一台玻璃罩的行情纸带机
  { cyl(.8, .86, .1, lac, 7.0, .05, 7.0, 28); const r2 = new THREE.Mesh(new THREE.TorusGeometry(.8, .03, 8, 40), brass); r2.rotation.x = -Math.PI / 2; r2.position.set(7.0, .1, 7.0); SH.add(r2);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(.6, .035, 8, 40), new THREE.MeshBasicMaterial({ color: '#ffb000', transparent: true, opacity: .9 })); ring.rotation.x = -Math.PI / 2; ring.position.set(7.0, .12, 7.0); root.add(ring); dyn.evaPad = ring;
    label('Q9 · CHARGING DOCK', 7.0, .02, 7.98, 0, 1.0, .2, { bar: '#ffb000' }, SH, -Math.PI / 2.4);
    const g = grp(8.05, 7.45, -.4); cyl(.22, .26, .5, walnut, 0, .25, 0, 14, g); cyl(.16, .2, .06, brass, 0, .53, 0, 14, g); box(.18, .1, .14, .02, brass, 0, .62, 0, g);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(.2, 16, 10, 0, TAU, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#e8f0ff', transparent: true, opacity: .25, roughness: .05 })); dome.position.set(0, .56, 0); g.add(dome);
    const tape = box(.03, .012, .5, .004, white, .05, .62, .22, g); tape.rotation.x = .9; }
  // 吊牌 INVESTOR LOUNGE（原 LOUNGE 牌：只在全景 / 客厅近景显示）
  { const lt = textTex(1024, 256, (c, W, Hh) => { c.fillStyle = '#0d0e12'; c.beginPath(); c.roundRect(6, 6, W - 12, Hh - 12, 24); c.fill(); c.strokeStyle = '#c9a25a'; c.lineWidth = 10; c.beginPath(); c.roundRect(20, 20, W - 40, Hh - 40, 16); c.stroke(); c.font = `700 104px ${SIGN}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#ffb000'; c.fillText('INVESTOR LOUNGE', W / 2, Hh / 2 + 6); });
    const ls = new THREE.Group(); ls.position.set(3.9, 3.75, 4.62); ls.rotation.x = -.25; root.add(ls);
    ls.add(new THREE.Mesh(new THREE.PlaneGeometry(2.4, .6), new THREE.MeshBasicMaterial({ map: lt, transparent: true, color: '#e8e0d0' })));
    for (const s of [-1, 1]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(.008, .008, 1.4, 4), new THREE.MeshBasicMaterial({ color: '#8a7040' })); r.position.set(s * 1.0, 1.0, 0); ls.add(r); }
    dyn.loungeSign = ls; }
  await step();

  // ===== Boris：大号皮躺椅（人坐在上面 .5）+ 黑色回测机柜（18 颗指示灯 = dyn.leds）=====
  { const g = grp(8.0, 5.0); ao(7.9, 5.1, 3.0, 2.4);
    box(2.9, .44, 2.0, .1, leatherD, 0, .22, .1, g); box(2.7, .1, 1.8, .08, leather, 0, .48, .15, g);
    box(2.9, 1.0, .4, .14, leather, 0, .9, -.85, g); for (const s of [-1, 1]) box(.4, .62, 1.9, .12, leather, s * 1.45, .4, .08, g);
    const rk = new THREE.Group(); rk.position.set(2.1, 0, -1.0); rk.rotation.y = -.5; g.add(rk);
    box(1.1, 2.4, .8, .04, lac, 0, 1.2, 0, rk); box(1.18, .08, .88, .02, brass, 0, 2.42, 0, rk);
    const leds = new THREE.InstancedMesh(new THREE.SphereGeometry(.03, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffffff' }), 18);
    SH.updateMatrixWorld(true); const mm = new THREE.Matrix4(); let n = 0;
    for (let i = 0; i < 6; i++) { box(.96, .3, .04, .02, lacD, 0, .32 + i * .36, .41, rk); for (let k = 0; k < 8; k++) box(.02, .2, .01, .004, M('#2a2d36'), -.36 + k * .06, .32 + i * .36, .435, rk); for (let k = 0; k < 3; k++) { const wp = rk.localToWorld(V(.18 + k * .09, .32 + i * .36, .44)); leds.setMatrixAt(n, mm.makeTranslation(wp.x, wp.y, wp.z)); leds.setColorAt(n++, new THREE.Color('#3aff8a')); } }
    root.add(leds); dyn.leds = leds;
    label('BACKTEST RIG', 0, 2.65, .3, 0, .95, .2, { bar: '#7ad08a' }, rk);
    label('OVERNIGHT BACKTEST · DATA VAULT', 1.0, 1.75, -1.62, 0, 1.7, .26, { bar: '#7ad08a' }, g); box(.06, 1.6, .06, .02, lacD, 1.0, .8, -1.66, g); }
  await step();

  // ===== 开盘铜钟（标志道具 #4）：二楼楼梯脚下、左墙边一个黑漆小讲台 + 胡桃木架 + 黄铜钟 + 木槌；一次分析出结果时它摆一下 =====
  { const g = grp(-11.1, -.6, .9); ao(-11.1, -.6, 1.3, 1.0, .9);
    box(1.1, 1.0, .7, .04, lac, 0, .5, 0, g); box(1.16, .05, .76, .02, walnut, 0, 1.02, 0, g); box(1.1, .05, .02, .01, brass, 0, .1, .36, g);
    label('OPENING BELL', 0, .6, .36, 0, .8, .16, { bar: '#ffb000' }, g);
    for (const s of [-1, 1]) box(.07, 1.15, .07, .02, walnut, s * .42, 1.6, -.1, g); box(.98, .08, .1, .02, walnut, 0, 2.2, -.1, g);
    const bell = new THREE.Group(); bell.position.set(-11.1 + Math.sin(.9) * -.1, 2.16, -.6 + Math.cos(.9) * -.1); bell.rotation.y = .9; root.add(bell);
    const bm = new THREE.MeshStandardMaterial({ color: '#c9a25a', roughness: .25, metalness: .85 });
    const prof = [V(.0, 0, 0), V(.06, 0, 0), V(.08, -.05, 0), V(.12, -.2, 0), V(.2, -.36, 0), V(.23, -.42, 0), V(.21, -.43, 0)].map(v => new THREE.Vector2(v.x, v.y));
    const body = new THREE.Mesh(new THREE.LatheGeometry(prof, 24), bm); body.castShadow = true; body.material.side = THREE.DoubleSide; bell.add(body);
    const clap = new THREE.Mesh(new THREE.SphereGeometry(.04, 10, 8), bm); clap.position.y = -.36; bell.add(clap);
    anim.bell = { o: bell, t: -99 };
    const mal = new THREE.Group(); mal.position.set(.25, 1.07, .15); mal.rotation.y = .4; g.add(mal); const hd = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, .14, 10), walnut); hd.rotation.z = Math.PI / 2; mal.add(hd); const hn = new THREE.Mesh(new THREE.CylinderGeometry(.015, .015, .35, 6), walnutD); hn.rotation.x = Math.PI / 2; hn.position.z = .16; mal.add(hn); }
  await step();

  // ===== 背墙：任务板 / 新闻终端窗的黑框 + 黄铜角线 =====
  const frame = (x, y, z, w, h) => {
    box(w + .3, h + .3, .1, .04, lacD, x, y, z - .07); box(w + .14, h + .14, .04, .02, M('#1b1d22'), x, y, z - .03);
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { box(.22, .03, .03, .01, brass, x + sx * (w / 2 + .05), y + sy * (h / 2 + .13), z - .005); box(.03, .22, .03, .01, brass, x + sx * (w / 2 + .13), y + sy * (h / 2 + .05), z - .005); }
  };
  frame(PIPE.x, PIPE.y, -6.92, PIPE.w, PIPE.h);
  frame(WEBWIN.x, WEBWIN.y, -6.92, WEBWIN.w, WEBWIN.h);
  { const webTex = textTex(1000, 600, (c, W, Hh) => { c.fillStyle = '#07080b'; c.fillRect(0, 0, W, Hh); c.fillStyle = '#ffb000'; c.fillRect(0, 0, W, 64); c.fillStyle = '#07080b'; c.font = `700 44px ${SIGN}`; c.fillText('NEWSWIRE · TOP <GO>', 28, 46);
      c.font = '600 26px Menlo,monospace'; for (let i = 0; i < 9; i++) { c.fillStyle = 'rgba(255,176,0,.55)'; c.fillText(`${String(i + 1).padStart(2, '0')})`, 28, 116 + i * 52); c.fillStyle = i % 3 === 0 ? '#4fc3ff' : 'rgba(242,234,216,.8)'; c.fillRect(96, 100 + i * 52, 420 + hash(i) * 380, 16); }
      c.fillStyle = '#3cff8a'; c.font = '600 24px Menlo,monospace'; c.fillText('ORBS ONLINE · WAITING FOR A TICKER', 28, 584); });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(WEBWIN.w, WEBWIN.h), new THREE.MeshBasicMaterial({ map: webTex, color: '#c8c0b0' })); m.position.set(WEBWIN.x, WEBWIN.y, WEBWIN.z); SH.add(m);
    label('NEWSWIRE · RESEARCH', WEBWIN.x, WEBWIN.y + 1.2, -6.86, 0, 1.7, .26, { bar: '#4fc3ff' }); }
  // TOKEN 表 → 黄铜表盘「TOKEN SPEND」（黑表盘 + 绿 / 琥珀 / 红三段弧 + 指针 dyn.needle）—— 任务板和新闻终端之间
  { const GX = 3.6, GY = 3.25;
    const gTex = textTex(256, 256, (c) => { c.fillStyle = '#0b0c10'; c.beginPath(); c.arc(128, 140, 118, 0, TAU); c.fill();
      for (const [col, a, b] of [['#3cff8a', Math.PI, Math.PI * 1.5], ['#ffb000', Math.PI * 1.5, Math.PI * 1.75], ['#ff4848', Math.PI * 1.75, Math.PI * 2]]) { c.strokeStyle = col; c.lineWidth = 14; c.beginPath(); c.arc(128, 140, 92, a, b); c.stroke(); }
      for (let i = 0; i <= 10; i++) { const a = Math.PI + i / 10 * Math.PI; c.strokeStyle = '#f2ead8'; c.lineWidth = i % 5 ? 2 : 4; c.beginPath(); c.moveTo(128 + Math.cos(a) * 66, 140 + Math.sin(a) * 66); c.lineTo(128 + Math.cos(a) * 78, 140 + Math.sin(a) * 78); c.stroke(); }
      c.fillStyle = '#ffb000'; c.font = `700 22px ${SIGN}`; c.textAlign = 'center'; c.fillText('TOKEN SPEND', 128, 196); c.font = '600 14px Menlo,monospace'; c.fillStyle = 'rgba(242,234,216,.7)'; c.fillText('× USUAL', 128, 222); c.fillText('1×', 128, 66); });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(.78, .07, 10, 40), brass); ring.position.set(GX, GY, -6.95); SH.add(ring);
    cyl(.84, .84, .08, lacD, GX, GY, -7.0, 32).rotation.x = Math.PI / 2;
    const face = new THREE.Mesh(new THREE.CircleGeometry(.72, 40), new THREE.MeshBasicMaterial({ map: gTex, color: '#d8d0c0' })); face.position.set(GX, GY, -6.92); SH.add(face);
    const needle = new THREE.Group(); const nd = new THREE.Mesh(new THREE.BoxGeometry(.035, .5, .02), new THREE.MeshBasicMaterial({ color: '#ffb000' })); nd.position.y = .24; needle.add(nd); const nc = new THREE.Mesh(new THREE.CircleGeometry(.05, 16), new THREE.MeshBasicMaterial({ color: '#c9a25a' })); nc.position.z = .012; needle.add(nc); needle.position.set(GX, GY - 12 / 256 * 1.44, -6.86); root.add(needle); dyn.needle = needle; }
  // 滚动 LED 行情带（标志道具 #3）：背墙顶一条（dyn.ticker；live 时 main.js 往里画真实数字）
  { const tickerTex = textTex(2048, 64, (c, W, Hh) => { c.fillStyle = '#050505'; c.fillRect(0, 0, W, Hh); c.font = '700 34px Menlo,monospace'; c.textBaseline = 'middle'; c.fillStyle = '#ffb000'; const s = 'DODO CAPITAL · RESEARCH ONLY · NOT INVESTMENT ADVICE   ·   ', w = c.measureText(s).width; for (let x = 10; x < W; x += w) c.fillText(s, x, Hh / 2 + 2); });
    tickerTex.wrapS = THREE.RepeatWrapping;
    const t = new THREE.Mesh(new THREE.PlaneGeometry(15, .38), new THREE.MeshBasicMaterial({ map: tickerTex, transparent: true })); t.position.set(3.0, 4.97, -6.82); root.add(t); dyn.ticker = tickerTex;
    box(15.3, .5, .08, .03, lacD, 3.0, 4.97, -6.88); box(15.3, .025, .02, .005, brass, 3.0, 5.22, -6.84); box(15.3, .025, .02, .005, brass, 3.0, 4.72, -6.84); }
  // 世界时钟一排（按真实时区走）：五个表盘画在一张图上（每分钟重画一次，1 次 draw call），外圈黄铜环进合批
  { const Z = [['NEW YORK', 'America/New_York'], ['LONDON', 'Europe/London'], ['HONG KONG', 'Asia/Hong_Kong'], ['SHANGHAI', 'Asia/Shanghai'], ['TOKYO', 'Asia/Tokyo']];
    const cv = document.createElement('canvas'); cv.width = 1280; cv.height = 320; const c = cv.getContext('2d');
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const fmt = Z.map(([, tz]) => { try { return new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: 'numeric', minute: 'numeric', hour12: false }); } catch { return null; } });
    const draw = () => { c.clearRect(0, 0, 1280, 320); Z.forEach(([n], i) => { const cx = 128 + i * 256, cy = 120, r = 104; let h = 0, m = 0; try { const p = fmt[i].formatToParts(new Date()); h = +p.find(x => x.type === 'hour').value; m = +p.find(x => x.type === 'minute').value; } catch { }
      c.fillStyle = '#f2ead8'; c.beginPath(); c.arc(cx, cy, r, 0, TAU); c.fill(); c.fillStyle = '#1b1d22'; for (let k = 0; k < 12; k++) { const a = k / 12 * TAU; c.save(); c.translate(cx + Math.sin(a) * r * .8, cy - Math.cos(a) * r * .8); c.rotate(a); c.fillRect(-3, -9, 6, k % 3 ? 12 : 20); c.restore(); }
      c.strokeStyle = '#14161c'; c.lineCap = 'round'; const ha = ((h % 12) + m / 60) / 12 * TAU, ma = m / 60 * TAU; c.lineWidth = 11; c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.sin(ha) * r * .5, cy - Math.cos(ha) * r * .5); c.stroke(); c.lineWidth = 7; c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.sin(ma) * r * .76, cy - Math.cos(ma) * r * .76); c.stroke(); c.fillStyle = '#c9a25a'; c.beginPath(); c.arc(cx, cy, 9, 0, TAU); c.fill();
      c.fillStyle = '#ffb000'; c.font = `700 36px ${SIGN}`; c.textAlign = 'center'; c.fillText(n, cx, 296); }); tex.needsUpdate = true; };
    draw(); anim.clocks = { draw, last: Date.now() };
    const m = new THREE.Mesh(new THREE.PlaneGeometry(.76 * 5, .76), new THREE.MeshBasicMaterial({ map: tex, transparent: true, color: '#d8d0c0' })); m.position.set(8.62 + .76 * 2, 4.38 - .14, -6.92); root.add(m);
    Z.forEach((_, i) => { const rim = new THREE.Mesh(new THREE.TorusGeometry(.25, .03, 6, 24), brass); rim.position.set(8.62 + i * .76, 4.38 - .14 + .76 * (1 - 120 / 320 - .5), -6.94); SH.add(rim); }); }
  // 行情板 WATCHLIST（标志道具 #2，2026-10-26 Evan 点名要的六个）：纳斯达克 / 标普 / SpaceX / 美光 / 特斯拉 / 英伟达 —— 真实价格（服务器 /quotes，Yahoo，15 秒一刷）
  // 两列三行六格：名字 + 中文名、现价、涨跌额 / 涨跌幅（红涨绿跌，和交易台其它屏一致）、今天盘中小折线；休市写 CLOSED，盘前盘后另起一行写最新价。拿不到数据时写 NO DATA，不画假数字。
  { const KX = 10.3, KY = 3.05, KW = 3.5, KH = 1.5;
    const cv = document.createElement('canvas'); cv.width = 1400; cv.height = 600; const c = cv.getContext('2d');
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const fmtN = (v, big) => v == null ? '—' : v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const draw = (Q) => {
      const W = cv.width, H = cv.height, HD = 54; c.fillStyle = '#040506'; c.fillRect(0, 0, W, H);
      c.fillStyle = '#ffb000'; c.fillRect(0, 0, W, HD); c.fillStyle = '#07080b'; c.font = `700 36px ${SIGN}`; c.textBaseline = 'middle'; c.textAlign = 'left'; c.fillText('WATCHLIST · LIVE', 22, HD / 2 + 2);
      const rows = Q?.rows || [], st = rows.find(r => r.state)?.state || '', t = Q?.ts ? new Date(Q.ts) : null;
      c.font = '700 26px Menlo,monospace'; c.textAlign = 'right'; c.fillText(`${Q?.stale ? 'STALE · ' : ''}${st === 'OPEN' ? '● MARKET OPEN' : st === 'PRE' ? 'PRE-MARKET' : st === 'POST' ? 'AFTER HOURS' : st ? 'MARKET CLOSED' : 'CONNECTING…'}${t ? ' · ' + t.toTimeString().slice(0, 5) : ''}`, W - 22, HD / 2 + 2);
      const cw = W / 2, rh = (H - HD) / 3;
      for (let i = 0; i < 6; i++) {
        const r = rows[i], x = (i % 2) * cw, y = HD + Math.floor(i / 2) * rh;
        c.strokeStyle = 'rgba(255,176,0,.22)'; c.lineWidth = 2; c.strokeRect(x + 6, y + 6, cw - 12, rh - 12);
        if (!r) continue;
        const up = (r.chg ?? 0) >= 0, col = r.chg == null ? '#b8955a' : up ? '#ff4848' : '#3cff8a';
        c.textAlign = 'left'; c.textBaseline = 'alphabetic';
        c.font = `700 34px ${SIGN}`; c.fillStyle = '#ffb000'; c.fillText(r.name, x + 26, y + 50);
        const nw = c.measureText(r.name).width; c.font = '600 26px "PingFang SC","Hiragino Sans GB",sans-serif'; c.fillStyle = 'rgba(242,234,216,.7)'; c.fillText(r.cn, x + 38 + nw, y + 50);
        if (r.err || r.price == null) { c.font = '700 40px Menlo,monospace'; c.fillStyle = '#b8955a'; c.fillText('NO DATA', x + 26, y + 120); continue; }
        c.font = '700 64px Menlo,monospace'; c.fillStyle = '#f2ead8'; c.fillText(fmtN(r.price), x + 24, y + 122);
        c.font = '700 30px Menlo,monospace'; c.fillStyle = col; c.fillText(`${up ? '▲ +' : '▼ '}${fmtN(r.chg)}  ${up ? '+' : ''}${r.pct.toFixed(2)}%`, x + 26, y + 164);
        if (r.ext != null && (r.state === 'PRE' || r.state === 'POST')) { c.font = '600 22px Menlo,monospace'; c.fillStyle = 'rgba(79,195,255,.9)'; c.fillText(`${r.state === 'PRE' ? 'PRE' : 'AH'} ${fmtN(r.ext)}`, x + 26, y + 190); }
        // 今天盘中小折线 + 昨收虚线
        const S = r.spark || []; if (S.length > 1) {
          const sx = x + cw * .56, sw = cw * .4, sy = y + 30, sh = rh - 62, lo = Math.min(r.prev, ...S), hi = Math.max(r.prev, ...S), Y = v => sy + sh * (1 - (v - lo) / ((hi - lo) || 1));
          c.setLineDash([6, 6]); c.strokeStyle = 'rgba(242,234,216,.35)'; c.lineWidth = 2; c.beginPath(); c.moveTo(sx, Y(r.prev)); c.lineTo(sx + sw, Y(r.prev)); c.stroke(); c.setLineDash([]);
          c.strokeStyle = col; c.lineWidth = 3.5; c.beginPath(); S.forEach((v, k) => { const px = sx + sw * k / 77, py = Y(v); k ? c.lineTo(px, py) : c.moveTo(px, py); }); c.stroke();
        }
      }
      c.textAlign = 'left'; tex.needsUpdate = true;
    };
    draw(null); anim.watch = { draw, last: 0, busy: false };
    const m = new THREE.Mesh(new THREE.PlaneGeometry(KW, KH), new THREE.MeshBasicMaterial({ map: tex, color: '#d8d0c0' })); m.position.set(KX, KY, -6.9); root.add(m);
    box(KW + .26, KH + .26, .1, .03, lacD, KX, KY, -6.98); for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(.14, .14, .03, .01, brass, KX + sx * (KW / 2 + .06), KY + sy * (KH / 2 + .06), -6.92);
    label('WATCHLIST · REAL PRICES · RESEARCH ONLY', KX, KY - KH / 2 - .24, -6.92, 0, 1.9, .2, { bar: '#ff4848' }); }
  // SIZE 的天平 → Sana 桌上的黄铜天平（一边一只小牛、一边一只小熊砝码，dyn.balance）
  { const bx = 9.35, bz = -.85, by = .58;
    cyl(.22, .27, .07, lac, bx, by + .035, bz, 18); cyl(.03, .04, 1.05, brass, bx, by + .58, bz, 10); ball(.05, brass, bx, by + 1.16, bz);
    const beam = new THREE.Group(); beam.position.set(bx, by + 1.12, bz); root.add(beam);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.4, .04, .04), brass); bar.castShadow = true; beam.add(bar);
    const pans = [];
    for (const sx of [-1, 1]) { const pg = new THREE.Group(); pg.position.x = sx * .66; beam.add(pg); for (const a of [0, 2.1, 4.2]) { const str = new THREE.Mesh(new THREE.CylinderGeometry(.005, .005, .42, 4), brass); str.position.set(Math.cos(a) * .07, -.21, Math.sin(a) * .07); pg.add(str); }
      const bowl = new THREE.Mesh(new THREE.SphereGeometry(.16, 16, 8, 0, TAU, Math.PI / 2, Math.PI / 2), M('#c9a25a', { rough: .3, metal: .8, side: THREE.DoubleSide })); bowl.position.y = -.36; bowl.castShadow = true; pg.add(bowl);
      const w = new THREE.Mesh(new THREE.BoxGeometry(.12, .07, .07), M(sx < 0 ? '#9a6a2a' : '#4a3a2a', { rough: .3, metal: .7 })); w.position.y = -.3; pg.add(w); pans.push(pg); }
    dyn.balance = { beam, pans }; }
  await step();

  // ===== 盆栽（黑方盆 + 黄铜沿）=====
  planter(-11.3, 6.8, 1.1, 0); planter(11.3, 6.8, 1.05, 1); planter(11.3, 2.2, .95, 0); planter(-5.7, -6.5, .8, 1); planter(7.7, -6.5, .95, 0);
  // 接地阴影
  ao(3.9, 6.25, 1.8, 1.1); ao(-2.8, 4.5, 3.0, 1.1); ao(-7.25, 7.15, 2.3, 1.0, .1); ao(-8.9, 4.7, .9, .7, .2); ao(2.2, -2.3, 2.2, .9, .25);
  { const t = textTex(128, 128, (c, w, h) => { const g = c.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(.55, 'rgba(0,0,0,.55)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h); });
    const parts = AO.map(([x, z, w, d, ry]) => { const g = new THREE.PlaneGeometry(w, d); g.rotateX(-Math.PI / 2); g.rotateY(ry); g.translate(x, .026, z); return g; });
    const pos = [], uv = [], idx = []; let off = 0; for (const g of parts) { pos.push(...g.attributes.position.array); uv.push(...g.attributes.uv.array); for (const i of g.index.array) idx.push(i + off); off += g.attributes.position.count; g.dispose(); }
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); G.setIndex(idx);
    const m = new THREE.Mesh(G, new THREE.MeshBasicMaterial({ map: t, color: '#000000', transparent: true, opacity: .45, depthWrite: false })); m.renderOrder = 1; m.castShadow = m.receiveShadow = false; root.add(m); }
  return { dyn, stations: STATIONS, labels: LB, anim, carpet: carpetTex };
}
