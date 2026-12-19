# -*- coding: utf-8 -*-
"""对剩余下不下来的 alicdn 文件名做 1~2 位易混字符穷举（HEAD 探测）"""
import urllib.request, json, os, io, sys, itertools
from concurrent.futures import ThreadPoolExecutor
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8')

FAIL = [['i1','O1CN01zZzG6DGOokF1chua'], ['i2','O1CN01jbXlOZtcMtk1chua'],
        ['i2','O1CN01xuKpMKMn5J1chua'], ['i2','O1CN011IfbJrPvmFl1chua'],
        ['i2','O1CN0109RHrc0IhcF1chua'], ['i3','O1CN012WbOcyOApcl1chua']]

CH = {
 'l':['l','1','I','i'], '1':['1','l','I','i'], 'I':['I','l','1','i'], 'i':['i','1','l','I'],
 '0':['0','O','o','Q'], 'O':['O','0','o','Q'], 'o':['o','0','O','Q'], 'Q':['Q','0','O'],
 '5':['5','S','s'], 'S':['S','5','s'], 's':['s','5','S'],
 '8':['8','B'], 'B':['B','8'], '2':['2','Z','z'], 'Z':['Z','2'], 'z':['z','2'],
 '6':['6','G','b'], 'G':['G','6','C'], '9':['9','g','q'], 'g':['g','9','q'], 'q':['q','9','g'],
 'u':['u','v'], 'v':['v','u'], 'n':['n','m','h'], 'h':['h','b','n'], 'm':['m','n'],
 'r':['r','n'], 'c':['c','e','o'], 'e':['e','c','o'], 'C':['C','G','O'],
 'D':['D','O','0'], 'f':['f','t'], 't':['t','f'], 'y':['y','v'], 'V':['V','U','Y'],
 'U':['U','V'], 'X':['X','K','x'], 'K':['K','X','k'], 'k':['k','K'], 'j':['j','i'],
 'J':['J','I','1'], 'b':['b','6','h'], 'p':['p','o'], 'P':['P','p'], 'a':['a','d'],
 'd':['d','a'], 'A':['A','4'], 'x':['x','X'], 'W':['W','V','M'], 'M':['M','W','N'],
 'N':['N','M','H'], 'H':['H','N','M'], 'R':['R','P'], 'Y':['Y','V'], 'F':['F','E','P'],
 'E':['E','F'], 'T':['T','I','J'], 'L':['L','I','1'],
}

def variants(name):
    # 只动 O1CN01 之后的部分（前 6 位是固定前缀，不动）
    head, body = name[:6], name[6:]
    pos = [i for i,c in enumerate(body) if c in CH]
    out = set()
    # 1 位替换
    for i in pos:
        for c in CH[body[i]]:
            if c != body[i]:
                out.add(head + body[:i] + c + body[i+1:])
    # 2 位替换（限前 12 个可疑位，控制规模）
    for i, j in itertools.combinations(pos[:14], 2):
        for ci in CH[body[i]]:
            if ci == body[i]: continue
            for cj in CH[body[j]]:
                if cj == body[j]: continue
                s = list(body); s[i] = ci; s[j] = cj
                out.add(head + ''.join(s))
    return out

def head_ok(args):
    shard, name = args
    u = 'https://gw.alicdn.com/bao/uploaded/%s/2214696073021/%s_!!2214696073021.jpg' % (shard, name)
    try:
        req = urllib.request.Request(u, headers={'User-Agent':'Mozilla/5.0'}, method='HEAD')
        with urllib.request.urlopen(req, timeout=5) as r:
            if r.status == 200 and int(r.headers.get('Content-Length') or 0) > 5000:
                return name
    except Exception:
        pass
    return None

outdir = os.path.join(os.environ['TEMP'], 'g3')
found = []
for shard, name in FAIL:
    cands = [c for c in variants(name)]
    print('%s %s → 候选 %d 个' % (shard, name, len(cands)))
    hit = None
    with ThreadPoolExecutor(max_workers=32) as ex:
        for r in ex.map(head_ok, [(shard, c) for c in cands]):
            if r:
                hit = r; break
    print('   命中:', hit)
    if hit:
        u = 'https://gw.alicdn.com/bao/uploaded/%s/2214696073021/%s_!!2214696073021.jpg' % (shard, hit)
        req = urllib.request.Request(u, headers={'User-Agent':'Mozilla/5.0'})
        with urllib.request.urlopen(req, timeout=25) as r:
            b = r.read()
        open(os.path.join(outdir, '%s_%s.jpg' % (shard, hit)), 'wb').write(b)
        found.append((shard, name, hit, len(b)))
    sys.stdout.flush()

print('\n补齐 %d 个:' % len(found))
for f in found: print('  ', f)
print('g3 现在:', len([x for x in os.listdir(outdir) if x.endswith('.jpg')]))
json.dump(found, open(os.path.join(outdir, '_recovered.json'), 'w', encoding='utf-8'), ensure_ascii=False)
