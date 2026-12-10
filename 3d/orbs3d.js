// orbs3d.js — 三个漂浮在空中的发光粒子球（替代原来的线框蜘蛛）：哪里有动静就飞去哪里；能分开各自采集，采到资料就飞回来融合成一个更大的球，再分出去。
//   Zip（青）：好奇的侦察兵，飞得最快，盯工具调用和新鲜事
//   Nova（品红）：急性子，盯出错、Evan 的指令、派活
//   Sage（琥珀）：慢性子、爱想事，负责调研（Research Port）、交活、参谋们的方案
// 每个球是一团有体积感、会呼吸流动的粒子（THREE.Points，每球 1400 粒，三个球 + 融合球共用一次 draw call）。
// 粒子的归属（属于哪个球 / 融合球）、换主时的飞行、调研时拉出的粒子流全在顶点着色器里算；CPU 只在融合 / 分离那一刻改一次属性。
// 大脑（每个球一个小状态机）：cruise 巡游 → go 前往 → collect 采集 → think 思考 → report 回报 → 融合（全体）→ 分离；
// 想法标签只用真实事件里的信息（工具名、文件名、任务名），不编造。
import * as THREE from 'three';
import { onTone } from './tone.js';

const TAU = Math.PI * 2, V = (x, y, z) => new THREE.Vector3(x, y, z);
const hash = n => { n = Math.sin(n * 127.1 + 311.7) * 43758.5453; return n - Math.floor(n); };
const ss = (a, b, x) => { const u = Math.max(0, Math.min(1, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
const shortS = (s, n) => { s = String(s || ''); return [...s].length > n ? [...s].slice(0, n - 1).join('') + '…' : s; };

export const ORB_DEF = [
  { key: 'zip', name: 'Zip', col: '#4fe6ff', day: '#0b86a8', speed: 5.4, R: .5, dwell: [1.3, 2.2], think: [1.4, 2.0], likes: { tool: 3, research: 1, error: 1, dispatch: 1.5, done: 1, prompt: 1, ai: 2, prop: 2 }, quirk: ['ooh', 'quick look:', 'zip!', 'got it:'] },
  { key: 'nova', name: 'Nova', col: '#ff4fae', day: '#b8236e', speed: 4.2, R: .55, dwell: [1.6, 2.6], think: [1.6, 2.4], likes: { tool: 1, research: .5, error: 4, dispatch: 3, done: 1.5, prompt: 3.5, ai: 1.5, prop: 2 }, quirk: ['whoa', 'on it:', 'heads up:', 'hmm!'] },
  { key: 'sage', name: 'Sage', col: '#ffbe3c', day: '#a86a00', speed: 3.0, R: .6, dwell: [2.2, 3.4], think: [2.4, 3.4], likes: { tool: .8, research: 4, error: 1, dispatch: 1, done: 3, prompt: 1, ai: 3.5, prop: 1.5 }, quirk: ['hmm…', 'noting:', 'so…', 'let me see:'] },
];
export const ORB_NAMES = ORB_DEF.map(d => d.name);

const VS = `
attribute vec3 aDir; attribute vec4 aRnd; attribute vec4 aOwn; attribute vec2 aCol;
uniform vec3 uC[4]; uniform float uR[4]; uniform float uK[4]; uniform vec4 uS[4]; uniform vec3 uCol[3];
uniform float uTime, uPx, uDim, uSize, uForm, uInk, uDand, uPix; uniform vec3 uCol2[3];   // uForm：0 = 粒子球，1 = 星云（场景「化身」，太空用）；uCol2 = 星云外圈的颜色
varying vec3 vCol; varying float vA; float gInkA = 1.0; float gDandA = 1.0;
vec3 rot(vec3 v, vec3 k, float a){ float c = cos(a), s = sin(a); return v * c + cross(k, v) * s + k * dot(k, v) * (1.0 - c); }
vec3 cloud(int o, float t){
  float R = uR[o], k = uK[o];
  float r = R * (0.22 + 0.78 * pow(aRnd.x, 0.55));
  r *= (1.0 + 0.08 * sin(t * 1.7 + aRnd.y * 6.283)) * mix(1.0, 0.62, k);
  vec3 ax = normalize(vec3(0.3 * sin(aRnd.y * 3.0), 1.0, 0.3 * cos(aRnd.y * 5.0)));
  float ang = t * (0.25 + aRnd.z * 0.55) * (1.0 + 2.4 * k) + aRnd.y * 6.283;
  vec3 d = rot(aDir, ax, ang);
  d.y *= mix(1.0, 0.42, k);                       // 思考：粒子慢慢旋转聚拢成一张旋涡盘
  vec3 p = d * r;
  p += 0.14 * R * vec3(sin(t * 1.3 + p.y * 4.0 + aRnd.y * 7.0), sin(t * 1.1 + p.z * 4.0 + aRnd.z * 5.0), sin(t * 1.6 + p.x * 4.0 + aRnd.w * 3.0)) * (1.0 - 0.6 * k);
  if (uForm > 0.001) {                            // 星云：两条旋臂的扁盘 + 一圈蓬松的晕 + 飘动的丝缕；思考时旋臂收紧
    float rr = R * (0.1 + 1.3 * pow(aRnd.x, 0.85)), arm = floor(aRnd.w * 2.0), halo = step(0.8, aRnd.z);
    float an = arm * 3.14159 + rr / R * 2.4 * (1.0 + k) + t * (0.3 + 0.35 * (1.0 - aRnd.x)) * (1.0 + 1.5 * k) + (aRnd.y - 0.5) * (0.5 + 0.9 * aRnd.x);
    vec3 q = vec3(cos(an) * rr, (aRnd.y - 0.5) * 0.16 * R, sin(an) * rr);
    q = mix(q, aDir * R * (0.55 + 0.75 * aRnd.x), halo);
    q = rot(q, vec3(1.0, 0.0, 0.0), 0.9 + 0.12 * sin(t * 0.3 + float(o) * 1.7));
    q += 0.12 * R * vec3(sin(t * 0.9 + aRnd.y * 9.0), cos(t * 0.7 + aRnd.z * 7.0), sin(t * 0.8 + aRnd.x * 5.0));
    p = mix(p, q * mix(1.0, 0.6, k), uForm);
  }
  if (uInk > 0.5) {                               // 墨团（书院场景）：一颗浓芯 + 往下往外洇开的几缕墨丝（墨滴入水）；思考时墨往里收
    float core = step(aRnd.x, 0.38), ph = fract(t * (0.05 + 0.04 * aRnd.z) + aRnd.y), e = pow(ph, 0.75);
    float arm = floor(aRnd.w * 6.0), a0 = arm * 1.0472 + float(o) * 0.7 + 0.5 * sin(t * 0.13 + arm);
    float rr = R * (0.18 + 1.25 * e) * mix(1.0, 0.55, k), sw = a0 + e * (2.2 + aRnd.z) + (aRnd.y - 0.5) * 0.55 * (0.3 + e);
    vec3 q = vec3(cos(sw) * rr, -R * (0.15 + 1.1 * e * e) + R * 0.25 * sin(e * 6.0 + aRnd.z * 6.0) * e, sin(sw) * rr);
    q += 0.18 * R * e * vec3(sin(t * 0.7 + aRnd.y * 9.0), cos(t * 0.5 + aRnd.z * 7.0), sin(t * 0.6 + aRnd.x * 5.0));
    vec3 cq = aDir * R * 0.42 * sqrt(aRnd.x / 0.38) * (1.0 + 0.08 * sin(t * 1.5 + aRnd.y * 6.0));
    p = mix(q, cq, core);
    gInkA = mix(smoothstep(1.0, 0.55, ph) * smoothstep(0.0, 0.06, ph), 1.0, core);
  }
  if (uDand > 0.5) {                              // 蒲公英絮团（浮岛场景）：一根根从芯往外的细丝 + 末端一朵小伞；整颗慢慢转；少数种子离开往上飘、淡掉再回来；思考时收紧、转快
    float id = floor(aRnd.y * 64.0), yy = 1.0 - 2.0 * (id + 0.5) / 64.0, rr0 = sqrt(max(0.0, 1.0 - yy * yy)), ph = id * 2.39996;
    vec3 dir = rot(vec3(cos(ph) * rr0, yy, sin(ph) * rr0), normalize(vec3(0.2, 1.0, 0.1)), t * (0.15 + 0.6 * k) + float(o) * 1.3);
    vec3 t1 = normalize(cross(dir, vec3(0.31, 0.95, 0.07))), t2 = cross(dir, t1);
    float sR = R * mix(1.05, 0.72, k), sp = 0.24 * sR * sqrt(aRnd.x), a2 = aRnd.w * 6.2832;
    vec3 q = aRnd.z < 0.45 ? dir * sR * (0.1 + 0.82 * aRnd.x) : dir * sR * (0.95 + 0.05 * aRnd.x) - dir * sp * 0.3 + (t1 * cos(a2) + t2 * sin(a2)) * sp;
    if (aRnd.w > 0.93) { float f = fract(t * 0.07 + aRnd.y * 13.7); q = dir * sR * (1.0 + f * 2.2) + vec3(sin(t * 0.7 + aRnd.x * 9.0) * 0.3, f * 1.8, cos(t * 0.6 + aRnd.z * 7.0) * 0.3) * sR; gDandA = smoothstep(0.0, 0.08, f) * (1.0 - smoothstep(0.5, 1.0, f)); }
    p = q + 0.035 * sR * vec3(sin(t * 1.1 + aRnd.y * 9.0), cos(t * 0.9 + aRnd.z * 7.0), sin(t * 1.3 + aRnd.x * 5.0));
  }
  if (uPix > 0.5) { float g = R * 0.17; p = floor(p / g + 0.5) * g; }   // 像素精灵（游戏工作室）：粒子吸附到体素网格上，一颗颗方块像素
  return uC[o] + p;
}
void main(){
  float t = uTime;
  int from = int(aOwn.x + 0.5), to = int(aOwn.y + 0.5);
  float u = clamp((t - aOwn.z) / max(aOwn.w, 0.001), 0.0, 1.0), e = u * u * (3.0 - 2.0 * u);
  vec3 a = cloud(from, t), b = cloud(to, t), p = mix(a, b, e);
  vec3 dd = b - a; float L = length(dd);
  if (u > 0.0 && u < 1.0 && L > 0.01) {            // 换主：沿一条带弧度的粒子流飞过去（不瞬移）
    vec3 side = normalize(cross(dd, vec3(0.0, 1.0, 0.0)) + vec3(0.0001, 0.0, 0.0));
    p += (side * sin(aRnd.y * 6.283) * 0.4 + vec3(0.0, 0.55, 0.0)) * min(L, 3.0) * 0.16 * sin(3.14159 * e);
  }
  float al = 1.0;
  int own = u >= 1.0 ? to : (u <= 0.0 ? from : -1);
  if (own >= 0) {                                   // 采集 / 调研：一部分粒子在球和目标之间来回流（w>0 流出去，w<0 流进来）
    vec4 S = uS[own];
    if (abs(S.w) > 0.001 && aRnd.w < abs(S.w) * 0.34) {
      float su = fract(t * (0.32 + 0.4 * aRnd.z) + aRnd.y * 3.1);
      if (S.w < 0.0) su = 1.0 - su;
      vec3 q = mix(uC[own], S.xyz, su) + vec3(sin(t * 3.0 + aRnd.y * 20.0), cos(t * 2.6 + aRnd.z * 17.0), sin(t * 2.2 + aRnd.x * 13.0)) * 0.08 * sin(3.14159 * su);
      p = mix(p, q, min(1.0, abs(S.w) * 2.0));
      al = 0.25 + 0.75 * smoothstep(0.0, 0.1, su) * smoothstep(1.0, 0.85, su);
    }
  }
  int ch = int(aCol.x + 0.5); int home = to < 3 ? to : ch;
  vCol = mix(uCol[ch], uCol[home], smoothstep(aCol.y, aCol.y + 6.0, t));
  int h2 = home < 3 ? home : ch;
  if (uForm > 0.001) vCol = mix(vCol, mix(min(vCol + 0.45, vec3(1.0)), uCol2[h2], smoothstep(0.12, 0.85, aRnd.x)), uForm);
  if (uInk > 0.5) vCol = mix(vCol, uCol2[h2], smoothstep(0.38, 0.95, aRnd.x));
  if (uDand > 0.5) vCol = mix(vCol, uCol2[h2], max(step(0.45, aRnd.z), smoothstep(0.3, 0.9, aRnd.x)));   // 蒲公英：芯是球的颜色，丝和伞是暖白
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(uSize * (0.6 + 0.9 * aRnd.z) * uPx / -mv.z, 1.0, 26.0);
  vA = al * (0.5 + 0.5 * aRnd.x) * (1.0 - 0.55 * uDim) * (to == 3 && u >= 1.0 ? 0.62 : 1.0) * mix(1.0, gInkA, uInk) * mix(1.0, gDandA, uDand);   // 融合球粒子更密：每粒压暗一点，免得叠成一团白
}`;
const FS = `
uniform float uGain, uDay, uInk, uPix; varying vec3 vCol; varying float vA;
void main(){
  vec2 d = gl_PointCoord - 0.5; float r = length(d); if (r > 0.5 && uPix < 0.5) discard;
  float a = smoothstep(0.5, 0.0, r); a *= a;
  if (uPix > 0.5) { if (max(abs(d.x), abs(d.y)) > 0.4) discard; a = 0.55; }   // 方形硬边像素
  if (uDay < 0.5) gl_FragColor = vec4(vCol, a * vA * uGain);
  else gl_FragColor = vec4(vCol, min(1.0, a * vA * mix(2.6, uGain, uInk)));   // 白天：普通混合，颜色压深、不透明度给足，奶油色背景上也看得见
}`;

export function makeOrbs(scene, { night = true, n = 1400 } = {}) {
  const N = n * 3, dir = new Float32Array(N * 3), rnd = new Float32Array(N * 4), own = new Float32Array(N * 4), col = new Float32Array(N * 2);
  const home = new Uint8Array(N), cur = new Uint8Array(N);   // home = 现在属于哪个球（0..2）；cur = 当前归属（0..2，3 = 融合球）
  for (let i = 0; i < N; i++) {
    const o = Math.floor(i / n), z = Math.random() * 2 - 1, a = Math.random() * TAU, s = Math.sqrt(1 - z * z);
    dir.set([Math.cos(a) * s, z, Math.sin(a) * s], i * 3);
    rnd.set([Math.random(), Math.random(), Math.random(), Math.random()], i * 4);
    own.set([o, o, 0, 1], i * 4); col.set([o, -99], i * 2); home[i] = cur[i] = o;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));   // 不用：位置全在着色器里算
  g.setAttribute('aDir', new THREE.BufferAttribute(dir, 3)); g.setAttribute('aRnd', new THREE.BufferAttribute(rnd, 4));
  const ownA = new THREE.BufferAttribute(own, 4), colA = new THREE.BufferAttribute(col, 2); ownA.setUsage(THREE.DynamicDrawUsage); colA.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('aOwn', ownA); g.setAttribute('aCol', colA);
  const C = ORB_DEF.map(d => new THREE.Color(night ? d.col : d.day));
  const U = {
    uC: { value: [V(0, 4, 0), V(0, 4, 0), V(0, 4, 0), V(0, 4, 0)] }, uR: { value: [.5, .55, .6, .8] }, uK: { value: [0, 0, 0, 0] },
    uS: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] }, uCol: { value: C },
    uTime: { value: 0 }, uPx: { value: 1000 }, uDim: { value: 0 }, uSize: { value: night ? .065 : .08 }, uGain: { value: .42 }, uDay: { value: night ? 0 : 1 },
    uForm: { value: 0 }, uInk: { value: 0 }, uDand: { value: 0 }, uPix: { value: 0 }, uCol2: { value: C.map(c => c.clone()) },
  };
  const m = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: U, transparent: true, depthWrite: false, blending: night ? THREE.AdditiveBlending : THREE.NormalBlending });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.renderOrder = 9; scene.add(pts);
  // 每个球（+ 融合球）一团很淡的芯光：让粒子群看起来有体积（不加灯，不会把画面照白）
  const cv = document.createElement('canvas'); cv.width = cv.height = 64; const cx = cv.getContext('2d'), gr = cx.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.4, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); cx.fillStyle = gr; cx.fillRect(0, 0, 64, 64);
  const ctex = new THREE.CanvasTexture(cv);
  const cores = [0, 1, 2, 3].map(i => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: ctex, color: i < 3 ? C[i] : new THREE.Color(night ? '#c8a0ff' : '#8a5ac0'), transparent: true, opacity: 0, blending: night ? THREE.AdditiveBlending : THREE.NormalBlending, depthWrite: false })); sp.renderOrder = 8; scene.add(sp); return sp; });
  const P = { pts, U, N, n, own, col, home, cur, ownA, colA, night, cores, avatar: null, formT: 0 };
  onTone(T => { P.night = T.dark; orbLook(P); });
  return P;
}
// 颜色 / 大小 / 混合方式：按当前调子 + 场景化身（avatar：{ form: 0|1, cols: [3 色], cols2: [3 色], size, gain, hub }）
function orbLook(P) {
  const a = P.avatar, n = P.night, U = P.U, m = P.pts.material;
  ORB_DEF.forEach((d, i) => { U.uCol.value[i].set(a?.cols?.[i] || (n ? d.col : d.day)); U.uCol2.value[i].set(a?.cols2?.[i] || a?.cols?.[i] || (n ? d.col : d.day)); });
  U.uSize.value = a?.size ?? (n ? .065 : .08); U.uGain.value = a?.gain ?? .42; U.uDay.value = n ? 0 : 1;
  m.blending = n ? THREE.AdditiveBlending : THREE.NormalBlending;
  P.cores.forEach((sp, i) => { sp.material.color.set(i < 3 ? U.uCol.value[i] : a?.hub || (n ? '#c8a0ff' : '#8a5ac0')); sp.material.blending = m.blending; });
  P.formT = a?.form ?? 0; U.uInk.value = a?.ink ? 1 : 0; U.uDand.value = a?.dandelion ? 1 : 0; U.uPix.value = a?.pixel ? 1 : 0;   // dandelion：浮岛的蒲公英絮团（见 VS）   // ink：书院的墨团（普通混合下的吸光墨，见 VS）
}
export function setOrbAvatar(P, av) { P.avatar = av || null; orbLook(P); }

