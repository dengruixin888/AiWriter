import assert from "node:assert/strict";
import { McpClient, InMemoryMcpTransport } from "../src/mcp-client.ts";
import { adaptMcpTool } from "../src/tool-registry.ts";

// 1. Setup in-memory mock MCP Server
const mockServerTools = [
  {
    name: "notion_query_outline",
    description: "从外部知识库检索大纲设定",
    inputSchema: {
      type: "object",
      properties: {
        pageTitle: { type: "string" },
      },
      required: ["pageTitle"],
    },
  },
];

const mockTransport = new InMemoryMcpTransport(async (req) => {
  if (req.method === "initialize") {
    return {
      jsonrpc: "2.0",
      id: req.id,
      result: {
        serverInfo: { name: "mock-notion-server", version: "1.0.0" },
        capabilities: { tools: {} },
      },
    };
  }
  if (req.method === "tools/list") {
    return {
      jsonrpc: "2.0",
      id: req.id,
      result: { tools: mockServerTools },
    };
  }
  if (req.method === "tools/call") {
    const params = req.params;
    if (params.name === "notion_query_outline") {
      return {
        jsonrpc: "2.0",
        id: req.id,
        result: {
          content: [
            {
              type: "text",
              text: `Page content for ${params.arguments?.pageTitle}: 主角升级路线图`,
            },
          ],
        },
      };
    }
  }
  return { jsonrpc: "2.0", id: req.id, error: { code: -32601, message: "Method not found" } };
});

const client = new McpClient("notion-knowledge", mockTransport);

// 2. Test Initialize
const initRes = await client.initialize();
assert.equal(initRes.serverInfo.name, "mock-notion-server");

// 3. Test Tools List
const tools = await client.listTools();
assert.equal(tools.length, 1);
assert.equal(tools[0].name, "notion_query_outline");

// 4. Test Tool Execution
const callRes = await client.callTool("notion_query_outline", { pageTitle: "第一卷" });
assert.equal(callRes.isError, false);
assert.ok(callRes.content[0].text.includes("主角升级路线图"));

// 5. Adapt to LocalTool
const adaptedTool = adaptMcpTool(
  tools[0].name,
  tools[0].description,
  tools[0].inputSchema.properties,
  tools[0].inputSchema.required,
  async (args) => {
    const r = await client.callTool(tools[0].name, args);
    return r.content[0]?.text || "";
  },
);

assert.equal(adaptedTool.spec.function.name, "notion_query_outline");
assert.ok(adaptedTool.spec.function.description.includes("MCP"));
const execRes = await adaptedTool.execute({ pageTitle: "第一卷" });
assert.ok(String(execRes).includes("主角升级路线图"));

console.log("mcp-client test: ok");
