#!/usr/bin/env python3
# stockdesk.py — 金融团队（Dodo Capital）接入 Evan 的「📈 炒股分析」（~/vibe coding/daily_stock_analysis，ZhuLinsen/daily_stock_analysis）
#
# 只做分析和展示：不下单、不接券商、不碰任何账户，也不加这类功能。结果一律标「仅供研究，不构成投资建议」。
#
# 流程（同一份代码给办公室服务器的命令栏和命令行工具 `stock` 用）：
#   1. parse(text)：认股票代码 —— 600519 / 000001 / sh600519 / 600519.SH / AAPL / $TSLA / 00700 / hk00700 / 0700.HK / 7203.T / 005930.KS / 2330.TW，
#      也认「分析 600519」「帮我分析 AAPL」这种写法（以 daily_stock_analysis README 支持的 A股 / 港股 / 美股 / 日股 / 韩股 / 台股为准）。
#   2. ensure_up()：分析服务（FastAPI，127.0.0.1:8000）没在跑就用它自己的 .venv 拉起来（main.py --webui-only，只开 Web/API、不自动跑自选股、不推送）。
#   3. run(code)：POST /api/v1/analysis/analyze（async_mode、notify=false）→ 每秒查 /api/v1/analysis/tasks 的阶段消息 + 跟读它自己的日志文件
#      → 每个阶段写一条 stock_stage 事件、每条真实日志写一条 stock_line 事件进 ~/.ai-office/events.jsonl（办公室据此演：对应的金融成员去敲键盘、全息屏滚真实输出、粒子球去搜新闻）
#      → 完成后取 /api/v1/history/{id}（决策仪表盘 dashboard）+ /api/v1/stocks/{code}/history（日 K），存 <数据目录>/stock/<sid>.json，写 stock_done 事件（页面掷纸飞机 → 决策仪表盘卡片 + 上空超大屏）。
# 模型：听 daily_stock_analysis 的 .env（10-25 晚 Evan 嫌本机 Qwen 慢，已改回 Gemini gemini-flash-latest）；
#       拉起服务时再把云端 LLM 的 key 从环境里去掉，保证只走本机、不花钱。它的 API 不支持按请求指定模型。
#
# 命令行：stock "600519" [--json]   （~/.local/bin/stock；办公室会话里的 Dodo 也用它）
import datetime, fcntl, json, os, re, subprocess, sys, threading, time, urllib.error, urllib.parse, urllib.request, uuid

HERE = os.path.dirname(os.path.realpath(__file__))
sys.path.insert(0, HERE)
import aiworkers as A  # noqa: E402  （emit_event：写 events.jsonl；TEST 标记）

import config  # noqa: E402
DSA_DIR = config.path('dsa_dir') or os.path.expanduser('~/daily_stock_analysis')   # ZhuLinsen/daily_stock_analysis 的目录（~/.ai-office/config.json 的 dsa_dir）
DSA_PY = os.path.join(DSA_DIR, '.venv', 'bin', 'python')
URL = os.environ.get('OFFICE_DSA_URL') or 'http://127.0.0.1:8000'
OUT = os.path.join(A.CMD_DATA, 'stock')
STATE = {'cur': None, 'last': None}
LOCK_F = os.path.join(OUT, '.lock')            # 跨进程的锁：命令栏（服务器进程）和 stock 命令（Dodo 的 Bash）同一时间只跑一只
RUN_F = os.path.join(OUT, 'running.json')       # 正在跑哪只（页面刷新时恢复用）
DISCLAIMER = '仅供研究，不构成投资建议'

# ---------------------------------------------------------------- 认代码
_PRE = r'(?:请|帮我|给我|麻烦)?\s*(?:分析分析|分析一下|分析下|分析|看看|看一下|看下|研究一下|研究|查一下|查查|查下|查|搜一下|搜下|搜|analy[sz]e|check)?\s*(?:一下)?\s*(?:股票|个股|ticker|stock)?\s*'
_CODE = (r'(?P<code>'
         r'\$[A-Za-z]{1,5}(?:\.[A-Za-z]{1,2})?'                       # $TSLA / $brk.b
         r'|(?:sh|sz|bj|SH|SZ|BJ)\.?\d{6}'                            # sh600519 / SZ.000001
         r'|\d{6}\.(?:SH|SZ|SS|BJ|sh|sz|ss|bj|KS|KQ|ks|kq|TW|tw|TWO|two)'   # 600519.SH / 005930.KS / 123456.TW
         r'|\d{4,5}\.(?:HK|hk|T|t|TW|tw|TWO|two)'                     # 0700.HK / 7203.T / 2330.TW
         r'|(?:hk|HK)\.?\d{1,5}'                                      # hk00700 / HK.700
         r'|\d{5,6}'                                                  # 600519 / 000001 / 00700
         r'|[A-Za-z]{1,5}(?:\.(?:US|us))?'                            # AAPL / aapl（小写只在带「分析」前缀时认）
         r')')
