var R = { steps: {}, errs: [], fatal: null };
(async () => {
  const { chromium } = require('C:/Users/biode/.workbuddy/binaries/node/workspace/node_modules/playwright');
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 980 }, deviceScaleFactor: 2 });
  page.on('pageerror', e => R.errs.push(String(e.message)));
  await page.route(/api\.github\.com|pages\.dev|workers\.dev/, r => r.abort());
  await page.goto('http://localhost:8123/?nosw', { waitUntil: 'load' });
  await page.waitForFunction(() => window.__store && window.__store.collection && window.__store.collection.status !== 'loading', null, { timeout: 20000 });
  await page.waitForTimeout(700);

  R.steps.data = await page.evaluate(() => {
    const c = {};
    window.__store.collection.rows.forEach(r => {
      const no = String(r['编号'] || '');
      if (r['系列'] !== '全图鉴金属徽章' || !/^\d+$/.test(no)) return;
      const n = parseInt(no, 10);
      if (n < 297 || n > 386) return;
      const vp = ((r['封面'] || [])[0] || {}).viewport || {};
      const k = 's' + (vp.s == null ? '?' : vp.s);
      c[k] = (c[k] || 0) + 1;
    });
    return c;
  });

  await page.evaluate(() => {
    const se = window.__store.series.rows.find(x => x['系列名称'] === '全图鉴金属徽章');
    window.__ui.view = 'collection';
    const f = window.__ui.collection;
    f.mode = 'series'; f.classic = true; f.seriesId = se ? se._id : null; f.seriesSub = ''; f.seriesChild = '';
    window.__render();
  });
  await page.waitForTimeout(900);
  R.steps.css = await page.evaluate(() => {
    const pick = n => {
      const p = [...document.querySelectorAll('.poster')].find(x => {
        const m = /(\d{4})/.exec((x.querySelector('.cover .no') || {}).textContent || '');
        return m && parseInt(m[1], 10) === n;
      });
      if (!p) return null;
      const c = p.querySelector('.cover');
      return { no: n, cvs: getComputedStyle(c).getPropertyValue('--cvs').trim().slice(0, 60), s: c.style.getPropertyValue('--cvS') };
    };
    return [pick(296), pick(297), pick(306), pick(320), pick(321), pick(382), pick(386)];
  });
  // 滚到 0296 附近截图对比
  await page.evaluate(() => {
    const p = [...document.querySelectorAll('.poster')].find(x => /(\d{4})/.test((x.querySelector('.cover .no') || {}).textContent || '') && parseInt(/(\d{4})/.exec((x.querySelector('.cover .no') || {}).textContent)[1], 10) === 296);
    if (p) p.scrollIntoView({ block: 'start' });
  });
  await page.waitForTimeout(600);
  await page.screenshot({ path: process.env.TEMP + '/probe-scale-compare.png' });
  require('fs').writeFileSync(process.env.TEMP + '/probe-scale.json', JSON.stringify(R, null, 1));
  await browser.close();
})().catch(e => { R.fatal = String(e && e.message); try { require('fs').writeFileSync(process.env.TEMP + '/probe-scale.json', JSON.stringify(R, null, 1)); } catch(_) {} process.exit(1); });
