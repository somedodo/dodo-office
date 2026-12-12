#!/usr/bin/env python3
# usage.py 的单元测试：用一段假的 ~/.claude/projects（临时目录）验证 去重 / 分类 / 美元折算 / 按小时 / 7 天对比 / 前 5 名 / 增量扫描。
# 跑：cd live && python3 -m unittest test_usage -v
import datetime, json, os, shutil, tempfile, unittest
import usage

J = lambda x: json.dumps(x, ensure_ascii=False, separators=(',', ':'))   # 和 Claude Code 写的一样：紧凑 JSON

TZ = datetime.timezone(datetime.timedelta(hours=1))
NOW = datetime.datetime(2026, 10, 25, 15, 30, tzinfo=TZ)   # 今天 15:30（本地 +01:00）


def iso(dt):
    return dt.astimezone(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%S.000Z')


def asst(mid, req, dt, u, model='claude-opus-5-5', cwd='/Users/x/vibe coding/ai-office'):
    return {'parentUuid': 'p', 'type': 'assistant', 'requestId': req, 'timestamp': iso(dt), 'cwd': cwd,
            'message': {'id': mid, 'model': model, 'role': 'assistant', 'usage': u}}


def U(i=0, o=0, w5=0, w1=0, r=0, speed=None):
    d = {'input_tokens': i, 'output_tokens': o, 'cache_creation_input_tokens': w5 + w1, 'cache_read_input_tokens': r,
         'cache_creation': {'ephemeral_5m_input_tokens': w5, 'ephemeral_1h_input_tokens': w1}}
    if speed:
        d['speed'] = speed
    return d


class UsageTest(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.mkdtemp(prefix='usage-test-')
        self.root = os.path.join(self.dir, 'projects')
        self.cache = os.path.join(self.dir, 'cache.json')
        self.proj = os.path.join(self.root, '-Users-x-vibe-coding')
        os.makedirs(os.path.join(self.proj, 'S1', 'subagents'))
        today = NOW.replace(hour=0, minute=0)
        L = [
            {'type': 'custom-title', 'customTitle': 'Dodo office overlay', 'sessionId': 'S1'},
            # 同一条回复拆成两行（usage 一样）：只算一次
            asst('msg_A', 'req_A', today.replace(hour=9, minute=5), U(i=100, o=1000, w1=10000, r=1_000_000)),
            asst('msg_A', 'req_A', today.replace(hour=9, minute=5), U(i=100, o=1000, w1=10000, r=1_000_000)),
            # 5 分钟缓存写 + 快速模式（× 2）
            asst('msg_B', 'req_B', today.replace(hour=14, minute=10), U(i=0, o=500, w5=2000, speed='fast')),
            # 昨天 9 点：进 7 天对比，不进今天
            asst('msg_Y', 'req_Y', today.replace(hour=9) - datetime.timedelta(days=1), U(o=100000)),
            # 9 天前：出了窗口，不算
            asst('msg_OLD', 'req_OLD', today - datetime.timedelta(days=9), U(o=999999)),
            # 不是 assistant 的行（里面也有 "usage" 字样）：不算
            {'type': 'user', 'timestamp': iso(today.replace(hour=10)), 'message': {'role': 'user', 'content': '"usage" "assistant"', 'usage': {'output_tokens': 7}}},
            # 老格式：没有按时长拆的缓存写 → 当 5 分钟
            asst('msg_C', 'req_C', today.replace(hour=14, minute=40), {'input_tokens': 0, 'output_tokens': 0, 'cache_creation_input_tokens': 4000, 'cache_read_input_tokens': 0}),
        ]
        with open(os.path.join(self.proj, 'S1.jsonl'), 'w') as f:
            for x in L:
                f.write(J(x) + '\n')
            f.write('{"type":"assistant","partial')   # 最后半行（正在写）：这次不读
        with open(os.path.join(self.proj, 'S1', 'subagents', 'agent-a1.jsonl'), 'w') as f:
            f.write(J(asst('msg_S', 'req_S', today.replace(hour=11), U(o=200000))) + '\n')
            f.write(J(asst('msg_A', 'req_A', today.replace(hour=9, minute=5), U(i=100, o=1000, w1=10000, r=1_000_000))) + '\n')   # 和主会话重复的同一条：只算一次
        json.dump({'agentType': 'Explore', 'description': 'find the token board'}, open(os.path.join(self.proj, 'S1', 'subagents', 'agent-a1.meta.json'), 'w'))
        # 文件时间改到窗口里（setUp 写的文件本来就是现在的 mtime；这里只是保证不被「窗口外」过滤掉）

    def tearDown(self):
        shutil.rmtree(self.dir, ignore_errors=True)

    def run_scan(self):
        c, done = usage.scan(None, root=self.root, now=NOW, cache_path=self.cache)
        self.assertTrue(done)
        return c, usage.summary(c, now=NOW)

    def test_dedupe_and_categories(self):
        c, s = self.run_scan()
        t = s['tok']
        self.assertEqual(t['input'], 100)
        self.assertEqual(t['output'], 1000 + 500 + 200000)          # A 只算一次；Y 是昨天；OLD 出窗口；user 行不算
        self.assertEqual(t['write_1h'], 10000)
        self.assertEqual(t['write_5m'], 2000 + 4000)                # B 的 5 分钟 + C 老格式当 5 分钟
        self.assertEqual(t['read'], 1_000_000)
        self.assertEqual(s['msgs'], 3)                              # A、B、C
        self.assertEqual(s['sub_msgs'], 1)                          # 子助手里的 S（重复的 A 不算）

    def test_usd(self):
        c, s = self.run_scan()
        P = usage.PRICE
        a = (100 * P['input'] + 1000 * P['output'] + 10000 * P['write_1h'] + 1_000_000 * P['read']) / 1e6
        b = (500 * P['output'] + 2000 * P['write_5m']) / 1e6 * P['fast']
        cc = 4000 * P['write_5m'] / 1e6
        sub = 200000 * P['output'] / 1e6
        self.assertAlmostEqual(s['usd'], round(a + b + cc + sub, 2), places=2)
        self.assertAlmostEqual(s['usd_by']['read'], 1_000_000 * P['read'] / 1e6, places=4)
        self.assertAlmostEqual(s['usd_by']['write'], (10000 * P['write_1h'] + 2000 * P['write_5m'] * P['fast'] + 4000 * P['write_5m']) / 1e6, places=4)
        # 官方价：Opus 5.5 = 输入 $4 / 输出 $20 / 读缓存 $0.20；写缓存 = 输入 × 1.25（5 分钟）/ × 2（1 小时）
        self.assertEqual((P['input'], P['output'], P['read']), (4.0, 20.0, 0.20))
        self.assertEqual((P['write_5m'], P['write_1h']), (P['input'] * 1.25, P['input'] * 2))

    def test_hours_week_ratio(self):
        c, s = self.run_scan()
        P = usage.PRICE
        self.assertGreater(s['hours'][9], 0); self.assertGreater(s['hours'][14], 0); self.assertGreater(s['hours'][11], 0)
        self.assertEqual(s['hours'][10], 0)
        self.assertEqual(len(s['week']), 7)
        y = 100000 * P['output'] / 1e6
        self.assertAlmostEqual(s['week'][-1]['usd'], round(y, 2), places=2)
        self.assertAlmostEqual(s['avg7'], round(y / 7, 2), places=2)
        self.assertAlmostEqual(s['avg7_sofar'], round(y / 7, 2), places=2)     # 昨天的花费在 9 点，现在 15:30 → 「到同一时刻」已全部计入
        self.assertAlmostEqual(s['ratio'], round(s['usd'] / (y / 7), 3), places=1)
        self.assertNotIn('budget', s); self.assertNotIn('pct', s)            # 假预算 / 百分比已去掉

    def test_top_labels(self):
        c, s = self.run_scan()
        keys = [x['key'] for x in s['top']]
        self.assertEqual(keys[0], 'S1/agent-a1')                                 # 子助手 20 万输出最贵
        self.assertEqual(s['top'][0]['title'], 'Dodo office overlay')
        self.assertEqual(s['top'][0]['agent'], 'find the token board')
        self.assertEqual(s['top'][1]['key'], 'S1')
        self.assertEqual(s['top'][1]['proj'], 'ai-office')
        self.assertAlmostEqual(sum(x['share'] for x in s['top']), 1.0, places=2)

    def test_incremental(self):
        c, s = self.run_scan()
        before = s['usd']
        # 再扫一次：什么都没变 → 数字不变（偏移量记住了、去重集合也在）
        c2, d2 = usage.scan(None, root=self.root, now=NOW, cache_path=self.cache)
        self.assertEqual(usage.summary(c2, now=NOW)['usd'], before)
        # 补完那半行 + 追加一条新的
        with open(os.path.join(self.proj, 'S1.jsonl'), 'a') as f:
            f.write('"}\n')
            f.write(J(asst('msg_D', 'req_D', NOW.replace(hour=15), U(o=1000))) + '\n')
        c3, d3 = usage.scan(None, root=self.root, now=NOW, cache_path=self.cache)
        s3 = usage.summary(c3, now=NOW)
        self.assertAlmostEqual(s3['usd'] - before, 1000 * usage.PRICE['output'] / 1e6, places=2)
        self.assertEqual(s3['tok']['output'], s['tok']['output'] + 1000)

    def test_day_rollover(self):
        self.run_scan()
        tomorrow = NOW + datetime.timedelta(days=1)
        c, _ = usage.scan(None, root=self.root, now=tomorrow, cache_path=self.cache)
        s = usage.summary(c, now=tomorrow)
        self.assertEqual(s['tok']['output'], 0)                                 # 新的一天从 0 开始
        self.assertEqual(s['week'][-1]['day'], NOW.strftime('%Y-%m-%d'))        # 昨天（= 测试里的今天）进了 7 天对比
        self.assertGreater(s['week'][-1]['usd'], 0)


if __name__ == '__main__':
    unittest.main()
