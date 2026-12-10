# Dodo Interactive · Game Studio · 美术设定（Art Bible）

> 游戏工作室团队（团队包 `teams/game.js`）的场景：`scenes/studio.js`（场景 id `studio`，切换器上叫 **Game Studio**）。
> 这不是一家泛泛的游戏公司 —— 它是 Evan 自己的游戏《万象星域 THE SEVEN SEALS》的开发组（仓库 `~/我的游戏/`，总纲 `docs/万象星域/00-世界观与总方案-v1.0.md`）。
> 先定这里，再动手建模；改场景、改成员时以这份为准。2026-10-25。

## 0. 一句话

**夜里还亮着的独立游戏工作室：Unity 编辑器那种深灰 + 选中蓝，地上是场景视图的网格，墙上钉满《万象星域》的概念图，左墙是一扇古代传送门 —— 门里就是血月王城。**
一间七八个人的小组（对标 Supergiant 早期那种「几张桌子拼在一起」的规模）：开发区是深灰的，屏幕光是蓝灰的；能让人一眼认出「这是做游戏的」的东西全在场：概念美术墙、REVENANT 战甲展示柜、墨奇抱枕、测试台上的电视和手柄、白板上的星球路线图、构建服务器机柜、街机和懒人沙发。

和其它场景拉开：霓虹「紫粉青」、白天「奶油」、太空「冷白金属」、浮岛「暖金」、书院「宣纸墨」、交易大厅「黑漆胡桃木黄铜 + 琥珀」、基因实验室「白 + 青绿」——
游戏工作室是 **「引擎深灰 + 选中蓝，血月红点题，象牙白（REVENANT 甲片）和墨奇粉做点缀」**。

目标观感：一款上架的独立管理模拟游戏里的「开发组关卡」（参照 *Game Dev Tycoon* / *Mad Games Tycoon 2* 的工作室布景、*Two Point* 的玩具感家具），角色还是同一套圆角方块小人，但换成了卫衣、耳机、手柄。

## 1. 原始参考（真实的工作室和它们的东西）

