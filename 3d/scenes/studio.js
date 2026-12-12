// scenes/studio.js — 游戏工作室团队 Dodo Interactive 的「Game Studio」（团队包 teams/game.js；美术设定 scenes/game-artbible.md）。
// 《万象星域》开发组的夜班：Unity 编辑器的深灰 + 选中蓝，地上是场景视图的网格和红 X / 蓝 Z 轴，背墙右段钉满概念图；左墙是一扇古代传送门，门里是血月王城。
// 家具、道具、屏幕全部换成工作室版（studio-furniture.js + 下面的屏幕主题）；工位位置沿用 STATIONS（键盘、走位、纸飞机航线都对得上）。
// E 键：飞到左墙传送门前，门里是外星海岸（10-26 Evan：换成外星海岸；assets/studio-portal-coast.mp4，tidewater-alien 离屏导出的 20 秒循环；原来的血月王城 studio-portal.mp4 还留着）；全景里是同一镜头的一帧 + 视差。
// 自查用：?stage=gray（白模）| dress（布景，中性光）| light（打光，无门里画面 / 无动画）| 不写 = 完整版
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { bake, rbox, std, textTex, hash, drawStamp, svg } from './kit.js';
import { buildStudioFurniture } from './studio-furniture.js';
import { GAMES } from '../teams/game-desk.js';

const TAU = Math.PI * 2, V = (x, y, z) => new THREE.Vector3(x, y, z);
const STAGE = new URLSearchParams(location.search).get('stage') || '';
const RED = '#ff2a3d', BLUE = '#4d9be6';

