import assert from "node:assert/strict";
import { createPlanFromIntent, replanPlan, updatePlanStep } from "../src/planner.ts";

console.log("[Test: Dynamic Replan] 开始单元测试...");

// 1. 创建基础计划
const initialPlan = createPlanFromIntent("续写第三章主角在黑市买药", "DRAFT");
assert.equal(initialPlan.status, "READY");
assert.equal(initialPlan.replanCount ?? 0, 0);

// 2. 模拟某步骤失败后触发 RETRY 策略
let plan = updatePlanStep(initialPlan, "GENERATE", "FAILED", {}, "NETWORK_TIMEOUT");
assert.equal(plan.steps.find((s) => s.action === "GENERATE")?.status, "FAILED");

plan = replanPlan(plan, {
  strategy: "RETRY",
  failedStepIndex: plan.steps.findIndex((s) => s.action === "GENERATE"),
  reason: "重试网络超时步骤",
});

const retriedStep = plan.steps.find((s) => s.action === "GENERATE");
assert.equal(retriedStep?.status, "PENDING");
assert.equal(retriedStep?.error, undefined);
assert.equal(plan.replanCount, 1);
assert.equal(plan.replanHistory?.length, 1);
console.log("✓ RETRY 重试策略重规划正常");

// 3. 模拟缺少世界观数据时触发 INSERT_PREREQUISITE 插入前置步骤
const oldStepCount = plan.steps.length;
plan = replanPlan(plan, {
  strategy: "INSERT_PREREQUISITE",
  failedStepIndex: plan.currentStepIndex,
  prerequisiteAction: "RETRIEVE_WORLD",
  prerequisiteTitle: "紧急补查黑市药材物价设定",
});

assert.equal(plan.steps.length, oldStepCount + 1);
const inserted = plan.steps[plan.currentStepIndex];
assert.equal(inserted.action, "RETRIEVE_WORLD");
assert.equal(inserted.title, "紧急补查黑市药材物价设定");
// 校验全部 step_index 严格连续
plan.steps.forEach((step, idx) => {
  assert.equal(step.step_index, idx, "步骤索引必须严格连续");
});
console.log("✓ INSERT_PREREQUISITE 前置步骤插入正常且索引保持连续");

// 4. 模拟跳过非关键校验 SKIP_AND_CONTINUE
const skipIndex = plan.steps.findIndex((s) => s.action === "VALIDATE");
plan = replanPlan(plan, {
  strategy: "SKIP_AND_CONTINUE",
  failedStepIndex: skipIndex,
  reason: "作者选择跳过自动文风质检",
});
assert.equal(plan.steps[skipIndex].status, "SKIPPED");
console.log("✓ SKIP_AND_CONTINUE 跳过策略正常");

// 5. 模拟用户输入指示触发 ADAPT_GOAL
plan = replanPlan(plan, {
  steeringInstruction: "改成主角发现黑市已被官府封锁",
});
assert.ok(plan.goal.includes("官府封锁"));
assert.ok(plan.replanCount >= 4);
console.log("✓ ADAPT_GOAL 目标动态演进正常");

console.log("dynamic-replan test: ok");
