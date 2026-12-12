import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const bundles = ["../../assets/index-CQbDFu4o.js", "../web-dist/assets/index-CQbDFu4o.js"];
for (const relative of bundles) {
  const source = fs.readFileSync(new URL(relative, import.meta.url), "utf8");
  const start = source.indexOf("function J3(");
  const end = source.indexOf("function JN(", start);
  assert.ok(start >= 0 && end > start, "File tree sort helper must exist");
  const support = source.match(/\/\* aiwriter-filetree-sort:start \*\/([\s\S]*?)\/\* aiwriter-filetree-sort:end \*\//)?.[1] ?? "";
  const sort = vm.runInNewContext(`${support}\n${source.slice(start, end)}\nJ3`);
  const files = [
    "第100章 你想在外面做吗.txt", "第101章 师尊.txt", "第109章 多服侍一会儿.txt",
    "第10章 我喂你？.txt", "第110章 化灵毒丹.txt", "第11章.txt", "第1章.txt", "第2章.txt",
  ].map(name => ({ name }));
  const original = files.map(file => file.name);
  const ordered = [files[6], files[7], files[3], files[5], files[0], files[1], files[2], files[4]];
  assert.deepEqual(Array.from(sort(files, "asc", true)), ordered, "Local chapters must sort numerically");
  assert.deepEqual(Array.from(sort(files, "desc", true)), [...ordered].reverse());
  assert.deepEqual(files.map(file => file.name), original, "Sorting must retain source order and objects");

  const chapters = Array.from({ length: 151 }, (_, i) => ({ name: `第${i + 1}章 标题.txt` }));
  const lexical = [...chapters].sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
  assert.deepEqual(Array.from(sort(lexical, "asc", true)), chapters);
  assert.deepEqual(Array.from(sort(lexical, "desc", true)), [...chapters].reverse());

  const numbered = ["第10卷 第2章.md", "第2卷 第10章.md", "第2卷 第2章.md", "第2卷 第01章.md"].map(name => ({ name }));
  assert.deepEqual(Array.from(sort(numbered, "asc", true)), [numbered[3], numbered[2], numbered[1], numbered[0]]);
  const notes = ["设定10.md", "设定2.md", "设定1.md"].map(name => ({ name }));
  assert.deepEqual(Array.from(sort(notes, "asc", true)), [notes[2], notes[1], notes[0]]);
  const system = ["世界观.md", "人物库.md", "剧情大纲.md", "章节摘要.md"].map(name => ({ name }));
  assert.deepEqual(Array.from(sort(system, "asc", false)), system, "System material order must be preserved");
  assert.deepEqual(Array.from(sort(system, "desc", false)), [...system].reverse());
  assert.equal(sort([], "asc", true).length, 0);
  assert.ok(source.includes("J3(V.files,qe,hasLibraryRoot||!V.system)"), "Local/custom groups must use natural sorting");
  console.log(`File tree numeric sorting and integration: ${relative}: ok`);
}
