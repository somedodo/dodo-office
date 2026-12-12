// teams/finance-crew.js — 金融团队 Dodo Capital 的角色（3D）。全部基于现有的圆角方块骨架（cast3d.makeBlock / crew3d 的 Eva 机器人），
// 工位、站位、走位、键盘、敲法都和视频团队同一套 —— 每个人的身体尺寸照坐同一个工位的视频成员来（桌子高度、键盘、沙发座位都对得上），只换人：
// 名字、头衔、配色、服装（西装 / 马甲 / 背带 / 卫衣）、发型和帽子、配件、手里的专属道具。
// 「一眼看得出是另一家公司」：人人下半身穿一件合身的深色外套（领口 V 字 + 衬衫 + 领带 / 领结），胸前挂琥珀色 DODO CAPITAL 工牌；视频团队是光溜溜的彩色方块。
// Dodo 还是 Dodo（同一个橙色本尊），只是穿上了海军蓝西装 + 金领带：总调度，Claude 拍板。
import * as THREE from 'three';
import { makeBlock, mat, rbox as rboxHi } from '../cast3d.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
// 配件用低模圆角方块（圆角 1–2 段；cast3d 的 rbox 是 4 段，一个就近千个三角形）
const rbox = (w, h, d, r, m) => { const o = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, Math.min(w, h, d) < .3 ? 1 : 2, Math.min(r, w / 2, h / 2, d / 2)), m); o.castShadow = o.receiveShadow = true; return o; };
import { textTex, shadowy } from '../props3d.js';
import { magnifier } from '../crew3d.js';
import { bake } from '../scenes/kit.js';
// 配件合批：一个人身上的外套 / 发型 / 眼镜 / 帽子……几十个小方块 → 一两个网格（颜色烘进顶点色），省 draw call（阴影那一遍也省一半）
function merge(g) { if (!g) return; const p = g.parent, pos = g.position.clone(), rot = g.rotation.clone(), sc = g.scale.clone(); if (p) p.remove(g); g.position.set(0, 0, 0); g.rotation.set(0, 0, 0); g.scale.set(1, 1, 1); bake(g, { shadows: true }); g.position.copy(pos); g.rotation.copy(rot); g.scale.copy(sc); if (p) p.add(g); }
// 小配件（发型、眼镜、耳机、杂项）不投影：阴影那一遍省一半 draw call；外套和帽子照常投影
const done = C => { for (const k of ['outfit', 'hair', 'glasses', 'hat', 'cap', 'phones', 'extra']) { merge(C.acc[k]); if (['hair', 'glasses', 'phones', 'extra'].includes(k)) C.acc[k]?.traverse(o => { if (o.isMesh) o.castShadow = false; }); } C.acc.outfit?.traverse(o => { if (o.isMesh && o.material?.map) o.castShadow = false; }); return C; };

const TAU = Math.PI * 2;
const top = C => C.o.L + C.o.H;
const add = (p, m, x, y, z) => { m.position.set(x, y, z); p.add(m); return m; };
const basic = (c, o = {}) => new THREE.MeshBasicMaterial({ color: c, ...o });

// 工牌（所有人一样的那张：琥珀色抬头条 + DODO CAPITAL + 一个小条码）—— 一张贴图大家共用
let BADGE = null, BADGE_M = null;
const badgeTex = () => BADGE || (BADGE = textTex(96, 128, (c, w, h) => {
  c.fillStyle = '#f4efe2'; c.beginPath(); c.roundRect(0, 0, w, h, 10); c.fill();
  c.fillStyle = '#ffb000'; c.fillRect(0, 0, w, 30); c.fillStyle = '#1b1422'; c.font = '800 15px "Avenir Next Condensed",sans-serif'; c.textAlign = 'center'; c.fillText('DODO CAPITAL', w / 2, 21);
  c.fillStyle = '#c9c2b2'; c.beginPath(); c.arc(w / 2, 62, 17, 0, TAU); c.fill();
  c.fillStyle = '#1b1422'; for (let i = 0; i < 14; i++) c.fillRect(14 + i * 5, 94, i % 3 ? 2 : 3, 20);
}));

