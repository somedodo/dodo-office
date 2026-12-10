#!/usr/bin/env python3
# spacedesk.py — 太空团队（Dodo Orbital）的「任务控制台」：查公开的太空数据，办公室里飞控和宇航员把过程演出来，最后出一张卡。
#
# 只读公开接口，全部免费、不要 key、不带任何个人信息（只发一个通用的 User-Agent）：
#   wheretheiss.at        国际空间站此刻的经纬度 / 高度 / 速度 + 未来 90 分钟的地面轨迹
#   The Space Devs (LL2)  近期发射日程、此刻在太空里的人（免费档每小时 15 次 → 这里缓存 10 分钟）
#   NASA/JPL SSD API      近地小行星掠过（CAD）、单个小天体的轨道和物理参数（SBDB）
#   NOAA SWPC             行星际 Kp 指数、太阳风速度、极光预报
# 数据原样给；查不到就写「无数据」，不编。
#
# 四条命令（命令栏 /iss /launch /neo /sun；命令行 space iss|launch|neo|sun）：
#   iss             空间站在哪：经纬度、高度、速度、白天还是黑夜、在哪个国家上空 / 海上、未来 90 分钟地面轨迹、此刻在太空里的人
#   launch          近期发射：接下来 6 次发射的火箭、任务、发射场、状态、倒计时
#   neo [名字]       近地小行星：未来 30 天掠过地球最近的几颗（距离按月球距离 LD 换算）；带名字（Apophis / 99942）就查这一颗的轨道卡
#   sun             太空天气：过去 24 小时 Kp 指数、此刻太阳风速度、NOAA 地磁暴等级、极光最强的位置
#
# 流程和游戏工作室的 gamedesk.py 一样：run() 一段一段做，每段写 space_stage（对应的人跑回工位敲键盘）、每条真实数据写 space_line（滚到那个人的屏上），
# 完成后存 <数据目录>/space/<sid>.json，写 space_done（最后一棒朝镜头掷纸飞机 → 卡片）。每段至少演 STAGE_MIN 秒（命令行 --fast 不等）。
import concurrent.futures as CF, datetime, fcntl, json, math, os, re, sys, threading, time, urllib.parse, urllib.request, uuid

HERE = os.path.dirname(os.path.realpath(__file__))
sys.path.insert(0, HERE)
import aiworkers as A  # noqa: E402  （emit_event：写 events.jsonl；TEST 标记；CMD_DATA）

OUT = os.path.join(A.CMD_DATA, 'space')
LOCK_F = os.path.join(OUT, '.lock')
RUN_F = os.path.join(OUT, 'running.json')
STAGE_MIN = float(os.environ.get('SPACEDESK_STAGE_MIN') or 3.0)
UA = 'dodo-office/1.0 (open-source AI office; +https://github.com)'
NONE = '无数据'
LD_KM = 384400.0
AU_KM = 149597870.7

# ---------------------------------------------------------------- 认命令
_CMD = re.compile(r'^\s*/?\s*(iss|station|空间站|launch|launches|发射|neo|asteroid|asteroids|小行星|sun|weather|space-?weather|太空天气|太阳)(?=\s|$)\s*(.*)$', re.I)
_ALIAS = {'station': 'iss', '空间站': 'iss', 'launches': 'launch', '发射': 'launch', 'asteroid': 'neo', 'asteroids': 'neo', '小行星': 'neo',
          'weather': 'sun', 'spaceweather': 'sun', 'space-weather': 'sun', '太空天气': 'sun', '太阳': 'sun'}


def parse(text):
    """'/iss' → ('iss', '')；'/neo apophis' → ('neo', 'apophis')；认不出 → None"""
    m = _CMD.match(str(text or '').strip())
    if not m:
        return None
    k = m.group(1).lower()
    return (_ALIAS.get(k, k), m.group(2).strip()[:40])


# ---------------------------------------------------------------- 取数据（带缓存）
_CACHE, _CL = {}, threading.Lock()


