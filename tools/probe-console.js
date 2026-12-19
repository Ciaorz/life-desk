var R = { info: [], errors: [], state: {}, fatal: null };
(async () => {
  const { chromium } = require('C:/Users/biode/.workbuddy/binaries/node/workspace/node_modules/playwright');
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.on('console', m => {
    var t = m.type(), x = m.text().slice(0, 160);
    if (t === 'info') R.info.push(x);
    if (t === 'error') R.errors.push(x);
  });
  page.on('pageerror', e => R.errors.push('pageerror: ' + String(e.message).slice(0, 120)));
  await page.goto('http://127.0.0.1:8123/?nosw', { waitUntil: 'load' });
  await page.waitForTimeout(3500);
  R.state = await page.evaluate(() => {
    const imgs = [...document.querySelectorAll('.poster .cover')].slice(0, 5);
    return {
      nav: document.querySelectorAll('#nav button').length,
      rows: (window.__store && window.__store.collection) ? window.__store.collection.rows.length : -1,
      sampleStyles: imgs.map(c => (c.getAttribute('style') || '').slice(0, 60))
    };
  });
  require('fs').writeFileSync(process.env.TEMP + '/probe-console.json', JSON.stringify(R, null, 1));
  await browser.close();
})().catch(e => { R.fatal = String(e && e.message); try { require('fs').writeFileSync(process.env.TEMP + '/probe-console.json', JSON.stringify(R, null, 1)); } catch(_) {} process.exit(1); });
