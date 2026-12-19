var fs = require('fs');
var OUT = 'C://Users//biode//AppData//Local//Temp//probe-ls3.json';
var R = { steps: {}, fatal: null };
function save(){ try { fs.writeFileSync(OUT, JSON.stringify(R, null, 1)); } catch(e){} }
save();
(async () => {
  var pw = require('C:/Users/biode/.workbuddy/binaries/node/workspace/node_modules/playwright');
  var ctx = await pw.chromium.launchPersistentContext('C://Users//biode//AppData//Local//Temp//profile2', { headless: true, args: ['--allow-file-access-from-files'] });
  var page = ctx.pages()[0] || await ctx.newPage();
  await page.goto('file:///C:/Windows/System32/drivers/etc/hosts', { waitUntil: 'domcontentloaded' });
  var all = await page.evaluate(function(){
    var o = {};
    Object.keys(localStorage).forEach(function(k){
      if (k.indexOf('lifedesk') === 0) o[k] = localStorage.getItem(k);
    });
    return o;
  });
  fs.writeFileSync('C://Users//biode//AppData//Local//Temp//drafts.json', JSON.stringify(all));
  R.steps.keys = Object.keys(all).map(function(k){ return k + ' ' + all[k].length + ' ' + (all[k].indexOf('精灵球') >= 0 ? 'HIT' : ''); });
  save();
  await ctx.close();
})().catch(function(e){ R.fatal = String(e && e.message); save(); process.exit(1); });
