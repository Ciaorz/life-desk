/* 验收：线上（GitHub Pages）代码能否渲染拼贴系列封面 */
var R = { steps: {}, errs: [], fatal: null };
(async () => {
  const { chromium } = require('C:/Users/biode/.workbuddy/binaries/node/workspace/node_modules/playwright');
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1380, height: 900 }, deviceScaleFactor: 2 });
  page.on('pageerror', e => R.errs.push(String(e.message)));
  await page.route(/life-desk-api\.pages\.dev/, r => r.abort());   // 不依赖云端令牌，走静态快照即可
  await page.goto('https://ciaorz.github.io/life-desk/?nosw', { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => window.__store && window.__store.series, null, { timeout: 45000 });
  await page.waitForTimeout(1200);

  R.steps.ver = await page.evaluate(() => ({
    hasCollageFn: typeof coverCollageHTML === 'function',
    swVer: (navigator.serviceWorker && navigator.serviceWorker.controller) ? 'controlled' : 'no-sw'
  }));

  await page.evaluate(() => {
    function mk(color) { const c = document.createElement('canvas'); c.width = 60; c.height = 80; const x = c.getContext('2d'); x.fillStyle = color; x.fillRect(0,0,60,80); return c.toDataURL('image/png'); }
    const a = mk('#c0392b'), b = mk('#2980b9'), c = mk('#27ae60');
    window.__store.series.rows.push({ _id: 'live1', '系列名称': '线上拼贴自检', '大类': '毛绒', '状态': '在库',
      '系列封面': [
        { imageUrl: a, layout: { x: 0, y: 0, w: 50 } },
        { imageUrl: b, layout: { x: 50, y: 0, w: 50 } },
        { imageUrl: c, layout: { x: 0, y: 50, w: 50 } }
      ] });
    window.__ui.view = 'collection';
    const f = window.__ui.collection;
    f.mode = 'series'; f.classic = true; f.seriesId = null;
    window.__render();
  });
  await page.waitForTimeout(500);

  R.steps.card = await page.evaluate(() => {
    const cards = [...document.querySelectorAll('.ipseries-card')];
    const c = cards.find(x => (x.innerText || '').indexOf('线上拼贴自检') > -1);
    if (!c) return null;
    const ph = c.querySelector('.ph');
    return {
      imgs: ph.querySelectorAll('.cv-cl-img').length,
      styleBg: ph.getAttribute('style') || '',
      hasCvi: /--cvi/.test(ph.getAttribute('style') || '')
    };
  });
  await page.screenshot({ path: process.env.TEMP + '/probe-live-collage.png' });
  require('fs').writeFileSync(process.env.TEMP + '/probe-live-collage.json', JSON.stringify(R, null, 1));
  await browser.close();
})().catch(e => {
  R.fatal = String(e && e.message);
  try { require('fs').writeFileSync(process.env.TEMP + '/probe-live-collage.json', JSON.stringify(R, null, 1)); } catch(_) {}
  process.exit(1);
});
