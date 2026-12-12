// AI 员工办公室 · Claude Code 事件 hook（只读观察窗）
//
// 只做一件事：把 Claude Code 的一次事件压成一行 JSON，追加到 ~/.ai-office/events.jsonl。
// - 不记 prompt 全文、不记文件内容、不记命令全文；摘要先脱敏再截到 ≤100 字。
// - 任何错误都静默，永远 exit 0、不往 stdout/stderr 写任何东西（UserPromptSubmit 的 stdout 会进上下文，必须安静）。
// - 关掉：touch ~/.ai-office/OFF（hook 立刻什么都不做）；测试事件：环境变量 AI_OFFICE_TEST=1 → 行里带 "test":1。
// 团队（行业皮肤，2026-10-25）：~/.ai-office/team = finance 时派活按 roles-finance.json 认人，事件里多一个 "team"。
// 编译：cd ~/.ai-office/src && go build -trimpath -ldflags="-s -w" -o ../hook hook.go
package main

import (
	"bytes"
	"encoding/json"
	"io"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"time"
	"unicode/utf8"
)

type input struct {
	SessionID    string          `json:"session_id"`
	Event        string          `json:"hook_event_name"`
	ToolName     string          `json:"tool_name"`
	ToolInput    json.RawMessage `json:"tool_input"`
	ToolResponse json.RawMessage `json:"tool_response"`
	ToolUseID    string          `json:"tool_use_id"`
	Error        string          `json:"error"`
	IsInterrupt  bool            `json:"is_interrupt"`
	DurationMs   float64         `json:"duration_ms"`
	AgentID      string          `json:"agent_id"`
	AgentType    string          `json:"agent_type"`
	Prompt       string          `json:"prompt"`
	LastMsg      string          `json:"last_assistant_message"`
	Cwd          string          `json:"cwd"`
}

type agentInput struct {
	Description  string `json:"description"`
	Prompt       string `json:"prompt"`
	SubagentType string `json:"subagent_type"`
	Model        string `json:"model"`
	Background   bool   `json:"run_in_background"`
	Name         string `json:"name"`
}

type bashInput struct {
	Command    string `json:"command"`
	Background bool   `json:"run_in_background"`
}

type agentResp struct {
	Status          string          `json:"status"`
	AgentID         string          `json:"agentId"`
	TotalTokens     float64         `json:"totalTokens"`
	TotalDurationMs float64         `json:"totalDurationMs"`
	TotalToolUses   float64         `json:"totalToolUseCount"`
	Content         json.RawMessage `json:"content"`
}

type role struct {
	ID       string   `json:"id"`
	Keywords []string `json:"keywords"`
}
type roleTable struct {
	Default string            `json:"default"`
	ByType  map[string]string `json:"by_subagent_type"`
	Roles   []role            `json:"roles"`
}

var (
	reKey    = regexp.MustCompile(`(?i)\b(sk|pk|rk|ghp|gho|ghs|github_pat|xox[abprs]|akia|aiza|hf|glpat)[-_a-zA-Z0-9]{8,}`)
	reKV     = regexp.MustCompile(`(?i)(password|passwd|pwd|token|secret|api[_-]?key|密码|口令|密钥)\s*[:=：]\s*\S+`)
	reLong   = regexp.MustCompile(`[A-Za-z0-9+/_=\-]{28,}`)
	reMail   = regexp.MustCompile(`[\w.+\-]+@[\w\-]+\.[\w.\-]+`)
	reNum    = regexp.MustCompile(`\d[\d \-]{7,}\d`)
	reSpace  = regexp.MustCompile(`\s+`)
	reRender = regexp.MustCompile(`(?i)(still\.mjs|video\.mjs|mux\.sh|render\.(?:sh|mjs|py|js)|remotion\s+render|hyperframes\s+render|blender\b[^|;&]*\s-b\b|ffmpeg\b)`)
	reAsk    = regexp.MustCompile(`(?i)(要不要|需不需要|可以吗|行吗|好吗|对吗|是否|你选|你挑|选哪|哪个|哪一|拍板|等你|需要你|你来定|你决定|确认一下|请确认|shall i|should i|do you want|would you like|which one|let me know|confirm)`)
)

