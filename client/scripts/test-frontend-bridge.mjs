import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { webcrypto } from "node:crypto";
import { TextDecoder, TextEncoder } from "node:util";

const source = fs.readFileSync(new URL("../../frontend-bridge.js", import.meta.url), "utf8");
const stagedBridge = fs.readFileSync(new URL("../web-dist/frontend-bridge.js", import.meta.url), "utf8");
const sourceHtml = fs.readFileSync(new URL("../../index.html", import.meta.url), "utf8");
const stagedHtml = fs.readFileSync(new URL("../web-dist/index.html", import.meta.url), "utf8");
const agentRuntime = fs.readFileSync(new URL("../web-dist/assets/agent-runtime.js", import.meta.url), "utf8");
assert.equal(stagedBridge, source, "staged user bridge should match the project source");
assert.equal(stagedHtml, sourceHtml, "staged user entry point should match the project source");
const webDistAssets = new URL("../web-dist/assets/", import.meta.url);
const runtimeSandbox = { crypto: webcrypto, TextEncoder, TextDecoder, btoa, atob };
runtimeSandbox.globalThis = runtimeSandbox;
vm.runInNewContext(agentRuntime, runtimeSandbox, { filename: "agent-runtime.js" });
const agentRuntimeApi = runtimeSandbox.AiWriterAgentRuntime;
function runBridge(code, context, filename) {
  const session = new Map();
  context.sessionStorage = {
    getItem: key => session.get(key) ?? null,
    setItem: (key, value) => session.set(key, value),
    removeItem: key => session.delete(key),
  };
  const host = context.__TAURI_INTERNALS__;
  if (host && typeof host.invoke === "function") {
    const vault = new Map();
    const invoke = host.invoke.bind(host);
    host.invoke = async (command, args = {}) => {
      if (command === "local_secret_get") return vault.get(args.key) ?? null;
      if (command === "local_secret_set") { vault.set(args.key, args.value); return; }
      if (command === "local_secret_delete") { vault.delete(args.key); return; }
      return invoke(command, args);
    };
  }
  context.globalThis = context;
  context.AiWriterAgentRuntime = agentRuntimeApi;
  vm.runInNewContext(code, context, { filename });
}
const mainAssetName = fs.readdirSync(webDistAssets).find((name) => {
  return name.startsWith("index-") && name.endsWith(".js") && fs.statSync(new URL(name, webDistAssets)).size > 500_000;
});
assert.ok(mainAssetName, "staged AiWriter main asset should exist");
const mainBundle = fs.readFileSync(new URL(mainAssetName, webDistAssets), "utf8");
const routedInvokeHelper = "async function fe(t,s={},a){return window.__AIWRITER_BACKEND__ ? window.__AIWRITER_BACKEND__.invoke(t,s,a) : window.__TAURI_INTERNALS__.invoke(t,s,a)}";
assert.ok(mainBundle.includes(routedInvokeHelper), "staged Tauri helper should route through the AiWriter bridge");
assert.ok(!mainBundle.includes("async function fe(t,s={},a){return window.__TAURI_INTERNALS__.invoke(t,s,a)}"), "staged Tauri helper should not bypass the AiWriter bridge");
const taskAgentBundle = fs.readFileSync(new URL("bookTaskAgent-DT5sMwSG.js", webDistAssets), "utf8");
assert.ok(taskAgentBundle.includes('if(!r.supported){if(r.route==="workflow")return!1;'), "unsupported book tasks should fall back to the standard chat flow");
const values = new Map([["aiwriter.client.settings", "{bad json"], ["aiwriter.accessToken", "test-token"]]);
let catalogUnavailable = false;
let usageUnauthorized = false;
let ordersUnauthorized = false;
let refreshScenario = false;
let plazaSkillEnabled = false;
let usage401Remaining = 0;
let refreshCalls = 0;
let billingFixtures = false;
const requests = [];
const plazaSkillId = "123e4567-e89b-42d3-a456-426614174000";
const localStorage = {
  getItem(key) { return values.has(key) ? values.get(key) : null; },
  setItem(key, value) { values.set(key, String(value)); },
  removeItem(key) { values.delete(key); }
};

const context = {
  console,
  URLSearchParams,
  TextDecoder,
  setTimeout,
  clearTimeout,
  URL,
  localStorage,
  location: { search: "?backend=1" },
  crypto: { randomUUID: () => "test-device" },
  window: { addEventListener() {} },
  fetch: async (url, options = {}) => {
    requests.push({ url: String(url), options: { ...options, headers: { ...(options.headers || {}) } } });
    if (String(url).endsWith("/chat/completions")) return {
      ok: true,
      status: 200,
      async json() { return { choices: [{ message: { content: "OK", tool_calls: [] } }] }; }
    };
    if (String(url).endsWith(`/api/v1/skills/${plazaSkillId}/enabled`) && options.method === "PATCH") plazaSkillEnabled = true;
    if (String(url).endsWith("/api/v1/auth/refresh")) {
      refreshCalls += 1;
      return { ok: true, status: 200, async json() { return { accessToken: "fresh-token", refreshToken: "fresh-refresh" }; } };
    }
    const usageRefreshUnauthorized = refreshScenario && String(url).endsWith("/usage") && usage401Remaining-- > 0;
    return ({
    ok: !((catalogUnavailable && String(url).endsWith("/models/catalog")) ||
      ((usageUnauthorized || usageRefreshUnauthorized) && String(url).endsWith("/usage")) ||
      (ordersUnauthorized && String(url).endsWith("/billing/orders"))),
    status: (catalogUnavailable && String(url).endsWith("/models/catalog")) ? 503 :
      (((usageUnauthorized || usageRefreshUnauthorized) && String(url).endsWith("/usage")) ||
      (ordersUnauthorized && String(url).endsWith("/billing/orders")) ? 401 : 200),
    async text() {
      if (String(url).endsWith("/api/v1/projects/remote-book/tasks") && options.method === "POST") return JSON.stringify({ id: "task-remote-1", status: "QUEUED" });
      if (String(url).endsWith("/api/v1/projects/remote-book/tasks?limit=10")) return JSON.stringify([]);
      if (String(url).endsWith("/api/v1/tasks/123e4567-e89b-42d3-a456-426614174000/cancel")) return "";
      if (String(url).endsWith("/models/catalog")) return JSON.stringify({ enabled: true, catalogVersion: "test-v1", models: [{ id: "admin-model", modelKey: "admin-model", name: "Admin Model", displayName: "Admin display", categoryKey: "gemini", categoryName: "Gemini", iconKey: "gemini", iconUrl: "/logos/custom-gemini.svg", multiplier: 2, enabled: true }], categories: [{ categoryKey: "gemini", displayName: "Gemini", iconKey: "gemini", iconUrl: "/logos/custom-gemini.svg", sortOrder: 40 }], premium: [] });
      if (String(url).endsWith("/usage")) return billingFixtures
        ? JSON.stringify({ periodStart: "2026-10-01T00:00:00+08:00", periodEnd: "2026-11-01T00:00:00+08:00", usedPoints: 8, monthlyQuotaPoints: 50, remainingMonthlyPoints: 42, topupBalancePoints: 100, totalRemainingPoints: 142, inputTokens: 1500, outputTokens: 1000, usedTokens: 2500, packs: [{ label: "starter", remaining: 100, totalCount: 100, expiresAt: 1790000000000 }] })
        : JSON.stringify({ usedTokens: 0 });
      if (billingFixtures && String(url).endsWith("/api/v1/billing/plans")) return JSON.stringify([{ id: "pro-id", planKey: "pro", name: "创作者版", priceMinor: 7900, currency: "CNY", monthlyQuotaPoints: 1200 }]);
      if (String(url).endsWith("/billing/orders")) return JSON.stringify([]);
      if (String(url).endsWith("/api/v1/skill-plaza/home")) return JSON.stringify({ featured: [], hot: [], fresh: [] });
      if (String(url).endsWith("/api/v1/prompts/scene_review")) return JSON.stringify({ promptKey: "scene_review", title: "场景复盘", version: 2, content: "逐场检查目标、阻力和转折。" });
      if (String(url).endsWith("/api/v1/prompts")) return JSON.stringify([{ promptKey: "scene_review", title: "场景复盘", description: "检查场景目标与冲突。" }]);
      if (String(url).includes("/api/v1/skill-plaza?")) return JSON.stringify({ total: 1, items: [{ id: plazaSkillId, name: "章末钩子设计" }] });
      if (String(url).endsWith(`/api/v1/skill-plaza/${plazaSkillId}`)) return JSON.stringify({ id: plazaSkillId, name: "章末钩子设计", version: 3, promptTemplate: "规范的章末 Skill 指令", contentSha256: "skill-digest" });
      if (String(url).endsWith(`/api/v1/skill-plaza/${plazaSkillId}/install-intent`)) return JSON.stringify({ token: "install-token", expiresAt: Date.now() + 300000, skillId: plazaSkillId, skillVersion: 3, contentSha256: "skill-digest", bundleSha256: "", periodKey: "" });
      if (String(url).endsWith("/api/v1/skills")) return JSON.stringify([{ id: plazaSkillId, skillName: "skill_hook", name: "章末钩子设计", promptTemplate: "规范的章末 Skill 指令", enabled: plazaSkillEnabled }]);
      if (String(url).endsWith("/api/v1/skills/skill_hook")) return JSON.stringify({ skillName: "skill_hook", title: "章末钩子设计", version: 3, promptTemplate: "规范的章末 Skill 指令" });
      if (String(url).endsWith(`/api/v1/skills/plaza/${plazaSkillId}/install`)) return JSON.stringify({ id: plazaSkillId, installed: true, enabled: false });
      if (String(url).endsWith(`/api/v1/skills/${plazaSkillId}/enabled`)) return JSON.stringify({ id: plazaSkillId, enabled: true });
      if (String(url).endsWith("/api/v1/llm/proxy/complete")) return JSON.stringify({ content: "OK", toolCalls: [] });
      if (billingFixtures && String(url).endsWith("/api/v1/usage/ledger")) return JSON.stringify({ items: [{ requestId: "request-1", chargedPoints: 4, model: "test-model" }] });
      if (billingFixtures && String(url).endsWith("/api/v1/billing/plans")) return JSON.stringify([{ planKey: "pro", monthlyQuotaPoints: 1200 }]);
      if (billingFixtures && String(url).endsWith("/api/v1/billing/topup-products")) return JSON.stringify([{ productKey: "starter", points: 100, priceMinor: 1200, validityDays: 365 }]);
      if (billingFixtures && String(url).endsWith("/api/v1/billing/topup-orders") && options.method === "POST") return JSON.stringify({ id: "topup-1", status: "PENDING", points: 100 });
      if (billingFixtures && String(url).endsWith("/api/v1/billing/topup-orders")) return JSON.stringify([{ id: "topup-1", status: "PENDING", points: 100 }]);
      return "{}";
    }
  });
  }
};
runBridge(source, context, "frontend-bridge.js");

const invoke = context.__AIWRITER_BACKEND__.invoke;
const recoveryKey = await invoke("agent_resume_key_export");
assert.match(recoveryKey, /^[A-Za-z0-9_-]{43}$/, "recovery key should be a 256-bit base64url value");
assert.equal(values.has("aiwriter.secret.agent.resume.recoveryKey"), false);
assert.equal(context.sessionStorage.getItem("aiwriter.secret.agent.resume.recoveryKey"), recoveryKey);
assert.equal(await invoke("agent_resume_key_import", { key: recoveryKey }), true, "a valid recovery key should import");
await assert.rejects(() => invoke("agent_resume_key_import", { key: "not-a-key" }), /INVALID_AGENT_RECOVERY_KEY/);
assert.deepEqual(JSON.parse(JSON.stringify(await invoke("begin_book_task"))), { supported: false, route: "workflow" });
assert.deepEqual(JSON.parse(JSON.stringify(await invoke("begin_prose_length_task"))), { supported: false, route: "workflow" });

