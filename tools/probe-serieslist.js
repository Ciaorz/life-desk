var R = { steps: {}, errs: [], fatal: null };
(async () => {
  const { chromium } = require('C:/Users/biode/.workbuddy/binaries/node/workspace/node_modules/playwright');
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 950 }, deviceScaleFactor: 2 });
  page.on('pageerror', e => R.errs.push(String(e.message)));
  await page.route(/api\.github\.com|pages\.dev|workers\.dev/, r => r.abort());
  await page.goto('http://127.0.0.1:8123/?nosw', { waitUntil: 'load' });
  await page.waitForFunction(() => window.__store && window.__store.collection && window.__store.collection.status !== 'loading', null, { timeout: 20000 });
  await page.waitForTimeout(600);
  // 点侧栏「藏品馆」
  await page.click('nav button:has-text("藏品馆")');
  await page.waitForTimeout(900);
  // 进入经典列表
  const classic = await page.$('button:has-text("经典列表")');
  if (classic) { await classic.click(); await page.waitForTimeout(1200); }
  // 点「按系列」
  const seg = await page.$('button:has-text("按系列")');
  if (seg) { await seg.click(); await page.waitForTimeout(1200); }
  R.steps.after = await page.evaluate(() => ({
    view: window.__ui.view,
    mode: window.__ui.collection && window.__ui.collection.mode,
    ipseries: document.querySelectorAll('.ipseries-card').length,
    ipcard: document.querySelectorAll('.ipcard').length,
    poster: document.querySelectorAll('.poster').length,
    grps: [...document.querySelectorAll('.grp h4')].map(h => h.textContent.trim()).slice(0, 6)
  }));
  await page.screenshot({ path: process.env.TEMP + '/serieslist.png' });
  require('fs').writeFileSync(process.env.TEMP + '/probe-serieslist.json', JSON.stringify(R, null, 1));
  await browser.close();
})().catch(e => { R.fatal = String(e && e.message); try { require('fs').writeFileSync(process.env.TEMP + '/probe-serieslist.json', JSON.stringify(R, null, 1)); } catch(_) {} process.exit(1); });
