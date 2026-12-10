#!/usr/bin/env python3
# genedesk.py — 基因团队（Dodo Genomics）的「基因档案」：输入一个基因符号 / 标识，去公开数据库查真实数据，办公室里基因团队把过程演出来，最后出一张基因档案卡。
#
# 只查公开数据库、只做科研科普展示：不构成医疗建议；数据一律按数据库原样给（英文原文不翻译、不改写），查不到就写「无数据」，不编。
# 全部免费、不要 key：
#   NCBI E-utilities（Gene / PubMed / dbSNP）  https://eutils.ncbi.nlm.nih.gov/entrez/eutils/
#   Ensembl REST                                https://rest.ensembl.org
#   UniProt REST                                https://rest.uniprot.org
#   AlphaFold DB（API + mmCIF）                 https://alphafold.ebi.ac.uk
#   Human Protein Atlas（基因 JSON）           https://www.proteinatlas.org
# 礼貌访问：每个站点单独限速（NCBI 不带 key 每秒最多 3 次 → 这里每次间隔 ≥ 0.4 秒；其余 ≥ 0.15 秒）、带 User-Agent（tool=dodo_office）、
#           结果本地缓存（<数据目录>/gene/cache/，基因 / 蛋白 / 结构 7 天，PubMed 计数 1 天）。网络出错重试一次，再不行这一项写「无数据」。
#
# 认得的输入（parse）：基因符号 TP53 / BRCA1 / CFTR / C9orf72 / HLA-A；dbSNP 编号 rs334；UniProt 登录号 P04637；Ensembl 基因 ENSG00000141510；
#   也认「查 TP53」「基因 TP53」「TP53 基因」「gene TP53」这种写法。只查人类（Homo sapiens，taxid 9606）。
#
# 流程（同一份代码给办公室服务器的命令栏和命令行工具 `gene` 用）：
#   run(query)：按 STAGES 一段一段查；每段写 gene_stage 事件（办公室里对应的人跑回工位敲键盘）、每次真实请求 / 结果写 gene_line（滚到那个人的屏上），
#   完成后存 <数据目录>/gene/<sid>.json（含 AlphaFold 结构的 CA 坐标 + pLDDT + 二级结构），写 gene_done（页面掷纸飞机 → 基因档案卡；上空全息换成蛋白）。
#   每段至少停留 STAGE_MIN 秒（数据库很快，留出时间把过程演出来；命令行 --fast 不等）。
#
# 命令行：gene "TP53" [--json] [--fast]   （~/.local/bin/gene；办公室会话里的 Dodo 也用它）
import datetime, fcntl, hashlib, json, os, re, sys, threading, time, urllib.error, urllib.parse, urllib.request, uuid

HERE = os.path.dirname(os.path.realpath(__file__))
sys.path.insert(0, HERE)
import aiworkers as A  # noqa: E402  （emit_event：写 events.jsonl；TEST 标记；CMD_DATA）

OUT = os.path.join(A.CMD_DATA, 'gene')
CACHE = os.path.join(OUT, 'cache')
LOCK_F = os.path.join(OUT, '.lock')
RUN_F = os.path.join(OUT, 'running.json')
DISCLAIMER = '仅供科研科普，不构成医疗建议'
UA = 'DodoOffice-GeneDesk/1.0 (local research & education demo; python-urllib)'
TOOL = 'dodo_office'
STAGE_MIN = float(os.environ.get('GENEDESK_STAGE_MIN') or 4.0)
NODATA = '无数据'

EUTILS = 'https://eutils.ncbi.nlm.nih.gov/entrez/eutils'
ENSEMBL = 'https://rest.ensembl.org'
UNIPROT = 'https://rest.uniprot.org'
AFDB = 'https://alphafold.ebi.ac.uk'
HPA = 'https://www.proteinatlas.org'

# ---------------------------------------------------------------- 认输入
_PRE = r'(?:请|帮我|给我|麻烦)?\s*(?:查一下|查查|查|看看|看一下|研究一下|研究|分析|look\s*up|lookup|search|gene|基因)?\s*(?:一下)?\s*(?:基因|gene)?\s*[:：]?\s*'
_TOK = r'(?P<q>rs\d{1,10}|RS\d{1,10}|ENSG\d{11}(?:\.\d+)?|[A-Za-z][A-Za-z0-9]{0,11}(?:-[A-Za-z0-9]{1,6})?)'
_RE = re.compile(r'^\s*' + _PRE + _TOK + r'\s*(?:基因|gene|的基因)?\s*[。.!！?？]?\s*$', re.I)
_HAS_PRE = re.compile(r'^\s*(?:请|帮我|给我|麻烦)?\s*(?:查|看|研究|分析|look\s*up|lookup|search|gene\b|基因)', re.I)
_UNIPROT = re.compile(r'^(?:[OPQ][0-9][A-Z0-9]{3}[0-9]|[A-NR-Z][0-9](?:[A-Z][A-Z0-9]{2}[0-9]){1,2})$')
_STOP = {'OK', 'HI', 'YES', 'NO', 'HELP', 'TEST', 'AI', 'GO', 'STOP', 'LOL', 'THX', 'WHAT', 'WHY', 'HOW', 'DNA', 'RNA', 'PCR', 'HELLO', 'THANKS', 'TODO', 'NEW', 'ALL', 'GPT'}


