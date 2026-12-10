// crowd.js — 员工"上班 / 去客厅歇着"的走位：每人一条从工位到客厅座位的路线（绕开桌子；坐沙发的人从走廊翻过椅背坐下，Eva 直接飞过去），
// 一个状态机（live：没活一阵子就去客厅；一来活就惊醒、跳起来、快步跑回工位），和样片/静帧里写死的时间表。
// 坐标：x 左右、z 前后（+z 朝镜头）、y 高。路线节点 [x, z, y(脚/屁股的支撑高度), 方式 'w'走 | 'h'跳 | 'f'飞]；最后一个是座位。
import * as THREE from 'three';
import { onTone } from './tone.js';

const SC = .66;
const hash = n => { n = Math.sin(n * 127.1 + 311.7) * 43758.5453; return n - Math.floor(n); };
const sstep = x => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
// desk = [x, z, y, ry]；seat = [x, z, y, ry]；sit = 坐着（藏腿、屁股落在 y 上）；act = 在客厅干嘛
// 2026-10-25：创作排整体右移、后移（CREW_SHIFT），工位和第一段走位跟着改；客厅座位不变。走位都从两张桌子之间的空当穿过去（≥ 1.2 m）
export const ROUTE = {
  dodo: { desk: [-1.6, 5.3, 0, 0], path: [[-3.4, 5.3], [-3.4, 5.75]], seat: [-6.6, 6.3, 0, .35], act: 'tea' },
  mireya: { desk: [-5.3, -.05, 0, .2], path: [[-3.95, -.05], [-3.95, 3.35], [-5.6, 3.35], [-5.6, 4.1]], seat: [-5.6, 4.95, .45, .2, 'h'], sit: true, act: 'book' },
  cici: { desk: [-2.6, .85, 0, -.35], path: [[-3.95, .85], [-3.95, 3.35], [-4.6, 3.35], [-4.6, 6.4]], seat: [-4.3, 7.1, .3, .2], sit: true, act: 'draw' },
  diandian: { desk: [.45, .15, 0, .15], path: [[2.45, .15], [2.45, 3.35], [3.9, 3.35]], seat: [3.9, 5.0, .45, 0, 'h'], sit: true, act: 'bob' },
  eva: { desk: [4.6, -.05, 0, -.05], path: [[6.9, -.05], [6.9, 3.35], [6.9, 6.1, 0, 'f']], seat: [7.0, 7.0, 0, -.35], act: 'charge' },
  size: { desk: [10.55, -1.95, 0, -.35], path: [[8.3, -1.95], [8.3, 3.35], [5.35, 3.35]], seat: [5.35, 5.0, .45, -.1, 'h'], sit: true, act: 'nap' },
  grey: { desk: [9.7, -4.9, 0, -.15], path: [[8.0, -4.9], [8.0, 3.35], [6.75, 3.35], [6.75, 5.9]], seat: [5.75, 6.6, 0, -.3], act: 'paper' },
  xiaoshan: { desk: [-8.0, 5.0, .5, .3], path: [[-6.8, 5.0, 0, 'h'], [-6.8, 3.35], [2.45, 3.35]], seat: [2.45, 5.0, .45, .1, 'h'], sit: true, act: 'phone' },
};
export const MOVERS = Object.keys(ROUTE);
// 客厅里谁和谁坐得近、会聊天（冒小对话泡）
export const CHAT_PAIRS = [['mireya', 'dodo'], ['xiaoshan', 'diandian'], ['grey', 'diandian']];   // 客厅分左右两边：左边 Mireya·Dodo，右边沙发那几个
const CHAT_LINES = { mireya: ['EP9 ending?', 'plot twist!', '…and then?', 'so cozy'], xiaoshan: ['13:00 slot ✓', 'likes ×2!', 'lol', 'trending!'], diandian: ['♪ 128 bpm', 'new beat!', 'drop it', 'hmm?'], dodo: ['tea?', 'all quiet', 'nice work', '☕'], grey: ['hmm.', 'rule #4…', 'typo.', 'fine.'] };

