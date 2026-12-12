export interface OtelSpan {
  traceId: string;
  spanId: string;
  parentSpanId?: string;
  name: string;
  kind: "INTERNAL" | "CLIENT" | "SERVER";
  startTimeUnixNano: number;
  endTimeUnixNano: number;
  attributes: Record<string, string | number | boolean>;
  status: {
    code: "OK" | "ERROR" | "UNSET";
    message?: string;
  };
}

export interface LangfuseObservation {
  id: string;
  traceId: string;
  type: "SPAN" | "GENERATION" | "EVENT";
  name: string;
  startTime: string;
  endTime?: string;
  model?: string;
  usage?: {
    inputTokens: number;
    outputTokens: number;
    totalTokens: number;
  };
  metadata: Record<string, unknown>;
  level?: "DEBUG" | "DEFAULT" | "WARNING" | "ERROR";
  statusMessage?: string;
}

export interface LangfuseTracePayload {
  id: string;
  name: string;
  userId?: string;
  projectId?: string;
  timestamp: string;
  metadata: Record<string, unknown>;
  observations: LangfuseObservation[];
}

export interface RawAgentTraceEvent {
  runId: string;
  requestId: string;
  eventType: string;
  durationMs: number;
  model?: string;
  inputTokens?: number;
  outputTokens?: number;
  toolName?: string;
  errorCode?: string;
  data?: Record<string, unknown>;
  timestamp?: number;
}

/**
 * 工业级 LLMOps 观测导出器 (Telemetry Exporter)
 * 将内部 Trace 转换为 OpenTelemetry 及 Langfuse V2 开放标准，
 * 并严格执行数据最小化脱敏准则（剔除所有小说正文与未授权 Prompt）。
 */
export class TelemetryExporter {
  public static toOtelSpans(events: RawAgentTraceEvent[]): OtelSpan[] {
    return events.map((ev) => {
      const nowMs = ev.timestamp || Date.now();
      const startMs = nowMs - (ev.durationMs || 0);
      const isError = Boolean(ev.errorCode);

      // 安全脱敏：只保留非敏感元数据
      const attributes: Record<string, string | number | boolean> = {
        "agent.run_id": ev.runId,
        "agent.request_id": ev.requestId,
        "agent.event_type": ev.eventType,
        "agent.duration_ms": ev.durationMs || 0,
      };

      if (ev.model) attributes["llm.model"] = ev.model;
      if (ev.inputTokens != null) attributes["llm.tokens.input"] = ev.inputTokens;
      if (ev.outputTokens != null) attributes["llm.tokens.output"] = ev.outputTokens;
      if (ev.toolName) attributes["agent.tool.name"] = ev.toolName;
      if (ev.errorCode) attributes["error.code"] = ev.errorCode;

      return {
        traceId: this.to128BitHex(ev.runId),
        spanId: this.to64BitHex(ev.requestId),
        name: ev.toolName ? `tool:${ev.toolName}` : `llm:${ev.eventType}`,
        kind: ev.toolName ? "CLIENT" : "INTERNAL",
        startTimeUnixNano: startMs * 1_000_000,
        endTimeUnixNano: nowMs * 1_000_000,
        attributes,
        status: {
          code: isError ? "ERROR" : "OK",
          message: ev.errorCode,
        },
      };
    });
  }

  public static toLangfuseTrace(runId: string, events: RawAgentTraceEvent[], options: { userId?: string; projectId?: string } = {}): LangfuseTracePayload {
    const observations: LangfuseObservation[] = events.map((ev) => {
      const nowMs = ev.timestamp || Date.now();
      const startIso = new Date(nowMs - (ev.durationMs || 0)).toISOString();
      const endIso = new Date(nowMs).toISOString();
      const isLlm = ev.eventType.includes("MODEL") || ev.inputTokens != null;

      const metadata: Record<string, unknown> = {
        eventType: ev.eventType,
        toolName: ev.toolName,
        errorCode: ev.errorCode,
      };

      return {
        id: ev.requestId,
        traceId: runId,
        type: isLlm ? "GENERATION" : "SPAN",
        name: ev.toolName || ev.eventType,
        startTime: startIso,
        endTime: endIso,
        model: ev.model,
        usage: isLlm && (ev.inputTokens != null || ev.outputTokens != null)
          ? {
              inputTokens: ev.inputTokens || 0,
              outputTokens: ev.outputTokens || 0,
              totalTokens: (ev.inputTokens || 0) + (ev.outputTokens || 0),
            }
          : undefined,
        metadata,
        level: ev.errorCode ? "ERROR" : "DEFAULT",
        statusMessage: ev.errorCode,
      };
    });

    return {
      id: runId,
      name: "AiWriter-Agent-Run",
      userId: options.userId,
      projectId: options.projectId,
      timestamp: new Date().toISOString(),
      metadata: {
        agentVersion: "2.2.0",
        eventCount: events.length,
      },
      observations,
    };
  }

  private static to128BitHex(str: string): string {
    const sanitized = str.replace(/[^0-9a-fA-F]/g, "").padEnd(32, "0").slice(0, 32);
    return sanitized.toLowerCase();
  }

  private static to64BitHex(str: string): string {
    const sanitized = str.replace(/[^0-9a-fA-F]/g, "").padEnd(16, "0").slice(0, 16);
    return sanitized.toLowerCase();
  }
}

