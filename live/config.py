# config.py — 本机路径配置（开源版不写死任何人的目录）。
# 优先级：环境变量 OFFICE_<KEY 大写> > <数据目录>/config.json（默认 ~/.ai-office/config.json，不进仓库）> 默认值。
#   workdir      办公室里的 Dodo（claude -p）在哪个目录干活          默认：家目录
#   game_repo    游戏工作室 /status /build /planet 只读查看的 git 仓库   默认：不配 = 游戏项目台不可用
#   dsa_dir      金融团队接的 daily_stock_analysis（ZhuLinsen/daily_stock_analysis）目录   默认：不配 = 股票分析不可用
#   portal_dir   游戏工作室 J 键跳进去的网页游戏（vite 工程）目录      默认：不配 = J 键只放过场
#   portal_port  上面那个游戏的本地端口                                默认：5191
#   portal_query 跳进去时带的查询参数                                  默认：?from=office
import json, os

DATA = os.path.expanduser('~/.ai-office')
_C = None


def _load():
    global _C
    if _C is None:
        try:
            _C = json.load(open(os.path.join(DATA, 'config.json'), encoding='utf-8'))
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
