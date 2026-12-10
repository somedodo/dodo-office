# quotes.py — 金融团队背墙「WATCHLIST」行情板的数据：Evan 常看的六个（2026-10-26）。
# 数据源：Yahoo Finance 公开图表接口（免费、无 key；美股实时成交价，指数实时）。服务器缓存 15 秒，页面怎么刷新都只打这么多次。
# 只读行情，不接券商、不下单。
import json, threading, time, urllib.request
from concurrent.futures import ThreadPoolExecutor

WATCH = [  # (Yahoo 代码, 屏幕上的名字, 中文名)
    ('^IXIC', 'NASDAQ', '纳斯达克'),
    ('^GSPC', 'S&P 500', '标普500'),
    ('SPCX', 'SPACEX', 'SpaceX'),
    ('MU', 'MICRON', '美光'),
    ('TSLA', 'TESLA', '特斯拉'),
    ('NVDA', 'NVIDIA', '英伟达'),
]
TTL = 15
_lock = threading.Lock()
_cache = {'ts': 0, 'v': None}


def _one(sym):
    url = f'https://query1.finance.yahoo.com/v8/finance/chart/{urllib.request.quote(sym)}?interval=5m&range=1d&includePrePost=true'
    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
    with urllib.request.urlopen(req, timeout=8) as r:
        d = json.load(r)
    res = d['chart']['result'][0]
    m = res['meta']
    ts = res.get('timestamp') or []
    cl = ((res.get('indicators') or {}).get('quote') or [{}])[0].get('close') or []
    per = m.get('currentTradingPeriod') or {}
    reg = per.get('regular') or {}
    now = time.time()
    if reg.get('start', 0) <= now < reg.get('end', 0):
        state = 'OPEN'
    elif (per.get('pre') or {}).get('start', 0) <= now < (per.get('pre') or {}).get('end', 0):
        state = 'PRE'
    elif (per.get('post') or {}).get('start', 0) <= now < (per.get('post') or {}).get('end', 0):
        state = 'POST'
    else:
        state = 'CLOSED'
    price = m.get('regularMarketPrice')
    prev = m.get('chartPreviousClose') or m.get('previousClose')
    # 盘中走势（只取正常交易时段那几根，给小折线用）
    spark = [round(c, 4) for t, c in zip(ts, cl) if c is not None and reg.get('start', 0) <= t < reg.get('end', 1e12)]
    ext = None   # 盘前 / 盘后：最后一根带价格的 K 线
    if state in ('PRE', 'POST'):
        for t, c in zip(reversed(ts), reversed(cl)):
            if c is not None:
                ext = round(c, 4)
                break
    return {'price': price, 'prev': prev, 'state': state, 'ext': ext, 'spark': spark[-80:], 'at': m.get('regularMarketTime'), 'cur': m.get('currency') or ''}


def snapshot():
    with _lock:
        if _cache['v'] and time.time() - _cache['ts'] < TTL:
            return _cache['v']
    def get(w):
        sym, name, cn = w
        try:
            q = _one(sym)
        except Exception as e:
            return {'sym': sym, 'name': name, 'cn': cn, 'err': str(e)[:80]}
        p, pv = q['price'], q['prev']
        q.update(sym=sym, name=name, cn=cn, chg=(p - pv) if p is not None and pv else None, pct=((p - pv) / pv * 100) if p is not None and pv else None)
        return q
    with ThreadPoolExecutor(6) as ex:
        rows = list(ex.map(get, WATCH))
    v = {'ts': int(time.time() * 1000), 'rows': rows, 'src': 'Yahoo Finance'}
    with _lock:
        old = _cache['v']
        if old and all(r.get('err') for r in rows):   # 全挂了就继续显示上一次的（页面会标 STALE）
            return dict(old, stale=True)
        _cache.update(ts=time.time(), v=v)
    return v


if __name__ == '__main__':
    for r in snapshot()['rows']:
        print(r['sym'], r.get('price'), r.get('pct') and round(r['pct'], 2), r.get('state'), len(r.get('spark') or []), r.get('err', ''))
