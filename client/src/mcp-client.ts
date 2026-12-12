export interface McpTool {
  name: string;
  description?: string;
  inputSchema: {
    type: "object";
    properties?: Record<string, unknown>;
    required?: string[];
    [key: string]: unknown;
  };
}

export interface McpToolCallResult {
  content: Array<{
    type: "text" | "image" | "resource";
    text?: string;
    data?: string;
    mimeType?: string;
  }>;
  isError?: boolean;
}

export interface McpTransport {
  send(request: Record<string, unknown>): Promise<Record<string, unknown>>;
  close?(): Promise<void>;
}

/**
 * 内存/Mock 传输层（主要用于单测与离线嵌入式 MCP Server）
 */
export class InMemoryMcpTransport implements McpTransport {
  private readonly handler: (req: Record<string, unknown>) => Promise<Record<string, unknown>>;

  constructor(handler: (req: Record<string, unknown>) => Promise<Record<string, unknown>>) {
    this.handler = handler;
  }

  async send(request: Record<string, unknown>): Promise<Record<string, unknown>> {
    return this.handler(request);
  }
}

/**
 * HTTP / JSON-RPC 2.0 传输层（用于远程或本地守护进程 MCP Server）
 */
export class HttpMcpTransport implements McpTransport {
  private readonly endpointUrl: string;
  private readonly headers: Record<string, string>;

  constructor(endpointUrl: string, headers: Record<string, string> = {}) {
    this.endpointUrl = endpointUrl;
    this.headers = headers;
  }

  async send(request: Record<string, unknown>): Promise<Record<string, unknown>> {
    const res = await fetch(this.endpointUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...this.headers,
      },
      body: JSON.stringify(request),
    });
    if (!res.ok) {
      throw new Error(`MCP HTTP transport failed with status ${res.status}`);
    }
    return (await res.json()) as Record<string, unknown>;
  }
}

export interface SubprocessInstance {
  stdin: { write(data: string): boolean | void };
  stdout: { on(event: "data", listener: (chunk: unknown) => void): void };
  stderr?: { on(event: "data", listener: (chunk: unknown) => void): void };
  on(event: string, listener: (...args: unknown[]) => void): void;
  kill(signal?: string): void;
}

export interface StdioTransportConfig {
  command: string;
  args?: string[];
  cwd?: string;
  env?: Record<string, string>;
  timeoutMs?: number; // 单次 RPC 超时毫秒，默认 30000ms
  spawner?: (command: string, args: string[], options: { cwd?: string; env?: Record<string, string> }) => SubprocessInstance;
  onStderr?: (chunk: string) => void;
  onExit?: (code: number | null, signal: string | null) => void;
}

/**
 * 本地进程标准输入输出 (Stdio) 传输层
 * 符合标准 MCP 规范：标准输入写入 JSON-RPC + \n，标准输出按行接收响应
 */
export class StdioMcpTransport implements McpTransport {
  private readonly config: StdioTransportConfig;
  private process: SubprocessInstance | null = null;
  private stdoutBuffer: string = "";
  private isClosed: boolean = false;
  private readonly pendingRequests = new Map<
    string | number,
    {
      resolve: (value: Record<string, unknown>) => void;
      reject: (error: Error) => void;
      timer: ReturnType<typeof setTimeout>;
    }
  >();

  constructor(config: StdioTransportConfig) {
    this.config = config;
  }

  public async start(): Promise<void> {
    if (this.process || this.isClosed) return;

    let spawner = this.config.spawner;
    if (!spawner) {
      // 默认尝试在 Node/桌面宿主环境动态加载 child_process
      try {
        const loadNodeCp = new Function('return import("node:child_process")') as () => Promise<{
          spawn: (cmd: string, args: string[], opts: unknown) => SubprocessInstance;
        }>;
        const cp = await loadNodeCp();
        spawner = (cmd, args, opts) => cp.spawn(cmd, args, { ...opts, stdio: ["pipe", "pipe", "pipe"] });
      } catch (err) {
        throw new Error(`StdioMcpTransport requires a custom spawner or Node.js environment: ${err}`);
      }
    }

    const proc = spawner(this.config.command, this.config.args || [], {
      cwd: this.config.cwd,
      env: this.config.env,
    });
    this.process = proc;

    proc.stdout.on("data", (chunk: unknown) => {
      const text = String(chunk);
      this.stdoutBuffer += text;
      this.flushLines();
    });

    if (proc.stderr) {
      proc.stderr.on("data", (chunk: unknown) => {
        const text = String(chunk);
        this.config.onStderr?.(text);
      });
    }

    proc.on("error", (err: unknown) => {
      const error = err instanceof Error ? err : new Error(String(err));
      this.rejectAllPending(new Error(`MCP process encountered error: ${error.message}`));
    });

    proc.on("exit", (code: unknown, signal: unknown) => {
      this.process = null;
      this.config.onExit?.(typeof code === "number" ? code : null, typeof signal === "string" ? signal : null);
      if (!this.isClosed) {
        this.rejectAllPending(new Error(`MCP process terminated unexpectedly (code: ${code}, signal: ${signal})`));
      }
    });
  }