export interface TelemetryDispatcherConfig {
  endpointUrl: string;
  format?: "langfuse" | "otel" | "internal";
  headers?: Record<string, string>;
  batchSize?: number;          // 达到多少条立即刷新，默认 10
  flushIntervalMs?: number;    // 定时刷新周期，默认 5000ms
  maxQueueSize?: number;       // 离线队列容量上限，默认 500
  storageKey?: string;         // 本地持久化缓存 key
  userId?: string;
  projectId?: string;
  fetchFn?: (url: string, init?: RequestInit) => Promise<Response>;
  onFlushSuccess?: (count: number) => void;
  onFlushError?: (error: Error, queuedCount: number) => void;
}

/**
 * 实时遥测异步批处理调度器与离线持久化队列 (TelemetryBatchDispatcher)
 * 支持批量微批聚合上报、断网离线缓存、指数退避重试与脱敏兜底。
 */
export class TelemetryBatchDispatcher {
  private readonly config: TelemetryDispatcherConfig;
  private queue: RawAgentTraceEvent[] = [];
  private timer: ReturnType<typeof setInterval> | null = null;
  private isFlushing: boolean = false;
  private consecutiveFailures: number = 0;
  private nextRetryTimestamp: number = 0;

  constructor(config: TelemetryDispatcherConfig) {
    this.config = config;
    this.loadPersistedQueue();
    if (config.flushIntervalMs !== 0) {
      this.startPeriodicFlush();
    }
  }

  public enqueue(event: RawAgentTraceEvent): void {
    // 隐私脱敏兜底：严禁带有正文内容与非白名单字段
    const sanitized: RawAgentTraceEvent = {
      runId: String(event.runId),
      requestId: String(event.requestId),
      eventType: String(event.eventType),
      durationMs: Number(event.durationMs) || 0,
      model: event.model ? String(event.model) : undefined,
      inputTokens: event.inputTokens != null ? Number(event.inputTokens) : undefined,
      outputTokens: event.outputTokens != null ? Number(event.outputTokens) : undefined,
      toolName: event.toolName ? String(event.toolName) : undefined,
      errorCode: event.errorCode ? String(event.errorCode) : undefined,
      timestamp: event.timestamp || Date.now(),
    };

    const maxQueue = this.config.maxQueueSize ?? 500;
    if (this.queue.length >= maxQueue) {
      // 队列溢出时淘汰最老的一条记录
      this.queue.shift();
    }
    this.queue.push(sanitized);
    this.persistQueue();

    const batchThreshold = this.config.batchSize ?? 10;
    if (this.queue.length >= batchThreshold) {
      void this.flush();
    }
  }

  public async flush(): Promise<number> {
    if (this.isFlushing || this.queue.length === 0) return 0;
    if (Date.now() < this.nextRetryTimestamp) return 0;

    this.isFlushing = true;
    const batchSize = this.config.batchSize ?? 10;
    const batch = this.queue.slice(0, batchSize);

    try {
      const format = this.config.format ?? "langfuse";
      let payload: unknown;

      if (format === "langfuse") {
        const runId = batch[0]?.runId || "agent-batch-run";
        payload = TelemetryExporter.toLangfuseTrace(runId, batch, {
          userId: this.config.userId,
          projectId: this.config.projectId,
        });
      } else if (format === "otel") {
        payload = { resourceSpans: [{ spans: TelemetryExporter.toOtelSpans(batch) }] };
      } else {
        payload = { events: batch };
      }

      const fetchImpl = this.config.fetchFn || globalThis.fetch;
      const res = await fetchImpl(this.config.endpointUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(this.config.headers || {}),
        },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        throw new Error(`Telemetry upstream responded with HTTP ${res.status}`);
      }

      // 上报成功：移除已上报的批次数据
      this.queue.splice(0, batch.length);
      this.consecutiveFailures = 0;
      this.nextRetryTimestamp = 0;
      this.persistQueue();
      this.config.onFlushSuccess?.(batch.length);
      return batch.length;
    } catch (err) {
      const error = err instanceof Error ? err : new Error(String(err));
      this.consecutiveFailures++;
      // 指数退避，上限 60s
      const delayMs = Math.min(60000, 1000 * Math.pow(2, Math.min(this.consecutiveFailures, 6)));
      this.nextRetryTimestamp = Date.now() + delayMs;
      this.config.onFlushError?.(error, this.queue.length);
      return 0;
    } finally {
      this.isFlushing = false;
    }
  }

  public startPeriodicFlush(): void {
    if (this.timer) return;
    const interval = this.config.flushIntervalMs ?? 5000;
    this.timer = setInterval(() => {
      void this.flush();
    }, interval);
  }

  public stopPeriodicFlush(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  public getQueueLength(): number {
    return this.queue.length;
  }

  public clear(): void {
    this.queue = [];
    this.persistQueue();
  }

  private loadPersistedQueue(): void {
    const key = this.config.storageKey || "aiwriter.telemetry.offline_queue";
    try {
      if (typeof globalThis.localStorage !== "undefined") {
        const raw = globalThis.localStorage.getItem(key);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            this.queue = parsed;
          }
        }
      }
    } catch (_) {}
  }

  private persistQueue(): void {
    const key = this.config.storageKey || "aiwriter.telemetry.offline_queue";
    try {
      if (typeof globalThis.localStorage !== "undefined") {
        globalThis.localStorage.setItem(key, JSON.stringify(this.queue.slice(-100)));
      }
    } catch (_) {}
  }
}
