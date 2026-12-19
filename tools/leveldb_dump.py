# -*- coding: utf-8 -*-
"""
leveldb_dump.py —— 纯 Python 读 Chrome 的 LevelDB(.ldb/.log) 键值，不需要装 leveldb/snappy。

为什么要它：Chrome 的 localStorage 值按 UTF-16 存在 LevelDB 里，而且**旧版本会留在 SST 文件里**
（compaction 之前）。日常集丢记录时，旧快照往往还完整躺在这些 .ldb 里，用 grep 只看得到乱码。
本脚本按 LevelDB 表格式逐块解析（必要时解 snappy），把键值还原成正常字符串。

用法：
  python tools/leveldb_dump.py <目录或文件> [--grep 关键词] [--min 1000]
     · 目录：扫里面所有 *.ldb / *.log
     · --grep：只打印值里含该关键词的键（如 卡比兽）
     · --min ：只打印值长度 ≥ N 的条目（默认 200，用来过滤小键）
"""
import os
import re
import sys


# ---------------- Snappy 解压（raw 格式） ----------------
def snappy_decompress(src):
    def varint(buf, p):
        v = 0
        shift = 0
        while True:
            b = buf[p]
            p += 1
            v |= (b & 0x7F) << shift
            if not (b & 0x80):
                return v, p
            shift += 7

    total, p = varint(src, 0)
    out = bytearray()
    n = len(src)
    while p < n:
        tag = src[p]
        p += 1
        kind = tag & 3
        if kind == 0:                                    # literal
            ln = tag >> 2
            if ln < 60:
                ln += 1
            else:
                extra = ln - 59
                ln = int.from_bytes(src[p:p + extra], 'little') + 1
                p += extra
            out += src[p:p + ln]
            p += ln
            continue
        if kind == 1:                                    # copy, 1-byte offset
            ln = 4 + ((tag >> 2) & 7)
            off = ((tag >> 5) << 8) | src[p]
            p += 1
        elif kind == 2:                                  # copy, 2-byte offset
            ln = 1 + (tag >> 2)
            off = int.from_bytes(src[p:p + 2], 'little')
            p += 2
        else:                                            # copy, 4-byte offset
            ln = 1 + (tag >> 2)
            off = int.from_bytes(src[p:p + 4], 'little')
            p += 4
        if off <= 0 or off > len(out):
            break
        start = len(out) - off
        for i in range(ln):                              # 逐字节复制，支持重叠
            out.append(out[start + i])
    if total and len(out) > total:
        out = out[:total]
    return bytes(out)


# ---------------- LevelDB 表读取 ----------------
def _varint(buf, p):
    v = 0
    shift = 0
    while True:
        b = buf[p]
        p += 1
        v |= (b & 0x7F) << shift
        if not (b & 0x80):
            return v, p
        shift += 7


def _block_entries(block):
    if len(block) < 4:
        return []
    num_restarts = int.from_bytes(block[-4:], 'little')
    end = len(block) - 4 - num_restarts * 4
    if end < 0:
        end = len(block) - 4
    p = 0
    key = b''
    out = []
    while p < end:
        try:
            shared, p = _varint(block, p)
            non_shared, p = _varint(block, p)
            vlen, p = _varint(block, p)
        except IndexError:
            break
        key = key[:shared] + block[p:p + non_shared]
        p += non_shared
        val = block[p:p + vlen]
        p += vlen
        out.append((key, val))
    return out


def _read_block(buf, off, size):
    raw = buf[off:off + size]
    if off + size < len(buf):
        ctype = buf[off + size]
        if ctype == 1:
            try:
                return snappy_decompress(raw)
            except Exception:
                return raw
    return raw


def read_table(path):
    """返回 [(key:bytes, value:bytes)]"""
    buf = open(path, 'rb').read()
    if len(buf) < 48:
        return []
    footer = buf[-48:]
    try:
        p = 0
        _m_off, p = _varint(footer, p)
        _m_size, p = _varint(footer, p)
        i_off, p = _varint(footer, p)
        i_size, p = _varint(footer, p)
    except IndexError:
        return []
    index = _block_entries(_read_block(buf, i_off, i_size))
    out = []
    for _k, handle in index:
        try:
            h_off, q = _varint(handle, 0)
            h_size, q = _varint(handle, q)
        except IndexError:
            continue
        out += _block_entries(_read_block(buf, h_off, h_size))
    return out


def iter_log(path):
    """旧式 .log（写前日志）：尽量宽松地把可读片段拉出来，做兜底用"""
    buf = open(path, 'rb').read()
    out = []
    p = 0
    while p + 7 <= len(buf):
        if buf[p] == 0xFF and buf[p + 1] == 0xFF:
            p += 6
            continue
        try:
            _seq_len, p = _varint(buf, p + 6)
        except IndexError:
            break
        out.append((b'', buf[p:p + 200]))
        p += 200
    return out


def decode_value(v):
    """Chrome localStorage 的值：首字节 0 = UTF-16LE，1 = Latin-1"""
    if not v:
        return ''
    if v[0] == 0:
        return v[1:].decode('utf-16-le', 'ignore')
    if v[0] == 1:
        return v[1:].decode('latin-1', 'ignore')
    return v.decode('utf-8', 'ignore')


def main():
    args = [a for a in sys.argv[1:]]
    if not args:
        print(__doc__)
        return
    target = args[0]
    kw = None
    minlen = 200
    if '--grep' in args:
        kw = args[args.index('--grep') + 1]
    if '--min' in args:
        minlen = int(args[args.index('--min') + 1])
    files = []
    if os.path.isdir(target):
        files = [os.path.join(target, f) for f in sorted(os.listdir(target))
                 if f.endswith('.ldb') or f.endswith('.log')]
    else:
        files = [target]
    for f in files:
        try:
            pairs = read_table(f) if f.endswith('.ldb') else iter_log(f)
        except Exception as e:
            print('[!] %s 读取失败 %s' % (os.path.basename(f), e))
            continue
        hits = 0
        for k, v in pairs:
            s = decode_value(v)
            if len(s) < minlen:
                continue
            if kw and kw not in s:
                continue
            hits += 1
            print('--- %s | key=%r | value %d chars ---' % (
                os.path.basename(f), k[:40], len(s)))
            print(s[:300].replace('\n', ' '))
        if hits:
            print('[%s] 命中 %d 条' % (os.path.basename(f), hits))


if __name__ == '__main__':
    main()
