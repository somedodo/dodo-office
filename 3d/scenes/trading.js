// scenes/trading.js — 金融团队 Dodo Capital 的「Trading Floor」交易大厅（团队包 teams/finance.js；美术设定 scenes/finance-artbible.md）。
// 42 楼夜里还亮着的卖方研究交易台：黑漆 + 胡桃木 + 黄铜，黑底琥珀的终端是主光源；背墙滚动 LED 行情带、K 线墙、世界时钟；左墙整面落地窗，外面是金融区夜景天际线。
// 家具、道具、屏幕全部换成交易大厅版（trading-furniture.js + 下面的屏幕主题）；工位位置沿用 STATIONS（键盘、走位、纸飞机航线都对得上）。
// E 键：飞到左墙落地窗前看天际线（viewpoint）。自查用：?stage=gray（白模）| dress（布景，中性光）| light（打光，无窗外 / 无动画）| 不写 = 完整版
import * as THREE from 'three';
import { bake, rbox, std, textTex, hash, drawStamp, svg } from './kit.js';
import { buildTradingFurniture } from './trading-furniture.js';

const TAU = Math.PI * 2, V = (x, y, z) => new THREE.Vector3(x, y, z);
const STAGE = new URLSearchParams(location.search).get('stage') || '';

// ---------------------------------------------------------------------------------------------
// 窗外：夜里的金融区 —— 一片楼（实例化方块，窗格在着色器里按世界坐标算：一格格暖白 / 冷白的灯，有的整层黑着）+ 天空渐变 + 城市光晕 + 楼顶航空障碍灯
// ---------------------------------------------------------------------------------------------
const TOWER_VS = `
attribute vec4 aInfo;   // x: 随机种子  y: 亮窗比例  z: 色温  w: 楼顶高度
varying vec3 vW, vN; varying vec4 vInfo;
void main(){ vInfo = aInfo; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix * instanceMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`;
const TOWER_FS = `
uniform float uTime; varying vec3 vW, vN; varying vec4 vInfo;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main(){
  vec3 base = vec3(0.022, 0.028, 0.045);
  float side = abs(vN.y) < 0.5 ? 1.0 : 0.0;
  float u = abs(vN.x) > 0.5 ? vW.z : vW.x;
  vec2 cell = vec2(u * 1.1, vW.y * 0.62), id = floor(cell) + vInfo.x * 37.0, f = fract(cell);
  float win = step(0.28, f.x) * step(f.x, 0.72) * step(0.3, f.y) * step(f.y, 0.7);
  float on = step(1.0 - vInfo.y, h(id)) * step(0.3, h(vec2(id.y, vInfo.x)));     // 有的整层黑着
  float flick = 0.85 + 0.15 * step(0.995, h(id + floor(uTime * 0.2)));
  vec3 lit = mix(vec3(1.0, 0.78, 0.48), vec3(0.78, 0.88, 1.0), vInfo.z) * (0.55 + 0.45 * h(id + 3.1)) * flick;
  vec3 c = base * (0.7 + 0.3 * vN.y) + lit * win * on * side * 0.55;
  c += vec3(0.25, 0.18, 0.12) * smoothstep(-40.0, 30.0, -vW.y) * 0.0;
  float top = smoothstep(vInfo.w - 0.6, vInfo.w, vW.y) * side;                           // 楼顶一圈冷光边
  c += vec3(0.25, 0.32, 0.45) * top * 0.4;
  c *= smoothstep(-150.0, -10.0, vW.y) * 0.85 + 0.15;                                     // 越往下越黑（街面在很下面，看不清）
  float d = length(vW.xz); c = mix(c, vec3(0.035, 0.032, 0.045), smoothstep(70.0, 220.0, d) * 0.75);   // 远处雾进城市光晕
  gl_FragColor = vec4(c, 1.0);
}`;
const SKY_FS = `
varying vec3 vD; uniform float uTime;
void main(){ vec3 d = normalize(vD); float y = d.y;
  vec3 top = vec3(0.012, 0.018, 0.04), mid = vec3(0.05, 0.06, 0.11), glow = vec3(0.32, 0.18, 0.10);
  vec3 c = mix(mid, top, smoothstep(0.0, 0.55, y));
  c += glow * exp(-max(y + 0.02, 0.0) * 9.0) * 0.9;                              // 地平线上的城市光晕（暖橙）
  c = mix(c, vec3(0.03, 0.025, 0.03), smoothstep(0.0, -0.25, y));
  gl_FragColor = vec4(c, 1.0); }`;

