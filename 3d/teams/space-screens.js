// teams/space-screens.js — 太空团队 Dodo Orbital 每块屏「显示什么」（长什么样仍由场景的 screen 主题管：Orbital Watch = 圆角舱载 HUD、等宽字、青白配色）。
// 任务控制台的味道：GMT 日序时钟、地面轨迹正弦线、遥测曲线、通讯波形、发射倒计时、霍曼转移、Kp 指数柱。
// 数据：命令栏（/iss /launch /neo /sun）的真结果在 space-desk.js 的 SPACES 里（SPACES.run = 正在跑的那条命令，结构和游戏团队的 GAMES.run 一样：stages[i].who 是工位）。
// 这里的屏幕平时画的是「模型 / 示意」：地面轨迹按 ISS 的轨道根数（倾角 51.6°、周期 92.9 分钟）用真实 UTC 时间算出来的近似；Kp、遥测、波形是示意，屏幕角上标 MODEL / SIM，不冒充实时数据。
import { HC as C, HFONT as F } from '../holo3d.js';
import { SPACES } from './space-desk.js';

const TAU = Math.PI * 2, D2R = Math.PI / 180;
const CY = '#8ff0ff', WH = '#eaf6ff', OR = '#ff8a3a', YE = '#ffd36a', GR = '#86ffc0', RD = '#ff6a6a', DIM = 'rgba(170,215,235,.6)', DIM2 = 'rgba(170,215,235,.28)';
const fit = (c, s, w) => { s = String(s ?? ''); if (c.measureText(s).width <= w) return s; const a = [...s]; while (a.length > 1 && c.measureText(a.join('') + '…').width > w) a.pop(); return a.join('') + '…'; };
const p2 = n => String(Math.floor(n)).padStart(2, '0');
const runOf = slot => { const R = SPACES?.run; if (!R || !R.running || !(R.stage >= 0) || !R.stages) return null; const S = R.stages[R.stage]; return S && (S.who || []).includes(slot) ? S : null; };
// GMT 日序时钟（任务控制台的写法：GMT 344 14:22:07）
const now = () => new Date();
const doy = d => Math.floor((Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - Date.UTC(d.getUTCFullYear(), 0, 0)) / 864e5);
const gmt = (d = now(), sec = true) => `GMT ${String(doy(d)).padStart(3, '0')} ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}${sec ? ':' + p2(d.getUTCSeconds()) : ''}`;
const hhmm = d => `${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}Z`;
// 任务控制台标题：左边窄字标题（个人色）+ 右边等宽小字 + 一道细线；返回正文起点 y
function mhead(c, W, H, title, right, col = CY) {
  const s = H * .095;
  c.font = `700 ${s}px ${F.cond}`; c.textBaseline = 'middle'; c.textAlign = 'left'; c.fillStyle = col; c.fillText(fit(c, title, W * .56), W * .065, s * .95);
  if (right) { c.font = `600 ${s * .62}px ${F.mono}`; c.textAlign = 'right'; c.fillStyle = WH; c.fillText(fit(c, right, W * .34), W * .935, s * .95); c.textAlign = 'left'; }
  c.fillStyle = col; c.globalAlpha = .55; c.fillRect(W * .045, s * 1.6, W * .91, 2); c.globalAlpha = 1;
  return s * 1.95;
}
const tag = (c, W, H, s, col = DIM) => { c.font = `600 ${H * .04}px ${F.mono}`; c.fillStyle = col; c.textAlign = 'right'; c.textBaseline = 'middle'; c.fillText(s, W * .955, H * .955); c.textAlign = 'left'; };
// ISS 地面轨迹（近似）：倾角 51.6°、周期 92.9 分钟、地球自转 360°/23.934 h；相位按 UTC 时间走（示意，不是真星历）
const INC = 51.6 * D2R, PER = 92.9 * 60, ROT = TAU / 86164;
function ssp(tSec) { const u = (tSec / PER) * TAU; const lat = Math.asin(Math.sin(INC) * Math.sin(u)); let lon = Math.atan2(Math.cos(INC) * Math.sin(u), Math.cos(u)) - ROT * tSec; lon = ((lon + Math.PI) % TAU + TAU) % TAU - Math.PI; return [lat, lon]; }
const STATIONS_GND = [['WSC', 32.5, -106.6], ['SVAL', 78.2, 15.4], ['MAD', 40.4, -4.2], ['CAN', -35.4, 148.98], ['GOL', 35.4, -116.9]];

