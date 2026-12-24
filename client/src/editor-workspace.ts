import type * as React from "react";

export type PaneId = "left" | "right";
export interface EditorFile { bookId: string; group: string; name: string }
export interface EditorDocument extends EditorFile {
  reloadTick: number;
}
type State = Record<string, any>;
type Listener = () => void;
type SaveState = "idle" | "dirty" | "saving" | "saved" | "error";
interface Pane {
  openGroup: string;
  openName: string;
  fileContent: string;
  openBaseline: string;
  fileWords: number;
  fileReloadTick: number;
  saveState: SaveState;
  editorTextSnapshot: any;
  auditPromptedFor: string;
  revision: string | number | null;
  savedContent: string;
  tabs: EditorFile[];
  loading: boolean;
  error: string;
  retry: EditorFile | null;
  opening: EditorFile | null;
  request: number;
}
interface Store {
  getState(): State;
  setState(patch: State | ((state: State) => State)): void;
  subscribe(listener: (state: State, previous: State) => void): () => void;
}
interface Bindings {
  store: Store;
  React: typeof React;
  read(file: EditorFile): Promise<{ content: string; revision: string | number }>;
  write(file: EditorFile, revision: string | number, content: string): Promise<{ words: number; revision: string | number }>;
  getLegacy(): any;
  setLegacy(value: any): void;
  busy(): boolean;
  persist(): void;
  onSaved?(file: EditorFile, baseline: string, content: string, snapshot: any): boolean | void;
  storage?: Pick<Storage, "getItem" | "setItem">;
}
export interface WorkspaceState {
  split: boolean;
  active: PaneId;
  ratio: number;
  bookId: string;
  panes: Record<PaneId, Pane>;
}

const ids: PaneId[] = ["left", "right"];
const fields = ["openGroup", "openName", "fileContent", "openBaseline", "fileWords", "fileReloadTick", "saveState", "editorTextSnapshot", "auditPromptedFor"] as const;
const blank = (): Pane => ({ openGroup: "", openName: "", fileContent: "", openBaseline: "", fileWords: 0, fileReloadTick: 0, saveState: "idle", editorTextSnapshot: null, auditPromptedFor: "", revision: null, savedContent: "", tabs: [], loading: false, error: "", retry: null, opening: null, request: 0 });
const equalFile = (a: EditorFile, b: EditorFile) => a.bookId === b.bookId && a.group === b.group && a.name === b.name;
const within = (path: string, folder: string) => path === folder || path.startsWith(folder + "/");
const sameDocument = (a: EditorDocument, b: EditorDocument) => equalFile(a, b) && a.reloadTick === b.reloadTick;
const wordCount = (text: string) => text.replace(/\s/g, "").length;

/** One immutable pane snapshot per editor; background callbacks never read the active pane. */
export class EditorWorkspace {
  state: WorkspaceState;
  private listeners = new Set<Listener>();
  private facades = new Map<PaneId, any>();
  private flushers = new Map<PaneId, { flush: () => Promise<boolean> | boolean; pending: () => boolean }>();
  private guards = new Map<PaneId, (target: State) => Promise<boolean> | boolean>();
  private editors = new Map<PaneId, any>();
  private saves = new Map<PaneId, Promise<boolean>>();
  private timers = new Map<PaneId, { first: number; handle: ReturnType<typeof setTimeout> }>();
  private cancelSave(id: PaneId) {
    const job = this.timers.get(id);
    if (job) clearTimeout(job.handle);
    this.timers.delete(id);
  }
  private autosave(id: PaneId, doc: EditorDocument) {
    if (typeof window === "undefined" || !doc.name) return;
    const first = this.timers.get(id)?.first ?? Date.now();
    this.cancelSave(id);
    const handle = setTimeout(() => {
      this.timers.delete(id);
      if (this.disposed || !sameDocument(doc, this.document(id))) return;
      if (this.bindings.busy() || this.pending(id)) { this.autosave(id, doc); return; }
      void this.save(id);
    }, Math.max(0, Math.min(2000, first + 15000 - Date.now())));
    this.timers.set(id, { first, handle });
  }
  private publishing = false;
  private restoring = 0;
  private initializing = false;
  private epoch = 0;
  private restoreRequests = new Map<string, any>();
  private storage?: Pick<Storage, "getItem" | "setItem">;
  private original: State;
  private disposed = false;
  private legacyMutation = 0;
  private bindings: Bindings;

