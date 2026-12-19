var R = { steps: {}, errs: [], fatal: null };
(async () => {
  const { chromium } = require('C:/Users/biode/.workbuddy/binaries/node/workspace/node_modules/playwright');
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  page.on('pageerror', e => R.errs.push(String(e.message)));
  await page.route(/api\.github\.com|pages\.dev|workers\.dev/, r => r.abort());
  await page.goto('http://127.0.0.1:8123/?nosw', { waitUntil: 'load' });
  await page.waitForFunction(() => window.__store && window.__store.collection && window.__store.collection.status !== 'loading', null, { timeout: 20000 });
  await page.waitForTimeout(900);
  R.steps.store = await page.evaluate(() => {
    const se = (window.__store.series.rows || []).filter(r => r['系列名称'] === '精灵球扣毛绒挂件');
    const it = (window.__store.collection.rows || []).filter(r => r['名称'] === '呆呆兽' && r['系列'] === '精灵球扣毛绒挂件');
    return {
      seriesCount: se.length,
      seriesCover: se[0] ? (se[0]['系列封面'] || [{}])[0].imageUrl : null,
      itemCount: it.length,
      item: it[0] ? { no: it[0]['编号'], status: it[0]['状态'], price: it[0]['购入价格'], ch: it[0]['购入渠道'], date: it[0]['购入日期'], cover: (it[0]['封面'] || [{}])[0].imageUrl } : null
    };
  });
  // 挂件墙
  await page.evaluate(() => {
    window.__ui.view = 'collection';
    const f = window.__ui.collection;
    f.mode = 'cat'; f.cat = '毛绒'; f.sub = '挂件'; f.classic = true; f.numOrder = 'asc';
    window.__render();
  });
  await page.waitForTimeout(700);
  R.steps.wall = await page.evaluate(() => {
    const ps = [...document.querySelectorAll('.poster')];
    const p = ps.find(x => /呆呆兽/.test(x.innerText || ''));
    return {
      cards: ps.length,
      found: !!p,
      hasImg: p ? !p.querySelector('.cover b') : null,
      no: p ? ((p.querySelector('.cover .no') || {}).textContent || '') : null,
      seriesTxt: p ? (p.innerText || '').replace(/\s+/g, ' ').slice(0, 60) : null
    };
  });
  // 系列墙
  await page.evaluate(() => {
    const f = window.__ui.collection;
    f.mode = 'series'; f.seriesId = null; f.seriesSub = ''; f.seriesChild = '';
    window.__render();
  });
  await page.waitForTimeout(700);
  R.steps.seriesWall = await page.evaluate(() => {
    const cards = [...document.querySelectorAll('.ipseries-card')];
    const c = cards.find(x => /精灵球扣毛绒挂件/.test(x.innerText || ''));
    return c ? { found: true, ph: (c.querySelector('.ph') || {}).className, bg: !!(c.querySelector('.ph') || {}).className } : { found: false, names: cards.map(x => (x.querySelector('strong') || {}).textContent).slice(0, 12) };
  });
  await page.evaluate(() => {
    const f = window.__ui.collection;
    f.mode = 'cat'; f.cat = '毛绒'; f.sub = '挂件';
    window.__render();
  });
  await page.waitForTimeout(600);
  await page.evaluate(() => {
    const p = [...document.querySelectorAll('.poster')].find(x => /呆呆兽/.test(x.innerText || ''));
    if (p) p.scrollIntoView({ block: 'center' });
  });
  await page.waitForTimeout(400);
  await page.screenshot({ path: process.env.TEMP + '/probe-restore.png' });
  require('fs').writeFileSync(process.env.TEMP + '/probe-restore.json', JSON.stringify(R, null, 1));
  await browser.close();
})().catch(e => { R.fatal = String(e && e.message); try { require('fs').writeFileSync(process.env.TEMP + '/probe-restore.json', JSON.stringify(R, null, 1)); } catch(_) {} process.exit(1); });
