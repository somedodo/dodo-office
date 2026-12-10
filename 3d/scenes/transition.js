// scenes/transition.js — 场景转场：「镜头轻推 + 噪点溶解 + 新场景主色的光边」；换团队（换一家公司）用另一种：「百叶翻牌」—— 画面切成 14 条横条，像交易所翻牌一样从上往下一条条翻到新公司，每条翻的时候边上一道新公司主色的光。
// 做法：切换那一帧把旧画面拷进一张贴图（copyFramebufferToTexture，零额外绘制），马上换上新场景；
//      之后 0.8 秒里，合成器最后多一道全屏 pass：旧画面（跟着镜头一起轻推放大）被一圈从画面中心往外扩的噪点边吃掉，边上一道新场景主色的细光。
//      不在转场时这道 pass 是关着的（零开销）。
import * as THREE from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

const SHADER = {
  uniforms: { uMode: { value: 0 }, tDiffuse: { value: null }, tSnap: { value: null }, uP: { value: 0 }, uAspect: { value: 16 / 9 }, uAccent: { value: new THREE.Color('#ffffff') }, uPush: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `
uniform sampler2D tDiffuse, tSnap; uniform float uP, uAspect, uPush, uMode; uniform vec3 uAccent; varying vec2 vUv;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main(){
  vec4 neu = texture2D(tDiffuse, vUv);
  if (uMode > 0.5) {   // 换公司：百叶翻牌
    float N = 14.0, yy = (1.0 - vUv.y) * N, row = floor(yy), fy = fract(yy);
    float local = clamp((uP - row / N * 0.5) / 0.42, 0.0, 1.0);
    float sc = abs(cos(local * 3.14159265));
    float inside = step(abs(fy - 0.5), 0.5 * sc + 0.0005);
    float ys = (row + 0.5 + (fy - 0.5) / max(sc, 0.001)) / N;
    vec2 suv = vec2(vUv.x, 1.0 - ys);
    vec3 face = local > 0.5 ? texture2D(tDiffuse, suv).rgb : texture2D(tSnap, 0.5 + (suv - 0.5) / (1.0 + uPush)).rgb;
    vec3 col = face * (0.45 + 0.55 * sc) * inside;
    float rim = step(abs(abs(fy - 0.5) - 0.5 * sc), 0.03) * inside * (1.0 - sc) * step(0.001, local) * step(local, 0.999);
    col += uAccent * rim * 0.9;
    if (local >= 1.0) col = neu.rgb;
    gl_FragColor = vec4(col, 1.0); return;
  }
  vec2 c = vUv - 0.5; c.x *= uAspect;
  float n = n2(vUv * vec2(uAspect, 1.0) * 5.0) * 0.65 + n2(vUv * vec2(uAspect, 1.0) * 17.0) * 0.35;
  float r = length(c) * 1.05 + (n - 0.5) * 0.22;
  float front = uP * 1.45 - 0.12;                          // 溶解前沿：从中心往外扩
  float keep = smoothstep(front - 0.018, front + 0.018, r);  // 1 = 还是旧画面
  vec2 su = 0.5 + (vUv - 0.5) / (1.0 + uPush);              // 旧画面跟着镜头轻推放大
  vec3 old = texture2D(tSnap, su).rgb;
  float edge = exp(-pow((r - front) / 0.014, 2.0)) * (1.0 - smoothstep(0.7, 1.0, uP));
  vec3 col = mix(neu.rgb, old, keep) + uAccent * edge * 0.6;
  gl_FragColor = vec4(col, 1.0);
}`,
};

export function makeTransition(R, composer) {
  const pass = new ShaderPass(SHADER); pass.enabled = false; composer.addPass(pass);
  let snap = null, T = null;
  const D = 0.8;   // 秒
  return {
    pass,
    get active() { return !!T; },
    // 在「这一帧已经画完旧场景」之后调用：拷贝旧画面，准备开始
    begin(t, accent, w, h, mode = 0) {
      if (!snap || snap.image.width !== w || snap.image.height !== h) { snap?.dispose(); snap = new THREE.FramebufferTexture(w, h); }
      R.setRenderTarget(null); R.copyFramebufferToTexture(snap);
      pass.uniforms.tSnap.value = snap; pass.uniforms.uAspect.value = w / h; pass.uniforms.uAccent.value.set(accent || '#ffffff'); pass.uniforms.uP.value = 0;
      pass.uniforms.uMode.value = mode; T = { t0: t, d: mode ? .95 : D, mode }; pass.enabled = true;
    },
    // 每帧（渲染之前）：返回镜头轻推量（0..~0.05）
    tick(t) {
      if (!T) return 0;
      const u = Math.min(1, (t - T.t0) / T.d), e = u * u * (3 - 2 * u), push = .05 * Math.sin(Math.PI * Math.min(1, u * 1.1));
      pass.uniforms.uP.value = T.mode ? u : e; pass.uniforms.uPush.value = push * 1.2;
      if (u >= 1) { T = null; pass.enabled = false; }
      return push;
    },
    // 预热着色器（开机时调一次，第一次转场就不卡）
    warm(w, h) { if (!snap) snap = new THREE.FramebufferTexture(w, h); pass.uniforms.tSnap.value = snap; R.compile(pass.fsQuad._mesh, new THREE.OrthographicCamera()); },
  };
}
