var R = { steps: {}, errs: [], fatal: null };
(async () => {
  const { chromium } = require('C:/Users/biode/.workbuddy/binaries/node/workspace/node_modules/playwright');
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 950 }, deviceScaleFactor: 3 });
  page.on('pageerror', e => R.errs.push(String(e.message)));
  await page.route(/api\.github\.com|pages\.dev|workers\.dev/, r => r.abort());
  await page.goto('http://127.0.0.1:8123/?nosw', { waitUntil: 'load' });
  await page.waitForFunction(() => window.__store && window.__store.collection && window.__store.collection.status !== 'loading', null, { timeout: 20000 });
  await page.waitForTimeout(600);
  await page.evaluate(() => {
    window.__ui.view = 'collection';
    const f = window.__ui.collection;
    f.mode = 'series'; f.classic = true; f.seriesId = null; f.seriesSub = ''; f.seriesChild = '';
    window.__render();
  });
  await page.waitForTimeout(1000);
  R.steps.card = await page.evaluate(() => {
    const cards = [...document.querySelectorAll('.ipseries-grid .ipcard, .ipseries-card, .ipcard')];
    const c = cards.find(x => /30周年纪念皮卡丘挂件/.test(x.innerText || '')) || cards[0];
    if (!c) return { found: false, count: cards.length };
    const box = el => { const r = el.getBoundingClientRect(); return { w: +r.width.toFixed(1), h: +r.height.toFixed(1) }; };
    const ph = c.querySelector('.ph'), bd = c.querySelector('.bd');
    const phS = getComputedStyle(ph), bdS = getComputedStyle(bd);
    return {
      found: true, count: cards.length,
      cls: c.className,
      cardBox: box(c), phBox: box(ph), bdBox: box(bd),
      phBgSize: phS.backgroundSize, phAspect: phS.aspectRatio, phRadius: phS.borderRadius,
      phImg: (phS.backgroundImage || '').slice(0, 80),
      bdBg: bdS.backgroundColor, bdBorderTop: bdS.borderTopWidth,
      cardBg: getComputedStyle(c).backgroundColor,
      html: c.outerHTML.slice(0, 420)
    };
  });
  const el = await page.evaluateHandle(() => {
    const cards = [...document.querySelectorAll('.ipseries-grid .ipcard, .ipseries-card, .ipcard')];
    return cards.find(x => /30周年纪念皮卡丘挂件/.test(x.innerText || '')) || cards[0];
  });
  if (el) {
    const h = el.asElement();
    if (h) { await h.scrollIntoViewIfNeeded(); await page.waitForTimeout(300); await h.screenshot({ path: process.env.TEMP + '/seriecard2.png' }); }
  }
  // 同时拍一张藏品卡做对比
  await page.evaluate(() => {
    const f = window.__ui.collection;
    f.mode = 'cat'; f.cat = '毛绒'; f.sub = '挂件'; f.classic = true; f.seriesId = null;
    window.__render();
  });
  await page.waitForTimeout(900);
  const p2 = await page.$('.poster');
  if (p2) { await p2.scrollIntoViewIfNeeded(); await page.waitForTimeout(200); await p2.screenshot({ path: process.env.TEMP + '/itemcard2.png' }); }
  require('fs').writeFileSync(process.env.TEMP + '/probe-seriecard2.json', JSON.stringify(R, null, 1));
  await browser.close();
})().catch(e => { R.fatal = String(e && e.message); try { require('fs').writeFileSync(process.env.TEMP + '/probe-seriecard2.json', JSON.stringify(R, null, 1)); } catch(_) {} process.exit(1); });
