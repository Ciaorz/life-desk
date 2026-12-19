var R = { errs: [], info: null, fatal: null };
(async () => {
  const { chromium } = require('C:/Users/biode/.workbuddy/binaries/node/workspace/node_modules/playwright');
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 950 } });
  page.on('pageerror', e => R.errs.push(String(e.message).slice(0, 200)));
  await page.route(/api\.github\.com|pages\.dev|workers\.dev/, r => r.abort());
  await page.goto('http://127.0.0.1:8123/?nosw', { waitUntil: 'load' });
  await page.waitForFunction(() => window.__store && window.__store.collection && (window.__store.collection.rows || []).length > 0, null, { timeout: 30000 });
  await page.waitForTimeout(800);
  R.info = await page.evaluate(() => {
    const rows = window.__store.collection.rows.filter(r => r['系列'] === '全图鉴金属徽章');
    const g4 = rows.filter(r => /^\d+$/.test(String(r['编号'])) && +r['编号'] >= 387 && +r['编号'] <= 493);
    const withCover = g4.filter(r => (r['封面'] || []).length);
    return {
      seriesTotal: rows.length, g4Total: g4.length, g4WithCover: withCover.length,
      forms: rows.filter(r => ['0412', '0413'].indexOf(String(r['编号'])) >= 0).map(r => r['名称'] + '|' + (r['formCode'] || '-') + '|' + ((r['封面'] || [])[0] || {}).imageUrl),
      sample: withCover.slice(0, 3).map(r => r['编号'] + r['名称'] + ' ' + r['封面'][0].imageUrl)
    };
  });
  await page.screenshot({ path: process.env.TEMP + '/probe-gen4.png' });
  require('fs').writeFileSync(process.env.TEMP + '/probe-gen4.json', JSON.stringify(R, null, 1));
  await browser.close();
})().catch(e => { R.fatal = String(e && e.message); try { require('fs').writeFileSync(process.env.TEMP + '/probe-gen4.json', JSON.stringify(R, null, 1)); } catch(_) {} process.exit(1); });