_RE = re.compile(r'^\s*' + _PRE + _CODE + r'\s*(?:的?(?:股票|走势|行情))?\s*[。.!！?？]?\s*$')
_HAS_PRE = re.compile(r'^\s*(?:请|帮我|帮忙|给我|麻烦)?\s*(?:分析|看看|看一下|看下|研究|查|搜|analy[sz]e|check)', re.I)
_STOP = {'OK', 'HI', 'YES', 'NO', 'HELP', 'TEST', 'AI', 'GO', 'STOP', 'LOL', 'THX', 'WHAT', 'WHY', 'HOW'}


# 公司名 → 代码（12-09：Evan 在命令栏打「分析下英伟达的」认不出 → 掉到 Opus Dodo 那边 → 那边没登录就报错。常用的直接认名字）
# 要加就往这里加：键是名字（不分大小写），值是 parse 认得的代码写法
NAMES = {
    '英伟达': 'NVDA', '辉达': 'NVDA', 'nvidia': 'NVDA', '苹果': 'AAPL', 'apple': 'AAPL', '特斯拉': 'TSLA', 'tesla': 'TSLA',
    '微软': 'MSFT', 'microsoft': 'MSFT', '谷歌': 'GOOGL', 'google': 'GOOGL', '亚马逊': 'AMZN', 'amazon': 'AMZN',
    'meta': 'META', '脸书': 'META', 'facebook': 'META', '美光': 'MU', 'micron': 'MU', '台积电': 'TSM', 'tsmc': 'TSM',
    'amd': 'AMD', '超威': 'AMD', '英特尔': 'INTC', 'intel': 'INTC', '博通': 'AVGO', 'broadcom': 'AVGO', '奈飞': 'NFLX', 'netflix': 'NFLX',
    'palantir': 'PLTR', '甲骨文': 'ORCL', 'oracle': 'ORCL', '高通': 'QCOM', 'spacex': 'SPCX', '可口可乐': 'KO',
    '拼多多': 'PDD', '京东': 'JD', '百度': 'BIDU', '网易': 'NTES', '蔚来': 'NIO', '小鹏': 'XPEV', '理想汽车': 'LI', '阿里巴巴': 'BABA', '阿里': 'BABA',
    '腾讯': 'hk00700', '腾讯控股': 'hk00700', 'tencent': 'hk00700', '小米': 'hk01810', '美团': 'hk03690', '快手': 'hk01024',
    '港交所': 'hk00388', '汇丰': 'hk00005', '中芯国际': 'hk00981', '泡泡玛特': 'hk09992',
    '茅台': '600519', '贵州茅台': '600519', '比亚迪': '002594', '宁德时代': '300750', '五粮液': '000858', '平安银行': '000001', '中国平安': '601318',
}
_NAME_KEYS = sorted(NAMES, key=len, reverse=True)
# 名字两边允许出现的客套话 / 虚词（去掉这些以后只剩一个公司名，才算「查这只股票」）
_FILL = re.compile(r'(?i)请|帮我|帮忙|给我|麻烦|分析分析|分析一下|分析下|分析|查下|搜一下|搜下|搜搜|搜|说说|讲讲|聊聊|看看吧|看一下|看下|看看|研究一下|研究|查一下|查查|查|一下|股票|个股|股价|走势|行情|'
                   r'怎么样|如何|现在|今天|最近|能买吗|值得买吗|的|呢|吗|analy[sz]e|check|stock|price|[\s。.!！?？,，、:：]')


def _by_name(t):
    low = t.lower()
    for k in _NAME_KEYS:
        i = low.find(k)
        if i < 0:
            continue
        rest = low[:i] + ' ' + low[i + len(k):]
        if any(k2 in rest for k2 in _NAME_KEYS):      # 一句里提了两家：不猜
            return None
        if _FILL.sub('', rest):                     # 名字外还有别的内容（「苹果手机怎么样」）：不当查股票
            return None
        return NAMES[k]
    return None