def parse(text):
    """返回 {'kind': 'symbol'|'rsid'|'uniprot'|'ensembl', 'q': 规范化的标识}；认不出返回 None。"""
    t = str(text or '').strip()
    if not t or len(t) > 40 or t.startswith('@'):
        return None
    m = _RE.match(t)
    if not m:
        return None
    q = m.group('q')
    pre = bool(_HAS_PRE.match(t)) or bool(re.search(r'基因|gene\s*$', t, re.I))
    if re.fullmatch(r'rs\d+', q, re.I):
        return {'kind': 'rsid', 'q': 'rs' + q[2:]}
    if re.fullmatch(r'ENSG\d{11}(?:\.\d+)?', q, re.I):
        return {'kind': 'ensembl', 'q': q.upper().split('.')[0]}
    if _UNIPROT.fullmatch(q):
        return {'kind': 'uniprot', 'q': q}
    if q.upper() in _STOP and not pre:
        return None
    # 光打一个词：要像基因符号（全大写 / 带数字，比如 TP53、CFTR、C9orf72）；小写单词（hello）只在带「查 / 基因」前缀时认
    if not pre and not (q == q.upper() or re.search(r'\d', q)):
        return None
    if not pre and len(q) < 2:
        return None
    return {'kind': 'symbol', 'q': q if re.search(r'[a-z]', q) and re.search(r'\d', q) else q.upper()}


# ---------------------------------------------------------------- 礼貌的 HTTP：限速 + UA + 本地缓存
_LAST = {}
_RL = threading.Lock()


def _gap(host):
    return .4 if 'ncbi.nlm.nih.gov' in host else .15


def fetch(url, ttl=7 * 86400, kind='json', timeout=25, headers=None):
    """GET url（带缓存）。返回 (data, from_cache)；失败抛异常。kind = json | text"""
    os.makedirs(CACHE, exist_ok=True)
    key = hashlib.sha1(url.encode()).hexdigest()
    cp = os.path.join(CACHE, key + ('.json' if kind == 'json' else '.txt'))
    try:
        if ttl and time.time() - os.path.getmtime(cp) < ttl:
            with open(cp, encoding='utf-8') as f:
                return (json.load(f) if kind == 'json' else f.read()), True
    except OSError:
        pass
    host = urllib.parse.urlsplit(url).netloc
    err = None
    for attempt in range(2):
        with _RL:
            w = _LAST.get(host, 0) + _gap(host) - time.time()
            if w > 0:
                time.sleep(w)
            _LAST[host] = time.time()
        try:
            h = {'User-Agent': UA, 'Accept': 'application/json' if kind == 'json' else '*/*'}
            h.update(headers or {})
            with urllib.request.urlopen(urllib.request.Request(url, headers=h), timeout=timeout) as r:
                raw = r.read().decode('utf-8', 'replace')
            data = json.loads(raw) if kind == 'json' else raw
            tmp = cp + '.tmp'
            with open(tmp, 'w', encoding='utf-8') as f:
                f.write(raw)
            os.replace(tmp, cp)
            return data, False
        except urllib.error.HTTPError as e:
            err = e
            if e.code in (400, 404):
                break
            time.sleep(1.2 if e.code == 429 else .6)
        except Exception as e:  # noqa: BLE001
            err = e
            time.sleep(.6)
    raise RuntimeError(f'{host}: {err}')


def _eu(path, **p):
    p.setdefault('retmode', 'json')
    p['tool'] = TOOL
    return f'{EUTILS}/{path}?' + urllib.parse.urlencode(p)


# ---------------------------------------------------------------- 阶段 → 基因团队成员（工位；坐的人见 3d/teams/genome.js）
STAGES = [
    {'key': 'resolve', 'label': 'RESOLVE', 'cn': '认基因', 'who': ['size'], 'db': 'NCBI Gene'},
    {'key': 'genome', 'label': 'GENOME', 'cn': '基因组坐标', 'who': ['size', 'eva'], 'db': 'Ensembl'},
    {'key': 'lit', 'label': 'LITERATURE', 'cn': '查文献', 'who': ['diandian', 'orbs'], 'db': 'PubMed'},
    {'key': 'protein', 'label': 'PROTEIN', 'cn': '蛋白功能', 'who': ['cici'], 'db': 'UniProt'},
    {'key': 'expr', 'label': 'EXPRESSION', 'cn': '表达与定位', 'who': ['xiaoshan'], 'db': 'Human Protein Atlas'},
    {'key': 'struct', 'label': 'STRUCTURE', 'cn': '拉结构', 'who': ['cici', 'bully'], 'db': 'AlphaFold DB'},
    {'key': 'qc', 'label': 'QC & ETHICS', 'cn': '交叉核对', 'who': ['grey'], 'db': 'cross-check'},
    {'key': 'dossier', 'label': 'DOSSIER', 'cn': '出档案', 'who': ['mireya'], 'db': 'dossier'},
]
_SECRET = re.compile(r'(?i)(key|token|secret|password|authorization)\s*[=:]\s*\S+')


def _clean(s, n=110):
    s = _SECRET.sub('[…]', ' '.join(str(s or '').split()))
    return s if len(s) <= n else s[:n - 1] + '…'


# ---------------------------------------------------------------- 各数据库
def ncbi_gene_id(symbol):
    d, _ = fetch(_eu('esearch.fcgi', db='gene', term=f'{symbol}[sym] AND 9606[taxid]', retmax=5))
    ids = (d.get('esearchresult') or {}).get('idlist') or []
    if not ids:   # 别名（比如 P53）：再用 [gene] 宽一点搜一次
        d, _ = fetch(_eu('esearch.fcgi', db='gene', term=f'{symbol}[gene] AND 9606[taxid] AND alive[prop]', retmax=5))
        ids = (d.get('esearchresult') or {}).get('idlist') or []
    return ids[0] if ids else None