func clean(s string, n int) string {
	if s == "" {
		return ""
	}
	if len(s) > 4000 {
		s = s[:4000]
	}
	s = reKV.ReplaceAllString(s, "$1=[…]")
	s = reKey.ReplaceAllString(s, "[key]")
	s = reMail.ReplaceAllString(s, "[email]")
	s = reLong.ReplaceAllString(s, "[…]")
	s = reNum.ReplaceAllString(s, "[num]")
	s = strings.TrimSpace(reSpace.ReplaceAllString(s, " "))
	if utf8.RuneCountInString(s) > n {
		r := []rune(s)
		s = string(r[:n-1]) + "…"
	}
	return s
}

// 当前激活的团队（行业皮肤）：~/.ai-office/team 里写着 video / finance / …；没有或不认识 = 视频团队（原来的 roles.json）
var reTeam = regexp.MustCompile(`^[a-z0-9-]{1,20}$`)

func teamOf(home string) string {
	b, err := os.ReadFile(filepath.Join(home, ".ai-office", "team"))
	if err != nil {
		return ""
	}
	t := strings.ToLower(strings.TrimSpace(string(b)))
	if !reTeam.MatchString(t) || t == "video" {
		return ""
	}
	return t
}

func pickRole(home, team, desc, prompt, stype string) string {
	var b []byte
	var err error = os.ErrNotExist
	if team != "" { // 金融等其它团队：roles-<团队>.json；读不到就退回视频团队的表
		b, err = os.ReadFile(filepath.Join(home, ".ai-office", "roles-"+team+".json"))
	}
	if err != nil {
		b, err = os.ReadFile(filepath.Join(home, ".ai-office", "roles.json"))
	}
	if err != nil {
		return "eva"
	}
	var t roleTable
	if json.Unmarshal(b, &t) != nil {
		return "eva"
	}
	if r, ok := t.ByType[stype]; ok && r != "" {
		return r
	}
	d := strings.ToLower(desc)
	p := strings.ToLower(prompt)
	if len(p) > 3000 {
		p = p[:3000]
	}
	best, bestScore := "", 0
	for _, r := range t.Roles {
		sc := 0
		for _, k := range r.Keywords {
			k = strings.ToLower(k)
			if k == "" {
				continue
			}
			sc += 3*strings.Count(d, k) + strings.Count(p, k)
		}
		if sc > bestScore {
			best, bestScore = r.ID, sc
		}
	}
	if best == "" {
		if t.Default != "" {
			return t.Default
		}
		return "eva"
	}
	return best
}

var reOpen = regexp.MustCompile(`^<([A-Za-z][\w\-]*)[^>]*>`)

func stripTags(p string) (string, string) {
	first := ""
	for i := 0; i < 20; i++ {
		p = strings.TrimSpace(p)
		if strings.HasPrefix(p, "[Image") {
			if k := strings.Index(p, "]"); k >= 0 {
				p = p[k+1:]
				continue
			}
		}
		m := reOpen.FindStringSubmatch(p)
		if m == nil {
			break
		}
		if first == "" {
			first = m[1]
		}
		end := strings.Index(p, "</"+m[1]+">")
		if end < 0 {
			break
		}
		p = p[end+len(m[1])+3:]
	}
	return strings.TrimSpace(p), first
}

// 最后一句是不是在问 Evan（等拍板）
func asks(msg string) (bool, string) {
	m := strings.TrimSpace(msg)
	if m == "" {
		return false, ""
	}
	tail := m
	if r := []rune(m); len(r) > 240 {
		tail = string(r[len(r)-240:])
	}
	lines := strings.Split(strings.TrimSpace(tail), "\n")
	last := strings.TrimSpace(lines[len(lines)-1])
	last = strings.Trim(last, "*_` ")
	q := strings.HasSuffix(last, "?") || strings.HasSuffix(last, "？") || strings.HasSuffix(last, "?)") || strings.HasSuffix(last, "？）")
	if !q && reAsk.MatchString(last) {
		q = true
	}
	if !q {
		// 倒数第二行是问句、最后一行只是落款之类的短句
		if len(lines) >= 2 {
			prev := strings.Trim(strings.TrimSpace(lines[len(lines)-2]), "*_` ")
			if (strings.HasSuffix(prev, "?") || strings.HasSuffix(prev, "？")) && utf8.RuneCountInString(last) < 20 {
				q, last = true, prev
			}
		}
	}
	if !q {
		return false, ""
	}
	return true, clean(last, 80)
}

