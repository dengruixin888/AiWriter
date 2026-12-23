import { unzipSync, zipSync } from "fflate";

type Invoke = (command: string, args?: Record<string, unknown>) => Promise<any>;
type TreeNode = { kind: string; path: string; revision: string; children?: TreeNode[] };
type Message = { role: string; content: string; createdAt: number };
type Conversation = { title: string; mode: string; messages: Message[] };
export type ArchiveBook = {
  title: string;
  folders: string[];
  files: { path: string; content: string }[];
  sessions: Conversation[];
  empty?: boolean;
};
type ManifestBook = Omit<ArchiveBook, "files"> & { files: { path: string; sha256: string }[] };
const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
const manifestPath = "aiwriter-backup.json";
const maxBytes = 128 * 1024 * 1024;
const maxEntries = 20000;

export function validatePath(path: string, file = false) {
  if (typeof path !== "string" || path.length > 1024 || path.split("/").some(part =>
    !part.trim() || part.length > 255 || part.startsWith(".") || /[<>:"\\|?*\x00-\x1f]|[. ]$/.test(part) ||
    /^(?:con|nul|prn|aux|lpt\d|com\d)(?:\.|$)/i.test(part) || part === "__proto__"
  ) || (file && !/\.(md|txt)$/i.test(path))) throw Error("备份中的文件名无效");
}

function validateBook(book: ArchiveBook) {
  validatePath(book.title);
  if (book.title.includes("/") || !Array.isArray(book.folders) || !Array.isArray(book.files) ||
      (book.files.length === 0) !== (book.empty === true) || !Array.isArray(book.sessions)) throw Error("书籍备份不完整");
  const occupied = new Set<string>();
  const directories = new Set<string>();
  for (const name of book.folders) {
    validatePath(name);
    if (directories.has(name.toLowerCase())) throw Error("备份中存在重名目录");
    directories.add(name.toLowerCase());
  }
  for (const file of book.files) {
    validatePath(file.path, true);
    const key = file.path.toLowerCase();
    if (occupied.has(key) || typeof file.content !== "string") throw Error("备份中有重复文件或无效正文");
    occupied.add(key);
  }
  for (const path of [...occupied, ...directories]) {
    const parts = path.split("/");
    if (directories.has(path) && occupied.has(path)) throw Error("备份中的文件与目录重名");
    while (parts.length > 1) {
      parts.pop();
      if (occupied.has(parts.join("/"))) throw Error("备份中的目录结构冲突");
    }
  }
  for (const session of book.sessions) {
    if (typeof session.title !== "string" || typeof session.mode !== "string" || !Array.isArray(session.messages) ||
        session.messages.some(m => typeof m.role !== "string" || typeof m.content !== "string" ||
          !Number.isSafeInteger(m.createdAt) || m.createdAt < 0)) throw Error("备份中的对话格式无效");
  }
}

async function sha256(bytes: Uint8Array) {
  const hash = await crypto.subtle.digest("SHA-256", new Uint8Array(bytes));
  return Array.from(new Uint8Array(hash), n => n.toString(16).padStart(2, "0")).join("");
}

async function snapshot(invoke: Invoke, bookId: string, title: string): Promise<ArchiveBook> {
  const folders: string[] = [], nodes: TreeNode[] = [];
  function visit(items: TreeNode[]) {
    for (const item of items) {
      if (item.kind === "directory") {
        folders.push(item.path);
        visit(item.children || []);
      } else nodes.push(item);
    }
  }
  const tree = await invoke("local_library_tree", { bookId });
  visit(tree);
  // A failed tree scan must never silently turn a populated book into an empty backup.
  if (!nodes.length && (await invoke("local_library_snapshot", { bookId })).length) {
    throw Error("文件清单与目录不一致，请重新扫描书库");
  }
  const files = [];
  for (const { path, revision } of nodes) {
    const row = await invoke("local_library_read", { bookId, path });
    if (row.modifiedAt !== revision) throw Error("备份期间书稿发生变化，请重试");
    files.push({ path, content: row.content });
  }
  const sessions: Conversation[] = [];
  const sessionList = await invoke("local_session_list", { bookId });
  for (const session of sessionList) {
    const messages = await invoke("local_session_messages", { sessionId: session.id });
    sessions.push({
      title: session.title || "新对话", mode: session.mode || "chat",
      messages: messages.map(({ role, content, createdAt }: Message) => ({ role, content, createdAt }))
    });
  }
  if (JSON.stringify(tree) !== JSON.stringify(await invoke("local_library_tree", { bookId })) ||
      JSON.stringify(sessionList) !== JSON.stringify(await invoke("local_session_list", { bookId }))) {
    throw Error("备份期间书稿或对话发生变化，请重试");
  }
  return { title, folders, files, sessions, ...(!files.length ? { empty: true } : {}) };
}

export async function packBooks(books: ArchiveBook[]) {
  if (!books.length) throw Error("没有可以备份的作品");
  const entries: Record<string, Uint8Array> = Object.create(null);
  const manifest: ManifestBook[] = [];
  let total = 0;
  for (const [i, book] of books.entries()) {
    validateBook(book);
    const files = [];
    for (const file of book.files) {
      const data = encoder.encode(file.content);
      total += data.length;
      if (total > maxBytes) throw Error("备份超过 128 MiB，请分书导出");
      entries[`${i + 1}/${file.path}`] = data;
      files.push({ path: file.path, sha256: await sha256(data) });
    }
    manifest.push({ ...book, files });
  }
  const metadata = encoder.encode(JSON.stringify({ format: "aiwriter", version: 1, books: manifest }));
  entries[manifestPath] = metadata;
  entries["manifest.sha256"] = encoder.encode(await sha256(metadata));
  if (total + metadata.length + 64 > maxBytes || Object.keys(entries).length > maxEntries) {
    throw Error("备份内容过多，请分书导出");
  }
  const archive = zipSync(entries, { level: 4 });
  if (archive.length > maxBytes) throw Error("备份超过 128 MiB，请分书导出");
  return archive;
}

export async function unpackBooks(archive: Uint8Array): Promise<ArchiveBook[]> {
  if (!archive.length || archive.length > maxBytes) throw Error("备份大小无效");
  let total = 0;
  const seen = new Set<string>();
  const entries = unzipSync(archive, { filter: entry => {
    validatePath(entry.name);
    total += entry.originalSize;
    if (total > maxBytes || seen.has(entry.name) || seen.size >= maxEntries) throw Error("备份重复或过大");
    seen.add(entry.name);
    return true;
  } });
  const metadata = entries[manifestPath];
  if (!metadata || (await sha256(metadata)) !== decoder.decode(entries["manifest.sha256"])) throw Error("备份清单校验失败");
  const manifest = JSON.parse(decoder.decode(metadata));
  if (manifest.format !== "aiwriter" || manifest.version !== 1 || !Array.isArray(manifest.books) || !manifest.books.length) {
    throw Error("不支持的备份格式");
  }
  const books: ArchiveBook[] = [];
  for (const [i, book] of (manifest.books as ManifestBook[]).entries()) {
    if (!Array.isArray(book?.files)) throw Error("备份清单缺少文件列表");
    const files = [];
    for (const file of book.files) {
      validatePath(file.path, true);
      const data = entries[`${i + 1}/${file.path}`];
      if (!data || (await sha256(data)) !== file.sha256) throw Error(`文件校验失败：${file.path}`);
      files.push({ path: file.path, content: decoder.decode(data) });
    }
    const result = { ...book, files };
    validateBook(result);
    books.push(result);
  }
  if (books.reduce((count, book) => count + book.files.length, 2) !== seen.size) {
    throw Error("备份清单与实际文件数不一致");
  }
  return books;
}

function chooseArchive(): Promise<File | null> {
  return new Promise(resolve => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".zip";
    input.onchange = () => resolve(input.files?.[0] ?? null);
    input.oncancel = () => resolve(null);
    input.click();
  });
}