def ncbi_gene(gid):
    d, _ = fetch(_eu('esummary.fcgi', db='gene', id=gid))
    g = (d.get('result') or {}).get(str(gid)) or {}
    gi = (g.get('genomicinfo') or [{}])[0] if g.get('genomicinfo') else {}
    return {
        'gene_id': str(gid), 'symbol': g.get('name') or '', 'name': g.get('description') or '', 'aliases': g.get('otheraliases') or '',
        'chromosome': g.get('chromosome') or '', 'cytoband': g.get('maplocation') or '', 'summary': g.get('summary') or '',
        'mim': g.get('mim') or [], 'exons': gi.get('exoncount'), 'chraccver': gi.get('chraccver') or '',
        'url': f'https://www.ncbi.nlm.nih.gov/gene/{gid}',
    }


def dbsnp(rsid):
    n = re.sub(r'\D', '', rsid)
    d, _ = fetch(_eu('esummary.fcgi', db='snp', id=n))
    s = (d.get('result') or {}).get(n) or {}
    if not s or s.get('error'):
        return None
    genes = [g.get('name') for g in s.get('genes') or [] if g.get('name')]
    mafs = [f"{m.get('study')}: {m.get('freq')}" for m in s.get('global_mafs') or [] if m.get('freq')]
    return {'rsid': 'rs' + n, 'genes': genes, 'chr': s.get('chr') or '', 'pos': s.get('chrpos') or '', 'clinical': s.get('clinical_significance') or '',
            'class': s.get('fxn_class') or '', 'mafs': mafs[:4], 'spdi': s.get('spdi') or '', 'url': f'https://www.ncbi.nlm.nih.gov/snp/rs{n}'}


def ensembl_variant(rsid):
    try:
        d, _ = fetch(f'{ENSEMBL}/variation/human/{rsid}?content-type=application/json')
    except Exception:
        return None
    mp = (d.get('mappings') or [{}])[0]
    return {'location': mp.get('location') or '', 'alleles': mp.get('allele_string') or '', 'assembly': mp.get('assembly_name') or '',
            'consequence': d.get('most_severe_consequence') or '', 'clinical': d.get('clinical_significance') or [], 'maf': d.get('MAF'), 'minor': d.get('minor_allele')}


def ensembl_gene(symbol=None, ens_id=None):
    if ens_id:
        url = f'{ENSEMBL}/lookup/id/{ens_id}?expand=1;content-type=application/json'
    else:
        url = f'{ENSEMBL}/lookup/symbol/homo_sapiens/{urllib.parse.quote(symbol)}?expand=1;content-type=application/json'
    d, _ = fetch(url)
    canon = str(d.get('canonical_transcript') or '').split('.')[0]
    tr = next((t for t in d.get('Transcript') or [] if t.get('id') == canon), None)
    exons = sorted([[e.get('start'), e.get('end')] for e in (tr or {}).get('Exon') or []])
    tl = (tr or {}).get('Translation') or {}
    return {
        'id': d.get('id') or '', 'symbol': d.get('display_name') or '', 'chr': d.get('seq_region_name') or '', 'start': d.get('start'), 'end': d.get('end'),
        'strand': d.get('strand'), 'biotype': d.get('biotype') or '', 'assembly': d.get('assembly_name') or '', 'description': d.get('description') or '',
        'canonical': canon, 'transcripts': len(d.get('Transcript') or []), 'exons': exons, 'cds': [tl.get('start'), tl.get('end')] if tl else None,
        'protein_id': tl.get('id') or '', 'url': f"https://www.ensembl.org/Homo_sapiens/Gene/Summary?g={d.get('id') or ''}",
    }


def ensembl_cds(tid, n=2400):
    if not tid:
        return ''
    try:
        d, _ = fetch(f'{ENSEMBL}/sequence/id/{tid}?type=cds;content-type=application/json')
        return str(d.get('seq') or '')[:n]
    except Exception:
        return ''


def chrom_len(chrom):
    try:
        d, _ = fetch(f'{ENSEMBL}/info/assembly/homo_sapiens?content-type=application/json', ttl=60 * 86400)
        for r in d.get('top_level_region') or []:
            if r.get('name') == chrom and r.get('coord_system') == 'chromosome':
                return r.get('length')
    except Exception:
        pass
    return None


def pubmed(symbol):
    term = f'{symbol}[tiab]'
    d, _ = fetch(_eu('esearch.fcgi', db='pubmed', term=term, retmax=0), ttl=86400)
    total = int((d.get('esearchresult') or {}).get('count') or 0)
    d2, _ = fetch(_eu('esearch.fcgi', db='pubmed', term=term, retmax=0, datetype='edat', reldate=365), ttl=86400)
    year = int((d2.get('esearchresult') or {}).get('count') or 0)
    d3, _ = fetch(_eu('esearch.fcgi', db='pubmed', term=term, retmax=5, sort='pub_date'), ttl=86400)
    ids = (d3.get('esearchresult') or {}).get('idlist') or []
    latest = []
    if ids:
        s, _ = fetch(_eu('esummary.fcgi', db='pubmed', id=','.join(ids)), ttl=86400)
        R = s.get('result') or {}
        for u in R.get('uids') or []:
            x = R.get(u) or {}
            latest.append({'pmid': u, 'title': x.get('title') or '', 'journal': x.get('source') or '', 'date': x.get('pubdate') or '', 'url': f'https://pubmed.ncbi.nlm.nih.gov/{u}/'})
    return {'term': term, 'total': total, 'year': year, 'latest': latest, 'sort': 'pub_date', 'url': 'https://pubmed.ncbi.nlm.nih.gov/?term=' + urllib.parse.quote(term)}


