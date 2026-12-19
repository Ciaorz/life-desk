#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
apply_gen4_from_sku.py — 用保存的天猫商品页解析出的 111 个 SKU（名字+图片地址）重做
「全图鉴金属徽章 · 第四世代」的全部封面（含特殊形态）。

数据来源：tools/_gen4/sku.json（由 tools/parse_tmall_sku.py 从桌面保存的网页解析）
  e.g. {"name": "结草贵妇（砂土蓑衣）款", "image": "https://gw.alicdn.com/.../O1CN...jpg", "file": "O1CN..."}

做法：
  1. 下载全部 111 张图（缓存到 tools/_gen4/sku-images/<file>.jpg_.webp）
  2. 清掉昨天临时加的形态行（结草儿（沙地蓑衣）、结草贵妇（垃圾蓑衣）02）
  3. 0387–0493 所有基础行的封面先清空，再按 SKU 名称回填：
       基础种（含带（…）但只有一种形态的：结草儿 草木蓑衣 / 樱花儿 阴天 / 洛托姆 / 骑拉帝纳 别种 / 谢米 陆上）
         -> 写入该编号的基础行
       多形态的额外几条 -> 新增同编号 formCode 行（按飘浮泡泡 0351 的做法）：
         0413 结草贵妇（砂土蓑衣） formCode 02、结草贵妇（垃圾蓑衣） formCode 03
         0422 无壳海兔（东海） formCode 02
         0423 海兔兽（东海） formCode 02
  4. 图片写入 data/images/series/徽章-封面-05/徽章-{名称}-{编号}.webp（800×800 原样 webp）

用法：
  python tools/apply_gen4_from_sku.py            # 预演
  python tools/apply_gen4_from_sku.py --apply    # 真写盘
