import { validatePath, type ArchiveBook } from "./book-archive.ts";
export { archiveCommand } from "./book-archive.ts";
type Row = {content:string; modifiedAt:string; words?:number; size?:number};
export const providerMode=Object.freeze({state:"local",allowed:true,reason:null,expiresAt:0});
type Trash = {id:string;name:string;kind:string;deletedAt:number;files:Record<string,Row>;folders:string[]};
type Book = {id:string;title:string;updatedAt:number;files:Record<string,Row>;folders:string[];trash:Trash[];removed?:number};
type Session = {id:string;bookId:string;title:string;mode:string;updatedAt:number;messages:any[]};
type Library = {books:Book[];sessions:Session[];last?:string};
const uuid=()=>crypto.randomUUID();
const retention=30*86400000;
const under=(p:string,dir:string)=>p===dir || p.startsWith(dir+"/");
const validate=(raw:string)=>{
  const path=String(raw??"").replaceAll("\\","/");
  validatePath(path);
  return path;
};
export function tree(book:Book) {
  const nodes:any[]=[];
  function insert(path:string,revision?:string) {
    const parts=path.split("/");
    let parent=nodes;
    parts.forEach((name,i)=>{
      let node=parent.find(n=>n.name===name);
      if(!node) {
        node={name,path:parts.slice(0,i+1).join("/"),kind:i===parts.length-1&&revision?"file":"directory",children:[],revision:i===parts.length-1?revision:null};
        parent.push(node);
      }
      parent=node.children;
    });
  }
  book.folders.forEach(p=>insert(p));
  Object.entries(book.files).forEach(([p,row])=>insert(p,row.modifiedAt));
  return nodes;
}
export function operate(db:Library, command:string, a:any) {
  const now=Date.now();
  const alive=db.books.filter(b=>!b.removed);
  const describe=({id,title,updatedAt,files}:Book)=>({id,title,folder:title,updatedAt,chapterCount:Object.keys(files).length,
    wordCount:Object.values(files).reduce((sum,r)=>sum+(r.words ?? r.content.replace(/\s/g,"").length),0)});
  if(["local_library_scan","local_library_current","open_library_directory"].includes(command))
    return {books:alive.map(describe),lastOpenedBookId:db.last,skipped:0,root:"浏览器本地书库"};
  if (command === "local_library_import_books") {
    const imported = [];
    for (const item of a.books as ArchiveBook[]) {
      let title = item.title;
      for (let suffix = 2; db.books.some(book => !book.removed && book.title === title); suffix++) {
        title = `${item.title} (${suffix})`;
      }
      const book: Book = { id: uuid(), title, updatedAt: now, folders: item.folders, files: {}, trash: [] };
      for (const file of item.files) book.files[file.path] = { content: file.content, modifiedAt: uuid() };
      for (const session of item.sessions) {
        const id = uuid();
        db.sessions.push({ ...session, id, bookId: book.id, updatedAt: now,
          messages: session.messages.map(m => ({ ...m, id: uuid(), sessionId: id })) });
      }
      db.books.push(book);
      imported.push(describe(book));
    }
    db.last = imported[0].id;
    return imported;
  }
  if(command==="local_library_create_book"){
    const title=validate(a.title.trim());
    if (title.includes("/")) throw Error("作品名称不能包含路径分隔符");
    if(alive.some(b=>b.title===title)) throw Error("作品名称已存在");
    const book:Book={id:uuid(),title,updatedAt:now,files:{"正文/第一章.md":{content:"",modifiedAt:uuid()}},folders:["正文","设定"],trash:[]};
    db.books.push(book);db.last=book.id;
    return describe(book);
  }
  if(a.bookId==="_books"){
    const deleted=db.books.filter(b=>b.removed && now-b.removed<retention);
    if(command==="local_library_list_trash")return deleted.map(b=>({id:b.id,kind:"book",name:b.title,deletedAt:b.removed}));
    if (command === "local_library_clear_trash") {
      db.books = alive;
      db.sessions = db.sessions.filter(session => alive.some(book => book.id === session.bookId));
      return true;
    }
    if(command==="local_library_restore_trash"){
      const book=deleted.find(b=>b.id===a.id);
      if(!book||alive.some(b=>b.title===book.title))throw Error("作品已过期或名称冲突");
      delete book.removed;return true;
    }
  }
  if(command.startsWith("local_session_")){
    if(command==="local_session_list")return db.sessions.filter(s=>s.bookId===a.bookId).map(({messages,...s})=>s);
    if(command==="local_session_create"){
      const item={id:uuid(),bookId:a.bookId,title:a.title,mode:"chat",updatedAt:now,messages:[]};
      db.sessions.unshift(item);return item;
    }
    const session=db.sessions.find(s=>s.id===a.sessionId);
    if(!session)throw Error("会话不存在");
    switch(command){
      case "local_session_messages":return session.messages;
      case "local_session_rename":session.title=a.title;break;
      case "local_session_set_mode":session.mode=a.mode;break;
      case "local_session_delete":db.sessions=db.sessions.filter(s=>s!==session);break;
      case "local_session_append":{
        const message={id:a.messageId || uuid(),sessionId:session.id,role:a.role,content:a.content,metadata:a.metadata,createdAt:now};
        const index=session.messages.findIndex((m:any)=>m.id===message.id);
        if(index<0)session.messages.push(message);else session.messages[index]=message;
        break;
      }
      case "local_session_delete_messages":session.messages=session.messages.filter((m:any)=>!a.messageIds.includes(m.id));break;
      default:throw Error("未知会话操作");
    }
    session.updatedAt=now;return true;
  }
  const book=alive.find(b=>b.id===a.bookId);
  if(!book)throw Error("作品不存在，请先选择作品");
  if(command==="get_book_access")return JSON.parse(localStorage.getItem("aiwriter.book.access")||"{}")[book.id]??{full:true,revision:0};
  const {files}=book;
  const p=a.path==null?"":validate(a.path);
  const exists=(name:string)=>Object.keys(files).some(f=>under(f,name))||book.folders.some(d=>under(d,name));
  const noCollision=(name:string)=>{
    const folded = name.toLowerCase();
    if (Object.keys(files).some(f => under(f.toLowerCase(), folded) || under(folded, f.toLowerCase())) ||
        book.folders.some(d => under(d.toLowerCase(), folded))) throw Error("目标位置已有文件或目录");
    const parts = name.split("/");
    for (const entry of [...book.folders, ...Object.keys(files)]) {
      const existing = entry.split("/");
      for (let i = 0; i < parts.length - 1 && i < existing.length; i++) {
        if (parts[i].toLowerCase() !== existing[i].toLowerCase()) break;
        if (parts[i] !== existing[i]) throw Error("请使用书库中已有目录的大小写");
      }
    }
  };
  const verify=()=>{
    if((files[p]?.modifiedAt??"")!==(a.expectedModifiedAt??"")) throw Error("文件已被外部修改，未覆盖");
  };
  switch(command){
    case "local_library_snapshot":return Object.entries(files).map(([path,r])=>({path,modifiedAt:r.modifiedAt,size:r.size ?? r.content.length}));
    case "local_library_tree":return tree(book);
    case "local_library_set_last_opened":db.last=book.id;break;
    case "local_library_rename_book":{
      const name=validate(a.title.trim());
      if (name.includes("/")) throw Error("作品名称不能包含路径分隔符");
      if(alive.some(b=>b!==book&&b.title===name))throw Error("同名作品已存在");
      book.title=name;return describe(book);
    }
    case "local_library_delete_book":book.removed=now;if(db.last===book.id)delete db.last;break;
    case "local_library_read":if(!files[p])throw Error("文件不存在");return files[p];
    case "local_library_create_folder":validatePath(p);noCollision(p);book.folders.push(p);break;
    case "local_library_create_file":
    case "local_library_write":{
      if(!p || !/\.(md|txt)$/i.test(p))throw Error("仅支持 Markdown 和 TXT 文件");
      if(!files[p] || command === "local_library_create_file")noCollision(p);
      verify();book.updatedAt=now;
      return files[p]={content:String(a.content??""),modifiedAt:uuid()};
    }
    case "local_library_rename_file":
    case "local_library_rename_folder":{
      const from=validate(a.from),to=validate(a.to);
      if (command.endsWith("_file") && !/\.(md|txt)$/i.test(to)) throw Error("仅支持 Markdown 和 TXT 文件");
      if(!exists(from)||under(to,from)||command.endsWith("_file") !== Object.hasOwn(files,from))throw Error("源文件不存在或目标目录不正确");
      if(command.endsWith("_file")&&files[from]?.modifiedAt!==a.expectedModifiedAt)throw Error("文件已被外部修改");
      noCollision(to);
      const move=(name:string)=>under(name,from)?to+name.slice(from.length):name;
      book.files=Object.fromEntries(Object.entries(files).map(([k,v])=>[move(k),v]));
      book.folders=book.folders.map(move);break;
    }
    case "local_library_delete_file":
    case "local_library_delete_folder":{
      if(!p||!exists(p)||command.endsWith("_file") !== Object.hasOwn(files,p))throw Error("文件不存在");
      if(command.endsWith("_file"))verify();
      const trash:Trash={id:uuid(),name:p,kind:files[p]?"file":"folder",deletedAt:now,files:{},folders:book.folders.filter(k=>under(k,p))};
      for(const k of Object.keys(files))if(under(k,p)){trash.files[k]=files[k];delete files[k]}
      book.folders=book.folders.filter(k=>!under(k,p));book.trash.unshift(trash);book.updatedAt=now;return trash.id;
    }
    case "local_library_clear_trash":book.trash=[];break;
    case "local_library_list_trash":return book.trash.filter(x=>now-x.deletedAt<retention).map(({files,folders,...x})=>({...x,group:"小说目录"}));
    case "local_library_restore_trash":{
      const item=book.trash.find(t=>t.id===a.id);
      if(!item||now-item.deletedAt>=retention)throw Error("条目不存在或已过期");
      noCollision(item.name);
      Object.assign(files,item.files);book.folders.push(...item.folders);book.trash=book.trash.filter(t=>t!==item);break;
    }
    default:throw Error("不支持的本地操作："+command);
  }
  book.updatedAt=now;return true;
}

