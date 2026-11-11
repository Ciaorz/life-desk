'use strict';
// 把全量 item 的封面 viewport 统一成「30周年冰箱贴 / 贴纸版 / 妙蛙种子」的基准值。
// 干跑默认；加 --apply 才写盘（逐文件备份 + 幂等）。
const fs = require('fs');
const path = require('path');
const dataDir = path.resolve(__dirname, '..', 'data');

const REF = { s: 0.6, x: 0, y: 8.428571428571429, v: 2 };
const EPS = 1e-6;
const apply = process.argv.includes('--apply');

function near(a, b) { return Math.abs((a || 0) - b) < EPS; }
function vpMatch(vp) {
  if (!vp) return false;
  return near(vp.s, REF.s) && near(vp.x, REF.x) && near(vp.y, REF.y) && num(vp.v) >= 2;
}
function num(v) { const n = Number(v); return isFinite(n) ? n : 0; }

// 枚举所有业务数据文件（排除备份 / 索引 / legacy）
const all = fs.readdirSync(dataDir).filter(f => f.endsWith('.json'));
const targets = all.filter(f =>
  !/bak|backup|_index|_legacy|orig|optimize/i.test(f) && f !== 'lifedesk.json'
);
targets.push('lifedesk.json');

function getRows(obj) {
  if (Array.isArray(obj)) return obj;
  if (obj && obj.__main) {
    let rows = [];
    for (const k in obj.__main) { if (Array.isArray(obj.__main[k])) rows = rows.concat(obj.__main[k]); }
    return rows;
  }
  if (obj && Array.isArray(obj.rows)) return obj.rows;
  return [];
}

let grandTotal = 0, grandChanged = 0;
const perFile = [];

for (const f of targets) {
  const p = path.join(dataDir, f);
  let obj;
  try { obj = JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { continue; }
  const rows = getRows(obj);
  let total = 0, changed = 0, skipped = 0;
  for (const r of rows) {
    if (!r || typeof r !== 'object') continue;
    const cov = r['封面'];
    if (!Array.isArray(cov) || !cov.length) continue;
    const e0 = cov[0];
    if (!e0 || !e0.imageUrl) { skipped++; continue; }
    total++;
    if (vpMatch(e0.viewport)) continue; // 已是基准值，跳过（幂等）
    changed++;
    if (apply) {
      e0.viewport = { s: REF.s, x: REF.x, y: REF.y, v: 2 };
    }
  }
  if (total > 0) {
    perFile.push({ file: f, total, changed, skipped, wrote: apply && changed > 0 });
    grandTotal += total; grandChanged += changed;
    if (apply && changed > 0) {
      const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
      const bak = p + '.bak-vpdefault-' + stamp;
      fs.copyFileSync(p, bak);
      fs.writeFileSync(p, JSON.stringify(obj, null, 2));
      console.log(`  已写 ${f}（备份 ${path.basename(bak)}）`);
    }
  }
}

console.log('\n=== 干跑统计（未写盘）==='.replace('干跑', apply ? '应用' : '干跑'));
for (const x of perFile) {
  console.log(`  ${x.file.padEnd(28)} 封面数=${x.total}  将改=${x.changed}${x.skipped ? '  跳过(无图)=' + x.skipped : ''}`);
}
console.log(`\n总计：封面 ${grandTotal} 张，将更新 ${grandChanged} 张，已符合基准 ${grandTotal - grandChanged} 张`);
if (!apply) console.log('\n（这是干跑，没有改动任何文件。加 --apply 才真正写入）');