  constructor(bindings: Bindings) {
    this.bindings = bindings;
    this.storage = bindings.storage ?? (typeof localStorage !== "undefined" ? localStorage : undefined);
    this.original = { ...bindings.store.getState() };
    this.state = { split: false, active: "left", ratio: .5, bookId: this.original.bookId || "", panes: { left: blank(), right: blank() } };
    this.adoptLegacy(this.original);
    bindings.store.subscribe((state, previous) => {
      if (this.publishing || this.legacyMutation || this.disposed) return;
      if (state.bookId !== previous.bookId) {
        ids.forEach(id => this.cancelSave(id));
        this.persist();
        this.epoch++;
        this.state = { split: false, active: "left", ratio: .5, bookId: state.bookId || "", panes: { left: blank(), right: blank() } };
      }
      this.adoptLegacy(state);
      this.emit(false);
      if (state.centerView !== previous.centerView) this.persist();
    });
    this.installActions();
  }

  subscribe = (listener: Listener) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  getSnapshot = () => this.state;
  document(id: PaneId): EditorDocument {
    const p = this.state.panes[id];
    return { bookId: this.state.bookId, group: p.openGroup, name: p.openName, reloadTick: p.fileReloadTick };
  }
  private exists(file: EditorFile) {
    return this.bindings.store.getState().tree.some((g: any) => g.dir === file.group && g.files.some((f: any) => f.name === file.name));
  }
  private patch(id: PaneId, patch: Partial<Pane>, persist = true) {
    this.state = { ...this.state, panes: { ...this.state.panes, [id]: { ...this.state.panes[id], ...patch } } };
    this.publish();
    this.emit(persist);
  }
  private emit(persist = true) {
    for (const listener of this.listeners) listener();
    if (persist) this.persist();
  }
  private adoptLegacy(state: State) {
    const id = this.state.active;
    const p = this.state.panes[id];
    if (!fields.some(key => p[key] !== state[key])) return;
    const patch: any = Object.fromEntries(fields.map(key => [key, state[key]]));
    const legacy = this.bindings.getLegacy();
    if (legacy && legacy.bookId === state.bookId && legacy.group === state.openGroup && legacy.name === state.openName) {
      patch.revision = legacy.revision;
      patch.savedContent = legacy.content;
    }
    if (state.openName && state.openGroup) patch.tabs = this.addTab(p.tabs, { bookId: state.bookId, group: state.openGroup, name: state.openName });
    this.state = { ...this.state, panes: { ...this.state.panes, [id]: { ...p, ...patch } } };
  }
  private publish(extra: State = {}) {
    const p = this.state.panes[this.state.active];
    this.bindings.setLegacy(p.openName && p.revision !== null ? { ...this.document(this.state.active), revision: p.revision, content: p.savedContent } : null);
    this.publishing = true;
    try { this.bindings.store.setState({ ...Object.fromEntries(fields.map(key => [key, p[key]])), ...extra }); }
    finally { this.publishing = false; }
  }
  private addTab(tabs: EditorFile[], file: EditorFile) {
    return tabs.some(tab => equalFile(tab, file)) ? tabs : [...tabs, file].slice(-20);
  }
  activate = (id: PaneId) => {
    if (!this.state.split && id !== this.state.active) return;
    if (this.state.active === id) return;
    this.state = { ...this.state, active: id };
    this.publish();
    this.emit();
  };
  setRatio = (ratio: number) => {
    this.state = { ...this.state, ratio: Math.min(.8, Math.max(.2, Number.isFinite(ratio) ? ratio : .5)) };
    this.emit();
  };
  enableSplit = () => {
    if (this.state.split) return;
    if (this.state.active === "right") {
      this.state = { ...this.state, panes: { left: this.state.panes.right, right: blank() }, active: "left" };
    }
    this.state = { ...this.state, split: true, ratio: .5, panes: { ...this.state.panes, right: blank() } };
    this.publish();
    this.emit();
  };
  merge = async () => {
    if (!await this.beforeLeave({ close: true }) || !await this.saveAll()) return false;
    const keep = this.state.active;
    const other = keep === "left" ? "right" : "left";
    this.state = { ...this.state, split: false, panes: { ...this.state.panes, [other]: blank() } };
    this.publish();
    this.emit();
    return true;
  };

