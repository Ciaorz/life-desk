# -*- coding: utf-8 -*-
"""
add_form_rows.py —— 给某个「基础图鉴记录」追加若干「形态」记录（共用同一编号）

库里形态的既有惯例（照抄自未知图腾 26 形态）：
  · 编号    与基础记录相同（如都是 0201），不写 0201-A
  · 名称    基础名 + 全角括号形态名（未知图腾（Z））
  · formCode 两位数字，决定同号内的排序（基础形态 formCode 为空 → 排最前）
  · 状态/价格/渠道/持有  由参数决定，缺省「云游 / 空 / 0」
  · 封面    []（没有实物图就留空，卡片显示名字首字占位）

用法：
  # 干跑（只打印将要新增的记录）
  python tools/add_form_rows.py --series "全图鉴金属徽章" --no 0351 \
      --forms "太阳形态:火:01" "雨水形态:水:02" "雪云形态:冰:03"

  # 确认无误后写入（自动备份 *.bak-form-<时间戳>）
  python tools/add_form_rows.py ... --apply

  # 去掉某个形态记录（按 名称 精确匹配，先干跑看命中）
  python tools/add_form_rows.py --series "全图鉴金属徽章" --no 0351 --remove "飘浮泡泡（太阳形态）" --apply
"""
import argparse, io, json, os, random, shutil, string, sys, time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SHARD = os.path.join(ROOT, 'data', '徽章-data.json')

ap = argparse.ArgumentParser()
ap.add_argument('--series', required=True, help='系列名，如 全图鉴金属徽章')
ap.add_argument('--no', required=True, dest='no', help='基础编号，如 0351')
ap.add_argument('--forms', nargs='*', default=[],
                help='形态列表，每项 "形态名:属性:formCode"，如 "太阳形态:火:01"')
ap.add_argument('--status', default='云游', help='新记录状态（默认云游）')
ap.add_argument('--remove', nargs='*', default=[], help='按名称删除已有记录')
ap.add_argument('--apply', action='store_true')
a = ap.parse_args()


def new_id():
    return 'l_' + ''.join(random.choice(string.ascii_lowercase + string.digits) for _ in range(13))


d = json.load(io.open(SHARD, encoding='utf-8'))
rows = d['rows']
now = int(time.time() * 1000)

base = None
for r in rows:
    if str(r.get('系列') or '') != a.series: continue
    if str(r.get('编号') or '') != a.no: continue
    if str(r.get('formCode') or ''): continue      # 只要基础形态那条
    base = r
    break
if base is None:
    print('[!] 没找到基础记录：%s / %s' % (a.series, a.no)); sys.exit(2)

base_name = str(base.get('名称') or '')
print('基础记录：%s %s（_id=%s，formCode=%s）' % (a.no, base_name, base.get('_id'), base.get('formCode') or '空'))

# ---------- 删除 ----------
if a.remove:
    gone = []
    for nm in a.remove:
        for r in list(rows):
            if str(r.get('系列') or '') == a.series and str(r.get('编号') or '') == a.no \
               and str(r.get('名称') or '') == nm:
                rows.remove(r); gone.append(nm)
    print('将删除 %d 条：%s' % (len(gone), '、'.join(gone) or '（无命中）'))
    if a.apply and gone:
        bak = SHARD + '.bak-form-' + time.strftime('%Y%m%d-%H%M%S')
        shutil.copyfile(SHARD, bak)
        json.dump(d, io.open(SHARD, 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
        print('已写盘，备份 →', os.path.basename(bak))
    elif not a.apply:
        print('干跑结束（加 --apply 写盘）')
    sys.exit(0)

# ---------- 新增 ----------
exist = set(str(r.get('名称') or '') for r in rows
            if str(r.get('系列') or '') == a.series and str(r.get('编号') or '') == a.no)

new_rows, skipped = [], []
for spec in a.forms:
    parts = spec.split(':')
    form = parts[0].strip()
    attr = parts[1].strip() if len(parts) > 1 and parts[1].strip() else str(base.get('属性') or '')
    code = parts[2].strip().zfill(2) if len(parts) > 2 and parts[2].strip() else ''
    name = '%s（%s）' % (base_name, form)
    if name in exist:
        skipped.append(name); continue
    r = {}
    # 先按基础记录整份复制，再覆盖差异字段 —— 保证字段顺序/字段集与库里一致
    for k, v in base.items():
        r[k] = v
    r['_id'] = new_id()
    r['名称'] = name
    r['编号'] = a.no
    r['状态'] = [a.status]
    r['存储地点'] = None
    r['购入日期'] = None
    r['购入价格'] = 0
    r['购入渠道'] = None
    r['封面'] = []
    r['短评'] = None
    r['持有'] = 0
    r['端盒'] = False
    r['隐藏款'] = False
    r['属性'] = attr
    r['副属性'] = ''
    r['formCode'] = code
    r['_upd'] = now
    r['_rev'] = 1
    new_rows.append(r)

print('将新增 %d 条（状态=%s，无封面）：' % (len(new_rows), a.status))
for r in new_rows:
    print('   + %s  %-14s 属性=%-2s formCode=%s  _id=%s' %
          (r['编号'], r['名称'], r['属性'], r['formCode'], r['_id']))
if skipped:
    print('已存在、跳过：%s' % '、'.join(skipped))
if not new_rows:
    print('没有需要新增的记录'); sys.exit(0)

if not a.apply:
    print('干跑结束（加 --apply 写盘）'); sys.exit(0)

# 插到基础记录后面（保持数组顺序也挨着）
at = rows.index(base) + 1
for r in reversed(new_rows):
    rows.insert(at, r)

bak = SHARD + '.bak-form-' + time.strftime('%Y%m%d-%H%M%S')
shutil.copyfile(SHARD, bak)
json.dump(d, io.open(SHARD, 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
print('已写盘：+%d 条，总 %d 条；备份 → %s' % (len(new_rows), len(rows), os.path.basename(bak)))
