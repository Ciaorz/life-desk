var R = { steps: {}, errs: [], fatal: null };
(async () => {
  const { chromium } = require('C:/Users/biode/.workbuddy/binaries/node/workspace/node_modules/playwright');
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 950 }, deviceScaleFactor: 2 });
  page.on('pageerror', e => R.errs.push(String(e.message).slice(0, 150)));
  await page.route(/api\.github\.com|pages\.dev|workers\.dev/, r => r.abort());
  await page.goto('http://127.0.0.1:8123/?nosw', { waitUntil: 'load' });
  await page.waitForFunction(() => window.__store && window.__store.collection && (window.__store.collection.rows || []).length > 0, null, { timeout: 30000 });
  await page.waitForTimeout(1200);

  // 1) store 里 30周年冰箱贴 的分布
  R.steps.store = await page.evaluate(() => {
    const rows = window.__store.collection.rows.filter(r => String(r['系列']) === '30周年冰箱贴');
    const resv = rows.filter(r => (r['状态'] || []).indexOf('已预订') >= 0);
    return {
      total: rows.length,
      byVer: rows.reduce((a, r) => { const v = r['版本'] || '?'; a[v] = (a[v] || 0) + 1; return a; }, {}),
      reserved: resv.length,
      resvNames: resv.map(r => r['编号'] + ' ' + r['名称'] + ' [' + (r['状态'] || []).join('+') + '] ' + (r['小类'] || ''))
    };
  });

  // 2) 打开系列详情
  await page.evaluate(() => {
    const se = window.__store.series.rows.find(x => x['系列名称'] === '30周年冰箱贴');
    window.__ui.view = 'collection';
    const f = window.__ui.collection;
    f.mode = 'series'; f.classic = true; f.seriesId = se ? se._id : null; f.seriesSub = ''; f.seriesChild = ''; f.seriesStatus = '全部'; f.exclReserved = '';
    window.__render();
  });
  await page.waitForTimeout(1000);

  const read = () => page.evaluate(() => {
    const segs = [...document.querySelectorAll('.seg.seriesfilt button')].map(b => ({ t: b.textContent.trim(), on: b.classList.contains('on'), cls: b.className }));
    const cards = document.querySelectorAll('.poster');
    return {
      segs: segs,
      cards: cards.length,
      hasReservedCard: [...cards].some(p => /润水鸭/.test(p.innerText || '')),
      hdr: ((document.querySelector('.grp h4') || {}).textContent || '').trim().slice(0, 40)
    };
  });

  R.steps.before = await read();
  // 3) 点「排除已预订」
  await page.evaluate(() => {
    const b = [...document.querySelectorAll('.seg.seriesfilt button')].find(x => /排除已预订/.test(x.textContent));
    if (b) b.click();
  });
  await page.waitForTimeout(800);
  R.steps.afterExcl = await read();
  await page.screenshot({ path: process.env.TEMP + '/exclresv-after.png' });

  // 4) 切到「想收」再排除（看是否只剩未预订的想收）
  await page.evaluate(() => {
    const b = [...document.querySelectorAll('.seg.seriesfilt button')].find(x => x.textContent.trim().indexOf('想收') === 0);
    if (b) b.click();
  });
  await page.waitForTimeout(700);
  R.steps.wishExcl = await read();
  await page.screenshot({ path: process.env.TEMP + '/exclresv-wish.png' });

  // 5) 再点一次取消排除 → 恢复
  await page.evaluate(() => {
    const b = [...document.querySelectorAll('.seg.seriesfilt button')].find(x => /排除已预订/.test(x.textContent));
    if (b) b.click();
  });
  await page.waitForTimeout(700);
  R.steps.wishRestored = await read();

  require('fs').writeFileSync(process.env.TEMP + '/probe-exclresv.json', JSON.stringify(R, null, 1));
  await browser.close();
})().catch(e => { R.fatal = String(e && e.message); try { require('fs').writeFileSync(process.env.TEMP + '/probe-exclresv.json', JSON.stringify(R, null, 1)); } catch(_) {} process.exit(1); });
