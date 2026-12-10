# Dodo Genomics · Genome Lab · 美术设定（Art Bible）

> 基因团队（团队包 `teams/genome.js`）的第一个场景：`scenes/genelab.js`（场景 id `genelab`，切换器上叫 **Genome Lab**）。
> 先定这里，再动手建模；改场景、改成员时以这份为准。2026-10-25。

## 0. 一句话

**G 号楼后半夜还亮着的基因组实验室：白色环氧树脂台面 + 鼠尾草绿的墙裙 + 不锈钢，背墙一排测序仪的青绿色灯条在呼吸，右后角 -80 冰箱的数字屏发冷光，左前角生物安全柜里亮着一点紫外；过道地上嵌着一块「流动槽」LED 地砖，上空大屏前悬着一条慢慢转的 DNA 双螺旋 —— 一查基因，它就换成 AlphaFold 预测的那个蛋白。**

一家叫 Dodo Genomics 的小研究所 —— 不是电影里的赛博实验室，而是真实的测序平台夜班：干净、亮、有秩序，仪器才是主角；颜色从仪器的状态灯和数据里来（测序四色、AlphaFold 的置信度四色）。

和其它场景拉开：霓虹「紫粉青」、白天「奶油」、太空「冷白金属 + 黑夜」、浮岛「通透暖金」、书院「宣纸墨」、交易大厅「黑漆胡桃木琥珀」—— 基因实验室是 **「实验室白 + 鼠尾草绿 + 不锈钢，青绿灯条，数据四色点缀」**。

目标观感：一款上架的独立管理模拟游戏里的「生物实验室关卡」（参照 *Two Point Hospital* 的家具玩具感 + *Mini Metro* 的克制 + 真实仪器的造型语言）。

## 1. 原始参考（真实的地方和仪器）

| # | 参考 | 链接 | 要抄的东西 |
|---|---|---|---|
| R1 | Broad Institute Genomics Platform：2017 年 12 月收到第一台商用 NovaSeq，2023 年收到第一台 NovaSeq X Plus | https://www.broadinstitute.org/scientific-community/science/platforms/genomics/history · https://www.illumina.com/company/news-center/press-releases/2023/4ed94908-fde0-4a34-974d-03a0f4252053.html | **一排一模一样的测序仪**沿墙站成一列，白色机身 + 触摸屏；人很少，机器在干活 —— 背墙右段的测序仪排 |
| R2 | Wellcome Sanger Institute（Hinxton，Wellcome Genome Campus）：世界上最大的测序中心之一，2015 年建成独立的测序楼；数据走 iRODS、流程用 Nextflow | https://en.wikipedia.org/wiki/Wellcome_Sanger_Institute · https://wellcomegenomecampus.org/scienceandinnovation/scientificplatforms · https://www.tradelineinc.com/news/2015-6/sanger-institute-builds-genome-sequencing-facility | **校园**：低矮的实验楼、树、路灯（窗外）；测序楼「机器多人少」的秩序；计算集群是实验室的一部分（Node Zero 的机柜） |
| R3 | 华大 BGI / 深圳国家基因库 CNGB：2016 年启用，「三库两平台」，数字化平台里一排 150 台 BGISEQ-500 | https://www.genomeweb.com/node/116731 · https://en.genomics.cn/about.html · https://en.wikipedia.org/wiki/BGI_Group | **样本库**（-80 冰箱一排）+ **测序平台**并排；大量重复单元带来的节奏感 |
| R4 | Illumina NovaSeq X 系列：图案化流动槽（patterned flow cell），**每块 8 条独立 lane**，X Plus 可双流动槽 | https://assets.illumina.com/systems/sequencing-platforms/novaseq-x-plus/specifications.html · https://www.genengnews.com/topics/omics/illumina-reveals-new-high-throughput-instrument-novaseq-x/ | **流动槽 LED 地砖**：8 条 lane、六边形排布的纳米孔、测序四色的簇一闪一闪，扫描条走过去；测序仪正面一道青绿色状态灯条 |
| R5 | Oxford Nanopore PromethION 24：24 个可独立控制的流动槽位 | https://help.nanoporetech.com/en/articles/6639574-what-is-the-promethion · https://nanoporetech.com/products/sequence/promethion-24-48 | 测序机器人 SEQ-9 桌上那台扁盒子：一排 24 个槽位小灯 |
| R6 | AlphaFold DB：按 pLDDT 着色 —— 非常高 >90 深蓝、置信 70–90 浅蓝、低 50–70 黄、非常低 <50 橙 | https://alphafold.ebi.ac.uk/ · https://rbvi.ucsf.edu/chimerax/docs/user/alphafold-colors.html · https://deepmind.google/discover/blog/enabling-high-accuracy-protein-structure-prediction-at-the-proteome-scale/ | **蛋白结构全息**的配色：`#0053D6 / #65CBF3 / #FFDB13 / #FF7D45`（AlphaFold DB 网页图例的常用值）；图例原样标注 |
| R7 | 通用实验室设备：II 级生物安全柜（前面一道玻璃移门、柜内紫外灯）、-80 °C 立式冰箱（数字温度屏 + 门把手 + 报警灯）、PCR 仪（掀盖 + 96 孔）、台式离心机（圆盖）、荧光显微镜（双目 + 载物台）、多道移液器 | （日常实验室常识；只参考形态） | 五个标志性道具（§5）；II 级安全柜的紫外紫是这间屋子唯一的「紫」 |
| R8 | 标准遗传密码子（64 个密码子 → 20 种氨基酸 + 终止） | https://www.ncbi.nlm.nih.gov/Taxonomy/Utils/wprintgc.cgi?mode=c#SG1 | 背墙上的**密码子轮盘**海报：按标准密码子表现场画（数据是对的，不是装饰乱码） |

