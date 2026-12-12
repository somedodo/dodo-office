// cards.js — 员工交活 / Dodo 提问时，纸飞机飞出屏幕、在屏幕中央"啪"地展开成一张卡片，让 Evan 确认。
// main.js 负责 3D 纸飞机（员工掷出 → 飞向镜头 → 越来越大），飞到镜头前调用 OFFICE_CARDS.land(card)；这里负责 2D 卡片、卡片堆、存档。
// 交活卡：Got it 👍（收下归档，不花 token）/ Open（展开详情，提到文件的话可"在访达中显示"）。
// 提问卡：解析出选项就做成按钮，否则给输入框；回复走现有的 /cmd（办公室会话），然后卡片折回纸飞机飞回给 Dodo。
// 决议卡（参谋会 Dodo 拍板）：议题、每位参谋的要点（✓ 采纳 / ✗ 没采纳）、Dodo 的决议原文。
// 转交卡（Grok Bot 半自动）：已复制到剪贴板、Grok Bot 已叫到前台 → Evan 自己粘贴发送；拿到回复贴回卡片 → 记成 Grok 交活，并当一份方案转给 Dodo 参考。
// 存档：~/.ai-office/cards.json（服务器 /cmd/cards，需要令牌）；没令牌时退回本机 localStorage。测试事件来的卡片不存。
import { drawKline } from './teams/finance-screens.js';
import { drawTrace, afLegend, NODATA } from './teams/genome-screens.js';
const $ = (s, el = document) => el.querySelector(s);
// 决策仪表盘卡（金融团队 · 一次股票分析的结果）：深色终端风，和其它卡片的奶油纸不一样
const STOCK_CSS = `
.card.stock{overflow-anchor:none;width:min(780px,calc(100vw - 40px));max-height:min(84vh,820px);background:linear-gradient(170deg,#101218,#07080b);color:#efe6d4;box-shadow:0 0 0 2px #ffb000,0 0 40px rgba(255,176,0,.35),0 26px 70px rgba(0,0,0,.6)}
.card.stock::before{display:none}
.card.stock .ctop b{color:#ffb000;letter-spacing:.06em}.card.stock .ctop .sub,.card.stock .ctop .tm{color:rgba(239,230,212,.6)}
.card.stock .sh{display:grid;grid-template-columns:1fr auto auto;gap:14px;align-items:center;margin:6px 0 8px}
.card.stock h3{margin:0;font:800 26px/1.15 "Avenir Next","PingFang SC",sans-serif;color:#fff}.card.stock h3 .code{font:700 15px Menlo,monospace;color:#ffb000;margin-left:6px}
.card.stock .px{font:600 13px Menlo,monospace;color:rgba(239,230,212,.75);margin-top:3px}.card.stock .up{color:#ff5a4a}.card.stock .dn{color:#3cff8a}
.card.stock .verdict{text-align:center;padding:8px 14px;border-radius:10px;border:1.5px solid var(--v);background:color-mix(in srgb,var(--v) 14%,transparent)}
.card.stock .verdict b{display:block;font:800 26px/1.1 "Avenir Next Condensed","PingFang SC",sans-serif;color:var(--v)}.card.stock .verdict span{font:600 11.5px "PingFang SC",sans-serif;color:rgba(239,230,212,.75)}
.card.stock .gauge{position:relative;width:76px;height:76px}.card.stock .gauge svg{position:absolute;inset:0}.card.stock .gauge span{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font:800 24px "Avenir Next Condensed",sans-serif;color:#fff;padding-bottom:8px}.card.stock .gauge small{position:absolute;left:0;right:0;bottom:14px;text-align:center;font:700 9px Menlo,monospace;color:rgba(239,230,212,.6)}
.card.stock canvas.kl{position:static;width:100%;height:auto;display:block;border-radius:8px;background:#050608;border:1px solid rgba(255,176,0,.25);margin:4px 0 8px}
.card.stock p.sum{margin:6px 0;font-size:14.5px;color:#fff}.card.stock p.sum b{color:#ffb000}
.card.stock .pos{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:6px 0}.card.stock .pos div{border:1px solid rgba(255,176,0,.25);border-radius:8px;padding:6px 9px;font-size:13px}.card.stock .pos b{display:block;font:700 11px Menlo,monospace;color:#ffb000;margin-bottom:2px}
.card.stock table.lv{width:100%;border-collapse:collapse;font:600 12.5px Menlo,monospace;margin:4px 0 6px}.card.stock table.lv td{padding:3px 6px;border-bottom:1px solid rgba(255,176,0,.12)}.card.stock table.lv td:nth-child(odd){color:rgba(239,230,212,.6)}.card.stock table.lv td:nth-child(even){color:#fff;text-align:right}
.card.stock .risk{border-left:3px solid #ff4848;padding:4px 10px;margin:6px 0;font-size:13px}.card.stock .risk b{color:#ff6a5a}.card.stock .risk ul{margin:2px 0 0;padding-left:18px}
.card.stock .meta{font:11.5px Menlo,monospace;color:rgba(239,230,212,.55);margin:6px 0}
.card.stock .disc{margin:8px 0 4px;padding:7px 10px;border-radius:8px;background:rgba(255,72,72,.12);border:1px solid rgba(255,72,72,.5);color:#ffb3a8;font:700 12.5px "PingFang SC",Menlo,sans-serif;text-align:center;letter-spacing:.02em}
.card.stock .acts button{background:#16181e;color:#efe6d4;border-color:rgba(255,176,0,.45)}.card.stock .acts button.primary{background:#ffb000;color:#120c04;border-color:#ffb000}
.card.stock .sk{min-height:120px}.card.stock .err{color:#ff8a7a}
#cstack .ci.stock .k{color:#ffb000}
#cstack .ci.gene .k{color:#1b8a7a}
.card.gene{overflow-anchor:none;width:min(820px,calc(100vw - 40px));max-height:min(86vh,860px);background:linear-gradient(175deg,#fbfdfc,#eef3f2);color:#14262a;box-shadow:0 0 0 2px #3fe0c8,0 0 40px rgba(63,224,200,.3),0 26px 70px rgba(0,0,0,.45)}
.card.gene::before{display:none}
.card.gene .ctop b{color:#1b8a7a;letter-spacing:.05em}.card.gene .ctop .sub,.card.gene .ctop .tm{color:rgba(20,38,42,.6)}
.card.gene h3{margin:4px 0 0;font:800 30px/1.1 "Avenir Next Condensed","Avenir Next",sans-serif;color:#14262a}.card.gene h3 small{font:600 15px "Avenir Next","PingFang SC",sans-serif;color:#3e5e57;margin-left:8px}
.card.gene .px{font:600 12.5px Menlo,monospace;color:#3e5e57;margin:4px 0 6px}
.card.gene .ids{display:flex;flex-wrap:wrap;gap:6px;margin:4px 0 8px}.card.gene .ids a,.card.gene .ids span{font:600 11.5px Menlo,monospace;padding:3px 7px;border-radius:6px;border:1px solid rgba(20,38,42,.18);background:#fff;color:#14262a;text-decoration:none}.card.gene .ids a:hover{border-color:#3fe0c8}
.card.gene .g2{display:grid;grid-template-columns:300px 1fr;gap:12px;align-items:start}
.card.gene canvas.st{position:static;width:300px;height:260px;border-radius:12px;background:radial-gradient(circle at 50% 45%,#13252b,#071014);cursor:grab;display:block}
.card.gene .stcap{font:600 11px Menlo,monospace;color:#3e5e57;margin-top:4px}
.card.gene .tiles{display:grid;grid-template-columns:1fr 1fr;gap:6px}.card.gene .tiles div{background:#fff;border:1px solid rgba(20,38,42,.12);border-radius:9px;padding:6px 9px}.card.gene .tiles b{display:block;font:700 10.5px Menlo,monospace;color:#1b8a7a;letter-spacing:.04em}.card.gene .tiles span{font:800 20px "Avenir Next Condensed",sans-serif;color:#14262a}
.card.gene .sec{margin:8px 0;padding:6px 10px;border-left:3px solid #3fe0c8;background:rgba(255,255,255,.7);border-radius:0 8px 8px 0;font-size:13px;line-height:1.5}.card.gene .sec>b{display:block;font:700 11px Menlo,monospace;color:#1b8a7a;margin-bottom:2px}.card.gene .sec .src{font:600 10.5px Menlo,monospace;color:rgba(20,38,42,.5)}
.card.gene .sec.dis{border-color:#ff7a7a}.card.gene .sec.dis>b{color:#b8323a}.card.gene .sec ul{margin:2px 0 0;padding-left:18px}.card.gene .sec li{margin:1px 0}
.card.gene .sec.lit li a{color:#14262a;text-decoration:none}.card.gene .sec.lit li a:hover{text-decoration:underline}.card.gene .sec.lit li i{font:600 11px Menlo,monospace;color:rgba(20,38,42,.55);font-style:normal}
.card.gene .qc{font:600 12px Menlo,monospace;columns:2;column-gap:14px}.card.gene .qc div{break-inside:avoid}.card.gene .qc .bad{color:#b8323a}
.card.gene .more{border:0;background:none;color:#1b8a7a;font:600 12px Menlo,monospace;cursor:pointer;padding:0}
.card.gene .disc{margin:8px 0 4px;padding:7px 10px;border-radius:8px;background:rgba(255,90,90,.1);border:1px solid rgba(200,16,46,.45);color:#9a1f2a;font:700 12.5px "PingFang SC",Menlo,sans-serif;text-align:center}
.card.gene .meta{font:11px Menlo,monospace;color:rgba(20,38,42,.55);margin:6px 0}
.card.gene .acts button{background:#fff;color:#14262a;border-color:rgba(20,38,42,.25)}.card.gene .acts button.primary{background:#3fe0c8;color:#071014;border-color:#3fe0c8}
.card.gene .sk{min-height:120px}.card.gene .err{color:#b8323a}
`;
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const NAME = { orbs: 'Orbs', spider: 'Orbs', mireya: 'Mireya', cici: 'Cici', diandian: 'Dot', eva: 'Eva', grey: 'Mr. Grey', xiaoshan: 'Hilly', bully: 'Bully', size: 'SIZE', dodo: 'Dodo', evan: 'Evan', gpt: 'GPT', gemini: 'Gemini', qwen: 'Qwen', grok: 'Grok' };
const JOB = { orbs: 'Research', spider: 'Research', gpt: 'Advisor', gemini: 'Advisor', qwen: 'Advisor', grok: 'Advisor', mireya: 'Writer / Director', cici: 'Artist', diandian: 'Music & SFX', eva: 'Engineer', grey: 'QA & Rules', xiaoshan: 'Publishing', bully: 'Night Render', size: 'Token Keeper', dodo: 'Chief Dispatcher' };
const COL = { orbs: '#4fe6ff', spider: '#6aa0ff', gpt: '#1f9a72', gemini: '#5a66cc', qwen: '#7e66d6', grok: '#3a3a48', mireya: '#6aa0ff', cici: '#ff4fa8', diandian: '#5dffa0', eva: '#7af0ff', grey: '#b48cff', xiaoshan: '#ffd24a', bully: '#b48cff', size: '#6aa0ff', dodo: '#ff9a4a' };
// 团队包：卡片上的名字 / 岗位 / 颜色跟着当前团队换（工位 id 不变）
const NAME0 = { ...NAME }, JOB0 = { ...JOB }, COL0 = { ...COL };
// 团队包自己的卡片（kind → { css, icon, html(c, { who, col }), wire(c, node, { finish, tuck, H }) }）：teams/game-desk.js 往这里登记游戏工作室的卡；没登记的 kind 照下面原来的写法
export const CARD_KINDS = {};
const KIND_CSS = new Set(), kindCSS = k => { const K = CARD_KINDS[k]; if (!K?.css || KIND_CSS.has(k)) return; KIND_CSS.add(k); const st = document.createElement('style'); st.textContent = K.css; document.head.append(st); };
export function setCardRoster(o) { Object.assign(NAME, NAME0, o?.names || {}); Object.assign(JOB, JOB0, o?.jobs || {}); Object.assign(COL, COL0, o?.tint || {}); }
const hhmm = ms => { const d = new Date(ms); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const fmtMs = ms => { const s = Math.round((ms || 0) / 1000); return s >= 3600 ? `${Math.floor(s / 3600)}h${String(Math.floor(s / 60) % 60).padStart(2, '0')}m` : s >= 60 ? `${Math.floor(s / 60)}m${String(s % 60).padStart(2, '0')}s` : `${s}s`; };
const fmtTok = n => n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1) + 'k' : String(n || 0);