| # | 参考 | 链接 | 我们要抄的东西 |
|---|---|---|---|
| R1 | **Supergiant Games**（《Hades》）：2009 年在联合创始人家的客厅里起步，最早就是**四张宜家桌子拼在一起**；现在旧金山一间开放式办公室；创意总监 Greg Kasavin **同时是编剧**；办公室地板下有个带活板门的金属坑（AMA 里的梗） | https://en.wikipedia.org/wiki/Supergiant_Games · https://www.supergiantgames.com/team/ · https://www.pcgamer.com/au/theres-this-massive-metal-pit-beneath-a-trapdoor-in-our-office-floor-says-bastion-and-transistor-dev-of-its-creative-process | **小组尺度**：几张桌子拼成的开发岛，人人一台双屏；**「创意总监 = 叙事」合一**（我们的 9 个岗位放进 8 个工位，就照这个合并）；美术总监 Jen Zee 的概念图贴满墙 |
| R2 | **FromSoftware 东京**：2011 年 Namco Bandai 放过一段工作室巡览视频；GameBlog 在《Bloodborne》开发期去拍过照：办公室白、朴素、像修道院，桌上是电脑和资料书，**照片里藏着一个在睡觉的开发者** | https://www.gematsu.com/2011/09/a-tour-of-fromsoftwares-tokyo-studio · https://www.gameblog.fr/news/49574-bloodborne-decouvrez-l-interieur-du-studio-de-developpement- | **安静、克制的开发区**（不是网吧风），桌上堆着参考书和设定集；**那个打盹的人** = 我们的构建工程师 Boone「Nightly」 |
| R3 | **Naughty Dog**：《神秘海域 3》在卡尔弗城的动捕棚，**86 台红外摄像机**围着一块表演区，演员整场一条过、机位和剪辑之后在 Maya 里做；2025 年《Intergalactic》动捕杀青的照片里演员穿着带反光点的紧身服 | https://blog.playstation.com/2011/05/20/uncharted-3-a-peek-behind-the-digital-curtain/ · https://mcvuk.com/?p=123254 · https://www.actugaming.net/naughty-dog-annonce-la-fin-du-tournage-dintergalactic-the-heretic-prophet-821749/ | **动捕角**：地上一块带网格的灰色表演区 + 一圈三脚架上的红外相机（每台一颗红灯）+ 墙边挂着一套带白色反光点的动捕服 |
| R4 | **主机 QA 实验室**：测试按主机分台，devkit 就是参照机；标配是测试机 + 4K 显示器 + 独立网络；每台旁边一摞手柄 | https://www.ixiegaming.com/?p=20577 · https://snoopgame.com/?p=6416 · https://workwithindies.com/careers/ironwood-studios-console-qa-tester | **QA 测试台**：一台电视架在测试机上、两只手柄、一块贴满 BUG 便利贴的软木板 |
| R5 | **白板关卡图**：业内的「白板测试」—— 关卡设计面试让人在纸上 / 白板上画关卡结构；很多组先在白板上画世界布局，再由关卡设计做灰盒（blockout） | https://80.lv/articles/the-whiteboard-test-in-level-design · https://itch.io/devlog/3139/1st-level-graybox.amp | **白板上的星球路线图**：七颗星 + 中间被封的万妖星，箭头和里程碑日期（P1 2026-12-31…）；关卡设计手边一摞灰盒方块 |
| R6 | **Unity 编辑器官方配色（深色主题）**：应用栏 `#191919`、窗口底 `#383838`、工具栏 `#3C3C3C`、输入框 `#2A2A2A`、选中高亮 `#2C5D87`、正文 `#D2D2D2`、描边 `#232323` | https://www.foundations.unity.com/fundamentals/color-palette | **屏幕主题**整套照抄：深灰窗口 + 顶部标签栏 + 选中蓝；场景视图的地面网格、红 X / 蓝 Z 轴线画在地板上 |
| R7 | **构建农场**：一组机柜跑每晚构建（nightly），机柜前面板一排排指示灯；42U 机柜 | https://www.phoronix.com/review/startech-42u-rack · https://www.rackbank.com/solutions/game-development-servers.html | **构建服务器机柜**（`dyn.leds` 18 颗灯）+ 机柜顶上一盏警示转灯：一次命令出结果时转一圈 |
| R8 | 《万象星域》自己的参考图（Evan 提供） | `~/我的游戏/docs/万象星域/ref/`（5 张信息图 + 18 张裁图 + REVENANT / 墨奇三视图）、`compare/round4b_gothic_kit.png`（Blender 哥特套件重建的血月王城） | **概念美术墙**直接贴这些图（裁成小幅）；**传送门里**就是 round4b 那张血月王城 |

（只参考形态、配色、布局；不下载任何照片。场景里出现的图片只有 Evan 自己游戏仓库里的参考图和效果图（复制到 `3d/assets/studio-*`，缩小后贴墙），其余全部代码现场生成。）

### 从参考里提炼的要点

- **小组尺度**：不是大厂开放大厅，是 8 张桌子的开发岛；每人双屏、桌上有自己的东西（数位板、MIDI 键盘、手柄、灰盒方块）。
- **引擎是光源**：屏幕全是 Unity / Blender / DAW 的深灰界面，选中蓝和血月红是唯二的强色；顶灯暗，桌下一条蓝色灯带。
- **墙上是游戏本身**：概念图、角色三视图、星球路线、状态机 —— 和《万象星域》一一对得上（REVENANT、墨奇、血月王城、七颗星、狼人 / 吸血鬼 / 蛛母……）。
- **地板 = 场景视图**：深灰地面 + 1 m 网格 + 红色 X 轴 / 蓝色 Z 轴从原点穿过（Unity Scene View 的样子）。

## 2. 配色

