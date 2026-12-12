import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const source = fs.readFileSync(new URL("../../frontend-bridge.js", import.meta.url), "utf8");
const values = new Map([
  ["aiwriter.accessToken", "desktop-token"],
  ["aiwriter.userId", "desktop-user"],
  ["aiwriter.client.settings", JSON.stringify({
    active_channel: "builtin",
    channels: JSON.stringify([{ id: "builtin", builtin: true, model: "test-model" }]),
  })],
]);
const requests = [];

const context = {
  URLSearchParams,
  TextDecoder,
  setTimeout,
  clearTimeout,
  URL,
  crypto: { randomUUID: () => "desktop-device" },
  location: { search: "?backend=1" },
  localStorage: {
    getItem(key) { return values.get(key) ?? null; },
    setItem(key, value) { values.set(key, String(value)); },
    removeItem(key) { values.delete(key); },
  },
  window: { addEventListener() {} },
  __TAURI_INTERNALS__: {
    async invoke() { return null; },
  },
  fetch: async (url, options = {}) => {
    requests.push({ url: String(url), options });
    return {
      ok: true,
      status: 200,
      async text() {
        return JSON.stringify({ content: "OK", toolCalls: [] });
      },
    };
  },
};
context.globalThis = context;
vm.runInNewContext(source, context, { filename: "frontend-bridge.js" });

await context.__AIWRITER_BACKEND__.invoke("chat_stream", {
  bookId: "local-desktop-book-id",
  message: "hello",
  onEvent: { onmessage() {} },
});

const completion = requests.find((request) => request.url.endsWith("/api/v1/llm/proxy/complete"));
assert.ok(completion, "desktop chat should call the built-in model proxy");
assert.equal(completion.options.headers.Authorization, "Bearer desktop-token");
assert.equal(Object.hasOwn(JSON.parse(completion.options.body), "projectId"), false,
  "desktop-local book IDs must not be sent as built-in model project IDs");
