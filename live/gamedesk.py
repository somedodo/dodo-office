#!/usr/bin/env python3
# gamedesk.py — 游戏工作室团队（Dodo Interactive）的「项目台」：读 Evan 自己的游戏《万象星域》仓库（~/我的游戏/），办公室里工作室成员把过程演出来，最后出一张卡。
#
# 只读：不改游戏仓库、不跑 Unity、不构建、不提交。git 只用 log / rev-parse / branch / status（GIT_OPTIONAL_LOCKS=0：连 index 的刷新都不写）。
# 真要改游戏，Evan 会另开会话。数据一律按仓库原样给（提交信息、文档原文不改写），查不到就写「无」。
#
# 三条命令（命令栏 /status /build /planet；命令行 game status|build|planet）：
#   status          项目进度卡：分支 / HEAD / 最近提交 / 各区改动（代码 · 美术 · 文档）/ 00 总纲第 5 节的里程碑和倒计时
#   build           构建检查：找最近一次打好的 .app（桌面 + Galaxy/Builds），多大、什么时间、版本；最近一次游览自测报告；构建之后又提交了几个
#   planet <名字>    星球设定卡：00 总纲第 2 节星球表的那一行 + 第 3 节传送门规则里这颗星的那句 + 参考图 + 第 5 节排期里提到它的阶段
#   （/idea 不走这里：页面直接交给办公室里的 Dodo，由 Dodo 开 @council 再拍板）
#
# 流程（同一份代码给办公室服务器的命令栏和命令行工具 `game` 用）：
#   run(kind, arg)：按 STAGES 一段一段读；每段写 game_stage 事件（办公室里对应的人跑回工位敲键盘）、每条真实读到的东西写 game_line（滚到那个人的屏上），
#   完成后存 <数据目录>/game/<sid>.json，写 game_done（页面：最后一棒掷存档软盘 → 卡片；构建机柜顶上的警示灯转一圈）。
#   每段至少停留 STAGE_MIN 秒（读本地文件很快，留出时间把过程演出来；命令行 --fast 不等）。
import datetime, fcntl, json, os, plistlib, re, subprocess, sys, threading, time, uuid

HERE = os.path.dirname(os.path.realpath(__file__))
sys.path.insert(0, HERE)
import aiworkers as A  # noqa: E402  （emit_event：写 events.jsonl；TEST 标记；CMD_DATA）

import config  # noqa: E402
REPO = os.path.expanduser(os.environ.get('GAMEDESK_REPO') or config.path('game_repo') or '~/my-game')   # 只读查看的游戏仓库（~/.ai-office/config.json 的 game_repo）
DOCS = os.path.join(REPO, 'docs', '万象星域')
BIBLE = os.path.join(DOCS, '00-世界观与总方案-v1.0.md')
QA_REPORT = os.path.join(DOCS, 'compare', 'tour_report.txt')
OUT = os.path.join(A.CMD_DATA, 'game')
LOCK_F = os.path.join(OUT, '.lock')
RUN_F = os.path.join(OUT, 'running.json')
STAGE_MIN = float(os.environ.get('GAMEDESK_STAGE_MIN') or 3.2)
NONE = '无'

# ---------------------------------------------------------------- 认命令
_CMD = re.compile(r'^\s*/?\s*(status|build|builds|planet|星球|进度|构建)\b\s*(.*)$', re.I)


def parse(text):
    """'/status' → ('status', '')；'/planet 血月' → ('planet', '血月')；认不出 → None"""
    m = _CMD.match(str(text or '').strip())
    if not m:
        return None
    k = m.group(1).lower()
    k = {'builds': 'build', '星球': 'planet', '进度': 'status', '构建': 'build'}.get(k, k)
    arg = m.group(2).strip()[:40]
    if k == 'planet' and not arg:
        return ('planet', '')
    return (k, arg)


# ---------------------------------------------------------------- 只读 git
def git(*args, timeout=10):
    env = dict(os.environ, GIT_OPTIONAL_LOCKS='0', GIT_TERMINAL_PROMPT='0', LC_ALL='C.UTF-8')
    try:
        r = subprocess.run(['git', '-C', REPO, '-c', 'core.quotePath=false', '--no-pager', *args], capture_output=True, text=True, timeout=timeout, env=env)
        return r.stdout if r.returncode == 0 else ''
    except Exception:
        return ''


