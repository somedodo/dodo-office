// scenes/genelab.js — 基因团队 Dodo Genomics 的「Genome Lab」基因实验室（团队包 teams/genome.js；美术设定 scenes/genome-artbible.md）。
// G 号楼后半夜的测序平台：白色环氧树脂台面 + 鼠尾草绿墙裙 + 不锈钢；背墙测序仪排的青绿灯条、-80 冰箱排、密码子轮盘；左墙显微镜成像圆屏、左前角生物安全柜；
// 过道地上嵌一块「流动槽」LED 地砖；上空大屏前悬着慢慢转的 DNA 双螺旋 —— 查完基因换成 AlphaFold 预测的蛋白（onEvent('protein')）。窗外是夜里的校园。
// 家具、道具、屏幕全部换成实验室版（genelab-furniture.js + 下面的屏幕主题）；工位位置沿用 STATIONS（键盘、走位、纸飞机航线都对得上）。
// E 键：飞到左墙的成像圆屏前 = 显微镜视野（细胞是程序生成的示意，标 ILLUSTRATIVE）；F 键：俯视流动槽地砖。
// 自查用：?stage=gray（白模）| dress（布景，中性光）| light（打光，无窗外 / 无动画）| 不写 = 完整版
import * as THREE from 'three';
import { bake, rbox, std, textTex, hash, drawStamp, svg, MEGA_AT } from './kit.js';
import { buildGenelabFurniture } from './genelab-furniture.js';

const TAU = Math.PI * 2, V = (x, y, z) => new THREE.Vector3(x, y, z);
const STAGE = new URLSearchParams(location.search).get('stage') || '';
const AF_COL = ['#0053D6', '#65CBF3', '#FFDB13', '#FF7D45'];   // AlphaFold DB 的 pLDDT 四档
const afBand = p => p > 90 ? 0 : p > 70 ? 1 : p > 50 ? 2 : 3;

// ---------------------------------------------------------------------------------------------
// 窗外：夜里的校园 —— 草地 + 小路、一圈低矮的实验楼（窗格在着色器里算）、树、路灯、远处一座带钟的老楼、星空
// ---------------------------------------------------------------------------------------------
const BLD_VS = `
attribute vec4 aInfo; varying vec3 vW, vN; varying vec4 vInfo;
void main(){ vInfo = aInfo; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix * instanceMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`;
const BLD_FS = `
uniform float uTime; varying vec3 vW, vN; varying vec4 vInfo;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main(){
  vec3 base = vec3(0.022, 0.034, 0.05) + vec3(0.006, 0.01, 0.012) * vInfo.z;   // 玻璃楼（冷）/ 砖楼（暖）
  float side = abs(vN.y) < 0.5 ? 1.0 : 0.0;
  float u = abs(vN.x) > 0.5 ? vW.z : vW.x;
  vec2 cell = vec2(u * 0.7, vW.y * 0.32), id = floor(cell) + vInfo.x * 31.0, f = fract(cell);
  float win = step(0.3, f.x) * step(f.x, 0.7) * step(0.3, f.y) * step(f.y, 0.68) * step(1.2, vW.y);
  float on = step(1.0 - vInfo.y * 0.55, h(id));
  vec3 lit = mix(vec3(0.95, 0.82, 0.62), vec3(0.6, 0.9, 0.95), step(0.45, h(id + 7.0))) * (0.25 + 0.3 * h(id + 3.1));
  vec3 c = base * (0.75 + 0.35 * max(vN.y, 0.0) + 0.15 * vN.x) + lit * win * on * side * 0.6;
  c += vec3(0.25, 0.9, 0.8) * smoothstep(vInfo.w - 0.35, vInfo.w, vW.y) * side * 0.12 * step(0.75, h(vec2(vInfo.x, 2.0)));   // 有的楼顶一道青灯
  float d = length(vW.xz); c = mix(c, vec3(0.035, 0.075, 0.09), smoothstep(45.0, 150.0, d) * 0.85);   // 远处雾进青色夜气
  gl_FragColor = vec4(c, 1.0);
}`;
const SKY_FS = `
varying vec3 vD; uniform float uTime;
float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main(){ vec3 d = normalize(vD); float y = d.y;
  vec3 top = vec3(0.02, 0.035, 0.08), mid = vec3(0.07, 0.12, 0.2), glow = vec3(0.12, 0.22, 0.26);
  vec3 c = mix(mid, top, smoothstep(0.0, 0.6, y)) + glow * exp(-max(y, 0.0) * 7.0) * 0.6;
  vec2 sp = vec2(atan(d.z, d.x) * 90.0, y * 160.0), id = floor(sp);
  float st = step(0.996, h(id)) * smoothstep(0.08, 0.3, y) * (0.6 + 0.4 * sin(uTime * 2.0 + h(id + 1.0) * 30.0));
  c += vec3(0.85, 0.92, 1.0) * st * 0.7 * smoothstep(0.35, 0.0, length(fract(sp) - 0.5));
  c = mix(c, vec3(0.025, 0.04, 0.05), smoothstep(0.0, -0.2, y));
  gl_FragColor = vec4(c, 1.0); }`;

