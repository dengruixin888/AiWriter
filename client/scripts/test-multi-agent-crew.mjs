import assert from "node:assert/strict";
import { CREW_SYSTEM_PROMPTS, buildCriticPrompt, buildEditorPrompt, parseCriticReport } from "../src/multi-agent-crew.ts";
import { createPlanFromIntent } from "../src/planner.ts";

// 1. System prompts validity
assert.ok(CREW_SYSTEM_PROMPTS.WRITER.includes("主笔"));
assert.ok(CREW_SYSTEM_PROMPTS.CRITIC.includes("审查员"));
assert.ok(CREW_SYSTEM_PROMPTS.EDITOR.includes("AI"));

// 2. Prompt construction
const criticPrompt = buildCriticPrompt("主角林渊一拳击碎了虚空", "当前设定为练气期初阶，无法碎空");
assert.ok(criticPrompt.includes("主角林渊一拳击碎了虚空"));
assert.ok(criticPrompt.includes("练气期初阶"));

// 3. Critic JSON report parser
const reportJson = JSON.stringify({
  passed: false,
  summary: "战力严重失衡",
  issues: [
    {
      severity: "CRITICAL",
      category: "POWER_SYSTEM",
      description: "练气期不可碎空，违反世界观法则",
      suggestedFix: "改为击碎了石桌",
    },
  ],
});
const parsed = parseCriticReport(reportJson);
assert.equal(parsed.passed, false);
assert.equal(parsed.issues.length, 1);
assert.equal(parsed.issues[0].severity, "CRITICAL");
assert.equal(parsed.issues[0].category, "POWER_SYSTEM");

// 4. Collaborative Plan Generation
const soloPlan = createPlanFromIntent("写一章主角潜入藏经阁", "CHAPTER_WRITE", { mode: "solo" });
const collabPlan = createPlanFromIntent("写一章主角潜入藏经阁", "CHAPTER_WRITE", { mode: "collaborative" });

assert.equal(soloPlan.steps.some((s) => s.action === "CRITIC_REVIEW"), false);
assert.equal(collabPlan.steps.some((s) => s.action === "CRITIC_REVIEW"), true);
assert.equal(collabPlan.steps.some((s) => s.action === "STYLE_EDIT"), true);

console.log("multi-agent-crew test: ok");
