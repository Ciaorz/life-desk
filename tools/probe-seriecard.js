var R = { steps: {}, errs: [], fatal: null };
(async () => {
  const { chromium } = require('C:/Users/biode/.workbuddy/binaries/node/workspace/node_modules/playwright');
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 950 }, deviceScaleFactor: 2 });
  page.on('pageerror', e => R.errs.push(String(e.message)));
  await page.route(/api\.github\.com|pages\.dev|workers\.dev/, r => r.abort());
  await page.goto('http://127.0.0.1:8123/?nosw', { waitUntil: 'load' });
  await page.waitForFunction(() => window.__store && window.__store.collection && window.__store.collection.status !== 'loading', null, { timeout: 20000 });
  await page.waitForTimeout(700);
  await page.evaluate(() => {
    window.__ui.view = 'overview';
    window.__render();
  });
  await page.waitForTimeout(900);
  R.steps.card = await page.evaluate(() => {
    const c = [...document.querySelectorAll('.ipseries-card')].find(x => /精灵球扣毛绒挂件/.test(x.innerText || ''))
           || document.querySelector('.ipseries-card');
    if (!c) return { found: false, html: document.body.innerHTML.slice(0, 300) };
    const box = el => { const r = el.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height) }; };
    const ph = c.querySelector('.ph');
    const cs = getComputedStyle(ph);
    return {
      found: true,
      name: (c.querySelector('strong') || {}).textContent,
      cardCls: c.className,
      cardBox: box(c),
      phBox: box(ph),
      phStyle: ph.getAttribute('style'),
      phCss: { aspect: cs.aspectRatio, bgColor: cs.backgroundColor, bgSize: cs.backgroundSize, radius: cs.borderRadius, overflow: cs.overflow },
      bdBox: box(c.querySelector('.bd')),
      bdCss: (() => { const b = c.querySelector('.bd'); const s = getComputedStyle(b); return { bg: s.backgroundColor, pad: s.padding, h: Math.round(b.getBoundingClientRect().height) }; })(),
      html: c.outerHTML.slice(0, 600)
    };
  });
  const el = await page.$('.ipseries-card');
  if (el) {
    await el.scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    await el.screenshot({ path: process.env.TEMP + '/seriecard.png' });
  }
  require('fs').writeFileSync(process.env.TEMP + '/probe-seriecard.json', JSON.stringify(R, null, 1));
  await browser.close();
})().catch(e => { R.fatal = String(e && e.message); try { require('fs').writeFileSync(process.env.TEMP + '/probe-seriecard.json', JSON.stringify(R, null, 1)); } catch(_) {} process.exit(1); });