def get(url, ttl=60, timeout=12):
    with _CL:
        c = _CACHE.get(url)
        if c and time.time() - c[0] < ttl:
            return c[1]
    req = urllib.request.Request(url, headers={'User-Agent': UA, 'Accept': 'application/json'})
    for k in range(3):   # 公开接口偶尔握手超时：重试两次
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r:
                v = json.loads(r.read().decode('utf-8'))
            break
        except (OSError, ValueError):
            if k == 2:
                raise
            time.sleep(1 + k)
    with _CL:
        _CACHE[url] = (time.time(), v)
    return v


def _clean(s, n=110):
    s = re.sub(r'\s+', ' ', str(s or '')).strip()
    return s if len(s) <= n else s[:n - 1] + '…'


def _f(x, d=None):
    try:
        return float(x)
    except (TypeError, ValueError):
        return d


def _iso(ts):
    return datetime.datetime.fromtimestamp(ts, datetime.timezone.utc).strftime('%Y-%m-%d %H:%M UTC')


def _until(iso):
    try:
        t = datetime.datetime.fromisoformat(str(iso).replace('Z', '+00:00')).timestamp()
    except ValueError:
        return None
    return int(t - time.time())


def _dur(s):
    if s is None:
        return '—'
    neg, s = s < 0, abs(int(s))
    d, h, m = s // 86400, s % 86400 // 3600, s % 3600 // 60
    out = (f'{d}d {h:02d}h' if d else f'{h}h {m:02d}m' if h else f'{m}m')
    return ('T+' if neg else 'T−') + out