（只参考形态、配色、光；不下载、不使用任何照片或素材。所有画面都是代码现场生成。屏幕 / 卡片 / 全息上的基因数据只来自公开数据库的真实返回值，查不到的写「无数据」；纯装饰的东西（流动槽地砖、显微镜视野里的细胞）写 ILLUSTRATIVE，不冒充数据。）

### 从参考里提炼的要点
- **仪器是主角**：测序仪、冰箱、安全柜、离心机这些「白色大件」要比人显眼一号，造型规矩、圆角小、正面有屏和状态灯。
- **白 + 鼠尾草绿 + 不锈钢**：台面白色环氧树脂、柜体浅灰白、墙裙鼠尾草绿、台脚不锈钢；黄黑安全胶带只出现在冷冻区地面。
- **颜色从数据来**：测序四色（A 绿 / C 蓝 / G 黄 / T 红）只出现在流动槽、碱基读数、粒子球上；AlphaFold 四色只出现在蛋白结构上；青绿 `#3FE0C8` 是唯一的主色（灯条、屏幕标题、转场光边）。
- **夜班**：窗外是蓝调夜色的校园；屋里顶灯冷白但不刺眼，台下灯带、仪器灯条、冰箱屏是第二层光。

## 2. 配色

| 名字 | 色值 | 用在哪 |
|---|---|---|
| Lab White 实验室白 | `#EEF2F1` | 台面、仪器机身、白大褂 |
| Bench Grey 柜体灰 | `#C9D1D3` | 柜子、仪器侧板 |
| Sage 鼠尾草绿 | `#7FA595` | 墙裙、沙发、标签条 |
| Deep Sage 深鼠尾草 | `#3E5E57` | 踢脚、楼梯踏面、门框 |
| Steel 不锈钢 | `#AEB7BD` | 台脚、水槽、扶手 |
| Floor 地胶 | `#B9C1C4` | 无缝地胶（带细小碎点） |
| Teal 青绿（主色）| `#3FE0C8` | 仪器灯条、屏幕标题、键帽微光、转场光边 |
| UV Violet 紫外紫 | `#8A6CFF` | 只在生物安全柜里 |
| Freezer Ice 冷冻蓝 | `#8FD3FF` | -80 冰箱的数字屏、冷冻区灯 |
| Safety Yellow 安全黄 | `#F2C230` | 冷冻区地上的黄黑胶带、生物危害标志 |
| Night Campus 夜校园 | `#0E1A2C` → `#1D3550` | 窗外天空 |
| 测序四色 A/C/G/T | `#5BE38A` / `#5AA8FF` / `#FFD84A` / `#FF5A5A` | 流动槽、碱基读数、粒子球 |
| AlphaFold 四色 | `#0053D6` / `#65CBF3` / `#FFDB13` / `#FF7D45` | 蛋白结构（pLDDT） |

