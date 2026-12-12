// teams/ui.js — 左上角的团队切换器（比场景切换器高一级：先选「哪家公司」，再选「哪间屋子」）+ 换公司时屏幕中央的公司名片。
// 只在 live 模式出现；记忆用 localStorage（读写都包 try/catch）。
const CSS = `
#team{position:fixed;left:14px;top:10px;z-index:8;display:flex;align-items:center;gap:6px;font:700 12.5px/1 "Avenir Next","PingFang SC",sans-serif;color:var(--c-text);user-select:none}
#team .cap{font:700 9.5px/1 Menlo,monospace;letter-spacing:.16em;color:var(--c-dim);margin-right:6px;flex:none}
#team .tm{display:flex;align-items:center;gap:7px;height:34px;padding:0 13px 0 10px;border-radius:10px;border:1px solid var(--c-line);background:var(--c-bg);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);color:var(--c-dim);cursor:pointer;white-space:nowrap;transition:color .2s,border-color .2s,box-shadow .2s}
#team .tm:hover{color:var(--c-text);border-color:var(--acc)}
#team .tm.on{color:var(--c-text);border-color:var(--acc);box-shadow:0 0 0 1px var(--acc) inset,0 0 16px color-mix(in srgb,var(--acc) 45%,transparent)}
#team .tm.on b{color:var(--acc)}
#team .tm svg{flex:none;color:var(--acc)}
#team .tm small{font:600 10.5px/1 "PingFang SC",sans-serif;color:var(--c-dim)}
#team .tm.soon{opacity:.42;cursor:not-allowed}
#team .tm.soon::after{content:"SOON";font:700 8.5px/1 Menlo,monospace;letter-spacing:.1em;padding:2px 4px;border-radius:4px;border:1px solid var(--c-line);margin-left:2px}
#team .tm.busy svg{animation:tmspin .9s linear infinite}@keyframes tmspin{to{transform:rotate(360deg)}}
#team .k{font:600 10.5px Menlo,monospace;color:var(--c-dim);padding:3px 6px;border:1px solid var(--c-line);border-radius:6px;background:var(--c-bg)}
#scn{top:52px!important}#pass{top:90px!important}#stamptoast{top:92px!important}
#cocard{position:fixed;left:50%;top:44%;z-index:9;transform:translate(-50%,-50%);pointer-events:none;display:none;flex-direction:column;align-items:center;gap:6px;padding:22px 34px 20px;border-radius:18px;
  background:rgba(6,7,10,.82);border:1px solid var(--acc);box-shadow:0 0 0 1px rgba(255,255,255,.04) inset,0 0 60px color-mix(in srgb,var(--acc) 30%,transparent),0 30px 80px rgba(0,0,0,.6);color:#f4ead8;text-align:center;backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px)}
#cocard.on{display:flex;animation:cocard var(--dur,1.15s) cubic-bezier(.2,.9,.3,1) both}
@keyframes cocard{0%{opacity:0;transform:translate(-50%,-50%) scale(.86)}18%{opacity:1;transform:translate(-50%,-50%) scale(1.02)}26%{transform:translate(-50%,-50%) scale(1)}72%{opacity:1}100%{opacity:0;transform:translate(-50%,-50%) scale(1.04)}}
#cocard canvas{width:84px;height:84px}
#cocard .n{font:800 34px/1.05 "Avenir Next Condensed","Avenir Next",sans-serif;letter-spacing:.06em;color:var(--acc)}
#cocard .t{font:600 12.5px/1.3 Menlo,monospace;letter-spacing:.12em;color:rgba(244,234,216,.75);text-transform:uppercase}
#cocard .r{font:600 13px/1.5 "Avenir Next","PingFang SC",sans-serif;color:rgba(244,234,216,.9);max-width:620px}
#cocard .d{font:600 11px/1.3 Menlo,monospace;color:rgba(244,234,216,.55);margin-top:2px}
`;
const store = { get(k, d = null) { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, v); } catch { } } };
export const teamStore = store;

export function initTeamUI({ ids, teams, current, onPick }) {
  const st = document.createElement('style'); st.textContent = CSS; document.head.append(st);
  const bar = document.createElement('div'); bar.id = 'team'; document.body.append(bar);
  bar.innerHTML = '<span class="cap">EDITION</span>';   // 12-10：「团队」改叫「版」（太空版 / 基因版 / 金融版 / 游戏版）
  const chips = {};
  for (const id of ids) {
    const T = teams[id]; if (!T) continue;
    const b = document.createElement('div'); b.className = 'tm' + (T.soon ? ' soon' : ''); b.style.setProperty('--acc', T.accent || '#7af0ff');
    b.title = T.soon ? `${T.name} · ${T.cn} — coming soon` : `${T.name} · ${T.cn} — press D to switch teams`;
    b.innerHTML = `${T.icon || ''}<b>${T.name}</b><small>${T.cn}</small>`;
    if (!T.soon) b.addEventListener('click', () => onPick(id));
    bar.append(b); chips[id] = b;
  }
  const kh = document.createElement('span'); kh.className = 'k'; kh.textContent = 'D'; kh.title = 'Press D to switch teams (Shift+D back)'; bar.append(kh);
  // 公司名片（换团队时演一下）
  const card = document.createElement('div'); card.id = 'cocard'; document.body.append(card);
  function companyCard(T, dur = 1.15) {
    const cv = document.createElement('canvas'); cv.width = cv.height = 168; try { T.logo?.(cv.getContext('2d'), 168); } catch { }
    const names = Object.entries(T.roster || {}).filter(([k]) => k !== 'dodo').map(([, r]) => r.full || (r.tag || '').split(' · ')[0]).filter(Boolean);
    card.style.setProperty('--acc', T.accent || '#7af0ff'); card.style.setProperty('--dur', dur + 's');
    card.innerHTML = ''; card.append(cv);
    card.insertAdjacentHTML('beforeend', `<div class="n">${T.name.toUpperCase()}</div><div class="t">${T.cn} · ${T.tagline || ''}</div><div class="r">${names.join(' · ')}</div><div class="d">Dodo · Chief Dispatcher — Claude decides · advisors upstairs: GPT · Gemini · Qwen · Grok</div>`);
    card.className = ''; void card.offsetWidth; card.className = 'on';
  }
  function setCurrent(id, busy) { for (const k in chips) { chips[k].classList.toggle('on', k === id); chips[k].classList.toggle('busy', k === busy); } }
  setCurrent(current);
  return { setCurrent, companyCard, bar };
}
