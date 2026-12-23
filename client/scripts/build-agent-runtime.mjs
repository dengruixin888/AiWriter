import { build } from "esbuild";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const output = path.resolve(root, "..", "assets", "agent-runtime.js");
await build({
  entryPoints: [path.join(root, "src", "agent-runtime.ts")],
  outfile: output,
  bundle: true,
  format: "iife",
  globalName: "AiWriterAgentRuntime",
  platform: "browser",
  target: ["es2020"],
  minify: true,
  sourcemap: false,
  logLevel: "info",
});
fs.copyFileSync(output, path.join(root, "web-dist", "assets", "agent-runtime.js"));
await build({
  entryPoints: [path.join(root, "src", "preview-library.ts")],
  outfile: path.join(root, "web-dist", "assets", "preview-library.js"),
  bundle: true, format: "iife", globalName: "AiWriterLocalEdition", target: "es2020", minify: true
});
