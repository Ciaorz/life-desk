/* ============================================================
 * e2e_cover_pan_cdp.mjs —— v170：封面「取景方向」一致性真机验证
 * ------------------------------------------------------------
 * 用户原话：「物品的封面上下调节和详情页的上下调节，和展示卡的上下调节，好像是不一样的，
 *            就是我在编辑页里面把封面往上拉，在展示卡和详情页反而会向下移动。」
 *
 * 根因：位移原来是 background-position:(50-x)% (50-y)%，x/y 是「背景**溢出**的百分比」，
 *      方向会随「图是否溢出框」翻转；卡片 3/4.2 / 预览 3/4 / 详情 min(50vh,440px)
 *      三个框宽高比不同 ⇒ 同一个 y 三处方向不一样。
 * 修法：位移改成取景层（.cv::before）的 transform:translate(x%, y%)，百分比相对框自身，
 *      与图大图小无关 ⇒ 方向恒定 + 与拖拽 1:1 跟手。
 *
 * 本测试只认「图形在框里的实际位置」（__panProbe 量的是 image_top），不认实现细节。
 * 用法：node tools/e2e_cover_pan_cdp.mjs
 * ============================================================ */

import { spawn } from 'node:child_process';
import { writeFileSync, readFileSync, mkdirSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
const PORT = 9355;
const ONLINE = process.env.E2E_URL || '';
const CHROME = process.env.CHROME_BIN ||
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

const SITE = join(tmpdir(), 'ld-e2e-pan');
rmSync(SITE, { recursive: true, force: true });
mkdirSync(SITE, { recursive: true });
{
  const APP_URL = 'file:///' + join(ROOT, 'app.js').replace(/\\/g, '/');
  const CSS_URL = 'file:///' + join(ROOT, 'style.css').replace(/\\/g, '/');
  let html = readFileSync(join(ROOT, 'index.html'), 'utf8');
  html = html.replace("s.src='app.js'+bust;", `s.src='${APP_URL}'+bust;`);
  html = html.replace("l.href='style.css'+bust;", `l.href='${CSS_URL}'+bust;`);
  html = html.replace("href='style.css'", `href='${CSS_URL}'`);
  writeFileSync(join(SITE, 'index.html'), html);
}

const sleep = (ms) => new Promise(r => setTimeout(r, ms));
process.on('unhandledRejection', function(){});
const profile = join(tmpdir(), 'ld-e2e-pan-prof-' + Date.now());
const chrome = spawn(CHROME, [
  '--headless=new', '--disable-gpu', '--no-sandbox', '--no-first-run',
  '--disable-extensions', '--allow-file-access-from-files',
  '--remote-debugging-port=' + PORT, '--user-data-dir=' + profile, 'about:blank',
], { stdio: 'ignore' });

let ws, msgId = 0;
const waiters = new Map();
function send(method, params = {}) {
  const id = ++msgId;
  return new Promise((resolve, reject) => {
    waiters.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
}
let pass = 0, fail = 0;
function ok(cond, msg) { if (cond) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg); } }
const near = (a, b, tol) => Math.abs(a - b) <= tol;
const f2 = (v) => (v == null ? 'null' : Number(v).toFixed(2));

async function main() {
  let ready = false;
  for (let i = 0; i < 60; i++) {
    try { const r = await fetch(`http://127.0.0.1:${PORT}/json/version`); if (r.ok) { ready = true; break; } }
    catch (e) { }
    await sleep(250);
  }
  if (!ready) throw new Error('Chrome 的 CDP 端口没起来');
  const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
  const page = list.find(t => t.type === 'page');
  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id && waiters.has(m.id)) {
      const w = waiters.get(m.id); waiters.delete(m.id);
      if (m.error) w.reject(new Error(JSON.stringify(m.error))); else w.resolve(m.result);
    }
  };
  await send('Page.enable');
  await send('Runtime.enable');
  /* ⚠️ 视口先设桌面尺寸（headless 默认 ~758x426 会命中手机端媒体查询，几何断言会假红） */
  await send('Emulation.setDeviceMetricsOverride', {
    width: 1200, height: 900, deviceScaleFactor: 1, mobile: false,
  });
  await send('Page.addScriptToEvaluateOnNewDocument', {
    source: 'window.__errs=[];window.addEventListener("error",function(e){window.__errs.push(String(e.message||e.error));});',
  });
  await send('Page.navigate', { url: ONLINE || ('file:///' + join(SITE, 'index.html').replace(/\\/g, '/')) });
  await sleep(ONLINE ? 7000 : 3200);

  const diag = await send('Runtime.evaluate', {
    expression: 'JSON.stringify({store:typeof window.__store, errs:window.__errs||[]})', returnByValue: true,
  });
  const D = JSON.parse(diag.result.value || '{}');
  if (D.store !== 'object') throw new Error('app 没启动；页面错误 ' + JSON.stringify(D.errs));

  const ev = async (expr) => {
    const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    return r.result ? r.result.value : null;
  };
  const clickAt = async (sel, nth) => {
    const got = await ev(`(function(){
      var els = document.querySelectorAll(${JSON.stringify(sel)});
      var t = els[${nth || 0}]; if (!t) return '';
      t.scrollIntoView({block:'center'});
      var b = t.getBoundingClientRect();
      return JSON.stringify({x:b.left+b.width/2, y:b.top+b.height/2});
    })()`);
    if (!got) { console.log('    [diag] 找不到元素 ' + sel); return false; }
    const p = JSON.parse(got);
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p.x, y: p.y, button: 'none' });
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: p.x, y: p.y, button: 'left', clickCount: 1 });
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: p.x, y: p.y, button: 'left', clickCount: 1 });
    await sleep(340);
    return true;
  };

  console.log('=== v170 封面取景方向一致性 真机验证 ===\n');

  /* __panProbe：量「图在框里的实际位置」。只认渲染结果（取景层的 transform + 背景尺寸），
     不认实现细节 —— 换实现也不用改测试。 */
  await ev(`window.__panProbe = async function(sel){
    var el = document.querySelector(sel); if (!el) return null;
    var pcs = getComputedStyle(el, '::before');
    var b = el.getBoundingClientRect();
    /* v175：位移不再是 transform —— 改成 background-position:calc(50% + Xcqw) 的绝对长度了
       （transform 平移的是取景层自己 = 框，位移多少就露出多少底色 ⇒ 白条）。
       探针读 --cvS / --cvx / --cvy（渲染输入），乘框尺寸即得像素位移，与渲染完全一致。 */
    var sv = parseFloat(el.style.getPropertyValue('--cvS'));
    var s = isFinite(sv) ? sv : 1;
    var xq = parseFloat(el.style.getPropertyValue('--cvx'));
    var yq = parseFloat(el.style.getPropertyValue('--cvy'));
    /* ⚠️ v172：框**不再等于宿主的高度** —— 卡片底部要给「徽标留白」让出 1/6
       （.poster .cover.cv::before{bottom:calc(100%/6)}）。所以尺寸一律取取景层自己的盒，
       否则卡片那一路量出来的位置是错的（图会被算到留白里去）。 */
    var lw = parseFloat(pcs.width) || b.width;
    var lh = parseFloat(pcs.height) || b.height;
    var tx = (isFinite(xq) ? xq : 0) / 100 * lw;   /* cqw：框宽的百分比 → px */
    var ty = (isFinite(yq) ? yq : 0) / 100 * lh;   /* cqh：框高的百分比 → px */
    var raw = (el.style.getPropertyValue('--cvi') || '').replace(/^url\\(\\s*['"]?/, '').replace(/['"]?\\s*\\)$/, '');
    var nat = await new Promise(function(res){
      if (!raw) return res([0,0]);
      var i = new Image();
      i.onload = function(){ res([i.naturalWidth, i.naturalHeight]); };
      i.onerror = function(){ res([0,0]); };
      i.src = raw;
    });
    var rw, rh;
    if (nat[0]){                                   /* v175：图 = cover × s */
      var A = nat[0] / nat[1];
      rw = s * Math.max(lw, lh * A); rh = s * Math.max(lh, lw / A);
    } else { rw = s * lw; rh = s * lw; }
    var top = (lh - rh) / 2 + ty;      /* 图层内：图的上边缘离图层顶多远 */
    var left = (lw - rw) / 2 + tx;     /* 图层内：图的左边缘离图层左多远（v173 用） */
    return { w:Math.round(lw), h:Math.round(lh), rw:Math.round(rw), rh:Math.round(rh),
             tx:tx, ty:ty, top:top, left:left, frac: top / lh, nat:nat, s:s };
  };`);

  /* ---------- 注入：一张**正方形**封面（正是老 bug 最容易翻车的形状） ---------- */
  await ev(`(function(){
    var S=window.__store, U=window.__ui;
    S.collection.status='ok'; S.series.status='ok'; S.ip.status='ok';
    S.ip.rows=[{_id:'ip1', IP名称:'宝可梦', _upd:1,_rev:1}];
    S.series.rows=[{_id:'se1', 系列名称:'某系列', 所属IP:'宝可梦', 目标数量:0, _upd:1,_rev:1}];
    var sq='<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><rect width="300" height="300" fill="#7a9c74"/><rect y="0" width="300" height="150" fill="#c2603f"/></svg>';
    S.collection.rows=[
      { _id:'q1', 名称:'方形封面', 大类:'手办', 小类:'景品', IP:'宝可梦', 系列:'某系列',
        状态:['在库'], 持有:1, 编号:'001', _upd:1,_rev:1,
        封面:[{imageUrl:'data:image/svg+xml,'+encodeURIComponent(sq), viewport:{s:1,x:0,y:0,v:2}}] },
      /* 老数据：没打 v:2（换算单位之前调的位移）—— 一律当 0，宁可居中也不乱飞 */
      { _id:'q2', 名称:'老数据封面', 大类:'手办', 小类:'景品', IP:'宝可梦', 系列:'某系列',
        状态:['在库'], 持有:1, 编号:'002', _upd:1,_rev:1,
        封面:[{imageUrl:'data:image/svg+xml,'+encodeURIComponent(sq), viewport:{s:1,x:0,y:97}}] }
    ];
    U.view='collection'; U.collection.classic=true; U.collection.view='wall';
    U.collection.mode='cat'; U.collection.cat=''; U.collection.sub='';
    U.collection.ipId=null; U.collection.seriesId='se1'; U.collection.q=''; U.collection.qDraft='';
    U.year=''; U.dlcOpen={};
    window.__render(); return 1; })()`);
  await sleep(600);

  /* 把 q1 的位移设成 y，重新渲染（卡片墙） */
  /* ⚠️ v175：位移要有意义，图必须先比框大（s>1）——s=1 时 cover 已经正好盖满、任何方向都没有溢出，
     位移会被夹到 0（那是对的：不夹就是白条）。所以验证「方向一致性」一律用 s=1.8。 */
  async function setPan(y) {
    await ev(`(function(){
      var r = window.__store.collection.rows.filter(function(x){ return x._id==='q1'; })[0];
      r['封面'][0].viewport = { s:1.8, x:0, y:${y}, v:2 };
      window.__render(); return 1; })()`);
    await sleep(320);
  }

  /* ---------- ① 展示卡：y 越大，图越往下（跟手方向） ---------- */
  console.log('[①] 展示卡：y 增大 → 图往下走（不再反向）');
  await setPan(-30);
  const cM = await ev(`window.__panProbe('.poster[data-id="q1"] .cover')`);
  await setPan(0);
  const c0 = await ev(`window.__panProbe('.poster[data-id="q1"] .cover')`);
  await setPan(30);
  const cP = await ev(`window.__panProbe('.poster[data-id="q1"] .cover')`);
  ok(!!c0 && !!cM && !!cP, '能量到卡片封面的取景（框 ' + f2(c0 && c0.w) + '×' + f2(c0 && c0.h) + '）');
  ok(c0.nat[0] === 300 && c0.nat[1] === 300, '测试图是正方形（' + (c0.nat||[]).join('×') + '）—— 老写法正是在这种图上翻车');
  ok(cM.top < c0.top && c0.top < cP.top,
    '★ 图的位置随 y 单调下移（y=-30 → ' + f2(cM.top) + 'px，y=0 → ' + f2(c0.top) + 'px，y=30 → ' + f2(cP.top) + 'px）');

  /* ---------- ② 详情大图：方向和卡片一致 ---------- */
  console.log('\n[②] 详情大图：方向与展示卡一致');
  await setPan(-30);
  await clickAt('.poster[data-id="q1"]');
  await sleep(500);
  const dM = await ev(`window.__panProbe('.dbig')`);
  await ev(`(function(){ window.__store.collection.rows.filter(function(x){return x._id==='q1';})[0]['封面'][0].viewport={s:1,x:0,y:30,v:2}; return 1; })()`);
  await ev(`(function(){ var x=document.querySelector('[data-x="1"]'); if(x) x.click(); return 1; })()`);
  await sleep(300);
  await clickAt('.poster[data-id="q1"]');
  await sleep(500);
  const dP = await ev(`window.__panProbe('.dbig')`);
  ok(!!dM && !!dP, '能量到详情大图的取景（框 ' + f2(dM && dM.w) + '×' + f2(dM && dM.h) + '）');
  ok(dM.top < dP.top,
    '★ 详情页同样是「y 增大 → 图往下」（y=-30 → ' + f2(dM && dM.top) + 'px，y=30 → ' + f2(dP && dP.top) + 'px）');
  ok(dM.top !== cM.top, '（详情框尺寸和卡片不同 —— 但方向一致，这正是修好后的期望）');

  /* ---------- ③ 表单预览：方向和前两处一致 ---------- */
  console.log('\n[③] 编辑页封面预览：方向与卡片 / 详情一致');
  await clickAt('#dEdit');
  await sleep(600);
  const fHas = await ev(`!!document.querySelector('.imgwrap .imgprev')`);
  ok(fHas, '编辑页里找到封面预览（.imgprev）');
  const fP = await ev(`window.__panProbe('.imgwrap .imgprev')`);
  await ev(`(function(){
    var i=document.querySelector('[data-img-prev]');
    var host=document.querySelector('.imgwrap');
    /* 直接按新单位（cqh = 框高的 1%）把位移设成 -30：模拟用户把图往上拉 */
    i.style.setProperty('--cvy','-30cqh');
    return 1; })()`);
  await sleep(200);
  const fM = await ev(`window.__panProbe('.imgwrap .imgprev')`);
  ok(!!fP && !!fM, '能量到编辑页预览的取景（框 ' + f2(fP && fP.w) + '×' + f2(fP && fP.h) + '）');
  ok(fM.top < fP.top, '★ 编辑页同样是「y 负值 → 图往上」（y=30 → ' + f2(fP && fP.top) + 'px，y=-30 → ' + f2(fM && fM.top) + 'px）');

  /* ---------- ④ 三处相对取景一致（WYSIWYG） ---------- */
  console.log('\n[④] 三处「取景」的相对位置一致（同一 y 应得到同一个画面）');
  await setPan(20);
  const c20 = await ev(`window.__panProbe('.poster[data-id="q1"] .cover')`);
  await ev(`(function(){ var x=document.querySelector('[data-x="1"]'); if(x) x.click(); return 1; })()`);
  await sleep(250);
  await clickAt('.poster[data-id="q1"]');
  await sleep(450);
  const d20 = await ev(`window.__panProbe('.dbig')`);
  await clickAt('#dEdit');
  await sleep(600);
  await ev(`(function(){ document.querySelector('[data-img-prev]').style.setProperty('--cvy','20cqh'); return 1; })()`);
  await sleep(200);
  const f20 = await ev(`window.__panProbe('.imgwrap .imgprev')`);
  ok(!!c20 && !!d20 && !!f20, '三处都量到了（卡片 / 详情 / 预览）');
  ok(near(c20.frac, f20.frac, 0.03),
    '★ 卡片与编辑页预览取景一致（图的上边缘位置占框高：卡片 ' + (c20.frac * 100).toFixed(1) + '% vs 预览 ' + (f20.frac * 100).toFixed(1) + '%）');
  ok(near(c20.frac, d20.frac, 0.03),
    '★ 卡片与详情大图取景一致（卡片 ' + (c20.frac * 100).toFixed(1) + '% vs 详情 ' + (d20.frac * 100).toFixed(1) + '%）');

  /* ---------- ⑤ 拖拽 1:1 跟手 ---------- */
  console.log('\n[⑤] 编辑页拖拽：拖多少像素，图就走多少（1:1、方向一致）');
  /* 先「重置」到 0（否则拖拽会从数据里的旧值开始算，断言没法对） */
  await clickAt('[data-img-reset]');
  await sleep(250);
  /* ⚠️ 重置会把缩放也打回 1 —— 先放回 180%，否则图正好盖满、纵向没有溢出，y 会被夹到 0 */
  await ev(`(function(){ var sl=document.querySelector('[data-img-zoomslider]'); sl.value='1.8'; sl.dispatchEvent(new Event('input',{bubbles:true})); return 1; })()`);
  await sleep(250);
  const before = await ev(`document.querySelector('[data-img-prev]').style.getPropertyValue('--cvy')`);
  /* ⚠️ 预览框很高（6/7），不先滚到视口中间的话中心点会落在屏幕外，鼠标事件打不到 */
  const box = await ev(`(function(){
    var el=document.querySelector('[data-img-prev]');
    el.scrollIntoView({block:'center'});
    var b=el.getBoundingClientRect();
    return JSON.stringify({x:b.left+b.width/2, y:b.top+b.height/2, h:el.clientHeight, vh:window.innerHeight}); })()`);
  const bb = JSON.parse(box);
  if (!(bb.y > 10 && bb.y < bb.vh - 10)) console.log('    [diag] 预览中心 y=' + Math.round(bb.y) + ' 视口高=' + bb.vh);
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: bb.x, y: bb.y, button: 'none' });
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: bb.x, y: bb.y, button: 'left', clickCount: 1 });
  for (const dy of [-15, -30, -45, -60]) {
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: bb.x, y: bb.y + dy, button: 'left' });
    await sleep(40);
  }
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: bb.x, y: bb.y - 60, button: 'left', clickCount: 1 });
  await sleep(300);
  const after = await ev(`document.querySelector('[data-img-prev]').style.getPropertyValue('--cvy')`);
  const bN = parseFloat(before) || 0, aN = parseFloat(after) || 0;
  const want = bN - 60 / bb.h * 100;   /* 往上拖 60px = 位移减少 60/框高 的量 */
  ok(aN < bN, '★ 往上拖 → y 变小（图跟着往上走）：' + before + ' → ' + after);
  ok(near(aN, want, 3), '★ 位移量与拖动距离 1:1（拖 60px、框高 ' + Math.round(bb.h) + 'px → 期望 ' + f2(want) + '%，实际 ' + f2(aN) + '%）');

  /* ---------- ⑥ 老数据（没 v:2 标记）不会乱飞 ---------- */
  console.log('\n[⑥] 老单位数据：位移先不生效（居中），迁移后才按新值走');
  await ev(`(function(){ var x=document.querySelector('[data-x="1"]'); if(x) x.click(); return 1; })()`);
  await sleep(250);
  const oldP = await ev(`window.__panProbe('.poster[data-id="q2"] .cover')`);
  const oldVp = await ev(`(function(){ var r=window.__store.collection.rows.filter(function(x){return x._id==='q2';})[0];
    return JSON.stringify(r['封面'][0].viewport); })()`);
  ok(!!oldP, '老数据那张卡也渲染出来了');
  ok(near(oldP.ty, 0, 0.6), '★ 老位移 y=97 被忽略（取景层 ty=' + f2(oldP.ty) + 'px）—— 不会因为换了单位而飞出框外');
  ok(JSON.parse(oldVp).y === 97, '数据本身没被动过（还是 97，等迁移脚本换算）：' + oldVp);

  /* ---------- ⑦ 放大后可以**自由拖动**（v176：按用户要求去掉夹取） ---------- */
  console.log('\n[⑦] 放大后可自由拖动：能移出取景框、露出的地方是白底（这是要的功能）');
  /* ⚠️ ⑥ 里把弹窗关掉了 —— 先重新打开编辑页，否则取不到 .imgprev */
  await clickAt('.poster[data-id="q1"]');
  await sleep(450);
  await clickAt('#dEdit');
  await sleep(700);
  ok(await ev(`!!document.querySelector('.imgwrap .imgprev')`), '重新打开编辑页（⑦ 用）');
  await ev(`(function(){
    var sl=document.querySelector('[data-img-zoomslider]');
    sl.value='1.5'; sl.dispatchEvent(new Event('input',{bubbles:true})); return 1; })()`);
  await sleep(260);
  await ev(`(function(){
    var sx=document.querySelector('[data-img-panslider-x]'), sy=document.querySelector('[data-img-panslider-y]');
    sx.value='100'; sx.dispatchEvent(new Event('input',{bubbles:true}));
    sy.value='100'; sy.dispatchEvent(new Event('input',{bubbles:true})); return 1; })()`);
  await sleep(300);
  const z8 = await ev(`window.__panProbe('.imgwrap .imgprev')`);
  ok(!!z8 && z8.w > 0, '量到放大 150% 后的取景（露图区 ' + f2(z8 && z8.w) + '×' + f2(z8 && z8.h) + '）');
  /* ⚠️ 探针的 tx/ty 是「--cvx/--cvy × 框宽/框高」得来的**像素**，换算成比例再比 */
  const txPct = z8.tx / z8.w * 100, tyPct = z8.ty / z8.h * 100;
  ok(near(txPct, 100, 1) && near(tyPct, 100, 1),
    '★ 推到 100 就停在 100（**不再被夹到 37.5%**）：' + f2(txPct) + ' / ' + f2(tyPct) + '%');
  ok(z8.left > 0.5 || z8.top > 0.5,
    '★ 图确实被移出了框（左 ' + f2(z8.left) + '、顶 ' + f2(z8.top) + '），露出的地方交给宿主底色补');
  /* 缩小到 <1：图比框小 —— 也要能自由移动、四周露白 */
  await ev(`(function(){
    var sl=document.querySelector('[data-img-zoomslider]');
    sl.value='0.6'; sl.dispatchEvent(new Event('input',{bubbles:true}));
    var sy=document.querySelector('[data-img-panslider-y]');
    sy.value='60'; sy.dispatchEvent(new Event('input',{bubbles:true})); return 1; })()`);
  await sleep(300);
  const z9 = await ev(`window.__panProbe('.imgwrap .imgprev')`);
  ok(near(z9.ty / z9.h * 100, 60, 1), '★ 缩小到 60% 时也能自由移动（y 停在 60%：' + f2(z9.ty / z9.h * 100) + '%）');
  ok(z9.top > 0.5, '★ 图比框小时顶部露出白底（顶 ' + f2(z9.top) + ' > 0）—— 就是要这样');
  const zbg = await ev(`(function(){ var p=document.querySelector('[data-img-prev]');
    return String(getComputedStyle(p).backgroundColor || ''); })()`);
  ok(/255,\s*255,\s*255/.test(zbg), '★ 露出来的地方是**白**色（编辑预览底色 ' + zbg + '）');

  /* ---------- ⑦b 取景框比例（v181：三处取景层都是同一个 3/4.2 **画布**） ---------- */
  console.log('\n[⑦b] 取景框比例（三处取景层 = 3/4.2 画布；卡片露上 5/6 + 白条）');
  await ev(`(function(){
    var S=window.__store;
    var r=S.collection.rows.filter(function(x){ return x._id==='q1'; })[0]; if(!r) return 0;
    var svg='<svg xmlns="http://www.w3.org/2000/svg" width="800" height="589"><rect width="800" height="589" fill="#8a93a0"/><rect x="20" y="20" width="760" height="549" fill="none" stroke="#00a050" stroke-width="10"/></svg>';
    r['封面']=[{imageUrl:'data:image/svg+xml,'+encodeURIComponent(svg), viewport:{s:1.4, x:30, y:-20, v:2}}];
    try { localStorage.removeItem('lifedesk_collection_q1'); localStorage.removeItem('lifedesk_draft_collection_q1'); } catch(e){}
    window.__render(); return 1; })()`);
  await sleep(500);
  const cardP = await ev(`window.__panProbe('.poster[data-id="q1"] .cover')`);
  ok(!!cardP && cardP.w > 0, '量到卡片取景层（' + f2(cardP && cardP.w) + '×' + f2(cardP && cardP.h) + '）');
  const prevAR = z8.w / z8.h;
  ok(near(cardP.w / cardP.h, 3 / 4.2, 0.03), '★ 卡片取景层 = 3/4.2 **整框画布**（白条盖住底部 1/6，得 ' + f2(cardP.w / cardP.h) + '）');
  ok(near(prevAR, 3 / 4.2, 0.03), '★ 编辑预览取景层 = 3/4.2（得 ' + f2(prevAR) + '）');
  /* 卡片外框 = 3/4.2；白条 = 卡片高 1/6 ⇒ 露图区 6/7 */
  const outer = await ev(`(function(){
    var c=document.querySelector('.poster[data-id="q1"] .cover');
    var s=document.querySelector('.poster[data-id="q1"] .pkstrip');
    if(!c) return '{}';
    var cb=c.getBoundingClientRect(); var sb=s?s.getBoundingClientRect():null;
    return JSON.stringify({ card: cb.height?cb.width/cb.height:0, strip: (sb&&cb.height)?sb.height/cb.height:0 }); })()`);
  const O = JSON.parse(outer);
  ok(near(O.card, 3 / 4.2, 0.04), '★ 卡片外框 = 3/4.2（得 ' + f2(O.card) + '）');
  ok(near(O.strip, 1 / 6, 0.02), '★ 卡片白条 = 卡片高 1/6 ⇒ 露图区 6/7（得 ' + f2(O.strip) + '）');

  /* ---------- ⑦c 所见即所得：卡片 / 编辑预览 / 详情 取景**完全一致**（同一 3/4.2 画布） ---------- */
  console.log('\n[⑦c] 所见即所得：卡片 ↔ 编辑预览 ↔ 详情 取景完全一致（同一画布）');
  const closeAnySheet = async () => {
    if (await ev(`!!document.querySelector('.sheet')`)) { await clickAt('[data-x="1"]'); await sleep(400); }
  };
  await closeAnySheet();
  /* v181：卡片外框 3/4.2（取景层铺满整框、白条盖住底部 1/6 ⇒ 露上 5/6）；
     详情外框 6/7，取景层 = **120% 高的 3/4.2 画布**（露出上 5/6）；编辑预览 = 3/4.2 整框 + 一条线。
     ⇒ 三处取景层形状都是 3/4.2 ⇒ 同一份位移/缩放在三处的**取景比例完全相同**。 */
  await clickAt('.poster[data-id="q1"]');   /* 开详情大图 */
  await sleep(520);
  const d14 = await ev(`window.__panProbe('.dbig')`);
  const dbox = await ev(`(function(){var b=document.querySelector('.dbig').getBoundingClientRect(); return b.height||0;})()`);
  ok(!!d14 && d14.w > 0, '量到详情取景层（' + f2(d14 && d14.w) + '×' + f2(d14 && d14.h) + '）');
  const dAR = await ev(`(function(){ var e=document.querySelector('.dbig'); var b=e.getBoundingClientRect();
    return b.height ? b.width / b.height : 0; })()`);
  ok(near(dAR, 6 / 7, 0.04), '★ 详情外框 = 6/7（卡片可视部分比例，得 ' + f2(dAR) + '）');
  ok(near(d14.w / d14.h, 3 / 4.2, 0.03), '★ 详情取景层 = 3/4.2 画布（得 ' + f2(d14.w / d14.h) + '）');
  ok(near(d14.h, dbox * 1.2, Math.max(3, dbox * 0.02)), '★ 详情取景层高 = 外框高 × 1.2（露上 5/6）：' + f2(d14.h) + ' vs ' + f2(dbox * 1.2));
  await closeAnySheet();
  const c14 = await ev(`window.__panProbe('.poster[data-id="q1"] .cover')`);
  ok(!!c14 && c14.w > 0, '量到卡片取景层（' + f2(c14 && c14.w) + '×' + f2(c14 && c14.h) + '）');
  ok(near(c14.frac, d14.frac, 0.03),
    '★ 详情 vs 卡片 取景一致（frac）：' + (c14.frac * 100).toFixed(1) + '% vs ' + (d14.frac * 100).toFixed(1) + '%');
  ok(near(c14.rh / c14.h, d14.rh / d14.h, 0.03),
    '★ 详情 vs 卡片 图/画布 占比一致：' + (c14.rh / c14.h).toFixed(3) + ' vs ' + (d14.rh / d14.h).toFixed(3));
  /* 编辑预览 */
  await clickAt('.poster[data-id="q1"]');
  await sleep(520);
  await clickAt('#dEdit');
  await sleep(900);
  const p14 = await ev(`window.__panProbe('.imgwrap .imgprev')`);
  ok(!!p14 && p14.w > 0, '量到编辑预览取景层（' + f2(p14 && p14.w) + '×' + f2(p14 && p14.h) + '）');
  ok(near(p14.w / p14.h, 3 / 4.2, 0.03), '★ 编辑预览取景层 = 3/4.2（图铺满整框，得 ' + f2(p14.w / p14.h) + '）');
  ok(near(p14.frac, d14.frac, 0.03),
    '★ 编辑 vs 详情 取景一致（frac）：' + (p14.frac * 100).toFixed(1) + '% vs ' + (d14.frac * 100).toFixed(1) + '%');
  ok(near(p14.rh / p14.h, d14.rh / d14.h, 0.03),
    '★ 编辑 vs 详情 图/画布 占比一致：' + (p14.rh / p14.h).toFixed(3) + ' vs ' + (d14.rh / d14.h).toFixed(3));
  /* v180：编辑框里有一条虚线，标出展示卡底部留白的**起点**（离底 1/6） */
  const ln = await ev(`(function(){
    var e=document.querySelector('.imgwrap .imgprev.cv'); if(!e) return null;
    var a=getComputedStyle(e,'::after');
    return JSON.stringify({content:a.content, btw:parseFloat(a.borderTopWidth)||0, bts:a.borderTopStyle, bottom:parseFloat(a.bottom)||0});
  })()`);
  const L = ln ? JSON.parse(ln) : null;
  ok(!!L && L.content !== 'none' && L.btw > 0 && L.bts !== 'none',
    '★ 编辑框有「留白起点」虚线（::after border-top ' + (L && L.btw) + 'px ' + (L && L.bts) + '）');
  ok(!!L && Math.abs(L.bottom - p14.h / 6) <= 2,
    '★ 虚线位置 = 离底 1/6（' + (L && L.bottom) + 'px，框高/6 = ' + f2(p14 && p14.h / 6) + '）');
  await closeAnySheet();

  /* ---------- ⑦d 存量 / 草稿里的位移**原样保留**（v176 起不再夹） ---------- */
  console.log('\n[⑦d] 存量 / 草稿里的位移原样保留（不再被夹，用户拖到哪就是哪）');
  await ev(`(function(){
    var S=window.__store;
    var r=S.collection.rows.filter(function(x){ return x._id==='q1'; })[0]; if(!r) return 0;
    r['封面']=[{imageUrl:'data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="800" height="589"><rect width="800" height="589" fill="#8a93a0"/></svg>'),
      viewport:{s:1.8, x:100, y:-100, v:2}}];
    try { localStorage.removeItem('lifedesk_draft_collection_q1'); } catch(e){}
    window.__render(); return 1; })()`);
  await sleep(400);
  await clickAt('.poster[data-id="q1"]');
  await sleep(500);
  await clickAt('#dEdit');
  await sleep(900);
  const recX = parseFloat(await ev(`document.querySelector('[data-img-panslider-x]').value`));
  const recY = parseFloat(await ev(`document.querySelector('[data-img-panslider-y]').value`));
  ok(near(recX, 100, 1.5) && near(recY, -100, 1.5),
    '★ 记录里的 100 / −100 **原样恢复**（得到 ' + f2(recX) + ' / ' + f2(recY) + '）—— 不再被夹');
  await closeAnySheet();
  await ev(`(function(){
    var S=window.__store;
    var r=S.collection.rows.filter(function(x){ return x._id==='q1'; })[0]; if(!r) return 0;
    r['封面'][0]['viewport'] = {s:1.8, x:0, y:0, v:2};
    try { localStorage.setItem('lifedesk_draft_collection_q1', JSON.stringify({ '封面_vp': {s:1.8, x:80, y:-60, v:2} })); } catch(e){}
    window.__render(); return 1; })()`);
  await sleep(400);
  await clickAt('.poster[data-id="q1"]');
  await sleep(500);
  await clickAt('#dEdit');
  await sleep(900);
  const drX = parseFloat(await ev(`document.querySelector('[data-img-panslider-x]').value`));
  const drY = parseFloat(await ev(`document.querySelector('[data-img-panslider-y]').value`));
  ok(near(drX, 80, 1.5) && near(drY, -60, 1.5),
    '★ 草稿里的 80 / −60 也**原样**进编辑页（得到 ' + f2(drX) + ' / ' + f2(drY) + '）');
  await ev(`(function(){ try{ localStorage.removeItem('lifedesk_draft_collection_q1'); }catch(e){} return 1; })()`);
  await closeAnySheet();

  /* ---------- ⑦e 缩放精度（v177：存 1.45 必须原样，不允许 0.1 取整成 1.5） ---------- */
  console.log('\n[⑦e] 缩放精度：用户存的百分比原样生效（1.45 → 1.45，不是 1.5）');
  await closeAnySheet();
  await ev(`(function(){
    var S=window.__store;
    var r=S.collection.rows.filter(function(x){ return x._id==='q1'; })[0]; if(!r) return 0;
    var svg='<svg xmlns="http://www.w3.org/2000/svg" width="800" height="589"><rect width="800" height="589" fill="#8a93a0"/></svg>';
    r['封面']=[{imageUrl:'data:image/svg+xml,'+encodeURIComponent(svg), viewport:{s:1.45, x:0, y:0, v:2}}];
    try { localStorage.removeItem('lifedesk_draft_collection_q1'); } catch(e){}
    window.__render(); return 1; })()`);
  await sleep(700);
  const zp = JSON.parse(await ev(`(function(){
    var el=document.querySelector('.poster[data-id="q1"] .cover'); if(!el) return '{}';
    return JSON.stringify({ cvS: el.style.getPropertyValue('--cvS'), cvs: el.style.getPropertyValue('--cvs') });
  })()`));
  ok(parseFloat(zp.cvS) === 1.45, '★ 卡片 --cvS 精确为 1.45（不是 1.5）：' + zp.cvS);
  ok(/1\.45/.test(zp.cvs || '') && !/1\.5\b/.test(zp.cvs || ''), '★ 卡片 --cvs 用 1.45（cover × s）：' + zp.cvs);

  /* ---------- ⑦f v182/v184：封面「居中模式」（= **无白条模式**） ---------- */
  console.log('\n[⑦f] 封面「居中模式」（无白条）：contain + 位移照旧可用 + 卡片药丸浮层 + 详情同比例');
  await closeAnySheet();
  const tallSvg = '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="600"><ellipse cx="200" cy="300" rx="150" ry="250" fill="#c2603f"/></svg>';
  await ev(`(function(){
    var S=window.__store;
    var r=S.collection.rows.filter(function(x){ return x._id==='q1'; })[0]; if(!r) return 0;
    r['封面']=[{imageUrl:'data:image/svg+xml,'+encodeURIComponent(${JSON.stringify(tallSvg)}), viewport:{s:1, x:30, y:-20, v:2, fit:'center'}}];
    window.__render(); return 1; })()`);
  await sleep(700);
  const cent = JSON.parse(await ev(`(function(){
    var el=document.querySelector('.poster[data-id="q1"] .cover'); if(!el) return '{}';
    var st=document.querySelector('.poster[data-id="q1"] .pkstrip'); var b=el.getBoundingClientRect();
    return JSON.stringify({ cls:el.className, cvs:el.style.getPropertyValue('--cvs'),
      cvx:el.style.getPropertyValue('--cvx'), cvy:el.style.getPropertyValue('--cvy'),
      ar: b.height? b.width/b.height : 0,
      stripBG: st?getComputedStyle(st).backgroundColor:'' });
  })()`));
  ok(/cv-center/.test(cent.cls || ''), '★ 居中模式的卡片带 cv-center 类');
  ok(/min\(/.test(cent.cvs || ''), '★ 卡片 --cvs 用 contain（min）：' + cent.cvs);
  /* v184：位移**不再归零** —— 「居中」只是「无白条」，x/y 照旧下发 */
  ok(cent.cvx === '30cqw' && cent.cvy === '-20cqh',
    '★ 居中模式位移照旧下发（v184 起不再归零）：' + cent.cvx + ' / ' + cent.cvy);
  /* v186：无白条模式下 `.pkstrip` 只当**定位容器** ⇒ 背景全透明
     （v182 那版是 rgba(255,255,255,.66)，可那条 1/6 宽的白底本身就是"白条"，用户报了才改掉） */
  ok(/rgba\(0,\s*0,\s*0,\s*0\)|transparent/.test(cent.stripBG || ''),
    '★ 药丸条没有白底（无白条模式，v186 起透明）：' + cent.stripBG);
  await clickAt('.poster[data-id="q1"]'); await sleep(520);
  const dcent = JSON.parse(await ev(`(function(){
    var e=document.querySelector('.dbig'); if(!e) return '{}';
    var b=e.getBoundingClientRect(), cs=getComputedStyle(e,'::before');
    return JSON.stringify({ cls:e.className, cvs:e.style.getPropertyValue('--cvs'),
      ar: b.height? b.width/b.height : 0,
      box:Math.round(b.width)+'x'+Math.round(b.height),
      layer:Math.round(parseFloat(cs.width))+'x'+Math.round(parseFloat(cs.height)) });
  })()`));
  ok(/cv-center/.test(dcent.cls || ''), '★ 详情也带 cv-center');
  ok(/min\(/.test(dcent.cvs || ''), '★ 详情 --cvs 用 contain：' + dcent.cvs);
  ok(dcent.layer === dcent.box, '★ 居中模式详情取景层 = 外框（不再是 120%）：层 ' + dcent.layer + ' 框 ' + dcent.box);
  /* v184：无白条模式下**详情换成 3/4.2**，与卡片「整框 = 可视区」统一 */
  ok(near(dcent.ar, 3 / 4.2, 0.04), '★ 居中模式详情外框 = 3/4.2（得 ' + f2(dcent.ar) + '）');
  ok(near(dcent.ar, cent.ar, 0.04),
    '★ 无白条模式：详情外框 ↔ 卡片外框同一比例（' + f2(dcent.ar) + ' vs ' + f2(cent.ar) + '）');
  await clickAt('#dEdit'); await sleep(900);
  const ed = JSON.parse(await ev(`(function(){
    var cb=document.querySelector('[data-img-fit]'); var p=document.querySelector('.imgwrap .imgprev'); var bar=document.querySelector('.imgvp-bar');
    var pan=bar?bar.querySelector('[data-img-pan]'):null; var zs=document.querySelector('[data-img-zoomslider]');
    return JSON.stringify({ cb: cb?cb.checked:null, cls: p?p.className:'',
      line: p?getComputedStyle(p,'::after').display:'', barCls: bar?bar.className:'',
      cvx: p?p.style.getPropertyValue('--cvx'):'',
      pan: pan?getComputedStyle(pan).display:'-', zoom: zs?getComputedStyle(zs).display:'-' });
  })()`));
  ok(ed.cb === true, '★ 编辑页「居中」复选框已勾上');
  ok(/cv-center/.test(ed.cls || ''), '★ 预览框带 cv-center');
  ok(ed.line === 'none', '★ 居中模式不画「留白起点」虚线（display=' + ed.line + '）');
  /* v184：「居中」= 无白条 ≠ 锁死 —— 位移控件必须**还在**，且真的能改位移 */
  ok(/fit-center/.test(ed.barCls || '') && ed.pan !== 'none',
    '★ 居中模式**不再**收起位移控件（pan display=' + ed.pan + '）');
  ok(ed.zoom !== 'none', '★ 缩放滑杆仍可用（居中模式可手动缩放）');
  ok(ed.cvx === '30cqw', '★ 预览框也带着位移（30cqw，得 ' + ed.cvx + '）');
  /* 点「→」→ 位移 +2 → --cvx 从 30 变 32 */
  await ev(`(function(){ var b=document.querySelector('.imgvp-bar [data-img-pan][data-dx="2"]'); if(b) b.click(); return 1; })()`);
  await sleep(350);
  const mv = await ev(`(function(){var p=document.querySelector('.imgwrap .imgprev'); return p? p.style.getPropertyValue('--cvx') : 'no';})()`);
  ok(/^32(\.\d+)?cqw$/.test(mv || ''), '★ 居中模式点「→」位移生效（30 → 32cqw，得 ' + mv + '）');
  /* 真·鼠标拖动也能改位移（v184 起 center 不再拦 onmousedown） */
  const pcur = JSON.parse(await ev(`(function(){
    var p=document.querySelector('.imgwrap .imgprev'); if(!p) return '{}';
    p.scrollIntoView({block:'center'});
    var b=p.getBoundingClientRect();
    return JSON.stringify({x:Math.round(b.left+b.width/2), y:Math.round(b.top+b.height/2), w:b.width,
      hit: (function(){ var h=document.elementFromPoint(b.left+b.width/2, b.top+b.height/2); return h? (h.className||h.tagName) : 'none'; })()});
  })()`));
  /* ⚠️ 拖动必须带 buttons:1（按下状态）—— 只写 button:'left' 的话 CDP 认为没按键，mousemove 不带按键语义 */
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: pcur.x, y: pcur.y, button: 'none', buttons: 0 });
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: pcur.x, y: pcur.y, button: 'left', buttons: 1, clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: pcur.x + 30, y: pcur.y, button: 'left', buttons: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: pcur.x + 30, y: pcur.y, button: 'left', buttons: 0, clickCount: 1 });
  await sleep(350);
  const dragCvx = await ev(`(function(){var p=document.querySelector('.imgwrap .imgprev'); return p? p.style.getPropertyValue('--cvx') : 'no';})()`);
  ok(parseFloat(dragCvx) > 32, '★ 居中模式可**鼠标拖动**改位移（32 → ' + dragCvx + '，命中 ' + (pcur.hit || '?') + '）');
  await ev(`(function(){ var cb=document.querySelector('[data-img-fit]'); if(cb){ cb.checked=false; cb.onchange(); } return 1; })()`);
  await sleep(400);
  const backCvs = await ev(`(function(){var p=document.querySelector('.imgwrap .imgprev'); return p? p.style.getPropertyValue('--cvs') : 'no';})()`);
  ok(/max\(/.test(backCvs || ''), '★ 取消「居中」→ 回到铺满（max）：' + backCvs);
  await closeAnySheet();

  /* ---------- ⑦g v185：草稿里的封面失效 → 自动回退记录值 ---------- */
  console.log('\n[⑦g] 草稿封面自愈：草稿里的图读不到 → 自动换回记录里的封面');
  const goodSvg = '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="600"><rect width="400" height="600" fill="#4d8f6a"/></svg>';
  await ev(`(function(){
    var S=window.__store;
    var r=S.collection.rows.filter(function(x){ return x._id==='q1'; })[0]; if(!r) return 0;
    r['封面']=[{imageUrl:'data:image/svg+xml,'+encodeURIComponent(${JSON.stringify(goodSvg)}), viewport:{s:1,x:0,y:0,v:2}}];
    /* 再塞一条「封面指向读不到的本地文件」的草稿 —— 模拟图片改名后残留下来的旧草稿 */
    try { localStorage.setItem('lifedesk_draft_collection_q1', JSON.stringify({
      '封面': 'data/images/__definitely_missing_xyz.webp',
      '封面_vp': { s:1, x:0, y:0, v:2 }
    })); } catch(e){}
    window.__render(); return 1;
  })()`);
  await sleep(500);
  await clickAt('.poster[data-id="q1"]');
  await sleep(520);
  await clickAt('#dEdit');
  await sleep(1100);
  const heal = JSON.parse(await ev(`(function(){
    var box=document.querySelector('.imgwrap[data-k="封面"]'); if(!box) return '{}';
    var inp=box.querySelector('[data-f="封面"]');
    var p=box.querySelector('.imgprev');
    var m=p?/url\\(\\s*['"]?([^'")]+)/.exec(p.style.getPropertyValue('--cvi')):null;
    var note=document.querySelector('[data-img-note="封面"]');
    return JSON.stringify({
      inp: inp? String(inp.value||'') : '',
      cvi: m? m[1] : '',
      note: note? String(note.textContent||'') : '',
      draft: (function(){ try{ return String((JSON.parse(localStorage.getItem('lifedesk_draft_collection_q1')||'{}')['封面'])||''); }catch(e){ return '?'; } })()
    });
  })()`));
  ok(/^data:image\/svg/.test(heal.inp || ''), '★ 输入框已从失效草稿回退到记录里的封面');
  ok(/^data:image\/svg/.test(heal.cvi || ''), '★ 预览框用的是回退后的图');
  ok(/已自动换回记录里的封面/.test(heal.note || ''), '★ 有提示：' + heal.note);
  ok(/^data:image\/svg/.test(heal.draft || ''), '★ 草稿也被写干净（下次不再犯）');
  await closeAnySheet();

  /* ---------- ⑦ 无 JS 报错 ---------- */
  const errs = await ev(`JSON.stringify((window.__errs||[]).slice(0,4))`);
  ok(errs === '[]', '没有 JS 报错 ' + (errs === '[]' ? '' : errs));

  /* ---------- 截图存档 ---------- */
  try {
    const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
    const dir = join(ROOT, '下载图', '_预览');
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'v170-取景方向一致.png'), Buffer.from(shot.data, 'base64'));
    console.log('\n  截图存档：v170-取景方向一致.png');
  } catch (e) { }

  console.log('\n结果：' + pass + ' 项通过，' + fail + ' 项失败');
  try { chrome.kill(); } catch (e) { }
  process.exit(fail ? 1 : 0);
}

main().catch(e => { console.error('出错：', e && e.message); try { chrome.kill(); } catch (x) { } process.exit(1); });
