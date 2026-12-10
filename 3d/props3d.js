// props3d.js — 第六集 3D 道具和场景件（全部用简单几何拼）
import * as THREE from 'three';
import { rbox, mat } from './cast3d.js';

const TAU = Math.PI * 2;
export const shadowy = m => { m.castShadow = true; m.receiveShadow = true; return m; };

// 写字贴图（分牌、账单、门牌）
export function textTex(w, h, draw) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const CJK = '"PingFang SC","Hiragino Sans GB","Heiti SC",sans-serif';

// 快递纸箱（原点在底面中心）
const BOXM = mat('#c99a62', { rough: .85 }), TAPEM = mat('#e6c58c', { rough: .6 });
export function cardboard(w, h, d) {
  const g = new THREE.Group(), b = rbox(w, h, d, .04, BOXM); b.position.y = h / 2; g.add(b);
  const tape = new THREE.Mesh(new THREE.BoxGeometry(w * .16, .02, d + .01), TAPEM); tape.position.y = h + .005; g.add(tape);
  const lab = new THREE.Mesh(new THREE.PlaneGeometry(w * .3, h * .22), mat('#ffffff', { rough: .9 })); lab.position.set(-w * .2, h * .55, d / 2 + .005); g.add(lab);
  return g;
}
// 南瓜灯（原点底部），r 是半径
export function jackO(r = .5, lit = true) {
  const g = new THREE.Group(), m = mat('#f28a1e', { rough: .5 });
  for (let k = 0; k < 7; k++) { const s = shadowy(new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), m)); s.scale.set(.5, .78, .92); s.position.set((k - 3) * r * .26, r * .78, 0); s.rotation.y = (k - 3) * .3; g.add(s); }
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(r * .1, r * .16, r * .5, 8), mat('#5a8a3a')); stem.position.y = r * 1.65; stem.rotation.z = .2; g.add(stem);
  const glow = new THREE.MeshBasicMaterial({ color: lit ? '#ffe45a' : '#1b1422' });
  for (const sx of [-1, 1]) { const e = new THREE.Mesh(new THREE.CircleGeometry(r * .2, 3), glow); e.position.set(sx * r * .36, r * .95, r * .9); e.rotation.z = Math.PI / 2; g.add(e); }
  const ms = new THREE.Shape(); ms.moveTo(-.5, 0); for (let i = 0; i <= 6; i++) ms.lineTo(-.5 + i / 6, i % 2 ? .12 : 0); ms.lineTo(.4, -.18); ms.lineTo(-.4, -.18); ms.closePath();
  const mouth = new THREE.Mesh(new THREE.ShapeGeometry(ms), glow); mouth.scale.setScalar(r); mouth.position.set(0, r * .6, r * .92); g.add(mouth);
  return g;
}
// 白床单鬼（罩在 Dodo 身上，原点在地面）：圆顶 + 下摆波浪，没有眼洞
export function sheetGhost() {
  const prof = [[0, 3.9], [.55, 3.85], [1.0, 3.62], [1.35, 3.2], [1.58, 2.6], [1.66, 1.9], [1.7, 1.2], [1.86, .7], [2.05, .42]];
  const geo = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 56), pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) { const y = pos.getY(i); if (y < .7) { const a = Math.atan2(pos.getZ(i), pos.getX(i)); pos.setY(i, y + Math.sin(a * 8) * .11 * (1 - y / .7 + .3)); } }
  geo.computeVertexNormals();
  const m = shadowy(new THREE.Mesh(geo, mat('#f6f4ff', { rough: .9, side: THREE.DoubleSide })));
  m.scale.set(1, 1, .62); return m;
}
// 爆米花桶
export function popcorn() {
  const g = new THREE.Group();
  const cup = shadowy(new THREE.Mesh(new THREE.CylinderGeometry(.42, .32, .8, 24, 1, true), mat('#ffffff', { side: THREE.DoubleSide, map: textTex(256, 64, (c, w, h) => { for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? '#ffffff' : '#e8302a'; c.fillRect(i * w / 8, 0, w / 8, h); } }) })));
  cup.position.y = .4; g.add(cup);
  const pm = mat('#fff6d8', { rough: .9 });
  for (let i = 0; i < 18; i++) { const p = new THREE.Mesh(new THREE.IcosahedronGeometry(.11, 0), pm); const a = i * 2.4, r = .3 * Math.sqrt((i % 9) / 9); p.position.set(Math.cos(a) * r, .82 + (i % 3) * .06, Math.sin(a) * r); g.add(p); }
  return g;
}
// 分牌（评委举牌）
export function scoreCard(str) {
  const g = new THREE.Group();
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(.04, .04, .9, 8), mat("#a8744a")); stick.position.set(0, -.85, -.05); g.add(stick);
  const card = rbox(1.0, .8, .06, .08, mat('#ffffff', { rough: .8 })); g.add(card);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(.92, .72), new THREE.MeshBasicMaterial({ map: textTex(256, 200, (c, w, h) => { c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.fillStyle = '#e8302a'; c.font = `900 170px ${CJK}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(str, w / 2, h / 2 + 10); }) }));
  face.position.z = .035; g.add(face);
  return g;
}
// 手电筒（原点在手柄后端，朝 +z 照）
export function flashlight() {
  const g = new THREE.Group();
  const body = shadowy(new THREE.Mesh(new THREE.CylinderGeometry(.09, .09, .6, 16), mat('#3a3a46', { rough: .4 }))); body.rotation.x = Math.PI / 2; body.position.z = .3; g.add(body);
  const head = shadowy(new THREE.Mesh(new THREE.CylinderGeometry(.16, .1, .2, 16), mat('#ffd24a', { rough: .4 }))); head.rotation.x = Math.PI / 2; head.position.z = .66; g.add(head);
  const lens = new THREE.Mesh(new THREE.CircleGeometry(.14, 16), new THREE.MeshBasicMaterial({ color: '#fffbe0' })); lens.position.z = .765; g.add(lens);
  return g;
}
// Cici 的木乃伊绷带（一圈圈白条，背面朝镜头时看不到字）；bill=true 时正面印着账单
export function mummyWraps(bill) {
  const g = new THREE.Group();
  const tex = textTex(1024, 128, (c, w, h) => {
    c.fillStyle = '#fbfaf4'; c.fillRect(0, 0, w, h);
    if (!bill) return;
    c.fillStyle = '#1b1422'; c.font = `800 46px ${CJK}`; c.textBaseline = 'middle';
    for (let i = 0; i < 4; i++) { const x = i * 256; c.fillText('双11账单', x + 14, h * .3); c.fillStyle = '#e8302a'; c.font = `900 50px ${CJK}`; c.fillText('¥12,888', x + 14, h * .72); c.fillStyle = '#1b1422'; c.font = `800 46px ${CJK}`; }
  });
  tex.wrapS = THREE.RepeatWrapping;
  const m = mat('#ffffff', { rough: .95, map: tex });
  const rows = [[.34, .03], [.5, -.07], [.66, .05], [1.16, -.05], [1.32, .06]];   // 眼睛那一圈留空，转过来要看得见眼睛
  for (const [y, tilt] of rows) { const b = rbox(1.52, .13, 1.08, .05, m); b.position.y = y; b.rotation.z = tilt; g.add(b); }
  const tail = rbox(.12, .5, .02, .02, m); tail.position.set(.6, .2, .55); tail.rotation.z = .3; g.add(tail);
  const over = rbox(.34, .14, 1.12, .05, m); over.position.set(-.2, 1.45, 0); over.rotation.z = .25; g.add(over);   // 头顶交叉缠两道
  const over2 = rbox(.3, .14, 1.12, .05, m); over2.position.set(.3, 1.44, 0); over2.rotation.z = -.2; g.add(over2);
  return g;
}
