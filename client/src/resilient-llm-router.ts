import type { CompleteBuiltinResponse } from "./contracts.ts";

export type CircuitState = "CLOSED" | "OPEN" | "HALF_OPEN";

export interface CircuitBreakerConfig {
  failureThreshold?: number; // 连续失败多少次打开熔断器，默认 3
  resetTimeoutMs?: number;   // 熔断后多久进入半开探测，默认 15000ms
  halfOpenSuccessThreshold?: number; // 半开时成功多少次恢复，默认 1
}

export interface RetryConfig {
  maxRetries?: number;      // 最大重试次数，默认 3
  baseDelayMs?: number;     // 初始退避毫秒，默认 500ms
  maxDelayMs?: number;      // 最大退避毫秒，默认 4000ms
  jitterMs?: number;        // 随机抖动毫秒，默认 200ms
}

export interface ResilientRouterConfig {
  primaryModel: string;
  fallbackModels?: string[];
  circuitBreaker?: CircuitBreakerConfig;
  retry?: RetryConfig;
  onRetry?: (event: { model: string; attempt: number; error: Error; delayMs: number }) => void;
  onFallback?: (event: { fromModel: string; toModel: string; reason: string }) => void;
  onCircuitStateChange?: (event: { model: string; from: CircuitState; to: CircuitState }) => void;
}

export interface ResilientCompletionResult extends CompleteBuiltinResponse {
  isFallback?: boolean;
  activeModel: string;
  originalModel: string;
  retriesAttempted?: number;
  circuitState?: CircuitState;
}

export class CircuitBreaker {
  public readonly modelName: string;
  private readonly config: Required<CircuitBreakerConfig>;
  private readonly onStateChange?: (from: CircuitState, to: CircuitState) => void;
  private state: CircuitState = "CLOSED";
  private failureCount = 0;
  private successCount = 0;
  private nextAttemptTimestamp = 0;

  constructor(
    modelName: string,
    config: Required<CircuitBreakerConfig>,
    onStateChange?: (from: CircuitState, to: CircuitState) => void,
  ) {
    this.modelName = modelName;
    this.config = config;
    this.onStateChange = onStateChange;
  }

  getState(): CircuitState {
    if (this.state === "OPEN" && Date.now() >= this.nextAttemptTimestamp) {
      this.transitionTo("HALF_OPEN");
    }
    return this.state;
  }

  isCallPermitted(): boolean {
    const s = this.getState();
    return s === "CLOSED" || s === "HALF_OPEN";
  }

  recordSuccess(): void {
    if (this.state === "HALF_OPEN") {
      this.successCount++;
      if (this.successCount >= this.config.halfOpenSuccessThreshold) {
        this.transitionTo("CLOSED");
      }
    } else if (this.state === "CLOSED") {
      this.failureCount = 0;
    }
  }

  recordFailure(): void {
    this.failureCount++;
    if (this.state === "HALF_OPEN" || this.failureCount >= this.config.failureThreshold) {
      this.transitionTo("OPEN");
    }
  }

  reset(): void {
    this.transitionTo("CLOSED");
  }

  private transitionTo(next: CircuitState): void {
    if (this.state === next) return;
    const prev = this.state;
    this.state = next;
    if (next === "OPEN") {
      this.nextAttemptTimestamp = Date.now() + this.config.resetTimeoutMs;
      this.failureCount = 0;
      this.successCount = 0;
    } else if (next === "CLOSED") {
      this.failureCount = 0;
      this.successCount = 0;
      this.nextAttemptTimestamp = 0;
    } else if (next === "HALF_OPEN") {
      this.successCount = 0;
    }
    this.onStateChange?.(prev, next);
  }
}

export function isTransientError(error: unknown): boolean {
  if (!error) return false;
  const msg = String(error instanceof Error ? error.message : error).toLowerCase();
  
  // Rate limit / 429
  if (msg.includes("429") || msg.includes("rate limit") || msg.includes("too many requests")) {
    return true;
  }
  // 5xx server errors
  if (msg.includes("500") || msg.includes("502") || msg.includes("503") || msg.includes("504") || msg.includes("bad gateway") || msg.includes("service unavailable")) {
    return true;
  }
  // Network / timeout
  if (msg.includes("timeout") || msg.includes("aborted") || msg.includes("network") || msg.includes("fetch failed") || msg.includes("econnrefused") || msg.includes("econnreset")) {
    return true;
  }
  return false;
}

