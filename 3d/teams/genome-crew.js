// teams/genome-crew.js — 基因团队 Dodo Genomics 的角色（3D）。骨架还是那套圆角方块（cast3d.makeBlock / Eva 那副机器人骨架），
// 工位、站位、走位、键盘、敲法和视频团队同一套 —— 每个人的身体尺寸照坐同一个工位的视频成员来（桌子、键盘、沙发座位才对得上），只换人：
// 名字、头衔、配色、服装（白大褂 / 开衫 / 连帽衫）、发型、眼镜、手套颜色、手里的专属道具。美术设定见 scenes/genome-artbible.md §9。
// 「一眼看得出是同一家实验室」：在实验区的人都穿白大褂（袖子白、衣摆盖过腿根），胸前挂青绿挂绳的 DODO GENOMICS 工牌。
// Dodo 还是那个橙色本尊（总调度，Claude 拍板），换上白大褂、头顶推着一副青绿护目镜。
import * as THREE from 'three';
import { makeBlock, mat, rbox as rboxHi } from '../cast3d.js';
import { textTex, shadowy } from '../props3d.js';
import { done, hair, glasses, rboxLo as rbox, addAt as add, basicMat as basic, topOf as top } from './finance-crew.js';

const TAU = Math.PI * 2;
const COAT = '#eef2f1', COAT_D = '#d9e1df', TEAL = '#3fe0c8';

// 工牌（青绿抬头 DODO GENOMICS + 头像圈 + 条码）—— 一张贴图大家共用
let BADGE = null, BADGE_M = null;
const badgeTex = () => BADGE || (BADGE = textTex(96, 128, (c, w, h) => {
  c.fillStyle = '#f7faf9'; c.beginPath(); c.roundRect(0, 0, w, h, 10); c.fill();
  c.fillStyle = '#1b8a7a'; c.fillRect(0, 0, w, 30); c.fillStyle = '#ffffff'; c.font = '800 13px "Avenir Next Condensed",sans-serif'; c.textAlign = 'center'; c.fillText('DODO GENOMICS', w / 2, 20);
  c.fillStyle = '#c9d1d3'; c.beginPath(); c.arc(w / 2, 62, 17, 0, TAU); c.fill();
  c.fillStyle = '#14262a'; for (let i = 0; i < 14; i++) c.fillRect(14 + i * 5, 94, i % 3 ? 2 : 3, 20);
}));
const badgeMat = () => BADGE_M || (BADGE_M = new THREE.MeshStandardMaterial({ map: badgeTex(), roughness: .6 }));

// 袖子单独一种材质（白大褂的白），腿还是裤子色（makeBlock 的腿和手臂共用 colS）
function sleeves(C, col) { const m = mat(col, { rough: .7 }); for (const a of C.arms) a.children[0].material = m; }

