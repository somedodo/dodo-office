// scenes/kit.js — 场景模块共用的小工具：清理（dispose）、分帧构建、合批烘焙、贴图。
// 场景模块只 import 这里和 three，不直接碰 main.js 的内部。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
export { textTex } from '../props3d.js';
export { buildOffice, HOLO_AT, PIPE, WEBWIN, FONT, STATIONS, ADVISORS, COUNCIL, councilAt, CREW_SHIFT, crewX, crewZ, shiftNew } from '../office3d.js';
export { KB } from '../desk3d.js';
export { ROUTE } from '../crowd.js';
export { MEGA as MEGA_AT } from '../mega3d.js';   // 上空超大屏的位置（基因实验室把蛋白全息挂在它前面）

// 把一棵树里所有几何、材质、贴图（含 ShaderMaterial uniforms 里的贴图）都 dispose 掉；返回释放了多少件
export function disposeTree(root) {
  const geos = new Set(), mats = new Set(), texs = new Set();
  root.traverse(o => {
    if (o.geometry) geos.add(o.geometry);
    const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of ms) {
      mats.add(m);
      for (const k in m) { const v = m[k]; if (v && v.isTexture) texs.add(v); }
      if (m.uniforms) for (const k in m.uniforms) { const v = m.uniforms[k]?.value; if (v && v.isTexture) texs.add(v); if (Array.isArray(v)) v.forEach(x => x?.isTexture && texs.add(x)); }
    }
  });
  geos.forEach(g => g.dispose()); mats.forEach(m => m.dispose()); texs.forEach(t => t.dispose());
  root.removeFromParent(); root.clear();
  return { geometries: geos.size, materials: mats.size, textures: texs.size };
}

// 分帧构建：每片最多 budgetMs 毫秒，超了就让出一帧（场景在 build 里隔一段 await ctx.step()）
export function slicer(budgetMs = 8) {
  let t0 = performance.now();
  return async () => {
    if (performance.now() - t0 < budgetMs) return;
    await new Promise(r => (window.requestIdleCallback ? requestIdleCallback(() => r(), { timeout: 60 }) : setTimeout(r, 16)));
    t0 = performance.now();
  };
}

// 静态件合批：group 里的不透明网格合并成少数几个网格（透明件 / InstancedMesh / userData.keep 原样保留）。
// palette=true（默认）：没贴图、不发光的 MeshStandardMaterial 不再按「材质」分，而是按「粗糙度 / 金属度 / 单双面 / 投不投影」分，
//   颜色烘进顶点色 —— 几十种纯色材质 → 两三个网格（= 两三次 draw call）。有贴图的照旧按材质分。
export function bake(group, { shadows = true, palette = true } = {}) {
  group.updateMatrixWorld(true);
  const buckets = new Map(), keep = [], pal = new Map();
  const plain = m => palette && m.isMeshStandardMaterial && !m.map && !m.emissiveMap && !m.normalMap && m.emissive.getHex() === 0 && !m.transparent && !m.vertexColors;
  group.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh) { if (o.isInstancedMesh) keep.push(o); return; }
    const m = o.material;
    if (Array.isArray(m) || (m.transparent && m.opacity < 1) || o.userData.keep) { keep.push(o); return; }
    const cast = !!o.castShadow;
    if (plain(m)) {
      const key = `pal|${m.roughness.toFixed(2)}|${m.metalness.toFixed(2)}|${m.side}|${cast}`;
      if (!pal.has(key)) pal.set(key, { m: new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: m.roughness, metalness: m.metalness, side: m.side }), cast, list: [], fromPal: true });
      pal.get(key).list.push(o); return;
    }
    const key = m.uuid + (cast ? 's' : '');
    if (!buckets.has(key)) buckets.set(key, { m, cast, list: [] });
    buckets.get(key).list.push(o);
  });
  const out = new THREE.Group(); let before = 0, after = 0; const oldMats = new Set();
  for (const B of [...buckets.values(), ...pal.values()]) {
    const { m, cast, list, fromPal } = B; before += list.length;
    const geos = list.map(o => {
      const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
      if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      if (fromPal) { const c = o.material.color, n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); oldMats.add(o.material); }
      else if (m.vertexColors && !g.attributes.color) g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3));
      else if (!m.vertexColors && g.attributes.color) g.deleteAttribute('color');
      g.applyMatrix4(o.matrixWorld); return g;
    });
    const merged = mergeGeometries(geos, false); geos.forEach(g => g.dispose());
    const mesh = new THREE.Mesh(merged, m); mesh.castShadow = shadows && cast && !m.isMeshBasicMaterial; mesh.receiveShadow = !m.isMeshBasicMaterial; out.add(mesh); after++;
  }
  for (const o of keep) { o.updateMatrixWorld(true); const c = o.clone(); c.matrixAutoUpdate = false; c.matrix.copy(o.matrixWorld); out.add(c); before++; after++; }
  group.traverse(o => { if (o.isMesh && !o.isInstancedMesh && !keep.includes(o)) o.geometry.dispose(); });
  group.clear(); group.add(out);
  return { before, after };
}