export function calculateBackoff(attempt: number, config: Required<RetryConfig>): number {
  const exp = Math.min(config.maxDelayMs, config.baseDelayMs * Math.pow(2, attempt));
  const jitter = Math.random() * config.jitterMs;
  return Math.floor(exp + jitter);
}

export class ResilientLlmRouter {
  private readonly config: ResilientRouterConfig;
  private readonly circuitBreakers = new Map<string, CircuitBreaker>();
  private readonly retryConfig: Required<RetryConfig>;
  private readonly circuitConfig: Required<CircuitBreakerConfig>;

  constructor(config: ResilientRouterConfig) {
    this.config = config;
    this.retryConfig = {
      maxRetries: config.retry?.maxRetries ?? 3,
      baseDelayMs: config.retry?.baseDelayMs ?? 500,
      maxDelayMs: config.retry?.maxDelayMs ?? 4000,
      jitterMs: config.retry?.jitterMs ?? 200,
    };
    this.circuitConfig = {
      failureThreshold: config.circuitBreaker?.failureThreshold ?? 3,
      resetTimeoutMs: config.circuitBreaker?.resetTimeoutMs ?? 15000,
      halfOpenSuccessThreshold: config.circuitBreaker?.halfOpenSuccessThreshold ?? 1,
    };
  }

  private getCircuitBreaker(model: string): CircuitBreaker {
    let cb = this.circuitBreakers.get(model);
    if (!cb) {
      cb = new CircuitBreaker(model, this.circuitConfig, (from, to) => {
        this.config.onCircuitStateChange?.({ model, from, to });
      });
      this.circuitBreakers.set(model, cb);
    }
    return cb;
  }

  getCircuitState(model: string): CircuitState {
    return this.getCircuitBreaker(model).getState();
  }

  resetCircuit(model: string): void {
    this.getCircuitBreaker(model).reset();
  }

  /**
   * 执行具备重试、熔断与降级路由的模型调用
   */
  async execute(
    callFn: (model: string) => Promise<CompleteBuiltinResponse>,
    overrideModel?: string,
  ): Promise<ResilientCompletionResult> {
    const primary = overrideModel || this.config.primaryModel;
    const candidates = [primary, ...(this.config.fallbackModels || []).filter((m) => m !== primary)];

    let lastError: Error = new Error("No model candidates available");

    for (let i = 0; i < candidates.length; i++) {
      const candidate = candidates[i];
      const isFallback = i > 0;
      const cb = this.getCircuitBreaker(candidate);

      if (!cb.isCallPermitted()) {
        const skipReason = `Circuit for model '${candidate}' is OPEN, skipping to next fallback`;
        if (isFallback) {
          this.config.onFallback?.({ fromModel: candidates[i - 1], toModel: candidate, reason: skipReason });
        }
        continue;
      }

      if (isFallback) {
        this.config.onFallback?.({
          fromModel: candidates[0],
          toModel: candidate,
          reason: `Primary model unavailable: ${lastError.message}`,
        });
      }

      let attempt = 0;
      while (attempt <= this.retryConfig.maxRetries) {
        try {
          const res = await callFn(candidate);
          cb.recordSuccess();

          return {
            ...res,
            isFallback,
            activeModel: candidate,
            originalModel: primary,
            retriesAttempted: attempt,
            circuitState: cb.getState(),
          };
        } catch (err) {
          const error = err instanceof Error ? err : new Error(String(err));
          lastError = error;

          const isTransient = isTransientError(error);
          if (!isTransient || attempt >= this.retryConfig.maxRetries) {
            cb.recordFailure();
            break; // 退出当前模型的重试循环，走向下一个 Fallback 模型
          }

          const delayMs = calculateBackoff(attempt, this.retryConfig);
          this.config.onRetry?.({ model: candidate, attempt: attempt + 1, error, delayMs });
          await new Promise((r) => setTimeout(r, delayMs));
          attempt++;
        }
      }
    }

    throw new Error(
      `[ResilientLlmRouter] All models exhausted (primary: ${primary}, fallbacks: [${(this.config.fallbackModels || []).join(", ")}]). Last error: ${lastError.message}`,
    );
  }
}
