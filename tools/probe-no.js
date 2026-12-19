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

  const openSeries = async (name, file) => {
    const info = await page.evaluate((n) => {
      const se = window.__store.series.rows.find(x => x['系列名称'] === n);
      window.__ui.view = 'collection';
      const f = window.__ui.collection;
      f.mode = 'series'; f.classic = true; f.seriesId = se ? se._id : null; f.seriesSub = ''; f.seriesChild = '';
      window.__render();
      return { id: se ? se._id : null };
    }, name);
    await page.waitForTimeout(1000);
    const seq = await page.evaluate(() => {
      const out = [];
      document.querySelectorAll('.poster').forEach(p => {
        const no = ((p.querySelector('.cover .no') || {}).textContent || '').trim();
        const nm = ((p.querySelector('h4, .nm, strong') || {}).textContent || '').trim();
        if (no || nm) out.push({ no: no, name: nm, hasImg: !p.querySelector('.cover b') });
      });
      return out;
    });
    await page.evaluate(() => { const p = document.querySelector('.poster'); if (p) p.scrollIntoView({ block: 'start' }); });
    await page.waitForTimeout(350);
    await page.screenshot({ path: process.env.TEMP + '/' + file });
    return { id: info.id, count: seq.length, head: seq.slice(0, 6), tail: seq.slice(-4), seq: seq };
  };

  R.steps.xp = await openSeries('掌心Fit系列', 'no-xp.png');
  R.steps.clip = await openSeries('精灵球扣毛绒挂件', 'no-clip.png');

  // 顺序是否按数字升序
  const mono = (seq) => {
    let ok = true, prev = -1, prevS = '';
    seq.forEach(x => {
      const m = /^(\d+)(?:-([A-Za-z]+))?$/.exec(x.no);
      if (!m) return;
      const n = parseInt(m[1], 10), s = m[2] || '';
      if (n < prev || (n === prev && s < prevS)) ok = false;
      prev = n; prevS = s;
    });
    return ok;
  };
  R.steps.xp.mono = mono(R.steps.xp.seq);
  R.steps.clip.mono = mono(R.steps.clip.seq);
  delete R.steps.xp.seq; delete R.steps.clip.seq;

  require('fs').writeFileSync(process.env.TEMP + '/probe-no.json', JSON.stringify(R, null, 1));
  await browser.close();
})().catch(e => { R.fatal = String(e && e.message); try { require('fs').writeFileSync(process.env.TEMP + '/probe-no.json', JSON.stringify(R, null, 1)); } catch(_) {} process.exit(1); });
