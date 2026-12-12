import http from 'http';
import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';

const webDist = 'E:\\AiWriter\\client\\web-dist';
const mimeTypes = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json'
};

const server = http.createServer((req, res) => {
  let reqPath = req.url.split('?')[0];
  console.log('HTTP REQ:', reqPath);
  if (reqPath === '/') reqPath = '/index.html';
  const filePath = path.join(webDist, reqPath);
  if (!fs.existsSync(filePath)) {
    console.log('  -> 404 NOT FOUND:', filePath);
    res.writeHead(404);
    res.end('Not found: ' + reqPath);
    return;
  }
  const ext = path.extname(filePath);
  res.writeHead(200, { 'Content-Type': mimeTypes[ext] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
});

server.listen(8765, () => {
  console.log('Server running on 8765');
  const chrome = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
  try {
    const out = execSync(`"${chrome}" --headless=new --no-sandbox --no-proxy-server --user-data-dir="C:\\Users\\Furina\\AppData\\Local\\Temp\\chrome-test-profile" --dump-dom http://127.0.0.1:8765/index.html`, {
      encoding: 'utf8',
      timeout: 6000
    });
    console.log('=== DUMP DOM LENGTH ===', out.length);
    console.log(out.slice(0, 800));
    console.log('... [middle] ...');
    console.log(out.slice(-800));
  } catch (err) {
    console.error('Exec error:', err.message);
  } finally {
    server.close();
    process.exit(0);
  }
});
