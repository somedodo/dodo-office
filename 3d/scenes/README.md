# Dodo 办公室 · 场景系统

> **2026-10-25 起场景上面多了一层「团队包」（行业皮肤）**：先选哪家公司（视频团队 Dodo Studio / 金融团队 Dodo Capital / 基因团队 Dodo Genomics（场景 genelab）/ …），再选它的哪间屋子。见 §9。金融团队的场景是 `trading`（Trading Floor，美术设定 `finance-artbible.md`）。

一键切换的场景（画风）。现有：`neon` 夜班霓虹（默认）、`day` 白天、`space` 轨道值班舱 Orbital Watch、`sky` 云端浮岛 Sky Island（屏幕 `frame: 'wood'` 木框玻璃、粒子球 `orbs.dandelion` 蒲公英絮团、手上道具用 `props: { id, make }`，见 `sky.js` / `sky-artbible.md`）、`ink` 山间书院 Ink Studio（屏幕 `frame: 'scroll'` 裱好的卷轴、粒子球 `orbs.ink` 墨团、纸鹤、`tone: 'light'`，见 `ink.js` / `ink-furniture.js` / `ink-artbible.md`）。
参谋会 c_55b6a86a 决议的三个新场景都已做完。

---

## 0. 新标准（必读）：家具、道具、屏幕、布局都属于场景

一个场景不是「换个颜色」。**场景 = 整间屋子长什么样**：

| 属于场景（每个场景自己做一套） | 属于功能层（所有场景共用，不许改行为） |
|---|---|
| 墙、地、窗、窗外、灯、雾、辉光、曝光 | 角色本身（造型、身份一眼认得出） |
| **每一件家具**：桌子、椅子、沙发、茶几、柜子、绿植、门口收件台、发布台、懒人沙发…… | 角色的动作：派活、敲键盘、走去客厅休息、惊醒跑回来 |
| **每一个小道具**：书、茶杯、报纸、画纸（手上拿的）、桌上的纸堆、标牌 | 全息屏 / 任务板 / 超大屏 / Council 板上**显示的内容和数据** |
| **所有屏幕的样式**：字体、配色、边框、扫描线、漂不漂、有没有投影光柱 | 粒子球的大脑（追事件、采集、融合）、纸飞机航线、卡片 |
| 粒子球、纸飞机的「化身」外观 | 参谋会、命令栏、卡片堆 |
| 角色的点缀：漂浮、头盔挂在旁边之类（身份造型不能改） | |
| 环境声、护照印章 | |

验收标准：**和霓虹版同机位并排截图，一眼看出不是同一间办公室**（太空版的对比图：`live/截图/126–128`）。

布局：现在所有场景共用一套「站位」—— `STATIONS`（每人站哪）、`KB`（键盘在哪、桌面多高）、`ROUTE`（去客厅的走位和座位）、`HOLO_AT`（每块屏在哪）、`COUNCIL` / `councilAt(k)`（参谋席四个工位、桌子 / 键盘 / 地毯 / 地上的 COUNCIL 牌）、`PIPE` / `WEBWIN` / `MEGA`（背墙大屏、互联网窗、上空超大屏）。

**2026-10-25 起没有老板室了**：Evan 不是员工，是坐在屏幕前看办公室的人 —— 老板室、他的白球角色、总览屏、门灯、「AWAITING YOUR CALL」灯牌全拆掉（备份在 `3d/_bak-noboss-20261025/`）。
他下指令 = 纸飞机从镜头方向飞进画面交给 Dodo（`from: 'camera'`，和卡片折回去飞给 Dodo 同一条路）；等他拍板 = Dodo 掷金色纸飞机飞出屏幕变提问卡 + Dodo 头上 P0 标签 + 超大屏「★ YOUR CALL」格 + 左下状态条 / 观景状态条。
**站位（2026-10-25 重新规划）**：全景一眼分得清四个区 ——
- 左后方「二楼参谋席」（2026-10-25 Evan 从两个样板里定的方案 B；圆桌参谋角和玻璃参谋室样板已删，备份在 `3d/_bak-council-proto-20261025/`）：沿背墙左段一层挑台（台面 y = 2.4），GPT / Gemini / Qwen / Grok 在楼上一字排开，一人一张小桌 + 背后墙上一块自己的屏，楼梯沿左墙下来，楼下地面全空。每人一个专属色（屏框、名牌、桌沿、道具）：GPT 绿青 · Gemini 蓝紫 · Qwen 紫 · Grok 银；桌上专属道具：GPT 一摞索引卡、Gemini 双子星摆件、Qwen 本机小服务器机箱、Grok「HIRING」小立牌（还没入职，人半透明）。前沿灯带 + 屏顶灯条：平时暗、参谋会进行中亮起呼吸、Dodo 拍板金色闪一下（main.js `councilGlow`）。家具骨架是 `scenes/council-deck.js` 的 `buildCouncilDeck(H, 风格表)`，五个场景各传自己的风格：霓虹 / 白天 = 现代挑台 + 玻璃栏板，挑台下档案柜 / 彩色文件夹 / 灯箱海报 / 绿植；太空 = 上层舱段，下面储物格 / CTB 布袋 / 水培管；浮岛 = 木阁楼回廊 + 木栏杆，下面书架 / 两盆植物 / 暖光吊灯 / 航线图；书院 = 二层回廊 + 望柱 + 卷起的竹帘，下面书橱 / 卷轴架 / 青瓷瓶插梅。数据在 `office3d.js` 的 `COUNCIL`（挑台范围、座位、屏、专属色、名牌字）。
- 中间「创作排」Mireya · Cici · Dot · Eva：整体右移、后移（`CREW_SHIFT`），背墙中段（任务板下面）整片留白；创作排和前排之间一条 ≥2 m 的通道。家具照原来的绝对坐标搭，每个人那一段搭完用 `shiftNew()` 整体平移；`crewX / crewZ` 换算单个坐标。
- 前排正中 Dodo（他的屏低一点、小一号，不再挡后面的人）；右前客厅不变。
- 自查：正视角全景里创作排的屏和参谋角的人 / 桌 / 屏、屏和屏之间互不遮挡（屏幕空间重叠 ≈ 0 px²，1440×900 / 1920×1080 / 2400×1000 都量过）。
- 自查（圆桌版时量的）；二楼参谋席在全景里高于创作排的屏，两者上下错开。
- **改站位只改 `office3d.js` 的 `COUNCIL` / `CREW_SHIFT`**，五个场景的家具、键盘（desk3d `KB`）、全息屏、走位（crowd `ROUTE` 里创作排四人的 desk + 第一段 path 要手动对）都跟着走。
家具**必须**照这些位置摆（桌面高度 = KB 里的 y，座位 = ROUTE 里的 seat，走位经过的地方不能放东西），这样角色、键盘、纸飞机、走位都不穿模。
场景可以在空地上自由加东西（太空在走道里加了天底穹顶窗，人从上面走过）。
**「每个场景整个换摆法」现在还不支持**：要支持得把上面这几张表变成场景接口的一部分（main.js 的 `spotOf` / 机位 `FOCUS`、`desk3d` 的键盘实例、`crowd.js` 的走位节点、`holo3d` 的屏幕位置、`mega3d` 的位置都要改成运行时可换），工作量不小，做之前先和 Dodo 商量。

