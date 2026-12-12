import assert from "node:assert/strict";
import { EditorWorkspace } from "../src/editor-workspace.ts";

const pause = () => new Promise(resolve => setImmediate(resolve));
function deferred() { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; }
function fixture(storage = new Map()) {
  let legacy = null;
  const listeners = new Set();
  const messages = [];
  const files = new Map([['book/正文/a.md', { content: 'Alpha', revision: 1 }], ['book/正文/b.md', { content: 'Beta', revision: 1 }], ['book/正文/c.md', { content: 'Gamma', revision: 1 }], ['other/正文/a.md', { content: 'Other book', revision: 1 }]]);
  const key = file => `${file.bookId}/${file.group}/${file.name}`;
  let readDelay = null, writeDelay = null, writeError = null;
  const writes = [];
  let state = { bookId: 'book', tree: [{ dir: '正文', files: [{ name: 'a.md' }, { name: 'b.md' }, { name: 'c.md' }] }], openGroup: '', openName: '', fileContent: '', openBaseline: '', fileWords: 0, fileReloadTick: 0, saveState: 'idle', editorTextSnapshot: null, auditPromptedFor: '', centerView: 'editor', bookLoadingId: '', showToast: text => messages.push(text), init: async () => {}, selectBook: async bookId => { store.setState({ bookId, openGroup: '', openName: '', fileContent: '', openBaseline: '', fileWords: 0, fileReloadTick: 0, saveState: 'idle', editorTextSnapshot: null, auditPromptedFor: '' }); return true; } };
  const store = { getState: () => state, setState(patch) { const old = state; state = { ...state, ...(typeof patch === 'function' ? patch(state) : patch) }; for (const listener of listeners) listener(state, old); }, subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); } };
  state.renameAssetFile = async (group, from, to) => {
    to = to.endsWith('.md') ? to : to + '.md';
    const file = { bookId: state.bookId, group, name: from };
    const value = files.get(key(file));
    files.delete(key(file)); files.set(key({ ...file, name: to }), value);
    store.setState({ tree: state.tree.map(g => g.dir === group ? { ...g, files: g.files.map(f => f.name === from ? { ...f, name: to } : f) } : g), ...(state.openName === from ? { openName: to, fileReloadTick: state.fileReloadTick + 1 } : {}) });
  };
  state.deleteAssetFile = async (group, name) => {
    files.delete(key({ bookId: state.bookId, group, name }));
    store.setState({ tree: state.tree.map(g => g.dir === group ? { ...g, files: g.files.filter(f => f.name !== name) } : g), ...(state.openName === name ? { openName: '', openGroup: '', fileContent: '', openBaseline: '' } : {}) });
  };
  state.renameFolder = async (from, to) => {
    for (const [filename, value] of [...files]) if (filename.startsWith(state.bookId + '/' + from + '/')) { files.delete(filename); files.set(filename.replace('/' + from + '/', '/' + to + '/'), value); }
    store.setState({ tree: state.tree.map(g => g.dir === from ? { ...g, dir: to } : g) });
    return true;
  };
  state.deleteFolder = async group => { store.setState({ tree: state.tree.filter(g => g.dir !== group) }); return true; };
  const workspace = new EditorWorkspace({ store, React: {}, storage: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) }, read: async file => { const wait = readDelay; readDelay = null; if (wait) await wait.promise; const result = files.get(key(file)); if (!result) throw new Error('File missing'); return { ...result }; }, write: async (file, revision, content) => { writes.push({ ...file, content }); if (writeDelay) { const wait = writeDelay; writeDelay = null; await wait.promise; } if (writeError) throw new Error(writeError); const old = files.get(key(file)); if (old.revision !== revision) throw new Error('Revision conflict'); const result = { content, revision: old.revision + 1 }; files.set(key(file), result); return { revision: result.revision, words: content.length }; }, getLegacy: () => legacy, setLegacy: value => { legacy = value; }, busy: () => false, persist: () => {} });
  return { workspace, store, storage, files, writes, messages, delayRead: () => readDelay = deferred(), delayWrite: () => writeDelay = deferred(), failWrite: message => { writeError = message; } };
}