规则：白 / 灰 / 鼠尾草 / 不锈钢占 80%；青绿是唯一主角色；四色只跟着数据走，不当装饰色乱撒。

## 3. 材质
- **环氧树脂台面**：白、roughness .35（微微反光，屏幕和灯条在台面上有一道亮）；**柜体**：浅灰白 roughness .55；**不锈钢**：metalness .8 / roughness .3；**地胶**：浅灰 + 细小深浅碎点（贴图）、roughness .8；**玻璃**（安全柜移门、冰箱窗、窗户）：透明 .15–.25；**仪器面板**：白色亮面 roughness .3 + 黑色玻璃屏。
- 全部纯色件进 `kit.bake()` 合批；标牌一张图集（白底黑字 + 左边一道彩色条，像标签打印机打出来的标签）；仪器小屏一张图集。

## 4. 灯光
- 背景 `#0b1622`；半球光偏亮（天 `#e6f2f3` / 地 `#55646a`）；**主光**冷白 `#f2fbff` 从左上方打下来（投影）；**补光**淡青。
- 八盏点光：测序仪排青绿、生物安全柜紫外紫、冷冻区冰蓝、显微镜成像圆屏青、休息区暖光、参谋席（`name: 'council'`）、Dodo 的台灯、创作排头顶一盏冷白。
- 辉光 .26、阈值 .84：灯条和屏幕字微微晕开，墙不发白；曝光 1.02。
- `tone: { dark: true, holoGlass: true }`：屏幕用「深色玻璃底」普通混合（仪器屏是实物）。屏幕边框 `frame: 'instrument'`：白色注塑外壳 + 圆角 + 底边一道青绿状态灯条（holo3d 的 uTheme 5）。

## 5. 五个标志性道具
1. **测序仪排**：背墙右段 Q 排三台落地测序仪（白色机身、上半黑色触摸屏、正面一道会呼吸的青绿灯条、侧面流动槽仓门），机器人 SEQ-9 的工位就在它们前面；桌上一台 24 槽位的扁盒子测序仪，槽位小灯一格格亮。
2. **流动槽 LED 地砖**（场景中央）：过道地上嵌一块 6.4 × 1.2 m 的深色玻璃地砖，8 条 lane、六边形纳米孔里的簇按测序四色一闪一闪，扫描条来回走；有基因档案时，lane 里亮出那个基因的符号。平铺在地上，不挡任何人。标 ILLUSTRATIVE。
3. **上空 DNA 双螺旋 / 蛋白全息**：悬在上空大屏中间那一栏前面，慢慢转。平时是 DNA 双螺旋（两条磷酸骨架 + 四色碱基对）；查完基因、AlphaFold 有结构时换成那个蛋白（按 CA 原子画管子，螺旋粗、折叠片扁，按 pLDDT 四色着色），这是这一套的高光。
4. **-80 °C 冰箱排 + 生物安全柜**：右后角冷冻区三台立式超低温冰箱（数字屏、把手、报警灯），地上黄黑胶带；左前角一台 II 级生物安全柜（玻璃移门、柜内紫外紫），实验员 Lucía 站在它旁边的台阶上。
5. **显微镜 + 成像圆屏**：左墙一块大圆屏「LIVE-CELL IMAGING」（显微镜视野：细胞核蓝、骨架绿、分裂期染色体品红，细胞慢慢漂、偶尔分裂，标 ILLUSTRATIVE）；结构生物学家桌上一台荧光显微镜。**E 键** = 飞到圆屏前，整个画面变成显微镜视野。

