var R = { steps: {}, fatal: null, errs: [] };
(async () => {
  const { chromium } = require('C:/Users/biode/.workbuddy/binaries/node/workspace/node_modules/playwright');
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 950 }, deviceScaleFactor: 2 });
  page.on('pageerror', e => R.errs.push(String(e.message)));
  await page.route(/api\.github\.com|pages\.dev|workers\.dev/, r => r.abort());
  await page.goto('http://127.0.0.1:8123/?nosw', { waitUntil: 'load' });
  await page.waitForFunction(() => window.__store && window.__store.collection && window.__store.collection.status !== 'loading', null, { timeout: 20000 });
  await page.waitForTimeout(600);
  await page.evaluate(() => {
    window.__ui.view = 'collection';
    const f = window.__ui.collection; f.mode = 'series'; f.classic = true; f.seriesId = null;
    window.__render();
  });
  await page.waitForTimeout(900);
  R.steps.series = await page.evaluate(() => {
    const ph = n => { const e = n && n.querySelector('.ph'); if (!e) return null; const r = e.getBoundingClientRect(); return +(r.height / r.width).toFixed(4); };
    const cards = [...document.querySelectorAll('.ipgrid .ipcard')];
    return {
      total: cards.length,
      seriesRatio: ph(cards[0]),
      addRatio: ph(cards.find(c => c.classList.contains('add'))),
      gridCls: (document.querySelector('.ipgrid') || {}).className
    };
  });
  await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => x.textContent.trim() === '按 IP'); if (b) b.click(); });
  await page.waitForTimeout(900);
  R.steps.ip = await page.evaluate(() => {
    const c = document.querySelector('.ipgrid .ipcard');
    const e = c && c.querySelector('.ph');
    if (!e) return null;
    const r = e.getBoundingClientRect();
    return { ratio: +(r.height / r.width).toFixed(4), cls: c.className };
  });
  await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => x.textContent.trim() === '按系列'); if (b) b.click(); });
  await page.waitForTimeout(900);
  await page.screenshot({ path: process.env.TEMP + '/final-series.png' });
  require('fs').writeFileSync(process.env.TEMP + '/probe-final.json', JSON.stringify(R, null, 1));
  await browser.close();
})().catch(e => { R.fatal = String(e && e.message); try { require('fs').writeFileSync(process.env.TEMP + '/probe-final.json', JSON.stringify(R, null, 1)); } catch(_) {} process.exit(1); });
