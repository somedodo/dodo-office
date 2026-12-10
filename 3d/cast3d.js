// cast3d.js — 从 knowledge-videos/claude-toon/ep6-3d/film/cast3d.js 原样复制（AI 办公室 3D 样片复用同一套引擎）；只加了 eyeType:'dot'（GROKBOT 方块化用的圆点眼）、脸贴图按需重画（省 CPU）
// cast3d.js — 小克一家的 3D 版：圆角方块拼的玩具感小人（造型照 2D 设定：方身子、竖条眼、两截短手、四条小腿，没有嘴）
// 眼睛画在身子正面的一张透明贴图上（每帧重画），所以 2D 版的所有表情都能照搬：normal/happy/wide/sad/angry/x/dizzy/squint/heart/star/droop/sleep
// 单位：1 = 2D 里的 100px。原点在脚底中心，+y 向上，正面朝 +z。
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const TAU = Math.PI * 2, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), lerp = (a, b, u) => a + (b - a) * u;
export const mat = (col, o = {}) => { const { rough, ...rest } = o; return new THREE.MeshStandardMaterial({ color: col, roughness: rough ?? .55, metalness: 0, ...rest }); };
const shadowy = m => { m.castShadow = true; m.receiveShadow = true; return m; };
export const rbox = (w, h, d, r, m) => shadowy(new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 4, Math.min(r, w / 2, h / 2, d / 2)), m));

