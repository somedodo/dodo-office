// teams/space-crew.js — 太空团队 Dodo Orbital（任务控制 + 在轨值班）的角色（3D）。全部基于现有的圆角方块骨架（cast3d.makeBlock / Eva 那副机器人骨架），
// 工位、站位、走位、键盘、敲法都和别的团队同一套 —— 每个人的身体尺寸照坐同一个工位的原成员来（桌子高度、键盘、沙发 / 睡袋座位都对得上），只换人。
// Evan 的规矩：Q 版、软萌；头部全盖住、不露头发（头发模型质感差）—— 所以人人头上是头盔 / 通讯帽（Snoopy cap）/ 兜帽 / 头巾 / 毛线帽，没有一根头发。
// 「一眼看得出是另一家公司」：人人下半身一件舱内工装（IVA 连体服：白 / 海军蓝 / 橙色点缀，拉链 + 立领 + 腰带）+ 胸前同一枚圆形任务徽章（DODO ORBITAL，轨道椭圆 + 小卫星）+ 一条海军蓝名牌布条。
// Dodo 还是 Dodo（同一个橙色本尊）：今天是飞行总监 —— 单耳通讯耳机 + 海军蓝飞行总监马甲，总调度，Claude 拍板。
import * as THREE from 'three';
import { makeBlock, mat, rbox as rboxHi, makeMireya } from '../cast3d.js';
import { textTex, shadowy } from '../props3d.js';
import { done, merge, glasses, rboxLo as rbox, addAt as add, basicMat as basic, topOf as top } from './finance-crew.js';

const TAU = Math.PI * 2;
const NAVY = '#1f2a44', NAVY2 = '#2c3b5e', ORANGE = '#ff6a1f', WHITE = '#eef1f5', METAL = '#c9d1da';

// —— 任务徽章（大家共用一张贴图）：海军蓝圆底、白边、橙色轨道椭圆 + 一颗小卫星 + DODO / ORBITAL ——
let PATCH_M = null;
const patchMat = () => PATCH_M || (PATCH_M = new THREE.MeshStandardMaterial({ roughness: .75, alphaTest: .5, map: textTex(128, 128, (c, w, h) => {
  c.fillStyle = '#f4f6f8'; c.beginPath(); c.arc(64, 64, 62, 0, TAU); c.fill();
  c.fillStyle = NAVY; c.beginPath(); c.arc(64, 64, 56, 0, TAU); c.fill();
  c.fillStyle = '#3f7fd8'; c.beginPath(); c.arc(64, 70, 17, 0, TAU); c.fill();   // 地球
  c.strokeStyle = ORANGE; c.lineWidth = 5; c.beginPath(); c.ellipse(64, 68, 40, 15, -.35, 0, TAU); c.stroke();   // 轨道
  c.fillStyle = '#ffffff'; c.fillRect(92, 45, 10, 7); c.fillRect(86, 47, 5, 3); c.fillRect(103, 47, 5, 3);   // 小卫星
  c.fillStyle = '#ffffff'; c.font = '800 15px "Avenir Next Condensed",sans-serif'; c.textAlign = 'center'; c.fillText('DODO', 64, 33); c.fillText('ORBITAL', 64, 108);
}) }));
// 名牌布条（每人一条：海军蓝底 + 白字姓 + 左边一小块橙色）
const tapeMat = name => new THREE.MeshStandardMaterial({ roughness: .8, map: textTex(160, 44, (c, w, h) => {
  c.fillStyle = NAVY; c.beginPath(); c.roundRect(0, 0, w, h, 6); c.fill(); c.fillStyle = ORANGE; c.fillRect(6, 8, 10, h - 16);
  c.fillStyle = '#f4f6f8'; c.font = '800 28px "Avenir Next Condensed",sans-serif'; c.textBaseline = 'middle'; c.textAlign = 'center'; c.fillText(name, w / 2 + 8, h / 2 + 2);
}) });

