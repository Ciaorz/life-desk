var R = { steps: {}, errs: [], fatal: null };
(async () => {
  const { chromium } = require('C:/Users/biode/.workbuddy/binaries/node/workspace/node_modules/playwright');
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  page.on('pageerror', e => R.errs.push(String(e.message)));
  await page.route(/api\.github\.com|pages\.dev|workers\.dev/, r => r.abort());
  await page.goto('http://127.0.0.1:8123/?nosw', { waitUntil: 'load' });
  await page.waitForFunction(() => window.__store && window.__store.collection && window.__store.collection.status !== 'loading', null, { timeout: 20000 });
  await page.waitForTimeout(600);

  R.steps.t1 = await page.evaluate(async () => {
    /* ---- 内存版 FSA 桩 ---- */
    function fileH(node, name){
      return { kind: 'file', name: name,
        async getFile(){ return { async text(){ return node.content; }, size: node.content.length }; },
        async createWritable(){ var buf = ''; return { async write(d){ buf += String(d); }, async close(){ node.content = buf; } }; } };
    }
    function dirH(node, name){
      return { kind: 'directory', name: name,
        async getDirectoryHandle(n, opt){
          var c = node.children.get(n);
          if (!c){ if (!(opt && opt.create)) throw new Error('NotFound'); c = { type: 'dir', children: new Map() }; node.children.set(n, c); }
          if (c.type !== 'dir') throw new Error('TypeMismatch');
          return dirH(c, n);
        },
        async getFileHandle(n, opt){
          var c = node.children.get(n);
          if (!c){ if (!(opt && opt.create)) throw new Error('NotFound'); c = { type: 'file', content: '' }; node.children.set(n, c); }
          if (c.type !== 'file') throw new Error('TypeMismatch');
          return fileH(c, n);
        },
        async removeEntry(n, opt){
          var c = node.children.get(n);
          if (!c) throw new Error('NotFound');
          if (c.type === 'dir' && !(opt && opt.recursive)) throw new Error('NotEmpty');
          node.children.delete(n);
        },
        entries(){
          var arr = [...node.children.entries()].map(function(kv){ return [kv[0], kv[1].type === 'dir' ? dirH(kv[1], kv[0]) : fileH(kv[1], kv[0])]; });
          var i = 0;
          var it = { async next(){ return i < arr.length ? { value: arr[i++], done: false } : { done: true, value: undefined }; } };
          it[Symbol.asyncIterator] = function(){ return it; };
          return it;
        } };
    }
    var root = { type: 'dir', children: new Map() };
    function put(rel, obj){
      var parts = rel.split('/'), cur = root;
      for (var i = 0; i < parts.length - 1; i++){
        var c = cur.children.get(parts[i]);
        if (!c){ c = { type: 'dir', children: new Map() }; cur.children.set(parts[i], c); }
        cur = c;
      }
      cur.children.set(parts[parts.length - 1], { type: 'file', content: JSON.stringify(obj, null, 2) });
    }
    var idx = { schema: 2,
      shards: { '挂件': { file: '挂件-data.json', module: 'collection', coverDir: '挂件-封面' },
                'series': { dirShard: true, dir: 'series', module: 'series' },
                'ip': { dirShard: true, dir: 'ip', module: 'ip' } },
      __main: { collection: [] }, entityFiles: ['series/测试系列-data.json'],
      layoutVersion: 2, fieldLayout: {}, customFields: {}, userCats: {}, userSubs: {}, brands: {} };
    put('lifedesk.json', idx);
    put('挂件-data.json', { schema: 2, cat: '挂件', module: 'collection', rows: [{ _id: 'a1', 名称: '原始记录' }] });
    put('series/测试系列-data.json', { schema: 2, cat: 'series', module: 'series', rows: [{ _id: 's1', 系列名称: '测试系列' }] });
    window.__setFsa(dirH(root, 'data'));
    window.__fsRoot = root;

    /* ---- 1) 立刻做一次快照 ---- */
    var stamp = await window.__snapshotNow('probe普通');
    function read(rel){
      var parts = rel.split('/'), cur = root;
      for (var i = 0; i < parts.length - 1; i++){ cur = cur.children.get(parts[i]); if (!cur) return null; }
      var f = cur.children.get(parts[parts.length - 1]);
      return f ? f.content : null;
    }
    var d = root.children.get('_snapshots');
    var names = d ? [...d.children.keys()] : [];
    var dirOne = d && names.length ? d.children.get(names[0]) : null;
    var files = dirOne ? [...dirOne.children.keys()] : [];
    var seriesSnap = read('_snapshots/' + stamp + '/series/测试系列-data.json');
    var meta = read('_snapshots/' + stamp + '/_meta.json');
    return {
      stamp: stamp,
      files: files,
      hasLifedesk: files.indexOf('lifedesk.json') >= 0,
      hasShard: files.indexOf('挂件-data.json') >= 0,
      seriesCopied: !!seriesSnap,
      meta: meta ? JSON.parse(meta) : null
    };
  });

  /* ---- 2) 裁剪：预先塞 25 个旧目录，再快照一次，应只剩 24 ---- */
  R.steps.t2 = await page.evaluate(async () => {
    var root = window.__fsRoot;
    var d = root.children.get('_snapshots');
    for (var i = 1; i <= 25; i++){
      var nm = '20200101-0000' + (i < 10 ? '0' + i : i);
      d.children.set(nm, { type: 'dir', children: new Map([['_meta.json', { type: 'file', content: '{"reason":"fake"}' }]]) });
    }
    var before = d.children.size;
    await window.__snapshotNow('probe裁剪');
    var names = [...d.children.keys()].sort();
    return { before: before, after: names.length, oldest: names[0], newest: names[names.length - 1] };
  });

  /* ---- 3) 回滚：改坏文件内容，再从快照还原 ---- */
  R.steps.t3 = await page.evaluate(async () => {
    var root = window.__fsRoot;
    root.children.get('挂件-data.json').content = JSON.stringify({ schema: 2, rows: [{ _id: 'bad', 名称: '被改坏了' }] });
    var list = await window.__listSnapshots();
    var real = list.filter(function(x){ return x.stamp.indexOf('20261115') === 0; });
    var target = real.length ? real[real.length - 1].stamp : list[list.length - 1].stamp;  /* 最早那份 */
    var msg = await window.__restoreSnapshot(target);
    var after = JSON.parse(root.children.get('挂件-data.json').content);
    return { target: target, msg: msg, rows: after.rows, snapCount: list.length };
  });

  require('fs').writeFileSync(process.env.TEMP + '/probe-snapshot.json', JSON.stringify(R, null, 1));
  await browser.close();
})().catch(e => { R.fatal = String(e && e.message); try { require('fs').writeFileSync(process.env.TEMP + '/probe-snapshot.json', JSON.stringify(R, null, 1)); } catch(_) {} process.exit(1); });
