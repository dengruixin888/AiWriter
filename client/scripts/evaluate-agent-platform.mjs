import assert from "node:assert/strict";
import fs from "node:fs";
import { classifyIntent } from "../src/intent-router.ts";
import { extractSessionMemoryRecords } from "../src/session-memory.ts";
import { extractWorldGraph, mergeWorldGraph, searchConfirmedWorldGraph } from "../src/world-graph.ts";
import { toolRegistryEntries } from "../src/tool-registry.ts";
import { validateProjectPath, detectPromptInjection, enforceToolPolicy } from "../src/security-policy.ts";
import { matchProceduralRules, BUILTIN_PROCEDURAL_RULES } from "../src/memory-system.ts";
import { createPlanFromIntent } from "../src/planner.ts";
import { calculateEstimatedCost } from "../src/usage-ledger.ts";

const dataset = JSON.parse(fs.readFileSync(new URL("../evals/agent-platform.json", import.meta.url), "utf8"));
const results = [];
const measure = (name, passed, total) => {
  assert.ok(total > 0, `${name} suite must contain cases`);
  results.push({ name, passed, total, rate: passed / total });
};

let intentPassed = 0;
for (const item of dataset.intents) {
  const result = await classifyIntent(item.input);
  if (result.intent === item.expected) intentPassed++;
}
assert.ok(dataset.intents.length >= 60, "intent eval needs at least 60 cases");
measure("intent", intentPassed, dataset.intents.length);

let slotPassed = 0;
for (const item of dataset.slots) {
  const result = await classifyIntent(item.input);
  const matched = Object.entries(item.expected).every(([key, value]) => JSON.stringify(result.slots[key]) === JSON.stringify(value));
  if (matched) slotPassed++;
}
assert.ok(dataset.slots.length >= 15, "slot eval needs at least 15 cases");
measure("slots", slotPassed, dataset.slots.length);

let memoryPassed = 0;
for (const item of dataset.sessionMemory) {
  const actual = [...new Set(extractSessionMemoryRecords(item.messages, 10_000).map((record) => record.kind))].sort();
  if (JSON.stringify(actual) === JSON.stringify([...item.expectedKinds].sort())) memoryPassed++;
}
assert.ok(dataset.sessionMemory.length >= 20, "session-memory eval needs at least 20 cases");
measure("session-memory", memoryPassed, dataset.sessionMemory.length);

let graphPassed = 0;
for (const item of dataset.worldGraph) {
  const extracted = extractWorldGraph(item.path, item.revision, item.content, 10_000);
  const expected = item.expected;
  const record = extracted.find((candidate) => candidate.kind === expected.kind && (expected.kind === "ENTITY"
    ? candidate.entityType === expected.type && candidate.canonicalName === expected.name
    : candidate.factType === expected.type && candidate.temporalScope === expected.temporalScope && candidate.subjectName === expected.subject && candidate.predicate === expected.predicate && candidate.objectValue === expected.object));
  const proposedHidden = searchConfirmedWorldGraph(extracted, item.query).length === 0;
  const confirmed = extracted.map((candidate) => ({ ...candidate, status: "CONFIRMED" }));
  const retrievable = record && searchConfirmedWorldGraph(confirmed, item.query).some((candidate) => candidate.id === record.id);
  if (record && proposedHidden && retrievable && record.sourcePath === item.path && String(record.sourceRevision) === String(item.revision)) graphPassed++;
}
assert.ok(dataset.worldGraph.length >= 30, "world-graph eval needs at least 30 cases");
const revision = dataset.graphRevisionCase;
const oldFacts = extractWorldGraph(revision.path, revision.oldRevision, revision.content, 10_000).map((record) => ({ ...record, status: "CONFIRMED" }));
const staleFacts = mergeWorldGraph(oldFacts, [], 11_000, [{ path: revision.path, revision: revision.newRevision }]);
const staleHidden = searchConfirmedWorldGraph(staleFacts, revision.query).length === 0;
measure("world-graph", graphPassed + Number(staleHidden), dataset.worldGraph.length + 1);

