#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
restore_v2_index.py — 当 data/lifedesk.json 被写成「扁平快照」（顶层直接 collection/travel/...，
没有 schema/shards/__main）时，把分片主索引还原回来。

原理：
  1. 主索引的元数据（shards / entityFiles / fieldLayout / customFields / userCats / ...）
     取最近一份合法 v2 主索引快照（data/_snapshots/<最近>/lifedesk.json）。
  2. 记录数据以当前扁平 lifedesk.json 为准（它可能比快照新），按 app.js 的 shardCatOf 规则
     重新路由到各分片文件（内容有变化的才写）；ip / series 是每实体一个文件，扁平里的
     行与磁盘上的实体文件内容一致时不动。
  3. __main 只保留没有专属分片的记录（如无小类的 collection、checkin）。
  4. 写之前先把扁平文件备份成 lifedesk.json.bak-flat-<时间戳>。

用法：
  python tools/restore_v2_index.py            # 预演（只打印，不写盘）
  python tools/restore_v2_index.py --apply    # 真正写盘
"""
import glob
import json
import os
import shutil
import sys
import time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, 'data')
MAIN = os.path.join(DATA, 'lifedesk.json')
SNAP_ROOT = os.path.join(DATA, '_snapshots')

SCHEMA_V2 = 2
SHARD_FIELD = {'travel': '状态', 'collection': '小类', 'av': '大类',
               'study': '领域', 'food': '类型', 'recipe': '', 'idea': '分类'}
TRAVEL_CAT = {'去过': '去过的地方', '想去': '想去的地方'}


def shard_cat_of(mk, row):
    if mk == 'ip': return 'ip'
    if mk == 'series': return 'series'
    if mk == 'food': return '美食'
    if mk == 'recipe': return '菜谱'
    if mk == 'collection':
        big = str((row or {}).get('大类') or '').strip()
        if big == '杂志': return big
        if big == '书籍':
            bsub = str((row or {}).get('小分类') or '').strip()
            btag = str((row or {}).get('标签分类') or '').strip()
            return bsub or btag or '书籍'
        return str((row or {}).get('小类') or '').strip()
    if mk == 'study': return '学习计划'
    f = SHARD_FIELD.get(mk)
    if not f: return ''
    v = str((row or {}).get(f) or '').strip()
    if not v: return ''
    if mk == 'travel': return TRAVEL_CAT.get(v, v)
    return v


def safe_file_name(s):
    bad = '\\/:*?"<>|\r\n\t'
    out = ''.join('_' if ch in bad else ch for ch in str(s or '')).strip()[:60]
    return out or '未命名'


def latest_v2_snapshot():
    cands = sorted(glob.glob(os.path.join(SNAP_ROOT, '*', 'lifedesk.json')))
    for p in reversed(cands):
        try:
            idx = json.load(open(p, encoding='utf-8'))
        except Exception:
            continue
        if isinstance(idx, dict) and idx.get('schema') == SCHEMA_V2 and idx.get('shards'):
            return p, idx
    return None, None


def dumps(obj):
    return json.dumps(obj, ensure_ascii=False, indent=2)


def main():
    apply = '--apply' in sys.argv
    flat = json.load(open(MAIN, encoding='utf-8'))
    if flat.get('schema') == SCHEMA_V2 and flat.get('shards'):
        print('lifedesk.json 已经是 v2 主索引，无需还原。')
        return 0
    snap_path, idx = latest_v2_snapshot()
    if not idx:
        print('找不到合法的 v2 主索引快照，中止。')
        return 1
    print('主索引元数据来源:', os.path.relpath(snap_path, ROOT))

    shards = idx['shards']
    buckets = {}          # cat -> {module: [rows]}
    main_rows = {mk: [] for mk in flat if isinstance(flat[mk], list)}
    for mk, rows in flat.items():
        if not isinstance(rows, list):
            continue
        for r in rows:
            cat = shard_cat_of(mk, r)
            sh = shards.get(cat) if cat else None
            if sh is not None and not sh.get('dirShard'):
                buckets.setdefault(cat, {}).setdefault(mk, []).append(r)
            elif sh is not None and sh.get('dirShard'):
                continue                      # ip / series：每实体一个文件，下面单独核对
            else:
                main_rows.setdefault(mk, []).append(r)

    # ---------- 1) 普通分片 ----------
    writes = []
    for cat in sorted(buckets):
        sh = shards[cat]
        rel = sh.get('file') or (safe_file_name(cat) + '-data.json')
        for mk, rows in buckets[cat].items():
            f = os.path.join(DATA, rel.replace('/', os.sep))
            old = None
            if os.path.exists(f):
                try:
                    old = json.load(open(f, encoding='utf-8'))
                except Exception:
                    old = None
            old_rows = (old or {}).get('rows') or []
            if dumps(old_rows) == dumps(rows) and old and old.get('schema') == SCHEMA_V2:
                continue
            obj = {'schema': SCHEMA_V2, 'cat': cat, 'module': mk, 'rows': rows}
            writes.append((f, obj, len(old_rows), len(rows)))

    # 注册过、但本次没有任何行的分片：盘上还留着行就清空（与 app 的 storageSaveV2 一致）
    for cat, sh in shards.items():
        if sh.get('dirShard') or cat in buckets:
            continue
        rel = sh.get('file') or (safe_file_name(cat) + '-data.json')
        f = os.path.join(DATA, rel.replace('/', os.sep))
        if os.path.exists(f):
            try:
                old = json.load(open(f, encoding='utf-8'))
            except Exception:
                old = None
            if old and (old.get('rows') or []):
                obj = {'schema': SCHEMA_V2, 'cat': cat,
                       'module': sh.get('module') or old.get('module') or '', 'rows': []}
                writes.append((f, obj, len(old.get('rows') or []), 0))

    for f, obj, o, n in writes:
        print('  写分片:', os.path.relpath(f, ROOT), 'rows', o, '->', n)

    # ---------- 2) ip / series 实体文件核对 ----------
    ent_problems = []
    ent_files = []
    for mk in ('ip', 'series'):
        for fp in sorted(glob.glob(os.path.join(DATA, 'ip', '*-data.json'))):
            pass
    ip_files = [f for f in glob.glob(os.path.join(DATA, 'ip', '*-data.json')) if '.bak' not in f]
    se_files = [f for f in glob.glob(os.path.join(DATA, 'series', '*-data.json')) if '.bak' not in f]
    ip_files += [f for f in glob.glob(os.path.join(DATA, 'ip', '*', '*-data.json')) if '.bak' not in f]
    se_files += [f for f in glob.glob(os.path.join(DATA, 'ip', '*', '*-data.json')) if '.bak' not in f]
    for mk, files in (('ip', ip_files), ('series', se_files)):
        disk = {}
        for fp in files:
            rel = os.path.relpath(fp, DATA).replace(os.sep, '/')
            ent_files.append(rel)
            try:
                o = json.load(open(fp, encoding='utf-8'))
            except Exception:
                continue
            for r in (o.get('rows') or []):
                if r and r.get('_id'):
                    disk[str(r['_id'])] = (rel, r)
        for r in flat.get(mk) or []:
            rid = str(r.get('_id'))
            if rid not in disk:
                ent_problems.append('%s 扁平里有、磁盘实体文件里没有: %s %s' % (mk, rid, r.get('IP名称') or r.get('系列名称')))
            elif json.dumps(disk[rid][1], sort_keys=True, ensure_ascii=False) != json.dumps(r, sort_keys=True, ensure_ascii=False):
                ent_problems.append('%s 内容不一致: %s %s (%s)' % (mk, rid, r.get('IP名称') or r.get('系列名称'), disk[rid][0]))
        flat_ids = {str(r.get('_id')) for r in (flat.get(mk) or [])}
        for rid, (rel, r) in disk.items():
            if rid not in flat_ids:
                ent_problems.append('%s 磁盘有、扁平里没有: %s (%s)' % (mk, rid, rel))
    if ent_problems:
        print('  ⚠ ip/series 实体文件与扁平不一致（不会自动改，需人工看）:')
        for p in ent_problems[:20]:
            print('    ', p)
    else:
        print('  ip/series 实体文件与扁平一致，无需改动')

    # ---------- 3) 主索引 ----------
    idx['schema'] = SCHEMA_V2
    if ent_files:
        idx['entityFiles'] = sorted(set(ent_files))
    idx['__main'] = main_rows
    print('  __main 计数:', {k: len(v) for k, v in main_rows.items() if v})

    if not apply:
        print('— 预演结束，未写盘。加 --apply 才会真正还原。')
        return 0

    ts = time.strftime('%Y%m%d-%H%M%S')
    bak = MAIN + '.bak-flat-' + ts
    shutil.copy2(MAIN, bak)
    print('已备份扁平文件 ->', os.path.relpath(bak, ROOT))

    for f, obj, o, n in writes:
        os.makedirs(os.path.dirname(f), exist_ok=True)
        with open(f, 'w', encoding='utf-8') as fh:
            fh.write(dumps(obj))
    with open(MAIN, 'w', encoding='utf-8') as fh:
        fh.write(dumps(idx))
    print('已还原 v2 主索引与 %d 个分片。' % len(writes))
    return 0


if __name__ == '__main__':
    sys.exit(main())
