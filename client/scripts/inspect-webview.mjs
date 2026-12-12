import http from 'http';

http.get('http://127.0.0.1:9333/json', (res) => {
  let data = '';
  res.on('data', chunk => data += chunk);
  res.on('end', () => {
    const list = JSON.parse(data);
    const target = list.find(item => item.title.includes('AiWriter'));
    if (!target) {
      console.log('AiWriter target not found:', list);
      return;
    }
    const ws = new WebSocket(target.webSocketDebuggerUrl);
    ws.onopen = () => {
      console.log('Connected to CDP');
      ws.send(JSON.stringify({ id: 1, method: 'Runtime.enable' }));
      ws.send(JSON.stringify({ id: 2, method: 'Log.enable' }));

      // Evaluate diagnostic, boot element, root element
      const expr = `({
        bootHidden: document.getElementById('mz-boot')?.hidden,
        bootDisplay: window.getComputedStyle(document.getElementById('mz-boot') || document.body).display,
        rootChildren: document.getElementById('root')?.childElementCount,
        diagnostic: window.AiWriterBoot?.diagnostic ? window.AiWriterBoot.diagnostic() : null,
        lastCommand: localStorage.getItem('aiwriter.bridge.lastCommand'),
        lastError: localStorage.getItem('aiwriter.bridge.lastError'),
        startupTrace: localStorage.getItem('aiwriter.bridge.startupTrace')
      })`;
      ws.send(JSON.stringify({ id: 3, method: 'Runtime.evaluate', params: { expression: expr, returnByValue: true } }));
    };

    ws.onmessage = (event) => {
      const msg = JSON.parse(event.data);
      if (msg.id === 3) {
        console.log('=== EVAL RESULT ===');
        console.log(JSON.stringify(msg.result?.result?.value, null, 2));
        setTimeout(() => process.exit(0), 500);
      } else if (msg.method === 'Runtime.consoleAPICalled' || msg.method === 'Log.entryAdded' || msg.method === 'Runtime.exceptionThrown') {
        console.log('CDP EVENT:', msg.method, JSON.stringify(msg.params));
      }
    };
  });
});
