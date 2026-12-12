// teams/game-crew.js — 游戏工作室 Dodo Interactive（《万象星域》开发组）的角色（3D）。全部基于现有的圆角方块骨架（cast3d.makeBlock / Eva 那副机器人骨架），
// 工位、站位、走位、键盘、敲法都和视频团队同一套 —— 每个人的身体尺寸照坐同一个工位的视频成员来（桌子高度、键盘、沙发座位都对得上），只换人：
// 名字、头衔、配色、衣服（卫衣 / 高领 / 夹克 / 开衫 / 工装背带 / 连帽睡衣）、帽子和发型、配件、手里的专属道具。
// 「一眼看得出是另一家公司」：人人下半身一件衣服 + 胸前同一张工牌（深灰底、选中蓝抬头 DODO INTERACTIVE、一颗血月红点）；视频团队是光溜溜的彩色方块，金融团队是西装。
// Dodo 还是 Dodo（同一个橙色本尊）：今天是戴监听耳机的监制，总调度，Claude 拍板。美术设定见 scenes/game-artbible.md §9。
import * as THREE from 'three';
import { makeBlock, mat, rbox as rboxHi } from '../cast3d.js';
import { textTex, shadowy } from '../props3d.js';
import { done, hair, glasses, rboxLo as rbox, addAt as add, basicMat as basic, topOf as top } from './finance-crew.js';

const TAU = Math.PI * 2;
const RED = '#ff2a3d', BLUE = '#4d9be6';

// 工牌（所有人一样：深灰底 + 选中蓝抬头条 DODO INTERACTIVE + 一颗血月红点 + 条码）—— 一张贴图大家共用
let BADGE_M = null;
const badgeMat = () => BADGE_M || (BADGE_M = new THREE.MeshStandardMaterial({ roughness: .6, map: textTex(96, 128, (c, w, h) => {
  c.fillStyle = '#2a2c31'; c.beginPath(); c.roundRect(0, 0, w, h, 10); c.fill();
  c.fillStyle = '#2c5d87'; c.fillRect(0, 0, w, 30); c.fillStyle = '#e8eef6'; c.font = '800 12.5px "Avenir Next Condensed",sans-serif'; c.textAlign = 'center'; c.fillText('DODO INTERACTIVE', w / 2, 20);
  c.fillStyle = '#d2d2d2'; c.beginPath(); c.arc(w / 2, 62, 17, 0, TAU); c.fill(); c.fillStyle = RED; c.beginPath(); c.arc(w / 2 + 22, 44, 7, 0, TAU); c.fill();
  c.fillStyle = '#d2d2d2'; for (let i = 0; i < 14; i++) c.fillRect(14 + i * 5, 94, i % 3 ? 2 : 3, 20);
}) }));

