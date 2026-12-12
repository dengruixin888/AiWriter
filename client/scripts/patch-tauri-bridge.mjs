import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const assetsDir = path.resolve(scriptDir, "../web-dist/assets");
const mainAsset = fs.readdirSync(assetsDir).find((name) => {
  return name.startsWith("index-") && name.endsWith(".js") && fs.statSync(path.join(assetsDir, name)).size > 500_000;
});
if (!mainAsset) throw new Error("AiWriter main bundle not found in web-dist/assets");

const assetPath = path.join(assetsDir, mainAsset);
const source = fs.readFileSync(assetPath, "utf8");
const direct = "async function fe(t,s={},a){return window.__TAURI_INTERNALS__.invoke(t,s,a)}";
const bridged = "async function fe(t,s={},a){return window.__AIWRITER_BACKEND__ ? window.__AIWRITER_BACKEND__.invoke(t,s,a) : window.__TAURI_INTERNALS__.invoke(t,s,a)}";
if (source.includes(bridged)) {
  console.log(`Tauri bridge already present in ${mainAsset}`);
} else {
  const index = source.indexOf(direct);
  if (index < 0 || source.indexOf(direct, index + direct.length) >= 0) {
    throw new Error(`Expected one Tauri invoke helper in ${mainAsset}`);
  }
  fs.writeFileSync(assetPath, source.replace(direct, bridged), "utf8");
  console.log(`Patched Tauri bridge in ${mainAsset}`);
}
