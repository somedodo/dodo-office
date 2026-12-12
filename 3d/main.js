// AI 员工办公室 · 3D 定稿（纯展示，不接任何真实调度）
// 场景：?scene=neon|day|space（scenes/ 注册表；live 模式记住上次的选择，S 键循环、左上角切换器点选）；兼容旧的 ?day=1 = day。默认夜班霓虹   ?bloom=0 关辉光   ?tags=0 关名牌   ?shot=full|story|dodo|holo2|cocoon|pipe|plane|cici   ?ts=sp,pipe,cici,lamp,mail,rain 覆盖静帧的各子系统时间
// 渲：node core/render/still.mjs <本目录> <t> --q 'shot=full'      node core/render/video.mjs <本目录> --q 'shot=story'
// 引擎：cast3d.js / props3d.js 复制自 knowledge-videos/claude-toon/ep6-3d/film（圆角方块、脸贴图、软阴影、ACES + bloom）
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { clamp, lerp, seg, eio, eo, back, hash, track } from '/core/lib.js';
import { makeDodo, makeMireya, makeCici, makeGrey, pose, makeDiandian, makeBully, makeXiaoshan, makeSize, makeEva, poseEva, makeGpt, makeGemini, makeQwen, makeGrok, makeCloud, poseCloud, magnifier } from './crew3d.js';
import { rbox, mat } from './cast3d.js';
import { textTex } from './props3d.js';
import { buildOffice, HOLO_AT, PIPE, WEBWIN, ADVISORS, FONT } from './office3d.js';
import { createOrbs, ORB_DEF, setOrbAvatar } from './orbs3d.js';
import { makeHolos, updateHolos, holoMaterial, drawToast, SCREEN, setScreenTheme, onScreenTheme, setScreenTeam, redrawStatic } from './holo3d.js';
import { makeMail, flightPath, updateMail, setMailAvatar } from './mail3d.js';
import { createLive, NAME as LNAME, WORKERS } from './live.js';
import { makeDesks, type as typeKeys, beginFrame, endFrame, STYLE as TSTYLE } from './desk3d.js';
import { MOVERS, ROUTE, placeAt, createCrowd, demoState, makeLoungeProps, CHAT_PAIRS, chatLine, setChatLines } from './crowd.js';
import { setScrollTeam } from './codescroll.js';
import { makeTypist } from './typist.js';
import { makeScrolls, setTask as scrollTask, drive as scrollDrive, bump as scrollBump, setReal as scrollReal, pushLine as scrollLine, pending as scrollPending, demoLine as scrollDemo } from './codescroll.js';
import { makeMega, updateMega, MEGA } from './mega3d.js';
import { initCards, parseOpts, setCardRoster } from './cards.js';
import { loadTeams, TEAM_IDS, teamOfScene, liveTeams } from './teams/registry.js';
import { initTeamUI, teamStore } from './teams/ui.js';
import { FINS } from './teams/finance-screens.js';
import { GENS } from './teams/genome-screens.js';
import { TONE, onTone, setTone, glowBlend, holoAdditive } from './tone.js';
import { loadScenes, createSceneManager, SCENE_IDS } from './scenes/registry.js';
import { makeTransition } from './scenes/transition.js';
import { makePortalJump } from './portaljump.js';
import { initSceneUI, makeAmbience, sceneStore } from './scenes/ui.js';
import { makePassport3D } from './scenes/passport3d.js';
import { createOverlay, P0, P1, P2 } from './overlay.js';

const Q = new URLSearchParams(location.search);
// 模式：live（默认，读真实事件）/ demo（?demo=1，循环放 15 秒样片）/ 渲染工具（带 ?shot= ?t= ?ts=，由 still.mjs / video.mjs 逐帧驱动，和定稿时一样）
const DEMO = Q.get('demo') === '1', LIVE = !DEMO && (Q.get('live') === '1' || !(Q.has('shot') || Q.has('t') || Q.has('ts')));
const AUTO = Q.get('auto') === '1', nightNow = () => { const h = new Date().getHours(); return h < 7 || h >= 19; };   // ?auto=1：按真实时间切昼夜（7–19 点白天）
const BLOOM = Q.get('bloom') !== '0', TAGS = Q.get('tags') !== '0', SHOT = Q.get('shot') || (DEMO ? 'story' : 'full'), STORY = SHOT === 'story';
const ISO = Q.get('iso') === '1';
const SLOW = +Q.get('slow') || 1;   // 自测截多帧用：?slow=0.45 = 动画慢放（事件、镜头推拉照常速）   // ?iso=1：旧的右前上方斜 45° 等距机位
const FILL = LIVE || DEMO;          // live / demo：画布铺满窗口、随窗口变；渲染工具模式保持 1920×1080 原样
if (FILL) document.body.classList.add('fill');
// ---------- 场景：先定下开场是哪个（功能层的调子要在建全息屏 / 纸飞机之前定好）----------
const SMODS = await loadScenes();
// ---------- 团队包（行业皮肤，2026-10-25）：先定哪家公司（视频 / 金融 / …），再定它的哪间屋子。?team=finance 直接进；?scene=trading 也会进金融团队 ----------
const TEAMS = await loadTeams();
const sceneKey = id => id === 'video' ? 'officeScene' : 'officeScene_' + id;   // 每个团队记住自己上次的场景（旧的视频团队沿用原来的 key）
function pickTeam() {
  const ok = id => !!(id && TEAMS[id] && !TEAMS[id].soon);
  const q = Q.get('team'); if (ok(q)) return q;
  const sq = Q.get('scene'); if (sq && SMODS[sq]) { const t = teamOfScene(TEAMS, sq); if (t) return t; }
  if (LIVE) { const s = teamStore.get('officeTeam'); if (ok(s)) return s; }
  return liveTeams(TEAMS)[0];   // 默认 = 注册表里的第一个团队（2026-12-10 起是太空团队 Dodo Orbital；视频团队退役）
}
let TEAM = TEAMS[pickTeam()] || TEAMS[liveTeams(TEAMS)[0]];
function pickScene() {
  const inTeam = id => !!(id && SMODS[id] && TEAM.scenes.includes(id));
  const q = Q.get('scene'); if (inTeam(q)) return q;
  if (TEAM.id === 'video') { if (Q.get('day') === '1') return SMODS.day ? 'day' : 'neon'; if (AUTO) return nightNow() ? 'neon' : 'day'; }
  if (LIVE) { const s = sceneStore.get(sceneKey(TEAM.id)); if (inTeam(s)) return s; }
  return inTeam(TEAM.defaultScene) ? TEAM.defaultScene : TEAM.scenes[0];
}
const SCENE0 = pickScene();
setTone(SMODS[SCENE0].tone || 'dark');
// 画布像素：CW×CH；叠加层用"设计像素"排版（UW×UH，1 设计像素 = UIS 个画布像素）
let CW = 1920, CH = 1080, UIS = 1, UW = 1920, UH = 1080, PXK = 1;
const MAXPX = 2.6e6;   // 画布像素上限（≈ 2160×1200）：Retina 全屏也不至于掉帧
function sizeFromWindow() {
  const w = Math.max(320, innerWidth), h = Math.max(240, innerHeight);
  PXK = Math.min(devicePixelRatio || 1, Math.sqrt(MAXPX / (w * h)));
  CW = Math.round(w * PXK); CH = Math.round(h * PXK);
  UIS = PXK * clamp(Math.min(w / 1880, h / 1050), .58, 1.1); UW = CW / UIS; UH = CH / UIS;
}
if (FILL) sizeFromWindow();
const GL = document.getElementById('gl'), UI = document.getElementById('ui'), ui = UI.getContext('2d');
const OV = createOverlay(ui, { project: p => toScreen(p) });   // 标签层：分级 / 合并 / 限量轮播 / 按距离 / 避让 / 按场景主题画（overlay.js）
GL.width = UI.width = CW; GL.height = UI.height = CH;
const R = new THREE.WebGLRenderer({ canvas: GL, antialias: true, preserveDrawingBuffer: true });
R.setPixelRatio(1); R.setSize(CW, CH, false);
R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.1;   // 由场景的 look.exposure 覆盖
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, CW / CH, .1, 300);
await document.fonts.load(`700 40px Fredoka`); await document.fonts.load(`600 40px Fredoka`); await document.fonts.ready;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const SC = .66;   // 角色统一缩放（Dodo 高 ≈ 1.65）

// ---------- 光：固定一套灯（半球光 + 主光(投影) + 补光 + 8 盏点光池），场景只改颜色 / 强度 / 位置 ----------
// 灯的数量和种类永远不变 → 切场景时所有材质不用重编着色器（three.js 的着色器按灯数编译）。雾也常开（不用时推到 1e4 外，等于没有）。
scene.background = new THREE.Color('#07061a');
scene.fog = new THREE.Fog('#000000', 1e4, 1e5);
const hemi = new THREE.HemisphereLight('#ffffff', '#000000', 1); scene.add(hemi);
const key = new THREE.DirectionalLight('#ffffff', 1); key.position.set(-14, 20, 9); key.castShadow = true;
key.shadow.mapSize.set(4096, 4096); Object.assign(key.shadow.camera, { left: -17, right: 17, top: 14, bottom: -14, near: 1, far: 60 }); key.shadow.bias = -.0004; key.shadow.normalBias = .02; key.shadow.radius = 4;
scene.add(key); scene.add(key.target);
const fill = new THREE.DirectionalLight('#ffffff', .3); fill.position.set(14, 8, 14); scene.add(fill);
const PTS = Array.from({ length: 8 }, () => { const l = new THREE.PointLight('#ffffff', 0, 6, 1.6); scene.add(l); return l; });
const RIG = { named: {} };   // 场景里起了名字的点光（space：airlock、earthglow；老板室的 boss / 门灯 lamp 2026-10-25 随老板室拆掉）

// ---------- 合成（辉光；最后一道是转场 pass，平时关着）----------
const composer = new EffectComposer(R); composer.setPixelRatio(1); composer.setSize(CW, CH);
composer.addPass(new RenderPass(scene, cam));
const bloom = new UnrealBloomPass(new THREE.Vector2(CW / 2, CH / 2), .38, .45, .82); bloom.enabled = BLOOM; composer.addPass(bloom);   // UnrealBloom 内部从半分辨率起做 5 级模糊；强度等由场景定
composer.addPass(new OutputPass());
const TRN = makeTransition(R, composer);
R.info.autoReset = false;

// 场景的「外观」：背景、曝光、辉光、雾、灯、UI 配色
const KEY0 = [-14, 20, 9], APPLIED_VARS = [];
function applyLook(L, e) {
  scene.background.set(L.background || '#000000'); R.toneMappingExposure = L.exposure ?? 1.1;
  const b = L.bloom || {}; bloom.strength = b.strength ?? .3; bloom.radius = b.radius ?? .45; bloom.threshold = b.threshold ?? .85;
  const h = L.hemi || ['#ffffff', '#444444', 1]; hemi.color.set(h[0]); hemi.groundColor.set(h[1]); hemi.intensity = h[2];
  const k = L.key || ['#ffffff', 1]; key.color.set(k[0]); key.intensity = k[1]; key.position.set(...(k[2] || KEY0));
  const f = L.fill || ['#ffffff', 0]; fill.color.set(f[0]); fill.intensity = f[1]; fill.position.set(...(f[2] || [14, 8, 14]));
  RIG.named = {}; PTS.forEach((l, i) => { const p = (L.points || [])[i]; if (!p) { l.intensity = 0; return; } l.color.set(p.color); l.intensity = p.intensity; l.distance = p.distance ?? 6; l.decay = p.decay ?? 1.6; l.position.set(...p.pos); if (p.name) RIG.named[p.name] = l; });
  if (L.fog) { scene.fog.color.set(L.fog.color); scene.fog.near = L.fog.near; scene.fog.far = L.fog.far; } else { scene.fog.near = 1e4; scene.fog.far = 1e5; }
  // UI：body 的 day 类 / CSS 变量（命令栏、卡片堆、切换器跟着换色）
  const U = e?.mod.ui || {}, bs = document.body.style;
  document.body.classList.toggle('day', U.cls === 'day');
  for (const v of APPLIED_VARS) bs.removeProperty(v); APPLIED_VARS.length = 0;
  for (const [v, val] of Object.entries(U.vars || {})) { bs.setProperty(v, val); APPLIED_VARS.push(v); }
  if (FILL) bs.background = U.bodyBg || L.background || '#000';
}

// ---------- 布景 = 当前场景（场景管理器：外壳 / 家具 / 道具 / 灯光按场景构建、缓存、卸载；角色、全息屏、纸飞机、粒子球、卡片这些功能层一直在）----------
let OF = null, ST = null, DY = null, ORBS = null, MAIL = null, SUI = null, AMB = null, PASS3 = null, tickKey = '', READY_FX = false;
let WARM_RT = null;
function warmRoot(root) {   // 离屏预热一个还没挂上的场景外壳（见 registry.js）
  if (root.parent) return; const cur = SM.cur?.root; scene.add(root); if (cur) cur.visible = false;
  WARM_RT = WARM_RT || new THREE.WebGLRenderTarget(64, 36); R.setRenderTarget(WARM_RT); R.render(scene, cam); R.setRenderTarget(null);
  if (cur) cur.visible = true; scene.remove(root);
}
const SM = createSceneManager(SMODS, { R, scene, cam, rightWall: !ISO && !Q.get('cam'), applyLook, onSwap, warm: warmRoot, cap: 5, ids: () => TEAM.scenes });   // cap 5：当前场景 + S 键前后两个 + 另外两个团队的默认场景都留一份（切团队瞬切；2026-10-25 加了基因团队后从 4 改成 5）
function onSwap(e, prev) {
  OF = e.res; DY = e.res.dyn; if (!ST) ST = e.res.stations; tickKey = '';
  applyAvatars(e);
  if (prev) sceneSwapped(e, prev);
}
function applyAvatars(e) {
  OV.setTheme(e.mod.tags || null, TONE.dark);
  if (READY_FX) { setScreenTheme(e.mod.screen || null); LPROPS.setTheme?.(e.mod.props || null); DESK.setCapTheme?.(e.mod.keycaps || null); }
  if (ORBS) setOrbAvatar(ORBS.P, e.mod.orbs || null);
  if (MAIL) setMailAvatar(MAIL, e.mod.mail ? { ...e.mod.mail, geo: e.mod.mail.makeGeo?.() } : null);
}
SM.activate(await SM.ensure(SCENE0, { fast: true }));
const HL = makeHolos(scene, HOLO_AT, { night: holoAdditive() });
MAIL = makeMail(scene, { night: TONE.dark });

// ---------- 角色 ----------
// 九个工位上坐的人跟着团队换（团队包 roster：teams/video.js、teams/finance.js）；参谋席（外部 AI）所有团队共用，只建一次
const SLOTS = ['dodo', 'mireya', 'cici', 'diandian', 'eva', 'grey', 'xiaoshan', 'bully', 'size'];
const ADV_CAST = [   // 参谋席：外部 AI（只出方案，Dodo 决定）
  ['gpt', makeGpt, 2.3, 'GPT · Advisor (Codex)'], ['gemini', makeGemini, 2.5, 'Gemini · Advisor'], ['qwen', makeQwen, 2.3, 'Qwen · Advisor (local)'], ['grok', makeGrok, 2.3, 'Grok · Advisor'],
];
const CAST = [...SLOTS.map(k => [k, null, 0, '']), ...ADV_CAST];   // [工位, —, 头顶高度, 名牌]（工位那几行在 syncCast() 里按当前团队填）
const CH_ = {}, CREWS = {};   // CREWS：团队 id → { 工位: { C, h, tag } }（第一次用到时建，之后常驻、不显示的不挂在场景里）
for (const [k, fn, h, tag] of ADV_CAST) { const C = fn(); CH_[k] = { C, h, tag }; }   // 挂进场景放在工位那几个人后面（和原来的顺序一样）
function buildCrew(id) {
  if (CREWS[id]) return CREWS[id];
  const T = TEAMS[id], out = {};
  for (const k of SLOTS) { const r = T.roster[k]; out[k] = { C: r.make(), h: r.h, tag: r.tag }; }
  if (id === 'video') videoExtras(out);
  return CREWS[id] = out;
}
function syncCast() { for (const row of CAST) { const x = CH_[row[0]]; if (x) { row[2] = x.h; row[3] = x.tag; } } }
// 参谋席贴着背墙、坐在桌后：不投影子（省一整遍阴影绘制），桌后的腿也不画（反正被桌子挡住）；屏边的小漂浮图标也省掉
for (const k of ADVISORS) CH_[k].C.root.traverse(o => { if (o.isMesh) o.castShadow = false; });
for (const k of ADVISORS) { HL.list[k].chip.visible = false; HL.chipOff.add(k); }
const C = k => CH_[k].C;
const basic = (c, o = {}) => new THREE.MeshBasicMaterial({ color: c, ...o });
// 手持道具（视频团队：Cici 的蜡笔、Hilly 的手机、Mr. Grey 的放大镜；别的团队的专属道具在各自的角色构建函数里）
function videoExtras(cr) {
  const crayon = new THREE.Group(); { const b = rbox(.14, .5, .14, .03, mat('#ff5a7a')); crayon.add(b); const tip = new THREE.Mesh(new THREE.ConeGeometry(.07, .16, 8), mat('#ff5a7a')); tip.position.y = .33; crayon.add(tip); }
  crayon.position.set(-.34, .1, .2); crayon.rotation.z = .9; cr.cici.C.arms[0].add(crayon);
  const phone = new THREE.Group(); { const b = rbox(.42, .68, .06, .05, mat('#2a2430')); phone.add(b); const s = new THREE.Mesh(new THREE.PlaneGeometry(.34, .56), basic('#ffd6e4')); s.position.z = .035; phone.add(s); }
  phone.position.set(.35, .1, .3); phone.rotation.z = .3; cr.xiaoshan.C.arms[1].add(phone);
  const lens = magnifier(1.1); lens.position.set(.7, .3, .4); cr.grey.C.arms[1].add(lens);
}
{ const crew = buildCrew(TEAM.id); for (const k of SLOTS) { CH_[k] = crew[k]; scene.add(crew[k].C.root); } for (const [k] of ADV_CAST) scene.add(CH_[k].C.root); syncCast(); }   // 当前团队的人上场
const cloud = makeCloud(); scene.add(cloud.g);
// 键盘 + 打字的手、客厅道具、全息屏滚动代码、上空超大屏、走位
const DESK = makeDesks(scene, { night: TONE.dark });
const LPROPS_BY = {};   // 客厅小道具（书 / 茶杯 / 报纸 / 画纸）挂在人身上：每个团队一套
function loungeFor(id) { if (!LPROPS_BY[id]) { const cr = buildCrew(id), P = makeLoungeProps({ mireya: cr.mireya.C, dodo: cr.dodo.C, grey: cr.grey.C }, { night: TONE.dark }); scene.add(P.sketch); P.sketch.visible = false; LPROPS_BY[id] = P; } return LPROPS_BY[id]; }
let LPROPS = loungeFor(TEAM.id);
const SCR = makeScrolls();
if (LIVE) scrollReal(SCR);   // live：全息屏只放真实记录（hook 记下的每次工具调用），不再放生成的假代码
// 敲键盘的手 · 屏 · 声同步（typist.js）：每一下按下 = 屏幕最底行打出几个字 + 一声键帽声；音色 = 场景 keys，其次团队 keys；声音跟环境声开关
const TYPIST = makeTypist({ SCR, DESK, cam, scene, mod: () => SM.cur.mod, audio: () => (SUI?.sound && AMB?.ac) || null, voice: () => SM.cur.mod.keys || TEAM.keys, now: () => LV.now(),
  task: k => { if (!LIVE) return null; if (k === 'dodo') { const T = SCR.dodo?.task; return (LV.dodoBusy() || cmdBusy) && T ? { verb: 'working', s: T.s, start: T.ts } : LV.running() ? { verb: 'dispatching', s: `${LV.running()} running`, start: 0 } : null; }
    const W = LW[k], T = W?.cur; return T && W.run > 0 ? { verb: k === 'bully' ? 'rendering' : ADVISORS.includes(k) ? 'thinking' : 'working', s: k === 'bully' ? T.desc.replace('Render · ', '') : T.desc, start: T.start } : null; } });
window.KEYDBG = TYPIST.debug;
const lastKey = {};
const MEGAS = makeMega(scene, { night: TONE.dark });
// Research Port（背墙互联网窗）上的全息层：滚调研类工具调用的真实记录
const webScroll = (() => { const cv = document.createElement('canvas'); cv.width = cv.height = 4; const tx = new THREE.CanvasTexture(cv); const m = holoMaterial(holoAdditive(), { map: tx, tint: '#6aa0ff', aspect: 2.9 / 1.7, frame: 0, depth: 0, seed: .31 }); const ms = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 1.7), m); ms.position.set(6.2, 3.0, -6.8); ms.renderOrder = 6; scene.add(ms); return ms; })();
const CROWD = createCrowd();
const PLACE = {};
const LIMB = { dodo: '#c4643f', mireya: '#7aaed2', cici: '#e0906e', diandian: '#2a8a7e', eva: '#eef2f6', grey: '#6a7488', size: '#2f7fd8', xiaoshan: '#9484cc', bully: '#463c80', gpt: '#249a74', gemini: '#6a76e6', qwen: '#7e66d6', grok: '#2a2a36' };
const LIMBC = Object.fromEntries(Object.entries(LIMB).map(([k, v]) => [k, new THREE.Color(v)]));
const LACT = Object.fromEntries(MOVERS.map(k => [k, ROUTE[k].act]));
const TAP = {};   // 最近一次敲下去的时刻（全景里在键盘上画'嗒嗒'小冲击线）
const KBPOS = Object.fromEntries(DESK.kbs.map(b => [b.who, new THREE.Vector3().setFromMatrixPosition(b.M)]));
let typeT = 0, dozeNow = false;

