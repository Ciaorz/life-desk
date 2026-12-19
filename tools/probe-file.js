var R = { steps: {}, errs: [], console: [], fatal: null };
(async () => {
  const { chromium } = require('C:/Users/biode/.workbuddy/binaries/node/workspace/node_modules/playwright');
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.on('pageerror', e => R.errs.push(String(e.message)));
  page.on('console', m => { if (m.type() === 'error') R.console.push(m.text().slice(0, 180)); });
  const url = 'file:///' + encodeURI('E:/自制软件/生活后台/clean/index.html');
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForTimeout(4000);
  R.steps.state = await page.evaluate(() => {
    const out = { hasStore: !!window.__store };
    if (window.__store) {
      out.modules = {};
      Object.keys(window.__store).forEach(k => {
        const m = window.__store[k];
        if (m && typeof m === 'object' && 'rows' in m) out.modules[k] = m.status + '/' + (m.rows || []).length;
      });
    }
    out.navBtns = document.querySelectorAll('nav button, aside button').length;
    out.bodyText = (document.body.innerText || '').replace(/\s+/g, ' ').slice(0, 260);
    out.cacheLen = (localStorage.getItem('lifedesk_local_cache') || '').length;
    return out;
  });
  await page.screenshot({ path: process.env.TEMP + '/file-probe.png' });
  require('fs').writeFileSync(process.env.TEMP + '/probe-file.json', JSON.stringify(R, null, 1));
  await browser.close();
})().catch(e => { R.fatal = String(e && e.message); try { require('fs').writeFileSync(process.env.TEMP + '/probe-file.json', JSON.stringify(R, null, 1)); } catch(_) {} process.exit(1); });