"""
import io
import json
import os
import random
import shutil
import string
import sys
import time
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, 'data')
SHARD = os.path.join(DATA, '徽章-data.json')
CACHE = os.path.join(ROOT, 'tools', '_gen4', 'sku-images')
SKU_JSON = os.path.join(ROOT, 'tools', '_gen4', 'sku.json')
IMG_DIR = os.path.join(DATA, 'images', 'series', '徽章-封面-05')
REL_DIR = 'data/images/series/徽章-封面-05'
THUMB_DIR = os.path.join(DATA, 'thumbs', 'series', '徽章-封面-05')
SERIES = '全图鉴金属徽章'
VIEWPORT = {'s': 1.7, 'x': 0, 'y': 0, 'v': 2, 'fit': 'center'}

# SKU 名（去掉「款」）里带形态说明的：要么直接落到基础行，要么新增 formCode 行
BASE_ALIAS = {
    '结草儿（草木蓑衣）': '0412',
    '结草贵妇（草木蓑衣）': '0413',
    '樱花儿（阴天形态）': '0421',
    '无壳海兔（西海）': '0422',
    '海兔兽（西海）': '0423',
    '洛托姆（洛托姆的样子）': '0479',
    '骑拉帝纳（别种形态）': '0487',
    '谢米（陆上形态）': '0492',
}
FORM_ROWS = {
    '结草贵妇（砂土蓑衣）': ('0413', '02'),
    '结草贵妇（垃圾蓑衣）': ('0413', '03'),
    '无壳海兔（东海）': ('0422', '02'),
    '海兔兽（东海）': ('0423', '02'),
}
OLD_FORM_NAMES = {'结草儿（沙地蓑衣）', '结草贵妇（垃圾蓑衣）'}


def new_id():
    chars = string.ascii_lowercase + string.digits
    return 'l_' + ''.join(random.choice(chars) for _ in range(13))


def now_ms():
    return int(time.time() * 1000)


def download(sku, force=False):
    os.makedirs(CACHE, exist_ok=True)
    fp = os.path.join(CACHE, sku['file'] + '.webp')
    if (not force) and os.path.exists(fp) and os.path.getsize(fp) > 1500:
        return fp
    url = sku['image'] + '_.webp'
    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
    with urllib.request.urlopen(req, timeout=20) as r:
        data = r.read()
    if len(data) < 1500 or data[:4] != b'RIFF':
        raise RuntimeError('bad image ' + url + ' size=%d' % len(data))
    io.open(fp, 'wb').write(data)
    return fp


def main():
    apply = '--apply' in sys.argv
    skus = json.load(io.open(SKU_JSON, encoding='utf-8'))
    doc = json.load(io.open(SHARD, encoding='utf-8'))
    rows = doc['rows']
    ser = [r for r in rows if r.get('系列') == SERIES]
    base = {}
    for r in ser:
        if not r.get('formCode') and str(r.get('编号', '')).isdigit():
            base[str(r['编号'])] = r
    g4 = [n for n in base if 387 <= int(n) <= 493]

    # ---- 解析 111 个 SKU -> 目标行 ----
    plan = []   # (target_name, 编号, formCode or '', sku)
    new_specs = []   # (name, 编号, formCode, sku)
    seen_targets = set()
    for sku in skus:
        nm = sku['name']
        if nm.endswith('款'):
            nm = nm[:-1]
        if nm in FORM_ROWS:
            no, code = FORM_ROWS[nm]
            key = (nm, no, code)
            if key not in seen_targets:
                seen_targets.add(key); new_specs.append((nm, no, code, sku))
            continue
        if nm in BASE_ALIAS:
            no = BASE_ALIAS[nm]
            plan.append((base[no]['名称'], no, sku))
            continue
        # 普通名字：找基础行
        cands = [n for n in g4 if base[n]['名称'] == nm]
        if len(cands) != 1:
            print('⚠ 无法匹配 SKU:', nm)
            return 1
        plan.append((nm, cands[0], sku))

    print('SKU 总数', len(skus), '→ 基础种封面', len(plan), '+ 新增形态行', len(new_specs))
    if len(plan) + len(new_specs) != len(skus):
        print('⚠ 数量对不上', len(plan) + len(new_specs), len(skus)); return 1
    # 每个基础种最多一个 SKU
    nos = [no for _, no, _ in plan]
    if len(set(nos)) != len(nos):
        print('⚠ 基础种重复:', [n for n in set(nos) if nos.count(n) > 1]); return 1

    if not apply:
        for nm, no, code, sku in new_specs:
            print('  新增形态行:', no, nm, 'formCode', code, sku['file'])
        print('— 预演结束。加 --apply 真写盘。')
        return 0

    # ---- 下载全部图片 ----
    t0 = time.time()
    bad = []
    files = {}
    for sku in skus:
        try:
            files[sku['file']] = download(sku)
        except Exception as e:
            bad.append((sku['name'], str(e)[:80]))
    if bad:
        print('⚠ 下载失败', bad); return 1
    print('下载/缓存 %d 张，耗时 %.1fs' % (len(files), time.time() - t0))

    # ---- 备份 & 清旧 ----
    ts = time.strftime('%Y%m%d-%H%M%S')
    shutil.copy2(SHARD, SHARD + '.bak-gen4sku-' + ts)
    print('已备份 ->', os.path.basename(SHARD) + '.bak-gen4sku-' + ts)

    # 删掉昨天临时加的形态行
    before = len(rows)
    rows = [r for r in rows if not (r.get('系列') == SERIES and r.get('名称') in OLD_FORM_NAMES and r.get('formCode'))]
    print('清掉旧临时形态行', before - len(rows))

    # 重置 0387–0493 封面
    for n in g4:
        base[n]['封面'] = []

    # 重建图片文件夹
    if os.path.isdir(IMG_DIR):
        shutil.rmtree(IMG_DIR)
    if os.path.isdir(THUMB_DIR):
        shutil.rmtree(THUMB_DIR)
    os.makedirs(IMG_DIR, exist_ok=True)

    now = now_ms()

    def set_cover(row, name, no, sku):
        dst = '徽章-%s-%s.webp' % (name, no)
        shutil.copy2(files[sku['file']], os.path.join(IMG_DIR, dst))
        row['封面'] = [{'imageUrl': '%s/%s' % (REL_DIR, dst), 'viewport': dict(VIEWPORT)}]
        row['_rev'] = int(row.get('_rev') or 0) + 1
        row['_upd'] = now

    for name, no, sku in plan:
        set_cover(base[no], name, no, sku)

    # 新增形态行
    added = 0
    for name, no, code, sku in new_specs:
        exist = [r for r in rows if r.get('系列') == SERIES and str(r.get('编号')) == no and r.get('formCode') == code]
        if exist:
            row = exist[0]
        else:
            row = json.loads(json.dumps(base[no]))
            row['_id'] = new_id()
            row['名称'] = name
            row['formCode'] = code
            row['状态'] = ['云游']
            row['封面'] = []
            row['持有'] = 0
            row['_rev'] = 1
            row['_upd'] = now
            rows.append(row)
            added += 1
        set_cover(row, name, no, sku)

    doc['rows'] = rows
    with io.open(SHARD, 'w', encoding='utf-8', newline='\n') as f:
        json.dump(doc, f, ensure_ascii=False, indent=2)
    print('已写入', os.path.relpath(SHARD, ROOT), '总行数', len(rows), '新增形态行', added)
    print('封面文件数', len(os.listdir(IMG_DIR)))
    return 0


if __name__ == '__main__':
    sys.exit(main())
