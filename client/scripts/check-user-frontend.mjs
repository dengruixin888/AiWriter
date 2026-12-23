import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { build } from "esbuild";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const requiredFiles = [
  "src/editor-workspace.ts",
  "scripts/local-web.mjs",
  "src/preview-library.ts",
  "src/book-archive.ts",
  "src/editor-workspace-view.ts",
  "web-dist/assets/editor-workspace.js",
  "web-dist/assets/editor-workspace-shared.js",
  "web-dist/assets/editor-workspace-view.js",
  "web-dist/assets/editor-workspace.css",
  "src/model-picker.tsx",
  "src/model-picker-adapter.tsx",
  "../assets/index-CQbDFu4o.js",
  "web-dist/index.html",
  "web-dist/assets/index-CQbDFu4o.js",
  "web-dist/assets/model-picker-v2.css",
  "web-dist/assets/floating-dock.js",
  "web-dist/assets/floating-dock.css",
  "web-dist/assets/preview-library.js",
  "web-dist/assets/agent-runtime.js",
  "../prompt-plaza.js",
  "../prompt-plaza.css",
  "web-dist/prompt-plaza.js",
  "web-dist/prompt-plaza.css",
  "../mode-controls.js",
  "../mode-controls.css",
  "../assets/prompt-icon.svg",
  "web-dist/mode-controls.js",
  "web-dist/mode-controls.css",
  "web-dist/assets/prompt-icon.svg",
];

for (const relativePath of requiredFiles) {
  const absolutePath = path.join(root, relativePath);
  if (!fs.existsSync(absolutePath)) throw new Error(`Missing user frontend artifact: ${relativePath}`);
}

const stagedIndex = fs.readFileSync(path.join(root, "web-dist/index.html"), "utf8");
assert.ok(stagedIndex.includes("assets/editor-workspace.css"), "Split editor styles must be included in the app shell");
const compiled=await build({
  entryPoints: ["editor-workspace.ts","editor-workspace-view.ts"].map(name=>path.join(root,"src",name)),
  outdir:path.join(root,"web-dist/assets"),write:false,bundle:true,splitting:true,chunkNames:"editor-workspace-shared",
  format:"esm",platform:"browser",target:"es2020",minify:true
});
for(const file of compiled.outputFiles) assert.ok(fs.readFileSync(file.path).equals(file.contents),`Stale editor bundle: ${file.path}`);
assert.ok(fs.readFileSync(path.join(root,"src/editor-workspace.css")).equals(fs.readFileSync(path.join(root,"web-dist/assets/editor-workspace.css"))));
assert.ok(stagedIndex.includes("assets/preview-library.js") && stagedIndex.indexOf("assets/preview-library.js") < stagedIndex.indexOf("frontend-bridge.js"));
for (const filename of ["EditorPane-c3lmYS_g.js", "assistIntent-DrES0J-K.js"]) {
  assert.equal(fs.readFileSync(path.join(root, "../assets", filename), "utf8"), fs.readFileSync(path.join(root, "web-dist/assets", filename), "utf8"), `Staged split editor asset differs from its source: ${filename}`);
}
assert.ok(stagedIndex.indexOf("assets/agent-runtime.js") < stagedIndex.indexOf("frontend-bridge.js"), "Agent runtime must load before the bridge");
for (const marker of ["assets/floating-dock.js", "assets/floating-dock.css"]) {
  assert.ok(stagedIndex.includes(marker), `Staged app shell is missing ${marker}`);
}
for (const marker of ["prompt-plaza.js", "prompt-plaza.css"]) {
  assert.ok(stagedIndex.includes(marker), `Staged app shell is missing ${marker}`);
}
for (const marker of ["mode-controls.js", "mode-controls.css"]) {
  assert.ok(stagedIndex.includes(marker), `Staged app shell is missing ${marker}`);
}
const modeControls = fs.readFileSync(path.join(root, "../mode-controls.js"), "utf8");
assert.ok(modeControls.includes("aiwriter-mode-control--toolbar"), "Mode toolbar control is missing");
const promptPlaza = fs.readFileSync(path.join(root, "../prompt-plaza.js"), "utf8");
assert.ok(promptPlaza.includes("aiwriter:open-prompt-plaza"), "Prompt plaza open event is missing");
const modeControlStyles = fs.readFileSync(path.join(root, "../mode-controls.css"), "utf8");
assert.ok(modeControlStyles.includes(".dock__refs { scrollbar-width: none; }") && modeControlStyles.includes(".dock__refs::-webkit-scrollbar { display: none; }"), "File reference scrollbar indicator should stay visually hidden while remaining scrollable");
const dockBundle = fs.readFileSync(path.join(root, "web-dist/assets/floating-dock.js"), "utf8");
assert.ok(dockBundle.includes("\\u65B0\\u5EFA\\u5BF9\\u8BDD") && dockBundle.includes("\\u6280\\u80FD\\u5E7F\\u573A"), "Floating dock actions are missing from the staged bundle");
assert.ok(dockBundle.includes("aiwriter:open-prompt-plaza") && (dockBundle.includes("\\u63D0\\u793A\\u8BCD\\u5E7F\\u573A") || dockBundle.includes("\\u63D0\\u793A\\u8BCD\\u5E93")), "The prompt library action should open its independent user surface");
for (const removed of ["世界观资料库", "项目长期记忆", "写作风格", "修改审阅", "版本与备份"]) {
  assert.ok(!dockBundle.includes(removed), `Removed shortcut returned to the staged bundle: ${removed}`);
}
assert.ok(
  dockBundle.includes("\\u9996\\u9875") &&
    dockBundle.includes('.srail__card.is-active .srail__card-main")??document.querySelector(".srail__card .srail__card-main') &&
    dockBundle.includes('.srail__entry[aria-label="\\u65B0\\u4F1A\\u8BDD"]'),
  "Home navigation should return to the current or latest conversation",
);

