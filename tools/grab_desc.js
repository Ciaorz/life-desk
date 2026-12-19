var fs = require('fs');
var path = require('path');
var OUT = path.join(process.env.TEMP, 'desc.json');
var R = { steps: {}, errs: [], fatal: null };
function save(){ try { fs.writeFileSync(OUT, JSON.stringify(R, null, 1)); } catch(e){} }
save();
var crypto = require('crypto');
function md5(s){ return crypto.createHash('md5').update(s, 'utf8').digest('hex'); }
(async function(){
  const { chromium } = require('C:/Users/biode/.workbuddy/binaries/node/workspace/node_modules/playwright');
  const browser = await chromium.launch({ args: ['--disable-blink-features=AutomationControlled'] });
  R.steps.launched = true; save();
  const ctx = await browser.newContext({
    viewport: { width: 414, height: 896 }, isMobile: true, hasTouch: true,
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
    locale: 'zh-CN'
  });
  const page = await ctx.newPage();
  page.on('pageerror', function(e){ R.errs.push(String(e.message)); });
  await page.goto('https://h5.m.taobao.com/awp/core/detail.htm?id=1096990699391', { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForTimeout(2500);
  R.steps.pageLoaded = true; save();
  const ITEM = '1096990699391';
  await page.evaluate(function(item){
    var t = Date.now();
    var data = encodeURIComponent(JSON.stringify({ id: item }));
    var u = 'https://h5api.m.taobao.com/h5/mtop.taobao.detail.getdesc/6.0/?jsv=2.4.0&appKey=12574478&t=' + t + '&sign=x&api=mtop.taobao.detail.getdesc&v=6.0&data=' + data;
    return fetch(u, { credentials: 'include' }).then(function(){ return 1; }).catch(function(){ return 0; });
  }, ITEM);
  await page.waitForTimeout(1000);
  R.steps.cookie = await page.evaluate(function(){ return document.cookie; });
  var m = /_m_h5_tk=([^_]+)_/.exec(R.steps.cookie || '');
  R.steps.tokenLen = m ? m[1].length : 0;
  save();
  require('fs').writeFileSync(OUT, JSON.stringify(R, null, 1));
  try { await browser.close(); } catch(e){}
  process.exit(0);
})().catch(function(e){
  R.fatal = String(e && e.message) + ' | ' + String(e && e.stack || '').slice(0, 300);
  require('fs').writeFileSync(OUT, JSON.stringify(R, null, 1));
  process.exit(1);
});
