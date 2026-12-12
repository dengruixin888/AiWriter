import assert from "node:assert/strict";
import {
  ResilientLlmRouter,
  isTransientError,
  calculateBackoff,
  CircuitBreaker,
} from "../src/resilient-llm-router.ts";

console.log("[Test: Resilient LLM Router] 开始单元测试...");

// 1. isTransientError 检测
assert.equal(isTransientError(new Error("HTTP 429 Too Many Requests")), true);
assert.equal(isTransientError(new Error("503 Service Unavailable")), true);
assert.equal(isTransientError(new Error("network timeout aborted")), true);
assert.equal(isTransientError(new Error("fetch failed")), true);
assert.equal(isTransientError(new Error("401 Unauthorized")), false);
assert.equal(isTransientError(new Error("invalid_request_error: prompt too long")), false);
console.log("✓ isTransientError 检测正常");

// 2. 指数退避计算
const b0 = calculateBackoff(0, { maxRetries: 3, baseDelayMs: 100, maxDelayMs: 1000, jitterMs: 20 });
assert.ok(b0 >= 100 && b0 <= 120);
const b2 = calculateBackoff(2, { maxRetries: 3, baseDelayMs: 100, maxDelayMs: 1000, jitterMs: 20 });
assert.ok(b2 >= 400 && b2 <= 420);
console.log("✓ 退避算法与 Jitter 正常");

// 3. 断路器基础状态转移 (CLOSED -> OPEN -> HALF_OPEN -> CLOSED)
const cb = new CircuitBreaker(
  "test-model",
  { failureThreshold: 2, resetTimeoutMs: 50, halfOpenSuccessThreshold: 1 },
);
assert.equal(cb.getState(), "CLOSED");
assert.equal(cb.isCallPermitted(), true);

cb.recordFailure();
assert.equal(cb.getState(), "CLOSED");
cb.recordFailure();
assert.equal(cb.getState(), "OPEN");
assert.equal(cb.isCallPermitted(), false);

// 等待 60ms 触发 HALF_OPEN
await new Promise((r) => setTimeout(r, 60));
assert.equal(cb.getState(), "HALF_OPEN");
assert.equal(cb.isCallPermitted(), true);

cb.recordSuccess();
assert.equal(cb.getState(), "CLOSED");
assert.equal(cb.isCallPermitted(), true);
console.log("✓ 断路器状态机正常");

// 4. 重试机制测试 (第1次 429，第2次成功)
let callCount = 0;
const retryRouter = new ResilientLlmRouter({
  primaryModel: "claude-3-5-sonnet",
  retry: { maxRetries: 2, baseDelayMs: 10, maxDelayMs: 50, jitterMs: 5 },
});

const resWithRetry = await retryRouter.execute(async (model) => {
  callCount++;
  if (callCount === 1) {
    throw new Error("HTTP 429: rate limit exceeded");
  }
  return {
    content: "成功生成文本",
    toolCalls: [],
    usage: { inputTokens: 10, outputTokens: 20, chargedPoints: 3, model, multiplier: 1, usageSource: "PROVIDER" },
  };
});

assert.equal(callCount, 2);
assert.equal(resWithRetry.retriesAttempted, 1);
assert.equal(resWithRetry.isFallback, false);
assert.equal(resWithRetry.activeModel, "claude-3-5-sonnet");
assert.equal(resWithRetry.content, "成功生成文本");
console.log("✓ 暂时性错误自动退避重试正常");

// 5. 故障转移与 Fallback 测试
const fallbackEvents = [];
const fallbackRouter = new ResilientLlmRouter({
  primaryModel: "claude-3-5-sonnet",
  fallbackModels: ["deepseek-chat", "qwen-2.5-72b"],
  retry: { maxRetries: 1, baseDelayMs: 10, maxDelayMs: 50, jitterMs: 5 },
  circuitBreaker: { failureThreshold: 2, resetTimeoutMs: 1000 },
  onFallback: (evt) => fallbackEvents.push(evt),
});

const resWithFallback = await fallbackRouter.execute(async (model) => {
  if (model === "claude-3-5-sonnet") {
    throw new Error("503 Service Unavailable: Cloud outage");
  }
  return {
    content: `来自 ${model} 的回复`,
    toolCalls: [],
    usage: { inputTokens: 15, outputTokens: 25, chargedPoints: 2, model, multiplier: 1, usageSource: "PROVIDER" },
  };
});

assert.equal(resWithFallback.isFallback, true);
assert.equal(resWithFallback.originalModel, "claude-3-5-sonnet");
assert.equal(resWithFallback.activeModel, "deepseek-chat");
assert.ok(resWithFallback.content.includes("deepseek-chat"));
assert.equal(fallbackEvents.length, 1);
assert.equal(fallbackEvents[0].fromModel, "claude-3-5-sonnet");
assert.equal(fallbackEvents[0].toModel, "deepseek-chat");
console.log("✓ 主模型故障平滑降级至 Fallback 模型正常");

// 6. 全链路耗尽抛出异常
const brokenRouter = new ResilientLlmRouter({
  primaryModel: "primary",
  fallbackModels: ["secondary"],
  retry: { maxRetries: 1, baseDelayMs: 5, maxDelayMs: 10, jitterMs: 1 },
});

let failedAsExpected = false;
try {
  await brokenRouter.execute(async () => {
    throw new Error("400 Bad Request");
  });
} catch (e) {
  failedAsExpected = true;
  assert.ok(String(e.message).includes("All models exhausted"));
}
assert.equal(failedAsExpected, true);
console.log("✓ 全模型不可用熔断兜底正常");

console.log("resilient-llm-router test: ok");
