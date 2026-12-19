var R = { filePermHang: {}, errs: [], fatal: null };
(async () => {
  const { chromium } = require('C:/Users/biode/.workbuddy/binaries/node/workspace/node_modules/playwright');
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.on('pageerror', e => R.errs.push(String(e.message).slice(0, 120)));
  await page.addInitScript(() => {
    try {
      var orig = indexedDB.open.bind(indexedDB);
      indexedDB.open = function (name, ver) {
        if (name !== 'lifedesk-fsa') return orig(name, ver);
        var req = {};
        setTimeout(function () {
          req.result = {
            transaction: function () {
              return {
                objectStore: function () {
                  return {
                    get: function () {
                      var rq = {};
                      setTimeout(function () {
                        rq.result = {
                          queryPermission: function () { return new Promise(function () {}); },   // 永不 resolve
                          requestPermission: function () { return new Promise(function () {}); }
                        };
                        if (rq.onsuccess) rq.onsuccess();
                      }, 0);
                      return rq;
                    }
                  };
                }
              };
            }
          };
          if (req.onsuccess) req.onsuccess({ target: req });
        }, 0);
        return req;
      };
    } catch (e) { window.__hookFail = String(e); }
  });
  const t0 = Date.now();
  await page.goto('file:///' + encodeURI('E:/自制软件/生活后台/clean/index.html'), { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#nav button', { timeout: 15000 });
  const ms = Date.now() - t0;
  await page.waitForTimeout(600);
  R.filePermHang = await page.evaluate(() => {
    const t = document.querySelector('#toast');
    return { nav: document.querySelectorAll('#nav button').length, toast: t ? (t.textContent || '').trim().slice(0, 80) : '' };
  });
  R.filePermHang.msToNav = ms;
  await page.screenshot({ path: process.env.TEMP + '/perm-hang.png' });
  require('fs').writeFileSync(process.env.TEMP + '/probe-perm.json', JSON.stringify(R, null, 1));
  await browser.close();
})().catch(e => { R.fatal = String(e && e.message); try { require('fs').writeFileSync(process.env.TEMP + '/probe-perm.json', JSON.stringify(R, null, 1)); } catch(_) {} process.exit(1); });