// 交活摘要：子助手最后那段话的头一两句（脱敏、≤140 字），给办公室的"交活卡片"用
var reMdLead = regexp.MustCompile(`^(#{1,6}\s+|[-*•]\s+|\d+[.)、]\s+|>\s*)`)

func summary(msg string) string {
	out := []string{}
	n := 0
	for _, ln := range strings.Split(msg, "\n") {
		ln = strings.TrimSpace(ln)
		ln = strings.Trim(reMdLead.ReplaceAllString(ln, ""), "*_` ")
		if ln == "" || strings.HasPrefix(ln, "```") || strings.HasPrefix(ln, "|") {
			continue
		}
		out = append(out, ln)
		n += utf8.RuneCountInString(ln)
		if n > 140 || len(out) >= 3 {
			break
		}
	}
	return clean(strings.Join(out, " "), 140)
}

// 消息里提到的第一个本机路径（~/… 或 /Users/…），取在磁盘上真实存在的最长前缀；给卡片的 "Open"（在访达里显示）用
var rePathStart = regexp.MustCompile(`(~/|/Users/)`)

func firstPath(msg, home string) string {
	if len(msg) > 20000 {
		msg = msg[len(msg)-20000:]
	}
	for _, loc := range rePathStart.FindAllStringIndex(msg, 12) {
		rest := msg[loc[0]:]
		if k := strings.IndexAny(rest, "`'\"\n<>|（）()，。、；：！？*[]"); k >= 0 {
			rest = rest[:k]
		}
		if len(rest) > 300 {
			rest = rest[:300]
		}
		for c := 0; c < 8 && rest != ""; c++ {
			rest = strings.TrimRight(rest, " .,:;!?")
			full := rest
			if strings.HasPrefix(full, "~/") {
				full = filepath.Join(home, full[2:])
			}
			if _, err := os.Stat(full); err == nil && full != home {
				return full
			}
			k := strings.LastIndex(rest, " ")
			if k < 0 {
				break
			}
			rest = rest[:k]
		}
	}
	return ""
}

func respText(raw json.RawMessage) string {
	var s string
	if json.Unmarshal(raw, &s) == nil {
		return s
	}
	var parts []struct {
		Type string `json:"type"`
		Text string `json:"text"`
	}
	if json.Unmarshal(raw, &parts) == nil {
		b := []string{}
		for _, p := range parts {
			if p.Text != "" {
				b = append(b, p.Text)
			}
		}
		return strings.Join(b, "\n")
	}
	return ""
}

