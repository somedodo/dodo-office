#!/usr/bin/env python3
# 外部 AI 参谋（只出方案，不执行、不改文件、不做决定——总决策和执行永远是 Dodo / Claude）
#   gpt     → ChatGPT.app 自带的 Codex CLI（Evan 的 ChatGPT 账号额度，不另花钱）：--ignore-user-config（不吃他的 priority 档 / ultra 推理 / MCP / notify），
#             -c model_reasoning_effort="medium"、--sandbox read-only、--ephemeral（不进他的 Codex 历史），关掉 browser/computer-use/apps，只开网页搜索
#   gemini  → Gemini API（环境变量 GEMINI_API_KEY，没有就按 po-fallback.py 的办法从 ~/.zshrc 读变量），flash-lite 档，免费额度；Google 搜索默认关（免费档搜索额度为 0）
#   qwen    → 本机 Ollama 的 qwen2.5:14b（免费、不联网）
#   grok    → xAI API（读 XAI_API_KEY；没有 key = 「Not hired yet — needs XAI key」，绝不调用）
#   grokbot → Grok Bot 桌面 App（没有程序接口）：半自动——任务文字复制到剪贴板 + 把 App 叫到前台，Evan 自己粘贴发送，回复再贴回办公室
# 每次调用都往 ~/.ai-office/events.jsonl 写事件（ai_start / ai_line / ai_done），办公室页面据此演：敲键盘、全息屏滚真实输出、纸飞机。
# 用量（次数 / token）记在 <CMD_DATA>/ai-usage.json（按天），超大屏右侧显示。
import json, os, re, shutil, subprocess, threading, time, urllib.request, urllib.error, uuid, fcntl, datetime

HOME = os.path.expanduser('~')
EVDIR = os.path.join(HOME, '.ai-office')
EVENTS = os.path.join(EVDIR, 'events.jsonl')
CMD_DATA = os.environ.get('AI_OFFICE_CMD_DATA') or EVDIR
USAGE_F = os.path.join(CMD_DATA, 'ai-usage.json')
TEST = bool(os.environ.get('AI_OFFICE_TEST'))
import config  # noqa: E402
WORKDIR = config.path('workdir') or HOME
CODEX = '/Applications/ChatGPT.app/Contents/Resources/codex-cli/CodexCLI.app/Contents/MacOS/codex'
CODEX_MODEL = 'gpt-6-astra'            # 和 Evan 自己的 Codex 默认模型一致；推理档压到 medium、服务档用默认（不用 priority）
GEMINI_MODEL = os.environ.get('OFFICE_GEMINI_MODEL') or 'gemini-3.5-flash-lite'   # 便宜档；3.8-flash 每天 20 次留给提示词优化器
QWEN_MODEL = os.environ.get('OFFICE_QWEN_MODEL') or 'qwen2.5:14b'
GROK_MODEL = os.environ.get('OFFICE_GROK_MODEL') or 'grok-4'
OLLAMA = 'http://127.0.0.1:11434'

ADVISORS = ['gpt', 'gemini', 'qwen', 'grok']
INFO = {
    'gpt': {'name': 'GPT', 'job': 'Advisor · Codex', 'ch': 'cli', 'model': CODEX_MODEL, 'cost': 'ChatGPT plan quota'},
    'gemini': {'name': 'Gemini', 'job': 'Advisor · Research', 'ch': 'api', 'model': GEMINI_MODEL, 'cost': 'free tier'},
    'qwen': {'name': 'Qwen', 'job': 'Advisor · Local', 'ch': 'local', 'model': QWEN_MODEL, 'cost': 'free (this Mac)'},
    'grok': {'name': 'Grok', 'job': 'Advisor · xAI', 'ch': 'api', 'model': GROK_MODEL, 'cost': 'xAI API (needs key)'},
}
ALIAS = {'gpt': 'gpt', 'chatgpt': 'gpt', 'codex': 'gpt', 'openai': 'gpt', 'gemini': 'gemini', 'google': 'gemini', 'qwen': 'qwen', 'local': 'qwen', 'ollama': 'qwen', 'grok': 'grok', 'xai': 'grok'}

ADVISOR_RULES = """你是 Evan 的「Dodo 办公室」里的参谋 {name}。办公室的总决策者和唯一执行者是 Dodo（Claude）：你只负责讨论、调研、出方案，不执行任何操作、不修改任何文件、不发送任何东西，也不替 Evan 或 Dodo 做最终决定。
请针对下面的议题给出你的方案：第一行用一句话给结论，然后最多 5 条要点（每条一行，写清理由和风险）。用中文，简洁。
议题：
{q}"""