def strict_ok(text, code):
    """不在金融团队时（命令栏 strict=1）只认「明显是在查股票」的：说了公司名 / 代码带数字或交易所后缀或 $ / 句子里有 股、走势、行情。
    光一个字母词（BGM、QA）在视频 / 游戏团队里不当股票。"""
    t = str(text or '')
    return bool(code) and bool(_by_name(t) or re.search(r'\d|\$', t) or re.search(r'股|走势|行情', t) or (_HAS_PRE.match(t) and re.search(r'\b[A-Z]{2,5}\b', t)))   # 「查下 NVDA」：动词 + 全大写代码也算


def parse(text):
    """返回规范化后的代码（字符串，交给分析服务的 stock_code）；认不出就返回 None。"""
    t = str(text or '').strip()
    if not t or len(t) > 40:
        return None
    m = _RE.match(t)
    if not m:
        n = _by_name(t)
        return parse(n) if n else None
    if re.fullmatch(r'[A-Za-z]{1,8}', m.group('code')) and m.group('code').lower() in NAMES:   # 「分析 tesla」
        return parse(NAMES[m.group('code').lower()])
    c = m.group('code')
    pre = bool(_HAS_PRE.match(t))
    if c.startswith('$'):
        return c[1:].upper()
    if re.fullmatch(r'[A-Za-z]{1,5}(?:\.(?:US|us))?', c):
        if c.upper() in _STOP and not pre:
            return None
        if c != c.upper() and not pre:      # 光打一个小写单词（ok / hi）不当成美股代码
            return None
        return c.upper()
    if re.fullmatch(r'(?:hk|HK)\.?\d{1,5}', c):
        return 'hk' + re.sub(r'\D', '', c).zfill(5)
    if re.fullmatch(r'\d{4,5}\.(?:HK|hk)', c):
        return 'hk' + c.split('.')[0].zfill(5)
    if re.fullmatch(r'(?:sh|sz|bj|SH|SZ|BJ)\.?\d{6}', c):
        return re.sub(r'\D', '', c)
    if re.fullmatch(r'\d{6}\.(?:SH|SZ|SS|BJ|sh|sz|ss|bj)', c):
        return c.split('.')[0]
    if re.fullmatch(r'\d{5}', c):          # 5 位数字 = 港股（A 股是 6 位）
        return 'hk' + c
    if '.' in c:
        a, b = c.split('.', 1)
        return a + '.' + b.upper()
    return c


# ---------------------------------------------------------------- HTTP
def _get(path, timeout=10):
    with urllib.request.urlopen(URL + path, timeout=timeout) as r:
        return json.loads(r.read().decode('utf-8'))


def _post(path, body, timeout=20):
    req = urllib.request.Request(URL + path, data=json.dumps(body).encode(), headers={'Content-Type': 'application/json'}, method='POST')
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, json.loads(r.read().decode('utf-8'))
    except urllib.error.HTTPError as e:
        try:
            return e.code, json.loads(e.read().decode('utf-8'))
        except Exception:
            return e.code, {}


def up():
    try:
        return _get('/api/v1/health', 2).get('status') == 'ok'
    except Exception:
        return False


def ensure_up(log=None, wait_s=120):
    """分析服务没开就拉起来（自己的 venv）。返回 (ok, started)。"""
    if up():
        return True, False
    if not os.path.exists(DSA_PY):
        return False, False
    # 10-25 Evan：本机 Qwen 太慢，炒股改回 Gemini —— 模型完全听 daily_stock_analysis/.env（现在 LLM_CHANNELS=gemini），这里不再覆盖；
    # 只带上 GEMINI_API_KEY / GOOGLE_API_KEY 这两个它要用的 key，别的云端 key 不传过去
    env = {k: v for k, v in os.environ.items() if not re.match(r'^(OPENAI|ANTHROPIC|DEEPSEEK|AIHUBMIX|OPENROUTER|XAI|CLAUDE|LITELLM)', k)}
    if 'GEMINI_API_KEY' not in env:   # 办公室服务器不是从 zsh 起的时候也能拿到 key
        try:
            m = re.search(r'^\s*export\s+GEMINI_API_KEY=["\']?([^"\'\n]+)', open(os.path.expanduser('~/.zshrc')).read(), re.M)
            if m: env['GEMINI_API_KEY'] = m.group(1)
        except OSError: pass
    env.setdefault('PATH', '/usr/bin:/bin:/usr/sbin:/sbin:/opt/homebrew/bin')
    os.makedirs(A.CMD_DATA, exist_ok=True)
    lf = open(os.path.join(A.CMD_DATA, 'stockdesk-dsa.log'), 'ab')
    subprocess.Popen([DSA_PY, 'main.py', '--webui-only', '--host', '127.0.0.1', '--port', '8000'], cwd=DSA_DIR, env=env,
                     stdin=subprocess.DEVNULL, stdout=lf, stderr=lf, start_new_session=True)
    if log:
        log('analysis service was down → starting it (its own .venv, 127.0.0.1:8000, local Qwen)')
    t0 = time.time()
    while time.time() - t0 < wait_s:
        if up():
            return True, True
        time.sleep(1)
    return False, True


