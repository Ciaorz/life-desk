var R = { steps: {}, errs: [], console: [], fatal: null };
(async () => {
  const { chromium } = require('C:/Users/biode/.workbuddy/binaries/node/workspace/node_modules/playwright');
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.on('pageerror', e => R.errs.push(String(e.message)));
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') R.console.push(m.type() + ': ' + m.text().slice(0, 200)); });
  await page.route(/api\.github\.com|pages\.dev|workers\.dev/, r => r.abort());
  await page.goto('http://127.0.0.1:8123/?nosw', { waitUntil: 'load' });
  await page.waitForTimeout(3500);

  R.steps.state = await page.evaluate(() => {
    const out = { hasStore: !!window.__store, hasUi: !!window.__ui };
    if (window.__store) {
      out.modules = {};
      Object.keys(window.__store).forEach(k => {
        const m = window.__store[k];
        if (m && typeof m === 'object' && 'rows' in m) out.modules[k] = { status: m.status, rows: (m.rows || []).length };
      });
    }
    out.mode = (typeof MODE !== 'undefined') ? MODE : '(not global)';
    out.navBtns = document.querySelectorAll('nav button, .side nav button, aside button').length;
    out.mainHTML = (document.querySelector('main') || document.body).innerHTML.length;
    out.bodyText = (document.body.innerText || '').replace(/\s+/g, ' ').slice(0, 300);
    out.localCache = (localStorage.getItem('lifedesk_local_cache') || '').length;
    out.keys = Object.keys(localStorage).filter(k => k.indexOf('lifedesk') === 0).map(k => k + '=' + (localStorage.getItem(k) || '').length);
    return out;
  });
  await page.screenshot({ path: process.env.TEMP + '/blank-probe.png' });
  require('fs').writeFileSync(process.env.TEMP + '/probe-blank.json', JSON.stringify(R, null, 1));
  await browser.close();
})().catch(e => { R.fatal = String(e && e.message); try { require('fs').writeFileSync(process.env.TEMP + '/probe-blank.json', JSON.stringify(R, null, 1)); } catch(_) {} process.exit(1); });