| 名字 | 色值 | 用在哪 |
|---|---|---|
| App Bar 应用栏黑 | `#191919` | 屏幕标题栏、最深的阴影 |
| Window 窗口灰 | `#383838` | 屏幕底、标签底 |
| Graphite 石墨 | `#24262b` | 墙、柜子、桌腿、机柜 |
| Floor 地板灰 | `#2b2d31` | 地板（+ 网格线 `#3f4248`） |
| Select Blue 选中蓝 | `#2C5D87` / 亮 `#4d9be6` | 屏幕高亮、灯带、键帽微光、名牌边 |
| Blood Moon 血月红 | `#ff2a3d`（REVENANT 发光件 `#ff1e2e`） | 团队主色、传送门符文、警示灯、REVENANT 眼睛 |
| Ivory 象牙白 | `#e9e2d0` | REVENANT 甲片、展示柜底座、白板 |
| Oak 橡木 | `#b88a5a` | 桌面、书架、懒人沙发框 |
| Mochi Pink 墨奇粉 | `#ff9ec4`（耳朵半透明粉）/ 毛 `#e8e6ea` | 墨奇抱枕、名牌点缀 |
| Axis Red / Axis Blue | `#c8322f` / `#2f6fd0` | 地板上的 X / Z 轴 |
| Text 正文 | `#D2D2D2` | 屏幕正文、标签字 |

规则：深灰占 75%；选中蓝是「工具」的颜色（屏幕、灯带、键帽），血月红是「游戏」的颜色（传送门、REVENANT、警示灯、团队主色）；粉、象牙白只出现在角色 / 手办 / 抱枕上。

## 3. 材质

- **地板**：哑光深灰（roughness .9），贴图画 1 m 网格 + 原点两条轴线 + 很淡的胶带痕迹（灰盒关卡图）。
- **桌子**：橡木台面（roughness .6）+ 石墨桌腿；**墙**：石墨 + 吸音板（六角毛毡块，深灰 / 血月红两色）；**金属**：机柜、显示器支臂（metal .7 / rough .35）。
- **展示柜**：玻璃（透明 .18）+ 象牙白底座 + 柜顶一盏小射灯。
- 全部纯色件进 `kit.bake()` 合批；标牌一张图集；小显示器一张图集（12 种画面：Unity 场景视图、游戏视图、Blender 视口、DAW 波形、看板、性能分析器、Git 图、状态机……）；概念图一张图集。

## 4. 灯光

- 背景 `#0b0c10`；半球光低（天 `#4a5a7a` / 地 `#2a2420`）；**主光**冷白偏蓝从右上方打下来（投影）；**补光**很弱的蓝。
- 八盏点光：创作排两盏屏幕蓝白溢光、背墙任务板一盏、概念美术墙一盏暖白（像画廊射灯）、**传送门一盏血月红**（`name: 'portal'`，跟着门的脉动呼吸）、参谋席一盏（`name: 'council'`）、客厅一盏暖色落地灯、Dodo 台灯。
- 辉光 .3、阈值 .8：屏幕字、轴线、灯带微微晕开，别发白。
- `tone: { dark: true, holoGlass: true }`：屏幕是实物显示器（深色玻璃底 + 普通混合）。

## 5. 五个标志性道具

1. **古代传送门**（左墙，E 键观景）：一圈石环 + 一圈会呼吸的血月红符文，门里是血月王城（`compare/round4b_gothic_kit.png`，带视差、慢慢漂、余烬往上飘）。总纲里「没有飞船，靠传送门」—— 工作室的窗就是一扇门。
2. **概念美术墙**：背墙右段一整面软木板，钉着 12 张《万象星域》参考图（血月王城、狼人荒野、蛛母、血翼巨兽、吸血鬼、REVENANT / 墨奇三视图……），每张一颗红图钉，上面一盏画廊射灯。
3. **REVENANT 战甲展示柜**：玻璃柜里一尊 1:4 的 REVENANT 手办（象牙白甲片、黑内衬、圆头盔 + 两颗红眼、额头红环、短天线、破旧暗红披风、背后斜挂长枪 —— 照 Evan 的三视图），底座铭牌 REVENANT · 1:4 · v5。
4. **白板星球路线图**：带轮子的白板，七颗星围着中间打了锁的万妖星，血月星打勾「P1 12-31」，丧尸星「P2 03-15」，角上贴着「STEAM DEMO 2027-04」。
5. **构建服务器机柜**：Boone 的懒人沙发旁边一台 42U 黑机柜（18 颗灯 = `dyn.leds`），柜顶一盏警示转灯（命令出结果时转起来），牌子 BUILD FARM · NIGHTLY。

