// live.js — 只读观察窗的"大脑"：轮询本地服务器的 /events（hook 写的 ~/.ai-office/events.jsonl），把事件变成办公室状态。
// 这里不碰 three.js：只维护状态（谁在干什么、谁出错、是否在等 Evan 拍板），并在"新鲜事件"上发动画请求（纸飞机）。
// Evan 不是办公室里的角色（2026-10-25 老板室拆了）：他就是屏幕前的人 —— 他发的指令、转交都写成 from: 'camera'（纸飞机从镜头方向飞进画面）。
// 旧事件（打开页面时补读的、后台标签页积压的）只更新状态，不放动画。
import { gameApply } from './teams/game-desk.js';
   // 游戏工作室团队的 game_* 事件（live/gamedesk.py）在那边处理
import { spaceApply } from './teams/space-desk.js';   // 太空团队的 space_* 事件（live/spacedesk.py）

export const NAME = { orbs: 'Orbs', mireya: 'Mireya', cici: 'Cici', diandian: 'Dot', eva: 'Eva', grey: 'Mr. Grey', xiaoshan: 'Hilly', bully: 'Bully', size: 'SIZE', dodo: 'Dodo', evan: 'Evan', gpt: 'GPT', gemini: 'Gemini', qwen: 'Qwen', grok: 'Grok' };
export const ADVISORS = ['gpt', 'gemini', 'qwen', 'grok'];
export const WORKERS = ['orbs', 'mireya', 'cici', 'diandian', 'eva', 'grey', 'xiaoshan', 'bully', 'size', ...ADVISORS];
const ROLE_ALIAS = { spider: 'orbs' };   // 老事件 / 老 roles.json 里的调研岗叫 spider（蜘蛛已删，调研归粒子球）
// 调研类工具：粒子球飞去 Research Port，拉一缕粒子流进窗里
const RESEARCH = /^(WebSearch|WebFetch|web_search|navigate|get_page_text|read_page|browser_batch|fetch|stealthy_fetch|bulk_fetch|bulk_stealthy_fetch|make_request|bulk_get|session_fetch|session_make_request)$/;
export const isResearch = tool => RESEARCH.test(String(tool || ''));
const LOCK_KEEP = 15 * 60e3;          // 交活后挂锁保留 15 分钟
const STALE = 3 * 3600e3;             // 超过 3 小时还没交活的任务当作丢了（会话被关掉等）
const FRESH = 20e3;                   // 20 秒内的事件才放动画