function makeSkyline(root) {
  // 楼：左窗外（x < -16）一大片 + 背墙后面远处一排 + 右侧远处几栋；我们在 42 楼，楼底在很下面
  const L = [];
  const add = (x, z, w, d, top) => L.push([x, z, w, d, top]);
  // 近处（左窗外、背墙后）：比我们矮的楼（我们在 42 楼）—— 只在左边和后面，镜头前方 / 下方留空，不抢画面
  for (let i = 0; i < 46; i++) { const x = -26 - hash(i * 1.3) * 50, z = -50 + hash(i * 2.7) * 52, w = 5 + hash(i * 3.1) * 8, d = 5 + hash(i * 4.3) * 8, top = -38 + hash(i * 5.9) * 30; add(x, z, w, d, top); }
  // 远处一圈天际线：高楼的剪影（背墙上方、左窗远处能看到）
  for (let i = 0; i < 64; i++) { const a = -Math.PI * .95 + hash(i * 6.1) * Math.PI * .9, r = 120 + hash(i * 7.7) * 80, x = Math.cos(a) * r, z = Math.sin(a) * r * .8 - 20, w = 6 + hash(i * 8.3) * 12, d = 6 + hash(i * 9.1) * 12, top = 6 + Math.pow(hash(i * 1.9), 1.3) * 70; add(x, z, w, d, top); }
  // 几栋地标：左窗正对着的一栋带尖顶的超高层、一栋楼顶有一圈行情灯带
  add(-70, 4, 11, 11, 64); add(-82, -40, 13, 11, 52); add(-30, -110, 12, 12, 74); add(30, -120, 15, 13, 88);
  const BOT = -170, g = new THREE.BoxGeometry(1, 1, 1); g.translate(0, .5, 0);
  const n = L.length, info = new Float32Array(n * 4);
  const m = new THREE.ShaderMaterial({ vertexShader: TOWER_VS, fragmentShader: TOWER_FS, uniforms: { uTime: { value: 0 } }, fog: false });
  const mesh = new THREE.InstancedMesh(g, m, n), o = new THREE.Object3D();
  L.forEach(([x, z, w, d, top], i) => { o.position.set(x, BOT, z); o.scale.set(w, top - BOT, d); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); info.set([hash(i * 1.7) * 9, .15 + hash(i * 2.9) * .25, hash(i * 3.3) > .7 ? 1 : hash(i * 4.4) * .3, top], i * 4); });
  g.setAttribute('aInfo', new THREE.InstancedBufferAttribute(info, 4));
  mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = false; root.add(mesh);
  // 尖顶 + 楼顶障碍灯
  const spire = new THREE.Mesh(new THREE.ConeGeometry(2.2, 18, 4), new THREE.MeshBasicMaterial({ color: '#141824' })); spire.position.set(-70, 64 + 9, 4); spire.rotation.y = Math.PI / 4; root.add(spire);
  const tall = L.filter(b => b[4] > 35);
  const beac = new THREE.InstancedMesh(new THREE.SphereGeometry(.45, 8, 6), new THREE.MeshBasicMaterial({ color: '#ff3a2a', transparent: true }), tall.length + 1);
  tall.forEach((b, i) => { o.position.set(b[0], b[4] + .6, b[1]); o.scale.setScalar(1); o.updateMatrix(); beac.setMatrixAt(i, o.matrix); }); o.position.set(-70, 82.5, 4); o.updateMatrix(); beac.setMatrixAt(tall.length, o.matrix);
  beac.frustumCulled = false; root.add(beac);
  // 一栋楼顶的环形行情灯带（琥珀）
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(8.6, 8.6, 1.8, 32, 1, true), new THREE.MeshBasicMaterial({ color: '#ffb000', transparent: true, opacity: .75, side: THREE.DoubleSide, map: textTex(1024, 32, (c, w, h) => { c.fillStyle = '#100800'; c.fillRect(0, 0, w, h); c.fillStyle = '#ffb000'; c.font = '700 24px Menlo,monospace'; c.textBaseline = 'middle'; let x = 4; while (x < w) { const s = 'DJI ▲  SPX ▼  HSI ▲  N225 ▲  FTSE ▼  '; c.fillText(s, x, 17); x += c.measureText(s).width; } }) }));
  crown.position.set(-82, 52 - 2, -40); crown.material.map.wrapS = THREE.RepeatWrapping; root.add(crown);
  // 天空
  const sky = new THREE.Mesh(new THREE.SphereGeometry(250, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { uTime: { value: 0 } }, vertexShader: `varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`, fragmentShader: SKY_FS, fog: false }));
  sky.renderOrder = -1; sky.frustumCulled = false; root.add(sky);
  return { mesh, m, beac, crown, sky };
}

