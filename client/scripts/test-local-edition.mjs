import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { indexedDB } from 'fake-indexeddb';
import { unzipSync, zipSync, strToU8 } from 'fflate';
import { preview } from '../src/preview-library.ts';
import { packBooks, unpackBooks, archiveCommand } from '../src/book-archive.ts';

globalThis.indexedDB = indexedDB;
const fixture = { id: 'old', title: '旧书', folders: ['设定', '正文', '空目录'], trash: [], updatedAt: 123,
  files: { '正文/第一章.md': { content: '\ufeff原稿\r\n', modifiedAt: 'old-1' }, '设定/人物.txt': { content: '白鹭城的风铃', modifiedAt: 'old-2' } } };
await new Promise((resolve, reject) => {
  const req = indexedDB.open('aiwriter.preview.library', 1);
  req.onupgradeneeded = () => req.result.createObjectStore('local').put({ books: [fixture], sessions: [], last: fixture.id }, 'library');
  req.onerror = () => reject(req.error);
  req.onsuccess = () => { req.result.close(); resolve(); };
});
const args = { bookId: fixture.id, path: '正文/第一章.md' };
assert.equal((await preview('local_library_current')).lastOpenedBookId, fixture.id);
assert.equal((await preview('local_library_read', args)).content, '\ufeff原稿\r\n');
const updates = await Promise.allSettled(['甲', '乙'].map(content => preview('local_library_write', { ...args, expectedModifiedAt: 'old-1', content })));
assert.equal(updates.filter(result => result.status === 'fulfilled').length, 1);
const now = await preview('local_library_read', args);
assert.equal(now.content, '甲');
assert.equal(updates[0].value.content, '甲');
assert.equal(updates[0].value.size, 3);
for (const path of ['设定/CON.md','设定/人物.txt.', '设定/人物.TXT','a:b.txt']) {
  await assert.rejects(preview('local_library_create_file',{bookId:fixture.id,path}));
}
await assert.rejects(preview('local_library_delete_folder',args));
assert.equal((await preview('local_library_read',args)).content,'甲');
const session = await preview('local_session_create', {bookId:fixture.id,title:'会话'});
await preview('local_session_append', {sessionId:session.id, messageId:'one',role:'user',content:'测试消息'});
await preview('local_session_delete_messages', {sessionId:session.id, messageIds:['one']});
assert.deepEqual(await preview('local_session_messages',{sessionId:session.id}), []);
const backup = await archiveCommand(preview, false, 'backup_project', args);
assert.equal(backup.fileCount, 2);
const bytes = await preview('local_backup_read', args);
const entries = unzipSync(bytes);
entries['1/正文/第一章.md'] = strToU8('篡改');
await assert.rejects(archiveCommand(preview, false, 'import_book_zip', { archive: zipSync(entries) }), /校验失败/);
assert.equal((await preview('local_library_current')).books.length, 1);
const result = await archiveCommand(preview, false, 'restore_backup', args);
assert.equal(result.title, '旧书 (2)');
assert.equal((await preview('local_library_read', { ...args, bookId: result.id })).content, now.content);
const books = await unpackBooks(bytes);
assert.ok(books[0].folders.includes('空目录'));
await assert.rejects(packBooks([{ ...books[0], files: [{path:'../bad.md',content:'bad'}] }]), /无效/);
await assert.rejects(packBooks([{ ...books[0], files: [] }]), /不完整/);
const empty = await preview('local_library_create_book', {title:'仅存对话'});
const emptyArgs = {bookId:empty.id, path:'正文/第一章.md'};
const draft = await preview('local_library_read', emptyArgs);
const saved = await preview('local_library_write', {...emptyArgs, expectedModifiedAt:draft.modifiedAt, content:'上一版'});
await archiveCommand(preview, false, 'backup_project', emptyArgs);
const priorBackup = await preview('local_backup_read', emptyArgs);
await preview('local_library_delete_file', {...emptyArgs, expectedModifiedAt:saved.modifiedAt});
const notes = await preview('local_session_create', {bookId:empty.id, title:'笔记'});
await preview('local_session_append', {sessionId:notes.id, role:'user', content:'待续'});
await assert.rejects(archiveCommand(preview, false, 'backup_project', emptyArgs), /未覆盖/);
assert.deepEqual(await preview('local_backup_read', emptyArgs), priorBackup);
let exported;
const captureExport = (command, params) => {
  if (command === 'local_backup_export') { exported = new Uint8Array(params.bytes); return params.filename; }
  return preview(command, params);
};
await archiveCommand(captureExport, true, 'export_all_data', {});
const restoredBooks = await archiveCommand(preview, false, 'import_book_zip', {archive:exported});
const restoredEmpty = restoredBooks.books.find(book => book.title === '仅存对话 (2)');
assert.equal(restoredEmpty.chapterCount, 0);
assert.equal((await preview('local_library_tree', {bookId:restoredEmpty.id})).length, 2);
const [restoredNotes] = await preview('local_session_list', {bookId:restoredEmpty.id});
assert.equal((await preview('local_session_messages', {sessionId:restoredNotes.id}))[0].content, '待续');
const brokenTree = (command, params) => command === 'local_library_tree' ? [] : preview(command, params);
await assert.rejects(archiveCommand(brokenTree, true, 'export_book_zip', args), /文件清单与目录不一致/);
console.log('Empty books, mixed-library ZIP, retained last backup and inconsistent tree detection OK.');
const sample = Array.from({length: 500}, (_,i) => ({ path: `正文/第${i}章.md`,content: '汉'.repeat(4000) }));
const [longBook] = await preview('local_library_import_books', { books:[{title:'长篇',folders:[],files:sample,sessions:[]}] });
const start = performance.now();
for (let i=0; i<10; i++) {
  const file = {bookId:longBook.id, path:sample[i].path};
  const current = await preview('local_library_read',file);
  await preview('local_library_write', {...file, expectedModifiedAt:current.modifiedAt,content:'更新'});
}
assert.equal((await preview('local_library_read',{bookId:longBook.id,path:sample[499].path})).content, sample[499].content);
console.log('IndexedDB v1 migration, concurrent writes, archive validation, copy restore and 500 chapters OK. In-memory 10 read/write pairs (ms)',Math.round(performance.now()-start));

