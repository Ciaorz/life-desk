var R = { steps: {}, fatal: null };
(async () => {
  const { chromium } = require('C:/Users/biode/.workbuddy/binaries/node/workspace/node_modules/playwright');
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 950 }, deviceScaleFactor: 2 });
  await page.route(/api\.github\.com|pages\.dev|workers\.dev/, r => r.abort());
  await page.goto('http://127.0.0.1:8123/?nosw', { waitUntil: 'load' });
  await page.waitForFunction(() => window.__store && window.__store.collection && window.__store.collection.status !== 'loading', null, { timeout: 20000 });
  await page.waitForTimeout(600);
  await page.evaluate(() => {
    const se = window.__store.series.rows.find(x => x['系列名称'] === '精灵球扣毛绒挂件');
    window.__ui.view = 'collection';
    const f = window.__ui.collection;
    f.mode = 'series'; f.classic = true; f.seriesId = se ? se._id : null;
    window.__render();
  });
  await page.waitForTimeout(1000);
  const p = await page.$('.poster');
  if (p) { await p.scrollIntoViewIfNeeded(); await page.waitForTimeout(250); await p.screenshot({ path: process.env.TEMP + '/cmp-item.png' }); }
  R.steps.item = await page.evaluate(() => {
    const c = document.querySelector('.poster .cover');
    if (!c) return null;
    const r = c.getBoundingClientRect(), s = c.querySelector('.pkstrip');
    const sr = s ? s.getBoundingClientRect() : null;
    return { w: +r.width.toFixed(1), h: +r.height.toFixed(1), hOverW: +(r.height / r.width).toFixed(4),
             stripH: sr ? +sr.height.toFixed(1) : null,
             visibleHOverW: sr ? +((r.height - sr.height) / r.width).toFixed(4) : null,
             stripBg: s ? getComputedStyle(s).backgroundColor : null, coverBg: getComputedStyle(c).backgroundColor };
  });
  require('fs').writeFileSync(process.env.TEMP + '/probe-cmp2.json', JSON.stringify(R, null, 1));
  await browser.close();
})().catch(e => { R.fatal = String(e && e.message); try { require('fs').writeFileSync(process.env.TEMP + '/probe-cmp2.json', JSON.stringify(R, null, 1)); } catch(_) {} process.exit(1); });
