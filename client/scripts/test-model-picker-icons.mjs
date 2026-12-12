import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { transformSync } from "esbuild";

for (const relative of ["../../assets/index-CQbDFu4o.js", "../web-dist/assets/index-CQbDFu4o.js"]) {
  const source = fs.readFileSync(new URL(relative, import.meta.url), "utf8");
  const context = { Map, d: null, At: () => false, Ur: (channel) => channel.models, catalogById: new Map() };
  const support = source.match(/\/\* aiwriter-provider-icons:start \*\/([\s\S]*?)\/\* aiwriter-provider-icons:end \*\//);
  if (support) vm.runInNewContext(support[1], context);
  const start = source.indexOf("buildCategoryRails=B=>{");
  const end = source.indexOf(";const availableChannels=", start);
  assert.ok(start >= 0 && end > start, "category builder should exist");
  const buildRails = vm.runInNewContext(`(${source.slice(start + "buildCategoryRails=".length, end)})`, context);
  // Newly added channels have providerId=custom before bridge normalization is reloaded.
  const channel = { id: "new-gemini", providerId: "custom", label: "Gemini", model: "gemini-3.8-flash", models: ["gemini-3.8-flash"] };
  const [rail] = buildRails([channel]);
  assert.equal(rail.iconKey, "gemini", `${relative}: custom Gemini channels must use the packaged Gemini SVG`);
  assert.equal(buildRails([{ ...channel, label: "Proxy", model: "gpt-6", iconKey: "gemini" }])[0].iconKey, "gemini");
  assert.equal(buildRails([{ ...channel, categoryIconKey: "claude" }])[0].iconKey, "claude");
  assert.equal(buildRails([{ ...channel, iconUrl: "/logos/custom-brand.svg" }])[0].iconUrl, "/logos/custom-brand.svg");

  const icons = context.AiWriterProviderIcons;
  assert.ok(icons, "runtime should share the source icon resolver");
  assert.equal(icons.displayModelName("gemini-3.8-flash-thinking"), "Gemini 3.8 Flash (thinking)");
  assert.equal(icons.displayModelName("gemini-3.1-pro"), "Gemini 3.1 Pro");
  assert.equal(icons.displayModelName("gpt-6.1-sol"), "GPT 6.1 Sol");
  assert.equal(icons.displayModelName("gemini-4.2-flash"), "Gemini 4.2 Flash");
  assert.equal(icons.displayModelName("internal-model"), "internal-model");
  const adapterContext = { module: { exports: {} }, require: (name) => name === "./provider-icons" ? icons : {} };
  const adapterSource = fs.readFileSync(new URL("../src/model-picker-adapter.tsx", import.meta.url), "utf8");
  vm.runInNewContext(transformSync(adapterSource, { loader: "tsx", format: "cjs" }).code, adapterContext);
  assert.equal(adapterContext.module.exports.toModelPickerProviders([channel])[0].iconKey, "gemini", "canonical adapter must match recovered runtime");
  assert.equal(icons.resolveProviderIconKey({ providerId: "custom", label: "Unnamed" }), "");
  assert.equal(icons.resolveProviderIconKey({ iconKey: "google" }), "gemini");
  assert.equal(icons.resolveProviderIconKey({ id: "google" }), "gemini");
  assert.equal(icons.resolveProviderIconKey({ id: "ch_custom_o1", categoryKey: "channel:ch_custom_o1", providerId: "custom", label: "Unnamed" }), "");
  assert.equal(icons.resolveProviderIconKey({ providerId: "custom", model: "gpt-6" }), "openai");
  assert.deepEqual(Array.from(icons.providerIconSources({ iconKey: "gemini", iconUrl: "/missing.svg" })), ["/missing.svg", "/logos/gemini.svg"]);
  assert.deepEqual(Array.from(icons.providerIconSources({ providerId: "custom", label: "Unnamed" })), []);

  let failures = [];
  context.b = { useState: () => [failures, (update) => { failures = update(failures); }] };
  context.e = { jsx: (type, props) => ({ type, props }) };
  const props = { provider: { name: "Gemini", iconKey: "gemini", iconUrl: "/missing.svg" } };
  let image = context.AiWriterProviderGlyph(props);
  assert.equal(image.props.src, "/missing.svg");
  image.props.onError();
  image = context.AiWriterProviderGlyph(props);
  assert.equal(image.props.src, "/logos/gemini.svg");
  image.props.onError();
  const mark = context.AiWriterProviderGlyph(props);
  assert.equal(mark.type, "span");
  assert.equal(mark.props.children, "G");
  assert.equal(failures.length, 2, "each source is attempted once, without an error loop");
  assert.ok(fs.existsSync(new URL("../../logos/gemini.svg", import.meta.url)));
  console.log(`Model picker icon regression passed: ${relative}`);
}