const remoteRecoveryKey = agentRuntimeApi.createAgentRecoveryKey();
const remoteState = {
  version: 1,
  runId: "run-remote",
  messages: [{ role: "user", content: "private remote prompt" }, { role: "assistant", content: "partial answer" }],
  full: "partial answer",
  nextRound: 2,
  tokensUsed: 120,
  tokenBudget: 80000,
  trace: [],
  pendingTool: null
};
const remoteCiphertext = await agentRuntimeApi.encryptAgentResumeSnapshot(remoteState, remoteRecoveryKey, "remote-book", "run-remote");
const remoteValues = new Map([
  ["aiwriter.accessToken", "remote-token"],
  ["aiwriter.remoteProjectIds", JSON.stringify(["remote-book"])],
  ["aiwriter.secret.agent.resume.recoveryKey", remoteRecoveryKey]
]);
const remoteRequests = [];
const remoteJson = (value) => ({ ok: true, status: 200, async text() { return JSON.stringify(value); } });
const remoteContext = {
  console, URLSearchParams, TextDecoder, TextEncoder, setTimeout, clearTimeout, URL, crypto: webcrypto, btoa, atob,
  localStorage: { getItem(key) { return remoteValues.has(key) ? remoteValues.get(key) : null; }, setItem(key, value) { remoteValues.set(key, String(value)); }, removeItem(key) { remoteValues.delete(key); } },
  location: { search: "?backend=1" }, window: { addEventListener() {} }, document: { title: "", addEventListener() {} },
  fetch: async (url, options = {}) => {
    remoteRequests.push({ url: String(url), options });
    const text = String(url);
    if (text.endsWith("/api/v1/projects/remote-book/tasks") && options.method === "POST") return remoteJson({ id: "task-remote-1", status: "QUEUED" });
    if (text.endsWith("/api/v1/projects/remote-book/tasks?limit=10")) return remoteJson([]);
    if (text.endsWith("/api/v1/tasks/123e4567-e89b-42d3-a456-426614174000/cancel")) return remoteJson({});
    if (text.endsWith("/agent/runs/run-remote") && options.method !== "POST") return remoteJson({ id: "run-remote", status: "PAUSED", currentStep: "GENERATE", checkpoint: {} });
    if (text.endsWith("/agent/runs/run-remote/claim")) return remoteJson({ id: "run-remote", status: "RUNNING", currentStep: "GENERATE", checkpoint: {} });
    if (text.endsWith("/agent/runs/run-remote/snapshot")) return remoteJson({ runId: "run-remote", revision: 4, ciphertext: remoteCiphertext });
    throw new Error(`unexpected remote request: ${text}`);
  }
};
runBridge(source, remoteContext, "frontend-bridge-remote-resume.js");
const remoteInvoke = remoteContext.__AIWRITER_BACKEND__.invoke;
const queuedTask = await remoteInvoke("agent_task_create", { bookId: "remote-book", type: "MEMORY_CONSISTENCY" });
assert.deepEqual(JSON.parse(JSON.stringify(queuedTask)), { id: "task-remote-1", status: "QUEUED" });
const createTaskRequest = remoteRequests.find((entry) => entry.url.endsWith("/api/v1/projects/remote-book/tasks"));
assert.equal(createTaskRequest.options.method, "POST");
assert.deepEqual(JSON.parse(createTaskRequest.options.body), { type: "MEMORY_CONSISTENCY", sessionId: null });
assert.deepEqual(JSON.parse(JSON.stringify(await remoteInvoke("agent_task_list", { bookId: "remote-book", limit: 10 }))), []);
assert.ok(remoteRequests.some((entry) => entry.url.endsWith("/api/v1/projects/remote-book/tasks?limit=10")));
await assert.rejects(() => remoteInvoke("agent_task_create", { bookId: "remote-book", type: "CUSTOM" }), /后台任务类型无效/);
await remoteInvoke("agent_graph_reindex", { bookId: "remote-book" });
const reindexTaskRequest = remoteRequests.filter((entry) => entry.url.endsWith("/api/v1/projects/remote-book/tasks")).at(-1);
assert.deepEqual(JSON.parse(reindexTaskRequest.options.body), { type: "WORLD_REINDEX" });
await remoteInvoke("agent_task_cancel", { bookId: "remote-book", taskId: "123e4567-e89b-42d3-a456-426614174000" });
assert.ok(remoteRequests.some((entry) => entry.url.endsWith("/api/v1/tasks/123e4567-e89b-42d3-a456-426614174000/cancel") && entry.options.method === "POST"));
const recoveredRemote = await remoteContext.__AIWRITER_BACKEND__.invoke("agent_run_recover", { bookId: "remote-book", runId: "run-remote" });
assert.equal(recoveredRemote.snapshotRevision, 4);
assert.deepEqual(JSON.parse(JSON.stringify(recoveredRemote.state)), remoteState, "remote recovery should decrypt exact model/tool state");
assert.equal(remoteRequests.some((request) => String(request.options.body || "").includes("private remote prompt")), false, "encrypted snapshot requests must not expose prompt text");
values.set("aiwriter.agent.runs.replay-book", JSON.stringify([
  { runId: "run-1", status: "COMPLETED", currentStep: "VALIDATE", rounds: 2, updatedAt: 20 },
  { runId: "run-2", status: "PAUSED", currentStep: "GENERATE", rounds: 1, updatedAt: 10 },
]));
values.set("aiwriter.agent.records.replay-book", JSON.stringify([
  { type: "trace", requestId: "round-request", runId: "run-1", eventType: "MODEL_ROUND_COMPLETED", data: { round: 1 } },
  { type: "trace", requestId: "tool-request", runId: "run-1", eventType: "TOOL_COMPLETED", data: { tool: "read_files", status: "COMPLETED" } },
  { type: "usage", requestId: "round-request", runId: "run-1", model: "fixture-model", inputTokens: 10, outputTokens: 4 },
  { type: "evaluation", requestId: "run-1", runId: "run-1", metric: "USER_ACCEPTED", score: 1 },
  { type: "trace", requestId: "other-request", runId: "run-2", eventType: "MODEL_ROUND_COMPLETED", data: { round: 1 } },
]));
const localRuns = await invoke("agent_run_list", { bookId: "replay-book", limit: 20 });
assert.deepEqual(Array.from(localRuns, (run) => run.runId), ["run-1", "run-2"], "local run history should retain multiple recent runs");
const recoveredLocalRun = await invoke("agent_run_recover", { bookId: "replay-book", runId: "run-2" });
assert.equal(recoveredLocalRun.runId, "run-2", "local recovery should address the selected run");
const localReplay = await invoke("agent_evaluation_replay", { bookId: "replay-book", requestId: "run-1", limit: 100 });
assert.equal(localReplay.trace.length, 2, "local replay should correlate round and tool events by runId");
assert.equal(localReplay.usage.length, 1);
assert.equal(localReplay.evaluations.length, 1);
assert.equal(localReplay.checkpoints.length, 1);
values.set("aiwriter.agent.records.other-book", JSON.stringify([{ type: "trace", requestId: "other-round", runId: "run-1", eventType: "MODEL_ROUND_COMPLETED" }]));
const isolatedReplay = await invoke("agent_evaluation_replay", { bookId: "other-book", requestId: "run-1", limit: 100 });
assert.equal(isolatedReplay.trace.length, 1, "local replay must read only the selected project's record bucket");
const emptyReplay = await invoke("agent_evaluation_replay", { bookId: "empty-book", requestId: "missing-run", limit: 100 });
assert.equal(emptyReplay.trace.length + emptyReplay.usage.length + emptyReplay.evaluations.length + emptyReplay.checkpoints.length, 0, "empty run replay should return empty collections");
assert.deepEqual(Array.from(await invoke("agent_run_list", { bookId: "empty-book" })), [], "empty local run history should remain an empty list");
const settings = await invoke("get_settings");
assert.equal(settings.default_model, "");
assert.equal(settings.active_channel, "ch_custom_service");
const defaultBookAccess = await invoke("get_book_access", { bookId: "permission-test" });
assert.equal(defaultBookAccess.full, true, "new books should default to full permission");
const safeBookAccess = await invoke("set_book_access", { bookId: "permission-test", full: false, expectedRevision: defaultBookAccess.revision });
assert.equal(safeBookAccess.full, false);
assert.equal((await invoke("get_book_access", { bookId: "permission-test" })).full, false, "permission choice should persist");
await assert.rejects(
  () => invoke("set_book_access", { bookId: "permission-test", full: true, expectedRevision: defaultBookAccess.revision }),
  /授权状态已在别处变化/,
  "stale permission revisions should be rejected",
);
const fullBookAccess = await invoke("set_book_access", { bookId: "permission-test", full: true, expectedRevision: safeBookAccess.revision });
assert.equal(fullBookAccess.full, true);
const channels = JSON.parse(settings.channels);
assert.ok(Array.isArray(channels) && channels.length > 0);
for (const channel of channels) {
  for (const key of ["id", "providerId", "label", "baseUrl", "modelsUrl", "plan", "models", "model", "builtin", "modelPreferences"]) {
    assert.ok(Object.hasOwn(channel, key), `missing channel field: ${key}`);
  }
  assert.ok(Array.isArray(channel.models));
}
const labeledChannels = JSON.parse(JSON.stringify(channels));
labeledChannels[0].models = ["gpt-5.5"];
labeledChannels[0].modelLabels = { "gpt-5.5": "GPT-5.5" };
await invoke("set_setting", { key: "channels", value: JSON.stringify(labeledChannels) });
const preservedChannels = JSON.parse((await invoke("get_settings")).channels);
assert.equal(preservedChannels[0].modelLabels["gpt-5.5"], "GPT-5.5");

const profiles = await invoke("direct_model_profiles");
assert.ok(Array.isArray(profiles.profiles));
assert.equal(profiles.profiles.length, 0);
const catalog = await invoke("llm_catalog");
assert.ok(Array.isArray(catalog.models));
assert.ok(Array.isArray(catalog.premium));
assert.equal(catalog.models.length, 0);
assert.equal(catalog.premium.length, 0);
catalogUnavailable = true;
const cachedCatalog = await invoke("llm_catalog", { force: true });
assert.equal(cachedCatalog.models.length, 0);
context.sessionStorage.setItem("aiwriter.secret.aiwriter.accessToken", "stale-token");
values.set("aiwriter.refreshToken", "refresh-token");
refreshScenario = true;
usage401Remaining = 2;
refreshCalls = 0;
const requestStart = requests.length;
const [refreshedUsageA, refreshedUsageB] = await Promise.all([invoke("llm_usage"), invoke("llm_usage")]);
assert.equal(refreshCalls, 1, "concurrent 401 responses should share one refresh request");
assert.deepEqual(JSON.parse(JSON.stringify(refreshedUsageA)), { items: [] });
assert.deepEqual(JSON.parse(JSON.stringify(refreshedUsageB)), { items: [] });
assert.equal(context.sessionStorage.getItem("aiwriter.secret.aiwriter.accessToken"), "fresh-token");
assert.equal(values.has("aiwriter.accessToken"), false);
assert.equal(values.has("aiwriter.refreshToken"), false);
const usageAuthHeaders = requests.slice(requestStart).filter((request) => request.url.endsWith("/usage")).map((request) => request.options.headers.Authorization);
assert.deepEqual(usageAuthHeaders, ["Bearer stale-token", "Bearer stale-token", "Bearer fresh-token", "Bearer fresh-token"]);
refreshScenario = false;
await invoke("account_logout");
const balance = await invoke("llm_balance");
assert.equal(balance.totalRemaining, 0);
assert.equal(balance.usedTokens, 0);
assert.ok(Array.isArray(balance.packs));
assert.equal(JSON.stringify(await invoke("llm_usage")), JSON.stringify({ items: [] }), "non-list usage responses should normalize to an empty list");
usageUnauthorized = true;
const expiredBalance = await invoke("llm_balance");
assert.equal(expiredBalance.totalRemaining, 0);
assert.equal(JSON.stringify(await invoke("llm_usage")), JSON.stringify({ items: [] }));
ordersUnauthorized = true;
assert.equal(JSON.stringify(await invoke("llm_orders")), JSON.stringify({ items: [] }));
assert.equal(JSON.stringify(await invoke("list_skills", { bookId: "undefined" })), JSON.stringify([]));
const inspirationList = await invoke("list_inspirations", { query: {} });
assert.equal(inspirationList.scope, "local");
assert.ok(Array.isArray(inspirationList.items));
const savedIdea = await invoke("save_inspiration", { input: { scope: "local", title: "测试灵感", text: "一段本地测试灵感", topics: [], tags: [], form: "free", status: "inbox", favorite: false, source: { kind: "manual" } } });
assert.ok(savedIdea.id && savedIdea.revision === 1);
const loadedIdeas = await invoke("list_inspirations", { query: {} });
assert.ok(loadedIdeas.items.some((item) => item.id === savedIdea.id));