function makeCampus(root) {
  const own = [];
  // 草地 + 小路（一张贴图）
  const gt = textTex(512, 512, (c, w, h) => { c.fillStyle = '#0d1a14'; c.fillRect(0, 0, w, h); for (let i = 0; i < 3000; i++) { c.fillStyle = hash(i) > .5 ? 'rgba(40,80,60,.25)' : 'rgba(0,0,0,.2)'; c.fillRect(hash(i * 3.1) * w, hash(i * 7.3) * h, 3, 3); } c.strokeStyle = '#3a4448'; c.lineWidth = 22; c.beginPath(); c.moveTo(0, h * .62); c.bezierCurveTo(w * .3, h * .5, w * .6, h * .78, w, h * .58); c.stroke(); c.beginPath(); c.moveTo(w * .5, 0); c.bezierCurveTo(w * .45, h * .3, w * .58, h * .5, w * .52, h); c.stroke(); });
  gt.wrapS = gt.wrapT = THREE.RepeatWrapping; gt.repeat.set(3, 3); own.push(gt);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(420, 420), new THREE.MeshBasicMaterial({ map: gt, color: '#a8b8b0' })); ground.rotation.x = -Math.PI / 2; ground.position.y = -.42; root.add(ground);
  // 楼：一圈低矮的实验楼
  const L = [], add = (x, z, w, d, top, warm = 0) => L.push([x, z, w, d, top, warm]);
  for (let i = 0; i < 26; i++) { const a = -Math.PI * 1.02 + i / 26 * Math.PI * 1.04 + (hash(i * 2.3) - .5) * .08, r = 70 + hash(i * 7.7) * 70; add(Math.cos(a) * r, Math.sin(a) * r * .9 - 8, 12 + hash(i * 8.3) * 18, 8 + hash(i * 9.1) * 12, 6 + hash(i * 1.9) * 10, hash(i * 4.4) > .6 ? 1 : 0); }
  for (let i = 0; i < 8; i++) add(-42 - hash(i) * 20, -10 + i * 8 + hash(i * 3) * 4, 8 + hash(i * 5) * 8, 6 + hash(i * 6) * 6, 5 + hash(i * 7) * 7, hash(i * 9) > .5 ? 1 : 0);
  add(-8, -120, 16, 16, 26, 1);   // 远处带钟的老楼
  const BOT = -.4, g = new THREE.BoxGeometry(1, 1, 1); g.translate(0, .5, 0);
  const n = L.length, info = new Float32Array(n * 4);
  const m = new THREE.ShaderMaterial({ vertexShader: BLD_VS, fragmentShader: BLD_FS, uniforms: { uTime: { value: 0 } } });
  const mesh = new THREE.InstancedMesh(g, m, n), o = new THREE.Object3D();
  L.forEach(([x, z, w, d, top, warm], i) => { o.position.set(x, BOT, z); o.rotation.y = Math.atan2(x, z) + Math.PI; o.scale.set(w, top - BOT, d); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); info.set([hash(i * 1.7) * 9, .25 + hash(i * 2.9) * .3, warm, top], i * 4); });
  g.setAttribute('aInfo', new THREE.InstancedBufferAttribute(info, 4)); mesh.frustumCulled = false; root.add(mesh);
  // 钟楼尖顶 + 钟面
  const spire = new THREE.Mesh(new THREE.ConeGeometry(6, 12, 4), new THREE.MeshBasicMaterial({ color: '#0d171c' })); spire.position.set(-8, 32, -120); spire.rotation.y = Math.PI / 4; root.add(spire);
  const clock = new THREE.Mesh(new THREE.CircleGeometry(1.6, 24), new THREE.MeshBasicMaterial({ color: '#3a5a5e' })); clock.position.set(-8, 21, -111.9); root.add(clock);
  // 树（树冠 + 树干合成一个几何，实例化）
  const tg = new THREE.IcosahedronGeometry(1, 1); tg.scale(1, 1.15, 1); tg.translate(0, 2.6, 0);
  const trunk = new THREE.CylinderGeometry(.14, .2, 2, 6); trunk.translate(0, 1, 0);
  const T1 = new THREE.InstancedMesh(tg, new THREE.MeshLambertMaterial({ color: '#12261f' }), 70), T2 = new THREE.InstancedMesh(trunk, new THREE.MeshLambertMaterial({ color: '#2a2018' }), 70);
  let k = 0; for (let i = 0; i < 140 && k < 70; i++) { const a = hash(i * 3.3) * TAU, r = 26 + hash(i * 5.1) * 40, x = Math.cos(a) * r, z = Math.sin(a) * r * .8 - 2; if (z > 12 && Math.abs(x) < 24) continue; if (z < -9 && Math.abs(x) < 30 && r < 50) continue; const s = .9 + hash(i * 7.9) * 1.1; o.position.set(x, -.4, z); o.rotation.set(0, hash(i) * 6, 0); o.scale.setScalar(s); o.updateMatrix(); T1.setMatrixAt(k, o.matrix); T2.setMatrixAt(k, o.matrix); k++; }
  T1.count = T2.count = k; for (const t of [T1, T2]) { t.frustumCulled = false; root.add(t); }
  // 路灯（灯杆 + 发光灯头）
  const pole = new THREE.InstancedMesh(new THREE.CylinderGeometry(.06, .08, 4.2, 6).translate(0, 2.1, 0), new THREE.MeshBasicMaterial({ color: '#1a2226' }), 16);
  const head = new THREE.InstancedMesh(new THREE.SphereGeometry(.16, 8, 6).translate(0, 4.3, 0), new THREE.MeshBasicMaterial({ color: '#b8a888' }), 16);
  for (let i = 0; i < 16; i++) { const a = -Math.PI * .95 + i / 16 * Math.PI * .9, r = 30 + (i % 2) * 8; o.position.set(Math.cos(a) * r, -.4, Math.sin(a) * r * .8); o.rotation.set(0, 0, 0); o.scale.setScalar(1); o.updateMatrix(); pole.setMatrixAt(i, o.matrix); head.setMatrixAt(i, o.matrix); }
  for (const t of [pole, head]) { t.frustumCulled = false; t.visible = false; root.add(t); }   // 路灯在全景里像天上飘的小白点：先不显示
  const sky = new THREE.Mesh(new THREE.SphereGeometry(260, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { uTime: { value: 0 } }, vertexShader: `varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`, fragmentShader: SKY_FS }));
  sky.renderOrder = -1; sky.frustumCulled = false; root.add(sky);
  return { mesh, m, sky, ground, T1, T2, pole, head, own, all: [mesh, sky, ground, T1, T2, pole, head, spire, clock] };
}