// —— 外套（下半身）：领口 V 字、衬衫、领带 / 领结、两颗扣子、胸袋（+ 口袋巾 / 工牌）——
// o：{ col 外套, shirt 衬衫, tie 领带色 | null, bow 领结, h 外套高（占身体比例）, pocket 口袋巾色, badge 挂工牌, lapel 驳领色, kind: 'suit'|'vest'|'hoodie'|'coat' }
function outfit(C, o) {
  const { W, H, D, L } = C.o, h = H * (o.h ?? .46), y = L + h / 2, z = D / 2, g = new THREE.Group(); C.body.add(g); C.acc.outfit = g;
  const jm = mat(o.col, { rough: o.rough ?? .62 }), lm = mat(o.lapel || o.col, { rough: .5 });
  add(g, rbox(W + .06, h, D + .06, Math.min(.14, (C.o.r ?? .12) + .02), jm), 0, y, 0);
  if (o.kind === 'hoodie') {   // 卫衣：一圈帽兜（背后）+ 两根抽绳 + 袋鼠兜
    const hood = shadowy(new THREE.Mesh(new THREE.TorusGeometry(W * .34, .16, 8, 24, Math.PI), jm)); hood.rotation.set(0, 0, 0); add(g, hood, 0, L + h - .02, -D * .32);
    for (const s of [-1, 1]) add(g, new THREE.Mesh(new THREE.CylinderGeometry(.025, .025, h * .5, 6), mat('#f2efe6')), s * W * .1, L + h * .72, z + .045);
    add(g, rbox(W * .52, h * .32, .04, .05, mat(o.pocketCol || o.col, { rough: .7 })), 0, L + h * .3, z + .05);
    return g;
  }
  // 衬衫：前面一条竖着的白（V 字领口里露出来）
  const sh = add(g, rbox(W * .26, h * .98, .02, .01, mat(o.shirt || '#f4f1ea', { rough: .7 })), 0, y + h * .01, z + .036);
  // 驳领：两片斜着的深一号布（形成 V）
  for (const s of [-1, 1]) { const lp = add(g, rbox(W * .17, h * 1.02, .025, .01, lm), s * W * .125, y, z + .045); lp.rotation.z = s * .32; }
  // 领带 / 领结
  if (o.bow) { const bw = new THREE.Group(); for (const s of [-1, 1]) { const w = shadowy(new THREE.Mesh(new THREE.ConeGeometry(.09 * Math.min(1.4, W / 1.4), .2 * Math.min(1.4, W / 1.4), 4), mat(o.bow, { rough: .4 }))); w.rotation.z = s * Math.PI / 2; w.position.x = s * .1 * Math.min(1.4, W / 1.4); bw.add(w); } add(bw, new THREE.Mesh(new THREE.SphereGeometry(.045, 8, 6), mat(o.bow)), 0, 0, 0); add(g, bw, 0, L + h - .07, z + .07); }
  else if (o.tie) { const tw = Math.max(.07, W * .06); add(g, rbox(tw * 1.2, .09, .03, .01, mat(o.tie, { rough: .35 })), 0, L + h - .07, z + .06); const t = add(g, rbox(tw, h * .78, .02, .008, mat(o.tie, { rough: .35 })), 0, L + h * .55, z + .055); t.rotation.z = .02; }
  // 扣子
  if (o.kind !== 'vest') for (let i = 0; i < 2; i++) add(g, new THREE.Mesh(new THREE.SphereGeometry(Math.max(.025, W * .015), 8, 6), mat('#1b1422')), W * .09, L + h * (.18 + i * .2), z + .045);
  // 胸袋 + 口袋巾
  if (o.pocket) { add(g, rbox(W * .14, .03, .02, .005, lm), -W * .3, L + h * .78, z + .045); const sq = add(g, rbox(W * .09, .07, .02, .005, mat(o.pocket, { rough: .5 })), -W * .3, L + h * .8, z + .055); sq.rotation.z = .2; }
  // 工牌：琥珀色抬头的 DODO CAPITAL 卡，别在右胸（画面左边）
  if (o.badge !== false) { const bs = Math.min(.26, W * .12), b = new THREE.Mesh(new THREE.PlaneGeometry(bs * .75, bs), BADGE_M || (BADGE_M = new THREE.MeshStandardMaterial({ map: badgeTex(), roughness: .6 }))); add(g, b, -W * .28, L + h * .48, z + .052); add(g, rbox(.012, h * .3, .012, .004, mat('#ffb000')), -W * .28, L + h * .48 + bs * .5 + h * .14, z + .05); }
  return g;
}
// 发型：头顶一块 + 刘海 + 两侧（不挡前脸的眼睛）
function hair(C, o) {
  const { W, H, D, L } = C.o, m = mat(o.col, { rough: o.rough ?? .5 }), g = new THREE.Group(); C.body.add(g); C.acc.hair = g;
  const T = top(C);
  add(g, rbox(W + .05, o.top ?? .26, D + .05, .1, m), 0, T + (o.top ?? .26) / 2 - .06, 0);
  if (o.fringe) add(g, rbox(W * (o.fringeW ?? .92), o.fringe, .1, .04, m), (o.part ?? 0) * W, T - o.fringe / 2, D / 2 + .02);
  if (o.sides) for (const s of [-1, 1]) add(g, rbox(.1, o.sides, D * .9, .04, m), s * (W / 2 + .03), T - o.sides / 2, -.02);
  if (o.bun) add(g, shadowy(new THREE.Mesh(new THREE.SphereGeometry(o.bun, 14, 10), m)), 0, T + .12, -D * .45);
  if (o.tail) { const t = add(g, rbox(.22, o.tail, .22, .1, m), 0, T - o.tail / 2 + .05, -D / 2 - .1); t.rotation.x = .25; }
  return g;
}
// 眼镜：两个圈 + 鼻梁（贴在脸前，眼睛中心附近）
function glasses(C, col, { r = .3, round = true } = {}) {
  const { W, H, D, L } = C.o, ey = L + H * (1 - (C.o.eyeY ?? .37)), ex = W * (C.o.eyeGap ?? .22), m = mat(col, { rough: .3, metalness: .4 }), g = new THREE.Group(); C.body.add(g); C.acc.glasses = g;
  const rr = r * (C.o.eyeS ?? 1);
  for (const s of [-1, 1]) { const ring = new THREE.Mesh(new THREE.TorusGeometry(rr, .028, 6, round ? 24 : 4), m); if (!round) ring.rotation.z = Math.PI / 4; add(g, ring, s * ex, ey, D / 2 + .05); }
  add(g, rbox(ex * 2 - rr * 2 + .02, .03, .03, .01, m), 0, ey + rr * .2, D / 2 + .05);
  for (const s of [-1, 1]) add(g, rbox(.03, .03, D * .5, .01, m), s * (ex + rr), ey + rr * .1, D / 4 + .03);
  return g;
}