另外：背墙密码子轮盘海报（标准遗传密码，现场按真表画）、紧急洗眼器绿牌、台式离心机（偶尔转一阵）、PCR 仪、冰盒里的样品管、样品接收台（干冰运输箱 + 登记簿）、休息区冰箱贴着「FOOD ONLY · NO SAMPLES」。

## 6. 布局（站位不动，只换家具）
- 站位、键盘、走位、屏幕位置全部沿用 `STATIONS / KB / ROUTE / HOLO_AT / COUNCIL / PIPE / WEBWIN`。
- **二楼参谋席（实验室版）**：「科学顾问委员会 SAB」挑台 —— 白色楼板 + 鼠尾草绿封边 + 不锈钢扶手 + 磨砂玻璃栏板，前沿一条青绿灯带；挑台下面一排样本存储柜（彩色冻存盒）+ 一台液氮罐 + 一台小型 -20 冰箱。
- **客厅 → 休息区 Break Room**：鼠尾草绿布艺沙发、Greta 的单人椅、Tomás 的圆墩、白色茶几上的实验室马克杯和一本期刊；SEQ-9 的充电座 = 带紫外消毒灯圈的仪器底座。
- **Bully 的位置 → Node Zero 的计算集群**：两台机柜（18 颗指示灯 = `dyn.leds`）+ 一张大懒人沙发，牌子 HPC CLUSTER · NODE 0。
- **Hilly 的发布台 → Lucía 的实验台**：她站在台阶式工作台上，旁边是生物安全柜。
- **门口收件台 → 样品接收台 SAMPLE RECEIVING**。
- **背墙互联网窗 → DATABASE PORT**（NCBI · Ensembl · UniProt · AlphaFold DB · PubMed · HPA）：粒子球去公开数据库取数据时飞进这里。
- **窗外**：左墙后段和背墙上方是蓝调夜色的校园 —— 低矮的实验楼（一格格亮着的窗）、树、路灯、远处一座带钟楼的老楼。

## 7. 化身
- **粒子球**：「核苷酸」—— Zip 绿（A）、Nova 红（T）、Sage 蓝（C），中心是黄色（G）。
- **纸飞机**：「样品单」—— 白纸折的飞机，翼尖一道青绿（像样品管的彩色标签），尾迹青绿。
- **护照印章**：圆形，墨色实验室青 `#1B8A7A`：GENOME LAB · BUILDING G / DODO GENOMICS · NIGHT RUN，中间一段双螺旋。

## 8. 环境声（默认静音，切换器上的喇叭打开）
- 冰箱压缩机和通风的低频嗡鸣（两组低频 + 带通噪声慢慢起伏）；
- 移液枪「咔哒」：吸 + 打两下，左右声像各异，隔几秒一组；
- 台式离心机偶尔转一阵（转速升起来的呜声 → 稳住 → 降下来）；
- 很偶尔一声仪器完成的「叮」（两个正弦）。全部现场合成，没有素材文件。

## 9. 成员（团队包 `teams/genome.js` + `teams/genome-crew.js`）

所有人胸前挂青绿色挂绳的 DODO GENOMICS 工牌；在实验区的人穿白大褂 —— 一眼看得出是同一家实验室。