---

## 1. 一个场景模块长什么样

`3d/scenes/<id>.js`，默认导出一个对象。最简单的照 `neon.js`，完整的照 `space.js`。

```js
export default {
  id: 'sky', name: 'Sky Island',            // 切换器上显示的英文名
  icon: svg('<path …/>'),                   // 24×24 线条图标（kit.svg 包一下，currentColor）
  accent: '#7fd8ff',                        // 主色：切换器高亮、转场光边
  shift: 'SKY SHIFT',                       // 超大屏右上角那格、静帧标题
  tone: 'dark' | 'light' | { dark: true, holoGlass: true },   // 功能层的明暗调（见 §3）
  look: { … },                              // 背景 / 曝光 / 辉光 / 雾 / 灯（见 §2）
  ui: { cls: 'day'?, bodyBg, vars: { '--c-bg': …, '--c-cyan': … } },   // 网页 UI（命令栏、卡片堆、切换器）的配色
  screen: { … } | null,                     // 屏幕主题（见 §4）
  props: 'space' | null,                    // 手上小道具换哪一套（crowd.js 里的 setTheme）
  keycaps: '#6fe3ff' | null,                // 键帽统一一种微光色；null = 原来的彩虹 / 奶白
  float: { amp, freq, tilt } | null,        // 角色轻轻漂浮（失重 / 云上），身份造型不变
  orbs: { form: 0|1, cols: [3 色], cols2: [3 色], size, gain, hub } | null,   // 粒子球化身
  mail: { makeGeo(), emissive, emissiveIntensity, roughness, metalness, trail: [r,g,b] } | null,   // 纸飞机化身
  labels: { ticker: [底, 字], glow },   // 走马灯颜色、Dodo 拍板高光强度（门灯牌 call 色 2026-10-25 随老板室删了）
  tags: { … } | null,                       // 2D 叠加层标签（名牌 / 状态签 / 想法 / 纸飞机签 / 聊天泡 / zzz 等符号 / 角标）的主题（见 §4b）
  stamp: { label, draw(ctx, size) },        // 护照印章（kit.drawStamp 画橡皮章）
  ambience(audioCtx, outGain) → { stop() } | null,   // 环境声（默认静音，切换器上的喇叭按钮打开）
  keyGlow: '#ff6a1a' | null,                // 按键辉光 / 涟漪颜色（不写 = accent；浅色场景主色太淡时压深一档）
  keys: 'mech' | 'membrane' | 'typewriter' | 'cockpit' | 'wood' | 'terminal' | 'lab' | { voice, gain } | null,   // 按键音音色（keysound.js；不写 = 团队包的 keys，再不写 = mech）。环境声里不许再放随机键盘声 —— 键盘声只来自真的在敲的手
  async build(ctx) → instance,              // 搭场景（见 §5）
}
```

`build(ctx)`：`ctx = { THREE, root, step, rightWall, R, cam, scene }`
- 所有网格都挂到 `root` 下面（一个 Group）。卸载时整棵 `root` 被 `kit.disposeTree` 释放（几何、材质、贴图、ShaderMaterial 里的贴图一个不漏）。
- 隔一段 `await step()`：分帧构建，每片 ≤ 8 ms，预搭时不卡画面。
- 返回**场景实例**：

```js
return {
  dyn,                       // main.js 每帧要动的东西（契约见下）
  stations,                  // 一般就是 kit.STATIONS
  stats,                     // 合批统计（可选）
  update(t, dt, env),        // 每帧：窗外转、道具动……  env = { live, cam, t, rig（有名字的点光）, cards }
  onEvent(name, data, env),  // 事件：'cardArchived'（Evan 点了 Got it 的卡片；只做动画，不动数据）
  labels(t) → [{ text, p: Vector3, col, a }],   // 场景自己的 2D 小标签（main.js 画在叠加层上）
  activate(), deactivate(),  // 可选：挂上 / 摘下时
  dispose(),                 // 释放 root 以外自己建的东西（root 由管理器释放）
  // —— 可选：观景模式（E 键）。有 viewpoint() 的场景按 E 就飞过去；没有的场景按 E 会先切到太空。space.js 是完整示例 ——
  viewpoint() → { center: Vector3, normal: Vector3（朝屋里）, r: 窗半径, fov },   // 圆窗正前方：main.js 按画面比例算距离，任何窗口比例下都正圆、大而居中
  setView(u),                // 每帧告诉进度 0（全景）…1（观景），场景据此换窗外内容 / 按需加载高清贴图
  viewInfo() → string,       // 观景时顶上状态条右边那句（英文）
  drawMap(ctx2d, w, h) → bool,   // 可选：观景时左下角 320×160 的小地图
  setOrbitSpeed(n), orbitSpeed,  // 可选：左下角「Orbit speed ×N」开关
};
```
观景（太空，2026-10-25 第三版）：**E** 镜头飞到左墙大圆舷窗前、朝窗外（-x，舱的侧面）。高度三档（观景时左下角 `Altitude:` 点一下轮换，记在 `localStorage.officeAltitude2`）：**MID（默认）** 地心距 2.45 个地球半径（≈ 9,200 km），地球比圆窗还大、下面和两边被窗框裁掉、上面露一段圆弧和太空；**HIGH** ≈ 2 万 km，整个圆盘在窗里；**LEO** = 408 km（一条地平线，按真实轨道，可能在夜侧）。MID / HIGH 朝窗那面按真实太阳转成白天、开场时比利时 / 欧洲在画面里，随轨道往东转。三档都是北朝上 / 飞行方向朝画面右边 → **地表、云、城市灯在窗里从右往左流**（实测比利时标记 6 秒 x 861→775）。全景里左墙舷窗按「站在大圆窗正前方往外看」的方向取天空（glassMaterial 的 `uVirt*`），全景舷窗里和观景看到的是同一个地球、同一个流向；全景背景里不再另摆一个地球。
**F**（2026-10-25）：镜头飞到甲板中央地板圆窗（天底穹顶窗）正上方俯视 —— 窗下是空间站自己的外部（`scenes/space-exterior.js`：沿 z 的桁架、两组跟踪太阳慢慢转的太阳能帆板、散热板、舱段、节点舱、对接着的飞船、偶尔动一下的机械臂、闪烁的航行灯，日照 / 地影随轨道变），不再看到地球（地球在左舷 -x 方向，从地板窗看不到，几何对得上）。外景在地板下面，先画、再用和窗同形的深度遮罩盖住、每个网格只在窗口的屏幕矩形里着色（scissor），全景里也只透过地板窗看得见。E / F 互相切换、再按一次或 Esc 回全景；在别的场景按 F 和 E 一样先切到太空。
观景模式里 main.js 只留：顶上一条极简状态条（在跑几个、几张卡、等你拍板）、卡片、场景的 `labels(t)`；命令栏和切换器藏起来。`Esc` / `E` 回全景，`M` 开关标记和小地图。

