import { build } from "esbuild";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const output = path.resolve(root, "..", "assets", "floating-dock.js");
await build({
  entryPoints: [path.join(root, "src", "floating-dock-entry.tsx")],
  outfile: output,
  bundle: true,
  format: "iife",
  platform: "browser",
  target: ["es2020"],
  minify: true,
  sourcemap: false,
  loader: { ".tsx": "tsx", ".ts": "ts" },
  logLevel: "info",
});
fs.copyFileSync(output, path.join(root, "web-dist", "assets", "floating-dock.js"));
const stylesheet = output.replace(/\.js$/, ".css");
fs.copyFileSync(stylesheet, path.join(root, "web-dist", "assets", "floating-dock.css"));
fs.copyFileSync(path.resolve(root, "..", "assets", "icon-skill.svg"), path.join(root, "web-dist", "assets", "icon-skill.svg"));
fs.copyFileSync(path.resolve(root, "..", "assets", "icon-home.svg"), path.join(root, "web-dist", "assets", "icon-home.svg"));
fs.copyFileSync(path.resolve(root, "..", "index.html"), path.join(root, "web-dist", "index.html"));
console.log(`built ${output}`);

