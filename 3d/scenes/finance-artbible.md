# Dodo Capital · Trading Floor · 美术设定（Art Bible）

> 金融团队（团队包 `teams/finance.js`）的第一个场景：`scenes/trading.js`（场景 id `trading`，切换器上叫 **Trading Floor**）。
> 先定这里，再动手建模；改场景、改成员时以这份为准。2026-10-25。

## 0. 一句话

**42 楼的一间夜里还亮着的卖方研究交易台：黑漆和胡桃木的长桌、一排排黑底琥珀字的终端、背墙一条滚动的 LED 行情带、窗外是金融区的夜景天际线。**
一家叫 Dodo Capital 的小研究所 —— 不是喧闹的交易所大厅，而是「收盘以后，研究员们还在把今天的票过一遍」的那种安静的紧张：屏幕是唯一的主光源，琥珀、绿、红三色从黑里跳出来；黄铜、皮革、胡桃木给它一点老派投行的体面。

和视频团队的五个场景拉开：霓虹是「紫粉青」、白天是「奶油」、太空是「冷白金属」、浮岛是「通透暖金」、书院是「宣纸墨」—— 交易大厅是 **「黑漆 + 胡桃木 + 黄铜，琥珀 / 绿 / 红的终端光」**。

目标观感：一款上架的独立管理模拟游戏里的「华尔街关卡」（参照 *Hacknet* 的终端美学、*Two Point* 系列家具的玩具感、*Mini Metro* 的克制）—— 角色是同一套圆角方块小人，但换上了西装。

## 1. 原始参考（真实的地方和照片）

| # | 参考 | 链接 | 我们要抄的东西 |
|---|---|---|---|
| R1 | 彭博终端 Bloomberg Terminal：黑底 + 琥珀色字是它最强的标志，琥珀是基础字色；键盘上的黄色 / 绿色 / 红色功能键 1983 年就有了（「Chiclet」键盘），终端里的数据主要是表格 | https://en.wikipedia.org/wiki/Bloomberg_Terminal · https://www.fastcompany.com/3051883/the-bloomberg-terminal · https://spectrum.ieee.org/bloomberg-terminal · https://www.bloomberg.com/company/?p=20442 | **屏幕主题**：近黑 `#0B0B0B` 的底、琥珀 `#FFA028` 正文、深琥珀 `#7A4A00` 线框；涨绿 / 跌红；等宽字 + 表格密度；键帽统一一种琥珀微光 |
| R2 | 纽约证券交易所交易大厅 + 开盘铜钟（钟直径 18 英寸，G. S. Edwards 公司造；NYSE 按住按钮电动敲，Cboe 是手敲）；Perkins Eastman 把大厅的电子行情板改成了高清灵活内容屏 | https://edition.cnn.com/2024/03/16/investing/stock-exchanges-bell · https://www.perkinseastman.com/projects/new-york-stock-exchange-next-generation-trading-floor/ · https://www.citadelsecurities.com/news/photo-highlights-nyse-opening-bell-ringing | **开盘铜钟**（标志道具 #4）挂在一个小讲台上；头顶一圈行情板 / 大屏；分析完成时「当」一声 |
| R3 | 高盛总部 200 West Street：搬进来时专门留了三层做交易，后来合并到 4、5 两层 | https://en.wikipedia.org/wiki/200_West_Street · https://fortune.com/2015/09/22/goldman-sachs-bathrooms · https://www.efinancialcareers.com/news/2018/05/goldman-sachs-photos-pictures | **长条交易台**：一排一排、每人面前 2–4 块屏，屏幕架在支臂上；层高高、天花板上一排排长条灯；整体深色、低调 |
| R4 | 摩根大通 383 Madison（原 Bear Stearns 总部，按最多 3,000 个交易位设计） | https://en.wikipedia.org/wiki/383_Madison_Avenue · https://www.hines.com/properties/383-madison-avenue-new-york | 卖方研究所 / 交易台的**尺度和秩序**：同一种桌子、同一种屏幕支臂，靠颜色和名牌分组 |
| R5 | UBS 斯坦福交易大厅（吉尼斯「最大的单层交易大厅」，约 8,625 m²，1,400 名交易员、几千块屏；2008 年后基本空了） | https://www.guinnessworldrecords.com/world-records/largest-single-trading-floor · https://www.financial-planning.com/news/stamford-and-the-worlds-largest-trading-floor | **屏幕海**的感觉 —— 我们的版本缩成九个工位，但每张桌上都有一排小终端（全景里像一片琥珀光点） |
| R6 | 大学 / 机构的交易教室：沿外墙一条 11 m 的行情滚动带（12 块半高屏拼成）、头顶新闻屏；LPL Financial 把柱子包成环形 LED 行情屏 | https://avixa.org/av-topics/articles/university-of-western-australia-business-school-builds-its-own-experiential-trading-floor · https://www.avnetwork.com/news/nanolumens-helps-lpl-financial-create-trading-floor · https://clarkecatonhintz.com/news-post/new-bloomberg-trading-room-at-drew-university/ | **滚动 LED 行情带**（标志道具 #3）沿背墙顶；**K 线墙**（标志道具 #2）挂在背墙右段 |

