// codescroll.js — 干活时全息屏上"飞快往上滚的代码/文字"：每个岗位一张 640×1152 的滚动文字纹理（48 行、带语法高亮色），
// 开场画一次；只有该岗位接到新任务（任务标题变了）时才重画一次，把真实任务标题插进去。滚动、正在打字的最后一行、高亮闪行、光标全在着色器里做（holo3d.js 的 uWork/uScrollL…）。
import * as THREE from 'three';

const W = 640, LH = 24, N = 48, H = LH * N;
const K = { kw: '#ff79c6', str: '#ffd24a', num: '#ff9a6a', com: '#8a9ac8', fn: '#7af0ff', id: '#e6ecff', ok: '#5dffa0', bad: '#ff5a6a', dim: '#9fb0e0', task: '#ffe27a' };
let seed = 1; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, pick = a => a[Math.floor(rnd() * a.length)], num = (a, b) => Math.floor(a + rnd() * (b - a));
const IDS = ['shots', 'frame', 'card', 'clip', 'queue', 'mail', 'agent', 'token', 'scene', 'cover', 'render', 'state'], FNS = ['render', 'audit', 'dispatch', 'loadEp', 'mixDown', 'makeCard', 'qa.check', 'bully.queue', 'emit', 'retry', 'pipe', 'fold'];
const PROPS = ['fps', 'glow', 'ok', 'retries', 'width', 'bpm', 'lufs', 'frames'];
const CMT = ['title card: 3 sec', 'keep it under 1080', 'orbs found 12 hits', 'Mr. Grey says: fix', 'cache warm', 'do not ship on Friday', 'Dodo: one task, one agent'];