// 手上的小道具（crowd.js 的 props 接口）：书 → 黑皮策略报告夹、茶杯 → 意式咖啡杯（带碟）、报纸 → 粉色金融报纸、画纸 → 坐标纸上手绘的 K 线
function makeHandProps() {
  const m = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: .7, ...o });
  const book = new THREE.Group();
  { const pg = textTex(128, 96, (c, w, h) => { c.fillStyle = '#f6f2e8'; c.fillRect(0, 0, w, h); c.fillStyle = '#1b1d22'; c.font = '700 13px sans-serif'; c.fillText('Q4 OUTLOOK', 10, 20); c.fillStyle = '#8a8478'; for (let i = 0; i < 5; i++) c.fillRect(10, 32 + i * 11, w - 24 - (i % 2) * 20, 3); c.strokeStyle = '#c8102e'; c.lineWidth = 2; c.beginPath(); c.moveTo(70, 88); c.lineTo(90, 70); c.lineTo(104, 76); c.lineTo(120, 56); c.stroke(); });
    book.add(new THREE.Mesh(new THREE.BoxGeometry(1.25, .9, .05), m('#16181e')));
    for (const sx of [-1, 1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(.58, .82), m('#ffffff', { map: pg, roughness: .9 })); p.position.set(sx * .31, 0, .03); p.rotation.y = -sx * .18; book.add(p); }
    const sp = new THREE.Mesh(new THREE.BoxGeometry(.06, .9, .07), m('#ffb000')); sp.position.x = 0; book.add(sp); }
  const mug = new THREE.Group();
  { const w = m('#f6f3ec', { roughness: .3 }); const cup = new THREE.Mesh(new THREE.CylinderGeometry(.13, .1, .16, 14), w); mug.add(cup); const s = new THREE.Mesh(new THREE.CylinderGeometry(.22, .2, .02, 16), w); s.position.y = -.09; mug.add(s); const cf = new THREE.Mesh(new THREE.CylinderGeometry(.115, .115, .01, 14), m('#4a2a14')); cf.position.y = .07; mug.add(cf); const hd = new THREE.Mesh(new THREE.TorusGeometry(.05, .018, 6, 12), w); hd.position.x = .15; mug.add(hd); }
  const paper = new THREE.Group();
  { const pt = textTex(256, 192, (c, w, h) => { c.fillStyle = '#f2d3c2'; c.fillRect(0, 0, w, h); c.fillStyle = '#1b1d22'; c.font = '700 24px Georgia,serif'; c.fillText('THE DAILY TICKER', 12, 30); c.fillRect(10, 38, w - 20, 3); c.fillStyle = '#5a4a44'; for (let i = 0; i < 9; i++) { c.fillRect(12, 52 + i * 14, 108, 6); } c.strokeStyle = '#1b1d22'; c.lineWidth = 2; c.strokeRect(134, 52, 108, 70); c.beginPath(); c.moveTo(138, 110); c.lineTo(160, 96); c.lineTo(180, 102); c.lineTo(205, 74); c.lineTo(238, 66); c.stroke(); c.fillStyle = '#5a4a44'; for (let i = 0; i < 4; i++) c.fillRect(134, 132 + i * 14, 108, 6); });
    const p = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.25), m('#ffffff', { map: pt, side: THREE.DoubleSide, roughness: .95 })); p.position.z = .004; paper.add(p); }
  const sketch = new THREE.Group();
  { const pt = textTex(128, 96, (c, w, h) => { c.fillStyle = '#f7f6f0'; c.fillRect(0, 0, w, h); c.strokeStyle = 'rgba(60,160,110,.3)'; c.lineWidth = 1; for (let x = 0; x < w; x += 8) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); } for (let y = 0; y < h; y += 8) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); } let p = 60; for (let k = 0; k < 10; k++) { const o = p, cl = p - (hash(k) - .45) * 16, x = 8 + k * 11; c.fillStyle = cl < o ? '#1f8a4a' : '#c8102e'; c.fillRect(x, Math.min(o, cl), 6, Math.max(2, Math.abs(cl - o))); p = cl; } });
    const p = new THREE.Mesh(new THREE.PlaneGeometry(.8, .6), m('#ffffff', { map: pt, roughness: .9 })); p.position.z = .005; sketch.add(p); }
  return { book, mug, paper, sketch };
}
// 纸飞机化身「交易单」：折成飞机的黑色纸条，机翼尖一道琥珀
function ticketGeo() {
  const k = 1.45, N = [0, 0, .26 * k], L = [-.2 * k, .035 * k, -.2 * k], R = [.2 * k, .035 * k, -.2 * k], BK = [0, 0, -.22 * k], K = [0, -.075 * k, -.18 * k];
  const tri = [N, BK, L, N, R, BK, N, K, BK];
  const dark = [.09, .1, .12], amb = [1, .69, 0], cols = [dark, dark, amb, dark, amb, dark, amb, dark, dark];
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(tri.flat(), 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cols.flat(), 3)); g.computeVertexNormals(); return g;
}

