var R = { steps: {}, errs: [], fatal: null };
(async () => {
  const { chromium } = require('C:/Users/biode/.workbuddy/binaries/node/workspace/node_modules/playwright');
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 980 }, deviceScaleFactor: 2 });
  page.on('pageerror', e => R.errs.push(String(e.message)));
  await page.route(/api\.github\.com|pages\.dev|workers\.dev/, r => r.abort());
  await page.goto('http://127.0.0.1:8123/?nosw', { waitUntil: 'load' });
  await page.waitForFunction(() => window.__store && window.__store.collection && window.__store.collection.status !== 'loading', null, { timeout: 20000 });
  await page.waitForTimeout(700);

  // A) 卡片侧比例：系列卡 / 新增卡 / IP 卡 / 藏品卡露图区
  await page.evaluate(() => {
    window.__ui.view = 'collection';
    const f = window.__ui.collection; f.mode = 'series'; f.classic = true; f.seriesId = null;
    window.__render();
  });
  await page.waitForTimeout(800);
  R.steps.seriesCard = await page.evaluate(() => {
    const ph = el => { const p = el && el.querySelector('.ph'); if (!p) return null; const r = p.getBoundingClientRect(); return +(r.height / r.width).toFixed(4); };
    const cards = [...document.querySelectorAll('.ipgrid .ipcard')];
    return { total: cards.length, series: ph(cards[0]), add: ph(cards.find(c => c.classList.contains('add'))) };
  });

  // B) 系列编辑页：预览框比例 + 白条虚线是否隐藏
  R.steps.seriesForm = await page.evaluate(() => {
    const se = window.__store.series.rows.find(x => x['系列名称'] === '精灵球扣毛绒挂件') || window.__store.series.rows[0];
    window.__openForm('series', se._id);
    return { name: se['系列名称'] };
  });
  await page.waitForSelector('.imgwrap[data-k="系列封面"] .imgprev', { timeout: 8000 });
  await page.waitForTimeout(300);
  R.steps.seriesFormBox = await page.evaluate(() => {
    const w = document.querySelector('.imgwrap[data-k="系列封面"]');
    const p = w.querySelector('.imgprev');
    const r = p.getBoundingClientRect();
    const after = getComputedStyle(p, '::after');
    return { w: Math.round(r.width), h: Math.round(r.height), hOverW: +(r.height / r.width).toFixed(4),
             afterDisplay: after.display, afterContent: after.content,
             cls: p.className };
  });
  await page.locator('.imgwrap[data-k="系列封面"]').screenshot({ path: process.env.TEMP + '/ratio-series-form.png' });

  // C) 藏品编辑页仍应是 3/4.2 且有白条虚线
  await page.evaluate(() => {
    const it = window.__store.collection.rows.find(r => r['系列'] === '精灵球扣毛绒挂件');
    window.__openForm('collection', it._id);
  });
  await page.waitForSelector('.imgwrap[data-k="封面"] .imgprev', { timeout: 8000 });
  await page.waitForTimeout(300);
  R.steps.itemFormBox = await page.evaluate(() => {
    const p = document.querySelector('.imgwrap[data-k="封面"] .imgprev');
    const r = p.getBoundingClientRect();
    const after = getComputedStyle(p, '::after');
    return { w: Math.round(r.width), h: Math.round(r.height), hOverW: +(r.height / r.width).toFixed(4),
             afterDisplay: after.display };
  });

  // D) IP 编辑页 1:1
  await page.evaluate(() => {
    const ip = window.__store.ip.rows[0];
    window.__openForm('ip', ip._id);
  });
  await page.waitForSelector('.imgwrap[data-k="IP图像"] .imgprev', { timeout: 8000 });
  await page.waitForTimeout(300);
  R.steps.ipFormBox = await page.evaluate(() => {
    const p = document.querySelector('.imgwrap[data-k="IP图像"] .imgprev');
    const r = p.getBoundingClientRect();
    return { w: Math.round(r.width), h: Math.round(r.height), hOverW: +(r.height / r.width).toFixed(4),
             afterDisplay: getComputedStyle(p, '::after').display };
  });
  await page.locator('.imgwrap[data-k="IP图像"]').screenshot({ path: process.env.TEMP + '/ratio-ip-form.png' });

  require('fs').writeFileSync(process.env.TEMP + '/probe-cardratio.json', JSON.stringify(R, null, 1));
  await browser.close();
})().catch(e => { R.fatal = String(e && e.message); try { require('fs').writeFileSync(process.env.TEMP + '/probe-cardratio.json', JSON.stringify(R, null, 1)); } catch(_) {} process.exit(1); });