（只参考形态、配色、光；不下载、不使用任何照片或素材。所有画面都是代码现场生成。屏幕上的行情 / 结论只来自真实的分析结果，没有分析过就写 NO TICKER YET —— 不画假数据。）

### 从参考里提炼的要点

- **终端是光源**：屋里的主光是屏幕。顶灯很暗，只在桌面上方留一排长条灯；整体比霓虹更黑、更收。
- **黑 + 琥珀 + 黄铜**：黑漆桌身、胡桃木桌面封边、黄铜拉手和灯杆、深色皮革椅。不要霓虹紫粉。
- **屏幕边框是实物**：黑色窄边框、宽一点的下巴、一颗琥珀色电源灯（holo3d 的 `frame: 'terminal'`），不漂、不撕裂、没有投影光柱。
- **秩序感**：同一种桌子、同一种屏幕支臂、地毯拼块的接缝对齐走道。

## 2. 配色

| 名字 | 色值 | 用在哪 |
|---|---|---|
| Terminal Black 终端黑 | `#07080B` | 屏幕底、最深的阴影 |
| Lacquer 黑漆 | `#14161C` | 桌身、墙板、柜子 |
| Night Navy 夜海军蓝 | `#0E1626` | 墙、天空下沿、Dodo 的西装 |
| Walnut 胡桃木 | `#4A2E1C` | 桌面封边、护墙板、楼梯 |
| Oxblood 牛血红皮 | `#5E1E1E` | 客厅切斯特菲尔德沙发、扶手椅 |
| Brass 黄铜 | `#C9A25A` | 灯杆、拉手、钟、栏杆、铭牌边 |
| Amber 琥珀 | `#FFB000` | 屏幕正文、主色、键帽微光、转场光边 |
| Deep Amber 深琥珀 | `#7A4A00` | 线框、标签边 |
| Up Red 涨红 / Down Green 跌绿 | `#FF4848` / `#3CFF8A` | K 线（A 股习惯：红涨绿跌）、成交量柱 |
| Link Cyan 链接青 | `#4FC3FF` | 新闻 / 链接 / MA10 |
| City Glow 城市暖光 | `#FFC27A` | 窗外楼的灯、天际线 |
| Moon Blue 月光蓝 | `#6F86B8` | 窗边补光、主光 |
| Paper Salmon 粉报纸 | `#F2D3C2` | 金融报纸（手上道具、茶几） |

规则：黑 / 海军蓝 / 胡桃木占 75%；琥珀是唯一的「主角色」；红绿只出现在数据上（K 线、涨跌、风控），**不拿红绿当装饰色**；黄铜点到为止。

## 3. 材质

