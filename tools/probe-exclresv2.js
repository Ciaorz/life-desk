/* v202 验收：系列详情「已预订」查看视图 + 与「排除已预订」的互斥 */
var R = { steps: {}, errs: [], fatal: null };
(async () => {
  const { chromium } = require('C:/Users/biode/.workbuddy/binaries/node/workspace/node_modules/playwright');
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 950 }, deviceScaleFactor: 2 });
  page.on('pageerror', e => R.errs.push(String(e.message).slice(0, 150)));
  await page.route(/api\.github\.com|pages\.dev|workers\.dev/, r => r.abort());
  await page.goto('http://127.0.0.1:8123/?nosw', { waitUntil: 'load' });
  await page.waitForFunction(() => window.__store && window.__store.collection && (window.__store.collection.rows || []).length > 0, null, { timeout: 30000 });
  await page.waitForTimeout(1000);

  await page.evaluate(() => {
    const se = window.__store.series.rows.find(x => x['系列名称'] === '30周年冰箱贴');
    window.__ui.view = 'collection';
    const f = window.__ui.collection;
    f.mode = 'series'; f.classic = true; f.seriesId = se ? se._id : null; f.seriesSub = ''; f.seriesChild = ''; f.seriesStatus = '全部'; f.exclReserved = '';
    window.__render();
  });
  await page.waitForTimeout(900);

  const read = () => page.evaluate(() => {
    const segs = [...document.querySelectorAll('.seg.seriesfilt button')].map(b => ({ t: b.textContent.trim(), on: b.classList.contains('on') }));
    const cards = [...document.querySelectorAll('.poster')];
    return {
      segs: segs,
      cards: cards.length,
      names: cards.slice(0, 5).map(p => (p.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 40)),
      hdr: ((document.querySelector('.grp h4') || {}).textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40),
      st: { seriesStatus: window.__ui.collection.seriesStatus, exclReserved: window.__ui.collection.exclReserved }
    };
  });

  R.steps.initial = await read();

  // 点「已预订」
  await page.evaluate(() => {
    const b = [...document.querySelectorAll('.seg.seriesfilt button')].find(x => x.textContent.trim().indexOf('已预订') === 0 && x.getAttribute('data-act') === 'seriesfilt');
    if (b) b.click();
  });
  await page.waitForTimeout(700);
  R.steps.reservedView = await read();
  await page.screenshot({ path: process.env.TEMP + '/exclresv2-reserved.png' });

  // 在「已预订」视图里点「排除已预订」→ 应自动回到「全部」并排除
  await page.evaluate(() => {
    const b = [...document.querySelectorAll('.seg.seriesfilt button')].find(x => /排除已预订/.test(x.textContent));
    if (b) b.click();
  });
  await page.waitForTimeout(700);
  R.steps.exclFromReserved = await read();

  // 再点「已预订」→ 排除应被关掉、只剩已预订
  await page.evaluate(() => {
    const b = [...document.querySelectorAll('.seg.seriesfilt button')].find(x => x.textContent.trim().indexOf('已预订') === 0 && x.getAttribute('data-act') === 'seriesfilt');
    if (b) b.click();
  });
  await page.waitForTimeout(700);
  R.steps.reservedAgain = await read();

  // 切到「贴纸」版：应没有「已预订」按钮（0 条已预订），视图回到全部
  await page.evaluate(() => {
    const b = [...document.querySelectorAll('.seg.seriesver button')].find(x => /贴纸/.test(x.textContent));
    if (b) b.click();
  });
  await page.waitForTimeout(900);
  R.steps.stickerVer = await read();

  require('fs').writeFileSync(process.env.TEMP + '/probe-exclresv2.json', JSON.stringify(R, null, 1));
  await browser.close();
})().catch(e => { R.fatal = String(e && e.message); try { require('fs').writeFileSync(process.env.TEMP + '/probe-exclresv2.json', JSON.stringify(R, null, 1)); } catch(_) {} process.exit(1); });
