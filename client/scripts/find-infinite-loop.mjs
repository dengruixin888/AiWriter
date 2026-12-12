import { spawn, execSync } from 'child_process';
import { pathToFileURL } from 'url';

const { default: WebSocket } = await import(pathToFileURL('E:/AiWriter/admin-console/node_modules/.pnpm/ws@8.19.0/node_modules/ws/index.js'));

try { execSync('taskkill /F /IM AiWriter.exe /T 2>nul || exit 0'); } catch {}

const env = { ...process.env, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: '--remote-debugging-port=9333' };
const proc = spawn('E:\\AiWriter\\client\\AiWriter.exe', [], { env, detached: true, stdio: 'ignore' });
proc.unref();

console.log('Started AiWriter PID:', proc.pid);
await new Promise(r => setTimeout(r, 4000));

const res = await fetch('http://127.0.0.1:9333/json/list');
const list = await res.json();
const page = list.find(t => t.title && t.title.includes('AiWriter'));
console.log('Connecting to:', page.webSocketDebuggerUrl);

const ws = new WebSocket(page.webSocketDebuggerUrl, {
  headers: {
    Host: '127.0.0.1:9333'
  }
});

ws.on('open', () => {
  console.log('WS OPEN -> sending Debugger.enable and Debugger.pause');
  ws.send(JSON.stringify({ id: 1, method: 'Debugger.enable' }));
  ws.send(JSON.stringify({ id: 2, method: 'Debugger.pause' }));
});

ws.on('message', (raw) => {
  const msg = JSON.parse(raw.toString());
  console.log('CDP EVENT:', msg.method || msg.id);
  if (msg.method === 'Debugger.paused') {
    console.log('================ PAUSED CALL STACK ================');
    const callFrames = msg.params.callFrames;
    for (const frame of callFrames) {
      console.log(`at ${frame.functionName || '<anonymous>'} (${frame.url}:${frame.lineNumber + 1}:${frame.columnNumber + 1})`);
      if (frame.scopeChain) {
        console.log('   Scope:', frame.scopeChain.map(s => s.type).join(', '));
      }
    }
    console.log('====================================================');
    setTimeout(() => {
      try { execSync('taskkill /F /IM AiWriter.exe /T 2>nul || exit 0'); } catch {}
      process.exit(0);
    }, 1000);
  }
});

ws.on('error', err => console.log('WS error:', err));
