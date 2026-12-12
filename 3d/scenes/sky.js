// scenes/sky.js — 云端浮岛「Sky Island」：一座维多利亚式玻璃温室被搬到一块浮在云海上的小岛上。美术设定见 scenes/sky-artbible.md。
// 白色铸铁肋 + 玻璃（两侧弧形檐）+ 蜂蜜橡木地板 + 原木 / 藤编 / 陶盆 / 黄铜家具；玻璃外是晴空和慢慢流淌的云海、远处的小浮岛、偶尔掠过的鸟群。
// 家具、道具、屏幕全部换成浮岛版（sky-furniture.js + 下面的屏幕主题）；工位位置沿用 STATIONS（键盘、走位、纸飞机航线都对得上）。
// 自查用：?stage=gray（白模）| dress（布景，中性光）| light（打光，无窗外 / 无动画）| 不写 = 完整版
import * as THREE from 'three';
import { bake, rbox, std, textTex, hash, drawStamp, svg } from './kit.js';
import { buildSkyFurniture } from './sky-furniture.js';

const TAU = Math.PI * 2, V = (x, y, z) => new THREE.Vector3(x, y, z);
const STAGE = new URLSearchParams(location.search).get('stage') || '';
const SUN = V(-.62, .42, -.66).normalize();   // 太阳在左后上方（和主光同一侧）

// ---------------------------------------------------------------------------------------------
// 天空 + 云海：天球着色器。云海是 y = SEA 的一整片「虚拟平面」—— 视线和平面求交（用 cameraPosition，视差正确），只查一张开场烘好的云图
// ---------------------------------------------------------------------------------------------
const SKY_GLSL = `
uniform float uTime; uniform vec3 uSun; uniform sampler2D uCloud;
const float SEA = -8.5;   // 云海顶就在岛底下：岩石底沉进云里
vec3 skyCol(vec3 d){
  float y = d.y;
  vec3 zen = vec3(0.10, 0.36, 0.86), hor = vec3(0.70, 0.84, 1.02);
  vec3 c = mix(hor, zen, pow(clamp(y, 0.0, 1.0), 0.5));
  vec2 hs = normalize(uSun.xz + 1e-4), hd = normalize(d.xz + 1e-4);
  float side = max(dot(hs, hd), 0.0);
  c = mix(c, vec3(1.12, 0.9, 0.72), exp(-max(y, 0.0) * 10.0) * (0.15 + 0.45 * side * side));   // 地平线靠太阳那边一圈桃色
  float s = max(dot(d, uSun), 0.0);
  c += vec3(1.0, 0.78, 0.5) * (pow(s, 8.0) * 0.32 + pow(s, 90.0) * 0.8);
  c += vec3(2.2, 1.9, 1.4) * smoothstep(0.99935, 0.99965, s);
  return c;
}
vec3 haze(vec3 d){ vec2 hs = normalize(uSun.xz + 1e-4), hd = normalize(d.xz + 1e-4); float side = max(dot(hs, hd), 0.0); return mix(vec3(0.70, 0.84, 1.02), vec3(1.12, 0.9, 0.72), 0.15 + 0.45 * side * side); }
vec3 seaCol(vec3 ro, vec3 d){
  float t = (SEA - ro.y) / d.y; vec3 p = ro + d * t;
  vec2 q = p.xz;
  vec4 A = texture2D(uCloud, q * 0.0042 + vec2(uTime * 0.0011, uTime * 0.0003));
  vec4 B = texture2D(uCloud, q * 0.0115 + vec2(uTime * 0.0024, -uTime * 0.0009) + 0.37);
  float dd = A.r * 0.75 + B.r * 0.35 + (A.b - 0.5) * 0.5;
  float lit = mix(A.g, B.g, 0.42);
  vec3 gapC = vec3(0.24, 0.38, 0.76), shC = vec3(0.50, 0.56, 0.86), liC = vec3(1.25, 1.16, 1.0);
  vec3 c = mix(shC, liC, clamp((lit - 0.5) * 2.2 + 0.45 + smoothstep(0.5, 1.0, dd) * 0.3, 0.0, 1.0));
  float cov = smoothstep(0.1, 0.38, dd);
  if (cov < 0.999) {                                                                 // 云缝里透出很远很远下面的地面和海（只在缝里算）
    float tg = (-170.0 - ro.y) / d.y; vec2 g2 = ro.xz + d.xz * tg;
    vec4 G = texture2D(uCloud, g2 * 0.0011 + 0.21);
    float land = smoothstep(0.55, 0.63, G.b + G.r * 0.18);
    vec3 ground = mix(vec3(0.05, 0.22, 0.50), mix(vec3(0.20, 0.38, 0.17), vec3(0.50, 0.44, 0.28), G.r), land);
    c = mix(mix(ground, vec3(0.42, 0.56, 0.86), 0.42), c, cov);
  }
  c += vec3(1.0, 0.8, 0.55) * pow(max(dot(d, uSun) * 0.5 + 0.5, 0.0), 6.0) * 0.18;   // 朝太阳那边的云顶更暖
  float dist = length(p.xz - ro.xz);
  return mix(c, haze(d), smoothstep(150.0, 520.0, dist) * 0.85);
}
vec3 world(vec3 ro, vec3 d){
  if (d.y < -0.004) return seaCol(ro, d);
  vec3 c = skyCol(d);
  return mix(c, haze(d), smoothstep(0.06, -0.004, d.y));
}`;
function skyUniforms() { return { uTime: { value: 0 }, uSun: { value: SUN.clone() }, uCloud: { value: null } }; }
// 云图：1024² 的可平铺噪声（R 云的密度 / G 迎光亮度 / B 大尺度起伏），开场在显卡上烘一次，之后每帧只查表
function bakeClouds(R) {
  const rt = new THREE.WebGLRenderTarget(1024, 1024, { minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, depthBuffer: false });
  rt.texture.wrapS = rt.texture.wrapT = THREE.RepeatWrapping;
  const m = new THREE.ShaderMaterial({ vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: `varying vec2 vUv;
      float hp(vec2 p, float P){ p = mod(p, P); return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vn(vec2 x, float P){ vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(hp(i, P), hp(i + vec2(1, 0), P), f.x), mix(hp(i + vec2(0, 1), P), hp(i + vec2(1, 1), P), f.x), f.y); }
      float fbm(vec2 u, float f0){ float s = 0.0, a = 0.5, f = f0; for (int i = 0; i < 6; i++) { s += a * vn(u * f, f); f *= 2.0; a *= 0.5; } return s; }
      float cum(vec2 u){ return smoothstep(0.34, 0.6, fbm(u, 8.0)); }
      void main(){
        float d = cum(vUv), d2 = cum(vUv + vec2(-0.006, 0.0045));
        float big = fbm(vUv, 2.0);
        gl_FragColor = vec4(d, clamp(0.55 + (d - d2) * 2.2, 0.0, 1.0), smoothstep(0.35, 0.75, big), 1.0); }` });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m), sc = new THREE.Scene(); sc.add(quad); quad.frustumCulled = false;
  const prev = R.getRenderTarget(); R.setRenderTarget(rt); R.render(sc, new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)); R.setRenderTarget(prev);
  quad.geometry.dispose(); m.dispose();
  return rt;
}
function skyMaterial(U) {
  return new THREE.ShaderMaterial({
    uniforms: U, side: THREE.BackSide, depthWrite: false,
    vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: SKY_GLSL + `varying vec3 vW; void main(){ vec3 d = normalize(vW - cameraPosition); gl_FragColor = vec4(world(cameraPosition, d), 1.0); }`,
  });
}

