// teams/genome-screens.js — 基因团队每块屏幕「显示什么」（长什么样仍由场景的 screen 主题管：基因实验室 = 白色仪器外壳 + 深色屏 + 青绿字）。
// 数据一律来自真实的查询结果（GENS.res = 最近一次 genedesk 的结果：NCBI Gene / Ensembl / UniProt / AlphaFold / PubMed / HPA 原样字段）和正在跑的那次（GENS.run）；
// 还没查过任何基因时，屏幕上写「NO GENE YET」并提示在命令栏输基因符号 —— 不画任何假数据。查不到的字段写「无数据」。
import { HC as C, HFONT as F, holoHead as head } from '../holo3d.js';

export const GENS = { res: null, run: null, ver: 0 };
export const NODATA = '无数据';
export const DISC = 'RESEARCH & EDUCATION ONLY · NOT MEDICAL ADVICE · 仅供科研科普，不构成医疗建议';
const TAU = Math.PI * 2;
// AlphaFold DB 的 pLDDT 四档配色（非常高 >90 / 置信 70–90 / 低 50–70 / 非常低 <50）
export const AF_COL = ['#0053D6', '#65CBF3', '#FFDB13', '#FF7D45'];
export const afBand = p => p > 90 ? 0 : p > 70 ? 1 : p > 50 ? 2 : 3;
export const BASE = { A: '#5be38a', C: '#5aa8ff', G: '#ffd84a', T: '#ff5a5a' };
const fit = (c, s, w) => { s = String(s ?? ''); if (c.measureText(s).width <= w) return s; const a = [...s]; while (a.length > 1 && c.measureText(a.join('') + '…').width > w) a.pop(); return a.join('') + '…'; };
const nf = n => n == null ? NODATA : Number(n).toLocaleString('en-US');
export function wrap(c, s, x, y, w, lh, max = 3) { const words = String(s || '').split(/(\s+)/); let line = '', n = 0; for (const wd of words) { if (c.measureText(line + wd).width > w && line.trim()) { c.fillText(line.trim(), x, y + n * lh); line = wd.trimStart(); if (++n >= max) return n; } else line += wd; } if (line.trim() && n < max) { c.fillText(n === max - 1 ? fit(c, line.trim(), w) : line.trim(), x, y + n * lh); n++; } return n; }
function noGene(c, W, H, y0, what) {
  c.textAlign = 'left'; c.textBaseline = 'middle';
  c.font = `700 ${H * .11}px ${F.cond}`; c.fillStyle = C.yellow; c.fillText('NO GENE YET', W * .045, y0 + H * .16);
  c.font = `600 ${H * .058}px ${F.mono}`; c.fillStyle = 'rgba(200,240,232,.75)'; c.fillText(fit(c, what, W * .9), W * .045, y0 + H * .3);
  c.fillText(fit(c, 'type  TP53 · BRCA1 · CFTR · rs334 · P04637  in the command bar', W * .9), W * .045, y0 + H * .42);
}
const disc = (c, W, H, y = H * .95) => { c.font = `600 ${H * .042}px ${F.mono}`; c.fillStyle = 'rgba(160,230,220,.6)'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(fit(c, DISC, W * .91), W * .045, y); };
const runOf = slot => { const R = GENS.run; if (!R || R.stage < 0) return null; const S = R.stages[R.stage]; return S && (S.who || []).includes(slot) ? S : null; };
export const symOf = r => r?.symbol || r?.q || '';
export const nameOf = r => r?.ncbi?.name || r?.uniprot?.name || NODATA;
export function locOf(r) { const E = r?.ensembl, g = r?.ncbi; const band = g?.cytoband || ''; const co = E?.start ? `chr${E.chr}:${E.start.toLocaleString('en-US')}-${E.end.toLocaleString('en-US')} (${E.strand === 1 ? '+' : '−'})` : ''; return [band, co].filter(Boolean).join(' · ') || NODATA; }

