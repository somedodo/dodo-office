#!/usr/bin/env python3
# AI 员工办公室 · 本地小服务器（只监听 127.0.0.1，默认端口 8930，全部禁缓存）
#   /                    → 办公室页面（ai-office/3d/index.html，默认 live 模式）
#   /office/…            → ai-office/3d/ 里的静态文件
#   /core/… /node_modules/… → 仓库里的 vendor/core（小工具函数 + 字体）和 node_modules（three.js）；没有就退回 ~/lemo-opuscar
#   /events?since=&ino=  → ~/.ai-office/events.jsonl 的增量（since=-1 取最近 400 条用来恢复状态；&test=1 才包含测试事件）
#   /usage               → Claude 用量：今天四类 token + 按 Opus 5.5 标价折算的美元（API 等价，不是扣费）+ 每小时 + 前 7 天 + 前 5 个会话 / 子助手 + 参谋用量（usage.py，后台每 30 秒增量扫一次，0 token）
#   /roles               → 派活映射表 ~/.ai-office/roles.json
#   /health              → ok cmd
#   —— 命令栏（officecmd.py：把 Evan 打的字交给 Claude Code 无头模式，固定"办公室会话"续接上下文）——
#   POST /cmd {text}     → 开跑（同一时间只跑一个，忙时 409）      GET /cmd/stream?job=&from= → SSE 流式事件
#   GET  /cmd/state      → 是否在跑 + 最近对话                   POST /cmd/stop → 中断（杀进程组）   POST /cmd/new → 新对话
#   GET  /cmd/cards      → 卡片（员工交活 / Dodo 提问）的处理状态 ~/.ai-office/cards.json      POST /cmd/cards {card} → 新增/更新一张（按 id 合并）
#   POST /cmd/open {path} → 在访达里显示卡片提到的文件（只限家目录下真实存在的路径，open -R，不执行任何东西）
#   —— 外部 AI 参谋（aiworkers.py；参谋只出方案，决定和执行都是 Dodo）——
#   GET  /aiusage         → 每位参谋在不在岗 + 今天的调用次数 / token（只有数字，不含内容；超大屏右侧用）
#   POST /cmd/grokbot {text}            → Grok Bot 半自动：复制到剪贴板 + 把 App 叫到前台（不模拟键鼠、不替 Evan 发送）
#   POST /cmd/grokbot/reply {tid,text}  → Evan 贴回 Grok Bot 的回复：记成 Grok 交活（页面再把它当一份方案转给 Dodo）
#   —— 团队（行业皮肤，2026-10-25）——
#   GET  /team                → 当前激活的团队 {team: video|finance}（hook 读同一个文件 <数据目录>/team，派活按这个团队的 roles 表认人）
#   POST /cmd/team {team}     → 切团队（页面左上角团队切换器 / 快捷键 T / ?team= / dodo finance 都走这里）
#   —— 金融团队 · 炒股分析（stockdesk.py；只做分析展示，不下单、不接券商、不碰账户）——
#   POST /cmd/stock {text}    → 认出股票代码就开跑（后台线程；分析服务没开会先拉起来），{ok, sid, code}；认不出 400；正在分析另一只 409
#   GET  /stock/state         → 正在分析哪只 + 上一次的结论摘要（页面刷新时恢复）
#   GET  /stock/result?sid=   → 一次分析的完整结果（决策仪表盘字段 + 日 K），sid=last 取最近一次
#   —— 基因团队 · 基因档案（genedesk.py；只查公开数据库 NCBI / Ensembl / UniProt / AlphaFold DB / PubMed / HPA，仅供科研科普，不构成医疗建议）——
#   POST /cmd/gene {text}     → 认出基因符号 / rsID / UniProt / Ensembl 号就开跑（后台线程，约 30 秒），{ok, sid, q}；认不出 400；正在查另一个 409
#   GET  /gene/state          → 正在查哪个 + 上一次的摘要
#   GET  /gene/result?sid=    → 一次查询的完整结果（含 AlphaFold 结构的 CA 坐标 + pLDDT + 二级结构），sid=last 取最近一次
#   —— 接入你的 AI（aichat.py；命令栏背后用哪个 AI，key 只存在 config.json，永远不回给页面）——
#   GET  /cmd/ai              → 现在接的是哪个、有没有 key、Claude Code 装没装 / 登没登录、可选的几家
#   POST /cmd/ai {provider, model, base_url, api_key}   → 保存        POST /cmd/ai/test → 发一句 ping 试试通不通
#   页面令牌：/office/index.html 由本服务器同源打开时，令牌直接写进页面（<meta name="office-token">），不用 dodo 也能直接发消息；
#            别的网站读不到同源页面的内容，跨站嵌入（Sec-Fetch-Site 不是 same-origin / none）不写。
#   —— 太空团队 · 任务控制台（spacedesk.py；只查公开接口 wheretheiss.at / The Space Devs / NASA-JPL / NOAA SWPC，不要 key）——
#   POST /cmd/space {text}    → /iss /launch /neo [名字] /sun 开跑（后台线程，约 15 秒），{ok, sid, cmd, arg}；认不出 400；正在跑另一条 409
#   GET  /space/state         → 正在跑哪条 + 每种命令最近一次的结果
#   GET  /space/result?sid=   → 一次命令的完整结果（sid=last / last-iss / last-launch / last-neo / last-sun）
#   —— 游戏工作室 · 项目台（gamedesk.py；只读 ~/我的游戏：不改仓库、不跑 Unity、不构建、不提交）——
#   POST /cmd/game {text}     → /status /build /planet <名字> 开跑（后台线程，约 15 秒），{ok, sid, cmd, arg}；认不出 400；正在跑另一条 409
#   GET  /game/state          → 屏幕平时用的快照（分支 / 最近提交 / 里程碑 / 星球表 / 最近的 .app / 自测报告，60 秒缓存）+ 正在跑哪条 + 每种命令最近一次的结果
#   GET  /game/result?sid=    → 一次命令的完整结果（sid=last / last-status / last-build / last-planet）
#   GET  /game/ref?f=         → docs/万象星域/ref 下的一张参考图（只限这个目录里的 png / jpg；星球设定卡上的缩略图）
#   安全：只绑 127.0.0.1；/cmd* 全部要求请求头 X-Office-Token = ~/.ai-office/token（每次启动随机生成，0600），
#         Host 必须是 127.0.0.1/localhost:端口，POST 还要求 Origin 是本页面、Content-Type 是 JSON；不回任何 CORS 头。
# 用法：python3 serve.py [端口]
import http.server, json, os, sys, threading, time, urllib.parse, mimetypes, secrets, hmac, signal

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import usage  # noqa: E402
import officecmd  # noqa: E402
import aiworkers  # noqa: E402
import stockdesk  # noqa: E402
import genedesk  # noqa: E402
import gamedesk  # noqa: E402
import spacedesk  # noqa: E402
import aichat  # noqa: E402
import quotes  # noqa: E402
import socket, shutil, subprocess  # noqa: E402
import config  # noqa: E402

