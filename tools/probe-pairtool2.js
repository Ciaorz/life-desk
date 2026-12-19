var R = { errs: [], info: null, fatal: null };
(async () => {
  const { chromium } = require('C:/Users/biode/.workbuddy/binaries/node/workspace/node_modules/playwright');
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1300, height: 800 } });
  page.on('pageerror', e => R.errs.push(String(e.message).slice(0, 300)));
  page.on('console', m => { if (m.type() === 'error') R.errs.push('[console] ' + m.text().slice(0, 200)); });
  await page.goto('http://127.0.0.1:50467/static-html/d46a0747994fc5d7/%E9%85%8D%E5%AF%B9%E5%B7%A5%E5%85%B7.html', { waitUntil: 'load' });
  await page.waitForTimeout(1500);
  R.info = await page.evaluate(() => ({
    title: document.title,
    cnt: (document.querySelector('#cnt')||{}).textContent,
    tot: (document.querySelector('#tot')||{}).textContent,
    left: (document.querySelector('#left')||{}).textContent,
    listKids: document.querySelectorAll('#list .name').length,
    gridKids: document.querySelectorAll('#grid .card').length,
    hasList: !!document.querySelector('#list'),
    hasGrid: !!document.querySelector('#grid'),
    namesLen: (typeof NAMES !== 'undefined') ? NAMES.length : 'undef',
    imgsLen: (typeof IMGS !== 'undefined') ? IMGS.length : 'undef',
    scriptCount: document.scripts.length,
    bodyLen: document.body.innerHTML.length
  }));
  await page.screenshot({ path: process.env.TEMP + '/probe-pairtool2.png' });
  require('fs').writeFileSync(process.env.TEMP + '/probe-pairtool2.json', JSON.stringify(R, null, 1));
  await browser.close();
})().catch(e => { R.fatal = String(e && e.message); try { require('fs').writeFileSync(process.env.TEMP + '/probe-pairtool2.json', JSON.stringify(R, null, 1)); } catch(_) {} process.exit(1); });
