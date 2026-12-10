// mega3d.js — 办公室上空的全息超大屏（总览仪表盘）：中央宽屏 + 左右两块向内斜的副屏 + 底下一条滚动事件条。
// 位置：背墙顶上方（y≈5.5–8.2），正视角全景里在画面上部，不挡任何人和工位。背墙原来的流水线大屏保留为"任务卡墙"，这里只放总览。
// 右副屏 = COUNCIL 板（参谋会：议题、第几轮、每位参谋的要点和回应对象、Dodo 的决议）+ 每位参谋今天的调用次数 / token + Claude 今天的 token。
// 性能：三块屏共用一张 2048×848 的 canvas 纹理（按区域取样），内容 2 Hz 检查、变了才重画；事件条一张 2048×64 小纹理，滚动在着色器里（只改 uRect）。
import * as THREE from 'three';
import { holoMaterial, SCREEN, onScreenTheme } from './holo3d.js';
import { drawKline } from './teams/finance-screens.js';
import { afLegend, NODATA } from './teams/genome-screens.js';
const FONT = SCREEN.font;   // 字体、配色都跟屏幕主题走（场景接口 screen）

const CW = 2048, CH = 848, TOP = 448;
export const MEGA = { center: [0, 7.0, -7.25, 11.2, 2.45], side: [9.05, 6.65, -6.75, 6.2, 2.42, .34], ticker: [0, 5.6, -7.15, 11.2, .3] };
const C = SCREEN.MC;

export function makeMega(scene, { night = true } = {}) {
  const cv = document.createElement('canvas'); cv.width = CW; cv.height = CH; const ctx = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const vTop = 1 - TOP / CH;
  const mk = (w, h, rect, tint, x, y, z, ry = 0) => {
    const m = holoMaterial(night, { map: tex, tint, aspect: w / h, depth: 0, rect, seed: Math.random() });
    const ms = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); ms.position.set(x, y, z); ms.rotation.order = 'YXZ'; ms.rotation.y = ry; ms.rotation.x = -.3; ms.renderOrder = 5; scene.add(ms); return ms;
  };
  const [cx, cy, cz, cw, ch] = MEGA.center, [sx, sy, sz, sw, sh, sry] = MEGA.side;
  const center = mk(cw, ch, [0, vTop, 1, 1 - vTop], C.cyan, cx, cy, cz);
  const left = mk(sw, sh, [0, 0, .5, vTop], C.pink, -sx, sy, sz, sry);
  const right = mk(sw, sh, [.5, 0, .5, vTop], C.blue, sx, sy, sz, -sry);
  // 事件条
  const tcv = document.createElement('canvas'); tcv.width = 2048; tcv.height = 64; const tctx = tcv.getContext('2d');
  const ttex = new THREE.CanvasTexture(tcv); ttex.colorSpace = THREE.SRGBColorSpace; ttex.wrapS = THREE.RepeatWrapping;
  const [tx, ty, tz, tw, th] = MEGA.ticker;
  const tick = new THREE.Mesh(new THREE.PlaneGeometry(tw, th), holoMaterial(night, { map: ttex, tint: C.violet, aspect: tw / th, depth: 0, frame: .6, seed: .77 }));
  tick.position.set(tx, ty, tz); tick.rotation.x = -.3; tick.renderOrder = 5; scene.add(tick);
  const G = { cv, ctx, tex, center, left, right, tick, tcv, tctx, ttex, key: '', tkey: '', last: -9, mats: [center.material, left.material, right.material, tick.material] };
  onScreenTheme(() => { G.key = ''; G.tkey = ''; G.last = -9; });
  return G;
}

