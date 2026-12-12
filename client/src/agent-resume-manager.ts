import type { AiWriterApiClient } from "./api-client.ts";
import type { SecretStore } from "./storage.ts";
import type { Plan, PlanStep } from "./planner.ts";
import {
  createAgentRecoveryKey,
  encryptAgentResumeSnapshot,
  decryptAgentResumeSnapshot,
} from "./agent-resume-crypto.ts";

export interface AgentSnapshotPayload {
  version: 1;
  plan: Plan;
  memoryState?: unknown;
  clientVersion: string;
  timestamp: number;
}

export interface RestoredResumeState {
  plan: Plan;
  memoryState?: unknown;
  revision: number;
  updatedAt?: string;
}

export class AgentResumeManager {
  private readonly api: AiWriterApiClient;
  private readonly secrets: SecretStore;
  private readonly keyStoreId = "aiwriter.agent.recovery_key";

  constructor(api: AiWriterApiClient, secrets: SecretStore) {
    this.api = api;
    this.secrets = secrets;
  }

  /**
   * 获取已有或生成新的 256 位恢复密钥 (Base64Url 编码)
   */
  public async getOrCreateRecoveryKey(): Promise<string> {
    const existing = await this.secrets.get(this.keyStoreId);
    if (existing && existing.trim()) {
      return existing.trim();
    }
    const newKey = createAgentRecoveryKey();
    await this.secrets.set(this.keyStoreId, newKey);
    return newKey;
  }

  /**
   * 导入跨设备恢复密钥并持久化
   */
  public async importRecoveryKey(recoveryKey: string): Promise<void> {
    const cleaned = (recoveryKey || "").trim();
    if (!cleaned || cleaned.length < 32) {
      throw new Error("INVALID_RECOVERY_KEY_FORMAT");
    }
    // 写入安全凭据存储
    await this.secrets.set(this.keyStoreId, cleaned);
  }

  /**
   * 导出恢复密钥供作者在另一台设备输入
   */
  public async exportRecoveryKey(): Promise<string> {
    return this.getOrCreateRecoveryKey();
  }

  /**
   * 设备 A: 对当前任务状态执行客户端加密并上传到云端快照
   */
  public async saveCloudSnapshot(
    projectId: string,
    runId: string,
    deviceId: string,
    expectedRevision: number,
    plan: Plan,
    memoryState?: unknown,
  ): Promise<{ runId: string; revision: number }> {
    const recoveryKey = await this.getOrCreateRecoveryKey();

    const snapshotPayload: AgentSnapshotPayload = {
      version: 1,
      plan,
      memoryState,
      clientVersion: "2.2.0",
      timestamp: Date.now(),
    };

    // 客户端加密（AES-GCM，关联数据绑定 projectId + runId）
    const ciphertext = await encryptAgentResumeSnapshot(
      snapshotPayload,
      recoveryKey,
      projectId,
      runId,
    );

    // 上传密文到云端控制面
    return this.api.putAgentSnapshot(projectId, runId, {
      deviceId,
      expectedRevision,
      ciphertext,
    });
  }

  /**
   * 设备 B: 从云端拉取密文并使用恢复密钥本地解密，恢复任务现场
   */
  public async resumeFromCloudSnapshot(
    projectId: string,
    runId: string,
    explicitRecoveryKey?: string,
  ): Promise<RestoredResumeState> {
    const recoveryKey = explicitRecoveryKey || (await this.getOrCreateRecoveryKey());
    if (!recoveryKey) {
      throw new Error("MISSING_RECOVERY_KEY");
    }

    // 从云端拉取密文
    const remote = await this.api.getAgentSnapshot(projectId, runId);
    if (!remote || !remote.ciphertext) {
      throw new Error("SNAPSHOT_NOT_FOUND");
    }

    // 客户端解密并校验 Associated Data
    let decrypted: AgentSnapshotPayload;
    try {
      decrypted = await decryptAgentResumeSnapshot<AgentSnapshotPayload>(
        remote.ciphertext,
        recoveryKey,
        projectId,
        runId,
      );
    } catch (err) {
      throw new Error(
        `AGENT_SNAPSHOT_DECRYPT_FAILED: Unable to decrypt snapshot. Check recovery key. Details: ${err}`,
      );
    }

    if (!decrypted || decrypted.version !== 1 || !decrypted.plan) {
      throw new Error("CORRUPTED_AGENT_SNAPSHOT");
    }

    return {
      plan: decrypted.plan,
      memoryState: decrypted.memoryState,
      revision: remote.revision,
      updatedAt: remote.updated_at,
    };
  }

  /**
   * 调和并准备续跑计划（保证幂等性，防止重复执行已完成的文件写操作等副作用）
   */
  public prepareResumePlan(plan: Plan): Plan {
    const steps: PlanStep[] = plan.steps.map((step) => {
      // 如果某步骤之前处于 RUNNING 或 WAITING_CONFIRMATION（说明在上台机器上执行中断），恢复为 READY/PENDING
      if (step.status === "RUNNING" || step.status === "WAITING_CONFIRMATION") {
        return {
          ...step,
          status: "PENDING",
        };
      }
      // 已 COMPLETED 的步骤保持不变，防止重复写入
      return { ...step };
    });

    const firstPendingIndex = steps.findIndex((s) => s.status === "PENDING");
    const currentStepIndex = firstPendingIndex !== -1 ? firstPendingIndex : steps.length - 1;

    return {
      ...plan,
      status: "RUNNING",
      steps,
      currentStepIndex,
      updatedAt: Date.now(),
    };
  }
}
