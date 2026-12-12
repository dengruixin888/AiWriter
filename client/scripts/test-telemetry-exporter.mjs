import assert from "node:assert/strict";
import { TelemetryExporter } from "../src/telemetry-exporter.ts";

const sampleEvents = [
  {
    runId: "run-00000000-0000-4000-8000-000000000001",
    requestId: "req-11111111-1111-4111-8111-111111111111",
    eventType: "MODEL_ROUND_COMPLETED",
    durationMs: 1250,
    model: "deepseek-chat",
    inputTokens: 450,
    outputTokens: 320,
    data: { prompt: "私密小说正文草稿（绝不可泄露）" }, // 必须被脱敏丢弃
  },
  {
    runId: "run-00000000-0000-4000-8000-000000000001",
    requestId: "req-22222222-2222-4222-8222-222222222222",
    eventType: "TOOL_COMPLETED",
    durationMs: 85,
    toolName: "search_world",
    data: { query: "宗门长老名单" },
  },
];

// 1. Verify OpenTelemetry spans
const spans = TelemetryExporter.toOtelSpans(sampleEvents);
assert.equal(spans.length, 2);
assert.equal(spans[0].attributes["llm.model"], "deepseek-chat");
assert.equal(spans[0].attributes["llm.tokens.input"], 450);
assert.equal(spans[0].attributes["llm.tokens.output"], 320);
assert.equal(spans[1].name, "tool:search_world");
assert.equal(spans[1].attributes["agent.tool.name"], "search_world");

// Verify Privacy: ensure prompt text is NOT in attributes
const serializedSpans = JSON.stringify(spans);
assert.ok(!serializedSpans.includes("私密小说正文草稿"));

// 2. Verify Langfuse Trace
const langfuseTrace = TelemetryExporter.toLangfuseTrace(
  "run-00000000-0000-4000-8000-000000000001",
  sampleEvents,
  { userId: "user-123", projectId: "book-456" }
);
assert.equal(langfuseTrace.id, "run-00000000-0000-4000-8000-000000000001");
assert.equal(langfuseTrace.userId, "user-123");
assert.equal(langfuseTrace.projectId, "book-456");
assert.equal(langfuseTrace.observations.length, 2);
assert.equal(langfuseTrace.observations[0].type, "GENERATION");
assert.equal(langfuseTrace.observations[0].usage?.totalTokens, 770);
assert.equal(langfuseTrace.observations[1].type, "SPAN");

// Verify Privacy in Langfuse export
const serializedLangfuse = JSON.stringify(langfuseTrace);
assert.ok(!serializedLangfuse.includes("私密小说正文草稿"));

console.log("telemetry-exporter test: ok");