AREAS = [('code', re.compile(r'^[Gg]alaxy/Assets/.*\.(cs|asmdef)$|^src/')),
         ('art', re.compile(r'^Assets_SCL/|^tools/blender/|\.(fbx|blend|png|jpg|mat|prefab|unity|asset|anim|controller|exr|tga|psd)$', re.I)),
         ('docs', re.compile(r'^docs/|\.md$', re.I))]


def area_of(path):
    for k, rx in AREAS:
        if rx.search(path):
            return k
    return 'other'


def commits(n=40, since=None):
    args = ['log', f'-{n}', '--date=format:%m-%d %H:%M', '--format=%h\t%ad\t%s']
    if since:
        args.insert(1, f'--since={since}')
    out = []
    for ln in git(*args).splitlines():
        p = ln.split('\t', 2)
        if len(p) == 3:
            out.append({'h': p[0], 'd': p[1], 's': p[2]})
    return out


def area_counts():
    """每个提交改了哪几区（按文件路径分：代码 / 美术 / 文档 / 其它）—— 数「提交次数」和「文件个数」"""
    raw = git('log', '--name-only', '--format=@@%h', timeout=20)
    files, per_commit, cur = {'code': 0, 'art': 0, 'docs': 0, 'other': 0}, {'code': 0, 'art': 0, 'docs': 0, 'other': 0}, None
    seen = set()
    for ln in raw.splitlines():
        if ln.startswith('@@'):
            for k in seen:
                per_commit[k] += 1
            seen = set(); cur = ln[2:]
            continue
        if ln.strip() and cur and not ln.strip().endswith('.meta'):   # .meta 是 Unity 的伴生文件，不单独算
            a = area_of(ln.strip()); files[a] += 1; seen.add(a)
    for k in seen:
        per_commit[k] += 1
    return files, per_commit


# ---------------------------------------------------------------- 读总纲
def _bible():
    try:
        return open(BIBLE, encoding='utf-8').read()
    except OSError:
        return ''


def _cells(row):
    return [c.strip() for c in row.strip().strip('|').split('|')]


def _plain(s):
    return re.sub(r'\*\*|`', '', s or '').strip()


def milestones(today=None):
    """00 总纲 §5 排期表：[{key, name, date, deliver, accept, done, days}]（日期按原文；'2027-04' 这种按月初算天数）"""
    today = today or datetime.date.today()
    txt, out, on = _bible(), [], False
    for ln in txt.splitlines():
        if ln.startswith('## 5'):
            on = True; continue
        if on and ln.startswith('## '):
            break
        if not on or not ln.startswith('|') or '---' in ln or '阶段' in ln[:8]:
            continue
        c = _cells(ln)
        if len(c) < 4:
            continue
        name = _plain(c[0]); m = re.match(r'(P\d\+?)\s*(.*)', name)
        if not m:
            continue
        dm = re.search(r'(\d{4})-(\d{2})(?:-(\d{2}))?', c[1])
        date, days = c[1], None
        if dm:
            d = datetime.date(int(dm.group(1)), int(dm.group(2)), int(dm.group(3) or 1))
            days = (d - today).days
        done = '已完成' in name or '已交付' in c[3]
        out.append({'key': m.group(1), 'name': re.sub(r'（已完成）', '', m.group(2)).strip(), 'date': date, 'deliver': _plain(c[2]), 'accept': _plain(c[3]), 'done': done, 'days': days})
    return out


PLANET_ALIAS = {
    '血月': ['血月', 'bloodmoon', 'blood moon', 'blood', 'moon', '吸血鬼', 'vampire'], '丧尸': ['丧尸', 'zombie', 'zombies'], '恐龙': ['恐龙', 'dino', 'dinosaur', 'titan'],
    '机械': ['机械', 'mech', 'machine', 'robot'], '真菌': ['真菌', 'fungus', 'fungal', 'spore', 'mycelium'], '末日': ['末日', 'doom', 'apocalypse', 'wasteland'],
    '巨构': ['巨构', 'mega', 'megastructure', 'gravity'], '万妖': ['万妖', 'pandemonium', 'monster', 'final', '终局'],
}
REF_KEYS = {'血月': re.compile(r'bloodmoon|vampire|werewolf|spider|bat|blood|demon|inferno|castle|血月|吸血鬼|狼人|蛛|暗黑|怪物星球'), '丧尸': re.compile(r'zombie|丧尸'),
            '恐龙': re.compile(r'dino|恐龙|titan'), '机械': re.compile(r'mech|robot|机械'), '真菌': re.compile(r'fung|spore|真菌'), '末日': re.compile(r'apoc|末日|waste'),
            '巨构': re.compile(r'mega|巨构'), '万妖': re.compile(r'万妖|pandem')}


