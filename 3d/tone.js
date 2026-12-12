// tone.js — 「功能层」（全息屏、纸飞机、键盘、粒子球、客厅小道具……这些不跟场景走的东西）的明暗调。
// 场景切换时 scenes/registry.js 调 setTone()，所有订阅者就地改材质参数（只改 uniform / 混合方式 / 颜色，不重编着色器、不重建几何）。
//   dark：夜里那套（加法混合发光、纸张自发光）；light：白天那套（普通混合、深色玻璃底的全息屏）。
//   holoGlass：只把全息屏换成「深色玻璃底」画法（白色舱壁前也看得清），别的仍按 dark 走 —— 太空场景用。
import * as THREE from 'three';

export const TONE = { dark: true, holoGlass: false };
const subs = new Set();
// fn(TONE) 立刻按当前调子跑一次；返回取消订阅的函数
export function onTone(fn) { subs.add(fn); fn(TONE); return () => subs.delete(fn); }
export function setTone(t) {
  const dark = t === 'light' ? false : t === 'dark' ? true : t.dark !== false;
  const holoGlass = typeof t === 'object' ? !!t.holoGlass : false;
  if (dark === TONE.dark && holoGlass === TONE.holoGlass) return;
  TONE.dark = dark; TONE.holoGlass = holoGlass;
  for (const f of subs) f(TONE);
}
export const glowBlend = () => TONE.dark ? THREE.AdditiveBlending : THREE.NormalBlending;
export const holoAdditive = () => TONE.dark && !TONE.holoGlass;