**引擎里一共 9 个工位，其中一个是 Dodo**，所以是 Dodo + 8 位成员。Evan 列的 9 个岗位里，「数据质控」和「伦理合规」合成一个人：**质量与合规官**（真实的临床 / CLIA 基因组实验室里，QA/QC 和伦理合规常常就是同一个 Quality & Compliance 岗位）。要拆成两个人得给引擎加第 10 个工位（站位、键盘、走位、屏幕都要动）。

| 工位 | 人 | 头衔 | 外形 | 性格 / 小动作 |
|---|---|---|---|---|
| dodo | **Dodo** | 总调度 Chief Dispatcher（Claude 拍板） | 还是那个橙色本尊；白大褂、头顶推着一副青绿护目镜、工牌 | 身份不变：派活、汇总、拍板 |
| mireya | **Dr. Greta Lindqvist**「The PI」 | 首席科学家 Chief Scientist | 银色波波头、半月形老花镜挂着串珠链、长白大褂（胸口绣名字）、口袋里一支钢笔；手里一本黑色皮面实验记录本 | 只问一句「对照组呢？」；最后一个开口 |
| cici | **Tomás Ferreira**「Fold」 | 结构生物学 Structural Biologist | 个子小；一头深色卷发、红蓝 3D 眼镜（老派立体看结构）、蓝色丁腈手套；手里一个球棍分子模型 | 什么东西都在脑子里转一圈看折叠 |
| diandian | **Hana Kobayashi**「Footnote」 | 文献研究 Literature Researcher | 芥末黄开衫 + 敞开的白大褂、大圆玳瑁眼镜、低马尾、耳后夹一支铅笔；抱着一摞贴满彩色标签的论文 | 「没有引用就等于没发生」 |
| eva | **SEQ-9**「Basecaller」 | 测序平台 Sequencing Platform | 白色亮面仪器机身的机器人（Eva 同一副骨架）、弧形黑玻璃面罩、胸前一道青绿灯条 + 一个 8 lane 的流动槽仓门、天线头是一颗四色闪的小灯 | 双键盘最快；面罩里滚碱基读数 |
| grey | **Elias Brandt**「Sign-off」 | 质量与合规 Quality & Ethics（数据质控 · 伦理合规） | 高个子、白大褂扣到最上面、森林绿领结、整齐的侧分灰发、细框方眼镜；手里一块写字夹板 | 逐条核对；口头禅「de-identified?」 |
| xiaoshan | **Lucía Paredes**「Pipette」 | 实验员 Wet-Lab Scientist | 最小只；透明护目镜（青绿框）、紫色丁腈手套、发髻、白大褂；手里一支 8 道移液器 | 每根管子都贴标签；手速最快 |
| bully | **Kwame Asante**「Node Zero」 | 计算集群 Compute Cluster | 最大只；炭灰色连帽衫（胸前青绿 NODE 0 补丁）、毛线帽上一颗会闪的小灯、脖子上挂着大耳机 | 永远在打盹；只有任务进队列（解析结构）的时候醒一下 |
| size | **Yusuf Demir**「Pipeline」 | 生物信息学 Bioinformatics | 圆点眼；橄榄绿连帽衫外罩敞开的白大褂、粗黑框眼镜、一撮小胡子；手里一只小黄鸭（橡皮鸭调试法） | 什么都能写成一行 bash |

一次基因查询里谁干活（`live/genedesk.py` 的 STAGES）：认基因 Yusuf（NCBI Gene）→ 基因组坐标 Yusuf + SEQ-9（Ensembl，SEQ-9 读出编码序列）→ 查文献 Hana + 粒子球（PubMed）→ 蛋白功能 Tomás（UniProt）→ 表达与定位 Lucía（Human Protein Atlas）→ 拉结构 Tomás + Kwame（AlphaFold DB，Kwame 醒来解析 mmCIF）→ 交叉核对 Elias（各库一致性 + 合规）→ 出档案 Greta（掷纸飞机 → 基因档案卡；上空全息换成蛋白）。
