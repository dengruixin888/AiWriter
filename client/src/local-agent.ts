import type { BillingUsage, ChatMessage, LocalTool, StreamEvent, ToolCall, ToolSpec } from "./contracts";
import type { AiWriterApiClient } from "./api-client";
import { bindToolRegistry, toolSpecsFromRegistry } from "./tool-registry";

export type AgentContext = {
  userMessage: string;
  maxRounds?: number;
  maxOutputTokens?: number;
  signal?: AbortSignal;
};

function requestId() {
  if (typeof globalThis.crypto?.randomUUID === "function") return globalThis.crypto.randomUUID();
  const random = () => Math.floor(Math.random() * 0x1_0000_0000).toString(16).padStart(8, "0");
  return `${random()}-${random().slice(0, 4)}-4${random().slice(0, 3)}-8${random().slice(0, 3)}-${random()}${random().slice(0, 4)}`;
}

function usageFrom(value: unknown): BillingUsage | null {
  if (!value || typeof value !== "object") return null;
  const candidate = value as Partial<BillingUsage>;
  if (typeof candidate.chargedPoints !== "number") return null;
  return {
    inputTokens: Number(candidate.inputTokens ?? 0),
    outputTokens: Number(candidate.outputTokens ?? 0),
    chargedPoints: Number(candidate.chargedPoints),
    model: String(candidate.model ?? ""),
    multiplier: Number(candidate.multiplier ?? 1),
    usageSource: String(candidate.usageSource ?? "ESTIMATED"),
  };
}

export class LocalAgent {
  private readonly tools: LocalTool[];

  constructor(private readonly api: AiWriterApiClient, tools: LocalTool[]) {
    this.tools = bindToolRegistry(tools);
  }

  async *run(context: AgentContext): AsyncGenerator<StreamEvent> {
    const messages: ChatMessage[] = [
      { role: "system", content: "你是 AiWriter 本地长篇网文 Agent。先读取必要资料，按需加载 Skill；所有文件修改必须使用本地工具。" },
      { role: "user", content: context.userMessage },
    ];
    const specs = toolSpecsFromRegistry().filter((spec) => this.tools.some((tool) => tool.spec.function.name === spec.function.name));
    const maxRounds = context.maxRounds ?? 12;
    let rounds = 0;
    let cumulativePoints = 0;

    while (rounds++ < maxRounds) {
      if (context.signal?.aborted) return;
      yield { type: "stream_start", data: { round: rounds } };
      const turn = await this.api.completeBuiltin(messages, specs, {
        requestId: requestId(),
        maxOutputTokens: context.maxOutputTokens,
      });
      const usage = usageFrom(turn.usage);
      if (usage) {
        cumulativePoints += usage.chargedPoints;
        yield { type: "billing_settled", round: rounds, usage, cumulativePoints };
      }
      if (turn.content) yield { type: "token_delta", text: turn.content };
      const calls = (turn.toolCalls ?? turn.tool_calls ?? []) as ToolCall[];
      if (calls.length === 0) {
        yield { type: "stream_end", data: { rounds, cumulativePoints } };
        return;
      }
      messages.push({ role: "assistant", content: turn.content || null, tool_calls: calls });
      for (const call of calls) {
        const tool = this.tools.find((candidate) => candidate.spec.function.name === call.function.name);
        if (!tool) {
          const error = { error: `Unknown local tool: ${call.function.name}` };
          messages.push({ role: "tool", tool_call_id: call.id, content: JSON.stringify(error) });
          yield { type: "tool_result", name: call.function.name, result: error };
          continue;
        }
        let input: Record<string, unknown>;
        try {
          input = JSON.parse(call.function.arguments || "{}") as Record<string, unknown>;
        } catch {
          input = {};
        }
        yield { type: "tool_call_start", name: call.function.name, arguments: call.function.arguments };
        const result = await tool.execute(input);
        messages.push({ role: "tool", tool_call_id: call.id, content: JSON.stringify(result) });
        yield { type: "tool_result", name: call.function.name, result };
      }
    }
    yield { type: "error", message: "AGENT_MAX_ITERATIONS" };
  }
}

export function toolSpec(name: string, description: string, properties: Record<string, unknown>, required: string[]): ToolSpec {
  return { type: "function", function: { name, description, parameters: { type: "object", properties, required } } };
}
