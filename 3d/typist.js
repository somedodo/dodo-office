// typist.js — 敲键盘的「手 · 屏 · 声」同步（2026-10-25，Evan：「敲键盘的声音和手要对上，也要和屏幕对上」）
// 一次按下（desk3d.type() 返回的 presses，和键帽闪光同一帧）→ 同一帧：
//   1. 屏幕：codescroll.typeKey() 让最底下那一行往前打出 2–4 个字（打完一行才换行）
//   2. 声音：keysound.press() 排进这一帧的发声队列，desk3d endFrame 时合并发声
//   3. 日志：KEYDBG.log 记一条 { f 帧号, ms, k 谁, h 哪只手, fl 键帽闪光, ch 打出几个字, snd 发声结果, sf 发声帧号 }
// 屏幕上打的只有真实内容：真实记录（hook 的工具调用 / 派活 / 交活…）；没有待显示的记录时，身上有真活的人打一行真实状态
//   「⏳ working · <任务名> · 00:42」（任务名、已用时间都是真的）或「⎿ last: Edit(main.js) · 12s ago」（上一条真实记录），不编代码。
// 回放旧事件 / 打开页面补读：codescroll.pushLine(instant) 直接整行显示，不逐字、不出声（这里根本不经过）。
import * as THREE from 'three';
import { typeKey, hasWork, lineInfo, bump, scrollPal } from './codescroll.js';
import { kbCenter, STYLE } from './desk3d.js';
import { makeKeySound } from './keysound.js';
import { makeKeyFx } from './keyfx.js';

const mmss = ms => { const s = Math.max(0, Math.floor(ms / 1000)); return s >= 3600 ? `${Math.floor(s / 3600)}h${String(Math.floor(s / 60) % 60).padStart(2, '0')}` : `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
const cut = (s, n) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return [...s].length > n ? [...s].slice(0, n - 1).join('') + '…' : s; };

// task(k) → { verb, s, start } | null：这个人身上现在的真活（main.js 从 live 状态给）；now() = 服务器校准过的现在
// mod() = 当前场景模块（按键辉光 / 涟漪的颜色：keyGlow，没写用 accent；亮调场景用普通混合）
export function makeTypist({ SCR, DESK, cam, scene, mod, audio, voice, task, now }) {
  const KS = makeKeySound({ audio, voice, cam }), FX = scene ? makeKeyFx(scene) : null, _k = new THREE.Vector3();
  const look = () => { const M = mod?.() || {}, tn = M.tone; return { col: M.keyGlow || M.accent || '#ff6ad0', light: tn === 'light' || (tn && typeof tn === 'object' && tn.dark === false) }; };
  const pos = {}, LOGMAX = 8000;
  const DBG = { log: [], t0: performance.now() };
  DESK.onEnd = D => { KS.flush(D.frame); if (FX) { const L = look(); DESK.setGlow(L.col); FX.update(D.t, L.col, L.light); } };
  const P = k => pos[k] || (pos[k] = kbCenter(DESK, k, new THREE.Vector3()) || new THREE.Vector3());
  // 一行真实状态：轮流打「在干什么 · 用了多久」和「上一条真实记录 · 多久之前」
  function fill(k, R) {
    const T = task(k); if (!T) return null;
    const K = scrollPal(), n = now(); R.stk = (R.stk || 0) + 1;
    if (R.stk % 2 === 0 && R.last && n - R.last.ts < 10 * 60e3) return { segs: [['  ⎿ ', K.dim], ['last: ', K.com], [R.last.s, K.fn], [` · ${Math.max(0, Math.round((n - R.last.ts) / 1000))}s ago`, K.com]] };
    return { segs: [['⏳ ', K.str], [T.verb + ' · ', K.com], [cut(T.s, 30), K.id], ...(T.start ? [[' · ' + mmss(n - T.start), K.num]] : [])] };
  }
  return {
    // 现在有没有东西可打（没有 = 手停下来抬头看屏幕）
    busy: k => hasWork(SCR, k, !!task(k)),
    // 这一帧 k 的所有按下
    press(k, presses, live) {
      if (!presses.length) return;
      if (!live) { bump(SCR, k); return; }   // 样片 / 渲染工具模式：照旧一下一行
      const cpp = STYLE[k]?.cpp ?? 3;
      for (const pr of presses) {
        const n = cpp >= 999 ? 999 : Math.max(1, cpp - 1 + Math.floor(Math.random() * 3));   // 每下 cpp−1…cpp+1 个字（Bully 回车 = 整行）
        const r = typeKey(SCR, k, n, fill);
        const e = { f: DESK.frame, ms: +(performance.now() - DBG.t0).toFixed(1), k, h: pr.h, fl: +pr.flash.toFixed(2), ch: r.n, eol: r.eol, snd: '', sf: -1 };
        DBG.log.push(e); if (DBG.log.length > LOGMAX) DBG.log.splice(0, 1000);
        // 同一帧两只手：前一下刚好打完一行、进入抬头看屏幕 → 这一下没东西可打：只是轻轻碰一下键，不亮、不出声（不让「有声音屏幕没动」）
        if (!r.n) { const i = pr.kb.i0 + pr.key; DESK.flash[i] = 0; DESK.hitAt[i] = -9; e.snd = 'skip'; continue; }
        KS.press(k, P(k), pr.big, e);
        if (FX) { const K = pr.kb.keys[pr.key]; FX.spawn(_k.set(K.lx, .12, K.lz).applyMatrix4(pr.kb.M), DESK.t, pr.big); e.fx = 1; }   // 同一帧：键帽冒涟漪 + 火花
        if (r.eol && r.n && !pr.big) KS.eol(k, P(k), null);   // 打字机：打完一行「叮」（只有 typewriter 音色会响）
      }
    },
    ks: KS,
    // 自测：window.KEYDBG
    debug: {
      get log() { return DBG.log; },
      reset() { DBG.log = []; DBG.t0 = performance.now(); },
      line: k => lineInfo(SCR, k),
      voice: () => KS.voiceName(), latency: () => KS.latency(), frame: () => DESK.frame,
      summary() {
        const L = DBG.log, by = {}, sync = {}, snd = {};
        for (const e of L) {
          const b = by[e.k] || (by[e.k] = { presses: 0, typed: 0, chars: 0, flash: 0 }); b.presses++; if (e.ch > 0) b.typed++; b.chars += e.ch; if (e.fl > .3) b.flash++;
          snd[e.snd || 'none'] = (snd[e.snd || 'none'] || 0) + 1;
          if (e.sf >= 0) { const d = e.sf - e.f; sync[d] = (sync[d] || 0) + 1; }
        }
        return { secs: +((performance.now() - DBG.t0) / 1000).toFixed(1), by, snd, syncFrames: sync };
      },
    },
  };
}
