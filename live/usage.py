#!/usr/bin/env python3
# SIZE 的账本：统计 Claude Code 的用量 —— 纯脚本、0 token。（2026-10-25 重做，旧版见 3d/_bak-overlay-20261025/live/usage.py）
#
# 数据源：~/.claude/projects/**/*.jsonl 里 assistant 消息的 message.usage（含子助手 <会话>/subagents/**/agent-*.jsonl）。
#   同一条 API 回复会拆成好几行、usage 一样 → 按 message.id + requestId 去重（同一天内）。
#   会话标题：同一个会话文件里的 custom-title / agent-name 行（没有就用 last-prompt 的头几个字）；项目 = 消息里 cwd 的最后一级文件夹；
#   子助手：同目录的 agent-*.meta.json（agentType + description）。
#
# 分四类：输入 input / 输出 output / 写缓存 cache write（5 分钟、1 小时两档，价不同）/ 读缓存 cache read。
# 主数字 = 按 Claude Opus 5.5 官方 API 标价折算的美元（PRICE 常量，可改）。这是「如果按 API 计费要花多少」的等价成本，
#   不是实际扣费（Evan 用的是订阅，不按 token 扣钱）。所有模型一律按 Opus 5.5 价折算（今天的消息基本都是 Opus 5.5）。
#
# 时间范围：今天（本地时区）+ 前 7 天，按天分桶；每小时一格（今天每小时花了多少、前 7 天平均每小时花多少）。
#   「今天相对平常」= 今天到现在的花费 ÷ 前 7 天到「同一时刻」的平均花费（早上看不会因为一天还没过完而永远偏低）。
#   SIZE 的天平 / 表针 / 罗盘就指这个比值：正中 = 1×（和平常一样），满偏 = 2× 以上。
#
# 增量：记住每个文件读到哪个字节，下次只读新增；缓存放 ~/.ai-office/usage-cache-v2.json（格式 v2；跨天自动滚动，只留 8 天）。
# 直接跑：python3 usage.py  → 打印今天的统计       测试：python3 -m unittest test_usage
import json, os, glob, time, datetime, re, sys, hashlib

HOME = os.path.expanduser('~')
ROOT = os.path.join(HOME, '.claude', 'projects')
CACHE = os.path.join(HOME, '.ai-office', 'usage-cache-v2.json')   # v2 换了文件名：旧版服务器还在跑时别互相覆盖
VERSION = 2
DAYS_BACK = 7

# ---------- 价格（美元 / 百万 token）：Claude Opus 5.5 官方 API 标价（2026-10 版本）。改价只改这里 ----------
PRICE = {
    'model': 'claude-opus-5-5',
    'input': 4.00,           # 普通输入
    'output': 20.00,         # 输出（含思考）
    'write_5m': 5.00,        # 写缓存 · 5 分钟（= 输入 × 1.25）
    'write_1h': 8.00,        # 写缓存 · 1 小时（= 输入 × 2）；Claude Code 默认写 1 小时缓存
    'read': 0.20,            # 读缓存（= 输入 × 0.05）
    'fast': 2.0,             # 快速模式（usage.speed == "fast"）整体 × 2
}
PRICE_NOTE = 'API-equivalent at Claude Opus 5.5 list price — not what is billed'

TS_RE = re.compile(rb'"timestamp":\s*"([0-9T:\.\-Z+]+)"')
SKIP_PREFIX = (b'{"type":"api-request', b'{"type":"file-history', b'{"type":"queue-operation', b'{"type":"attachment"')
TITLE_PREFIX = (b'{"type":"custom-title"', b'{"type":"agent-name"', b'{"type":"last-prompt"')


def local_now(now=None):
    return (now or datetime.datetime.now().astimezone())


def day_keys(now=None):
    """今天和前 7 天的日期（本地时区），以及窗口起点（epoch 秒）"""
    n = local_now(now)
    start = n.replace(hour=0, minute=0, second=0, microsecond=0)
    keys = [(start - datetime.timedelta(days=i)).strftime('%Y-%m-%d') for i in range(DAYS_BACK, -1, -1)]
    return keys, (start - datetime.timedelta(days=DAYS_BACK)).timestamp()


def empty_day():
    return {'tok': {'input': 0, 'output': 0, 'write_5m': 0, 'write_1h': 0, 'read': 0}, 'usd': {'input': 0.0, 'output': 0.0, 'write': 0.0, 'read': 0.0},
            'msgs': 0, 'sub_msgs': 0, 'hours': [0.0] * 24, 'by_sess': {}, 'by_model': {}, 'seen': []}


def empty():
    return {'v': VERSION, 'days': {}, 'files': {}, 'sess': {}, 'agents': {}}


def load(path=CACHE):
    try:
        with open(path) as fh:
            c = json.load(fh)
        if c.get('v') == VERSION:
            return c
    except Exception:
        pass
    return empty()


