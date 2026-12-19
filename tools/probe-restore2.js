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
  R.steps.setup = await page.evaluate(() => {
    const se = window.__store.series.rows.find(x => x['系列名称'] === '精灵球扣毛绒挂件');
    window.__ui.view = 'collection';
    const f = window.__ui.collection;
    f.mode = 'series'; f.classic = true; f.seriesId = se ? se._id : null; f.seriesSub = ''; f.seriesChild = '';
    window.__render();
    return { id: se ? se._id : null };
  });
  await page.waitForTimeout(900);
  R.steps.detail = await page.evaluate(() => {
    const ps = [...document.querySelectorAll('.poster')];
    const p = ps.find(x => /呆呆兽/.test(x.innerText || ''));
    const hero = document.querySelector('.iphero .ph');
    return {
      posters: ps.length,
      found: !!p,
      hasImg: p ? !p.querySelector('.cover b') : null,
      no: p ? ((p.querySelector('.cover .no') || {}).textContent || '').trim() : null,
      price: p ? (/¥\s*\d+/.exec(p.innerText || '') || [''])[0] : null,
      heroCover: hero ? /url|--cvi/.test(hero.getAttribute('style') || '') : null,
      heroHtml: hero ? hero.getAttribute('style').slice(0, 90) : null
    };
  });
  await page.screenshot({ path: process.env.TEMP + '/probe-restore2.png' });
  require('fs').writeFileSync(process.env.TEMP + '/probe-restore2.json', JSON.stringify(R, null, 1));
  await browser.close();
})().catch(e => { R.fatal = String(e && e.message); try { require('fs').writeFileSync(process.env.TEMP + '/probe-restore2.json', JSON.stringify(R, null, 1)); } catch(_) {} process.exit(1); });