def _txt(c):
    return ' '.join((t.get('value') or '') for t in (c.get('texts') or []))


def uniprot(symbol=None, acc=None):
    fields = 'accession,gene_primary,protein_name,length,cc_function,cc_disease,cc_subcellular_location,organism_name,mass'
    if acc:
        d, _ = fetch(f'{UNIPROT}/uniprotkb/{acc}?fields={fields}&format=json')
        e = d if d.get('primaryAccession') else None
    else:
        q = urllib.parse.quote(f'gene_exact:{symbol} AND organism_id:9606 AND reviewed:true')
        d, _ = fetch(f'{UNIPROT}/uniprotkb/search?query={q}&fields={fields}&format=json&size=3')
        e = (d.get('results') or [None])[0]
    if not e:
        return None
    pd = e.get('proteinDescription') or {}
    name = (((pd.get('recommendedName') or {}).get('fullName') or {}).get('value')) or ((((pd.get('submissionNames') or [{}])[0]).get('fullName') or {}).get('value')) or ''
    func, dis, loc = '', [], []
    for c in e.get('comments') or []:
        t = c.get('commentType')
        if t == 'FUNCTION' and not func:
            func = _txt(c)
        elif t == 'DISEASE' and c.get('disease'):
            dd = c['disease']; x = dd.get('diseaseCrossReference') or {}
            dis.append({'name': dd.get('diseaseId') or '', 'acr': dd.get('acronym') or '', 'mim': x.get('id') if x.get('database') == 'MIM' else '', 'desc': dd.get('description') or ''})
        elif t == 'SUBCELLULAR LOCATION':
            for s in c.get('subcellularLocations') or []:
                v = ((s.get('location') or {}).get('value'))
                if v and v not in loc:
                    loc.append(v)
    gn = ((e.get('genes') or [{}])[0].get('geneName') or {}).get('value') or ''
    seq = e.get('sequence') or {}
    return {'acc': e.get('primaryAccession'), 'gene': gn, 'name': name, 'length': seq.get('length'), 'mass': seq.get('molWeight'), 'function': func,
            'diseases': dis, 'locations': loc, 'url': f"https://www.uniprot.org/uniprotkb/{e.get('primaryAccession')}/entry"}


def hpa(ens_id):
    if not ens_id:
        return None
    try:
        d, _ = fetch(f'{HPA}/{ens_id}.json')
    except Exception:
        return None
    if not isinstance(d, dict):
        return None
    pick = lambda k: d.get(k)
    return {'main': pick('Subcellular main location') or [], 'extra': pick('Subcellular additional location') or [], 'tissue': pick('RNA tissue specificity') or '',
            'tissue_dist': pick('RNA tissue distribution') or '', 'tissue_ntpm': pick('RNA tissue specific nTPM') or None, 'evidence': pick('HPA evidence') or '',
            'classes': pick('Protein class') or [], 'antibodies': len(pick('Antibody') or []), 'ensembl': pick('Ensembl') or '', 'url': f'{HPA}/{ens_id}'}


def alphafold(acc):
    if not acc:
        return None
    try:
        d, _ = fetch(f'{AFDB}/api/prediction/{acc}')
    except Exception:
        return None
    if not isinstance(d, list) or not d:
        return None
    m = next((x for x in d if str(x.get('modelEntityId', '')).endswith('-F1')), d[0])
    return {'id': m.get('modelEntityId') or m.get('entryId') or '', 'cif': m.get('cifUrl') or '', 'pdb': m.get('pdbUrl') or '', 'plddt': m.get('globalMetricValue'),
            'version': m.get('latestVersion'), 'created': m.get('modelCreatedDate') or '', 'start': m.get('sequenceStart'), 'end': m.get('sequenceEnd'),
            'frac': {k: m.get(k) for k in ('fractionPlddtVeryHigh', 'fractionPlddtConfident', 'fractionPlddtLow', 'fractionPlddtVeryLow')},
            'tool': m.get('toolUsed') or '', 'url': f'{AFDB}/entry/{acc}'}


def _cif_loop(lines, prefix):
    """读一个 mmCIF loop_：返回 (列名列表, 行列表)"""
    cols, rows, i, n = [], [], 0, len(lines)
    while i < n:
        if lines[i].strip() == 'loop_' and i + 1 < n and lines[i + 1].startswith(prefix + '.'):
            i += 1
            while i < n and lines[i].startswith(prefix + '.'):
                cols.append(lines[i].strip()[len(prefix) + 1:]); i += 1
            while i < n and lines[i].strip() and not lines[i].startswith('#') and not lines[i].startswith('_') and lines[i].strip() != 'loop_':
                rows.append(lines[i].split()); i += 1
            return cols, rows
        i += 1
    return cols, rows


