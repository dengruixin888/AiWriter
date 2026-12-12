import http from 'http';
import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';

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
  if (reqPath === '/') reqPath = '/index.html';
  const filePath = path.join(webDist, reqPath);
  if (!fs.existsSync(filePath)) {
    res.writeHead(404);
    res.end('Not found: ' + reqPath);
    return;
  }
  const ext = path.extname(filePath);
  res.writeHead(200, { 'Content-Type': mimeTypes[ext] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
});

server.listen(8765, async () => {
  console.log('Server listening on http://127.0.0.1:8765');

  const edgePath = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
  const edge = spawn(edgePath, [
    '--headless=new',
    '--remote-debugging-port=9555',
    '--enable-logging',
    '--v=1',
    'http://127.0.0.1:8765/index.html'
  ], { stdio: 'pipe' });

  await new Promise(r => setTimeout(r, 3000));

  const list = await new Promise((resolve, reject) => {
    http.get('http://127.0.0.1:9555/json', res => {
      let d = '';
      res.on('data', c => d += c);
      res.on('end', () => resolve(JSON.parse(d)));
    }).on('error', reject);
  });

  console.log('Targets:', list.map(t => t.title));
  const target = list.find(t => t.title && t.title.includes('AiWriter'));
  console.log('Selected Target:', target ? { title: target.title, url: target.url, ws: target.webSocketDebuggerUrl } : 'none');
  if (!target) return;

  const ws = new WebSocket(target.webSocketDebuggerUrl);
  ws.onopen = () => {
    ws.send(JSON.stringify({ id: 1, method: 'Runtime.enable' }));
    ws.send(JSON.stringify({ id: 2, method: 'Log.enable' }));
    ws.send(JSON.stringify({
      id: 3,
      method: 'Runtime.evaluate',
      params: {
        expression: `({
          bootHidden: document.getElementById('mz-boot')?.hidden,
          bootTitle: document.getElementById('boot-title')?.textContent,
          bootMsg: document.getElementById('boot-message')?.textContent,
          rootChildren: document.getElementById('root')?.childElementCount,
          rootHTML: document.getElementById('root')?.innerHTML?.slice(0, 300),
          diagnostic: window.AiWriterBoot?.diagnostic()
        })`,
        returnByValue: true
      }
    }));
  };

  ws.onmessage = (evt) => {
    const data = JSON.parse(evt.data);
    if (data.id === 3) {
      console.log('EVAL RESULT:', JSON.stringify(data.result?.result?.value, null, 2));
    } else if (data.method === 'Runtime.consoleAPICalled') {
      console.log('CONSOLE:', data.params.type, data.params.args.map(a => a.value || a.description));
    } else if (data.method === 'Runtime.exceptionThrown') {
      console.log('EXCEPTION:', JSON.stringify(data.params.exceptionDetails));
    }
  };

  await new Promise(r => setTimeout(r, 6000));
  edge.kill();
  server.close();
  process.exit(0);
});
