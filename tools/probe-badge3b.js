var R = { steps: {}, errs: [], fatal: null };
(async () => {
  const { chromium } = require('C:/Users/biode/.workbuddy/binaries/node/workspace/node_modules/playwright');
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  page.on('pageerror', e => R.errs.push(String(e.message)));
  await page.route(/api\.github\.com|pages\.dev|workers\.dev/, r => r.abort());
  await page.goto('http://localhost:8123/?nosw', { waitUntil: 'load' });
  await page.waitForFunction(() => window.__store && window.__store.collection && window.__store.collection.status !== 'loading', null, { timeout: 20000 });
  await page.waitForTimeout(800);

  R.steps.data = await page.evaluate(() => {
    const rows = window.__store.collection.rows.filter(r => {
      const n = parseInt(r['编号'], 10); return n >= 252 && n <= 386;
    });
    let withCover = 0, withVp = 0, lack = [];
    rows.forEach(r => {
      const cv = r['封面'];
      if (Array.isArray(cv) && cv[0] && cv[0].imageUrl) { withCover++; if (cv[0].viewport) withVp++; }
      else lack.push(r['编号'] + ' ' + r['名称']);
    });
    return { total: rows.length, withCover: withCover, withVp: withVp, lack: lack };
  });

  R.steps.setup = await page.evaluate(() => {
    const se = window.__store.series.rows.find(x => x['系列名称'] === '全图鉴金属徽章');
    window.__ui.view = 'collection';
    const f = window.__ui.collection;
    f.mode = 'series'; f.classic = true; f.seriesId = se ? se._id : null; f.seriesSub = ''; f.seriesChild = '';
    window.__render();
    return { id: se ? se._id : null, posters: document.querySelectorAll('.poster').length };
  });
  await page.waitForTimeout(900);

  R.steps.cards = await page.evaluate(() => {
    const out = [];
    document.querySelectorAll('.poster').forEach(p => {
      const m = /(\d{4})/.exec((p.querySelector('.cover .no') || {}).textContent || '');
      if (!m) return;
      const n = parseInt(m[1], 10);
      if (n >= 295 && n <= 300 || n >= 326 && n <= 330 || n >= 384) {
        const c = p.querySelector('.cover');
        out.push({ no: n, cls: c.className, hasCvi: /--cvi/.test(c.getAttribute('style') || ''), placeholder: !!c.querySelector('b') });
      }
    });
    return out;
  });
  await page.evaluate(() => {
    const el = [...document.querySelectorAll('.poster')].find(p => /铁掌力士/.test(p.innerText || ''));
    if (el) el.click();
  });
  await page.waitForTimeout(700);
  R.steps.detail = await page.evaluate(() => {
    const b = document.querySelector('.dbig');
    return b ? { cls: b.className, hasCvi: /--cvi/.test(b.getAttribute('style') || '') } : null;
  });
  await page.evaluate(() => { const s = document.querySelector('#sheetHost [data-act="closeSheet"], #sheetHost .sheet-close'); if (s) s.click(); });
  await page.waitForTimeout(300);
  await page.screenshot({ path: process.env.TEMP + '/probe-badge3b.png' });
  require('fs').writeFileSync(process.env.TEMP + '/probe-badge3b.json', JSON.stringify(R, null, 1));
  await browser.close();
})().catch(e => { R.fatal = String(e && e.message); try { require('fs').writeFileSync(process.env.TEMP + '/probe-badge3b.json', JSON.stringify(R, null, 1)); } catch(_) {} process.exit(1); });