# ---------------------------------------------------------------- 阶段 → 金融成员（工位）
# 每个阶段交给谁（工位 id；金融团队里坐的人见 3d/teams/finance.js）
STAGES = [
    {'key': 'data', 'label': 'MARKET DATA', 'cn': '拉行情', 'who': ['bully'], 're': r'准备分析任务|行情|筹码|数据准备|获取'},
    {'key': 'tech', 'label': 'INDICATORS', 'cn': '算技术指标', 'who': ['cici', 'size'], 're': r'基本面|趋势|技术'},
    {'key': 'news', 'label': 'NEWS SEARCH', 'cn': '搜新闻', 'who': ['orbs', 'diandian'], 're': r'新闻|舆情|情报'},
    {'key': 'ctx', 'label': 'CONTEXT', 'cn': '整理因子与上下文', 'who': ['eva'], 're': r'上下文|Agent|链路'},
    {'key': 'llm', 'label': 'MODEL CALL', 'cn': '模型研判', 'who': ['mireya'], 're': r'LLM|模型|生成'},
    {'key': 'check', 'label': 'RISK CHECK', 'cn': '风控复核', 'who': ['grey'], 're': r'校验|补全|整理分析结果|重试'},
    {'key': 'pub', 'label': 'PUBLISH', 'cn': '出报告', 'who': ['xiaoshan'], 're': r'保存'},
]


def stage_of(msg, cur):
    m = str(msg or '')
    for i in range(len(STAGES) - 1, -1, -1):   # 从后往前：一条消息命中多个时取更靠后的阶段
        if re.search(STAGES[i]['re'], m) and i >= cur:
            return i
    return cur


_SECRET = re.compile(r'(?i)(key|token|secret|password|authorization)\s*[=:]\s*\S+|\b(sk|ghp|aiza)[-_a-zA-Z0-9]{8,}')


def _clean(s, n=96):
    s = _SECRET.sub('[…]', ' '.join(str(s or '').split()))
    return s if len(s) <= n else s[:n - 1] + '…'


class _LogTail:
    """跟读 daily_stock_analysis 自己的日志（logs/stock_analysis_YYYYMMDD.log），只取这一次运行期间新写的行。"""
    def __init__(self):
        self.path = os.path.join(DSA_DIR, 'logs', f'stock_analysis_{datetime.date.today():%Y%m%d}.log')
        try:
            self.off = os.path.getsize(self.path)
        except OSError:
            self.off = 0

    def lines(self):
        try:
            sz = os.path.getsize(self.path)
        except OSError:
            return []
        if sz < self.off:
            self.off = 0
        if sz == self.off:
            return []
        with open(self.path, 'rb') as f:
            f.seek(self.off)
            buf = f.read(min(sz - self.off, 256 * 1024))
        cut = buf.rfind(b'\n') + 1
        self.off += cut
        out = []
        for ln in buf[:cut].decode('utf-8', 'replace').splitlines():
            if 'uvicorn.access' in ln or not ln.strip():
                continue
            parts = ln.split(' | ')
            msg = parts[-1] if len(parts) >= 4 else ln
            lvl = parts[1].strip() if len(parts) >= 4 else ''
            if msg.strip():
                out.append((lvl, msg.strip()))
        return out


# ---------------------------------------------------------------- 结果整理（只搬工具原样给出的字段，不编）
def _num(v):
    try:
        return float(str(v).replace('元', '').replace(',', '').strip())
    except Exception:
        return None