// ---------------------------------------------------------------------------------------------
// 贴图
// ---------------------------------------------------------------------------------------------
function floorTex() {   // 橡木长条地板：每条一种深浅、错缝、木纹、节疤、细缝
  const t = textTex(1024, 1024, (c, w, h) => {
    const n = 22, pw = w / n;
    for (let i = 0; i < n; i++) {
      let y = -hash(i * 3.3) * 400;
      while (y < h) { const L = 260 + hash(i * 7 + y) * 380, v = hash(i * 13.1 + y * .01); c.fillStyle = `hsl(${31 + v * 5},${40 + v * 8}%,${60 + v * 8}%)`; c.fillRect(i * pw, y, pw, L);
        for (let k = 0; k < 6; k++) { c.strokeStyle = `rgba(${hash(k + i) > .5 ? '120,72,30' : '255,236,200'},${.06 + hash(k * 3 + i) * .08})`; c.lineWidth = 1 + hash(k + y) * 2; const x0 = i * pw + 4 + hash(k * 5 + i + y) * (pw - 8); c.beginPath(); c.moveTo(x0, y); c.bezierCurveTo(x0 + 3, y + L * .3, x0 - 3, y + L * .6, x0 + 1, y + L); c.stroke(); }
        if (hash(i * 5 + y) > .72) { c.fillStyle = 'rgba(110,64,28,.3)'; c.beginPath(); c.ellipse(i * pw + pw / 2, y + L * .5, 4, 9, 0, 0, TAU); c.fill(); }
        c.fillStyle = 'rgba(70,40,18,.55)'; c.fillRect(i * pw, y, pw, 2); y += L; }
      c.fillStyle = 'rgba(70,40,18,.5)'; c.fillRect(i * pw, 0, 2, h);
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(24.6 / 4.4, 15.2 / 4.4); t.anisotropy = 8; return t;
}
function glassTex() {   // 玻璃：几乎透明 + 小格子窗棂（奶白细线）+ 斜向反光条
  const t = textTex(256, 256, (c, w, h) => {
    c.clearRect(0, 0, w, h); c.fillStyle = 'rgba(220,240,255,.05)'; c.fillRect(0, 0, w, h);
    const g = c.createLinearGradient(0, h, w, 0); g.addColorStop(.36, 'rgba(255,255,255,0)'); g.addColorStop(.44, 'rgba(255,255,255,.08)'); g.addColorStop(.52, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
function wainTex() {   // 护墙板：竖条木板 + 上下压条
  const t = textTex(512, 128, (c, w, h) => { c.fillStyle = '#b98454'; c.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 32) { c.fillStyle = `rgba(${hash(x) > .5 ? '255,230,190' : '90,55,25'},${.06 + hash(x * 3) * .08})`; c.fillRect(x, 0, 32, h); c.fillStyle = 'rgba(60,35,15,.45)'; c.fillRect(x, 0, 2, h); } c.fillStyle = '#7a4e2d'; c.fillRect(0, 0, w, 10); c.fillRect(0, h - 12, w, 12); });
  t.wrapS = THREE.RepeatWrapping; return t;
}
function grassTex() {
  const t = textTex(512, 512, (c, w, h) => { c.fillStyle = '#93c47a'; c.fillRect(0, 0, w, h); for (let i = 0; i < 2600; i++) { const x = hash(i * 1.3) * w, y = hash(i * 2.7) * h; c.fillStyle = hash(i * 5.1) > .5 ? 'rgba(160,210,110,.35)' : 'rgba(70,130,60,.3)'; c.fillRect(x, y, 2, 5); } for (let i = 0; i < 40; i++) { const x = hash(i * 9.3) * w, y = hash(i * 4.7) * h; c.fillStyle = ['#fff6e0', '#ffd27a', '#ffb8a0'][i % 3]; c.beginPath(); c.arc(x, y, 2.5, 0, TAU); c.fill(); } });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(10, 10); return t;
}

// ---------------------------------------------------------------------------------------------
// 化身：白鸽（机头朝 +z，带顶点色）—— 纸飞机在这个场景里是白鸽；卡片归档时叼着卡片飞走的也是它
// ---------------------------------------------------------------------------------------------
function doveGeo() {
  const parts = [], col = (g, c) => { const cc = new THREE.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) cc.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
  const add = (g, c, m) => { g = g.index ? g.toNonIndexed() : g; if (m) g.applyMatrix4(m); g.deleteAttribute('uv'); if (!g.attributes.normal) g.computeVertexNormals(); parts.push(col(g, c)); };
  const Mx = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(sx, sy, sz));
  add(new THREE.SphereGeometry(.13, 14, 10), '#fbfbf8', Mx(0, 0, 0, 0, 0, 0, .9, .85, 1.55));          // 身子
  add(new THREE.SphereGeometry(.085, 12, 8), '#ffffff', Mx(0, .07, .2));                              // 头
  add(new THREE.ConeGeometry(.025, .07, 6), '#ffa24a', Mx(0, .06, .3, Math.PI / 2));                  // 喙
  for (const s of [-1, 1]) {
    add(new THREE.SphereGeometry(.013, 6, 4), '#2a2a30', Mx(s * .055, .095, .25));                     // 眼睛
    const w = new THREE.Shape(); w.moveTo(0, .06); w.quadraticCurveTo(.2, .1, .4, .02); w.lineTo(.36, -.04); w.lineTo(.3, -.02); w.lineTo(.26, -.08); w.lineTo(.2, -.05); w.lineTo(.14, -.1); w.quadraticCurveTo(.06, -.08, 0, -.06); w.closePath();
    const wg = new THREE.ShapeGeometry(w, 6); wg.rotateX(-Math.PI / 2); if (s < 0) { wg.scale(-1, 1, 1); }
    add(wg, '#f4f4f0', Mx(s * .06, .04, .02, 0, 0, s * .32));                                          // 翅膀（上反角）
    add(new THREE.ShapeGeometry(w, 6).rotateX(-Math.PI / 2).scale(s, 1, 1), '#d8dbe0', Mx(s * .06, .036, .02, 0, 0, s * .32));
  }
  const tail = new THREE.CircleGeometry(.14, 10, Math.PI * 1.3, Math.PI * .4); tail.rotateX(-Math.PI / 2); add(tail, '#eef0f2', Mx(0, .01, -.12));
  add(new THREE.CircleGeometry(.14, 10, Math.PI * 1.3, Math.PI * .4).rotateX(Math.PI / 2), '#d8dbe0', Mx(0, .008, -.12));
  const g = new THREE.BufferGeometry(), pos = [], nor = [], cl = [];
  for (const p of parts) { pos.push(...p.attributes.position.array); nor.push(...p.attributes.normal.array); cl.push(...p.attributes.color.array); p.dispose(); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3));
  g.scale(1.55, 1.55, 1.55);
  return g;
}

// 手上的小道具（crowd.js 的 props 接口：第一次用到时造，之后缓存；挂在原物件下面，原物件藏起来）
function makeHandProps() {
  const m = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: .7, ...o });
  const tex = (w, h, f) => { const t = textTex(w, h, f); return t; };
  // Mireya：云朵图鉴（天蓝布面精装书，打开的两页画着云）
  const book = new THREE.Group();
  { const pg = tex(128, 96, (c, w, h) => { c.fillStyle = '#fffaf0'; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(140,200,238,.55)'; for (const [x, y, r] of [[34, 40, 14], [52, 34, 18], [72, 42, 13]]) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); } c.fillStyle = '#9a8a7a'; for (let i = 0; i < 3; i++) c.fillRect(12, 64 + i * 10, w - 24 - (i % 2) * 20, 3); });
    const cover = new THREE.Mesh(new THREE.BoxGeometry(1.25, .9, .05), m('#5aa8dc')); book.add(cover);
    for (const sx of [-1, 1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(.58, .82), m('#ffffff', { map: pg, roughness: .9 })); p.position.set(sx * .31, 0, .03); p.rotation.y = -sx * .18; book.add(p); } }
  // Dodo：一杯柠檬水（玻璃杯 + 柠檬水 + 一片柠檬 + 吸管）
  const mug = new THREE.Group();
  { const gl = new THREE.Mesh(new THREE.CylinderGeometry(.18, .15, .36, 16, 1, true), new THREE.MeshStandardMaterial({ color: '#e8fbff', transparent: true, opacity: .35, roughness: .05, side: THREE.DoubleSide })); mug.add(gl);
    const lq = new THREE.Mesh(new THREE.CylinderGeometry(.165, .145, .26, 16), m('#ffe27a', { roughness: .3 })); lq.position.y = -.04; mug.add(lq);
    const lm = new THREE.Mesh(new THREE.CylinderGeometry(.1, .1, .02, 14), m('#fff2a0')); lm.position.set(.13, .17, 0); lm.rotation.z = 1.2; mug.add(lm);
    const st = new THREE.Mesh(new THREE.CylinderGeometry(.015, .015, .4, 6), m('#ff8a7a')); st.position.set(-.06, .18, 0); st.rotation.z = .25; mug.add(st); }
  // Mr. Grey：《THE SKY POST》天气报（天气图 + 小太阳）
  const paper = new THREE.Group();
  { const pt = tex(256, 192, (c, w, h) => { c.fillStyle = '#f6f0e2'; c.fillRect(0, 0, w, h); c.fillStyle = '#2a3a4a'; c.font = '700 24px Georgia,serif'; c.fillText('THE SKY POST', 14, 30); c.fillRect(12, 38, w - 24, 3);
      c.fillStyle = '#cfe6fb'; c.fillRect(14, 50, 112, 90); c.strokeStyle = '#2f86c8'; c.lineWidth = 2; for (let i = 0; i < 4; i++) { c.beginPath(); c.arc(70, 95, 12 + i * 12, 0, TAU); c.stroke(); } c.fillStyle = '#ffd27a'; c.beginPath(); c.arc(106, 66, 10, 0, TAU); c.fill();
      c.fillStyle = '#8a8478'; for (let i = 0; i < 9; i++) c.fillRect(136, 52 + i * 14, 106, 6); c.fillStyle = '#2a3a4a'; c.font = '700 14px Georgia,serif'; c.fillText('FAIR ALL DAY', 14, 160); c.fillStyle = '#8a8478'; c.fillRect(14, 168, 110, 5); });
    const p = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.25), m('#ffffff', { map: pt, side: THREE.DoubleSide, roughness: .95 })); p.position.z = .004; paper.add(p); }
  // Cici：水彩小鸟画（放在面前地上）
  const sketch = new THREE.Group();
  { const pt = tex(128, 96, (c, w, h) => { c.fillStyle = '#fffaf0'; c.fillRect(0, 0, w, h); const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(140,200,238,.6)'); g.addColorStop(1, 'rgba(255,217,184,.5)'); c.fillStyle = g; c.fillRect(6, 6, w - 12, h - 12); c.fillStyle = '#ffd27a'; c.beginPath(); c.arc(96, 26, 11, 0, TAU); c.fill(); c.strokeStyle = '#3e2a1c'; c.lineWidth = 3; c.lineCap = 'round'; for (const [x, y] of [[36, 40], [60, 54]]) { c.beginPath(); c.moveTo(x - 10, y); c.quadraticCurveTo(x - 4, y - 7, x, y); c.quadraticCurveTo(x + 4, y - 7, x + 10, y); c.stroke(); } c.fillStyle = 'rgba(255,255,255,.9)'; for (const [x, r] of [[30, 14], [50, 18], [72, 13]]) { c.beginPath(); c.arc(x, 80, r, 0, TAU); c.fill(); } });
    const p = new THREE.Mesh(new THREE.PlaneGeometry(.8, .6), m('#ffffff', { map: pt, roughness: .9 })); p.position.z = .005; sketch.add(p); }
  return { book, mug, paper, sketch };
}

// ---------------------------------------------------------------------------------------------
// 环境声：风（一阵一阵）+ 远处鸟鸣 + 偶尔的风铃（全部现场合成，无素材文件）
// ---------------------------------------------------------------------------------------------
function ambience(ac, out) {
  const nodes = [], timers = [], now = ac.currentTime;
  const noise = (() => { const n = ac.sampleRate * 4, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0); let b0 = 0, b1 = 0, b2 = 0; for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; b0 = .99765 * b0 + w * .099; b1 = .963 * b1 + w * .2965; b2 = .57 * b2 + w * 1.0526; d[i] = (b0 + b1 + b2 + w * .1848) * .18; } return b; })();   // 粉噪声
  // 风：带通扫频 + 阵风起伏
  const src = ac.createBufferSource(); src.buffer = noise; src.loop = true;
  const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 520; bp.Q.value = .6;
  const g1 = ac.createGain(); g1.gain.value = .32; src.connect(bp).connect(g1).connect(out); src.start(now); nodes.push(src);
  const l1 = ac.createOscillator(), lg1 = ac.createGain(); l1.frequency.value = .09; lg1.gain.value = 260; l1.connect(lg1).connect(bp.frequency); l1.start(now); nodes.push(l1);
  const l2 = ac.createOscillator(), lg2 = ac.createGain(); l2.frequency.value = .061; lg2.gain.value = .16; l2.connect(lg2).connect(g1.gain); l2.start(now); nodes.push(l2);
  // 一层很轻的高频气息
  const src2 = ac.createBufferSource(); src2.buffer = noise; src2.loop = true; src2.playbackRate.value = 1.3;
  const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 2600; const g2 = ac.createGain(); g2.gain.value = .035;
  src2.connect(hp).connect(g2).connect(out); src2.start(now); nodes.push(src2);
  // 鸟鸣：2–5 个快速滑音的啁啾，随机音高和声像
  const chirp = () => {
    const t0 = ac.currentTime + .05, n = 2 + Math.floor(Math.random() * 4), base = 2600 + Math.random() * 1800, pan = ac.createStereoPanner ? ac.createStereoPanner() : null; if (pan) { pan.pan.value = Math.random() * 1.6 - .8; pan.connect(out); }
    for (let i = 0; i < n; i++) { const t = t0 + i * (.09 + Math.random() * .05), o = ac.createOscillator(), g = ac.createGain(); o.type = 'sine'; const up = Math.random() < .6; o.frequency.setValueAtTime(base * (up ? .8 : 1.15), t); o.frequency.exponentialRampToValueAtTime(base * (up ? 1.25 : .75), t + .07); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.022, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + .09); o.connect(g).connect(pan || out); o.start(t); o.stop(t + .1); }
    timers[0] = setTimeout(chirp, 4000 + Math.random() * 8000);
  };
  // 风铃：五声音阶，几个正弦泛音，长衰减
  const chime = () => {
    const sc = [1046.5, 1174.7, 1318.5, 1568, 1760, 2093], k = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < k; i++) { const t = ac.currentTime + .05 + i * (.12 + Math.random() * .2), f = sc[Math.floor(Math.random() * sc.length)]; for (const [m, v] of [[1, .028], [2.76, .008]]) { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = f * m; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .005); g.gain.exponentialRampToValueAtTime(.0001, t + 2.4); o.connect(g).connect(out); o.start(t); o.stop(t + 2.5); } }
    timers[1] = setTimeout(chime, 15000 + Math.random() * 25000);
  };
  timers[0] = setTimeout(chirp, 2500); timers[1] = setTimeout(chime, 9000);
  return { stop() { timers.forEach(clearTimeout); for (const n of nodes) try { n.stop(); } catch { } } };
}

