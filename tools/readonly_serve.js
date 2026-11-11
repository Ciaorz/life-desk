/* 临时只读服务器（给探针用）：
   静态托管 clean/，接口和 serve.js 保持一致（/__localfs 返回 200 让前端进入「本地文件模式」），
   ⚠️ 但**所有写操作（POST/PUT/DELETE）一律 200 丢弃**，绝不落盘 ——
   否则探针页面会把内存快照写回 data/lifedesk.json（app 每 20 秒全量写回一次）。
   用法：node tools/_readonly_serve.js 8087 */
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const PORT = parseInt(process.argv[2] || '8087', 10);
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.svg': 'image/svg+xml', '.webp': 'image/webp',
  '.ico': 'image/x-icon', '.woff': 'font/woff', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8',
};

http.createServer(function (req, res) {
  const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    /* 丢掉请求体，假装成功 —— 保证探针绝不改盘上的数据 */
    req.resume();
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end('{"ok":true,"readonly":true}');
    console.log('[readonly] 拦截写操作:', req.method, urlPath);
    return;
  }
  if (urlPath === '/__localfs') {
    res.writeHead(200, { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' });
    res.end('ok');
    return;
  }

  let rel = urlPath === '/' ? '/index.html' : urlPath;
  const filePath = path.normalize(path.join(ROOT, rel));
  if (!filePath.startsWith(ROOT)) { res.writeHead(403); res.end('Forbidden'); return; }
  fs.readFile(filePath, function (err, data) {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('404'); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(data);
  });
}).listen(PORT, '127.0.0.1', function () {
  console.log('只读服务器就绪 http://127.0.0.1:' + PORT);
});