// —— 蛋白结构的 2D 投影（Tomás 的屏、档案卡、超大屏共用）：按 CA 画一条线，按 pLDDT 着色；sketch = 只画灰线 ——
export function drawTrace(c, st, cx, cy, R, { yaw = 0, pitch = .35, width = 3, sketch = false, alpha = 1 } = {}) {
  if (!st || !st.ca || st.n < 3) return false;
  const n = st.n, P = st.ca, k = R / Math.max(8, st.radius * .62), cy_ = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  const pts = new Array(n);
  for (let i = 0; i < n; i++) { const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; const x1 = x * cy_ + z * sy, z1 = -x * sy + z * cy_; const y2 = y * cp - z1 * sp, z2 = y * sp + z1 * cp; pts[i] = [cx + x1 * k, cy - y2 * k, z2]; }
  const order = [...Array(n - 1).keys()].sort((a, b) => pts[a][2] + pts[a + 1][2] - pts[b][2] - pts[b + 1][2]);   // 远的先画
  c.lineCap = 'round'; c.globalAlpha = alpha;
  const zs = pts.map(p => p[2]), zmin = Math.min(...zs), zmax = Math.max(...zs);
  for (const i of order) {
    const a = pts[i], b = pts[i + 1], d = ((a[2] + b[2]) / 2 - zmin) / ((zmax - zmin) || 1), ss = st.ss?.[i];
    c.strokeStyle = sketch ? `rgba(200,220,220,${.35 + .45 * d})` : AF_COL[afBand(st.plddt[i])];
    c.lineWidth = width * (sketch ? 1 : ss === 'H' ? 2.1 : ss === 'E' ? 1.7 : 1) * (.65 + .55 * d);
    if (!sketch) c.globalAlpha = alpha * (.55 + .45 * d);
    c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke();
  }
  c.globalAlpha = 1; return true;
}
export function afLegend(c, x, y, s, ink = 'rgba(220,240,240,.85)') {
  const L = [['>90', 'very high'], ['70–90', 'confident'], ['50–70', 'low'], ['<50', 'very low']];
  c.font = `600 ${s}px ${F.mono}`; c.textBaseline = 'middle'; c.textAlign = 'left'; let xx = x;
  L.forEach(([v, n], i) => { c.fillStyle = AF_COL[i]; c.fillRect(xx, y - s * .4, s * .8, s * .8); c.fillStyle = ink; const t = `${v} ${n}`; c.fillText(t, xx + s * 1.1, y); xx += s * 1.1 + c.measureText(t).width + s * 1.2; });
  return xx;
}