// —— 衣服（下半身）：kind = 'hoodie' | 'turtle' | 'jacket' | 'cardigan' | 'overalls' | 'pajama' ——
// o：{ col, col2（领口 / 拉链 / 袋口）, h（占身体比例）, kind, badge, patch: 胸前小图（canvas 画法） }
function wear(C, o) {
  const { W, H, D, L } = C.o, h = H * (o.h ?? .46), y = L + h / 2, z = D / 2, g = new THREE.Group(); C.body.add(g); C.acc.outfit = g;
  const jm = mat(o.col, { rough: o.rough ?? .8 }), m2 = mat(o.col2 || o.col, { rough: .7 });
  add(g, rbox(W + .06, h, D + .06, Math.min(.14, (C.o.r ?? .12) + .02), jm), 0, y, 0);
  const k = o.kind || 'hoodie';
  if (k === 'hoodie' || k === 'pajama') {
    if (k === 'hoodie') { const hood = shadowy(new THREE.Mesh(new THREE.TorusGeometry(W * .3, Math.min(.16, W * .07), 8, 20, Math.PI), jm)); add(g, hood, 0, L + h - .02, -D * .34); }
    for (const s of [-1, 1]) add(g, new THREE.Mesh(new THREE.CylinderGeometry(.022, .022, h * .45, 6), mat(o.col2 || '#e8e8e8')), s * W * .09, L + h * .74, z + .045);
    add(g, rbox(W * .5, h * .3, .04, .05, m2), 0, L + h * .28, z + .05);   // 袋鼠兜
  } else if (k === 'turtle') {
    add(g, rbox(W * .62, .14, D * .7, .06, jm), 0, L + h + .02, .02);   // 高领
  } else if (k === 'jacket') {
    add(g, rbox(.035, h * .96, .02, .01, mat('#c9c9c9', { rough: .3, metalness: .6 })), W * .04, y, z + .04);   // 拉链
    for (const s of [-1, 1]) { const c_ = add(g, rbox(W * .2, .12, .05, .03, m2), s * W * .18, L + h - .03, z + .02); c_.rotation.z = s * .25; }   // 领子
    add(g, rbox(W + .1, .1, D + .1, .04, m2), 0, L + .05, 0);   // 罗纹下摆
  } else if (k === 'cardigan') {
    for (let i = 0; i < 3; i++) add(g, new THREE.Mesh(new THREE.SphereGeometry(Math.max(.025, W * .02), 8, 6), mat('#f4efe2')), W * .04, L + h * (.2 + i * .25), z + .045);
    for (const s of [-1, 1]) { const lp = add(g, rbox(W * .12, h * .9, .02, .01, m2), s * W * .1, y, z + .04); lp.rotation.z = s * .18; }
  } else if (k === 'overalls') {
    add(g, rbox(W * .55, h * .5, .04, .03, jm), 0, L + h + h * .2, z + .02);   // 胸兜（往上多一截）
    for (const s of [-1, 1]) add(g, rbox(.08, H * .4, .03, .01, jm), s * W * .27, L + h + H * .16, z + .025);   // 背带
    for (const s of [-1, 1]) add(g, new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, .03, 10), mat('#c9a25a', { rough: .3, metalness: .7 })), s * W * .27, L + h + h * .36, z + .05).rotation.x = Math.PI / 2;
  }
  if (o.patch) { const p = new THREE.Mesh(new THREE.PlaneGeometry(W * .22, W * .22 * .62), new THREE.MeshStandardMaterial({ map: textTex(128, 80, o.patch), roughness: .8, transparent: true })); add(g, p, W * .22, L + h * .62, z + .052); }
  if (o.badge !== false) { const bs = Math.min(.26, W * .12), b = new THREE.Mesh(new THREE.PlaneGeometry(bs * .75, bs), badgeMat()); add(g, b, -W * .28, L + h * .5, z + .053); add(g, rbox(.012, h * .3, .012, .004, mat(BLUE)), -W * .28, L + h * .5 + bs * .5 + h * .14, z + .05); }
  return g;
}
// 毛线帽：圆柱 + 翻边 + 可选绒球（acc.cap：派活时会跟着节拍晃）
function beanie(C, col, { fold = null, pom = null, y = -.04, s = 1 } = {}) {
  const { W, D } = C.o, g = new THREE.Group(), m = mat(col, { rough: .95 });
  add(g, rbox(W * .9 * s, .34 * s, D * .9 * s, .12, m), 0, .15 * s, 0);
  add(g, rbox(W * .96 * s, .14 * s, D * .96 * s, .06, mat(fold || col, { rough: .95 })), 0, .02, 0);
  if (pom) C.acc.pom = add(g, new THREE.Mesh(new THREE.SphereGeometry(.13 * s, 12, 8), mat(pom, { rough: 1 })), 0, .36 * s, 0);
  g.position.set(0, top(C) + y, 0); C.body.add(g); C.acc.cap = g; return g;
}
// 监听耳机：头箍跨过头顶 + 两只耳罩贴在身体两侧（acc.phones）
function headphones(C, { cup = '#202228', pad = RED, yk = .62, r = null } = {}) {
  const { W, H, L } = C.o, R = r ?? W * .54, ph = new THREE.Group(), dark = mat(cup, { rough: .35 });
  add(ph, shadowy(new THREE.Mesh(new THREE.TorusGeometry(R, .06, 10, 32, Math.PI), dark)), 0, 0, 0);
  for (const s of [-1, 1]) { const c = shadowy(new THREE.Mesh(new THREE.CylinderGeometry(.27, .27, .2, 22), dark)); c.rotation.z = Math.PI / 2; add(ph, c, s * R, 0, 0); const p = new THREE.Mesh(new THREE.CylinderGeometry(.2, .2, .06, 18), mat(pad)); p.rotation.z = Math.PI / 2; add(ph, p, s * (R + .12), 0, 0); }
  ph.position.set(0, L + H * yk, 0); C.body.add(ph); C.acc.phones = ph; return ph;
}
// 头戴麦克风（左侧耳罩 + 一根弯杆伸到嘴前）
function headset(C, hy) {
  const hs = new THREE.Group(), dk = mat('#1b1d22', { rough: .4 }), R = C.o.W * .55;
  add(hs, shadowy(new THREE.Mesh(new THREE.TorusGeometry(R, .035, 8, 24, Math.PI), dk)), 0, 0, 0);
  add(hs, new THREE.Mesh(new THREE.CylinderGeometry(.11, .11, .1, 16), dk), -R, 0, 0).rotation.z = Math.PI / 2;
  hs.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(-R, -.05, 0), new THREE.Vector3(-R + .02, -.3, .3), new THREE.Vector3(-R * .5, -.42, .48)]), 10, .02, 5), dk));
  add(hs, new THREE.Mesh(new THREE.SphereGeometry(.05, 8, 6), mat(BLUE)), -R * .5, -.42, .48);
  hs.position.set(0, hy ?? top(C) - .22, 0); C.body.add(hs); C.acc.extra = hs; return hs;
}
// 游戏手柄（拿在手上；Hollis 一只，茶几上也摆）
export function gamepad(s = 1, col = '#2a2c31') {
  const g = new THREE.Group(), m = mat(col, { rough: .45 });
  g.add(rbox(.62, .12, .34, .06, m));
  for (const sx of [-1, 1]) { const grip = rbox(.18, .1, .3, .05, m); grip.position.set(sx * .26, -.03, .16); grip.rotation.y = sx * .35; g.add(grip); }
  for (const [x, z, c] of [[.16, -.04, '#3cff8a'], [.22, .02, RED], [.1, .02, BLUE], [.16, .08, '#ffd24a']]) { const b = new THREE.Mesh(new THREE.CylinderGeometry(.026, .026, .03, 8), mat(c, { rough: .3 })); b.position.set(x, .07, z); g.add(b); }
  for (const x of [-.16, .05]) { const st = new THREE.Mesh(new THREE.CylinderGeometry(.04, .045, .05, 10), mat('#16171a')); st.position.set(x, .08, x < 0 ? -.03 : .08); g.add(st); }
  g.scale.setScalar(s); return g;
}

