#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
build_gen4_pair_tool.py — 生成「全图鉴金属徽章 · 第四代」配对工具。

与第三代同一套工具（同文件夹里 配对工具.html 的模板）：
  · NAMES  = 徽章-data.json 里 全图鉴金属徽章 系列 0387–0493 的 107 条（编号 + 名称）
  · IMGS   = pair-images/ 下现有的图片（文件名、url），可选 _imgs.json 里的 dup 提示
  · TODO_FROM = '0387'，localStorage key = badge4-pairs

用法：
  python tools/build_gen4_pair_tool.py            # 用旧工具模板生成
  python tools/build_gen4_pair_tool.py --imgs-from <dir>   # 图片目录（默认同目录 pair-images）
"""
import glob
import io
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TPL = r'E:\自制软件\存图文件夹\全图鉴金属徽章-第三代\配对工具.html'
OUT_DIR = r'E:\自制软件\存图文件夹\全图鉴金属徽章-第四代'
DATA = os.path.join(ROOT, 'data', '徽章-data.json')


def load_names():
    d = json.load(io.open(DATA, encoding='utf-8'))
    rows = [r for r in d['rows'] if r.get('系列') == '全图鉴金属徽章']
    g4 = [r for r in rows if str(r.get('编号') or '').strip().isdigit()
          and 387 <= int(str(r.get('编号'))) <= 493]
    g4.sort(key=lambda r: int(r['编号']))
    seen = set()
    out = []
    for r in g4:
        no = str(r['编号']).strip()
        if no in seen:
            continue
        seen.add(no)
        out.append({'no': no, 'name': r.get('名称') or ''})
    return out


def main():
    os.makedirs(os.path.join(OUT_DIR, 'pair-images'), exist_ok=True)
    names = load_names()
    img_dir = os.path.join(OUT_DIR, 'pair-images')
    dup_map = {}
    mj = os.path.join(OUT_DIR, '_imgs.json')
    if os.path.exists(mj):
        try:
            for x in json.load(io.open(mj, encoding='utf-8')):
                if x.get('file'):
                    dup_map[x['file']] = x.get('dup')
        except Exception:
            pass
    imgs = []
    for fp in sorted(glob.glob(os.path.join(img_dir, '*'))):
        fn = os.path.basename(fp)
        if not re.search(r'\.(jpe?g|png|webp|gif)$', fn, re.I):
            continue
        imgs.append({'file': fn, 'dup': dup_map.get(fn), 'url': 'pair-images/' + fn})

    s = io.open(TPL, encoding='utf-8').read()
    s = re.sub(r'const NAMES\s*=\s*\[.*?\];', lambda m: 'const NAMES = ' + json.dumps(names, ensure_ascii=False) + ';',
               s, count=1, flags=re.S)
    s = re.sub(r'const IMGS\s*=\s*\[.*?\];', lambda m: 'const IMGS = ' + json.dumps(imgs, ensure_ascii=False) + ';',
               s, count=1, flags=re.S)
    s = s.replace("const TODO_FROM = '0297';", "const TODO_FROM = '0387';")
    # 预填配对（默认值；localStorage 里已有用户改动时不覆盖）
    pf = os.path.join(OUT_DIR, '_prefill.json')
    prefill = json.load(io.open(pf, encoding='utf-8')) if os.path.exists(pf) else {}
    s = s.replace("let pairs = {};", "const PREPAIRS = " + json.dumps(prefill, ensure_ascii=False) + ";\nlet pairs = {};", 1)
    s = s.replace("try { pairs = JSON.parse(localStorage.getItem('badge3-pairs') || '{}') || {}; } catch(e){ pairs = {}; }",
                  "try { pairs = JSON.parse(localStorage.getItem('badge3-pairs') || '{}') || {}; } catch(e){ pairs = {}; }\nif (!Object.keys(pairs).length) pairs = Object.assign({}, PREPAIRS);", 1)
    s = s.replace('badge3-pairs', 'badge4-pairs')
    s = s.replace('第三代配对', '第四代配对')
    out = os.path.join(OUT_DIR, '配对工具.html')
    io.open(out, 'w', encoding='utf-8', newline='\n').write(s)
    print('names', len(names), 'imgs', len(imgs), '->', out)


if __name__ == '__main__':
    main()
