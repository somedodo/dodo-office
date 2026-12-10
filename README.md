# Dodo Office

**A 3D office where your Claude Code agents come to work.**

Every time Claude Code dispatches a subagent, runs a tool or finishes a task, a little character in this office gets up, catches a paper airplane, runs to their desk and starts typing — the code really scrolling on their holo screen is what that agent is doing right now. Dodo (the orange block, i.e. Claude) is the chief dispatcher at the front desk; you are the boss.

[中文说明 → README.zh-CN.md](README.zh-CN.md)

![Dodo Orbital — the Space edition](docs/space-team.png)

## What it does

- **Read-only window onto Claude Code.** A tiny Go hook appends one line per event (prompt, tool call, subagent start/stop, failure) to `~/.ai-office/events.jsonl`. The office replays that file live: who is working, on what, for how long, and whether it failed. It never records prompt text, file contents or full commands — summaries are redacted and cut to 100 characters.
- **Real token meter.** The office reads Claude Code's own session logs and shows today's tokens and the API-equivalent cost, per hour, per session and per subagent.
- **Connect your own AI and just chat.** The first time you open the office it asks which AI to use — Claude Code, a Claude / OpenAI / Gemini / DeepSeek / OpenRouter API key, any OpenAI-compatible endpoint, or a local Ollama model. Pick one and type in the box at the bottom like any AI chat. With Claude Code connected, Dodo can also use tools and dispatch subagents, and you watch them work in the room; finished work comes back as a card thrown at the camera.
- **Advisor council.** `@council <topic>` asks GPT (Codex CLI), Gemini, a local Qwen (Ollama) and Grok for proposals over several rounds; **Claude decides** and records the decision. Advisors without a key just sit at their desks as "not hired yet".
- **Four editions.** Space (the main one), Genome, Finance and Game. Press **D** to switch: different room, different crew, different screens, and a different live-data desk in the command bar.

| Edition | Room | Command bar | Data (all free, no key) |
|---|---|---|---|
| **Space** · Dodo Orbital | A cut-away space-station module over a real-time Earth (press **E** to float to the window) | `/iss` · `/launch` · `/neo [name]` · `/sun` | wheretheiss.at, The Space Devs (Launch Library 2), NASA/JPL SSD API, NOAA SWPC |
| **Genome** · Dodo Genomics | Genome lab with a 3D AlphaFold protein hologram | a gene symbol / rsID / UniProt / Ensembl id, e.g. `TP53` | NCBI Gene / PubMed / dbSNP, Ensembl, UniProt, AlphaFold DB, HPA |
| **Finance** · Dodo Capital | Trading floor with a live ticker wall | a ticker, e.g. `AAPL` `600519` `00700` | Yahoo chart API for the wall; analysis via [daily_stock_analysis](https://github.com/ZhuLinsen/daily_stock_analysis) (optional, separate project) |
| **Game** · Dodo Interactive | Game studio with a portal on the wall | `/status` · `/build` · `/planet <name>` · `/idea …` | your own game repo, read-only (`game_repo` in config) |

The same commands work in a terminal (`bin/space iss`, `bin/gene TP53`, …) and Dodo uses them itself when you ask in plain words.

> Finance cards are for research only and are **not investment advice**; nothing ever places an order. Genome cards are for research and education and are **not medical advice**.

## Quick start

Needs Python 3.10+ and Node 18+ (only for `npm install`). macOS; Linux should work (untested).

```bash
git clone https://github.com/somedodo/dodo-office.git
cd dodo-office
npm install                # three.js
python3 live/serve.py      # then open http://127.0.0.1:8930/
```

The office opens in the Space edition and asks you to **connect your AI**. Pick one, paste a key (or choose Claude Code / Ollama, which need none), press *Save & test*, and start typing.

![Connect your AI](docs/connect-ai.png)

Keys stay in `~/.ai-office/config.json` (mode 0600) and are never sent back to the page.

**Optional — watch Claude Code work.** To see your real Claude Code sessions (subagents, tool calls, token spend) play out in the room, install the event hook (needs Go 1.21+):

```bash
./hook/install.sh --apply  # builds ~/.ai-office/hook and adds it to ~/.claude/settings.json (backs it up first)
bin/dodo                   # starts the server and opens the office in its own window
```

`bin/dodo orbital | genome | finance | game` opens straight into an edition; `bin/dodo stop` closes the server; `touch ~/.ai-office/OFF` pauses the hook. Just looking? Open <http://127.0.0.1:8930/?demo=1>.

### Keys

**D** switch edition · **S** switch room · **1–8 / Z** close-up on a desk (**0** / **R** / double-click = back to the full view) · **P** task board · **H** mega-screen · **T** token meter · **K** keyboards · **G** lounge · **C / B** council · **O** the orbs · **L** event log · **W** busy demo · **E / F** window and floor window (space) · **M** map markers · **Q** ticker wall · **J** jump through the studio portal · **Esc** back.

## Configuration

Machine-specific paths live in `~/.ai-office/config.json` (never in the repo). Every key can also be set as `OFFICE_<KEY>` in the environment.

```json
{
  "workdir": "~/code",
  "game_repo": "~/my-game",
  "dsa_dir": "~/daily_stock_analysis",
  "portal_dir": "~/my-web-game",
  "portal_port": 5191
}
```

The AI behind the chat box is the `ai` section, written by the *Connect your AI* panel. If you leave the key empty it falls back to the usual environment variable (`ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY`, `DEEPSEEK_API_KEY`, `OPENROUTER_API_KEY`). Advisor keys come from the environment only: `GEMINI_API_KEY`, `XAI_API_KEY`; GPT goes through the `codex` CLI, Qwen through a local Ollama.

## Safety

The server only binds `127.0.0.1`. Every `/cmd*` endpoint requires a random per-start token plus a same-origin JSON request; no CORS. The token is written into the office page only when that page is opened same-origin from the server, so other websites can't read it. The hook never writes to stdout and always exits 0, so it can't change what Claude Code does. The space, genome and game desks are read-only.

## Layout

```
3d/          the office (Three.js, no build step): main.js engine, scenes/ rooms, teams/ crews + desks
live/        local server (serve.py), command bar (officecmd.py), council, token usage, the four data desks
hook/        the Claude Code event hook (Go) + installer
bin/         dodo, space, gene, stock, game, council
vendor/      small helpers + OFL fonts
```

Code comments are mostly in Chinese — this started as one person's office.

## Credits

three.js (MIT) · easing helpers from [lemo-opuscar](https://github.com/lemomo-ai/lemo-opuscar) (MIT) · Fredoka & ZCOOL KuaiLe (SIL OFL 1.1) · Earth textures: NASA Blue Marble Next Generation, Blue Marble Clouds and Black Marble (public domain) · data from wheretheiss.at, The Space Devs, NASA/JPL, NOAA SWPC, NCBI, Ensembl, UniProt, EMBL-EBI AlphaFold DB, Human Protein Atlas.

## License

[MIT](LICENSE)