TIDE_DIR = config.path('portal_dir')   # 游戏工作室 J 键跳进去的网页游戏（vite 工程）；不配就只放过场
TIDE_PORT = int(config.get('portal_port', 5191))


def _port_up(port):
    try:
        with socket.create_connection(('127.0.0.1', port), timeout=.3):
            return True
    except OSError:
        return False


def tide_launch():
    """外星海岸的本地服务没开就开（和 tidewater-alien/打开外星球.command 一样的 vite 命令），最多等 15 秒。"""
    if not _port_up(TIDE_PORT):
        npx = shutil.which('npx') or next((p for p in ('/opt/homebrew/bin/npx', '/usr/local/bin/npx') if os.path.exists(p)), None)
        if not npx or not TIDE_DIR or not os.path.isdir(TIDE_DIR):
            return {'ok': False, 'error': 'portal game not configured (portal_dir in ~/.ai-office/config.json)'}
        env = dict(os.environ, PATH=os.path.dirname(npx) + ':' + os.environ.get('PATH', ''))
        with open(os.path.join(DATA, 'portal-game.log'), 'ab') as log:
            subprocess.Popen([npx, 'vite', '--host', '127.0.0.1', '--port', str(TIDE_PORT), '.'], cwd=TIDE_DIR, stdout=log, stderr=log, stdin=subprocess.DEVNULL, start_new_session=True, env=env)
        for _ in range(60):
            if _port_up(TIDE_PORT):
                break
            time.sleep(.25)
    up = _port_up(TIDE_PORT)
    return {'ok': up, 'url': f"http://127.0.0.1:{TIDE_PORT}/{config.get('portal_query', '?from=office')}"}