def save(c, path=CACHE):
    try:
        os.makedirs(os.path.dirname(path), exist_ok=True)
        tmp = path + '.tmp'
        with open(tmp, 'w') as fh:
            json.dump(c, fh, ensure_ascii=False, separators=(',', ':'))
        os.replace(tmp, path)
    except Exception:
        pass


def cost_of(u):
    """一条 usage → (分类 token, 分类美元, 合计美元)"""
    cc = u.get('cache_creation') or {}
    w1 = cc.get('ephemeral_1h_input_tokens') or 0
    w5 = cc.get('ephemeral_5m_input_tokens') or 0
    cw = u.get('cache_creation_input_tokens') or 0
    if w1 + w5 == 0 and cw:   # 老格式没有按时长拆：当作 5 分钟（官方默认时长）
        w5 = cw
    tok = {'input': u.get('input_tokens') or 0, 'output': u.get('output_tokens') or 0, 'write_5m': w5, 'write_1h': w1, 'read': u.get('cache_read_input_tokens') or 0}
    k = PRICE['fast'] if u.get('speed') == 'fast' else 1.0
    usd = {'input': tok['input'] * PRICE['input'] / 1e6 * k, 'output': tok['output'] * PRICE['output'] / 1e6 * k,
           'write': (w5 * PRICE['write_5m'] + w1 * PRICE['write_1h']) / 1e6 * k, 'read': tok['read'] * PRICE['read'] / 1e6 * k}
    return tok, usd, sum(usd.values())


def file_key(f, root):
    """会话文件 → (会话 id, 统计键, 是否子助手, 子助手 id)"""
    rel = os.path.relpath(f, root).split(os.sep)
    if len(rel) == 2:   # <项目>/<会话>.jsonl
        sid = rel[1][:-6]
        return sid, sid, False, ''
    sid = rel[1] if len(rel) > 2 else rel[-1][:-6]
    aid = os.path.basename(f)[:-6]
    return sid, sid + '/' + aid, True, aid


def _hash(s):
    return hashlib.blake2b(s.encode(), digest_size=6).hexdigest()


def scan(c=None, budget_s=None, root=None, now=None, cache_path=None):
    """增量扫描；budget_s 限时（秒），没扫完的下次接着扫。返回 (cache, done)"""
    root = root or ROOT
    cache_path = cache_path or CACHE
    if c is None:
        c = load(cache_path)
    keys, t_win = day_keys(now)
    # 跨天：只留窗口里的 8 天
    for d in list(c['days']):
        if d not in keys:
            del c['days'][d]
    for d in keys:
        c['days'].setdefault(d, empty_day())
    seen = {d: set(c['days'][d]['seen']) for d in keys}
    tz = local_now(now).tzinfo
    t_begin = time.time()
    done = True
    files = glob.glob(os.path.join(root, '**', '*.jsonl'), recursive=True)
    for f in files:
        try:
            st = os.stat(f)
        except OSError:
            continue
        if st.st_mtime < t_win:   # 窗口开始前就没再动过的文件：不可能有窗口里的消息
            continue
        rec = c['files'].get(f, {'off': 0})
        if st.st_size < rec['off']:   # 文件被截断 / 重写：从头来（去重保证不重复算）
            rec['off'] = 0
        if st.st_size == rec['off']:
            continue
        sid, skey, sub, aid = file_key(f, root)
        if sub and skey not in c['agents']:
            try:
                with open(f[:-6] + '.meta.json') as fh:
                    m = json.load(fh)
                c['agents'][skey] = {'type': m.get('agentType') or '', 'desc': m.get('description') or ''}
            except Exception:
                c['agents'][skey] = {'type': '', 'desc': ''}
        S = c['sess'].setdefault(sid, {})
        try:
            with open(f, 'rb') as fh:
                fh.seek(rec['off'])
                while True:
                    pos = fh.tell()
                    line = fh.readline()
                    if not line:
                        break
                    if not line.endswith(b'\n'):   # 半行（正在写），下次再读
                        fh.seek(pos)
                        break
                    rec['off'] = fh.tell()
                    if line.startswith(SKIP_PREFIX):
                        continue
                    if not sub and line.startswith(TITLE_PREFIX):
                        try:
                            d = json.loads(line)
                        except Exception:
                            continue
                        if d.get('customTitle'):
                            S['title'] = d['customTitle'][:80]
                        elif d.get('agentName') and not S.get('title'):
                            S['title'] = d['agentName'][:80]
                        elif d.get('lastPrompt') and not S.get('prompt'):
                            S['prompt'] = d['lastPrompt'][:60]
                        continue
                    if b'"usage"' not in line or b'"assistant"' not in line:
                        continue
                    m = TS_RE.search(line)
                    if not m:
                        continue
                    try:
                        ts = datetime.datetime.fromisoformat(m.group(1).decode().replace('Z', '+00:00')).astimezone(tz)
                    except Exception:
                        continue
                    dk = ts.strftime('%Y-%m-%d')
                    if dk not in seen:
                        continue
                    try:
                        d = json.loads(line)
                    except Exception:
                        continue
                    if d.get('type') != 'assistant':
                        continue
                    msg = d.get('message') or {}
                    u = msg.get('usage')
                    if not isinstance(u, dict):
                        continue
                    if not sub and d.get('cwd') and not S.get('proj'):
                        S['proj'] = os.path.basename(d['cwd'].rstrip('/')) or d['cwd']
                    mid = _hash((msg.get('id') or '') + '|' + (d.get('requestId') or ''))
                    if mid in seen[dk]:
                        continue
                    seen[dk].add(mid)
                    tok, usd, total = cost_of(u)
                    D = c['days'][dk]
                    for k2, v in tok.items():
                        D['tok'][k2] += v
                    for k2, v in usd.items():
                        D['usd'][k2] += v
                    D['sub_msgs' if sub else 'msgs'] += 1
                    D['hours'][ts.hour] += total
                    B = D['by_sess'].setdefault(skey, {'usd': 0.0, 'out': 0, 'n': 0})
                    B['usd'] += total; B['out'] += tok['output']; B['n'] += 1
                    model = msg.get('model') or '?'
                    M = D['by_model'].setdefault(model, {'usd': 0.0, 'out': 0, 'n': 0})
                    M['usd'] += total; M['out'] += tok['output']; M['n'] += 1
                    if budget_s and time.time() - t_begin > budget_s:
                        done = False
                        break
        except OSError:
            continue
        c['files'][f] = rec
        if not done:
            break
    # 文件表里删掉已经不存在 / 出了窗口的
    for f in list(c['files']):
        try:
            if os.stat(f).st_mtime < t_win:
                del c['files'][f]
        except OSError:
            del c['files'][f]
    for d in keys:
        c['days'][d]['seen'] = list(seen[d])
    save(c, cache_path)
    return c, done


