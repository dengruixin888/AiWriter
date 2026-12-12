import assert from "node:assert/strict";
import fs from "node:fs";
import { classifyIntent } from "../src/intent-router.ts";

const cases = JSON.parse(fs.readFileSync(new URL("../evals/agent-intelligence.json", import.meta.url), "utf8"));
const errors = [];
for (const item of cases) {
  const result = await classifyIntent(item.input);
  if (result.intent !== item.expected) errors.push({ input: item.input, expected: item.expected, actual: result.intent, confidence: result.confidence });
}
const accuracy = (cases.length - errors.length) / cases.length;
console.log(`agent-intelligence eval: ${cases.length - errors.length}/${cases.length} (${(accuracy * 100).toFixed(1)}%)`);
if (errors.length) console.table(errors);
assert.ok(accuracy >= 0.8, `intent accuracy ${(accuracy * 100).toFixed(1)}% is below the 80% regression floor`);