### dyn 契约（每个场景都要给齐，main.js 直接用）

| 键 | 是什么 | main.js 怎么用 |
|---|---|---|
| `ticker` | 背墙走马灯的 CanvasTexture（`image` 是 2048×64 canvas，wrapS = Repeat） | 每帧改 `offset.x`；live 时往 canvas 里重画真实数字 |
| `needle` | Token 表的指针（Object3D） | `rotation.z` = 用量 |
| `balance` | `{ beam, pans }` SIZE 的天平 | `beam.rotation.z`、每个 pan `rotation.z` |
| `leds` | 机柜指示灯 InstancedMesh（18 颗，有 instanceColor） | 每帧 `setColorAt` |
| `evaPad` | Eva 充电座的发光圈（Mesh，透明） | `material.opacity` 呼吸 |
| `loungeSign` | 客厅吊牌（Object3D） | 只在全景 / 客厅近景显示 |

用 `office3d.buildOffice(root, { night, rightWall, step })` 的场景自动得到全套（neon / day）。自己造家具的场景（space）在 `space-furniture.js` 里逐个给。

---

## 2. look：灯光和色调

```js
look: {
  background: '#000206', exposure: 1.08,
  bloom: { strength: .32, radius: .5, threshold: .82 },   // 辉光要低：不发白
  fog: null | { color, near, far },
  hemi: [天色, 地色, 强度], key: [颜色, 强度, [x,y,z]?], fill: [颜色, 强度, [x,y,z]?],
  points: [ { name?, color, intensity, distance, decay?, pos: [x,y,z] }, … ],   // 最多 8 盏
}
```

**灯的数量永远不变**：main.js 只有一套灯（半球光 + 投影主光 + 补光 + 8 盏点光池），场景只改参数，用不上的点光强度给 0。雾也常开（不用时推到很远）。
原因：three.js 按灯的数量编译着色器，灯数一变，切场景那一帧所有材质重编 → 卡几百毫秒。
带名字的点光：main.js 自己不再认任何名字（老板室的 `boss` / 门灯 `lamp` 2026-10-25 拆了，原来那盏改成照左后角参谋席的普通点光）；场景自己的（比如 space 的 `airlock`）在 `update` 里通过 `env.rig.<name>` 拿到。

## 3. tone：功能层的明暗调

全息屏、纸飞机、键盘、粒子球、手上小道具这些不跟场景重建，切换时由 `tone.js` 就地改材质参数（混合方式、uniform、颜色），不重编着色器。
- `'dark'`：夜里那套（加法混合发光、纸张微微自发光）；`'light'`：白天那套。
- `{ dark: true, holoGlass: true }`：别的按夜里，屏幕用「深色玻璃底」—— 浅色墙前也一眼可读（太空用这个）。

## 4. screen：屏幕主题（字体 / 配色 / 边框）

```js
screen: {
  frame: 'hud',          // 'hud' = 圆角 + 金属边框 + 四角螺栓 + 上下接口 + 重扫描线（holo3d 的着色器）；不写 = 原来的全息边
  bob: 0,                // 屏幕上下漂浮的幅度倍数（太空里屏幕是实物：0）
  beams: false,          // 地上投影座射出的光柱（没有投影座的场景关掉，换成自己的支架）
  chips: false,          // 屏幕角上漂着的小图标
  font: { round, sans, cond, mono },     // 屏幕上的字（标题用 cond；等宽字太宽会挤出框，标题用窄字体）
  C: { cyan, white, pink, … },           // 全息屏内容的配色（holo3d）
  MC: { …, dim },                        // 上空超大屏 + Council 板的配色（mega3d）
  pipe: { bg: [上, 下], grid, title, box, rail, card },   // 背墙任务板（main.js）
}
```

屏幕上**显示什么**（数据）不归场景管，只管**长什么样**。换主题时所有屏幕下一帧按新主题重画（holo3d 的 `setScreenTheme`、`onScreenTheme`）。
屏幕外框（背墙大屏的框、互联网窗、Token 表）是家具，场景自己造。

## 4b. tags：叠加层标签的主题 + 去拥挤规矩（2026-10-25）

画在 ui canvas 上的所有标签都走 `3d/overlay.js`：main.js 只管「有什么要说」（`OV.add({ who, prio, kind, state, title, text, col, p, a, prog })`），
**谁显示、摆哪、长什么样**由 overlay.js 决定。场景只提供外观：