def structure(cif_url):
    """AlphaFold mmCIF → CA 坐标（以质心为原点，0.1 Å 精度）+ 每个残基的 pLDDT（B 因子列）+ 二级结构（DSSP：H 螺旋 / E 折叠片 / C 其它）"""
    txt, _ = fetch(cif_url, kind='text', timeout=60)
    L = txt.splitlines()
    cols, rows = _cif_loop(L, '_atom_site')
    ix = {c: k for k, c in enumerate(cols)}
    need = ('label_atom_id', 'Cartn_x', 'Cartn_y', 'Cartn_z', 'B_iso_or_equiv', 'label_seq_id', 'label_comp_id')
    if not all(k in ix for k in need):
        return None
    ca, pl, seqi, aa = [], [], [], []
    for r in rows:
        if len(r) < len(cols) or r[ix['label_atom_id']] != 'CA':
            continue
        ca.append([float(r[ix['Cartn_x']]), float(r[ix['Cartn_y']]), float(r[ix['Cartn_z']])]); pl.append(round(float(r[ix['B_iso_or_equiv']]), 1))
        seqi.append(int(r[ix['label_seq_id']])); aa.append(r[ix['label_comp_id']])
    if len(ca) < 3:
        return None
    ss = ['C'] * len(ca); pos = {s: k for k, s in enumerate(seqi)}
    sc, sr = _cif_loop(L, '_struct_conf')
    si = {c: k for k, c in enumerate(sc)}
    if all(k in si for k in ('conf_type_id', 'beg_label_seq_id', 'end_label_seq_id')):
        for r in sr:
            t = r[si['conf_type_id']]
            code = 'H' if t.startswith('HELX_RH_AL') or t.startswith('HELX_RH_3T') or t.startswith('HELX_RH_PI') else 'E' if t.startswith('STRN') else None
            if not code:
                continue
            try:
                a, b = int(r[si['beg_label_seq_id']]), int(r[si['end_label_seq_id']])
            except ValueError:
                continue
            for s in range(a, b + 1):
                if s in pos:
                    ss[pos[s]] = code
    cx = sum(p[0] for p in ca) / len(ca); cy = sum(p[1] for p in ca) / len(ca); cz = sum(p[2] for p in ca) / len(ca)
    xyz = [round(v, 1) for p in ca for v in (p[0] - cx, p[1] - cy, p[2] - cz)]
    rad = max((p[0] - cx) ** 2 + (p[1] - cy) ** 2 + (p[2] - cz) ** 2 for p in ca) ** .5
    return {'n': len(ca), 'ca': xyz, 'plddt': pl, 'ss': ''.join(ss), 'first': seqi[0], 'radius': round(rad, 1),
            'helix': ss.count('H'), 'strand': ss.count('E'), 'source': cif_url}


# ---------------------------------------------------------------- 结果文件 / 锁
def save(res):
    os.makedirs(OUT, exist_ok=True)
    p = os.path.join(OUT, res['sid'] + '.json')
    for path in (p, os.path.join(OUT, 'last.json')):
        tmp = path + '.tmp'
        with open(tmp, 'w', encoding='utf-8') as f:
            json.dump(res, f, ensure_ascii=False)
        os.replace(tmp, path)
    return p


def load(sid):
    if not re.fullmatch(r'gen_[0-9a-f]{8}', str(sid or '')):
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
        return {'sid': '?', 'q': '?'}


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


