// scenes/space.js — 太空「Orbital Watch」轨道值班舱。美术设定见 scenes/space-artbible.md。
// 剖开的空间站舱段：白色软包墙 + 灰甲板 + 蓝灰扶手 + 魔术贴 + 线缆；左舷窗看地球、右墙是气闸舱门；窗外黑空 + 慢转的地球 + 偶尔的卫星 / 流星。
// 家具、道具、屏幕全部换成太空版（space-furniture.js + 下面的屏幕主题）；工位位置沿用 STATIONS（键盘、走位、纸飞机航线都对得上）。
// 自查用：?stage=gray（白模）| dress（布景，中性光）| light（打光，无窗外 / 无动画）| 不写 = 完整版
import * as THREE from 'three';
import { bake, rbox, std, textTex, hash, drawStamp, svg } from './kit.js';
import { buildSpaceFurniture } from './space-furniture.js';
import { EARTH_GLSL, subsolar, latlon, orient, createEarthTextures } from './space-earth.js';
import { buildExterior } from './space-exterior.js';

const TAU = Math.PI * 2, V = (x, y, z) => new THREE.Vector3(x, y, z), D2R_ = Math.PI / 180;
const STAGE = new URLSearchParams(location.search).get('stage') || '';

// ---------------------------------------------------------------------------------------------
// 窗外：星空 + 地球 + 卫星 + 流星（「无穷远」：只看视线方向，所以舷窗和舱外背景是同一片天，视差正确）
// ---------------------------------------------------------------------------------------------
const SKY_GLSL = `
uniform float uTime; uniform vec3 uEarthDir, uSunDir; uniform float uEarthA; uniform mat3 uEarthRot, uEarthRotC; uniform sampler2D uEarthTex; uniform float uReal, uView, uThin;
float h31(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float h11(float n){ return fract(sin(n * 127.1) * 43758.5453); }
float vn(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * vn(p); p = p * 2.03 + vec3(1.7, 9.2, 3.1); a *= 0.5; } return s; }
float fbm3(vec3 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 3; i++) { s += a * vn(p); p = p * 2.1 + vec3(5.1, 1.3, 7.7); a *= 0.5; } return s; }
vec3 stars(vec3 d){
  vec3 p = d * 210.0, c = floor(p); float h = h31(c);
  vec3 sp = c + 0.5 + (vec3(h31(c + 3.1), h31(c + 7.7), h31(c + 1.3)) - 0.5) * 0.6;
  float on = step(0.962, h), r = length(p - sp);
  float tw = 0.75 + 0.25 * sin(uTime * (1.3 + h * 3.0) + h * 40.0);
  float b = on * smoothstep(0.16, 0.0, r) * (0.35 + 2.2 * pow(h31(c + 5.5), 8.0)) * tw;
  vec3 col = mix(vec3(0.72, 0.82, 1.0), vec3(1.0, 0.88, 0.72), h31(c + 9.1));
  float band = exp(-pow(dot(d, normalize(vec3(0.35, 1.0, 0.42))) * 3.4, 2.0));
  float mw = band * smoothstep(0.3, 0.75, vn(d * 7.0) * 0.6 + vn(d * 15.0) * 0.4);
  return col * b + vec3(0.30, 0.34, 0.52) * mw * 0.11 * (1.0 - 0.85 * uReal);
}
// 返回 rgb + 覆盖度（地球盘 1，大气晕 <1）
` + EARTH_GLSL + `
vec4 earth(vec3 d){
  float c = dot(d, uEarthDir), D = 1.0 / sin(uEarthA), b = D * c, disc = b * b - (D * D - 1.0);
  float ang = acos(clamp(c, -1.0, 1.0));
  vec3 col = vec3(0.0); float a = 0.0;
  if (disc > 0.0) {
    float tt = b - sqrt(disc); vec3 n = normalize(d * tt - uEarthDir * D), q = uEarthRot * n;
    float sun = dot(n, uSunDir), day = smoothstep(-0.12, 0.18, sun);
    // 地表图（开场在显卡上烘一次的经纬度贴图）：R 陆地 / G 云 / B 城市灯 / A 色调；云比地面多转一点
    vec2 euv = vec2(atan(q.z, q.x) / 6.28318 + 0.5, asin(clamp(q.y, -1.0, 1.0)) / 3.14159 + 0.5);
    vec4 E = texture2D(uEarthTex, euv), E2 = texture2D(uEarthTex, euv + vec2(uTime * 0.0005, 0.0));
    float land = E.r, cl = E2.g;
    vec3 ocean = mix(vec3(0.01, 0.06, 0.22), vec3(0.03, 0.2, 0.52), E.a);
    vec3 lnd = mix(vec3(0.08, 0.26, 0.09), vec3(0.40, 0.36, 0.22), smoothstep(0.55, 0.9, E.a));
    vec3 surf = mix(ocean, lnd, land);
    surf = mix(surf, vec3(0.82, 0.88, 0.94), smoothstep(0.80, 0.88, abs(q.y)));
    vec3 v = -d, hv = normalize(uSunDir + v);
    vec3 lit = surf * (0.03 + 1.25 * max(sun, 0.0));
    lit += vec3(1.0, 0.85, 0.65) * pow(max(dot(n, hv), 0.0), 70.0) * (1.0 - land) * (1.0 - cl) * 0.9 * day;
    lit = mix(lit, vec3(0.95, 0.97, 1.0) * (0.03 + 1.0 * max(sun, 0.0)), cl * 0.9);
    lit += vec3(1.0, 0.42, 0.12) * exp(-pow(sun * 9.0, 2.0)) * 0.1 * (1.0 - 0.5 * cl);   // 晨昏线的橙色
    float city = E.b * land * (1.0 - 0.8 * cl) * (1.0 - smoothstep(-0.15, 0.05, sun));
    lit += vec3(1.0, 0.7, 0.35) * city * 1.2;
    lit += vec3(0.10, 0.13, 0.2) * cl * (1.0 - day);   // 月光下的云
    float fres = pow(1.0 - max(dot(n, v), 0.0), 2.2);
    lit = mix(lit, vec3(0.2, 0.48, 1.0) * (0.06 + 0.8 * smoothstep(-0.35, 0.35, sun)), fres * 0.55);   // 贴着地平线的大气层：越往边上越蓝
    // 流星：每 23 秒一颗，在大气层里划 0.9 秒
    float k = floor(uTime / 23.0), u = fract(uTime / 23.0) * 23.0 / 0.9;
    if (u < 1.0) {
      vec3 t1 = normalize(cross(uEarthDir, vec3(h11(k) - 0.5, 1.0, h11(k + 2.0) - 0.5))), t2 = cross(uEarthDir, t1);
      float a0 = h11(k + 5.0) * 6.283, rr = sin(uEarthA * (0.80 + 0.12 * h11(k + 7.0)));
      vec3 p0 = normalize(uEarthDir * cos(asin(rr)) + (t1 * cos(a0) + t2 * sin(a0)) * rr), dir = normalize(t1 * cos(a0 + 1.2) + t2 * sin(a0 + 1.2));
      vec3 hd = normalize(p0 + dir * 0.05 * u), tl = normalize(p0 + dir * 0.05 * max(u - 0.35, 0.0));
      vec3 pa = d - tl, ba = hd - tl; float s = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0), dd = length(pa - ba * s);
      lit += vec3(0.75, 1.0, 0.85) * smoothstep(0.0016, 0.0, dd) * s * (1.0 - u) * 2.2;
    }
    if (uReal > 0.001) lit = mix(lit, earthReal(q, n, -d, uSunDir), uReal);   // NASA 真实贴图（加载完淡入）
    col = lit; a = 1.0;
  }
  // 大气晕：盘外一圈蓝光，朝太阳那边更亮
  float halo = (ang > uEarthA) ? exp(-(ang - uEarthA) * 26.0) * 0.8 + exp(-(ang - uEarthA) * 110.0) * 0.6 : 0.0;
  vec3 side = normalize(d - uEarthDir * c);
  float sd = dot(side, uSunDir);
  if (uReal > 0.001) col += vec3(0.12, 0.32, 0.18) * exp(-max(ang - uEarthA, 0.0) * 160.0) * 0.45 * (ang > uEarthA ? 1.0 : 0.0) * uReal;   // 夜面边缘一条极淡的绿色气辉（ISS 夜景照片里都有）
  float h2 = (ang > uEarthA) ? exp(-(ang - uEarthA) * 95.0) * 0.9 + exp(-(ang - uEarthA) * 320.0) * 0.8 : 0.0;   // 真实大气层很薄：从 408 km 看只有地平线上一窄条亮蓝
  if (uReal > 0.001) col += (vec3(0.30, 0.60, 1.0) * smoothstep(-0.15, 0.5, sd) * 1.1 + vec3(1.0, 0.4, 0.14) * exp(-pow(sd / 0.14, 2.0)) * 0.7) * mix(halo, h2, max(uView, uThin)) * uReal;   // 真实太阳：亮的一边蓝、晨昏线处一点橙、夜的一边不亮
  col += mix(vec3(0.30, 0.62, 1.0), vec3(1.0, 0.62, 0.3), halo * 0.35 * smoothstep(0.2, 0.8, sd)) * halo * (0.45 + 1.3 * smoothstep(-0.5, 0.4, sd)) * (1.0 - uReal);
  return vec4(col, max(a, halo));
}
vec3 satellite(vec3 d){
  float k = floor(uTime / 41.0), u = fract(uTime / 41.0);
  vec3 a = normalize(vec3(-1.0 + h11(k) * 0.6, 0.35 + 0.3 * h11(k + 1.0), -1.0)), b = normalize(vec3(1.0 - h11(k + 3.0) * 0.6, 0.2 + 0.4 * h11(k + 4.0), -0.9));
  vec3 p = normalize(mix(a, b, u)); float an = acos(clamp(dot(d, p), -1.0, 1.0));
  float blink = 0.55 + 0.45 * step(0.5, fract(uTime * 0.9));
  return vec3(1.0, 0.97, 0.9) * smoothstep(0.0011, 0.0003, an) * smoothstep(0.0, 0.08, u) * smoothstep(1.0, 0.92, u) * blink * 1.6;
}
vec3 sky(vec3 d){
  vec4 e = earth(d);
  vec3 c = stars(d) * (1.0 - e.a) * (1.0 - 0.6 * uReal) + satellite(d) * (1.0 - e.a) + e.rgb;   // 真实照片里星星很淡（曝光被地球压着）
  if (uView > 0.001) {   // 观景时的太阳：被地球挡住就没有；从地平线后面出来那一刻（日出）光晕最大
    float sd = dot(d, uSunDir);
    c += (vec3(1.0, 0.97, 0.9) * smoothstep(0.99985, 0.99992, sd) * 6.0 + vec3(1.0, 0.85, 0.6) * (pow(max(sd, 0.0), 900.0) * 1.2 + pow(max(sd, 0.0), 60.0) * 0.12)) * (1.0 - e.a) * uView;
  }
  return c;
}`;
function skyUniforms() {
  const q = new URLSearchParams(location.search), e = (q.get('earth') || '-.6,-.6,-.53,.45').split(',').map(Number), sn = (q.get('sun') || '-.2,.6,.75').split(',').map(Number);   // ?earth=x,y,z,角半径 ?sun=x,y,z 调构图用
  return { uThin: { value: 0 }, uVirtOn: { value: 0 }, uVirtC: { value: V(-11.98, 2.8, 2.7) }, uVirtD: { value: 3.6 }, uView: { value: 0 }, uEarthTex: { value: null }, uDayTex: { value: null }, uAuxTex: { value: null }, uReal: { value: 0 }, uCloudShift: { value: 0 }, uSunE: { value: V(1, 0, 0) }, uEarthRotC: { value: new THREE.Matrix3() }, uTime: { value: 0 }, uEarthDir: { value: V(e[0], e[1], e[2]).normalize() }, uSunDir: { value: V(...sn).normalize() }, uEarthA: { value: e[3] }, uEarthRot: { value: new THREE.Matrix3() } };
}
// 地表图：一张 2048×1024 的经纬度图，开场在显卡上用噪声烘一次（之后每帧只查表，比每个像素现算省 0.5 ms 以上）
function bakeEarth(R) {
  const rt = new THREE.WebGLRenderTarget(2048, 1024, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, depthBuffer: false });
  rt.texture.wrapS = THREE.RepeatWrapping;
  const m = new THREE.ShaderMaterial({ vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: SKY_GLSL.replace('uniform sampler2D uEarthTex;', '') .replace(/vec4 earth\(vec3 d\)[\s\S]*$/, '') + `varying vec2 vUv; void main(){
      float lon = (vUv.x - 0.5) * 6.28318, lat = (vUv.y - 0.5) * 3.14159; vec3 q = vec3(cos(lat) * cos(lon), sin(lat), cos(lat) * sin(lon));
      float land = smoothstep(0.6, 0.63, fbm(q * 3.0 + vec3(3.0)));
      float cl = smoothstep(0.56, 0.86, fbm(q * 7.5 + vec3(9.0))) * (0.55 + 0.45 * smoothstep(0.3, 0.7, vn(q * 2.5)));
      float city = smoothstep(0.78, 0.86, vn(q * 60.0)) * smoothstep(0.5, 0.75, vn(q * 9.0));
      float tone = smoothstep(0.3, 0.6, fbm3(q * 5.0)) * 0.6 + smoothstep(0.62, 0.88, vn(q * 6.0)) * 0.4;
      gl_FragColor = vec4(land, cl, city, tone); }` });
  m.uniforms = { uView: { value: 0 }, uTime: { value: 0 }, uEarthDir: { value: V(0, -1, 0) }, uSunDir: { value: V(0, 1, 0) }, uEarthA: { value: .5 }, uEarthRot: { value: new THREE.Matrix3() }, uEarthRotC: { value: new THREE.Matrix3() }, uDayTex: { value: null }, uAuxTex: { value: null }, uReal: { value: 0 }, uCloudShift: { value: 0 }, uSunE: { value: V(1, 0, 0) } };
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m), sc = new THREE.Scene(); sc.add(quad); quad.frustumCulled = false;
  const prev = R.getRenderTarget(); R.setRenderTarget(rt); R.render(sc, new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)); R.setRenderTarget(prev);
  quad.geometry.dispose(); m.dispose();
  return rt;
}
// 天底穹顶窗：窗里是一幅「构好图」的地球 —— 弧形地平线斜穿过圆窗、下半是蓝色地球（同一张地表图、同样在转）、上半是星空；
// 随视线方向有一点视差。不追求和舱外天球严格一致：保证全景机位里一定框住完整的地球弧线。
function cupolaMaterial(U) {
  return new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: `varying vec3 vW; varying vec2 vUv; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: SKY_GLSL + `varying vec3 vW; varying vec2 vUv; void main(){
      vec3 d = normalize(vW - cameraPosition); vec2 p = (vUv - 0.5) * 2.0;
      vec2 c0 = vec2(0.55, -1.55) + d.xz * 0.35; float Rr = 1.95; vec2 dp = (p - c0) / Rr; float r2 = dot(dp, dp);
      vec3 col;
      vec3 sn = normalize(vec3(-0.55, 0.65, 0.55));
      if (r2 < 1.0) {
        vec3 n = vec3(dp.x, dp.y, sqrt(1.0 - r2)); vec3 q = uEarthRot * n;
        vec2 euv = vec2(atan(q.z, q.x) / 6.28318 + 0.5, asin(clamp(q.y, -1.0, 1.0)) / 3.14159 + 0.5);
        vec4 E = texture2D(uEarthTex, euv), E2 = texture2D(uEarthTex, euv + vec2(uTime * 0.0005, 0.0));
        float sun = dot(n, sn), day = smoothstep(-0.1, 0.2, sun);
        vec3 ocean = mix(vec3(0.01, 0.07, 0.25), vec3(0.04, 0.24, 0.58), E.a), lnd = mix(vec3(0.09, 0.28, 0.1), vec3(0.42, 0.37, 0.22), smoothstep(0.55, 0.9, E.a));
        vec3 surf = mix(ocean, lnd, E.r);
        col = surf * (0.04 + 1.15 * max(sun, 0.0));
        col = mix(col, vec3(0.95, 0.97, 1.0) * (0.03 + 0.95 * max(sun, 0.0)), E2.g * 0.85);
        col += vec3(1.0, 0.7, 0.35) * E.b * E.r * (1.0 - smoothstep(-0.15, 0.05, sun)) * 1.2;
        float fres = pow(1.0 - n.z, 2.4); col = mix(col, vec3(0.25, 0.55, 1.0) * (0.15 + 0.85 * day), fres * 0.6);
        if (uReal > 0.001) { vec3 qc = uEarthRotC * n; col = mix(col, earthReal(qc, n, vec3(0.0, 0.0, 1.0), transpose(uEarthRotC) * uSunE), uReal); }
      } else {
        vec2 g = p * 70.0, ci = floor(g); float h = h31(vec3(ci, 3.0)), st = step(0.93, h) * smoothstep(0.45, 0.0, length(fract(g) - 0.5)) * (0.4 + 0.6 * h31(vec3(ci, 7.0)));
        col = vec3(0.8, 0.88, 1.0) * st * 0.9;
        float ar = sqrt(r2) - 1.0; col += vec3(0.3, 0.62, 1.0) * (exp(-ar * Rr * 18.0) * 0.9 + exp(-ar * Rr * 70.0) * 0.6);
      }
      float e = length(p); col *= 1.0 - 0.4 * smoothstep(0.6, 1.0, e);
      col += vec3(0.7, 0.85, 1.0) * 0.07 * exp(-pow((p.x - p.y * 0.6 + 0.2) * 4.0, 2.0)) * (1.0 - e);
      gl_FragColor = vec4(col, 1.0); }`,
  });
}
function rectGlassMaterial(U) {   // 方形大窗的玻璃：同一片天 + 四边暗角 + 斜向反光
  return new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: `varying vec3 vW; varying vec2 vUv; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: SKY_GLSL + `varying vec3 vW; varying vec2 vUv; void main(){
      vec3 d = normalize(vW - cameraPosition); vec3 c = sky(d);
      vec2 q = abs(vUv - 0.5) * 2.0; float e = max(q.x, q.y);
      c *= 1.0 - 0.35 * smoothstep(0.8, 1.0, e);
      c += vec3(0.6, 0.8, 1.0) * 0.06 * exp(-pow((vUv.x - vUv.y * 0.5 - 0.3) * 7.0, 2.0));
      gl_FragColor = vec4(c, 1.0); }`,
  });
}
function skyMaterial(U) {
  return new THREE.ShaderMaterial({
    uniforms: U, side: THREE.BackSide, depthWrite: false,
    vertexShader: `varying vec3 vD; void main(){ vD = normalize((modelMatrix * vec4(position, 1.0)).xyz - cameraPosition); gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0); }`,
    fragmentShader: SKY_GLSL + `varying vec3 vD; void main(){ gl_FragColor = vec4(sky(normalize(vD)), 1.0); }`,
  });
}
// 舷窗玻璃：同一片天 + 一层淡反光 + 边缘暗角
function glassMaterial(U) {
  return new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: `varying vec3 vW; varying vec2 vUv; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: SKY_GLSL + `uniform vec3 uVirtC; uniform float uVirtD, uVirtOn; varying vec3 vW; varying vec2 vUv; void main(){
      vec3 d = normalize(vW - cameraPosition);
      // 左墙舷窗：全景里也按「站在大圆窗正前方往外看」的方向取天空 —— 全景舷窗里看到的，和按 E 飞到窗前看到的是同一幅（同一条地平线、同一片云）；飞过去的途中渐变成真实方向
      if (uVirtOn > 0.5 && vW.x < -11.4) d = normalize(mix(normalize(vW - (uVirtC + vec3(uVirtD, 0.0, 0.0))), d, uView));
      vec3 c = sky(d);
      vec2 q = vUv - 0.5; float r = length(q) * 2.0;
      c *= 1.0 - 0.45 * smoothstep(0.55, 1.0, r);
      c += vec3(0.55, 0.75, 1.0) * 0.05 * smoothstep(0.1, -0.35, q.x + q.y);
      c += vec3(0.7, 0.85, 1.0) * 0.012 * exp(-pow((q.x - q.y * 0.6 + 0.12) * 9.0, 2.0)) * (1.0 - r);   // 注意：暗处经过 sRGB 会被放大很多，反光要非常淡
      vec3 nn = normalize(cross(dFdx(vW), dFdy(vW))); if (dot(nn, d) > 0.0) nn = -nn; vec3 rr = reflect(d, nn);   // 极淡的舱内倒影：身后屏幕的青光、客厅的暖光，头一动就跟着挪
      c += vec3(0.35, 0.8, 1.0) * 0.007 * pow(max(dot(rr, normalize(vec3(1.0, 0.12, -0.35))), 0.0), 30.0) + vec3(1.0, 0.75, 0.45) * 0.004 * pow(max(dot(rr, normalize(vec3(1.0, -0.15, 0.5))), 0.0), 18.0) + vec3(0.6, 0.75, 0.9) * 0.0012;
      gl_FragColor = vec4(c, 1.0); }`,
  });
}

// ---------------------------------------------------------------------------------------------
// 贴图
// ---------------------------------------------------------------------------------------------
const PAD_LABELS = ['RACK A1', 'LAB · A2', 'ECLSS', 'STOW B1', 'RACK A4', 'COMM', 'MED', 'STOW B2', 'RACK C1', 'PWR'];
function padAtlas() {   // 十种墙板画在一张 5×2 的图集上（一种材质 = 合批后一次 draw call）
  return textTex(1280, 1024, (c0) => PAD_LABELS.forEach((l, i) => { c0.save(); c0.translate((i % 5) * 256, Math.floor(i / 5) * 512); padDraw(c0, 256, 512, l, i); c0.restore(); }));
}
function padDraw(c, w, h, label, seed) {   // 白色软包墙板：绗缝 + 缝线 + 锁扣 + 小标签
  {
    const g = c.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#eef2f6'); g.addColorStop(1, '#dde3ea'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.strokeStyle = 'rgba(80,95,115,.16)'; c.lineWidth = 2;
    for (let y = 40; y < h - 30; y += 74) { c.beginPath(); c.moveTo(14, y); c.lineTo(w - 14, y); c.stroke(); }
    c.setLineDash([5, 5]); c.strokeStyle = 'rgba(80,95,115,.28)'; c.lineWidth = 1.5; c.strokeRect(10, 10, w - 20, h - 20); c.setLineDash([]);
    for (let y = 40; y < h - 30; y += 74) { const sh = c.createLinearGradient(0, y, 0, y + 74); sh.addColorStop(0, 'rgba(255,255,255,.35)'); sh.addColorStop(.5, 'rgba(255,255,255,0)'); sh.addColorStop(1, 'rgba(70,85,105,.10)'); c.fillStyle = sh; c.fillRect(14, y, w - 28, 74); }
    c.fillStyle = '#9aa6b4'; for (const [x, y] of [[26, 26], [w - 26, 26], [26, h - 26], [w - 26, h - 26]]) { c.beginPath(); c.arc(x, y, 7, 0, TAU); c.fill(); }
    if (label) { c.fillStyle = '#ffffff'; c.fillRect(w / 2 - 54, h - 74, 108, 26); c.strokeStyle = '#7a8696'; c.lineWidth = 1.5; c.strokeRect(w / 2 - 54, h - 74, 108, 26); c.fillStyle = '#2e3440'; c.font = '700 15px Menlo,monospace'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(label, w / 2, h - 60); }
    if (seed % 3 === 0) { c.fillStyle = '#2e3440'; for (const [x, y] of [[60, 150], [190, 260]]) c.fillRect(x, y, 30, 22); }   // 魔术贴
  }
}
function deckTex() {   // 甲板：1.2 m 方格板 + 座椅轨道 + 少量标线
  const t = textTex(1024, 1024, (c, w, h) => {
    c.fillStyle = '#737d8b'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const v = hash(i * 7 + j * 13) * .06; c.fillStyle = `rgba(255,255,255,${.03 + v})`; c.fillRect(i * 256 + 3, j * 256 + 3, 250, 250); }
    c.strokeStyle = 'rgba(20,26,36,.45)'; c.lineWidth = 3; for (let i = 0; i <= 4; i++) { c.beginPath(); c.moveTo(i * 256, 0); c.lineTo(i * 256, h); c.stroke(); c.beginPath(); c.moveTo(0, i * 256); c.lineTo(w, i * 256); c.stroke(); }
    // 座椅轨道（每两块板一条）
    for (const x of [128, 640]) { c.fillStyle = '#4a5260'; c.fillRect(x - 9, 0, 18, h); c.fillStyle = '#2a3038'; for (let y = 8; y < h; y += 22) { c.beginPath(); c.arc(x, y, 4.2, 0, TAU); c.fill(); } c.fillStyle = 'rgba(255,255,255,.12)'; c.fillRect(x - 9, 0, 2, h); }
    c.fillStyle = 'rgba(30,36,46,.5)'; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (const [dx, dy] of [[12, 12], [244, 12], [12, 244], [244, 244]]) { c.beginPath(); c.arc(i * 256 + dx, j * 256 + dy, 3, 0, TAU); c.fill(); }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(24.6 / 4.8, 15.2 / 4.8); t.anisotropy = 8; return t;
}
function mliTex() {   // 多层隔热毯（皱金箔）
  const t = textTex(256, 64, (c, w, h) => { c.fillStyle = '#c8962e'; c.fillRect(0, 0, w, h); for (let i = 0; i < 90; i++) { const x = hash(i * 3.3) * w, y = hash(i * 7.1) * h; c.fillStyle = hash(i) > .5 ? 'rgba(255,230,150,.55)' : 'rgba(90,55,10,.45)'; c.beginPath(); c.ellipse(x, y, 6 + hash(i * 2) * 14, 2 + hash(i * 5) * 4, hash(i * 9) * 3, 0, TAU); c.fill(); } });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(30, 1); return t;
}
function stripeTex() {   // 黄黑警示条
  const t = textTex(128, 32, (c, w, h) => { c.fillStyle = '#ffc93c'; c.fillRect(0, 0, w, h); c.fillStyle = '#1e222a'; for (let x = -32; x < w + 32; x += 32) { c.beginPath(); c.moveTo(x, h); c.lineTo(x + 16, h); c.lineTo(x + 32, 0); c.lineTo(x + 16, 0); c.fill(); } });
  t.wrapS = THREE.RepeatWrapping; return t;
}
function labelTex(text, { w = 512, h = 96, bg = '#e8ecf0', fg = '#2e3440', bar = null } = {}) {
  return textTex(w, h, (c) => { c.fillStyle = bg; c.beginPath(); c.roundRect(0, 0, w, h, h * .18); c.fill(); if (bar) { c.fillStyle = bar; c.fillRect(0, 0, h * .22, h); } c.fillStyle = fg; let px = h * .5; c.font = `700 ${px}px "Avenir Next Condensed","Avenir Next",sans-serif`; while (c.measureText(text).width > w * .86 && px > 12) { px -= 2; c.font = `700 ${px}px "Avenir Next Condensed","Avenir Next",sans-serif`; } c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, w / 2 + (bar ? h * .11 : 0), h / 2 + 2); });
}

// ---------------------------------------------------------------------------------------------
// 化身：补给舱（天鹅座式：白色加压舱 + 金色服务舱 + 两片圆扇形太阳翼），机头朝 +z，带顶点色
// ---------------------------------------------------------------------------------------------
function capsuleGeo() {
  const parts = [], col = (g, c) => { const cc = new THREE.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) cc.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
  const add = (g, c, m) => { g = g.index ? g.toNonIndexed() : g; if (m) g.applyMatrix4(m); g.deleteAttribute('uv'); parts.push(col(g, c)); };
  const M = (x, y, z, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(1, 1, 1));
  add(new THREE.CylinderGeometry(.12, .12, .34, 14), '#f2f5f8', M(0, 0, .06, Math.PI / 2));          // 加压舱
  add(new THREE.SphereGeometry(.12, 14, 8, 0, TAU, 0, Math.PI / 2), '#e6eaee', M(0, 0, .23, Math.PI / 2));   // 机头圆顶
  add(new THREE.CylinderGeometry(.04, .05, .04, 10), '#9aa4b0', M(0, 0, .36, Math.PI / 2));          // 对接口
  add(new THREE.CylinderGeometry(.125, .12, .14, 14), '#c8962e', M(0, 0, -.18, Math.PI / 2));        // 服务舱（金箔）
  add(new THREE.CylinderGeometry(.06, .09, .06, 10), '#3a4250', M(0, 0, -.28, Math.PI / 2));         // 发动机
  for (const s of [-1, 1]) {
    add(new THREE.CylinderGeometry(.008, .008, .16, 6), '#9aa4b0', M(s * .2, 0, -.18, 0, 0, Math.PI / 2));   // 太阳翼支杆
    add(new THREE.CircleGeometry(.15, 12), '#2a4a8c', M(s * .36, 0, -.18, -Math.PI / 2));            // 扇形太阳翼（正面）
    add(new THREE.CircleGeometry(.15, 12), '#1b2a4a', M(s * .36, -.002, -.18, Math.PI / 2));         // 背面
  }
  const g = new THREE.BufferGeometry(), pos = [], nor = [], cl = [];
  for (const p of parts) { if (!p.attributes.normal) p.computeVertexNormals(); pos.push(...p.attributes.position.array); nor.push(...p.attributes.normal.array); cl.push(...p.attributes.color.array); p.dispose(); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3));
  g.scale(1.5, 1.5, 1.5);
  return g;
}

// ---------------------------------------------------------------------------------------------
// 环境声：舱内通风嗡鸣 + 气流 + 偶尔的设备提示音（全部现场合成）
// ---------------------------------------------------------------------------------------------
function ambience(ac, out) {
  const nodes = [], now = ac.currentTime;
  const noise = (() => { const n = ac.sampleRate * 4, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0); let last = 0; for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; last = (last + .02 * w) / 1.02; d[i] = last * 3.2; } return b; })();
  const src = ac.createBufferSource(); src.buffer = noise; src.loop = true;
  const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 170; lp.Q.value = .7;
  const g1 = ac.createGain(); g1.gain.value = .55; src.connect(lp).connect(g1).connect(out); src.start(now); nodes.push(src);
  const lfo = ac.createOscillator(), lg = ac.createGain(); lfo.frequency.value = .07; lg.gain.value = 45; lfo.connect(lg).connect(lp.frequency); lfo.start(now); nodes.push(lfo);
  // 电源哼声
  for (const [f, v] of [[50, .05], [100, .028], [150, .01]]) { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = f; g.gain.value = v; o.connect(g).connect(out); o.start(now); nodes.push(o); }
  // 风口气流（带通噪声，很轻）
  const src2 = ac.createBufferSource(); src2.buffer = noise; src2.loop = true; src2.playbackRate.value = 1.7;
  const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = .5; const g2 = ac.createGain(); g2.gain.value = .05;
  src2.connect(bp).connect(g2).connect(out); src2.start(now); nodes.push(src2);
  // 提示音
  let timer = 0;
  const beep = () => {
    const t = ac.currentTime + .05, pair = Math.random() < .5 ? [1318, 988] : [880, 1175];
    pair.forEach((f, i) => { const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0, t + i * .14); g.gain.linearRampToValueAtTime(.045, t + i * .14 + .01); g.gain.exponentialRampToValueAtTime(.0001, t + i * .14 + .22); o.connect(g).connect(out); o.start(t + i * .14); o.stop(t + i * .14 + .25); });
    timer = setTimeout(beep, 15000 + Math.random() * 25000);
  };
  timer = setTimeout(beep, 6000);
  return { stop() { clearTimeout(timer); for (const n of nodes) try { n.stop(); } catch { } } };
}

// ---------------------------------------------------------------------------------------------
// 外观
// ---------------------------------------------------------------------------------------------
const LOOK = {
  background: '#000206', exposure: 1.08, bloom: { strength: .32, radius: .5, threshold: .82 }, fog: null,
  hemi: ['#eef2ff', '#121a2e', 1.0], key: ['#ffffff', 1.55],   // 舱里比舱外暖一点：冷的宇宙 vs 有人值班的舱
  fill: ['#cfe4ff', .85, [-2, 9, -16]],   // 补光从背后上方打过来 = 角色的轮廓光（深色地板上跳出来）
  points: [
    { name: 'earthglow', color: '#8fd0ff', intensity: 9, distance: 10, pos: [-10.4, 2.8, 2.6] },     // 左边观景大窗透进来的地球光
    { color: '#ffffff', intensity: 5.5, distance: 12, pos: [-1.0, 4.7, 1.0] },  // 舱顶中央值班灯（洁白）
    { color: '#7fb8ff', intensity: 3.5, distance: 7, pos: [-1.1, 3.0, -5.6] },    // 流水线大屏
    { name: 'council', color: '#7af0ff', intensity: 3, distance: 8, pos: [-8.35, 3.9, -4.6] },   // 左后角：参谋席（原指挥舱那盏）
    { name: 'airlock', color: '#ff7a1a', intensity: 7, distance: 6.5, pos: [10.9, 3.0, -4.9] },   // 气闸警示橙（全场唯一的暖色点睛）
    { color: '#ff4fd8', intensity: 2.2, distance: 2.6, pos: [11.1, 1.2, -5.7] },   // 植物舱
    { color: '#ffd6a0', intensity: 4, distance: 7.5, pos: [2.6, 2.6, 5.6] },     // 乘员休息区（客厅）暖白
  ],
};
const NEUTRAL = { background: '#1a1d22', exposure: 1.0, bloom: { strength: 0, radius: .4, threshold: 1 }, fog: null, hemi: ['#ffffff', '#666a70', 1.6], key: ['#ffffff', 1.6], fill: ['#ffffff', .4], points: [] };

const S = {
  id: 'space', name: 'Orbital Watch',
  icon: svg('<circle cx="12" cy="12" r="3.2"/><ellipse cx="12" cy="12" rx="9.5" ry="4" transform="rotate(-24 12 12)"/><circle cx="19.4" cy="7.6" r="1.1" fill="currentColor"/>'),
  accent: '#6fe3ff', shift: 'ORBITAL WATCH',
  tone: { dark: true, holoGlass: new URLSearchParams(location.search).get('glass') !== '0' },   // 全息屏用「深色玻璃底」：白墙前也一眼可读
  look: STAGE === 'gray' || STAGE === 'dress' ? NEUTRAL : LOOK,
  ui: { bodyBg: '#02040a', vars: { '--c-bg': 'rgba(6,12,26,.84)', '--c-bg2': 'rgba(10,18,36,.92)', '--c-line': 'rgba(140,200,255,.34)', '--c-line2': 'rgba(255,138,42,.4)', '--c-cyan': '#6fe3ff', '--c-pink': '#ff8a2a', '--c-gold': '#ffc93c', '--c-text': '#e8f0ff', '--c-dim': 'rgba(200,215,240,.58)' } },
  orbs: { form: 1, cols: ['#6fe3ff', '#ff5fd0', '#ffc45a'], cols2: ['#5a5cff', '#ff8a3a', '#ff6a6a'], size: .06, gain: .46, hub: '#c8b8ff' },
  mail: { makeGeo: capsuleGeo, emissive: '#9fc8ff', emissiveIntensity: .22, roughness: .45, metalness: .15, trail: [.35, .62, 1.0] },
  labels: { ink: '#6fe3ff', ticker: ['#06101e', '#6fe3ff'], glow: .5 },
  // 标签主题（2D 叠加层：名牌 / 状态签 / 想法 / 聊天泡）：舱载标签 —— 等宽字、青白、细边框、切角 + 两颗小螺栓，左边一道角色色 / 状态色细条；亮起时像屏幕一样闪两下
  tags: {
    style: 'panel', fam: 'Menlo,Monaco,monospace', titleFam: 'Menlo,Monaco,monospace', weight: 500, titleWeight: 700, scale: .88, padX: 8, padY: 5,
    fill: 'rgba(7,14,27,.86)', border: ['rgba(150,215,255,.5)', 1], radius: 2, cut: 4,
    ink: '#e4f3ff', dim: 'rgba(196,222,244,.7)', titleInk: 'state', roleAccent: true,
    accent: 'bar', deco: 'bolt', boltCol: '#a9bccd', motion: 'blink',
    states: { name: '#9fdcff', work: '#ffc93c', done: '#7fe6a8', error: '#ff6a5a', call: '#ffc93c', gold: '#ffc93c', mail: '#9fdcff', scene: '#6fe3ff', thought: '#9fdcff', chat: '#6fe3ff' },
    errBorder: 'rgba(255,106,90,.9)', track: 'rgba(150,215,255,.14)', lead: 'rgba(150,215,255,.55)',
    kinds: { name: { fill: 'rgba(7,14,27,.74)', titleInk: '#e4f3ff' }, chat: { fill: 'rgba(226,240,252,.94)', ink: '#0d1a2a', border: ['rgba(110,170,210,.7)', 1], fam: '"Avenir Next",sans-serif', weight: 600, radius: 9, cut: 0 }, thought: { radius: 8, cut: 0 } },
    sym: { line: '#0b1422', z: '#bfe9ff', note: '#6fe3ff', spark: '#ffc93c', bang: '#ffc93c', sweat: '#9fdcff' },
    badge: { fam: '"DIN Condensed","Avenir Next Condensed",sans-serif', px: 32, bg: 'rgba(6,12,26,.84)', ink: '#6fe3ff', line: 'rgba(140,200,255,.34)', r: 4 },
  },
  stamp: { label: 'ORBITAL WATCH', draw: (c, Sz) => drawStamp(c, Sz, { shape: 'circle', ink: '#2a62c8', top: 'ORBITAL WATCH · LEO', bottom: '408 KM · 7.66 KM/S', mid: 'IN ORBIT', date: 'T+00:00', icon: (c, x, y, r) => { c.beginPath(); c.arc(x, y, r * .45, 0, TAU); c.fill(); c.beginPath(); c.ellipse(x, y, r * 1.2, r * .45, -.4, 0, TAU); c.stroke(); } }) },
  // 屏幕主题：圆角舱载 HUD（等宽字、青白配色、扫描线、螺栓 + 接口边框），屏幕是实物、不漂、不要投影光柱和漂浮小图标
  screen: {
    frame: 'hud', bob: 0, beams: false, chips: false,
    font: { round: 'Menlo,Monaco,monospace', sans: 'Menlo,Monaco,monospace', cond: '"DIN Condensed","Avenir Next Condensed",sans-serif', mono: 'Menlo,Monaco,monospace' },   // 标题用窄的 DIN（等宽字太宽会挤出框），正文全等宽
    C: { cyan: '#8ff0ff', white: '#eaf6ff', blue: '#9fd0ff', pink: '#bfe6ff', violet: '#b8d8ff', orange: '#ffc06a', yellow: '#ffd36a', green: '#86ffc0', red: '#ff6a6a' },
    MC: { cyan: '#8ff0ff', white: '#eaf6ff', blue: '#9fd0ff', pink: '#bfe6ff', violet: '#b8d8ff', orange: '#ffc06a', yellow: '#ffd36a', green: '#86ffc0', red: '#ff6a6a', dim: 'rgba(170,215,235,.6)' },
    pipe: { bg: ['#06121e', '#030a12'], grid: 'rgba(111,227,255,.10)', title: '#8ff0ff', box: 'rgba(30,70,100,.5)', rail: '#4aa8d8', card: '#e6f3ff' },
  },
  props: 'space',
  keycaps: '#6fe3ff',                 // 键盘统一青色微光（不要彩虹 RGB）                     // 手上的小道具换太空版（书→平板、茶杯→饮水袋、报纸→飞行数据平板、画纸→画板）
  keys: 'cockpit',                   // 按键音：舱载按键（软胶 + 一声很轻的电子确认，keysound.js）
  float: { amp: .045, freq: 1.1, tilt: .025 },   // 失重：所有人轻轻上下漂、微微晃
  ambience,
  async build(ctx) { return buildSpace(ctx); },
};
export default S;

// ---------------------------------------------------------------------------------------------
// 搭建
// ---------------------------------------------------------------------------------------------
async function buildSpace(ctx) {
  const { root, step } = ctx;
  const own = [];   // 额外要 dispose 的东西（灰模换下来的贴图等）
  const SH = new THREE.Group(); root.add(SH);   // 外壳 + 道具（最后合批）
  const MC = new Map(), M = (col, o = {}) => { const k = col + JSON.stringify(o); if (!MC.has(k)) MC.set(k, std(col, o)); return MC.get(k); };
  const put = (m, x, y, z, p = SH) => { m.position.set(x, y, z); p.add(m); return m; };
  const box = (w, h, d, r, mat, x, y, z, p = SH) => put(rbox(w, h, d, r, typeof mat === 'string' ? M(mat) : mat), x, y, z, p);
  const cyl = (rt, rb, h, mat, x, y, z, seg = 16, p = SH) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), typeof mat === 'string' ? M(mat) : mat); m.castShadow = m.receiveShadow = true; return put(m, x, y, z, p); };
  const basic = c => new THREE.MeshBasicMaterial({ color: c });
  const W = ctx.rightWall;
  // —— 家具和道具：太空自己的整套（控制台 / 休息舱 / 睡袋 / 货物舱格 / 通讯台 / 指挥舱……），位置沿用 STATIONS，见 space-furniture.js ——
  const OF = await buildSpaceFurniture(root, SH, { M, box, cyl, put, basic, step });
  const label_ = (text, x, y, z, ry, w, h, o = {}) => { const m = OF.labels.add(text, w, h, { bg: '#1e2a40', fg: '#cfe6ff', bar: '#6fe3ff', ...o }); m.position.set(x, y, z); m.rotation.y = ry; SH.add(m); return m; };
  const nc = m => { m.castShadow = false; return m; };   // 结构件（墙 / 面板 / 剖面 / 肋）只接收阴影、不投影：阴影那一遍少画很多

  // ===== 甲板 =====
  const deck = rbox(24.6, .4, 15.2, .15, M('#ffffff', { map: deckTex(), rough: .72, metal: .05 })); put(deck, 0, -.2, .3); deck.castShadow = false;
  // 气闸前的黄黑警示区 + 走道蓝线
  { const st = stripeTex(); st.repeat.set(6, 1); const m = new THREE.Mesh(new THREE.PlaneGeometry(3.0, .22), new THREE.MeshStandardMaterial({ map: st, roughness: .8 })); m.rotation.x = -Math.PI / 2; m.rotation.z = Math.PI / 2; put(m, 11.55, .012, -4.9); m.receiveShadow = true; }
  await step();

  // ===== 墙：背墙 + 左墙 (+ 右墙)：机柜 / 软包面板拼出来，缝隙深色 =====
  const padAt = padAtlas(), padM = M('#ffffff', { map: padAt, rough: .85 }), padM2 = M('#bcc4cf', { map: padAt, rough: .85 });   // 上排墙板压暗一档：上空的全息屏背后更干净
  const padBox = (w, h, d, i, x, y, z) => { const m = box(w, h, d, .1, y > 2.6 ? padM2 : padM, x, y, z); const uv = m.geometry.attributes.uv, col = i % 10 % 5, row = 1 - Math.floor(i % 10 / 5); for (let k = 0; k < uv.count; k++) uv.setXY(k, (col + uv.getX(k)) / 5, (row + uv.getY(k)) / 2); m.castShadow = false; return m; };
  const seam = M('#3a4352', { rough: .9 });
  // 背墙：底座深色背板 + 一排排面板（2 行 × 每 2.0 m 一块）
  nc(box(24.6, 5.2, .3, .06, seam, 0, 2.6, -7.25));
  for (let i = 0; i < 12; i++) for (let j = 0; j < 2; j++) {
    const x = -11.0 + i * 2.0, y = .95 + j * 2.35, h = j ? 2.0 : 2.1;
    padBox(1.9, h, .12, i * 2 + j, x, y + h / 2 - .15, -7.06);
  }
  // 左墙
  nc(box(.3, 5.2, 15.2, .06, seam, -12.25, 2.6, .3));
  for (let i = 0; i < 7; i++) for (let j = 0; j < 2; j++) {
    const z = -6.0 + i * 2.1, h = j ? 2.0 : 2.1; if (z > -2.2) continue;   // 左墙中后段整面换成观景大窗
    padBox(.12, h, 2.0, i * 3 + j, -12.06, .95 + j * 2.35 + h / 2 - .15, z);
  }
  { const z0 = -1.75, z1 = 7.1, zc = (z0 + z1) / 2, L = z1 - z0; padBox(.12, 1.1, L, 21, -12.06, .62, zc); padBox(.12, .82, L, 23, -12.06, 4.78, zc); }   // 大窗下的窗台、上面的楣板
  if (W) {
    nc(box(.3, 5.2, 15.2, .06, seam, 12.25, 2.6, .3));
    for (let i = 0; i < 7; i++) for (let j = 0; j < 2; j++) {
      const z = -6.0 + i * 2.1, h = j ? 2.0 : 2.1; if ((Math.abs(z - -4.9) < 1.6) || (Math.abs(z - 1.1) < 1.2 && j === 1)) continue;
      padBox(.12, h, 2.0, i * 5 + j + 3, 12.06, .95 + j * 2.35 + h / 2 - .15, z);
    }
  }
  await step();
  // 墙脚圆角（甲板和墙之间的弧形过渡：舱段截面的感觉）
  const fillet = (len, x, z, ry) => { const g = new THREE.CylinderGeometry(.5, .5, len, 10, 1, true, 0, Math.PI / 2); const m = new THREE.Mesh(g, M('#d4dbe3', { rough: .8, side: THREE.DoubleSide })); m.rotation.set(0, ry, Math.PI / 2); m.receiveShadow = true; return put(m, x, .5, z); };
  { const f = fillet(24.2, 0, -6.48, 0); f.rotation.set(Math.PI, 0, Math.PI / 2); f.position.set(0, .5, -6.5); }
  { const f = new THREE.Mesh(new THREE.CylinderGeometry(.5, .5, 15, 10, 1, true, 0, Math.PI / 2), M('#d4dbe3', { rough: .8, side: THREE.DoubleSide })); f.rotation.set(Math.PI / 2, 0, Math.PI); f.position.set(-11.5, .5, .3); f.receiveShadow = true; SH.add(f); }
  if (W) { const f = new THREE.Mesh(new THREE.CylinderGeometry(.5, .5, 15, 10, 1, true, 0, Math.PI / 2), M('#d4dbe3', { rough: .8, side: THREE.DoubleSide })); f.rotation.set(Math.PI / 2, 0, -Math.PI / 2); f.position.set(11.5, .5, .3); f.receiveShadow = true; SH.add(f); }
  // 环形肋（结构框）：背墙上每 8 m 一根竖肋 + 侧墙上两根
  for (const x of [-5.55, 3.6]) nc(box(.34, 5.0, .26, .08, '#c9d1da', x, 2.55, -6.95));
  for (const z of [-2.4, 2.75]) { if (z < 0) nc(box(.26, 5.0, .34, .08, '#c9d1da', -11.95, 2.55, z));   // 左墙 z=2.75 那根肋让给大圆窗
     if (W) nc(box(.26, 5.0, .34, .08, '#c9d1da', 11.95, 2.55, z)); }
  await step();

  // ===== 舱壁剖面（墙顶 + 甲板前沿）：软包 / 结构 / 金色隔热毯 / 外壳 =====
  const mli = M('#ffffff', { map: mliTex(), rough: .35, metal: .55 });
  const hullTop = (len, x, z, along) => {   // along：'x' 背墙顶 | 'z' 侧墙顶
    const lay = [['#e6ebf0', .14], ['#7c8796', .1], [mli, .08], ['#f4f6f8', .16]], o = along === 'x' ? -1 : (x < 0 ? -1 : 1);
    let off = 0; for (const [m, t] of lay) { const c = off + t / 2; if (along === 'x') nc(box(len, .22, t, .02, m, x, 5.3, z + o * c)); else nc(box(t, .22, len, .02, m, x + o * c, 5.3, z)); off += t + .01; }
  };
  hullTop(24.9, 0, -6.98, 'x'); hullTop(15.4, -11.98, .3, 'z'); if (W) hullTop(15.4, 11.98, .3, 'z');
  // 甲板前沿的剖面
  { const lay = [['#5c6674', .12], [mli, .1], ['#f4f6f8', .16]]; let y = -.42; for (const [m, t] of lay) { nc(box(24.7, t, .14, .02, m, 0, y - t / 2, 7.92)); y -= t + .01; } }
  // 顶边 LED 灯条（舱顶照明，夜班调暗）
  const ledM = basic('#cfe6ff'); ledM.color.multiplyScalar(.85);
  box(22.0, .05, .07, .02, ledM, 0, 5.05, -6.86).castShadow = false; box(.07, .05, 14.0, .02, ledM, -11.86, 5.05, .3).castShadow = false; if (W) box(.07, .05, 14.0, .02, ledM, 11.86, 5.05, .3).castShadow = false;
  await step();

  // ===== 扶手（蓝灰金属）：一根横杆 + 两个墙座 =====
  const railM = M('#7f95b0', { rough: .35, metal: .5 });
  const rail = (len, x, y, z, along, out = .16) => {
    const g = new THREE.Group(); g.position.set(x, y, z); SH.add(g);
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(.035, .035, len, 8), railM); bar.castShadow = true;
    if (along === 'x') { bar.rotation.z = Math.PI / 2; bar.position.z = out; } else if (along === 'z') { bar.rotation.x = Math.PI / 2; bar.position.x = out; } else { bar.position.z = out; }
    g.add(bar);
    for (const s of [-1, 1]) { const ft = new THREE.Mesh(new THREE.BoxGeometry(.07, .07, Math.abs(out) + .02), railM); if (along === 'x') ft.position.set(s * (len / 2 - .05), 0, out / 2); else if (along === 'z') { ft.geometry = new THREE.BoxGeometry(Math.abs(out) + .02, .07, .07); ft.position.set(out / 2, 0, s * (len / 2 - .05)); } else ft.position.set(0, s * (len / 2 - .05), out / 2); g.add(ft); }
    return g;
  };
  // 背墙（避开屏幕）、左右墙、老板室门口、Dodo 调度台前沿
  for (const [x, y] of [[-5.6, 1.15], [3.6, 4.9], [-10.0, 4.9], [10.8, 1.6], [3.4, 1.15]]) rail(1.2, x, y, -6.95, 'x');
  for (const [z, y] of [[-1.4, 1.2], [2.75, 1.25], [6.4, 1.6]]) rail(1.1, -11.9, y, z, 'z', .16);
  if (W) for (const [z, y] of [[-1.4, 1.2], [3.0, 1.25], [6.4, 1.6]]) rail(1.1, 11.9, y, z, 'z', -.16);
  rail(1.0, -7.95, 1.35, -2.45, 'y', .06); rail(1.0, -6.35, 1.35, -2.45, 'y', .06);   // 老板室门框两侧竖扶手
  rail(2.2, -1.6, .45, 7.0, 'x', .02);   // Dodo 调度台前沿
  await step();

  // ===== 舷窗（左墙两个 + 右墙一个）：厚框 + 螺栓 + 玻璃（窗外着色器）=====
  const SKYU = skyUniforms(); const earthRT = bakeEarth(ctx.R); SKYU.uEarthTex.value = earthRT.texture;
  let EXT = null, VIEWF = null, sunlitNow = 1;
  const EARTH = createEarthTextures(ctx.R, SKYU);   // NASA 真实贴图：挂上太空时异步加载，离开时释放
  const glassM = glassMaterial(SKYU);
  const boltG = new THREE.SphereGeometry(.045, 8, 6), boltM = M('#9aa6b4', { rough: .4, metal: .6 });
  const porthole = (x, z, side, r = .92) => {
    const g = new THREE.Group(); g.position.set(x, 2.95, z); g.rotation.y = side * Math.PI / 2; SH.add(g);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r + .12, .16, 10, 40), M('#dfe5ec', { rough: .55, metal: .15 })); g.add(ring);
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(r + .02, .05, 8, 40), M('#4a5464', { rough: .5, metal: .4 })); ring2.position.z = .05; g.add(ring2);
    const back = new THREE.Mesh(new THREE.CylinderGeometry(r + .3, r + .3, .1, 32), M('#c9d1da', { rough: .7 })); back.rotation.x = Math.PI / 2; back.position.z = -.08; g.add(back);
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, b = new THREE.Mesh(boltG, boltM); b.position.set(Math.cos(a) * (r + .14), Math.sin(a) * (r + .14), .13); g.add(b); }
    const gl = new THREE.Mesh(new THREE.CircleGeometry(r, 40), glassM); gl.position.z = -.02; gl.userData.keep = true; g.add(gl);
    return g;
  };
  // 左墙观景窗廊（Earth Watch Gallery）：三扇圆形舷窗 —— 中间一扇大的（E 键观景就飞到它跟前），两边各一扇小的。
  // 每扇：深灰窗套板（方板挖圆孔）+ 往里收的深色窗筒 + 金属窗环 + 一圈螺栓 + 黑色密封胶条 + 玻璃（窗外着色器 + 极淡的舱内倒影）。
  const WIN = { c: V(-11.98, 2.8, 2.7), n: V(1, 0, 0), r: 1.25 };
  { const plateM = M('#39424f', { rough: .85 }), tunM = M('#262d38', { rough: .9, side: THREE.DoubleSide }), ringM = M('#9aa4b2', { rough: .5, metal: .45 }), sealM = M('#0e1014', { rough: .95 });
    const roundWin = (z, r, w) => {
      const g = new THREE.Group(); g.position.set(-11.9, 2.8, z); g.rotation.y = Math.PI / 2; SH.add(g);
      const sh = new THREE.Shape(); sh.moveTo(-w / 2, -1.625); sh.lineTo(w / 2, -1.625); sh.lineTo(w / 2, 1.625); sh.lineTo(-w / 2, 1.625); sh.closePath();
      const hole = new THREE.Path(); hole.absarc(0, 0, r + .05, 0, Math.PI * 2, true); sh.holes.push(hole);
      const plate = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: .06, bevelEnabled: false, curveSegments: 40 }), plateM); plate.position.z = .22; plate.receiveShadow = true; g.add(plate);
      const tun = new THREE.Mesh(new THREE.CylinderGeometry(r + .05, r + .05, .36, 56, 1, true), tunM); tun.rotation.x = Math.PI / 2; tun.position.z = .1; g.add(tun);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r + .12, .085, 12, 64), ringM); ring.position.z = .3; g.add(ring);
      const nb = Math.round(r * 16); for (let i = 0; i < nb; i++) { const a = i / nb * TAU, b = new THREE.Mesh(boltG, boltM); b.position.set(Math.cos(a) * (r + .13), Math.sin(a) * (r + .13), .42); g.add(b); }
      const seal = new THREE.Mesh(new THREE.TorusGeometry(r + .015, .04, 8, 64), sealM); seal.position.z = -.06; g.add(seal);
      const gl = new THREE.Mesh(new THREE.CircleGeometry(r + .03, 72), glassM); gl.position.z = -.08; gl.userData.keep = true; g.add(gl);
      return g;
    };
    roundWin(-.35, .78, 2.5); roundWin(WIN.c.z, WIN.r, 3.6); roundWin(5.75, .78, 2.5);
    label_('EARTH WATCH · PRESS E', -11.84, 4.32, WIN.c.z, Math.PI / 2, 2.0, .24); }
  // 甲板中央的天底穹顶窗（Nadir Cupola，照着 ISS 穹顶舱：中间一扇圆窗 + 六扇梯形窗）：全景里正对镜头，框住地球的弧线
  // 2026-10-25：地板窗朝下看到的是空间站自己的外部（桁架、帆板、舱段、对接的飞船、机械臂；scenes/space-exterior.js），不再是地球；按 F 飞到窗上方俯视
  { const cx = .1, cz = 3.22, R0 = 1.0;
    EXT = buildExterior({ root, SKYU, skyGLSL: SKY_GLSL, M, win: { x: cx, y: .02, z: cz, r: R0 } });
    const gl = new THREE.Mesh(new THREE.CircleGeometry(R0, 48), new THREE.MeshBasicMaterial({ color: '#9fd8ff', transparent: true, opacity: .07, depthWrite: false })); gl.rotation.x = -Math.PI / 2; gl.position.set(cx, .03, cz); gl.renderOrder = 2; root.add(gl);   // 一层极淡的玻璃反光
    VIEWF = { center: V(cx, .03, cz), normal: V(0, 1, 0), up: V(0, 0, -1), r: R0, fov: 50 };
    const fr = M('#eef2f6', { rough: .45, metal: .1 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(R0 + .08, .12, 10, 56), fr); ring.rotation.x = -Math.PI / 2; ring.position.set(cx, .06, cz); ring.scale.z = .6; SH.add(ring);
    const rimL = new THREE.Mesh(new THREE.TorusGeometry(R0 + .01, .022, 6, 56), new THREE.MeshBasicMaterial({ color: new THREE.Color('#6fe3ff').multiplyScalar(1.5) })); rimL.rotation.x = -Math.PI / 2; rimL.position.set(cx, .04, cz); rimL.castShadow = false; SH.add(rimL);   // 窗口内沿一圈青色灯带：玻璃井和甲板分开
    const inner = new THREE.Mesh(new THREE.TorusGeometry(R0 * .42, .045, 8, 40), fr); inner.rotation.x = -Math.PI / 2; inner.position.set(cx, .05, cz); SH.add(inner);
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + .26, sp = box(R0 * .58, .06, .07, .02, fr, cx + Math.cos(a) * R0 * .71, .05, cz + Math.sin(a) * R0 * .71); sp.rotation.y = -a; sp.castShadow = false; }
    for (let i = 0; i < 14; i++) { const a = i / 14 * TAU, b = new THREE.Mesh(boltG, boltM); b.position.set(cx + Math.cos(a) * (R0 + .08), .14, cz + Math.sin(a) * (R0 + .08)); SH.add(b); }
    const st = stripeTex(); st.repeat.set(18, 1); const sr = new THREE.Mesh(new THREE.RingGeometry(R0 + .22, R0 + .36, 56, 1), new THREE.MeshStandardMaterial({ map: st, roughness: .8 })); sr.rotation.x = -Math.PI / 2; sr.position.set(cx, .012, cz); sr.receiveShadow = true; SH.add(sr);
    const lb = label_('NADIR CUPOLA · STATION VIEW · PRESS F', cx, .02, cz + R0 + .55, 0, 2.2, .24, { bar: '#ffc93c' }); lb.rotation.x = -Math.PI / 2; }
  if (W) porthole(11.92, 1.1, -1, .8);
  await step();

  // ===== 气闸舱门 + 对接环（右墙，原来的窗户位置）=====
  const AL = { x: 11.9, y: 2.45, z: -4.9 };
  const hatch = new THREE.Group(); hatch.position.set(AL.x, AL.y, AL.z); hatch.rotation.y = -Math.PI / 2; SH.add(hatch);
  {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.32, .2, 12, 48), M('#e6ebf0', { rough: .5, metal: .2 })); hatch.add(ring);
    const st = stripeTex(); st.repeat.set(14, 1);
    const sr = new THREE.Mesh(new THREE.RingGeometry(1.0, 1.14, 48, 1), new THREE.MeshStandardMaterial({ map: st, roughness: .7 })); sr.position.z = .06; hatch.add(sr);
    const door = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, .16, 40), M('#c9d1da', { rough: .6, metal: .2 })); door.rotation.x = Math.PI / 2; hatch.add(door);
    const boss_ = new THREE.Mesh(new THREE.CylinderGeometry(.34, .34, .08, 24), M('#9aa6b4', { rough: .4, metal: .5 })); boss_.rotation.x = Math.PI / 2; boss_.position.z = .1; hatch.add(boss_);
    const handle = new THREE.Mesh(new THREE.TorusGeometry(.22, .045, 8, 20, Math.PI), M('#ffc93c', { rough: .45 })); handle.position.set(0, -.45, .12); handle.rotation.z = Math.PI; hatch.add(handle);
    for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, b = new THREE.Mesh(boltG, boltM); b.position.set(Math.cos(a) * 1.32, Math.sin(a) * 1.32, .2); hatch.add(b); }
    const win = new THREE.Mesh(new THREE.CircleGeometry(.2, 24), glassM); win.position.set(0, .45, .095); win.userData.keep = true; hatch.add(win);
    const wr = new THREE.Mesh(new THREE.TorusGeometry(.22, .04, 8, 24), boltM); wr.position.set(0, .45, .1); hatch.add(wr);
    const glow = new THREE.Mesh(new THREE.TorusGeometry(1.56, .05, 6, 64), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff8a2a').multiplyScalar(2.4) }));   // HDR：过辉光阈值，真的「亮」 glow.position.z = .08; hatch.add(glow);   // 舱门外圈一道警示橙光环
    const lab = new THREE.Mesh(new THREE.PlaneGeometry(1.9, .3), new THREE.MeshBasicMaterial({ map: labelTex('HATCH 2 · AIRLOCK', { bar: '#ff8a2a' }), transparent: true, color: '#c8d0dc' })); lab.position.set(0, 1.78, .02); hatch.add(lab);
  }
  // 警示灯（旋转）：气闸门顶上一个橙色灯罩，弹卡片时转起来
  const beacon = new THREE.Group(); beacon.position.set(AL.x - .12, AL.y + 1.55, AL.z + 1.05); root.add(beacon);
  const beaconDome = new THREE.Mesh(new THREE.SphereGeometry(.13, 16, 10, 0, TAU, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#7a3a10' })); beacon.add(beaconDome);
  cyl(.15, .15, .06, '#3a4250', AL.x - .12, AL.y + 1.52, AL.z + 1.05, 16);
  const beamTex = textTex(64, 64, (c, w, h) => { const g = c.createRadialGradient(0, h / 2, 0, 0, h / 2, w); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h); });
  const beam = new THREE.Mesh(new THREE.PlaneGeometry(1.4, .5), new THREE.MeshBasicMaterial({ map: beamTex, color: '#ff8a2a', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); beam.geometry.translate(.7, 0, 0); beacon.add(beam);
  await step();

  // ===== 工具板（魔术贴板 + 系着绳的工具）：挂在右墙；没有右墙（?iso=1 斜角机位）时不挂 =====
  if (W) {
    const g = new THREE.Group(); g.position.set(W ? 11.98 : -11.98, 2.7, W ? 3.6 : -1.25); g.rotation.y = W ? -Math.PI / 2 : Math.PI / 2; SH.add(g);   // 右墙（有右墙时；左墙让给观景大窗）
    const board = rbox(1.9, 1.25, .06, .05, M('#2e3440', { rough: .95 })); g.add(board);
    const frame = rbox(2.0, 1.35, .04, .06, M('#9aa6b4', { rough: .5, metal: .4 })); frame.position.z = -.02; g.add(frame);
    const tool = (mesh, x, y, rz) => { mesh.position.set(x, y, .07); mesh.rotation.z = rz; mesh.castShadow = true; g.add(mesh); };
    // 扳手
    { const w = new THREE.Group(); const sh = new THREE.Mesh(new THREE.BoxGeometry(.06, .55, .025), M('#b8c2ce', { rough: .3, metal: .7 })); w.add(sh); const hd = new THREE.Mesh(new THREE.TorusGeometry(.07, .025, 6, 12, Math.PI * 1.4), sh.material); hd.position.y = .3; hd.rotation.z = .9; w.add(hd); tool(w, -.62, .12, .25); }
    // 螺丝刀
    { const w = new THREE.Group(); const hd = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, .2, 10), M('#ff8a2a', { rough: .5 })); w.add(hd); const sh = new THREE.Mesh(new THREE.CylinderGeometry(.012, .012, .3, 6), M('#c8d0da', { rough: .3, metal: .7 })); sh.position.y = .25; w.add(sh); tool(w, -.25, .05, -.15); }
    // 胶带卷
    { const t = new THREE.Mesh(new THREE.TorusGeometry(.11, .045, 8, 18), M('#9aa6b4', { rough: .8 })); tool(t, .12, .25, 0); }
    // 剪刀
    { const w = new THREE.Group(); for (const s of [-1, 1]) { const b = new THREE.Mesh(new THREE.BoxGeometry(.03, .3, .015), M('#c8d0da', { rough: .3, metal: .7 })); b.rotation.z = s * .18; b.position.y = .1; w.add(b); const r = new THREE.Mesh(new THREE.TorusGeometry(.05, .015, 6, 12), M('#3f7fd8', { rough: .5 })); r.position.set(s * .045, -.08, 0); w.add(r); } tool(w, .45, .02, .2); }
    // 手电
    { const w = new THREE.Group(); const b = new THREE.Mesh(new THREE.CylinderGeometry(.04, .04, .32, 10), M('#2a3038', { rough: .5 })); w.add(b); const hd = new THREE.Mesh(new THREE.CylinderGeometry(.06, .045, .08, 12), M('#ffc93c', { rough: .4 })); hd.position.y = .2; w.add(hd); tool(w, .74, .1, -.4); }
    // 系绳（细弧线）
    const tm = new THREE.MeshBasicMaterial({ color: '#c8d0da' });
    for (const [x, y] of [[-.62, .12], [-.25, .05], [.12, .25], [.45, .02], [.74, .1]]) { const c = new THREE.CatmullRomCurve3([V(x, y - .2, .08), V(x + .05, y - .38, .1), V(x + .08, -.5, .05)]); const m = new THREE.Mesh(new THREE.TubeGeometry(c, 8, .007, 4), tm); m.castShadow = false; g.add(m); }
    const lb = new THREE.Mesh(new THREE.PlaneGeometry(1.2, .2), new THREE.MeshBasicMaterial({ map: labelTex('TOOL BOARD · TETHER EVERYTHING', { bar: '#ffc93c' }), transparent: true, color: '#c8d0dc' })); lb.position.set(0, .82, .02); g.add(lb);
  }
  await step();

  // ===== 舱压表 / 环控面板（背墙右侧，TOKENS 表的右边）=====
  const gaugeCv = document.createElement('canvas'); gaugeCv.width = 256; gaugeCv.height = 256; const gaugeTex = new THREE.CanvasTexture(gaugeCv); gaugeTex.colorSpace = THREE.SRGBColorSpace;
  const drawGauge = () => { const c = gaugeCv.getContext('2d'); c.clearRect(0, 0, 256, 256); c.fillStyle = '#f4f6f8'; c.beginPath(); c.arc(128, 128, 120, 0, TAU); c.fill(); c.strokeStyle = '#2e3440'; c.lineWidth = 4; c.stroke();
    for (let i = 0; i <= 10; i++) { const a = Math.PI * .75 + i / 10 * Math.PI * 1.5; c.strokeStyle = i >= 8 ? '#e0402a' : '#2e3440'; c.lineWidth = i % 5 ? 3 : 6; c.beginPath(); c.moveTo(128 + Math.cos(a) * 92, 128 + Math.sin(a) * 92); c.lineTo(128 + Math.cos(a) * 108, 128 + Math.sin(a) * 108); c.stroke(); }
    c.strokeStyle = '#3aa86a'; c.lineWidth = 10; c.beginPath(); c.arc(128, 128, 80, Math.PI * 1.45, Math.PI * 1.8); c.stroke();
    c.fillStyle = '#2e3440'; c.font = '700 22px "Avenir Next Condensed",sans-serif'; c.textAlign = 'center'; c.fillText('CABIN P', 128, 172); c.font = '700 26px Menlo,monospace'; c.fillText('101.3', 128, 204); c.font = '600 15px Menlo,monospace'; c.fillText('kPa', 128, 224); };
  drawGauge();
  const PG = { x: 11.15, y: 3.35, z: -6.9 };
  box(1.35, 2.3, .12, .12, '#c9d1da', PG.x, PG.y - .2, -7.0);
  const gface = new THREE.Mesh(new THREE.CircleGeometry(.5, 40), new THREE.MeshBasicMaterial({ map: gaugeTex, color: '#c4ccd8' })); gface.position.set(PG.x, PG.y + .25, PG.z + .02); root.add(gface);
  const gring = new THREE.Mesh(new THREE.TorusGeometry(.52, .05, 8, 40), M('#9aa6b4', { rough: .4, metal: .5 })); put(gring, PG.x, PG.y + .25, PG.z + .02);
  const gneedle = new THREE.Group(); gneedle.position.set(PG.x, PG.y + .25, PG.z + .05); const gn = new THREE.Mesh(new THREE.BoxGeometry(.025, .38, .01), new THREE.MeshBasicMaterial({ color: '#e0402a' })); gn.position.y = .15; gneedle.add(gn); root.add(gneedle);
  const readCv = document.createElement('canvas'); readCv.width = 256; readCv.height = 128; const readTex = new THREE.CanvasTexture(readCv); readTex.colorSpace = THREE.SRGBColorSpace;
  const read = new THREE.Mesh(new THREE.PlaneGeometry(1.1, .55), new THREE.MeshBasicMaterial({ map: readTex })); read.position.set(PG.x, PG.y - .72, PG.z + .02); root.add(read);
  let readKey = '';
  const drawRead = (t) => { const o2 = (20.9 + Math.sin(t * .05) * .1).toFixed(1), co2 = (2.9 + Math.sin(t * .031) * .25).toFixed(1), k = o2 + co2; if (k === readKey) return; readKey = k; const c = readCv.getContext('2d'); c.fillStyle = '#06101e'; c.fillRect(0, 0, 256, 128); c.font = '700 26px Menlo,monospace'; c.textBaseline = 'middle'; c.fillStyle = '#6fe3ff'; c.fillText(`O2  ${o2}%`, 18, 36); c.fillStyle = '#ffc93c'; c.fillText(`CO2 ${co2} mm`, 18, 88); readTex.needsUpdate = true; };
  drawRead(0);
  { const lb = new THREE.Mesh(new THREE.PlaneGeometry(1.2, .2), new THREE.MeshBasicMaterial({ map: labelTex('ECLSS · LIFE SUPPORT', { bar: '#6fe3ff' }), transparent: true, color: '#c8d0dc' })); lb.position.set(PG.x, PG.y + .92, PG.z + .02); root.add(lb); }
  await step();

  // ===== 植物舱（Veggie）：右后角，品红 LED 照着的生菜 =====
  {
    const g = new THREE.Group(); g.position.set(11.25, 0, -6.15); g.rotation.y = -.6; SH.add(g);
    const cab = rbox(1.1, 1.5, .9, .08, M('#dfe5ec', { rough: .7 })); cab.position.y = .75; g.add(cab);
    const win = new THREE.Mesh(new THREE.PlaneGeometry(.86, .78), new THREE.MeshBasicMaterial({ color: '#3a0a34' })); win.position.set(0, 1.0, .455); g.add(win);
    const led = new THREE.Mesh(new THREE.PlaneGeometry(.8, .06), new THREE.MeshBasicMaterial({ color: '#ff4fd8' })); led.position.set(0, 1.36, .46); g.add(led);
    const leafM = M('#5ab85a', { rough: .7, emissive: '#3a0a30', emissiveIntensity: .6 });
    for (let i = 0; i < 6; i++) { const l = new THREE.Mesh(new THREE.SphereGeometry(.12 + hash(i) * .05, 10, 8), leafM); l.scale.set(1, .7, 1); l.position.set(-.28 + (i % 3) * .28, .78 + Math.floor(i / 3) * .2, .3 + (i % 2) * .05); g.add(l); }
    const lb = new THREE.Mesh(new THREE.PlaneGeometry(.9, .16), new THREE.MeshBasicMaterial({ map: labelTex('VEGGIE · PLANT GROWTH', { bar: '#ff4fd8' }), transparent: true, color: '#c8d0dc' })); lb.position.set(0, 1.62, .46); g.add(lb);
  }
  // ===== 储物袋（CTB）：米白布袋 + 两根带子，扎在角落 =====
  const ctbM = M('#e8e2d2', { rough: .95 }), strapM = M('#6a7486', { rough: .8 });
  const ctb = (x, y, z, s = 1, ry = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; g.scale.setScalar(s); SH.add(g); const b = rbox(.9, .55, .6, .16, ctbM); g.add(b); for (const dx of [-.22, .22]) { const st = rbox(.06, .57, .62, .02, strapM); st.position.x = dx; g.add(st); } const lb = rbox(.3, .14, .02, .02, M('#ffffff', { rough: .9 })); lb.position.set(0, .05, .31); g.add(lb); return g; };
  ctb(-11.2, .3, 6.7, 1, .3); ctb(-11.25, .82, 6.55, .85, -.2); ctb(-10.4, .3, 7.05, .8, .9);
  ctb(11.25, .3, 6.9, 1, -.4); ctb(10.6, .28, 7.15, .75, .2);
  await step();

  box(2.5, .04, .04, .02, basic('#ffb870'), -2.8, .86, 4.92).castShadow = false;   // 茶水间（Galley）台面下一条暖色灯带
  // ===== 线缆束：沿背墙顶和侧墙顶走，偶尔垂一点弧 =====
  {
    const cols = ['#e6ebf0', '#9aa6b4', '#e6ebf0', '#ff8a2a', '#3f7fd8', '#c9d1da'];
    const run = (pts, r, c) => { const curve = new THREE.CatmullRomCurve3(pts); const m = new THREE.Mesh(new THREE.TubeGeometry(curve, 40, r, 6), M(c, { rough: .7 })); m.castShadow = false; SH.add(m); };
    for (let k = 0; k < 2; k++) { const y = .78 + k * .07, sag = .1 + k * .05; run([V(-11.6, y, -6.84 + k * .015), V(-6, y - sag, -6.82), V(-1, y - .02, -6.84), V(4.5, y - sag * 1.2, -6.82), V(11.6, y, -6.84)], .028 + (k % 2) * .01, cols[k]); }
    for (let k = 0; k < 3; k++) { const x = -11.82 + k * .03, y = 4.66 - k * .08; run([V(x, y, -6.6), V(x, y - .2 - k * .05, -2.0), V(x, y, 1.0), V(x, y - .25, 4.0), V(x, y, 7.2)], .03, cols[k + 3]); }
    if (W) for (let k = 0; k < 3; k++) { const x = 11.82 - k * .03, y = 4.66 - k * .08; run([V(x, y, -6.6), V(x, y - .25, -1.0), V(x, y, 2.0), V(x, y - .2, 5.0), V(x, y, 7.2)], .03, cols[(k + 1) % 6]); }
  }
  // 魔术贴小方片（墙上零散几块）
  for (let i = 0; i < 14; i++) { const z = -5.5 + hash(i * 3.7) * 12, y = 1.2 + hash(i * 1.9) * 3.0; if (z > -2.4) continue; box(.02, .16, .2, .01, '#2e3440', -11.93, y, z); }
  // 舱名标牌（背墙左上）
  { const lb = new THREE.Mesh(new THREE.PlaneGeometry(2.6, .34), new THREE.MeshBasicMaterial({ map: labelTex('NODE 4 · ORBITAL WATCH', { w: 768, bg: '#1e2a40', fg: '#cfe6ff', bar: '#6fe3ff' }), transparent: true, color: '#b8c6da' })); lb.position.set(-3.0, 4.98, -6.84); lb.visible = false; root.add(lb); }
  await step();

  // ===== 舱外机械臂（右上角，舱外，慢慢动关节）=====
  const arm = new THREE.Group(); arm.position.set(12.55, 5.45, -5.6); root.add(arm);
  // 每一节合成一个带顶点色的网格（白臂 + 金色隔热带 + 灰关节）：整条臂 4 次 draw call，不投影（在舱外，阴影相机也照不到）
  const armM = new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: .45, metalness: .15 });
  const tint = (g, c, m4) => { g = g.index ? g.toNonIndexed() : g; if (m4) g.applyMatrix4(m4); const cc = new THREE.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) cc.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g; };
  const T4 = (x, y, z, rx = 0, rz = 0) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, rz)), V(1, 1, 1));
  const vmesh = list => { const pos = [], nor = [], col = []; for (const g of list) { pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); col.push(...g.attributes.color.array); g.dispose(); } const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); G.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return new THREE.Mesh(G, armM); };
  const seg = (len, r) => vmesh([tint(new THREE.CylinderGeometry(r, r, len, 14), '#eef1f4', T4(0, len / 2, 0)), tint(new THREE.CylinderGeometry(r * 1.06, r * 1.06, len * .1, 14), '#c8962e', T4(0, len * .2, 0)), tint(new THREE.CylinderGeometry(r * 1.06, r * 1.06, len * .1, 14), '#c8962e', T4(0, len * .8, 0)), tint(new THREE.CylinderGeometry(r * 1.5, r * 1.5, r * 2.4, 16), '#9aa6b4', T4(0, 0, 0, Math.PI / 2))]);
  arm.add(vmesh([tint(new THREE.CylinderGeometry(.42, .5, .35, 18), '#9aa6b4')]));
  const a1 = seg(3.0, .17); a1.position.y = .2; arm.add(a1);
  const a2 = seg(2.7, .15); a2.position.y = 3.0; a1.add(a2);
  const eff = new THREE.Group(); eff.position.y = 2.7; a2.add(eff);
  eff.add(vmesh([tint(new THREE.CylinderGeometry(.22, .22, .35, 16), '#9aa6b4', T4(0, 0, 0, Math.PI / 2)), tint(new THREE.CylinderGeometry(.24, .2, .5, 14), '#9aa6b4', T4(0, .3, 0)), tint(new THREE.CylinderGeometry(.26, .26, .2, 14, 1, true), '#2e3440', T4(0, .62, 0)), tint(new THREE.BoxGeometry(.16, .16, .24), '#2e3440', T4(.26, .35, 0)), tint(new THREE.SphereGeometry(.05, 8, 6), '#fff4dc', T4(.26, .35, .13))]));
  await step();

  // ===== 漂浮的杯子和饮水袋（零重力）：一个实例化网格，每帧只改矩阵 =====
  const FLOAT = [   // [x, y, z, 种类 0 杯 / 1 饮水袋, 相位]
    [-2.55, 1.32, 6.2, 0, 0], [-.35, 1.45, 6.05, 1, 1.3], [-6.6, 1.3, 1.05, 0, 2.1], [2.2, 1.38, 1.15, 1, 3.3], [6.1, 1.42, 1.0, 0, .7],
    [9.0, 1.35, -3.3, 1, 2.6], [3.0, 1.15, 6.25, 0, 4.1], [-8.6, 1.5, -3.5, 1, 5.2], [-3.2, 1.2, -4.6, 0, 1.7],
  ];
  const cupG = (() => { const parts = [new THREE.CylinderGeometry(.11, .09, .22, 14), new THREE.CylinderGeometry(.115, .115, .04, 14).translate(0, .12, 0), new THREE.TorusGeometry(.06, .018, 6, 10, Math.PI).rotateZ(-Math.PI / 2).translate(.11, 0, 0)]; return mergeSimple(parts); })();
  const pouchG = (() => { const parts = [new THREE.BoxGeometry(.2, .26, .05), new THREE.CylinderGeometry(.012, .012, .16, 6).translate(.05, .2, 0), new THREE.CylinderGeometry(.03, .03, .03, 8).translate(.05, .14, 0)]; return mergeSimple(parts); })();
  const cups = new THREE.InstancedMesh(cupG, M('#f2f5f8', { rough: .35, metal: .1 }), FLOAT.filter(f => !f[3]).length);
  const pouches = new THREE.InstancedMesh(pouchG, M('#c8d0da', { rough: .25, metal: .75 }), FLOAT.filter(f => f[3]).length);
  cups.castShadow = pouches.castShadow = true; cups.frustumCulled = pouches.frustumCulled = false; root.add(cups, pouches);
  const _o = new THREE.Object3D();
  const placeFloat = t => { let ic = 0, ip = 0; for (const [x, y, z, k, ph] of FLOAT) { _o.position.set(x + Math.sin(t * .23 + ph) * .06, y + Math.sin(t * .41 + ph * 2) * .07, z + Math.cos(t * .19 + ph) * .05); _o.rotation.set(Math.sin(t * .17 + ph) * .7, t * (.12 + ph * .02) + ph, Math.cos(t * .21 + ph) * .5); _o.updateMatrix(); (k ? pouches : cups).setMatrixAt(k ? ip++ : ic++, _o.matrix); } cups.instanceMatrix.needsUpdate = pouches.instanceMatrix.needsUpdate = true; };
  placeFloat(0);

  // ===== 空气里的几粒尘（失重感，很少）=====
  const NDUST = 160, dpos = new Float32Array(NDUST * 3); for (let i = 0; i < NDUST; i++) { dpos[i * 3] = -11 + hash(i * 1.3) * 22; dpos[i * 3 + 1] = .4 + hash(i * 2.9) * 4.4; dpos[i * 3 + 2] = -6.5 + hash(i * 4.1) * 13.5; }
  const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dpos, 3));
  const dust = new THREE.Points(dg, new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `uniform float uTime; varying float vA; void main(){ vec3 p = position; float s = fract(sin(dot(p, vec3(12.9, 78.2, 37.7))) * 437.5); p += vec3(sin(uTime * .11 + s * 20.0), sin(uTime * .07 + s * 13.0) * .7, cos(uTime * .09 + s * 9.0)) * .35; vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(60.0 / -mv.z, 1.0, 3.0); vA = (.25 + .35 * s) * (.6 + .4 * sin(uTime * (.5 + s) + s * 30.0)); }`,
    fragmentShader: `varying float vA; void main(){ vec2 d = gl_PointCoord - .5; if (length(d) > .5) discard; gl_FragColor = vec4(vec3(.75, .85, 1.0) * vA, 1.0); }` }));
  dust.frustumCulled = false; dust.renderOrder = 3; root.add(dust);

  // ===== 窗外：天球（星空 + 地球），画在所有不透明物体之后（被挡住的像素不算）=====
  // 全景背景里的大地球（10-25 Evan：「左边窗外也要和最开始那个版本一样」）：天球单独一份 uniforms——
  //   地球摆在镜头左下、角半径 50°（和第一版一样，空间站左边 / 下面露出一大片亮蓝的地球弧）；太阳从镜头这一侧打过来，所以背景里看到的总是白天那一面。
  //   舷窗玻璃和 E 观景仍用真实太阳 + NEAR 构图（欧洲、真实昼夜），两者看的是地球的不同部分，不冲突。?bgearth=0 关掉。
  const DOMEU = Object.assign({}, SKYU, { uEarthDir: { value: V(-.6, -.75, -.3).normalize() }, uEarthA: { value: .87 }, uSunDir: { value: V(.25, .55, .8).normalize() }, uView: { value: 0 }, uThin: { value: 1 }, uReal: { value: 0 } });   // uReal=0：用第一版那套「烘焙地球」画法（白天一面朝镜头），不走真实昼夜
  const BGEARTH = false;   // 10-25 Evan：「大地球和窗口对不上，窗口是夜晚、外面是白天」→ 只留一个地球：天球和舷窗共用 SKYU（真实昼夜），NEAR 的地心改朝镜头左下，全景背景里同样看得见
  const skyMesh = new THREE.Mesh(new THREE.SphereGeometry(230, 32, 16), skyMaterial(BGEARTH ? DOMEU : SKYU)); skyMesh.renderOrder = 1; skyMesh.frustumCulled = false; root.add(skyMesh);
  await step();

  // ===== 合批 =====
  const stats = bake(SH);
  // 白模：所有材质换成中性灰，看体块和构图
  if (STAGE === 'gray') root.traverse(o => { if (!o.material || o === skyMesh) return; for (const m of Array.isArray(o.material) ? o.material : [o.material]) { if (m.map) { own.push(m.map); m.map = null; } if (m.emissiveMap) { own.push(m.emissiveMap); m.emissiveMap = null; } if (m.color) m.color.set(m.isMeshBasicMaterial ? '#b8bcc2' : '#a8adb4'); if (m.emissive) m.emissive.set('#000'); if (m.isShaderMaterial && !o.isPoints) o.visible = false; } });
  if (STAGE === 'gray' || STAGE === 'dress' || STAGE === 'light') { skyMesh.visible = false; dust.visible = false; root.traverse(o => { if (o.material === glassM) o.material = new THREE.MeshBasicMaterial({ color: '#0a0f1a' }); }); }

  { const D = new URLSearchParams(location.search).get('dbg') || ''; if (D.includes('nosky')) skyMesh.visible = false; if (D.includes('nodust')) dust.visible = false; if (D.includes('nofloat')) cups.visible = pouches.visible = false; if (D.includes('noarm')) arm.visible = false; if (D.includes('noshell')) SH.visible = false; if (D.includes('noglass')) root.traverse(o => { if (o.material && o.material.isShaderMaterial && o !== skyMesh && !o.isPoints) o.visible = false; }); }   // 测性能用：逐项关掉看各花多少
  // ===== 每帧 =====
  const rot = new THREE.Matrix4(), rot3 = new THREE.Matrix3(), axis = V(.18, 1, .12).normalize();
  const EJ = [];            // 正在弹出去的卡片
  const ejectM = new THREE.MeshStandardMaterial({ color: '#fffaf0', roughness: .7, side: THREE.DoubleSide, emissive: '#ffffff', emissiveIntensity: .25 });
  const ejectG = new THREE.PlaneGeometry(.8, .56);
  const puffTex = textTex(64, 64, (c, w, h) => { const g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h); });
  let clock = 0, pendingEj = [];
  const AIR_OUT = V(AL.x + .45, AL.y, AL.z);
  // ===== 真实地球：太阳位置按真实 UTC 算（每 20 秒更新一次）、自转、观景模式 =====
  // 地球只有一个、固定在世界里（2026-10-25）：全景里从左墙舷窗 / 舱外背景看到的，和按 E 飞到舷窗前往外看到的，是同一个地球、同一条地平线、同一片云。
  //   方向 / 角半径按「两条视线都落在地平线上」算：全景镜头穿过大圆窗的视线 ≈ (-.34,-.48,-.81)，舷窗正前方朝外 = -x（略低 10°）——
  //   地心取在两条视线的角平分线往下 40°，角半径 50°：两条视线都刚好擦着地平线（大气边缘）。?earth=x,y,z,角半径 仍可调。
  // 2026-10-25（第二版）：Evan 要「圆窗里看得见大部分或整个地球」——
  //   HIGH（默认）：地心距 4.2 个地球半径（高约 2 万 km），地球盘半张角 13.8°，正对左墙大圆窗（-x）、整个圆盘在窗里、四周留一圈太空；朝窗的那面按真实太阳转成白天，比利时 / 欧洲在画面里，轨道慢慢转、会经过晨昏线
  //   LEO：原来的 408 km（国际空间站高度）：窗外一大片弧形地平线
  //   全景里左墙舷窗用「站在大圆窗正前方往外看」的方向取天空（glassMaterial 的 uVirt*），所以全景舷窗里和 E 观景看到的是同一幅；全景背景里不再另摆一个地球
  //   MID（默认，Evan 第三版）：地心距 2.45 个地球半径（高约 9,200 km），地球盘半张角 24°，比圆窗（约 19°）还大 —— 下面和两边被窗框裁掉，上面露出一段圆弧和太空：巨大、就在眼前，但看得出是个球
  //   NEAR（默认，Evan 第四版 10-25：「还要近一些，最开始那个版本更有感觉」）：地心距 1.45 个地球半径（高约 2,900 km），地球盘半张角 44°——几乎铺满圆窗，右上露出一段大圆弧和大气光边，和最早那版的构图一样
  const ALT = { near: { E: V(-.66, -.68, -.3).normalize(), A: Math.asin(1 / 1.3) }, mid: { E: V(-1, -.2, .05).normalize(), A: Math.asin(1 / 2.45) }, high: { E: V(-1, 0, 0), A: Math.asin(1 / 4.2) }, leo: { E: V(-.55, -1, 0).normalize(), A: Math.asin(6371 / (6371 + 408)) } };
  const ALT_ORDER = ['near', 'mid', 'high', 'leo'];
  let altitude = (() => { try { const v = localStorage.getItem('officeAltitude3'); return ALT[v] ? v : 'near'; } catch { return 'near'; } })();
  function setAltitude(a) { altitude = ALT[a] ? a : 'near'; try { localStorage.setItem('officeAltitude3', altitude); } catch { } }
  SKYU.uVirtOn.value = 1; SKYU.uVirtC.value.copy(WIN.c);
  let orbit0 = null, base0 = null, base0near = false;   // HIGH：开场那一刻朝窗那面的经度（白天、靠近比利时），之后随轨道慢慢转
  const EV = { get E() { return ALT[altitude].E; } };   // 观景：按国际空间站的真实高度 408 km（地球半张角 70°）—— 窗外是一大片弧形地平线，不是一个小球
  const VIEWP = { center: WIN.c, normal: WIN.n, r: WIN.r, fov: 50 };   // 观景：飞到中间那扇大圆窗正前方（main.js 按画面比例算距离，保证圆窗大而居中、正圆）
  const CITIES = [['BELGIUM', 50.6, 4.7], ['CHONGQING', 29.56, 106.55]];
  const SUN = { lat: 0, lon: 0, stamp: '' }, sunE = V(1, 0, 0), Mt = new THREE.Matrix3(), up = V(0, 1, 0), camPos = V();
  let viewU = 0, sunAt = -1e12, markers = true;
  const wrap = a => ((a % 360) + 540) % 360 - 180;
  const UTC_FIX = (() => { const u = new URLSearchParams(location.search).get('utc'); const v = u ? Date.parse(u) : NaN; return Number.isFinite(v) ? v : null; })();   // 测试 / 截图用：?utc=2026-10-25T08:00Z 把太阳拨到某个时刻
  const UPV = V(), TOWARD = V(-1, 0, 0), FWD = V(), NORTH = V(0, 1, 0), EVE = V();
  // 轨道时钟：观景时飞船沿轨道往前飞（真实 92.7 分钟一圈太慢，放大 ×N；昼夜仍按真实 UTC，所以会飞进晨昏线、偶尔看到日出日落）
  let orbitMs = UTC_FIX ?? Date.now(), orbitSpeed = (() => { try { return +localStorage.getItem('officeOrbitSpeed') || 10; } catch { return 10; } })();
  function setOrbitSpeed(n) { orbitSpeed = n; try { localStorage.setItem('officeOrbitSpeed', String(n)); } catch { } }
  let flare = 0; const GLOW_WARM = new THREE.Color('#ffc890');
  // 观景时脚下的那一点：模拟一条国际空间站式轨道（倾角 51.6°、92.7 分钟一圈、地球在下面自转），按真实时间走 —— 每分钟大约飞过 4 个经度
  const GT = { lat: 0, lon: 0 };
  function groundTrack(ms, msE = ms) { const i = 51.6 * Math.PI / 180, u = (ms / (92.7 * 60000)) % 1 * Math.PI * 2; GT.lat = Math.asin(Math.sin(i) * Math.sin(u)) * 180 / Math.PI; GT.lon = wrap(Math.atan2(Math.cos(i) * Math.sin(u), Math.cos(u)) * 180 / Math.PI + SUN.lon + 6); return GT; }   // 轨道面差不多含着太阳（β 角约 −7°）：每圈都会正对着飞进日出、飞出日落
  function earthTick(t, dt) {
    const now = UTC_FIX ?? Date.now();
    if (now - sunAt > 20000) { sunAt = now; const sp = subsolar(new Date(now)); SUN.lat = sp.lat; SUN.lon = sp.lon; SUN.stamp = new Date(now).toISOString().slice(0, 16).replace('T', ' ') + ' UTC'; sunE.copy(latlon(sp.lat, sp.lon)); SKYU.uSunE.value.copy(sunE); }
    const e = viewU * viewU * (3 - 2 * viewU);   // e 只管着色（太阳 / 光晕）；地球的位置、朝向、地表全景和观景一模一样
    orbitMs += dt * 1000 * orbitSpeed;
    // 飞船姿态的极慢微摆（±0.7°，周期 25–40 秒）：地球的角度缓缓变；不抖
    EVE.copy(EV.E).applyAxisAngle(V(0, 0, 1), .012 * Math.sin(t * .17)).applyAxisAngle(V(1, 0, 0), .009 * Math.sin(t * .23 + 1.3)).normalize();
    const E = SKYU.uEarthDir.value.copy(EVE); SKYU.uEarthA.value = ALT[altitude].A; SKYU.uThin.value = altitude === 'leo' ? 0 : 1;
    let lat0, lon0;
    if (altitude !== 'leo') {   // 盘心：北纬 22°（MID 30°）、经度从「太阳底下往比利时那边挪一半」开始，随轨道往东慢慢转（MID 约 3.4 小时一圈、HIGH 约 8.5 小时，Orbit speed 放大）。北朝上、东在画面右边 → 地表、云、城市灯从右往左流过
      if (base0 == null && SUN.stamp) { base0 = wrap(SUN.lon + .55 * wrap(4.7 - SUN.lon)); orbit0 = orbitMs; }
      if (altitude === 'near' && base0 != null && !base0near) { base0near = true; base0 = 0; orbit0 = orbitMs; }   // NEAR：盘心在比利时西南 ~20°，窗中央（离盘心 ~33°、往右上）正好落在欧洲上空——白天是亮的欧洲，夜里是一片城市灯光（Evan 喜欢的最早那版）
      lat0 = altitude === 'high' ? 22 : altitude === 'near' ? 40 : 30; lon0 = wrap((base0 ?? 0) + (orbitMs - (orbit0 ?? orbitMs)) / (({ near: 2.2, mid: 3.4 }[altitude] ?? 8.5) * 3600e3) * 360);
      orient(SKYU.uEarthRot.value, E.clone().negate(), V(0, 1, 0), lat0, lon0, null);   // 北朝上
    } else {
      const g = groundTrack(orbitMs, now); lat0 = g.lat; lon0 = g.lon;   // 脚下 = 轨道上此刻那一点
      const g2 = groundTrack(orbitMs + 30000, now); FWD.copy(latlon(g2.lat, g2.lon)).sub(latlon(lat0, lon0)).normalize();   // 飞行方向朝窗外的地平线：地面从地平线那头朝你流过来
      UPV.set(0, 0, -1).applyAxisAngle(V(1, 0, 0), .006 * Math.sin(t * .13)).normalize();   // 飞行方向 = 窗外画面的右边（-z）：地面从右往左流过（和 MID / HIGH 一样）
      orient(SKYU.uEarthRot.value, E.clone().negate(), UPV, lat0, lon0, FWD);
    }
    orient(SKYU.uEarthRotC.value, V(0, 0, 1), up, 28, wrap(70 + t * .3));
    Mt.copy(SKYU.uEarthRot.value).transpose(); SKYU.uSunDir.value.copy(sunE).applyMatrix3(Mt).normalize();
    SKYU.uCloudShift.value = (t * .00002) % 1; SKYU.uView.value = e;
    // 日出 / 日落：太阳刚好在地平线附近、又在窗的方向上 → 窗边那盏灯变暖变亮，窗框上一道光晕
    { const sw = SKYU.uSunDir.value, vis = Math.acos(Math.max(-1, Math.min(1, sw.dot(E)))) - SKYU.uEarthA.value, look = -sw.x;
      flare = e * Math.max(0, Math.min(1, vis / .05 + 1)) * Math.exp(-Math.pow(vis / .12, 2)) * Math.max(0, Math.min(1, (look - .55) / .3)); }
    if (EARTH.ready && !STAGE) SKYU.uReal.value = Math.min(1, SKYU.uReal.value + dt * 1.2);
  }
  // 观景模式（main.js 的 E 键）：u = 0 全景 … 1 观景；main.js 每帧告诉进度，镜头它自己飞
  function setView(u) { viewU = u; if (u > .01) EARTH.decode8k(); if (u >= 1) EARTH.upload8k(); }   // 8K：进观景就后台解码；镜头停稳了才上传（上传会卡一下，不放在飞行途中）
  const viewpoint = () => VIEWP, viewpointF = () => VIEWF;
  const viewInfoF = () => `Station exterior · nadir cupola · ${sunlitNow > .5 ? 'in sunlight' : 'in Earth\'s shadow'}`;
  const viewInfo = () => `${{ near: 'Altitude ≈ 1,900 km', mid: 'Altitude ≈ 9,200 km', high: 'Altitude ≈ 20,000 km', leo: 'Altitude 408 km (ISS)' }[altitude]} · live sun position for ${SUN.stamp}`;
  // 角落的小地图：真实地表（同一张 NASA 图）+ 此刻的昼夜 + 比利时 / 重庆 + 我们这一圈轨道和此刻的位置
  let mapBase = null;
  function drawMap(c, w, h) {
    const img = EARTH.S.day?.image; if (!img) return false;
    if (!mapBase || mapBase.width !== w) { mapBase = document.createElement('canvas'); mapBase.width = w; mapBase.height = h; const b = mapBase.getContext('2d'); b.save(); b.translate(0, h); b.scale(1, -1); b.drawImage(img, 0, 0, w, h); b.restore(); }   // 贴图是上下翻过的（flipY），画回来
    c.drawImage(mapBase, 0, 0);
    const sh = c.getImageData(0, 0, w, h), d = sh.data, se = sunE;
    for (let y = 0; y < h; y++) { const la = (90 - (y + .5) / h * 180) * D2R_, cl = Math.cos(la), sl = Math.sin(la); for (let x = 0; x < w; x++) { const lo = ((x + .5) / w * 360 - 180) * D2R_, cs = cl * Math.cos(lo) * se.x + sl * se.y - cl * Math.sin(lo) * se.z, k = cs > .05 ? 1 : cs < -.12 ? .22 : .22 + .78 * (cs + .12) / .17, i = (y * w + x) * 4; d[i] *= k; d[i + 1] *= k; d[i + 2] *= k * (k < 1 ? 1.15 : 1); } }
    c.putImageData(sh, 0, 0);
    const P = (la, lo) => [(lo + 180) / 360 * w, (90 - la) / 180 * h];
    c.strokeStyle = 'rgba(143,240,255,.7)'; c.lineWidth = 1.2; c.setLineDash([3, 3]); c.beginPath(); const now = UTC_FIX ?? Date.now(); let last = null;
    for (let k = -46; k <= 46; k++) { const q = groundTrack(orbitMs + k * 60000, now), [x, y] = P(q.lat, q.lon); if (last !== null && Math.abs(x - last) > w / 2) c.moveTo(x, y); else c.lineTo(x, y); last = x; } c.stroke(); c.setLineDash([]);
    const me = groundTrack(orbitMs, now), [mx, my] = P(me.lat, me.lon); c.fillStyle = '#8ff0ff'; c.beginPath(); c.moveTo(mx, my - 5); c.lineTo(mx + 5, my); c.lineTo(mx, my + 5); c.lineTo(mx - 5, my); c.fill();
    const [sx, sy] = P(SUN.lat, SUN.lon); c.fillStyle = '#ffd36a'; c.beginPath(); c.arc(sx, sy, 4, 0, 6.283); c.fill();
    if (markers) for (const [name, la, lo] of CITIES) { const [x, y] = P(la, lo), day = latlon(la, lo).dot(sunE) > 0; c.fillStyle = day ? '#ffd36a' : '#8ff0ff'; c.strokeStyle = '#000'; c.lineWidth = 2; c.beginPath(); c.arc(x, y, 3.5, 0, 6.283); c.fill(); c.stroke(); c.font = '700 10px Menlo,monospace'; c.lineWidth = 3; const t = `${name[0] + name.slice(1).toLowerCase()} · ${day ? 'day' : 'night'}`; c.strokeText(t, x + 6, y + 3); c.fillText(t, x + 6, y + 3); }
    return true;
  }
  function cityMarkers() {
    if (!markers || viewU < .9) return [];
    const E = SKYU.uEarthDir.value, A = SKYU.uEarthA.value, D = 1 / Math.sin(A), out = [];
    for (const [name, la, lo] of CITIES) {
      const ce = latlon(la, lo), cw = ce.clone().applyMatrix3(Mt), P = E.clone().multiplyScalar(D).add(cw);
      if (cw.dot(P) > -.12 * P.length()) continue;   // 在地球背面 / 太贴边：不标
      const dir = P.normalize(), tt = (WIN.c.x - camPos.x) / dir.x; if (!(tt > 0)) continue;
      const hit = camPos.clone().addScaledVector(dir, tt); if (Math.hypot(hit.y - WIN.c.y, hit.z - WIN.c.z) > WIN.r * .9) continue;   // 只标在圆窗里面
      const day = ce.dot(sunE) > 0, p = camPos.clone().addScaledVector(dir, 40);
      out.push({ text: `◉ ${name} · ${day ? 'DAY' : 'NIGHT'}`, p, col: day ? '#ffd36a' : '#8ff0ff', a: Math.min(1, (viewU - .9) * 10) });
    }
    return out;
  }
  function update(t, dt, env = {}) {
    clock = t; if (env.cam) camPos.copy(env.cam.position);
    SKYU.uTime.value = t;
    earthTick(t, dt);
    if (EXT && window.__extOff) { EXT.group.visible = false; EXT.mask.visible = false; } else if (EXT && env.cam) { EXT.mask.visible = true; const sd = SKYU.uSunDir.value, ang = Math.acos(Math.max(-1, Math.min(1, sd.dot(SKYU.uEarthDir.value)))), A = SKYU.uEarthA.value; sunlitNow = Math.max(0, Math.min(1, (ang - A + .04) / .08)); EXT.update(t, { cam: env.cam, W: ctx.R.domElement.width, H: ctx.R.domElement.height, sunlit: sunlitNow, sunDir: sd }); }   // 舱外：日照 / 地影、帆板跟踪太阳
    dust.material.uniforms.uTime.value = t;
    placeFloat(t);
    gneedle.rotation.z = -.35 + Math.sin(t * 2.3) * .015 + Math.sin(t * 7.1) * .006;
    drawRead(t);
    arm.rotation.y = -.5 + Math.sin(t * .05) * .25; a1.rotation.z = -.55 + Math.sin(t * .09) * .1; a2.rotation.z = 1.75 + Math.sin(t * .11 + 1) * .2; eff.rotation.z = .7 + Math.sin(t * .13) * .35;
    // 弹卡片
    for (const e of pendingEj.splice(0)) EJ.push({ ...e, t0: t });
    let alarm = 0;
    for (let i = EJ.length - 1; i >= 0; i--) {
      const e = EJ[i], u = t - e.t0;
      alarm = Math.max(alarm, u < 1.0 ? Math.min(1, u * 3) : Math.max(0, 1 - (u - 1.0) / 1.2));
      if (u > .85 && !e.mesh) {
        e.mesh = new THREE.Mesh(ejectG, ejectM); e.mesh.castShadow = false; root.add(e.mesh);
        e.puffs = [0, 1, 2, 3].map(() => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex, color: '#dfe8f4', transparent: true, depthWrite: false, opacity: 0 })); root.add(sp); return sp; });
        e.vel = V(.9 + hash(e.k) * .4, 2.5 + hash(e.k + 1) * .4, 1.3 + hash(e.k + 2) * .5); e.spin = V(hash(e.k + 3) * 1.6 - .8, hash(e.k + 4) * 2 - 1, hash(e.k + 5) * 1.6 - .8);
      }
      if (e.mesh) {   // 卡片翻滚着飞出舱外、往上往镜头这边飘走，身后一串白色的泄压雾
        const s = u - .85, pos = (k) => AIR_OUT.clone().addScaledVector(e.vel, k).add(V(0, -.35 * k * k * .0, 0));
        e.mesh.position.copy(pos(s)); e.mesh.rotation.set(e.spin.x * s, e.spin.y * s - Math.PI / 2, e.spin.z * s); e.mesh.scale.setScalar(Math.min(1, s * 4));
        e.puffs.forEach((sp, j) => { const k = Math.max(0, s - .18 * (j + 1)); sp.position.copy(pos(k)); const ps = .3 + (s - k) * 1.6; sp.scale.set(ps, ps, 1); sp.material.opacity = k > 0 ? Math.max(0, .55 - (s - k) * .5) : 0; });
      }
      if (u > 5.5) { if (e.mesh) { root.remove(e.mesh, ...e.puffs); e.puffs.forEach(sp => sp.material.dispose()); } EJ.splice(i, 1); }
    }
    beam.material.opacity = alarm * .55; beacon.rotation.y = t * 7 * (alarm > .01 ? 1 : 0); beaconDome.material.color.set(alarm > .01 ? '#ffb060' : '#7a3a10');
    if (env.rig?.earthglow) { const L = env.rig.earthglow; L.intensity = 9 * (1 - .8 * viewU) + flare * 13; L.color.set('#8fd0ff').lerp(GLOW_WARM, flare); }   // 观景时窗边那盏地球光调暗：圆窗外是舱内暗处；日出时变暖变亮
    if (env.rig?.airlock) env.rig.airlock.intensity = 7 * (.85 + .15 * Math.sin(t * 1.3)) + alarm * (10 + 4 * Math.sin(t * 14));
  }
  // 卡片归档 → 从气闸弹出去（只是动画，不动任何数据）
  function onEvent(name, data) { if (name === 'toggleMarkers') { markers = !markers; return; } if (name === 'cardArchived' && EJ.length + pendingEj.length < 6) pendingEj.push({ title: String(data?.title || 'card'), k: hash(clock + EJ.length) * 100 }); }
  // 跟着弹出去的卡片走的小标签（main.js 画在 2D 叠加层上）
  function labels(t) { return cityMarkers().concat(EJ.filter(e => e.mesh && t - e.t0 < 3.4).map(e => ({ text: `✓ ARCHIVED · ${e.title.length > 22 ? e.title.slice(0, 21) + '…' : e.title}`, p: e.mesh.position.clone().add(V(0, .45, 0)), col: '#6fe3ff', a: Math.min(1, (t - e.t0 - .85) * 4, (3.4 - (t - e.t0)) * 2) }))); }
  function dispose() {
    for (const e of EJ) if (e.mesh) { root.remove(e.mesh, ...e.puffs); e.puffs.forEach(sp => sp.material.dispose()); }
    EJ.length = 0; EXT?.dispose(); ejectM.dispose(); ejectG.dispose(); puffTex.dispose(); own.forEach(t => t.dispose()); earthRT.dispose(); EARTH.release();
  }
  return { dyn: OF.dyn, stations: OF.stations, stats: { shell: stats }, update, onEvent, labels, dispose, sky: SKYU, setView, viewpoint, viewInfo, drawMap, setOrbitSpeed, get orbitSpeed() { return orbitSpeed; }, setAltitude, get altitude() { return altitude; }, viewpointF, viewInfoF, get flare() { return flare; }, earth: EARTH, sun: SUN,
    activate() { if (!STAGE) { clearTimeout(this._et); this._et = setTimeout(() => EARTH.ensure(), 1500); } },   // 挂上太空：等转场走完再加载 NASA 4K 贴图（加载完淡入）
    deactivate() { clearTimeout(this._et); EARTH.release(); },            // 离开太空：贴图全部释放
  };
}

// 合并几个简单几何（不分材质，给实例化网格用）
function mergeSimple(list) {
  const pos = [], nor = [];
  for (let g of list) { g = g.index ? g.toNonIndexed() : g; pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); g.dispose(); }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); return out;
}