  private flushLines(): void {
    let newlineIdx: number;
    while ((newlineIdx = this.stdoutBuffer.indexOf("\n")) !== -1) {
      const line = this.stdoutBuffer.slice(0, newlineIdx).trim();
      this.stdoutBuffer = this.stdoutBuffer.slice(newlineIdx + 1);
      if (!line) continue;

      try {
        const payload = JSON.parse(line) as Record<string, unknown>;
        const id = payload.id as string | number | undefined;
        if (id != null && this.pendingRequests.has(id)) {
          const req = this.pendingRequests.get(id)!;
          this.pendingRequests.delete(id);
          clearTimeout(req.timer);
          req.resolve(payload);
        }
      } catch (parseErr) {
        // 忽略非 JSON 行或格式错误行
      }
    }
  }

  public async send(request: Record<string, unknown>): Promise<Record<string, unknown>> {
    if (this.isClosed) {
      throw new Error("MCP Stdio transport is already closed");
    }
    if (!this.process) {
      await this.start();
    }

    const id = request.id as string | number;
    if (id == null) {
      // 单向 Notification，不等待回执
      const serialized = JSON.stringify(request) + "\n";
      this.process!.stdin.write(serialized);
      return {};
    }

    const timeoutMs = this.config.timeoutMs ?? 30000;

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        if (this.pendingRequests.has(id)) {
          this.pendingRequests.delete(id);
          reject(new Error(`MCP RPC request timed out after ${timeoutMs}ms (method: ${request.method})`));
        }
      }, timeoutMs);

      this.pendingRequests.set(id, { resolve, reject, timer });

      try {
        const serialized = JSON.stringify(request) + "\n";
        this.process!.stdin.write(serialized);
      } catch (writeErr) {
        clearTimeout(timer);
        this.pendingRequests.delete(id);
        reject(new Error(`Failed to write to MCP stdin: ${writeErr}`));
      }
    });
  }

  private rejectAllPending(error: Error): void {
    for (const [id, req] of this.pendingRequests.entries()) {
      clearTimeout(req.timer);
      req.reject(error);
    }
    this.pendingRequests.clear();
  }

  public async close(): Promise<void> {
    this.isClosed = true;
    this.rejectAllPending(new Error("MCP transport closed by caller"));
    if (this.process) {
      try {
        this.process.kill("SIGTERM");
      } catch (_) {}
      this.process = null;
    }
  }
}

/**
 * Model Context Protocol (MCP) 客户端
 * 符合 MCP 规范协议 (JSON-RPC 2.0)
 */
export class McpClient {
  private readonly serverName: string;
  private readonly transport: McpTransport;
  private messageId: number = 0;
  private initialized: boolean = false;

  constructor(serverName: string, transport: McpTransport) {
    this.serverName = serverName;
    this.transport = transport;
  }

  public async initialize(): Promise<{ serverInfo: Record<string, unknown>; capabilities: Record<string, unknown> }> {
    const reqId = ++this.messageId;
    const response = await this.transport.send({
      jsonrpc: "2.0",
      id: reqId,
      method: "initialize",
      params: {
        protocolVersion: "2024-11-05",
        capabilities: {
          tools: {},
        },
        clientInfo: {
          name: "AiWriter-Client",
          version: "2.2.0",
        },
      },
    });

    if (response.error) {
      throw new Error(`MCP initialize error: ${JSON.stringify(response.error)}`);
    }

    this.initialized = true;
    const result = (response.result || {}) as { serverInfo: Record<string, unknown>; capabilities: Record<string, unknown> };
    return result;
  }

  public async listTools(): Promise<McpTool[]> {
    if (!this.initialized) {
      await this.initialize();
    }
    const reqId = ++this.messageId;
    const response = await this.transport.send({
      jsonrpc: "2.0",
      id: reqId,
      method: "tools/list",
      params: {},
    });

    if (response.error) {
      throw new Error(`MCP tools/list error: ${JSON.stringify(response.error)}`);
    }

    const result = (response.result || {}) as { tools?: McpTool[] };
    return Array.isArray(result.tools) ? result.tools : [];
  }

  public async callTool(name: string, args: Record<string, unknown>): Promise<McpToolCallResult> {
    if (!this.initialized) {
      await this.initialize();
    }
    const reqId = ++this.messageId;
    const response = await this.transport.send({
      jsonrpc: "2.0",
      id: reqId,
      method: "tools/call",
      params: {
        name,
        arguments: args,
      },
    });

    if (response.error) {
      return {
        isError: true,
        content: [{ type: "text", text: `MCP Tool error: ${JSON.stringify(response.error)}` }],
      };
    }

    const result = (response.result || {}) as McpToolCallResult;
    return {
      isError: Boolean(result.isError),
      content: Array.isArray(result.content) ? result.content : [{ type: "text", text: String(result) }],
    };
  }

  public getServerName(): string {
    return this.serverName;
  }
}