export const DRAW = {
  // Dodo · 飞行总监：GO / NO-GO 点名（八个岗位，一行一个；正在干活的那几个是 WORKING，其余 GO）+ 右上 GMT + 底下一行当前命令 / 用法
  dodo(c, W, H, s) {
    const R = SPACES?.run, live = R && R.running, d = now();
    const y0 = mhead(c, W, H, 'FLIGHT · GO / NO-GO', live ? `${R.text || ''} · ${R.stage + 1}/${R.stages?.length || 0}` : gmt(d), OR);
    const rows = [['TRACK', 'bully', 'Otto'], ['ORBIT', 'cici', 'Yuki'], ['COMMS', 'diandian', 'Leo'], ['GNC', 'eva', 'CASE-3'], ['SCIENCE', 'size', 'Noor'], ['CREW', 'mireya', 'Amara'], ['RANGE', 'grey', 'Ingrid'], ['LOG', 'xiaoshan', 'Pip']];
    const act = live && R.stage >= 0 ? (R.stages[R.stage]?.who || []) : [], busy = s.active || [];
    const lh = (H * .86 - y0) / 4, cw = W * .455;
    rows.forEach(([lab, k, nm], i) => {
      const x = W * .045 + (i >= 4 ? cw + W * .0 : 0), y = y0 + lh * (i % 4 + .5), on = act.includes(k) || busy.includes(nm);
      c.fillStyle = on ? 'rgba(255,138,58,.22)' : 'rgba(30,70,100,.35)'; c.fillRect(x, y - lh * .42, cw - W * .02, lh * .84);
      c.font = `700 ${lh * .42}px ${F.cond}`; c.textBaseline = 'middle'; c.fillStyle = WH; c.fillText(lab, x + W * .015, y);
      c.font = `600 ${lh * .3}px ${F.mono}`; c.fillStyle = DIM; c.fillText(nm, x + W * .15, y);
      const st = on ? 'WORKING' : 'GO'; c.font = `700 ${lh * .36}px ${F.mono}`; c.fillStyle = on ? (Math.floor(s.t * 2) % 2 ? OR : YE) : GR; c.textAlign = 'right'; c.fillText(st, x + cw - W * .035, y); c.textAlign = 'left';
    });
    c.font = `600 ${H * .052}px ${F.mono}`; c.fillStyle = DIM;
    c.fillText(fit(c, live ? `▶ ${R.stages?.[R.stage]?.label || 'STARTING'} · ${R.last || ''}` : 'type  /iss · /launch · /neo · /sun …', W * .91), W * .045, H * .93);
  },
  // Amara · 指令长：今天的乘组时间线（甘特图，GMT 小时刻度 + 一根随真实 UTC 走的「现在」竖线）
  mireya(c, W, H, s) {
    const d = now(), run = runOf('mireya'), y0 = mhead(c, W, H, 'CREW TIMELINE · OSTPV', run ? 'PLANNING ▶' : gmt(d, false), '#9fd0ff');
    const h0 = d.getUTCHours() - 3, span = 10, x0 = W * .24, x1 = W * .955, xs = h => x0 + (h - h0) / span * (x1 - x0);
    const rows = [['CDR Okoye', [[1, 3, 'EVA PREP', OR], [5, 7, 'ROBOTICS', '#9fd0ff'], [8, 9, 'EXERCISE', GR]]], ['FE-1', [[0, 2, 'SCIENCE', CY], [3, 4, 'DPC', YE], [5, 8, 'VEGGIE', '#ff9ad6']]], ['FE-2', [[0, 1, 'PMC', YE], [2, 5, 'EVA PREP', OR], [6, 9, 'SLEEP', '#5a6a8a']]], ['GROUND', [[1, 2, 'AOS TDRS', CY], [4, 5, 'REBOOST', RD], [7, 8, 'DPC', YE]]]];
    const lh = (H * .88 - y0 - H * .07) / rows.length;
    c.font = `600 ${H * .04}px ${F.mono}`; c.textBaseline = 'middle';
    for (let h = 0; h <= span; h += 2) { const x = xs(h0 + h); c.fillStyle = DIM2; c.fillRect(x, y0, 1, H * .86 - y0); c.fillStyle = DIM; c.textAlign = 'center'; c.fillText(p2(((h0 + h) % 24 + 24) % 24), x, y0 + H * .025); }
    c.textAlign = 'left';
    rows.forEach(([who, blocks], i) => {
      const y = y0 + H * .07 + lh * (i + .5); c.font = `700 ${lh * .34}px ${F.cond}`; c.fillStyle = WH; c.fillText(who, W * .045, y);
      for (const [a, b, lab, col] of blocks) { const xa = xs(h0 + a), xb = xs(h0 + b); c.fillStyle = col; c.globalAlpha = .28; c.fillRect(xa, y - lh * .32, xb - xa - 3, lh * .64); c.globalAlpha = 1; c.fillRect(xa, y - lh * .32, 3, lh * .64); c.font = `600 ${lh * .26}px ${F.mono}`; c.fillStyle = WH; c.fillText(fit(c, lab, xb - xa - 10), xa + 7, y); }
    });
    const xn = xs(h0 + 3 + d.getUTCMinutes() / 60); c.fillStyle = OR; c.fillRect(xn - 1, y0 + H * .05, 3, H * .82 - y0); c.beginPath(); c.moveTo(xn - 7, y0 + H * .05); c.lineTo(xn + 8, y0 + H * .05); c.lineTo(xn, y0 + H * .075); c.fill();
    tag(c, W, H, 'NOW ' + hhmm(d));
  },
  // Leo · CAPCOM：空地通话 —— 四条通话回路（正在讲的那条亮）+ 一条滚动的语音波形 + TDRS 过境 AOS / LOS 倒计时
  diandian(c, W, H, s) {
    const d = now(), run = runOf('diandian'), y0 = mhead(c, W, H, 'A/G VOICE · CAPCOM', run ? 'ON LOOP ●' : 'S-BAND · KU', '#86ffc0');
    const loops = ['FLIGHT', 'CAPCOM', 'A/G 1', 'A/G 2'], talk = Math.floor(s.t / 3) % 4, lw = W * .21;
    loops.forEach((n, i) => { const x = W * .045 + i * (lw + W * .02), on = i === talk || (run && i === 2); c.strokeStyle = on ? GR : DIM2; c.lineWidth = 2; c.strokeRect(x, y0 + 4, lw, H * .1); c.fillStyle = on ? 'rgba(134,255,192,.2)' : 'transparent'; c.fillRect(x, y0 + 4, lw, H * .1); c.font = `700 ${H * .05}px ${F.mono}`; c.fillStyle = on ? GR : DIM; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(n, x + lw / 2, y0 + 4 + H * .05); });
    c.textAlign = 'left';
    const wy = y0 + H * .34, amp = H * .14 * (run ? 1 : .7);
    c.strokeStyle = 'rgba(134,255,192,.25)'; c.lineWidth = 1; c.beginPath(); c.moveTo(W * .045, wy); c.lineTo(W * .955, wy); c.stroke();
    c.strokeStyle = GR; c.lineWidth = 2; c.beginPath();
    for (let x = 0; x < W * .91; x += 3) { const u = x / (W * .91), tt = s.t * 3 - u * 6, env = Math.max(0, Math.sin(tt * 1.3) * .6 + Math.sin(tt * .37 + 1) * .5); const a = env * (Math.sin(u * 140 + s.t * 40) * .6 + Math.sin(u * 57 - s.t * 23) * .4); x ? c.lineTo(W * .045 + x, wy + a * amp) : c.moveTo(W * .045, wy + a * amp); }
    c.stroke();
    const pass = 34 * 60, ph = (d.getTime() / 1000) % pass, los = pass * .78, inAOS = ph < los;
    const left = inAOS ? los - ph : pass - ph;
    c.font = `700 ${H * .085}px ${F.cond}`; c.fillStyle = inAOS ? GR : YE; c.fillText(inAOS ? `AOS · TDRS-W` : 'LOS · ZOE', W * .045, H * .72);
    c.font = `700 ${H * .085}px ${F.mono}`; c.textAlign = 'right'; c.fillStyle = WH; c.fillText(`${inAOS ? 'LOS' : 'AOS'} in ${p2(left / 60)}:${p2(left % 60)}`, W * .955, H * .72); c.textAlign = 'left';
    c.font = `600 ${H * .048}px ${F.mono}`; c.fillStyle = DIM; c.fillText(fit(c, run ? `▶ ${run.label || 'relaying to crew'}` : `"Station, Houston on A/G 1 — go for the reboost."`, W * .9), W * .045, H * .86);
    tag(c, W, H, 'SIM');
  },
  // Ingrid · 飞行安全：发射提交准则（LCC）核对表 + 一个按真实时间走的 T- 倒计时（每小时一轮，T-10 分钟进入 HOLD 检查点）
  grey(c, W, H, s) {
    const d = now(), run = runOf('grey'), y0 = mhead(c, W, H, 'RANGE · LAUNCH COMMIT', run ? 'REVIEWING ▶' : 'FLIGHT RULES', '#ff9a8a');
    const T = 3600 - (d.getUTCMinutes() * 60 + d.getUTCSeconds()), hold = T <= 600 && T > 540;
    c.font = `700 ${H * .17}px ${F.mono}`; c.textBaseline = 'middle'; c.fillStyle = hold ? (Math.floor(s.t * 2) % 2 ? YE : OR) : WH;
    c.fillText(`T-${p2(T / 3600)}:${p2(T % 3600 / 60)}:${p2(T % 60)}`, W * .045, y0 + H * .11);
    c.font = `700 ${H * .06}px ${F.cond}`; c.fillStyle = hold ? YE : GR; c.textAlign = 'right'; c.fillText(hold ? 'BUILT-IN HOLD' : 'COUNTING', W * .955, y0 + H * .11); c.textAlign = 'left';
    const L = [['Surface winds ≤ 30 kt', true], ['No lightning within 10 nmi', true], ['Upper-level wind shear', !hold], ['Range clear · boats & aircraft', true], ['Flight termination armed', true], ['Debris corridor clear', true]];
    const lh = (H * .9 - y0 - H * .22) / L.length;
    L.forEach(([t, ok], i) => { const y = y0 + H * .23 + lh * (i + .5); c.font = `600 ${lh * .5}px ${F.mono}`; c.fillStyle = ok ? GR : YE; c.fillText(ok ? '✓' : '…', W * .045, y); c.fillStyle = ok ? WH : YE; c.fillText(fit(c, t, W * .82), W * .11, y); });
    tag(c, W, H, 'SIM · LCC');
  },
  // Noor · 行星科学 + 太空天气：过去三天的 Kp 指数柱（每 3 小时一根，绿 / 黄 / 红 = 平静 / G1 / G2+）+ 太阳风速度 + 一个带黑子的小太阳
  size(c, W, H, s) {
    const d = now(), run = runOf('size'), y0 = mhead(c, W, H, 'SPACE WEATHER · Kp', run ? 'READING ▶' : gmt(d, false), YE);
    const bx = W * .045, bw = W * .62, by = H * .82, bh = by - y0 - H * .08, N = 24;
    c.strokeStyle = DIM2; c.lineWidth = 1; c.font = `600 ${H * .032}px ${F.mono}`; c.textBaseline = 'middle';
    for (let k = 0; k <= 9; k += 3) { const y = by - k / 9 * bh; c.beginPath(); c.moveTo(bx + W * .03, y); c.lineTo(bx + bw, y); c.stroke(); c.fillStyle = DIM; c.fillText(String(k), bx, y); }
    const slot = Math.floor(d.getTime() / 108e5);
    for (let i = 0; i < N; i++) { const n = slot - N + 1 + i, kp = Math.max(.3, Math.min(8.3, 2.2 + Math.sin(n * .61) * 1.4 + Math.sin(n * 1.73) * .9 + (Math.sin(n * .113) > .8 ? 3 : 0))); const x = bx + W * .035 + i * (bw - W * .035) / N, w = (bw - W * .035) / N - 3, h = kp / 9 * bh;
      c.fillStyle = kp >= 6 ? RD : kp >= 5 ? YE : GR; c.globalAlpha = i === N - 1 ? (Math.floor(s.t) % 2 ? 1 : .6) : .85; c.fillRect(x, by - h, w, h); c.globalAlpha = 1; }
    c.fillStyle = DIM; c.fillText('-72 h', bx + W * .035, by + H * .035); c.textAlign = 'right'; c.fillText('now', bx + bw, by + H * .035); c.textAlign = 'left';
    const sx = W * .83, sy = y0 + H * .2, r = H * .13; const g = c.createRadialGradient(sx, sy, r * .2, sx, sy, r * 1.5); g.addColorStop(0, '#fff2c0'); g.addColorStop(.55, '#ffb43a'); g.addColorStop(.7, 'rgba(255,140,40,.35)'); g.addColorStop(1, 'rgba(255,140,40,0)');
    c.fillStyle = g; c.beginPath(); c.arc(sx, sy, r * 1.5, 0, TAU); c.fill(); c.fillStyle = 'rgba(90,40,10,.8)'; for (const [a, b, q] of [[-.3, .1, .09], [.25, -.2, .06], [.1, .35, .05]]) { c.beginPath(); c.arc(sx + a * r, sy + b * r, r * q, 0, TAU); c.fill(); }
    const vsw = 380 + Math.round(90 * Math.sin(slot * .7) + 40 * Math.sin(d.getUTCMinutes() / 9)), bz = (Math.sin(slot * 1.3) * 4.2).toFixed(1);
    c.font = `700 ${H * .062}px ${F.mono}`; c.fillStyle = WH; c.textAlign = 'center'; c.fillText(`${vsw} km/s`, sx, y0 + H * .44); c.font = `600 ${H * .04}px ${F.mono}`; c.fillStyle = DIM; c.fillText('SOLAR WIND', sx, y0 + H * .5);
    c.font = `700 ${H * .062}px ${F.mono}`; c.fillStyle = +bz < -3 ? YE : WH; c.fillText(`Bz ${bz} nT`, sx, y0 + H * .6); c.textAlign = 'left';
    tag(c, W, H, 'SIM · /sun = live NOAA SWPC');
  },
  // Pip · 任务日志（竖屏平板）：按真实 GMT 时间往下长的任务日志（每 6 分钟一条）+ 底下「已发布」
  xiaoshan(c, W, H, s) {
    const d = now(), run = runOf('xiaoshan');
    c.strokeStyle = OR; c.lineWidth = 5; c.beginPath(); c.roundRect(8, 8, W - 16, H - 16, 22); c.stroke();
    c.font = `700 ${W * .11}px ${F.cond}`; c.fillStyle = WH; c.textBaseline = 'alphabetic'; c.textAlign = 'left'; c.fillText(run ? 'LOGGING…' : 'MISSION LOG', 24, 58);
    c.font = `600 ${W * .055}px ${F.mono}`; c.fillStyle = DIM; c.fillText(gmt(d, false), 24, 84);
    const EV = ['Crew wake · DPC', 'AOS TDRS-W', 'GO for reboost', 'Veggie photo ✓', 'LOS · ZOE', 'Kp 3 · quiet', 'CMG desat ✓', 'Water dump', 'AOS TDRS-E', 'Daily summary'];
    const m = Math.floor(d.getTime() / 36e4), rows = 7;
    for (let i = 0; i < rows; i++) { const k = m - i, t = new Date(k * 36e4), y = 118 + i * (H - 190) / rows;
      c.font = `700 ${W * .06}px ${F.mono}`; c.fillStyle = i === 0 ? OR : CY; c.fillText(hhmm(t), 24, y);
      c.font = `600 ${W * .062}px ${F.sans}`; c.fillStyle = i === 0 ? WH : 'rgba(234,246,255,.78)'; c.fillText(fit(c, EV[((k % EV.length) + EV.length) % EV.length], W - 48), 24, y + W * .075); }
    c.font = `700 ${W * .065}px ${F.cond}`; c.fillStyle = GR; c.fillText(`PUBLISHED ✓ ${3 + (m % 4)}`, 24, H - 30);
  },
  // Otto · 地面站：ISS 地面轨迹（近似：倾角 51.6°、周期 92.9 分钟，按真实 UTC 时间走）+ 五个地面站 + 当前星下点；右上信号强度；没活时 zzz
  bully(c, W, H, s) {
    const d = now(), run = runOf('bully'), y0 = mhead(c, W, H, run ? 'GROUND STATION · TRACKING' : 'GROUND STATION', run ? 'LOCK ▶' : 'zzz', '#9fd0ff');
    const mx = W * .03, mw = W * .94, my = y0 + 2, mh = H * .9 - y0, X = lon => mx + (lon / Math.PI + 1) / 2 * mw, Y = lat => my + (1 - (lat / (Math.PI / 2) + 1) / 2) * mh;
    c.strokeStyle = DIM2; c.lineWidth = 1; for (let i = 0; i <= 6; i++) { const x = mx + i / 6 * mw; c.beginPath(); c.moveTo(x, my); c.lineTo(x, my + mh); c.stroke(); } for (let i = 0; i <= 4; i++) { const y = my + i / 4 * mh; c.beginPath(); c.moveTo(mx, y); c.lineTo(mx + mw, y); c.stroke(); }
    const t0 = d.getTime() / 1000; c.strokeStyle = CY; c.lineWidth = 2; c.beginPath(); let pl = null;
    for (let k = -PER * 1.4; k <= PER * .6; k += 60) { const [la, lo] = ssp(t0 + k), x = X(lo), y = Y(la); if (pl !== null && Math.abs(lo - pl) > Math.PI) c.moveTo(x, y); else if (pl === null) c.moveTo(x, y); else c.lineTo(x, y); pl = lo; }
    c.stroke();
    for (const [n, la, lo] of STATIONS_GND) { const x = X(lo * D2R), y = Y(la * D2R); c.fillStyle = YE; c.fillRect(x - 3, y - 3, 6, 6); c.font = `600 ${H * .05}px ${F.mono}`; c.fillStyle = DIM; c.textBaseline = 'middle'; c.fillText(n, x + 6, y); }
    const [la, lo] = ssp(t0), x = X(lo), y = Y(la); c.fillStyle = OR; c.beginPath(); c.arc(x, y, 5 + Math.sin(s.t * 4) * 1.5, 0, TAU); c.fill();
    c.font = `700 ${H * .06}px ${F.mono}`; c.fillStyle = WH; c.fillText(`${(la / D2R).toFixed(1)}° ${(lo / D2R).toFixed(1)}°`, mx + 6, my + mh - H * .06);
    tag(c, W, H, 'MODEL · /iss = live');
  },
};

