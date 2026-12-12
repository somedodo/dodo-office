// teams/space-desk.js — 太空团队（Dodo Orbital）的「任务控制台」前端：命令栏专属命令 → live/spacedesk.py → 过程演出 → 结果卡片。
//   · route(text)：/iss /launch /neo [名字] /sun（也认 空间站 / 发射 / 小行星 / 太空天气）交给服务器 /cmd/space（只查公开接口，不经过 Opus、不花钱）。
//   · spaceApply(e, …)：live.js 收到 space_* 事件时调这里（space_start / space_stage / space_line / space_done）—— 和游戏工作室 game_* 同一套演法：
//       该谁谁跑回工位敲键盘、上一棒掷纸飞机给下一棒、屏幕滚真实读到的数据；最后一棒掷纸飞机朝镜头 → 卡片。
//   · 卡片 kind 'space'：通过 cards.js 的 CARD_KINDS 插进去，样式是任务控制中心的深蓝控制台。
import { CARD_KINDS } from '../cards.js';

export const SPACES = { run: null, res: {}, ver: 0 };
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const short = (s, n = 34) => { s = String(s || '').trim(); return [...s].length > n ? [...s].slice(0, n - 1).join('') + '…' : s; };
const hhmm = ms => { const d = new Date(ms); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const KIND_CN = { iss: '空间站在哪', launch: '近期发射', neo: '近地小行星', sun: '太空天气' };
if (window.OFFICE_I18N) for (const k in KIND_CN) KIND_CN[k] = window.OFFICE_I18N.t(KIND_CN[k]);   // 英文界面（i18n.js）：任务名会先截短再上屏，所以在源头译
const ACC = '#4fb4ff';   // = 太空团队主色

async function getJSON(u) { try { const r = await fetch(u, { cache: 'no-store' }); return r.ok ? await r.json() : null; } catch { return null; } }
async function fetchResult(sid) { const r = await getJSON(`/space/result?sid=${encodeURIComponent(sid)}`); if (r && r.kind) { SPACES.res[r.kind] = r; SPACES.ver++; } return r; }
export async function refreshSpace() { const s = await getJSON('/space/state'); if (s?.last) { for (const k in s.last) if (s.last[k]) SPACES.res[k] = s.last[k]; SPACES.ver++; } return s; }

// ---------------------------------------------------------------- live.js 的 space_* 事件
// api = { S, line, say, onAction, now, NAME }
export function spaceApply(e, ts, animate, api) {
  const { S, line, say, onAction, NAME } = api, k = e.k, nm = w => NAME[w] || w;
  if (k === 'space_start') {
    S.space = SPACES.run = { sid: e.sid, kind: e.kind, arg: e.arg || '', text: e.text || `/${e.kind}`, by: e.by || 'camera', start: ts, stage: -1, stages: e.stages || [], running: true, end: 0, ok: null, last: '', lines: [] };
    say(ts, `${e.by === 'dodo' ? 'Dodo' : 'Boss'} → mission control: ${SPACES.run.text}`, ACC); line('dodo', { kind: 'dispatch', to: 'Mission Control', s: SPACES.run.text }, animate);
    if (animate && window.OFFICE_SCENE && window.OFFICE_SCENE.team !== 'space') window.OFFICE_SCENE.goTeam?.('space');   // 有人在跑太空命令：办公室自动换到太空团队
    if (animate && e.by === 'dodo') onAction({ type: 'poke', kind: 'dispatch', who: 'dodo', text: `Dodo → mission control: ${SPACES.run.text}`, note: SPACES.run.text, prio: 1 });
    SPACES.ver++;
  } else if (k === 'space_stage') {
    let R = SPACES.run; if (!R || R.sid !== e.sid) R = S.space = SPACES.run = { sid: e.sid, kind: e.kind, arg: e.arg || '', text: `/${e.kind}`, start: ts, stage: -1, stages: [], running: true, end: 0, lines: [] };
    const prev = R.stage >= 0 ? (R.stages[R.stage]?.who || [])[0] : null;
    for (const T of S.tasks.values()) if (T.space === e.sid && T.status === 'running') { T.status = 'done'; T.end = ts; }
    R.stage = e.i; R.stages[e.i] = R.stages[e.i] || { key: e.key, label: e.label, cn: e.cn, who: e.who };
    for (const w of e.who || []) {
      const T = { tid: `${e.sid}:${e.i}:${w}`, role: w, desc: `${KIND_CN[R.kind] || R.kind}${R.arg ? ' ' + R.arg : ''} · ${e.cn}`, start: ts, end: 0, status: 'running', aid: null, sid: '', by: prev || 'dodo', model: 'public data · read-only', space: e.sid, last: e.msg || '' };
      S.tasks.set(T.tid, T); S.latest = T; line(w, { kind: 'task', s: `${e.label} · ${e.cn}` }, animate);
      if (animate && w !== prev) { onAction({ type: 'mail', from: prev || 'dodo', to: w, subj: `${R.text} · ${e.label}`, gold: false }); onAction({ type: 'poke', kind: 'dispatch', who: w, text: `${nm(w)}: ${e.cn}`, note: e.cn, prio: 1 }); }
    }
    say(ts, `${(e.who || []).map(nm).join(' + ')} ▶ ${e.cn}`, ACC); SPACES.ver++;
  } else if (k === 'space_line') {
    const kind = e.kind === 'tool' ? 'aitool' : e.kind === 'error' ? 'error' : e.kind === 'think' ? 'think' : e.kind === 'task' ? 'task' : 'out';
    line(e.who, { kind, s: e.s }, animate);
    const R = SPACES.run; if (R && R.sid === e.sid) { R.last = e.s; R.lines.push({ who: e.who, s: e.s }); if (R.lines.length > 16) R.lines.shift(); const T = S.tasks.get(`${e.sid}:${R.stage}:${e.who}`); if (T) T.last = e.s; SPACES.ver++; }
  } else if (k === 'space_done') {
    for (const T of S.tasks.values()) if (T.space === e.sid && T.status === 'running') { T.status = e.ok ? 'done' : 'error'; T.end = ts; }
    let R = SPACES.run; if (!R || R.sid !== e.sid) R = SPACES.run = { sid: e.sid, kind: e.kind, arg: e.arg || '', text: `/${e.kind}`, start: ts - (e.ms || 0), stage: -1, stages: [], lines: [] };
    const from = (R.stages[R.stages.length - 1]?.who || ['dodo'])[0];
    Object.assign(R, { running: false, end: ts, ok: !!e.ok, done: e });
    if (e.ok) {
      const day = new Date(ts).toDateString(); if (day === new Date(api.now()).toDateString()) { if (S.doneDay !== day) { S.doneDay = day; S.doneToday = 0; } S.doneToday++; }
      say(ts, `${nm(from)} ✓ ${e.title || ''} · ${e.label || ''}`, '#3cff8a'); line('dodo', { kind: 'done', s: `mission control delivered · ${e.title || ''}` }, animate);
      fetchResult(e.sid);
      if (animate || api.now() - ts < 3 * 3600e3) onAction({ type: 'card', silent: !animate, card: { id: `sp:${e.sid}`, kind: 'space', from, fromName: nm(from), by: 'dodo', sid: e.sid, title: e.kind, label: e.label || '', desc: e.title || KIND_CN[e.kind] || 'mission control', s: e.one || '', ms: e.ms, model: 'public data · read-only', ts, test: !!e.test } });
    } else {
      S.errors.set('dodo', { ts, s: `${R.text}: ${short(e.err, 30)}`, major: false });
      say(ts, `✗ mission control · ${R.text} · ${short(e.err, 30)}`, '#ff6a7a'); line(from, { kind: 'error', s: e.err || 'failed' }, animate);
    }
    SPACES.ver++;
  }
}

// ---------------------------------------------------------------- 命令栏
const CMD = /^\/?\s*(iss|station|空间站|launch|launches|发射|neo|asteroids?|小行星|sun|weather|space-?weather|太空天气)(?=\s|$)\s*(.*)$/i;   // 中文后面 \b 不成立，用 (?=\s|$)
export function route(text) {
  const t = String(text || '').trim();
  if (!t.startsWith('/') && !/^(空间站|发射|小行星|太空天气)/.test(t)) return null;   // 不带斜杠的英文单词（比如一句话里的 sun）不当命令
  const m = t.match(CMD); if (!m) return null;
  return { kind: 'team', team: 'space', cmd: m[1].toLowerCase(), arg: m[2].trim(), text: t };
}
// H = { api, toast, el, esc, msgs, scrollEnd, S }（chat.js 的小工具）
export async function run(R, raw, H) {
  if (!H.S.auth) { H.toast('没有令牌：请用 dodo 重新打开办公室'); return 'noauth'; }
  let r; try { r = await H.api('/cmd/space', { text: raw }); } catch { H.toast('连不上办公室服务器'); return 'offline'; }
  if (r.status === 409) { H.toast('任务控制台正在跑另一条命令，等它做完'); return 'busy'; }
  if (r.status === 403) { H.S.auth = false; H.toast('令牌无效——请重新运行 dodo'); return 'noauth'; }
  if (!r.ok) { H.toast('没认出命令（/iss · /launch · /neo [名字] · /sun）：' + r.status); return 'err'; }
  const j = await r.json();
  window.OFFICE?.sent(raw, { quiet: false });
  H.toast(`🛰 ${raw} 交给 Dodo Orbital · 只查公开数据 · 约 15 秒`); H.msgs.querySelector('.empty')?.remove();
  const qd = H.el('q'); qd.textContent = raw; H.msgs.append(qd);
  const a = H.el('a stk'); a.innerHTML = `<div class="note">🛰 交给任务控制中心：<b>${H.esc(KIND_CN[j.cmd] || j.cmd)}${j.arg ? ' · ' + H.esc(j.arg) : ''}</b> · 只查公开数据（NASA/JPL · NOAA · The Space Devs · wheretheiss.at，不花钱）</div>`; H.msgs.append(a); H.scrollEnd(true);
  let seen = -2; const iv = setInterval(() => {
    const R2 = SPACES.run; if (!R2 || R2.sid !== j.sid) return;
    if (R2.stage !== seen && R2.stage >= 0) { seen = R2.stage; const x = R2.stages[R2.stage] || {}; a.append(H.el('tool', H.esc(`▶ ${(x.who || []).map(w => window.OFFICE?.names?.[w] || w).join(' + ')} · ${x.cn || ''} · ${x.label || ''}`))); H.scrollEnd(); }
    if (R2.running === false) { clearInterval(iv); const e = R2.done || {};
      if (R2.ok) a.append(H.el('seg', `<p><b>◆ ${H.esc(e.title || '')} · ${H.esc(e.label || '')}</b></p><p>${H.esc(e.one || '')}</p><p class="meta">卡片已弹出（右边卡片堆里也有）· 用时 ${Math.round((e.ms || 0) / 1000)} 秒</p>`));
      else a.append(H.el('meta bad', H.esc('✗ ' + (e.err || '失败'))));
      H.scrollEnd(); }
  }, 600);
  setTimeout(() => clearInterval(iv), 10 * 60e3);
  return 'ok';
}

// ---------------------------------------------------------------- 卡片（任务控制中心的深蓝控制台）
const CSS = `
.card.space{overflow-anchor:none;width:min(820px,calc(100vw - 40px));max-height:min(86vh,860px);background:#07101f;color:#c9dcf2;border-radius:10px;box-shadow:0 0 0 1px #1b2c48,0 0 0 3px rgba(79,216,255,.35),0 0 50px rgba(79,216,255,.22),0 26px 70px rgba(0,0,0,.65);padding:0 0 12px}
.card.space::before{display:none}
.card.space .ctop{background:#0c1a30;margin:0;padding:9px 14px;border-radius:10px 10px 0 0;border-bottom:1px solid #1b2c48}
.card.space .ctop b{color:#eaf6ff;letter-spacing:.06em}.card.space .ctop .sub,.card.space .ctop .tm{color:rgba(201,220,242,.6)}
.card.space .sb{padding:10px 18px 0}
.card.space h3{margin:4px 0 2px;font:800 25px/1.15 "Avenir Next","PingFang SC",sans-serif;color:#fff}.card.space h3 .tag{font:700 13px Menlo,monospace;color:#ff9a3a;margin-left:8px}
.card.space .sub2{font:600 12.5px Menlo,"PingFang SC",monospace;color:rgba(201,220,242,.72);margin:0 0 8px}
.card.space .one{font:14px/1.6 "PingFang SC","Avenir Next",sans-serif;color:#eaf6ff;border-left:3px solid ${ACC};padding:6px 12px;margin:6px 0 10px;background:linear-gradient(90deg,rgba(79,216,255,.12),transparent)}
.card.space .stats{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin:6px 0 10px}
.card.space .stats div{background:#0c1a30;border:1px solid #1b2c48;border-radius:6px;padding:7px 10px}.card.space .stats b{display:block;font:800 22px/1.1 "Avenir Next Condensed",Menlo,sans-serif;color:${ACC}}.card.space .stats span{font:600 10.5px Menlo,"PingFang SC",monospace;color:rgba(201,220,242,.6);letter-spacing:.04em}
.card.space svg.map{width:100%;height:auto;display:block;border:1px solid #1b2c48;border-radius:6px;background:#050b16;margin:4px 0 10px}
.card.space table{width:100%;border-collapse:collapse;font:12.5px/1.45 Menlo,"PingFang SC",monospace;margin:4px 0 10px}
.card.space th{text-align:left;font-weight:700;color:${ACC};font-size:10.5px;letter-spacing:.06em;padding:4px 6px;border-bottom:1px solid #1b2c48}
.card.space td{padding:5px 6px;border-bottom:1px solid rgba(27,44,72,.6);vertical-align:top}.card.space td.n{text-align:right;white-space:nowrap}
.card.space .st{display:inline-block;padding:1px 6px;border-radius:4px;font-weight:700;font-size:11px;background:#1b2c48;color:#c9dcf2}.card.space .st.Go{background:#1f6a3a;color:#c8ffd8}.card.space .st.TBD,.card.space .st.TBC{background:#5a4a14;color:#ffe9a0}.card.space .st.Hold{background:#6a1f2a;color:#ffd0d6}
.card.space .bar{height:8px;border-radius:2px;background:linear-gradient(90deg,#1e6f9a,${ACC});min-width:2px}
.card.space .kp{display:flex;align-items:flex-end;gap:6px;height:120px;padding:8px 10px 0;background:#050b16;border:1px solid #1b2c48;border-radius:6px;margin:4px 0 4px}
.card.space .kp div{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;height:100%;font:10px Menlo,monospace;color:rgba(201,220,242,.6)}.card.space .kp i{display:block;width:100%;border-radius:3px 3px 0 0}
.card.space .crew{display:flex;flex-wrap:wrap;gap:5px;margin:4px 0 10px}.card.space .crew span{font:600 12px "Avenir Next","PingFang SC",sans-serif;padding:4px 9px;border-radius:999px;background:#0c1a30;border:1px solid #1b2c48}.card.space .crew span em{font-style:normal;color:#ff9a3a;font:700 10px Menlo,monospace;margin-left:5px}
.card.space .meta{font:11.5px Menlo,"PingFang SC",monospace;color:rgba(201,220,242,.55);margin:6px 0}
.card.space .ro{margin:8px 0 4px;padding:6px 10px;border-radius:6px;background:rgba(79,216,255,.08);border:1px solid rgba(79,216,255,.35);color:#cfeeff;font:700 12px "PingFang SC",Menlo,sans-serif;text-align:center}
.card.space .acts{padding:0 18px}.card.space .acts button{background:#0c1a30;color:#c9dcf2;border-color:#1b2c48}.card.space .acts button.primary{background:#1e6f9a;color:#fff;border-color:#1e6f9a}
.card.space .sk{min-height:120px}.card.space .err{color:#ff8a7a}
#cstack .ci.space .k{color:${ACC}}
`;
const PNAME = { iss: 'ISS TRACKER · 空间站', launch: 'LAUNCH MANIFEST · 发射日程', neo: 'NEAR-EARTH OBJECTS · 近地小行星', sun: 'SPACE WEATHER · 太空天气' };
const num = (x, d = 0) => x == null || isNaN(x) ? '—' : Number(x).toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: d });
const dur = s => { if (s == null) return '—'; const neg = s < 0; s = Math.abs(s); const d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60); return (neg ? 'T+' : 'T−') + (d ? `${d}d ${String(h).padStart(2, '0')}h` : h ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m`); };
// 地面轨迹小地图：等距圆柱投影（经度 → x、纬度 → y），经纬网 + 赤道 + 回归线；跨日期变更线时断开
function trackMap(now, tr) {
  const W = 720, H = 300, X = lon => (lon + 180) / 360 * W, Y = lat => (90 - lat) / 180 * H;
  let g = ''; for (let lon = -150; lon <= 150; lon += 30) g += `<line x1="${X(lon)}" y1="0" x2="${X(lon)}" y2="${H}" stroke="#12213a"/>`;
  for (let lat = -60; lat <= 60; lat += 30) g += `<line x1="0" y1="${Y(lat)}" x2="${W}" y2="${Y(lat)}" stroke="${lat ? '#12213a' : '#24406a'}"/>`;
  for (const lat of [23.44, -23.44]) g += `<line x1="0" y1="${Y(lat)}" x2="${W}" y2="${Y(lat)}" stroke="#1b2c48" stroke-dasharray="4 6"/>`;
  const pts = [{ lat: now.lat, lon: now.lon, vis: now.vis }, ...(tr || [])]; let path = '', prev = null;
  for (const p of pts) { const x = X(p.lon), y = Y(p.lat); path += (!prev || Math.abs(p.lon - prev.lon) > 180 ? 'M' : 'L') + `${x.toFixed(1)},${y.toFixed(1)} `; prev = p; }
  const dots = (tr || []).map(p => `<circle cx="${X(p.lon)}" cy="${Y(p.lat)}" r="3" fill="${p.vis === 'eclipsed' ? '#3a5a8a' : '#ffd36a'}"/>`).join('');
  const fp = Math.max(6, (now.footprint_km || 4500) / 2 / 40075 * W);
  return `<svg class="map" viewBox="0 0 ${W} ${H}">${g}<path d="${path}" fill="none" stroke="${ACC}" stroke-width="2" stroke-dasharray="6 4" opacity=".85"/>${dots}
    <circle cx="${X(now.lon)}" cy="${Y(now.lat)}" r="${fp.toFixed(1)}" fill="rgba(79,216,255,.08)" stroke="rgba(79,216,255,.35)"/>
    <circle cx="${X(now.lon)}" cy="${Y(now.lat)}" r="6" fill="#ff9a3a" stroke="#fff" stroke-width="2"/><text x="${Math.min(W - 60, X(now.lon) + 10)}" y="${Math.max(14, Y(now.lat) - 10)}" fill="#fff" font-family="Menlo" font-size="12" font-weight="700">ISS</text>
    <text x="8" y="${H - 8}" fill="rgba(201,220,242,.5)" font-family="Menlo" font-size="11">next 90 min · ● sunlit  ● in shadow · equirectangular, no basemap</text></svg>`;
}
function bodyISS(r) {
  const p = r.now || {};
  return `<h3>ISS · ZARYA<span class="tag">NORAD 25544</span></h3><div class="sub2">${esc(r.over)} · ${esc(r.date)}</div>
    <div class="one">${esc(r.one)}</div>
    <div class="stats"><div><b>${num(p.lat, 2)}°</b><span>LATITUDE</span></div><div><b>${num(p.lon, 2)}°</b><span>LONGITUDE</span></div><div><b>${num(p.alt_km, 1)} km</b><span>ALTITUDE</span></div><div><b>${num(p.v_kmh)}</b><span>KM/H · ${esc(p.vis === 'daylight' ? 'SUNLIT' : 'SHADOW')}</span></div></div>
    ${trackMap(p, r.track)}
    <div class="sub2">HUMANS IN ORBIT · ${(r.people || []).length}</div><div class="crew">${(r.people || []).map(a => `<span>${esc(a.name)}<em>${esc(a.agency)} · ${esc(a.craft)}</em></span>`).join('') || '<span>无数据</span>'}</div>
    <div class="meta">所在航天器按机构推断（CNSA → 天宫，其它 → ISS）· 一圈约 ${esc(r.period_min)} 分钟</div>`;
}
function bodyLaunch(r) {
  const nx = r.next || {};
  return `<h3>${esc(nx.name || '—')}<span class="tag">${esc(dur(nx.in_s))}</span></h3><div class="sub2">${esc(nx.lsp)} · ${esc(nx.site || nx.pad)} · ${esc(nx.status_name)}${nx.orbit ? ' · ' + esc(nx.orbit) : ''}</div>
    ${nx.desc ? `<div class="one">${esc(nx.desc)}</div>` : ''}
    <table><tr><th>NET (UTC)</th><th>VEHICLE · MISSION</th><th>SITE</th><th>STATUS</th><th class="n">T−</th></tr>
    ${(r.launches || []).map(x => `<tr><td>${esc((x.net || '').slice(0, 16).replace('T', ' '))}</td><td><b>${esc(x.rocket)}</b><br>${esc(x.mission)}</td><td>${esc(x.site || x.pad)}</td><td><span class="st ${esc(x.status)}">${esc(x.status || '?')}</span></td><td class="n">${esc(dur(x.in_s))}</td></tr>`).join('')}</table>
    <div class="meta">时间精度按发射方公布（${esc(nx.precision || '—')}）· 状态 Go = 已确认、TBD/TBC = 待定</div>`;
}
function bodyNeo(r) {
  if (r.obj) {
    const o = r.obj, d = o.diam_km ? `${num(o.diam_km * 1000)} m` : o.d_m ? `${num(o.d_m[0])}–${num(o.d_m[1])} m` : '—';
    return `<h3>${esc(o.name)}<span class="tag">${o.pha ? 'PHA' : o.neo ? 'NEO' : esc(o.kind)}</span></h3><div class="sub2">${esc(o.class)} · first seen ${esc(o.first_obs)} · ${esc(o.n_obs)} observations</div>
      <div class="one">${esc(r.one)}</div>
      <div class="stats"><div><b>${esc(d)}</b><span>DIAMETER${o.diam_km ? '' : ' (EST.)'}</span></div><div><b>${num(o.a_au, 3)} au</b><span>SEMI-MAJOR AXIS</span></div><div><b>${num(o.per_d)} d</b><span>ORBITAL PERIOD</span></div><div><b>${num(r.moid_ld, 2)} LD</b><span>MOID (EARTH)</span></div></div>
      <table><tr><th>CLOSE APPROACH</th><th class="n">DISTANCE</th><th class="n">KM</th><th class="n">V REL</th></tr>${(o.ca || []).map(c => `<tr><td>${esc(c.date)}</td><td class="n">${num(c.ld, 2)} LD</td><td class="n">${num(c.km)}</td><td class="n">${num(c.v_kms, 1)} km/s</td></tr>`).join('') || '<tr><td colspan="4">近期没有掠过地球的记录</td></tr>'}</table>
      <div class="meta">e ${num(o.e, 3)} · i ${num(o.i_deg, 1)}° · H ${num(o.h, 1)}${o.rot_h ? ` · 自转 ${num(o.rot_h, 1)} h` : ''} · PHA = 观察名单，不是撞击预报</div>`;
  }
  const L = r.list || [], mx = Math.max(1.2, ...L.map(x => x.ld || 0));
  return `<h3>Next 30 days<span class="tag">${esc(r.total)} passes &lt; 19.5 LD</span></h3><div class="sub2">${esc(r.inside_moon)} inside the Moon's orbit · ${esc(r.date)}</div>
    <div class="one">${esc(r.one)}</div>
    <table><tr><th>OBJECT</th><th>CLOSEST (TDB)</th><th style="width:34%">DISTANCE (LD) · ┆ = Moon</th><th class="n">SIZE</th><th class="n">V REL</th></tr>
    ${L.map(x => `<tr><td><b>${esc(x.des)}</b></td><td>${esc(x.date)}</td><td><div style="position:relative"><div class="bar" style="width:${Math.min(100, (x.ld || 0) / mx * 100)}%"></div><div style="position:absolute;left:${1 / mx * 100}%;top:-3px;height:14px;border-left:1px dashed #ffd36a"></div></div>${num(x.ld, 2)} LD · ${num(x.km)} km</td><td class="n">${x.diam_km ? num(x.diam_km * 1000) + ' m' : x.d_m ? `${num(x.d_m[0])}–${num(x.d_m[1])} m` : '—'}</td><td class="n">${num(x.v_kms, 1)} km/s</td></tr>`).join('')}</table>
    <div class="meta">1 LD = 月球距离 384,400 km · 大小按绝对星等 H 估算（反照率 0.05–0.25）· 输入 /neo Apophis 查单颗</div>`;
}
function bodySun(r) {
  const col = k => k >= 7 ? '#ff4a5a' : k >= 5 ? '#ff9a3a' : k >= 4 ? '#ffd36a' : ACC;
  return `<h3>${esc(r.g)} · ${esc(r.g_cn)}<span class="tag">Kp ${esc(r.kp_now)}</span></h3><div class="sub2">NOAA SWPC · ${esc(r.date)}</div>
    <div class="one">${esc(r.one)}</div>
    <div class="kp">${(r.kp || []).map(x => `<div><span>${num(x.kp, 1)}</span><i style="height:${Math.max(3, (x.kp || 0) / 9 * 92)}px;background:${col(x.kp || 0)}"></i><span>${esc((x.t || '').slice(11, 16))}</span></div>`).join('')}</div>
    <div class="meta">过去 24 小时 · 每 3 小时一格 · Kp ≥ 5 = 地磁暴（G1–G5）</div>
    <div class="stats"><div><b>${num(r.wind?.kms)} km/s</b><span>SOLAR WIND</span></div><div><b>${num(r.kp_max, 2)}</b><span>24H MAX Kp</span></div><div><b>${esc(r.aurora?.north?.p)}%</b><span>AURORA N · ${esc(r.aurora?.north?.lat)}°</span></div><div><b>${esc(r.aurora?.south?.p)}%</b><span>AURORA S · ${esc(r.aurora?.south?.lat)}°</span></div></div>`;
}
CARD_KINDS.space = {
  css: CSS, icon: '◆',
  html(c, { who }) {
    return `<div class="ctop"><span class="dot" style="--c:${ACC}"></span><b>◆ ${esc(PNAME[c.title] || 'MISSION CONTROL')}</b><span class="sub">Dodo Orbital · from ${esc(who)}</span><span class="tm">${hhmm(c.ts)}</span><button class="cmin" title="先收进右边卡片堆（Esc）">▸</button></div>
      <div class="sb"><div class="sk"><p>${esc(c.desc || '')} · loading…</p></div>
      <div class="ro">只读公开数据 · 数据原样，查不到就写「无数据」</div></div>
      <div class="acts"><button class="primary got">Got it 👍</button><button class="again" title="再查一次">Refresh</button><button class="json" title="在访达里显示完整结果 JSON">JSON</button></div>`;
  },
  wire(c, node, { finish, H }) {
    node.querySelector('.got').addEventListener('click', () => finish(c, 'done'));
    const load = c._res ? Promise.resolve(c._res) : fetch(`/space/result?sid=${encodeURIComponent(c.sid || '')}`, { cache: 'no-store' }).then(r => r.ok ? r.json() : Promise.reject(r.status));
    load.then(r => { c._res = r; const sk = node.querySelector('.sk'); if (!sk) return;
      sk.innerHTML = (r.kind === 'iss' ? bodyISS(r) : r.kind === 'launch' ? bodyLaunch(r) : r.kind === 'neo' ? bodyNeo(r) : bodySun(r)) + `<div class="meta">数据来源：${esc((r.src || []).join(' · '))} · 用时 ${Math.round((r.ms || 0) / 1000)}s</div>`; node.scrollTop = 0; })
      .catch(e => { const sk = node.querySelector('.sk'); if (sk) sk.innerHTML = `<p class="err">完整结果读不到（${esc(e)}）：${esc(c.desc || '')}</p>`; });
    node.querySelector('.json').addEventListener('click', async () => { const f = c._res?.file; if (!f) return; try { await fetch('/cmd/open', { method: 'POST', headers: { ...H, 'Content-Type': 'application/json' }, body: JSON.stringify({ path: f }) }); } catch { } });
    node.querySelector('.again').addEventListener('click', async () => { const r = c._res; const x = await window.OFFICE_CHAT?.submit?.(`/${r?.kind || c.title}${r?.arg ? ' ' + r.arg : ''}`); if (x !== undefined) finish(c, 'done'); });
  },
};
