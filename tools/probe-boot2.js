var R = { http: {}, fileStuck: {}, fileNormal: {}, errs: [], fatal: null };
(async () => {
  const { chromium } = require('C:/Users/biode/.workbuddy/binaries/node/workspace/node_modules/playwright');
  const browser = await chromium.launch();
  const hook = () => {
    try {
      var orig = indexedDB.open.bind(indexedDB);
      indexedDB.open = function (name, ver) {
        if (name === 'lifedesk-fsa') {
          return { onsuccess: null, onerror: null, onupgradeneeded: null, onblocked: null, error: null, result: null };
        }
        return orig(name, ver);
      };
    } catch (e) { window.__hookFail = String(e); }
  };

  // A) http 正常
  {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    page.on('pageerror', e => R.errs.push('A:' + String(e.message).slice(0, 120)));
    await page.route(/api\.github\.com|pages\.dev|workers\.dev/, r => r.abort());
    await page.goto('http://127.0.0.1:8123/?nosw', { waitUntil: 'load' });
    await page.waitForTimeout(2500);
    R.http = await page.evaluate(() => ({ nav: document.querySelectorAll('#nav button').length, stage: (document.getElementById('stage') || {}).innerHTML.length }));
    await page.close();
  }

  // B) file:// + IndexedDB 永久挂起（用户真实场景）
  {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    page.on('pageerror', e => R.errs.push('B:' + String(e.message).slice(0, 120)));
    page.on('console', m => { if (m.type() === 'error') R.errs.push('B-console:' + m.text().slice(0, 120)); });
    await page.addInitScript(hook);
    await page.goto('file:///' + encodeURI('E:/自制软件/生活后台/clean/index.html'), { waitUntil: 'load' });
    await page.waitForTimeout(6500);
    R.fileStuck = await page.evaluate(() => ({
      nav: document.querySelectorAll('#nav button').length,
      stage: (document.getElementById('stage') || {}).innerHTML.length,
      text: (document.body.innerText || '').replace(/\s+/g, ' ').slice(0, 100)
    }));
    await page.screenshot({ path: process.env.TEMP + '/boot2-file-stuck.png' });
    await page.close();
  }

  // C) file:// 正常（不 hook）
  {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    page.on('pageerror', e => R.errs.push('C:' + String(e.message).slice(0, 120)));
    await page.goto('file:///' + encodeURI('E:/自制软件/生活后台/clean/index.html'), { waitUntil: 'load' });
    await page.waitForTimeout(2500);
    R.fileNormal = await page.evaluate(() => ({ nav: document.querySelectorAll('#nav button').length, stage: (document.getElementById('stage') || {}).innerHTML.length }));
    await page.close();
  }

  require('fs').writeFileSync(process.env.TEMP + '/probe-boot2.json', JSON.stringify(R, null, 1));
  await browser.close();
})().catch(e => { R.fatal = String(e && e.message); try { require('fs').writeFileSync(process.env.TEMP + '/probe-boot2.json', JSON.stringify(R, null, 1)); } catch(_) {} process.exit(1); });
