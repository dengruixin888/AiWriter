import type { BillingUsage, ChatMessage, LocalTool, StreamEvent, ToolCall, ToolSpec } from "./contracts.ts";
import type { AiWriterApiClient } from "./api-client.ts";
import { bindToolRegistry, toolSpecsFromRegistry } from "./tool-registry.ts";
import { classifyIntent, type IntentResult } from "./intent-router.ts";
import { createPlanFromIntent, updatePlanStep, saveCheckpoint, replanPlan, type Plan, type PlanStep } from "./planner.ts";
import { enforceToolPolicy, buildLayeredMessages } from "./security-policy.ts";
import { createUsageEntry, createTraceEvent, type ModelPricing, type UsageEntry, type TraceEvent } from "./usage-ledger.ts";
import { buildTieredMemoryContext, createWorkingMemory, type TieredMemorySystem } from "./memory-system.ts";
import { getDefaultGuardrail } from "./content-guardrails.ts";
import { ResilientLlmRouter, type ResilientCompletionResult } from "./resilient-llm-router.ts";
import { runCollaborativeCrewPipeline } from "./multi-agent-crew.ts";
import type { TelemetryBatchDispatcher } from "./telemetry-exporter.ts";
import type { SteeringController } from "./agent-steering.ts";
import type { TransactionUndoManager } from "./transaction-undo-manager.ts";
import type { HierarchicalSummaryTree } from "./hierarchical-summary.ts";

export type OrchestratorContext = {
  bookId: string;
  userMessage: string;
  maxRounds?: number;
  tokenBudget?: number;
  maxOutputTokens?: number;
  mode?: "solo" | "collaborative";
  signal?: AbortSignal;
  sessionId?: string;
  memorySystem?: TieredMemorySystem;
  pricingMap?: Record<string, ModelPricing>;
  isReadOnlyBook?: boolean;
  onConfirmAction?: (toolName: string, path: string) => Promise<boolean>;
  primaryModel?: string;
  fallbackModels?: string[];
  resilientRouter?: ResilientLlmRouter;
  telemetryDispatcher?: TelemetryBatchDispatcher;
  steeringController?: SteeringController;
  undoManager?: TransactionUndoManager;
  summaryTree?: HierarchicalSummaryTree;
  readFileForUndo?: (path: string) => Promise<{ exists: boolean; content?: string }>;
};

