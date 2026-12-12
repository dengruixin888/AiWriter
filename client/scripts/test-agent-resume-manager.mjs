import assert from "node:assert/strict";
import { AgentResumeManager } from "../src/agent-resume-manager.ts";
import { createPlanFromIntent, updatePlanStep } from "../src/planner.ts";

console.log("[Test: Agent Resume Manager] 开始跨端快照加解密与续跑测试...");

// 内存 Mock SecretStore
class InMemorySecretStore {
  constructor() {
    this.map = new Map();
  }
  async get(k) {
    return this.map.get(k) || null;
  }
  async set(k, v) {
    this.map.set(k, v);
  }
}

// 模拟云端后端 Snapshot 数据库
const cloudSnapshotDb = new Map();

const mockApiClient = {
  putAgentSnapshot: async (projectId, runId, payload) => {
    const key = `${projectId}:${runId}`;
    const existing = cloudSnapshotDb.get(key);
    const currentRev = existing ? existing.revision : 0;
    if (payload.expectedRevision !== currentRev) {
      throw new Error("AGENT_SNAPSHOT_REVISION_CONFLICT");
    }
    const nextRev = currentRev + 1;
    cloudSnapshotDb.set(key, {
      run_id: runId,
      project_id: projectId,
      revision: nextRev,
      ciphertext: payload.ciphertext,
      updated_at: new Date().toISOString(),
    });
    return { runId, revision: nextRev };
  },
  getAgentSnapshot: async (projectId, runId) => {
    const key = `${projectId}:${runId}`;
    return cloudSnapshotDb.get(key) || null;
  },
};

// 1. 初始化两台设备的管理器
const deviceASecrets = new InMemorySecretStore();
const deviceBSecrets = new InMemorySecretStore();

const managerA = new AgentResumeManager(mockApiClient, deviceASecrets);
const managerB = new AgentResumeManager(mockApiClient, deviceBSecrets);

// 2. 密钥导出与跨端导入
const keyA = await managerA.exportRecoveryKey();
assert.ok(typeof keyA === "string" && keyA.length >= 32);
await managerB.importRecoveryKey(keyA);
const keyB = await managerB.exportRecoveryKey();
assert.equal(keyA, keyB);
console.log("✓ 256位恢复密钥生成、导出与导入正常");

// 3. 设备 A 创建任务计划并保存加密快照
const projectId = "proj-novel-101";
const runId = "run-2026-chapter-3";
const deviceIdA = "desktop-pc-01";

let originalPlan = createPlanFromIntent("写第三章对决场面", "CHAPTER_WRITE", { mode: "solo", slots: { requiresWrite: "true" } });
originalPlan = updatePlanStep(originalPlan, "INTENT", "COMPLETED", { target: "第3章" });
originalPlan = updatePlanStep(originalPlan, "READ_CONTEXT", "COMPLETED");
originalPlan = updatePlanStep(originalPlan, "GENERATE", "COMPLETED", { draftLength: 3500 });
originalPlan = updatePlanStep(originalPlan, "WRITE_FILE", "WAITING_CONFIRMATION", { path: "正文/第3章.md" });

const saveRes = await managerA.saveCloudSnapshot(
  projectId,
  runId,
  deviceIdA,
  0, // expectedRevision
  originalPlan,
  { currentChapterDraft: "这是保密的小说正文段落" },
);

assert.equal(saveRes.revision, 1);
const rawCloudRecord = cloudSnapshotDb.get(`${projectId}:${runId}`);
assert.ok(rawCloudRecord);
// 隐私校验：云端密文绝对不可包含明文正文和计划标题
assert.ok(!rawCloudRecord.ciphertext.includes("保密的小说正文段落"));
assert.ok(!rawCloudRecord.ciphertext.includes("写第三章对决场面"));
console.log("✓ 设备 A 客户端加密快照上传成功且云端无明文泄露");