```js
tags: null,                                   // = 霓虹原样（名牌角色色胶囊 + 深色框彩边等宽字状态签）
tags: { style: 'legacy', light: true },       // 白天：名牌照旧，状态签换白天版奶油底 + 深色字
tags: {                                       // 通用「面板」画法（太空 / 浮岛 / 书院都是这一套参数）
  style: 'panel', fam, titleFam, weight, titleWeight, scale, padX, padY,
  fill: '颜色' | 'tex:xuan' | 'tex:parch' | 'tex:wood',   // 底：纯色或程序生成的宣纸 / 羊皮纸 / 木纹
  border: [色, 线宽], radius, cut（切角）, edge（上下裱边色）, shadow: [色, 模糊, 下移],
  ink, dim, titleInk（'state' = 标题用状态色）, roleAccent（名牌的强调色用角色色）,
  accent: 'bar' | 'pin' | 'dot' | 'seal',      // 左边细条 / 黄铜图钉 / 圆点 / 右端朱红小印
  deco: 'bolt' | 'nail' | null,               // 两颗小螺栓 / 挂木牌的钉子和绳
  motion: 'blink' | 'sway' | 'ink' | null,    // 亮起闪两下 / 轻轻晃 + 从上落下 / 墨迹洇开
  states: { name, work, done, error, call, gold, mail, scene, thought, chat },   // 状态色（要和场景配色搭）
  errInk, errBorder, track, lead, leadDash, brush（进度条是一笔墨）,
  kinds: { name: {…}, chip: {…}, thought: {…}, chat: {…} },                      // 按种类覆盖上面任意参数
  sym: { line, z, note, spark, bang, sweat, fam },                                // zzz / 音符 / 火花 / ! / 汗滴的颜色
  badge: { fam, px, bg, ink, line, r },                                           // 静帧左上角标题角标
}
```
现有：太空 = 舱载标签（等宽字、青白、细边切角、两颗小螺栓、闪两下亮起）；浮岛 = 名牌是挂在钉子上的木牌、其余是带黄铜图钉的羊皮纸签（轻轻晃）；
书院 = 宣纸签条 + 上下裱边 + 右端朱红小印（出错 / 等你拍板时满红），宋体墨字，进度是一笔墨。

**规矩**（所有场景一样，改规矩改 overlay.js，不要在场景里改）：
- **分级**：P0 出错、等你拍板、Dodo 拍板、交活卡片 / 金色纸飞机 —— 永远显示，推近时出了画框会钉在画边并带箭头；
  P1 正在干活的人、刚交活 10 秒内、场景小标签；P2 名牌、粒子球想法、聊天泡、普通纸飞机签、交活很久了的 ✓。
- **合并**：同一个 `who` 的名牌 + 状态 + 出错合成一张（标题 = 名字，正文 = 最要紧的状态，进度条在底边）。
- **全景**：P0 / P1 全显示（正文压到 20 字，推近才展开）；P2 同时最多 **N = 3**：新鲜事（纸飞机 > 想法 > 聊天）最多占 2 个，
  剩下的给名牌轮播（4 秒一组、淡入淡出、按画面从左到右间隔分组）。睡着的 / 在客厅的不挂名牌。P2 小一号、淡一点。
  N 是实测的（`?ovn=` 可调）：N ≤ 3 时新增的 P2 都能贴着锚点放下；N ≥ 4 起每多一张就多 0.7–0.8 张被挤开要拉引线。
- **近景**：镜头距离 < 全景的 62%（live）/ < 26 m（静帧）时算推近，注视点 0.9×距离内的 P2 全部显示，片外的不显示。
- **避让**：每张签在锚点周围两圈候选位置里挑代价最低的：压别的签 ×40、压角色的脸 ×14、压全息屏主体 ×3.5、离锚点远一点点；
  上一帧的位置先试（不跳）；P2 压到签 / 脸、或压屏幕太多就不画；P0 / P1 一定画，离锚点远了拉细引线。
- 性能：每张签画成一张 ImageBitmap 小图缓存，内容不变不重画；量字宽缓存；避让区镜头不动就沿用。叠加层每帧 CPU ≈ 旧版 +0.02–0.04 ms。
- 自测：`window.OVSTATS`（请求几张 / 合并几张 / P0·P1·P2 各显示几张 / 丢掉几张 / 引线几根）、`window.OVMS`（叠加层这一帧的 CPU 毫秒）、
  `node live/verify-overlay.mjs 8931`（灌一批 test 事件造「最挤的时刻」，每个场景截全景 + 推近，跑完清掉 test 事件）。

### TOKEN 表（天平 / 气压表 / 罗盘）指什么
`dyn.needle`、`dyn.balance` 由 main.js 按 **「今天到现在的花费 ÷ 前 7 天到同一时刻的平均花费」** 摆（usage.py 的 `ratio`）：
正中 = 1×（和平常一样），满偏 = 2× 及以上；还没有 7 天历史时不偏。花费 = 按 Claude Opus 5.5 官方标价折算的美元（API 等价，不是实际扣费）。
完整账本在 SIZE 的屏上（按 T 推近）；Council 板底部一行是摘要。

## 5. 新增一个场景：步骤

1. 先写美术设定：`scenes/<id>-artbible.md`（参照 `space-artbible.md`：真实参考 + 配色 + 材质 + 灯光 + 5 个标志性道具 + 窗外 + 化身 + 环境声）。
2. 复制 `space.js` 改名；家具照 `space-furniture.js` 的结构写一套自己的（**每一件都换**，见 §0）。
3. 在 `registry.js` 的 `SCENE_IDS` 里加上 id（顺序 = S 键循环顺序 = 切换器顺序）。别的地方都不用动。
4. 推进顺序：白模 → 布景 → 打光 → 氛围。`build` 里可以读 `?stage=gray|dress|light` 做每一步的截图（space.js 有现成的写法）。
5. 自测 + 外部裁判（§7）。截图编号接着 `live/截图/` 往下排。

`kit.js` 里现成的：`rbox / std / textTex / bake（合批，纯色材质烘进顶点色） / disposeTree / slicer / drawStamp / svg / STATIONS / KB / ROUTE / HOLO_AT / COUNCIL / councilAt / PIPE / WEBWIN`。
标牌用图集（见 `space-furniture.js` 的 `labelAtlas`）：几十块英文标牌一张图、一次 draw call。

## 6. 性能预算（硬指标）

- 每帧耗时：比 neon **慢不超过 0.5 ms**（`scene-perf.mjs` 同页交替成对测，看中位数差）。
- draw calls ≤ neon（483）；三角形 ≤ ~40 万。
- 切换：按键到换上 ≤ 50 ms（已缓存时），转场 0.8 s，总时长 ≤ 1 s；转场期间每帧间隔 ≤ 34 ms（30 fps）。
- 显存：来回切 20 次，`renderer.info.memory` 的 geometries / textures / programs 不涨（缓存上限 3 个场景，多了最久没用的整棵 dispose）。

