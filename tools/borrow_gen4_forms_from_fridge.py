#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
borrow_gen4_forms_from_fridge.py — 第四世代「全图鉴金属徽章」缺的特殊形态，
从「30周年冰箱贴」借图补齐（含 超级进化 形态）。

背景：徽章第四世代 SKU 只有 111 款（107 种 + 结草贵妇2/无壳海兔东海/海兔兽东海），
      冰箱贴第四世代有 134 条（123 常规图鉴含全部形态 + 11 超级进化）。
      两者对比后，把徽章缺的 23 条从冰箱贴复制过来（名称/formCode/特殊形态/属性等照搬，
      封面直接拷冰箱贴的封面文件到 徽章-封面-05 并沿用冰箱贴的取景 viewport）。

用法：
  python tools/borrow_gen4_forms_from_fridge.py            # 预演
  python tools/borrow_gen4_forms_from_fridge.py --apply    # 真写盘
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
BADGE = os.path.join(DATA, '徽章-data.json')
FRIDGE = os.path.join(DATA, '冰箱贴-data.json')
IMG_DIR = os.path.join(DATA, 'images', 'series', '徽章-封面-05')
REL_DIR = 'data/images/series/徽章-封面-05'
SERIES_B = '全图鉴金属徽章'
SERIES_F = '30周年冰箱贴'

# 冰箱贴里这些「形态名」其实等于徽章已有的基础行（SKU 已给它们配了图），不重复建行
COVERED_BY_BASE = {
    ('0412', '结草儿（草木蓑衣）'),
    ('0413', '结草贵妇（草木蓑衣）'),
    ('0421', '樱花儿（阴天形态）'),
    ('0422', '无壳海兔（西海）'),
    ('0423', '海兔兽（西海）'),
    ('0479', '洛托姆的样子'),
    ('0487', '骑拉帝纳（别种形态）'),
    ('0492', '谢米（陆上形态）'),
}
# 个别行 formCode 调整：樱花儿（晴天形态）在冰箱贴是基础行(code '')，徽章里基础行是 樱花儿(阴天图) → 给 02
CODE_OVERRIDE = {('0421', '樱花儿（晴天形态）'): '02'}


def new_id():
    chars = string.ascii_lowercase + string.digits
    return 'l_' + ''.join(random.choice(chars) for _ in range(13))


def now_ms():
    return int(time.time() * 1000)


def main():
    apply = '--apply' in sys.argv
    fdoc = json.load(io.open(FRIDGE, encoding='utf-8'))
    bdoc = json.load(io.open(BADGE, encoding='utf-8'))
    frows = [r for r in fdoc['rows'] if r.get('系列') == SERIES_F and str(r.get('编号', '')).isdigit()
             and 387 <= int(r['编号']) <= 493]
    brows = [r for r in bdoc['rows'] if r.get('系列') == SERIES_B]
    have = {(str(r.get('编号')), r.get('名称')) for r in brows}

    todo = []
    skip_exist = 0
    skip_base = 0
    for fr in frows:
        key = (str(fr.get('编号')), fr.get('名称'))
        if key in have:
            skip_exist += 1
            continue
        if key in COVERED_BY_BASE:
            skip_base += 1
            continue
        todo.append(fr)
    print('冰箱贴 g4 行数', len(frows), '| 徽章已有同名', skip_exist, '| 已被基础行覆盖', skip_base, '| 要补', len(todo))
    for fr in todo:
        cv = (fr.get('封面') or [None])[0]
        print('  +', fr['编号'], fr['名称'], 'formCode', CODE_OVERRIDE.get((fr['编号'], fr['名称']), fr.get('formCode') or ''),
              '特殊形态', fr.get('特殊形态'), '<-', os.path.basename((cv or {}).get('imageUrl', '') or '(无封面)'))
    if not apply:
        print('— 预演结束。加 --apply 真写盘。')
        return 0

    ts = time.strftime('%Y%m%d-%H%M%S')
    shutil.copy2(BADGE, BADGE + '.bak-borrow-' + ts)
    print('已备份 ->', os.path.basename(BADGE) + '.bak-borrow-' + ts)

    os.makedirs(IMG_DIR, exist_ok=True)
    now = now_ms()
    added = 0
    for fr in todo:
        no = str(fr['编号']); nm = fr['名称']; key = (no, nm)
        code = CODE_OVERRIDE.get(key, fr.get('formCode') or '')
        cv = (fr.get('封面') or [None])[0]
        if not cv or not cv.get('imageUrl'):
            print('  ⚠ 冰箱贴该行无封面，跳过:', no, nm); continue
        rel = cv['imageUrl']
        src = os.path.join(DATA, rel[len('data/'):]) if rel.startswith('data/') else rel
        if not os.path.exists(src):
            print('  ⚠ 源图不存在，跳过:', no, nm, src); continue
        dst_name = '徽章-%s-%s.webp' % (nm, no)
        shutil.copy2(src, os.path.join(IMG_DIR, dst_name))
        nr = {
            '_id': new_id(), '名称': nm, '大类': '周边', '小类': '徽章', 'IP': '宝可梦',
            '系列': SERIES_B, '编号': no, '状态': ['云游'], '存储地点': None,
            '购入日期': None, '购入价格': 0, '购入渠道': None, '短评': None,
            '持有': 0, '端盒': False, '隐藏款': False, '_upd': now, '_rev': 1,
            '属性': fr.get('属性') or '', '副属性': fr.get('副属性') or '',
            '世代组': fr.get('世代组') or '第四世代', 'formCode': code,
            '特殊形态': fr.get('特殊形态') or '常规图鉴', '图鉴组': fr.get('图鉴组') or '',
            '地区': fr.get('地区') or '', '品牌': fr.get('品牌') or '宝上海',
            '封面': [{'imageUrl': '%s/%s' % (REL_DIR, dst_name), 'viewport': dict(cv.get('viewport') or {'s': 1, 'x': 0, 'y': 0, 'v': 2, 'fit': 'center'})}],
        }
        bdoc['rows'].append(nr)
        added += 1

    with io.open(BADGE, 'w', encoding='utf-8', newline='\n') as f:
        json.dump(bdoc, f, ensure_ascii=False, indent=2)
    print('已写入', os.path.relpath(BADGE, ROOT), '总行数', len(bdoc['rows']), '新增', added)
    return 0


if __name__ == '__main__':
    sys.exit(main())
