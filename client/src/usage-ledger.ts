export type ModelPricing = {
  model: string;
  inputPricePerMillion: number;
  outputPricePerMillion: number;
  currency: string;
};

export type CostStatus = "ESTIMATED" | "UNPRICED" | "DEGRADED";

export type UsageEntry = {
  id: string;
  bookId: string;
  requestId: string;
  runId: string;
  model: string;
  provider: string;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
  estimatedCost: number;
  costStatus: CostStatus;
  currency: string;
  timestamp: number;
};

export type TraceEventType =
  | "PLAN_CREATED"
  | "STEP_STARTED"
  | "STEP_COMPLETED"
  | "MODEL_ROUND_START"
  | "MODEL_ROUND_COMPLETED"
  | "MODEL_ROUND_FAILED"
  | "TOOL_START"
  | "TOOL_COMPLETED"
  | "RUN_CHECKPOINT"
  | "ERROR";

export type TraceEvent = {
  id: string;
  runId: string;
  requestId: string;
  eventType: TraceEventType;
  durationMs: number;
  data: Record<string, unknown>;
  timestamp: number;
};

export type UsageModelAggregate = {
  requests: number;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  cost: number;
};

export type UsageSummary = {
  totalRequests: number;
  totalInputTokens: number;
  totalOutputTokens: number;
  totalTokens: number;
  totalCost: number;
  currency: string;
  byModel: Record<string, UsageModelAggregate>;
};

function generateId(): string {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function calculateEstimatedCost(
  inputTokens: number,
  outputTokens: number,
  pricing?: ModelPricing | null,
): { estimatedCost: number; costStatus: CostStatus; currency: string } {
  const inTokens = Math.max(0, Number(inputTokens) || 0);
  const outTokens = Math.max(0, Number(outputTokens) || 0);

  if (!pricing || (pricing.inputPricePerMillion == null && pricing.outputPricePerMillion == null)) {
    return {
      estimatedCost: 0,
      costStatus: "UNPRICED",
      currency: pricing?.currency || "USD",
    };
  }

  const inRate = Number(pricing.inputPricePerMillion) || 0;
  const outRate = Number(pricing.outputPricePerMillion) || 0;
  const cost = (inTokens * inRate + outTokens * outRate) / 1_000_000;

  return {
    estimatedCost: Math.round(cost * 1_000_000) / 1_000_000,
    costStatus: "ESTIMATED",
    currency: pricing.currency || "USD",
  };
}

export function createUsageEntry(params: {
  bookId: string;
  requestId: string;
  runId?: string;
  model: string;
  provider?: string;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
  pricingMap?: Record<string, ModelPricing>;
  now?: number;
}): UsageEntry {
  const model = String(params.model || "").trim();
  const pricing = params.pricingMap ? params.pricingMap[model] : null;
  const { estimatedCost, costStatus, currency } = calculateEstimatedCost(
    params.inputTokens,
    params.outputTokens,
    pricing,
  );

  return {
    id: generateId(),
    bookId: String(params.bookId || ""),
    requestId: String(params.requestId || generateId()),
    runId: String(params.runId || params.requestId || ""),
    model,
    provider: String(params.provider || "unknown").trim() || "unknown",
    inputTokens: Math.max(0, Number(params.inputTokens) || 0),
    outputTokens: Math.max(0, Number(params.outputTokens) || 0),
    latencyMs: Math.max(0, Number(params.latencyMs) || 0),
    estimatedCost,
    costStatus,
    currency,
    timestamp: params.now ?? Date.now(),
  };
}

export function aggregateUsage(entries: UsageEntry[], targetCurrency = "USD"): UsageSummary {
  const summary: UsageSummary = {
    totalRequests: 0,
    totalInputTokens: 0,
    totalOutputTokens: 0,
    totalTokens: 0,
    totalCost: 0,
    currency: targetCurrency,
    byModel: {},
  };

  for (const entry of Array.isArray(entries) ? entries : []) {
    if (!entry) continue;
    summary.totalRequests += 1;
    summary.totalInputTokens += entry.inputTokens;
    summary.totalOutputTokens += entry.outputTokens;
    summary.totalTokens += entry.inputTokens + entry.outputTokens;
    summary.totalCost += entry.estimatedCost;

    const modelName = entry.model || "unknown";
    if (!summary.byModel[modelName]) {
      summary.byModel[modelName] = {
        requests: 0,
        inputTokens: 0,
        outputTokens: 0,
        totalTokens: 0,
        cost: 0,
      };
    }
    const stat = summary.byModel[modelName];
    stat.requests += 1;
    stat.inputTokens += entry.inputTokens;
    stat.outputTokens += entry.outputTokens;
    stat.totalTokens += entry.inputTokens + entry.outputTokens;
    stat.cost = Math.round((stat.cost + entry.estimatedCost) * 1_000_000) / 1_000_000;
  }

  summary.totalCost = Math.round(summary.totalCost * 1_000_000) / 1_000_000;
  return summary;
}

export function createTraceEvent(params: {
  runId: string;
  requestId?: string;
  eventType: TraceEventType;
  durationMs?: number;
  data?: Record<string, unknown>;
  now?: number;
}): TraceEvent {
  return {
    id: generateId(),
    runId: String(params.runId || ""),
    requestId: String(params.requestId || generateId()),
    eventType: params.eventType,
    durationMs: Math.max(0, Number(params.durationMs) || 0),
    data: params.data ? { ...params.data } : {},
    timestamp: params.now ?? Date.now(),
  };
}
