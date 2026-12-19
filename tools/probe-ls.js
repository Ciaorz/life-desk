var fs = require('fs');
var path = require('path');
var OUT = 'C://Users//biode//AppData//Local//Temp//probe-ls.json';
var R = { steps: {}, errs: [], fatal: null };
function save(){ try { fs.writeFileSync(OUT, JSON.stringify(R, null, 1)); } catch(e){} }
save();
(async () => {
  var pw = require('C:/Users/biode/.workbuddy/binaries/node/workspace/node_modules/playwright');
  R.steps.loaded = true; save();
  var dir = 'C://Users//biode//AppData//Local//Temp//profile_copy';
  var ctx = await pw.chromium.launchPersistentContext(dir, { headless: true, args: ['--allow-file-access-from-files'] });
  R.steps.launched = true; save();
  var page = ctx.pages()[0] || await ctx.newPage();
  page.on('pageerror', function(e){ R.errs.push(String(e.message)); });
  await page.goto('file:///C:/Windows/System32/drivers/etc/hosts', { waitUntil: 'domcontentloaded' });
  R.steps.origin = await page.evaluate(function(){ return String(location.href); });
  R.steps.keys = await page.evaluate(function(){ return Object.keys(localStorage); });
  R.steps.sizes = await page.evaluate(function(){
    var o = {};
    Object.keys(localStorage).forEach(function(k){ o[k] = (localStorage.getItem(k) || '').length; });
    return o;
  });
  save();
  var raw = await page.evaluate(function(){ return localStorage.getItem('lifedesk_local_cache'); });
  R.steps.rawLen = raw ? raw.length : 0;
  if (raw) {
    fs.writeFileSync('C://Users//biode//AppData//Local//Temp//lifedesk_snap.json', raw);
    R.steps.hasItem = raw.indexOf('精灵球扣毛绒挂件') >= 0;
  }
  save();
  await ctx.close();
  save();
})().catch(function(e){
  R.fatal = String(e && e.message) + ' | ' + String((e && e.stack) || '').slice(0, 300);
  save();
  process.exit(1);
});
