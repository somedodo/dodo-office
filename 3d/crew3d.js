// crew3d.js — AI 办公室的全部角色（3D）。小克一家直接用 cast3d.js（ep6-3d 引擎原样复制）；
// 其余按 方案/render/index.html 的 2D 设定 3D 化：点点(Dot)、Bully、小山(Hilly)、Eva、SIZE（GROKBOT 方块化）；外部 AI 参谋 GPT / Gemini / Qwen / Grok。
// （原来的线框蜘蛛已删，换成 orbs3d.js 的三个粒子球；旧代码在 _bak-spider/。）
// 单位和 cast3d 一样：1 = 2D 里的 100px；原点在脚底中心，+y 向上，正面朝 +z。办公室里统一再乘 SC 缩放。
import * as THREE from 'three';
import { makeDodo, makeMireya, makeCici, makeGrey, makeBlock, pose, rbox, mat } from './cast3d.js';
import { textTex, shadowy } from './props3d.js';

export { makeDodo, makeMireya, makeCici, makeGrey, pose };
const TAU = Math.PI * 2, V = (x, y, z) => new THREE.Vector3(x, y, z);
const basic = (c, o = {}) => new THREE.MeshBasicMaterial({ color: c, ...o });
const at = (m, x, y, z, parent) => { m.position.set(x, y, z); parent.add(m); return m; };
const top = C => C.o.L + C.o.H;

