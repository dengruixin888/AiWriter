import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptsDir = path.dirname(fileURLToPath(import.meta.url));
const sourceAssetsDir = path.resolve(scriptsDir, "../../assets");
const webAssetsDir = path.resolve(scriptsDir, "../web-dist/assets");

function mainAsset(dir) {
  const name = fs.readdirSync(dir).find((entry) => {
    return entry.startsWith("index-") && entry.endsWith(".js") && fs.statSync(path.join(dir, entry)).size > 500_000;
  });
  if (!name) throw new Error(`AiWriter main bundle not found in ${dir}`);
  return path.join(dir, name);
}

const directoryPanel = `function AiWriterDirectoryPicker({onDone:t}){const s=g(R=>R.showToast),a=g(R=>R.refreshBooks),i=g(R=>R.selectBook),[r,c]=b.useState(null),[d,u]=b.useState(!0),[f,h]=b.useState("");const x=b.useCallback(async()=>{if(!M_()){u(!1);return}try{const R=await fe("local_library_current");c(R),h("")}catch(R){h(R instanceof Error?R.message:String(R))}finally{u(!1)}},[]);b.useEffect(()=>{x()},[x]);const p=async()=>{if(!M_()){s("目录选择需要在桌面端使用"),t();return}u(!0),h("");try{const R=await fe("open_library_directory");if(!R)return;c(R),await a();const C=g.getState(),E=R.lastOpenedBookId&&C.books.some(z=>z.id===R.lastOpenedBookId)?R.lastOpenedBookId:C.books[0]?.id;E&&C.bookId!==E&&await i(E),R.skipped>0&&s(\`已载入 \${R.books.length} 部作品，跳过 \${R.skipped} 个空目录\`),t()}catch(R){h(R instanceof Error?R.message:String(R))}finally{u(!1)}};return e.jsxs("div",{className:"cloudsync librarydir",children:[e.jsx("div",{className:"cloudsync__title",children:"小说目录"}),e.jsx("div",{className:"cloudsync__state",children:d?e.jsxs(e.Fragment,{children:[e.jsx(Js,{size:12,strokeWidth:1.8,className:"cloudsync__spin"}),"正在读取目录…"]}):f?e.jsx("span",{className:"cloudsync__err",children:f}):r?e.jsxs(e.Fragment,{children:[e.jsx("span",{className:"cloudsync__dot is-ok"}),e.jsxs("span",{title:r.root,children:[r.books.length," 部作品"]}),r.skipped>0?\` · 跳过 \${r.skipped} 个空目录\`:null]}):"尚未选择小说目录"}),e.jsxs("div",{className:"cloudsync__acts",children:[e.jsxs("button",{className:"set-btn set-btn--primary",onClick:p,disabled:d,children:[e.jsx(Rm,{size:14,strokeWidth:1.8}),d?"读取中…":"选择目录"]})]}),e.jsx("div",{className:"cloudsync__note",style:{overflowWrap:"anywhere"},children:r?.root||"每个子目录是一部作品，仅显示其中的 .md / .txt 文件。"})]})}`;

function replaceExactlyOnce(source, oldText, newText, label) {
  if (source.includes(newText)) return source;
  const first = source.indexOf(oldText);
  if (first < 0 || source.indexOf(oldText, first + oldText.length) >= 0) {
    throw new Error(`Expected one ${label} in the recovered bundle`);
  }
  return source.replace(oldText, newText);
}

function replaceSegment(source, startMarker, endMarker, replacement, alreadyMarker, label) {
  if (source.includes(alreadyMarker)) return source;
  const start = source.indexOf(startMarker);
  const end = source.indexOf(endMarker, start + startMarker.length);
  if (start < 0 || end < 0 || source.indexOf(startMarker, start + startMarker.length) >= 0) {
    throw new Error(`Could not locate ${label} in the recovered bundle`);
  }
  return source.slice(0, start) + replacement + source.slice(end);
}

const bookConfigMenuWithoutWritingAndMaterials = 'const E5=[{kind:"library",label:"小说目录",hint:"选择本机作品目录",icon:Rm},{kind:"shelf",label:"切换作品",hint:"查看书架或开启新书",icon:UT}];';
const bookConfigMenuWithWritingAndMaterials = 'const E5=[{kind:"writing",label:"写作设置",hint:"写法、去味与写作偏好",icon:Yc},{kind:"materials",label:"本书资料",hint:"查看与整理设定、伏笔等资料",icon:Rm},{kind:"library",label:"小说目录",hint:"选择本机作品目录",icon:Rm},{kind:"shelf",label:"切换作品",hint:"查看书架或开启新书",icon:UT}];';