// 圆角方块（布景用：圆角细分 2 段）
// seg 不给时：小件（最短边 < 0.3）圆角只分 1 段，三角形少三分之二
export const rbox = (w, h, d, r, m, seg) => { seg = seg ?? (Math.min(w, h, d) < .3 ? 1 : 2); const o = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2, h / 2, d / 2)), m); o.castShadow = o.receiveShadow = true; return o; };
export const std = (col, o = {}) => { const { rough, metal, ...rest } = o; return new THREE.MeshStandardMaterial({ color: col, roughness: rough ?? .6, metalness: metal ?? 0, ...rest }); };
export const hash = n => { n = Math.sin(n * 127.1 + 311.7) * 43758.5453; return n - Math.floor(n); };

// 护照印章的通用画法：橡皮章质感（双圈 / 六边形 / 圆角方框 + 环形字 + 中间大字 + 小图标 + 做旧的漏墨斑点）
// o：{ shape: 'circle'|'hex'|'rect', ink, top, mid, bottom, date, icon(c, cx, cy, r) }
export function drawStamp(c, S, o) {
  const cx = S / 2, cy = S / 2, R = S * .44, ink = o.ink || '#c0304a';
  c.save(); c.clearRect(0, 0, S, S); c.translate(cx, cy); c.rotate(o.tilt ?? -.12); c.translate(-cx, -cy);
  c.strokeStyle = c.fillStyle = ink; c.lineJoin = 'round';
  const path = (r) => {
    c.beginPath();
    if (o.shape === 'hex') { for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 - Math.PI / 2; c.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); } c.closePath(); }
    else if (o.shape === 'rect') c.roundRect(cx - r, cy - r * .74, r * 2, r * 1.48, r * .16);
    else c.arc(cx, cy, r, 0, Math.PI * 2);
  };
  c.lineWidth = S * .035; path(R); c.stroke(); c.lineWidth = S * .012; path(R * .86); c.stroke();
  // 环形小字（圆 / 六边形沿上弧；方框直接写在上下边）
  const ring = (txt, top) => {
    if (!txt) return; c.font = `700 ${S * .072}px "Avenir Next Condensed","Avenir Next",sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
    if (o.shape === 'rect') { c.fillText(txt, cx, cy + (top ? -1 : 1) * R * .56); return; }
    const chars = [...txt], span = Math.min(Math.PI * .95, chars.length * .13), r = R * .72;
    chars.forEach((ch, i) => { const a = (top ? -Math.PI / 2 : Math.PI / 2) + (top ? 1 : -1) * (i - (chars.length - 1) / 2) * span / Math.max(1, chars.length - 1); c.save(); c.translate(cx + Math.cos(a) * r, cy + Math.sin(a) * r); c.rotate(a + (top ? Math.PI / 2 : -Math.PI / 2)); c.fillText(ch, 0, 0); c.restore(); });
  };
  ring(o.top, true); ring(o.bottom, false);
  if (o.icon) { c.save(); c.lineWidth = S * .02; o.icon(c, cx, cy - R * .2, R * .26); c.restore(); }
  c.font = `800 ${S * (o.midSize || .13)}px "Avenir Next Condensed","Avenir Next",sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(o.mid || '', cx, cy + R * .2);
  if (o.date) { c.font = `600 ${S * .055}px Menlo,monospace`; c.fillText(o.date, cx, cy + R * .43); }
  // 做旧：随机擦掉一些墨（像真的橡皮章）
  c.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 260; i++) { const x = hash(i * 1.7 + S) * S, y = hash(i * 3.1 + 7) * S, r = .4 + hash(i * 5.3) * S * .008; c.globalAlpha = .35 + hash(i * 9.1) * .6; c.beginPath(); c.arc(x, y, r, 0, 6.283); c.fill(); }
  c.restore(); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
}
// 场景图标：24×24 的线条 SVG（currentColor），切换器里用
export const svg = body => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
