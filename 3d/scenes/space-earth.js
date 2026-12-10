// scenes/space-earth.js — 太空场景的「真实地球」：NASA 公有领域贴图 + 按真实 UTC 算的太阳位置 + 着色（大气散射、晨昏线、夜面城市灯光、海面高光、云层和云影、自转）。
// 贴图（3d/assets/earth/，来源见 space-artbible.md §10）：
//   day_4k.jpg  白天地表（Blue Marble NG 2004-12，含地形和海底地形）4096×2048
//   aux_4k.jpg  R = 云（Blue Marble Clouds）  G = 夜间灯光（Black Marble 2016）  B = 海洋遮罩（GEBCO 高程 = 0 的地方），4:4:4 无色度抽样
//   day_8k.jpg / aux_8k.jpg  8192×4096：第一次按 E 时才在后台解码，镜头停稳后传上显卡；离开太空场景时释放
// 显存：4K 两张（各约 43 MB，含 mipmap）+ 8K 一张（约 180 MB）。只在太空场景挂着时加载，离开太空（deactivate）就 dispose。
import * as THREE from 'three';

const D2R = Math.PI / 180;
export const BASE = new URL('../assets/earth/', import.meta.url).href;

// —— 太阳直射点（地心坐标）：NOAA 简化算法，误差 < 0.1°，够画晨昏线 ——
export function subsolar(date = new Date()) {
  const n = date.getTime() / 86400000 + 2440587.5 - 2451545.0;
  const L = (280.460 + 0.9856474 * n) % 360, g = ((357.528 + 0.9856003 * n) % 360) * D2R;
  const lam = (L + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * D2R, eps = (23.439 - 0.0000004 * n) * D2R;
  const dec = Math.asin(Math.sin(eps) * Math.sin(lam)), ra = Math.atan2(Math.cos(eps) * Math.sin(lam), Math.cos(lam));
  const gmst = ((280.46061837 + 360.98564736629 * n) % 360 + 360) % 360;
  let lon = ra / D2R - gmst; lon = ((lon + 540) % 360) - 180;
  return { lat: dec / D2R, lon };
}
// 地球固定坐标系里的单位向量（经纬度 → 向量）。约定和着色器一致：u = atan(-z, x)，从外面看东经在右边（不镜像）
export const latlon = (lat, lon) => new THREE.Vector3(Math.cos(lat * D2R) * Math.cos(lon * D2R), Math.sin(lat * D2R), -Math.cos(lat * D2R) * Math.sin(lon * D2R));

// 世界 → 地球的旋转：让地球上 (lat0, lon0) 这一点正对着世界方向 nW（指向看的人），北极朝向世界的 upW 那边
const _a = new THREE.Matrix3(), _b = new THREE.Matrix3();
// fwdE（可选，地球系）：用它代替「北」作为朝 upW 的方向 —— 观景时让飞行方向朝着窗外的地平线
export function orient(out, nW, upW, lat0, lon0, fwdE = null) {
  const n = nW.clone().normalize(), u = upW.clone().addScaledVector(n, -upW.dot(n)).normalize(), w = new THREE.Vector3().crossVectors(n, u);
  const se = latlon(lat0, lon0), N = fwdE ? fwdE.clone() : new THREE.Vector3(0, 1, 0), ue = N.addScaledVector(se, -N.dot(se)).normalize(), we = new THREE.Vector3().crossVectors(se, ue);
  _a.set(se.x, ue.x, we.x, se.y, ue.y, we.y, se.z, ue.z, we.z);   // 列 = 地球系里的基
  _b.set(n.x, n.y, n.z, u.x, u.y, u.z, w.x, w.y, w.z);            // 行 = 世界系里的基（= 转置）
  return out.multiplyMatrices(_a, _b);
}

// —— 着色：q = 地球系法线，nW = 世界系法线，v = 从地面指向看的人（世界系），sW = 世界系太阳方向 ——
export const EARTH_GLSL = `
uniform sampler2D uDayTex, uAuxTex; uniform float uCloudShift; uniform vec3 uSunE;   // uReal 在 space.js 的 SKY_GLSL 开头声明
vec3 earthReal(vec3 q, vec3 nW, vec3 v, vec3 sW){
  float lat = asin(clamp(q.y, -1.0, 1.0));
  vec2 uv = vec2(atan(-q.z, q.x) * 0.15915494 + 0.5, lat * 0.31830989 + 0.5);
  vec2 g2 = vec2(fract(uv.x + 0.5), uv.y), dx = dFdx(uv), dy = dFdy(uv), dx2 = dFdx(g2), dy2 = dFdy(g2);   // 经度 ±180° 接缝处的 mip 选择：取两种参数化里导数小的那个
  if (abs(dx2.x) < abs(dx.x)) dx.x = dx2.x; if (abs(dy2.x) < abs(dy.x)) dy.x = dy2.x;
  vec3 alb = textureGrad(uDayTex, uv, dx, dy).rgb;
  vec4 aux = textureGrad(uAuxTex, uv, dx, dy);
  float sun = dot(q, uSunE), day = smoothstep(-0.06, 0.14, sun);
  // 云：单独一层，比地面多漂一点；云影 = 朝太阳方向偏一点再取一次云
  vec3 east = normalize(cross(vec3(0.0, 1.0, 0.0), q) + vec3(1e-5, 0.0, 0.0)), north = cross(q, east), ts = uSunE - q * sun;
  vec2 cuv = uv + vec2(uCloudShift, 0.0);
  float cl = textureGrad(uAuxTex, cuv, dx, dy).r;
  vec2 sh = vec2(dot(ts, east) / max(cos(lat), 0.15) * 0.159, dot(ts, north) * 0.318) * 0.012;
  float cs = uView > 0.5 ? textureGrad(uAuxTex, cuv - sh, dx, dy).r : cl;   // 云影只在观景时多取一次（全景里地球很小，看不出来，省一次取样）
  float ocean = smoothstep(0.35, 0.65, aux.b);
  // 近处细节：贴图在 408 km 高度往下看只有 ~5 km/像素，近窗那一片会糊 —— 叠两层很细的噪声（云边更碎、地面有纹理），远处按屏幕导数自动淡掉，不闪
  float fk = clamp(1.0 - length(fwidth(q)) * 700.0, 0.0, 1.0);
  if (fk > 0.0 && uView > 0.5) { float dn = vn(q * 380.0) * 0.45 + vn(q * 1100.0) * 0.35 + vn(q * 3300.0) * 0.2; cl = mix(cl, smoothstep(0.3, 0.7, cl + (dn - 0.5) * 0.85), fk); /* 积云那种碎边：三层噪声 + 收紧边缘 */ cs = clamp(cs + (dn - 0.5) * 0.6 * cs * (1.0 - cs) * fk, 0.0, 1.0); alb *= 1.0 + (vn(q * 1800.0) - 0.5) * 0.35 * fk * (1.0 - ocean); }
  // 地面：漫反射（略加大气的蓝）+ 云影
  vec3 col = alb * (0.004 + 1.0 * pow(max(sun, 0.0), 0.8)) * (1.0 - 0.5 * cs * (1.0 - cl) * day);
  // 海面高光：只在海上、只在白天、不在云下
  vec3 h = normalize(sW + v); float nh = max(dot(nW, h), 0.0);
  col += vec3(1.0, 0.9, 0.75) * (pow(nh, 260.0) * 0.8 + pow(nh, 40.0) * 0.06) * ocean * (1.0 - cl) * day;
  // 云层
  col = mix(col, vec3(0.93, 0.95, 0.98) * (0.003 + 0.86 * pow(max(sun, 0.0), 0.8)) * (0.78 + 0.22 * (1.0 - cs * 0.8)), clamp(cl * 0.95, 0.0, 1.0));   // 云的体积感：被自己挡住的一侧暗一点
  // 夜面：城市灯光（晨昏线以外才亮，云会挡一些）
  float lights = pow(smoothstep(0.1, 0.7, aux.g), 1.25) * 3.4 * (1.0 - smoothstep(-0.12, 0.04, sun)) * (1.0 - 0.75 * cl);   // Black Marble 里还有很暗的地表反照：先压掉，只留灯
  col += vec3(0.05, 0.07, 0.11) * alb * (1.0 - day) * 0.25;   // 夜面一点点月光蓝（不发棕）
  col += vec3(1.0, 0.70, 0.40) * lights;
  // 晨昏线一带的暖色
  col += vec3(1.0, 0.45, 0.2) * exp(-pow((sun + 0.02) * 14.0, 2.0)) * 0.025 * (0.4 + cl);
  // 大气：越靠边越蓝（白天），晨昏线附近偏橙红，夜面边缘几乎不亮
  float fres = pow(1.0 - max(dot(nW, v), 0.0), 6.0);   // 只在贴近地平线的一窄条变蓝（从 408 km 往地平线看时大部分像素都很斜，指数小了会整片发白）
  vec3 atm = vec3(0.28, 0.55, 1.0) * smoothstep(-0.1, 0.4, sun) * 0.95 + vec3(1.0, 0.38, 0.12) * exp(-pow(sun / 0.09, 2.0)) * 0.55;   // 白天边缘蓝；只有贴着晨昏线的那一小段偏橙红
  col = mix(col, atm, fres * 0.7);
  col += vec3(0.20, 0.38, 0.75) * 0.025 * day;   // 一层很薄的大气蓝
  return col;
}`;

// —— 贴图：异步解码（ImageBitmap，不卡主线程），空闲时一张张传上显卡；离开太空就释放 ——
export function createEarthTextures(R, U) {
  const S = { day: null, aux: null, day8: null, loading: null, loading8: null, gen: 0 };
  const loader = new THREE.ImageBitmapLoader(); loader.setOptions({ imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });   // 上传时不再做任何像素转换（不然 8K 一张要卡几百毫秒）
  const load = (file, srgb) => new Promise((res, rej) => loader.load(BASE + file, bmp => { const t = new THREE.Texture(bmp); t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 8; t.wrapS = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; res(t); }, undefined, rej));
  const idle = () => new Promise(r => (window.requestIdleCallback ? requestIdleCallback(r, { timeout: 300 }) : setTimeout(r, 30)));
  async function ensure() {
    if (S.day && S.aux) return; if (S.loading) return S.loading;
    const gen = S.gen;
    S.loading = (async () => {
      const [day, aux] = await Promise.all([load('day_4k.jpg', true), load('aux_4k.jpg', false)]);
      if (gen !== S.gen) { day.dispose(); day.image.close?.(); aux.dispose(); aux.image.close?.(); return; }   // 加载途中已经离开太空
      await idle(); R.initTexture(day); await idle(); R.initTexture(aux);
      S.day = day; S.aux = aux; U.uDayTex.value = S.day8 || day; U.uAuxTex.value = S.aux8 || aux; S.loading = null;
    })().catch(e => { console.warn('earth textures', e); S.loading = null; });
    return S.loading;
  }
  // 8K：分两步 —— decode8k() 在后台线程解码（不卡）；upload8k() 传上显卡（会卡一下，一次 ~0.3 秒），所以只在观景镜头已经停稳时才调，而且每次进太空只传一次
  function decode8k() {
    if (S.day8 || S.bmp8 || S.loading8) return; const gen = S.gen;
    S.loading8 = Promise.all([load('day_8k.jpg', true), load('aux_8k.jpg', false)]).then(([t, a]) => { S.loading8 = null; if (gen !== S.gen) { for (const x of [t, a]) { x.dispose(); x.image.close?.(); } return; } S.bmp8 = [t, a]; }).catch(e => { console.warn('earth 8k', e); S.loading8 = null; });
  }
  function upload8k() {
    if (!S.bmp8 || S.day8) return false; const [t, a] = S.bmp8; S.bmp8 = null;
    R.initTexture(t); R.initTexture(a); S.day8 = t; S.aux8 = a; U.uDayTex.value = t; U.uAuxTex.value = a; return true;
  }
  function release() {   // 离开太空：三张全部释放（显存 + 解码出来的位图）
    S.gen++; for (const k of ['day', 'aux', 'day8', 'aux8']) if (S[k]) { S[k].dispose(); S[k].image?.close?.(); S[k] = null; }
    if (S.bmp8) { for (const x of S.bmp8) { x.dispose(); x.image.close?.(); } S.bmp8 = null; }
    S.loading = S.loading8 = null; U.uDayTex.value = U.uAuxTex.value = null; U.uReal.value = 0;
  }
  return { S, ensure, decode8k, upload8k, release, get ready() { return !!(S.day && S.aux); } };
}
