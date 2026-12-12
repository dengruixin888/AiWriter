import { build } from "esbuild";
import { mkdir, copyFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const assets = path.resolve(root, "../assets");
await build({ entryPoints: [path.join(root, "src/editor-workspace.ts"), path.join(root, "src/editor-workspace-view.ts")], outdir: assets, bundle: true, splitting: true, chunkNames: "editor-workspace-shared", format: "esm", platform: "browser", target: "es2020", minify: true, logLevel: "info" });
await copyFile(path.join(root, "src/editor-workspace.css"), path.join(assets, "editor-workspace.css"));
await mkdir(path.join(root, "web-dist/assets"), { recursive: true });
// Shared chunks are copied along with all root assets during staging.
const { readdir } = await import("node:fs/promises");
for (const filename of await readdir(assets)) {
  if (/^(editor-workspace.*\.(js|css)|chunk-.*\.js)$/.test(filename)) await copyFile(path.join(assets, filename), path.join(root, "web-dist/assets", filename));
}