// ==========================================================
// 时间表（15 秒样片；静帧用 TS 把各子系统拨到好看的时刻）
// ==========================================================
// 邮件：from → to；fold 折纸、throw 掷出、catch 接住
const MAILS = LIVE ? [] : [   // live 模式下由事件动态往里加
  { id: 'm1', from: 'grey', to: 'diandian', subj: 'Fix needed: EP8 mix clipping', fold: .0, throw: .35, catch: 2.05, via: [V(6.4, 4.0, -3.3), V(2.45, 3.05, -1.0), V(1.3, 2.4, 0)] },
  { id: 'm2', from: 'dodo', to: 'eva', subj: 'Build the EP9 title card', fold: .45, throw: .8, catch: 2.35, peak: 4.4, side: -.4 },   // Eva 开场在客厅充电：纸飞机飞过去把她砸醒
  { id: 'm6', from: 'xiaoshan', to: 'grey', subj: 'Cover 4:3 OK to post?', fold: 4.35, throw: 4.7, catch: 6.75, peak: 4.1, side: .8 },
  { id: 'm3', from: 'mireya', to: 'cici', subj: 'Storyboard ready', fold: 4.75, throw: 5.15, catch: 6.3, peak: 2.8, side: .3 },
  { id: 'm4', from: 'cici', to: 'dodo', subj: 'Visuals v1 done ✓', fold: 11.0, throw: 11.35, catch: 12.3, via: [V(-2.6, 2.5, 2.6), V(-1.8, 2.7, 3.8), V(-1.6, 2.3, 4.7)] },
  { id: 'm5', from: 'dodo', to: 'camera', subj: 'Awaiting your call', fold: 12.5, throw: 12.85, catch: 14.15, gold: true },   // 等你拍板：金色纸飞机飞出屏幕（= 飞给屏幕前的 Evan）
];
const SIDE = { grey: 0, xiaoshan: 0 };
// ---------- 三个粒子球（替代蜘蛛）：哪里有动静就去哪里；球停的位置 hover、采集时粒子流的那一头 src ----------
function spotOf(who) {
  if (who === 'port') return { hover: V(WEBWIN.x - .2, 3.2, -5.65), src: V(WEBWIN.x + .3, WEBWIN.y + .1, WEBWIN.z + .05) };
  if (who === 'orbs') return spotOf('port');
  if (who === 'evan' || who === 'camera') return spotOf('dodo');   // Evan 的指令（旧事件里 who = evan）：落在 Dodo 那儿
  const H = HOLO_AT[who === 'orbs' ? 'eva' : who]; if (!H) return null;
  const [x, y, z, w, h] = H; return { hover: V(x + w * .18, y + h / 2 + .78, z + .95), src: V(x, y, z + .05) };
}
ORBS = createOrbs(scene, { night: TONE.dark, spot: spotOf });   // 用哪只手（0 左 1 右）：Mr. Grey 右手拿放大镜、Hilly 右手拿手机
const NAME = { grey: 'Mr. Grey', diandian: 'Dot', dodo: 'Dodo', eva: 'Eva', xiaoshan: 'Hilly', mireya: 'Mireya', cici: 'Cici', camera: 'Evan' };   // camera = 屏幕前的 Evan
// 粒子球的样片时间表（TS.sp 驱动；纯函数，任何一帧都能单独渲染）：[t, x, y, z, 思考 0..1, 粒子流 null | [x, y, z, ±量]]
const sp_ = k => spotOf(k), at_ = (k, dy = 0) => { const h = sp_(k).hover; return [h.x, h.y + dy, h.z]; }, src_ = (k, w) => { const s = sp_(k).src; return [s.x, s.y, s.z, w]; };
const DHUB = V(-.6, 4.35, 2.4), ring = (k, n = 3) => { const a = k / n * Math.PI * 2; return [DHUB.x + Math.cos(a) * 1.05, DHUB.y + .1, DHUB.z + Math.sin(a) * .7]; };
const ORBK = {
  zip: [[0, 1.6, 4.3, 2.4, 0], [.75, ...at_('eva'), 0, src_('eva', -1)], [2.3, ...at_('eva'), 0, src_('eva', -1)], [3.6, ...at_('mireya'), 0], [4.45, ...at_('mireya'), 0, src_('mireya', -1)], [5.6, ...at_('mireya'), .8], [7.4, -3.2, 4.3, 0.2, 0], [9.0, ...ring(0), .3], [9.7, ...ring(0), .3], [11.6, ...ring(0), .3], [12.6, -3.0, 4.6, 3.6, 0], [15, -6.0, 4.1, 1.5, 0]],
  nova: [[0, -6.0, 4.2, 2.0, 0], [1.7, -5.2, 4.1, 1.6, 0], [2.55, ...at_('diandian'), 0, src_('diandian', -1)], [3.2, ...at_('diandian'), .9], [3.9, ...at_('diandian'), .9], [5.8, ...at_('cici', .3), 0], [6.75, ...at_('cici'), 0, src_('cici', -1)], [8.3, ...at_('cici'), 0, src_('cici', -1)], [9.0, ...ring(1), .3], [9.7, ...ring(1), .3], [11.6, ...ring(1), .3], [12.6, 1.4, 4.6, 3.8, 0], [15, 3.0, 4.2, 2.2, 0]],
  sage: [[0, ...at_('port'), 0, src_('port', 1)], [8.2, ...at_('port'), 0, src_('port', 1)], [9.25, ...ring(2), .3], [9.7, ...ring(2), .3], [11.6, ...ring(2), .3], [12.6, 4.0, 4.5, -2.4, 0], [15, ...at_('port'), 0, src_('port', 1)]],
};
const ORB_MERGE = [9.7, 11.6];
const ORB_SAY = [[1.0, 2.3, 'zip', 'ooh Eva · BUILD the title card'], [2.9, 3.9, 'nova', 'hmm! ✗ EP8 mix clipping'], [.3, 8.0, 'sage', 'searching · trending topics'], [4.6, 5.6, 'zip', 'noting: script ✓ locked'], [6.9, 8.2, 'nova', 'on it: Cici · visuals'], [10.0, 11.6, '', 'sharing 3 notes: build · mix · visuals']];
// 工位道具的位置：全息屏左上角外侧（原来蜘蛛挂茧的地方）；参谋角的四格屏挨在一起，光环挂在各自那格正上方
const anchorOf = k => { if (k === 'orbs') return V(WEBWIN.x - WEBWIN.w / 2 - .3, WEBWIN.y + .55, -6.55); const H = HOLO_AT[k]; if (ADVISORS.includes(k)) return V(H[0], H[1] + H[4] / 2 + .3, H[2] + .2); return H ? V(H[0] - H[3] / 2 - .25, H[1] + H[4] / 2 - .1, H[2] + .15) : V(); };
// 粒子球带来的道具（= 工位上的进度条）：halo 进行中 / done 完成环 / bar 出错
const PROPS = [
  { who: 'eva', type: 'halo', t0: .8, t1: 1.4, title: 'EVA', state: 'work', txt: s => `BUILD ${Math.min(99, 45 + Math.floor(Math.max(0, s - 1.4) * 2))}%`, prog: s => Math.min(99, 45 + Math.floor(Math.max(0, s - 1.4) * 2)) / 100, col: '#ffb347' },
  { who: 'diandian', type: 'bar', t0: 2.6, t1: 3.1, at: [HOLO_AT.diandian[0], HOLO_AT.diandian[1] - HOLO_AT.diandian[4] / 2 - .08, HOLO_AT.diandian[2] + .2], w: 2.1, title: 'DOT', state: 'error', txt: () => 'EP8 MIX CLIPPING', col: '#ff4a5a' },
  { who: 'mireya', type: 'done', t0: 4.5, t1: 4.85, title: 'MIREYA', state: 'done', txt: () => 'SCRIPT ✓ LOCKED', col: '#5dffa0' },
  { who: 'cici', type: 'halo', t0: 6.8, t1: 7.5, title: 'CICI', state: 'work', txt: (s, c) => c >= 1 ? 'VISUALS ✓ v1' : `VISUALS ${Math.floor(12 + 88 * c)}%`, prog: (s, c) => c, col: '#ffb347' },
];
for (const p of PROPS) if (!p.at) p.at = anchorOf(p.who).toArray();
const CARD_MOVE = [5.3, 6.6];       // 流水线大屏：卡片从 Script 走到 Visuals
const CICI_COLOR = [8.7, 11.0];      // Cici 的全息屏：线稿 → 彩稿
const RAIN = [2.15, 4.7];            // Mr. Grey 的 "Fix needed" 到了：Dot 头上下雨
const LAMP_ON = 12.85;               // 等你拍板（金色纸飞机飞出屏幕）
// 静帧：各子系统的时刻（让一张图里同时看到巡检、纸飞机、流水线、彩稿、等你拍板）
const STILL = {
  full: { sp: 7.15, pipe: 7.0, cici: 10.0, lamp: 14.6, mail: 5.75, rain: 3.0 },
  dodo: { sp: 9.0, pipe: 7.0, cici: 10.0, lamp: 12.0, mail: 12.72, rain: 0 },
  holo2: { sp: 5.5, pipe: 4.0, cici: 0, lamp: 0, mail: 2.9, rain: 3.0 },
  cocoon: { sp: 1.12, pipe: 3, cici: 0, lamp: 0, mail: 1.4, rain: 0 },
  pipe: { sp: 7.15, pipe: 6.0, cici: 0, lamp: 0, mail: 6.05, rain: 0 },
  plane: { sp: 5.3, pipe: 5.6, cici: 0, lamp: 0, mail: 5.62, rain: 0 },
  cici: { sp: 7.6, pipe: 7, cici: 10.15, lamp: 0, mail: 7.2, rain: 0 },
};
const allAt = v => ({ sp: v, pipe: v, cici: v, lamp: v, mail: v, rain: v });
function stillTS() { const b = { ...(STILL[SHOT] || STILL.full) }; if (Q.get('ts')) { const a = Q.get('ts').split(',').map(Number);['sp', 'pipe', 'cici', 'lamp', 'mail', 'rain'].forEach((k, i) => { if (Number.isFinite(a[i])) b[k] = a[i]; }); } return b; }

// ---------- 小工具 ----------
const pulse = (t, list, d = .25) => { let v = 0; for (const x of list) { const u = (t - x) / d; if (u >= 0 && u < 1) v = Math.max(v, Math.sin(u * Math.PI)); } return v; };
const pop_ = (t, t0, d = .3) => Math.max(.001, back(seg(t, t0, t0 + d), 1.8));
function toScreen(p) { const v = p.clone().project(cam); return [(v.x + 1) / 2 * UW, (1 - v.y) / 2 * UH, v.z]; }   // 返回设计像素
const st = k => ST[k] || { x: 0, z: 0, ry: 0 };
function handW(k, side) {
  if (k === 'orbs') return (ORBS.O.find(o => o.job?.kind === 'research') || ORBS.O[2]).pos.clone();   // 调研岗 = 粒子球：纸飞机从球里飞出 / 飞进球里
  if (k === 'camera') return camFront(1.25);   // 屏幕前的 Evan
  const c = C(k); c.root.updateMatrixWorld(true);
  if (k === 'eva') return c.arms[side].localToWorld(V(0, -.66, .3));
  const sx = side ? 1 : -1; return c.arms[side].localToWorld(V(sx * ((c.o.armW ?? .46) * .9 + .1), .05, .32));
}
// 邮件让手臂动起来：发件人举手 → 后摆 → 甩出；收件人抬手接住、停一下、放下
function mailArm(k, tm) {
  let a = null;
  for (const m of MAILS) {
    if (m.from === k && tm >= m.fold && tm < m.throw + .35) a = tm < m.throw - .22 ? lerp(.15, -.75, eo(seg(tm, m.fold, m.fold + .2))) : tm < m.throw ? lerp(-.75, -2.5, eio(seg(tm, m.throw - .22, m.throw))) : lerp(-2.5, -.25, eo(seg(tm, m.throw, m.throw + .3)));
    if (m.to === k && tm >= m.catch - .45 && tm < m.catch + 1.0) a = tm < m.catch ? lerp(.15, -1.65, eo(seg(tm, m.catch - .45, m.catch))) : tm < m.catch + .6 ? -1.65 : lerp(-1.65, .15, eio(seg(tm, m.catch + .6, m.catch + 1.0)));
  }
  return a;
}
const armKey = k => (SIDE[k] ?? 1) ? 'armR' : 'armL';
function applyMail(k, P, tm) { const a = mailArm(k, tm); if (a !== null) { P[armKey(k)] = a; if (k !== 'eva') P.eyes = P.eyes === 'sleep' ? 'normal' : P.eyes; } return P; }
const flyU = s => s * .55 + eo(s) * .45;   // 掷出时快、后段滑翔
const ciciMix = tc => eio(seg(tc, CICI_COLOR[0], CICI_COLOR[1]));

// ==========================================================
// 走位 + 敲键盘 + 客厅里干嘛：所有角色都经 poseK() 摆姿势
// PLACE[k] = { place（crowd.placeAt 的结果）, dir, wakeU（惊醒进度，-1 = 没在惊醒）, work（在工位干活 → 敲键盘）, I（力度） }
// ==========================================================
function deskTypePose(k, P, pl, t) {
  const S = TSTYLE[k] || {}, I = pl.I ?? 1;
  const pause = !S.robot && !S.beat && !S.enter && hash(Math.floor(t / 7) * 3.1 + k.length) > .45 && (t % 7) > 5.7;   // 偶尔停一下抬头看屏幕
  const chin = !!S.chin && (t % 6.5) > 4.5;                                                                           // Mireya：敲一会儿托腮想
  if (k !== 'eva') { P.look = pause ? [Math.sin(t) * .3, -.95] : chin ? [-.6, -.75] : [Math.sin(t * 1.7) * .25, .6]; P.tilt = (P.tilt || 0) + (pause ? -.05 : .05 * I); }
  P.lean = (P.lean || 0) + (pause ? 0 : Math.sin(t * (S.rate || 4) * .5) * .025 * I);
  if (k === 'bully') P.eyes = 'droop';
  if (k === 'eva') P.eyes = 'code';
  if (k === 'grey') P.eyes = 'squint';
  return { pause, chin };
}
function activityPose(k, P, t, pl) {
  const a = LACT[k], ph = t + k.length * 1.7;
  P.lean = 0; P.tilt = 0; P.sq = 1; P.armL = .15; P.armR = .15; P.lift = 0;
  if (a === 'tea') { const sip = (ph % 4.5) > 3.4; P.armR = sip ? -1.45 : -.45; P.eyes = sip ? 'happy' : 'normal'; P.look = [.4, .2]; }
  else if (a === 'book') { P.armL = P.armR = -.5; P.look = [Math.sin(ph * .4) * .3, .85]; P.eyes = 'normal'; }
  else if (a === 'phone') { P.armR = -.6 - Math.abs(Math.sin(ph * 3)) * .2; P.eyes = 'happy'; P.look = [.5, .3]; }
  else if (a === 'bob') { const b = ((t / .46875) % 1), hit = Math.exp(-b * 7); P.tilt = hit * .12; P.sq = 1 - hit * .06; P.eyes = 'happy'; P.armL = .3 + hit * .3; P.armR = .3 + hit * .3; }
  else if (a === 'nap') { P.eyes = 'sleep'; P.lean = Math.sin(ph * .8) * .03 + .05; P.tilt = -.05; P.armL = P.armR = .45; }
  else if (a === 'draw') { P.armL = -.7 + Math.sin(t * 9) * .45; P.look = [.2, .9]; P.eyes = (ph % 5) < .4 ? 'happy' : 'normal'; }
  else if (a === 'charge') { P.eyes = 'charge'; P.armL = P.armR = .1; }
  else if (a === 'paper') { P.armL = -1.0; P.armR = -.9; P.eyes = 'squint'; P.look = [Math.sin(ph * .5) * .4, .3]; }
  if (dozeNow && a !== 'nap') { P.eyes = 'sleep'; P.armL = P.armR = .4; P.look = [0, -.4]; P.lean = Math.sin(ph * 1.3) * .03; }
}
function loungePose(k, P, pl, t) {
  const p = pl.place, o = C(k).o;
  P.x = p.x; P.z = p.z; P.ry = p.ry;
  P.y = p.sit && o ? p.y - o.L * SC : p.y; P.flat = !!p.sit;
  if (p.moving) {
    const ph = t * (pl.dir < 0 ? 14 : 10);
    Object.assign(P, { run: k === 'eva' ? 0 : pl.dir < 0 ? 1.3 : .9, lift: p.hop ? 0 : Math.abs(Math.sin(ph)) * .06, armL: .2 + Math.sin(ph) * .55, armR: .2 - Math.sin(ph) * .55, tilt: pl.dir < 0 ? .14 : .05, lean: 0, sq: 1, eyes: pl.dir < 0 ? 'wide' : 'normal', look: [0, 0] });
    if (p.hop) { P.armL = P.armR = -1.1; P.eyes = pl.dir < 0 ? 'wide' : 'happy'; }
    if (k === 'eva') { P.lean = 0; P.eyes = pl.dir < 0 ? 'code' : 'normal'; }
  } else if (p.atSeat) activityPose(k, P, t, pl);
  if (pl.wakeU >= 0) { const u = pl.wakeU; P.lift = (P.lift || 0) + Math.sin(Math.min(1, u * 1.5) * Math.PI) * .55; P.eyes = 'wide'; P.armL = P.armR = -1.35; P.sq = 1 + Math.sin(u * Math.PI * 3) * .06; }
}
function poseK(k, P, tm) {
  const K = C(k), pl = PLACE[k], t = P.t; let typing = null;
  for (const a of K.arms) a.visible = true;
  if (pl && !pl.place.atDesk) loungePose(k, P, pl, t);
  else if (pl && pl.work) typing = deskTypePose(k, P, pl, t);
  applyMail(k, P, tm);
  if (LIVE && BUSY.stretch?.[k] && t < BUSY.stretch[k] && t > BUSY.stretch[k] - 1.2 && (!pl || pl.place.atDesk)) { const u = 1 - (BUSY.stretch[k] - t) / 1.2, up = Math.sin(Math.min(1, u * 1.4) * Math.PI); P.armL = P.armR = -.2 - 2.2 * up; P.eyes = k === 'eva' ? P.eyes : 'happy'; P.lean = -.05 * up; P.lift = (P.lift || 0) + .05 * up; }   // 收工前伸个懒腰
  const FL = SM.cur.mod.float; if (FL) { const ph = k.length * 1.37 + (k.charCodeAt(0) || 0) * .21; P.y = (P.y || 0) + FL.amp * (1 + Math.sin(t * FL.freq + ph)); P.tilt = (P.tilt || 0) + FL.tilt * Math.sin(t * FL.freq * .7 + ph); }   // 场景的失重漂浮
  if (k === 'eva') poseEva(K, P); else pose(K, P);
  if (typing && mailArm(k, tm) === null) {
    K.root.updateMatrixWorld(true);
    // live（打字机模式）：屏幕上有东西可打（真实记录 / 正在打的那一行 / 身上有真活时的状态行）就一直敲；没有了停手看屏幕
    const idle = LIVE && k !== 'bully' && !TYPIST.busy(k);
    const r = typeKeys(DESK, K, k, { t, dt: typeT, I: pl.I ?? 1, on: true, pause: typing.pause || idle, chin: typing.chin, col: LIMBC[k] });
    r.hands.forEach((u, h) => { if (u) K.arms[h].visible = false; }); TYPIST.press(k, r.presses, LIVE); pl.hit = r.hit; pl.paused = typing.pause || idle; if (r.presses.length) TAP[k] = t;   // 每一下按下 = 同一帧屏幕打出几个字 + 一声键帽声
  }
}
// 道具：书、茶杯、报纸、画纸只在客厅坐着时出现
function loungeProps() {
  const at = k => PLACE[k] && PLACE[k].place.atSeat && !PLACE[k].place.moving;
  LPROPS.book.visible = at('mireya') && !dozeNow; LPROPS.mug.visible = at('dodo'); LPROPS.paper.visible = at('grey') && !dozeNow;
  LPROPS.sketch.visible = at('cici'); if (LPROPS.sketch.visible) { const r = ROUTE.cici.seat; LPROPS.sketch.position.set(r[0] + .15, .02, r[1] + .62); }
  if (DY.evaPad) { const ch = at('eva'); DY.evaPad.material.opacity = ch ? .55 + .45 * Math.sin(frameT * 4) : .35; }
}
let frameT = 0, prevRT = -1;
// 样片 / 静帧：按时间表算每个人在哪（SIZE、Hilly 在客厅；Eva 开场在客厅充电，2.35 秒被 Dodo 的纸飞机砸醒跑回工位）
function demoPlaces(tm, t) {
  for (const k of MOVERS) { const d = demoState(k, tm); PLACE[k] = { place: placeAt(k, d.s, d.dir, t), dir: d.dir, wakeU: d.wakeU, work: d.s <= 0 && d.dir === 0, I: hash(k.length * 2.3 + Math.floor(t / 5)) > .6 ? 1.5 : 1 }; }
  PLACE.bully = { place: { atDesk: true }, work: false, I: 1 };
}

// ==========================================================
// 角色姿态（只依赖时间，所以可以随便跳到任何一帧）
// ==========================================================
function posePeople(TS, t) {
  const tm = TS.mail; demoPlaces(tm, t); beginFrame(DESK, t);
  // Dodo：盯着派活图敲键盘
  { const s = st('dodo'); poseK('dodo', { t, x: s.x, z: s.z, ry: s.ry, s: SC, eyes: tm > 12.3 && tm < 14.4 ? 'happy' : 'normal', look: [Math.sin(t * .7) * .5, .3], armL: .15 + Math.max(0, Math.sin(t * 12)) * .22, armR: .15 + Math.max(0, -Math.sin(t * 12)) * .22 }, tm); }
  // Mireya：写剧本，时不时伸手去够分镜板
  { const s = st('mireya'), k = (t % 3.2) / 3.2, reach = k > .6 ? Math.sin((k - .6) / .4 * Math.PI) : 0;
    poseK('mireya', { t, x: s.x, z: s.z, ry: s.ry, s: SC, eyes: tm > 4.5 && tm < 5.6 ? 'happy' : 'normal', look: reach > .2 ? [-1, -.4] : [.4, .2], armL: .15 - reach * 1.1, armR: .15 + Math.max(0, Math.sin(t * 10)) * .2, lean: reach * .02 }, tm); }
  // Cici：蜡笔飞快地涂
  { const s = st('cici'), sw = Math.sin(t * 9), col = ciciMix(TS.cici);
    poseK('cici', { t, x: s.x, z: s.z, ry: s.ry, s: SC, eyes: (tm > 6.3 && tm < 7.2) || (col > .98 && TS.cici < 12) ? 'star' : (t % 4) < .25 ? 'happy' : 'normal', look: [-.6, .4], armL: -.7 + sw * .45, armR: .2, lift: Math.abs(Math.sin(t * 4.5)) * .05, lean: sw * .03 }, tm); }
  // Dot：打拍子；被下雨时垮脸
  { const s = st('diandian'), K = C('diandian'), bt = .46875, ph = (t / bt) % 1, hit = Math.exp(-ph * 7), wet = TS.rain >= RAIN[0] && TS.rain < RAIN[1];
    poseK('diandian', { t, x: s.x, z: s.z, ry: s.ry, s: SC, eyes: wet ? 'sad' : 'happy', sq: 1 - hit * (wet ? .03 : .1), tilt: hit * (wet ? .04 : .14), lift: hit * .04, armL: .2 + Math.max(0, Math.sin(t * 7)) * .35, armR: .2 + Math.max(0, Math.sin(t * 7 + 2)) * .35 }, tm);
    K.acc.cap.rotation.z = Math.sin(t / bt * Math.PI) * .05; }
  // Eva：悬浮敲代码
  { const s = st('eva'), P = { t, x: s.x, z: s.z, ry: s.ry, s: SC, eyes: 'code', armL: -.5 + Math.sin(t * 13) * .25, armR: -.5 + Math.sin(t * 13 + 1.6) * .25 }; poseK('eva', P, tm); }
  // Mr. Grey：拿放大镜看
  { const s = st('grey'), a = t * 1.6; poseK('grey', { t, x: s.x, z: s.z, ry: s.ry, s: SC, eyes: tm < 1.0 ? 'angry' : 'squint', look: [Math.cos(a) * .4, .4], armR: -.6 + Math.sin(a) * .25, armL: .15, lean: Math.sin(a) * .03 }, tm); }
  // SIZE：盯着天平
  { const s = st('size'), tilt = Math.sin(t * .9) * .16 + Math.sin(t * 2.3) * .04;
    poseK('size', { t, x: s.x, z: s.z, ry: s.ry, s: SC, look: [-.8 + tilt * 2, .2], eyes: 'normal', armL: -.3 + Math.sin(t * 6) * .25, armR: .15 }, tm);
    DY.balance.beam.rotation.z = tilt; DY.balance.pans.forEach(p => p.rotation.z = -tilt); DY.needle.rotation.z = lerp(1.2, -1.2, .38 + Math.sin(t * .9) * .08); }
  // Bully：懒人沙发上打呼
  { const s = st('bully'), K = C('bully'), br = Math.sin(t * 1.7); poseK('bully', { t, x: s.x, y: .5, z: s.z, ry: s.ry, s: SC, eyes: 'sleep', sq: 1 + br * .045, armL: .5, armR: .5, lean: br * .015 }, tm); K.acc.cap.rotation.z = br * .05; }
  // Hilly：坐在发布台上戳手机
  { const s = st('xiaoshan'); poseK('xiaoshan', { t, x: s.x, y: .5, z: s.z, ry: s.ry, s: SC, eyes: 'happy', look: [.5, -.3], armR: -.5 - Math.abs(Math.sin(t * 3)) * .3, armL: .2, lift: Math.abs(Math.sin(t * 5)) * .03 }, tm); }
  // 参谋席：GPT 在出方案（样片里滚的是示意文字），其余待命
  for (const k of ADVISORS) { const s = st(k); PLACE[k] = { place: { atDesk: true }, work: k === 'gpt', I: 1 }; poseK(k, { t, x: s.x, y: s.y || 0, z: s.z, ry: s.ry, s: SC, flat: true, eyes: k === 'gpt' ? 'normal' : (t + k.length) % 5 < .2 ? 'happy' : 'normal', look: [Math.sin(t * .5 + k.length) * .5, .3], armL: .15, armR: .15 }, tm); }
  C('grok').ghost?.(true);
  // 三个粒子球
  ORBS.demo(TS.sp, ORBK); ORBS.demoMerge(TS.sp, ORB_MERGE[0], ORB_MERGE[1], DHUB);
  loungeProps(); endFrame(DESK);
}

// 预先算好每封邮件的起点（掷出那一刻的手）和终点（接住那一刻的手），飞行路线从此固定
for (const m of MAILS) {
  posePeople(allAt(m.throw), m.throw); m.a = handW(m.from, SIDE[m.from] ?? 1);
  if (m.to === 'camera') continue;   // 飞向镜头的：航线每帧按当前镜头算（liveCurve）
  posePeople(allAt(m.catch), m.catch); m.b = handW(m.to, SIDE[m.to] ?? 1);
  m.curve = flightPath(m.a, m.b, { peak: m.peak, via: m.via || [], side: m.side || 0 });
}

// ---------- 邮件弹窗（每封一张小 canvas，开场画一次）----------
onScreenTheme(() => { try { for (const T of TOASTS) { const cv = T.ms.material.uniforms.map.value.image, H = HL.list[T.m.to]; cv.getContext('2d').clearRect(0, 0, cv.width, cv.height); drawToast(cv.getContext('2d'), cv.width, cv.height, T.m.subj, NAME[T.m.from], T.m.gold ? '#ffd24a' : H.tint, !!T.m.gold); T.ms.material.uniforms.map.value.needsUpdate = true; } } catch { } });   // 样片里预先画好的邮件弹窗跟着换字体
const TOASTS = MAILS.filter(m => HL.list[m.to]).map(m => {
  const H = HL.list[m.to], gold = !!m.gold, w = gold ? 2.9 : Math.min(2.2, Math.max(1.5, H.w * .95)), h = gold ? .62 : .34;
  const cv = document.createElement('canvas'); cv.width = 640; cv.height = Math.round(640 * h / w);
  drawToast(cv.getContext('2d'), cv.width, cv.height, m.subj, NAME[m.from], gold ? '#ffd24a' : H.tint, gold);
  const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4;
  const ms = new THREE.Mesh(new THREE.PlaneGeometry(w, h), holoMaterial(holoAdditive(), { map: tx, tint: gold ? '#ffd24a' : H.tint, aspect: w / h, frame: 0, depth: .0, seed: Math.random() }));
  ms.renderOrder = 8; H.g.add(ms); ms.position.set(gold ? .3 : 0, H.h / 2 + h / 2 + .1, .05); ms.visible = false;
  return { m, ms, y: ms.position.y };
});