# ---------------- 小工具 ----------------
def now_ms():
    return int(time.time() * 1000)


def short(s, n):
    s = ' '.join(str(s or '').split())
    return s if len(s) <= n else s[:n - 1] + '…'


def emit_event(ev):
    """写一行事件到 ~/.ai-office/events.jsonl（和 hook 同一个文件；~/.ai-office/OFF 存在时不写）"""
    try:
        if os.path.exists(os.path.join(EVDIR, 'OFF')):
            return
        ev = {'ts': now_ms(), **ev}
        if TEST:
            ev['test'] = 1
        line = json.dumps(ev, ensure_ascii=False).replace('\n', ' ') + '\n'
        os.makedirs(EVDIR, exist_ok=True)
        with open(EVENTS, 'a', encoding='utf-8') as f:
            f.write(line)
    except Exception:
        pass


_GK = {}


def gemini_key():
    if 'k' in _GK:
        return _GK['k']
    k = os.environ.get('GEMINI_API_KEY') or ''
    if not k:
        try:
            k = subprocess.run(['/bin/zsh', '-c', 'source ~/.zshrc >/dev/null 2>&1; print -r -- $GEMINI_API_KEY'], capture_output=True, text=True, timeout=8).stdout.strip()
        except Exception:
            k = ''
    _GK['k'] = k
    return k


def xai_key():
    return os.environ.get('XAI_API_KEY') or ''


_GB = {'t': 0, 'on': False}


def grokbot_online():
    if time.time() - _GB['t'] > 4:
        try:
            _GB['on'] = subprocess.run(['/usr/bin/pgrep', '-f', 'Grok Bot.app/Contents/MacOS'], capture_output=True, timeout=3).returncode == 0
        except Exception:
            _GB['on'] = False
        _GB['t'] = time.time()
    return _GB['on']


def status(who):
    """参谋能不能用（不发任何网络请求，只看本机条件）"""
    i = dict(INFO.get(who) or {})
    if who == 'gpt':
        ok = os.access(CODEX, os.X_OK) and os.path.exists(os.path.join(HOME, '.codex', 'auth.json'))
        i.update(ok=ok, why='' if ok else 'Codex CLI not found (ChatGPT.app)')
    elif who == 'gemini':
        ok = bool(gemini_key())
        i.update(ok=ok, why='' if ok else 'needs GEMINI_API_KEY')
    elif who == 'qwen':
        ok = os.path.exists('/usr/local/bin/ollama') or bool(shutil.which('ollama'))
        i.update(ok=ok, why='' if ok else 'Ollama not installed')
    elif who == 'grok':
        ok = bool(xai_key())
        i.update(ok=ok, why='' if ok else 'Not hired yet — needs XAI key', grokbot=grokbot_online())
    return i


# ---------------- 用量（按天，多进程安全） ----------------
def _today():
    return datetime.date.today().isoformat()


def usage_add(who, calls=0, tin=0, tout=0, ms=0):
    try:
        os.makedirs(CMD_DATA, exist_ok=True)
        fd = os.open(USAGE_F, os.O_RDWR | os.O_CREAT, 0o600)
        with os.fdopen(fd, 'r+') as f:
            fcntl.flock(f, fcntl.LOCK_EX)
            try:
                d = json.loads(f.read() or '{}')
            except Exception:
                d = {}
            if d.get('day') != _today():
                d = {'day': _today(), 'ai': {}}
            a = d['ai'].setdefault(who, {'calls': 0, 'in': 0, 'out': 0, 'ms': 0})
            a['calls'] += calls; a['in'] += int(tin or 0); a['out'] += int(tout or 0); a['ms'] += int(ms or 0)
            f.seek(0); f.truncate(); f.write(json.dumps(d))
            fcntl.flock(f, fcntl.LOCK_UN)
    except Exception:
        pass


def usage_today():
    try:
        d = json.load(open(USAGE_F))
        if d.get('day') == _today():
            return d.get('ai') or {}
    except Exception:
        pass
    return {}


