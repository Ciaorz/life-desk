var R = { steps: {}, errs: [], fatal: null };
(async () => {
  const { chromium, devices } = require('C:/Users/biode/.workbuddy/binaries/node/workspace/node_modules/playwright');
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, userAgent: devices['iPhone 13'].userAgent });
  const page = await ctx.newPage();
  page.on('pageerror', e => R.errs.push(String(e.message)));
  await page.route(/api\.github\.com|pages\.dev|workers\.dev/, r => r.abort());
  await page.goto('http://localhost:8123/?nosw', { waitUntil: 'load' });
  await page.waitForFunction(() => window.__store && window.__store.collection && window.__store.collection.status !== 'loading', null, { timeout: 20000 });
  await page.waitForFunction(() => window.__store.series.rows.length > 0, null, { timeout: 15000 });
  await page.evaluate(() => {
    window.__ui.view = 'collection';
    const f = window.__ui.collection;
    f.mode = 'series'; f.seriesId = null; f.seriesWall = '';
    window.__render();
  });
  await page.waitForTimeout(600);
  R.steps.info = await page.evaluate(() => {
    const has = [...document.querySelectorAll('*')].filter(e => e.children.length === 0 && /掌心Fit/.test(e.textContent || ''));
    const cvcl = [...document.querySelectorAll('.cv-cl')];
    return {
      view: window.__ui.view, mode: window.__ui.collection.mode, classic: window.__ui.collection.classic,
      textNodes: has.slice(0, 5).map(e => ({ tag: e.tagName, cls: (e.className || '').toString().slice(0, 40), txt: (e.textContent || '').slice(0, 20) })),
      cvclCount: cvcl.length,
      cvclImgs: cvcl.slice(0, 3).map(c => c.querySelectorAll('.cv-cl-img').length),
      cvclParentCls: cvcl.slice(0, 3).map(c => (c.parentElement.className || '').toString().slice(0, 50)),
      ipseries: document.querySelectorAll('.ipseries-card').length,
      posters: document.querySelectorAll('.poster').length,
      html: (() => {
        const el = has[0]; if (!el) return '';
        let p = el; for (let i = 0; i < 4 && p.parentElement; i++) p = p.parentElement;
        return p.outerHTML.slice(0, 900);
      })()
    };
  });
  require('fs').writeFileSync(process.env.TEMP + '/probe-mobile2.json', JSON.stringify(R, null, 1));
  await browser.close();
})().catch(e => { R.fatal = String(e && e.message); try { require('fs').writeFileSync(process.env.TEMP + '/probe-mobile2.json', JSON.stringify(R, null, 1)); } catch(_) {} process.exit(1); });