// ---------- 粒子球带来的道具：光环（进行中）/ 完成环（交活）/ 红条（出错）----------
const GLOWMS = new Set(); onTone(() => { for (const m of GLOWMS) m.blending = glowBlend(); });
const glowM = c => { const m = basic(c, { transparent: true, blending: glowBlend(), depthWrite: false }); GLOWMS.add(m); return m; };
const checkTex = textTex(128, 128, (c, w, h) => { c.strokeStyle = '#ffffff'; c.lineWidth = 16; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath(); c.moveTo(34, 66); c.lineTo(56, 88); c.lineTo(96, 40); c.stroke(); });
function makeHalo(done) {   // 两圈细环（朝镜头微倾）+ 一段转着的弧 + 中心的小光点 / ✓
  const g = new THREE.Group(), col = done ? '#5dffa0' : '#ffb347';
  const r1 = new THREE.Mesh(new THREE.TorusGeometry(.24, .016, 6, 40), glowM(col)); g.add(r1);
  const r2 = new THREE.Mesh(new THREE.TorusGeometry(.17, .01, 6, 32), glowM(col)); r2.material.opacity = .55; g.add(r2);
  const arc = new THREE.Mesh(new THREE.TorusGeometry(.3, .022, 6, 24, Math.PI * .6), glowM(done ? '#c8ffe0' : '#ffe2a0')); g.add(arc);
  const core = new THREE.Mesh(done ? new THREE.PlaneGeometry(.22, .22) : new THREE.CircleGeometry(.06, 16), glowM(done ? '#7affb8' : '#ffd08a')); if (done) core.material.map = checkTex; g.add(core);
  scene.add(g); return { g, r1, r2, arc, core };
}
function makeBar(w) { const g = new THREE.Group(); const b = new THREE.Mesh(new THREE.BoxGeometry(w, .085, .05), glowM('#ff3048')); g.add(b); const b2 = new THREE.Mesh(new THREE.BoxGeometry(w, .03, .055), basic('#ffd0d4')); g.add(b2); scene.add(g); return { g, b }; }
function poseHalo(o, x, y, z, t, u, done) {   // u：出现进度 0..1（粒子球放下的那一下弹出来）
  const s = Math.max(.02, done ? back(Math.min(1, u * 1.2), 1.8) : eo(u));
  o.g.position.set(x, y + Math.sin(t * 1.6 + x) * .03, z); o.g.scale.setScalar(s); o.g.rotation.set(-.35, 0, 0);
  o.r1.rotation.z = t * .6; o.r2.rotation.z = -t * .9; o.arc.rotation.z = t * (done ? 1.2 : 2.6); o.core.material.opacity = done ? 1 : .6 + .4 * Math.sin(t * 5);
}
const PROPM = PROPS.map(p => ({ p, o: p.type === 'halo' ? makeHalo(false) : p.type === 'done' ? makeHalo(true) : makeBar(p.w) }));
function updateProps(TS, t) {
  for (const { p, o } of PROPM) {
    const u = seg(TS.sp, p.t0, p.t1), on = TS.sp >= p.t0; o.g.visible = on; if (!on) continue;
    const [x, y, z] = p.at;
    if (p.type === 'halo' || p.type === 'done') poseHalo(o, x, y, z, t, u, p.type === 'done');
    else { o.g.position.set(x + p.w / 2 * (1 - eo(u)), y, z); o.g.scale.x = Math.max(.01, eo(u)); o.b.material.opacity = .75 + .25 * Math.sin(t * 9); }
  }
}

// ---------- 流水线大屏 ----------
const SF = SCREEN.font, SP = SCREEN.pipe;   // 流水线 / 任务板 / 标题条跟屏幕主题走
onScreenTheme(() => { try { pipeKey = null; livePipeKey = ''; for (const k in CAP) CAP[k].txt = ''; } catch { } });
const STAGES = [['RESEARCH', 'Orbs', '#6aa0ff'], ['SCRIPT', 'Mireya', '#8fc3e6'], ['VISUALS', 'Cici', '#ff7ab8'], ['MUSIC', 'Dot', '#5dffa0'], ['QA', 'Mr. Grey', '#b48cff'], ['PUBLISH', 'Hilly', '#ffd24a']];
const PW = 1600, PH = 480, BX = i => 60 + i * 257, BW = 220;
const pipeCv = document.createElement('canvas'); pipeCv.width = PW; pipeCv.height = PH; const pc = pipeCv.getContext('2d');
const pipeTex = new THREE.CanvasTexture(pipeCv); pipeTex.colorSpace = THREE.SRGBColorSpace; pipeTex.anisotropy = 8;
const pipeM = basic('#ffffff', { map: pipeTex }); onTone(T => pipeM.color.set(T.dark ? '#a8b0e0' : '#ffffff'));   // 夜里压一点，让全息屏跳出来
const pipeMesh = new THREE.Mesh(new THREE.PlaneGeometry(PIPE.w, PIPE.h), pipeM); pipeMesh.position.set(PIPE.x, PIPE.y, PIPE.z + .01); scene.add(pipeMesh);
const P2W = (px, py) => V(PIPE.x - PIPE.w / 2 + px / PW * PIPE.w, PIPE.y + PIPE.h / 2 - py / PH * PIPE.h, PIPE.z + .03);
function drawPipe(cur, moving, pct) {
  const c = pc; c.clearRect(0, 0, PW, PH);
  const g = c.createLinearGradient(0, 0, 0, PH); g.addColorStop(0, SP.bg[0]); g.addColorStop(1, SP.bg[1]); c.fillStyle = g; c.fillRect(0, 0, PW, PH);
  c.strokeStyle = SP.grid; c.lineWidth = 1; for (let x = 0; x < PW; x += 40) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, PH); c.stroke(); } for (let y = 0; y < PH; y += 40) { c.beginPath(); c.moveTo(0, y); c.lineTo(PW, y); c.stroke(); }
  c.textBaseline = 'middle'; c.font = `700 58px ${SF.cond}`; c.fillStyle = SP.title; c.fillText('PIPELINE · EP9 "A DAY OF AI STAFF"', 60, 62);
  c.font = `600 26px ${SF.mono}`; c.fillStyle = '#ffd24a'; c.textAlign = 'right'; c.fillText(moving ? 'HANDING OFF ▶' : `NOW: ${STAGES[cur][0]} · ${STAGES[cur][1].toUpperCase()}`, PW - 60, 62); c.textAlign = 'left';
  c.strokeStyle = SP.rail; c.lineWidth = 6; c.beginPath(); c.moveTo(BX(0) + BW / 2, 418); c.lineTo(BX(5) + BW / 2, 418); c.stroke();
  STAGES.forEach(([n, who, col], i) => {
    const x = BX(i), y = 112, done = i < cur || (moving && i === cur), now = i === cur && !moving;
    c.fillStyle = now ? '#ffd24a' : done ? 'rgba(60,200,140,.28)' : SP.box; c.beginPath(); c.roundRect(x, y, BW, 236, 22); c.fill();
    c.strokeStyle = now ? '#fff3b0' : done ? '#5dffa0' : col; c.lineWidth = now ? 6 : 3; c.stroke();
    c.fillStyle = col; c.beginPath(); c.arc(x + 40, y + 46, 18, 0, Math.PI * 2); c.fill();
    if (done) { c.strokeStyle = '#5dffa0'; c.lineWidth = 9; c.lineCap = 'round'; c.beginPath(); c.moveTo(x + BW - 66, y + 44); c.lineTo(x + BW - 50, y + 60); c.lineTo(x + BW - 24, y + 30); c.stroke(); }
    c.textAlign = 'center'; c.font = `700 50px ${SF.cond}`; c.fillStyle = now ? '#1b1422' : '#ffffff'; c.fillText(n, x + BW / 2, y + 120);
    c.font = `600 28px ${SF.sans}`; c.fillStyle = now ? '#3a2a10' : 'rgba(220,230,255,.85)'; c.fillText(who, x + BW / 2, y + 166);
    if (now) { c.fillStyle = 'rgba(27,20,34,.25)'; c.fillRect(x + 22, y + 196, BW - 44, 16); c.fillStyle = '#1b1422'; c.fillRect(x + 22, y + 196, (BW - 44) * pct, 16); }
    c.textAlign = 'left';
    c.fillStyle = done ? '#5dffa0' : now ? '#ffd24a' : '#3d6bff'; c.beginPath(); c.arc(x + BW / 2, 418, 12, 0, Math.PI * 2); c.fill();
    if (i < 5) { c.fillStyle = '#7af0ff'; c.beginPath(); c.moveTo(x + BW + 8, y + 108); c.lineTo(x + BW + 30, y + 118); c.lineTo(x + BW + 8, y + 128); c.fill(); }
  });
  pipeTex.needsUpdate = true;
}
// 卡片（沿流水线下方的轨道走）+ 跟着卡片走的高亮框
const cardTex = textTex(360, 128, (c, w, h) => { c.fillStyle = '#fff4d8'; c.beginPath(); c.roundRect(0, 0, w, h, 18); c.fill(); c.fillStyle = '#d97757'; c.beginPath(); c.roundRect(0, 0, 30, h, [18, 0, 0, 18]); c.fill(); c.fillStyle = '#1b1422'; c.font = `700 52px ${FONT.cond}`; c.textBaseline = 'middle'; c.fillText('EP9 · TASK', 48, 46); c.font = `600 30px ${FONT.mono}`; c.fillStyle = '#7a5a40'; c.fillText('one agent', 48, 96); });
const card = new THREE.Mesh(new THREE.PlaneGeometry(1.1, .39), basic('#ffffff', { map: cardTex, transparent: true })); card.scale.setScalar(PIPE.w / 9); scene.add(card); onTone(T => card.material.color.set(T.dark ? '#e8e0d0' : '#ffffff'));
const hiTex = textTex(256, 256, (c, w, h) => { c.strokeStyle = '#fff'; c.lineWidth = 14; c.beginPath(); c.roundRect(10, 10, w - 20, h - 20, 30); c.stroke(); });
const hi = new THREE.Mesh(new THREE.PlaneGeometry(BW / PW * PIPE.w * 1.08, 236 / PH * PIPE.h * 1.08), glowM('#ffd24a')); hi.material.map = hiTex; scene.add(hi);
let pipeKey = null;
function updatePipe(TS, t) {
  const tp = TS.pipe, mv = seg(tp, CARD_MOVE[0], CARD_MOVE[1]), moving = tp >= CARD_MOVE[0] && tp < CARD_MOVE[1], cur = tp < CARD_MOVE[0] ? 1 : 2;
  const pct = cur === 1 ? .92 : .12 + .88 * ciciMix(TS.cici);
  const k = `${cur}|${moving}|${Math.floor(pct * 20)}`; if (k !== pipeKey) { pipeKey = k; drawPipe(cur, moving, pct); }
  const e = eio(mv), x = lerp(BX(1), BX(2), e) + BW / 2;
  card.position.copy(P2W(x, 418)).add(V(0, Math.sin(e * Math.PI) * .32, .04)); card.rotation.z = Math.sin(e * Math.PI * 2) * .08;
  hi.position.copy(P2W(lerp(BX(1), BX(2), e) + BW / 2, 112 + 118)); hi.material.opacity = (moving ? .55 : .35 + .25 * Math.sin(t * 4)) ;
}

// ---------- 2D 叠加：名牌、道具标签、纸飞机标签、符号 ----------
// 小符号（zzz、音符、火花、惊醒的 !、汗滴）的颜色跟场景的标签主题走（tags.sym）；没给就是原来的霓虹配色
const SYM0 = { line: '#1b1422', z: '#c8b8ff', note: '#ffe45a', spark: '#ffd84a', bang: '#ffd24a', sweat: '#7ac8ff', fam: null };
const SY = () => OV.theme.sym ? { ...SYM0, ...OV.theme.sym } : SYM0;
function mark(kind, p, s = 1) {
  const [x, y] = Array.isArray(p) ? p : toScreen(p), Y = SY();
  ui.save(); ui.translate(x, y); ui.scale(s, s); ui.lineWidth = 6; ui.strokeStyle = Y.line; ui.lineJoin = 'round'; ui.lineCap = 'round';
  if (kind === 'note') { ui.fillStyle = Y.note; ui.beginPath(); ui.ellipse(0, 0, 14, 10, -.3, 0, 7); ui.fill(); ui.stroke(); ui.beginPath(); ui.moveTo(12, -2); ui.lineTo(12, -42); ui.lineTo(30, -34); ui.stroke(); }
  else if (kind === 'z') { ui.font = `700 46px ${Y.fam || FONT.round}`; ui.textAlign = 'center'; ui.textBaseline = 'middle'; ui.lineWidth = 8; ui.strokeText('Z', 0, 0); ui.fillStyle = Y.z; ui.fillText('Z', 0, 0); }
  else if (kind === 'sparkle') { ui.fillStyle = Y.spark; ui.beginPath(); for (let k = 0; k < 8; k++) { const r = k % 2 ? 7 : 20, a = k / 8 * 6.283; ui.lineTo(Math.cos(a) * r, Math.sin(a) * r); } ui.closePath(); ui.fill(); ui.lineWidth = 4; ui.stroke(); }
  ui.restore();
}
function poof(p, u, s = 1) { const [x, y] = toScreen(p); ui.save(); ui.globalAlpha = 1 - u; for (let k = 0; k < 6; k++) { const a = k / 6 * 6.283 + .3; mark('sparkle', [x + Math.cos(a) * 34 * u * s, y + Math.sin(a) * 34 * u * s], (.35 + .3 * (1 - u)) * s); } ui.restore(); }
function zzz(p, t, s = 1) { s *= SYMK; for (let i = 0; i < 3; i++) { const u = (t * .45 + i / 3) % 1; const [x, y] = toScreen(p); ui.globalAlpha = Math.min(1, (1 - u) * 2.2) * Math.min(1, u * 6); mark('z', [x + u * 50 * s + i * 4, y - u * 90 * s], (.45 + u * .55) * s); } ui.globalAlpha = 1; }
function notes(p, t, s = 1) { s *= SYMK; for (let i = 0; i < 3; i++) { const u = (t * .7 + i / 3) % 1; const [x, y] = toScreen(p); ui.globalAlpha = Math.min(1, (1 - u) * 2.5); mark('note', [x + Math.sin(u * 6 + i) * 22 * s + (i - 1) * 26 * s, y - u * 110 * s], .75 * s); } ui.globalAlpha = 1; }

// 惊醒的 "!"、使劲敲时的汗滴 / 火花、客厅聊天的小对话泡、茶杯的热气
function bang(p, u) { const [x, y, z] = toScreen(p); if (z > 1) return; const s = .8 + .5 * Math.sin(Math.min(1, u * 2) * Math.PI); ui.save(); ui.translate(x, y - 30 - u * 18); ui.scale(s, s); ui.font = `700 54px ${FONT.round}`; ui.textAlign = 'center'; ui.textBaseline = 'middle'; ui.lineWidth = 9; ui.strokeStyle = SY().line; ui.strokeText('!', 0, 0); ui.fillStyle = SY().bang; ui.fillText('!', 0, 0); ui.restore(); }
function effort(p, t, k) {
  const [x, y, z] = toScreen(p); if (z > 1) return;
  for (let i = 0; i < 2; i++) {   // 汗滴：从头顶两侧甩出去
    const u = ((t * 1.3 + i * .5) % 1), sx = i ? 1 : -1, dx = x + sx * (26 + u * 34), dy = y - 10 - Math.sin(u * Math.PI) * 30 + u * 24;
    ui.save(); ui.globalAlpha = Math.min(1, (1 - u) * 2.5); ui.translate(dx, dy); ui.rotate(sx * (.4 + u)); ui.fillStyle = SY().sweat; ui.strokeStyle = SY().line; ui.lineWidth = 3;
    ui.beginPath(); ui.moveTo(0, -11); ui.quadraticCurveTo(8, 2, 0, 8); ui.quadraticCurveTo(-8, 2, 0, -11); ui.fill(); ui.stroke(); ui.restore();
  }
  if (hash(Math.floor(t * 6) + k.length) > .55) { const a = hash(Math.floor(t * 6) * 1.7) * 6.28; mark('sparkle', [x + Math.cos(a) * 34, y - 34 + Math.sin(a) * 14], .5); }
}
function bubble(p, text, a, who) { if (a > 0) OV.add({ who: 'chat:' + who, prio: P2, rot: 'tr', rank: 1, kind: 'chat', state: 'chat', text, p, a, size: 15 }); }   // 客厅聊天泡（P2）
function taps(p, u) { const [x, y, z] = toScreen(p); if (z > 1) return; ui.save(); ui.globalAlpha = 1 - u; ui.strokeStyle = TONE.dark ? '#ffffff' : '#ff8a00'; ui.lineWidth = 2.5; ui.lineCap = 'round'; for (let i = -1; i <= 1; i++) { const a = -Math.PI / 2 + i * .55, r0 = 9 + u * 6, r1 = 18 + u * 10; ui.beginPath(); ui.moveTo(x + Math.cos(a) * r0, y - 6 + Math.sin(a) * r0); ui.lineTo(x + Math.cos(a) * r1, y - 6 + Math.sin(a) * r1); ui.stroke(); } ui.restore(); }
function steam(p, t) { const [x, y, z] = toScreen(p); if (z > 1) return; ui.save(); ui.strokeStyle = TONE.dark ? 'rgba(255,240,220,.7)' : 'rgba(120,100,90,.6)'; ui.lineWidth = 3; ui.lineCap = 'round'; for (let i = 0; i < 2; i++) { const u = (t * .6 + i * .5) % 1; ui.globalAlpha = (1 - u) * .9; ui.beginPath(); for (let k = 0; k <= 8; k++) { const yy = y - u * 30 - k * 4, xx = x + i * 10 - 5 + Math.sin(k * .9 + t * 3 + i) * 4; k ? ui.lineTo(xx, yy) : ui.moveTo(xx, yy); } ui.stroke(); } ui.restore(); }
function crowdOverlay(t, headP) {
  for (const k of [...MOVERS, 'bully']) {
    const pl = PLACE[k]; if (!pl) continue;
    const hp = () => headP(k, k === 'eva' ? -.5 : .05);
    if (pl.wakeU >= 0) bang(hp(), pl.wakeU);
    if (pl.work && pl.place.atDesk && (pl.I ?? 1) > 1.2 && !pl.paused && k !== 'bully') effort(hp(), t + k.length, k);
    if (pl.place.atSeat && !pl.place.moving) {
      const a = LACT[k];
      if (a === 'nap' || (dozeNow && a !== 'charge')) zzz(hp(), t + k.length, .75);
      else if (a === 'bob') notes(hp().add(V(.3, 0, 0)), t, .7);
      else if (a === 'tea' && LPROPS.mug.visible) steam(LPROPS.mug.getWorldPosition(new THREE.Vector3()).add(V(0, .2, 0)), t);
    }
  }
  if (!dozeNow) CHAT_PAIRS.forEach(([a, b], i) => {   // 两人都坐着、都醒着：你一句我一句
    const A = PLACE[a], B = PLACE[b]; if (!A || !B || !A.place.atSeat || !B.place.atSeat || A.place.moving || B.place.moving || LACT[a] === 'nap' || LACT[b] === 'nap') return;
    const T = t + i * 3.1, n = Math.floor(T / 8), ph = T % 8;
    if (ph < 2.4) bubble(headP(a, .1), chatLine(a, n + i), Math.min(1, ph * 5, (2.4 - ph) * 5), a);
    else if (ph > 3.0 && ph < 5.4) bubble(headP(b, .1), chatLine(b, n + i + 1), Math.min(1, (ph - 3) * 5, (5.4 - ph) * 5), b);
  });
}
// 超大屏数据：全员状态行
const CREW_ROWS = [['dodo', 'Dodo', '#ff9a4a'], ['mireya', 'Mireya', '#6aa0ff'], ['cici', 'Cici', '#ff4fa8'], ['diandian', 'Dot', '#5dffa0'], ['eva', 'Eva', '#7af0ff'], ['grey', 'Mr. Grey', '#b48cff'], ['xiaoshan', 'Hilly', '#ffd24a'], ['size', 'SIZE', '#6aa0ff'], ['bully', 'Bully', '#b48cff'], ['orbs', 'Orbs', '#4fe6ff'], ['gpt', 'GPT', '#5dffa0'], ['gemini', 'Gemini', '#8a9cff'], ['qwen', 'Qwen', '#b48cff'], ['grok', 'Grok', '#c8d0e0']];
function crewRows(info) {
  return CREW_ROWS.map(([k, name, col]) => {
    const pl = PLACE[k], I = info(k) || {}; let state, stCol, where = 'desk';
    if (I.err) { state = 'ERROR ✗'; stCol = '#ff5a6a'; }
    else if (k === 'orbs') { state = I.state || (I.run ? 'RESEARCHING' : 'PATROL'); stCol = I.run ? '#ffd24a' : 'rgba(190,205,255,.62)'; where = 'air'; }
    else if (ADVISORS.includes(k)) { state = I.state || (I.run ? 'THINKING ▶' : 'STANDING BY'); stCol = I.stCol || (I.run ? '#ffd24a' : 'rgba(190,205,255,.7)'); where = 'council'; }
    else if (k === 'bully') { state = I.run ? 'RENDERING ▶' : 'ASLEEP z'; stCol = I.run ? '#ffd24a' : '#b48cff'; where = 'lounge'; }
    else if (pl && pl.place.moving) { state = pl.dir < 0 ? 'RUSHING BACK' : 'TO LOUNGE'; stCol = pl.dir < 0 ? '#ff9a4a' : 'rgba(190,205,255,.7)'; where = 'walk'; }
    else if (pl && pl.wakeU >= 0) { state = 'WOKEN UP !'; stCol = '#ff9a4a'; where = 'lounge'; }
    else if (pl && !pl.place.atDesk) { const nap = LACT[k] === 'nap' || dozeNow; state = nap ? 'ASLEEP z' : 'LOUNGE'; stCol = nap ? '#b48cff' : '#5dffa0'; where = 'lounge'; }
    else if (pl && pl.work) { state = 'TYPING ▶'; stCol = '#ffd24a'; }
    else { state = 'AT DESK'; stCol = 'rgba(190,205,255,.7)'; }
    return { name, col, state, stCol, where, task: I.task || '', pct: I.pct || 0 };
  });
}
function demoMegaData(t, TS) {
  const c = ciciMix(TS.cici), pend = TS.lamp >= LAMP_ON ? 1 : 0;
  const DT = { mireya: 'EP9 剧本第 3 场', cici: 'EP9 封面 4:3 + 9:16', diandian: 'EP8 混音削波修复', eva: 'EP9 片头标题卡', grey: 'EP9 发布前质检', orbs: '抖音本周爆款选题', dodo: 'Evan 的指令：EP9 全流程', gpt: 'Council: 封面先出哪版？' };
  const hours = Array.from({ length: 24 }, (_, i) => i < 23 ? 4e6 + hash(i) * 1.6e7 : 0);
  const ai = ADVISORS.map(k => ({ key: k, name: LNAME[k], col: { gpt: '#22d3a6', gemini: '#6f86ff', qwen: '#a45cff', grok: '#c9d1dc' }[k], st: k === 'grok' ? 'NOT HIRED YET' : k === 'gpt' ? 'THINKING ▶' : 'STANDING BY', stCol: k === 'gpt' ? '#ffd24a' : k === 'grok' ? '#ff9a4a' : '#f2f8ff', note: k === 'grok' ? 'needs XAI key · @grokbot (semi-auto)' : '', use: { gpt: '2× · 38.1k', gemini: '1× · 2.4k', qwen: '1× · 0.9k', grok: 'Bot 0×' }[k] }));
  return { online: true, running: 3, pending: pend, call: pend ? 'Cover 4:3 or 9:16 first?' : '', done: 5, clock: '23:41', night: TONE.dark, shift: SM.cur.mod.shift, ai, stock: TEAM.commands?.stock ? stockMega() : null, gene: TEAM.commands?.gene ? geneMega() : null, council: { q: '封面先出竖版还是横版？', r: 2, rounds: 2, live: true, rows: { gpt: { st: 'R2 THINKING', stCol: '#ffd24a', gist: '回应 Gemini：横版先发，竖版留给抖音…' }, gemini: { st: 'R2 ✓', stCol: '#5dffa0', gist: '竖版先出：抖音流量大', to: '→ GPT' }, qwen: { st: 'R2 ✓', stCol: '#5dffa0', gist: '两版同时出，A/B 一天', to: '→ Gemini' }, grok: { st: 'NOT CALLED', stCol: 'rgba(190,205,255,.55)', gist: 'needs XAI key' } }, decision: '', host: '' },
    cur: { who: 'Cici', desc: 'EP9 封面 4:3 + 9:16', stage: 2, pct: Math.round(12 + 80 * c), elapsed: `0${Math.floor(4 + t / 60)}:${String(12 + Math.floor(t) % 48).padStart(2, '0')}`, status: 'running' },
    crew: crewRows(k => ({ run: k === 'orbs' ? TS.sp < 8.2 : !!PLACE[k]?.work, task: PLACE[k]?.work || k === 'orbs' ? DT[k] : '', pct: PLACE[k]?.work ? 30 + (k.length * 13) % 60 : 0, err: k === 'diandian' && TS.rain >= RAIN[0] && TS.rain < RAIN[1] })),
    tok: { usd: 38.4, ratio: .82, by: { input: .01, output: 6.2, write: 12.1, read: 20.1 }, hours: hours.map(v => v / 1e6 * .4), hours_avg7: hours.map((v, i) => i < 23 ? 3 + Math.sin(i * .4) * 1.5 : 0), week: [52, 61, 40, 47, 70, 33, 58].map(usd => ({ usd })), avg7: 51.6 }, cost: '$1.84', log: [{ text: 'Dodo → Eva ✉ Build the EP9 title card', col: '#7af0ff' }, { text: 'Mr. Grey → Dot ✉ Fix needed: EP8 mix clipping', col: '#ff6a7a' }, { text: 'Mireya → Cici ✉ Storyboard ready', col: '#9fd8ff' }, { text: 'Cici ✓ Visuals v1 done', col: '#5dffa0' }, { text: 'Dodo → Evan ★ Awaiting your call', col: '#ffd24a' }] };
}
const TAGCOL = { dodo: '#c4643f', mireya: '#4a7ab0', cici: '#d07a5a', diandian: '#2a8a7e', eva: '#2a8aa8', grey: '#5a6478', xiaoshan: '#8474bc', bully: '#463c80', size: '#2f7fd8', gpt: '#138a72', gemini: '#4a5fd6', qwen: '#7a3fd0', grok: '#5a6270' };
// 参谋席的名牌：全景里只挂短名（四个长名牌挤在一起太乱）；没入职的 Grok 写明缺 key
const ADV_TAG = k => !ADVISORS.includes(k) ? '' : k === 'grok' && C('grok').isGhost ? 'Grok · not hired (needs XAI key)' : { gpt: 'GPT', gemini: 'Gemini', qwen: 'Qwen', grok: 'Grok' }[k];
// ---------- 标签：全部交给 overlay.js 排（分级 / 合并 / 限量轮播 / 按距离 / 避让），外观按场景的 tags 主题 ----------
// 名牌（P2，轮播）：'Cici · Artist' → 标题 Cici + 正文 Artist（霓虹 / 白天照原样拼成一行）
function tag(text, p, col, small = false, who = null) { const i = text.indexOf(' · '); OV.add({ who, prio: P2, rot: 'name', kind: 'name', state: 'name', title: i > 0 ? text.slice(0, i) : text, text: i > 0 ? text.slice(i + 3) : '', col, p, small, size: STORY ? 17 : 15 }); }
// 状态签：who = 归谁（同一个人的签会合并）；prio = P0 / P1 / P2；state 决定配色（主题里的 states）
function chip(o) { OV.add({ kind: 'chip', size: 15, ...o }); }
function ptag(text, p, col, alpha = 1, size = 15) { chip({ prio: P1, state: 'scene', text, p, col, a: alpha, size }); }
// 纸飞机标签：交活卡片（飞向镜头）/ 金色的（等你拍板）= P0；其余派活 / 交活的 = P2 新鲜事（在 P2 名额里排最前，飞完就没了）
function mailTags(labels, size) { for (const [text, p, col, a, m] of labels) { const key = m.card || m.gold; chip({ who: 'mail:' + m.id, prio: key ? P0 : P2, rot: key ? null : 'tr', rank: 3, state: m.gold ? 'gold' : 'mail', text, p, col, a, size }); } }
// 粒子球的想法（P2）：思考时球和签之间冒三个小点；粒子撒开的小火花直接画
function orbOverlay(t, L, B) {
  for (const b of B) { const [x, y, z] = toScreen(b.p); if (z > 1) continue; ui.save(); ui.globalAlpha = 1 - b.u; ui.strokeStyle = b.col; ui.lineWidth = 2; for (let k = 0; k < 8; k++) { const a = k / 8 * 6.283, r0 = 10 + b.u * 26, r1 = r0 + 7; ui.beginPath(); ui.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0); ui.lineTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1); ui.stroke(); } ui.restore(); }
  for (const l of L) OV.add({ who: 'orb:' + (l.name || 'merge'), prio: P2, rot: 'tr', rank: 2, kind: 'thought', state: 'thought', title: (l.name || '').toUpperCase(), text: l.text, col: l.col, p: l.p, a: l.a, think: l.think, size: 13 });
}
// 角色的脸、全息屏主体：标签不许压（overlay 的避让区）
const FACE_LOCAL = {};
function faceLocal(k) {
  if (FACE_LOCAL[k]) return FACE_LOCAL[k];
  const o = CH_[k].C.o; return FACE_LOCAL[k] = k === 'eva' ? [-1.15, .7, 1.15, 3.2, .9] : o ? [-o.W / 2, o.L + o.H * .04, o.W / 2, o.L + o.H * .98, o.D / 2] : [-1, .3, 1, CH_[k].h, .6];
}
const _bv = new THREE.Vector3();
function rectOf(M, pts) { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const [a, b, c_] of pts) { _bv.set(a, b, c_).applyMatrix4(M).project(cam); const x = (_bv.x + 1) / 2 * UW, y = (1 - _bv.y) / 2 * UH; if (_bv.z > 1) return null; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } return [x0, y0, x1, y1]; }
let CAMD = 36, SYMK = 1; const CAMT = new THREE.Vector3();
const BLK = { key: '', n: 0, face: [], holo: [] };
let OVN = +(Q.get('ovn') || 3); window.setOVN = n => { OVN = n; };   // 全景里 P2（名牌 / 想法 / 聊天泡）同时最多几张：实测 3（见 scenes/README.md §4b）；?ovn= 自测用
function ovBegin(t, closeD) {
  const close = CAMD < closeD; SYMK = close ? 1 : .72;   // 全景里 zzz / 音符小一号
  OV.begin({ t, close, focus: CAMT, R: Math.max(4.5, CAMD * .9), N: OVN, k: UIS });
  // 避让区（脸 / 全息屏主体）：镜头没动就沿用上一帧的（屏幕只是轻轻漂，人只是轻轻晃）；脸每 3 帧重算一次
  const ck = cam.matrixWorld.elements.join() + cam.projectionMatrix.elements[0] + UW;
  if (ck !== BLK.key || ++BLK.n % 3 === 0) {
    BLK.face.length = 0; for (const [k] of CAST) { const R_ = CH_[k].C.root; if (!R_.visible) continue; const [x0, y0, x1, y1, z] = faceLocal(k), r = rectOf(R_.matrixWorld, [[x0, y0, z], [x1, y0, z], [x0, y1, z], [x1, y1, z]]); if (r) BLK.face.push(r); }
    if (ck !== BLK.key) { BLK.holo.length = 0; for (const k in HL.list) { const H = HL.list[k]; if (!H.g.visible) continue; const w = H.w * .44, h = H.h * .42, r = rectOf(H.g.matrixWorld, [[-w, -h, 0], [w, -h, 0], [-w, h, 0], [w, h, 0]]); if (r) BLK.holo.push(r); } }
    BLK.key = ck;
  }
  for (const r of BLK.face) OV.block(...r, 'face'); for (const r of BLK.holo) OV.block(...r, 'holo');
}
const demoOrbLabels = ts => ORB_SAY.filter(([a, b]) => ts >= a && ts < b).map(([a, b, k, text]) => { const o = ORBS.O.find(o => o.d.key === k); const p = o ? o.pos.clone().add(V(0, o.R * .85, 0)) : DHUB.clone().add(V(0, .85, 0)); return { p, text, name: o ? o.d.name : 'Zip+Nova+Sage', col: o ? o.d.col : '#ffffff', a: Math.min(1, (ts - a) * 4, (b - ts) * 3), think: !o || text.startsWith('hmm') }; });

