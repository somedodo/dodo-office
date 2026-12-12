// teams/game-screens.js — 游戏工作室每块屏「显示什么」（长什么样仍由场景的 screen 主题管：Game Studio = Unity 编辑器的深灰窗口 + 选中蓝）。
// 数据一律来自《万象星域》仓库的真实内容（GAMES.snap = /game/state 的快照：分支、最近提交、00 总纲里的里程碑和星球表、最近一次 .app、游览自测报告；
// GAMES.run = 正在跑的那条命令；GAMES.res = 每种命令最近一次的结果）。快照还没到时屏幕写 LOADING，不画假数据。
// 只有两块是装饰：Mika 那块的 REVENANT 头盔线稿 / 上色（Blender 视口的样子）、PATCH-7 那块滚的 C# 示意代码（类名是仓库里真有的那些：ArmorSystem、PlanetRule、MonsterBrain…）。
import { HC as C, HFONT as F } from '../holo3d.js';
import { GAMES } from './game-desk.js';

const TAU = Math.PI * 2, BLUE = '#4d9be6', SEL = '#2c5d87', RED = '#ff3b4f';
const fit = (c, s, w) => { s = String(s ?? ''); if (c.measureText(s).width <= w) return s; const a = [...s]; while (a.length > 1 && c.measureText(a.join('') + '…').width > w) a.pop(); return a.join('') + '…'; };
const runOf = slot => { const R = GAMES.run; if (!R || !R.running || R.stage < 0) return null; const S = R.stages[R.stage]; return S && (S.who || []).includes(slot) ? S : null; };
// Unity 风的标题：顶上一条应用栏黑 + 一个标签页（选中蓝下划线）+ 右边小字
function uhead(c, W, H, title, right, col = BLUE) {
  const s = H * .1, bh = s * 1.7;
  c.fillStyle = 'rgba(25,25,25,.92)'; c.fillRect(0, 0, W, bh);
  c.font = `700 ${s * .82}px ${F.cond}`; c.textBaseline = 'middle'; c.textAlign = 'left';
  const tw = Math.min(W * .62, c.measureText(title).width + s * 1.6);
  c.fillStyle = 'rgba(56,56,56,.95)'; c.fillRect(W * .025, s * .28, tw, bh - s * .28); c.fillStyle = col; c.fillRect(W * .025, s * .28, tw, 3);
  c.fillStyle = '#e8eef6'; c.fillText(fit(c, title, tw - s), W * .025 + s * .8, bh * .58);
  if (right) { c.font = `600 ${s * .58}px ${F.mono}`; c.textAlign = 'right'; c.fillStyle = 'rgba(210,210,210,.8)'; c.fillText(fit(c, right, W * .34), W * .975, bh * .58); c.textAlign = 'left'; }
  return bh + s * .45;
}
const loading = (c, W, H, y0, what) => { c.font = `600 ${H * .065}px ${F.mono}`; c.fillStyle = 'rgba(210,210,210,.6)'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(fit(c, what || 'LOADING · reading ~/我的游戏 …', W * .9), W * .05, y0 + H * .16); };
const days = d => d == null ? '—' : d >= 0 ? `${d} days` : `${-d} days ago`;