// —— 脸：一张 canvas 贴图 ——
function makeFace(W, H, opts) {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = Math.round(512 * H / W);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(W * .98, H * .98), new THREE.MeshStandardMaterial({ map: tex, transparent: true, depthWrite: false, roughness: .85, metalness: 0 }));
  return { cv, ctx: cv.getContext('2d'), tex, mesh: m, W, H, opts };
}
const INK = '#1b1422';
function drawFace(F, P) {
  const { ctx: g, cv } = F, k = cv.width / F.W / 100, o = F.opts;   // k：2D 像素 → 贴图像素
  g.clearRect(0, 0, cv.width, cv.height); g.save(); g.scale(k, k);
  const w = F.W * 100, h = F.H * 100, t = P.t || 0, eyes = P.eyes || 'normal';
  const lx = clamp((P.look || [0, 0])[0], -1, 1) * 12, ly = clamp((P.look || [0, 0])[1], -1, 1) * 10;
  const ex = w * (o.eyeGap ?? .22), ey = h * (o.eyeY ?? .37), S = o.eyeS ?? 1;
  g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = INK; g.fillStyle = INK;
  // 妆、黑眼圈、腮红（在眼睛下面）
  const TI = clamp(P.tired || 0, 0, 1), pa = clamp(P.paint || 0, 0, 1), sm = clamp(P.smear || 0, 0, 1);
  if (o.blush) { g.fillStyle = 'rgba(255,106,154,.55)'; for (const sx of [-1, 1]) { g.beginPath(); g.ellipse(w / 2 + sx * w * .3, ey + 40 * S, 22 * S, 13 * S, 0, 0, TAU); g.fill(); } }
  if (pa > 0) { g.globalAlpha = pa; g.fillStyle = '#fbf8f2'; for (const sx of [-1, 1]) { g.beginPath(); g.ellipse(w / 2 + sx * ex + lx * .6, ey, 46, 56, 0, 0, TAU); g.fill(); if (sm) for (let i = 0; i < 3; i++) { const x = w / 2 + sx * ex - 24 + i * 24; g.fillRect(x - 8, ey + 30, 16, 24 + sm * (40 + i * 20)); } } g.fillStyle = 'rgba(255,122,138,.85)'; for (const sx of [-1, 1]) { g.beginPath(); g.ellipse(w / 2 + sx * w * .36, ey + 68, 22, 16, 0, 0, TAU); g.fill(); } g.globalAlpha = 1; }
  if (TI > .02) { g.globalAlpha = Math.min(1, TI * 1.2); g.strokeStyle = '#5a4660'; g.lineWidth = 10; for (const sx of [-1, 1]) { g.beginPath(); g.ellipse(w / 2 + sx * ex + lx, ey + 36 + ly, 30, 14, 0, .15, Math.PI - .15); g.stroke(); } g.globalAlpha = 1; }
  // —— 万圣节妆（P.makeup）：在眼睛下面画的那一层 ——
  const MK = P.makeup, cx0 = w / 2, Rr = (x, y, ww, hh, r, c) => { g.fillStyle = c; g.beginPath(); g.roundRect(x, y, ww, hh, r); g.fill(); };
  if (MK === 'vampire') {   // 美人尖发际线 + 眼下紫影
    g.fillStyle = '#2a1430'; g.beginPath(); g.moveTo(0, 0); g.lineTo(w, 0); g.lineTo(w, 22); g.quadraticCurveTo(w * .7, 22, cx0, 62); g.quadraticCurveTo(w * .3, 22, 0, 22); g.closePath(); g.fill();
    g.fillStyle = 'rgba(110,40,120,.45)'; for (const sx of [-1, 1]) { g.beginPath(); g.ellipse(cx0 + sx * ex, ey + 30, 34, 16, 0, 0, TAU); g.fill(); }
  } else if (MK === 'witch') {   // 上挑猫眼影 + 泪痣
    g.fillStyle = 'rgba(40,20,60,.85)'; for (const sx of [-1, 1]) { g.beginPath(); g.moveTo(cx0 + sx * (ex - 26), ey - 22); g.quadraticCurveTo(cx0 + sx * ex, ey - 44, cx0 + sx * (ex + 40), ey - 40); g.lineTo(cx0 + sx * (ex + 22), ey - 18); g.closePath(); g.fill(); }
    g.fillStyle = '#1b1422'; g.beginPath(); g.arc(cx0 - ex + 30, ey + 42, 6, 0, TAU); g.fill();
  } else if (MK === 'devil') { g.fillStyle = 'rgba(220,38,38,.7)'; for (const sx of [-1, 1]) { g.beginPath(); g.arc(cx0 + sx * w * .36, ey + 30, 14, 0, TAU); g.fill(); } }
  else if (MK === 'frank') { g.strokeStyle = '#1b1422'; g.lineWidth = 6; g.beginPath(); g.moveTo(cx0 - 50, 22); g.lineTo(cx0 + 50, 22); g.stroke(); for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(cx0 + i * 20, 12); g.lineTo(cx0 + i * 20, 32); g.stroke(); } }
  else if (MK === 'ghostkid') { g.fillStyle = 'rgba(120,190,255,.9)'; for (const sx of [-1, 1]) { g.beginPath(); g.ellipse(cx0 + sx * ex, ey + 40, 7, 12, 0, 0, TAU); g.fill(); } }
  else if (MK === 'wizard') { g.fillStyle = '#ffd84a'; for (const [x, y] of [[-ex - 30, ey - 30], [ex + 34, ey + 20], [ex + 20, ey - 40]]) { g.beginPath(); for (let k = 0; k < 8; k++) { const r = k % 2 ? 3 : 10, a = k / 8 * TAU; g.lineTo(cx0 + x + Math.cos(a) * r, y + Math.sin(a) * r); } g.fill(); } }
  else if (MK === 'cat') { g.strokeStyle = '#1b1422'; g.lineWidth = 4; for (const sx of [-1, 1]) for (let k = -1; k <= 1; k++) { g.beginPath(); g.moveTo(cx0 + sx * 20, ey + 48); g.lineTo(cx0 + sx * 70, ey + 40 + k * 12); g.stroke(); } g.fillStyle = '#ff7aa8'; g.beginPath(); g.moveTo(cx0 - 9, ey + 40); g.lineTo(cx0 + 9, ey + 40); g.lineTo(cx0, ey + 52); g.fill(); }
  else if (MK === 'fire') { g.strokeStyle = '#1b1422'; g.lineWidth = 9; for (const sx of [-1, 1]) { g.beginPath(); g.moveTo(cx0 + sx * (ex + 22), ey - 44); g.lineTo(cx0 + sx * (ex - 18), ey - 30); g.stroke(); } }
  else if (MK === 'alien') { g.fillStyle = '#fff'; g.beginPath(); g.arc(cx0, 26, 16, 0, TAU); g.fill(); g.fillStyle = '#1b1422'; g.beginPath(); g.arc(cx0, 27, 8, 0, TAU); g.fill(); }
  else if (MK === 'robot') { Rr(cx0 - ex - 34, ey - 14, ex * 2 + 68, 30, 8, '#1b1422'); }
  else if (MK === 'pirate') { g.strokeStyle = '#1b1422'; g.lineWidth = 4; g.beginPath(); g.moveTo(0, ey - 50); g.lineTo(w, ey + 10); g.stroke(); Rr(cx0 - ex - 22, ey - 24, 44, 46, 18, '#1b1422'); }
  else if (MK === 'mummy') { g.fillStyle = 'rgba(240,236,224,.95)'; Rr(0, ey - 46, w, 20, 6, 'rgba(240,236,224,.95)'); Rr(0, ey + 22, w, 18, 6, 'rgba(240,236,224,.95)'); }
  g.strokeStyle = INK; g.fillStyle = INK;
  for (const sx of [-1, 1]) {
    const cx = w / 2 + sx * ex + lx, cy = ey + ly;
    g.save(); g.translate(cx, cy); g.scale(S, S);
    const R = (x, y, ww, hh, r) => { g.beginPath(); g.roundRect(x, y, ww, hh, r); g.fill(); };
    if (eyes === 'happy') { g.lineWidth = 10; g.beginPath(); g.moveTo(-18, 12); g.lineTo(0, -10); g.lineTo(18, 12); g.stroke(); }
    else if (eyes === 'sleep') { g.lineWidth = 9; g.beginPath(); g.moveTo(-18, 0); g.quadraticCurveTo(0, 16, 18, 0); g.stroke(); }
    else if (eyes === 'sad') R(-14, 6, 28, 24, 4);
    else if (eyes === 'wide') { R(-18, -40, 36, 74, 8); g.fillStyle = '#fff'; R(-8, -30, 10, 14, 3); }
    else if (eyes === 'angry') { g.beginPath(); g.moveTo(-15, -14 + sx * 10); g.lineTo(15, -14 - sx * 10); g.lineTo(15, 26); g.lineTo(-15, 26); g.fill(); }
    else if (eyes === 'x') { g.lineWidth = 9; g.beginPath(); g.moveTo(-16, -16); g.lineTo(16, 16); g.moveTo(16, -16); g.lineTo(-16, 16); g.stroke(); }
    else if (eyes === 'dizzy') { g.lineWidth = 6; g.beginPath(); for (let i = 0; i <= 30; i++) { const a = i / 30 * TAU * 2.2 + t * 8 * sx, r = 3 + i * .6; i ? g.lineTo(Math.cos(a) * r, Math.sin(a) * r) : g.moveTo(Math.cos(a) * r, Math.sin(a) * r); } g.stroke(); }
    else if (eyes === 'squint') { g.lineWidth = 12; g.beginPath(); g.moveTo(-16, 0); g.lineTo(16, 0); g.stroke(); }
    else if (eyes === 'droop') { R(-14, -4, 28, 30, 4); g.lineWidth = 9; g.beginPath(); g.moveTo(-22, -4 - sx * 3); g.lineTo(22, -4 + sx * 3); g.stroke(); }
    else if (eyes === 'heart') { const b = 1.25 * (1 + .12 * Math.sin(t * 14)); g.scale(b, b); g.fillStyle = '#ff5a7a'; g.beginPath(); g.moveTo(0, 16); g.bezierCurveTo(-26, 0, -16, -24, 0, -9); g.bezierCurveTo(16, -24, 26, 0, 0, 16); g.fill(); }
    else if (eyes === 'star') { g.fillStyle = '#ffd84a'; g.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 9 : 24, a = i / 10 * TAU - Math.PI / 2 + t * 3; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.fill(); g.lineWidth = 4; g.stroke(); }
    else if (o.eyeType === 'dot') { g.beginPath(); g.arc(0, 0, eyes === 'wide' ? 30 : 22, 0, TAU); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(7, -8, 6, 0, TAU); g.fill(); g.fillStyle = INK; }
    else { R(-14, -26, 28, 52, 5); if (o.shine) { g.fillStyle = '#fff'; g.beginPath(); g.arc(5, -14, 5, 0, TAU); g.fill(); } }
    if (o.lashes && eyes !== 'happy' && eyes !== 'sleep') { g.lineWidth = 6; g.strokeStyle = INK; for (let j = 0; j < 2; j++) { const bx = sx * (12 + j * 4), by = -18 - j * 9; g.beginPath(); g.moveTo(bx, by); g.lineTo(bx + sx * 16, by - 6 - j * 4); g.stroke(); } }
    g.restore();
  }
  if (P.fangs) { const fy = ey + 52 * S + (P.fangDrop || 0); g.fillStyle = '#e9dfcc'; g.strokeStyle = INK; g.lineWidth = 4; for (const sx of [-1, 1]) { g.beginPath(); g.moveTo(cx0 + sx * 8 * S, fy); g.lineTo(cx0 + sx * 30 * S, fy); g.lineTo(cx0 + sx * 19 * S, fy + 30 * S); g.closePath(); g.fill(); g.stroke(); } }
  if (P.fang1) { const fy = ey + 40 * S; g.fillStyle = '#e9dfcc'; g.strokeStyle = INK; g.lineWidth = 3; g.beginPath(); g.moveTo(cx0 + 10, fy); g.lineTo(cx0 + 30, fy); g.lineTo(cx0 + 20, fy + 20); g.closePath(); g.fill(); g.stroke(); }
  g.restore(); F.tex.needsUpdate = true;
}