// —— 白大褂：下半身一件白外套（领口 V 字露出里面的衣服）+ 衣摆盖过腿根 + 两个口袋（一个插着笔）+ 一排扣子 + 挂绳工牌 ——
// o：{ inner 里面衣服的颜色, h 外套高（占身体比例）, hem 衣摆往下多长, open 敞开（领口 V 更宽、不扣扣子）, pen 笔的颜色, badge }
function labCoat(C, o = {}) {
  const { W, H, D, L } = C.o, h = H * (o.h ?? .5), y = L + h / 2, z = D / 2, g = new THREE.Group(); C.body.add(g); C.acc.outfit = g;
  const cm = mat(o.col || COAT, { rough: .7 }), cd = mat(COAT_D, { rough: .7 });
  add(g, rbox(W + .07, h, D + .07, Math.min(.14, (C.o.r ?? .12) + .02), cm), 0, y, 0);
  const hem = o.hem ?? Math.min(.24, L * .55);
  if (hem > .02) add(g, rbox(W + .1, hem, D + .1, .03, cm), 0, L - hem / 2 + .01, 0);   // 衣摆：盖住腿根
  const vw = o.open ? .34 : .22;
  add(g, rbox(W * vw, h * .98, .02, .01, mat(o.inner || '#2b3a55', { rough: .75 })), 0, y + h * .01, z + .04);   // 里面的衣服
  for (const s of [-1, 1]) { const lp = add(g, rbox(W * .16, h * 1.02, .026, .01, cd), s * W * (vw / 2 + .05), y, z + .048); lp.rotation.z = s * (o.open ? .22 : .3); }
  if (!o.open) for (let i = 0; i < 3; i++) add(g, new THREE.Mesh(new THREE.SphereGeometry(Math.max(.024, W * .014), 8, 6), mat('#c9d1d3')), W * (vw / 2 + .02), L + h * (.15 + i * .2), z + .05);
  for (const s of [-1, 1]) add(g, rbox(W * .2, h * .2, .02, .01, cd), s * W * .3, L + h * .22, z + .05);   // 口袋
  if (o.pen !== false) { const p = add(g, rbox(.035, .16, .035, .01, mat(o.pen || '#1b8a7a', { rough: .4 })), -W * .26, L + h * .36, z + .06); p.rotation.z = .1; }
  if (o.badge !== false) {   // 挂绳 + 工牌（挂在胸前左边，画面右侧）
    const bs = Math.min(.26, W * .12), b = new THREE.Mesh(new THREE.PlaneGeometry(bs * .75, bs), badgeMat()); add(g, b, W * .27, L + h * .55, z + .062);
    add(g, rbox(.014, h * .36, .012, .004, mat(TEAL, { rough: .5 })), W * .27, L + h * .55 + bs * .5 + h * .17, z + .058);
  }
  return g;
}
const skin = (C, s) => { C.M.color.set(s); C.baseCol.set(s); };
// 护目镜（推在头顶 / 戴在眼睛上）：青绿框 + 透明镜片 + 一根绑带
function goggles(C, { onEyes = false, col = TEAL } = {}) {
  const { W, H, D, L } = C.o, g = new THREE.Group(), fm = mat(col, { rough: .35 }), lens = new THREE.MeshStandardMaterial({ color: '#d8f4ff', transparent: true, opacity: .35, roughness: .05 });
  const fw = W * .62, fh = Math.min(.36, H * .22);
  add(g, rbox(fw, fh, .1, .06, fm), 0, 0, 0); const ln = add(g, rbox(fw * .9, fh * .72, .03, .04, lens), 0, 0, .05); ln.castShadow = false;
  add(g, rbox(W + .08, .07, D + .08, .03, mat('#24363a', { rough: .6 })), 0, 0, -D / 2 + .02);   // 绑带
  if (onEyes) g.position.set(0, L + H * (1 - (C.o.eyeY ?? .37)), D / 2 + .04);
  else { g.position.set(0, top(C) + .06, D * .18); g.rotation.x = -.35; }
  C.body.add(g); C.acc.glasses = g; return g;
}