def build_result(code, task_id, hist, kline, elapsed_s, diag=None):
    meta, summ, strat, det = hist.get('meta') or {}, hist.get('summary') or {}, hist.get('strategy') or {}, hist.get('details') or {}
    raw = det.get('raw_result') or {}
    dash = raw.get('dashboard') or {}
    cc, bp, dp = dash.get('core_conclusion') or {}, (dash.get('battle_plan') or {}).get('sniper_points') or {}, dash.get('data_perspective') or {}
    pp = dp.get('price_position') or {}
    ec = (det.get('context_snapshot') or {}).get('enhanced_context') or {}
    td = ec.get('today') or {}
    if not pp and td:   # 没有仪表盘：均线取它自己算的当日数据
        pp = {k: td.get(k) for k in ('ma5', 'ma10', 'ma20') if td.get(k) is not None}
    intel = dash.get('intelligence') or {}
    stab = dash.get('decision_stability') or {}
    risks = []
    for r in [raw.get('risk_warning')] + list(intel.get('risk_alerts') or []):
        r = _flat(r)
        if r and r not in risks:
            risks.append(r)
    points = []
    for p in [cc.get('one_sentence'), raw.get('key_points'), raw.get('buy_reason'), raw.get('technical_analysis'), raw.get('trend_analysis'), raw.get('news_summary')]:
        p = _flat(p)
        if p and p not in points and p not in risks:
            points.append(p)
    snap = raw.get('market_snapshot') or {}
    lev = {
        'buy': bp.get('buy_price') or strat.get('ideal_buy'), 'stop': bp.get('stop_loss') or strat.get('stop_loss'), 'target': bp.get('target_price') or strat.get('take_profit'),
        'secondary': strat.get('secondary_buy'),
        'support': pp.get('support_level') or stab.get('support'), 'resistance': pp.get('resistance_level') or stab.get('resistance'),
        'ma5': pp.get('ma5'), 'ma10': pp.get('ma10'), 'ma20': pp.get('ma20'),
    }
    lev = {k: v for k, v in lev.items() if v not in (None, '', 'N/A')}
    return {
        'code': meta.get('stock_code') or code, 'name': meta.get('stock_name') or raw.get('name') or code, 'task_id': task_id,
        'price': meta.get('current_price'), 'chg': meta.get('change_pct'),
        'action': summ.get('action'), 'action_label': summ.get('action_label'), 'advice': summ.get('operation_advice'), 'signal': cc.get('signal_type'),
        'score': summ.get('sentiment_score'), 'score_label': summ.get('sentiment_label'), 'trend': _trend(summ.get('trend_prediction')), 'confidence': raw.get('confidence_level'),
        'one': cc.get('one_sentence') or summ.get('analysis_summary'), 'pos': cc.get('position_advice') or {}, 'time': cc.get('time_sensitivity'),
        'points': points[:4], 'risks': risks[:4], 'catalysts': [str(x) for x in (intel.get('positive_catalysts') or [])][:3],
        'levels': lev, 'snap': {k: snap.get(k) for k in ('open', 'high', 'low', 'prev_close', 'volume', 'amount', 'turnover_rate', 'volume_ratio', 'date') if snap.get(k) not in (None, '')},
        'model': meta.get('model_used'), 'market': (meta.get('market_phase_summary') or {}).get('market'), 'phase': (meta.get('market_phase_summary') or {}).get('phase'),
        'date': (meta.get('created_at') or '')[:16].replace('T', ' '), 'elapsed': round(elapsed_s), 'kline': kline,
        'diag': diag or '', 'disclaimer': DISCLAIMER, 'source': 'daily_stock_analysis · 127.0.0.1:8000',
    }


def _flat(v):
    """模型有时把一段要点回成字典 / 列表（或它们的字符串）：拼成一行「值；值」，内容照原话"""
    if isinstance(v, str) and v.strip()[:1] in '{[':
        try:
            import ast
            v = ast.literal_eval(v.strip())
        except Exception:
            return v.strip()
    if isinstance(v, dict):
        return '；'.join(str(x).strip() for x in v.values() if str(x).strip())
    if isinstance(v, (list, tuple)):
        return '；'.join(str(x).strip() for x in v if str(x).strip())
    return str(v or '').strip()


def _trend(v):
    """模型偶尔把趋势回成一个字典（字符串化了）：只取里面的 trend_status 原话"""
    s = str(v or '').strip()
    if s.startswith('{'):
        m = re.search(r"trend_status['\"]?\s*:\s*['\"]([^'\"]+)", s)
        return m.group(1) if m else ''
    return s


