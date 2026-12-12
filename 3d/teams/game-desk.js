// teams/game-desk.js — 游戏工作室团队（Dodo Interactive）的「项目台」前端：命令栏专属命令 → live/gamedesk.py → 过程演出 → 结果卡片。
//   · route(text)：/status /build /planet <名字> 交给服务器 /cmd/game（只读《万象星域》仓库，不经过 Opus、不花钱）；/idea <一句话> 交给办公室里的 Dodo（开 @council，Dodo 拍板）。
//   · gameApply(e, …)：live.js 收到 game_* 事件时调这里（game_start / game_stage / game_line / game_done）—— 和金融团队 stock_* 同一套演法：
//       该谁谁跑回工位敲键盘、上一棒掷存档软盘给下一棒、屏幕滚真实读到的 git log / 文档原文；最后一棒掷软盘朝镜头 → 卡片；构建机柜顶上的警示灯转一圈。
//   · 卡片 kind 'game'（项目进度卡 / 构建检查卡 / 星球设定卡）：通过 cards.js 的 CARD_KINDS 插进去，样式是 Unity 编辑器的深灰面板。
//   · GAMES：屏幕（game-screens.js）读的共享状态：snap = /game/state 的快照（平时屏幕上的真实数据）、run = 正在跑的那一次、res = 每种命令最近一次的结果。
import { CARD_KINDS } from '../cards.js';

