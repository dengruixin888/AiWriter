import fs from "node:fs";
import { fileURLToPath } from "node:url";

const support = `/* aiwriter-filetree-sort:start */
const aiwriterFileNameCollator=new Intl.Collator("zh-CN",{numeric:true,sensitivity:"base"});
/* aiwriter-filetree-sort:end */
`;
const helper = 'function J3(t,s,natural=false){const a=[...t];if(natural)a.sort((left,right)=>aiwriterFileNameCollator.compare(left.name,right.name));return s==="desc"?a.reverse():a}';
const legacyCall = "J3(V.files,qe)";
const naturalCall = "J3(V.files,qe,hasLibraryRoot||!V.system)";

for (const relative of ["../../assets/index-CQbDFu4o.js", "../web-dist/assets/index-CQbDFu4o.js"]) {
  const file = new URL(relative, import.meta.url);
  const original = fs.readFileSync(file, "utf8");
  let source = original.replace(/\/\* aiwriter-filetree-sort:start \*\/[\s\S]*?\/\* aiwriter-filetree-sort:end \*\/\r?\n?/, "");
  const start = source.indexOf("function J3(");
  const end = source.indexOf("function JN(", start);
  if (start < 0 || end <= start || source.indexOf("function J3(", start + 1) >= 0) {
    throw new Error(`Expected one file tree sort helper: ${fileURLToPath(file)}`);
  }
  const previousHelper = source.slice(start, end);
  if (previousHelper !== 'function J3(t,s){const a=[...t];return s==="desc"?a.reverse():a}' && previousHelper !== helper) {
    throw new Error(`Unexpected file tree sort implementation: ${fileURLToPath(file)}`);
  }
  source = source.slice(0, start) + support + helper + source.slice(end);
  if (!source.includes(legacyCall) && !source.includes(naturalCall)) {
    throw new Error(`File tree rendering call was not found: ${fileURLToPath(file)}`);
  }
  source = source.replace(legacyCall, naturalCall);
  if (source.indexOf(naturalCall) !== source.lastIndexOf(naturalCall)) {
    throw new Error(`Expected one file tree rendering call: ${fileURLToPath(file)}`);
  }
  new Function(support + helper);
  if (source !== original) fs.writeFileSync(file, source);
  console.log(`File tree natural numeric sorting ready: ${fileURLToPath(file)}`);
}
