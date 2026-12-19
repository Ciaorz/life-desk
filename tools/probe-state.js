var R = { errs: [], info: null, fatal: null };
(async () => {
  const { chromium } = require('C:/Users/biode/.workbuddy/binaries/node/workspace/node_modules/playwright');
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1300, height: 900 } });
  page.on('pageerror', e => R.errs.push(String(e.message).slice(0, 200)));
  page.on('console', m => { if (m.type() === 'warning' || m.type() === 'error') R.errs.push('[' + m.type() + '] ' + m.text().slice(0, 160)); });
  await page.route(/api\.github\.com|pages\.dev|workers\.dev/, r => r.abort());
  await page.goto('http://127.0.0.1:8123/?nosw', { waitUntil: 'load' });
  await page.waitForTimeout(6000);
  R.info = await page.evaluate(() => {
    const s = window.__store || {};
    const out = { keys: Object.keys(s), counts: {} };
    Object.keys(s).forEach(k => { out.counts[k] = ((s[k] && s[k].rows) || []).length; });
    const st = document.getElementById('ghStatus');
    out.status = st ? st.textContent : null;
    out.bodyText = (document.body.innerText || '').slice(0, 300);
    out.dialogs = [...document.querySelectorAll('.ov,.dlg,.modal,[class*=confirm]')].map(x => (x.innerText || '').trim().slice(0, 80)).filter(Boolean).slice(0, 6);
    return out;
  });
  await page.screenshot({ path: process.env.TEMP + '/probe-state.png' });
  require('fs').writeFileSync(process.env.TEMP + '/probe-state.json', JSON.stringify(R, null, 1));
  await browser.close();
})().catch(e => { R.fatal = String(e && e.message); try { require('fs').writeFileSync(process.env.TEMP + '/probe-state.json', JSON.stringify(R, null, 1)); } catch(_) {} process.exit(1); });