// Opening is routed by the selected pane; background autosave uses the original document.
{
  const f = fixture(), w = f.workspace;
  assert.equal(await w.open('正文', 'a.md'), true);
  w.enableSplit();
  assert.equal(w.state.active, 'left');
  assert.equal(w.state.panes.right.openName, '');
  w.activate('right');
  await f.store.getState().openFile('正文', 'b.md');
  assert.equal(w.state.panes.left.openName, 'a.md');
  assert.equal(w.state.panes.right.openName, 'b.md');
  w.setContent('left', 'Alpha edited');
  w.setContent('right', 'Beta edited');
  await w.saveAll();
  assert.equal(f.files.get('book/正文/a.md').content, 'Alpha edited');
  assert.equal(f.files.get('book/正文/b.md').content, 'Beta edited');
  assert.equal(f.store.getState().openName, 'b.md');
  await w.open('正文', 'a.md', 'right');
  assert.equal(w.state.active, 'left');
  assert.equal(w.state.panes.right.openName, 'b.md');
  console.log('routing, duplicate ownership and independent saves: ok');
}

// Inactive tabs do not override the selected pane when opening from the file tree.
{
  const f = fixture(), w = f.workspace;
  await f.store.getState().openFile('正文', 'a.md');
  await f.store.getState().openFile('正文', 'b.md');
  w.enableSplit();
  w.activate('right');
  await f.store.getState().openFile('正文', 'a.md');
  assert.equal(w.state.active, 'right');
  assert.equal(w.state.panes.left.openName, 'b.md');
  assert.equal(w.state.panes.right.openName, 'a.md');
  assert.deepEqual(w.state.panes.left.tabs.map(tab => tab.name), ['b.md']);

  await f.store.getState().openFile('正文', 'c.md');
  w.activate('left');
  await f.store.getState().openFileByName('a.md');
  assert.equal(w.state.active, 'left');
  assert.equal(w.state.panes.left.openName, 'a.md');
  assert.equal(w.state.panes.right.openName, 'c.md');
  assert.deepEqual(w.state.panes.right.tabs.map(tab => tab.name), ['c.md']);

  await w.closeTab('left', { bookId: 'book', group: '正文', name: 'a.md' });
  assert.equal(w.state.panes.left.openName, 'b.md');
  assert.equal(w.state.panes.right.openName, 'c.md');
  console.log('file-tree opens transfer inactive tabs to the selected pane: ok');
}

// Failed navigation keeps the historical tab and the original drafts in place.
{
  const f = fixture(), w = f.workspace;
  await w.open('正文', 'a.md'); await w.open('正文', 'b.md');
  w.enableSplit(); await w.open('正文', 'c.md', 'right');
  w.setContent('right', 'Unsaved right draft'); f.failWrite('Disk full');
  assert.equal(await f.store.getState().openFile('正文', 'a.md'), false);
  assert.equal(w.state.panes.right.openName, 'c.md');
  assert.equal(w.state.panes.right.fileContent, 'Unsaved right draft');
  assert.deepEqual(w.state.panes.left.tabs.map(tab => tab.name), ['a.md', 'b.md']);
  console.log('failed saves retain historical tabs and drafts during transfer: ok');
}
{
  const f = fixture(), w = f.workspace;
  await w.open('正文', 'a.md'); await w.open('正文', 'b.md');
  w.enableSplit(); w.activate('right');
  const delay = f.delayRead();
  const opening = f.store.getState().openFile('正文', 'a.md');
  await pause();
  assert.deepEqual(w.state.panes.left.tabs.map(tab => tab.name), ['a.md', 'b.md']);
  delay.reject(new Error('Read failed'));
  assert.equal(await opening, false);
  assert.equal(w.state.panes.left.openName, 'b.md');
  assert.equal(w.state.panes.right.openName, '');
  assert.deepEqual(w.state.panes.left.tabs.map(tab => tab.name), ['a.md', 'b.md']);
  console.log('failed reads retain historical tabs in their original pane: ok');
}