// Yuki · 轨道力学：Cici 那块屏的「线稿 → 彩稿」= 霍曼转移（LEO 400 km → GEO）：线框（地球网格 + 三条轨道）→ 上色（蓝地球、青色 LEO、橙色转移椭圆、白色 GEO、两次点火 Δv）
export function drawCici(c, W, H, color) {
  c.fillStyle = 'rgba(4,12,24,.9)'; c.fillRect(0, 0, W, H);
  const s = H * .1; c.font = `700 ${s * .72}px ${F.cond}`; c.fillStyle = color ? OR : CY; c.textBaseline = 'middle'; c.textAlign = 'left'; c.fillText(color ? 'HOHMANN · LEO 400 km → GEO' : 'TRANSFER DESIGN · WIREFRAME', W * .065, s * .85);
  c.fillStyle = DIM2; c.fillRect(W * .04, s * 1.45, W * .92, 2);
  const cx = W * .38, cy = H * .57, Re = H * .07, r1 = Re * 1.063 * 1.25, r2 = H * .36, a = (r1 + r2) / 2, e = (r2 - r1) / (r2 + r1), b = a * Math.sqrt(1 - e * e), fx = cx - (a - r1);
  if (color) {
    const g = c.createRadialGradient(cx - Re * .3, cy - Re * .3, Re * .1, cx, cy, Re); g.addColorStop(0, '#6fb6ff'); g.addColorStop(1, '#1a4a9a'); c.fillStyle = g; c.beginPath(); c.arc(cx, cy, Re, 0, TAU); c.fill();
    c.lineWidth = 3; c.strokeStyle = CY; c.beginPath(); c.arc(cx, cy, r1, 0, TAU); c.stroke();
    c.strokeStyle = WH; c.beginPath(); c.arc(cx, cy, r2, 0, TAU); c.stroke();
    c.strokeStyle = OR; c.setLineDash([10, 7]); c.beginPath(); c.ellipse(fx, cy, a, b, 0, 0, Math.PI); c.stroke(); c.setLineDash([]);
    for (const [x, lab, col, ly] of [[cx + r1, 'Δv₁ 2.40 km/s', OR, cy - 18], [cx - r2, 'Δv₂ 1.46 km/s', YE, cy + 26]]) { c.fillStyle = col; c.beginPath(); c.arc(x, cy, 7, 0, TAU); c.fill(); c.font = `700 ${s * .55}px ${F.mono}`; c.textAlign = 'left'; c.fillText(lab, x + 12, ly); }
    c.textAlign = 'left'; c.font = `600 ${s * .5}px ${F.mono}`; c.fillStyle = WH;
    ['Σ Δv  3.85 km/s', 't  5 h 17 m', 'e  0.723'].forEach((l, i) => c.fillText(l, W * .74, H * .3 + i * s * .8));
  } else {
    c.strokeStyle = 'rgba(143,240,255,.55)'; c.lineWidth = 1.5; c.beginPath(); c.arc(cx, cy, Re, 0, TAU); c.stroke();
    for (let i = 1; i < 4; i++) { c.beginPath(); c.ellipse(cx, cy, Re * Math.sin(i / 4 * Math.PI), Re, 0, 0, TAU); c.stroke(); c.beginPath(); c.moveTo(cx - Re * Math.sin(i / 4 * Math.PI), cy - Re * Math.cos(i / 4 * Math.PI)); c.lineTo(cx + Re * Math.sin(i / 4 * Math.PI), cy - Re * Math.cos(i / 4 * Math.PI)); c.stroke(); }
    c.strokeStyle = 'rgba(234,246,255,.7)'; c.lineWidth = 1.5; c.beginPath(); c.arc(cx, cy, r1, 0, TAU); c.stroke(); c.beginPath(); c.arc(cx, cy, r2, 0, TAU); c.stroke();
    c.setLineDash([6, 6]); c.beginPath(); c.ellipse(fx, cy, a, b, 0, 0, TAU); c.stroke(); c.setLineDash([]);
    c.strokeStyle = DIM2; c.beginPath(); c.moveTo(cx - r2 - 10, cy); c.lineTo(cx + r2 + 10, cy); c.stroke();
    c.font = `600 ${s * .5}px ${F.mono}`; c.fillStyle = DIM; ['r₁ 6 778 km', 'r₂ 42 164 km', 'μ 398 600'].forEach((l, i) => c.fillText(l, W * .74, H * .3 + i * s * .8));
  }
  c.font = `600 ${s * .45}px ${F.mono}`; c.fillStyle = DIM; c.fillText(color ? 'two-burn transfer · coplanar · impulsive' : 'vis-viva · v² = μ(2/r − 1/a)', W * .04, H * .94);
}
// CASE-3 · 制导导航：Eva 那块屏上滚的示意代码（姿态四元数、卡尔曼滤波、点火规划 —— 是代码，不是数据）
export function drawCode(c, W, H) {
  const L = ['// gnc_attitude.c — CASE-3', 'quat_t q = quat_mul(q_prev, dq_gyro);', 'q = quat_normalize(q);', 'vec3 err = att_error(q, q_cmd);', 'if (norm(err) < 0.01 * DEG) state = HOLD;', 'kf_predict(&kf, imu.omega, dt);', 'kf_update(&kf, star_tracker.q, R_ST);', 'cmg_steer(&cmg, torque_cmd(err, w));', '// reboost plan', 'burn_t b = plan_burn(r, v, dv_target);', 'b.dv = 0.42; // m/s prograde', 'b.tig = met + 3600.0;', 'assert(b.dv < DV_LIMIT);', 'void on_aos(link_t *l) {', '  telemetry_push(l, state_vector());', '}', 'r̂ · v̂ ≈ 0 // near-circular', 'mode = (sun_in_fov) ? SAFE_ATT : TRACK;', 'log("GNC nominal");', '[test] att_hold_converges_within_30s();'];
  const lh = H / 48; c.font = `600 ${lh * .62}px ${F.mono}`; c.textBaseline = 'middle';
  const kw = /^(if|void|burn_t|quat_t|vec3|assert|mode|\[test\])/;
  for (let i = 0; i < 48; i++) { const y = i * lh + lh / 2, s = L[i % L.length]; c.fillStyle = 'rgba(170,215,235,.35)'; c.fillText(String(i + 1).padStart(3, ' '), W * .03, y); c.fillStyle = s.trim().startsWith('//') ? '#6a9955' : kw.test(s.trim()) ? '#9fd0ff' : /\(/.test(s) ? '#ffd36a' : '#d4e4f0'; c.fillText(s, W * .12, y); }
}
export function drawCodeHead(c, W, H) {
  c.fillStyle = 'rgba(6,14,28,.95)'; c.fillRect(0, 0, W, H);
  c.font = `700 ${H * .5}px ${F.cond}`; c.textBaseline = 'middle'; c.fillStyle = WH; c.textAlign = 'left'; c.fillText('gnc_attitude.c · CASE-3', W * .04, H * .48);
  c.font = `600 ${H * .32}px ${F.mono}`; c.fillStyle = GR; c.textAlign = 'right'; c.fillText('● STATE VECTOR NOMINAL', W * .96, H * .5); c.textAlign = 'left';
  c.fillStyle = OR; c.fillRect(W * .04, H * .9, W * .92, 4);
}

// 忙碌演示（W）里屏幕上滚的生成内容（任务控制台日志味：AOS / LOS / GO for / Δv）；真活只滚真实记录
export const PAL_SPACE = { kw: '#9fd0ff', str: '#ffd36a', num: '#ffc06a', com: '#6a8aa0', fn: '#8ff0ff', id: '#dfeaf4', ok: '#86ffc0', bad: '#ff6a6a', dim: '#6f8496', task: '#ff8a3a' };
export const GEN_SPACE = (K, pick, num) => {
  const T = () => `${String(num(0, 23)).padStart(2, '0')}:${String(num(0, 59)).padStart(2, '0')}Z `;
  return {
    bully: () => pick([() => [['zzz… ', K.com], ['pass ', K.id], [`#${num(1, 6)}`, K.num]], () => [[T(), K.num], ['AOS ', K.ok], [pick(['WSC', 'SVAL', 'MAD', 'CAN']), K.fn], [`  EL ${num(5, 80)}°`, K.num]], () => [['Eb/N0 ', K.kw], [`${num(6, 14)}.${num(0, 9)} dB`, K.num], ['  lock ✓', K.ok]], () => [['BER ', K.kw], [`1e-${num(6, 9)}`, K.num]]])(),
    cici: () => pick([() => [['Δv ', K.kw], [`${num(0, 3)}.${num(10, 99)} km/s`, K.num], [' prograde', K.id]], () => [['TLE ', K.fn], ['epoch ', K.id], [`26${num(300, 344)}.${num(1000, 9999)}`, K.num]], () => [['GO for ', K.ok], [pick(['TLI', 'reboost', 'phasing burn', 'circularize']), K.str]], () => [['apo/peri ', K.kw], [`${num(405, 422)} / ${num(398, 410)} km`, K.num]]])(),
    orbs: () => pick([() => [['DSN ', K.kw], [pick(['DSS-14', 'DSS-43', 'DSS-63']), K.fn], [' → ', K.dim], [pick(['Voyager 1', 'JWST', 'Juno', 'New Horizons', 'Psyche']), K.str]], () => [['▸ ', K.dim], [pick(['OWLT 22 h 41 m', 'downlink 160 bps', 'carrier lock ✓', 'range 24.9e9 km']), K.id]]])(),
    diandian: () => pick([() => [[T(), K.num], ['A/G 1 ', K.fn], ['"Station, Houston, go for the reboost."', K.str]], () => [[T(), K.num], ['AOS ', K.ok], ['TDRS-W', K.fn]], () => [[T(), K.num], ['LOS ', K.bad], ['ZOE', K.id]], () => [['CAPCOM ', K.kw], ['copy, loud and clear', K.id]]])(),
    size: () => pick([() => [['Kp ', K.kw], [`${num(1, 6)}${pick(['', '+', '-'])}`, K.num], [pick([' quiet', ' unsettled', ' G1 watch']), K.id]], () => [['X-ray ', K.kw], [pick(['B', 'C', 'M']) + `${num(1, 9)}.${num(0, 9)}`, K.num]], () => [['solar wind ', K.fn], [`${num(320, 620)} km/s`, K.num]], () => [['NEO ', K.kw], [`2026 ${pick(['XA', 'XB', 'WK', 'VN'])}${num(1, 9)}`, K.str], [`  ${num(1, 40)} LD`, K.num]]])(),
    eva: () => pick([() => [['q ', K.id], ['= quat_mul', K.fn], ['(q, dq)', K.id]], () => [['// ', K.com], ['att err 0.00' + num(1, 9) + '°', K.com]], () => [['kf_update', K.fn], ['(star_tracker)', K.id], ['  ✓', K.ok]], () => [['cmg ', K.kw], ['momentum ', K.id], [`${num(20, 70)}%`, K.num]]])(),
    mireya: () => pick([() => [['CDR ▸ ', K.kw], [pick(['GO for EVA prep', 'crew conference 14:00Z', 'suit checks ✓', 'hold — wait for Kp']), K.id]], () => [['OSTPV ', K.fn], [`row ${num(1, 6)} updated`, K.id]], () => [['(crew sleep in ', K.com], [`${num(1, 9)} h`, K.num], [')', K.com]]])(),
    grey: () => pick([() => [['LCC ', K.kw], [`${num(1, 24)}/24 `, K.num], ['✓', K.ok]], () => [['rule ', K.kw], [`A2-${num(1, 40)}: `, K.num], [pick(['winds ≤ 30 kt', 'no lightning 10 nmi', 'range clear', 'FTS armed']), K.id]], () => [['NO-GO ', K.bad], ['upper-level shear', K.id]], () => [['GO ', K.ok], ['range safety', K.id]]])(),
    xiaoshan: () => pick([() => [[T(), K.num], [pick(['Crew wake', 'Daily summary', 'Veggie photo', 'Reboost complete']), K.id], ['  POSTED', K.ok]], () => [['log ', K.kw], [`#${num(100, 999)}`, K.num], [' → mission blog', K.str]], () => [['#DodoOrbital ', K.fn], ['#' + pick(['ISS', 'launch', 'spaceweather', 'Artemis']), K.str]]])(),
    dodo: () => pick([() => [['⏺ ', K.ok], ['space', K.fn], [`("${pick(['iss', 'launch', 'neo', 'sun'])}")`, K.str]], () => [['  ⎿ ', K.dim], [pick(['all consoles GO', 'poll complete', 'GO for reboost']), K.ok]], () => [['✻ ', K.kw], [pick(['Polling consoles…', 'Asking the council…', 'Flight is deciding…']), K.com]]])(),
  };
};
