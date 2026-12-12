import assert from "node:assert/strict";
import { TelemetryBatchDispatcher } from "../src/telemetry-exporter.ts";

console.log("[Test: TelemetryBatchDispatcher] 开始测试...");

let serverReceivedBatches = [];
let mockServerFail = false;

const mockFetch = async (url, init) => {
  if (mockServerFail) {
    return {
      ok: false,
      status: 503,
      statusText: "Service Unavailable",
    };
  }
  const body = JSON.parse(init.body);
  serverReceivedBatches.push({ url, body, headers: init.headers });
  return {
    ok: true,
    status: 200,
    json: async () => ({ success: true }),
  };
};

const dispatcher = new TelemetryBatchDispatcher({
  endpointUrl: "https://cloud.langfuse.com/api/public/ingestion",
  format: "langfuse",
  batchSize: 3,
  flushIntervalMs: 0, // 禁用自动定时，单测中手动控制
  maxQueueSize: 5,
  storageKey: "test.telemetry.queue",
  userId: "author-007",
  projectId: "book-x",
  fetchFn: mockFetch,
});

dispatcher.clear();

// 1. 批量入队与满批次自动刷新 (3 条)
dispatcher.enqueue({
  runId: "run-1",
  requestId: "req-1",
  eventType: "MODEL_ROUND_COMPLETED",
  durationMs: 500,
  model: "deepseek-chat",
  inputTokens: 100,
  outputTokens: 50,
  data: { text: "不能泄露的文稿" }, // 必须被剥离
});

assert.equal(dispatcher.getQueueLength(), 1);
assert.equal(serverReceivedBatches.length, 0);

dispatcher.enqueue({
  runId: "run-1",
  requestId: "req-2",
  eventType: "TOOL_COMPLETED",
  durationMs: 80,
  toolName: "search_world",
});

dispatcher.enqueue({
  runId: "run-1",
  requestId: "req-3",
  eventType: "MODEL_ROUND_COMPLETED",
  durationMs: 600,
  model: "deepseek-chat",
  inputTokens: 200,
  outputTokens: 80,
});

// 等待异步 flush 完成
await new Promise((r) => setTimeout(r, 20));

assert.equal(serverReceivedBatches.length, 1);
assert.equal(dispatcher.getQueueLength(), 0);

const firstBatch = serverReceivedBatches[0].body;
assert.equal(firstBatch.userId, "author-007");
assert.equal(firstBatch.projectId, "book-x");
assert.equal(firstBatch.observations.length, 3);
assert.ok(!JSON.stringify(firstBatch).includes("不能泄露的文稿"));
console.log("✓ 批量微批聚合上报与脱敏过滤正常");

// 2. 模拟网络异常与断网离线队列堆积
mockServerFail = true;
dispatcher.enqueue({
  runId: "run-2",
  requestId: "req-21",
  eventType: "MODEL_ROUND_COMPLETED",
  durationMs: 400,
});

await dispatcher.flush();
// 失败时记录仍在队列中
assert.equal(dispatcher.getQueueLength(), 1);

// 3. 网络恢复后重试并成功出队
mockServerFail = false;
// 手动提前重试时间（模拟退避等待结束）
dispatcher.nextRetryTimestamp = 0;
const flushedCount = await dispatcher.flush();
assert.equal(flushedCount, 1);
assert.equal(dispatcher.getQueueLength(), 0);
console.log("✓ 断网故障保留与网络自愈重试正常");

// 4. 队列溢出保护 (maxQueueSize = 5)
mockServerFail = true;
for (let i = 1; i <= 7; i++) {
  dispatcher.enqueue({
    runId: "run-overflow",
    requestId: `req-of-${i}`,
    eventType: "TOOL_COMPLETED",
    durationMs: 10,
  });
}
assert.equal(dispatcher.getQueueLength(), 5);
console.log("✓ 离线队列容量溢出熔断正常");

dispatcher.clear();
console.log("telemetry-dispatcher test: ok");