# ---------------- 把流式文字切成屏幕上的一行一行 ----------------
class Liner:
    """攒流式文字，凑满一行（换行或 ~90 字）就写一条 ai_line 事件；一份回答最多 160 行，免得事件文件被刷爆"""
    MAXL = 160

    def __init__(self, who, tid, cid, sink=None):
        self.who, self.tid, self.cid, self.buf, self.n, self.sink = who, tid, cid, '', 0, sink

    def feed(self, text):
        self.buf += text
        while True:
            k = self.buf.find('\n')
            if k < 0 and len(self.buf) < 90:
                break
            cut = k if 0 <= k < 90 else 90
            ln, self.buf = self.buf[:cut], self.buf[cut + (1 if cut == k else 0):]
            self.line(ln)

    def line(self, ln, kind=''):
        ln = ln.rstrip()
        if not ln.strip() or self.n >= self.MAXL:
            return
        self.n += 1
        ev = {'k': 'ai_line', 'who': self.who, 'tid': self.tid, 's': short(ln, 120)}
        if self.cid:
            ev['cid'] = self.cid
        if kind:
            ev['kind'] = kind
        emit_event(ev)
        if self.sink:
            self.sink(ln, kind)

    def flush(self):
        if self.buf.strip():
            self.line(self.buf)
        self.buf = ''


# ---------------- 各家适配器：run(prompt, liner, stop) → {ok, text, tin, tout, err} ----------------
def _clean_env():
    env = {k: v for k, v in os.environ.items() if not (k.startswith('CLAUDE') or k.startswith('ANTHROPIC') or k.startswith('OTEL_'))}
    env.setdefault('LANG', 'en_US.UTF-8')
    return env


def run_gpt(prompt, L, stop, timeout=900):
    args = [CODEX, '--search', 'exec', '--json', '--ignore-user-config', '-m', CODEX_MODEL,
            '-c', 'model_reasoning_effort="medium"', '-s', 'read-only', '--skip-git-repo-check', '--ephemeral',
            '--disable', 'browser_use', '--disable', 'browser_use_external', '--disable', 'computer_use', '--disable', 'apps',
            '-C', WORKDIR, '-']
    p = subprocess.Popen(args, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE, cwd=WORKDIR, env=_clean_env(), start_new_session=True)
    stop['proc'] = p
    timer = threading.Timer(timeout, lambda: _kill(p)); timer.daemon = True; timer.start()
    errbuf = []
    threading.Thread(target=lambda: errbuf.append(p.stderr.read()[-3000:]), daemon=True).start()
    try:
        p.stdin.write(prompt.encode('utf-8')); p.stdin.close()
    except Exception:
        pass
    text, tin, tout, err = '', 0, 0, ''
    for raw in p.stdout:
        try:
            o = json.loads(raw)
        except Exception:
            continue
        t = o.get('type')
        it = o.get('item') or {}
        if t == 'item.completed':
            ty = it.get('type')
            if ty == 'agent_message':
                text = it.get('text') or text
                L.feed((it.get('text') or '') + '\n'); L.flush()
            elif ty == 'reasoning' and it.get('text'):
                L.line('✻ ' + short(it['text'], 110), 'think')
            elif ty == 'command_execution':
                L.line('$ ' + short(it.get('command'), 110), 'tool')
            elif ty == 'web_search':
                L.line('⌕ ' + short(it.get('query') or (it.get('action') or {}).get('query') or 'web search', 110), 'tool')
        elif t == 'item.started' and it.get('type') == 'web_search':
            pass
        elif t == 'turn.completed':
            u = o.get('usage') or {}
            tin, tout = u.get('input_tokens') or 0, (u.get('output_tokens') or 0) + (u.get('reasoning_output_tokens') or 0)
        elif t in ('error', 'turn.failed'):
            err = short((o.get('error') or {}).get('message') if isinstance(o.get('error'), dict) else o.get('message') or o.get('error') or 'codex error', 200)
    p.wait(); timer.cancel()
    if stop.get('stopped'):
        return {'ok': False, 'text': text, 'tin': tin, 'tout': tout, 'err': 'stopped'}
    if p.returncode != 0 and not text:
        e = (errbuf[0].decode('utf-8', 'replace') if errbuf else '').strip().splitlines()
        err = err or short(e[-1] if e else f'codex exit {p.returncode}', 200)
    return {'ok': bool(text) and not err, 'text': text, 'tin': tin, 'tout': tout, 'err': err}


def _kill(p):
    try:
        os.killpg(p.pid, 15)
    except Exception:
        pass


def _sse(req, timeout, stop):
    r = urllib.request.urlopen(req, timeout=timeout)
    stop['resp'] = r
    for raw in r:
        if stop.get('stopped'):
            break
        ln = raw.decode('utf-8', 'replace').strip()
        if ln.startswith('data:'):
            d = ln[5:].strip()
            if d and d != '[DONE]':
                try:
                    yield json.loads(d)
                except Exception:
                    continue


