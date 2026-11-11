/* v189 系列 / IP 多图拼贴封面 —— 无头端到端验收
 * 链路：注入测试数据 → 系列表单「多图排版」（加图 / 拖动 / 缩放 / 置顶 / 完成）
 *       → 保存 → 系列列表卡 + 系列详情 hero 渲染拼贴 → IP 列表卡 / IP 详情 hero 渲染拼贴
 *       → 重开表单静态拼贴态 → 退回单图 → 再保存。
 * 另测：collection 藏品表单不再有「多图排版」入口；无自有封面的系列仍走三级兜底。
 * 运行：node tools/probe-collage.js（先另起 node serve.js，端口 8123）
 */
const fs = require('fs');
const path = require('path');
const { chromium } = require('C:/Users/biode/.workbuddy/binaries/node/workspace/node_modules/playwright');
const TMP = process.env.TEMP || '/tmp';

var R = { steps: {}, errs: [] };
var browser = null;
(async () => {
  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1380, height: 900 }, deviceScaleFactor: 2 });
  page.on('pageerror', e => R.errs.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') R.errs.push('console: ' + m.text()); });
  // 隔离外网：GitHub API / Cloudflare 一律掐掉
  await page.route(/api\.github\.com|pages\.dev|workers\.dev/, r => r.abort());

  await page.goto('http://localhost:8123/?nosw', { waitUntil: 'load' });
  await page.waitForFunction(() => window.__store && window.__store.series && window.__store.series.status !== 'loading', null, { timeout: 15000 });

  // 注入：拼贴系列 s1（系列封面 = 2 块）、兜底系列 s2（无自有封面）、拼贴 IP i1、普通藏品 c1
  await page.evaluate(() => {
    function mk(color) {
      const c = document.createElement('canvas'); c.width = 60; c.height = 80;
      const x = c.getContext('2d'); x.fillStyle = color; x.fillRect(0, 0, 60, 80);
      return c.toDataURL('image/png');
    }
    window.__IMG1 = mk('#c0392b');
    window.__IMG2 = mk('#2980b9');
    window.__IMG3 = mk('#27ae60');
    window.__store.series.rows.push({
      _id: 's1', '系列名称': '拼贴测试系列', '所属IP': '',
      '系列封面': [
        { imageUrl: window.__IMG1, viewport: { s: 1, x: 0, y: 0, v: 2 }, layout: { x: 0, y: 0, w: 100 } },
        { imageUrl: window.__IMG2, layout: { x: 55, y: 0, w: 40 } }
      ]
    });
    window.__store.series.rows.push({ _id: 's2', '系列名称': '兜底测试系列', '所属IP': '' });
    window.__store.ip.rows.push({
      _id: 'i1', 'IP名称': '拼贴测试IP',
      'IP图像': [
        { imageUrl: window.__IMG1, layout: { x: 0, y: 0, w: 100 } },
        { imageUrl: window.__IMG3, layout: { x: 0, y: 55, w: 40 } }
      ]
    });
    window.__store.collection.rows.push({
      _id: 'c1', '名称': '普通藏品', '大类': '手办', '小类': '测试类', '状态': '在库',
      '封面': [{ imageUrl: window.__IMG1, viewport: { s: 1, x: 0, y: 0, v: 2 } }]
    });
    window.__store.collection.rows.push({ _id: 'c2', '名称': '系列里的一件', '大类': '手办', '小类': '测试类', '状态': '在库', '系列': '兜底测试系列', '封面': [{ imageUrl: window.__IMG2, viewport: { s: 1, x: 0, y: 0, v: 2 } }] });
    window.__render();
  });

  // 0) 藏品表单不再有「多图排版」入口（v189 撤掉 item 拼贴）
  await page.evaluate(() => window.__openForm('collection', 'c1'));
  await page.waitForSelector('.imgwrap[data-k="封面"]', { timeout: 8000 });
  R.steps.itemEntryRemoved = await page.evaluate(() => {
    const w = document.querySelector('.imgwrap[data-k="封面"]');
    return { entryGone: !w.querySelector('[data-cl="edit"]'), layerGone: !w.querySelector('.cl-layer') };
  });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);

  // 打开系列表单（重开 → 静态拼贴态）
  await page.evaluate(() => window.__openForm('series', 's1'));
  await page.waitForSelector('.imgwrap[data-k="系列封面"]', { timeout: 8000 });

  // 1) 重开即静态拼贴态
  R.steps.reopenStatic = await page.evaluate(() => {
    const w = document.querySelector('.imgwrap[data-k="系列封面"]');
    return {
      clOn: w.classList.contains('cl-on'),
      clEdit: w.classList.contains('cl-edit'),
      staticImgs: w.querySelectorAll('.cl-layer .cv-cl-img').length,
      barVisible: w.querySelector('[data-cl-bar]') ? !w.querySelector('[data-cl-bar]').hidden : null
    };
  });

  // 2) 进入编辑排版（拼贴态下 imgrow 整行被 CSS 收起，入口在 cl-bar 里）
  await page.click('[data-cl-bar="系列封面"] [data-cl="edit"]');
  await page.waitForTimeout(200);
  R.steps.enterEdit = await page.evaluate(() => {
    const w = document.querySelector('.imgwrap[data-k="系列封面"]');
    return {
      clOn: w.classList.contains('cl-on'),
      clEdit: w.classList.contains('cl-edit'),
      items: w.querySelectorAll('.cl-layer .cl-it').length,
      zoomBarHidden: getComputedStyle(w.querySelector('.imgvp-bar')).display === 'none',
      valsItems: (window.__getEditing().vals['系列封面_items'] || []).length,
      vpKept: !!(window.__getEditing().vals['系列封面_items'] || [])[0] && !!(window.__getEditing().vals['系列封面_items'])[0].viewport
    };
  });

  // 3) 加一张图（DataTransfer 塞给隐藏 input）
  await page.evaluate(() => {
    function mkFile(dataUrl, name) {
      const b64 = dataUrl.split(',')[1];
      const bin = atob(b64); const arr = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      return new File([arr], name, { type: 'image/png' });
    }
    const dt = new DataTransfer();
    dt.items.add(mkFile(window.__IMG3, 'c.png'));
    const inp = document.querySelector('[data-cl-file="系列封面"]');
    inp.files = dt.files;
    inp.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await page.waitForFunction(() => document.querySelectorAll('.cl-layer .cl-it').length >= 3, null, { timeout: 8000 });
  R.steps.added = await page.evaluate(() => document.querySelectorAll('.cl-layer .cl-it').length);

  // 摆位防重叠（默认布局会互相盖住，鼠标会点到上层）
  await page.evaluate(() => {
    const its = window.__getEditing().vals['系列封面_items'];
    its[1].layout = { x: 55, y: 0, w: 40 };
    its[2].layout = { x: 0, y: 55, w: 40 };
    document.querySelectorAll('.cl-layer .cl-it').forEach(el => {
      const i = +el.getAttribute('data-cli'); const l = its[i].layout;
      el.style.left = l.x + '%'; el.style.top = l.y + '%'; el.style.width = l.w + '%';
    });
  });

  // 4) 拖动第 2 块（真鼠标；先滚进视口 —— 表单滚动后坐标可能在视口外）
  const it1 = page.locator('.cl-layer .cl-it[data-cli="1"]');
  await it1.scrollIntoViewIfNeeded();
  const box = await it1.boundingBox();
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx + 30, cy + 20, { steps: 5 });
  R.steps.dragMid = await page.evaluate(() => {
    const it = (window.__getEditing().vals['系列封面_items'] || [])[1];
    return it ? { x: it.layout.x, y: it.layout.y } : null;
  });
  await page.mouse.move(cx + 60, cy + 40, { steps: 5 });
  await page.mouse.up();
  R.steps.dragEnd = await page.evaluate(() => {
    const it = (window.__getEditing().vals['系列封面_items'] || [])[1];
    return it ? { x: it.layout.x, y: it.layout.y, w: it.layout.w } : null;
  });

  // 5) 缩放：拖右下角圆点
  const rsLoc = page.locator('.cl-layer .cl-it[data-cli="1"] .cl-rs');
  await rsLoc.scrollIntoViewIfNeeded();
  const rs = await rsLoc.boundingBox();
  await page.mouse.move(rs.x + rs.width / 2, rs.y + rs.height / 2);
  await page.mouse.down();
  await page.mouse.move(rs.x + rs.width / 2 + 60, rs.y + rs.height / 2 + 40, { steps: 5 });
  await page.mouse.up();
  R.steps.resized = await page.evaluate(() => {
    const it = (window.__getEditing().vals['系列封面_items'] || [])[1];
    return it ? { w: it.layout.w } : null;
  });

  // 6) 置顶（选中项挪到最上层 = 数组末尾）
  await page.click('[data-cl-bar="系列封面"] [data-cl="top"]');
  R.steps.topped = await page.evaluate(() => {
    const its = window.__getEditing().vals['系列封面_items'] || [];
    return { n: its.length, lastIsImg2: its.length && its[its.length - 1].imageUrl === window.__IMG2 };
  });

  // 7) 完成 → 静态拼贴 + 头图同步（头图 = items[0]）
  await page.click('[data-cl-bar="系列封面"] [data-cl="done"]');
  R.steps.done = await page.evaluate(() => {
    const w = document.querySelector('.imgwrap[data-k="系列封面"]');
    return {
      clEdit: w.classList.contains('cl-edit'),
      staticImgs: w.querySelectorAll('.cl-layer .cv-cl-img').length,
      headUrl: window.__getEditing().vals['系列封面'] === window.__IMG1
    };
  });

  // 8) 保存 → 落库
  await page.click('#saveBtn');
  await page.waitForTimeout(500);
  R.steps.saved = await page.evaluate(() => {
    const r = window.__store.series.rows.filter(x => x._id === 's1')[0];
    const cov = r && r['系列封面'];
    return {
      n: Array.isArray(cov) ? cov.length : 0,
      allHaveLayout: Array.isArray(cov) && cov.length && cov.every(it => it.layout && it.layout.w > 0),
      firstVpKept: !!(cov && cov[0] && cov[0].viewport),
      lastIsImg2: !!(cov && cov.length && cov[cov.length - 1].imageUrl === window.__IMG2)
    };
  });
  await page.waitForTimeout(300);

  // 9) 系列列表卡渲染拼贴；兜底系列不受影响（系列列表在经典视图里）
  await page.evaluate(() => { window.__ui.view = 'collection'; window.__ui.collection.classic = true; window.__ui.collection.mode = 'series'; window.__ui.collection.seriesId = null; window.__render(); });
  await page.waitForSelector('.ipcard .ph', { timeout: 8000 });
  R.steps.seriesList = await page.evaluate(() => {
    const ph = document.querySelector('.ipcard .ph.cv-collage');
    const cards = [...document.querySelectorAll('.ipcard')];
    const fallback = cards.find(c => c.textContent.indexOf('兜底测试系列') >= 0);
    return {
      collageImgs: ph ? ph.querySelectorAll('.cv-cl-img').length : 0,
      fallbackCollage: fallback ? fallback.querySelectorAll('.cv-cl-img').length : -1,
      fallbackBg: fallback ? /--cvi:/.test(fallback.querySelector('.ph').getAttribute('style') || '') : null  /* 兜底封面走 coverStyle 取景层写法 */
    };
  });
  // 截系列列表
  R.shotList = path.join(TMP, 'probe-collage-series-list.png');
  await page.screenshot({ path: R.shotList, clip: { x: 0, y: 0, width: 1380, height: 900 } });

  // 10) 系列详情 hero 渲染拼贴
  await page.evaluate(() => { window.__ui.collection.seriesId = 's1'; window.__render(); });
  await page.waitForSelector('.iphero .ph', { timeout: 8000 });
  R.steps.seriesHero = await page.evaluate(() => {
    const ph = document.querySelector('.iphero .ph.cv-collage');
    return { imgs: ph ? ph.querySelectorAll('.cv-cl-img').length : 0 };
  });
  const hero = await page.locator('.iphero .ph').boundingBox().catch(() => null);
  if (hero) await page.screenshot({ path: path.join(TMP, 'probe-collage-series-hero.png'), clip: { x: Math.max(0, hero.x - 20), y: Math.max(0, hero.y - 20), width: hero.width + 40, height: hero.height + 40 } });

  // 11) IP 列表卡 + IP 详情 hero 渲染拼贴
  await page.evaluate(() => { window.__ui.collection.seriesId = null; window.__ui.collection.mode = 'ip'; window.__ui.collection.ipId = null; window.__render(); });
  await page.waitForSelector('.ipcard .ph', { timeout: 8000 });
  R.steps.ipList = await page.evaluate(() => {
    const ph = document.querySelector('.ipcard .ph.cv-collage');
    return { imgs: ph ? ph.querySelectorAll('.cv-cl-img').length : 0 };
  });
  await page.evaluate(() => { window.__ui.collection.ipId = 'i1'; window.__render(); });
  await page.waitForSelector('.iphero .ph', { timeout: 8000 });
  R.steps.ipHero = await page.evaluate(() => {
    const ph = document.querySelector('.iphero .ph.cv-collage');
    return { imgs: ph ? ph.querySelectorAll('.cv-cl-img').length : 0 };
  });

  // 12) 重开系列表单 → 退回单图 → 再保存
  await page.evaluate(() => { window.__ui.collection.ipId = null; window.__render(); window.__openForm('series', 's1'); });
  await page.waitForSelector('.imgwrap[data-k="系列封面"]', { timeout: 8000 });
  await page.click('[data-cl-bar="系列封面"] [data-cl="revert"]');
  await page.waitForTimeout(200);
  R.steps.reverted = await page.evaluate(() => {
    const w = document.querySelector('.imgwrap[data-k="系列封面"]');
    return {
      clOn: w.classList.contains('cl-on'),
      itemsGone: !window.__getEditing().vals['系列封面_items'],
      headUrlIsImg1: window.__getEditing().vals['系列封面'] === window.__IMG1,
      vpBack: !!(window.__getEditing().vals['系列封面_vp'] && window.__getEditing().vals['系列封面_vp'].s),
      previewHasCvi: /--cvi:/.test(w.querySelector('.imgprev').getAttribute('style') || '')
    };
  });
  await page.click('#saveBtn');
  await page.waitForTimeout(500);
  R.steps.savedSingle = await page.evaluate(() => {
    const r = window.__store.series.rows.filter(x => x._id === 's1')[0];
    const cov = r && r['系列封面'];
    return { n: Array.isArray(cov) ? cov.length : 0, hasLayout: !!(cov && cov[0] && cov[0].layout), isImg1: !!(cov && cov[0] && cov[0].imageUrl === window.__IMG1) };
  });

  R.errs = R.errs;
  fs.writeFileSync(path.join(TMP, 'probe-collage.json'), JSON.stringify(R, null, 2));
  console.log(JSON.stringify(R, null, 2));
  try { await browser.close(); } catch (_) {}
  process.exit(0);
})().catch(e => {
  console.log('FATAL', e && e.message);
  try { R.fatal = String(e && e.message); fs.writeFileSync(path.join(TMP, 'probe-collage.json'), JSON.stringify(R, null, 2)); } catch (_) {}
  try { browser.close(); } catch (_) {}
  process.exit(1);
});
