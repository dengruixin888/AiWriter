export type Role = "system" | "user" | "assistant" | "tool";

export type ChatMode = "chat" | "agent";

export type ChatMessage = {
  role: Role;
  content: string | null;
  tool_calls?: ToolCall[];
  tool_call_id?: string;
};

export type ToolCall = {
  id: string;
  type?: "function";
  function: { name: string; arguments: string };
};

export type ToolSpec = {
  type: "function";
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
};

/** Usage returned by the built-in model proxy after a single Agent round. */
export type BillingUsage = {
  inputTokens: number;
  outputTokens: number;
  chargedPoints: number;
  model: string;
  multiplier: number;
  usageSource: "PROVIDER" | "ESTIMATED" | "LEGACY" | string;
};

export type CompleteBuiltinResponse = {
  content: string;
  toolCalls: unknown[];
  tool_calls?: unknown[];
  usage?: BillingUsage;
};

export type UsageBalance = {
  periodStart?: string;
  periodEnd?: string;
  usedPoints?: number;
  monthlyQuotaPoints?: number;
  remainingMonthlyPoints?: number;
  topupBalancePoints?: number;
  totalRemainingPoints?: number;
  pendingMonthlyQuotaPoints?: number;
  outstandingPointsDebt?: number;
  inputTokens?: number;
  outputTokens?: number;
  // Actual token consumption is informational; quotas are always points.
  usedTokens?: number;
  items?: UsageRecord[];
};

export type UsageRecord = BillingUsage & {
  id?: string;
  requestId?: string;
  endpoint?: string;
  createdAt?: string;
  billingVersion?: string;
  quotaPeriod?: string;
  reservedPoints?: number;
  releasedPoints?: number;
  quotaSource?: string;
};

export type BillingPlan = {
  planKey?: string;
  name?: string;
  priceMinor?: number;
  currency?: string;
  monthlyQuotaPoints?: number;
  [key: string]: unknown;
};

export type TopupProduct = {
  productKey: string;
  name: string;
  points: number;
  priceMinor: number;
  currency: string;
  validityDays: number;
  enabled?: boolean;
  [key: string]: unknown;
};

export type TopupOrder = {
  id?: string;
  productKey?: string;
  status?: string;
  points?: number;
  amountMinor?: number;
  currency?: string;
  createdAt?: string;
  paidAt?: string;
  [key: string]: unknown;
};

export type FileEntry = {
  path: string;
  content: string;
  revision: number;
  localDirty?: boolean;
};

export type LocalProvider = {
  id: string;
  label: string;
  baseUrl: string;
  model: string;
  builtin: boolean;
};

export type StreamEvent =
  | { type: "stream_start"; data?: unknown }
  | { type: "token_delta"; text: string }
  | { type: "billing_settled"; round: number; iteration?: number; usage: BillingUsage; cumulativePoints: number; totalPoints?: number }
  | { type: "tool_call_start"; name: string; arguments: string }
  | { type: "tool_result"; name: string; result: unknown }
  | { type: "file_updated"; path: string; revision: number }
  | { type: "stream_end"; data?: unknown }
  | { type: "error"; message: string };

export type LocalTool = {
  spec: ToolSpec;
  execute(input: Record<string, unknown>): Promise<unknown>;
};
