// teams/game.js — 游戏工作室团队「Dodo Interactive」：Evan 自己的游戏《万象星域 THE SEVEN SEALS》的开发组（仓库 ~/我的游戏/，总纲 docs/万象星域/00）。
// 美术设定见 scenes/game-artbible.md；角色在 game-crew.js；屏幕内容在 game-screens.js；命令栏 / 演出 / 卡片在 game-desk.js；后端 live/gamedesk.py（只读）。
// 工位、站位、走位、键盘、屏幕、纸飞机全部复用视频团队那一套机制 —— 只换人、换场景（Game Studio，scenes/studio.js）、换屏幕内容、换派活关键词（~/.ai-office/roles-game.json）。
// 命令栏：/status 项目进度卡 · /build 构建检查（只看不构建）· /planet 血月 星球设定卡 —— 交给 live/gamedesk.py，不经过 Opus、不花钱；/idea 一句话 —— 交给 Dodo 开 @council，Dodo 拍板。
// Evan 列了 9 个岗位、引擎一共 9 个工位其中一个是 Dodo：创意总监和叙事编剧合成一个人（Selene Ward），照 Supergiant 的做法（创意总监 Greg Kasavin 本人就是编剧）。
import { GAME_MAKERS } from './game-crew.js';
import { DRAW, drawCici, drawCode, drawCodeHead, GEN_GAME, PAL_GAME } from './game-screens.js';
import { route, run } from './game-desk.js';
const svg = b => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${b}</svg>`;

// 每个工位坐谁：name 短名（全息屏 / 任务板 / 超大屏）、full 全名、nick 外号、title 英文头衔、cn 中文头衔、h 头顶高度（未缩放，给标签定位）
// limb = 打字时伸出来的前臂颜色（= 袖子），tagCol = 名牌底色，tint = 全息屏 / 任务板 / 超大屏上的个人色
const R = {
  dodo: { name: 'Dodo', full: 'Dodo', title: 'Chief Dispatcher', cn: '总调度 · 监制（Claude 拍板）', h: 2.6, limb: '#1d1f24', tagCol: '#c4643f', tint: '#ff9a4a' },
  mireya: { name: 'Selene', full: 'Selene Ward', nick: 'Blood Moon', title: 'Creative Director & Narrative', cn: '创意总监 · 叙事', h: 2.95, limb: '#18181c', tagCol: '#8a1c2a', tint: '#ff4a5e' },
  cici: { name: 'Mika', full: 'Mika Tanabe', nick: 'Bevel', title: 'Tech Artist · Blender', cn: '技术美术', h: 1.75, limb: '#6b6f78', tagCol: '#b85f0a', tint: '#ff9a3a' },
  diandian: { name: 'Theo', full: 'Theo Lindgren', nick: 'Reverb', title: 'Audio & Composer', cn: '音效作曲', h: 2.3, limb: '#55603e', tagCol: '#8a6a14', tint: '#ffd24a' },
  eva: { name: 'PATCH-7', full: 'PATCH-7', nick: 'C#', title: 'Gameplay Programmer', cn: '玩法程序', h: 4.4, limb: '#3a3d44', tagCol: '#2c5d87', tint: '#4d9be6' },
  grey: { name: 'Hollis', full: 'Hollis Crane', nick: 'Repro', title: 'QA Tester', cn: 'QA 测试', h: 4.85, limb: '#7d828c', tagCol: '#2a7a4a', tint: '#3cff8a' },
  xiaoshan: { name: 'Juno', full: 'Juno Park', nick: 'Gantt', title: 'Producer · Schedule', cn: '制作人 · 排期', h: 1.6, limb: '#7cc8b0', tagCol: '#3f8a76', tint: '#7cc8b0' },
  bully: { name: 'Boone', full: 'Boone Kowalski', nick: 'Nightly', title: 'Build Engineer', cn: '构建打包', h: 5.3, limb: '#26324f', tagCol: '#33456e', tint: '#9fb8ff' },
  size: { name: 'Rhea', full: 'Rhea Solano', nick: 'Portal', title: 'Level Designer', cn: '关卡设计', h: 2.35, limb: '#5d6640', tagCol: '#b8561a', tint: '#ff9a3a' },
};
const cnShort = r => r.cn.split(/[ （]/)[0];
const roster = Object.fromEntries(Object.entries(R).map(([k, r]) => [k, { ...r, make: GAME_MAKERS[k], tag: `${r.name} · ${k === 'dodo' ? '总调度' : r.cn}` }]));

export default {
  id: 'game', name: 'Dodo Interactive', cn: '游戏工作室', tagline: 'THE SEVEN SEALS · 万象星域 dev team',
  accent: '#ff2a3d', icon: svg('<rect x="2.5" y="7" width="19" height="11" rx="5"/><path d="M7 10.5v4M5 12.5h4"/><circle cx="15.5" cy="11.2" r=".9" fill="currentColor"/><circle cx="18" cy="13.6" r=".9" fill="currentColor"/>'),
  scenes: ['studio'], defaultScene: 'studio',
  roster,
  overrides: {
    names: { ...Object.fromEntries(Object.entries(R).map(([k, r]) => [k, r.name])), orbs: 'Sprites' },
    jobs: { ...Object.fromEntries(Object.entries(R).map(([k, r]) => [k, `${r.title} · ${cnShort(r)}`])), orbs: 'Reference research', dodo: 'Chief Dispatcher · 总调度' },
    limb: Object.fromEntries(Object.entries(R).map(([k, r]) => [k, r.limb])),
    tagCol: Object.fromEntries(Object.entries(R).map(([k, r]) => [k, r.tagCol])),
    tint: { ...Object.fromEntries(Object.entries(R).map(([k, r]) => [k, r.tint])), orbs: '#ff9ec4' },
  },
  // 背墙任务板：一格一个岗位（一条命令的先后：读提交 → 美术 → 故事 → 关卡 → 音频 → 测试 → 构建 → 排期 → 参考图）
  stages: [['GIT', 'eva', '#4d9be6'], ['ART', 'cici', '#ff9a3a'], ['STORY', 'mireya', '#ff4a5e'], ['LEVEL', 'size', '#ff9a3a'], ['AUDIO', 'diandian', '#ffd24a'], ['QA', 'grey', '#3cff8a'], ['BUILD', 'bully', '#9fb8ff'], ['SCHEDULE', 'xiaoshan', '#7cc8b0'], ['REFS', 'orbs', '#ff9ec4']],
  // @全体成员：[名字, 岗位, description 开头的关键词, 英文]（关键词和 roles-game.json 对得上）
  crewAll: [['Selene Ward', '创意总监 · 叙事', '叙事', 'narrative'], ['PATCH-7', '玩法程序', '代码', 'gameplay code'], ['Mika Tanabe', '技术美术', '建模', 'tech art'], ['Rhea Solano', '关卡设计', '关卡', 'level design'], ['Theo Lindgren', '音效作曲', '音效', 'audio'], ['Hollis Crane', 'QA 测试', '测试', 'qa'], ['Juno Park', '制作人 · 排期', '排期', 'schedule'], ['Boone Kowalski', '构建打包', '构建', 'build'], ['像素精灵 Sprites', '资料调研', '调研', 'research']],
  // 客厅闲聊（同一对人坐得近：Selene·Dodo、Juno·Theo、Hollis·Theo）
  chat: { mireya: ['what game is it?', 'portal, not ship.', 'cut it.', 'mochi reacts?'], xiaoshan: ['P1: 12-31', 'scope it down', 'standup 10:00', 'on track ✓'], diandian: ['♪ blood moon', 'howl take 7', 'more reverb?', 'boss stinger!'], dodo: ['playtest?', 'all quiet', 'ship it', '🎮'], grey: ['repro 5/5', 'clipped thru', 'softlock?', 'works on mine'] },
  screens: { draw: DRAW, cici: drawCici, code: drawCode, codeHead: drawCodeHead, tint: Object.fromEntries(Object.entries(R).map(([k, r]) => [k, r.tint])) },
  scroll: { gen: GEN_GAME, pal: PAL_GAME },
  hint: '/status · /build · /planet 血月 · /idea 一句话 — or tell Dodo…   @council 开参谋会 · @全体成员 全员干活',
  commands: { game: true },
  route, run,   // chat.js：命令栏先问团队包认不认（/status /build /planet /idea），认得就交给这里
  logo(c, S) {   // 换公司时屏幕中央那张卡上的标志：一只手柄 + 一轮血月
    c.fillStyle = '#ff2a3d'; c.shadowColor = '#ff2a3d'; c.shadowBlur = S * .08; c.beginPath(); c.arc(S * .7, S * .3, S * .13, 0, Math.PI * 2); c.fill(); c.shadowBlur = 0;
    c.strokeStyle = '#4d9be6'; c.lineWidth = S * .055; c.lineJoin = 'round'; c.beginPath(); c.roundRect(S * .12, S * .4, S * .76, S * .36, S * .18); c.stroke();
    c.lineCap = 'round'; c.beginPath(); c.moveTo(S * .3, S * .5); c.lineTo(S * .3, S * .66); c.moveTo(S * .22, S * .58); c.lineTo(S * .38, S * .58); c.stroke();
    c.fillStyle = '#e8eef6'; for (const [x, y] of [[.62, .53], [.7, .61]]) { c.beginPath(); c.arc(S * x, S * y, S * .035, 0, Math.PI * 2); c.fill(); }
  },
};