// 每个岗位的一行：[[文字, 颜色], …]
const GEN = {
  eva: () => pick([
    () => [['const ', K.kw], [pick(IDS), K.id], [' = await ', K.kw], [pick(FNS), K.fn], ['(', K.id], [`"ep${num(1, 12)}.json"`, K.str], [');', K.id]],
    () => [['if ', K.kw], [`(${pick(IDS)}.${pick(PROPS)} > `, K.id], [String(num(2, 999)), K.num], [') {', K.id]],
    () => [['  ', K.id], [pick(FNS), K.fn], [`(${pick(IDS)}, { ${pick(PROPS)}: `, K.id], [String(num(1, 128)), K.num], [' });', K.id]],
    () => [['}', K.id]],
    () => [['export function ', K.kw], [pick(FNS).replace('.', '_'), K.fn], [`(${pick(IDS)}) {`, K.id]],
    () => [['  return ', K.kw], [`${pick(IDS)}.map(x => x * `, K.id], [String(num(2, 24)), K.num], [');', K.id]],
    () => [['// ' + pick(CMT), K.com]],
    () => [['for ', K.kw], ['(let i = 0; i < ', K.id], [String(num(4, 400)), K.num], ['; i++) ', K.id], [pick(FNS), K.fn], ['(i);', K.id]],
    () => [['import ', K.kw], [`{ ${pick(FNS).split('.')[0]} } `, K.id], ['from ', K.kw], [`"./${pick(IDS)}.js"`, K.str], [';', K.id]],
    () => [['test', K.fn], ['(', K.id], [`"${pick(IDS)} ok"`, K.str], [', () => expect(', K.id], [pick(FNS), K.fn], ['()).toBe(', K.id], [String(num(0, 9)), K.num], ['));', K.id]],
  ])(),
  mireya: () => pick([
    () => [[`SC ${num(1, 40)}. `, K.num], ['INT. AI OFFICE — NIGHT', K.fn]],
    () => [['DODO: ', K.kw], [pick(['(whispers) ship it.', 'one task, one agent.', 'who took my tea?', 'Evan is watching.']), K.id]],
    () => [['EVA: ', K.kw], [pick(['compiling…', 'zero errors. again.', 'beep. done.', 'I never sleep.']), K.id]],
    () => [['(beat)', K.com]],
    () => [['CUT TO:', K.str]],
    () => [['V.O.: ', K.kw], [pick(['It was 3 a.m. in the office.', 'The orbs came back with news.', 'Nobody touched the render.']), K.id]],
    () => [['CICI: ', K.kw], [pick(['more hearts!', 'can I color it?', 'ta-da!']), K.id]],
    () => [['— Mireya draft v', K.com], [String(num(2, 9)), K.num]],
  ])(),
  cici: () => pick([
    () => [['path ', K.kw], [`M ${num(0, 400)} ${num(0, 300)} C ${num(0, 400)} ${num(0, 300)}, ${num(0, 400)} ${num(0, 300)}`, K.num]],
    () => [['fill: ', K.kw], ['#' + num(0x100000, 0xffffff).toString(16), K.str]],
    () => [['brush.size = ', K.id], [String(num(4, 32)), K.num], ['px · crayon', K.com]],
    () => [[`layer ${String(num(1, 12)).padStart(2, '0')} · `, K.id], [pick(['hearts', 'sky', 'Dodo', 'flowers', 'outline']), K.fn], [`  opacity .${num(3, 9)}`, K.num]],
    () => [[`frame ${num(1, 240)} `, K.id], ['✓ inked', K.ok]],
    () => [['stroke: round · ', K.com], [`${num(3, 9)}px`, K.num]],
  ])(),
  diandian: () => pick([
    () => [[`BAR ${String(num(1, 128)).padStart(3, '0')} │ `, K.num], [Array.from({ length: 16 }, () => rnd() > .62 ? 'x' : '.').join(''), K.ok]],
    () => [['KICK ', K.kw], ['▮▯▮▯▮▯▮▯', K.ok], ['  SNARE ', K.kw], ['▯▮▯▮▯▮▯▮', K.fn]],
    () => [['BPM ', K.kw], ['128', K.num], [' · key ', K.id], [pick(['C#m', 'Am', 'F', 'G#']), K.str]],
    () => [[`track ${num(1, 8)} · `, K.id], [pick(['drums', 'melody', 'sfx', 'bass', 'pad']), K.fn], [` · −${num(1, 18)}.${num(0, 9)} dB`, K.num]],
    () => [['LUFS ', K.kw], [`−14.${num(0, 9)}`, K.num], ['  peak −1.0 ✓', K.ok]],
  ])(),
  orbs: () => pick([
    () => [['GET ', K.kw], [`https://www.${pick(['douyin.com/hot', 'tiktok.com/trending', 'youtube.com/feed', 'xiaohongshu.com/explore'])}/${num(100, 999)}`, K.fn], ['  200', K.ok]],
    () => [['▸ ', K.dim], [`"${pick(['Milk-Cola Economics', 'Peak-End Rule', 'A Day of AI Staff', 'Why Time Speeds Up', 'The Dunbar Number', 'Lazy Genius'])}"`, K.str], [`  ♥ ${num(2, 99)}k`, K.num]],
    () => [['crawl depth ', K.id], [String(num(1, 4)), K.num], [` · ${num(8, 120)} links`, K.dim]],
    () => [['found ', K.id], [`${num(1, 24)} hits`, K.ok], [' · saved', K.dim]],
  ])(),
  grey: () => pick([
    () => [['✓ ', K.ok], [pick(['AI-generated label', '#Claude #opus5.5', 'cover 4:3 + 9:16', 'loudness −14 LUFS', 'no real names', 'subtitles in safe zone']), K.id]],
    () => [['✗ ', K.bad], [pick(['subtitle height 520 < 560', 'typo in title', 'missing cover 4:3', 'clip peaks at −0.3 dB']), K.bad]],
    () => [[`check ${num(1, 24)}/24 · `, K.dim], ['PASS', K.ok]],
    () => [[`rule #${num(1, 30)}: `, K.kw], [pick(['trash, never rm -rf', 'ask before posting', 'no money moves', 'call him Evan']), K.id]],
  ])(),
  xiaoshan: () => pick([
    () => [[`[${String(num(8, 23)).padStart(2, '0')}:${pick(['00', '30'])}] `, K.num], [pick(['Douyin', 'TikTok']), K.fn], [` · EP${num(1, 12)}  `, K.id], ['QUEUED', K.str]],
    () => [['#Claude #opus5.5 ', K.fn], ['#' + pick(['economics', 'science', 'history', 'AI']), K.str]],
    () => [['cover 4:3 ', K.id], ['✓', K.ok], ['  9:16 ', K.id], ['✓', K.ok]],
    () => [['AI label ✓ · schedule ', K.id], ['FRI 13:00', K.num]],
    () => [['♥ ', K.bad], [`${num(1, 90)}.${num(0, 9)}k`, K.num], [' · comments ', K.dim], [String(num(10, 900)), K.num]],
  ])(),
  bully: () => pick([
    () => [['frame ', K.id], [`${String(num(1, 4800)).padStart(5, '0')}/4800`, K.num], [`  ${num(18, 30)}.${num(0, 9)} fps`, K.ok], [`  ETA ${num(0, 9)}:${String(num(0, 59)).padStart(2, '0')}`, K.dim]],
    () => [['[', K.id], ['█'.repeat(num(2, 14)), K.fn], ['░'.repeat(num(1, 6)), K.dim], [`] ${num(10, 99)}%`, K.num]],
    () => [['encode h264 crf 18 · chunk ', K.dim], [String(num(1, 64)), K.num]],
    () => [['mux audio ', K.id], ['✓', K.ok], ['  zzz…', K.com]],
  ])(),
};
// 参谋们（样片用；live 里只滚它们真实输出的内容）
const ADV = () => pick([
  () => [['▸ ', K.dim], [pick(['Option A: ship the horizontal cover first', 'Risk: the subtitle sits too low', 'Shorter title tests better', 'Keep the hook under 3 s']), K.id]],
  () => [['✻ ', K.com], [pick(['weighing two options…', 'checking the brief…', 'comparing past hits…']), K.com]],
  () => [['1. ', K.num], [pick(['Lead with the twist', 'Cut the intro to 2 s', 'Use the warm palette']), K.id]],
  () => [['→ ', K.ok], [pick(['recommend: B', 'confidence: medium', 'Dodo decides']), K.ok]],
])();
for (const k of ['gpt', 'gemini', 'qwen', 'grok']) GEN[k] = ADV;
// Dodo（就是正在跟 Evan 干活的这个 Claude Code 会话）：屏幕上滚的是 Claude Code 的工具调用
GEN.dodo = () => pick([
  () => [['⏺ ', K.ok], ['Read', K.fn], [`(${pick(['main.js', 'crowd.js', 'office3d.js', 'plan.md', 'storyboard.md', 'build.sh'])})`, K.id]],
  () => [['⏺ ', K.ok], ['Edit', K.fn], [`(${pick(['main.js', 'scene.js', 'mix.py', 'index.html'])})  `, K.id], [`+${num(1, 40)} −${num(0, 12)}`, K.num]],
  () => [['⏺ ', K.ok], ['Bash', K.fn], ['(', K.id], [pick(['node still.mjs', 'ffmpeg -i out.mp4', 'python3 mix.py', 'node --check main.js', 'ls ~/Desktop']), K.str], [')', K.id]],
  () => [['  ⎿ ', K.dim], [pick(['ok', 'done in 3.2s', '✓ 0 errors', '200 OK', 'saved']), K.ok]],
  () => [['⏺ ', K.ok], ['Agent', K.fn], ['(→ ', K.id], [pick(['Mireya', 'Cici', 'Dot', 'Eva', 'Mr. Grey', 'Hilly']), K.kw], [': ', K.id], [pick(['script v2', 'cover 4:3', 'mix −14 LUFS', 'fix bug', 'QA pass', 'schedule post']), K.str], [')', K.id]],
  () => [['  ⎿ ', K.dim], ['Opus 5.5 · ', K.com], [`${num(2, 90)}k tokens`, K.num]],
  () => [['✻ ', K.kw], [pick(['Thinking…', 'Planning…', 'Checking frames…', 'Self-testing…']), K.com]],
  () => [['⏺ ', K.ok], ['Update Todos', K.fn], ['  ', K.id], [`☒ ${num(1, 5)}  ☐ ${num(0, 4)}`, K.num]],
])();
const TASK = { dodo: d => [['> ' + d, K.task]], eva: d => [['// TASK ▸ ' + d, K.task]], mireya: d => [['SCENE ▸ ' + d, K.task]], cici: d => [['<!-- ' + d + ' -->', K.task]], diandian: d => [['♪ CUE ▸ ' + d, K.task]], orbs: d => [['SEARCH ▸ ' + d, K.task]], gpt: d => [['ASK ▸ ' + d, K.task]], gemini: d => [['ASK ▸ ' + d, K.task]], qwen: d => [['ASK ▸ ' + d, K.task]], grok: d => [['ASK ▸ ' + d, K.task]], grey: d => [['AUDIT ▸ ' + d, K.task]], xiaoshan: d => [['QUEUE ▸ ' + d, K.task]], bully: d => [['JOB ▸ ' + d, K.task]] };
export const SCROLL_ROLES = Object.keys(GEN);
// 团队包（行业皮肤）：换一套「演示时屏幕上滚的生成内容」+ 一套语法高亮配色（金融团队 = 琥珀 / 绿 / 红的终端色）。真活只滚真实记录，不受影响。
const K0 = { ...K }, GEN0 = { ...GEN };
export function setScrollTeam(o) {
  Object.assign(K, K0, o?.pal || {});
  for (const k in GEN0) GEN[k] = GEN0[k];
  if (o?.gen) Object.assign(GEN, o.gen(K, pick, num));
}

