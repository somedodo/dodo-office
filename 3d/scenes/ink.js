// scenes/ink.js — 书院「Ink Studio · 山间书院」。美术设定见 scenes/ink-artbible.md。
// 剖开的宋式书院：宣纸格扇墙 + 深色木构 + 木地板 + 屋檐剖面（额枋 / 斗 / 青瓦 + 瓦当）；左墙一排洞窗（框景）+ 竹帘，右墙圆窗 + 墨梅；
// 窗外整片是一张宣纸上的水墨远山（5 层、近浓远淡、山腰流雾、偶尔一行飞鸟）；走道正中一方枯山水，沙纹自己画出来；茶炉冒烟；竹子随风摇。
// 家具、道具、屏幕全部换成书院版（ink-furniture.js + 下面的屏幕主题）；工位位置沿用 STATIONS（键盘、走位、纸飞机航线都对得上）。
// 自查用：?stage=gray（白模）| dress（布景，中性光）| light（打光，无窗外 / 无动画）| 不写 = 完整版
import * as THREE from 'three';
import { bake, rbox, std, textTex, hash, svg } from './kit.js';
import { buildInkFurniture, INK, SERIF, paperFill, seal } from './ink-furniture.js';

const TAU = Math.PI * 2, V = (x, y, z) => new THREE.Vector3(x, y, z);
const Q = new URLSearchParams(location.search), STAGE = Q.get('stage') || '';

// ---------------------------------------------------------------------------------------------
// 窗外：宣纸上的水墨远山（「无穷远」：只看视线方向，窗里和屋外是同一幅画，视差正确）
//   山（5 层山脊 + 墨晕 + 皴擦 + 山头小树 + 一轮淡朱的日）开场在显卡上烘成一张经纬度图；每帧只查表 + 两条流雾 + 偶尔一行飞鸟。
// ---------------------------------------------------------------------------------------------
const NOISE = `
float h1(float n){ return fract(sin(n * 127.1) * 43758.5453); }
float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n1(float x){ float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(h1(i), h1(i + 1.0), f); }
float n2(vec2 x){ vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), f.x), f.y); }
`;
// 山脊高度（5 层 × 8192 个经度）开场在 CPU 上算好放进一张半精度贴图；着色器每像素只查两次表 + 解析地画山脊（fwidth 抗锯齿，放多大都不糊）
// 皴擦和流雾用一张 256² 的可平铺噪声图（不现算噪声）。这样整片天每像素只有十来次查表，便宜。
const RW = 8192, LAYERS = [0, 1, 2, 3, 4].map(i => ({ base: -0.02 - i * 0.105, amp: 0.30 - i * 0.045, fq: 2.2 + i * 1.55, tone: 0.80 - i * 0.16, dep: 0.12 - i * 0.008 }));
const jh = n => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };
const jn1 = x => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return jh(i) * (1 - u) + jh(i + 1) * u; };
function ridgeJS(x, s) { let a = .62, v = 0; for (let i = 0; i < 3; i++) { const n = jn1(x + s); v += a * (1 - Math.abs(n * 2 - 1)); x *= 2.1; s += 13.1; a *= .3; } return v; }
function ridgeTex() {
  const d = new Uint16Array(RW * 2 * 4), P = 6.28318;
  for (let k = 0; k < RW; k++) { const lon = ((k + .5) / RW - .5) * P;
    // 首尾接缝：在经度 ±π 附近把两头的山形混一下
    const hgt = i => { const L = LAYERS[i], f = r => L.base + L.amp * Math.pow(ridgeJS(r * L.fq + i * 3.7, i * 7.3), 1.7), w = Math.max(0, (Math.abs(lon) - 2.9) / .24); return w > 0 ? f(lon) * (1 - w * .5) + f(lon - Math.sign(lon) * P) * w * .5 : f(lon); };
    for (let i = 0; i < 5; i++) d[(i < 4 ? k * 4 + i : (RW + k) * 4)] = THREE.DataUtils.toHalfFloat(hgt(i)); }
  const t = new THREE.DataTexture(d, RW, 2, THREE.RGBAFormat, THREE.HalfFloatType); t.wrapS = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
function noiseTex() {   // 可平铺的值噪声：R = 低频（8 格），G = 高频（32 格）
  const N = 256, d = new Uint8Array(N * N * 4), lat = (g, x, y) => jh(((x % g) + g) % g * 57.3 + (((y % g) + g) % g) * 131.7 + g * 7.1);
  const vn = (g, x, y) => { const X = x / N * g, Y = y / N * g, i = Math.floor(X), j = Math.floor(Y), fx = X - i, fy = Y - j, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy); return (lat(g, i, j) * (1 - u) + lat(g, i + 1, j) * u) * (1 - v) + (lat(g, i, j + 1) * (1 - u) + lat(g, i + 1, j + 1) * u) * v; };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const o = (y * N + x) * 4; d[o] = 255 * (vn(8, x, y) * .65 + vn(16, x, y) * .35); d[o + 1] = 255 * (vn(32, x, y) * .6 + vn(64, x, y) * .4); d[o + 2] = 0; d[o + 3] = 255; }
  const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
