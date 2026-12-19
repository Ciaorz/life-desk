var R = { seq: [], fileApi: {}, errs: [], fatal: null };
(async () => {
  const { chromium } = require('C:/Users/biode/.workbuddy/binaries/node/workspace/node_modules/playwright');
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.on('pageerror', e => R.errs.push(String(e.message).slice(0, 120)));
  await page.route(/api\.github\.com|pages\.dev|workers\.dev/, r => r.abort());
  await page.goto('http://127.0.0.1:8123/?nosw', { waitUntil: 'load' });
  await page.waitForSelector('#nav button', { timeout: 15000 });
  // 压掉引导 toast，避免干扰
  await page.evaluate(() => { try { sessionStorage.setItem('fsaPrompted', '1'); } catch(e){} });
  await page.waitForTimeout(300);
  await page.click('[data-act="fsa"]');
  for (let i = 0; i < 12; i++) {
    await page.waitForTimeout(250);
    const t = await page.evaluate(() => {
      const el = document.querySelector('#toast');
      const txt = el ? (el.textContent || '').replace(/\s+/g, ' ').trim() : '';
      const btn = el ? (el.querySelector('button') ? el.querySelector('button').textContent.trim() : '') : '';
      return txt + (btn ? ' [按钮:' + btn + ']' : '');
    });
    if (t && (!R.seq.length || R.seq[R.seq.length - 1].t !== t)) R.seq.push({ ms: (i + 1) * 250, t: t.slice(0, 90) });
  }
  R.fileApi.httpHasPicker = await page.evaluate(() => ('showDirectoryPicker' in window));
  await page.close();

  // file:// 下 API 是否存在
  const p2 = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  p2.on('pageerror', e => R.errs.push('file:' + String(e.message).slice(0, 120)));
  await p2.goto('file:///' + encodeURI('E:/自制软件/生活后台/clean/index.html'), { waitUntil: 'load' });
  await p2.waitForSelector('#nav button', { timeout: 15000 });
  R.fileApi.fileHasPicker = await p2.evaluate(() => ('showDirectoryPicker' in window));
  R.fileApi.secureContext = await p2.evaluate(() => window.isSecureContext);
  await p2.close();

  require('fs').writeFileSync(process.env.TEMP + '/probe-toastseq.json', JSON.stringify(R, null, 1));
  await browser.close();
})().catch(e => { R.fatal = String(e && e.message); try { require('fs').writeFileSync(process.env.TEMP + '/probe-toastseq.json', JSON.stringify(R, null, 1)); } catch(_) {} process.exit(1); });