// ==========================================================
// 镜头
// ==========================================================
// 机位都按 16:9 设计；窗口更窄（竖一点）时把垂直视场角放大，保证左右看到的东西不少（最多 62°）
const ASP0 = 16 / 9, D2R = Math.PI / 180;
const vfov = fov => { const a = CW / CH; return a >= ASP0 ? fov : Math.min(62, 2 * Math.atan(Math.tan(fov * D2R / 2) * ASP0 / a) / D2R); };
function orbit(tx, ty, tz, az, el, d, fov = 30) { CAMD = d; CAMT.set(tx, ty, tz); const a = az * D2R, e = el * D2R; cam.position.set(tx + Math.sin(a) * Math.cos(e) * d, ty + Math.sin(e) * d, tz + Math.cos(a) * Math.cos(e) * d); cam.aspect = CW / CH; cam.fov = vfov(fov); cam.updateProjectionMatrix(); cam.lookAt(tx, ty, tz); }
// 默认全景 = 正对房间的端正机位（方位角 0：背墙、地板前沿水平，左右对称；俯角 30° 像看一个摆在面前的玩具房间剖面）。
// 距离和注视点按当前窗口比例现算：整个房间（含地台、墙顶）刚好装进画框，底部给输入栏让位。?iso=1 用旧的右前上方斜 45° 机位。
const ISO_CAM = [1.2, .3, 1.0, 21, 47, 36, 30];
const FULL = (Q.get('cam') ? Q.get('cam').split(',').map(Number) : ISO ? ISO_CAM.slice() : [0, 1.6, .5, 0, 30, 36, 30]);
const ROOM_BOX = []; for (const x of [-12.45, 12.45]) for (const y of [-.4, 5.45]) for (const z of [-7.45, 7.95]) ROOM_BOX.push(V(x, y, z));
if (!ISO) for (const x of [-12.2, 12.2]) ROOM_BOX.push(V(x, 8.15, -7.6));   // 上空的全息超大屏也装进画框
function fitFull() {
  if (Q.get('cam') || ISO) return;
  const bar = LIVE && document.getElementById('bar'), botCss = bar && bar.offsetParent ? innerHeight - bar.getBoundingClientRect().top + 4 : 0;
  const el = FULL[4] = clamp(30 + (ASP0 - CW / CH) * 24, 27, 50), fov = FULL[6], topCss = FILL ? 8 : 0;   // 窗口越竖，俯角越大（更像从上往下看），房间能铺得更满
  const top = 1 - 2 * topCss * PXK / CH - .03, bot = -1 + 2 * botCss * PXK / CH + .03, availH = top - bot, availW = 2 * .965;
  let ty = FULL[1], d = FULL[5];
  for (let i = 0; i < 30; i++) {
    orbit(0, ty, FULL[2], 0, el, d, fov); cam.updateMatrixWorld();
    let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
    for (const c of ROOM_BOX) { const v = c.clone().project(cam); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); }
    const s = Math.max((x1 - x0) / availW, (y1 - y0) / availH), cy = (y0 + y1) / 2 - (top + bot) / 2;
    ty += cy * d * Math.tan(cam.fov * D2R / 2) / Math.cos(el * D2R) * .8; d *= 1 + (s - 1) * .8;
    if (Math.abs(s - 1) < 1e-3 && Math.abs(cy) < 1e-3) break;
  }
  FULL[0] = 0; FULL[1] = ty; FULL[3] = 0; FULL[5] = d;
}
fitFull();
// 15 秒样片：四个镜头（硬切），每个镜头里慢推/慢移
const SHOTS = [
  [0, 4.95, [2.4, 2.2, -.9, 4, 30, 17.5], [-2.4, 2.3, -.9, 0, 29, 17]],          // A 创作排：蜘蛛巡检留茧 + 两架纸飞机（正面横移）
  [4.95, 8.35, [-1.8, 2.0, -2.7, 3, 30, 17], [-1.4, 2.1, -3.1, 0, 28, 14.5]],    // B Mireya → Cici "Storyboard ready" + 大屏卡片 Script → Visuals
  [8.35, 11.9, [-3.35, 2.35, .1, -8, 20, 9.6], [-3.15, 2.3, 0, -3, 18, 8.6]],     // C Cici 的全息屏：线稿 → 彩稿，交稿飞给 Dodo
  [11.9, 15.01, [-1.7, 1.9, 5.2, 6, 26, 8.6], [-1.5, 2.2, 4.9, 0, 22, 11.5]],    // D Cici 交稿给 Dodo → Dodo 掷金色纸飞机飞出屏幕（等你拍板）
];
const CLOSE = {
  dodo: [-1.5, 1.9, 5.4, 0, 28, 8], holo2: [2.6, 2.3, -.7, 4, 30, 9.6], cocoon: [5.7, 2.9, -.5, 25, 26, 5.6], pipe: [-1.1, 3.4, -6.9, 0, 30, 12],
  cici: [-3.25, 2.0, .3, -25, 22, 8.4],
};
function camera(t, TS) {
  if (STORY) { const s = SHOTS.find(s => t >= s[0] && t < s[1]) || SHOTS[SHOTS.length - 1]; const u = eio(seg(t, s[0], s[1])) * .85 + seg(t, s[0], s[1]) * .15; orbit(...s[2].map((v, i) => lerp(v, s[3][i], u)), 30); return; }
  if (SHOT === 'plane') { const m = MAILS.find(m => m.id === (Q.get('pm') || 'm3')); const p = m.curve.getPointAt(flyU(clamp((TS.mail - m.throw) / (m.catch - m.throw)))); orbit(p.x, p.y - .1, p.z, +(Q.get('paz') || 20), +(Q.get('pel') || 38), +(Q.get('pd') || 3.4), 30); return; }
  if (CLOSE[SHOT]) return orbit(...(Q.get('cc') ? Q.get('cc').split(',').map(Number) : CLOSE[SHOT]), 30);
  orbit(...FULL);
}

// ==========================================================
// 一帧
// ==========================================================
function mailItems(TS) {
  const tm = TS.mail, items = [], labels = [], poofs = [];
  for (const m of MAILS) {
    const side = SIDE[m.from] ?? 1;
    if (tm >= m.fold && tm < m.throw) {
      const h = handW(m.from, side), ry = CH_[m.from]?.C.root.rotation.y ?? 0;   // 调研岗 = 粒子球（orbs）没有身体：纸朝镜头折
      if (tm < m.fold + .3) items.push({ kind: 'sheet', pos: h, face: h.clone().add(V(Math.sin(ry), .3, Math.cos(ry))), scale: pop_(tm, m.fold, .2), gold: m.gold, roll: Math.sin(tm * 30) * .1 });
      else items.push({ kind: 'plane', pos: h, face: m.to === 'camera' ? camFront(1.25) : m.b, scale: pop_(tm, m.fold + .3, .2), gold: m.gold });
      if (tm >= m.fold + .22 && tm < m.fold + .6) poofs.push([h, seg(tm, m.fold + .22, m.fold + .6)]);
    } else if (tm >= m.throw && tm < m.catch) {
      const cam_ = m.to === 'camera';
      if (!m.curve || cam_) liveCurve(m);
      const s = seg(tm, m.throw, m.catch), u = cam_ ? eio(s) * .35 + s * s * .65 : flyU(s), p = m.curve.getPointAt(u);
      items.push({ kind: 'plane', pos: p, curve: m.curve, u, gold: m.gold, roll: Math.sin(s * Math.PI * 4) * .32 * (1 - s * .6), scale: (m.gold ? 1.25 : 1) * (cam_ ? .55 : 1), trail: cam_ ? 1 - seg(s, .55, .85) : m.from === 'camera' ? seg(s, .3, .6) : 1, cam: cam_, pitch: cam_ ? -1.25 * eo(seg(s, .15, .7)) : m.from === 'camera' ? -1.2 * (1 - eo(seg(s, 0, .4))) : 0 });
      labels.push([`✉ ${m.subj}`, p.clone().add(V(0, .32, 0)), m.gold ? '#ffd24a' : '#9fd8ff', Math.min(1, seg(tm, m.throw, m.throw + .15) * 1) * (1 - seg(s, cam_ ? .45 : .9, cam_ ? .6 : 1)), m]);
    } else if (m.to === 'camera') {
      continue;
    } else if (tm >= m.catch && tm < m.catch + .55) {
      if (!m.curve) liveCurve(m);
      const h = m.to === 'orbs' ? m.b.clone() : handW(m.to, SIDE[m.to] ?? 1);
      if (tm < m.catch + .18) items.push({ kind: 'plane', pos: h, face: h.clone().add(m.curve.getTangentAt(.99)), gold: m.gold });
      else items.push({ kind: 'sheet', pos: h.clone().add(V(0, .12, .1)), face: cam.position, scale: .6 + .4 * eo(seg(tm, m.catch + .18, m.catch + .4)), gold: m.gold });
      if (tm >= m.catch + .3) poofs.push([h, seg(tm, m.catch + .3, m.catch + .55)]);
    }
  }
  return { items, labels, poofs };
}
const DEMO_TASK = { mireya: 'EP9 剧本第 3 场', cici: 'EP9 封面 4:3 + 9:16', diandian: 'EP8 混音削波修复', eva: 'Build the EP9 title card', grey: 'EP9 发布前质检' };
function render(t) {
  typeT = prevRT < 0 ? 0 : clamp(t - prevRT, 0, .1); prevRT = t; frameT = t;
  if (LIVE) return renderLive(t);
  const TS = STORY ? allAt(t) : stillTS();
  posePeople(TS, t);
  for (const k in DEMO_TASK) { scrollTask(SCR, k, DEMO_TASK[k]); const pl = PLACE[k], on = !!(pl && pl.work); scrollDrive(SCR, k, HL.list[k].mat, typeT || 1 / 24, on, (k === 'eva' ? 14 : 7) * (pl?.I || 1)); if (!typeT && on) HL.list[k].mat.uniforms.uWork.value = 1; }
  // 雨云：Mr. Grey 的 "Fix needed" 到了 Dot 那儿
  { const on = TS.rain >= RAIN[0] && TS.rain < RAIN[1] ? eo(seg(TS.rain, RAIN[0], RAIN[0] + .4)) * (1 - eo(seg(TS.rain, RAIN[1] - .4, RAIN[1]))) : 0;
    const D = C('diandian'); D.root.updateMatrixWorld(true); cloud.g.position.copy(D.root.localToWorld(V(0, 3.1, .3))).add(V(Math.sin(t * .8) * .08, 0, 0)); poseCloud(cloud, t, on * SC * .62, on > .5, 1.5); }
  updateProps(TS, t);
  updatePipe(TS, t);
  // 全息屏
  const rainy = TS.rain >= RAIN[0] && TS.rain < RAIN[1];
  HL.list.cici.mat.uniforms.uMix.value = ciciMix(TS.cici);
  HL.list.eva.mat.uniforms.uScroll.value = (t * .045) % 1;
  updateHolos(HL, t, {
    dodo: { running: 2, queue: 1, active: TS.mail > 12.3 ? ['Mireya', 'Cici'] : ['Cici', 'Dot', 'Eva'], key: TS.mail > 12.3 ? 1 : 0 },
    mireya: { card: Math.floor(t / 2.2) },
    diandian: { err: rainy || (TS.sp >= 3.1 && TS.sp < 8), key: rainy ? 1 : 0 },
    grey: { ticks: Math.min(5, Math.floor(t / 1.2) % 7) },
    size: { pct: 82 },
    xiaoshan: { likes: 12400 + Math.floor(t * 37) },
    bully: { pct: 64 + t * .35, frame: Math.floor(3072 + t * 17) },
    ...Object.fromEntries(ADVISORS.map(k => [k, { name: LNAME[k], col: { gpt: '#22d3a6', gemini: '#6f86ff', qwen: '#a45cff', grok: '#c9d1dc' }[k], st: k === 'gpt' ? 'THINKING ▶' : k === 'grok' ? 'NOT HIRED YET' : 'STANDING BY', stCol: k === 'gpt' ? '#ffd24a' : k === 'grok' ? '#ff9a4a' : '#f2f8ff', l1: { gpt: 'gpt-5 codex · read-only', gemini: 'gemini flash · free tier', qwen: 'qwen 14b · this Mac · free', grok: 'xAI API · needs XAI key' }[k], l2: k === 'grok' ? 'Grok Bot app · @grokbot' : 'today 2 calls', l3: k === 'gpt' ? '▸ Council: cover 4:3 or 9:16 first?' : '', tag: '', key: 'demo' + k }])),
  });
  for (const T of TOASTS) {
    const t0 = T.m.catch + .45, t1 = T.m.gold ? 99 : t0 + 3.0, on = TS.mail >= t0 && TS.mail < t1; T.ms.visible = on; if (!on) continue;
    const u = seg(TS.mail, t0, t0 + .35); T.ms.scale.set(Math.max(.01, back(u, 1.6)), Math.max(.01, eo(u)), 1); T.ms.material.uniforms.uAlpha.value = 1 - seg(TS.mail, t1 - .4, t1); T.ms.material.uniforms.uTime.value = t;
    T.ms.position.y = T.y + (T.m.gold ? Math.sin(t * 2) * .03 : 0);
  }
  // 机柜灯、走马灯
  { const on = new THREE.Color('#3aff8a'), off = new THREE.Color('#0a3a1a'); for (let i = 0; i < 18; i++) DY.leds.setColorAt(i, hash(i + Math.floor(t * 6) * 13) > .35 ? on : off); DY.leds.instanceColor.needsUpdate = true; }
  councilGlow(.6, 0);   // 样片里 GPT 正在出方案：灯带亮着
  DY.ticker.offset.x = (t * .04) % 1;
  camera(t, TS);
  // 纸飞机
  const MI = mailItems(TS); updateMail(MAIL, MI.items, cam.position);
  updateMega(MEGAS, t, () => demoMegaData(t, TS));
  SM.update(t, typeT || 1 / 24, { live: false, cam, t, rig: RIG.named }); PASS3?.update(t);
  // —— 渲染 ——
  R.info.reset(); composer.render(); afterRender(t);
  window.STATS = { scene: SM.cur.id, calls: R.info.render.calls, triangles: R.info.render.triangles, geometries: R.info.memory.geometries, textures: R.info.memory.textures, programs: R.info.programs?.length, baked: OF.stats, bloom: BLOOM };
  // —— 叠加层 ——
  const ovT0 = performance.now(); ui.setTransform(UIS, 0, 0, UIS, 0, 0); ui.clearRect(0, 0, UW, UH);
  const upd = new Set(), headP = (k, dy = 0) => { const c = CH_[k]; if (!upd.has(k)) { c.C.root.updateMatrixWorld(true); upd.add(k); } return c.C.root.localToWorld(V(0, c.h + dy, 0)); };   // 每个角色每帧只更新一次矩阵（叠加层里会问好几次头顶在哪）
  ovBegin(t, 26);
  zzz(headP('bully', -.4), t, 1.1);
  notes(headP('diandian', -.1).add(V(.4, 0, 0)), t, .9);
  for (const [p, u] of MI.poofs) poof(p, u, STORY && SHOT === 'story' ? 1 : .9);
  if (TAGS && !STORY && SHOT === 'full') for (const [k, , , txt] of CAST) { if (PLACE[k]?.work && PLACE[k].place?.atDesk && k !== 'dodo') continue; if (CAMD >= 26 && (k === 'bully' || (PLACE[k] && !PLACE[k].place?.atDesk))) continue; const p = k === 'eva' ? headP(k, -.6) : headP(k, .25); tag(ADV_TAG(k) || txt, p, TAGCOL[k], ADVISORS.includes(k), k); }
  const big = SHOT !== 'full' && !STORY ? 19 : 15;
  for (const { p, o } of PROPM) { if (!o.g.visible) continue; const c = ciciMix(TS.cici), recent = TS.sp - p.t0 < 10; chip({ who: p.who, prio: p.state === 'error' ? P0 : p.state === 'done' && !recent ? P2 : P1, rot: p.state === 'done' && !recent ? 'name' : null, state: p.state, title: (LNAME[p.who] || p.title).toUpperCase(), text: p.txt(TS.sp, c), prog: p.prog ? p.prog(TS.sp, c) : null, p: p.who === 'eva' ? headP('eva', -.6) : headP(p.who, .25), col: p.col, a: Math.min(1, seg(TS.sp, p.t0, p.t0 + .3)), size: big }); }
  if (TS.lamp >= LAMP_ON) chip({ who: 'dodo', prio: P0, state: 'call', title: 'DODO', text: '★ AWAITING YOUR CALL', p: headP('dodo', .25), col: '#ffd24a', size: big });   // 等你拍板（P0，和 Dodo 的名牌合成一张）
  orbOverlay(t, demoOrbLabels(TS.sp), []);
  mailTags(MI.labels, big);
  crowdOverlay(t, headP);
  OV.end(UW, UH); window.OVSTATS = { ...OV.stats };
  // 角标
  const BD = OV.theme.badge || {};   // 角标跟场景的标签主题走（字体 / 底 / 字色 / 圆角）
  ui.font = `700 ${BD.px || 30}px ${BD.fam || FONT.round}`; ui.textAlign = 'left'; ui.textBaseline = 'alphabetic';
  const title = `AI STAFF OFFICE · ${SM.cur.mod.shift || (TONE.dark ? 'NIGHT SHIFT' : 'DAY SHIFT')}`;
  const w = ui.measureText(title).width; ui.fillStyle = BD.bg || (TONE.dark ? 'rgba(10,8,24,.72)' : 'rgba(255,248,236,.85)'); ui.beginPath(); ui.roundRect(28, 24, w + 44, 56, BD.r ?? 28); ui.fill();
  if (BD.line) { ui.strokeStyle = BD.line; ui.lineWidth = 1.5; ui.stroke(); }
  ui.fillStyle = BD.ink || (TONE.dark ? '#7af0ff' : '#2a1e22'); ui.fillText(title, 50, 63);
  window.OVMS = performance.now() - ovT0;   // 自测：叠加层（标签 / 符号 / 角标）这一帧花了多少 CPU 毫秒
}


// ---------- 音效事件表（给 mix.py）----------
const EV = [];
for (const m of MAILS) { EV.push({ t: m.fold, k: 'fold', who: m.from }, { t: m.throw, k: 'throw', gold: !!m.gold, dur: m.catch - m.throw }, { t: m.catch, k: 'catch' }, { t: m.catch + .45, k: m.gold ? 'gold' : 'toast' }); }
for (const L of Object.values(ORBK)) for (let i = 0; i < L.length - 1; i++) { const a = L[i], b = L[i + 1]; if (b[0] > 15) break; if (Math.hypot(b[1] - a[1], b[2] - a[2], b[3] - a[3]) > 1.5) EV.push({ t: a[0], k: b[2] < a[2] ? 'drop' : 'rise', dur: Math.min(.9, b[0] - a[0]) }); }   // 粒子球的飞行：嗖的一声（mix.py 里的升 / 降音）
EV.push({ t: ORB_MERGE[0], k: 'rise', dur: .8 }, { t: ORB_MERGE[1], k: 'drop', dur: .6 });
for (const p of PROPS) EV.push({ t: p.t0, k: p.type === 'halo' ? 'cocoon' : p.type === 'done' ? 'lock' : p.type, dur: p.t1 - p.t0 });
EV.push({ t: CARD_MOVE[0], k: 'card', dur: CARD_MOVE[1] - CARD_MOVE[0] }, { t: CICI_COLOR[0], k: 'color', dur: CICI_COLOR[1] - CICI_COLOR[0] }, { t: RAIN[0], k: 'rain', dur: RAIN[1] - RAIN[0] }, { t: LAMP_ON, k: 'lamp' });
for (const s of SHOTS.slice(1)) EV.push({ t: s[0], k: 'cut' });
window.EV = EV.sort((a, b) => a.t - b.t);