OFFICE = os.path.normpath(os.path.join(HERE, '..', '3d'))
ROOT = os.path.normpath(os.path.join(HERE, '..'))
ENGINE = os.path.expanduser('~/lemo-opuscar')   # 老位置（开源前的依赖）；仓库里有 vendor/ 和 node_modules/ 就用仓库里的
DATA = os.path.expanduser('~/.ai-office')
EVENTS = os.path.join(DATA, 'events.jsonl')
ROLES = os.path.join(DATA, 'roles.json')
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8930
TYPES = {'.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
         '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.otf': 'font/otf', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.wasm': 'application/wasm'}

USAGE = {'v': None, 'err': None}
CMD_DATA = os.environ.get('AI_OFFICE_CMD_DATA') or DATA   # 自测实例：令牌、卡片、办公室会话放到别处
CARDS_F = os.path.join(CMD_DATA, 'cards.json')
CARDS_LOCK = threading.Lock()
CARD_KEYS = {'sym', 'loc', 'aa', 'plddt', 'papers', 'found', 'struct', 'stock', 'code', 'name', 'score', 'label', 'fromName', 'id', 'kind', 'from', 'title', 'q', 's', 'desc', 'path', 'sid', 'ts', 'status', 'answer', 'at', 'tok', 'ms', 'model', 'opts', 'office', 'by', 'cid', 'tid', 'adv', 'adopt', 'ch', 'reply'}


def cards_load():
    try:
        d = json.load(open(CARDS_F))
        return d if isinstance(d, list) else []
    except Exception:
        return []


def cards_upsert(c):
    if not isinstance(c, dict) or not isinstance(c.get('id'), str) or not c['id'] or len(c['id']) > 120:
        return None
    c = {k: v for k, v in c.items() if k in CARD_KEYS}
    for k, v in list(c.items()):
        if isinstance(v, str) and len(v) > 4000:
            c[k] = v[:4000]
    with CARDS_LOCK:
        L = cards_load()
        for x in L:
            if x.get('id') == c['id']:
                x.update(c)
                break
        else:
            L.append(c)
        L = L[-300:]
        tmp = CARDS_F + '.tmp'
        fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
        with os.fdopen(fd, 'w') as f:
            json.dump(L, f, ensure_ascii=False)
        os.replace(tmp, CARDS_F)
    return c


def reveal(path):
    home = os.path.realpath(os.path.expanduser('~'))
    p = os.path.realpath(os.path.expanduser(str(path or '')))
    if not p.startswith(home + os.sep) or not os.path.exists(p):
        return False
    import subprocess
    subprocess.Popen(['/usr/bin/open', '-R', p], stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    return True
TOKEN_F = os.path.join(CMD_DATA, 'token')
TEAM_F = os.path.join(CMD_DATA, 'team')   # 自测实例（AI_OFFICE_CMD_DATA）写到别处，不影响 Evan 的 hook
TEAMS = ('space', 'genome', 'finance', 'game')   # 2026-12-10：视频团队退役，换成太空团队


def team_get():
    try:
        t = open(TEAM_F).read().strip().lower()
        return t if t in TEAMS else TEAMS[0]
    except OSError:
        return TEAMS[0]


def team_set(t):
    t = str(t or '').strip().lower()
    if t not in TEAMS:
        return False
    os.makedirs(CMD_DATA, exist_ok=True)
    tmp = TEAM_F + '.tmp'
    with open(tmp, 'w') as f:
        f.write(t + '\n')
    os.replace(tmp, TEAM_F)
    return True
TOKEN = secrets.token_urlsafe(32)
OFFICE_CMD = officecmd.Office()


_AIS = {'t': 0, 'v': None}


def ai_snapshot():   # 3 秒缓存（pgrep Grok Bot、读 key 都在这里）
    if time.time() - _AIS['t'] > 3 or _AIS['v'] is None:
        try:
            _AIS['v'] = aiworkers.snapshot()
        except Exception as e:
            _AIS['v'] = {'err': str(e)[:200]}
        _AIS['t'] = time.time()
    return _AIS['v']


def write_token():
    os.makedirs(CMD_DATA, exist_ok=True)
    tmp = TOKEN_F + '.tmp'
    fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, 'w') as f:
        f.write(TOKEN)
    os.chmod(tmp, 0o600)
    os.replace(tmp, TOKEN_F)


def usage_loop():
    c = None
    while True:
        try:
            c, done = usage.scan(c, budget_s=20)
            USAGE['v'] = usage.summary(c)
            USAGE['v']['scanning'] = not done
            USAGE['v']['at'] = int(time.time())
            if not done:
                continue
        except Exception as e:  # 统计失败不影响页面
            USAGE['err'] = str(e)[:200]
        time.sleep(30)


def read_events(since, ino, want_test):
    try:
        st = os.stat(EVENTS)
    except OSError:
        return {'ino': 0, 'off': 0, 'events': []}
    cur_ino = f'{st.st_ino}-{int(st.st_birthtime) if hasattr(st, "st_birthtime") else 0}'
    out, reset = [], False
    with open(EVENTS, 'rb') as f:
        if since < 0:  # 首次：取最后 ~400 行（最多 512 KB）恢复状态
            start = max(0, st.st_size - 512 * 1024)
            f.seek(start)
            buf, base = f.read(st.st_size - start), start
            if start:
                k = buf.find(b'\n') + 1
                buf, base = buf[k:], base + k
            cut = buf.rfind(b'\n') + 1
            lines = buf[:cut].split(b'\n')[:-1][-400:]
            off = base + cut
        else:
            if ino != cur_ino or since > st.st_size:  # 轮转过了：从头读
                since, reset = 0, True
            f.seek(since)
            buf = f.read(min(st.st_size - since, 1024 * 1024))
            cut = buf.rfind(b'\n') + 1  # 只要整行
            lines = buf[:cut].split(b'\n')[:-1]
            off = since + cut
    for ln in lines:
        try:
            e = json.loads(ln)
        except Exception:
            continue
        if e.get('test') and not want_test:
            continue
        out.append(e)
    return {'ino': cur_ino, 'off': off, 'events': out, 'reset': reset, 'now': int(time.time() * 1000)}


class H(http.server.BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'   # keep-alive：页面一次要拉几十个模块

    def log_message(self, *a):
        pass

    def send(self, code, body, ctype='text/plain; charset=utf-8'):
        if isinstance(body, str):
            body = body.encode()
        self.send_response(code)
        self.send_header('Content-Type', ctype)
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        self.wfile.write(body)

    def file(self, root, rel):
        p = os.path.normpath(os.path.join(root, rel.lstrip('/')))
        if p != root and not p.startswith(root + os.sep):
            return self.send(403, 'outside root')
        if os.path.isdir(p):
            p = os.path.join(p, 'index.html')
        try:
            data = open(p, 'rb').read()
        except OSError:
            return self.send(404, 'not found')
        ext = os.path.splitext(p)[1].lower()
        self.send(200, data, TYPES.get(ext) or mimetypes.guess_type(p)[0] or 'application/octet-stream')

    # ---- 命令栏的安全闸 ----
    def host_ok(self):
        h = self.headers.get('Host') or ''
        return h in (f'127.0.0.1:{PORT}', f'localhost:{PORT}')

    def cmd_auth(self, post):
        if not self.host_ok():
            return False   # 挡 DNS rebinding
        tok = self.headers.get('X-Office-Token') or ''
        if not tok or not hmac.compare_digest(tok.encode(), TOKEN.encode()):
            return False
        sfs = self.headers.get('Sec-Fetch-Site')
        if sfs and sfs not in ('same-origin', 'none'):
            return False
        if post:
            if self.headers.get('Origin') not in (f'http://127.0.0.1:{PORT}', f'http://localhost:{PORT}'):
                return False
            if not (self.headers.get('Content-Type') or '').startswith('application/json'):
                return False
        return True

    def jsend(self, code, obj):
        self.send(code, json.dumps(obj, ensure_ascii=False), 'application/json; charset=utf-8')

    def body(self):
        n = int(self.headers.get('Content-Length') or 0)
        if n < 0 or n > 256 * 1024:
            raise ValueError('body too large')
        raw = self.rfile.read(n) if n else b'{}'
        return json.loads(raw or b'{}')

    def do_OPTIONS(self):
        self.send(403, 'no')   # 不做 CORS：别的网站的预检一律拒

    def do_POST(self):
        u = urllib.parse.urlsplit(self.path)
        path = urllib.parse.unquote(u.path)
        try:
            if not path.startswith('/cmd'):
                return self.send(404, 'not found')
            if not self.cmd_auth(True):
                try:
                    self.body()
                except Exception:
                    pass
                return self.send(403, 'forbidden')
            try:
                b = self.body()
            except Exception:
                return self.send(400, 'bad body')
            if path == '/cmd':
                job, err = OFFICE_CMD.start(b.get('text') if isinstance(b, dict) else None, b.get('show') if isinstance(b, dict) else None, b.get('lang') if isinstance(b, dict) else None)
                if err == 'busy':
                    return self.jsend(409, {'busy': True, 'job': OFFICE_CMD.state()['job']})
                if err:
                    return self.jsend(400, {'error': err})
                return self.jsend(200, {'id': job.id})
            if path == '/cmd/team':
                ok = team_set(b.get('team') if isinstance(b, dict) else None)
                return self.jsend(200 if ok else 400, {'ok': ok, 'team': team_get()})
            if path == '/cmd/stock':
                text = str((b.get('text') if isinstance(b, dict) else '') or '').strip()
                code = stockdesk.parse(text)
                if code and isinstance(b, dict) and b.get('strict') and not stockdesk.strict_ok(text, code):
                    code = None   # 不在金融团队时只认明显在查股票的（stockdesk.strict_ok）
                if not code:
                    return self.jsend(400, {'ok': False, 'error': 'not a stock code'})
                sid = stockdesk.start_async(code, by='camera', q=text)
                if not sid:
                    return self.jsend(409, {'ok': False, 'busy': True, 'cur': stockdesk.running()})
                return self.jsend(200, {'ok': True, 'sid': sid, 'code': code})
            if path == '/cmd/game':
                text = str((b.get('text') if isinstance(b, dict) else '') or '').strip()
                gc = gamedesk.parse(text)
                if not gc or (gc[0] == 'planet' and not gc[1]):
                    return self.jsend(400, {'ok': False, 'error': 'not a studio command (/status · /build · /planet <name>)'})
                sid = gamedesk.start_async(gc[0], gc[1], by='camera')
                if not sid:
                    return self.jsend(409, {'ok': False, 'busy': True, 'cur': gamedesk.running()})
                return self.jsend(200, {'ok': True, 'sid': sid, 'cmd': gc[0], 'arg': gc[1]})
            if path == '/cmd/space':
                text = str((b.get('text') if isinstance(b, dict) else '') or '').strip()
                sc = spacedesk.parse(text)
                if not sc:
                    return self.jsend(400, {'ok': False, 'error': 'not a mission-control command (/iss · /launch · /neo [name] · /sun)'})
                sid = spacedesk.start_async(sc[0], sc[1], by='camera')
                if not sid:
                    return self.jsend(409, {'ok': False, 'busy': True, 'cur': spacedesk.running()})
                return self.jsend(200, {'ok': True, 'sid': sid, 'cmd': sc[0], 'arg': sc[1]})
            if path == '/cmd/gene':
                text = str((b.get('text') if isinstance(b, dict) else '') or '').strip()
                gq = genedesk.parse(text)
                if not gq:
                    return self.jsend(400, {'ok': False, 'error': 'not a gene symbol / identifier'})
                sid = genedesk.start_async(gq, by='camera', text=text)
                if not sid:
                    return self.jsend(409, {'ok': False, 'busy': True, 'cur': genedesk.running()})
                return self.jsend(200, {'ok': True, 'sid': sid, 'q': gq['q'], 'kind': gq['kind']})
            if path == '/cmd/ai':
                ok, err = aichat.set_config(b)
                return self.jsend(200 if ok else 400, {'ok': ok, 'error': err, **aichat.status()})
            if path == '/cmd/ai/test':
                return self.jsend(200, aichat.test())
            if path == '/cmd/stop':
                return self.jsend(200, {'stopped': OFFICE_CMD.stop()})
            if path == '/cmd/cards':
                c = cards_upsert(b.get('card') if isinstance(b, dict) else None)
                return self.jsend(200 if c else 400, {'ok': bool(c)})
            if path == '/cmd/open':
                return self.jsend(200, {'ok': reveal(b.get('path') if isinstance(b, dict) else None)})
            if path == '/cmd/grokbot':
                t = str((b.get('text') if isinstance(b, dict) else '') or '').strip()
                if not t or len(t) > 20000:
                    return self.jsend(400, {'error': 'empty' if not t else 'too long'})
                return self.jsend(200, aiworkers.grokbot_handoff(t, dry=aiworkers.TEST))
            if path == '/cmd/grokbot/reply':
                tid, t = str(b.get('tid') or ''), str(b.get('text') or '').strip()
                if not tid.startswith('gb_') or len(tid) > 20 or not t or len(t) > 40000:
                    return self.jsend(400, {'ok': False})
                return self.jsend(200, aiworkers.grokbot_reply(tid, t))
            if path == '/cmd/new':
                ok = OFFICE_CMD.new_chat()
                return self.jsend(200 if ok else 409, {'ok': ok})
            self.send(404, 'not found')
        except (BrokenPipeError, ConnectionResetError):
            pass

    def stream(self, q):
        job = OFFICE_CMD.cur
        jid = (q.get('job') or [''])[0]
        if not job or job.id != jid:
            return self.jsend(404, {'error': 'no such job'})
        i = max(0, int((q.get('from') or ['0'])[0] or 0))
        self.send_response(200)
        self.send_header('Content-Type', 'text/event-stream; charset=utf-8')
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Connection', 'close')
        self.send_header('X-Accel-Buffering', 'no')
        self.end_headers()
        self.close_connection = True
        while True:
            with job.cond:
                if i >= len(job.events) and not job.done:
                    job.cond.wait(15)
                batch, fin = job.events[i:], job.done
            if batch:
                out = ''.join(f'id: {i + k + 1}\ndata: {json.dumps(e, ensure_ascii=False)}\n\n' for k, e in enumerate(batch))
                i += len(batch)
                self.wfile.write(out.encode())
            else:
                self.wfile.write(b': ping\n\n')
            self.wfile.flush()
            if fin and i >= len(job.events):
                return

    def do_GET(self):
        host = (self.headers.get('Host') or '').split(':')[0]
        if host not in ('127.0.0.1', 'localhost'):
            return self.send(403, 'bad host')  # 挡 DNS rebinding
        u = urllib.parse.urlsplit(self.path)
        path, q = urllib.parse.unquote(u.path), urllib.parse.parse_qs(u.query)
        try:
            if path.startswith('/cmd'):
                if not self.cmd_auth(False):
                    return self.send(403, 'forbidden')
                if path == '/cmd/ai':
                    return self.jsend(200, aichat.status())
                if path == '/cmd/state':
                    return self.jsend(200, OFFICE_CMD.state())
                if path == '/cmd/cards':
                    return self.jsend(200, {'cards': cards_load()[-200:]})
                if path == '/cmd/stream':
                    return self.stream(q)
                return self.send(404, 'not found')
            if path == '/':
                self.send_response(302)
                self.send_header('Location', '/office/index.html' + ('?' + u.query if u.query else ''))
                self.send_header('Cache-Control', 'no-store')
                self.send_header('Content-Length', '0')
                self.end_headers()
            elif path == '/health':
                self.send(200, 'ok cmd cards ai team stock gene game space byoai')
            elif path == '/team':
                self.jsend(200, {'team': team_get(), 'teams': list(TEAMS)})
            elif path == '/stock/state':
                try:
                    last = json.load(open(os.path.join(stockdesk.OUT, 'last.json')))
                    last = {k: v for k, v in last.items() if k != 'kline'}
                except Exception:
                    last = None
                self.jsend(200, {'running': stockdesk.running(), 'last': last, 'dsa': stockdesk.URL})
            elif path == '/stock/result':
                sid = (q.get('sid') or [''])[0]
                if sid == 'last':
                    try:
                        r = json.load(open(os.path.join(stockdesk.OUT, 'last.json')))
                    except Exception:
                        r = None
                else:
                    r = stockdesk.load(sid)
                self.jsend(200 if r else 404, r or {'error': 'no such result'})
            elif path == '/game/state':
                try:
                    snap = gamedesk.snapshot(force=(q.get('force') or ['0'])[0] == '1')
                except Exception as e:
                    snap = {'err': str(e)[:200]}
                last = {k: gamedesk.load('last-' + k) for k in ('status', 'build', 'planet')}
                self.jsend(200, {'running': gamedesk.running(), 'snap': snap, 'last': last})
            elif path == '/space/state':
                self.jsend(200, spacedesk.state())
            elif path == '/space/result':
                r = spacedesk.load((q.get('sid') or [''])[0])
                self.jsend(200 if r else 404, r or {'error': 'no result'})
            elif path == '/game/result':
                r = gamedesk.load((q.get('sid') or [''])[0])
                self.jsend(200 if r else 404, r or {'error': 'no such result'})
            elif path == '/game/ref':
                ref = os.path.realpath(os.path.join(gamedesk.DOCS, 'ref'))
                f = os.path.realpath(os.path.join(gamedesk.DOCS, (q.get('f') or [''])[0]))
                if not f.startswith(ref + os.sep) or not f.lower().endswith(('.png', '.jpg', '.jpeg')) or not os.path.isfile(f):
                    return self.send(404, 'not found')
                self.file(os.path.dirname(f), os.path.basename(f))
            elif path == '/gene/state':
                try:
                    last = json.load(open(os.path.join(genedesk.OUT, 'last.json'), encoding='utf-8'))
                    last = {k: last.get(k) for k in ('sid', 'q', 'symbol', 'found', 'ts', 'date')}
                except Exception:
                    last = None
                self.jsend(200, {'running': genedesk.running(), 'last': last})
            elif path == '/gene/result':
                sid = (q.get('sid') or [''])[0]
                if sid == 'last':
                    try:
                        r = json.load(open(os.path.join(genedesk.OUT, 'last.json'), encoding='utf-8'))
                    except Exception:
                        r = None
                else:
                    r = genedesk.load(sid)
                self.jsend(200 if r else 404, r or {'error': 'no such result'})
            elif path == '/game/launch':   # 游戏工作室 J 键：小克跳进传送门前先把外星海岸（tidewater-alien，vite 5191）起起来
                self.jsend(200, tide_launch())
            elif path == '/quotes':   # 金融团队背墙行情板（live/quotes.py，缓存 15 秒）
                self.jsend(200, quotes.snapshot())
            elif path == '/aiusage':
                self.jsend(200, ai_snapshot())
            elif path == '/events':
                since = int((q.get('since') or ['-1'])[0])
                ino = (q.get('ino') or [''])[0]
                self.send(200, json.dumps(read_events(since, ino, (q.get('test') or ['0'])[0] == '1'), ensure_ascii=False), 'application/json; charset=utf-8')
            elif path == '/usage':
                v = dict(USAGE['v'] or {'scanning': True, 'usd': 0, 'week': [], 'top': [], 'hours': [0] * 24, 'hours_avg7': [0] * 24, 'ratio': None})
                try:
                    v['advisors'] = aiworkers.usage_today()   # 参谋今天的调用次数 / token（aiworkers.py 记的账，只有数字）
                except Exception:
                    v['advisors'] = {}
                self.send(200, json.dumps(v, ensure_ascii=False), 'application/json; charset=utf-8')
            elif path == '/roles':
                self.file(DATA, 'roles.json')
            elif path == '/office/index.html' and self.host_ok() and (self.headers.get('Sec-Fetch-Site') or 'none') in ('same-origin', 'none'):
                html = open(os.path.join(OFFICE, 'index.html'), encoding='utf-8').read().replace('<!--OFFICE_TOKEN-->', f'<meta name="office-token" content="{TOKEN}">', 1)
                self.send(200, html.encode('utf-8'), 'text/html; charset=utf-8')
            elif path.startswith('/office/'):
                self.file(OFFICE, path[len('/office/'):])
            elif path.startswith('/core/'):
                self.file(os.path.join(ROOT, 'vendor') if os.path.isdir(os.path.join(ROOT, 'vendor', 'core')) else ENGINE, path)
            elif path.startswith('/node_modules/'):
                self.file(ROOT if os.path.isdir(os.path.join(ROOT, 'node_modules', 'three')) else ENGINE, path)
            else:
                self.send(404, 'not found')
        except (BrokenPipeError, ConnectionResetError):
            pass


if __name__ == '__main__':
    threading.Thread(target=usage_loop, daemon=True).start()
    class Srv(http.server.ThreadingHTTPServer):
        allow_reuse_address = True
        daemon_threads = True
        request_queue_size = 128   # 默认 5：无头浏览器一口气并发请求时 macOS 会直接 RST
    try:
        srv = Srv(('127.0.0.1', PORT), H)
    except OSError as e:
        sys.exit(f'Port {PORT} is busy ({e.strerror}). The office may already be running: http://127.0.0.1:{PORT}/  —  or pick another port: python3 live/serve.py 8931')
    write_token()

    def bye(*_):   # dodo stop：先把正在跑的命令杀掉再退出
        OFFICE_CMD.shutdown()
        os._exit(0)
    signal.signal(signal.SIGTERM, bye)
    signal.signal(signal.SIGINT, bye)
    print(f'AI office on http://127.0.0.1:{PORT}/', flush=True)
    srv.serve_forever()
