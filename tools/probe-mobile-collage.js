/* 手机视口验收：掌心Fit 系列卡拼贴是否正常渲染 */
var R = { steps: {}, errs: [], fatal: null };
(async () => {
  const { chromium, devices } = require('C:/Users/biode/.workbuddy/binaries/node/workspace/node_modules/playwright');
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, userAgent: devices['iPhone 13'].userAgent });
  const page = await ctx.newPage();
  page.on('pageerror', e => R.errs.push(String(e.message)));
  await page.route(/api\.github\.com|pages\.dev|workers\.dev/, r => r.abort());
  await page.goto('http://localhost:8123/?nosw', { waitUntil: 'load' });
  await page.waitForFunction(() => window.__store && window.__store.collection && window.__store.collection.status !== 'loading', null, { timeout: 20000 });
  await page.waitForFunction(() => window.__store.series.rows.length > 0, null, { timeout: 15000 });
  await page.evaluate(() => {
    window.__ui.view = 'collection';
    const f = window.__ui.collection;
    f.mode = 'series'; f.classic = true; f.seriesId = null; f.seriesWall = '';
    window.__render();
  });
  await page.waitForTimeout(400);
  R.steps.card = await page.evaluate(() => {
    const cards = [...document.querySelectorAll('.ipseries-card')];
    const c = cards.find(x => (x.innerText || '').indexOf('掌心Fit') > -1);
    if (!c) return { found: false, names: cards.slice(0, 6).map(x => (x.querySelector('strong') || {}).textContent) };
    const ph = c.querySelector('.ph');
    const imgs = [...ph.querySelectorAll('.cv-cl-img')];
    return {
      found: true,
      imgs: imgs.length,
      phRect: (r => ({ w: Math.round(r.width), h: Math.round(r.height) }))(ph.getBoundingClientRect()),
      hasCvi: /--cvi/.test(ph.getAttribute('style') || ''),
      firstImg: imgs[0] ? (r => ({ w: Math.round(r.width), h: Math.round(r.height) }))(imgs[0].getBoundingClientRect()) : null
    };
  });
  const card = await page.evaluateHandle(() => {
    const cards = [...document.querySelectorAll('.ipseries-card')];
    return cards.find(x => (x.innerText || '').indexOf('掌心Fit') > -1) || null;
  });
  if (await card.evaluate(el => !!el)) {
    await card.evaluate(el => el.scrollIntoView({ block: 'center' }));
    await page.waitForTimeout(200);
    await card.asElement().screenshot({ path: process.env.TEMP + '/probe-mobile-collage.png' });
  }
  require('fs').writeFileSync(process.env.TEMP + '/probe-mobile-collage.json', JSON.stringify(R, null, 1));
  await browser.close();
})().catch(e => {
  R.fatal = String(e && e.message);
  try { require('fs').writeFileSync(process.env.TEMP + '/probe-mobile-collage.json', JSON.stringify(R, null, 1)); } catch(_) {}
  process.exit(1);
});