function removeWritingAndMaterialsMenuItems(source) {
  return replaceExactlyOnce(
    source,
    bookConfigMenuWithWritingAndMaterials,
    bookConfigMenuWithoutWritingAndMaterials,
    "writing and materials menu items"
  );
}

function patchLocalTree(source) {
  source = source.replace(
    'className:`folderrow[e.jsxs("div",{className:`folderrow',
    'className:`folderrow'
  );
  source = source.replace(
    'children:[...(()=>{const groups=we.filter(V=>{if(V.isLibraryRoot)return true;',
    'children:[we.filter(V=>{if(V.isLibraryRoot)return true;'
  );
  source = source.replace(
    '},V.key)});const folders=groups.map(item=>e.jsx(e.Fragment,{children:item.props.children[0]},item.key)),files=groups.map(item=>item.props.children[1]).filter(Boolean).sort((left,right)=>left.props.style.order-right.props.style.order).map((item,index)=>e.jsx(e.Fragment,{children:item},"files:"+index));return [...folders,...files]})(),D?.mode==="newFolder"',
    '},V.key)}),D?.mode==="newFolder"'
  );
  source = source.replace(
    'return e.jsxs("div",{style:V.isLibraryRoot?{display:"contents"}:void 0,children:[e.jsxs("div",{className:`folderrow[e.jsxs("div",{className:`folderrow',
    'return e.jsxs("div",{children:[e.jsxs("div",{className:`folderrow'
  );
  source = source.replace('style:{display:V.isLibraryRoot?"none":void 0,marginLeft:depth?(Math.min(depth,8)*24)+"px":void 0,order:hasLibraryRoot?groupIndex:void 0}', 'style:V.isLibraryRoot?{display:"none"}:void 0');
  source = source.replace(
    'style:{marginLeft:V.isLibraryRoot?void 0:depth||hasLibraryRoot?(20+Math.min(depth,8)*24)+"px":void 0,order:hasLibraryRoot?we.length*2+fileOrder.get(V.dir):void 0}',
    'style:V.isLibraryRoot?void 0:depth||hasLibraryRoot?{marginLeft:(20+Math.min(depth,8)*24)+"px"}:void 0'
  );
  source = replaceExactlyOnce(source, 'Se.mode==="newFolder"?await M(V):', 'Se.mode==="newFolder"?await M(Se.parent?Se.parent+"/"+V:V):', "nested folder creation routing");
  source = replaceExactlyOnce(source, 'js=V=>{re(null),H(V),G({mode:"renameFolder",bookId:a,group:V})}', 'js=V=>{re(null),H(V.slice(V.lastIndexOf("/")+1)),G({mode:"renameFolder",bookId:a,group:V})}', "folder basename editing");
  const detachedOrdering = 'const ze={设定:0,细纲:1,正文:2,参考:3},hasLibraryRoot=u.some(V=>V.isLibraryRoot),we=hasLibraryRoot?[...u].sort((V,Se)=>V.isLibraryRoot?1:Se.isLibraryRoot?-1:0):[...u].sort((V,Se)=>(ze[V.dir]??9)-(ze[Se.dir]??9));const fileOrder=new Map;let fileOrderIndex=0;const assignFileOrder=V=>{for(const child of u.filter(group=>group.parentDir===V.dir))assignFileOrder(child);fileOrder.set(V.dir,fileOrderIndex++)};if(hasLibraryRoot){const rootGroup=u.find(V=>V.isLibraryRoot);rootGroup&&assignFileOrder(rootGroup)}else for(const V of we)fileOrder.set(V.dir,fileOrderIndex++);';
  if (source.includes(detachedOrdering)) source = source.replace(detachedOrdering, detachedOrdering.slice(0, detachedOrdering.indexOf(';const fileOrder')) + ';');
  const oldParentFilter = 'we.filter(V=>{let parent=V.parentDir;while(parent){if(K.has(parent))return false;const parentGroup=we.find(group=>group.dir===parent);parent=parentGroup?.parentDir||""}return true}).map(V=>{const Se=J3(V.files,qe).filter(jt=>ot(jt.name)),at=K.has(V.dir)';
  const currentParentFilter = 'we.filter(V=>{if(V.isLibraryRoot)return true;let parent=V.parentDir;while(parent){const parentGroup=we.find(group=>group.dir===parent);if(K.has(parent)&&!parentGroup?.isLibraryRoot)return false;parent=parentGroup?.parentDir||""}return true}).map(V=>{const Se=J3(V.files,qe).filter(jt=>ot(jt.name)),depth=hasLibraryRoot?Math.max(0,V.depth-1):V.depth,at=K.has(V.dir)&&!V.isLibraryRoot';
  const indexedParentFilter = currentParentFilter.replace('map(V=>{', 'map((V,groupIndex)=>{');
  if (!source.includes(indexedParentFilter)) {
    source = source.includes(currentParentFilter)
      ? replaceExactlyOnce(source, currentParentFilter, indexedParentFilter, "folder-first tree indices")
      : replaceExactlyOnce(source, oldParentFilter, indexedParentFilter, "rootless tree and parent collapse filtering");
  }
  const oldIndent14 = 'className:`folderrow${yt||Y===V.dir?" is-menu-open":""}`,style:V.depth?{marginLeft:(Math.min(V.depth,8)*14)+"px"}:void 0,children:';
  const newIndent24 = 'className:`folderrow${yt||Y===V.dir?" is-menu-open":""}`,style:V.isLibraryRoot?{display:"none"}:depth?{marginLeft:(Math.min(depth,8)*24)+"px"}:void 0,children:';
  source = source.includes(oldIndent14)
    ? replaceExactlyOnce(source, oldIndent14, newIndent24, "folder depth indentation upgrade")
    : source.includes(newIndent24)
      ? source
      : replaceExactlyOnce(source, 'className:`folderrow${yt||Y===V.dir?" is-menu-open":""}`,style:V.isLibraryRoot?{display:"none"}:void 0,children:', newIndent24, "folder depth indentation");
  const oldFileIndent48 = '!at&&e.jsxs("div",{className:"treegroup",style:V.depth?{marginLeft:(Math.min(V.depth,8)*48)+"px"}:void 0,children:[';
  const oldFileIndent44 = '!at&&e.jsxs("div",{className:"treegroup",style:V.depth?{marginLeft:(Math.min(V.depth,8)*44)+"px"}:void 0,children:[';
  const oldFileIndent20 = '!at&&e.jsxs("div",{className:"treegroup",style:V.depth?{marginLeft:(20+Math.min(V.depth,8)*24)+"px"}:void 0,children:[';
  const currentFileIndent = '!at&&e.jsxs("div",{className:"treegroup",style:V.isLibraryRoot?void 0:depth||hasLibraryRoot?{marginLeft:(20+Math.min(depth,8)*24)+"px"}:void 0,children:[';
  const newFileIndent = '!at&&e.jsxs("div",{className:"treegroup",style:V.isLibraryRoot?void 0:depth||hasLibraryRoot?{marginLeft:(20+Math.min(depth,8)*24)+"px"}:void 0,children:[';
  if (source.includes(oldFileIndent48)) {
    source = replaceExactlyOnce(source, oldFileIndent48, newFileIndent, "file contents indentation upgrade");
  } else if (source.includes(oldFileIndent44)) {
    source = replaceExactlyOnce(source, oldFileIndent44, newFileIndent, "file contents indentation adjustment");
  } else if (source.includes(oldFileIndent20)) {
    source = replaceExactlyOnce(source, oldFileIndent20, newFileIndent, "file contents indentation rebasing");
  } else if (source.includes(currentFileIndent)) {
    source = replaceExactlyOnce(source, currentFileIndent, newFileIndent, "file contents ordering");
  } else {
    source = replaceExactlyOnce(source, '!at&&e.jsxs("div",{className:"treegroup",style:{marginLeft:V.isLibraryRoot?void 0:depth||hasLibraryRoot?(20+Math.min(depth,8)*24)+"px":void 0,order:hasLibraryRoot?we.length*2+fileOrder.get(V.dir):void 0},children:[', newFileIndent, "file contents depth indentation");
  }
  const oldScrollLayout = 'e.jsxs("div",{className:"filetree__scroll",children:[we.filter';
  const newScrollLayout = 'e.jsxs("div",{className:"filetree__scroll",style:hasLibraryRoot?{display:"flex",flexDirection:"column"}:void 0,children:[we.filter';
  if (!source.includes(newScrollLayout) && !source.includes('e.jsxs("div",{className:"filetree__scroll",style:hasLibraryRoot?')) source = replaceExactlyOnce(source, oldScrollLayout, newScrollLayout, "folder-first tree layout");
  const oldFolderWrapper = 'return e.jsxs("div",{children:[e.jsxs("div",{className:`folderrow';
  const newFolderWrapper = 'return e.jsxs("div",{children:[e.jsxs("div",{className:`folderrow';
  if (source.includes('return e.jsxs("div",{style:V.isLibraryRoot?{display:"contents"}:void 0,children:')) {
    source = source.replace('return e.jsxs("div",{style:V.isLibraryRoot?{display:"contents"}:void 0,children:', oldFolderWrapper);
  } else if (!source.includes(newFolderWrapper)) {
    source = replaceExactlyOnce(source, oldFolderWrapper, newFolderWrapper, "folder-first tree layout");
  }
  const oldNewFolderRow = 'D?.mode==="newFolder"&&e.jsxs("div",{className:"folderrow folderrow--editing",children:';
  const newNewFolderRow = 'D?.mode==="newFolder"&&e.jsxs("div",{className:"folderrow folderrow--editing",style:{order:hasLibraryRoot?we.length:void 0},children:';
  if (source.includes(newNewFolderRow)) source = replaceExactlyOnce(source, newNewFolderRow, oldNewFolderRow, "restore folder creation order");
  else if (!source.includes(oldNewFolderRow)) source = replaceExactlyOnce(source, oldNewFolderRow, newNewFolderRow, "folder creation order");
  const oldSearchHits = 'Ye&&It.length>0&&e.jsxs("div",{className:"searchhits",children:';
  const newSearchHits = 'Ye&&It.length>0&&e.jsxs("div",{className:"searchhits",style:{order:hasLibraryRoot?we.length*3:void 0},children:';
  if (!source.includes(newSearchHits)) source = replaceExactlyOnce(source, oldSearchHits, newSearchHits, "search results order");
  const treeNotice = 'Ue&&e.jsx("div",{className:"filetree__notice",children:';
  const orderedTreeNotice = 'Ue&&e.jsx("div",{className:"filetree__notice",style:{order:hasLibraryRoot?we.length*3+1:void 0},children:';
  if (!source.includes(orderedTreeNotice)) {
    const treeStart = source.indexOf('const ze={设定:0,细纲:1,正文:2,参考:3}');
    const noticeIndex = source.indexOf(treeNotice, treeStart);
    const componentEnd = source.indexOf('}function e0(', treeStart);
    if (treeStart < 0 || noticeIndex < 0 || componentEnd < 0 || noticeIndex > componentEnd) {
      throw new Error("Could not locate the main tree notice in the recovered bundle");
    }
    source = source.slice(0, noticeIndex) + orderedTreeNotice + source.slice(noticeIndex + treeNotice.length);
  }
  source = replaceExactlyOnce(source, 'e.jsxs("button",{className:"popover__item popover__item--menu",role:"menuitem",onClick:()=>Vs(V=>bs(V.group)),children:[e.jsx(ln,{size:14}),e.jsx("span",{className:"popover__item-name",children:"新建文件"})]}),!Kt.system&&e.jsxs', 'e.jsxs("button",{className:"popover__item popover__item--menu",role:"menuitem",onClick:()=>Vs(V=>bs(V.group)),children:[e.jsx(ln,{size:14}),e.jsx("span",{className:"popover__item-name",children:"新建文件"})]}),e.jsxs("button",{className:"popover__item popover__item--menu",role:"menuitem",onClick:()=>Vs(V=>{W(null),re(null),H(""),G({mode:"newFolder",bookId:a,parent:Kt.isLibraryRoot?"":V.group})}),children:[e.jsx(ib,{size:14}),e.jsx("span",{className:"popover__item-name",children:Kt.isLibraryRoot?"新建文件夹":"新建子文件夹"})]}),!Kt.system&&!Kt.isLibraryRoot&&e.jsxs', "child folder menu");
  source = replaceExactlyOnce(source, '!V.system&&e.jsx(Ya,{open:Y===V.dir', '!V.system&&!V.isLibraryRoot&&e.jsx(Ya,{open:Y===V.dir', "root delete guard");
  source = replaceExactlyOnce(source, 'desc:`连同 ${V.files.length} 个文件一起移入回收站，可在回收站找回（保留 30 天）。`', 'desc:"将此文件夹及其中所有子目录和文件移入回收站，30 天内可恢复。"', "recursive delete confirmation");


  const renameFolder = 'renameFolder:async(a,i)=>{const{bookId:r,bookContextRevision:c}=s(),d=()=>s().bookId===r&&s().bookContextRevision===c,u=i.trim(),targetFolderPath=a.lastIndexOf("/")>=0?a.slice(0,a.lastIndexOf("/"))+"/"+u:u,isWithinFolder=V=>typeof V==="string"&&(V===a||V.startsWith(a+"/"));if(!r||s().bookLoadingId||s().bookLoadError||!u)return!1;if(u===a.slice(a.lastIndexOf("/")+1))return!0;let f=!1;try{if(isWithinFolder(s().openGroup)&&s().openName){const x=await s().saveCurrentFile();if(!d())return!1;if(!x||["dirty","saving","error"].includes(s().saveState))return s().showToast("当前文件尚未保存好，请保存后再重命名文件夹"),!1}if(await RA(r,a,targetFolderPath),f=!0,!d())return!1;if(isWithinFolder(s().openGroup)){const oldGroup=s().openGroup,nextGroup=targetFolderPath+oldGroup.slice(a.length);Dt?.bookId===r&&isWithinFolder(Dt.group)&&(Dt={...Dt,group:targetFolderPath+Dt.group.slice(a.length)});t(x=>({openGroup:nextGroup,fileReloadTick:x.fileReloadTick+1}))}const h=await ss(r);return d()?(t({tree:h}),h.some(x=>x.dir===targetFolderPath)):!1}catch(h){return d()&&s().showToast(f?"文件夹已重命名，但目录刷新失败，请重新载入资料库":"重命名文件夹失败："+(h instanceof Error?h.message:String(h))),!1}}';
  source = replaceSegment(source, 'renameFolder:async(a,i)=>', ',deleteFolder:async a=>', renameFolder, 'targetFolderPath=a.lastIndexOf', "folder rename store action");

  const deleteFolder = 'deleteFolder:async a=>{const{bookId:i,bookContextRevision:r}=s(),c=()=>s().bookId===i&&s().bookContextRevision===r,isWithinFolder=V=>typeof V==="string"&&(V===a||V.startsWith(a+"/"));if(!i||s().bookLoadingId||s().bookLoadError)return!1;let d=!1;try{if(isWithinFolder(s().openGroup)&&s().openName){const h=await s().saveCurrentFile();if(!c())return!1;if(!h||["dirty","saving","error"].includes(s().saveState))return s().showToast("当前文件尚未保存好，请保存后再删除文件夹"),!1}const u=await AA(i,a);if(d=!0,!c())return!1;if(isWithinFolder(s().openGroup)){Dt=null,t({openGroup:"",openName:"",fileContent:"",fileWords:0,openBaseline:"",editorTextSnapshot:null,saveState:"idle"})}const f=await ss(i);return c()?(t({tree:f}),s().showToast("文件夹「"+a.split("/").pop()+"」已移入回收站",{label:"撤销",run:()=>{(async()=>{if(c())try{await um(i,u);const h=await ss(i);if(!c())return;t({tree:h}),s().dismissToast()}catch{c()&&s().showToast("撤销失败——可到回收站手动还原")}})()}}),!f.some(h=>h.dir===a)):!1}catch(u){return c()&&s().showToast(d?"文件夹已移入回收站，但目录刷新失败，请重新载入资料库":"删除失败："+(u instanceof Error?u.message:String(u))),!1}}';
  source = replaceSegment(source, 'deleteFolder:async a=>', ',rollbackChapterAssets:async a=>', deleteFolder, 'isWithinFolder=V=>typeof V==="string"&&(V===a||V.startsWith(a+"/"));if(!i', "folder delete store action");
  return source;
}