const selectedModel = "gpt-6-sol";
values.set("aiwriter.client.settings", JSON.stringify({
  active_channel: "pool-model",
  channels: JSON.stringify([{ id: "pool-model", builtin: true, model: selectedModel, modelPreferences: {
    [selectedModel]: { reasoning: { mode: "high", adapter: "gpt-6" }, reasoningMode: "auto", toolCallingMode: "auto" }
  } }])
}));
await invoke("chat_stream", { bookId: "test-project", message: "你好", onEvent: { onmessage() {} } });
const completionRequest = requests.findLast((request) => request.url.endsWith("/api/v1/llm/proxy/complete"));
assert.ok(completionRequest, "chat completion should go through the AiWriter backend");
const builtinCompletionBody = JSON.parse(completionRequest.options.body);
assert.equal(builtinCompletionBody.model, selectedModel);
assert.equal(builtinCompletionBody.projectId, "test-project", "browser cloud requests should retain project-scoped model access");
assert.equal(builtinCompletionBody.reasoningMode, "high");
assert.deepEqual(builtinCompletionBody.reasoning, { mode: "high", adapter: "gpt-6" });

const directModel = "deepseek-v4-pro";
await invoke("set_settings", { entries: {
  active_channel: "direct-deepseek",
  default_model: directModel,
  channels: JSON.stringify([{ id: "direct-deepseek", providerId: "deepseek", label: "DeepSeek", baseUrl: "https://api.deepseek.com/v1", modelsUrl: "", plan: "custom", models: [directModel], model: directModel, builtin: false, modelPreferences: {
    [directModel]: { reasoningMode: "max", toolCallingMode: "auto" }
  } }])
} });
await invoke("set_channel_key", { id: "direct-deepseek", key: "test-provider-key" });
await invoke("chat_stream", { bookId: "test-project", message: "你好", onEvent: { onmessage() {} } });
const directCompletionRequest = requests.findLast((request) => request.url.endsWith("/chat/completions"));
assert.ok(directCompletionRequest, "custom provider completion should reach the configured endpoint");
const directCompletionBody = JSON.parse(directCompletionRequest.options.body);
assert.equal(directCompletionBody.model, directModel);
assert.equal(directCompletionBody.reasoning_effort, "max");
assert.deepEqual(directCompletionBody.thinking, { type: "enabled" });

const genericModel = "provider-custom-model";
await invoke("set_settings", { entries: {
  active_channel: "direct-generic",
  default_model: genericModel,
  channels: JSON.stringify([{ id: "direct-generic", providerId: "custom", label: "通用渠道", baseUrl: "https://provider.example/v1", modelsUrl: "", plan: "custom", models: [genericModel], model: genericModel, builtin: false, modelPreferences: {
    [genericModel]: { reasoning: { mode: "high", adapter: "generic" }, reasoningMode: "auto", toolCallingMode: "auto" }
  } }])
} });
await invoke("set_channel_key", { id: "direct-generic", key: "test-generic-key" });
await invoke("chat_stream", { bookId: "test-project", message: "你好", onEvent: { onmessage() {} } });
const genericCompletionRequest = requests.findLast((request) => request.url.endsWith("/chat/completions"));
assert.ok(genericCompletionRequest, "generic custom provider completion should reach the configured endpoint");
const genericCompletionBody = JSON.parse(genericCompletionRequest.options.body);
assert.equal(genericCompletionBody.model, genericModel);
assert.equal(genericCompletionBody.reasoning_effort, "high");
billingFixtures = true;
usageUnauthorized = false;
ordersUnauthorized = false;
values.set("aiwriter.accessToken", "test-token");
const pointBalance = await invoke("llm_balance");
assert.equal(pointBalance.totalRemainingPoints, 142);
assert.equal(pointBalance.totalRemaining, 142);
assert.equal(pointBalance.packs[0].remaining, 100);
const pointUsage = await invoke("llm_usage");
assert.equal(pointUsage.items[0].chargedPoints, 4);
assert.equal(pointUsage.usedPoints, 8);
assert.equal((await invoke("billing_plans")).items[0].monthlyQuotaPoints, 1200);
assert.equal((await invoke("billing_topup_products")).items[0].productKey, "starter");
const topupOrder = await invoke("billing_topup_create", { productKey: "starter", idempotencyKey: "test-idempotency" });
assert.equal(topupOrder.id, "topup-1");
const topupRequest = requests.findLast((request) => request.url.endsWith("/api/v1/billing/topup-orders") && request.options.method === "POST");
assert.equal(topupRequest.options.headers["Idempotency-Key"], "test-idempotency");
assert.equal((await invoke("llm_orders")).items.length, 1);
const checkoutPlans = await invoke("payment_plans");
assert.equal(checkoutPlans.salesEnabled, true);
assert.ok(checkoutPlans.items.some((plan) => plan.id === "pack:starter" && plan.track === "pack"));
const checkoutOrder = await invoke("payment_create_order", { planId: "pack:starter" });
assert.equal(checkoutOrder.track, "pack");
assert.equal(checkoutOrder.quotaCount, 100);
const pendingCheckout = await invoke("payment_pending_order");
assert.equal(pendingCheckout.orderNo, "topup-1");
const cancelledCheckout = await invoke("payment_cancel_order", { orderNo: "topup-1" });
assert.equal(cancelledCheckout.status, "cancelled");

values.set("aiwriter.accessToken", "test-token");
const plazaHome = await invoke("plaza_home");
assert.deepEqual(JSON.parse(JSON.stringify(plazaHome)), { featured: [], hot: [], fresh: [] });
const promptDirectory = await invoke("prompt_list");
assert.equal(promptDirectory[0].promptKey, "scene_review");
const promptContent = await invoke("prompt_detail", { promptKey: "scene_review" });
assert.equal(promptContent.version, 2);
assert.ok(requests.some((request) => request.url.endsWith("/api/v1/prompts")));
assert.ok(requests.some((request) => request.url.endsWith("/api/v1/prompts/scene_review") && request.options.headers.Authorization === "Bearer test-token"));
await assert.rejects(() => invoke("prompt_detail", { promptKey: "" }), /缺少提示词标识/);
const plazaPage = await invoke("plaza_list", { sort: "new", query: "hook", target: "chat", page: 1, size: 12 });
assert.equal(plazaPage.total, 1);
assert.ok(requests.some((request) => request.url.includes("/api/v1/skill-plaza?") && request.url.includes("query=hook")));
const installIntent = await invoke("plaza_install_intent", { id: plazaSkillId });
assert.equal(installIntent.skillVersion, 3);
await invoke("create_skill", { name: "章末钩子设计", description: "desc", promptTemplate: "instruction", kind: "method", usageMode: "standalone", origin: "imported", source: `online:${plazaSkillId}@3` });
assert.ok(requests.some((request) => request.url.endsWith(`/api/v1/skills/plaza/${plazaSkillId}/install`) && request.options.method === "PUT"));
const installedSkillList = await invoke("list_skills");
assert.equal(installedSkillList[0]?.skillName, "skill_hook", JSON.stringify(requests.slice(-5).map((request) => request.url)));
await invoke("set_skill_enabled", { id: plazaSkillId, on: true });
assert.ok(requests.some((request) => request.url.endsWith(`/api/v1/skills/${plazaSkillId}/enabled`) && request.options.method === "PATCH"));

values.set("aiwriter.client.settings", JSON.stringify({
  active_channel: "pool-model",
  channels: JSON.stringify([{ id: "pool-model", builtin: true, model: selectedModel }])
}));
await invoke("chat_stream", { bookId: "test-project", message: "@skill_hook 设计一个有悬念的结尾", onEvent: { onmessage() {} } });
const selectedSkillCompletion = requests.filter((request) => request.url.endsWith("/api/v1/llm/proxy/complete")).at(-1);
const selectedSkillMessages = JSON.parse(selectedSkillCompletion.options.body).messages;
assert.ok(selectedSkillMessages.some((message) => message.role === "system" && message.content.includes("规范的章末 Skill 指令")), JSON.stringify({ messages: selectedSkillMessages, requests: requests.slice(-6).map((request) => request.url) }));

class PickerElement {
  constructor(tagName, ownerDocument) {
    this.tagName = tagName.toUpperCase();
    this.ownerDocument = ownerDocument;
    this.children = [];
    this.attributes = {};
    this.listeners = new Map();
    this.style = {};
    this.className = "";
    this.value = "";
    this.selectionStart = 0;
    this.selectionEnd = 0;
    this.isConnected = false;
    this.dispatchedEvents = [];
    this.parentNode = null;
  }
  append(...nodes) { nodes.forEach((node) => this.appendChild(node)); }
  appendChild(node) {
    if (node.parentNode) node.remove();
    this.children.push(node);
    node.parentNode = this;
    node.setConnected(this.isConnected);
    return node;
  }
  replaceChildren(...nodes) {
    this.children.forEach((node) => { node.parentNode = null; node.setConnected(false); });
    this.children = [];
    this.append(...nodes);
  }
  remove() {
    if (this.parentNode) this.parentNode.children = this.parentNode.children.filter((node) => node !== this);
    this.parentNode = null;
    this.setConnected(false);
  }
  setConnected(connected) {
    this.isConnected = connected;
    this.children.forEach((node) => node.setConnected(connected));
  }
  setAttribute(name, value) { this.attributes[name] = String(value); if (name === "id") this.id = String(value); }
  getAttribute(name) { return this.attributes[name] ?? null; }
  addEventListener(name, listener) {
    const listeners = this.listeners.get(name) || [];
    listeners.push(listener);
    this.listeners.set(name, listeners);
  }
  dispatchEvent(event) {
    this.dispatchedEvents.push(event);
    event.target = this;
    (this.listeners.get(event.type) || []).forEach((listener) => listener(event));
    return true;
  }
  focus() { this.ownerDocument.activeElement = this; }
  setSelectionRange(start, end) { this.selectionStart = start; this.selectionEnd = end; }
  getBoundingClientRect() { return { left: 120, top: 620, right: 520, bottom: 660, width: 400, height: 40 }; }
  matches(selector) {
    return selector.split(",").some((part) => part.trim().startsWith(".") && this.className.split(/\s+/).includes(part.trim().slice(1)));
  }
  contains(target) { return this === target || this.children.some((child) => child.contains(target)); }
  querySelector(selector) {
    for (const child of this.children) {
      if (child.matches(selector)) return child;
      const match = child.querySelector(selector);
      if (match) return match;
    }
    return null;
  }
}

class PickerDocument {
  constructor() {
    this.readyState = "complete";
    this.listeners = new Map();
    this.body = new PickerElement("body", this);
    this.head = new PickerElement("head", this);
    this.body.setConnected(true);
    this.head.setConnected(true);
  }
  createElement(tagName) { return new PickerElement(tagName, this); }
  addEventListener(name, listener) {
    const listeners = this.listeners.get(name) || [];
    listeners.push(listener);
    this.listeners.set(name, listeners);
  }
  emit(name, event) { (this.listeners.get(name) || []).forEach((listener) => listener(event)); }
  getElementById(id) {
    const find = (node) => node.id === id ? node : node.children.map(find).find(Boolean) || null;
    return find(this.head) || find(this.body);
  }
}

