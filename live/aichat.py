# aichat.py — 「接入你的 AI」：命令栏背后用哪个 AI。
#   claude-code  本机 Claude Code 命令行（claude -p，能用工具、派子助手，办公室里的人会真的动起来）—— 需要先在终端里 claude 登录
#   anthropic / openai / gemini / deepseek / openrouter / custom   直接调 API（填 API Key，或用环境变量），像平常一样聊天
#   ollama       本机模型（http://127.0.0.1:11434，不要 key）
# 配置存 <数据目录>/config.json 的 "ai" 一节（文件 0600）；页面永远拿不到 key，只知道「有没有」。
import json, os, shutil, subprocess, threading, time, urllib.error, urllib.request

import config

PRESETS = {
    'claude-code': {'name': 'Claude Code', 'kind': 'cli', 'hint': '本机 claude 命令行（能用工具、派子助手）'},
    'anthropic': {'name': 'Claude API', 'kind': 'anthropic', 'base': 'https://api.anthropic.com', 'model': 'claude-sonnet-5-5', 'env': 'ANTHROPIC_API_KEY'},
    'openai': {'name': 'OpenAI', 'kind': 'openai', 'base': 'https://api.openai.com/v1', 'model': '', 'env': 'OPENAI_API_KEY'},
    'gemini': {'name': 'Gemini', 'kind': 'openai', 'base': 'https://generativelanguage.googleapis.com/v1beta/openai', 'model': 'gemini-flash-latest', 'env': 'GEMINI_API_KEY'},
    'deepseek': {'name': 'DeepSeek', 'kind': 'openai', 'base': 'https://api.deepseek.com/v1', 'model': 'deepseek-chat', 'env': 'DEEPSEEK_API_KEY'},
    'openrouter': {'name': 'OpenRouter', 'kind': 'openai', 'base': 'https://openrouter.ai/api/v1', 'model': '', 'env': 'OPENROUTER_API_KEY'},
    'ollama': {'name': 'Ollama（本机）', 'kind': 'openai', 'base': 'http://127.0.0.1:11434/v1', 'model': 'qwen2.5:14b', 'nokey': True},
    'custom': {'name': '其它（OpenAI 兼容）', 'kind': 'openai', 'base': '', 'model': ''},
}

_ENV = {}


def env_key(var):
    """环境变量里的 key；办公室服务器不是从 zsh 起的也能读到 ~/.zshrc 里 export 的（只读这一个变量，不落盘）"""
    if not var:
        return ''
    if var in _ENV:
        return _ENV[var]
    k = os.environ.get(var) or ''
    if not k and os.path.exists(os.path.expanduser('~/.zshrc')):
        try:
            k = subprocess.run(['/bin/zsh', '-c', f'source ~/.zshrc >/dev/null 2>&1; print -r -- ${var}'], capture_output=True, text=True, timeout=8).stdout.strip()
        except Exception:
            k = ''
    _ENV[var] = k
    return k


_CC = {'t': 0, 'v': None}


def claude_code():
    """{'installed': bool, 'logged_in': bool}，30 秒缓存"""
    if time.time() - _CC['t'] < 30 and _CC['v']:
        return _CC['v']
    exe = next((p for p in (os.path.expanduser('~/.local/bin/claude'), shutil.which('claude') or '') if p and os.access(p, os.X_OK)), None)
    v = {'installed': bool(exe), 'logged_in': False}
    if exe:
        try:
            env = {k: x for k, x in os.environ.items() if not (k.startswith('CLAUDE') or k.startswith('ANTHROPIC'))}
            out = subprocess.run([exe, 'auth', 'status'], capture_output=True, text=True, timeout=10, env=env).stdout
            v['logged_in'] = bool(json.loads(out[out.index('{'):]).get('loggedIn'))
        except Exception:
            pass
    _CC.update(t=time.time(), v=v)
    return v


def cfg():
    c = config.get('ai') or {}
    return c if isinstance(c, dict) else {}


def current():
    """真正要用的那一套：{provider, kind, base, model, key}；没配过 → Claude Code 登录了就用它，否则 None（页面弹「接入你的 AI」）"""
    c = cfg()
    p = c.get('provider')
    if not p:
        return {'provider': 'claude-code', 'kind': 'cli'} if claude_code()['logged_in'] else None
    pr = PRESETS.get(p)
    if not pr:
        return None
    if pr['kind'] == 'cli':
        return {'provider': p, 'kind': 'cli'}
    key = c.get('api_key') or env_key(pr.get('env'))
    return {'provider': p, 'kind': pr['kind'], 'base': (c.get('base_url') or pr.get('base') or '').rstrip('/'), 'model': c.get('model') or pr.get('model') or '', 'key': key}


def status():
    c, cc, cur = cfg(), claude_code(), current()
    return {'configured': bool(cur), 'provider': (cur or {}).get('provider') or c.get('provider') or '', 'model': (cur or {}).get('model') or '',
            'base_url': c.get('base_url') or '', 'has_key': bool(c.get('api_key')), 'claude_code': cc,
            'presets': {k: {'name': v['name'], 'model': v.get('model', ''), 'base': v.get('base', ''), 'env': v.get('env', ''), 'env_set': bool(env_key(v.get('env'))), 'nokey': bool(v.get('nokey')) or v['kind'] == 'cli', 'hint': v.get('hint', '')} for k, v in PRESETS.items()}}