省性能的做法（space 实测有效）：
1. 静态件全部 `kit.bake()`：纯色材质自动烘成顶点色，几十种颜色 → 两三个网格。
2. 结构件（墙、面板、剖面）`castShadow = false`，只接收阴影：阴影那一遍少画一大半。
3. 小件圆角只分 1 段（`kit.rbox` 自动）。
4. 一张贴图集代替很多小贴图（墙板 10 种 → 1 张图集；标牌几十块 → 1 张）。
5. 每像素很贵的程序化效果（地球的噪声）开场在显卡上烘成一张图，之后每帧只查表（space 的 `bakeEarth`，省了 0.5 ms 以上）。
6. 会动的小东西用 InstancedMesh，每帧只改矩阵。

## 7. 自测流程 + 外部裁判（不许自己评自己）

起一个**自测服务器**，别碰 Evan 的 8930：
```bash
AI_OFFICE_CMD_DATA=<别的目录> AI_OFFICE_TEST=1 python3 live/serve.py 8931
```
（或者只读 8930 看画面、不发命令。不要用 Claude_Browser 窗格。）

工具（`live/` 下，都用 playwright 无头 Chrome + Metal）：
| 工具 | 干嘛 |
|---|---|
| `node scene-shot.mjs '<url>' out.png` | 单张截图（确定性，两次逐像素相同，迁移对比用） |
| `node scene-live.mjs '<url>' 前缀 '<步骤>'` | live 页面按脚本按键 / 点击 / 截图 |
| `node scene-perf.mjs 8931 neon space,day 20` | 帧耗时（成对比较） |
| `node scene-switch.mjs 8931 20` | 切 20 次：切换耗时、显存计数、转场掉帧 |
| `node scene-idle.mjs space 25` | 不切换时的帧稳定性基线（机器忙时也有零星慢帧，拿来对照） |
| `python3 judge.py a.png b.png --scene sky --round 1 --note "改了什么"` | Gemini 美术裁判 |

`judge.py`：固定评分表（统一美术风格 / 不拥挤 / 角色和屏幕一眼可读 / 像上架的独立游戏，各 1–10）+ 最该改的 3 点，输出文字 + JSON，追加到 `~/.ai-office/judge/log.jsonl`。
- 一轮最多 3 张图（建议：live 全景 + 一个近景）。
- 免费额度：**每个 flash 模型每天 20 次**（gemini-3.5-flash 记在 3.6-flash 名下），用完 429，约 9 小时后重置。前后两轮比分要 `--model` 钉死同一个模型。别用 gemini-3.8-flash（留给提示词优化器）。
- 屏幕里的文字是 live 数据（可能是中文），评分表已经告诉裁判不评这个。
- 裁判剩下的意见如果是「名牌 / 气泡 / 标签太挤」—— 那是功能层的叠加层，所有场景共有，不是场景的问题，别为了分数去动功能。

URL 参数：`?scene=<id>` 直接进；`?stage=gray|dress|light`（场景支持时）；静帧 `?shot=full&t=3.2`；近景 `?shot=dodo|cici|pipe`；自定机位 `?cam=x,y,z,方位,俯仰,距离,fov`；live 里 `S` 循环、`Shift+S` 反向。
页面里：`OFFICE_SCENE.go(id)`、`OFFICE_SCENE.emit('cardArchived', {title})`、`OFFICE_SCENE.info()`（显存计数）、`window.LAST_SWITCH`、`window.FRAMES`（帧记录）、`window.STATS`。

## 7b. 忙碌演示（W）和 @全体成员
- **W 键 / 左上角「Busy demo」按钮**：忙碌演示，**只是演示效果**。开：所有员工（参谋不算）从客厅被 Dodo 的演示纸飞机砸醒、跑回工位敲键盘，Bully 渲染，粒子球在工位间穿梭，同事之间偶尔传演示纸飞机（标题都带 `DEMO ·`），屏幕滚生成的演示内容（行首一个暗色 `·`）。
  标记：左上角粉色虚线框水印 `DEMO · BUSY MODE — demo only, nothing real is running`、左下状态条 / 观景状态条都写 DEMO。
  不碰真实的东西：不写 events.jsonl、不出卡片、不调 AI、不动 token 统计；真实事件照常处理且优先（谁有真活，谁的屏 / 标题条 / 任务板按真实显示）。再按一次 W 关掉：没有真活的人立刻收工 —— 伸个懒腰、错开 0–2 秒陆续走回客厅各自的座位（还在往工位跑的直接掉头）；有真活的人留在工位。自测钩子：`OFFICE_BUSY(true|false)`、`window.BUSY_MODE`。
- **命令栏 `@全体成员 <任务>`（或 `@all`）**：真的让全员干活。发前弹确认（会一次开约 8 个 Opus 子助手）。交给办公室 Dodo：拆成各岗位子任务、同一条消息里并行用 Agent 派出（description 以岗位关键词开头：文案 / 设计配图 / 音乐音效 / 代码实现 / 质检审查 / 发布运营 / 调研 / 渲染导出 —— hook 按它认人），无关岗位不硬塞；参谋不算员工（要参谋意见用 `@council`）。2026-10-25 实测「每人回一句 hello」：8 个岗位全部认对、28 秒、API 等价 $2.09。