const pickerDocument = new PickerDocument();
const pickerValues = new Map([["aiwriter.accessToken", "picker-token"]]);
const pickerLocalStorage = {
  getItem(key) { return pickerValues.has(key) ? pickerValues.get(key) : null; },
  setItem(key, value) { pickerValues.set(key, String(value)); },
  removeItem(key) { pickerValues.delete(key); }
};
const pickerRequests = [];
let pickerCompletion = null;
const pickerContext = {
  console,
  URLSearchParams,
  TextDecoder,
  Event: class { constructor(type) { this.type = type; } },
  setTimeout,
  clearTimeout,
  URL,
  localStorage: pickerLocalStorage,
  location: { search: "?backend=1" },
  crypto: { randomUUID: () => "picker-device" },
  document: pickerDocument,
  window: { innerWidth: 1280, innerHeight: 900, addEventListener() {} },
  fetch: async (url, options = {}) => {
    const address = String(url);
    pickerRequests.push({ url: address, options });
    let body = {};
    if (address.endsWith("/api/v1/skills")) body = [{ id: plazaSkillId, skillName: "skill_hook", name: "章末钩子设计", description: "设计章节结尾", enabled: true }];
    else if (address.endsWith("/api/v1/skills/skill_hook")) body = { skillName: "skill_hook", title: "章末钩子设计", promptTemplate: "从用户输入设计悬念结尾" };
    else if (address.endsWith("/api/v1/llm/proxy/complete")) {
      pickerCompletion = JSON.parse(options.body);
      body = { content: "已完成", toolCalls: [] };
    }
    return { ok: true, status: 200, async text() { return JSON.stringify(body); } };
  }
};
pickerContext.globalThis = pickerContext;
runBridge(source, pickerContext, "frontend-bridge-picker.js");
const pickerInput = pickerDocument.createElement("textarea");
pickerInput.className = "dock__textarea";
pickerInput.value = "帮我设计 ";
pickerInput.setSelectionRange(pickerInput.value.length, pickerInput.value.length);
pickerDocument.body.appendChild(pickerInput);
let slashPrevented = false;
let slashStopped = false;
pickerDocument.emit("keydown", {
  key: "/", target: pickerInput,
  preventDefault() { slashPrevented = true; },
  stopPropagation() { slashStopped = true; },
  stopImmediatePropagation() {}
});
assert.ok(slashPrevented && slashStopped, "slash should open the picker without entering the message");
assert.equal(pickerInput.value, "帮我设计 ");
assert.ok(pickerDocument.body.querySelector(".aiwriter-slash-skill"), "slash should show the skill picker");
await new Promise((resolve) => setImmediate(resolve));
const pickerSearch = pickerDocument.body.querySelector(".aiwriter-slash-skill__search");
assert.ok(pickerSearch, "the picker should expose its search field");
assert.ok(pickerDocument.body.querySelector(".aiwriter-slash-skill__option"), "enabled skills should appear as selectable options");
let pickerEnterPrevented = false;
pickerDocument.emit("keydown", {
  key: "Enter", target: pickerSearch,
  preventDefault() { pickerEnterPrevented = true; },
  stopPropagation() {},
  stopImmediatePropagation() {}
});
assert.ok(pickerEnterPrevented, "Enter should choose the active skill");
assert.equal(pickerInput.value, "帮我设计 @skill_hook ");
assert.equal(pickerDocument.body.querySelector(".aiwriter-slash-skill"), null, "choosing a skill should close the picker");
await pickerContext.__AIWRITER_BACKEND__.invoke("chat_stream", { bookId: "picker-project", message: pickerInput.value, onEvent: { onmessage() {} } });
assert.ok(pickerRequests.some((request) => request.url.endsWith("/api/v1/skills/skill_hook")), "the selected skill should be loaded before the Agent completion");
assert.ok(pickerCompletion.messages.some((message) => message.role === "system" && message.content.includes("从用户输入设计悬念结尾")), "the selected skill instructions should enter the normal Agent request");

const readonlyValues = new Map();
const readonlyLocalStorage = {
  getItem(key) { return readonlyValues.has(key) ? readonlyValues.get(key) : null; },
  setItem(key, value) { readonlyValues.set(key, String(value)); },
  removeItem(key) { readonlyValues.delete(key); }
};
const nativeCalls = [];
const nativeInternals = {
  invoke(command) {
    nativeCalls.push(command);
    if (command === "app_environment") return Promise.resolve({ app_version: "2.2.0", platform: "windows", data_dir: "" });
    return Promise.reject(new Error(`unexpected native invoke: ${command}`));
  }
};
const readonlyWindow = {
  __TAURI_INTERNALS__: nativeInternals,
  __TAURI_EVENT_PLUGIN_INTERNALS__: {},
  addEventListener() {},
  dispatchEvent() {}
};
const readonlyContext = {
  console,
  URLSearchParams,
  TextDecoder,
  setTimeout,
  clearTimeout,
  setInterval() { return 1; },
  URL,
  localStorage: readonlyLocalStorage,
  location: { search: "" },
  crypto: { randomUUID: () => "readonly-test-device" },
  window: readonlyWindow,
  document: { title: "", addEventListener() {} },
  fetch: async () => ({ ok: true, status: 200, async text() { return "{}"; } })
};
readonlyContext.globalThis = readonlyContext;
Object.defineProperty(readonlyContext, "__TAURI_INTERNALS__", {
  configurable: false,
  enumerable: true,
  value: nativeInternals,
  writable: false
});
runBridge(source, readonlyContext, "frontend-bridge-readonly.js");
await new Promise((resolve) => setImmediate(resolve));
assert.equal(readonlyValues.get("aiwriter.bridge.install"), "external", "the native Tauri global should remain untouched when it is read-only");
assert.equal(readonlyContext.__AIWRITER_BACKEND__, readonlyWindow.__AIWRITER_BACKEND__, "the bridge should be exposed on both globalThis and window");
vm.runInNewContext(`${routedInvokeHelper}; this.bundleInvoke=fe;`, readonlyContext, { filename: "bundled-tauri-invoke.js" });
const readonlySettings = await readonlyContext.bundleInvoke("get_settings");
assert.equal(readonlySettings.active_channel, "ch_builtin_free", "the bundled helper should still use the AiWriter bridge");
assert.deepEqual(nativeCalls, ["app_environment"], "application commands should not fall through to native IPC");