def run_gemini(prompt, L, stop, timeout=180, search=None):
    if search is None:   # Google 搜索落地默认关：免费档的搜索额度是 0（实测 429），付费档还按次计费；OFFICE_GEMINI_SEARCH=1 才开
        search = os.environ.get('OFFICE_GEMINI_SEARCH') == '1'
    key = gemini_key()
    body = {'contents': [{'role': 'user', 'parts': [{'text': prompt}]}], 'generationConfig': {'maxOutputTokens': 1500}}
    if search:
        body['tools'] = [{'google_search': {}}]
    req = urllib.request.Request(f'https://generativelanguage.googleapis.com/v1beta/models/{GEMINI_MODEL}:streamGenerateContent?alt=sse',
                                 data=json.dumps(body).encode(), headers={'Content-Type': 'application/json', 'x-goog-api-key': key})
    text, tin, tout = '', 0, 0
    try:
        for o in _sse(req, timeout, stop):
            for c in o.get('candidates') or []:
                for part in ((c.get('content') or {}).get('parts') or []):
                    if part.get('text'):
                        text += part['text']; L.feed(part['text'])
                gm = c.get('groundingMetadata') or {}
                for q in gm.get('webSearchQueries') or []:
                    L.line('⌕ ' + short(q, 110), 'tool')
            u = o.get('usageMetadata') or {}
            tin, tout = u.get('promptTokenCount') or tin, (u.get('candidatesTokenCount') or 0) + (u.get('thoughtsTokenCount') or 0) or tout
    except urllib.error.HTTPError as e:
        msg = e.read().decode('utf-8', 'replace')[:300]
        if search and e.code in (400, 429) and not text:   # 这个模型 / 这档额度不支持搜索：不带搜索再来一次
            return run_gemini(prompt, L, stop, timeout, search=False)
        return {'ok': False, 'text': text, 'tin': tin, 'tout': tout, 'err': f'HTTP {e.code}: {short(msg, 160)}'}
    except Exception as e:
        return {'ok': False, 'text': text, 'tin': tin, 'tout': tout, 'err': short(str(e), 200)}
    L.flush()
    return {'ok': bool(text), 'text': text, 'tin': tin, 'tout': tout, 'err': '' if text else 'empty reply'}


def run_qwen(prompt, L, stop, timeout=600):
    body = {'model': QWEN_MODEL, 'stream': True, 'messages': [{'role': 'user', 'content': prompt}], 'options': {'num_predict': 900}}
    req = urllib.request.Request(OLLAMA + '/api/chat', data=json.dumps(body).encode(), headers={'Content-Type': 'application/json'})
    text, tin, tout = '', 0, 0
    try:
        r = urllib.request.urlopen(req, timeout=timeout); stop['resp'] = r
        for raw in r:
            if stop.get('stopped'):
                break
            try:
                o = json.loads(raw)
            except Exception:
                continue
            piece = (o.get('message') or {}).get('content') or ''
            if piece:
                text += piece; L.feed(piece)
            if o.get('done'):
                tin, tout = o.get('prompt_eval_count') or 0, o.get('eval_count') or 0
    except Exception as e:
        return {'ok': False, 'text': text, 'tin': tin, 'tout': tout, 'err': short(f'Ollama: {e}', 200)}
    L.flush()
    return {'ok': bool(text), 'text': text, 'tin': tin, 'tout': tout, 'err': '' if text else 'empty reply'}


def run_grok(prompt, L, stop, timeout=300):
    key = xai_key()
    if not key:   # 没入职：绝不调用
        return {'ok': False, 'text': '', 'tin': 0, 'tout': 0, 'err': 'Not hired yet — needs XAI key'}
    body = {'model': GROK_MODEL, 'stream': True, 'messages': [{'role': 'user', 'content': prompt}], 'max_tokens': 1500, 'stream_options': {'include_usage': True}}
    req = urllib.request.Request('https://api.x.ai/v1/chat/completions', data=json.dumps(body).encode(), headers={'Content-Type': 'application/json', 'Authorization': 'Bearer ' + key})
    text, tin, tout = '', 0, 0
    try:
        for o in _sse(req, timeout, stop):
            for c in o.get('choices') or []:
                piece = (c.get('delta') or {}).get('content') or ''
                if piece:
                    text += piece; L.feed(piece)
            u = o.get('usage') or {}
            tin, tout = u.get('prompt_tokens') or tin, u.get('completion_tokens') or tout
    except urllib.error.HTTPError as e:
        return {'ok': False, 'text': text, 'tin': tin, 'tout': tout, 'err': f'HTTP {e.code}: {short(e.read().decode("utf-8", "replace"), 160)}'}
    except Exception as e:
        return {'ok': False, 'text': text, 'tin': tin, 'tout': tout, 'err': short(str(e), 200)}
    L.flush()
    return {'ok': bool(text), 'text': text, 'tin': tin, 'tout': tout, 'err': '' if text else 'empty reply'}