function patchAsset(assetPath) {
  const original = fs.readFileSync(assetPath, "utf8");
  let source = original;
  source = patchUniversalReasoning(source, assetPath);
  source = patchMarkdownHeadingSpacing(source, assetPath);
  source = replaceExactlyOnce(
    source,
    'b.useLayoutEffect(()=>{const P=d.current;P&&(P.style.height="auto",P.style.height=`${Math.min(180,Math.max(48,P.scrollHeight))}px`)},[h,Nt])',
    'b.useLayoutEffect(()=>{const P=d.current;if(!P)return;P.style.height="auto";P.style.height=`${P.value?Math.min(120,Math.max(48,P.scrollHeight)):48}px`},[h,Nt])',
    "chat composer autosize bounds"
  );
  source = source.replace(
    'componentDidCatch(){V_()?.fail("RENDER_FAILED")}',
    'componentDidCatch(error){try{localStorage.setItem("aiwriter.bridge.lastError",String(error?.stack||error).slice(0,1200))}catch{}V_()?.fail("RENDER_FAILED")}'
  );
  source = source.replace(
    'catch(()=>{r?.fail(c==="new_book"?"NEW_BOOK_FAILED":"LOCAL_DATA_FAILED")})',
    'catch(error=>{try{localStorage.setItem("aiwriter.bridge.lastError",String(error?.stack||error).slice(0,1200))}catch{}r?.fail(c==="new_book"?"NEW_BOOK_FAILED":"LOCAL_DATA_FAILED")})'
  );
  source = replaceExactlyOnce(source, 'return!!i&&!Array.isArray(i.context)&&!!i.context.libraryMutation}', 'return!!i&&!Array.isArray(i.context)&&!!i.context?.libraryMutation}', "missing legacy message context guard");
  if (source.includes('function AiWriterDirectoryPicker({onDone:t})')) {
    source = source.replace('e.jsx("div",{className:"cloudsync__note",children:r?.root||"每个子目录是一部作品，仅显示其中的 .md / .txt 文件。"})', 'e.jsx("div",{className:"cloudsync__note",style:{overflowWrap:"anywhere"},children:r?.root||"每个子目录是一部作品，仅显示其中的 .md / .txt 文件。"})');
  } else if (source.includes('function L5({onDone:t})')) {
    source = source.replaceAll('function L5({onDone:t})', 'function AiWriterDirectoryPicker({onDone:t})').replaceAll('e.jsx(L5,{onDone:N})', 'e.jsx(AiWriterDirectoryPicker,{onDone:N})');
  } else {
    const oldMenu = 'const E5=[{kind:"writing",label:"写作设置",hint:"写法、去味与写作偏好",icon:Yc},{kind:"materials",label:"本书资料",hint:"查看与整理设定、伏笔等资料",icon:Rm},{kind:"cloud",label:"云同步",hint:"手动上传或拉取本书",icon:Mc},{kind:"shelf",label:"切换作品",hint:"查看书架或开启新书",icon:UT}];';
    const newMenu = bookConfigMenuWithoutWritingAndMaterials;
    source = replaceExactlyOnce(source, oldMenu, newMenu, "book configuration menu");
    source = replaceExactlyOnce(source, 'disabled:S!=="shelf"&&!i', 'disabled:S!=="shelf"&&S!=="library"&&!i', "book configuration disabled rule");
    const marker = 'function R5(){';
    const markerIndex = source.indexOf(marker);
    if (markerIndex < 0) throw new Error(`Book configuration component boundary not found in ${path.basename(assetPath)}`);
    source = source.slice(0, markerIndex) + directoryPanel + source.slice(markerIndex);
    const oldCloudPanel = 'e.jsx(As,{open:p==="cloud"&&!!i,anchorRef:c,onClose:_,align:"right",minWidth:280,children:i&&e.jsx("div",{role:"dialog","aria-label":"本书云同步",children:e.jsx(Hm,{bookId:i.id,onDone:N},i.id)})}),';
    const newCloudPanel = oldCloudPanel + 'e.jsx(As,{open:p==="library",anchorRef:c,onClose:N,align:"right",minWidth:300,children:e.jsx("div",{role:"dialog","aria-label":"小说目录",children:e.jsx(AiWriterDirectoryPicker,{onDone:N})})}),';
    source = replaceExactlyOnce(source, oldCloudPanel, newCloudPanel, "book cloud panel boundary");
  }

  source = removeWritingAndMaterialsMenuItems(source);
  source = patchLocalTree(source);
  source = replaceExactlyOnce(source, 's.packs.length===0', '!Array.isArray(s.packs)||s.packs.length===0', "quota balance packs guard");
  source = replaceExactlyOnce(
    source,
    'c=Array.isArray(s.context)?{skills:[],files:s.context,webSearch:!1}:s.context,d=uR(c.displayText?.trim()||s.content)',
    'c=Array.isArray(s.context)?{skills:[],files:s.context,webSearch:!1}:Object.assign({skills:[],files:[],webSearch:!1},s.context&&typeof s.context==="object"?s.context:{}),d=uR(c.displayText?.trim()||s.content)',
    "legacy message context fallback"
  );
  source = replaceExactlyOnce(source, 'r(T.items)', 'r(Array.isArray(T?.items)?T.items:[])', "usage history response guard");
  source = replaceExactlyOnce(source, 'a(T.items)', 'a(Array.isArray(T?.items)?T.items:[])', "order history response guard");
  if (source !== original) fs.writeFileSync(assetPath, source, "utf8");
  console.log(`Applied local tree contract to ${assetPath}`);
}

