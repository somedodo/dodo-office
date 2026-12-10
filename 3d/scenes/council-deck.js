// scenes/council-deck.js — 二楼参谋席（2026-10-25 Evan 定稿的方案 B）：沿背墙左段一层挑台，四位外部 AI 参谋在楼上一字排开。
// 五个场景共用这一份「骨架」，材质 / 颜色 / 栏杆样式 / 挑台下面摆什么由场景传进来的风格表决定（霓虹、白天 = 现代挑台；太空 = 上层舱段；浮岛 = 木阁楼回廊；书院 = 二层回廊 + 竹帘）。
//   静态件进 parent（场景会合批）；会变色的灯带 / 顶灯进 root，返回 dyn.deckStrip / dyn.councilLamp 给 main.js 驱动（参谋会进行中 = 灯带呼吸，Dodo 拍板 = 金色闪一下）。
//   每位参谋：一张小桌 + 圆凳 + 桌前名牌 + 桌上一件专属道具 + 背后墙上屏的深色背板和专属色边框（屏本身是全息屏，在 HOLO_AT）。
//     GPT（绿青）一摞索引卡 · Gemini（蓝紫）双子星摆件 · Qwen（紫）本机小服务器机箱 · Grok（银）「HIRING」小立牌（还没入职）
import * as THREE from 'three';
import { COUNCIL } from '../office3d.js';

const TAU = Math.PI * 2;
const ADV = ['gpt', 'gemini', 'qwen', 'grok'];

// ---------- 场景风格表 ----------
export const NEON_DECK = { kind: 'office', night: true, top: '#3c3668', fascia: '#262040', post: '#4a4380', rail: 'glass', railCol: '#7af0ff', hand: '#8a7ac8', stair: '#3c3668', riser: '#262040', desk: '#353052', leg: '#262040', stool: '#4a3a7a', plate: '#0b0918', strip: '#8a6aff', lamp: '#6a5a40', signBg: '#2a2450', signFg: '#d8ccff', cab: '#3a3458', cab2: '#2a2646', poster: 'neon' };
export const DAY_DECK = { kind: 'office', night: false, top: '#f2d4a4', fascia: '#a87a50', post: '#fff6e6', rail: 'glass', railCol: '#cfeeff', hand: '#a87a50', stair: '#f2d4a4', riser: '#c8955e', desk: '#f2d4a4', leg: '#a87a50', stool: '#c8a0e0', plate: '#1a1e30', strip: '#ffb347', lamp: '#8a7a5a', signBg: '#6a5aa0', signFg: '#fff6e6', cab: '#fff6e6', cab2: '#e9d6b8', poster: 'day' };
export const SPACE_DECK = { kind: 'space', night: true, top: '#dfe5ec', fascia: '#4a5566', post: '#9aa6b4', rail: 'glass', railCol: '#9fe0ff', hand: '#7f95b0', stair: '#c9d1da', riser: '#4a5566', desk: '#dfe5ec', leg: '#4a5566', stool: '#2e3440', plate: '#050c18', strip: '#6fe3ff', lamp: '#40506a', signBg: '#1e2a40', signFg: '#cfe6ff', metal: true };
export const SKY_DECK = { kind: 'sky', night: false, top: '#c9965f', fascia: '#7a4e2d', post: '#7a4e2d', rail: 'wood', hand: '#5a3a22', stair: '#c9965f', riser: '#7a4e2d', desk: '#d9a76c', leg: '#7a4e2d', stool: '#8cc8ee', plate: '#17222e', strip: '#ffd27a', lamp: '#8a6a40', signBg: '#7a4e2d', signFg: '#fff4dc' };
export const FIN_DECK = { kind: 'finance', night: true, top: '#4a2e1c', fascia: '#14161c', post: '#1c1f27', rail: 'glass', railCol: '#8a7a60', hand: '#c9a25a', stair: '#4a2e1c', riser: '#14161c', desk: '#3a2416', leg: '#14161c', stool: '#5e1e1e', plate: '#07080b', strip: '#ffb000', lamp: '#6a4a10', signBg: '#14161c', signFg: '#ffb000' };   // 金融团队「投资委员会」挑台：胡桃木 + 黑漆 + 黄铜扶手 + 烟灰玻璃
export const GEN_DECK = { kind: 'genome', night: true, top: '#e6ebea', fascia: '#3e5e57', post: '#aeb7bd', rail: 'glass', railCol: '#cfe8e4', hand: '#aeb7bd', stair: '#dfe5e4', riser: '#3e5e57', desk: '#f2f5f4', leg: '#aeb7bd', stool: '#7fa595', plate: '#0b1418', strip: '#3fe0c8', lamp: '#2a6a62', signBg: '#f4f7f6', signFg: '#14262a', sign: 'SCIENTIFIC ADVISORY BOARD · UPSTAIRS · ADVISORS ONLY · DODO DECIDES' };   // 基因团队「科学顾问委员会 SAB」挑台：白色楼板 + 鼠尾草绿封边 + 不锈钢扶手 + 磨砂玻璃栏板
export const INK_DECK = { kind: 'ink', night: false, top: '#6b5442', fascia: '#3b2d23', post: '#3b2d23', rail: 'wood', hand: '#2a1f19', stair: '#6b5442', riser: '#3b2d23', desk: '#4a382b', leg: '#2a1f19', stool: '#b9a173', plate: '#1c1814', strip: '#e8b86a', lamp: '#6a5030', signBg: '#3b2d23', signFg: '#f1ead9', blinds: true };