const SKY_GLSL = NOISE + `
uniform float uTime, uView; uniform sampler2D uRidge, uNoise;
vec3 inkSky2(float lon, float e);
vec3 inkSky(vec3 d){ return inkSky2(atan(d.x, -d.z), asin(clamp(d.y, -1.0, 1.0))); }
vec3 inkSky2(float lon, float e){
  float fw = max(fwidth(e), 1e-4), u0 = lon / 6.28318 + 0.5;
  vec4 R4 = texture2D(uRidge, vec2(u0, 0.25)); float R5 = texture2D(uRidge, vec2(u0, 0.75)).r;
  vec3 paper = mix(vec3(0.925, 0.895, 0.825), vec3(0.955, 0.935, 0.88), smoothstep(-0.3, 0.6, e));
  vec3 col = paper; float mistA = 1.0;
  float sd = length(vec2((lon - 0.62) * cos(e), e - 0.2));   // 一轮淡朱的日（全场唯一挂在天上的红）
  col = mix(col, vec3(0.83, 0.45, 0.36), smoothstep(0.05 + fw, 0.05 - fw, sd) * 0.5);
  float cun = texture2D(uNoise, vec2(lon * 2.2 + e * 1.4, e * 1.1)).g;   // 斜着的皴擦
  for (int i = 0; i < 5; i++) {   // 5 层山：远 → 近；山脊一道浓墨（墨晕），往下淡进雾里；越近越浓
    float fi = float(i), r = i == 0 ? R4.r : i == 1 ? R4.g : i == 2 ? R4.b : i == 3 ? R4.a : R5;
    float tone = 0.80 - fi * 0.16, dep = 0.15 - fi * 0.006, h = r - e, inside = smoothstep(-fw, fw, h);
    if (inside > 0.0) {
      float t = max(h, 0.0) / dep;
      float v = mix(tone, 0.97, smoothstep(0.0, 1.0, t) * (0.9 - fi * 0.1));
      v -= (0.12 + 0.04 * fi) * (1.0 - smoothstep(0.0, 0.004 + 0.002 * fi, h));
      v += (cun - 0.5) * 0.16 * (1.0 - smoothstep(0.0, 1.3, t));
      vec3 inkC = mix(vec3(0.13, 0.12, 0.11), vec3(0.20, 0.28, 0.25), (i == 2 || i == 3) ? 0.55 : 0.15);   // 中景两层带一点青绿
      col = mix(col, mix(inkC, paper, v), inside);
      mistA = mix(mistA, smoothstep(0.15, 0.9, t), inside);
    }
  }
  float sea = smoothstep(-0.52, -0.66, e);   // 最下面：云海
  col = mix(col, paper + (texture2D(uNoise, vec2(lon * 0.8, e * 2.0)).r - 0.5) * 0.06, sea); mistA = mix(mistA, 1.0, sea);
  for (int j = 0; j < 3; j++) {   // 山腰流雾：三条横带，近快远慢，絮状边
    float fj = float(j), c = -0.07 - fj * 0.15 + 0.025 * sin(lon * 2.0 + uTime * 0.02 + fj * 2.0);
    float band = exp(-pow((e - c) / (0.03 + fj * 0.008), 2.0));
    if (band > 0.02) { float m = texture2D(uNoise, vec2(lon * (0.7 + fj * 0.25) - uTime * (0.0009 + 0.0007 * fj), e * 2.8 + fj * 0.3)).r;
      col = mix(col, vec3(0.955, 0.945, 0.915), band * smoothstep(0.38, 0.72, m) * mistA * 0.9); }
  }
  float k = floor(uTime / 37.0), u = fract(uTime / 37.0);   // 偶尔一行飞鸟（五个小墨点排成人字）
  float bl = mix(-1.9, 0.6, u) + h1(k) * 1.2, be = 0.12 + h1(k + 3.0) * 0.12;
  if (abs(e - be) < 0.05 && abs(lon - bl) < 0.08 && u > 0.04 && u < 0.96) {
    for (int b = 0; b < 5; b++) { float fb = float(b) - 2.0; vec2 p = vec2(lon - bl - fb * 0.014, e - be + abs(fb) * 0.009);
      float flap = 0.0025 * sin(uTime * 7.0 + fb); float w = smoothstep(0.0022, 0.0012, abs(p.y - abs(p.x) * 0.6 - flap)) * step(abs(p.x), 0.0055);
      col = mix(col, vec3(0.16, 0.15, 0.14), w * 0.85); }
  }
  if (uView < 0.5) col = mix(col, vec3(0.94, 0.925, 0.885), 0.22 * (1.0 - smoothstep(-0.05, 0.25, e)));   // 屋外的山再隔一层雾：和屋檐的深色木头分开
  col += (h2(floor(gl_FragCoord.xy)) - 0.5) * 0.018;   // 纸纹
  return pow(clamp(col, 0.0, 1.0), vec3(2.2));   // 画的是 sRGB 色值 → 线性（合成最后一道再转回去）
}`;
function skyUniforms() { return { uTime: { value: 0 }, uView: { value: 0 }, uRidge: { value: ridgeTex() }, uNoise: { value: noiseTex() } }; }
function skyMaterial(U) {
  return new THREE.ShaderMaterial({ uniforms: U, side: THREE.BackSide, depthWrite: false,
    vertexShader: `varying vec3 vD; void main(){ vD = (modelMatrix * vec4(position, 1.0)).xyz - cameraPosition; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0); }`,
    fragmentShader: SKY_GLSL + `varying vec3 vD; void main(){ gl_FragColor = vec4(inkSky(normalize(vD)), 1.0); }` });
}
function viewMaterial(U) {   // 窗洞里看出去：同一幅画 + 窗边一点阴影
  return new THREE.ShaderMaterial({ uniforms: { ...U, uView: { value: 1 } },
    vertexShader: `varying vec3 vW; varying vec2 vUv; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: SKY_GLSL + `varying vec3 vW; varying vec2 vUv; void main(){ vec3 d = normalize(vW - cameraPosition);
      vec3 c = inkSky2(atan(d.x, -d.z), mix(-0.5, 0.2, vUv.y) + (d.y + 0.3) * 0.18);   /* 窗里「构好图」：窗下沿是近山、上沿是远山和天，看的角度只带一点视差 */
      vec2 q = abs(vUv - 0.5) * 2.0; c *= 1.0 - 0.12 * smoothstep(0.75, 1.0, max(q.x, q.y)); gl_FragColor = vec4(c, 1.0); }` });
}

// ---------------------------------------------------------------------------------------------
// 枯山水：砂面 + 平行耙纹 + 石头外的同心圆纹；一支看不见的耙子从左往右画过去，画完一遍慢慢抹平再重画（约 46 秒一轮）
// ---------------------------------------------------------------------------------------------
const SAND_W = 4.0, SAND_D = 1.7;
const ROCKS = [[-1.25, -.66, .24], [1.3, .7, .2], [.42, -.74, .13]];   // 相对沙盘中心 [x, z, r]（离 z=0 的走道线 ≥ .5）
function sandMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uRock: { value: ROCKS.map(r => new THREE.Vector3(...r)) } },
    vertexShader: `varying vec2 vP; void main(){ vP = vec2(position.x, -position.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: NOISE + `uniform float uTime; uniform vec3 uRock[3]; varying vec2 vP;
    void main(){
      vec2 p = vP; float cyc = 46.0, u = mod(uTime + 30.0, cyc) / cyc;
      float xf = mix(-2.4, 2.4, clamp(u / 0.62, 0.0, 1.0)) + 0.06 * sin(p.y * 18.0 + uTime);
      float rev = smoothstep(xf + 0.02, xf - 0.12, p.x) * (1.0 - smoothstep(0.84, 0.99, u));
      float ph = p.y * 6.28318 / 0.075, ring = 0.0;
      for (int i = 0; i < 3; i++) { float d = length(p - uRock[i].xy) - uRock[i].z; float w = smoothstep(0.42, 0.3, d); ph = mix(ph, d * 6.28318 / 0.075, w); ring = max(ring, w); }
      float edge = min(min(p.x + 2.0, 2.0 - p.x), min(p.y + 0.85, 0.85 - p.y)); ph = mix(edge * 6.28318 / 0.075, ph, smoothstep(0.06, 0.16, edge));   // 沿边一圈顺着框耙
      float grain = (h2(floor(p * 260.0)) - 0.5) * 0.06;
      vec3 sand = vec3(0.86, 0.84, 0.79) + grain;
      float sh = 0.5 + 0.5 * sin(ph);
      vec3 col = sand * mix(1.0, 0.86 + 0.2 * sh, rev);
      col += vec3(0.05) * exp(-pow((p.x - xf) * 22.0, 2.0)) * step(u, 0.62);   // 耙子刚过的地方砂子翻起来，亮一点
      col *= 1.0 - 0.12 * smoothstep(0.12, 0.0, edge);
      gl_FragColor = vec4(pow(clamp(col, 0.0, 1.0), vec3(2.2)), 1.0);   // 画的是 sRGB 色值 → 换成线性（合成最后一道再转回去）
    }` });
}

// ---------------------------------------------------------------------------------------------
// 贴图
// ---------------------------------------------------------------------------------------------
// 墙板图集 4×2（每格 256×512）：0 粉墙 1 步步锦格扇 2 一码三箭格扇 3 冰裂纹格扇 4 粉墙竹影 5 灯笼锦格扇 6 粉墙（淡）7 横披（上排的窄格子）
function wallAtlas() {
  return textTex(1024, 1024, (c0) => { for (let i = 0; i < 8; i++) { c0.save(); c0.translate((i % 4) * 256, Math.floor(i / 4) * 512); c0.beginPath(); c0.rect(0, 0, 256, 512); c0.clip(); wallCell(c0, 256, 512, i); c0.restore(); } });
}
function wallCell(c, w, h, k) {
  paperFill(c, w, h, k === 6 ? '#ece5d4' : '#efe8d8', k * 3 + 1);
  const wood = '#3b2d23';
  if (k === 0 || k === 6) return;
  if (k === 4) {   // 粉墙竹影：几竿淡墨竹，像月光把窗外的竹子投在墙上
    c.globalAlpha = .16; c.strokeStyle = '#2e2b28'; c.fillStyle = '#2e2b28';
    for (let j = 0; j < 3; j++) { const x = 40 + j * 80 + hash(j) * 30; c.lineWidth = 6 - j; c.beginPath(); c.moveTo(x, h); c.quadraticCurveTo(x + 10, h * .5, x + 22 - j * 6, 0); c.stroke(); for (let n = 0; n < 6; n++) { c.fillRect(x - 4 + n * 2, h - n * 80 - 40, 12, 3); } }
    for (let i = 0; i < 26; i++) { const x = hash(i * 1.7) * w, y = hash(i * 2.9) * h * .7, a = -.5 + hash(i * 4.1) * 1.4; c.save(); c.translate(x, y); c.rotate(a); c.beginPath(); c.ellipse(0, 0, 26, 5, 0, 0, TAU); c.fill(); c.restore(); }
    c.globalAlpha = 1; return;
  }
  if (k === 7) {   // 横披：窄长的格子（这一格会被拉成 2.0 × 0.9 m：竖线密、横线疏才是方格）
    c.strokeStyle = wood; c.lineWidth = 10; c.strokeRect(5, 5, w - 10, h - 10); c.lineWidth = 3;
    for (let x = 16; x < w - 8; x += 16) { c.beginPath(); c.moveTo(x, 10); c.lineTo(x, h - 10); c.stroke(); } for (let y = 10; y < h; y += 72) { c.beginPath(); c.moveTo(10, y); c.lineTo(w - 10, y); c.stroke(); }
    return;
  }
  // 格扇：外框 + 上 72% 格心（糊纸）+ 绦环板 + 下 25% 裙板
  const top = h * .7;
  c.fillStyle = '#5a4232'; c.fillRect(0, top, w, h - top); c.strokeStyle = wood; c.lineWidth = 3; c.strokeRect(26, top + 30, w - 52, 34); c.strokeRect(26, top + 86, w - 52, h - top - 112);
  c.strokeStyle = 'rgba(0,0,0,.25)'; c.lineWidth = 1; for (let y = top + 5; y < h; y += 7) { c.beginPath(); c.moveTo(0, y + Math.sin(y) * 2); c.lineTo(w, y); c.stroke(); }
  c.strokeStyle = wood; c.lineWidth = 12; c.strokeRect(6, 6, w - 12, h - 12); c.beginPath(); c.moveTo(0, top); c.lineTo(w, top); c.stroke();
  c.save(); c.beginPath(); c.rect(22, 22, w - 44, top - 34); c.clip(); c.lineWidth = 3.5; c.strokeStyle = wood;
  const L = (x1, y1, x2, y2) => { c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); };
  if (k === 1) {   // 步步锦
    for (let y = 22, r = 0; y < top; y += 44, r++) for (let x = 22 + (r % 2) * 22; x < w; x += 44) { c.strokeRect(x, y, 34, 34); L(x + 17, y + 34, x + 17, y + 44); }
  } else if (k === 2) {   // 一码三箭：竖棂 + 三道横棂
    for (let x = 22; x < w; x += 24) L(x, 0, x, top); for (const y of [top * .2, top * .5, top * .8]) { L(0, y, w, y); L(0, y + 10, w, y + 10); }
  } else if (k === 3) {   // 冰裂纹
    const P = []; for (let i = 0; i < 26; i++) P.push([22 + hash(i * 3.1 + k) * (w - 44), 22 + hash(i * 5.7 + k) * (top - 34)]);
    for (let i = 0; i < P.length; i++) { const d = P.map((q, j) => [Math.hypot(q[0] - P[i][0], q[1] - P[i][1]), j]).sort((a, b) => a[0] - b[0]); for (let n = 1; n <= 3; n++) L(P[i][0], P[i][1], P[d[n][1]][0], P[d[n][1]][1]); }
  } else if (k === 5) {   // 灯笼锦
    for (let x = 22; x < w; x += 70) L(x, 0, x, top); for (let y = 22; y < top; y += 70) L(0, y, w, y);
    for (let y = 22; y < top; y += 70) for (let x = 22; x < w; x += 70) c.strokeRect(x + 18, y + 18, 34, 34);
  }
  c.restore();
}
function floorTex() {   // 木地板：宽板顺着 x 方向，接缝错开，每块颜色差一点
  const t = textTex(1024, 1024, (c, w, h) => {
    const n = 16, bh = h / n;
    for (let r = 0; r < n; r++) { let x = -hash(r * 3.3) * 400; while (x < w) { const L = 300 + hash(x * .01 + r) * 380, v = hash(r * 7.1 + x * .013); c.fillStyle = `rgb(${118 + v * 22},${94 + v * 18},${70 + v * 13})`; c.fillRect(x, r * bh, L, bh);
      c.strokeStyle = 'rgba(70,45,25,.12)'; c.lineWidth = 1.2; for (let k = 0; k < 7; k++) { const y = r * bh + 5 + k * (bh - 10) / 6 + Math.sin(x * .02 + k) * 1.5; c.beginPath(); c.moveTo(x, y); c.bezierCurveTo(x + L * .3, y + 3, x + L * .6, y - 3, x + L, y); c.stroke(); }
      c.fillStyle = 'rgba(50,32,18,.55)'; c.fillRect(x, r * bh, 2, bh); x += L; }
      c.fillStyle = 'rgba(50,32,18,.5)'; c.fillRect(0, r * bh, w, 2); }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(24.6 / 4.8, 15.2 / 4.8); t.anisotropy = 8; return t;
}
function stoneTex() {   // 青石台基：条石
  const t = textTex(512, 128, (c, w, h) => { c.fillStyle = '#8e8a82'; c.fillRect(0, 0, w, h); for (let i = 0; i < 4; i++) { const v = hash(i * 2.7) * 18; c.fillStyle = `rgb(${132 + v},${128 + v},${120 + v})`; c.fillRect(i * 128 + 2, 2, 124, h - 4); } for (let i = 0; i < 400; i++) { c.fillStyle = `rgba(40,38,34,${hash(i) * .12})`; c.fillRect(hash(i * 3.3) * w, hash(i * 7.7) * h, 2, 2); } });
  t.wrapS = THREE.RepeatWrapping; return t;
}
function tileTex() {   // 青瓦：一垄一垄
  const t = textTex(256, 128, (c, w, h) => { c.fillStyle = '#5a5c5c'; c.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 32) { const g = c.createLinearGradient(x, 0, x + 32, 0); g.addColorStop(0, '#3c3e3f'); g.addColorStop(.5, '#7a7c7b'); g.addColorStop(1, '#3c3e3f'); c.fillStyle = g; c.fillRect(x, 0, 32, h); } for (let y = 0; y < h; y += 32) { c.fillStyle = 'rgba(20,20,20,.35)'; c.fillRect(0, y, w, 3); } });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
// 洞窗（框景）：粉墙上挖一个形状的洞 + 一圈深色窗框；四种：方窗（挂竹帘）、圆窗、海棠、八角
function holeTex(shape) {
  return textTex(512, 768, (c, w, h) => {
    paperFill(c, w, h, '#efe8d8', shape.length * 7);
    const path = () => {
      c.beginPath(); const cx = w / 2, cy = h * .5;
      if (shape === 'rect') c.roundRect(w * .1, h * .12, w * .8, h * .76, 26);
      else if (shape === 'circle') c.arc(cx, cy, w * .4, 0, TAU);
      else if (shape === 'oct') { for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + TAU / 16; c.lineTo(cx + Math.cos(a) * w * .42, cy + Math.sin(a) * w * .42 * 1.25); } c.closePath(); }
      else { for (let i = 0; i <= 80; i++) { const a = i / 80 * TAU, r = w * (.34 + .07 * Math.abs(Math.cos(a * 2))); c.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 1.2); } c.closePath(); }   // 海棠
    };
    path(); c.lineWidth = 34; c.strokeStyle = '#3b2d23'; c.stroke(); c.lineWidth = 8; c.strokeStyle = '#6b5240'; c.stroke();
    c.globalCompositeOperation = 'destination-out'; c.fillStyle = '#000'; path(); c.fill(); c.globalCompositeOperation = 'source-over';
  });
}
function blindTex() {   // 竹帘：细横篾 + 两道竖经线；底边透一点
  const t = textTex(256, 256, (c, w, h) => { c.clearRect(0, 0, w, h); for (let y = 0; y < h; y += 5) { const v = hash(y * .37) * 30; c.fillStyle = `rgba(${170 + v},${140 + v},${92 + v * .6},.92)`; c.fillRect(0, y, w, 3.6); } c.fillStyle = 'rgba(90,60,30,.9)'; for (const x of [w * .25, w * .75]) c.fillRect(x - 1.5, 0, 3, h); });
  t.wrapS = THREE.RepeatWrapping; return t;
}
// 立轴山水（右墙挂的一幅大画）
function landscapeTex() {
  return textTex(320, 820, (c, w, h) => {
    c.fillStyle = '#7f9a86'; c.fillRect(0, 0, w, h); c.fillStyle = '#d9cbaa'; c.fillRect(14, 70, w - 28, h - 150);
    const x0 = 26, y0 = 92, W = w - 52, H = h - 194; c.save(); c.translate(x0, y0); paperFill(c, W, H, '#ece2c8', 31);
    for (let l = 0; l < 4; l++) { c.beginPath(); c.moveTo(0, H); const base = H * (.35 + l * .17); for (let x = 0; x <= W; x += 4) c.lineTo(x, base - (Math.sin(x * .03 + l * 2) * .5 + .5) * (70 - l * 8) - hash(Math.floor(x / 8) + l * 40) * 8); c.lineTo(W, H); c.closePath(); c.fillStyle = `rgba(46,43,40,${.18 + l * .14})`; c.fill(); }
    c.fillStyle = 'rgba(46,43,40,.8)'; for (let i = 0; i < 9; i++) c.fillRect(30 + i * 22, H * .82 - hash(i) * 30, 3, 26);
    c.fillStyle = '#2e2b28'; c.font = `italic 600 18px ${SERIF}`; c.fillText('Early Spring', 16, 30); seal(c, W - 30, 40, 26);
    c.restore();
  });
}
// 纸鹤（纸飞机的化身）：菱形身体 + 两片折过的三角翼 + 长颈 + 尖尾 + 低头的小脑袋；机头朝 +z，带顶点色
function craneGeo() {
  const P = [], C = [], tri = (a, b, c, col) => { for (const v of [a, b, c]) P.push(...v); for (let i = 0; i < 3; i++) C.push(...col); };   // 材质是双面的：一面就够
  const W = [.96, .94, .9], D = [.84, .82, .77], k = 1.5;
  const s = v => v.map(x => x * k);
  const bt = s([0, -.07, 0]), bf = s([0, .02, .13]), bb = s([0, .02, -.13]), bl = s([-.055, .025, 0]), br = s([.055, .025, 0]);
  tri(bt, bf, bl, D); tri(bt, bl, bb, D); tri(bt, br, bf, D); tri(bt, bb, br, D);
  for (const sx of [-1, 1]) { const root1 = s([sx * .05, .03, .09]), root2 = s([sx * .05, .03, -.09]), mid = s([sx * .2, .1, -.01]), tip = s([sx * .42, .2, -.06]); tri(root1, root2, mid, W); tri(mid, root2, tip, D); tri(root1, mid, tip, W); }
  tri(s([-.018, .02, .1]), s([.018, .02, .1]), s([0, .25, .3]), W); tri(s([0, .25, .3]), s([0, .2, .38]), s([0, .23, .28]), D);
  tri(s([-.018, .02, -.1]), s([.018, .02, -.1]), s([0, .2, -.32]), W);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.computeVertexNormals();
  return g;
}

// 描边（白描）：背面外扩一圈墨线，线宽按到镜头的距离补偿 = 屏幕上大约恒定的 1.5 像素
function outlineMat(w = .0011, col = '#26221e') {
  return new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { uW: { value: w }, uC: { value: new THREE.Color(col) } },
    vertexShader: `uniform float uW; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vec3 n = normalize(normalMatrix * normal); mv.xyz += n * uW * max(-mv.z, 1.0); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 uC; void main(){ gl_FragColor = vec4(uC, 1.0); }` });
}