# ---------------------------------------------------------------- 一次查询
def run(query, by='camera', text=None, echo=None, sid=None, fast=False):
    """查一个基因。query = parse() 的结果（或字符串）。by：camera = Evan 在命令栏打的；dodo = 办公室里的 Dodo 用 gene 命令。返回结果 dict（失败时 ok=False）。"""
    if isinstance(query, str):
        query = parse(query) or {'kind': 'symbol', 'q': query.strip()}
    fd = _lock()
    if fd is None:
        return {'ok': False, 'err': 'busy', 'cur': running()}
    sid = sid or 'gen_' + uuid.uuid4().hex[:8]
    t0 = time.time()
    say = echo or (lambda s: None)
    cur = {'sid': sid, 'q': query['q'], 'kind': query['kind'], 'start': int(t0 * 1000), 'stage': -1, 'by': by}
    _setrun(cur)
    ev = lambda **kw: A.emit_event({'sid': sid, **kw})
    line = lambda who, s, kind='out': ev(k='gene_line', who=who, s=_clean(s), kind=kind)
    R = {'sid': sid, 'q': query['q'], 'kind': query['kind'], 'text': text or query['q'], 'by': by, 'organism': 'Homo sapiens (taxid 9606)', 'disclaimer': DISCLAIMER,
         'sources': {}, 'errors': {}}
    stage_t = [t0]

    def stage(i, msg=''):
        S = STAGES[i]
        if not fast and i > 0:   # 上一段至少演 STAGE_MIN 秒
            w = STAGE_MIN - (time.time() - stage_t[0])
            if w > 0:
                time.sleep(w)
        stage_t[0] = time.time()
        cur['stage'] = i; _setrun(cur)
        ev(k='gene_stage', i=i, key=S['key'], label=S['label'], cn=S['cn'], who=S['who'], db=S['db'], msg=_clean(msg, 60), q=query['q'], sym=R.get('symbol') or '')
        say(f'[{i + 1}/{len(STAGES)}] {S["cn"]} · {S["db"]}' + (f' · {msg}' if msg else ''))

    def soft(key, fn, who):
        try:
            return fn()
        except Exception as e:  # noqa: BLE001
            R['errors'][key] = _clean(str(e), 140)
            line(who, f'{key}: request failed → {NODATA}', 'error')
            return None

    try:
        ev(k='gene_start', q=query['q'], kind=query['kind'], text=_clean(text or query['q'], 40), by=by,
           stages=[{'key': s['key'], 'label': s['label'], 'cn': s['cn'], 'who': s['who'], 'db': s['db']} for s in STAGES])
        # 1 认基因（NCBI Gene；rsID 先走 dbSNP，UniProt 号 / Ensembl 号先换成基因符号）
        stage(0, f'{query["q"]}')
        symbol, gid = None, None
        if query['kind'] == 'rsid':
            line('size', f'GET eutils esummary db=snp id={query["q"]}', 'tool')
            v = soft('dbsnp', lambda: dbsnp(query['q']), 'size')
            if v:
                R['variant'] = v
                line('size', f'{v["rsid"]} → chr{v["chr"]}:{v["pos"].split(":")[-1] if v["pos"] else "?"} · gene {", ".join(v["genes"]) or NODATA}')
                ve = soft('ensembl_variation', lambda: ensembl_variant(query['q']), 'size')
                if ve:
                    v['ensembl'] = ve
                    line('size', f'Ensembl variation: {ve["alleles"]} · {ve["consequence"] or NODATA}')
                symbol = (v['genes'] or [None])[0]
        elif query['kind'] == 'uniprot':
            line('size', f'GET rest.uniprot.org/uniprotkb/{query["q"]}', 'tool')
            u = soft('uniprot', lambda: uniprot(acc=query['q']), 'size')
            if u:
                R['uniprot'] = u; symbol = u.get('gene') or None
                line('size', f'{query["q"]} → gene {symbol or NODATA}')
        elif query['kind'] == 'ensembl':
            line('size', f'GET rest.ensembl.org/lookup/id/{query["q"]}', 'tool')
            e = soft('ensembl', lambda: ensembl_gene(ens_id=query['q']), 'size')
            if e:
                R['ensembl'] = e; symbol = e.get('symbol') or None
                line('size', f'{query["q"]} → {symbol or NODATA}')
        else:
            symbol = query['q']
        if symbol:
            line('size', f'GET eutils esearch db=gene term={symbol}[sym] AND 9606[taxid]', 'tool')
            gid = soft('ncbi_gene', lambda: ncbi_gene_id(symbol), 'size')
        if gid:
            g = soft('ncbi_gene', lambda: ncbi_gene(gid), 'size')
            if g:
                R['ncbi'] = g; symbol = g['symbol'] or symbol
                line('size', f'GeneID {gid} · {g["symbol"]} · {g["name"]} · {g["cytoband"] or NODATA}')
        R['symbol'] = symbol or ''
        R['found'] = bool(gid or R.get('uniprot') or R.get('ensembl'))
        if not R['found']:
            line('size', f'{query["q"]}: not found in NCBI Gene (human) → {NODATA}', 'error')
        # 2 基因组坐标（Ensembl）+ SEQ-9 读出编码序列
        stage(1, symbol or query['q'])
        if R['found'] and not R.get('ensembl') and symbol:
            line('size', f'GET rest.ensembl.org/lookup/symbol/homo_sapiens/{symbol}?expand=1', 'tool')
            R['ensembl'] = soft('ensembl', lambda: ensembl_gene(symbol=symbol), 'size')
        E = R.get('ensembl')
        if E:
            line('size', f'{E["id"]} · chr{E["chr"]}:{E["start"]:,}-{E["end"]:,} ({"+" if E["strand"] == 1 else "−"}) · {E["biotype"]} · {E["assembly"]}')
            E['chr_len'] = chrom_len(E['chr'])
            if E.get('canonical') and E.get('cds'):
                line('eva', f'GET rest.ensembl.org/sequence/id/{E["canonical"]}?type=cds', 'tool')
                seq = ensembl_cds(E['canonical'])
                R['cds'] = {'id': E['canonical'], 'seq': seq, 'len_shown': len(seq)}
                if seq:
                    for k in range(0, min(len(seq), 240), 60):
                        line('eva', f'{k + 1:>4} {seq[k:k + 60]}')
            else:
                line('eva', f'no protein-coding canonical transcript → CDS {NODATA}', 'think')
        elif R['found']:
            line('size', f'Ensembl: {NODATA}', 'error')
        # 3 文献（PubMed）
        stage(2, symbol or '')
        if symbol:
            line('diandian', f'GET eutils esearch db=pubmed term={symbol}[tiab]', 'tool')
            P = soft('pubmed', lambda: pubmed(symbol), 'diandian')
            if P:
                R['pubmed'] = P
                line('diandian', f'{P["total"]:,} papers mention {symbol} in title/abstract · {P["year"]:,} added in the last 12 months')
                for x in P['latest'][:3]:
                    line('diandian', f'PMID {x["pmid"]} · {x["title"]}')
        # 4 蛋白（UniProt）
        stage(3, symbol or '')
        if not R.get('uniprot') and symbol and R['found']:
            line('cici', f'GET rest.uniprot.org search gene_exact:{symbol} organism 9606 reviewed', 'tool')
            R['uniprot'] = soft('uniprot', lambda: uniprot(symbol=symbol), 'cici')
        U = R.get('uniprot')
        if U:
            line('cici', f'{U["acc"]} · {U["name"]} · {U["length"]} aa')
            if U['function']:
                line('cici', U['function'][:180])
            if U['diseases']:
                line('cici', 'disease (UniProt): ' + '; '.join(d['name'] for d in U['diseases'][:4]))
        elif R['found']:
            line('cici', f'UniProt (reviewed, human): {NODATA} — maybe non-coding', 'think')
        # 5 表达与定位（Human Protein Atlas）
        stage(4, symbol or '')
        if E and E.get('id'):
            line('xiaoshan', f'GET proteinatlas.org/{E["id"]}.json', 'tool')
            H = soft('hpa', lambda: hpa(E['id']), 'xiaoshan')
            if H:
                R['hpa'] = H
                line('xiaoshan', f'subcellular: {", ".join(H["main"]) or NODATA} · tissue: {H["tissue"] or NODATA}')
            else:
                line('xiaoshan', f'Human Protein Atlas: {NODATA}', 'think')
        # 6 结构（AlphaFold DB；Kwame 醒来解析 mmCIF）
        stage(5, (U or {}).get('acc') or '')
        if U and U.get('acc'):
            line('cici', f'GET alphafold.ebi.ac.uk/api/prediction/{U["acc"]}', 'tool')
            AF = soft('alphafold', lambda: alphafold(U['acc']), 'cici')
            if AF:
                R['alphafold'] = AF
                line('cici', f'{AF["id"]} · mean pLDDT {AF["plddt"]} · model v{AF["version"]}')
                if AF.get('cif'):
                    line('bully', f'GET {AF["cif"].split("/")[-1]} → parse _atom_site (CA) + _struct_conf (DSSP)', 'tool')
                    ST = soft('structure', lambda: structure(AF['cif']), 'bully')
                    if ST:
                        R['structure'] = ST
                        line('bully', f'parsed {ST["n"]} residues · helix {ST["helix"]} · strand {ST["strand"]} · radius {ST["radius"]} Å')
            else:
                line('cici', f'AlphaFold DB: {NODATA}', 'think')
        else:
            line('cici', f'no UniProt accession → AlphaFold {NODATA}', 'think')
        # 7 交叉核对 + 合规（Elias）
        stage(6)
        qc = []
        g, U, AF, H = R.get('ncbi'), R.get('uniprot'), R.get('alphafold'), R.get('hpa')

        def chk(name, ok, detail):
            qc.append({'check': name, 'ok': ok, 'detail': detail}); line('grey', f'{"✓" if ok else "⚠" if ok is False else "·"} {name}: {detail}', 'out' if ok is not False else 'error')
        if g and E:
            chk('chromosome NCBI vs Ensembl', str(g['chromosome']) == str(E['chr']), f'NCBI {g["chromosome"] or NODATA} · Ensembl {E["chr"] or NODATA}')
        if g and U:
            chk('gene symbol NCBI vs UniProt', (U.get('gene') or '').upper() == (g['symbol'] or '').upper(), f'{g["symbol"]} · {U.get("gene") or NODATA}')
        if U and AF and AF.get('end'):
            chk('protein length UniProt vs AlphaFold', U.get('length') == AF.get('end'), f'{U.get("length")} aa · model {AF.get("start")}–{AF.get("end")}')
        if H and E:
            chk('Ensembl ID vs Human Protein Atlas', H.get('ensembl') == E.get('id'), f'{E.get("id")} · {H.get("ensembl") or NODATA}')
        for name, ok, detail in [('public reference databases only', True, 'NCBI · Ensembl · UniProt · AlphaFold DB · PubMed · HPA'),
                                 ('no personal / patient data', True, 'gene-level reference data only'),
                                 ('disease notes quoted verbatim + source', True, 'UniProt "Involvement in disease"'),
                                 ('disclaimer attached', True, DISCLAIMER)]:
            chk(name, ok, detail)
        R['qc'] = qc
        # 8 出档案（Greta）
        stage(7, symbol or query['q'])
        R['sources'] = {k: v.get('url') for k, v in (('ncbi', g), ('ensembl', E), ('uniprot', U), ('alphafold', AF), ('hpa', H), ('pubmed', R.get('pubmed'))) if v and v.get('url')}
        R.update({'ok': True, 'ts': int(time.time() * 1000), 'elapsed': round(time.time() - t0, 1), 'file': os.path.join(OUT, sid + '.json'),
                  'date': datetime.datetime.now().strftime('%Y-%m-%d %H:%M')})
        line('mireya', f'dossier · {symbol or query["q"]} · {len(R["sources"])} sources · {sum(1 for x in qc if x["ok"])}/{len(qc)} checks ✓')
        if not fast:
            time.sleep(min(2.0, STAGE_MIN / 2))
        path = save(R)
        ev(k='gene_done', ok=True, q=query['q'], sym=R['symbol'], found=R['found'], name=(g or {}).get('name') or (U or {}).get('name') or '',
           loc=(g or {}).get('cytoband') or '', aa=(U or {}).get('length'), plddt=(AF or {}).get('plddt'), struct=bool(R.get('structure')),
           papers=(R.get('pubmed') or {}).get('total'), ms=int((time.time() - t0) * 1000))
        say(f'完成：{R["symbol"] or query["q"]} · 用时 {R["elapsed"]} 秒 · {path}')
        return R
    except Exception as e:  # noqa: BLE001
        ev(k='gene_done', ok=False, q=query['q'], err=_clean(str(e), 140), ms=int((time.time() - t0) * 1000))
        say('失败：' + str(e))
        return {'ok': False, 'err': str(e), 'sid': sid, 'q': query['q']}
    finally:
        _setrun(None)
        fcntl.flock(fd, fcntl.LOCK_UN); os.close(fd)