export const DRAW = {
  // Dodo：实验室调度图（中心 Dodo，连线到八位成员；这一阶段的人亮着，线上有亮点在跑）
  dodo(c, W, H, s) {
    const R = GENS.run, y0 = head(c, W, H, 'LAB DISPATCH', R ? `${R.q} · ${R.stage + 1}/${R.stages.length}` : `RUNNING ${s.running ?? 0}`, C.orange);
    const cx = W * .5, cy = y0 + (H - y0) * .5, Rr = (H - y0) * .38;
    const nodes = [['Greta', 'mireya', C.cyan], ['Hana', 'diandian', C.yellow], ['Yusuf', 'size', C.green], ['Tomás', 'cici', C.blue], ['SEQ-9', 'eva', C.green], ['Elias', 'grey', C.red], ['Lucía', 'xiaoshan', C.violet], ['Kwame', 'bully', C.blue]];
    const act = R && R.stage >= 0 ? R.stages[R.stage].who : [];
    nodes.forEach(([n, k, col], i) => {
      const a = -Math.PI * .5 + (i - 3.5) * .44, x = cx + Math.cos(a) * Rr * 2.05, y = cy + Math.sin(a) * Rr * .25 + (i % 2 ? Rr * .55 : -Rr * .1) + Rr * .28;
      const on = act.includes(k) || (s.active || []).includes(n);
      c.strokeStyle = on ? col : 'rgba(150,220,210,.28)'; c.lineWidth = on ? 5 : 2.5; c.setLineDash(on ? [] : [6, 8]); c.beginPath(); c.moveTo(cx, cy); c.lineTo(x, y); c.stroke(); c.setLineDash([]);
      if (on) { const u = ((s.t || 0) * .9 + i * .23) % 1; c.fillStyle = C.white; c.beginPath(); c.arc(cx + (x - cx) * u, cy + (y - cy) * u, 6, 0, TAU); c.fill(); }
      c.fillStyle = on ? col : 'rgba(150,220,210,.38)'; c.beginPath(); c.arc(x, y, 13, 0, TAU); c.fill();
      c.font = `600 ${H * .058}px ${F.sans}`; c.textAlign = 'center'; c.fillStyle = on ? C.white : 'rgba(210,240,235,.7)'; c.fillText(n, x, y + 30); c.textAlign = 'left';
    });
    c.fillStyle = C.orange; c.beginPath(); c.roundRect(cx - 52, cy - 28, 104, 56, 10); c.fill();
    c.fillStyle = '#120c04'; c.font = `700 ${H * .075}px ${F.cond}`; c.textAlign = 'center'; c.fillText('DODO', cx, cy + 3); c.textAlign = 'left';
    c.font = `600 ${H * .05}px ${F.mono}`; c.fillStyle = 'rgba(200,240,232,.8)'; c.fillText(fit(c, R ? `▶ ${R.q} · ${R.stages[R.stage]?.label || 'STARTING'} · ${R.stages[R.stage]?.db || ''}` : 'type a gene → the lab runs it · Dodo decides', W * .91), W * .045, H * .94);
  },
  // Greta · 首席科学家：GENE DOSSIER —— 基因符号、全名、位置、蛋白长度、AlphaFold 置信度、文献数 + NCBI 摘要开头
  mireya(c, W, H) {
    const r = GENS.res, y0 = head(c, W, H, 'GENE DOSSIER', r ? r.date?.slice(5) || '' : 'CHIEF SCIENTIST', C.cyan);
    if (!r) { noGene(c, W, H, y0, 'the dossier is built from public databases'); return; }
    c.textBaseline = 'middle'; c.textAlign = 'left';
    c.font = `700 ${H * .2}px ${F.cond}`; c.fillStyle = r.found ? C.cyan : C.yellow; c.fillText(fit(c, symOf(r), W * .5), W * .045, y0 + H * .12);
    c.font = `600 ${H * .058}px ${F.sans}`; c.fillStyle = C.white; c.fillText(fit(c, r.found ? nameOf(r) : `not found in human gene databases → ${NODATA}`, W * .91), W * .045, y0 + H * .27);
    const rows = [['LOCUS', locOf(r)], ['PROTEIN', r.uniprot?.length ? `${r.uniprot.length} aa · ${r.uniprot.acc}` : NODATA], ['ALPHAFOLD', r.alphafold ? `mean pLDDT ${r.alphafold.plddt}` : NODATA], ['PUBMED', r.pubmed ? `${nf(r.pubmed.total)} papers` : NODATA]];
    c.font = `600 ${H * .05}px ${F.mono}`; rows.forEach(([k, v], i) => { const y = y0 + H * (.38 + i * .075); c.fillStyle = 'rgba(160,230,220,.7)'; c.fillText(k, W * .045, y); c.fillStyle = C.white; c.fillText(fit(c, v, W * .7), W * .26, y); });
    c.font = `500 ${H * .048}px ${F.sans}`; c.fillStyle = 'rgba(220,240,238,.85)'; wrap(c, r.ncbi?.summary || '', W * .045, y0 + H * .72, W * .91, H * .062, 2);
    disc(c, W, H);
  },
  // Hana · 文献研究：PUBMED —— 检索式、总数、近 12 个月、按出版日期最新的几篇标题（原文）
  diandian(c, W, H) {
    const r = GENS.res, run = runOf('diandian'), P = r?.pubmed, y0 = head(c, W, H, 'PUBMED', run ? 'SEARCHING ▶' : P ? P.term : 'LITERATURE', C.yellow);
    if (!r) { noGene(c, W, H, y0, 'paper counts come straight from NCBI E-utilities'); return; }
    if (!P) { c.font = `700 ${H * .09}px ${F.cond}`; c.fillStyle = C.yellow; c.textBaseline = 'middle'; c.fillText(NODATA, W * .045, y0 + H * .15); return; }
    c.textBaseline = 'middle'; c.textAlign = 'left';
    c.font = `700 ${H * .17}px ${F.cond}`; c.fillStyle = C.white; c.fillText(nf(P.total), W * .045, y0 + H * .11);
    c.font = `600 ${H * .048}px ${F.mono}`; c.fillStyle = 'rgba(255,230,160,.8)'; c.fillText(fit(c, `papers · ${P.term} · ${nf(P.year)} in last 12 mo`, W * .55), W * .045 + c.measureText(nf(P.total)).width * 0 + W * .0, y0 + H * .21);
    let y = y0 + H * .31; c.font = `500 ${H * .046}px ${F.sans}`;
    for (const x of (P.latest || []).slice(0, 4)) { c.fillStyle = C.yellow; c.font = `600 ${H * .04}px ${F.mono}`; c.fillText(fit(c, `PMID ${x.pmid} · ${x.date} · ${x.journal}`, W * .91), W * .045, y); y += H * .055; c.fillStyle = C.white; c.font = `500 ${H * .046}px ${F.sans}`; y += wrap(c, x.title, W * .045, y, W * .91, H * .055, 1) * H * .055 + H * .03; if (y > H * .9) break; }
  },
  // Yusuf · 生物信息学：GENOME BROWSER —— 染色体条（按 Ensembl 的染色体长度标出位置）+ 规范转录本的外显子轨道（真实坐标）
  size(c, W, H) {
    const r = GENS.res, run = runOf('size'), E = r?.ensembl, y0 = head(c, W, H, 'GENOME BROWSER', run ? 'QUERYING ▶' : E ? E.assembly || '' : 'BIOINFO', C.green);
    if (!r) { noGene(c, W, H, y0, 'coordinates come from Ensembl REST'); return; }
    if (!E) { c.font = `700 ${H * .09}px ${F.cond}`; c.fillStyle = C.yellow; c.textBaseline = 'middle'; c.fillText(`Ensembl: ${NODATA}`, W * .045, y0 + H * .15); return; }
    c.textBaseline = 'middle'; c.textAlign = 'left';
    c.font = `700 ${H * .09}px ${F.cond}`; c.fillStyle = C.white; c.fillText(fit(c, `chr${E.chr} · ${r.ncbi?.cytoband || ''}`, W * .6), W * .045, y0 + H * .08);
    c.font = `600 ${H * .046}px ${F.mono}`; c.fillStyle = 'rgba(190,240,200,.8)'; c.textAlign = 'right'; c.fillText(fit(c, `${E.id} · ${E.biotype}`, W * .5), W * .955, y0 + H * .08); c.textAlign = 'left';
    // 染色体条 + 位置
    const bx = W * .045, bw = W * .91, by = y0 + H * .2, bh = H * .07;
    c.fillStyle = 'rgba(160,230,180,.18)'; c.beginPath(); c.roundRect(bx, by, bw, bh, bh / 2); c.fill(); c.strokeStyle = 'rgba(160,230,180,.6)'; c.lineWidth = 2; c.stroke();
    if (E.chr_len) { const u = (E.start + E.end) / 2 / E.chr_len; c.fillStyle = C.red; c.fillRect(bx + bw * u - 3, by - 6, 6, bh + 12); c.font = `600 ${H * .04}px ${F.mono}`; c.fillStyle = C.white; c.textAlign = u > .7 ? 'right' : 'left'; c.fillText(`${(E.start / 1e6).toFixed(2)} Mb / ${(E.chr_len / 1e6).toFixed(0)} Mb`, bx + bw * u + (u > .7 ? -10 : 10), by + bh + H * .045); c.textAlign = 'left'; }
    // 基因模型：外显子 + 内含子线 + 方向箭头
    const gy = y0 + H * .52, gx = W * .045, gw = W * .91, span = E.end - E.start || 1, X = p => gx + gw * (p - E.start) / span;
    c.strokeStyle = 'rgba(200,240,210,.7)'; c.lineWidth = 2; c.beginPath(); c.moveTo(gx, gy); c.lineTo(gx + gw, gy); c.stroke();
    c.fillStyle = 'rgba(200,240,210,.7)'; for (let x = gx + 24; x < gx + gw - 10; x += 46) { const d = E.strand === 1 ? 1 : -1; c.beginPath(); c.moveTo(x - 5 * d, gy - 6); c.lineTo(x + 5 * d, gy); c.lineTo(x - 5 * d, gy + 6); c.fill(); }
    const cds = E.cds || [null, null];
    for (const [a, b] of E.exons || []) { const inC = cds[0] != null && b >= cds[0] && a <= cds[1]; const h = inC ? H * .12 : H * .07; c.fillStyle = inC ? C.green : 'rgba(150,220,170,.65)'; c.fillRect(X(a), gy - h / 2, Math.max(2, X(b) - X(a)), h); }
    c.font = `600 ${H * .045}px ${F.mono}`; c.fillStyle = C.white;
    c.fillText(fit(c, `${E.canonical || NODATA} · ${E.exons?.length || 0} exons · ${E.transcripts || 0} transcripts · ${E.strand === 1 ? '+' : '−'} strand`, W * .91), W * .045, y0 + H * .69);
    c.fillStyle = 'rgba(190,240,200,.7)'; c.fillText(fit(c, `${E.start.toLocaleString('en-US')} – ${E.end.toLocaleString('en-US')} · ${((E.end - E.start + 1) / 1000).toFixed(1)} kb`, W * .91), W * .045, y0 + H * .77);
    c.font = `600 ${H * .04}px ${F.mono}`; c.fillStyle = 'rgba(160,220,200,.55)'; c.fillText('source: Ensembl REST · rest.ensembl.org', W * .045, H * .95);
  },
  // Elias · 质量与合规：交叉核对清单（每一条都是真的比对结果）+ 合规条目
  grey(c, W, H) {
    const r = GENS.res, run = runOf('grey'), y0 = head(c, W, H, 'QC & ETHICS', run ? 'CHECKING ▶' : r ? 'SIGNED OFF' : 'STANDBY', C.red);
    const Q = r?.qc || [['public reference databases only', true], ['no personal / patient data', true], ['disclaimer attached', true]].map(([check, ok]) => ({ check, ok, detail: '' }));
    const lh = Math.min(H * .085, (H * .9 - y0) / Math.max(5, Q.length));
    Q.slice(0, 9).forEach((q, i) => { const y = y0 + lh * (i + .6), ok = q.ok; c.strokeStyle = ok ? C.green : C.red; c.lineWidth = 3; c.strokeRect(W * .045, y - lh * .3, lh * .6, lh * .6);
      c.lineWidth = 4; c.beginPath(); if (ok) { c.moveTo(W * .045 + 5, y); c.lineTo(W * .045 + lh * .26, y + lh * .2); c.lineTo(W * .045 + lh * .55, y - lh * .25); } else { c.moveTo(W * .045 + 6, y - lh * .2); c.lineTo(W * .045 + lh * .5, y + lh * .2); c.moveTo(W * .045 + lh * .5, y - lh * .2); c.lineTo(W * .045 + 6, y + lh * .2); } c.stroke();
      c.font = `600 ${lh * .44}px ${F.sans}`; c.fillStyle = C.white; c.textBaseline = 'middle'; c.textAlign = 'left'; c.fillText(fit(c, q.check + (q.detail ? `  ·  ${q.detail}` : ''), W * .84), W * .045 + lh * .9, y); });
    disc(c, W, H);
  },
  // Lucía · 实验员（竖屏）：EXPRESSION & LOCATION —— Human Protein Atlas 的亚细胞定位（细胞示意图里点亮对应的区室）+ 组织特异性
  xiaoshan(c, W, H) {
    const r = GENS.res, run = runOf('xiaoshan'), Hp = r?.hpa;
    c.strokeStyle = C.violet; c.lineWidth = 6; c.beginPath(); c.roundRect(10, 10, W - 20, H - 20, 30); c.stroke();
    c.font = `700 ${W * .1}px ${F.cond}`; c.fillStyle = C.violet; c.textBaseline = 'alphabetic'; c.textAlign = 'left'; c.fillText(run ? 'IMAGING…' : 'LOCATION', 30, 70);
    if (!r) { c.font = `600 ${W * .055}px ${F.mono}`; c.fillStyle = 'rgba(220,210,255,.7)'; c.fillText('no gene yet', 30, 120); return; }
    const all = [...(Hp?.main || []), ...(Hp?.extra || [])].join(' ').toLowerCase(), on = k => new RegExp(k).test(all);
    const cx = W / 2, cy = H * .33, R = W * .36;
    c.lineWidth = 4; c.strokeStyle = on('plasma membrane|cell junction') ? C.green : 'rgba(200,190,255,.5)'; c.fillStyle = on('cytosol|cytoplasm') ? 'rgba(91,227,138,.25)' : 'rgba(180,160,255,.08)';
    c.beginPath(); c.ellipse(cx, cy, R, R * .78, 0, 0, TAU); c.fill(); c.stroke();
    c.fillStyle = on('nucleoplasm|nucle(us|ar)') ? 'rgba(90,168,255,.75)' : 'rgba(90,168,255,.18)'; c.beginPath(); c.ellipse(cx - R * .08, cy + R * .02, R * .42, R * .34, .2, 0, TAU); c.fill();
    c.fillStyle = on('nucleol') ? '#ffd84a' : 'rgba(255,216,74,.2)'; c.beginPath(); c.arc(cx - R * .02, cy - R * .02, R * .09, 0, TAU); c.fill();
    c.fillStyle = on('mitochondri') ? C.red : 'rgba(255,90,90,.18)'; for (const [dx, dy] of [[.55, -.3], [.5, .35], [-.55, .4]]) { c.beginPath(); c.ellipse(cx + R * dx, cy + R * dy, R * .13, R * .06, .5, 0, TAU); c.fill(); }
    c.fillStyle = on('vesicle|endosome|lysosome') ? C.violet : 'rgba(180,160,255,.2)'; for (const [dx, dy] of [[.3, -.55], [-.35, -.5], [.68, .05]]) { c.beginPath(); c.arc(cx + R * dx, cy + R * dy, R * .06, 0, TAU); c.fill(); }
    c.font = `600 ${W * .05}px ${F.mono}`; c.fillStyle = C.white; let y = H * .66;
    const lines = Hp ? [`main: ${(Hp.main || []).join(', ') || NODATA}`, `also: ${(Hp.extra || []).join(', ') || NODATA}`, `tissue: ${Hp.tissue || NODATA}`, `${Hp.evidence || ''}`] : [`Human Protein Atlas: ${NODATA}`];
    for (const l of lines) { y += wrap(c, l, 30, y, W - 60, W * .065, 2) * W * .065 + W * .02; }
    c.font = `600 ${W * .04}px ${F.mono}`; c.fillStyle = 'rgba(220,210,255,.55)'; c.fillText('source: proteinatlas.org', 30, H - 36);
  },
  // Kwame · 计算集群：NODE 0 —— 解析结构的那一段是真的任务（mmCIF → CA 坐标）；平时打盹，显示上一个任务
  bully(c, W, H, s) {
    const r = GENS.res, run = runOf('bully'), ST = r?.structure, y0 = head(c, W, H, run ? 'NODE 0 · PARSING' : 'NODE 0 · HPC', run ? '▶' : 'zzz', C.blue);
    c.textBaseline = 'alphabetic'; c.textAlign = 'left';
    if (run) { const u = ((s.t || 0) * .5) % 1; c.strokeStyle = C.blue; c.lineWidth = 4; c.strokeRect(W * .05, y0 + 18, W * .9, H * .2); c.fillStyle = C.blue; c.fillRect(W * .05 + 6, y0 + 24, (W * .9 - 12) * u, H * .2 - 12); c.font = `700 ${H * .1}px ${F.cond}`; c.fillStyle = C.white; c.fillText(fit(c, `mmCIF → CA trace · ${GENS.run?.q || ''}`, W * .9), W * .05, H * .78); return; }
    c.font = `700 ${H * .11}px ${F.cond}`; c.fillStyle = C.white; c.fillText(ST ? `${ST.n} RESIDUES PARSED` : 'QUEUE EMPTY', W * .05, y0 + H * .22);
    c.font = `600 ${H * .065}px ${F.mono}`; c.fillStyle = 'rgba(190,215,255,.8)';
    c.fillText(fit(c, ST ? `${r.alphafold?.id || ''} · helix ${ST.helix} · strand ${ST.strand}` : 'zzz… waiting for a structure job', W * .9), W * .05, y0 + H * .38);
    if (ST) c.fillText(fit(c, `last job: ${r.date || ''}`, W * .9), W * .05, y0 + H * .52);
  },
};

