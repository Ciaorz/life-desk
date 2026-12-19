#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""parse_tmall_sku.py — 从桌面「宝可梦」保存的天猫商品页里解析完整的颜色分类 SKU（名称 + 图片地址）。
用法: python tools/parse_tmall_sku.py  -> 写 data/_gen4_sku.json（或打印）"""
import glob
import io
import json
import os
import re
import sys

DESKTOP = r'C:\Users\biode\Desktop\宝可梦'
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'tools', '_gen4', 'sku.json')


def find_array(s, start):
    j = s.find('[', start)
    depth = 0
    k = j
    instr = False
    esc = False
    while k < len(s):
        ch = s[k]
        if instr:
            if esc:
                esc = False
            elif ch == chr(92):
                esc = True
            elif ch == '"':
                instr = False
        else:
            if ch == '"':
                instr = True
            elif ch == '[':
                depth += 1
            elif ch == ']':
                depth -= 1
                if depth == 0:
                    break
        k += 1
    return s[j:k + 1]


def main():
    f = glob.glob(os.path.join(DESKTOP, '*.html'))[0]
    s = io.open(f, encoding='utf-8', errors='replace').read()
    i = s.find('"props":')
    arr = json.loads(find_array(s, i))
    vals = arr[0]['values']
    out = []
    for v in vals:
        img = v.get('image') or ''
        m = re.search(r'/(O1CN0[A-Za-z0-9]+)_!!', img)
        out.append({'vid': v.get('vid'), 'name': v.get('name'), 'image': img, 'file': m.group(1) if m else ''})
    json.dump(out, io.open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('parsed', len(out), '->', OUT)
    for n, x in enumerate(out, 1):
        print(n, x['name'], x['file'])
    return 0


if __name__ == '__main__':
    sys.exit(main())