// —— 舱内工装（下半身）：kind = 'coverall' | 'vest' | 'bomber' | 'parka' | 'lab' ——
// o：{ col 主色, col2 立领 / 罗纹 / 镶边, h 占身体比例, kind, name 名牌字, belt 腰带色 }
function suit(C, o) {
  const { W, H, D, L } = C.o, h = H * (o.h ?? .46), y = L + h / 2, z = D / 2, g = new THREE.Group(); C.body.add(g); C.acc.outfit = g;
  const jm = mat(o.col, { rough: .8 }), m2 = mat(o.col2 || NAVY, { rough: .8 }), k = o.kind || 'coverall';
  add(g, rbox(W + .06, h, D + .06, Math.min(.14, (C.o.r ?? .12) + .02), jm), 0, y, 0);
  const zip = () => add(g, rbox(.035, h * .9, .02, .01, mat(METAL, { rough: .3, metalness: .6 })), W * .03, y, z + .04);
  if (k === 'coverall' || k === 'parka') {
    zip();
    add(g, rbox(W * .56, .1, D * .7, .04, m2), 0, L + h + .01, .02);   // 立领
    add(g, rbox(W + .1, .1, D + .1, .04, mat(o.belt || NAVY, { rough: .8 })), 0, L + h * .2, 0);   // 腰带
    add(g, rbox(.16, .1, .05, .02, mat(METAL, { rough: .3, metalness: .6 })), W * .03, L + h * .2, z + .06);   // 腰带扣
  }
  if (k === 'parka') {   // 反光条：两圈银灰 + 橙边（飞行安全，远远一眼认出来）
    const ref = mat('#dfe6ee', { rough: .3, metalness: .5 }), or = mat(ORANGE, { rough: .7 });
    for (const yy of [.42, .66]) { add(g, rbox(W + .09, .08, D + .09, .03, ref), 0, L + h * yy, 0); add(g, rbox(W + .085, .13, D + .085, .03, or), 0, L + h * yy, 0); }
  }
  if (k === 'vest') {   // 飞行总监马甲：海军蓝 + 前开襟露出橙色身子 + 两只胸袋 + 橙色滚边
    add(g, rbox(W * .14, h * .84, .02, .01, mat(C.o.col, { rough: .55 })), 0, y + h * .07, z + .036);
    for (const s of [-1, 1]) { add(g, rbox(.05, h * .84, .03, .01, mat(ORANGE, { rough: .7 })), s * W * .08, y + h * .07, z + .045); add(g, rbox(W * .2, h * .26, .04, .03, m2), s * W * .3, L + h * .36, z + .045); }
  }
  if (k === 'bomber') {   // 飞行夹克：拉链 + 罗纹立领 / 下摆（橙）+ 左袖口袋
    zip();
    add(g, rbox(W * .6, .12, D * .72, .05, m2), 0, L + h + .01, .02);
    add(g, rbox(W + .1, .12, D + .1, .05, m2), 0, L + .06, 0);
  }
  if (k === 'lab') {   // 白大褂（套在海军蓝工装外面）：前面一道海军蓝缝 + 两片斜驳领 + 两只下兜
    add(g, rbox(W * .14, h * .98, .02, .01, mat(NAVY, { rough: .7 })), 0, y, z + .036);
    for (const s of [-1, 1]) { const lp = add(g, rbox(W * .14, h * .5, .025, .01, mat('#d6dce4', { rough: .7 })), s * W * .12, L + h * .74, z + .045); lp.rotation.z = s * .3; add(g, rbox(W * .22, h * .2, .04, .03, mat('#dfe4ea', { rough: .8 })), s * W * .27, L + h * .22, z + .045); }
  }
  // 任务徽章（右胸 = 画面右）+ 名牌布条（左胸 = 画面左）
  const ps = Math.min(.34, W * .17); add(g, new THREE.Mesh(new THREE.CircleGeometry(ps / 2, 20), patchMat()), W * .25, L + h * .6, z + .052);
  if (o.name) { const tw = Math.min(.62, W * .3); add(g, new THREE.Mesh(new THREE.PlaneGeometry(tw, tw * .275), tapeMat(o.name)), -W * .25, L + h * .66, z + .052); }
  return g;
}
// 毛线帽（acc.cap：Leo 的帽子派活时跟着节拍晃、Otto 的跟着呼吸晃）
function beanie(C, col, { fold = null, y = -.04, s = 1, parent = null } = {}) {
  const { W, D } = C.o, g = parent || new THREE.Group(), m = mat(col, { rough: .95 });
  add(g, rbox(W * .92 * s, .34 * s, D * .92 * s, .12, m), 0, .15 * s, 0);
  add(g, rbox(W * .98 * s, .14 * s, D * .98 * s, .06, mat(fold || col, { rough: .95 })), 0, .02, 0);
  if (!parent) { g.position.set(0, top(C) + y, 0); C.body.add(g); C.acc.cap = g; }
  return g;
}
// 头戴通讯耳机（一侧或两侧耳罩 + 麦克风杆伸到嘴前）
function headset(C, { two = false, col = '#2a3038', mic = ORANGE, hy = null, r = null, sy = 1 } = {}) {   // sy：头箍压扁（宽方块头上贴着头顶走，不要高高拱起）
  const hs = new THREE.Group(), dk = mat(col, { rough: .4 }), R = r ?? C.o.W * .55;
  add(hs, shadowy(new THREE.Mesh(new THREE.TorusGeometry(R, .04, 8, 24, Math.PI), dk)), 0, 0, 0).scale.y = sy;
  for (const s of two ? [-1, 1] : [-1]) add(hs, new THREE.Mesh(new THREE.CylinderGeometry(.13, .13, .12, 16), dk), s * R, 0, 0).rotation.z = Math.PI / 2;
  hs.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(-R, -.05, 0), new THREE.Vector3(-R + .02, -.3, .3), new THREE.Vector3(-R * .5, -.42, C.o.D * .32 + .06)]), 10, .022, 5), dk));
  add(hs, new THREE.Mesh(new THREE.SphereGeometry(.06, 8, 6), mat(mic)), -R * .5, -.42, C.o.D * .32 + .06);
  hs.position.set(0, hy ?? top(C) - .22, 0); C.body.add(hs); C.acc.extra = hs; return hs;
}