// ---------------------------------------------------------------------------------------------
// 环境声：风过竹林 + 远处鸟鸣 + 偶尔一滴水 + 偶尔茶壶水开（全部现场合成）
// ---------------------------------------------------------------------------------------------
function ambience(ac, out) {
  const nodes = [], timers = [], now = ac.currentTime, sr = ac.sampleRate;
  const pink = (() => { const n = sr * 4, b = ac.createBuffer(1, n, sr), d = b.getChannelData(0); let b0 = 0, b1 = 0, b2 = 0; for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; b0 = .997 * b0 + w * .029; b1 = .985 * b1 + w * .032; b2 = .95 * b2 + w * .048; d[i] = (b0 + b1 + b2 + w * .02) * .9; } return b; })();
  // 风：带通噪声 + 很慢的阵风包络
  const src = ac.createBufferSource(); src.buffer = pink; src.loop = true;
  const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 700; bp.Q.value = .6;
  const gust = ac.createGain(); gust.gain.value = .22; src.connect(bp).connect(gust).connect(out); src.start(now); nodes.push(src);
  const lfo = ac.createOscillator(), lg = ac.createGain(); lfo.frequency.value = .06; lg.gain.value = .14; lfo.connect(lg).connect(gust.gain); lfo.start(now); nodes.push(lfo);
  const lfo2 = ac.createOscillator(), lg2 = ac.createGain(); lfo2.frequency.value = .045; lg2.gain.value = 260; lfo2.connect(lg2).connect(bp.frequency); lfo2.start(now); nodes.push(lfo2);
  // 竹叶沙沙：高频噪声跟着阵风起伏
  const src2 = ac.createBufferSource(); src2.buffer = pink; src2.loop = true; src2.playbackRate.value = 1.9;
  const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 3200; const rg = ac.createGain(); rg.gain.value = .05;
  src2.connect(hp).connect(rg).connect(out); src2.start(now); nodes.push(src2); const lg3 = ac.createGain(); lg3.gain.value = .045; lfo.connect(lg3).connect(rg.gain);
  // 远处的回声（给鸟和水滴一点山谷感）
  const dl = ac.createDelay(1.0); dl.delayTime.value = .32; const fb = ac.createGain(); fb.gain.value = .3; const wet = ac.createGain(); wet.gain.value = .35; dl.connect(fb).connect(dl); dl.connect(wet).connect(out);
  const voice = (fn) => { const g = ac.createGain(); g.connect(out); g.connect(dl); fn(g); setTimeout(() => g.disconnect(), 4000); };
  const bird = () => { voice(g => { const t0 = ac.currentTime + .05, n = 2 + Math.floor(Math.random() * 3), f0 = 2600 + Math.random() * 1800;
      for (let i = 0; i < n; i++) { const t = t0 + i * (.12 + Math.random() * .08), o = ac.createOscillator(), e = ac.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(f0 * (1 + Math.random() * .15), t); o.frequency.exponentialRampToValueAtTime(f0 * (1.35 + Math.random() * .3), t + .05); o.frequency.exponentialRampToValueAtTime(f0 * .8, t + .1);
        e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(.035, t + .012); e.gain.exponentialRampToValueAtTime(.0001, t + .11); o.connect(e).connect(g); o.start(t); o.stop(t + .13); } });
    timers.push(setTimeout(bird, 8000 + Math.random() * 17000)); };
  const drip = () => { voice(g => { const t = ac.currentTime + .05, o = ac.createOscillator(), e = ac.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(1300, t); o.frequency.exponentialRampToValueAtTime(420, t + .09); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(.05, t + .004); e.gain.exponentialRampToValueAtTime(.0001, t + .16); o.connect(e).connect(g); o.start(t); o.stop(t + .2); });
    timers.push(setTimeout(drip, 14000 + Math.random() * 26000)); };
  const kettle = () => { voice(g => { const t = ac.currentTime + .05, s = ac.createBufferSource(); s.buffer = pink; const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 380; const e = ac.createGain(); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(.18, t + .8); e.gain.linearRampToValueAtTime(.12, t + 2.4); e.gain.linearRampToValueAtTime(0, t + 3.4);
      const am = ac.createOscillator(), ag = ac.createGain(); am.frequency.value = 9 + Math.random() * 5; ag.gain.value = .5; am.connect(ag).connect(e.gain); am.start(t); am.stop(t + 3.5);
      s.connect(f).connect(e).connect(g); s.start(t); s.stop(t + 3.5);
      const s2 = ac.createBufferSource(); s2.buffer = pink; const h = ac.createBiquadFilter(); h.type = 'bandpass'; h.frequency.value = 5200; h.Q.value = 2; const e2 = ac.createGain(); e2.gain.setValueAtTime(0, t); e2.gain.linearRampToValueAtTime(.025, t + 1.6); e2.gain.linearRampToValueAtTime(0, t + 3.4); s2.connect(h).connect(e2).connect(g); s2.start(t); s2.stop(t + 3.5); });
    timers.push(setTimeout(kettle, 40000 + Math.random() * 50000)); };
  timers.push(setTimeout(bird, 3000), setTimeout(drip, 9000), setTimeout(kettle, 22000));
  return { stop() { timers.forEach(clearTimeout); for (const n of nodes) try { n.stop(); } catch { } try { dl.disconnect(); wet.disconnect(); } catch { } } };
}

