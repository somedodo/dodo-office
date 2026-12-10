// keysound.js — 按键音（2026-10-25）：每一下真正按下去（desk3d.type() 的 presses）才发一声短促的键帽声。
// 不再有「背景里随机的键盘咔哒」：声音只来自画面里真的在敲的那只手。
//
// 音色（WebAudio 现场合成成几段很短的 AudioBuffer，开声音时合成一次，之后每声只是放一段）：
//   mech 机械键盘（默认）· membrane 薄膜键盘 · typewriter 老式打字机（打完一行「叮」一声）· cockpit 舱载按键
//   wood 原木键盘 · terminal 交易终端重键 · lab 实验室硅胶键盘
// 场景模块 / 团队包里写 keys: 'typewriter'（或 { voice: 'typewriter', gain: .8 }）选音色：场景的优先，其次团队的，都没写 = mech。
//
// 音量：按键盘离镜头的距离衰减（近景 1–9 号机位 / K 键听得清，全景整体压低），不在画面里的再压一档；左右按屏幕位置做声像。
// 防爆音：同一帧里的按下先收齐再一起发（desk3d endFrame → flush）：一帧最多 3 声，多出来的并进最近的那声（稍微加一点音量）；
//   全局每秒最多 24 声（令牌桶），超出的丢掉（日志里记 limited）；总线上一个压缩器兜底。
// 静音：跟着切换器上的环境声开关（audio() 返回 null = 静音 → 一声都不发）。
import * as THREE from 'three';

export const VOICES = ['mech', 'membrane', 'typewriter', 'cockpit', 'wood', 'terminal', 'lab'];
const MAX_PER_FRAME = 3, RATE = 24, BURST = 6;