// —— 点点：小一号青绿方块，反戴红鸭舌帽，干活时戴大耳机 ——
export function makeDiandian() {
  const C = makeBlock({ W: 1.8, H: 1.46, D: 1.2, L: .3, legW: .18, col: '#3fb8a8', colS: '#2a8a7e', armW: .34, armH: .34, eyeS: .8, r: .14 });
  const cap = new THREE.Group(), red = mat('#e8483a', { rough: .45 });
  const dome = shadowy(new THREE.Mesh(new THREE.SphereGeometry(.74, 32, 16, 0, TAU, 0, Math.PI / 2), red)); dome.scale.y = .62; cap.add(dome);
  const brim = rbox(.9, .08, .66, .04, red); brim.position.set(0, .03, -.82); cap.add(brim);   // 帽檐朝后
  const btn = new THREE.Mesh(new THREE.SphereGeometry(.09, 12, 8), mat('#ffd24a')); btn.position.y = .46; cap.add(btn);
  cap.position.set(0, top(C) - .02, -.05); C.body.add(cap); C.acc.cap = cap;
  // 大耳机：头箍跨过帽子，两只耳罩贴在身体两侧上方
  const ph = new THREE.Group(), dark = mat('#2a2430', { rough: .35 });
  const band = shadowy(new THREE.Mesh(new THREE.TorusGeometry(1.0, .07, 10, 32, Math.PI), dark)); band.position.y = 0; ph.add(band);
  for (const sx of [-1, 1]) { const cup = shadowy(new THREE.Mesh(new THREE.CylinderGeometry(.3, .3, .2, 24), dark)); cup.rotation.z = Math.PI / 2; cup.position.set(sx * 1.0, 0, 0); ph.add(cup); const pad = new THREE.Mesh(new THREE.CylinderGeometry(.22, .22, .06, 20), mat('#ffd24a')); pad.rotation.z = Math.PI / 2; pad.position.set(sx * 1.12, 0, 0); ph.add(pad); }
  ph.position.set(0, C.o.L + C.o.H * .62, 0); C.body.add(ph); C.acc.phones = ph;
  return C;
}
// —— Bully：又宽又大的深紫方块，条纹睡帽，永远在睡（和 ep6 film 同一份造型）——
export function makeBully() {
  const C = makeBlock({ W: 4.0, H: 2.9, D: 2.0, L: .4, legW: .34, col: '#5e52a0', colS: '#463c80', eyeS: .9, eyeGap: .2, r: .14 });
  const cap = new THREE.Group();
  const cone = shadowy(new THREE.Mesh(new THREE.ConeGeometry(1.4, 2.0, 24), mat('#f2f0ff', { map: textTex(64, 256, (c, w, h) => { c.fillStyle = '#f2f0ff'; c.fillRect(0, 0, w, h); c.fillStyle = '#9fb0e8'; for (let i = 0; i < 8; i++) c.fillRect(0, i * 32, w, 14); }) })));
  cone.position.set(.5, 1.0, 0); cone.rotation.z = -.6; cap.add(cone);
  const pom = new THREE.Mesh(new THREE.SphereGeometry(.3, 14, 10), mat('#ffffff')); pom.position.set(1.4, 1.5, 0); cap.add(pom); C.acc.pom = pom;
  const brim = new THREE.Mesh(new THREE.TorusGeometry(1.35, .2, 10, 30), mat('#9fb0e8')); brim.rotation.x = Math.PI / 2; cap.add(brim);
  cap.position.y = .4 + 2.9; C.body.add(cap); C.acc.cap = cap;
  return C;
}
// —— 小山：淡紫小方块 + 粉蝴蝶结 ——
export function makeXiaoshan() {
  const C = makeBlock({ W: 1.12, H: .98, D: .8, L: .18, legW: .12, col: '#b6a4ec', colS: '#9484cc', armW: .2, armH: .2, eyeGap: .25, eyeY: .4, eyeS: .55, shine: true, blush: true, r: .16 });
  const bow = new THREE.Group(), pink = mat('#ff7aa8', { rough: .45 });
  for (const sx of [-1, 1]) { const w = shadowy(new THREE.Mesh(new THREE.ConeGeometry(.2, .36, 16), pink)); w.rotation.z = sx * Math.PI / 2; w.position.x = sx * .18; bow.add(w); }
  bow.add(new THREE.Mesh(new THREE.SphereGeometry(.09, 12, 8), pink));
  bow.position.set(0, top(C) + .1, .05); C.body.add(bow);
  return C;
}
// —— 方块化 GROKBOT ——
export function makeSize() {
  const C = makeBlock({ W: 2.1, H: 1.76, D: 1.4, L: .32, legW: .22, col: '#4da3ff', colS: '#2f7fd8', eyeType: 'dot', eyeS: .8, r: .12 });
  const band = rbox(2.14, .16, 1.44, .05, mat('#ffffff', { transparent: true, opacity: .8 })); band.position.y = C.o.L + C.o.H * .3; C.body.add(band);
  return C;
}
export function magnifier(s = 1) {
  const g = new THREE.Group();
  const h = shadowy(new THREE.Mesh(new THREE.CylinderGeometry(.06, .07, .6, 10), mat('#7a5a3a'))); h.position.set(0, -.3, 0); g.add(h);
  const ring = shadowy(new THREE.Mesh(new THREE.TorusGeometry(.32, .06, 10, 28), mat('#2a2430', { rough: .3 }))); ring.position.y = .3; g.add(ring);
  const glass = new THREE.Mesh(new THREE.CircleGeometry(.3, 28), mat('#d8f2ff', { transparent: true, opacity: .55, rough: .05, side: THREE.DoubleSide })); glass.position.y = .3; g.add(glass);
  g.scale.setScalar(s); return g;
}
// —— Eva：悬浮白机器人，深色面罩里 LED 眼（面罩是一张发光贴图：眼睛 / 滚动代码 / 死机 ×）——
export function makeEva() {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const shell = mat('#eef2f6', { rough: .35 });
  const torso = rbox(2.4, 2.8, 1.7, .56, shell); torso.position.y = 1.4; body.add(torso);
  const visor = rbox(1.72, 1.1, .1, .3, mat('#1e2a3a', { rough: .25 })); visor.position.set(0, 1.85, .84); body.add(visor);
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 160; const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(1.56, .975), basic('#ffffff', { map: tex, transparent: true })); face.position.set(0, 1.85, .9); body.add(face);
  const ant = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, .5, 8), mat('#1b1422')); ant.position.y = 3.05; body.add(ant);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(.15, 14, 10), mat('#ff5a6a', { emissive: new THREE.Color('#ff2a3a'), emissiveIntensity: .6 })); bulb.position.y = 3.35; body.add(bulb);
  const arms = [];
  for (const sx of [-1, 1]) { const p = new THREE.Group(); p.position.set(sx * 1.32, 1.3, 0); const a = rbox(.38, .74, .38, .18, shell); a.position.y = -.2; p.add(a); body.add(p); arms.push(p); }
  const glow = new THREE.Mesh(new THREE.CircleGeometry(.9, 32), basic('#7af0ff', { transparent: true, opacity: .45, depthWrite: false })); glow.rotation.x = -Math.PI / 2; glow.position.y = .02; root.add(glow);
  const blob = new THREE.Mesh(new THREE.CircleGeometry(1, 32), basic('#000000', { transparent: true, opacity: .16, depthWrite: false })); blob.rotation.x = -Math.PI / 2; blob.scale.set(1.2, .9, 1); blob.position.y = .01; root.add(blob);
  return { root, body, arms, face: { cv, ctx: cv.getContext('2d'), tex }, glow, kind: 'eva' };
}
export function poseEva(E, P) {
  const t = P.t || 0;
  E.root.position.set(P.x || 0, P.y || 0, P.z || 0); E.root.rotation.y = P.ry || 0; E.root.scale.setScalar(P.s ?? 1);
  E.body.position.y = .5 + Math.sin(t * 3) * .08 + (P.lift || 0); E.body.rotation.z = P.lean || 0;
  E.arms[0].rotation.x = P.armL ?? 0; E.arms[1].rotation.x = P.armR ?? 0;
  E.glow.material.opacity = .3 + .18 * Math.sin(t * 8);
  const g = E.face.ctx, W = 256, H = 160, lx = (P.look || [0, 0])[0] * 18; g.clearRect(0, 0, W, H);
  const eyes = P.eyes || 'normal', INK = E.ink || '#7af0ff';   // E.ink / E.code：别的团队的机器人（金融团队的 Q9 = 琥珀色 LED、滚因子代码）
  if (eyes === 'code') {   // LED 眼变成滚动代码
    g.font = 'bold 22px Menlo,monospace'; g.fillStyle = INK;
    const L = E.code || ['const ep = render()', 'if (frame%24) push', 'await bully.run()', 'fix(audit.clip)', 'for (s of shots)', 'return ok;'];
    for (let i = 0; i < 6; i++) { const k = (Math.floor(t * 6) + i) % L.length; g.globalAlpha = .45 + i * .1; g.fillText(L[k].slice(0, 2 + ((t * 30 + i * 7) % 18 | 0)), 14, 26 + i * 25); }
    g.globalAlpha = 1;
  } else if (eyes === 'x') { g.strokeStyle = '#ff6a7a'; g.lineWidth = 12; g.lineCap = 'round'; for (const sx of [-1, 1]) { const cx = W / 2 + sx * 52; g.beginPath(); g.moveTo(cx - 20, 60); g.lineTo(cx + 20, 100); g.moveTo(cx + 20, 60); g.lineTo(cx - 20, 100); g.stroke(); } }
  else if (eyes === 'charge') {   // 充电：电池图标，电量一格一格往上涨
    g.strokeStyle = '#5dffa0'; g.fillStyle = '#5dffa0'; g.lineWidth = 8; g.beginPath(); g.roundRect(W / 2 - 60, 50, 110, 60, 10); g.stroke(); g.fillRect(W / 2 + 54, 68, 12, 24);
    const lv = Math.floor((t * 1.5) % 5); for (let i = 0; i < lv; i++) g.fillRect(W / 2 - 50 + i * 21, 60, 16, 40);
  }
  else if (eyes === 'sleep') { g.strokeStyle = INK; g.lineWidth = 10; g.lineCap = 'round'; for (const sx of [-1, 1]) { g.beginPath(); g.moveTo(W / 2 + sx * 52 - 24, 82); g.lineTo(W / 2 + sx * 52 + 24, 82); g.stroke(); } }
  else { g.fillStyle = INK; const hh = eyes === 'happy' ? 12 : 30; for (const sx of [-1, 1]) { g.beginPath(); g.roundRect(W / 2 + sx * 52 - 26 + lx, 80 - hh / 2, 52, hh, 10); g.fill(); } }
  E.face.tex.needsUpdate = true;
}
// —— 外部 AI 参谋（只出方案，不执行）：和小克一家同一套圆角方块 + 圆点眼，各带一个小标志 ——
// GPT：翠绿方块 + 头顶三环交叠的白色"结"
export function makeGpt() {
  const C = makeBlock({ W: 1.7, H: 1.46, D: 1.15, L: .3, legW: .18, col: '#3fc79a', colS: '#249a74', armW: .3, armH: .3, eyeType: 'dot', eyeS: .78, r: .14 });
  const knot = new THREE.Group(), wm = mat('#f4fbf8', { rough: .35 });
  for (let i = 0; i < 3; i++) { const r = shadowy(new THREE.Mesh(new THREE.TorusGeometry(.2, .05, 10, 28), wm)); r.rotation.set(Math.PI / 2, 0, 0); r.rotation.y = i * Math.PI / 3; r.rotation.order = 'YXZ'; r.position.set(Math.cos(i * TAU / 3) * .09, 0, Math.sin(i * TAU / 3) * .09); knot.add(r); }
  knot.position.set(0, top(C) + .2, 0); C.body.add(knot); C.acc.knot = knot;
  return C;
}
// Gemini：蓝紫方块 + 头顶一大一小两颗四角星（双子）
export function makeGemini() {
  const C = makeBlock({ W: 1.6, H: 1.4, D: 1.1, L: .3, legW: .17, col: '#8a96ff', colS: '#6a76e6', armW: .28, armH: .28, eyeGap: .22, eyeY: .42, eyeS: .62, shine: true, r: .16 });
  const star4 = (R, c) => { const sh = new THREE.Shape(); for (let k = 0; k < 8; k++) { const a = -Math.PI / 2 + k / 8 * TAU, r = k % 2 ? R * .28 : R; k ? sh.lineTo(Math.cos(a) * r, -Math.sin(a) * r) : sh.moveTo(Math.cos(a) * r, -Math.sin(a) * r); } return shadowy(new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: .08, bevelEnabled: true, bevelSize: .03, bevelThickness: .03, bevelSegments: 1 }), mat(c, { rough: .3 }))); };
  const g = new THREE.Group(), a = star4(.36, '#d6dcff'), b = star4(.2, '#ffd8f2'); b.position.set(.42, .26, 0); g.add(a, b);
  g.position.set(-.1, top(C) + .38, -.04); C.body.add(g); C.acc.stars = g;
  return C;
}
// Qwen：紫色方块 + 本机电源线（本地模型，在这台 Mac 上跑）+ 小天线
export function makeQwen() {
  const C = makeBlock({ W: 1.6, H: 1.4, D: 1.1, L: .3, legW: .17, col: '#a08af2', colS: '#7e66d6', armW: .28, armH: .28, eyeGap: .22, eyeY: .42, eyeS: .6, blush: true, r: .16 });
  const ant = new THREE.Mesh(new THREE.CylinderGeometry(.035, .035, .42, 8), mat('#2a2430')); ant.position.set(.35, top(C) + .2, 0); C.body.add(ant);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(.11, 12, 8), mat('#c8b8ff', { emissive: new THREE.Color('#8a6cff'), emissiveIntensity: .5 })); bulb.position.set(.35, top(C) + .45, 0); C.body.add(bulb); C.acc.bulb = bulb;
  const cord = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0, C.o.L + .4, -C.o.D / 2), V(0, C.o.L + .1, -C.o.D / 2 - .35), V(.2, .03, -C.o.D / 2 - .8), V(.5, .03, -C.o.D / 2 - 1.4)]), 16, .035, 6), mat('#2a2430')); C.body.add(cord);
  const plug = rbox(.18, .1, .26, .03, mat('#e8e4f4')); plug.position.set(.5, .06, -C.o.D / 2 - 1.5); C.body.add(plug);
  return C;
}
// Grok：深色方块 + 一条浅色面罩（眼睛画在面罩上）+ 斜杠天线。没入职时半透明（"候选人"）
export function makeGrok() {
  const C = makeBlock({ W: 1.7, H: 1.46, D: 1.15, L: .3, legW: .18, col: '#3a3a48', colS: '#2a2a36', armW: .3, armH: .3, eyeType: 'dot', eyeS: .74, r: .12 });
  const visor = rbox(1.5, .66, .06, .1, mat('#e6eaf2', { rough: .3 })); visor.position.set(0, C.o.L + C.o.H / 2, C.o.D / 2 + .002); C.body.add(visor);
  const slash = rbox(.1, .62, .1, .04, mat('#e6eaf2', { rough: .3 })); slash.position.set(.3, top(C) + .26, 0); slash.rotation.z = -.5; C.body.add(slash); C.acc.slash = slash;
  C.ghost = on => { if (C.isGhost === on) return; C.root.traverse(o => { if (o.isMesh && o.material && o.material !== C.face?.mesh?.material) { const m = o.material; if (m.userData.op0 === undefined) m.userData.op0 = m.opacity; m.transparent = on || m.userData.op0 < 1; m.opacity = on ? .32 : m.userData.op0; m.depthWrite = !on; } }); C.isGhost = on; };
  return C;
}
// （Evan 的白球角色 2026-10-25 拆掉了：他是坐在屏幕前看办公室的人，不是员工；旧代码在 _bak-noboss-20261025/crew3d.js）
// —— Mr. Grey 头顶的乌云 + 雨 ——
export function makeCloud() {
  const g = new THREE.Group(), m = mat('#6a7486', { rough: 1 });
  for (let i = 0; i < 6; i++) { const s = shadowy(new THREE.Mesh(new THREE.SphereGeometry(.55 + (i % 3) * .14, 16, 12), m)); s.position.set((i - 2.5) * .45, Math.sin(i * 1.9) * .15 + (i % 2) * .12, (i % 3 - 1) * .2); s.scale.y = .72; g.add(s); }
  const rain = []; const rm = basic('#3a86e8');
  for (let i = 0; i < 18; i++) { const r = new THREE.Mesh(new THREE.CapsuleGeometry(.05, .32, 3, 6), rm); g.add(r); rain.push(r); }
  return { g, rain };
}
export function poseCloud(Cl, t, on, rainOn, base) {
  Cl.g.visible = on > .01; Cl.g.scale.setScalar(Math.max(.01, on));
  Cl.rain.forEach((r, i) => { const u = ((t * 1.6 + i * .37) % 1); r.visible = rainOn; r.position.set(-1.1 + (i % 6) * .44, -.4 - u * (base ?? 2.4), ((i % 3) - 1) * .25); });
}