def start_async(query, by='camera', text=None):
    if running() is not None:
        return None
    sid = 'gen_' + uuid.uuid4().hex[:8]
    threading.Thread(target=run, args=(query,), kwargs={'by': by, 'text': text, 'sid': sid}, daemon=True).start()
    return sid


# ---------------------------------------------------------------- 命令行
def _md(r):
    if not r.get('ok'):
        return f"查询失败：{r.get('err')}"
    g, E, U, AF, P, H = (r.get(k) or {} for k in ('ncbi', 'ensembl', 'uniprot', 'alphafold', 'pubmed', 'hpa'))
    nd = NODATA
    out = [f"## {r.get('symbol') or r['q']} · {g.get('name') or U.get('name') or nd}（{r['organism']}）"]
    if not r.get('found'):
        out.append(f'没在 NCBI Gene / UniProt / Ensembl 里找到「{r["q"]}」（人类）→ {nd}')
    if r.get('variant'):
        v = r['variant']; ve = v.get('ensembl') or {}
        out.append(f"变异 {v['rsid']}：chr{v['chr']}:{(v.get('pos') or '').split(':')[-1]} · {ve.get('alleles') or nd} · {ve.get('consequence') or v.get('class') or nd} · 临床意义（dbSNP 原文）：{v.get('clinical') or nd}")
    loc = f"{g.get('cytoband') or nd}" + (f" · chr{E['chr']}:{E['start']:,}-{E['end']:,}（{E.get('assembly')}，{'+' if E.get('strand') == 1 else '−'} 链）" if E.get('start') else '')
    out.append(f"位置：{loc}")
    out.append(f"NCBI Gene {g.get('gene_id') or nd} · Ensembl {E.get('id') or nd} · UniProt {U.get('acc') or nd}")
    out.append(f"功能（NCBI Gene summary 原文）：{g.get('summary') or nd}")
    if U.get('function'):
        out.append(f"功能（UniProt FUNCTION 原文，节选）：{U['function'][:400]}{'…' if len(U['function']) > 400 else ''}")
    dis = U.get('diseases') or []
    out.append('相关疾病（来源：UniProt · Involvement in disease，原文）：' + ('；'.join(f"{d['name']}" + (f" [MIM {d['mim']}]" if d.get('mim') else '') for d in dis) if dis else nd))
    out.append(f"蛋白长度：{U.get('length') or nd} aa · AlphaFold：{AF.get('id') or nd}" + (f"（平均 pLDDT {AF.get('plddt')}）" if AF.get('plddt') is not None else ''))
    if H:
        out.append(f"表达与定位（Human Protein Atlas）：亚细胞 {', '.join(H.get('main') or []) or nd} · 组织 {H.get('tissue') or nd}")
    if P:
        out.append(f"文献（PubMed {P['term']}）：共 {P['total']:,} 篇 · 近 12 个月新增 {P['year']:,} 篇；按出版日期最新：")
        for x in P.get('latest') or []:
            out.append(f"  - PMID {x['pmid']} · {x['date']} · {x['journal']} · {x['title']}")
    q = r.get('qc') or []
    out.append(f"交叉核对：{sum(1 for x in q if x['ok'])}/{len(q)} 通过" + ''.join(f"；⚠ {x['check']}（{x['detail']}）" for x in q if x['ok'] is False))
    if r.get('errors'):
        out.append('没取到的：' + '；'.join(f'{k}（{v}）' for k, v in r['errors'].items()))
    out.append(f"（{DISCLAIMER}。完整结果：{r.get('file')}）")
    return '\n'.join(out)