def kline_of(code, days=60):
    try:
        d = _get('/api/v1/stocks/' + urllib.parse.quote(code) + f'/history?period=daily&days={days}', 30)
        return [[x.get('date'), x.get('open'), x.get('high'), x.get('low'), x.get('close'), x.get('volume')] for x in d.get('data') or [] if x.get('close') is not None][-days:]
    except Exception:
        return []


def save(res):
    os.makedirs(OUT, exist_ok=True)
    p = os.path.join(OUT, res['sid'] + '.json')
    tmp = p + '.tmp'
    with open(tmp, 'w') as f:
        json.dump(res, f, ensure_ascii=False)
    os.replace(tmp, p)
    with open(os.path.join(OUT, 'last.json.tmp'), 'w') as f:
        json.dump(res, f, ensure_ascii=False)
    os.replace(os.path.join(OUT, 'last.json.tmp'), os.path.join(OUT, 'last.json'))
    return p


def load(sid):
    if not re.fullmatch(r'stk_[0-9a-f]{8}', str(sid or '')):
        return None
    try:
        return json.load(open(os.path.join(OUT, sid + '.json')))
    except Exception:
        return None


def _lock():
    os.makedirs(OUT, exist_ok=True)
    fd = os.open(LOCK_F, os.O_RDWR | os.O_CREAT, 0o644)
    try:
        fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        return fd
    except OSError:
        os.close(fd)
        return None


def running():
    """正在跑的那一只（任何进程）：{sid, code, start, stage} 或 None"""
    fd = _lock()
    if fd is not None:   # 拿得到锁 = 没人在跑
        fcntl.flock(fd, fcntl.LOCK_UN); os.close(fd)
        return None
    try:
        return json.load(open(RUN_F))
    except Exception:
        return {'sid': '?', 'code': '?'}


def busy():
    return running() is not None


# ---------------------------------------------------------------- 一次分析
def _setrun(d):
    try:
        if d is None:
            os.remove(RUN_F)
        else:
            with open(RUN_F + '.tmp', 'w') as f:
                json.dump(d, f, ensure_ascii=False)
            os.replace(RUN_F + '.tmp', RUN_F)
    except OSError:
        pass


