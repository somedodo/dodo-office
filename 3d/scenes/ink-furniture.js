// scenes/ink-furniture.js — 书院场景自己的整套家具和道具（宋式平头案、蒲团、座屏架、罗汉床、圈椅、绣墩、茶寮、信匣、刻印台、博古架算盘、书房……）。
// 位置沿用 STATIONS / KB / ROUTE / HOLO_AT，保证角色、键盘、走位不穿模。设定见 scenes/ink-artbible.md「5b」。
// 返回 { dyn, stations, labels, anchors }：dyn 的每一项都是 main.js 每帧要动的东西（契约见 scenes/README.md「dyn 契约」）。
import * as THREE from 'three';
import { buildCouncilDeck, INK_DECK } from './council-deck.js';
import { STATIONS, HOLO_AT, PIPE, WEBWIN, ADVISORS, COUNCIL, councilAt, CREW_SHIFT, crewX, crewZ, shiftNew, textTex, hash } from './kit.js';

const TAU = Math.PI * 2, V = (x, y, z) => new THREE.Vector3(x, y, z);
export const INK = { paper: '#efe8d8', silk: '#d9cbaa', burnt: '#1e1c1a', ink: '#2e2b28', wash: '#8c8780', mist: '#c9c4ba', wood: '#3b2d23', wood2: '#5a4232', wood3: '#8a6a4c', bamboo: '#6f8f72', celadon: '#a9c2b0', cinnabar: '#c23a2b', gold: '#b8975a', straw: '#b89a62' };
export const SERIF = '"Baskerville","Iowan Old Style","Palatino",Georgia,serif';

// 宣纸纤维底（canvas 上撒细纤维 + 淡斑）
export function paperFill(c, w, h, base = INK.paper, seed = 1) {
  c.fillStyle = base; c.fillRect(0, 0, w, h);
  for (let i = 0; i < w * h / 900; i++) { const x = hash(i * 1.3 + seed) * w, y = hash(i * 2.7 + seed * 3) * h, l = 3 + hash(i * 5.1) * 12, a = hash(i * 7.7) * 6.28; c.strokeStyle = `rgba(120,100,70,${.03 + hash(i * 3.3) * .05})`; c.lineWidth = .7; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke(); }
  for (let i = 0; i < 18; i++) { const x = hash(i * 9.1 + seed) * w, y = hash(i * 4.3 + seed) * h, r = 20 + hash(i * 2.2) * 80, g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, 'rgba(150,120,80,.05)'); g.addColorStop(1, 'rgba(150,120,80,0)'); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); }
}
// 朱文小方印（画在 canvas 上）
export function seal(c, x, y, s, rot = -.06) {
  c.save(); c.translate(x, y); c.rotate(rot); c.fillStyle = INK.cinnabar; c.beginPath(); c.roundRect(-s / 2, -s / 2, s, s, s * .08); c.fill();
  c.strokeStyle = '#f3e7d6'; c.lineWidth = Math.max(1, s * .06); c.strokeRect(-s * .36, -s * .36, s * .72, s * .72);
  c.lineWidth = Math.max(1, s * .07); c.beginPath(); c.moveTo(-s * .2, s * .18); c.lineTo(-s * .05, -s * .16); c.lineTo(s * .06, s * .02); c.lineTo(s * .2, -s * .1); c.stroke();
  c.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 26; i++) { c.globalAlpha = .5; c.beginPath(); c.arc((hash(i + x) - .5) * s, (hash(i * 3 + y) - .5) * s, s * .03 * hash(i * 7), 0, TAU); c.fill(); }
  c.restore(); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
}

// 标签图集：所有英文木牌画在一张 2048×2048 图上（每格 512×128）。两种：宣纸牌（墨字 + 朱印）/ 黑漆匾（泥金字）
function labelAtlas() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 2048; const c = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: .85 });
  let n = 0;
  const add = (text, w, h, { wood = false, seal: sl = true } = {}) => {
    const i = n++, cx = (i % 4) * 512, cy = Math.floor(i / 4) * 128, asp = w / h;
    c.save(); c.translate(cx, cy); c.beginPath(); c.rect(0, 0, 512, 128); c.clip();
    if (wood) { const g = c.createLinearGradient(0, 0, 0, 128); g.addColorStop(0, '#2b211a'); g.addColorStop(1, '#1d1612'); c.fillStyle = g; c.fillRect(0, 0, 512, 128); c.strokeStyle = '#8a6a3a'; c.lineWidth = 5; c.strokeRect(7, 7, 498, 114); }
    else { paperFill(c, 512, 128, '#ece3cf', i); c.strokeStyle = 'rgba(46,43,40,.75)'; c.lineWidth = 4; c.strokeRect(5, 5, 502, 118); c.lineWidth = 1.5; c.strokeRect(13, 13, 486, 102); }
    c.scale(4 / asp, 1);   // 牌子不是 4:1 时先反向拉伸，贴上去刚好不变形
    const W = 512 * asp / 4, room = sl && !wood ? 44 : 0; let px = 64; c.fillStyle = wood ? '#d8b56a' : INK.burnt;
    const f = () => `600 ${px}px ${SERIF}`; c.font = f();
    while (c.measureText(text).width > W * .84 - room && px > 16) { px -= 3; c.font = f(); }
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, W / 2 - room / 2, 68);
    if (sl && !wood) seal(c, W - 40, 64, 46);
    c.restore(); tex.needsUpdate = true;
    const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, (cx + uv.getX(k) * 512) / 2048, 1 - (cy + (1 - uv.getY(k)) * 128) / 2048);
    const m = new THREE.Mesh(g, mat); m.castShadow = false; m.receiveShadow = true; return m;
  };
  return { add, mat, tex };
}