// ---------------------------------------------------------------------------------------------
// 环境声：交易大厅的低语 + 偶尔一声电话铃 + 很偶尔一声开盘钟（全部现场合成）
// 2026-10-25：背景里随机的键盘咔哒删了 —— 键盘声只来自画面里真的在敲的手（keysound.js，本场景音色 keys: 'terminal'）
// ---------------------------------------------------------------------------------------------
function bellTone(ac, out, t, gain = .05) {
  for (const [f, g, d] of [[523, 1, 3.2], [1046 * 1.18, .45, 2.2], [1567 * 1.07, .3, 1.6], [2093 * .97, .18, 1.1], [3100, .1, .6]]) { const o = ac.createOscillator(), gg = ac.createGain(); o.frequency.value = f; gg.gain.setValueAtTime(0, t); gg.gain.linearRampToValueAtTime(gain * g, t + .004); gg.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(gg).connect(out); o.start(t); o.stop(t + d + .1); }
}
let AMBX = null;   // 场景实例的 onEvent('bell') 也想在环境声开着时「当」一声
function ambience(ac, out) {
  const nodes = [], timers = [], now = ac.currentTime;
  const noise = (() => { const n = ac.sampleRate * 4, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0); let b0 = 0, b1 = 0, b2 = 0; for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; b0 = .99765 * b0 + w * .099; b1 = .963 * b1 + w * .2965; b2 = .57 * b2 + w * 1.0526; d[i] = (b0 + b1 + b2 + w * .1848) * .18; } return b; })();
  // 低语：两个人声共振峰（带通）在粉噪声上慢慢漂
  for (const [f, q, g, lf] of [[420, 3, .22, .07], [1150, 4, .12, .05], [2400, 6, .05, .09]]) { const src = ac.createBufferSource(); src.buffer = noise; src.loop = true; src.playbackRate.value = .9 + Math.random() * .2; const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q; const gg = ac.createGain(); gg.gain.value = g; src.connect(bp).connect(gg).connect(out); src.start(now); nodes.push(src); const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = lf; lg.gain.value = f * .25; l.connect(lg).connect(bp.frequency); l.start(now); nodes.push(l); }
  // 电话铃：两声 双音
  const ring = () => { const t = ac.currentTime + .05, pan = ac.createStereoPanner ? ac.createStereoPanner() : null; if (pan) { pan.pan.value = Math.random() > .5 ? -.7 : .7; pan.connect(out); }
    for (let r = 0; r < 2; r++) for (const f of [440, 480]) { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = f; const s = t + r * .5; g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(.012, s + .02); g.gain.setValueAtTime(.012, s + .35); g.gain.linearRampToValueAtTime(0, s + .4); o.connect(g).connect(pan || out); o.start(s); o.stop(s + .45); }
    timers[1] = setTimeout(ring, 25000 + Math.random() * 35000); };
  const bell = () => { bellTone(ac, out, ac.currentTime + .05, .04); timers[2] = setTimeout(bell, 60000 + Math.random() * 60000); };
  timers[1] = setTimeout(ring, 12000); timers[2] = setTimeout(bell, 20000);
  AMBX = { ac, out };
  return { stop() { AMBX = null; timers.forEach(clearTimeout); for (const n of nodes) try { n.stop(); } catch { } } };
}

// ---------------------------------------------------------------------------------------------
// 外观
// ---------------------------------------------------------------------------------------------
const LOOK = {
  background: '#05070c', exposure: 1.2, bloom: { strength: .24, radius: .42, threshold: .82 }, fog: null,
  hemi: ['#5c6ea0', '#4a3622', 2.5], key: ['#b0c0ea', 1.9, [-20, 18, 6]],   // 冷月光从左上方窗外打进来
  fill: ['#9ab8ff', .75, [2, 9, -16]],   // 冷色逆光从背墙后上方打过来：给人物和桌沿描一道边，从黑地毯里跳出来
  points: [
    { color: '#ffb36a', intensity: 6, distance: 6.5, pos: [-4.4, 2.2, 1.2] },     // 创作排左：屏幕的琥珀溢光
    { color: '#ffb36a', intensity: 6, distance: 6.5, pos: [2.6, 2.3, 1.0] },      // 创作排右
    { color: '#ffb000', intensity: 5, distance: 8, pos: [-1.1, 3.0, -5.6] },      // 背墙任务板
    { color: '#ffd8c0', intensity: 4.5, distance: 6, pos: [10.2, 3.0, -5.4] },    // K 线墙 + 风控角
    { color: '#8fb0ff', intensity: 6, distance: 9, pos: [-10.4, 3.2, 3.4] },      // 左窗月光
    { name: 'council', color: '#ffc870', intensity: 3, distance: 8, pos: [-8.35, 3.9, -4.6] },   // 二楼参谋席
    { color: '#ffb070', intensity: 6.5, distance: 7.5, pos: [3.4, 2.4, 5.8] },    // 客厅台灯暖光
    { color: '#ffcf8a', intensity: 4, distance: 5.5, pos: [-1.6, 2.2, 6.8] },     // Dodo 的台灯
  ],
};
const NEUTRAL = { background: '#1a1d22', exposure: 1.0, bloom: { strength: 0, radius: .4, threshold: 1 }, fog: null, hemi: ['#ffffff', '#666a70', 1.6], key: ['#ffffff', 1.6], fill: ['#ffffff', .4], points: [] };

