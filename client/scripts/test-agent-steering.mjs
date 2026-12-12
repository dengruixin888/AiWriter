import assert from "node:assert/strict";
import { SteeringController } from "../src/agent-steering.ts";
import { AgentOrchestrator } from "../src/agent-orchestrator.ts";

console.log("[Test: Agent Steering] 开始单元测试...");

// 1. 基本暂停与恢复状态机
const controller = new SteeringController();
assert.equal(controller.isPaused(), false);

controller.pause();
assert.equal(controller.isPaused(), true);

controller.resume();
assert.equal(controller.isPaused(), false);
console.log("✓ pause / resume 状态机正常");

// 2. 指令排队与消费
controller.steer("不要改第二章，改去检查第四章的人设");
assert.equal(controller.hasPendingInstruction(), true);

const instruction = controller.consumePendingInstruction();
assert.equal(instruction, "不要改第二章，改去检查第四章的人设");
assert.equal(controller.hasPendingInstruction(), false);
console.log("✓ steer 排队与消费正常");

// 3. 处于暂停状态时输入指示自动唤醒
controller.pause();
assert.equal(controller.isPaused(), true);
controller.steer("继续执行，但忽略战斗描写");
assert.equal(controller.isPaused(), false);
assert.equal(controller.consumePendingInstruction(), "继续执行，但忽略战斗描写");
console.log("✓ 暂停中输入指示自动唤醒正常");

// 4. 异步 waitIfPaused 等待机制与唤醒
let resumed = false;
controller.pause();
const waitPromise = controller.waitIfPaused().then(() => {
  resumed = true;
});
assert.equal(resumed, false);
controller.resume();
await waitPromise;
assert.equal(resumed, true);
console.log("✓ waitIfPaused 异步恢复正常");

// 5. 编排器集成测试：在运行中注入中途纠偏指示
const mockApi = {
  completeBuiltin: async (messages, specs) => {
    // 检查是否有纠偏指示被注入
    const hasSteeringMessage = messages.some((m) =>
      typeof m.content === "string" && m.content.includes("[用户中途实时纠偏指示]: 不要写反派死亡，改成重伤逃走")
    );
    return {
      content: hasSteeringMessage ? "反派重伤吐血，借遁符撕裂虚空遁走。" : "反派被一剑斩灭，气绝身亡。",
      toolCalls: [],
      usage: { inputTokens: 50, outputTokens: 30, chargedPoints: 1, model: "mock", multiplier: 1, usageSource: "ESTIMATED" },
    };
  },
};

const orchestrator = new AgentOrchestrator(mockApi, []);
const testSteering = new SteeringController();

// 提前注入中途纠偏指示
testSteering.steer("不要写反派死亡，改成重伤逃走");

const stream = orchestrator.orchestrate({
  bookId: "test-book",
  userMessage: "写一场主角与魔尊决战的结尾",
  steeringController: testSteering,
});

let finalResult = "";
let planReplanCount = 0;
for await (const event of stream) {
  if (event.type === "token_delta") {
    finalResult += event.text;
  }
  if (event.plan?.replanCount) {
    planReplanCount = event.plan.replanCount;
  }
}

assert.ok(finalResult.includes("重伤吐血"), "中途纠偏应改变模型最终生成内容");
assert.ok(planReplanCount > 0, "应触发动态重规划计数累加");
console.log("✓ AgentOrchestrator 编排中途纠偏与动态调整正常");

console.log("agent-steering test: ok");
