/* v190 验收：拼贴字段的粘贴 = 加一张进拼贴；静态拼贴态点图 = 进编辑选中那张 */
var R = { steps: {}, errs: [], fatal: null };
(async () => {
  const { chromium } = require('C:/Users/biode/.workbuddy/binaries/node/workspace/node_modules/playwright');
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1380, height: 900 } });
  page.on('pageerror', e => R.errs.push(String(e.message)));
  await page.route(/api\.github\.com|pages\.dev|workers\.dev/, r => r.abort());
  await page.goto('http://localhost:8123/?nosw', { waitUntil: 'load' });
  await page.waitForFunction(() => window.__store && window.__store.series && window.__store.series.status !== 'loading', null, { timeout: 15000 });

  // 注入一条拼贴系列（两张图，第二张在右上）
  await page.evaluate(() => {
    function mk(color) { const c = document.createElement('canvas'); c.width = 60; c.height = 80; const x = c.getContext('2d'); x.fillStyle = color; x.fillRect(0,0,60,80); return c.toDataURL('image/png'); }
    window.__IMG1 = mk('#c0392b'); window.__IMG2 = mk('#2980b9'); window.__IMG3 = mk('#27ae60');
    window.__store.series.rows.push({ _id: 's9', '系列名称': '粘贴测试系列', '大类': '手办', '状态': '在库',
      '系列封面': [
        { imageUrl: window.__IMG1, layout: { x: 0, y: 0, w: 55 } },
        { imageUrl: window.__IMG2, layout: { x: 55, y: 0, w: 45 } }
      ] });
    window.__openForm('series', 's9');
  });
  await page.waitForSelector('.imgwrap[data-k="系列封面"]', { timeout: 8000 });

  // A) 静态拼贴态：点第二张图 → 应进入编辑并选中它（data-cli=1）
  const box2 = await page.locator('.cl-layer .cv-cl-img').nth(1).boundingBox();
  await page.mouse.click(box2.x + Math.min(30, box2.width/2), box2.y + Math.min(30, box2.height/2));
  await page.waitForTimeout(150);
  R.steps.staticClick = await page.evaluate(() => {
    const w = document.querySelector('.imgwrap[data-k="系列封面"]');
    const on = w.querySelector('.cl-it.on');
    return {
      editMode: w.classList.contains('cl-edit'),
      itemCount: w.querySelectorAll('.cl-it').length,
      selectedIdx: on ? parseInt(on.getAttribute('data-cli'), 10) : -1
    };
  });

  // B) 拼贴编辑态：Ctrl+V 粘贴第三张 → 条目 +1、自动选中新块、头图不变
  await page.evaluate(() => {
    const w = document.querySelector('.imgwrap[data-k="系列封面"]');
    const prev = w.querySelector('.imgprev');
    fetch(window.__IMG3).then(r => r.blob()).then(blob => {
      const dt = new DataTransfer();
      dt.items.add(new File([blob], 'paste3.png', { type: 'image/png' }));
      prev.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true }));
    });
  });
  await page.waitForFunction(() => {
    const w = document.querySelector('.imgwrap[data-k="系列封面"]');
    return w && w.querySelectorAll('.cl-layer .cl-it').length >= 3;
  }, null, { timeout: 8000 });
  await page.waitForTimeout(200);
  R.steps.pasteAdd = await page.evaluate(() => {
    const ed = window.__getEditing();
    const w = document.querySelector('.imgwrap[data-k="系列封面"]');
    const on = w.querySelector('.cl-it.on');
    return {
      items: (ed.vals['系列封面_items'] || []).length,
      item3Layout: ed.vals['系列封面_items'][2] ? ed.vals['系列封面_items'][2].layout : null,
      selectedIdx: on ? parseInt(on.getAttribute('data-cli'), 10) : -1,
      headUnchanged: ed.vals['系列封面'] === window.__IMG1,
      note: (w.querySelector('[data-img-note="系列封面"]') || {}).textContent || ''
    };
  });

  // C) 粘贴进来的块能直接拖动（真鼠标）
  await page.evaluate(() => { const el = document.querySelector('.imgwrap[data-k="系列封面"]'); if (el) el.scrollIntoView({ block: 'center' }); });
  await page.waitForTimeout(150);
  const box3b = await page.locator('.cl-layer .cl-it[data-cli="2"]').boundingBox();
  await page.mouse.move(box3b.x + box3b.width/2, box3b.y + box3b.height/2);
  await page.mouse.down();
  await page.mouse.move(box3b.x + box3b.width/2 + 40, box3b.y + box3b.height/2 + 25, { steps: 6 });
  await page.mouse.up();
  R.steps.pasteDrag = await page.evaluate(() => window.__getEditing().vals['系列封面_items'][2].layout);

  await page.screenshot({ path: process.env.TEMP + '/probe-paste-mid.png' });
  // D) 保存落库：三张都在、头图还是第一张
  await page.click('[data-cl-bar="系列封面"] [data-cl="done"]');
  await page.click('#saveBtn');
  await page.waitForTimeout(500);
  R.steps.saved = await page.evaluate(() => {
    const r = window.__store.series.rows.filter(x => x._id === 's9')[0];
    const v = r['系列封面'];
    return { n: Array.isArray(v) ? v.length : 0, head: v && v[0] && v[0].imageUrl === window.__IMG1, third: v && v[2] && v[2].layout };
  });

  await page.screenshot({ path: require('os').tmpdir() + '/probe-paste-edit.png' });
  require('fs').writeFileSync(process.env.TEMP + '/probe-paste.json', JSON.stringify(R, null, 1));
  await browser.close();
})().catch(e => {
  R.fatal = String(e && e.message);
  try { require('fs').writeFileSync(process.env.TEMP + '/probe-paste.json', JSON.stringify(R, null, 1)); } catch(_) {}
  process.exit(1);
});
