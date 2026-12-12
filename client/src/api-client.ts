import type {
  BillingPlan,
  CompleteBuiltinResponse,
  LocalProvider,
  TopupOrder,
  TopupProduct,
  UsageBalance,
  UsageRecord,
} from "./contracts";
import type { KeyValueStore, SecretStore } from "./storage";

type ApiOptions = RequestInit & { retryAuth?: boolean };

export type CompleteBuiltinOptions = {
  requestId?: string;
  maxOutputTokens?: number;
};

export class AiWriterApiClient {
  constructor(
    private readonly baseUrl: string,
    private readonly store: KeyValueStore,
    private readonly secrets: SecretStore,
  ) {}

  async register(email: string, password: string, displayName: string) {
    const value = await this.request<{ accessToken?: string; refreshToken?: string; userId?: string; emailVerificationRequired?: boolean; verificationToken?: string }>("/api/v1/auth/register", {
      method: "POST",
      body: JSON.stringify({ email, password, displayName }),
    });
    await this.saveTokens(value);
    return value;
  }

  async login(email: string, password: string) {
    const value = await this.request<{ accessToken?: string; refreshToken?: string; userId?: string; emailVerificationRequired?: boolean }>("/api/v1/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    await this.saveTokens(value);
    return value;
  }

  async listProjects() {
    return this.request<Array<Record<string, unknown>>>("/api/v1/projects");
  }

  async pull(projectId: string, afterRevision: number) {
    return this.request<{ serverRevision: number; changes: Array<Record<string, unknown>> }>(
      `/api/v1/projects/${projectId}/sync/pull?afterRevision=${afterRevision}`,
    );
  }

  async push(projectId: string, deviceId: string, changes: unknown[]) {
    return this.request<{ serverRevision: number; accepted: unknown[]; conflicts: unknown[] }>(
      `/api/v1/projects/${projectId}/sync/push`,
      { method: "POST", body: JSON.stringify({ deviceId, changes }) },
    );
  }

  async acquireCustomModelLease(deviceId: string) {
    return this.request<{ allowed: boolean; leaseId: string }>("/api/v1/entitlements/custom-model/access", {
      method: "POST",
      body: JSON.stringify({ deviceId }),
    });
  }

  async completeBuiltin(messages: unknown[], tools: unknown[], options: CompleteBuiltinOptions = {}) {
    const headers: Record<string, string> = {};
    if (options.requestId) headers["X-Request-ID"] = options.requestId;
    const body: Record<string, unknown> = { messages, tools };
    if (options.maxOutputTokens != null) body.maxOutputTokens = options.maxOutputTokens;
    return this.request<CompleteBuiltinResponse>("/api/v1/llm/proxy/complete", {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    });
  }

  async spawnAgentChildren(projectId: string, runId: string, children: Array<{ role: string; orchestrationKey: string; checkpoint?: Record<string, unknown> }>) {
    return this.request<Array<Record<string, unknown>>>(`/api/v1/projects/${encodeURIComponent(projectId)}/agent/runs/${encodeURIComponent(runId)}/children`, {
      method: "POST",
      body: JSON.stringify(children),
    });
  }

  async aggregateAgentChildren(projectId: string, runId: string) {
    return this.request<Record<string, unknown>>(`/api/v1/projects/${encodeURIComponent(projectId)}/agent/runs/${encodeURIComponent(runId)}/children`);
  }

  async checkpointAgentRun(projectId: string, runId: string, checkpoint: Record<string, unknown>) {
    return this.request<Record<string, unknown>>(`/api/v1/projects/${encodeURIComponent(projectId)}/agent/runs/${encodeURIComponent(runId)}/checkpoint`, {
      method: "POST",
      body: JSON.stringify(checkpoint),
    });
  }

  async getAgentRun(projectId: string, runId: string) {
    return this.request<Record<string, unknown>>(`/api/v1/projects/${encodeURIComponent(projectId)}/agent/runs/${encodeURIComponent(runId)}`);
  }

  async putAgentSnapshot(projectId: string, runId: string, payload: { deviceId: string; expectedRevision: number; ciphertext: string }) {
    return this.request<{ runId: string; revision: number }>(`/api/v1/projects/${encodeURIComponent(projectId)}/agent/runs/${encodeURIComponent(runId)}/snapshot`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  }

  async getAgentSnapshot(projectId: string, runId: string) {
    return this.request<{ run_id: string; revision: number; ciphertext: string; updated_at?: string }>(`/api/v1/projects/${encodeURIComponent(projectId)}/agent/runs/${encodeURIComponent(runId)}/snapshot`);
  }

  async deleteAgentSnapshot(projectId: string, runId: string) {
    return this.request<void>(`/api/v1/projects/${encodeURIComponent(projectId)}/agent/runs/${encodeURIComponent(runId)}/snapshot`, {
      method: "DELETE",
    });
  }

  async usage() {
    return this.request<UsageBalance>("/api/v1/usage");
  }

  async usageLedger() {
    const value = await this.request<UsageBalance | UsageRecord[]>("/api/v1/usage/ledger");
    return Array.isArray(value) ? value : value.items ?? [];
  }

  async billingPlans() {
    const value = await this.request<BillingPlan[] | { items?: BillingPlan[] }>("/api/v1/billing/plans");
    return Array.isArray(value) ? value : value.items ?? [];
  }

  async topupProducts() {
    const value = await this.request<TopupProduct[] | { items?: TopupProduct[] }>("/api/v1/billing/topup-products");
    return Array.isArray(value) ? value : value.items ?? [];
  }

  async createTopupOrder(productKey: string, idempotencyKey: string) {
    return this.request<TopupOrder>("/api/v1/billing/topup-orders", {
      method: "POST",
      headers: { "Idempotency-Key": idempotencyKey },
      body: JSON.stringify({ productKey }),
    });
  }

  async topupOrders() {
    const value = await this.request<TopupOrder[] | { items?: TopupOrder[] }>("/api/v1/billing/topup-orders");
    return Array.isArray(value) ? value : value.items ?? [];
  }

  async configureProvider(provider: LocalProvider, apiKey: string) {
    await this.store.set("aiwriter.activeProvider", JSON.stringify(provider));
    await this.secrets.set(`provider.${provider.id}.apiKey`, apiKey);
  }

  async activeProvider(): Promise<LocalProvider | null> {
    const value = await this.store.get("aiwriter.activeProvider");
    return value ? JSON.parse(value) as LocalProvider : null;
  }

  async providerKey(providerId: string) {
    return this.secrets.get(`provider.${providerId}.apiKey`);
  }

  private async saveTokens(value: { accessToken?: string; refreshToken?: string; userId?: string }) {
    if (value.accessToken) await this.secrets.set("accessToken", value.accessToken);
    if (value.refreshToken) await this.secrets.set("refreshToken", value.refreshToken);
    if (value.userId) await this.store.set("aiwriter.userId", value.userId);
  }

  private async accessToken() {
    return this.secrets.get("accessToken");
  }

  private async request<T>(path: string, options: ApiOptions = {}): Promise<T> {
    const headers = new Headers(options.headers);
    headers.set("Content-Type", "application/json");
    const accessToken = await this.accessToken();
    if (accessToken) headers.set("Authorization", `Bearer ${accessToken}`);
    const response = await fetch(this.baseUrl.replace(/\/$/, "") + path, { ...options, headers });
    if (!response.ok) {
      const body = await response.text();
      throw new Error(body || `AiWriter API request failed: ${response.status}`);
    }
    return (await response.json()) as T;
  }
}