// Keep the v1 operation contract while moving large, independently edited payloads
// to separate records. The version upgrade commits atomically with the old key removal.
function rows(book: Book) {
  return [...Object.values(book.files), ...book.trash.flatMap(item => Object.values(item.files))];
}
function storeBook(tx: IDBTransaction, book: Book) {
  const chapters = tx.objectStore("chapters");
  for (const row of rows(book)) {
    if (row.words !== undefined) continue;
    chapters.put(row.content, [book.id, row.modifiedAt]);
    row.words = row.content.replace(/\s/g, "").length;
    row.size = new TextEncoder().encode(row.content).length;
    row.content = "";
  }
  tx.objectStore("books").put(book);
}
let opening: Promise<IDBDatabase> | undefined;
function connect(): Promise<IDBDatabase> {
  if (opening) return opening;
  opening = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("aiwriter.preview.library", 2);
    request.onupgradeneeded = event => {
      const db = request.result;
      const tx = request.transaction!;
      if (event.oldVersion === 0) db.createObjectStore("local");
      db.createObjectStore("books", { keyPath: "id" });
      db.createObjectStore("chapters");
      db.createObjectStore("sessions", { keyPath: "id" }).createIndex("book", "bookId");
      db.createObjectStore("backups");
      const local = tx.objectStore("local");
      const old = local.get("library");
      old.onsuccess = () => {
        const data: Library | undefined = old.result;
        if (!data) return;
        for (const book of data.books) storeBook(tx, book);
        for (const session of data.sessions) tx.objectStore("sessions").put(session);
        if (data.last) local.put(data.last, "last");
        local.delete("library");
      };
    };
    request.onerror = () => { opening = undefined; reject(request.error); };
    request.onblocked = () => { opening = undefined; reject(Error("请关闭其他旧版书库页面后刷新")); };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => { db.close(); opening = undefined; };
      resolve(db);
    };
  });
  return opening;
}
function resultOf<T>(request: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function execute(tx: IDBTransaction, command: string, args: any) {
  if (command === "local_backup_write") return resultOf(tx.objectStore("backups").put(args.bytes, args.bookId));
  if (command === "local_backup_read") return resultOf(tx.objectStore("backups").get(args.bookId));
  const sessions = tx.objectStore("sessions");
  const books = tx.objectStore("books");
  const local = tx.objectStore("local");
  const data: Library = { books: [], sessions: [] };
  if (command.startsWith("local_session_")) {
    if (command === "local_session_create") {
      const book = await resultOf(books.get(args.bookId));
      if (!book || book.removed) throw Error("作品不存在");
    }
    if (args.sessionId) {
      const session = await resultOf(sessions.get(args.sessionId));
      if (session) data.sessions.push(session);
    } else if (command === "local_session_list") {
      data.sessions = await resultOf(sessions.index("book").getAll(args.bookId));
      data.sessions.sort((a,b) => b.updatedAt - a.updatedAt);
    }
    const value = operate(data, command, args);
    if (command === "local_session_delete") sessions.delete(args.sessionId);
    else if (tx.mode === "readwrite") sessions.put(data.sessions[0]);
    return value;
  }
  const global = !args.bookId || args.bookId === "_books" || command === "local_library_rename_book";
  data.books = global ? await resultOf(books.getAll()) : [await resultOf(books.get(args.bookId))].filter(Boolean);
  data.last = await resultOf(local.get("last"));
  const original = new Map<string, string[]>();
  if (tx.mode === "readwrite") {
    for (const book of data.books) {
      original.set(book.id, rows(book).map(row => row.modifiedAt));
      book.trash = book.trash.filter(item => Date.now() - item.deletedAt < retention);
    }
  }
  if (command === "local_library_set_last_opened") {
    if (!data.books[0] || data.books[0].removed) throw Error("作品不存在");
    if (data.last !== args.bookId) local.put(args.bookId, "last");
    return true;
  }
  const value = operate(data, command, args);
  if (command === "local_library_read") {
    const content = await resultOf(tx.objectStore("chapters").get([args.bookId, value.modifiedAt]));
    if (typeof content !== "string") throw Error("正文记录缺失，请恢复备份");
    return { ...value, content };
  }
  if (tx.mode === "readonly") return value;
  // storeBook replaces large payloads with metadata. Preserve the write result
  // for callers that depend on the native command's { content, modifiedAt }.
  const response = command === "local_library_write" || command === "local_library_create_file"
    ? { ...value, size: new TextEncoder().encode(value.content).length } : value;
  const chapters = tx.objectStore("chapters");
  for (const book of data.books) {
    const previous = original.get(book.id);
    original.delete(book.id);
    if (previous && book.id !== args.bookId && book.id !== args.id) continue;
    const kept = new Set(rows(book).map(row => row.modifiedAt));
    for (const key of previous || []) if (!kept.has(key)) chapters.delete([book.id, key]);
    storeBook(tx, book);
  }
  for (const [id, keys] of original) {
    books.delete(id);
    for (const key of keys) chapters.delete([id, key]);
    for (const key of await resultOf(sessions.index("book").getAllKeys(id))) sessions.delete(key);
  }
  for (const session of data.sessions) sessions.put(session);
  if (data.last) local.put(data.last, "last");
  else local.delete("last");
  return response;
}

export async function preview(command: string, args: any = {}) {
  const db = await connect();
  const reading = [
    "local_library_current", "local_library_scan", "local_library_snapshot", "local_library_tree",
    "local_library_read", "local_library_list_trash", "open_library_directory", "local_backup_read",
    "local_session_list", "local_session_messages", "get_book_access"
  ].includes(command);
  return new Promise<any>((resolve, reject) => {
    const stores = command.startsWith("local_backup_") ? ["backups"] : ["local", "books", "chapters", "sessions"];
    const tx = db.transaction(stores, reading ? "readonly" : "readwrite");
    let value: any;
    tx.oncomplete = () => resolve(value);
    tx.onabort = () => reject(tx.error || Error("书库保存失败"));
    execute(tx, command, args).then(result => { value = result; }).catch(error => {
      reject(error);
      try { tx.abort(); } catch { /* The failing request may already have aborted the transaction. */ }
    });
  });
}
