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

  // 1) 卡片侧
  await page.evaluate(() => {
    window.__ui.view = 'collection';
    const f = window.__ui.collection; f.mode = 'series'; f.classic = true; f.seriesId = null;
    window.__render();
  });
  await page.waitForTimeout(800);
  R.steps.cardSeries = await page.evaluate(() => {
    const ph = el => { const p = el && el.querySelector('.ph'); if (!p) return null; const r = p.getBoundingClientRect(); return +(r.height / r.width).toFixed(4); };
    const cards = [...document.querySelectorAll('.ipgrid .ipcard')];
    return { total: cards.length, series: ph(cards[0]), add: ph(cards.find(c => c.classList.contains('add'))) };
  });

  // 2) 系列编辑页
  await page.evaluate(() => {
    const se = window.__store.series.rows.find(x => x['系列名称'] === '精灵球扣毛绒挂件') || window.__store.series.rows[0];
    window.__openForm('series', se._id);
  });
  await page.waitForSelector('.imgwrap[data-k="系列封面"] .imgprev', { timeout: 8000 });
  await page.waitForTimeout(350);
  const readForm = async (key) => page.evaluate((k) => {
    const w = document.querySelector('.imgwrap[data-k="' + k + '"]');
    const p = w.querySelector('.imgprev');
    const r = p.getBoundingClientRect();
    const hint = w.querySelector('.imgvp-hint');
    const fitLabel = w.querySelector('.imgvp-fit b');
    return {
      ratio: +(r.height / r.width).toFixed(4),
      w: Math.round(r.width), h: Math.round(r.height),
      after: getComputedStyle(p, '::after').display,
      hint: hint ? hint.textContent.trim() : null,
      fitLabel: fitLabel ? fitLabel.textContent.trim() : null,
      hasWhiteBarWord: hint ? /白条/.test(hint.textContent) : null
    };
  }, key);

  R.steps.seriesForm = await readForm('系列封面');
  // 切换居中/铺满，确认运行时文案也变
  R.steps.seriesToggle = await page.evaluate(() => {
    const cb = document.querySelector('.imgwrap[data-k="系列封面"] [data-img-fit]');
    const before = document.querySelector('.imgwrap[data-k="系列封面"] .imgvp-hint').textContent;
    cb.checked = !cb.checked;
    cb.dispatchEvent(new Event('change', { bubbles: true }));
    const after = document.querySelector('.imgwrap[data-k="系列封面"] .imgvp-hint').textContent;
    cb.checked = !cb.checked;
    cb.dispatchEvent(new Event('change', { bubbles: true }));
    const back = document.querySelector('.imgwrap[data-k="系列封面"] .imgvp-hint').textContent;
    return { before: before.trim(), after: after.trim(), back: back.trim() };
  });
  await page.locator('.imgwrap[data-k="系列封面"]').screenshot({ path: process.env.TEMP + '/ratio2-series.png' });

  // 3) 藏品编辑页（强制非居中，验白条虚线仍在 + 文案含白条）
  R.steps.itemForm = await page.evaluate(() => {
    const it = window.__store.collection.rows.find(r => r['系列'] === '精灵球扣毛绒挂件') || window.__store.collection.rows[0];
    const cv = it['封面'];
    if (Array.isArray(cv) && cv[0] && cv[0].viewport) delete cv[0].viewport.fit;   /* 只在内存里改 */
    window.__openForm('collection', it._id);
    return { name: it['名称'] };
  });
  await page.waitForSelector('.imgwrap[data-k="封面"] .imgprev', { timeout: 8000 });
  await page.waitForTimeout(350);
  R.steps.itemForm = await readForm('封面');
  await page.locator('.imgwrap[data-k="封面"]').screenshot({ path: process.env.TEMP + '/ratio2-item.png' });

  // 4) IP 编辑页
  await page.evaluate(() => { window.__openForm('ip', window.__store.ip.rows[0]._id); });
  await page.waitForSelector('.imgwrap[data-k="IP图像"] .imgprev', { timeout: 8000 });
  await page.waitForTimeout(350);
  R.steps.ipForm = await readForm('IP图像');
  await page.locator('.imgwrap[data-k="IP图像"]').screenshot({ path: process.env.TEMP + '/ratio2-ip.png' });

  require('fs').writeFileSync(process.env.TEMP + '/probe-ratio2.json', JSON.stringify(R, null, 1));
  await browser.close();
})().catch(e => { R.fatal = String(e && e.message); try { require('fs').writeFileSync(process.env.TEMP + '/probe-ratio2.json', JSON.stringify(R, null, 1)); } catch(_) {} process.exit(1); });