function storage() {
  const values = new Map();
  return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) };
}
const calls = [];
const context = vm.createContext({ console, indexedDB, URL, URLSearchParams, TextEncoder, TextDecoder, Blob, Response, AbortController,
  crypto, setTimeout, clearTimeout, location:{ search:'' }, addEventListener(){}, dispatchEvent(){},
  localStorage:storage(), sessionStorage:storage(),
  fetch: async (url, options) => {
    assert.equal(url, 'http://localhost:9912/v1/chat/completions');
    const body = JSON.parse(options.body);
    calls.push(body);
    return body.stream ? new Response('data: {"choices":[{"delta":{"content":"完成"}}]}\n\ndata: [DONE]\n\n')
      : Response.json({ choices:[{message:{content:'完成'}}] });
  }
});
context.window = context;
for (const file of ['assets/agent-runtime.js','assets/preview-library.js','frontend-bridge.js']) {
  vm.runInContext(readFileSync(new URL('../web-dist/'+file,import.meta.url),'utf8'),context,{filename:file});
}
const { invoke } = context.__AIWRITER_BACKEND__;
const channel = {id:'fixture',providerId:'custom',model:'fixture',baseUrl:'http://localhost:9912/v1',builtin:false};
await invoke('set_settings',{entries:{channels:JSON.stringify([channel]),active_channel:channel.id}});
await invoke('agent_memory_create',{bookId:args.bookId,content:'已确认北城',status:'CONFIRMED'});
await invoke('agent_memory_create',{bookId:args.bookId,content:'未确认南城',status:'PROPOSED'});
for (const mode of ['chat','agent']) {
  const events=[];
  await invoke('chat_stream',{mode,bookId:args.bookId,message:'请核对白鹭城的风铃设定',onEvent:{onmessage:e=>events.push(e)}});
  assert.ok(events.some(e=>e.type==='done'), JSON.stringify(events.filter(e=>e.type==='error')));
  const sent = JSON.stringify(calls.at(-1).messages);
  assert.ok(sent.includes('设定/人物.txt') && sent.includes('已确认北城') && !sent.includes('未确认南城'), mode);
}
assert.ok(calls.some(call=>call.stream) && calls.some(call=>!call.stream));
console.log('Staged chat and Agent both used relevant local files and confirmed memory through the selected provider.');

async function checkWritingRequest(message, draft, extra = {}) {
  const before = calls.length;
  const events = [];
  await invoke('chat_stream', {mode:'chat', bookId:args.bookId, message, ...extra,
    onEvent:{onmessage:event=>events.push(event)}});
  assert.ok(events.some(event=>event.type==='done'), JSON.stringify(events.filter(event=>event.type==='error')));
  assert.equal(calls.length,before+1,'A writing prompt must make just one provider call');
  const messages = calls.at(-1).messages;
  const instruction = messages.find(item=>item.role==='system').content;
  assert.equal(instruction.includes('这是正文创作请求'), draft, message);
  assert.ok(instruction.includes('附带资料只供参考'));
  if (!extra.regenerateUserMessageId) assert.ok(messages.some(item=>item.role==='user' && item.content.includes(message)));
}
const prompts = JSON.parse(readFileSync(new URL('../evals/writing-quality-dataset.json',import.meta.url),'utf8')).cases;
for (const {prompt} of prompts) await checkWritingRequest(prompt,true);
for (const request of [
  '分析这段描写有什么问题，先不要续写。','怎么描写初冬的月亮？',
  '请创作一份小说大纲','写一段对第三章的点评','这段人物描写怎么样？',
  '不要写正文，只需要几个创作建议。','请先列出提纲，再扩写第一场。',
  '请核对第二章设定。','帮我写一个改善人物描写的提示词。'
]) await checkWritingRequest(request,false);
for (const request of [
  '请描写她如何找到外婆的旧屋。','续写茶馆这一幕，不要给建议。',
  '风吹开了旧仓库的门。通过两人的对白暗示他们是兄妹。'
]) await checkWritingRequest(request,true);
const retry = await preview('local_session_create',{bookId:args.bookId,title:'重试'});
await preview('local_session_append',{sessionId:retry.id,role:'user',messageId:'draft-1',content:'接着写，场景放在早市。'});
await checkWritingRequest('',true,{sessionId:retry.id,regenerateUserMessageId:'draft-1'});
assert.ok(calls.at(-1).messages.some(m=>m.role==='user' && m.content.includes('场景放在早市')));
console.log('Chat drafting, scene briefs, critique, outline, question, mixed requests and regeneration OK.');