export const DRAW = {
  // Dodo：工作室调度图（中间 Dodo，连线到八位成员；正在跑的那一棒亮着，线上有亮点在跑）+ 底下一行当前命令 / 用法
  dodo(c, W, H, s) {
    const R = GAMES.run, live = R && R.running, y0 = uhead(c, W, H, 'STUDIO DISPATCH', live ? `${R.text} · ${R.stage + 1}/${R.stages.length}` : `RUNNING ${s.running ?? 0}`, RED);
    const cx = W * .5, cy = y0 + (H - y0) * .44, Rr = (H - y0) * .36;
    const nodes = [['Selene', 'mireya', RED], ['Theo', 'diandian', '#ffd24a'], ['Rhea', 'size', '#ff9a3a'], ['Mika', 'cici', '#e87d0d'], ['PATCH-7', 'eva', BLUE], ['Hollis', 'grey', '#3cff8a'], ['Juno', 'xiaoshan', '#7cc8b0'], ['Boone', 'bully', '#9fb8ff']];
    const act = live && R.stage >= 0 ? (R.stages[R.stage]?.who || []) : [];
    nodes.forEach(([n, k, col], i) => {
      const a = -Math.PI * .5 + (i - 3.5) * .44, x = cx + Math.cos(a) * Rr * 2.05, y = cy + Math.sin(a) * Rr * .25 + (i % 2 ? Rr * .55 : -Rr * .1) + Rr * .28;
      const on = act.includes(k) || (s.active || []).includes(n);
      c.strokeStyle = on ? col : 'rgba(210,210,210,.22)'; c.lineWidth = on ? 5 : 2.5; c.setLineDash(on ? [] : [6, 8]); c.beginPath(); c.moveTo(cx, cy); c.lineTo(x, y); c.stroke(); c.setLineDash([]);
      if (on) { const u = (s.t * .9 + i * .23) % 1; c.fillStyle = '#fff'; c.beginPath(); c.arc(cx + (x - cx) * u, cy + (y - cy) * u, 6, 0, TAU); c.fill(); }
      c.fillStyle = on ? col : 'rgba(210,210,210,.35)'; c.fillRect(x - 11, y - 11, 22, 22);
      c.font = `600 ${H * .056}px ${F.sans}`; c.textAlign = 'center'; c.fillStyle = on ? '#fff' : 'rgba(210,210,210,.7)'; c.fillText(n, x, y + 28); c.textAlign = 'left';
    });
    c.fillStyle = SEL; c.fillRect(cx - 54, cy - 26, 108, 52); c.strokeStyle = BLUE; c.lineWidth = 3; c.strokeRect(cx - 54, cy - 26, 108, 52);
    c.fillStyle = '#fff'; c.font = `700 ${H * .075}px ${F.cond}`; c.textAlign = 'center'; c.fillText('DODO', cx, cy + 3); c.textAlign = 'left';
    c.font = `600 ${H * .05}px ${F.mono}`; c.fillStyle = 'rgba(210,210,210,.85)';
    c.fillText(fit(c, live ? `▶ ${R.stages[R.stage]?.label || 'STARTING'} · ${R.last || ''}` : 'type  /status · /build · /planet 血月 · /idea …', W * .91), W * .045, H * .94);
  },
  // Selene · 创意总监 · 叙事：THE SEVEN SEALS —— 七颗星 + 万妖星，每颗一行「核心能力」（00 总纲星球表原文）；最近查过的那颗高亮
  mireya(c, W, H, s) {
    const S = GAMES.snap, run = runOf('mireya'), y0 = uhead(c, W, H, 'THE SEVEN SEALS · STORY', run ? 'READING ▶' : '七重封印', RED);
    if (!S) return loading(c, W, H, y0);
    const hl = GAMES.res.planet?.planet?.key, P = S.planets || [], lh = (H * .97 - y0) / Math.max(8, P.length);
    P.forEach((p, i) => { const y = y0 + lh * (i + .55), on = p.key === hl;
      if (on) { c.fillStyle = 'rgba(44,93,135,.75)'; c.fillRect(W * .03, y - lh * .48, W * .94, lh * .96); }
      c.textBaseline = 'middle'; c.textAlign = 'left'; c.font = `700 ${lh * .5}px ${F.sans}`; c.fillStyle = p.key === '万妖' ? RED : '#fff'; c.fillText(`${p.no} ${p.name}`, W * .045, y);
      c.font = `600 ${lh * .42}px ${F.sans}`; c.fillStyle = on ? '#fff' : 'rgba(210,210,210,.8)'; c.fillText(fit(c, p.ability, W * .6), W * .36, y); });
  },
  // Theo · 音效作曲：DAW —— 四条轨道的波形（装饰）+ 播放头；查星球时第一条轨道写这颗星的玩法类型当配乐 brief（总纲原文）
  diandian(c, W, H, s) {
    const run = runOf('diandian'), pl = GAMES.res.planet?.planet, y0 = uhead(c, W, H, 'AUDIO · DAW', run ? 'RECORDING ●' : '♪ 92 BPM', '#ffd24a');
    const tracks = [[pl ? `${pl.name} · mood` : 'Blood Moon · night theme', RED], ['Werewolf howl · foley', '#ffd24a'], ['Portal hum · 30s charge', BLUE], ['MOCHI chirps', '#ff9ec4']];
    const th = (H * .9 - y0) / tracks.length, ph = ((s.t || 0) * .12) % 1;
    tracks.forEach(([n, col], i) => { const y = y0 + i * th;
      c.fillStyle = 'rgba(56,56,56,.85)'; c.fillRect(W * .03, y + 3, W * .22, th - 6); c.font = `600 ${th * .26}px ${F.sans}`; c.fillStyle = '#e8eef6'; c.textBaseline = 'middle'; c.fillText(fit(c, n, W * .2), W * .04, y + th / 2);
      c.fillStyle = 'rgba(40,40,40,.7)'; c.fillRect(W * .26, y + 3, W * .71, th - 6);
      c.strokeStyle = col; c.lineWidth = 2; c.beginPath(); for (let x = 0; x < W * .7; x += 4) { const u = x / (W * .7), a = Math.abs(Math.sin(u * 40 + i * 2) * Math.sin(u * 7 + i) + Math.sin(u * 91 + i * 5) * .3) * (run && i === 0 ? 1 : .7); c.moveTo(W * .265 + x, y + th / 2 - a * th * .36); c.lineTo(W * .265 + x, y + th / 2 + a * th * .36); } c.stroke(); });
    c.fillStyle = '#fff'; c.fillRect(W * .26 + ph * W * .71, y0, 2, H * .9 - y0);
    c.font = `600 ${H * .045}px ${F.mono}`; c.fillStyle = 'rgba(210,210,210,.7)'; c.fillText(fit(c, pl ? `brief: ${pl.type}` : 'waveforms are illustrative · brief comes from /planet', W * .94), W * .03, H * .955);
  },
  // Rhea · 关卡设计：星球路线图 —— 七颗星绕着中间被封的万妖星（名字、顺序取自总纲），血月星打勾；底下一行「出口门」（最近一次 /planet 的结果）
  size(c, W, H, s) {
    const S = GAMES.snap, run = runOf('size'), y0 = uhead(c, W, H, 'LEVEL · PLANET ROUTE', run ? 'MAPPING ▶' : 'BLOCKOUT', '#ff9a3a');
    if (!S) return loading(c, W, H, y0);
    const P = (S.planets || []).filter(p => p.key !== '万妖'), cx = W * .5, cy = y0 + (H * .86 - y0) * .5, rx = W * .38, ry = (H * .86 - y0) * .4;
    c.strokeStyle = 'rgba(77,155,230,.25)'; c.lineWidth = 1; for (let x = 0; x < W; x += W / 16) { c.beginPath(); c.moveTo(x, y0); c.lineTo(x, H * .88); c.stroke(); }
    const pos = P.map((p, i) => { const a = -Math.PI / 2 + i / P.length * TAU; return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]; });
    c.strokeStyle = 'rgba(210,210,210,.35)'; c.setLineDash([6, 6]); c.lineWidth = 2; c.beginPath(); pos.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath(); c.stroke(); c.setLineDash([]);
    const hl = GAMES.res.planet?.planet?.key;
    P.forEach((p, i) => { const [x, y] = pos[i], first = i === 0; c.fillStyle = first ? RED : p.key === hl ? BLUE : '#6b6f78'; c.beginPath(); c.arc(x, y, H * .045, 0, TAU); c.fill(); if (p.key === hl) { c.strokeStyle = '#fff'; c.lineWidth = 3; c.stroke(); }
      c.font = `700 ${H * .05}px ${F.sans}`; c.fillStyle = '#fff'; c.textAlign = 'center'; c.fillText(p.name + (first ? ' ✓' : ''), x, y + H * .085); c.textAlign = 'left'; });
    c.fillStyle = '#16171a'; c.beginPath(); c.arc(cx, cy, H * .07, 0, TAU); c.fill(); c.strokeStyle = RED; c.lineWidth = 3; c.stroke(); c.fillStyle = RED; c.font = `700 ${H * .05}px ${F.sans}`; c.textAlign = 'center'; c.fillText('🔒 万妖', cx, cy + 2); c.textAlign = 'left';
    c.font = `600 ${H * .045}px ${F.sans}`; c.fillStyle = 'rgba(210,210,210,.85)'; c.fillText(fit(c, GAMES.res.planet ? `exit portal · ${GAMES.res.planet.portal}` : 'exit portals: try /planet 血月', W * .94), W * .03, H * .955);
  },
  // Hollis · QA：最近一次游览自测报告（compare/tour_report.txt 原文）+ 平均帧率
  grey(c, W, H, s) {
    const S = GAMES.snap, run = runOf('grey'), y0 = uhead(c, W, H, 'QA · PLAYTEST', run ? 'TESTING ▶' : S?.qa?.when?.slice(5) || 'STANDBY', '#3cff8a');
    if (!S) return loading(c, W, H, y0);
    const L = S.qa?.lines || [], lh = (H * .84 - y0) / 8, fps = (L.join(' ').match(/avgFps=([\d.]+)/) || [])[1];
    c.font = `600 ${lh * .5}px ${F.mono}`; c.textBaseline = 'middle';
    L.slice(0, 8).forEach((l, i) => { c.fillStyle = /fps|grounded|respawn/.test(l) ? '#d2d2d2' : 'rgba(210,210,210,.6)'; c.fillText(fit(c, l, W * .92), W * .04, y0 + lh * (i + .5)); });
    c.font = `700 ${H * .09}px ${F.cond}`; c.fillStyle = '#3cff8a'; c.fillText(fps ? `AVG ${fps} FPS ✓` : 'NO REPORT', W * .04, H * .92);
    c.font = `600 ${H * .045}px ${F.mono}`; c.fillStyle = 'rgba(210,210,210,.6)'; c.textAlign = 'right'; c.fillText('tour_report.txt', W * .96, H * .92); c.textAlign = 'left';
  },
  // Juno · 制作人 · 排期（竖屏平板）：离下一个里程碑还有几天 + 里程碑列表（00 总纲 §5 原文）
  xiaoshan(c, W, H, s) {
    const S = GAMES.snap, run = runOf('xiaoshan');
    c.strokeStyle = '#7cc8b0'; c.lineWidth = 6; c.beginPath(); c.roundRect(10, 10, W - 20, H - 20, 26); c.stroke();
    c.font = `700 ${W * .1}px ${F.cond}`; c.fillStyle = '#e8eef6'; c.textBaseline = 'alphabetic'; c.textAlign = 'left'; c.fillText(run ? 'SCHEDULING…' : 'MILESTONES', 30, 72);
    if (!S) { c.font = `600 ${W * .06}px ${F.mono}`; c.fillStyle = 'rgba(210,210,210,.6)'; c.fillText('loading…', 30, 130); return; }
    const nx = S.next;
    if (nx) { c.fillStyle = 'rgba(44,93,135,.8)'; c.fillRect(26, 92, W - 52, H * .26);
      c.font = `800 ${W * .3}px ${F.cond}`; c.fillStyle = '#fff'; c.fillText(String(nx.days), 40, 92 + W * .3); const nw = c.measureText(String(nx.days)).width; c.font = `700 ${W * .075}px ${F.cond}`; c.fillText('DAYS', 52 + nw, 92 + W * .28);
      c.font = `600 ${W * .062}px ${F.sans}`; c.fillStyle = '#cfe3f7'; c.fillText(fit(c, `to ${nx.key} · ${nx.date}`, W - 80), 40, 92 + H * .23); }
    let y = 92 + H * .26 + W * .12;
    for (const m of (S.milestones || []).slice(0, 5)) { c.font = `700 ${W * .065}px ${F.sans}`; c.fillStyle = m.done ? '#3cff8a' : nx && m.key === nx.key ? BLUE : '#e8eef6'; c.fillText(fit(c, `${m.done ? '✓' : '○'} ${m.key} ${m.name || ''}`, W - 92), 30, y);
      c.font = `600 ${W * .052}px ${F.mono}`; c.fillStyle = 'rgba(210,210,210,.7)'; c.fillText(fit(c, `${m.date}${m.done ? '' : ' · ' + days(m.days)}`, W - 108), 46, y + W * .07); y += W * .17; }
  },
  // Boone · 构建打包：最近一次打好的 .app（名字、大小、时间）+ 之后又提交了几个；没活时 zzz；翻产物那一段是进度条
  bully(c, W, H, s) {
    const S = GAMES.snap, run = runOf('bully'), y0 = uhead(c, W, H, run ? 'BUILD FARM · SCANNING' : 'BUILD FARM', run ? '▶' : 'zzz', '#9fb8ff');
    if (run) { const u = ((s.t || 0) * .5) % 1; c.strokeStyle = BLUE; c.lineWidth = 4; c.strokeRect(W * .05, y0 + 14, W * .9, H * .2); c.fillStyle = BLUE; c.fillRect(W * .05 + 6, y0 + 20, (W * .9 - 12) * u, H * .2 - 12); }
    if (!S) return loading(c, W, H, run ? y0 + H * .28 : y0);
    const a = S.app, y = run ? y0 + H * .3 : y0;
    if (!a) { loading(c, W, H, y, 'no .app built yet'); return; }
    c.textBaseline = 'middle'; c.font = `700 ${H * .1}px ${F.sans}`; c.fillStyle = '#fff'; c.fillText(fit(c, a.name, W * .9), W * .05, y + H * .1);
    c.font = `600 ${H * .075}px ${F.mono}`; c.fillStyle = '#cfe3f7'; c.fillText(fit(c, `${a.size_mb} MB · ${a.when} · v${a.ver}`, W * .9), W * .05, y + H * .24);
    c.font = `700 ${H * .085}px ${F.cond}`; c.fillStyle = S.since_build ? '#ffd24a' : '#3cff8a'; c.fillText(S.since_build ? `${S.since_build} COMMIT${S.since_build > 1 ? 'S' : ''} NOT IN THE BUILD` : 'BUILD IS UP TO DATE ✓', W * .05, y + H * .39);
  },
};

