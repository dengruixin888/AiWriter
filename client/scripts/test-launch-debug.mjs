import { spawn } from 'child_process';
import http from 'http';

const env = { ...process.env, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: '--remote-debugging-port=9333' };
const child = spawn('E:\\AiWriter\\client\\AiWriter.exe', [], { env, stdio: 'ignore' });
child.unref();

await new Promise(r => setTimeout(r, 3000));

const list = await new Promise((resolve, reject) => {
  http.get('http://127.0.0.1:9333/json', (res) => {
    let d = '';
    res.on('data', c => d += c);
    res.on('end', () => resolve(JSON.parse(d)));
  }).on('error', reject);
});

const target = list.find(t => t.title.includes('AiWriter'));
console.log('Target:', target.webSocketDebuggerUrl);

const ws = new WebSocket(target.webSocketDebuggerUrl);

ws.addEventListener('open', () => {
  console.log('WS OPEN');
  ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: '1 + 1' } }));
});

ws.addEventListener('message', (evt) => {
  console.log('WS MSG:', evt.data);
});

ws.addEventListener('error', (err) => {
  console.log('WS ERR:', err);
});

await new Promise(r => setTimeout(r, 3000));
try {
  await import('child_process').then(cp => cp.execSync('taskkill /F /IM AiWriter.exe /T 2>nul || exit 0'));
} catch {}
process.exit(0);