def planets():
    """00 总纲 §2 星球表：[{no, key, name, tag, type, loop, collect, ability, reuse}]"""
    txt, out, on = _bible(), [], False
    for ln in txt.splitlines():
        if ln.startswith('## 2'):
            on = True; continue
        if on and ln.startswith('## '):
            break
        if not on or not ln.startswith('|') or '---' in ln:
            continue
        c = _cells(ln)
        if len(c) < 7 or c[0] in ('#',):
            continue
        nm = re.search(r'\*\*(.+?)\*\*\s*(.*)', c[1])
        if not nm:
            continue
        name = nm.group(1)
        key = next((k for k in PLANET_ALIAS if k in name), name[:2])
        out.append({'no': c[0], 'key': key, 'name': name, 'tag': _plain(nm.group(2)), 'type': _plain(c[2]), 'loop': _plain(c[3]), 'collect': _plain(c[4]), 'ability': _plain(c[5]), 'reuse': _plain(c[6])})
    return out


def find_planet(q):
    q = str(q or '').strip().lower()
    q = re.sub(r'^(?:星球|planet)\s*', '', q).replace('星', '') if q else q
    if not q:
        return None
    for p in planets():
        al = PLANET_ALIAS.get(p['key'], [p['key']])
        if any(a == q or (len(q) >= 2 and (a.startswith(q) or q.startswith(a))) for a in al) or q in p['name']:
            return p
    return None


def portal_rule(p):
    txt = _bible()
    m = re.search(r'\*\*传送门规则\*\*[:：](.+)', txt)
    order = re.search(r'\*\*顺序\*\*[:：](.+)', txt)
    segs = re.split(r'[；;。：:]|……', (m.group(1) if m else '') + '；' + (order.group(1) if order else ''))
    hit = [x.strip(' …') for x in segs if p['key'] in x and '门' in x]
    hit = ['，'.join((lambda ps: ps[next(i for i, q in enumerate(ps) if p['key'] in q):])(x.split('，'))) for x in hit]   # 从提到这颗星的那一句开始
    return {'portal': _plain(hit[0]) if hit else NONE, 'order': _plain(order.group(1)) if order else NONE}


def ref_art(p):
    rx = REF_KEYS.get(p['key'])
    out = []
    if not rx:
        return out
    for root in (os.path.join(DOCS, 'ref', 'crops'), os.path.join(DOCS, 'ref')):   # 裁好的局部在前（卡片上的缩略图更好认），整张信息图在后
        try:
            for f in sorted(os.listdir(root)):
                if f.lower().endswith(('.png', '.jpg')) and rx.search(f.lower()):
                    out.append(os.path.relpath(os.path.join(root, f), DOCS))
        except OSError:
            pass
    return out


# ---------------------------------------------------------------- 构建产物（只看，不构建）
def _du_mb(p):
    try:
        r = subprocess.run(['du', '-sk', p], capture_output=True, text=True, timeout=20)
        return round(int(r.stdout.split()[0]) / 1024, 1)
    except Exception:
        return None