function row(ctx, i, segs, band, no = i + 1) {
  const y = i * LH + LH / 2; ctx.clearRect(0, i * LH, W, LH); ctx.textBaseline = 'middle';
  ctx.font = `600 14px Menlo,Monaco,"PingFang SC",monospace`; ctx.fillStyle = 'rgba(150,170,230,.45)'; ctx.fillText(String(no % 10000).padStart(3, ' '), 6, y);
  if (band) { ctx.fillStyle = band; ctx.fillRect(44, i * LH + 1, W - 50, LH - 2); }
  let x = 50; ctx.font = `600 17px Menlo,Monaco,"PingFang SC",monospace`; const cx = [];
  for (const [txt, col] of segs) { ctx.fillStyle = col; ctx.fillText(txt, x, y); for (const ch of txt) { x += ctx.measureText(ch).width; cx.push(Math.min(W, x)); if (x > W) break; } if (x > W) break; }
  return cx;   // 每个字符右边缘的 x（打字机模式：打到第几个字，屏幕就露到哪）
}
function draw(ctx, k, desc) {
  seed = 1 + k.length * 977 + (desc ? desc.length * 31 : 0);
  ctx.clearRect(0, 0, W, H); ctx.textBaseline = 'middle';
  for (let i = 0; i < N; i++) {
    const y = i * LH + LH / 2, segs = desc && i % 16 === 0 ? TASK[k](desc) : GEN[k]();
    ctx.font = `600 14px Menlo,Monaco,"PingFang SC",monospace`; ctx.fillStyle = 'rgba(150,170,230,.45)'; ctx.fillText(String(i + 1).padStart(3, ' '), 8, y);
    let x = 50; ctx.font = `600 17px Menlo,Monaco,"PingFang SC",monospace`;
    if (desc && i % 16 === 0) { ctx.fillStyle = 'rgba(255,226,122,.16)'; ctx.fillRect(44, i * LH + 1, W - 50, LH - 2); }
    for (const [txt, col] of segs) { ctx.fillStyle = col; ctx.fillText(txt, x, y); x += ctx.measureText(txt).width; if (x > W) break; }
  }
}
export function makeScrolls() {
  const S = {};
  for (const k of SCROLL_ROLES) {
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const ctx = cv.getContext('2d'); draw(ctx, k, '');
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.wrapT = THREE.RepeatWrapping; tex.anisotropy = 4;
    S[k] = { cv, ctx, tex, desc: '', pos: Math.random() * N, work: 0 };
  }
  return S;
}
// 任务标题变了才重画（一次几毫秒，平时完全不碰纹理）
export function setTask(S, k, desc) { const R = S[k]; if (!R || R.real || R.desc === desc) return; R.desc = desc; draw(R.ctx, k, desc); R.tex.needsUpdate = true; }
// 每帧：把滚动状态写进材质。speed = 每秒滚几行（随敲键盘的力度变）；work 0..1 渐入渐出
export function drive(S, k, mat, dt, on, speed) {
  const R = S[k]; if (!R || !mat) return;
  R.work += ((on ? 1 : 0) - R.work) * Math.min(1, dt * 3);
  let type;
  if (R.real) {
    R.clock += dt; R.since += dt; if (R.hold > 0) R.hold -= dt; if (R.flash > 0) R.flash = Math.max(0, R.flash - dt / .12);
    // 没人在敲（在客厅 / 路上 / 粒子球没有手）：别让真实记录卡住 —— 直接整行显示（不逐字、不出声）
    if (R.since > 3 && R.typed < R.n) R.typed = R.n;
    if (R.pend.length && R.since > 1) { R.wait += dt; if (R.wait > (NOHANDS.has(k) ? .6 : 6)) { put(R, R.pend.shift(), true); R.wait = 0; } } else R.wait = 0;
    if (R.pend.length > 10) while (R.pend.length > 4) put(R, R.pend.shift(), true);   // 积压太多：老的直接显示，只留最近几行给手打
  }
  if (R.tgt != null) {   // 跟键盘走：每敲一下 bump() 一次 → 往上一行；这一行在两次敲击之间快速"打"出来
    if (R.tgt - R.pos > 6) R.pos = R.tgt - 6;   // 敲太快积压了就直接追上，别越落越远
    R.pos += (R.tgt - R.pos) * Math.min(1, dt * 16);
    type = R.real ? (R.typed >= R.n ? (R.since < 1.5 && R.n ? (R.cx[R.n - 1] + 5) / W : 1.15) : ((R.typed ? R.cx[R.typed - 1] : 44) + 1) / W) : Math.max(0, 1 - (R.tgt - R.pos)) * 1.15;
  } else { if (on) R.pos = (R.pos + dt * speed) % 4800; type = (R.pos % 1) * 1.15; }
  const u = mat.uniforms; u.map3.value = R.tex; u.uWork.value = R.work < .01 ? 0 : R.work; u.uScrollL.value = R.pos % 4800; u.uLines.value = N; u.uType.value = type; if (u.uTypeRow) { u.uTypeRow.value = R.real ? LIFT : 0; u.uBump.value = R.real ? R.flash || 0 : 0; }
}
// 敲下一个键（渲染工具 / 样片模式）：屏幕上的代码往上走一行
export function bump(S, k) {
  const R = S[k]; if (!R) return false;
  if (R.real) return typeKey(S, k, 999).n > 0;
  if (R.tgt == null) R.tgt = R.pos; R.tgt += 1; return true;
}
// ---------- 打字机模式（live，2026-10-25）：每按一下，最底下那一行往前打出 n 个字符；这一行打完，下一下才换行（整屏上移一行） ----------
// 手、声、屏同一个节拍：desk3d 的每一次按下 → typeKey() → 同一帧屏幕多出字符 → keysound 同一帧发声。
// 行的来源（按优先级）：真实记录（pend 队列）→ fill(k)：这个人身上有真活时的一行真实状态（⏳ working · 任务名 · 已用时间）。
// 状态行：打完抬头看屏幕 1–2 秒（hold），再在同一行上重打（刷新时间 / 轮换成「上一条记录」）；真实记录一来就盖掉它、状态行挪到新的最底行
//   —— 屏幕上任何时候最多一行状态，不刷屏、不挤掉真实记录。
// 返回 { n: 这一下打出几个字（0 = 没东西可打）, eol: 这一下刚好打完一行, row: 新起了一行 }
const NOHANDS = new Set(['orbs']);
export function typeKey(S, k, n, fill) {
  const R = S[k], out = { n: 0, eol: false, row: false }; if (!R) return out;
  if (!R.real) { bump(S, k); out.n = 1; return out; }
  R.since = 0;
  n = Math.max(1, Math.round(n * (1 + Math.floor(R.pend.length / 3))));   // 记录积压：一下多打几个字追上
  if (R.typed < R.n) { out.n = Math.min(n, R.n - R.typed); R.typed += out.n; }
  else {
    let L = R.pend.shift(), st = false;
    if (!L && fill && R.hold <= 0) { L = fill(k, R); st = !!L; }
    if (!L) return out;
    if (st && R.bottomStatus) redo(R, L);   // 状态行在同一行上重打（刷新时间）
    else { put(R, L, false); out.row = true; }   // 真实记录来了：盖掉最底下的状态行（状态行永远只占最底下一行，像 Claude Code 底部那行 spinner）
    R.bottomStatus = st; R.wait = 0;
    out.n = Math.min(n, R.n); R.typed = out.n;
  }
  if (out.n) R.flash = 1;   // 屏幕上这一行亮一下（holo3d uBump，约 120 ms 退掉）
  if (R.typed >= R.n) { out.eol = true; if (R.bottomStatus) R.hold = 1.2 + Math.random(); }
  return out;
}
// 现在有没有东西可打（没有 = 手停下来看屏幕）。canFill：这个人身上有没有真活（能打一行真实状态）
export function hasWork(S, k, canFill) { const R = S[k]; return !!(R && R.real && (R.pend.length || R.typed < R.n || (canFill && R.hold <= 0))); }
export const lineInfo = (S, k) => { const R = S[k]; return R && R.real ? { typed: R.typed, n: R.n, count: R.count, pend: R.pend.length, hold: R.hold, status: R.bottomStatus } : null; };