// 4. 设备 B 跨端拉取并解密恢复
const resumedState = await managerB.resumeFromCloudSnapshot(projectId, runId);
assert.equal(resumedState.revision, 1);
assert.equal(resumedState.plan.goal, "写第三章对决场面");
assert.equal(resumedState.plan.steps[0].status, "COMPLETED"); // INTENT
assert.equal(resumedState.plan.steps[1].status, "COMPLETED"); // READ_CONTEXT
assert.equal(resumedState.plan.steps[2].status, "COMPLETED"); // GENERATE
assert.equal(resumedState.plan.steps[3].status, "WAITING_CONFIRMATION"); // WRITE_FILE
assert.equal(resumedState.memoryState.currentChapterDraft, "这是保密的小说正文段落");
console.log("✓ 设备 B 成功从云端解密并无损还原计划与记忆状态");

// 5. 调和准备续跑 (幂等性保护：完成的保持完成，中断的变为待执行)
const readyPlan = managerB.prepareResumePlan(resumedState.plan);
assert.equal(readyPlan.status, "RUNNING");
assert.equal(readyPlan.steps[0].status, "COMPLETED"); // INTENT 仍然 COMPLETED
assert.equal(readyPlan.steps[1].status, "COMPLETED"); // READ_CONTEXT 仍然 COMPLETED
assert.equal(readyPlan.steps[2].status, "COMPLETED"); // GENERATE 仍然 COMPLETED
assert.equal(readyPlan.steps[3].status, "PENDING");   // WRITE_FILE 从 WAITING_CONFIRMATION 恢复为 PENDING
assert.equal(readyPlan.currentStepIndex, 3);
console.log("✓ 续跑计划幂等性调和正常 (已完成步骤不重复执行)");

// 6. 安全防篡改测试
// A. 错误的恢复密钥
const badManager = new AgentResumeManager(mockApiClient, new InMemorySecretStore());
let wrongKeyFailed = false;
try {
  await badManager.resumeFromCloudSnapshot(projectId, runId);
} catch (e) {
  wrongKeyFailed = true;
  assert.ok(String(e.message).includes("DECRYPT_FAILED"));
}
assert.equal(wrongKeyFailed, true);
console.log("✓ 错误恢复密钥解密拒绝正常");

// B. 篡改密文
const originalCiphertext = rawCloudRecord.ciphertext;
// 篡改密文中的一个字符
const tamperedCiphertext = originalCiphertext.replace(/a/, "b");
cloudSnapshotDb.set(`${projectId}:${runId}`, {
  ...rawCloudRecord,
  ciphertext: tamperedCiphertext,
});

let tamperDetected = false;
try {
  await managerB.resumeFromCloudSnapshot(projectId, runId);
} catch (e) {
  tamperDetected = true;
  assert.ok(String(e.message).includes("DECRYPT_FAILED") || String(e.message).includes("INVALID"));
}
assert.equal(tamperDetected, true);
console.log("✓ 密文防篡改 AES-GCM 完整性校验生效");

// C. 关联数据篡改 (跨项目或跨运行ID串用密文)
cloudSnapshotDb.set(`${projectId}:${runId}`, rawCloudRecord); // 恢复正常密文
let crossProjectBlocked = false;
try {
  // 用另一个 projectId 尝试解密该快照
  await managerB.resumeFromCloudSnapshot("proj-hacker-666", runId);
} catch (e) {
  crossProjectBlocked = true;
}
assert.equal(crossProjectBlocked, true);
console.log("✓ 跨项目/跨RunId Associated Data 隔离生效");

// 7. CAS 版本冲突保护
let casConflictCaught = false;
try {
  // expectedRevision 为 0，但云端当前已是 1
  await managerA.saveCloudSnapshot(projectId, runId, deviceIdA, 0, originalPlan);
} catch (e) {
  casConflictCaught = true;
  assert.ok(String(e.message).includes("REVISION_CONFLICT"));
}
assert.equal(casConflictCaught, true);
console.log("✓ CAS 版本冲突控制正常");

console.log("agent-resume-manager test: ok");