## 7c. 敲键盘：手 · 屏 · 声同步（2026-10-25，`typist.js` / `keysound.js`）
- **一下按键 = 同一帧三件事**：`desk3d.type()` 返回 `presses`（每只手进入新的一拍 = 一次按下，键帽亮满）→ `codescroll.typeKey()` 让屏幕最底那一行打出 2–4 个字（`STYLE[k].cpp` ±1；Bully 一按回车整行出来）→ `keysound` 排进本帧的发声队列，`endFrame` 时合并发声。左右手错开半拍。
- **打字机模式（live）**：一行打完才换行；行的来源只有真实记录（pend 队列），没有记录时身上有真活的人打一行真实状态（`⏳ working · 任务名 · 00:42` / `⎿ last: Edit(main.js) · 12s ago`），状态行永远只占最底下一行（重打刷新、真实记录来了就盖掉它），打完抬头看屏幕 1–2 秒。没东西可打 = 手停。正在打的那一行在倒数第二行（`LIFT`，holo3d 的 `uTypeRow`；最底那行在淡出带里看不清）。
- **补读 / 回放**（`pushLine(instant)`）直接整行显示、不出声；人不在工位（粒子球、路上）时记录 6 秒后整行显示（粒子球 0.6 秒）。
- **声音**：跟环境声开关；按键盘离镜头的距离衰减、按屏幕位置做声像；一帧最多 3 声，全局 ≤24 声/秒（突发 6），多的并进最近那声 / 丢掉；Bully 回车优先。打字机音色打完一行「叮」（≤1.5 秒一声）。
- **按键动效**（2026-10-26，同一个按下事件）：键帽 120 ms 内下沉再弹回 + 亮成场景主色（`desk3d` 的 `hitAt` / `setGlow`）；键帽上冒一圈涟漪 + 三颗火花（`keyfx.js`，一个 192 点的对象池 = 1 次 draw call，不建新几何）；手抬得更高（`AMPK = 1.7`），下砸在默认全景里看得出；屏幕上正在打的那一行亮一下（holo3d `uBump`）。颜色：场景 `keyGlow`，没写用 `accent`；亮调场景（`tone: 'light'`）普通混合、颜色压深，暗调加法混合。
- **自测**：`window.KEYDBG`（`log` 每次按下 { f 帧号, k, h, fl 闪光, ch 打出几个字, snd, sf 发声帧号 }、`summary()`、`line(k)`、`frame()`、`voice()`）。试听：`live/截图/401-按键音色试听-*.wav`。

## 8. 其它约定（老规矩）

办公室里的文字全英文；Dodo 在前排正中；客厅分左右两边；名牌只挂工位上的人；辉光低、不发白；不能挤；参谋在左后角的小圆桌（参谋角），和创作排的屏左右错开；背墙中段留白；没有老板室（Evan 在屏幕前）。数字键 1–8 推到工位（9 原来是老板室，已删），W 忙碌演示。
记忆：上次的场景存 `localStorage.officeScene`，护照 `officePassport`，声音开关 `officeSound`（默认静音）；读写都包 try/catch。
旧参数兼容：`?day=1` = day，`?auto=1` 按时间在 neon / day 之间自动转场。


## 9. 团队包（行业皮肤，2026-10-25）

**团队 = 一家公司**：九个工位上坐的人（名字、头衔、外形、颜色、专属道具）+ 它能用的场景 + 派活时 hook 认人的关键词表 + 命令栏的专属命令。
场景 = 屋子长什么样；团队在场景上面一层。参谋席（GPT / Gemini / Qwen / Grok）所有团队共用；Dodo 在每个团队里都是总调度（Claude 拍板），可以换装，身份不变。

| 团队 | 文件 | 场景 | 成员 |
|---|---|---|---|
| `video` 视频团队 Dodo Studio | `teams/video.js` | neon / day / space / sky / ink | Mireya · Cici · Dot · Eva · Mr. Grey · Hilly · Bully · SIZE（引擎默认值） |
| `finance` 金融团队 Dodo Capital | `teams/finance.js`（角色 `finance-crew.js`、屏幕内容 `finance-screens.js`） | trading | Victoria Lang 首席策略 · Kenji Mori 技术面 · Ravi Menon 宏观 · Q9 量化 · Harlan Pike 风控合规 · Lulu Park 研报发布 · Boris Volkov 数据回测 · Sana Okafor 行业研究 |
| `genome` 基因团队 Dodo Genomics | `teams/genome.js`（角色 `genome-crew.js`、屏幕内容 `genome-screens.js`） | genelab | Dr. Greta Lindqvist 首席科学家 · Tomás Ferreira 结构生物学 · Hana Kobayashi 文献研究 · SEQ-9 测序平台 · Elias Brandt 质量与合规（数据质控·伦理合规）· Lucía Paredes 实验员 · Kwame Asante 计算集群 · Yusuf Demir 生物信息学 |
| `game` 游戏工作室 Dodo Interactive | `teams/game.js`（角色 `game-crew.js`、屏幕内容 `game-screens.js`、命令栏 / 演出 / 卡片 `game-desk.js`） | studio | Selene Ward 创意总监·叙事 · PATCH-7 玩法程序 · Mika Tanabe 技术美术（Blender）· Rhea Solano 关卡设计 · Theo Lindgren 音效作曲 · Hollis Crane QA 测试 · Juno Park 制作人·排期 · Boone Kowalski 构建打包 |

**切换**：左上角第一排「TEAM」切换器（场景切换器挪到第二排，只显示当前团队的场景）· **D 键**（Shift+D 反向；D 原来没被占用）· 网址 `?team=finance`（`?scene=trading` 也会连团队一起换）· 终端 `dodo finance` / `dodo video`。
切团队 = 九个工位换人 + 名字 / 颜色 / 任务板 / 屏幕内容 / 闲聊 / 卡片名字换一套 + 换到该团队上次用的场景（没有就默认场景）；S 键只在该团队的场景之间轮换。
转场是「百叶翻牌」（`transition.js` 的 mode 1：画面切成 14 条横条从上往下翻到新公司，边上一道新公司主色的光）+ 屏幕中央一张公司名片（`teams/ui.js`），0.95 秒。别的团队的人和默认场景在空闲时预先建好（场景缓存 cap 改成 4），切团队是瞬切。
记忆：`localStorage.officeTeam`；每个团队记自己的场景（视频团队还是 `officeScene`，别的是 `officeScene_<团队>`）。