function patchMarkdownHeadingSpacing(source, assetPath) {
  const helperMarker = "function normalizeAssistantHeadings(text){";
  const helper = String.raw`function normalizeAssistantHeadings(text){
if(typeof text!=="string"||!text.includes("#"))return text;
const lines=text.split("\n");let fence=null;
for(let lineIndex=0;lineIndex<lines.length;lineIndex++){
const line=lines[lineIndex],marker=line.match(uS);
if(fence){if(marker&&marker[1][0]===fence.char&&marker[1].length>=fence.size&&/^[\x60~]+$/.test(line.trim()))fence=null;continue}
if(marker){fence={char:marker[1][0],size:marker[1].length};continue}
if(/^ {0,3}(?:#{1,6}[ \t]|(?:[-+*]|\d+[.)])[ \t]|>)/.test(line))continue;
const parts=[],inline=/([\x60]+)[^\x60]*?\1/g;let cursor=0,match;
while((match=inline.exec(line))){parts.push(line.slice(cursor,match.index).replace(/([^\s])[ \t]+(#{1,6})(?=[ \t]+\S)/g,"$1\n\n$2"),match[0]);cursor=match.index+match[0].length}
parts.push(line.slice(cursor).replace(/([^\s])[ \t]+(#{1,6})(?=[ \t]+\S)/g,"$1\n\n$2"));lines[lineIndex]=parts.join("")
}
return lines.join("\n")
}`;
  const renderer = 'function({text:s}){return e.jsx(uo,{remarkPlugins:e8,components:t8,children:yv(normalizeAssistantHeadings(s))})}';
  const oldRenderer = 'function({text:s}){return e.jsx(uo,{remarkPlugins:e8,components:t8,children:yv(s)})}';

  if (!source.includes(helperMarker)) {
    source = replaceExactlyOnce(source, "const e8=[mo,W1],t8=", `${helper}const e8=[mo,W1],t8=`, "assistant Markdown heading normalizer");
  }
  if (!source.includes(renderer)) {
    source = replaceExactlyOnce(source, oldRenderer, renderer, "assistant Markdown renderer normalization");
  }
  return source;
}