// —— 方块小人 ——
// o: {W,H,D,L(腿长),legW,col,colS(腿/手稍深),eyeGap,eyeY,eyeS,shine,lashes,blush}
export function makeBlock(o) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const M = mat(o.col), ML = mat(o.colS || o.col);
  const torso = rbox(o.W, o.H, o.D, o.r ?? .12, M); torso.position.y = o.L + o.H / 2; body.add(torso);
  const legs = [], lw = o.legW ?? .26;
  for (const x of [-.39, -.24, .24, .39]) { const lg = rbox(lw, o.L + .1, lw, .05, ML); lg.position.set(x * o.W, (o.L + .1) / 2, 0); body.add(lg); legs.push(lg); }
  const arms = [];
  for (const sx of [-1, 1]) { const piv = new THREE.Group(); piv.position.set(sx * o.W / 2, o.L + o.H * .4, 0); const a = rbox(o.armW ?? .46, o.armH ?? .44, .44, .06, ML); a.position.x = sx * (o.armW ?? .46) * .42; piv.add(a); body.add(piv); arms.push(piv); }
  const face = makeFace(o.W, o.H, o); face.mesh.position.set(0, o.L + o.H / 2, o.D / 2 + .012); body.add(face.mesh);
  const shadowBlob = new THREE.Mesh(new THREE.CircleGeometry(1, 32), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: .18, depthWrite: false }));
  shadowBlob.rotation.x = -Math.PI / 2; shadowBlob.scale.set(o.W * .55, o.D * .6, 1); shadowBlob.position.y = .005; root.add(shadowBlob);
  return { root, body, torso, legs, arms, face, o, M, ML, baseCol: new THREE.Color(o.col), baseColS: new THREE.Color(o.colS || o.col), acc: {} };
}
const GREY = new THREE.Color('#a39a94'), GREYS = new THREE.Color('#7a716c');
// P: {x,y,z,ry,s,sq,lean,tilt,lift,eyes,look,armL,armR,run,t,tired,paint,smear,flat}
export function pose(C, P) {
  const o = C.o, t = P.t || 0, sq = P.sq ?? 1, s = P.s ?? 1;
  C.root.position.set(P.x || 0, P.y || 0, P.z || 0); C.root.rotation.y = P.ry || 0; C.root.scale.setScalar(s);
  C.body.position.y = P.lift || 0; C.body.rotation.z = P.lean || 0; C.body.rotation.x = P.tilt || 0;
  C.body.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
  C.root.children[1].scale.set(o.W * .55 * (1 - Math.min(.6, (P.lift || 0) / 6)), o.D * .6 * (1 - Math.min(.6, (P.lift || 0) / 6)), 1);
  const TI = clamp(P.tired || 0, 0, 1);
  C.M.color.copy(C.baseCol).lerp(GREY, TI); C.ML.color.copy(C.baseColS).lerp(GREYS, TI);
  C.arms[0].rotation.z = P.armL ?? .15;    // 和 2D 一样：负角 = 举起
  C.arms[1].rotation.z = -(P.armR ?? .15);
  const run = P.run || 0;
  C.legs.forEach((lg, i) => { const ph = t * 22 + i * Math.PI * .5; lg.position.y = (o.L + .1) / 2 + (run ? Math.max(0, Math.sin(ph)) * .2 * run : 0); lg.position.z = run ? Math.cos(ph) * .1 * run : 0; lg.visible = !P.flat; });
  // 脸贴图只在表情 / 视线真的变了才重画、重新上传（原来每帧每人一张 512 宽的贴图上传，是整帧最大的 CPU 开销之一）
  const L = P.look || [0, 0], q = v => Math.round((v || 0) * 20), anim = P.eyes === 'dizzy' || P.eyes === 'heart' || P.eyes === 'star';
  const key = `${P.eyes || 'normal'}|${q(L[0])}|${q(L[1])}|${q(P.tired)}|${q(P.paint)}|${q(P.smear)}|${P.makeup || ''}|${anim ? Math.floor((P.t || 0) * 15) : ''}`;
  if (key !== C.face.key) { C.face.key = key; drawFace(C.face, P); }
}

