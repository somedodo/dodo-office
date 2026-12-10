// portaljump.js — J 键：小克跳进游戏工作室左墙的传送门 → 外星海岸（tidewater-alien，?hero=xiaoke 小克当主角；游戏里按 B / 左上角按钮回办公室）。
// 一段 4.3 秒的过场：另放一个小克（办公室里真正那个不动），自己的机位：门正前方 → 小克跑到台阶前、回头挥手、转身蹲、跳、钻进门 → 镜头推进门里，门一闪青白 → 跳转。
// 门在 studio.js makePortal：圆心 C(-12.19, 2.95, 3.4)，半径 2，门面朝 +x。
import * as THREE from 'three';
import { makeDodo, pose } from './crew3d.js';

const SC = .66, TAU = Math.PI * 2;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), lerp = (a, b, u) => a + (b - a) * u;
const seg = (t, a, b) => clamp((t - a) / (b - a), 0, 1), eio = u => u * u * (3 - 2 * u);

export function makePortalJump(scene) {
  const S = { busy: false, t0: 0, C: null, url: '', ready: null, gone: false, C0: null, q0: null, fov0: 30 };
  const X = makeDodo(); X.root.visible = false; scene.add(X.root);
  // 门里炸开的一团青光（加色叠加的圆片，永远朝镜头）
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  { const g = cv.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.3, 'rgba(190,255,240,.9)'); r.addColorStop(.65, 'rgba(63,224,200,.35)'); r.addColorStop(1, 'rgba(63,224,200,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); }
  const burst = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true, opacity: 0 }));
  burst.visible = false; burst.renderOrder = 999; scene.add(burst);
  // 全屏白闪（DOM，盖在画布上）
  const fade = document.createElement('div');
  fade.style.cssText = 'position:fixed;inset:0;z-index:50;pointer-events:none;opacity:0;background:radial-gradient(circle at 50% 50%,#fff 0%,#c8fff4 30%,#3fe0c8 62%,#031414 100%)';
  document.body.append(fade);
  const toast = document.createElement('div');
  toast.style.cssText = 'position:fixed;left:50%;bottom:48px;transform:translateX(-50%);z-index:51;padding:8px 16px;border-radius:999px;background:rgba(4,20,20,.7);border:1px solid #3fe0c8;color:#dffcf6;font:600 13px -apple-system,"PingFang SC",sans-serif;display:none';
  document.body.append(toast);
  let ac = null;
  function whoosh() {   // 起跳：一段往上扫的风声；进门：叮一下
    try {
      ac = ac || new AudioContext(); const now = ac.currentTime, out = ac.createGain(); out.gain.value = .5; out.connect(ac.destination);
      const n = ac.createBufferSource(), b = ac.createBuffer(1, ac.sampleRate * 1.2, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; n.buffer = b;
      const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.4; f.frequency.setValueAtTime(300, now); f.frequency.exponentialRampToValueAtTime(3200, now + .75);
      const g = ac.createGain(); g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(.55, now + .5); g.gain.exponentialRampToValueAtTime(.001, now + 1.15);
      n.connect(f).connect(g).connect(out); n.start(now);
      [[784, .72], [1175, .8], [1568, .9]].forEach(([hz, at]) => { const o = ac.createOscillator(), og = ac.createGain(); o.type = 'sine'; o.frequency.value = hz; og.gain.setValueAtTime(0, now + at); og.gain.linearRampToValueAtTime(.18, now + at + .01); og.gain.exponentialRampToValueAtTime(.001, now + at + .9); o.connect(og).connect(out); o.start(now + at); o.stop(now + at + 1); });
    } catch { }
  }
  function say(msg, ms = 3200) { toast.textContent = msg; toast.style.display = 'block'; clearTimeout(say.t); say.t = setTimeout(() => { toast.style.display = 'none'; }, ms); }

  // vp：场景的 viewpoint()（门心 / 法线 / 半径）；cam：当前镜头（过场从它的位置起飞）
  function start(t, vp, cam) {
    if (S.busy || !vp) return false;
    S.busy = true; S.gone = false; S.t0 = t; S.C = vp.center.clone(); S.n = vp.normal.clone(); S.R = vp.r;
    S.C0 = cam.position.clone(); S.q0 = cam.quaternion.clone(); S.fov0 = cam.fov;
    S.ready = fetch('/game/launch').then(r => r.json()).catch(() => ({ ok: false }));
    X.root.visible = true; S.whooshed = false;
    return true;
  }
  function cancel() { if (!S.busy) return; S.busy = false; X.root.visible = false; burst.visible = false; fade.style.transition = 'opacity .4s'; fade.style.opacity = '0'; }

  const _c = new THREE.PerspectiveCamera(), _p = new THREE.Vector3(), _q = new THREE.Quaternion();
  // 每帧：摆小克 + 接管镜头（在 earthCam 之后调用，最后一个写镜头的人说了算）
  function update(t, cam) {
    if (!S.busy) return;
    const u = t - S.t0, C = S.C, n = S.n, side = new THREE.Vector3(0, 1, 0).cross(n).normalize();   // side：站在门前看门时的左手边
    const at = (a, s, h) => C.clone().addScaledVector(n, a).addScaledVector(side, s).setY(h);   // a：离门多远，s：往旁边多少，h：高度
    // —— 小克 ——
    const A = at(4.1, 2.5, 0), L = at(1.45, 0, 0), P = at(-.6, 0, C.y - .95);   // 从门前那块发光地面的右前方斜着跑进来（左后方是小山的工位，别穿过去）
    let x, y, z, ry, sq = 1, run = 0, armL = .15, armR = .15, eyes = 'normal', s = SC, look = [0, 0];
    const face = (dx, dz) => Math.atan2(dx, dz);
    if (u < 2.1) {   // 跑过去
      const k = eio(seg(u, .5, 2.1)); x = lerp(A.x, L.x, k); z = lerp(A.z, L.z, k); y = 0; run = u > .5 && u < 2.1 ? 1 : 0;
      ry = face(L.x - A.x, L.z - A.z); armL = armR = -.2 + .25 * Math.sin(u * 18); eyes = 'happy';
    } else if (u < 2.6) {   // 刹住、回头冲镜头挥手
      const k = seg(u, 2.1, 2.3); x = L.x; z = L.z; y = 0; ry = lerp(face(L.x - A.x, L.z - A.z), face(n.x, n.z), eio(k)); eyes = 'happy';
      armL = .3; armR = -1.1 + .35 * Math.sin((u - 2.1) * 26); sq = 1 + .04 * Math.sin((u - 2.1) * 26);
    } else if (u < 2.9) {   // 转向门、蹲
      const k = seg(u, 2.6, 2.9); x = L.x; z = L.z; y = 0; ry = lerp(face(n.x, n.z), face(-n.x, -n.z) + TAU, eio(seg(u, 2.6, 2.75))); sq = 1 - .3 * eio(k); armL = armR = .5 * k; eyes = 'wide';
    } else {   // 跳：抛物线进门，伸直、举手、最后被吸进去缩小
      const k = seg(u, 2.9, 3.6), e = eio(k);
      x = lerp(L.x, P.x, e); z = lerp(L.z, P.z, e); y = lerp(0, P.y, e) + Math.sin(Math.PI * k) * 1.2;
      ry = face(-n.x, -n.z) + k * k * TAU * .5; sq = 1.28 - .1 * k; armL = armR = -1.25; eyes = 'star'; s = SC * (1 - .55 * seg(u, 3.35, 3.6));
      if (!S.whooshed) { S.whooshed = true; whoosh(); }
      if (u > 3.6) X.root.visible = false;
    }
    pose(X, { x, y, z, ry, s, sq, run, t: u, armL, armR, eyes, look, lift: 0 });
    // —— 门里的光 ——
    const b = seg(u, 3.45, 3.85), bo = 1 - seg(u, 3.95, 4.75);
    burst.visible = u > 3.4; burst.position.copy(C).addScaledVector(n, .05); burst.scale.setScalar(S.R * (1 + 2.6 * b)); burst.material.opacity = Math.min(1, b * 1.5) * bo;
    if (u > 3.7) { fade.style.transition = 'none'; fade.style.opacity = String(clamp((u - 3.7) / .55, 0, 1)); }
    // —— 镜头：正对着门（从门前通道看过去，不隔着工位），跳的时候推进门里 ——
    const shotA = at(7.6, .4, 2.45), lookA = at(.4, .3, 1.35);
    const shotB = at(2.0, -.15, C.y - .1), lookB = at(-2, 0, C.y - .2);
    const k1 = eio(seg(u, 0, 1.0)), k2 = eio(seg(u, 2.8, 3.95));
    _c.position.copy(shotA).lerp(shotB, k2); _c.lookAt(_p.copy(lookA).lerp(lookB, k2));
    cam.position.copy(S.C0).lerp(_c.position, k1); _q.copy(S.q0).slerp(_c.quaternion, k1); cam.quaternion.copy(_q);
    cam.fov = lerp(S.fov0, lerp(40, 58, k2), k1); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    // —— 跳转：白闪满了、外星海岸的服务也起来了 ——
    if (u > 4.3 && !S.gone) {
      S.gone = true;
      S.ready.then(r => {
        if (r && r.ok && r.url) location.href = r.url;
        else { say('外星海岸的本地服务没起来（tidewater-alien，端口 5191）'); cancel(); }
      });
    }
  }
  // 从游戏按 J 回来：浏览器可能直接把跳走前那一刻的页面原样还原（白闪还盖着）→ 收掉
  addEventListener('pageshow', () => { if (S.busy || fade.style.opacity !== '0') { S.busy = false; X.root.visible = false; burst.visible = false; fade.style.transition = 'opacity .6s'; fade.style.opacity = '0'; } });
  return { start, update, cancel, get busy() { return S.busy; } };
}