// 节点表：0 = 工位 … n = 座位
const NODES = {};
for (const k of MOVERS) {
  const R = ROUTE[k], N = [{ x: R.desk[0], z: R.desk[1], y: R.desk[2] || 0, m: 'w' }];
  for (const p of R.path) N.push({ x: p[0], z: p[1], y: p[2] || 0, m: p[3] || 'w' });
  N.push({ x: R.seat[0], z: R.seat[1], y: R.seat[2] || 0, m: R.seat[4] || 'w' });
  NODES[k] = N;
}
export const nodesOf = k => NODES[k];
const SEGDUR = { h: .62, f: 1.0 };
const segLen = (a, b) => Math.hypot(b.x - a.x, b.z - a.z);

// 位置：s ∈ [0, n]（整数 = 正好在节点上）。dir 用来决定走路时面朝哪边
export function placeAt(k, s, dir, t) {
  const N = NODES[k], R = ROUTE[k], n = N.length - 1; s = Math.max(0, Math.min(n, s));
  const j = Math.min(n - 1, Math.floor(s)), f = s - j, A = N[j], B = N[j + 1], m = B.m;
  const out = { x: 0, z: 0, y: 0, ry: 0, moving: false, hop: 0, mode: m, atDesk: s <= 1e-4, atSeat: s >= n - 1e-4, sit: false };
  if (out.atDesk) { Object.assign(out, { x: R.desk[0], z: R.desk[1], y: R.desk[2] || 0, ry: R.desk[3] }); return out; }
  if (out.atSeat) { Object.assign(out, { x: R.seat[0], z: R.seat[1], y: R.seat[2] || 0, ry: R.seat[3], sit: !!R.sit }); return out; }
  const e = m === 'w' ? f : sstep(f);
  out.x = A.x + (B.x - A.x) * e; out.z = A.z + (B.z - A.z) * e; out.y = A.y + (B.y - A.y) * e;
  out.moving = dir !== 0;
  const dx = (B.x - A.x) * (dir < 0 ? -1 : 1), dz = (B.z - A.z) * (dir < 0 ? -1 : 1);
  out.ry = Math.abs(dx) + Math.abs(dz) > 1e-4 ? Math.atan2(dx, dz) : 0;
  if (m === 'h' || m === 'f') {
    const H = (m === 'f' ? 2.3 : 1.05) + Math.max(A.y, B.y);
    out.hop = 4 * f * (1 - f) * H; out.y += out.hop;
    // 跳上座位：快落地时转向座位朝向、坐下
    const toSeat = (dir >= 0 && j + 1 === n) || (dir < 0 && j + 1 === n);
    if (toSeat && R.sit && B.y > 0) { const w = sstep((f - .45) / .5); out.ry = lerpAng(out.ry, R.seat[3], dir >= 0 ? w : 1 - w); out.sit = dir >= 0 ? f > .82 : f > .82; }
  }
  return out;
}
const lerpAng = (a, b, u) => { let d = ((b - a + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI; return a + d * u; };
export { lerpAng };

// 沿路线推进 s：speed 单位/秒（走路），跳/飞按固定时长
export function advance(k, s, dir, dt, speed) {
  const N = NODES[k], n = N.length - 1; let budget = dt;
  for (let g = 0; g < 8 && budget > 1e-5; g++) {
    if ((dir > 0 && s >= n) || (dir < 0 && s <= 0)) break;
    const j = dir > 0 ? Math.floor(s + 1e-6) : Math.ceil(s - 1e-6) - 1, A = N[j], B = N[j + 1];
    const T = SEGDUR[B.m] ? SEGDUR[B.m] * (dir < 0 ? .8 : 1) : Math.max(.05, segLen(A, B) / speed);
    const end = dir > 0 ? j + 1 : j, rem = Math.abs(end - s) * T;
    if (rem <= budget) { s = end; budget -= rem; } else { s += dir * budget / T; budget = 0; }
  }
  return Math.max(0, Math.min(n, s));
}
// 样片用：从 s0 出发、方向 dir、走了 el 秒之后的 s（纯函数）
export const sAfter = (k, s0, dir, el, speed) => el <= 0 ? s0 : advance(k, s0, dir, el, speed);

// ---------- 客厅里的小道具（挂在身上，按活动显示） ----------
export function makeLoungeProps(C, { night = true } = {}) {
  const m = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: .6, ...o });
  const tex = (w, h, f) => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; f(cv.getContext('2d'), w, h); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t; };
  const P = {};
  // Mireya 的书（打开的两页）
  { const g = new THREE.Group(), pg = tex(128, 96, (c, w, h) => { c.fillStyle = '#fffaf0'; c.fillRect(0, 0, w, h); c.fillStyle = '#8a7a90'; for (let i = 0; i < 7; i++) c.fillRect(10, 12 + i * 11, w - 20 - (i % 3) * 14, 4); });
    const cover = new THREE.Mesh(new THREE.BoxGeometry(1.25, .9, .05), m('#c0405a')); g.add(cover);
    for (const sx of [-1, 1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(.58, .82), new THREE.MeshStandardMaterial({ map: pg, roughness: .9, emissive: new THREE.Color(night ? '#ffffff' : '#000'), emissiveMap: pg, emissiveIntensity: night ? .25 : 0 })); p.position.set(sx * .31, 0, .03); p.rotation.y = -sx * .18; g.add(p); }
    g.position.set(0, C.mireya.o.L + C.mireya.o.H * .38, C.mireya.o.D / 2 + .45); g.rotation.x = -.7; C.mireya.body.add(g); P.book = g; }
  // Dodo 的茶杯（右手）
  { const g = new THREE.Group(); const cup = new THREE.Mesh(new THREE.CylinderGeometry(.2, .17, .32, 16), m('#fff2c8')); g.add(cup); const hd = new THREE.Mesh(new THREE.TorusGeometry(.09, .03, 6, 12), m('#fff2c8')); hd.position.x = .22; g.add(hd);
    g.position.set(.45, .05, .3); C.dodo.arms[1].add(g); P.mug = g; }
  // Mr. Grey 的报纸（举在胸前）
  { const pt = tex(256, 192, (c, w, h) => { c.fillStyle = '#efe9dc'; c.fillRect(0, 0, w, h); c.fillStyle = '#1b1422'; c.font = '700 26px Georgia,serif'; c.fillText('THE DAILY TOKEN', 14, 32); c.fillRect(12, 40, w - 24, 3); c.fillStyle = '#6a6470'; for (let i = 0; i < 9; i++) { c.fillRect(14, 54 + i * 14, 108, 6); c.fillRect(134, 54 + i * 14, 108, 6); } c.fillStyle = '#c0405a'; c.fillRect(134, 54, 108, 50); });
    const g = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.25), new THREE.MeshStandardMaterial({ map: pt, side: THREE.DoubleSide, roughness: .95, emissive: new THREE.Color(night ? '#ffffff' : '#000'), emissiveMap: pt, emissiveIntensity: night ? .22 : 0 }));
    g.position.set(0, C.grey.o.L + C.grey.o.H * .42, C.grey.o.D / 2 + .55); g.rotation.x = -.15; C.grey.body.add(g); P.paper = g; }
  // Cici 的小画纸（放在面前地上）
  { const pt = tex(128, 96, (c, w, h) => { c.fillStyle = '#fffdf6'; c.fillRect(0, 0, w, h); c.lineWidth = 6; c.lineCap = 'round'; c.strokeStyle = '#ff5a7a'; c.beginPath(); c.arc(40, 46, 18, 0, 6.3); c.stroke(); c.strokeStyle = '#3aa86a'; c.beginPath(); c.moveTo(10, 84); c.quadraticCurveTo(64, 64, 118, 86); c.stroke(); c.fillStyle = '#ffd24a'; c.beginPath(); c.arc(98, 26, 12, 0, 6.3); c.fill(); });
    const g = new THREE.Mesh(new THREE.PlaneGeometry(.8, .6), new THREE.MeshStandardMaterial({ map: pt, roughness: .9, emissive: new THREE.Color(night ? '#ffffff' : '#000'), emissiveMap: pt, emissiveIntensity: night ? .3 : 0 }));
    g.rotation.x = -Math.PI / 2; P.sketch = g; }
  // 场景切换改调子：纸张在夜里微微自发光（书 .25 / 报纸 .22 / 画纸 .3），白天不发光
  const glowMats = [[P.book.children[1].material, .25], [P.book.children[2].material, .25], [P.paper.material, .22], [P.sketch.material, .3]];
  onTone(T => { for (const [m, k] of glowMats) { m.emissive.set(T.dark ? '#ffffff' : '#000000'); m.emissiveIntensity = T.dark ? k : 0; } });
  // 场景版小道具（场景接口 props: 'space'）：书 → 平板、茶杯 → 银色饮水袋、报纸 → 飞行数据平板、画纸 → 魔术贴画板。原物件藏起来，换场景再换回来。
  const scr = c => { const cv = document.createElement('canvas'); cv.width = 128; cv.height = 96; const x = cv.getContext('2d'); x.fillStyle = '#06101e'; x.fillRect(0, 0, 128, 96); x.fillStyle = c; for (let i = 0; i < 6; i++) x.fillRect(10, 12 + i * 13, 108 - (i % 3) * 22, 5); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return new THREE.MeshBasicMaterial({ map: t }); };
  const tablet = (w, h, col) => { const g = new THREE.Group(); const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, .05), m('#2a3038')); g.add(b); const sc = new THREE.Mesh(new THREE.PlaneGeometry(w * .86, h * .8), scr(col)); sc.position.z = .03; g.add(sc); const strap = new THREE.Mesh(new THREE.BoxGeometry(w * 1.02, .06, .06), m('#ffc93c')); strap.position.y = -h * .3; g.add(strap); g.visible = false; return g; };
  const ALT = {
    book: tablet(1.0, .72, '#6fe3ff'), paper: tablet(1.4, 1.0, '#ffc93c'), sketch: (() => { const g = tablet(.8, .6, '#ff9ad6'); g.rotation.x = Math.PI; return g; })(),
    mug: (() => { const g = new THREE.Group(); const b = new THREE.Mesh(new THREE.BoxGeometry(.28, .36, .07), m('#c8d0da', { metalness: .75, roughness: .25 })); g.add(b); const st = new THREE.Mesh(new THREE.CylinderGeometry(.018, .018, .22, 6), m('#ffffff')); st.position.set(.07, .27, 0); g.add(st); const cap = new THREE.Mesh(new THREE.CylinderGeometry(.04, .04, .05, 8), m('#ff8a2a')); cap.position.set(.07, .17, 0); g.add(cap); g.visible = false; return g; })(),
  };
  P.book.add(ALT.book); P.mug.add(ALT.mug); P.paper.add(ALT.paper); P.sketch.add(ALT.sketch);
  // 场景也可以自己带一套：props: { id, make(THREE) → { book, mug, paper, sketch } }（书院用），第一次用到时造、之后缓存
  const SETS = new Map([['space', ALT]]), ALTOBJ = new Set(Object.values(ALT));
  P.setTheme = th => {
    if (th && typeof th === 'object' && th.make && !SETS.has(th.id)) { const A = th.make(THREE); for (const k of ['book', 'mug', 'paper', 'sketch']) { A[k].visible = false; P[k].add(A[k]); ALTOBJ.add(A[k]); } SETS.set(th.id, A); }
    const alt = SETS.get(typeof th === 'object' ? th?.id : th) || null, sp = !!alt;
    for (const c of P.book.children) if (!ALTOBJ.has(c)) c.visible = !sp;
    for (const c of P.mug.children) if (!ALTOBJ.has(c)) c.visible = !sp;
    P.paper.material.visible = !sp; P.sketch.material.visible = !sp;
    for (const A of SETS.values()) for (const k in A) A[k].visible = A === alt;
  };
  return P;
}