def apps():
    cands = []
    for root, depth in ((os.path.expanduser('~/Desktop'), 1), (os.path.join(REPO, 'Galaxy', 'Builds'), 3), (os.path.join(REPO, 'Builds'), 3)):
        if not os.path.isdir(root):
            continue
        for dp, dns, _ in os.walk(root):
            if dp[len(root):].count(os.sep) >= depth:
                dns[:] = []
                continue
            for d in list(dns):
                if d.endswith('.app'):
                    full = os.path.join(dp, d)
                    if root.endswith('Desktop') and not re.search(r'万象|galaxy|bloodmoon|血月', d, re.I):
                        continue
                    cands.append(full)
                    dns.remove(d)
    out = []
    for p in cands:
        info = {}
        try:
            info = plistlib.load(open(os.path.join(p, 'Contents', 'Info.plist'), 'rb'))
        except Exception:
            pass
        exe = os.path.join(p, 'Contents', 'MacOS', info.get('CFBundleExecutable') or '')
        try:
            mt = os.path.getmtime(exe if os.path.isfile(exe) else p)
        except OSError:
            mt = 0
        out.append({'name': os.path.basename(p), 'path': p, 'mtime': int(mt), 'when': datetime.datetime.fromtimestamp(mt).strftime('%Y-%m-%d %H:%M') if mt else NONE,
                    'size_mb': _du_mb(p), 'ver': info.get('CFBundleShortVersionString') or NONE, 'bid': info.get('CFBundleIdentifier') or NONE,
                    'unity': info.get('UnityBuildNumber') or info.get('CFBundleGetInfoString') or ''})
    out.sort(key=lambda a: -a['mtime'])
    return out


def qa_report():
    try:
        st = os.stat(QA_REPORT)
        lines = [ln.rstrip() for ln in open(QA_REPORT, encoding='utf-8', errors='replace') if ln.strip()][:16]
        return {'file': os.path.relpath(QA_REPORT, REPO), 'when': datetime.datetime.fromtimestamp(st.st_mtime).strftime('%Y-%m-%d %H:%M'), 'lines': lines}
    except OSError:
        return {'file': NONE, 'when': NONE, 'lines': []}


# ---------------------------------------------------------------- 快照（屏幕平时显示的真实数据；/game/state 用，60 秒缓存）
_SNAP = {'t': 0, 'v': None}


def snapshot(force=False):
    if not force and _SNAP['v'] and time.time() - _SNAP['t'] < 60:
        return _SNAP['v']
    br = git('rev-parse', '--abbrev-ref', 'HEAD').strip() or NONE
    rc = commits(8)
    ms = milestones()
    nx = next((m for m in ms if not m['done'] and m['days'] is not None), None)
    A_ = apps()
    a0 = A_[0] if A_ else None
    since = len(commits(200, since=datetime.datetime.fromtimestamp(a0['mtime']).isoformat())) if a0 else None
    pl = planets()
    v = {'repo': REPO.replace(os.path.expanduser('~'), '~'), 'branch': br, 'total': int((git('rev-list', '--count', 'HEAD').strip() or '0')), 'recent': rc,
         'milestones': ms, 'next': nx, 'app': {k: a0[k] for k in ('name', 'when', 'size_mb', 'ver')} if a0 else None, 'since_build': since,
         'planets': [{'no': p['no'], 'key': p['key'], 'name': p['name'], 'ability': p['ability']} for p in pl],
         'cs': len([1 for dp, _, fs in os.walk(os.path.join(REPO, 'Galaxy', 'Assets')) for f in fs if f.endswith('.cs')]),
         'qa': qa_report(), 'today': datetime.date.today().isoformat(), 'at': int(time.time())}
    _SNAP.update(t=time.time(), v=v)
    return v


# ---------------------------------------------------------------- 阶段（谁干活：工位 id）
STAGES = {
    'status': [
        {'key': 'GIT', 'label': 'GIT LOG', 'cn': '读提交记录', 'who': ['eva']},
        {'key': 'AREAS', 'label': 'WHAT CHANGED', 'cn': '数各区改动', 'who': ['cici']},
        {'key': 'MILESTONES', 'label': 'MILESTONES', 'cn': '对里程碑', 'who': ['xiaoshan']},
        {'key': 'REPORT', 'label': 'PROGRESS CARD', 'cn': '汇总进度卡', 'who': ['dodo']},
    ],
    'build': [
        {'key': 'FARM', 'label': 'BUILD FARM', 'cn': '翻构建产物', 'who': ['bully']},
        {'key': 'QA', 'label': 'QA REPORT', 'cn': '读自测报告', 'who': ['grey']},
        {'key': 'DIFF', 'label': 'SINCE BUILD', 'cn': '算构建之后的提交', 'who': ['xiaoshan']},
    ],
    'planet': [
        {'key': 'TABLE', 'label': 'PLANET TABLE', 'cn': '查星球表', 'who': ['size']},
        {'key': 'PORTAL', 'label': 'PORTAL & STORY', 'cn': '读传送门和故事', 'who': ['mireya']},
        {'key': 'REFS', 'label': 'CONCEPT ART · MOOD', 'cn': '清点参考图 · 定氛围', 'who': ['cici', 'diandian']},
        {'key': 'SCHEDULE', 'label': 'SCHEDULE', 'cn': '查排期', 'who': ['xiaoshan']},
    ],
}


