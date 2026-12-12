import { spawn, execSync } from 'child_process';
import http from 'http';
import { pathToFileURL } from 'url';

const { default: WebSocket } = await import(pathToFileURL('E:/AiWriter/admin-console/node_modules/.pnpm/ws@8.19.0/node_modules/ws/index.js'));

try { execSync('taskkill /F /IM AiWriter.exe /T 2>nul || exit 0'); } catch {}

const env = { ...process.env, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: '--remote-debugging-port=9333' };
const child = spawn('E:\\AiWriter\\client\\AiWriter.exe', [], { env, stdio: 'ignore' });
child.unref();

console.log('Spawned AiWriter PID:', child.pid);

let list = null;
for (let i = 0; i < 10; i++) {
  await new Promise(r => setTimeout(r, 800));
  try {
    list = await new Promise((resolve, reject) => {
      const req = http.get('http://127.0.0.1:9333/json', res => {
        let d = '';
        res.on('data', c => d += c);
        res.on('end', () => resolve(JSON.parse(d)));
      });
      req.on('error', reject);
    });
    if (list && list.length) break;
  } catch {}
}

const target = list?.find(t => t.title && t.title.includes('AiWriter'));
if (!target) {
  console.error('Target not found in list:', list);
  process.exit(1);
}
console.log('Target found:', target.title, target.webSocketDebuggerUrl);

const ws = new WebSocket(target.webSocketDebuggerUrl);

ws.on('open', () => {
  console.log('WS OPENED!');
  ws.send(JSON.stringify({ id: 1, method: 'Runtime.enable' }));
  ws.send(JSON.stringify({ id: 2, method: 'Log.enable' }));
});

ws.on('message', (data) => {
  const msg = JSON.parse(data.toString());
  if (msg.id === 1) {
    // Send eval
    ws.send(JSON.stringify({
      id: 10,
      method: 'Runtime.evaluate',
      params: {
        expression: `({
          url: window.location.href,
          bootHidden: document.getElementById('mz-boot')?.hidden,
          bootMsg: document.getElementById('boot-message')?.textContent,
          rootCount: document.getElementById('root')?.childElementCount,
          rootHTML: document.getElementById('root')?.innerHTML?.slice(0, 400),
          lastTrace: localStorage.getItem('aiwriter.bridge.startupTrace'),
          lastCommand: localStorage.getItem('aiwriter.bridge.lastCommand'),
          lastError: localStorage.getItem('aiwriter.bridge.lastError')
        })`,
        returnByValue: true
      }
    }));
  } else if (msg.id === 10) {
    console.log('=== EVAL RESULT ===');
    console.log(JSON.stringify(msg.result?.result?.value, null, 2));
  } else if (msg.method === 'Runtime.consoleAPICalled') {
    console.log('[CONSOLE]', msg.params.type, msg.params.args.map(a => a.value || a.description || JSON.stringify(a)));
  } else if (msg.method === 'Runtime.exceptionThrown') {
    console.log('[EXCEPTION]', msg.params.exceptionDetails?.text, msg.params.exceptionDetails?.exception?.description || msg.params.exceptionDetails);
  } else if (msg.method === 'Log.entryAdded') {
    console.log('[LOG]', msg.params.entry?.level, msg.params.entry?.text);
  }
});

ws.on('error', (err) => console.error('WS Error:', err));

await new Promise(r => setTimeout(r, 6000));
try { execSync('taskkill /F /IM AiWriter.exe /T 2>nul || exit 0'); } catch {}
process.exit(0);