// ---------- live 状态机 ----------
// want(k) → true 表示该在工位（有活 / Dodo 正忙或在等你拍板）；hold(k) → true 表示先别动（有纸飞机正飞过来，接住再走）
export function createCrowd() {
  const M = {};
  for (const k of MOVERS) M[k] = { s: 0, dir: 0, leaveAt: Infinity, wake: -9, wakeEnd: -9, waking: false, snapped: false, arrivedAt: -9 };
  function tick(t, dt, want, hold, ready) {
    for (const k of MOVERS) {
      const S = M[k], n = NODES[k].length - 1, busy = want(k);
      if (!S.snapped) { if (!ready) continue; S.snapped = true; S.s = busy ? 0 : n; S.dir = 0; S.leaveAt = busy ? Infinity : -1; }
      if (busy) {
        S.leaveAt = Infinity;
        if (S.dir > 0) S.dir = -1;                       // 正往客厅走：掉头
        else if (S.dir === 0 && S.s > 0) {               // 在客厅歇着：（等纸飞机落到手里）惊醒 0.75 秒 → 跑回去
          if (!S.waking) { if (!hold(k)) { S.waking = true; S.wake = t; S.wakeEnd = t + .75; } }
          else if (t >= S.wakeEnd) { S.waking = false; S.dir = -1; }
        }
      } else if (S.waking) { S.waking = false;
      } else if (S.dir === 0 && S.s <= 0) {
        if (S.leaveAt === Infinity) S.leaveAt = t + 20 + hash(k.length * 7.3 + Math.floor(t)) * 20;   // 20–40 秒没活就去客厅（每人错开）
        if (t >= S.leaveAt) { S.dir = 1; S.leaveAt = Infinity; }
      }
      if (S.dir !== 0) {
        S.s = advance(k, S.s, S.dir, dt, S.dir < 0 ? 4.3 : 2.3);
        if (S.dir < 0 && S.s <= 0) { S.dir = 0; S.arrivedAt = t; }
        else if (S.dir > 0 && S.s >= n) S.dir = 0;
      }
    }
  }
  // 唤醒：wake 那 0.75 秒在原地"惊跳"（main.js 画 "!"）
  const waking = (k, t) => { const S = M[k]; return S.waking ? Math.min(1, (t - S.wake) / (S.wakeEnd - S.wake)) : -1; };
  return { M, tick, waking, place: (k, t) => placeAt(k, M[k].s, M[k].dir, t), state: k => M[k] };
}

