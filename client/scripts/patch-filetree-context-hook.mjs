import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptsDir = path.dirname(fileURLToPath(import.meta.url));
const assetDirs = [
  path.resolve(scriptsDir, "../../assets"),
  path.resolve(scriptsDir, "../web-dist/assets"),
];
const hookBody = 'useEffect(()=>{if(!fileContext)return;const dismiss=event=>{if(event.key==="Escape"){event.preventDefault(),closeFileContext();return}if(event.type==="pointerdown"&&!fileContextRef.current?.contains(event.target))closeFileContext()},frame=requestAnimationFrame(()=>fileContextRef.current?.querySelector("[role=menuitem]")?.focus());return document.addEventListener("pointerdown",dismiss),window.addEventListener("keydown",dismiss),()=>{cancelAnimationFrame(frame),document.removeEventListener("pointerdown",dismiss),window.removeEventListener("keydown",dismiss)}},[fileContext]);';
const brokenHook = `u.${hookBody}`;
const fixedHook = `b.${hookBody}`;
const earlyReturns = ['if(i||r)return', 'if(B==="trash")return'];

for (const assetDir of assetDirs) {
  const bundleName = fs.readdirSync(assetDir).find((name) => {
    return name.startsWith("index-") && name.endsWith(".js") && fs.statSync(path.join(assetDir, name)).size > 500_000;
  });
  if (!bundleName) throw new Error(`AiWriter main bundle not found in ${assetDir}`);

  const bundlePath = path.join(assetDir, bundleName);
  const source = fs.readFileSync(bundlePath, "utf8");
  const componentStart = source.indexOf("function t5({headExtra");
  const componentEnd = source.indexOf("function e0(", componentStart);
  if (componentStart < 0 || componentEnd < 0) {
    throw new Error(`File tree component not found in ${bundlePath}`);
  }

  let component = source.slice(componentStart, componentEnd);
  if (component.includes(brokenHook)) component = component.replace(brokenHook, fixedHook);
  if (!component.includes(fixedHook)) {
    throw new Error(`File tree context-menu hook marker not found in ${bundlePath}`);
  }

  if (component.indexOf(fixedHook) !== component.lastIndexOf(fixedHook)) {
    throw new Error(`Duplicate file tree context-menu hook in ${bundlePath}`);
  }
  const withoutHook = component.replace(fixedHook, "");
  const firstEarlyReturn = withoutHook.indexOf(earlyReturns[0]);
  if (firstEarlyReturn < 0 || !withoutHook.includes(earlyReturns[1])) {
    throw new Error(`File tree early-return anchors not found in ${bundlePath}`);
  }
  component = withoutHook.slice(0, firstEarlyReturn) + fixedHook + withoutHook.slice(firstEarlyReturn);

  const hasStableHookOrder = earlyReturns.every((anchor) => component.indexOf(fixedHook) < component.indexOf(anchor));
  if (!hasStableHookOrder || component.includes(brokenHook)) {
    throw new Error(`File tree context-menu hook verification failed in ${bundlePath}`);
  }

  const patched = source.slice(0, componentStart) + component + source.slice(componentEnd);
  if (patched !== source) {
    fs.writeFileSync(bundlePath, patched, "utf8");
    console.log(`Moved file tree context-menu hook before loading/trash returns in ${bundlePath}`);
  } else {
    console.log(`File tree context-menu hook order already stable in ${bundlePath}`);
  }
}
