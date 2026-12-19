var R = { steps: {}, errs: [], fatal: null };
(async () => {
  const { chromium, devices } = require('C:/Users/biode/.workbuddy/binaries/node/workspace/node_modules/playwright');
  const browser = await chromium.launch({ args: ['--disable-blink-features=AutomationControlled'] });
  const ctx = await browser.newContext({
    viewport: { width: 414, height: 896 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
    locale: 'zh-CN'
  });
  const page = await ctx.newPage();
  page.on('pageerror', e => R.errs.push(String(e.message)));
  const urls = [
    'https://h5.m.taobao.com/awp/core/detail.htm?id=1096990699391',
    'https://detail.m.tmall.com/item.htm?id=1096990699391',
  ];
  R.steps.tries = [];
  for (const u of urls) {
    try {
      await page.goto(u, { waitUntil: 'domcontentloaded', timeout: 45000 });
      await page.waitForTimeout(3000);
      for (let i = 0; i < 14; i++) { await page.evaluate(() => window.scrollBy(0, 800)); await page.waitForTimeout(400); }
      await page.waitForTimeout(1000);
      const info = await page.evaluate(() => ({
        title: document.title, url: location.href,
        text: document.body.innerText.slice(0, 160).replace(/\n/g, ' | '),
        imgs: [...new Set([...performance.getEntriesByType('resource')].map(e => e.name).filter(n => /alicdn/.test(n)))].length
      }));
      R.steps.tries.push({ u: u, ...info });
      if (!/登录/.test(info.title)) break;
    } catch (e) { R.steps.tries.push({ u: u, err: String(e.message) }); }
  }
  await page.screenshot({ path: process.env.TEMP + '/tmall_m.png' });
  require('fs').writeFileSync(process.env.TEMP + '/tmall_m.json', JSON.stringify(R, null, 1));
  await browser.close();
})().catch(e => { R.fatal = String(e && e.message); try { require('fs').writeFileSync(process.env.TEMP + '/tmall_m.json', JSON.stringify(R, null, 1)); } catch(_) {} process.exit(1); });
