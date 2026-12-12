// scenes/genelab-furniture.js — 基因团队「Genome Lab」自己的整套家具和道具（美术设定 scenes/genome-artbible.md）。位置沿用 STATIONS / KB / ROUTE，保证角色、键盘、走位不穿模。
//   桌子 → 白色环氧树脂实验台（不锈钢台架 + 浅灰柜 + 两端低矮的小仪器）   椅子 → 实验室圆凳（脚踏圈）   沙发 / 扶手椅 → 鼠尾草绿布艺沙发 / 单人椅 / 圆墩
//   INBOX → 样品接收台（干冰运输箱）   发布台 → Lucía 的台阶式实验台（PCR 仪、离心机、试管架）+ 旁边一台 II 级生物安全柜
//   Bully 的懒人沙发 → Node Zero 的大懒人沙发 + 两台计算集群机柜   茶水间 → 休息区咖啡台（冰箱贴着 FOOD ONLY · NO SAMPLES）
//   背墙：任务板 / DATABASE PORT 的白框、TOKEN 表 = 实验室压力表、滚动状态灯条、测序仪排（三台落地测序仪）、-80 冰箱排、密码子轮盘海报
// 返回 { dyn, stations, labels, anim }：dyn 是 main.js 每帧要动的东西（契约见 scenes/README.md），anim 是 genelab.js 每帧要动的小东西。
import * as THREE from 'three';
import { buildCouncilDeck, GEN_DECK } from './council-deck.js';
import { STATIONS, HOLO_AT, PIPE, WEBWIN, CREW_SHIFT, crewX, crewZ, shiftNew, textTex, hash } from './kit.js';

const TAU = Math.PI * 2, V = (x, y, z) => new THREE.Vector3(x, y, z);
const SIGN = '"Avenir Next Condensed","Avenir Next",sans-serif';

