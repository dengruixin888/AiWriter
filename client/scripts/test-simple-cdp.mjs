import { pathToFileURL } from 'url';

const { default: WebSocket } = await import(pathToFileURL('E:/AiWriter/admin-console/node_modules/.pnpm/ws@8.19.0/node_modules/ws/index.js'));

const res = await fetch('http://127.0.0.1:9333/json/list');
const list = await res.json();
const page = list.find(t => t.title && t.title.includes('AiWriter'));
console.log('Page target:', page.title, page.webSocketDebuggerUrl);

// Connect directly to page WebSocket
const ws = new WebSocket(page.webSocketDebuggerUrl);
ws.on('open', () => {
  console.log('WS OPEN');
  ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: '1 + 1', returnByValue: true } }));
});

ws.on('message', (data) => {
  console.log('RECV:', data.toString());
  process.exit(0);
});

ws.on('error', (e) => {
  console.log('WS ERR:', e);
});
