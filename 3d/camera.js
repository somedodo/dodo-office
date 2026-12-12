// camera.js — 按景别算机位（../camera.md）：不手填相机坐标，只说"拍谁、多大、从哪个方向、多高"
// shot({ at: 主体中心(Vector3), h: 主体高度, w: 主体宽度, frac: 主体占画高比例, yaw: 从主体看向相机的水平方向(度，0=相机在 +z，90=相机在 +x),
//        pitch: 俯仰(度，正=从上往下看), fov: 垂直视场角, dx/dy: 主体在画面里的偏移(-0.5..0.5，三分法用 ±1/6) })
import * as THREE from 'three';
const D2R = Math.PI / 180, ASPECT = 1080 / 1920;
export function shot(o) {
  const fov = o.fov ?? 40, half = Math.tan(fov * D2R / 2), hhalf = half * (o.aspect ?? ASPECT);
  const dh = (o.h / (o.frac ?? .35)) / (2 * half), dw = o.w ? (o.w / (o.wfrac ?? .8)) / (2 * hhalf) : 0, d = Math.max(dh, dw) * (o.k ?? 1);
  const yaw = (o.yaw ?? 0) * D2R, pitch = (o.pitch ?? 8) * D2R;
  const dir = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
  const pos = o.at.clone().addScaledVector(dir, d);
  // 主体在画面里偏移：把注视点往反方向挪（右 = 相机的右手边）
  const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)), up = new THREE.Vector3(0, 1, 0);
  const look = o.at.clone().addScaledVector(right, -(o.dx || 0) * 2 * d * hhalf).addScaledVector(up, -(o.dy || 0) * 2 * d * half);
  return { pos, look, fov };
}
export const mixShot = (a, b, u) => ({ pos: a.pos.clone().lerp(b.pos, u), look: a.look.clone().lerp(b.look, u), fov: a.fov + (b.fov - a.fov) * u });
export function apply(cam, s, shake = 0, t = 0) {
  cam.position.copy(s.pos); if (shake) cam.position.add(new THREE.Vector3(Math.sin(t * 61) * shake, Math.cos(t * 47) * shake * .6, 0));
  cam.fov = s.fov; cam.updateProjectionMatrix(); cam.lookAt(s.look);
}
// 一场戏的镜头表：[[开始, 结束, 起幅, 落幅(可省), 缓动], ...]；返回当前这一帧的机位
export function run(t, list, ease = u => u) {
  let cur = list[0];
  for (const s of list) if (t >= s[0]) cur = s;
  const [t0, t1, a, b, e] = cur;
  if (!b) return a;
  const u = Math.min(1, Math.max(0, (t - t0) / (t1 - t0)));
  return mixShot(a, b, (e || ease)(u));
}
