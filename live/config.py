# config.py — 本机路径配置（开源版不写死任何人的目录）。
# 优先级：环境变量 OFFICE_<KEY 大写> > <数据目录>/config.json（默认 ~/.ai-office/config.json，不进仓库）> 默认值。
#   owner        Dodo 怎么称呼你                                    默认：不称呼名字
#   workdir      办公室里的 Dodo（claude -p）在哪个目录干活          默认：~/.ai-office/workspace（空目录）
#   claude_permission_mode  claude -p 的权限模式                     默认：default（按你平时的权限规则，没放行的拒绝）
#   claude_model 指定模型                                            默认：用 Claude Code 自己的默认
#   game_repo    游戏工作室 /status /build /planet 只读查看的 git 仓库   默认：不配 = 游戏项目台不可用
#   dsa_dir      金融团队接的 daily_stock_analysis（ZhuLinsen/daily_stock_analysis）目录   默认：不配 = 股票分析不可用
#   portal_dir   游戏工作室 J 键跳进去的网页游戏（vite 工程）目录      默认：不配 = J 键只放过场
#   portal_port  上面那个游戏的本地端口                                默认：5191
#   portal_query 跳进去时带的查询参数                                  默认：?from=office
#   ai           命令栏接哪个 AI（aichat.py 管；页面「接入你的 AI」面板写这里）
import json, os

DATA = os.path.expanduser('~/.ai-office')
CONF = os.environ.get('OFFICE_CONFIG') or os.path.join(DATA, 'config.json')   # 自测实例可以指到别的文件
_C = None


def _load():
    global _C
    if _C is None:
        try:
            _C = json.load(open(CONF, encoding='utf-8'))
            if not isinstance(_C, dict):
                _C = {}
        except Exception:
            _C = {}
    return _C


def get(key, default=None):
    v = os.environ.get('OFFICE_' + key.upper())
    if v is None:
        v = _load().get(key)
    if v in (None, ''):
        return default
    return v


def path(key, default=None):
    v = get(key, default)
    return os.path.expanduser(str(v)) if v else None


def save(updates):
    """把 updates 合并进 config.json（0600），清缓存"""
    global _C
    c = dict(_load())
    c.update(updates)
    p = CONF
    os.makedirs(os.path.dirname(p), exist_ok=True)
    tmp = p + '.tmp'
    fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, 'w', encoding='utf-8') as f:
        json.dump(c, f, ensure_ascii=False, indent=1)
    os.replace(tmp, p)
    _C = None
