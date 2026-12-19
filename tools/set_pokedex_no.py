# -*- coding: utf-8 -*-
"""
set_pokedex_no.py —— 按「全国图鉴编号」给某个系列 / 小类的记录填「编号」字段

为什么需要它：库里的「编号」还兼着**排序键**（numKey 解析数字+字母后缀），
宝可梦题材的系列统一用图鉴号填，相关的一批自然排在一起。手工填易错（伊布家族错位就是这么来的）。

名称来源：PokeAPI 官方 CSV 的简体中文表（tools/_pokedex_names_zh.csv，
下载地址见 README 里的提示；缺失时本脚本会给出下载命令）。

用法：
  # 干跑：只看「名称 → 旧编号 → 新编号」对照
  python tools/set_pokedex_no.py --series "精灵球扣毛绒挂件" --all
  python tools/set_pokedex_no.py --series "掌心Fit系列" --only-empty

  # 确认无误后写盘（自动备份 *.bak-no-<时间戳>）
  python tools/set_pokedex_no.py --series "精灵球扣毛绒挂件" --all --apply

参数：
  --series     系列名（精确匹配记录里的「系列」字段）
  --sub        可选，再按「小类」过滤
  --only-empty 只填「编号」为空的记录（默认行为对 --all 之外生效）
  --all        全部重填（覆盖已有编号，用于修错）
  --fix-names  "旧名=新名" 形式的别名修正，如 --fix-names 飘浮泡泡=飘浮泡泡

说明：
  · 名称带括号的（形态记录，如「谜拟丘（化形）」）只取括号前的基础名匹配，
    但默认**不重填**已有编号的形态记录（它们的编号靠 formCode 排序，见 pkSortKey）。
  · 匹配不到的记录会列出来，不会瞎填。
"""
import argparse
import csv
import io
import json
import os
import shutil
import sys
import time
import glob

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CSV_PATH = os.path.join(ROOT, 'tools', '_pokedex_names_zh.csv')
ZH_HANS = '12'


def load_names():
    if not os.path.exists(CSV_PATH):
        sys.exit('缺少 %s\n下载：\n  python -c "import urllib.request;open(r\'%s\',\'wb\').write('
                 'urllib.request.urlopen(\'https://cdn.jsdelivr.net/gh/PokeAPI/pokeapi@master/data/v2/csv/'
                 'pokemon_species_names.csv\').read())"' % (CSV_PATH, CSV_PATH))
    name2id = {}
    dup = {}
    for r in csv.DictReader(io.open(CSV_PATH, encoding='utf-8')):
        if r['local_language_id'] != ZH_HANS:
            continue
        n = (r['name'] or '').strip()
        if not n:
            continue
        sid = int(r['pokemon_species_id'])
        if n in name2id and name2id[n] != sid:
            dup.setdefault(n, set()).add(name2id[n])
            dup[n].add(sid)
        name2id.setdefault(n, sid)
    return name2id, dup


def iter_shard_files():
    files = sorted(glob.glob(os.path.join(ROOT, 'data', '*-data.json')))
    files += sorted(glob.glob(os.path.join(ROOT, 'data', 'series', '*-data.json')))
    files += sorted(glob.glob(os.path.join(ROOT, 'data', 'ip', '*-data.json')))
    files += sorted(glob.glob(os.path.join(ROOT, 'data', 'ip', '*', '*-data.json')))
    return files


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--series', required=True)
    ap.add_argument('--sub', default='')
    ap.add_argument('--only-empty', action='store_true')
    ap.add_argument('--all', action='store_true')
    ap.add_argument('--fix-names', nargs='*', default=[], help='旧名=新名')
    ap.add_argument('--apply', action='store_true')
    a = ap.parse_args()

    aliases = {}
    for s in a.fix_names:
        if '=' in s:
            k, v = s.split('=', 1)
            aliases[k.strip()] = v.strip()

    name2id, dup = load_names()
    now = int(time.time() * 1000)
    ts = time.strftime('%Y%m%d-%H%M%S')

    plan = {}       # 文件 -> {'doc': 加载的文档, 'items': [(行, 名称, 旧编号, 新编号)]}
    missing = []
    conflicts = []
    for f in iter_shard_files():
        try:
            d = json.load(io.open(f, encoding='utf-8'))
        except Exception:
            continue
        rows = d.get('rows') if isinstance(d, dict) else None
        if not isinstance(rows, list):
            continue
        for r in rows:
            if not isinstance(r, dict):
                continue
            if str(r.get('系列') or '') != a.series:
                continue
            if a.sub and str(r.get('小类') or '') != a.sub:
                continue
            old = str(r.get('编号') or '').strip()
            if old and not a.all:
                continue
            nm = str(r.get('名称') or '').strip()
            base = nm.split('（')[0].split('(')[0]
            key = aliases.get(base, base)
            sid = name2id.get(key)
            if sid is None:
                missing.append((os.path.basename(f), nm, old))
                continue
            new = '%04d' % sid
            if old == new:
                continue
            plan.setdefault(f, {'doc': d, 'items': []})['items'].append((r, nm, old, new))

    # 同分片内撞号检查（不同系列之间撞号不致命，但要说出来）
    for f, entry in plan.items():
        d = entry['doc']
        items = entry['items']
        others = {}
        target_ids = set(id(r) for r, _, _, _ in items)
        for r in d.get('rows') or []:
            if id(r) in target_ids:
                continue
            no = str(r.get('编号') or '').strip()
            if no:
                others.setdefault(no, []).append('%s/%s' % (r.get('系列') or '?', r.get('名称')))
        for r, nm, old, new in items:
            if new in others:
                conflicts.append((nm, new, others[new]))

    total = sum(len(v['items']) for v in plan.values())
    print('=== 计划 %d 条 ===' % total)
    for f, entry in plan.items():
        items = entry['items']
        print('\n[%s] %d 条' % (os.path.basename(f), len(items)))
        for r, nm, old, new in sorted(items, key=lambda t: t[3]):
            print('   %-8s %-4s → %-4s  (%s)' % (nm, old or '(空)', new, str(r.get('状态'))))
    if conflicts:
        print('\n⚠ 同分片撞号（不同系列之间，功能无碍，仅供知悉）：')
        for nm, new, who in conflicts:
            print('   %s → %s 已被 %s 占用' % (nm, new, '、'.join(who)))
    if missing:
        print('\n⚠ 匹配不到图鉴号（未填）：')
        for f, nm, old in missing:
            print('   %-10s %-6s (%s)' % (nm, old or '(空)', f))
    if dup:
        print('\nℹ 官方表里重名的条目（脚本取最小 id，若有疑问请核对）：')
        for n, ids in list(dup.items())[:10]:
            print('   %s → %s' % (n, sorted(ids)))

    if not a.apply:
        print('\n干跑结束（加 --apply 写盘）')
        return
    if not total:
        print('没有需要写的内容')
        return

    for f, entry in plan.items():
        d = entry['doc']
        items = entry['items']
        for r, nm, old, new in items:
            r['编号'] = new
            r['_upd'] = now
            r['_rev'] = (r.get('_rev') or 0) + 1
        bak = f + '.bak-no-' + ts
        shutil.copyfile(f, bak)
        json.dump(d, io.open(f, 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
        print('已写 %s（%d 条），备份 %s' % (os.path.basename(f), len(items), os.path.basename(bak)))


if __name__ == '__main__':
    main()
