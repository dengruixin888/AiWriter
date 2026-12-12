import type { AgentIntent } from "./intent-router.ts";

export type StepAction =
  | "INTENT"
  | "RETRIEVE_WORLD"
  | "READ_CONTEXT"
  | "GENERATE"
  | "CRITIC_REVIEW"
  | "STYLE_EDIT"
  | "WRITE_FILE"
  | "VALIDATE";

export type StepStatus =
  | "PENDING"
  | "RUNNING"
  | "WAITING_CONFIRMATION"
  | "COMPLETED"
  | "SKIPPED"
  | "FAILED";

export type PlanStatus =
  | "READY"
  | "RUNNING"
  | "WAITING_CONFIRMATION"
  | "COMPLETED"
  | "FAILED"
  | "CANCELLED";

export type PlanStep = {
  step_index: number;
  title: string;
  action: StepAction;
  requires_confirmation: boolean;
  status: StepStatus;
  output?: Record<string, unknown>;
  error?: string;
};

export type PlanCheckpoint = {
  runId: string;
  stepIndex: number;
  rounds: number;
  tokensUsed: number;
  tokenBudget: number;
  snapshotState?: Record<string, unknown>;
  updatedAt: number;
};

export type ReplanRecord = {
  timestamp: number;
  reason: string;
  strategy: string;
  oldStepsCount: number;
  newStepsCount: number;
};

export type Plan = {
  id: string;
  goal: string;
  intent: AgentIntent;
  status: PlanStatus;
  steps: PlanStep[];
  currentStepIndex: number;
  replanCount?: number;
  replanHistory?: ReplanRecord[];
  checkpoint?: PlanCheckpoint;
  createdAt: number;
  updatedAt: number;
};

