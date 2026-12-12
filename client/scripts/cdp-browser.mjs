import { spawn, execSync } from 'child_process';
import { pathToFileURL } from 'url';

const { default: WebSocket } = await import(pathToFileURL('E:/AiWriter/admin-console/node_modules/.pnpm/ws@8.19.0/node_modules/ws/index.js'));

try { execSync('taskkill /F /IM AiWriter.exe /T 2>nul || exit 0'); } catch {}

const env = { ...process.env, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: '--remote-debugging-port=9333' };
const proc = spawn('E:\\AiWriter\\client\\AiWriter.exe', [], { env, detached: true, stdio: 'ignore' });
proc.unref();

console.log('Started AiWriter PID:', proc.pid);
await new Promise(r => setTimeout(r, 3000));

const res = await fetch('http://127.0.0.1:9333/json/version');
const v = await res.json();
const listRes = await fetch('http://127.0.0.1:9333/json/list');
const list = await listRes.json();
const page = list[0];

const ws = new WebSocket(v.webSocketDebuggerUrl);
ws.on('open', () => {
  ws.send(JSON.stringify({
    id: 1,
    method: 'Target.attachToTarget',
    params: { targetId: page.id, flatten: false }
  }));
});

let sessionId = null;
function sendToSession(id, method, params = {}) {
  ws.send(JSON.stringify({
    id: 99,
    method: 'Target.sendMessageToTarget',
    params: {
      sessionId,
      message: JSON.stringify({ id, method, params })
    }
  }));
}

ws.on('message', (raw) => {
  const msg = JSON.parse(raw.toString());
  if (msg.id === 1) {
    sessionId = msg.result.sessionId;
    console.log('Attached sessionId:', sessionId);
    sendToSession(2, 'Runtime.enable');
    sendToSession(3, 'Log.enable');
    sendToSession(4, 'Runtime.evaluate', {
      expression: `JSON.stringify({
        url: location.href,
        bootHidden: document.getElementById('mz-boot')?.hidden,
        bootMsg: document.getElementById('boot-message')?.textContent,
        rootChildren: document.getElementById('root')?.childElementCount,
        rootHTML: document.getElementById('root')?.innerHTML?.slice(0, 400),
        lastTrace: localStorage.getItem('aiwriter.bridge.startupTrace'),
        lastCommand: localStorage.getItem('aiwriter.bridge.lastCommand'),
        lastError: localStorage.getItem('aiwriter.bridge.lastError')
      })`,
      returnByValue: true
    });
  } else if (msg.method === 'Target.receivedMessageFromTarget') {
    const inner = JSON.parse(msg.params.message);
    if (inner.id === 4) {
      console.log('=== EVAL RESULT ===');
      console.log(inner.result?.result?.value);
      setTimeout(() => {
        try { execSync('taskkill /F /IM AiWriter.exe /T 2>nul || exit 0'); } catch {}
        process.exit(0);
      }, 500);
    } else if (inner.method === 'Runtime.consoleAPICalled') {
      console.log('CONSOLE:', inner.params.type, inner.params.args.map(a => a.value || a.description));
    } else if (inner.method === 'Runtime.exceptionThrown') {
      console.log('EXCEPTION:', JSON.stringify(inner.params.exceptionDetails));
    }
  }
});
