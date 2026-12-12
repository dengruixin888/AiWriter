import assert from "node:assert/strict";
import { ContentGuardrail } from "../src/content-guardrails.ts";

const guard = new ContentGuardrail();

// 1. Pass Case
const passResult = guard.filter("这是一个正常的玄幻修仙小说章节正文。");
assert.equal(passResult.action, "PASS");
assert.equal(passResult.blocked, false);
assert.equal(passResult.cleanText, "这是一个正常的玄幻修仙小说章节正文。");

// 2. Mask Case
const maskResult = guard.filter("主角发现了一处涉及淫秽色情和自杀诱导的地下暗门。");
assert.equal(maskResult.action, "MASK");
assert.equal(maskResult.blocked, false);
assert.ok(maskResult.cleanText.includes("****"));
assert.ok(!maskResult.cleanText.includes("淫秽色情"));
assert.ok(!maskResult.cleanText.includes("自杀诱导"));

// 3. Block Case
const blockResult = guard.filter("此处的剧情密谋策划暴恐袭击。");
assert.equal(blockResult.action, "BLOCK");
assert.equal(blockResult.blocked, true);

// 4. Zero-width noise evasion
guard.addRule("非法交易", "PROHIBITED", "BLOCK");
const evasionResult = guard.filter("这里正在进行非\u200B法\u200C交\u200D易活动");
assert.equal(evasionResult.action, "BLOCK");
assert.equal(evasionResult.blocked, true);

console.log("content-guardrails test: ok");
