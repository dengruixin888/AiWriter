import fs from "node:fs";
import { fileURLToPath } from "node:url";

const marker = "/* aiwriter-filetree-default-collapse-v1 */";
// Track expanded folders explicitly: folders loaded later also start collapsed.
// The hidden library root remains open so its top-level files stay accessible.
const replacements = [
  ['[K,O]=b.useState(()=>new Set(["正文","参考"]))', '[K,O]=b.useState(()=>new Set())'],
  ['B==="tree"&&!K.has(te.group)', 'B==="tree"&&(K.has(te.group)||u.some(V=>V.dir===te.group&&V.isLibraryRoot))'],
  ['if(K.has(parent)&&!parentGroup?.isLibraryRoot)return false', 'if(!K.has(parent)&&!parentGroup?.isLibraryRoot)return false'],
  ['at=K.has(V.dir)&&!V.isLibraryRoot', 'at=!K.has(V.dir)&&!V.isLibraryRoot'],
  // Creating a file still expands its folder to reveal the filename input.
  ['return at.delete(V),at}),G({mode:"newFile"', 'return at.add(V),at}),G({mode:"newFile"'],
  ['const Ps=V=>{', `${marker}b.useEffect(()=>{O(new Set())},[a]);const Ps=V=>{`],
];

for (const relative of ["../../assets/index-CQbDFu4o.js", "../web-dist/assets/index-CQbDFu4o.js"]) {
  const file = new URL(relative, import.meta.url);
  const original = fs.readFileSync(file, "utf8");
  const start = original.indexOf("function t5({headExtra");
  const end = original.indexOf("function e0(", start);
  if (start < 0 || end <= start) throw new Error(`File tree component missing: ${fileURLToPath(file)}`);
  let component = original.slice(start, end);
  if (!component.includes(marker)) {
    for (const [from, to] of replacements) {
      const at = component.indexOf(from);
      if (at < 0 || component.indexOf(from, at + from.length) >= 0) {
        throw new Error(`Expected one folder state anchor: ${from}`);
      }
      component = component.slice(0, at) + to + component.slice(at + from.length);
    }
  }
  for (const [, expected] of replacements) {
    if (!component.includes(expected)) throw new Error(`Folder state verification failed: ${expected}`);
  }
  new Function(component);
  const source = original.slice(0, start) + component + original.slice(end);
  if (source !== original) fs.writeFileSync(file, source);
  console.log(`File tree folders default to collapsed: ${fileURLToPath(file)}`);
}