func main() {
	defer func() { recover(); os.Exit(0) }()
	t0 := time.Now()
	raw, _ := io.ReadAll(io.LimitReader(os.Stdin, 64<<20))
	home, err := os.UserHomeDir()
	if err != nil {
		return
	}
	dir := filepath.Join(home, ".ai-office")
	if _, err := os.Stat(filepath.Join(dir, "OFF")); err == nil {
		return
	}
	var in input
	if json.Unmarshal(raw, &in) != nil {
		return
	}
	ev := map[string]any{"ts": t0.UnixMilli(), "ev": in.Event}
	if len(in.SessionID) >= 8 {
		ev["sid"] = in.SessionID[:8]
	}
	if in.AgentID != "" {
		ev["aid"] = in.AgentID
		if in.AgentType != "" {
			ev["atype"] = in.AgentType
		}
	}
	if in.Cwd != "" {
		ev["proj"] = clean(filepath.Base(in.Cwd), 40)
	}
	if os.Getenv("AI_OFFICE_TEST") != "" {
		ev["test"] = 1
	}
	isAgentTool := in.ToolName == "Agent" || in.ToolName == "Task"

	switch in.Event {
	case "UserPromptSubmit":
		// 桌面 App 会在 Evan 打的字前面拼上 <system-reminder>…</system-reminder> 之类的块；后台任务完成会以 <task-notification> 的形式进来。
		// 先剥掉开头这些标签块和 [Image: …] 行，剩下的才是 Evan 的话；什么都不剩（或是任务通知）就记成 notice。
		p, first := stripTags(in.Prompt)
		if p == "" || first == "task-notification" {
			ev["k"] = "notice"
		} else {
			ev["k"] = "prompt"
			// 你打的字默认不记（只记「来了一条新指令」）；想在办公室里看到开头几个字：touch ~/.ai-office/SHOW_PROMPTS
			if _, err := os.Stat(filepath.Join(dir, "SHOW_PROMPTS")); err == nil {
				ev["s"] = clean(p, 40)
			}
		}
	case "PreToolUse":
		if isAgentTool {
			var a agentInput
			_ = json.Unmarshal(in.ToolInput, &a)
			ev["k"] = "dispatch"
			ev["tid"] = in.ToolUseID
			ev["desc"] = clean(a.Description, 100)
			if a.SubagentType != "" {
				ev["stype"] = clean(a.SubagentType, 40)
			}
			if a.Model != "" {
				ev["model"] = clean(a.Model, 20)
			}
			if a.Background {
				ev["bg"] = true
			}
			team := teamOf(home)
			ev["role"] = pickRole(home, team, a.Description, a.Prompt, a.SubagentType)
			if team != "" {
				ev["team"] = team
			}
		} else if in.ToolName == "Bash" {
			var b bashInput
			_ = json.Unmarshal(in.ToolInput, &b)
			m := reRender.FindString(b.Command)
			if m == "" {
				ev["k"] = "tool"
				ev["tool"] = "Bash"
				ev["tid"] = in.ToolUseID
				if s := toolTarget("Bash", in.ToolInput); s != "" {
					ev["s"] = clean(s, 60)
				}
				break
			}
			ev["k"] = "render_start"
			ev["tid"] = in.ToolUseID
			lbl := strings.ToLower(strings.Fields(m)[0])
			if strings.Contains(lbl, "blender") {
				lbl = "blender"
			} else {
				lbl = filepath.Base(lbl)
			}
			ev["s"] = clean(lbl, 30)
			if b.Background {
				ev["bg"] = true
			}
		} else {
			// 其余每一次真实的工具调用：办公室全息屏上一行一行显示（只记工具名 + 一个短目标：文件名 / 命令的说明 / 搜索词，不记命令全文和文件内容）
			ev["k"] = "tool"
			ev["tool"] = clean(shortTool(in.ToolName), 30)
			ev["tid"] = in.ToolUseID
			if s := toolTarget(in.ToolName, in.ToolInput); s != "" {
				ev["s"] = clean(s, 60)
			}
		}
	case "PostToolUse":
		if isAgentTool {
			ev["tid"] = in.ToolUseID
			var r agentResp
			if len(in.ToolResponse) < 8<<20 {
				_ = json.Unmarshal(in.ToolResponse, &r)
			}
			if r.AgentID != "" {
				ev["child"] = r.AgentID
			}
			if r.Status == "async_launched" {
				ev["k"] = "launched"
			} else {
				ev["k"] = "delivered"
				if r.TotalTokens > 0 {
					ev["tok"] = int64(r.TotalTokens)
				}
				if r.TotalToolUses > 0 {
					ev["tools"] = int64(r.TotalToolUses)
				}
				if txt := respText(r.Content); txt != "" {
					if sm := summary(txt); sm != "" {
						ev["s"] = sm
					}
					if fp := firstPath(txt, home); fp != "" {
						ev["path"] = fp
					}
				}
			}
			if r.TotalDurationMs > 0 {
				ev["ms"] = int64(r.TotalDurationMs)
			} else if in.DurationMs > 0 {
				ev["ms"] = int64(in.DurationMs)
			}
		} else if in.ToolName == "Bash" {
			var b bashInput
			_ = json.Unmarshal(in.ToolInput, &b)
			if reRender.FindString(b.Command) == "" {
				return
			}
			ev["k"] = "render_end"
			ev["tid"] = in.ToolUseID
			if b.Background {
				ev["bg"] = true
			}
			if in.DurationMs > 0 {
				ev["ms"] = int64(in.DurationMs)
			}
		} else {
			return
		}
	case "PostToolUseFailure":
		ev["tool"] = clean(in.ToolName, 40)
		ev["tid"] = in.ToolUseID
		if in.IsInterrupt {
			ev["k"] = "interrupt"
		} else {
			ev["k"] = "error"
			ev["s"] = clean(in.Error, 100)
		}
		if in.DurationMs > 0 {
			ev["ms"] = int64(in.DurationMs)
		}
		if isAgentTool {
			ev["agent_tool"] = true
		}
	case "SubagentStart":
		ev["k"] = "sub_start"
	case "SubagentStop":
		ev["k"] = "sub_stop"
		if in.LastMsg != "" {
			if sm := summary(in.LastMsg); sm != "" {
				ev["s"] = sm
			}
			if fp := firstPath(in.LastMsg, home); fp != "" {
				ev["path"] = fp
			}
		}
	case "Stop":
		ev["k"] = "stop"
		if q, s := asks(in.LastMsg); q {
			ev["ask"] = true
			ev["s"] = s
		}
	case "StopFailure":
		ev["k"] = "error"
		ev["tool"] = "API"
		ev["s"] = clean(in.Error, 100)
	default:
		return
	}
	ev["hk_us"] = time.Since(t0).Microseconds()

	line, err := json.Marshal(ev)
	if err != nil {
		return
	}
	line = append(bytes.ReplaceAll(line, []byte("\n"), nil), '\n')
	_ = os.MkdirAll(dir, 0o700)
	path := filepath.Join(dir, "events.jsonl")
	if st, err := os.Stat(path); err == nil && st.Size() > 5<<20 { // 超过 5 MB 轮转一次，只留上一份
		_ = os.Rename(path, filepath.Join(dir, "events.1.jsonl"))
	}
	f, err := os.OpenFile(path, os.O_APPEND|os.O_CREATE|os.O_WRONLY, 0o600)
	if err != nil {
		return
	}
	_, _ = f.Write(line)
	_ = f.Close()
}