// ---------- 实时模式：屏幕上只显示真实发生的事（hook 记下的每一次工具调用 / 派活 / 交活 / 出错） ----------
// 新的一行先进 pend（排队）；角色每敲一下键盘就从队里取一行写到屏幕最底下、整屏往上走一行。队里没东西 = 手停下来看屏幕。
// LIFT = 1：最底下留一行空，正在打的那一行在倒数第二行（最底下一行在屏幕底边的淡出带里，看不清字）
const VIS = 15, LIFT = 1;
function put(R, L, instant = true) { if (R.bottomStatus) { R.count--; R.bottomStatus = false; }   // 最底下是状态行：直接盖掉
  R.cx = row(R.ctx, R.count % N, L.segs, L.band, R.count + 1); R.n = R.cx.length; R.typed = instant ? R.n : 0; R.count++; R.tex.needsUpdate = true; R.tgt = R.count - VIS + LIFT; }
function redo(R, L) { R.cx = row(R.ctx, (R.count - 1) % N, L.segs, L.band, R.count); R.n = R.cx.length; R.typed = 0; R.tex.needsUpdate = true; }
export function setReal(S) { for (const k in S) { const R = S[k]; Object.assign(R, { real: true, pend: [], count: 0, wait: 0, cx: [], n: 0, typed: 0, clock: 0, since: 9, hold: 0, bottomStatus: false, last: null, task: null }); R.ctx.clearRect(0, 0, W, H); R.tex.needsUpdate = true; R.pos = R.tgt = -VIS + LIFT; } }
export const pending = (S, k) => !!(S[k]?.real && S[k].pend.length);
// 忙碌演示（W）：往屏幕队列里塞一行生成的「演示内容」（行首一个暗色的 · 记号）；队里还有两行以上就不塞（真实记录优先、不挤掉它们）
export function demoLine(S, k) { const R = S[k]; if (!R || !R.real || !GEN[k] || R.pend.length > 1) return false; R.pend.push({ segs: [['· ', K.dim], ...GEN[k]()] }); return true; }
const hms = ts => new Date(ts).toTimeString().slice(0, 8), short = (s, n) => [...s].length > n ? [...s].slice(0, n - 1).join('') + '…' : s;
export const scrollPal = () => K;
// 把一条事件排成屏幕上的一两行
export function pushLine(S, k, e, instant = false) {
  const R = S[k]; if (!R || !R.real) return;
  const L = [];
  if (e.kind === 'tool') { L.push({ segs: [['⏺ ', K.ok], [e.tool, K.fn], ['(', K.id], [e.s || '', K.str], [')', K.id]] }); L.push({ segs: [['  ⎿ ', K.dim], [hms(e.ts) + (e.proj ? ' · ' + e.proj : ''), K.com]] }); }
  else if (e.kind === 'prompt') L.push({ segs: [['> ', K.task], [e.s || '', K.task]], band: 'rgba(255,226,122,.16)' });
  else if (e.kind === 'dispatch') L.push({ segs: [['⏺ ', K.ok], ['Agent', K.fn], ['(→ ', K.id], [e.to, K.kw], [': ' + (e.s || ''), K.str], [')', K.id]] });
  else if (e.kind === 'task') L.push({ segs: [['▶ TASK  ', K.task], [e.s || '', K.task]], band: 'rgba(255,226,122,.16)' });
  else if (e.kind === 'done') L.push({ segs: [['✓ ', K.ok], [e.s || 'done', K.ok]] });
  else if (e.kind === 'error') L.push({ segs: [['✗ ', K.bad], [e.s || 'error', K.bad]], band: 'rgba(255,90,106,.14)' });
  else if (e.kind === 'stop') L.push({ segs: [['✻ ', K.kw], [e.s || 'turn done', K.com]] });
  else if (e.kind === 'ask') L.push({ segs: [['★ ', K.str], [e.s || 'awaiting your call', K.str]], band: 'rgba(255,210,74,.16)' });
  else if (e.kind === 'out') L.push({ segs: [[e.s || '', K.id]] });                       // 参谋真实输出的一行
  else if (e.kind === 'think') L.push({ segs: [[e.s || '', K.com]] });
  else if (e.kind === 'aitool') L.push({ segs: [[e.s || '', K.fn]] });
  else if (e.kind === 'decide') L.push({ segs: [['★ DECIDED  ', K.str], [e.s || '', K.str]], band: 'rgba(255,210,74,.18)' });
  else if (e.kind === 'render') L.push({ segs: [['▶ ', K.ok], ['render ', K.fn], [e.s || '', K.str]] });
  if (e.kind === 'tool' || e.kind === 'aitool') R.last = { s: e.kind === 'tool' ? `${e.tool}(${short(e.s || '', 28)})` : short(e.s || '', 34), ts: e.ts || Date.now() };   // 状态行「上一条记录」用
  if (e.kind === 'prompt' || e.kind === 'task') R.task = { s: e.s || '', ts: e.ts || Date.now() };
  for (const l of L) { if (instant) put(R, l); else R.pend.push(l); }
  if (instant) R.pos = R.tgt;
}