def main(argv):
    import argparse
    ap = argparse.ArgumentParser(prog='gene', description='Dodo Genomics：查公开数据库，出一张基因档案（NCBI Gene / Ensembl / UniProt / AlphaFold DB / PubMed / HPA）。' + DISCLAIMER)
    ap.add_argument('text', help='基因符号或标识：TP53 / BRCA1 / CFTR / rs334 / P04637 / ENSG00000141510，也认「查 TP53」')
    ap.add_argument('--json', action='store_true', help='输出完整 JSON（不含结构坐标）')
    ap.add_argument('--fast', action='store_true', help='不等演出节奏（每段不停 4 秒）')
    ap.add_argument('--by', default='dodo', help=argparse.SUPPRESS)
    a = ap.parse_args(argv)
    q = parse(a.text) or (parse('查 ' + a.text) if re.fullmatch(r'[A-Za-z][A-Za-z0-9-]{0,15}', a.text.strip()) else None)
    if not q:
        print(f'认不出基因符号或标识：{a.text!r}（例：TP53、BRCA1、CFTR、rs334、P04637、ENSG00000141510）', file=sys.stderr)
        return 2
    print(f'开始查 {q["q"]}（公开数据库，约 30 秒；办公室里基因团队会演出来）…', flush=True)
    r = run(q, by=a.by, text=a.text, echo=lambda s: print('  ' + s, flush=True), fast=a.fast)
    if r.get('err') == 'busy':
        print('办公室里正在查另一个基因，等它做完再来。', file=sys.stderr)
        return 3
    if a.json:
        rr = dict(r); rr.pop('structure', None); rr.pop('cds', None)
        print(json.dumps(rr, ensure_ascii=False, indent=1))
    else:
        print(_md(r))
    return 0 if r.get('ok') else 1


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
