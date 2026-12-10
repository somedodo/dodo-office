// overlay.js — 2D 叠加层的「标签」：名牌 / 状态签（进度、交活、出错、等你拍板）/ 粒子球的想法 / 纸飞机标签 / 客厅聊天泡 / 场景自己的小标签。
// 所有场景共用这一层的「规矩」，外观由场景的 tags 主题决定（scenes/<id>.js 的 tags 字段，见 scenes/README.md §4b）。
//
// 规矩（2026-10-25 去拥挤）：
//   分级  P0 必须看到：出错、等 Evan 拍板、Dodo 拍板、交活卡片（飞向镜头的纸飞机）、金色纸飞机
//         P1 正在干活的人（进度签）、刚交活 10 秒内、派活 / 交活的纸飞机、场景小标签
//         P2 名牌、粒子球的想法、客厅聊天泡、交活很久了的 ✓ 签
//   合并  同一个人（who 相同）的名牌 + 状态签 + 出错 → 一张签：标题 = 名字，正文 = 最要紧的那条状态，进度条叠在底边
//   全景  P0、P1 全显示；P2 同时最多 N 个（默认 3）：想法 / 聊天泡（来了就是新鲜事）最多占 2 个，其余名额给名牌轮播（每 4 秒换一组，淡入淡出，按画面从左到右分组，一组里的名牌散在全屋）
//   近景  镜头推近（距离 < 全景的 ~60%）时，镜头看着的那一片（注视点附近）P2 全部显示，片外的 P2 不显示
//   避让  每张签在锚点周围找位置（上 / 左右 / 斜上 / 下，两圈），代价 = 压到别的签（很重）+ 压到角色的脸（重）+ 压到全息屏主体（中）+ 离锚点远（轻）；
//         P2 只要压到别的签 / 脸 / 屏幕主体太多就不画（等下一轮或推近再看）；P0 / P1 一定画，离锚点远了拉一根细引线
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const ease = u => 1 - Math.pow(1 - clamp(u), 3);
const hashS = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return ((h >>> 0) % 10000) / 10000; };
export const P0 = 0, P1 = 1, P2 = 2;

// ---------- 默认主题（= 原来的霓虹 / 白天：名牌是角色色的胶囊，状态签是深色框 + 彩色细边 + 等宽字）----------
export const LEGACY = { style: 'legacy' };
const DAYC = { work: '#b05e00', done: '#1f7a4a', error: '#c0283a', call: '#8f5f00', gold: '#8f5f00', mail: '#24639e', scene: '#24639e', name: '#2a1e22' };