def set_config(b):
    if not isinstance(b, dict) or b.get('provider') not in PRESETS:
        return False, 'unknown provider'
    old = cfg()
    new = {'provider': b['provider']}
    for k in ('model', 'base_url'):
        v = str(b.get(k) or '').strip()[:300]
        if v:
            new[k] = v
    key = str(b.get('api_key') or '').strip()
    if key:
        new['api_key'] = key[:400]
    elif old.get('provider') == b['provider'] and old.get('api_key') and not b.get('clear_key'):
        new['api_key'] = old['api_key']   # 没重填 key：留着原来那把
    if new.get('base_url', '').startswith('http') is False and 'base_url' in new:
        return False, 'base url must start with http'
    config.save({'ai': new})
    return True, None


# ---------------------------------------------------------------- 调 API（流式）
def _post(url, headers, body, timeout=120):
    req = urllib.request.Request(url, data=json.dumps(body).encode(), headers={'Content-Type': 'application/json', 'User-Agent': 'dodo-office/1.0', **headers}, method='POST')
    return urllib.request.urlopen(req, timeout=timeout)


def _sse(resp, stop):
    for raw in resp:
        if stop():
            break
        line = raw.decode('utf-8', 'replace').strip()
        if line.startswith('data:'):
            d = line[5:].strip()
            if d == '[DONE]':
                break
            try:
                yield json.loads(d)
            except ValueError:
                continue


def stream(cur, system, messages, on_delta, stop=lambda: False, max_tokens=4096):
    """把对话发给 cur 指定的 AI，每来一段字调 on_delta(text)。返回 (全文, 错误或 None)。
    对方忙（429 / 500 / 502 / 503 / 529）而且一个字还没回时，等一会儿自动重试，最多 3 次。"""
    for k in range(4):
        got = []
        text, err = _stream1(cur, system, messages, lambda t: (got.append(t), on_delta(t)), stop, max_tokens)
        if not err or got or stop() or k == 3 or not any(f' {c}' in err for c in ('429', '500', '502', '503', '529')):
            return text, err
        time.sleep(2 + k * 3)


def _stream1(cur, system, messages, on_delta, stop, max_tokens):
    out = []
    try:
        if not cur.get('model'):
            return '', '还没填模型名（在「接入你的 AI」里填）'
        if cur['kind'] == 'anthropic':
            if not cur.get('key'):
                return '', '缺 API Key'
            resp = _post(cur['base'] + '/v1/messages', {'x-api-key': cur['key'], 'anthropic-version': '2023-06-01'},
                         {'model': cur['model'], 'max_tokens': max_tokens, 'system': system, 'messages': messages, 'stream': True})
            for e in _sse(resp, stop):
                if e.get('type') == 'content_block_delta' and (e.get('delta') or {}).get('type') == 'text_delta':
                    t = e['delta'].get('text', ''); out.append(t); on_delta(t)
                elif e.get('type') == 'error':
                    return ''.join(out), str((e.get('error') or {}).get('message') or e)
        else:
            if not cur.get('key') and cur['provider'] not in ('ollama', 'custom'):
                return '', '缺 API Key'
            h = {'Authorization': 'Bearer ' + cur['key']} if cur.get('key') else {}
            resp = _post(cur['base'] + '/chat/completions', h, {'model': cur['model'], 'stream': True, 'messages': [{'role': 'system', 'content': system}] + messages})
            for e in _sse(resp, stop):
                for ch in e.get('choices') or []:
                    t = (ch.get('delta') or {}).get('content') or ''
                    if t:
                        out.append(t); on_delta(t)
                if e.get('error'):
                    return ''.join(out), str(e['error'].get('message') if isinstance(e['error'], dict) else e['error'])
        return ''.join(out), None
    except urllib.error.HTTPError as e:
        try:
            body = e.read().decode('utf-8', 'replace')
            j = json.loads(body)
            msg = (j.get('error') or {}).get('message') if isinstance(j.get('error'), dict) else (j[0].get('error', {}).get('message') if isinstance(j, list) and j else j.get('error') or body)
        except Exception:
            msg = ''
        return ''.join(out), f'{cur["provider"]} 返回 {e.code}' + (f'：{str(msg)[:240]}' if msg else '')
    except urllib.error.URLError as e:
        return ''.join(out), f'连不上 {cur.get("base")}：{e.reason}'
    except Exception as e:
        return ''.join(out), str(e)[:300]


def test():
    cur = current()
    if not cur:
        return {'ok': False, 'err': '还没接入'}
    if cur['kind'] == 'cli':
        cc = claude_code()
        return {'ok': cc['logged_in'], 'err': None if cc['logged_in'] else ('没装 Claude Code' if not cc['installed'] else 'Claude Code 没登录：在终端运行 claude，输入 /login')}
    t0 = time.time()
    text, err = stream(cur, 'Reply with exactly: OK', [{'role': 'user', 'content': 'ping'}], lambda t: None, max_tokens=16)
    return {'ok': not err, 'err': err, 'reply': text[:60], 'ms': int((time.time() - t0) * 1000), 'model': cur.get('model')}