const libraryValues = new Map();
const libraryFiles = new Map([["正文/第一章.md", { content: "第一章正文\n主角启程", modifiedAt: "1000000", size: 20 }], ["设定/世界观.txt", { content: "世界设定", modifiedAt: "2000000", size: 12 }], ["小说目录/内层.md", { content: "同名目录内容", modifiedAt: "3000000", size: 18 }]]);
const libraryTreeNodes = [
  { kind: "directory", name: "正文", path: "正文", revision: null, size: null, children: [{ kind: "file", name: "第一章.md", path: "正文/第一章.md", revision: "1000000", size: 20, children: [] }] },
  { kind: "directory", name: "空目录", path: "空目录", revision: null, size: null, children: [] },
  { kind: "directory", name: "设定", path: "设定", revision: null, size: null, children: [{ kind: "file", name: "世界观.txt", path: "设定/世界观.txt", revision: "2000000", size: 12, children: [] }] },
  { kind: "directory", name: "小说目录", path: "小说目录", revision: null, size: null, children: [{ kind: "file", name: "内层.md", path: "小说目录/内层.md", revision: "3000000", size: 18, children: [] }] }
];
const localSession = { id: "session-local", bookId: "book-local", title: "本地对话", preview: "", msgCount: 0, updatedAt: 10 };
const libraryCalls = [];
const libraryNative = {
  invoke(command, args = {}) {
    libraryCalls.push({ command, args });
    if (command === "app_environment") return Promise.resolve({ app_version: "2.2.0", platform: "windows", data_dir: "" });
    if (command === "local_secret_get") return Promise.resolve(null);
    if (command === "local_library_current") return Promise.resolve({ root: "C:/NovelRoot", books: [{ id: "book-local", title: "本地小说", folder: "本地小说", wordCount: 10, chapterCount: 1, updatedAt: 1000 }], skipped: 1, lastOpenedBookId: "book-local" });
    if (command === "local_library_snapshot") {
      if (args.bookId === "book-created") return Promise.resolve([]);
      return Promise.resolve(Array.from(libraryFiles, ([filePath, file]) => ({ path: filePath, modifiedAt: file.modifiedAt, size: file.size })));
    }
    if (command === "local_library_tree") return Promise.resolve(libraryTreeNodes);
    if (command === "local_library_read") {
      const file = libraryFiles.get(args.path);
      return file ? Promise.resolve({ ...file }) : Promise.reject(new Error("文件不存在"));
    }
    if (command === "local_library_write") {
      const current = libraryFiles.get(args.path);
      if (current && current.modifiedAt !== args.expectedModifiedAt) return Promise.reject(new Error("文件已被外部修改；当前编辑内容仍保留"));
      if (!current && args.expectedModifiedAt) return Promise.reject(new Error("文件已被外部删除；当前编辑内容仍保留"));
      const saved = { content: args.content, modifiedAt: String(Number(current?.modifiedAt || 0) + 1), size: args.content.length };
      libraryFiles.set(args.path, saved);
      return Promise.resolve({ ...saved });
    }
    if (command === "local_library_create_file") { libraryFiles.set(args.path, { content: "", modifiedAt: "3000000", size: 0 }); return Promise.resolve({ content: "", modifiedAt: "3000000", size: 0 }); }
    if (command === "local_library_delete_file") { libraryFiles.delete(args.path); return Promise.resolve(); }
    if (command === "local_library_rename_file") { const file = libraryFiles.get(args.from); libraryFiles.delete(args.from); libraryFiles.set(args.to, file); return Promise.resolve(); }
    if (command === "local_library_create_folder" || command === "local_library_rename_folder") return Promise.resolve();
    if (command === "local_library_delete_folder") return Promise.resolve("trash-folder-id");
    if (command === "local_library_list_trash") return Promise.resolve([{ id: "trash-folder-id", name: "人物", group: "设定", kind: "folder", deletedAt: 10 }]);
    if (command === "local_library_restore_trash" || command === "local_library_clear_trash") return Promise.resolve();
    if (command === "open_library_directory") return Promise.resolve({ root: "C:/NovelRoot", books: [], skipped: 0, lastOpenedBookId: null });
    if (command === "local_library_create_book") return Promise.resolve({ id: "book-created", title: args.title, folder: args.title, wordCount: 0, chapterCount: 0, updatedAt: 1 });
    if (command === "local_library_rename_book") return Promise.resolve({ id: args.bookId, title: args.title, folder: args.title, wordCount: 0, chapterCount: 0, updatedAt: 1 });
    if (command === "local_library_delete_book") return Promise.resolve();
    if (command === "local_session_list") return Promise.resolve([localSession]);
    if (command === "local_session_create") return Promise.resolve({ ...localSession, id: "session-created", title: args.title });
    if (command === "local_session_messages") return Promise.resolve([{ id: "message-1", sessionId: args.sessionId, role: "user", content: "本地搜索测试", createdAt: 1 }]);
    if (command === "local_session_rename" || command === "local_session_delete" || command === "local_session_append") return Promise.resolve();
    if (command === "local_session_delete_messages") return Promise.resolve(2);
    if (command === "local_library_set_last_opened") return Promise.resolve();
    return Promise.reject(new Error(`unexpected library command: ${command}`));
  }
};
const libraryWindow = { __TAURI_INTERNALS__: libraryNative, __TAURI_EVENT_PLUGIN_INTERNALS__: {}, addEventListener() {}, dispatchEvent() {} };
const libraryContext = {
  console, URLSearchParams, TextDecoder, setTimeout, clearTimeout, setInterval() { return 1; }, URL,
  localStorage: { getItem(key) { return libraryValues.get(key) || null; }, setItem(key, value) { libraryValues.set(key, String(value)); }, removeItem(key) { libraryValues.delete(key); } },
  location: { search: "" }, crypto: { randomUUID: () => "library-test-device" }, window: libraryWindow,
  document: { title: "", addEventListener() {} }, fetch: async () => { throw new Error("local library flow should not call the cloud project API"); }
};
libraryContext.globalThis = libraryContext;
Object.defineProperty(libraryContext, "__TAURI_INTERNALS__", { configurable: false, enumerable: true, value: libraryNative, writable: false });
runBridge(source, libraryContext, "frontend-bridge-library.js");
await new Promise((resolve) => setImmediate(resolve));
const libraryInvoke = libraryContext.__AIWRITER_BACKEND__.invoke;
const localBooks = await libraryInvoke("list_books");
assert.equal(localBooks[0].id, "book-local");
assert.equal(localBooks[0].status, "本机");
assert.equal(libraryCalls.some((call) => call.command === "local_library_current"), true);
const localTree = await libraryInvoke("scan_tree", { bookId: "book-local" });
assert.equal(localTree.length, 5);
assert.equal(localTree[0].label, "小说目录");
assert.equal(localTree[0].isLibraryRoot, true);
assert.equal(localTree[0].files.length, 0);
const bodyGroup = localTree.find((group) => group.dir === "正文");
const emptyGroup = localTree.find((group) => group.dir === "空目录");
const settingsGroup = localTree.find((group) => group.dir === "设定");
const sameNameGroup = localTree.find((group) => group.label === "小说目录" && !group.isLibraryRoot);
assert.equal(bodyGroup.parentDir, localTree[0].dir);
assert.equal(bodyGroup.depth, 1);
assert.equal(bodyGroup.files[0].name, "第一章.md");
assert.equal(bodyGroup.files[0].path, "正文/第一章.md");
assert.equal(emptyGroup.parentDir, localTree[0].dir);
assert.equal(emptyGroup.files.length, 0);
assert.equal(settingsGroup.files[0].name, "世界观.txt");
assert.notEqual(sameNameGroup.dir, localTree[0].dir);
assert.equal(sameNameGroup.parentDir, localTree[0].dir);
assert.equal((await libraryInvoke("read_file", { bookId: "book-local", group: sameNameGroup.dir, name: "内层.md" })), "同名目录内容");
const localBookMatches = await libraryInvoke("search_book", { bookId: "book-local", query: "主角启程" });
assert.equal(localBookMatches[0].group, "小说目录");
assert.equal(localBookMatches[0].name, "正文/第一章.md");
assert.equal(localBookMatches[0].line, 2);
const localRevision = await libraryInvoke("read_file_with_revision", { bookId: "book-local", group: "小说目录", name: "正文/第一章.md" });
assert.equal(localRevision.content, "第一章正文\n主角启程");
assert.equal(localRevision.revision, "1000000");
await libraryInvoke("write_file_if_revision", { bookId: "book-local", group: "小说目录", name: "正文/第一章.md", expectedRevision: "1000000", content: "保存后的正文" });
assert.equal(libraryFiles.get("正文/第一章.md").content, "保存后的正文");
await assert.rejects(libraryInvoke("write_file_if_revision", { bookId: "book-local", group: "小说目录", name: "正文/第一章.md", expectedRevision: "stale", content: "保留编辑缓冲" }), /外部修改/);
assert.equal(libraryFiles.get("正文/第一章.md").content, "保存后的正文");
await libraryInvoke("create_folder", { bookId: "book-local", name: "设定/角色" });
await libraryInvoke("rename_folder", { bookId: "book-local", from: "设定/角色", to: "设定/人物" });
const deletedFolderId = await libraryInvoke("delete_folder", { bookId: "book-local", name: "设定/人物" });
assert.equal(deletedFolderId, "trash-folder-id");
assert.equal((await libraryInvoke("list_trash", { bookId: "book-local" }))[0].kind, "folder");
await libraryInvoke("restore_trash", { bookId: "book-local", id: deletedFolderId });
await libraryInvoke("clear_trash", { bookId: "book-local" });
assert.equal(JSON.stringify(libraryCalls.filter((call) => call.command.startsWith("local_library_") && call.command.endsWith("_folder")).map((call) => [call.command, call.args])), JSON.stringify([
  ["local_library_create_folder", { bookId: "book-local", path: "设定/角色" }],
  ["local_library_rename_folder", { bookId: "book-local", from: "设定/角色", to: "设定/人物" }],
  ["local_library_delete_folder", { bookId: "book-local", path: "设定/人物" }]
]));
assert.equal(JSON.stringify(libraryCalls.filter((call) => call.command.includes("trash")).map((call) => [call.command, call.args])), JSON.stringify([
  ["local_library_list_trash", { bookId: "book-local" }],
  ["local_library_restore_trash", { bookId: "book-local", id: "trash-folder-id" }],
  ["local_library_clear_trash", { bookId: "book-local" }]
]));
await libraryInvoke("rename_folder", { bookId: "book-local", from: "正文", to: "草稿" });
await libraryInvoke("rename_file", { bookId: "book-local", group: "正文", from: "第一章.md", to: "第一章-改名.md" });
const nestedFileRename = libraryCalls.filter((call) => call.command === "local_library_rename_file").at(-1);
assert.equal(nestedFileRename.args.from, "正文/第一章.md");
assert.equal(nestedFileRename.args.to, "正文/第一章-改名.md");
assert.equal(nestedFileRename.args.expectedModifiedAt, "", "a folder rename should invalidate old file revisions");
assert.equal((await libraryInvoke("list_sessions", { bookId: "book-local" }))[0].id, "session-local");
assert.equal((await libraryInvoke("list_messages", { sessionId: "session-local" }))[0].content, "本地搜索测试");
assert.equal(await libraryInvoke("delete_messages", { sessionId: "session-local", messageIds: ["message-1", "reply-1"] }), 2);
assert.equal(JSON.stringify(libraryCalls.filter((call) => call.command === "local_session_delete_messages").at(-1).args), JSON.stringify({
  sessionId: "session-local",
  messageIds: ["message-1", "reply-1"]
}));
const localMessageMatches = await libraryInvoke("search_messages", { bookId: "book-local", query: "本地搜索" });
assert.equal(localMessageMatches[0].sessionId, "session-local");
assert.equal((await libraryInvoke("sync_status", { bookId: "book-local" })).state, "local_only");
assert.equal(requests.some((request) => request.url.includes("/api/v1/projects")), false, "local library operations should bypass cloud project storage");

const agentValues = new Map([
  ["aiwriter.accessToken", "agent-test-token"],
  ["aiwriter.client.settings", JSON.stringify({
    active_channel: "test-model",
    default_model: "test-model",
    channels: JSON.stringify([{ id: "test-model", builtin: true, model: "test-model" }])
  })]
]);
const agentCalls = [];
const agentEvents = [];
const agentCompletions = [];
let agentRound = 0;
const agentNative = {
  invoke(command, args = {}) {
    agentCalls.push({ command, args });
    if (command === "app_environment") return Promise.resolve({ app_version: "2.2.0", platform: "windows", data_dir: "" });
    if (command === "local_secret_get") return Promise.resolve(null);
    if (command === "local_session_append" || command === "local_session_delete_messages") return Promise.resolve();
    if (command === "local_library_read") return Promise.reject(new Error("系统找不到指定的路径。(os error 3)"));
    return Promise.reject(new Error(`unexpected agent command: ${command}`));
  }
};
const agentContext = {
  console, URLSearchParams, TextDecoder, setTimeout, clearTimeout, setInterval() { return 1; }, URL,
  localStorage: {
    getItem(key) { return agentValues.has(key) ? agentValues.get(key) : null; },
    setItem(key, value) { agentValues.set(key, String(value)); },
    removeItem(key) { agentValues.delete(key); }
  },
  location: { search: "" }, crypto: { randomUUID: () => `agent-request-${agentRound}` },
  document: { title: "", addEventListener() {} },
  window: { __TAURI_INTERNALS__: agentNative, __TAURI_EVENT_PLUGIN_INTERNALS__: {}, addEventListener() {}, dispatchEvent() {} },
  fetch: async (url, options = {}) => {
    assert.ok(String(url).endsWith("/api/v1/llm/proxy/complete"), `unexpected agent fetch: ${url}`);
    const completion = JSON.parse(options.body);
    agentCompletions.push(completion);
    agentRound += 1;
    const value = agentRound === 1
      ? { content: "已生成的内容", toolCalls: [{ id: "missing-file", function: { name: "read_files", arguments: JSON.stringify({ filePaths: ["设定/未生成.md"] }) } }] }
      : { content: "已完成", toolCalls: [] };
    return { ok: true, status: 200, async text() { return JSON.stringify(value); } };
  }
};
agentContext.globalThis = agentContext;
Object.defineProperty(agentContext, "__TAURI_INTERNALS__", { configurable: false, enumerable: true, value: agentNative, writable: false });
runBridge(source, agentContext, "frontend-bridge-agent-error.js");
await new Promise((resolve) => setImmediate(resolve));
await agentContext.__AIWRITER_BACKEND__.invoke("chat_stream", {
  bookId: "book-local",
  sessionId: "session-local",
  requestId: "assistant-message-1",
  userMessageId: "user-message-1",
  message: "继续完善这一段",
  onEvent: { onmessage(event) { agentEvents.push(event); } }
});
assert.equal(agentRound, 2, "a missing file tool result should allow the Agent to continue");
assert.ok(agentCompletions[1].messages.some((message) => message.role === "tool" && message.content.includes("os error 3")), "the Agent should receive the local file error as a tool result");
assert.ok(agentEvents.some((event) => event.type === "done" && event.full.includes("已完成")), "the Agent should finish the turn after a recoverable tool error");
await agentContext.__AIWRITER_BACKEND__.invoke("chat_stream", {
  bookId: "book-local",
  sessionId: "session-local",
  requestId: "assistant-message-2",
  userMessageId: "user-message-1",
  regenerateAssistantId: "assistant-message-1",
  regenerateUserMessageId: "user-message-1",
  message: "继续完善这一段",
  onEvent: { onmessage() {} }
});
assert.deepEqual(agentCalls.filter((call) => call.command === "local_session_append").map((call) => call.args.messageId), [
  "user-message-1",
  "assistant-message-1",
  "assistant-message-2"
]);
assert.equal(JSON.stringify(agentCalls.filter((call) => call.command === "local_session_delete_messages").at(-1).args), JSON.stringify({
  sessionId: "session-local",
  messageIds: ["assistant-message-1"]
}));
const legacyAgentUsage = JSON.parse(agentValues.get("aiwriter.agent.records.book-local")).filter((record) => record.type === "usage");
assert.ok(legacyAgentUsage.length > 0 && legacyAgentUsage.every((record) => record.provider === "unknown"), "legacy channels without provider IDs should use the explicit unknown label");

