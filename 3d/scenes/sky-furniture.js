// scenes/sky-furniture.js — 云端浮岛自己的整套家具和道具（不用 office3d 的桌子沙发）。位置沿用 STATIONS / KB / ROUTE，保证角色、键盘、走位不穿模。
//   桌子 → 原木桌（厚圆角台面 + 胡桃木梯形腿 + 亚麻桌旗 + 木名牌）   椅子 → 藤编矮凳   沙发 / 扶手椅 → 云朵懒人沙发
//   INBOX → 鸽舍信箱   发布台 → 木阳台小讲台（黄铜喇叭 + 拍立得照片墙 + 服务铃）   Bully 的懒人沙发 → 一朵大云 + 木头渲染柜
//   茶水间 → Sky Tea Bar   （老板室 2026-10-25 拆掉了，只留一架望远镜）   背墙屏幕框 → 胡桃木框 + 黄铜角片
// 返回 { dyn, stations, labels, anim }：dyn 是 main.js 每帧要动的东西（契约见 scenes/README.md「dyn 契约」），anim 是 sky.js 每帧要动的小东西。
import * as THREE from 'three';
import { buildCouncilDeck, SKY_DECK } from './council-deck.js';
import { STATIONS, HOLO_AT, PIPE, WEBWIN, ADVISORS, COUNCIL, councilAt, CREW_SHIFT, crewX, crewZ, shiftNew, textTex, hash } from './kit.js';

const TAU = Math.PI * 2, V = (x, y, z) => new THREE.Vector3(x, y, z);
const SIGN = '"Futura","Avenir Next",sans-serif';

