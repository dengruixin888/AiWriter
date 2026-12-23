import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const source = fs.readFileSync(new URL("../../frontend-bridge.js", import.meta.url), "utf8");
const agentRuntime = fs.readFileSync(new URL("../web-dist/assets/agent-runtime.js", import.meta.url), "utf8");
const stagedBridge = fs.readFileSync(new URL("../web-dist/frontend-bridge.js", import.meta.url), "utf8");
assert.equal(stagedBridge, source, "staged bridge should match the source bridge");

const values = new Map([
  ["aiwriter.client.settings", JSON.stringify({
    active_channel: "child-channel",
    default_model: "child-model",
    channels: JSON.stringify([{ id: "child-channel", builtin: false, baseUrl: "http://127.0.0.1:11434/v1", model: "child-model" }]),
  })],
  ["aiwriter.chatMode.child-book", "agent"],
]);
const localStorage = {
  getItem(key) { return values.has(key) ? values.get(key) : null; },
  setItem(key, value) { values.set(key, String(value)); },
  removeItem(key) { values.delete(key); },
};
let completions = 0;
const requests = [];
const fetch = async (url, options = {}) => {
  const address = String(url);
  requests.push({ address, options: { ...options, headers: { ...(options.headers || {}) } } });
  if (!address.endsWith("/chat/completions")) return { ok: true, status: 200, async text() { return "{}"; }, async json() { return {}; } };
  completions += 1;
  if (completions === 1) {
    return { ok: true, status: 200, async json() { return { model: "child-model", choices: [{ message: { content: "", tool_calls: [{ id: "spawn-1", function: { name: "spawn_agent_children", arguments: JSON.stringify({ children: [{ role: "researcher", orchestrationKey: "research-1", prompt: "列出三个相关线索" }, { role: "critic", orchestrationKey: "critic-1", prompt: "指出一个潜在矛盾" }] }) } }] } }] }; } };
  }
  if (completions === 2 || completions === 3) {
    return { ok: true, status: 200, async json() { return { model: "child-model", choices: [{ message: { content: `child-${completions}`, tool_calls: [] } }] }; } };
  }
  return { ok: true, status: 200, async json() { return { model: "child-model", choices: [{ message: { content: "parent-complete", tool_calls: [] } }] }; } };
};
const events = [];
let uuidCounter = 0;
const context = {
  console,
  URL,
  URLSearchParams,
  TextDecoder,
  TextEncoder,
  setTimeout,
  clearTimeout,
  fetch,
  localStorage,
  location: { search: "" },
  crypto: { randomUUID: () => `00000000-0000-4000-8000-${String(++uuidCounter).padStart(12, "0")}` },
  window: { addEventListener() {} },
};
context.globalThis = context;
vm.runInNewContext(agentRuntime, context, { filename: "agent-runtime.js" });
vm.runInNewContext(source, context, { filename: "frontend-bridge-agent-children.js" });
const invoke = context.__AIWRITER_BACKEND__.invoke;
await invoke("chat_stream", {
  bookId: "child-book",
  requestId: "00000000-0000-4000-8000-000000000001",
  mode: "agent",
  message: "请并行分析这段设定",
  onEvent: { onmessage(event) { events.push(event); } },
});
assert.equal(completions, 4, "parent plus two child workers plus a final parent turn should call the provider four times");
assert.ok(requests.some((request) => request.address.endsWith("/chat/completions") && String(JSON.parse(request.options.body).messages?.[1]?.content || "").includes("列出三个相关线索")), "first child prompt should reach the provider");
assert.ok(requests.some((request) => request.address.endsWith("/chat/completions") && String(JSON.parse(request.options.body).messages?.[1]?.content || "").includes("指出一个潜在矛盾")), "second child prompt should reach the provider");
const stored = JSON.parse(values.get("aiwriter.agent.children.00000000-0000-4000-8000-000000000001") || "[]");
assert.equal(stored.length, 2, "completed child outputs should be persisted by orchestration key");
assert.deepEqual(stored.map((child) => child.orchestrationKey), ["research-1", "critic-1"]);
assert.ok(stored.every((child) => child.status === "COMPLETED" && typeof child.content === "string" && child.content.length > 0));

// Re-running the same parent run must replay persisted outputs without new provider calls.
const replayBefore = completions;
const replayEvents = [];
await invoke("chat_stream", {
  bookId: "child-book",
  requestId: "00000000-0000-4000-8000-000000000001",
  mode: "agent",
  message: "请并行分析这段设定",
  onEvent: { onmessage(event) { replayEvents.push(event); } },
});
assert.equal(completions, replayBefore + 1, "replay should only cost the final parent turn");
assert.ok(replayEvents.every((event) => event.type !== "agent_child_failed"), "replay should not surface child failures");
assert.ok(replayEvents.some((event) => event.type === "done" && String(event.full || "").includes("parent-complete")));
console.log("agent child worker contract: ok");


