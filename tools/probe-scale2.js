var R = { steps: {}, errs: [], fatal: null };
(async () => {
  const { chromium } = require('C:/Users/biode/.workbuddy/binaries/node/workspace/node_modules/playwright');
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  page.on('pageerror', e => R.errs.push(String(e.message)));
  await page.route(/api\.github\.com|pages\.dev|workers\.dev/, r => r.abort());
  await page.goto('http://localhost:8123/?nosw', { waitUntil: 'load' });
  await page.waitForFunction(() => window.__store && window.__store.collection && window.__store.collection.status !== 'loading', null, { timeout: 20000 });
  await page.waitForTimeout(700);
  R.steps.dist = await page.evaluate(() => {
    const buckets = {};
    window.__store.collection.rows.forEach(r => {
      const no = String(r['编号'] || '');
      if (r['系列'] !== '全图鉴金属徽章' || !/^\d+$/.test(no)) return;
      const n = parseInt(no, 10); if (n < 252 || n > 386) return;
      const vp = ((r['封面'] || [])[0] || {}).viewport || {};
      const k = String(vp.s);
      if (!buckets[k]) buckets[k] = [];
      buckets[k].push(n);
    });
    return Object.keys(buckets).map(k => ({ s: k, count: buckets[k].length, min: Math.min.apply(null, buckets[k]), max: Math.max.apply(null, buckets[k]) }));
  });
  await page.evaluate(() => {
    const se = window.__store.series.rows.find(x => x['系列名称'] === '全图鉴金属徽章');
    window.__ui.view = 'collection';
    const f = window.__ui.collection;
    f.mode = 'series'; f.classic = true; f.seriesId = se ? se._id : null; f.seriesSub = ''; f.seriesChild = '';
    window.__render();
  });
  await page.waitForTimeout(900);
  const shoot = async (no, file) => {
    await page.evaluate((n) => {
      const p = [...document.querySelectorAll('.poster')].find(x => {
        const m = /(\d{4})/.exec((x.querySelector('.cover .no') || {}).textContent || '');
        return m && parseInt(m[1], 10) === n;
      });
      if (p) p.scrollIntoView({ block: 'start' });
    }, no);
    await page.waitForTimeout(500);
    await page.screenshot({ path: process.env.TEMP + '/' + file });
  };
  await shoot(252, 'scale-252.png');
  await shoot(313, 'scale-313.png');
  R.steps.css = await page.evaluate(() => {
    const pick = n => {
      const p = [...document.querySelectorAll('.poster')].find(x => {
        const m = /(\d{4})/.exec((x.querySelector('.cover .no') || {}).textContent || '');
        return m && parseInt(m[1], 10) === n;
      });
      if (!p) return null;
      const c = p.querySelector('.cover');
      return { no: n, s: c.style.getPropertyValue('--cvS') };
    };
    return [pick(252), pick(296), pick(297), pick(319), pick(320), pick(322)];
  });
  require('fs').writeFileSync(process.env.TEMP + '/probe-scale2.json', JSON.stringify(R, null, 1));
  await browser.close();
})().catch(e => { R.fatal = String(e && e.message); try { require('fs').writeFileSync(process.env.TEMP + '/probe-scale2.json', JSON.stringify(R, null, 1)); } catch(_) {} process.exit(1); });