// ---------------------------------------------------------------------------------------------
// 外观
// ---------------------------------------------------------------------------------------------
const LOOK = {
  background: '#cfe6fb', exposure: 1.0, bloom: { strength: .16, radius: .5, threshold: .92 },
  fog: { color: '#dcebfb', near: 70, far: 330 },   // 屋子不受影响，远处的小岛融进天里
  hemi: ['#d6e8ff', '#b98a5a', 1.0], key: ['#ffd8a0', 3.0, [-17, 22, 3]],   // 暖金阳光从左上方斜下来，把肋影印在地板上
  fill: ['#9ccbff', .6, [14, 8, 14]],        // 冷色补光：亮面暖、暗面冷
  points: [
    { color: '#ffd27a', intensity: 5, distance: 9, pos: [-10.6, 3.4, 2.4] },       // 左侧玻璃墙的阳光溢光
    { color: '#fff1d6', intensity: 3.5, distance: 12, pos: [0, 4.6, 1.5] },        // 屋子中央暖光
    { color: '#ffeccc', intensity: 2.2, distance: 7, pos: [-1.1, 3.0, -5.6] },     // 任务板
    { name: 'council', color: '#ffe2a0', intensity: 2.5, distance: 8, pos: [-8.35, 3.9, -4.6] },   // 左后角：参谋席（原小温室那盏）
    { color: '#ffc890', intensity: 3.2, distance: 6, pos: [-2.8, 2.2, 4.6] },      // Sky Tea Bar
    { color: '#ffd6a0', intensity: 3.5, distance: 7.5, pos: [3.9, 2.6, 5.6] },     // 云朵客厅
    { color: '#a8ccff', intensity: 2.5, distance: 9, pos: [4, -1.2, 9.5] },        // 云海反上来的冷蓝（低处）
  ],
};
const NEUTRAL = { background: '#1a1d22', exposure: 1.0, bloom: { strength: 0, radius: .4, threshold: 1 }, fog: null, hemi: ['#ffffff', '#666a70', 1.6], key: ['#ffffff', 1.6], fill: ['#ffffff', .4], points: [] };

const S = {
  id: 'sky', name: 'Sky Island',
  icon: svg('<path d="M6.5 17.5h11a3.5 3.5 0 0 0 .4-7 5 5 0 0 0-9.6-1.2A3.9 3.9 0 0 0 6.5 17.5z"/><path d="M9 20.5l1.5-3M15 20.5l-1.5-3"/>'),
  accent: '#7cc4f2', shift: 'SKY ISLAND',
  tone: 'light',
  look: STAGE === 'gray' || STAGE === 'dress' ? NEUTRAL : LOOK,
  ui: { cls: 'day', bodyBg: '#cfe6fb', vars: { '--c-cyan': '#2f86c8', '--c-gold': '#c98a1a', '--c-pink': '#e0703a' } },
  orbs: { form: 0, dandelion: true, cols: ['#4fb4f0', '#ff8a7a', '#f2b23a'], cols2: ['#ffffff', '#fff1ea', '#fff6dc'], size: .062, gain: .5, hub: '#ffe9b8' },   // 发光的蒲公英絮团
  mail: { makeGeo: doveGeo, emissive: '#fff8ec', emissiveIntensity: .32, roughness: .7, metalness: 0, trail: [1.0, .86, .55] },   // 白鸽
  labels: { ink: '#2a3a4a', ticker: ['#2e2117', '#ffd27a'], glow: .4 },
  // 标签主题：名牌是挂在小钉子上的木牌，状态签 / 想法 / 聊天泡是暖色羊皮纸小签（带一颗角色色的黄铜图钉），轻轻晃，出现时从上面落下来
  tags: {
    style: 'panel', fam: '"Avenir Next","Seravek",sans-serif', titleFam: '"Futura","Avenir Next",sans-serif', weight: 600, titleWeight: 700, scale: .94, padX: 8, padY: 5,
    fill: 'tex:parch', border: ['rgba(130,92,52,.75)', 1.2], radius: 5, shadow: ['rgba(70,45,20,.28)', 4, 2],
    ink: '#4a3423', dim: 'rgba(74,52,35,.74)', titleInk: '#5a3a1e', roleAccent: true,
    accent: 'pin', deco: 'nail', motion: 'sway',
    states: { name: '#c98a1a', work: '#d9922a', done: '#5f9a46', error: '#c0392b', call: '#e0a21a', gold: '#e0a21a', mail: '#2f86c8', scene: '#2f86c8', thought: '#2f86c8', chat: '#2f86c8' },
    errInk: '#a82e22', errBorder: '#b8452f', track: 'rgba(120,80,40,.15)', lead: 'rgba(110,75,40,.55)', leadDash: [3, 3],
    kinds: { name: { fill: 'tex:wood', ink: '#fff6e2', dim: 'rgba(255,240,215,.88)', titleInk: '#fffaf0', border: ['rgba(90,55,25,.9)', 1.2], radius: 3 }, chat: { fill: '#fffaf0', radius: 12 }, thought: { radius: 10 } },
    sym: { line: '#5a4632', z: '#fff4dc', note: '#ffd27a', spark: '#ffcf5a', bang: '#ffc04a', sweat: '#8cc8ee' },
    badge: { fam: '"Futura","Avenir Next",sans-serif', px: 30, bg: 'rgba(251,242,220,.92)', ink: '#5a3a1e', line: 'rgba(130,92,52,.6)', r: 10 },
  },
  stamp: { label: 'SKY ISLAND', draw: (c, Sz) => drawStamp(c, Sz, { shape: 'hex', ink: '#2f86c8', top: 'SKY ISLAND · CLOUD 9', bottom: 'ALT 3200 M · FAIR', mid: 'ABOVE THE CLOUDS', midSize: .1, date: '14:00', icon: (c, x, y, r) => { c.beginPath(); c.arc(x, y + r * .15, r * .55, Math.PI, 0); c.fill(); for (let i = 0; i < 5; i++) { const a = Math.PI + (i + .5) / 5 * Math.PI; c.beginPath(); c.moveTo(x + Math.cos(a) * r * .75, y + r * .15 + Math.sin(a) * r * .75); c.lineTo(x + Math.cos(a) * r * 1.05, y + r * .15 + Math.sin(a) * r * 1.05); c.stroke(); } c.beginPath(); c.arc(x - r * .5, y + r * .5, r * .35, 0, TAU); c.arc(x + r * .05, y + r * .4, r * .45, 0, TAU); c.arc(x + r * .6, y + r * .52, r * .32, 0, TAU); c.fill(); } }) },
  // 屏幕主题：木框玻璃（圆角胡桃木框 + 黄铜内线和角片 + 深青玻璃 + 斜向反光；没有扫描线、不闪）；字体圆润人文，配色奶白 + 阳光金 + 天空蓝 + 叶绿
  screen: {
    frame: 'wood', bob: 0, beams: false, chips: false,
    font: { round: '"Futura","Avenir Next",sans-serif', sans: '"Seravek","Avenir Next",sans-serif', cond: '"Avenir Next Condensed","Seravek",sans-serif', mono: 'Menlo,Monaco,monospace' },
    C: { cyan: '#9fdcff', white: '#fff6e6', blue: '#8cc8ee', pink: '#ffb8a0', violet: '#bcd8ff', orange: '#ffb45a', yellow: '#ffd27a', green: '#a8e88f', red: '#ff8a72' },
    MC: { cyan: '#9fdcff', white: '#fff6e6', blue: '#8cc8ee', pink: '#ffb8a0', violet: '#bcd8ff', orange: '#ffb45a', yellow: '#ffd27a', green: '#a8e88f', red: '#ff8a72', dim: 'rgba(240,226,204,.62)' },
    pipe: { bg: ['#14384a', '#0c2532'], grid: 'rgba(255,230,180,.07)', title: '#ffd27a', box: 'rgba(60,110,130,.42)', rail: '#c9a25a', card: '#fff6e6' },
  },
  props: { id: 'sky', make: makeHandProps },   // 手上的小道具：云朵图鉴、柠檬水、《THE SKY POST》、水彩小鸟画
  keycaps: null,         // 键盘用白天那套奶白键帽（和原木桌最搭）
  keys: 'wood',         // 按键音：原木键盘（keysound.js）
  float: null,           // 这里有重力：不漂
  ambience,
  async build(ctx) { return buildSky(ctx); },
};
export default S;