// =================================================================================
// 成员
// =================================================================================
// Dodo · 飞行总监（Flight Director，总调度，Claude 拍板）—— 还是那个橙色本尊：海军蓝飞行总监马甲 + 单耳通讯耳机（橙色麦克风）
export function spaceDodo() {
  const C = makeBlock({ W: 2.9, H: 1.96, D: 1.5, L: .5, col: '#d97757', colS: NAVY, r: .14 });
  suit(C, { kind: 'vest', col: NAVY, col2: NAVY2, h: .44, name: 'FLIGHT' });
  headset(C, { r: 1.53, sy: .5, hy: C.o.L + C.o.H * .64 });   // 头箍顶 ≈ 头顶上方一点点
  return done(C);
}
// Amara Okoye · 指令长（Mission Commander）—— 白色指令长工装 + 白色头盔（金色面罩推到额头上、两侧海军蓝通讯接口、顶上一道海军蓝条 + 两颗金星），手里一本系着橙色魔术贴标签的程序手册
export function spaceAmara() {
  const C = makeBlock({ W: 2.9, H: 1.96, D: 1.5, L: .5, col: '#7a4a33', colS: '#dfe4ea', shine: true, lashes: true, r: .16 });
  const { W, D } = C.o;
  suit(C, { col: WHITE, col2: NAVY, belt: ORANGE, h: .46, name: 'OKOYE' });
  const hm = new THREE.Group(); C.body.add(hm); C.acc.hat = hm;
  const shell = mat('#f4f6f8', { rough: .35 }), navy = mat(NAVY, { rough: .5 });
  add(hm, rbox(W + .2, .56, D + .2, .26, shell), 0, .22, 0);   // 头盔壳：盖住头顶和四周
  add(hm, rbox(W * .88, .17, .07, .05, mat('#e0b040', { rough: .15, metalness: .85 })), 0, .2, (D + .2) / 2 + .02);   // 推上去的金色面罩
  add(hm, rbox(W * .94, .05, .05, .02, navy), 0, .09, (D + .2) / 2 + .03);   // 面罩下沿
  for (const s of [-1, 1]) { const ear = add(hm, new THREE.Mesh(new THREE.CylinderGeometry(.2, .2, .12, 18), navy), s * (W / 2 + .14), .12, 0); ear.rotation.z = Math.PI / 2; }
  add(hm, rbox(.2, .05, D + .24, .02, navy), 0, .51, 0);   // 顶上一道海军蓝条
  for (const zz of [-.25, .25]) add(hm, shadowy(new THREE.Mesh(new THREE.OctahedronGeometry(.07, 0), mat('#e0b040', { rough: .2, metalness: .8 }))), 0, .54, zz).scale.y = .35;   // 两颗金星
  hm.position.set(0, top(C) - .28, 0);
  // 程序手册（右手）：海军蓝封皮 + 三张橙色魔术贴标签
  const bk = new THREE.Group(); bk.add(rbox(.5, .64, .1, .03, mat(NAVY, { rough: .6 })));
  for (let i = 0; i < 3; i++) { const t = rbox(.1, .1, .11, .02, mat(i === 1 ? '#ffc93c' : ORANGE)); t.position.set(.27, .18 - i * .16, 0); bk.add(t); }
  bk.position.set(.4, .05, .3); bk.rotation.z = .25; C.arms[1].add(bk); C.acc.prop = bk; merge(bk);
  return done(C);
}
// Yuki Sato · 轨道力学（Orbital Mechanics）—— 小个子：「Snoopy」通讯帽（白色布面帽壳 + 橙色滚边 + 海军蓝侧片、两只黑耳罩 + 一根麦克风杆；不用棕色，免得看着像头发）+ 圆眼镜 + 白工装，手里一个小轨道模型（一个环 + 一颗卫星）
export function spaceYuki() {
  const C = makeBlock({ W: 1.4, H: 1.18, D: 1.0, L: .26, legW: .16, col: '#f6d7c3', colS: NAVY2, armW: .24, armH: .24, eyeGap: .2, eyeY: .41, eyeS: .62, blush: true, r: .18 });
  const { W, H, D } = C.o;
  suit(C, { col: NAVY2, col2: ORANGE, h: .44, name: 'SATO' });
  const cap = new THREE.Group(); C.body.add(cap); C.acc.cap = cap;
  const brown = mat(NAVY2, { rough: .85 }), cream = mat('#f2efe6', { rough: .7 }), blk = mat('#1b1d22', { rough: .5 });
  add(cap, rbox(W + .1, .3, D + .1, .14, cream), 0, .1, 0);   // 帽壳（白，布面）
  add(cap, rbox(W + .12, .06, D + .12, .03, mat(ORANGE, { rough: .7 })), 0, -.03, 0);   // 帽沿一圈橙色滚边
  add(cap, rbox(.08, .33, D + .12, .03, brown), 0, .12, 0);   // 顶上一道海军蓝缝线
  for (const s of [-1, 1]) { add(cap, rbox(.08, H * .42, D * .62, .04, brown), s * (W / 2 + .04), -H * .14, -.04); const cup = add(cap, new THREE.Mesh(new THREE.CylinderGeometry(.15, .15, .1, 16), blk), s * (W / 2 + .1), -H * .3, -.02); cup.rotation.z = Math.PI / 2; }
  cap.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(-W / 2 - .12, -H * .32, .04), new THREE.Vector3(-W / 2 - .06, -H * .48, D * .4), new THREE.Vector3(-W * .22, -H * .56, D / 2 + .08)]), 10, .018, 5), blk));
  add(cap, new THREE.Mesh(new THREE.SphereGeometry(.045, 8, 6), blk), -W * .22, -H * .56, D / 2 + .08);
  cap.position.set(0, top(C) - .08, 0);
  glasses(C, '#2a2a30', { r: .2 });
  // 小轨道模型（左手）：一颗小地球 + 一个斜着的橙色环 + 环上一颗白色小卫星
  const om = new THREE.Group(); add(om, new THREE.Mesh(new THREE.SphereGeometry(.09, 12, 8), mat('#3f7fd8', { rough: .5 })), 0, 0, 0);
  const ring = add(om, new THREE.Mesh(new THREE.TorusGeometry(.2, .014, 6, 28), mat(ORANGE, { rough: .5 })), 0, 0, 0); ring.rotation.set(1.2, .3, 0);
  add(om, rbox(.06, .04, .04, .01, mat('#f4f6f8')), .2, .02, .02);
  om.position.set(-.36, .12, .25); C.arms[0].add(om); C.acc.prop = om; merge(om);
  return done(C);
}
// Leo Marchetti · CAPCOM（地面唯一和乘组通话的人）—— 海军蓝毛线帽（橙色翻边）+ 双耳通讯耳机 + 海军蓝飞行夹克（橙色罗纹）
export function spaceLeo() {
  const C = makeBlock({ W: 1.8, H: 1.46, D: 1.2, L: .3, legW: .18, col: '#e0b48e', colS: NAVY, armW: .34, armH: .34, eyeS: .8, r: .14 });
  suit(C, { kind: 'bomber', col: NAVY, col2: ORANGE, h: .46, name: 'CAPCOM' });
  beanie(C, '#34446a', { fold: ORANGE, y: -.1, s: 1.0 });
  headset(C, { two: true, r: C.o.W * .56, sy: .58, hy: top(C) - .26, mic: '#ffc93c' });
  return done(C);
}
// CASE-3 · 制导导航（GNC）—— 白色机器人（和 Eva 同一副骨架：悬浮、双键盘、飞去充电），海军蓝胸板 + 橙色腰线、头顶一副橙色陀螺仪环套着天线灯、背上两个姿控喷嘴、侧面一只星敏感器镜头；眼睛里滚的是制导代码
export function spaceCase() {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const shell = mat('#eef2f6', { rough: .32 }), navy = mat(NAVY, { rough: .45 }), or = mat(ORANGE, { rough: .4 });
  const torso = rboxHi(2.4, 2.8, 1.7, .56, shell); torso.position.y = 1.4; body.add(torso);
  const X = new THREE.Group(); body.add(X);   // 小件合批
  add(X, rbox(2.44, .1, 1.74, .04, or), 0, .55, 0);   // 橙色腰线
  add(X, rbox(1.3, .62, .08, .1, navy), 0, .98, .83);   // 胸板
  const visor = rboxHi(1.72, 1.1, .1, .3, mat('#0e1a2c', { rough: .2 })); visor.position.set(0, 1.85, .84); body.add(visor);
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 160; const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(1.56, .975), basic('#ffffff', { map: tex, transparent: true })); face.position.set(0, 1.85, .9); body.add(face);
  const sig = new THREE.Mesh(new THREE.PlaneGeometry(.9, .36), basic('#ffffff', { map: textTex(160, 64, (c, w, h) => { c.fillStyle = NAVY; c.fillRect(0, 0, w, h); c.fillStyle = '#8ff0ff'; c.font = '800 36px Menlo,monospace'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('GNC', w / 2 - 14, h / 2 + 2); c.strokeStyle = ORANGE; c.lineWidth = 4; c.beginPath(); c.ellipse(w / 2 + 50, h / 2, 13, 6, -.4, 0, TAU); c.stroke(); }) }));
  sig.position.set(0, .98, .875); body.add(sig);
  add(X, new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, .5, 8), navy), 0, 3.05, 0);
  const bulb = add(body, new THREE.Mesh(new THREE.SphereGeometry(.15, 14, 10), mat('#8ff0ff', { emissive: new THREE.Color('#3ad8ff'), emissiveIntensity: .8 })), 0, 3.35, 0);
  for (const [rx, ry] of [[Math.PI / 2, 0], [Math.PI / 2, Math.PI / 2]]) { const gr = add(X, new THREE.Mesh(new THREE.TorusGeometry(.3, .03, 6, 28), or), 0, 3.35, 0); gr.rotation.set(rx, ry, 0); gr.rotation.order = 'YXZ'; }   // 陀螺仪环
  for (const s of [-1, 1]) { const n = add(X, new THREE.Mesh(new THREE.CylinderGeometry(.12, .2, .3, 10), mat('#9aa6b4', { rough: .3, metalness: .6 })), s * .62, 2.2, -.92); n.rotation.x = Math.PI / 2; }   // 姿控喷嘴
  { const st = add(X, new THREE.Mesh(new THREE.CylinderGeometry(.16, .16, .14, 14), navy), 1.24, 2.25, .3); st.rotation.z = Math.PI / 2; add(X, new THREE.Mesh(new THREE.CircleGeometry(.11, 14), mat('#3ad8ff', { rough: .1, metalness: .3 })), 1.32, 2.25, .3).rotation.y = Math.PI / 2; }   // 星敏感器
  const arms = [];
  for (const sx of [-1, 1]) { const p = new THREE.Group(); p.position.set(sx * 1.32, 1.3, 0); const a = rboxHi(.38, .74, .38, .18, shell); a.position.y = -.2; p.add(a); const cuff = rbox(.4, .08, .4, .04, navy); cuff.position.y = -.5; p.add(cuff); body.add(p); arms.push(p); }
  merge(X);
  const glow = new THREE.Mesh(new THREE.CircleGeometry(.9, 32), basic('#8ff0ff', { transparent: true, opacity: .45, depthWrite: false })); glow.rotation.x = -Math.PI / 2; glow.position.y = .02; root.add(glow);
  const blob = new THREE.Mesh(new THREE.CircleGeometry(1, 32), basic('#000000', { transparent: true, opacity: .16, depthWrite: false })); blob.rotation.x = -Math.PI / 2; blob.scale.set(1.2, .9, 1); blob.position.y = .01; root.add(blob);
  return { root, body, arms, face: { cv, ctx: cv.getContext('2d'), tex }, glow, kind: 'eva', acc: { bulb }, ink: '#8ff0ff',
    code: ['q = q ⊗ dq', 'kf.update(z_star)', 'att_err < 0.01°', 'burn Δv 0.42 m/s', 'imu.sync() ✓', 'r̂ · v̂ = 0'] };
}
// Ingrid Halvorsen · 飞行安全（Range Safety & Flight Rules）—— 最高的那个：海军蓝派克大衣、兜帽戴着（橙色反光镶边）、两圈反光条；手里一块红夹子的 FLIGHT RULES 写字板
export function spaceIngrid() {
  const C = makeBlock({ W: 1.9, H: 3.4, D: 1.3, L: .44, legW: .2, col: '#f0d2c0', colS: NAVY, eyeY: .3, eyeS: .62, eyeGap: .2, r: .1 });
  const { W, H, D, L } = C.o;
  suit(C, { kind: 'parka', col: NAVY, col2: NAVY2, h: .52, name: 'RANGE' });
  const hood = new THREE.Group(), hm = mat(NAVY2, { rough: .9 }), or = mat(ORANGE, { rough: .7 }); C.body.add(hood); C.acc.cap = hood;
  const T = top(C);
  add(hood, rbox(W + .18, .36, D + .18, .16, hm), 0, T + .1, 0);   // 顶
  for (const s of [-1, 1]) add(hood, rbox(.14, H * .46, D + .12, .06, hm), s * (W / 2 + .07), T - H * .2, -.02);   // 两侧
  add(hood, rbox(W + .12, H * .46, .14, .06, hm), 0, T - H * .2, -D / 2 - .07);   // 背后
  add(hood, rbox(W + .22, .09, .08, .03, or), 0, T - .04, D / 2 + .1);   // 帽檐镶边（只压在额头上）
  for (const s of [-1, 1]) add(hood, rbox(.09, H * .44, .08, .03, or), s * (W / 2 + .1), T - H * .2, D / 2 + .04);
  // 写字板（右手）：浅灰板 + 红夹子 + 纸
  const cb = new THREE.Group(); cb.add(rbox(.56, .74, .05, .03, mat('#9aa6b4', { rough: .6 })));
  { const p = rbox(.46, .56, .02, .01, mat('#f4f6f8', { rough: .9 })); p.position.set(0, -.04, .03); cb.add(p); const cl = rbox(.24, .1, .06, .02, mat('#d8282e', { rough: .4 })); cl.position.set(0, .34, .04); cb.add(cl); for (let i = 0; i < 4; i++) { const ln = rbox(.32, .025, .01, .005, mat(i ? '#5a6474' : '#d8282e')); ln.position.set(-.02, .12 - i * .11, .045); cb.add(ln); } }
  cb.position.set(.6, .2, .45); cb.rotation.set(-.4, 0, .2); C.arms[1].add(cb); C.acc.prop = cb; merge(cb);
  return done(C);
}
// Pip Navarro · 任务日志发布（Mission Log）—— 最小只：白色毛线帽顶上一根小天线 + 橙色小球（像颗小卫星）、腮红、白工装、手里一块任务日志平板
export function spacePip() {
  const C = makeBlock({ W: 1.12, H: .98, D: .8, L: .18, legW: .12, col: '#efc29e', colS: '#dfe4ea', armW: .2, armH: .2, eyeGap: .25, eyeY: .4, eyeS: .55, shine: true, blush: true, r: .16 });
  suit(C, { col: WHITE, col2: ORANGE, belt: NAVY, h: .44, name: 'PIP' });
  const cap = beanie(C, '#f4f6f8', { fold: '#c9d4e2', y: -.08, s: .95 });
  add(cap, new THREE.Mesh(new THREE.CylinderGeometry(.018, .018, .3, 6), mat('#5a6474')), .08, .46, 0);
  C.acc.pom = add(cap, new THREE.Mesh(new THREE.SphereGeometry(.07, 10, 8), mat(ORANGE, { rough: .6 })), .08, .63, 0);
  const tab = new THREE.Group(); tab.add(rbox(.42, .58, .05, .04, mat('#22252c')));
  const sc = new THREE.Mesh(new THREE.PlaneGeometry(.36, .5), basic('#ffffff', { map: textTex(72, 100, (c, w, h) => { c.fillStyle = '#06121e'; c.fillRect(0, 0, w, h); c.fillStyle = ORANGE; c.fillRect(0, 0, w, 12); c.fillStyle = '#8ff0ff'; for (let i = 0; i < 7; i++) { c.fillRect(6, 20 + i * 11, 12, 4); c.globalAlpha = .7; c.fillRect(22, 20 + i * 11, 20 + (i * 17) % 26, 4); c.globalAlpha = 1; } c.fillStyle = '#86ffc0'; c.fillRect(6, 92, 30, 4); }) }));
  sc.position.z = .03; tab.add(sc); tab.position.set(.35, .1, .3); tab.rotation.z = .3; C.arms[1].add(tab); C.acc.prop = tab;
  return done(C);
}
// Otto Brandt · 地面站遥测（Ground Station，夜班，会打盹）—— 最大只：橙色毛线帽顶上一口小碟形天线、海军蓝大耳罩、肩上披一条灰蓝毯子、海军蓝工装
export function spaceOtto() {
  const C = makeBlock({ W: 4.0, H: 2.9, D: 2.0, L: .4, legW: .34, col: '#e3bb9c', colS: NAVY, eyeS: .9, eyeGap: .2, r: .14 });
  const { W, H, D, L } = C.o;
  suit(C, { col: NAVY, col2: ORANGE, h: .5, name: 'BRANDT' });
  const cap = beanie(C, ORANGE, { fold: '#d9541a', y: -.1, s: 1.05 });   // acc.cap：main.js 让它跟着呼吸晃
  const dm = mat('#f4f6f8', { rough: .4, side: THREE.DoubleSide });
  add(cap, new THREE.Mesh(new THREE.CylinderGeometry(.05, .07, .28, 8), mat('#9aa6b4', { metalness: .5, rough: .4 })), 0, .5, 0);
  const dish = add(cap, new THREE.Mesh(new THREE.SphereGeometry(.42, 18, 8, 0, TAU, 0, Math.PI / 2.8), dm), 0, .66, .06); dish.rotation.x = Math.PI + .55;
  add(cap, new THREE.Mesh(new THREE.CylinderGeometry(.015, .015, .4, 5), mat('#5a6474')), 0, .78, .24).rotation.x = .55;
  C.acc.pom = add(cap, new THREE.Mesh(new THREE.SphereGeometry(.06, 10, 8), mat(ORANGE)), 0, .94, .36);
  // 大耳罩（海军蓝 + 橙垫）
  const ph = new THREE.Group(), dk = mat(NAVY2, { rough: .4 }); C.body.add(ph); C.acc.phones = ph;
  add(ph, shadowy(new THREE.Mesh(new THREE.TorusGeometry(W * .52, .07, 10, 32, Math.PI), dk)), 0, 0, 0).scale.y = .45;
  for (const s of [-1, 1]) { const c = add(ph, new THREE.Mesh(new THREE.CylinderGeometry(.34, .34, .24, 22), dk), s * W * .52, 0, 0); c.rotation.z = Math.PI / 2; const p = add(ph, new THREE.Mesh(new THREE.CylinderGeometry(.26, .26, .06, 18), mat(ORANGE)), s * (W * .52 + .14), 0, 0); p.rotation.z = Math.PI / 2; }
  ph.position.set(0, L + H * .74, 0);
  // 披在肩上的毯子：一圈 + 背后垂下 + 两侧垂到前面（不挡脸）
  const bl = new THREE.Group(), bm = mat('#8a97ab', { rough: 1 }), bm2 = mat('#6f7c90', { rough: 1 }); C.body.add(bl); C.acc.extra = bl;
  const yb = L + H * .5;
  add(bl, rbox(W + .2, .22, D + .2, .1, bm), 0, yb, 0);
  add(bl, rbox(W * .96, H * .46, .1, .05, bm), 0, yb - H * .2, -D / 2 - .08);
  for (const s of [-1, 1]) add(bl, rbox(.12, H * .4, D * .86, .05, bm), s * (W / 2 + .09), yb - H * .18, 0);
  for (let i = 0; i < 4; i++) add(bl, rbox(W * .96, .05, .11, .02, bm2), 0, yb - H * .06 - i * H * .1, -D / 2 - .08);   // 毯子上的格纹
  return done(C);
}
// Noor Haddad · 行星科学 + 太空天气（Planetary Science & Space Weather）—— 圆点眼、深海蓝头巾（顶 + 额前浅色边 + 两侧垂到肩 + 背后垂下）、白大褂套海军蓝工装，手里一个小土星模型
export function spaceNoor() {
  const C = makeBlock({ W: 2.1, H: 1.76, D: 1.4, L: .32, legW: .22, col: '#c99a76', colS: '#dfe4ea', eyeType: 'dot', eyeS: .8, r: .12 });
  const { W, H, D, L } = C.o;
  suit(C, { kind: 'lab', col: '#f2f4f6', h: .44, name: 'HADDAD' });
  const sc = new THREE.Group(), sm = mat('#24506e', { rough: .9 }), sm2 = mat('#3a7398', { rough: .9 }); C.body.add(sc); C.acc.cap = sc;
  const T = top(C);
  add(sc, rbox(W + .14, .26, D + .14, .12, sm), 0, T + .07, 0);   // 顶
  add(sc, rbox(W + .16, .1, .08, .03, sm2), 0, T - .07, D / 2 + .05);   // 额前一道浅一号的边
  for (const s of [-1, 1]) add(sc, rbox(.1, H * .6, D + .06, .04, sm), s * (W / 2 + .05), T - H * .3, -.02);   // 两侧垂到肩
  add(sc, rbox(W + .14, H * .66, .1, .04, sm), 0, T - H * .33, -D / 2 - .05);   // 背后
  // 小土星模型（右手）
  const sat = new THREE.Group(); add(sat, new THREE.Mesh(new THREE.SphereGeometry(.17, 14, 10), mat('#e8c890', { rough: .6 })), 0, 0, 0);
  const rg = add(sat, new THREE.Mesh(new THREE.TorusGeometry(.28, .035, 4, 30), mat('#c9a46a', { rough: .5 })), 0, 0, 0); rg.rotation.x = 1.25; rg.scale.z = .3;
  sat.position.set(.5, .2, .35); C.arms[1].add(sat); C.acc.prop = sat; merge(sat);
  return done(C);
}

// 太空团队的工位 → 角色构建函数
// 指令长工位：12-10 Evan 要保留原来那个蓝色、头顶带发卡的角色（cast3d.makeMireya），只改名字和岗位；spaceAmara 留着备用
export const SPACE_MAKERS = { dodo: spaceDodo, mireya: makeMireya, cici: spaceYuki, diandian: spaceLeo, eva: spaceCase, grey: spaceIngrid, xiaoshan: spacePip, bully: spaceOtto, size: spaceNoor };
