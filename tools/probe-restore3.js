var R = { steps: {}, errs: [], fatal: null };
(async () => {
  const { chromium } = require('C:/Users/biode/.workbuddy/binaries/node/workspace/node_modules/playwright');
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 950 }, deviceScaleFactor: 2 });
  page.on('pageerror', e => R.errs.push(String(e.message)));
  await page.route(/api\.github\.com|pages\.dev|workers\.dev/, r => r.abort());
  await page.goto('http://127.0.0.1:8123/?nosw', { waitUntil: 'load' });
  await page.waitForFunction(() => window.__store && window.__store.collection && window.__store.collection.status !== 'loading', null, { timeout: 20000 });
  await page.waitForTimeout(800);

  R.steps.data = await page.evaluate(() => {
    const ser = window.__store.collection.rows.filter(r => r['系列'] === '精灵球扣毛绒挂件');
    const xp = window.__store.collection.rows.filter(r => r['系列'] === '掌心Fit系列' && ['0055','0056'].indexOf(String(r['编号'])) >= 0);
    return {
      seriesRows: ser.length,
      seriesNos: ser.map(r => r['编号'] + ' ' + r['名称']),
      xpNos: xp.map(r => r['编号'] + ' ' + r['名称']),
      coversOk: ser.concat(xp).every(r => (r['封面'] || [])[0] && (r['封面'])[0].imageUrl)
    };
  });

  const shot = async (paint, file) => {
    await page.evaluate(paint);
    await page.waitForTimeout(800);
    await page.evaluate(() => { const p = [...document.querySelectorAll('.poster')][0]; if (p) p.scrollIntoView({ block: 'start' }); });
    await page.waitForTimeout(400);
    await page.screenshot({ path: process.env.TEMP + '/' + file });
  };
  await shot(() => {
    const se = window.__store.series.rows.find(x => x['系列名称'] === '精灵球扣毛绒挂件');
    window.__ui.view = 'collection';
    const f = window.__ui.collection;
    f.mode = 'series'; f.classic = true; f.seriesId = se ? se._id : null; f.seriesSub = ''; f.seriesChild = '';
    window.__render();
  }, 'restore3-series.png');
  R.steps.seriesDetail = await page.evaluate(() => {
    const ps = [...document.querySelectorAll('.poster')];
    return { posters: ps.length, names: ps.map(p => ((p.querySelector('h4') || {}).textContent || '').trim()).filter(Boolean).slice(0, 12),
             withImg: ps.filter(p => !p.querySelector('.cover b')).length };
  });
  await shot(() => {
    window.__ui.view = 'collection';
    const f = window.__ui.collection;
    f.mode = 'cat'; f.cat = '毛绒'; f.sub = '小号'; f.classic = true; f.numOrder = '';
    window.__render();
  }, 'restore3-xp.png');
  require('fs').writeFileSync(process.env.TEMP + '/probe-restore3.json', JSON.stringify(R, null, 1));
  await browser.close();
})().catch(e => { R.fatal = String(e && e.message); try { require('fs').writeFileSync(process.env.TEMP + '/probe-restore3.json', JSON.stringify(R, null, 1)); } catch(_) {} process.exit(1); });
