// desk3d.js — 工位上的大号玩具键盘（3D 键帽格子，夜班 RGB 微光，敲到的键帽闪一下）+ 打字的手（前臂 + 爪子）
// 性能：所有键盘底座 1 个 InstancedMesh、所有键帽 1 个 InstancedMesh（每帧只改颜色）、所有前臂 1 个、所有爪子 1 个 → 一共 4 次 draw call。
// 角色正对镜头站在桌子后面，键盘在他面前的桌面上；打字时把身体两侧的小短手藏起来，换成从肩膀伸到键盘上的前臂 + 爪子。
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { onTone } from './tone.js';
import { COUNCIL, councilAt, crewX, crewZ } from './office3d.js';

const SC = .66, COLS = 12, ROWS = 4, MAXL = 32, AMPK = 1.7, DIP = .045, HIT = .12;   // DIP 键帽下沉深度、HIT 按键辉光 / 下沉时长（秒）   // MAXL：同时最多几只打字的手（前臂 + 爪子）
const hash = n => { n = Math.sin(n * 127.1 + 311.7) * 43758.5453; return n - Math.floor(n); };
const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// 键盘摆位：[谁, x, 桌面高 y, z, ry, 宽]（宽 = 玩具尺寸，比真键盘大一号，全景里看得见）
export const KB = [
  ['dodo', -1.6, .62, 6.09, 0, 1.2],
  ['mireya', crewX('mireya', -7.14), .58, crewZ('mireya', 1.25), .2, 1.15],
  ['cici', crewX('cici', -3.77), .50, crewZ('cici', 1.96), -.35, .95],
  ['diandian', crewX('diandian', .56), .60, crewZ('diandian', 1.36), .15, 1.05],
  ['eva', crewX('eva', 3.93), .58, crewZ('eva', 1.36), .05, .95],      // Eva 双键盘：左手一块、右手一块
  ['eva', crewX('eva', 5.22), .58, crewZ('eva', 1.36), -.12, .95],
  ['grey', 9.59, .62, -4.12, -.15, 1.0],
  ['size', 10.24, .58, -1.12, -.35, 1.0],
  ['xiaoshan', -8.72, .50, 5.22, .35, .78],
  ['bully', 7.64, .42, 6.13, -.25, .7],
  // 二楼参谋席（外部 AI）：位置跟着 office3d 的 COUNCIL 走（人前 kbD，挑台上的小桌）
  ...['gpt', 'gemini', 'qwen', 'grok'].map(k => { const P = councilAt(k, COUNCIL.kbD); return [k, +P.x.toFixed(3), P.y + .58, +P.z.toFixed(3), P.ry, .78]; }),   // 二楼参谋席：y = 挑台面
];
// 每个人怎么敲：hands 用哪几只手（0 左 1 右）；rate 每只手每秒敲几下；amp 抬手高度；arm 前臂粗细
// cpp = 每按一下，屏幕最底行打出几个字符（打字机模式，2026-10-25；实际每次在 cpp−1…cpp+1 之间抖一下，Bully 一按回车整行出来）
export const STYLE = {
  dodo: { hands: [0, 1], rate: 5.2, amp: .1, cpp: 3 },
  mireya: { hands: [0, 1], rate: 4.6, amp: .1, chin: true, cpp: 3 },        // 敲一会儿托腮想
  cici: { hands: [1], rate: 5.5, amp: .09, cpp: 3 },                       // 左手拿蜡笔，右手敲
  diandian: { hands: [0, 1], beat: .46875, amp: .14, cpp: 3 },              // 跟着 128 BPM 敲
  eva: { hands: [0, 1], rate: 9.5, amp: .07, robot: true, cpp: 4 },         // 机器人手速最快
  grey: { hands: [0], rate: 1.35, amp: .24, peck: true, cpp: 2 },           // 一指禅，慢条斯理
  size: { hands: [0, 1], rate: 4.2, amp: .09, cpp: 3 },
  xiaoshan: { hands: [0], rate: 5.0, amp: .08, cpp: 3 },                    // 右手拿手机
  bully: { hands: [1], enter: 3.2, amp: .36, cpp: 999 },                      // 只在渲染时按回车
  gpt: { hands: [0, 1], rate: 7.5, amp: .08, cpp: 3 },                      // 参谋们：一边想一边飞快打方案
  gemini: { hands: [0, 1], rate: 6.8, amp: .09, cpp: 3 },
  qwen: { hands: [0, 1], rate: 4.4, amp: .1, cpp: 3 },                      // 本机小模型，慢一点
  grok: { hands: [0, 1], rate: 6.0, amp: .1, cpp: 3 },
};

