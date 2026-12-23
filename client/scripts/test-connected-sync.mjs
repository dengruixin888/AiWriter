import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../web-dist/frontend-bridge.js',import.meta.url),'utf8');
const values = new Map([['aiwriter.accessToken','test-session']]);
const session = new Map();
const storage = map => ({ getItem:key=>map.get(key) ?? null, setItem:(key,value)=>map.set(key,value), removeItem:key=>map.delete(key) });
const edits = [], journal = [], completed = new Map();
let offline = true, loseResponse = false;
function record(path, content, operation='UPSERT') {
  const edit = {path,operation,content,serverRevision:journal.length+1};
  journal.push(edit);
  return edit;
}
function open() {
  const context = vm.createContext({localStorage:storage(values),sessionStorage:storage(session),console,URL,URLSearchParams,
    location:{search:'?backend=1'},addEventListener(){},crypto,TextDecoder,setTimeout,clearTimeout,
    fetch:async(url,opts)=>{
      const endpoint = new URL(url);
      const after = Number(endpoint.searchParams.get('afterRevision'));
      if (endpoint.pathname.endsWith('/pull')) return Response.json({serverRevision:journal.length, changes:journal.slice(after)});
      if (endpoint.pathname.endsWith('/status')) return Response.json({serverRevision:journal.length, pendingChanges:journal.length-after});
      assert.ok(endpoint.pathname.endsWith('/push'), url);
      const change = JSON.parse(opts.body).changes[0];
      edits.push(change);
      if (offline) throw Error('offline');
      let accepted = completed.get(change.clientChangeId);
      if (!accepted) {
        if (change.baseRevision !== journal.length) return Response.json({conflicts:[{path:change.path}],accepted:[],serverRevision:journal.length});
        accepted = record(change.path, change.content, change.operation);
        completed.set(change.clientChangeId,accepted);
      }
      if (loseResponse) {loseResponse = false; throw Error('lost confirmation');}
      return Response.json({accepted:[accepted],serverRevision:journal.length,conflicts:[]});
    }});
  context.window = context;
  vm.runInContext(source,context);
  return (cmd,args={})=>context.__AIWRITER_BACKEND__.invoke(cmd,{bookId:'fixture',group:'draft',name:'a.md',...args});
}
let run = open();
await run('write_file',{content:'甲'});
await assert.rejects(run('sync_upload'),/offline/);
const retryId = edits[0].clientChangeId;
assert.equal((await run('sync_status')).toUpload,1);
run = open();
offline = false;
assert.equal((await run('sync_upload')).uploaded,1);
assert.equal(edits.at(-1).clientChangeId,retryId);
assert.equal((await run('sync_status')).toUpload,0);
loseResponse = true;
await run('write_file',{content:'乙'});
await new Promise(resolve=>setImmediate(resolve));
record('draft/b.md','another device');
assert.equal((await run('sync_upload')).rev,2);
assert.equal((await run('sync_download')).written,1);
assert.equal(await run('read_file',{name:'b.md'}),'another device');
await Promise.all(['丙','丁','戊'].map(content=>run('write_file',{content})));
await run('sync_upload');
assert.equal(journal.at(-1).content,'戊');
record('draft/a.md','remote revision');
await run('write_file',{content:'本地修改'});
assert.equal((await run('sync_download')).conflicts,1);
assert.equal((await run('sync_upload')).conflicts,1);
assert.equal(await run('read_file'),'本地修改');
assert.ok(Object.values(JSON.parse(values.get('aiwriter.local.files.fixture'))).some(row=>row.conflict && row.content==='remote revision'));
await run('write_file',{content:'手动合并'});
await run('sync_upload');
assert.equal(journal.at(-1).content,'手动合并');
offline = true;
await run('delete_file');
await assert.rejects(run('sync_upload'),/offline/);
offline = false;
assert.equal((await open()('sync_upload')).deleted,1);
assert.equal(journal.at(-1).operation,'DELETE');
console.log('Connected sync: persistent retries, lost acknowledgements, concurrent edits, conflicts and deletes OK');
