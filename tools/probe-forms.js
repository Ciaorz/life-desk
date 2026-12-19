var R = { steps: {}, errs: [], fatal: null };
(async () => {
  const { chromium } = require('C:/Users/biode/.workbuddy/binaries/node/workspace/node_modules/playwright');
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  page.on('pageerror', e => R.errs.push(String(e.message)));
  await page.route(/api\.github\.com|pages\.dev|workers\.dev/, r => r.abort());
  await page.goto('http://127.0.0.1:8123/?nosw', { waitUntil: 'load' });
  await page.waitForFunction(() => window.__store && window.__store.collection && window.__store.collection.status !== 'loading', null, { timeout: 20000 });
  await page.waitForTimeout(700);
  R.steps.data = await page.evaluate(() => {
    const rs = window.__store.collection.rows.filter(r => r['系列'] === '全图鉴金属徽章' && String(r['编号']) === '0351');
    return { count: rs.length, rows: rs.map(r => ({ name: r['名称'], form: r.formCode, status: r['状态'], cover: (r['封面'] || []).length, attr: r['属性'] })) };
  });
  await page.evaluate(() => {
    const se = window.__store.series.rows.find(x => x['系列名称'] === '全图鉴金属徽章');
    window.__ui.view = 'collection';
    const f = window.__ui.collection;
    f.mode = 'series'; f.classic = true; f.seriesId = se ? se._id : null; f.seriesSub = ''; f.seriesChild = '';
    window.__render();
  });
  await page.waitForTimeout(900);
  R.steps.cards = await page.evaluate(() => {
    const out = [];
    document.querySelectorAll('.poster').forEach(p => {
      const no = (p.querySelector('.cover .no') || {}).textContent || '';
      if (no.indexOf('0351') < 0) return;
      out.push({
        no: no.trim(),
        name: (p.querySelector('h4, .nm, strong') || {}).textContent || '',
        ph: (p.querySelector('.cover b') || {}).textContent || '',
        hasImg: !p.querySelector('.cover b')
      });
    });
    return out;
  });
  await page.evaluate(() => {
    const p = [...document.querySelectorAll('.poster')].find(x => ((x.querySelector('.cover .no') || {}).textContent || '').indexOf('0351') > -1);
    if (p) p.scrollIntoView({ block: 'center' });
  });
  await page.waitForTimeout(500);
  await page.screenshot({ path: process.env.TEMP + '/probe-forms.png' });
  require('fs').writeFileSync(process.env.TEMP + '/probe-forms.json', JSON.stringify(R, null, 1));
  await browser.close();
})().catch(e => { R.fatal = String(e && e.message); try { require('fs').writeFileSync(process.env.TEMP + '/probe-forms.json', JSON.stringify(R, null, 1)); } catch(_) {} process.exit(1); });