def _clean(s, n=110):
    s = re.sub(r'\s+', ' ', str(s or '')).strip()
    return s if len(s) <= n else s[:n - 1] + '…'


def save(res):
    os.makedirs(OUT, exist_ok=True)
    for name in (res['sid'] + '.json', f"last-{res['kind']}.json", 'last.json'):
        p = os.path.join(OUT, name)
        with open(p + '.tmp', 'w', encoding='utf-8') as f:
            json.dump(res, f, ensure_ascii=False)
        os.replace(p + '.tmp', p)
    return os.path.join(OUT, res['sid'] + '.json')


def load(sid):
    sid = str(sid or '')
    if sid in ('last', 'last-status', 'last-build', 'last-planet'):
        name = sid + '.json'
    elif re.fullmatch(r'gm_[0-9a-f]{8}', sid):
        name = sid + '.json'
    else:
        return None
    try:
        return json.load(open(os.path.join(OUT, name), encoding='utf-8'))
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
    fd = _lock()
    if fd is not None:
        fcntl.flock(fd, fcntl.LOCK_UN); os.close(fd)
        return None
    try:
        return json.load(open(RUN_F))
    except Exception:
        return {'sid': '?', 'kind': '?'}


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


# ---------------------------------------------------------------- 一次命令
def run(kind, arg='', by='camera', echo=None, sid=None, fast=False):
    """kind = status | build | planet。by：camera = Evan 在命令栏打的；dodo = 办公室里的 Dodo 用 game 命令。返回结果 dict（失败 ok=False）。"""
    if kind not in STAGES:
        return {'ok': False, 'err': f'unknown command {kind}'}
    fd = _lock()
    if fd is None:
        return {'ok': False, 'err': 'busy', 'cur': running()}
    sid = sid or 'gm_' + uuid.uuid4().hex[:8]
    t0 = time.time()
    ev = lambda **kw: A.emit_event({'sid': sid, 'kind': kind, **kw})
    S = STAGES[kind]
    state = {'i': -1, 't': t0}

    def line(who, s, k='out'):
        s = _clean(s)
        ev(k='game_line', who=who, s=s, kind=k)
        if echo:
            echo(s)

    def stage(i, msg=''):
        if state['i'] >= 0 and not fast:   # 上一段至少演 STAGE_MIN 秒
            w = STAGE_MIN - (time.time() - state['t'])
            if w > 0:
                time.sleep(w)
        state.update(i=i, t=time.time())
        x = S[i]
        _setrun({'sid': sid, 'kind': kind, 'arg': arg, 'start': int(t0 * 1000), 'stage': i})
        ev(k='game_stage', i=i, key=x['key'], label=x['label'], cn=x['cn'], who=x['who'], msg=_clean(msg, 60), arg=arg)
        if echo:
            echo(f"▶ {x['label']} · {x['cn']}")
        if not fast:
            time.sleep(.6)

    def tick(n=.35):
        if not fast:
            time.sleep(n)

    try:
        _setrun({'sid': sid, 'kind': kind, 'arg': arg, 'start': int(t0 * 1000), 'stage': -1})
        ev(k='game_start', arg=arg, by=by, text=_clean(f"/{kind} {arg}".strip(), 40), stages=[{k_: x[k_] for k_ in ('key', 'label', 'cn', 'who')} for x in S])
        if not os.path.isdir(os.path.join(REPO, '.git')):
            raise RuntimeError('游戏版还没配置：在 ~/.ai-office/config.json 填 game_repo（你的游戏 git 仓库，见 README）')
        res = {'sid': sid, 'kind': kind, 'arg': arg, 'ok': True, 'ts': int(time.time() * 1000), 'date': datetime.datetime.now().strftime('%Y-%m-%d %H:%M'), 'repo': REPO.replace(os.path.expanduser('~'), '~'), 'by': by}
        if kind == 'status':
            stage(0, 'git log')
            br = git('rev-parse', '--abbrev-ref', 'HEAD').strip() or NONE
            total = int(git('rev-list', '--count', 'HEAD').strip() or 0)
            branches = [b.strip(' *') for b in git('branch', '--format=%(refname:short)').splitlines() if b.strip()]
            line('eva', f'$ git rev-parse --abbrev-ref HEAD → {br}', 'tool'); tick()
            line('eva', f'branches: {", ".join(branches) or NONE} · {total} commits', 'out'); tick()
            rc = commits(12)
            for c in rc:
                line('eva', f"{c['h']}  {c['d']}  {c['s']}", 'out'); tick(.22)
            first = (git('log', '--reverse', '--date=format:%Y-%m-%d', '--format=%ad').splitlines() or [''])[0]   # 第一个提交的日期（--reverse 配 --max-count 会先截再倒，所以不用它）
            stage(1, 'files by area')
            line('cici', '$ git log --name-only → classify paths', 'tool'); tick()
            files, per = area_counts()
            for k_, n_ in (('code', 'C# / gameplay'), ('art', 'art · Blender · models'), ('docs', 'docs'), ('other', 'other')):
                line('cici', f'{n_:<22} {per[k_]:>3} commits · {files[k_]:>4} files', 'out'); tick(.25)
            st = git('status', '--porcelain', '--untracked-files=normal').splitlines()
            dirty = len([x for x in st if not x.startswith('??')]); untracked = len([x for x in st if x.startswith('??')])
            line('cici', f'working tree: {dirty} modified · {untracked} untracked (not touched)', 'out'); tick()
            stage(2, 'docs/万象星域/00 §5')
            line('xiaoshan', '$ read docs/万象星域/00-世界观与总方案-v1.0.md §5', 'tool'); tick()
            ms = milestones()
            for m in ms:
                d = '' if m['days'] is None else (f" · {m['days']} days left" if m['days'] >= 0 else f" · {-m['days']} days ago")
                line('xiaoshan', f"{'✓' if m['done'] else '○'} {m['key']} {m['name']} · {m['date']}{d}", 'out'); tick(.3)
            nx = next((m for m in ms if not m['done'] and m['days'] is not None), None)
            stage(3, 'progress card')
            line('dodo', f"{br} · HEAD {rc[0]['h'] if rc else NONE} · {total} commits", 'out')
            if nx:
                line('dodo', f"next: {nx['key']} {nx['name']} · {nx['date']} · {nx['days']} days", 'out')
            res.update(branch=br, branches=branches, total=total, first=first, recent=rc, files=files, per=per, dirty=dirty, untracked=untracked, milestones=ms, next=nx,
                       title=f'项目进度 · {br}', label=f"{nx['key']} · {nx['days']} days" if nx else f'{total} commits',
                       one=f"{total} 个提交（最近一次 {rc[0]['d'] if rc else NONE}：{rc[0]['s'] if rc else NONE}）" + (f"；下一个里程碑 {nx['key']} {nx['name']}（{nx['date']}），还有 {nx['days']} 天" if nx else ''))
        elif kind == 'build':
            stage(0, 'find .app')
            line('bully', '…zzz… huh? builds? on it.', 'think'); tick()
            line('bully', '$ find ~/Desktop ~/我的游戏/Galaxy/Builds -name "*.app" (read-only, no build)', 'tool'); tick()
            A_ = apps()
            for a in A_:
                line('bully', f"{a['name']} · {a['size_mb']} MB · {a['when']} · v{a['ver']}", 'out'); tick(.3)
            if not A_:
                line('bully', 'no .app found', 'error')
            stage(1, 'tour_report.txt')
            qa = qa_report()
            line('grey', f"$ cat {qa['file']} ({qa['when']})", 'tool'); tick()
            for ln in qa['lines'][:10]:
                line('grey', ln, 'out'); tick(.25)
            fps = re.search(r'avgFps=([\d.]+)', ' '.join(qa['lines']))
            stage(2, 'commits since build')
            a0 = A_[0] if A_ else None
            since = commits(200, since=datetime.datetime.fromtimestamp(a0['mtime']).isoformat()) if a0 else []
            line('xiaoshan', f"$ git log --since=\"{a0['when'] if a0 else '?'}\"", 'tool'); tick()
            for c in since[:10]:
                line('xiaoshan', f"{c['h']}  {c['d']}  {c['s']}", 'out'); tick(.22)
            line('xiaoshan', f'{len(since)} commits after the latest build', 'out')
            res.update(apps=A_, latest=a0, qa=qa, avg_fps=float(fps.group(1)) if fps else None, since=since,
                       title=f"构建检查 · {a0['name'] if a0 else '没有 .app'}", label=f"{a0['size_mb']} MB · {a0['when']}" if a0 else NONE,
                       one=(f"最新的包是 {a0['name']}（{a0['size_mb']} MB，{a0['when']}）；之后又有 {len(since)} 个提交没进包" if a0 else '没找到打好的 .app') + (f"；上次游览自测平均 {fps.group(1)} fps" if fps else ''))
        else:   # planet
            stage(0, '00 §2 planet table')
            line('size', '$ read docs/万象星域/00-世界观与总方案-v1.0.md §2', 'tool'); tick()
            p = find_planet(arg)
            if not p:
                names = ' · '.join(f"{x['no']} {x['name']}" for x in planets())
                line('size', f'not found: “{arg or "?"}” — planets: {names}', 'error')
                raise LookupError(f'没有这颗星：{arg or "（没写名字）"}。总纲里有：{names}')
            for k_, n_ in (('name', 'PLANET'), ('tag', 'ROLE'), ('type', 'GAME TYPE'), ('loop', 'CORE LOOP'), ('collect', 'COLLECT'), ('ability', 'ABILITY'), ('reuse', 'REUSE')):
                if p[k_]:
                    line('size', f'{n_}: {p[k_]}', 'out'); tick(.3)
            stage(1, '§3 portal rule')
            pr = portal_rule(p)
            line('mireya', '$ read §3 七重封印 · 传送门规则', 'tool'); tick()
            line('mireya', f"PORTAL: {pr['portal']}", 'out'); tick()
            line('mireya', f"ORDER: {pr['order']}", 'out'); tick()
            stage(2, 'ref/')
            refs = ref_art(p)
            line('cici', f'$ ls docs/万象星域/ref → {len(refs)} reference images', 'tool'); tick()
            for r in refs[:8]:
                line('cici', r, 'out'); tick(.2)
            if not refs:
                line('cici', 'no concept art for this planet yet', 'out')
            line('diandian', f"mood brief = game type: {p['type']}", 'out'); tick()
            stage(3, '§5 schedule')
            ms = milestones()
            ph = [m for m in ms if p['key'] in (m['name'] + m['deliver'])]
            line('xiaoshan', '$ grep §5 for this planet', 'tool'); tick()
            for m in ph:
                line('xiaoshan', f"{m['key']} {m['name']} · {m['date']}" + ('' if m['days'] is None else f" · {m['days']} days"), 'out'); tick(.25)
            if not ph:
                line('xiaoshan', 'not scheduled yet (P4+: one planet ≈ 3 months)', 'out')
            res.update(planet=p, portal=pr['portal'], order=pr['order'], refs=refs, phases=ph, all=[{'no': x['no'], 'key': x['key'], 'name': x['name']} for x in planets()],
                       title=f"星球设定 · {p['name']}", label=f"{p['no']} · {p['tag'] or p['type'][:16]}",
                       one=f"{p['name']}：{p['type']}；核心能力 {p['ability']}")
        res['ms'] = int((time.time() - t0) * 1000)
        res['file'] = save(res)
        _SNAP['v'] = None
        if not fast:
            w = STAGE_MIN - (time.time() - state['t'])
            if w > 0:
                time.sleep(w)
        ev(k='game_done', ok=True, title=res['title'], label=res['label'], one=_clean(res['one'], 160), ms=res['ms'], arg=arg)
        return res
    except Exception as e:
        ev(k='game_done', ok=False, err=_clean(str(e), 160), ms=int((time.time() - t0) * 1000), arg=arg)
        return {'sid': sid, 'kind': kind, 'arg': arg, 'ok': False, 'err': str(e)}
    finally:
        _setrun(None)
        fcntl.flock(fd, fcntl.LOCK_UN); os.close(fd)


