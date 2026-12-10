// teams/genome.js — 基因团队「Dodo Genomics」（研究 DNA / 基因）。美术设定见 scenes/genome-artbible.md；角色在 genome-crew.js；屏幕内容在 genome-screens.js。
// 工位、站位、走位、键盘、屏幕、纸飞机全部复用视频团队那一套机制 —— 只换人、换场景（基因实验室 genelab）、换屏幕内容、换派活关键词（~/.ai-office/roles-genome.json）。
// 命令栏：基因团队激活时，输入基因符号或标识（TP53 / BRCA1 / CFTR / rs334 / P04637 / ENSG… / 「查 TP53」）直接交给 live/genedesk.py 查公开数据库，不经过 Opus、不花钱。
// 引擎一共 9 个工位、其中一个是 Dodo：Evan 列的 9 个岗位里「数据质控」和「伦理合规」合成一个人（Elias Brandt · 质量与合规）。
import { GEN_MAKERS } from './genome-crew.js';
import { DRAW, drawStructure, drawSeq, drawSeqHead, GEN_GENE, PAL_GENE } from './genome-screens.js';
const svg = b => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${b}</svg>`;

// 每个工位坐谁：name 短名（全息屏 / 任务板 / 超大屏）、full 全名、title 英文头衔、cn 中文头衔、nick 外号、h 头顶高度（未缩放，给标签定位）
// limb = 打字时伸出来的前臂颜色（= 袖子 / 手套），tagCol = 名牌底色，tint = 全息屏 / 任务板 / 超大屏上的个人色
const R = {
  dodo: { name: 'Dodo', full: 'Dodo', title: 'Chief Dispatcher', cn: '总调度 · Claude 拍板', h: 2.6, limb: '#e6ecea', tagCol: '#c4643f', tint: '#ff9a4a' },
  mireya: { name: 'Greta', full: 'Dr. Greta Lindqvist', nick: 'The PI', title: 'Chief Scientist', cn: '首席科学家', h: 2.85, limb: '#e6ecea', tagCol: '#1b8a7a', tint: '#3fe0c8' },
  cici: { name: 'Tomás', full: 'Tomás Ferreira', nick: 'Fold', title: 'Structural Biologist', cn: '结构生物学', h: 1.75, limb: '#4a7fd8', tagCol: '#2a6aa8', tint: '#65cbf3' },
  diandian: { name: 'Hana', full: 'Hana Kobayashi', nick: 'Footnote', title: 'Literature Researcher', cn: '文献研究', h: 2.1, limb: '#e6ecea', tagCol: '#9a7414', tint: '#ffd84a' },
  eva: { name: 'SEQ-9', full: 'SEQ-9', nick: 'Basecaller', title: 'Sequencing Platform', cn: '测序平台', h: 4.4, limb: '#eef2f1', tagCol: '#2f8a55', tint: '#5be38a' },
  grey: { name: 'Elias', full: 'Elias Brandt', nick: 'Sign-off', title: 'Quality & Ethics', cn: '质量与合规（数据质控·伦理合规）', h: 4.8, limb: '#e6ecea', tagCol: '#8a3a3a', tint: '#ff7a7a' },
  xiaoshan: { name: 'Lucía', full: 'Lucía Paredes', nick: 'Pipette', title: 'Wet-Lab Scientist', cn: '实验员', h: 1.6, limb: '#7b5cd6', tagCol: '#6a52b8', tint: '#b49cff' },
  bully: { name: 'Kwame', full: 'Kwame Asante', nick: 'Node Zero', title: 'Compute Cluster', cn: '计算集群', h: 5.25, limb: '#3a3f47', tagCol: '#3a4a6a', tint: '#7aa8ff' },
  size: { name: 'Yusuf', full: 'Yusuf Demir', nick: 'Pipeline', title: 'Bioinformatics', cn: '生物信息学', h: 2.4, limb: '#e6ecea', tagCol: '#5a7a2a', tint: '#a8e05a' },
};
const cnShort = r => r.cn.split(/[ ·（]/)[0];
const roster = Object.fromEntries(Object.entries(R).map(([k, r]) => [k, { ...r, make: GEN_MAKERS[k], tag: `${r.name} · ${cnShort(r)}` }]));

export default {
  id: 'genome', name: 'Dodo Genomics', cn: '基因团队', tagline: 'Genome lab · Building G · night run',
  accent: '#3fe0c8', icon: svg('<path d="M7 3c0 6 10 6 10 12s-10 6-10 6M17 3c0 6-10 6-10 12s10 6 10 6"/><path d="M8.5 6h7M8.5 18h7M10 9.5h4M10 14.5h4"/>'),
  scenes: ['genelab'], defaultScene: 'genelab',
  roster,
  overrides: {
    names: { ...Object.fromEntries(Object.entries(R).map(([k, r]) => [k, r.name])), orbs: 'Orbs' },
    jobs: { ...Object.fromEntries(Object.entries(R).map(([k, r]) => [k, `${r.title} · ${cnShort(r)}`])), orbs: 'Database probes', dodo: 'Chief Dispatcher · 总调度' },
    limb: Object.fromEntries(Object.entries(R).map(([k, r]) => [k, r.limb])),
    tagCol: Object.fromEntries(Object.entries(R).map(([k, r]) => [k, r.tagCol])),
    tint: { ...Object.fromEntries(Object.entries(R).map(([k, r]) => [k, r.tint])), orbs: '#5aa8ff' },
  },
  // 背墙任务板：一格一个岗位（按一次基因查询的先后：认基因 → 坐标 + 读序列 → 文献 → 蛋白 → 表达 → 结构 → 核对 → 档案）
  stages: [['GENE', 'size', '#a8e05a'], ['SEQUENCE', 'eva', '#5be38a'], ['PUBMED', 'diandian', '#ffd84a'], ['PROTEIN', 'cici', '#65cbf3'], ['LOCATION', 'xiaoshan', '#b49cff'], ['FOLD', 'bully', '#7aa8ff'], ['QC', 'grey', '#ff7a7a'], ['DOSSIER', 'mireya', '#3fe0c8']],
  // @全体成员：[名字, 岗位, description 开头的关键词, 英文]（关键词和 roles-genome.json 对得上）
  crewAll: [['Dr. Greta Lindqvist', '首席科学家', '首席科学家', 'chief scientist'], ['Yusuf Demir', '生物信息学', '生信', 'bioinformatics'], ['SEQ-9', '测序平台', '测序', 'sequencing'], ['Tomás Ferreira', '结构生物学', '结构', 'structure'], ['Hana Kobayashi', '文献研究', '文献', 'literature'], ['Lucía Paredes', '实验员', '实验', 'wet lab'], ['Elias Brandt', '质量与合规', '质控', 'qc & ethics'], ['Kwame Asante', '计算集群', '集群', 'cluster'], ['粒子球 Orbs', '数据库检索', '检索', 'search']],
  // 客厅闲聊（同一对人坐得近：Greta·Dodo、Lucía·Hana、Elias·Hana）
  chat: { mireya: ['the control?', 'n = 3, minimum', 'replicate it.', 'good data'], xiaoshan: ['tubes labelled ✓', 'gels at 9', 'ice bucket?', 'PCR done!'], diandian: ['cite it.', '1979 paper…', 'preprint?', 'see Fig. 2'], dodo: ['coffee? (not here)', 'all quiet', 'nice run', '☕'], grey: ['de-identified?', 'not medical advice', 'signed.', 'consent form?'] },
  screens: { draw: DRAW, cici: drawStructure, code: drawSeq, codeHead: drawSeqHead, tint: Object.fromEntries(Object.entries(R).map(([k, r]) => [k, r.tint])) },
  scroll: { gen: GEN_GENE, pal: PAL_GENE },
  hint: 'Type a gene — TP53 · BRCA1 · CFTR · rs334 · P04637 — or tell Dodo…   @council 开参谋会 · @全体成员 全员干活',
  commands: { gene: true },
  logo(c, S) {   // 换公司时屏幕中央那张卡上的标志：一段双螺旋 + 四色碱基对
    const cols = ['#5be38a', '#5aa8ff', '#ffd84a', '#ff5a5a'];
    for (let i = 0; i < 9; i++) { const y = S * (.18 + i * .08), ph = i * .7, x1 = S * (.5 + Math.sin(ph) * .2), x2 = S * (.5 - Math.sin(ph) * .2); c.strokeStyle = cols[i % 4]; c.lineWidth = S * .025; c.beginPath(); c.moveTo(x1, y); c.lineTo(x2, y); c.stroke(); }
    c.strokeStyle = '#3fe0c8'; c.lineWidth = S * .04; c.lineCap = 'round';
    for (const s of [1, -1]) { c.beginPath(); for (let k = 0; k <= 48; k++) { const yy = .14 + k / 48 * .72, ph = (yy - .18) / .08 * .7, x = S * (.5 + s * Math.sin(ph) * .2); k ? c.lineTo(x, S * yy) : c.moveTo(x, S * yy); } c.stroke(); }
  },
};