export async function archiveCommand(invoke: Invoke, desktop: boolean, command: string, args: any) {
  const bookId = String(args.bookId || "");
  if (["restore_backup", "import_book_zip"].includes(command)) {
    let bytes: Uint8Array;
    if (command === "restore_backup" && !args.archive) {
      const stored = await invoke("local_backup_read", { bookId });
      if (!stored) throw Error("没有找到本机备份");
      bytes = new Uint8Array(stored);
    } else {
      const file = args.archive || await chooseArchive();
      if (!file) return null;
      if (file.size > maxBytes) throw Error("备份超过 128 MiB");
      bytes = file instanceof Blob ? new Uint8Array(await file.arrayBuffer()) : new Uint8Array(file);
    }
    const books = await unpackBooks(bytes);
    const imported = await invoke("local_library_import_books", { books });
    return { ...imported[0], books: imported, restored: books.reduce((n, book) => n + book.files.length, 0) };
  }
  const workspace = (globalThis as any).__AIWRITER_EDITOR_WORKSPACE__;
  if (workspace && (!await workspace.flushBuffers() || !await workspace.saveAll())) {
    throw Error("还有稿件未保存，请完成输入并重试");
  }
  const scan = await invoke("local_library_current");
  const selected = (scan?.books ?? []).filter((book: any) => command === "export_all_data" || book.id === bookId);
  const books: ArchiveBook[] = [];
  for (const book of selected) books.push(await snapshot(invoke, book.id, book.title));
  if (command === "backup_project" && books[0]?.empty) {
    throw Error("作品暂无正文或资料文件，未覆盖原有本机备份。可导出 ZIP 保存目录和对话。");
  }
  const bytes = await packBooks(books);
  const fileCount = books.reduce((n, book) => n + book.files.length, 0);
  if (command === "backup_project") {
    await invoke("local_backup_write", { bookId, bytes: desktop ? Array.from(bytes) : bytes });
    return { bookId, fileCount, byteCount: bytes.length, localOnly: true };
  }
  const filename = `${books.length === 1 ? books[0].title : "AiWriter书库"}_备份.zip`;
  if (desktop) return invoke("local_backup_export", { filename, bytes: Array.from(bytes) });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: "application/zip" }));
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  return filename;
}
