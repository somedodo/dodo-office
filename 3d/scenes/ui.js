// scenes/ui.js — 屏幕角落的场景切换器（图标 + 英文名，点一下就切）+ 护照（集印章）+ 环境声开关。
// 只在 live 模式出现；记忆用 localStorage（读写都包 try/catch：隐私窗口 / 禁存储时照常能用，只是不记）。
const store = {
  get(k, d = null) { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { } },
};
export const sceneStore = store;

const CSS = `
#scn{position:fixed;left:14px;top:12px;z-index:7;display:flex;align-items:center;gap:6px;font:600 12px/1 "Avenir Next","PingFang SC",sans-serif;color:var(--c-text);user-select:none}
#scn .chip{display:flex;align-items:center;gap:6px;height:30px;padding:0 11px 0 9px;border-radius:999px;border:1px solid var(--c-line);background:var(--c-bg);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);color:var(--c-dim);cursor:pointer;transition:color .2s,border-color .2s,box-shadow .2s;white-space:nowrap}
#scn .chip:hover{color:var(--c-text);border-color:var(--acc)}
#scn .chip.on{color:var(--c-text);border-color:var(--acc);box-shadow:0 0 0 1px var(--acc) inset,0 0 14px color-mix(in srgb,var(--acc) 40%,transparent)}
#scn .chip.busy svg{animation:scnspin .9s linear infinite}
@keyframes scnspin{to{transform:rotate(360deg)}}
#scn .chip svg{flex:none;color:var(--acc)}
#scn .k{font:600 10.5px Menlo,monospace;color:var(--c-dim);margin-left:4px;padding:3px 6px;border:1px solid var(--c-line);border-radius:6px;background:var(--c-bg)}
#scn .ib{width:30px;padding:0;justify-content:center}
#scn .ib b{position:absolute;margin:-18px 0 0 18px;font:700 9.5px Menlo,monospace;background:var(--c-gold);color:#1b1422;border-radius:999px;padding:1px 4px}
#pass{position:fixed;left:14px;top:50px;z-index:7;width:330px;padding:14px 16px 16px;border-radius:14px;background:linear-gradient(160deg,#1d2a52,#13203e);color:#f2e6c4;box-shadow:0 0 0 2px #c8a860 inset,0 18px 50px rgba(0,0,0,.5);font:600 12px "Avenir Next",sans-serif;display:none}
#pass.on{display:block;animation:passin .35s cubic-bezier(.2,1.2,.4,1)}
@keyframes passin{from{transform:translateY(-8px) scale(.96);opacity:0}}
#pass h4{margin:0 0 2px;font:800 15px/1.2 "Avenir Next Condensed","Avenir Next",sans-serif;letter-spacing:.12em;color:#e8c878}
#pass .sub{font:600 10.5px Menlo,monospace;color:#a8b0c8;margin-bottom:10px}
#pass .page{background:#f6eedc;border-radius:8px;padding:10px;display:grid;grid-template-columns:repeat(3,1fr);gap:6px}
#pass .slot{aspect-ratio:1;border:1.5px dashed rgba(60,50,40,.25);border-radius:50%;display:flex;align-items:center;justify-content:center;font:700 9px Menlo,monospace;color:rgba(60,50,40,.35);text-align:center;position:relative}
#pass .slot.got{border:0}
#pass .slot img{width:112%;height:112%;position:absolute}
#pass .slot.new img{animation:thunk .5s cubic-bezier(.3,1.6,.5,1)}
@keyframes thunk{0%{transform:scale(2.2);opacity:0}60%{transform:scale(.92);opacity:1}100%{transform:scale(1)}}
#pass .done{margin-top:10px;font:italic 600 13px/1.4 Georgia,serif;color:#e8c878;text-align:center}
#stamptoast{position:fixed;left:14px;top:52px;z-index:8;pointer-events:none;display:flex;align-items:center;gap:10px;opacity:0;transform-origin:30px 30px;background:var(--c-bg);border:1px solid var(--c-line);border-radius:14px;padding:8px 14px 8px 8px;max-width:520px}
#stamptoast.on{animation:stoast 3.2s ease both}
#stamptoast img{width:64px;height:64px;flex:none}
#stamptoast .t{font:700 11.5px Menlo,monospace;letter-spacing:.12em;color:var(--c-text)}
#stamptoast .line{font:italic 600 15px/1.35 Georgia,serif;color:var(--c-gold);margin-top:4px}
@keyframes stoast{0%{opacity:0;transform:scale(1.25)}10%{opacity:1;transform:scale(.97)}16%{transform:scale(1)}82%{opacity:1}100%{opacity:0}}
#stamptoast.long{animation-duration:7s}
#stamptoast.long{animation-duration:6s}
`;

const NUM = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
// 集齐时那句话
export const COMPLETE_LINE = n => `Passport full — ${NUM[n] || n} skies, one crew. Wherever the office goes, the work comes home.`;