**团队包接口**（照 `teams/finance.js`）：
```js
export default {
  id, name, cn, tagline, accent, icon, logo(ctx, size),   // 切换器 / 公司名片
  scenes: ['trading'], defaultScene: 'trading',
  roster: { 工位: { make() → 角色, h: 头顶高度, tag: '名牌', name, full, title, cn } },   // 工位 = dodo mireya cici diandian eva grey xiaoshan bully size（站位 / 键盘 / 走位 / 屏幕都按工位，不动）
  overrides: { names, jobs, limb, tagCol, tint },          // 引擎里各张表的覆盖（切团队时先还原视频团队默认值再套）
  stages: [[标签, 工位, 颜色], …],                          // 背墙任务板的格子
  crewAll: [[名字, 岗位, 关键词, 英文], …],                 // 命令栏 @全体成员 派给谁（关键词和 hook 的 roles 表对得上）
  chat: { 工位: [台词…] },                                  // 客厅闲聊
  screens: { draw: { 工位: (ctx, W, H, s) => … }, cici, code, codeHead, tint },   // 每块屏画什么（长什么样仍归场景的 screen 主题）
  scroll: { gen, pal },                                     // 演示时屏幕上滚的生成内容 + 配色
  hint, commands: { stock: true },                          // 命令栏提示语、专属命令
  keys,                                                     // 可选：按键音音色（同场景的 keys；场景写了的以场景为准）
}
```
角色构建函数返回和 `cast3d.makeBlock` 一样的结构（`root / body / arms / o / face / acc`）；坐 `eva` 工位的要是 Eva 那种机器人（`kind: 'eva'`，可以带 `ink` / `code` 换 LED 颜色和滚的代码）。身体尺寸照坐同一个工位的视频成员来（桌子、键盘、沙发座位才对得上）。配件用 `finance-crew.js` 的 `merge()` 合批（不然一个人几十个小方块，draw call 和三角形都会翻倍）。

**hook 认人**：服务器把当前团队写进 `<数据目录>/team`（`POST /cmd/team`；页面一打开、一切换就写）；hook（`~/.ai-office/src/hook.go`，2026-10-25 重新编译，旧版备份 `hook.bak-teams-20261025`）读到 `finance` 就用 `~/.ai-office/roles-finance.json`（源文件 `live/roles-finance.json`），否则照旧用 `roles.json`。表里的 id 用工位名，事件里多一个 `"team"`。没有 team 文件 = 视频团队，行为和以前一模一样。自测服务器（`AI_OFFICE_CMD_DATA`）写到它自己的目录，不影响 Evan 的 hook。

**金融团队 · 炒股分析**（`live/stockdesk.py`；只做分析展示，不下单、不接券商、不碰账户）：
- 金融团队激活时，命令栏只打一个代码（`600519` / `000001` / `AAPL` / `$TSLA` / `00700` / `hk00700` / `0700.HK` / `7203.T` / `005930.KS` / `2330.TW` / 「分析 600519」）→ `POST /cmd/stock` → 后台调本机「📈 炒股分析」（`~/vibe coding/daily_stock_analysis`，127.0.0.1:8000；没开就用它自己的 `.venv` 以 `--webui-only` 拉起来，只走本机 Ollama qwen2.5:14b）。不经过 Opus，不花钱。
- 过程写进 events.jsonl：`stock_start` → 每个阶段一条 `stock_stage`（拉行情 Boris → 算指标 Kenji + Sana → 搜新闻 粒子球 + Ravi → 因子与上下文 Q9 → 模型研判 Victoria → 风控复核 Harlan → 出报告 Lulu）→ 真实日志一行一条 `stock_line`（滚到这一阶段那个人的屏上）→ `stock_done`。页面据此演：纸飞机一棒一棒传、该谁谁跑回工位敲键盘、粒子球飞去 NEWSWIRE；Lulu 掷纸飞机朝镜头 → **决策仪表盘卡片**（`cards.js` 的 kind `stock`）；上空超大屏中央换成决策仪表盘（日 K + 均线 + 支撑 / 压力 / 止损 / 目标线 + 结论 + 评分）；开盘铜钟摆一下。卡片、大屏、屏幕都标「仅供研究，不构成投资建议」，数字一律是工具原样给的。
- 完整结果存 `<数据目录>/stock/<sid>.json`（`GET /stock/result?sid=` / `sid=last`）；`GET /stock/state` = 正在跑哪只 + 上一次摘要。同一时间只跑一只（跨进程文件锁）。
- Dodo 用：终端 / 办公室会话里 `stock "600519"`（`~/.local/bin/stock`，打印结论、评分、关键价位、风险和结果文件路径）；办公室会话的规矩（`officecmd.py` 第 8 条）写了怎么用、要不要再开 @council、红线。
- 自测：`node live/verify-stock.mjs 8931 600519 <输出前缀> <令牌文件>`（真跑一次，约 3–6 分钟，本机 Qwen 不花钱）。

**基因团队 · 基因档案**（2026-10-25；`live/genedesk.py`；只查公开数据库，仅供科研科普，不构成医疗建议；场景 `genelab` 美术设定 `genome-artbible.md`）：
- 基因团队激活时，命令栏只打一个基因符号或标识（`TP53` / `BRCA1` / `CFTR` / `C9orf72` / `rs334` / `P04637` / `ENSG00000141510` / 「查 TP53」）→ `POST /cmd/gene` → 后台线程查 NCBI Gene（+ dbSNP）→ Ensembl REST（坐标、规范转录本外显子、编码序列）→ PubMed（`符号[tiab]` 总数 / 近 12 个月 / 按出版日期最新 5 篇）→ UniProt（功能、疾病「Involvement in disease」、长度）→ Human Protein Atlas（亚细胞定位、组织特异性）→ AlphaFold DB（mmCIF：CA 坐标 + pLDDT + DSSP 二级结构）→ 交叉核对。免费、不要 key；按站点限速（NCBI ≥ 0.4 s / 次）、带 User-Agent、缓存在 `<数据目录>/gene/cache/`（7 天，PubMed 1 天）。不经过 Opus。只查人类。
- 演出：`gene_start` → 每段一条 `gene_stage`（认基因 Yusuf → 坐标 Yusuf + SEQ-9 → 文献 Hana + 粒子球 → 蛋白 Tomás → 定位 Lucía → 结构 Tomás + Kwame → 核对 Elias → 出档案 Greta）→ 真实请求 / 返回一行一条 `gene_line` → `gene_done`。数据库很快，每段至少停 4 秒（`GENEDESK_STAGE_MIN`）把过程演出来；命令行 `--fast` 不等。
- 结果：Greta 掷纸飞机 → **基因档案卡**（`cards.js` kind `gene`：全名、位置、各库 ID、可拖动旋转的 AlphaFold 结构、功能原文、疾病（UniProt 原文、标来源）、PubMed 数和标题、HPA、核对清单、免责声明）；上空超大屏中央换成基因档案（左栏基因、右栏文献和疾病、中间一栏留给 3D 全息）；场景收到 `onEvent('protein', { sym, structure, af, ring })` 把上空的 DNA 双螺旋换成蛋白（按 CA 走线做管子，螺旋粗、折叠片扁，按 AlphaFold pLDDT 四色着色），过道流动槽地砖拼出基因符号。查不到的一律写「无数据」。
- 完整结果 `<数据目录>/gene/<sid>.json`（`GET /gene/result?sid=` / `sid=last`；`GET /gene/state`）。同一时间只查一个（文件锁）。Dodo 用 `gene "TP53"`（`~/.local/bin/gene`，`--json` / `--fast`），办公室会话规矩（`officecmd.py` 第 8 条）写了用法和红线。hook 认人：`~/.ai-office/roles-genome.json`（源文件 `live/roles-genome.json`）。
- 引擎 9 个工位里一个是 Dodo，所以 Evan 列的 9 个岗位里「数据质控」和「伦理合规」合成 Elias 一个人；要拆开得给引擎加第 10 个工位。
- 场景：屏幕边框 `frame: 'instrument'`（holo3d uTheme 5：白色注塑外壳 + 深色玻璃屏 + 底边青绿灯条）；E = 左墙显微镜成像圆屏（程序生成的细胞，标 ILLUSTRATIVE）；F = 俯视流动槽地砖；二楼 = 科学顾问委员会 SAB（`council-deck.js` 的 `GEN_DECK` / `under_genome`）。场景缓存上限 4 → 5（三个团队的默认场景 + S 键前后两个都留着，切团队瞬切）。
- 自测：`node live/verify-gene.mjs 8931 TP53 <输出前缀> <令牌文件>`（约 40 秒，不花钱）；`node live/verify-teams.mjs`（三个团队的 D / S / E / F / W / @全体成员 / 认代码认基因）；`node live/scene-dswitch.mjs`（D 键切 21 次：显存、转场掉帧）。截图 `live/截图/360–373`。

