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

  R.steps.throttle = await page.evaluate(async () => {
    /* 复用同款内存 FSA 桩 */
    function fileH(node, name){
      return { kind: 'file', name: name,
        async getFile(){ return { async text(){ return node.content; } }; },
        async createWritable(){ var b = ''; return { async write(d){ b += String(d); }, async close(){ node.content = b; } }; } };
    }
    function dirH(node, name){
      return { kind: 'directory', name: name,
        async getDirectoryHandle(n, opt){ var c = node.children.get(n);
          if (!c){ if (!(opt&&opt.create)) throw new Error('nf'); c = { type:'dir', children:new Map() }; node.children.set(n,c); }
          return dirH(c, n); },
        async getFileHandle(n, opt){ var c = node.children.get(n);
          if (!c){ if (!(opt&&opt.create)) throw new Error('nf'); c = { type:'file', content:'' }; node.children.set(n,c); }
          return fileH(c, n); },
        async removeEntry(n, opt){ var c = node.children.get(n); if (!c) throw new Error('nf');
          if (c.type==='dir' && !(opt&&opt.recursive)) throw new Error('ne'); node.children.delete(n); },
        entries(){ var arr=[...node.children.entries()].map(function(kv){ return [kv[0], kv[1].type==='dir'?dirH(kv[1],kv[0]):fileH(kv[1],kv[0])]; });
          var i=0; var it={ async next(){ return i<arr.length?{value:arr[i++],done:false}:{done:true}; } }; it[Symbol.asyncIterator]=function(){return it;}; return it; } };
    }
    var root = { type:'dir', children:new Map() };
    function put(rel, obj){ var parts=rel.split('/'), cur=root;
      for (var i=0;i<parts.length-1;i++){ var c=cur.children.get(parts[i]); if(!c){c={type:'dir',children:new Map()};cur.children.set(parts[i],c);} cur=c; }
      cur.children.set(parts[parts.length-1], { type:'file', content: JSON.stringify(obj,null,2) }); }
    put('lifedesk.json', { schema:2, shards:{ '挂件':{file:'挂件-data.json',module:'collection'} }, __main:{collection:[]}, entityFiles:[],
      layoutVersion:2, fieldLayout:{}, customFields:{}, userCats:{}, userSubs:{}, brands:{} });
    put('挂件-data.json', { schema:2, cat:'挂件', module:'collection', rows:[{_id:'a1',名称:'x'}] });
    window.__setFsa(dirH(root, 'data'));
    window.__fsRoot = root;
    function count(){ var d = root.children.get('_snapshots'); return d ? [...d.children.keys()].length : 0; }

    var n0 = count();
    await window.__maybeSnap({ collection: new Array(10) });     /* 第一次：必然备份 */
    var n1 = count();
    await window.__maybeSnap({ collection: new Array(10) });     /* 未到期、未减少：不再备份 */
    var n2 = count();
    await window.__maybeSnap({ collection: new Array(9) });      /* 减少 1 条，但 60s 内已备过：不重复 */
    var n3 = count();
    await window.__maybeSnap({ collection: new Array(9) });      /* 仍不重复 */
    var n4 = count();
    return { n0: n0, afterFirst: n1, afterSecond: n2, afterDrop: n3, afterDrop2: n4 };
  });

  require('fs').writeFileSync(process.env.TEMP + '/probe-snapshot2.json', JSON.stringify(R, null, 1));
  await browser.close();
})().catch(e => { R.fatal = String(e && e.message); try { require('fs').writeFileSync(process.env.TEMP + '/probe-snapshot2.json', JSON.stringify(R, null, 1)); } catch(_) {} process.exit(1); });
