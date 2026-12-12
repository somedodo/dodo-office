# Dodo 办公室

**给 Claude Code 的 AI 员工造一间 3D 办公室。**

Claude Code 每派一个子助手、每调一次工具、每交一次活，办公室里就有一个小人起身、接住纸飞机、跑回工位开始敲键盘——全息屏上滚的就是那个助手此刻真正在干的事。Dodo（橙色方块，也就是 Claude）是总调度，你是老板。

[English → README.md](README.md)

![太空版 Dodo Orbital](docs/space-team.png)

## 能干什么

- **只读观察窗**：一个 Go 写的小 hook 把每个事件（来了新指令、工具调用、子助手开始/结束、出错）压成一行追加到 `~/.ai-office/events.jsonl`，办公室实时回放：谁在干、干什么、干了多久、有没有出错。不记你打的字、文件内容和完整命令；到底记了什么见[下面的清单](#hook-到底记了什么)。
- **真实 token 表**：直接读 Claude Code 自己的会话日志，显示今天用了多少 token、按 API 价折算多少钱，按小时 / 会话 / 子助手分。
- **接入你自己的 AI，直接发消息**：第一次打开会问你用哪个 AI——Claude Code、Claude / OpenAI / Gemini / DeepSeek / OpenRouter 的 API Key、任何 OpenAI 兼容接口，或本机 Ollama。选一个，就能在底部输入框像平常用 AI 一样聊天。接的是 Claude Code 时，Dodo 还能用工具、派子助手，你在屋里看着他们干活；交活时卡片朝镜头飞过来。
- **参谋会**：`@council 议题` 让 GPT（Codex CLI）、Gemini、本机 Qwen（Ollama）、Grok 多轮出方案，**Claude 拍板**并记下决议。没配 key 的参谋就坐在工位上挂着「还没入职」。
- **四个版本**：太空版（主场景）、基因版、金融版、游戏版。按 **D** 切换——换屋子、换人、换屏幕，命令栏也换成这一行的真实数据台。

| 版本 | 场景 | 命令栏 | 数据 |
|---|---|---|---|
| **太空版** Dodo Orbital | 被剖开的空间站舱段，窗外是按真实 UTC 转的地球（按 **E** 飘到窗边） | `/iss` 空间站在哪 · `/launch` 近期发射 · `/neo [名字]` 近地小行星 · `/sun` 太空天气 | wheretheiss.at、The Space Devs、NASA/JPL、NOAA SWPC（免费、不要 key） |
| **基因版** Dodo Genomics | 基因实验室，AlphaFold 蛋白 3D 全息 | 基因符号 / rsID / UniProt / Ensembl 号，例如 `TP53` | NCBI、Ensembl、UniProt、AlphaFold DB、HPA（免费、不要 key） |
| **金融版** Dodo Capital | 交易大厅 + 实时行情墙 | 股票代码，例如 `AAPL` `600519` `00700` | 行情墙用 Yahoo；分析接 [daily_stock_analysis](https://github.com/ZhuLinsen/daily_stock_analysis)，**要自己先装好**并填 `dsa_dir` |
| **游戏版** Dodo Interactive | 游戏工作室，墙上有传送门 | `/status` · `/build` · `/planet 名字` · `/idea 一句话` | 你自己的游戏仓库，只读，**要先填** `game_repo` |

终端里也能用同样的命令（`bin/space iss`、`bin/gene TP53` …），你用大白话问 Dodo，它也会自己调这些命令。

> 金融卡片仅供研究，**不构成投资建议**，从不下单；基因卡片仅供科研科普，**不构成医疗建议**。

## 快速开始

需要 Python 3.9+、Node 18+（只为 `npm install`）。在 macOS 上做和测的，Linux 没测过；`bin/` 和 `hook/install.sh` 要用 `zsh`。

```bash
git clone https://github.com/somedodo/dodo-office.git
cd dodo-office
npm install                # three.js
python3 live/serve.py      # 然后打开 http://127.0.0.1:8930/
```

打开就是太空版，会弹出「接入你的 AI」：选一家、贴上 key（Claude Code 和 Ollama 不用 key），点「保存并测试」，然后直接打字。

![接入你的 AI](docs/connect-ai.png)

key 只存在 `~/.ai-office/config.json`（0600），页面读不回来。

**可选：看 Claude Code 干活。** 想让你真实的 Claude Code 会话（子助手、工具调用、token 花费）在屋里演出来，装上事件 hook（要 Go 1.21+）：

```bash
./hook/install.sh --apply  # 编译 ~/.ai-office/hook 并加进 ~/.claude/settings.json（会先备份）
bin/dodo                   # 起服务器并用独立窗口打开办公室
```

`bin/dodo orbital | genome | finance | game` 直接进某个版本；`bin/dodo stop` 关服务器；`touch ~/.ai-office/OFF` 暂停 hook；只想看看就在办公室里按 **W** 放忙碌演示。

界面跟着浏览器语言走（中文 / 英文），也可以用 `?lang=zh`、`?lang=en` 指定。

快捷键：**D** 换版本 · **S** 换屋子 · **1–8 / Z** 推近工位（**0** / **R** / 双击回全景）· **P** 任务板 · **H** 超大屏 · **T** token 表 · **L** 事件流 · **C / B** 参谋会 · **E / F** 观景窗（太空）· **Q** 行情墙 · **J** 跳进传送门 · **Esc** 返回。

## 配置

本机路径写在 `~/.ai-office/config.json`（不进仓库），每一项也可以用环境变量 `OFFICE_<KEY>`：`owner`（Dodo 怎么称呼你）、`workdir`（Dodo 干活的目录，默认是空目录 `~/.ai-office/workspace`）、`claude_permission_mode`、`game_repo`、`dsa_dir`、`portal_dir`、`portal_port`。聊天框背后接哪个 AI 存在 `ai` 一节（「接入你的 AI」面板写的；key 留空就用对应的环境变量）。参谋的 key 只从环境变量读：`GEMINI_API_KEY`、`XAI_API_KEY`。

## 安全和隐私

**服务器**只绑 `127.0.0.1`；所有 `/cmd*` 接口要每次启动随机生成的令牌 + 同源 JSON 请求，不回 CORS 头；令牌只在同源打开办公室页面时写进页面，别的网站读不到。太空、基因、游戏三个数据台都是只读的。

**接 Claude Code 聊天时**，是在 `workdir` 里跑 `claude -p`，按你平时的权限规则走。无头模式没法弹窗问你，所以没放行的操作一律拒绝。想让 Dodo 放手干，可以把 `claude_permission_mode` 设成 `acceptEdits` 或 `bypassPermissions`；后者等于允许它在你电脑上跑任何命令，想清楚再开。

### hook 到底记了什么

hook 什么都不打印、永远 exit 0，改变不了 Claude Code 的行为。它只往 `~/.ai-office/events.jsonl`（0600）写：

- 事件类型、时间、会话短号、项目文件夹名；
- 工具调用：工具名 + 一个短目标，最多 60 字（命令的说明或程序名、文件名、搜索词、网站域名）；
- 子助手：任务标题最多 100 字，结果开头几行最多 140 字；
- Claude 这一轮以问句结尾时，那句问话最多 80 字；出错时，报错的前 100 字；
- 子助手结果里提到的第一个本机文件路径，用来在卡片上打开它。

常见的密钥和令牌格式会打码。你打的字**不记**；想在办公室里显示开头 40 个字，运行 `touch ~/.ai-office/SHOW_PROMPTS`。

## 致谢 · 许可

three.js（MIT）· 缓动小函数来自 [lemo-opuscar](https://github.com/lemomo-ai/lemo-opuscar)（MIT）· Fredoka、站酷快乐体（SIL OFL 1.1）· 地球贴图：NASA Blue Marble / Black Marble（公有领域）。本项目 [MIT](LICENSE)，随附的第三方文件见 [THIRD_PARTY.md](THIRD_PARTY.md)。