const S = {
  id: 'trading', name: 'Trading Floor',
  icon: svg('<path d="M4 20V4"/><path d="M4 20h16"/><path d="M8 15v-4M8 17v-2"/><rect x="6.8" y="11" width="2.4" height="4" rx=".4"/><path d="M13 13V7"/><rect x="11.8" y="8" width="2.4" height="4" rx=".4"/><path d="M18 10V4"/><rect x="16.8" y="5" width="2.4" height="3.5" rx=".4"/>'),
  accent: '#ffb000', shift: 'TRADING FLOOR · FLOOR 42',
  tone: { dark: true, holoGlass: true },   // 终端是实物：深色玻璃底 + 普通混合（不是加法发光）
  look: STAGE === 'gray' || STAGE === 'dress' ? NEUTRAL : LOOK,
  ui: { bodyBg: '#05070c', vars: { '--c-bg': 'rgba(8,9,12,.86)', '--c-bg2': 'rgba(14,15,20,.93)', '--c-line': 'rgba(255,176,0,.34)', '--c-line2': 'rgba(255,72,72,.38)', '--c-cyan': '#ffb000', '--c-pink': '#ff6a4a', '--c-gold': '#ffd24a', '--c-green': '#3cff8a', '--c-text': '#f2ead8', '--c-dim': 'rgba(242,234,216,.56)' } },
  orbs: { form: 0, cols: ['#ffb000', '#ff4848', '#4fc3ff'], cols2: ['#ffe2a0', '#ffb0a0', '#bfe8ff'], size: .06, gain: .44, hub: '#c9a25a' },   // 「行情数据包」：琥珀 / 涨红 / 链接青
  mail: { makeGeo: ticketGeo, emissive: '#ffb000', emissiveIntensity: .18, roughness: .5, metalness: .1, trail: [1.0, .69, 0] },   // 交易单折成的纸飞机
  labels: { ink: '#ffb000', ticker: ['#050505', '#ffb000'], glow: .5 },
  // 标签主题：彭博终端风 —— 黑底、琥珀细边、切角、等宽正文、窄体标题；左边一道角色色细条；亮起时闪两下
  tags: {
    style: 'panel', fam: 'Menlo,Monaco,"PingFang SC",monospace', titleFam: '"Avenir Next Condensed","DIN Condensed","PingFang SC",sans-serif', weight: 500, titleWeight: 700, scale: .9, padX: 8, padY: 5,
    fill: 'rgba(8,9,12,.9)', border: ['rgba(255,176,0,.55)', 1], radius: 2, cut: 5,
    ink: '#f2ead8', dim: 'rgba(242,234,216,.68)', titleInk: 'state', roleAccent: true,
    accent: 'bar', deco: null, motion: 'blink',
    states: { name: '#ffb000', work: '#ffb000', done: '#3cff8a', error: '#ff4848', call: '#ffd24a', gold: '#ffd24a', mail: '#4fc3ff', scene: '#4fc3ff', thought: '#c8a0ff', chat: '#ffb000' },
    errBorder: 'rgba(255,72,72,.9)', track: 'rgba(255,176,0,.14)', lead: 'rgba(255,176,0,.5)',
    kinds: { name: { fill: 'rgba(14,15,20,.86)', titleInk: '#f2ead8' }, chat: { fill: 'rgba(242,234,216,.95)', ink: '#14161c', border: ['rgba(201,162,90,.8)', 1], fam: '"Avenir Next","PingFang SC",sans-serif', weight: 600, radius: 9, cut: 0 }, thought: { radius: 8, cut: 0 } },
    sym: { line: '#07080b', z: '#ffe2a0', note: '#ffb000', spark: '#ffd24a', bang: '#ffb000', sweat: '#4fc3ff' },
    badge: { fam: '"Avenir Next Condensed","DIN Condensed",sans-serif', px: 30, bg: 'rgba(8,9,12,.86)', ink: '#ffb000', line: 'rgba(255,176,0,.4)', r: 3 },
  },
  stamp: { label: 'TRADING FLOOR', draw: (c, Sz) => drawStamp(c, Sz, { shape: 'hex', ink: '#1a7f4b', top: 'TRADING FLOOR · FLOOR 42', bottom: 'DODO CAPITAL · MARKET CLOSE', mid: 'DODO CAPITAL', midSize: .1, date: '16:00', icon: (c, x, y, r) => { c.beginPath(); c.moveTo(x - r, y + r * .6); c.lineTo(x - r * .3, y); c.lineTo(x + r * .1, y + r * .3); c.lineTo(x + r, y - r * .7); c.stroke(); c.fillRect(x - r * .62, y - r * .2, r * .22, r * .7); c.fillRect(x + r * .3, y - r * .6, r * .22, r * .6); } }) },
  // 屏幕主题：彭博终端 —— 黑底琥珀正文、涨绿跌红、等宽字 + 窄体标题；边框是黑色窄边的实物显示器（不漂、没有投影光柱、没有漂浮小图标）
  screen: {
    frame: 'terminal', bob: 0, beams: false, chips: false,
    font: { round: 'Menlo,Monaco,"PingFang SC",monospace', sans: '"Avenir Next","PingFang SC",sans-serif', cond: '"Avenir Next Condensed","DIN Condensed","PingFang SC",sans-serif', mono: 'Menlo,Monaco,"PingFang SC",monospace' },
    C: { cyan: '#ffb000', white: '#f2ead8', blue: '#4fc3ff', pink: '#ff8a5a', violet: '#c8a0ff', orange: '#ffb000', yellow: '#ffd24a', green: '#3cff8a', red: '#ff4848' },
    MC: { cyan: '#ffb000', white: '#f2ead8', blue: '#4fc3ff', pink: '#ff8a5a', violet: '#c8a0ff', orange: '#ffb000', yellow: '#ffd24a', green: '#3cff8a', red: '#ff4848', dim: 'rgba(242,214,160,.6)' },
    pipe: { bg: ['#0a0a0c', '#050506'], grid: 'rgba(255,176,0,.07)', title: '#ffb000', box: 'rgba(255,176,0,.10)', rail: '#b07800', card: '#f2ead8' },
  },
  props: { id: 'trading', make: makeHandProps },
  keycaps: '#ffb000',    // 键帽统一一种琥珀微光（彭博键盘）
  keys: 'terminal',      // 按键音：交易终端的重键（keysound.js）
  float: null,
  ambience,
  async build(ctx) { return buildTrading(ctx); },
};
export default S;