def run(code, by='camera', q=None, echo=None, sid=None):
    """跑一只股票。by：谁发起（camera = Evan 在命令栏打代码；dodo = 办公室里的 Dodo 用 stock 命令）。返回结果 dict（失败时 ok=False）。"""
    fd = _lock()
    if fd is None:
        return {'ok': False, 'err': 'busy', 'cur': running()}
    sid = sid or 'stk_' + uuid.uuid4().hex[:8]
    t0 = time.time()
    say = (lambda s: echo(s)) if echo else (lambda s: None)
    STATE['cur'] = {'sid': sid, 'code': code, 'start': int(t0 * 1000), 'stage': -1, 'by': by}
    _setrun(STATE['cur'])
    ev = lambda **kw: A.emit_event({'sid': sid, **kw})
    try:
        ev(k='stock_start', code=code, q=_clean(q or code, 40), by=by, stages=[{'key': s['key'], 'label': s['label'], 'cn': s['cn'], 'who': s['who']} for s in STAGES])
        line = lambda who, s, kind='out': ev(k='stock_line', who=who, s=_clean(s), kind=kind)
        if not up():
            line('dodo', 'analysis service is down → starting it with its own .venv …', 'think')
            say('分析服务没在跑 → 用它自己的 .venv 拉起来（127.0.0.1:8000，本机 Qwen）…')
        if not up() and not os.path.exists(DSA_PY):
            raise RuntimeError('金融版还没配置：先装 daily_stock_analysis，再在 ~/.ai-office/config.json 填 dsa_dir（见 README）')
        ok, started = ensure_up(log=lambda s: line('dodo', s, 'think'))
        if not ok:
            raise RuntimeError('分析服务没起来（看 ' + os.path.join(A.CMD_DATA, 'stockdesk-dsa.log') + '）')
        if started:
            ev(k='stock_service', started=True, url=URL)
            say('分析服务已拉起：' + URL)
        tail = _LogTail()
        cur, name = -1, ''
        for attempt in range(2):   # 本机 Qwen 偶尔回不成合法 JSON（分析服务会直接判失败）：自动再跑一次（行情有缓存，第二次快得多）
            st, j = _post('/api/v1/analysis/analyze', {'stock_code': code, 'async_mode': True, 'notify': False, 'report_type': 'detailed', 'original_query': q or code, 'selection_source': 'manual'})
            if st == 409 and j.get('existing_task_id'):
                tid = j['existing_task_id']
            elif st in (200, 202) and j.get('task_id'):
                tid = j['task_id']
            else:
                raise RuntimeError(_clean(j.get('message') or j.get('detail') or f'analyze HTTP {st}', 120))
            line('dodo', f'POST /api/v1/analysis/analyze {code} → task {tid[:8]}', 'tool')
            last_msg, last_pct, status, err = '', -1, '', ''
            lines_sent = 0
            while time.time() - t0 < 20 * 60:
                try:
                    L = _get('/api/v1/analysis/tasks?limit=30', 8).get('tasks') or []
                except Exception:
                    L = []
                T = next((x for x in L if x.get('task_id') == tid), None)
                if T:
                    status, msg, pct = T.get('status'), T.get('message') or '', T.get('progress') or 0
                    name = T.get('stock_name') or name
                    ns = stage_of(msg, max(cur, 0)) if status == 'processing' else cur
                    if ns != cur and ns >= 0:
                        cur = ns; S = STAGES[cur]; STATE['cur']['stage'] = cur; _setrun(STATE['cur'])
                        ev(k='stock_stage', i=cur, key=S['key'], label=S['label'], cn=S['cn'], who=S['who'], msg=_clean(msg, 60), pct=pct, name=name)
                        say(f'[{pct:>3}%] {S["cn"]} · {msg}')
                    if msg and msg != last_msg and cur >= 0:
                        last_msg = msg
                        for w in STAGES[cur]['who']:
                            line(w, f'[{pct}%] {msg}', 'task')
                    last_pct = pct
                    if status in ('completed', 'failed', 'cancelled'):
                        err = T.get('error') or ''
                        break
                # 真实日志：这一阶段的成员屏幕上滚（每秒最多 4 行）
                n = 0
                for lvl, s in tail.lines():
                    if n >= 4:
                        break
                    who = STAGES[max(cur, 0)]['who'][n % len(STAGES[max(cur, 0)]['who'])] if cur >= 0 else 'dodo'
                    line(who, s, 'error' if lvl.startswith('ERROR') else 'out')
                    n += 1; lines_sent += 1
                time.sleep(1)
            if status == 'completed' or attempt or not re.search(r'JSON|json|解析', err or ''):
                break
            line('grey', 'model output was not valid JSON → asking the local model once more', 'error')
            say('模型回的不是合法 JSON → 自动重跑一次')
        if status != 'completed':
            raise RuntimeError(_clean(err or f'analysis {status or "timeout"}', 140))
        # 出报告（Lulu）：取仪表盘 + 日 K
        if cur < len(STAGES) - 1:
            cur = len(STAGES) - 1; S = STAGES[cur]
            ev(k='stock_stage', i=cur, key=S['key'], label=S['label'], cn=S['cn'], who=S['who'], msg='分析完成 · 整理决策仪表盘', pct=100, name=name)
        hist = {}
        for _ in range(5):
            try:
                hist = _get('/api/v1/history/' + tid, 20); break
            except Exception:
                time.sleep(1.5)
        line('xiaoshan', f'GET /api/v1/history/{tid[:8]} → dashboard', 'tool')
        kl = kline_of(code)
        line('xiaoshan', f'GET /api/v1/stocks/{code}/history → {len(kl)} daily bars', 'tool')
        diag, s2 = '', {}
        try:
            s2 = _get('/api/v1/analysis/status/' + tid, 10)
            ds = (s2.get('result') or {}).get('diagnostic_summary') or {}
            if ds.get('status') and ds.get('status') != 'ok':
                diag = f"{ds.get('status_label') or ds.get('status')}：{ds.get('reason') or ''}"
        except Exception:
            pass
        if not (hist.get('meta') or {}).get('stock_code'):   # 它自己存历史失败时（比如模型回了个字典、写库报错），退回任务队列里那份结果（没有完整仪表盘，但结论 / 评分 / 价位都在）
            hist = ((s2.get('result') or {}).get('report') or {}) if isinstance(s2, dict) else {}
            line('xiaoshan', 'history record missing → using the task result from the queue', 'think')
        res = build_result(code, tid, hist, kl, time.time() - t0, diag)
        res.update({'sid': sid, 'ok': True, 'by': by, 'q': q or code, 'ts': int(time.time() * 1000), 'file': os.path.join(OUT, sid + '.json')})
        path = save(res)
        STATE['last'] = {k: res.get(k) for k in ('sid', 'code', 'name', 'action_label', 'advice', 'score', 'ts')}
        ev(k='stock_done', ok=True, code=res['code'], name=res['name'], action=res.get('action'), label=res.get('action_label') or res.get('advice'), advice=res.get('advice'),
           score=res.get('score'), price=res.get('price'), chg=res.get('chg'), one=_clean(res.get('one'), 80), ms=int((time.time() - t0) * 1000), model=res.get('model'))
        say(f'完成：{res["name"]}（{res["code"]}）· {res.get("action_label") or res.get("advice")} · 评分 {res.get("score")} · 用时 {res["elapsed"]} 秒 · {path}')
        return res
    except Exception as e:
        ev(k='stock_done', ok=False, code=code, err=_clean(str(e), 140), ms=int((time.time() - t0) * 1000))
        say('失败：' + str(e))
        return {'ok': False, 'err': str(e), 'sid': sid, 'code': code}
    finally:
        STATE['cur'] = None
        _setrun(None)
        fcntl.flock(fd, fcntl.LOCK_UN); os.close(fd)


