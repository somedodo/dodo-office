// teams/registry.js — 团队包（行业皮肤）注册表。场景（scenes/）管「屋子长什么样」，团队包在场景上面一层，管「这家公司是谁」：
//   成员名册（每个工位坐谁：名字、头衔、外形、颜色、专属道具）、能用哪些场景、派活时 hook 认人的关键词表（~/.ai-office/roles-<团队>.json）、命令栏的专属命令。
// 参谋席（GPT / Gemini / Qwen / Grok）所有团队共用；Dodo 在每个团队里都是总调度（Claude 拍板），可以换装，身份不变。
// 新增一个团队：写 teams/<id>.js（照 finance.js），在 TEAM_IDS 里加上 id；场景写进 scenes/ 并在 scenes/registry.js 的 SCENE_IDS 里注册；
//   服务器 live/serve.py 的 TEAMS 加上 id；hook 的关键词表放 ~/.ai-office/roles-<id>.json（hook 不用重新编译）。接口说明见 scenes/README.md §9。
export const TEAM_IDS = ['space', 'genome', 'finance', 'game'];   // 2026-12-10：视频团队退役（teams/video.js 留着备查，不再注册），换成太空团队 Dodo Orbital；   // 顺序 = 团队切换器里的顺序 = D 键轮换顺序（soon 的跳过）
const LOAD = id => import(`./${id}.js`).then(m => m.default);

export async function loadTeams() {
  const mods = await Promise.all(TEAM_IDS.map(id => LOAD(id).catch(e => { console.error('team load failed', id, e); return null; })));
  const out = {}; mods.forEach((m, i) => { if (m) out[TEAM_IDS[i]] = window.OFFICE_I18N ? window.OFFICE_I18N.team(m) : m; }); return out;
}
// 场景属于哪个团队（?scene=trading 直接进金融团队）
export function teamOfScene(teams, sid) { for (const id of TEAM_IDS) { const T = teams[id]; if (T && !T.soon && (T.scenes || []).includes(sid)) return id; } return null; }
export const liveTeams = teams => TEAM_IDS.filter(id => teams[id] && !teams[id].soon);
