// aisetup.js — 「接入你的 AI」面板：命令栏背后用哪个 AI（Claude Code / 各家 API Key / 本机 Ollama）。
// 后端 live/aichat.py：GET /cmd/ai 看状态、POST /cmd/ai 保存、POST /cmd/ai/test 试一句。key 只存在本机 ~/.ai-office/config.json（0600），页面拿不回来。
// 没接入时打开办公室就自动弹出来；接好以后命令栏就像平常用 AI 一样，直接打字发消息。
export function initAiSetup({ api, toast }) {
  const css = document.createElement('style');
  css.textContent = `
#aiset{position:fixed;inset:0;z-index:30;display:none;align-items:center;justify-content:center;background:rgba(3,6,16,.55);backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px)}
#aiset.on{display:flex}
#aiset .box{width:min(620px,calc(100vw - 32px));max-height:calc(100vh - 40px);overflow:auto;background:var(--c-bg2);color:var(--c-text);border:1px solid var(--c-line);border-radius:18px;box-shadow:var(--c-shadow);padding:20px 22px 18px;font:14px/1.5 "Avenir Next","PingFang SC",sans-serif}
#aiset h2{margin:0 0 2px;font:800 22px/1.2 Fredoka,"PingFang SC",sans-serif}
#aiset .sub{color:var(--c-dim);font-size:13px;margin:0 0 14px}
#aiset .grid{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:14px}
#aiset .pv{border:1px solid var(--c-line);border-radius:12px;padding:9px 8px;cursor:pointer;text-align:center;background:transparent;color:var(--c-text);font:600 13px "Avenir Next","PingFang SC",sans-serif;line-height:1.25}
#aiset .pv small{display:block;font:500 10.5px Menlo,"PingFang SC",monospace;color:var(--c-dim);margin-top:3px}
#aiset .pv:hover{border-color:var(--c-cyan)}
#aiset .pv.on{border-color:var(--c-cyan);box-shadow:0 0 0 1px var(--c-cyan),0 0 18px rgba(122,240,255,.25);background:rgba(122,240,255,.08)}
#aiset .pv .ok{color:var(--c-green)}#aiset .pv .no{color:var(--c-red)}
#aiset label{display:block;font:700 11px Menlo,monospace;letter-spacing:.06em;color:var(--c-cyan);margin:10px 0 4px}
#aiset input{width:100%;box-sizing:border-box;background:rgba(0,0,0,.25);border:1px solid var(--c-line);border-radius:10px;color:var(--c-text);padding:9px 11px;font:13.5px Menlo,"PingFang SC",monospace;outline:none}
body.day #aiset input{background:rgba(255,255,255,.7)}
#aiset input:focus{border-color:var(--c-cyan)}
#aiset .note{font-size:12.5px;color:var(--c-dim);margin:8px 0 0}
#aiset .note b{color:var(--c-text)}
#aiset code{font:12.5px Menlo,monospace;background:rgba(122,240,255,.1);padding:1px 5px;border-radius:4px}
#aiset .res{min-height:20px;margin:12px 0 0;font:600 12.5px Menlo,"PingFang SC",monospace}
#aiset .res.ok{color:var(--c-green)}#aiset .res.bad{color:var(--c-red)}
#aiset .acts{display:flex;gap:8px;justify-content:flex-end;margin-top:14px}
#aiset .acts button{font:700 13px "Avenir Next","PingFang SC",sans-serif;border-radius:999px;padding:8px 16px;cursor:pointer;border:1px solid var(--c-line);background:transparent;color:var(--c-text)}
#aiset .acts button.go{background:var(--c-cyan);color:#06121c;border-color:var(--c-cyan)}
#aiset .acts button:disabled{opacity:.45;cursor:default}
#b-ai.need{border-color:var(--c-gold)!important;color:var(--c-gold)!important;animation:pulse 1.2s ease-in-out infinite}`;
  document.head.append(css);
  const root = document.createElement('div'); root.id = 'aiset'; document.body.append(root);
  const bAi = document.getElementById('b-ai');
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const A = window.OFFICE_AI = { configured: true, status: null, open, refresh };
  let pick = '';

  async function refresh() {
    try { const r = await api('/cmd/ai'); if (!r.ok) return null; A.status = await r.json(); } catch { return null; }
    A.configured = !!A.status.configured;
    const P = A.status.presets?.[A.status.provider];
    if (bAi) { bAi.textContent = A.configured ? `AI · ${P ? P.name.replace(/（.*）/, '') : A.status.provider}` : '接入 AI'; bAi.classList.toggle('need', !A.configured); }
    return A.status;
  }
  function ccLine(cc) { return !cc?.installed ? '<span class="no">没装</span>' : cc.logged_in ? '<span class="ok">已登录 ✓</span>' : '<span class="no">没登录</span>'; }
  function render() {
    const s = A.status || {}, P = s.presets || {}, cur = P[pick] || {}, same = pick === s.provider;
    const tiles = Object.entries(P).map(([k, p]) => `<button type="button" class="pv ${k === pick ? 'on' : ''}" data-k="${k}">${esc(p.name)}<small>${k === 'claude-code' ? ccLine(s.claude_code) : p.nokey ? '不要 key' : p.env_set ? '环境变量有 key ✓' : 'API Key'}</small></button>`).join('');
    let form = '';
    if (pick === 'claude-code') {
      const cc = s.claude_code || {};
      form = `<p class="note">用本机的 Claude Code 命令行：能读写文件、跑命令、派子助手，办公室里的人会真的动起来（最强，但花的是你 Claude 账号的额度）。</p>
        ${!cc.installed ? '<p class="note">先装 Claude Code：<code>npm install -g @anthropic-ai/claude-code</code></p>' : ''}
        ${cc.installed && !cc.logged_in ? '<p class="note">还没登录：打开终端运行 <code>claude</code>，输入 <code>/login</code> 登录一次，再回来点「保存并测试」。</p>' : ''}`;
    } else if (pick) {
      const keyPh = same && s.has_key ? '已保存（不改就留空）' : cur.env_set ? `留空 = 用环境变量 ${cur.env}` : cur.nokey ? '本机模型不要 key' : '粘贴你的 API Key';
      form = `<label>MODEL · 模型</label><input id="ai-model" value="${esc(same ? s.model : cur.model || '')}" placeholder="${esc(cur.model || '填模型名，例如 gpt-… / qwen-…')}">
        ${pick === 'custom' || pick === 'ollama' ? `<label>BASE URL</label><input id="ai-base" value="${esc(same && s.base_url ? s.base_url : cur.base || '')}" placeholder="https://…/v1（OpenAI 兼容接口）">` : ''}
        ${cur.nokey && pick !== 'custom' ? '' : `<label>API KEY</label><input id="ai-key" type="password" autocomplete="off" placeholder="${esc(keyPh)}">`}
        <p class="note">Key 只存在你这台电脑的 <code>~/.ai-office/config.json</code>（只有你能读），不会发给任何别的地方，页面上也读不回来。${pick === 'ollama' ? ' 先装 <b>Ollama</b> 并 <code>ollama pull 模型名</code>。' : ''}</p>`;
    }
    root.innerHTML = `<div class="box" role="dialog" aria-label="接入你的 AI"><h2>接入你的 AI</h2><p class="sub">选一个、填好，下面的输入框就能像平常用 AI 一样直接发消息。之后随时点命令栏上的「AI」按钮换。</p>
      <div class="grid">${tiles}</div>${form}<div class="res" id="ai-res"></div>
      <div class="acts"><button type="button" class="x">${A.configured ? '关闭' : '以后再说'}</button><button type="button" class="go" ${pick ? '' : 'disabled'}>保存并测试</button></div></div>`;
    root.querySelectorAll('.pv').forEach(b => b.addEventListener('click', () => { pick = b.dataset.k; render(); root.querySelector('#ai-key,#ai-model')?.focus(); }));
    root.querySelector('.x').addEventListener('click', close);
    root.querySelector('.go').addEventListener('click', save);
    root.querySelectorAll('input').forEach(i => i.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') save(); if (e.key === 'Escape') close(); }));
  }
  async function save() {
    const res = root.querySelector('#ai-res'), go = root.querySelector('.go'), v = id => root.querySelector(id)?.value.trim() || '';
    go.disabled = true; res.className = 'res'; res.textContent = '保存中…';
    let r; try { r = await api('/cmd/ai', { provider: pick, model: v('#ai-model'), base_url: v('#ai-base'), api_key: v('#ai-key') }); } catch { res.className = 'res bad'; res.textContent = '连不上办公室服务器'; go.disabled = false; return; }
    if (!r.ok) { const j = await r.json().catch(() => ({})); res.className = 'res bad'; res.textContent = r.status === 403 ? '令牌无效：刷新页面再试' : '没存上：' + (j.error || r.status); go.disabled = false; return; }
    res.textContent = '已保存，正在发一句 ping 试试…';
    let t = {}; try { t = await (await api('/cmd/ai/test', {})).json(); } catch { }
    await refresh();
    if (t.ok) { res.className = 'res ok'; res.textContent = `✓ 通了${t.model ? ' · ' + t.model : ''}${t.ms ? ' · ' + (t.ms / 1000).toFixed(1) + ' 秒' : ''}${t.reply ? ' · 回复：' + t.reply : ''}`; setTimeout(() => { close(); toast('接好了——直接在下面打字跟 Dodo 聊'); document.getElementById('inp')?.focus(); }, 1100); }
    else { res.className = 'res bad'; res.textContent = '✗ ' + (t.err || '没通'); }
    go.disabled = false;
  }
  function open() { pick = A.status?.provider || (A.status?.claude_code?.logged_in ? 'claude-code' : Object.entries(A.status?.presets || {}).find(([, p]) => p.env_set)?.[0] || ''); render(); root.classList.add('on'); }
  function close() { root.classList.remove('on'); }
  root.addEventListener('click', e => { if (e.target === root) close(); });
  root.addEventListener('keydown', e => e.stopPropagation());
  bAi?.addEventListener('click', async e => { e.stopPropagation(); await refresh(); open(); });
  refresh().then(s => { if (s && !s.configured) open(); });
  return A;
}
