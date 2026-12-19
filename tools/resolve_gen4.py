#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
resolve_gen4.py — 把 OCR 抄下来的 i1–i4 文件名用「易混字符变体穷举 + 直链探测」校正成真实文件名，
并下载到 pair-images/。

用法：
  python tools/resolve_gen4.py            # 只探测、打印结果（不下载）
  python tools/resolve_gen4.py --apply    # 探测并把命中的图下到 第四代/pair-images/
"""
import io
import json
import os
import re
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor

OUT_DIR = r'E:\自制软件\存图文件夹\全图鉴金属徽章-第四代'
IMG_DIR = os.path.join(OUT_DIR, 'pair-images')
CDN = 'https://gw.alicdn.com/bao/uploaded/{folder}/2214696073021/{name}_!!2214696073021.jpg_.webp'

# 从两张截图逐行抄下来的候选（folder, 名字）——名字里易混字符可能抄错，后面会穷举
CANDIDATES = [
    ('i1', 'O1CN01AEwHS8UXr4I1chua'),
    ('i1', 'O1CN01CoaEvHzJFvF1chua'),
    ('i1', 'O1CN01Ee5WBiEiNDI1chua'),
    ('i1', 'O1CN01IJ4nTNq4vnF1chua'),
    ('i1', 'O1CN01KcfyBUVni0H1chua'),
    ('i1', 'O1CN01NFi37y9kEQF1chua'),
    ('i1', 'O1CN01SFY5a0piU0D1chua'),
    ('i1', 'O1CN01VjyBnuDMmZL1chua'),
    ('i1', 'O1CN01XVhhfOhReSE1chua'),
    ('i1', 'O1CN01eeOQElrMaqE1chua'),
    ('i1', 'O1CN01f665LAPaFil1chua'),
    ('i1', 'O1CN01fppaTLLk4ML1chua'),
    ('i1', 'O1CN01igqIL0aG83B1chua'),
    ('i1', 'O1CN01lrwo5AFtO3E1chua'),
    ('i1', 'O1CN015uvSlxrDx1K1chua'),
    ('i1', 'O1CN017yO0BnAYdMH1chua'),
    ('i2', 'O1CN01JADtbmqykeD1chua'),
    ('i2', 'O1CN01LHWv5ZbQK1F1chua'),
    ('i2', 'O1CN01LwJTkVKJilH1chua'),
    ('i2', 'O1CN01Szr6IG4jGvG1chua'),
    ('i2', 'O1CN01UNCz66yy7gK1chua'),
    ('i2', 'O1CN01aXcwCrWWK0G1chua'),
    ('i2', 'O1CN01ajZk1KRg3XG1chua'),
    ('i2', 'O1CN01iQ3Aw62wwrJ1chua'),
    ('i2', 'O1CN01ohVDNMTiZ1F1chua'),
    ('i2', 'O1CN01sByfuvt4UBI1chua'),
    ('i2', 'O1CN01uFs5rPIDWkF1chua'),
    ('i2', 'O1CN01vb0krUTfNYC1chua'),
    ('i2', 'O1CN013JHD9s1Lq6H1chua'),
    ('i2', 'O1CN017XIXJ98g1EH1chua'),
    ('i3', 'O1CN01Fqi1JF9oWrK1chua'),
    ('i3', 'O1CN01GkKLPpsdBfG1chua'),
    ('i3', 'O1CN01HwkANOvKKWL1chua'),
    ('i3', 'O1CN01JPMuUUeCRkl1chua'),
    ('i3', 'O1CN01PKwoiKfpxJH1chua'),
    ('i3', 'O1CN01Vk74YXzoMdB1chua'),
    ('i3', 'O1CN01YcZXiCaPYuD1chua'),
    ('i3', 'O1CN01aUDSdQ8UWZL1chua'),
    ('i3', 'O1CN01aiOx2ZdX4FG1chua'),
    ('i3', 'O1CN01bwDKI3ClfhB1chua'),
    ('i3', 'O1CN01frLeUlpA5xF1chua'),
    ('i3', 'O1CN01k7S76zRyF8H1chua'),
    ('i3', 'O1CN01IN8r01IJwjF1chua'),
    ('i3', 'O1CN01qmlePS8YtVI1chua'),
    ('i3', 'O1CN01qqSRIfvtb9F1chua'),
    ('i3', 'O1CN01rOvYdnotjHE1chua'),
    ('i3', 'O1CN01szD4xHNC2fC1chua'),
    ('i3', 'O1CN013EJIwEuBmBD1chua'),
    ('i3', 'O1CN013NrEgLPKy9C1chua'),
    ('i3', 'O1CN015klBoesmnFH1chua'),
    ('i3', 'O1CN016XIHSangufH1chua'),
    ('i3', 'O1CN017K0gHwdgNOG1chua'),
    ('i4', 'O1CN01DeluJ3xBg8F1chua'),
    ('i4', 'O1CN01E0OrrNMGcHH1chua'),
    ('i4', 'O1CN01E17smO3cBRL1chua'),
    ('i4', 'O1CN01FlgFuAb0v9C1chua'),
    ('i4', 'O1CN01FuN2Y4kJixD1chua'),
    ('i4', 'O1CN01KPhHJ5TMQhE1chua'),
    ('i4', 'O1CN01KQBEhiwNpRG1chua'),
    ('i4', 'O1CN01Lm64RLiGZeH1chua'),
    ('i4', 'O1CN01P255DcF6AlI1chua'),
    ('i4', 'O1CN01PWyviBkpddK1chua'),
    ('i4', 'O1CN01bfWAXOoH7BC1chua'),
    ('i4', 'O1CN01ioVIHENXf0K1chua'),
    ('i4', 'O1CN01mtV1RFZuAUG1chua'),
    ('i4', 'O1CN01nSnMjBVyo1F1chua'),
    ('i4', 'O1CN01pLPR0EjiWPL1chua'),
    ('i4', 'O1CN01qLouebA8CNI1chua'),
    ('i4', 'O1CN01uaykmId7QZI1chua'),
    ('i4', 'O1CN013AoNDBioZql1chua'),
    ('i4', 'O1CN0107tvH99pBBF1chua'),
    ('i3', 'O1CN01AMxKE87piBE1chua'),
    ('i3', 'O1CN01DFbMJmErtxK1chua'),
    ('i3', 'O1CN01LtBDi3TYMaC1chua'),
    ('i3', 'O1CN01ailGvhOFkmD1chua'),
    ('i3', 'O1CN01elOMnY8UGKG1chua'),
    ('i3', 'O1CN01foucNWHwXFF1chua'),
    ('i3', 'O1CN01qQkoyFTJuqI1chua'),
    ('i3', 'O1CN01xCZ9vMbluZH1chua'),
    ('i3', 'O1CN015gWelz8Vr7K1chua'),
    ('i3', 'O1CN019xDStTkmtwE1chua'),
    ('i4', 'O1CN01MqcUoGR9IAD1chua'),
    ('i4', 'O1CN01QI7DLxabpqC1chua'),
    ('i4', 'O1CN01XSluwSOkA6L1chua'),
    ('i4', 'O1CN01ZA7FWruFKel1chua'),
    ('i4', 'O1CN01ay3AitTPnWJ1chua'),
    ('i4', 'O1CN01kVRWkU1uBuF1chua'),
    ('i4', 'O1CN01rA63pwlUvGD1chua'),
    ('i4', 'O1CN01xuUh3T1z8CJ1chua'),
]

AMBIG = {
    'I': ['I', 'l', '1'], 'l': ['l', 'I', '1'], '1': ['1', 'l', 'I'],
    '0': ['0', 'O'], 'O': ['O', '0'],
    '5': ['5', 'S'], 'S': ['S', '5'],
    '8': ['8', 'B'], 'B': ['B', '8'],
    '2': ['2', 'Z'], 'Z': ['Z', '2'],
    'u': ['u', 'v'], 'v': ['v', 'u'],
    'c': ['c', 'C'], 'C': ['C', 'c'],
    'w': ['w', 'W'], 'W': ['W', 'w'],
    'x': ['x', 'X'], 'X': ['X', 'x'],
    'z': ['z', 'Z'], 'Z2': [],
}


def gen_variants(name, max_variants=300):
    """从候选名生成变体：先原样，再 1 处易混替换，再 2 处替换（受上限约束）"""
    prefix = 'O1CN01'
    body = name[len(prefix):] if name.startswith(prefix) else name
    out = [name]
    seen = {name}
    # 候选替换位置
    pos_opts = []
    for i, ch in enumerate(body):
        opts = AMBIG.get(ch)
        if opts and len(opts) > 1:
            pos_opts.append((i, [o for o in opts if o != ch]))
    # 1 处
    for i, alts in pos_opts:
        for a in alts:
            nb = body[:i] + a + body[i + 1:]
            v = prefix + nb
            if v not in seen:
                seen.add(v); out.append(v)
    # 2 处
    if len(out) < max_variants:
        for a_i in range(len(pos_opts)):
            for b_i in range(a_i + 1, len(pos_opts)):
                i1, alts1 = pos_opts[a_i]; i2, alts2 = pos_opts[b_i]
                for a in alts1:
                    for b in alts2:
                        nb = list(body); nb[i1] = a; nb[i2] = b
                        v = prefix + ''.join(nb)
                        if v not in seen:
                            seen.add(v); out.append(v)
                        if len(out) >= max_variants:
                            return out
    return out


def probe(folder, name):
    url = CDN.format(folder=folder, name=name)
    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
    try:
        with urllib.request.urlopen(req, timeout=12) as r:
            data = r.read()
            if r.status == 200 and len(data) > 1000 and data[:4] in (b'RIFF', b'\xff\xd8\xff\xdb', b'\x89PNG'):
                return data
    except Exception:
        return None
    return None


def resolve_one(item):
    folder, name = item
    tried = 0
    for v in gen_variants(name):
        tried += 1
        data = probe(folder, v)
        if data is not None:
            return {'folder': folder, 'ocr': name, 'name': v, 'tried': tried, 'ok': True}
    return {'folder': folder, 'ocr': name, 'name': None, 'tried': tried, 'ok': False}


def main():
    apply = '--apply' in sys.argv
    items = CANDIDATES
    # 去重（同一个名字只留一个）
    seen = set(); uniq = []
    for f, n in items:
        k = (f, n)
        if k in seen: continue
        seen.add(k); uniq.append((f, n))
    results = []
    with ThreadPoolExecutor(max_workers=8) as ex:
        for r in ex.map(resolve_one, uniq):
            results.append(r)
            print(('OK  ' if r['ok'] else 'FAIL'), r['folder'], r['ocr'], '->', r['name'], '(tried %d)' % r['tried'])
    okn = sum(1 for r in results if r['ok'])
    print('resolved %d / %d' % (okn, len(results)))
    io.open(os.path.join(OUT_DIR, '_resolved.json'), 'w', encoding='utf-8').write(
        json.dumps(results, ensure_ascii=False, indent=1))
    if not apply:
        return
    os.makedirs(IMG_DIR, exist_ok=True)
    for r in results:
        if not r['ok']:
            continue
        fn = '%s_%s.webp' % (r['folder'], r['name'])
        fp = os.path.join(IMG_DIR, fn)
        if os.path.exists(fp) and os.path.getsize(fp) > 1000:
            continue
        data = probe(r['folder'], r['name'])
        if data:
            io.open(fp, 'wb').write(data)
    print('downloaded to', IMG_DIR)


if __name__ == '__main__':
    main()
