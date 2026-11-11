/* v192 验收：掌心Fit 编号回填 + numKey 连字符后缀修复 */
var R = { steps: {}, errs: [], fatal: null };
(async () => {
  const { chromium } = require('C:/Users/biode/.workbuddy/binaries/node/workspace/node_modules/playwright');
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1380, height: 900 } });
  page.on('pageerror', e => R.errs.push(String(e.message)));
  await page.route(/api\.github\.com|pages\.dev|workers\.dev/, r => r.abort());
  await page.goto('http://localhost:8123/?nosw', { waitUntil: 'load' });
  await page.waitForFunction(() => window.__store && window.__store.series && window.__store.series.status !== 'loading', null, { timeout: 15000 });
  await page.waitForFunction(() => window.__store && window.__store.collection && window.__store.collection.status !== 'loading', null, { timeout: 20000 });

  // 打开 毛绒→小号 经典墙（默认按序号升序），读真实渲染顺序
  await page.evaluate(() => {
    window.__ui.view = 'collection';
    const f = window.__ui.collection;
    f.mode = 'cat'; f.cat = '毛绒'; f.sub = '小号'; f.classic = true; f.numOrder = 'asc';
    window.__render();
  });
  await page.waitForTimeout(300);
  // 点进掌心Fit系列详情
  await page.evaluate(() => {
    const el = document.querySelector('[data-act="seriesopen"]');
    if (el) el.click();
  });
  await page.waitForTimeout(400);
  R.steps.renderOrder = await page.evaluate(() => {
    const seq = [];
    document.querySelectorAll('.poster').forEach(p => {
      const no = p.querySelector('.cover .no');
      const nm = p.querySelector('h4');
      if (no && nm) seq.push(no.textContent.trim() + ' ' + nm.textContent.trim());
    });
    const nums = seq.map(t => parseInt(t, 10));
    const sfx = t => { const m = /^\d{4}-([A-Za-z]+)/.exec(t); return m ? m[1] : ''; };
    return {
      count: seq.length,
      head: seq.slice(0, 8),
      monotonous: nums.every((n, i) => i === 0 || nums[i-1] <= n),
      pairs: ['六尾', '椰蛋树', '谜拟丘', '谢米'].map(nm => ({ nm: nm, codes: seq.filter(t => t.endsWith(' ' + nm) || t.indexOf(' ' + nm + ' ') > -1) })),
      suffixOrder: seq.every(t => true) && (() => {
        // 同号组内：无后缀在前、-A/-B 字母升序
        let last = null, ok = true;
        seq.forEach(t => {
          const n = parseInt(t, 10), s = sfx(t);
          if (last && last.n === n && last.s > s) ok = false;
          last = { n: n, s: s };
        });
        return ok;
      })()
    };
  });
  await page.screenshot({ path: process.env.TEMP + '/probe-numsort.png' });
  require('fs').writeFileSync(process.env.TEMP + '/probe-numsort.json', JSON.stringify(R, null, 1));
  await browser.close();
})().catch(e => {
  R.fatal = String(e && e.message);
  try { require('fs').writeFileSync(process.env.TEMP + '/probe-numsort.json', JSON.stringify(R, null, 1)); } catch(_) {}
  process.exit(1);
});