export function makeDesks(scene, { night = true } = {}) {
  const n = KB.length, perKb = COLS * ROWS + 1;
  const baseM = new THREE.MeshStandardMaterial({ color: night ? '#1d1a34' : '#3a3442', roughness: .4 });
  const bases = new THREE.InstancedMesh(new RoundedBoxGeometry(1, 1, 1, 2, .3), baseM, n); bases.castShadow = bases.receiveShadow = true;
  const caps = new THREE.InstancedMesh(new RoundedBoxGeometry(1, 1, 1, 1, .2), new THREE.MeshBasicMaterial({ color: '#ffffff' }), n * perKb);
  const kbs = [], o = new THREE.Object3D(), base = [];
  KB.forEach(([who, x, y, z, ry, w], i) => {
    const d = w * .52, M = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(1, 1, 1));
    o.position.set(x, y + .035, z); o.rotation.set(0, ry, 0); o.scale.set(w, .07, d); o.updateMatrix(); bases.setMatrixAt(i, o.matrix);
    const pitch = (w - .06) / COLS, keys = [];
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const lx = -w / 2 + .03 + pitch * (c + .5), lz = -d / 2 + .1 + (r + 1) * (d - .12) / (ROWS + 1);
      keys.push({ lx, lz, w: pitch * .8, d: (d - .12) / (ROWS + 1) * .74 });
    }
    keys.push({ lx: 0, lz: -d / 2 + .055, w: pitch * 5, d: .06, space: true });   // 空格（离打字的人最近）
    keys.forEach((k, j) => {
      const p = new THREE.Vector3(k.lx, .085, k.lz).applyMatrix4(M); o.position.copy(p); o.rotation.set(0, ry, 0); o.scale.set(k.w, .028, k.d); o.updateMatrix();
      caps.setMatrixAt(i * perKb + j, o.matrix);
      // 夜班：RGB 机械键盘微光（按列渐变的冷暖色，很暗，敲到才亮）；白天：奶白键帽
      const col = capCol(night, k, w, j);
      base.push(col); caps.setColorAt(i * perKb + j, col);
    });
    kbs.push({ who, M, w, d, keys, i0: i * perKb, ry, pitch });
  });
  function r_(j) { return hash(j * 3.7); }
  // 夜班：RGB 机械键盘微光（按列渐变的冷暖色，很暗，敲到才亮）；白天：奶白键帽
  function capCol(nt, k, w, j) { return nt ? new THREE.Color().setHSL(((k.lx / w) * .5 + .62 + r_(j) * .02) % 1, .7, .13) : new THREE.Color(j % 7 === 3 ? '#ffd9b0' : '#f7f2e8'); }
  bases.instanceMatrix.needsUpdate = caps.instanceMatrix.needsUpdate = true;
  const capM0 = caps.instanceMatrix.array.slice();   // 键帽原位（按下时下沉，弹回来用）
  scene.add(bases, caps);
  // 前臂 + 爪子（每帧重排）
  const limbM = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .55 });
  const arms = new THREE.InstancedMesh(new RoundedBoxGeometry(1, 1, 1, 2, .3), limbM, MAXL), paws = new THREE.InstancedMesh(new RoundedBoxGeometry(1, 1, 1, 2, .35), limbM, MAXL);
  arms.castShadow = paws.castShadow = true; arms.frustumCulled = paws.frustumCulled = false; arms.count = paws.count = 0;
  for (let i = 0; i < MAXL; i++) { arms.setColorAt(i, new THREE.Color('#fff')); paws.setColorAt(i, new THREE.Color('#fff')); }
  scene.add(arms, paws);
  const byWho = {}; kbs.forEach(k => (byWho[k.who] = byWho[k.who] || []).push(k));
  const D = { kbs, byWho, caps, bases, arms, paws, base, perKb, night, flash: new Float32Array(n * perKb), st: {}, na: 0, flashCol: new THREE.Color(),
    capM0, hitAt: new Float32Array(n * perKb).fill(-9), hot: new Set(), t: 0, glow: null };   // hitAt：每颗键帽上次被按下的时刻（下沉 + 主色辉光 120 ms）
  const recolor = () => {   // 场景切换改调子 / 换键帽主题：键帽底色、底座、敲击闪光色就地换
    const nt = D.night, th = D.capTheme; baseM.color.set(nt ? '#1d1a34' : '#3a3442'); D.flashCol.set(D.glow || (nt ? '#ffffff' : '#ff9a00')).multiplyScalar(nt ? 1.8 : 1);   // 按键辉光 = 场景主色（setGlow），夜里乘上去让它微微泛光
    const tc = th ? new THREE.Color(th) : null;
    kbs.forEach(kb => kb.keys.forEach((k, j) => { const c = tc ? tc.clone().multiplyScalar(.16 + hash(j * 1.3) * .05) : capCol(nt, k, kb.w, j); base[kb.i0 + j].copy(c); caps.setColorAt(kb.i0 + j, c); }));
    if (caps.instanceColor) { caps.instanceColor.clearUpdateRanges(); caps.instanceColor.needsUpdate = true; }   // 整块重传（清掉逐颗的上传范围，不然只会传那几颗）
  };
  D.capTheme = null;
  D.setGlow = col => { if (col === D.glow) return; D.glow = col || null; recolor(); };   // 场景主色（keyGlow / accent）
  D.setCapTheme = col => { D.capTheme = col || null; recolor(); };   // 场景接口 keycaps：统一一种键帽微光色（太空 = 青），null = 回到原来的彩虹 / 奶白
  onTone(T => { D.night = T.dark; recolor(); });
  return D;
}