// 从问题里抠选项："定 A，还是要 B 或 C？" → A / B / C；"要不要…？" → 好 / 先别；正文里的 "A. … B. …" 列表优先
export function parseOpts(q, full) {
  const out = [];
  if (full) {
    const lines = String(full).split('\n').slice(-30);
    for (const ln of lines) { const m = ln.match(/^\s*(?:[-*•]\s*)?(?:\*\*)?(?:方案\s*)?([A-Ea-e]|[1-5])\s*[.、:：)）]\s*(?:\*\*)?\s*(.{1,80})$/); if (m) out.push({ label: `${m[1].toUpperCase()}. ${m[2].replace(/\*\*/g, '').trim().slice(0, 30)}`, value: `${m[1].toUpperCase()}（${m[2].replace(/\*\*/g, '').trim().slice(0, 60)}）` }); }
    if (out.length >= 2 && out.length <= 6) return out;
    out.length = 0;
  }
  const s = String(q || '').replace(/`[^`]*`/g, '').trim();
  if (/还是|或者|\sor\s/i.test(s)) {
    let parts = s.split(/还是|或者|，或|或|\sor\s/i).map(p => p.split(/[。：:；;!！，,]/).map(x => x.trim()).filter(Boolean).pop() || '').map(p => p.replace(/^[\s，,、]*(?:那|就|是|要|先|定|选|用|做|走|出|你想|你要|你选|直接)*\s*/, '').replace(/[？?。，,！!~\s]+$/, '').trim()).filter(Boolean);
    // "封面先出竖版 / 横版"：长的那个和短选项同一个尾字 → 截成一样长（竖版 / 横版）
    parts = parts.map(p => { const o = parts.find(q => q !== p && [...q].length <= 6 && [...p].length > [...q].length + 2 && p.slice(-1) === q.slice(-1)); return o ? [...p].slice(-[...o].length).join('') : p; });
    const ok = parts.filter(p => [...p].length <= 24);
    if (ok.length >= 2 && ok.length <= 5 && ok.length === parts.length) return ok.map(p => ({ label: p, value: p }));
  }
  if (/要不要|是否|可以吗|行吗|好吗|对吗|能不能|需不需要|要我|shall i|should i|do you want|ok\?/i.test(s)) return [{ label: '好，就这么办 👍', value: '好，就这么办' }, { label: '先别', value: '先别，等我想想' }];
  return [];
}

export function initCards({ token = '', onFlyBack = () => {}, onFocus = () => {} } = {}) {
  const layer = document.createElement('div'); layer.id = 'cards'; document.body.append(layer);
  { const st = document.createElement('style'); st.textContent = STOCK_CSS; document.head.append(st); }
  layer.innerHTML = `<div id="cflash"></div><aside id="cstack" class="empty"><header><span class="ic">✉</span><b>CARDS</b><span class="badge">0</span><button class="cfold" title="收起 / 展开卡片堆">▾</button></header><div class="list"></div></aside>`;
  const stack = $('#cstack', layer), list = $('.list', stack), badge = $('.badge', stack), flash = $('#cflash', layer);
  $('header', stack).addEventListener('click', () => { stack.classList.toggle('min'); try { localStorage.setItem('officeCardsMin', stack.classList.contains('min') ? '1' : '0'); } catch { } });
  try { if (localStorage.getItem('officeCardsMin') === '1') stack.classList.add('min'); } catch { }
  const ALL = new Map();   // id → card
  let focused = null, el = null;
  const H = { 'X-Office-Token': token };
  let useServer = !!token;   // 老版本服务器没有 /cmd/cards：退回本机 localStorage
  const save = c => {
    if (c.test) return;
    const keep = ['id', 'kind', 'from', 'title', 'q', 's', 'desc', 'path', 'sid', 'ts', 'status', 'answer', 'at', 'tok', 'ms', 'model', 'opts', 'office', 'by', 'code', 'name', 'score', 'label', 'fromName', 'sym', 'loc', 'aa', 'plddt', 'papers', 'found', 'struct'];
    const body = {}; for (const k of keep) if (c[k] !== undefined) body[k] = c[k];
    if (useServer) fetch('/cmd/cards', { method: 'POST', headers: { ...H, 'Content-Type': 'application/json' }, body: JSON.stringify({ card: body }) }).catch(() => {});
    else try { const L = JSON.parse(localStorage.getItem('officeCards') || '[]').filter(x => x.id !== c.id); L.push(body); localStorage.setItem('officeCards', JSON.stringify(L.slice(-200))); } catch { }
  };
  const pend = () => [...ALL.values()].filter(c => c.status === 'new' || c.status === 'queued');
  const ready = (async () => {
    await null;
    let L = [];
    try { if (useServer) { const r = await fetch('/cmd/cards', { headers: H, cache: 'no-store' }); if (r.ok) L = (await r.json()).cards || []; else useServer = false; } } catch { useServer = false; }
    if (!useServer) try { L = JSON.parse(localStorage.getItem('officeCards') || '[]'); } catch { }
    for (const c of L) { ALL.set(c.id, c); if (c.status === 'new' || c.status === 'queued') addToList(c); }
    refresh();
  })();

  // ---- 卡片堆 ----
  function addToList(c) {
    if ($(`[data-id="${CSS.escape(c.id)}"]`, list)) return;
    const it = document.createElement('div'); it.className = `ci ${c.kind === 'decision' ? 'deliver' : c.kind === 'handoff' ? 'ask' : c.kind}`; it.dataset.id = c.id; it.style.setProperty('--c', COL[c.from] || '#7af0ff');
    it.innerHTML = `<span class="k">${c.kind === 'ask' ? '★' : c.kind === 'decision' ? '◆' : c.kind === 'handoff' ? '⇢' : c.kind === 'stock' ? '◆' : c.kind === 'gene' ? '🧬' : CARD_KINDS[c.kind]?.icon || '✓'}</span><span class="t"><b>${esc(c.fromName || NAME[c.from] || c.from)}</b> · ${esc(c.kind === 'ask' ? (c.q || 'asks you') : c.kind === 'decision' ? 'decided: ' + (c.q || c.s || '') : c.kind === 'handoff' ? 'paste to Grok Bot: ' + (c.q || '') : c.kind === 'stock' ? `dashboard · ${c.desc || c.code || ''}` : c.kind === 'gene' ? `gene dossier · ${c.desc || c.sym || ''}` : (c.desc || 'delivered'))}</span><span class="tm">${hhmm(c.ts)}</span>`;
    it.addEventListener('click', e => { e.stopPropagation(); show(c, false); });
    list.prepend(it); it.animate([{ transform: 'translateX(40px) scale(.9)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 380, easing: 'cubic-bezier(.2,1.4,.4,1)' });
  }
  function dropFromList(c) { $(`[data-id="${CSS.escape(c.id)}"]`, list)?.remove(); }
  function refresh() {
    const n = pend().length; badge.textContent = n; stack.classList.toggle('empty', n === 0); stack.classList.toggle('has-ask', pend().some(c => c.kind === 'ask'));
    badge.animate([{ transform: 'scale(1.35)' }, { transform: 'scale(1)' }], { duration: 300 });
  }

  // ---- 中央卡片 ----
  function cardHTML(c) {
    const who = c.fromName || NAME[c.from] || c.from, col = COL[c.from] || '#7af0ff';
    if (CARD_KINDS[c.kind]) { kindCSS(c.kind); return CARD_KINDS[c.kind].html(c, { who, col }); }
    if (c.kind === 'stock') {
      return `<div class="ctop"><span class="dot" style="--c:#ffb000"></span><b>◆ DECISION DASHBOARD · 决策仪表盘</b><span class="sub">Dodo Capital · published by ${esc(who)}</span><span class="tm">${hhmm(c.ts)}</span><button class="cmin" title="先收进右边卡片堆（Esc）">▸</button></div>
        <div class="sk"><p class="sum">${esc(c.desc || c.code || '')} · loading the full result…</p></div>
        <div class="disc">仅供研究，不构成投资建议 · Research only — not investment advice · no orders, no broker, no accounts</div>
        <div class="acts"><button class="primary got">Got it 👍</button><button class="council" title="交给 Dodo：用 council 让参谋们看看这份分析，Dodo 最后总结（会用 Opus）">Ask the council</button><button class="json" title="在访达里显示完整结果 JSON">JSON</button></div>`;
    }
    if (c.kind === 'gene') {
      return `<div class="ctop"><span class="dot" style="--c:#3fe0c8"></span><b>🧬 GENE DOSSIER · 基因档案</b><span class="sub">Dodo Genomics · compiled by ${esc(who)}</span><span class="tm">${hhmm(c.ts)}</span><button class="cmin" title="先收进右边卡片堆（Esc）">▸</button></div>
        <div class="sk"><p class="sum">${esc(c.desc || c.sym || '')} · loading the dossier…</p></div>
        <div class="disc">仅供科研科普，不构成医疗建议 · Research &amp; education only — not medical advice · 数据按公开数据库原样，查不到写「无数据」</div>
        <div class="acts"><button class="primary got">Got it 👍</button><button class="council" title="交给 Dodo：用 council 让参谋们看看这份基因档案，Dodo 最后总结（会用 Opus）">Ask the council</button><button class="json" title="在访达里显示完整结果 JSON">JSON</button></div>`;
    }
    if (c.kind === 'decision') {
      const adv = (c.adv || []).map(a => { const on = (c.adopt || []).includes(a.who); return `<li class="${on ? 'yes' : 'no'}"><b>${on ? '✓' : '✗'} ${esc(a.name)}</b>${a.gist ? ' · ' + esc(a.gist) : a.err ? ' · <i>' + esc(a.err) + '</i>' : ''}</li>`; }).join('');
      return `<div class="ctop"><span class="dot" style="--c:#ff9a4a"></span><b>◆ COUNCIL DECISION</b><span class="sub">Dodo decided · advisors only advised</span><span class="tm">${hhmm(c.ts)}</span><button class="cmin" title="先收进右边卡片堆（Esc）">▸</button></div>
        <h3>Dodo made the call</h3>
        ${c.q ? `<p class="zh"><b>议题：</b>${esc(c.q)}</p>` : ''}
        <p class="sum dec"><b>决议：</b>${esc(c.s)}</p>
        ${adv ? `<div class="details"><b>参谋们的方案（✓ = 采纳）</b><ul class="advl">${adv}</ul></div>` : ''}
        <div class="need"><b>需要你：</b>看一眼就行，执行由 Dodo 自己来。点 <b>Got it</b> 收下归档。</div>
        <div class="acts"><button class="primary got">Got it 👍</button></div>`;
    }
    if (c.kind === 'handoff') {
      return `<div class="ctop"><span class="dot" style="--c:${col}"></span><b>⇢ HAND-OFF · GROK BOT</b><span class="sub">semi-auto · no API</span><span class="tm">${hhmm(c.ts)}</span><button class="cmin" title="先收进右边卡片堆（Esc）">▸</button></div>
        <h3>Copied — paste it into Grok Bot</h3>
        <p class="zh cq">${esc(c.q)}</p>
        <div class="need"><b>需要你：</b>已复制到剪贴板，Grok Bot 已叫到前台——在它的窗口里粘贴、自己按发送（办公室不会替你点）。拿到回复后贴到下面，它会记成 Grok 交活，并作为一份方案转给 Dodo 参考。</div>
        <textarea class="paste" rows="4" placeholder="把 Grok Bot 的回复贴在这里…"></textarea>
        <div class="state"></div>
        <div class="acts"><button class="later">Later ▸</button><button class="dismiss">Skip</button><button class="primary pasteok">Send to council ↑</button></div>`;
    }
    if (c.kind === 'ask') {
      const desk = !c.office;
      return `<div class="ctop"><span class="dot" style="--c:${col}"></span><b>★ YOUR CALL</b><span class="sub">${esc(who)} · ${esc(JOB[c.from] || '')} asks you</span><span class="tm">${hhmm(c.ts)}</span><button class="cmin" title="先收进右边卡片堆（Esc）">▸</button></div>
        <h3>Dodo needs your decision</h3>
        <p class="zh cq">${esc(c.full || c.q)}</p>
        <div class="need"><b>需要你：</b>${c.opts?.length ? '点一个选项，或者直接打字回复。' : '打字回复 Dodo。'}</div>
        ${c.opts?.length ? `<div class="opts">${c.opts.map((o, i) => `<button class="opt" data-i="${i}">${esc(o.label)}</button>`).join('')}</div>` : ''}
        <form class="reply"><input class="rin" placeholder="回复 Dodo…（回车发送）" autocomplete="off"><button class="send" type="submit">↑</button></form>
        <div class="note ${desk ? 'warn' : ''}">${desk ? `⚠ 这个问题来自桌面 App 里的会话（${esc(c.sid || '?')}）。你在这里的回复<b>只会发给办公室里的 Dodo</b>，回不到桌面会话；Dodo 会接手处理。` : '回复会发给办公室里的 Dodo（命令栏的办公室会话）。'}</div>
        <div class="state"></div>
        <div class="acts"><button class="later">Later ▸</button><button class="dismiss" title="已经在别处回答了，直接归档">Already answered</button></div>`;
    }
    const det = [c.by && `派活：${NAME[c.by] || c.by} → ${who}`, c.ms && `用时 ${fmtMs(c.ms)}`, c.tok && `${fmtTok(c.tok)} tokens`, c.model && `模型 ${c.model}`, c.sid && `会话 ${c.sid}`, `交付 ${hhmm(c.ts)}`].filter(Boolean);
    return `<div class="ctop"><span class="dot" style="--c:${col}"></span><b>✓ TASK DELIVERED</b><span class="sub">from ${esc(who)} · ${esc(JOB[c.from] || '')}</span><span class="tm">${hhmm(c.ts)}</span><button class="cmin" title="先收进右边卡片堆（Esc）">▸</button></div>
      <h3>${esc(who)} finished a task</h3>
      <p class="zh"><b>做完了：</b>${esc(c.desc || '（没有任务名）')}</p>
      ${c.s ? `<p class="sum"><b>汇报：</b>${esc(c.s)}</p>` : ''}
      <div class="need"><b>需要你：</b>看一眼，点 <b>Got it</b> 收下归档就行（不花 token）。</div>
      <div class="details" hidden><ul>${det.map(d => `<li>${esc(d)}</li>`).join('')}</ul>${c.path ? `<div class="path">📄 ${esc(c.path.replace(/^\/Users\/[^/]+/, '~'))}</div><button class="reveal">在访达中显示</button>` : ''}</div>
      <div class="acts"><button class="primary got">Got it 👍</button><button class="open">Open</button></div>`;
  }
  function show(c, fresh) {
    if (focused && focused !== c) tuck(focused, true);
    focused = c; c.status = c.status === 'queued' ? 'queued' : 'new';
    el?.remove(); el = document.createElement('div'); el.className = `card ${c.kind}${fresh ? ' unfold' : ' pop'}`; el.dataset.id = c.id; el.innerHTML = cardHTML(c); layer.append(el);
    if (fresh) { flash.classList.remove('on'); void flash.offsetWidth; flash.classList.add('on'); }
    wire(c); dropFromList(c); onFocus(c);
    if (c.status === 'queued') setState('排队中：Dodo 正忙，等他空了就自动发出 ⏳');
  }
  function tuck(c, quick) {
    if (focused !== c) return; const node = el; focused = null; el = null;
    if (c.status === 'new' || c.status === 'queued') addToList(c);
    if (!node) return;
    const r = stack.getBoundingClientRect(), b = node.getBoundingClientRect();
    node.style.pointerEvents = 'none';
    node.animate([{ transform: 'translate(-50%,-50%)', opacity: 1 }, { transform: `translate(calc(-50% + ${r.left + r.width / 2 - (b.left + b.width / 2)}px), calc(-50% + ${r.top + 30 - (b.top + b.height / 2)}px)) scale(.12)`, opacity: .2 }], { duration: quick ? 280 : 420, easing: 'cubic-bezier(.5,0,.8,.6)' }).onfinish = () => node.remove();
    refresh();
  }
  function setState(s, bad) { const st = el && $('.state', el); if (st) { st.textContent = s; st.classList.toggle('bad', !!bad); } }
  // 处理完：卡片折回纸飞机 → 通知 main.js 从镜头前飞一架回给 Dodo
  function finish(c, status, answer) {
    c.status = status; if (answer) c.answer = answer; c.at = Date.now(); save(c); dropFromList(c); refresh();
    if (focused === c && el) {
      const node = el; focused = null; el = null; node.classList.remove('unfold', 'pop'); node.classList.add('foldaway'); node.style.pointerEvents = 'none';
      setTimeout(() => { node.remove(); onFlyBack(c); }, 520);
    }
    const nx = pend().find(x => x.kind === 'ask');   // 还有没回的提问：接着弹出来
    if (nx) setTimeout(() => { if (!focused) show(nx, false); }, 1300);
  }
  function stockBody(c, r) {
    const fx = v => { const n = Number(v); return v == null || v === '' ? '—' : Number.isFinite(n) && String(v).length > 9 ? n.toFixed(2) : String(v); };
    const act = String(r.action || '') + (r.action_label || '') + (r.advice || ''), vcol = /buy|买/.test(act) ? '#3cff8a' : /sell|卖|减/.test(act) ? '#ff5a4a' : '#ffb000';
    const sc = Number(r.score), arc = Number.isFinite(sc) ? Math.max(0, Math.min(100, sc)) / 100 * 2 * Math.PI * 32 : 0;
    const L = r.levels || {}, LN = [['buy', '理想买点 BUY'], ['secondary', '次优买点'], ['stop', '止损 STOP'], ['target', '目标 TARGET'], ['support', '支撑 SUPPORT'], ['resistance', '压力 RESIST'], ['ma5', 'MA5'], ['ma10', 'MA10'], ['ma20', 'MA20']].filter(([k]) => L[k] != null);
    const rows = []; for (let i = 0; i < LN.length; i += 2) rows.push(`<tr>${LN.slice(i, i + 2).map(([k, n]) => `<td>${n}</td><td>${esc(fx(L[k]))}</td>`).join('')}</tr>`);
    const chg = Number(r.chg);
    return `<div class="sh"><div><h3>${esc(r.name)}<span class="code">${esc(r.code)}</span></h3><div class="px">${esc(fx(r.price))} <span class="${chg >= 0 ? 'up' : 'dn'}">${Number.isFinite(chg) ? (chg >= 0 ? '+' : '') + chg + '%' : ''}</span> · ${esc(String(r.market || '').toUpperCase())} ${esc(r.phase || '')} · ${esc(r.date || '')}</div></div>
      <div class="verdict" style="--v:${vcol}"><b>${esc(r.action_label || r.advice || '—')}</b><span>${esc([r.advice !== r.action_label ? r.advice : '', r.signal, r.trend ? '趋势 ' + r.trend : ''].filter(Boolean).join(' · '))}</span></div>
      <div class="gauge"><svg viewBox="0 0 76 76"><circle cx="38" cy="38" r="32" fill="none" stroke="rgba(255,176,0,.18)" stroke-width="7"/><circle cx="38" cy="38" r="32" fill="none" stroke="${vcol}" stroke-width="7" stroke-dasharray="${arc} 999" transform="rotate(-90 38 38)" stroke-linecap="round"/></svg><span>${esc(r.score ?? '—')}</span><small>${esc(r.score_label || 'SCORE')}</small></div></div>
      ${r.kline?.length ? '<canvas class="kl" width="1480" height="420"></canvas>' : ''}
      ${r.one ? `<p class="sum"><b>一句话：</b>${esc(r.one)}</p>` : ''}
      ${r.pos && (r.pos.no_position || r.pos.has_position) ? `<div class="pos"><div><b>空仓者 · NO POSITION</b>${esc(r.pos.no_position || '—')}</div><div><b>持仓者 · HOLDING</b>${esc(r.pos.has_position || '—')}</div></div>` : ''}
      ${rows.length ? `<table class="lv">${rows.join('')}</table>` : ''}
      ${(r.points || []).filter(p => p !== r.one).length ? `<p class="sum"><b>要点：</b>${esc(r.points.filter(p => p !== r.one).join('；'))}</p>` : ''}
      ${r.risks?.length ? `<div class="risk"><b>风险 RISKS</b><ul>${r.risks.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
      <div class="meta">${esc([r.model && '模型 ' + r.model, r.elapsed != null && '用时 ' + r.elapsed + 's', r.confidence && '置信度 ' + r.confidence, '数据 ' + (r.diag || 'OK'), r.source].filter(Boolean).join(' · '))}</div>`;
  }
  function geneBody(r) {
    const g = r.ncbi || {}, E = r.ensembl || {}, U = r.uniprot || {}, AF = r.alphafold || {}, P = r.pubmed, Hp = r.hpa, nf = n => n == null ? NODATA : Number(n).toLocaleString('en-US');
    const loc = [g.cytoband, E.start ? `chr${E.chr}:${E.start.toLocaleString('en-US')}–${E.end.toLocaleString('en-US')} (${E.strand === 1 ? '+' : '−'}) ${E.assembly || ''}` : ''].filter(Boolean).join(' · ') || NODATA;
    const link = (u, t) => u ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(t)}</a>` : `<span>${esc(t)}</span>`;
    const ids = [link(r.sources?.ncbi, `NCBI Gene ${g.gene_id || NODATA}`), link(r.sources?.ensembl, `Ensembl ${E.id || NODATA}`), link(r.sources?.uniprot, `UniProt ${U.acc || NODATA}`), link(r.sources?.alphafold, `AlphaFold ${AF.id || NODATA}`), link(r.sources?.hpa, 'Human Protein Atlas')].join('');
    const v = r.variant, ve = v?.ensembl || {};
    const fn = U.function || '', fnShort = fn.length > 420 ? fn.slice(0, 420) + '…' : fn;
    const dis = U.diseases || [];
    return `<h3>${esc(r.symbol || r.q)}<small>${esc(r.found ? (g.name || U.name || NODATA) : `not found in human gene databases → ${NODATA}`)}</small></h3>
      <div class="px">${esc(r.organism || 'Homo sapiens')} · ${esc(loc)}</div>
      <div class="ids">${ids}</div>
      <div class="px" style="color:#9a1f2a">⚠ 仅供科研科普，不构成医疗建议 · research &amp; education only — not medical advice · 数据按数据库原样</div>
      ${v ? `<div class="sec"><b>VARIANT · ${esc(v.rsid)}（dbSNP / Ensembl 原文）</b>chr${esc(v.chr)}:${esc((v.pos || '').split(':').pop())} · alleles ${esc(ve.alleles || NODATA)} · ${esc(ve.consequence || v.class || NODATA)}<br>clinical significance (dbSNP): ${esc(v.clinical || NODATA)}${v.mafs?.length ? `<br>frequency: ${esc(v.mafs.join(' · '))}` : ''}</div>` : ''}
      <div class="g2"><div><canvas class="st" width="600" height="520"></canvas><div class="stcap">${r.structure ? `${esc(AF.id)} · mean pLDDT ${esc(AF.plddt)} · model v${esc(AF.version)} · drag to rotate` : `AlphaFold structure: ${NODATA}`}</div></div>
        <div class="tiles"><div><b>PROTEIN</b><span>${U.length ? `${nf(U.length)} aa` : NODATA}</span></div><div><b>MEAN pLDDT</b><span>${AF.plddt ?? NODATA}</span></div>
          <div><b>PUBMED (tiab)</b><span>${P ? nf(P.total) : NODATA}</span></div><div><b>LAST 12 MONTHS</b><span>${P ? nf(P.year) : NODATA}</span></div>
          <div><b>EXONS (canonical)</b><span>${E.exons?.length ?? NODATA}</span></div><div><b>TRANSCRIPTS</b><span>${E.transcripts ?? NODATA}</span></div>
          <div style="grid-column:1/3"><b>EXPRESSION & LOCATION · HPA</b><span style="font-size:14px;font-family:'Avenir Next',sans-serif">${Hp ? esc(`${(Hp.main || []).join(', ') || NODATA} · ${Hp.tissue || NODATA}`) : NODATA}</span></div></div></div>
      <div class="sec"><b>FUNCTION · NCBI Gene summary <span class="src">（原文）</span></b>${esc(g.summary || NODATA)}</div>
      ${fn ? `<div class="sec"><b>FUNCTION · UniProt <span class="src">（原文）</span></b><span class="fn">${esc(fnShort)}</span>${fn.length > 420 ? ' <button class="more">more</button>' : ''}</div>` : ''}
      <div class="sec dis"><b>DISEASE · 相关疾病 <span class="src">（来源：UniProt · Involvement in disease，原样）</span></b>${dis.length ? `<ul>${dis.map(d => `<li>${esc(d.name)}${d.acr ? ` (${esc(d.acr)})` : ''}${d.mim ? ` · MIM ${esc(d.mim)}` : ''}</li>`).join('')}</ul>` : NODATA}</div>
      <div class="sec lit"><b>LITERATURE · PubMed ${P ? esc(P.term) : ''} <span class="src">（按出版日期最新）</span></b>${P ? `${nf(P.total)} papers · ${nf(P.year)} added in the last 12 months<ul>${(P.latest || []).map(x => `<li><a href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">${esc(x.title)}</a> <i>PMID ${esc(x.pmid)} · ${esc(x.journal)} · ${esc(x.date)}</i></li>`).join('')}</ul>` : NODATA}</div>
      ${r.qc?.length ? `<div class="sec"><b>QC & ETHICS · Elias</b><div class="qc">${r.qc.map(q => `<div class="${q.ok === false ? 'bad' : ''}">${q.ok === false ? '⚠' : '✓'} ${esc(q.check)}${q.detail ? ` · ${esc(q.detail)}` : ''}</div>`).join('')}</div></div>` : ''}
      <div class="meta">${esc([`用时 ${r.elapsed ?? '—'}s`, r.date, Object.keys(r.errors || {}).length ? '没取到：' + Object.keys(r.errors).join(', ') : '', 'NCBI · Ensembl · UniProt · AlphaFold DB · PubMed · HPA'].filter(Boolean).join(' · '))}</div>`;
  }
  function spinStructure(cv, st, node) {
    const c = cv.getContext('2d'); let yaw = .6, pitch = .3, drag = null, last = performance.now();
    cv.addEventListener('pointerdown', e => { drag = [e.clientX, e.clientY, yaw, pitch]; cv.setPointerCapture(e.pointerId); cv.style.cursor = 'grabbing'; });
    cv.addEventListener('pointermove', e => { if (drag) { yaw = drag[2] + (e.clientX - drag[0]) * .012; pitch = Math.max(-1.3, Math.min(1.3, drag[3] + (e.clientY - drag[1]) * .012)); } });
    cv.addEventListener('pointerup', () => { drag = null; cv.style.cursor = 'grab'; });
    const frame = now => { if (!node.isConnected) return; const dt = Math.min(.1, (now - last) / 1000); last = now; if (!drag) yaw += dt * .35;
      c.clearRect(0, 0, cv.width, cv.height); drawTrace(c, st, cv.width / 2, cv.height * .46, cv.height * .4, { yaw, pitch, width: 3.2 }); afLegend(c, 14, cv.height - 18, 15); requestAnimationFrame(frame); };
    requestAnimationFrame(frame);
  }
  function wire(c) {
    $('.cmin', el)?.addEventListener('click', () => tuck(c));
    if (CARD_KINDS[c.kind]) { CARD_KINDS[c.kind].wire?.(c, el, { finish, tuck, H }); return; }
    if (c.kind === 'gene') {
      const node = el;
      $('.got', el).addEventListener('click', () => finish(c, 'done'));
      const load = c._res ? Promise.resolve(c._res) : fetch(`/gene/result?sid=${encodeURIComponent(c.sid || '')}`, { cache: 'no-store' }).then(r => r.ok ? r.json() : Promise.reject(r.status));
      load.then(r => { c._res = r; const sk = $('.sk', node); if (!sk) return; sk.innerHTML = geneBody(r); node.scrollTop = 0;
        const cv = $('canvas.st', sk); if (cv && r.structure) spinStructure(cv, r.structure, node); else if (cv) { const x = cv.getContext('2d'); x.fillStyle = 'rgba(200,240,232,.6)'; x.font = '600 24px Menlo,monospace'; x.textAlign = 'center'; x.fillText(`AlphaFold · ${NODATA}`, cv.width / 2, cv.height / 2); }
        $('.more', sk)?.addEventListener('click', e => { $('.fn', sk).textContent = r.uniprot?.function || ''; e.target.remove(); }); })
        .catch(e => { const sk = $('.sk', node); if (sk) sk.innerHTML = `<p class="err">完整结果读不到（${esc(e)}）：${esc(c.desc || '')}</p>`; });
      $('.json', el).addEventListener('click', async () => { const f = c._res?.file; if (!f) return; try { await fetch('/cmd/open', { method: 'POST', headers: { ...H, 'Content-Type': 'application/json' }, body: JSON.stringify({ path: f }) }); } catch { } });
      $('.council', el).addEventListener('click', async e => {
        const f = c._res?.file || ''; const b = e.target; b.disabled = true;
        const text = `Evan 在基因档案卡上点了「Ask the council」：请用 council 让参谋们看看这份基因档案（${c.desc || c.sym}；完整结果 JSON：${f}，可用 --context-file 附上），各自给出看法；参谋只出意见，最后由你总结采纳谁、否掉什么。数据库字段一律原样引用，不要编，查不到的写「无数据」；只做科研科普，不给诊断或治疗建议，回复里写明「仅供科研科普，不构成医疗建议」。`;
        const r = await (window.OFFICE_CHAT?.send?.(text, { quiet: true, show: `（基因档案 · ${c.desc || c.sym} · 问参谋会）` }) ?? Promise.resolve('noauth'));
        b.textContent = r === 'ok' ? 'Sent to Dodo ✓' : r === 'busy' ? 'Dodo is busy — try later' : 'no token — reopen with dodo'; if (r !== 'ok') b.disabled = false;
      });
      return;
    }
    if (c.kind === 'stock') {
      const node = el;
      $('.got', el).addEventListener('click', () => finish(c, 'done'));
      const load = c._res ? Promise.resolve(c._res) : fetch(`/stock/result?sid=${encodeURIComponent(c.sid || '')}`, { cache: 'no-store' }).then(r => r.ok ? r.json() : Promise.reject(r.status));
      load.then(r => { c._res = r; const sk = $('.sk', node); if (!sk) return; sk.innerHTML = stockBody(c, r); node.scrollTop = 0; const cv = $('canvas.kl', sk); if (cv) drawKline(cv.getContext('2d'), 14, 14, cv.width - 28, cv.height - 28, r, { color: true, levels: true, font: 22 }); })
        .catch(e => { const sk = $('.sk', node); if (sk) sk.innerHTML = `<p class="err">完整结果读不到（${esc(e)}）：${esc(c.desc || '')}</p>`; });
      $('.json', el).addEventListener('click', async () => { const f = c._res?.file; if (!f) return; try { await fetch('/cmd/open', { method: 'POST', headers: { ...H, 'Content-Type': 'application/json' }, body: JSON.stringify({ path: f }) }); } catch { } });
      $('.council', el).addEventListener('click', async e => {
        const f = c._res?.file || ''; const b = e.target; b.disabled = true;
        const text = `Evan 在决策仪表盘卡片上点了「Ask the council」：请用 council 让参谋们看看这份股票分析（${c.desc || c.code}；完整结果 JSON：${f}，可用 --context-file 附上），各自给出看法；参谋只出意见，最后由你总结采纳谁、否掉什么。结论、评分、价位一律按工具原样引用，不要编；只做研究，不给买卖指令，回复里写明「仅供研究，不构成投资建议」。`;
        const r = await (window.OFFICE_CHAT?.send?.(text, { quiet: true, show: `（决策仪表盘 · ${c.desc || c.code} · 问参谋会）` }) ?? Promise.resolve('noauth'));
        b.textContent = r === 'ok' ? 'Sent to Dodo ✓' : r === 'busy' ? 'Dodo is busy — try later' : 'no token — reopen with dodo'; if (r !== 'ok') b.disabled = false;
      });
      return;
    }
    if (c.kind === 'decision') { $('.got', el).addEventListener('click', () => finish(c, 'done')); return; }
    if (c.kind === 'handoff') {
      const ta = $('.paste', el); ta.addEventListener('keydown', e => e.stopPropagation());
      $('.later', el).addEventListener('click', () => tuck(c));
      $('.dismiss', el).addEventListener('click', () => finish(c, 'auto'));
      $('.pasteok', el).addEventListener('click', async () => {
        const txt = ta.value.trim(); if (!txt) return setState('先把 Grok Bot 的回复贴进来', true);
        const r = await (window.OFFICE_CHAT?.grokbotReply?.(c.tid, txt, c.q) ?? Promise.resolve('noauth'));
        if (r === 'ok' || r === 'queued') finish(c, 'done', '(pasted)'); else setState(r === 'noauth' ? '没有令牌：请用 dodo 重新打开办公室' : '没贴成：' + r, true);
      });
      return;
    }
    if (c.kind === 'deliver') {
      $('.got', el).addEventListener('click', () => finish(c, 'done'));
      $('.open', el).addEventListener('click', e => { const d = $('.details', el); d.hidden = !d.hidden; e.target.textContent = d.hidden ? 'Open' : 'Close'; });
      $('.reveal', el)?.addEventListener('click', async () => { try { const r = await fetch('/cmd/open', { method: 'POST', headers: { ...H, 'Content-Type': 'application/json' }, body: JSON.stringify({ path: c.path }) }); const j = await r.json(); if (!j.ok) alert('打不开：文件不在了，或者没有令牌（用 dodo 重新打开办公室）'); } catch { } });
      return;
    }
    const send = async ans => {
      ans = String(ans || '').trim(); if (!ans) return;
      const text = `Evan 在办公室卡片上回复：「${ans}」\n（卡片上的问题：${c.q || ''}${c.office ? '' : `；这个问题来自桌面 App 里的会话 ${c.sid || ''}，Evan 只能在办公室里回答，请你接着处理`}）`;
      c.answer = ans; c.pendingText = text;
      const r = await (window.OFFICE_CHAT?.send?.(text, { quiet: true }) ?? Promise.resolve('noauth'));
      if (r === 'ok') finish(c, 'done', ans);
      else if (r === 'busy') { c.status = 'queued'; save(c); setState('排队中：Dodo 正忙，等他空了就自动发出 ⏳'); }
      else setState(r === 'noauth' ? '没有令牌：请在终端运行 dodo 重新打开办公室，才能回复。' : '没发出去：' + r, true);
    };
    el.querySelectorAll('.opt').forEach(b => b.addEventListener('click', () => send(c.opts[+b.dataset.i].value)));
    const f = $('.reply', el), inp = $('.rin', el);
    inp.addEventListener('keydown', e => e.stopPropagation());
    f.addEventListener('submit', e => { e.preventDefault(); send(inp.value); });
    $('.later', el).addEventListener('click', () => tuck(c));
    $('.dismiss', el).addEventListener('click', () => finish(c, 'auto'));
  }
  addEventListener('keydown', e => { if (e.key === 'Escape' && focused && !(e.target.closest && e.target.closest('textarea'))) tuck(focused); });
  // 排队的回复：Dodo 空了就发
  setInterval(async () => {
    const q = pend().find(c => c.status === 'queued' && c.pendingText); if (!q || window.OFFICE_CHAT?.state?.running) return;
    const r = await window.OFFICE_CHAT?.send?.(q.pendingText, { quiet: true });
    if (r === 'ok') { if (focused === q) finish(q, 'done', q.answer); else { q.status = 'done'; q.at = Date.now(); save(q); dropFromList(q); refresh(); onFlyBack(q); } }
  }, 2500);

  return {
    ready,
    // 新卡：已经处理过的 → 'skip'；新的 → 'fly'（main.js 掷纸飞机，落地时调 land）；silent（打开页面补读的旧事件）→ 直接进卡片堆
    offer(c, { silent = false } = {}) {
      const old = ALL.get(c.id); if (old) return 'skip';
      c.status = 'new'; ALL.set(c.id, c); save(c);
      if (silent) { addToList(c); refresh(); return 'silent'; }
      return 'fly';
    },
    land(c) {
      if (c.status !== 'new' && c.status !== 'queued') return;
      if (!focused || (c.kind === 'ask' && focused.kind !== 'ask')) show(c, true);
      else { addToList(c); refresh(); flash.classList.remove('on'); void flash.offsetWidth; flash.classList.add('on', 'small'); setTimeout(() => flash.classList.remove('small'), 600); }
      refresh();
    },
    resolve(sid) {   // 那个会话里 Evan 已经回话了（比如在桌面 App 里答了）：提问卡自动归档
      for (const c of ALL.values()) if (c.kind === 'ask' && c.sid === sid && (c.status === 'new') && Date.now() - c.ts > 1500) { c.status = 'auto'; c.at = Date.now(); save(c); dropFromList(c); if (focused === c) { el?.remove(); el = null; focused = null; } }
      refresh();
    },
    drop(id) { const c = ALL.get(id); if (!c || (c.status !== 'new' && c.status !== 'queued')) return; c.status = 'auto'; c.at = Date.now(); save(c); dropFromList(c); if (focused === c) { el?.remove(); el = null; focused = null; } refresh(); },
    pending: () => pend().length, focused: () => focused, all: ALL, show, tuck,
  };
}