export const GAMES = { snap: null, run: null, res: {}, ver: 0 };
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const short = (s, n = 34) => { s = String(s || '').trim(); return [...s].length > n ? [...s].slice(0, n - 1).join('') + '…' : s; };
const hhmm = ms => { const d = new Date(ms); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const KIND_CN = { status: '项目进度', build: '构建检查', planet: '星球设定' };
if (window.OFFICE_I18N) for (const k in KIND_CN) KIND_CN[k] = window.OFFICE_I18N.t(KIND_CN[k]);   // 英文界面（i18n.js）：任务名会先截短再上屏，所以在源头译

// ---------------------------------------------------------------- 数据
async function getJSON(u) { try { const r = await fetch(u, { cache: 'no-store' }); return r.ok ? await r.json() : null; } catch { return null; } }
export async function refreshGame(force = false) {
  const s = await getJSON('/game/state' + (force ? '?force=1' : '')); if (s && s.snap) { GAMES.snap = s.snap; if (s.last) for (const k of ['status', 'build', 'planet']) if (s.last[k] && !GAMES.res[k]) GAMES.res[k] = s.last[k]; GAMES.ver++; }
}
async function fetchResult(sid) { const r = await getJSON(`/game/result?sid=${encodeURIComponent(sid)}`); if (r && r.kind) { GAMES.res[r.kind] = r; GAMES.ver++; } return r; }
// 游戏工作室在台上时：快照 60 秒刷新一次（还没有快照时 3 秒就试一次）；不在台上不请求
let polling = false, lastFetch = 0;
function startPoll() { if (polling) return; polling = true; setInterval(async () => { if (window.OFFICE_TEAM?.id !== 'game' || document.hidden) return; if (Date.now() - lastFetch < (GAMES.snap ? 60e3 : 3e3)) return; lastFetch = Date.now(); await refreshGame(); }, 1000); }
if (typeof window !== 'undefined') startPoll();

// ---------------------------------------------------------------- live.js 的 game_* 事件
// api = { S, line, say, onAction, now, NAME }
export function gameApply(e, ts, animate, api) {
  const { S, line, say, onAction, NAME } = api, k = e.k, nm = w => NAME[w] || w;
  startPoll();
  if (k === 'game_start') {
    S.game = GAMES.run = { sid: e.sid, kind: e.kind, arg: e.arg || '', text: e.text || `/${e.kind}`, by: e.by || 'camera', start: ts, stage: -1, stages: e.stages || [], running: true, end: 0, ok: null, last: '', lines: [] };
    say(ts, `${e.by === 'dodo' ? 'Dodo' : 'Evan'} → studio: ${GAMES.run.text}`, '#ff5a6a'); line('dodo', { kind: 'dispatch', to: 'Studio', s: GAMES.run.text }, animate);
    if (animate && window.OFFICE_SCENE && window.OFFICE_SCENE.team !== 'game') window.OFFICE_SCENE.goTeam?.('game');   // 有人在跑游戏命令：办公室自动换到游戏工作室
    if (animate && e.by === 'dodo') onAction({ type: 'poke', kind: 'dispatch', who: 'dodo', text: `Dodo → studio: ${GAMES.run.text}`, note: GAMES.run.text, prio: 1 });
    GAMES.ver++;
  } else if (k === 'game_stage') {
    let R = GAMES.run; if (!R || R.sid !== e.sid) R = S.game = GAMES.run = { sid: e.sid, kind: e.kind, arg: e.arg || '', text: `/${e.kind}`, start: ts, stage: -1, stages: [], running: true, end: 0, lines: [] };
    const prev = R.stage >= 0 ? (R.stages[R.stage]?.who || [])[0] : null;
    for (const T of S.tasks.values()) if (T.game === e.sid && T.status === 'running') { T.status = 'done'; T.end = ts; }
    R.stage = e.i; R.stages[e.i] = R.stages[e.i] || { key: e.key, label: e.label, cn: e.cn, who: e.who };
    for (const w of e.who || []) {
      const T = { tid: `${e.sid}:${e.i}:${w}`, role: w, desc: `${KIND_CN[R.kind] || R.kind}${R.arg ? ' ' + R.arg : ''} · ${e.cn}`, start: ts, end: 0, status: 'running', aid: null, sid: '', by: prev || 'dodo', model: 'local · read-only', game: e.sid, last: e.msg || '' };
      S.tasks.set(T.tid, T); S.latest = T; line(w, { kind: 'task', s: `${e.label} · ${e.cn}` }, animate);
      if (animate && w !== prev) { onAction({ type: 'mail', from: prev || 'dodo', to: w, subj: `${R.text} · ${e.label}`, gold: false }); onAction({ type: 'poke', kind: 'dispatch', who: w, text: `${nm(w)}: ${e.cn}`, note: e.cn, prio: 1 }); }
    }
    say(ts, `${(e.who || []).map(nm).join(' + ')} ▶ ${e.cn}`, '#ff5a6a'); GAMES.ver++;
  } else if (k === 'game_line') {
    const kind = e.kind === 'tool' ? 'aitool' : e.kind === 'error' ? 'error' : e.kind === 'think' ? 'think' : e.kind === 'task' ? 'task' : 'out';
    line(e.who, { kind, s: e.s }, animate);
    const R = GAMES.run; if (R && R.sid === e.sid) { R.last = e.s; R.lines.push({ who: e.who, s: e.s }); if (R.lines.length > 16) R.lines.shift(); const T = S.tasks.get(`${e.sid}:${R.stage}:${e.who}`); if (T) T.last = e.s; GAMES.ver++; }
  } else if (k === 'game_done') {
    for (const T of S.tasks.values()) if (T.game === e.sid && T.status === 'running') { T.status = e.ok ? 'done' : 'error'; T.end = ts; }
    let R = GAMES.run; if (!R || R.sid !== e.sid) R = GAMES.run = { sid: e.sid, kind: e.kind, arg: e.arg || '', text: `/${e.kind}`, start: ts - (e.ms || 0), stage: -1, stages: [], lines: [] };
    const from = (R.stages[R.stages.length - 1]?.who || ['dodo'])[0];
    Object.assign(R, { running: false, end: ts, ok: !!e.ok, done: e });
    if (e.ok) {
      const day = new Date(ts).toDateString(); if (day === new Date(api.now()).toDateString()) { if (S.doneDay !== day) { S.doneDay = day; S.doneToday = 0; } S.doneToday++; }
      say(ts, `${nm(from)} ✓ ${e.title || ''} · ${e.label || ''}`, '#3cff8a'); line('dodo', { kind: 'done', s: `studio delivered · ${e.title || ''}` }, animate);
      fetchResult(e.sid).then(() => { if (animate) window.OFFICE_SCENE?.emit?.('ship', { title: e.title, kind: e.kind }); });
      if (animate || api.now() - ts < 3 * 3600e3) onAction({ type: 'card', silent: !animate, card: { id: `g:${e.sid}`, kind: 'game', from, fromName: nm(from), by: 'dodo', sid: e.sid, title: e.kind, label: e.label || '', desc: e.title || KIND_CN[e.kind] || 'studio', s: e.one || '', ms: e.ms, model: 'local · read-only', ts, test: !!e.test } });
    } else {
      S.errors.set('dodo', { ts, s: `${R.text}: ${short(e.err, 30)}`, major: false });
      say(ts, `✗ studio · ${R.text} · ${short(e.err, 30)}`, '#ff6a7a'); line(from, { kind: 'error', s: e.err || 'failed' }, animate);
    }
    GAMES.ver++;
  }
}

// ---------------------------------------------------------------- 命令栏
const IDEA = (idea) => `Evan 在游戏工作室（Dodo Interactive，《万象星域》开发组）的命令栏提了一个玩法点子：「${idea}」
请你主持：
1) 先了解现状（只读：不改游戏仓库、不跑 Unity、不提交）：Bash 运行 \`game status --fast\`，再读 ~/我的游戏/docs/万象星域/00-世界观与总方案-v1.0.md（必要时读 01 血月星子文档）。
2) 用 council 召集所有在岗参谋讨论这个点子（--context-file ~/我的游戏/docs/万象星域/00-世界观与总方案-v1.0.md），请他们回答：它属于哪颗星 / 哪个核心系统（战甲能力槽、墨奇、赏金枪、传送门）；和总纲的红线冲不冲突（不做联机内购数值、主角是普通人类、墨奇不战斗不会死、星球是规则包怪物是数据、每颗星要答得出「这是什么游戏、给哪种力量」）；P1（2026-12-31）之前做不做得完、最小可玩版本是什么。
3) 你对比方案后拍板：运行 council decide 记下决议（采纳谁的哪一点、否掉什么、理由），然后告诉 Evan：做还是不做、放进哪个阶段、第一步做什么。参谋只出方案，决定是你的；这一轮只讨论和拍板，不动游戏代码。`;
export function route(text) {
  const t = String(text || '').trim();
  const mi = t.match(/^\/idea\b[\s:：]*(.*)$/is); if (mi) { const idea = mi[1].trim(); return { kind: 'dodo', show: t, need: idea, text: IDEA(idea) }; }
  const m = t.match(/^\/(status|build|planet)\b\s*(.*)$/i); if (!m) return null;
  return { kind: 'team', team: 'game', cmd: m[1].toLowerCase(), arg: m[2].trim(), text: t };
}
// H = { api, toast, el, esc, msgs, scrollEnd, S }（chat.js 的小工具）
export async function run(R, raw, H) {
  if (!H.S.auth) { H.toast('没有令牌：请用 dodo 重新打开办公室'); return 'noauth'; }
  if (R.cmd === 'planet' && !R.arg) { H.toast('写上星球名字：/planet 血月（丧尸 / 恐龙 / 机械 / 真菌 / 末日 / 巨构 / 万妖）'); return 'err'; }
  let r; try { r = await H.api('/cmd/game', { text: raw }); } catch { H.toast('连不上办公室服务器'); return 'offline'; }
  if (r.status === 409) { H.toast('工作室正在跑另一条命令，等它做完'); return 'busy'; }
  if (r.status === 403) { H.S.auth = false; H.toast('令牌无效——请重新运行 dodo'); return 'noauth'; }
  if (!r.ok) { H.toast('没认出命令（/status · /build · /planet 名字 · /idea 一句话）：' + r.status); return 'err'; }
  const j = await r.json();
  window.OFFICE?.sent(raw, { quiet: false });
  H.toast(`🎮 ${raw} 交给 Dodo Interactive · 只读 ~/我的游戏 · 约 15 秒`); H.msgs.querySelector('.empty')?.remove();
  const qd = H.el('q'); qd.textContent = raw; H.msgs.append(qd);
  const a = H.el('a stk'); a.innerHTML = `<div class="note">🎮 交给游戏工作室：<b>${H.esc(KIND_CN[j.cmd] || j.cmd)}${j.arg ? ' · ' + H.esc(j.arg) : ''}</b> · 只读《万象星域》仓库（不改代码、不跑 Unity、不花钱）</div>`; H.msgs.append(a); H.scrollEnd(true);
  let seen = -2; const iv = setInterval(() => {
    const R2 = GAMES.run; if (!R2 || R2.sid !== j.sid) return;
    if (R2.stage !== seen && R2.stage >= 0) { seen = R2.stage; const x = R2.stages[R2.stage] || {}; a.append(H.el('tool', H.esc(`▶ ${(x.who || []).map(w => window.OFFICE?.names?.[w] || w).join(' + ')} · ${x.cn || ''} · ${x.label || ''}`))); H.scrollEnd(); }
    if (R2.running === false) { clearInterval(iv); const e = R2.done || {};
      if (R2.ok) a.append(H.el('seg', `<p><b>◆ ${H.esc(e.title || '')} · ${H.esc(e.label || '')}</b></p><p>${H.esc(e.one || '')}</p><p class="meta">卡片已弹出（右边卡片堆里也有）· 用时 ${Math.round((e.ms || 0) / 1000)} 秒 · 只读</p>`));
      else a.append(H.el('meta bad', H.esc('✗ ' + (e.err || '失败'))));
      H.scrollEnd(); }
  }, 600);
  setTimeout(() => clearInterval(iv), 10 * 60e3);
  return 'ok';
}

// ---------------------------------------------------------------- 卡片（Unity 编辑器的深灰面板）
const CSS = `
.card.game{overflow-anchor:none;width:min(800px,calc(100vw - 40px));max-height:min(86vh,840px);background:#383838;color:#d2d2d2;border-radius:8px;box-shadow:0 0 0 1px #191919,0 0 0 3px #2c5d87,0 0 46px rgba(255,42,61,.28),0 26px 70px rgba(0,0,0,.6);padding:0 0 12px}
.card.game::before{display:none}
.card.game .ctop{background:#191919;margin:0;padding:9px 14px;border-radius:8px 8px 0 0;border-bottom:1px solid #232323}
.card.game .ctop b{color:#e8eef6;letter-spacing:.05em}.card.game .ctop .sub,.card.game .ctop .tm{color:rgba(210,210,210,.6)}
.card.game .tabs{display:flex;gap:2px;background:#282828;padding:5px 10px 0;border-bottom:1px solid #232323}
.card.game .tabs span{font:600 11.5px "Avenir Next",sans-serif;padding:5px 12px;border-radius:5px 5px 0 0;color:rgba(210,210,210,.6);background:#2f2f2f}
.card.game .tabs span.on{background:#383838;color:#fff;box-shadow:inset 0 2px 0 #4d9be6}
.card.game .gb{padding:10px 18px 0}
.card.game h3{margin:4px 0 2px;font:800 25px/1.15 "Avenir Next","PingFang SC",sans-serif;color:#fff}.card.game h3 .tag{font:700 13px Menlo,monospace;color:#ff5a6a;margin-left:8px}
.card.game .sub2{font:600 12.5px Menlo,"PingFang SC",monospace;color:rgba(210,210,210,.7);margin:0 0 8px}
.card.game .hero{display:grid;grid-template-columns:1fr auto;gap:14px;align-items:center;margin:4px 0 8px}
.card.game .big{text-align:center;padding:8px 16px;border-radius:6px;background:#2a2a2a;border:1px solid #232323;box-shadow:inset 0 0 0 1px rgba(255,42,61,.35)}
.card.game .big b{display:block;font:800 34px/1 "Avenir Next Condensed","PingFang SC",sans-serif;color:#ff5a6a}.card.game .big span{font:600 11px Menlo,"PingFang SC",monospace;color:rgba(210,210,210,.7)}
.card.game .tl{display:flex;gap:4px;margin:8px 0 10px}.card.game .tl div{flex:1;padding:6px 8px;border-radius:5px;background:#2a2a2a;border:1px solid #232323;font:600 11.5px "PingFang SC",Menlo,sans-serif;color:rgba(210,210,210,.8);min-width:0}
.card.game .tl div b{display:block;font:800 13px Menlo,monospace;color:#d2d2d2}.card.game .tl div.done{border-color:#3cb371}.card.game .tl div.done b{color:#3cff8a}.card.game .tl div.next{border-color:#2c5d87;background:#2c5d87;color:#fff}.card.game .tl div.next b{color:#fff}
.card.game .bars{display:grid;grid-template-columns:auto 1fr auto;gap:5px 10px;align-items:center;font:600 12px Menlo,monospace;margin:6px 0 10px}
.card.game .bars i{display:block;height:9px;border-radius:2px;background:linear-gradient(90deg,#2c5d87,#4d9be6)}.card.game .bars i.art{background:linear-gradient(90deg,#c9650a,#e87d0d)}.card.game .bars i.docs{background:linear-gradient(90deg,#7a2a32,#ff5a6a)}.card.game .bars i.other{background:#555}
.card.game .log{background:#2a2a2a;border:1px solid #212121;border-radius:5px;padding:6px 10px;font:12px/1.55 Menlo,"PingFang SC",monospace;margin:4px 0 8px;max-height:210px;overflow:auto}
.card.game .log div{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.card.game .log .h{color:#ffd24a}.card.game .log .d{color:#6fb6ff}
.card.game .kv{display:grid;grid-template-columns:120px 1fr;gap:6px 12px;font:13.5px/1.5 "PingFang SC","Avenir Next",sans-serif;margin:6px 0 10px}.card.game .kv b{font:700 11px Menlo,monospace;color:#6fb6ff;letter-spacing:.04em;padding-top:3px}
.card.game .portal{border-left:3px solid #ff2a3d;padding:6px 12px;margin:6px 0 10px;background:linear-gradient(90deg,rgba(255,42,61,.14),transparent);font:14px/1.5 "PingFang SC",sans-serif;color:#fff}
.card.game .refs{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin:6px 0 10px}.card.game .refs img{width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:4px;border:1px solid #232323;background:#2a2a2a}
.card.game .chips{display:flex;flex-wrap:wrap;gap:5px;margin:4px 0 10px}.card.game .chips button{font:600 12px "PingFang SC",sans-serif;padding:4px 9px;border-radius:4px;border:1px solid #232323;background:#2f2f2f;color:#d2d2d2;cursor:pointer}.card.game .chips button:hover{background:#2c5d87;color:#fff}.card.game .chips button.on{background:#ff2a3d;color:#fff}
.card.game .meta{font:11.5px Menlo,"PingFang SC",monospace;color:rgba(210,210,210,.55);margin:6px 0}
.card.game .ro{margin:8px 0 4px;padding:6px 10px;border-radius:5px;background:rgba(44,93,135,.25);border:1px solid #2c5d87;color:#cfe3f7;font:700 12px "PingFang SC",Menlo,sans-serif;text-align:center}
.card.game .acts{padding:0 18px}.card.game .acts button{background:#2f2f2f;color:#d2d2d2;border-color:#232323}.card.game .acts button.primary{background:#2c5d87;color:#fff;border-color:#2c5d87}
.card.game .sk{min-height:120px}.card.game .err{color:#ff8a7a}
#cstack .ci.game .k{color:#ff5a6a}
`;
const PNAME = { status: 'PROJECT STATUS · 项目进度卡', build: 'BUILD CHECK · 构建检查卡', planet: 'PLANET SHEET · 星球设定卡' };
const ref = f => `/game/ref?f=${encodeURIComponent(f)}`;
function bodyStatus(r) {
  const ms = (r.milestones || []).filter(m => m.key !== 'P4+'), nx = r.next;
  const tot = Math.max(1, ...['code', 'art', 'docs', 'other'].map(k => r.per?.[k] || 0));
  return `<div class="hero"><div><h3>《万象星域》<span class="tag">${esc(r.branch)}</span></h3><div class="sub2">${esc(r.repo)} · ${esc(r.total)} commits · since ${esc(r.first || '—')} · HEAD ${esc(r.recent?.[0]?.h || '—')}</div></div>
    ${nx ? `<div class="big"><b>${esc(nx.days)} days</b><span>to ${esc(nx.key)} · ${esc(nx.date)}</span></div>` : ''}</div>
    <div class="tl">${ms.map(m => `<div class="${m.done ? 'done' : nx && m.key === nx.key ? 'next' : ''}"><b>${m.done ? '✓ ' : ''}${esc(m.key)} · ${esc(m.date)}</b>${esc(m.name)}</div>`).join('')}</div>
    ${nx ? `<p class="sub2" style="font-family:'PingFang SC',sans-serif;font-size:13px;color:#d2d2d2"><b style="color:#6fb6ff">${esc(nx.key)} 要交付：</b>${esc(nx.deliver)}<br><b style="color:#6fb6ff">验收：</b>${esc(nx.accept)}</p>` : ''}
    <div class="bars">${[['code', 'C# · gameplay'], ['art', 'art · Blender'], ['docs', 'docs'], ['other', 'other']].map(([k, n]) => `<span>${n}</span><i class="${k}" style="width:${Math.max(2, (r.per?.[k] || 0) / tot * 100)}%"></i><span>${r.per?.[k] || 0} commits</span>`).join('')}</div>
    <div class="log">${(r.recent || []).map(c => `<div><span class="h">${esc(c.h)}</span> <span class="d">${esc(c.d)}</span> ${esc(c.s)}</div>`).join('')}</div>
    <div class="meta">工作区：${esc(r.dirty)} 个改动 · ${esc(r.untracked)} 个未跟踪（只看，没碰）· 读于 ${esc(r.date)} · 用时 ${Math.round((r.ms || 0) / 1000)}s</div>`;
}
function bodyBuild(r) {
  const a = r.latest;
  return `<div class="hero"><div><h3>${esc(a ? a.name : '没有找到 .app')}${a ? `<span class="tag">v${esc(a.ver)}</span>` : ''}</h3><div class="sub2">${a ? `${esc(a.path.replace(/^\/Users\/[^/]+/, '~'))} · ${esc(a.bid)}` : '桌面和 Galaxy/Builds 里都没有'}</div></div>
    ${a ? `<div class="big"><b>${esc(a.size_mb)} MB</b><span>built ${esc(a.when)}</span></div>` : ''}</div>
    <div class="kv"><b>SINCE BUILD</b><span>${esc((r.since || []).length)} 个提交还没进包${(r.since || []).length ? '（下次打包再带上）' : '（包是最新的）'}</span>
    ${r.avg_fps ? `<b>LAST TOUR</b><span>平均 ${esc(r.avg_fps)} fps · 报告 ${esc(r.qa?.when || '')}</span>` : ''}
    ${(r.apps || []).length > 1 ? `<b>OTHER .APP</b><span>${(r.apps || []).slice(1).map(x => esc(`${x.name} · ${x.size_mb} MB · ${x.when}`)).join('<br>')}</span>` : ''}</div>
    ${(r.since || []).length ? `<div class="log">${r.since.map(c => `<div><span class="h">${esc(c.h)}</span> <span class="d">${esc(c.d)}</span> ${esc(c.s)}</div>`).join('')}</div>` : ''}
    <div class="log">${(r.qa?.lines || []).map(l => `<div>${esc(l)}</div>`).join('') || '<div>没有自测报告</div>'}</div>
    <div class="meta">QA 报告：${esc(r.qa?.file || '—')} · 只查看，没有构建、没有跑 Unity · 读于 ${esc(r.date)}</div>`;
}
function bodyPlanet(r) {
  const p = r.planet || {};
  return `<div class="hero"><div><h3>${esc(p.no)} ${esc(p.name)}<span class="tag">${esc(p.tag || '')}</span></h3><div class="sub2">00 总纲 · 第 2 节星球表 · 第 3 节传送门规则 · 第 5 节排期</div></div>
    <div class="big"><b>${esc((p.ability || '').split(/[（(：:]/)[0])}</b><span>核心能力 · 战甲模块</span></div></div>
    <div class="chips">${(r.all || []).map(x => `<button data-p="${esc(x.key)}" class="${x.key === p.key ? 'on' : ''}">${esc(x.no)} ${esc(x.name)}</button>`).join('')}</div>
    <div class="kv"><b>GAME TYPE</b><span>${esc(p.type)}</span><b>CORE LOOP</b><span>${esc(p.loop)}</span><b>COLLECT</b><span>${esc(p.collect)}</span><b>ABILITY</b><span>${esc(p.ability)}</span><b>REUSE</b><span>${esc(p.reuse)}</span>
    <b>SCHEDULE</b><span>${(r.phases || []).map(m => esc(`${m.key} ${m.name} · ${m.date}`)).join('<br>') || '还没排进阶段（P4+：每颗约 3 个月）'}</span></div>
    <div class="portal"><b style="color:#ff5a6a">出口门 · PORTAL</b>　${esc(r.portal)}</div>
    ${(r.refs || []).length ? `<div class="refs">${r.refs.slice(0, 4).map(f => `<img loading="lazy" src="${ref(f)}" title="${esc(f)}">`).join('')}</div><div class="meta">参考图 ${r.refs.length} 张 · docs/万象星域/ref</div>` : '<div class="meta">这颗星还没有参考图</div>'}`;
}
CARD_KINDS.game = {
  css: CSS, icon: '◆',
  html(c, { who }) {
    return `<div class="ctop"><span class="dot" style="--c:#ff2a3d"></span><b>◆ ${esc(PNAME[c.title] || 'STUDIO')}</b><span class="sub">Dodo Interactive · from ${esc(who)}</span><span class="tm">${hhmm(c.ts)}</span><button class="cmin" title="先收进右边卡片堆（Esc）">▸</button></div>
      <div class="tabs"><span class="${c.title === 'status' ? 'on' : ''}">Project</span><span class="${c.title === 'build' ? 'on' : ''}">Build</span><span class="${c.title === 'planet' ? 'on' : ''}">Planet</span><span>Console</span></div>
      <div class="gb"><div class="sk"><p>${esc(c.desc || '')} · loading…</p></div>
      <div class="ro">只读 · READ-ONLY — 没改游戏仓库、没跑 Unity、没提交（真要改游戏，Evan 另开会话）</div></div>
      <div class="acts"><button class="primary got">Got it 👍</button><button class="idea" title="交给 Dodo：开参谋会聊聊下一步（会用 Opus）">Ask the council</button><button class="json" title="在访达里显示完整结果 JSON">JSON</button></div>`;
  },
  wire(c, node, { finish, H }) {
    node.querySelector('.got').addEventListener('click', () => finish(c, 'done'));
    const load = c._res ? Promise.resolve(c._res) : fetch(`/game/result?sid=${encodeURIComponent(c.sid || '')}`, { cache: 'no-store' }).then(r => r.ok ? r.json() : Promise.reject(r.status));
    load.then(r => { c._res = r; const sk = node.querySelector('.sk'); if (!sk) return; sk.innerHTML = r.kind === 'status' ? bodyStatus(r) : r.kind === 'build' ? bodyBuild(r) : bodyPlanet(r); node.scrollTop = 0;
      sk.querySelectorAll('.chips button').forEach(b => b.addEventListener('click', async () => { const x = await window.OFFICE_CHAT?.submit?.(`/planet ${b.dataset.p}`); if (x !== undefined) finish(c, 'done'); })); })
      .catch(e => { const sk = node.querySelector('.sk'); if (sk) sk.innerHTML = `<p class="err">完整结果读不到（${esc(e)}）：${esc(c.desc || '')}</p>`; });
    node.querySelector('.json').addEventListener('click', async () => { const f = c._res?.file; if (!f) return; try { await fetch('/cmd/open', { method: 'POST', headers: { ...H, 'Content-Type': 'application/json' }, body: JSON.stringify({ path: f }) }); } catch { } });
    node.querySelector('.idea').addEventListener('click', async e => {
      const b = e.target, f = c._res?.file || ''; b.disabled = true;
      const text = `Evan 在游戏工作室的「${c.desc}」卡片上点了「Ask the council」：请用 council 让参谋们看看这张卡（完整结果 JSON：${f}，可用 --context-file 附上；背景是 ~/我的游戏/docs/万象星域/00-世界观与总方案-v1.0.md），各自给出下一步建议；参谋只出意见，最后由你拍板（council decide）并告诉 Evan。只读：不改游戏仓库、不跑 Unity、不提交。`;
      const r = await (window.OFFICE_CHAT?.send?.(text, { quiet: true, show: `（${c.desc} · 问参谋会）` }) ?? Promise.resolve('noauth'));
      b.textContent = r === 'ok' ? 'Sent to Dodo ✓' : r === 'busy' ? 'Dodo is busy — try later' : 'no token — reopen with dodo'; if (r !== 'ok') b.disabled = false;
    });
  },
};
