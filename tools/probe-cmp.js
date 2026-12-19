var R = { steps: {}, fatal: null };
(async () => {
  const { chromium } = require('C:/Users/biode/.workbuddy/binaries/node/workspace/node_modules/playwright');
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 950 }, deviceScaleFactor: 2 });
  await page.route(/api\.github\.com|pages\.dev|workers\.dev/, r => r.abort());
  await page.goto('http://127.0.0.1:8123/?nosw', { waitUntil: 'load' });
  await page.waitForFunction(() => window.__store && window.__store.collection && window.__store.collection.status !== 'loading', null, { timeout: 20000 });
  await page.waitForTimeout(600);
  // 系列墙
  await page.evaluate(() => {
    window.__ui.view = 'collection';
    const f = window.__ui.collection; f.mode = 'series'; f.classic = true; f.seriesId = null;
    window.__render();
  });
  await page.waitForTimeout(900);
  await page.screenshot({ path: process.env.TEMP + '/cmp-series.png' });
  // 藏品墙（挂件）
  await page.evaluate(() => {
    const f = window.__ui.collection; f.mode = 'cat'; f.cat = '毛绒'; f.sub = '挂件'; f.classic = true;
    window.__render();
  });
  await page.waitForTimeout(900);
  const p = await page.$('.poster');
  if (p) { await p.scrollIntoViewIfNeeded(); await page.waitForTimeout(200); await p.screenshot({ path: process.env.TEMP + '/cmp-item.png' }); }
  R.steps.item = await page.evaluate(() => {
    const c = document.querySelector('.poster .cover');
    if (!c) return null;
    const r = c.getBoundingClientRect();
    const strip = c.querySelector('.pkstrip');
    const sr = strip ? strip.getBoundingClientRect() : null;
    return { w: +r.width.toFixed(1), h: +r.height.toFixed(1), ratio: +(r.height / r.width).toFixed(4),
             stripH: sr ? +sr.height.toFixed(1) : null, visibleRatio: sr ? +((r.height - sr.height) / r.width).toFixed(4) : null };
  });
  require('fs').writeFileSync(process.env.TEMP + '/probe-cmp.json', JSON.stringify(R, null, 1));
  await browser.close();
})().catch(e => { R.fatal = String(e && e.message); try { require('fs').writeFileSync(process.env.TEMP + '/probe-cmp.json', JSON.stringify(R, null, 1)); } catch(_) {} process.exit(1); });