// —— 粒子换主：from→to，错开时间（一缕一缕地流过去）——
function retarget(P, list, to, t, spread = 1.1, dur = [.75, 1.35]) {
  for (const i of list) {
    const k = i * 4, from = P.cur[i];
    P.own[k] = from; P.own[k + 1] = to; P.own[k + 2] = t + Math.random() * spread; P.own[k + 3] = dur[0] + Math.random() * (dur[1] - dur[0]);
    P.cur[i] = to;
  }
  P.ownA.needsUpdate = true;
}
const membersOf = (P, o) => { const L = []; for (let i = 0; i < P.N; i++) if (P.cur[i] === o) L.push(i); return L; };

// ==========================================================
// 大脑
// ==========================================================
// spot(who) → { hover: Vector3（球停的位置）, src: Vector3（采集时粒子流的那一头，比如全息屏中央） }
export function createOrbs(scene, { night = true, spot, hub = V(-.6, 4.3, 2.4), n = 1400 } = {}) {
  const P = makeOrbs(scene, { night, n });
  const O = ORB_DEF.map((d, i) => ({
    i, d, pos: V(-3 + i * 3, 4.2, 1.5 - i), vel: V(), target: V(-3 + i * 3, 4.2, 1.5 - i), mode: 'cruise', job: null, until: 0, notes: [],
    K: 0, Kt: 0, R: d.R, Rt: d.R, S: new THREE.Vector4(), St: new THREE.Vector4(), label: null, wanderAt: 0, swoopAt: 8 + i * 5, lastNote: '',
  }));
  const Q = [];   // 待处理的动静
  const MG = { on: false, phase: '', t0: 0, members: [], hub: hub.clone(), at: hub.clone(), council: null, into: null };
  let research = { on: false, text: '', src: null, hover: null }, clock = 0, dozing = false, occupied = () => [];
  const free = o => (o.mode === 'cruise' || o.mode === 'think' || o.mode === 'doze') && !MG.members.includes(o.i);
  const say = (o, text, dur = 2.4, think = false) => { o.label = { text: shortS(text, 46), t0: clock, until: clock + dur, think }; };
  const quirk = o => o.d.quirk[Math.floor(hash(clock * 3.1 + o.i) * o.d.quirk.length)];

  function assign(stim) {
    let best = null, bs = -1e9;
    for (const o of O) {
      if (!free(o)) continue;
      const sc = (o.d.likes[stim.kind] ?? 1) * 2 + (stim.prio || 0) - o.pos.distanceTo(stim.hover) * .12 + (o.mode === 'doze' ? -1 : 0);
      if (sc > bs) { bs = sc; best = o; }
    }
    if (!best) return false;
    start(best, stim); return true;
  }
  function start(o, stim) {
    o.job = stim; o.mode = 'go'; o.target.copy(stim.hover);
    if (stim.kind === 'prop') say(o, stim.text, 1.6);
  }
  // 新动静：能派就派，不能就排队（同一个人的动静合并，只留最新的）
  function poke(stim) {
    if (!stim || !stim.hover) return;
    stim.t = clock; stim.prio = stim.prio || 0;
    // 已经有球在那儿采集：多待一会儿、换成最新的内容
    for (const o of O) if (o.job && o.job.who === stim.who && o.job.kind !== 'prop' && stim.kind !== 'prop' && (o.mode === 'collect' || o.mode === 'go')) { o.job.text = stim.text; if (o.mode === 'collect') o.until = Math.min(o.until + .8, clock + 4); return; }
    const k = Q.findIndex(q => q.who === stim.who && q.kind !== 'prop' && stim.kind !== 'prop');
    if (k >= 0) Q.splice(k, 1);
    if (!assign(stim)) { Q.push(stim); if (Q.length > 10) Q.splice(Q.findIndex(q => q.kind !== 'prop' && q.kind !== 'council'), 1); }
  }
  // 工位道具（光环 / 完成环）：球飞过去"挂上"——到了才出现
  const carry = (who, hover, cb, text) => poke({ kind: 'prop', who: 'prop:' + who, hover: hover.clone(), src: hover.clone(), text, cb, prio: 3 });
  function setResearch(on, text, sp) {
    research.on = !!on; if (text) research.text = text; if (sp) { research.hover = sp.hover; research.src = sp.src; }
  }
  // 参谋会：方案都出来了 → 球分头去各参谋工位采集 → 飞到 Dodo 头上融合 → 粒子流灌进 Dodo 的全息屏
  function council(list, dodoSpot) {
    if (!list.length) return;
    MG.council = { pending: list.map(x => ({ ...x, kind: 'ai', council: true, prio: 6 })), at: dodoSpot.hover.clone().add(V(0, .55, 0)), into: dodoSpot.src.clone(), n: list.length, got: [] };
    for (const s of MG.council.pending.splice(0)) { s.t = clock; Q.unshift(s); }
    for (const o of O) if (o.mode === 'cruise' || o.mode === 'think' || o.mode === 'doze') pull(o);
  }
  function pull(o) {   // 闲下来了：从队列里挑一个最合胃口的
    if (!Q.length) return false;
    let bi = -1, bs = -1e9;
    for (let k = 0; k < Q.length; k++) { const q = Q[k]; const sc = (o.d.likes[q.kind] ?? 1) * 2 + (q.prio || 0) * 1.5 - o.pos.distanceTo(q.hover) * .12 - (clock - q.t) * .05; if (sc > bs) { bs = sc; bi = k; } }
    const [s] = Q.splice(bi, 1); start(o, s); return true;
  }
  // 融合：报到的球 + 闲着的球一起到会合点
  function report(o) {
    if (MG.on && MG.phase !== 'gather') { o.mode = 'think'; o.until = clock + 1.5; o.after = 'report'; return; }
    o.mode = 'report';
    if (!MG.on) { MG.on = true; MG.phase = 'gather'; MG.t0 = clock; MG.members = []; MG.at.copy(MG.council && MG.council.got.length ? MG.council.at : MG.hub); }
    if (!MG.members.includes(o.i)) MG.members.push(o.i);
    if (MG.phase === 'gather') for (const x of O) if (x !== o && (x.mode === 'cruise' || x.mode === 'think' || x.mode === 'doze') && !MG.members.includes(x.i) && !(MG.council && Q.some(q => q.council))) { x.mode = 'report'; MG.members.push(x.i); }
  }
  function mergeTick() {
    if (!MG.on) return;
    const mem = MG.members.map(i => O[i]);
    if (MG.phase === 'gather') {
      const councilWaiting = MG.council && (Q.some(q => q.council) || O.some(o => o.job?.council && !MG.members.includes(o.i)));
      mem.forEach((o, k) => { const a = k / Math.max(1, mem.length) * TAU + clock * .4; o.target.copy(MG.at).add(V(Math.cos(a) * 1.05, .1, Math.sin(a) * .7)); });
      const ready = mem.every(o => o.pos.distanceTo(o.target) < .35);
      if ((ready && !councilWaiting) || clock - MG.t0 > 14) {
        if (mem.length < 2 && !MG.council) { for (const o of mem) { o.mode = 'think'; o.until = clock + o.d.think[1]; o.Kt = 1; say(o, o.notes.length ? `${quirk(o)} ${o.notes[o.notes.length - 1]}` : quirk(o), o.d.think[1], true); o.notes = []; } MG.on = false; MG.members = []; return; }
        MG.phase = 'fuse'; MG.t0 = clock;
        U.uC.value[3].copy(MG.at); P.U.uR.value[3] = .5 * Math.cbrt(Math.max(2, mem.length)) * 1.25;
        for (const o of mem) retarget(P, membersOf(P, o.i), 3, clock, 1.0);
        const notes = mem.flatMap(o => o.notes).slice(-3);
        MG.label = MG.council ? `${MG.council.got.length} plans → Dodo` : notes.length ? `sharing ${notes.length} note${notes.length > 1 ? 's' : ''}: ${notes.join(' · ')}` : 'syncing…';
        MG.say = { text: MG.label, t0: clock };
      }
    } else if (MG.phase === 'fuse') {
      mem.forEach(o => o.target.copy(MG.at));
      const D = MG.council ? 4.6 : 3.0;
      if (MG.council && clock - MG.t0 > 1.6) { U.uS.value[3].set(MG.council.into.x, MG.council.into.y, MG.council.into.z, Math.min(1, (clock - MG.t0 - 1.6) * 1.2)); }
      if (clock - MG.t0 > D) {
        MG.phase = 'split'; MG.t0 = clock; U.uS.value[3].set(0, 0, 0, 0);
        // 分离：大部分粒子回原来的球；每两个球之间交换一小撮（带着对方的颜色走，6 秒里慢慢变回自己的色）= 交换了资料
        const hubP = membersOf(P, 3), byHome = mem.map(o => hubP.filter(i => P.home[i] === o.i));
        for (let a = 0; a < mem.length; a++) for (let b = a + 1; b < mem.length; b++) {
          const k = Math.floor(Math.min(byHome[a].length, byHome[b].length) * .07);
          for (let j = 0; j < k; j++) { const ia = byHome[a].pop(), ib = byHome[b].pop(); swapHome(ia, mem[b].i); swapHome(ib, mem[a].i); byHome[b].unshift(ia); byHome[a].unshift(ib); }
        }
        mem.forEach((o, k) => retarget(P, byHome[k], o.i, clock, .7, [.6, 1.2]));
        P.colA.needsUpdate = true;
        mem.forEach((o, k) => { const a = k / mem.length * TAU; o.vel.set(Math.cos(a) * 2.2, .6, Math.sin(a) * 1.6); o.mode = 'cruise'; o.notes = []; o.wanderAt = 0; o.lastSplit = clock; });
        if (MG.council) MG.council = null;
      }
    } else if (MG.phase === 'split') {
      if (clock - MG.t0 > 1.6) { MG.on = false; MG.members = []; MG.phase = ''; }
    }
  }
  // 芯光：跟着球心；球的粒子流去融合球时，芯光也跟着转过去
  function coreGlow(t, fuse, mem) {
    const night = P.night, base = night ? .2 : .14;
    for (let i = 0; i < 4; i++) {
      const sp = P.cores[i], hub = i === 3, inM = !hub && mem.includes(i);
      const a = hub ? fuse * base * .8 : base * (inM ? 1 - fuse : 1) * (1 - .5 * U.uDim.value) * (1 + .25 * Math.sin(t * 1.7 + i * 2));
      sp.material.opacity = a; sp.visible = a > .005; sp.position.copy(U.uC.value[i]); const R = U.uR.value[i] * (hub ? 2.6 : 2.4) * (1 - .25 * U.uK.value[i]); sp.scale.set(R, R, 1);
    }
  }
  function swapHome(i, to) { const c = P.col; c[i * 2] = P.home[i]; c[i * 2 + 1] = clock + 1.2; P.home[i] = to; }
  const U = P.U;

  // 每帧
  function tick(t, dt, env = {}) {
    clock = t; dt = Math.min(dt, .1);
    dozing = !!env.dozing; if (env.occupied) occupied = env.occupied;
    for (let k = Q.length - 1; k >= 0; k--) if (!Q[k].council && Q[k].kind !== 'prop' && t - Q[k].t > 14) Q.splice(k, 1);   // 太旧的动静不追了
    mergeTick();
    for (const o of O) brain(o, t, dt);
    // 互相别撞（融合时除外）
    for (let a = 0; a < 3; a++) for (let b = a + 1; b < 3; b++) {
      const A = O[a], B = O[b]; if (MG.on && MG.phase !== 'gather' && MG.members.includes(a) && MG.members.includes(b)) continue;
      const d = A.pos.distanceTo(B.pos); if (d < 1.15 && d > 1e-4) { const push = V().subVectors(A.pos, B.pos).multiplyScalar((1.15 - d) / d * .5); A.pos.add(push); B.pos.sub(push); }
    }
    // 写进着色器
    for (const o of O) {
      o.K += (o.Kt - o.K) * Math.min(1, dt * 2.2); o.R += (o.Rt - o.R) * Math.min(1, dt * 3);
      o.S.lerp(o.St, Math.min(1, dt * 3)); if (o.St.w === 0 && Math.abs(o.S.w) < .02) o.S.w = 0;
      U.uC.value[o.i].copy(o.pos).add(V(0, Math.sin(t * 1.3 + o.i * 2.1) * .07, 0));
      U.uK.value[o.i] = o.K; U.uR.value[o.i] = o.R; U.uS.value[o.i].copy(o.S);
    }
    if (MG.phase === 'fuse') { U.uK.value[3] = Math.min(1, (t - MG.t0) * .8); U.uC.value[3].copy(MG.at).add(V(0, Math.sin(t * 1.3) * .06, 0)); }
    U.uForm.value += (P.formT - U.uForm.value) * Math.min(1, dt * 2.5);
    U.uTime.value = t; coreGlow(t, MG.phase === 'fuse' ? Math.min(1, (t - MG.t0) * 1.2) : MG.phase === 'split' ? Math.max(0, 1 - (t - MG.t0) * 1.5) : 0, MG.on ? MG.members : []); U.uDim.value += ((dozing ? 1 : 0) - U.uDim.value) * Math.min(1, dt);
  }
  function brain(o, t, dt) {
    const d = o.d;
    o.Rt = d.R; o.St.w = 0;
    if (MG.members.includes(o.i) && MG.on) { o.Kt = MG.phase === 'fuse' ? 1 : .3; fly(o, dt, MG.phase === 'gather' ? 1 : .8); return; }
    if (o.mode === 'go') {
      fly(o, dt, 1);
      if (o.pos.distanceTo(o.target) < .25) {
        const j = o.job;
        if (j.kind === 'prop') { j.cb && j.cb(t); o.mode = 'collect'; o.until = t + .9; o.burst = t; }
        else if (j.kind === 'research') { o.mode = 'collect'; o.until = t + 2.5; say(o, `searching · ${j.text}`, 2.4); }
        else { o.mode = 'collect'; o.until = t + d.dwell[0] + hash(t + o.i) * (d.dwell[1] - d.dwell[0]); say(o, `${quirk(o)} ${j.text}`, o.until - t + .4); }
      }
    } else if (o.mode === 'collect') {
      const j = o.job; fly(o, dt, .5);
      o.target.copy(j.hover).add(V(Math.sin(t * .9 + o.i) * .12, 0, 0));
      if (j.kind === 'research') { o.St.set(j.src.x, j.src.y, j.src.z, 1); if (research.on && j.who === 'port') { o.until = Math.max(o.until, t + .5); if (research.text !== j.text) { j.text = research.text; say(o, `searching · ${j.text}`, 2.4); } } }
      else if (j.kind !== 'prop') o.St.set(j.src.x, j.src.y, j.src.z, -1);
      if (t >= o.until) {
        if (j.kind === 'prop') { o.mode = 'cruise'; o.job = null; return; }
        const note = shortS(j.note || j.text, 30);
        if (note && note !== o.lastNote) { o.notes.push(note); o.lastNote = note; }
        if (j.council && MG.council) MG.council.got.push(note);
        o.job = null;
        // 想一想：粒子慢慢旋转聚拢，冒个想法
        o.mode = 'think'; o.until = t + d.think[0] + hash(t * 1.3 + o.i) * (d.think[1] - d.think[0]); o.Kt = 1;
        say(o, j.council ? `${shortS(j.text, 22)} → for Dodo` : `${quirk(o)} ${note}`, o.until - t + .3, true);
        o.after = j.council ? 'report' : '';
      }
    } else if (o.mode === 'think') {
      fly(o, dt, .3); o.Kt = 1; o.Rt = d.R * .92;
      if (t >= o.until) {
        o.Kt = 0;
        if (o.after === 'report' || (o.notes.length && (o.notes.length >= 2 || O.some(x => x !== o && x.notes.length) || MG.on))) { o.after = ''; report(o); return; }
        o.after = ''; o.mode = 'cruise'; o.wanderAt = 0;
        if (o.notes.length && hash(t) > .5) report(o);
      }
    } else if (o.mode === 'report') {
      if (!MG.on) { o.mode = 'cruise'; return; }
      fly(o, dt, 1);
    } else {   // cruise / doze
      o.Kt = 0;
      if (Q.length && pull(o)) return;
      if (research.on && research.hover && !O.some(x => x.job?.kind === 'research')) { start(o, { kind: 'research', who: 'port', hover: research.hover.clone(), src: research.src.clone(), text: research.text }); return; }
      if (dozing) {   // 很久没动静：慢慢飘到客厅上空，暗下来
        o.mode = 'doze';
        if (t > o.wanderAt) { o.target.set(1.4 + o.i * 1.6 + Math.sin(t * .1 + o.i) * .4, 2.7 + o.i * .15, 5.4 + Math.cos(t * .13 + o.i) * .3); o.wanderAt = t + 6; }
        fly(o, dt, .18); return;
      }
      o.mode = 'cruise';
      if (t > o.wanderAt) {
        const occ = occupied();
        if (occ.length && t > o.swoopAt) {   // 偶尔掠过有人的工位
          const p = occ[Math.floor(hash(t * 7.7 + o.i) * occ.length)]; o.target.copy(p); o.wanderAt = t + 3.5; o.swoopAt = t + 12 + hash(t + o.i * 3) * 14;
        } else { o.target.set(-9.5 + hash(t * 1.1 + o.i * 4.3) * 19.5, 3.8 + hash(t * 2.3 + o.i) * .9, -5 + hash(t * 3.7 + o.i * 2) * 10.4); o.wanderAt = t + 5 + hash(t + o.i) * 5; }
      }
      fly(o, dt, .32);
      if (o.notes.length && t - (o.noteT || 0) > 20) { o.noteT = t; report(o); }
    }
  }
  const _d = V(), _v = V();
  function fly(o, dt, k) {   // 到达式转向：远了加速、近了减速；k = 速度档
    _d.subVectors(o.target, o.pos); const L = _d.length(), vmax = o.d.speed * k;
    _v.copy(_d).multiplyScalar(L > 1e-4 ? Math.min(vmax, L * 1.8) / L : 0);
    o.vel.lerp(_v, Math.min(1, dt * (2.2 + o.d.speed * .5)));
    o.pos.addScaledVector(o.vel, dt);
    o.pos.y = Math.max(1.4, Math.min(5.4, o.pos.y)); o.pos.x = Math.max(-11.6, Math.min(11.6, o.pos.x)); o.pos.z = Math.max(-6.6, Math.min(7.4, o.pos.z));
  }

  // 想法标签：[{ p（世界坐标）, text, col, a, think }]
  function labels(t) {
    const out = [];
    for (const o of O) {
      const L = o.label; if (!L || t > L.until) continue;
      const a = Math.min(1, (t - L.t0) * 4, (L.until - t) * 3);
      if (MG.on && MG.phase === 'fuse' && MG.members.includes(o.i)) continue;
      out.push({ p: o.pos.clone().add(V(0, o.R * .85, 0)), text: L.text, name: o.d.name, col: o.d.col, a, think: L.think });
    }
    if (MG.on && MG.phase === 'fuse' && MG.say) { const a = Math.min(1, (t - MG.say.t0) * 3); out.push({ p: MG.at.clone().add(V(0, U.uR.value[3] * .9, 0)), text: MG.say.text, name: O.filter(o => MG.members.includes(o.i)).map(o => o.d.name).join('+'), col: '#ffffff', a, think: true }); }
    return out;
  }
  // 粒子撒开的小火花（挂光环的那一下）：给 2D 叠加层画
  const bursts = t => O.filter(o => o.burst && t - o.burst < .5).map(o => ({ p: o.pos.clone(), u: (t - o.burst) / .5, col: o.d.col }));
  const state = () => O.map(o => ({ name: o.d.name, mode: MG.on && MG.members.includes(o.i) ? (MG.phase === 'fuse' ? 'merged' : MG.phase === 'gather' ? 'regroup' : 'split') : o.mode, text: o.job ? o.job.text : (o.label && clock < o.label.until ? o.label.text : ''), notes: o.notes.length, pos: o.pos.toArray().map(v => +v.toFixed(2)) }));

  // —— 样片 / 静帧：按时间表摆（纯函数，任何一帧都能单独渲染）——
  // keys：[t, x, y, z, think, streamTo(null|[x,y,z,w])]
  function demo(t, K) {
    for (const o of O) {
      const L = K[o.d.key]; let i = 0; while (i < L.length - 2 && t >= L[i + 1][0]) i++;
      const a = L[i], b = L[i + 1], u = ss(a[0], b[0], t);
      o.pos.set(a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u, a[3] + (b[3] - a[3]) * u);
      o.K = o.Kt = a[4] + (b[4] - a[4]) * u; o.R = o.d.R;
      const s = u < .5 ? a[5] : b[5]; if (s) o.S.set(s[0], s[1], s[2], s[3]); else o.S.set(0, 0, 0, 0);
      U.uC.value[o.i].copy(o.pos).add(V(0, Math.sin(t * 1.3 + o.i * 2.1) * .07, 0)); U.uK.value[o.i] = o.K; U.uR.value[o.i] = o.R; U.uS.value[o.i].copy(o.S);
      o.label = null;
    }
    U.uForm.value = P.formT;
    U.uTime.value = t; coreGlow(t, 0, []);
  }
  // 样片里的融合：t 在 [m0, m1) 时粒子归融合球，之后分回去（只在跨过边界时改一次属性）
  let demoPhase = -1;
  function demoMerge(t, m0, m1, at) {
    const ph = t < m0 ? 0 : t < m1 ? 1 : 2;
    if (ph !== demoPhase) {
      demoPhase = ph;
      for (let i = 0; i < P.N; i++) { const k = i * 4, h = P.home[i]; if (ph === 0) { P.own[k] = P.own[k + 1] = h; P.own[k + 2] = 0; P.own[k + 3] = 1; P.cur[i] = h; } else if (ph === 1) { P.own[k] = h; P.own[k + 1] = 3; P.own[k + 2] = m0 + hash(i * .37) * 1.0; P.own[k + 3] = .8 + hash(i * .91) * .5; P.cur[i] = 3; } else { P.own[k] = 3; P.own[k + 1] = h; P.own[k + 2] = m1 + hash(i * .53) * .7; P.own[k + 3] = .6 + hash(i * .29) * .6; P.cur[i] = h; } }
      P.ownA.needsUpdate = true;
    }
    U.uC.value[3].copy(at); U.uR.value[3] = .5 * Math.cbrt(3) * 1.25; U.uK.value[3] = ss(m0 + .8, m0 + 2, t);
    const fz = t < m0 ? 0 : t < m1 ? ss(m0 + .3, m0 + 1.2, t) : 1 - ss(m1, m1 + .8, t); coreGlow(t, fz, fz > 0 ? [0, 1, 2] : []);
  }
  // 相机：每帧告诉着色器"一米多少像素"
  function camera(cam, H) { U.uPx.value = H * cam.projectionMatrix.elements[5] / 2; }
  return { P, O, Q, MG, poke, carry, setResearch, council, tick, labels, bursts, state, demo, demoMerge, camera, U, get research() { return research; } };
}