const chatValues = new Map([
  ["aiwriter.accessToken", "chat-test-token"],
  ["aiwriter.client.settings", JSON.stringify({ active_channel: "chat-model", default_model: "chat-model", channels: JSON.stringify([{ id: "chat-model", builtin: true, model: "chat-model" }]) })]
]);
const chatRequests = [];
const chatEvents = [];
const chatContext = {
  console, URLSearchParams, TextDecoder, TextEncoder, setTimeout, clearTimeout, URL,
  localStorage: {
    getItem(key) { return chatValues.has(key) ? chatValues.get(key) : null; },
    setItem(key, value) { chatValues.set(key, String(value)); },
    removeItem(key) { chatValues.delete(key); }
  },
  location: { search: "" }, crypto: { randomUUID: () => "chat-request" },
  window: { addEventListener() {} }, document: { title: "", addEventListener() {} },
  fetch: async (url, options = {}) => {
    chatRequests.push({ url: String(url), options });
    assert.ok(String(url).endsWith("/api/v1/projects/chat-project/chat/stream"), `unexpected normal chat fetch: ${url}`);
    const chunks = [
      `event: stream_start\ndata: {"mode":"chat"}\n\n`,
      `event: token_delta\ndata: {"text":"普通回复"}\n\n`,
      `event: stream_end\ndata: {"status":"COMPLETED"}\n\n`
    ];
    return { ok: true, status: 200, body: { getReader() { return { async read() { return chunks.length ? { done: false, value: new TextEncoder().encode(chunks.shift()) } : { done: true }; } }; } } };
  }
};
chatContext.globalThis = chatContext;
runBridge(source, chatContext, "frontend-bridge-chat-mode.js");
await chatContext.__AIWRITER_BACKEND__.invoke("chat_stream", {
  mode: "chat", bookId: "chat-project", sessionId: "chat-session", requestId: "chat-request", userMessageId: "chat-user", promptKey: "prompt_scene_polish", message: "请帮我看这一段", onEvent: { onmessage(event) { chatEvents.push(event); } }
});
assert.equal(chatRequests.length, 1, "normal chat should make one streaming request");
assert.equal(JSON.parse(chatRequests[0].options.body).promptKey, "prompt_scene_polish");
assert.ok(chatEvents.some((event) => event.type === "delta" && event.text === "普通回复"));
assert.ok(chatEvents.some((event) => event.type === "done" && event.full === "普通回复"));

const skillAssetPath = "references/写前必读清单.md";
const skillAssetContent = "写作前先核对上一章结尾与本章开头。";
const skillResourceValues = new Map([
  ["aiwriter.accessToken", "skill-resource-token"],
  ["aiwriter.client.settings", JSON.stringify({ active_channel: "skill-test-model", default_model: "skill-test-model", channels: JSON.stringify([{ id: "skill-test-model", builtin: true, model: "skill-test-model" }]) })]
]);
const skillResourceRequests = [];
const skillResourceCompletions = [];
let skillResourceRound = 0;
const skillResourceNative = {
  invoke(command) {
    if (command === "app_environment") return Promise.resolve({ app_version: "2.2.0", platform: "windows", data_dir: "" });
    if (command === "local_secret_get") return Promise.resolve(null);
    if (command === "local_session_append") return Promise.resolve();
    return Promise.reject(new Error(`unexpected skill resource command: ${command}`));
  }
};
const skillResourceContext = {
  console, URLSearchParams, TextDecoder, setTimeout, clearTimeout, setInterval() { return 1; }, URL,
  localStorage: {
    getItem(key) { return skillResourceValues.has(key) ? skillResourceValues.get(key) : null; },
    setItem(key, value) { skillResourceValues.set(key, String(value)); },
    removeItem(key) { skillResourceValues.delete(key); }
  },
  location: { search: "" }, crypto: { randomUUID: () => "skill-resource-request" },
  document: { title: "", addEventListener() {} },
  window: { __TAURI_INTERNALS__: skillResourceNative, __TAURI_EVENT_PLUGIN_INTERNALS__: {}, addEventListener() {}, dispatchEvent() {} },
  fetch: async (url, options = {}) => {
    const address = String(url);
    skillResourceRequests.push({ url: address, options });
    if (address.endsWith("/api/v1/skills")) return { ok: true, status: 200, async text() { return JSON.stringify([{ id: "skill-web-novel", skillName: "web_novel_method", name: "网文创作完整方法论", description: "创作参考", enabled: true }]); } };
    if (address.endsWith("/api/v1/skills/web_novel_method")) return { ok: true, status: 200, async text() { return JSON.stringify({ skillName: "web_novel_method", title: "网文创作完整方法论", promptTemplate: "每次写章节前必须读取 references/写前必读清单.md。", assets: [{ relativePath: skillAssetPath, assetType: "REFERENCE", mimeType: "text/plain", byteSize: skillAssetContent.length, sha256: "asset-hash", isText: true }] }); } };
    if (address.includes("/api/v1/skills/web_novel_method/assets/content?")) return { ok: true, status: 200, async text() { return JSON.stringify({ skillName: "web_novel_method", relativePath: skillAssetPath, mimeType: "text/plain", byteSize: skillAssetContent.length, sha256: "asset-hash", isText: true, content: skillAssetContent }); } };
    if (address.endsWith("/api/v1/llm/proxy/complete")) {
      const completion = JSON.parse(options.body);
      skillResourceCompletions.push(completion);
      skillResourceRound += 1;
      const value = skillResourceRound === 1
        ? { content: "", toolCalls: [{ id: "read-skill-reference", function: { name: "load_skill_asset", arguments: JSON.stringify({ skillName: "web_novel_method", relativePath: skillAssetPath }) } }] }
        : { content: "已按参考清单完成", toolCalls: [] };
      return { ok: true, status: 200, async text() { return JSON.stringify(value); } };
    }
    return { ok: false, status: 404, async text() { return JSON.stringify({ message: `unexpected request ${address}` }); } };
  }
};
skillResourceContext.globalThis = skillResourceContext;
Object.defineProperty(skillResourceContext, "__TAURI_INTERNALS__", { configurable: false, enumerable: true, value: skillResourceNative, writable: false });
runBridge(source, skillResourceContext, "frontend-bridge-skill-assets.js");
await new Promise((resolve) => setImmediate(resolve));
await skillResourceContext.__AIWRITER_BACKEND__.invoke("chat_stream", { bookId: "book-local", message: "继续写这一章", skills: ["web_novel_method"], onEvent: { onmessage() {} } });
assert.equal(skillResourceRound, 2, "the Agent should fetch a referenced Skill asset and continue its turn");
assert.ok(skillResourceCompletions[0].tools.some((tool) => tool.function.name === "load_skill_asset"), "the local Agent tool list should expose Skill asset loading");
assert.ok(skillResourceCompletions[0].messages.some((message) => message.role === "system" && message.content.includes(skillAssetPath)), "the loaded Skill should advertise its available relative assets");
assert.ok(skillResourceCompletions[1].messages.some((message) => message.role === "tool" && message.content.includes(skillAssetContent)), "the fetched reference content should be returned to the model");
const skillAssetRequest = skillResourceRequests.find((request) => request.url.includes("/assets/content?"));
assert.ok(skillAssetRequest?.url.includes(encodeURIComponent(skillAssetPath)), "Unicode Skill asset paths should be URL encoded");
assert.equal(skillAssetRequest.options.headers.Authorization, "Bearer skill-resource-token");

const localFlowValues = new Map([
  ["aiwriter.client.settings", JSON.stringify({ active_channel: "local-openai", default_model: "flow-model", channels: JSON.stringify([{ id: "local-openai", providerId: "openai", label: "OpenAI local fixture", baseUrl: "http://localhost:1234/v1", models: ["flow-model"], model: "flow-model", builtin: false }]) })],
  ["aiwriter.local.files.flow-local", JSON.stringify({ "世界观/人物.md": { content: "阵营：中立", revision: 1 } })]
]);
const localFlowFiles = new Map([["世界观/人物.md", { content: "阵营：中立", modifiedAt: "10", size: 15 }]]);
const localFlowCalls = [];
const localFlowConfirmations = [true, false];
let localFlowRound = 0;
const localFlowNative = {
  invoke(command, args = {}) {
    localFlowCalls.push({ command, args });
    if (command === "app_environment") return Promise.resolve({ app_version: "2.2.0", platform: "windows", data_dir: "" });
    if (command === "get_book_access") return Promise.resolve({ full: true, revision: 0 });
    if (command === "local_secret_get") return Promise.resolve(null);
    if (command === "local_library_snapshot") return Promise.resolve(Array.from(localFlowFiles, ([path, file]) => ({ path, modifiedAt: file.modifiedAt, size: file.size })));
    if (command === "local_library_read") {
      const file = localFlowFiles.get(args.path);
      return file ? Promise.resolve({ ...file }) : Promise.reject(new Error("file missing"));
    }
    if (command === "local_library_write") {
      const current = localFlowFiles.get(args.path);
      if (!current || current.modifiedAt !== args.expectedModifiedAt) return Promise.reject(new Error("file revision mismatch"));
      const next = { content: args.content, modifiedAt: String(Number(current.modifiedAt) + 1), size: args.content.length };
      localFlowFiles.set(args.path, next);
      localFlowValues.set("aiwriter.local.files.flow-local", JSON.stringify({ "世界观/人物.md": { content: next.content, revision: Number(next.modifiedAt) } }));
      return Promise.resolve(next);
    }
    return Promise.reject(new Error(`unexpected local Agent flow command: ${command}`));
  }
};
const localFlowContext = {
  console, URLSearchParams, TextDecoder, TextEncoder, setTimeout, clearTimeout, setInterval() { return 1; }, URL, crypto: webcrypto,
  localStorage: {
    getItem(key) { return localFlowValues.has(key) ? localFlowValues.get(key) : null; },
    setItem(key, value) { localFlowValues.set(key, String(value)); },
    removeItem(key) { localFlowValues.delete(key); }
  },
  location: { search: "" }, document: { title: "", addEventListener() {} }, CustomEvent: class { constructor(type) { this.type = type; } },
  window: { __TAURI_INTERNALS__: localFlowNative, __TAURI_EVENT_PLUGIN_INTERNALS__: {}, addEventListener() {}, dispatchEvent() {}, confirm() { return localFlowConfirmations.shift() ?? false; } },
  fetch: async (url, options = {}) => {
    assert.equal(String(url), "http://localhost:1234/v1/chat/completions", `unexpected local Agent flow request: ${url}`);
    const completion = JSON.parse(options.body);
    localFlowRound += 1;
    const result = localFlowRound === 1 || localFlowRound === 4
      ? { content: "准备修改", tool_calls: [{ id: `local-tool-${localFlowRound}`, function: { name: localFlowRound === 1 ? "read_files" : "patch_file_content", arguments: JSON.stringify(localFlowRound === 1 ? { filePaths: ["世界观/人物.md"] } : { path: "世界观/人物.md", searchBlock: "阵营：中立", replaceBlock: "阵营：旅行者盟友" }) } }] }
      : localFlowRound === 2
        ? { content: "准备写入", tool_calls: [{ id: "local-tool-patch", function: { name: "patch_file_content", arguments: JSON.stringify({ path: "世界观/人物.md", searchBlock: "阵营：中立", replaceBlock: "阵营：旅行者盟友" }) } }] }
        : { content: localFlowRound === 3 ? "本地修改完成" : "拒绝后未写入", tool_calls: [] };
    return { ok: true, status: 200, async json() { return { model: "flow-model", choices: [{ message: result }], usage: { prompt_tokens: 20, completion_tokens: 8 } }; } };
  }
};
localFlowContext.globalThis = localFlowContext;
Object.defineProperty(localFlowContext, "__TAURI_INTERNALS__", { configurable: false, enumerable: true, value: localFlowNative, writable: false });
runBridge(source, localFlowContext, "frontend-bridge-agent-local-flow.js");
const localFlowInvoke = localFlowContext.__AIWRITER_BACKEND__.invoke;
const localFlowEvents = [];
const localFlowRunId = "local-agent-flow-run";
await localFlowInvoke("chat_stream", { mode: "agent", bookId: "flow-local", requestId: localFlowRunId, message: "修改世界观/人物.md 并保存", onEvent: { onmessage(event) { localFlowEvents.push(event); } } });
assert.equal(localFlowFiles.get("世界观/人物.md").content, "阵营：旅行者盟友", "confirmed local Agent writes should reach the native file bridge");
assert.ok(localFlowEvents.some((event) => event.type === "plan_created"), "the local flow should emit a generated plan");
const localFlowPlan = JSON.parse(localFlowValues.get("aiwriter.agent.plan.flow-local"));
assert.equal(localFlowPlan.steps.find((step) => step.action === "WRITE_FILE").status, "COMPLETED", "the local plan should record its confirmed write step");
assert.equal(JSON.parse(localFlowValues.get("aiwriter.agent.runs.flow-local" )).find((run) => run.runId === localFlowRunId).status, "COMPLETED", "the local run should persist its final checkpoint");
const localFlowRecords = JSON.parse(localFlowValues.get("aiwriter.agent.records.flow-local"));
assert.ok(localFlowRecords.some((item) => item.type === "trace" && item.eventType === "TOOL_COMPLETED"), "the local flow should record tool traces");
assert.ok(localFlowRecords.filter((item) => item.type === "usage").every((item) => item.provider === "openai"), "custom provider usage should retain its canonical provider ID");
await localFlowInvoke("chat_stream", { mode: "agent", bookId: "flow-local", requestId: "local-agent-declined-run", message: "修改世界观/人物.md 并保存", onEvent: { onmessage() {} } });
assert.equal(localFlowFiles.get("世界观/人物.md").content, "阵营：旅行者盟友", "declining local write confirmation should leave the file unchanged");
assert.equal(localFlowConfirmations.length, 0);
await localFlowInvoke("agent_evaluation", { bookId: "flow-local", requestId: localFlowRunId, runId: localFlowRunId, metric: "USER_ACCEPTED" });
const localFlowReplay = await localFlowInvoke("agent_evaluation_replay", { bookId: "flow-local", requestId: localFlowRunId, limit: 100 });
assert.ok(localFlowReplay.trace.length > 0 && localFlowReplay.usage.length > 0 && localFlowReplay.evaluations.length === 1 && localFlowReplay.checkpoints.length > 0, "local replay should combine trace, usage, evaluation, and checkpoint data");

