# -*- coding: utf-8 -*-
"""
修「图片引用扩展名 / 大小写对不上」—— 记录里写的路径找不到文件，但**同一目录下有同名不同扩展名**的文件。

背景（2026-10-16 排查「绘梦点睛 03 伊布们」）：
  普通款「伊布」的封面引用是  .../collection-伊布-0001.jpg
  但 jpg→webp 优化后盘上只剩 .../collection-伊布-0001.webp（原 jpg 挪去了 data/orig/）
  ⇒ 卡片 / 编辑框读不到文件 = 空白。不是同名冲突、也不是文件丢失。

  全库 3029 条本地引用里只有这一条中招（其余 3028 条都对得上），
  所以本脚本是「兜底体检」性质，以后每次做图片优化（jpg→webp / 改名）后都该跑一次。

用法：
  python tools/fix_image_refs.py            # 干跑（默认，只报告不写盘）
  python tools/fix_image_refs.py --apply    # 真正写盘（逐文件备份 + 幂等 + bump _upd）

⚠️ 写盘前必须让用户**完全关闭**电脑端页面（页面每 20 秒会把内存快照全量写回，会盖掉脚本改动）。
"""
import json
import os
import shutil
import sys
import time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, 'data')

APPLY = '--apply' in sys.argv
STAMP = time.strftime('%Y%m%d-%H%M%S')
now_ms = int(time.time() * 1000)

IMG_EXTS = ['.webp', '.jpg', '.jpeg', '.png', '.gif', '.avif', '.bmp']


def parse_ext_list():
    return IMG_EXTS


def alt_in_same_dir(rel_path):
    """同目录下有同名不同扩展名（或仅大小写不同）的文件 → 返回它的相对路径，否则 None。"""
    if not rel_path.startswith('data/'):
        return None
    full = os.path.join(ROOT, rel_path.replace('/', os.sep))
    if os.path.exists(full):
        return None                      # 文件在，没问题
    d = os.path.dirname(full)
    if not os.path.isdir(d):
        return None                      # 目录都没有 → 真丢了，不猜
    base = os.path.splitext(os.path.basename(full))[0]
    try:
        names = os.listdir(d)
    except OSError:
        return None
    cands = [n for n in names if os.path.splitext(n)[0] == base]
    if not cands:
        return None
    # 优先 .webp，其次其它
    cands.sort(key=lambda n: (os.path.splitext(n)[1].lower() != '.webp', n))
    return rel_path.rsplit('/', 1)[0] + '/' + cands[0]


found = []          # (文件, 行_id, 名称, 旧路径, 新路径, row)
counters = {'scanned': 0, 'missing': 0, 'fixed': 0}


def walk(node, ctx):
    """递归找 imageUrl / url；能修就地改，返回改动数。"""
    changed = 0
    if isinstance(node, dict):
        for k, v in list(node.items()):
            if k in ('imageUrl', 'url') and isinstance(v, str):
                counters['scanned'] += 1
                if v.startswith('data/'):
                    alt = alt_in_same_dir(v)
                    if alt:
                        found.append((ctx['file'], ctx['id'], ctx['name'], v, alt, ctx['row']))
                        counters['fixed'] += 1
                        node[k] = alt
                        changed += 1
            else:
                changed += walk(v, ctx)
    elif isinstance(node, list):
        for v in node:
            changed += walk(v, ctx)
    return changed


def bump_upd(row, changed):
    """⚠️ 必须打 `_upd`（最后修改毫秒）—— 它同时决定三件事：
       ① 「待上传 N 条」角标（`_upd > 上次上传水位线` 才算）；
       ② 云同步只推「改过的」；③ **冲突合并时 `_upd` 较新的一方赢**。
       少了它，云端那份旧数据（内容不同、`_upd` 却一样）会在下次合并时**把修复覆盖回去**。"""
    if changed and isinstance(row, dict):
        row['_upd'] = now_ms


def process_file(path, is_main):
    with open(path, 'r', encoding='utf-8') as f:
        doc = json.load(f)
    changed_rows = []          # [(row, 改动处数)] —— 必须存 **row 对象**，不能只存 id()

    if is_main:
        main = doc.get('__main') or {}
        for mod, rows in main.items():
            if not isinstance(rows, list):
                continue
            for r in rows:
                if not isinstance(r, dict):
                    continue
                ctx = {'file': os.path.basename(path) + '  __main.' + mod,
                       'id': r.get('_id'), 'name': r.get('名称'), 'row': r}
                n = walk(r, ctx)
                if n:
                    changed_rows.append((r, n))
    else:
        rows = doc.get('rows') if isinstance(doc, dict) else doc
        if isinstance(rows, list):
            for r in rows:
                if not isinstance(r, dict):
                    continue
                ctx = {'file': os.path.basename(path),
                       'id': r.get('_id'), 'name': r.get('名称'), 'row': r}
                n = walk(r, ctx)
                if n:
                    changed_rows.append((r, n))

    total = sum(n for _, n in changed_rows)
    if total and APPLY:
        for r, n in changed_rows:
            bump_upd(r, n)
        shutil.copy2(path, path + '.bak-imgrefs-' + STAMP)
        with open(path, 'w', encoding='utf-8') as f:
            json.dump(doc, f, ensure_ascii=False, indent=1)
    return total


def main():
    main_json = os.path.join(DATA, 'lifedesk.json')
    targets = [main_json]
    for name in sorted(os.listdir(DATA)):
        if name.endswith('-data.json'):
            targets.append(os.path.join(DATA, name))
    # series 子目录也有分片
    sdir = os.path.join(DATA, 'series')
    if os.path.isdir(sdir):
        for name in sorted(os.listdir(sdir)):
            if name.endswith('-data.json'):
                targets.append(os.path.join(sdir, name))

    print('扫描文件：%d 个' % len(targets))
    total_fixed = 0
    for p in targets:
        n = process_file(p, os.path.abspath(p) == os.path.abspath(main_json))
        if n:
            total_fixed += n
            print('  · %s → %d 处' % (os.path.basename(p), n))

    print()
    print('检查 imageUrl/url：%d 条' % counters['scanned'])
    print('可修正（同目录有同名不同扩展名）：%d 条' % counters['fixed'])
    if found:
        print()
        for f, _id, name, old, new, _ in found:
            print('  %s  [%s]  %s' % (name, _id, f))
            print('      旧: %s' % old)
            print('      新: %s' % new)

    if not APPLY:
        print()
        print('【干跑】没有写盘。确认无误后加 --apply 再跑一次。')
        print('⚠️ 写盘前请让用户完全关闭电脑端页面（页面每 20 秒全量写回、会盖掉脚本改动）。')
    else:
        print()
        print('【已写盘】共修正 %d 处；每个被改的文件都留了 .bak-imgrefs-%s 备份。' % (total_fixed, STAMP))
        print('跑完请观察 40 秒确认文件 mtime 不再变化，再让用户重开页面。')


if __name__ == '__main__':
    main()
