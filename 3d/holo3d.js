// holo3d.js — "来自未来的全息屏"：每人一块悬浮的半透明发光面板（扫描线、边缘辉光、偶发闪烁、内容层视差、漂浮小图标、邮件弹窗）
// 性能：所有面板共用一份着色器（同一个 program，只是 uniform 不同）；每块面板一张小 canvas，按自己的刷新率（2–12 Hz）只在内容变化时重画；
//       Eva 的滚动代码、Cici 的线稿→彩稿都在着色器里做（不重画纹理）；投影光柱合并成一个网格（1 次 draw call）。
import * as THREE from 'three';
import { FONT as FONT0 } from './office3d.js';
import { onTone, holoAdditive } from './tone.js';

const TAU = Math.PI * 2;
const VS = `
varying vec2 vUv; varying vec3 vV;
void main(){
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vV = normalize(transpose(mat3(modelMatrix)) * normalize(cameraPosition - wp.xyz));
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
const FS = `
uniform sampler2D map; uniform sampler2D map2; uniform sampler2D map3;
uniform float uWork, uScrollL, uLines, uVis, uType, uTypeRow, uBump;   // 干活时叠上去的"飞快上滚的代码"（map3 = 这个岗位的滚动文字，uScrollL 以行为单位往上走）；uTypeRow = 正在打的那一行离最底下几行（live 打字机模式 = 1）
uniform int uMode;            // 0 普通  1 线稿→彩稿擦除  2 滚动（顶部 uHead 是固定标题栏，取自 map2）
uniform float uMix, uTime, uAlpha, uSeed, uAspect, uScroll, uHead, uFrame, uDay, uDepth, uTheme;   // uTheme：0 = 原来的全息屏，1 = 舱载 HUD（圆角金属边框 + 螺栓 + 接口 + 更重的扫描线）
uniform vec3 uTint; uniform vec4 uRect;
varying vec2 vUv; varying vec3 vV;
float hh(float n){ return fract(sin(n * 127.1 + uSeed * 311.7) * 43758.5453); }
void main(){
  vec2 uv = vUv;
  float row = floor(uTime * 12.0), gl = step(0.972, hh(row));                 // 偶发的横向撕裂闪烁
  float band = gl * step(abs(uv.y - hh(row + 1.0)), 0.05);
  uv.x += band * (hh(row + 2.0) - 0.5) * 0.03 * step(uTheme, 2.5);   // 木框玻璃（uTheme 3）不撕裂
  vec2 cu = uv - vV.xy / max(vV.z, 0.35) * uDepth;                             // 内容层在玻璃后面一点：视差
  vec4 c;
  if (uMode == 2) {
    if (cu.y > 1.0 - uHead) c = texture2D(map2, vec2(cu.x, (cu.y - (1.0 - uHead)) / uHead));
    else c = texture2D(map, vec2(cu.x, cu.y / (1.0 - uHead) * uRect.w + uScroll));
  } else {
    vec2 q = uRect.xy + cu * uRect.zw; c = texture2D(map, q);
    if (uMode == 1) {
      vec4 b = texture2D(map2, q); float w = cu.x * 0.75 + (1.0 - cu.y) * 0.4, e = uMix * 1.25 - 0.05;
      c = mix(b, c, smoothstep(e - 0.015, e + 0.015, w));
      float edge = exp(-pow((w - e) * 70.0, 2.0)) * step(0.001, uMix) * step(uMix, 0.999) * step(0.08, cu.y) * step(cu.y, 0.86);
      c.rgb = c.rgb * c.a + vec3(1.0, 0.92, 0.6) * edge * 1.4; c.a = max(c.a, edge); c.rgb /= max(c.a, 0.001);
    }
  }
  if (uWork > 0.001) {
    float lf = uScrollL + (1.0 - cu.y) * uVis, li = floor(lf), L = mod(lf, uLines);
    vec4 w = texture2D(map3, vec2(cu.x, 1.0 - L / uLines));
    float tr = floor(uScrollL + uVis - 0.0001) - uTypeRow;                                   // 正在打出来的那一行
    if (li > tr + 0.5) w *= 0.0; else if (li > tr - 0.5) w *= step(cu.x, uType);
    float hl = step(0.91, fract(sin(li * 12.9898 + floor(uTime * 2.5) * 3.17) * 43758.5453)); // 偶尔一行高亮闪过
    float cur = step(abs(cu.x - uType), 0.012) * step(abs(li - tr), 0.5) * step(0.5, fract(uTime * 3.0));
    w.rgb = w.rgb * w.a + uTint * (hl * (0.3 + 0.2 * sin(uTime * 25.0)) + cur * 1.2); w.a = max(w.a, max(hl * 0.3, cur)); w.rgb /= max(w.a, 0.001);
    float bm = uBump * step(abs(li - tr), 0.5) * step(cu.x, uType + 0.03);                    // 按下一键：正在打的这一行亮一下（字更亮 + 一道主色底光）
    float na = max(w.a, 0.26 * bm); w.rgb = (w.rgb * w.a * (1.0 + 0.9 * bm) + uTint * 0.26 * bm) / max(na, 0.001); w.a = na;
    float fade = smoothstep(0.0, 0.12, cu.y);                                                  // 底边淡入
    c = mix(c * (1.0 - uWork * 0.85), w * vec4(1.0, 1.0, 1.0, fade), uWork);
  }
  c *= step(0.0, cu.x) * step(cu.x, 1.0) * step(0.0, cu.y) * step(cu.y, 1.0);
  float d = min(min(vUv.x, 1.0 - vUv.x) * uAspect, min(vUv.y, 1.0 - vUv.y));
  float border = smoothstep(0.022, 0.0, d) * uFrame;
  float cx = abs(vUv.x - 0.5) * 2.0, cy = abs(vUv.y - 0.5) * 2.0;
  float corner = uFrame * smoothstep(0.075, 0.03, d) * step(1.0 - 0.13 / uAspect, cx) * step(0.87, cy);   // 四角的亮角标
  float sa = clamp(1.0 - fwidth(vUv.y * 180.0) * 0.6, 0.0, 1.0);                                         // 远了自动淡掉扫描线，免得摩尔纹
  float scan = 1.0 - 0.16 * sa * (0.5 + 0.5 * sin(vUv.y * 180.0 * 6.2832 / 3.0 + uTime * 5.0));
  float sweep = exp(-pow((fract(uTime * 0.21 + uSeed) * 1.5 - 0.25 - vUv.y) * 8.0, 2.0));
  float fl = (0.94 + 0.06 * sin(uTime * 37.0 + uSeed * 9.0)) * (1.0 - gl * 0.35);
  vec3 col = c.rgb * c.a * scan * (1.0 + sweep * 0.3) + uTint * (0.09 * uFrame + border * 1.1 + corner * 1.4 + sweep * 0.05 * uFrame);
  if (uDay < 0.5) gl_FragColor = vec4(col * fl, uAlpha);                       // 夜：加法混合
  else {
    vec3 glass = vec3(0.03, 0.06, 0.12);
    vec3 dc = mix(glass, c.rgb, c.a) + uTint * (border + corner);
    float a = mix(c.a, 0.6 + 0.4 * max(c.a, border), uFrame);
    gl_FragColor = vec4(dc, a * uAlpha * fl);
  }
  if (uTheme > 0.5 && uTheme < 1.5 && uFrame > 0.5) {   // 舱载 HUD：圆角屏 + 金属边框 + 四角螺栓 + 上下接口，屏幕底色更深、扫描线更重
    vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0), hb = vec2(uAspect, 1.0) * 0.5, ap = abs(p);
    float rad = 0.08; vec2 qq = ap - hb + rad; float sd = length(max(qq, 0.0)) + min(max(qq.x, qq.y), 0.0) - rad;
    if (sd > 0.0) discard;
    float bez = smoothstep(-0.05, -0.044, sd), lip = exp(-pow((sd + 0.05) / 0.006, 2.0));
    float bolt = smoothstep(0.019, 0.013, length(ap - (hb - vec2(0.085))));
    float tab = step(ap.x, 0.16) * step(hb.y - 0.06, ap.y);
    vec3 metal = mix(vec3(0.20, 0.24, 0.30), vec3(0.42, 0.47, 0.54), smoothstep(-0.05, 0.0, sd) * 0.6 + 0.4 * step(0.0, p.y));
    vec3 scr = mix(vec3(0.015, 0.035, 0.06), c.rgb, c.a) * (0.82 + 0.18 * sin(vUv.y * 420.0)) + vec3(0.05, 0.12, 0.16) * (1.0 - c.a) * smoothstep(0.6, 0.0, length(p / hb));
    vec3 o = mix(scr, metal, max(bez, tab * 0.85));
    o = mix(o, vec3(0.75, 0.8, 0.86), bolt) + vec3(0.45, 0.9, 1.0) * lip * 0.6;
    gl_FragColor = vec4(o, uAlpha * max(max(bez, tab), mix(0.9, 1.0, c.a)));
  }
  if (uTheme > 1.5 && uTheme < 2.5 && uFrame > 0.5) {   // 裱好的书画（书院场景）：宣纸心 + 青绫边 + 两端木轴；横幅 = 手卷（轴在左右），竖幅 = 立轴（轴在上下）
    vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0), hb = vec2(uAspect, 1.0) * 0.5, ap = abs(p);
    bool hand = uAspect > 1.25; float ax = hand ? ap.x : ap.y, ah = hand ? hb.x : hb.y, cx2 = hand ? ap.y : ap.x, ch = hand ? hb.y : hb.x;
    float rw = min(0.045, ah * 0.045), sw = 0.03, mg = 0.022;
    float roll = step(ah - rw, ax);
    if (roll < 0.5 && cx2 > ch - mg) discard;
    float silk = max(step(ah - rw - sw, ax), step(ch - mg - 0.02, cx2));
    float fib = fract(sin(dot(floor(vUv * vec2(520.0 * uAspect, 520.0)), vec2(12.9898, 78.233))) * 43758.5453);
    vec3 paper = vec3(0.79, 0.73, 0.60) - 0.045 * fib - 0.07 * smoothstep(0.55, 1.0, length(p / hb));   // 颜色都是线性值
    vec3 cc = c.rgb; float L = dot(cc, vec3(0.299, 0.587, 0.114));
    cc *= mix(1.0, 0.18, smoothstep(0.3, 0.7, L));                     // 原来给深色屏画的浅色字 → 压成墨色
    cc = mix(vec3(L * 0.55), cc, smoothstep(0.3, 0.5, c.a));            // 半透明的底色块 → 淡墨，不带色
    vec3 o = mix(paper, cc, c.a);
    vec3 silkC = vec3(0.12, 0.19, 0.16) * (0.93 + 0.07 * sin((p.x + p.y) * 160.0) * sin((p.x - p.y) * 160.0));
    float edge = exp(-pow((max(ax - (ah - rw - sw), cx2 - (ch - mg - 0.02))) / 0.003, 2.0));   // 绫和画心之间一道细线（隔水）
    o = mix(o, silkC, silk) * (1.0 - 0.5 * edge);
    float rim = min(ah - ax, (ch - mg) - cx2); o *= 1.0 - 0.55 * (1.0 - smoothstep(0.0, 0.008, rim)) * (1.0 - roll);   // 绫的外缘一道墨线：和后面的纸墙分开
    if (roll > 0.5) { float u = (ax - (ah - rw)) / rw; vec3 wood = vec3(0.04, 0.018, 0.008) * (0.55 + 0.75 * sin(3.14159 * clamp(u * 0.9 + 0.05, 0.0, 1.0)));
      o = cx2 > ch - mg * 0.6 ? vec3(0.35, 0.49, 0.38) * (0.6 + 0.5 * sin(3.14159 * u)) : wood; }   // 轴头：青玉
    gl_FragColor = vec4(o, uAlpha);
  }
  if (uTheme > 3.5 && uTheme < 4.5 && uFrame > 0.5) {   // 交易终端显示器（金融团队 · 交易大厅）：黑色窄边框 + 宽一点的下巴 + 一颗琥珀色电源灯 + 极细的扫描线 + 近乎全黑的屏，琥珀 / 绿 / 红字跳出来；不闪、不撕裂
    vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0), hb = vec2(uAspect, 1.0) * 0.5, ap = abs(p);
    float rad = 0.022; vec2 qq = ap - hb + rad; float sd = length(max(qq, 0.0)) + min(max(qq.x, qq.y), 0.0) - rad;
    if (sd > 0.0) discard;
    float fw = 0.03, chin = step(p.y, -hb.y + 0.055);
    float frm = max(smoothstep(-fw - 0.002, -fw, sd), chin);
    vec3 bez = mix(vec3(0.035, 0.037, 0.045), vec3(0.10, 0.105, 0.12), 0.35 + 0.65 * smoothstep(-fw, 0.0, sd)) * (1.0 + 0.25 * step(0.0, p.y));
    float led = smoothstep(0.011, 0.005, length(p - vec2(hb.x - 0.07, -hb.y + 0.026)));
    float lip = exp(-pow((sd + fw + 0.003) / 0.0025, 2.0)) * (1.0 - chin);
    vec3 scr = mix(vec3(0.006, 0.007, 0.010), c.rgb, c.a);
    scr *= 0.93 + 0.07 * sin(vUv.y * 760.0);
    scr += vec3(0.9, 0.95, 1.0) * 0.028 * exp(-pow((p.x * 0.35 - p.y + 0.22) * 5.0, 2.0)) * (1.0 - c.a * 0.7);
    vec3 o = mix(scr, bez, frm) + uTint * lip * 0.35 + vec3(1.0, 0.6, 0.0) * led * 1.6;
    gl_FragColor = vec4(o, uAlpha * max(frm, mix(0.975, 1.0, c.a)));
  }
  if (uTheme > 4.5 && uTheme < 5.5 && uFrame > 0.5) {   // 实验室仪器屏（基因团队 · 基因实验室）：白色注塑外壳（圆角、上亮下暗）+ 深色玻璃屏（极淡的青色底光）+ 底边一道青绿状态灯条 + 右上角一颗绿色运行灯；不闪、不撕裂、没有扫描线
    vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0), hb = vec2(uAspect, 1.0) * 0.5, ap = abs(p);
    float rad = 0.07; vec2 qq = ap - hb + rad; float sd = length(max(qq, 0.0)) + min(max(qq.x, qq.y), 0.0) - rad;
    if (sd > 0.0) discard;
    float fw = 0.042, chin = step(p.y, -hb.y + 0.075);
    float frm = max(smoothstep(-fw - 0.003, -fw, sd), chin);
    vec3 shell = mix(vec3(0.70, 0.76, 0.76), vec3(0.88, 0.91, 0.90), 0.45 + 0.55 * clamp(p.y / hb.y * 0.5 + 0.5, 0.0, 1.0)) * (0.92 + 0.08 * smoothstep(-fw, 0.0, sd));
    float bar = chin * step(ap.x, hb.x * 0.62) * smoothstep(0.012, 0.004, abs(p.y + hb.y - 0.038));
    float led = smoothstep(0.012, 0.005, length(p - vec2(hb.x - 0.05, hb.y - 0.022)));
    float lip = exp(-pow((sd + fw + 0.003) / 0.003, 2.0)) * (1.0 - chin);
    vec3 scr = mix(vec3(0.012, 0.03, 0.035), c.rgb, c.a);
    scr += vec3(0.02, 0.07, 0.07) * (1.0 - c.a) * smoothstep(0.75, 0.0, length(p / hb));
    scr += vec3(0.9, 1.0, 1.0) * 0.03 * exp(-pow((p.x * 0.4 - p.y + 0.2) * 5.0, 2.0)) * (1.0 - c.a * 0.7);
    vec3 o = mix(scr, shell, frm) + uTint * lip * 0.25;
    o = mix(o, uTint * 1.25 + 0.15, bar * (0.75 + 0.25 * sin(uTime * 1.6 + uSeed * 6.0))) + vec3(0.25, 1.0, 0.45) * led * 1.2;
    gl_FragColor = vec4(o, uAlpha * max(frm, mix(0.975, 1.0, c.a)));
  }
  if (uTheme > 5.5 && uFrame > 0.5) {   // 游戏引擎窗口（游戏工作室 · Game Studio）：Unity 编辑器的深灰窗口 —— 外框 #232323、顶上一条应用栏黑的标题条 + 左边一个选中蓝的标签页、右上三个小点；屏底 #262626；不闪、不撕裂、没有扫描线
    vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0), hb = vec2(uAspect, 1.0) * 0.5, ap = abs(p);
    float rad = 0.018; vec2 qq = ap - hb + rad; float sd = length(max(qq, 0.0)) + min(max(qq.x, qq.y), 0.0) - rad;
    if (sd > 0.0) discard;
    float fw = 0.022, bar = step(hb.y - 0.05, p.y);
    float frm = smoothstep(-fw - 0.002, -fw, sd);
    float tab = bar * step(-hb.x + 0.03, p.x) * step(p.x, -hb.x + 0.03 + uAspect * 0.3) * step(p.y, hb.y - 0.012);
    float tabLine = tab * step(hb.y - 0.02, p.y);
    float dots = 0.0; for (int i = 0; i < 3; i++) dots += smoothstep(0.008, 0.004, length(p - vec2(hb.x - 0.04 - float(i) * 0.028, hb.y - 0.026)));
    vec3 scr = mix(vec3(0.021, 0.021, 0.023), c.rgb, c.a);   // 颜色都是线性值：#282828 ≈ 0.021、#191919 ≈ 0.010、#383838 ≈ 0.040、选中蓝 #4D9BE6 ≈ (0.074, 0.33, 0.79)
    scr += vec3(0.9, 0.95, 1.0) * 0.012 * exp(-pow((p.x * 0.35 - p.y + 0.2) * 5.0, 2.0)) * (1.0 - c.a * 0.7);
    vec3 o = mix(scr, vec3(0.010), bar);
    o = mix(o, vec3(0.040), tab); o = mix(o, vec3(0.074, 0.33, 0.79), tabLine); o += vec3(0.3) * dots * bar;
    o = mix(o, vec3(0.017) * (0.9 + 0.3 * smoothstep(-fw, 0.0, sd)), frm);
    o += uTint * exp(-pow((sd + fw + 0.002) / 0.002, 2.0)) * 0.3;
    gl_FragColor = vec4(o, uAlpha * max(max(frm, bar), mix(0.975, 1.0, c.a)));
  }
  if (uTheme > 2.5 && uTheme < 3.5 && uFrame > 0.5) {   // 木框玻璃（云端浮岛）：圆角胡桃木框（顺着边走的木纹）+ 黄铜内线 + 四角黄铜片 + 深青玻璃 + 一道斜向反光；没有扫描线、不闪
    vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0), hb = vec2(uAspect, 1.0) * 0.5, ap = abs(p);
    float rad = 0.06; vec2 qq = ap - hb + rad; float sd = length(max(qq, 0.0)) + min(max(qq.x, qq.y), 0.0) - rad;
    if (sd > 0.0) discard;
    float fw = 0.052, frm = smoothstep(-fw - 0.003, -fw, sd), lip = exp(-pow((sd + fw + 0.004) / 0.0045, 2.0));
    float along = (hb.x - ap.x < hb.y - ap.y) ? p.y : p.x;
    float grain = 0.5 + 0.5 * sin(sd * 520.0 + sin(along * 11.0 + uSeed * 6.0) * 1.6 + sin(along * 37.0) * 0.4);   // 木纹顺着框走
    vec3 wood = mix(vec3(0.30, 0.18, 0.10), vec3(0.47, 0.30, 0.17), grain) * (0.8 + 0.35 * smoothstep(-fw, 0.0, sd) * step(0.0, p.y) + 0.12 * smoothstep(-fw, -fw * 0.4, sd));
    float cap = step(hb.x - 0.13, ap.x) * step(hb.y - 0.13, ap.y) * step(sd, -0.008);
    vec3 scr = mix(vec3(0.03, 0.09, 0.12), c.rgb, c.a);
    scr += vec3(0.03, 0.07, 0.08) * (1.0 - c.a) * smoothstep(0.7, 0.0, length(p / hb));
    scr += vec3(1.0, 0.95, 0.85) * 0.045 * exp(-pow((p.x * 0.45 - p.y + 0.15) * 6.0, 2.0)) * (1.0 - c.a * 0.6);   // 玻璃反光
    vec3 o = mix(scr, wood, frm);
    o = mix(o, vec3(0.86, 0.68, 0.36), max(lip * 0.85, cap * frm));
    gl_FragColor = vec4(o, uAlpha * max(frm, mix(0.965, 1.0, c.a)));   // 实物玻璃屏：几乎不透（亮天空前也一眼可读），只透一点点
  }
}`;

const tex = (cv) => { const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
const canvas = (w, h) => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; return cv; };

// ---------- 屏幕主题（场景接口 screen：字体 / 配色 / 边框 / 漂不漂 / 投影光柱）----------
// 全息屏、超大屏（mega3d）、流水线大屏（main.js）都从这里取字体和颜色；setScreenTheme() 换主题时就地改、通知大家重画。
const FONT = { ...FONT0 };
const MC0 = { cyan: '#7af0ff', pink: '#ff4fa8', yellow: '#ffd24a', green: '#5dffa0', violet: '#b48cff', white: '#f2f8ff', red: '#ff5a6a', orange: '#ff9a4a', blue: '#6aa0ff', dim: 'rgba(190,205,255,.62)' };
const PIPE0 = { bg: ['#0c1438', '#070a1e'], grid: 'rgba(80,120,255,.12)', title: '#7af0ff', box: 'rgba(40,60,140,.45)', rail: '#3d6bff', card: '#fff4d8' };
const FRAME_ID = f => ({ hud: 1, scroll: 2, wood: 3, terminal: 4, instrument: 5, engine: 6 })[f] || 0;   // uTheme：0 全息 / 1 舱载 HUD / 2 卷轴（书院）/ 3 木框玻璃（浮岛）/ 4 交易终端（金融团队）/ 5 实验室仪器屏（基因团队）
export const SCREEN = { font: FONT, MC: { ...MC0 }, pipe: { ...PIPE0 }, hud: false, bob: 1, beams: true, chips: true };
const SCREEN_SUBS = new Set(), ALLH = [], BEAMS = [];
export function onScreenTheme(fn) { SCREEN_SUBS.add(fn); }
export function setScreenTheme(th) {
  th = th || {};
  Object.assign(FONT, FONT0, th.font || {}); Object.assign(C, C0, th.C || {}); Object.assign(SCREEN.MC, MC0, th.MC || th.C || {}); Object.assign(SCREEN.pipe, PIPE0, th.pipe || {});
  SCREEN.hud = th.frame === 'hud'; SCREEN.frame = th.frame || ''; SCREEN.bob = th.bob ?? 1; SCREEN.beams = th.beams ?? true; SCREEN.chips = th.chips ?? true;
  for (const m of HOLO_MATS) m.uniforms.uTheme.value = FRAME_ID(SCREEN.frame);
  for (const b of BEAMS) b.visible = SCREEN.beams;
  for (const H of ALLH) H.retheme();
  for (const f of SCREEN_SUBS) f(SCREEN);
}
// 所有全息屏材质登记在这里：场景切换改调子时（tone.js）就地改混合方式和 uDay，不重建
const HOLO_MATS = new Set();
onTone(() => { const add = holoAdditive(); for (const m of HOLO_MATS) { m.blending = add ? THREE.AdditiveBlending : THREE.NormalBlending; m.uniforms.uDay.value = add ? 0 : 1; } });
export function holoMaterial(night, o = {}) {
  const m = makeHoloMat(night, o); HOLO_MATS.add(m); m.addEventListener('dispose', () => HOLO_MATS.delete(m)); return m;
}
function makeHoloMat(night, o) {
  return new THREE.ShaderMaterial({
    vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: night ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: {
      map: { value: o.map || null }, map2: { value: o.map2 || o.map || null }, map3: { value: null }, uWork: { value: 0 }, uScrollL: { value: 0 }, uLines: { value: 48 }, uVis: { value: 15 }, uType: { value: 1 }, uTypeRow: { value: 0 }, uBump: { value: 0 }, uMode: { value: o.mode || 0 }, uMix: { value: 0 }, uTime: { value: 0 }, uAlpha: { value: 1 },
      uSeed: { value: o.seed ?? Math.random() }, uAspect: { value: o.aspect || 1.6 }, uScroll: { value: 0 }, uHead: { value: o.head || 0 }, uFrame: { value: o.frame ?? 1 },
      uTheme: { value: FRAME_ID(SCREEN.frame) }, uDay: { value: night ? 0 : 1 }, uDepth: { value: o.depth ?? .035 }, uTint: { value: new THREE.Color(o.tint || '#7af0ff') }, uRect: { value: new THREE.Vector4(...(o.rect || [0, 0, 1, 1])) },
    },
  });
}

// ---------- 内容画法（全部英文；亮色画在透明底上，底色由着色器给） ----------
const C0 = { cyan: '#7af0ff', pink: '#ff4fa8', yellow: '#ffd24a', green: '#5dffa0', violet: '#b48cff', white: '#f2f8ff', red: '#ff4a5a', orange: '#ff9a4a', blue: '#6aa0ff' };
const C = { ...C0 };
export { C as HC, FONT as HFONT, head as holoHead };   // 团队包（teams/*-screens.js）画自己的屏幕内容时用同一套配色、字体、标题栏
// —— 团队包的屏幕内容（行业皮肤）：每个工位的画法 / Cici 那块的线稿→彩稿 / Eva 那块的滚动代码，换团队时整套换 ——
const TEAM_SCR = { draw: {}, cici: null, code: null, codeHead: null, tint: {}, nodes: null };
export function setScreenTeam(o) {
  TEAM_SCR.draw = o?.draw || {}; TEAM_SCR.cici = o?.cici || null; TEAM_SCR.code = o?.code || null; TEAM_SCR.codeHead = o?.codeHead || null; TEAM_SCR.tint = o?.tint || {};
  for (const HL of ALLH) { for (const P of HL.all) { if (P.key !== 'cici' && P.key !== 'eva') P.draw = TEAM_SCR.draw[P.key] || DRAW[P.key] || DRAW.advisor; P.mat.uniforms.uTint.value.set(TEAM_SCR.tint[P.key] || P.tint); P.cm.uniforms.uTint.value.set(TEAM_SCR.tint[P.key] || P.tint); } HL.retheme(); }
}
// 团队数据变了（比如金融团队拿到一次新的分析结果）：只重画 Cici / Eva 那两块静态纹理，其余按刷新率自己会重画
export function redrawStatic() { for (const HL of ALLH) HL.restatic(); }
const drawCiciT = (c, W, H, col) => (TEAM_SCR.cici || drawCici)(c, W, H, col), drawCodeT = (c, W, H) => (TEAM_SCR.code || drawCode)(c, W, H), drawCodeHeadT = (c, W, H) => (TEAM_SCR.codeHead || drawCodeHead)(c, W, H);
function head(c, W, H, title, right, col) {
  const s = H * .12; c.font = `700 ${s}px ${FONT.cond}`; c.textBaseline = 'middle'; c.textAlign = 'left'; c.fillStyle = col; c.fillText(title, W * .045, s * .85);
  if (right) { c.font = `600 ${s * .7}px ${FONT.mono}`; c.textAlign = 'right'; c.fillStyle = C.white; c.fillText(right, W * .955, s * .85); c.textAlign = 'left'; }
  c.fillStyle = col; c.globalAlpha = .6; c.fillRect(W * .045, s * 1.6, W * .91, 3); c.globalAlpha = 1;
  return s * 1.9;
}
function heart(c, x, y, r) { c.beginPath(); c.moveTo(x, y + r * .9); c.bezierCurveTo(x - r * 1.5, y, x - r, y - r * 1.2, x, y - r * .4); c.bezierCurveTo(x + r, y - r * 1.2, x + r * 1.5, y, x, y + r * .9); c.fill(); }
const fmtK = n => n >= 1000 ? (n / 1000).toFixed(1) + 'k' : String(n);

export const DRAW = {
  // Dodo：派活图（中心 Dodo，连线到各岗位；当前派出的线上有亮点在跑）
  dodo(c, W, H, s) {
    const y0 = head(c, W, H, 'DISPATCH', `RUNNING ${s.running}/3`, C.orange);
    const cx = W * .5, cy = y0 + (H - y0) * .5, R = (H - y0) * .38;
    const nodes = [['Mireya', C.blue], ['Cici', C.pink], ['Dot', C.green], ['Eva', C.cyan], ['Mr. Grey', C.violet], ['Hilly', C.yellow]];
    nodes.forEach(([n, col], i) => {
      const a = -Math.PI * .5 + (i - 2.5) * .52, x = cx + Math.cos(a) * R * 1.9, y = cy + Math.sin(a) * R * .2 + (i % 2 ? R * .55 : -R * .1) + R * .3;
      const on = s.active.includes(n);
      c.strokeStyle = on ? col : 'rgba(180,200,255,.35)'; c.lineWidth = on ? 5 : 3; c.setLineDash(on ? [] : [8, 8]); c.beginPath(); c.moveTo(cx, cy); c.lineTo(x, y); c.stroke(); c.setLineDash([]);
      if (on) { const u = (s.t * .9 + i * .23) % 1; c.fillStyle = C.white; c.beginPath(); c.arc(cx + (x - cx) * u, cy + (y - cy) * u, 7, 0, TAU); c.fill(); }
      c.fillStyle = on ? col : 'rgba(150,170,220,.5)'; c.beginPath(); c.arc(x, y, 15, 0, TAU); c.fill();
      c.font = `600 ${H * .065}px ${FONT.sans}`; c.textAlign = 'center'; c.fillStyle = C.white; c.fillText(n, x, y + 34); c.textAlign = 'left';
    });
    c.fillStyle = C.orange; c.beginPath(); c.roundRect(cx - 52, cy - 30, 104, 60, 14); c.fill();
    c.fillStyle = '#1b1422'; c.font = `700 ${H * .08}px ${FONT.cond}`; c.textAlign = 'center'; c.fillText('DODO', cx, cy + 3); c.textAlign = 'left';
    c.font = `600 ${H * .055}px ${FONT.mono}`; c.fillStyle = C.white; c.fillText(`QUEUE ${s.queue}  ·  ONE TASK, ONE AGENT`, W * .045, H * .94);
  },
  // Mireya：分镜卡（6 格，当前一格高亮）
  mireya(c, W, H, s) {
    const y0 = head(c, W, H, 'STORYBOARD · EP9', `SC ${String(s.card + 1).padStart(2, '0')}/12`, C.blue);
    const cw = (W * .91 - 2 * 14) / 3, ch = (H - y0 - H * .06 - 14) / 2;
    const tones = [C.yellow, C.pink, C.green, C.blue, C.yellow, C.orange];
    for (let i = 0; i < 6; i++) {
      const x = W * .045 + (i % 3) * (cw + 14), y = y0 + 8 + Math.floor(i / 3) * (ch + 14), cur = i === s.card % 6;
      c.strokeStyle = cur ? C.white : tones[i]; c.lineWidth = cur ? 6 : 3; c.globalAlpha = cur ? 1 : .75; c.strokeRect(x, y, cw, ch);
      c.fillStyle = tones[i]; c.globalAlpha = cur ? .5 : .18; c.fillRect(x + 3, y + 3, cw - 6, ch - 6); c.globalAlpha = 1;
      // 小人剪影 + 镜头框
      c.fillStyle = C.white; c.fillRect(x + cw * (.3 + (i % 3) * .08), y + ch * .32, cw * .22, ch * .36);
      c.strokeStyle = C.white; c.lineWidth = 2; c.strokeRect(x + cw * .1, y + ch * .14, cw * .8, ch * .66);
      c.font = `700 ${ch * .2}px ${FONT.mono}`; c.fillStyle = cur ? C.white : tones[i]; c.fillText(String(i + 1).padStart(2, '0'), x + 8, y + ch * .92);
    }
  },
  // Dot：三轨波形 + 节拍灯 + 播放头
  diandian(c, W, H, s) {
    const y0 = head(c, W, H, 'MIX · 128 BPM', s.err ? 'CLIP −0.3 dB' : 'EP9 · CUE 3', s.err ? C.red : C.green);
    const lanes = [['DRUMS', C.green], ['MELODY', C.cyan], ['SFX', C.pink]], lh = (H - y0 - H * .2) / 3;
    lanes.forEach(([n, col], k) => {
      const y = y0 + 8 + k * lh + lh / 2; c.font = `600 ${H * .05}px ${FONT.mono}`; c.fillStyle = col; c.fillText(n, W * .045, y - lh * .32);
      c.strokeStyle = col; c.lineWidth = 3; c.beginPath();
      for (let x = W * .2; x < W * .955; x += 4) { const p = x / W * 26 + k * 3; const a = (Math.sin(p * 2.3) * .5 + Math.sin(p * 5.1 + s.t * 2) * .3 + Math.sin(p * 11) * .2) * (k === 0 ? Math.exp(-((p * 2) % 3)) * 1.4 : 1); const amp = lh * .38 * Math.min(1, Math.abs(a) + .08); c.moveTo(x, y - amp); c.lineTo(x, y + amp); }
      c.stroke();
    });
    const ph = W * .2 + (W * .755) * ((s.t * .25) % 1); c.fillStyle = s.err ? C.red : C.white; c.fillRect(ph - 2, y0, 4, lh * 3 + 8);
    const beat = Math.floor(s.t * 128 / 60) % 4;
    for (let i = 0; i < 4; i++) { c.fillStyle = i === beat ? C.yellow : 'rgba(255,210,74,.25)'; c.beginPath(); c.arc(W * .07 + i * 40, H * .9, 12, 0, TAU); c.fill(); }
    c.font = `600 ${H * .06}px ${FONT.mono}`; c.fillStyle = C.white; c.fillText(`0${Math.floor(s.t / 60)}:${String(Math.floor(s.t % 60)).padStart(2, '0')}.${Math.floor((s.t % 1) * 10)}`, W * .3, H * .92);
  },
  // Mr. Grey：检查清单逐条打勾（字幕高度一条是叉）
  grey(c, W, H, s) {
    const y0 = head(c, W, H, 'QA CHECKLIST', `${s.ticks}/5`, C.violet);
    const items = ['AI-generated label', '#Claude #opus5.5', 'Cover 4:3 + 9:16', 'Subtitle height', 'Loudness −14 LUFS'];
    const lh = (H - y0 - 10) / 5;
    items.forEach((it, i) => {
      const y = y0 + 6 + i * lh + lh / 2, done = i < s.ticks, bad = i === 3 && done;
      c.strokeStyle = done ? (bad ? C.red : C.green) : 'rgba(200,210,255,.55)'; c.lineWidth = 4; c.strokeRect(W * .05, y - lh * .28, lh * .56, lh * .56);
      if (done) { c.lineWidth = 6; c.lineCap = 'round'; c.beginPath(); if (bad) { c.moveTo(W * .05 + 6, y - lh * .22); c.lineTo(W * .05 + lh * .5, y + lh * .22); c.moveTo(W * .05 + lh * .5, y - lh * .22); c.lineTo(W * .05 + 6, y + lh * .22); } else { c.moveTo(W * .05 + 6, y); c.lineTo(W * .05 + lh * .24, y + lh * .2); c.lineTo(W * .05 + lh * .5, y - lh * .22); } c.stroke(); }
      c.font = `600 ${lh * .42}px ${FONT.sans}`; c.textBaseline = 'middle'; c.fillStyle = bad ? C.red : done ? C.white : 'rgba(220,226,255,.6)'; c.fillText(it, W * .05 + lh * .8, y + 2);
    });
  },
  // SIZE：Token 账本（live：usage.py 的 /usage）—— 今天按 Opus 5.5 标价折算的美元（API 等价，不是扣费）、四类 token、
  //       今天每小时 vs 前 7 天平均每小时、前 7 天每天、今天最花钱的 5 个会话 / 子助手、参谋今天的调用。样片里画一份示意数据。
  size(c, W, H, s) {
    const L = s.led;
    if (!L) {   // 样片 / 静帧：示意
      const y0 = head(c, W, H, 'TOKEN LEDGER', `${s.pct}% OF USUAL`, C.blue);
      c.font = `700 ${H * .2}px ${FONT.cond}`; c.fillStyle = C.white; c.textBaseline = 'alphabetic'; c.fillText('$38.40', W * .045, y0 + H * .22);
      const x0 = W * .045, x1 = W * .955, yb = H * .93, yt = y0 + H * .32;
      for (let i = 0; i < 24; i++) { const v = Math.max(0, Math.sin(i * .5 + 1) * .5 + .5) * (i < 15 ? 1 : 0); c.fillStyle = C.cyan; c.globalAlpha = .8; c.fillRect(x0 + (x1 - x0) * i / 24 + 2, yb - (yb - yt) * v, (x1 - x0) / 24 - 4, (yb - yt) * v); }
      c.globalAlpha = 1; return;
    }
    const F = FONT, fmt$ = n => n == null ? '—' : n >= 1000 ? '$' + (n / 1000).toFixed(1) + 'k' : n >= 100 ? '$' + n.toFixed(0) : '$' + n.toFixed(2);
    const fmtT = n => n >= 1e9 ? (n / 1e9).toFixed(2) + 'B' : n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1) + 'k' : String(n || 0);
    const fit = (t, w) => { t = String(t || ''); if (c.measureText(t).width <= w) return t; const a = [...t]; while (a.length > 1 && c.measureText(a.join('') + '…').width > w) a.pop(); return a.join('') + '…'; };
    const r = L.ratio, rc = r == null ? C.white : r >= 1.5 ? C.red : r >= 1.1 ? C.yellow : C.green, X = W * .04, R = W * .96;
    c.textBaseline = 'alphabetic'; c.textAlign = 'left';
    // 头
    c.font = `700 ${H * .062}px ${F.cond}`; c.fillStyle = C.blue; c.fillText('TOKEN LEDGER · TODAY', X, H * .088); const tw_ = c.measureText('TOKEN LEDGER · TODAY').width;
    c.font = `600 ${H * .03}px ${F.mono}`; c.fillStyle = 'rgba(210,222,255,.7)'; c.textAlign = 'right'; c.fillText(fit('API-EQUIVALENT @ OPUS 5.5 LIST PRICE · NOT BILLED', R - X - tw_ - 24), R, H * .085); c.textAlign = 'left';
    c.fillStyle = C.blue; c.globalAlpha = .5; c.fillRect(X, H * .105, R - X, 2); c.globalAlpha = 1;
    // 大数字 + 相对平常
    c.font = `700 ${H * .16}px ${F.cond}`; c.fillStyle = C.white; c.fillText(fmt$(L.usd), X, H * .265);
    c.font = `700 ${H * .056}px ${F.cond}`; c.fillStyle = rc; c.fillText(r == null ? 'NO 7-DAY HISTORY YET' : `${r.toFixed(2)}× USUAL BY NOW`, X, H * .335);
    c.font = `600 ${H * .027}px ${F.mono}`; c.fillStyle = 'rgba(210,222,255,.72)'; c.fillText(fit(`7-day avg by ${L.clock} ${fmt$(L.avg7_sofar)} · day ${fmt$(L.avg7)}`, W * .47 - X - 14), X, H * .375);
    // 四类
    const by = L.usd_by || {}, tk = L.tok || {}, cats = [['INPUT', tk.input, by.input, C.blue], ['OUTPUT', tk.output, by.output, C.pink], ['CACHE WRITE', tk.write, by.write, C.yellow], ['CACHE READ', tk.read, by.read, C.cyan]];
    const cx = W * .47, cw = R - cx, mx = Math.max(.01, ...cats.map(k => k[2] || 0));
    cats.forEach(([n, t, u, col], i) => {
      const y = H * (.15 + i * .062);
      c.font = `700 ${H * .036}px ${F.cond}`; c.fillStyle = col; c.fillText(n, cx, y);
      c.font = `600 ${H * .032}px ${F.mono}`; c.fillStyle = C.white; c.textAlign = 'right'; c.fillText(`${fmtT(t)} tok  ${fmt$(u)}`, R, y); c.textAlign = 'left';
      c.fillStyle = 'rgba(255,255,255,.12)'; c.fillRect(cx, y + H * .01, cw, H * .012); c.fillStyle = col; c.fillRect(cx, y + H * .01, cw * (u || 0) / mx, H * .012);
    });
    // 每小时：今天（柱）vs 前 7 天平均（线）
    const gy0 = H * .43, gy1 = H * .66, gx0 = X, gx1 = W * .64, hs = L.hours || [], ha = L.hours_avg7 || [], hm = Math.max(.01, ...hs, ...ha), bw = (gx1 - gx0) / 24;
    c.font = `700 ${H * .032}px ${F.cond}`; c.fillStyle = 'rgba(210,222,255,.8)'; c.fillText('PER HOUR · BARS TODAY · LINE 7-DAY AVG', gx0, gy0 - H * .012);
    for (let i = 0; i < 24; i++) { const v = (hs[i] || 0) / hm; c.fillStyle = i === L.hour ? C.yellow : C.cyan; c.globalAlpha = i > L.hour ? .2 : .85; c.fillRect(gx0 + i * bw + 1.5, gy1 - (gy1 - gy0) * v, bw - 3, (gy1 - gy0) * v + 1); }
    c.globalAlpha = 1; c.strokeStyle = C.orange; c.lineWidth = 3; c.beginPath(); for (let i = 0; i < 24; i++) { const x = gx0 + i * bw + bw / 2, y = gy1 - (gy1 - gy0) * (ha[i] || 0) / hm; i ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke();
    c.font = `600 ${H * .024}px ${F.mono}`; c.fillStyle = 'rgba(210,222,255,.55)'; for (const h of [0, 6, 12, 18]) c.fillText(String(h).padStart(2, '0'), gx0 + h * bw, gy1 + H * .03);
    // 前 7 天每天 + 今天
    const wk = [...(L.week || []), { day: 'today', usd: L.usd, today: true }], wx0 = W * .68, wm = Math.max(.01, ...wk.map(w => w.usd || 0)), ww = (R - wx0) / wk.length;
    c.font = `700 ${H * .032}px ${F.cond}`; c.fillStyle = 'rgba(210,222,255,.8)'; c.fillText('LAST 7 DAYS + TODAY', wx0, gy0 - H * .012);
    wk.forEach((w, i) => { const v = (w.usd || 0) / wm; c.fillStyle = w.today ? rc : C.violet; c.globalAlpha = w.today ? 1 : .75; c.fillRect(wx0 + i * ww + 2, gy1 - (gy1 - gy0) * v, ww - 4, (gy1 - gy0) * v + 1); c.globalAlpha = 1;
      c.font = `600 ${H * .022}px ${F.mono}`; c.fillStyle = 'rgba(210,222,255,.6)'; c.textAlign = 'center'; c.fillText(w.today ? 'NOW' : w.day.slice(8), wx0 + i * ww + ww / 2, gy1 + H * .03); c.textAlign = 'left'; });
    if (L.avg7) { const y = gy1 - (gy1 - gy0) * L.avg7 / wm; c.strokeStyle = 'rgba(255,255,255,.7)'; c.setLineDash([6, 5]); c.lineWidth = 2; c.beginPath(); c.moveTo(wx0, y); c.lineTo(R, y); c.stroke(); c.setLineDash([]); }
    // 前 5
    const ty = H * .735; c.font = `700 ${H * .034}px ${F.cond}`; c.fillStyle = C.blue; c.fillText('TOP SPENDERS TODAY · SESSION › SUBAGENT', X, ty);
    (L.top || []).slice(0, 5).forEach((x, i) => {
      const y = ty + H * (.04 + i * .038);
      c.font = `700 ${H * .03}px ${F.mono}`; c.fillStyle = C.yellow; c.fillText(`${i + 1}`, X, y);
      c.font = `600 ${H * .032}px ${F.sans}`; c.fillStyle = C.white; c.fillText(fit(x.title + (x.agent ? '  ›  ' + x.agent : ''), W * .56), X + W * .03, y);
      c.font = `600 ${H * .028}px ${F.mono}`; c.fillStyle = 'rgba(210,222,255,.6)'; c.fillText(fit(x.proj || '', W * .12), W * .63, y);
      c.fillStyle = C.white; c.textAlign = 'right'; c.fillText(`${fmt$(x.usd)} · ${Math.round(x.share * 100)}%`, R, y); c.textAlign = 'left';
    });
    if (!(L.top || []).length) { c.font = `600 ${H * .03}px ${F.mono}`; c.fillStyle = 'rgba(210,222,255,.6)'; c.fillText('nothing yet today · idle office burns 0 tokens', X + W * .03, ty + H * .045); }
    // 参谋
    c.font = `600 ${H * .03}px ${F.mono}`; c.fillStyle = C.green; c.fillText(fit('ADVISORS TODAY  ' + (L.adv || '—'), R - X), X, H * .965);
  },
  // Hilly：手机发布页（缩略图、点赞数、定时、需要老板钥匙）
  xiaoshan(c, W, H, s) {
    c.strokeStyle = C.yellow; c.lineWidth = 6; c.beginPath(); c.roundRect(10, 10, W - 20, H - 20, 34); c.stroke();
    c.fillStyle = C.yellow; c.beginPath(); c.roundRect(W / 2 - 40, 22, 80, 12, 6); c.fill();
    c.font = `700 ${W * .1}px ${FONT.cond}`; c.fillStyle = C.yellow; c.fillText('PUBLISH', 34, 80);
    c.strokeStyle = C.white; c.lineWidth = 3; c.strokeRect(34, 104, W - 68, H * .3); c.fillStyle = 'rgba(255,79,168,.35)'; c.fillRect(37, 107, W - 74, H * .3 - 6);
    c.fillStyle = C.white; c.beginPath(); c.moveTo(W / 2 - 18, 104 + H * .15 - 24); c.lineTo(W / 2 - 18, 104 + H * .15 + 24); c.lineTo(W / 2 + 24, 104 + H * .15); c.fill();
    const yy = 104 + H * .3 + 54;
    c.fillStyle = C.pink; heart(c, 50, yy - 6, 18); c.font = `700 ${W * .13}px ${FONT.cond}`; c.fillStyle = C.white; c.fillText(fmtK(s.likes), 80, yy + 8);
    c.font = `600 ${W * .06}px ${FONT.mono}`; c.fillStyle = C.cyan; c.fillText('FRI 13:00', 34, yy + 62);
    c.fillStyle = 'rgba(255,74,90,.3)'; c.beginPath(); c.roundRect(34, H - 110, W - 68, 66, 16); c.fill(); c.strokeStyle = C.red; c.lineWidth = 3; c.stroke();
    c.font = `700 ${W * .065}px ${FONT.sans}`; c.fillStyle = C.white; c.textAlign = 'center'; c.fillText('🔒 BOSS KEY', W / 2, H - 70); c.textAlign = 'left';
  },
  // Bully：渲染进度
  bully(c, W, H, s) {
    const y0 = head(c, W, H, s.title || 'RENDER · EP8', 'zzz', C.violet);
    c.strokeStyle = C.violet; c.lineWidth = 4; c.strokeRect(W * .05, y0 + 18, W * .9, H * .2);
    c.fillStyle = C.violet; c.fillRect(W * .05 + 6, y0 + 24, (W * .9 - 12) * s.pct / 100, H * .2 - 12);
    c.font = `700 ${H * .2}px ${FONT.cond}`; c.fillStyle = C.white; c.fillText(`${s.pct.toFixed(0)}%`, W * .05, H * .8);
    c.font = `600 ${H * .09}px ${FONT.mono}`; c.fillStyle = C.green; c.textAlign = 'right'; c.fillText(s.sub || `FRAME ${s.frame}/4800`, W * .95, H * .78); c.textAlign = 'left';
  },
  // 参谋（外部 AI）：状态牌（干活时着色器叠上它真实输出的滚动文字）
  advisor(c, W, H, s) {   // 2026-10-25 二楼参谋席：说明行字大一号、亮一点
    const col = s.col || C.cyan;
    const y0 = head(c, W, H, `${(s.name || '').toUpperCase()} · ADVISOR`, s.tag || '', col);
    c.textBaseline = 'middle'; c.textAlign = 'left';
    c.font = `700 ${H * .17}px ${FONT.cond}`; c.fillStyle = s.stCol || C.white; c.fillText(s.st || 'STANDING BY', W * .045, y0 + H * .14);
    const lines = [s.l1, s.l2, s.l3].filter(Boolean);
    lines.forEach((l, i) => { c.font = `600 ${H * .088}px ${i === 2 ? FONT.sans : FONT.mono}`; c.fillStyle = i === 2 ? C.white : 'rgba(225,235,255,.95)'; let t = String(l); while (c.measureText(t).width > W * .91 && t.length > 3) t = t.slice(0, -2) + '…'; c.fillText(t, W * .045, y0 + H * (.33 + i * .13)); });
    c.font = `600 ${H * .065}px ${FONT.mono}`; c.fillStyle = 'rgba(200,210,255,.55)'; c.fillText('ADVICE ONLY · DODO DECIDES', W * .045, H * .93);
  },
  // （Evan 的总览屏 2026-10-25 随老板室拆掉：全员状态在上空超大屏的 CREW 栏、流水线在超大屏中央和背墙任务板、等你拍板在超大屏 AWAITING YOU 格 + Dodo 屏顶标题条）
};

// Cici：线稿 / 彩稿两张图（同一构图），着色器里从左上往右下擦过去
export function drawCici(c, W, H, color) {
  const y0 = head(c, W, H, color ? 'VISUALS · EP9 · COLOR v1' : 'VISUALS · EP9 · SKETCH', color ? '✓' : '…', C.pink);
  const ox = W * .1, oy = y0 + 6, w = W * .8, h = H - y0 - 20, sx = w / 360, sy = h / 300;
  c.save(); c.translate(ox, oy); c.scale(sx, sy); c.lineCap = 'round'; c.lineJoin = 'round';
  const line = color ? '#fff6e8' : C.white, lw = color ? 6 : 5;
  if (color) c.globalAlpha = .85;   // 加法混合下不铺底色（铺了会整块发白）
  // 太阳
  c.lineWidth = lw; c.strokeStyle = color ? '#ffb000' : line; c.fillStyle = '#ffd24a'; c.beginPath(); c.arc(300, 60, 34, 0, TAU); if (color) c.fill(); c.stroke();
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; c.beginPath(); c.moveTo(300 + Math.cos(a) * 46, 60 + Math.sin(a) * 46); c.lineTo(300 + Math.cos(a) * 62, 60 + Math.sin(a) * 62); c.stroke(); }
  // 草地
  if (color) { c.fillStyle = '#7ad07a'; c.beginPath(); c.moveTo(0, 300); c.lineTo(0, 262); c.quadraticCurveTo(180, 236, 360, 266); c.lineTo(360, 300); c.fill(); }
  c.strokeStyle = color ? '#2a8a4a' : line; c.beginPath(); c.moveTo(0, 262); c.quadraticCurveTo(180, 236, 360, 266); c.stroke();
  // 方块小人（Dodo）
  c.strokeStyle = line; c.fillStyle = '#d97757'; c.beginPath(); c.roundRect(90, 140, 130, 92, 10); if (color) c.fill(); c.stroke();
  c.fillStyle = line; c.fillRect(122, 162, 14, 30); c.fillRect(174, 162, 14, 30);
  for (const x of [102, 122, 186, 206]) { c.beginPath(); c.moveTo(x, 232); c.lineTo(x, 252); c.stroke(); }
  // 爱心和小花
  const hearts = [[240, 190], [56, 80], [210, 112], [40, 210]];
  for (const [x, y] of hearts) { c.fillStyle = '#ff5a8a'; c.strokeStyle = color ? '#c02a5a' : line; c.beginPath(); c.moveTo(x, y + 14); c.bezierCurveTo(x - 22, y, x - 14, y - 18, x, y - 6); c.bezierCurveTo(x + 14, y - 18, x + 22, y, x, y + 14); if (color) c.fill(); c.lineWidth = lw * .7; c.stroke(); }
  c.restore();
}
// Eva：可滚动的代码（三屏高，V 方向重复）+ 固定标题栏
export function drawCode(c, W, H) {
  const L = ['import { render } from "./film.js";', 'const shots = await load("ep9.json");', 'for (const s of shots) {', '  const f = s.frames;', '  if (f % 24 === 0) push(f);', '  await bully.queue(s);', '}', 'export function audit(clip) {', '  return clip.ok ? "PASS" : "FIX";', '}', '// title card: 3 sec, 1080x1920', 'const card = makeCard("EP9");', 'card.glow = 0.8;', 'qa.check(card);', 'emit("mail", "Build ready");', ''];
  const lh = H / 48; c.font = `600 ${lh * .62}px ${FONT.mono}`; c.textBaseline = 'middle';
  const cols = ['#c8a0ff', '#7af0ff', '#ffd24a', '#9af5c8', '#ff9a6a', '#f2f8ff'];
  for (let i = 0; i < 48; i++) { const y = i * lh + lh / 2, s = L[i % L.length]; c.fillStyle = 'rgba(180,200,255,.45)'; c.fillText(String(i + 1).padStart(3, ' '), W * .03, y); c.fillStyle = cols[(i * 7) % cols.length]; c.fillText(s, W * .13, y); }
}
export function drawCodeHead(c, W, H) {
  c.font = `700 ${H * .5}px ${FONT.cond}`; c.textBaseline = 'middle'; c.fillStyle = C.cyan; c.fillText('BUILD.JS', W * .04, H * .48);
  c.font = `600 ${H * .32}px ${FONT.mono}`; c.fillStyle = C.green; c.textAlign = 'right'; c.fillText('● RUNNING · 0 ERR', W * .96, H * .5); c.textAlign = 'left';
  c.fillStyle = C.cyan; c.globalAlpha = .6; c.fillRect(W * .04, H * .9, W * .92, 4); c.globalAlpha = 1;
}
// 漂浮小图标图集（一张纹理，8 格）
export function iconAtlas() { const cv = canvas(1024, 128); drawIcons(cv.getContext('2d')); return tex(cv); }
function drawIcons(c) {
  c.lineCap = 'round'; c.lineJoin = 'round';
  const at = (i, f) => { c.save(); c.translate(i * 128 + 64, 64); f(); c.restore(); };
  c.lineWidth = 8;
  at(0, () => { c.strokeStyle = C.white; c.strokeRect(-40, -28, 80, 56); c.beginPath(); c.moveTo(-40, -28); c.lineTo(0, 6); c.lineTo(40, -28); c.stroke(); });     // envelope
  at(1, () => { c.fillStyle = C.green; c.beginPath(); c.ellipse(-12, 26, 18, 13, -.3, 0, TAU); c.fill(); c.strokeStyle = C.green; c.beginPath(); c.moveTo(4, 24); c.lineTo(4, -38); c.lineTo(34, -26); c.stroke(); });   // note
  at(2, () => { c.strokeStyle = C.cyan; c.beginPath(); c.moveTo(-14, -30); c.lineTo(-40, 0); c.lineTo(-14, 30); c.moveTo(14, -30); c.lineTo(40, 0); c.lineTo(14, 30); c.stroke(); });   // </>
  at(3, () => { c.strokeStyle = C.green; c.lineWidth = 12; c.beginPath(); c.moveTo(-34, 0); c.lineTo(-8, 26); c.lineTo(36, -26); c.stroke(); });   // check
  at(4, () => { c.fillStyle = C.pink; heart(c, 0, 0, 30); });
  at(5, () => { c.strokeStyle = C.yellow; c.beginPath(); c.arc(0, 0, 34, 0, TAU); c.stroke(); c.font = `700 44px ${FONT.cond}`; c.fillStyle = C.yellow; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('T', 0, 3); });   // token coin
  at(6, () => { c.strokeStyle = C.pink; c.lineWidth = 10; c.beginPath(); c.moveTo(-30, 30); c.lineTo(26, -26); c.stroke(); c.fillStyle = C.yellow; c.beginPath(); c.arc(30, -30, 10, 0, TAU); c.fill(); });   // brush
  at(7, () => { c.fillStyle = C.blue; c.beginPath(); for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k / 10 * TAU, r = k % 2 ? 16 : 38; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.fill(); });   // star
}
export const ICON = { mail: 0, note: 1, code: 2, check: 3, heart: 4, token: 5, brush: 6, star: 7 };

// 邮件弹窗（每封邮件一张小 canvas，开场画一次）
export function drawToast(c, W, H, subject, from, col, gold) {
  c.fillStyle = gold ? 'rgba(255,200,60,.28)' : 'rgba(122,240,255,.14)'; c.beginPath(); c.roundRect(4, 4, W - 8, H - 8, 18); c.fill();
  c.strokeStyle = col; c.lineWidth = 5; c.stroke();
  c.strokeStyle = col; c.lineWidth = 5; c.strokeRect(22, H / 2 - 20, 54, 40); c.beginPath(); c.moveTo(22, H / 2 - 20); c.lineTo(49, H / 2 + 4); c.lineTo(76, H / 2 - 20); c.stroke();
  let px = H * .4; c.font = `700 ${px}px ${FONT.sans}`; while (c.measureText(subject).width > W - 120 && px > 16) { px -= 2; c.font = `700 ${px}px ${FONT.sans}`; }
  c.textBaseline = 'middle'; c.fillStyle = gold ? '#fff2c0' : '#ffffff'; c.fillText(subject, 96, H * .4);
  c.font = `600 ${H * .22}px ${FONT.mono}`; c.fillStyle = col; c.fillText('from ' + from, 96, H * .76);
}

// ---------- 组装 ----------
export function makeHolos(scene, at, { night = true } = {}) {
  const list = {}, all = [];
  const atlas = iconAtlas();
  const beams = [];   // 投影光柱（合并成一个网格）
  const TINT = { dodo: '#ff9a4a', mireya: '#6aa0ff', cici: '#ff4fa8', diandian: '#5dffa0', eva: '#7af0ff', grey: '#b48cff', size: '#6aa0ff', xiaoshan: '#ffd24a', bully: '#b48cff', gpt: '#22d3a6', gemini: '#6f86ff', qwen: '#a45cff', grok: '#c9d1dc' };
  const RATE = { dodo: 10, mireya: 2, diandian: 12, grey: 6, size: 1, xiaoshan: 6, bully: 4, gpt: 2, gemini: 2, qwen: 2, grok: 2 };
  const CHIP = { dodo: 'mail', mireya: 'star', cici: 'brush', diandian: 'note', eva: 'code', grey: 'check', size: 'token', xiaoshan: 'heart', bully: 'star', gpt: 'star', gemini: 'star', qwen: 'star', grok: 'star' };
  let seed = 1;
  for (const [k, [x, y, z, w, h, ry]] of Object.entries(at)) {
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.order = 'YXZ'; g.rotation.y = ry; g.rotation.x = -.26; scene.add(g);   // 面板上沿往后仰一点：正对斜上方的镜头
    const px = k === 'size' ? 1024 : Math.round(Math.min(1024, w * 320)), py = Math.round(px * h / w);   // SIZE 的屏是 Token 账本：字多，给高一点的分辨率（每秒只重画一次）
    let mat, cv, cv2, draw = null;
    if (k === 'cici') {
      cv = canvas(px, py); cv2 = canvas(px, py); drawCici(cv.getContext('2d'), px, py, false); drawCici(cv2.getContext('2d'), px, py, true);
      mat = holoMaterial(night, { map: tex(cv), map2: tex(cv2), mode: 1, tint: TINT[k], aspect: w / h, seed: seed++ * .137 });
    } else if (k === 'eva') {
      cv = canvas(px, py * 3); drawCode(cv.getContext('2d'), px, py * 3); const t1 = tex(cv); t1.wrapT = THREE.RepeatWrapping;
      cv2 = canvas(px, Math.round(py * .16)); drawCodeHead(cv2.getContext('2d'), px, cv2.height);
      mat = holoMaterial(night, { map: t1, map2: tex(cv2), mode: 2, head: .16, rect: [0, 0, 1, 1 / 3], tint: TINT[k], aspect: w / h, seed: seed++ * .137 });
    } else {
      cv = canvas(px, py); mat = holoMaterial(night, { map: tex(cv), tint: TINT[k], aspect: w / h, seed: seed++ * .137 }); draw = DRAW[k] || DRAW.advisor;
    }
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); panel.renderOrder = 5; g.add(panel);
    // 漂浮图标：在面板右上角外侧、往前 0.25（真正的 3D 视差）
    const cm = holoMaterial(night, { map: atlas, tint: TINT[k], frame: 0, depth: 0, rect: [ICON[CHIP[k]] / 8, 0, 1 / 8, 1], seed: seed * .71 });
    const chip = new THREE.Mesh(new THREE.PlaneGeometry(.34, .34), cm); chip.renderOrder = 6; chip.position.set(w / 2 + .05, h / 2 + .12, .25); g.add(chip);
    // 投影光柱：从地上的投影座到面板底边
    if (k !== 'bully') beams.push({ x, z, ry, y1: y - h / 2, w: Math.min(.7, w * .3), col: new THREE.Color(TINT[k]) });
    const P = { key: k, g, panel, mat, chip, cm, cv, ctx: cv.getContext('2d'), W: px, H: py, draw, rate: RATE[k] || 4, last: null, base: [x, y, z], w, h, tint: TINT[k], cv2 };
    list[k] = P; all.push(P);
  }
  // 光柱合并
  {
    const pos = [], col = [], uv = [], idx = [];
    for (const b of beams) {
      const c = Math.cos(b.ry), s = Math.sin(b.ry), n = pos.length / 3;
      for (const [u, v] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { const lx = u * b.w / 2; pos.push(b.x + lx * c, v * b.y1, b.z - lx * s); col.push(b.col.r, b.col.g, b.col.b); uv.push((u + 1) / 2, v); }
      idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
    }
    const gtex = (() => { const cv = canvas(64, 128), c = cv.getContext('2d'); const gr = c.createLinearGradient(0, 128, 0, 0); gr.addColorStop(0, 'rgba(255,255,255,.55)'); gr.addColorStop(.25, 'rgba(255,255,255,.12)'); gr.addColorStop(.85, 'rgba(255,255,255,.06)'); gr.addColorStop(1, 'rgba(255,255,255,.3)'); c.fillStyle = gr; c.fillRect(0, 0, 64, 128); const hg = c.createLinearGradient(0, 0, 64, 0); hg.addColorStop(0, 'rgba(0,0,0,1)'); hg.addColorStop(.5, 'rgba(0,0,0,0)'); hg.addColorStop(1, 'rgba(0,0,0,1)'); c.globalCompositeOperation = 'destination-out'; c.fillStyle = hg; c.fillRect(0, 0, 64, 128); return tex(cv); })();
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx);
    const bm = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: gtex, vertexColors: true, transparent: true, opacity: night ? .55 : .25, blending: night ? THREE.AdditiveBlending : THREE.NormalBlending, depthWrite: false, side: THREE.DoubleSide }));
    bm.renderOrder = 4; scene.add(bm); BEAMS.push(bm); bm.visible = SCREEN.beams;
    onTone(T => { const add = holoAdditive(); bm.material.opacity = add ? .55 : .25; bm.material.blending = add ? THREE.AdditiveBlending : THREE.NormalBlending; });
  }
  const HL = { list, all, atlas, chipOff: new Set() };
  // 换屏幕主题：静态画的几张（Cici 线稿 / 彩稿、Eva 的代码和标题栏、小图标）重画，其余下一帧按新主题重画；漂浮小图标按主题显隐
  HL.restatic = () => {
    for (const P of all) {
      if (P.key === 'cici') { P.ctx.clearRect(0, 0, P.W, P.H); drawCiciT(P.ctx, P.W, P.H, false); const c2 = P.cv2.getContext('2d'); c2.clearRect(0, 0, P.W, P.H); drawCiciT(c2, P.W, P.H, true); P.mat.uniforms.map.value.needsUpdate = true; P.mat.uniforms.map2.value.needsUpdate = true; }
      if (P.key === 'eva') { P.ctx.clearRect(0, 0, P.cv.width, P.cv.height); drawCodeT(P.ctx, P.cv.width, P.cv.height); const c2 = P.cv2.getContext('2d'); c2.clearRect(0, 0, P.cv2.width, P.cv2.height); drawCodeHeadT(c2, P.cv2.width, P.cv2.height); P.mat.uniforms.map.value.needsUpdate = true; P.mat.uniforms.map2.value.needsUpdate = true; }
    }
  };
  HL.retheme = () => {
    HL.restatic();
    for (const P of all) { P.last = null; P.chip.visible = SCREEN.chips && !HL.chipOff.has(P.key); }
    const ac = atlas.image.getContext('2d'); ac.clearRect(0, 0, atlas.image.width, atlas.image.height); drawIcons(ac); atlas.needsUpdate = true;
  };
  ALLH.push(HL);
  return HL;
}

// 每帧：时间、漂浮、按刷新率重画
export function updateHolos(H, t, state) {
  for (const P of H.all) {
    const u = P.mat.uniforms; u.uTime.value = t; P.cm.uniforms.uTime.value = t;
    const ph = P.base[0] * .7;
    P.g.position.y = P.base[1] + Math.sin(t * 1.3 + ph) * .035 * SCREEN.bob;
    P.chip.position.y = P.h / 2 + .12 + Math.sin(t * 2.1 + ph) * .06; P.chip.rotation.y = Math.sin(t * 1.7 + ph) * .3;
    if (P.draw) {
      const s = state[P.key] || {}, key = Math.floor(t * P.rate) + '|' + (s.key ?? '');
      if (key !== P.last) { P.last = key; P.ctx.clearRect(0, 0, P.W, P.H); P.draw(P.ctx, P.W, P.H, { t: Math.floor(t * P.rate) / P.rate, ...s }); u.map.value.needsUpdate = true; }
    }
  }
}