// ---------------------------------------------------------------------------------------------
// 流动槽 LED 地砖（标志道具 #2）：8 条 lane、六边形纳米孔、簇按测序四色一闪一闪、扫描条走过去；有基因档案时 lane 里亮出那个基因的符号。示意，不是数据。
// ---------------------------------------------------------------------------------------------
const FC_W = 6.0, FC_D = 1.3, FC_X = 2.05, FC_Z = 3.3;   // 过道里偏右一点：Dodo 和他的屏不挡住它
const FC_FS = `
uniform float uTime, uActive, uHasSym; uniform sampler2D uSym; varying vec2 vUv;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main(){
  vec2 P = vec2(vUv.x * ${FC_W.toFixed(2)}, vUv.y * ${FC_D.toFixed(2)});
  vec2 hb = vec2(${(FC_W / 2).toFixed(2)}, ${(FC_D / 2).toFixed(2)}), q = abs(P - hb) - hb + 0.12; float sd = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.12;
  if (sd > 0.0) discard;
  vec3 c = vec3(0.012, 0.03, 0.045);
  float frameL = smoothstep(-0.05, -0.035, sd);
  float lv = (vUv.y - 0.1) / 0.8, li = floor(lv * 8.0), lf = fract(lv * 8.0);
  float inLane = step(0.0, lv) * step(lv, 1.0) * step(0.1, lf) * step(lf, 0.9) * step(0.04, vUv.x) * step(vUv.x, 0.96);
  // 六边形纳米孔
  vec2 p = P / 0.034, r = vec2(1.0, 1.7320508), hh = r * 0.5;
  vec2 a = mod(p, r) - hh, b = mod(p - hh, r) - hh, g = dot(a, a) < dot(b, b) ? a : b, id = p - g;
  float well = smoothstep(0.34, 0.2, length(g));
  float speed = 0.5 + uActive * 1.6, cyc = floor(uTime * speed + h(id) * 0.3);
  float occ = step(0.28, h(id + 0.37));
  float bsel = h(id + cyc * 1.37);
  vec3 bc = bsel < 0.25 ? vec3(0.36, 0.89, 0.54) : bsel < 0.5 ? vec3(0.35, 0.66, 1.0) : bsel < 0.75 ? vec3(1.0, 0.85, 0.29) : vec3(1.0, 0.35, 0.35);
  float sx = fract(uTime * (0.045 + uActive * 0.12));
  float dx = vUv.x - sx; if (dx < 0.0) dx += 1.0;
  float imaged = exp(-dx * 9.0);
  float flash = 1.0 - fract(uTime * speed + h(id) * 0.3);
  float sym = uHasSym * texture2D(uSym, vec2(vUv.x, vUv.y)).r;
  vec3 cl = bc * occ * (0.18 + 0.85 * imaged + 0.25 * flash * uActive);
  cl = mix(cl * (1.0 - 0.6 * uHasSym), vec3(0.8, 1.0, 0.96) * (1.1 + 0.25 * flash), sym);
  c += cl * well * inLane;
  c += vec3(0.12, 0.6, 0.55) * inLane * (1.0 - well) * 0.03;
  c += vec3(0.25, 0.9, 0.8) * exp(-pow((vUv.x - sx) * 80.0, 2.0)) * 0.35 * step(0.06, vUv.y) * step(vUv.y, 0.94);   // 扫描条
  c = mix(c, vec3(0.62, 0.68, 0.7), frameL);                                                                      // 不锈钢包边
  c += vec3(0.25, 0.88, 0.78) * exp(-pow((sd + 0.035) / 0.004, 2.0)) * 0.8;
  gl_FragColor = vec4(c, 1.0);
}`;
function makeFlowCell(root, x, z) {
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 192; const tex = new THREE.CanvasTexture(cv);
  const m = new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 }, uActive: { value: 0 }, uHasSym: { value: 0 }, uSym: { value: tex } }, vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`, fragmentShader: FC_FS });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(FC_W, FC_D), m); mesh.rotation.x = -Math.PI / 2; mesh.position.set(x, .016, z); mesh.receiveShadow = false; root.add(mesh);
  const setSym = s => { const c = cv.getContext('2d'); c.fillStyle = '#000'; c.fillRect(0, 0, 1024, 192); if (s) { c.fillStyle = '#fff'; let px = 150; c.font = `800 ${px}px "Avenir Next Condensed","Avenir Next",sans-serif`; while (c.measureText(s).width > 900 && px > 40) { px -= 10; c.font = `800 ${px}px "Avenir Next Condensed","Avenir Next",sans-serif`; } c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s, 512, 104); } tex.needsUpdate = true; m.uniforms.uHasSym.value = s ? 1 : 0; };
  setSym('');
  return { mesh, m, tex, setSym };
}

// ---------------------------------------------------------------------------------------------
// 显微镜成像圆屏（标志道具 #5）：程序生成的活细胞（细胞核 DAPI 蓝、细胞骨架 GFP 绿、线粒体红、偶尔分裂期染色体品红），慢慢漂。示意，标 ILLUSTRATIVE。
// ---------------------------------------------------------------------------------------------
const CELL_FS = `
uniform float uTime, uZoom; varying vec2 vUv;
vec2 h2(vec2 p){ p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453); }
float h1(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }
void main(){
  vec2 q = (vUv - 0.5) * 2.0; float rr = length(q); if (rr > 1.0) discard;
  vec2 p = q * uZoom + vec2(uTime * 0.012, uTime * 0.007), ip = floor(p), fp = fract(p);
  vec3 col = vec3(0.004, 0.008, 0.01) + vec3(0.0, 0.02, 0.012) * vn(q * 6.0);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 g = vec2(float(i), float(j)), id = ip + g, o = h2(id); o = 0.18 + 0.64 * o + 0.05 * sin(uTime * 0.2 + 6.2831 * o);
    vec2 r = g + o - fp; float hc = h1(id);
    if (hc > 0.1) {
      float d = length(r), ang = atan(r.y, r.x);
      float rad = 0.31 + 0.08 * hc + 0.06 * sin(ang * 3.0 + hc * 20.0) + 0.035 * sin(ang * 5.0 + hc * 7.0);
      float cyto = smoothstep(rad, rad - 0.05, d);
      vec2 dir = vec2(cos(hc * 6.2831), sin(hc * 6.2831));
      float fib = pow(0.5 + 0.5 * sin(dot(r, vec2(-dir.y, dir.x)) * 120.0 + vn(r * 7.0 + hc * 9.0) * 5.0), 10.0);
      float cortex = smoothstep(rad - 0.09, rad - 0.02, d) * cyto;
      col += vec3(0.12, 0.85, 0.32) * (cyto * (0.06 + 0.3 * fib * smoothstep(0.06, 0.28, d)) + cortex * 0.28);
      float mit = step(0.9, hc), nr = 0.14 + 0.04 * hc, ne = length(r * vec2(1.0, 1.25 - 0.3 * hc));
      float nuc = smoothstep(nr, nr - 0.025, ne) * (1.0 - mit), grain = 0.65 + 0.35 * vn(r * 45.0 + hc * 10.0);
      col = mix(col, vec3(0.22, 0.42, 1.0) * 1.25 * grain, nuc * 0.95);
      float plate = smoothstep(0.03, 0.0, abs(dot(r, dir))) * smoothstep(0.16, 0.07, d) * mit;
      col += vec3(1.0, 0.3, 0.8) * plate * (0.7 + 0.5 * vn(r * 30.0 + uTime));
      vec2 mp = r * 26.0; float mito = step(0.84, h1(floor(mp) + id * 3.0)) * smoothstep(0.38, 0.1, length(fract(mp) - 0.5)) * cyto * (1.0 - nuc) * smoothstep(nr + 0.02, nr + 0.1, d);
      col += vec3(1.0, 0.22, 0.18) * mito * 0.55;
    }
  }
  col *= smoothstep(1.0, 0.86, rr);
  col += vec3(0.25, 0.9, 0.8) * smoothstep(0.985, 1.0, rr) * 0.5;
  gl_FragColor = vec4(col, 1.0);
}`;
function makeImaging(root, I) {
  const m = new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 }, uZoom: { value: 3.2 } }, vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`, fragmentShader: CELL_FS });
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(I.r, 64), m); mesh.rotation.y = Math.PI / 2; mesh.position.set(I.x + .03, I.y, I.z); root.add(mesh);
  return { mesh, m };
}

