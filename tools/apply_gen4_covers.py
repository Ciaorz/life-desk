#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
apply_gen4_covers.py — 把「全图鉴金属徽章 · 第四世代」的封面写进 data/徽章-data.json。

输入：
  · E:\\自制软件\\存图文件夹\\全图鉴金属徽章-第四代\\_prefill.json  {编号: 文件名}
  · pair-images/ 下的图片
  · FORMS：同编号多形态（结草儿/结草贵妇 的另一种蓑衣），按 0351 飘浮泡泡的做法补一行

做的事：
  1. 图片原样拷到 data/images/series/徽章-封面-05/徽章-{名称}-{编号}.webp
  2. 写封面字段 [{imageUrl, viewport:{s:1.7,x:0,y:0,v:2,fit:'center'}}]，_rev+1、_upd=now
  3. 追加形态行（新 _id、formCode、_rev=1）
  4. 之后跑 tools/gen_thumbs.py 生成 400px 缩略图

用法：
  python tools/apply_gen4_covers.py            # 预演
  python tools/apply_gen4_covers.py --apply    # 真正写盘
"""
import io
import json
import os
import random
import shutil
import string
import sys
import time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, 'data')
SHARD = os.path.join(DATA, '徽章-data.json')
SRC_DIR = r'E:\自制软件\存图文件夹\全图鉴金属徽章-第四代'
IMG_DIR = os.path.join(DATA, 'images', 'series', '徽章-封面-05')
REL_DIR = 'data/images/series/徽章-封面-05'
SERIES = '全图鉴金属徽章'
VIEWPORT = {'s': 1.7, 'x': 0, 'y': 0, 'v': 2, 'fit': 'center'}

# 同编号多形态：编号 -> [(名称, formCode, 文件名)]
FORMS = {
    '0412': [('结草儿（沙地蓑衣）', '02', 'i1_O1CN01VjyBnuDMmZL1chua.webp')],
    '0413': [('结草贵妇（垃圾蓑衣）', '02', 'i4_O1CN01KQBEhiwNpRG1chua.webp')],
}


def new_id():
    chars = string.ascii_lowercase + string.digits
    return 'l_' + ''.join(random.choice(chars) for _ in range(13))


def now_ms():
    return int(time.time() * 1000)


def main():
    apply = '--apply' in sys.argv
    prefill = json.load(io.open(os.path.join(SRC_DIR, '_prefill.json'), encoding='utf-8'))
    doc = json.load(io.open(SHARD, encoding='utf-8'))
    rows = doc['rows']
    ser = [r for r in rows if r.get('系列') == SERIES]

    plans = []   # (row, name, file, 编号)
    missing = []
    for no, fn in sorted(prefill.items()):
        cands = [r for r in ser if str(r.get('编号')) == no and not r.get('formCode')]
        if len(cands) != 1:
            missing.append((no, 'row count %d' % len(cands)))
            continue
        plans.append((cands[0], cands[0]['名称'], fn, no))

    # 形态行
    new_rows = []
    ts = now_ms()
    for no, forms in FORMS.items():
        base = [r for r in ser if str(r.get('编号')) == no and not r.get('formCode')][0]
        for name, code, fn in forms:
            exists = [r for r in ser if str(r.get('编号')) == no and r.get('formCode') == code]
            if exists:
                plans.append((exists[0], name, fn, no))
                continue
            nr = json.loads(json.dumps(base))
            nr['_id'] = new_id()
            nr['名称'] = name
            nr['formCode'] = code
            nr['状态'] = ['云游']
            nr['封面'] = []
            nr['持有'] = 0
            nr['_rev'] = 1
            nr['_upd'] = ts
            new_rows.append(nr)
            plans.append((nr, name, fn, no))

    # 校验源文件
    for row, name, fn, no in plans:
        fp = os.path.join(SRC_DIR, 'pair-images', fn)
        if not os.path.exists(fp):
            missing.append((no, 'no file ' + fn))
    if missing:
        print('⚠ 有问题，中止:', missing[:10])
        return 1

    print('准备写入 %d 条封面（其中新增形态行 %d 条）' % (len(plans), len(new_rows)))
    for row, name, fn, no in plans[:5]:
        print('  e.g.', no, name, '<-', fn)

    if not apply:
        print('— 预演结束，未写盘。加 --apply 真正写入。')
        return 0

    os.makedirs(IMG_DIR, exist_ok=True)
    ts_bak = time.strftime('%Y%m%d-%H%M%S')
    shutil.copy2(SHARD, SHARD + '.bak-gen4-' + ts_bak)
    print('已备份 ->', os.path.basename(SHARD) + '.bak-gen4-' + ts_bak)

    now = now_ms()
    for row, name, fn, no in plans:
        dst_name = '徽章-%s-%s.webp' % (name, no)
        shutil.copy2(os.path.join(SRC_DIR, 'pair-images', fn), os.path.join(IMG_DIR, dst_name))
        row['封面'] = [{'imageUrl': '%s/%s' % (REL_DIR, dst_name), 'viewport': dict(VIEWPORT)}]
        row['_rev'] = int(row.get('_rev') or 0) + 1
        row['_upd'] = now

    rows.extend(new_rows)
    doc['rows'] = rows
    with io.open(SHARD, 'w', encoding='utf-8', newline='\n') as f:
        json.dump(doc, f, ensure_ascii=False, indent=2)
    print('已写入', os.path.relpath(SHARD, ROOT), '，总行数', len(rows))
    return 0


if __name__ == '__main__':
    sys.exit(main())