// ---------------------------------------------------------------------------------------------
// 搭建
// ---------------------------------------------------------------------------------------------
async function buildTrading(ctx) {
  const { root, step } = ctx;
  const own = [];
  const SH = new THREE.Group(); root.add(SH);
  // 材质参数归成几档（粗糙度 .3 / .6 / .9 × 金属 0 / .8）：合批时同一档的纯色件烘成一个网格，几十种 → 十来个 draw call
  const snapO = o => { const r = o.rough ?? .6, mt = o.metal ?? 0; return { ...o, rough: r < .45 ? .3 : r < .75 ? .6 : .9, metal: mt > .4 ? .8 : 0 }; };
  const MC = new Map(), M = (col, o = {}) => { o = snapO(o); const k = col + JSON.stringify(o); if (!MC.has(k)) MC.set(k, std(col, o)); return MC.get(k); };
  const put = (m, x, y, z, p = SH) => { m.position.set(x, y, z); p.add(m); return m; };
  const box = (w, h, d, r, mat, x, y, z, p = SH) => put(rbox(w, h, d, r, typeof mat === 'string' ? M(mat) : mat), x, y, z, p);
  const cyl = (rt, rb, h, mat, x, y, z, seg = 16, p = SH) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), typeof mat === 'string' ? M(mat) : mat); m.castShadow = m.receiveShadow = true; return put(m, x, y, z, p); };
  const basic = c => new THREE.MeshBasicMaterial({ color: c });
  const W = ctx.rightWall;
  const nc = m => { m.castShadow = false; return m; };
  const OF = await buildTradingFurniture(root, SH, { M, box, cyl, put, basic, step });
  const lac = M('#14161c', { rough: .35, metal: .15 }), lacD = M('#0d0e12', { rough: .4 }), walnut = M('#4a2e1c', { rough: .6 }), brass = M('#c9a25a', { rough: .3, metal: .8 }), wallM = M('#121620', { rough: .7 });

  // ===== 地板：深炭灰地毯拼块 + 走道一条琥珀细线 + 前沿黑漆楼板切口（42 楼的楼板）=====
  const carpet = OF.carpet(); own.push(carpet);
  const deck = rbox(24.6, .4, 15.2, .06, new THREE.MeshStandardMaterial({ map: carpet, roughness: .95 })); put(deck, 0, -.2, .3); deck.castShadow = false;
  nc(box(24.8, .12, .14, .03, brass, 0, -.03, 7.9)); nc(box(24.8, .9, .3, .04, M('#2a2c30', { rough: .9 }), 0, -.62, 7.95));   // 楼板切口（混凝土）
  { const ln = new THREE.Mesh(new THREE.PlaneGeometry(17.2, .04), new THREE.MeshBasicMaterial({ color: '#7a5200' })); ln.rotation.x = -Math.PI / 2; ln.position.set(.7, .012, 3.35); root.add(ln);   // 通道中线（暗琥珀）
    const lg = textTex(512, 512, (c, w, h) => { c.strokeStyle = '#c9a25a'; c.lineWidth = 10; c.beginPath(); c.arc(w / 2, h / 2, 230, 0, TAU); c.stroke(); c.lineWidth = 4; c.beginPath(); c.arc(w / 2, h / 2, 200, 0, TAU); c.stroke(); c.fillStyle = '#c9a25a'; c.font = '800 64px "Avenir Next Condensed",sans-serif'; c.textAlign = 'center'; c.fillText('DODO', w / 2, h / 2 - 10); c.font = '700 36px "Avenir Next Condensed",sans-serif'; c.fillText('CAPITAL · EST. 2026', w / 2, h / 2 + 50); c.lineWidth = 8; c.beginPath(); c.moveTo(w / 2 - 120, h / 2 + 120); c.lineTo(w / 2 - 40, h / 2 + 90); c.lineTo(w / 2 + 20, h / 2 + 110); c.lineTo(w / 2 + 120, h / 2 + 70); c.stroke(); });
    const logo = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.9), new THREE.MeshBasicMaterial({ map: lg, transparent: true, opacity: .55, color: '#c9a25a', depthWrite: false })); logo.rotation.x = -Math.PI / 2; logo.position.set(-.4, .015, 3.2); logo.renderOrder = 1; root.add(logo); }
  await step();

  // ===== 地上的暖光池：每张桌子的终端和台灯在地毯上投的一圈琥珀光（一张径向渐变贴图、合成一个网格、加法混合，1 次 draw call）=====
  { const t = textTex(128, 128, (c, w, h) => { const g = c.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.45, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h); }); own.push(t);
    const P = [[-1.6, 5.9, 4.2, 2.6], [-5.3, .7, 3.6, 2.4], [-2.6, 1.2, 2.6, 2.0], [.5, .8, 3.6, 2.4], [4.6, .8, 4.0, 2.4], [9.7, -4.2, 3.4, 2.2], [10.0, -1.3, 3.0, 2.2], [3.9, 5.6, 7.0, 3.4], [-8.4, 5.0, 3.0, 2.0], [8.0, 5.0, 3.6, 2.6]];
    const pos = [], uv = [], idx = []; let off = 0;
    for (const [x, z, w, d] of P) { const g = new THREE.PlaneGeometry(w, d); g.rotateX(-Math.PI / 2); g.translate(x, .03, z); pos.push(...g.attributes.position.array); uv.push(...g.attributes.uv.array); for (const i of g.index.array) idx.push(i + off); off += g.attributes.position.count; g.dispose(); }
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); G.setIndex(idx);
    const pool = new THREE.Mesh(G, new THREE.MeshBasicMaterial({ map: t, color: '#ff9a30', transparent: true, opacity: .28, blending: THREE.AdditiveBlending, depthWrite: false })); pool.renderOrder = 1; pool.castShadow = pool.receiveShadow = false; root.add(pool); }

  // ===== 墙 =====
  const ZB = -7.2, X0 = -12.3, TOPY = 5.3;
  // 背墙：胡桃木护墙板（0–1.0）+ 黑漆墙板（竖缝）+ 两道黄铜细线 + 顶上一道黑梁
  { nc(box(24.6, 1.0, .16, .02, walnut, 0, .5, ZB + .05)); nc(box(24.8, .06, .22, .02, brass, 0, 1.02, ZB + .05));
    nc(box(24.6, TOPY - 1.05, .12, .02, wallM, 0, (TOPY + 1.05) / 2, ZB));
    for (let i = 0; i <= 12; i++) nc(box(.03, TOPY - 1.1, .02, .005, M('#0a0c12'), -12.3 + i * 2.05, (TOPY + 1.1) / 2, ZB + .07));
    nc(box(24.8, .22, .3, .04, lacD, 0, TOPY + .02, ZB + .02)); nc(box(24.8, .02, .02, .005, brass, 0, TOPY - .1, ZB + .18)); }
  // 左墙：后段实墙（楼梯在这）+ 前段整面落地窗（黑色窗框 + 竖梃 + 一道横档；玻璃几乎全透，外面是天际线）
  const WZ0 = -1.4, WZ1 = 7.8, WY0 = .9, WY1 = 4.95;
  const sideWall = (sx) => {
    const xw = sx * 12.3;
    nc(box(.16, 1.0, 15.2, .02, walnut, xw, .5, .3)); nc(box(.22, .06, 15.4, .02, brass, xw, 1.02, .3));
    nc(box(.14, TOPY - 1.05, WZ0 - ZB, .02, wallM, xw, (TOPY + 1.05) / 2, (ZB + WZ0) / 2));   // 后段实墙
    nc(box(.2, .2, 15.2, .03, lacD, xw, TOPY + .02, .3));                                    // 墙头梁
    nc(box(.12, TOPY - WY1, WZ1 - WZ0, .02, wallM, xw, (TOPY + WY1) / 2, (WZ0 + WZ1) / 2));   // 窗上沿
    for (let i = 0; i <= 5; i++) { const z = WZ0 + i * (WZ1 - WZ0) / 5; box(.14, WY1 - WY0, .1, .02, lacD, xw, (WY0 + WY1) / 2, z); }
    nc(box(.14, .07, WZ1 - WZ0, .02, lacD, xw, 3.2, (WZ0 + WZ1) / 2)); nc(box(.18, .06, WZ1 - WZ0, .02, lacD, xw, WY0, (WZ0 + WZ1) / 2)); nc(box(.18, .06, WZ1 - WZ0, .02, lacD, xw, WY1, (WZ0 + WZ1) / 2));
    // （玻璃本身不画：几乎全透，画了只多一层全窗面的透明像素；窗框和夜景已经说明这是一扇窗）
    box(.2, TOPY + .1, .2, .03, lacD, xw, (TOPY + .1) / 2 - .05, 7.8);   // 剖面切口：前端一根粗一点的柱子
  };
  sideWall(-1); if (W) sideWall(1);
  await step();

  // ===== 窗外：天际线 =====
  const SKY = makeSkyline(root);
  await step();

  // ===== 合批 =====（小件不投影：阴影那一遍少画一大截；大件——桌子、沙发、柜子、人——照常投影）
  { const _b = new THREE.Box3(), _s = new THREE.Vector3(); SH.updateMatrixWorld(true); SH.traverse(o => { if (!o.isMesh || !o.castShadow) return; _b.setFromObject(o).getSize(_s); if (Math.max(_s.x, _s.y, _s.z) < .45) o.castShadow = false; }); }
  const stats = bake(SH);
  if (STAGE === 'gray') root.traverse(o => { if (!o.material) return; for (const m of Array.isArray(o.material) ? o.material : [o.material]) { if (m.map) { own.push(m.map); m.map = null; } if (m.color) m.color.set(m.isMeshBasicMaterial ? '#b8bcc2' : '#a8adb4'); if (m.vertexColors && !m.isShaderMaterial) m.vertexColors = false, m.needsUpdate = true; if (m.isShaderMaterial) o.visible = false; } });
  if (STAGE) { SKY.mesh.visible = SKY.sky.visible = SKY.beac.visible = SKY.crown.visible = false; }

  // ===== 每帧 =====
  const A = OF.anim, STATIC = !!STAGE; let clock = 0, lastClk = -1;
  const fmt = new Map();
  function tzHM(tz) { try { if (!fmt.has(tz)) fmt.set(tz, new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: 'numeric', minute: 'numeric', hour12: false })); const p = fmt.get(tz).formatToParts(new Date()); return [+p.find(x => x.type === 'hour').value, +p.find(x => x.type === 'minute').value]; } catch { const d = new Date(); return [d.getHours(), d.getMinutes()]; } }
  function update(t, dt, env = {}) {
    clock = t;
    if (STATIC) return;
    SKY.m.uniforms.uTime.value = t;
    SKY.beac.material.opacity = .35 + .65 * (Math.sin(t * 2.4) > .55 ? 1 : 0);
    SKY.crown.material.map.offset.x = (t * .012) % 1;
    if (A.watch && !A.watch.busy && Date.now() - A.watch.last > 15e3) {   // 行情板：15 秒拉一次真实价格（服务器那头也缓存 15 秒）
      A.watch.busy = true; A.watch.last = Date.now();
      fetch('/quotes', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(q => { if (q) A.watch.draw(q); }).catch(() => { }).finally(() => { A.watch.busy = false; });
    }
    if (A.clocks && Date.now() - A.clocks.last > 20e3) { A.clocks.last = Date.now(); A.clocks.draw(); }   // 世界时钟：20 秒检查一次就够（只有分针）
    if (A.bell) { const u = t - A.bell.t; A.bell.o.rotation.z = u >= 0 && u < 4 ? Math.sin(u * 9) * .35 * Math.exp(-u * 1.1) : 0; }
  }
  function onEvent(name, data) {
    if (name === 'bell' && A.bell) { A.bell.t = clock; BELL.text = data?.code ? `${data.name || ''} ${data.code}`.trim() : ''; BELL.t = clock; if (AMBX) try { bellTone(AMBX.ac, AMBX.out, AMBX.ac.currentTime + .02, .06); } catch { } }
  }
  const BELL = { t: -99, text: '' };
  function labels(t) { const u = t - BELL.t; return u >= 0 && u < 3.5 && BELL.text ? [{ text: `🔔 RESULT IN · ${BELL.text}`, p: V(-11.1, 2.9, -.6), col: '#ffb000', a: Math.min(1, u * 4, (3.5 - u) * 2) }] : []; }
  // E 键：左墙落地窗前看天际线（窗在 x = -12.3；normal 朝屋里 +x）
  const viewpoint = () => ({ center: V(-12.3, 2.95, 3.4), normal: V(1, 0, 0), r: 2.0, fov: 46 });
  const viewInfo = () => { const [h, m] = tzHM('Asia/Shanghai'), [h2, m2] = tzHM('America/New_York'); return `FINANCIAL DISTRICT · FLOOR 42 · SHANGHAI ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')} · NEW YORK ${String(h2).padStart(2, '0')}:${String(m2).padStart(2, '0')}`; };
  function dispose() { own.forEach(t => t.dispose()); }
  return { dyn: OF.dyn, stations: OF.stations, stats: { shell: stats }, update, onEvent, labels, dispose, viewpoint, viewInfo };
}