// =================================================================================
// 成员
// =================================================================================
// Dodo：还是那个橙色本尊，换上白大褂，头顶推着一副青绿护目镜
export function genDodo() {
  const C = makeBlock({ W: 2.9, H: 1.96, D: 1.5, L: .5, col: '#d97757', colS: '#3a3f47', r: .14 });
  sleeves(C, COAT); labCoat(C, { inner: '#c4643f', h: .46, pen: '#ff9a4a' }); goggles(C);
  return done(C);
}
// Dr. Greta Lindqvist · 首席科学家「The PI」：银色波波头、金色半月眼镜挂着串珠链、长白大褂里是海军蓝；手里一本黑色皮面实验记录本
export function genGreta() {
  const C = makeBlock({ W: 2.9, H: 1.96, D: 1.5, L: .5, col: '#efd3c3', colS: '#2b3a55', shine: true, lashes: true, r: .16 });
  sleeves(C, COAT); labCoat(C, { inner: '#2b3a55', h: .5, hem: .3, pen: '#c9a25a' });
  hair(C, { col: '#d9dade', top: .3, fringe: .3, fringeW: .66, part: .16, sides: .98 });
  const gl = glasses(C, '#b08d57', { r: .28 });
  const chain = new THREE.Mesh(new THREE.TorusGeometry(C.o.W * .3, .014, 4, 28, Math.PI), mat('#c9a25a', { rough: .3, metalness: .6 })); chain.rotation.z = Math.PI; chain.position.set(0, .5 + 1.96 * .63 - .02, 1.5 / 2 + .05); gl.add(chain);   // 眼镜链
  const nb = new THREE.Group(); nb.add(rbox(.5, .66, .09, .03, mat('#16181c', { rough: .55 }))); { const band = rbox(.03, .68, .1, .01, mat('#8a2f2f')); band.position.x = .16; nb.add(band); const pg = rbox(.46, .6, .02, .01, mat('#f4efe2')); pg.position.z = -.05; nb.add(pg); }
  nb.position.set(-.34, .02, .32); nb.rotation.z = .5; C.arms[0].add(nb); C.acc.prop = nb;
  return done(C);
}
// Tomás Ferreira · 结构生物学「Fold」：个子小、深色卷发、红蓝 3D 眼镜、蓝色丁腈手套；手里一个球棍分子模型（一小段螺旋）
export function genTomas() {
  const C = makeBlock({ W: 1.4, H: 1.18, D: 1.0, L: .26, legW: .16, col: '#d9a27a', colS: '#33414f', armW: .24, armH: .24, eyeGap: .2, eyeY: .41, eyeS: .62, r: .18 });
  sleeves(C, '#4a7fd8'); labCoat(C, { inner: '#2a9d8f', h: .5, hem: .12, pen: '#ff5a5a' });
  hair(C, { col: '#2a1c16', top: .14, fringe: .1, fringeW: .9, sides: .3 });
  { const hm = mat('#2a1c16', { rough: .8 }), T = top(C); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU, r = .44; const s = add(C.acc.hair, new THREE.Mesh(new THREE.SphereGeometry(.17, 8, 6), hm), Math.cos(a) * r * .9, T + .12 + (i % 2) * .05, Math.sin(a) * r * .6); s.castShadow = false; } }   // 卷发
  { const g = new THREE.Group(), fm = mat('#16181c', { rough: .4 }), ey = C.o.L + C.o.H * (1 - .41), ex = C.o.W * .2;   // 红蓝 3D 眼镜
    add(g, rbox(C.o.W * .78, .2, .05, .03, fm), 0, ey, C.o.D / 2 + .05);
    for (const [s, col] of [[-1, '#ff3a4a'], [1, '#3ad8ff']]) add(g, new THREE.Mesh(new THREE.PlaneGeometry(.24, .13), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: .8 })), s * ex, ey, C.o.D / 2 + .08);
    C.body.add(g); C.acc.glasses = g; }
  const mol = new THREE.Group(), cols = ['#ff5a5a', '#5aa8ff', '#f2f4f4', '#3a3f47'];   // 球棍模型：一小段 α 螺旋
  let prev = null; for (let i = 0; i < 8; i++) { const a = i * 1.75, p = new THREE.Vector3(Math.cos(a) * .12, i * .07 - .25, Math.sin(a) * .12); const b = new THREE.Mesh(new THREE.SphereGeometry(.055, 10, 8), mat(cols[i % 4], { rough: .3 })); b.position.copy(p); mol.add(b);
    if (prev) { const st = new THREE.Mesh(new THREE.CylinderGeometry(.015, .015, p.distanceTo(prev), 5), mat('#c9d1d3')); st.position.copy(p).add(prev).multiplyScalar(.5); st.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), p.clone().sub(prev).normalize()); mol.add(st); } prev = p; }
  mol.position.set(-.32, .1, .26); C.arms[0].add(mol); C.acc.prop = mol;
  return done(C);
}
// Hana Kobayashi · 文献研究「Footnote」：芥末黄开衫 + 敞开的白大褂、大圆玳瑁眼镜、低马尾、耳后一支铅笔；抱着一摞贴满彩色标签的论文
export function genHana() {
  const C = makeBlock({ W: 1.8, H: 1.46, D: 1.2, L: .3, legW: .18, col: '#f1d0b5', colS: '#4a4f5a', armW: .34, armH: .34, eyeS: .8, r: .14 });
  sleeves(C, COAT); labCoat(C, { inner: '#d9a52a', h: .5, open: true, hem: .16, pen: '#5aa8ff' });
  // 头发 + 铅笔放在 acc.cap 里（main.js 会让 diandian 工位的 cap 跟着节奏轻轻晃）
  const T = top(C), hm = mat('#2a1d1a', { rough: .5 }), cap = new THREE.Group(); C.body.add(cap); C.acc.cap = cap;
  add(cap, rbox(C.o.W + .05, .22, C.o.D + .05, .1, hm), 0, T + .05, 0);
  add(cap, rbox(C.o.W * .94, .16, .1, .04, hm), 0, T - .08, C.o.D / 2 + .02);
  for (const s of [-1, 1]) add(cap, rbox(.1, .55, C.o.D * .9, .04, hm), s * (C.o.W / 2 + .03), T - .27, -.02);
  { const t = add(cap, rbox(.2, .5, .2, .09, hm), 0, T - .28, -C.o.D / 2 - .1); t.rotation.x = .2; }
  { const p = new THREE.Group(); p.add(rbox(.05, .42, .05, .015, mat('#f2c230', { rough: .5 }))); const er = rbox(.055, .07, .055, .015, mat('#ff8aa0')); er.position.y = .23; p.add(er); p.position.set(C.o.W / 2 + .1, T - .05, .1); p.rotation.set(.3, 0, -.9); cap.add(p); }
  glasses(C, '#7a4a2a', { r: .34 });
  const st = new THREE.Group(), tab = ['#ffd84a', '#ff6fa8', '#5aa8ff', '#5be38a'];   // 一摞论文 + 彩色标签
  for (let i = 0; i < 5; i++) { const sh = rbox(.62, .025, .46, .005, mat(i % 2 ? '#f4f1e8' : '#ffffff', { rough: .9 })); sh.position.set((i % 2) * .02, i * .028, 0); sh.rotation.y = (i - 2) * .04; st.add(sh); const tb = rbox(.07, .02, .05, .005, mat(tab[i % 4])); tb.position.set(.32, i * .028, -.12 + i * .06); st.add(tb); }
  st.position.set(.3, -.05, .34); st.rotation.set(1.2, 0, .2); C.arms[1].add(st); C.acc.prop = st;
  return done(C);
}
// SEQ-9 · 测序平台「Basecaller」：白色亮面仪器机身的机器人（Eva 同一副骨架：悬浮、双键盘、飞去充电）、弧形黑玻璃面罩里滚碱基、
// 胸前一道青绿灯条 + 一个 8 lane 的流动槽仓门、天线头是一颗小灯
export function genSeq9() {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const shell = mat('#eef2f1', { rough: .25 }), side = mat('#c9d1d3', { rough: .4 }), trim = mat(TEAL, { rough: .35, emissive: new THREE.Color('#1fbfa8'), emissiveIntensity: .45 });
  const torso = rboxHi(2.4, 2.8, 1.7, .5, shell); torso.position.y = 1.4; body.add(torso);
  add(body, rbox(2.46, .5, 1.76, .1, side), 0, .38, 0);                                         // 底座灰
  const visor = rboxHi(1.8, 1.12, .12, .34, mat('#0b1418', { rough: .15 })); visor.position.set(0, 1.92, .82); body.add(visor);
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 160; const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.0), basic('#ffffff', { map: tex, transparent: true })); face.position.set(0, 1.92, .89); body.add(face);
  add(body, rbox(1.9, .07, .05, .02, trim), 0, 1.18, .86);                                      // 胸前灯条（像测序仪正面那道）
  { const fc = new THREE.Mesh(new THREE.PlaneGeometry(1.0, .34), basic('#ffffff', { map: textTex(192, 64, (c, w, h) => { c.fillStyle = '#0d1a1e'; c.beginPath(); c.roundRect(0, 0, w, h, 10); c.fill(); c.strokeStyle = '#3fe0c8'; c.lineWidth = 2; for (let i = 0; i < 8; i++) { c.globalAlpha = .45 + (i % 3) * .2; c.beginPath(); c.moveTo(14, 10 + i * 6.2); c.lineTo(w - 14, 10 + i * 6.2); c.stroke(); } c.globalAlpha = 1; c.fillStyle = '#9fb8bc'; c.font = '700 10px Menlo,monospace'; c.fillText('FLOW CELL', 14, h - 4); }) }));
    fc.position.set(0, .82, .86); body.add(fc); }
  add(body, new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, .5, 8), side), 0, 3.05, 0);
  const bulb = add(body, new THREE.Mesh(new THREE.SphereGeometry(.15, 14, 10), mat('#5be38a', { emissive: new THREE.Color('#2fcf6a'), emissiveIntensity: .7 })), 0, 3.35, 0);
  const arms = [];
  for (const sx of [-1, 1]) { const p = new THREE.Group(); p.position.set(sx * 1.32, 1.3, 0); const a = rboxHi(.38, .74, .38, .18, shell); a.position.y = -.2; p.add(a); const cuff = rbox(.4, .08, .4, .04, trim); cuff.position.y = -.5; p.add(cuff); body.add(p); arms.push(p); }
  const glow = new THREE.Mesh(new THREE.CircleGeometry(.9, 32), basic(TEAL, { transparent: true, opacity: .45, depthWrite: false })); glow.rotation.x = -Math.PI / 2; glow.position.y = .02; root.add(glow);
  const blob = new THREE.Mesh(new THREE.CircleGeometry(1, 32), basic('#000000', { transparent: true, opacity: .16, depthWrite: false })); blob.rotation.x = -Math.PI / 2; blob.scale.set(1.2, .9, 1); blob.position.y = .01; root.add(blob);
  return { root, body, arms, face: { cv, ctx: cv.getContext('2d'), tex }, glow, kind: 'eva', acc: { bulb }, ink: TEAL,
    code: ['basecall(cycle)', 'A C G T  A C G T', 'demux(lanes=8)', 'qc.q30(reads)', 'align(GRCh38)', 'write(fastq.gz)'] };
}
// Elias Brandt · 质量与合规「Sign-off」（数据质控 · 伦理合规）：高个子、白大褂扣到最上面、森林绿领结、整齐的灰发侧分、细框方眼镜；手里一块写字夹板
export function genElias() {
  const C = makeBlock({ W: 1.9, H: 3.4, D: 1.3, L: .44, legW: .2, col: '#e3c0a8', colS: '#3a4048', eyeY: .3, eyeS: .62, eyeGap: .2, r: .1 });
  sleeves(C, COAT); const g = labCoat(C, { inner: '#e8ecee', h: .6, hem: .26, pen: '#2f6b4f' });
  { const bw = new THREE.Group(); for (const s of [-1, 1]) { const w = shadowy(new THREE.Mesh(new THREE.ConeGeometry(.1, .22, 4), mat('#2f6b4f', { rough: .4 }))); w.rotation.z = s * Math.PI / 2; w.position.x = s * .11; bw.add(w); } add(bw, new THREE.Mesh(new THREE.SphereGeometry(.05, 8, 6), mat('#2f6b4f')), 0, 0, 0); add(g, bw, 0, .44 + 3.4 * .6 - .08, 1.3 / 2 + .08); }
  hair(C, { col: '#9a9a9e', top: .2, fringe: .12, fringeW: .7, part: -.15, sides: .45 });
  glasses(C, '#3a3f45', { r: .24, round: false });
  const cb = new THREE.Group(); cb.add(rbox(.56, .74, .03, .02, mat('#8a6a44', { rough: .7 })));
  { const pg = new THREE.Mesh(new THREE.PlaneGeometry(.5, .6), new THREE.MeshStandardMaterial({ roughness: .9, map: textTex(80, 96, (c, w, h) => { c.fillStyle = '#fbfaf6'; c.fillRect(0, 0, w, h); c.fillStyle = '#14262a'; c.font = '700 9px Menlo,monospace'; c.fillText('QC · ETHICS', 6, 12); for (let i = 0; i < 6; i++) { c.strokeStyle = '#1b8a7a'; c.lineWidth = 2; c.strokeRect(6, 22 + i * 12, 7, 7); c.beginPath(); c.moveTo(7, 26 + i * 12); c.lineTo(10, 28 + i * 12); c.lineTo(14, 22 + i * 12); c.stroke(); c.fillStyle = '#8a9498'; c.fillRect(18, 24 + i * 12, 40 - (i % 2) * 12, 3); } }) })); pg.position.z = .02; cb.add(pg);
    const clip = rbox(.22, .08, .05, .02, mat('#b8c0c6', { rough: .3, metalness: .7 })); clip.position.set(0, .36, .03); cb.add(clip); }
  cb.position.set(.62, .28, .42); cb.rotation.set(-.3, 0, .25); C.arms[1].add(cb); C.acc.prop = cb;
  return done(C);
}
// Lucía Paredes · 实验员「Pipette」：最小只；透明护目镜（青绿框）戴在眼睛上、紫色丁腈手套、发髻；手里一支 8 道移液器
export function genLucia() {
  const C = makeBlock({ W: 1.12, H: .98, D: .8, L: .18, legW: .12, col: '#d6a07a', colS: '#3a3f47', armW: .2, armH: .2, eyeGap: .25, eyeY: .4, eyeS: .55, shine: true, blush: true, r: .16 });
  sleeves(C, '#7b5cd6'); labCoat(C, { inner: '#e85a8a', h: .5, hem: .08, pen: false });
  hair(C, { col: '#3a2216', top: .15, fringe: .12, fringeW: .9, bun: .2 });
  goggles(C, { onEyes: true });
  const pp = new THREE.Group(), gm = mat('#d9e1df', { rough: .4 });   // 8 道移液器：把手 + 横排枪头座 + 8 个白枪头 + 橙色按钮
  pp.add(rbox(.12, .5, .12, .04, gm)); { const bar = rbox(.5, .07, .08, .02, gm); bar.position.y = -.28; pp.add(bar); for (let i = 0; i < 8; i++) { const tp = new THREE.Mesh(new THREE.ConeGeometry(.02, .14, 6), mat('#f7faf9', { rough: .3 })); tp.rotation.x = Math.PI; tp.position.set(-.21 + i * .06, -.39, 0); pp.add(tp); } const btn = rbox(.08, .08, .08, .02, mat('#ff8a3a')); btn.position.y = .29; pp.add(btn); }
  pp.position.set(.3, .05, .26); pp.rotation.z = .25; C.arms[1].add(pp); C.acc.prop = pp;
  return done(C);
}
// Kwame Asante · 计算集群「Node Zero」：最大只；炭灰连帽衫（胸前青绿 NODE 0 补丁）、毛线帽上一颗小灯、脖子上挂着大耳机；永远在打盹
export function genKwame() {
  const C = makeBlock({ W: 4.0, H: 2.9, D: 2.0, L: .4, legW: .34, col: '#7a4a2e', colS: '#2e333b', eyeS: .9, eyeGap: .2, r: .14 });
  sleeves(C, '#3a3f47');
  { const { W, H, D, L } = C.o, h = H * .52, g = new THREE.Group(), hm = mat('#3a3f47', { rough: .85 }); C.body.add(g); C.acc.outfit = g;
    add(g, rbox(W + .06, h, D + .06, .16, hm), 0, L + h / 2, 0);
    const hood = shadowy(new THREE.Mesh(new THREE.TorusGeometry(W * .3, .2, 8, 24, Math.PI), hm)); add(g, hood, 0, L + h - .02, -D * .34);
    for (const s of [-1, 1]) add(g, new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, h * .5, 6), mat('#e8ecee')), s * W * .1, L + h * .72, D / 2 + .05);
    add(g, rbox(W * .5, h * .3, .04, .05, mat('#33383f', { rough: .85 })), 0, L + h * .28, D / 2 + .05);
    const pt = new THREE.Mesh(new THREE.PlaneGeometry(.62, .3), new THREE.MeshStandardMaterial({ roughness: .8, map: textTex(124, 60, (c, w, h2) => { c.fillStyle = '#1b8a7a'; c.beginPath(); c.roundRect(0, 0, w, h2, 10); c.fill(); c.fillStyle = '#eafffa'; c.font = '800 26px "Avenir Next Condensed",sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('NODE 0', w / 2, h2 / 2 + 1); }) }));
    add(g, pt, -W * .27, L + h * .72, D / 2 + .052); }
  const cap = new THREE.Group(), km = mat('#2a5c58', { rough: .95 });   // 深青毛线帽 + 一颗青绿小灯（acc.cap：打盹时随呼吸晃）
  add(cap, shadowy(new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.5, .8, 28, 1, true), km)), 0, .36, 0);
  add(cap, shadowy(new THREE.Mesh(new THREE.SphereGeometry(1.25, 24, 10, 0, TAU, 0, Math.PI / 2), km)), 0, .75, 0).scale.y = .42;
  add(cap, new THREE.Mesh(new THREE.TorusGeometry(1.52, .18, 10, 30), mat('#24504c', { rough: .95 })), 0, .02, 0).rotation.x = Math.PI / 2;
  add(cap, new THREE.Mesh(new THREE.SphereGeometry(.16, 12, 8), mat('#bafff2', { emissive: new THREE.Color(TEAL), emissiveIntensity: .9 })), 0, 1.3, 0);
  cap.position.y = .4 + 2.9 - .05; C.body.add(cap); C.acc.cap = cap;
  const ph = new THREE.Group(), dark = mat('#1b1d22', { rough: .35 });   // 挂在脖子上的大耳机
  add(ph, shadowy(new THREE.Mesh(new THREE.TorusGeometry(1.15, .07, 8, 28, Math.PI), dark)), 0, 0, 0).rotation.x = -Math.PI / 2 * .6;
  for (const s of [-1, 1]) { const cup = shadowy(new THREE.Mesh(new THREE.CylinderGeometry(.34, .34, .22, 20), dark)); cup.rotation.z = Math.PI / 2; add(ph, cup, s * 1.15, -.1, .2); }
  ph.position.set(0, .4 + 2.9 * .52 + .05, .35); C.body.add(ph); C.acc.phones = ph;
  return done(C);
}
// Yusuf Demir · 生物信息学「Pipeline」：圆点眼；橄榄绿连帽衫外罩敞开的白大褂、粗黑框眼镜、一撮小胡子；手里一只小黄鸭（橡皮鸭调试法）
export function genYusuf() {
  const C = makeBlock({ W: 2.1, H: 1.76, D: 1.4, L: .32, legW: .22, col: '#c98e64', colS: '#3a3f47', eyeType: 'dot', eyeS: .8, r: .12 });
  sleeves(C, COAT); labCoat(C, { inner: '#5f6b3a', h: .5, open: true, hem: .18, pen: '#a8e05a' });
  hair(C, { col: '#1d1514', top: .22, fringe: .12, fringeW: .96 });
  glasses(C, '#111214', { r: .3, round: false });
  add(C.acc.outfit, rbox(.42, .12, .06, .04, mat('#1d1514')), 0, .32 + 1.76 * .5, 1.4 / 2 + .03);   // 小胡子
  const dk = new THREE.Group(), y = mat('#ffd84a', { rough: .45 });
  { const b = new THREE.Mesh(new THREE.SphereGeometry(.17, 12, 10), y); b.scale.set(1.2, .85, 1); dk.add(b); const h = new THREE.Mesh(new THREE.SphereGeometry(.11, 12, 10), y); h.position.set(.12, .15, 0); dk.add(h); const bk = new THREE.Mesh(new THREE.ConeGeometry(.04, .1, 8), mat('#ff8a3a')); bk.rotation.z = -Math.PI / 2; bk.position.set(.25, .14, 0); dk.add(bk); for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(.018, 6, 5), mat('#14161a')); e.position.set(.19, .19, s * .06); dk.add(e); } }
  dk.position.set(-.36, .14, .3); C.arms[0].add(dk); C.acc.prop = dk;
  return done(C);
}

// 基因团队的工位 → 角色构建函数
export const GEN_MAKERS = { dodo: genDodo, mireya: genGreta, cici: genTomas, diandian: genHana, eva: genSeq9, grey: genElias, xiaoshan: genLucia, bully: genKwame, size: genYusuf };