def start_async(kind, arg='', by='camera'):
    if running() is not None:
        return None
    sid = 'gm_' + uuid.uuid4().hex[:8]
    threading.Thread(target=run, args=(kind, arg), kwargs={'by': by, 'sid': sid}, daemon=True).start()
    return sid


# ---------------------------------------------------------------- 命令行
def _md(r):
    if not r.get('ok'):
        return f"失败：{r.get('err')}"
    out = [f"## {r['title']} · {r['label']}", r['one']]
    if r['kind'] == 'status':
        out.append(f"分支 {r['branch']}（{', '.join(r['branches'])}）· {r['total']} 个提交 · 工作区 {r['dirty']} 改动 / {r['untracked']} 未跟踪（只读，没碰）")
        out.append('最近提交：' + '；'.join(f"{c['h']} {c['d']} {c['s']}" for c in r['recent'][:6]))
        out.append('各区：' + ' · '.join(f"{k} {r['per'][k]} 次提交" for k in ('code', 'art', 'docs', 'other')))
        out.append('里程碑：' + '；'.join(f"{'✓' if m['done'] else '○'} {m['key']} {m['name']} {m['date']}" + ('' if m['days'] is None or m['done'] else f"（{m['days']} 天）") for m in r['milestones']))
    elif r['kind'] == 'build':
        for a in r['apps']:
            out.append(f"- {a['path']} · {a['size_mb']} MB · {a['when']} · v{a['ver']} · {a['bid']}")
        out.append(f"自测报告 {r['qa']['file']}（{r['qa']['when']}）：" + ' / '.join(r['qa']['lines'][:4]))
        out.append(f"构建之后的提交 {len(r['since'])} 个：" + '；'.join(f"{c['h']} {c['s']}" for c in r['since'][:6]))
    else:
        p = r['planet']
        out += [f"玩法类型：{p['type']}", f"核心循环：{p['loop']}", f"独特收集：{p['collect']}", f"核心能力：{p['ability']}", f"复用：{p['reuse']}", f"传送门：{r['portal']}",
                f"参考图 {len(r['refs'])} 张" + ('：' + '、'.join(r['refs'][:5]) if r['refs'] else ''), '排期：' + ('；'.join(f"{m['key']} {m['name']} {m['date']}" for m in r['phases']) or '还没排（P4+ 每颗约 3 个月）')]
    out.append(f"（只读 {r['repo']}，没改仓库、没跑 Unity。完整结果：{r['file']}）")
    return '\n'.join(out)