const _v = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _o = new THREE.Object3D(), _c = new THREE.Color(), _up = new THREE.Vector3(0, 1, 0);
// 每帧开始：清空手、衰减闪光
export function beginFrame(D, t) { D.na = 0; D.flash.fill(0); D.frame = (D.frame || 0) + 1; D.t = t ?? performance.now() / 1000; }   // frame：帧号（按键音 / 自测日志用来对齐同一帧）
function limb(D, from, to, t, col) {
  if (D.na >= MAXL) return;
  // 前臂：从肩到爪的圆角长条
  _a.subVectors(to, from); const L = _a.length();
  _o.position.addVectors(from, to).multiplyScalar(.5); _o.lookAt(_v.copy(_o.position).add(_a)); _o.scale.set(t, t, L + t * .3); _o.updateMatrix();
  D.arms.setMatrixAt(D.na, _o.matrix); D.arms.setColorAt(D.na, col);
  // 爪子：扁一点、宽一点，朝着手臂方向
  _o.position.copy(to); _o.lookAt(_v.copy(to).add(_b.set(_a.x, 0, _a.z).normalize())); _o.scale.set(t * 1.45, t * .78, t * 1.35); _o.updateMatrix();
  D.paws.setMatrixAt(D.na, _o.matrix); D.paws.setColorAt(D.na, col);
  D.na++;
}
// 键盘局部坐标 → 世界
const kbW = (kb, lx, ly, lz, out) => out.set(lx, ly, lz).applyMatrix4(kb.M);
// 肩膀（身体局部坐标）：方块小人 / Eva
function shoulder(C, k, h, out) {
  const sx = h ? 1 : -1;
  if (C.kind === 'eva') return C.body.localToWorld(out.set(sx * 1.1, 1.5, .55));
  const o = C.o; return C.body.localToWorld(out.set(sx * (o.W / 2 - (o.armW ?? .46) * .3), o.L + o.H * .42, o.D / 2 - .18));
}

