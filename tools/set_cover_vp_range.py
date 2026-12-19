# -*- coding: utf-8 -*-
"""
set_cover_vp_range.py —— 给某系列指定编号区间的封面补「取景参数」(viewport)

背景：fill_item_covers.py 只写 imageUrl，不写 viewport。全图鉴金属徽章这类
      白底立绘必须用「居中模式（无白条）」+ s=1，否则卡片会按铺满裁切、和别的代不齐。

用法：
  python tools/set_cover_vp_range.py --series "全图鉴金属徽章" --range 252-296 --s 1 --fit center
  （默认干跑；加 --apply 才写盘，自动备份 *.bak-vp-<时间戳>）
"""
import argparse, io, json, os, shutil, time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SHARD = os.path.join(ROOT, 'data', '徽章-data.json')

ap = argparse.ArgumentParser()
ap.add_argument('--series', required=True)
ap.add_argument('--range', required=True, help='如 252-296')
ap.add_argument('--s', type=float, default=1.0)
ap.add_argument('--mul', action='store_true',
                help='把 --s 当倍数乘到现有缩放上（不写则是直接设成 --s）。'
                     '用于「这一段再放大 20%%」这类相对调整')
ap.add_argument('--fit', default='center', help='center = 居中模式；留空 = 铺满')
ap.add_argument('--except', default='', dest='exc',
                help='排除的编号，逗号分隔（如 320,321,382）—— 这几个本身已经占满画框，放大反而会被裁')
ap.add_argument('--apply', action='store_true')
a = ap.parse_args()

EXC = set(int(x) for x in a.exc.split(',') if x.strip().isdigit())

lo, hi = [int(x) for x in a.range.split('-')]
d = json.load(io.open(SHARD, encoding='utf-8'))
rows = d['rows']
now = int(time.time() * 1000)
hit = []
for r in rows:
    if str(r.get('系列') or '') != a.series: continue
    no = str(r.get('编号') or '')
    if not no.isdigit(): continue
    n = int(no)
    if not (lo <= n <= hi): continue
    if n in EXC: continue
    cv = r.get('封面')
    if not (isinstance(cv, list) and cv and cv[0].get('imageUrl')): continue
    old = cv[0].get('viewport') or {}
    base = old.get('s')
    base = 1.0 if base is None else float(base)
    ns = round(base * a.s, 2) if a.mul else a.s
    ns = max(0.3, min(1.8, ns))          # 与 app.js 的 vpClampS 同界
    vp = {'s': ns, 'x': old.get('x', 0), 'y': old.get('y', 0), 'v': 2}
    if a.fit: vp['fit'] = a.fit
    cv[0]['viewport'] = vp
    r['_upd'] = now; r['_rev'] = (r.get('_rev') or 0) + 1
    hit.append((no, r.get('名称'), base, ns))

print('命中 %d 条：%s … %s' % (len(hit), hit[0] if hit else '-', hit[-1] if hit else '-'))
chg = {}
for _no, _nm, b, ns in hit:
    chg[(b, ns)] = chg.get((b, ns), 0) + 1
print('缩放变化分布：' + '，'.join('%s → %s × %d 条' % (b, ns, c) for (b, ns), c in sorted(chg.items())))
if not a.apply:
    print('干跑结束（加 --apply 写盘）'); raise SystemExit(0)
bak = SHARD + '.bak-vp-' + time.strftime('%Y%m%d-%H%M%S')
shutil.copyfile(SHARD, bak)
json.dump(d, io.open(SHARD, 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
print('已写盘，备份 →', os.path.basename(bak))