def start_async(code, by='camera', q=None):
    """命令栏用：开一个后台线程跑；返回 sid（已经有一只在跑时返回 None）。"""
    if busy():
        return None
    sid = 'stk_' + uuid.uuid4().hex[:8]
    threading.Thread(target=run, args=(code,), kwargs={'by': by, 'q': q, 'sid': sid}, daemon=True).start()
    return sid


# ---------------------------------------------------------------- 命令行
def _md(r):
    if not r.get('ok'):
        return f"分析失败：{r.get('err')}"
    L = r.get('levels') or {}
    lv = ' · '.join(f'{k} {v}' for k, v in L.items() if k in ('buy', 'stop', 'target', 'support', 'resistance'))
    out = [f"## {r['name']}（{r['code']}）· {r.get('action_label') or r.get('advice')} · 评分 {r.get('score')}",
           f"现价 {r.get('price')}（{r.get('chg')}%）· 趋势 {r.get('trend')} · 模型 {r.get('model')} · 用时 {r.get('elapsed')} 秒",
           f"一句话：{r.get('one')}"]
    if r.get('pos'):
        out.append('空仓者：' + str(r['pos'].get('no_position') or '—') + '；持仓者：' + str(r['pos'].get('has_position') or '—'))
    if lv:
        out.append('关键价位：' + lv)
    if r.get('risks'):
        out.append('风险：' + '；'.join(r['risks']))
    if r.get('diag'):
        out.append('数据状态：' + r['diag'])
    out.append(f"（{DISCLAIMER}。完整结果：{os.path.join(OUT, r['sid'] + '.json')}）")
    return '\n'.join(out)


def main(argv):
    import argparse
    ap = argparse.ArgumentParser(prog='stock', description='Dodo Capital：调用本机「炒股分析」分析一只股票（只做分析展示，不下单）。' + DISCLAIMER)
    ap.add_argument('text', help='股票代码或「分析 600519」这样的写法：600519 / 000001 / AAPL / $TSLA / 00700 / hk00700 / 7203.T …')
    ap.add_argument('--json', action='store_true', help='输出完整 JSON')
    ap.add_argument('--by', default='dodo', help=argparse.SUPPRESS)
    a = ap.parse_args(argv)
    code = parse(a.text)
    if not code:
        print(f'认不出股票代码：{a.text!r}（例：600519、000001、AAPL、$TSLA、00700、hk00700、7203.T）', file=sys.stderr)
        return 2
    print(f'开始分析 {code}（本机 Qwen，约 3–6 分钟；办公室里金融团队会演出来）…', flush=True)
    r = run(code, by=a.by, q=a.text, echo=lambda s: print('  ' + s, flush=True))
    if r.get('err') == 'busy':
        print('办公室里正在分析另一只股票，等它做完再来。', file=sys.stderr)
        return 3
    print(json.dumps({k: v for k, v in r.items() if k != 'kline'}, ensure_ascii=False, indent=1) if a.json else _md(r))
    return 0 if r.get('ok') else 1


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