// —— 具体角色 ——
export const makeDodo = () => makeBlock({ W: 2.9, H: 1.96, D: 1.5, L: .5, col: '#d97757', colS: '#c4643f', r: .14 });
export function makeMireya() {
  const C = makeBlock({ W: 2.9, H: 1.96, D: 1.5, L: .5, col: '#8fc3e6', colS: '#7aaed2', shine: true, lashes: true, blush: true, r: .16 });
  // 星星发卡（头顶右角）
  const sh = new THREE.Shape(); for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k / 10 * TAU, r = k % 2 ? .15 : .34; k ? sh.lineTo(Math.cos(a) * r, -Math.sin(a) * r) : sh.moveTo(Math.cos(a) * r, -Math.sin(a) * r); }
  const star = shadowy(new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: .14, bevelEnabled: true, bevelSize: .04, bevelThickness: .04, bevelSegments: 2 }), mat('#ffd24a', { rough: .35 })));
  star.position.set(.98, .5 + 1.96 + .02, .3); star.rotation.z = -.25; C.body.add(star); C.acc.star = star;
  // 斜挎小包
  const bag = rbox(.78, .6, .3, .1, mat('#fff4dc')); bag.position.set(1.62, .5 + .45, .2); C.body.add(bag);
  const strap = new THREE.Mesh(new THREE.BoxGeometry(.06, 1.5, .06), mat('#c8a870')); strap.position.set(1.48, .5 + 1.2, .25); strap.rotation.z = .12; C.body.add(strap);
  return C;
}
export const makeCici = () => makeBlock({ W: 1.4, H: 1.18, D: 1.0, L: .26, legW: .16, col: '#f4a888', colS: '#e0906e', armW: .24, armH: .24, eyeGap: .2, eyeY: .41, eyeS: .62, r: .18 });
export function makeGrey() {
  const C = makeBlock({ W: 1.9, H: 3.4, D: 1.3, L: .44, legW: .2, col: '#8a94a8', colS: '#6a7488', eyeY: .3, eyeS: .62, eyeGap: .2, r: .1 });
  const hat = new THREE.Group(), hm = mat('#2a2430', { rough: .4 });
  const brim = shadowy(new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, .1, 40), hm)); hat.add(brim);
  const crown = shadowy(new THREE.Mesh(new THREE.CylinderGeometry(.74, .78, 1.2, 40), hm)); crown.position.y = .62; hat.add(crown);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(.79, .79, .2, 40), mat('#8a3a4a')); band.position.y = .2; hat.add(band);
  hat.position.y = .44 + 3.4 + .05; C.body.add(hat); C.acc.hat = hat;
  return C;
}