// 朱文方印（护照）
function drawSeal(c, S) {
  c.save(); c.clearRect(0, 0, S, S); c.translate(S / 2, S / 2); c.rotate(-.07); c.translate(-S / 2, -S / 2);
  const ink = INK.cinnabar, m = S * .1, w = S - 2 * m; c.strokeStyle = c.fillStyle = ink; c.lineJoin = 'round';
  c.lineWidth = S * .05; c.beginPath(); c.roundRect(m, m, w, w, S * .04); c.stroke(); c.lineWidth = S * .014; c.strokeRect(m + S * .05, m + S * .05, w - S * .1, w - S * .1);
  c.lineWidth = S * .035; c.beginPath(); c.moveTo(m + w * .18, m + w * .42); c.lineTo(m + w * .36, m + w * .2); c.lineTo(m + w * .48, m + w * .34); c.lineTo(m + w * .62, m + w * .14); c.lineTo(m + w * .82, m + w * .42); c.stroke();
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `700 ${S * .17}px ${SERIF}`; c.fillText('INK', S / 2, m + w * .58); c.font = `700 ${S * .12}px ${SERIF}`; c.fillText('STUDIO', S / 2, m + w * .76);
  c.font = `600 ${S * .05}px ${SERIF}`; c.fillText('MOUNTAIN · STUDY', S / 2, m + w * .9);
  c.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 300; i++) { const x = hash(i * 1.7 + S) * S, y = hash(i * 3.1 + 7) * S, r = .4 + hash(i * 5.3) * S * .009; c.globalAlpha = .3 + hash(i * 9.1) * .6; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }
  c.restore(); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
}

// 手上的小道具（书 → 线装书、茶杯 → 黑釉茶盏、报纸 → 手卷、画纸 → 宣纸小画）
const PROPS = { id: 'ink', make: (T) => {
  const m = (c, o = {}) => new T.MeshStandardMaterial({ color: c, roughness: .85, ...o });
  const tex = (w, h, f) => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; f(cv.getContext('2d'), w, h); const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; return t; };
  const page = tex(128, 96, (c, w, h) => { paperFill(c, w, h, '#f1e9d6', 2); c.fillStyle = '#2e2b28'; for (let x = 12; x < w - 8; x += 12) for (let y = 10; y < h - 10; y += 9) if (hash(x * 3 + y) > .2) c.fillRect(x, y, 6, 5); c.fillStyle = 'rgba(46,43,40,.6)'; c.fillRect(w / 2 - 1, 0, 2, h); });
  const book = new T.Group(); const cov = new T.Mesh(new T.BoxGeometry(1.2, .86, .05), m('#2f3a40')); book.add(cov); const pg = new T.Mesh(new T.PlaneGeometry(1.1, .78), new T.MeshStandardMaterial({ map: page, roughness: .95 })); pg.position.z = .03; book.add(pg); for (const y of [-.25, 0, .25]) { const st = new T.Mesh(new T.BoxGeometry(.03, .02, .06), m('#d9cbaa')); st.position.set(-.58, y, 0); book.add(st); }
  const mug = new T.Group(); const b = new T.Mesh(new T.CylinderGeometry(.2, .1, .16, 14), m('#1f1b18', { roughness: .25 })); mug.add(b); const tt = new T.Mesh(new T.CylinderGeometry(.22, .14, .05, 14), m(INK.cinnabar)); tt.position.y = -.1; mug.add(tt);
  const scr = tex(256, 96, (c, w, h) => { paperFill(c, w, h, '#efe5cc', 5); c.fillStyle = 'rgba(46,43,40,.55)'; c.beginPath(); c.moveTo(0, h); for (let x = 0; x <= w; x += 6) c.lineTo(x, h * .55 - Math.sin(x * .05) * 18 - hash(x) * 6); c.lineTo(w, h); c.fill(); c.fillStyle = '#2e2b28'; c.font = `600 14px ${SERIF}`; c.fillText('The Daily Token', 10, 18); seal(c, w - 18, 18, 18); });
  const paper = new T.Group(); const sp = new T.Mesh(new T.PlaneGeometry(1.6, .6), new T.MeshStandardMaterial({ map: scr, roughness: .95, side: T.DoubleSide })); paper.add(sp); for (const s of [-1, 1]) { const r = new T.Mesh(new T.CylinderGeometry(.035, .035, .66, 8), m('#3b2d23')); r.position.x = s * .8; paper.add(r); }
  const sk = tex(128, 96, (c, w, h) => { paperFill(c, w, h, '#f3ecdb', 9); c.strokeStyle = '#2e2b28'; c.lineWidth = 4; c.lineCap = 'round'; c.beginPath(); c.moveTo(20, 80); c.quadraticCurveTo(50, 30, 70, 20); c.stroke(); c.fillStyle = INK.cinnabar; for (let i = 0; i < 4; i++) { c.beginPath(); c.arc(70 + i * 9, 30 + (i % 2) * 12, 5, 0, TAU); c.fill(); } });
  const sketch = new T.Mesh(new T.PlaneGeometry(.8, .6), new T.MeshStandardMaterial({ map: sk, roughness: .95 })); sketch.position.z = .002; sketch.rotation.z = Math.PI;
  return { book, mug, paper, sketch };
} };

// ---------------------------------------------------------------------------------------------
// 外观
// ---------------------------------------------------------------------------------------------
const LOOK = {
  background: '#ebe4d2', exposure: 1.02, bloom: { strength: .1, radius: .4, threshold: .96 }, fog: { color: '#e6dfcd', near: 34, far: 120 },   // 一点山雾：屋子后面比前面淡一层
  hemi: ['#f2eadb', '#7a6a54', 1.15], key: ['#ffe6c4', 2.3],   // 午后的斜阳：从左边（窗那边）斜进来，影子清楚
  fill: ['#d4dee8', .5, [-2, 9, -16]],
  points: [
    { color: '#eef2f2', intensity: 4.5, distance: 11, pos: [-10.4, 3.0, 2.6] },     // 左边一排洞窗透进来的天光
    { color: '#ff9a4a', intensity: 3.4, distance: 3.2, pos: [-3.77, 1.05, 4.6] },  // 茶炉炭火
    { name: 'council', color: '#ffe2b0', intensity: 2.5, distance: 8, pos: [-8.35, 3.9, -4.6] },   // 左后角：参谋席（原书房那盏）
    { color: '#ffc884', intensity: 4, distance: 6.5, pos: [1.3, 1.45, 4.6] },       // 客厅纸灯笼（罗汉床左后）
    { color: '#ffd9a0', intensity: 1.4, distance: 3, pos: [7.0, 1.2, 7.4] },        // 石座旁的小灯
    { color: '#fff4e0', intensity: 2.4, distance: 9, pos: [-1.1, 3.6, -4.2] },      // 背墙一片暖光（任务板、参谋席）
    { color: '#eef2f2', intensity: 2.6, distance: 5, pos: [11.3, 2.6, -4.9] },      // 右墙圆窗
  ],
};
const NEUTRAL = { background: '#1a1d22', exposure: 1.0, bloom: { strength: 0, radius: .4, threshold: 1 }, fog: null, hemi: ['#ffffff', '#666a70', 1.6], key: ['#ffffff', 1.6], fill: ['#ffffff', .4], points: [] };

const S = {
  id: 'ink', name: 'Ink Studio',
  icon: svg('<path d="M2.5 19l5.5-8.5 3.2 4.2 3.3-6.2 7 10.5z"/><circle cx="17.5" cy="5.5" r="1.6"/>'),
  accent: '#c23a2b', shift: 'INK STUDIO',
  tone: 'light',
  look: STAGE === 'gray' || STAGE === 'dress' ? NEUTRAL : LOOK,
  ui: { cls: 'day', bodyBg: '#ebe4d2', vars: { '--c-bg': 'rgba(244,238,224,.92)', '--c-bg2': 'rgba(250,246,236,.96)', '--c-line': 'rgba(46,43,40,.24)', '--c-line2': 'rgba(194,58,43,.4)', '--c-cyan': '#4f7a5c', '--c-pink': '#c23a2b', '--c-gold': '#9a7a3e', '--c-text': '#2e2b28', '--c-dim': 'rgba(46,43,40,.58)' } },
  orbs: { form: 0, ink: 1, cols: ['#173a46', '#4a1626', '#4a3010'], cols2: ['#5f8a92', '#9a5a68', '#9a7a48'], size: .3, gain: .6, hub: '#2e2b28' },
  mail: { makeGeo: craneGeo, emissive: '#000000', emissiveIntensity: 0, roughness: .92, metalness: 0, trail: [.32, .30, .28] },
  labels: { ink: '#2e2b28', ticker: ['#e9e1cc', '#2e2b28'], glow: .35 },
  // 标签主题：宣纸签条（上下两道裱边）+ 右端朱红小印，宋体墨色字；出错 / 等你拍板时印是满红；进度是一笔墨；出现时像墨迹洇开
  tags: {
    style: 'panel', fam: '"Songti SC","STSong",Baskerville,Georgia,serif', titleFam: '"Songti SC","STSong",Baskerville,Georgia,serif', weight: 500, titleWeight: 700, scale: 1, padX: 9, padY: 5,
    fill: 'tex:xuan', edge: 'rgba(110,92,66,.5)', border: ['rgba(46,43,40,.2)', 1], radius: 1, shadow: ['rgba(40,30,20,.16)', 3, 1],
    ink: '#2e2b28', dim: 'rgba(46,43,40,.66)', titleInk: '#1f1c1a',
    accent: 'seal', seal: '#c23a2b', motion: 'ink', brush: true,
    states: { name: '#2e2b28', work: '#2e2b28', done: '#4f7a5c', error: '#c23a2b', call: '#c23a2b', gold: '#9a7a3e', mail: '#2e2b28', scene: '#c23a2b', thought: '#2e2b28', chat: '#2e2b28' },
    errInk: '#b0301f', errBorder: 'rgba(194,58,43,.7)', track: 'rgba(46,43,40,.1)', lead: 'rgba(46,43,40,.42)', leadDash: [2, 3],
    kinds: { chat: { radius: 10, edge: null }, thought: { radius: 9, edge: null } },
    sym: { line: '#2e2b28', z: '#f4eedf', note: '#f4eedf', spark: '#c23a2b', bang: '#c23a2b', sweat: '#bcd2dc', fam: '"Songti SC",serif' },
    badge: { fam: '"Songti SC","STSong",serif', px: 30, bg: 'rgba(245,239,224,.94)', ink: '#2e2b28', line: 'rgba(46,43,40,.3)', r: 2 },
  },
  stamp: { label: 'INK STUDIO', draw: drawSeal },
  // 屏幕主题：裱好的书画（宣纸心 + 青绫边 + 木轴；墨字、朱红 / 竹青标题）；不发光、不漂、没有投影光柱和漂浮小图标
  screen: {
    frame: 'scroll', bob: 0, beams: false, chips: false,
    font: { round: SERIF, sans: SERIF, cond: '"Baskerville","Didot",Georgia,serif', mono: 'Menlo,Monaco,monospace' },
    C: { cyan: '#2f5a50', white: '#26221e', blue: '#2e4a66', pink: '#a83a3a', violet: '#4a4060', orange: '#b0502a', yellow: '#9a6a1a', green: '#3f6a48', red: '#c23a2b' },
    MC: { cyan: '#2f5a50', white: '#26221e', blue: '#2e4a66', pink: '#a83a3a', violet: '#4a4060', orange: '#b0502a', yellow: '#9a6a1a', green: '#3f6a48', red: '#c23a2b', dim: 'rgba(46,43,40,.6)' },
    pipe: { bg: ['#262321', '#1a1816'], grid: 'rgba(239,232,216,.05)', title: '#efe8d8', box: 'rgba(239,232,216,.07)', rail: '#8c8780', card: '#efe8d8' },   // 任务板 = 一方拓片（黑底白字）
  },
  props: PROPS,
  keycaps: '#8fb39a',            // 键盘统一墨玉色
  keys: 'typewriter',           // 按键音：老式打字机（打完一行「叮」，keysound.js）
  float: null,
  ambience,
  async build(ctx) { return buildInk(ctx); },
};
export default S;

