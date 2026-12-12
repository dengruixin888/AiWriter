/**
 * Agent 实时干预打断与动态指令纠偏控制器 (Mid-turn Steering Controller)
 * 允许用户在 Agent 多轮 ReAct 执行或多工具调用过程中随时暂停、注入指示或纠偏。
 */

export type SteeringEvent =
  | { type: "PAUSE_REQUESTED"; timestamp: number }
  | { type: "RESUME_REQUESTED"; timestamp: number }
  | { type: "STEER_INSTRUCTION_ENQUEUED"; instruction: string; timestamp: number }
  | { type: "STEER_INSTRUCTION_CONSUMED"; instruction: string; timestamp: number };

export class SteeringController {
  private paused = false;
  private pendingInstructions: string[] = [];
  private eventHistory: SteeringEvent[] = [];
  private pauseResolvers: Array<() => void> = [];

  /**
   * 注入中途纠偏指示
   * 例如："不要修改第三章，改去检查第四章的人设"
   */
  steer(instruction: string): void {
    const clean = String(instruction || "").trim();
    if (!clean) return;
    this.pendingInstructions.push(clean);
    this.eventHistory.push({
      type: "STEER_INSTRUCTION_ENQUEUED",
      instruction: clean,
      timestamp: Date.now(),
    });

    // 如果处于暂停状态，接收到纠偏指示后自动解除暂停继续执行
    if (this.paused) {
      this.resume();
    }
  }

  /**
   * 暂停 Agent 执行循环（等待用户干预）
   */
  pause(): void {
    if (this.paused) return;
    this.paused = true;
    this.eventHistory.push({
      type: "PAUSE_REQUESTED",
      timestamp: Date.now(),
    });
  }

  /**
   * 恢复 Agent 执行
   */
  resume(): void {
    if (!this.paused) return;
    this.paused = false;
    this.eventHistory.push({
      type: "RESUME_REQUESTED",
      timestamp: Date.now(),
    });
    // 唤醒所有等待暂停恢复的 Promise
    const resolvers = this.pauseResolvers;
    this.pauseResolvers = [];
    for (const resolve of resolvers) {
      resolve();
    }
  }

  /**
   * 检查当前是否处于暂停状态
   */
  isPaused(): boolean {
    return this.paused;
  }

  /**
   * 等待暂停恢复。如果未暂停则立即返回
   */
  async waitIfPaused(signal?: AbortSignal): Promise<void> {
    if (!this.paused) return;
    return new Promise<void>((resolve, reject) => {
      if (signal?.aborted) {
        reject(new Error("ABORTED_WHILE_PAUSED"));
        return;
      }
      const abortHandler = () => {
        const index = this.pauseResolvers.indexOf(resolver);
        if (index >= 0) this.pauseResolvers.splice(index, 1);
        reject(new Error("ABORTED_WHILE_PAUSED"));
      };
      signal?.addEventListener("abort", abortHandler, { once: true });

      const resolver = () => {
        signal?.removeEventListener("abort", abortHandler);
        resolve();
      };
      this.pauseResolvers.push(resolver);
    });
  }

  /**
   * 是否有待消费的纠偏指示
   */
  hasPendingInstruction(): boolean {
    return this.pendingInstructions.length > 0;
  }

  /**
   * 消费下一条待处理的纠偏指示
   */
  consumePendingInstruction(): string | null {
    const next = this.pendingInstructions.shift() ?? null;
    if (next) {
      this.eventHistory.push({
        type: "STEER_INSTRUCTION_CONSUMED",
        instruction: next,
        timestamp: Date.now(),
      });
    }
    return next;
  }

  /**
   * 获取全部未消费指示的合并文本（若有多条）
   */
  consumeAllPendingInstructions(): string | null {
    if (this.pendingInstructions.length === 0) return null;
    const combined = this.pendingInstructions.join("\n");
    this.pendingInstructions = [];
    this.eventHistory.push({
      type: "STEER_INSTRUCTION_CONSUMED",
      instruction: combined,
      timestamp: Date.now(),
    });
    return combined;
  }

  /**
   * 获取事件审计历史
   */
  getHistory(): readonly SteeringEvent[] {
    return this.eventHistory;
  }

  /**
   * 重置控制器状态
   */
  reset(): void {
    this.paused = false;
    this.pendingInstructions = [];
    this.pauseResolvers = [];
    this.eventHistory = [];
  }
}