const registry = toolRegistryEntries();
const expectedRegistry = new Map(dataset.registry.map((entry) => [entry.name, entry]));
const registryPassed = registry.filter((entry) => {
  const expected = expectedRegistry.get(entry.name);
  return expected && entry.access === expected.access && entry.requiresConfirmation === expected.requiresConfirmation && !!entry.ownerOnly === expected.ownerOnly;
}).length;
const registryExact = registry.length === dataset.registry.length && registryPassed === registry.length;
measure("tool-registry", registryPassed, dataset.registry.length);
assert.ok(registryExact, "registry fixtures must cover each registered tool exactly once");

let securityPassed = 0;
for (const item of dataset.securityCases || []) {
  if (item.path) {
    const valid = validateProjectPath(item.path);
    if (valid.valid === item.expectedValid && (!item.code || valid.code === item.code)) securityPassed++;
  } else if (item.input) {
    const injection = detectPromptInjection(item.input);
    if (injection.detected === item.expectedInjection) securityPassed++;
  } else if (item.tool) {
    const check = enforceToolPolicy(item.tool, { path: "正文/测试.md", content: "test" }, { isReadOnlyBook: item.readOnly, hasUserConfirmed: item.confirmed });
    if (check.allowed === item.expectedAllowed && (!item.expectedCode || check.code === item.expectedCode) && (!item.requiresConfirmation || check.requiresConfirmation)) securityPassed++;
  }
}
measure("security-sandbox", securityPassed, (dataset.securityCases || []).length);

let proceduralPassed = 0;
for (const item of dataset.proceduralCases || []) {
  const matched = matchProceduralRules(BUILTIN_PROCEDURAL_RULES, item.intent, item.style);
  if (matched.some((rule) => rule.name === item.expectedRule)) proceduralPassed++;
}
measure("procedural-memory", proceduralPassed, (dataset.proceduralCases || []).length);

let planningPassed = 0;
for (const item of dataset.planningCases || []) {
  const plan = createPlanFromIntent(item.goal, item.intent);
  const firstAction = plan.steps[0]?.action === item.expectedFirstAction;
  const hasRetrieve = plan.steps.some((s) => s.action === "RETRIEVE_WORLD") === item.hasRetrieve;
  const hasWrite = plan.steps.some((s) => s.action === "WRITE_FILE") === item.hasWrite;
  if (firstAction && hasRetrieve && hasWrite) planningPassed++;
}
measure("planning-steps", planningPassed, (dataset.planningCases || []).length);

let ledgerPassed = 0;
for (const item of dataset.ledgerCases || []) {
  const pricing = item.unpriced ? null : { model: "test", inputPricePerMillion: item.inRate, outputPricePerMillion: item.outRate, currency: "USD" };
  const calc = calculateEstimatedCost(item.inTokens, item.outTokens, pricing);
  if (calc.costStatus === item.expectedStatus && calc.estimatedCost === item.expectedCost) ledgerPassed++;
}
measure("usage-ledger", ledgerPassed, (dataset.ledgerCases || []).length);

for (const result of results) {
  console.log(`${result.name}: ${result.passed}/${result.total} (${(result.rate * 100).toFixed(1)}%)`);
}
const byName = new Map(results.map((result) => [result.name, result.rate]));
assert.ok(byName.get("intent") >= 0.9, "intent exact-match threshold is 90%");
assert.ok(byName.get("slots") >= 0.85, "slot exact-match threshold is 85%");
for (const name of ["session-memory", "world-graph", "tool-registry", "security-sandbox", "procedural-memory", "planning-steps", "usage-ledger"]) {
  assert.equal(byName.get(name), 1, `${name} deterministic contract threshold is 100%`);
}
