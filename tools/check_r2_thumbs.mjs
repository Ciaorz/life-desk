/* ============================================================
 * check_r2_thumbs.mjs —— 体检「手机端要用的 R2 缩略图」到底能不能取到
 * ------------------------------------------------------------
 * 手机端 / 网页端读图只有一条路：**R2 上的 data/thumbs/**.webp**
 *   （app.js `resolveImgUrl` → `cloudImgUrl` → `thumbOf`；R2 上不放原图）。
 * 所以「手机端某张封面显示不出来 / 离线下载失败」时，先跑这个：
 *   node tools/check_r2_thumbs.mjs                 # 全部
 *   node tools/check_r2_thumbs.mjs --only 李逍遥    # 只看匹配的
 *   node tools/check_r2_thumbs.mjs --base https://xxx   # 换域名
 *
 * 判定：HEAD 拿 200 + Content-Length > 200 字节 + image/* ⇒ 正常。
 *   · 405/501（服务端不支持 HEAD）自动退回 `GET` + `Range: bytes=0-1`。
 *   · 与 `.r2_uploaded.json` 台账的字节数比对（不等 = 传坏了或被换过）。
 * ============================================================ */
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
const D = join(ROOT, 'data');

const args = process.argv.slice(2);
const getArg = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : ''; };
const BASE = (getArg('--base') || 'https://life-desk-api.pages.dev').replace(/\/$/, '') + '/api/img/';
const ONLY = getArg('--only');
const CONC = Number(getArg('--conc') || 16);
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const IMG_KEYS = ['封面', '照片', 'IP图像', '系列封面', '图片'];

function thumbOf(u) {
  const p = String(u || '');
  const m = p.match(/^([\s\S]*?)data\/(?:images|orig)\//);
  if (!m) return '';
  const rest = p.slice(m[0].length);
  const dot = rest.lastIndexOf('.');
  return 'data/thumbs/' + (dot >= 0 ? rest.slice(0, dot) : rest) + '.webp';
}

/* ---- 从数据里收集所有「手机端会请求的 thumbs 路径」 ---- */
const urls = new Map();       /* thumb 路径 → 一个示例归属（便于报出是哪条） */
function walkRow(row, owner) {
  for (const k of IMG_KEYS) {
    const v = row[k];
    if (Array.isArray(v)) {
      v.forEach((it) => { if (it && it.imageUrl) { const t = thumbOf(it.imageUrl); if (t) urls.set(t, urls.get(t) || owner); } });
    } else if (typeof v === 'string' && v) {
      const t = thumbOf(v); if (t) urls.set(t, urls.get(t) || owner);
    }
  }
}
const main = JSON.parse(readFileSync(join(D, 'lifedesk.json'), 'utf8'));
for (const mod of Object.keys(main.__main || {})) {
  (main.__main[mod] || []).forEach((r) => walkRow(r, r['名称'] || r['系列名称'] || r._id));
}
const shardFiles = [];
readdirSync(D).filter((f) => /-data\.json$/.test(f)).forEach((f) => shardFiles.push(join(D, f)));
const sdir = join(D, 'series');
if (existsSync(sdir)) readdirSync(sdir).filter((f) => /-data\.json$/.test(f)).forEach((f) => shardFiles.push(join(sdir, f)));
for (const p of shardFiles) {
  try {
    const j = JSON.parse(readFileSync(p, 'utf8'));
    (j.rows || []).forEach((r) => walkRow(r, r['名称'] || r['系列名称'] || r._id));
  } catch (e) { }
}

let ledger = {};
try { ledger = JSON.parse(readFileSync(join(D, '.r2_uploaded.json'), 'utf8')); } catch (e) { }

let targets = [...urls.keys()];
if (ONLY) { const re = new RegExp(ONLY); targets = targets.filter((t) => re.test(t) || re.test(String(urls.get(t)))); }
console.log('数据里的 thumbs 路径：', urls.size, '| 本次检查：', targets.length, '| 接口：', BASE, '\n');

const toUrl = (t) => BASE + t.split('/').map(encodeURIComponent).join('/');

async function probe(t) {
  const u = toUrl(t);
  try {
    /* ⚠️ 别用 HEAD：这个 Worker 对 HEAD 不返 Content-Length（会一律被判成 "0B"、全是假异常）。
       用 `Range: bytes=0-1`：正常回 206 + `Content-Range: bytes 0-1/总长`，只下 2 字节。 */
    const r = await fetch(u, { headers: { 'User-Agent': UA, Range: 'bytes=0-1' }, cache: 'no-store' });
    let len = 0;
    const m = /\/(\d+)\s*$/.exec(r.headers.get('content-range') || '');
    if (m) len = Number(m[1]);
    else if (r.status === 206) len = (await r.arrayBuffer()).byteLength;
    else {
      len = Number(r.headers.get('content-length') || 0);
      if (!len && r.ok) len = (await r.arrayBuffer()).byteLength;    /* 不支持 Range 的服务端：只能读全文 */
    }
    return { t, status: r.status, len, type: r.headers.get('content-type') || '' };
  } catch (e) {
    return { t, status: 'ERR', len: 0, type: (e.message || '').slice(0, 50) };
  }
}

const bad = [];
let done = 0;
const t0 = Date.now();
for (let i = 0; i < targets.length; i += CONC) {
  const batch = targets.slice(i, i + CONC);
  const res = await Promise.all(batch.map(probe));
  for (const r of res) {
    done++;
    const expect = Number(ledger[r.t] || 0);
    const reasons = [];
    if (r.status !== 200) reasons.push('HTTP ' + r.status);
    else {
      if (!/image\//.test(r.type)) reasons.push('不是图片（' + r.type + '）');
      if (!(r.len > 200)) reasons.push('内容太小 ' + r.len + 'B');
      if (expect && r.len && Math.abs(r.len - expect) > 0) reasons.push('字节数不符（台账 ' + expect + 'B，实际 ' + r.len + 'B）');
    }
    if (reasons.length) {
      bad.push({ ...r, reasons, owner: urls.get(r.t) });
      console.log('  ✗ ' + decodeURIComponent(r.t));
      console.log('      ' + reasons.join(' / ') + '   ← ' + urls.get(r.t));
    }
  }
  if (done % 400 === 0) process.stdout.write('  …' + done + ' / ' + targets.length + '\n');
}

console.log('\n检查完成：' + done + ' 条，异常 ' + bad.length + ' 条，用时 ' + ((Date.now() - t0) / 1000).toFixed(1) + 's');
if (!bad.length) console.log('✓ 全部可取（手机端"下载失败"就是网络抖动，让用户再点一次「下载封面」即可）');
else {
  console.log('\n需要补推的 thumbs：');
  bad.forEach((b) => console.log('  ' + decodeURIComponent(b.t)));
  console.log('\n补推：python tools/sync_covers.py --apply（或 tools/push_images_to_r2.py）');
}