- **黑漆**：roughness .35、微微反光（屏幕光在桌面上有一道亮）；**胡桃木**：roughness .6，桌面封边、护墙板；**黄铜**：metalness .8 / roughness .3；**皮革**：oxblood、roughness .55，扣点用更深的小球；**地毯拼块**：深炭灰 + 很淡的接缝格（贴图），走道一条琥珀细线；**大理石**：茶几面，白里带灰纹（贴图）。
- 全部纯色件进 `kit.bake()` 合批；标牌一张图集（`labelAtlas`）；桌上的小终端一张图集（八种画面：K 线、表格、新闻、热力图……），一种材质。

## 4. 灯光

- 背景 `#05070C`；半球光很低（天 `#26324E` / 地 `#120C08`，强度 .85）；**主光** 冷月光 `#8EA2D6` 从左上方窗外打进来（投影）；**补光** 琥珀 `#FFB000` 很弱。
- 八盏点光：创作排两盏琥珀（屏幕溢光）、背墙任务板一盏琥珀、K 线墙一盏红绿混的暖白、右后风控角一盏、参谋席一盏（`name: 'council'`）、客厅一盏台灯暖光、左窗一盏月光蓝。
- 辉光 .3、阈值 .8：屏幕字和行情带微微晕开，别发白；曝光 1.1。
- `tone: { dark: true, holoGlass: true }`：屏幕用「深色玻璃底」的普通混合（终端是实物，不是加法发光）。

## 5. 五个标志性道具

1. **多屏终端**：每张桌上一排 2–4 块小终端（支臂 + 黑框 + 图集里的琥珀画面），加上每人那块主屏（全息屏换成终端边框）。Dodo 的桌子是三联屏 + 一台黄铜台灯。
2. **K 线墙**：背墙右段一块大 LED 板，红绿蜡烛 + 均线慢慢往左滚（装饰；**不是**任何真实标的，板上写 DEMO TAPE；真实的 K 线只在超大屏 / Kenji 的屏 / 决策仪表盘卡上）。
3. **滚动 LED 行情带**：背墙顶一条长 LED（`dyn.ticker`，live 时滚办公室的真实数字：花费、在跑几个、最近一次分析的结论）。
4. **开盘铜钟**：左墙边一个黑漆小讲台 + 黄铜钟 + 木槌，铭牌 OPENING BELL；**一次分析出结果时钟会摆一下（「当」）**，环境声里偶尔也会响。
5. **白板因子图**：量化工位旁边一块带轮子的白板，画着因子模型的方框和箭头（Momentum / Value / Quality → α），角上贴两张便利贴。

另外：世界时钟一排（NEW YORK · LONDON · HONG KONG · SHANGHAI · TOKYO，按真实时区走）、一尊小铜牛（参谋席下面）、牛血红切斯特菲尔德沙发、大理石茶几上的粉色报纸和意式咖啡杯、地球仪酒车。

## 6. 布局（站位不动，只换家具）

- 站位、键盘、走位、屏幕位置全部沿用 `STATIONS / KB / ROUTE / HOLO_AT / COUNCIL / PIPE / WEBWIN`。
- **二楼参谋席（金融版）**：「投资委员会」挑台 —— 胡桃木楼板 + 黄铜扶手 + 烟灰玻璃栏板，前沿一条琥珀灯带；挑台下面一排年报文件柜（彩色书脊）、小铜牛、一台立式终端。
- **客厅**：Investor Lounge —— 牛血红皮沙发（三座）、Victoria 坐的翼背扶手椅、Kenji 的皮墩、大理石茶几、意式咖啡吧（原茶水间）、Q9 的充电座 = 黄铜底座的「行情纸带机」。
- **Bully 的位置 → Boris 的回测机房**：一张大号皮躺椅 + 黑色服务器机柜（18 颗灯 = `dyn.leds`），牌子 OVERNIGHT BACKTEST。
- **Hilly 的发布台 → Lulu 的研报台**：小讲台 + 一台吐纸的打印机 + 麦克风。
- **门口收件台 → 交易单信格**（TRADE TICKETS · INBOX）。
- **窗外**：左墙整面落地窗，外面是夜里的金融区 —— 一片高低错落的楼（亮着一格格暖白窗灯）、远处一栋楼顶有红色航空障碍灯、天边一点城市光晕。E 键 = 飞到左窗前看天际线。