// Mika · 技术美术：Cici 那块屏的「线稿 → 彩稿」= Blender 视口里的 REVENANT 头盔：线框（左上往右下擦过去）→ 实体着色（象牙白甲片、黑内衬、两道红眼缝、额头红环）
export function drawCici(c, W, H, color) {
  c.fillStyle = 'rgba(48,48,48,.92)'; c.fillRect(0, 0, W, H);
  const s = H * .1; c.fillStyle = 'rgba(25,25,25,.95)'; c.fillRect(0, 0, W, s * 1.5); c.font = `700 ${s * .7}px ${F.cond}`; c.fillStyle = '#e87d0d'; c.textBaseline = 'middle'; c.fillText(color ? 'BLENDER · REVENANT_v5 · SOLID' : 'BLENDER · REVENANT_v5 · WIREFRAME', W * .03, s * .78);
  c.strokeStyle = 'rgba(255,255,255,.06)'; c.lineWidth = 1; for (let x = 0; x < W; x += W / 20) { c.beginPath(); c.moveTo(x, s * 1.5); c.lineTo(x, H); c.stroke(); } for (let y = s * 1.5; y < H; y += W / 20) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
  c.strokeStyle = '#c8322f'; c.lineWidth = 2; c.beginPath(); c.moveTo(0, H * .86); c.lineTo(W, H * .86); c.stroke();
  const cx = W * .5, cy = H * .56, R = H * .3;
  const helmet = () => { c.beginPath(); c.moveTo(cx - R * .95, cy + R * .55); c.quadraticCurveTo(cx - R * 1.08, cy - R * .5, cx - R * .5, cy - R * .92); c.quadraticCurveTo(cx, cy - R * 1.12, cx + R * .5, cy - R * .92); c.quadraticCurveTo(cx + R * 1.08, cy - R * .5, cx + R * .95, cy + R * .55); c.quadraticCurveTo(cx, cy + R * .95, cx - R * .95, cy + R * .55); c.closePath(); };
  if (color) {
    const g = c.createLinearGradient(cx - R, cy - R, cx + R, cy + R); g.addColorStop(0, '#f2ecdc'); g.addColorStop(1, '#a9a191'); c.fillStyle = g; helmet(); c.fill();
    c.fillStyle = '#1b1c20'; c.beginPath(); c.moveTo(cx - R * .7, cy - R * .02); c.lineTo(cx + R * .7, cy - R * .02); c.lineTo(cx + R * .55, cy + R * .4); c.lineTo(cx - R * .55, cy + R * .4); c.closePath(); c.fill();
    c.fillStyle = '#ff1e2e'; c.shadowColor = '#ff1e2e'; c.shadowBlur = 14; for (const sx of [-1, 1]) { c.beginPath(); c.moveTo(cx + sx * R * .12, cy + R * .1); c.lineTo(cx + sx * R * .5, cy + R * .04); c.lineTo(cx + sx * R * .44, cy + R * .16); c.lineTo(cx + sx * R * .14, cy + R * .2); c.closePath(); c.fill(); }
    c.beginPath(); c.arc(cx, cy - R * .5, R * .12, 0, TAU); c.lineWidth = R * .05; c.strokeStyle = '#ff1e2e'; c.stroke(); c.shadowBlur = 0;
    c.strokeStyle = '#6b6658'; c.lineWidth = 3; c.beginPath(); c.moveTo(cx + R * .7, cy - R * .8); c.lineTo(cx + R * .95, cy - R * 1.25); c.stroke();
  } else {
    c.strokeStyle = 'rgba(232,238,246,.85)'; c.lineWidth = 2; helmet(); c.stroke();
    for (let i = 1; i < 7; i++) { const u = i / 7; c.beginPath(); c.ellipse(cx, cy - R * .1, R * (1 - Math.abs(u - .5) * .4) * Math.sin(u * Math.PI), R * .95, 0, 0, TAU); c.stroke(); }
    for (let i = -3; i <= 3; i++) { c.beginPath(); c.moveTo(cx - R * .95, cy + i * R * .26); c.lineTo(cx + R * .95, cy + i * R * .26); c.globalAlpha = .45; c.stroke(); c.globalAlpha = 1; }
    c.strokeStyle = '#e87d0d'; c.lineWidth = 3; c.beginPath(); c.moveTo(cx - R * .7, cy - R * .02); c.lineTo(cx + R * .7, cy - R * .02); c.lineTo(cx + R * .55, cy + R * .4); c.lineTo(cx - R * .55, cy + R * .4); c.closePath(); c.stroke();
  }
  c.font = `600 ${s * .5}px ${F.mono}`; c.fillStyle = 'rgba(210,210,210,.7)'; c.fillText(color ? 'BaseColor ivory · Emissive #ff1e2e ×7 · ACES' : 'tools/blender · bpy · 2K bake', W * .03, H * .94);
}
// PATCH-7 · 玩法程序：Eva 那块屏上滚的 C# 示意代码（是代码，不是数据；类名、字段名都是仓库 Galaxy/Assets 里真有的）
export function drawCode(c, W, H) {
  const L = ['public class ArmorSystem : MonoBehaviour {', '  [SerializeField] AbilityDef[] slots = new AbilityDef[7];', '  public bool Equip(AbilityModule m) => slots[m.Slot] == null;', '}', 'public abstract class PlanetRule : ScriptableObject {', '  public abstract void Tick(RunContext ctx, float dt);', '}', 'class BloodmoonRule : PlanetRule { // 16 min: day 6 · dusk 2 · night 8', '  public override void Tick(RunContext ctx, float dt) => clock.Advance(dt);', '}', 'void MonsterBrain.Sense(NoiseEvent n) {', '  if (perception.Hear(n)) intent = MonsterIntent.Investigate;', '}', '// MOCHI reads emotion, never fights', 'mochi.Show(def.emotion); // anger · fear · guard · hunger', 'Extraction.Charge(30f); // portal: monsters converge', 'BloodWingsModule.Glide(vy: -1.5f);', 'GrappleHook.Fire(target);', 'SaveSystem.Write(run.Result);', '[Test] public void Senses_Hear_Through_Walls() { … }'];
  const lh = H / 48; c.font = `600 ${lh * .62}px ${F.mono}`; c.textBaseline = 'middle';
  const kw = /^(public|class|void|abstract|override|if|bool|\[)/;
  for (let i = 0; i < 48; i++) { const y = i * lh + lh / 2, s = L[i % L.length]; c.fillStyle = 'rgba(210,210,210,.35)'; c.fillText(String(i + 1).padStart(3, ' '), W * .03, y); c.fillStyle = s.trim().startsWith('//') ? '#6a9955' : kw.test(s.trim()) ? '#569cd6' : /\(/.test(s) ? '#dcdcaa' : '#d4d4d4'; c.fillText(s, W * .12, y); }
}
export function drawCodeHead(c, W, H) {
  c.fillStyle = 'rgba(25,25,25,.95)'; c.fillRect(0, 0, W, H);
  c.font = `700 ${H * .5}px ${F.cond}`; c.textBaseline = 'middle'; c.fillStyle = '#e8eef6'; c.fillText('ArmorSystem.cs · Galaxy', W * .04, H * .48);
  c.font = `600 ${H * .32}px ${F.mono}`; c.fillStyle = '#3cff8a'; c.textAlign = 'right'; c.fillText('● COMPILED · 0 ERRORS', W * .96, H * .5); c.textAlign = 'left';
  c.fillStyle = BLUE; c.fillRect(W * .04, H * .9, W * .92, 4);
}

// 忙碌演示（W）里屏幕上滚的生成内容（行首都带一个暗色的 · 记号；真活只滚真实记录）+ Unity 控制台配色
export const PAL_GAME = { kw: '#569cd6', str: '#ce9178', num: '#b5cea8', com: '#6a9955', fn: '#dcdcaa', id: '#d4d4d4', ok: '#3cff8a', bad: '#ff5a6a', dim: '#8a8a8a', task: '#ffd24a' };
export const GEN_GAME = (K, pick, num) => {
  const P = ['血月', '丧尸', '恐龙', '机械', '真菌', '末日', '巨构'];
  return {
    bully: () => pick([() => [['zzz… ', K.com], ['nightly ', K.id], [`#${num(100, 999)}`, K.num]], () => [['[', K.id], ['█'.repeat(num(2, 14)), K.ok], ['░'.repeat(num(1, 6)), K.dim], [`] IL2CPP ${num(10, 99)}%`, K.num]], () => [['codesign ', K.fn], ['.app ', K.id], ['✓', K.ok]]])(),
    cici: () => pick([() => [['bpy.ops.', K.kw], ['mesh.bevel', K.fn], [`(segments=${num(1, 4)})`, K.num]], () => [['bake ', K.fn], ['2K normal ', K.id], ['✓', K.ok]], () => [['decimate ', K.fn], [`${num(20, 90)}%`, K.num]]])(),
    orbs: () => pick([() => [['GET ', K.kw], ['ref/', K.fn], [pick(['castle', 'werewolf', 'spider']), K.str], ['  200', K.ok]], () => [['▸ ', K.dim], [pick(['GDC talk', 'level design notes', 'portal mechanics', 'boss telegraph']), K.str]]])(),
    diandian: () => pick([() => [['♪ ', K.kw], ['night theme ', K.str], [`${num(80, 128)} bpm`, K.num]], () => [['foley ', K.fn], [pick(['howl', 'wingbeat', 'portal hum', 'mochi chirp']), K.str]], () => [['mix ', K.kw], [`-${num(12, 18)} LUFS`, K.num]]])(),
    size: () => pick([() => [['blockout ', K.kw], [pick(P), K.str], [' · exit portal', K.id]], () => [['nav mesh ', K.fn], ['rebuilt', K.ok]], () => [['sightline ', K.id], [`${num(8, 40)} m`, K.num]]])(),
    eva: () => pick([() => [['brain.', K.id], ['Sense', K.fn], ['(noise)', K.id]], () => [['// ', K.com], ['state: SUSPICIOUS → ALERT', K.com]], () => [['armor.', K.id], ['Equip', K.fn], [`(slot ${num(0, 6)})`, K.num]]])(),
    mireya: () => pick([() => [['STORY ▸ ', K.kw], [pick(['seal 1 of 7', 'who hired REVENANT?', 'mochi knows why']), K.id]], () => [['(beat)', K.com]], () => [['line ', K.kw], [`v${num(2, 9)}`, K.num]]])(),
    grey: () => pick([() => [['repro ', K.kw], [`${num(3, 5)}/5`, K.num], [' · clipping', K.bad]], () => [['✓ ', K.ok], [pick(['no softlock', 'portal opens', 'glide ok', 'save/load ok']), K.id]], () => [['fps ', K.kw], [String(num(90, 120)), K.num]]])(),
    xiaoshan: () => pick([() => [['P1 ', K.kw], ['2026-12-31', K.str], [' · on track', K.ok]], () => [['standup ', K.id], ['10:00', K.num]], () => [['scope ', K.kw], ['cut 1 feature', K.bad]]])(),
    dodo: () => pick([() => [['⏺ ', K.ok], ['game', K.fn], ['("status")', K.str]], () => [['  ⎿ ', K.dim], ['studio running', K.ok]], () => [['✻ ', K.kw], [pick(['Reading the card…', 'Asking the council…', 'Deciding…']), K.com]]])(),
  };
};