**游戏工作室 · 项目台**（2026-10-25；`live/gamedesk.py`；Evan 自己的游戏《万象星域》开发组，只读 `~/我的游戏/`：不改仓库、不跑 Unity / Blender、不构建、不提交；场景 `studio`，美术设定 `game-artbible.md`）：
- 命令栏（游戏工作室激活时）：`/status` 项目进度卡（分支、提交数、最近提交、代码 / 美术 / 文档各区改动、00 总纲 §5 的里程碑和倒计时）· `/build` 构建检查卡（桌面和 `Galaxy/Builds` 里最近一次打好的 .app：大小、时间、版本；`compare/tour_report.txt` 游览自测报告；构建之后又提交了几个 —— 只看不构建）· `/planet 血月` 星球设定卡（00 总纲 §2 星球表那一行 + §3 传送门规则 + `ref/` 参考图缩略图 + §5 排期；也认 丧尸 / 恐龙 / 机械 / 真菌 / 末日 / 巨构 / 万妖 / bloodmoon / zombie …）→ `POST /cmd/game`，每条约 15 秒，不经过 Opus、不花钱。`/idea 一句话` → 交给办公室里的 Dodo：先 `game status --fast` + 读 00 总纲，再开 council，最后 Dodo 拍板（决议卡）。
- 过程（`game_start` → 每段一条 `game_stage` → 每条真实读到的东西一条 `game_line` → `game_done`，处理在 `teams/game-desk.js` 的 `gameApply`，live.js 只转一下）：/status = PATCH-7 读 git → Mika 数各区改动 → Juno 对里程碑 → Dodo 汇总；/build = Boone 被叫醒翻 .app → Hollis 读自测报告 → Juno 算构建之后的提交；/planet = Rhea 查星球表 → Selene 读传送门和故事 → Mika 清点参考图 + Theo 拿玩法类型当配乐 brief → Juno 查排期。最后一棒掷存档软盘朝镜头 → 卡片（`cards.js` 的 `CARD_KINDS.game`，Unity 编辑器面板样式）；构建机柜顶上的警示灯转一圈。
- 屏幕平时就是真实数据：`GET /game/state`（60 秒缓存的快照：分支、最近提交、里程碑、星球表、最近的 .app、自测报告）——Juno 的平板是 P1 倒计时、Selene 是七颗星的核心能力、Rhea 是星球路线图、Hollis 是游览自测报告、Boone 是 .app 和「几个提交没进包」。只有 Mika 那块（REVENANT 头盔线框 → 上色）和 PATCH-7 那块（C# 示意代码，类名是仓库里真有的）是装饰。
- 结果 `<数据目录>/game/<sid>.json`（`GET /game/result?sid=` / `last` / `last-status|build|planet`）；参考图 `GET /game/ref?f=ref/...`（只限 `docs/万象星域/ref` 里的图片）。同一时间只跑一条（文件锁）。Dodo 用 `game status|build|planet 血月 [--fast] [--json]`（`~/.local/bin/game`）。
- 引擎 9 个工位里一个是 Dodo：Evan 列的 9 个岗位里「创意总监」和「叙事编剧」合成 Selene 一个人（照 Supergiant：创意总监本人就是编剧）。
- 场景：屏幕边框 `frame: 'engine'`（holo3d uTheme 6：Unity 编辑器的深灰窗口 + 顶部标签栏 + 选中蓝）；粒子球化身 `orbs.pixel`（orbs3d 的 uPix：吸到体素网格上的方形像素）；纸飞机 = 3.5 寸存档软盘；E = 左墙古代传送门，门里是血月王城（`assets/studio-portal.jpg` 一帧 + 视差；观景时换成 `assets/studio-portal.mp4`，Evan 的 Unity HDRP 效果场景环绕镜头，正放 + 倒放 20 秒循环）；概念美术墙 = `assets/studio-concept.jpg`（`ref/` 里 16 张图缩小拼的图集）。
- 团队包的两个通用接口（2026-10-25 加的，别的团队也能用）：团队包可以带 `route(text)` / `run(R, raw, H)`（chat.js 先问团队包认不认这条命令）；卡片可以往 `cards.js` 的 `CARD_KINDS[kind]` 登记 `{ css, icon, html, wire }`。
- 自测：`node live/verify-game.mjs 8951 <输出前缀> <令牌文件>`（全景 / 三条命令各真跑一次 + 卡片 / E / W / @全体成员 / 回归视频团队和金融团队）；`node live/verify-game-idea.mjs 8951 <输出前缀> <令牌文件> "点子"`（/idea 真跑：Dodo 开参谋会到拍板）。截图 `live/截图/380` 起。