## 7. 化身

- **粒子球**：「行情数据包」—— 琥珀 / 绿 / 青三色的小颗粒（Zip 琥珀、Nova 涨红、Sage 链接青），核心是黄铜色。
- **纸飞机**：「交易单」—— 折成飞机的黑色纸条，机翼上一道琥珀条（像一截折起来的终端打印纸），尾迹琥珀色。
- **护照印章**：六边形，墨色金融绿 `#1A7F4B`：TRADING FLOOR · FLOOR 42 / MARKET CLOSE · DODO CAPITAL / 中间一根上扬的 K 线。

## 8. 环境声（默认静音，切换器上的喇叭打开）

- 交易大厅的低语（带通粉噪声 + 慢慢起伏的「人声」共振峰）；
- 键盘声（随机的短促咔哒，左右声像各异）；
- 偶尔一声远处的电话铃；
- 很偶尔一声开盘钟（几个不和谐泛音、长衰减）。全部现场合成，没有素材文件。

## 9. 成员（团队包 `teams/finance.js` + `teams/finance-crew.js`）

所有人下半身一件合身的深色外套（V 字领口 + 衬衫 + 领带 / 领结），胸前挂琥珀抬头的 DODO CAPITAL 工牌 —— 一眼看得出是同一家公司；视频团队是光溜溜的彩色方块。

| 工位 | 人 | 头衔 | 外形 | 性格 / 小动作 |
|---|---|---|---|---|
| dodo | **Dodo** | 总调度 Chief Dispatcher（Claude 拍板） | 还是那个橙色本尊；海军蓝西装、白衬衫、金领带、白口袋巾 | 身份不变：派活、汇总、拍板 |
| mireya | **Victoria Lang**「Vix」 | 首席策略 Chief Strategist | 炭灰西装、黑色波波头、红框眼镜、金色小牛胸针 | 写 house view；最后一个开口的人 |
| cici | **Kenji Mori**「Chartist」 | 技术面 Technical Analyst | 个子小；老派交易所打扮：绿色遮光帽檐、红背带、红领结、袖箍；左手一支红色划线笔 | 不停地画趋势线；在客厅也在纸上画 K 线 |
| diandian | **Ravi Menon**「Fed Watch」 | 宏观 Macro Strategist | 花呢外套、鸭舌平帽、大耳机、芥末黄领结 | 一直在听央行发布会，跟着「鸽派 / 鹰派」点头 |
| eva | **Q9** | 量化 Quant | 石墨色机器人（Eva 同一副骨架）、琥珀 LED 面罩、天线头是绿色信号灯、胸口 Σ β α | 双键盘最快；眼睛里滚因子代码 |
| grey | **Harlan Pike**「The Brake」 | 风控合规 Risk & Compliance | 高个子、海军蓝长外套、圆顶硬礼帽、红领带、小胡子、放大镜 | 逐条核对；口头禅「not advice.」 |
| xiaoshan | **Lulu Park** | 研报发布 Research Publishing | 最小只；腮红、发髻、头戴麦克风、薰衣草色短西装、手里一块平板 | 9:30 准时发报告 |
| bully | **Boris Volkov**「Overnight」 | 数据回测 Data & Backtest | 最大只；橄榄绿卫衣（帽兜 + 抽绳）、红毛线帽（绒球）| 回测跑通宵，永远在打盹，只有按回车时醒一下 |
| size | **Sana Okafor** | 行业研究 Sector Research | 圆点眼；驼色西装、金色圆眼镜、高马尾 | 一个行业一个行业地翻财报 |

一次股票分析里谁干活（`live/stockdesk.py` 的 STAGES）：拉行情 Boris → 算技术指标 Kenji + Sana → 搜新闻 粒子球 + Ravi → 整理因子与上下文 Q9 → 模型研判 Victoria → 风控复核 Harlan → 出报告 Lulu（掷纸飞机 → 决策仪表盘卡片）。
