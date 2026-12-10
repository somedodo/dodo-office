// keyfx.js — 按键动效（2026-10-26，Evan：「敲键盘的应该加个动效」）：每一下真正按下，从那颗键帽上冒一圈涟漪 + 三颗小火花。
// 和按键音、屏幕打字同一个事件（typist.press）触发，同一帧出现。
// 便宜：一个对象池（THREE.Points，固定 POOL 个点、一次 draw call），每下只改池子里几个点的属性，不建新几何、不建新材质。
// 颜色 = 场景主色（keyGlow / accent）；暗调（neon / space / trading / genelab …）加法混合发光，亮调（day / ink / sky）普通混合，浅色墙前也看得清。
import * as THREE from 'three';

const POOL = 192, LIFE_R = .34, LIFE_S = .4;
const VS = `
attribute float aBirth, aKind; attribute vec3 aVel;
uniform float uTime, uH; varying float vU, vK;
void main(){
  float life = aKind < .5 ? ${LIFE_R.toFixed(2)} : ${LIFE_S.toFixed(2)}, age = uTime - aBirth, u = age / life;
  vU = u; vK = aKind;
  vec3 p = position + aVel * age - vec3(0., 1.4, 0.) * age * age * step(.5, aKind);   // 火花：往上蹦，带一点重力
  vec4 mv = modelViewMatrix * vec4(p, 1.);
  float world = aKind < .5 ? mix(.06, .3, sqrt(clamp(u, 0., 1.))) : .05;          // 涟漪越扩越大；火花是小点
  float px = world * projectionMatrix[1][1] * uH * .5 / -mv.z;
  gl_PointSize = (u < 0. || u > 1.) ? 0. : max(px, aKind < .5 ? 12. + 28. * u : 5.);  // 默认全景里也不小于几个像素
  gl_Position = projectionMatrix * mv;
}`;
const FS = `
uniform vec3 uCol; uniform float uLight; varying float vU, vK;
void main(){
  vec2 q = gl_PointCoord * 2. - 1.; float r = length(q);
  float a;
  if (vK < .5) a = smoothstep(.62, .78, r) * (1. - smoothstep(.82, 1., r)) * (1. - vU) * (1. - vU) * 1.4 + (1. - smoothstep(0., .5, r)) * max(0., .35 - vU) * 2.;   // 环 + 刚按下时中心一点亮
  else a = (1. - smoothstep(.2, 1., r)) * (1. - vU);
  if (a < .01) discard;
  vec3 c = mix(uCol * 1.6, uCol * .72, uLight);   // 亮调场景：颜色压深一点、不透明一点，浅色墙前才看得清
  gl_FragColor = vec4(c, clamp(a * mix(1., 1.5, uLight), 0., 1.));
}`;

export function makeKeyFx(scene) {
  const g = new THREE.BufferGeometry();
  const pos = new Float32Array(POOL * 3), vel = new Float32Array(POOL * 3), birth = new Float32Array(POOL).fill(-99), kind = new Float32Array(POOL);
  const A = { position: new THREE.BufferAttribute(pos, 3), aVel: new THREE.BufferAttribute(vel, 3), aBirth: new THREE.BufferAttribute(birth, 1), aKind: new THREE.BufferAttribute(kind, 1) };
  for (const k in A) { A[k].setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, A[k]); }
  const m = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uH: { value: 1080 }, uCol: { value: new THREE.Color('#ff6ad0') }, uLight: { value: 0 } } });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.renderOrder = 8; scene.add(pts);
  const _s = new THREE.Vector2();
  pts.onBeforeRender = r => { r.getDrawingBufferSize(_s); m.uniforms.uH.value = _s.y; };
  let head = 0, dirty = false, look = '';
  const put = (p, t, k, vx, vy, vz) => { const i = head; head = (head + 1) % POOL; pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z; vel[i * 3] = vx; vel[i * 3 + 1] = vy; vel[i * 3 + 2] = vz; birth[i] = t; kind[i] = k; dirty = true; };
  return {
    // 一下按键：p = 键帽顶面的世界坐标，t = 场景时间（和 desk3d 的 D.t 同一个钟），big = Bully 的回车（涟漪大一圈、火花多两颗）
    spawn(p, t, big = false) {
      put(p, t, 0, 0, 0, 0); if (big) put(p, t + .06, 0, 0, 0, 0);
      const n = big ? 5 : 3; for (let j = 0; j < n; j++) { const a = Math.random() * 6.283, s = .25 + Math.random() * .35; put(p, t, 1, Math.cos(a) * s, .9 + Math.random() * .7, Math.sin(a) * s); }
    },
    // 每帧：时间 + 场景配色（col = 主色，light = 亮调场景）
    update(t, col, light) {
      m.uniforms.uTime.value = t;
      const key = col + (light ? 'L' : 'D'); if (key !== look) { look = key; m.uniforms.uCol.value.set(col); m.uniforms.uLight.value = light ? 1 : 0; m.blending = light ? THREE.NormalBlending : THREE.AdditiveBlending; m.needsUpdate = true; }
      if (dirty) { for (const k in A) A[k].needsUpdate = true; dirty = false; }
    },
    pts,
  };
}