// ==========================================================
// LIVE：真实事件驱动的状态机（live.js 管状态，这里管画面）
//   派活 = Dodo 掷纸飞机给员工 + 蜘蛛去挂蛛网茧；交活 = 纸飞机回飞 + 茧变挂锁；出错 = 工位红条 + Mr. Grey 头上下雨；
//   等 Evan 拍板 = Dodo 掷金色纸飞机飞出屏幕、展开成提问卡（Evan 就是屏幕前的人）；很久没动静 = 大家打盹（Bully 本来就睡）
// ==========================================================
const ACT = [];
const LV = LIVE ? createLive({ onAction: a => ACT.push(a), test: Q.get('test') === '1', idleMs: (+Q.get('idle') || 300) * 1000, forceDoze: Q.get('doze') === '1' }) : null;   // ?idle=秒 改打盹阈值；?doze=1 直接预览打盹
const LW = {};   // 每帧：员工 → { run, cur, done, task, err }
// 命令栏（chat.js）用的接口：当场演「纸飞机从镜头方向（屏幕前的 Evan）飞进画面交给 Dodo」—— 和卡片折回去飞给 Dodo 是同一条路
let cmdBusy = false;
if (LIVE) window.OFFICE = {
  live: LV, names: LNAME,
  sent(text, { quiet = false } = {}) { if (!quiet) ACT.push({ type: 'mail', from: 'camera', to: 'dodo', subj: short(text, 30) || 'New order', gold: false }); LV.suppressPrompt(); },
  busy(b, sid) { cmdBusy = !!b; if (sid) LV.S.officeSid = sid; },
  refit: () => window.refit && window.refit(),
  focus: (k, snap) => { camAim = typeof k === 'string' ? FOCUS[k] || FULL : k; VIEW.zoom = 1; if (snap) { camNow = camAim.slice(); VIEW.zoomNow = 1; } },   // 自测用：推到某个机位（snap = 直接切过去）
  place: () => PLACE, crowd: () => CROWD, orbs: () => ORBS, parts: () => ({ CH_, HL, CAP, DESK, R, scene, cam }),
  dbg: () => ({ n: MAIL.planes.count, inst: Array.from(MAIL.planes.instanceMatrix.array.slice(12, 15)), proj: (() => { const m = MAILS.find(m => m.to === 'camera' && m.curve); if (!m) return null; const s = seg(liveT, m.throw, m.catch); const p = m.curve.getPointAt(eio(s) * .35 + s * s * .65); return [s, ...toScreen(p)]; })(), cam: cam.position.toArray(), cf: camFront(1.25).toArray(), mails: MAILS.filter(m => m.to === 'camera').map(m => ({ th: m.throw, ca: m.catch, a: m.a?.toArray(), p: m.curve ? m.curve.getPointAt(.5).toArray() : null })), t: liveT }),
};
const LTINT = { dodo: '#ff9a4a', mireya: '#6aa0ff', cici: '#ff4fa8', diandian: '#5dffa0', eva: '#7af0ff', grey: '#b48cff', size: '#6aa0ff', xiaoshan: '#ffd24a', bully: '#b48cff', orbs: '#4fe6ff', gpt: '#22d3a6', gemini: '#6f86ff', qwen: '#a45cff', grok: '#c9d1dc' };
const short = (s, n) => { s = String(s || ''); return [...s].length > n ? [...s].slice(0, n - 1).join('') + '…' : s; };
// ---------- 粒子球：真实事件 → 动静（哪里有动静就去哪里）----------
function pokeOrb(a) {
  const sp = spotOf(a.who); if (!sp) return;
  ORBS.poke({ kind: a.kind, who: a.who, hover: sp.hover, src: sp.src, text: short(a.text, 40), note: a.note ? short(a.note, 30) : '', prio: a.prio || 0 });
}
// 参谋会最后一轮结束：球分头去各参谋工位采集方案 → 飞到 Dodo 头上融合 → 粒子流灌进 Dodo 的全息屏
function councilCollect(cid) {
  const Cn = LV.S.councils.find(c => c.cid === cid); if (!Cn) return;
  const list = Object.entries(Cn.adv).filter(([, a]) => a.st === 'ok').map(([w, a]) => { const sp = spotOf(w); return { who: w, hover: sp.hover, src: sp.src, text: `${LNAME[w]}: ${short(a.gist, 22)}`, note: `${LNAME[w]}: ${short(a.gist, 18)}` }; });
  ORBS.council(list, spotOf('dodo'));
}
// 有人在工位上（巡游时偶尔掠过）
const occupiedSpots = () => { const L = []; for (const k in PLACE) { const pl = PLACE[k]; if (!pl?.place?.atDesk || k === 'bully') continue; const sp = spotOf(k); if (sp) L.push(sp.hover.clone().add(V(0, -.35, .3))); } return L; };
// 参谋的全息屏：状态牌（在不在岗、模型、今天用了几次、最近一条方案要点）
function advisorHolo(k) {
  const W = LW[k], a = (LV.S.aiu || {})[k] || {}, u = a.usage || {}, run = W.run > 0, cur = W.cur;
  let st = 'STANDING BY', stCol = '#f2f8ff';
  if (run) { st = cur?.handoff ? 'WAITING ON GROK BOT' : `THINKING${cur?.r > 1 ? ' · ROUND ' + cur.r : ''}`; stCol = '#ffd24a'; }
  else if (k === 'grok' && !a.ok) { st = 'NOT HIRED YET'; stCol = '#ff9a4a'; }
  else if (W.err) { st = 'NO ANSWER ✗'; stCol = '#ff6a7a'; }
  else if (W.done) { st = '✓ PLAN READY'; stCol = '#5dffa0'; }
  else if (a.ok === false) { st = 'OFFLINE'; stCol = '#ff9a4a'; }
  const l1 = k === 'grok' ? (a.ok ? `xAI API · ${a.model}` : 'xAI API · needs XAI key') : `${a.model || ''} · ${a.ch === 'cli' ? 'read-only' : a.ch === 'local' ? 'this Mac · free' : 'free tier'}`;
  const l2 = k === 'grok' ? `Grok Bot app · ${a.grokbot ? 'ONLINE' : 'OFFLINE'} · @grokbot` : `today ${u.calls || 0} calls · ${fmtTok((u.in || 0) + (u.out || 0))} tok`;
  const l3 = W.done?.sum ? '▸ ' + W.done.sum : W.task ? '▸ ' + W.task.desc : '';
  const tag = run && cur ? LV.elapsed(cur) : '';
  return { name: LNAME[k], col: LTINT[k], st, stCol, l1, l2, l3, tag, key: [st, l1, l2, l3, tag].join('|') };
}
// Dodo 拍板时的金色高光（一张加法混合的光晕贴片，不加灯）
let decideAt = -99;
const dodoGlow = (() => { const tx = textTex(128, 128, (c, w, h) => { const g = c.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.35, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h); });
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, color: '#ffc84a', transparent: true, opacity: 0, blending: glowBlend(), depthWrite: false })); sp.position.set(-1.6, 1.7, 5.4); sp.scale.set(4.2, 4.2, 1); sp.renderOrder = 8; scene.add(sp); onTone(() => { sp.material.blending = glowBlend(); }); return sp; })();
let liveT = 0, liveDt = 0, mailN = 0, dodoHappy = -9, rainAmt = 0, restored = false;

// ---------- 纸飞机（复用 demo 的折纸/掷出/接住；航线在掷出那一刻按真实手的位置算）----------
const sideOf = k => SIDE[k] ?? 1;
const WHO = k => k === 'evan' ? 'camera' : k;   // 旧事件里的 evan（老板室还在时他亲手掷飞机）→ 现在一律是屏幕前的镜头方向
// 镜头正前方一点（屏幕中央略偏上 = 卡片展开的位置）：纸飞机"飞出屏幕"的终点 / 卡片折回后飞回去的起点
function camFront(d) { const v = V(0, .12, .5).unproject(cam).sub(cam.position).normalize(); return cam.position.clone().addScaledVector(v, d); }
function mailTarget(to) { return to === 'camera' ? camFront(1.25) : to === 'orbs' ? spotOf('port').hover : handW(to, sideOf(to)).add(V(0, .35, 0)); }
function liveCurve(m) {
  if (m.to === 'camera') {   // 飞向镜头：每帧按当前镜头重算（拖拽 / 推近景也跟得上）
    const a = m.a || (m.a = handW(m.from, sideOf(m.from))), b = camFront(1.25), far = camFront(7), mid = a.clone().lerp(far, .45).add(V(0, 2.2, 0));
    m.curve = new THREE.CatmullRomCurve3([a, a.clone().add(V(0, 1.1, 0)).lerp(mid, .25), mid, far, b], false, 'centripetal'); return;
  }
  if (m.from !== 'camera') m.a = handW(m.from, sideOf(m.from));
  m.curve = flightPath(m.a, m.b, { peak: 4.35, side: m.side || 0 });
}
function addMail(from, to, subj, gold, t, extra = {}) {
  from = WHO(from); to = WHO(to);
  if (!from || !to || from === to || (from !== 'camera' && !CH_[from] && from !== 'orbs') || (to !== 'camera' && !CH_[to] && to !== 'orbs')) return;
  if (from === 'camera') {   // 卡片处理完：从镜头前折回纸飞机，飞回给 Dodo
    const a = camFront(2.4), b = mailTarget(to);
    MAILS.push({ id: 'L' + (++mailN), from, to, subj, gold, fold: t, throw: t, catch: t + 2.0, a, b, side: .5, ...extra }); return;
  }
  for (let i = MAILS.length - 1; i >= 0; i--) if (t > MAILS[i].catch + 4) { dropToast(MAILS[i]); MAILS.splice(i, 1); }
  if (MAILS.filter(m => t < m.catch + .6).length >= 7) return;   // 同时最多 7 架（实例池 8）
  let t0 = t; for (const m of MAILS) if (m.from === from && m.throw + .45 > t0) t0 = m.throw + .45;   // 同一个人连发：排队一架一架掷
  const a0 = handW(from, sideOf(from)), b = mailTarget(to), dur = to === 'camera' ? 1.75 : clamp(a0.distanceTo(b) / 6.5, 1.2, 2.6);
  MAILS.push({ id: 'L' + (++mailN), from, to, subj, gold, fold: t0, throw: t0 + .4, catch: t0 + .4 + dur, b, side: ((mailN % 3) - 1) * .6, ...extra });
}
// 邮件弹窗：落地后在收件人的全息屏上弹 3 秒（金色那封一直挂到 Evan 回话）；from = camera 的是 Evan 从屏幕前飞进来的
function toastMesh(subj, from, to, gold) {
  const H = HL.list[to]; if (!H) return null;
  const w = gold ? 2.9 : Math.min(2.2, Math.max(1.5, H.w * .95)), h = gold ? .62 : .34;
  const cv = document.createElement('canvas'); cv.width = 640; cv.height = Math.round(640 * h / w);
  drawToast(cv.getContext('2d'), cv.width, cv.height, subj, LNAME[from] || NAME[from] || from, gold ? '#ffd24a' : H.tint, gold);
  const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4;
  const ms = new THREE.Mesh(new THREE.PlaneGeometry(w, h), holoMaterial(holoAdditive(), { map: tx, tint: gold ? '#ffd24a' : H.tint, aspect: w / h, frame: 0, depth: 0, seed: Math.random() }));
  ms.renderOrder = 8; H.g.add(ms); ms.visible = false; return { ms, H, tx, h };
}
function dropToast(m) { if (!m.toast) return; const { ms, H, tx } = m.toast; H.g.remove(ms); ms.geometry.dispose(); ms.material.dispose(); tx.dispose(); m.toast = null; }
let goldToast = null;
function liveToasts(t) {
  const stack = {};
  for (const m of MAILS) {
    const t0 = m.catch + .45; if (t < t0 || m.to === 'orbs') continue;
    if (m.gold) { if (!goldToast || goldToast.id !== m.id) { if (goldToast) dropToast(goldToast); goldToast = { id: m.id, toast: toastMesh(m.subj, m.from, m.to, true), t0 }; } continue; }
    const t1 = t0 + 3; if (t >= t1) { dropToast(m); continue; }
    if (!m.toast) m.toast = toastMesh(m.subj, m.from, m.to, false); if (!m.toast) continue;
    const T = m.toast, n = stack[m.to] = (stack[m.to] || 0) + 1, u = seg(t, t0, t0 + .35), cap = CAP[m.to]?.on ? CAP[m.to].h + .05 : 0;
    T.ms.visible = true; T.ms.scale.set(Math.max(.01, back(u, 1.6)), Math.max(.01, eo(u)), 1); T.ms.material.uniforms.uAlpha.value = 1 - seg(t, t1 - .4, t1); T.ms.material.uniforms.uTime.value = t;
    T.ms.position.set(0, T.H.h / 2 + cap + T.h / 2 + .1 + (n - 1) * (T.h + .05), .05);
  }
  if (goldToast) {
    const T = goldToast.toast, aw = !!LV.S.awaiting;
    if (!aw && !goldToast.bye) goldToast.bye = t;
    if (goldToast.bye && t > goldToast.bye + .5) { dropToast(goldToast); goldToast = null; }
    else if (T) { const u = seg(t, goldToast.t0, goldToast.t0 + .35); T.ms.visible = true; T.ms.scale.set(Math.max(.01, back(u, 1.6)), Math.max(.01, eo(u)), 1); T.ms.material.uniforms.uAlpha.value = goldToast.bye ? 1 - seg(t, goldToast.bye, goldToast.bye + .5) : 1; T.ms.material.uniforms.uTime.value = t; T.ms.position.set(.3, T.H.h / 2 + T.h / 2 + .1 + Math.sin(t * 2) * .03, .05); }
  }
}

// ---------- 全息屏上方的任务标题条（近景能读；全景另有 2D 标签）----------
const CAP = {};
if (LIVE) for (const k of ['dodo', 'mireya', 'cici', 'diandian', 'eva', 'grey', 'size', 'xiaoshan', 'bully', ...ADVISORS]) {
  const H = HL.list[k], w = H.w * .86, h = Math.max(.24, H.w * .13), cv = document.createElement('canvas'); cv.width = 1024; cv.height = Math.round(1024 * h / w);
  const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8;
  const ms = new THREE.Mesh(new THREE.PlaneGeometry(w, h), holoMaterial(holoAdditive(), { map: tx, tint: H.tint, aspect: w / h, frame: 1, depth: 0, seed: Math.random() }));
  ms.renderOrder = 7; ms.position.set(-H.w * .07, H.h / 2 + h / 2 + .05, .02); ms.visible = false; H.g.add(ms);
  CAP[k] = { ms, cv, ctx: cv.getContext('2d'), tx, h, txt: '', on: false };
}
function drawCap(k, glyph, text, right, col) {
  const P = CAP[k], key = glyph + text + right + col; P.ms.visible = P.on = !!text; if (!text || key === P.txt) return; P.txt = key;
  const c = P.ctx, W = P.cv.width, Hh = P.cv.height; c.clearRect(0, 0, W, Hh);
  c.textBaseline = 'middle'; let px = Hh * .52; c.font = `700 ${px}px ${SF.sans}`;
  c.fillStyle = col; c.fillText(glyph, Hh * .25, Hh * .52);
  c.font = `600 ${Hh * .36}px ${SF.mono}`; const rw = right ? c.measureText(right).width : 0; if (right) { c.textAlign = 'right'; c.fillText(right, W - Hh * .25, Hh * .54); c.textAlign = 'left'; }
  const x0 = Hh * 1.0, maxW = W - x0 - rw - Hh * .6;
  c.font = `700 ${px}px ${SF.sans}`; let s = text; while (c.measureText(s).width > maxW && px > Hh * .34) { px -= 2; c.font = `700 ${px}px ${SF.sans}`; }
  while (c.measureText(s).width > maxW && s.length > 2) s = [...s].slice(0, -2).join('') + '…';
  c.fillStyle = '#ffffff'; c.fillText(s, x0, Hh * .54); P.tx.needsUpdate = true;
}

// ---------- 工位道具：光环（在干）/ 完成环（交了）——由粒子球飞过去放下（到了才出现）；红条（出错立刻出现）----------
const LPROP = {}, LBAR = {};
const PROP_KEYS = ['orbs', 'mireya', 'cici', 'diandian', 'eva', 'grey', 'size', 'xiaoshan', 'bully', ...ADVISORS];
if (LIVE) {
  for (const { o } of PROPM) o.g.visible = false; card.visible = false; hi.visible = false;
  for (const k of PROP_KEYS) { const co = makeHalo(false), lk = makeHalo(true); co.g.visible = lk.g.visible = false; LPROP[k] = { co, lk, type: null, t0: 0, queued: false, at: anchorOf(k) }; }
  for (const k of ['dodo', 'mireya', 'cici', 'diandian', 'eva', 'grey', 'size', 'xiaoshan', 'bully', ...ADVISORS]) { const [x, y, z, w, h] = HOLO_AT[k]; const b = makeBar(w * .9); b.g.visible = false; LBAR[k] = { ...b, x, y: y - h / 2 - .1, z: z + .2, w: w * .9, on: false, t0: 0 }; }
}
const want = k => { const W = LW[k]; return !W ? null : W.run > 0 ? 'cocoon' : W.done ? 'lock' : null; };
function spun(k, t) { const P = LPROP[k]; P.queued = false; const w = want(k); if (w !== P.type) { P.type = w; P.t0 = t; } }
function reconcileProps(t) {
  for (const k in LPROP) {
    const P = LPROP[k], w = want(k);
    if (w === P.type) continue;
    if (!w) { P.type = null; continue; }
    if (!restored) { P.type = w; P.t0 = t - 5; continue; }   // 刚打开页面：直接摆上，不让粒子球补一遍
    if (!P.queued) { P.queued = true; const W = LW[k], T = W?.task; ORBS.carry(k, P.at.clone().add(V(.15, .45, .55)), tt => spun(k, tt), w === 'cocoon' ? `→ ${LNAME[k]} · ${short(T?.desc || 'task', 18)}` : `✓ ${LNAME[k]} · ${short(T?.desc || 'done', 18)}`); }
  }
}
function updateLiveProps(t) {
  for (const k in LPROP) {
    const P = LPROP[k], { x, y, z } = P.at;
    P.co.g.visible = P.type === 'cocoon'; P.lk.g.visible = P.type === 'lock';
    if (P.type === 'cocoon') poseHalo(P.co, x, y, z, t, seg(t, P.t0, P.t0 + .6), false);
    else if (P.type === 'lock') poseHalo(P.lk, x, y, z, t, seg(t, P.t0 + .05, P.t0 + .4), true);
  }
  for (const k in LBAR) {
    const B = LBAR[k], e = LW[k]?.err; if (e && !B.on) B.t0 = t; B.on = !!e; B.g.visible = B.on; if (!B.on) continue;
    const u = seg(t, B.t0, B.t0 + .4); B.g.position.set(B.x + B.w / 2 * (1 - eo(u)), B.y, B.z); B.g.scale.x = Math.max(.01, eo(u)); B.b.material.opacity = .75 + .25 * Math.sin(t * 9);
  }
}

// ---------- 流水线大屏 → 实时任务板 ----------
const LSTAGES = [['RESEARCH', 'orbs', '#6aa0ff'], ['SCRIPT', 'mireya', '#8fc3e6'], ['VISUALS', 'cici', '#ff7ab8'], ['MUSIC', 'diandian', '#5dffa0'], ['BUILD', 'eva', '#7af0ff'], ['QA', 'grey', '#b48cff'], ['PUBLISH', 'xiaoshan', '#ffd24a']];
const hhmm = ms => { const d = new Date(ms); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const fmtTok = n => n >= 1e9 ? (n / 1e9).toFixed(2) + 'B' : n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1) + 'k' : String(n || 0);
function fit(c, s, maxW) { s = String(s); if (c.measureText(s).width <= maxW) return s; let a = [...s]; while (a.length > 1 && c.measureText(a.join('') + '…').width > maxW) a.pop(); return a.join('') + '…'; }
let livePipeKey = '';
function drawPipeLive() {
  const S = LV.S, n = LV.now(), L = S.latest, run = LV.running();
  const key = LSTAGES.map(([, k]) => { const W = LW[k]; return `${W.run}${W.done ? 1 : 0}${W.err ? 1 : 0}`; }).join('') + '|' + (L ? L.tid + L.status : '') + '|' + Math.floor(n / 1000) + '|' + !!S.awaiting + S.online;
  if (key === livePipeKey) return; livePipeKey = key;
  const c = pc; c.clearRect(0, 0, PW, PH);
  const g = c.createLinearGradient(0, 0, 0, PH); g.addColorStop(0, SP.bg[0]); g.addColorStop(1, SP.bg[1]); c.fillStyle = g; c.fillRect(0, 0, PW, PH);
  c.strokeStyle = SP.grid; c.lineWidth = 1; for (let x = 0; x < PW; x += 40) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, PH); c.stroke(); } for (let y = 0; y < PH; y += 40) { c.beginPath(); c.moveTo(0, y); c.lineTo(PW, y); c.stroke(); }
  c.textBaseline = 'middle'; c.textAlign = 'left'; c.font = `700 54px ${SF.cond}`; c.fillStyle = SP.title; c.fillText('TASK BOARD · LIVE', 50, 52);
  c.font = `600 28px ${SF.mono}`; c.textAlign = 'right'; c.fillStyle = S.online ? '#ffd24a' : '#ff6a7a'; c.fillText(S.online ? `${hhmm(n)}  ·  RUNNING ${run}` : 'OFFLINE', PW - 50, 52); c.textAlign = 'left';
  const n7 = LSTAGES.length, gap = 14, bw = (PW - 100 - gap * (n7 - 1)) / n7, by = 96, bh = 196;
  LSTAGES.forEach(([nm, k, col], i) => {
    const W = LW[k], x = 50 + i * (bw + gap), now_ = W.run > 0, done = !now_ && !!W.done, err = !!W.err;
    c.fillStyle = now_ ? '#ffd24a' : done ? 'rgba(60,200,140,.28)' : SP.box; c.beginPath(); c.roundRect(x, by, bw, bh, 20); c.fill();
    c.strokeStyle = err ? '#ff4a5a' : now_ ? '#fff3b0' : done ? '#5dffa0' : col; c.lineWidth = err || now_ ? 6 : 3; c.stroke();
    c.fillStyle = col; c.beginPath(); c.arc(x + 32, by + 34, 14, 0, Math.PI * 2); c.fill();
    if (done) { c.strokeStyle = '#5dffa0'; c.lineWidth = 8; c.lineCap = 'round'; c.beginPath(); c.moveTo(x + bw - 56, by + 34); c.lineTo(x + bw - 42, by + 48); c.lineTo(x + bw - 20, by + 20); c.stroke(); }
    if (err) { c.fillStyle = '#ff4a5a'; c.font = `700 40px ${SF.cond}`; c.textAlign = 'center'; c.fillText('!', x + bw - 32, by + 36); }
    c.textAlign = 'center'; c.font = `700 40px ${SF.cond}`; c.fillStyle = now_ ? '#1b1422' : '#ffffff'; c.fillText(nm, x + bw / 2, by + 92);
    c.font = `600 24px ${SF.sans}`; c.fillStyle = now_ ? '#3a2a10' : 'rgba(220,230,255,.85)'; c.fillText(LNAME[k], x + bw / 2, by + 130);
    c.font = `600 21px ${SF.mono}`; c.fillStyle = now_ ? '#1b1422' : done ? '#5dffa0' : 'rgba(200,210,255,.5)';
    c.fillText(now_ ? `▶ ${LV.elapsed(W.cur)}${W.run > 1 ? ' ×' + W.run : ''}` : done ? `✓ ${hhmm(W.done.end)}` : 'idle', x + bw / 2, by + 168); c.textAlign = 'left';
  });
  // 当前任务卡（最近一次派活）
  const cy = 318, ch = 138; c.fillStyle = SP.card; c.beginPath(); c.roundRect(50, cy, PW - 100, ch, 20); c.fill();
  c.fillStyle = S.awaiting ? '#ffc23a' : '#d97757'; c.beginPath(); c.roundRect(50, cy, 34, ch, [20, 0, 0, 20]); c.fill();
  if (L) {
    const st = L.status === 'running' ? `RUNNING ${LV.elapsed(L)}` : L.status === 'done' ? `DONE in ${LV.elapsed(L)}` : L.status === 'error' ? 'ERROR' : 'LOST';
    c.font = `700 30px ${SF.cond}`; c.fillStyle = '#d97757'; c.fillText(`TASK CARD  ·  ${LNAME[L.by] || 'Dodo'} → ${LNAME[L.role]}`, 110, cy + 32);
    c.font = `700 50px ${SF.sans}`; c.fillStyle = '#1b1422'; c.fillText(fit(c, L.desc, PW - 230), 110, cy + 82);
    c.font = `600 24px ${SF.mono}`; c.fillStyle = L.status === 'error' ? '#c0283a' : '#7a5a40';
    c.fillText(fit(c, [st, L.model && 'model ' + L.model, L.tok && fmtTok(L.tok) + ' tok', L.bg && 'background'].filter(Boolean).join('  ·  '), PW - 230), 110, cy + 122);
  } else { c.font = `700 44px ${SF.sans}`; c.fillStyle = '#7a5a40'; c.fillText('No task yet · idle office burns 0 tokens', 110, cy + 72); }
  if (S.awaiting) { c.font = `700 26px ${SF.cond}`; c.textAlign = 'right'; c.fillStyle = '#c07a00'; c.fillText('★ AWAITING YOUR CALL', PW - 74, cy + 32); c.textAlign = 'left'; }
  pipeTex.needsUpdate = true;
}

