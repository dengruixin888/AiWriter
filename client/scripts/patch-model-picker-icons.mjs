import fs from "node:fs";
import { transformSync } from "esbuild";

const resolver = transformSync(fs.readFileSync(new URL("../src/provider-icons.ts", import.meta.url), "utf8"), {
  loader: "ts", format: "iife", globalName: "AiWriterProviderIcons", target: "es2020",
}).code;
const component = `
function AiWriterProviderGlyph({provider:B,info:P}){
  const sources=AiWriterProviderIcons.providerIconSources(B,P?.logo),[failed,setFailed]=b.useState([]),src=sources.find(value=>!failed.includes(value)),mark=String(B?.name||B?.label||P?.name||P?.mark||"?").charAt(0);
  return src?e.jsx("img",{src,alt:"",className:"modelpicker-v2__provider-image","aria-hidden":"true",onError:()=>setFailed(values=>values.includes(src)?values:[...values,src])}):e.jsx("span",{className:"modelpicker-v2__provider-mark","aria-hidden":"true",children:mark});
}
`;
const modelLabels = `
const MODEL_DISPLAY_NAMES={"gemini-3.8-flash-thinking":"Gemini 3.8 Flash (thinking)","gemini-3.1-pro":"Gemini 3.1 Pro","gpt-6.1-sol":"GPT 6.1 Sol"},displayModelName=B=>{const P=String(B||"").trim(),ke=MODEL_DISPLAY_NAMES[P.toLowerCase()];if(ke)return ke;const Fe=P.match(/^gemini-(\\d+(?:\\.\\d+)?)-(.+)$/i);if(Fe)return\`Gemini \${Fe[1]} \${Fe[2].split(/[-_]+/).filter(Boolean).map(Et=>Et.charAt(0).toUpperCase()+Et.slice(1)).join(" ")}\`;const Et=P.match(/^gpt-(\\d+(?:\\.\\d+)?)-(.+)$/i);return Et?\`GPT \${Et[1]} \${Et[2].split(/[-_]+/).filter(Boolean).map(Ht=>Ht.charAt(0).toUpperCase()+Ht.slice(1)).join(" ")}\`:P};
`;
const support = `/* aiwriter-provider-icons:start */\n${resolver}${modelLabels}${component}/* aiwriter-provider-icons:end */\n`;
const glyph = 'providerGlyph=B=>e.jsx(AiWriterProviderGlyph,{provider:B,info:providerInfo(B)},JSON.stringify(AiWriterProviderIcons.providerIconSources(B,providerInfo(B)?.logo)));';

// Patch only the icon seam, preserving all current recovered picker behavior.
for (const relative of ["../../assets/index-CQbDFu4o.js", "../web-dist/assets/index-CQbDFu4o.js"]) {
  const file = new URL(relative, import.meta.url);
  const original = fs.readFileSync(file, "utf8");
  let source = original.replace(/\/\* aiwriter-provider-icons:start \*\/[\s\S]*?\/\* aiwriter-provider-icons:end \*\/\r?\n?/, "");
  const start = source.indexOf("function S8(){");
  const end = source.indexOf("const l_=7", start);
  if (start < 0 || end < start) throw new Error(`Model picker markers missing: ${file.pathname}`);
  let picker = source.slice(start, end);
  const legacyChannelIcons = 'iconKey:ke.categoryIconKey||ke.providerId,iconUrl:ke.categoryIconUrl||""';
  const channelIcons = 'iconKey:AiWriterProviderIcons.resolveProviderIconKey(ke),iconUrl:ke.categoryIconUrl||ke.iconUrl||""';
  if (!picker.includes(legacyChannelIcons) && !picker.includes(channelIcons)) throw new Error("Channel icon mapping marker missing");
  picker = picker.replace(legacyChannelIcons, channelIcons);
  const legacyLabel = 'label:Et.displayName||Et.name||ke.modelLabels?.[Fe]||Fe';
  const displayLabel = 'label:Et.displayName||Et.name||ke.modelLabels?.[Fe]||AiWriterProviderIcons.displayModelName(Fe)';
  if (!picker.includes(displayLabel)) {
    if (!picker.includes(legacyLabel)) throw new Error("Model display label marker missing");
    picker = picker.replace(legacyLabel, displayLabel);
  }
  const legacyTrigger = '||Pe||';
  const displayTrigger = '||AiWriterProviderIcons.displayModelName(Pe)||';
  if (!picker.includes(displayTrigger)) {
    if (!picker.includes(legacyTrigger)) throw new Error("Selected model display label marker missing");
    picker = picker.replace(legacyTrigger, displayTrigger);
  }
  if (!picker.includes(glyph)) {
    const pattern = /providerGlyph=B=>\{[\s\S]*?\};(?=\r?\n  ce.current=E;)/;
    if (!pattern.test(picker)) throw new Error("Provider glyph marker missing");
    picker = picker.replace(pattern, glyph);
  }
  const next = source.slice(0, start) + support + picker + source.slice(end);
  new Function(resolver + component + picker);
  if (next !== original) fs.writeFileSync(file, next);
  console.log(`Provider icon mapping and image fallback ready: ${file.pathname}`);
}
