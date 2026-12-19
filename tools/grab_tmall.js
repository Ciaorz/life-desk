/* 抓天猫商品页的全部 alicdn 图片地址（滚到底 + performance + DOM + 背景图） */
var R = { steps: {}, errs: [], fatal: null };
(async () => {
  const { chromium } = require('C:/Users/biode/.workbuddy/binaries/node/workspace/node_modules/playwright');
  const browser = await chromium.launch({ args: ['--disable-blink-features=AutomationControlled'] });
  const ctx = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    locale: 'zh-CN'
  });
  const page = await ctx.newPage();
  page.on('pageerror', e => R.errs.push(String(e.message)));
  const url = 'https://detail.tmall.com/item.htm?abbucket=0&id=1096990699391&mi_id=0000bm4eRZkgXE5aTfqC6gZq4tR4VCPBh0_hKT-uQBpMnUs&ns=1&skuId=6320800879649&spm=a21xtw.29978516.product_shelf.2.2f3e11d109beWk&xxc=taobaoSearch';
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(3500);
  R.steps.title = await page.title();
  R.steps.urlNow = page.url();
  // 滚到底，触发详情懒加载
  for (let i = 0; i < 26; i++) {
    await page.evaluate(() => window.scrollBy(0, 900));
    await page.waitForTimeout(450);
  }
  await page.waitForTimeout(1200);
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.waitForTimeout(1500);

  R.steps.urls = await page.evaluate(() => {
    const set = new Set();
    performance.getEntriesByType('resource').forEach(e => { if (/alicdn/.test(e.name)) set.add(e.name); });
    document.querySelectorAll('img').forEach(im => {
      if (im.src) set.add(im.src);
      if (im.getAttribute('srcset')) im.getAttribute('srcset').split(',').forEach(s => { const u = s.trim().split(' ')[0]; if (u) set.add(u); });
      if (im.getAttribute('data-src')) set.add(im.getAttribute('data-src'));
      if (im.getAttribute('data-ks-lazyload')) set.add(im.getAttribute('data-ks-lazyload'));
    });
    document.querySelectorAll('*').forEach(el => {
      const bg = getComputedStyle(el).backgroundImage;
      if (bg && bg !== 'none' && bg.indexOf('alicdn') > -1) {
        const m = /url\(["']?([^"')]+)/.exec(bg); if (m) set.add(m[1]);
      }
    });
    return [...set].filter(u => /^https?:/.test(u));
  });
  R.steps.pageText = (await page.evaluate(() => document.body.innerText.slice(0, 300)));
  await page.screenshot({ path: process.env.TEMP + '/tmall_page.png', fullPage: false });
  require('fs').writeFileSync(process.env.TEMP + '/tmall_urls.json', JSON.stringify(R, null, 1));
  await browser.close();
})().catch(e => {
  R.fatal = String(e && e.message);
  try { require('fs').writeFileSync(process.env.TEMP + '/tmall_urls.json', JSON.stringify(R, null, 1)); } catch(_) {}
  process.exit(1);
});
