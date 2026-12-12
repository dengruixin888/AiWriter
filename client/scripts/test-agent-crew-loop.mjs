import assert from "node:assert/strict";
import {
  runCollaborativeCrewPipeline,
  buildWriterRevisionPrompt,
} from "../src/multi-agent-crew.ts";

console.log("[Test: Multi-Agent Crew Loop] 开始闭环协作流测试...");

// 1. buildWriterRevisionPrompt 验证
const revPrompt = buildWriterRevisionPrompt("主角一拳碎空", [
  { severity: "CRITICAL", category: "POWER_SYSTEM", description: "练气期不可碎空", suggestedFix: "改为击碎石桌" },
]);
assert.ok(revPrompt.includes("主角一拳碎空"));
assert.ok(revPrompt.includes("练气期不可碎空"));
assert.ok(revPrompt.includes("改为击碎石桌"));
console.log("✓ buildWriterRevisionPrompt 格式正确");

// 2. 测试驳回重修闭环 (第1次初稿被驳回 -> 触发第1次重修 -> 审查通过 -> 润色定稿)
const roleTimeline = [];
const criticFeedbackList = [];
const revisionRequests = [];

const mockComplete = async (role, systemPrompt, userPrompt, round) => {
  if (role === "WRITER") {
    if (round === 0) {
      return { content: "林渊作为练气初阶弟子，怒发冲冠，一拳轰碎了无垠虚空。" };
    } else {
      // 收到重修意见后修改
      return { content: "林渊作为练气初阶弟子，一掌狠狠拍在青冈石桌上，石屑纷飞。" };
    }
  }

  if (role === "CRITIC") {
    if (userPrompt.includes("轰碎了无垠虚空")) {
      return {
        content: JSON.stringify({
          passed: false,
          summary: "战力设定严重冲突",
          issues: [
            {
              severity: "CRITICAL",
              category: "POWER_SYSTEM",
              description: "练气初阶不可碎空",
              suggestedFix: "改为拍碎石桌",
            },
          ],
        }),
      };
    } else {
      return {
        content: JSON.stringify({
          passed: true,
          summary: "战力合理，人设符合设定",
          issues: [],
        }),
      };
    }
  }

  if (role === "EDITOR") {
    return {
      content: "林渊咬紧牙关，掌力骤吐，厚重的青冈石桌面应声迸裂，碎石溅落一地。",
    };
  }

  return { content: "" };
};

const result = await runCollaborativeCrewPipeline(
  "描写林渊与反派对峙的暴怒场面",
  mockComplete,
  {
    maxRevisions: 2,
    worldContext: "修炼境界：练气、筑基、金丹。练气境肉身凡胎，仅能力发千斤。",
    onRoleStart: (role, round) => roleTimeline.push({ role, round }),
    onCriticFeedback: (review, round) => criticFeedbackList.push({ review, round }),
    onRevisionRequested: (issues, round) => revisionRequests.push({ issues, round }),
  },
);

// 验证流转时间线
assert.equal(result.revisionsCount, 1);
assert.equal(result.totalDrafts.length, 2);
assert.ok(result.finalText.includes("青冈石桌面应声迸裂"));
assert.equal(result.criticReports.length, 2);
assert.equal(result.criticReports[0].passed, false);
assert.equal(result.criticReports[1].passed, true);

// 验证角色流转顺序: WRITER(0) -> CRITIC(0) -> WRITER(1) -> CRITIC(1) -> EDITOR(1)
assert.deepEqual(roleTimeline, [
  { role: "WRITER", round: 0 },
  { role: "CRITIC", round: 0 },
  { role: "WRITER", round: 1 },
  { role: "CRITIC", round: 1 },
  { role: "EDITOR", round: 1 },
]);

assert.equal(revisionRequests.length, 1);
assert.equal(revisionRequests[0].issues[0].severity, "CRITICAL");
console.log("✓ Writer -> Critic 驳回 -> Writer 重修 -> Critic 通过 -> Editor 润色闭环正常");

// 3. 测试达到最大返工上限时安全熔断
let rejectCount = 0;
const alwaysRejectComplete = async (role) => {
  if (role === "WRITER") return { content: "草稿" };
  if (role === "CRITIC") {
    rejectCount++;
    return {
      content: JSON.stringify({
        passed: false,
        summary: "依然不合格",
        issues: [{ severity: "CRITICAL", category: "PLOT_LOGIC", description: "硬伤" }],
      }),
    };
  }
  if (role === "EDITOR") return { content: "最终兜底定稿" };
  return { content: "" };
};

const cappedResult = await runCollaborativeCrewPipeline("写大纲", alwaysRejectComplete, {
  maxRevisions: 2,
});
// 初始审查(0) + 重修1审查(1) + 重修2审查(2) = 3 次审查，达到上限退出到 Editor
assert.equal(cappedResult.revisionsCount, 2);
assert.equal(rejectCount, 3);
assert.equal(cappedResult.finalText, "最终兜底定稿");
console.log("✓ 最大返工上限熔断保护正常");

console.log("multi-agent-crew-loop test: ok");
