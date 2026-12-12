#!/bin/zsh
# hook/install.sh — 编译事件 hook，把它装到 ~/.ai-office/hook，并把派活映射表拷过去（已有的不覆盖）。
# 然后打印需要加进 ~/.claude/settings.json 的 hooks 配置；加 --apply 会自动合并（先备份成 settings.json.bak-dodo-office）。
# Build the event hook into ~/.ai-office/hook, copy the role tables, and print (or with --apply, merge) the Claude Code hooks config.
set -e
ROOT="${0:A:h:h}"
DATA="$HOME/.ai-office"
mkdir -p "$DATA"
command -v go >/dev/null || { echo "需要 Go 1.21+（brew install go）/ needs Go 1.21+"; exit 1; }
( cd "$ROOT/hook" && go build -trimpath -ldflags="-s -w" -o "$DATA/hook" hook.go )
echo "✓ hook → $DATA/hook"
for f in "$ROOT"/live/roles*.json; do [[ -f "$f" && ! -f "$DATA/${f:t}" ]] && cp "$f" "$DATA/"; done; true
echo "✓ role tables → $DATA/roles*.json"
HOOK="$DATA/hook"
PY="$(command -v python3)"
"$PY" - "$HOOK" "${1:-}" <<'PYEOF'
import json, os, shutil, sys
hook, mode = sys.argv[1], sys.argv[2]
ev = [('UserPromptSubmit', None), ('PreToolUse', '*'), ('PostToolUse', 'Agent|Task|Bash'), ('PostToolUseFailure', None),
      ('SubagentStart', None), ('SubagentStop', None), ('Stop', None), ('StopFailure', None)]
cfg = {}
for name, m in ev:
    e = {'hooks': [{'type': 'command', 'command': hook}]}
    if m:
        e['matcher'] = m
    cfg[name] = [e]
if mode != '--apply':
    print('\n把下面这段并进 ~/.claude/settings.json 的 "hooks"（或重新运行 hook/install.sh --apply）/ merge into ~/.claude/settings.json:\n')
    print(json.dumps({'hooks': cfg}, indent=2))
    sys.exit(0)
p = os.path.expanduser('~/.claude/settings.json')
s = json.load(open(p)) if os.path.exists(p) else {}
if os.path.exists(p) and not os.path.exists(p + '.bak-dodo-office'):   # 只在第一次备份：重复运行不会把原始备份盖掉
    shutil.copy(p, p + '.bak-dodo-office')
H = s.setdefault('hooks', {})
for name, lst in cfg.items():
    cur = H.setdefault(name, [])
    if not any(x.get('command') == hook for e in cur for x in e.get('hooks', [])):
        cur.extend(lst)
os.makedirs(os.path.dirname(p), exist_ok=True)
json.dump(s, open(p, 'w'), indent=2, ensure_ascii=False)
print(f'✓ merged hooks into {p} (backup: settings.json.bak-dodo-office)')
PYEOF
echo "暂停记录：touch $DATA/OFF   ·   pause: touch $DATA/OFF"
