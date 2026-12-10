// teams/finance-screens.js — 金融团队每块屏幕「显示什么」（长什么样仍由场景的 screen 主题管：交易大厅 = 黑底琥珀 / 绿 / 红的终端）。
// 数据一律来自真实的分析结果（FINS.res = 最近一次 stockdesk 的结果：决策仪表盘字段 + 日 K）和正在跑的那次（FINS.run）；
// 还没分析过任何股票时，屏幕上写「NO TICKER YET」并提示在命令栏输代码 —— 不画任何假行情、假数字。
import { HC as C, HFONT as F, holoHead as head } from '../holo3d.js';

export const FINS = { res: null, run: null, ver: 0 };
// 四个市场的当地时间（格式化器建一次、10 秒算一次：这块屏 12 Hz 重画，别每次都现算）
const ZONES = [['NEW YORK', 'America/New_York'], ['LONDON', 'Europe/London'], ['HONG KONG', 'Asia/Hong_Kong'], ['SHANGHAI', 'Asia/Shanghai']];
const ZF = ZONES.map(([, z]) => { try { return new Intl.DateTimeFormat('en-GB', { timeZone: z, hour: '2-digit', minute: '2-digit' }); } catch { return null; } });
let CLKV = null, CLKT = 0;
const CLK = () => { const n = Date.now(); if (!CLKV || n - CLKT > 10e3) { CLKT = n; const d = new Date(n); CLKV = ZONES.map(([nm], i) => [nm, ZF[i] ? ZF[i].format(d) : '--:--']); } return CLKV; };   // main.js 拿到新结果 / 阶段变化时改这里（ver++ 让屏幕重画）
const TAU = Math.PI * 2;
const fit = (c, s, w) => { s = String(s ?? ''); if (c.measureText(s).width <= w) return s; const a = [...s]; while (a.length > 1 && c.measureText(a.join('') + '…').width > w) a.pop(); return a.join('') + '…'; };
const num = v => { const n = parseFloat(String(v ?? '').replace(/[^\d.\-]/g, '')); return Number.isFinite(n) ? n : null; };
const fmtP = v => v == null ? '—' : (Math.abs(v) >= 1000 ? v.toFixed(1) : v.toFixed(2));
const actCol = r => { const a = String(r?.action || '') + String(r?.action_label || '') + String(r?.advice || ''); return /buy|买/.test(a) ? C.green : /sell|卖|减/.test(a) ? C.red : C.yellow; };
function wrap(c, s, x, y, w, lh, max = 3) { const ch = [...String(s || '')]; let line = '', n = 0; for (const k of ch) { if (c.measureText(line + k).width > w) { c.fillText(line, x, y + n * lh); line = k; if (++n >= max) return n; } else line += k; } if (line && n < max) { c.fillText(n === max - 1 ? fit(c, line, w) : line, x, y + n * lh); n++; } return n; }
function noTicker(c, W, H, y0, what) {
  c.textAlign = 'left'; c.textBaseline = 'middle';
  c.font = `700 ${H * .11}px ${F.cond}`; c.fillStyle = C.yellow; c.fillText('NO TICKER YET', W * .045, y0 + H * .16);
  c.font = `600 ${H * .062}px ${F.mono}`; c.fillStyle = 'rgba(255,214,150,.75)'; c.fillText(fit(c, what, W * .9), W * .045, y0 + H * .3);
  c.fillText(fit(c, 'type  600519 · AAPL · $TSLA · 00700  in the command bar', W * .9), W * .045, y0 + H * .42);
}
const disclaimer = (c, W, H, y = H * .95) => { c.font = `600 ${H * .045}px ${F.mono}`; c.fillStyle = 'rgba(255,190,90,.6)'; c.textAlign = 'left'; c.fillText(fit(c, 'RESEARCH ONLY · NOT INVESTMENT ADVICE · 仅供研究', W * .91), W * .045, y); };
const runOf = slot => { const R = FINS.run; if (!R || R.stage < 0) return null; const S = R.stages[R.stage]; return S && S.who.includes(slot) ? S : null; };

