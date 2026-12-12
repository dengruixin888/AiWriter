import assert from "node:assert/strict";
import {
  boundedConversationHistory,
  extractiveConversationSummary,
  summarizeConversation,
} from "../src/conversation-memory.ts";

function memoryStorage() {
  const values = new Map();
  return {
    values,
    getItem(key) { return values.get(key) ?? null; },
    setItem(key, value) { values.set(key, value); },
  };
}

const storage = memoryStorage();
const messages = Array.from({ length: 6 }, (_, index) => ({
  id: `m${index}`,
  role: index % 2 ? "assistant" : "user",
  content: `消息${index}`,
}));
let summarizeCalls = 0;
const modelSummary = async (source) => {
  summarizeCalls++;
  assert.match(source, /消息0/);
  assert.doesNotMatch(source, /消息5/);
  return "模型摘要";
};
const options = { maxMessagesBeforeSummary: 4, maxCharactersBeforeSummary: 1000, recentMessages: 2, now: 1234 };

assert.equal(await summarizeConversation(messages.slice(0, 4), "threshold", storage, modelSummary, options), "");
assert.equal(summarizeCalls, 0, "summary should not run below both thresholds");

assert.equal(await summarizeConversation(messages, "session", storage, modelSummary, options), "模型摘要");
assert.equal(summarizeCalls, 1);
const cached = JSON.parse(storage.getItem("session"));
assert.equal(cached.updatedAt, 1234);
assert.equal(await summarizeConversation(messages, "session", storage, modelSummary, options), "模型摘要");
assert.equal(summarizeCalls, 1, "matching fingerprint should use the cached summary");

const changedMessages = messages.map((message) => ({ ...message }));
changedMessages[0].content = "已修改的消息0";
assert.equal(await summarizeConversation(changedMessages, "session", storage, modelSummary, options), "模型摘要");
assert.equal(summarizeCalls, 2, "changed conversation should invalidate the cached summary");

const fallbackStorage = memoryStorage();
const fallback = await summarizeConversation(messages, "offline", fallbackStorage, async () => {
  throw new Error("provider offline");
}, options);
assert.equal(fallback, extractiveConversationSummary(messages.slice(0, 4)));
assert.match(fallback, /用户：消息0/);
assert.equal(JSON.parse(fallbackStorage.getItem("offline")).content, fallback);

const longMessages = Array.from({ length: 90 }, (_, index) => ({
  role: index % 3 === 0 ? "tool" : index % 2 ? "assistant" : "user",
  content: `条目${index}`,
}));
const bounded = boundedConversationHistory(longMessages, "稳定摘要", 10, 50);
assert.equal(bounded[0].role, "user");
assert.match(bounded[0].content, /稳定摘要/);
assert.ok(bounded.length <= 11, "summary plus history must remain bounded by the requested window");
assert.ok(bounded.slice(1).every((item) => item.role === "user" || item.role === "assistant"));
assert.ok(bounded.some((item) => item.content.includes("条目89")), "latest eligible message should remain in context");

console.log("conversation memory contracts: ok");