// Tomás · 结构生物学：Cici 那块屏的「线稿 → 彩稿」—— 线稿 = 灰色的 CA 走线，彩稿 = 按 pLDDT 着色的结构（干活时着色器从左上往右下擦过去）
export function drawStructure(c, W, H, color) {
  const r = GENS.res, ST = r?.structure, y0 = head(c, W, H, color ? `STRUCTURE · ${r?.alphafold?.id || '—'}` : 'STRUCTURE · TRACE', ST ? `${ST.n} AA` : '', C.blue);
  if (!ST) { if (color) noGene(c, W, H, y0, r ? `AlphaFold DB: ${NODATA}` : 'Tomás draws the AlphaFold model here'); else { c.strokeStyle = 'rgba(200,230,240,.45)'; c.lineWidth = 3; c.setLineDash([10, 10]); c.strokeRect(W * .06, y0 + 14, W * .88, H - y0 - 40); c.setLineDash([]); } return; }
  drawTrace(c, ST, W * .5, y0 + (H - y0) * .47, (H - y0) * .42, { yaw: .6, pitch: .3, width: W / 300, sketch: !color });
  if (color) { afLegend(c, W * .045, H * .94, H * .036); c.font = `600 ${H * .038}px ${F.mono}`; c.fillStyle = C.white; c.textAlign = 'right'; c.fillText(`mean pLDDT ${r.alphafold?.plddt ?? NODATA}`, W * .955, y0 + H * .05); c.textAlign = 'left'; }
}
// SEQ-9 · 测序平台：Eva 那块屏上滚的「碱基读数」—— 规范转录本的编码序列（Ensembl 原样，按碱基上色）；没有就写 NO SEQUENCE
export function drawSeq(c, W, H) {
  const r = GENS.res, seq = r?.cds?.seq || '';
  const lh = H / 48; c.font = `600 ${lh * .62}px ${F.mono}`; c.textBaseline = 'middle';
  if (!seq) { for (let i = 0; i < 48; i++) { c.fillStyle = 'rgba(120,200,190,.35)'; c.fillText(i % 6 === 2 ? (r ? `CDS: ${NODATA}` : 'NO GENE YET · type TP53 in the command bar') : '·', W * .04, i * lh + lh / 2); } return; }
  const per = 30, cw = c.measureText('A').width;
  for (let i = 0; i < 48; i++) {
    const off = (i * per) % seq.length, s = (seq + seq).slice(off, off + per), y = i * lh + lh / 2;
    c.fillStyle = 'rgba(120,200,190,.45)'; c.fillText(String(off + 1).padStart(5, ' '), W * .02, y);
    for (let k = 0; k < s.length; k++) { c.fillStyle = BASE[s[k]] || '#cfe'; c.fillText(s[k], W * .17 + k * cw * 1.25 + Math.floor(k / 10) * cw * .9, y); }
  }
}
export function drawSeqHead(c, W, H) {
  const r = GENS.res;
  c.font = `700 ${H * .5}px ${F.cond}`; c.textBaseline = 'middle'; c.fillStyle = '#3fe0c8'; c.textAlign = 'left'; c.fillText(r?.cds?.seq ? `BASECALLS · ${r.cds.id}` : 'BASECALLS', W * .04, H * .48);
  c.font = `600 ${H * .32}px ${F.mono}`; c.fillStyle = '#5be38a'; c.textAlign = 'right'; c.fillText(r?.cds?.seq ? `CDS ${r.cds.seq.length} nt` : '● READY', W * .96, H * .5); c.textAlign = 'left';
  c.fillStyle = '#3fe0c8'; c.globalAlpha = .6; c.fillRect(W * .04, H * .9, W * .92, 4); c.globalAlpha = 1;
}

