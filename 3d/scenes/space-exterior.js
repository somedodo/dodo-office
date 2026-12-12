// scenes/space-exterior.js — 甲板中央天底穹顶窗（地板圆窗）往下看到的：空间站自己的外部（2026-10-25 Evan：地球在左舷窗外，地板窗朝下不该再看到地球）。
//   桁架 + 太阳能帆板（慢慢转着跟踪太阳）+ 散热板 + 下面一排舱段 + 一艘对接着的飞船 + 一条机械臂（偶尔动一动）+ 闪烁的航行灯；背景是星空（地球在 -x 那边、从这扇窗看不到）。
//   这些东西都在房间地板下面，只透过地板圆窗看得见：
//     · 先画（renderOrder 很小）、再由一张和窗玻璃同形的「深度遮罩」盖上去（不写颜色、只写深度），地板画上来时在窗口那一圈被挡住 → 只有窗里露出外景；
//     · 每个网格画之前把裁剪框设成窗口在屏幕上的范围（scissor），窗外那么大一片不浪费像素着色（性能）。
//   舱体随轨道光照变化（日照 / 地影），帆板转、机械臂动、航行灯闪：update(t, info) 每帧驱动。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const TAU = Math.PI * 2;

export function buildExterior({ root, M, win }) {
  const G = new THREE.Group(); root.add(G);
  const mats = [], lam = (c, o = {}) => { const m = new THREE.MeshLambertMaterial({ color: c, ...o }); m.userData.base = new THREE.Color(c); mats.push(m); return m; };
  const add = (geo, m, x, y, z, rx = 0, ry = 0, rz = 0, p = G) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); p.add(o); return o; };
  const bx = (w, h, d, m, x, y, z, p) => add(new THREE.BoxGeometry(w, h, d), m, x, y, z, 0, 0, 0, p);
  const cy = (r, l, m, x, y, z, rx, rz, p, seg = 20) => add(new THREE.CylinderGeometry(r, r, l, seg), m, x, y, z, rx, 0, rz, p);
  const white = lam('#dfe4ea'), grey = lam('#9aa4b2'), dark = lam('#3a4250'), gold = lam('#c8a24a'), mli = lam('#e9e3d2');
  // 几何：桁架沿 z（前后）方向，所以地板窗正下方（F 俯视）和全景镜头斜着穿过窗户看到的（窗下偏后方）都在它上面
  // —— 桁架：窗下 14 m，一根沿 z 的长方管桁（四根弦杆 + 斜撑）——
  const TY = -14, TX = .1;
  for (const [dx, dy] of [[-.5, -.5], [-.5, .5], [.5, -.5], [.5, .5]]) { const o = bx(.14, .14, 46, grey, TX + dx, TY + dy, -12); }
  for (let z = 10; z >= -34; z -= 1.5) { for (const dx of [-.5, .5]) { const s = bx(.09, 1.4, .09, grey, TX + dx, TY, z); s.rotation.x = .75; } bx(1.08, .09, .09, grey, TX, TY - .5, z); bx(1.08, .09, .09, grey, TX, TY + .5, z); }
  // —— 太阳能帆板：桁架上两组，每组左右两片（深蓝电池片 + 金色桅杆），绕桁架（z 轴）慢慢转 ——
  const cellTex = (() => { const cv = document.createElement('canvas'); cv.width = 512; cv.height = 128; const c = cv.getContext('2d'); c.fillStyle = '#0b1a3a'; c.fillRect(0, 0, 512, 128); for (let y = 0; y < 128; y += 16) for (let x = 0; x < 512; x += 16) { c.fillStyle = (x + y) % 32 ? '#1d3f8a' : '#24499a'; c.fillRect(x + 1, y + 1, 14, 14); } c.fillStyle = '#c8a24a'; c.fillRect(0, 62, 512, 4); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const cellM = new THREE.MeshLambertMaterial({ map: cellTex, side: THREE.DoubleSide }); cellM.userData.base = new THREE.Color('#ffffff'); mats.push(cellM);
  const wings = [];
  for (const z of [1.5, -17]) {
    const piv = new THREE.Group(); piv.position.set(TX, TY, z); G.add(piv); cy(.45, .9, dark, 0, 0, 0, Math.PI / 2, 0, piv);
    for (const sx of [-1, 1]) { add(new THREE.PlaneGeometry(10, 3.2), cellM, sx * 6.2, 0, 0, -Math.PI / 2, 0, 0, piv); bx(10.6, .07, .07, gold, sx * 6.2, 0, 0, piv); bx(.1, .1, 3.3, gold, sx * 11.3, 0, 0, piv); }
    wings.push(piv);
  }
  // —— 散热板（白，伸向一边）——
  for (const z of [-6, -26]) bx(6, .05, 2.2, white, TX - 4, TY - .9, z);
  // —— 舱段：桁架下面一串白色圆筒（米白多层隔热布 + 一圈圈接缝）+ 节点舱 + 一艘对接着的飞船 ——
  const MY = -21, MX = TX + 1.5;
  cy(1.6, 16, mli, MX, MY, -9, Math.PI / 2, 0); for (let i = 0; i < 9; i++) cy(1.63, .1, white, MX, MY, -16.5 + i * 1.9, Math.PI / 2, 0);
  add(new THREE.SphereGeometry(2.0, 20, 14), white, MX, MY, 1.2);                                   // 节点舱
  cy(1.3, 7, mli, MX - 5, MY, 1.2, 0, Math.PI / 2);                                                  // 往一边伸出去的舱
  cy(1.1, 2.0, dark, MX, MY, 4.3, Math.PI / 2, 0); add(new THREE.ConeGeometry(1.15, 2.2, 20), white, MX, MY, 6.4, Math.PI / 2, 0, 0);   // 对接着的飞船（服务舱 + 返回舱）
  for (const s of [-1, 1]) add(new THREE.PlaneGeometry(4.2, 1.2), cellM, MX + s * 3.4, MY, 4.3, -Math.PI / 2, 0, 0);
  cy(1.4, 9, mli, MX, MY - .2, -22, Math.PI / 2, 0);
  // —— 机械臂：底座在桁架上，两节臂 + 末端执行器；偶尔慢慢挪一下 ——
  const armB = new THREE.Group(); armB.position.set(TX + .2, TY - .6, -3); G.add(armB); cy(.25, .5, dark, 0, -.25, 0, 0, 0, armB);
  const a1 = new THREE.Group(); a1.position.y = -.5; armB.add(a1); cy(.16, 4.2, white, 0, -2.1, 0, 0, 0, a1); cy(.22, .45, dark, 0, -4.2, 0, Math.PI / 2, 0, a1);
  const a2 = new THREE.Group(); a2.position.y = -4.2; a1.add(a2); cy(.14, 3.6, white, 0, -1.8, 0, 0, 0, a2); cy(.2, .5, dark, 0, -3.65, 0, 0, 0, a2);
  // —— 航行灯：几颗会闪的小灯 ——
  const blink = []; for (const [x, y, z, c] of [[TX - 11.4, TY, 1.5, '#ff3a3a'], [TX + 11.4, TY, 1.5, '#3aff7a'], [MX, MY + 1.2, 7.6, '#ffffff'], [MX, MY + 1.7, -16.5, '#ffd24a']]) { const m = new THREE.MeshBasicMaterial({ color: c }); const o = add(new THREE.SphereGeometry(.16, 8, 6), m, x, y, z); blink.push({ m, c: new THREE.Color(c), ph: x * .3 }); }
  // —— 背景：一大块朝上的「天」：按视线方向取同一片天（星空 + 太阳；地球在 -x，从这扇窗看不到）——
  // （便宜做法：一张静态星空贴图，不逐像素算天空 —— 从这扇窗往下看本来就只有星星，地球在 -x 方向、看不到）
  const starTex = (() => { const cv = document.createElement('canvas'); cv.width = cv.height = 1024; const c = cv.getContext('2d'); c.fillStyle = '#01030a'; c.fillRect(0, 0, 1024, 1024); let k = 1; const h = () => { k = (k * 16807) % 2147483647; return k / 2147483647; }; for (let i = 0; i < 900; i++) { const x = h() * 1024, y = h() * 1024, r = h() < .92 ? .6 : 1.3, a = .25 + h() * .75; c.fillStyle = `rgba(${200 + h() * 55 | 0},${210 + h() * 45 | 0},255,${a})`; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); } const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(6, 6); return t; })();
  const bgM = new THREE.MeshBasicMaterial({ map: starTex });
  const bg = add(new THREE.PlaneGeometry(400, 400), bgM, 0, -60, 0, -Math.PI / 2);
  // —— 窗口的深度遮罩：和地板圆窗同形，不写颜色、只写深度（在地板上面一点点），画在外景之后、地板之前 ——
  const maskM = new THREE.MeshBasicMaterial({ colorWrite: false });
  const mask = new THREE.Mesh(new THREE.CircleGeometry(win.r, 48), maskM); mask.rotation.x = -Math.PI / 2; mask.position.set(win.x, win.y, win.z); mask.renderOrder = -9; root.add(mask);
  // 静态件按材质合并（桁架上百根杆 → 几个网格；会动的帆板 / 机械臂 / 航行灯 / 背景不合）
  { const byM = new Map(); G.updateMatrixWorld(true);
    for (const o of [...G.children]) { if (!o.isMesh || o === bg || blink.some(b => b.m === o.material)) continue; if (!byM.has(o.material)) byM.set(o.material, []); byM.get(o.material).push(o); }
    for (const [m, list] of byM) { if (list.length < 2) continue; const geos = list.map(o => { const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); g.applyMatrix4(o.matrix); return g; });
      const mg = mergeGeometries(geos, false); geos.forEach(g => g.dispose()); for (const o of list) { G.remove(o); o.geometry.dispose(); } G.add(new THREE.Mesh(mg, m)); } }
  // 外景：最先画；每个网格画之前把裁剪框设成窗口在屏幕上的范围
  const rect = new THREE.Vector4(), on = { v: false };
  G.traverse(o => { if (!o.isMesh) return; o.renderOrder = -10; o.castShadow = o.receiveShadow = false; o.frustumCulled = false;
    o.onBeforeRender = r => { if (!on.v) return; r.state.setScissorTest(true); r.state.scissor(rect); };
    o.onAfterRender = r => { if (on.v) r.state.setScissorTest(false); }; });
  const _p = new THREE.Vector3();
  function clip(cam, W, H) {   // 窗口圆在屏幕上的外接矩形（像素，左下角原点）；窗不在画面里就整组不画
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, inFront = false;
    for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; _p.set(win.x + Math.cos(a) * win.r * 1.08, win.y, win.z + Math.sin(a) * win.r * 1.08).project(cam); if (_p.z < 1) inFront = true; const x = (_p.x + 1) / 2 * W, y = (_p.y + 1) / 2 * H; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    x0 = Math.max(0, Math.floor(x0) - 2); y0 = Math.max(0, Math.floor(y0) - 2); x1 = Math.min(W, Math.ceil(x1) + 2); y1 = Math.min(H, Math.ceil(y1) + 2);
    const vis = inFront && x1 > x0 && y1 > y0; G.visible = vis; rect.set(x0, y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0)); on.v = vis;
  }
  let armT0 = 0, armFrom = [0, .4, -.8], armTo = [0, .4, -.8];
  function update(t, { cam, W, H, sunlit = 1, sunDir = null }) {
    clip(cam, W, H);
    if (!G.visible) return;
    // 帆板跟踪太阳：绕桁架（x 轴）慢慢转，两边同步
    const ang = sunDir ? Math.atan2(-sunDir.x, sunDir.y) * .5 : Math.sin(t * .02) * .4; for (const w of wings) w.rotation.z += (ang + Math.sin(t * .015) * .15 - w.rotation.z) * .02;   // 绕桁架慢慢转（朝着太阳那边偏）
    // 机械臂：每 26 秒挪一次，6 秒缓动到新姿势
    const cyc = Math.floor(t / 26); if (cyc !== armT0) { armT0 = cyc; armFrom = armTo; const h = n => { n = Math.sin(n * 127.1 + 311.7) * 43758.5453; return n - Math.floor(n); }; armTo = [(h(cyc) - .5) * 1.6, .2 + h(cyc + 1) * .6, -.4 - h(cyc + 2) * 1.0]; }
    const u = Math.min(1, (t - armT0 * 26) / 6), e = u * u * (3 - 2 * u);
    armB.rotation.y = armFrom[0] + (armTo[0] - armFrom[0]) * e; a1.rotation.x = armFrom[1] + (armTo[1] - armFrom[1]) * e; a2.rotation.x = armFrom[2] + (armTo[2] - armFrom[2]) * e;
    // 轨道光照：日照里亮、地影里暗（只留一点点舱外灯）
    const L = .12 + .88 * sunlit; for (const m of mats) m.color.copy(m.userData.base).multiplyScalar(L);
    for (const b of blink) { const f = (Math.sin(t * 3 + b.ph) > .6 ? 1 : .15); b.m.color.copy(b.c).multiplyScalar(f); }
  }
  return { group: G, mask, update, dispose() { cellTex.dispose(); starTex.dispose(); bgM.dispose(); maskM.dispose(); mask.geometry.dispose(); } };
}
