/**
 * 多步骤事务撤销与动作回滚支持 (Transactional Action Rollback & Saga Undo Log)
 *
 * 核心目的：
 * 当 Agent 在一次运行（Run）中连续对多个文件执行修改（新建、替换、删除）后，
 * 若在后续步骤出现不可恢复的异常（如合规阻断、网络崩溃或用户主动打断要求撤销），
 * 系统可根据 Undo Log 执行确定性的逆向补偿操作（Saga Pattern），无损恢复文件原始内容。
 */

export type UndoActionType = "CREATE" | "OVERWRITE" | "PATCH" | "DELETE";

export type UndoAction = {
  actionId: string;
  runId: string;
  stepIndex: number;
  type: UndoActionType;
  filePath: string;
  originalExists: boolean;
  originalContent?: string;
  newContent?: string;
  patchSearchBlock?: string;
  patchReplaceBlock?: string;
  timestamp: number;
};

export type FileMutator = {
  readFile(path: string): Promise<string | null>;
  writeFile(path: string, content: string): Promise<void>;
  deleteFile(path: string): Promise<void>;
};

export type RollbackResult = {
  runId: string;
  actionsRolledBack: number;
  restoredFiles: string[];
  deletedFiles: string[];
  errors: Array<{ filePath: string; error: string }>;
  success: boolean;
};

function generateActionId(): string {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `act-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export class TransactionUndoManager {
  private actionsByRun = new Map<string, UndoAction[]>();

  /**
   * 记录写操作前的原始内容镜像
   */
  recordAction(action: {
    runId: string;
    stepIndex: number;
    type: UndoActionType;
    filePath: string;
    originalExists: boolean;
    originalContent?: string;
    newContent?: string;
    patchSearchBlock?: string;
    patchReplaceBlock?: string;
    timestamp?: number;
  }): UndoAction {
    const fullAction: UndoAction = {
      actionId: generateActionId(),
      runId: action.runId,
      stepIndex: action.stepIndex,
      type: action.type,
      filePath: action.filePath,
      originalExists: action.originalExists,
      originalContent: action.originalContent,
      newContent: action.newContent,
      patchSearchBlock: action.patchSearchBlock,
      patchReplaceBlock: action.patchReplaceBlock,
      timestamp: action.timestamp || Date.now(),
    };

    const list = this.actionsByRun.get(action.runId) || [];
    list.push(fullAction);
    this.actionsByRun.set(action.runId, list);

    return fullAction;
  }

  /**
   * 获取指定 Run 下的所有历史写操作动作（按时间升序）
   */
  getActionsForRun(runId: string): UndoAction[] {
    return [...(this.actionsByRun.get(runId) || [])];
  }

  /**
   * 执行整次 Run 的完整逆向回滚（Saga 补偿）
   * 倒序遍历写操作并还原：
   * - 原先不存在的文件（新建）：删除该文件
   * - 原先存在的文件（覆写或修补）：恢复 originalContent
   * - 原先被删除的文件：重新写入 originalContent
   */
  async rollbackRun(runId: string, mutator: FileMutator): Promise<RollbackResult> {
    const actions = this.actionsByRun.get(runId) || [];
    const restoredFiles: string[] = [];
    const deletedFiles: string[] = [];
    const errors: Array<{ filePath: string; error: string }> = [];

    // 必须逆序（后执行的先回滚）
    const reverseActions = [...actions].reverse();

    for (const action of reverseActions) {
      try {
        if (!action.originalExists) {
          // 该文件在本次 Agent 执行前并不存在（是 Agent 新建的），回滚应将其删除
          await mutator.deleteFile(action.filePath);
          if (!deletedFiles.includes(action.filePath)) {
            deletedFiles.push(action.filePath);
          }
        } else if (action.originalContent !== undefined) {
          // 该文件之前存在，还原其原始内容
          await mutator.writeFile(action.filePath, action.originalContent);
          if (!restoredFiles.includes(action.filePath)) {
            restoredFiles.push(action.filePath);
          }
        }
      } catch (err: unknown) {
        errors.push({
          filePath: action.filePath,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }

    // 回滚完成后清除该 Run 的 undo 记录，防止重复回滚
    this.actionsByRun.delete(runId);

    return {
      runId,
      actionsRolledBack: reverseActions.length,
      restoredFiles,
      deletedFiles,
      errors,
      success: errors.length === 0,
    };
  }

  /**
   * 仅撤销该 Run 的最后一步写操作
   */
  async undoLastAction(runId: string, mutator: FileMutator): Promise<{ success: boolean; filePath?: string; error?: string }> {
    const actions = this.actionsByRun.get(runId) || [];
    if (actions.length === 0) {
      return { success: false, error: "NO_ACTIONS_TO_UNDO" };
    }

    const last = actions.pop()!;
    try {
      if (!last.originalExists) {
        await mutator.deleteFile(last.filePath);
      } else if (last.originalContent !== undefined) {
        await mutator.writeFile(last.filePath, last.originalContent);
      }
      return { success: true, filePath: last.filePath };
    } catch (err: unknown) {
      return {
        success: false,
        filePath: last.filePath,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

  /**
   * 清理已提交确认无需回滚的记录
   */
  commitRun(runId: string): void {
    this.actionsByRun.delete(runId);
  }
}