// 标牌图集：像标签打印机打出来的白色标签（白底 + 深色字 + 左边一道彩色条），一种材质 → 合批后 1 次 draw call
function labelAtlas() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 2048; const c = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const mat = new THREE.MeshBasicMaterial({ map: tex, color: '#d6dcdb' });
  let n = 0;
  const add = (text, w, h, { bg = '#f6f9f8', fg = '#14262a', bar = '#3fe0c8' } = {}) => {
    const i = n++, cx = (i % 4) * 512, cy = Math.floor(i / 4) * 128, asp = w / h;
    c.save(); c.translate(cx, cy); c.beginPath(); c.rect(0, 0, 512, 128); c.clip();
    c.fillStyle = bg; c.fillRect(0, 0, 512, 128);
    if (bar) { c.fillStyle = bar; c.fillRect(0, 0, 16, 128); }
    c.strokeStyle = 'rgba(20,38,42,.25)'; c.lineWidth = 4; c.strokeRect(2, 2, 508, 124);
    c.scale(4 / asp, 1);
    const W = 512 * asp / 4; c.fillStyle = fg; let px = 68; c.font = `700 ${px}px ${SIGN}`;
    while (c.measureText(text).width > W * .84 - (bar ? 20 : 0) && px > 16) { px -= 3; c.font = `700 ${px}px ${SIGN}`; }
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, W / 2 + (bar ? 8 : 0), 68);
    c.restore(); tex.needsUpdate = true;
    const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, (cx + uv.getX(k) * 512) / 2048, 1 - (cy + (1 - uv.getY(k)) * 128) / 2048);
    const m = new THREE.Mesh(g, mat); m.castShadow = false; return m;
  };
  return { add, mat, tex };
}
// 仪器小屏图集：12 种静态画面（测序仪界面、冰箱温度、PCR 程序、离心机转速、安全柜面板、终端……）—— 装饰图形，不写任何查询数据
function instAtlas() {
  const CW = 256, CH = 160, cv = document.createElement('canvas'); cv.width = CW * 4; cv.height = CH * 3; const c = cv.getContext('2d');
  const T = '#3fe0c8', G = '#5be38a', B = '#5aa8ff', Y = '#ffd84a', R = '#ff5a5a', D = 'rgba(63,224,200,.4)';
  const big = (s, col, x, y, px) => { c.fillStyle = col; c.font = `700 ${px}px Menlo,monospace`; c.fillText(s, x, y); };
  for (let i = 0; i < 12; i++) {
    const x0 = (i % 4) * CW, y0 = Math.floor(i / 4) * CH; c.save(); c.translate(x0, y0); c.beginPath(); c.rect(0, 0, CW, CH); c.clip();
    c.fillStyle = '#071014'; c.fillRect(0, 0, CW, CH); c.fillStyle = 'rgba(63,224,200,.18)'; c.fillRect(0, 0, CW, 18); c.fillStyle = T; c.font = '700 12px Menlo,monospace'; c.textBaseline = 'middle';
    const k = i % 6;
    if (k === 0) {   // 测序仪：8 条 lane 的进度条
      c.fillText('RUN · LANES', 8, 9); for (let l = 0; l < 8; l++) { c.fillStyle = 'rgba(255,255,255,.08)'; c.fillRect(10, 28 + l * 15, 236, 10); c.fillStyle = [G, B, Y, R][l % 4]; c.fillRect(10, 28 + l * 15, 70 + hash(i * 9 + l) * 160, 10); }
    } else if (k === 1) {   // 冰箱温度（设定点）
      c.fillText('FREEZER', 8, 9); big('−80°C', '#8fd3ff', 22, 92, 54); c.fillStyle = G; c.fillRect(22, 124, 12, 12); c.fillStyle = 'rgba(200,240,240,.7)'; c.font = '600 13px Menlo,monospace'; c.fillText('SETPOINT · DOOR CLOSED', 42, 131);
    } else if (k === 2) {   // PCR 程序：温度曲线
      c.fillText('THERMAL CYCLER', 8, 9); c.strokeStyle = Y; c.lineWidth = 3; c.beginPath(); let x = 10; c.moveTo(x, 120); const st = [[40, 40], [20, 40], [20, 90], [25, 70]]; for (let r = 0; r < 4; r++) for (const [w, y] of st.slice(1)) { c.lineTo(x += 6, y); c.lineTo(x += w, y); } c.stroke(); c.fillStyle = 'rgba(255,216,74,.7)'; c.font = '600 12px Menlo,monospace'; c.fillText('95 · 60 · 72 °C', 10, 146);
    } else if (k === 3) {   // 离心机
      c.fillText('CENTRIFUGE', 8, 9); c.strokeStyle = B; c.lineWidth = 6; c.beginPath(); c.arc(70, 88, 44, -1.2, 3.6); c.stroke(); big('4 °C', 'rgba(200,240,240,.85)', 130, 76, 26); big('LID ✓', G, 130, 110, 20);
    } else if (k === 4) {   // 终端：比对日志
      c.fillText('TERMINAL', 8, 9); for (let r = 0; r < 8; r++) { c.fillStyle = r % 3 === 0 ? G : 'rgba(200,240,232,.7)'; c.fillRect(8, 28 + r * 15, 60 + hash(r + i) * 170, 7); }
    } else {   // 安全柜面板：气流 + 紫外
      c.fillText('BSC · CLASS II', 8, 9); c.fillStyle = G; c.beginPath(); c.arc(40, 70, 16, 0, TAU); c.fill(); c.fillStyle = 'rgba(200,240,240,.8)'; c.font = '700 16px Menlo,monospace'; c.fillText('AIRFLOW OK', 66, 72); c.fillStyle = '#8a6cff'; c.beginPath(); c.arc(40, 116, 16, 0, TAU); c.fill(); c.fillStyle = 'rgba(200,240,240,.8)'; c.fillText('UV · TIMER', 66, 118);
    }
    c.restore();
  }
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const mat = new THREE.MeshBasicMaterial({ map: tex, color: '#cfe0dc' });
  const plane = (w, h, i) => { const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv; const cx = (i % 4) / 4, cy = 1 - (Math.floor(i / 4) + 1) / 3; for (let k = 0; k < uv.count; k++) uv.setXY(k, cx + uv.getX(k) / 4, cy + uv.getY(k) / 3); const m = new THREE.Mesh(g, mat); m.castShadow = false; return m; };
  return { plane, mat, tex };
}
// 无缝实验室地胶：浅灰 + 细小深浅碎点 + 很淡的焊缝线
function floorTex() {
  const t = textTex(512, 512, (c, w, h) => { c.fillStyle = '#4c5d5f'; c.fillRect(0, 0, w, h); for (let i = 0; i < 9000; i++) { const v = hash(i * 1.3); c.fillStyle = v > .66 ? 'rgba(255,255,255,.10)' : v > .33 ? 'rgba(10,20,24,.22)' : 'rgba(127,185,165,.14)'; const s = 1 + hash(i * 7.1) * 2; c.fillRect(hash(i * 3.1) * w, hash(i * 7.3) * h, s, s); } c.strokeStyle = 'rgba(60,80,86,.18)'; c.lineWidth = 2; c.beginPath(); c.moveTo(0, h / 2); c.lineTo(w, h / 2); c.stroke(); });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(6, 3.8); return t;
}
// 标准遗传密码子轮盘（内圈第一位碱基 → 第二位 → 第三位 → 氨基酸单字母；数据按标准密码子表现场画，不是装饰乱码）
const CODE = 'FFLLSSSSYY**CC*WLLLLPPPPHHQQRRRRIIIMTTTTNNKKSSRRVVVVAAAADDEEGGGG';   // NCBI 标准表（TCAG 顺序）
function codonWheel() {
  return textTex(768, 768, (c, w, h) => {
    const cx = w / 2, cy = h / 2, B = 'TCAG', col = { T: '#ff5a5a', C: '#5aa8ff', A: '#5be38a', G: '#ffd84a' };
    c.fillStyle = '#f7faf9'; c.fillRect(0, 0, w, h);
    const ring = (r0, r1, n, f) => { for (let i = 0; i < n; i++) { const a0 = -Math.PI / 2 + i / n * TAU, a1 = a0 + TAU / n; c.beginPath(); c.arc(cx, cy, r1, a0, a1); c.arc(cx, cy, r0, a1, a0, true); c.closePath(); const [fill, txt, tc] = f(i); c.fillStyle = fill; c.fill(); c.strokeStyle = '#ffffff'; c.lineWidth = 2; c.stroke(); const am = (a0 + a1) / 2, rr = (r0 + r1) / 2; c.save(); c.translate(cx + Math.cos(am) * rr, cy + Math.sin(am) * rr); c.rotate(am + Math.PI / 2); c.fillStyle = tc; c.font = `700 ${Math.min(34, (r1 - r0) * .55)}px ${SIGN}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(txt, 0, 0); c.restore(); } };
    ring(40, 110, 4, i => [col[B[i]], B[i], '#14262a']);
    ring(110, 190, 16, i => [col[B[i % 4]] + 'aa', B[i % 4], '#14262a']);
    ring(190, 262, 64, i => ['#e6ecea', B[i % 4], '#3e5e57']);
    ring(262, 350, 64, i => { const aa = CODE[i]; return [aa === '*' ? '#14262a' : aa === 'M' ? '#3fe0c8' : '#ffffff', aa === '*' ? 'STOP' : aa, aa === '*' ? '#ffffff' : '#14262a']; });
    c.fillStyle = '#14262a'; c.font = `700 30px ${SIGN}`; c.textAlign = 'center'; c.fillText('5′ → 3′', cx, cy + 8);
  });
}

export async function buildGenelabFurniture(root, SH, H) {
  const { M, box, cyl, put, basic, step } = H;
  const LB = labelAtlas(), IM = instAtlas();
  const epoxy = M('#f2f5f4', { rough: .35 }), cab = M('#d6dcdb', { rough: .55 }), cabD = M('#c3cbcc', { rough: .55 }), steel = M('#aeb7bd', { rough: .3, metal: .8 });
  const sage = M('#7fa595', { rough: .75 }), sageD = M('#3e5e57', { rough: .6 }), white = M('#eef2f1', { rough: .3 }), dark = M('#1b2226', { rough: .4 }), glassBlk = M('#0b1418', { rough: .15 });
  const teal = basic('#3fe0c8');
  const dyn = {}, anim = { seq: [], freezer: [], centri: null };
  const AO = [], ao = (x, z, w, d, ry = 0) => AO.push([x, z, w, d, ry]);
  const grp = (x, z, ry = 0, y = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; SH.add(g); return g; };
  const label = (text, x, y, z, ry, w, h, o, parent = SH, rx = 0) => { const m = LB.add(text, w, h, o); m.position.set(x, y, z); m.rotation.set(rx, ry, 0); parent.add(m); return m; };
  const ball = (r, mat, x, y, z, parent = SH, seg = 10) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.max(6, seg * .6 | 0)), mat); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m; };
  let ii = 0;
  const scr = (g, x, y, z, w, h, ry = 0, idx) => { const p = IM.plane(w, h, idx ?? (ii++ * 5) % 12); p.position.set(x, y, z); p.rotation.y = ry; g.add(p); return p; };

  // ---------- 小仪器（低矮，放在台子两端）----------
  const tubeRack = (g, x, y, z, ry = 0) => { const r = new THREE.Group(); r.position.set(x, y, z); r.rotation.y = ry; g.add(r); box(.36, .06, .16, .01, M('#ff9a4a', { rough: .5 }), 0, .03, 0, r); const cols = ['#5aa8ff', '#ffd84a', '#ff5a5a', '#5be38a', '#eef2f1']; for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) { cyl(.018, .014, .14, M(cols[(i + j * 2) % 5], { rough: .3 }), -.14 + i * .056, .1, -.04 + j * .08, 6, r); } return r; };
  const miniFuge = (g, x, y, z, ry = 0) => { const r = new THREE.Group(); r.position.set(x, y, z); r.rotation.y = ry; g.add(r); cyl(.13, .14, .1, white, 0, .05, 0, 16, r); cyl(.11, .12, .03, M('#3fe0c8', { rough: .4 }), 0, .115, 0, 16, r); return r; };
  const vortex = (g, x, y, z) => { cyl(.08, .1, .1, white, x, y + .05, z, 12, g); cyl(.05, .05, .03, dark, x, y + .11, z, 10, g); };
  const pipStand = (g, x, y, z) => { cyl(.12, .14, .03, white, x, y + .015, z, 12, g); box(.03, .4, .03, .01, steel, x, y + .2, z, g); for (let i = 0; i < 3; i++) { const p = cyl(.022, .016, .3, M(['#eef2f1', '#ff9a4a', '#5aa8ff'][i], { rough: .4 }), x + (i - 1) * .06, y + .25, z + .05, 6, g); p.rotation.z = (i - 1) * .1; } };
  const bottle = (g, x, y, z, col, h = .2) => { cyl(.05, .05, h, M(col, { rough: .2 }), x, y + h / 2, z, 10, g); cyl(.03, .03, .04, dark, x, y + h + .02, z, 8, g); };

  // ---------- 实验台：白色环氧树脂台面（前沿一道鼠尾草绿封边）+ 不锈钢台架 + 一端浅灰柜 + 背板 + 前沿标签 ----------
  function labBench(x, z, w, d, h, ry, { lab = null, labCol = '#3fe0c8', ends = ['rack', 'fuge'], cabSide = 1 } = {}) {
    const g = grp(x, z, ry); ao(x, z, w * 1.1, d * 1.4, ry);
    box(w, .06, d, .02, epoxy, 0, h - .03, 0, g);
    box(w + .02, .05, .05, .015, sageD, 0, h - .05, d / 2, g);
    box(w - .1, h - .16, .04, .01, cabD, 0, (h - .16) / 2 + .08, -d / 2 + .05, g);
    for (const s of [-1, 1]) { box(.05, h - .06, .05, .01, steel, s * (w / 2 - .06), (h - .06) / 2, d / 2 - .08, g); }
    box(.5, h - .1, d - .12, .02, cab, cabSide * (w / 2 - .28), (h - .1) / 2, 0, g); box(.4, .03, .03, .01, steel, cabSide * (w / 2 - .28), h * .62, d / 2 - .05, g);
    box(w - .1, .04, .04, .01, steel, 0, .12, d / 2 - .08, g);
    const ex = w / 2 - .25;
    ends.forEach((k, i) => { const sx = i ? ex : -ex, gy = h; if (k === 'rack') tubeRack(g, sx, gy, -d * .15, i ? -.2 : .2); else if (k === 'fuge') miniFuge(g, sx, gy, -d * .1); else if (k === 'vortex') vortex(g, sx, gy, -d * .1); else if (k === 'pip') pipStand(g, sx, gy, -d * .2); else if (k === 'bottles') { bottle(g, sx - .08, gy, -d * .2, '#cfe8ff'); bottle(g, sx + .08, gy, -d * .15, '#ffe2a8', .16); } });
    if (lab) label(lab, -w * .12, h - .07, d / 2 + .03, 0, Math.min(1.2, w * .44), .12, { bar: labCol }, g);
    return g;
  }
  // 实验室圆凳：在人身后半步（人站着做实验，凳子露出来）
  const stool = s => { const bx = s.x - Math.sin(s.ry) * .7, bz = s.z - Math.cos(s.ry) * .7; const g = grp(bx, bz, s.ry); cyl(.03, .03, .5, steel, 0, .27, 0, 8, g); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU, l = box(.3, .03, .04, .01, steel, Math.cos(a) * .14, .04, Math.sin(a) * .14, g); l.rotation.y = -a; } const ring = new THREE.Mesh(new THREE.TorusGeometry(.17, .012, 5, 20), steel); ring.rotation.x = Math.PI / 2; ring.position.y = .22; g.add(ring); cyl(.2, .2, .06, sage, 0, .55, 0, 16, g); };
  // 屏幕支架：白色仪器臂（底座 + 立柱 + 关节）
  const mast = k => { const [x, y, z, w, hh] = HOLO_AT[k]; const top = y - hh / 2 - .02; cyl(.03, .034, top, M('#dfe5e4', { rough: .4 }), x, top / 2, z, 8); cyl(.045, .045, .05, M('#3fe0c8', { rough: .4 }), x, top - .12, z, 8); cyl(.18, .2, .04, cab, x, .02, z, 14); box(Math.min(.62, w * .3), .04, .06, .02, M('#dfe5e4'), x, top, z); };

  // ===== 工位 =====
  labBench(-1.6, 6.4, 3.0, 1.1, .62, 0, { lab: 'DODO · LAB DISPATCH', ends: ['rack', 'bottles'] });
  { box(.5, .03, .36, .02, dark, -.5, .65, 6.5); box(.44, .01, .3, .005, M('#f7faf9', { rough: .9 }), -.5, .667, 6.5);   // 夹板 + RUN SHEET
    const ib = grp(-2.55, 6.35, .2); box(.42, .2, .3, .05, M('#5aa8ff', { rough: .6 }), 0, .72, 0, ib); box(.36, .02, .24, .01, M('#e8f4ff', { rough: .2 }), 0, .82, 0, ib); for (let i = 0; i < 5; i++) cyl(.016, .012, .1, M(['#ffd84a', '#ff5a5a', '#5be38a', '#eef2f1', '#b49cff'][i], { rough: .3 }), -.12 + i * .06, .86, 0, 6, ib); }   // 冰盒里插着样品管
  labBench(crewX('mireya', -7.4), crewZ('mireya', 1.5), 2.4, .95, .58, 0, { lab: 'CHIEF SCIENTIST', labCol: '#3fe0c8', ends: ['bottles', 'rack'] });
  labBench(crewX('cici', -3.75), crewZ('cici', 1.98), 1.5, .8, .5, -.35, { lab: 'STRUCTURE', labCol: '#65cbf3', ends: ['fuge', 'vortex'], cabSide: -1 });
  labBench(crewX('diandian', .5), crewZ('diandian', 1.6), 2.6, 1.0, .6, 0, { lab: 'LITERATURE', labCol: '#ffd84a', ends: ['bottles', 'pip'] });
  labBench(crewX('eva', 4.6), crewZ('eva', 1.6), 3.0, 1.0, .58, 0, { lab: 'SEQUENCING', labCol: '#5be38a', ends: ['rack'] });
  labBench(9.7, -3.9, 2.4, 1.0, .62, 0, { lab: 'QUALITY & ETHICS', labCol: '#ff7a7a', ends: ['bottles', 'rack'] });
  labBench(10.0, -.9, 2.0, 1.0, .58, 0, { lab: 'BIOINFORMATICS', labCol: '#a8e05a', ends: ['pip', 'bottles'], cabSide: -1 });
  // 二楼参谋席（实验室版：科学顾问委员会 SAB）
  { const D = await buildCouncilDeck({ box, cyl, put, M, B: basic, textTex, parent: SH, root, step, tag: (text, x, y, z, ry, w, h, col, o) => label(text, x, y, z, ry, w, h, { bar: col, ...(o?.fg ? { fg: o.fg === '#ffffff' ? '#14262a' : o.fg } : {}) }) }, GEN_DECK); Object.assign(dyn, D.dyn); }
  for (const [k, s] of Object.entries(STATIONS)) if (s.y === 0 && k !== 'dodo' && !['gpt', 'gemini', 'qwen', 'grok'].includes(k)) stool(s);
  for (const k of ['dodo', 'mireya', 'cici', 'diandian', 'eva', 'grey', 'size', 'xiaoshan']) mast(k);
  await step();

  // Greta：一块「PATHWAY」软木板（教科书级的 p53 通路示意 —— DNA 损伤 → p53 → p21 / BAX，MDM2 负反馈）+ 一摞实验记录本
  const _nm = [SH, root].map(p => p.children.length);
  { const g = grp(-9.35, .9, .55);
    const sb = textTex(512, 360, (c) => { c.fillStyle = '#c9a77a'; c.fillRect(0, 0, 512, 360); for (let i = 0; i < 900; i++) { c.fillStyle = 'rgba(90,60,30,.15)'; c.fillRect(hash(i) * 512, hash(i * 3) * 360, 2, 2); }
      c.fillStyle = '#14262a'; c.font = `700 30px ${SIGN}`; c.fillText('PATHWAY · TEXTBOOK SKETCH', 20, 40);
      const nd = (x, y, t, col) => { c.fillStyle = '#fbfaf6'; c.fillRect(x, y, 112, 46); c.strokeStyle = col; c.lineWidth = 4; c.strokeRect(x, y, 112, 46); c.fillStyle = '#14262a'; c.font = `700 22px ${SIGN}`; c.textAlign = 'center'; c.fillText(t, x + 56, y + 31); c.textAlign = 'left'; };
      const ar = (x1, y1, x2, y2, col = '#14262a', bar = false) => { c.strokeStyle = col; c.lineWidth = 3; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); const a = Math.atan2(y2 - y1, x2 - x1); c.fillStyle = col; if (bar) { c.save(); c.translate(x2, y2); c.rotate(a); c.fillRect(-2, -10, 4, 20); c.restore(); } else { c.beginPath(); c.moveTo(x2, y2); c.lineTo(x2 - 12 * Math.cos(a - .4), y2 - 12 * Math.sin(a - .4)); c.lineTo(x2 - 12 * Math.cos(a + .4), y2 - 12 * Math.sin(a + .4)); c.fill(); } };
      nd(20, 80, 'DNA damage', '#ff5a5a'); nd(200, 80, 'p53', '#3fe0c8'); nd(380, 60, 'p21', '#5aa8ff'); nd(380, 150, 'BAX', '#b49cff'); nd(200, 200, 'MDM2', '#ffd84a');
      ar(132, 103, 198, 103); ar(312, 96, 378, 84); ar(312, 112, 378, 168); ar(256, 126, 256, 198); ar(244, 200, 244, 128, '#c8102e', true);
      c.fillStyle = '#14262a'; c.font = '600 18px Menlo,monospace'; c.fillText('→ G1 arrest', 380, 128); c.fillText('→ apoptosis', 380, 218); c.fillText('feedback ⊣', 120, 250);
      c.fillStyle = '#ffe27a'; c.fillRect(20, 280, 150, 64); c.fillStyle = '#14262a'; c.font = '600 18px sans-serif'; c.fillText("what's the", 30, 306); c.fillText('control? — G.', 30, 330); });
    box(2.0, 1.45, .07, .03, M('#eef2f1'), 0, 1.6, -.02, g); box(2.08, 1.53, .04, .02, steel, 0, 1.6, -.06, g);
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(1.88, 1.33), new THREE.MeshStandardMaterial({ map: sb, roughness: .85 })); pl.position.set(0, 1.6, .02); g.add(pl);
    for (const s of [-1, 1]) box(.06, 2.4, .06, .02, steel, s * .7, 1.2, .1, g);
    box(1.6, .05, .4, .02, epoxy, 0, .86, .08, g); for (let i = 0; i < 4; i++) box(.34, .05, .26, .01, M(['#16181c', '#eef2f1', '#16181c', '#3e5e57'][i], { rough: .8 }), -.4, .91 + i * .05, .1, g); }
  [SH, root].forEach((p, i) => shiftNew(p, _nm[i], ...CREW_SHIFT.mireya));
  // Tomás：一台 Watson–Crick 式的落地双螺旋模型（不锈钢立杆 + 两条骨架 + 四色碱基对）+ 桌上一台荧光显微镜
  const _nc = [SH, root].map(p => p.children.length);
  { const g = grp(-2.15, .5, -.45); cyl(.28, .32, .05, cab, 0, .025, 0, 18, g); cyl(.025, .025, 1.95, steel, 0, 1.0, 0, 8, g);
    const bc = ['#5be38a', '#5aa8ff', '#ffd84a', '#ff5a5a'];
    for (let i = 0; i < 15; i++) { const y = .35 + i * .1, a = i * .62, x1 = Math.cos(a) * .24, z1 = Math.sin(a) * .24; const r = new THREE.Mesh(new THREE.CylinderGeometry(.018, .018, .48, 6), M(bc[i % 4], { rough: .4 })); r.position.set(0, y, 0); r.rotation.set(0, -a, Math.PI / 2); g.add(r); ball(.04, M('#eef2f1', { rough: .3 }), x1, y, z1, g, 8); ball(.04, M('#eef2f1', { rough: .3 }), -x1, y, -z1, g, 8); }
    for (const s of [1, -1]) { const pts = []; for (let k = 0; k <= 60; k++) { const u = k / 60, y = .35 + u * 1.4, a = u * 14 * .62 + (s < 0 ? Math.PI : 0); pts.push(V(Math.cos(a) * .24, y, Math.sin(a) * .24)); } const tb = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 90, .022, 5), M('#3e5e57', { rough: .4 })); tb.castShadow = true; g.add(tb); }
    label('DNA MODEL · 1953', 0, .1, .3, 0, .6, .1, { bar: '#65cbf3' }, g); }
  { const g = grp(-3.95, 1.85, -.35); box(.24, .06, .3, .02, white, 0, .53, 0, g); box(.06, .36, .06, .02, white, 0, .74, -.1, g); box(.08, .1, .24, .02, white, 0, .92, -.02, g); const ob = cyl(.025, .02, .12, steel, 0, .82, .06, 8, g); for (const s of [-1, 1]) { const ep = cyl(.022, .022, .14, dark, s * .03, 1.0, -.08, 8, g); ep.rotation.x = -.6; } box(.18, .02, .16, .01, dark, 0, .66, .04, g); }
  [SH, root].forEach((p, i) => shiftNew(p, _nc[i], ...CREW_SHIFT.cici));
  // Hana：桌上一摞期刊（彩色书脊）+ 台灯 + 一叠打印出来的论文
  const _nd = [SH, root].map(p => p.children.length);
  { const g = grp(1.3, 1.86, 0); const jc = ['#c8102e', '#1f3a5a', '#eef2f1', '#3e5e57', '#ffd84a', '#5aa8ff']; for (let i = 0; i < 6; i++) box(.34, .045, .26, .01, M(jc[i], { rough: .8 }), -.12 + (i % 2) * .02, .62 + i * .046, -.1, g);
    cyl(.07, .08, .03, steel, .3, .615, -.2, 10, g); const arm = cyl(.012, .012, .42, steel, .3, .82, -.2, 6, g); arm.rotation.z = -.25; const sh = new THREE.Mesh(new THREE.ConeGeometry(.1, .14, 14, 1, true), M('#3fe0c8', { rough: .4, side: THREE.DoubleSide })); sh.position.set(.38, 1.02, -.2); sh.rotation.z = .5; g.add(sh);
    for (let i = 0; i < 3; i++) { const p = box(.3, .006, .4, .002, M('#fbfaf6', { rough: .95 }), -.6 + i * .04, .61 + i * .006, -.05, g); p.rotation.y = (i - 1) * .15; } }
  [SH, root].forEach((p, i) => shiftNew(p, _nd[i], ...CREW_SHIFT.diandian));
  // SEQ-9：桌上一台 24 槽位的扁盒子测序仪（槽位小灯一格格亮）
  const _ne = [SH, root].map(p => p.children.length);
  { const g = grp(5.8, 1.82, 0); box(.6, .2, .4, .04, white, 0, .68, 0, g); box(.56, .02, .36, .01, dark, 0, .79, 0, g); label('24 POSITIONS', 0, .66, .205, 0, .46, .08, { bar: '#5be38a' }, g); }
  [SH, root].forEach((p, i) => shiftNew(p, _ne[i], ...CREW_SHIFT.eva));
  { const leds = new THREE.InstancedMesh(new THREE.BoxGeometry(.03, .012, .05), new THREE.MeshBasicMaterial({ color: '#ffffff' }), 24), mm = new THREE.Matrix4(), [ox, oz] = [crewX('eva', 5.8), crewZ('eva', 1.82)];
    for (let i = 0; i < 24; i++) { leds.setMatrixAt(i, mm.makeTranslation(ox - .25 + (i % 12) * .0455, .805, oz - .08 + Math.floor(i / 12) * .16)); leds.setColorAt(i, new THREE.Color('#1b3a3a')); }
    root.add(leds); anim.slots = leds; }
  await step();

  // ===== 背墙右段：测序仪排（三台落地测序仪，标志道具 #1）=====
  for (let i = 0; i < 3; i++) {
    const x = 3.35 + i * 1.5, g = grp(x, -6.55, 0);
    box(1.3, 1.85, .95, .06, white, 0, .925, 0, g); box(1.32, .22, .97, .04, cab, 0, .11, 0, g);
    box(1.18, .62, .04, .03, glassBlk, 0, 1.45, .48, g); scr(g, 0, 1.45, .505, 1.06, .52, 0, i === 1 ? 4 : 0);
    const lb = new THREE.Mesh(new THREE.BoxGeometry(1.0, .035, .02), new THREE.MeshBasicMaterial({ color: '#3fe0c8' })); lb.position.set(0, 1.05, .485); g.add(lb); anim.seq.push(lb.material);
    box(.9, .4, .03, .02, cabD, 0, .62, .48, g); box(.3, .03, .03, .01, steel, 0, .84, .5, g);   // 流动槽仓门
    label(`SEQ-0${i + 1}`, -.4, 1.88, .485, 0, .38, .1, { bar: '#5be38a' }, g); ao(x, -6.5, 1.5, 1.3);
  }
  // ===== 背墙最右：-80 °C 冰箱排 + 黄黑安全胶带（标志道具 #4 之一）=====
  for (let i = 0; i < 3; i++) {
    const x = 8.75 + i * 1.08, g = grp(x, -6.5, 0);
    box(.98, 2.05, .9, .05, white, 0, 1.025, 0, g); box(.9, .02, .02, .005, cabD, 0, 1.0, .46, g);
    box(.06, .62, .06, .02, steel, .38, 1.15, .48, g); box(.3, .14, .03, .02, glassBlk, -.2, 1.78, .46, g); scr(g, -.2, 1.78, .477, .26, .11, 0, 1);
    const al = new THREE.Mesh(new THREE.SphereGeometry(.025, 8, 6), new THREE.MeshBasicMaterial({ color: '#5be38a' })); al.position.set(.05, 1.78, .47); g.add(al); anim.freezer.push(al.material);
    box(.9, .08, .05, .02, dark, 0, .08, .46, g); ao(x, -6.4, 1.1, 1.1);
  }
  label('−80 °C · BIOBANK · SIGN IN / SIGN OUT', 9.83, 2.25, -6.0, 0, 2.2, .18, { bar: '#8fd3ff' });
  { const tp = textTex(256, 32, (c, w, h) => { for (let i = -2; i < 20; i++) { c.fillStyle = i % 2 ? '#14161a' : '#f2c230'; c.beginPath(); c.moveTo(i * 16, h); c.lineTo(i * 16 + 16, h); c.lineTo(i * 16 + 32, 0); c.lineTo(i * 16 + 16, 0); c.fill(); } }); tp.wrapS = THREE.RepeatWrapping; tp.repeat.x = 6;
    const tm = new THREE.MeshBasicMaterial({ map: tp, color: '#d8d8c8' }); const tape = new THREE.Mesh(new THREE.PlaneGeometry(3.6, .1), tm); tape.rotation.x = -Math.PI / 2; tape.position.set(9.83, .014, -5.75); root.add(tape); }
  await step();

  // ===== Lucía：台阶式实验台（人站在上面，台面高 .5）+ PCR 仪 + 离心机 + 试管架 + 旁边一台 II 级生物安全柜（标志道具 #4 之二）=====
  { const g = grp(-8.4, 5.0, 0); ao(-8.4, 5.0, 2.4, 1.3);
    box(2.2, .5, 1.0, .04, cab, 0, .25, 0, g); box(2.24, .05, 1.04, .02, epoxy, 0, .505, 0, g); box(2.2, .05, .04, .01, sageD, 0, .05, .5, g);
    label('WET LAB · BENCH 2', .1, .3, .512, 0, 1.1, .14, { bar: '#b49cff' }, g);
    { const pc = new THREE.Group(); pc.position.set(-.62, .53, -.2); g.add(pc); box(.42, .2, .36, .04, white, 0, .1, 0, pc); box(.4, .05, .3, .03, M('#3fe0c8', { rough: .4 }), 0, .225, -.01, pc); scr(pc, 0, .12, .182, .22, .1, 0, 2); }
    { const cf = new THREE.Group(); cf.position.set(.75, .53, -.22); g.add(cf); cyl(.2, .22, .2, white, 0, .1, 0, 18, cf); cyl(.18, .18, .03, M('#5aa8ff', { rough: .35 }), 0, .215, 0, 18, cf); scr(cf, 0, .1, .215, .16, .08, 0, 3); anim.centri = cf; }
    tubeRack(g, .1, .53, -.25, 0); pipStand(g, -.15, .53, .3); }
  { const g = grp(-11.55, 5.45, Math.PI / 2); ao(-11.4, 5.45, 1.2, 2.1, Math.PI / 2);   // 生物安全柜：背靠左墙、朝 +x
    box(1.9, .78, .8, .04, cab, 0, .39, 0, g);
    box(1.9, 1.3, .12, .04, white, 0, 1.43, -.34, g); box(1.9, .3, .8, .05, white, 0, 2.23, 0, g);
    for (const s of [-1, 1]) box(.1, 1.3, .8, .03, white, s * .9, 1.43, 0, g);
    box(1.7, .03, .7, .01, steel, 0, .8, 0, g);
    const uv = new THREE.Mesh(new THREE.PlaneGeometry(1.68, 1.22), new THREE.MeshBasicMaterial({ color: '#8a6cff', transparent: true, opacity: .32, depthWrite: false })); uv.position.set(0, 1.43, -.27); g.add(uv); anim.uv = uv.material;
    const sash = new THREE.Mesh(new THREE.PlaneGeometry(1.7, .78), new THREE.MeshStandardMaterial({ color: '#dff4ff', transparent: true, opacity: .22, roughness: .05, depthWrite: false })); sash.position.set(0, 1.62, .39); sash.rotation.x = -.12; g.add(sash);
    box(1.7, .05, .05, .01, steel, 0, 1.24, .4, g); scr(g, .55, 2.23, .405, .44, .2, 0, 5);
    for (let i = 0; i < 3; i++) bottle(g, -.5 + i * .22, .815, -.1, ['#cfe8ff', '#ffe2a8', '#e8f4ff'][i], .18);
    tubeRack(g, .35, .815, 0, 0);
    { const bh = textTex(128, 128, (c, w, h) => { c.fillStyle = '#f2c230'; c.beginPath(); c.moveTo(w / 2, 6); c.lineTo(w - 6, h - 10); c.lineTo(6, h - 10); c.closePath(); c.fill(); c.strokeStyle = '#14161a'; c.lineWidth = 6; c.stroke(); c.strokeStyle = '#14161a'; c.lineWidth = 6; for (let k = 0; k < 3; k++) { const a = -Math.PI / 2 + k * TAU / 3; c.beginPath(); c.arc(w / 2 + Math.cos(a) * 14, 78 + Math.sin(a) * 14, 14, 0, TAU); c.stroke(); } c.beginPath(); c.arc(w / 2, 78, 6, 0, TAU); c.stroke(); });
      const bs = new THREE.Mesh(new THREE.PlaneGeometry(.26, .26), new THREE.MeshBasicMaterial({ map: bh, transparent: true })); bs.position.set(-.6, 2.23, .405); g.add(bs); }
    label('BSC · CLASS II · BSL-2', -.05, 2.23, .405, 0, .62, .11, { bar: '#8a6cff' }, g); }
  // 紧急洗眼器（左墙，绿牌）
  { const g = grp(-12.1, 7.0, Math.PI / 2); box(.3, .3, .08, .02, M('#1f8a4a', { rough: .5 }), 0, 2.2, 0, g); const t = textTex(128, 128, (c, w, h) => { c.fillStyle = '#1f8a4a'; c.fillRect(0, 0, w, h); c.fillStyle = '#ffffff'; c.beginPath(); c.ellipse(w / 2, h / 2, 40, 22, 0, 0, TAU); c.fill(); c.fillStyle = '#1f8a4a'; c.beginPath(); c.arc(w / 2, h / 2, 14, 0, TAU); c.fill(); for (let k = -2; k <= 2; k++) { c.fillStyle = '#ffffff'; c.fillRect(w / 2 + k * 14 - 2, 14, 4, 18); } c.font = '700 16px sans-serif'; c.textAlign = 'center'; c.fillText('EYEWASH', w / 2, h - 12); });
    const pm = new THREE.Mesh(new THREE.PlaneGeometry(.28, .28), new THREE.MeshBasicMaterial({ map: t })); pm.position.set(0, 2.2, .045); g.add(pm); cyl(.02, .02, .9, steel, 0, .9, -.02, 6, g); cyl(.12, .1, .05, M('#f2c230'), 0, 1.38, .05, 12, g); }
  // 门口收件台 → 样品接收台：白台子 + 干冰运输箱（UN1845 · 第 9 类）+ 登记簿
  { const g = grp(-7.25, 7.15, .1);
    box(1.9, .9, .72, .04, cab, 0, .45, 0, g); box(1.96, .05, .76, .02, epoxy, 0, .925, 0, g);
    box(.62, .44, .46, .04, M('#f4f4ee', { rough: .95 }), -.45, 1.17, 0, g); box(.64, .06, .48, .03, M('#e8e8e0', { rough: .95 }), -.45, 1.42, 0, g);
    const dl = textTex(160, 128, (c, w, h) => { c.fillStyle = '#ffffff'; c.fillRect(0, 0, w, h); c.save(); c.translate(w / 2, h / 2 - 6); c.rotate(Math.PI / 4); c.strokeStyle = '#14161a'; c.lineWidth = 3; c.strokeRect(-36, -36, 72, 72); c.restore(); for (let i = 0; i < 7; i++) { c.fillStyle = '#14161a'; c.fillRect(46 + i * 10, 34, 5, 22); } c.fillStyle = '#14161a'; c.font = '700 15px sans-serif'; c.textAlign = 'center'; c.fillText('UN1845', w / 2, 82); c.fillText('DRY ICE', w / 2, 100); c.font = '700 14px sans-serif'; c.fillText('9', w / 2, 120); });
    const pm = new THREE.Mesh(new THREE.PlaneGeometry(.32, .26), new THREE.MeshBasicMaterial({ map: dl, color: '#e8e8e0' })); pm.position.set(-.45, 1.17, .235); g.add(pm);
    box(.4, .04, .3, .01, M('#3e5e57', { rough: .7 }), .35, .97, 0, g); box(.36, .01, .26, .005, M('#fbfaf6', { rough: .9 }), .35, .995, 0, g);
    label('SAMPLE RECEIVING · LOG IN', 0, .55, .37, 0, 1.2, .16, { bar: '#3fe0c8' }, g); }
  await step();

  // ===== 茶水间 → 休息区咖啡台：白台面 + 咖啡机 + 一台小冰箱（FOOD ONLY · NO SAMPLES：实验室的老规矩）（顶不过 1.75：别挡 Dodo 的屏幕）=====
  { const g = grp(-2.4, 5.4, 0);
    box(2.6, .86, .78, .04, M('#7fa595', { rough: .7 }), -.4, .43, -.9, g);
    box(2.72, .07, .9, .02, epoxy, -.4, .895, -.9, g);
    box(.46, .5, .4, .05, dark, .35, 1.18, -1.0, g); box(.3, .1, .05, .02, steel, .35, 1.0, -.78, g); cyl(.06, .05, .1, white, .35, .98, -.72, 10, g); box(.38, .12, .04, .02, glassBlk, .35, 1.32, -.79, g);
    { box(.7, .74, .04, .03, white, -1.25, .42, -.49, g); box(.05, .36, .04, .01, steel, -.97, .5, -.46, g); label('FOOD ONLY · NO SAMPLES', -1.25, .66, -.465, 0, .6, .1, { bar: '#ff5a5a' }, g); }
    for (let i = 0; i < 4; i++) { const mg = cyl(.055, .05, .1, M(['#eef2f1', '#3fe0c8', '#ffd84a', '#5aa8ff'][i], { rough: .4 }), -.45 + i * .16, .98, -.95, 10, g); }
    label('BREAK ROOM', -.4, .64, -.49, 0, .95, .2, { bar: '#7fa595' }, g); }
  await step();

  // ===== 客厅 → 休息区：鼠尾草绿布艺沙发（三座）+ Greta 的单人椅 + Tomás 的圆墩 + 白色茶几 + 地毯 + SEQ-9 的充电座 =====
  const fab = M('#7fa595', { rough: .9 }), fabD = M('#5f8576', { rough: .9 }), wood = M('#c9a77a', { rough: .6 });
  { const g = grp(3.9, 4.95, 0); ao(3.9, 4.85, 5.8, 1.6);
    box(5.0, .3, .95, .06, fabD, 0, .17, .05, g);
    for (let i = 0; i < 3; i++) box(1.62, .15, .88, .07, fab, -1.66 + i * 1.66, .38, .07, g);
    box(5.4, .5, .32, .12, fab, 0, .68, -.47, g);
    for (const s of [-1, 1]) box(.4, .58, 1.05, .14, fab, s * 2.66, .38, 0, g);
    for (const x of [-2.4, 2.4]) for (const z of [-.4, .4]) cyl(.035, .03, .1, wood, x, .05, z, 8, g);
    for (const [x, c] of [[-1.9, '#ffd84a'], [1.95, '#eef2f1']]) { const p = box(.42, .38, .14, .1, M(c, { rough: .9 }), x, .6, -.25, g); p.rotation.x = -.2; } }
  { const g = grp(-5.6, 4.95, .2); ao(-5.6, 4.85, 1.5, 1.4);
    box(1.15, .32, .9, .08, fabD, 0, .17, .05, g); box(1.0, .14, .82, .07, fab, 0, .38, .08, g);
    box(1.2, .9, .25, .12, fab, 0, .75, -.4, g); for (const s of [-1, 1]) box(.22, .45, .9, .1, fab, s * .6, .42, 0, g);
    for (const x of [-.45, .45]) for (const z of [-.35, .4]) cyl(.03, .025, .08, wood, x, .04, z, 8, g); }
  { cyl(.46, .46, .26, M('#3fe0c8', { rough: .85 }), -4.3, .14, 7.1, 18); cyl(.47, .47, .04, sageD, -4.3, .02, 7.1, 18); ao(-4.3, 7.1, 1.1, 1.1); }
  { const rt = textTex(512, 256, (c, w, h) => { c.fillStyle = '#e6ecea'; c.fillRect(0, 0, w, h); c.strokeStyle = '#7fa595'; c.lineWidth = 10; c.strokeRect(16, 16, w - 32, h - 32); const cols = ['#5be38a', '#5aa8ff', '#ffd84a', '#ff5a5a']; for (let i = 0; i < 26; i++) { const x = 50 + i * 16, ph = i * .55; c.strokeStyle = cols[i % 4]; c.lineWidth = 5; c.beginPath(); c.moveTo(x, h / 2 + Math.sin(ph) * 70); c.lineTo(x, h / 2 - Math.sin(ph) * 70); c.stroke(); } c.strokeStyle = '#3e5e57'; c.lineWidth = 6; for (const s of [1, -1]) { c.beginPath(); for (let i = 0; i <= 26; i++) { const x = 50 + i * 16; c.lineTo(x, h / 2 + s * Math.sin(i * .55) * 70); } c.stroke(); } });
    const m = new THREE.Mesh(new THREE.BoxGeometry(6.4, .02, 3.2), M('#ffffff', { map: rt, rough: 1 })); m.receiveShadow = true; put(m, 3.9, .012, 6.1); }
  label('BREAK ROOM', 3.9, .05, 7.6, 0, 1.6, .3, { bar: '#7fa595' }, SH, -Math.PI / 2.3);
  { const g = grp(3.9, 6.25, 0); box(1.5, .06, .85, .03, white, 0, .38, 0, g); for (const x of [-.65, .65]) for (const z of [-.35, .35]) box(.05, .34, .05, .01, steel, x, .17, z, g);
    const jn = box(.5, .02, .36, .005, M('#fbfaf6', { rough: .9 }), -.35, .42, .05, g); jn.rotation.y = .3; box(.5, .005, .1, .003, M('#c8102e'), -.35, .432, -.08, g).rotation.y = .3;
    for (const [dx, c] of [[.3, '#3fe0c8'], [.55, '#eef2f1']]) cyl(.05, .045, .11, M(c, { rough: .4 }), dx, .465, .1 - dx * .2, 10, g); }
  // SEQ-9 的充电座：白色仪器底座 + 鼠尾草封边 + 青绿发光圈（充电时 main.js 让它呼吸）
  { cyl(.8, .86, .1, white, 7.0, .05, 7.0, 28); const r2 = new THREE.Mesh(new THREE.TorusGeometry(.8, .03, 8, 40), sageD); r2.rotation.x = -Math.PI / 2; r2.position.set(7.0, .1, 7.0); SH.add(r2);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(.6, .035, 8, 40), new THREE.MeshBasicMaterial({ color: '#3fe0c8', transparent: true, opacity: .9 })); ring.rotation.x = -Math.PI / 2; ring.position.set(7.0, .12, 7.0); root.add(ring); dyn.evaPad = ring;
    label('SEQ-9 · DOCK + UV CLEAN', 7.0, .02, 7.98, 0, 1.1, .2, { bar: '#5be38a' }, SH, -Math.PI / 2.4); }
  // 吊牌 BREAK ROOM（原 LOUNGE 牌：只在全景 / 客厅近景显示）
  { const lt = textTex(1024, 256, (c, W, Hh) => { c.fillStyle = '#f6f9f8'; c.beginPath(); c.roundRect(6, 6, W - 12, Hh - 12, 24); c.fill(); c.fillStyle = '#7fa595'; c.fillRect(6, 6, 40, Hh - 12); c.strokeStyle = 'rgba(20,38,42,.35)'; c.lineWidth = 8; c.beginPath(); c.roundRect(6, 6, W - 12, Hh - 12, 24); c.stroke(); c.font = `700 112px ${SIGN}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#14262a'; c.fillText('BREAK ROOM', W / 2 + 20, Hh / 2 + 6); });
    const ls = new THREE.Group(); ls.position.set(3.9, 3.75, 4.62); ls.rotation.x = -.25; root.add(ls);
    ls.add(new THREE.Mesh(new THREE.PlaneGeometry(2.4, .6), new THREE.MeshBasicMaterial({ map: lt, transparent: true, color: '#e0e6e4' })));
    for (const s of [-1, 1]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(.008, .008, 1.4, 4), new THREE.MeshBasicMaterial({ color: '#8a9498' })); r.position.set(s * 1.0, 1.0, 0); ls.add(r); }
    dyn.loungeSign = ls; }
  await step();

  // ===== Kwame：大号懒人沙发（人坐在上面 .5）+ 两台计算集群机柜（18 颗指示灯 = dyn.leds）=====
  { const g = grp(8.0, 5.0); ao(7.9, 5.1, 3.0, 2.4);
    const bb = M('#3a4a6a', { rough: .95 }), bbD = M('#2e3b55', { rough: .95 });
    box(2.9, .44, 2.0, .2, bbD, 0, .22, .1, g); box(2.7, .12, 1.8, .14, bb, 0, .48, .15, g);
    box(2.9, 1.0, .5, .25, bb, 0, .9, -.85, g); for (const s of [-1, 1]) box(.45, .66, 1.9, .2, bb, s * 1.45, .42, .08, g);
    { const bl = box(1.6, .06, 1.1, .03, M('#3fe0c8', { rough: .95 }), .3, .57, .4, g); bl.rotation.y = .3; }   // 毯子
    const leds = new THREE.InstancedMesh(new THREE.SphereGeometry(.03, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffffff' }), 18); const mm = new THREE.Matrix4(); let n = 0;
    for (let r = 0; r < 2; r++) { const rk = new THREE.Group(); rk.position.set(1.85 + r * .95, 0, -1.25 + r * .25); rk.rotation.y = -.5; g.add(rk);
      box(.86, 2.3, .8, .04, dark, 0, 1.15, 0, rk); box(.9, .06, .84, .02, M('#3fe0c8', { rough: .5 }), 0, 2.32, 0, rk);
      for (let i = 0; i < 6; i++) { box(.74, .28, .04, .02, M('#262e34', { rough: .5 }), 0, .32 + i * .34, .41, rk); for (let k = 0; k < 6; k++) box(.02, .18, .01, .004, M('#3a444a'), -.3 + k * .06, .32 + i * .34, .435, rk); }
      SH.updateMatrixWorld(true); for (let i = 0; i < 9 && n < 18; i++) { const wp = rk.localToWorld(V(.18 + (i % 3) * .08, .32 + Math.floor(i / 3) * .68 + .1, .44)); leds.setMatrixAt(n, mm.makeTranslation(wp.x, wp.y, wp.z)); leds.setColorAt(n++, new THREE.Color('#3fe0c8')); }
      label(`NODE 0${r}`, 0, 2.5, .3, 0, .6, .16, { bar: '#7aa8ff' }, rk); }
    root.add(leds); dyn.leds = leds;
    label('HPC CLUSTER · NODE ZERO · DO NOT WAKE', .6, 1.75, -1.62, 0, 2.0, .24, { bar: '#7aa8ff' }, g); box(.06, 1.6, .06, .02, steel, .6, .8, -1.66, g); }
  await step();

  // ===== 左墙：显微镜成像圆屏（标志道具 #5）的白色圆框；屏本身（细胞着色器）由 genelab.js 建 =====
  const IMG = { x: -12.18, y: 2.45, z: 2.15, r: 1.35 };
  { const ring = new THREE.Mesh(new THREE.TorusGeometry(IMG.r + .07, .1, 12, 64), white); ring.rotation.y = Math.PI / 2; ring.position.set(IMG.x, IMG.y, IMG.z); ring.castShadow = false; SH.add(ring);
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(IMG.r + .01, .025, 6, 64), M('#3fe0c8', { rough: .4 })); ring2.rotation.y = Math.PI / 2; ring2.position.set(IMG.x + .06, IMG.y, IMG.z); SH.add(ring2);
    const back = new THREE.Mesh(new THREE.CircleGeometry(IMG.r + .18, 48), cab); back.rotation.y = Math.PI / 2; back.position.set(IMG.x - .05, IMG.y, IMG.z); SH.add(back);
    label('LIVE-CELL IMAGING · ILLUSTRATIVE', IMG.x + .1, IMG.y - IMG.r - .32, IMG.z, Math.PI / 2, 1.6, .18, { bar: '#3fe0c8' }); }
  await step();

  // ===== 背墙：任务板 / DATABASE PORT 的白框（不锈钢角片）=====
  const frame = (x, y, z, w, h) => {
    box(w + .3, h + .3, .1, .04, M('#e6ebea'), x, y, z - .07); box(w + .14, h + .14, .04, .02, M('#c9d1d3'), x, y, z - .03);
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(.16, .16, .03, .01, steel, x + sx * (w / 2 + .08), y + sy * (h / 2 + .08), z - .005);
  };
  frame(PIPE.x, PIPE.y, -6.92, PIPE.w, PIPE.h);
  frame(WEBWIN.x, WEBWIN.y, -6.92, WEBWIN.w, WEBWIN.h);
  { const webTex = textTex(1000, 600, (c, W, Hh) => { c.fillStyle = '#071014'; c.fillRect(0, 0, W, Hh); c.fillStyle = '#3fe0c8'; c.fillRect(0, 0, W, 64); c.fillStyle = '#071014'; c.font = `700 44px ${SIGN}`; c.fillText('DATABASE PORT · PUBLIC REFERENCE DATA', 28, 46);
      const L = [['NCBI Gene · PubMed · dbSNP', 'eutils.ncbi.nlm.nih.gov', '#5be38a'], ['Ensembl REST', 'rest.ensembl.org', '#5aa8ff'], ['UniProtKB / Swiss-Prot', 'rest.uniprot.org', '#ffd84a'], ['AlphaFold DB', 'alphafold.ebi.ac.uk', '#65cbf3'], ['Human Protein Atlas', 'proteinatlas.org', '#b49cff']];
      L.forEach(([n, h, col], i) => { const y = 120 + i * 84; c.fillStyle = col; c.beginPath(); c.arc(46, y - 10, 12, 0, TAU); c.fill(); c.fillStyle = '#e6f4f2'; c.font = `700 36px ${SIGN}`; c.fillText(n, 76, y); c.fillStyle = 'rgba(160,230,220,.6)'; c.font = '600 22px Menlo,monospace'; c.fillText(h, 76, y + 30); });
      c.fillStyle = '#5be38a'; c.font = '600 22px Menlo,monospace'; c.fillText('FREE · NO KEYS · RATE-LIMITED · CACHED LOCALLY', 28, 584); });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(WEBWIN.w, WEBWIN.h), new THREE.MeshBasicMaterial({ map: webTex, color: '#c8d4d0' })); m.position.set(WEBWIN.x, WEBWIN.y, WEBWIN.z); SH.add(m);
    label('DATABASE PORT', WEBWIN.x, WEBWIN.y + 1.2, -6.86, 0, 1.4, .24, { bar: '#5aa8ff' }); }
  // TOKEN 表 → 实验室压力表「TOKEN SPEND」（白表盘 + 绿 / 黄 / 红三段弧 + 指针 dyn.needle + 不锈钢外圈）
  { const GX = 3.6, GY = 3.25;
    const gTex = textTex(256, 256, (c) => { c.fillStyle = '#f7faf9'; c.beginPath(); c.arc(128, 140, 118, 0, TAU); c.fill();
      for (const [col, a, b] of [['#5be38a', Math.PI, Math.PI * 1.5], ['#ffd84a', Math.PI * 1.5, Math.PI * 1.75], ['#ff5a5a', Math.PI * 1.75, Math.PI * 2]]) { c.strokeStyle = col; c.lineWidth = 14; c.beginPath(); c.arc(128, 140, 92, a, b); c.stroke(); }
      for (let i = 0; i <= 10; i++) { const a = Math.PI + i / 10 * Math.PI; c.strokeStyle = '#14262a'; c.lineWidth = i % 5 ? 2 : 4; c.beginPath(); c.moveTo(128 + Math.cos(a) * 66, 140 + Math.sin(a) * 66); c.lineTo(128 + Math.cos(a) * 78, 140 + Math.sin(a) * 78); c.stroke(); }
      c.fillStyle = '#14262a'; c.font = `700 22px ${SIGN}`; c.textAlign = 'center'; c.fillText('TOKEN SPEND', 128, 196); c.font = '600 14px Menlo,monospace'; c.fillStyle = 'rgba(20,38,42,.7)'; c.fillText('× USUAL', 128, 222); c.fillText('1×', 128, 66); });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(.78, .07, 10, 40), steel); ring.position.set(GX, GY, -6.95); SH.add(ring);
    cyl(.84, .84, .08, M('#e6ebea'), GX, GY, -7.0, 32).rotation.x = Math.PI / 2;
    const face = new THREE.Mesh(new THREE.CircleGeometry(.72, 40), new THREE.MeshBasicMaterial({ map: gTex, color: '#dfe6e4' })); face.position.set(GX, GY, -6.92); SH.add(face);
    const needle = new THREE.Group(); const nd = new THREE.Mesh(new THREE.BoxGeometry(.035, .5, .02), new THREE.MeshBasicMaterial({ color: '#c8102e' })); nd.position.y = .24; needle.add(nd); const nc = new THREE.Mesh(new THREE.CircleGeometry(.05, 16), new THREE.MeshBasicMaterial({ color: '#3e5e57' })); nc.position.z = .012; needle.add(nc); needle.position.set(GX, GY - 12 / 256 * 1.44, -6.86); root.add(needle); dyn.needle = needle; }
  // 滚动状态灯条：背墙顶一条（dyn.ticker；live 时 main.js 往里画真实数字）
  { const tickerTex = textTex(2048, 64, (c, W, Hh) => { c.fillStyle = '#071014'; c.fillRect(0, 0, W, Hh); c.font = '700 34px Menlo,monospace'; c.textBaseline = 'middle'; c.fillStyle = '#3fe0c8'; const s = 'DODO GENOMICS · PUBLIC DATA ONLY · NOT MEDICAL ADVICE   ·   ', w = c.measureText(s).width; for (let x = 10; x < W; x += w) c.fillText(s, x, Hh / 2 + 2); });
    tickerTex.wrapS = THREE.RepeatWrapping;
    const t = new THREE.Mesh(new THREE.PlaneGeometry(15, .38), new THREE.MeshBasicMaterial({ map: tickerTex, transparent: true })); t.position.set(3.0, 4.97, -6.82); root.add(t); dyn.ticker = tickerTex;
    box(15.3, .5, .08, .03, M('#dfe5e4'), 3.0, 4.97, -6.88); box(15.3, .025, .02, .005, steel, 3.0, 5.22, -6.84); box(15.3, .025, .02, .005, steel, 3.0, 4.72, -6.84); }
  // 密码子轮盘海报（背墙最右上，冰箱排上方）
  { const t = codonWheel(); const m = new THREE.Mesh(new THREE.CircleGeometry(.9, 64), new THREE.MeshBasicMaterial({ map: t, color: '#dfe6e4' })); m.position.set(10.3, 3.45, -6.9); root.add(m);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(.92, .035, 6, 48), steel); rim.position.set(10.3, 3.45, -6.92); SH.add(rim);
    label('STANDARD GENETIC CODE', 10.3, 2.42, -6.9, 0, 1.3, .16, { bar: '#3fe0c8' }); }
  // Yusuf 的桌上：两台小显示器（终端 + 基因组浏览器的装饰画面）+ 一只橡皮鸭 + 天平（SIZE 的天平 → 老式双盘天平，dyn.balance）
  { const g = grp(10.0, -.9, 0); for (const [x, i] of [[-.55, 4], [-.05, 0]]) { const t = new THREE.Group(); t.position.set(x, .98, -.28); g.add(t); box(.5, .32, .03, .01, dark, 0, 0, 0, t); const p = IM.plane(.46, .28, i); p.position.z = .017; t.add(p); box(.03, .3, .03, .01, steel, 0, -.22, -.03, t); }
    const dk = new THREE.Group(); dk.position.set(.25, .58, .2); g.add(dk); ball(.07, M('#ffd84a', { rough: .45 }), 0, .06, 0, dk); ball(.045, M('#ffd84a', { rough: .45 }), .05, .13, 0, dk); }
  { const bx = 9.35, bz = -.85, by = .58;
    cyl(.22, .27, .07, white, bx, by + .035, bz, 18); cyl(.03, .04, 1.05, steel, bx, by + .58, bz, 10); ball(.05, steel, bx, by + 1.16, bz);
    const beam = new THREE.Group(); beam.position.set(bx, by + 1.12, bz); root.add(beam);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.4, .04, .04), steel); bar.castShadow = true; beam.add(bar);
    const pans = [];
    for (const sx of [-1, 1]) { const pg = new THREE.Group(); pg.position.x = sx * .66; beam.add(pg); for (const a of [0, 2.1, 4.2]) { const str = new THREE.Mesh(new THREE.CylinderGeometry(.005, .005, .42, 4), steel); str.position.set(Math.cos(a) * .07, -.21, Math.sin(a) * .07); pg.add(str); }
      const bowl = new THREE.Mesh(new THREE.SphereGeometry(.16, 16, 8, 0, TAU, Math.PI / 2, Math.PI / 2), M('#dfe5e4', { rough: .3, metal: .8, side: THREE.DoubleSide })); bowl.position.y = -.36; bowl.castShadow = true; pg.add(bowl);
      const w = new THREE.Mesh(new THREE.CylinderGeometry(.04, .04, .07, 10), M(sx < 0 ? '#c9a25a' : '#aeb7bd', { rough: .3, metal: .7 })); w.position.y = -.3; pg.add(w); pans.push(pg); }
    dyn.balance = { beam, pans }; }
  // Elias 的桌上：文件盒 + 一枚大印章 + 一个锁着的小柜（CONSENT FORMS · LOCKED）
  { const g = grp(9.7, -3.9, 0); for (let i = 0; i < 3; i++) box(.36, .05, .28, .01, M(['#eef2f1', '#ffd84a', '#ff7a7a'][i], { rough: .8 }), -.7, .65 + i * .06, -.1, g);
    cyl(.06, .07, .05, M('#c8102e', { rough: .5 }), .25, .645, 0, 12, g); cyl(.025, .03, .14, M('#3a2a20'), .25, .74, 0, 8, g); ball(.045, M('#3a2a20'), .25, .82, 0, g); }
  { const g = grp(11.55, -4.3, -Math.PI / 2); box(1.0, 1.3, .55, .03, M('#c9d1d3', { rough: .5 }), 0, .65, 0, g); box(.06, .1, .04, .01, steel, .38, .9, .29, g); label('CONSENT FORMS · LOCKED', 0, 1.1, .285, 0, .8, .12, { bar: '#ff7a7a' }, g); }
  await step();

  // ===== 实验室绿植不多（只有休息区两盆）=====
  for (const [x, z, s] of [[-11.3, 7.2, 1.0], [11.3, 6.9, 1.05]]) { const g = grp(x, z, hash(x)); g.scale.setScalar(s); box(.6, .62, .6, .08, white, 0, .31, 0, g); box(.54, .02, .54, .01, M('#2a1c12', { rough: 1 }), 0, .63, 0, g); const leaf = M('#4f8a5a', { rough: .75 }); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, l = new THREE.Mesh(new THREE.ConeGeometry(.09, 1.0, 4), leaf); l.position.set(Math.cos(a) * .12, 1.1, Math.sin(a) * .12); l.rotation.set(Math.sin(a) * .5, 0, -Math.cos(a) * .5); l.scale.set(1, 1, .3); l.castShadow = true; g.add(l); } ao(x, z, .9 * s, .9 * s); }
  // 接地阴影
  ao(3.9, 6.25, 1.8, 1.1); ao(-2.8, 4.5, 3.0, 1.1); ao(-7.25, 7.15, 2.3, 1.0, .1); ao(-1.2, 0, .8, .8);
  { const t = textTex(128, 128, (c, w, h) => { const g = c.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(.55, 'rgba(0,0,0,.55)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h); });
    const parts = AO.map(([x, z, w, d, ry]) => { const g = new THREE.PlaneGeometry(w, d); g.rotateX(-Math.PI / 2); g.rotateY(ry); g.translate(x, .026, z); return g; });
    const pos = [], uv = [], idx = []; let off = 0; for (const g of parts) { pos.push(...g.attributes.position.array); uv.push(...g.attributes.uv.array); for (const i of g.index.array) idx.push(i + off); off += g.attributes.position.count; g.dispose(); }
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); G.setIndex(idx);
    const m = new THREE.Mesh(G, new THREE.MeshBasicMaterial({ map: t, color: '#000000', transparent: true, opacity: .55, depthWrite: false })); m.renderOrder = 1; m.castShadow = m.receiveShadow = false; root.add(m); }
  return { dyn, stations: STATIONS, labels: LB, anim, floor: floorTex, IMG };
}