// 让角色 k 敲键盘。P = { t, dt, I（力度 0..1.6）, on（在敲）, pause（停下看屏幕）, chin（托腮）, col（手的颜色）, cam }
// 返回 { hit（这一帧刚敲下去的力度 0..1）, hands:[0/1 在打字吗], presses:[{ h, key, flash, big }]（这一帧真正按下去的每一下：每只手进入新的一拍 = 一次按下；
//   和键帽闪光同一帧算出来 —— 屏幕打字、按键音、自测日志都只认它） }
export function type(D, C, k, P) {
  const S = STYLE[k], kbl = D.byWho[k]; if (!S || !kbl) return { hit: 0, hands: [0, 0], presses: NOP };
  const st = D.st[k] || (D.st[k] = { ph: [hash(k.length * 1.3) * 3, hash(k.length * 1.3) * 3 + .5], last: [-1, -1] });   // 左右手错开半拍：左、右、左、右轮流落键（原来两只手常在同一帧一起砸下去）
  const t = P.t, I = P.I ?? 1, typingNow = P.on && !P.pause, used = [0, 0];
  const thick = C.kind === 'eva' ? .25 : k === 'bully' ? .36 : Math.max(.13, Math.min(C.o.armW ?? .46, C.o.armH ?? .44) * SC * .95);
  let hit = 0; const presses = [];
  // 按下判定：这只手进入新的一拍（c 变了）且在敲 = 按下一次；停手时记 -1，重新开敲那一帧只有手正好落在键上（p < .12）才算
  const down = (h, c, p, key, kb) => { const L = st.last[h]; if (!typingNow) { st.last[h] = -1; return; } if (L === c) return; st.last[h] = c; if (L === -1 && p >= .12) return; const i = kb.i0 + key; D.flash[i] = Math.max(D.flash[i], 1); D.hitAt[i] = D.t; D.hot.add(i); presses.push({ h, key, kb, flash: D.flash[i], big: !!S.enter }); };   // 按下的那一帧键帽一定亮满（手快的人 30 帧下也看得见）
  for (const h of S.hands) {
    const kb = kbl.length > 1 ? kbl[h] : kbl[0];
    const sh = shoulder(C, k, h, new THREE.Vector3());
    let lx, lz, lift, key = -1, ph;
    if (S.enter) {          // Bully：慢慢抬手……"啪"地按回车
      ph = t / S.enter + hash(3.3); const c = Math.floor(ph), p = ph - c; key = COLS + COLS - 1;   // 第二排最右边 = 回车
      const K = kb.keys[key]; lx = K.lx; lz = K.lz;
      lift = !typingNow ? .25 : p < .12 ? 0 : p < .78 ? .34 * sstep(.12, .3, p) : .34 * (1 - Math.pow((p - .78) / .22, 2.2));
      if (typingNow && p < .12) { D.flash[kb.i0 + key] = Math.max(D.flash[kb.i0 + key], 1 - p / .12); hit = Math.max(hit, 1 - p / .12); }
      down(h, c, p, key, kb);
    } else {
      if (S.beat) ph = (t / (S.beat * (I > 1.2 ? 1 : 2))) + h * .5;            // Dot：每拍一下，左右手轮流；使劲时八分音符
      else { if (typingNow) st.ph[h] += P.dt * S.rate * (.75 + .35 * I) * (S.robot ? 1 + .15 * Math.sin(t * 7 + h) : 1); ph = st.ph[h]; }
      const c = Math.floor(ph), p = ph - c;
      const pick = cc => { const r = hash(cc * 13.17 + h * 7.7 + k.length * 3.1); if (r > .93 && h === 1 && !S.peck) return COLS * ROWS; const half = S.hands.length > 1 && kbl.length === 1; const c0 = half ? h * 6 : 0, nc = half ? 6 : COLS; return Math.floor(hash(cc * 5.31 + h) * ROWS) * COLS + c0 + Math.floor(r * nc); };
      const k0 = pick(c), k1 = pick(c + 1), A = kb.keys[k0], B = kb.keys[k1], u = sstep(.2, .85, p);
      lx = A.lx + (B.lx - A.lx) * u; lz = A.lz + (B.lz - A.lz) * u; key = k0;
      const amp = S.amp * AMPK * (.7 + .45 * I);   // AMPK：抬手更高，下砸那一下在默认全景里也看得出
      lift = typingNow ? (p < .1 ? 0 : amp * Math.pow(Math.sin(Math.PI * (p - .1) / .9), .8)) : .12 + .02 * Math.sin(t * 2 + h);
      if (typingNow) { const f = Math.exp(-p * 6) * Math.min(1.3, I); D.flash[kb.i0 + k0] = Math.max(D.flash[kb.i0 + k0], f); hit = Math.max(hit, p < .12 ? 1 : 0); }
      down(h, c, p, k0, kb);
      if (!typingNow) { lx = kb.keys[h ? 20 : 15]?.lx ?? 0; lz = 0; }
    }
    let paw = kbW(kb, lx, .13 + lift, lz, new THREE.Vector3());
    if (S.chin && P.chin && h === 0) paw = C.body.localToWorld(new THREE.Vector3(-C.o.W * .12, C.o.L + C.o.H * .2, C.o.D / 2 + .45));   // 托腮：左手爪撑到脸前下方
    limb(D, sh, paw, thick, P.col);
    used[h] = 1;
  }
  return { hit, hands: used, presses };
}
const NOP = [];

