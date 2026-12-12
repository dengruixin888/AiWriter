import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const mainName = "index-CQbDFu4o.js";
const editorName = "EditorPane-c3lmYS_g.js";
function once(source, from, to, label) {
  const at = source.indexOf(from);
  if (at < 0 || source.indexOf(from, at + from.length) >= 0) throw new Error(`Expected one ${label}`);
  return source.slice(0, at) + to + source.slice(at + from.length);
}
function parse(name, text) { return ts.createSourceFile(name, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS); }

for (const assets of [path.join(root, "assets"), path.join(root, "client/web-dist/assets")]) {
  if (!fs.existsSync(assets)) continue;
  const mainFile = path.join(assets, mainName);
  let main = fs.readFileSync(mainFile, "utf8");
  if (!main.includes("/* aiwriter-editor-workspace-store-v1 */")) {
    const ast = parse(mainName, main);
    const statement = ast.statements.find(node => ts.isVariableStatement(node) && node.declarationList.declarations.some(decl => decl.name.getText(ast) === "g" && decl.initializer?.getText(ast).startsWith("I$(")));
    if (!statement) throw new Error("Application store initializer was not found");
    const install = `
/* aiwriter-editor-workspace-store-v1 */
const aiwriterEditorWorkspace=installEditorWorkspace({
  store:g,React:b,
  read:file=>jn(file.bookId,file.group,file.name),
  write:(file,revision,content)=>Gk(file.bookId,file.group,file.name,revision,content),
  getLegacy:()=>Dt,setLegacy:value=>{Dt=value},busy:()=>rs,persist:()=>Jn(()=>g.getState()),
  onSaved:(file,baseline,content,snapshot)=>{
    const state=g.getState();if(state.bookId!==file.bookId)return;
    const origin={document:{...file,reloadTick:state.fileReloadTick},baselineMarkdown:baseline,markdown:content};
    if(xo.includes(file.name)&&u3(baseline,content,snapshot?{before:snapshot.baselineText,after:snapshot.text}:void 0)){
      state.showToast("《"+file.name.replace(/\\.md$/,"")+"》有大幅修改，其余设定可能已跟不上",{label:"去体检",run:()=>g.getState().bookId===file.bookId&&g.getState().runLibraryAudit(file.name)});return true;
    }
    if(file.group==="正文"&&!pn(state.settings["book_form__"+file.bookId]??"",state.tree)&&m3(origin,snapshot)>800){
      state.showToast("这章手写 / 改动了不少——把新设定、人物与进展提取进资料库？",{label:"提取设定",run:()=>{if(g.getState().bookId!==file.bookId)return;g.getState().setCenterView("chat");g.getState().runChat({text:"把这一章的新设定、新人物与剧情进展提取进资料库。",skills:["设定提取"],files:[file.name],clearComposer:!1})}});return true;
    }
  }
});
ED(()=>aiwriterEditorWorkspace.flushBuffers(),()=>aiwriterEditorWorkspace.hasPendingBuffers());
`;
    main = main.slice(0, statement.end) + install + main.slice(statement.end);
    main = 'import{installEditorWorkspace}from"./editor-workspace.js";\n' + main;
    fs.writeFileSync(mainFile, main);
  }

  // Review/AI panels import the application store too. Give their hooks the
  // same pane facade as the editor, including callbacks that finish off-focus.
  const assistFile = path.join(assets, "assistIntent-DrES0J-K.js");
  let assist = fs.readFileSync(assistFile, "utf8");
  if (!assist.includes("/* aiwriter-pane-assist-v1 */")) {
    const ast = parse("assist.js", assist);
    const imports = ast.statements.filter(ts.isImportDeclaration);
    const exportStatement = ast.statements.find(ts.isExportDeclaration);
    if (!exportStatement || !ts.isNamedExports(exportStatement.exportClause)) throw new Error("AI panel exports were not found");
    const names = exportStatement.exportClause.elements.map(node => ({ local: (node.propertyName ?? node.name).text, exported: node.name.text }));
    const endImports = imports.at(-1).end;
    let header = once(assist.slice(0, endImports), "u as k,", "u as applicationStore,", "AI panel application store import");
    let body = assist.slice(endImports, exportStatement.getStart(ast));
    body = once(body, "function Zt(){const s=$e;return $e=null,s}", "function Zt(){const s=$e;$e=null;return s??(paneId&&getEditorWorkspace().state.active===paneId?aiwriterDefaultAssist.f():null)}", "pane review launch intent");
    assist = header + '\nimport{getEditorWorkspace}from"./editor-workspace.js";\n/* aiwriter-pane-assist-v1 */\nfunction createPaneAssist(paneId){const k=paneId?getEditorWorkspace().paneStore(paneId):applicationStore;\n' + body + '\nreturn{' + names.map(n => `${n.exported}:${n.local}`).join(",") + '};}\nconst aiwriterDefaultAssist=createPaneAssist(null);const{' + names.map(n => `${n.exported}:${n.local}`).join(",") + '}=aiwriterDefaultAssist;\n' + exportStatement.getText(ast).replace("export{", "export{createPaneAssist,");
    fs.writeFileSync(assistFile, assist);
  }

  const editorFile = path.join(assets, editorName);
  let editor = fs.readFileSync(editorFile, "utf8");
  if (!editor.includes("/* aiwriter-editor-workspace-factory-v1 */")) {
    const ast = parse(editorName, editor);
    const imports = ast.statements.filter(ts.isImportDeclaration);
    const lastImport = imports[imports.length - 1];
    let header = editor.slice(0, lastImport.end);
    header = once(header, "u as y,", "u as applicationStore,", "editor application store import");
    header = once(header, "az as Gn,", "az as legacyFlush,", "editor flush import");
    let body = editor.slice(lastImport.end);
    body = once(body, "export{Ia as default};", "return Ia;", "editor export");
    body = once(body, "const[openTabs,setOpenTabs]=u.useState([]);", "const openTabs=y(state=>state.workspaceTabs);const setOpenTabs=value=>workspace.setTabs(paneId,value);", "pane tabs");
    const closeStart = body.indexOf("  const closeTab=async tab=>{");
    const closeEnd = body.indexOf("  const handleTabKey=", closeStart);
    if (closeStart < 0 || closeEnd < 0) throw new Error("Tab close handler was not found");
    body = body.slice(0, closeStart) + "  const closeTab=tab=>workspace.closeTab(paneId,tab);\n" + body.slice(closeEnd);
    const guard = 'u.useEffect(()=>{if(!t||q())return;const bridge={beforeLeave:target=>smartBridgeRef.current?.beforeLeave(target)??!0};window.__AIWRITER_SMART_EDITOR__=bridge;return()=>{if(window.__AIWRITER_SMART_EDITOR__===bridge)delete window.__AIWRITER_SMART_EDITOR__}},[t]);';
    body = once(body, guard, 'u.useEffect(()=>workspace.registerGuard(paneId,target=>smartBridgeRef.current?.beforeLeave(target)??!0),[]);', "pane AI navigation guard");
    body = once(body, 'document.querySelector(".editorpane__smart-tools-mount")', 'document.querySelector(\'[data-editor-pane="\'+paneId+\'"] .editorpane__smart-tools-mount\')', "pane toolbar portal");
    body = once(body, 'u.useEffect(()=>(c.current=w,()=>{w&&ze.delete(w)}),[w])', 'u.useEffect(()=>{c.current=w;const unregister=workspace.registerEditor(paneId,w);return()=>{unregister();w&&ze.delete(w)}},[w])', "pane editor registration");
    // The toolbar and mobile hooks can remain mounted while a pane is temporarily hidden.
    // Their editor instance and undo history are retained by the stable factory component.
    editor = header + '\nimport{getEditorWorkspace}from"./editor-workspace.js";\nimport{createEditorWorkspaceView}from"./editor-workspace-view.js";\n/* aiwriter-editor-workspace-factory-v1 */\nfunction createAiWriterPane(paneId){\nconst workspace=getEditorWorkspace(),y=workspace.paneStore(paneId),Gn=(flush,pending)=>workspace.registerFlush(paneId,flush,pending);\n' + body + '\n}\nconst AiWriterSplitEditor=createEditorWorkspaceView(u,s,createAiWriterPane);export{AiWriterSplitEditor as default};\n';
    fs.writeFileSync(editorFile, editor);
  }
  if (!editor.includes("const paneAssist=createPaneAssist(paneId)")) {
    const ast = parse(editorName, editor);
    const assistImport = ast.statements.find(node => ts.isImportDeclaration(node) && node.moduleSpecifier.text === "./assistIntent-DrES0J-K.js");
    if (!assistImport?.importClause?.namedBindings || !ts.isNamedImports(assistImport.importClause.namedBindings)) throw new Error("Editor AI panel imports were not found");
    const names = assistImport.importClause.namedBindings.elements.map(node => `${(node.propertyName ?? node.name).text}:${node.name.text}`);
    editor = once(editor, 'import{getEditorWorkspace}from"./editor-workspace.js";', 'import{getEditorWorkspace}from"./editor-workspace.js";import{createPaneAssist}from"./assistIntent-DrES0J-K.js";', "pane AI factory import");
    editor = once(editor, 'function createAiWriterPane(paneId){', 'function createAiWriterPane(paneId){\nconst paneAssist=createPaneAssist(paneId);const{' + names.join(",") + '}=paneAssist;', "pane AI factory binding");
  }
  if (editor.includes('document.querySelector(".smart-edit__output")')) editor = once(editor, 'document.querySelector(".smart-edit__output")', 'document.querySelector(\'[data-editor-pane="\'+paneId+\'"] .smart-edit__output\')', "pane inline AI portal");
  if (!editor.includes("function Ia({open:t,workspaceControls})")) {
    editor = once(editor, "function Ia({open:t})", "function Ia({open:t,workspaceControls})", "editor header controls prop");
    editor = once(editor, 'children:h?s.jsx(Qs,{size:15,strokeWidth:1.8}):s.jsx(Ys,{size:15,strokeWidth:1.8})})]})', 'children:h?s.jsx(Qs,{size:15,strokeWidth:1.8}):s.jsx(Ys,{size:15,strokeWidth:1.8})}),workspaceControls]})', "editor header controls slot");
  }
  fs.writeFileSync(editorFile, editor);
  const htmlFile = path.join(assets, "../index.html");
  if (fs.existsSync(htmlFile)) {
    let html = fs.readFileSync(htmlFile, "utf8");
    if (!html.includes('href="./assets/editor-workspace.css"')) {
      html = html.replace('    <link rel="stylesheet" href="./assets/floating-dock.css">', '    <link rel="stylesheet" href="./assets/floating-dock.css">\n    <link rel="stylesheet" href="./assets/editor-workspace.css">');
      fs.writeFileSync(htmlFile, html);
    }
  }
  console.log(`Split editor integrated: ${assets}`);
}
