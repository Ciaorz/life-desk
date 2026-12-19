var fs = require('fs');
var OUT = 'C://Users//biode//AppData//Local//Temp//probe-ls2.json';
var R = { steps: {}, errs: [], fatal: null };
function save(){ try { fs.writeFileSync(OUT, JSON.stringify(R, null, 1)); } catch(e){} }
save();
(async () => {
  var pw = require('C:/Users/biode/.workbuddy/binaries/node/workspace/node_modules/playwright');
  var dir = 'C://Users//biode//AppData//Local//Temp//profile2';
  var ctx = await pw.chromium.launchPersistentContext(dir, { headless: true, args: ['--allow-file-access-from-files'] });
  R.steps.launched = true; save();
  var page = ctx.pages()[0] || await ctx.newPage();
  await page.goto('file:///C:/Windows/System32/drivers/etc/hosts', { waitUntil: 'domcontentloaded' });
  var raw = await page.evaluate(function(){ return localStorage.getItem('lifedesk_local_cache'); });
  R.steps.rawLen = raw ? raw.length : 0;
  R.steps.hasItem = raw ? (raw.indexOf('精灵球扣毛绒挂件') >= 0) : null;
  if (raw) fs.writeFileSync('C://Users//biode//AppData//Local//Temp//snap2.json', raw);
  R.steps.drafts = await page.evaluate(function(){
    var o = {};
    Object.keys(localStorage).forEach(function(k){ if (k.indexOf('draft') > -1) o[k] = (localStorage.getItem(k) || '').length; });
    return o;
  });
  save();
  await ctx.close();
})().catch(function(e){ R.fatal = String(e && e.message); save(); process.exit(1); });
