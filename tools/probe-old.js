var R = { steps: {}, errs: [], fatal: null };
(async () => {
  const { chromium } = require('C:/Users/biode/.workbuddy/binaries/node/workspace/node_modules/playwright');
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1092, height: 613 } });
  page.on('pageerror', e => R.errs.push(String(e.message).slice(0, 200)));
  const url = 'file:///' + encodeURI('E:/自制软件/生活后台/index.html');
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForTimeout(4000);
  R.steps.state = await page.evaluate(() => ({
    navBtns: document.querySelectorAll('#nav button').length,
    stageLen: (document.getElementById('stage') || {}).innerHTML ? document.getElementById('stage').innerHTML.length : 0,
    bodyText: (document.body.innerText || '').replace(/\s+/g, ' ').slice(0, 220),
    fatal: !!document.getElementById('__fatal'),
    hasStore: !!window.__store,
    theme: document.documentElement.getAttribute('data-theme')
  }));
  await page.screenshot({ path: process.env.TEMP + '/old-probe.png' });
  require('fs').writeFileSync(process.env.TEMP + '/probe-old.json', JSON.stringify(R, null, 1));
  await browser.close();
})().catch(e => { R.fatal = String(e && e.message); try { require('fs').writeFileSync(process.env.TEMP + '/probe-old.json', JSON.stringify(R, null, 1)); } catch(_) {} process.exit(1); });