另外：墨奇抱枕（白灰毛 + 两只粉色半透明大蝠耳 + 红眼，沙发上三只、懒人沙发上一只）、街机（侧板画着血月）、测试台的电视 + 主机 + 手柄、动捕角（表演区 + 三脚架红外相机 + 挂着的动捕服）、状态机白板（IDLE → SUSPICIOUS → ALERT → HUNT → SEARCH，照 01 文档的感知 / 状态机）、Mika 桌上的雕刻转台（一只 REVENANT 头盔胸像）、Theo 的 MIDI 键盘和一对监听音箱、零食架。

## 6. 布局（站位不动，只换家具）

- 站位、键盘、走位、屏幕位置全部沿用 `STATIONS / KB / ROUTE / HOLO_AT / COUNCIL / PIPE / WEBWIN`。
- **二楼参谋席（工作室版）**：「玩家测试观察廊」—— 石墨楼板 + 蓝色灯带 + 烟灰玻璃栏板；挑台下面一排装满设定集和游戏盒的书架、一台老式 CRT 电视、一盆龟背竹。
- **客厅**：PLAYTEST LOUNGE —— 一张低矮的灰色布沙发（三座，上面三只墨奇抱枕）、Selene 坐的电竞椅、Mika 的懒人豆袋、矮茶几（两只手柄 + 一碗零食 + 一本设定集）、零食吧（原茶水间：小冰箱 + 零食架 + 咖啡机）、角落一台街机。
- **Bully 的位置 → Boone 的「构建角」**：一只超大的懒人沙发 + 构建服务器机柜（`dyn.leds`），牌子 BUILD FARM。
- **Hilly 的发布台 → Juno 的「里程碑讲台」**：小讲台 + 一块甘特图翻板（P1 · P2 · P3）。
- **门口收件台 → 存档格**（SAVE SLOTS · INBOX）：一排小格子，插着软盘。
- **左墙**：后段楼梯照旧；前段是传送门（E 键 = 飞到门前看血月王城）。门旁边是 REVENANT 展示柜。
- **右后角**：QA 测试台（Hollis）+ 关卡设计桌（Rhea，桌上「平衡天平」= `dyn.balance`：一边一把剑、一边一面盾）+ 白板星球路线图。

## 7. 化身

- **粒子球**：「像素精灵」—— 粒子吸附到 3D 体素网格上、方形像素点（不是圆点），三色：血月红 / 选中蓝 / 墨奇粉，核心象牙白。
- **纸飞机**：「存档软盘」—— 一张 3.5 寸软盘（深灰盘身 + 银色金属滑片 + 白标签），尾迹选中蓝。
- **护照印章**：圆角方框，血月红：GAME STUDIO · BUILD NIGHT / THE SEVEN SEALS · DODO INTERACTIVE，中间一只手柄。

## 8. 环境声（默认静音，切换器上的喇叭打开）

- 机房的低频嗡声（构建农场的风扇）；
- 键盘声（随机短促的咔哒，左右声像各异）；
- 手柄按键（更钝的「哒哒」+ 偶尔一下摇杆回弹的「嗒」）；
- 偶尔一声 8-bit 音效（吃金币的「叮—叮」、跳跃的上滑音、存档成功的三音）。全部现场合成，没有素材文件。

## 9. 成员（团队包 `teams/game.js` + `teams/game-crew.js`）

所有人胸前挂一张同样的工牌（深灰底、选中蓝抬头条 DODO INTERACTIVE、一颗红色「血月」小圆点）—— 一眼看得出是同一家工作室；衣服是卫衣、毛衣、工装，不是西装。