// H = { box, cyl, put, M, B, textTex, parent, root, step, tag(text, x, y, z, ry, w, h, col, o) }
export async function buildCouncilDeck(H, S) {
  const { box, cyl, put, M, B, textTex, parent: P, root, tag } = H, Y = async () => { if (H.step) await H.step(); };
  const C = COUNCIL, { x0, x1, z0, z1 } = C.deck, Hh = C.y, W = x1 - x0, D = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const dyn = {}, n0 = P.children.length;
  const m = (c, o) => M(c, o), basic = c => B(c);
  // ===== 挑台：楼板 + 前沿封边 + 楼板下的两根横梁 + 立柱 =====
  box(W, .2, D, .05, m(S.top, { rough: .6 }), cx, Hh - .1, cz, P);
  box(W + .04, .28, .12, .04, m(S.fascia, { rough: .5 }), cx, Hh - .14, z1 + .02, P);
  for (const z of [z0 + .5, z1 - .45]) box(W - .2, .16, .12, .03, m(S.fascia), cx, Hh - .28, z, P);
  for (const x of [x0 + .14, cx, x1 - .14]) {
    box(.18, Hh - .28, .18, .05, m(S.post, { rough: .45, metal: S.metal ? .4 : 0 }), x, (Hh - .28) / 2, z1 - .1, P);
    box(.3, .06, .3, .02, m(S.fascia), x, .03, z1 - .1, P); box(.26, .08, .26, .02, m(S.fascia), x, Hh - .32, z1 - .1, P);
  }
  await Y();
  // ===== 栏杆：玻璃栏板（现代 / 太空）或木栏（浮岛 / 书院）；扶手 + 立柱 =====
  const handM = m(S.hand, { rough: .35, metal: S.rail === 'glass' ? .5 : 0 });
  box(W - .25, .06, .08, .02, handM, cx + .12, Hh + .66, z1 - .03, P);
  if (S.rail === 'glass') {
    const g = new THREE.Mesh(new THREE.PlaneGeometry(W - .35, .6), new THREE.MeshStandardMaterial({ color: S.railCol, transparent: true, opacity: S.night ? .13 : .2, roughness: .05, depthWrite: false })); g.position.set(cx + .12, Hh + .33, z1 - .03); P.add(g);
    for (let x = x0 + .45; x < x1 - .1; x += 1.6) box(.05, .64, .06, .01, handM, x, Hh + .33, z1 - .03, P);
    box(W - .3, .03, .05, .01, handM, cx + .12, Hh + .05, z1 - .03, P);
  } else {
    for (let x = x0 + .45; x < x1 - .1; x += .26) box(.045, .6, .045, .01, handM, x, Hh + .33, z1 - .03, P);
    box(W - .3, .05, .06, .01, handM, cx + .12, Hh + .08, z1 - .03, P);
    if (S.kind === 'ink') for (let x = x0 + .45; x < x1 - .1; x += 1.6) box(.08, .74, .08, .01, m(S.post), x, Hh + .37, z1 - .03, P);   // 望柱
  }
  // ===== 前沿灯带（动态，dyn.deckStrip）+ 封边牌子 =====
  { const sm = new THREE.MeshBasicMaterial({ color: S.strip }); sm.userData.base = new THREE.Color(S.strip); const n = new THREE.Mesh(new THREE.BoxGeometry(W - .1, .035, .035), sm); n.position.set(cx, Hh - .3, z1 + .09); root.add(n); dyn.deckStrip = sm; }
  tag(S.sign || 'COUNCIL · UPSTAIRS · ADVISORS ONLY · DODO DECIDES', cx, Hh - .12, z1 + .085, 0, 4.3, .22, S.signBg, { fg: S.signFg });
  // ===== 楼梯：沿左墙下来（踏板 + 踢面 + 斜梁 + 扶手），踏板前沿一道和灯带同色的细条 =====
  { const st = C.stair, stepH = Hh / st.n, sx = x0 + .05 + st.w / 2, treadM = m(S.stair, { rough: .55 }), riserM = m(S.riser), lipM = basic(S.night ? S.strip : S.fascia);
    for (let i = 0; i < st.n; i++) { const y = Hh - (i + 1) * stepH, z = z1 + st.run * (i + .5); box(st.w, .07, st.run + .02, .02, treadM, sx, y + .035, z, P); box(st.w, y + .02, .05, .01, riserM, sx, (y + .02) / 2, z + st.run / 2 - .03, P); box(st.w * .92, .012, .03, .004, lipM, sx, y + .075, z + st.run / 2 - .02, P); }
    const len = Math.hypot(st.n * st.run, Hh), ang = Math.atan2(Hh, st.n * st.run);
    const sg = box(.08, .2, len, .02, riserM, sx + st.w / 2 + .03, Hh / 2 - .05, z1 + st.n * st.run / 2, P); sg.rotation.x = ang;
    const rl = box(.05, .05, len, .02, handM, sx + st.w / 2 + .03, Hh / 2 + .82, z1 + st.n * st.run / 2, P); rl.rotation.x = ang;
    for (const t of [.08, .5, .92]) box(.04, .82, .04, .01, handM, sx + st.w / 2 + .03, Hh * (1 - t) + .41, z1 + st.n * st.run * t, P); }
  await Y();
  // ===== 每位参谋：小桌 + 圆凳 + 名牌 + 专属道具 + 屏的背板和专属色边框 =====
  const plateM = m(S.plate, { rough: .5 });
  for (const k of ADV) {
    const [x, z] = C.seat[k], col = C.col[k], col2 = C.col2[k], dz = z + C.deskD, ty = Hh + .58;
    box(1.2, .07, .55, .03, m(S.desk, { rough: .5 }), x, ty - .035, dz, P);
    for (const s of [-1, 1]) box(.06, .52, .45, .02, m(S.leg), x + s * .52, Hh + .26, dz, P);
    box(1.1, .05, .02, .01, m(col, { rough: .4 }), x, ty - .06, dz + .28, P);                              // 桌沿一道专属色
    cyl(.24, .2, .38, m(S.stool, { rough: .7 }), x, Hh + .19, z - .35, 16, P);
    tag(C.label[k], x, Hh + .45, z1 + .03, 0, .9, .2, col, { fg: k === 'grok' ? '#1b1d22' : '#ffffff' });   // 名牌挂在栏杆外侧（正对镜头，不被栏杆挡）
    // 屏：深色背板 + 专属色边框（屏本身是全息屏）
    box(C.scr.w + .26, C.scr.h + .26, .04, .02, m(col, { rough: .35, metal: .2 }), x, C.scr.y, -6.96, P);   // 背板和边框贴墙，屏（z = -6.8）浮在前面 ≥ 0.1 m（全息屏的景深层不会被背板挡住）
    box(C.scr.w + .1, C.scr.h + .1, .05, .02, plateM, x, C.scr.y, -6.93, P);
    prop(k, x + .44, ty, dz - .03, col, col2);
  }
  // 屏顶上一条灯（动态，dyn.councilLamp）
  { const lm = new THREE.MeshBasicMaterial({ color: S.lamp }); lm.userData.base = new THREE.Color(S.lamp); const L = new THREE.Mesh(new THREE.BoxGeometry(W - .7, .05, .08), lm); L.position.set(cx, C.scr.y + C.scr.h / 2 + .32, -6.88); root.add(L); dyn.councilLamp = lm; }
  await Y();
  // ===== 挑台下面：靠墙一排场景自己的东西（不挤：只用背墙那一条 0.6 m 深的地方）=====
  ({ office: under_office, space: under_space, sky: under_sky, ink: under_ink, finance: under_finance, genome: under_genome })[S.kind]?.();
  for (const o of P.children.slice(n0)) o.traverse(x => { if (x.isMesh) x.castShadow = false; });   // 挑台贴着背墙，影子落在墙上看不见：不进阴影那一遍（省一大截）
  return { dyn };

  // —— 专属道具 ——
  function prop(k, x, y, z, col, col2) {
    if (k === 'gpt') {          // 一摞索引卡（白卡夹着绿青色卡）
      for (let i = 0; i < 4; i++) { const b = box(.2, .028, .14, .005, m(i % 2 ? col : '#f4f7f6', { rough: .8 }), x, y + .016 + i * .03, z, P); b.rotation.y = (i - 1.5) * .12; }
      box(.012, .1, .1, .003, m(col2), x - .1, y + .1, z, P);
    } else if (k === 'gemini') {   // 双子星摆件：底座 + 一根弧 + 一蓝一紫两颗星球
      cyl(.07, .08, .03, m('#2a2f45', { rough: .4 }), x, y + .015, z, 16, P); cyl(.008, .008, .16, m('#c8ccd8', { metal: .6, rough: .3 }), x, y + .1, z, 6, P);
      const bar = box(.2, .012, .012, .003, m('#c8ccd8', { metal: .6, rough: .3 }), x, y + .18, z, P); bar.rotation.z = .25;
      for (const [s, c] of [[-1, col], [1, col2]]) { const b = new THREE.Mesh(new THREE.SphereGeometry(.045, 14, 10), m(c, { rough: .3 })); b.castShadow = true; put(b, x + s * .095, y + .18 + s * .024, z, P); }
    } else if (k === 'qwen') {     // 本机小服务器机箱：深灰机箱 + 三颗紫色指示灯 + 散热条
      box(.16, .26, .2, .02, m('#24202e', { rough: .45, metal: .3 }), x, y + .13, z, P);
      for (let i = 0; i < 3; i++) box(.02, .02, .01, .004, basic(col2), x - .04, y + .2 - i * .045, z + .102, P);
      for (let i = 0; i < 4; i++) box(.08, .008, .01, .002, m(col, { rough: .5 }), x + .03, y + .07 + i * .035, z + .102, P);
    } else {                       // Grok：「HIRING」小立牌（A 字架 + 牌面）
      const t = textTex(256, 128, (c, w, h) => { c.fillStyle = '#16181d'; c.fillRect(0, 0, w, h); c.strokeStyle = '#c9d1dc'; c.lineWidth = 8; c.strokeRect(6, 6, w - 12, h - 12); c.fillStyle = '#ffffff'; c.font = '800 62px "Avenir Next Condensed","Avenir Next",sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('HIRING', w / 2, h / 2 + 4); });
      const sg = new THREE.Mesh(new THREE.PlaneGeometry(.26, .13), new THREE.MeshBasicMaterial({ map: t, color: S.night ? '#d0d4dc' : '#ffffff' })); sg.rotation.x = -.18; put(sg, x, y + .12, z + .03, P);
      for (const s of [-1, 1]) { const l = box(.012, .19, .012, .003, m(col, { metal: .6, rough: .3 }), x + s * .12, y + .095, z, P); l.rotation.x = .18; }
      box(.28, .012, .02, .003, m(col, { metal: .6, rough: .3 }), x, y + .19, z + .015, P);
    }
  }
  // —— 挑台下面的内容（按场景）——
  function under_office() {   // 霓虹 / 白天：档案柜两组 + 一架装满彩色文件夹的矮书架 + 一块灯箱海报 + 一盆绿植
    const zc = z0 + .32;
    { const g = box(1.7, 1.05, .5, .04, m(S.cab), -10.15, .525, zc, P); for (let i = 0; i < 2; i++) box(1.62, .03, .48, .01, m(S.cab2), -10.15, .38 + i * .33, zc + .01, P);
      const bc = ['#e8483a', '#4da3ff', '#ffd24a', '#3fb8a8', '#b48cff', '#ff7aa8', '#5dffa0']; for (let r = 0; r < 2; r++) for (let i = 0; i < 6; i++) box(.16, .27, .34, .01, m(bc[(i + r * 3) % 7], { rough: .7 }), -10.85 + i * .26, .53 + r * .33, zc + .04, P); }
    for (const x of [-8.45, -7.5]) { box(.85, 1.45, .55, .04, m(S.cab), x, .725, zc + .02, P); for (let i = 0; i < 4; i++) { box(.78, .3, .02, .01, m(S.cab2), x, .25 + i * .34, zc + .3, P); box(.16, .03, .03, .01, m('#c8c0e0', { metal: .5, rough: .3 }), x, .32 + i * .34, zc + .32, P); } }
    // 灯箱海报（夜里自己发光）
    const t = textTex(256, 360, (c, w, h) => { const g = c.createLinearGradient(0, 0, 0, h); if (S.poster === 'neon') { g.addColorStop(0, '#2a0c4a'); g.addColorStop(1, '#0a1a40'); } else { g.addColorStop(0, '#ffd9a8'); g.addColorStop(1, '#ffb3c8'); } c.fillStyle = g; c.fillRect(0, 0, w, h);
      c.fillStyle = S.poster === 'neon' ? '#ff6ad0' : '#c4643f'; c.beginPath(); c.arc(w / 2, 130, 70, 0, TAU); c.fill(); c.fillStyle = S.poster === 'neon' ? '#7af0ff' : '#2a1e22'; c.font = '800 44px "Avenir Next Condensed","Avenir Next",sans-serif'; c.textAlign = 'center'; c.fillText('ADVICE', w / 2, 262); c.fillText('ONLY', w / 2, 306); c.font = '600 20px Menlo,monospace'; c.fillText('DODO DECIDES', w / 2, 340); });
    box(.92, 1.26, .06, .03, m(S.fascia), -6.35, 1.25, z0 + .05, P);
    { const pm = new THREE.Mesh(new THREE.PlaneGeometry(.8, 1.12), new THREE.MeshBasicMaterial({ map: t, color: S.night ? '#c8c0e0' : '#ffffff' })); put(pm, -6.35, 1.25, z0 + .09, P); }
    potPlant(-5.35, zc + .1, S.night ? '#5aa860' : '#4e9a56', S.night ? '#d0704a' : '#c8704a');
  }
  function under_space() {   // 太空：储物格（2×4 小门 + 束带）+ 几个系着的 CTB 布袋 + 一管发绿光的水培
    const zc = z0 + .32;
    box(3.2, 1.7, .5, .04, m('#d6dde6', { rough: .7 }), -9.6, .85, zc, P);
    for (let r = 0; r < 2; r++) for (let i = 0; i < 4; i++) { const x = -10.8 + i * .8, y = .48 + r * .78; box(.72, .66, .04, .03, m('#2b3442'), x, y, zc + .26, P); box(.62, .54, .1, .06, m('#e8e2d2', { rough: .95 }), x, y, zc + .22, P); box(.06, .66, .05, .01, m(i % 2 ? '#ffc93c' : '#ff8a2a'), x, y, zc + .3, P); }
    for (const [x, s] of [[-7.6, 1], [-7.1, .8]]) { const b = box(.5 * s, .36 * s, .34 * s, .1, m('#e8e2d2', { rough: .95 }), x, .18 * s, zc + .05, P); box(.05, .37 * s, .35 * s, .01, m('#ffc93c'), x, .18 * s, zc + .05, P); }
    { const g = new THREE.Mesh(new THREE.CylinderGeometry(.18, .18, 1.6, 16), new THREE.MeshStandardMaterial({ color: '#9fe0ff', transparent: true, opacity: .25, roughness: .1 })); put(g, -6.1, 1.0, zc + .05, P); for (let i = 0; i < 5; i++) { const l = new THREE.Mesh(new THREE.SphereGeometry(.11, 8, 6), m('#5ab85a', { rough: .8 })); put(l, -6.1 + Math.sin(i) * .05, .35 + i * .3, zc + .05, P); } cyl(.2, .22, .12, m('#9aa6b4', { metal: .5, rough: .4 }), -6.1, .06, zc + .05, 14, P); cyl(.2, .2, .08, basic('#7dffb0'), -6.1, 1.84, zc + .05, 14, P); }
    tag('STOWAGE', -9.6, 1.85, zc + .27, 0, .9, .18, '#ff8a2a', { fg: '#ffffff' });
  }
  function under_sky() {   // 浮岛：胡桃木书架 + 两盆植物 + 楼板下一盏暖光吊灯 + 一张手绘航线图
    const zc = z0 + .32;
    box(2.0, 1.5, .45, .04, m('#7a4e2d', { rough: .7 }), -10.0, .75, zc, P); for (const y of [.5, 1.0]) box(1.92, .04, .42, .01, m('#5a3a22'), -10.0, y, zc + .02, P);
    const bc = ['#8cc8ee', '#d9774a', '#f5ebdd', '#6fa86a', '#e0a21a', '#c06a8a']; for (let r = 0; r < 3; r++) for (let i = 0; i < 7; i++) { const b = box(.1 + (i % 3) * .03, .3 + ((i + r) % 3) * .05, .3, .01, m(bc[(i + r * 2) % 6], { rough: .8 }), -10.85 + i * .26, .2 + r * .5 + .15, zc + .04, P); b.rotation.z = (i % 5 === 4) ? .25 : 0; }
    potPlant(-8.4, zc + .05, '#5f9a46', '#c8704a'); potPlant(-5.4, zc + .05, '#4e8a3e', '#b8603a', 1.15);
    const map = textTex(256, 192, (c, w, h) => { c.fillStyle = '#efe2c4'; c.fillRect(0, 0, w, h); c.strokeStyle = '#7a4e2d'; c.lineWidth = 6; c.strokeRect(3, 3, w - 6, h - 6); c.strokeStyle = '#2f86c8'; c.lineWidth = 3; c.setLineDash([8, 6]); c.beginPath(); c.moveTo(30, 150); c.bezierCurveTo(90, 40, 160, 160, 226, 50); c.stroke(); c.setLineDash([]); c.fillStyle = '#c0392b'; for (const [x, y] of [[30, 150], [226, 50]]) { c.beginPath(); c.arc(x, y, 8, 0, TAU); c.fill(); } c.fillStyle = '#5a3a22'; c.font = '700 22px Georgia,serif'; c.fillText('Sky Routes', 70, 182); });
    box(1.1, .84, .05, .02, m('#7a4e2d'), -7.0, 1.3, z0 + .05, P); { const pm = new THREE.Mesh(new THREE.PlaneGeometry(1.0, .74), new THREE.MeshStandardMaterial({ map, roughness: .9 })); put(pm, -7.0, 1.3, z0 + .085, P); }
    { const lm = basic('#ffd27a'); cyl(.006, .006, .45, m('#5a3a22'), -9.0, Hh - .45, cz - .1, 4, P); const b = new THREE.Mesh(new THREE.SphereGeometry(.11, 12, 8), lm); put(b, -9.0, Hh - .72, cz - .1, P); cyl(.12, .07, .1, m('#c9a25a', { metal: .6, rough: .3 }), -9.0, Hh - .62, cz - .1, 12, P); }
  }
  function under_ink() {   // 书院：书橱（线装书平放）+ 卷轴架 + 青瓷瓶插一枝梅；楼板前沿卷起的竹帘
    const zc = z0 + .32, wd = m('#3b2d23', { rough: .55 });
    box(2.1, 1.7, .45, .02, wd, -10.0, .85, zc, P); for (const y of [.45, .9, 1.35]) box(2.02, .03, .42, .005, m('#2a1f19'), -10.0, y, zc + .01, P);
    for (let s = 0; s < 3; s++) for (let i = 0; i < 4; i++) { const n = 2 + ((s * 4 + i) * 7) % 4; for (let j = 0; j < n; j++) box(.36, .035, .24, .004, m(['#3d4a52', '#2f3a40', '#c9b07a', '#8a3a2a'][(i + j) % 4], { rough: .9 }), -10.75 + i * .5, .49 + s * .45 + j * .04, zc + .03, P); }
    box(1.1, .06, .3, .01, wd, -7.6, 1.0, zc + .05, P); for (let i = 0; i < 5; i++) { const r = cyl(.03, .03, .9, m(['#efe7d4', '#d9cbaa', '#c9b07a'][i % 3], { rough: .9 }), -7.6, 1.05 + (i % 2) * .05, zc + .05 - .1 + i * .05, 8, P); r.rotation.z = Math.PI / 2; }
    for (const s of [-1, 1]) box(.05, 1.05, .05, .01, wd, -7.6 + s * .5, .52, zc + .05, P);
    { cyl(.13, .09, .45, m('#8fb3a4', { rough: .3 }), -5.6, .225, zc + .05, 14, P); cyl(.05, .08, .1, m('#8fb3a4', { rough: .3 }), -5.6, .5, zc + .05, 10, P);
      for (const [a, l] of [[-.3, .7], [.4, .55], [.1, .85]]) { const b = cyl(.012, .016, l, m('#3a2a20'), -5.6 + Math.sin(a) * l / 2, .55 + Math.cos(a) * l / 2, zc + .05, 5, P); b.rotation.z = -a; for (let i = 0; i < 3; i++) { const f = new THREE.Mesh(new THREE.SphereGeometry(.035, 6, 5), m('#e8a0a8', { rough: .7 })); put(f, -5.6 + Math.sin(a) * l * (.4 + i * .25), .55 + Math.cos(a) * l * (.4 + i * .25), zc + .08, P); } } }
    if (S.blinds) for (let x = x0 + .9; x < x1 - .3; x += 1.75) { const r = cyl(.07, .07, 1.5, m('#c9a86a', { rough: .85 }), x + .75, Hh - .42, z1 + .02, 10, P); r.rotation.z = Math.PI / 2; for (const s of [-1, 1]) box(.01, .2, .01, .002, m('#8a3a2a'), x + .75 + s * .5, Hh - .38, z1 + .07, P); }
  }
  function under_finance() {   // 交易大厅：一排年报文件柜（彩色书脊）+ 一尊小铜牛 + 一台立式终端
    const zc = z0 + .32, lac = m('#14161c', { rough: .35 }), wal = m('#4a2e1c', { rough: .6 }), brass = m('#c9a25a', { rough: .3, metal: .8 });
    box(3.0, 1.5, .48, .03, lac, -10.2, .75, zc, P); for (const y of [.52, 1.0]) box(2.92, .03, .44, .01, wal, -10.2, y, zc + .01, P);
    const sp = ['#7a1f24', '#1f3a5a', '#2c5a3a', '#c9a25a', '#4a2e1c', '#e8e0cc', '#2a2a32']; for (let r = 0; r < 3; r++) for (let i = 0; i < 9; i++) box(.24, .4, .32, .01, m(sp[(i * 3 + r) % 7], { rough: .7 }), -11.5 + i * .32, .3 + r * .48, zc + .06, P);
    // 小铜牛（基座 + 身体 + 头 + 角 + 四条腿）
    { const bx = -7.9, bz = zc + .02; box(.9, .3, .5, .03, m('#2a2a32', { rough: .4 }), bx, .15, bz, P); const br = m('#9a6a2a', { rough: .3, metal: .85 });
      box(.62, .26, .26, .1, br, bx, .52, bz, P); box(.2, .2, .2, .06, br, bx + .38, .58, bz, P); for (const s of [-1, 1]) { const h = cyl(.02, .03, .16, brass, bx + .44, .7, bz + s * .1, 6, P); h.rotation.x = s * .9; }
      for (const dx of [-.22, .2]) for (const dz of [-.08, .08]) box(.07, .2, .07, .02, br, bx + dx, .38, bz + dz, P); }
    // 立式终端
    { const tx = -6.1; box(.5, 1.1, .4, .04, lac, tx, .55, zc, P); box(.62, .42, .06, .02, m('#07080b'), tx, 1.35, zc + .05, P); box(.66, .46, .03, .01, brass, tx, 1.35, zc + .01, P);
      const t = textTex(256, 160, (c, w, h) => { c.fillStyle = '#07080b'; c.fillRect(0, 0, w, h); c.fillStyle = '#ffb000'; c.font = '700 22px Menlo,monospace'; c.fillText('DESK <GO>', 12, 28); c.fillStyle = 'rgba(255,176,0,.7)'; for (let i = 0; i < 6; i++) c.fillRect(12, 46 + i * 17, 90 + (i * 37) % 120, 8); c.fillStyle = '#3cff8a'; c.fillRect(200, 50, 40, 8); c.fillStyle = '#ff4848'; c.fillRect(200, 70, 30, 8); });
      const pm = new THREE.Mesh(new THREE.PlaneGeometry(.56, .36), new THREE.MeshBasicMaterial({ map: t, color: '#d8d0c0' })); put(pm, tx, 1.35, zc + .085, P); }
  }
  function under_genome() {   // 基因实验室：样本存储架（一格格彩色冻存盒）+ 一台液氮罐 + 一台小型 -20 °C 冰箱（数字屏）
    const zc = z0 + .32, wht = m('#eef2f1', { rough: .5 }), stl = m('#aeb7bd', { rough: .3, metal: .8 }), grey = m('#c9d1d3', { rough: .55 });
    box(3.0, 1.55, .5, .03, grey, -10.2, .775, zc, P); for (const y of [.5, 1.0]) box(2.92, .03, .46, .01, stl, -10.2, y, zc + .01, P);
    const bc = ['#ff5a5a', '#5aa8ff', '#ffd84a', '#5be38a', '#b49cff', '#ff9a4a', '#eef2f1']; for (let r = 0; r < 3; r++) for (let i = 0; i < 8; i++) box(.3, .14, .32, .02, m(bc[(i * 3 + r * 2) % 7], { rough: .6 }), -11.45 + i * .36, .13 + r * .5, zc + .04, P);
    tag('BIOBANK · −80 °C BACKUP', -10.2, 1.72, zc + .27, 0, 1.3, .18, '#3fe0c8', { fg: '#14262a' });
    // 液氮罐：不锈钢圆罐 + 盖 + 提手 + 黄色警示条
    { const dx = -8.0; cyl(.34, .3, .95, stl, dx, .475, zc, 20, P); cyl(.16, .2, .14, stl, dx, 1.02, zc, 16, P); cyl(.09, .09, .1, m('#2a3a3e'), dx, 1.13, zc, 12, P); box(.7, .05, .05, .01, m('#f2c230'), dx, .7, zc + .33, P); }
    // -20 °C 小冰箱：白色机身 + 黑色数字屏 + 把手
    { const fx = -6.5; box(.8, 1.3, .62, .04, wht, fx, .65, zc + .04, P); box(.06, .5, .05, .02, stl, fx + .3, .85, zc + .37, P);
      const t = textTex(128, 48, (c, w, h) => { c.fillStyle = '#071014'; c.fillRect(0, 0, w, h); c.fillStyle = '#8fd3ff'; c.font = '700 28px Menlo,monospace'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('−20°C', w / 2, h / 2 + 1); });
      const pm = new THREE.Mesh(new THREE.PlaneGeometry(.34, .13), new THREE.MeshBasicMaterial({ map: t })); put(pm, fx - .1, 1.12, zc + .36, P); }
  }
  function potPlant(x, z, leaf, pot, s = 1) {
    cyl(.22 * s, .17 * s, .42 * s, m(pot, { rough: .8 }), x, .21 * s, z, 14, P);
    for (const [dx, dy, dz, r] of [[0, .75, 0, .3], [.17, .95, .05, .22], [-.15, .9, -.04, .2], [.03, 1.12, 0, .17]]) { const b = new THREE.Mesh(new THREE.SphereGeometry(r * s, 12, 8), m(leaf, { rough: .8 })); b.castShadow = true; put(b, x + dx * s, dy * s, z + dz * s, P); }
  }
}