// ---------- 样片 / 静帧：写死的时间表 ----------
// SIZE、Hilly 一直在客厅；Eva 开场在客厅充电，Dodo 的纸飞机 2.35 秒落到她手里 → 惊醒 → 3.1 秒起跑回工位。其他人在工位。
export const DEMO_LOUNGE = { size: true, xiaoshan: true };
export const DEMO_EVA = { wake: 2.35, run: 3.1 };
export function demoState(k, t) {
  const n = NODES[k].length - 1;
  if (DEMO_LOUNGE[k]) return { s: n, dir: 0, wakeU: -1 };
  if (k === 'eva') {
    if (t < DEMO_EVA.wake) return { s: n, dir: 0, wakeU: -1 };
    if (t < DEMO_EVA.run) return { s: n, dir: 0, wakeU: (t - DEMO_EVA.wake) / (DEMO_EVA.run - DEMO_EVA.wake) };
    const s = sAfter(k, n, -1, t - DEMO_EVA.run, 4.3); return { s, dir: s > 0 ? -1 : 0, wakeU: -1 };
  }
  return { s: 0, dir: 0, wakeU: -1 };
}
export function chatLine(k, i) { const L = CHAT_LINES[k] || ['…']; return L[i % L.length]; }
// 团队包：客厅闲聊换一套台词（同一对人，换个行业的话题）；null = 回到视频团队原来的
const CHAT0 = JSON.parse(JSON.stringify(CHAT_LINES));
export function setChatLines(map) { for (const k in CHAT_LINES) delete CHAT_LINES[k]; Object.assign(CHAT_LINES, CHAT0, map || {}); }