// ---------------------------------------------------------------------------------------------
// 搭建
// ---------------------------------------------------------------------------------------------
async function buildInk(ctx) {
  const { root, step } = ctx;
  const own = [];
  const SH = new THREE.Group(), FU = new THREE.Group(); root.add(SH, FU);   // SH：墙 / 地（不描边）；FU：家具、木构（合批后描一圈墨线）
  // 粗糙度 / 金属度归成三档 × 两档：合批按这两个值分桶，档少 = 网格少 = draw call 少（描边也跟着少）
  const qz = o => { if (o.map || o.emissive || o.transparent || o.side) return o; const r = o.rough ?? .6; return { ...o, rough: r < .45 ? .35 : r < .8 ? .65 : .92, metal: (o.metal ?? 0) > .25 ? .5 : 0 }; };
  const MC = new Map(), M = (col, o = {}) => { o = qz(o); const k = col + JSON.stringify(o); if (!MC.has(k)) MC.set(k, std(col, o)); return MC.get(k); };
  const put = (m, x, y, z, p = FU) => { m.position.set(x, y, z); p.add(m); return m; };
  // 家具全用直角方块（12 个三角形；圆角方块要 108 个）：宋式家具本来就是硬朗的直线，轮廓交给描边
  const sbox = (w, h, d, mat) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); o.castShadow = o.receiveShadow = true; return o; };
  const box = (w, h, d, r, mat, x, y, z, p = FU) => put((p === SH ? rbox : sbox)(w, h, d, ...(p === SH ? [r] : []), typeof mat === 'string' ? M(mat) : mat), x, y, z, p);
  const cyl = (rt, rb, h, mat, x, y, z, seg = 16, p = FU) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), typeof mat === 'string' ? M(mat) : mat); m.castShadow = m.receiveShadow = true; return put(m, x, y, z, p); };
  const basic = c => new THREE.MeshBasicMaterial({ color: c });
  const W = ctx.rightWall;
  const nc = m => { m.castShadow = false; return m; };
  const wd = M(INK.wood, { rough: .55 });

  // —— 家具和道具：书院自己的整套，位置沿用 STATIONS，见 ink-furniture.js ——
  const OF = await buildInkFurniture(root, FU, { M, box, cyl, put, basic, step });

  // ===== 地板 + 青石台基 =====
  const floor = rbox(24.6, .4, 15.2, .05, M('#ffffff', { map: floorTex(), rough: .7 })); put(floor, 0, -.2, .3, SH); floor.castShadow = false;
  { const st = stoneTex(); st.repeat.set(12, 1); const sm = M('#ffffff', { map: st, rough: .9 }); nc(box(25.0, .55, .5, .04, sm, 0, -.47, 8.0, SH)); const st2 = stoneTex(); st2.repeat.set(8, 1); const sm2 = M('#ffffff', { map: st2, rough: .9 }); for (const s of [-1, 1]) { const m = nc(box(.5, .55, 15.6, .04, sm2, s * 12.5, -.47, .3, SH)); } nc(box(25.6, .14, 16.2, .03, '#7a766e', 0, -.8, .3, SH)); }
  await step();

  // ===== 墙：格扇 / 粉墙板拼出来（每块 2.0 宽；下排 4.2 高的格扇 + 上排横披）=====
  const atlas = wallAtlas(), wallM = M('#ffffff', { map: atlas, rough: .95 });
  const panel = (w, h, d, k, x, y, z) => { const m = rbox(w, h, d, .01, wallM); put(m, x, y, z, SH); m.castShadow = false; const uv = m.geometry.attributes.uv, col = k % 4, row = 1 - Math.floor(k / 4); for (let i = 0; i < uv.count; i++) uv.setXY(i, (col + uv.getX(i)) / 4, (row + uv.getY(i)) / 2); return m; };
  nc(box(24.6, 5.4, .2, .02, '#d8d0bc', 0, 2.7, -7.32, SH));
  const BACK = [1, 3, 2, 0, 4, 6, 4, 0, 6, 0, 6, 5];   // 背墙 12 块：老板室格扇；任务板 / 书目 / 罗盘后面是粉墙（竹影）
  for (let i = 0; i < 12; i++) { const x = -11.0 + i * 2.0; panel(1.98, 4.2, .1, BACK[i], x, 2.1, -7.17); panel(1.98, .86, .1, 7, x, 4.68, -7.17); }
  nc(box(.2, 5.4, 15.2, .02, '#d8d0bc', -12.32, 2.7, .3, SH));
  for (const [z, k] of [[-6.0, 2], [-4.0, 3], [-2.6, 1]]) { panel(.1, 4.2, z === -2.6 ? .8 : 1.98, k, -12.17, 2.1, z === -2.6 ? -2.0 : z); panel(.1, .86, z === -2.6 ? .8 : 1.98, 7, -12.17, 4.68, z === -2.6 ? -2.0 : z); }
  if (W) {
    nc(box(.2, 5.4, 15.2, .02, '#d8d0bc', 12.32, 2.7, .3, SH));
    for (const [z, k] of [[-6.6, 1], [-2.9, 3], [-.9, 6], [1.1, 0], [3.1, 2], [5.1, -1], [7.0, 5]]) { const w = z === -6.6 ? .8 : z === 7.0 ? 1.6 : 1.98; if (k >= 0) panel(.1, 4.2, w, k, 12.17, 2.1, z); panel(.1, .86, w, 7, 12.17, 4.68, z); }
  }
  await step();

  // ===== 木构：柱 + 额枋 + 斗 + 屋檐剖面（青瓦 + 瓦当），描墨线 =====
  const post = (x, z) => box(.22, 5.5, .22, .03, wd, x, 2.75, z);
  for (const x of [-12.1, -6.2, 3.6, 8.15, 12.1]) if (x < 12 || W) post(x, -7.08);
  for (const z of [-2.5, -1.85, 7.35]) post(-12.08, z);
  if (W) for (const z of [-6.05, -3.75, 0.1, 4.1, 7.35]) post(12.08, z);
  const tiles = tileTex();
  const eave = (len, x, z, along) => {   // along 'x' = 背墙（往 -z 外斜）；'zl' / 'zr' = 左 / 右墙
    const o = along === 'x' ? V(0, 0, -1) : along === 'zl' ? V(-1, 0, 0) : V(1, 0, 0);
    if (along === 'x') { box(len, .28, .3, .03, wd, x, 5.45, z); } else { box(.3, .28, len, .03, wd, x, 5.45, z); }
    const n = Math.floor(len / .62);
    for (let i = 0; i < n; i++) { const t = -len / 2 + (i + .5) * len / n; if (along === 'x') box(.16, .12, .2, .02, wd, x + t, 5.65, z, FU); else box(.2, .12, .16, .02, wd, x, 5.65, z + t, FU); }
    const tt = tiles.clone(); tt.needsUpdate = true; tt.repeat.set(len / 1.0, 1); own.push(tt);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(along === 'x' ? len + .6 : 1.3, .1, along === 'x' ? 1.3 : len + .6), M('#ffffff', { map: tt, rough: .85 }));
    roof.position.set(x + o.x * .5, 5.78, z + o.z * .5); if (along === 'x') roof.rotation.x = .28; else roof.rotation.z = along === 'zl' ? -.28 : .28; roof.castShadow = false; roof.receiveShadow = true; FU.add(roof);
    const dg = new THREE.CylinderGeometry(.075, .075, .06, 7), dm = M('#4a4c4c', { rough: .8 }), m = Math.floor(len / .32);
    for (let i = 0; i < m; i++) { const t = -len / 2 + (i + .5) * len / m, c = new THREE.Mesh(dg, dm); if (along === 'x') { c.rotation.x = Math.PI / 2; c.position.set(x + t, 5.9, z + .22); } else { c.rotation.z = Math.PI / 2; c.position.set(x - o.x * .22, 5.9, z + t); } FU.add(c); }
  };
  eave(24.8, 0, -7.12, 'x'); eave(15.5, -12.12, .3, 'zl'); if (W) eave(15.5, 12.12, .3, 'zr');
  await step();

  // ===== 左墙：一排洞窗（框景）+ 竹帘 =====
  const SKYU = skyUniforms();
  const viewM = viewMaterial(SKYU);
  const z0 = -1.75, z1 = 7.1, L = z1 - z0, nb = 4, bw = L / nb, y0 = .0, y1 = 4.25, Hh = y1 - y0, yc = (y0 + y1) / 2;
  const SHAPES = ['rect', 'circle', 'begonia', 'rect'];
  const bl = blindTex();
  for (let i = 0; i < nb; i++) {
    const zc = z0 + bw * (i + .5);
    const gl = new THREE.Mesh(new THREE.PlaneGeometry(bw, Hh), viewM); gl.rotation.y = Math.PI / 2; gl.position.set(-12.2, yc, zc); gl.userData.keep = true; SH.add(gl);
    const ht = holeTex(SHAPES[i]); const hm = new THREE.Mesh(new THREE.PlaneGeometry(bw, Hh), new THREE.MeshStandardMaterial({ map: ht, alphaTest: .5, roughness: .95 })); hm.rotation.y = Math.PI / 2; hm.position.set(-12.12, yc, zc); hm.receiveShadow = true; SH.add(hm);
    panel(.1, .86, bw, 7, -12.17, 4.68, zc);
    if (SHAPES[i] === 'rect') {   // 半卷的竹帘：帘子 + 卷起来的那一截 + 两根系绳
      const bt = bl.clone(); bt.needsUpdate = true; bt.repeat.set(1, 3); own.push(bt);
      const bh = Hh * .76 * .42, top = yc + Hh * .38, bm = new THREE.Mesh(new THREE.PlaneGeometry(bw * .8 + .1, bh), new THREE.MeshStandardMaterial({ map: bt, transparent: true, alphaTest: .3, roughness: .9, side: THREE.DoubleSide }));
      bm.rotation.y = Math.PI / 2; bm.position.set(-12.0, top - bh / 2, zc); bm.userData.keep = true; SH.add(bm);
      const roll = cyl(.06, .06, bw * .8 + .12, M('#a88a5c', { rough: .9 }), -11.98, top - bh, zc, 10); roll.rotation.x = Math.PI / 2;
      for (const s of [-1, 1]) box(.012, bh + .1, .012, .003, M('#7a3a2a'), -11.94, top - bh / 2, zc + s * bw * .28);
    }
  }
  for (let i = 1; i < nb; i++) box(.2, 4.3, .16, .03, wd, -12.06, 2.15, z0 + bw * i);
  // 斜阳从洞窗里照进来：地上一块窗形的光斑（形状跟着窗洞走）+ 几缕光柱（面向镜头的带子，着色器里算朝向，一次 draw call）
  const patchCell = (c, w, h, sh) => { c.clearRect(0, 0, w, h); c.filter = 'blur(10px)'; c.fillStyle = '#fff'; c.beginPath(); const cx = w / 2, cy = h / 2;
    if (sh === 'circle') c.arc(cx, cy, w * .36, 0, TAU); else if (sh === 'begonia') { for (let k = 0; k <= 60; k++) { const a = k / 60 * TAU, r = w * (.3 + .06 * Math.abs(Math.cos(a * 2))); c.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 1.2); } } else c.roundRect(w * .14, h * .3, w * .72, h * .52, 20);
    c.fill(); c.filter = 'none'; c.globalCompositeOperation = 'destination-out'; c.fillStyle = '#000'; if (sh === 'rect') for (let y = h * .3; y < h * .5; y += 9) c.fillRect(0, y, w, 4); };
  const patchAtlas = textTex(1024, 384, (c0) => SHAPES.forEach((sh, k) => { c0.save(); c0.translate(k * 256, 0); c0.beginPath(); c0.rect(0, 0, 256, 384); c0.clip(); patchCell(c0, 256, 384, sh); c0.restore(); }));
  const sunM = new THREE.MeshBasicMaterial({ map: patchAtlas, color: '#fff2d8', transparent: true, opacity: .26, depthWrite: false });   // 四块光斑一张图集、一个网格
  { const pp = [], pu = [], pi = []; for (let i = 0; i < nb; i++) { const zc = z0 + bw * (i + .5) + .35, hw = bw * .95 / 2, hl = Hh * .8 * 1.15 / 2, b = pp.length / 3;
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { pp.push(-10.15 + sx * hl, .016, zc + sz * hw); pu.push((i + (sz < 0 ? 0 : 1)) / 4, sx < 0 ? 1 : 0); }
      pi.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pp, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(pu, 2)); g.setIndex(pi);
    const m = new THREE.Mesh(g, sunM); m.renderOrder = 2; m.frustumCulled = false; root.add(m); }
  const RAYS = []; for (let i = 0; i < nb; i++) { const zc = z0 + bw * (i + .5); for (let k = 0; k < 3; k++) RAYS.push([V(-12.05, 3.2 - k * .45, zc - .5 + k * .5), V(-9.6 - k * .3, .02, zc + .2 + k * .3), .32 + k * .1, hash(i * 3 + k)]); }
  const rp = [], ra = [], ri = [];
  RAYS.forEach(([A, B, w, ph], j) => { for (const [t, s] of [[0, -1], [0, 1], [1, -1], [1, 1]]) { rp.push(...A.toArray(), ...B.toArray()); ra.push(t, s, w, ph); } const b = j * 4; ri.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); });
  const rg = new THREE.BufferGeometry(); const P6 = new Float32Array(rp.length / 6 * 3), Q6 = new Float32Array(rp.length / 6 * 3); for (let k = 0; k < rp.length / 6; k++) { P6.set(rp.slice(k * 6, k * 6 + 3), k * 3); Q6.set(rp.slice(k * 6 + 3, k * 6 + 6), k * 3); }
  rg.setAttribute('position', new THREE.BufferAttribute(P6, 3)); rg.setAttribute('aB', new THREE.BufferAttribute(Q6, 3)); rg.setAttribute('aP', new THREE.Float32BufferAttribute(ra, 4)); rg.setIndex(ri);
  const rayM = new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 } }, transparent: true, depthWrite: false,
    vertexShader: `uniform float uTime; attribute vec3 aB; attribute vec4 aP; varying vec2 vQ; varying float vF; void main(){ vec3 P = mix(position, aB, aP.x), ax = normalize(aB - position), vd = normalize(P - cameraPosition), sd = normalize(cross(ax, vd)); P += sd * aP.y * aP.z * (0.7 + 0.6 * aP.x); vQ = vec2(aP.x, aP.y); vF = 0.75 + 0.25 * sin(uTime * 0.4 + aP.w * 20.0); gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.0); }`,
    fragmentShader: `varying vec2 vQ; varying float vF; void main(){ float a = (1.0 - abs(vQ.y)) * smoothstep(0.0, 0.15, vQ.x) * (1.0 - smoothstep(0.55, 1.0, vQ.x)); gl_FragColor = vec4(pow(vec3(1.0, 0.95, 0.84), vec3(2.2)), a * a * 0.13 * vF); }` });
  const rays = new THREE.Mesh(rg, rayM); rays.frustumCulled = false; rays.renderOrder = 6; root.add(rays);
  box(.24, .14, L, .03, wd, -12.04, 4.27, (z0 + z1) / 2); box(.24, .1, L, .03, wd, -12.04, .05, (z0 + z1) / 2);
  await step();

  // ===== 右墙：圆窗（月窗）+ 一枝墨梅；立轴山水；一扇冰裂纹小漏窗 =====
  if (W) {
    const MZ = -4.9, MY = 2.45, MR = 1.15;
    const gl = new THREE.Mesh(new THREE.CircleGeometry(MR, 48), viewM); gl.rotation.y = -Math.PI / 2; gl.position.set(12.21, MY, MZ); gl.userData.keep = true; SH.add(gl);
    const wall = textTex(512, 1024, (c, w, h) => { paperFill(c, w, h, '#efe8d8', 41); c.globalCompositeOperation = 'destination-out'; c.fillStyle = '#000'; c.beginPath(); c.arc(w / 2, h * (1 - MY / 4.2) , w / 2 * MR / 1.15 * .98, 0, TAU); c.fill(); c.globalCompositeOperation = 'source-over'; });
    const wm = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 4.2), new THREE.MeshStandardMaterial({ map: wall, alphaTest: .5, roughness: .95 })); wm.rotation.y = -Math.PI / 2; wm.position.set(12.13, 2.1, MZ); wm.receiveShadow = true; SH.add(wm);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(MR + .02, .1, 10, 56), M('#5c5a55', { rough: .85 })); ring.rotation.y = Math.PI / 2; ring.position.set(12.1, MY, MZ); ring.castShadow = true; FU.add(ring);
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(MR + .16, .035, 6, 56), wd); ring2.rotation.y = Math.PI / 2; ring2.position.set(12.08, MY, MZ); FU.add(ring2);
    panel(.1, .86, 2.3, 7, 12.17, 4.68, MZ);
    // 墨梅：几根弯的老枝 + 朱红小花
    const br = M('#2a2420', { rough: .8 });
    const branch = (pts, r) => { const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => V(...p))), 12, r, 5), br); m.castShadow = true; FU.add(m); };
    branch([[11.95, 1.2, -6.1], [11.8, 1.9, -5.6], [11.75, 2.5, -5.2], [11.7, 2.95, -4.5], [11.72, 3.2, -3.9]], .035);
    branch([[11.75, 2.5, -5.2], [11.62, 2.8, -5.5], [11.55, 3.25, -5.4]], .018); branch([[11.7, 2.95, -4.5], [11.6, 2.75, -4.1], [11.55, 2.6, -3.85]], .015);
    const bm = M(INK.cinnabar, { rough: .7 }), bg = new THREE.SphereGeometry(.045, 6, 5);
    for (const p of [[11.8, 1.95, -5.55], [11.62, 2.8, -5.48], [11.56, 3.22, -5.38], [11.7, 2.98, -4.45], [11.6, 2.74, -4.08], [11.55, 2.6, -3.88], [11.72, 3.18, -3.95], [11.74, 2.52, -5.15], [11.66, 3.05, -5.42]]) { const f = new THREE.Mesh(bg, bm); f.position.set(...p); f.scale.set(1, .8, 1); FU.add(f); }
    box(.3, .5, .3, .04, M('#6a6660', { rough: .8 }), 11.95, .25, -6.1);   // 梅桩的石座
    // 立轴山水
    const sc = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 2.7), new THREE.MeshStandardMaterial({ map: landscapeTex(), roughness: .95 })); sc.rotation.y = -Math.PI / 2; sc.position.set(12.1, 2.55, 2.1); sc.receiveShadow = true; FU.add(sc);
    for (const y of [1.2, 3.9]) { const r = cyl(.035, .035, 1.2, wd, 12.08, y, 2.1, 8); r.rotation.x = Math.PI / 2; } tube_(FU, [V(12.08, 3.9, 1.6), V(12.1, 4.25, 2.1), V(12.08, 3.9, 2.6)], .006, M('#6a5a48'));
    // 冰裂纹小漏窗
    { const t = textTex(256, 256, (c, w, h) => { c.clearRect(0, 0, w, h); c.strokeStyle = '#3b2d23'; c.lineWidth = 18; c.strokeRect(9, 9, w - 18, h - 18); c.lineWidth = 5; const P = []; for (let i = 0; i < 16; i++) P.push([18 + hash(i * 2.3) * (w - 36), 18 + hash(i * 4.9) * (h - 36)]); for (let i = 0; i < P.length; i++) { const d = P.map((q, j) => [Math.hypot(q[0] - P[i][0], q[1] - P[i][1]), j]).sort((a, b) => a[0] - b[0]); for (let n = 1; n <= 3; n++) { c.beginPath(); c.moveTo(...P[i]); c.lineTo(...P[d[n][1]]); c.stroke(); } } });
      const g2 = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), viewM); g2.rotation.y = -Math.PI / 2; g2.position.set(12.21, 2.6, 5.1); g2.userData.keep = true; SH.add(g2);
      const lw = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), new THREE.MeshStandardMaterial({ map: t, alphaTest: .5, roughness: .7 })); lw.rotation.y = -Math.PI / 2; lw.position.set(12.1, 2.6, 5.1); FU.add(lw);
      const hole = textTex(256, 512, (c, w, h) => { paperFill(c, w, h, '#ece5d4', 5); c.globalCompositeOperation = 'destination-out'; c.fillStyle = '#000'; c.fillRect(w / 2 - 1.1 / 2 / 1.98 * w, h * (1 - 2.6 / 4.2) - 1.1 / 4.2 / 2 * h, 1.1 / 1.98 * w, 1.1 / 4.2 * h); });
      const hw = new THREE.Mesh(new THREE.PlaneGeometry(1.98, 4.2), new THREE.MeshStandardMaterial({ map: hole, alphaTest: .5, roughness: .95 })); hw.rotation.y = -Math.PI / 2; hw.position.set(12.11, 2.1, 5.1); hw.receiveShadow = true; SH.add(hw); }
  }
  await step();

  // ===== 枯山水沙盘（走道正中，嵌在地板里）：木框 + 砂（着色器）+ 三块石头 + 苔 + 一串飞石 =====
  const SC = V(.0, 0, 3.25);
  const sandM = sandMaterial();
  const sand = new THREE.Mesh(new THREE.PlaneGeometry(SAND_W, SAND_D), sandM); sand.rotation.x = -Math.PI / 2; sand.position.set(SC.x, .012, SC.z); sand.userData.keep = true; sand.receiveShadow = false; SH.add(sand);
  for (const s of [-1, 1]) { nc(box(SAND_W + .16, .035, .08, .01, wd, SC.x, .018, SC.z + s * (SAND_D / 2 + .04))); nc(box(.08, .035, SAND_D, .01, wd, SC.x + s * (SAND_W / 2 + .04), .018, SC.z)); }
  { const rockM = M('#5c5954', { rough: .85 }), moss = M('#5f7a52', { rough: 1 });
    ROCKS.forEach(([x, z, r], i) => { const g = new THREE.DodecahedronGeometry(r, 0); const p = g.attributes.position; for (let k = 0; k < p.count; k++) p.setY(k, p.getY(k) * (.55 + .4 * hash(i)) + (hash(k + i * 9) - .5) * r * .2); g.computeVertexNormals(); const m = new THREE.Mesh(g, rockM); m.position.set(SC.x + x, r * .32, SC.z + z); m.rotation.y = hash(i * 3) * 6; m.castShadow = m.receiveShadow = true; FU.add(m);
      const mo = new THREE.Mesh(new THREE.CircleGeometry(r * 1.25, 14), moss); mo.rotation.x = -Math.PI / 2; mo.position.set(SC.x + x, .016, SC.z + z); mo.receiveShadow = true; SH.add(mo); });
    const fs = M('#7e7a72', { rough: .9 }); for (let i = 0; i < 7; i++) { const x = SC.x - 1.65 + i * .55, s = cyl(.17 + hash(i) * .04, .19, .03, fs, x, .02, SC.z + (hash(i * 7) - .5) * .08, 9, SH); s.scale.z = .8; s.rotation.y = hash(i) * 3; s.castShadow = false; } }
  label_(OF, 'DRY GARDEN · STEP ON THE STONES', SC.x + 1.0, .02, SC.z + SAND_D / 2 + .32, 1.7, .22);
  await step();

  // ===== 竹丛（三处：屋外左边两丛 + 右前角 + 右后角）：竹竿合批，竹叶实例化 + 顶点着色器里随风摇 =====
  const CLUMPS = [[-14.2, 1.3, 7, 6.6], [-14.0, 5.6, 6, 6.0], [11.35, 7.15, 5, 3.6], [11.4, -6.45, 4, 3.4]].filter(c => W || c[0] < 0);
  const culmM = M('#5d7a5a', { rough: .6 }), nodeM = M('#3f5a40', { rough: .6 });
  const LEAVES = [];
  CLUMPS.forEach(([cx, cz, n, hgt], ci) => { for (let k = 0; k < n; k++) { const a = hash(ci * 11 + k) * TAU, rr = .12 + hash(k * 3.1 + ci) * .45, x = cx + Math.cos(a) * rr, z = cz + Math.sin(a) * rr, h = hgt * (.75 + hash(k * 5.3 + ci) * .3), lean = (hash(k * 7.7) - .5) * .12;
      const c = cyl(.03, .04, h, culmM, x, h / 2, z, 7); c.rotation.z = lean; c.castShadow = true;
      for (let y = .5; y < h - .2; y += .42) { const nn = cyl(.045, .045, .03, nodeM, x, y, z, 5); nn.position.x = x - lean * (y - h / 2); }
      for (let j = 0; j < 26; j++) { const y = h * (.45 + .55 * hash(j * 1.3 + k * 7 + ci)), ang = hash(j * 2.9 + k) * TAU, out = .12 + hash(j * 4.4) * .5; LEAVES.push([x - lean * (y - h / 2) + Math.cos(ang) * out, y, z + Math.sin(ang) * out, ang, hash(j * 6.1 + k)]); } } });
  const leafG = (() => { const g = new THREE.BufferGeometry(); const p = [0, 0, 0, .05, .012, .13, 0, 0, .32, -.05, .012, .13]; g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals(); return g; })();
  const leafM = new THREE.MeshLambertMaterial({ color: '#56744f', side: THREE.DoubleSide });
  const WIND = { value: 0 };
  leafM.onBeforeCompile = sh => { sh.uniforms.uWind = WIND; sh.vertexShader = 'uniform float uWind;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    vec3 ip = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]); float sw = sin(uWind * 1.3 + ip.x * 1.7 + ip.z * 1.1) * 0.5 + sin(uWind * 2.7 + ip.y * 3.0) * 0.25;
    transformed.x += sw * 0.09 * position.z * 3.0; transformed.y += sw * 0.05 * position.z * 3.0;`); };
  leafM.customProgramCacheKey = () => 'inkLeaf';
  const leaves = new THREE.InstancedMesh(leafG, leafM, LEAVES.length); { const o = new THREE.Object3D(); LEAVES.forEach(([x, y, z, a, r], i) => { o.position.set(x, y, z); o.rotation.set(-.5 - r * .6, -a + Math.PI / 2, (r - .5) * .8); o.scale.setScalar(.8 + r * .6); o.updateMatrix(); leaves.setMatrixAt(i, o.matrix); }); }
  leaves.castShadow = false; leaves.receiveShadow = true; root.add(leaves);
  // 竹叶在墙上的影子太贵：不投影。树干（竹竿）投影。
  await step();

  // ===== 盆景（松）：几座高几上的小松 =====
  const bonsai = (x, z, s = 1, standH = .9) => { const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(s); FU.add(g);
    const st = rbox(.42, .04, .42, .01, wd); st.position.y = standH; g.add(st); for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const l = rbox(.035, standH, .035, .005, wd); l.position.set(dx * .17, standH / 2, dz * .17); g.add(l); }
    const pot = rbox(.5, .1, .32, .02, M(INK.celadon, { rough: .35 })); pot.position.y = standH + .07; g.add(pot);
    const trunk = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0, standH + .1, 0), V(.08, standH + .3, 0), V(-.06, standH + .5, .02), V(.12, standH + .68, 0)]), 10, .03, 5), M('#3a2e26', { rough: .9 })); trunk.castShadow = true; g.add(trunk);
    for (const [px, py, pz, r] of [[.14, standH + .7, 0, .16], [-.12, standH + .52, .03, .13], [.2, standH + .45, -.02, .11]]) { const p = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 6), M('#3f5a46', { rough: .95 })); p.scale.set(1.3, .45, 1); p.position.set(px, py, pz); p.castShadow = true; g.add(p); } };
  bonsai(-11.35, -.7, 1, .85); bonsai(-11.25, 3.4, 1.05, .8); if (W) bonsai(11.3, -1.6, .9, .85);
  // 客厅的落地纸灯笼（罗汉床左后）：细木杆 + 一盏发暖光的纸灯
  { cyl(.025, .03, 1.5, wd, 1.3, .75, 4.6, 6); box(.36, .04, .36, .01, wd, 1.3, .02, 4.6); box(.34, .03, .03, .01, wd, 1.42, 1.5, 4.6);
    const lan = new THREE.Mesh(new THREE.CylinderGeometry(.17, .17, .42, 12), new THREE.MeshStandardMaterial({ color: '#f3e3c0', roughness: .9, emissive: '#ffbe70', emissiveIntensity: .9 })); lan.position.set(1.52, 1.18, 4.6); FU.add(lan);
    for (const y of [.97, 1.39]) cyl(.18, .18, .03, wd, 1.52, y, 4.6, 12); box(.01, .1, .01, .002, M('#6a5a48'), 1.52, 1.45, 4.6); }
  await step();

  // ===== 茶炉的烟：一缕白烟往上飘（点精灵，着色器里算位置）=====
  const NS = 64, sp = new Float32Array(NS * 3), sr = new Float32Array(NS); for (let i = 0; i < NS; i++) { sr[i] = i / NS; sp.set([OF.anchors.steam.x, OF.anchors.steam.y, OF.anchors.steam.z], i * 3); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3)); sg.setAttribute('aR', new THREE.BufferAttribute(sr, 1));
  const steam = new THREE.Points(sg, new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 } }, transparent: true, depthWrite: false,
    vertexShader: `uniform float uTime; attribute float aR; varying float vA; void main(){ float u = fract(uTime * 0.16 + aR); vec3 p = position + vec3(0.08 * sin(u * 5.0 + aR * 20.0) + u * 0.15, u * 1.5, 0.06 * cos(u * 4.0 + aR * 9.0)); vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = (90.0 + 380.0 * u) / -mv.z; vA = smoothstep(0.0, 0.12, u) * (1.0 - u) * 0.2; }`,
    fragmentShader: `varying float vA; void main(){ vec2 d = gl_PointCoord - 0.5; float r = length(d); if (r > 0.5) discard; gl_FragColor = vec4(vec3(0.93, 0.91, 0.87), vA * smoothstep(0.5, 0.0, r)); }` }));
  steam.frustumCulled = false; steam.renderOrder = 4; root.add(steam);

  // ===== 屋子脚下的云：一圈祥云托着台基（仙山楼阁的构图），慢慢飘 =====
  const cloudTex = textTex(512, 256, (c, w, h) => { c.clearRect(0, 0, w, h); const B = [[.5, .62, .3], [.3, .66, .2], [.7, .66, .22], [.4, .45, .18], [.6, .42, .2], [.18, .74, .13], [.83, .74, .12]];
    for (const [x, y, r] of B) { const g = c.createRadialGradient(x * w, y * h, 0, x * w, y * h, r * w); g.addColorStop(0, 'rgba(248,245,236,1)'); g.addColorStop(.72, 'rgba(244,240,230,.95)'); g.addColorStop(1, 'rgba(244,240,230,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h); }
    c.globalCompositeOperation = 'source-atop'; const sg = c.createLinearGradient(0, h * .35, 0, h * .9); sg.addColorStop(0, 'rgba(0,0,0,0)'); sg.addColorStop(1, 'rgba(120,110,95,.28)'); c.fillStyle = sg; c.fillRect(0, 0, w, h);
    c.strokeStyle = 'rgba(70,64,56,.28)'; c.lineWidth = 3; for (const [x, y, r] of B.slice(0, 5)) { c.beginPath(); c.arc(x * w, y * h, r * w * .62, Math.PI * 1.1, Math.PI * 1.75); c.stroke(); } });
  // 16 朵云合成一个网格（一张贴图、一次 draw call）：每朵是一块朝镜头大方向的面片，飘动在顶点着色器里做
  const cq = [], cu = [], cph = [], cix = [];
  for (let i = 0; i < 16; i++) { const side = i < 8 ? 0 : i < 12 ? 1 : 2, u = side === 0 ? i / 7 : (i % 4) / 3;
    const p = side === 0 ? V(-13.5 + u * 27 + (hash(i) - .5) * 2, -1.35 - hash(i * 2) * .4, 9.0 + hash(i * 3) * .8) : V((side === 1 ? -1 : 1) * (13.6 + hash(i * 5) * 1.2), -.7 - hash(i * 7) * .4, -5 + u * 13);
    const sc = 4 + hash(i * 11) * 2.6, ax = side === 0 ? V(1, 0, 0) : V(0, 0, side === 1 ? -1 : 1), up = V(0, .87, -.5).normalize(), b = cq.length / 3;
    for (const [sx, sy, uu, vv] of [[-1, -1, 0, 0], [1, -1, 1, 0], [-1, 1, 0, 1], [1, 1, 1, 1]]) { const q = p.clone().addScaledVector(ax, sx * sc / 2).addScaledVector(up, sy * sc / 4); cq.push(q.x, q.y, q.z); cu.push(uu, vv); cph.push(hash(i * 13) * 6); }
    cix.push(b, b + 1, b + 2, b + 2, b + 1, b + 3); }
  const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(cq, 3)); cg.setAttribute('uv', new THREE.Float32BufferAttribute(cu, 2)); cg.setAttribute('aPh', new THREE.Float32BufferAttribute(cph, 1)); cg.setIndex(cix);
  const cloudM = new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 }, map: { value: cloudTex } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `uniform float uTime; attribute float aPh; varying vec2 vUv; void main(){ vUv = uv; vec3 p = position + vec3(sin(uTime * 0.05 + aPh) * 0.6, sin(uTime * 0.08 + aPh * 2.0) * 0.1, 0.0); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
    fragmentShader: `uniform sampler2D map; varying vec2 vUv; void main(){ vec4 c = texture2D(map, vUv); gl_FragColor = vec4(c.rgb, c.a * 0.95); }` });
  const clouds = new THREE.Mesh(cg, cloudM); clouds.frustumCulled = false; clouds.renderOrder = 3; root.add(clouds); const CLOUDS = [];

  // ===== 整幅画面蒙一层旧绢：四角压一点暖褐、细纸纹（全屏一个三角形带，最后画；很便宜）=====
  const silk = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: `varying vec2 vUv; float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main(){ vec2 q = vUv - 0.5; float v = smoothstep(0.35, 0.95, length(q * vec2(1.0, 0.75)) * 1.25);
        float f = h(floor(gl_FragCoord.xy * vec2(0.5, 1.0))) * 0.5 + h(floor(gl_FragCoord.xy / vec2(6.0, 1.5))) * 0.5;
        gl_FragColor = vec4(pow(vec3(0.42, 0.33, 0.22), vec3(2.2)), v * 0.2 + f * 0.035); }` }));
  silk.frustumCulled = false; silk.renderOrder = 999; silk.castShadow = false; root.add(silk);

  // ===== 窗外：天球（宣纸 + 水墨远山 + 流雾 + 飞鸟），画在所有不透明物体之后 =====
  const skyMesh = new THREE.Mesh(new THREE.SphereGeometry(230, 32, 16), skyMaterial(SKYU)); skyMesh.renderOrder = 1; skyMesh.frustumCulled = false; root.add(skyMesh);
  await step();

  // ===== 合批 + 描边 =====
  const stats = { shell: bake(SH), furn: bake(FU) };
  const olM = outlineMat();
  if (STAGE !== 'gray' && Q.get('outline') !== '0') { const lines = []; FU.children[0].children.forEach(m => { if (!m.isMesh || m.isInstancedMesh || m.material.transparent || m.material.alphaTest > 0 || m.material.map) return; const o = new THREE.Mesh(m.geometry, olM); o.matrixAutoUpdate = false; o.matrix.copy(m.matrix); o.castShadow = o.receiveShadow = false; lines.push(o); }); lines.forEach(o => FU.children[0].add(o)); stats.outlines = lines.length; }
  if (STAGE === 'gray') root.traverse(o => { if (!o.material || o === skyMesh) return; for (const m of Array.isArray(o.material) ? o.material : [o.material]) { if (m.map) { own.push(m.map); m.map = null; } if (m.color) m.color.set(m.isMeshBasicMaterial ? '#b8bcc2' : '#a8adb4'); if (m.vertexColors && !m.isShaderMaterial) { m.vertexColors = false; m.needsUpdate = true; } if (m.emissive) m.emissive.set('#000'); if (m.isShaderMaterial && !o.isPoints && m !== olM) o.visible = false; } });
  if (STAGE === 'gray' || STAGE === 'dress' || STAGE === 'light') { skyMesh.visible = false; steam.visible = false; silk.visible = false; rays.visible = false; clouds.visible = false; root.traverse(o => { if (o.material === viewM) o.material = new THREE.MeshBasicMaterial({ color: '#d8d2c4' }); }); }
  { const D = Q.get('dbg') || ''; if (D.includes('nosky')) skyMesh.visible = false; if (D.includes('noleaf')) leaves.visible = false; if (D.includes('noshell')) SH.visible = false; if (D.includes('nofurn')) FU.visible = false; if (D.includes('nosand')) sand.visible = false; if (D.includes('nosilk')) silk.visible = false; }

  // ===== 每帧 =====
  const EJ = []; let clock = 0, pending = [];
  const slipTex = textTex(256, 180, (c, w, h) => { paperFill(c, w, h, '#f2ead8', 13); c.fillStyle = '#2e2b28'; c.font = `600 24px ${SERIF}`; c.fillText('Archived', 18, 40); c.fillStyle = 'rgba(46,43,40,.6)'; for (let i = 0; i < 5; i++) c.fillRect(18, 62 + i * 18, 140 + hash(i) * 70, 3); seal(c, 206, 136, 46); });
  const slipM = new THREE.MeshStandardMaterial({ map: slipTex, roughness: .95, side: THREE.DoubleSide, transparent: true }), slipG = new THREE.PlaneGeometry(1.2, .84);
  const FROM = V(-1.6, 1.6, 6.0), WIN = V(-12.2, 2.4, 2.8);
  function update(t, dt, env = {}) {
    clock = t; SKYU.uTime.value = t; rayM.uniforms.uTime.value = t; sunM.opacity = .24 + .04 * Math.sin(t * .3); sandM.uniforms.uTime.value = t; steam.material.uniforms.uTime.value = t; WIND.value = t;
    cloudM.uniforms.uTime.value = t;
    if (OF.anchors.armillary) { OF.anchors.armillary.rotation.y = t * .25; OF.anchors.armillary.rotation.x = Math.sin(t * .2) * .2; }
    for (const e of pending.splice(0)) EJ.push({ ...e, t0: t });
    for (let i = EJ.length - 1; i >= 0; i--) {   // 归档的卡片：变成一张盖了朱印的纸笺，飘出左边的窗，飞进远山的雾里
      const e = EJ[i], u = t - e.t0;
      if (!e.mesh) { e.mat = slipM.clone(); e.mesh = new THREE.Mesh(slipG, e.mat); e.mesh.castShadow = false; root.add(e.mesh); }
      const k = Math.min(1, u / 4.2), s = k * k * (3 - 2 * k), p = new THREE.Vector3().lerpVectors(FROM, WIN, Math.min(1, s * 1.15)).add(V(0, Math.sin(k * Math.PI) * 1.4, 0));
      if (s > .87) p.add(V(-(s - .87) * 30, (s - .87) * 8, -(s - .87) * 4));
      p.add(V(Math.sin(u * 3.1 + e.k) * .12, Math.sin(u * 4.3) * .08, Math.cos(u * 2.7) * .12));
      e.mesh.position.copy(p); e.mesh.rotation.set(Math.sin(u * 2.2 + e.k) * .7, -1.2 * k + Math.sin(u * 1.7) * .4, Math.sin(u * 3.3) * .5); e.mesh.scale.setScalar(Math.min(1, u * 3) * (1 - .55 * Math.max(0, s - .85) / .15));
      e.mat.opacity = Math.min(1, (5.2 - u) / .8);
      if (u > 5.2) { root.remove(e.mesh); e.mat.dispose(); EJ.splice(i, 1); }
    }
    if (env.rig?.lamp) { /* 红灯笼：main.js 管亮灭 */ }
  }
  function onEvent(name, data) { if (name === 'cardArchived' && EJ.length + pending.length < 6) pending.push({ title: String(data?.title || 'card'), k: hash(clock + EJ.length) * 100 }); }
  function labels(t) { return EJ.filter(e => e.mesh && t - e.t0 < 3.6).map(e => ({ text: `✓ ARCHIVED · ${e.title.length > 22 ? e.title.slice(0, 21) + '…' : e.title}`, p: e.mesh.position.clone().add(V(0, .45, 0)), col: '#c23a2b', a: Math.min(1, (t - e.t0) * 4, (3.6 - (t - e.t0)) * 2) })); }
  function dispose() {
    for (const e of EJ) if (e.mesh) { root.remove(e.mesh); e.mat.dispose(); }
    EJ.length = 0; cloudTex.dispose(); slipM.dispose(); slipG.dispose(); slipTex.dispose(); own.forEach(x => x.dispose()); tiles.dispose(); bl.dispose(); olM.dispose();
  }
  return { dyn: OF.dyn, stations: OF.stations, stats, update, onEvent, labels, dispose, sky: SKYU };

  function label_(OF_, text, x, y, z, w, h) { const m = OF_.labels.add(text, w, h, { wood: true }); m.position.set(x, y, z); m.rotation.x = -Math.PI / 2; FU.add(m); return m; }
}
function tube_(p, pts, r, mat) { const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, r, 4), mat); p.add(m); return m; }