export async function buildInkFurniture(root, FU, H) {
  const { M, box, cyl, put, basic, step } = H;
  const LB = labelAtlas();
  const wd = M(INK.wood, { rough: .55 }), wd2 = M(INK.wood2, { rough: .6 }), wd3 = M(INK.wood3, { rough: .65 }), paperM = M(INK.paper, { rough: .95 }), inkM = M('#262321', { rough: .4 }), bronze = M('#8a6a3a', { rough: .35, metal: .55 }), cel = M(INK.celadon, { rough: .3 }), bam = M(INK.bamboo, { rough: .7 }), straw = M(INK.straw, { rough: .95 }), red = M(INK.cinnabar, { rough: .6 });
  const dyn = {}, anchors = {};
  const grp = (x, z, ry = 0, y = 0, p = FU) => { const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; p.add(g); return g; };
  const label = (text, x, y, z, ry, w, h, o, parent = FU, rx = 0) => { const m = LB.add(text, w, h, o); m.position.set(x, y, z); m.rotation.set(rx, ry, 0); parent.add(m); return m; };
  const tube = (pts, r, mat, parent = FU, seg = 16) => { const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), seg, r, 5), mat); m.castShadow = true; parent.add(m); return m; };

  // ---------- 文房小件：笔架（山形）+ 毛笔、砚台、镇纸、一卷纸 ----------
  function studio(g, x, y, z, s = 1) {
    const k = grp(x, z, 0, y, g); k.scale.setScalar(s);
    box(.28, .02, .05, .005, wd, 0, .01, 0, k); for (const [dx, hh] of [[-.09, .06], [0, .09], [.09, .06]]) { const c = new THREE.Mesh(new THREE.ConeGeometry(.032, hh, 5), wd); c.position.set(dx, .02 + hh / 2, 0); k.add(c); }
    for (const dz of [-.012, .014]) { const b = new THREE.Mesh(new THREE.CylinderGeometry(.008, .006, .3, 5), wd3); b.rotation.z = Math.PI / 2; b.position.set(.02, .068, dz); k.add(b); const tip = new THREE.Mesh(new THREE.ConeGeometry(.012, .05, 5), inkM); tip.rotation.z = -Math.PI / 2; tip.position.set(.19, .068, dz); k.add(tip); }
    box(.22, .035, .14, .01, M('#33302d', { rough: .5 }), -.34, .018, .02, k); box(.12, .006, .06, .002, M('#141210', { rough: .2 }), -.36, .037, .0, k);   // 砚
    box(.08, .02, .022, .004, inkM, -.27, .04, .055, k);   // 墨锭
  }
  // ---------- 宋式平头案：薄案面 + 四条细腿（侧脚）+ 牙板 + 横枨；案前挂一块宣纸名牌 ----------
  function songDesk(x, z, w, d, h, ry, { lab = null, props = true, scroll = true } = {}) {
    const g = grp(x, z, ry);
    box(w, .055, d, .012, wd, 0, h - .028, 0, g);
    const dx = w / 2 - .13, dz = d / 2 - .07;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const l = box(.05, h - .055, .05, .01, wd, sx * dx, (h - .055) / 2, sz * dz, g); l.rotation.z = -sx * .025; l.rotation.x = sz * .02; }
    for (const sz of [-1, 1]) box(w - .2, .06, .02, .005, wd, 0, h - .09, sz * dz, g);
    for (const sx of [-1, 1]) box(.03, .03, d - .14, .005, wd, sx * dx, .17, 0, g);
    if (props) studio(g, w * .5 - .32, h, -d * .3, .9);
    if (scroll) { const sc = new THREE.Mesh(new THREE.CylinderGeometry(.035, .035, .44, 8), paperM); sc.rotation.z = Math.PI / 2; sc.position.set(-w * .5 + .4, h + .035, -d * .32); g.add(sc); for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.CylinderGeometry(.022, .022, .03, 8), wd); e.rotation.z = Math.PI / 2; e.position.set(-w * .5 + .4 + s * .235, h + .035, -d * .32); g.add(e); } }
    if (lab) label(lab, 0, h - .2, d / 2 + .016, 0, Math.min(1.25, w * .52), .21, {}, g);
    return g;
  }
  // 蒲团（草编圆垫）：人站 / 坐在上面
  const futon = (x, z) => { const c = cyl(.34, .36, .07, straw, x, .035, z, 18); c.castShadow = false; const r = new THREE.Mesh(new THREE.TorusGeometry(.3, .022, 5, 20), M('#9a7e4c', { rough: .95 })); r.rotation.x = -Math.PI / 2; r.position.set(x, .072, z); FU.add(r); };
  // 座屏架（衣架式）：两根细立柱 + 抱鼓墩 + 出头的搭脑；卷轴（全息屏）用两根绳挂在搭脑下
  const stand = (k) => {
    const [x, y, z, w, hh, ry] = HOLO_AT[k], top = y + hh / 2 + .16, g = grp(x, z, ry);
    for (const s of [-1, 1]) { const px = s * (w / 2 + .1); box(.04, top, .04, .01, wd, px, top / 2, 0, g); box(.07, .08, .4, .02, wd, px, .04, 0, g); }
    box(w + .36, .04, .05, .01, wd, 0, top, 0, g); for (const s of [-1, 1]) { const e = box(.1, .035, .05, .01, wd, s * (w / 2 + .22), top + .02, 0, g); e.rotation.z = s * .45; }
    for (const s of [-1, 1]) box(.012, top - (y + hh / 2) - .02, .012, .003, M('#6a5a48', { rough: .9 }), s * w * .32, (top + y + hh / 2) / 2, 0, g);
  };
  // 挂在墙上的卷轴：绳子从轴两端拉到墙上一颗铜钉
  const wallHang = (k) => { const [x, y, z, w, hh] = HOLO_AT[k], t = y + hh / 2; for (const s of [-1, 1]) tube([V(x + s * w * .35, t, z), V(x, t + .3, z - .05)], .006, M('#6a5a48', { rough: .9 }), FU, 2); const n = new THREE.Mesh(new THREE.SphereGeometry(.03, 8, 6), bronze); n.position.set(x, t + .3, z - .06); FU.add(n); };

  // ===== 工位 =====
  songDesk(-1.6, 6.4, 2.8, 1.1, .62, 0, { lab: 'DISPATCH · DODO' });
  { const t = textTex(256, 180, (c, w, h) => { paperFill(c, w, h, '#f1ead9', 3); c.fillStyle = INK.burnt; c.font = `600 22px ${SERIF}`; c.fillText('Dispatch slip', 16, 32); c.fillStyle = 'rgba(46,43,40,.7)'; for (let i = 0; i < 6; i++) c.fillRect(16, 52 + i * 18, 150 + hash(i) * 70, 3); seal(c, 216, 146, 34); });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(.46, .32), new THREE.MeshStandardMaterial({ map: t, roughness: .95 })); m.rotation.x = -Math.PI / 2; m.rotation.z = .1; m.position.set(-.55, .652, 6.55); FU.add(m); }
  songDesk(crewX('mireya', -7.4), crewZ('mireya', 1.5), 2.0, .95, .58, 0, { lab: 'WRITER · DIRECTOR' });
  songDesk(crewX('cici', -3.75), crewZ('cici', 1.98), 1.3, .8, .5, -.35, { lab: 'ARTIST', props: false });
  songDesk(crewX('diandian', .5), crewZ('diandian', 1.6), 2.3, 1.0, .6, 0, { lab: 'MUSIC & SFX', props: false, scroll: false });
  songDesk(crewX('eva', 4.6), crewZ('eva', 1.6), 2.6, 1.0, .58, 0, { lab: 'ENGINEER' });
  songDesk(9.7, -3.9, 2.2, 1.0, .62, 0, { lab: 'QA · HOUSE RULES' });
  songDesk(10.0, -.9, 1.8, 1.0, .58, 0, { lab: 'TOKEN KEEPER', props: false });
  // 二楼参谋席：二层回廊（深色木楼板 + 木栏杆和望柱 + 木楼梯 + 前沿卷起的竹帘），挑台下面是书橱、卷轴架、青瓷瓶插梅（scenes/council-deck.js）
  { const D = await buildCouncilDeck({ box, cyl, put, M, B: basic, textTex, parent: FU, root, step, tag: (text, x, y, z, ry, w, h) => label(text, x, y, z, ry, w, h, { wood: true }) }, INK_DECK); Object.assign(dyn, D.dyn); }
  for (const [k, s] of Object.entries(STATIONS)) if (s.y === 0) futon(s.x, s.z);
  for (const k of ['dodo', 'grey', 'size', 'bully']) stand(k);
  // 创作排四幅卷轴挂在同一根长横杆上（像晾画）：三根立柱，比四个座屏架清爽得多
  { const BY = 4.35, BZ = HOLO_AT.mireya[2], x0 = HOLO_AT.mireya[0] - 1.3, x1 = HOLO_AT.eva[0] + 1.5, xm = (HOLO_AT.cici[0] + HOLO_AT.diandian[0]) / 2;
    box(x1 - x0 + .5, .07, .08, .015, wd, (x0 + x1) / 2, BY, BZ); for (const s of [-1, 1]) { const e = box(.18, .05, .08, .01, wd, (s < 0 ? x0 - .3 : x1 + .3), BY + .04, BZ); e.rotation.z = s * .4; }
    for (const x of [x0, xm, x1]) { box(.05, BY, .05, .01, wd, x, BY / 2, BZ); box(.08, .08, .44, .02, wd, x, .04, BZ); }
    for (const k of ['mireya', 'cici', 'diandian', 'eva']) { const [x, y, z, w, hh] = HOLO_AT[k], t = y + hh / 2; for (const s of [-1, 1]) box(.01, BY - t, .01, .002, M('#6a5a48', { rough: .9 }), x + s * w * .32, (BY + t) / 2, z); } }
  await step();

  const _nmireya = [FU, root].map(p => p.children.length);   // 搭完整体平移到新站位（CREW_SHIFT）
  // Mireya：大座屏（屏心六格分镜小稿，墨线）
  { const g = grp(-9.25, .9, .55);
    const sb = textTex(560, 400, (c, w, h) => { paperFill(c, w, h, '#efe7d4', 7); c.fillStyle = INK.burnt; c.font = `600 34px ${SERIF}`; c.fillText('Storyboard · Ep. 9', 24, 46);
      for (let i = 0; i < 6; i++) { const x = 24 + (i % 3) * 176, y = 74 + Math.floor(i / 3) * 156; c.strokeStyle = INK.ink; c.lineWidth = 2.5; c.strokeRect(x, y, 160, 136);
        c.strokeStyle = 'rgba(46,43,40,.55)'; c.lineWidth = 3; c.beginPath(); c.moveTo(x + 8, y + 108); c.bezierCurveTo(x + 50, y + 70 - i * 4, x + 90, y + 96, x + 152, y + 64 + i * 5); c.stroke();
        c.fillStyle = INK.ink; c.fillRect(x + 50 + i * 9, y + 50, 24, 34); c.beginPath(); c.arc(x + 62 + i * 9, y + 42, 10, 0, TAU); c.fill(); c.font = `600 18px ${SERIF}`; c.fillText(String(i + 1), x + 8, y + 128); }
      seal(c, w - 40, 36, 34); });
    box(2.1, 1.55, .07, .02, wd, 0, 1.62, 0, g);
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(1.92, 1.38), new THREE.MeshStandardMaterial({ map: sb, roughness: .95 })); pl.position.set(0, 1.62, .04); g.add(pl);
    for (const s of [-1, 1]) { box(.09, .85, .09, .02, wd, s * .9, .43, 0, g); box(.12, .12, .62, .04, wd, s * .9, .06, 0, g); }
    box(1.7, .22, .05, .01, wd2, 0, .7, 0, g); }
  [FU, root].forEach((p, i) => shiftNew(p, _nmireya[i], ...CREW_SHIFT.mireya));
  const _ncici = [FU, root].map(p => p.children.length);   // 搭完整体平移到新站位（CREW_SHIFT）
  // Cici：画案上立一幅小画轴 + 笔筒（竹）
  { const g = grp(-2.2, .5, -.45);
    const draw = textTex(300, 380, (c, w, h) => { paperFill(c, w, h, '#f2ebda', 11); c.strokeStyle = INK.ink; c.lineWidth = 6; c.lineCap = 'round'; c.beginPath(); c.moveTo(40, 300); c.quadraticCurveTo(120, 120, 150, 80); c.stroke(); c.lineWidth = 3;
      for (let i = 0; i < 7; i++) { c.beginPath(); c.ellipse(150 - i * 14 + hash(i) * 30, 90 + i * 30, 26, 9, -.6 + hash(i * 3), 0, TAU); c.fillStyle = 'rgba(46,43,40,.75)'; c.fill(); }
      c.fillStyle = INK.cinnabar; for (let i = 0; i < 5; i++) { c.beginPath(); c.arc(200 + hash(i * 2) * 60, 160 + hash(i * 5) * 80, 8, 0, TAU); c.fill(); } seal(c, 250, 340, 30); });
    box(.06, 1.8, .06, .01, wd, -.5, .9, -.3, g); box(.06, 1.8, .06, .01, wd, .5, .9, -.3, g); box(1.2, .05, .06, .01, wd, 0, 1.82, -.3, g); box(.06, .06, .5, .01, wd, -.5, .03, -.3, g); box(.06, .06, .5, .01, wd, .5, .03, -.3, g);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(.78, 1.0), new THREE.MeshStandardMaterial({ map: draw, roughness: .95 })); scr.position.set(0, 1.18, -.27); g.add(scr);
    cyl(.02, .02, .86, wd, 0, .66, -.26, 6, g).rotation.z = Math.PI / 2;
    cyl(.15, .15, .3, bam, -2.15, .15, 2.35, 12); for (let i = 0; i < 5; i++) { const p = cyl(.012, .012, .42, wd3, -2.15 + (i - 2) * .045, .4, 2.35, 5); p.rotation.z = (i - 2) * .1; } }
  [FU, root].forEach((p, i) => shiftNew(p, _ncici[i], ...CREW_SHIFT.cici));
  const _ndiandian = [FU, root].map(p => p.children.length);   // 搭完整体平移到新站位（CREW_SHIFT）
  // Dot：古琴（黑漆琴身 + 13 个徽 + 七根弦）+ 一架小磬
  { const g = grp(1.0, 1.95, 0, .6);
    const qin = new THREE.Mesh(new THREE.BoxGeometry(1.25, .06, .2), M('#1c1a19', { rough: .3 })); qin.position.y = .05; g.add(qin);
    for (let i = 0; i < 13; i++) { const d = new THREE.Mesh(new THREE.CylinderGeometry(.008, .008, .004, 6), M('#e8e2d0', { rough: .3 })); d.position.set(-.5 + i * .075, .082, .08); g.add(d); }
    for (let i = 0; i < 7; i++) box(1.2, .003, .003, .001, M('#d9cbaa'), 0, .084, -.06 + i * .02, g);
    for (const s of [-1, 1]) box(.06, .05, .2, .01, wd, s * .55, .0, 0, g); }
  { const g = grp(-1.05, 1.4); box(.05, .9, .05, .01, wd, -.35, .45, 0, g); box(.05, .9, .05, .01, wd, .35, .45, 0, g); box(.8, .05, .06, .01, wd, 0, .9, 0, g); box(.3, .05, .3, .01, wd, -.35, .025, 0, g); box(.3, .05, .3, .01, wd, .35, .025, 0, g);
    const q = new THREE.Mesh(new THREE.CylinderGeometry(.28, .28, .03, 3, 1), M('#5c5a52', { rough: .5, metal: .2 })); q.rotation.set(Math.PI / 2, 0, Math.PI / 2); q.scale.set(1, 1, .7); q.position.set(0, .62, 0); g.add(q); box(.006, .25, .006, .001, M('#6a5a48'), 0, .76, 0, g); }
  [FU, root].forEach((p, i) => shiftNew(p, _ndiandian[i], ...CREW_SHIFT.diandian));
  const _neva = [FU, root].map(p => p.children.length);   // 搭完整体平移到新站位（CREW_SHIFT）
  // Eva：竹简一摞 + 一具小浑仪（铜环，慢慢转：在 ink.js 里动）
  { for (let i = 0; i < 3; i++) { const c = cyl(.06, .06, .34, M('#c9b07a', { rough: .9 }), 3.6 + i * .14, .64, 2.0, 8); c.rotation.z = Math.PI / 2; } }
  { const g = new THREE.Group(); g.position.set(5.6, .58, 1.95); root.add(g); cyl(.08, .11, .08, bronze, 0, .04, 0, 10, g); cyl(.02, .02, .2, bronze, 0, .16, 0, 6, g);
    const rings = new THREE.Group(); rings.position.y = .38; g.add(rings); for (const [r, rx, rz] of [[.17, 0, 0], [.17, Math.PI / 2, 0], [.15, Math.PI / 2, .4], [.13, .4, Math.PI / 2]]) { const t = new THREE.Mesh(new THREE.TorusGeometry(r, .008, 5, 28), bronze); t.rotation.set(rx, 0, rz); t.castShadow = true; rings.add(t); } anchors.armillary = rings; }
  [FU, root].forEach((p, i) => shiftNew(p, _neva[i], ...CREW_SHIFT.eva));
  // Grey：戒尺 + 一摞线装书 + 印盒
  { box(.5, .015, .05, .004, wd3, 9.0, .635, -3.75, FU).rotation.y = .3; for (let i = 0; i < 4; i++) box(.34, .04, .24, .006, i % 2 ? M('#3d4a52', { rough: .9 }) : M('#2f3a40', { rough: .9 }), 10.35, .645 + i * .042, -3.75 + hash(i) * .03, FU); box(.12, .05, .12, .01, red, 10.6, .645, -3.4, FU); }
  await step();

  // Hilly：刻印台（低榻，她坐在上面）+ 铅字盘 + 告示墙（六张榜文） + 一方朱印
  { box(2.2, .44, 1.0, .03, wd2, -8.4, .22, 5.0); box(2.3, .06, 1.08, .015, wd, -8.4, .47, 5.0); for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(.1, .06, .1, .02, wd, -8.4 + sx * 1.05, .03, 5.0 + sz * .45);
    const tc = textTex(256, 192, (c, w, h) => { c.fillStyle = '#4a3828'; c.fillRect(0, 0, w, h); for (let i = 0; i < 12; i++) for (let j = 0; j < 8; j++) { c.fillStyle = '#6b5440'; c.fillRect(4 + i * 21, 4 + j * 23, 19, 21); c.fillStyle = hash(i * 13 + j) > .3 ? '#9a9890' : '#6b6a64'; for (let k = 0; k < 6; k++) c.fillRect(6 + i * 21 + (k % 3) * 6, 7 + j * 23 + Math.floor(k / 3) * 9, 4.5, 7); } });
    const tray = new THREE.Mesh(new THREE.BoxGeometry(.52, .05, .6), [wd, wd, M('#ffffff', { map: tc, rough: .6, metal: .2 }), wd, wd, wd]); tray.position.set(-9.33, .525, 4.98); tray.castShadow = tray.receiveShadow = true; root.add(tray);
    box(.13, .13, .13, .02, M('#9a958a', { rough: .7 }), -7.62, .565, 5.2); box(.13, .02, .13, .01, red, -7.62, .64, 5.2);
    label('PUBLISHING', -8.4, .26, 5.52, 0, 1.3, .3);
    const g = grp(-8.9, 4.4, .2); box(1.62, 1.2, .06, .02, wd2, 0, 1.25, 0, g); box(1.75, .07, .1, .02, wd, 0, 1.88, 0, g);
    for (let i = 0; i < 6; i++) { const ph = textTex(80, 112, (c, w, h) => { paperFill(c, w, h, '#f0e8d6', i); c.fillStyle = INK.burnt; c.font = `600 12px ${SERIF}`; c.fillText('NOTICE', 12, 18); c.fillStyle = 'rgba(46,43,40,.6)'; for (let k = 0; k < 4; k++) c.fillRect(10, 28 + k * 9, 56 - (k % 2) * 14, 2); seal(c, 40, 78, 26, -.1 + i * .05); c.fillStyle = INK.burnt; c.font = `600 13px Menlo,monospace`; c.fillText((12 + i * 7) + 'k', 24, 106); });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(.42, .54), new THREE.MeshStandardMaterial({ map: ph, roughness: .95 })); m.position.set(-.5 + (i % 3) * .5, 1.52 - Math.floor(i / 3) * .58, .035); m.rotation.z = (hash(i) - .5) * .06; g.add(m); }
    for (const sx of [-1, 1]) box(.07, 2.9, .07, .015, wd, sx * .78, 1.45, -.02, g);
    // 挑杆：从告示墙右柱伸出去，挂 Hilly 的小卷轴（全息屏）
    const hx = HOLO_AT.xiaoshan; box(.05, .05, 1.9, .01, wd, (-8.12 + hx[0]) / 2, 2.85, (4.6 + hx[2]) / 2).rotation.y = Math.atan2(hx[0] + 8.12, hx[2] - 4.6);
    for (const s of [-1, 1]) box(.01, 2.85 - (hx[1] + hx[4] / 2), .01, .002, M('#6a5a48'), hx[0] + s * hx[3] * .3, (2.85 + hx[1] + hx[4] / 2) / 2, hx[2]); }
  // 门口信匣柜（INBOX）：2×3 格子，卷好的信 / 竹简
  { const g = grp(-7.25, 7.15, .1); box(1.9, 1.05, .7, .02, wd2, 0, .53, 0, g); box(2.0, .06, .8, .015, wd, 0, 1.08, 0, g);
    for (let i = 0; i < 6; i++) { const x = -.62 + (i % 3) * .62, y = .3 + Math.floor(i / 3) * .46; box(.54, .38, .04, .02, M('#241b15', { rough: .9 }), x, y, .33, g);
      for (let k = 0; k < 3; k++) { const s = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, .4, 8), i % 2 && k === 1 ? M('#c9b07a', { rough: .9 }) : paperM); s.rotation.z = Math.PI / 2; s.position.set(x, y - .1 + k * .085, .38 - k * .03); s.castShadow = true; g.add(s); }
      if (i === 1) box(.1, .03, .06, .01, red, x + .18, y + .05, .42, g); }
    label('INBOX', 0, 1.3, .1, 0, .9, .24, { wood: true }, g); box(.05, .25, .05, .01, wd, -.38, 1.2, .1, g); box(.05, .25, .05, .01, wd, .38, 1.2, .1, g); }
  await step();

  // ===== 茶寮（原茶水间）：长条茶案 + 风炉（炭火）+ 汤瓶（冒烟，在 ink.js）+ 石茶磨 + 一排建盏 + 水缸 =====
  { const cx = -3.32, cz = 4.5;
    box(1.5, .06, .7, .012, wd, cx, .74, cz); for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(.05, .71, .05, .01, wd, cx + sx * .66, .355, cz + sz * .28); box(1.32, .03, .03, .005, wd, cx, .2, cz - .28); box(1.32, .03, .03, .005, wd, cx, .2, cz + .28);
    const stove = cyl(.15, .19, .32, M('#8a5a3c', { rough: .9 }), cx - .45, .93, cz - .05, 14); cyl(.11, .11, .02, basic('#ff7a2a'), cx - .45, .925, cz + .1, 10).rotation.x = Math.PI / 2.4;   // 风炉 + 炉口炭火
    const ket = new THREE.Mesh(new THREE.SphereGeometry(.12, 14, 10), M('#3a3632', { rough: .35, metal: .3 })); ket.scale.set(1, .9, 1); ket.position.set(cx - .45, 1.19, cz - .05); ket.castShadow = true; FU.add(ket);
    cyl(.025, .04, .14, M('#3a3632', { rough: .35, metal: .3 }), cx - .45, 1.32, cz - .05, 8); const sp = cyl(.012, .02, .16, M('#3a3632', { rough: .35, metal: .3 }), cx - .33, 1.23, cz - .05, 6); sp.rotation.z = -1.0;
    anchors.steam = V(cx - .26, 1.3, cz - .05);
    cyl(.16, .16, .07, M('#8e8a82', { rough: .9 }), cx + .05, .805, cz, 14); cyl(.16, .16, .07, M('#8e8a82', { rough: .9 }), cx + .05, .88, cz, 14); box(.03, .14, .03, .005, wd, cx + .17, .95, cz, FU);   // 石茶磨
    for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(.065, .035, .05, 12), M('#1f1b18', { rough: .25 })); b.position.set(cx + .32 + (i % 2) * .16, .8, cz - .12 + Math.floor(i / 2) * .2); b.castShadow = true; FU.add(b); cyl(.07, .05, .02, red, cx + .32 + (i % 2) * .16, .772, cz - .12 + Math.floor(i / 2) * .2, 10); }
    { const w = cyl(.035, .025, .1, M('#d8c890', { rough: .9 }), cx + .62, .82, cz + .18, 8); }
    const jar = cyl(.26, .2, .55, M('#5c4a3a', { rough: .5 }), cx - 1.05, .275, cz + .1, 16); cyl(.24, .24, .01, M('#46566a', { rough: .05 }), cx - 1.05, .55, cz + .1, 16);
    label('TEA HOUSE', cx, .45, cz + .36, 0, .9, .22, {}, FU); }
  await step();

  // ===== 客厅：罗汉床（三人座）+ 炕桌茶具、Mireya 的圈椅、Cici 的绣墩、Eva 的石座（玉环呼吸）=====
  { const x0 = 1.75, x1 = 6.05, cx = (x0 + x1) / 2, cz = 5.0, L = x1 - x0;
    box(L, .3, 1.05, .03, wd2, cx, .19, cz); box(L + .06, .05, 1.1, .01, wd, cx, .35, cz);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const l = box(.09, .08, .09, .02, wd, cx + sx * (L / 2 - .08), .04, cz + sz * .46); }
    box(L - .1, .09, .92, .04, M('#7f9a86', { rough: .95 }), cx, .41, cz + .02);
    box(L, .05, .05, .01, wd, cx, .74, cz - .5); box(L, .03, .03, .005, wd, cx, .55, cz - .5);   // 后围子（矮：走位要从上面跳过去）
    for (let i = 0; i <= 14; i++) box(.025, .2, .025, .005, wd, x0 + .05 + i * (L - .1) / 14, .64, cz - .5);
    for (const sx of [-1, 1]) { box(.05, .05, 1.0, .01, wd, cx + sx * L / 2, .7, cz); for (let i = 0; i < 5; i++) box(.025, .32, .025, .005, wd, cx + sx * L / 2, .54, cz - .4 + i * .2); }
    for (const x of [2.45, 3.9, 5.35]) { const p = box(.5, .14, .2, .06, M('#5f7a6a', { rough: .95 }), x, .55, cz - .38); p.rotation.x = -.15; }
    label('LOUNGE', cx, .19, cz + .54, 0, 1.0, .22, { wood: true }); }
  { const tx = 3.9, tz = 6.25; box(1.5, .05, .62, .012, wd, tx, .36, tz); for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const l = box(.05, .34, .05, .01, wd, tx + sx * .68, .17, tz + sz * .25); l.rotation.z = sx * .06; }
    const pot = new THREE.Mesh(new THREE.SphereGeometry(.09, 12, 8), M('#6a4a3a', { rough: .5 })); pot.scale.set(1, .85, 1); pot.position.set(tx - .35, .46, tz); pot.castShadow = true; FU.add(pot); cyl(.012, .016, .1, M('#6a4a3a'), tx - .25, .48, tz, 5).rotation.z = -1; cyl(.03, .03, .02, M('#6a4a3a'), tx - .35, .54, tz, 8);
    for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(.05, .03, .04, 10), cel); b.position.set(tx + i * .2, .405, tz + (i % 2) * .08); FU.add(b); }
    box(.3, .03, .2, .01, M('#26303a', { rough: .9 }), tx + .45, .4, tz - .1); }
  // 圈椅（Mireya）：座面 .45、马蹄形扶手圈、靠背板
  { const g = grp(-5.6, 4.95, .2); box(.64, .05, .56, .01, wd, 0, .42, 0, g); box(.6, .03, .52, .01, M('#7f9a86', { rough: .95 }), 0, .45, 0, g);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(.045, .42, .045, .01, wd, sx * .28, .21, sz * .24, g);
    const arm = new THREE.Mesh(new THREE.TorusGeometry(.32, .022, 6, 22, Math.PI * 1.15), wd); arm.rotation.x = -Math.PI / 2; arm.rotation.z = -Math.PI * .075 + Math.PI; arm.position.set(0, .78, .02); arm.castShadow = true; g.add(arm);
    for (const sx of [-1, 1]) box(.035, .34, .035, .008, wd, sx * .3, .6, .14, g);
    const back = box(.3, .4, .03, .01, wd2, 0, .64, -.28, g); back.rotation.x = .12; }
  // 绣墩（Cici）
  { cyl(.28, .26, .3, bam, -4.3, .15, 7.1, 16); for (const y of [.05, .25]) { const r = new THREE.Mesh(new THREE.TorusGeometry(.275, .018, 5, 22), wd); r.rotation.x = -Math.PI / 2; r.position.set(-4.3, y, 7.1); FU.add(r); } }
  // Eva 的石座：圆石墩 + 一圈玉色光环（充电时 main.js 让它呼吸）
  { cyl(.78, .84, .1, M('#8e8a82', { rough: .9 }), 7.0, .05, 7.0, 24); cyl(.08, .1, 1.05, wd, 7.0, .525, 7.7, 8); const lan = new THREE.Mesh(new THREE.CylinderGeometry(.13, .13, .22, 12), M('#efe2c4', { rough: .9, emissive: '#ffd9a0', emissiveIntensity: .35 })); lan.position.set(7.0, 1.12, 7.7); FU.add(lan);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(.62, .035, 8, 40), new THREE.MeshBasicMaterial({ color: '#7fc8a0', transparent: true, opacity: .9 })); ring.rotation.x = -Math.PI / 2; ring.position.set(7.0, .11, 7.0); root.add(ring); dyn.evaPad = ring;
    label('REST STONE', 7.0, .02, 7.95, 0, .95, .22, {}, FU, -Math.PI / 2.4); }
  // 客厅吊牌（main.js 只在全景 / 客厅近景时显示）：一块挂起来的黑漆匾
  { const lt = textTex(1024, 256, (c, W, H) => { c.fillStyle = '#231a14'; c.beginPath(); c.roundRect(6, 6, W - 12, H - 12, 18); c.fill(); c.strokeStyle = '#8a6a3a'; c.lineWidth = 10; c.stroke(); c.font = `600 120px ${SERIF}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#d8b56a'; c.fillText('LOUNGE', W / 2 - 50, H / 2 + 6); seal(c, W - 130, H / 2, 90); });
    const ls = new THREE.Mesh(new THREE.PlaneGeometry(2.2, .55), new THREE.MeshBasicMaterial({ map: lt, transparent: true, color: '#e8e0d0' })); ls.position.set(3.9, 3.75, 4.62); ls.rotation.x = -.25; root.add(ls); dyn.loungeSign = ls; }
  await step();

  // ===== Bully：一摞大蒲团 + 小炕几 + 博古架（架上一架玉珠算盘：18 颗玉珠 = dyn.leds）=====
  { cyl(.95, 1.0, .22, straw, 7.9, .11, 5.1, 22); const c2 = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12), M('#3c4652', { rough: .95 })); c2.scale.set(.82, .2, .78); c2.position.set(7.9, .32, 5.1); c2.castShadow = c2.receiveShadow = true; FU.add(c2);
    const pil = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), M('#7f9a86', { rough: .95 })); pil.scale.set(.45, .3, .2); pil.position.set(8.2, .62, 4.5); pil.rotation.y = -.3; pil.castShadow = true; FU.add(pil);
    box(1.0, .04, .5, .01, wd, 7.64, .4, 6.13); for (const sx of [-1, 1]) box(.06, .38, .4, .01, wd, 7.64 + sx * .44, .19, 6.13);
    const rk = new THREE.Group(); rk.position.set(10.1, 0, 4.0); rk.rotation.y = -.5; FU.add(rk);
    box(1.15, 2.45, .42, .02, wd2, 0, 1.225, 0, rk); box(1.05, 2.35, .02, .005, M('#1e1712'), 0, 1.225, -.2, rk);
    for (const [y, x0, x1] of [[.55, -.55, .55], [1.1, -.55, .2], [1.6, -.2, .55], [2.05, -.55, .55]]) box(x1 - x0, .03, .4, .005, wd, (x0 + x1) / 2, y, .01, rk);
    box(.03, .5, .4, .005, wd, .2, .85, .01, rk); box(.03, .45, .4, .005, wd, -.2, 1.35, .01, rk);
    const vase = new THREE.Mesh(new THREE.CylinderGeometry(.06, .11, .3, 12), cel); vase.position.set(-.35, 1.27, .02); rk.add(vase); const bk = box(.3, .08, .2, .01, M('#3d4a52'), .35, 1.16, .02, rk);
    const pz = new THREE.Mesh(new THREE.SphereGeometry(.08, 10, 8), M('#d9cbaa', { rough: .4 })); pz.position.set(.38, 1.72, .02); rk.add(pz);
    // 算盘：框 + 6 根档 × 3 颗玉珠（InstancedMesh，颜色由 main.js 每帧按渲染忙闲跳）
    box(.9, .04, .05, .01, wd, 0, .2, .23, rk); box(.9, .04, .05, .01, wd, 0, .48, .23, rk); box(.9, .025, .05, .005, wd, 0, .39, .23, rk); for (const s of [-1, 1]) box(.04, .32, .05, .01, wd, s * .43, .34, .23, rk);
    const leds = new THREE.InstancedMesh(new THREE.SphereGeometry(.04, 10, 6), new THREE.MeshBasicMaterial({ color: '#c8f0d0' }), 18);
    FU.updateMatrixWorld(true); const mm = new THREE.Matrix4(), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -.5, 0)); let n = 0;
    for (let i = 0; i < 6; i++) { box(.008, .28, .008, .002, wd3, -.32 + i * .128, .34, .23, rk); for (let k = 0; k < 3; k++) { const wp = rk.localToWorld(V(-.32 + i * .128, k ? .26 + k * .055 : .43, .23)); leds.setMatrixAt(n, mm.compose(wp, q, V(1, .6, 1))); leds.setColorAt(n++, new THREE.Color('#3aff8a')); } }
    root.add(leds); dyn.leds = leds;
    label('NIGHT RENDER', 0, 2.62, .22, 0, 1.0, .22, { wood: true }, rk); }
  await step();

  // （书房 = 原玻璃老板室，2026-10-25 和 Evan 的角色一起拆掉了：左后角给参谋席；只留一盆松，安安静静立在墙角）
  anchors.bonsai = [V(-11.35, 0, -.7), V(-11.0, 0, 3.25)];   // 第一盆在二楼楼梯脚下
  await step();

  // ===== 背墙：任务板（拓片）/ 研究书目框 的裱画框（深木外框 + 青绫边）=====
  const frame = (x, y, z, w, h) => { box(w + .34, h + .34, .04, .01, M('#7f9a86', { rough: .9 }), x, y, z - .05); box(w + .5, .1, .1, .02, wd, x, y + h / 2 + .2, z - .03); box(w + .5, .1, .1, .02, wd, x, y - h / 2 - .2, z - .03); box(.1, h + .5, .1, .02, wd, x - w / 2 - .2, y, z - .03); box(.1, h + .5, .1, .02, wd, x + w / 2 + .2, y, z - .03); };
  frame(PIPE.x, PIPE.y, -6.9, PIPE.w, PIPE.h);
  frame(WEBWIN.x, WEBWIN.y, -6.92, WEBWIN.w, WEBWIN.h);
  { const webTex = textTex(1000, 600, (c, W, H) => { paperFill(c, W, H, '#efe7d3', 21);
      c.fillStyle = INK.burnt; c.font = `600 56px ${SERIF}`; c.fillText('Research · Book List', 40, 84); c.fillStyle = 'rgba(46,43,40,.5)'; c.fillRect(40, 104, W - 80, 2);
      ['Douyin', 'TikTok', 'YouTube', 'RedNote'].forEach((s, i) => { c.strokeStyle = i === 0 ? INK.cinnabar : INK.ink; c.lineWidth = 2.5; c.strokeRect(40 + i * 232, 128, 210, 46); c.fillStyle = i === 0 ? INK.cinnabar : INK.ink; c.font = `600 28px ${SERIF}`; c.fillText(s, 58 + i * 232, 160); });
      c.font = `500 32px ${SERIF}`; ['i.   Milk-Cola Economics', 'ii.  Peak-End Rule', 'iii. A Day of AI Staff', 'iv. Why Time Speeds Up'].forEach((s, i) => { c.fillStyle = INK.burnt; c.fillText(s, 40, 246 + i * 76); c.fillStyle = 'rgba(46,43,40,.55)'; c.fillRect(560, 226 + i * 76, 360 - i * 66, 14); });
      seal(c, W - 70, 540, 56); c.fillStyle = INK.bamboo; c.font = `italic 500 26px ${SERIF}`; c.fillText('the orbs read here', 40, 560); });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(WEBWIN.w, WEBWIN.h), new THREE.MeshStandardMaterial({ map: webTex, roughness: .95 })); m.position.set(WEBWIN.x, WEBWIN.y, WEBWIN.z); FU.add(m);
    label('RESEARCH PORT', WEBWIN.x, WEBWIN.y + 1.22, -6.84, 0, 1.6, .3, { wood: true }); }
  // TOKEN 罗盘（代替油表）：铜盘 + 一圈圈刻度 + 指针（dyn.needle）
  { const GX = 9.3, GY = 3.3;
    const gTex = textTex(512, 512, (c) => { const cx = 256, cy = 256; const g = c.createRadialGradient(cx, cy, 20, cx, cy, 250); g.addColorStop(0, '#d8c08a'); g.addColorStop(1, '#a8884a'); c.fillStyle = g; c.beginPath(); c.arc(cx, cy, 250, 0, TAU); c.fill();
      c.strokeStyle = '#2e2418'; for (const r of [240, 200, 160, 118, 70]) { c.lineWidth = r === 240 ? 6 : 2.5; c.beginPath(); c.arc(cx, cy, r, 0, TAU); c.stroke(); }
      for (let i = 0; i < 64; i++) { const a = i / 64 * TAU; c.lineWidth = i % 8 ? 2 : 4; c.beginPath(); c.moveTo(cx + Math.cos(a) * 200, cy + Math.sin(a) * 200); c.lineTo(cx + Math.cos(a) * (i % 8 ? 220 : 238), cy + Math.sin(a) * (i % 8 ? 220 : 238)); c.stroke(); }
      for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; c.save(); c.translate(cx + Math.cos(a) * 140, cy + Math.sin(a) * 140); c.rotate(a + Math.PI / 2); c.fillStyle = '#2e2418'; c.fillRect(-5, -10, 10, 20); c.restore(); }
      for (const [col, a, b] of [['#4f7a5c', Math.PI, Math.PI * 1.5], ['#b8975a', Math.PI * 1.5, Math.PI * 1.75], [INK.cinnabar, Math.PI * 1.75, Math.PI * 2]]) { c.strokeStyle = col; c.lineWidth = 22; c.beginPath(); c.arc(cx, cy, 94, a, b); c.stroke(); }
      c.fillStyle = '#2e2418'; c.font = `600 34px ${SERIF}`; c.textAlign = 'center'; c.fillText('TOKENS', cx, cy + 46); c.beginPath(); c.arc(cx, cy, 14, 0, TAU); c.fill(); });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(.97, .06, 8, 40), wd); ring.position.set(GX, GY, -6.95); FU.add(ring);
    const face = new THREE.Mesh(new THREE.CircleGeometry(.95, 48), new THREE.MeshStandardMaterial({ map: gTex, roughness: .4, metalness: .35 })); face.position.set(GX, GY, -6.92); FU.add(face);
    const needle = new THREE.Group(); const nd = new THREE.Mesh(new THREE.BoxGeometry(.04, .66, .02), new THREE.MeshBasicMaterial({ color: '#7a1a12' })); nd.position.y = .3; needle.add(nd); const tip = new THREE.Mesh(new THREE.ConeGeometry(.045, .12, 4), nd.material); tip.position.y = .68; needle.add(tip); needle.position.set(GX, GY, -6.88); root.add(needle); dyn.needle = needle; }
  // 走马灯 → 背墙顶一条长横幅（纸条 + 木托；dyn.ticker）
  { const tickerTex = textTex(2048, 64, (c, W, H) => { c.fillStyle = '#e9e1cc'; c.fillRect(0, 0, W, H); c.font = `600 36px ${SERIF}`; c.textBaseline = 'middle'; c.fillStyle = '#2e2b28'; const s = 'INK STUDIO · QUIET HOURS · ALL WELL   ·   ', w = c.measureText(s).width; for (let x = 10; x < W; x += w) c.fillText(s, x, H / 2 + 2); });
    tickerTex.wrapS = THREE.RepeatWrapping;
    const t = new THREE.Mesh(new THREE.PlaneGeometry(16, .4), new THREE.MeshBasicMaterial({ map: tickerTex, color: '#d8d0bc' })); t.position.set(2, 4.92, -6.82); root.add(t); dyn.ticker = tickerTex;
    box(16.4, .52, .06, .02, wd, 2, 4.92, -6.87); }
  // SIZE 的天平 → 戥子式小天平（木架 + 铜杆 + 两只铜盘；dyn.balance）
  { const bx = 9.5, bz = -.85, by = .58;
    box(.5, .04, .3, .01, wd, bx, by + .02, bz); cyl(.025, .03, 1.1, wd, bx, by + .6, bz, 8);
    const beam = new THREE.Group(); beam.position.set(bx, by + 1.15, bz); root.add(beam);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.5, .035, .035), M('#8a6a3a', { rough: .3, metal: .6 })); bar.castShadow = true; beam.add(bar);
    const pans = [];
    for (const sx of [-1, 1]) { const pg = new THREE.Group(); pg.position.x = sx * .72; beam.add(pg); for (const a of [0, 2.1, 4.2]) { const str = new THREE.Mesh(new THREE.CylinderGeometry(.004, .004, .46, 3), M('#6a5a48')); str.position.set(Math.cos(a) * .08, -.23, Math.sin(a) * .08); str.rotation.set(Math.sin(a) * .17, 0, -Math.cos(a) * .17); pg.add(str); }
      const pan = new THREE.Mesh(new THREE.CylinderGeometry(.16, .1, .04, 16), M('#9a7a3e', { rough: .3, metal: .6 })); pan.position.y = -.47; pan.castShadow = true; pg.add(pan); pans.push(pg); }
    dyn.balance = { beam, pans }; }

  return { dyn, stations: STATIONS, labels: LB, anchors };
}