# ---------------------------------------------------------------- 各条命令的数据
def iss_fix(minutes=90, step=10):
    """一次请求拿到「此刻 + 未来 minutes 分钟」的位置（wheretheiss.at 很慢，一次要 5–10 秒，所以只请求一次；一次最多 10 个时间戳）"""
    t0 = int(time.time())
    ts = [t0 + i * step * 60 for i in range(0, minutes // step + 1)][:10]
    j = get('https://api.wheretheiss.at/v1/satellites/25544/positions?' + urllib.parse.urlencode({'timestamps': ','.join(map(str, ts)), 'units': 'kilometers'}), ttl=5, timeout=25)
    q = j[0]
    now = {'lat': round(q['latitude'], 3), 'lon': round(q['longitude'], 3), 'alt_km': round(q['altitude'], 1), 'v_kmh': round(q['velocity']),
           'vis': q.get('visibility') or '', 'ts': q.get('timestamp'), 'footprint_km': round(q.get('footprint') or 0)}
    tr = [{'t': x['timestamp'], 'lat': round(x['latitude'], 2), 'lon': round(x['longitude'], 2), 'vis': x.get('visibility') or ''} for x in j[1:]]
    return now, tr


def where(lat, lon):
    try:
        j = get(f'https://api.wheretheiss.at/v1/coordinates/{lat:.3f},{lon:.3f}', ttl=30)
        cc, tz = j.get('country_code') or '', j.get('timezone_id') or ''
        if cc and cc != '??':
            return f'over {cc}' + (f' · {tz}' if tz else ''), f'{cc} 上空'
    except Exception:
        pass
    return 'over the ocean', '海洋上空'


_NOT_PEOPLE = {'starman', 'laika'}   # LL2 把特斯拉跑车上的假人和 1957 年的小狗也算「在太空」——不是活人，去掉


def people():
    j = get('https://ll.thespacedevs.com/2.3.0/astronauts/?in_space=true&mode=list&limit=40', ttl=600)
    out = []
    for a in j.get('results') or []:
        if (a.get('name') or '').lower() in _NOT_PEOPLE:
            continue
        ag = (a.get('agency') or {}).get('abbrev') or ''
        out.append({'name': a.get('name') or '?', 'agency': ag, 'craft': 'Tiangong' if ag == 'CNSA' else 'ISS'})
    return out


def launches(n=6):
    j = get(f'https://ll.thespacedevs.com/2.3.0/launches/upcoming/?limit={n + 4}&mode=normal&hide_recent_previous=true', ttl=600)
    out = []
    for x in j.get('results') or []:
        st = x.get('status') or {}
        if st.get('abbrev') in ('Success', 'Failure', 'Partial Failure'):
            continue
        rk = ((x.get('rocket') or {}).get('configuration') or {}).get('full_name') or (x.get('name') or '').split('|')[0].strip()
        ms = x.get('mission') or {}
        pad = x.get('pad') or {}
        out.append({'name': x.get('name') or '?', 'rocket': rk, 'mission': ms.get('name') or (x.get('name') or '').split('|')[-1].strip(),
                    'orbit': (ms.get('orbit') or {}).get('abbrev') or '', 'desc': _clean(ms.get('description') or '', 220),
                    'lsp': (x.get('launch_service_provider') or {}).get('name') or '', 'pad': pad.get('name') or '', 'site': (pad.get('location') or {}).get('name') or '',
                    'net': x.get('net') or '', 'status': st.get('abbrev') or '', 'status_name': st.get('name') or '', 'precision': (x.get('net_precision') or {}).get('name') or '',
                    'in_s': _until(x.get('net')), 'img': ((x.get('image') or {}).get('thumbnail_url') or '')})
        if len(out) >= n:
            break
    return out


def h_to_d(h):
    """绝对星等 H → 直径范围（米），反照率 0.25–0.05（公式 D = 1329 km / √p · 10^(−H/5)）"""
    if h is None:
        return None
    return [round(1329e3 / math.sqrt(p) * 10 ** (-h / 5)) for p in (.25, .05)]


def neo_close(days=30, n=8):
    j = get(f'https://ssd-api.jpl.nasa.gov/cad.api?dist-max=0.05&date-min=now&date-max=%2B{days}&sort=dist&diameter=true', ttl=1800)
    F = j.get('fields') or []
    out = []
    now = time.time()
    for row in j.get('data') or []:
        r = dict(zip(F, row))
        jd = _f(r.get('jd'))
        if jd is not None and (jd - 2440587.5) * 86400 < now - 600:   # CAD 的 date-min=now 只精确到天：今天已经飞过去的去掉
            continue
        if len(out) >= n:
            break
        au, h = _f(r.get('dist')), _f(r.get('h'))
        out.append({'des': r.get('des'), 'date': r.get('cd'), 'au': au, 'ld': round(au * AU_KM / LD_KM, 2) if au else None, 'km': round(au * AU_KM) if au else None,
                    'v_kms': round(_f(r.get('v_rel'), 0), 1), 'h': h, 'd_m': h_to_d(h), 'diam_km': _f(r.get('diameter'))})
    return out, int(j.get('count') or 0)


def sbdb(q):
    j = get('https://ssd-api.jpl.nasa.gov/sbdb.api?' + urllib.parse.urlencode({'sstr': q, 'phys-par': 1, 'ca-data': 1, 'ca-body': 'Earth'}), ttl=3600)
    if 'object' not in j:
        lst = j.get('list') or []
        return {'found': False, 'q': q, 'msg': j.get('message') or NONE, 'matches': [x.get('name') for x in lst[:8]]}
    o, orb = j['object'], j.get('orbit') or {}
    el = {e['name']: e.get('value') for e in orb.get('elements') or []}
    ph = {p['name']: p.get('value') for p in j.get('phys_par') or []}
    now = time.time()
    ca = []
    for r in (j.get('ca_data') or []):
        jd = _f(r.get('jd'))
        if jd is None:
            continue
        t = (jd - 2440587.5) * 86400
        if t >= now - 86400:
            au = _f(r.get('dist'))
            ca.append({'date': r.get('cd'), 'ld': round(au * AU_KM / LD_KM, 2) if au else None, 'km': round(au * AU_KM) if au else None, 'v_kms': round(_f(r.get('v_rel'), 0), 1)})
        if len(ca) >= 5:
            break
    h = _f(ph.get('H'))
    return {'found': True, 'name': o.get('fullname') or q, 'kind': o.get('kind') or '', 'neo': bool(o.get('neo')), 'pha': bool(o.get('pha')), 'class': (o.get('orbit_class') or {}).get('name') or '',
            'a_au': _f(el.get('a')), 'e': _f(el.get('e')), 'i_deg': _f(el.get('i')), 'per_d': _f(el.get('per')), 'moid_au': _f(orb.get('moid')),
            'h': h, 'diam_km': _f(ph.get('diameter')), 'd_m': h_to_d(h), 'albedo': _f(ph.get('albedo')), 'rot_h': _f(ph.get('rot_per')),
            'first_obs': orb.get('first_obs') or '', 'last_obs': orb.get('last_obs') or '', 'n_obs': orb.get('n_obs_used'), 'ca': ca}


def kp_24h():
    j = get('https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json', ttl=300)
    rows = []
    for r in j[-8:]:
        if isinstance(r, dict):
            rows.append({'t': r.get('time_tag'), 'kp': _f(r.get('Kp'))})
        elif isinstance(r, list) and r and r[0] != 'time_tag':   # 老格式：第一行是表头
            rows.append({'t': r[0], 'kp': _f(r[1])})
    return rows


def g_scale(kp):
    if kp is None:
        return 'G?', NONE
    for lim, g, cn in ((9, 'G5', '极端地磁暴'), (8, 'G4', '严重地磁暴'), (7, 'G3', '强地磁暴'), (6, 'G2', '中等地磁暴'), (5, 'G1', '小地磁暴')):
        if kp >= lim:
            return g, cn
    return 'G0', '平静，没有地磁暴'


def wind():
    j = get('https://services.swpc.noaa.gov/products/summary/solar-wind-speed.json', ttl=120)
    r = j[0] if isinstance(j, list) and j else j
    return {'kms': _f((r or {}).get('proton_speed')), 't': (r or {}).get('time_tag')}


def aurora():
    j = get('https://services.swpc.noaa.gov/json/ovation_aurora_latest.json', ttl=600)
    best = {'N': (0, 0, 0), 'S': (0, 0, 0)}
    for lon, lat, v in j.get('coordinates') or []:
        k = 'N' if lat > 0 else 'S'
        if v > best[k][2]:
            best[k] = (lon if lon <= 180 else lon - 360, lat, v)
    return {'forecast': j.get('Forecast Time') or '', 'north': {'lon': best['N'][0], 'lat': best['N'][1], 'p': best['N'][2]}, 'south': {'lon': best['S'][0], 'lat': best['S'][1], 'p': best['S'][2]}}


# ---------------------------------------------------------------- 演出分段
STAGES = {
    'iss': [
        {'key': 'TRACK', 'label': 'TRACKING', 'cn': '地面站捕获空间站', 'who': ['bully']},
        {'key': 'ORBIT', 'label': 'GROUND TRACK', 'cn': '算未来 90 分钟地面轨迹', 'who': ['cici']},
        {'key': 'GNC', 'label': 'STATE VECTOR', 'cn': '核对高度速度、昼夜', 'who': ['eva']},
        {'key': 'CREW', 'label': 'CREW ROSTER', 'cn': '点名：谁在太空里', 'who': ['mireya']},
        {'key': 'LOG', 'label': 'MISSION LOG', 'cn': '写进任务日志', 'who': ['xiaoshan']},
    ],
    'launch': [
        {'key': 'PROBES', 'label': 'MANIFEST', 'cn': '拉发射日程', 'who': ['orbs']},
        {'key': 'RANGE', 'label': 'GO / NO-GO', 'cn': '核对每次发射的状态', 'who': ['grey']},
        {'key': 'COMMS', 'label': 'COUNTDOWN', 'cn': '报倒计时', 'who': ['diandian']},
        {'key': 'LOG', 'label': 'MISSION LOG', 'cn': '写进任务日志', 'who': ['xiaoshan']},
    ],
    'neo': [
        {'key': 'TRACK', 'label': 'RADAR SWEEP', 'cn': '查近地天体数据库', 'who': ['bully']},
        {'key': 'ORBIT', 'label': 'MISS DISTANCE', 'cn': '换算掠过距离', 'who': ['cici']},
        {'key': 'SCIENCE', 'label': 'SIZE ESTIMATE', 'cn': '估大小', 'who': ['size']},
        {'key': 'RANGE', 'label': 'HAZARD CHECK', 'cn': '危险评估', 'who': ['grey']},
        {'key': 'LOG', 'label': 'MISSION LOG', 'cn': '写进任务日志', 'who': ['xiaoshan']},
    ],
    'sun': [
        {'key': 'SCIENCE', 'label': 'Kp INDEX', 'cn': '读地磁 Kp 指数', 'who': ['size']},
        {'key': 'COMMS', 'label': 'SOLAR WIND', 'cn': '听太阳风', 'who': ['diandian']},
        {'key': 'GNC', 'label': 'AURORA OVAL', 'cn': '找极光最强处', 'who': ['eva']},
        {'key': 'RANGE', 'label': 'STORM SCALE', 'cn': '定地磁暴等级', 'who': ['grey']},
        {'key': 'LOG', 'label': 'MISSION LOG', 'cn': '写进任务日志', 'who': ['xiaoshan']},
    ],
}
KIND_CN = {'iss': '空间站在哪', 'launch': '近期发射', 'neo': '近地小行星', 'sun': '太空天气'}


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
    if not (sid in ('last',) or re.fullmatch(r'last-(iss|launch|neo|sun)', sid) or re.fullmatch(r'sp_[0-9a-f]{8}', sid)):
        return None
    try:
        return json.load(open(os.path.join(OUT, sid + '.json'), encoding='utf-8'))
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
    """kind = iss | launch | neo | sun。by：camera = 在命令栏打的；dodo = 办公室里的 Dodo 用 space 命令。返回结果 dict（失败 ok=False）。"""
    if kind not in STAGES:
        return {'ok': False, 'err': f'unknown command {kind}'}
    fd = _lock()
    if fd is None:
        return {'ok': False, 'err': 'busy', 'cur': running()}
    sid = sid or 'sp_' + uuid.uuid4().hex[:8]
    t0 = time.time()
    ev = lambda **kw: A.emit_event({'sid': sid, 'kind': kind, **kw})
    S = STAGES[kind]
    state = {'i': -1, 't': t0}

    def line(who, s, k='out'):
        s = _clean(s)
        ev(k='space_line', who=who, s=s, kind=k)
        if echo:
            echo(s)

    def stage(i, msg=''):
        if state['i'] >= 0 and not fast:
            w = STAGE_MIN - (time.time() - state['t'])
            if w > 0:
                time.sleep(w)
        state.update(i=i, t=time.time())
        x = S[i]
        _setrun({'sid': sid, 'kind': kind, 'arg': arg, 'start': int(t0 * 1000), 'stage': i})
        ev(k='space_stage', i=i, key=x['key'], label=x['label'], cn=x['cn'], who=x['who'], msg=_clean(msg, 60), arg=arg)
        if echo:
            echo(f"▶ {x['label']} · {x['cn']}")
        if not fast:
            time.sleep(.5)

    def tick(n=.3):
        if not fast:
            time.sleep(n)

    try:
        _setrun({'sid': sid, 'kind': kind, 'arg': arg, 'start': int(t0 * 1000), 'stage': -1})
        ev(k='space_start', arg=arg, by=by, text=_clean(f"/{kind} {arg}".strip(), 40), stages=[{k_: x[k_] for k_ in ('key', 'label', 'cn', 'who')} for x in S])
        res = {'sid': sid, 'kind': kind, 'arg': arg, 'ok': True, 'ts': int(time.time() * 1000), 'date': datetime.datetime.now().strftime('%Y-%m-%d %H:%M'), 'by': by, 'src': []}
        if kind == 'iss':
            stage(0, 'AOS')
            line('bully', '$ GET api.wheretheiss.at/v1/satellites/25544', 'tool')
            # wheretheiss.at 每次要 5–10 秒：位置+轨迹一次请求、再查在哪国上空；乘员（LL2）同时发；演出照常一段一段揭晓
            ex = CF.ThreadPoolExecutor(2)
            f_fix = ex.submit(lambda: (lambda nt: (nt, where(nt[0]['lat'], nt[0]['lon'])))(iss_fix()))
            f_ppl = ex.submit(people)
            ex.shutdown(wait=False)
            (p, tr), (over, over_cn) = f_fix.result(timeout=70); tick()
            line('bully', f"AOS · ISS (ZARYA) · lat {p['lat']:+.2f}  lon {p['lon']:+.2f}", 'out'); tick()
            stage(1, 'ground track')
            line('cici', f'$ propagate +90 min · {len(tr)} points', 'tool')
            tick()
            for q in tr[:6]:
                line('cici', f"{_iso(q['t'])[11:16]}Z  {q['lat']:+6.1f}  {q['lon']:+7.1f}  {q['vis']}", 'out'); tick(.2)
            stage(2, 'state vector')
            per = 2 * math.pi * math.sqrt(((6371 + p['alt_km']) * 1e3) ** 3 / 3.986004418e14) / 60
            line('eva', f"alt {p['alt_km']} km · v {p['v_kmh']:,} km/h · period {per:.1f} min", 'out'); tick()
            line('eva', f"{'☀ sunlit' if p['vis'] == 'daylight' else '☾ in Earth shadow' if p['vis'] == 'eclipsed' else p['vis']} · {over}", 'out'); tick()
            stage(3, 'crew roster')
            line('mireya', '$ GET ll.thespacedevs.com/2.3.0/astronauts?in_space=true', 'tool')
            try:
                ppl = f_ppl.result(timeout=40)
            except Exception as e:
                ppl = None
                line('mireya', f'roster unavailable: {_clean(e, 60)}', 'error')
            for a in (ppl or [])[:12]:
                line('mireya', f"{a['craft']:<9} {a['name']} · {a['agency']}", 'out'); tick(.18)
            stage(4, 'log')
            n_iss = sum(1 for a in ppl or [] if a['craft'] == 'ISS')
            line('xiaoshan', f"log: ISS {over} · {p['alt_km']} km · {len(ppl or [])} humans in orbit", 'out')
            res.update(now=p, track=tr, over=over, over_cn=over_cn, period_min=round(per, 1), people=ppl, src=['wheretheiss.at', 'The Space Devs (Launch Library 2)'],
                       title='空间站在哪 · ISS', label=f"{p['lat']:+.1f}°, {p['lon']:+.1f}° · {over}",
                       one=f"国际空间站此刻在 {over_cn}（{p['lat']:+.1f}°, {p['lon']:+.1f}°），高度 {p['alt_km']} km，时速 {p['v_kmh']:,} km，{'在阳光里' if p['vis'] == 'daylight' else '在地球阴影里'}；绕地球一圈约 {per:.0f} 分钟。"
                           + (f"此刻太空里一共 {len(ppl)} 个人（空间站上约 {n_iss} 人）。" if ppl else ''))
        elif kind == 'launch':
            stage(0, 'manifest')
            line('orbs', '$ GET ll.thespacedevs.com/2.3.0/launches/upcoming', 'tool')
            L = launches(6); tick()
            for x in L:
                line('orbs', f"{x['net'][:16].replace('T', ' ')}Z  {x['name']}", 'out'); tick(.2)
            stage(1, 'go/no-go')
            for x in L:
                line('grey', f"{x['status'] or '?':<5} {x['rocket']} · {x['site'] or x['pad']}", 'out'); tick(.2)
            stage(2, 'countdown')
            nx = next((x for x in L if (x['in_s'] or 0) > 0), L[0] if L else None)
            if nx:
                line('diandian', f"next: {nx['name']} · {_dur(nx['in_s'])} · {nx['status_name']}", 'out')
            stage(3, 'log')
            line('xiaoshan', f"log: {len(L)} launches on the manifest", 'out')
            if not L:
                raise RuntimeError('发射日程拉不到（The Space Devs 免费档每小时 15 次，过会儿再试）')
            res.update(launches=L, next=nx, src=['The Space Devs (Launch Library 2)'], title='近期发射 · Launch manifest',
                       label=f"next {_dur(nx['in_s']) if nx else '—'} · {nx['rocket'] if nx else ''}",
                       one=(f"下一次发射：{nx['name']}，{nx['site'] or nx['pad']}，{_dur(nx['in_s'])}（状态 {nx['status_name']}）。" if nx else '') + f"日程上接下来 {len(L)} 次。")
        elif kind == 'neo':
            if arg:
                stage(0, 'SBDB')
                line('bully', f'$ GET ssd-api.jpl.nasa.gov/sbdb.api?sstr={arg}', 'tool')
                o = sbdb(arg); tick()
                if not o['found']:
                    line('bully', f"no single match: {o['msg']}", 'error')
                    for mname in o['matches']:
                        line('bully', f'  · {mname}', 'out')
                    raise RuntimeError(f"JPL 小天体库里没找到唯一的「{arg}」" + (f"，可能是：{'、'.join(o['matches'][:5])}" if o['matches'] else ''))
                line('bully', f"{o['name']} · {o['class']} · NEO={'yes' if o['neo'] else 'no'} PHA={'yes' if o['pha'] else 'no'}", 'out'); tick()
                stage(1, 'orbit')
                line('cici', f"a {o['a_au']} au · e {o['e']} · i {o['i_deg']}° · P {o['per_d']} d · MOID {o['moid_au']} au", 'out'); tick()
                for c in o['ca'][:4]:
                    line('cici', f"CA {c['date']} · {c['ld']} LD · {c['v_kms']} km/s", 'out'); tick(.2)
                stage(2, 'size')
                dtxt = f"{o['diam_km'] * 1000:.0f} m (measured)" if o['diam_km'] else (f"~{o['d_m'][0]}–{o['d_m'][1]} m (from H={o['h']})" if o['d_m'] else NONE)
                line('size', f'diameter {dtxt}', 'out'); tick()
                dcn = f"{o['diam_km'] * 1000:.0f} 米（实测）" if o['diam_km'] else (f"约 {o['d_m'][0]}–{o['d_m'][1]} 米（按亮度估算）" if o['d_m'] else NONE)
                stage(3, 'hazard')
                moid_ld = round(o['moid_au'] * AU_KM / LD_KM, 2) if o['moid_au'] is not None else None
                line('grey', f"MOID {moid_ld} LD · {'potentially hazardous (watch list, not an impact forecast)' if o['pha'] else 'not on the PHA list'}", 'out'); tick()
                stage(4, 'log')
                line('xiaoshan', f"log: {o['name']} filed", 'out')
                res.update(obj=o, moid_ld=moid_ld, src=['NASA/JPL Small-Body Database API'], title=f"小天体档案 · {o['name']}", label=f"{o['class']} · {'PHA' if o['pha'] else 'non-PHA'}",
                           one=f"{o['name']}：{o['class']}，直径 {dcn}，和地球轨道最近距离 {moid_ld} 个月球距离。" + ('被列为「潜在危险小行星」——这只是观察名单，不等于会撞。' if o['pha'] else ''))
            else:
                stage(0, 'CAD')
                line('bully', '$ GET ssd-api.jpl.nasa.gov/cad.api?dist-max=0.05au&date-max=+30d', 'tool')
                L, total = neo_close(); tick()
                line('bully', f'{total} close approaches within 0.05 au (19.5 LD) in the next 30 days', 'out'); tick()
                stage(1, 'miss distance')
                for x in L:
                    line('cici', f"{x['des']:<10} {x['date']} · {x['ld']} LD · {x['v_kms']} km/s", 'out'); tick(.2)
                stage(2, 'size')
                for x in L[:5]:
                    d = f"{x['diam_km'] * 1000:.0f} m" if x['diam_km'] else (f"{x['d_m'][0]}–{x['d_m'][1]} m" if x['d_m'] else '?')
                    line('size', f"{x['des']}: H {x['h']} → {d}", 'out'); tick(.2)
                stage(3, 'hazard')
                inside = [x for x in L if x['ld'] is not None and x['ld'] < 1]
                line('grey', f"{len(inside)} pass inside the Moon's orbit · none of these is an impact", 'out'); tick()
                stage(4, 'log')
                c0 = L[0] if L else None
                line('xiaoshan', f"log: closest {c0['des']} at {c0['ld']} LD" if c0 else 'log: quiet month', 'out')
                res.update(list=L, total=total, inside_moon=len(inside), src=['NASA/JPL SBDB Close-Approach Data API'], title='近地小行星 · next 30 days',
                           label=f"closest {c0['des']} · {c0['ld']} LD" if c0 else 'quiet',
                           one=(f"未来 30 天最近的一颗是 {c0['des']}，{c0['date']} 掠过，距离 {c0['ld']} 个月球距离（约 {c0['km']:,} km）。" if c0 else '未来 30 天没有 0.05 au 以内的掠过。')
                               + f"共 {total} 次，其中 {len(inside)} 次比月球还近；都不会撞上。")
        elif kind == 'sun':
            stage(0, 'Kp')
            line('size', '$ GET services.swpc.noaa.gov/products/noaa-planetary-k-index.json', 'tool')
            kp = kp_24h(); tick()
            for r in kp:
                line('size', f"{(r['t'] or '')[5:16].replace('T', ' ')}  Kp {r['kp']}  {'█' * int(round(r['kp'] or 0))}", 'out'); tick(.18)
            stage(1, 'solar wind')
            w = wind()
            line('diandian', f"solar wind {w['kms']:.0f} km/s · {w['t']}" if w['kms'] else 'solar wind: ' + NONE, 'out'); tick()
            stage(2, 'aurora')
            au = aurora()
            line('eva', f"aurora N max {au['north']['p']}% @ {au['north']['lat']}°, {au['north']['lon']}° · S max {au['south']['p']}%", 'out'); tick()
            stage(3, 'storm scale')
            last = kp[-1]['kp'] if kp else None
            mx = max((r['kp'] or 0 for r in kp), default=None)
            g, gcn = g_scale(last)
            line('grey', f"now Kp {last} → NOAA {g} ({gcn}) · 24h max Kp {mx}", 'out'); tick()
            stage(4, 'log')
            line('xiaoshan', f'log: space weather {g}', 'out')
            res.update(kp=kp, kp_now=last, kp_max=mx, g=g, g_cn=gcn, wind=w, aurora=au, src=['NOAA Space Weather Prediction Center'], title='太空天气 · Space weather',
                       label=f"Kp {last} · {g}", one=f"此刻 Kp {last}，NOAA 等级 {g}（{gcn}）；太阳风 {w['kms']:.0f} km/s；北半球极光最强处约北纬 {au['north']['lat']}°。" if w['kms'] else f"此刻 Kp {last}，{g}（{gcn}）。")
        res['ms'] = int((time.time() - t0) * 1000)
        res['file'] = save(res)
        if not fast:
            w_ = STAGE_MIN - (time.time() - state['t'])
            if w_ > 0:
                time.sleep(w_)
        ev(k='space_done', ok=True, title=res['title'], label=res['label'], one=_clean(res['one'], 200), ms=res['ms'], arg=arg)
        return res
    except Exception as e:
        ev(k='space_done', ok=False, err=_clean(str(e), 160), ms=int((time.time() - t0) * 1000), arg=arg)
        return {'sid': sid, 'kind': kind, 'arg': arg, 'ok': False, 'err': str(e)}
    finally:
        _setrun(None)
        fcntl.flock(fd, fcntl.LOCK_UN); os.close(fd)


def start_async(kind, arg='', by='camera'):
    if running() is not None:
        return None
    sid = 'sp_' + uuid.uuid4().hex[:8]
    threading.Thread(target=run, args=(kind, arg), kwargs={'by': by, 'sid': sid}, daemon=True).start()
    return sid


def state():
    return {'running': running(), 'last': {k: load('last-' + k) for k in STAGES}}


# ---------------------------------------------------------------- 命令行
def main(argv):
    import argparse
    ap = argparse.ArgumentParser(prog='space', description='Dodo Orbital：查公开太空数据。iss = 空间站在哪；launch = 近期发射；neo [名字] = 近地小行星；sun = 太空天气。')
    ap.add_argument('cmd', choices=list(STAGES))
    ap.add_argument('arg', nargs='*')
    ap.add_argument('--json', action='store_true', help='输出完整 JSON')
    ap.add_argument('--fast', action='store_true', help='不等演出')
    ap.add_argument('--by', default='dodo', help=argparse.SUPPRESS)
    a = ap.parse_args(argv)
    r = run(a.cmd, ' '.join(a.arg).strip(), by=a.by, echo=None if a.json else (lambda s: print('  ' + s, flush=True)), fast=a.fast)
    if r.get('err') == 'busy':
        print('任务控制台正在跑另一条命令，等它做完再来。', file=sys.stderr)
        return 3
    if a.json:
        print(json.dumps(r, ensure_ascii=False, indent=1))
    else:
        print(f"## {r.get('title', '失败')} · {r.get('label', '')}\n{r.get('one') or r.get('err')}\n（数据来源：{'、'.join(r.get('src') or [])}；完整结果 {r.get('file', '—')}）")
    return 0 if r.get('ok') else 1


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