export function createLive({ onAction = () => {}, test = false, idleMs = 5 * 60e3, forceDoze = false } = {}) {
  const S = {
    online: false, everOnline: false, skew: 0, lastEventAt: 0, lastPoll: 0,
    tasks: new Map(), byAid: new Map(), sessions: new Map(),
    awaiting: null, render: null, errors: new Map(), rainUntil: 0, latest: null,
    log: [], usage: null, aiu: null, council: null, councils: [], idleMs, prompts: 0, suppressUntil: 0, officeSid: '', doneDay: '', doneToday: 0,
  };
  let off = -1, ino = '';
  const now = () => Date.now() + S.skew;
  const say = (ts, text, col = '#9fd8ff') => { S.log.push({ ts, text, col }); if (S.log.length > 7) S.log.shift(); };
  const short = (s, n = 34) => { s = String(s || '').trim(); return [...s].length > n ? [...s].slice(0, n - 1).join('') + '…' : s; };
  const roleOfAid = aid => { const T = aid && S.byAid.get(aid); return T ? T.role : null; };
  const sess = sid => { if (!S.sessions.has(sid)) S.sessions.set(sid, { busy: false, ts: 0 }); return S.sessions.get(sid); };

  // 同时开着好几个 Claude Code 会话（2026-10-26 Evan：「三个会话在干活，办公室里只有 Dodo 一个人」）：
  // 一个会话 = 一位员工。Dodo 只代表「主会话」（命令栏那个，或最先动起来、且 10 分钟内还在动的那个）；
  // 别的会话各领一位空闲员工坐到工位上，它的工具调用 / 指令 / 报错都滚到那位员工的屏幕上。
  const LEAD_IDLE = 10 * 60e3, CREW_IDLE = 10 * 60e3;
  const CREW_POOL = ['eva', 'mireya', 'cici', 'diandian', 'xiaoshan', 'grey', 'bully'];
  S.lead = null; S.crew = new Map();   // sid → 会话员工的伪任务（tid = sess:<sid>）
  function isLead(e, ts) {   // Dodo 跟着「Evan 最近一次说话的那个会话」走；中间别的会话只动工具不换 Dodo
    const sid = e.sid; if (!sid) return true;
    const L = S.lead, take = (S.officeSid && sid === S.officeSid) || e.k === 'prompt' || !L || L.sid === sid || ts - L.ts > LEAD_IDLE;
    if (!take) return false;
    if (!L || L.sid !== sid) {   // 换主会话：这个会话原来的员工收工回休息区，Dodo 接手
      const C = S.crew.get(sid); if (C) { if (C.status === 'running') { C.status = 'done'; C.end = ts; } S.crew.delete(sid); }
    }
    S.lead = { sid, ts }; return true;
  }
  const freeRole = (ts, self) => {
    const taken = new Set([...S.crew.values()].filter(c => c !== self && (c.status === 'running' || ts - (c.seen || 0) < CREW_IDLE)).map(c => c.role));
    return CREW_POOL.find(k => !taken.has(k) && !work(k).run) || CREW_POOL.find(k => !taken.has(k)) || 'eva';
  };
  function crewOf(e, ts) {   // 不是主会话的主线程事件 → 这个会话的员工（没有就现配一位）
    let T = S.crew.get(e.sid);
    if (!T) {
      const role = freeRole(ts, null);
      T = { tid: `sess:${e.sid}:${ts}`, role, desc: `${e.proj || 'session'} · ${e.sid}`, start: ts, end: 0, status: 'running', aid: null, sid: e.sid, by: 'dodo', model: 'Claude Code session', session: true, seen: ts, auto: true };
      S.crew.set(e.sid, T); S.tasks.set(T.tid, T);
      say(ts, `Session ${e.sid} → ${NAME[role]} (${short(e.proj || '', 14)})`, '#7af0ff');
    }
    if (T.status !== 'running') {   // 收工后又动起来：原来的位子要是被别的会话占了，就换一位
      if ([...S.crew.values()].some(c => c !== T && c.role === T.role && c.status === 'running')) T.role = freeRole(ts, T);
      T.status = 'running'; T.start = ts; T.end = 0;
    }
    if (T.auto && e.proj) T.desc = `${e.proj} · session ${e.sid}`;   // 还没收到 Evan 的指令时，名牌写它在哪个项目里干活
    T.seen = ts; return T;
  }
  const leadOrCrew = (e, ts) => { if (e.aid) return null; if (isLead(e, ts)) return null; return crewOf(e, ts); };

  // 屏幕上的一行（真实记录）：who = 谁的全息屏；子智能体（有 aid）的工具调用归到它的岗位，主会话的归 Dodo
  const line = (who, ln, animate) => onAction({ type: 'line', who, line: ln, instant: !animate });
  function apply(e, animate) {
    const ts = e.ts || now(), k = e.k;
    if (!k) return;
    if (k === 'tool') {
      const C = leadOrCrew(e, ts); if (C) C.last = `${e.tool || 'tool'} · ${e.s || ''}`;
      const who = (e.aid && roleOfAid(e.aid)) || (C && C.role) || 'dodo', res = isResearch(e.tool);
      line(who, { kind: 'tool', tool: e.tool || 'tool', s: e.s, ts, proj: e.aid ? '' : e.proj }, animate);
      if (res) { line('orbs', { kind: 'tool', tool: e.tool, s: e.s, ts }, animate); S.lastResearch = { ts, tool: e.tool, s: e.s || '' }; }
      if (animate) onAction({ type: 'poke', kind: res ? 'research' : 'tool', who: res ? 'port' : who, text: `${e.tool || 'tool'} · ${e.s || ''}`.replace(/ · $/, ''), note: e.s || e.tool });
      return;
    }
    if (k.startsWith('space_')) { if (k !== 'space_line') S.lastEventAt = Math.max(S.lastEventAt, ts); spaceApply(e, ts, animate, { S, line, say, onAction, now, NAME }); return; }
    if (k.startsWith('game_')) { if (k !== 'game_line') S.lastEventAt = Math.max(S.lastEventAt, ts); gameApply(e, ts, animate, { S, line, say, onAction, now, NAME }); return; }
    if (k === 'ai_line') { const T = S.tasks.get(e.tid); if (T) { T.last = e.s; T.lines = (T.lines || []).concat(e.s).slice(-8); T.nl = (T.nl || 0) + 1; } line(e.who, { kind: e.kind === 'think' ? 'think' : e.kind === 'tool' ? 'aitool' : 'out', s: e.s }, animate); return; }
    if (k !== 'notice' && k !== 'interrupt') S.lastEventAt = Math.max(S.lastEventAt, ts);
    const se = e.sid ? sess(e.sid) : null; if (se) se.ts = ts;
    const C = (k === 'prompt' || k === 'stop' || (k === 'error' && !e.agent_tool)) ? leadOrCrew(e, ts) : null;
    if (C && k === 'prompt') {   // Evan 在别的会话里下指令：纸飞机直接飞给那个会话的员工
      if (se) se.busy = true; C.desc = short(e.s, 40) || C.desc; C.auto = !e.s; C.last = '';
      if (e.sid) onAction({ type: 'cardResolve', sid: e.sid });
      if (S.awaiting && S.awaiting.sid === e.sid) S.awaiting = null;
      line(C.role, { kind: 'prompt', s: e.s, ts }, animate); say(ts, `Evan → ${NAME[C.role]}: ${short(e.s, 24) || 'new order'}`, '#ffd24a');
      if (animate) { onAction({ type: 'mail', from: 'camera', to: C.role, subj: short(e.s, 30) || 'New order', gold: false }); onAction({ type: 'poke', kind: 'prompt', who: C.role, text: `Evan: ${short(e.s, 26)}`, note: `Evan: ${short(e.s, 20)}`, prio: 1 }); }
      return;
    }
    if (C && k === 'stop') {   // 那个会话这一轮干完了：员工收工（不出交活卡 —— 真正的回复在那个会话里）；要 Evan 拍板的照旧出提问卡
      if (se) se.busy = false; C.status = 'done'; C.end = ts; C.sum = '';
      line(C.role, { kind: 'done', s: `turn done · ${short(C.desc, 30)}` }, animate); say(ts, `${NAME[C.role]} ✓ ${short(C.desc, 28)}`, '#5dffa0');
      if (e.ask) { S.awaiting = { sid: e.sid, s: e.s || 'Awaiting your call', ts }; if (animate || now() - ts < 3 * 3600e3) onAction({ type: 'card', silent: !animate, card: { id: `q:${e.sid}:${ts}`, kind: 'ask', from: C.role, q: e.s || 'Awaiting your call', sid: e.sid, ts, test: !!e.test } }); }
      return;
    }
    if (C && k === 'error') {
      const minor = e.tool === 'Bash' && /^Exit code 1\b/.test(e.s || '');
      S.errors.set(C.role, { ts, s: `${e.tool || 'tool'}: ${short(e.s, 40)}`, major: !minor });
      if (animate) onAction({ type: 'poke', kind: 'error', who: C.role, text: `✗ ${e.tool || 'tool'}: ${short(e.s, 24)}`, note: `✗ ${short(e.s, 22)}`, prio: minor ? 0 : 2 });
      line(C.role, { kind: 'error', s: `${e.tool || 'tool'}: ${short(e.s, 40)}` }, animate); return;
    }
    if (k === 'prompt') {
      if (se) se.busy = true;
      if (e.sid) onAction({ type: 'cardResolve', sid: e.sid });   // Evan 在那个会话里回话了：那边的提问卡自动归档
      if (S.awaiting && (!S.awaiting.sid || S.awaiting.sid === e.sid)) S.awaiting = null;
      S.prompts++; S.lastPrompt = e.s || ''; line('dodo', { kind: 'prompt', s: e.s, ts }, animate);
      say(ts, `Evan → Dodo: ${short(e.s, 26) || 'new order'}`, '#ffd24a');
      // 命令栏发出的那条：页面已经当场演过纸飞机了，hook 回来的这条就不再演一遍
      const mine = S.suppressUntil > now() && (!S.officeSid || !e.sid || e.sid === S.officeSid);
      if (mine) S.suppressUntil = 0;
      if (animate && !mine) onAction({ type: 'mail', from: 'camera', to: 'dodo', subj: short(e.s, 30) || 'New order', gold: false });   // 纸飞机从镜头方向（屏幕前的 Evan）飞进来交给 Dodo
      if (animate) onAction({ type: 'poke', kind: 'prompt', who: 'dodo', text: `Evan: ${short(e.s, 26)}`, note: `Evan: ${short(e.s, 20)}`, prio: 1 });
    } else if (k === 'dispatch') {
      if (se) se.busy = true;
      const by = roleOfAid(e.aid) || 'dodo';
      const T = { tid: e.tid, role: ROLE_ALIAS[e.role] || e.role || 'eva', desc: e.desc || 'task', start: ts, end: 0, status: 'running', aid: null, bg: !!e.bg, sid: e.sid, by, model: e.model || '', stype: e.stype || '' };
      S.tasks.set(e.tid, T); S.latest = T;
      line(by, { kind: 'dispatch', to: NAME[T.role], s: short(T.desc, 30) }, animate); line(T.role, { kind: 'task', s: T.desc }, animate);
      say(ts, `${NAME[by]} → ${NAME[T.role]}: ${short(T.desc, 28)}`, '#7af0ff');
      if (animate) { onAction({ type: 'mail', from: by, to: T.role, subj: short(T.desc, 30), gold: false }); onAction({ type: 'poke', kind: 'dispatch', who: T.role, text: `${NAME[by]} → ${NAME[T.role]}: ${short(T.desc, 22)}`, note: short(T.desc, 24) }); }
    } else if (k === 'ai_start') {   // 参谋开始出方案（参谋会 council / 单独咨询 / Grok Bot 转交）
      const by = e.by === 'evan' ? 'evan' : 'dodo', who = e.who;
      const r = e.r || 1;
      const T = { tid: e.tid, role: who, desc: e.desc || 'question', start: ts, end: 0, status: 'running', aid: null, sid: '', by, model: e.model || '', ch: e.ch || '', cid: e.cid || '', r, handoff: !!e.handoff, ai: true };
      S.tasks.set(e.tid, T); S.latest = T;
      const CC = e.cid && S.councils.find(c => c.cid === e.cid);
      if (CC) { CC.adv[who] = { ...(CC.adv[who] || {}), st: 'run', tid: e.tid, r }; }
      line(who, { kind: 'task', s: r > 1 ? `ROUND ${r} · ${T.desc}` : T.desc }, animate);
      say(ts, e.handoff ? `Evan → Grok Bot (copied): ${short(T.desc, 22)}` : r > 1 ? `${NAME[who]} · round ${r}` : `${NAME[by]} → ${NAME[who]}: ${short(T.desc, 26)}`, '#7af0ff');
      if (animate && r === 1) onAction({ type: 'mail', from: by === 'evan' ? 'camera' : by, to: who, subj: short(T.desc, 30), gold: false });   // Evan 转交 Grok Bot：从镜头方向飞过去   // 第 2 轮起不再由 Dodo 发：参谋之间互相飞
      if (e.handoff && (animate || now() - ts < 3 * 3600e3)) onAction({ type: 'card', silent: !animate, card: { id: `h:${e.tid}`, kind: 'handoff', from: 'grok', tid: e.tid, q: e.desc || '', ts, test: !!e.test } });
    } else if (k === 'ai_done') {
      const T = S.tasks.get(e.tid), who = e.who;
      if (T && T.status === 'running') {
        T.status = e.ok ? 'done' : 'error'; T.end = ts; T.sum = e.s || ''; T.err = e.err || ''; if (e.tok) T.tok = e.tok;
        if (!e.ok) S.errors.set(who, { ts, s: short(e.err || 'no answer', 40), major: false });
        const day = new Date(ts).toDateString(); if (e.ok && day === new Date(now()).toDateString()) { if (S.doneDay !== day) { S.doneDay = day; S.doneToday = 0; } S.doneToday++; }
        line(who, e.ok ? { kind: 'done', s: `plan ready · ${short(e.s, 34)}` } : { kind: 'error', s: short(e.err, 40) }, animate);
        say(ts, e.ok ? `${NAME[who]} ✓ ${short(e.s || T.desc, 30)}` : `✗ ${NAME[who]} · ${short(e.err, 26)}`, e.ok ? '#5dffa0' : '#ff6a7a');
        const CC = T.cid && S.councils.find(c => c.cid === T.cid);
        if (CC) { const a = CC.adv[who] = { st: e.ok ? 'ok' : 'err', tid: e.tid, gist: e.s || '', err: e.err || '', r: T.r, to: e.to || [] }; (CC.hist[T.r] = CC.hist[T.r] || {})[who] = { ...a }; }
        if (T.handoff) {   // Grok Bot：Evan 贴回来的回复 = 一份方案 → 交活卡（之后转给 Dodo 参考）
          if (animate || now() - ts < 3 * 3600e3) onAction({ type: 'card', silent: !animate, card: { id: `d:${e.tid}`, kind: 'deliver', from: who, by: 'evan', desc: T.desc, s: e.s || '', ms: T.end - T.start, model: 'Grok Bot app', ts, test: !!e.test } });
          onAction({ type: 'resolveCard', id: `h:${e.tid}` });
        } else if (animate && e.ok) {
          // 第 2 轮起：纸飞机飞向它回应的那位参谋（看得出谁在回应谁）；第 1 轮 / 单独咨询：飞回给 Dodo
          const to = (T.r > 1 && e.to && e.to.length) ? e.to : ['dodo'];
          for (const x of to) onAction({ type: 'mail', from: who, to: x === 'dodo' || !NAME[x] ? 'dodo' : x, subj: T.r > 1 && x !== 'dodo' ? `re: ${short(e.s || '', 26)}` : short(e.s || 'plan', 30), gold: false });
          if (T.cid) onAction({ type: 'poke', kind: 'ai', who, text: `${NAME[who]}: ${short(e.s, 24)}`, note: `${NAME[who]}: ${short(e.s, 20)}`, prio: 3 });
        }
        if (animate && e.ok && !T.cid) onAction({ type: 'poke', kind: 'ai', who, text: `${NAME[who]}: ${short(e.s, 24)}`, note: `${NAME[who]}: ${short(e.s, 20)}` });
      }
    } else if (k === 'council_start') {
      S.council = { cid: e.cid, q: e.q || '', who: e.who || [], skip: e.skip || [], start: ts, adv: {}, hist: {}, r: 0, rounds: e.rounds || 1, end: 0, decision: null, test: !!e.test, says: [] };
      for (const w of S.council.who) S.council.adv[w] = { st: 'run' };
      S.councils.push(S.council); if (S.councils.length > 5) S.councils.shift();
      say(ts, `Dodo ⇢ council: ${short(e.q, 28)}`, '#ffd24a'); line('dodo', { kind: 'dispatch', to: 'Council', s: short(e.q, 30) }, animate);
    } else if (k === 'council_round') {
      const C = S.councils.find(c => c.cid === e.cid); if (C) { C.r = e.r; C.rounds = Math.max(C.rounds, e.rounds || 1); C.roundAt = ts; }
      if (e.r > 1) say(ts, `Council · round ${e.r}/${e.rounds}`, '#ffd24a');
    } else if (k === 'council_say') {   // Dodo（主持人）发言 / 追问：金色纸飞机发给每位参谋
      const C = S.councils.find(c => c.cid === e.cid); if (C) C.says.push({ r: e.r, s: e.s || '', ts });
      say(ts, `Dodo (host): ${short(e.s, 28)}`, '#ffd24a'); line('dodo', { kind: 'prompt', s: `HOST · ${short(e.s, 36)}` }, animate);
      if (animate) for (const w of (e.to || [])) onAction({ type: 'mail', from: 'dodo', to: w, subj: `Dodo: ${short(e.s, 22)}`, gold: false });
    } else if (k === 'council_end') {
      const C = S.councils.find(c => c.cid === e.cid); if (C) { C.end = ts; C.done = e.r; if (e.final) C.final = true; }
      if (animate && C && (e.final || e.r == null)) onAction({ type: 'councilCollect', cid: e.cid });
    } else if (k === 'council_decide') {
      let C = S.councils.find(c => c.cid === e.cid); if (!C) { C = S.council = { cid: e.cid, q: '', who: [], skip: [], start: ts, adv: {}, hist: {}, r: 0, rounds: 1, end: ts, decision: null, says: [] }; S.councils.push(C); }
      C.decision = { s: e.s || '', adopt: e.adopt || [], ts };
      say(ts, `Dodo ★ decided: ${short(e.s, 30)}`, '#ffd24a'); line('dodo', { kind: 'decide', s: short(e.s, 40) }, animate);
      if (animate || now() - ts < 3 * 3600e3) onAction({ type: 'decide', silent: !animate, card: { id: `v:${e.cid}`, kind: 'decision', from: 'dodo', cid: e.cid, q: C.q, s: e.s || '', adopt: C.decision.adopt, adv: Object.entries(C.adv).map(([w, a]) => ({ who: w, name: NAME[w] || w, gist: a.gist || '', ok: a.st === 'ok', err: a.err || '' })).concat((C.skip || []).map(w => ({ who: w, name: NAME[w] || w, gist: '', ok: false, err: 'not hired' }))), ts, test: !!e.test } });
    } else if (k === 'sub_start') {
      if (!S.byAid.has(e.aid)) {   // 还没对上号：配给同会话里最近一个没配对的派活
        let best = null; for (const T of S.tasks.values()) if (!T.aid && T.status === 'running' && T.sid === e.sid && (!best || T.start > best.start)) best = T;
        if (best) { best.aid = e.aid; S.byAid.set(e.aid, best); }
      }
    } else if (k === 'launched' || k === 'delivered') {
      const T = S.tasks.get(e.tid);
      if (T && e.child) { if (T.aid && T.aid !== e.child) S.byAid.delete(T.aid); T.aid = e.child; S.byAid.set(e.child, T); }
      if (T && k === 'delivered' && T.status === 'running') finish(T, ts, e, animate);
      if (T && k === 'launched') T.bg = true;
    } else if (k === 'sub_stop') {
      const T = S.byAid.get(e.aid);
      if (T && T.status === 'running' && T.bg) finish(T, ts, e, animate);
    } else if (k === 'error') {
      const T = e.aid ? S.byAid.get(e.aid) : e.agent_tool ? S.tasks.get(e.tid) : null;
      const who = T ? T.role : 'dodo';
      const minor = e.tool === 'Bash' && /^Exit code 1\b/.test(e.s || '') && !e.agent_tool;
      S.errors.set(who, { ts, s: `${e.tool || 'tool'}: ${short(e.s, 40)}`, major: !minor });
      if (animate) onAction({ type: 'poke', kind: 'error', who, text: `✗ ${e.tool || 'tool'}: ${short(e.s, 24)}`, note: `✗ ${short(e.s, 22)}`, prio: minor ? 0 : 2 });
      if (!minor) S.rainUntil = Math.max(S.rainUntil, ts + 9e3);
      if (e.agent_tool && T && T.status === 'running') { T.status = 'error'; T.end = ts; }
      say(ts, `✗ ${NAME[who]} · ${short(e.tool, 12)} ${short(e.s, 22)}`, '#ff6a7a');
      line(e.aid ? who : 'dodo', { kind: 'error', s: `${e.tool || 'tool'}: ${short(e.s, 40)}` }, animate);
    } else if (k === 'stop') {
      if (se) se.busy = false;
      if (e.ask) {
        S.awaiting = { sid: e.sid, s: e.s || 'Awaiting your call', ts }; say(ts, `Dodo → Evan ★ ${short(e.s, 28)}`, '#ffd24a');
        // 提问卡：Dodo 掷金色纸飞机飞出屏幕 → 卡片（打开页面时补读到的、3 小时内的也进卡片堆）
        if (animate || now() - ts < 3 * 3600e3) onAction({ type: 'card', silent: !animate, card: { id: `q:${e.sid}:${ts}`, kind: 'ask', from: 'dodo', q: e.s || 'Awaiting your call', sid: e.sid, ts, test: !!e.test } });
      }
      if (e.ask) line('dodo', { kind: 'ask', s: short(e.s, 40) }, animate); else line('dodo', { kind: 'stop', s: 'turn done' }, animate);
      if (!e.ask) { say(ts, 'Dodo · turn done', '#5dffa0'); if (animate) onAction({ type: 'sparkle', who: 'dodo' }); }
    } else if (k === 'stock_start') {   // 金融团队：一次股票分析开始（live/stockdesk.py；Evan 在命令栏打代码 = by camera，Dodo 用 stock 命令 = by dodo）
      S.stock = { sid: e.sid, code: e.code, name: '', q: e.q || e.code, by: e.by || 'camera', start: ts, stage: -1, stages: e.stages || [], running: true, end: 0, ok: null, last: '', lines: [] };
      if (se) se.ts = ts;
      say(ts, `${e.by === 'dodo' ? 'Dodo' : 'Evan'} → desk: analyze ${e.code}`, '#ffb000'); line('dodo', { kind: 'dispatch', to: 'Desk', s: `analyze ${e.code}` }, animate);
      if (animate) onAction({ type: 'stockStart', sid: e.sid, code: e.code, by: e.by });
      if (animate && e.by === 'dodo') onAction({ type: 'poke', kind: 'dispatch', who: 'dodo', text: `Dodo → desk: ${e.code}`, note: `analyze ${e.code}`, prio: 1 });
    } else if (k === 'stock_stage') {   // 换阶段：上一阶段的人交活，这一阶段的人接活（纸飞机从上一棒飞过来）
      let St = S.stock; if (!St || St.sid !== e.sid) St = S.stock = { sid: e.sid, code: e.code || '', name: e.name || '', start: ts, stage: -1, stages: [], running: true, end: 0, ok: null, last: '', lines: [] };
      const prev = St.stage >= 0 ? (St.stages[St.stage]?.who || [])[0] : null;
      for (const T of S.tasks.values()) if (T.stock === e.sid && T.status === 'running') { T.status = 'done'; T.end = ts; }
      St.stage = e.i; St.name = e.name || St.name; St.pct = e.pct; St.stages[e.i] = St.stages[e.i] || { key: e.key, label: e.label, cn: e.cn, who: e.who };
      const nm = St.name || St.code;
      for (const w of e.who || []) {
        const T = { tid: `${e.sid}:${e.i}:${w}`, role: w, desc: `${nm} · ${e.cn}`, start: ts, end: 0, status: 'running', aid: null, sid: '', by: prev || 'dodo', model: 'qwen2.5:14b · local', stock: e.sid, last: e.msg || '' };
        S.tasks.set(T.tid, T); S.latest = T; line(w, { kind: 'task', s: `${St.code} · ${e.label} · ${e.cn}` }, animate);
        if (animate) { onAction({ type: 'mail', from: prev || 'dodo', to: w, subj: `${St.code} · ${e.label}`, gold: false }); onAction({ type: 'poke', kind: w === 'orbs' ? 'research' : 'dispatch', who: w === 'orbs' ? 'port' : w, text: `${NAME[w] || w}: ${e.cn} · ${St.code}`, note: `${e.cn} · ${St.code}`, prio: 1 }); }
      }
      say(ts, `${(e.who || []).map(w => NAME[w] || w).join(' + ')} ▶ ${e.cn} · ${nm}`, '#ffb000');
      if (animate) onAction({ type: 'stockStage', sid: e.sid, i: e.i });
    } else if (k === 'stock_line') {   // 这一阶段的真实输出 / 日志：滚到对应成员的屏幕上
      const kind = e.kind === 'tool' ? 'aitool' : e.kind === 'task' ? 'task' : e.kind === 'error' ? 'error' : e.kind === 'think' ? 'think' : 'out';
      line(e.who, { kind, s: e.s }, animate);
      const St = S.stock; if (St && St.sid === e.sid) { St.last = e.s; St.lines.push({ who: e.who, s: e.s }); if (St.lines.length > 14) St.lines.shift(); const T = S.tasks.get(`${e.sid}:${St.stage}:${e.who}`); if (T) T.last = e.s; }
    } else if (k === 'stock_service') {
      say(ts, 'analysis service started · 127.0.0.1:8000 (local Qwen)', '#ffb000'); line('dodo', { kind: 'think', s: 'analysis service started · 127.0.0.1:8000' }, animate);
    } else if (k === 'stock_done') {   // 结论出来：Lulu 掷纸飞机朝镜头 → 决策仪表盘卡片；上空超大屏同步
      for (const T of S.tasks.values()) if (T.stock === e.sid && T.status === 'running') { T.status = e.ok ? 'done' : 'error'; T.end = ts; }
      let St = S.stock; if (!St || St.sid !== e.sid) St = S.stock = { sid: e.sid, code: e.code, name: e.name || '', start: ts - (e.ms || 0), stage: -1, stages: [], lines: [] };
      Object.assign(St, { running: false, end: ts, ok: !!e.ok, res: e, name: e.name || St.name });
      if (e.ok) {
        const day = new Date(ts).toDateString(); if (day === new Date(now()).toDateString()) { if (S.doneDay !== day) { S.doneDay = day; S.doneToday = 0; } S.doneToday++; }
        say(ts, `${NAME.xiaoshan} ✓ ${e.name || ''} ${e.code} · ${e.label || ''} · score ${e.score ?? '—'}`, '#3cff8a'); line('dodo', { kind: 'done', s: `desk delivered · ${e.name || ''} ${e.code} · ${e.label || ''}` }, animate);
        onAction({ type: 'stockResult', sid: e.sid, animate });
        if (animate || now() - ts < 3 * 3600e3) onAction({ type: 'card', silent: !animate, card: { id: `s:${e.sid}`, kind: 'stock', from: 'xiaoshan', fromName: 'Lulu', by: 'dodo', sid: e.sid, code: e.code, name: e.name || '', label: e.label || '', score: e.score, desc: `${e.name || ''} ${e.code} · ${e.label || ''}`.trim(), s: e.one || '', ms: e.ms, model: e.model || '', ts, test: !!e.test } });
      } else {
        S.errors.set('dodo', { ts, s: `stock ${e.code}: ${short(e.err, 30)}`, major: true });
        say(ts, `✗ desk · ${e.code} · ${short(e.err, 26)}`, '#ff6a7a'); line('dodo', { kind: 'error', s: `stock ${e.code}: ${e.err || 'failed'}` }, animate);
      }
    } else if (k === 'gene_start') {   // 基因团队：一次基因查询开始（live/genedesk.py；Evan 在命令栏打基因符号 = by camera，Dodo 用 gene 命令 = by dodo）
      S.gene = { sid: e.sid, q: e.q, sym: '', by: e.by || 'camera', start: ts, stage: -1, stages: e.stages || [], running: true, end: 0, ok: null, last: '', lines: [] };
      say(ts, `${e.by === 'dodo' ? 'Dodo' : 'Evan'} → lab: gene ${e.q}`, '#3fe0c8'); line('dodo', { kind: 'dispatch', to: 'Lab', s: `gene ${e.q}` }, animate);
      if (animate) onAction({ type: 'geneStart', sid: e.sid, q: e.q, by: e.by });
      if (animate && e.by === 'dodo') onAction({ type: 'poke', kind: 'dispatch', who: 'dodo', text: `Dodo → lab: ${e.q}`, note: `gene ${e.q}`, prio: 1 });
    } else if (k === 'gene_stage') {   // 换阶段：上一阶段的人交活，这一阶段的人接活（纸飞机从上一棒飞过来）
      let G = S.gene; if (!G || G.sid !== e.sid) G = S.gene = { sid: e.sid, q: e.q || '', sym: '', start: ts, stage: -1, stages: [], running: true, end: 0, ok: null, last: '', lines: [] };
      const prev = G.stage >= 0 ? (G.stages[G.stage]?.who || []).filter(w => w !== 'orbs')[0] : null;
      for (const T of S.tasks.values()) if (T.gene === e.sid && T.status === 'running') { T.status = 'done'; T.end = ts; }
      G.stage = e.i; G.sym = e.sym || G.sym; G.stages[e.i] = G.stages[e.i] || { key: e.key, label: e.label, cn: e.cn, who: e.who, db: e.db };
      const nm = G.sym || G.q;
      for (const w of e.who || []) {
        const T = { tid: `${e.sid}:${e.i}:${w}`, role: w, desc: `${nm} · ${e.cn} · ${e.db}`, start: ts, end: 0, status: 'running', aid: null, sid: '', by: prev || 'dodo', model: 'public databases', gene: e.sid, last: e.msg || '' };
        S.tasks.set(T.tid, T); S.latest = T; line(w, { kind: 'task', s: `${nm} · ${e.label} · ${e.db}` }, animate);
        if (animate) { if (w !== 'orbs') onAction({ type: 'mail', from: prev || 'dodo', to: w, subj: `${nm} · ${e.label}`, gold: false }); onAction({ type: 'poke', kind: w === 'orbs' ? 'research' : 'dispatch', who: w === 'orbs' ? 'port' : w, text: `${NAME[w] || w}: ${e.cn} · ${nm}`, note: `${e.cn} · ${e.db}`, prio: 1 }); }
      }
      say(ts, `${(e.who || []).map(w => NAME[w] || w).join(' + ')} ▶ ${e.cn} · ${e.db}`, '#3fe0c8');
      if (animate) onAction({ type: 'geneStage', sid: e.sid, i: e.i });
    } else if (k === 'gene_line') {   // 这一阶段的真实请求 / 返回：滚到对应成员的屏幕上
      const kind = e.kind === 'tool' ? 'aitool' : e.kind === 'task' ? 'task' : e.kind === 'error' ? 'error' : e.kind === 'think' ? 'think' : 'out';
      line(e.who, { kind, s: e.s }, animate);
      if (e.who === 'orbs' || /^GET /.test(e.s || '')) S.lastResearch = { ts, tool: 'GET', s: e.s || '' };
      const G = S.gene; if (G && G.sid === e.sid) { G.last = e.s; G.lines.push({ who: e.who, s: e.s }); if (G.lines.length > 14) G.lines.shift(); const T = S.tasks.get(`${e.sid}:${G.stage}:${e.who}`); if (T) T.last = e.s; }
    } else if (k === 'gene_done') {   // 档案出来：Greta 掷纸飞机朝镜头 → 基因档案卡；上空全息换成蛋白
      for (const T of S.tasks.values()) if (T.gene === e.sid && T.status === 'running') { T.status = e.ok ? 'done' : 'error'; T.end = ts; }
      let G = S.gene; if (!G || G.sid !== e.sid) G = S.gene = { sid: e.sid, q: e.q, sym: e.sym || '', start: ts - (e.ms || 0), stage: -1, stages: [], lines: [] };
      Object.assign(G, { running: false, end: ts, ok: !!e.ok, res: e, sym: e.sym || G.sym });
      if (e.ok) {
        const day = new Date(ts).toDateString(); if (day === new Date(now()).toDateString()) { if (S.doneDay !== day) { S.doneDay = day; S.doneToday = 0; } S.doneToday++; }
        const nm = e.sym || e.q;
        say(ts, `${NAME.mireya} ✓ dossier · ${nm}${e.found === false ? ' · not found' : ''}`, '#5be38a'); line('dodo', { kind: 'done', s: `lab delivered · gene dossier ${nm}` }, animate);
        onAction({ type: 'geneResult', sid: e.sid, animate });
        if (animate || now() - ts < 3 * 3600e3) onAction({ type: 'card', silent: !animate, card: { id: `g:${e.sid}`, kind: 'gene', from: 'mireya', fromName: 'Greta', by: 'dodo', sid: e.sid, sym: nm, found: e.found, loc: e.loc || '', aa: e.aa, plddt: e.plddt, papers: e.papers, struct: !!e.struct,
          desc: `${nm}${e.name ? ' · ' + e.name : ''}`.trim(), s: [e.loc, e.aa ? `${e.aa} aa` : '', e.plddt != null ? `pLDDT ${e.plddt}` : '', e.papers != null ? `${e.papers} papers` : ''].filter(Boolean).join(' · '), ms: e.ms, model: 'public databases', ts, test: !!e.test } });
      } else {
        S.errors.set('dodo', { ts, s: `gene ${e.q}: ${short(e.err, 30)}`, major: true });
        say(ts, `✗ lab · ${e.q} · ${short(e.err, 26)}`, '#ff6a7a'); line('dodo', { kind: 'error', s: `gene ${e.q}: ${e.err || 'failed'}` }, animate);
      }
    } else if (k === 'render_start') {
      S.render = { tid: e.tid, s: e.s || 'render', start: ts, bg: !!e.bg, end: 0 };
      say(ts, `Dodo → Bully: render ${short(e.s, 16)}`, '#b48cff'); line('bully', { kind: 'render', s: e.s }, animate);
      if (animate) onAction({ type: 'mail', from: roleOfAid(e.aid) || 'dodo', to: 'bully', subj: `Render: ${short(e.s, 20)}`, gold: false });
    } else if (k === 'render_end') {
      if (S.render && !S.render.bg && (S.render.tid === e.tid || !e.tid)) { S.render.end = ts; say(ts, `Bully ✓ ${short(S.render.s, 16)}`, '#5dffa0'); line('bully', { kind: 'done', s: `rendered in ${Math.round((ts - S.render.start) / 1000)}s` }, animate); }
    }
  }
  function finish(T, ts, e, animate) {
    T.status = 'done'; T.end = ts; if (e.tok) T.tok = e.tok; if (e.s) T.sum = e.s; if (e.path) T.path = e.path;
    say(ts, `${NAME[T.role]} ✓ ${short(T.desc, 30)}`, '#5dffa0');
    if (animate) onAction({ type: 'poke', kind: 'done', who: T.role, text: `✓ ${NAME[T.role]}: ${short(T.desc, 22)}`, note: `✓ ${short(T.desc, 22)}` }); line(T.role, { kind: 'done', s: `done · ${short(T.desc, 30)}` }, animate); line('dodo', { kind: 'done', s: `${NAME[T.role]} delivered · ${short(T.desc, 26)}` }, animate);
    const day = new Date(ts).toDateString(); if (day === new Date(now()).toDateString()) { if (S.doneDay !== day) { S.doneDay = day; S.doneToday = 0; } S.doneToday++; }
    // 交活卡：员工把纸飞机朝镜头（Evan）掷过来 → 屏幕中央展开成卡片
    if (animate || now() - ts < 3 * 3600e3) onAction({ type: 'card', silent: !animate, card: { id: `d:${T.tid}`, kind: 'deliver', from: T.role, by: T.by, desc: T.desc, s: e.s || '', path: e.path || '', tok: T.tok || 0, ms: T.end - T.start, model: T.model, sid: T.sid, ts, test: !!e.test } });
  }

  async function poll() {
    try {
      const r = await fetch(`/events?since=${off}&ino=${encodeURIComponent(ino)}${test ? '&test=1' : ''}`, { cache: 'no-store' });
      const j = await r.json();
      if (j.now) S.skew = j.now - Date.now();
      const first = off < 0; off = j.off; ino = j.ino;
      for (const e0 of j.events) { const e = window.OFFICE_I18N ? window.OFFICE_I18N.event(e0) : e0; apply(e, !first && now() - (e.ts || 0) < FRESH); }
      S.online = true; S.everOnline = true; S.lastPoll = Date.now();
    } catch { S.online = false; }
    setTimeout(poll, document.hidden ? 4000 : 900);
  }
  async function pollUsage() {
    try { const r = await fetch('/usage', { cache: 'no-store' }); S.usage = await r.json(); } catch { }
    setTimeout(pollUsage, 30e3);
  }
  async function pollAI() {   // 参谋们在不在岗 + 今天的调用次数 / token（服务器 /aiusage，只有数字）
    try { const r = await fetch('/aiusage', { cache: 'no-store' }); if (r.ok) S.aiu = await r.json(); } catch { }
    setTimeout(pollAI, document.hidden ? 30e3 : 8e3);
  }

  // ---- 查询（每帧调用）----
  function tidy() {
    const n = now();
    for (const T of S.tasks.values()) {
      if (T.status === 'running' && n - T.start > STALE) { T.status = 'lost'; T.end = n; }
      if (T.session && T.status === 'running' && n - T.seen > CREW_IDLE) { T.status = 'done'; T.end = T.seen; }   // 会话 10 分钟没动静：员工收工
      if (T.status !== 'running' && n - T.end > 6 * 3600e3) { S.tasks.delete(T.tid); if (T.aid) S.byAid.delete(T.aid); if (T.session && S.crew.get(T.sid) === T) S.crew.delete(T.sid); }
    }
    if (S.render && !S.render.end && n - S.render.start > (S.render.bg ? 15 * 60e3 : STALE)) S.render.end = n;
    if (S.render && S.render.end && n - S.render.end > LOCK_KEEP) S.render = null;
    for (const [k, v] of S.sessions) if (n - v.ts > 2 * 3600e3) S.sessions.delete(k);
    if (S.awaiting && n - S.awaiting.ts > 3 * 3600e3) S.awaiting = null;   // 三小时没回就不再算「等你拍板」
    if (S.doneDay && S.doneDay !== new Date(n).toDateString()) { S.doneDay = new Date(n).toDateString(); S.doneToday = 0; }
  }
  function work(k) {   // 这个员工现在：running 个数 / 当前（或刚交的）任务 / 状态
    const n = now(); let run = 0, cur = null, done = null;
    for (const T of S.tasks.values()) {
      if (T.role !== k) continue;
      if (T.status === 'running') { run++; if (!cur || T.start > cur.start) cur = T; }
      else if ((T.status === 'done' || T.status === 'error') && n - T.end < LOCK_KEEP && (!done || T.end > done.end)) done = T;
    }
    if (k === 'bully' && S.render) {
      const R = S.render, T = { desc: `Render · ${R.s}`, start: R.start, end: R.end, status: R.end ? 'done' : 'running', role: 'bully' };
      if (!R.end) { run++; if (!cur) cur = T; } else if (!done) done = T;
    }
    return { run, cur, done, task: cur || done, err: errOf(k) };
  }
  function errOf(k) { const e = S.errors.get(k); if (!e) return null; const age = now() - e.ts; return age < (e.major ? 20e3 : 8e3) ? { ...e, age } : null; }
  const running = () => { let n = 0; for (const T of S.tasks.values()) if (T.status === 'running') n++; return n + (S.render && !S.render.end ? 1 : 0); };
  const dodoBusy = () => { if (S.stock?.running && now() - S.stock.start < 25 * 60e3) return true; if (S.gene?.running && now() - S.gene.start < 10 * 60e3) return true; for (const [sid, v] of S.sessions) if (v.busy && now() - v.ts < 30 * 60e3 && !(S.crew.get(sid)?.status === 'running')) return true; return false; };   // 别的会话由它们的员工在干，不算 Dodo 忙
  const dozing = () => forceDoze || S.everOnline && running() === 0 && !dodoBusy() && now() - S.lastEventAt > S.idleMs;
  const raining = () => now() < S.rainUntil;
  const elapsed = T => { const ms = Math.max(0, (T.end || now()) - T.start), s = Math.floor(ms / 1000); return s >= 3600 ? `${Math.floor(s / 3600)}h${String(Math.floor(s / 60) % 60).padStart(2, '0')}` : `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };

  const suppressPrompt = () => { S.suppressUntil = now() + 25e3; };
  return { S, start() { poll(); pollUsage(); pollAI(); }, apply, suppressPrompt, tidy, work, running, dodoBusy, dozing, raining, elapsed, now };
}