export function initSceneUI({ ids, mods, current, onPick, onSound, stampURL }) {
  const st = document.createElement('style'); st.textContent = CSS; document.head.append(st);
  const bar = document.createElement('div'); bar.id = 'scn'; document.body.append(bar);
  const chips = {};
  for (const id of ids) {
    const m = mods[id]; if (!m) continue;
    const b = document.createElement('div'); b.className = 'chip'; b.style.setProperty('--acc', m.accent || '#7af0ff'); b.title = `${m.name} · press S to cycle`;
    b.innerHTML = `${m.icon || ''}<span>${m.name}</span>`; b.addEventListener('click', () => onPick(id)); bar.append(b); chips[id] = b;
  }
  const kh = document.createElement('span'); kh.className = 'k'; kh.textContent = 'S'; kh.title = 'Press S to cycle scenes'; bar.append(kh);
  const pb = document.createElement('div'); pb.className = 'chip ib'; pb.title = 'Passport'; pb.style.setProperty('--acc', '#e8c878');
  pb.innerHTML = `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="3" width="14" height="18" rx="2"/><circle cx="12" cy="10.5" r="3.2"/><path d="M8.5 17h7"/></svg><b></b>`;
  bar.append(pb);
  const sb = document.createElement('div'); sb.className = 'chip ib'; sb.style.setProperty('--acc', '#9fd8ff'); bar.append(sb);
  const panel = document.createElement('div'); panel.id = 'pass'; document.body.append(panel);
  const toast = document.createElement('div'); toast.id = 'stamptoast'; document.body.append(toast);
  pb.addEventListener('click', () => { panel.classList.toggle('on'); if (panel.classList.contains('on')) drawPanel(); });

  // —— 护照 ——
  let PS = {}; try { PS = JSON.parse(store.get('officePassport', '{}')) || {}; } catch { PS = {}; }
  const savePS = () => store.set('officePassport', JSON.stringify(PS));
  const have = () => ids.filter(id => mods[id] && PS[id]);
  function drawPanel(fresh) {
    const n = ids.filter(id => mods[id]).length, got = have().length;
    panel.innerHTML = `<h4>OFFICE PASSPORT</h4><div class="sub">HOLDER: DODO · CHIEF DISPATCHER · ${got}/${n} STAMPS</div><div class="page">${ids.filter(id => mods[id]).map(id => PS[id] ? `<div class="slot got ${fresh === id ? 'new' : ''}"><img src="${stampURL(id)}" alt="${mods[id].name}"></div>` : `<div class="slot">${mods[id].name.toUpperCase()}</div>`).join('')}</div>${got >= n ? `<div class="done">“${COMPLETE_LINE(n)}”</div>` : ''}`;
    pb.querySelector('b').textContent = `${got}/${n}`;
  }
  // 盖章：第一次到这个场景才盖（返回 'new' / 'complete' / null）
  function stamp(id) {
    if (!mods[id]) return null;
    const isNew = !PS[id]; if (!isNew) { drawPanel(); return null; }
    PS[id] = Date.now(); savePS();
    const n = ids.filter(i => mods[i]).length, all = have().length >= n && !PS._complete;
    if (all) { PS._complete = Date.now(); savePS(); }
    toast.innerHTML = `<img src="${stampURL(id)}"><div><div class="t">PASSPORT · ${mods[id].name.toUpperCase()} STAMPED</div>${all ? `<div class="line">“${COMPLETE_LINE(n)}”</div>` : ''}</div>`;
    toast.className = ''; void toast.offsetWidth; toast.className = 'on' + (all ? ' long' : '');
    drawPanel(id);
    return all ? 'complete' : 'new';
  }
  // —— 环境声开关（默认静音）——
  let sound = store.get('officeSound', 'off') === 'on';
  const drawSound = () => { sb.title = sound ? 'Ambience on · click to mute' : 'Ambience muted · click to play'; sb.innerHTML = sound ? `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/></svg>` : `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/></svg>`; sb.classList.toggle('on', sound); };
  sb.addEventListener('click', () => { sound = !sound; store.set('officeSound', sound ? 'on' : 'off'); drawSound(); onSound(sound); });
  drawSound(); drawPanel();
  function setCurrent(id, busy) { for (const k in chips) { chips[k].classList.toggle('on', k === id); chips[k].classList.toggle('busy', k === busy); } }
  setCurrent(current);
  // 团队包：切换器里只显示当前团队能用的场景（护照照旧集全部场景的章）
  function setIds(list) { for (const k in chips) chips[k].style.display = list.includes(k) ? '' : 'none'; kh.style.display = list.length > 1 ? '' : 'none'; }
  return { setCurrent, setIds, stamp, get sound() { return sound; }, passport: () => ({ ...PS }), bar };
}

// —— 环境声：一个 AudioContext，场景给 ambience(ac, out) 钩子，返回 { stop() } ——
// 2026-10-25：声音打开时，场景没有环境声（neon / day）也建好 AudioContext —— 按键音（keysound.js）用同一个 ac（AMB.ac），跟着同一个开关
export function makeAmbience() {
  let ac = null, master = null, cur = null;
  addEventListener('pointerdown', () => { if (ac && ac.state === 'suspended') ac.resume().catch(() => { }); });   // 记住了「开」但浏览器要先点一下才肯出声
  return {
    get ac() { return ac; },
    async play(mod) {
      this.stop();
      if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)(); master = ac.createGain(); master.gain.value = 0; master.connect(ac.destination); }
      if (ac.state === 'suspended') try { await ac.resume(); } catch { }
      if (!mod?.ambience) return;
      const out = ac.createGain(); out.gain.value = 0; out.connect(master);
      const h = mod.ambience(ac, out) || {}; cur = { out, h };
      const now = ac.currentTime; master.gain.cancelScheduledValues(now); master.gain.setTargetAtTime(1, now, .2); out.gain.setTargetAtTime(1, now, .6);
    },
    stop() {
      if (!cur || !ac) return; const { out, h } = cur; cur = null; const now = ac.currentTime;
      out.gain.cancelScheduledValues(now); out.gain.setTargetAtTime(0, now, .25);
      setTimeout(() => { try { h.stop?.(); } catch { } out.disconnect(); }, 1200);
    },
  };
}
