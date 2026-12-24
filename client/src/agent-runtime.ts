export { classifyIntent, classifyIntentRules } from "./intent-router";
export { classifyIntentModel, intentTrainingExamples } from "./intent-model";
export { boundedConversationHistory, conversationFingerprint, conversationMessageId, conversationMessageRole, conversationMessageText, extractiveConversationSummary, summarizeConversation } from "./conversation-memory";
export { appendSessionMemory, compactSessionMemory, extractSessionMemoryRecords, memoryContext, mergeSessionMemory } from "./session-memory";
export { bindToolRegistry, toolAccess, toolRegistryEntries, toolRegistrySpec, toolSpecsFromRegistry } from "./tool-registry";
export { createAgentRecoveryKey, decryptAgentResumeSnapshot, encryptAgentResumeSnapshot } from "./agent-resume-crypto";

// 2. 规划系统：显式 Plan、Step、Checkpoint、动态重规划 (Dynamic Replan)
export {
  createPlanFromIntent,
  updatePlanStep,
  saveCheckpoint,
  replanPlan,
  type Plan,
  type PlanStep,
  type PlanCheckpoint,
  type StepAction,
  type StepStatus,
  type PlanStatus,
  type ReplanStrategy,
  type ReplanOptions,
  type ReplanRecord,
} from "./planner";

// 2.1 长篇分层滚动摘要与分形上下文树
export {
  HierarchicalSummaryTree,
  type ChapterSummary,
  type VolumeSummary,
  type SerializedSummaryTree,
} from "./hierarchical-summary";

// 2.2 事务撤销与动作回滚支持 (Saga Undo Log)
export {
  TransactionUndoManager,
  type UndoAction,
  type UndoActionType,
  type RollbackResult,
  type FileMutator,
} from "./transaction-undo-manager";

// 2.3 实时干预打断与动态指令纠偏控制器
export {
  SteeringController,
  type SteeringEvent,
} from "./agent-steering";

// 4. 安全加固与策略网关：路径沙箱、提示词分层、注入检测与版本验签
export {
  validateProjectPath,
  detectPromptInjection,
  buildLayeredMessages,
  enforceToolPolicy,
  computeContentSha256,
  verifySkillVersionSignature,
  type SecurityCheckResult,
  type LayeredMessage,
  type MessageLayer,
} from "./security-policy";

// 5. 成本度量与任务 Trace：Usage Ledger、模型成本核算与审计
export {
  calculateEstimatedCost,
  createUsageEntry,
  aggregateUsage,
  createTraceEvent,
  type ModelPricing,
  type UsageEntry,
  type TraceEvent,
  type UsageSummary,
} from "./usage-ledger";

// 7. 模型容灾路由与熔断降级 (Circuit Breaker & Fallback)
export {
  ResilientLlmRouter,
  CircuitBreaker,
  isTransientError,
  calculateBackoff,
  type CircuitState,
  type ResilientRouterConfig,
  type ResilientCompletionResult,
} from "./resilient-llm-router";

// 8. Model Context Protocol (MCP) 标准客户端与 Stdio 守护
export {
  McpClient,
  StdioMcpTransport,
  InMemoryMcpTransport,
  HttpMcpTransport,
  type McpTool,
  type McpToolCallResult,
  type McpTransport,
  type StdioTransportConfig,
} from "./mcp-client";

// 9. 实时遥测管道与离线重试队列 (Telemetry & LLMOps)
export {
  TelemetryExporter,
  TelemetryBatchDispatcher,
  type TelemetryDispatcherConfig,
  type OtelSpan,
  type LangfuseTracePayload,
  type RawAgentTraceEvent,
} from "./telemetry-exporter";

// 11. 跨设备续跑与快照恢复管理器 (Cross-device Resume & Snapshot)
export {
  AgentResumeManager,
  type AgentSnapshotPayload,
  type RestoredResumeState,
} from "./agent-resume-manager";
