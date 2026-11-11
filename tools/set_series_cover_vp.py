# -*- coding: utf-8 -*-
"""
把某个系列里「某一条（基准）」的封面取景参数（viewport：s / x / y / fit）复制到同系列的其它条目。

典型场景（2026-10-17）：
  「30周年纪念皮卡丘挂件」里，款式 1–7 是 {s:1, x:0, y:0, fit:'center'}，
  款式 8–30 还是默认的 {s:0.6, y:8.43}（铺满/有白条）—— 用户要「全部按款式 1（雀跃）的标准」。

只改 viewport，**不动 imageUrl**（每款自己的图当然不一样），也不碰别的字段。

用法：
  # 干跑（默认）：列出会改哪些
  python tools/set_series_cover_vp.py --series "30周年纪念皮卡丘挂件" --from "皮卡丘款式1（雀跃）"

  # 真正写盘（逐文件备份 + 幂等 + bump _upd）
  python tools/set_series_cover_vp.py --series "..." --from "..." --apply

⚠️ 写盘前必须让用户**完全关闭**电脑端页面（页面每 20 秒把内存快照全量写回，会盖掉脚本改动）。
⚠️ `_upd`（最后修改毫秒）必须打 —— 它决定「待上传」角标、增量推送，**并且冲突合并时较新的一方赢**；
   不打的话云端那份旧数据会把你这次的改动覆盖回去。
"""
import argparse
import json
import os
import shutil
import sys
import time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, 'data')
STAMP = time.strftime('%Y%m%d-%H%M%S')
NOW_MS = int(time.time() * 1000)

IMG_KEYS = ['封面', '照片', 'IP图像', '系列封面', '图片']


def find_base(row, keys, from_name):
    return (row.get('名称') == from_name) or (row.get('系列名称') == from_name)


def cover_list(row):
    for k in IMG_KEYS:
        v = row.get(k)
        if isinstance(v, list) and v and isinstance(v[0], dict) and 'imageUrl' in v[0]:
            return v
    return None


def collect_files():
    files = [os.path.join(DATA, 'lifedesk.json')]
    for name in sorted(os.listdir(DATA)):
        if name.endswith('-data.json'):
            files.append(os.path.join(DATA, name))
    sdir = os.path.join(DATA, 'series')
    if os.path.isdir(sdir):
        for name in sorted(os.listdir(sdir)):
            if name.endswith('-data.json'):
                files.append(os.path.join(sdir, name))
    return files


def iter_rows(doc, is_main):
    """产出 (行, 容器标签)"""
    if is_main:
        main = doc.get('__main') or {}
        for mod in main:
            rows = main.get(mod)
            if isinstance(rows, list):
                for r in rows:
                    if isinstance(r, dict):
                        yield r, '__main.' + mod
    else:
        rows = doc.get('rows') if isinstance(doc, dict) else doc
        if isinstance(rows, list):
            for r in rows:
                if isinstance(r, dict):
                    yield r, ''


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--series', required=True, help='系列名（精确匹配「系列」字段）')
    ap.add_argument('--from', dest='src', required=True, help='基准条目的名称')
    ap.add_argument('--apply', action='store_true', help='真正写盘（默认干跑）')
    args = ap.parse_args()

    files = collect_files()
    # 第一遍：找基准的 viewport
    base_vp = None
    base_name = None
    matched = 0
    for path in files:
        with open(path, 'r', encoding='utf-8') as f:
            doc = json.load(f)
        is_main = os.path.basename(path) == 'lifedesk.json'
        for row, _tag in iter_rows(doc, is_main):
            if row.get('系列') != args.series:
                continue
            matched += 1
            if find_base(row, None, args.src):
                cov = cover_list(row)
                if cov and isinstance(cov[0].get('viewport'), dict):
                    base_vp = dict(cov[0]['viewport'])
                    base_name = row.get('名称')

    print('系列「%s」共 %d 行' % (args.series, matched))
    if base_vp is None:
        print('✗ 没找到基准条目「%s」的封面 viewport' % args.src)
        return 1
    print('基准：%s → viewport = %s' % (base_name, json.dumps(base_vp, ensure_ascii=False)))
    print()

    # 第二遍：对比 + 改
    changed_total = 0
    same_total = 0
    todo = []
    for path in files:
        with open(path, 'r', encoding='utf-8') as f:
            raw = f.read()
        doc = json.loads(raw)
        is_main = os.path.basename(path) == 'lifedesk.json'
        n_change = 0
        for row, tag in iter_rows(doc, is_main):
            if row.get('系列') != args.series:
                continue
            cov = cover_list(row)
            if not cov:
                print('  ! 没有封面，跳过：', row.get('名称'))
                continue
            if find_base(row, None, args.src):
                same_total += 1
                continue                     # 基准自己不动
            cur = cov[0].get('viewport') or {}
            if json.dumps(cur, sort_keys=True) == json.dumps(base_vp, sort_keys=True):
                same_total += 1
                continue
            todo.append((os.path.basename(path), row.get('名称'), cur, dict(base_vp)))
            cov[0]['viewport'] = dict(base_vp)
            if '_upd' in row:
                row['_upd'] = NOW_MS
            n_change += 1

        if n_change and args.apply:
            shutil.copy2(path, path + '.bak-setvp-' + STAMP)
            with open(path, 'w', encoding='utf-8') as f:
                json.dump(doc, f, ensure_ascii=False, indent=1)
        changed_total += n_change

    for f, name, cur, new in todo:
        print('  · %-26s %s' % (name, f))
        print('      旧: %s' % json.dumps(cur, ensure_ascii=False))
        print('      新: %s' % json.dumps(new, ensure_ascii=False))
    print()
    print('需要改：%d 条 | 已经是基准值：%d 条' % (changed_total, same_total))
    if not args.apply:
        print()
        print('【干跑】没有写盘。确认无误后加 --apply。')
        print('⚠️ 写盘前请让用户完全关闭电脑端页面（页面每 20 秒全量写回）。')
    else:
        print()
        print('【已写盘】改了 %d 条，备份后缀 .bak-setvp-%s；bump _upd = %d。' % (changed_total, STAMP, NOW_MS))
        print('写完观察 40 秒确认 mtime 不再变化，再让用户重开页面 + 点 ☁ 上传推 D1。')
    return 0


if __name__ == '__main__':
    sys.exit(main())