const modelPickerSource = fs.readFileSync(path.join(root, "src/model-picker.tsx"), "utf8");
for (const marker of ["function matchesQuery", 'placeholder="Search models"', "const [query, setQuery", "function onSearchKeyDown"]) {
  if (modelPickerSource.includes(marker)) throw new Error(`Model picker source still contains search behavior: ${marker}`);
}
const dockEntrySource = fs.readFileSync(path.join(root, "src/floating-dock-entry.tsx"), "utf8");
assert.ok(dockEntrySource.includes("source.click()") && dockEntrySource.includes("syncAccountAnchor(source, avatar)"), "Desktop account button is missing its positioned click anchor");
const dockStyles = fs.readFileSync(path.join(root, "web-dist/assets/floating-dock.css"), "utf8");
assert.ok(dockStyles.includes(".userbar--source-hidden{position:fixed") && dockStyles.includes("visibility:hidden") && !dockStyles.includes(".userbar--source-hidden{display:none"), "Hidden account anchor must retain a measurable box");

const bundlePaths = [
  path.resolve(root, "../assets/index-CQbDFu4o.js"),
  path.join(root, "web-dist/assets/index-CQbDFu4o.js"),
];
for (const [index, bundlePath] of bundlePaths.entries()) {
  const bundle = fs.readFileSync(bundlePath, "utf8");
  if (!bundle.includes('P.value?Math.min(120,Math.max(48,P.scrollHeight)):48')) {
    throw new Error(`Chat composer autosize bounds are missing: ${bundlePath}`);
  }
  for (const marker of ["modelpicker-v2", "function S8(){"]) {
    if (!bundle.includes(marker)) throw new Error(`User frontend bundle missing ${marker}: ${bundlePath}`);
  }
  const pickerStart = bundle.indexOf("function S8(){");
  const pickerEnd = bundle.indexOf("const l_=7", pickerStart);
  const picker = bundle.slice(pickerStart, pickerEnd);
  for (const marker of [
    'buildCategoryRails(availableChannels)',
    'B.category.id===activeProvider.id',
    'iconKey:AiWriterProviderIcons.resolveProviderIconKey(ke)',
    'providerGlyph=B=>e.jsx(AiWriterProviderGlyph',
    'Et.displayName||Et.name',
    'find(B=>(B.id||B.modelKey)===Pe)?.displayName',
    'thinkingModes=He?(qe.modes||[]).filter(B=>!["auto","none","off","disabled"].includes(B.id)):[]',
    'const filledModeCount=He&&!["none","off","disabled"].includes(et)?modeIndex+1:0;',
    'className:"modelpicker-v2__trigger-effort","aria-label":"模型强度："+(He?lt:"服务商默认")',
    'className:P<filledModeCount?"is-filled":""',
    'disabled:J||!He',
    'He?"思考":"思考 · 默认"',
  ]) {
    if (!picker.includes(marker)) throw new Error(`Model picker effort indicator is missing ${marker}: ${bundlePath}`);
  }
  for (const marker of ['className:"modelpicker-v2__search"', 'placeholder:"搜索模型"', "onSearchKeyDown", "search=K.trim().toLowerCase()"]) {
    if (picker.includes(marker)) throw new Error(`Model picker search control remains ${marker}: ${bundlePath}`);
  }
  if (!picker.includes("minWidth:0")) {
    throw new Error(`Model picker popover min-width is not responsive: ${bundlePath}`);
  }
  if (!picker.includes("if(Fe===void 0)le(!0);")) {
    throw new Error(`Model picker closes after changing thinking strength: ${bundlePath}`);
  }
  assert.ok(bundle.includes('id:"generic",label:"通用模型"'), `Generic reasoning profile is missing: ${bundlePath}`);
  assert.ok(bundle.includes('profileKey=/^deepseek-v4-(?:flash|pro)$/'), `Provider model profile mapping is missing: ${bundlePath}`);
  assert.ok(bundle.includes('B==="glm-5.3"?"glm-5.3"'), `GLM-5.3 catalog profile mapping is missing: ${bundlePath}`);
  if (picker.includes('className:"modelpicker-v2__trigger-effort",children:lt')) {
    throw new Error(`Model picker trigger is rendering a static effort label: ${bundlePath}`);
  }
  for (const marker of ["AiWriterDirectoryPicker", 'kind:"library"', 'label:"小说目录"', 'open_library_directory']) {
    if (!bundle.includes(marker)) throw new Error(`Directory picker bundle marker missing ${marker}: ${bundlePath}`);
  }
  for (const marker of ["PermissionSettings", 'permission"', 'Fu[t]']) {
    if (!bundle.includes(marker)) throw new Error(`Permission settings marker missing ${marker}: ${bundlePath}`);
  }
  if (bundle.includes('e.jsx(SS,{') || bundle.includes('e.jsx(SS,{variant:"mobile"}')) {
    throw new Error(`Removed permission dock button is still present: ${bundlePath}`);
  }
  for (const marker of ["parentDir", "isLibraryRoot", "新建子文件夹", "targetFolderPath", "isWithinFolder", "所有子目录和文件"] ) {
    if (!bundle.includes(marker)) throw new Error(`Nested local tree bundle marker missing ${marker}: ${bundlePath}`);
  }
  for (const marker of ['application/x-aiwriter-file', 'onDragOver', 'onDrop', 'dragFile']) {
    assert.ok(bundle.includes(marker), `File-list chat drag/drop marker is missing (${marker}): ${bundlePath}`);
  }
  assert.ok(!bundle.includes('P.dataTransfer?.types?.includes("application/x-aiwriter-file")'), `Incompatible DataTransfer.types.includes check remains: ${bundlePath}`);
  for (const marker of [
    'function normalizeAssistantHeadings(text){',
    'children:yv(normalizeAssistantHeadings(s))',
    'replace(/([^\\s])[ \\t]+(#{1,6})(?=[ \\t]+\\S)/g,"$1\\n\\n$2")',
  ]) {
    assert.ok(bundle.includes(marker), `Inline Markdown heading normalization is missing (${marker}): ${bundlePath}`);
  }
  const headingHelperStart = bundle.indexOf("function normalizeAssistantHeadings(text){");
  const headingHelperEnd = bundle.indexOf("const e8=", headingHelperStart);
  assert.ok(headingHelperStart >= 0 && headingHelperEnd > headingHelperStart, `Markdown heading normalizer is incomplete: ${bundlePath}`);
  const normalizeAssistantHeadings = new Function(
    "uS",
    `${bundle.slice(headingHelperStart, headingHelperEnd)}\nreturn normalizeAssistantHeadings;`,
  )(/^ {0,3}(`{3,}|~{3,})/);
  assert.equal(
    normalizeAssistantHeadings("Intro paragraph. ### 一、本章定位\n- 核心事件：继续推进"),
    "Intro paragraph.\n\n### 一、本章定位\n- 核心事件：继续推进",
    `Inline heading should start a new Markdown block: ${bundlePath}`,
  );
  assert.equal(
    normalizeAssistantHeadings("```md\nText ### stays literal\n```"),
    "```md\nText ### stays literal\n```",
    `Fenced code must remain unchanged: ${bundlePath}`,
  );
  assert.equal(
    normalizeAssistantHeadings("Use `### literal code` in docs"),
    "Use `### literal code` in docs",
    `Inline code must remain unchanged: ${bundlePath}`,
  );
  if (bundle.includes('style:V.depth?{marginLeft:(Math.min(V.depth,8)*44)+"px"}')) {
    throw new Error(`Legacy file list indentation remains: ${bundlePath}`);
  }
  for (const marker of ['quotaBalance', 'context', 'composerBySession']) {
    if (!bundle.includes(marker)) throw new Error(`Core conversation state marker is missing ${marker}: ${bundlePath}`);
  }
  if (bundle.includes('kind:"cloud",label:"云同步",hint:"手动上传或拉取本书"')) {
    throw new Error(`Old cloud-sync book entry is still present: ${bundlePath}`);
  }
  if (index === 1 && !bundle.includes("__AIWRITER_BACKEND__")) {
    throw new Error(`Staged frontend bundle is missing the AiWriter backend bridge: ${bundlePath}`);
  }
  assert.ok(bundle.includes("srail__card") || bundle.includes("sidebar"), `User sidebar component is missing: ${bundlePath}`);
  const composerStart = bundle.indexOf("function M8({anchorRef:t,focusInput:s})");
  const composerEnd = bundle.indexOf("const R8=", composerStart);
  if (composerStart < 0 || composerEnd < 0) throw new Error(`Composer plugin menu was not found: ${bundlePath}`);
  const composerMenu = bundle.slice(composerStart, composerEnd);
  for (const marker of [
    'composer-action--plugin',
    '"aria-label":"调用插件"',
    'children:"调用插件"',
    'const R=MN(f,ed(j,M),h),E=f.filter(R=>R.enabled&&Ja(R))',
    'R.concat([{key:"styles",label:"我的风格",items:E}])',
    'f.filter(R=>R.enabled&&Ja(R))',
    'R.label==="对话工具"?null:e.jsx("div",{className:"composer-menu__heading",children:R.label})',
  ]) {
    if (!composerMenu.includes(marker)) throw new Error(`Composer plugin action is missing ${marker}: ${bundlePath}`);
  }
  if (composerMenu.includes('filter(R=>R.label!=="对话工具")')) {
    throw new Error(`Composer plugin menu is hiding selected conversation skills: ${bundlePath}`);
  }
  for (const label of ['children:"灵感随笔"', 'children:"修改资料"', 'children:"引用文件"']) {
    if (composerMenu.includes(label)) throw new Error(`Removed composer menu item remains (${label}): ${bundlePath}`);
  }
  for (const marker of [
    'composer-action--file',
    'title:"添加文件"',
    'openPicker("file",fileButtonRef)',
    'className:"composer-action__label",children:"添加文件"',
    'className:"dock__refs-clear"',
    'title:"清除全部技能和文件"',
    'skillSel:{},fileSel:{}',
  ]) {
    if (!bundle.includes(marker)) throw new Error(`Composer file action is missing ${marker}: ${bundlePath}`);
  }
  assert.equal((bundle.match(/composer-action--file/g) ?? []).length, 1, `Composer file action is duplicated: ${bundlePath}`);
  const composerInputStart = bundle.indexOf("function L8()");
  const composerInputEnd = bundle.indexOf("const Au=", composerInputStart);
  const composerInput = bundle.slice(composerInputStart, composerInputEnd);
  if (composerInput.includes('if(P.key==="Backspace"&&Nt)')) throw new Error(`Composer backspace auto-removal remains: ${bundlePath}`);
  assert.ok(composerInput.indexOf('e.jsx(M8,{anchorRef:u,focusInput:()=>d.current?.focus()})') < composerInput.indexOf('composer-action--file'), `Plugin button should precede file button: ${bundlePath}`);
  for (const marker of ["Ctrl+N", "Ctrl+W", "runNextChapter", "dock__chapter-actions", "arcplan__next-primary"]) {
    if (bundle.includes(marker)) throw new Error(`Removed chapter entry is present: ${marker}: ${bundlePath}`);
  }
  if (bundle.includes('className:"chathead__search"') || bundle.includes('className:"chathead__tools"')) {
    throw new Error(`Whole-book search control is present: ${bundlePath}`);
  }
  if (/e\.jsx\(lO/.test(bundle)) throw new Error(`Empty-page starter cards are present: ${bundlePath}`);
}

const bridgeSource = fs.readFileSync(path.resolve(root, "../frontend-bridge.js"), "utf8");
assert.ok(!bridgeSource.includes('document.addEventListener("dragover"'), "File-tree chat drop bridge code should be removed");
assert.ok(bridgeSource.includes('eventType: "TOOL_COMPLETED"'), "Agent tool completion events should enter trace replay");
assert.ok(bridgeSource.includes('var runSelect = document.createElement("select")'), "Agent usage view should allow selecting a historical run");
assert.ok(bridgeSource.includes('timeline.sort(function (left, right) { return replayTime(left.at) - replayTime(right.at); })'), "Agent replay rows should be ordered chronologically across local and server timestamps");
for (const marker of [
  'case "inline_chat": return inlineChat(args);',
  'case "cancel_inline_chat":',
  'var EDITOR_ASSIST_MODES = new Set(["rewrite", "expand", "condense", "polish", "scene", "tone", "custom", "deai", "continue"]);',
  'var endpoint = builtin ? API + "/api/v1/llm/proxy/stream"',
]) {
  assert.ok(bridgeSource.includes(marker), `Editor AI bridge is missing ${marker}`);
}

for (const stylesheetPath of [
  path.resolve(root, "../assets/index-BTWymUla.css"),
  path.join(root, "web-dist/assets/index-BTWymUla.css"),
]) {
  const stylesheet = fs.readFileSync(stylesheetPath, "utf8");
  assert.ok(!stylesheet.includes(".dock.is-drop{"), `Chat composer drop target styling remains: ${stylesheetPath}`);
  for (const marker of [
    ".composer-action{flex:0 0 auto;width:auto;min-width:36px",
    '.dock__toolbar[data-layout=icons] .composer-action__label{display:none}',
    ".usermsg__actions{display:flex;align-items:center;justify-content:flex-end",
    ".usermsg__action{height:28px;padding:0 7px;font-size:12px}",
    ".dock__refs-clear{height:24px;padding:0 8px",
    "/* aiwriter-smart-output-footer-fit-v1 */",
    ".smart-edit__output .inlineai__foot{flex:0 0 auto!important;min-height:72px;height:auto!important",
  ]) {
    assert.ok(stylesheet.includes(marker), `Split composer action style is missing ${marker}: ${stylesheetPath}`);
  }
}

for (const relativePath of ["../assets/model-picker-v2.css", "web-dist/assets/model-picker-v2.css"]) {
  const stylesheet = fs.readFileSync(path.join(root, relativePath), "utf8");
  for (const marker of [
    ".modelpicker-v2__trigger-effort .modelpicker-v2__meter{height:17px;gap:2px;transform:translateY(-2px)}",
    ".modelpicker-v2__trigger-effort .modelpicker-v2__meter i.is-filled{background:#18181b}",
    ".modelpicker-v2-popover{width:min(20vw,calc(100vw - 24px))!important",
    "@media(max-width:540px){.modelpicker-v2-popover{width:min(60vw,calc(100vw - 16px))!important",
    ".modelpicker-v2__trigger-icon{width:22px;height:22px",
    ".modelpicker-v2__trigger-icon{flex:0 0 22px}",
  ]) {
    if (!stylesheet.includes(marker)) throw new Error(`Model picker effort indicator style is missing ${marker}: ${relativePath}`);
  }
  if (stylesheet.includes(".modelpicker-v2__search") || stylesheet.includes(".modelpicker-v2__clear")) {
    throw new Error(`Model picker search styles remain in ${relativePath}`);
  }
  if (stylesheet.includes(".modelpicker-v2__trigger-effort:before")) {
    throw new Error(`Model picker effort indicator is still statically drawn: ${relativePath}`);
  }
}

for (const relativePath of ["../assets/index-BTWymUla.css", "web-dist/assets/index-BTWymUla.css"]) {
  const stylesheet = fs.readFileSync(path.join(root, relativePath), "utf8");
  if (!stylesheet.includes(".dock--compact .dock__textarea{display:block;min-height:48px;max-height:120px;overflow-y:auto}")) {
    throw new Error(`Chat composer max height is not synchronized: ${relativePath}`);
  }
}

const editorAsset = fs.readdirSync(path.resolve(root, "../assets")).find((entry) => {
  return entry.startsWith("EditorPane-") && entry.endsWith(".js");
});
if (!editorAsset) throw new Error("User editor bundle was not found");
for (const editorBundlePath of [
  path.resolve(root, "../assets", editorAsset),
  path.join(root, "web-dist/assets", editorAsset),
]) {
  const editorBundle = fs.readFileSync(editorBundlePath, "utf8");
  const toolbarStart = editorBundle.indexOf('className:"editorpane__bar"');
  const toolbarEnd = editorBundle.indexOf('className:"editorpane__body"', toolbarStart);
  if (toolbarStart < 0 || toolbarEnd < 0) {
    throw new Error(`User editor toolbar was not found: ${editorBundlePath}`);
  }
  const toolbar = editorBundle.slice(toolbarStart, toolbarEnd);
  for (const marker of [
    'onClick:pt,title:"在光标处续写"',
    'We.map(f=>s.jsxs("button",{className:"editorpane__ai",onClick:()=>{Ke(f)}',
  ]) {
    if (toolbar.includes(marker)) {
      throw new Error(`Removed editor toolbar action is present: ${marker}: ${editorBundlePath}`);
    }
  }
}

for (const editorBundlePath of [
  path.resolve(root, "../assets/EditorPane-c3lmYS_g.js"),
  path.join(root, "web-dist/assets/EditorPane-c3lmYS_g.js"),
]) {
  const editorBundle = fs.readFileSync(editorBundlePath, "utf8");
  for (const marker of [
    "function AiWriterEditorQuickActions(",
    'className:"editor-tabs__list"',
    "最多保留 20 个",
    "AiWriterEditorMatches",
    "全部替换",
    "一键排版（去空格、压缩空行、首行缩进）",
    's.jsx(AiWriterEditorQuickActions,{editor:v}),',
    "function AiWriterCancelInlineChat(requestId)",
    "function Ce(t,e){return null}",
    'AiWriterCancelInlineChat(v.current)',
    "/* aiwriter-smart-output-edit-v1 */",
    'className:"inlineai__editarea"',
    'outputEditing?"完成":"编辑"',
    'onClick:cancelOutputEdit',
    'applyResult=action=>{if(I!=="done"||!ce())return;',
    'He=()=>applyResult(e.mode==="continue"?"insert":"replace")',
    'insertContentAt({from:H,to:K},C).run()',
  ]) {
    assert.ok(editorBundle.includes(marker), `Editor bundle missing ${marker}: ${editorBundlePath}`);
  }
  assert.ok(!editorBundle.includes("reviseEditorFile({...K,signal:D.signal})"), `Selection edits still use the unavailable book-task path: ${editorBundlePath}`);
}

for (const assistBundlePath of [
  path.resolve(root, "../assets/assistIntent-DrES0J-K.js"),
  path.join(root, "web-dist/assets/assistIntent-DrES0J-K.js"),
]) {
  const assistBundle = fs.readFileSync(assistBundlePath, "utf8");
  assert.ok(assistBundle.includes('a.group!=="write"'), `Writing shortcuts are still visible in ${assistBundlePath}`);
  assert.ok(assistBundle.includes("function AssistWordStats({editor})"), `Word count component is missing from ${assistBundlePath}`);
  assert.ok(assistBundle.includes('title:"当前选中字数 / 总字数"'), `Word count label is missing from ${assistBundlePath}`);
  assert.ok(assistBundle.includes('editor.on("selectionUpdate",update)'), `Selection word count is not reactive in ${assistBundlePath}`);
  assert.ok(assistBundle.includes("doc.textBetween(0,doc.content.size"), `Document word count is missing from ${assistBundlePath}`);
}

for (const assetDir of [
  path.resolve(root, "../assets/editor-icons"),
  path.join(root, "web-dist/assets/editor-icons"),
]) {
  for (const icon of ["search.svg", "replace.svg", "format.svg", "copy.svg", "undo.svg", "redo.svg"]) {
    assert.ok(fs.existsSync(path.join(assetDir, icon)), `Missing editor icon ${icon}: ${assetDir}`);
  }
}

for (const stylesheetPath of [
  path.resolve(root, "../assets/EditorPane-DPMdx5Rm.css"),
  path.join(root, "web-dist/assets/EditorPane-DPMdx5Rm.css"),
]) {
  const stylesheet = fs.readFileSync(stylesheetPath, "utf8");
  for (const marker of [".editor-tabs__list{", ".editor-quick__panel{", ".editor-quick__button:focus-visible"]) {
    assert.ok(stylesheet.includes(marker), `Editor stylesheet missing ${marker}: ${stylesheetPath}`);
  }
}

for (const stylesheetPath of [
  path.resolve(root, "../assets/assistIntent-DEFTTmAN.css"),
  path.join(root, "web-dist/assets/assistIntent-DEFTTmAN.css"),
]) {
  const stylesheet = fs.readFileSync(stylesheetPath, "utf8");
  assert.ok(stylesheet.includes(".wassist__wordstats{"), `Word count styles are missing from ${stylesheetPath}`);
}

function findBundle(prefix) {
  const assetsDir = path.join(root, "web-dist/assets");
  const matches = fs.readdirSync(assetsDir).filter((entry) => entry.startsWith(prefix) && entry.endsWith(".js"));
  if (matches.length !== 1) throw new Error(`Expected one ${prefix} bundle, found ${matches.length}`);
  return fs.readFileSync(path.join(assetsDir, matches[0]), "utf8");
}

function findStylesheet(prefix) {
  const assetsDir = path.join(root, "web-dist/assets");
  const matches = fs.readdirSync(assetsDir).filter((entry) => entry.startsWith(prefix) && entry.endsWith(".css"));
  if (matches.length !== 1) throw new Error(`Expected one ${prefix} stylesheet, found ${matches.length}`);
  return fs.readFileSync(path.join(assetsDir, matches[0]), "utf8");
}

const desktopPlaza = findBundle("SkillPlaza-");
const mobilePlaza = findBundle("MobilePlaza-");
const desktopPlazaCss = findStylesheet("SkillPlaza-");
const mobilePlazaCss = findStylesheet("MobilePlaza-");
assert.ok(!desktopPlaza.includes('className:"plaza-nav"'), "desktop plaza still renders built-in category navigation");
assert.ok(
  desktopPlaza.includes('children:[e.jsxs("div",{className:"plaza-main",children:['),
  "desktop plaza main container structure is invalid",
);
for (const [label, bundle, markers] of [
  ["desktop plaza", desktopPlaza, [
    'if(a){if(p(),s==="online"){B("online");return}T("all"),B("local")}',
    'F==="all"?(De&&Za?ca():e.jsx("div",{className:"plaza-grid",children:de.filter(Je).filter(aa).map(oa)}))',
    'Xs=[{id:"featured",label:"推荐"},{id:"all",label:"全部"}]',
    'r==="featured"?e.jsx(it,{bump:S,share:T,onJump:p}):e.jsx(rt,{sort:"new",ranked:!1',
    'G=j=>{_(j),p("all")}',
    'children:"暂无编辑精选"',
  ]],
  ["mobile plaza", mobilePlaza, [
    'const ka=[{id:"featured",label:"推荐"},{id:"all",label:"全部"}]',
    'va=[{id:"all",label:"全部类型"}',
    's==="featured"?e.jsx(Ma,{bump:x,share:le}):e.jsx(Oa,{sort:"new",ranked:!1',
    'Te=()=>{A(w.trim()),w.trim()&&_("all")}',
    'onClick:()=>{f(l.id),_("all")}',
    'children:"暂无编辑精选"',
  ]],
]) {
  for (const marker of markers) {
    assert.ok(bundle.includes(marker), `${label} is missing ${marker}`);
  }
}

for (const [label, stylesheet, markers] of [
  ["desktop plaza styles", desktopPlazaCss, [".hub-sorts{display:inline-flex;flex:0 0 auto", ".hub-sort{flex:0 0 auto;white-space:nowrap", "@media(max-width:640px){.hub-toolbar{flex-wrap:wrap}"]],
  ["mobile plaza styles", mobilePlazaCss, [".mplaza__tab{flex:0 0 auto;white-space:nowrap"]],
]) {
  for (const marker of markers) {
    assert.ok(stylesheet.includes(marker), `${label} is missing ${marker}`);
  }
}

const desktopRecommendation = desktopPlaza.slice(desktopPlaza.indexOf("function it("), desktopPlaza.indexOf("function lt("));
const mobileRecommendation = mobilePlaza.slice(mobilePlaza.indexOf("function Ma("), mobilePlaza.indexOf("function Aa("));
for (const [label, recommendation, markers] of [
  ["desktop recommendation", desktopRecommendation, ["o.hot.length>0", "o.fresh.length>0", "我的上传"]],
  ["mobile recommendation", mobileRecommendation, ["i.hot.length>0", "i.fresh.length>0", "本周热门", "新上架"]],
]) {
  for (const marker of markers) {
    assert.ok(!recommendation.includes(marker), `${label} still contains ${marker}`);
  }
}

console.log("source and staged frontend artifacts/removals: ok");
console.log("desktop and mobile plaza tabs, sorting, filters, and recommendation states: ok");