/**
 * Keep the model picker useful for provider models that do not publish a
 * reasoning profile. Those models still use the OpenAI-compatible effort field
 * at the proxy boundary, so the choice must survive selection and persistence.
 */
function patchUniversalReasoning(source, assetPath) {
  const genericProfile = '{id:"generic",label:"通用模型",kind:"full-effort",efforts:["none","low","medium","high","max"],chatTools:!0}';
  const oldResolver = 'function Ri(t){return aN.find(s=>s.id===t)??Nc(X_.find(s=>s.id===t)?.models[0])}';
  const newResolver = `function Ri(t){return aN.find(s=>s.id===t)??Nc(X_.find(s=>s.id===t)?.models[0])??(t==="generic"?${genericProfile}:void 0)}`;
  if (source.includes(oldResolver)) source = source.replace(oldResolver, newResolver);
  else if (!source.includes(newResolver)) throw new Error(`Generic reasoning resolver marker not found: ${assetPath}`);

  const oldFallback = 'function Z$(){return{adapterId:"auto",modeId:"auto",modes:[],defaultManualMode:"auto",description:"尚未识别此模型的专用适配，保持服务商默认参数；请使用真实模型 ID。",isGemini:!1,familyId:"",familyOptions:hm,includeThoughts:!1,canDisable:!1,usesLegacyModes:!1}}';
  const newFallback = 'function Z$(){return{adapterId:"generic",modeId:"auto",modes:[{id:"auto",label:"自动",description:"按任务选择思考强度"},{id:"low",label:"低",description:"低强度思考"},{id:"medium",label:"中",description:"中等强度思考"},{id:"high",label:"高",description:"高强度思考"},{id:"max",label:"最大",description:"最大强度思考"}],defaultManualMode:"medium",description:"通用模型支持通过 OpenAI 兼容接口设置思考强度。",isGemini:!1,familyId:"",familyOptions:hm,includeThoughts:!1,canDisable:!1,usesLegacyModes:!1}}';
  if (source.includes(oldFallback)) source = source.replace(oldFallback, newFallback);
  else if (!source.includes(newFallback)) throw new Error(`Generic reasoning fallback marker not found: ${assetPath}`);

  const oldBuiltinResolver = 'i==="glm-5.3"?"glm-5.3":Nc(t.model)?.id||""';
  const newBuiltinResolver = 'i==="glm-5.3"?"glm-5.3":Nc(t.model)?.id||"generic"';
  // Keep the existing profile resolver expression stable for bundle checks;
  // Nc itself supplies the generic profile for an unknown model.
  if (source.includes(newBuiltinResolver)) source = source.replace(newBuiltinResolver, oldBuiltinResolver);
  if (!source.includes(oldBuiltinResolver)) throw new Error(`Generic built-in profile marker not found: ${assetPath}`);
  const oldCatalogResolver = 'function Nc(t){const s=t?.trim().toLowerCase()??"",a=aN.find(r=>new RegExp(r.pattern).test(s));if(a)return a;const i=Q_(s);return i?{id:i.family.id,label:i.family.label,pattern:"",kind:"gemini",efforts:G$(i.family),chatTools:!0}:void 0}';
  const newCatalogResolver = `function Nc(t){const s=t?.trim().toLowerCase()??"",a=aN.find(r=>new RegExp(r.pattern).test(s));if(a)return a;const i=Q_(s);return i?{id:i.family.id,label:i.family.label,pattern:"",kind:"gemini",efforts:G$(i.family),chatTools:!0}:${genericProfile}}`;
  if (source.includes(oldCatalogResolver)) source = source.replace(oldCatalogResolver, newCatalogResolver);
  else if (!source.includes(newCatalogResolver)) throw new Error(`Generic catalog resolver marker not found: ${assetPath}`);

  const oldBuiltinSelection = 'function rN(t,s,a){const i=Qs(t);return Ri(s)?{...i,reasoning:{...i.reasoning,mode:a}}:{...i,reasoningMode:a}}';
  const newBuiltinSelection = 'function rN(t,s,a){const i=Qs(t);return Ri(s)?{...i,reasoning:{...i.reasoning,mode:a,...s==="generic"?{adapter:"generic"}:{}}}:{...i,reasoningMode:a}}';
  if (source.includes(oldBuiltinSelection)) source = source.replace(oldBuiltinSelection, newBuiltinSelection);
  else if (!source.includes(newBuiltinSelection)) throw new Error(`Generic built-in selection marker not found: ${assetPath}`);

  const oldCustomSelection = 'else r.reasoning={...wn(r.reasoning)?r.reasoning:{},mode:s};return r';
  const newCustomSelection = 'else r.reasoning={...wn(r.reasoning)?r.reasoning:{},mode:s,...i.adapterId==="generic"?{adapter:"generic"}:{}};return r';
  if (source.includes(oldCustomSelection)) source = source.replace(oldCustomSelection, newCustomSelection);
  else if (!source.includes(newCustomSelection)) throw new Error(`Generic custom selection marker not found: ${assetPath}`);
  return source;
}

patchAsset(mainAsset(sourceAssetsDir));
patchAsset(mainAsset(webAssetsDir));
