import assert from "node:assert/strict";
import { TransactionUndoManager } from "../src/transaction-undo-manager.ts";

console.log("[Test: Transaction Undo Manager] 开始单元测试...");

// 模拟本地文件系统
const virtualFs = new Map();
const mockMutator = {
  readFile: async (path) => virtualFs.get(path) ?? null,
  writeFile: async (path, content) => {
    virtualFs.set(path, content);
  },
  deleteFile: async (path) => {
    virtualFs.delete(path);
  },
};

// 初始状态：有一份已有章节
virtualFs.set("正文/第一章.md", "第一章原始内容：少年林澈走出山村。");

const undoManager = new TransactionUndoManager();
const runId = "run-transaction-001";

// 1. Agent 动作 1: 修改第一章 (OVERWRITE)
undoManager.recordAction({
  runId,
  stepIndex: 1,
  type: "OVERWRITE",
  filePath: "正文/第一章.md",
  originalExists: true,
  originalContent: "第一章原始内容：少年林澈走出山村。",
  newContent: "第一章覆写后内容：林澈身骑神兽飞驰而去。",
});
await mockMutator.writeFile("正文/第一章.md", "第一章覆写后内容：林澈身骑神兽飞驰而去。");

// 2. Agent 动作 2: 新建第二章 (CREATE)
undoManager.recordAction({
  runId,
  stepIndex: 2,
  type: "CREATE",
  filePath: "正文/第二章.md",
  originalExists: false,
  newContent: "第二章内容：初到神风城。",
});
await mockMutator.writeFile("正文/第二章.md", "第二章内容：初到神风城。");

assert.equal(virtualFs.size, 2);
assert.equal(virtualFs.get("正文/第一章.md"), "第一章覆写后内容：林澈身骑神兽飞驰而去。");
assert.equal(virtualFs.get("正文/第二章.md"), "第二章内容：初到神风城。");

// 3. 模拟 Agent 后续步骤发生崩溃或被人工驳回，触发全量回滚
const rollback = await undoManager.rollbackRun(runId, mockMutator);

assert.equal(rollback.success, true);
assert.equal(rollback.actionsRolledBack, 2);
assert.ok(rollback.restoredFiles.includes("正文/第一章.md"));
assert.ok(rollback.deletedFiles.includes("正文/第二章.md"));

// 检查文件系统是否完全回到初始状态
assert.equal(virtualFs.get("正文/第一章.md"), "第一章原始内容：少年林澈走出山村。");
assert.equal(virtualFs.has("正文/第二章.md"), false);
console.log("✓ 全量事务逆向补偿回滚 (Saga Rollback) 正常");

// 4. 测试单步撤销 undoLastAction
const runId2 = "run-transaction-002";
undoManager.recordAction({
  runId: runId2,
  stepIndex: 1,
  type: "CREATE",
  filePath: "草稿/临时大纲.md",
  originalExists: false,
  newContent: "大纲草稿",
});
await mockMutator.writeFile("草稿/临时大纲.md", "大纲草稿");
assert.equal(virtualFs.has("草稿/临时大纲.md"), true);

const undoRes = await undoManager.undoLastAction(runId2, mockMutator);
assert.equal(undoRes.success, true);
assert.equal(virtualFs.has("草稿/临时大纲.md"), false);
console.log("✓ 单步撤销 undoLastAction 正常");

console.log("transaction-undo test: ok");