  async open(group: string, name: string, target: PaneId = this.state.active, options: { restore?: boolean } = {}) {
    const bookId = this.state.bookId;
    if (!bookId || !group || !name) return false;
    const file = { bookId, group, name };
    if (!options.restore) {
      // Only a displayed document or pending read owns an editor. Historical
      // tabs must not redirect a file-tree open away from the selected pane.
      const owner = ids.find(id => (this.state.split || id === this.state.active) && (equalFile(this.document(id), file) || this.state.panes[id].opening && equalFile(this.state.panes[id].opening!, file)));
      if (owner) target = owner;
      this.activate(target);
      if (equalFile(this.document(target), file)) {
        this.patch(target, { request: this.state.panes[target].request + 1, loading: false, error: "", retry: null, opening: null });
        this.publish({ centerView: "editor", mobileReadMode: true });
        this.persist();
        this.editors.get(target)?.commands.focus();
        return true;
      }
    }
    const id = target;
    const request = this.state.panes[id].request + 1;
    const epoch = this.epoch;
    this.patch(id, { request, opening: file });
    const current = () => epoch === this.epoch && this.state.bookId === bookId && this.state.panes[id].request === request;
    const cancel = () => { if (current()) this.patch(id, { opening: null, loading: false }); return false; };
    if (!await this.guard(id, { bookId, group, name }) || !current()) return cancel();
    if (this.bindings.busy()) { this.toast("资料修改正在提交，请稍后打开文件"); return cancel(); }
    if (!await this.save(id, { refreshUnchanged: true }) || !current()) return cancel();
    const previous = this.document(id);
    const previousContent = this.state.panes[id].fileContent;
    this.patch(id, { loading: true, error: "", retry: null });
    try {
      const result = await this.bindings.read(file);
      if (!current()) return false;
      const pane = this.state.panes[id];
      if (!sameDocument(previous, this.document(id)) || pane.fileContent !== previousContent || this.pending(id)) {
        this.patch(id, { loading: false, opening: null });
        this.toast("打开期间稿件有新修改，已保留当前内容，请重新选择文件");
        return false;
      }
      // Transfer the historical tab only after navigation and loading succeed,
      // so failed opens retain the previous tabs in both panes.
      for (const other of ids) {
        if (other === id) continue;
        const tabs = this.state.panes[other].tabs;
        if (tabs.some(tab => equalFile(tab, file))) this.patch(other, { tabs: tabs.filter(tab => !equalFile(tab, file)) });
      }
      this.patch(id, { openGroup: group, openName: name, fileContent: result.content, savedContent: result.content, openBaseline: result.content, fileWords: wordCount(result.content), revision: result.revision, saveState: "idle", editorTextSnapshot: null, auditPromptedFor: "", fileReloadTick: pane.fileReloadTick + 1, tabs: this.addTab(pane.tabs, file), loading: false, opening: null });
      if (!options.restore) this.publish({ centerView: "editor", mobileReadMode: true });
      this.persist();
      this.bindings.persist();
      return true;
    } catch (error) {
      if (current()) {
        this.patch(id, { loading: false, opening: null, error: `打开失败：${this.message(error)}`, retry: file });
        this.toast(`打开《${name}》失败：${this.message(error)}`);
      }
      return false;
    }
  }
  private pending(id: PaneId) {
    const editor = this.editors.get(id);
    return !!editor?.view?.composing || !!this.flushers.get(id)?.pending();
  }
  setContent(id: PaneId, content: string, snapshot?: any) {
    const doc = this.document(id);
    if (snapshot?.document && !sameDocument(snapshot.document, doc)) return;
    const p = this.state.panes[id];
    if (p.fileContent === content) { if (snapshot) this.patch(id, { editorTextSnapshot: snapshot }, false); return; }
    this.patch(id, { fileContent: content, fileWords: wordCount(content), editorTextSnapshot: snapshot ?? null, saveState: "dirty" }, false);
    this.autosave(id, doc);
    if (typeof window !== "undefined" && doc.name) {
      window.dispatchEvent(new CustomEvent("aiwriter:draft", { detail: { ...doc, revision: p.revision, content, baseline: p.savedContent } }));
    }
  }
  async save(id: PaneId, options: { refreshUnchanged?: boolean } = {}): Promise<boolean> {
    const previous = this.saves.get(id) ?? Promise.resolve(true);
    const work = previous.catch(() => false).then(() => this.saveNow(id, options));
    this.saves.set(id, work);
    try { return await work; }
    finally { if (this.saves.get(id) === work) this.saves.delete(id); }
  }
  private async saveNow(id: PaneId, options: { refreshUnchanged?: boolean }) {
    const file = this.document(id);
    if (!file.name) return true;
    const epoch = this.epoch;
    const isCurrent = () => epoch === this.epoch && sameDocument(file, this.document(id));
    if (this.bindings.busy()) return false;
    if (this.editors.get(id)?.view?.composing) { this.toast("请完成当前输入，再切换或保存文件"); return false; }
    const flusher = this.flushers.get(id);
    if (flusher && !await flusher.flush() || !isCurrent()) return false;
    const p = this.state.panes[id];
    const content = p.fileContent;
    if (p.revision === null) { this.patch(id, { saveState: "error" }, false); this.toast("文件版本尚未载入，请重试打开文件"); return false; }
    try {
      if (content === p.savedContent) {
        if (options.refreshUnchanged) {
          const latest = await this.bindings.read(file);
          if (!isCurrent() || this.state.panes[id].fileContent !== content || this.pending(id)) return false;
          if (latest.revision !== p.revision) this.patch(id, { fileContent: latest.content, savedContent: latest.content, openBaseline: latest.content, fileWords: wordCount(latest.content), revision: latest.revision, fileReloadTick: p.fileReloadTick + 1, editorTextSnapshot: null, saveState: "idle" });
        }
        if (isCurrent()) this.patch(id, { saveState: "idle" }, false);
        return isCurrent();
      }
      this.patch(id, { saveState: "saving" }, false);
      const result = await this.bindings.write(file, p.revision, content);
      if (!isCurrent()) return false;
      const unchanged = this.state.panes[id].fileContent === content && !this.pending(id);
      if (unchanged) this.cancelSave(id);
      if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("aiwriter:saved", { detail: { ...file, content, revision: result.revision, unchanged } }));
      this.patch(id, { revision: result.revision, savedContent: content, saveState: unchanged ? "saved" : "dirty" }, false);
      const state = this.bindings.store.getState();
      this.bindings.store.setState({ tree: state.tree.map((g: any) => g.dir === file.group ? { ...g, files: g.files.map((f: any) => f.name === file.name ? { ...f, chars: result.words, ...(file.group === "正文" ? { draft: false, hasBodyText: !!content.trim() } : {}) } : f) } : g) });
      if (p.auditPromptedFor !== file.name && this.bindings.onSaved?.(file, p.openBaseline, content, p.editorTextSnapshot)) this.patch(id, { auditPromptedFor: file.name }, false);
      return unchanged;
    } catch (error) {
      if (isCurrent()) {
        this.patch(id, { saveState: "error" }, false);
        this.toast(`《${file.name}》保存失败：${this.message(error)}`, { label: "重试保存", run: () => { if (isCurrent()) void this.save(id); } });
      }
      return false;
    }
  }
  async saveDocument(id: PaneId, document: EditorDocument, content: string) {
    if (!sameDocument(document, this.document(id))) throw new Error("文件已切换，旧编辑内容已保留在原编辑器");
    this.setContent(id, content);
    // Used by the mobile flusher itself: avoid recursively invoking that flusher.
    const flusher = this.flushers.get(id);
    this.flushers.delete(id);
    try { if (!await this.saveNow(id, {})) throw new Error("稿件保存未完成，请重试"); }
    finally { if (flusher && !this.flushers.has(id)) this.flushers.set(id, flusher); }
  }
  async saveAll() {
    for (const id of ids) if (!await this.save(id)) return false;
    return ids.every(id => {
      const p = this.state.panes[id];
      return !p.openName || p.fileContent === p.savedContent && !["dirty", "saving", "error"].includes(p.saveState) && !this.pending(id);
    });
  }
  async closeTab(id: PaneId, file: EditorFile) {
    if (file.bookId !== this.state.bookId) return false;
    const p = this.state.panes[id];
    const tabs = p.tabs.filter(tab => !equalFile(tab, file));
    if (equalFile(this.document(id), file)) {
      if (!await this.guard(id, { close: true }) || !await this.save(id)) return false;
      const at = p.tabs.findIndex(tab => equalFile(tab, file));
      const next = tabs[Math.max(0, at - 1)];
      if (next) { if (!await this.open(next.group, next.name, id)) return false; }
      else this.clear(id);
    }
    this.patch(id, { tabs: this.state.panes[id].tabs.filter(tab => !equalFile(tab, file)) });
    return true;
  }
  clear(id: PaneId) {
    const p = this.state.panes[id];
    this.patch(id, { ...blank(), tabs: p.tabs, request: p.request + 1, fileReloadTick: p.fileReloadTick + 1 });
  }
  registerFlush(id: PaneId, flush: () => Promise<boolean> | boolean, pending: () => boolean = () => false) {
    const entry = { flush, pending };
    this.flushers.set(id, entry);
    return () => { if (this.flushers.get(id) === entry) this.flushers.delete(id); };
  }
  registerGuard(id: PaneId, guard: (target: State) => Promise<boolean> | boolean) {
    this.guards.set(id, guard);
    return () => { if (this.guards.get(id) === guard) this.guards.delete(id); };
  }
  registerEditor(id: PaneId, editor: any) {
    if (editor) this.editors.set(id, editor);
    return () => { if (this.editors.get(id) === editor) this.editors.delete(id); };
  }
  setTabs(id: PaneId, value: EditorFile[] | ((tabs: EditorFile[]) => EditorFile[])) {
    const tabs = typeof value === "function" ? value(this.state.panes[id].tabs) : value;
    if (tabs !== this.state.panes[id].tabs) this.patch(id, { tabs: tabs.slice(-20) });
  }
  async flushBuffers() {
    for (const id of ids) {
      if (this.editors.get(id)?.view?.composing) return false;
      if (this.flushers.has(id) && !await this.flushers.get(id)!.flush()) return false;
    }
    return true;
  }
  hasPendingBuffers() { return ids.some(id => this.pending(id)); }
  private async guard(id: PaneId, target: State) { return (await this.guards.get(id)?.(target)) !== false; }
  async beforeLeave(target: State) {
    for (const id of ids) if (!await this.guard(id, target)) return false;
    return this.saveAll();
  }
  private toast(text: string, action?: any) { this.bindings.store.getState().showToast(text, action); }
  private message(error: unknown) { return error instanceof Error ? error.message : String(error); }

  persist() {
    if (!this.state.bookId || this.restoring || this.initializing || this.bindings.store.getState().bookLoadingId) return;
    try {
      this.storage?.setItem(`aiwriter.editorWorkspace.v1.${this.state.bookId}`, JSON.stringify({ version: 1, split: this.state.split, active: this.state.active, ratio: this.state.ratio, view: this.bindings.store.getState().centerView, panes: Object.fromEntries(ids.map(id => [id, this.state.panes[id].retry ?? (this.state.panes[id].openName ? this.document(id) : null)])) }));
    } catch { /* Editing remains available when layout storage is full. */ }
  }
  private readLayout(bookId: string): any {
    try { const data = JSON.parse(this.storage?.getItem(`aiwriter.editorWorkspace.v1.${bookId}`) || "null"); return data?.version === 1 ? data : null; }
    catch { return null; }
  }
  async restore(layout = this.readLayout(this.state.bookId)) {
    if (!layout) return;
    const epoch = this.epoch;
    this.restoring++;
    try {
      this.state = { ...this.state, split: layout.split === true, ratio: Math.min(.8, Math.max(.2, Number(layout.ratio) || .5)), active: layout.active === "right" ? "right" : "left" };
      // Clear the legacy startup file before restoring the two saved documents.
      for (const id of ids) { this.clear(id); this.patch(id, { tabs: [] }); }
      const seen = new Set<string>();
      for (const id of ids) {
        const file = layout.panes?.[id];
        if (epoch !== this.epoch) return;
        if (!file || typeof file.group !== "string" || typeof file.name !== "string" || !this.exists({ ...file, bookId: this.state.bookId })) continue;
        const key = file.group + "\u001f" + file.name;
        if (seen.has(key)) continue;
        seen.add(key);
        await this.open(file.group, file.name, id, { restore: true });
      }
      this.publish(layout.view === "editor" ? { centerView: "editor" } : {});
      this.emit(false);
    } finally { this.restoring--; }
  }

  private async mutation(name: string, args: any[]) {
    const epoch = this.epoch;
    const bookId = this.state.bookId;
    if (!await this.beforeLeave({ close: true })) return false;
    const captured = { ...this.state.panes };
    // Legacy mutation handlers operate on the compatibility fields. Suspend
    // that projection while reconciling both panes from the same pre-mutation state.
    this.legacyMutation++;
    const editable = [...this.editors.values()].map(editor => [editor, editor.isEditable] as const);
    for (const [editor] of editable) if (!editor.isDestroyed) editor.setEditable(false);
    let result;
    try { result = await this.original[name](...args); }
    finally {
      this.legacyMutation--;
      for (const [editor, wasEditable] of editable) if (!editor.isDestroyed) editor.setEditable(wasEditable);
    }
    if (epoch !== this.epoch || bookId !== this.state.bookId) return result;
    const state = this.bindings.store.getState();
    for (const id of ids) {
      const p = captured[id];
      let tabs = p.tabs;
      let group = p.openGroup;
      let fileName = p.openName;
      if (name === "renameAssetFile") {
        const to = args[2].trim().endsWith(".md") ? args[2].trim() : args[2].trim() + ".md";
        if (state.tree.some((g: any) => g.dir === args[0] && g.files.some((f: any) => f.name === to))) {
          tabs = tabs.map(tab => tab.group === args[0] && tab.name === args[1] ? { ...tab, name: to } : tab);
          if (group === args[0] && fileName === args[1]) fileName = to;
        }
      } else if (name === "renameFolder" && result === true) {
        const to = (args[0].includes("/") ? args[0].slice(0, args[0].lastIndexOf("/") + 1) : "") + args[1].trim();
        tabs = tabs.map(tab => within(tab.group, args[0]) ? { ...tab, group: to + tab.group.slice(args[0].length) } : tab);
        if (within(group, args[0])) group = to + group.slice(args[0].length);
      }
      tabs = tabs.filter((file, index, all) => this.exists(file) && all.findIndex(other => equalFile(other, file)) === index);
      if (fileName && !this.exists({ bookId, group, name: fileName })) { this.clear(id); this.patch(id, { tabs }); }
      else this.patch(id, { tabs, openGroup: group, openName: fileName, ...(group !== p.openGroup || fileName !== p.openName ? { fileReloadTick: p.fileReloadTick + 1 } : {}) });
    }
    this.emit();
    return result;
  }

  private installActions() {
    const store = this.bindings.store;
    store.setState({
      openFile: (group: string, name: string, id?: PaneId) => this.open(group, name, id),
      openFileByName: (name: string) => { const group = store.getState().tree.find((g: any) => g.files.some((f: any) => f.name === name)); return group ? this.open(group.dir, name) : Promise.resolve(false); },
      saveCurrentFile: (options?: any) => this.save(this.state.active, options),
      saveEditorDocument: (doc: EditorDocument, content: string) => { const id = ids.find(id => sameDocument(doc, this.document(id))); if (!id) return Promise.reject(new Error("文档已切换")); return this.saveDocument(id, doc, content); },
      setFileContent: (content: string, snapshot?: any) => this.setContent(this.state.active, content, snapshot),
      setEditorTextSnapshot: (snapshot: any) => { if (sameDocument(snapshot.document, this.document(this.state.active))) this.patch(this.state.active, { editorTextSnapshot: snapshot }, false); },
      discardEditorChanges: () => this.clear(this.state.active),
      init: async () => {
        this.initializing = true;
        try { await this.original.init(); }
        finally { this.initializing = false; }
        await this.restore(this.restoreRequests.get(this.state.bookId) ?? this.readLayout(this.state.bookId));
      },
      selectBook: async (bookId: string) => {
        if (this.state.bookId) { if (!await this.beforeLeave({ bookId })) return false; this.persist(); }
        const layout = this.readLayout(bookId);
        if (layout) this.restoreRequests.set(bookId, layout);
        this.restoring++;
        let result;
        try { result = await this.original.selectBook(bookId); }
        finally { this.restoring--; }
        if (result && !this.initializing && this.state.bookId === bookId) await this.restore(layout);
        return result;
      },
      ...Object.fromEntries(["renameAssetFile", "renameFolder", "deleteAssetFile", "deleteFolder"].map(name => [name, (...args: any[]) => this.mutation(name, args)])),
    });
    this.emit(false);
  }

  paneStore(id: PaneId) {
    if (this.facades.has(id)) return this.facades.get(id);
    let cachedPane: Pane | undefined;
    let cachedGlobal: State | undefined;
    let cachedState: State;
    const actions: State = {
      openFile: (group: string, name: string) => this.open(group, name, id),
      saveCurrentFile: (options?: any) => this.save(id, options),
      saveEditorDocument: (document: EditorDocument, content: string) => this.saveDocument(id, document, content),
      setFileContent: (content: string, snapshot?: any) => this.setContent(id, content, snapshot),
      setEditorTextSnapshot: (snapshot: any) => { if (sameDocument(snapshot.document, this.document(id))) this.patch(id, { editorTextSnapshot: snapshot }, false); },
      discardEditorChanges: () => this.clear(id),
    };
    const getState = () => {
      const global = this.bindings.store.getState();
      const p = this.state.panes[id];
      if (cachedPane !== p || cachedGlobal !== global) {
        cachedPane = p;
        cachedGlobal = global;
        cachedState = { ...global, ...p, workspaceTabs: p.tabs, ...actions };
      }
      return cachedState;
    };
    const useStore = Object.assign((selector: (state: State) => any) => selector(this.bindings.React.useSyncExternalStore(this.subscribe, getState, getState)), {
      getState,
      setState: (value: State | ((state: State) => State)) => {
        const patch = typeof value === "function" ? value(getState()) : value;
        const local = Object.fromEntries(Object.entries(patch).filter(([key]) => fields.includes(key as any)));
        const global = Object.fromEntries(Object.entries(patch).filter(([key]) => !fields.includes(key as any)));
        if (Object.keys(local).length) this.patch(id, local, false);
        if (Object.keys(global).length) this.bindings.store.setState(global);
      },
      subscribe: this.subscribe,
    });
    this.facades.set(id, useStore);
    return useStore;
  }
}