// 标牌图集：所有英文木牌画在一张 2048×2048 图上（每格 512×128），一种材质 → 合批后 1 次 draw call
function labelAtlas() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 2048; const c = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const mat = new THREE.MeshBasicMaterial({ map: tex, color: '#e2d9cc' });   // 亮场景里压一点，别像发光
  let n = 0;
  const add = (text, w, h, { bg = '#f5ebdd', fg = '#3e2a1c', bar = '#8cc8ee' } = {}) => {
    const i = n++, cx = (i % 4) * 512, cy = Math.floor(i / 4) * 128, asp = w / h;
    c.save(); c.translate(cx, cy); c.beginPath(); c.rect(0, 0, 512, 128); c.clip();
    c.fillStyle = bg; c.fillRect(0, 0, 512, 128);
    // 木牌：底色 + 两道淡木纹 + 深色描边
    c.strokeStyle = 'rgba(122,78,45,.10)'; c.lineWidth = 3; for (let k = 0; k < 5; k++) { c.beginPath(); c.moveTo(0, 20 + k * 22); c.bezierCurveTo(170, 14 + k * 22 + hash(i + k) * 10, 340, 28 + k * 22, 512, 18 + k * 22); c.stroke(); }
    if (bar) { c.fillStyle = bar; c.fillRect(0, 0, 16, 128); }
    c.strokeStyle = 'rgba(62,42,28,.55)'; c.lineWidth = 6; c.strokeRect(3, 3, 506, 122);
    c.scale(4 / asp, 1);   // 牌子不是 4:1 时先反向拉伸，贴上去刚好不变形
    const W = 512 * asp / 4; c.fillStyle = fg; let px = 66; c.font = `600 ${px}px ${SIGN}`;
    while (c.measureText(text).width > W * .82 - (bar ? 24 : 0) && px > 16) { px -= 3; c.font = `600 ${px}px ${SIGN}`; }
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, W / 2 + (bar ? 9 : 0), 68);
    c.restore(); tex.needsUpdate = true;
    const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, (cx + uv.getX(k) * 512) / 2048, 1 - (cy + (1 - uv.getY(k)) * 128) / 2048);
    const m = new THREE.Mesh(g, mat); m.castShadow = false; return m;
  };
  return { add, mat, tex };
}
// 原木台面：浅蜂蜜色 + 年轮纹 + 几个节疤（所有桌面共用一张）
export function oakTex(w = 512, h = 256, seed = 1) {
  return textTex(w, h, (c) => {
    c.fillStyle = '#d4a46a'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 46; i++) { const y = hash(i * 3.1 + seed) * h, a = .05 + hash(i * 7.7) * .1; c.strokeStyle = hash(i) > .5 ? `rgba(120,72,30,${a})` : `rgba(255,236,200,${a})`; c.lineWidth = 1 + hash(i * 1.3) * 3; c.beginPath(); c.moveTo(0, y); for (let x = 0; x <= w; x += 32) c.lineTo(x, y + Math.sin(x * .013 + i) * 4 + Math.sin(x * .05 + i * 2) * 1.5); c.stroke(); }
    for (let i = 0; i < 4; i++) { const x = hash(i * 9.1 + seed) * w, y = hash(i * 4.3 + seed) * h; c.fillStyle = 'rgba(110,64,28,.35)'; c.beginPath(); c.ellipse(x, y, 10 + hash(i) * 8, 4, 0, 0, TAU); c.fill(); c.strokeStyle = 'rgba(110,64,28,.18)'; c.lineWidth = 2; c.beginPath(); c.ellipse(x, y, 20, 8, 0, 0, TAU); c.stroke(); }
  });
}
// 藤编纹：交叉编织
function rattanTex() {
  const t = textTex(128, 128, (c, w, h) => {
    c.fillStyle = '#c99d62'; c.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 16) for (let x = 0; x < w; x += 16) { const o = ((x + y) / 16) % 2; c.fillStyle = o ? '#e2c18a' : '#d6b177'; c.beginPath(); c.roundRect(x + 1, y + 3, 14, 10, 4); c.fill(); c.fillStyle = 'rgba(90,60,25,.25)'; c.fillRect(x, y, 16, 2); }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(4, 2); return t;
}

export async function buildSkyFurniture(root, SH, H) {
  const { M, box, cyl, put, basic, step } = H;
  const LB = labelAtlas();
  const oak = oakTex(), topM = M('#ffffff', { map: oak, rough: .62 }), walnut = M('#7a4e2d', { rough: .7 }), walnutD = M('#5a3720', { rough: .75 });
  const linen = M('#f5ebdd', { rough: .95 }), skyCloth = M('#8cc8ee', { rough: .95 }), brass = M('#c9a25a', { rough: .3, metal: .8 }), iron = M('#f3efe6', { rough: .45, metal: .2 });
  const terra = M('#d9774a', { rough: .85 }), terraD = M('#b85e36', { rough: .85 }), leaf = M('#6fae5a', { rough: .8 }), leaf2 = M('#4f9a4a', { rough: .8 }), moss = M('#8bc06a', { rough: .9 });
  const rattan = M('#ffffff', { map: rattanTex(), rough: .9 });
  const cloudM = M('#fffaf2', { rough: 1, emissive: '#fff4e2', emissiveIntensity: .14 });   // 云：被阳光照透的暖白
  const dyn = {}, anim = { spin: [], globe: null };
  const AO = [];   // 接地阴影（贴地的柔和椭圆暗斑）：[x, z, 宽, 深, ry]，最后合成一个网格
  const ao = (x, z, w, d, ry = 0) => AO.push([x, z, w, d, ry]);
  const grp = (x, z, ry = 0, y = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; SH.add(g); return g; };
  const label = (text, x, y, z, ry, w, h, o, parent = SH, rx = 0) => { const m = LB.add(text, w, h, o); m.position.set(x, y, z); m.rotation.set(rx, ry, 0); parent.add(m); return m; };
  const tube = (pts, r, mat, parent = SH, seg = 16) => { const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), seg, r, 6), mat); m.castShadow = true; parent.add(m); return m; };
  const ball = (r, mat, x, y, z, sx = 1, sy = 1, sz = 1, parent = SH, seg = 10) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.max(6, seg * .6 | 0)), mat); m.scale.set(sx, sy, sz); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m); return m; };
  const cloud = (puffs, parent = SH) => { for (const [x, y, z, r, sy = .78] of puffs) { const b = ball(r, cloudM, x, y, z, 1, sy, 1, parent, 12); b.castShadow = false; } };

  // ---------- 原木桌：厚圆角台面（浅面 + 深边）+ 胡桃木梯形腿 + 横撑 + 亚麻桌旗 + 钉在前沿的木名牌 ----------
  function logDesk(x, z, w, d, h, ry, { lab = null, labCol = '#8cc8ee', runner = true } = {}) {
    const g = grp(x, z, ry); ao(x, z, w * 1.12, d * 1.5, ry);
    box(w, .11, d, .05, topM, 0, h - .055, 0, g);
    box(w - .08, .06, d - .1, .03, walnut, 0, h - .13, 0, g);
    for (const s of [-1, 1]) {
      const lx = s * (w / 2 - .24);
      box(.11, h - .16, .11, .03, walnut, lx, (h - .16) / 2, -d * .3, g); box(.11, h - .16, .11, .03, walnut, lx, (h - .16) / 2, d * .3, g);
      box(.14, .07, d * .82, .03, walnutD, lx, .035, 0, g);
    }
    box(w - .5, .06, .06, .02, walnutD, 0, h * .38, 0, g);
    if (runner && w > 1.4) { const r = box(.34, .012, d + .05, .004, linen, -w * .3, h + .006, 0, g); r.castShadow = false; box(.34, .1, .012, .004, linen, -w * .3, h - .04, d / 2 + .025, g).castShadow = false; }
    if (lab) { label(lab, w * .12, h - .085, d / 2 + .013, 0, Math.min(1.15, w * .46), .16, { bar: labCol }, g); for (const s of [-1, 1]) { const n = new THREE.Mesh(new THREE.SphereGeometry(.018, 6, 4), brass); n.position.set(w * .12 + s * Math.min(1.15, w * .46) * .46, h - .085, d / 2 + .02); g.add(n); } }
    return g;
  }
  // 藤编矮凳：在人身后半步（人站着办公，凳子在身后露一圈藤边）
  const stool = (s) => { const bx = s.x - Math.sin(s.ry) * .62, bz = s.z - Math.cos(s.ry) * .62; const g = grp(bx, bz, s.ry); cyl(.3, .25, .36, rattan, 0, .18, 0, 16, g); cyl(.31, .31, .05, M('#8cc8ee', { rough: .95 }), 0, .385, 0, 16, g); };
  // 屏幕支架：一根细木杆 + 黄铜箍 + 圆木底座（屏幕是实物，不漂）
  const mast = (k) => { const [x, y, z, w, hh] = HOLO_AT[k]; const top = y - hh / 2 - .02; cyl(.032, .04, top, walnut, x, top / 2, z, 8); cyl(.05, .05, .06, brass, x, top - .1, z, 8); cyl(.17, .21, .05, walnutD, x, .025, z, 14); box(Math.min(.6, w * .3), .045, .07, .02, walnut, x, top, z); };
  // 太阳能盆栽：陶盆 + 植物 + 一片斜着的小太阳能板（深蓝格子 + 黄铜支架）+ 盆沿一颗小灯
  const solarTex = textTex(128, 96, (c, w, h) => { c.fillStyle = '#1f3c66'; c.fillRect(0, 0, w, h); c.strokeStyle = '#8fb6dc'; c.lineWidth = 2; for (let x = 0; x <= w; x += 21) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); } for (let y = 0; y <= h; y += 24) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); } c.fillStyle = 'rgba(255,255,255,.18)'; c.beginPath(); c.moveTo(0, 0); c.lineTo(w * .5, 0); c.lineTo(0, h * .8); c.fill(); });
  const solarM = M('#ffffff', { map: solarTex, rough: .25, metal: .3 });
  const planter = (x, z, s = 1, kind = 0) => {
    const g = grp(x, z, hash(x + z) * 6); g.scale.setScalar(s); ao(x, z, 1.0 * s, 1.0 * s);
    cyl(.34, .25, .55, terra, 0, .275, 0, 16, g); cyl(.37, .37, .08, terraD, 0, .55, 0, 16, g); cyl(.31, .31, .02, M('#5a3a22', { rough: 1 }), 0, .58, 0, 14, g);
    if (kind === 0) {   // 小橄榄树：细干 + 几团叶
      cyl(.035, .05, .9, walnut, 0, 1.0, 0, 6, g); for (let i = 0; i < 5; i++) ball(.24 + hash(i + x) * .08, i % 2 ? leaf : leaf2, Math.cos(i * 1.3) * .2, 1.42 + (i % 3) * .14, Math.sin(i * 1.3) * .2, 1, .8, 1, g, 10);
    } else {            // 蕨：一圈弯下去的长叶
      for (let i = 0; i < 9; i++) { const a = i / 9 * TAU, l = new THREE.Mesh(new THREE.ConeGeometry(.09, .9, 4), i % 2 ? leaf : leaf2); l.position.set(Math.cos(a) * .22, .95, Math.sin(a) * .22); l.rotation.set(Math.sin(a) * 1.0, 0, -Math.cos(a) * 1.0); l.scale.set(1, 1, .3); l.castShadow = true; g.add(l); }
    }
    cyl(.012, .012, .5, brass, .36, .78, 0, 6, g);
    const p = new THREE.Mesh(new THREE.BoxGeometry(.36, .02, .27), solarM); p.position.set(.36, 1.05, 0); p.rotation.set(0, 0, .55); p.castShadow = true; g.add(p);
    const led = new THREE.Mesh(new THREE.SphereGeometry(.035, 8, 6), basic('#9cff8a')); led.position.set(.3, .6, .18); g.add(led);
    return g;
  };

  // ===== 工位 =====
  logDesk(-1.6, 6.4, 2.8, 1.1, .62, 0, { lab: 'DODO · CHIEF DISPATCHER', labCol: '#ffd27a' });
  box(.5, .03, .36, .02, M('#3e2a1c'), -.62, .65, 6.5); box(.44, .01, .3, .005, M('#f5ebdd', { rough: .9 }), -.62, .667, 6.5);   // 夹板上的派活单
  logDesk(crewX('mireya', -7.4), crewZ('mireya', 1.5), 2.0, .95, .58, 0, { lab: 'WRITER / DIRECTOR', labCol: '#8cc8ee' });
  logDesk(crewX('cici', -3.75), crewZ('cici', 1.98), 1.3, .8, .5, -.35, { lab: 'ARTIST', labCol: '#ff9a7a', runner: false });
  logDesk(crewX('diandian', .5), crewZ('diandian', 1.6), 2.3, 1.0, .6, 0, { lab: 'MUSIC & SFX', labCol: '#9be08a' });
  logDesk(crewX('eva', 4.6), crewZ('eva', 1.6), 2.6, 1.0, .58, 0, { lab: 'ENGINEER', labCol: '#8cc8ee' });
  logDesk(9.7, -3.9, 2.2, 1.0, .62, 0, { lab: 'QA · HOUSE RULES', labCol: '#c9a25a' });
  logDesk(10.0, -.9, 1.8, 1.0, .58, 0, { lab: 'TOKEN KEEPER', labCol: '#ffd27a' });
  // 二楼参谋席：木阁楼回廊（胡桃木楼板 + 木栏杆 + 木楼梯），挑台下面是书架、两盆植物、一盏暖光吊灯、手绘航线图（scenes/council-deck.js）
  { const D = await buildCouncilDeck({ box, cyl, put, M, B: basic, textTex, parent: SH, root, step, tag: (text, x, y, z, ry, w, h, col) => label(text, x, y, z, ry, w, h, { bar: col }) }, SKY_DECK); Object.assign(dyn, D.dyn); }
  // 两块大地毯（天蓝 + 奶白边，编织纹）：把创作排和 Dodo 那排从地板上「托」出来，角色和木地板拉开对比
  { const rugT = (w, h) => textTex(512, 256, (c, W, Hh) => { c.fillStyle = '#9fcbe8'; c.fillRect(0, 0, W, Hh); for (let y = 0; y < Hh; y += 4) { c.fillStyle = (y / 4) % 2 ? 'rgba(255,255,255,.12)' : 'rgba(60,110,150,.06)'; c.fillRect(0, y, W, 2); } c.strokeStyle = '#fff6e6'; c.lineWidth = 14; c.strokeRect(14, 14, W - 28, Hh - 28); c.strokeStyle = '#8cc8ee'; c.lineWidth = 5; c.strokeRect(34, 34, W - 68, Hh - 68); c.fillStyle = 'rgba(255,246,230,.7)'; for (let i = 0; i < 9; i++) { const x = 70 + i * (W - 140) / 8; c.beginPath(); c.moveTo(x, Hh / 2 - 12); c.lineTo(x + 12, Hh / 2); c.lineTo(x, Hh / 2 + 12); c.lineTo(x - 12, Hh / 2); c.fill(); } });
    const rug = (x, z, w, d) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, .02, d), M('#ffffff', { map: rugT(w, d), rough: 1 })); m.receiveShadow = true; put(m, x, .01, z); };
    rug(-.3, .65, 12.6, 3.1); }
  for (const [k, s] of Object.entries(STATIONS)) if (s.y === 0 && k !== 'dodo') stool(s);
  for (const k of ['dodo', 'mireya', 'cici', 'diandian', 'eva', 'grey', 'size', 'xiaoshan']) mast(k);   // 参谋的屏挂在二楼背墙上（council-deck.js）
  // 桌面小风车（Dodo 桌上）
  { const g = grp(-2.68, 6.62, -.3, .62); cyl(.12, .14, .04, brass, 0, .02, 0, 12, g); cyl(.012, .016, .5, iron, 0, .27, 0, 6, g); box(.1, .06, .06, .02, iron, 0, .53, .02, g);
    const hub = new THREE.Group(); hub.position.set(-2.68 - Math.sin(-.3) * -.07, 1.15, 6.62 + Math.cos(-.3) * .07); hub.rotation.y = -.3; root.add(hub);
    for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(.035, .22, .008), iron); b.geometry.translate(0, .11, 0); b.rotation.z = i / 3 * TAU; hub.add(b); }
    anim.spin.push({ o: hub, axis: 'z', speed: 2.2 }); }
  await step();

  const _nmireya = [SH, root].map(p => p.children.length);   // 搭完整体平移到新站位（CREW_SHIFT）
  // Mireya：木画架上的软木分镜板（钉着奶白分镜纸）
  { const g = grp(-9.25, .9, .55);
    const sb = textTex(512, 360, (c) => { c.fillStyle = '#c69a6a'; c.fillRect(0, 0, 512, 360); for (let i = 0; i < 400; i++) { c.fillStyle = `rgba(${hash(i) > .5 ? '90,60,30' : '240,210,170'},.25)`; c.fillRect(hash(i * 3.3) * 512, hash(i * 7.1) * 360, 2, 2); }
      c.fillStyle = '#3e2a1c'; c.font = `600 30px ${SIGN}`; c.fillText('STORYBOARD · EP9', 20, 40);
      for (let i = 0; i < 6; i++) { const x = 22 + (i % 3) * 162, y = 62 + Math.floor(i / 3) * 145; c.save(); c.translate(x + 70, y + 62); c.rotate((hash(i) - .5) * .08); c.fillStyle = '#fff8ec'; c.fillRect(-70, -62, 140, 124); c.strokeStyle = '#7a4e2d'; c.lineWidth = 2; c.strokeRect(-62, -54, 124, 88); c.fillStyle = ['#8cc8ee', '#ffd27a', '#9be08a'][i % 3]; c.fillRect(-40 + i * 4, -30, 26, 34); c.fillStyle = '#7a4e2d'; c.font = '600 18px Menlo,monospace'; c.fillText('0' + (i + 1), -60, 56); c.fillStyle = '#d9774a'; c.beginPath(); c.arc(0, -58, 6, 0, TAU); c.fill(); c.restore(); } });
    box(2.0, 1.45, .07, .04, walnut, 0, 1.6, -.02, g);
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(1.88, 1.33), new THREE.MeshStandardMaterial({ map: sb, roughness: .9 })); pl.position.set(0, 1.6, .02); g.add(pl);
    for (const s of [-1, 1]) { const l = box(.07, 2.5, .07, .02, walnut, s * .7, 1.2, .12, g); l.rotation.z = s * .1; }
    const bl = box(.07, 2.3, .07, .02, walnut, 0, 1.1, -.45, g); bl.rotation.x = -.3;
    box(1.9, .06, .1, .02, walnutD, 0, .86, .08, g); }
  [SH, root].forEach((p, i) => shiftNew(p, _nmireya[i], ...CREW_SHIFT.mireya));
  const _ncici = [SH, root].map(p => p.children.length);   // 搭完整体平移到新站位（CREW_SHIFT）
  // Cici：A 字木画架 + 一张水彩小鸟画 + 陶罐笔筒
  { const g = grp(-2.2, .5, -.45);
    for (const s of [-1, 1]) { const l = box(.06, 2.0, .06, .02, walnut, s * .45, 1.0, .05, g); l.rotation.z = s * .14; }
    const bl = box(.06, 1.9, .06, .02, walnut, 0, .95, -.35, g); bl.rotation.x = -.28; box(1.2, .05, .12, .02, walnutD, 0, .82, .1, g);
    const draw = textTex(360, 300, (c, w, h) => { c.fillStyle = '#fff8ec'; c.fillRect(0, 0, w, h); const g2 = c.createLinearGradient(0, 0, 0, h); g2.addColorStop(0, 'rgba(140,200,238,.55)'); g2.addColorStop(1, 'rgba(255,217,184,.4)'); c.fillStyle = g2; c.fillRect(14, 14, w - 28, h - 28);
      c.fillStyle = 'rgba(255,255,255,.85)'; for (const [x, y, r] of [[80, 210, 40], [130, 200, 50], [190, 214, 38], [250, 220, 46], [300, 212, 34]]) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }
      c.fillStyle = '#ffd27a'; c.beginPath(); c.arc(280, 70, 30, 0, TAU); c.fill();
      c.strokeStyle = '#3e2a1c'; c.lineWidth = 4; c.lineCap = 'round'; for (const [x, y, s] of [[120, 90, 1], [170, 120, .7], [210, 80, .8]]) { c.beginPath(); c.moveTo(x - 18 * s, y); c.quadraticCurveTo(x - 8 * s, y - 12 * s, x, y); c.quadraticCurveTo(x + 8 * s, y - 12 * s, x + 18 * s, y); c.stroke(); } });
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(1.1, .92), new THREE.MeshStandardMaterial({ map: draw, roughness: .9 })); pl.position.set(0, 1.35, .14); pl.rotation.x = -.08; g.add(pl);
    box(1.16, .98, .03, .01, M('#f5ebdd'), 0, 1.35, .12, g).rotation.x = -.08;
    cyl(.18, .15, .3, terra, -2.15, .15, 2.35, 14); for (let i = 0; i < 5; i++) { const p = cyl(.025, .025, .42, ['#ff9a7a', '#ffd27a', '#9be08a', '#8cc8ee', '#d9774a'][i], -2.15 + (i - 2) * .06, .45, 2.35, 6); p.rotation.z = (i - 2) * .12; } }
  [SH, root].forEach((p, i) => shiftNew(p, _ncici[i], ...CREW_SHIFT.cici));
  const _ndiandian = [SH, root].map(p => p.children.length);   // 搭完整体平移到新站位（CREW_SHIFT）
  // Dot：原木调音台（黄铜旋钮）+ 一只留声机喇叭
  { const g = grp(1.22, 1.86, 0); box(.86, .12, .42, .04, walnut, 0, .66, 0, g).rotation.x = -.16;
    for (let i = 0; i < 4; i++) { box(.04, .02, .24, .01, walnutD, -.3 + i * .2, .74, .02, g); cyl(.035, .035, .05, brass, -.3 + i * .2, .76, -.06 + ((i * 37) % 5) * .03, 10, g); }
    const gr = grp(-.38, 1.78, .25, .6); box(.36, .2, .3, .03, walnut, 0, .1, 0, gr); cyl(.012, .012, .3, brass, .08, .35, -.05, 6, gr);
    const horn = new THREE.Mesh(new THREE.CylinderGeometry(.3, .03, .5, 18, 1, true), M('#c9a25a', { rough: .3, metal: .8, side: THREE.DoubleSide })); horn.position.set(.08, .62, .14); horn.rotation.x = 1.15; horn.castShadow = true; gr.add(horn); }
  [SH, root].forEach((p, i) => shiftNew(p, _ndiandian[i], ...CREW_SHIFT.diandian));
  await step();

  // Hilly：木阳台小讲台（人站在上面，台面高 .5）+ 黄铜扩音喇叭 + 拍立得照片墙 + 黄铜服务铃
  logDesk(-8.4, 5.0, 2.2, 1.0, .5, 0, { lab: 'PUBLISHING PORCH', labCol: '#ffd27a', runner: false });
  { const g = grp(-8.9, 4.7, .2);
    box(1.6, 1.2, .06, .03, walnut, 0, 1.18, -.02, g);
    for (let i = 0; i < 5; i++) box(.025, 1.15, .025, .01, walnutD, -.64 + i * .32, 1.18, .02, g);
    for (let i = 0; i < 6; i++) { const ph = textTex(80, 96, (c, w, h) => { c.fillStyle = '#fffaf2'; c.fillRect(0, 0, w, h); const gg = c.createLinearGradient(0, 6, 0, 70); gg.addColorStop(0, ['#8cc8ee', '#ffd9b8', '#9be08a'][i % 3]); gg.addColorStop(1, '#fff2dc'); c.fillStyle = gg; c.fillRect(6, 6, w - 12, 64); c.fillStyle = '#ff7a6a'; const x = 40, y = 38; c.beginPath(); c.moveTo(x, y + 10); c.bezierCurveTo(x - 16, y, x - 10, y - 13, x, y - 4); c.bezierCurveTo(x + 10, y - 13, x + 16, y, x, y + 10); c.fill(); c.fillStyle = '#3e2a1c'; c.font = '600 14px Menlo,monospace'; c.fillText((12 + i * 7) + 'k', 22, 88); });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(.34, .41), new THREE.MeshStandardMaterial({ map: ph, roughness: .9 })); m.position.set(-.48 + (i % 3) * .48, 1.42 - Math.floor(i / 3) * .5, .04); m.rotation.z = (hash(i * 2.1) - .5) * .16; g.add(m); }
    for (const s of [-1, 1]) cyl(.03, .03, .6, walnut, s * .65, .3, -.02, 6, g);
    cyl(.02, .02, .55, brass, .95, 1.6, 0, 6, g);
    const mg = new THREE.Mesh(new THREE.CylinderGeometry(.2, .05, .42, 16, 1, true), M('#c9a25a', { rough: .3, metal: .8, side: THREE.DoubleSide })); mg.position.set(1.02, 1.95, .08); mg.rotation.set(1.3, 0, -.35); mg.castShadow = true; g.add(mg); }
  { cyl(.12, .14, .03, walnutD, -7.6, .515, 5.2, 14); const bell = new THREE.Mesh(new THREE.SphereGeometry(.1, 14, 8, 0, TAU, 0, Math.PI / 2), brass); bell.position.set(-7.6, .53, 5.2); bell.castShadow = true; SH.add(bell); cyl(.012, .012, .05, brass, -7.6, .65, 5.2, 6); }
  // 门口收件台 → 鸽舍信箱（2×3 个拱门格子，格子里塞着信；坡屋顶 + 风向标）
  { const g = grp(-7.25, 7.15, .1);
    box(1.9, 1.1, .72, .05, M('#f3efe6', { rough: .6 }), 0, .55, 0, g);
    for (let i = 0; i < 6; i++) { const x = -.62 + (i % 3) * .62, y = .32 + Math.floor(i / 3) * .48;
      box(.46, .32, .04, .03, walnutD, x, y, .35, g);
      { const ar = new THREE.Mesh(new THREE.CircleGeometry(.23, 14, 0, Math.PI), walnutD); ar.position.set(x, y + .155, .372); g.add(ar); }   // 半圆拱门楣
      if (i !== 4) { const lt = box(.3, .2, .03, .01, M(i % 2 ? '#fffaf2' : '#f5ebdd', { rough: .9 }), x + (hash(i) - .5) * .06, y + .02, .37, g); lt.rotation.z = (hash(i * 3) - .5) * .3; } }
    for (const s of [-1, 1]) { const r = box(1.15, .07, .9, .03, M('#7a4e2d', { rough: .7 }), s * .5, 1.32, 0, g); r.rotation.z = -s * .5; }
    cyl(.012, .012, .5, brass, 0, 1.75, 0, 6, g);
    const arrow = box(.42, .03, .03, .01, brass, 0, 1.92, 0, g); box(.1, .1, .02, .01, brass, .22, 1.92, 0, g).rotation.z = .785;
    const rooster = box(.16, .12, .02, .02, brass, -.16, 1.98, 0, g);
    label('DOVECOTE · INBOX', 0, 1.06, .37, 0, 1.0, .2, { bar: '#ffd27a' }, g); }
  await step();

  // ===== 茶水间 → Sky Tea Bar：原木吧台、铜壶、柠檬水玻璃罐（带龙头）、开放木架（玻璃罐 + 杯子）、挂着晾干的香草 =====
  { const g = grp(-2.4, 5.4, 0);
    box(2.6, .86, .78, .05, M('#e8d9c0', { rough: .7 }), -.4, .43, -.9, g);
    for (let i = 0; i < 6; i++) box(.02, .76, .01, .005, M('#c9b08a', { rough: .8 }), -1.55 + i * .46, .44, -.505, g);   // 吧台竖板缝
    box(2.72, .09, .9, .04, topM, -.4, .9, -.9, g);
    // 矮木架（放在吧台左段，顶不过 1.75：别挡 Dodo 的屏幕）+ 玻璃罐 + 杯子 + 三小盆香草
    box(.06, .8, .34, .02, walnut, -1.5, 1.34, -1.12, g); box(.06, .8, .34, .02, walnut, -.3, 1.34, -1.12, g);
    for (const y of [1.3, 1.72]) box(1.26, .045, .36, .02, walnut, -.9, y, -1.12, g);
    for (let i = 0; i < 4; i++) { const x = -1.32 + i * .28; cyl(.08, .08, .18, M(['#ffe27a', '#9be08a', '#ffb45a', '#ff9a7a'][i], { rough: .4 }), x, 1.04, -1.12, 10, g); cyl(.085, .085, .03, walnutD, x, 1.145, -1.12, 10, g); }
    for (let i = 0; i < 3; i++) cyl(.07, .06, .14, M('#fffaf2', { rough: .4 }), -1.25 + i * .32, 1.39, -1.12, 10, g);
    for (let i = 0; i < 3; i++) { const x = -1.25 + i * .34; cyl(.07, .055, .12, terra, x, 1.8, -1.12, 10, g); ball(.09, i % 2 ? leaf : leaf2, x, 1.92, -1.12, 1, 1.1, 1, g, 8); }
    // 柠檬水玻璃罐：玻璃 + 里面的柠檬水 + 黄铜龙头
    { const jar = new THREE.Mesh(new THREE.CylinderGeometry(.19, .19, .5, 18), new THREE.MeshStandardMaterial({ color: '#e8fbff', transparent: true, opacity: .32, roughness: .05 })); jar.position.set(.3, 1.2, -1.0); g.add(jar);
      cyl(.17, .17, .36, M('#ffe27a', { rough: .3, emissive: '#ffd060', emissiveIntensity: .12 }), .3, 1.14, -1.0, 16, g); for (let i = 0; i < 3; i++) ball(.06, M('#fff2a0'), .3 + Math.cos(i * 2) * .08, 1.12 + i * .09, -1.0 + Math.sin(i * 2) * .08, 1, .3, 1, g, 8);
      cyl(.2, .2, .04, walnut, .3, 1.47, -1.0, 16, g); box(.08, .04, .1, .02, brass, .3, 1.0, -.8, g); }
    // 铜壶
    ball(.17, M('#c87a4a', { rough: .3, metal: .75 }), .78, 1.1, -.95, 1, .85, 1, g, 16); cyl(.02, .03, .2, M('#c87a4a', { rough: .3, metal: .75 }), .96, 1.12, -.95, 6, g).rotation.z = -.9; cyl(.05, .05, .04, walnutD, .78, 1.25, -.95, 8, g);
    label('SKY TEA BAR', -.4, .64, -.49, 0, .95, .22, { bar: '#9be08a' }, g); }
  await step();

  // ===== 客厅：云朵懒人沙发（长沙发三座 + Mireya 的单人云椅）、树墩矮几、Cici 的云垫、Eva 的日晷充电台 =====
  // 长沙发：x 1.7…6.1，座面顶 ≈ .45（人陷进去），靠背一排大云团 ≤ .95（走位从后面跳过来）
  { const P = [];
    for (let i = 0; i < 7; i++) { const x = 1.75 + i * .72; P.push([x, .26, 5.05 + (i % 2) * .08, .5 + hash(i) * .06, .52]); }            // 座面
    for (let i = 0; i < 8; i++) { const x = 1.55 + i * .66; P.push([x, .62, 4.48 + (i % 2) * .06, .44 + hash(i + 5) * .1, .82]); }    // 靠背
    P.push([1.25, .42, 4.9, .42, .9], [6.55, .42, 4.9, .42, .9], [1.35, .2, 5.5, .32, .7], [6.45, .2, 5.5, .32, .7]);               // 扶手
    cloud(P);
    for (const x of [2.45, 3.9, 5.35]) { const c = ball(.22, skyCloth, x - .1, .62, 4.95, 1.1, .5, .6); c.rotation.z = .3; }   // 天蓝小靠垫
  }
  // Mireya 的单人云椅
  cloud([[-5.6, .26, 5.05, .55, .52], [-5.6, .62, 4.45, .5, .85], [-6.15, .42, 4.9, .36, .9], [-5.05, .42, 4.9, .36, .9], [-5.95, .66, 4.55, .34], [-5.25, .66, 4.55, .34]]);
  label('CLOUD LOUNGE', 3.9, .05, 6.95, 0, 1.4, .3, { bar: '#8cc8ee' }, SH, -Math.PI / 2.3);
  // 树墩矮几 + 柠檬水 + 两只杯子
  { const bark = M('#8a5a36', { rough: .95 }), ring = textTex(128, 128, (c, w, h) => { c.fillStyle = '#e2bb84'; c.fillRect(0, 0, w, h); for (let r = 6; r < 64; r += 6) { c.strokeStyle = `rgba(122,78,45,${.2 + hash(r) * .2})`; c.lineWidth = 2; c.beginPath(); c.arc(64 + hash(r) * 3, 64, r, 0, TAU); c.stroke(); } });
    const st = new THREE.Mesh(new THREE.CylinderGeometry(.66, .72, .38, 22), [bark, M('#ffffff', { map: ring, rough: .8 }), bark]); st.position.set(3.9, .19, 6.25); st.castShadow = st.receiveShadow = true; SH.add(st);
    const pit = new THREE.Mesh(new THREE.CylinderGeometry(.1, .12, .26, 14), new THREE.MeshStandardMaterial({ color: '#e8fbff', transparent: true, opacity: .35, roughness: .05 })); pit.position.set(3.65, .51, 6.2); root.add(pit);
    cyl(.09, .11, .18, M('#ffe27a', { rough: .3 }), 3.65, .47, 6.2, 12); for (const dx of [.25, .5]) cyl(.06, .05, .14, M('#fffaf2', { rough: .3 }), 3.9 + dx, .45, 6.3 - dx * .2, 10);
    box(.4, .04, .28, .02, skyCloth, 4.35, .4, 6.05); }
  // Cici 的云垫（座面 .3）
  cloud([[-4.3, .14, 7.1, .5, .5], [-4.62, .12, 7.3, .32, .55], [-3.98, .12, 6.92, .32, .55]]);
  // Eva 的日晷充电台：圆形石台 + 黄铜晷针 + 金色发光圈（充电时 main.js 让它呼吸）
  { cyl(.8, .86, .1, M('#e9e2d4', { rough: .8 }), 7.0, .05, 7.0, 28); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; box(.04, .012, .14, .005, walnutD, 7.0 + Math.cos(a) * .66, .105, 7.0 + Math.sin(a) * .66).rotation.y = -a; }
    const gn = new THREE.Mesh(new THREE.BoxGeometry(.03, .55, .4), brass); gn.geometry.translate(0, .27, -.2); gn.position.set(7.0, .1, 7.62); gn.rotation.x = -.4; gn.castShadow = true; SH.add(gn);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(.62, .035, 8, 40), new THREE.MeshBasicMaterial({ color: '#ffc94a', transparent: true, opacity: .9 })); ring.rotation.x = -Math.PI / 2; ring.position.set(7.0, .12, 7.0); root.add(ring); dyn.evaPad = ring;
    label('SUN DOCK · CHARGING', 7.0, .02, 7.98, 0, 1.0, .2, { bar: '#ffd27a' }, SH, -Math.PI / 2.4); }
  // 吊牌 CLOUD LOUNGE（原 LOUNGE 牌：main.js 只在全景 / 客厅近景时显示）：两根绳吊着的木牌
  { const lt = textTex(1024, 256, (c, W, Hh) => { c.fillStyle = '#7a4e2d'; c.beginPath(); c.roundRect(6, 6, W - 12, Hh - 12, 40); c.fill(); c.strokeStyle = 'rgba(255,230,190,.25)'; c.lineWidth = 4; for (let k = 0; k < 6; k++) { c.beginPath(); c.moveTo(30, 40 + k * 32); c.bezierCurveTo(300, 30 + k * 32, 700, 52 + k * 32, W - 30, 38 + k * 32); c.stroke(); } c.strokeStyle = '#c9a25a'; c.lineWidth = 10; c.beginPath(); c.roundRect(20, 20, W - 40, Hh - 40, 30); c.stroke(); c.font = `600 112px ${SIGN}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fff4dc'; c.fillText('CLOUD LOUNGE', W / 2, Hh / 2 + 6); });
    const ls = new THREE.Group(); ls.position.set(3.9, 3.75, 4.62); ls.rotation.x = -.25; root.add(ls);
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(2.2, .55), new THREE.MeshBasicMaterial({ map: lt, transparent: true, color: '#f4ece2' })); ls.add(pl);
    for (const s of [-1, 1]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(.008, .008, 1.4, 4), new THREE.MeshBasicMaterial({ color: '#8a6a4a' })); r.position.set(s * .9, .97, 0); ls.add(r); }
    dyn.loungeSign = ls; }
  await step();

  // ===== Bully：一朵大云（懒人沙发，人坐在上面 .5）+ 木头渲染柜（像药柜，抽屉上 18 颗指示灯 = dyn.leds）=====
  { const g = grp(8.0, 5.0);
    cloud([[-.1, .3, .1, .95, .48], [-.75, .38, -.35, .6, .75], [.6, .36, -.4, .6, .75], [-.1, .48, -.7, .7, .7], [.95, .25, .35, .45, .6], [-1.05, .24, .4, .45, .6]], g);
    const rk = new THREE.Group(); rk.position.set(2.1, 0, -1.0); rk.rotation.y = -.5; g.add(rk);
    box(1.1, 2.4, .8, .05, M('#a8744a', { rough: .65 }), 0, 1.2, 0, rk); box(1.18, .1, .88, .03, walnut, 0, 2.43, 0, rk); box(1.16, .12, .86, .03, walnutD, 0, .06, 0, rk);
    const leds = new THREE.InstancedMesh(new THREE.SphereGeometry(.035, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffffff' }), 18);
    SH.updateMatrixWorld(true); const mm = new THREE.Matrix4(); let n = 0;
    for (let i = 0; i < 6; i++) { box(.96, .3, .04, .02, M('#c8956a', { rough: .6 }), 0, .32 + i * .36, .41, rk); box(.18, .04, .04, .02, brass, -.28, .32 + i * .36, .44, rk); for (let k = 0; k < 3; k++) { const wp = rk.localToWorld(V(.12 + k * .1, .32 + i * .36, .44)); leds.setMatrixAt(n, mm.makeTranslation(wp.x, wp.y, wp.z)); leds.setColorAt(n++, new THREE.Color('#3aff8a')); } }
    root.add(leds); dyn.leds = leds;
    label('RENDER CABINET', 0, 2.65, .3, 0, .95, .2, { bar: '#ffb45a' }, rk);
    label('NIGHT RENDER · NAP CLOUD', 1.0, 1.75, -1.62, 0, 1.6, .3, { bar: '#ffb45a' }, g); box(.07, 1.6, .07, .02, walnut, 1.0, .8, -1.66, g); }
  await step();

  // （老板室 = 温室里的小温室，2026-10-25 和 Evan 的角色一起拆掉了：左后角给参谋席；只留一架黄铜望远镜，安安静静对着窗外）
  {
    // 黄铜望远镜（三脚架，镜头对着玻璃外面）
    { const g = grp(-11.3, -.65, .9);   // 在二楼楼梯脚下（左墙边）
      for (let i = 0; i < 3; i++) { const a = i / 3 * TAU; const l = box(.045, 1.45, .045, .015, walnut, Math.cos(a) * .22, .7, Math.sin(a) * .22, g); l.rotation.set(Math.sin(a) * .3, 0, -Math.cos(a) * .3); }
      const tb = new THREE.Group(); tb.position.y = 1.42; tb.rotation.set(-.35, 0, 0); g.add(tb);
      const t1 = new THREE.Mesh(new THREE.CylinderGeometry(.08, .1, .9, 14), brass); t1.rotation.x = Math.PI / 2; tb.add(t1); const t2 = new THREE.Mesh(new THREE.CylinderGeometry(.06, .07, .4, 12), walnut); t2.rotation.x = Math.PI / 2; t2.position.z = .58; tb.add(t2); const t3 = new THREE.Mesh(new THREE.CylinderGeometry(.11, .11, .08, 14), brass); t3.rotation.x = Math.PI / 2; t3.position.z = -.48; tb.add(t3); }
  }
  await step();

  // ===== 背墙：任务板 / 互联网窗 / TOKEN 表的胡桃木框 + 黄铜角片；用黄铜细杆从顶梁吊下来 =====
  const frame = (x, y, z, w, h, hang = 5.25) => {
    box(w + .3, h + .3, .1, .06, walnut, x, y, z - .07); box(w + .12, h + .12, .04, .03, walnutD, x, y, z - .03);
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(.16, .16, .03, .02, brass, x + sx * (w / 2 + .08), y + sy * (h / 2 + .08), z - .005);
    const top = y + h / 2 + .15; if (hang > top + .05) for (const s of [-1, 1]) cyl(.012, .012, hang - top, brass, x + s * w * .35, (hang + top) / 2, z - .08, 4);
  };
  frame(PIPE.x, PIPE.y, -6.92, PIPE.w, PIPE.h);
  frame(WEBWIN.x, WEBWIN.y, -6.92, WEBWIN.w, WEBWIN.h);
  { const webTex = textTex(1000, 600, (c, W, Hh) => { const g = c.createLinearGradient(0, 0, 0, Hh); g.addColorStop(0, '#123446'); g.addColorStop(1, '#0b2230'); c.fillStyle = g; c.fillRect(0, 0, W, Hh);
      c.fillStyle = '#ffd27a'; c.font = `600 52px ${SIGN}`; c.fillText('SKY POST · TRENDING', 36, 84);
      ['Douyin', 'TikTok', 'YouTube', 'RedNote'].forEach((s, i) => { c.strokeStyle = i === 0 ? '#ffd27a' : 'rgba(255,240,215,.55)'; c.lineWidth = 3; c.beginPath(); c.roundRect(36 + i * 236, 116, 216, 48, 24); c.stroke(); c.fillStyle = i === 0 ? '#ffd27a' : '#fff4e2'; c.font = `500 28px ${SIGN}`; c.textAlign = 'center'; c.fillText(s, 144 + i * 236, 150); c.textAlign = 'left'; });
      c.font = `500 32px ${SIGN}`; ['1  Milk-Cola Economics', '2  Peak-End Rule', '3  A Day of AI Staff', '4  Why Time Speeds Up'].forEach((s, i) => { c.fillStyle = '#fff6e6'; c.fillText(s, 36, 238 + i * 78); c.fillStyle = 'rgba(140,200,238,.8)'; c.beginPath(); c.roundRect(560, 214 + i * 78, 380 - i * 70, 26, 13); c.fill(); });
      c.fillStyle = '#9be08a'; c.font = `500 28px ${SIGN}`; c.fillText('FAIR WEATHER · LINK OK · ORBS ONLINE', 36, 566); });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(WEBWIN.w, WEBWIN.h), new THREE.MeshBasicMaterial({ map: webTex, color: '#e6e6e6' })); m.position.set(WEBWIN.x, WEBWIN.y, WEBWIN.z); SH.add(m);
    label('SKY POST · RESEARCH', WEBWIN.x, WEBWIN.y + 1.2, -6.86, 0, 1.7, .28, { bar: '#8cc8ee' }); }
  // TOKEN 表 → 黄铜气压表（奶白表盘 + 三段色弧 + 指针 dyn.needle）
  { const GX = 9.3, GY = 3.3;
    const gTex = textTex(256, 256, (c) => { c.fillStyle = '#fbf3e4'; c.beginPath(); c.arc(128, 140, 118, 0, TAU); c.fill(); c.strokeStyle = '#7a4e2d'; c.lineWidth = 3; c.stroke();
      for (const [col, a, b] of [['#9be08a', Math.PI, Math.PI * 1.5], ['#ffd27a', Math.PI * 1.5, Math.PI * 1.75], ['#ff8a6a', Math.PI * 1.75, Math.PI * 2]]) { c.strokeStyle = col; c.lineWidth = 18; c.beginPath(); c.arc(128, 140, 92, a, b); c.stroke(); }
      for (let i = 0; i <= 10; i++) { const a = Math.PI + i / 10 * Math.PI; c.strokeStyle = '#3e2a1c'; c.lineWidth = i % 5 ? 2 : 4; c.beginPath(); c.moveTo(128 + Math.cos(a) * 68, 140 + Math.sin(a) * 68); c.lineTo(128 + Math.cos(a) * 80, 140 + Math.sin(a) * 80); c.stroke(); }
      c.fillStyle = '#3e2a1c'; c.font = `600 15px ${SIGN}`; c.textAlign = 'center'; c.fillText('FAIR', 70, 112); c.fillText('CHANGE', 128, 64); c.fillText('STORMY', 190, 112);
      c.font = `600 24px ${SIGN}`; c.fillText('TOKEN', 128, 196); c.fillText('BAROMETER', 128, 224); });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(.95, .09, 10, 40), brass); ring.position.set(GX, GY, -6.95); SH.add(ring);
    cyl(1.02, 1.02, .1, walnut, GX, GY, -7.0, 32).rotation.x = Math.PI / 2;
    const face = new THREE.Mesh(new THREE.CircleGeometry(.86, 40), new THREE.MeshBasicMaterial({ map: gTex, color: '#e8e0d4' })); face.position.set(GX, GY, -6.92); SH.add(face);
    for (const s of [-1, 1]) cyl(.012, .012, 1.0, brass, GX + s * .5, 4.75, -7.0, 4);
    const needle = new THREE.Group(); const nd = new THREE.Mesh(new THREE.BoxGeometry(.04, .62, .02), new THREE.MeshBasicMaterial({ color: '#3e2a1c' })); nd.position.y = .3; needle.add(nd); const nc = new THREE.Mesh(new THREE.CircleGeometry(.06, 16), new THREE.MeshBasicMaterial({ color: '#c9a25a' })); nc.position.z = .012; needle.add(nc); needle.position.set(GX, GY - 12 / 256 * 1.8, -6.86); root.add(needle); dyn.needle = needle; }
  // 走马灯（背墙顶梁上的胡桃木条：dyn.ticker）
  { const tickerTex = textTex(2048, 64, (c, W, Hh) => { c.fillStyle = '#2e2117'; c.fillRect(0, 0, W, Hh); c.font = `600 34px ${SIGN}`; c.textBaseline = 'middle'; c.fillStyle = '#ffd27a'; const s = 'SKY ISLAND · FAIR WEATHER · ALL HANDS ON DECK   ·   ', w = c.measureText(s).width; for (let x = 10; x < W; x += w) c.fillText(s, x, Hh / 2 + 2); });
    tickerTex.wrapS = THREE.RepeatWrapping;
    const t = new THREE.Mesh(new THREE.PlaneGeometry(16, .4), new THREE.MeshBasicMaterial({ map: tickerTex, transparent: true })); t.position.set(2, 4.95, -6.82); root.add(t); dyn.ticker = tickerTex;
    box(16.3, .52, .08, .04, walnut, 2, 4.95, -6.88); for (const x of [-6.05, 10.05]) box(.1, .1, .03, .02, brass, x, 4.95, -6.83); }
  // SIZE 的天平 → 药剂师黄铜天平（两只铜碗，dyn.balance）
  { const bx = 9.5, bz = -.85, by = .58;
    cyl(.24, .3, .08, walnut, bx, by + .04, bz, 18); cyl(.035, .045, 1.1, brass, bx, by + .6, bz, 10); ball(.05, brass, bx, by + 1.2, bz);
    const beam = new THREE.Group(); beam.position.set(bx, by + 1.15, bz); root.add(beam);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.5, .045, .045), brass); bar.castShadow = true; beam.add(bar);
    const pans = [];
    for (const sx of [-1, 1]) { const pg = new THREE.Group(); pg.position.x = sx * .72; beam.add(pg); for (const a of [0, 2.1, 4.2]) { const str = new THREE.Mesh(new THREE.CylinderGeometry(.006, .006, .45, 4), M('#7a4e2d')); str.position.set(Math.cos(a) * .08, -.22, Math.sin(a) * .08); pg.add(str); } const bowl = new THREE.Mesh(new THREE.SphereGeometry(.18, 16, 8, 0, TAU, Math.PI / 2, Math.PI / 2), M('#c87a4a', { rough: .3, metal: .75, side: THREE.DoubleSide })); bowl.position.y = -.38; bowl.castShadow = true; pg.add(bowl); pans.push(pg); }
    dyn.balance = { beam, pans }; }
  await step();

  // ===== 太阳能盆栽（6 盆）+ 门口 / 窗边几盆 =====
  planter(-11.3, -1.6, 1, 0); planter(-11.2, 6.7, 1.1, 1); planter(11.2, 6.8, 1.05, 0); planter(11.3, 2.3, .9, 1); planter(-5.75, -6.55, .8, 0); planter(6.0, -6.45, 1.0, 1);
  // 其它大件的接地阴影：云朵沙发、单人云椅、鸽舍、吧台、渲染柜、大云、树墩、画架、日晷台
  ao(3.9, 4.85, 5.6, 1.9); ao(-5.6, 4.85, 1.7, 1.6); ao(-7.25, 7.15, 2.3, 1.1, .1); ao(-2.8, 4.5, 3.0, 1.1); ao(10.1, 4.0, 1.6, 1.3, -.5); ao(7.9, 5.1, 2.6, 2.1); ao(3.9, 6.25, 1.7, 1.7); ao(-7.25, .4, 2.2, .9, .55); ao(-4.3, 7.1, 1.3, 1.2); ao(-11.2, -6.6, 1.7, .8); ao(-8.9, 4.7, 1.8, .6, .2);
  { const t = textTex(128, 128, (c, w, h) => { const g = c.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(.55, 'rgba(0,0,0,.55)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h); });
    const parts = AO.map(([x, z, w, d, ry]) => { const g = new THREE.PlaneGeometry(w, d); g.rotateX(-Math.PI / 2); g.rotateY(ry); g.translate(x, .026, z); return g; });
    const pos = [], uv = [], idx = []; let off = 0; for (const g of parts) { pos.push(...g.attributes.position.array); uv.push(...g.attributes.uv.array); for (const i of g.index.array) idx.push(i + off); off += g.attributes.position.count; g.dispose(); }
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); G.setIndex(idx);
    const m = new THREE.Mesh(G, new THREE.MeshBasicMaterial({ map: t, color: '#3a2410', transparent: true, opacity: .32, depthWrite: false })); m.renderOrder = 1; m.castShadow = m.receiveShadow = false; root.add(m); }
  return { dyn, stations: STATIONS, labels: LB, anim, cloudM, planter };
}
