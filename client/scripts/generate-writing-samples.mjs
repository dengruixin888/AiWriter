import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { parseArgs } from "node:util";
import vm from "node:vm";
import { IDBFactory } from "fake-indexeddb";

const { values: { resume, jobs }, positionals } = parseArgs({
  options: { resume: { type: "boolean" }, jobs: { type: "string", default: "1" } }, allowPositionals: true
});
if (!/^[1-5]$/.test(jobs)) throw Error("--jobs 需要 1 到 5 之间的整数");
const [output] = positionals;
const model = process.env.AIWRITER_EVAL_MODEL?.trim();
const endpoint = process.env.AIWRITER_EVAL_BASE_URL?.trim();
if (!output || positionals.length !== 1 || !model || !endpoint) {
  throw Error("请设置 AIWRITER_EVAL_MODEL 和 AIWRITER_EVAL_BASE_URL，并指定新的输出 JSON 路径");
}
const base = new URL(endpoint);
if (!["127.0.0.1", "localhost", "[::1]"].includes(base.hostname) ||
    !["http:", "https:"].includes(base.protocol) || base.username || base.password || base.search || base.hash) {
  throw Error("本机评测仅支持本机模型服务地址");
}
const baseUrl = base.href.replace(/\/+$/, "");
const dataset = JSON.parse(readFileSync(new URL("../evals/writing-quality-dataset.json", import.meta.url), "utf8"));
const sources = ["assets/agent-runtime.js", "assets/preview-library.js", "frontend-bridge.js"].map(file => ({
  file, code: readFileSync(new URL(`../web-dist/${file}`, import.meta.url), "utf8")
}));

function storage() {
  const values = new Map();
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: key => values.delete(key)
  };
}

async function generate(test) {
  const controller = new AbortController();
  let idle;
  function resetTimer() {
    clearTimeout(idle);
    idle = setTimeout(() => controller.abort(Error("模型连续 5 分钟无输出")), 300000);
  }
  // Use a fresh library for each case so no conversation, key or user manuscript is shared.
  const context = vm.createContext({
    console, URL, URLSearchParams, TextEncoder, TextDecoder, Blob, Response, AbortController,
    crypto, setTimeout, clearTimeout, indexedDB: new IDBFactory(), location: { search: "" },
    addEventListener() {}, dispatchEvent() {}, localStorage: storage(), sessionStorage: storage(),
    fetch(url, init) {
      if (url !== `${baseUrl}/chat/completions`) throw Error("评测请求超出本机模型范围");
      resetTimer();
      const signal = init.signal ? AbortSignal.any([init.signal, controller.signal]) : controller.signal;
      return fetch(url, { ...init, redirect: "error", signal });
    }
  });
  context.window = context;
  for (const { file, code } of sources) vm.runInContext(code, context, { filename: file });
  const { invoke } = context.__AIWRITER_BACKEND__;
  const channel = { id: "eval", providerId: "custom", model, baseUrl, builtin: false };
  await invoke("set_settings", { entries: { channels: JSON.stringify([channel]), active_channel: channel.id } });
  if (process.env.AIWRITER_EVAL_API_KEY) {
    await invoke("set_channel_key", { id: channel.id, key: process.env.AIWRITER_EVAL_API_KEY });
  }
  const book = await invoke("create_book", { title: test.id });
  let answer = "", error;
  try {
    await invoke("chat_stream", {
      mode: "chat", bookId: book.id, message: test.prompt, maxOutputTokens: 900,
      onEvent: { onmessage(event) {
        if (event.type === "delta" && event.text) resetTimer();
        if (event.type === "error") error = new Error(event.message);
        if (event.type === "done") answer = event.full;
      } }
    });
  } finally {
    clearTimeout(idle);
  }
  if (error) throw error;
  if (!answer?.trim()) throw Error(`模型没有完成 ${test.id}`);
  return answer;
}

const responses = resume ? JSON.parse(readFileSync(output, "utf8")) : {};
if (!resume) writeFileSync(output, "{}\n", { flag: "wx" });
if (!responses || Array.isArray(responses) || typeof responses !== "object" ||
    Object.entries(responses).some(([id, text]) => !dataset.cases.some(test => test.id === id) ||
      typeof text !== "string" || !text.trim())) throw Error("续跑文件包含无效的题目或答案");
const queue = dataset.cases.filter(test => !Object.hasOwn(responses, test.id));
let failure;
async function collect() {
  while (queue.length && !failure) {
    const test = queue.shift();
    try {
      const answer = await generate(test);
      // Keep all checkpoint writes synchronous so two completed streams cannot
      // overwrite each other's answers, even when they finish out of order.
      responses[test.id] = answer;
      const ordered = Object.fromEntries(dataset.cases.filter(item => Object.hasOwn(responses, item.id))
        .map(item => [item.id, responses[item.id]]));
      const pending = `${output}.${randomUUID()}.tmp`;
      writeFileSync(pending, JSON.stringify(ordered, null, 2) + "\n", { flag: "wx" });
      renameSync(pending, output);
      console.log(`${model} ${test.id} 已保存 ${answer.length} 字符`);
    } catch (error) {
      failure ??= error;
    }
  }
}
await Promise.all(Array.from({ length: Math.min(Number(jobs), queue.length) }, collect));
if (failure) throw failure;
