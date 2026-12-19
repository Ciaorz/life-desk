var R = { steps: {}, errs: [], fatal: null };
(async () => {
  const { chromium } = require('C:/Users/biode/.workbuddy/binaries/node/workspace/node_modules/playwright');
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.on('pageerror', e => R.errs.push(String(e.message)));
  const url = 'file:///' + encodeURI('E:/自制软件/存图文件夹/全图鉴金属徽章-第三代/配对工具.html');
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForSelector('.name', { timeout: 10000 });
  R.steps.list = await page.evaluate(() => ({
    names: document.querySelectorAll('.name').length,
    first: document.querySelector('.name .nm').textContent,
    selected: (document.querySelector('.name.sel') || {}).dataset,
    cards: document.querySelectorAll('.card').length,
    title: document.querySelector('#ttl').textContent.trim()
  }));
  await page.waitForTimeout(400);
  // 点第一个图绑定
  const before = await page.evaluate(() => localStorage.getItem('badge3-pairs'));
  await page.click('.card');
  await page.waitForTimeout(200);
  R.steps.bound = await page.evaluate(() => ({
    stored: localStorage.getItem('badge3-pairs'),
    cnt: document.querySelector('#cnt').textContent,
    title: document.querySelector('#ttl').textContent.trim()
  }));
  // 图片是否真加载
  R.steps.imgLoad = await page.evaluate(() => {
    const im = document.querySelector('.card img');
    return { w: im.naturalWidth, h: im.naturalHeight, src: im.getAttribute('src').slice(0, 40) };
  });
  await page.screenshot({ path: process.env.TEMP + '/pair-tool.png' });
  require('fs').writeFileSync(process.env.TEMP + '/pair.json', JSON.stringify(R, null, 1));
  await browser.close();
})().catch(e => { R.fatal = String(e && e.message); try { require('fs').writeFileSync(process.env.TEMP + '/pair.json', JSON.stringify(R, null, 1)); } catch(_) {} process.exit(1); });
