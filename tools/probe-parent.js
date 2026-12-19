var R = { steps: {}, fatal: null };
(async () => {
  const { chromium } = require('C:/Users/biode/.workbuddy/binaries/node/workspace/node_modules/playwright');
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 950 } });
  await page.route(/api\.github\.com|pages\.dev|workers\.dev/, r => r.abort());
  await page.goto('http://127.0.0.1:8123/?nosw', { waitUntil: 'load' });
  await page.waitForFunction(() => window.__store && window.__store.collection && window.__store.collection.status !== 'loading', null, { timeout: 20000 });
  await page.waitForTimeout(500);
  await page.evaluate(() => {
    window.__ui.view = 'collection';
    const f = window.__ui.collection;
    f.mode = 'series'; f.classic = true; f.seriesId = null;
    window.__render();
  });
  await page.waitForTimeout(900);
  R.steps.info = await page.evaluate(() => {
    const c = document.querySelector('.ipcard');
    const chain = [];
    let p = c;
    while (p && chain.length < 5) { chain.push(p.className || p.tagName); p = p.parentElement; }
    return { chain: chain, ipseriesGrid: document.querySelectorAll('.ipseries-grid').length,
             ipgrid: document.querySelectorAll('.ipgrid').length,
             phAspect: c ? getComputedStyle(c.querySelector('.ph')).aspectRatio : null };
  });
  require('fs').writeFileSync(process.env.TEMP + '/probe-parent.json', JSON.stringify(R, null, 1));
  await browser.close();
})().catch(e => { R.fatal = String(e && e.message); try { require('fs').writeFileSync(process.env.TEMP + '/probe-parent.json', JSON.stringify(R, null, 1)); } catch(_) {} process.exit(1); });