// =================================================================================
// 成员
// =================================================================================
// Dodo：还是那个橙色本尊（总调度，Claude 拍板），穿海军蓝西装、白衬衫、金领带、白口袋巾
export function finDodo() {
  const C = makeBlock({ W: 2.9, H: 1.96, D: 1.5, L: .5, col: '#d97757', colS: '#1f2a44', r: .14 });
  outfit(C, { col: '#1f2a44', lapel: '#16203a', shirt: '#f6f3ec', tie: '#e8b23a', pocket: '#f6f3ec', h: .44 });
  return done(C);
}
// Victoria Lang · 首席策略（Chief Strategist）—— 「Vix」：利落的黑色波波头 + 红框眼镜 + 炭灰细条纹西装 + 珍珠白衬衫；拍板前最后一个说话的人
export function finVictoria() {
  const C = makeBlock({ W: 2.9, H: 1.96, D: 1.5, L: .5, col: '#e9c4b0', colS: '#33363f', shine: true, lashes: true, r: .16 });
  outfit(C, { col: '#33363f', lapel: '#2a2c33', shirt: '#f3efe8', tie: null, h: .44, pocket: '#c8102e' });
  hair(C, { col: '#17141a', top: .3, fringe: .32, fringeW: .62, part: -.18, sides: .95 });
  glasses(C, '#c8102e', { r: .3 });
  // 金色胸针
  add(C.acc.outfit, shadowy(new THREE.Mesh(new THREE.OctahedronGeometry(.08, 0), mat('#e0b040', { rough: .25, metalness: .8 }))), 1.0, .5 + 1.96 * .38, .79);
  return done(C);
}
// Kenji Mori · 技术面（Technical Analyst）—— 「Chartist」：老派交易所打扮：绿色遮光帽檐 + 背带 + 红领结 + 袖箍，手里一支红色划线笔
export function finKenji() {
  const C = makeBlock({ W: 1.4, H: 1.18, D: 1.0, L: .26, legW: .16, col: '#f3efe4', colS: '#2c3a4e', armW: .24, armH: .24, eyeGap: .2, eyeY: .41, eyeS: .62, r: .18 });
  const { W, H, D, L } = C.o, X = C.acc.extra = new THREE.Group(); C.body.add(X);
  // 背带裤：下半截深蓝 + 两根红背带
  add(X, rbox(W + .05, H * .36, D + .05, .12, mat('#2c3a4e', { rough: .6 })), 0, L + H * .18, 0);
  for (const s of [-1, 1]) add(X, rbox(.08, H * .66, .03, .01, mat('#c8102e', { rough: .45 })), s * W * .24, L + H * .58, D / 2 + .03);
  const bw = new THREE.Group(); for (const s of [-1, 1]) { const w = shadowy(new THREE.Mesh(new THREE.ConeGeometry(.07, .15, 4), mat('#c8102e', { rough: .4 }))); w.rotation.z = s * Math.PI / 2; w.position.x = s * .075; bw.add(w); } add(X, bw, 0, L + H * .88, D / 2 + .05);
  // 绿色遮光帽檐（半透明绿 + 黑色头箍）
  const vis = new THREE.Group(); C.body.add(vis); C.acc.cap = vis;
  add(vis, rbox(W + .06, .1, D + .06, .04, mat('#1b1d22', { rough: .5 })), 0, 0, 0);
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(.5, .5, .03, 20, 1, false, -Math.PI / 2, Math.PI), mat('#1f7a46', { rough: .35 })); brim.rotation.y = Math.PI; brim.scale.set(1.0, 1, .62); brim.castShadow = true; add(vis, brim, 0, .02, D / 2 - .08); brim.rotation.x = .22;
  vis.position.set(0, top(C) - .08, 0);
  // 袖箍（两只手臂上一道黑色松紧带）
  for (const a of C.arms) { const sg = rbox(.27, .06, .27, .02, mat('#1b1d22')); sg.position.set((a === C.arms[0] ? -1 : 1) * .1, .02, 0); a.add(sg); }
  // 红色划线笔（左手）
  const pen = new THREE.Group(); { const b = rbox(.1, .5, .1, .03, mat('#c8102e', { rough: .4 })); pen.add(b); const cap = new THREE.Mesh(new THREE.ConeGeometry(.05, .14, 8), mat('#1b1d22')); cap.position.y = .32; pen.add(cap); }
  pen.position.set(-.3, .1, .2); pen.rotation.z = .9; C.arms[0].add(pen); C.acc.prop = pen;
  return done(C);
}
// Ravi Menon · 宏观（Macro Strategist）—— 「Fed Watch」：花呢粗呢外套 + 鸭舌平帽 + 大耳机（一直在听央行发布会）+ 芥末黄领结
export function finRavi() {
  const C = makeBlock({ W: 1.8, H: 1.46, D: 1.2, L: .3, legW: .18, col: '#c98e5a', colS: '#6b5a44', armW: .34, armH: .34, eyeS: .8, r: .14 });
  const { W, H, D, L } = C.o;
  const tweed = textTex(128, 128, (c, w, h) => { c.fillStyle = '#7a6448'; c.fillRect(0, 0, w, h); for (let i = 0; i < 900; i++) { c.fillStyle = ['rgba(40,30,20,.35)', 'rgba(200,170,120,.3)', 'rgba(120,90,60,.4)'][i % 3]; c.fillRect(Math.random() * w, Math.random() * h, 2, 1); } c.strokeStyle = 'rgba(180,80,50,.35)'; c.lineWidth = 2; for (let k = 0; k < 4; k++) { c.beginPath(); c.moveTo(0, k * 32 + 8); c.lineTo(w, k * 32 + 8); c.stroke(); c.beginPath(); c.moveTo(k * 32 + 8, 0); c.lineTo(k * 32 + 8, h); c.stroke(); } });
  tweed.wrapS = tweed.wrapT = THREE.RepeatWrapping; tweed.repeat.set(2, 1);
  const g = outfit(C, { col: '#7a6448', lapel: '#5e4c36', shirt: '#eef0f4', bow: '#e2a92a', h: .45, badge: true });
  g.children[0].material = new THREE.MeshStandardMaterial({ map: tweed, roughness: .9 });
  // 鸭舌平帽（acc.cap：随节拍轻轻晃）
  const cap = new THREE.Group(), cm = mat('#4a3c2c', { rough: .85 });
  add(cap, rbox(W * .82, .18, D * .82, .08, cm), 0, .07, 0); const peak = add(cap, rbox(W * .6, .05, .34, .03, cm), 0, .01, D * .45); peak.rotation.x = .12;
  cap.position.set(0, top(C) - .02, -.04); C.body.add(cap); C.acc.cap = cap;
  // 大耳机（头箍跨过帽子）
  const ph = new THREE.Group(), dark = mat('#20222a', { rough: .35 });
  add(ph, shadowy(new THREE.Mesh(new THREE.TorusGeometry(W * .56, .06, 10, 32, Math.PI), dark)), 0, 0, 0);
  for (const s of [-1, 1]) { const cup = shadowy(new THREE.Mesh(new THREE.CylinderGeometry(.28, .28, .2, 24), dark)); cup.rotation.z = Math.PI / 2; add(ph, cup, s * W * .56, 0, 0); const pad = new THREE.Mesh(new THREE.CylinderGeometry(.2, .2, .06, 20), mat('#e2a92a')); pad.rotation.z = Math.PI / 2; add(ph, pad, s * (W * .56 + .12), 0, 0); }
  ph.position.set(0, L + H * .62, 0); C.body.add(ph); C.acc.phones = ph;
  return done(C);
}
// Q9 · 量化（Quant）—— 石墨色机身的量化机器人（和 Eva 同一副骨架：悬浮、双键盘、飞去充电），琥珀色 LED 面罩、天线头是一颗绿色信号灯
export function finQ9() {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const shell = mat('#3a3f48', { rough: .3, metalness: .45 }), trim = mat('#ffb000', { rough: .35, emissive: new THREE.Color('#ff8a00'), emissiveIntensity: .25 });
  const torso = rboxHi(2.4, 2.8, 1.7, .56, shell); torso.position.y = 1.4; body.add(torso);
  add(body, rbox(2.44, .08, 1.74, .04, trim), 0, .55, 0);                                       // 腰线一道琥珀
  const visor = rboxHi(1.72, 1.1, .1, .3, mat('#0d0f12', { rough: .2 })); visor.position.set(0, 1.85, .84); body.add(visor);
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 160; const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(1.56, .975), basic('#ffffff', { map: tex, transparent: true })); face.position.set(0, 1.85, .9); body.add(face);
  // 胸口：一块小 LED 条（σ 符号）
  const sig = new THREE.Mesh(new THREE.PlaneGeometry(.7, .3), basic('#ffffff', { map: textTex(128, 56, (c, w, h) => { c.fillStyle = '#0d0f12'; c.fillRect(0, 0, w, h); c.fillStyle = '#ffb000'; c.font = '700 34px Menlo,monospace'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('Σ β α', w / 2, h / 2 + 2); }) }));
  sig.position.set(0, .95, .86); body.add(sig);
  add(body, new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, .5, 8), mat('#1b1d22')), 0, 3.05, 0);
  const bulb = add(body, new THREE.Mesh(new THREE.SphereGeometry(.15, 14, 10), mat('#3cff8a', { emissive: new THREE.Color('#1fd060'), emissiveIntensity: .7 })), 0, 3.35, 0);
  const arms = [];
  for (const sx of [-1, 1]) { const p = new THREE.Group(); p.position.set(sx * 1.32, 1.3, 0); const a = rboxHi(.38, .74, .38, .18, shell); a.position.y = -.2; p.add(a); const cuff = rbox(.4, .08, .4, .04, trim); cuff.position.y = -.5; p.add(cuff); body.add(p); arms.push(p); }
  const glow = new THREE.Mesh(new THREE.CircleGeometry(.9, 32), basic('#ffb000', { transparent: true, opacity: .45, depthWrite: false })); glow.rotation.x = -Math.PI / 2; glow.position.y = .02; root.add(glow);
  const blob = new THREE.Mesh(new THREE.CircleGeometry(1, 32), basic('#000000', { transparent: true, opacity: .16, depthWrite: false })); blob.rotation.x = -Math.PI / 2; blob.scale.set(1.2, .9, 1); blob.position.y = .01; root.add(blob);
  return { root, body, arms, face: { cv, ctx: cv.getContext('2d'), tex }, glow, kind: 'eva', acc: { bulb }, ink: '#ffb000',
    code: ['alpha = rank(ret_20d)', 'beta = cov(r, mkt)/var', 'ic = corr(f, fwd_ret)', 'z = (x - mu) / sigma', 'w = argmax(sharpe)', 'pnl += w @ ret'] };
}
// Harlan Pike · 风控合规（Risk & Compliance）—— 「The Brake」：高个子、海军蓝长外套、圆顶硬礼帽、红领带、手拿放大镜逐条核对
export function finHarlan() {
  const C = makeBlock({ W: 1.9, H: 3.4, D: 1.3, L: .44, legW: .2, col: '#a7b0bb', colS: '#1e2840', eyeY: .3, eyeS: .62, eyeGap: .2, r: .1 });
  outfit(C, { col: '#1e2840', lapel: '#172036', shirt: '#f3f1ea', tie: '#b3122b', h: .58, kind: 'coat', pocket: '#f3f1ea' });
  // 圆顶硬礼帽（bowler）
  const hat = new THREE.Group(), hm = mat('#17161a', { rough: .45 });
  add(hat, shadowy(new THREE.Mesh(new THREE.CylinderGeometry(1.08, 1.08, .08, 36), hm)), 0, 0, 0);
  const dome = add(hat, shadowy(new THREE.Mesh(new THREE.SphereGeometry(.74, 28, 14, 0, TAU, 0, Math.PI / 2), hm)), 0, .02, 0); dome.scale.y = .78;
  add(hat, new THREE.Mesh(new THREE.CylinderGeometry(.76, .76, .14, 32), mat('#3a3640')), 0, .1, 0);
  hat.position.y = .44 + 3.4 + .04; C.body.add(hat); C.acc.hat = hat;
  // 小胡子（贴在脸前、眼睛下方）
  add(C.acc.outfit, rbox(.5, .1, .06, .04, mat('#4a4248')), 0, .44 + 3.4 * .58, C.o.D / 2 + .03);   // 小胡子
  const lens = magnifier(1.1); lens.position.set(.7, .3, .4); C.arms[1].add(lens); C.acc.prop = lens;
  return done(C);
}
// Lulu Park · 研报发布（Research Publishing）—— 个子最小：腮红、头戴式麦克风（像播报室）、薰衣草色短西装、手里一块平板「NOTE PUBLISHED」
export function finLulu() {
  const C = makeBlock({ W: 1.12, H: .98, D: .8, L: .18, legW: .12, col: '#f6c9cf', colS: '#7b6aa8', armW: .2, armH: .2, eyeGap: .25, eyeY: .4, eyeS: .55, shine: true, blush: true, r: .16 });
  outfit(C, { col: '#8f7fc4', lapel: '#7b6aa8', shirt: '#fbf8f2', tie: null, h: .42, badge: true });
  hair(C, { col: '#2a1c22', top: .16, fringe: .14, fringeW: .9, bun: .2 });
  // 头戴麦克风：头箍（左侧）+ 一根弯杆伸到嘴前
  const hs = new THREE.Group(), dk = mat('#1b1d22', { rough: .4 });
  add(hs, shadowy(new THREE.Mesh(new THREE.TorusGeometry(.62, .035, 8, 24, Math.PI), dk)), 0, 0, 0);
  add(hs, new THREE.Mesh(new THREE.CylinderGeometry(.11, .11, .1, 16), dk), -.62, 0, 0).rotation.z = Math.PI / 2;
  const boom = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(-.62, -.05, 0), new THREE.Vector3(-.6, -.32, .3), new THREE.Vector3(-.3, -.42, .48)]), 10, .02, 5), dk); hs.add(boom);
  add(hs, new THREE.Mesh(new THREE.SphereGeometry(.05, 8, 6), mat('#ffb000')), -.3, -.42, .48);
  hs.position.set(0, top(C) - .22, 0); C.body.add(hs); C.acc.extra = hs;
  // 平板（右手）
  const tab = new THREE.Group(); tab.add(rbox(.42, .58, .05, .04, mat('#22252c')));
  const sc = new THREE.Mesh(new THREE.PlaneGeometry(.36, .5), basic('#ffffff', { map: textTex(72, 100, (c, w, h) => { c.fillStyle = '#0b0d10'; c.fillRect(0, 0, w, h); c.fillStyle = '#ffb000'; c.fillRect(6, 8, w - 12, 10); c.fillStyle = '#e8e2d2'; for (let i = 0; i < 5; i++) c.fillRect(6, 26 + i * 9, w - 12 - (i % 2) * 18, 4); c.fillStyle = '#3cff8a'; c.font = '700 11px Menlo,monospace'; c.fillText('SENT ✓', 8, 92); }) }));
  sc.position.z = .03; tab.add(sc); tab.position.set(.35, .1, .3); tab.rotation.z = .3; C.arms[1].add(tab); C.acc.prop = tab;
  return done(C);
}
// Boris Volkov · 数据回测（Data & Backtest）—— 「Overnight」：最大只、永远困：橄榄绿卫衣 + 毛线帽（带绒球）；回测跑通宵，只有回车的时候醒一下
export function finBoris() {
  const C = makeBlock({ W: 4.0, H: 2.9, D: 2.0, L: .4, legW: .34, col: '#9fb08a', colS: '#4d5a3c', eyeS: .9, eyeGap: .2, r: .14 });
  outfit(C, { col: '#56663f', kind: 'hoodie', h: .5, pocketCol: '#4b5a36' });
  const cap = new THREE.Group(), km = mat('#353b46', { rough: .95 });   // 炭灰毛线帽 + 一道琥珀条纹 + 奶白绒球
  add(cap, shadowy(new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.5, .8, 28, 1, true), km)), 0, .36, 0);
  add(cap, shadowy(new THREE.Mesh(new THREE.SphereGeometry(1.25, 24, 10, 0, TAU, 0, Math.PI / 2), km)), 0, .75, 0).scale.y = .42;
  add(cap, new THREE.Mesh(new THREE.CylinderGeometry(1.33, 1.38, .16, 28, 1, true), mat('#d48a10', { rough: .9 })), 0, .5, 0);
  add(cap, new THREE.Mesh(new THREE.TorusGeometry(1.52, .18, 10, 30), mat('#2a2f38', { rough: .95 })), 0, .02, 0).rotation.x = Math.PI / 2;
  const pom = add(cap, new THREE.Mesh(new THREE.SphereGeometry(.3, 14, 10), mat('#efe9dc', { rough: 1 })), 0, 1.32, 0); C.acc.pom = pom;
  cap.position.y = .4 + 2.9 - .05; C.body.add(cap); C.acc.cap = cap;
  return done(C);
}
// Sana Okafor · 行业研究（Sector Research）—— 圆点眼的老 SIZE 骨架：青绿身子、驼色西装、金色圆眼镜、高马尾；一个行业一个行业地翻财报
export function finSana() {
  const C = makeBlock({ W: 2.1, H: 1.76, D: 1.4, L: .32, legW: .22, col: '#4fb6a6', colS: '#8a6a4a', eyeType: 'dot', eyeS: .8, r: .12 });
  outfit(C, { col: '#b08a5e', lapel: '#977349', shirt: '#f7f4ec', tie: null, h: .46, badge: true });
  hair(C, { col: '#1d1514', top: .2, fringe: .1, fringeW: .96, tail: .7 });
  glasses(C, '#d4a640', { r: .26 });
  return done(C);
}

// 金融团队的工位 → 角色构建函数
export const FIN_MAKERS = { dodo: finDodo, mireya: finVictoria, cici: finKenji, diandian: finRavi, eva: finQ9, grey: finHarlan, xiaoshan: finLulu, bully: finBoris, size: finSana };
// 基因团队（genome-crew.js）复用同一套小工具：合批、发型、眼镜、低模圆角方块
export { merge, done, hair, glasses, rbox as rboxLo, add as addAt, basic as basicMat, top as topOf };