function generateId(): string {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export class AgentOrchestrator {
  private readonly api: AiWriterApiClient;
  private readonly tools: LocalTool[];

  constructor(
    api: AiWriterApiClient,
    tools: LocalTool[],
  ) {
    this.api = api;
    this.tools = bindToolRegistry(tools);
  }

  async *orchestrate(ctx: OrchestratorContext): AsyncGenerator<StreamEvent & { plan?: Plan; usageEntry?: UsageEntry; traceEvent?: TraceEvent }> {
    const runId = generateId();
    const startTime = Date.now();
    const tokenBudget = Math.max(2000, Number(ctx.tokenBudget) || 80_000);

    // 1. Intent Recognition & Routing
    const intentResult: IntentResult = await classifyIntent(ctx.userMessage);

    // 2. Planning with explicit Plan and Steps
    let plan = createPlanFromIntent(ctx.userMessage, intentResult.intent, {
      planId: runId,
      slots: intentResult.slots,
      tokenBudget,
      mode: ctx.mode,
    });

    yield { type: "stream_start", data: { runId, intent: intentResult, plan } };
    plan = updatePlanStep(plan, "INTENT", "COMPLETED", { intent: intentResult.intent, confidence: intentResult.confidence });

    // 3. Memory & Context assembly
    let referenceData = "";
    if (ctx.summaryTree) {
      const targetCh = Number(intentResult.slots.chapterNumber) || 1;
      const summaryContext = ctx.summaryTree.buildFractalContext(targetCh, { maxTokens: 3000 });
      if (summaryContext) {
        referenceData = summaryContext;
      }
    }
    if (ctx.memorySystem) {
      ctx.memorySystem.working = createWorkingMemory({
        activeGoal: ctx.userMessage,
        activeIntent: intentResult.intent,
        targetFiles: Array.isArray(intentResult.slots.targetFiles)
          ? (intentResult.slots.targetFiles as string[])
          : [],
        tokenBudget,
      });
      const tieredContext = buildTieredMemoryContext(ctx.memorySystem, {
        style: typeof intentResult.slots.style === "string" ? intentResult.slots.style : undefined,
      });
      referenceData = referenceData
        ? `${referenceData}\n\n===\n\n${tieredContext}`
        : tieredContext;
    }

    const layeredMessages = buildLayeredMessages({
      immutableSystemPrompt:
        "你是 AiWriter 结构化长篇网文 Agent。按照当前执行计划逐步完成创作。所有文件读写必须通过受控本地工具执行。",
      referenceData,
      userPrompt: ctx.userMessage,
    });

    const messages: ChatMessage[] = layeredMessages.map((m) => ({
      role: m.role,
      content: m.content,
    }));

    const specs = toolSpecsFromRegistry().filter((spec) =>
      this.tools.some((tool) => tool.spec.function.name === spec.function.name),
    );

    let rounds = 0;
    const maxRounds = ctx.maxRounds ?? 12;
    let tokensUsed = 0;
    let cumulativePoints = 0;

    const resilientRouter = ctx.resilientRouter ?? new ResilientLlmRouter({
      primaryModel: ctx.primaryModel || "default",
      fallbackModels: ctx.fallbackModels || [],
    });

    plan = updatePlanStep(plan, "GENERATE", "RUNNING");

    while (rounds++ < maxRounds) {
      if (ctx.signal?.aborted) {
        plan = updatePlanStep(plan, "GENERATE", "FAILED", {}, "CANCELLED");
        yield { type: "error", message: "AGENT_CANCELLED" };
        return;
      }

      // 中途干预打断与动态指令纠偏 (Mid-turn Steering & Pause)
      if (ctx.steeringController) {
        await ctx.steeringController.waitIfPaused(ctx.signal);
        if (ctx.steeringController.hasPendingInstruction()) {
          const steerNote = ctx.steeringController.consumeAllPendingInstructions();
          if (steerNote) {
            messages.push({
              role: "user",
              content: `[用户中途实时纠偏指示]: ${steerNote}`,
            });
            plan = replanPlan(plan, { steeringInstruction: steerNote, strategy: "ADAPT_GOAL" });
            yield {
              type: "stream_start",
              data: { runId, plan, steeringApplied: steerNote },
              plan,
            };
          }
        }
      }

      if (tokensUsed > tokenBudget) {
        plan = updatePlanStep(plan, "GENERATE", "FAILED", {}, "BUDGET_EXHAUSTED");
        yield { type: "error", message: "AGENT_TOKEN_BUDGET" };
        return;
      }

      const roundRequestId = generateId();
      const roundStart = Date.now();

      const turn: ResilientCompletionResult = await resilientRouter.execute(async () => {
        return this.api.completeBuiltin(messages, specs, {
          requestId: roundRequestId,
          maxOutputTokens: ctx.maxOutputTokens,
        });
      });

      const usageCandidate = turn.usage as Partial<BillingUsage> | undefined;
      const inputTokens = Number(usageCandidate?.inputTokens || 0);
      const outputTokens = Number(usageCandidate?.outputTokens || 0);
      tokensUsed += inputTokens + outputTokens;

      const usageEntry = createUsageEntry({
        bookId: ctx.bookId,
        requestId: roundRequestId,
        runId,
        model: String(usageCandidate?.model || turn.activeModel || "default"),
        inputTokens,
        outputTokens,
        latencyMs: Date.now() - roundStart,
        pricingMap: ctx.pricingMap,
      });

      if (turn.isFallback) {
        usageEntry.costStatus = "DEGRADED";
      }

      if (ctx.telemetryDispatcher) {
        ctx.telemetryDispatcher.enqueue({
          runId,
          requestId: roundRequestId,
          eventType: "MODEL_ROUND_COMPLETED",
          durationMs: Date.now() - roundStart,
          model: usageEntry.model,
          inputTokens,
          outputTokens,
        });
      }

      yield {
        type: "billing_settled",
        round: rounds,
        usage: {
          inputTokens,
          outputTokens,
          chargedPoints: Number(usageCandidate?.chargedPoints || 0),
          model: usageEntry.model,
          multiplier: 1,
          usageSource: usageEntry.costStatus,
        },
        cumulativePoints: (cumulativePoints += Number(usageCandidate?.chargedPoints || 0)),
        usageEntry,
      };

      if (turn.content && ctx.mode !== "collaborative") {
        const guard = getDefaultGuardrail().filter(turn.content);
        if (guard.blocked) {
          plan = updatePlanStep(plan, "GENERATE", "FAILED", {}, "CONTENT_SAFETY_BLOCKED");
          yield { type: "error", message: "AGENT_CONTENT_SAFETY_BLOCKED", plan };
          return;
        }
        yield { type: "token_delta", text: guard.cleanText };
      }

      const calls = (turn.toolCalls ?? turn.tool_calls ?? []) as ToolCall[];

      // Checkpoint step
      plan = saveCheckpoint(plan, {
        runId,
        rounds,
        tokensUsed,
        tokenBudget,
        snapshotState: { round: rounds, toolCount: calls.length },
      });

      if (calls.length === 0) {
        let finalContent = turn.content || "";

        if (ctx.mode === "collaborative" && finalContent) {
          plan = updatePlanStep(plan, "GENERATE", "COMPLETED", { rawLength: finalContent.length });
          plan = updatePlanStep(plan, "CRITIC_REVIEW", "RUNNING");

          const crewResult = await runCollaborativeCrewPipeline(
            ctx.userMessage,
            async (role, sysPrompt, usrPrompt, revRound) => {
              if (role === "WRITER" && revRound === 0) {
                return { content: finalContent, inputTokens: 0, outputTokens: 0 };
              }
              const crewReqId = generateId();
              const crewRes = await resilientRouter.execute(async () => {
                return this.api.completeBuiltin(
                  [
                    { role: "system", content: sysPrompt },
                    { role: "user", content: usrPrompt },
                  ],
                  [],
                  { requestId: crewReqId, maxOutputTokens: ctx.maxOutputTokens },
                );
              });
              const u = crewRes.usage as Partial<BillingUsage> | undefined;
              tokensUsed += Number(u?.inputTokens || 0) + Number(u?.outputTokens || 0);
              return {
                content: crewRes.content || "",
                inputTokens: Number(u?.inputTokens || 0),
                outputTokens: Number(u?.outputTokens || 0),
              };
            },
            {
              maxRevisions: 2,
              worldContext: referenceData,
              onCriticFeedback: (review, rev) => {
                plan = updatePlanStep(plan, "CRITIC_REVIEW", review.passed ? "COMPLETED" : "RUNNING", { review, revision: rev });
              },
              onRevisionRequested: (issues, rev) => {
                plan = updatePlanStep(plan, "CRITIC_REVIEW", "RUNNING", { revisionRequested: rev, issues });
              },
            },
          );

          plan = updatePlanStep(plan, "CRITIC_REVIEW", "COMPLETED", { revisions: crewResult.revisionsCount });
          plan = updatePlanStep(plan, "STYLE_EDIT", "COMPLETED", { finalTextLength: crewResult.finalText.length });
          finalContent = crewResult.finalText;
        } else {
          plan = updatePlanStep(plan, "GENERATE", "COMPLETED", { outputLength: finalContent.length });
        }

        const guard = getDefaultGuardrail().filter(finalContent);
        if (guard.blocked) {
          plan = updatePlanStep(plan, "VALIDATE", "FAILED", {}, "CONTENT_SAFETY_BLOCKED");
          yield { type: "error", message: "AGENT_CONTENT_SAFETY_BLOCKED", plan };
          return;
        }

        yield { type: "token_delta", text: guard.cleanText };
        plan = updatePlanStep(plan, "VALIDATE", "COMPLETED");
        yield {
          type: "stream_end",
          data: { rounds, cumulativePoints, plan },
          plan,
        };
        return;
      }

      messages.push({ role: "assistant", content: turn.content || null, tool_calls: calls });

      for (const call of calls) {
        const toolName = call.function.name;
        const tool = this.tools.find((candidate) => candidate.spec.function.name === toolName);

        if (!tool) {
          const error = { error: `Unknown local tool: ${toolName}` };
          messages.push({ role: "tool", tool_call_id: call.id, content: JSON.stringify(error) });
          yield { type: "tool_result", name: toolName, result: error };
          continue;
        }

        let input: Record<string, unknown>;
        try {
          input = JSON.parse(call.function.arguments || "{}") as Record<string, unknown>;
        } catch {
          input = {};
        }

        yield { type: "tool_call_start", name: toolName, arguments: call.function.arguments };

        // Policy Gate Enforcement
        let userConfirmed = false;
        const writeTools = ["create_or_overwrite_file", "patch_file_content", "delete_file"];
        if (writeTools.includes(toolName) && ctx.onConfirmAction) {
          plan = updatePlanStep(plan, "WRITE_FILE", "WAITING_CONFIRMATION", { path: String(input.path || "") });
          userConfirmed = await ctx.onConfirmAction(toolName, String(input.path || ""));
        }

        const policyCheck = enforceToolPolicy(toolName, input, {
          isReadOnlyBook: ctx.isReadOnlyBook,
          hasUserConfirmed: userConfirmed,
          userExplicitMemoryRequest: /(记住|保存记忆|remember)/i.test(ctx.userMessage),
        });

        if (!policyCheck.allowed) {
          const policyError = { error: policyCheck.code, message: policyCheck.message };
          messages.push({ role: "tool", tool_call_id: call.id, content: JSON.stringify(policyError) });
          if (writeTools.includes(toolName)) {
            plan = updatePlanStep(plan, "WRITE_FILE", "FAILED", { reason: policyCheck.code });
          }
          yield { type: "tool_result", name: toolName, result: policyError };
          continue;
        }

        // 记录事务撤销镜像 (Undo Log Pre-mutation Snapshot)
        if (writeTools.includes(toolName) && ctx.undoManager) {
          const targetPath = String(input.path || "");
          const beforeState = ctx.readFileForUndo
            ? await ctx.readFileForUndo(targetPath)
            : { exists: false };
          ctx.undoManager.recordAction({
            runId,
            stepIndex: rounds,
            type:
              toolName === "delete_file"
                ? "DELETE"
                : toolName === "patch_file_content"
                  ? "PATCH"
                  : "CREATE",
            filePath: targetPath,
            originalExists: beforeState.exists,
            originalContent: beforeState.content,
            newContent: typeof input.content === "string" ? input.content : undefined,
            patchSearchBlock: typeof input.searchBlock === "string" ? input.searchBlock : undefined,
            patchReplaceBlock: typeof input.replaceBlock === "string" ? input.replaceBlock : undefined,
          });
        }

        const toolStart = Date.now();
        const result = await tool.execute(input);
        const toolDuration = Date.now() - toolStart;

        if (writeTools.includes(toolName)) {
          plan = updatePlanStep(plan, "WRITE_FILE", "COMPLETED", { path: String(input.path || "") });
        }

        const traceEvent = createTraceEvent({
          runId,
          requestId: call.id,
          eventType: "TOOL_COMPLETED",
          durationMs: toolDuration,
          data: { tool: toolName },
        });

        if (ctx.telemetryDispatcher) {
          ctx.telemetryDispatcher.enqueue({
            runId,
            requestId: call.id,
            eventType: "TOOL_COMPLETED",
            durationMs: toolDuration,
            toolName,
          });
        }

        messages.push({ role: "tool", tool_call_id: call.id, content: JSON.stringify(result) });
        yield { type: "tool_result", name: toolName, result, traceEvent };
      }
    }

    plan = updatePlanStep(plan, "GENERATE", "FAILED", { reason: "MAX_ITERATIONS" });
    yield { type: "error", message: "AGENT_MAX_ITERATIONS", plan };
  }
}