RUN = {'gpt': run_gpt, 'gemini': run_gemini, 'qwen': run_qwen, 'grok': run_grok}


def gist(text, n=110):
    """方案要点：第一行非空的结论"""
    for ln in str(text or '').splitlines():
        ln = re.sub(r'^[#>*\-\s\d.、]+', '', ln).replace('**', '').strip()
        ln = re.sub(r'^(结论|回应)[^：:]{0,30}[：:]\s*', '', ln).strip()   # 「回应 Qwen：…」「结论：…」只留后面的要点（回应谁另有 to 字段）
        if ln:
            return short(ln, n)
    return ''


def consult(who, question, by='dodo', cid='', desc='', sink=None, stop=None, raw=False, extra=None, to_fn=None):
    """问一位参谋：写 ai_start → 流式 ai_line → ai_done 事件，记用量，返回结果 dict"""
    stop = stop if stop is not None else {}
    tid = 'ai_' + uuid.uuid4().hex[:10]
    st = status(who)
    base = {'who': who, 'tid': tid, **(extra or {})}
    if cid:
        base['cid'] = cid
    emit_event({'k': 'ai_start', **base, 'by': by, 'desc': short(desc or question, 100), 'ch': st.get('ch', ''), 'model': st.get('model', '')})
    t0 = time.time()
    if not st.get('ok'):
        r = {'ok': False, 'text': '', 'tin': 0, 'tout': 0, 'err': st.get('why') or 'unavailable'}
    else:
        L = Liner(who, tid, cid, sink)
        prompt = question if raw else ADVISOR_RULES.format(name=INFO[who]['name'], q=question)
        try:
            r = RUN[who](prompt, L, stop)
        except Exception as e:
            r = {'ok': False, 'text': '', 'tin': 0, 'tout': 0, 'err': short(str(e), 200)}
        usage_add(who, 1, r.get('tin'), r.get('tout'), (time.time() - t0) * 1000)
    ms = int((time.time() - t0) * 1000)
    ev = {'k': 'ai_done', **base, 'by': by, 'ok': bool(r.get('ok')), 'ms': ms, 'tok': int((r.get('tin') or 0) + (r.get('tout') or 0))}
    if r.get('ok'):
        ev['s'] = gist(r.get('text'))
        if to_fn:
            try:
                ev['to'] = to_fn(r.get('text') or '')
            except Exception:
                pass
    else:
        ev['err'] = short(r.get('err') or 'error', 140)
    emit_event(ev)
    r.update(who=who, tid=tid, ms=ms, name=INFO[who]['name'])
    return r


# ---------------- Grok Bot 半自动 ----------------
def grokbot_handoff(text, by='evan', dry=False):
    """把任务复制到剪贴板 + 把 Grok Bot 叫到前台（不模拟键鼠、不替 Evan 发送）。dry=True 只写事件（自测用）"""
    tid = 'gb_' + uuid.uuid4().hex[:10]
    copied = opened = False
    if not dry:
        try:
            subprocess.run(['/usr/bin/pbcopy'], input=text.encode('utf-8'), timeout=5, check=True); copied = True
        except Exception:
            pass
        try:
            opened = subprocess.run(['/usr/bin/open', '-a', 'Grok Bot'], timeout=10).returncode == 0
        except Exception:
            pass
    emit_event({'k': 'ai_start', 'who': 'grok', 'tid': tid, 'by': by, 'desc': short(text, 100), 'ch': 'grokbot', 'model': 'Grok Bot app', 'handoff': True})
    usage_add('grokbot', 1)
    return {'tid': tid, 'copied': copied, 'opened': opened, 'online': grokbot_online()}


def grokbot_reply(tid, text, desc=''):
    """Evan 把 Grok Bot 的回复贴回来：记成 Grok 交活（屏幕滚这段内容）"""
    L = Liner('grok', tid, '')
    L.feed(str(text) + '\n'); L.flush()
    emit_event({'k': 'ai_done', 'who': 'grok', 'tid': tid, 'by': 'evan', 'ok': True, 'ms': 0, 'tok': 0, 's': gist(text), 'ch': 'grokbot'})
    return {'ok': True}


def snapshot():
    """给页面 /aiusage：每位参谋的状态 + 今天的用量（只有数字，不含内容）"""
    u = usage_today()
    out = {}
    for w in ADVISORS:
        s = status(w)
        s['usage'] = u.get(w) or {'calls': 0, 'in': 0, 'out': 0, 'ms': 0}
        out[w] = s
    out['grok']['grokbot_usage'] = u.get('grokbot') or {'calls': 0}
    return out