// ---------- 角色姿态（live）----------
function livePose(t) {
  const doze = LV.dozing() && !BUSY.on, busyD = LV.dodoBusy() || LV.running() > 0 || BUSY.on;
  const nap = (k, P) => { if (doze && !mailArm(k, t) && (!PLACE[k] || PLACE[k].place.atDesk)) { P.eyes = 'sleep'; P.armL = .4; P.armR = .4; P.look = [0, -.4]; P.lean = Math.sin(t * 1.3 + P.x) * .02; } return P; };
  const recent = k => { const W = LW[k]; return W && W.done && LV.now() - W.done.end < 5000; };
  const sad = k => !!LW[k]?.err;
  const idleArms = (P, ph = 0) => { P.armL = .15 + Math.sin(t * .9 + ph) * .04; P.armR = .15 + Math.sin(t * .9 + ph + 1) * .04; P.look = [Math.sin(t * .35 + ph) * .7, .15]; return P; };
  { const s = st('dodo'), P = { t, x: s.x, z: s.z, ry: s.ry, s: SC, eyes: t < dodoHappy ? 'happy' : 'normal', look: LV.S.awaiting ? [Math.sin(t * .6) * .12, -.05] : [Math.sin(t * .7) * .5, .3] };   // 等你拍板：抬头看着屏幕前的 Evan
    if (busyD) { P.armL = .15 + Math.max(0, Math.sin(t * 12)) * .22; P.armR = .15 + Math.max(0, -Math.sin(t * 12)) * .22; } else idleArms(P, 0);
    poseK('dodo', nap('dodo', P), t); }
  { const s = st('mireya'), W = LW.mireya, P = { t, x: s.x, z: s.z, ry: s.ry, s: SC, eyes: recent('mireya') ? 'happy' : sad('mireya') ? 'sad' : 'normal' };
    if (W.run) { const k = (t % 3.2) / 3.2, reach = k > .6 ? Math.sin((k - .6) / .4 * Math.PI) : 0; Object.assign(P, { look: reach > .2 ? [-1, -.4] : [.4, .2], armL: .15 - reach * 1.1, armR: .15 + Math.max(0, Math.sin(t * 10)) * .2, lean: reach * .06 }); } else idleArms(P, 1);
    poseK('mireya', nap('mireya', P), t); }
  { const s = st('cici'), W = LW.cici, sw = Math.sin(t * 9), P = { t, x: s.x, z: s.z, ry: s.ry, s: SC, eyes: recent('cici') ? 'star' : sad('cici') ? 'sad' : (t % 4) < .25 ? 'happy' : 'normal' };
    if (W.run) Object.assign(P, { look: [-.6, .4], armL: -.7 + sw * .45, armR: .2, lift: Math.abs(Math.sin(t * 4.5)) * .05, lean: sw * .03 }); else idleArms(P, 2);
    poseK('cici', nap('cici', P), t); }
  { const s = st('diandian'), K = C('diandian'), W = LW.diandian, bt = .46875, ph = (t / bt) % 1, hit = W.run ? Math.exp(-ph * 7) : 0, wet = sad('diandian');
    const P = { t, x: s.x, z: s.z, ry: s.ry, s: SC, eyes: wet ? 'sad' : W.run || recent('diandian') ? 'happy' : 'normal', sq: 1 - hit * .1, tilt: hit * .14, lift: hit * .04 };
    if (W.run) { P.armL = .2 + Math.max(0, Math.sin(t * 7)) * .35; P.armR = .2 + Math.max(0, Math.sin(t * 7 + 2)) * .35; } else idleArms(P, 3);
    poseK('diandian', nap('diandian', P), t); K.acc.cap.rotation.z = W.run ? Math.sin(t / bt * Math.PI) * .05 : 0; }
  { const s = st('eva'), W = LW.eva, P = { t, x: s.x, z: s.z, ry: s.ry, s: SC, eyes: W.run ? 'code' : sad('eva') ? 'x' : recent('eva') ? 'happy' : 'normal' };
    if (W.run) { P.armL = -.5 + Math.sin(t * 13) * .25; P.armR = -.5 + Math.sin(t * 13 + 1.6) * .25; } else { P.armL = .1; P.armR = .1; P.look = [Math.sin(t * .35) * .7, 0]; }
    if (doze && !mailArm('eva', t)) P.eyes = 'sleep';
    poseK('eva', P, t); }
  { const s = st('grey'), W = LW.grey, a = t * 1.6, P = { t, x: s.x, z: s.z, ry: s.ry, s: SC, eyes: rainAmt > .3 ? 'angry' : W.run ? 'squint' : 'normal' };
    if (W.run || rainAmt > .3) Object.assign(P, { look: [Math.cos(a) * .4, .4], armR: -.6 + Math.sin(a) * .25, armL: .15, lean: Math.sin(a) * .03 }); else Object.assign(P, { look: [Math.sin(t * .3) * .6, .2], armR: -.35, armL: .15 });
    poseK('grey', nap('grey', P), t); }
  { const s = st('size'), m = meterU(), tilt = (m == null ? 0 : clamp(m - .5, -.5, .5) * .6) + Math.sin(t * .9) * .03;   // 天平往「比平常多」那边沉
    const P = { t, x: s.x, z: s.z, ry: s.ry, s: SC, look: [-.8 + tilt * 2, .2], eyes: m != null && m >= 1 ? 'wide' : 'normal', armL: -.3 + Math.sin(t * 6) * (LW.size.run ? .25 : .06), armR: .15 };
    poseK('size', nap('size', P), t);
    DY.balance.beam.rotation.z = tilt; DY.balance.pans.forEach(p => p.rotation.z = -tilt); DY.needle.rotation.z = lerp(1.2, -1.2, m ?? 0); }
  { const s = st('bully'), K = C('bully'), rend = LW.bully.run > 0, br = Math.sin(t * (rend ? 2.6 : 1.7)); poseK('bully', { t, x: s.x, y: .5, z: s.z, ry: s.ry, s: SC, eyes: 'sleep', sq: 1 + br * (rend ? .07 : .045), armL: .5, armR: .5, lean: br * .015 }, t); K.acc.cap.rotation.z = br * .05; }
  { const s = st('xiaoshan'), W = LW.xiaoshan, P = { t, x: s.x, y: .5, z: s.z, ry: s.ry, s: SC, eyes: recent('xiaoshan') || W.run ? 'happy' : 'normal', look: [.5, -.3], armL: .2 };
    P.armR = W.run ? -.5 - Math.abs(Math.sin(t * 3)) * .3 : -.45; P.lift = W.run ? Math.abs(Math.sin(t * 5)) * .03 : 0;
    poseK('xiaoshan', nap('xiaoshan', P), t); }
  // 参谋席：出方案时敲键盘（屏幕滚它们真实输出的内容）；拿到方案开心一下；没在干就托腮看屏幕
  const aiu = LV.S.aiu || {};
  for (const k of ADVISORS) {
    const s = st(k), W = LW[k], run = W.run > 0, P = { t, x: s.x, y: s.y || 0, z: s.z, ry: s.ry, s: SC, eyes: recent(k) ? 'happy' : sad(k) ? 'sad' : 'normal' };
    if (!run) idleArms(P, k.length);
    PLACE[k] = { place: { atDesk: true }, work: run, I: 1.2 }; P.flat = true;
    poseK(k, nap(k, P), t);
  }
  { const g = aiu.grok; C('grok').ghost?.(!(g && (g.ok || g.grokbot)) && !(LW.grok.run > 0)); }   // 没 XAI key、Grok Bot 也没开：半透明的"候选人"
}

// 二楼参谋席的灯带 / 顶灯：on 0..1 = 开会的亮度，gold 0..1 = Dodo 拍板的金色闪光（颜色基准是场景给的 userData.base）
const _gold = new THREE.Color('#ffd24a'), _white = new THREE.Color('#ffffff'), _tc = new THREE.Color();
function councilGlow(on, gold) { for (const m of [DY.deckStrip, DY.councilLamp]) { if (!m) continue; const b = m.userData.base || _white; _tc.copy(b).multiplyScalar(.35 + .65 * on).lerp(_white, on * .25).lerp(_gold, gold); m.color.copy(_tc); } }
// ---------- 忙碌演示（W 键 / 左上角「Busy demo」按钮）：大家都回工位敲键盘的「演示效果」，不是真的在干活 ----------
// 只动画面：不写 events.jsonl、不出卡片、不调用任何 AI、不碰 token 统计。真实事件照常处理且优先 —— 谁有真活，谁的屏幕 / 标题条 / 进度就按真实状态显示。
// 关掉后一切回到按真实状态：没活的人 20–40 秒后自己回客厅。真要全员干活：命令栏 @全体成员 <任务>。
const BUSY = { on: false, t0: 0, kick: false, nextMail: 0, nextPoke: 0, line: {} };
const BUSY_STAFF = ['mireya', 'cici', 'diandian', 'eva', 'grey', 'xiaoshan', 'size'];
const BUSY_SUBJ = ['DEMO · notes v2', 'DEMO · check this', 'DEMO · frames ready', 'DEMO · new beat', 'DEMO · QA pass?', 'DEMO · copy edit', 'DEMO · build ok'];
function busyToggle(on = !BUSY.on) {
  if (!LIVE) return; BUSY.on = on; BUSY.t0 = liveT; BUSY.kick = on; BUSY.line = {}; BUSYCHIP?.classList.toggle('on', on); window.BUSY_MODE = on;
  if (!on) {   // 关掉：没有真活的人立刻收工 —— 先伸个懒腰（1 秒），再错开 0–2 秒陆续起身回客厅各自的座位；有真活的人留在工位
    BUSY.stretch = {};
    const realD = LV.dodoBusy() || LV.running() > 0 || cmdBusy || !!LV.S.awaiting;
    for (const k of MOVERS) { if (k === 'dodo' ? realD : LW[k]?.run > 0) continue; const S = CROWD.state(k); if (S.dir < 0 || S.waking) { S.waking = false; S.dir = 1; S.leaveAt = Infinity; continue; }   // 还在往工位跑 / 刚被砸醒：直接掉头回客厅
      if (S.dir !== 0 || S.s > 0) continue; const go = liveT + 1.0 + hash(k.length * 3.7 + 1) * 2; S.leaveAt = go; BUSY.stretch[k] = go; }
  }
}
function busyTick(t) {
  if (!BUSY.on) return;
  const atDesk = k => PLACE[k]?.place?.atDesk && !PLACE[k].place.moving;
  if (BUSY.kick) {   // 刚开：Dodo 给不在工位的人一人掷一架（演示用）纸飞机，砸醒、跑回工位
    BUSY.kick = false; BUSY.nextMail = t + 4; BUSY.nextPoke = t + 1;
    for (const k of BUSY_STAFF) if (!(LW[k]?.run > 0) && !atDesk(k)) addMail('dodo', k, 'DEMO · back to work!', false, t);
  }
  if (t >= BUSY.nextMail) {   // 同事之间偶尔传一架演示纸飞机
    BUSY.nextMail = t + 2.6 + hash(Math.floor(t)) * 2.2;
    const L = BUSY_STAFF.filter(atDesk); if (L.length >= 2) { const a = L[Math.floor(hash(t * 1.3) * L.length)], R_ = L.filter(x => x !== a), b = R_[Math.floor(hash(t * 2.7) * R_.length)]; addMail(a, b, BUSY_SUBJ[Math.floor(hash(t * 3.1) * BUSY_SUBJ.length)], false, t); }
  }
  if (t >= BUSY.nextPoke) {   // 粒子球在工位之间穿梭
    BUSY.nextPoke = t + 1.6 + hash(Math.floor(t * 2)) * 1.4;
    const L = BUSY_STAFF.filter(atDesk), k = L[Math.floor(hash(t * 4.7) * L.length)];
    if (k) pokeOrb({ kind: 'tool', who: k, text: `demo · ${LNAME[k]} working`, note: 'demo', prio: 0 });
  }
}
// 一眼看得出是演示：左上角一条粉色虚线框水印 + 左下状态条 / 观景状态条都写 DEMO · BUSY MODE
function busyMark(t) {
  if (!BUSY.on) return;
  const txt = 'DEMO · BUSY MODE  —  demo only, nothing real is running  ·  W to stop';
  ui.save(); ui.font = `700 17px ${FONT.mono}`; const w = ui.measureText(txt).width, x = 16, y0 = 90 * PXK / UIS;   // 左上角、场景切换器那一排正下方（和「Busy demo」按钮挨着）
  ui.globalAlpha = .84 + .12 * Math.sin(t * 3); ui.fillStyle = TONE.dark ? 'rgba(40,8,30,.8)' : 'rgba(255,240,230,.92)'; ui.beginPath(); ui.roundRect(x, y0, w + 44, 34, 17); ui.fill();
  ui.strokeStyle = '#ff6ad0'; ui.lineWidth = 2; ui.setLineDash([8, 6]); ui.stroke(); ui.setLineDash([]);
  ui.fillStyle = TONE.dark ? '#ffc2ea' : '#a0306a'; ui.textBaseline = 'middle'; ui.textAlign = 'left'; ui.fillText(txt, x + 22, y0 + 17); ui.restore();
}
let BUSYCHIP = null;
// ---------- 镜头：默认全景；数字键 1–9 推到某个工位，0 回全景，P 看任务板 ----------
// 近景机位：[看向 x, y, z, 方位角°, 仰角°, 距离]。天花板吊轨在 y=5：近景一律低仰角（相机高度 < 4.6），轨道就落在画框上沿外面，不会横穿画面
// 工位近景：仰角抬到 ~22°，看得见桌上的键盘、手和身后全息屏上滚的代码（相机高度仍 < 4.6，碰不到天花板吊轨）
const FOCUS = { full: FULL, pipe: [-1.1, 3.4, -6.9, 0, 10, 9],
  dodo: [-1.5, 1.7, 5.5, 0, 25, 8.4], mireya: [-5.2, 1.6, -.1, 8, 27, 8.4], cici: [-2.65, 1.5, .3, -6, 27, 8.2], diandian: [.5, 1.6, .05, 0, 27, 8.2], eva: [4.6, 1.8, -.05, 4, 27, 9.2],
  grey: [9.3, 1.5, -4.4, -14, 24, 9], size: [10.3, 1.5, -1.7, -15, 26, 8], xiaoshan: [-8.2, 1.3, 4.95, 15, 26, 7], bully: [8.0, 1.5, 5.5, -10, 22, 9.5], orbs: [5.9, 3.2, -6.3, 12, 14, 5.6], council: [-8.35, 3.15, -6.1, 0, 16, 9.0, 40], councilboard: [9.05, 6.6, -6.75, -19.5, 6, 9.5],
  holo: [2.6, 2.95, -1.0, 0, 10, 7.2],
  kb: [4.6, 1.05, .5, 0, 34, 4.6], lounge: [.8, 1.3, 5.6, 0, 26, 20], mega: [0, 6.85, -7.0, 0, 8, 27.5],
  tokens: [11.0, 2.45, -2.9, -20, 4, 3.3], watch: [10.3, 2.75, -6.9, -6, 4, 5.8] };   // Q：金融团队背墙行情板（只在交易大厅有）   // T：推到 SIZE 的屏 = Token 账本
const KEYS = { 0: 'full', 1: 'dodo', 2: 'mireya', 3: 'cici', 4: 'diandian', 5: 'eva', 6: 'grey', 7: 'xiaoshan', 8: 'bully', p: 'pipe', o: 'orbs', c: 'council', z: 'size', k: 'kb', g: 'lounge', h: 'mega', b: 'councilboard', t: 'tokens' };
let camAim = FOCUS[Q.get('focus')] || FULL, camNow = camAim.slice(), showLog = Q.get('log') !== '0';
// 交互：拖拽 = 左右小幅环绕（±20°，再大相机就绕到侧墙外面了）+ 上下小幅俯仰，松手后慢慢回正；滚轮 = 缩放（留到按 R / 0）；R = 回默认正视角
const VIEW = { az: 0, el: 0, zoom: 1, zoomNow: 1, drag: null };
const typing = e => !!(e.target && e.target.closest && e.target.closest('textarea,input,[contenteditable]'));
function resetView() { camAim = FULL; VIEW.az = VIEW.el = 0; VIEW.zoom = 1; VIEW.drag = null; }
if (LIVE) addEventListener('keydown', e => {
  if (typing(e) || e.metaKey || e.ctrlKey || e.altKey) return;
  const key = e.key.toLowerCase(), k = KEYS[key];
  if (k) { camAim = FOCUS[k]; VIEW.zoom = 1; if (EV_.on) toggleEarthView(false); }
  if (key === 'q' && !e.repeat) {   // Q：行情板 WATCHLIST（纳斯达克 / 标普 / SpaceX / 美光 / 特斯拉 / 英伟达）—— 在别的团队按也行：先换到金融团队再推过去；再按一次回全景
    if (EV_.on) toggleEarthView(false);
    if (SM.cur?.id === 'trading' && camAim === FOCUS.watch) resetView();
    else if (SM.cur?.id === 'trading') { camAim = FOCUS.watch; VIEW.zoom = 1; }
    else goTeam('finance').then(() => { camAim = FOCUS.watch; VIEW.zoom = 1; }).catch(() => { });
  }
  if (key === 'r') resetView();
  if (key === 'j' && !e.repeat) portalJump();                         // J：小克跳进游戏工作室的传送门 → 外星海岸（不在游戏团队就先换过去）
  if (key === 'escape' && PJ?.busy) PJ.cancel();
  if (key === 'l') showLog = !showLog;
  if (key === 's' && !e.repeat) go(SM.next(e.shiftKey ? -1 : 1));   // S：下一个场景（Shift+S 上一个）
  if (key === 'e' && !e.repeat) toggleEarthView(undefined, 'e');       // E：观景窗（不在太空就先切过去）
  if (key === 'f' && !e.repeat) toggleEarthView(undefined, 'f');       // F：地板窗俯视空间站外景（不在太空就先切过去）
  if (key === 'w' && !e.repeat) busyToggle();                         // W：忙碌演示（纯演示，见 BUSY）
  if (key === 'd' && !e.repeat) cycleTeam(e.shiftKey ? -1 : 1);        // D：换团队（行业皮肤：视频 ⇄ 金融；Shift+D 反向）
  if (key === 'escape' && EV_.on && !CARDS?.focused?.()) toggleEarthView(false);
  if (key === 'm' && !e.repeat) { SM.emit('toggleMarkers', null, ENV); EMAP?.cv.classList.toggle('off'); if (EMAP) EMAP.at = 0; }  // M：观景时城市标记 + 小地图开 / 关
});
// ---------- J 键：小克跳进传送门（portaljump.js；外星海岸 tidewater-alien 里按 J 回来）----------
const PJ = LIVE ? makePortalJump(scene) : null;
async function portalJump() {
  if (!PJ || PJ.busy) return;
  fetch('/game/launch').catch(() => { });   // 先把游戏的本地服务叫起来（过场里还会再等它一次）
  if (EV_.on) toggleEarthView(false);
  if (SM.cur?.id !== 'studio') {
    await goTeam('game', { scene: 'studio' }).catch(() => { });
    for (let i = 0; i < 200 && (SM.cur?.id !== 'studio' || switching || TRN.active); i++) await new Promise(r => setTimeout(r, 50));
    if (SM.cur?.id !== 'studio') return;
    await new Promise(r => setTimeout(r, 400));
  }
  PJ.start(liveT, SM.cur.res.viewpoint?.(), cam);
}
// ---------- 观景模式（E 键）：镜头飞到当前场景的观景窗（场景实例给 viewpoint() / setView(u) / viewInfo()），办公室照常运转 ----------
const EV_ = { on: false, u: 0, want: false, mode: 'e' }, _evq = new THREE.Quaternion(), _evp = new THREE.Vector3(), _evc = new THREE.PerspectiveCamera();
// mode：'e' = 左墙大圆舷窗看地球；'f' = 地板天底穹顶窗俯视空间站外景（2026-10-25）。两种共用一套飞行 / 拖拽 / 滚轮 / Esc。
const vpOf = mode => mode === 'f' ? SM.cur.res.viewpointF?.() : SM.cur.res.viewpoint?.();
function toggleEarthView(on, mode = EV_.mode || 'e') {
  if (on === undefined) on = !(EV_.on && EV_.mode === mode);
  if (on && !vpOf(mode)) { if (SMODS.space && TEAM.scenes.includes('space')) { EV_.want = true; EV_.mode = mode; go('space'); } return; }   // 不在太空：先切到太空，转场结束再飞（别的团队没有太空舱：它的场景自己有观景窗就飞那个，没有就不动）
  if (on && EV_.on && EV_.mode !== mode) EV_.u = Math.min(EV_.u, .3);   // E ↔ F 直接换：先退回一点再飞过去
  EV_.on = on; EV_.want = false; if (on) EV_.mode = mode; VIEW.az = VIEW.el = 0; VIEW.zoom = 1;
  document.body.classList.toggle('earthview', on); document.body.classList.toggle('fview', on && mode === 'f');
}
function earthCam(dt) {   // 在全景机位算完之后调用：按进度把镜头从全景飞到观景机位（中途抬高一点，像飘过去）
  if (EV_.want && vpOf(EV_.mode) && !switching && !TRN.active) toggleEarthView(true, EV_.mode);
  const vp = vpOf(EV_.mode), tgt = EV_.on && vp ? 1 : 0;
  if (!vp && EV_.on) toggleEarthView(false);
  EV_.u = clamp(EV_.u + (tgt ? 1 : -1) * dt / 1.3, 0, 1); SM.cur.res.setView?.(EV_.mode === 'f' ? 0 : EV_.u);
  if (EV_.u <= 0 || !vp) return;
  const e = EV_.u * EV_.u * (3 - 2 * EV_.u), asp = CW / CH, upv = vp.up || _Y;
  // 圆窗正前方：距离按画面比例算 —— 玻璃直径 ≈ 画面短边的 74%（加上窗环刚好不出画），任何窗口比例下都大而居中、正圆（镜头正对窗面，不斜看）
  const d = vp.r / (.37 * 2 * Math.tan(vp.fov * D2R / 2) * Math.min(1, asp)) * clamp(VIEW.zoomNow, .8, 1.25);   // 滚轮 = 往前凑 / 往后退一点
  const side = upv.clone().cross(vp.normal).normalize();
  // 拖拽 = 头在窗前小幅挪动（只平移、不转）：近处的窗框跟着动，远处的东西基本不动 —— 真实的视差
  _evc.position.copy(vp.center).addScaledVector(vp.normal, d).addScaledVector(side, VIEW.az / 20 * .32 * vp.r).addScaledVector(upv, -VIEW.el / 14 * .24 * vp.r);
  _evc.up.copy(upv); _evc.lookAt(_evc.position.clone().sub(vp.normal));
  { const T_ = liveT; _evc.position.addScaledVector(side, Math.sin(T_ * .29) * .012 * vp.r).addScaledVector(upv, Math.sin(T_ * .23 + 1) * .01 * vp.r); _evc.rotateZ(Math.sin(T_ * .19) * .004); _evc.rotateY(Math.sin(T_ * .11 + 2) * .003); }   // 舱体极轻的漂移：窗框和倒影跟着慢慢晃（叠加在拖拽之下）
  _evp.copy(cam.position).lerp(_evc.position, e).y += Math.sin(Math.PI * e) * 1.2; _evq.copy(cam.quaternion).slerp(_evc.quaternion, e);
  cam.position.copy(_evp); cam.quaternion.copy(_evq);
  cam.fov = cam.fov + (vp.fov - cam.fov) * e; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
}
const _Y = new THREE.Vector3(0, 1, 0);
// 观景时屏幕边缘一条极简状态条：在跑几个、几张卡等确认、太阳时刻
const EBAR = (() => { if (!LIVE) return null; const st = document.createElement('style'); st.textContent = `body.earthview #dock,body.earthview #scn,body.earthview #pass,body.earthview #team{display:none!important}#ebar{position:fixed;left:50%;top:14px;transform:translateX(-50%);z-index:7;display:none;gap:14px;align-items:center;padding:7px 16px;border-radius:999px;background:rgba(4,10,20,.62);border:1px solid rgba(140,220,255,.28);color:#cfe6ff;font:600 12px Menlo,monospace;backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);white-space:nowrap;pointer-events:none}body.earthview #ebar{display:flex}body.fview #emap,body.fview #ospd,body.fview #oalt{display:none!important}#ebar b{color:#ffd36a;font-weight:700}#ebar .k{opacity:.6}`; document.head.append(st); const el = document.createElement('div'); el.id = 'ebar'; document.body.append(el); return { el, key: '' }; })();
const EMAP = (() => { if (!LIVE) return null; const st = document.createElement('style'); st.textContent = `#emap{position:fixed!important;left:16px!important;top:auto!important;bottom:16px;width:320px!important;height:160px!important;z-index:7;display:none;border-radius:10px;border:1px solid rgba(140,220,255,.35);box-shadow:0 8px 30px rgba(0,0,0,.5);background:#000}body.earthview #emap{display:block}#emap.off{display:none!important}`; document.head.append(st); const cv = document.createElement('canvas'); cv.id = 'emap'; cv.width = 320; cv.height = 160; cv.title = 'Live day / night · our orbit · M to hide'; document.body.append(cv); return { cv, c: cv.getContext('2d'), at: 0 }; })();
// 轨道速度小开关（左下角小地图上方）：Orbit speed ×1 / ×5 / ×20 / ×60，点一下换一档
const OSPD = (() => { if (!LIVE) return null; const st = document.createElement('style'); st.textContent = `#ospd{position:fixed;left:16px;bottom:184px;z-index:7;display:none;font:600 11px Menlo,monospace;color:#cfe6ff;background:rgba(4,10,20,.62);border:1px solid rgba(140,220,255,.3);border-radius:999px;padding:4px 10px;cursor:pointer;user-select:none}body.earthview #ospd{display:block}#ospd:hover{border-color:#8ff0ff}`; document.head.append(st); const b = document.createElement('div'); b.id = 'ospd'; b.title = 'Real orbit = 92.7 min per lap; speeds up the view'; document.body.append(b); b.addEventListener('click', () => { const L = [1, 5, 20, 60], r = SM.cur.res; if (!r.setOrbitSpeed) return; r.setOrbitSpeed(L[(L.indexOf(r.orbitSpeed) + 1) % L.length]); }); return b; })();
// 高度开关（Orbit speed 上面）：Altitude: HIGH（默认，圆窗里看得见整个地球）/ LEO（408 km，窗外一条地平线）
const OALT = (() => { if (!LIVE) return null; const st = document.createElement('style'); st.textContent = `#oalt{position:fixed;left:16px;bottom:214px;z-index:7;display:none;font:600 11px Menlo,monospace;color:#cfe6ff;background:rgba(4,10,20,.62);border:1px solid rgba(140,220,255,.3);border-radius:999px;padding:4px 10px;cursor:pointer;user-select:none}body.earthview #oalt{display:block}#oalt:hover{border-color:#8ff0ff}`; document.head.append(st); const b = document.createElement('div'); b.id = 'oalt'; b.title = 'NEAR ≈ 1,900 km: Earth fills the window (default) · MID ≈ 9,200 km: a huge Earth right outside · HIGH ≈ 20,000 km: the whole disc · LEO = 408 km (ISS): a strip of horizon'; document.body.append(b); b.addEventListener('click', () => { const r = SM.cur.res; if (!r.setAltitude) return; const L = ['near', 'mid', 'high', 'leo']; r.setAltitude(L[(L.indexOf(r.altitude) + 1) % 4]); }); return b; })();
function earthBar() {
  if (OALT) { const a = SM.cur.res.altitude; const tx = a ? `Altitude: ${a.toUpperCase()}` : ''; if (OALT.textContent !== tx) OALT.textContent = tx; }
  if (OSPD) { const n = SM.cur.res.orbitSpeed; const tx = n ? `Orbit speed ×${n}` : ''; if (OSPD.textContent !== tx) OSPD.textContent = tx; }
  if (EMAP) { const has = !!SM.cur.res.drawMap; EMAP.cv.style.visibility = has ? '' : 'hidden'; if (has && performance.now() - EMAP.at > 2000) { EMAP.at = performance.now(); if (!SM.cur.res.drawMap(EMAP.c, 320, 160)) EMAP.at = 0; } }   // 没有小地图的场景（交易大厅）：别留着上一个场景的图   // 角落小地图：真实昼夜 + 比利时 / 重庆 + 轨道（场景画）
  if (!EBAR) return; const run = LV ? LV.running() : 0, pend = CARDS ? CARDS.pending() : 0, aw = !!LV?.S.awaiting;
  const html = `<span>● ${run} running</span><span>${pend ? `<b>${pend} card${pend > 1 ? 's' : ''} to confirm</b>` : '0 cards'}</span>${aw ? '<b>★ awaiting your call</b>' : ''}${BUSY.on ? '<b>DEMO · BUSY MODE</b>' : ''}<span>${(EV_.mode === 'f' ? SM.cur.res.viewInfoF?.() : SM.cur.res.viewInfo?.()) || ''}</span><span class="k">${EV_.mode === 'f' ? 'F / Esc back' : 'M markers · E / Esc back'}</span>`;
  if (html !== EBAR.key) { EBAR.key = html; EBAR.el.innerHTML = html; }
}
if (FILL) {
  UI.style.cursor = 'grab'; UI.style.touchAction = 'none';
  UI.addEventListener('pointerdown', e => { if (e.button !== 0) return; VIEW.drag = { x: e.clientX, y: e.clientY, az: VIEW.az, el: VIEW.el }; UI.setPointerCapture(e.pointerId); UI.style.cursor = 'grabbing'; });
  UI.addEventListener('pointermove', e => { const D = VIEW.drag; if (!D) return; VIEW.az = clamp(D.az - (e.clientX - D.x) * .12, -20, 20); VIEW.el = clamp(D.el + (e.clientY - D.y) * .08, -14, 16); });
  const up = () => { VIEW.drag = null; UI.style.cursor = 'grab'; };
  UI.addEventListener('pointerup', up); UI.addEventListener('pointercancel', up);
  UI.addEventListener('wheel', e => { e.preventDefault(); VIEW.zoom = clamp(VIEW.zoom * Math.exp(e.deltaY * (e.ctrlKey ? .01 : .0009)), .38, 1.35); }, { passive: false });
  UI.addEventListener('dblclick', resetView);
}
function viewTick(dt) {   // 松手后慢慢回正（时间常数 ≈ 1.4 秒）；缩放平滑跟手
  if (!VIEW.drag) { const k = Math.exp(-dt / 1.4); VIEW.az *= k; VIEW.el *= k; }
  VIEW.zoomNow += (VIEW.zoom - VIEW.zoomNow) * (1 - Math.exp(-dt * 8));
}
// 窗口改大小：画布、合成器、相机比例、全景机位、叠加层排版全部跟着变
function onResize() {
  sizeFromWindow(); GL.width = UI.width = CW; GL.height = UI.height = CH;
  R.setSize(CW, CH, false); composer.setSize(CW, CH);
  const wasFull = camAim === FULL; fitFull(); if (wasFull) camNow = FULL.slice();
}
if (FILL) { let rq = 0; addEventListener('resize', () => { cancelAnimationFrame(rq); rq = requestAnimationFrame(onResize); }); window.refit = onResize; }

