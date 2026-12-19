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
    const forms = g4.filter(r => r['formCode']).map(r => r['编号'] + r['名称'] + '|' + r['formCode'] + '|' + (r['封面'][0] || {}).imageUrl);
    const noCover = g4.filter(r => !(r['封面'] || []).length).map(r => r['编号'] + r['名称']);
    return { seriesTotal: rows.length, g4: g4.length, withCover: withCover.length, noCover: noCover, forms: forms,
      sample: withCover.slice(0, 2).map(r => r['编号'] + r['名称'] + ' ' + r['封面'][0].imageUrl) };
  });
  // 打开系列详情截一张（看第四世代封面）
  await page.evaluate(() => {
    const se = window.__store.series.rows.find(x => x['系列名称'] === '全图鉴金属徽章');
    window.__ui.view = 'collection';
    const f = window.__ui.collection;
    f.mode = 'series'; f.classic = true; f.seriesId = se ? se._id : null; f.seriesSub = ''; f.seriesChild = ''; f.seriesStatus = '全部'; f.exclReserved = '';
    window.__render();
    window.scrollTo(0, 0);
  });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: process.env.TEMP + '/probe-gen4b.png' });
  require('fs').writeFileSync(process.env.TEMP + '/probe-gen4b.json', JSON.stringify(R, null, 1));
  await browser.close();
})().catch(e => { R.fatal = String(e && e.message); try { require('fs').writeFileSync(process.env.TEMP + '/probe-gen4b.json', JSON.stringify(R, null, 1)); } catch(_) {} process.exit(1); });
