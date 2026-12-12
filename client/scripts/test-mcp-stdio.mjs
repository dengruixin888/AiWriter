import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { McpClient, StdioMcpTransport } from "../src/mcp-client.ts";

console.log("[Test: Stdio MCP Transport] 开始测试...");

// 构造一个模拟子进程，验证按行协议与生命周期
class MockSubprocess extends EventEmitter {
  constructor() {
    super();
    this.stdout = new EventEmitter();
    this.stderr = new EventEmitter();
    this.stdin = {
      write: (data) => {
        // 模拟后台 MCP 进程收到输入后异步按行回显
        setImmediate(() => {
          this.handleInput(String(data));
        });
        return true;
      },
    };
  }

  handleInput(data) {
    const lines = data.split("\n");
    for (const line of lines) {
      if (!line.trim()) continue;
      const req = JSON.parse(line);
      if (req.method === "initialize") {
        const resp = JSON.stringify({
          jsonrpc: "2.0",
          id: req.id,
          result: {
            serverInfo: { name: "stdio-mock-server", version: "1.0.0" },
            capabilities: { tools: {} },
          },
        }) + "\n";
        // 模拟分段流式输出，测试缓冲区拼接
        this.stdout.emit("data", resp.slice(0, 10));
        this.stdout.emit("data", resp.slice(10));
      } else if (req.method === "tools/list") {
        const resp = JSON.stringify({
          jsonrpc: "2.0",
          id: req.id,
          result: {
            tools: [
              {
                name: "filesystem_read_outline",
                description: "从本地指定目录读取小说设定大纲",
                inputSchema: { type: "object", properties: { path: { type: "string" } } },
              },
            ],
          },
        }) + "\n";
        this.stdout.emit("data", resp);
      } else if (req.method === "tools/call") {
        const resp = JSON.stringify({
          jsonrpc: "2.0",
          id: req.id,
          result: {
            content: [{ type: "text", text: `大纲内容: ${req.params.arguments?.path}` }],
          },
        }) + "\n";
        this.stdout.emit("data", resp);
      }
    }
  }

  kill(signal) {
    this.emit("exit", 0, signal);
  }
}

let mockProcInstance = null;
const spawner = () => {
  mockProcInstance = new MockSubprocess();
  return mockProcInstance;
};

const transport = new StdioMcpTransport({
  command: "mock-mcp-server",
  spawner,
  timeoutMs: 1000,
});

const client = new McpClient("local-filesystem-mcp", transport);

// 1. Initialize
const initRes = await client.initialize();
assert.equal(initRes.serverInfo.name, "stdio-mock-server");
console.log("✓ Stdio initialize 握手正常 (含流式分段 Buffer 拼接)");

// 2. listTools
const tools = await client.listTools();
assert.equal(tools.length, 1);
assert.equal(tools[0].name, "filesystem_read_outline");
console.log("✓ Stdio tools/list 列表检索正常");

// 3. callTool
const callRes = await client.callTool("filesystem_read_outline", { path: "世界观/宗门.md" });
assert.equal(callRes.isError, false);
assert.ok(callRes.content[0].text.includes("世界观/宗门.md"));
console.log("✓ Stdio tools/call 调用与回执正常");

// 4. 超时测试
const timeoutTransport = new StdioMcpTransport({
  command: "sleep-server",
  spawner: () => {
    const p = new MockSubprocess();
    // 覆盖 handleInput 为静默，模拟请求挂起超时
    p.handleInput = () => {};
    return p;
  },
  timeoutMs: 50,
});
let timedOut = false;
try {
  await timeoutTransport.send({ jsonrpc: "2.0", id: 999, method: "ping" });
} catch (e) {
  timedOut = true;
  assert.ok(String(e.message).includes("timed out after 50ms"));
}
assert.equal(timedOut, true);
await timeoutTransport.close();
console.log("✓ Stdio RPC 超时中断正常");

// 5. 进程异常退出测试
const exitTransport = new StdioMcpTransport({
  command: "failing-server",
  spawner,
  timeoutMs: 500,
});
await exitTransport.start();
let exitErrorHandled = false;
const pendingPromise = exitTransport.send({ jsonrpc: "2.0", id: 888, method: "hang" });
// 模拟进程崩溃退出
mockProcInstance.emit("exit", 1, "SIGKILL");
try {
  await pendingPromise;
} catch (err) {
  exitErrorHandled = true;
  assert.ok(String(err.message).includes("terminated unexpectedly"));
}
assert.equal(exitErrorHandled, true);
console.log("✓ Stdio 进程异常终止熔断处理正常");

await transport.close();
console.log("✓ Stdio 优雅关闭与资源清理正常");

console.log("mcp-stdio test: ok");