// =================================================================================
// 成员
// =================================================================================
// Dodo：还是那个橙色本尊（总调度，Claude 拍板）—— 今天是监制：黑色工作室卫衣 + 血月红耳罩的监听耳机
export function gameDodo() {
  const C = makeBlock({ W: 2.9, H: 1.96, D: 1.5, L: .5, col: '#d97757', colS: '#1d1f24', r: .14 });
  wear(C, { col: '#1d1f24', col2: '#2c2f36', h: .44, kind: 'hoodie', patch: (c, w, h) => { c.fillStyle = RED; c.beginPath(); c.arc(w * .3, h * .5, h * .34, 0, TAU); c.fill(); c.fillStyle = '#e8eef6'; c.font = '800 34px "Avenir Next Condensed",sans-serif'; c.textBaseline = 'middle'; c.fillText('EP', w * .55, h * .54); } });
  headphones(C, { yk: .7, r: 1.58 });
  return done(C);
}
// Selene Ward · 创意总监 · 叙事 —— 「Blood Moon」：黑高领 + 银白长发 + 一条破旧的暗红围巾披风（致敬 REVENANT 的披风）+ 一本黑皮设定本
export function gameSelene() {
  const C = makeBlock({ W: 2.9, H: 1.96, D: 1.5, L: .5, col: '#9a6248', colS: '#1b1b1f', shine: true, lashes: true, r: .16 });
  const { W, H, D, L } = C.o;
  wear(C, { col: '#18181c', h: .48, kind: 'turtle' });
  hair(C, { col: '#d4d8e2', top: .3, fringe: .3, fringeW: .66, part: -.17, sides: 1.25, rough: .45 });
  // 围巾披风：肩上一圈 + 前面垂下一条 + 背后垂下来、下摆是破的
  const sc = new THREE.Group(), red = mat('#6e1620', { rough: .85 }); C.body.add(sc); C.acc.extra = sc;
  add(sc, rbox(W + .14, .2, D + .14, .08, red), 0, L + H * .5, 0);
  const tail = add(sc, rbox(.34, H * .5, .05, .03, red), W * .3, L + H * .25, D / 2 + .08); tail.rotation.z = .08;
  add(sc, rbox(W * .9, H * .55, .05, .03, red), 0, L + H * .2, -D / 2 - .06);
  for (let i = 0; i < 6; i++) add(sc, rbox(W * .12, .1 + (i % 3) * .07, .05, .02, red), -W * .38 + i * W * .15, L - .05 - (i % 3) * .05, -D / 2 - .06);
  // 设定本（右手）
  const nb = new THREE.Group(); nb.add(rbox(.5, .66, .07, .03, mat('#1b1b1f', { rough: .6 }))); const st = new THREE.Mesh(new THREE.PlaneGeometry(.3, .08), basic(RED)); st.position.set(0, .18, .04); nb.add(st);
  nb.position.set(.4, .05, .3); nb.rotation.z = .25; C.arms[1].add(nb); C.acc.prop = nb;
  return done(C);
}
// Mika Tanabe · 技术美术（Blender）—— 「Bevel」：小个子、Blender 橙毛线帽、圆眼镜、灰色大卫衣、左手一支数位笔
export function gameMika() {
  const C = makeBlock({ W: 1.4, H: 1.18, D: 1.0, L: .26, legW: .16, col: '#f6d7c3', colS: '#5a5e66', armW: .24, armH: .24, eyeGap: .2, eyeY: .41, eyeS: .62, r: .18 });
  wear(C, { col: '#6b6f78', col2: '#e87d0d', h: .44, kind: 'hoodie' });
  beanie(C, '#e87d0d', { fold: '#c9650a', y: -.08, s: .62 });
  glasses(C, '#2a2a30', { r: .2 });
  const pen = new THREE.Group(); { pen.add(rbox(.07, .5, .07, .03, mat('#2a2c31', { rough: .4 }))); const tip = new THREE.Mesh(new THREE.ConeGeometry(.035, .12, 8), mat('#d2d2d2')); tip.position.y = .3; pen.add(tip); const btn = new THREE.Mesh(new THREE.BoxGeometry(.03, .08, .02), mat('#e87d0d')); btn.position.set(0, .05, .04); pen.add(btn); }
  pen.position.set(-.3, .1, .2); pen.rotation.z = .9; C.arms[0].add(pen); C.acc.prop = pen;
  return done(C);
}
// Theo Lindgren · 音效作曲 —— 「Reverb」：芥末黄毛线帽 + 血月红耳罩的大耳机 + 橄榄绿夹克 + 小胡子
export function gameTheo() {
  const C = makeBlock({ W: 1.8, H: 1.46, D: 1.2, L: .3, legW: .18, col: '#d9a37c', colS: '#4a5236', armW: .34, armH: .34, eyeS: .8, r: .14 });
  wear(C, { col: '#55603e', col2: '#3f4830', h: .46, kind: 'jacket' });
  beanie(C, '#d8a72a', { fold: '#b88a1c', y: -.06, s: .8 });
  headphones(C, { yk: .64 });
  add(C.acc.outfit, rbox(.42, .08, .05, .03, mat('#5a3a26')), 0, C.o.L + C.o.H * .55, C.o.D / 2 + .03);   // 小胡子
  return done(C);
}
// PATCH-7 · 玩法程序 —— 石墨色机器人（和 Eva 同一副骨架：悬浮、双键盘、飞去充电），选中蓝 LED 面罩、胸口 C# 灯牌、蓝色天线灯；眼睛里滚的是《万象星域》的真类名
export function gamePatch() {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const shell = mat('#3a3d44', { rough: .32, metalness: .4 }), trim = mat(BLUE, { rough: .35, emissive: new THREE.Color('#2c5d87'), emissiveIntensity: .35 });
  const torso = rboxHi(2.4, 2.8, 1.7, .56, shell); torso.position.y = 1.4; body.add(torso);
  add(body, rbox(2.44, .08, 1.74, .04, trim), 0, .55, 0);
  const visor = rboxHi(1.72, 1.1, .1, .3, mat('#0d0f12', { rough: .2 })); visor.position.set(0, 1.85, .84); body.add(visor);
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 160; const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(1.56, .975), basic('#ffffff', { map: tex, transparent: true })); face.position.set(0, 1.85, .9); body.add(face);
  const sig = new THREE.Mesh(new THREE.PlaneGeometry(.7, .3), basic('#ffffff', { map: textTex(128, 56, (c, w, h) => { c.fillStyle = '#0d0f12'; c.fillRect(0, 0, w, h); c.fillStyle = BLUE; c.font = '800 34px Menlo,monospace'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('C#', w / 2 - 14, h / 2 + 2); c.fillStyle = RED; c.beginPath(); c.arc(w / 2 + 34, h / 2, 7, 0, TAU); c.fill(); }) }));
  sig.position.set(0, .95, .86); body.add(sig);
  add(body, new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, .5, 8), mat('#1b1d22')), 0, 3.05, 0);
  const bulb = add(body, new THREE.Mesh(new THREE.SphereGeometry(.15, 14, 10), mat(BLUE, { emissive: new THREE.Color('#2c7fd8'), emissiveIntensity: .8 })), 0, 3.35, 0);
  // 背上一块「补丁」铭牌（PATCH-7 的名字由来）
  add(body, rbox(.8, .5, .04, .04, mat('#c9a25a', { rough: .4, metalness: .6 })), 0, 1.6, -.86);
  const arms = [];
  for (const sx of [-1, 1]) { const p = new THREE.Group(); p.position.set(sx * 1.32, 1.3, 0); const a = rboxHi(.38, .74, .38, .18, shell); a.position.y = -.2; p.add(a); const cuff = rbox(.4, .08, .4, .04, trim); cuff.position.y = -.5; p.add(cuff); body.add(p); arms.push(p); }
  const glow = new THREE.Mesh(new THREE.CircleGeometry(.9, 32), basic(BLUE, { transparent: true, opacity: .45, depthWrite: false })); glow.rotation.x = -Math.PI / 2; glow.position.y = .02; root.add(glow);
  const blob = new THREE.Mesh(new THREE.CircleGeometry(1, 32), basic('#000000', { transparent: true, opacity: .16, depthWrite: false })); blob.rotation.x = -Math.PI / 2; blob.scale.set(1.2, .9, 1); blob.position.y = .01; root.add(blob);
  return { root, body, arms, face: { cv, ctx: cv.getContext('2d'), tex }, glow, kind: 'eva', acc: { bulb }, ink: '#6fb6ff',
    code: ['ArmorSystem.Equip(slot)', 'PlanetRule.Tick(dt)', 'brain.Sense(noise)', 'MonsterDef.emotion', 'mochi.Sniff(clue)', 'Extraction.Charge()'] };
}
// Hollis Crane · QA 测试 —— 「Repro」：最高的那个；灰色 QA 卫衣、反戴的棒球帽、手里一只手柄
export function gameHollis() {
  const C = makeBlock({ W: 1.9, H: 3.4, D: 1.3, L: .44, legW: .2, col: '#c9a98c', colS: '#3a3d44', eyeY: .3, eyeS: .62, eyeGap: .2, r: .1 });
  wear(C, { col: '#7d828c', col2: '#5d626b', h: .52, kind: 'hoodie', patch: (c, w, h) => { c.fillStyle = '#2a2c31'; c.fillRect(0, 0, w, h); c.strokeStyle = '#3cff8a'; c.lineWidth = 5; c.strokeRect(4, 4, w - 8, h - 8); c.fillStyle = '#3cff8a'; c.font = '800 40px "Avenir Next Condensed",sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('QA ✓', w / 2, h / 2 + 2); } });
  // 反戴的棒球帽
  const cap = new THREE.Group(), cm = mat('#2c5d87', { rough: .6 });
  const dome = add(cap, shadowy(new THREE.Mesh(new THREE.SphereGeometry(.78, 24, 12, 0, TAU, 0, Math.PI / 2), cm)), 0, 0, 0); dome.scale.y = .55;
  add(cap, rbox(1.0, .06, .55, .03, cm), 0, .02, -.95);   // 帽檐朝后
  add(cap, new THREE.Mesh(new THREE.SphereGeometry(.08, 10, 8), mat(RED)), 0, .44, 0);
  cap.position.set(0, .44 + 3.4 - .02, 0); C.body.add(cap); C.acc.hat = cap;
  const pad = gamepad(1.15); pad.position.set(.6, .25, .45); pad.rotation.set(-.6, 0, .2); C.arms[1].add(pad); C.acc.prop = pad;
  return done(C);
}
// Juno Park · 制作人 · 排期 —— 「Gantt」：最小只；薄荷绿开衫、头戴麦克风、腮红、短发、手里一块甘特图平板
export function gameJuno() {
  const C = makeBlock({ W: 1.12, H: .98, D: .8, L: .18, legW: .12, col: '#f7d2c4', colS: '#3f7a6a', armW: .2, armH: .2, eyeGap: .25, eyeY: .4, eyeS: .55, shine: true, blush: true, r: .16 });
  wear(C, { col: '#7cc8b0', col2: '#5aa890', h: .44, kind: 'cardigan' });
  hair(C, { col: '#241a1e', top: .16, fringe: .14, fringeW: .9, sides: .52 });
  headset(C);
  const tab = new THREE.Group(); tab.add(rbox(.42, .58, .05, .04, mat('#22252c')));
  const sc = new THREE.Mesh(new THREE.PlaneGeometry(.36, .5), basic('#ffffff', { map: textTex(72, 100, (c, w, h) => { c.fillStyle = '#1e2024'; c.fillRect(0, 0, w, h); c.fillStyle = '#2c5d87'; c.fillRect(0, 0, w, 12); const bars = [[6, 30, '#3cff8a'], [20, 34, BLUE], [30, 26, '#ffd24a'], [44, 22, RED], [52, 14, '#c8a0ff']]; bars.forEach(([x, wd, col], i) => { c.fillStyle = col; c.fillRect(x, 22 + i * 14, wd, 8); }); c.strokeStyle = RED; c.lineWidth = 2; c.beginPath(); c.moveTo(40, 16); c.lineTo(40, 96); c.stroke(); }) }));
  sc.position.z = .03; tab.add(sc); tab.position.set(.35, .1, .3); tab.rotation.z = .3; C.arms[1].add(tab); C.acc.prop = tab;
  return done(C);
}
// Boone Kowalski · 构建打包 —— 「Nightly」：最大只、永远在打盹；海军蓝连帽睡衣（帽子戴着）、额头推上去的眼罩
export function gameBoone() {
  const C = makeBlock({ W: 4.0, H: 2.9, D: 2.0, L: .4, legW: .34, col: '#c79b7a', colS: '#1f2a44', eyeS: .9, eyeGap: .2, r: .14 });
  const { W, H, D, L } = C.o;
  wear(C, { col: '#26324f', col2: '#34446a', h: .5, kind: 'pajama', patch: (c, w, h) => { c.fillStyle = '#3cff8a'; c.font = '800 30px "Avenir Next Condensed",sans-serif'; c.textBaseline = 'middle'; c.fillText('BUILD ✓', 6, h / 2); } });
  // 帽兜戴在头上：顶上一块 + 两侧 + 后面（脸露在前面）
  const hood = new THREE.Group(), hm = mat('#26324f', { rough: .9 }); C.body.add(hood); C.acc.cap = hood;   // acc.cap：main.js 让 Bully 工位的帽子跟着呼吸晃
  add(hood, rbox(W + .16, .34, D + .16, .14, hm), 0, top(C) + .1, 0);
  for (const s of [-1, 1]) add(hood, rbox(.14, H * .5, D + .1, .06, hm), s * (W / 2 + .06), L + H * .72, -.02);
  add(hood, rbox(W + .1, H * .5, .14, .06, hm), 0, L + H * .72, -D / 2 - .06);
  // 眼罩推到额头上：深蓝一条 + 两块浅蓝眼罩片
  add(hood, rbox(W * .82, .2, .06, .05, mat('#14182a', { rough: .7 })), 0, top(C) - .2, D / 2 + .04);
  for (const s of [-1, 1]) add(hood, rbox(.62, .3, .05, .12, mat('#9fd3ff', { rough: .6 })), s * W * .2, top(C) - .2, D / 2 + .08);
  C.acc.pom = add(hood, new THREE.Mesh(new THREE.SphereGeometry(.26, 14, 10), mat('#e8eef6', { rough: 1 })), W * .42, top(C) + .32, -D * .2);
  return done(C);
}
// Rhea Solano · 关卡设计 —— 「Portal」（每颗星的出口门藏在哪是她定的）：圆点眼、橙色灰盒头巾、橄榄工装背带裤、耳朵上夹一支铅笔
export function gameRhea() {
  const C = makeBlock({ W: 2.1, H: 1.76, D: 1.4, L: .32, legW: .22, col: '#b07a58', colS: '#4d5236', eyeType: 'dot', eyeS: .8, r: .12 });
  const { W, D } = C.o;
  wear(C, { col: '#5d6640', h: .42, kind: 'overalls' });
  hair(C, { col: '#1d1514', top: .16, fringe: .08, fringeW: .96, sides: .5 });
  const band = new THREE.Group(); C.body.add(band); C.acc.cap = band;   // 头巾：一圈 + 背后打个结
  add(band, rbox(W + .1, .18, D + .1, .06, mat('#ff7a1a', { rough: .8 })), 0, 0, 0);
  for (const s of [-1, 1]) { const k = add(band, rbox(.3, .12, .06, .04, mat('#ff7a1a', { rough: .8 })), s * .14, -.05, -D / 2 - .08); k.rotation.z = s * .5; }
  band.position.set(0, top(C) - .12, 0);
  const pc = add(C.acc.outfit, new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, .55, 6), mat('#ffd24a')), W / 2 + .06, top(C) - .45, .1); pc.rotation.x = Math.PI / 2;   // 耳朵上夹的铅笔
  return done(C);
}

// 游戏工作室的工位 → 角色构建函数
export const GAME_MAKERS = { dodo: gameDodo, mireya: gameSelene, cici: gameMika, diandian: gameTheo, eva: gamePatch, grey: gameHollis, xiaoshan: gameJuno, bully: gameBoone, size: gameRhea };