// —— 日 K（真实数据）：蜡烛 + MA5/MA10/MA20 + 支撑 / 压力 / 止损 / 目标线 ——
export function drawKline(c, x0, y0, w, h, res, { color = true, levels = true, font = 20, vol = true } = {}) {
  const K = (res?.kline || []).filter(k => k[4] != null); if (K.length < 2) return false;
  const L = res.levels || {}, lv = levels ? [['SUPPORT', num(L.support), C.green], ['RESIST', num(L.resistance), C.red], ['STOP', num(L.stop), '#ff6a3a'], ['TARGET', num(L.target), C.cyan]].filter(x => x[1] != null) : [];
  let lo = Infinity, hi = -Infinity; for (const k of K) { lo = Math.min(lo, k[3] ?? k[4]); hi = Math.max(hi, k[2] ?? k[4]); } for (const [, v] of lv) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  const pad = (hi - lo) * .06 || 1; lo -= pad; hi += pad;
  const vh = vol ? h * .16 : 0, ph = h - vh, n = K.length, bw = w / n, Y = v => y0 + ph * (1 - (v - lo) / (hi - lo));
  c.strokeStyle = 'rgba(255,176,0,.10)'; c.lineWidth = 1; for (let i = 1; i < 4; i++) { const y = y0 + ph * i / 4; c.beginPath(); c.moveTo(x0, y); c.lineTo(x0 + w, y); c.stroke(); }
  if (vol) { const vm = Math.max(1, ...K.map(k => k[5] || 0)); K.forEach((k, i) => { const up = k[4] >= k[1]; c.fillStyle = up ? 'rgba(255,72,72,.32)' : 'rgba(60,255,138,.28)'; if (!color) c.fillStyle = 'rgba(255,214,150,.25)'; const vv = (k[5] || 0) / vm * vh * .9; c.fillRect(x0 + i * bw + bw * .15, y0 + h - vv, bw * .7, vv); }); }
  // A 股：红涨绿跌（和 daily_stock_analysis 一样）；美股等也按这个画，图例写清楚
  K.forEach((k, i) => { const [, o, hh, ll, cl] = k, up = cl >= o, x = x0 + i * bw + bw / 2, col = color ? (up ? '#ff4848' : '#3cff8a') : 'rgba(255,224,170,.85)';
    c.strokeStyle = col; c.lineWidth = Math.max(1, bw * .12); c.beginPath(); c.moveTo(x, Y(hh ?? cl)); c.lineTo(x, Y(ll ?? cl)); c.stroke();
    const yt = Y(Math.max(o, cl)), yb = Y(Math.min(o, cl)); c.fillStyle = col; if (color || !up) c.fillRect(x - bw * .34, yt, bw * .68, Math.max(1.5, yb - yt)); else { c.lineWidth = Math.max(1, bw * .1); c.strokeRect(x - bw * .34, yt, bw * .68, Math.max(1.5, yb - yt)); } });
  const ma = (p, col) => { c.strokeStyle = col; c.lineWidth = Math.max(1.5, font * .1); c.beginPath(); let st = false; K.forEach((k, i) => { if (i < p - 1) return; let s = 0; for (let j = i - p + 1; j <= i; j++) s += K[j][4]; const y = Y(s / p), x = x0 + i * bw + bw / 2; st ? c.lineTo(x, y) : c.moveTo(x, y); st = true; }); c.stroke(); };
  if (color) { ma(5, '#ffd24a'); ma(10, '#4fc3ff'); ma(20, '#c8a0ff'); }
  c.font = `600 ${font}px ${F.mono}`; c.textBaseline = 'middle';
  for (const [n_, v, col] of lv) { const y = Y(v); c.strokeStyle = col; c.setLineDash([8, 6]); c.lineWidth = 1.5; c.beginPath(); c.moveTo(x0, y); c.lineTo(x0 + w, y); c.stroke(); c.setLineDash([]); c.fillStyle = col; c.textAlign = 'right'; c.fillText(`${n_} ${fmtP(v)}`, x0 + w - 4, y - font * .6); c.textAlign = 'left'; }
  if (color) { c.font = `600 ${font * .85}px ${F.mono}`; c.fillStyle = '#ffd24a'; c.fillText('MA5', x0 + 4, y0 + font * .7); c.fillStyle = '#4fc3ff'; c.fillText('MA10', x0 + font * 3, y0 + font * .7); c.fillStyle = '#c8a0ff'; c.fillText('MA20', x0 + font * 6.2, y0 + font * .7); }
  return true;
}