// 忙碌演示（W）/ 样片里屏幕上滚的生成内容（行首都带一个暗色的 · 记号，一眼看得出是演示；真活只滚真实记录）+ 终端配色
export const PAL_GENE = { kw: '#3fe0c8', str: '#ffd84a', num: '#ff9a6a', com: '#7a9a96', fn: '#5aa8ff', id: '#e6f4f2', ok: '#5be38a', bad: '#ff5a5a', dim: '#6fa8a0', task: '#ffd84a' };
export const GEN_GENE = (K, pick, num) => {
  const G = ['TP53', 'BRCA1', 'CFTR', 'HBB', 'APOE', 'EGFR', 'KRAS', 'MYC'];
  return {
    size: () => pick([() => [['GET ', K.kw], ['lookup/symbol/', K.fn], [pick(G), K.str], ['  200', K.ok]], () => [['bcftools ', K.fn], ['view -r chr', K.id], [String(num(1, 22)), K.num]], () => [['nextflow ', K.fn], ['run ', K.id], ['align.nf', K.str]]])(),
    eva: () => pick([() => [['basecall ', K.kw], ['lane ', K.id], [String(num(1, 8)), K.num], [' ✓', K.ok]], () => [['ACGT', K.ok], ['TTAG', K.bad], ['GCCA', K.fn], ['…', K.dim]], () => [['demux ', K.kw], ['index ', K.id], [`i7-${num(1, 96)}`, K.str]]])(),
    diandian: () => pick([() => [['esearch ', K.kw], ['pubmed ', K.id], [`${pick(G)}[tiab]`, K.str]], () => [['▸ ', K.dim], [pick(['review', 'cohort study', 'case report', 'meta-analysis']), K.str]], () => [['cite ', K.fn], [`PMID …`, K.dim]]])(),
    cici: () => pick([() => [['fold ', K.kw], ['helix ', K.id], ['α', K.str]], () => [['pLDDT ', K.kw], ['colour by ', K.id], ['confidence', K.ok]], () => [['superpose ', K.fn], ['chain A', K.id]]])(),
    xiaoshan: () => pick([() => [['pipette ', K.kw], [`${num(2, 50)} µL`, K.num]], () => [['label ', K.fn], ['tube ', K.id], [`#${num(1, 96)}`, K.num]], () => [['PCR ', K.kw], ['program ', K.id], ['saved', K.ok]]])(),
    bully: () => pick([() => [['zzz… ', K.com], ['queue ', K.id], ['empty', K.dim]], () => [['[', K.id], ['█'.repeat(num(2, 14)), K.ok], ['░'.repeat(num(1, 6)), K.dim], [']', K.id]]])(),
    grey: () => pick([() => [['✓ ', K.ok], [pick(['de-identified', 'sources cited', 'not medical advice', 'public data only']), K.id]], () => [[`check ${num(1, 8)}/8 · `, K.dim], ['PASS', K.ok]]])(),
    mireya: () => pick([() => [['DOSSIER ▸ ', K.kw], [pick(G), K.str]], () => [['(what is the control?)', K.com]], () => [['hypothesis ', K.kw], ['v', K.id], [String(num(2, 9)), K.num]]])(),
    orbs: () => pick([() => [['GET ', K.kw], [pick(['eutils', 'ensembl', 'uniprot', 'alphafold', 'proteinatlas']), K.fn], ['  200', K.ok]], () => [['cache ', K.id], ['hit', K.ok]]])(),
    dodo: () => pick([() => [['⏺ ', K.ok], ['gene', K.fn], [`("${pick(G)}")`, K.str]], () => [['  ⎿ ', K.dim], ['lab running', K.ok]], () => [['✻ ', K.kw], [pick(['Reading the dossier…', 'Asking the council…', 'Deciding…']), K.com]]])(),
  };
};