// ---------- 合成：一段单声道样本（噪声 + 衰减正弦），按音色配方 ----------
function rnd(seed) { let s = seed >>> 0 || 1; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
// 一阶滤波（够用）：lp / hp 截止频率 f
function filt(x, sr, f, type) { const a = Math.exp(-2 * Math.PI * f / sr); let y = 0, px = 0; const o = new Float32Array(x.length); for (let i = 0; i < x.length; i++) { if (type === 'lp') { y = (1 - a) * x[i] + a * y; o[i] = y; } else { y = a * (y + x[i] - px); px = x[i]; o[i] = y; } } return o; }
function bp(x, sr, lo, hi) { return filt(filt(x, sr, hi, 'lp'), sr, lo, 'hp'); }
const RECIPE = {
  //          噪声段 [增益, 衰减秒, 低, 高]                          正弦段 [频率, 增益, 衰减秒]                         总长   回弹（松键的小咔：[增益, 衰减, 低, 高, 起点秒]）
  mech:       { noise: [[.9, .006, 3000, 9000], [.35, .02, 300, 1800]], tones: [[330, .35, .028], [2400, .08, .01]], len: .09, up: [.35, .005, 2600, 8000, .045] },
  membrane:   { noise: [[.55, .018, 150, 1400]], tones: [[210, .3, .022], [520, .08, .012]], len: .07 },
  typewriter: { noise: [[1.0, .009, 1800, 7000], [.5, .03, 200, 1200]], tones: [[1880, .22, .06], [2730, .16, .05], [140, .45, .045]], len: .16 },
  cockpit:    { noise: [[.45, .005, 1200, 4500]], tones: [[1600, .16, .028], [280, .22, .018]], len: .07 },
  wood:       { noise: [[.4, .008, 600, 3500]], tones: [[880, .32, .02], [1510, .2, .014], [240, .25, .02]], len: .08 },
  terminal:   { noise: [[1.0, .009, 1800, 7500], [.5, .03, 200, 1500]], tones: [[180, .5, .036], [1250, .1, .012]], len: .11, up: [.3, .006, 2000, 7000, .05] },
  lab:        { noise: [[.4, .012, 120, 900]], tones: [[260, .22, .014]], len: .05 },
};
const VGAIN = { mech: 1, membrane: .9, typewriter: 1.05, cockpit: .85, wood: .95, terminal: 1.05, lab: .75 };
function synth(ac, name, seed, big) {
  const R = RECIPE[name] || RECIPE.mech, sr = ac.sampleRate, k = big ? 1.6 : 1, len = Math.ceil(sr * R.len * k), r = rnd(seed), out = new Float32Array(len);
  const det = .92 + r() * .16, pitch = big ? .72 : 1;
  const addNoise = ([g, d, lo, hi], t0 = 0) => {
    const n = new Float32Array(len); for (let i = 0; i < len; i++) n[i] = r() * 2 - 1;
    const f = bp(n, sr, lo * det * pitch, hi * det * pitch), s0 = Math.floor(t0 * sr);
    for (let i = s0; i < len; i++) out[i] += f[i] * g * Math.exp(-(i - s0) / sr / (d * k)) * Math.min(1, (i - s0) / (sr * .0006));
  };
  for (const nz of R.noise) addNoise(nz);
  for (const [f, g, d] of R.tones) { const w = 2 * Math.PI * f * det * pitch / sr; for (let i = 0; i < len; i++) out[i] += Math.sin(w * i) * g * Math.exp(-i / sr / (d * k)) * Math.min(1, i / (sr * .0008)); }
  if (R.up && !big) addNoise(R.up, R.up[4] + .01 * r());
  let pk = 0; for (let i = 0; i < len; i++) pk = Math.max(pk, Math.abs(out[i]));
  const b = ac.createBuffer(1, len, sr), d = b.getChannelData(0), nrm = .9 / (pk || 1);
  for (let i = 0; i < len; i++) d[i] = out[i] * nrm * Math.min(1, (len - i) / (sr * .004));   // 末尾 4 ms 淡出，不爆点
  return b;
}
// 打字机换行的「叮」
function bell(ac) {
  const sr = ac.sampleRate, len = Math.ceil(sr * 1.1), b = ac.createBuffer(1, len, sr), d = b.getChannelData(0);
  for (let i = 0; i < len; i++) { const t = i / sr; d[i] = (Math.sin(2 * Math.PI * 2093 * t) * .6 + Math.sin(2 * Math.PI * 2093 * 2.76 * t) * .25 + Math.sin(2 * Math.PI * 3140 * t) * .15) * Math.exp(-t * 4.2) * Math.min(1, t / .002); }
  return b;
}

export { synth as synthKey, bell as synthBell };   // 自测 / 试听用

export function makeKeySound({ audio, voice, cam }) {
  let ac = null, bus = null, comp = null, bank = {}, bellBuf = null, tokens = BURST, lastT = 0, lastBell = 0;
  const Q = [], _v = new THREE.Vector3(), _p = new THREE.Vector3();
  const pickVoice = () => { const v = voice() || 'mech', o = typeof v === 'string' ? { voice: v } : v; return { name: VOICES.includes(o.voice) ? o.voice : 'mech', gain: o.gain ?? 1 }; };
  function ensure(a) {
    if (ac === a) return;
    ac = a; bank = {}; bellBuf = null;
    comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.knee.value = 8; comp.ratio.value = 6; comp.attack.value = .002; comp.release.value = .12;
    bus = ac.createGain(); bus.gain.value = .55; bus.connect(comp).connect(ac.destination);
  }
  const buffers = (name, big) => { const key = name + (big ? '!' : ''); return bank[key] || (bank[key] = Array.from({ length: big ? 3 : 6 }, (_, i) => synth(ac, name, 977 + i * 131 + (big ? 7 : 0), big))); };
  // 一下按键：who 谁、pos 键盘世界坐标、big（回车）、entry 自测日志那一条（发没发声写回去）
  function press(who, pos, big, entry) {
    // 距离衰减 + 是否在画面里 + 声像
    const d = Math.max(.5, cam.position.distanceTo(pos));
    _p.copy(pos).project(cam); const on = _p.z < 1 && Math.abs(_p.x) < 1.08 && Math.abs(_p.y) < 1.1;
    const att = Math.min(1, Math.pow(6.5 / d, 1.25)) * (on ? 1 : .35);
    Q.push({ who, g: att * (big ? 1.5 : 1), pan: Math.max(-.85, Math.min(.85, _p.x * .8)), big, entry, eol: false });
  }
  function eol(who, pos, entry) { press(who, pos, false, entry); Q[Q.length - 1].eol = true; }
  // 每帧结束：收齐的按下一起发声（合并 + 限流）
  function flush(frame) {
    if (!Q.length) return;
    const a = audio(), now = performance.now() / 1000;
    tokens = Math.min(BURST, tokens + (now - lastT) * RATE); lastT = now;
    if (!a || a.state !== 'running') { for (const q of Q) if (q.entry) q.entry.snd = a ? 'suspended' : 'muted'; Q.length = 0; return; }
    ensure(a);
    const V = pickVoice(), vg = VGAIN[V.name] * V.gain;
    Q.sort((x, y) => (y.big - x.big) || (y.g - x.g));   // Bully 的回车（少、很有辨识度）优先，其次离镜头近的
    const play = [];
    for (const q of Q) {
      if (q.eol) { if (V.name === 'typewriter' && now - lastBell > 1.5) { lastBell = now; play.push(q); } continue; }   // 换行铃最多 1.5 秒一声
      if (play.filter(p => !p.eol).length < MAX_PER_FRAME && (tokens >= 1 || q.big)) { tokens -= 1; play.push(q); continue; }
      // 并进声像最近的那一声：那一声稍微响一点（最多 +60%），自己不再单独发
      let best = null; for (const p of play) if (!p.eol && (!best || Math.abs(p.pan - q.pan) < Math.abs(best.pan - q.pan))) best = p;
      if (best) { best.g = Math.min(best.g * 1.6, best.g + q.g * .35); if (q.entry) { q.entry.snd = 'merged'; q.entry.sf = frame; } }
      else if (q.entry) q.entry.snd = 'limited';
    }
    const t = ac.currentTime;
    for (const q of play) {
      const src = ac.createBufferSource(), g = ac.createGain(), pn = ac.createStereoPanner ? ac.createStereoPanner() : null;
      if (q.eol) { src.buffer = bellBuf || (bellBuf = bell(ac)); g.gain.value = .18 * q.g * vg; }
      else { const L = buffers(V.name, q.big); src.buffer = L[Math.floor(Math.random() * L.length)]; src.playbackRate.value = .96 + Math.random() * .08; g.gain.value = Math.min(1.2, q.g) * vg; }
      if (pn) { pn.pan.value = q.pan; src.connect(g).connect(pn).connect(bus); } else src.connect(g).connect(bus);
      src.start(t); src.onended = () => { try { src.disconnect(); g.disconnect(); pn?.disconnect(); } catch { } };
      if (q.entry) { q.entry.snd = 'play'; q.entry.sf = frame; q.entry.at = t; q.entry.g = +q.g.toFixed(3); q.entry.v = q.eol ? 'bell' : V.name; }
    }
    Q.length = 0;
  }
  return { press, eol, flush, get ac() { return ac; }, voiceName: () => pickVoice().name, latency: () => ac ? (ac.baseLatency || 0) + (ac.outputLatency || 0) : null };
}