// ---------- 背墙走马灯：live 时换成真实数字 ----------
function drawTicker() {
  const S = LV.S, u = S.usage || {}, L = S.latest, run = LV.running();
  const txt = `CLAUDE TODAY ${fmtUsd(u.usd)} API-EQ (${fmtRatio(u.ratio)})   ·   RUNNING ${run}   ·   AWAITING YOUR CALL ${S.awaiting ? 1 : 0}   ·   ${L ? `LAST CARD: ${LNAME[L.role]} · ${short(L.desc, 24)}` : 'NO CARDS YET'}   ·   IDLE = 0 TOKENS   ·   `;
  if (txt === tickKey) return; tickKey = txt;
  const cv = DY.ticker.image, c = cv.getContext('2d'), W = cv.width, H = cv.height, TC = SM.cur.mod.labels?.ticker || (TONE.dark ? ['#0a0818', '#7af0ff'] : ['#2a2430', '#ffd24a']);
  c.fillStyle = TC[0]; c.fillRect(0, 0, W, H); c.font = `600 36px ${FONT.mono}`; c.textBaseline = 'middle'; c.fillStyle = TC[1];
  const w = c.measureText(txt).width; for (let x = 10; x < W; x += w) c.fillText(txt, x, H / 2 + 2);
  DY.ticker.needsUpdate = true;
}