// A slow read in one pane may finish after focus moves; a newer read supersedes it.
{
  const f = fixture(), w = f.workspace;
  await w.open('正文', 'a.md');
  w.enableSplit();
  const delay = f.delayRead();
  const first = w.open('正文', 'b.md', 'right');
  await pause();
  w.activate('left');
  delay.resolve();
  assert.equal(await first, true);
  assert.equal(w.state.active, 'left');
  assert.equal(w.state.panes.right.openName, 'b.md');
  const delay2 = f.delayRead();
  const old = w.open('正文', 'c.md', 'right');
  await pause();
  const latest = w.open('正文', 'b.md', 'right');
  delay2.resolve();
  await Promise.all([old, latest]);
  assert.equal(w.state.panes.right.openName, 'b.md');
  console.log('late reads and rapid file navigation: ok');
}

// Save failures preserve both panes and prevent merge, file replacement and book navigation.
{
  const f = fixture(), w = f.workspace;
  await w.open('正文', 'a.md'); w.enableSplit(); await w.open('正文', 'b.md', 'right');
  w.setContent('left', 'Unsaved draft'); f.failWrite('Disk full');
  assert.equal(await w.merge(), false);
  assert.equal(w.state.split, true);
  assert.equal(w.state.panes.left.fileContent, 'Unsaved draft');
  assert.equal(await f.store.getState().selectBook('other'), false);
  assert.equal(w.state.bookId, 'book');
  assert.equal(w.state.panes.left.saveState, 'error');
  console.log('save failures block merge and navigation without losing drafts: ok');
}

// Optimistic revision conflicts never overwrite a newer disk version.
{
  const f = fixture(), w = f.workspace;
  await w.open('正文', 'a.md');
  w.setContent('left', 'My version');
  f.files.set('book/正文/a.md', { content: 'External version', revision: 2 });
  assert.equal(await w.save('left'), false);
  assert.equal(f.files.get('book/正文/a.md').content, 'External version');
  assert.equal(w.state.panes.left.fileContent, 'My version');
  console.log('revision conflict preserves both local and disk content: ok');
}

// Changes made while a write is in flight remain dirty and receive their own revision.
{
  const f = fixture(), w = f.workspace;
  await w.open('正文', 'a.md'); w.setContent('left', 'Draft 1');
  const delayed = f.delayWrite(), saving = w.save('left');
  await pause(); w.setContent('left', 'Draft 2'); delayed.resolve();
  assert.equal(await saving, false);
  assert.equal(w.state.panes.left.saveState, 'dirty');
  assert.equal(await w.save('left'), true);
  assert.equal(f.files.get('book/正文/a.md').content, 'Draft 2');
  console.log('edits during an in-flight save: ok');
}

// Composition cannot be flushed halfway through an IME transaction.
{
  const f = fixture(), w = f.workspace;
  await w.open('正文', 'a.md');
  const editor = { view: { composing: true } };
  w.registerEditor('left', editor);
  w.setContent('left', '正在输入');
  assert.equal(await w.open('正文', 'b.md'), false);
  assert.equal(w.state.panes.left.openName, 'a.md');
  assert.equal(f.writes.length, 0);
  editor.view.composing = false;
  assert.equal(await w.open('正文', 'b.md'), true);
  assert.equal(f.files.get('book/正文/a.md').content, '正在输入');
  console.log('IME composition protection: ok');
}