// mcp__xxx__tool_name → tool_name
func shortTool(n string) string {
	if strings.HasPrefix(n, "mcp__") {
		if i := strings.LastIndex(n, "__"); i >= 0 && i+2 < len(n) {
			return n[i+2:]
		}
	}
	return n
}

// 工具调用的短目标：Bash 用它自带的一句话说明（description，没有就只记程序名）；读写改文件只记文件名；搜索记搜索词；网页只记域名
func toolTarget(name string, raw json.RawMessage) string {
	var m map[string]any
	if len(raw) == 0 || len(raw) > 1<<20 || json.Unmarshal(raw, &m) != nil {
		return ""
	}
	str := func(k string) string { v, _ := m[k].(string); return v }
	switch name {
	case "Bash":
		if d := str("description"); d != "" {
			return d
		}
		// 没写说明：只记程序名。开头的 NAME=值 一律跳过（里面可能是密码）
		for _, w := range strings.Fields(str("command")) {
			if i := strings.Index(w, "="); i >= 0 || strings.ContainsAny(w, "\"'`$") {
				if i >= 0 && !strings.ContainsAny(w, "\"'`$") {
					continue
				}
				return "" // 带引号 / 变量的赋值可能跨好几个词，分不清就不记
			}
			return filepath.Base(w)
		}
	case "Read", "Edit", "Write", "MultiEdit":
		return filepath.Base(str("file_path"))
	case "NotebookEdit":
		return filepath.Base(str("notebook_path"))
	case "Grep", "Glob":
		return str("pattern")
	case "WebFetch":
		return host(str("url"))
	case "WebSearch":
		return str("query")
	case "Skill":
		return str("skill")
	case "TodoWrite":
		return "update todos"
	}
	for _, k := range []string{"description", "action", "query", "name", "path", "url"} {
		if v := str(k); v != "" {
			if k == "path" {
				return filepath.Base(v)
			}
			if k == "url" {
				return host(v)
			}
			return v
		}
	}
	return ""
}

func host(u string) string {
	if i := strings.Index(u, "://"); i >= 0 {
		u = u[i+3:]
	}
	if i := strings.IndexAny(u, "/?#"); i >= 0 {
		u = u[:i]
	}
	return u
}