const remoteFlowRunId = "123e4567-e89b-42d3-a456-426614174001";
const remoteDeniedRunId = "123e4567-e89b-42d3-a456-426614174002";
const remoteFlowPlanId = "123e4567-e89b-42d3-a456-426614174003";
const remoteDeniedPlanId = "123e4567-e89b-42d3-a456-426614174004";
const remoteFlowValues = new Map([
  ["aiwriter.accessToken", "remote-flow-token"],
  ["aiwriter.remoteProjectIds", JSON.stringify(["flow-remote"])],
  ["aiwriter.client.settings", JSON.stringify({ active_channel: "remote-builtin", default_model: "flow-builtin", channels: JSON.stringify([{ id: "remote-builtin", providerId: "builtin", label: "Built-in fixture", models: ["flow-builtin"], model: "flow-builtin", builtin: true }]) })],
  ["aiwriter.local.files.flow-remote", JSON.stringify({ "世界观/人物.md": { content: "阵营：中立", revision: 1 } })]
]);
const remoteFlowRequests = [];
const remoteFlowUsages = [];
const remoteFlowTraces = [];
const remoteFlowEvaluations = [];
let remoteFlowRound = 0;
let remotePlanCount = 0;
let denyRemotePolicy = false;
const remotePlan = (id) => ({ id, status: "READY", intent: "FILE_EDIT", goal: "修改设定", steps: [
  { step_index: 0, action: "INTENT", title: "识别目标", status: "PENDING" },
  { step_index: 1, action: "READ_CONTEXT", title: "读取上下文", status: "PENDING" },
  { step_index: 2, action: "GENERATE", title: "生成内容", status: "PENDING" },
  { step_index: 3, action: "WRITE_FILE", title: "确认后修改", status: "PENDING", requires_confirmation: true },
  { step_index: 4, action: "VALIDATE", title: "质量检查", status: "PENDING" }
] });
const remoteFlowContext = {
  console, URLSearchParams, TextDecoder, TextEncoder, setTimeout, clearTimeout, setInterval() { return 1; }, URL, crypto: webcrypto,
  localStorage: {
    getItem(key) { return remoteFlowValues.has(key) ? remoteFlowValues.get(key) : null; },
    setItem(key, value) { remoteFlowValues.set(key, String(value)); },
    removeItem(key) { remoteFlowValues.delete(key); }
  },
  location: { search: "?backend=1" }, document: { title: "", addEventListener() {} }, CustomEvent: class { constructor(type) { this.type = type; } },
  window: { addEventListener() {}, dispatchEvent() {}, confirm() { return true; } },
  fetch: async (url, options = {}) => {
    const address = String(url), method = options.method || "GET";
    remoteFlowRequests.push({ url: address, options });
    let value = {};
    if (address.endsWith("/api/v1/llm/proxy/complete")) {
      remoteFlowRound += 1;
      const result = remoteFlowRound === 1 || remoteFlowRound === 4
        ? { content: "准备读取", toolCalls: [{ id: `remote-read-${remoteFlowRound}`, function: { name: "read_files", arguments: JSON.stringify({ filePaths: ["世界观/人物.md"] }) } }] }
        : remoteFlowRound === 2 || remoteFlowRound === 5
          ? { content: "准备修改", toolCalls: [{ id: `remote-patch-${remoteFlowRound}`, function: { name: "patch_file_content", arguments: JSON.stringify({ path: "世界观/人物.md", searchBlock: "阵营：中立", replaceBlock: "阵营：旅行者盟友" }) } }] }
          : { content: "远端流程结束", toolCalls: [] };
      value = { model: "flow-builtin", content: result.content, toolCalls: result.toolCalls, usage: { inputTokens: 20, outputTokens: 8 } };
    } else if (address.endsWith("/agent/plans") && method === "POST") {
      remotePlanCount += 1;
      value = remotePlan(remotePlanCount === 1 ? remoteFlowPlanId : remoteDeniedPlanId);
    } else if (address.includes("/agent/policy/check") && method === "POST") {
      const request = JSON.parse(options.body);
      if (request.tool === "read_files") value = { allowed: true, code: "ALLOWED", requiresConfirmation: false, message: "" };
      else if (denyRemotePolicy) return { ok: false, status: 503, async text() { return JSON.stringify({ code: "POLICY_DOWN", message: "fixture outage" }); } };
      else value = request.confirmed
        ? { allowed: true, code: "ALLOWED", requiresConfirmation: false, message: "" }
        : { allowed: false, code: "CONFIRMATION_REQUIRED", requiresConfirmation: true, message: "confirm" };
    } else if (address.endsWith("/agent/usage") && method === "POST") {
      const usage = JSON.parse(options.body); remoteFlowUsages.push(usage); value = {};
    } else if (address.endsWith("/agent/trace") && method === "POST") {
      remoteFlowTraces.push(JSON.parse(options.body)); value = {};
    } else if (address.endsWith("/agent/evaluation") && method === "POST") {
      remoteFlowEvaluations.push(JSON.parse(options.body)); value = {};
    } else if (address.includes("/agent/evaluation/") && address.endsWith("/replay?limit=100")) {
      value = { trace: remoteFlowTraces, usage: remoteFlowUsages, evaluations: remoteFlowEvaluations, checkpoints: [] };
    }
    return { ok: true, status: 200, async text() { return JSON.stringify(value); } };
  }
};
remoteFlowContext.globalThis = remoteFlowContext;
runBridge(source, remoteFlowContext, "frontend-bridge-agent-remote-flow.js");
const remoteFlowInvoke = remoteFlowContext.__AIWRITER_BACKEND__.invoke;
await remoteFlowInvoke("chat_stream", { mode: "agent", bookId: "flow-remote", requestId: remoteFlowRunId, message: "修改世界观/人物.md 并保存", onEvent: { onmessage() {} } });
assert.equal(JSON.parse(remoteFlowValues.get("aiwriter.local.files.flow-remote"))["世界观/人物.md"].content, "阵营：旅行者盟友", "confirmed remote policy should allow the local file bridge write");
const batchPolicyRequest = remoteFlowRequests.map((request) => ({ ...request, body: request.options.body ? JSON.parse(request.options.body) : null })).find((request) => request.url.endsWith("/agent/policy/check") && request.body.tool === "read_files");
assert.deepEqual(batchPolicyRequest.body.paths, ["世界观/人物.md"], "remote policy checks should receive every batch read path");
assert.ok(remoteFlowRequests.some((request) => request.url.endsWith(`/agent/plans/${remoteFlowPlanId}/steps/3`) && JSON.parse(request.options.body).status === "COMPLETED"), "remote plan should record its confirmed write step");
assert.ok(remoteFlowRequests.some((request) => request.url.endsWith(`/agent/runs/${remoteFlowRunId}/checkpoint`)), "remote run should persist checkpoints");
assert.ok(remoteFlowUsages.length > 0 && remoteFlowUsages.every((usage) => usage.provider === "builtin"), "built-in provider usage should retain its canonical provider ID");
assert.ok(remoteFlowTraces.some((trace) => trace.eventType === "TOOL_COMPLETED"), "remote flow should persist tool traces");
await remoteFlowInvoke("agent_evaluation", { bookId: "flow-remote", requestId: remoteFlowRunId, runId: remoteFlowRunId, metric: "USER_ACCEPTED" });
const remoteFlowReplay = await remoteFlowInvoke("agent_evaluation_replay", { bookId: "flow-remote", requestId: remoteFlowRunId, limit: 100 });
assert.ok(remoteFlowReplay.trace.length > 0 && remoteFlowReplay.usage.length > 0 && remoteFlowReplay.evaluations.length === 1, "remote replay should return trace, usage, and evaluation records");

denyRemotePolicy = true;
const contentBeforePolicyFailure = JSON.parse(remoteFlowValues.get("aiwriter.local.files.flow-remote"))["世界观/人物.md"].content;
await remoteFlowInvoke("chat_stream", { mode: "agent", bookId: "flow-remote", requestId: remoteDeniedRunId, message: "修改世界观/人物.md 并保存", onEvent: { onmessage() {} } });
assert.equal(JSON.parse(remoteFlowValues.get("aiwriter.local.files.flow-remote"))["世界观/人物.md"].content, contentBeforePolicyFailure, "policy service errors should block the remote file write");