Evan 列的 9 个岗位放进 8 个工位：**创意总监和叙事编剧合成一个人**（照 Supergiant：创意总监 Greg Kasavin 本人就是编剧）。

| 工位 | 人 | 头衔 | 外形 | 性格 / 和世界观的呼应 |
|---|---|---|---|---|
| dodo | **Dodo** | 总调度 Chief Dispatcher（Claude 拍板）· 今天是监制 | 还是那个橙色本尊；戴一副血月红耳罩的监听耳机、黑色工作室卫衣、挂着工牌 | 身份不变：派活、汇总、拍板（`/idea` 开参谋会就是他主持） |
| mireya | **Selene Ward**「Blood Moon」 | 创意总监 · 叙事 Creative Director & Narrative | 黑高领、银白长发、一条破旧的暗红围巾披风（致敬 REVENANT 的披风） | 口头禅：「这颗星是什么游戏？」（总纲红线原话）；她写七重封印的故事 |
| cici | **Mika Tanabe**「Bevel」 | 技术美术 Tech Artist（Blender） | 小个子、Blender 橙毛线帽、圆眼镜、手里一支数位笔 | 写 bpy 建模（gothic_kit.py 那一派）；最怕 ACES 把发光件推成粉色 |
| diandian | **Theo Lindgren**「Reverb」 | 音效作曲 Audio & Composer | 芥末黄毛线帽 + 血月红耳罩的大耳机 + 橄榄绿夹克 + 小胡子 | 给血月夜晚写主题；狼人的嚎叫是他自己录的 |
| eva | **PATCH-7** | 玩法程序 Gameplay Programmer | 石墨机身的机器人（Eva 同一副骨架）、选中蓝 LED 面罩、胸口一块 `C#` 灯牌、天线灯是蓝的 | 「从机械星招来的」；眼睛里滚的是真类名：ArmorSystem / PlanetRule / MonsterDef |
| grey | **Hollis Crane**「Repro」 | QA 测试 QA Tester | 最高的那个；灰色 QA 卫衣、反戴的棒球帽、手里一只手柄 | 「5 次里复现 5 次」；什么都想卡进墙里试试 |
| xiaoshan | **Juno Park**「Gantt」 | 制作人 · 排期 Producer | 最小只；薄荷绿开衫、头戴麦克风、腮红、手里一块甘特图平板 | 只认日期：P1 2026-12-31、P2 2027-03-15、Steam Demo 2027-04 |
| bully | **Boone Kowalski**「Nightly」 | 构建打包 Build Engineer | 最大只；海军蓝连帽睡衣（帽子戴着）、额头推上去的眼罩、抱着一只墨奇抱枕 | 每晚构建跑着他就睡着 —— FromSoftware 照片里那个打盹的人 |
| size | **Rhea Solano**「Portal」 | 关卡设计 Level Designer | 圆点眼；橙色灰盒头巾、橄榄工装背带裤、耳朵上夹一支铅笔 | 每颗星的出口门藏在哪是她定的；手边一摞灰盒方块 |

### 命令栏里谁干活（`live/gamedesk.py`，只读 `~/我的游戏/`）

- `/status` 项目进度卡：PATCH-7 读 git（分支 / 最近提交）→ Mika 数美术提交（Blender / 模型 / 截图）→ Juno 对文档里的里程碑 → Dodo 汇总。
- `/build` 构建检查（只读，不构建）：Boone 被叫醒去翻 .app → Hollis 读最近一次游览自测报告 → Juno 算构建落后了几个提交。
- `/planet 血月` 星球设定卡：Rhea 查 00 总纲的星球表 → Selene 读这颗星的传送门 / 故事 → Mika 数这颗星有几张参考图 → Theo 给出这颗星的氛围关键词（取自总纲原文）。
- `/idea 一句话` 玩法点子：交给 Dodo，Dodo 开 @council，参谋出方案，Dodo 拍板（决议卡）。