// ---------------------------------------------------------------------------------------------
// 传送门：圆形的门面（ShaderMaterial）—— 门里的画面贴在门后 D 米的一块虚拟平面上（按视线算交点：走动时有真实的视差），边缘一圈血月红的能量涡旋 + 往上飘的余烬
// ---------------------------------------------------------------------------------------------
const PORTAL_VS = `varying vec3 vW; varying vec2 vUv; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const PORTAL_FS = `
uniform sampler2D map; uniform float uTime, uR, uDepth, uImgW, uImgH, uView, uAlpha, uWin, uDecode; uniform vec3 uC; varying vec3 vW; varying vec2 vUv;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main(){
  vec3 d = normalize(vW - cameraPosition);
  float t = uDepth / max(0.05, -d.x);
  vec3 hit = vW + d * t;
  // 平铺坐标（门面上的点直接对到画面）+ 视差（视线穿过门、打到门后 D 米那块画面上的偏移；全景里只给一点，观景时给足）
  vec2 uv = vec2(0.5 - (vW.z - uC.z) / uWin, 0.5 + (vW.y - uC.y) / (uWin * uImgH / uImgW)) + vec2(-(hit.z - vW.z) / uImgW, (hit.y - vW.y) / uImgH) * mix(0.16, 1.0, uView);
  vec2 q = vec2(vW.z - uC.z, vW.y - uC.y); float r = length(q) / uR, ang = atan(q.y, q.x);
  // 边缘的涡旋扰动：越靠外画面越被扭
  float sw = smoothstep(0.62, 1.0, r);
  uv += vec2(cos(ang + uTime * 0.6), sin(ang + uTime * 0.6)) * sw * 0.035 * (0.6 + 0.4 * n2(vec2(ang * 3.0, uTime)));
  uv.x += uTime * 0.004 * (1.0 - uView);                                     // 全景里画面慢慢漂（一帧静图也像在动）
  vec3 c = texture2D(map, clamp(uv, 0.001, 0.999)).rgb;
  c = mix(c, pow(c, vec3(1.7)) * 1.25, uDecode);   // 视频贴图在自定义着色器里不会被硬件按 sRGB 解码：手动转回线性（不然发白发粉）
  c *= mix(0.85 + 0.25 * (1.0 - smoothstep(0.0, 1.0, r)), 0.92, uView);
  float swirl = n2(vec2(ang * 4.0 + uTime * 1.3, r * 8.0 - uTime * 2.0)) * n2(vec2(ang * 9.0 - uTime, r * 3.0));
  vec3 rim = vec3(0.22, 0.95, 0.82) * (smoothstep(0.78, 1.0, r) * (0.55 + 0.9 * swirl) + smoothstep(0.9, 1.0, r) * 0.8);
  // 余烬：一粒粒往上飘的红点
  vec2 eg = vec2(q.x * 9.0, q.y * 9.0 - uTime * 0.8); vec2 ei = floor(eg); float e = step(0.95, h(ei)) * smoothstep(0.18, 0.0, length(fract(eg) - 0.5 - (h(ei + 3.1) - 0.5) * 0.4));
  c += rim * mix(1.0, 0.3, uView) * smoothstep(mix(0.0, 0.86, uView), 1.0, r) + vec3(1.0, 0.72, 0.32) * e * mix(0.8, 0.35, uView) * (1.0 - r * 0.5);
  gl_FragColor = vec4(c, uAlpha);
}`;
async function makePortal(root, own) {
  const C = V(-12.19, 2.95, 3.4), R = 2.0;
  let still; try { still = await new THREE.TextureLoader().loadAsync('assets/studio-portal-coast.jpg'); } catch { still = new THREE.Texture(); } still.colorSpace = THREE.SRGBColorSpace; own.push(still);
  const mat = new THREE.ShaderMaterial({ vertexShader: PORTAL_VS, fragmentShader: PORTAL_FS, fog: false,
    uniforms: { map: { value: still }, uTime: { value: 0 }, uR: { value: R }, uDepth: { value: 5.0 }, uImgW: { value: 10.5 }, uImgH: { value: 10.5 }, uView: { value: 0 }, uAlpha: { value: 1 }, uWin: { value: 6.2 }, uDecode: { value: 0 }, uC: { value: C.clone() } } });
  const face = new THREE.Mesh(new THREE.CircleGeometry(R, 72), mat); face.position.copy(C); face.rotation.y = Math.PI / 2; root.add(face);
  // 石环 + 一圈会呼吸的符文（符文是一张横向的贴图，绕着环走）
  const stone = new THREE.MeshStandardMaterial({ color: '#3a3638', roughness: .85 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(R + .16, .2, 12, 72), stone); ring.position.copy(C); ring.position.x += .02; ring.rotation.y = Math.PI / 2; ring.castShadow = false; ring.receiveShadow = true; root.add(ring);
  const runeT = textTex(1024, 64, (c, w, h) => { c.fillStyle = '#000'; c.fillRect(0, 0, w, h); c.strokeStyle = '#fff'; c.lineWidth = 4; c.lineCap = 'round'; for (let i = 0; i < 36; i++) { const x = 10 + i * 28.2; c.beginPath(); const k = Math.floor(hash(i) * 5); if (k === 0) { c.moveTo(x, 14); c.lineTo(x, 50); c.moveTo(x - 7, 24); c.lineTo(x + 7, 40); } else if (k === 1) { c.moveTo(x - 8, 50); c.lineTo(x, 14); c.lineTo(x + 8, 50); } else if (k === 2) { c.arc(x, 32, 10, 0, TAU); c.moveTo(x, 14); c.lineTo(x, 50); } else if (k === 3) { c.moveTo(x - 8, 16); c.lineTo(x + 8, 16); c.lineTo(x - 8, 48); c.lineTo(x + 8, 48); } else { c.moveTo(x - 8, 32); c.lineTo(x + 8, 32); c.moveTo(x, 16); c.lineTo(x + 6, 24); c.moveTo(x, 48); c.lineTo(x - 6, 40); } c.stroke(); } });
  runeT.wrapS = THREE.RepeatWrapping; own.push(runeT);
  const runeM = new THREE.MeshBasicMaterial({ color: '#3fe0c8', map: runeT, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const runes = new THREE.Mesh(new THREE.TorusGeometry(R + .16, .205, 4, 96), runeM); runes.position.copy(C); runes.position.x += .04; runes.rotation.y = Math.PI / 2; runes.scale.set(1, 1, .2); root.add(runes);
  // 台基：两级石阶
  for (let i = 0; i < 2; i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(.7 - i * .2, .16, 3.6 - i * .8), stone); s.position.set(-12.0 + .1 - i * .1, .08 + i * .16, 3.4); s.receiveShadow = true; root.add(s); }
  return { face, mat, still, runeM, runes, C, R };
}

// 手上的小道具（crowd.js 的 props 接口）：书 → 黑皮设定集、茶杯 → Blender 橙马克杯、报纸 → 打印的关卡灰盒俯视图、画纸 → 坐标纸上画的墨奇
function makeHandProps() {
  const m = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: .7, ...o });
  const book = new THREE.Group();
  { const pg = textTex(128, 96, (c, w, h) => { c.fillStyle = '#f2efe8'; c.fillRect(0, 0, w, h); c.fillStyle = '#3a0a14'; c.fillRect(8, 8, w - 16, 52); c.fillStyle = '#ff2a3d'; c.beginPath(); c.arc(90, 28, 12, 0, TAU); c.fill(); c.fillStyle = '#0a0306'; for (let k = 0; k < 5; k++) c.fillRect(14 + k * 14, 34 - k % 2 * 8, 8, 26 + k % 2 * 8); c.fillStyle = '#8a8478'; for (let i = 0; i < 2; i++) c.fillRect(10, 68 + i * 10, w - 30, 3); });
    book.add(new THREE.Mesh(new THREE.BoxGeometry(1.25, .9, .05), m('#16171a')));
    for (const sx of [-1, 1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(.58, .82), m('#ffffff', { map: pg, roughness: .9 })); p.position.set(sx * .31, 0, .03); p.rotation.y = -sx * .18; book.add(p); }
    const sp = new THREE.Mesh(new THREE.BoxGeometry(.06, .9, .07), m('#ff2a3d')); book.add(sp); }
  const mug = new THREE.Group();
  { const o = m('#e87d0d', { roughness: .35 }); const cup = new THREE.Mesh(new THREE.CylinderGeometry(.13, .12, .24, 14), o); mug.add(cup); const cf = new THREE.Mesh(new THREE.CylinderGeometry(.115, .115, .01, 14), m('#3a2414')); cf.position.y = .11; mug.add(cf); const hd = new THREE.Mesh(new THREE.TorusGeometry(.06, .02, 6, 12), o); hd.position.x = .15; mug.add(hd); }
  const paper = new THREE.Group();
  { const pt = textTex(256, 192, (c, w, h) => { c.fillStyle = '#f4f4f2'; c.fillRect(0, 0, w, h); c.strokeStyle = 'rgba(60,90,140,.25)'; for (let x = 0; x < w; x += 16) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); } for (let y = 0; y < h; y += 16) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); } c.fillStyle = '#1b1c20'; c.font = '700 18px sans-serif'; c.fillText('BLOCKOUT · CRYPT', 10, 22);
      c.fillStyle = '#9a9a9a'; for (const [x, y, ww, hh] of [[20, 40, 60, 40], [100, 50, 50, 90], [170, 40, 70, 30], [170, 110, 60, 60], [30, 120, 50, 50]]) c.fillRect(x, y, ww, hh); c.strokeStyle = '#c8102e'; c.lineWidth = 3; c.setLineDash([6, 4]); c.beginPath(); c.moveTo(40, 170); c.lineTo(120, 150); c.lineTo(200, 140); c.stroke(); c.setLineDash([]); c.fillStyle = '#c8102e'; c.beginPath(); c.arc(205, 140, 8, 0, TAU); c.fill(); c.fillText('exit', 214, 146); });
    const p = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.25), m('#ffffff', { map: pt, side: THREE.DoubleSide, roughness: .95 })); p.position.z = .004; paper.add(p); }
  const sketch = new THREE.Group();
  { const pt = textTex(128, 96, (c, w, h) => { c.fillStyle = '#f7f6f0'; c.fillRect(0, 0, w, h); c.strokeStyle = 'rgba(60,90,140,.25)'; c.lineWidth = 1; for (let x = 0; x < w; x += 8) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); } for (let y = 0; y < h; y += 8) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
      c.strokeStyle = '#2a2a2a'; c.lineWidth = 2; c.beginPath(); c.ellipse(64, 58, 22, 18, 0, 0, TAU); c.stroke(); c.fillStyle = 'rgba(255,158,196,.6)'; for (const s of [-1, 1]) { c.beginPath(); c.moveTo(64 + s * 14, 46); c.lineTo(64 + s * 38, 12); c.lineTo(64 + s * 26, 50); c.closePath(); c.fill(); c.stroke(); } c.fillStyle = '#ff2a3d'; c.beginPath(); c.arc(56, 56, 3, 0, TAU); c.arc(72, 56, 3, 0, TAU); c.fill(); });
    const p = new THREE.Mesh(new THREE.PlaneGeometry(.8, .6), m('#ffffff', { map: pt, roughness: .9 })); p.position.z = .005; sketch.add(p); }
  return { book, mug, paper, sketch };
}
// 纸飞机化身「存档软盘」：3.5 寸软盘（深灰盘身 + 银色金属滑片 + 白标签），机头朝 +z
function floppyGeo() {
  const s = .5, parts = [];
  const add = (w, h, d, x, y, z, col) => { const g = new THREE.BoxGeometry(w, h, d).toNonIndexed(); g.translate(x, y, z); const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set(col, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); parts.push(g); };
  add(s, .03, s, 0, 0, 0, [.17, .18, .2]);
  add(s * .42, .036, s * .36, -s * .05, 0, s * .3, [.78, .8, .84]);    // 金属滑片（靠机头那边）
  add(s * .7, .034, s * .4, 0, 0, -s * .22, [.94, .94, .92]);          // 白标签
  add(s * .3, .036, s * .06, 0, 0, -s * .28, [1, .16, .24]);           // 标签上一道血月红
  const g = mergeGeometries(parts, false); parts.forEach(p => p.dispose()); g.computeVertexNormals(); return g;
}

// ---------------------------------------------------------------------------------------------
// 环境声：构建农场的低频嗡声 + 键盘 + 手柄按键 + 偶尔一声 8-bit 音效（全部现场合成）
// ---------------------------------------------------------------------------------------------
function chip(ac, out, t, seq, gain = .03, type = 'square') { let tt = t; for (const [f, d] of seq) { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; if (Array.isArray(f)) { o.frequency.setValueAtTime(f[0], tt); o.frequency.exponentialRampToValueAtTime(f[1], tt + d); } else o.frequency.value = f; g.gain.setValueAtTime(gain, tt); g.gain.exponentialRampToValueAtTime(.0001, tt + d * .95); o.connect(g).connect(out); o.start(tt); o.stop(tt + d); tt += d; } }
let AMBX = null;
function ambience(ac, out) {
  const nodes = [], timers = [], now = ac.currentTime;
  const noise = (() => { const n = ac.sampleRate * 3, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; return b; })();
  // 机房嗡声：低频正弦 + 低通噪声
  { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = 58; g.gain.value = .012; o.connect(g).connect(out); o.start(now); nodes.push(o);
    const s = ac.createBufferSource(); s.buffer = noise; s.loop = true; const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 380; const g2 = ac.createGain(); g2.gain.value = .05; s.connect(lp).connect(g2).connect(out); s.start(now); nodes.push(s); }
  const click = (hp0, dur, gain) => { const t0 = ac.currentTime + .02, n = 3 + Math.floor(Math.random() * 8), pan = ac.createStereoPanner ? ac.createStereoPanner() : null; if (pan) { pan.pan.value = Math.random() * 1.6 - .8; pan.connect(out); }
    for (let i = 0; i < n; i++) { const t = t0 + i * (.06 + Math.random() * .1), s = ac.createBufferSource(); s.buffer = noise; const f = ac.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = hp0 + Math.random() * hp0; const g = ac.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + .002); g.gain.exponentialRampToValueAtTime(.0001, t + dur); s.connect(f).connect(g).connect(pan || out); s.start(t, Math.random() * 2, .06); } };
  const keys = () => { click(2600, .03, .045); timers[0] = setTimeout(keys, 300 + Math.random() * 1500); };
  const pad = () => { click(700, .05, .06); timers[1] = setTimeout(pad, 2500 + Math.random() * 6000); };   // 手柄：更钝的哒哒
  const blip = () => { const t = ac.currentTime + .05, k = Math.floor(Math.random() * 3); chip(ac, out, t, k === 0 ? [[988, .07], [1319, .22]] : k === 1 ? [[[300, 900], .14]] : [[523, .08], [659, .08], [784, .16]], .018); timers[2] = setTimeout(blip, 20000 + Math.random() * 30000); };
  timers[2] = setTimeout(blip, 9000);   // 10-26：键盘 / 手柄的随机咔哒不放了 —— 按键声只跟真正落下的手走（keysound.js）
  AMBX = { ac, out };
  return { stop() { AMBX = null; timers.forEach(clearTimeout); for (const n of nodes) try { n.stop(); } catch { } } };
}

// ---------------------------------------------------------------------------------------------
// 外观
// ---------------------------------------------------------------------------------------------
const LOOK = {
  background: '#0b0c10', exposure: 1.18, bloom: { strength: .26, radius: .42, threshold: .82 }, fog: null,
  hemi: ['#7a8aaa', '#3a3028', 2.5], key: ['#d0dcf4', 2.0, [14, 18, 8]],   // 冷白偏蓝的主光从右上方打下来
  fill: ['#9ab8ff', 1.25, [2, 9, -16]],   // 冷色逆光从背墙后上方：给人物和桌沿描一道边，从深灰地板里跳出来
  points: [
    { color: '#a8c8ff', intensity: 6, distance: 6.5, pos: [-4.4, 2.2, 1.2] },     // 创作排左：屏幕的蓝白溢光
    { color: '#a8c8ff', intensity: 6, distance: 6.5, pos: [2.6, 2.3, 1.0] },      // 创作排右
    { color: BLUE, intensity: 4.5, distance: 8, pos: [-1.1, 3.0, -5.6] },         // 背墙任务板
    { color: '#ffe2c4', intensity: 6, distance: 6, pos: [10.4, 4.0, -5.4] },      // 概念美术墙：画廊射灯
    { name: 'portal', color: '#3fe0c8', intensity: 7, distance: 9, pos: [-10.6, 2.9, 3.4] },   // 传送门的血月红（跟着门呼吸）
    { name: 'council', color: '#9fc4ff', intensity: 3, distance: 8, pos: [-8.35, 3.9, -4.6] },  // 二楼参谋席
    { color: '#ffb070', intensity: 6.5, distance: 7.5, pos: [3.4, 2.4, 5.8] },    // 客厅暖光
    { color: '#ffd8a0', intensity: 4, distance: 5.5, pos: [-1.6, 2.2, 6.8] },     // Dodo 的台灯
  ],
};
const NEUTRAL = { background: '#1a1d22', exposure: 1.0, bloom: { strength: 0, radius: .4, threshold: 1 }, fog: null, hemi: ['#ffffff', '#666a70', 1.6], key: ['#ffffff', 1.6], fill: ['#ffffff', .4], points: [] };

const S = {
  id: 'studio', name: 'Game Studio',
  icon: svg('<rect x="2.5" y="7" width="19" height="11" rx="5"/><path d="M7 10.5v4M5 12.5h4"/><circle cx="15.5" cy="11.2" r=".9"/><circle cx="18" cy="13.6" r=".9"/>'),
  accent: RED, shift: 'GAME STUDIO · BUILD NIGHT',
  tone: { dark: true, holoGlass: true },   // 显示器是实物：深色玻璃底 + 普通混合
  look: STAGE === 'gray' || STAGE === 'dress' ? NEUTRAL : LOOK,
  ui: { bodyBg: '#0b0c10', vars: { '--c-bg': 'rgba(30,31,35,.88)', '--c-bg2': 'rgba(40,41,46,.94)', '--c-line': 'rgba(77,155,230,.38)', '--c-line2': 'rgba(255,42,61,.4)', '--c-cyan': BLUE, '--c-pink': RED, '--c-gold': '#ffd24a', '--c-green': '#3cff8a', '--c-text': '#e8eef6', '--c-dim': 'rgba(210,210,210,.6)' } },
  orbs: { form: 0, pixel: true, cols: [RED, BLUE, '#ff9ec4'], cols2: ['#ffb0b8', '#b8d8ff', '#ffd6e8'], size: .075, gain: .44, hub: '#e9e2d0' },   // 「像素精灵」：吸附在体素网格上的方形像素
  mail: { makeGeo: floppyGeo, emissive: '#4d9be6', emissiveIntensity: .12, roughness: .45, metalness: .2, trail: [.3, .6, .9] },   // 存档软盘
  labels: { ink: BLUE, ticker: ['#191919', '#d2d2d2'], glow: .5 },
  // 标签主题：Unity 编辑器的面板 —— 窗口灰底、深色细边、小圆角、左边一道角色色细条、等宽正文 + 窄体标题；亮起时闪两下
  tags: {
    style: 'panel', fam: 'Menlo,Monaco,"PingFang SC",monospace', titleFam: '"Avenir Next Condensed","DIN Condensed","PingFang SC",sans-serif', weight: 500, titleWeight: 700, scale: .9, padX: 8, padY: 5,
    fill: 'rgba(56,56,56,.93)', border: ['rgba(25,25,25,.95)', 1], radius: 3, cut: 0,
    ink: '#d2d2d2', dim: 'rgba(210,210,210,.68)', titleInk: 'state', roleAccent: true,
    accent: 'bar', deco: null, motion: 'blink',
    states: { name: '#6fb6ff', work: '#6fb6ff', done: '#3cff8a', error: '#ff4a5a', call: '#ffd24a', gold: '#ffd24a', mail: '#9fb8ff', scene: '#ff9ec4', thought: '#c8a0ff', chat: '#ff6a7a' },
    errBorder: 'rgba(255,42,61,.9)', track: 'rgba(77,155,230,.18)', lead: 'rgba(77,155,230,.55)',
    kinds: { name: { fill: 'rgba(40,40,40,.9)', titleInk: '#e8eef6' }, chat: { fill: 'rgba(232,238,246,.95)', ink: '#1b1c20', border: ['rgba(44,93,135,.9)', 1], fam: '"Avenir Next","PingFang SC",sans-serif', weight: 600, radius: 9 }, thought: { radius: 8 } },
    sym: { line: '#191919', z: '#cfe3f7', note: '#ffd24a', spark: '#ffd24a', bang: '#ff4a5a', sweat: '#6fb6ff' },
    badge: { fam: '"Avenir Next Condensed","DIN Condensed",sans-serif', px: 30, bg: 'rgba(25,25,25,.88)', ink: '#e8eef6', line: 'rgba(77,155,230,.5)', r: 3 },
  },
  stamp: { label: 'GAME STUDIO', draw: (c, Sz) => drawStamp(c, Sz, { shape: 'rect', ink: '#c8222f', top: 'GAME STUDIO · BUILD NIGHT', bottom: 'THE SEVEN SEALS', mid: 'DODO INTERACTIVE', midSize: .1, date: 'P1 · 12-31', icon: (c, x, y, r) => { c.beginPath(); c.roundRect(x - r, y - r * .5, r * 2, r, r * .45); c.stroke(); c.beginPath(); c.moveTo(x - r * .55, y - r * .2); c.lineTo(x - r * .55, y + r * .2); c.moveTo(x - r * .75, y); c.lineTo(x - r * .35, y); c.stroke(); c.beginPath(); c.arc(x + r * .45, y - r * .1, r * .1, 0, TAU); c.arc(x + r * .65, y + r * .12, r * .1, 0, TAU); c.fill(); } }) },
  // 屏幕主题：Unity 编辑器 —— 窗口灰 #383838、应用栏 #191919、选中蓝 #2C5D87、正文 #D2D2D2；边框是 holo3d 的 'engine'（深灰窗口 + 顶部标签栏 + 一道选中蓝）
  screen: {
    frame: 'engine', bob: 0, beams: false, chips: false,
    font: { round: 'Menlo,Monaco,"PingFang SC",monospace', sans: '"Avenir Next","PingFang SC",sans-serif', cond: '"Avenir Next Condensed","DIN Condensed","PingFang SC",sans-serif', mono: 'Menlo,Monaco,"PingFang SC",monospace' },
    C: { cyan: '#6fb6ff', white: '#e8eef6', blue: BLUE, pink: '#ff6a7a', violet: '#c8a0ff', orange: '#e87d0d', yellow: '#ffd24a', green: '#3cff8a', red: RED },
    MC: { cyan: '#6fb6ff', white: '#e8eef6', blue: BLUE, pink: '#ff6a7a', violet: '#c8a0ff', orange: '#e87d0d', yellow: '#ffd24a', green: '#3cff8a', red: RED, dim: 'rgba(210,210,210,.6)' },
    pipe: { bg: ['#2e2e30', '#1e1e20'], grid: 'rgba(77,155,230,.08)', title: '#e8eef6', box: 'rgba(77,155,230,.12)', rail: '#2c5d87', card: '#e8eef6' },
  },
  props: { id: 'studio', make: makeHandProps },
  keycaps: '#4d9be6',    // 键帽统一一种选中蓝微光
  float: null,
  ambience,
  async build(ctx) { return buildStudio(ctx); },
};
export default S;

// ---------------------------------------------------------------------------------------------
// 搭建
// ---------------------------------------------------------------------------------------------
async function buildStudio(ctx) {
  const { root, step } = ctx;
  const own = [];
  const SH = new THREE.Group(); root.add(SH);
  const snapO = o => { const r = o.rough ?? .6, mt = o.metal ?? 0; return { ...o, rough: r < .45 ? .3 : r < .75 ? .6 : .9, metal: mt > .4 ? .8 : 0 }; };
  const MC = new Map(), M = (col, o = {}) => { o = snapO(o); const k = col + JSON.stringify(o); if (!MC.has(k)) MC.set(k, std(col, o)); return MC.get(k); };
  const put = (m, x, y, z, p = SH) => { m.position.set(x, y, z); p.add(m); return m; };
  const box = (w, h, d, r, mat, x, y, z, p = SH) => put(rbox(w, h, d, r, typeof mat === 'string' ? M(mat) : mat), x, y, z, p);
  const cyl = (rt, rb, h, mat, x, y, z, seg = 16, p = SH) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), typeof mat === 'string' ? M(mat) : mat); m.castShadow = m.receiveShadow = true; return put(m, x, y, z, p); };
  const BC = new Map(), basic = c => { if (!BC.has(c)) BC.set(c, new THREE.MeshBasicMaterial({ color: c })); return BC.get(c); };
  const W = ctx.rightWall;
  const nc = m => { m.castShadow = false; return m; };
  const OF = await buildStudioFurniture(root, SH, { M, box, cyl, put, basic, step, own });
  const gph = M('#24262b', { rough: .6 }), gphD = M('#1b1c20', { rough: .6 }), wallM = M('#26282d', { rough: .9 }), oak = M('#b88a5a', { rough: .6 });

  // ===== 地板：Unity 场景视图的网格 + 原点的红 X / 蓝 Z 轴线 + 前沿楼板切口 =====
  const floor = OF.floor(); own.push(floor);
  const deck = rbox(24.6, .4, 15.2, .06, new THREE.MeshStandardMaterial({ map: floor, roughness: .92 })); put(deck, 0, -.2, .3); deck.castShadow = false;
  nc(box(24.8, .1, .14, .03, M('#2c5d87', { rough: .3 }), 0, -.03, 7.9)); nc(box(24.8, .9, .3, .04, M('#2a2c30', { rough: .9 }), 0, -.62, 7.95));
  { const ax = (w, d, x, z, col) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: .55, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.set(x, .013, z); m.renderOrder = 1; root.add(m); };
    ax(24.4, .035, 0, 3.35, '#c8322f'); ax(.035, 4.2, -.4, 5.6, '#2f6fd0');   // X 轴沿通道，Z 轴从通道往镜头这边（不压在工位下面）
    const lg = textTex(512, 512, (c, w, h) => { c.strokeStyle = '#4d9be6'; c.lineWidth = 10; c.beginPath(); c.arc(w / 2, h / 2, 230, 0, TAU); c.stroke(); c.fillStyle = '#ff2a3d'; c.beginPath(); c.arc(w / 2, h / 2 - 40, 70, 0, TAU); c.fill(); c.fillStyle = '#4d9be6'; c.font = '800 60px "Avenir Next Condensed",sans-serif'; c.textAlign = 'center'; c.fillText('DODO INTERACTIVE', w / 2, h / 2 + 90); c.font = '700 32px "Avenir Next Condensed",sans-serif'; c.fillText('THE SEVEN SEALS', w / 2, h / 2 + 140); });
    const logo = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.9), new THREE.MeshBasicMaterial({ map: lg, transparent: true, opacity: .45, depthWrite: false })); logo.rotation.x = -Math.PI / 2; logo.position.set(-.4, .015, 3.2); logo.renderOrder = 1; root.add(logo); }
  await step();

  // ===== 地上的光池：屏幕和台灯在地上投的一圈蓝白光（一张径向渐变贴图、合成一个网格、加法混合）=====
  { const t = textTex(128, 128, (c, w, h) => { const g = c.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.45, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h); }); own.push(t);
    const P = [[-5.3, .7, 3.6, 2.4], [-2.6, 1.2, 2.6, 2.0], [.5, .8, 3.6, 2.4], [4.6, .8, 4.0, 2.4], [9.7, -4.2, 3.4, 2.2], [10.0, -1.3, 3.0, 2.2]];
    const pos = [], uv = [], idx = []; let off = 0;
    for (const [x, z, w, d] of P) { const g = new THREE.PlaneGeometry(w, d); g.rotateX(-Math.PI / 2); g.translate(x, .03, z); pos.push(...g.attributes.position.array); uv.push(...g.attributes.uv.array); for (const i of g.index.array) idx.push(i + off); off += g.attributes.position.count; g.dispose(); }
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); G.setIndex(idx);
    const pool = new THREE.Mesh(G, new THREE.MeshBasicMaterial({ map: t, color: '#3a78c8', transparent: true, opacity: .26, blending: THREE.AdditiveBlending, depthWrite: false })); pool.renderOrder = 1; pool.castShadow = pool.receiveShadow = false; root.add(pool);
    // 传送门在地上投的一片红
    const rp = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 5.5), new THREE.MeshBasicMaterial({ map: t, color: '#3fe0c8', transparent: true, opacity: .22, blending: THREE.AdditiveBlending, depthWrite: false })); rp.rotation.x = -Math.PI / 2; rp.position.set(-10.4, .032, 3.4); rp.renderOrder = 1; root.add(rp); }

  // ===== 墙 =====
  const ZB = -7.2, TOPY = 5.3;
  // 背墙：石墨墙板（竖缝）+ 下面一道橡木踢脚 + 一道选中蓝细线 + 顶梁
  { nc(box(24.6, .5, .16, .02, gph, 0, .25, ZB + .05)); nc(box(24.8, .04, .2, .01, M('#2c5d87', { rough: .3 }), 0, .52, ZB + .06));
    nc(box(24.6, TOPY - .55, .12, .02, wallM, 0, (TOPY + .55) / 2, ZB));
    for (let i = 0; i <= 12; i++) nc(box(.03, TOPY - .6, .02, .005, M('#1b1c20'), -12.3 + i * 2.05, (TOPY + .6) / 2, ZB + .07));
    nc(box(24.8, .22, .3, .04, gphD, 0, TOPY + .02, ZB + .02)); }
  // 侧墙：整面石墨（左墙前段是传送门，没有窗）+ 踢脚 + 墙头梁
  const sideWall = (sx) => { const xw = sx * 12.3;
    nc(box(.16, .5, 15.2, .02, gph, xw, .25, .3)); nc(box(.2, .04, 15.4, .01, M('#2c5d87', { rough: .3 }), xw, .52, .3));
    nc(box(.14, TOPY - .55, 15.2, .02, wallM, xw, (TOPY + .55) / 2, .3));
    nc(box(.2, .2, 15.2, .03, gphD, xw, TOPY + .02, .3));
    box(.2, TOPY + .1, .2, .03, gphD, xw, (TOPY + .1) / 2 - .05, 7.8); };
  sideWall(-1); if (W) sideWall(1);
  await step();

  // ===== 传送门（标志道具 #1）=====
  const PT = await makePortal(root, own);
  if (STAGE) { PT.face.visible = false; }
  await step();

  // ===== 合批 =====（小件不投影：阴影那一遍少画一大截）
  { const _b = new THREE.Box3(), _s = new THREE.Vector3(); SH.updateMatrixWorld(true); SH.traverse(o => { if (!o.isMesh || !o.castShadow) return; _b.setFromObject(o).getSize(_s); if (Math.max(_s.x, _s.y, _s.z) < .45) o.castShadow = false; }); }
  const stats = bake(SH);
  if (STAGE === 'gray') root.traverse(o => { if (!o.material) return; for (const m of Array.isArray(o.material) ? o.material : [o.material]) { if (m.map) { own.push(m.map); m.map = null; } if (m.color) m.color.set(m.isMeshBasicMaterial ? '#b8bcc2' : '#a8adb4'); if (m.vertexColors && !m.isShaderMaterial) m.vertexColors = false, m.needsUpdate = true; if (m.isShaderMaterial) o.visible = false; } });

  // ===== 每帧 =====
  const A = OF.anim, STATIC = !!STAGE; let clock = 0, viewU = 0;
  const SHIP = { t: -99, text: '' };
  let video = null, vtex = null;
  function ensureVideo() {
    if (video) return; try {
      video = document.createElement('video'); video.src = 'assets/studio-portal-coast.mp4'; video.muted = true; video.loop = true; video.playsInline = true; video.preload = 'auto'; video.crossOrigin = 'anonymous';
      vtex = new THREE.VideoTexture(video); vtex.colorSpace = THREE.SRGBColorSpace; vtex.minFilter = THREE.LinearFilter; vtex.generateMipmaps = false;
    } catch { video = null; }
  }
  function setView(u) {
    viewU = u; PT.mat.uniforms.uView.value = u;
    if (u > .3) { ensureVideo(); if (video) { if (video.paused) video.play().catch(() => { }); if (video.readyState >= 2 && PT.mat.uniforms.map.value !== vtex) { PT.mat.uniforms.map.value = vtex; PT.mat.uniforms.uDecode.value = 1; } } }
    else if (video && !video.paused && u < .05) { video.pause(); PT.mat.uniforms.map.value = PT.still; PT.mat.uniforms.uDecode.value = 0; }
  }
  function update(t, dt, env = {}) {
    clock = t;
    if (STATIC) return;
    PT.mat.uniforms.uTime.value = t;
    const pulse = .7 + .3 * Math.sin(t * 1.7) + (t - SHIP.t < 3 ? .6 * Math.exp(-(t - SHIP.t)) : 0);
    PT.runeM.opacity = .55 + .45 * pulse; PT.runeM.map.offset.x = (t * .01) % 1;
    if (env.rig?.portal) env.rig.portal.intensity = 4.2 + 2.0 * pulse;
    if (A.turntable) A.turntable.rotation.y = t * .35;
    A.mocap.forEach((m, i) => { m.visible = Math.sin(t * 3 + i * 1.7) > -.6; });
    if (A.beacon) { const u = t - A.beacon.t, on = u >= 0 && u < 5; A.beacon.g.rotation.y = on ? u * 9 : 0; A.beacon.fan.material.opacity = on ? .55 * Math.min(1, (5 - u)) : 0; A.beacon.dome.emissiveIntensity = on ? 1.6 : .25; }
    if (A.arcade && A.arcade.map) A.arcade.color.setScalar(.85 + .15 * Math.sin(t * 6) * (Math.sin(t * .7) > .3 ? 1 : 0));
    if (video && viewU > .3 && video.readyState >= 2 && PT.mat.uniforms.map.value !== vtex) { PT.mat.uniforms.map.value = vtex; PT.mat.uniforms.uDecode.value = 1; }
  }
  function onEvent(name, data) {
    if (name === 'ship' || name === 'bell') { SHIP.t = clock; SHIP.text = data?.title || ''; if (A.beacon) A.beacon.t = clock;
      if (AMBX) try { chip(AMBX.ac, AMBX.out, AMBX.ac.currentTime + .02, [[523, .09], [659, .09], [784, .09], [1047, .3]], .035); } catch { } }
  }
  function labels(t) { const u = t - SHIP.t; return u >= 0 && u < 4 && SHIP.text ? [{ text: `◆ CARD READY · ${SHIP.text}`, p: V(10.1, 3.3, 4.0), col: RED, a: Math.min(1, u * 4, (4 - u) * 2) }] : []; }
  // E 键：左墙传送门前（门在 x = -12.22；normal 朝屋里 +x）
  const viewpoint = () => ({ center: PT.C.clone(), normal: V(1, 0, 0), r: PT.R, fov: 46 });
  const viewInfo = () => { const nx = GAMES.snap?.next; return `TIDEWATER · ALIEN COAST · WEBGPU OCEAN · EMERALD SEA & RINGED GIANT${nx ? ` · ${nx.key} IN ${nx.days} DAYS` : ''}`; };
  function dispose() { own.forEach(t => t.dispose?.()); if (video) { try { video.pause(); video.removeAttribute('src'); video.load(); } catch { } vtex?.dispose(); video = null; } }
  return { dyn: OF.dyn, stations: OF.stations, stats: { shell: stats }, update, onEvent, labels, dispose, viewpoint, viewInfo, setView };
}
