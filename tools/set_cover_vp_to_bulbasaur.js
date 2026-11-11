'use strict';
/* 把指定系列的封面取景统一成「妙蛙种子」基准。
 *
 * 基准值取自 data/冰箱贴-data.json 里「30周年冰箱贴 / 妙蛙种子」：
 *   封面[0].viewport = { s:1, x:0, y:0, v:2, fit:'center' }   ← 即「居中 + 原始大小 + 不偏移」
 * 全图鉴金属徽章里的妙蛙种子也是同一组值，所以两个系列共用一个基准。
 *
 * 只改用户点名的两个系列（2026-10-17）：
 *   30周年冰箱贴   → 冰箱贴-data.json / 贴纸-data.json（两个分片，系列名相同）
 *   全图鉴金属徽章 → 徽章-data.json
 *
 * 用法：
 *   node tools/set_cover_vp_to_bulbasaur.js          # 干跑，只报数
 *   node tools/set_cover_vp_to_bulbasaur.js --apply  # 真写（逐文件备份 + 幂等 + 打 _upd/_rev）
 *
 * ⚠️ 跑 --apply 之前必须让用户**完全关闭**电脑端页面（刷新不够）：
 *    那个页面每秒都可能把内存快照全量写回，会盖掉这里的改动。
 */
const fs = require('fs');
const path = require('path');
const dataDir = path.resolve(__dirname, '..', 'data');

const REF = { s: 1, x: 0, y: 0, v: 2 };
const FIT = 'center';

const SCOPE = {
  '冰箱贴-data.json': ['30周年冰箱贴'],
  '贴纸-data.json': ['30周年冰箱贴'],
  '徽章-data.json': ['全图鉴金属徽章'],
};

const EPS = 1e-6;
const apply = process.argv.includes('--apply');
const now = Date.now();

function num(v) { const n = Number(v); return isFinite(n) ? n : 0; }
function near(a, b) { return Math.abs(num(a) - b) < EPS; }

function isStd(vp) {
  return !!vp
    && near(vp.s, REF.s) && near(vp.x, REF.x) && near(vp.y, REF.y)
    && num(vp.v) >= 2
    && (vp.fit || 'center') === FIT;      // 缺省 fit 就是铺满，不算标准
}

let grandTotal = 0, grandChanged = 0;
const report = [];

for (const [file, seriesList] of Object.entries(SCOPE)) {
  const p = path.join(dataDir, file);
  if (!fs.existsSync(p)) { report.push({ file, missing: true }); continue; }
  let obj;
  try { obj = JSON.parse(fs.readFileSync(p, 'utf8')); }
  catch (e) { report.push({ file, error: String(e.message) }); continue; }
  const rows = (obj && Array.isArray(obj.rows)) ? obj.rows : (Array.isArray(obj) ? obj : []);

  let total = 0, changed = 0, rowsTouched = 0;

  for (const r of rows) {
    if (!r || typeof r !== 'object') continue;
    if (!seriesList.includes(r['系列'])) continue;
    const cov = r['封面'];
    if (!Array.isArray(cov) || !cov.length) continue;

    let rowChanged = false;
    for (const e of cov) {
      if (!e || !e.imageUrl) continue;
      total++;
      if (isStd(e.viewport)) continue;
      changed++;
      rowChanged = true;
      if (apply) {
        // 保留 v（版本号），只把取景重置成基准
        e.viewport = { s: REF.s, x: REF.x, y: REF.y, v: REF.v, fit: FIT };
      }
    }
    if (rowChanged) {
      rowsTouched++;
      if (apply) {
        // 真改了内容就打新时间戳，否则增量同步看不到（记忆铁律 12 / v144 的教训）
        r._upd = now;
        r._rev = (num(r._rev) || 0) + 1;
      }
    }
  }

  if (total > 0) {
    grandTotal += total;
    grandChanged += changed;
    let wrote = false;
    if (apply && changed > 0) {
      const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
      const bak = p + '.bak-vpstd-' + stamp;
      fs.copyFileSync(p, bak);
      fs.writeFileSync(p, JSON.stringify(obj, null, 2));
      wrote = true;
      console.log(`  已写 ${file}（备份 ${path.basename(bak)}）`);
    }
    report.push({ file, total, changed, rowsTouched, wrote });
  }
}

console.log(`\n=== ${apply ? '应用' : '干跑（未写盘）'} ===`);
for (const x of report) {
  if (x.missing) { console.log(`  ${x.file}：文件不存在，跳过`); continue; }
  if (x.error) { console.log(`  ${x.file}：解析失败 ${x.error}`); continue; }
  console.log(`  ${x.file.padEnd(18)} 封面 ${String(x.total).padStart(5)} 张  →  重置 ${String(x.changed).padStart(5)} 张（涉及 ${x.rowsTouched} 条记录）`);
}
console.log(`\n合计：封面 ${grandTotal} 张，重置 ${grandChanged} 张，原本已符合基准 ${grandTotal - grandChanged} 张`);
console.log(`基准值：s=${REF.s}  x=${REF.x}  y=${REF.y}  fit=${FIT}   （= 妙蛙种子）`);
if (!apply) console.log('\n这是干跑，没有改动任何文件。确认后加 --apply。');
