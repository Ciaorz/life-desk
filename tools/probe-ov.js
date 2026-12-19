var R = { steps: {}, errs: [], fatal: null };
(async () => {
  const { chromium } = require('C:/Users/biode/.workbuddy/binaries/node/workspace/node_modules/playwright');
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 950 }, deviceScaleFactor: 2 });
  page.on('pageerror', e => R.errs.push(String(e.message)));
  await page.route(/api\.github\.com|pages\.dev|workers\.dev/, r => r.abort());
  await page.goto('http://127.0.0.1:8123/?nosw', { waitUntil: 'load' });
  await page.waitForFunction(() => window.__store && window.__store.collection && window.__store.collection.status !== 'loading', null, { timeout: 20000 });
  await page.waitForTimeout(900);
  R.steps.info = await page.evaluate(() => {
    const cls = {};
    document.querySelectorAll('*').forEach(el => {
      const c = (el.className || '').toString();
      if (/series|ipcard|ipgrid|grp/i.test(c)) cls[c] = (cls[c] || 0) + 1;
    });
    return { view: window.__ui.view, classes: cls, bodyH: document.body.scrollHeight };
  });
  await page.screenshot({ path: process.env.TEMP + '/ov-full.png', fullPage: false });
  require('fs').writeFileSync(process.env.TEMP + '/probe-ov.json', JSON.stringify(R, null, 1));
  await browser.close();
})().catch(e => { R.fatal = String(e && e.message); try { require('fs').writeFileSync(process.env.TEMP + '/probe-ov.json', JSON.stringify(R, null, 1)); } catch(_) {} process.exit(1); });