export const DRAW = {
  // Dodo：交易台调度图（中心 Dodo，连线到八位成员；当前阶段的那几位亮着，线上有亮点在跑）
  dodo(c, W, H, s) {
    const R = FINS.run, y0 = head(c, W, H, 'DESK DISPATCH', R ? `${R.code} · ${R.stage + 1}/${R.stages.length}` : `RUNNING ${s.running ?? 0}`, C.orange);
    const cx = W * .5, cy = y0 + (H - y0) * .5, Rr = (H - y0) * .38;
    const nodes = [['Victoria', 'mireya', C.red], ['Ravi', 'diandian', C.yellow], ['Sana', 'size', C.cyan], ['Kenji', 'cici', C.green], ['Q9', 'eva', C.orange], ['Harlan', 'grey', C.red], ['Lulu', 'xiaoshan', C.violet], ['Boris', 'bully', C.green]];
    const act = R && R.stage >= 0 ? R.stages[R.stage].who : [];
    nodes.forEach(([n, k, col], i) => {
      const a = -Math.PI * .5 + (i - 3.5) * .44, x = cx + Math.cos(a) * Rr * 2.05, y = cy + Math.sin(a) * Rr * .25 + (i % 2 ? Rr * .55 : -Rr * .1) + Rr * .28;
      const on = act.includes(k) || (s.active || []).includes(n);
      c.strokeStyle = on ? col : 'rgba(255,200,120,.28)'; c.lineWidth = on ? 5 : 2.5; c.setLineDash(on ? [] : [6, 8]); c.beginPath(); c.moveTo(cx, cy); c.lineTo(x, y); c.stroke(); c.setLineDash([]);
      if (on) { const u = (s.t * .9 + i * .23) % 1; c.fillStyle = C.white; c.beginPath(); c.arc(cx + (x - cx) * u, cy + (y - cy) * u, 6, 0, TAU); c.fill(); }
      c.fillStyle = on ? col : 'rgba(255,200,120,.38)'; c.beginPath(); c.arc(x, y, 13, 0, TAU); c.fill();
      c.font = `600 ${H * .058}px ${F.sans}`; c.textAlign = 'center'; c.fillStyle = on ? C.white : 'rgba(255,230,190,.7)'; c.fillText(n, x, y + 30); c.textAlign = 'left';
    });
    c.fillStyle = C.orange; c.beginPath(); c.roundRect(cx - 52, cy - 28, 104, 56, 10); c.fill();
    c.fillStyle = '#120c04'; c.font = `700 ${H * .075}px ${F.cond}`; c.textAlign = 'center'; c.fillText('DODO', cx, cy + 3); c.textAlign = 'left';
    c.font = `600 ${H * .05}px ${F.mono}`; c.fillStyle = 'rgba(255,214,150,.8)'; c.fillText(fit(c, R ? `▶ ${R.name || R.code} · ${R.stages[R.stage]?.label || 'STARTING'}` : 'type a ticker → the desk runs it · Dodo decides', W * .91), W * .045, H * .94);
  },
  // Victoria · 首席策略：HOUSE VIEW —— 结论（工具原话）+ 评分环 + 一句话 + 免责声明
  mireya(c, W, H, s) {
    const r = FINS.res, y0 = head(c, W, H, 'HOUSE VIEW', r ? `${r.code} · ${r.date?.slice(5) || ''}` : 'STRATEGY', C.red);
    if (!r) { noTicker(c, W, H, y0, 'the house view comes from a real analysis'); return; }
    const col = actCol(r), sc = num(r.score);
    c.textBaseline = 'middle'; c.textAlign = 'left';
    c.font = `700 ${H * .07}px ${F.sans}`; c.fillStyle = C.white; c.fillText(fit(c, `${r.name} ${r.code}`, W * .6), W * .045, y0 + H * .08);
    c.font = `700 ${H * .2}px ${F.cond}`; c.fillStyle = col; c.fillText(fit(c, r.action_label || r.advice || '—', W * .55), W * .045, y0 + H * .27);
    c.font = `600 ${H * .058}px ${F.sans}`; c.fillStyle = 'rgba(255,230,190,.9)'; c.fillText(fit(c, r.advice && r.advice !== r.action_label ? r.advice : r.trend ? '趋势 ' + r.trend : '', W * .55), W * .045, y0 + H * .42);
    // 评分环
    const rx = W * .8, ry = y0 + H * .25, rr = H * .17;
    c.lineWidth = H * .035; c.strokeStyle = 'rgba(255,176,0,.18)'; c.beginPath(); c.arc(rx, ry, rr, 0, TAU); c.stroke();
    if (sc != null) { c.strokeStyle = col; c.beginPath(); c.arc(rx, ry, rr, -Math.PI / 2, -Math.PI / 2 + TAU * Math.max(0, Math.min(100, sc)) / 100); c.stroke(); }
    c.textAlign = 'center'; c.font = `700 ${H * .12}px ${F.cond}`; c.fillStyle = C.white; c.fillText(sc == null ? '—' : String(sc), rx, ry + 2); c.font = `600 ${H * .04}px ${F.mono}`; c.fillStyle = 'rgba(255,214,150,.7)'; c.fillText('SCORE', rx, ry + rr + H * .05); c.textAlign = 'left';
    c.font = `600 ${H * .052}px ${F.sans}`; c.fillStyle = C.white; wrap(c, r.one || '', W * .045, y0 + H * .55, W * .91, H * .075, 3);
    disclaimer(c, W, H);
  },
  // Ravi · 宏观：MARKET CLOCK + 新闻 / 数据状态（工具自己的诊断）+ 「在听发布会」的声波（装饰，不是数据）
  diandian(c, W, H, s) {
    const r = FINS.res, run = runOf('diandian'), y0 = head(c, W, H, 'MACRO WIRE', run ? 'LISTENING ▶' : 'FED WATCH', C.yellow);
    const zones = CLK(), cw = W * .91 / 4;
    zones.forEach(([n, tt], i) => { const x = W * .045 + i * cw;
      c.font = `600 ${H * .045}px ${F.mono}`; c.fillStyle = 'rgba(255,214,150,.7)'; c.textBaseline = 'middle'; c.fillText(n, x, y0 + H * .06); c.font = `700 ${H * .11}px ${F.cond}`; c.fillStyle = C.white; c.fillText(tt, x, y0 + H * .17); });
    // 声波（装饰）
    const wy = y0 + H * .4; c.strokeStyle = run ? C.yellow : 'rgba(255,207,74,.35)'; c.lineWidth = 3; c.beginPath();
    for (let x = W * .045; x < W * .955; x += 5) { const p = x / W * 30, a = (Math.sin(p * 2.1 + s.t * 3) * .5 + Math.sin(p * 5.3 - s.t * 5) * .3) * (run ? 1 : .25); c.moveTo(x, wy - H * .07 * Math.abs(a)); c.lineTo(x, wy + H * .07 * Math.abs(a)); } c.stroke();
    c.font = `600 ${H * .052}px ${F.mono}`; c.fillStyle = C.white;
    const lines = r ? [`MARKET ${String(r.market || '—').toUpperCase()} · ${String(r.phase || '—').toUpperCase().replace(/_/g, ' ')}`, r.diag ? `DATA: ${r.diag}` : 'DATA: all sources OK', `NEWS: ${r.points?.length ? 'see house view' : 'no headlines returned'}`] : ['no analysis yet · macro wire idle', 'press conference feed: standby'];
    lines.forEach((l, i) => c.fillText(fit(c, l, W * .91), W * .045, y0 + H * (.56 + i * .1)));
  },
  // Sana · 行业研究：当日行情 / 估值快照（工具原样给的 market_snapshot）
  size(c, W, H, s) {
    const r = FINS.res, y0 = head(c, W, H, 'SECTOR & SNAPSHOT', r ? r.code : 'FUNDAMENTALS', C.cyan);
    if (!r) { noTicker(c, W, H, y0, 'snapshot fields come straight from the tool'); return; }
    const S = r.snap || {}, rows = [['PRICE', r.price != null ? `${r.price}  (${r.chg >= 0 ? '+' : ''}${r.chg}%)` : '—'], ['OPEN', S.open], ['HIGH', S.high], ['LOW', S.low], ['PREV CLOSE', S.prev_close], ['VOLUME', S.volume], ['TURNOVER', S.amount], ['TURNOVER RATE', S.turnover_rate], ['VOL RATIO', S.volume_ratio]].filter(x => x[1] != null && x[1] !== '');
    const lh = (H * .86 - y0) / Math.max(6, rows.length);
    rows.forEach(([k, v], i) => { const y = y0 + lh * (i + .6); c.font = `600 ${lh * .48}px ${F.mono}`; c.fillStyle = 'rgba(255,214,150,.75)'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(k, W * .045, y); c.font = `700 ${lh * .55}px ${F.mono}`; c.fillStyle = i === 0 ? (r.chg >= 0 ? '#ff6a5a' : C.green) : C.white; c.textAlign = 'right'; c.fillText(fit(c, String(v), W * .5), W * .955, y); c.textAlign = 'left'; });
    c.font = `600 ${H * .04}px ${F.mono}`; c.fillStyle = 'rgba(255,190,90,.55)'; c.fillText(fit(c, `as of ${S.date || r.date || '—'} · ${r.source}`, W * .91), W * .045, H * .95);
  },
  // Harlan · 风控合规：合规清单（这些都是真的：只研究、不下单、本机数据、本机模型）+ 工具给的风险提示 + 止损位
  grey(c, W, H, s) {
    const r = FINS.res, run = runOf('grey'), y0 = head(c, W, H, 'RISK & COMPLIANCE', run ? 'CHECKING ▶' : r ? 'CLEARED' : 'STANDBY', C.red);
    const checks = [['Research only · not investment advice', true], ['No orders · no broker · no accounts', true], ['Data: local analysis service', true], [`Model: ${r?.model || 'ollama/qwen2.5:14b (local)'}`, true]];
    const lh = H * .085;
    checks.forEach(([t, ok], i) => { const y = y0 + lh * (i + .6); c.strokeStyle = C.green; c.lineWidth = 3; c.strokeRect(W * .045, y - lh * .3, lh * .6, lh * .6); c.lineWidth = 4; c.beginPath(); c.moveTo(W * .045 + 5, y); c.lineTo(W * .045 + lh * .26, y + lh * .2); c.lineTo(W * .045 + lh * .55, y - lh * .25); c.stroke(); c.font = `600 ${lh * .48}px ${F.sans}`; c.fillStyle = C.white; c.textBaseline = 'middle'; c.fillText(fit(c, t, W * .82), W * .045 + lh * .9, y); });
    let y = y0 + lh * 4.6;
    c.font = `700 ${H * .056}px ${F.cond}`; c.fillStyle = C.red; c.fillText(r ? 'RISKS (FROM THE TOOL)' : 'RISKS', W * .045, y); y += H * .07;
    c.font = `600 ${H * .05}px ${F.sans}`; c.fillStyle = 'rgba(255,225,200,.92)';
    if (r?.risks?.length) for (const k of r.risks.slice(0, 2)) { y += wrap(c, '• ' + k, W * .045, y, W * .91, H * .062, 2) * H * .062; }
    else c.fillText(r ? 'no risk alerts returned' : 'waiting for a ticker', W * .045, y);
    if (r?.levels?.stop) { c.font = `700 ${H * .06}px ${F.mono}`; c.fillStyle = '#ff6a3a'; c.fillText(`STOP ${r.levels.stop}`, W * .045, H * .93); }
  },
  // Lulu · 研报发布：手机上的「已发布」研报卡（标的 / 结论 / 评分 / 时间），干活时是「排版中」
  xiaoshan(c, W, H, s) {
    const r = FINS.res, run = runOf('xiaoshan');
    c.strokeStyle = C.violet; c.lineWidth = 6; c.beginPath(); c.roundRect(10, 10, W - 20, H - 20, 30); c.stroke();
    c.fillStyle = C.violet; c.beginPath(); c.roundRect(W / 2 - 36, 22, 72, 10, 5); c.fill();
    c.font = `700 ${W * .1}px ${F.cond}`; c.fillStyle = C.yellow; c.textBaseline = 'alphabetic'; c.textAlign = 'left'; c.fillText(run ? 'TYPESETTING…' : 'RESEARCH NOTE', 30, 80);
    if (!r) { c.font = `600 ${W * .06}px ${F.mono}`; c.fillStyle = 'rgba(255,214,150,.7)'; c.fillText('no note yet', 30, 140); return; }
    c.fillStyle = 'rgba(255,176,0,.12)'; c.fillRect(30, 104, W - 60, H * .34);
    c.font = `700 ${W * .085}px ${F.sans}`; c.fillStyle = C.white; c.fillText(fit(c, r.name, W - 80), 44, 104 + W * .12);
    c.font = `600 ${W * .06}px ${F.mono}`; c.fillStyle = 'rgba(255,214,150,.8)'; c.fillText(r.code, 44, 104 + W * .2);
    c.font = `700 ${W * .13}px ${F.cond}`; c.fillStyle = actCol(r); c.fillText(fit(c, r.action_label || r.advice || '—', W - 80), 44, 104 + W * .36);
    c.font = `600 ${W * .06}px ${F.mono}`; c.fillStyle = C.white; c.fillText(`SCORE ${r.score ?? '—'}`, 30, 104 + H * .34 + W * .1);
    c.fillStyle = C.green; c.fillText(`SENT ✓ ${r.date?.slice(11) || ''}`, 30, 104 + H * .34 + W * .2);
    c.font = `600 ${W * .045}px ${F.mono}`; c.fillStyle = 'rgba(255,190,90,.6)'; c.fillText('not investment advice', 30, H - 40);
  },
  // Boris · 数据回测：拿到了多少根日 K、从哪天到哪天 + 成交量小柱（真实数据）；拉数据那一阶段是进度条
  bully(c, W, H, s) {
    const r = FINS.res, run = runOf('bully'), R = FINS.run, y0 = head(c, W, H, run ? 'PULLING MARKET DATA' : 'DATA VAULT', run ? '▶' : 'zzz', C.green);
    if (run) { const u = ((s.t || 0) * .35) % 1; c.strokeStyle = C.green; c.lineWidth = 4; c.strokeRect(W * .05, y0 + 18, W * .9, H * .2); c.fillStyle = C.green; c.fillRect(W * .05 + 6, y0 + 24, (W * .9 - 12) * u, H * .2 - 12); c.font = `700 ${H * .12}px ${F.cond}`; c.fillStyle = C.white; c.textBaseline = 'alphabetic'; c.fillText(fit(c, `${R?.code || ''} · daily bars`, W * .9), W * .05, H * .78); return; }
    if (!r || !r.kline?.length) { noTicker(c, W, H, y0, 'the vault fills up after the first analysis'); return; }
    const K = r.kline, vm = Math.max(1, ...K.map(k => k[5] || 0)), x0 = W * .05, w = W * .9, y1 = H * .62, hh = H * .3, bw = w / K.length;
    K.forEach((k, i) => { const v = (k[5] || 0) / vm * hh; c.fillStyle = k[4] >= k[1] ? 'rgba(255,72,72,.75)' : 'rgba(60,255,138,.7)'; c.fillRect(x0 + i * bw + 1, y1 - v, Math.max(1, bw - 2), v); });
    c.font = `700 ${H * .09}px ${F.cond}`; c.fillStyle = C.white; c.textBaseline = 'alphabetic'; c.fillText(`${K.length} DAILY BARS`, x0, H * .78);
    c.font = `600 ${H * .06}px ${F.mono}`; c.fillStyle = 'rgba(255,214,150,.8)'; c.fillText(fit(c, `${K[0][0]} → ${K[K.length - 1][0]} · ${r.code}`, w), x0, H * .9);
  },
};

