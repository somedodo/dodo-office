// mail3d.js — 员工之间互发"邮件"：纸飞机（折纸 → 掷出 → 弧线滑翔、轻摆、尾迹 → 接住 → 展开）
// 性能：所有纸飞机是一个 InstancedMesh（1 次 draw call，金色那架用 instanceColor），所有信纸一个 InstancedMesh，
//       所有尾迹合并成一条预分配的带状网格（1 次 draw call，每帧只改顶点）。
import * as THREE from 'three';
import { textTex } from './props3d.js';
import { onTone } from './tone.js';

const MAX = 8, TN = 22;   // 最多同时 8 架；每条尾迹 22 段
function planeGeo() {
  // 机头朝 +z；两片机翼 + 一片龙骨（纸是双面的）
  const k = 1.45, N = [0, 0, .26 * k], L = [-.2 * k, .035 * k, -.2 * k], R = [.2 * k, .035 * k, -.2 * k], BK = [0, 0, -.22 * k], K = [0, -.075 * k, -.18 * k];   // 比真纸飞机大一号，全景里也看得见
  const tri = [N, BK, L, N, R, BK, N, K, BK];
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(tri.flat(), 3)); g.computeVertexNormals();
  g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(tri.length * 3).fill(1), 3));   // 白色顶点色：材质常开 vertexColors，场景换「化身」几何（带顶点色）时不用重编着色器
  return g;
}
export function makeMail(scene, { night = true } = {}) {
  const pm = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .7, side: THREE.DoubleSide, vertexColors: true, emissive: new THREE.Color(night ? '#c8d8ff' : '#000000'), emissiveIntensity: night ? .45 : 0 });
  const paperGeo = planeGeo(), planes = new THREE.InstancedMesh(paperGeo, pm, MAX); planes.castShadow = true; planes.count = 0; planes.frustumCulled = false;
  for (let i = 0; i < MAX; i++) planes.setColorAt(i, new THREE.Color('#ffffff'));
  scene.add(planes);
  const paper = textTex(64, 84, (c, w, h) => { c.fillStyle = '#fbfaf4'; c.fillRect(0, 0, w, h); c.fillStyle = '#9ab0d8'; for (let i = 0; i < 6; i++) c.fillRect(8, 16 + i * 11, w - 16 - (i % 3) * 8, 3); c.fillStyle = '#ff6a8a'; c.fillRect(8, 6, 18, 5); });
  const sm = new THREE.MeshStandardMaterial({ map: paper, roughness: .8, side: THREE.DoubleSide, emissive: new THREE.Color(night ? '#ffffff' : '#000000'), emissiveMap: paper, emissiveIntensity: night ? .3 : 0 });
  const sheets = new THREE.InstancedMesh(new THREE.PlaneGeometry(.3, .4), sm, MAX); sheets.count = 0; sheets.frustumCulled = false;
  for (let i = 0; i < MAX; i++) sheets.setColorAt(i, new THREE.Color('#ffffff'));
  scene.add(sheets);
  // 尾迹：每架 TN 段 → 2·TN 个顶点
  const NV = MAX * TN * 2, tp = new Float32Array(NV * 3), tc = new Float32Array(NV * 3), idx = [];
  for (let p = 0; p < MAX; p++) for (let k = 0; k < TN - 1; k++) { const a = (p * TN + k) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.BufferAttribute(tp, 3)); tg.setAttribute('color', new THREE.BufferAttribute(tc, 3)); tg.setIndex(idx);
  const trail = new THREE.Mesh(tg, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: night ? THREE.AdditiveBlending : THREE.NormalBlending, depthWrite: false, side: THREE.DoubleSide, opacity: night ? 1 : .5 }));
  trail.frustumCulled = false; trail.renderOrder = 7; scene.add(trail);
  const M = { planes, sheets, trail, tp, tc, night, paperGeo, avatar: null, trailCol: null };
  onTone(T => { M.night = T.dark; applyLook(M); trail.material.blending = T.dark ? THREE.AdditiveBlending : THREE.NormalBlending; trail.material.opacity = T.dark ? 1 : .5; });
  return M;
}
function applyLook(M) {
  const a = M.avatar, pm = M.planes.material, sm = M.sheets.material, n = M.night;
  pm.emissive.set(a?.emissive ?? (n ? '#c8d8ff' : '#000000')); pm.emissiveIntensity = a?.emissiveIntensity ?? (n ? .45 : 0); pm.roughness = a?.roughness ?? .7; pm.metalness = a?.metalness ?? 0;
  sm.emissive.set(n ? '#ffffff' : '#000000'); sm.emissiveIntensity = n ? .3 : 0;
}
// 场景「化身」：换纸飞机外形（geo：机头朝 +z、带 color 顶点色的几何；null = 回到纸飞机），可选 emissive / roughness / metalness / trail [r,g,b]
export function setMailAvatar(M, av) {
  const old = M.planes.geometry; M.avatar = av || null;
  M.planes.geometry = av?.geo || M.paperGeo;
  if (old !== M.paperGeo && old !== M.planes.geometry) old.dispose();
  M.trailCol = av?.trail || null; applyLook(M);
}