export function createOverlay(c0, { project, round = 'Fredoka,"Avenir Next",sans-serif', mono = 'Menlo,Monaco,monospace' }) {
  const L = [], B = [], placed = [];
  const S = { shown: [0, 0, 0], dropped: [0, 0, 0], collide: 0, merged: 0, total: 0, area: 0, lead: 0, holo: 0 };
  let TH = LEGACY, dark = true, F = { t: 0, close: false, focus: null, R: 4, N: 3 };
  const texCache = new Map(), SPR = new Map(); let c = c0, gen = 0;   // c = 当前画到哪（平时是叠加层，做签的小图时临时换成小 canvas）

  function setTheme(th, isDark) { TH = th || LEGACY; dark = !!isDark; texCache.clear(); for (const v of SPR.values()) v.cv.close?.(); SPR.clear(); gen++; }
  // f：{ t, close, focus（世界坐标 Vector3，近景时镜头看的点）, R（近景时 P2 显示半径，米）, N（全景 P2 上限）}
  function begin(f) { L.length = 0; B.length = 0; placed.length = 0; F = { N: 3, R: 4, ...f }; }
  // 不许压的区域（设计像素）：w = 权重；kind = 'face' | 'holo'
  function block(x0, y0, x1, y1, kind) { if (x1 > x0 && y1 > y0) B.push([x0, y0, x1, y1, kind]); }
  // spec：{ who, prio, kind: 'name'|'chip'|'thought'|'chat', state: 'name'|'work'|'done'|'error'|'call'|'mail'|'gold'|'thought'|'chat'|'scene',
  //         title, text, col, p（世界坐标锚点）, a（不透明度）, prog（0..1）, size, small, from（想法的小点从哪来：世界坐标）, rot: 'name'|'tr'|null }
  function add(s) {
    if (!s || !s.p || (s.a ?? 1) <= 0.01) return;
    const [x, y, z] = project(s.p); if (z > 1) return;
    L.push({ a: 1, size: 15, prio: P2, kind: 'chip', ...s, x, y, z });
  }

  // ---------- 合并：同一个人只留一张 ----------
  function merge() {
    const by = new Map(), out = [];
    for (const s of L) { if (!s.who) { out.push(s); continue; } const g = by.get(s.who); if (g) g.push(s); else by.set(s.who, [s]); }
    for (const g of by.values()) {
      if (g.length === 1) { out.push(g[0]); continue; }
      S.merged += g.length - 1;
      const name = g.find(s => s.kind === 'name'), st = g.filter(s => s.kind !== 'name').sort((a, b) => a.prio - b.prio);
      if (!st.length) { out.push(name); continue; }
      const m = { ...st[0] }, pr = g.find(s => s.prog != null);
      if (name) { m.x = name.x; m.y = name.y; m.z = name.z; m.p = name.p; m.title = m.title || name.title; m.col = m.col || name.col; }
      if (pr && m.prog == null) m.prog = pr.prog;
      m.prio = Math.min(...g.map(s => s.prio)); m.a = Math.max(...g.map(s => s.a)); m.rot = m.prio < P2 ? null : m.rot;
      out.push(m);
    }
    return out;
  }

  // ---------- 量尺寸 ----------
  function font(s, bold) {
    const T = TH, px = Math.round((s.size || 15) * (s.small ? .86 : 1) * (T.scale ?? 1));
    if (T.style === 'legacy') return s.kind === 'name' ? `600 ${px + 2}px ${round}` : s.kind === 'chat' ? `600 17px ${round}` : `${bold ? 700 : s.kind === 'thought' ? 600 : 700} ${s.kind === 'thought' ? 13 : px}px ${mono}`;
    const K = T.kinds?.[s.kind] || {};
    return `${bold ? (K.titleWeight ?? T.titleWeight ?? 700) : (K.weight ?? T.weight ?? 600)} ${Math.round(px * (K.scale ?? 1))}px ${bold ? (K.titleFam || T.titleFam || T.fam) : (K.fam || T.fam)}`;
  }
  const legacyText = s => s.kind === 'chat' || s.kind === 'thought' ? s.text : [s.title, s.text].filter(Boolean).join(s.text?.startsWith('▶') ? ' ' : ' · ');
  const MW = new Map(); function mw(f, t) { const k = f + '\u0001' + t; let v = MW.get(k); if (v == null) { if (MW.size > 3000) MW.clear(); c.font = f; v = c.measureText(t).width; MW.set(k, v); } return v; }   // 量字宽也缓存
  function measure(s) {
    const T = TH;
    if (T.style === 'legacy') {
      if (s.kind === 'thought') { const nw = s.title ? mw(font(s, true), s.title + '  ') : 0; s._nw = nw; s.w = nw + mw(font(s), s.text) + 16; s.h = 23; return; }
      const fo = font(s), tx = legacyText(s); s._t = tx;
      if (s.kind === 'name') { s.w = mw(fo, tx) + (s.small ? 16 : 22); s.h = s.small ? 22 : 28; }
      else if (s.kind === 'chat') { s.w = mw(fo, tx) + 22; s.h = 32; }
      else { const px = s.size || 15; s.w = mw(fo, tx) + 16; s.h = px + 11; }
      return;
    }
    const K = T.kinds?.[s.kind] || {}, px = (s.size || 15) * (T.scale ?? 1) * (K.scale ?? 1) * (s.small ? .86 : 1);
    const tw = s.title ? mw(font(s, true), s.title) : 0, xw = s.text ? mw(font(s), s.text) : 0;
    const gap = s.title && s.text ? px * .55 : 0, padX = (K.padX ?? T.padX ?? 9), lead = accentW(s, px);
    s._tw = tw; s._gap = gap; s._lead = lead; s._px = px;
    s.w = Math.ceil(padX * 2 + lead + tw + gap + xw + (T.accent === 'seal' && s.kind !== 'chat' ? px * 1.05 + 4 : 0));
    s.h = Math.ceil(px + (K.padY ?? T.padY ?? 6) * 2 + (s.prog != null ? 3 : 0));
  }
  const accentW = (s, px) => s.kind === 'chat' ? 0 : TH.accent === 'bar' ? 5 : TH.accent === 'pin' || TH.accent === 'dot' ? px * .7 + 4 : 0;

  // ---------- 摆位置（避让）----------
  const ov = (ax0, ay0, ax1, ay1, b) => Math.max(0, Math.min(ax1, b[2]) - Math.max(ax0, b[0])) * Math.max(0, Math.min(ay1, b[3]) - Math.max(ay0, b[1]));
  let PL = placed, BL = B;   // 只拿锚点附近的签 / 避让区来比（placeOne 里先筛一遍）
  function cost(s, cx, cy) {
    const x0 = cx - s.w / 2, y0 = cy - s.h / 2, x1 = x0 + s.w, y1 = y0 + s.h, A = s.w * s.h;
    let lab = 0, face = 0, holo = 0;
    for (const b of PL) lab += ov(x0 - 3, y0 - 2, x1 + 3, y1 + 2, b);
    for (const b of BL) { const o = ov(x0, y0, x1, y1, b); if (!o) continue; if (b[4] === 'face') face += o; else if (b[4] === 'holo') holo += o; }
    const d = Math.hypot(cx - s.x, cy - s.y);
    return { c: lab / A * 40 + face / A * 14 + holo / A * 3.5 + d / 260, lab: lab / A, face: face / A, holo: holo / A, d };
  }
  function cands(s) {
    const w = s.w, h = s.h, up = s.kind === 'name' || s.kind === 'chat' ? 0 : 0;
    const L1 = [[0, -h / 2 - 7 - up], [w / 2 + 14, -h / 2], [-w / 2 - 14, -h / 2], [w / 2 + 12, h / 2 + 2], [-w / 2 - 12, h / 2 + 2], [0, -h * 1.6 - 8], [w * .6 + 14, -h * 1.4], [-w * .6 - 14, -h * 1.4], [0, h / 2 + 10]];
    const out = [...L1]; for (const [dx, dy] of L1) out.push([dx * 1.9, dy * 1.9 - (dy < 0 ? 14 : 0)]);
    out.push([0, -h * 3.4], [w + 30, 0], [-w - 30, 0], [0, -h * 4.8]);
    return out;
  }
  const LAST = new Map();   // 上一帧每张签摆在锚点的哪个方向：先试它（省算力，也不会一帧一帧跳来跳去）
  function placeOne(s, W, H) {
    let best = null; const id = s.who || s.text, prev = LAST.get(id);
    const rx0 = s.x - s.w * 2.3 - 50, rx1 = s.x + s.w * 2.3 + 50, ry0 = s.y - s.h * 5.6 - 30, ry1 = s.y + s.h * 2.6 + 30, near = b => b[2] > rx0 && b[0] < rx1 && b[3] > ry0 && b[1] < ry1;
    PL = placed.filter(near); BL = B.filter(near);
    if (prev) {
      const cx = clamp(s.x + prev[0], s.w / 2 + 6, W - s.w / 2 - 6), cy = clamp(s.y + prev[1], s.h / 2 + 6, H - s.h / 2 - 6), k = cost(s, cx, cy);
      if (k.lab === 0 && k.face === 0 && k.holo < .05 && k.d < 90) return { cx, cy, k };
      best = { cx, cy, k };
    }
    for (const [dx, dy] of cands(s)) {
      const cx = clamp(s.x + dx, s.w / 2 + 6, W - s.w / 2 - 6), cy = clamp(s.y + dy, s.h / 2 + 6, H - s.h / 2 - 6);
      const k = cost(s, cx, cy); if (!best || k.c < best.k.c) best = { cx, cy, k };
      if (k.lab === 0 && k.face === 0 && k.holo < .02 && k.d < 26) break;   // 第一个干净的、就在锚点旁边的位置：直接用
    }
    return best;
  }

  // ---------- 一帧：合并 → 分级挑选 → 摆位置 → 画 ----------
  function end(W, H) {
    S.total = L.length; S.merged = 0; S.shown = [0, 0, 0]; S.dropped = [0, 0, 0]; S.collide = 0; S.area = 0; S.lead = 0; S.holo = 0;
    let list = merge();
    // 全景里 P1 / P2 的正文压短（任务名全文在全息屏标题条、超大屏和卡片上都有；推近了才展开）；P0 一个字都不删
    if (!F.close) for (const s of list) if (s.prio >= P1 && s.text && s.kind !== 'name') { const a = [...s.text], n = s.prio === P1 ? 20 : 24; if (a.length > n) s.text = a.slice(0, n - 1).join('') + '…'; }
    for (const s of list) if (s.prio >= P2) s.size = (s.size || 15) * .92;   // 层次：P2 小一号、淡一点，P0 / P1 先入眼
    for (const s of list) {
      if (s.x < -60 || s.x > W + 60 || s.y < -40 || s.y > H + 40) {
        if (s.prio === P0) {   // P0 一定看得到：推近时出了画框的（出错 / 等你拍板）钉在最近的画边上，带一个指向它的箭头
          const ar = s.x < 0 ? '◀ ' : s.x > W ? '▶ ' : s.y < 0 ? '▲ ' : '▼ '; s.text = ar + (s.text || ''); s.x = clamp(s.x, 140, W - 140); s.y = clamp(s.y, 110, H - 150); s.p0edge = true;
        } else s.off = true;
      }
      measure(s);
    }
    list = list.filter(s => !s.off);
    const P2s = list.filter(s => s.prio >= P2), keep = list.filter(s => s.prio < P2);
    // —— P2 的名额 ——
    let pick = [];
    if (F.close && F.focus) pick = P2s.filter(s => s.p.distanceTo(F.focus) < F.R).map(s => (s.env = 1, s));
    else {
      const tr = P2s.filter(s => s.rot !== 'name').sort((a, b) => (b.rank || 0) - (a.rank || 0) || b.a - a.a).slice(0, Math.min(2, F.N));   // 新鲜事（纸飞机 > 想法 > 聊天）先占名额
      const names = P2s.filter(s => s.rot === 'name').sort((a, b) => a.x - b.x);
      const NN = Math.max(1, F.N - 1), G = Math.max(1, Math.ceil(names.length / NN)), SLOT = 4, sl = Math.floor(F.t / SLOT), u = (F.t % SLOT) / SLOT;
      const env = G > 1 ? Math.min(1, u / .1, (1 - u) / .1) : 1, room = Math.max(0, F.N - tr.length);
      const grp = names.filter((s, i) => i % G === sl % G).slice(0, room);
      for (const s of grp) s.env = clamp(env);
      for (const s of tr) s.env = 1;
      pick = [...tr, ...grp];
    }
    for (const s of P2s) if (!pick.includes(s)) S.dropped[2]++;
    const order = [...keep.sort((a, b) => a.prio - b.prio || b.y - a.y), ...pick.sort((a, b) => b.y - a.y)];
    const draws = [];
    for (const s of order) {
      const b = placeOne(s, W, H);
      if (s.prio >= P2 && (b.k.lab > 0 || b.k.face > .04 || b.k.holo > (F.close ? .7 : .35))) { S.dropped[2]++; S.collide++; continue; }   // 近景里屏幕占了大半个画面：允许压一点屏幕边
      LAST.set(s.who || s.text, [b.cx - s.x, b.cy - s.y]); if (LAST.size > 400) LAST.clear();
      s.cx = b.cx; s.cy = b.cy; s.lead = b.k.d > Math.max(30, s.h * 1.25);
      placed.push([s.cx - s.w / 2, s.cy - s.h / 2, s.cx + s.w / 2, s.cy + s.h / 2]);
      S.shown[Math.min(2, s.prio)]++; draws.push(s); S.area += s.w * s.h; if (s.lead) S.lead++; S.holo += b.k.holo * s.w * s.h;
    }
    // 先画引线（在所有签下面），再从远到近画签
    for (const s of draws) if (s.lead) leader(s);
    for (const s of draws) draw(s);
    return S;
  }

  // ---------- 画 ----------
  const stCol = s => (TH.states && TH.states[s.state]) || s.col || TH.ink || '#ffffff';
  function leader(s) {
    const T = TH, col = T.style === 'legacy' ? 'rgba(255,255,255,.55)' : (T.lead || T.border?.[0] || 'rgba(0,0,0,.4)');
    const ex = clamp(s.x, s.cx - s.w / 2, s.cx + s.w / 2), ey = clamp(s.y, s.cy - s.h / 2, s.cy + s.h / 2);
    c.save(); c.globalAlpha = (s.a ?? 1) * (s.env ?? 1) * .85; c.strokeStyle = col; c.lineWidth = 1.2; c.setLineDash(T.style === 'legacy' ? [] : T.leadDash || []);
    c.beginPath(); c.moveTo(s.x, s.y); c.lineTo(ex, ey); c.stroke(); c.setLineDash([]); c.fillStyle = col; c.beginPath(); c.arc(s.x, s.y, 2.2, 0, 6.283); c.fill(); c.restore();
  }
  // 每张签画成一张小图缓存起来（内容不变就不重画：字体排版、贴图、影子都只做一次），每帧只 drawImage + 动效
  const HS = new Map(); const phase = id => { let v = HS.get(id); if (v == null) { if (HS.size > 500) HS.clear(); v = hashS(String(id)) * 6.283; HS.set(id, v); } return v; };
  function sprite(s) {
    const k = F.k || 1, tdx = s.kind === 'chat' ? Math.round((clamp(s.x, s.cx - s.w / 2 + 12, s.cx + s.w / 2 - 12) - s.cx) / 4) * 4 : 0, tdir = s.kind === 'chat' ? (s.y > s.cy ? 1 : -1) : 0;
    const key = [gen, k, s.kind, s.state, s.title, s.text, s.size, s.small ? 1 : 0, s.col, s.prog == null ? '' : Math.round(s.prog * 50), s.seal || '', tdx, tdir].join('|');
    let e = SPR.get(key); if (e) return e;
    if (SPR.size > 300) { for (const v of SPR.values()) v.cv.close?.(); SPR.clear(); }
    const PAD = 14, W = s.w + PAD * 2, H = s.h + PAD * 2, OC = typeof OffscreenCanvas !== 'undefined', cv = OC ? new OffscreenCanvas(Math.ceil(W * k), Math.ceil(H * k)) : document.createElement('canvas');
    if (!OC) { cv.width = Math.ceil(W * k); cv.height = Math.ceil(H * k); }
    const g = cv.getContext('2d'); g.scale(k, k);
    const keep = c, save = [s.cx, s.cy, s.x, s.y]; c = g;
    s.cx = PAD + s.w / 2; s.cy = PAD + s.h / 2; s.x = s.cx + tdx; s.y = s.cy + tdir * 40;
    try { if (TH.style === 'legacy') drawLegacy(s, 1); else drawPanel(s, 1); } finally { c = keep; [s.cx, s.cy, s.x, s.y] = save; }
    e = { cv: OC ? cv.transferToImageBitmap() : cv, W, H, PAD }; SPR.set(key, e); return e;   // ImageBitmap：贴到叠加层上不用每帧再传一次
  }
  function draw(s) {
    const al = (s.a ?? 1) * (s.env ?? 1) * (s.prio >= P2 ? .9 : 1); if (al <= .01) return;
    const e = sprite(s), K = TH.style === 'legacy' ? {} : { ...TH, ...(TH.kinds?.[s.kind] || {}) }, t = F.t, ph = phase(s.who || s.text), y0 = s.cy - s.h / 2;
    if (s.kind === 'thought') dots(s, al * .9);
    const mo = K.motion;
    if (!mo || mo === 'blink') { c.globalAlpha = mo === 'blink' && al < .999 ? al * ((Math.floor(t * 28 + ph) % 2) ? 1 : .35) : al; c.drawImage(e.cv, s.cx - s.w / 2 - e.PAD, s.cy - s.h / 2 - e.PAD, e.W, e.H); c.globalAlpha = 1; return; }   // 没有变换的直接贴
    c.save();
    let A = al;
    if (mo === 'blink' && al < .999) A *= (Math.floor(t * 28 + ph) % 2) ? 1 : .35;                                     // 太空：亮起时屏幕式闪两下
    if (mo === 'sway') { c.translate(s.cx, y0 - 2); c.rotate(Math.sin(t * 1.25 + ph) * .022); c.translate(-s.cx, -(y0 - 2)); c.translate(0, -6 * (1 - ease(al))); }   // 浮岛：挂着的小牌轻轻晃，出现时从上面落下来
    if (mo === 'ink') { const k = .94 + .06 * ease(al); c.translate(s.cx, s.cy); c.scale(k, k); c.translate(-s.cx, -s.cy); }   // 书院：墨迹洇开
    c.globalAlpha = A; c.drawImage(e.cv, s.cx - s.w / 2 - e.PAD, s.cy - s.h / 2 - e.PAD, e.W, e.H);
    c.restore();
  }
  // —— 霓虹 / 白天：原样 ——
  function drawLegacy(s, al) {
    const x = s.cx, y = s.cy, w = s.w, h = s.h;
    c.save();
    if (s.kind === 'name') {
      c.globalAlpha = .78 * al; c.fillStyle = s.col; c.beginPath(); c.roundRect(x - w / 2, y - h / 2, w, h, h / 2); c.fill(); c.globalAlpha = al;
      c.font = font(s); c.fillStyle = '#ffffff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s._t, x, y + 1);
    } else if (s.kind === 'chat') {
      c.globalAlpha = al; c.font = font(s); c.fillStyle = '#fffaf0'; c.strokeStyle = '#1b1422'; c.lineWidth = 2.5; c.beginPath(); c.roundRect(x - w / 2, y - h / 2, w, h, 14); c.fill(); c.stroke();
      tail(s, '#fffaf0', '#1b1422', 2.5);
      c.fillStyle = '#1b1422'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s._t, x, y + 1);
    } else if (s.kind === 'thought') {
      c.globalAlpha = al * .92; c.fillStyle = dark ? 'rgba(6,10,26,.82)' : 'rgba(255,250,240,.9)'; c.beginPath(); c.roundRect(x - w / 2, y - h / 2, w, h, h / 2); c.fill();
      c.strokeStyle = s.col; c.lineWidth = 1.2; c.stroke();
      c.textBaseline = 'middle'; c.textAlign = 'left'; c.font = font(s, true); c.fillStyle = s.col; if (s.title) c.fillText(s.title, x - w / 2 + 8, y + 1);
      c.font = font(s); c.fillStyle = dark ? '#e6ecff' : '#2a1e22'; c.fillText(s.text, x - w / 2 + 8 + (s._nw || 0), y + 1);
    } else if (TH.light) {   // 白天：和白天版的状态条 / 想法签一样的奶油底 + 深色字（状态色压深一档，浅底上读得清）
      const col = DAYC[s.state] || '#2a1e22';
      c.globalAlpha = al; c.fillStyle = 'rgba(255,248,236,.95)'; c.beginPath(); c.roundRect(x - w / 2, y - h / 2, w, h, 7); c.fill(); c.strokeStyle = col; c.lineWidth = 1.5; c.stroke();
      if (s.prog != null) { c.fillStyle = col; c.globalAlpha = al * .8; c.fillRect(x - w / 2 + 4, y + h / 2 - 3.5, (w - 8) * clamp(s.prog), 2); c.globalAlpha = al; }
      c.font = font(s); c.fillStyle = col; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s._t, x, y + 1);
    } else {
      const col = s.col || '#ffffff';
      c.globalAlpha = al; c.fillStyle = 'rgba(6,10,26,.88)'; c.fillRect(x - w / 2, y - h / 2, w, h); c.strokeStyle = col; c.lineWidth = 1.5; c.strokeRect(x - w / 2 + .5, y - h / 2 + .5, w - 1, h - 1);
      if (s.prog != null) { c.fillStyle = col; c.globalAlpha = al * .85; c.fillRect(x - w / 2 + 2, y + h / 2 - 3.5, (w - 4) * clamp(s.prog), 2); c.globalAlpha = al; }
      c.font = font(s); c.fillStyle = col; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s._t, x, y + 1);
    }
    c.restore();
  }
  function dots(s, al) {   // 想法：锚点（球）和签之间冒三个小点
    if (!s.think) return; const ox = s.x, oy = s.y + 18, tx = s.cx, ty = s.cy + s.h / 2;
    c.save(); c.fillStyle = TH.style === 'legacy' ? s.col : (TH.ink || '#333'); for (let k = 0; k < 3; k++) { const u = (k + 1) / 4; c.globalAlpha = al * (.35 + .2 * k); c.beginPath(); c.arc(ox + (tx - ox) * u, oy + (ty - oy) * u, 1.6 + k * .9, 0, 6.283); c.fill(); } c.restore();
  }
  function tail(s, fill, stroke, lw) {   // 聊天泡的小尾巴：指向说话的人
    const bx = clamp(s.x, s.cx - s.w / 2 + 12, s.cx + s.w / 2 - 12), by = s.cy + s.h / 2 - 1, dir = s.y > s.cy ? 1 : -1, yb = dir > 0 ? by : s.cy - s.h / 2 + 1;
    c.fillStyle = fill; c.strokeStyle = stroke; c.lineWidth = lw; c.beginPath(); c.moveTo(bx - 7, yb); c.lineTo(bx - 9, yb + dir * 11); c.lineTo(bx + 5, yb); c.closePath(); c.fill(); if (lw) { c.beginPath(); c.moveTo(bx - 7, yb); c.lineTo(bx - 9, yb + dir * 11); c.lineTo(bx + 5, yb); c.stroke(); }
  }
  // 背景贴图（羊皮纸 / 木纹 / 宣纸）：程序生成一小块，做成 pattern 铺
  function texFill(kind) {
    if (texCache.has(kind)) return texCache.get(kind);
    const cv = document.createElement('canvas'); cv.width = 128; cv.height = 64; const g = cv.getContext('2d');
    let sd = 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    if (kind === 'xuan') { g.fillStyle = '#f5efe0'; g.fillRect(0, 0, 128, 64); for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(120,100,70,${.03 + rnd() * .05})`; const x = rnd() * 128, y = rnd() * 64; g.fillRect(x, y, 1 + rnd() * 5, .6); } for (let i = 0; i < 40; i++) { g.strokeStyle = `rgba(150,130,100,${.05 + rnd() * .06})`; g.lineWidth = .5; g.beginPath(); const x = rnd() * 128, y = rnd() * 64; g.moveTo(x, y); g.quadraticCurveTo(x + rnd() * 10, y + rnd() * 6 - 3, x + 4 + rnd() * 14, y + rnd() * 8 - 4); g.stroke(); } }
    else if (kind === 'parch') { const gr = g.createLinearGradient(0, 0, 0, 64); gr.addColorStop(0, '#fbf2dc'); gr.addColorStop(1, '#f1e0bb'); g.fillStyle = gr; g.fillRect(0, 0, 128, 64); for (let i = 0; i < 120; i++) { g.fillStyle = `rgba(160,110,50,${.025 + rnd() * .04})`; g.beginPath(); g.arc(rnd() * 128, rnd() * 64, 1 + rnd() * 4, 0, 6.283); g.fill(); } }
    else if (kind === 'wood') { const gr = g.createLinearGradient(0, 0, 0, 64); gr.addColorStop(0, '#c4935c'); gr.addColorStop(1, '#a0703f'); g.fillStyle = gr; g.fillRect(0, 0, 128, 64); for (let i = 0; i < 14; i++) { g.strokeStyle = `rgba(90,55,25,${.12 + rnd() * .14})`; g.lineWidth = .6 + rnd(); g.beginPath(); const y = rnd() * 64; g.moveTo(0, y); for (let x = 0; x <= 128; x += 16) g.lineTo(x, y + Math.sin(x * .05 + i) * 1.6); g.stroke(); } }
    const p = c.createPattern(cv, 'repeat'); texCache.set(kind, p); return p;
  }
  // —— 场景主题的签（太空 / 浮岛 / 书院…）：一个通用画法，读主题参数 ——
  function drawPanel(s, al) {
    const T = TH, K = { ...T, ...(T.kinds?.[s.kind] || {}) }, w = s.w, h = s.h, x0 = Math.round(s.cx - w / 2), y0 = Math.round(s.cy - s.h / 2), t = F.t, ph = hashS(String(s.who || s.text)) * 6.283;
    const col = stCol(s), ink = K.ink || '#222', r = K.radius ?? 4;
    c.save(); const A = al;
    // 影子
    if (K.shadow) { c.shadowColor = K.shadow[0]; c.shadowBlur = K.shadow[1]; c.shadowOffsetY = K.shadow[2]; }
    // 底
    const path = () => { c.beginPath(); if (K.cut) { const k = K.cut; c.moveTo(x0 + k, y0); c.lineTo(x0 + w - k, y0); c.lineTo(x0 + w, y0 + k); c.lineTo(x0 + w, y0 + h - k); c.lineTo(x0 + w - k, y0 + h); c.lineTo(x0 + k, y0 + h); c.lineTo(x0, y0 + h - k); c.lineTo(x0, y0 + k); c.closePath(); } else c.roundRect(x0, y0, w, h, s.kind === 'chat' ? Math.max(r, h * .4) : r); };
    path(); const fl = K.fill;
    c.fillStyle = typeof fl === 'string' && fl.startsWith('tex:') ? texFill(fl.slice(4)) : fl || 'rgba(0,0,0,.8)'; c.fill();
    c.shadowColor = 'transparent'; c.shadowBlur = 0; c.shadowOffsetY = 0;
    if (K.edge) { c.fillStyle = K.edge; c.fillRect(x0, y0, w, 2); c.fillRect(x0, y0 + h - 2, w, 2); }   // 书院：签条上下两道裱边
    if (K.border) { c.strokeStyle = s.state === 'error' && K.errBorder ? K.errBorder : K.border[0]; c.lineWidth = K.border[1]; path(); c.stroke(); }
    if (s.kind === 'chat') tail(s, typeof fl === 'string' && fl.startsWith('tex:') ? texFill(fl.slice(4)) : fl, K.border ? K.border[0] : 'transparent', K.border ? K.border[1] : 0);
    // 强调色：左边细条 / 小钉子 / 圆点
    const px = s._px, padX = K.padX ?? 9, cy = s.cy + (s.prog != null ? -1.5 : 0);
    let tx = x0 + padX; const ac = s.kind === 'name' && T.roleAccent && s.col ? s.col : col;   // 名牌的小钉子 / 细条用角色色
    if (s.kind !== 'chat') {
      if (T.accent === 'bar') { c.fillStyle = ac; c.fillRect(x0 + 1, y0 + 1, 3, h - 2); tx += 5; }
      else if (T.accent === 'pin') { const R = px * .3; c.fillStyle = ac; c.beginPath(); c.arc(tx + R, cy, R, 0, 6.283); c.fill(); c.strokeStyle = 'rgba(60,40,20,.55)'; c.lineWidth = 1; c.stroke(); c.fillStyle = 'rgba(255,255,255,.7)'; c.beginPath(); c.arc(tx + R * .7, cy - R * .35, R * .32, 0, 6.283); c.fill(); tx += px * .7 + 4; }
      else if (T.accent === 'dot') { const R = px * .22; c.fillStyle = ac; c.beginPath(); c.arc(tx + R + 1, cy, R, 0, 6.283); c.fill(); tx += px * .7 + 4; }
    }
    // 字
    c.textBaseline = 'middle'; c.textAlign = 'left';
    if (s.title) { c.font = font(s, true); c.fillStyle = K.titleInk === 'state' ? col : (K.titleInk || ink); c.fillText(s.title, tx, cy + (K.baseline ?? 1)); tx += s._tw + s._gap; if (K.sep) { c.fillStyle = K.dim || ink; c.fillText(K.sep, tx - s._gap * .72, cy + (K.baseline ?? 1)); } }
    if (s.text) { c.font = font(s); c.fillStyle = s.state === 'error' && K.errInk ? K.errInk : s.kind === 'name' ? (K.dim || ink) : ink; c.fillText(s.text, tx, cy + (K.baseline ?? 1)); }
    // 进度：底边一道（书院是一笔墨，从粗到细）
    if (s.prog != null) {
      const bx = x0 + 3, bw = w - 6, by = y0 + h - 3.5, pw = bw * clamp(s.prog);
      c.fillStyle = K.track || 'rgba(0,0,0,.12)'; c.fillRect(bx, by, bw, 2);
      if (K.brush) { c.fillStyle = col; c.beginPath(); c.moveTo(bx, by - .6); c.lineTo(bx + pw, by + .6); c.lineTo(bx + pw, by + 1.6); c.lineTo(bx, by + 2.8); c.closePath(); c.fill(); }
      else { c.fillStyle = col; c.fillRect(bx, by, pw, 2); }
    }
    // 角标：螺栓 / 钉眼 / 朱红小印
    if (T.deco === 'bolt' && s.kind !== 'chat') { for (const [bx, by] of [[x0 + 3.5, y0 + 3.5], [x0 + w - 3.5, y0 + h - 3.5]]) { c.fillStyle = K.boltCol || '#9fb2c6'; c.beginPath(); c.arc(bx, by, 1.9, 0, 6.283); c.fill(); c.strokeStyle = 'rgba(0,0,0,.6)'; c.lineWidth = .8; c.beginPath(); c.moveTo(bx - 1.2, by - 1.2); c.lineTo(bx + 1.2, by + 1.2); c.stroke(); } }
    if (T.deco === 'nail' && s.kind === 'name') { c.fillStyle = 'rgba(70,45,20,.8)'; c.beginPath(); c.arc(s.cx, y0 + 3.2, 1.5, 0, 6.283); c.fill(); c.strokeStyle = 'rgba(70,45,20,.55)'; c.lineWidth = 1; c.beginPath(); c.moveTo(s.cx, y0 + 2); c.lineTo(s.cx - 6, y0 - 7); c.moveTo(s.cx, y0 + 2); c.lineTo(s.cx + 6, y0 - 7); c.stroke(); }
    if (T.accent === 'seal' && s.kind !== 'chat') {   // 朱红小印：签条右端，印面是名字的头一个字母（出错 / 拍板时印是满红，平时是白文）
      const S_ = Math.round(px * 1.05), sx = x0 + w - padX * .6 - S_, sy = Math.round(s.cy - S_ / 2 - (s.prog != null ? 1.5 : 0)), red = K.seal || '#c23a2b', solid = s.state === 'error' || s.state === 'call' || s.state === 'gold';
      c.save(); c.translate(sx + S_ / 2, sy + S_ / 2); c.rotate((ph - 3) * .015); c.globalAlpha = A * .92;
      c.fillStyle = red; c.fillRect(-S_ / 2, -S_ / 2, S_, S_);
      if (!solid) { c.fillStyle = 'rgba(245,239,224,.95)'; c.fillRect(-S_ / 2 + 1.6, -S_ / 2 + 1.6, S_ - 3.2, S_ - 3.2); c.fillStyle = red; } else c.fillStyle = '#f5efe0';
      c.font = `700 ${Math.round(S_ * .72)}px ${s.state === 'error' ? '"Avenir Next",Arial,sans-serif' : (K.sealFam || T.titleFam || T.fam)}`; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(s.state === 'error' ? '!' : s.state === 'done' ? '✓' : (s.seal || (s.title || s.text || '·').replace(/[^A-Za-z0-9]/g, '')[0] || '·').toUpperCase(), 0, 1);
      c.restore();
    }
    c.restore();
  }

  // 直接画一张（不排队、不避让）：观景模式的城市标记这类自己摆好位置的小签
  function now(s) { const [x, y, z] = project(s.p); if (z > 1) return; const o = { a: 1, size: 15, kind: 'chip', ...s, x, y, cx: x, cy: y }; measure(o); draw(o); }
  return { setTheme, begin, block, add, end, now, stats: S, get theme() { return TH; }, get dark() { return dark; } };
}