// ---------------------------------------------------------------------------------------------
// 上空全息（标志道具 #3）：悬在上空大屏中间那一栏前面。平时 = DNA 双螺旋；查完基因、AlphaFold 有结构 = 那个蛋白（CA 走线做成管子：螺旋粗、折叠片扁，按 pLDDT 着色）
// ---------------------------------------------------------------------------------------------
function holoMat(extra = 0.35) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .42, metalness: .05 });
  m.customProgramCacheKey = () => 'genelab-holo-' + extra.toFixed(2);
  m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n totalEmissiveRadiance += vColor.rgb * ${extra.toFixed(2)};`); };
  return m;
}
function makeHelix() {
  const g = new THREE.Group(), Hh = 2.3, R = .44, N = 22, turns = 2.3;
  const pts = s => { const P = []; for (let k = 0; k <= 160; k++) { const u = k / 160, a = u * turns * TAU + s * Math.PI * .78; P.push(V(Math.cos(a) * R, -Hh / 2 + u * Hh, Math.sin(a) * R)); } return new THREE.CatmullRomCurve3(P); };
  for (const [s, col] of [[0, '#3fe0c8'], [1, '#eef6f4']]) { const tg = new THREE.TubeGeometry(pts(s), 200, .05, 8); const n = tg.attributes.position.count, cc = new Float32Array(n * 3), C = new THREE.Color(col); for (let i = 0; i < n; i++) C.toArray(cc, i * 3); tg.setAttribute('color', new THREE.BufferAttribute(cc, 3)); g.add(new THREE.Mesh(tg, holoMat(.45))); }
  const pairs = [['#5be38a', '#ff5a5a'], ['#ff5a5a', '#5be38a'], ['#5aa8ff', '#ffd84a'], ['#ffd84a', '#5aa8ff']];
  const rg = new THREE.CylinderGeometry(.028, .028, 1, 6); rg.rotateZ(Math.PI / 2); rg.translate(.5, 0, 0);
  { const n = rg.attributes.position.count, cc = new Float32Array(n * 3).fill(1); rg.setAttribute('color', new THREE.BufferAttribute(cc, 3)); }
  const im = new THREE.InstancedMesh(rg, holoMat(.5), N * 2), o = new THREE.Object3D();
  for (let i = 0; i < N; i++) { const u = (i + .5) / N, a1 = u * turns * TAU, a2 = a1 + Math.PI * .78, y = -Hh / 2 + u * Hh, p1 = V(Math.cos(a1) * R, y, Math.sin(a1) * R), p2 = V(Math.cos(a2) * R, y, Math.sin(a2) * R), mid = p1.clone().add(p2).multiplyScalar(.5), pr = pairs[Math.floor(hash(i * 3.7) * 4)];
    for (const [k, a, b] of [[0, p1, mid], [1, p2, mid]]) { o.position.copy(a); const d = b.clone().sub(a); o.scale.set(d.length() - .02, 1, 1); o.rotation.set(0, -Math.atan2(d.z, d.x), 0); o.updateMatrix(); im.setMatrixAt(i * 2 + k, o.matrix); im.setColorAt(i * 2 + k, new THREE.Color(pr[k])); } }
  g.add(im);
  return g;
}
// AlphaFold 结构 → 卡通管子
function makeProtein(st) {
  const n = st.n, ca = st.ca, pl = st.plddt, ss = st.ss || '';
  const P = []; for (let i = 0; i < n; i++) P.push(V(ca[i * 3], ca[i * 3 + 1], ca[i * 3 + 2]));
  const conf = P.filter((_, i) => pl[i] >= 70), basis = conf.length >= 20 ? conf : P;
  const c0 = basis.reduce((a, p) => a.add(p), V(0, 0, 0)).multiplyScalar(1 / basis.length);
  const dc = basis.map(p => p.distanceTo(c0)).sort((a, b) => a - b), p95 = dc[Math.floor(dc.length * .95)] || 10, dmax = Math.max(...P.map(p => p.distanceTo(c0)));
  const sc = Math.min(1.2 / p95, 1.7 / dmax);
  const W = P.map(p => p.clone().sub(c0).multiplyScalar(sc));
  const curve = new THREE.CatmullRomCurve3(W, false, 'centripetal');
  const m = n > 900 ? 2 : n > 400 ? 3 : 4, S = (n - 1) * m, RS = 8;
  const F = curve.computeFrenetFrames(S, false);
  const tgt = i => { const c = ss[i]; return c === 'H' ? [.06, .06] : c === 'E' ? [.075, .02] : [.022, .022]; };
  const rad = []; for (let k = 0; k <= S; k++) { const ri = Math.min(n - 1, Math.round(k / m)); rad.push(tgt(ri)); }
  for (let pass = 0; pass < 3; pass++) for (let k = 1; k < S; k++) rad[k] = [(rad[k - 1][0] + rad[k][0] * 2 + rad[k + 1][0]) / 4, (rad[k - 1][1] + rad[k][1] * 2 + rad[k + 1][1]) / 4];
  const pos = new Float32Array((S + 1) * RS * 3), nor = new Float32Array((S + 1) * RS * 3), col = new Float32Array((S + 1) * RS * 3), idx = [];
  const cc = AF_COL.map(c => new THREE.Color(c)), pt = new THREE.Vector3(), nv = new THREE.Vector3();
  for (let k = 0; k <= S; k++) {
    curve.getPoint(k / S, pt); const N = F.normals[k], B = F.binormals[k], [a, b] = rad[k], ri = Math.min(n - 1, Math.round(k / m)), C = cc[afBand(pl[ri])];
    for (let j = 0; j < RS; j++) { const th = j / RS * TAU, cs = Math.cos(th), sn = Math.sin(th), o = (k * RS + j) * 3;
      nv.copy(N).multiplyScalar(cs * a).addScaledVector(B, sn * b); pos[o] = pt.x + nv.x; pos[o + 1] = pt.y + nv.y; pos[o + 2] = pt.z + nv.z;
      nv.copy(N).multiplyScalar(cs / a).addScaledVector(B, sn / b).normalize(); nor[o] = nv.x; nor[o + 1] = nv.y; nor[o + 2] = nv.z; C.toArray(col, o); }
  }
  for (let k = 0; k < S; k++) for (let j = 0; j < RS; j++) { const a = k * RS + j, b = k * RS + (j + 1) % RS, c = a + RS, d = b + RS; idx.push(a, c, b, b, c, d); }
  const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(pos, 3)); G.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); G.setAttribute('color', new THREE.BufferAttribute(col, 3)); G.setIndex(idx);
  return new THREE.Mesh(G, holoMat(.4));
}

// 手上的小道具（crowd.js 的 props 接口）：书 → 实验记录本（黑白大理石纹封面）、茶杯 → 实验室马克杯、报纸 → 打印出来的论文、画纸 → 坐标纸上手绘的质粒图谱
function makeHandProps() {
  const m = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: .7, ...o });
  const book = new THREE.Group();
  { const pg = textTex(128, 96, (c, w, h) => { c.fillStyle = '#fbfaf6'; c.fillRect(0, 0, w, h); c.strokeStyle = 'rgba(90,168,255,.35)'; for (let y = 14; y < h; y += 9) { c.beginPath(); c.moveTo(4, y); c.lineTo(w - 4, y); c.stroke(); } c.fillStyle = '#14262a'; c.font = '600 10px sans-serif'; c.fillText('Exp. 42 · PCR', 8, 11); c.strokeStyle = '#1b8a7a'; c.lineWidth = 2; c.strokeRect(70, 40, 46, 40); for (let i = 0; i < 5; i++) { c.fillStyle = '#14262a'; c.fillRect(74 + i * 9, 50 + (i % 3) * 8, 5, 3); } });
    const cov = textTex(64, 64, (c, w, h) => { c.fillStyle = '#16181c'; c.fillRect(0, 0, w, h); for (let i = 0; i < 160; i++) { c.fillStyle = hash(i) > .5 ? '#eef2f1' : '#3a3f45'; c.fillRect(hash(i * 3) * w, hash(i * 7) * h, 3 + hash(i) * 5, 2 + hash(i * 2) * 4); } });
    book.add(new THREE.Mesh(new THREE.BoxGeometry(1.25, .9, .05), m('#ffffff', { map: cov })));
    for (const sx of [-1, 1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(.58, .82), m('#ffffff', { map: pg, roughness: .9 })); p.position.set(sx * .31, 0, .03); p.rotation.y = -sx * .18; book.add(p); } }
  const mug = new THREE.Group();
  { const w = m('#eef2f1', { roughness: .3 }); mug.add(new THREE.Mesh(new THREE.CylinderGeometry(.13, .12, .2, 14), w)); const band = new THREE.Mesh(new THREE.CylinderGeometry(.132, .122, .05, 14), m('#3fe0c8')); mug.add(band); const cf = new THREE.Mesh(new THREE.CylinderGeometry(.115, .115, .01, 14), m('#4a2a14')); cf.position.y = .09; mug.add(cf); const hd = new THREE.Mesh(new THREE.TorusGeometry(.06, .02, 6, 12), w); hd.position.x = .15; mug.add(hd); }
  const paper = new THREE.Group();
  { const pt = textTex(256, 192, (c, w, h) => { c.fillStyle = '#fbfaf6'; c.fillRect(0, 0, w, h); c.fillStyle = '#14262a'; c.font = '700 15px Georgia,serif'; c.fillText('A predicted structure of', 12, 24); c.fillText('a tumour suppressor', 12, 42); c.fillStyle = '#8a9498'; c.fillRect(12, 50, 150, 3); for (let i = 0; i < 9; i++) c.fillRect(12, 64 + i * 13, 104, 5); c.strokeStyle = '#1b8a7a'; c.lineWidth = 2; c.strokeRect(128, 62, 116, 74); c.strokeStyle = '#0053D6'; c.beginPath(); for (let k = 0; k < 30; k++) { const x = 134 + k * 3.6, y = 99 + Math.sin(k * .8) * 20; k ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke(); c.fillStyle = '#8a9498'; for (let i = 0; i < 3; i++) c.fillRect(128, 146 + i * 13, 116, 5); });
    const p = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.25), m('#ffffff', { map: pt, side: THREE.DoubleSide, roughness: .95 })); p.position.z = .004; paper.add(p); }
  const sketch = new THREE.Group();
  { const pt = textTex(128, 96, (c, w, h) => { c.fillStyle = '#f7f6f0'; c.fillRect(0, 0, w, h); c.strokeStyle = 'rgba(63,160,150,.3)'; c.lineWidth = 1; for (let x = 0; x < w; x += 8) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); } for (let y = 0; y < h; y += 8) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
      c.strokeStyle = '#14262a'; c.lineWidth = 3; c.beginPath(); c.arc(64, 50, 30, 0, TAU); c.stroke(); for (const [a0, a1, col] of [[.2, 1.4, '#ff5a5a'], [2.0, 3.2, '#5aa8ff'], [3.8, 4.6, '#5be38a']]) { c.strokeStyle = col; c.lineWidth = 7; c.beginPath(); c.arc(64, 50, 30, a0, a1); c.stroke(); } c.fillStyle = '#14262a'; c.font = '700 10px sans-serif'; c.textAlign = 'center'; c.fillText('pDODO', 64, 54); });
    const p = new THREE.Mesh(new THREE.PlaneGeometry(.8, .6), m('#ffffff', { map: pt, roughness: .9 })); p.position.z = .005; sketch.add(p); }
  return { book, mug, paper, sketch };
}
// 纸飞机化身「样品单」：白纸折的飞机，翼尖一道青绿（像样品管的彩色标签）
function formGeo() {
  const k = 1.45, N = [0, 0, .26 * k], L = [-.2 * k, .035 * k, -.2 * k], R = [.2 * k, .035 * k, -.2 * k], BK = [0, 0, -.22 * k], K = [0, -.075 * k, -.18 * k];
  const tri = [N, BK, L, N, R, BK, N, K, BK];
  const wht = [.93, .95, .94], tl = [.25, .88, .78], cols = [wht, wht, tl, wht, tl, wht, wht, wht, wht];
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(tri.flat(), 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cols.flat(), 3)); g.computeVertexNormals(); return g;
}

// ---------------------------------------------------------------------------------------------
// 环境声：冰箱 / 通风的低频嗡鸣 + 移液枪咔哒 + 台式离心机偶尔转一阵 + 很偶尔一声仪器完成的「叮」（全部现场合成）
// ---------------------------------------------------------------------------------------------
function chime(ac, out, t, gain = .04) { for (const [f, d] of [[1318.5, 1.4], [1975.5, 1.0]]) { const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(g).connect(out); o.start(t); o.stop(t + d + .1); t += .12; } }
let AMBX = null;
function ambience(ac, out) {
  const nodes = [], timers = [], now = ac.currentTime;
  const noise = (() => { const n = ac.sampleRate * 4, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0); let b0 = 0, b1 = 0, b2 = 0; for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; b0 = .99765 * b0 + w * .099; b1 = .963 * b1 + w * .2965; b2 = .57 * b2 + w * 1.0526; d[i] = (b0 + b1 + b2 + w * .1848) * .18; } return b; })();
  // 嗡鸣：两组低频（压缩机）+ 低通噪声（通风）
  for (const [f, g] of [[58, .03], [116, .012], [174, .006]]) { const o = ac.createOscillator(), gg = ac.createGain(); o.frequency.value = f; gg.gain.value = g; o.connect(gg).connect(out); o.start(now); nodes.push(o); const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = .07 + Math.random() * .05; lg.gain.value = g * .4; l.connect(lg).connect(gg.gain); l.start(now); nodes.push(l); }
  { const src = ac.createBufferSource(); src.buffer = noise; src.loop = true; const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 600; const gg = ac.createGain(); gg.gain.value = .28; src.connect(lp).connect(gg).connect(out); src.start(now); nodes.push(src); }
  // 移液枪：吸一下 + 打两下
  const pip = () => { const t0 = ac.currentTime + .02, pan = ac.createStereoPanner ? ac.createStereoPanner() : null; if (pan) { pan.pan.value = Math.random() * 1.4 - .7; pan.connect(out); }
    for (const [dt, f, gn] of [[0, 1800, .05], [.45, 2600, .06], [.62, 2600, .05]]) { const t = t0 + dt, s = ac.createBufferSource(); s.buffer = noise; const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = 3; const g = ac.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gn, t + .002); g.gain.exponentialRampToValueAtTime(.0001, t + .04); s.connect(bp).connect(g).connect(pan || out); s.start(t, Math.random() * 3, .06); }
    timers[0] = setTimeout(pip, 2500 + Math.random() * 6000); };
  // 离心机：转速升起来 → 稳住 → 降下来（锯齿波 + 低通，频率跟着转速走）
  const fuge = () => { const t = ac.currentTime + .05, o = ac.createOscillator(), lp = ac.createBiquadFilter(), g = ac.createGain(); o.type = 'sawtooth'; lp.type = 'lowpass'; lp.frequency.value = 900;
    o.frequency.setValueAtTime(30, t); o.frequency.exponentialRampToValueAtTime(420, t + 5); o.frequency.setValueAtTime(420, t + 11); o.frequency.exponentialRampToValueAtTime(30, t + 16);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.008, t + 2); g.gain.setValueAtTime(.008, t + 13); g.gain.linearRampToValueAtTime(0, t + 16.5);
    o.connect(lp).connect(g).connect(out); o.start(t); o.stop(t + 17); timers[1] = setTimeout(fuge, 45000 + Math.random() * 50000); };
  const ding = () => { chime(ac, out, ac.currentTime + .05, .02); timers[2] = setTimeout(ding, 70000 + Math.random() * 60000); };
  timers[0] = setTimeout(pip, 1500); timers[1] = setTimeout(fuge, 9000); timers[2] = setTimeout(ding, 30000);
  AMBX = { ac, out };
  return { stop() { AMBX = null; timers.forEach(clearTimeout); for (const n of nodes) try { n.stop(); } catch { } } };
}

// ---------------------------------------------------------------------------------------------
// 外观
// ---------------------------------------------------------------------------------------------
const LOOK = {
  background: '#0b1622', exposure: .98, bloom: { strength: .3, radius: .42, threshold: .8 }, fog: null,
  hemi: ['#cfe4e8', '#2a3438', 1.25], key: ['#eaf6ff', 1.45, [-12, 18, 8]],     // 冷白顶光从左上方打下来
  fill: ['#9fe8e0', .55, [4, 9, -14]],                                          // 淡青逆光：给人物和台沿描一道边
  points: [
    { color: '#3fe0c8', intensity: 7, distance: 7, pos: [4.85, 2.2, -5.2] },     // 测序仪排的青绿灯条
    { color: '#8a6cff', intensity: 4, distance: 3.6, pos: [-10.9, 1.6, 5.45] },    // 生物安全柜里的紫外
    { color: '#8fd3ff', intensity: 4.5, distance: 5.5, pos: [9.8, 2.4, -5.3] },    // 冷冻区冰蓝
    { color: '#3fe0c8', intensity: 3.2, distance: 4.2, pos: [-11.0, 2.45, 2.15] }, // 成像圆屏
    { name: 'council', color: '#d8f4f0', intensity: 3, distance: 8, pos: [-8.35, 3.9, -4.6] },   // 二楼参谋席
    { color: '#ffd2a0', intensity: 5.5, distance: 7.5, pos: [3.4, 2.4, 5.8] },     // 休息区暖光
    { color: '#fff2dc', intensity: 3.5, distance: 5.5, pos: [-1.6, 2.2, 6.8] },    // Dodo 的台灯
    { color: '#e8f8ff', intensity: 7, distance: 9, pos: [-1.0, 3.4, .6] },         // 创作排头顶一盏冷白
  ],
};
const NEUTRAL = { background: '#1a1d22', exposure: 1.0, bloom: { strength: 0, radius: .4, threshold: 1 }, fog: null, hemi: ['#ffffff', '#666a70', 1.6], key: ['#ffffff', 1.6], fill: ['#ffffff', .4], points: [] };
const helixIcon = (c, x, y, r) => { for (const s of [1, -1]) { c.beginPath(); for (let k = 0; k <= 24; k++) { const u = k / 24, yy = y - r + u * 2 * r, xx = x + s * Math.sin(u * TAU) * r * .5; k ? c.lineTo(xx, yy) : c.moveTo(xx, yy); } c.stroke(); } for (let i = 1; i < 6; i++) { const u = i / 6, yy = y - r + u * 2 * r, xx = Math.sin(u * TAU) * r * .5; c.beginPath(); c.moveTo(x - xx, yy); c.lineTo(x + xx, yy); c.stroke(); } };

const S = {
  id: 'genelab', name: 'Genome Lab',
  icon: svg('<path d="M7 3c0 6 10 6 10 12s-10 6-10 6M17 3c0 6-10 6-10 12s10 6 10 6"/><path d="M8.5 6h7M8.5 18h7M10 9.5h4M10 14.5h4"/>'),
  accent: '#3fe0c8', shift: 'GENOME LAB · BUILDING G',
  tone: { dark: true, holoGlass: true },   // 仪器屏是实物：深色玻璃底 + 普通混合
  look: STAGE === 'gray' || STAGE === 'dress' ? NEUTRAL : LOOK,
  ui: { bodyBg: '#0b1622', vars: { '--c-bg': 'rgba(8,18,22,.86)', '--c-bg2': 'rgba(12,24,28,.93)', '--c-line': 'rgba(63,224,200,.36)', '--c-line2': 'rgba(255,90,90,.38)', '--c-cyan': '#3fe0c8', '--c-pink': '#ff6fa8', '--c-gold': '#ffd84a', '--c-green': '#5be38a', '--c-text': '#e8f4f2', '--c-dim': 'rgba(232,244,242,.56)' } },
  orbs: { form: 0, cols: ['#5be38a', '#ff5a5a', '#5aa8ff'], cols2: ['#c8ffd8', '#ffc0c0', '#c8e2ff'], size: .06, gain: .44, hub: '#ffd84a' },   // 「核苷酸」：A 绿 / T 红 / C 蓝，核心 G 黄
  mail: { makeGeo: formGeo, emissive: '#3fe0c8', emissiveIntensity: .12, roughness: .6, metalness: 0, trail: [.25, .88, .78] },   // 样品单折成的纸飞机
  labels: { ink: '#3fe0c8', ticker: ['#071014', '#3fe0c8'], glow: .5 },
  // 标签主题：标签打印机打的白色实验室标签 —— 白底、深色字、左边一道角色色细条、细边小圆角；亮起时闪两下
  tags: {
    style: 'panel', fam: 'Menlo,Monaco,"PingFang SC",monospace', titleFam: '"Avenir Next Condensed","DIN Condensed","PingFang SC",sans-serif', weight: 500, titleWeight: 700, scale: .9, padX: 8, padY: 5,
    fill: 'rgba(246,249,248,.95)', border: ['rgba(20,38,42,.35)', 1], radius: 4, cut: 0,
    ink: '#14262a', dim: 'rgba(20,38,42,.66)', titleInk: 'state', roleAccent: true,
    accent: 'bar', deco: null, motion: 'blink',
    states: { name: '#1b8a7a', work: '#0f8a78', done: '#1f8a4a', error: '#c8102e', call: '#b88a00', gold: '#b88a00', mail: '#2a6aa8', scene: '#2a6aa8', thought: '#6a52b8', chat: '#1b8a7a' },
    errBorder: 'rgba(200,16,46,.9)', track: 'rgba(20,38,42,.12)', lead: 'rgba(20,38,42,.45)',
    kinds: { name: { fill: 'rgba(240,246,245,.92)', titleInk: '#14262a' }, chat: { fill: 'rgba(255,255,255,.96)', ink: '#14262a', border: ['rgba(63,224,200,.8)', 1.5], fam: '"Avenir Next","PingFang SC",sans-serif', weight: 600, radius: 10 }, thought: { radius: 10 } },
    sym: { line: '#14262a', z: '#bafff2', note: '#3fe0c8', spark: '#ffd84a', bang: '#ff5a5a', sweat: '#5aa8ff' },
    badge: { fam: '"Avenir Next Condensed","DIN Condensed",sans-serif', px: 30, bg: 'rgba(246,249,248,.9)', ink: '#14262a', line: 'rgba(63,224,200,.6)', r: 4 },
  },
  stamp: { label: 'GENOME LAB', draw: (c, Sz) => drawStamp(c, Sz, { shape: 'circle', ink: '#1b8a7a', top: 'GENOME LAB · BUILDING G', bottom: 'DODO GENOMICS · NIGHT RUN', mid: 'GENOME LAB', midSize: .11, date: 'ACGT', icon: helixIcon }) },
  // 屏幕主题：实验室仪器 —— 白色注塑外壳 + 深色玻璃屏 + 底边青绿状态灯条（holo3d uTheme 5）；青绿标题、白字、数据四色
  screen: {
    frame: 'instrument', bob: 0, beams: false, chips: false,
    font: { round: '"Avenir Next","PingFang SC",sans-serif', sans: '"Avenir Next","PingFang SC",sans-serif', cond: '"Avenir Next Condensed","DIN Condensed","PingFang SC",sans-serif', mono: 'Menlo,Monaco,"PingFang SC",monospace' },
    C: { cyan: '#3fe0c8', white: '#e8f4f2', blue: '#5aa8ff', pink: '#ff6fa8', violet: '#b49cff', orange: '#ff9a4a', yellow: '#ffd84a', green: '#5be38a', red: '#ff5a5a' },
    MC: { cyan: '#3fe0c8', white: '#e8f4f2', blue: '#5aa8ff', pink: '#ff6fa8', violet: '#b49cff', orange: '#ff9a4a', yellow: '#ffd84a', green: '#5be38a', red: '#ff5a5a', dim: 'rgba(200,236,230,.6)' },
    pipe: { bg: ['#0b161a', '#060d10'], grid: 'rgba(63,224,200,.07)', title: '#3fe0c8', box: 'rgba(63,224,200,.10)', rail: '#1b8a7a', card: '#e8f4f2' },
  },
  props: { id: 'genelab', make: makeHandProps },
  keycaps: '#3fe0c8',
  keys: 'lab',   // 按键音：实验室硅胶键盘（很轻，keysound.js）
  float: null,
  ambience,
  async build(ctx) { return buildLab(ctx); },
};
export default S;

// ---------------------------------------------------------------------------------------------
// 搭建
// ---------------------------------------------------------------------------------------------
async function buildLab(ctx) {
  const { root, step } = ctx;
  const own = [];
  const SH = new THREE.Group(); root.add(SH);
  const snapO = o => { const r = o.rough ?? .6, mt = o.metal ?? 0; return { ...o, rough: r < .45 ? .3 : r < .75 ? .6 : .9, metal: mt > .4 ? .8 : 0 }; };
  const MC = new Map(), M = (col, o = {}) => { o = snapO(o); const k = col + JSON.stringify(o); if (!MC.has(k)) MC.set(k, std(col, o)); return MC.get(k); };
  const put = (m, x, y, z, p = SH) => { m.position.set(x, y, z); p.add(m); return m; };
  const box = (w, h, d, r, mat, x, y, z, p = SH) => put(rbox(w, h, d, r, typeof mat === 'string' ? M(mat) : mat), x, y, z, p);
  const cyl = (rt, rb, h, mat, x, y, z, seg = 16, p = SH) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), typeof mat === 'string' ? M(mat) : mat); m.castShadow = m.receiveShadow = true; return put(m, x, y, z, p); };
  const basic = c => new THREE.MeshBasicMaterial({ color: c });
  const W = ctx.rightWall;
  const nc = m => { m.castShadow = false; return m; };
  const OF = await buildGenelabFurniture(root, SH, { M, box, cyl, put, basic, step });
  const wallM = M('#c3cfcd', { rough: .7 }), sage = M('#5f8576', { rough: .75 }), sageD = M('#2f4a45', { rough: .6 }), steel = M('#aeb7bd', { rough: .3, metal: .8 }), trim = M('#c9d1d3', { rough: .55 });

  // ===== 地板：无缝地胶 + 前沿楼板切口 =====
  const ft = OF.floor(); own.push(ft);
  const deck = rbox(24.6, .4, 15.2, .06, new THREE.MeshStandardMaterial({ map: ft, roughness: .8 })); put(deck, 0, -.2, .3); deck.castShadow = false;
  nc(box(24.8, .12, .14, .03, sageD, 0, -.03, 7.9)); nc(box(24.8, .9, .3, .04, M('#9aa4a8', { rough: .9 }), 0, -.62, 7.95));
  await step();

  // ===== 墙：鼠尾草绿墙裙（0–1.0）+ 白墙 + 不锈钢扶手条 + 顶梁 =====
  const ZB = -7.2, TOPY = 5.3;
  { nc(box(24.6, 1.0, .16, .02, sage, 0, .5, ZB + .05)); nc(box(24.8, .06, .2, .02, steel, 0, 1.02, ZB + .05));
    nc(box(24.6, TOPY - 1.05, .12, .02, wallM, 0, (TOPY + 1.05) / 2, ZB));
    for (let i = 0; i <= 12; i++) nc(box(.025, TOPY - 1.1, .02, .005, trim, -12.3 + i * 2.05, (TOPY + 1.1) / 2, ZB + .07));
    nc(box(24.8, .22, .3, .04, sageD, 0, TOPY + .02, ZB + .02)); }
  // 侧墙：墙裙 + 白墙；上沿一条高窗（看得见外面的树梢和夜空）
  const WZ0 = -1.4, WZ1 = 7.8, WY0 = 3.85, WY1 = 4.95;
  const sideWall = sx => {
    const xw = sx * 12.3;
    nc(box(.16, 1.0, 15.2, .02, sage, xw, .5, .3)); nc(box(.2, .06, 15.4, .02, steel, xw, 1.02, .3));
    nc(box(.14, TOPY - 1.05, WZ0 - ZB, .02, wallM, xw, (TOPY + 1.05) / 2, (ZB + WZ0) / 2));
    nc(box(.14, WY0 - 1.05, WZ1 - WZ0, .02, wallM, xw, (WY0 + 1.05) / 2, (WZ0 + WZ1) / 2));
    nc(box(.12, TOPY - WY1, WZ1 - WZ0, .02, wallM, xw, (TOPY + WY1) / 2, (WZ0 + WZ1) / 2));
    for (let i = 0; i <= 8; i++) { const z = WZ0 + i * (WZ1 - WZ0) / 8; box(.14, WY1 - WY0, .08, .02, sageD, xw, (WY0 + WY1) / 2, z); }
    nc(box(.18, .06, WZ1 - WZ0, .02, sageD, xw, WY0, (WZ0 + WZ1) / 2)); nc(box(.18, .06, WZ1 - WZ0, .02, sageD, xw, WY1, (WZ0 + WZ1) / 2));
    nc(box(.2, .2, 15.2, .03, sageD, xw, TOPY + .02, .3));
    box(.2, TOPY + .1, .2, .03, sageD, xw, (TOPY + .1) / 2 - .05, 7.8);
  };
  sideWall(-1); if (W) sideWall(1);
  await step();

  // ===== 窗外：校园 =====
  const CAM = makeCampus(root); own.push(...CAM.own);
  await step();
  // ===== 流动槽 LED 地砖 + 显微镜成像圆屏 + 上空全息 =====
  const FC = makeFlowCell(root, FC_X, FC_Z); own.push(FC.tex);
  const IMGS = makeImaging(root, OF.IMG);
  const HOLO = new THREE.Group(), SPIN = new THREE.Group(); root.add(HOLO); HOLO.add(SPIN);
  { const [cx, cy, cz] = MEGA_AT.center, nrm = V(0, Math.sin(.3), Math.cos(.3)); HOLO.position.set(cx, cy, cz).addScaledVector(nrm, .95); HOLO.rotation.x = -.3; }
  const helix = makeHelix(); SPIN.add(helix);
  { const ht = textTex(256, 256, (c, w, h) => { const g = c.createRadialGradient(128, 128, 0, 128, 128, 128); g.addColorStop(0, 'rgba(63,224,200,.55)'); g.addColorStop(.5, 'rgba(63,224,200,.16)'); g.addColorStop(1, 'rgba(63,224,200,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h); }); own.push(ht);
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4), new THREE.MeshBasicMaterial({ map: ht, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); halo.position.z = -.5; halo.renderOrder = 6; HOLO.add(halo);
    const base = new THREE.Mesh(new THREE.TorusGeometry(.9, .02, 6, 48), new THREE.MeshBasicMaterial({ color: '#3fe0c8' })); base.rotation.x = Math.PI / 2; base.position.y = -1.32; HOLO.add(base); }
  // 墙面洗墙光：生物安全柜上方（紫外白）、测序仪排背后（青）、冰箱排背后（冰蓝）—— 一张径向渐变贴图、加法混合的薄片
  { const wt = textTex(256, 256, (c, w, h) => { const g = c.createRadialGradient(128, 40, 0, 128, 90, 200); g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(.4, 'rgba(255,255,255,.3)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h); }); own.push(wt);
    for (const [x, y, z, ry, w, h, col, op] of [[-12.2, 2.9, 5.45, Math.PI / 2, 2.8, 2.6, '#c8b8ff', .32], [4.85, 2.3, -7.12, 0, 5.6, 2.6, '#3fe0c8', .3], [9.83, 2.4, -7.12, 0, 3.8, 2.6, '#8fd3ff', .26], [-1.1, 2.6, -7.12, 0, 7.4, 2.0, '#d8f4f0', .12]]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: wt, color: col, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false })); m.position.set(x, y, z); m.rotation.y = ry; m.renderOrder = 1; root.add(m); } }
  let prot = null, protSt = null, protSym = '', swapT = -9, wantProt = null;
  await step();

  // ===== 合批 =====
  { const _b = new THREE.Box3(), _s = new THREE.Vector3(); SH.updateMatrixWorld(true); SH.traverse(o => { if (!o.isMesh || !o.castShadow) return; _b.setFromObject(o).getSize(_s); if (Math.max(_s.x, _s.y, _s.z) < .45) o.castShadow = false; }); }
  const stats = bake(SH);
  if (STAGE === 'gray') root.traverse(o => { if (!o.material) return; for (const m of Array.isArray(o.material) ? o.material : [o.material]) { if (m.map) { own.push(m.map); m.map = null; } if (m.color) m.color.set(m.isMeshBasicMaterial ? '#b8bcc2' : '#a8adb4'); if (m.vertexColors && !m.isShaderMaterial) m.vertexColors = false, m.needsUpdate = true; if (m.isShaderMaterial) o.visible = false; } });
  if (STAGE) { for (const o of CAM.all) o.visible = false; }

  // ===== 每帧 =====
  const A = OF.anim, STATIC = !!STAGE; let clock = 0, viewU = 0;
  const seqBase = new THREE.Color('#3fe0c8'), slotOn = new THREE.Color('#3fe0c8'), slotOff = new THREE.Color('#12302e'), slotHot = new THREE.Color('#bafff2');
  let lastSlot = -1, active = 0;
  function update(t, dt, env = {}) {
    clock = t;
    if (STATIC) return;
    CAM.m.uniforms.uTime.value = t; CAM.sky.material.uniforms.uTime.value = t;
    FC.m.uniforms.uTime.value = t; FC.m.uniforms.uActive.value += ((active ? 1 : 0) - FC.m.uniforms.uActive.value) * Math.min(1, (dt || .03) * 2);
    IMGS.m.uniforms.uTime.value = t;
    A.seq.forEach((m, i) => m.color.copy(seqBase).multiplyScalar(.55 + .45 * (.5 + .5 * Math.sin(t * 1.3 + i * 1.7))));
    A.freezer.forEach((m, i) => m.color.set(Math.sin(t * .8 + i * 2.1) > .97 ? '#ffffff' : '#5be38a'));
    if (A.uv) A.uv.opacity = .26 + .06 * Math.sin(t * 11.0) * Math.sin(t * 3.1);
    if (A.slots) { const k = Math.floor(t * 3) % 24; if (k !== lastSlot) { lastSlot = k; for (let i = 0; i < 24; i++) A.slots.setColorAt(i, i === k ? slotHot : (i * 7 + Math.floor(t / 8)) % 5 ? slotOn : slotOff); A.slots.instanceColor.needsUpdate = true; } }
    // 上空全息：慢慢转；换内容时缩下去再长出来
    SPIN.rotation.y = t * .25;
    if (wantProt !== null && t - swapT > .45) { applyProt(wantProt); wantProt = null; }
    const u = t - swapT, sc = u < .45 ? Math.max(.02, 1 - u / .45) : u < .9 ? Math.min(1, (u - .45) / .45) : 1; SPIN.scale.setScalar(sc);
  }
  function applyProt(d) {
    if (prot) { SPIN.remove(prot); prot.geometry.dispose(); prot.material.dispose(); prot = null; }
    protSt = d?.structure || null; protSym = d?.sym || '';
    if (protSt) { try { prot = makeProtein(protSt); SPIN.add(prot); } catch (e) { console.warn('protein mesh', e); prot = null; } }
    helix.visible = !prot;
    FC.setSym(protSym);
  }
  const LBL = { t: -99, text: '' };
  function onEvent(name, data) {
    if (name === 'protein') {   // 基因档案到了（或页面恢复时补一次）：{ sym, structure, af, ring }
      const key = (data?.sym || '') + '|' + (data?.structure?.n || 0) + '|' + (data?.af || '');
      if (key === onEvent.k) return; onEvent.k = key;
      wantProt = data || {}; swapT = clock;
      if (data?.ring) { LBL.t = clock; LBL.text = data.structure ? `STRUCTURE IN · ${data.sym} · ${data.af || 'AlphaFold'}` : `${data.sym || ''} · no AlphaFold model (无数据)`; if (AMBX) try { chime(AMBX.ac, AMBX.out, AMBX.ac.currentTime + .02, .05); } catch { } }
    } else if (name === 'geneRun') active = data?.on ? 1 : 0;
  }
  function labels(t) { const u = t - LBL.t; return u >= 0 && u < 4 && LBL.text ? [{ text: `🧬 ${LBL.text}`, p: HOLO.position.clone().add(V(0, -1.55, .2)), col: '#3fe0c8', a: Math.min(1, u * 4, (4 - u) * 2) }] : []; }
  // E 键：左墙成像圆屏 = 显微镜视野（圆屏在 x = -12.18，normal 朝屋里 +x）；F 键：俯视流动槽地砖
  const I = OF.IMG;
  const viewpoint = () => ({ center: V(I.x + .03, I.y, I.z), normal: V(1, 0, 0), r: I.r, fov: 40 });
  const viewpointF = () => ({ center: V(FC_X, .016, FC_Z), normal: V(0, 1, 0), r: .65, fov: 40 });
  const setView = u => { viewU = u; IMGS.m.uniforms.uZoom.value = 3.2 - u * .9; };
  const viewInfo = () => 'LIVE-CELL IMAGING · ILLUSTRATIVE (procedural cells, not data) · DAPI nuclei · GFP cytoskeleton · mitochondria · dividing cells';
  const viewInfoF = () => `FLOW CELL FLOOR · 8 LANES · ILLUSTRATIVE${protSym ? ` · spelling ${protSym}` : ''}`;
  function dispose() { own.forEach(t => t.dispose()); if (prot) { prot.geometry.dispose(); prot.material.dispose(); } }
  return { dyn: OF.dyn, stations: OF.stations, stats: { shell: stats }, update, onEvent, labels, dispose, viewpoint, viewpointF, setView, viewInfo, viewInfoF };
}