// 事件流放在输入栏上面（输入栏是网页元素，按 CSS 像素量出来再换算成设计像素）
const barEl = document.getElementById('bar');
const barReserve = () => barEl && barEl.offsetParent ? Math.max(0, innerHeight - barEl.getBoundingClientRect().top) * PXK / UIS : 0;
// ---------- 一帧（live）----------
function renderLive(t) {
  liveDt = clamp(t - liveT, 0, .1); liveT = t;
  LV.tidy();
  for (const k of [...WORKERS, 'dodo']) LW[k] = LV.work(k);
  for (const a of ACT.splice(0)) {
    if (a.type === 'mail') addMail(a.from, a.to, a.subj, a.gold, t);
    else if (a.type === 'line') scrollLine(SCR, a.who, a.line, a.instant);
    else if (a.type === 'sparkle') dodoHappy = t + 2.5;
    else if (a.type === 'card' && CARDS) {
      const c = a.card; if (c.kind === 'ask' && c.sid && c.sid === LV.S.officeSid) { c.office = true; c.full = window.OFFICE_CHAT?.lastAnswer?.() || ''; }
      c.opts = c.kind === 'ask' ? parseOpts(c.q, c.full) : undefined;
      const r = CARDS.offer(c, { silent: a.silent });
      if (r === 'fly') addMail(c.from, 'camera', c.kind === 'ask' ? `★ ${short(c.q, 26)}` : c.kind === 'handoff' ? `⇢ paste to Grok Bot` : c.kind === 'stock' ? `◆ ${short(c.desc, 26)}` : c.kind === 'gene' ? `🧬 ${short(c.desc, 26)}` : `✓ ${short(c.desc, 26)}`, c.kind === 'ask', t, { card: c });
    } else if (a.type === 'cardResolve' && CARDS) CARDS.resolve(a.sid);
    else if (a.type === 'resolveCard' && CARDS) CARDS.drop?.(a.id);
    else if (a.type === 'poke') pokeOrb(a);
    else if (a.type === 'stockStart') { if (TEAM.id !== 'finance' && TEAMS.finance) goTeam('finance'); }   // 有人开始分析股票：办公室自动换到金融团队
    else if (a.type === 'stockResult') fetchStock(a.sid, a.animate);
    else if (a.type === 'geneStart') { if (TEAM.id !== 'genome' && TEAMS.genome) goTeam('genome'); }   // 有人开始查基因：办公室自动换到基因团队
    else if (a.type === 'geneResult') fetchGene(a.sid, a.animate);
    else if (a.type === 'councilCollect') councilCollect(a.cid);
    else if (a.type === 'decide') {   // Dodo 拍板：高光 + 金色纸飞机飞出屏幕变「决议卡」
      decideAt = t; dodoHappy = t + 3;
      if (CARDS) { const c = a.card, r = CARDS.offer(c, { silent: a.silent }); if (r === 'fly') addMail('dodo', 'camera', `★ DECIDED · ${short(c.s, 22)}`, true, t + .9, { card: c }); }
    }
  }
  // 纸飞机飞到镜头前 → "啪"地展开成卡片
  for (const m of MAILS) if (m.card && !m.landed && t >= m.catch) { m.landed = true; CARDS?.land(m.card); }
  reconcileProps(t); if (LV.S.everOnline) restored = true;
  ORBS.tick(t, liveDt, { dozing: LV.dozing(), occupied: occupiedSpots });
  { const R = LW.orbs, lr = LV.S.lastResearch, recentRes = lr && LV.now() - lr.ts < 9e3; ORBS.setResearch(R.run > 0 || recentRes, R.run > 0 ? short(R.cur.desc, 26) : recentRes ? short(`${lr.tool} ${lr.s}`, 26) : '', spotOf('port')); }
  // 走位：没活 20–40 秒就去客厅；来活了（纸飞机落到手里后）惊醒、跑回工位
  dozeNow = LV.dozing() && !BUSY.on;
  const busyD = LV.dodoBusy() || LV.running() > 0 || cmdBusy || !!LV.S.awaiting || BUSY.on;
  const want = k => k === 'dodo' ? busyD : LW[k]?.run > 0 || BUSY.on;
  busyTick(t);
  CROWD.tick(t, liveDt, want, k => MAILS.some(m => m.to === k && t < m.catch + .35), LV.S.everOnline);
  for (const k of MOVERS) {
    const S = CROWD.state(k), W = LW[k], T = W?.cur;
    const I = k === 'dodo' ? (cmdBusy ? 1.35 : 1) : T && LV.now() - T.start < 12e3 ? 1.55 : hash(k.length * 1.7 + Math.floor(t / 6)) > .62 ? 1.5 : 1;
    PLACE[k] = { place: CROWD.place(k, t), dir: S.dir, wakeU: CROWD.waking(k, t), work: want(k) && S.s <= 0 && S.dir === 0, I };
  }
  PLACE.bully = { place: { atDesk: true }, work: LW.bully.run > 0 || BUSY.on, I: 1 };
  beginFrame(DESK, t);
  livePose(t);
  loungeProps(); endFrame(DESK);
  // 雨云：任何严重出错 → Mr. Grey 头上下雨
  { rainAmt += ((LV.raining() ? 1 : 0) - rainAmt) * Math.min(1, liveDt * 3); const G = C('grey'); G.root.updateMatrixWorld(true); cloud.g.position.copy(G.root.localToWorld(V(0, CH_.grey.h + 1.0, .3))).add(V(Math.sin(t * .8) * .08, 0, 0)); poseCloud(cloud, t, rainAmt * SC * .62, rainAmt > .5, 3.0); }
  updateLiveProps(t);
  drawPipeLive();
  // 二楼参谋席的灯：前沿灯带 + 屏顶灯条。平时暗着；参谋会进行中 = 灯带亮起、慢慢呼吸；Dodo 拍板 = 整排金色闪一下（3 秒淡出）
  { const fl = t >= decideAt ? Math.max(0, 1 - (t - decideAt) / 3.2) : 0, run = ADVISORS.some(k => LW[k]?.run > 0);
    councilGlow(run ? .55 + .25 * Math.sin(t * 3) : .15, fl); if (RIG.named.council) RIG.named.council.intensity = 3 + (run ? 3 : 0) + fl * 12; }
  { const u = (t - decideAt) / 3.2; dodoGlow.material.opacity = u >= 0 && u < 1 ? Math.sin(Math.min(1, u * 4) * Math.PI / 2) * (1 - u) * (SM.cur.mod.labels?.glow ?? (TONE.dark ? .55 : .4)) : 0; dodoGlow.visible = dodoGlow.material.opacity > .005; }
  // 全息屏
  const S = LV.S, aw = !!S.awaiting, u = S.usage || {}, LED = ledger();
  const nmK = TEAM.id === 'video' ? ['mireya', 'cici', 'diandian', 'eva', 'grey', 'xiaoshan'] : ['mireya', 'cici', 'diandian', 'eva', 'grey', 'xiaoshan', 'size', 'bully'];
  const active = nmK.filter(k => LW[k].run > 0).map(k => LNAME[k]);
  FINS.run = TEAM.commands?.stock ? stockRun() : null;
  GENS.run = TEAM.commands?.gene ? geneRunState() : null; if (!!GENS.run !== geneOn) { geneOn = !!GENS.run; SM.emit('geneRun', { on: geneOn }, ENV); }
  const cw = LW.cici; HL.list.cici.mat.uniforms.uMix.value = cw.run ? clamp((LV.now() - cw.cur.start) / 120e3, .05, .95) : cw.done ? 1 : 0;
  if (LW.eva.run) HL.list.eva.mat.uniforms.uScroll.value = (t * .045) % 1;
  // 干活时全息屏飞快滚代码：速度跟敲键盘的力度走；内容按岗位，插着真实任务名
  for (const k of ['dodo', 'mireya', 'cici', 'diandian', 'eva', 'grey', 'xiaoshan', 'bully', 'orbs', ...ADVISORS]) {
    const W = LW[k], pl = PLACE[k], on = k === 'orbs' ? ORBS.research.on : k === 'bully' ? W.run > 0 || BUSY.on : !!(pl && pl.work);
    if (BUSY.on && on && !(W?.run > 0) && t - (BUSY.line[k] ?? -9) > (k === 'eva' ? .22 : .38) && scrollDemo(SCR, k)) BUSY.line[k] = t;   // 演示：没真活的人屏幕滚生成的演示内容（有真活就只滚真实记录）
    if (W?.cur) scrollTask(SCR, k, k === 'bully' ? W.cur.desc.replace('Render · ', '') : W.cur.desc);
    const sp = (k === 'eva' ? 15 : k === 'bully' ? 4 : 8) * (pl?.I || 1) * (pl?.paused ? .25 : 1);
    scrollDrive(SCR, k, k === 'orbs' ? webScroll.material : HL.list[k].mat, liveDt, on, sp);
  }
  webScroll.material.uniforms.uTime.value = t;
  const RB = LW.bully.cur, rs = RB ? (LV.now() - RB.start) / 1000 : 0;
  updateHolos(HL, t, {
    dodo: { running: LV.running(), queue: ORBS.Q.length, active, key: active.join() + LV.running() },
    ...Object.fromEntries(ADVISORS.map(k => [k, advisorHolo(k)])),
    mireya: { card: LW.mireya.run ? Math.floor(t / 2.2) : 0 },
    diandian: { err: !!LW.diandian.err, key: LW.diandian.err ? 1 : 0 },
    grey: { ticks: LW.grey.run ? Math.min(5, Math.floor(t / 1.2) % 7) : LW.grey.done ? 5 : 0 },
    size: { led: LED, key: [u.usd, u.ratio, LED.clock, LED.adv, (u.top || []).map(x => x.usd).join()].join('|') },
    xiaoshan: { likes: 12400 },
    bully: !RB && BUSY.on ? { pct: (t - BUSY.t0) * 1.6 % 100, title: 'RENDER · DEMO', sub: 'BUSY MODE · NOT REAL', key: Math.floor(t * 2) } : RB ? { pct: Math.min(95, 100 * (1 - Math.exp(-rs / 150))), title: `RENDER · ${short(RB.desc.replace('Render · ', ''), 14).toUpperCase()}`, sub: `ELAPSED ${LV.elapsed(RB)}`, key: Math.floor(rs) } : { pct: LW.bully.done ? 100 : 0, title: LW.bully.done ? 'RENDER ✓ DONE' : 'NIGHT SHIFT · IDLE', sub: LW.bully.done ? `AT ${hhmm(LW.bully.done.end || LV.now())}` : 'zzz', key: LW.bully.done ? 1 : 0 },
  });
  // 标题条
  for (const k in CAP) {
    if (k === 'dodo') { const busy = LV.dodoBusy(); drawCap('dodo', aw ? '★' : '▶', aw ? short(S.awaiting.s, 40) : busy ? 'Working on Evan\'s order' : '', aw ? 'YOUR CALL' : '', aw ? '#ffd24a' : '#ff9a4a'); continue; }
    const W = LW[k], e = W.err, T = W.task;
    if (e) drawCap(k, '✗', e.s, '', '#ff4a5a');
    else if (T) drawCap(k, W.run ? '▶' : '✓', T.desc, W.run ? LV.elapsed(T) + (W.run > 1 ? ' ×' + W.run : '') : hhmm(T.end || LV.now()), W.run ? LTINT[k] : '#5dffa0');
    else drawCap(k, '', '', '', '#fff');
  }
  liveToasts(t);
  { const on = new THREE.Color('#3aff8a'), off = new THREE.Color('#0a3a1a'), busy = LV.running() > 0; for (let i = 0; i < 18; i++) DY.leds.setColorAt(i, hash(i + Math.floor(t * (busy ? 8 : 1.5)) * 13) > (busy ? .3 : .6) ? on : off); DY.leds.instanceColor.needsUpdate = true; }
  DY.ticker.offset.x = (t * .04) % 1;
  // 镜头（平滑推拉）
  { const k = 1 - Math.exp(-liveDt / SLOW * 2.5); for (let i = 0; i < 6; i++) camNow[i] += ((camAim[i] ?? 30) - camNow[i]) * k; viewTick(liveDt / SLOW);
    const push = TRN.tick(t);   // 转场：镜头轻推一下再回来
    orbit(camNow[0], camNow[1], camNow[2], camNow[3] + (EV_.on ? 0 : VIEW.az), clamp(camNow[4] + (EV_.on ? 0 : VIEW.el), 4, 80), camNow[5] * (EV_.on ? 1 : VIEW.zoomNow) * (1 - push), camAim[6] || 30);
    earthCam(liveDt / SLOW); PJ?.update(liveT, cam); }   // E 键观景：在全景机位基础上飞到观景窗
  const MI = mailItems({ mail: t }); if (camAim === FULL && VIEW.zoomNow > .7) for (const it of MI.items) if (!it.cam) it.scale = (it.scale ?? 1) * 1.7;   // 全景里纸飞机放大一号，看得清
  updateMega(MEGAS, t, liveMegaData);
  if (DY.loungeSign) DY.loungeSign.visible = camAim === FULL || camAim === FOCUS.lounge || camAim === FOCUS.mega;
  updateMail(MAIL, MI.items, cam.position);
  drawTicker(t);
  SM.update(t, liveDt, ENV); PASS3?.update(t);
  R.info.reset(); composer.render();
  afterRender(t);
  window.STATS = { scene: SM.cur.id, switching: TRN.active, calls: R.info.render.calls, triangles: R.info.render.triangles, geometries: R.info.memory.geometries, textures: R.info.memory.textures, programs: R.info.programs?.length, mails: MAILS.length, orbs: ORBS.state(), queue: ORBS.Q.length, merge: ORBS.MG.on ? ORBS.MG.phase : '' };
  // —— 叠加层 ——
  const ovT0 = performance.now(); ui.setTransform(UIS, 0, 0, UIS, 0, 0); ui.clearRect(0, 0, UW, UH);
  const upd = new Set(), headP = (k, dy = 0) => { const c = CH_[k]; if (!upd.has(k)) { c.C.root.updateMatrixWorld(true); upd.add(k); } return c.C.root.localToWorld(V(0, c.h + dy, 0)); };   // 每个角色每帧只更新一次矩阵（叠加层里会问好几次头顶在哪）
  const full = camAim === FULL && VIEW.zoomNow > .7, big = full ? 15 : 19;
  if (EV_.u > .55) { for (const l of SM.cur.res.labels?.(t) || []) OV.now({ prio: P0, state: 'scene', text: l.text, p: l.p, col: l.col, a: l.a, size: 15 }); earthBar(); return; }   // 观景时只留场景自己的标记（城市，自己摆好位置）+ 顶上的状态条
  ovBegin(t, FULL[5] * .62);
  zzz(headP('bully', -.4), t, LW.bully.run ? 1.35 : 1.1);
  if (LV.dozing() && !BUSY.on) for (const k of ['dodo', 'mireya', 'cici', 'diandian', 'eva', 'grey', 'size', 'xiaoshan']) zzz(headP(k, k === 'eva' ? -.6 : -.2), t + k.length, .8);
  if (LW.diandian.run) notes(headP('diandian', -.1).add(V(.4, 0, 0)), t, .9);
  for (const [p, uu] of MI.poofs) poof(p, uu, .9);
  if (t < dodoHappy) poof(headP('dodo', .2), seg(t, dodoHappy - 2.5, dodoHappy - 1.6), 1.2);
  if (full) for (const k in TAP) if (PLACE[k]?.work && t - TAP[k] < .16) taps(KBPOS[k], (t - TAP[k]) / .16);
  // 名牌（P2）：全景里只挂工位上的人（客厅里 / 路上的不挂，轮播）；推近时镜头看着的那一片都挂（含客厅）
  const hp_ = k => k === 'eva' ? headP(k, -.6) : headP(k, .25);
  if (TAGS) for (const [k, , , txt] of CAST) { const pl = PLACE[k]; if (pl?.work && pl.place.atDesk && k !== 'dodo') continue; if (full && ((pl && !pl.place.atDesk) || (k === 'bully' && !LW.bully.run) || LV.dozing())) continue; tag(ADV_TAG(k) || txt, hp_(k), TAGCOL[k], ADVISORS.includes(k), k); }
  // 粒子球放下的道具 = 工位进度：在干（P1）/ 刚交活 10 秒内（P1）/ 交了很久（P2，跟名牌一起轮播）
  for (const k in LPROP) {
    const P = LPROP[k], W = LW[k]; if (!P.type || !W || ADVISORS.includes(k)) continue; const T = W.task; if (!T) continue;   // 参谋的任务已经写在屏顶标题条上，不再挂标签（免得挤）
    const a = Math.min(1, seg(t, P.t0, P.t0 + .3)), run = P.type === 'cocoon', fresh = t - P.t0 < 10, p = k === 'orbs' ? P.co.g.position.clone().add(V(0, .55, 0)) : hp_(k);
    chip({ who: k, prio: run || fresh ? P1 : P2, rot: run || fresh ? null : 'name', state: run ? 'work' : 'done', title: LNAME[k].toUpperCase(), text: run ? `▶ ${short(T.desc, 26)} · ${LV.elapsed(T)}${W.run > 1 ? ' ×' + W.run : ''}` : `✓ ${short(T.desc, 24)}`, p, col: run ? '#ffb347' : '#5dffa0', a, size: big });
  }
  for (const k in LBAR) { const B = LBAR[k]; if (!B.on) continue; chip({ who: k, prio: P0, state: 'error', title: LNAME[k].toUpperCase(), text: `✗ ${short(LW[k].err.s, 34)}`, p: hp_(k), col: '#ff4a5a', a: Math.min(1, seg(t, B.t0, B.t0 + .3)), size: big }); }
  orbOverlay(t, ORBS.labels(t), ORBS.bursts(t));
  (SM.cur.res.labels?.(t) || []).forEach((l, i) => chip({ who: 'scene:' + i, prio: P1, state: 'scene', text: l.text, p: l.p, col: l.col, a: l.a, size: big }));   // 场景自己的小标签（太空：弹出气闸的卡片）
  if (t - decideAt < 3.2) { const p = headP('dodo', .4), u = (t - decideAt) / 3.2; poof(p, Math.min(1, u * 2), 1.6); chip({ who: 'dodo', prio: P0, state: 'call', title: 'DODO', text: '★ DECIDES', p: hp_('dodo'), col: '#ffd24a', a: Math.min(1, (1 - u) * 3), size: big + 2 }); }
  if (aw) chip({ who: 'dodo', prio: P0, state: 'call', title: 'DODO', text: `★ YOUR CALL · ${short(S.awaiting.s, 24)}`, p: hp_('dodo'), col: '#ffd24a', size: big });   // 等你拍板（P0）
  mailTags(MI.labels, big);
  crowdOverlay(t, headP);
  OV.end(UW, UH); window.OVSTATS = { ...OV.stats };
  busyMark(t);
  // 角标 + 状态 + 事件流
  // 标题和总状态已经在上空的超大屏上了；这里只在左下角（事件流上面）留一行状态
  ui.textAlign = 'left'; ui.textBaseline = 'alphabetic';
  { const off = !S.online, dz = LV.dozing(), txt = off ? '○ OFFLINE · run  dodo  to open the office server' : `● LIVE · AI STAFF OFFICE  ·  ${LV.running()} running  ·  ${dz && !BUSY.on ? 'everyone dozing' : aw ? 'awaiting your call' : LV.dodoBusy() ? 'Dodo working' : 'standing by'}${BUSY.on ? '  ·  DEMO · BUSY MODE (not real)' : ''}`;
    const nl = showLog ? Math.min(3, S.log.length) : 0, yy = UH - 28 - barReserve() - (nl ? nl * 25 + 16 + 10 : 0) - 34;
    ui.font = `600 17px ${FONT.mono}`; const ww = ui.measureText(txt).width; ui.fillStyle = TONE.dark ? 'rgba(10,8,24,.72)' : 'rgba(255,248,236,.85)'; ui.beginPath(); ui.roundRect(28, yy, ww + 32, 32, 16); ui.fill();
    ui.fillStyle = off ? '#ff6a7a' : aw ? (TONE.dark ? '#ffc23a' : '#a86a00') : TONE.dark ? '#5dffa0' : '#1f7a4a'; ui.fillText(txt, 44, yy + 22); }
  if (showLog && S.log.length) {
    ui.font = `600 17px ${FONT.mono}`; const lines = S.log.slice(-3), lw = 560, lh = 25, x0 = 28, y0 = UH - 28 - barReserve() - lines.length * lh - 16;
    ui.fillStyle = TONE.dark ? 'rgba(6,10,26,.72)' : 'rgba(255,248,236,.85)'; ui.beginPath(); ui.roundRect(x0, y0, lw, lines.length * lh + 16, 12); ui.fill();
    lines.forEach((l, i) => { const d = new Date(l.ts); ui.fillStyle = TONE.dark ? 'rgba(200,210,255,.55)' : '#7a6a60'; ui.fillText(`${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`, x0 + 14, y0 + 26 + i * lh); ui.fillStyle = TONE.dark ? l.col : '#2a1e22'; ui.fillText(short(l.text, 44), x0 + 116, y0 + 26 + i * lh); });
  }
  window.OVMS = performance.now() - ovT0;
}
// 超大屏：live 数据
function liveMegaData() {
  const S = LV.S, n = LV.now(), u = S.usage || {}, L = S.latest, d = new Date(n);
  const TS = TEAM.stages;   // 团队包有自己的任务板（太空 / 基因 / 金融 / 游戏）：超大屏的流程条也用它，当前格 = 正在干活的人所在的那一格
  const stage = L ? (TS ? Math.max(0, TS.findIndex(x => x[1] === L.role)) : (L.role === 'eva' ? 2 : L.role === 'bully' ? 5 : Math.max(0, ['orbs', 'mireya', 'cici', 'diandian', 'grey', 'xiaoshan'].indexOf(L.role)))) : -1;
  const pctOf = T => !T ? 0 : T.status === 'running' ? Math.min(95, Math.round(100 * (1 - Math.exp(-(n - T.start) / 240e3)))) : 100;
  const pend = CARDS ? CARDS.pending() : 0, cost = window.OFFICE_CHAT?.costToday?.() || 0;
  return { online: S.online, running: LV.running(), pending: pend, call: S.awaiting ? S.awaiting.s || 'Awaiting your call' : '', done: S.doneToday, clock: hhmm(n), night: TONE.dark, shift: SM.cur.mod.shift, stock: TEAM.commands?.stock ? stockMega() : null, gene: TEAM.commands?.gene ? geneMega() : null,
    cur: L ? { who: LNAME[L.role], desc: L.desc, stage, pct: pctOf(L), elapsed: LV.elapsed(L), status: L.status } : null,
    stages: TS || null,
    council: councilBoard(), ai: aiRows(),
    crew: crewRows(k => { const W = k === 'dodo' ? null : LW[k];
      if (k === 'orbs') { const os = ORBS.state(), m = os.find(o => o.mode !== 'cruise' && o.mode !== 'doze'); return { run: ORBS.research.on || LW.orbs.run > 0, state: ORBS.MG.on ? 'MERGED ◉' : m ? `${m.name.toUpperCase()} ${m.mode.toUpperCase()}` : LV.dozing() ? 'DRIFTING' : 'CRUISING', task: m?.text || LW.orbs.task?.desc || '', pct: 0 }; }
      if (ADVISORS.includes(k)) { const h = advisorHolo(k); return { run: W?.run > 0, state: h.st, stCol: h.stCol, task: W?.task?.desc || h.l1, pct: pctOf(W?.cur || W?.done), err: !!W?.err }; }
      if (k === 'dodo') return { run: busyDodo(), task: busyDodo() ? (cmdBusy ? 'Evan 的命令栏指令' : S.awaiting ? '等你拍板：' + S.awaiting.s : '调度中') : '', pct: 0 }; return { run: W?.run > 0, task: W?.task?.desc || '', pct: pctOf(W?.cur || W?.done), err: !!W?.err }; }),
    tok: { usd: u.usd, ratio: u.ratio ?? null, by: u.usd_by || {}, hours: u.hours || [], hours_avg7: u.hours_avg7 || [], week: u.week || [], avg7: u.avg7 || 0 }, cost: '$' + cost.toFixed(2),
    log: S.log.slice(-7).map(l => ({ text: `${hhmm(l.ts)} ${l.text}`, col: l.col })) };
}
// COUNCIL 板：最近一场参谋会（6 小时内）
function councilBoard() {
  const K = LV.S.councils[LV.S.councils.length - 1]; if (!K || LV.now() - K.start > 6 * 3600e3) return null;
  const rows = {};
  for (const w of [...K.who, ...(K.skip || [])]) {
    const a = K.adv[w] || {}, T = a.tid && LV.S.tasks.get(a.tid);
    if ((K.skip || []).includes(w)) { rows[w] = { st: 'NOT CALLED', stCol: 'rgba(190,205,255,.55)', gist: (LV.S.aiu || {})[w]?.why || '' }; continue; }
    rows[w] = a.st === 'run' ? { st: K.rounds > 1 ? `R${a.r || 1} THINKING` : 'THINKING ▶', stCol: '#ffd24a', gist: T?.last || '…' } : a.st === 'ok' ? { st: `R${a.r || 1} ✓`, stCol: '#5dffa0', gist: a.gist, to: (a.to || []).length ? '→ ' + a.to.map(x => LNAME[x] || 'Dodo').join(', ') : '' } : a.st === 'err' ? { st: 'NO ANSWER', stCol: '#ff6a7a', gist: a.err } : { st: 'WAITING', stCol: 'rgba(190,205,255,.6)', gist: '' };
  }
  const live = Object.values(K.adv).some(a => a.st === 'run');
  return { q: K.q || '(council)', r: K.r || 1, rounds: K.rounds || 1, live, rows, decision: K.decision?.s || '', host: K.says.length ? K.says[K.says.length - 1].s : '' };
}
// 参谋用量：今天调用几次 / 多少 token（拿不到 token 的只显示次数）
function aiRows() {
  const A = LV.S.aiu || {};
  return ADVISORS.map(k => { const a = A[k] || {}, u = a.usage || {}, h = advisorHolo(k), tok = (u.in || 0) + (u.out || 0), gb = k === 'grok' ? (a.grokbot_usage?.calls || 0) : 0;
    return { key: k, name: LNAME[k], col: LTINT[k], st: h.st, stCol: h.stCol, note: k === 'grok' && !a.ok ? (a.grokbot ? 'Grok Bot app online · @grokbot (semi-auto)' : 'needs XAI key · Grok Bot app offline') : h.l1, use: k === 'grok' && !a.ok ? `Bot ${gb}×` : `${u.calls || 0}×${tok ? ' · ' + fmtTok(tok) : ''}` }; });
}
// Token 账本（usage.py 的 /usage + 参谋的 /aiusage）：给 SIZE 的屏、Council 板、走马灯
const fmtUsd = n => n == null ? '—' : n >= 1000 ? '$' + (n / 1000).toFixed(1) + 'k' : n >= 100 ? '$' + n.toFixed(0) : '$' + n.toFixed(2);
const fmtRatio = r => r == null ? 'NO HISTORY' : `${r.toFixed(1)}× USUAL`;
function ledger() {
  const u = LV.S.usage || {}, A = LV.S.aiu || {}, n = LV.now();
  const adv = ADVISORS.map(k => { const a = A[k] || {}, x = a.usage || {}, tok = (x.in || 0) + (x.out || 0); return k === 'grok' && !a.ok ? `Grok Bot ${a.grokbot_usage?.calls || 0}×` : `${LNAME[k]} ${x.calls || 0}×${tok ? ' ' + fmtTok(tok) : ''}`; }).join('  ·  ');
  return { ...u, clock: hhmm(n), hour: new Date(n).getHours(), adv };
}
// SIZE 的天平 / 表针 / 罗盘：今天到现在的花费 ÷ 前 7 天到同一时刻的平均。正中 = 1×（和平常一样），满偏 = 2× 以上；还没有 7 天历史 = 不偏
const meterU = () => { const r = LV.S.usage?.ratio; return r == null ? null : clamp(r / 2, 0, 1); };
const busyDodo = () => LV.dodoBusy() || LV.running() > 0 || cmdBusy || !!LV.S.awaiting;
// 卡片：令牌（dodo 打开时 chat.js 已经存进 localStorage）→ 服务器上的 cards.json；先读完已处理的卡片再开始读事件（免得补读的旧事件又弹一遍）
let CARDS = null;
if (LIVE && !document.getElementById('dock').hidden) {
  let tok = (location.hash.match(/[#&]t=([A-Za-z0-9_\-]{16,})/) || [])[1] || ''; try { tok = tok || window.OFFICE_CHAT?.token || localStorage.getItem('officeToken') || ''; } catch { }
  CARDS = initCards({ token: tok, onFlyBack: c => (archived(c), ACT.push({ type: 'mail', from: 'camera', to: 'dodo', subj: c.kind === 'ask' ? `Evan: ${short(c.answer || 'OK', 24)}` : `✓ Got it · ${short(c.desc, 20)}`, gold: c.kind === 'ask' })) });
  window.OFFICE_CARDS = CARDS;
  CARDS.ready.catch(e => console.error('cards', e)).then(() => LV.start());
} else if (LIVE) LV.start();

// ==========================================================
// 团队包（行业皮肤）：换一家公司 = 换九个工位上的人 + 名字 / 颜色 / 任务板 / 屏幕内容 / 闲聊 / 派活关键词，再换到它的场景（参谋席不动）
// ==========================================================
const snap = o => JSON.parse(JSON.stringify(o));
const LNAME0 = { ...LNAME }, NAME0 = { ...NAME }, TAGCOL0 = { ...TAGCOL }, LTINT0 = { ...LTINT }, LIMB0 = { ...LIMB }, CREW_ROWS0 = snap(CREW_ROWS), LSTAGES0 = snap(LSTAGES);
let TUI = null;
function applyTeamData(T) {
  const O = T.overrides || {}, reset = (m, m0, o) => { for (const k in m) delete m[k]; Object.assign(m, m0, o || {}); };
  reset(LNAME, LNAME0, O.names); reset(NAME, NAME0, O.names); reset(TAGCOL, TAGCOL0, O.tagCol); reset(LTINT, LTINT0, O.tint); reset(LIMB, LIMB0, O.limb);
  for (const k in LIMB) LIMBC[k] = new THREE.Color(LIMB[k]);
  CREW_ROWS.length = 0; for (const r of CREW_ROWS0) CREW_ROWS.push([r[0], (O.names && O.names[r[0]]) || r[1], (O.tint && O.tint[r[0]]) || r[2]]);
  LSTAGES.length = 0; for (const x of (T.stages || LSTAGES0)) LSTAGES.push([...x]);
  setScreenTeam(T.screens || null); setScrollTeam(T.scroll || null); setChatLines(T.chat || null); setCardRoster(O.names ? { names: O.names, jobs: O.jobs, tint: O.tint } : null);
  window.OFFICE_TEAM = T; window.OFFICE_CHAT_HINT?.(T.hint);
  livePipeKey = ''; pipeKey = null; tickKey = ''; for (const k in CAP) CAP[k].txt = ''; for (const k in FACE_LOCAL) delete FACE_LOCAL[k]; BLK.key = '';
  TUI?.setCurrent(T.id); SUI?.setIds(T.scenes);
}
function swapCrew(id) {
  const crew = buildCrew(id);
  for (const k of SLOTS) { const cur = CH_[k], nx = crew[k]; if (cur === nx) continue; scene.remove(cur.C.root); scene.add(nx.C.root); CH_[k] = nx; }
  syncCast(); LPROPS.sketch.visible = false; LPROPS = loungeFor(id);
}
// 金融团队：正在跑的那一次（给全息屏 / 超大屏）
function stockRun() {
  const St = LV?.S.stock; if (!St || !St.running) return null;
  return { sid: St.sid, code: St.code, name: St.name, stage: St.stage, pct: St.pct, elapsed: LV.elapsed({ start: St.start, end: 0 }), stages: St.stages.map(x => ({ ...x, names: (x.who || []).map(w => LNAME[w] || w).join(' + ') })), lines: (St.lines || []).map(l => ({ who: LNAME[l.who] || l.who, s: l.s })), last: St.last };
}
function stockMega() { const run = FINS.run; return { key: (FINS.res?.sid || '') + '|' + FINS.ver, res: FINS.res, run }; }
async function fetchStock(sid, ring = true) {
  try { const r = await fetch(`/stock/result?sid=${encodeURIComponent(sid)}`, { cache: 'no-store' }); if (!r.ok) return; const j = await r.json(); if (!j || !j.code) return;
    FINS.res = j; FINS.ver++; redrawStatic(); if (ring && TEAM.commands?.stock) SM.emit('bell', { code: j.code, name: j.name }, ENV); } catch { }
}
// 基因团队：正在跑的那一次（给全息屏 / 超大屏）+ 最近一次的结果（屏幕 / 上空蛋白全息 / 流动槽地砖）
let geneOn = false;
function geneRunState() {
  const G = LV?.S.gene; if (!G || !G.running) return null;
  return { sid: G.sid, q: G.sym || G.q, stage: G.stage, elapsed: LV.elapsed({ start: G.start, end: 0 }), stages: G.stages.map(x => ({ ...x, names: (x.who || []).map(w => LNAME[w] || w).join(' + ') })), lines: (G.lines || []).map(l => ({ who: LNAME[l.who] || l.who, s: l.s })), last: G.last };
}
function geneMega() { return { key: (GENS.res?.sid || '') + '|' + GENS.ver, res: GENS.res, run: GENS.run }; }
function geneSync(ring = false) { if (TEAM.id !== 'genome') return; const r = GENS.res; SM.emit('protein', { sym: r?.symbol || r?.q || '', structure: r?.structure || null, af: r?.alphafold?.id || '', ring }, ENV); }
let geneReq = 0;
async function fetchGene(sid, ring = true) {
  const my = ++geneReq;   // 打开页面时会补读好几次结果：只认最后一次请求的（不然先发的慢回来会盖掉新的）
  try { const r = await fetch(`/gene/result?sid=${encodeURIComponent(sid)}`, { cache: 'no-store' }); if (!r.ok || my !== geneReq) return; const j = await r.json(); if (!j || !j.sid || my !== geneReq) return;
    GENS.res = j; GENS.ver++; redrawStatic(); geneSync(ring && TEAM.commands?.gene); } catch { }
}
function postTeam(id) {
  let tok = ''; try { tok = window.OFFICE_CHAT?.token || localStorage.getItem('officeToken') || ''; } catch { }
  if (!tok) return; fetch('/cmd/team', { method: 'POST', headers: { 'X-Office-Token': tok, 'Content-Type': 'application/json' }, body: JSON.stringify({ team: id }) }).catch(() => {});
}
function cycleTeam(d) { const L = liveTeams(TEAMS), i = L.indexOf(TEAM.id); if (L.length > 1) goTeam(L[(i + d + L.length * 3) % L.length]); }
applyTeamData(TEAM);
if (TEAM.commands?.stock || LIVE) fetchStock('last', false);   // 屏幕上显示最近一次真实分析的结果（还没分析过就是 NO TICKER YET）
if (TEAM.commands?.gene || LIVE) fetchGene('last', false);    // 基因团队同理（还没查过就是 NO GENE YET；上空是 DNA 双螺旋）

READY_FX = true; applyAvatars(SM.cur);   // 功能层全建好了：按开场场景套上屏幕主题 / 小道具 / 化身

// ==========================================================
// 场景切换：go(id) → 没搭好就分帧搭（不卡帧）→ 这一帧画完旧场景后拷下画面、换上新场景 → 0.8 秒溶解转场
// ==========================================================
const ENV = { live: LIVE, cam, get t() { return liveT; }, get cards() { return CARDS; }, get rig() { return RIG.named; } };
let pendingSwap = null, switching = null;
async function go(id, { instant = false } = {}) {
  if (!SMODS[id] || (id === SM.cur.id && !switching)) return;
  if (!TEAM.scenes.includes(id)) { const t = teamOfScene(TEAMS, id); if (t && t !== TEAM.id) return goTeam(t, { scene: id, instant }); }   // 别的团队的场景：连团队一起换
  const token = { id, t0: performance.now() }; switching = token; SUI?.setCurrent(SM.cur.id, id);
  let e; try { e = await SM.ensure(id); } catch (err) { console.error('scene build failed', id, err); switching = null; SUI?.setCurrent(SM.cur.id); return; }
  if (switching !== token) return;   // 中途又点了别的场景
  pendingSwap = { e, instant: instant || !LIVE, token };
}
// 换团队：先把对方的人和场景准备好（场景已缓存时是瞬切），这一帧画完后在 afterRender 里一起换上 + 百叶翻牌转场 + 公司名片
async function goTeam(id, { scene: sid0 = null, instant = false } = {}) {
  const T = TEAMS[id]; if (!T || T.soon) return;
  if (id === TEAM.id) return sid0 ? go(sid0, { instant }) : undefined;
  const st = sceneStore.get(sceneKey(id)), sid = sid0 && T.scenes.includes(sid0) ? sid0 : st && T.scenes.includes(st) && SMODS[st] ? st : T.defaultScene;
  if (!SMODS[sid]) return;
  const token = { id: sid, team: id, t0: performance.now() }; switching = token; TUI?.setCurrent(TEAM.id, id);
  buildCrew(id); loungeFor(id);
  let e; try { e = await SM.ensure(sid); } catch (err) { console.error('team scene build failed', id, err); switching = null; TUI?.setCurrent(TEAM.id); return; }
  if (switching !== token) return;
  pendingSwap = { e, instant: instant || !LIVE, token, team: id };
}
window.OFFICE_SCENE = { go, goTeam, get team() { return TEAM.id; }, dbg: () => ({ scene, root: SM.cur.root, CH_ }), teams: () => liveTeams(TEAMS), emit: (n, d) => SM.emit(n, d, ENV), res: () => SM.cur.res, earthView: on => toggleEarthView(on), get viewU() { return EV_.u; }, passport: () => PASS3, stamps: () => stampList(), list: () => SCENE_IDS.filter(id => SMODS[id]), get cur() { return SM.cur.id; }, get switching() { return !!switching || TRN.active; }, cache: () => [...SM.cache.keys()], mods: SMODS, info: () => ({ ...R.info.memory, programs: R.info.programs?.length }) };
function afterRender(t) {
  if (!pendingSwap) return; const { e, instant, token, team } = pendingSwap; pendingSwap = null;
  if (team) {   // 换公司
    if (!instant) TRN.begin(t, TEAMS[team].accent, CW, CH, 1);
    if (EV_.on) toggleEarthView(false);
    TEAM = TEAMS[team]; swapCrew(team); applyTeamData(TEAM); SM.activate(e); switching = null;
    if (LIVE) { teamStore.set('officeTeam', team); postTeam(team); if (!instant) TUI?.companyCard(TEAM); if (TEAM.commands?.stock) fetchStock('last', false); }
    geneSync(false);
    window.LAST_SWITCH = window.LAST_TEAM_SWITCH = { team, id: e.id, ms: Math.round(performance.now() - token.t0), build: e.buildMs };
    return;
  }
  if (!instant) TRN.begin(t, e.mod.accent, CW, CH);
  SM.activate(e); switching = null; window.LAST_SWITCH = { id: e.id, ms: Math.round(performance.now() - token.t0), build: e.buildMs };
}
// 换上之后：记住选择、切换器高亮、盖护照章、环境声换轨、预搭下一个
function sceneSwapped(e) {
  if (LIVE) sceneStore.set(sceneKey(TEAM.id), e.id);
  SUI?.setCurrent(e.id); stampScene(e.id); geneSync(false);
  if (SUI?.sound) AMB.play(e.mod);
  SM.prefetch(liveTeams(TEAMS).filter(id => id !== TEAM.id).map(id => TEAMS[id].defaultScene));   // 顺手把别的团队的默认场景也搭好：切团队也是瞬切
}
// 护照：印章贴图（每个场景画一张，DOM 和桌角那本 3D 护照共用）
const STAMPS = {};
function stampCanvas(id) { if (!STAMPS[id]) { const cv = document.createElement('canvas'); cv.width = cv.height = 256; try { SMODS[id].stamp?.draw(cv.getContext('2d'), 256); } catch (err) { console.warn(err); } STAMPS[id] = cv; } return STAMPS[id]; }
const stampURL = id => stampCanvas(id).toDataURL();
const stampList = () => { const P = SUI ? SUI.passport() : {}; return SCENE_IDS.filter(id => SMODS[id] && P[id]).map(id => ({ id, cv: stampCanvas(id) })); };
function stampScene(id) { if (!SUI) return; const r = SUI.stamp(id); if (r) PASS3?.open(liveT, stampList(), id); }
// 「Got it」归档的卡片：让场景演一段（太空 = 从气闸弹出去）。只是动画，数据不动。
function archived(c) { if (c && c.status === 'done' && (c.kind === 'deliver' || c.kind === 'decision')) setTimeout(() => SM.emit('cardArchived', { id: c.id, title: c.desc || c.s || c.title || 'card', kind: c.kind }, ENV), 2100); }
// 桌角护照（功能层，所有场景都在）+ 切换器 UI + 环境声（只在 live 模式）
PASS3 = makePassport3D(scene);
if (LIVE) {
  AMB = makeAmbience();
  SUI = initSceneUI({ ids: SCENE_IDS, mods: SMODS, current: SM.cur.id, onPick: id => go(id), onSound: on => on ? AMB.play(SM.cur.mod) : AMB.stop(), stampURL });
  SUI.setIds(TEAM.scenes);
  TUI = initTeamUI({ ids: TEAM_IDS, teams: TEAMS, current: TEAM.id, onPick: id => goTeam(id) });   // 左上角：团队切换器（比场景切换器高一级）
  window.OFFICE_CHAT_HINT?.(TEAM.hint); postTeam(TEAM.id);   // 让服务器（hook）知道现在是哪个团队
  { const scn = document.getElementById('scn'); if (scn) { BUSYCHIP = document.createElement('div'); BUSYCHIP.className = 'chip'; BUSYCHIP.id = 'busychip'; BUSYCHIP.title = 'W · busy demo (demo only, nothing real runs; real work: @全体成员 in the command bar)'; BUSYCHIP.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="3" y="6" width="18" height="12" rx="2"/><path d="M7 10h2M11 10h2M15 10h2M8 14h8"/></svg>Busy demo'; BUSYCHIP.addEventListener('click', () => busyToggle()); scn.append(BUSYCHIP); } }
  window.OFFICE_BUSY = busyToggle;   // 自测：OFFICE_BUSY(true / false)
  PASS3.show(stampList());
  setTimeout(() => { stampScene(SM.cur.id); SM.prefetch(liveTeams(TEAMS).filter(id => id !== TEAM.id).map(id => TEAMS[id].defaultScene)); }, 1500);
  (window.requestIdleCallback || (f => setTimeout(f, 3000)))(() => { for (const id of liveTeams(TEAMS)) { buildCrew(id); loungeFor(id); } }, { timeout: 4000 });   // 空闲时把别的团队的人也先建好
}
try { TRN.warm(CW, CH); } catch (err) { console.warn('transition warm', err); }

// 性能测量：perf(n) 连渲 n 帧，用 readPixels 强制等 GPU 做完，返回每帧 ms
window.perf = (n = 60, t0 = 3) => { const gl = R.getContext(), px = new Uint8Array(4); render(t0); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const a = performance.now(); for (let i = 0; i < n; i++) { render(t0 + i / 24); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); } return (performance.now() - a) / n; };
window.DUR = 15; window.render = render; render(Q.get('t') ? +Q.get('t') : 3.2); window.READY = true;
// live / demo：自己跑动画循环（≤30 fps）；渲染工具模式下仍由 still.mjs / video.mjs 逐帧调用 render(t)
if (LIVE || DEMO) {
  let last = 0; const T0 = performance.now();
  const FT = window.FRAMES = { buf: [], on: false };   // 自测用：FRAMES.on = true 后每帧记 [时刻, 距上一帧 ms, render() 的 CPU ms]
  const loop = now => { requestAnimationFrame(loop); if (now - last < 31) return; const gap = now - last; last = now; const t = Math.max(0, (now - T0) / 1000) * SLOW; const a = performance.now(); render(DEMO ? t % 15 : t); if (FT.on) { FT.buf.push([Math.round(now), +gap.toFixed(1), +(performance.now() - a).toFixed(2), TRN.active ? 1 : 0]); if (FT.buf.length > 4000) FT.buf.shift(); } };
  requestAnimationFrame(loop);
  if (AUTO) setInterval(() => { const want = nightNow() ? 'neon' : 'day'; if (SM.cur.id !== want) go(want); }, 60e3);   // ?auto=1：7–19 点白天，其余夜班（到点自动转场，不再刷新页面）
}
// 自查：纸飞机航线离全息屏、人、桌子的最小距离（<0 表示穿过去了）
window.audit = () => {
  const out = [];
  const holoBox = Object.entries(HOLO_AT).map(([k, [x, y, z, w, h, ry]]) => ({ k, x, y, z, w, h, ry }));
  const people = CAST.filter(c => c[0] !== 'spider').map(([k, , h]) => { const s = st(k); return { k, x: s.x, z: s.z, y0: s.y || 0, y1: (s.y || 0) + h * SC + .2, r: k === 'bully' ? 1.4 : k === 'eva' ? .85 : k === 'grey' ? .75 : .7 }; });
  for (const m of MAILS) {
    if (!m.curve) continue;   // 飞向镜头的：航线跟着镜头走，不在房间里
    let best = { d: 99 };
    for (let i = 3; i <= 97; i++) {
      const p = m.curve.getPointAt(i / 100);
      for (const b of holoBox) { if ((b.k === m.to || b.k === m.from) && (i < 12 || i > 88)) continue; const c = Math.cos(b.ry), s = Math.sin(b.ry), dx = p.x - b.x, dz = p.z - b.z, lx = dx * c - dz * s, lz = dx * s + dz * c; const ex = Math.max(0, Math.abs(lx) - b.w / 2), ey = Math.max(0, Math.abs(p.y - b.y) - b.h / 2), d = Math.hypot(ex, ey, Math.abs(lz)) - .15; if (d < best.d) best = { d, what: 'holo ' + b.k, u: i / 100 }; }
      for (const q of people) { if (q.k === m.to || q.k === m.from) continue; const dh = Math.hypot(p.x - q.x, p.z - q.z) - q.r, dv = p.y > q.y1 ? p.y - q.y1 : 0; const d = Math.max(dh, dv); if (d < best.d) best = { d, what: 'person ' + q.k, u: i / 100 }; }
      if (p.y < .85 && i > 10 && i < 90) best = { d: p.y - .85, what: 'desk height', u: i / 100 };
    }
    out.push(`${m.id} ${m.from}->${m.to}: min clearance ${best.d.toFixed(2)} m (${best.what} @u=${best.u})`);
  }
  return out;
};
