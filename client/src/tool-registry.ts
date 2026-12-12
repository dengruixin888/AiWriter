import type { LocalTool, ToolSpec } from "./contracts";

export type ToolAccess = "VIEW" | "EDIT" | "MEMORY" | "ORCHESTRATION";

export type ToolRegistryEntry = {
  name: string;
  access: ToolAccess;
  requiresConfirmation: boolean;
  ownerOnly?: boolean;
  description: string;
  properties: Record<string, unknown>;
  required: string[];
};

const entries: ToolRegistryEntry[] = [
  { name: "list_project_files", access: "VIEW", requiresConfirmation: false, description: "查看项目目录树和摘要", properties: { directory: { type: "string" } }, required: ["directory"] },
  { name: "read_files", access: "VIEW", requiresConfirmation: false, description: "批量读取项目文件", properties: { filePaths: { type: "array", items: { type: "string" } } }, required: ["filePaths"] },
  { name: "search_world", access: "VIEW", requiresConfirmation: false, description: "按关键词检索本作品的世界观与设定资料，并返回来源路径", properties: { query: { type: "string" } }, required: ["query"] },
  { name: "load_skill", access: "VIEW", requiresConfirmation: false, description: "加载一个写作 Skill", properties: { skillName: { type: "string" } }, required: ["skillName"] },
  { name: "load_skill_asset", access: "VIEW", requiresConfirmation: false, description: "读取已加载 Skill 包内的参考资料或脚本资源", properties: { skillName: { type: "string" }, relativePath: { type: "string" } }, required: ["skillName", "relativePath"] },
  { name: "create_or_overwrite_file", access: "EDIT", requiresConfirmation: true, description: "创建或覆盖本地文件", properties: { path: { type: "string" }, content: { type: "string" } }, required: ["path", "content"] },
  { name: "patch_file_content", access: "EDIT", requiresConfirmation: true, description: "用唯一 SEARCH/REPLACE 块修改本地文件", properties: { path: { type: "string" }, searchBlock: { type: "string" }, replaceBlock: { type: "string" } }, required: ["path", "searchBlock", "replaceBlock"] },
  { name: "delete_file", access: "EDIT", requiresConfirmation: true, ownerOnly: true, description: "软删除本地文件", properties: { path: { type: "string" } }, required: ["path"] },
  { name: "propose_project_memory", access: "MEMORY", requiresConfirmation: false, description: "仅当用户明确要求记住某项事实时创建待确认记忆；禁止登记模型自行推断的事实", properties: { kind: { type: "string", enum: ["PREFERENCE", "CHARACTER", "RELATIONSHIP", "LOCATION", "FACTION", "RULE", "TIMELINE", "ITEM", "PLOT", "STYLE", "OTHER"] }, subject: { type: "string" }, content: { type: "string" }, sourcePath: { type: "string" } }, required: ["kind", "content"] },
  { name: "spawn_agent_children", access: "ORCHESTRATION", requiresConfirmation: false, description: "并行启动最多 8 个角色明确、可独立汇报的子 Agent；子 Agent 只返回分析结果，不直接修改文件", properties: { parentRunId: { type: "string" }, children: { type: "array", minItems: 1, maxItems: 8, items: { type: "object", properties: { role: { type: "string" }, orchestrationKey: { type: "string" }, prompt: { type: "string" } }, required: ["role", "prompt"] } } }, required: ["children"] },
];

export function toolRegistryEntries(): readonly ToolRegistryEntry[] {
  return entries;
}

export function toolRegistrySpec(entry: ToolRegistryEntry): ToolSpec {
  return {
    type: "function",
    function: { name: entry.name, description: entry.description, parameters: { type: "object", properties: entry.properties, required: entry.required } },
  };
}

export function toolSpecsFromRegistry(): ToolSpec[] {
  return entries.map(toolRegistrySpec);
}

export function toolAccess(name: string): ToolAccess | null {
  return entries.find((entry) => entry.name === name)?.access ?? null;
}

export function bindToolRegistry(tools: LocalTool[]): LocalTool[] {
  const byName = new Map(tools.map((tool) => [tool.spec.function.name, tool]));
  return entries.map((entry) => byName.get(entry.name)).filter((tool): tool is LocalTool => Boolean(tool));
}

/**
 * 将符合 MCP (Model Context Protocol) 规范的外部工具适配为本地受控工具 (LocalTool)
 */
export function adaptMcpTool(
  toolName: string,
  description: string,
  properties: Record<string, unknown>,
  required: string[],
  executor: (args: Record<string, unknown>) => Promise<unknown>,
): LocalTool {
  return {
    spec: {
      type: "function",
      function: {
        name: toolName,
        description: `[MCP 扩展工具] ${description || ""}`.trim(),
        parameters: {
          type: "object",
          properties,
          required,
        },
      },
    },
    execute: executor,
  };
}
