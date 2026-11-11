/* ============================================================
 * e2e_batch_cover_cdp.mjs —— v178b：批量编辑「封面百分比」真机验证
 * ------------------------------------------------------------
 * 用户原话：「批量编辑里面增加一个封面百分比，这样有一些微调的，我也可以快速调整了。」
 *
 * 要点：批量编辑面板新增「封面百分比」字段（勾选 + 填数字，如 60 = 60%）。
 *   - 只改缩放 s，**保留每行已有的 x/y 位置**；
 *   - 无 viewport 的行用默认位置（x=0,y=0）补一个；
 *   - 范围 30–180%，超范围 / 非数字一律拒绝（不动数据）。
 *
 * ⚠️ app.js 是 IIFE，内部函数不是全局 → 一律走真实 UI（进批量模式 → 点卡片 → 点「批量编辑」）。
 * 用法：node tools/e2e_batch_cover_cdp.mjs
 * ============================================================ */

import { spawn } from 'node:child_process';
import { writeFileSync, readFileSync, mkdirSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
const PORT = 9357;
const CHROME = process.env.CHROME_BIN ||
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

const SITE = join(tmpdir(), 'ld-e2e-batch');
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
process.on('unhandledRejection', function () {});
const profile = join(tmpdir(), 'ld-e2e-batch-prof-' + Date.now());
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
  await send('Emulation.setDeviceMetricsOverride', {
    width: 1200, height: 900, deviceScaleFactor: 1, mobile: false,
  });
  await send('Page.addScriptToEvaluateOnNewDocument', {
    source: 'window.__errs=[];window.addEventListener("error",function(e){var s=String(e.message||e.error); if(e.error&&e.error.stack){s+=" || "+String(e.error.stack).split("\\n").slice(0,4).join(" ~~ ");} window.__errs.push(s);});',
  });
  const SRC = 'file:///' + join(SITE, 'index.html').replace(/\\/g, '/');
  await send('Page.navigate', { url: SRC });
  await sleep(3200);

  const diag = await send('Runtime.evaluate', {
    expression: 'JSON.stringify({store:typeof window.__store, errs:window.__errs||[]})', returnByValue: true,
  });
  const D = JSON.parse(diag.result.value || '{}');
  if (D.store !== 'object') throw new Error('app 没启动；页面错误 ' + JSON.stringify(D.errs));

  const ev = async (expr) => {
    const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) return '__EXC__:' + JSON.stringify(r.exceptionDetails.exception && r.exceptionDetails.exception.description || r.exceptionDetails.text);
    return r.result ? r.result.value : null;
  };
  const clickAt = async (sel, nth) => {
    /* 底部 .toast 浮层会盖住批量操作条按钮 → 让它「不吃点击」但**保留节点**
       （删节点会让 app 缓存的 toast 引用失效、toast()/hideToast() 抛错并打断 render）。 */
    await ev(`(function(){ document.querySelectorAll('.toast').forEach(function(t){ t.style.pointerEvents='none'; }); return 1; })()`);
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

  console.log('=== v178b 批量编辑「封面百分比」 真机验证 ===\n');

  /* ---------- 注入：三条藏品，封面各不相同 ---------- */
  await ev(`(function(){
    var S=window.__store, U=window.__ui;
    S.collection.status='ok'; S.series.status='ok'; S.ip.status='ok';
    S.ip.rows=[{_id:'ip1', IP名称:'宝可梦', _upd:1,_rev:1}];
    S.series.rows=[{_id:'se1', 系列名称:'某系列', 所属IP:'宝可梦', 目标数量:0, _upd:1,_rev:1}];
    var im='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="420"><rect width="300" height="420" fill="#8a93a0"/></svg>');
    S.collection.rows=[
      { _id:'b1', 名称:'甲', 大类:'手办', 小类:'景品', IP:'宝可梦', 系列:'某系列', 状态:['在库'], 持有:1,
        _upd:1,_rev:1, 封面:[{imageUrl:im, viewport:{s:0.6,x:0,y:8.428571428571429,v:2}}] },
      { _id:'b2', 名称:'乙', 大类:'手办', 小类:'景品', IP:'宝可梦', 系列:'某系列', 状态:['在库'], 持有:2,
        _upd:1,_rev:1, 封面:[{imageUrl:im, viewport:{s:1.2,x:15,y:-7,v:2}}] },
      { _id:'b3', 名称:'丙', 大类:'手办', 小类:'景品', IP:'宝可梦', 系列:'某系列', 状态:['在库'], 持有:1,
        _upd:1,_rev:1, 封面:[{imageUrl:im}] }
    ];
    U.view='collection'; U.collection.classic=true; U.collection.view='wall';
    U.collection.mode='cat'; U.collection.cat=''; U.collection.sub='';
    U.collection.ipId=null; U.collection.seriesId='se1'; U.collection.q=''; U.collection.qDraft='';
    U.collection.selMode=false; U.collection.sel={};
    U.year=''; U.dlcOpen={};
    window.__render(); return 1; })()`);
  await sleep(600);

  const vp = async (id) => ev(`(function(){
    var r=window.__store.collection.rows.filter(function(x){return String(x._id)===${JSON.stringify(id)};})[0];
    return JSON.stringify(r['封面'][0].viewport); })()`);
  const selectedCount = () => ev(`Object.keys(window.__ui.collection.sel).length`);

  const before = JSON.parse(await vp('b1'));
  ok(before.s === 0.6 && Math.abs(before.y - 8.428571428571429) < 1e-6, '注入基准行 b1（s=0.6, y=8.43）');

  /* 进批量模式 + 选中 ids（batchmode 是**切换**按钮 → 先对齐 selMode 状态，避免被上一步残留影响） */
  async function enterBatchAndSelect(ids) {
    if (await ev(`!!window.__ui.collection.selMode`) !== true) { await clickAt('[data-act="batchmode"]'); await sleep(250); }
    for (const id of ids) { await clickAt('.poster[data-id="' + id + '"]'); await sleep(180); }
  }
  async function exitBatchMode() {
    if (await ev(`!!window.__ui.collection.selMode`) === true) { await clickAt('[data-act="batchmode"]'); await sleep(250); }
  }

  /* ---------- ① 面板里有「封面百分比」字段 ---------- */
  console.log('\n[①] 批量编辑面板含「封面百分比」字段');
  await enterBatchAndSelect(['b1', 'b2', 'b3']);
  const selN = await selectedCount();
  ok(selN === 3, '选中 3 件（得 ' + selN + '）');
  await clickAt('[data-act="batchedit"]');
  await sleep(400);
  const hasField = await ev(`!!document.querySelector('#sheetHost input[data-bf="封面百分比"]') && !!document.querySelector('#sheetHost input[data-bv="封面百分比"]')`);
  ok(hasField === true, '★ 面板里找得到 勾选(data-bf) + 输入(data-bv) 两个控件');
  const sheetKids = await ev(`document.getElementById('sheetHost').children.length`);
  ok(sheetKids === 1, '弹窗结构正常（#sheetHost 只有 1 个子元素，得 ' + sheetKids + '）');

  /* ---------- ② 勾选 + 填 70 → 点「应用」，缩放改 0.7、位置保留 ---------- */
  console.log('\n[②] UI 应用 70%：缩放变 0.7，各自 x/y 保留');
  await ev(`(function(){
    var cb=document.querySelector('#sheetHost input[data-bf="封面百分比"]'); cb.checked=true;
    var inp=document.querySelector('#sheetHost input[data-bv="封面百分比"]'); inp.value='70';
    return 1; })()`);
  await clickAt('#batchApply');
  await sleep(500);
  const A1 = JSON.parse(await vp('b1')), A2 = JSON.parse(await vp('b2')), A3 = JSON.parse(await vp('b3'));
  ok(Math.abs(A1.s - 0.7) < 1e-9, 'b1 缩放 → 0.7（得 ' + A1.s + '）');
  ok(Math.abs(A1.y - 8.428571428571429) < 1e-6 && A1.x === 0, '★ b1 的 y=8.43 位置**保留**（x=' + A1.x + ', y=' + f2(A1.y) + '）');
  ok(Math.abs(A2.s - 0.7) < 1e-9 && A2.x === 15 && A2.y === -7, '★ b2 缩放 → 0.7，x=15/y=-7 **保留**');
  ok(Math.abs(A3.s - 0.7) < 1e-9 && A3.x === 0 && A3.y === 0, 'b3 原先无 viewport → 补默认位置（x=0,y=0）');
  const sheetClosed = await ev(`document.getElementById('sheetHost').hidden`);
  ok(sheetClosed === true, '应用后面板关闭');
  const selCleared = await selectedCount();
  ok(selCleared === 0, '应用后清空选中（得 ' + selCleared + '）');

  /* ---------- ③ 不勾「封面百分比」→ 封面不动 ---------- */
  console.log('\n[③] 不勾「封面百分比」时封面不受影响');
  const beforeC = JSON.parse(await vp('b1'));
  await enterBatchAndSelect(['b1']);
  await clickAt('[data-act="batchedit"]');
  await sleep(350);
  await ev(`(function(){
    var cb=document.querySelector('#sheetHost input[data-bf="持有"]'); cb.checked=true;
    var inp=document.querySelector('#sheetHost input[data-bv="持有"]'); inp.value='5';
    return 1; })()`);
  await clickAt('#batchApply');
  await sleep(450);
  const afterC = JSON.parse(await vp('b1'));
  const holdNow = await ev(`(function(){ var r=window.__store.collection.rows.filter(function(x){return x._id==='b1';})[0]; return r['持有']; })()`);
  ok(afterC.s === beforeC.s && afterC.y === beforeC.y, '★ 封面缩放未被波及（s=' + afterC.s + '）');
  ok(Number(holdNow) === 5, '同时改了「持有」=5 —— 证明只写勾选字段');

  /* ---------- ④ 超范围一律拒绝（数据不动、面板不关） ---------- */
  console.log('\n[④] 越界值被拒绝，数据不动');
  const beforeD = JSON.parse(await vp('b1'));
  await enterBatchAndSelect(['b1']);
  await clickAt('[data-act="batchedit"]');
  await sleep(350);
  await ev(`(function(){
    var cb=document.querySelector('#sheetHost input[data-bf="封面百分比"]'); cb.checked=true;
    var inp=document.querySelector('#sheetHost input[data-bv="封面百分比"]'); inp.value='999';
    return 1; })()`);
  await clickAt('#batchApply');
  await sleep(350);
  const afterD = JSON.parse(await vp('b1'));
  const sheetStillOpen = await ev(`!document.getElementById('sheetHost').hidden`);
  ok(afterD.s === beforeD.s, '★ 999% 越界 → 缩放不变（仍 ' + afterD.s + '）');
  ok(sheetStillOpen === true, '被拒绝时面板**保持打开**（方便改完再点）');
  await clickAt('#sheetHost [data-x]');
  await sleep(250);
  await exitBatchMode();

  /* ---------- ⑤ 边界 180% 可写入 ---------- */
  console.log('\n[⑤] 边界 180% 可写入且保留位置');
  await enterBatchAndSelect(['b2']);
  await clickAt('[data-act="batchedit"]');
  await sleep(350);
  await ev(`(function(){
    var cb=document.querySelector('#sheetHost input[data-bf="封面百分比"]'); cb.checked=true;
    var inp=document.querySelector('#sheetHost input[data-bv="封面百分比"]'); inp.value='180';
    return 1; })()`);
  await clickAt('#batchApply');
  await sleep(450);
  const E = JSON.parse(await vp('b2'));
  ok(Math.abs(E.s - 1.8) < 1e-9 && E.x === 15 && E.y === -7, '★ b2 → 1.8（180%）且位置保留（x=15,y=-7）');

  /* ---------- ⑤b v183：批量改「封面模式」（铺满 / 居中 / 不修改） ---------- */
  console.log('\n[⑤b] 批量「封面模式」：居中 / 铺满 / 不修改');
  await ev(`(function(){ var r=window.__store.collection.rows.filter(function(x){return x._id==='b1';})[0];
    r['封面'][0].viewport={s:0.6,x:0,y:0,v:2}; window.__render(); return 1; })()`);
  await sleep(300);
  await enterBatchAndSelect(['b1']);
  await clickAt('[data-act="batchedit"]');
  await sleep(350);
  ok(await ev(`!!document.querySelector('#sheetHost [data-bf="封面模式"]') && !!document.querySelector('#sheetHost select[data-bv="封面模式"]')`),
    '★ 面板里有「封面模式」复选框 + 下拉');
  await ev(`(function(){
    document.querySelector('#sheetHost input[data-bf="封面模式"]').checked=true;
    document.querySelector('#sheetHost select[data-bv="封面模式"]').value='center';
    return 1; })()`);
  await clickAt('#batchApply');
  await sleep(450);
  const C1 = JSON.parse(await vp('b1'));
  ok(C1.fit === 'center' && C1.s === 0.6, '★ b1 → 居中模式（fit=center 且保留 s=0.6）：' + JSON.stringify(C1));
  ok(await ev(`(function(){var e=document.querySelector('.poster[data-id="b1"] .cover'); return !!e && e.classList.contains('cv-center');})()`),
    '★ 卡片立刻变成居中（带 cv-center）');
  await enterBatchAndSelect(['b1']);
  await clickAt('[data-act="batchedit"]');
  await sleep(350);
  await ev(`(function(){
    document.querySelector('#sheetHost input[data-bf="封面模式"]').checked=true;
    document.querySelector('#sheetHost select[data-bv="封面模式"]').value='cover';
    return 1; })()`);
  await clickAt('#batchApply');
  await sleep(450);
  const C2 = JSON.parse(await vp('b1'));
  ok(!C2.fit && C2.s === 0.6, '★ b1 → 回到铺满（无 fit，保留 s=0.6）：' + JSON.stringify(C2));
  await enterBatchAndSelect(['b1']);
  await clickAt('[data-act="batchedit"]');
  await sleep(350);
  await ev(`(function(){ document.querySelector('#sheetHost select[data-bv="封面模式"]').value='center'; return 1; })()`);
  await clickAt('#batchApply');
  await sleep(350);
  const C3 = JSON.parse(await vp('b1'));
  const sheetOpen2 = await ev(`!document.getElementById('sheetHost').hidden`);
  ok(!C3.fit && sheetOpen2 === true, '★ 不勾「封面模式」→ 不动，且面板保持打开');
  await clickAt('#sheetHost [data-x]');
  await sleep(250);
  await exitBatchMode();

  /* ---------- ⑥ 无 JS 报错 ---------- */
  console.log('\n[⑥] 无 JS 报错');
  const errs = await ev(`JSON.stringify((window.__errs||[]).slice(0,4))`);
  ok(errs === '[]', '没有 JS 报错 ' + (errs === '[]' ? '' : errs));

  console.log('\n=== 结果：' + pass + ' 通过，' + fail + ' 失败 ===');
  ws.close();
  try { chrome.kill(); } catch (e) {}
  process.exit(fail ? 1 : 0);
}

main().catch(e => { console.error('测试崩溃：', e); try { chrome.kill(); } catch (x) {} process.exit(2); });