const fit = (c, s, maxW) => { s = String(s ?? ''); if (c.measureText(s).width <= maxW) return s; const a = [...s]; while (a.length > 1 && c.measureText(a.join('') + '…').width > maxW) a.pop(); return a.join('') + '…'; };
function tile(c, x, y, w, h, label, value, col, sub) {
  c.fillStyle = 'rgba(40,60,150,.28)'; c.beginPath(); c.roundRect(x, y, w, h, 22); c.fill(); c.strokeStyle = col; c.globalAlpha = .7; c.lineWidth = 3; c.stroke(); c.globalAlpha = 1;
  c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.font = `700 30px ${FONT.cond}`; c.fillStyle = C.dim; c.fillText(label, x + 24, y + 42);
  c.font = `700 92px ${FONT.cond}`; c.fillStyle = col; c.fillText(value, x + 22, y + h - 22);
  if (sub) { c.font = `600 24px ${FONT.mono}`; c.fillStyle = C.dim; c.textAlign = 'right'; c.fillText(sub, x + w - 20, y + h - 30); c.textAlign = 'left'; }
}
// D：live 数据（main.js 每 0.5 秒拼一次）
export function updateMega(G, t, getD) {
  for (const m of G.mats) m.uniforms.uTime.value = t;
  G.tick.material.uniforms.uRect.value.x = (t * .035) % 1;   // 事件条往左滚
  if (t - G.last < .5 && t >= G.last) return; G.last = t;
  const D = typeof getD === 'function' ? getD() : getD;
  const key = JSON.stringify([D.online, D.running, D.pending, D.call, D.done, D.clock, D.cur, D.crew, D.tok, D.cost, D.night, D.shift, D.council, D.ai, D.stages, D.stock ? [D.stock.key, D.stock.run && D.stock.run.stage, D.stock.run && D.stock.run.last, D.stock.run && Math.floor(t)] : null, D.gene ? [D.gene.key, D.gene.run && D.gene.run.stage, D.gene.run && D.gene.run.last] : null]);
  if (key !== G.key) { G.key = key; draw(G.ctx, D); G.tex.needsUpdate = true; }
  const tk = D.log.map(l => l.text).join('|');
  if (tk !== G.tkey) { G.tkey = tk; drawTicker(G.tctx, D.log); G.ttex.needsUpdate = true; }
}
function draw(c, D) {
  c.clearRect(0, 0, CW, CH);
  if (D.stock) drawStockDesk(c, D); else if (D.gene) drawGeneDesk(c, D); else drawCenter(c, D);
  drawSides(c, D);
}
// ===== 金融团队：中央换成「决策仪表盘」—— 最近一次真实分析的日 K（均线 + 支撑 / 压力 / 止损 / 目标线）+ 结论 / 评分 / 关键价位；正在分析时显示七个阶段和这一阶段的真实输出 =====
function drawStockDesk(c, D) {
  const S = D.stock, r = S.res, R = S.run;
  c.textBaseline = 'middle'; c.textAlign = 'left';
  // 顶上一条状态（原来的五个大格子压成一行）
  c.fillStyle = 'rgba(255,176,0,.10)'; c.fillRect(0, 0, CW, 46);
  c.font = `700 30px ${FONT.cond}`; c.fillStyle = C.yellow; c.fillText('DODO CAPITAL · DECISION DASHBOARD', 22, 24);
  c.font = `600 24px ${FONT.mono}`; c.fillStyle = C.white; c.textAlign = 'right';
  c.fillText(`${D.online ? '● LIVE' : '○ OFF'}   RUNNING ${D.running}   ${D.call ? '★ YOUR CALL' : 'CARDS ' + (D.pending || 0)}   DONE ${D.done}   ${D.clock}`, CW - 22, 25); c.textAlign = 'left';
  const y0 = 62;
  if (R) {   // 正在分析：七个阶段 + 这一阶段的人 + 真实输出
    const st = R.stages || [], n = Math.max(1, st.length), gap = 16, bw = (CW - 44 - gap * (n - 1)) / n;
    c.font = `700 44px ${FONT.cond}`; c.fillStyle = C.white; c.fillText(fit(c, `ANALYZING ${R.name || ''} ${R.code}`, 1300), 22, y0 + 30);
    c.font = `700 34px ${FONT.mono}`; c.fillStyle = C.yellow; c.textAlign = 'right'; c.fillText(`${R.pct ?? 0}% · ${R.elapsed || ''}`, CW - 22, y0 + 32); c.textAlign = 'left';
    st.forEach((x, i) => { const bx = 22 + i * (bw + gap), by = y0 + 70, now = i === R.stage, done = i < R.stage;
      c.fillStyle = now ? C.yellow : done ? 'rgba(60,255,138,.18)' : 'rgba(255,176,0,.08)'; c.beginPath(); c.roundRect(bx, by, bw, 118, 14); c.fill(); c.strokeStyle = now ? '#fff3c0' : done ? C.green : 'rgba(255,176,0,.4)'; c.lineWidth = now ? 4 : 2; c.stroke();
      c.textAlign = 'center'; c.font = `700 32px ${FONT.cond}`; c.fillStyle = now ? '#120c04' : C.white; c.fillText(x.label, bx + bw / 2, by + 36);
      c.font = `600 24px ${FONT.sans}`; c.fillStyle = now ? '#3a2600' : 'rgba(255,230,190,.85)'; c.fillText(fit(c, x.cn, bw - 16), bx + bw / 2, by + 70);
      c.font = `600 20px ${FONT.mono}`; c.fillStyle = now ? '#120c04' : done ? C.green : C.dim; c.fillText(fit(c, done ? '✓ ' + (x.names || '') : x.names || '', bw - 16), bx + bw / 2, by + 100); c.textAlign = 'left'; });
    c.font = `600 26px ${FONT.mono}`; (R.lines || []).slice(-5).forEach((l, i) => { c.fillStyle = i === (R.lines.length > 5 ? 4 : R.lines.length - 1) ? C.white : 'rgba(255,230,190,.6)'; c.fillText(fit(c, `${l.who ? l.who + ' › ' : ''}${l.s}`, CW - 60), 22, y0 + 220 + i * 33); });
    c.font = `600 20px ${FONT.mono}`; c.fillStyle = 'rgba(255,120,100,.75)'; c.fillText('RESEARCH ONLY · NOT INVESTMENT ADVICE · 仅供研究，不构成投资建议', 22, TOP - 16);
    return;
  }
  if (!r) {
    c.font = `700 64px ${FONT.cond}`; c.fillStyle = C.yellow; c.fillText('NO TICKER YET', 22, y0 + 90);
    c.font = `600 34px ${FONT.mono}`; c.fillStyle = C.white; c.fillText('type a ticker in the command bar:  600519 · 000001 · AAPL · $TSLA · 00700 · hk00700', 22, y0 + 170);
    c.fillStyle = C.dim; c.fillText('the desk runs the local analysis service (Qwen on this Mac) and shows the decision dashboard here', 22, y0 + 222);
    c.font = `600 22px ${FONT.mono}`; c.fillStyle = 'rgba(255,120,100,.75)'; c.fillText('RESEARCH ONLY · NOT INVESTMENT ADVICE · 仅供研究，不构成投资建议', 22, TOP - 16);
    return;
  }
  // 结果：左边日 K，右边结论
  const kx = 22, kw = 1200, ky = y0 + 6, kh = TOP - y0 - 40;
  c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(kx, ky, kw, kh);
  if (!drawKline(c, kx + 8, ky + 8, kw - 16, kh - 16, r, { color: true, levels: true, font: 21 })) { c.font = `600 28px ${FONT.mono}`; c.fillStyle = C.dim; c.fillText('no daily bars returned', kx + 30, ky + kh / 2); }
  const rx = 1250, act = String(r.action || '') + (r.action_label || '') + (r.advice || ''), vc = /buy|买/.test(act) ? C.green : /sell|卖|减/.test(act) ? C.red : C.yellow;
  c.font = `700 46px ${FONT.sans}`; c.fillStyle = C.white; c.fillText(fit(c, `${r.name}`, 560), rx, y0 + 26); c.font = `700 30px ${FONT.mono}`; c.fillStyle = C.yellow; c.textAlign = 'right'; c.fillText(r.code, CW - 22, y0 + 26); c.textAlign = 'left';
  const chg = Number(r.chg); c.font = `700 34px ${FONT.mono}`; c.fillStyle = chg >= 0 ? '#ff5a4a' : C.green; c.fillText(`${r.price ?? '—'}  ${Number.isFinite(chg) ? (chg >= 0 ? '+' : '') + chg + '%' : ''}`, rx, y0 + 74);
  c.font = `700 92px ${FONT.cond}`; c.fillStyle = vc; c.fillText(fit(c, r.action_label || r.advice || '—', 520), rx, y0 + 150);
  // 评分
  const gx = CW - 92, gy = y0 + 140, gr = 58, sc = Number(r.score);
  c.lineWidth = 12; c.strokeStyle = 'rgba(255,176,0,.18)'; c.beginPath(); c.arc(gx, gy, gr, 0, 6.283); c.stroke();
  if (Number.isFinite(sc)) { c.strokeStyle = vc; c.beginPath(); c.arc(gx, gy, gr, -1.5708, -1.5708 + 6.283 * Math.max(0, Math.min(100, sc)) / 100); c.stroke(); }
  c.textAlign = 'center'; c.font = `700 52px ${FONT.cond}`; c.fillStyle = C.white; c.fillText(r.score ?? '—', gx, gy + 2); c.font = `600 18px ${FONT.mono}`; c.fillStyle = C.dim; c.fillText('SCORE', gx, gy + gr + 22); c.textAlign = 'left';
  c.font = `600 26px ${FONT.sans}`; c.fillStyle = C.white; c.fillText(fit(c, r.one || '', CW - rx - 22), rx, y0 + 226);
  const L = r.levels || {}, lv = [['BUY', L.buy], ['STOP', L.stop], ['TARGET', L.target], ['SUPPORT', L.support], ['RESIST', L.resistance]].filter(x => x[1] != null);
  c.font = `600 24px ${FONT.mono}`; lv.slice(0, 4).forEach(([k, v], i) => { const x = rx + (i % 2) * 380, y = y0 + 270 + Math.floor(i / 2) * 36; c.fillStyle = C.dim; c.fillText(k, x, y); c.fillStyle = k === 'STOP' ? '#ff6a3a' : C.white; c.fillText(fit(c, String(typeof v === 'number' ? v.toFixed(2) : v), 220), x + 130, y); });
  c.font = `600 20px ${FONT.mono}`; c.fillStyle = 'rgba(255,120,100,.8)'; c.fillText('RESEARCH ONLY · NOT INVESTMENT ADVICE · 仅供研究', rx, TOP - 16);
}
// ===== 基因团队：中央换成「基因档案」—— 左栏基因、右栏文献和疾病；中间一栏留给悬在屏前的 3D 全息（DNA 双螺旋 / AlphaFold 蛋白，场景 genelab 画）=====
function drawGeneDesk(c, D) {
  const G = D.gene, r = G.res, R = G.run, L0 = 22, LW = 690, R0 = 1350, RW = CW - R0 - 22, MX0 = 720, MX1 = 1328;
  c.textBaseline = 'middle'; c.textAlign = 'left';
  c.fillStyle = 'rgba(63,224,200,.10)'; c.fillRect(0, 0, CW, 46);
  c.font = `700 30px ${FONT.cond}`; c.fillStyle = C.cyan; c.fillText('DODO GENOMICS · GENE DOSSIER', 22, 24);
  c.font = `600 24px ${FONT.mono}`; c.fillStyle = C.white; c.textAlign = 'right';
  c.fillText(`${D.online ? '● LIVE' : '○ OFF'}   RUNNING ${D.running}   ${D.call ? '★ YOUR CALL' : 'CARDS ' + (D.pending || 0)}   DONE ${D.done}   ${D.clock}`, CW - 22, 25); c.textAlign = 'left';
  // 中间一栏：全息的「投影窗」—— 深色 + 细网格 + 底部图例
  const y0 = 56, y1 = TOP - 8; c.fillStyle = 'rgba(0,0,0,.42)'; c.fillRect(MX0, y0, MX1 - MX0, y1 - y0);
  c.strokeStyle = 'rgba(63,224,200,.12)'; c.lineWidth = 1; for (let x = MX0; x <= MX1; x += 38) { c.beginPath(); c.moveTo(x, y0); c.lineTo(x, y1); c.stroke(); } for (let y = y0; y <= y1; y += 38) { c.beginPath(); c.moveTo(MX0, y); c.lineTo(MX1, y); c.stroke(); }
  c.strokeStyle = 'rgba(63,224,200,.55)'; c.lineWidth = 3; c.strokeRect(MX0, y0, MX1 - MX0, y1 - y0);
  c.font = `600 20px ${FONT.mono}`; c.fillStyle = C.dim; c.textAlign = 'center';
  c.fillText(r?.structure ? `ALPHAFOLD · ${r.alphafold?.id || ''}` : r ? `STRUCTURE · ${NODATA}` : 'DNA · IDLE', (MX0 + MX1) / 2, y0 + 20); c.textAlign = 'left';
  if (r?.structure) afLegend(c, MX0 + 14, y1 - 18, 15, 'rgba(220,240,240,.85)');
  if (R) {   // 正在查：左栏八个阶段，右栏这一阶段的真实请求 / 返回
    c.font = `700 44px ${FONT.cond}`; c.fillStyle = C.white; c.fillText(fit(c, `QUERYING ${R.q}`, LW), L0, y0 + 30);
    (R.stages || []).forEach((x, i) => { const y = y0 + 74 + i * 38, now = i === R.stage, done = i < R.stage;
      c.fillStyle = now ? C.cyan : done ? 'rgba(91,227,138,.16)' : 'rgba(63,224,200,.06)'; c.beginPath(); c.roundRect(L0, y - 16, LW, 32, 8); c.fill();
      c.font = `700 22px ${FONT.cond}`; c.fillStyle = now ? '#071014' : done ? C.green : C.dim; c.fillText(`${done ? '✓' : now ? '▶' : '·'} ${x.label}`, L0 + 12, y + 1);
      c.font = `600 19px ${FONT.mono}`; c.fillText(fit(c, `${x.names || ''} · ${x.db || ''}`, LW - 250), L0 + 230, y + 1); });
    c.font = `700 30px ${FONT.cond}`; c.fillStyle = C.cyan; c.fillText('LIVE FROM THE DATABASES', R0, y0 + 26);
    c.font = `600 21px ${FONT.mono}`; (R.lines || []).slice(-9).forEach((l, i, a) => { c.fillStyle = i === a.length - 1 ? C.white : 'rgba(210,240,236,.62)'; c.fillText(fit(c, `${l.who ? l.who + ' › ' : ''}${l.s}`, RW), R0, y0 + 66 + i * 36); });
    return;
  }
  if (!r) {
    c.font = `700 60px ${FONT.cond}`; c.fillStyle = C.yellow; c.fillText('NO GENE YET', L0, y0 + 60);
    c.font = `600 26px ${FONT.mono}`; c.fillStyle = C.white; c.fillText('type in the command bar:', L0, y0 + 130); c.fillText('TP53 · BRCA1 · CFTR · rs334 · P04637', L0, y0 + 170);
    c.fillStyle = C.dim; c.font = `600 22px ${FONT.mono}`; c.fillText('the lab queries public databases (free, no keys)', L0, y0 + 230);
    ['NCBI Gene · PubMed · dbSNP', 'Ensembl REST', 'UniProtKB / Swiss-Prot', 'AlphaFold DB', 'Human Protein Atlas'].forEach((t, i) => { c.font = `600 26px ${FONT.mono}`; c.fillStyle = [C.green, C.blue, C.yellow, '#65cbf3', C.violet][i]; c.fillText('● ' + t, R0, y0 + 40 + i * 50); });
    c.font = `600 19px ${FONT.mono}`; c.fillStyle = 'rgba(255,140,130,.8)'; c.fillText('RESEARCH & EDUCATION ONLY · NOT MEDICAL ADVICE', L0, TOP - 18);
    return;
  }
  // 结果：左栏基因
  const g = r.ncbi || {}, E = r.ensembl || {}, U = r.uniprot || {}, AF = r.alphafold || {}, P = r.pubmed;
  c.font = `700 96px ${FONT.cond}`; c.fillStyle = r.found ? C.cyan : C.yellow; c.fillText(fit(c, r.symbol || r.q, LW), L0, y0 + 56);
  c.font = `600 28px ${FONT.sans}`; c.fillStyle = C.white; c.fillText(fit(c, r.found ? (g.name || U.name || NODATA) : `not found → ${NODATA}`, LW), L0, y0 + 124);
  const rows = [['LOCUS', [g.cytoband, E.chr ? `chr${E.chr}` : ''].filter(Boolean).join(' · ') || NODATA], ['GRCh38', E.start ? `${E.start.toLocaleString('en-US')}–${E.end.toLocaleString('en-US')} (${E.strand === 1 ? '+' : '−'})` : NODATA], ['PROTEIN', U.length ? `${U.length} aa · ${U.acc}` : NODATA], ['pLDDT', AF.plddt != null ? `mean ${AF.plddt} (AlphaFold DB)` : NODATA], ['IDS', `GeneID ${g.gene_id || NODATA} · ${E.id || NODATA}`]];
  c.font = `600 23px ${FONT.mono}`; rows.forEach(([k, v], i) => { const y = y0 + 172 + i * 38; c.fillStyle = C.dim; c.fillText(k, L0, y); c.fillStyle = C.white; c.fillText(fit(c, v, LW - 150), L0 + 150, y); });
  // 右栏：文献 + 疾病
  c.font = `700 30px ${FONT.cond}`; c.fillStyle = C.yellow; c.fillText(P ? `PUBMED · ${P.total.toLocaleString('en-US')} papers · ${P.year.toLocaleString('en-US')} in 12 mo` : `PUBMED · ${NODATA}`, R0, y0 + 24);
  c.font = `500 21px ${FONT.sans}`; (P?.latest || []).slice(0, 3).forEach((x, i) => { c.fillStyle = 'rgba(232,244,242,.88)'; c.fillText(fit(c, x.title, RW), R0, y0 + 64 + i * 32); });
  const dis = U.diseases || [];
  c.font = `700 26px ${FONT.cond}`; c.fillStyle = C.red; c.fillText('DISEASE · source: UniProt (verbatim)', R0, y0 + 182);
  c.font = `600 21px ${FONT.sans}`; c.fillStyle = C.white; if (!dis.length) c.fillText(NODATA, R0, y0 + 218);
  dis.slice(0, 5).forEach((d, i) => c.fillText(fit(c, `• ${d.name}${d.mim ? ' · MIM ' + d.mim : ''}`, RW), R0, y0 + 218 + i * 31));
  c.font = `600 18px ${FONT.mono}`; c.fillStyle = 'rgba(255,140,130,.85)'; c.fillText('RESEARCH & EDUCATION ONLY · NOT MEDICAL ADVICE · 仅供科研科普', L0, TOP - 16);
}
function drawCenter(c, D) {
  // ===== 中央：KPI + 当前任务流水线 =====
  const tw = 372, gap = 18, y0 = 14, th = 176;
  tile(c, 20, y0, tw, th, 'OFFICE', D.online ? '● LIVE' : '○ OFF', D.online ? C.green : C.red);
  tile(c, 20 + (tw + gap), y0, tw, th, 'AGENTS RUNNING', String(D.running), D.running ? C.yellow : C.white);
  { const n = Math.max(D.pending || 0, D.call ? 1 : 0); tile(c, 20 + (tw + gap) * 2, y0, tw, th, D.call ? '★ AWAITING YOUR CALL' : 'AWAITING YOU', String(n), n ? C.yellow : C.white, D.call ? 'Dodo asks ▸' : n ? 'cards ▸' : ''); }   // 等你拍板（Dodo 在等 Evan 一句话）：标题换成 ★ AWAITING YOUR CALL（原来老板室门上那块灯牌的话），数字 = 待确认的卡片（至少 1）
  tile(c, 20 + (tw + gap) * 3, y0, tw, th, 'DONE TODAY', String(D.done), C.green);
  tile(c, 20 + (tw + gap) * 4, y0, CW - 40 - (tw + gap) * 4, th, D.shift || (D.night ? 'NIGHT SHIFT' : 'DAY SHIFT'), D.clock, C.cyan);
  // 当前任务
  const py = 212, cur = D.cur;
  c.textBaseline = 'middle'; c.font = `700 40px ${FONT.cond}`; c.fillStyle = C.cyan; c.textAlign = 'left';
  c.fillText('CURRENT TASK', 24, py + 20);
  c.font = `700 40px ${FONT.sans}`; c.fillStyle = C.white;
  c.fillText(fit(c, cur ? `${cur.who} · ${cur.desc}` : 'No task · idle office burns 0 tokens', 1240), 290, py + 20);
  if (cur) { c.font = `700 46px ${FONT.cond}`; c.textAlign = 'right'; c.fillStyle = cur.status === 'running' ? C.yellow : cur.status === 'done' ? C.green : C.red; c.fillText(`${cur.pct}%  ·  ${cur.elapsed}`, CW - 26, py + 20); c.textAlign = 'left'; }
  const stages = D.stages ? D.stages.map(x => x[0]) : ['RESEARCH', 'SCRIPT', 'VISUALS', 'MUSIC', 'QA', 'PUBLISH'], cols = D.stages ? D.stages.map(x => x[2]) : [C.blue, '#8fc3e6', C.pink, C.green, C.violet, C.yellow], NS = stages.length, bw = (CW - 48 - (NS - 1) * 34) / NS, by = py + 62, bh = 92;
  stages.forEach((n, i) => {
    const x = 24 + i * (bw + 34), si = cur ? cur.stage : -1, now = i === si, done = cur && (i < si || (now && cur.status === 'done'));
    c.fillStyle = now ? cols[i] : done ? 'rgba(93,255,160,.25)' : 'rgba(60,80,170,.3)'; c.beginPath(); c.roundRect(x, by, bw, bh, 18); c.fill();
    c.strokeStyle = now ? '#ffffff' : done ? C.green : cols[i]; c.lineWidth = now ? 5 : 2.5; c.stroke();
    c.font = `700 ${NS > 6 ? 34 : 46}px ${FONT.cond}`; c.textAlign = 'center'; c.fillStyle = now ? '#160f24' : C.white; c.fillText(fit(c, n, bw - 12), x + bw / 2, by + bh / 2 + 2);
    if (done && !now) { c.font = `700 34px ${FONT.sans}`; c.fillStyle = C.green; c.fillText('✓', x + bw - 26, by + 26); }
    if (i < NS - 1) { c.fillStyle = C.cyan; c.beginPath(); c.moveTo(x + bw + 8, by + bh / 2 - 12); c.lineTo(x + bw + 26, by + bh / 2); c.lineTo(x + bw + 8, by + bh / 2 + 12); c.fill(); }
    if (now && cur) { c.fillStyle = 'rgba(255,255,255,.18)'; c.fillRect(x + 14, by + bh + 12, bw - 28, 16); c.fillStyle = cols[i]; c.fillRect(x + 14, by + bh + 12, (bw - 28) * cur.pct / 100, 16); }
    c.textAlign = 'left';
  });
}
function drawSides(c, D) {
  // ===== 左副屏：全员状态 =====
  const lx = 0, ly = TOP;
  c.font = `700 40px ${FONT.cond}`; c.fillStyle = C.pink; c.textBaseline = 'middle'; c.fillText('CREW', lx + 28, ly + 30);
  c.font = `600 22px ${FONT.mono}`; c.fillStyle = C.dim; c.textAlign = 'right'; c.fillText(`AT DESK ${D.crew.filter(r => r.where === 'desk').length} · LOUNGE ${D.crew.filter(r => r.where === 'lounge').length}`, lx + 1000, ly + 32); c.textAlign = 'left';
  const rh = Math.min(32.5, 330 / Math.max(1, D.crew.length));
  D.crew.forEach((r, i) => {
    const y = ly + 70 + i * rh;
    c.fillStyle = r.col; c.beginPath(); c.arc(lx + 38, y, 9, 0, 6.283); c.fill();
    c.font = `700 ${rh > 28 ? 24 : 21}px ${FONT.sans}`; c.fillStyle = C.white; c.fillText(r.name, lx + 58, y + 1);
    c.font = `700 ${rh > 28 ? 19 : 17}px ${FONT.mono}`; c.fillStyle = r.stCol; c.fillText(fit(c, r.state, 210), lx + 210, y + 1);
    c.font = `600 ${rh > 28 ? 21 : 19}px ${FONT.sans}`; c.fillStyle = 'rgba(230,236,255,.85)'; c.fillText(fit(c, r.task || '—', 420), lx + 430, y + 1);
    c.fillStyle = 'rgba(255,255,255,.14)'; c.fillRect(lx + 870, y - 6, 130, 12); c.fillStyle = r.stCol; c.fillRect(lx + 870, y - 6, 130 * (r.pct || 0) / 100, 12);
  });
  // ===== 右副屏：COUNCIL 板（议题 / 第几轮 / 每位参谋这一轮的要点、谁在回应谁 / Dodo 的决议）+ 参谋用量 + Claude token =====
  const rx = 1024, ry = TOP, T = D.tok, K = D.council, AI = D.ai || [];
  c.textBaseline = 'middle'; c.textAlign = 'left';
  c.font = `700 40px ${FONT.cond}`; c.fillStyle = C.yellow; c.fillText('COUNCIL', rx + 28, ry + 30);
  c.font = `600 22px ${FONT.mono}`; c.fillStyle = C.dim; c.textAlign = 'right';
  c.fillText(K ? (K.rounds > 1 ? `ROUND ${K.r || 1}/${K.rounds}` : 'ONE ROUND') + (K.live ? '  ·  LIVE' : '') : 'ADVISORS ONLY · DODO DECIDES', rx + 1000, ry + 32); c.textAlign = 'left';
  c.font = `600 26px ${FONT.sans}`; c.fillStyle = C.white; c.fillText(fit(c, K ? K.q : 'No council yet · type  @council <topic>  in the command bar', 960), rx + 28, ry + 72);
  AI.forEach((a, i) => {
    const y = ry + 112 + i * 40, row = K && K.rows[a.key];
    c.fillStyle = a.col; c.beginPath(); c.arc(rx + 38, y, 9, 0, 6.283); c.fill();
    c.font = `700 23px ${FONT.sans}`; c.fillStyle = C.white; c.fillText(a.name, rx + 56, y + 1);
    const st = row ? row.st : a.st, stc = row ? row.stCol : a.stCol;
    c.font = `700 17px ${FONT.mono}`; c.fillStyle = stc; c.fillText(fit(c, st, 150), rx + 160, y + 1);
    c.font = `600 20px ${FONT.sans}`; c.fillStyle = 'rgba(230,236,255,.88)';
    const g = row ? (row.to ? row.to + '  ' : '') + (row.gist || '') : a.note || '';
    c.fillText(fit(c, g || '—', 560), rx + 318, y + 1);
    c.font = `600 17px ${FONT.mono}`; c.fillStyle = C.dim; c.textAlign = 'right'; c.fillText(a.use, rx + 1000, y + 1); c.textAlign = 'left';
  });
  const dy = ry + 112 + Math.max(4, AI.length) * 40 + 2;
  if (K && (K.decision || K.host)) {
    const dec = !!K.decision;
    c.fillStyle = dec ? 'rgba(255,210,74,.16)' : 'rgba(255,154,74,.10)'; c.beginPath(); c.roundRect(rx + 22, dy - 4, 980, 58, 14); c.fill(); c.strokeStyle = dec ? C.yellow : C.orange; c.lineWidth = 2.5; c.stroke();
    c.font = `700 24px ${FONT.cond}`; c.fillStyle = dec ? C.yellow : C.orange; const lab = dec ? '★ DODO DECIDES' : 'DODO (HOST)'; c.fillText(lab, rx + 40, dy + 25);
    const lw = c.measureText(lab).width; c.font = `600 21px ${FONT.sans}`; c.fillStyle = C.white; c.fillText(fit(c, dec ? K.decision : K.host, 930 - lw - 30), rx + 60 + lw, dy + 25);
  } else { c.font = `600 20px ${FONT.mono}`; c.fillStyle = C.dim; c.fillText(K ? 'waiting for Dodo to decide…' : 'advisors discuss · Dodo decides · Dodo executes', rx + 40, dy + 25); }
  // Claude 今天：按 Opus 5.5 标价折算的美元（API 等价，不是扣费）+ 相对前 7 天同一时刻的倍数 + 四类花费 + 每小时（柱 = 今天，线 = 7 天平均）+ 前 7 天每天
  const fy = ry + 358, $ = n => n == null ? '—' : n >= 1000 ? '$' + (n / 1000).toFixed(1) + 'k' : n >= 100 ? '$' + n.toFixed(0) : '$' + n.toFixed(2), r = T.ratio, rc = r == null ? C.white : r >= 1.5 ? C.red : r >= 1.1 ? C.yellow : C.green;
  c.fillStyle = 'rgba(255,255,255,.08)'; c.fillRect(rx + 22, fy - 23, 980, 1.5);
  c.textBaseline = 'middle'; c.textAlign = 'left';
  c.font = `700 30px ${FONT.cond}`; c.fillStyle = C.blue; c.fillText('CLAUDE TODAY', rx + 28, fy + 2);
  c.fillStyle = C.white; const w0 = c.measureText('CLAUDE TODAY ').width;
  c.font = `700 34px ${FONT.cond}`; c.fillText($(T.usd), rx + 28 + w0, fy + 2); const w1 = c.measureText($(T.usd) + '  ').width;
  c.font = `700 24px ${FONT.cond}`; c.fillStyle = rc; c.fillText(r == null ? 'NO 7-DAY HISTORY' : `${r.toFixed(1)}× USUAL`, rx + 28 + w0 + w1, fy + 3);
  { const t_ = r == null ? 'NO 7-DAY HISTORY' : `${r.toFixed(1)}× USUAL`; c.font = `700 24px ${FONT.cond}`; const w2 = c.measureText(t_ + '  ').width; c.font = `600 15px ${FONT.mono}`; c.fillStyle = C.dim; c.fillText(fit(c, 'API-EQ · NOT BILLED', 600 - w0 - w1 - w2), rx + 28 + w0 + w1 + w2, fy + 4); }
  const bu = T.by || {}; c.font = `600 16px ${FONT.mono}`; c.fillStyle = C.dim;
  c.fillText(fit(c, `in ${$(bu.input)} · out ${$(bu.output)} · write ${$(bu.write)} · read ${$(bu.read)} · office ${D.cost}`, 600), rx + 28, fy + 30);
  // 每小时
  const gx0 = rx + 650, gx1 = rx + 862, gy0 = fy - 16, gy1 = fy + 32, hs = T.hours || [], ha = T.hours_avg7 || [], hm = Math.max(.01, ...hs, ...ha), kbw = (gx1 - gx0) / 24, hr = new Date().getHours();
  for (let i = 0; i < 24; i++) { const v = (hs[i] || 0) / hm; c.fillStyle = C.cyan; c.globalAlpha = i > hr ? .15 : .8; c.fillRect(gx0 + i * kbw + 1, gy1 - (gy1 - gy0) * v, kbw - 2, (gy1 - gy0) * v + 1); }
  c.globalAlpha = 1; c.strokeStyle = C.orange; c.lineWidth = 2; c.beginPath(); for (let i = 0; i < 24; i++) { const kx = gx0 + i * kbw + kbw / 2, ky = gy1 - (gy1 - gy0) * (ha[i] || 0) / hm; i ? c.lineTo(kx, ky) : c.moveTo(kx, ky); } c.stroke();
  // 前 7 天 + 今天
  const wk = [...(T.week || []), { usd: T.usd, today: true }], wx0 = rx + 880, wx1 = rx + 1000, wm = Math.max(.01, ...wk.map(w => w.usd || 0)), ww = (wx1 - wx0) / Math.max(1, wk.length);
  wk.forEach((w, i) => { const v = (w.usd || 0) / wm; c.fillStyle = w.today ? rc : C.violet; c.globalAlpha = w.today ? 1 : .7; c.fillRect(wx0 + i * ww + 1, gy1 - (gy1 - gy0) * v, ww - 2, (gy1 - gy0) * v + 1); });
  c.globalAlpha = 1;
  if (T.avg7) { const ky = gy1 - (gy1 - gy0) * T.avg7 / wm; c.strokeStyle = 'rgba(255,255,255,.65)'; c.setLineDash([4, 4]); c.lineWidth = 1.5; c.beginPath(); c.moveTo(wx0, ky); c.lineTo(wx1, ky); c.stroke(); c.setLineDash([]); }
}
function drawTicker(c, log) {
  c.clearRect(0, 0, 2048, 64); c.textBaseline = 'middle'; c.font = `600 30px ${FONT.mono}`;
  const items = log.length ? log : [{ text: 'quiet office · idle = 0 tokens', col: '#9fd8ff' }];
  let x = 10;
  while (x < 2048) for (const l of items) { c.fillStyle = l.col; c.fillText(l.text, x, 34); x += c.measureText(l.text).width + 30; c.fillStyle = 'rgba(200,210,255,.4)'; c.fillText('·', x - 20, 34); if (x > 2048) break; }
}