// Restore only layout metadata; file bodies are read from disk with fresh revisions.
{
  const f = fixture(), w = f.workspace;
  await w.open('正文', 'a.md'); w.enableSplit(); await w.open('正文', 'b.md', 'right'); w.setRatio(.63);
  w.persist();
  const next = fixture(f.storage), restored = next.workspace;
  next.files.set('book/正文/b.md', { content: 'Fresh disk version', revision: 8 });
  await restored.restore();
  assert.equal(restored.state.split, true);
  assert.equal(restored.state.active, 'right');
  assert.equal(restored.state.ratio, .63);
  assert.equal(restored.state.panes.left.openName, 'a.md');
  assert.equal(restored.state.panes.right.fileContent, 'Fresh disk version');
  assert.equal(next.store.getState().openName, 'b.md');
  next.store.setState({ tree: [{ dir: '正文', files: [{ name: 'a.md' }] }] });
  await restored.restore();
  assert.equal(restored.state.panes.right.openName, '');
  console.log('per-book restore, fresh revisions and removed files: ok');
}

// Closing a tab affects only its own pane; stale editor snapshots are ignored.
{
  const f = fixture(), w = f.workspace;
  await w.open('正文', 'a.md'); w.enableSplit(); await w.open('正文', 'b.md', 'right');
  const old = w.document('right');
  await w.open('正文', 'c.md', 'right');
  w.setContent('right', 'Wrong target', { document: old });
  assert.equal(w.state.panes.right.fileContent, 'Gamma');
  await assert.rejects(w.saveDocument('right', old, 'Wrong target'));
  await w.closeTab('right', { bookId: 'book', group: '正文', name: 'c.md' });
  assert.equal(w.state.panes.right.openName, 'b.md');
  assert.equal(w.state.panes.left.openName, 'a.md');
  assert.equal(await w.merge(), true);
  assert.equal(w.state.panes[w.state.active].openName, 'b.md');
  w.enableSplit();
  assert.equal(w.state.panes.left.openName, 'b.md');
  assert.equal(w.state.panes.right.openName, '');
  console.log('independent tabs, stale AI snapshots and merge retention: ok');
}

// File operations reconcile inactive panes too, retaining their contents and version identity.
{
  const f = fixture(), w = f.workspace;
  await w.open('正文', 'a.md'); w.enableSplit(); await w.open('正文', 'b.md', 'right');
  await f.store.getState().renameAssetFile('正文', 'a.md', 'renamed');
  assert.equal(w.state.panes.left.openName, 'renamed.md');
  assert.equal(w.state.panes.right.openName, 'b.md');
  w.setContent('left', 'After rename'); assert.equal(await w.save('left'), true);
  assert.equal(f.files.get('book/正文/renamed.md').content, 'After rename');
  await f.store.getState().renameFolder('正文', '章节');
  assert.equal(w.state.panes.left.openGroup, '章节');
  assert.equal(w.state.panes.right.openGroup, '章节');
  await f.store.getState().deleteAssetFile('章节', 'renamed.md');
  assert.equal(w.state.panes.left.openName, '');
  assert.equal(w.state.panes.left.tabs.length, 0);
  assert.equal(w.state.panes.right.openName, 'b.md');
  await f.store.getState().deleteFolder('章节');
  assert.equal(w.state.panes.right.openName, '');
  console.log('rename and delete reconciliation across both panes: ok');
}

// Concurrent opens of the same new file reserve a single owning pane.
{
  const f = fixture(), w = f.workspace;
  w.enableSplit();
  await Promise.all([w.open('正文', 'a.md', 'left'), w.open('正文', 'a.md', 'right')]);
  assert.equal(Object.values(w.state.panes).filter(p => p.openName === 'a.md').length, 1);
  console.log('concurrent duplicate file ownership: ok');
}

// A previous pane edited again while saving another pane must block leaving the workspace.
{
  const f = fixture(), w = f.workspace;
  await w.open('正文', 'a.md'); w.enableSplit(); await w.open('正文', 'b.md', 'right');
  w.setContent('right', 'Right draft');
  const delay = f.delayWrite(); const saving = w.saveAll();
  await pause(); w.setContent('left', 'New left draft'); delay.resolve();
  assert.equal(await saving, false);
  assert.equal(w.state.panes.left.saveState, 'dirty');
  console.log('new edits in a previously saved pane block workspace exit: ok');
}

console.log('All split editor workspace tests passed.');