// 飞行路线：起点 a、终点 b、峰高 peak、可选途经点 via（绕障碍/穿门）。末段从上方俯冲接近收件人。
export function flightPath(a, b, { peak = 2.8, via = [], side = 0 } = {}) {
  const pts = [a.clone()];
  const d = b.clone().sub(a), flat = new THREE.Vector3(d.x, 0, d.z), L = flat.length(), dir = flat.clone().normalize(), right = new THREE.Vector3(dir.z, 0, -dir.x);
  if (via.length) { pts.push(a.clone().add(new THREE.Vector3(0, .5, 0)).addScaledVector(dir, .3)); via.forEach(v => pts.push(v.clone())); }
  else {
    pts.push(a.clone().addScaledVector(dir, L * .22).add(new THREE.Vector3(0, peak - a.y + .1, 0)).addScaledVector(right, side * .5));
    pts.push(a.clone().addScaledVector(dir, L * .55).add(new THREE.Vector3(0, peak - a.y + .25, 0)).addScaledVector(right, side));
    pts.push(b.clone().addScaledVector(dir, -L * .16).add(new THREE.Vector3(0, Math.max(.7, (peak - b.y) * .55), 0)).addScaledVector(right, side * .3));
  }
  pts.push(b.clone());
  return new THREE.CatmullRomCurve3(pts, false, 'centripetal');
}

const _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _s = new THREE.Vector3(1, 1, 1), _o = new THREE.Object3D(), _v = new THREE.Vector3(), _w = new THREE.Vector3();
// items：[{ kind:'plane'|'sheet', pos, curve?, u?, gold, scale, roll, face(Vector3 朝向点) }]；camPos 用来让尾迹带面向镜头
export function updateMail(M, items, camPos) {
  let np = 0, ns = 0, nt = 0;
  const gold = new THREE.Color('#ffc23a'), white = new THREE.Color('#ffffff');
  for (const it of items) {
    if (it.kind === 'sheet') {
      _o.position.copy(it.pos); if (it.face) _o.lookAt(it.face); else _o.rotation.set(0, 0, 0); _o.rotateZ(it.roll || 0); _o.scale.setScalar(it.scale ?? 1); _o.updateMatrix();
      M.sheets.setMatrixAt(ns, _o.matrix); M.sheets.setColorAt(ns, it.gold ? gold : white); ns++; continue;
    }
    _o.position.copy(it.pos);
    if (it.curve) { const tg = it.curve.getTangentAt(Math.min(.999, Math.max(.001, it.u))); _o.lookAt(_v.copy(it.pos).add(tg)); }
    else if (it.face) _o.lookAt(it.face);
    if (it.pitch) _o.rotateX(it.pitch);   // 飞向镜头的那架：机头抬起、机腹/机翼正对镜头（否则正面看只是一条线）
    _o.rotateZ(it.roll || 0); _o.scale.setScalar(it.scale ?? 1); _o.updateMatrix();
    M.planes.setMatrixAt(np, _o.matrix); M.planes.setColorAt(np, it.gold ? gold : white); np++;
    // 尾迹：沿曲线往回采样
    if (it.curve && nt < MAX) {
      const base = nt * TN * 2, col = it.gold ? [.8, .55, .15] : M.trailCol || (M.night ? [.3, .5, .75] : [1, 1, 1]);
      for (let k = 0; k < TN; k++) {
        const uu = Math.max(0, it.u - k * .012), p = it.curve.getPointAt(uu), tg = it.curve.getTangentAt(Math.max(.001, Math.min(.999, uu)));
        _w.copy(camPos).sub(p).normalize(); const off = new THREE.Vector3().crossVectors(tg, _w).normalize();
        const f = 1 - k / (TN - 1), wdt = .05 * f + .006, a = f * f * (it.trail ?? 1) * (uu > 0 ? 1 : 0);
        for (const [j, sg] of [[0, 1], [1, -1]]) { const i3 = (base + k * 2 + j) * 3; M.tp[i3] = p.x + off.x * wdt * sg; M.tp[i3 + 1] = p.y + off.y * wdt * sg; M.tp[i3 + 2] = p.z + off.z * wdt * sg; M.tc[i3] = col[0] * a; M.tc[i3 + 1] = col[1] * a; M.tc[i3 + 2] = col[2] * a; }
      }
      nt++;
    }
  }
  M.planes.count = np; M.sheets.count = ns; M.planes.instanceMatrix.needsUpdate = M.sheets.instanceMatrix.needsUpdate = true;
  if (M.planes.instanceColor) M.planes.instanceColor.needsUpdate = true; if (M.sheets.instanceColor) M.sheets.instanceColor.needsUpdate = true;
  M.trail.geometry.setDrawRange(0, nt * (TN - 1) * 6); M.trail.geometry.attributes.position.needsUpdate = M.trail.geometry.attributes.color.needsUpdate = true;
  M.trail.visible = nt > 0;
}
