var R = { errs: [], info: null, fatal: null };
(async () => {
  const { chromium } = require('C:/Users/biode/.workbuddy/binaries/node/workspace/node_modules/playwright');
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1300, height: 800 } });
  page.on('pageerror', e => R.errs.push(String(e.message).slice(0, 300)));
  await page.goto('file:///E:/自制软件/存图文件夹/全图鉴金属徽章-第四代/配对工具.html', { waitUntil: 'load' });
  await page.waitForTimeout(1200);
  R.info = await page.evaluate(() => {
    const img = document.querySelector('#grid .card img');
    return {
      cnt: document.querySelector('#cnt').textContent, tot: document.querySelector('#tot').textContent, left: document.querySelector('#left').textContent,
      listKids: document.querySelectorAll('#list .name').length, gridKids: document.querySelectorAll('#grid .card').length,
      namesLen: NAMES.length, imgsLen: IMGS.length, pairsLen: Object.keys(pairs).length,
      firstImgLoaded: img ? img.complete : null, firstImgW: img ? img.naturalWidth : null,
      firstImgSrc: img ? img.getAttribute('src') : null
    };
  });
  await page.screenshot({ path: process.env.TEMP + '/probe-pairtool3.png' });
  require('fs').writeFileSync(process.env.TEMP + '/probe-pairtool3.json', JSON.stringify(R, null, 1));
  await browser.close();
})().catch(e => { R.fatal = String(e && e.message); try { require('fs').writeFileSync(process.env.TEMP + '/probe-pairtool3.json', JSON.stringify(R, null, 1)); } catch(_) {} process.exit(1); });