def label_of(c, skey):
    sid = skey.split('/')[0]
    S = c['sess'].get(sid, {})
    title = S.get('title') or (('“' + S['prompt'] + '”') if S.get('prompt') else sid[:8])
    if '/' in skey:
        A = c['agents'].get(skey, {})
        return title, (A.get('desc') or A.get('type') or 'subagent'), S.get('proj') or ''
    return title, '', S.get('proj') or ''


def summary(c, now=None, top_n=5):
    n = local_now(now)
    keys, _ = day_keys(now)
    today, prev = keys[-1], keys[:-1]
    D = c['days'].get(today) or empty_day()
    usd = {k: round(v, 4) for k, v in D['usd'].items()}
    cost = sum(D['usd'].values())
    tok = dict(D['tok']); tok['write'] = tok['write_5m'] + tok['write_1h']
    # 前 7 天：每天花多少、平均每小时花多少、到「现在这个钟点」为止平均花了多少
    week = [{'day': d, 'usd': round(sum((c['days'].get(d) or empty_day())['usd'].values()), 2)} for d in prev]
    avg7 = sum(w['usd'] for w in week) / len(week)
    hrs_prev = [(c['days'].get(d) or empty_day())['hours'] for d in prev]
    hours_avg7 = [sum(h[i] for h in hrs_prev) / len(prev) for i in range(24)]
    frac = n.hour + (n.minute * 60 + n.second) / 3600
    avg7_sofar = sum(hours_avg7[i] for i in range(n.hour)) + hours_avg7[n.hour] * (frac - n.hour)
    ratio = round(cost / avg7_sofar, 3) if avg7_sofar > 0.01 else None
    # 前 5：哪个会话 / 哪个子助手花得最多
    top = []
    for skey, B in sorted(D['by_sess'].items(), key=lambda kv: -kv[1]['usd'])[:top_n]:
        title, agent, proj = label_of(c, skey)
        top.append({'key': skey, 'title': title, 'agent': agent, 'proj': proj, 'usd': round(B['usd'], 2), 'share': round(B['usd'] / cost, 3) if cost else 0, 'msgs': B['n']})
    return {
        'v': VERSION, 'day': today, 'price': {**PRICE, 'note': PRICE_NOTE},
        'usd': round(cost, 2), 'usd_by': usd, 'tok': tok,
        'msgs': D['msgs'], 'sub_msgs': D['sub_msgs'],
        'hours': [round(x, 3) for x in D['hours']], 'hours_avg7': [round(x, 3) for x in hours_avg7],
        'week': week, 'avg7': round(avg7, 2), 'avg7_sofar': round(avg7_sofar, 2), 'ratio': ratio,
        'top': top, 'by_model': {k: {'usd': round(v['usd'], 2), 'out': v['out'], 'msgs': v['n']} for k, v in D['by_model'].items()},
    }


if __name__ == '__main__':
    t = time.time()
    c, done = scan()
    s = summary(c)
    print(json.dumps({k: v for k, v in s.items() if k not in ('hours', 'hours_avg7')}, ensure_ascii=False, indent=1))
    print(f'scan {time.time() - t:.1f}s done={done}', file=sys.stderr)
