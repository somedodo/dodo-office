// scenes/space-furniture.js — 太空场景自己的整套家具和道具（不再用 office3d 的桌子沙发）。位置沿用 STATIONS / KB / ROUTE，保证角色、键盘、走位不穿模。
//   桌子 → 控制台工作站（斜面面板、扶手、魔术贴、线缆）   椅子 → 脚踩限位环   沙发 / 扶手椅 → 零重力休息舱 + 睡袋
//   绿植 → 水培舱（在 space.js）   INBOX → 货物舱格   发布台 → 通讯台   Bully 的懒人沙发 → 系在舱壁上的睡袋   茶水间 → Galley
//   （老板室 / 指挥舱 2026-10-25 拆掉了，左后角给参谋席）   背墙屏幕框 → 带螺栓的舱载屏框   油表 → TOKEN RESERVE 表
// 返回 { dyn, stations }：dyn 的每一项都是 main.js 每帧要动的东西（契约见 scenes/README.md「dyn 契约」）。
import * as THREE from 'three';
import { buildCouncilDeck, SPACE_DECK } from './council-deck.js';
import { STATIONS, HOLO_AT, PIPE, WEBWIN, ADVISORS, COUNCIL, councilAt, CREW_SHIFT, crewX, crewZ, shiftNew, textTex, hash } from './kit.js';

const TAU = Math.PI * 2, V = (x, y, z) => new THREE.Vector3(x, y, z);

// 标签图集：所有英文标牌画在一张 2048×2048 图上（每格 512×128），一种材质 → 合批后 1 次 draw call
function labelAtlas() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 2048; const c = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const mat = new THREE.MeshBasicMaterial({ map: tex, color: '#c9d3e0' });
  let n = 0;
  const add = (text, w, h, { bg = '#e6ebf0', fg = '#232a36', bar = '#6fe3ff' } = {}) => {
    const i = n++, cx = (i % 4) * 512, cy = Math.floor(i / 4) * 128, asp = w / h;
    c.save(); c.translate(cx, cy); c.beginPath(); c.rect(0, 0, 512, 128); c.clip();
    c.fillStyle = bg; c.fillRect(0, 0, 512, 128);
    if (bar) { c.fillStyle = bar; c.fillRect(0, 0, 18, 128); }
    c.strokeStyle = 'rgba(30,40,55,.35)'; c.lineWidth = 4; c.strokeRect(2, 2, 508, 124);
    c.scale(4 / asp, 1);   // 牌子不是 4:1 时先反向拉伸，贴上去刚好不变形
    const W = 512 * asp / 4; c.fillStyle = fg; let px = 70; c.font = `700 ${px}px "Avenir Next Condensed","Avenir Next",sans-serif`;
    while (c.measureText(text).width > W * .84 - (bar ? 24 : 0) && px > 16) { px -= 3; c.font = `700 ${px}px "Avenir Next Condensed","Avenir Next",sans-serif`; }
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, W / 2 + (bar ? 10 : 0), 68);
    c.restore(); tex.needsUpdate = true;
    const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, (cx + uv.getX(k) * 512) / 2048, 1 - (cy + (1 - uv.getY(k)) * 128) / 2048);
    const m = new THREE.Mesh(g, mat); m.castShadow = false; return m;
  };
  return { add, mat, tex };
}
// 控制台面板贴图：按钮、指示灯、小读数（所有控制台共用一张）
function fasciaTex() {
  return textTex(512, 160, (c, w, h) => {
    c.fillStyle = '#2b3442'; c.fillRect(0, 0, w, h); c.fillStyle = '#3a4556'; c.fillRect(6, 6, w - 12, h - 12);
    const col = ['#6fe3ff', '#7dffb0', '#ffc93c', '#ff8a2a', '#e6ebf0'];
    for (let i = 0; i < 18; i++) { const x = 24 + (i % 9) * 30, y = 30 + Math.floor(i / 9) * 34; c.fillStyle = '#1b222c'; c.fillRect(x - 2, y - 2, 22, 22); c.fillStyle = col[(i * 7) % 5]; c.globalAlpha = .35 + hash(i) * .65; c.fillRect(x, y, 18, 18); c.globalAlpha = 1; }
    c.fillStyle = '#06101e'; c.fillRect(310, 22, 180, 70); c.fillStyle = '#6fe3ff'; c.font = '700 22px Menlo,monospace'; c.fillText('SYS OK', 324, 50); c.fillStyle = '#7dffb0'; c.fillText('PWR 98%', 324, 80);
    c.fillStyle = '#ffc93c'; for (let x = 0; x < w; x += 40) { c.beginPath(); c.moveTo(x, h - 22); c.lineTo(x + 20, h - 22); c.lineTo(x + 32, h - 8); c.lineTo(x + 12, h - 8); c.fill(); }
  });
}