let workspace: EditorWorkspace;
export function installEditorWorkspace(bindings: Bindings) {
  workspace = new EditorWorkspace(bindings);
  if (typeof window !== "undefined") {
    (window as any).__AIWRITER_EDITOR_WORKSPACE__ = workspace;
    (window as any).__AIWRITER_SMART_EDITOR__ = { beforeLeave: (target: State) => workspace.beforeLeave(target) };
    window.addEventListener("beforeunload", event => {
      workspace.persist();
      if (workspace.hasPendingBuffers() || ids.some(id => ["dirty", "saving", "error"].includes(workspace.state.panes[id].saveState))) {
        void workspace.saveAll();
        event.preventDefault();
        event.returnValue = "";
      }
    });
    const nativeWindow = (window as any).__TAURI__?.window?.getCurrentWindow?.();
    if (nativeWindow?.onCloseRequested) {
      let closing = false;
      void nativeWindow.onCloseRequested(async (event: any) => {
        if (closing) return;
        event.preventDefault();
        if (await workspace.beforeLeave({ close: true })) {
          workspace.persist();
          closing = true;
          try {
            await (nativeWindow.destroy?.() ?? nativeWindow.close());
          } catch (error) {
            closing = false;
            throw error;
          }
        }
      });
    }
  }
  return workspace;
}
export function getEditorWorkspace() { return workspace; }
