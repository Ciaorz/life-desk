var R = { plain: {}, permHang: {}, errs: [], fatal: null };
(async () => {
  const { chromium } = require('C:/Users/biode/.workbuddy/binaries/node/workspace/node_modules/playwright');
  const browser = await chromium.launch();

  const readToast = (page) => page.evaluate(() => {
    const t = document.querySelector('#toast');
    return t ? (t.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 90) : '';
  });

  // A) 直接点「数据目录」按钮（无头环境 showDirectoryPicker 行为）
  {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    page.on('pageerror', e => R.errs.push('A:' + String(e.message).slice(0, 120)));
    await page.route(/api\.github\.com|pages\.dev|workers\.dev/, r => r.abort());
    await page.goto('http://127.0.0.1:8123/?nosw', { waitUntil: 'load' });
    await page.waitForSelector('#nav button', { timeout: 15000 });
    await page.waitForTimeout(500);
    R.plain.hasBtn = await page.evaluate(() => !!document.querySelector('[data-act="fsa"]'));
    await page.click('[data-act="fsa"]');
    await page.waitForTimeout(800);
    R.plain.toast1 = await readToast(page);
    await page.waitForTimeout(2500);
    R.plain.toast2 = await readToast(page);
    await page.close();
  }

  // B) 有句柄但 queryPermission 永不返回 —— 检查 1.2s 超时后是否有反馈
  {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    page.on('pageerror', e => R.errs.push('B:' + String(e.message).slice(0, 120)));
    await page.addInitScript(() => {
      try {
        var orig = indexedDB.open.bind(indexedDB);
        indexedDB.open = function (name, ver) {
          if (name !== 'lifedesk-fsa') return orig(name, ver);
          var req = {};
          setTimeout(function () {
            req.result = { transaction: function () { return { objectStore: function () { return { get: function () {
              var rq = {};
              setTimeout(function () {
                rq.result = {
                  name: 'data',
                  queryPermission: function () { return new Promise(function () {}); },
                  requestPermission: function () { return new Promise(function () {}); }
                };
                if (rq.onsuccess) rq.onsuccess();
              }, 0);
              return rq;
            } }; } }; } };
            if (req.onsuccess) req.onsuccess({ target: req });
          }, 0);
          return req;
        };
      } catch (e) {}
    });
    await page.route(/api\.github\.com|pages\.dev|workers\.dev/, r => r.abort());
    await page.goto('http://127.0.0.1:8123/?nosw', { waitUntil: 'load' });
    await page.waitForSelector('#nav button', { timeout: 15000 });
    await page.waitForTimeout(500);
    await page.click('[data-act="fsa"]');
    await page.waitForTimeout(400);
    R.permHang.toastEarly = await readToast(page);
    await page.waitForTimeout(1600);
    R.permHang.toastAfter1_2s = await readToast(page);
    await page.waitForTimeout(1200);
    R.permHang.toastLate = await readToast(page);
    await page.close();
  }

  require('fs').writeFileSync(process.env.TEMP + '/probe-pickbtn.json', JSON.stringify(R, null, 1));
  await browser.close();
})().catch(e => { R.fatal = String(e && e.message); try { require('fs').writeFileSync(process.env.TEMP + '/probe-pickbtn.json', JSON.stringify(R, null, 1)); } catch(_) {} process.exit(1); });
