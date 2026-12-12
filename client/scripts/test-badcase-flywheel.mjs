import assert from "node:assert/strict";
import { sanitizeBadCaseText, transformBadCaseToEvalFixture } from "./export-badcase-to-eval.mjs";

console.log("[Test: BadCase Flywheel] 开始单元测试...");

// 1. PII 敏感信息脱敏测试
const rawSensitivePrompt =
  "请帮我用 sk-abcdef123456789012345678 密钥，把作者 13812345678 老师在 C:\\Users\\Author\\novel\\secret.txt 的稿件发送到 author@test.com";

const sanitized = sanitizeBadCaseText(rawSensitivePrompt);
assert.ok(!sanitized.includes("sk-abcdef"), "API Key 必须脱敏");
assert.ok(!sanitized.includes("13812345678"), "手机号必须脱敏");
assert.ok(!sanitized.includes("author@test.com"), "邮箱必须脱敏");
assert.ok(!sanitized.includes("C:\\Users"), "本地绝对路径必须脱敏");
assert.ok(sanitized.includes("<REDACTED>"), "脱敏标记必须存在");
console.log("✓ PII 敏感字段（Key/手机/邮箱/绝对路径）彻底脱敏正常");

// 2. 线上点踩样本转化为自动化评测用例
const rawFeedbackEvent = {
  runId: "run-9988-aabb-ccdd",
  userPrompt: "扩写林澈在寒潭底下的探索过程",
  feedbackCode: "WRONG_INTENT_DRAFTED",
  correctedIntent: "EXPAND",
  reason: "模型没有基于前文扩写，而是重新起草了一个新章节",
};

const evalFixture = transformBadCaseToEvalFixture(rawFeedbackEvent);
assert.ok(evalFixture.id.startsWith("flywheel-"));
assert.equal(evalFixture.input, "扩写林澈在寒潭底下的探索过程");
assert.equal(evalFixture.expected, "EXPAND");
assert.equal(evalFixture.source, "FLYWHEEL_FEEDBACK");
assert.ok(!evalFixture.originalRunId.includes("aabb-ccdd"), "RunId 应做哈希截断防反查");
console.log("✓ 线上点踩样本转化为标准化评测用例闭环正常");

console.log("badcase-flywheel test: ok");
