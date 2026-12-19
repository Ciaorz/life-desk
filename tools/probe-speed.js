var R = { runs: [], errs: [], fatal: null };
(async () => {
  const { chromium } = require('C:/Users/biode/.workbuddy/binaries/node/workspace/node_modules/playwright');
  const browser = await chromium.launch();
  for (let i = 1; i <= 3; i++) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    page.on('pageerror', e => R.errs.push(String(e.message).slice(0, 120)));
    await page.route(/api\.github\.com|pages\.dev|workers\.dev/, r => r.abort());
    const t0 = Date.now();
    await page.goto('http://127.0.0.1:8123/?nosw', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#nav button', { timeout: 15000 });
    const ms = Date.now() - t0;
    await page.waitForTimeout(400);
    const info = await page.evaluate(() => {
      const t = document.querySelector('#toast');
      return { nav: document.querySelectorAll('#nav button').length, toast: t ? (t.textContent || '').trim().slice(0, 60) : '' };
    });
    R.runs.push({ run: i, msToNav: ms, nav: info.nav, toast: info.toast });
    await ctx.close();
  }
  require('fs').writeFileSync(process.env.TEMP + '/probe-speed.json', JSON.stringify(R, null, 1));
  await browser.close();
})().catch(e => { R.fatal = String(e && e.message); try { require('fs').writeFileSync(process.env.TEMP + '/probe-speed.json', JSON.stringify(R, null, 1)); } catch(_) {} process.exit(1); });