// 每帧结束：把闪光写进键帽颜色、上传实例
export function endFrame(D) {
  const n = D.base.length;
  // 按下的键帽：120 ms 内先沉下去再弹回来，同时亮成场景主色
  // 只上传这一帧动过的那几颗（addUpdateRange），不再每帧整块上传几百颗键帽的矩阵 / 颜色
  if (D.hot.size) { const IM = D.caps.instanceMatrix, a = IM.array;
    for (const i of D.hot) { const u = (D.t - D.hitAt[i]) / HIT, o = i * 16; a.set(D.capM0.subarray(o, o + 16), o); IM.addUpdateRange(o + 12, 3);
      if (u >= 1 || u < 0) { D.hot.delete(i); continue; }
      a[o + 13] -= DIP * (u < .3 ? u / .3 : 1 - (u - .3) / .7); D.flash[i] = Math.max(D.flash[i], 1 - u * u); }
    IM.needsUpdate = true; }
  const IC = D.caps.instanceColor, was = D.lit || (D.lit = []), now = D.lit2 || (D.lit2 = []); now.length = 0;
  for (let i = 0; i < n; i++) { const f = D.flash[i]; if (f > .01) { _c.copy(D.base[i]).lerp(D.flashCol, Math.min(1, f)); D.caps.setColorAt(i, _c); IC.addUpdateRange(i * 3, 3); now.push(i); } }
  for (const i of was) if (!(D.flash[i] > .01)) { D.caps.setColorAt(i, D.base[i]); IC.addUpdateRange(i * 3, 3); }   // 上一帧亮着、这一帧灭了：还原
  D.lit = now; D.lit2 = was;
  if (now.length || was.length) IC.needsUpdate = true;
  D.arms.count = D.paws.count = D.na; D.arms.instanceMatrix.needsUpdate = D.paws.instanceMatrix.needsUpdate = true;
  if (D.arms.instanceColor) D.arms.instanceColor.needsUpdate = true; if (D.paws.instanceColor) D.paws.instanceColor.needsUpdate = true;
  D.onEnd?.(D);   // 按键音：这一帧收齐了所有按下，合并后一起发声（keysound.js）
}
// 键盘中心的世界坐标（按键音的距离衰减 / 声像用）
export function kbCenter(D, k, out) { const kb = D.byWho[k]?.[0]; return kb ? out.setFromMatrixPosition(kb.M) : null; }