function generatePlanId(): string {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `plan-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function createPlanFromIntent(
  goal: string,
  intent: AgentIntent,
  options: {
    planId?: string;
    slots?: Record<string, unknown>;
    tokenBudget?: number;
    mode?: "solo" | "collaborative";
    now?: number;
  } = {},
): Plan {
  const steps: PlanStep[] = [
    {
      step_index: 0,
      title: "识别任务目标与约束",
      action: "INTENT",
      requires_confirmation: false,
      status: "PENDING",
    },
  ];

  if (intent === "WORLD_QUERY" || intent === "CONSISTENCY_CHECK") {
    steps.push({
      step_index: steps.length,
      title: "检索世界观资料与实体设定",
      action: "RETRIEVE_WORLD",
      requires_confirmation: false,
      status: "PENDING",
    });
  }

  if (intent !== "CHAT") {
    steps.push({
      step_index: steps.length,
      title: "读取必要的作品章节与设定上下文",
      action: "READ_CONTEXT",
      requires_confirmation: false,
      status: "PENDING",
    });
  }

  steps.push({
    step_index: steps.length,
    title: options.mode === "collaborative" ? "主笔作家创作初稿" : "模型生成草稿或润色内容",
    action: "GENERATE",
    requires_confirmation: false,
    status: "PENDING",
  });

  if (options.mode === "collaborative") {
    steps.push({
      step_index: steps.length,
      title: "设定审查员核对世界观与人设逻辑",
      action: "CRITIC_REVIEW",
      requires_confirmation: false,
      status: "PENDING",
    });

    steps.push({
      step_index: steps.length,
      title: "润色编辑去 AI 味与文笔修辞打磨",
      action: "STYLE_EDIT",
      requires_confirmation: false,
      status: "PENDING",
    });
  }

  const requiresWrite =
    intent === "FILE_EDIT" ||
    intent === "REWRITE" ||
    intent === "EXPAND" ||
    options.slots?.requiresWrite === "true";

  if (requiresWrite) {
    steps.push({
      step_index: steps.length,
      title: "文件操作确认与修改写入",
      action: "WRITE_FILE",
      requires_confirmation: true,
      status: "PENDING",
    });
  }

  steps.push({
    step_index: steps.length,
    title: "执行一致性核对与质量校验",
    action: "VALIDATE",
    requires_confirmation: false,
    status: "PENDING",
  });

  const now = options.now ?? Date.now();
  const planId = options.planId || generatePlanId();

  return {
    id: planId,
    goal: String(goal || "").trim(),
    intent,
    status: "READY",
    steps,
    currentStepIndex: 0,
    checkpoint: {
      runId: planId,
      stepIndex: 0,
      rounds: 0,
      tokensUsed: 0,
      tokenBudget: Math.max(1000, Number(options.tokenBudget) || 80_000),
      updatedAt: now,
    },
    createdAt: now,
    updatedAt: now,
  };
}

export function updatePlanStep(
  plan: Plan,
  actionOrIndex: StepAction | number,
  status: StepStatus,
  output?: Record<string, unknown>,
  error?: string,
  now = Date.now(),
): Plan {
  const nextSteps = plan.steps.map((step) => {
    const match =
      typeof actionOrIndex === "number"
        ? step.step_index === actionOrIndex
        : step.action === actionOrIndex;
    if (!match) return step;

    return {
      ...step,
      status,
      output: output ? { ...(step.output || {}), ...output } : step.output,
      error: error || step.error,
    };
  });

  let nextCurrentIndex = plan.currentStepIndex;
  const currentStep = nextSteps[nextCurrentIndex];
  if (currentStep && (currentStep.status === "COMPLETED" || currentStep.status === "SKIPPED")) {
    if (nextCurrentIndex + 1 < nextSteps.length) {
      nextCurrentIndex += 1;
    }
  }

  let nextPlanStatus: PlanStatus = plan.status;
  if (status === "RUNNING") nextPlanStatus = "RUNNING";
  else if (status === "WAITING_CONFIRMATION") nextPlanStatus = "WAITING_CONFIRMATION";
  else if (status === "FAILED") nextPlanStatus = "FAILED";
  else if (nextSteps.every((s) => s.status === "COMPLETED" || s.status === "SKIPPED")) {
    nextPlanStatus = "COMPLETED";
  }

  return {
    ...plan,
    status: nextPlanStatus,
    steps: nextSteps,
    currentStepIndex: nextCurrentIndex,
    updatedAt: now,
  };
}

export function saveCheckpoint(
  plan: Plan,
  details: {
    runId?: string;
    rounds: number;
    tokensUsed: number;
    tokenBudget?: number;
    snapshotState?: Record<string, unknown>;
  },
  now = Date.now(),
): Plan {
  const checkpoint: PlanCheckpoint = {
    runId: details.runId || plan.id,
    stepIndex: plan.currentStepIndex,
    rounds: details.rounds,
    tokensUsed: details.tokensUsed,
    tokenBudget: details.tokenBudget || plan.checkpoint?.tokenBudget || 80_000,
    snapshotState: details.snapshotState,
    updatedAt: now,
  };

  return {
    ...plan,
    checkpoint,
    updatedAt: now,
  };
}

export type ReplanStrategy =
  | "RETRY"
  | "INSERT_PREREQUISITE"
  | "ADAPT_GOAL"
  | "SKIP_AND_CONTINUE";

export type ReplanOptions = {
  strategy?: ReplanStrategy;
  failedStepIndex?: number;
  reason?: string;
  steeringInstruction?: string;
  prerequisiteAction?: StepAction;
  prerequisiteTitle?: string;
  now?: number;
};

export function replanPlan(plan: Plan, options: ReplanOptions = {}): Plan {
  const now = options.now ?? Date.now();
  const strategy = options.strategy || (options.steeringInstruction ? "ADAPT_GOAL" : "RETRY");
  const failedIndex = options.failedStepIndex ?? plan.currentStepIndex;
  const reason =
    options.reason ||
    (options.steeringInstruction
      ? `用户纠偏: ${options.steeringInstruction}`
      : "步骤执行异常重规划");

  let nextSteps = [...plan.steps.map((s) => ({ ...s }))];
  let nextCurrentIndex = plan.currentStepIndex;
  let nextGoal = plan.goal;

  if (strategy === "INSERT_PREREQUISITE") {
    const action = options.prerequisiteAction || "RETRIEVE_WORLD";
    const title = options.prerequisiteTitle || "检索补充前置信息与背景";
    const insertIndex = Math.max(0, Math.min(nextSteps.length, failedIndex));
    const newStep: PlanStep = {
      step_index: insertIndex,
      title,
      action,
      requires_confirmation: false,
      status: "PENDING",
    };
    nextSteps.splice(insertIndex, 0, newStep);
    nextCurrentIndex = insertIndex;
  } else if (strategy === "RETRY") {
    if (nextSteps[failedIndex]) {
      nextSteps[failedIndex] = {
        ...nextSteps[failedIndex],
        status: "PENDING",
        error: undefined,
      };
      nextCurrentIndex = failedIndex;
    }
  } else if (strategy === "SKIP_AND_CONTINUE") {
    if (nextSteps[failedIndex]) {
      nextSteps[failedIndex] = {
        ...nextSteps[failedIndex],
        status: "SKIPPED",
        error: reason,
      };
      if (failedIndex + 1 < nextSteps.length) {
        nextCurrentIndex = failedIndex + 1;
      }
    }
  } else if (strategy === "ADAPT_GOAL") {
    if (options.steeringInstruction) {
      nextGoal = `${plan.goal} (纠偏: ${options.steeringInstruction})`;
      const insertIndex = Math.min(nextSteps.length, nextCurrentIndex + 1);
      nextSteps.splice(insertIndex, 0, {
        step_index: insertIndex,
        title: `按纠偏指示调整创作: ${options.steeringInstruction.slice(0, 30)}`,
        action: "GENERATE",
        requires_confirmation: false,
        status: "PENDING",
      });
      nextCurrentIndex = insertIndex;
    }
  }

  // 保证步骤索引连续
  nextSteps = nextSteps.map((step, idx) => ({ ...step, step_index: idx }));

  const replanHistory: ReplanRecord[] = [
    ...(plan.replanHistory || []),
    {
      timestamp: now,
      reason,
      strategy,
      oldStepsCount: plan.steps.length,
      newStepsCount: nextSteps.length,
    },
  ];

  return {
    ...plan,
    goal: nextGoal,
    status: "RUNNING",
    steps: nextSteps,
    currentStepIndex: nextCurrentIndex,
    replanCount: (plan.replanCount || 0) + 1,
    replanHistory,
    updatedAt: now,
  };
}