def main(argv):
    import argparse
    ap = argparse.ArgumentParser(prog='game', description='Dodo Interactive：只读查看《万象星域》项目（~/我的游戏）。status = 项目进度；build = 最近一次打包的 .app（不构建）；planet 名字 = 星球设定卡。')
    ap.add_argument('cmd', choices=['status', 'build', 'planet', 'state'], help='status | build | planet | state（只打印快照，不演）')
    ap.add_argument('arg', nargs='*', help='planet 的名字：血月 / 丧尸 / 恐龙 / 机械 / 真菌 / 末日 / 巨构 / 万妖（英文也认：bloodmoon / zombie / dino …）')
    ap.add_argument('--json', action='store_true', help='输出完整 JSON')
    ap.add_argument('--fast', action='store_true', help='不等演出（办公室里一闪而过）')
    ap.add_argument('--by', default='dodo', help=argparse.SUPPRESS)
    a = ap.parse_args(argv)
    if a.cmd == 'state':
        print(json.dumps(snapshot(True), ensure_ascii=False, indent=1))
        return 0
    arg = ' '.join(a.arg).strip()
    if a.cmd == 'planet' and not arg:
        print('写上星球名字：' + ' · '.join(f"{p['no']} {p['name']}" for p in planets()), file=sys.stderr)
        return 2
    r = run(a.cmd, arg, by=a.by, echo=None if a.json else (lambda s: print('  ' + s, flush=True)), fast=a.fast)
    if r.get('err') == 'busy':
        print('办公室里正在跑另一条游戏命令，等它做完再来。', file=sys.stderr)
        return 3
    print(json.dumps(r, ensure_ascii=False, indent=1) if a.json else _md(r))
    return 0 if r.get('ok') else 1


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