export async function buildSpaceFurniture(root, SH, H) {
  const { M, box, cyl, put, basic, step } = H;
  const LB = labelAtlas(), fasc = fasciaTex(), fasciaM = M('#ffffff', { map: fasc, rough: .55 });
  const topM = M('#dfe5ec', { rough: .5 }), baseM = M('#4a5566', { rough: .6 }), railM = M('#7f95b0', { rough: .35, metal: .5 }), velcro = M('#2e3440', { rough: .95 }), ringM = M('#ffc93c', { rough: .45 }), metal = M('#9aa6b4', { rough: .35, metal: .55 });
  const dyn = {};
  const grp = (x, z, ry = 0, y = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; SH.add(g); return g; };
  const label = (text, x, y, z, ry, w, h, o, parent = SH, rx = 0) => { const m = LB.add(text, w, h, o); m.position.set(x, y, z); m.rotation.set(rx, ry, 0); parent.add(m); return m; };
  const tube = (pts, r, mat, parent = SH) => { const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, r, 6), mat); parent.add(m); return m; };

  // ---------- 控制台工作站：底座 + 台面 + 朝镜头的斜面板（按钮 / 指示灯）+ 前沿扶手 + 魔术贴 + 线缆 ----------
  function consoleWS(x, z, w, d, h, ry, { lab = null, labCol = '#6fe3ff', dark = false } = {}) {
    const g = grp(x, z, ry);
    const top = box(w, .08, d, .035, topM, 0, h - .04, 0, g);
    box(w * .78, h - .1, d * .55, .06, baseM, 0, (h - .1) / 2, -d * .12, g);
    const fa = box(w * .92, h * .62, .07, .03, fasciaM, 0, h * .5, d * .38, g); fa.rotation.x = -.38;
    box(w * .96, .06, .06, .02, railM, 0, h - .12, d / 2 + .1, g);
    for (const s of [-1, 1]) box(.06, .06, .14, .02, railM, s * w * .44, h - .12, d / 2 + .04, g);
    box(.24, .012, .16, .005, velcro, w * .36, h + .006, -d * .25, g);
    const cab = tube([V(-w * .3, h - .3, -d * .3), V(-w * .34, .4, -d * .5), V(-w * .3, .02, -d * .7)], .025, M('#c9d1da', { rough: .7 }), g); cab.castShadow = false;
    if (lab) label(lab, 0, h * .5, d * .38 + .045, 0, Math.min(1.2, w * .5), .2, { bg: '#1b2433', fg: '#cfe6ff', bar: labCol }, g, -.38);   // 标签贴在斜面板上（不悬空）
    return g;
  }
  // 脚踩限位环（零重力下人不坐椅子，脚勾在地上的环里）
  const footRing = (x, z, ry = 0) => { const g = grp(x, z, ry); for (const s of [-1, 1]) { const r = new THREE.Mesh(new THREE.TorusGeometry(.16, .032, 6, 18, Math.PI), ringM); r.position.set(s * .2, .02, 0); r.rotation.set(0, Math.PI / 2, 0); r.castShadow = true; g.add(r); } box(.7, .02, .3, .01, velcro, 0, .01, 0, g); };
  // 屏幕支架：从甲板竖起来一根细桅杆托住屏幕（太空里屏幕是实物，不漂）
  const mast = (k) => { const [x, y, z, w, hh] = HOLO_AT[k]; const top = y - hh / 2 - .02; cyl(.035, .045, top, metal, x, top / 2, z, 8); cyl(.16, .2, .05, baseM, x, .025, z, 14); box(Math.min(.6, w * .3), .05, .08, .02, metal, x, top, z); };

  // ===== 工位 =====
  consoleWS(-1.6, 6.4, 2.8, 1.1, .62, 0, { lab: 'DISPATCH · FLIGHT DIRECTOR', labCol: '#ff8a2a' });
  box(.5, .03, .36, .02, M('#2a3038'), -.62, .65, 6.5); box(.46, .01, .3, .005, basic('#6fe3ff'), -.62, .667, 6.5);   // 平板（Dodo 的派活单）
  consoleWS(crewX('mireya', -7.4), crewZ('mireya', 1.5), 2.0, .95, .58, 0, { lab: 'CDR · CREW', labCol: '#9fd0ff' });
  consoleWS(crewX('cici', -3.75), crewZ('cici', 1.98), 1.3, .8, .5, -.35, { lab: 'ORBIT · FDO', labCol: '#ff8a3a' });
  consoleWS(crewX('diandian', .5), crewZ('diandian', 1.6), 2.3, 1.0, .6, 0, { lab: 'CAPCOM · A/G', labCol: '#7dffb0' });
  consoleWS(crewX('eva', 4.6), crewZ('eva', 1.6), 2.6, 1.0, .58, 0, { lab: 'GNC · GUIDANCE', labCol: '#6fe3ff' });
  consoleWS(9.7, -3.9, 2.2, 1.0, .62, 0, { lab: 'RANGE SAFETY · RULES', labCol: '#ff9a8a' });
  consoleWS(10.0, -.9, 1.8, 1.0, .58, 0, { lab: 'PLANETARY · SPACE WX', labCol: '#ffd36a' });
  // 二楼参谋席：上层舱段（白色舱板挑台 + 玻璃栏板 + 金属扶手 + 舱梯），挑台下面是储物格 / CTB 布袋 / 水培管（scenes/council-deck.js）
  { const D = await buildCouncilDeck({ box, cyl, put, M, B: basic, textTex, parent: SH, root, step, tag: (text, x, y, z, ry, w, h, col) => label(text, x, y, z, ry, w, h, { bg: '#1e2a40', fg: '#cfe6ff', bar: col }) }, SPACE_DECK); Object.assign(dyn, D.dyn); }
  for (const [k, s] of Object.entries(STATIONS)) if (s.y === 0) footRing(s.x, s.z, s.ry);
  for (const k of ['dodo', 'mireya', 'cici', 'diandian', 'eva', 'grey', 'size', 'xiaoshan']) mast(k);   // 参谋的屏挂在二楼背墙上（council-deck.js）
  await step();

  const _nmireya = [SH, root].map(p => p.children.length);   // 搭完整体平移到新站位（CREW_SHIFT）
  // Mireya：分镜板（魔术贴板挂在一根立杆上，系着绳）
  { const g = grp(-9.25, .9, .55); box(2.0, 1.45, .06, .05, M('#e6ebf0', { rough: .8 }), 0, 1.6, 0, g);
    const sb = textTex(512, 360, (c) => { c.fillStyle = '#0a1426'; c.fillRect(0, 0, 512, 360); c.fillStyle = '#6fe3ff'; c.font = '700 34px Menlo,monospace'; c.fillText('EVA-3 · TIMELINE', 20, 44); ['EGRESS', 'TRANSLATE', 'WORKSITE', 'RETURN', 'INGRESS'].forEach((t, i) => { const y = 74 + i * 54, x0 = 150 + i * 52, w = 90 + (i * 37) % 60; c.fillStyle = '#cfe6ff'; c.font = '600 20px Menlo,monospace'; c.fillText(t, 20, y + 26); c.fillStyle = 'rgba(111,227,255,.18)'; c.fillRect(150, y + 6, 340, 32); c.fillStyle = i === 2 ? '#ffc93c' : '#6fe3ff'; c.fillRect(x0, y + 10, w, 24); }); c.fillStyle = '#ff8a2a'; c.fillRect(300, 64, 3, 276); c.fillStyle = '#ffc93c'; c.font = '700 20px Menlo,monospace'; c.fillText('PET 02:14', 310, 340); });
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(1.88, 1.32), new THREE.MeshBasicMaterial({ map: sb, color: '#c8d4e2' })); pl.position.set(0, 1.6, .035); g.add(pl);
    cyl(.035, .035, 2.4, metal, 0, 1.2, -.05, 8, g); box(.5, .04, .5, .02, baseM, 0, .02, -.05, g);
    for (const s of [-1, 1]) tube([V(s * .95, 2.3, 0), V(s * .7, 2.55, -.05), V(0, 2.42, -.05)], .01, M('#c8d0da'), g); }
  [SH, root].forEach((p, i) => shiftNew(p, _nmireya[i], ...CREW_SHIFT.mireya));
  const _ncici = [SH, root].map(p => p.children.length);   // 搭完整体平移到新站位（CREW_SHIFT）
  // Cici：数位板装在一条折臂上（代替画架）+ 系着绳的笔筒
  { const g = grp(-2.2, .5, -.45); cyl(.05, .06, 1.2, metal, 0, .6, -.3, 8, g); const arm = box(.9, .06, .08, .03, metal, .3, 1.2, -.3, g); arm.rotation.z = .25;
    const draw = textTex(360, 300, (c, w, h) => { c.fillStyle = '#0a1426'; c.fillRect(0, 0, w, h); c.lineCap = 'round'; c.fillStyle = '#3f7fd8'; c.beginPath(); c.arc(170, 165, 30, 0, TAU); c.fill(); c.strokeStyle = '#6fe3ff'; c.lineWidth = 4; c.beginPath(); c.arc(170, 165, 48, 0, TAU); c.stroke(); c.strokeStyle = '#ff8a2a'; c.setLineDash([10, 8]); c.beginPath(); c.ellipse(130, 165, 88, 70, 0, 0, TAU); c.stroke(); c.setLineDash([]); c.strokeStyle = '#e6f6ff'; c.beginPath(); c.arc(170, 165, 128, 0, TAU); c.stroke(); c.fillStyle = '#6fe3ff'; c.font = '700 22px Menlo,monospace'; c.fillText('TRANSFER.ORB', 12, 28); c.fillStyle = '#ffc93c'; c.font = '600 18px Menlo,monospace'; c.fillText('Δv 2.40 + 1.46', 12, 286); });
    box(1.36, 1.0, .06, .05, M('#2a3038'), 0, 1.45, .05, g); const scr = new THREE.Mesh(new THREE.PlaneGeometry(1.24, .9), new THREE.MeshBasicMaterial({ map: draw })); scr.position.set(0, 1.45, .085); g.add(scr);
    cyl(.2, .17, .32, M('#3a4556'), -2.15, .16, 2.35, 14); for (let i = 0; i < 5; i++) { const p = cyl(.03, .03, .4, ['#ff9ad6', '#ffc93c', '#7dffb0', '#7fb8ff', '#ff8a2a'][i], -2.15 + (i - 2) * .06, .45, 2.35, 6); p.rotation.z = (i - 2) * .12; }
    tube([V(-2.15, .3, 2.55), V(-2.0, .2, 2.9), V(-1.9, .02, 3.0)], .01, M('#c8d0da')); }
  [SH, root].forEach((p, i) => shiftNew(p, _ncici[i], ...CREW_SHIFT.cici));
  const _ndiandian = [SH, root].map(p => p.children.length);   // 搭完整体平移到新站位（CREW_SHIFT）
  // Dot：调音台换成航天风的混音面板 + 声学监听箱
  { const g = grp(1.22, 1.86, 0); box(.86, .14, .42, .05, M('#2a3038'), 0, .67, 0, g).rotation.x = -.18;
    for (let i = 0; i < 4; i++) { box(.05, .02, .26, .01, M('#5a6474'), -.3 + i * .2, .76, .02, g); box(.1, .06, .08, .02, ['#ff8a2a', '#ffc93c', '#6fe3ff', '#7dffb0'][i], -.3 + i * .2, .78, -.06 + ((i * 37) % 5) * .03, g); }
    box(.42, .7, .4, .06, M('#e6ebf0', { rough: .7 }), -2.27, .35, -.46); cyl(.13, .13, .05, metal, -2.27, .45, -.25, 14).rotation.x = Math.PI / 2; }
  [SH, root].forEach((p, i) => shiftNew(p, _ndiandian[i], ...CREW_SHIFT.diandian));
  await step();

  // Hilly：通讯台（代替发布台）：碟形天线模型 + 一墙通讯监视器 + 红色 PTT 按钮
  consoleWS(-8.4, 5.0, 2.2, 1.0, .5, 0, { lab: 'MISSION LOG · PUBLISH', labCol: '#ff9ad6' });
  { const g = grp(-8.9, 4.7, .2); box(1.55, 1.15, .1, .05, M('#3a4556'), 0, 1.18, 0, g);
    for (let i = 0; i < 6; i++) { const ph = textTex(64, 112, (c, w, h) => { c.fillStyle = '#06101e'; c.fillRect(0, 0, w, h); c.strokeStyle = i % 2 ? '#7dffb0' : '#6fe3ff'; c.lineWidth = 3; c.beginPath(); for (let k = 0; k <= 12; k++) { const x = 6 + k * 4.4, y = 52 + Math.sin(k * (.7 + i * .2) + i) * 16; k ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke(); c.fillStyle = '#ffc93c'; c.font = '700 13px Menlo,monospace'; c.fillText('LOG ' + (i + 1), 8, 96); });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(.4, .44), new THREE.MeshBasicMaterial({ map: ph, color: '#c8d4e2' })); m.position.set(-.48 + (i % 3) * .48, 1.4 - Math.floor(i / 3) * .5, .06); g.add(m); }
    for (const s of [-1, 1]) cyl(.03, .03, .62, metal, s * .6, .31, -.02, 6, g);
    const dish = new THREE.Mesh(new THREE.SphereGeometry(.26, 16, 8, 0, TAU, 0, Math.PI / 2.6), M('#e6ebf0', { rough: .4, side: THREE.DoubleSide })); dish.rotation.x = -1.0; dish.position.set(.85, 1.95, 0); g.add(dish); cyl(.02, .02, .3, metal, .85, 1.85, 0, 6, g); }
  cyl(.13, .15, .08, M('#ff3a3a'), -7.6, .54, 5.2, 16);
  // 门口收件台 → 货物舱格（2×3 格子，橙白束带，CTB 布袋塞在里面）
  { const g = grp(-7.25, 7.15, .1); box(1.9, 1.05, .72, .06, M('#d6dde6', { rough: .7 }), 0, .53, 0, g);
    for (let i = 0; i < 6; i++) { const x = -.62 + (i % 3) * .62, y = .3 + Math.floor(i / 3) * .46; box(.54, .38, .04, .03, M('#2b3442'), x, y, .36, g); box(.46, .3, .12, .08, M('#e8e2d2', { rough: .95 }), x, y, .32, g); box(.06, .38, .05, .01, i % 2 ? ringM : M('#ff8a2a'), x, y, .4, g); }
    label('CARGO · INBOX', 0, 1.2, .2, 0, 1.0, .26, { bar: '#ff8a2a' }, g); }
  await step();

  // ===== 茶水间 → Galley：食物加热器、饮水机（软管）、魔术贴食品架 =====
  { const g = grp(-2.4, 5.4, 0);
    box(2.6, .9, .8, .06, M('#d6dde6', { rough: .6 }), -.4, .45, -.9, g); box(2.7, .08, .9, .03, M('#8a96a6', { rough: .5 }), -.4, .94, -.9, g);
    box(.62, .42, .46, .06, M('#9aa6b4', { rough: .4, metal: .4 }), -1.15, 1.2, -.95, g); box(.4, .24, .02, .02, basic('#ffb870'), -1.15, 1.2, -.71, g);   // 食物加热器
    box(.34, .6, .3, .06, M('#e6ebf0'), .25, 1.28, -1.0, g); tube([V(.25, 1.3, -.83), V(.45, 1.1, -.6), V(.32, 1.0, -.48)], .02, M('#6fe3ff', { rough: .4 }), g);   // 饮水机
    for (let i = 0; i < 6; i++) box(.16, .22, .04, .02, ['#ffc93c', '#ff8a2a', '#7dffb0', '#e6ebf0', '#ff9ad6', '#7fb8ff'][i], .7 + (i % 3) * .2, 1.12 + Math.floor(i / 3) * .28, -.82, g);   // 魔术贴上的食品包
    box(.7, .62, .04, .02, velcro, .9, 1.25, -.86, g);
    box(.9, 1.9, .8, .12, M('#e6ebf0', { rough: .6 }), 1.35, .95, -.9, g); box(.04, .5, .04, .02, metal, 1.0, 1.2, -.48, g);   // 冷藏柜
    label('GALLEY', -.4, .7, -.49, 0, .9, .22, { bg: '#1b2433', fg: '#cfe6ff', bar: '#7dffb0' }, g); }
  await step();

  // ===== 乘员休息区（原客厅）：三个零重力休息舱 + 睡袋（人在里面飘）、一个单人舱（Mireya）、Cici 的限位垫、Eva 的充电对接口 =====
  const podShell = M('#e6ebf0', { rough: .7 }), podPad = M('#56657a', { rough: .9 });
  const bagCols = ['#3f7fd8', '#ff8a2a', '#2aa898', '#c86a9a'];
  const pod = (x, z, i, ry = 0) => { const g = grp(x, z, ry);
    box(1.35, 1.05, .14, .1, podShell, 0, .55, -.62, g);   // 后壁（矮，走位要从上面「飘」过去）
    for (const s of [-1, 1]) box(.12, .9, .9, .06, podShell, s * .66, .48, -.2, g);   // 两侧挡板
    box(1.2, .12, .9, .05, podPad, 0, .1, -.2, g);   // 底垫
    const bag = box(.98, .62, .66, .3, M(bagCols[i % 4], { rough: .95 }), 0, .36, -.06, g);   // 睡袋（人坐在里面，腿被盖住）
    for (const dz of [-.1, .2]) box(1.0, .05, .05, .02, velcro, 0, .6, dz, g);
    box(.5, .05, .05, .02, basic('#ffd9a8'), 0, 1.03, -.56, g).castShadow = false;   // 阅读灯条
    return g; };
  pod(2.45, 4.95, 0); pod(3.9, 4.95, 1); pod(5.35, 4.95, 2); pod(-5.6, 5.0, 3);
  label('CREW REST', 3.9, .42, 4.08, 0, 1.4, .3, { bar: '#ffd9a8' }, SH, -.3);
  // 小餐盘（代替茶几）：一根立柱托着的魔术贴托盘
  { cyl(.05, .06, .38, metal, 3.9, .19, 6.25, 8); box(1.6, .05, .62, .03, M('#c9d1da'), 3.9, .4, 6.25); for (let i = 0; i < 3; i++) box(.18, .1, .12, .03, ['#ffc93c', '#7dffb0', '#ff8a2a'][i], 3.4 + i * .3, .46, 6.25); box(.4, .03, .26, .02, M('#2a3038'), 4.35, .44, 6.2); }
  // Cici 的限位垫（代替小圆墩）
  { cyl(.52, .55, .1, M('#56657a', { rough: .9 }), -4.3, .05, 7.1, 22); for (let i = 0; i < 2; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(.14, .03, 6, 16, Math.PI), ringM); r.position.set(-4.48 + i * .36, .1, 7.1); r.rotation.y = Math.PI / 2; SH.add(r); } }
  // Eva 的充电对接口（发光圈，充电时 main.js 让它呼吸）
  { cyl(.78, .82, .08, M('#3a4556'), 7.0, .04, 7.0, 26); cyl(.08, .1, 1.1, metal, 7.0, .55, 7.65, 8); box(.3, .2, .12, .04, M('#2a3038'), 7.0, 1.1, 7.6);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(.62, .035, 8, 40), new THREE.MeshBasicMaterial({ color: '#6fe3ff', transparent: true, opacity: .9 })); ring.rotation.x = -Math.PI / 2; ring.position.set(7.0, .09, 7.0); root.add(ring); dyn.evaPad = ring;
    label('CHARGE PORT', 7.0, .02, 7.95, 0, .95, .22, { bar: '#6fe3ff' }, SH, -Math.PI / 2.4); }
  // 悬浮牌 CREW REST（原 LOUNGE 牌：main.js 只在全景 / 客厅近景时显示）
  { const lt = textTex(1024, 256, (c, W, H) => { c.fillStyle = 'rgba(6,14,30,.9)'; c.beginPath(); c.roundRect(6, 6, W - 12, H - 12, 40); c.fill(); c.strokeStyle = '#6fe3ff'; c.lineWidth = 8; c.stroke(); c.fillStyle = '#9aa6b4'; for (const [x, y] of [[40, 40], [W - 40, 40], [40, H - 40], [W - 40, H - 40]]) { c.beginPath(); c.arc(x, y, 10, 0, TAU); c.fill(); } c.font = '700 120px Menlo,monospace'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#cfefff'; c.fillText('CREW REST', W / 2, H / 2 + 6); });
    const ls = new THREE.Mesh(new THREE.PlaneGeometry(2.2, .55), new THREE.MeshBasicMaterial({ map: lt, transparent: true })); ls.position.set(3.9, 3.75, 4.62); ls.rotation.x = -.25; root.add(ls); dyn.loungeSign = ls; }
  await step();

  // ===== Bully：系在舱壁 / 机柜上的大睡袋（代替懒人沙发）+ 航电机柜（指示灯 18 颗 = dyn.leds）=====
  { const g = grp(8.0, 5.0);
    const bag = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), M('#ff7a3a', { rough: .95 })); bag.scale.set(1.45, .55, 1.15); bag.position.set(-.1, .42, .1); bag.castShadow = bag.receiveShadow = true; g.add(bag);
    for (const dx of [-.6, .1, .8]) { const s = new THREE.Mesh(new THREE.TorusGeometry(1.0, .04, 6, 28), velcro); s.scale.set(1.45, 1.15, .6); s.rotation.x = Math.PI / 2; s.position.set(-.1 + dx * .05, .42 + dx * .02, .1); s.visible = dx === .1; g.add(s); }
    tube([V(.9, .7, -.5), V(1.6, 1.4, -.9), V(2.0, 1.8, -1.0)], .025, ringM, g); tube([V(-1.2, .5, .6), V(-1.5, .2, .9), V(-1.6, .02, 1.0)], .025, ringM, g);   // 系绳：一头扣在机柜，一头扣在甲板锚点
    cyl(.1, .12, .06, metal, -1.6, .03, 1.0, 10, g);
    const rk = new THREE.Group(); rk.position.set(2.1, 0, -1.0); rk.rotation.y = -.5; g.add(rk);
    box(1.1, 2.4, .9, .08, M('#d6dde6', { rough: .6 }), 0, 1.2, 0, rk); box(.96, 2.2, .04, .03, M('#2b3442'), 0, 1.2, .46, rk);
    const leds = new THREE.InstancedMesh(new THREE.SphereGeometry(.035, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffffff' }), 18);
    SH.updateMatrixWorld(true); const mm = new THREE.Matrix4(); let n = 0;
    for (let i = 0; i < 6; i++) { box(.86, .26, .04, .02, M('#3a4556'), 0, .45 + i * .32, .48, rk); for (let k = 0; k < 3; k++) { const wp = rk.localToWorld(V(.22 + k * .1, .45 + i * .32, .51)); leds.setMatrixAt(n, mm.makeTranslation(wp.x, wp.y, wp.z)); leds.setColorAt(n++, new THREE.Color('#3aff8a')); } }
    root.add(leds); dyn.leds = leds;
    label('GROUND STN · AVIONICS', 0, 2.55, .47, 0, .95, .22, { bar: '#b48cff' }, rk);
    label('NIGHT PASS · SLEEP STATION', 1.0, 1.75, -1.62, 0, 1.6, .3, { bar: '#b48cff' }, g); box(.08, 1.6, .08, .02, metal, 1.0, .8, -1.66, g); }
  await step();

  await step();

  // ===== 背墙：流水线大屏 / 互联网窗 / TOKEN 表的舱载屏框（螺栓 + 接口）=====
  const bezel = (x, y, z, w, h) => { box(w + .36, h + .36, .16, .1, M('#3a4556', { rough: .5, metal: .3 }), x, y, z - .08); for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const b = new THREE.Mesh(new THREE.SphereGeometry(.05, 8, 6), metal); b.position.set(x + sx * (w / 2 + .1), y + sy * (h / 2 + .1), z + .01); SH.add(b); } box(.6, .1, .1, .03, metal, x, y - h / 2 - .2, z - .02); box(.6, .1, .1, .03, metal, x, y + h / 2 + .2, z - .02); };
  bezel(PIPE.x, PIPE.y, -6.92, PIPE.w, PIPE.h);
  bezel(WEBWIN.x, WEBWIN.y, -6.92, WEBWIN.w, WEBWIN.h);
  { const webTex = textTex(1000, 600, (c, W, H) => { c.fillStyle = '#06101e'; c.fillRect(0, 0, W, H); c.strokeStyle = 'rgba(111,227,255,.12)'; for (let x = 0; x < W; x += 40) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke(); } for (let y = 0; y < H; y += 40) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
      c.fillStyle = '#6fe3ff'; c.font = '700 54px Menlo,monospace'; c.fillText('DEEP SPACE NETWORK', 36, 84);
      ['Goldstone', 'Madrid', 'Canberra'].forEach((s, i) => { c.strokeStyle = i === 0 ? '#ffc93c' : '#6fe3ff'; c.lineWidth = 3; c.strokeRect(36 + i * 236, 116, 216, 48); c.fillStyle = i === 0 ? '#ffc93c' : '#cfefff'; c.font = '700 28px Menlo,monospace'; c.fillText(s, 52 + i * 236, 150); });
      c.font = '600 32px Menlo,monospace'; ['Voyager 1   160 bps', 'JWST        L2 · ok', 'Juno        Jupiter', 'New Horizons  KBO'].forEach((s, i) => { c.fillStyle = '#eaf6ff'; c.fillText(s, 36, 238 + i * 78); c.fillStyle = 'rgba(111,227,255,.7)'; c.fillRect(560, 214 + i * 78, 380 - i * 70, 26); });
      c.fillStyle = '#7dffb0'; c.font = '700 28px Menlo,monospace'; c.fillText('CARRIER LOCK · PROBES: ONLINE', 36, 566); });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(WEBWIN.w, WEBWIN.h), new THREE.MeshBasicMaterial({ map: webTex, color: '#b8c6d8' })); m.position.set(WEBWIN.x, WEBWIN.y, WEBWIN.z); SH.add(m);
    label('DSN · DEEP-SPACE PROBES', WEBWIN.x, WEBWIN.y + 1.2, -6.86, 0, 1.7, .3, { bg: '#1e2a40', fg: '#cfe6ff', bar: '#6fe3ff' }); }
  // TOKEN RESERVE 表（代替油表）：圆形舱载表盘 + 指针（dyn.needle）
  { const GX = 9.3, GY = 3.3;
    const gTex = textTex(256, 256, (c) => { c.fillStyle = '#06101e'; c.beginPath(); c.arc(128, 140, 118, 0, TAU); c.fill(); c.strokeStyle = '#6fe3ff'; c.lineWidth = 3; c.stroke();
      for (const [col, a, b] of [['#7dffb0', Math.PI, Math.PI * 1.5], ['#ffc93c', Math.PI * 1.5, Math.PI * 1.75], ['#ff5a5a', Math.PI * 1.75, Math.PI * 2]]) { c.strokeStyle = col; c.lineWidth = 20; c.beginPath(); c.arc(128, 140, 92, a, b); c.stroke(); }
      for (let i = 0; i <= 10; i++) { const a = Math.PI + i / 10 * Math.PI; c.strokeStyle = '#cfefff'; c.lineWidth = i % 5 ? 2 : 4; c.beginPath(); c.moveTo(128 + Math.cos(a) * 70, 140 + Math.sin(a) * 70); c.lineTo(128 + Math.cos(a) * 80, 140 + Math.sin(a) * 80); c.stroke(); }
      c.fillStyle = '#cfefff'; c.font = '700 26px Menlo,monospace'; c.textAlign = 'center'; c.fillText('TOKEN', 128, 196); c.fillText('RESERVE', 128, 224); });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(.95, .1, 8, 40), M('#9aa6b4', { rough: .35, metal: .55 })); ring.position.set(GX, GY, -6.95); SH.add(ring);
    cyl(1.0, 1.0, .1, M('#3a4556'), GX, GY, -7.0, 32).rotation.x = Math.PI / 2;
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, b = new THREE.Mesh(new THREE.SphereGeometry(.045, 6, 5), metal); b.position.set(GX + Math.cos(a) * .95, GY + Math.sin(a) * .95, -6.86); SH.add(b); }
    const face = new THREE.Mesh(new THREE.CircleGeometry(.86, 40), new THREE.MeshBasicMaterial({ map: gTex, color: '#c8d4e2' })); face.position.set(GX, GY, -6.92); SH.add(face);
    const needle = new THREE.Group(); const nd = new THREE.Mesh(new THREE.BoxGeometry(.05, .62, .02), new THREE.MeshBasicMaterial({ color: '#ffc93c' })); nd.position.y = .3; needle.add(nd); needle.position.set(GX, GY - 12 / 256 * 1.8, -6.86); root.add(needle); dyn.needle = needle; }
  // 走马灯（背墙顶的 LED 条：dyn.ticker）
  { const tickerTex = textTex(2048, 64, (c, W, H) => { c.fillStyle = '#06101e'; c.fillRect(0, 0, W, H); c.font = '600 36px Menlo,monospace'; c.textBaseline = 'middle'; c.fillStyle = '#6fe3ff'; const s = 'ORBITAL WATCH · ALL SYSTEMS NOMINAL   ·   ', w = c.measureText(s).width; for (let x = 10; x < W; x += w) c.fillText(s, x, H / 2 + 2); });
    tickerTex.wrapS = THREE.RepeatWrapping;
    const t = new THREE.Mesh(new THREE.PlaneGeometry(16, .4), new THREE.MeshBasicMaterial({ map: tickerTex, transparent: true })); t.position.set(2, 4.95, -6.82); root.add(t); dyn.ticker = tickerTex;
    box(16.3, .5, .08, .04, M('#1b222c'), 2, 4.95, -6.88); }
  // SIZE 的天平 → 惯性质量天平（铬臂 + 两个小罐，dyn.balance）
  { const bx = 9.3, bz = -.85, by = .58;   // 太空团队：挪到 Noor 左手边、横梁转成前后向（原来左右向的横梁正好横在坐这个工位的人脸前）
    cyl(.28, .34, .1, metal, bx, by + .05, bz, 18); cyl(.05, .05, 1.1, metal, bx, by + .6, bz, 10);
    const beam = new THREE.Group(); beam.position.set(bx, by + 1.15, bz); root.add(beam); beam.rotation.order = 'YXZ'; beam.rotation.y = Math.PI / 2;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.5, .06, .06), M('#c8d0da', { rough: .25, metal: .8 })); beam.add(bar);
    const pans = [];
    for (const sx of [-1, 1]) { const pg = new THREE.Group(); pg.position.x = sx * .72; beam.add(pg); const str = new THREE.Mesh(new THREE.CylinderGeometry(.012, .012, .45, 4), M('#2a3038')); str.position.y = -.22; pg.add(str); const can = new THREE.Mesh(new THREE.CylinderGeometry(.16, .16, .26, 14), M(sx < 0 ? '#ffc93c' : '#e6ebf0', { rough: .4, metal: .3 })); can.position.y = -.55; can.castShadow = true; pg.add(can); pans.push(pg); }
    dyn.balance = { beam, pans }; }
  // 头盔挂在几个工位旁边（太空的小点缀）
  { const helmet = (x, y, z, ry) => { const g = grp(x, z, ry, y); const sh = new THREE.Mesh(new THREE.SphereGeometry(.24, 18, 12), M('#f2f5f8', { rough: .4 })); g.add(sh); const vis = new THREE.Mesh(new THREE.SphereGeometry(.2, 16, 10, -.9, 1.8, .7, 1.3), M('#c8962e', { rough: .15, metal: .9 })); vis.position.z = .07; g.add(vis); const nk = new THREE.Mesh(new THREE.CylinderGeometry(.2, .22, .08, 16), metal); nk.position.y = -.24; g.add(nk); return g; };
    helmet(-.1, .95, 6.85, .5); helmet(-4.75, .82, 1.25, .3); helmet(3.55, .82, 1.25, -.3); helmet(11.05, .98, -3.6, -.6); }
  return { dyn, stations: STATIONS, labels: LB };
}