// Kenji · 技术面：Cici 那块屏的「线稿 → 彩稿」—— 线稿 = 只有收盘价折线，彩稿 = 红绿蜡烛 + 均线 + 价位线（干活时着色器从左上往右下擦过去）
export function drawChart(c, W, H, color) {
  const r = FINS.res, y0 = head(c, W, H, color ? `CHART · ${r ? r.code : '—'} · DAILY` : 'CHART · SKETCH', color ? (r ? `${r.kline?.length || 0} BARS` : '') : '…', C.green);
  if (!r || !r.kline?.length) { if (color) noTicker(c, W, H, y0, 'Kenji draws the real daily chart here'); else { c.strokeStyle = 'rgba(255,224,170,.5)'; c.lineWidth = 3; c.setLineDash([10, 10]); c.strokeRect(W * .06, y0 + 14, W * .88, H - y0 - 40); c.setLineDash([]); } return; }
  if (color) { drawKline(c, W * .05, y0 + 10, W * .9, H - y0 - 28, r, { color: true, levels: true, font: H * .04 }); return; }
  const K = r.kline, lo = Math.min(...K.map(k => k[4])), hi = Math.max(...K.map(k => k[4])), x0 = W * .05, w = W * .9, yy = y0 + 10, h = H - y0 - 40;
  c.strokeStyle = 'rgba(255,240,210,.9)'; c.lineWidth = 3; c.beginPath(); K.forEach((k, i) => { const x = x0 + w * i / (K.length - 1), y = yy + h * (1 - (k[4] - lo) / ((hi - lo) || 1)); i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.stroke();
}
// Q9 · 量化：Eva 那块屏上滚的代码（因子计算的 Python 示意代码 —— 是代码，不是数据）
export function drawQuant(c, W, H) {
  const L = ['import pandas as pd', 'import numpy as np', 'bars = load_daily(code, days=60)', 'close = bars["close"]', 'ma5, ma10, ma20 = (close.rolling(n).mean() for n in (5, 10, 20))', 'bias = (close - ma5) / ma5', 'vol_ratio = bars["vol"] / bars["vol"].rolling(5).mean()', 'trend = "bull" if ma5[-1] > ma10[-1] > ma20[-1] else "mixed"', 'support = min(ma5[-1], ma10[-1])', 'ctx = pack(bars, news, chips)', 'report = llm.analyze(ctx)  # local qwen2.5:14b', 'assert report.disclaimer', '# research only · no orders', ''];
  const lh = H / 48; c.font = `600 ${lh * .62}px ${F.mono}`; c.textBaseline = 'middle';
  const cols = ['#ffb000', '#ffd27a', '#3cff8a', '#4fc3ff', '#ff8a5a', '#f2ead8'];
  for (let i = 0; i < 48; i++) { const y = i * lh + lh / 2, s = L[i % L.length]; c.fillStyle = 'rgba(255,190,90,.38)'; c.fillText(String(i + 1).padStart(3, ' '), W * .03, y); c.fillStyle = cols[(i * 7) % cols.length]; c.fillText(s, W * .13, y); }
}
export function drawQuantHead(c, W, H) {
  c.font = `700 ${H * .5}px ${F.cond}`; c.textBaseline = 'middle'; c.fillStyle = '#ffb000'; c.fillText('FACTORS.PY', W * .04, H * .48);
  c.font = `600 ${H * .32}px ${F.mono}`; c.fillStyle = '#3cff8a'; c.textAlign = 'right'; c.fillText('● KERNEL READY', W * .96, H * .5); c.textAlign = 'left';
  c.fillStyle = '#ffb000'; c.globalAlpha = .6; c.fillRect(W * .04, H * .9, W * .92, 4); c.globalAlpha = 1;
}

// 忙碌演示（W）/ 样片里屏幕上滚的生成内容（行首都带一个暗色的 · 记号，一眼看得出是演示；真活只滚真实记录）+ 终端配色
export const PAL_FIN = { kw: '#ffb000', str: '#ffd27a', num: '#ff8a5a', com: '#a08a6a', fn: '#4fc3ff', id: '#f2ead8', ok: '#3cff8a', bad: '#ff4848', dim: '#b8955a', task: '#ffd27a' };
export const GEN_FIN = (K, pick, num) => {
  const T = ['600519', '000001', '300750', 'AAPL', 'TSLA', 'NVDA', '00700', '7203.T'];
  return {
    bully: () => pick([() => [['fetch ', K.kw], [pick(T), K.str], [' daily · rows ', K.id], [String(num(40, 80)), K.num], [' ✓', K.ok]], () => [['[', K.id], ['█'.repeat(num(2, 14)), K.ok], ['░'.repeat(num(1, 6)), K.dim], [`] backtest ${num(10, 99)}%`, K.num]], () => [['zzz… ', K.com], ['walk-forward ', K.id], [`fold ${num(1, 9)}/10`, K.num]]])(),
    cici: () => pick([() => [['MA5 ', K.kw], ['> MA10 > MA20 ', K.id], ['bull stack', K.ok]], () => [['draw ', K.fn], ['trendline ', K.id], [`(${num(1, 60)}, ${num(1, 60)})`, K.num]], () => [['RSI14 ', K.kw], [String(num(28, 72)), K.num], [' · MACD ', K.id], [pick(['cross ↑', 'cross ↓', 'flat']), K.str]], () => [['support ', K.ok], ['/ resistance ', K.bad], ['marked', K.id]]])(),
    orbs: () => pick([() => [['GET ', K.kw], [`newswire/${pick(T)}`, K.fn], ['  200', K.ok]], () => [['▸ ', K.dim], [pick(['earnings call', 'filing 8-K', 'guidance update', 'analyst note']), K.str]], () => [['found ', K.id], [`${num(1, 24)} headlines`, K.ok]]])(),
    diandian: () => pick([() => [['FOMC ', K.kw], ['presser · live', K.str]], () => [['UST 10Y ', K.id], ['watching', K.com]], () => [['CPI ', K.kw], ['calendar: ', K.id], [pick(['Tue', 'Wed', 'Thu']), K.str]], () => [['FX ', K.kw], [pick(['USD/CNH', 'EUR/USD', 'USD/JPY']), K.fn], [' tape', K.id]]])(),
    size: () => pick([() => [['sector ', K.kw], [pick(['liquor', 'banks', 'semis', 'EV', 'internet']), K.str], [' · peers ', K.id], [String(num(4, 12)), K.num]], () => [['PE ', K.kw], ['vs peers', K.id], [' · ', K.dim], ['check', K.ok]], () => [['10-K ', K.fn], ['segment table', K.id]]])(),
    eva: () => pick([() => [['alpha = ', K.id], ['rank', K.fn], ['(ret_20d)', K.id]], () => [['ic = ', K.id], ['corr', K.fn], ['(f, fwd)', K.id]], () => [['# ', K.com], ['factor neutralize · sector', K.com]], () => [['w = ', K.id], ['optimize', K.fn], ['(sharpe)', K.id]]])(),
    mireya: () => pick([() => [['VIEW ▸ ', K.kw], [pick(['hold the thesis', 'wait for confirmation', 'risk first']), K.id]], () => [['(beat)', K.com]], () => [['DRAFT ', K.kw], ['house view v', K.id], [String(num(2, 9)), K.num]]])(),
    grey: () => pick([() => [['✓ ', K.ok], [pick(['not investment advice', 'no orders placed', 'sources cited', 'stop level noted']), K.id]], () => [['rule #1: ', K.kw], ['research only', K.id]], () => [[`check ${num(1, 12)}/12 · `, K.dim], ['PASS', K.ok]]])(),
    xiaoshan: () => pick([() => [['NOTE ', K.kw], [pick(T), K.str], [' · typeset', K.id]], () => [['disclaimer ', K.id], ['✓', K.ok]], () => [['send → ', K.id], ['Dodo', K.fn]]])(),
    dodo: () => pick([() => [['⏺ ', K.ok], ['stock', K.fn], [`("${pick(T)}")`, K.str]], () => [['  ⎿ ', K.dim], ['desk running', K.ok]], () => [['✻ ', K.kw], [pick(['Reading the note…', 'Asking the council…', 'Deciding…']), K.com]]])(),
  };
};