const inlineValues = new Map([
  ["aiwriter.accessToken", "inline-test-token"],
  ["aiwriter.local.skills", JSON.stringify([{ id: "stylist-skill", name: "自然表达", skillName: "natural_style", promptTemplate: "少用套话，长短句交替。", enabled: true }])],
]);
const inlineRequests = [];
let inlineOutput = "修改结果";
let inlineHttpError = false;
let inlineCancelPending = false;
let cancelReadStartedResolve;
const cancelReadStarted = new Promise((resolve) => { cancelReadStartedResolve = resolve; });
let inlineUuid = 0;
function inlineSseResponse(frames) {
  const chunks = frames.map((frame) => new TextEncoder().encode(`event: ${frame.event}\ndata: ${JSON.stringify(frame.data)}\n\n`));
  return {
    ok: true,
    status: 200,
    body: { getReader() { return { async read() { return chunks.length ? { done: false, value: chunks.shift() } : { done: true }; } }; } },
  };
}
function inlineOpenAiSseResponse(text) {
  return inlineSseResponse([{ event: "message", data: { choices: [{ delta: { content: text } }] } }]);
}
const inlineContext = {
  console, URLSearchParams, TextDecoder, TextEncoder, AbortController, DOMException, setTimeout, clearTimeout, URL,
  localStorage: {
    getItem(key) { return inlineValues.has(key) ? inlineValues.get(key) : null; },
    setItem(key, value) { inlineValues.set(key, String(value)); },
    removeItem(key) { inlineValues.delete(key); }
  },
  location: { search: "" },
  crypto: { randomUUID() { return `123e4567-e89b-42d3-a456-${String(inlineUuid++).padStart(12, "0")}`; } },
  window: { addEventListener() {} },
  document: { title: "", addEventListener() {} },
  fetch: async (url, options = {}) => {
    const address = String(url);
    inlineRequests.push({ url: address, options: { ...options, headers: { ...(options.headers || {}) } } });
    if (address.endsWith("/api/v1/llm/proxy/stream")) {
      if (inlineHttpError) return { ok: false, status: 503, async text() { return JSON.stringify({ message: "模型服务暂不可用" }); } };
      if (inlineCancelPending) {
        return {
          ok: true,
          status: 200,
          body: { getReader() { return { read() { cancelReadStartedResolve(); return new Promise((resolve, reject) => options.signal.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), { once: true })); } }; } },
        };
      }
      return inlineSseResponse([
        { event: "token_delta", data: { text: "修改" } },
        { event: "token_delta", data: { text: "结果" } },
        { event: "stream_end", data: { usage: { inputTokens: 20, outputTokens: 6, chargedPoints: 2, model: "inline-model", multiplier: 1, usageSource: "PROVIDER" } } },
      ]);
    }
    if (address.endsWith("/api/v1/entitlements/custom-model/access")) return { ok: true, status: 200, async text() { return "{}"; } };
    if (address.endsWith("/api/v1/skills")) return { ok: true, status: 200, async text() { return JSON.stringify([{ id: "123e4567-e89b-42d3-a456-426614174000", skillName: "server_style", instructions: "减少套路化句式，贴合人物口吻。", enabled: true }]); } };
    if (address.endsWith("/api/v1/skills/server_style")) return { ok: true, status: 200, async text() { return JSON.stringify({ skillName: "server_style", instructions: "减少套路化句式，贴合人物口吻。" }); } };
    if (address.endsWith("/api/v1/skills/natural_style")) return { ok: false, status: 404, async text() { return JSON.stringify({ message: "skill not found" }); } };
    if (address.endsWith("/chat/completions")) return inlineOpenAiSseResponse(inlineOutput);
    return { ok: false, status: 404, async text() { return JSON.stringify({ message: `unexpected inline request ${address}` }); } };
  }
};
inlineContext.globalThis = inlineContext;
runBridge(source, inlineContext, "frontend-bridge-inline-editor.js");
const inlineInvoke = inlineContext.__AIWRITER_BACKEND__.invoke;
function setInlineSettings(channel, extra = {}) {
  inlineValues.set("aiwriter.client.settings", JSON.stringify({
    active_channel: channel.id,
    default_model: channel.model,
    channels: JSON.stringify([channel]),
    ...extra,
  }));
}
function inlineEvents() {
  const events = [];
  return { events, onEvent: { onmessage(event) { events.push(event); } } };
}
const inlineBuiltin = { id: "inline-builtin", builtin: true, model: "inline-model", modelPreferences: { "inline-model": { reasoningMode: "high" } } };
setInlineSettings(inlineBuiltin, { "book_humanize__book-inline": "official:deep" });
const inlineCases = [
  ["rewrite", "", "改写"], ["expand", "", "扩写"], ["condense", "", "缩写"],
  ["polish", "", "润色"], ["scene", "", "场景"],
  ["tone", "更紧张", "更紧张"], ["tone", "更轻松", "更轻松"], ["tone", "更暗黑", "更暗黑"],
  ["tone", "更热血", "更热血"], ["tone", "更细腻", "更细腻"], ["tone", "更冷峻", "更冷峻"],
  ["custom", "更口语并保留原意", "更口语并保留原意"], ["deai", "", "深度调整表达"]
];
for (const [mode, instruction, expectedInstruction] of inlineCases) {
  const collected = inlineEvents();
  const priorCount = inlineRequests.length;
  await inlineInvoke("inline_chat", {
    requestId: `inline-${mode}-${instruction || "default"}`,
    bookId: "book-inline",
    mode,
    instruction,
    selection: "选区原文",
    docContext: "本章发生在雨夜。",
    beforeContext: "上文片段",
    afterContext: "下文片段",
    onEvent: collected.onEvent,
  });
  const proxyRequest = inlineRequests.slice(priorCount).find((request) => request.url.endsWith("/api/v1/llm/proxy/stream"));
  assert.ok(proxyRequest, `${mode} should use the built-in streaming model proxy`);
  assert.match(proxyRequest.options.headers["X-Request-ID"], /^[0-9a-f-]{36}$/i);
  assert.equal(proxyRequest.options.headers.Authorization, "Bearer inline-test-token");
  const body = JSON.parse(proxyRequest.options.body);
  assert.equal(body.model, "inline-model");
  assert.equal(body.reasoningMode, "high");
  assert.ok(body.maxOutputTokens >= 4096 && body.maxOutputTokens <= 64000);
  assert.equal(body.messages.length, 2);
  assert.match(body.messages[0].content, /只输出修改后的选区文本/);
  const userPayload = JSON.parse(body.messages[1].content);
  assert.equal(userPayload.selectedText, "选区原文");
  assert.equal(userPayload.documentContext, "本章发生在雨夜。");
  assert.equal(userPayload.beforeContext, "上文片段");
  assert.equal(userPayload.afterContext, "下文片段");
  assert.ok(userPayload.instruction.includes(expectedInstruction), `${mode} should map to its operation prompt`);
  assert.ok(collected.events.some((event) => event.type === "delta" && event.text === "修改"));
  assert.ok(collected.events.some((event) => event.type === "done" && event.full === "修改结果"));
  if (mode === "deai") assert.ok(userPayload.instruction.includes("深度调整表达"), "de-AI should use the book-level strategy when no one-off override is supplied");
}

setInlineSettings(inlineBuiltin);
inlineValues.set("aiwriter.client.settings", JSON.stringify({
  active_channel: inlineBuiltin.id,
  default_model: inlineBuiltin.model,
  channels: JSON.stringify([inlineBuiltin]),
  "book_humanize__book-inline": "skill:stylist-skill",
}));
const skillEvents = inlineEvents();
const skillStart = inlineRequests.length;
await inlineInvoke("inline_chat", { requestId: "inline-skill", bookId: "book-inline", mode: "deai", selection: "选区原文", onEvent: skillEvents.onEvent });
const skillPromptRequest = inlineRequests.find((request, index) => index >= skillStart && request.url.endsWith("/api/v1/llm/proxy/stream"));
assert.ok(skillPromptRequest, "installed humanize Skills should use the configured model stream");
assert.ok(JSON.parse(skillPromptRequest.options.body).messages[1].content.includes("少用套话，长短句交替。"), "selected humanize Skill instructions should be included in the request");

const standardEvents = inlineEvents();
await inlineInvoke("inline_chat", { requestId: "inline-standard", bookId: "book-inline", mode: "deai", humanizeOverride: "official:standard", selection: "选区原文", onEvent: standardEvents.onEvent });
const standardRequest = inlineRequests.filter((request) => request.url.endsWith("/api/v1/llm/proxy/stream")).at(-1);
assert.ok(JSON.parse(standardRequest.options.body).messages[1].content.includes("降低模板化表达"), "the standard humanize strategy should be selectable for one request");

const serverSkillEvents = inlineEvents();
await inlineInvoke("inline_chat", { requestId: "inline-server-skill", bookId: "book-inline", mode: "deai", humanizeOverride: "skill:123e4567-e89b-42d3-a456-426614174000", selection: "选区原文", onEvent: serverSkillEvents.onEvent });
const serverSkillRequest = inlineRequests.filter((request) => request.url.endsWith("/api/v1/llm/proxy/stream")).at(-1);
assert.ok(JSON.parse(serverSkillRequest.options.body).messages[1].content.includes("减少套路化句式，贴合人物口吻。"), "server-installed humanize Skills should resolve UUIDs to their Skill prompt");

const customChannel = {
  id: "inline-custom", builtin: false, model: "custom-model", baseUrl: "https://provider.example/v1",
  modelPreferences: { "custom-model": { reasoning: { mode: "high", adapter: "generic" } } },
};
setInlineSettings(customChannel);
inlineValues.set("aiwriter.secret.provider.inline-custom.apiKey", "custom-inline-key");
inlineOutput = "自定义通道结果";
const customStart = inlineRequests.length;
const customEvents = inlineEvents();
await inlineInvoke("inline_chat", { requestId: "inline-custom-request", bookId: "book-inline", mode: "rewrite", selection: "远程选区", onEvent: customEvents.onEvent });
const customRequest = inlineRequests.slice(customStart).find((request) => request.url.endsWith("/chat/completions"));
assert.ok(customRequest, "custom channels should use their OpenAI-compatible endpoint");
assert.equal(customRequest.options.headers.Authorization, "Bearer custom-inline-key");
assert.equal(JSON.parse(customRequest.options.body).reasoning_effort, "high");
assert.ok(customEvents.events.some((event) => event.type === "done" && event.full === "自定义通道结果"));

const localChannel = { id: "inline-local", builtin: false, model: "local-model", baseUrl: "http://127.0.0.1:11434/v1" };
setInlineSettings(localChannel);
inlineOutput = "本地通道结果";
const localStart = inlineRequests.length;
const localEvents = inlineEvents();
await inlineInvoke("inline_chat", { requestId: "inline-local-request", bookId: "book-inline", mode: "polish", selection: "本地选区", onEvent: localEvents.onEvent });
const localRequest = inlineRequests.slice(localStart).find((request) => request.url.endsWith("/chat/completions"));
assert.ok(localRequest, "local channels should use their OpenAI-compatible endpoint");
assert.equal(localRequest.options.headers.Authorization, undefined, "local channels should work without an API key");
assert.equal(inlineRequests.slice(localStart).some((request) => request.url.endsWith("/api/v1/entitlements/custom-model/access")), false, "local channels should not request custom-model entitlement");
assert.ok(localEvents.events.some((event) => event.type === "done" && event.full === "本地通道结果"));

setInlineSettings(customChannel);
const customOversizeStart = inlineRequests.length;
const customOversizeEvents = inlineEvents();
await inlineInvoke("inline_chat", { requestId: "inline-custom-oversize", bookId: "book-inline", mode: "rewrite", selection: "x".repeat(1_900_001), onEvent: customOversizeEvents.onEvent });
assert.equal(inlineRequests.length, customOversizeStart, "oversize custom-provider prompts should also be rejected before network access");
assert.ok(customOversizeEvents.events.some((event) => event.type === "error" && /过长/.test(event.message)));

setInlineSettings(inlineBuiltin);
inlineHttpError = true;
const failedEvents = inlineEvents();
await inlineInvoke("inline_chat", { requestId: "inline-failed", bookId: "book-inline", mode: "polish", selection: "原文", onEvent: failedEvents.onEvent });
assert.ok(failedEvents.events.some((event) => event.type === "error" && event.message === "模型服务暂不可用"));
inlineHttpError = false;
const requestCountBeforeOversize = inlineRequests.length;
const oversizeEvents = inlineEvents();
await inlineInvoke("inline_chat", { requestId: "inline-oversize", bookId: "book-inline", mode: "rewrite", selection: "x".repeat(1_900_001), onEvent: oversizeEvents.onEvent });
assert.equal(inlineRequests.length, requestCountBeforeOversize, "oversize editor prompts should be rejected before network access");
assert.ok(oversizeEvents.events.some((event) => event.type === "error" && /过长/.test(event.message)));
const emptyEvents = inlineEvents();
const beforeEmptySelection = inlineRequests.length;
await inlineInvoke("inline_chat", { requestId: "inline-empty", bookId: "book-inline", mode: "rewrite", selection: "", onEvent: emptyEvents.onEvent });
assert.equal(inlineRequests.length, beforeEmptySelection, "an empty selection should be rejected before model access");
assert.ok(emptyEvents.events.some((event) => event.type === "error" && /选择/.test(event.message)));

inlineCancelPending = true;
let cancelEvents = inlineEvents();
const cancelRun = inlineInvoke("inline_chat", { requestId: "inline-cancel", bookId: "book-inline", mode: "rewrite", selection: "待取消文本", onEvent: cancelEvents.onEvent });
await cancelReadStarted;
assert.equal(await inlineInvoke("cancel_inline_chat", { requestId: "inline-cancel" }), true);
assert.equal(await cancelRun, false);
assert.ok(cancelEvents.events.some((event) => event.type === "error" && event.code === "CANCELLED"));
inlineCancelPending = false;
assert.equal(await inlineInvoke("cancel_inline_chat", { requestId: "missing-inline-request" }), false);

console.log("frontend bridge contract: ok");


