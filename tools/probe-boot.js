var R = { normal: {}, stuck: {}, errs: [], fatal: null };
(async () => {
  const { chromium } = require('C:/Users/biode/.workbuddy/binaries/node/workspace/node_modules/playwright');
  const browser = await chromium.launch();

  // A) 正常启动
  {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    page.on('pageerror', e => R.errs.push('A:' + String(e.message).slice(0, 150)));
    await page.route(/api\.github\.com|pages\.dev|workers\.dev/, r => r.abort());
    await page.goto('http://127.0.0.1:8123/?nosw', { waitUntil: 'load' });
    await page.waitForTimeout(3000);
    R.normal = await page.evaluate(() => ({
      nav: document.querySelectorAll('#nav button').length,
      stage: (document.getElementById('stage') || {}).innerHTML.length,
      items: (window.__store && window.__store.collection) ? window.__store.collection.rows.length : -1
    }));
    await page.close();
  }

  // B) IndexedDB 永久挂起（模拟损坏/阻塞）
  {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    page.on('pageerror', e => R.errs.push('B:' + String(e.message).slice(0, 150)));
    await page.addInitScript(() => {
      try {
        var orig = indexedDB.open.bind(indexedDB);
        indexedDB.open = function (name, ver) {
          if (name === 'lifedesk-fsa') {
            return { onsuccess: null, onerror: null, onupgradeneeded: null, onblocked: null, error: null, result: null };
          }
          return orig(name, ver);
        };
      } catch (e) { window.__hookFail = String(e); }
    });
    await page.route(/api\.github\.com|pages\.dev|workers\.dev/, r => r.abort());
    await page.goto('http://127.0.0.1:8123/?nosw', { waitUntil: 'load' });
    await page.waitForTimeout(7000);   // 看门狗 4s + 余量
    R.stuck = await page.evaluate(() => ({
      nav: document.querySelectorAll('#nav button').length,
      stage: (document.getElementById('stage') || {}).innerHTML.length,
      bodyText: (document.body.innerText || '').replace(/\s+/g, ' ').slice(0, 120),
      hookFail: window.__hookFail || null
    }));
    await page.screenshot({ path: process.env.TEMP + '/boot-stuck.png' });
    await page.close();
  }

  require('fs').writeFileSync(process.env.TEMP + '/probe-boot.json', JSON.stringify(R, null, 1));
  await browser.close();
})().catch(e => { R.fatal = String(e && e.message); try { require('fs').writeFileSync(process.env.TEMP + '/probe-boot.json', JSON.stringify(R, null, 1)); } catch(_) {} process.exit(1); });