// ---------------------------------------------------------------------------------------------
// 搭建
// ---------------------------------------------------------------------------------------------
async function buildSky(ctx) {
  const { root, step } = ctx;
  const own = [];
  const SH = new THREE.Group(); root.add(SH);   // 外壳 + 道具（最后合批）
  const MC = new Map(), M = (col, o = {}) => { const k = col + JSON.stringify(o); if (!MC.has(k)) MC.set(k, std(col, o)); return MC.get(k); };
  const put = (m, x, y, z, p = SH) => { m.position.set(x, y, z); p.add(m); return m; };
  const box = (w, h, d, r, mat, x, y, z, p = SH) => put(rbox(w, h, d, r, typeof mat === 'string' ? M(mat) : mat), x, y, z, p);
  const cyl = (rt, rb, h, mat, x, y, z, seg = 16, p = SH) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), typeof mat === 'string' ? M(mat) : mat); m.castShadow = m.receiveShadow = true; return put(m, x, y, z, p); };
  const basic = c => new THREE.MeshBasicMaterial({ color: c });
  const W = ctx.rightWall;
  const OF = await buildSkyFurniture(root, SH, { M, box, cyl, put, basic, step });
  const nc = m => { m.castShadow = false; return m; };
  const iron = M('#f3efe6', { rough: .45, metal: .2 }), walnut = M('#7a4e2d', { rough: .7 }), brass = M('#c9a25a', { rough: .3, metal: .8 });

  // ===== 地板：橡木长条 + 云影（地板材质在着色器里叠一张慢慢移动的柔和噪声，暗处偏冷蓝）=====
  const CLOUDSH = { uT: { value: 0 }, uC: { value: null } };
  const floorM = new THREE.MeshStandardMaterial({ map: floorTex(), roughness: .66, metalness: 0 });
  if (!STAGE) floorM.onBeforeCompile = (sh) => {
    sh.uniforms.uT = CLOUDSH.uT; sh.uniforms.uC = CLOUDSH.uC;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSkyW;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvSkyW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSkyW; uniform float uT; uniform sampler2D uC;')
      .replace('#include <map_fragment>', '#include <map_fragment>\n{ float cs = texture2D(uC, vSkyW.xz * 0.012 + vec2(uT * 0.006, uT * 0.0025)).b; cs = smoothstep(0.45, 0.85, cs); diffuseColor.rgb *= mix(vec3(1.0), vec3(0.66, 0.74, 0.95), cs * 0.7); }');
  };
  floorM.customProgramCacheKey = () => 'sky-floor-cloudshadow';
  const deck = rbox(24.6, .4, 15.2, .12, floorM); put(deck, 0, -.2, .3); deck.castShadow = false;
  // 地板前沿：胡桃木封边 + 一级小台阶
  nc(box(24.8, .16, .16, .04, walnut, 0, -.05, 7.92)); nc(box(24.8, .2, .5, .05, M('#b98454', { rough: .7 }), 0, -.32, 8.1));
  await step();

  // ===== 浮岛：草坪（椭圆）+ 草皮唇边 + 倒锥形的岩石底（砂岩分层 + 苔藓 + 垂下来的树根）=====
  const IS = { rx: 13.6, rz: 8.6, cz: .2 };   // 岩石底（椭圆，藏在平台下面）；上面只留一圈 1.3 m 的窄草沿，平台之外就是云
  { const LW = 27.2, LD = 17.8, LZ = .15, rr = 1.6, sh = new THREE.Shape(); sh.moveTo(-LW / 2 + rr, -LD / 2); sh.lineTo(LW / 2 - rr, -LD / 2); sh.quadraticCurveTo(LW / 2, -LD / 2, LW / 2, -LD / 2 + rr); sh.lineTo(LW / 2, LD / 2 - rr); sh.quadraticCurveTo(LW / 2, LD / 2, LW / 2 - rr, LD / 2); sh.lineTo(-LW / 2 + rr, LD / 2); sh.quadraticCurveTo(-LW / 2, LD / 2, -LW / 2, LD / 2 - rr); sh.lineTo(-LW / 2, -LD / 2 + rr); sh.quadraticCurveTo(-LW / 2, -LD / 2, -LW / 2 + rr, -LD / 2);
    const lg = new THREE.ShapeGeometry(sh, 6); lg.rotateX(-Math.PI / 2); { const uv = lg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 10, uv.getY(i) / 10); }
    const lawn = new THREE.Mesh(lg, M('#ffffff', { map: grassTex(), rough: .95 })); lawn.position.set(0, -.42, LZ); lawn.receiveShadow = true; SH.add(lawn);
    // 草沿：沿着圆角矩形的一圈圆滚滚的草皮 + 下面一层土
    const pts = sh.getSpacedPoints(64).map(p => V(p.x, 0, -p.y)); const curve = new THREE.CatmullRomCurve3(pts, true);
    const lip = new THREE.Mesh(new THREE.TubeGeometry(curve, 96, .22, 6, true), M('#7fb85e', { rough: .95 })); lip.position.set(0, -.5, LZ); SH.add(lip);
    const soil = new THREE.Mesh(new THREE.TubeGeometry(curve, 96, .32, 6, true), M('#7a5a3a', { rough: 1 })); soil.position.set(0, -.85, LZ); soil.scale.set(.985, 1, .975); SH.add(soil);
    // 岩石底：Lathe + 噪声起伏，顶点色分层
    const prof = []; for (let i = 0; i <= 14; i++) { const u = i / 14, y = -u * 11, r = Math.max(.02, (1 - Math.pow(u, .75)) * 1.0 + .02 * Math.sin(u * 20)); prof.push(new THREE.Vector2(r, y)); }
    const g = new THREE.LatheGeometry(prof, 48), p = g.attributes.position, cols = new Float32Array(p.count * 3), cc = new THREE.Color();
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), n = Math.sin(a * 5 + y) * .08 + Math.sin(a * 11 - y * 2) * .05 + Math.sin(a * 23) * .02;
      p.setX(i, x * IS.rx * (1 + n)); p.setZ(i, z * IS.rz * (1 + n)); p.setY(i, y + (y < -.2 ? Math.sin(a * 7) * .4 : 0) - .5);
      const band = .5 + .5 * Math.sin(y * 2.2 + Math.sin(a * 3) * .6); cc.set(y > -.7 ? '#7a5a3a' : y > -1.4 ? '#8a6444' : band > .5 ? '#c9a27a' : '#a8805e'); if (y < -6) cc.lerp(new THREE.Color('#8a90a8'), .35); cc.toArray(cols, i * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3)); g.computeVertexNormals();
    const rock = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: .95, flatShading: true })); rock.position.set(0, 0, IS.cz); rock.userData.keep = true; root.add(rock);
    // 垂下来的树根
    const rootM = M('#6a4a30', { rough: 1 });
    for (let i = 0; i < 18; i++) { const a = i / 18 * TAU + hash(i) * .3, rx = Math.cos(a) * IS.rx * .9, rz = Math.sin(a) * IS.rz * .9 + IS.cz, L = 1.2 + hash(i * 3) * 2.2;
      const c = new THREE.CatmullRomCurve3([V(rx, -.9, rz), V(rx * 1.02 + .2, -.9 - L * .5, rz * 1.02), V(rx * .98, -.9 - L, rz * .98 + .2)]); const m = new THREE.Mesh(new THREE.TubeGeometry(c, 6, .05 + hash(i) * .04, 5), rootM); m.castShadow = false; SH.add(m); }
  }
  await step();

  // ===== 温室外壳 =====
  const GL = glassTex(), glassMat = (rx, ry) => { const t = GL.clone(); t.needsUpdate = true; t.repeat.set(rx, ry); t.anisotropy = 1; t.generateMipmaps = true; own.push(t); return new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }); };   // 双面透明默认要画两遍：玻璃不需要，单遍就行
  own.push(GL);
  const wain = wainTex();
  const BAY = 2.05, X0 = -12.3, X1 = 12.3, ZB = -7.2, EAVE_Y = 4.15, ER = 1.3;   // 竖肋间距、背墙 z、弧檐起点高度、弧檐半径
  // 背墙：原木护墙板 + 竖肋 + 两道横档 + 顶梁；玻璃一整片（贴图里有小格子窗棂和反光）
  { const wm = M('#ffffff', { map: (() => { const t = wain.clone(); t.needsUpdate = true; t.repeat.set(24.6 / 2.2, 1); own.push(t); return t; })(), rough: .7 });
    nc(box(24.6, .95, .18, .03, wm, 0, .475, ZB + .05)); nc(box(24.8, .08, .26, .03, walnut, 0, .98, ZB + .05));
    for (let i = 0; i <= 6; i++) { const x = X0 + i * (X1 - X0) / 6; box(.065, 4.35, .08, .02, iron, x, 3.1, ZB); }
    nc(box(24.6, .05, .07, .02, iron, 0, 4.1, ZB));
    box(24.8, .2, .24, .05, iron, 0, 5.3, ZB);
    const gl = new THREE.Mesh(new THREE.PlaneGeometry(24.6, 4.3), glassMat(12, 2.15)); gl.position.set(0, 3.12, ZB - .02); gl.renderOrder = 2; root.add(gl);
    // 顶梁上的小卷草托架（每根竖肋一个）
    for (let i = 0; i <= 6; i++) { const x = X0 + i * (X1 - X0) / 6, sc = new THREE.Mesh(new THREE.TorusGeometry(.14, .025, 6, 14, Math.PI * 1.2), iron); sc.position.set(x, 5.05, ZB + .06); sc.rotation.z = -Math.PI * .1; SH.add(sc); }
  }
  // 侧墙（左；有右墙时右）：护墙板 + 竖肋 + 弧形檐（四分之一圆往里收）+ 檐上的弧肋 + 弧形玻璃
  const sideWall = (sx) => {
    const xw = sx * 12.3, zc = .3, L = 15.2;
    const wm = M('#ffffff', { map: (() => { const t = wain.clone(); t.needsUpdate = true; t.repeat.set(L / 2.2, 1); own.push(t); return t; })(), rough: .7 });
    nc(box(.18, .95, L, .03, wm, xw, .475, zc)); nc(box(.26, .08, L + .2, .03, walnut, xw, .98, zc));
    const nb = 4;
    for (let i = 0; i <= nb; i++) { const z = zc - L / 2 + i * L / nb;
      box(.07, EAVE_Y - .95, .07, .02, iron, xw, (EAVE_Y + .95) / 2, z);
      const arc = new THREE.Mesh(new THREE.TorusGeometry(ER, .035, 6, 14, Math.PI / 2), iron); arc.position.set(xw - sx * ER, EAVE_Y, z); arc.rotation.y = sx > 0 ? 0 : Math.PI; arc.castShadow = true; SH.add(arc); }
    nc(box(.07, .05, L, .02, iron, xw, EAVE_Y, zc));
    box(.2, .14, L, .04, iron, xw - sx * ER, EAVE_Y + ER, zc);   // 檐顶的纵梁
    const gl = new THREE.Mesh(new THREE.PlaneGeometry(L, EAVE_Y - .98), glassMat(L / 2.1, 1.55)); gl.rotation.y = Math.PI / 2; gl.position.set(xw + sx * .02, (EAVE_Y + .98) / 2, zc); gl.renderOrder = 2; root.add(gl);
    const cg = new THREE.Mesh(new THREE.CylinderGeometry(ER, ER, L, 12, 1, true, sx > 0 ? 0 : Math.PI, Math.PI / 2), glassMat(1, L / 2.1)); cg.rotation.x = Math.PI / 2; cg.rotation.z = 0; cg.position.set(xw - sx * ER, EAVE_Y, zc); cg.renderOrder = 2; root.add(cg);
    // 剖面切口：前端那根肋做成粗一点的「截面」（剖面关卡的切口）
    box(.22, EAVE_Y - .9, .2, .05, iron, xw, (EAVE_Y + .9) / 2, zc + L / 2 - .02);
  };
  sideWall(-1); if (W) sideWall(1);
  // 背墙和侧墙交角处的弧檐收口 + 屋角的尖顶饰
  for (const sx of W ? [-1, 1] : [-1]) { const f = cyl(.03, .09, .5, brass, sx * (12.3 - ER), 5.75, ZB, 8); const b = new THREE.Mesh(new THREE.SphereGeometry(.09, 10, 8), brass); b.position.set(sx * (12.3 - ER), 6.05, ZB); SH.add(b); }
  // 屋檐上垂下来的吊篮（藤篮 + 常春藤）
  { const ivy = M('#5a9a4a', { rough: .85 }), bask = M('#d8b47a', { rough: .9 });
    const hang = (x, y, z) => { cyl(.008, .008, .7, M('#8a6a4a'), x, y + .35, z, 4); const b = new THREE.Mesh(new THREE.SphereGeometry(.26, 12, 8, 0, TAU, Math.PI / 2, Math.PI / 2), bask); b.position.set(x, y, z); b.castShadow = true; SH.add(b);
      for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, l = .4 + hash(x + i) * .6; const v = new THREE.Mesh(new THREE.CylinderGeometry(.05, .02, l, 5), ivy); v.position.set(x + Math.cos(a) * .22, y - l / 2 + .02, z + Math.sin(a) * .22); v.castShadow = true; SH.add(v); for (let k = 0; k < 3; k++) { const lf = new THREE.Mesh(new THREE.SphereGeometry(.07, 6, 4), ivy); lf.scale.set(1, .5, 1); lf.position.set(x + Math.cos(a) * .25, y - k * l / 3, z + Math.sin(a) * .25); SH.add(lf); } } ball(.2, ivy, x, y + .05, z); };
    const ball = (r, m, x, y, z) => { const b = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 6), m); b.position.set(x, y, z); b.castShadow = true; SH.add(b); };
    hang(-11.0, 4.3, 1.6); hang(-11.0, 4.3, 5.8); if (W) { hang(11.0, 4.3, -.5); hang(11.0, 4.3, 4.6); } hang(-3.4, 4.3, -6.6); hang(11.6, 4.0, -6.6); }
  await step();

  // ===== 岛上的东西（玻璃外）：小树、灌木、微型风力发电机（叶片实例化，每帧只改旋转）=====
  const trunkM = M('#7a5a3a', { rough: .9 }), canopy = [M('#7fbf5e', { rough: .85 }), M('#5ea24e', { rough: .85 }), M('#9ccc6a', { rough: .85 })];
  const tree = (x, z, s = 1) => { const g = new THREE.Group(); g.position.set(x, -.42, z); g.scale.setScalar(s); SH.add(g); const tr = new THREE.Mesh(new THREE.CylinderGeometry(.12, .2, 1.6, 7), trunkM); tr.position.y = .8; g.add(tr); for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(.7 + hash(x + i) * .3, 9, 6), canopy[i % 3]); b.position.set(Math.cos(i * 2.1) * .45, 1.9 + (i % 2) * .45, Math.sin(i * 2.1) * .45); g.add(b); } };   // 玻璃外的东西不投影：阴影那一遍省一截
  const bush = (x, z, s = 1) => { for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(.45 * s, 8, 5), canopy[(i + 1) % 3]); b.scale.y = .75; b.position.set(x + (i - 1) * .45 * s, -.3, z + hash(x + i) * .3); SH.add(b); } };
  for (const [x, z, s] of [[-12.9, -7.9, .75], [12.9, -7.9, .7]]) tree(x, z, s);
  for (const [x, z, s] of [[-9.0, -8.0, .7], [8.6, -8.0, .7], [-13.0, 3.2, .6], [13.0, -3.4, .6]]) bush(x, z, s);
  const _o = new THREE.Object3D();
  // 玻璃墙外一圈小花（实例化：一颗低模球 = 一朵花，颜色各异）
  { const pts = []; for (let i = 0; i < 150; i++) { const side = i % 3, u = Math.floor(hash(i * 1.37) * 9) / 9 + hash(i * 5.9) * .05, off = .35 + hash(i * 2.71) * .55;
      const [x, z] = side === 0 ? [-12.5 - off, -7 + u * 14.8] : side === 1 ? [12.5 + off, -7 + u * 14.8] : side === 2 ? [-12 + u * 24, -7.4 - off] : [0, 0]; pts.push([x, z]); }
    const fl = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.11, 0), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .8 }), pts.length), cc = new THREE.Color(), FC = ['#fff6e0', '#ffd27a', '#ffb8a0', '#ff8a7a', '#c9e3ff', '#ffffff'];
    pts.forEach(([x, z], i) => { _o.position.set(x, -.34 + hash(i * 3.3) * .08, z); _o.rotation.set(0, 0, 0); _o.scale.setScalar(.7 + hash(i * 7.1) * .6); _o.updateMatrix(); fl.setMatrixAt(i, _o.matrix); fl.setColorAt(i, cc.set(FC[i % FC.length])); });
    fl.castShadow = false; fl.receiveShadow = false; root.add(fl); }
  const TURB = [[-13.0, -1.2, .8], [13.0, 1.6, .85], [-4.6, -8.1, .7], [4.8, -8.1, .62]];
  for (const [x, z, s] of TURB) { nc(cyl(.05 * s, .09 * s, 3.4 * s, iron, x, -.42 + 1.7 * s, z, 8)); nc(box(.18 * s, .18 * s, .44 * s, .05, iron, x, -.42 + 3.42 * s, z + .1 * s)); nc(cyl(.16 * s, .2 * s, .06, M('#d8d2c4'), x, -.4, z, 10)); }
  const bladeG = (() => { const parts = []; for (let i = 0; i < 3; i++) { const b = new THREE.BoxGeometry(.09, 1.25, .025); b.translate(0, .66, 0); b.rotateZ(i / 3 * TAU); parts.push(b); } parts.push(new THREE.SphereGeometry(.09, 8, 6)); return mergeSimple(parts); })();
  const rotors = new THREE.InstancedMesh(bladeG, M('#f7f4ec', { rough: .5 }), TURB.length); rotors.castShadow = false; rotors.frustumCulled = false; root.add(rotors);
  const placeRotors = t => { TURB.forEach(([x, z, s], i) => { _o.position.set(x, -.42 + 3.42 * s, z + .36 * s); _o.rotation.set(0, 0, t * (1.1 + i * .17) + i); _o.scale.setScalar(s); _o.updateMatrix(); rotors.setMatrixAt(i, _o.matrix); }); rotors.instanceMatrix.needsUpdate = true; };
  placeRotors(0);
  await step();

  // ===== 晴雨表气象球（右后角）：黄铜三脚架托着一颗玻璃球，球里一团慢慢转的小云 + 一个小太阳 =====
  const GB = { x: 11.0, y: 1.75, z: -6.25 };
  for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + .3, l = box(.05, 1.4, .05, .015, brass, GB.x + Math.cos(a) * .22, .68, GB.z + Math.sin(a) * .22); l.rotation.set(Math.sin(a) * .26, 0, -Math.cos(a) * .26); }
  { const r = new THREE.Mesh(new THREE.TorusGeometry(.32, .03, 8, 28), brass); r.position.set(GB.x, GB.y - .36, GB.z); r.rotation.x = Math.PI / 2; SH.add(r); }
  { const r = new THREE.Mesh(new THREE.TorusGeometry(.5, .022, 6, 36), brass); r.position.set(GB.x, GB.y, GB.z); r.rotation.y = .5; SH.add(r); }
  const globeIn = new THREE.Group(); globeIn.position.set(GB.x, GB.y, GB.z); root.add(globeIn);
  { const cm = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, emissive: '#fff4e2', emissiveIntensity: .2 });
    for (const [x, y, z, r] of [[0, -.08, 0, .16], [.14, -.1, .05, .12], [-.14, -.1, -.03, .12], [.04, .02, -.08, .11], [-.06, .0, .08, .1]]) { const b = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 8), cm); b.position.set(x, y, z); b.scale.y = .75; globeIn.add(b); }
    const sun = new THREE.Mesh(new THREE.SphereGeometry(.07, 12, 8), new THREE.MeshBasicMaterial({ color: '#ffcf5a' })); sun.position.set(.16, .2, 0); globeIn.add(sun); }
  const globeM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: {},
    vertexShader: `varying vec3 vN, vV; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `varying vec3 vN, vV; void main(){ float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.5); float spec = pow(max(dot(reflect(-normalize(vV), normalize(vN)), normalize(vec3(-0.6, 0.6, 0.4))), 0.0), 40.0); gl_FragColor = vec4(vec3(0.85, 0.95, 1.0) * (0.6 + f) + spec, 0.08 + f * 0.55 + spec); }` });
  { const g = new THREE.Mesh(new THREE.SphereGeometry(.42, 32, 20), globeM); g.position.set(GB.x, GB.y, GB.z); g.renderOrder = 3; root.add(g); }
  OF.labels.add && (() => { const m = OF.labels.add('WEATHER GLOBE', 1.0, .2, { bar: '#8cc8ee' }); m.position.set(GB.x, .5, GB.z + .5); m.rotation.x = -.5; SH.add(m); })();
  // 风铃（老板室门前右侧 + 右前角）：几根黄铜管，每帧轻轻摆
  const chimes = [];
  for (const [x, z] of [[-5.9, -2.3], ...(W ? [[11.4, 5.4]] : [])]) { const g = new THREE.Group(); g.position.set(x, 4.2, z); root.add(g); const top = new THREE.Mesh(new THREE.CylinderGeometry(.14, .14, .03, 12), walnut); g.add(top); const str = new THREE.Mesh(new THREE.CylinderGeometry(.005, .005, .9, 3), M('#8a6a4a')); str.position.y = .45; g.add(str);
    for (let i = 0; i < 5; i++) { const a = i / 5 * TAU, tb = new THREE.Mesh(new THREE.CylinderGeometry(.018, .018, .35 + i * .06, 6), brass); tb.position.set(Math.cos(a) * .1, -.25 - i * .03, Math.sin(a) * .1); g.add(tb); } chimes.push(g); }
  await step();

  // ===== 远处的小浮岛（三座，一座挂着瀑布）：合成一个带顶点色的网格，雾让它们融进天里 =====
  const isleGeo = () => {
    const parts = [], tint = (g, c, m4) => { g = g.index ? g.toNonIndexed() : g; if (m4) g.applyMatrix4(m4); const cc = new THREE.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) cc.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); parts.push(g); };
    const T = (x, y, z, s = 1, sy = 1) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion(), V(s, sy, s));
    tint(new THREE.ConeGeometry(1, 2.2, 9, 2).rotateX(Math.PI), '#b48c68', T(0, -1.1, 0));
    tint(new THREE.CylinderGeometry(1.05, 1.0, .25, 12), '#7fbf5e', T(0, .1, 0));
    for (let i = 0; i < 3; i++) { tint(new THREE.SphereGeometry(.32, 8, 6), '#5ea24e', T(Math.cos(i * 2.3) * .5, .62 + i * .08, Math.sin(i * 2.3) * .4)); tint(new THREE.CylinderGeometry(.05, .07, .4, 5), '#7a5a3a', T(Math.cos(i * 2.3) * .5, .32, Math.sin(i * 2.3) * .4)); }
    tint(new THREE.BoxGeometry(.5, .45, .45), '#f3efe6', T(-.2, .45, .45)); tint(new THREE.ConeGeometry(.42, .35, 4).rotateY(Math.PI / 4), '#d9774a', T(-.2, .85, .45));
    const g = new THREE.BufferGeometry(), pos = [], nor = [], col = []; for (const p of parts) { if (!p.attributes.normal) p.computeVertexNormals(); pos.push(...p.attributes.position.array); nor.push(...p.attributes.normal.array); col.push(...p.attributes.color.array); p.dispose(); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return g; };
  const isleM = new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: .9, flatShading: true });
  const ISLES = [[-33, -8.2, -58, 1.9, .2], [36, -8.6, -70, 2.5, 1.7], [-58, -9.0, -90, 2.8, 3.1]].map(([x, y, z, s, ph]) => { const m = new THREE.Mesh(isleGeo(), isleM); m.position.set(x, y, z); m.scale.setScalar(s); m.rotation.y = ph; m.userData = { y, ph }; root.add(m); return m; });
  // 瀑布：一条从第二座岛边上落下去的细带（渐变贴图，往下滚）
  const fallTex = textTex(64, 256, (c, w, h) => { for (let y = 0; y < h; y++) { const a = .55 * (1 - y / h); c.fillStyle = `rgba(255,255,255,${a})`; c.fillRect(0, y, w, 1); } for (let i = 0; i < 60; i++) { c.fillStyle = 'rgba(200,230,255,.5)'; c.fillRect(hash(i) * w, hash(i * 3) * h, 2, 18); } });
  fallTex.wrapT = THREE.RepeatWrapping;
  const fall = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 30), new THREE.MeshBasicMaterial({ map: fallTex, transparent: true, depthWrite: false, fog: true, color: '#f4fbff' })); fall.scale.set(.26, .3, 1); fall.position.set(36 + 1.8, -8.6 - 4.4, -70 + 1.0); fall.lookAt(0, -15, 30); root.add(fall);
  await step();

  // ===== 脚下的云团：十几团（球拼的）贴着小岛慢慢流过去，绕一圈回来（实例化，每帧只改矩阵）=====
  const PUFF = []; const NCL = 18;
  for (let k = 0; k < NCL; k++) { const n = 6 + Math.floor(hash(k * 3.1) * 4), cx = -48 + hash(k * 1.7) * 96, cz = -26 + hash(k * 5.3) * 52, cy = -2.6 - hash(k * 2.9) * 5.0, sc = 1.3 + hash(k * 7.7) * 1.6;
    if (Math.abs(cx) < 14 && cz > -12 && cz < 12 && cy > -4) continue;
    for (let i = 0; i < n; i++) PUFF.push({ k, dx: (i - n / 2) * 1.1 * sc + hash(k + i) * .8, dy: (hash(i * 3 + k) - .2) * .9 * sc, dz: (hash(i * 7 + k) - .5) * 1.6 * sc, r: (.9 + hash(i * 11 + k) * .9) * sc, cx, cy, cz, sp: .35 + hash(k * 9.1) * .35 }); }
  // 背后云海上隆起的大团积云（全景机位上方两角能看到的「天」）：每团一摞大球，慢慢起伏
  for (const [cx, cz, h, k] of [[-30, -44, 9, 0], [-17, -30, 6, 1], [31, -50, 10, 2], [19, -33, 6, 3], [-46, -24, 7, 4], [47, -28, 8, 5]]) { const n = 9;
    for (let i = 0; i < n; i++) { const u = i / (n - 1); PUFF.push({ k: k + 90, tower: 1, dx: (hash(i * 3.1 + k) - .5) * 9 * (1 - u * .6), dy: u * h, dz: (hash(i * 5.7 + k) - .5) * 6, r: (4.2 - u * 2.2) * (.8 + hash(i + k) * .5), cx, cy: -9.5, cz, sp: 0 }); } }
  // 贴着小岛边缘绕圈流的一圈低云（盖住一点草皮唇边：云就在脚下）
  for (let k = 0; k < 17; k++) { const a0 = k / 17 * TAU + hash(k * 4.4) * .2, n = 6 + Math.floor(hash(k * 2.2) * 3), sc = 1.25 + hash(k * 6.6) * .8;
    for (let i = 0; i < n; i++) PUFF.push({ k: k + 50, ring: a0, dx: (i - n / 2) * .95 * sc, dy: (hash(i * 5 + k) - .3) * .5 * sc, dz: (hash(i * 9 + k) - .5) * 1.2 * sc, r: (.7 + hash(i * 13 + k) * .6) * sc, cx: 0, cy: -1.0 - hash(k * 8.8) * .7, cz: 0, sp: .012 + hash(k) * .006 }); }
  const puffs = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshLambertMaterial({ color: '#ffffff', emissive: '#e8eeff', emissiveIntensity: .35 }), PUFF.length);   // 云团用 Lambert：大面积的远景云，比 PBR 便宜
  puffs.frustumCulled = false; puffs.castShadow = false; puffs.receiveShadow = false; root.add(puffs);
  const placePuffs = t => { PUFF.forEach((p, i) => { if (p.tower) { _o.position.set(p.cx + p.dx + Math.sin(t * .03 + p.k) * .8, p.cy + p.dy + Math.sin(t * .05 + p.k + p.dy) * .4, p.cz + p.dz); } else if (p.ring !== undefined) { const a = p.ring + t * p.sp, c = Math.cos(a), sn = Math.sin(a), R = 1.02 + .03 * Math.sin(t * .1 + p.k); _o.position.set(c * 15.6 * R - sn * p.dx, p.cy + p.dy + Math.sin(t * .25 + p.k) * .1, IS.cz + sn * 10.6 * R + c * p.dx + p.dz * .3); } else { let x = p.cx + t * p.sp; x = ((x + 60) % 120 + 120) % 120 - 60; _o.position.set(x + p.dx, p.cy + p.dy + Math.sin(t * .2 + p.k) * .15, p.cz + p.dz); } _o.rotation.set(0, 0, 0); _o.scale.set(p.r * 1.25, p.r * .8, p.r); _o.updateMatrix(); puffs.setMatrixAt(i, _o.matrix); }); puffs.instanceMatrix.needsUpdate = true; };
  placePuffs(0);

  // ===== 飞鸟：一小群从玻璃房两侧 / 穹顶上空掠过（实例化 + 着色器扑翅，一次 draw call）=====
  const NB = 7;
  const birdG = (() => { const g = new THREE.BufferGeometry(); const v = [0, 0, .12, 0, 0, -.1, -.42, .02, -.06, 0, 0, .12, .42, .02, -.06, 0, 0, -.1, 0, -.01, -.1, -.09, 0, -.24, .09, 0, -.24]; g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); return g; })();
  const birdM = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uTime: { value: 0 } },
    vertexShader: `uniform float uTime; void main(){ vec3 p = position; float ph = 0.0;
      #ifdef USE_INSTANCING
        ph = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.21;
      #endif
      p.y += abs(p.x) * sin(uTime * 9.0 + ph) * 1.1;
      vec4 w = vec4(p, 1.0);
      #ifdef USE_INSTANCING
        w = instanceMatrix * w;
      #endif
      gl_Position = projectionMatrix * viewMatrix * modelMatrix * w; }`,
    fragmentShader: `void main(){ gl_FragColor = vec4(0.27, 0.31, 0.36, 1.0); }` });
  const birds = new THREE.InstancedMesh(birdG, birdM, NB); birds.frustumCulled = false; root.add(birds);
  const FLOCK = [   // 每 26 秒一群，三条航线轮换：左侧外面 / 右侧外面 / 穹顶上空
    { a: V(-17.5, 2.5, -45), b: V(-16.5, 5.5, 38) }, { a: V(17.5, 3.0, -45), b: V(16.0, 6.0, 38) }, { a: V(-48, 7.4, 3.5), b: V(48, 6.4, -2.0) },
  ];
  const placeBirds = t => {
    const k = Math.floor(t / 26), u = (t % 26) / 9.5, F = FLOCK[k % 3], dir = F.b.clone().sub(F.a).normalize();
    for (let i = 0; i < NB; i++) {
      if (u > 1.15) { _o.position.set(0, -500, 0); _o.scale.setScalar(.001); }
      else { const row = Math.ceil(i / 2), side = i % 2 ? 1 : -1, back = row * 1.3, lat = row * .9 * side, uu = u - i * .004;
        const p = F.a.clone().lerp(F.b, uu); const right = V(dir.z, 0, -dir.x); p.addScaledVector(dir, -back).addScaledVector(right, lat); p.y += Math.sin(t * .8 + i) * .25;
        _o.position.copy(p); _o.lookAt(p.clone().add(dir)); _o.scale.setScalar(1.6); }
      _o.updateMatrix(); birds.setMatrixAt(i, _o.matrix);
    }
    birds.instanceMatrix.needsUpdate = true;
  };
  placeBirds(0);

  // ===== 空气里的几粒花粉（暖金，很少）+ 从左上玻璃斜照进来的几道很淡的光柱 =====
  const NDUST = 140, dpos = new Float32Array(NDUST * 3); for (let i = 0; i < NDUST; i++) { dpos[i * 3] = -11 + hash(i * 1.3) * 22; dpos[i * 3 + 1] = .4 + hash(i * 2.9) * 4.4; dpos[i * 3 + 2] = -6.5 + hash(i * 4.1) * 13.5; }
  const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dpos, 3));
  const dust = new THREE.Points(dg, new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `uniform float uTime; varying float vA; void main(){ vec3 p = position; float s = fract(sin(dot(p, vec3(12.9, 78.2, 37.7))) * 437.5); p += vec3(sin(uTime * .13 + s * 20.0) * .5 + uTime * .05, sin(uTime * .09 + s * 13.0) * .4, cos(uTime * .1 + s * 9.0) * .4); p.x = mod(p.x + 11.0, 22.0) - 11.0; vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(70.0 / -mv.z, 1.0, 3.2); vA = (.25 + .35 * s) * (.6 + .4 * sin(uTime * (.5 + s) + s * 30.0)); }`,
    fragmentShader: `varying float vA; void main(){ vec2 d = gl_PointCoord - .5; if (length(d) > .5) discard; gl_FragColor = vec4(vec3(1.0, .85, .5) * vA * .8, 1.0); }` }));
  dust.frustumCulled = false; dust.renderOrder = 3; root.add(dust);
  const shaftTex = textTex(64, 256, (c, w, h) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h); const g2 = c.createLinearGradient(0, 0, w, 0); g2.addColorStop(0, 'rgba(0,0,0,1)'); g2.addColorStop(.5, 'rgba(0,0,0,0)'); g2.addColorStop(1, 'rgba(0,0,0,1)'); c.globalCompositeOperation = 'destination-out'; c.fillStyle = g2; c.fillRect(0, 0, w, h); });
  const shaftM = new THREE.MeshBasicMaterial({ map: shaftTex, color: '#ffe2b0', transparent: true, opacity: .07, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const shafts = new THREE.Group(); root.add(shafts);
  for (const [x, z, w] of [[-9.2, -1.0, 1.4], [-8.2, 3.2, 1.8], [-6.0, 6.0, 1.2]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 7), shaftM); m.position.set(x, 2.6, z); m.rotation.set(0, .6, -.62); m.renderOrder = 4; shafts.add(m); }

  // ===== 光束（god rays）：太阳从左后上方斜照在云海上的几道很淡的暖光柱（远处背景里，不挡大屏）=====
  const rayTex = textTex(64, 256, (c, w, h) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(.25, 'rgba(255,255,255,.9)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h); const g2 = c.createLinearGradient(0, 0, w, 0); g2.addColorStop(0, 'rgba(0,0,0,1)'); g2.addColorStop(.5, 'rgba(0,0,0,0)'); g2.addColorStop(1, 'rgba(0,0,0,1)'); c.globalCompositeOperation = 'destination-out'; c.fillStyle = g2; c.fillRect(0, 0, w, h); });
  const rayM = new THREE.MeshBasicMaterial({ map: rayTex, color: '#ffe6b8', transparent: true, opacity: .3, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const rays = new THREE.Group(); root.add(rays);
  { const sdir = SUN.clone().negate(), view = V(0, 19.6, 31.7);
    for (const [x, z, w, L] of [[-24, -38, 5, 42], [-36, -30, 7, 46], [28, -44, 5, 40]]) {
      const end = V(x, -8.5, z), mid = end.clone().addScaledVector(sdir, -L / 2), side = new THREE.Vector3().crossVectors(sdir, view.clone().sub(mid)).normalize();
      const g = new THREE.PlaneGeometry(w, L), m = new THREE.Mesh(g, rayM); const basis = new THREE.Matrix4().makeBasis(side, sdir.clone().negate(), new THREE.Vector3().crossVectors(side, sdir.clone().negate()));
      m.quaternion.setFromRotationMatrix(basis); m.position.copy(mid); m.renderOrder = 2; rays.add(m); } }

  // ===== 玻璃穹顶的「皮」：剖面把它切开了，只留下沿弧线走的两道天光反光 + 前沿切口的一道亮弧（大部分像素直接丢弃，不挡视线；越靠后越淡，大屏前面完全透明）=====
  const domeG = (() => { const zA = -7.2, zB = 7.8, RX = 12.3, Y0 = 5.3, RY = 3.6, NS = 12, NZ = 6, pos = [], uv = [], idx = [];   // 只造两侧那两条（th 0–.32、.68–1）：中间没有像素，不花钱
    for (const [t0, t1] of [[0, .32], [.68, 1]]) { const base = pos.length / 3;
    for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NS; i++) { const u = t0 + (t1 - t0) * i / NS, th = u * Math.PI, z = zA + (zB - zA) * j / NZ; pos.push(Math.cos(th) * RX, Y0 + Math.sin(th) * RY, z); uv.push(u, j / NZ); }
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NS; i++) { const a = base + j * (NS + 1) + i, b = a + NS + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g; })();
  const domeM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, uniforms: { uT: { value: 0 } },
    vertexShader: `varying vec2 vUv; varying vec3 vN, vV; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform float uT; varying vec2 vUv; varying vec3 vN, vV; void main(){
      float th = vUv.x, zz = vUv.y;
      float side = smoothstep(0.30, 0.10, th) + smoothstep(0.70, 0.90, th);   // 只在两侧弧檐往上那一段：中间（大屏、任务板前面）完全透明
      float b1 = exp(-pow((th - 0.86 - 0.015 * sin(zz * 4.0 + uT * 0.05)) * 30.0, 2.0)), b2 = exp(-pow((th - 0.13) * 34.0, 2.0)) * 0.6;
      float fres = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 3.0);
      float a = (b1 * 0.42 + b2 * 0.26 + fres * 0.12) * smoothstep(0.15, 0.55, zz) * side;
      a += exp(-pow((1.0 - zz) * 32.0, 2.0)) * 0.85 * side;   // 前沿切口：从两侧墙头升起的两道亮弧
      if (a < 0.012) discard;
      gl_FragColor = vec4(mix(vec3(0.88, 0.95, 1.0), vec3(1.0, 0.95, 0.84), b1), a); }` });
  const dome = new THREE.Mesh(domeG, domeM); dome.renderOrder = 3; dome.frustumCulled = false; root.add(dome);

  // ===== 看不见的穹顶：剖面关卡把玻璃顶「切掉」了，但它的肋还在投影 —— 阳光把穹顶的格子影印在地板上（只进阴影那一遍：不写颜色、不写深度）=====
  const roofM = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  const roof = (() => { const parts = [], zA = -7.2, zB = 7.8, RX = 12.3, Y0 = 5.3, RY = 3.6;
    for (let i = 0; i <= 7; i++) { const z = zA + (zB - zA) * i / 7, pts = []; for (let k = 0; k <= 24; k++) { const th = k / 24 * Math.PI; pts.push(V(Math.cos(th) * RX, Y0 + Math.sin(th) * RY, z)); } parts.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 32, .1, 4)); }
    for (let j = 1; j < 8; j++) { const th = j / 8 * Math.PI, b = new THREE.BoxGeometry(.09, .09, zB - zA); b.translate(Math.cos(th) * RX, Y0 + Math.sin(th) * RY, (zA + zB) / 2); parts.push(b); }
    return mergeSimple(parts); })();
  const roofMesh = new THREE.Mesh(roof, roofM); roofMesh.castShadow = true; roofMesh.receiveShadow = false; roofMesh.frustumCulled = false; root.add(roofMesh);

  // ===== 天球（晴空 + 云海），画在所有不透明物体之后 =====
  const SKYU = skyUniforms(); const cloudRT = bakeClouds(ctx.R); SKYU.uCloud.value = cloudRT.texture; CLOUDSH.uC.value = cloudRT.texture;
  const skyMesh = new THREE.Mesh(new THREE.SphereGeometry(240, 32, 16), skyMaterial(SKYU)); skyMesh.renderOrder = 1; skyMesh.frustumCulled = false; root.add(skyMesh);
  await step();

  // ===== 合批 =====
  const stats = bake(SH);
  if (STAGE === 'gray') root.traverse(o => { if (!o.material || o === skyMesh) return; for (const m of Array.isArray(o.material) ? o.material : [o.material]) { if (m.map) { own.push(m.map); m.map = null; } if (m.emissiveMap) { own.push(m.emissiveMap); m.emissiveMap = null; } if (m.color) m.color.set(m.isMeshBasicMaterial ? '#b8bcc2' : '#a8adb4'); if (m.emissive) m.emissive.set('#000'); if (m.vertexColors) m.vertexColors = false, m.needsUpdate = true; if (m.isShaderMaterial && !o.isPoints) o.visible = false; } });
  if (STAGE === 'gray' || STAGE === 'dress' || STAGE === 'light') { skyMesh.visible = false; dust.visible = false; birds.visible = false; shafts.visible = false; puffs.visible = false; ISLES.forEach(m => m.visible = false); fall.visible = false; rays.visible = false; dome.visible = false; }
  { const D = new URLSearchParams(location.search).get('dbg') || ''; if (D.includes('nosky')) skyMesh.visible = false; if (D.includes('nodust')) dust.visible = false; if (D.includes('nopuff')) puffs.visible = false; if (D.includes('noshaft')) shafts.visible = false; if (D.includes('noshell')) SH.visible = false; if (D.includes('noisle')) ISLES.forEach(m => m.visible = false); if (D.includes('noroof')) roofMesh.visible = false; if (D.includes('nodome')) dome.visible = false; if (D.includes('norays')) rays.visible = false; if (D.includes('noglass')) root.traverse(o => { if (o.renderOrder === 2) o.visible = false; }); if (D.includes('nobird')) birds.visible = false; if (D.includes('norock')) root.traverse(o => { if (o.userData.keep && o.geometry?.attributes?.color) o.visible = false; }); }

  if ((new URLSearchParams(location.search).get('dbg') || '').includes('tris')) { const L = []; root.traverse(o => { if (!o.geometry) return; const g = o.geometry, n = (g.index ? g.index.count : g.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : 1); L.push([Math.round(n), o.type, o.material?.type, o.material?.map ? 'map' : '', o.material?.color?.getHexString?.()]); }); L.sort((x, y) => y[0] - x[0]); window.SKY_TRIS = { total: L.reduce((a, x) => a + x[0], 0), top: L.slice(0, 25) }; }
  // ===== 每帧 =====
  const EJ = []; let clock = 0; const pendingEj = [];
  const ejectDoveM = new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: .7, emissive: '#fff8ec', emissiveIntensity: .3, side: THREE.DoubleSide });
  const ejectDoveG = doveGeo(), ejectCardG = new THREE.PlaneGeometry(.7, .5), ejectCardM = new THREE.MeshStandardMaterial({ color: '#fffaf0', roughness: .8, side: THREE.DoubleSide });
  const COTE = V(-7.25, 1.3, 7.3), AWAY = V(-34, 16, -46);
  const STATIC = STAGE === 'light' || STAGE === 'dress' || STAGE === 'gray';
  const PROF = (new URLSearchParams(location.search).get('dbg') || '').includes('prof'); if (PROF) window.SKY_PROF = { n: 0, ms: 0 };
  function update(t, dt, env = {}) { if (!PROF) return update0(t, dt, env); const t0 = performance.now(); update0(t, dt, env); window.SKY_PROF.ms += performance.now() - t0; window.SKY_PROF.n++; }
  function update0(t, dt, env = {}) {
    clock = t;
    if (STATIC) return;
    SKYU.uTime.value = t; CLOUDSH.uT.value = t;
    dust.material.uniforms.uTime.value = t; birdM.uniforms.uTime.value = t;
    placeRotors(t); placePuffs(t); placeBirds(t);
    for (const s of OF.anim.spin) s.o.rotation[s.axis] = t * s.speed;
    globeIn.rotation.y = t * .25;
    chimes.forEach((g, i) => { g.rotation.z = Math.sin(t * .9 + i) * .05; g.rotation.x = Math.sin(t * .7 + i * 2) * .04; });
    ISLES.forEach(m => { m.position.y = m.userData.y + Math.sin(t * .08 + m.userData.ph) * 1.2; });
    fallTex.offset.y = (t * .35) % 1;
    shaftM.opacity = .055 + .02 * Math.sin(t * .17); domeM.uniforms.uT.value = t; rayM.opacity = .26 + .06 * Math.sin(t * .09);
    // 卡片归档：白鸽从鸽舍里叼着卡片飞出来，越过玻璃往太阳那边飞远
    for (const e of pendingEj.splice(0)) EJ.push({ ...e, t0: t });
    for (let i = EJ.length - 1; i >= 0; i--) {
      const e = EJ[i], u = t - e.t0;
      if (!e.g) { e.g = new THREE.Group(); const d = new THREE.Mesh(ejectDoveG, ejectDoveM); d.scale.setScalar(1.4); e.g.add(d); const c = new THREE.Mesh(ejectCardG, ejectCardM); c.position.set(0, -.32, .15); c.rotation.x = -1.2; e.g.add(c); e.card = c; root.add(e.g); e.side = (hash(e.k) - .5) * 6; }
      const s = Math.min(1, u / 5.2), ease = s * s * (3 - 2 * s);
      const mid = V(-9 + e.side, 7.5, 2.5), p = new THREE.Vector3().copy(COTE).multiplyScalar((1 - ease) * (1 - ease)).addScaledVector(mid, 2 * ease * (1 - ease)).addScaledVector(AWAY, ease * ease);
      const p2 = (() => { const s2 = Math.min(1, s + .02), e2 = s2 * s2 * (3 - 2 * s2); return new THREE.Vector3().copy(COTE).multiplyScalar((1 - e2) * (1 - e2)).addScaledVector(mid, 2 * e2 * (1 - e2)).addScaledVector(AWAY, e2 * e2); })();
      e.g.position.copy(p); e.g.lookAt(p2); e.g.rotateZ(Math.sin(t * 9) * .12); e.g.scale.setScalar(Math.min(1, u * 3) * (1 - .5 * ease));
      e.card.rotation.z = Math.sin(t * 5) * .15;
      if (u > 5.4) { root.remove(e.g); EJ.splice(i, 1); }
    }
  }
  function onEvent(name, data) { if (name === 'cardArchived' && EJ.length + pendingEj.length < 6) pendingEj.push({ title: String(data?.title || 'card'), k: hash(clock + EJ.length) * 100 }); }
  function labels(t) { return EJ.filter(e => e.g && t - e.t0 < 3.4).map(e => ({ text: `✓ ARCHIVED · ${e.title.length > 22 ? e.title.slice(0, 21) + '…' : e.title}`, p: e.g.position.clone().add(V(0, .55, 0)), col: '#2f86c8', a: Math.min(1, (t - e.t0) * 4, (3.4 - (t - e.t0)) * 2) })); }
  function dispose() {
    for (const e of EJ) if (e.g) root.remove(e.g); EJ.length = 0;
    ejectDoveM.dispose(); ejectDoveG.dispose(); ejectCardG.dispose(); ejectCardM.dispose(); own.forEach(t => t.dispose()); cloudRT.dispose();
  }
  return { dyn: OF.dyn, stations: OF.stations, stats: { shell: stats }, update, onEvent, labels, dispose, sky: SKYU };
}

// 合并几个简单几何（不分材质，给实例化网格用）
function mergeSimple(list) {
  const pos = [], nor = [];
  for (let g of list) { g = g.index ? g.toNonIndexed() : g; pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); g.dispose(); }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); return out;
}
