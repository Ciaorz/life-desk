/* v191 验收：居中模式十字辅助线 */
var R = { steps: {}, errs: [], fatal: null };
(async () => {
  const { chromium } = require('C:/Users/biode/.workbuddy/binaries/node/workspace/node_modules/playwright');
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1380, height: 900 }, deviceScaleFactor: 2 });
  page.on('pageerror', e => R.errs.push(String(e.message)));
  await page.route(/api\.github\.com|pages\.dev|workers\.dev/, r => r.abort());
  await page.goto('http://localhost:8123/?nosw', { waitUntil: 'load' });
  await page.waitForFunction(() => window.__store && window.__store.series && window.__store.series.status !== 'loading', null, { timeout: 15000 });

  await page.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 300; c.height = 400;
    const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 300, 400); g.addColorStop(0, '#f3efe6'); g.addColorStop(1, '#cfd8dc');
    x.fillStyle = g; x.fillRect(0, 0, 300, 400);
    window.__IMGX = c.toDataURL('image/png');
    window.__store.series.rows.push({ _id: 's10', '系列名称': '十字线测试', '大类': '手办', '状态': '在库',
      '系列封面': [{ imageUrl: window.__IMGX, viewport: { s: 1, x: 0, y: 0, v: 2, fit: 'center' } }] });
    window.__openForm('series', 's10');
  });
  await page.waitForSelector('.imgwrap[data-k="系列封面"] .imgprev', { timeout: 8000 });

  const read = () => page.evaluate(() => {
    const w = document.querySelector('.imgwrap[data-k="系列封面"]');
    const prev = w.querySelector('.imgprev');
    const cross = w.querySelector('.cv-cross');
    const cs = getComputedStyle(cross);
    const v = getComputedStyle(cross, '::before');
    const h = getComputedStyle(cross, '::after');
    const b = cross.querySelector('b') ? getComputedStyle(cross.querySelector('b')) : null;
    const pr = prev.getBoundingClientRect(), cr = cross.getBoundingClientRect();
    return {
      cvCenter: prev.classList.contains('cv-center'),
      display: cs.display,
      coversBox: Math.abs(pr.width - cr.width) < 1 && Math.abs(pr.height - cr.height) < 1,
      vLine: { w: v.width, left: v.left, bg: v.backgroundColor },
      hLine: { h: h.height, top: h.top, bg: h.backgroundColor },
      dot: b ? { w: b.width, h: b.height, radius: b.borderRadius } : null,
      pointerEvents: cs.pointerEvents
    };
  });

  R.steps.center = await read();
  await page.locator('.imgwrap[data-k="系列封面"]').screenshot({ path: process.env.TEMP + '/probe-cross-on.png' });

  // 切到铺满模式 → 应隐藏
  await page.click('[data-img-fit="系列封面"]');
  await page.waitForTimeout(200);
  R.steps.coverMode = await read();

  // 切回居中 → 应恢复
  await page.click('[data-img-fit="系列封面"]');
  await page.waitForTimeout(200);
  R.steps.backToCenter = await read();

  // 拼贴态 → 应隐藏
  await page.click('.imgwrap[data-k="系列封面"] .imgrow [data-cl="edit"]');
  await page.waitForTimeout(200);
  R.steps.collage = await read();
  await page.evaluate(() => { const ed = window.__getEditing(); if (ed && ed.vals['系列封面_items']) { delete ed.vals['系列封面_items']; } });

  require('fs').writeFileSync(process.env.TEMP + '/probe-cross.json', JSON.stringify(R, null, 1));
  await browser.close();
})().catch(e => {
  R.fatal = String(e && e.message);
  try { require('fs').writeFileSync(process.env.TEMP + '/probe-cross.json', JSON.stringify(R, null, 1)); } catch(_) {}
  process.exit(1);
});
