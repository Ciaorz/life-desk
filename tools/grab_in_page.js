/* ============================================================================
 * 在「已登录」的天猫/淘宝商品页里运行：自动滚到底 → 收集商品详情图 → 按顺序下载
 * 用法：F12 → Console → 粘贴本文件全部内容 → 回车
 * 产物：浏览器下载目录里 0001.jpg、0002.jpg …（顺序 = 页面顺序）
 *      同时把完整 URL 清单复制到剪贴板（粘到记事本可留档）
 * ==========================================================================*/
(async function () {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  console.log('① 滚到底，逼加载…');
  let last = -1, stable = 0;
  for (let i = 0; i < 120 && stable < 5; i++) {
    window.scrollTo(0, document.body.scrollHeight);
    await sleep(700);
    const h = document.body.scrollHeight;
    if (h === last) stable++; else { stable = 0; last = h; }
  }
  window.scrollTo(0, 0);
  await sleep(500);

  console.log('② 收集图片地址…');
  const seen = new Set(), urls = [];
  const add = (u) => {
    if (!u) return;
    u = String(u).trim().replace(/^\/\//, 'https://').split('#')[0];
    if (!/alicdn\.com/.test(u)) return;
    if (/tps-|shopmanager|-0-rate|s\.gif|mytaobao/i.test(u)) return;   // 页面装饰/店铺logo/买家秀
    const key = (u.match(/O1CN[0-9A-Za-z]+/) || [u])[0];
    if (seen.has(key)) return;
    seen.add(key);
    urls.push(u);
  };
  document.querySelectorAll('img').forEach((im) => {
    add(im.currentSrc || im.src);
    add(im.getAttribute('data-src'));
    add(im.getAttribute('data-ks-lazyload'));
    const ss = im.getAttribute('srcset');
    if (ss) ss.split(',').forEach((s) => add(s.trim().split(' ')[0]));
  });
  document.querySelectorAll('*').forEach((el) => {
    const bg = getComputedStyle(el).backgroundImage;
    if (bg && bg.indexOf('alicdn') > -1) { const m = /url\(["']?([^"')]+)/.exec(bg); if (m) add(m[1]); }
  });
  performance.getEntriesByType('resource').forEach((e) => add(e.name));
  console.log('   共 ' + urls.length + ' 张候选');

  console.log('③ 下载中（浏览器可能提示“允许多个下载”，请点允许）…');
  for (let i = 0; i < urls.length; i++) {
    const no = String(i + 1).padStart(4, '0');
    try {
      const r = await fetch(urls[i], { credentials: 'omit' });
      const b = await r.blob();
      const a = document.createElement('a');
      a.href = URL.createObjectURL(b);
      a.download = no + '.jpg';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    } catch (e) { console.warn('失败 ' + no, e); }
    await sleep(260);
    if ((i + 1) % 20 === 0) console.log('   ' + (i + 1) + '/' + urls.length);
  }
  try { copy(urls.join('\n')); console.log('④ 清单已复制到剪贴板'); } catch (e) {}
  window.__IMG_URLS = urls;
  console.log('完成：' + urls.length + ' 张。清单也可从 window.__IMG_URLS 取。');
  return urls.length;
})();
