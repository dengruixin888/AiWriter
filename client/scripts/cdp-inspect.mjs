import http from 'http';

http.get('http://127.0.0.1:9333/json', (res) => {
  let d = '';
  res.on('data', c => d += c);
  res.on('end', () => {
    const list = JSON.parse(d);
    const target = list.find(t => t.title.includes('AiWriter'));
    if (!target) { console.log('Target not found'); return; }
    console.log('Connecting to:', target.webSocketDebuggerUrl);

    const ws = new WebSocket(target.webSocketDebuggerUrl);
    ws.onopen = () => {
      console.log('WS OPEN');
      ws.send(JSON.stringify({ id: 1, method: 'Runtime.enable' }));
    };
    ws.onmessage = (e) => {
      console.log('RAW MSG:', e.data);
      const data = JSON.parse(e.data);
      if (data.id === 1) {
        ws.send(JSON.stringify({
          id: 2,
          method: 'Runtime.evaluate',
          params: {
            expression: `({
              url: window.location.href,
              readyState: document.readyState,
              bootHidden: document.getElementById('mz-boot')?.hidden,
              bootClasses: document.getElementById('mz-boot')?.className,
              bootTitle: document.getElementById('boot-title')?.textContent,
              bootMsg: document.getElementById('boot-message')?.textContent,
              bootDotsHidden: document.getElementById('boot-dots')?.hidden,
              bootActionsHidden: document.getElementById('boot-actions')?.hidden,
              bootDiag: document.getElementById('boot-diagnostic')?.value,
              rootChildren: document.getElementById('root')?.childElementCount,
              rootHTML: document.getElementById('root')?.innerHTML?.slice(0, 300)
            })`,
            returnByValue: true
          }
        }));
      }
      if (data.id === 2) {
        console.log('EVAL RESULT:', JSON.stringify(data.result?.result?.value, null, 2));
        process.exit(0);
      }
    };
    ws.onerror = (e) => console.log('ERR:', e);
  });
}).on('error', (e) => console.log('HTTP ERR:', e.message));
