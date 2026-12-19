var fs = require('fs');
var path = require('path');
var os = require('os');
var OUT = path.join(process.env.TEMP, 'login.json');
var R = { steps: {}, errs: [], fatal: null };
function save(){ try { fs.writeFileSync(OUT, JSON.stringify(R, null, 1)); } catch(e){} }
save();
var SRC = path.join(process.env.LOCALAPPDATA, 'Google', 'Chrome', 'User Data');
var DST = path.join(process.env.TEMP, 'ldchrome');
(async function(){
  // 1) 复制 Local State + Profile 1 的 Cookies 到临时 profile
  fs.mkdirSync(path.join(DST, 'Default', 'Network'), { recursive: true });
  fs.copyFileSync(path.join(SRC, 'Local State'), path.join(DST, 'Local State'));
  fs.copyFileSync(path.join(SRC, 'Profile 1', 'Network', 'Cookies'), path.join(DST, 'Default', 'Network', 'Cookies'));
  var st = fs.statSync(path.join(DST, 'Default', 'Network', 'Cookies'));
  R.steps.copied = st.size; save();

  const { chromium } = require('C:/Users/biode/.workbuddy/binaries/node/workspace/node_modules/playwright');
  const ctx = await chromium.launchPersistentContext(DST, {
    headless: true,
    viewport: { width: 1440, height: 900 },
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    locale: 'zh-CN',
    args: ['--disable-blink-features=AutomationControlled']
  });
  R.steps.launched = true; save();
  const page = ctx.pages()[0] || await ctx.newPage();
  page.on('pageerror', function(e){ R.errs.push(String(e.message)); });
  await page.goto('https://detail.tmall.com/item.htm?id=1096990699391', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(4000);
  R.steps.title = await page.title();
  R.steps.url = page.url();
  R.steps.textHead = await page.evaluate(function(){ return (document.body.innerText || '').slice(0, 200); });
  save();
  await page.screenshot({ path: path.join(process.env.TEMP, 'tmall_login.png') });
  try { await ctx.close(); } catch(e){}
  process.exit(0);
})().catch(function(e){
  R.fatal = String(e && e.message);
  require('fs').writeFileSync(OUT, JSON.stringify(R, null, 1));
  process.exit(1);
});
