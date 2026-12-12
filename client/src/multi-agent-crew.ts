export type CrewRole = "WRITER" | "CRITIC" | "EDITOR";

export interface CriticIssue {
  severity: "CRITICAL" | "MINOR" | "SUGGESTION";
  category: "WORLD_CONSISTENCY" | "PERSONA_VOICE" | "PLOT_LOGIC" | "POWER_SYSTEM";
  description: string;
  suggestedFix?: string;
}

export interface CrewReviewResult {
  passed: boolean;
  issues: CriticIssue[];
  summary: string;
}

export interface CrewPolishResult {
  cleanText: string;
  removedCliches: string[];
}

/**
 * 写作协作组 (Multi-Agent Crew) 角色设定与提示词工厂
 */
export const CREW_SYSTEM_PROMPTS: Record<CrewRole, string> = {
  WRITER: `你是一名经验丰富的长篇网络小说主笔作家。
你的职责是根据大纲与目标要求，创作情节跌宕、画面感强、节奏紧凑的初稿。
要求：
1. 聚焦于动作、对话与感官描写，避免过早发表作者视角的说教。
2. 保持对角色动机的忠实推进。`,

  CRITIC: `你是一名严苛的文学设定审查员与逻辑侦探。
你的唯一任务是对照世界观设定、人物小传与上下文，对主笔提交的初稿进行“找茬与挑刺”。
重点审查：
1. 是否违反已知设定（地理、境界规则、物品法则、时间线）。
2. 角色行为与台词是否符合既有人设，是否有工具人化、脸谱化倾向。
3. 战力与逻辑因果是否合理，是否有强行降智或机械降神。
请以结构化 JSON 格式输出发现的所有问题：
{
  "passed": boolean,
  "summary": "一句话审查总结",
  "issues": [
    { "severity": "CRITICAL" | "MINOR" | "SUGGESTION", "category": "WORLD_CONSISTENCY" | "PERSONA_VOICE" | "PLOT_LOGIC", "description": "问题描述", "suggestedFix": "修改建议" }
  ]
}`,

  EDITOR: `你是一名顶尖的网络小说润色编辑与文学修辞大师。
你的任务是对通过逻辑审查的草稿进行深度文笔打磨，彻底去除“AI 生成腔调”。
禁止出现的陈词滥调：
- “嘴角勾起一抹弧度/冷笑/轻蔑”
- “倒吸一口凉气”
- “周遭的空气仿佛凝固”
- “整个人都不好了”
- “宛如断线的风筝/宛如九天神明”
要求：
1. 精简冗余副词与生硬比喻。
2. 调整长短句交错节奏，强化环境氛围与情绪张力。
3. 保持原剧情走向与关键信息不变，直接输出打磨润色后的最终定稿。`,
};

/**
 * 针对草稿构造 Critic 审查提示
 */
export function buildCriticPrompt(draft: string, worldContext?: string): string {
  let prompt = `请审查以下小说草稿是否存在逻辑漏洞、人设崩塌或设定冲突：\n\n【待审草稿】\n${draft.trim()}\n`;
  if (worldContext && worldContext.trim()) {
    prompt += `\n【已知世界观与人物设定参考】\n${worldContext.trim()}\n`;
  }
  prompt += `\n请仅返回合法的 JSON 格式评审报告。`;
  return prompt;
}

/**
 * 针对草稿构造 Editor 润色提示
 */
export function buildEditorPrompt(draft: string, criticFeedback?: string): string {
  let prompt = `请对以下小说草稿进行文笔润色与去 AI 味打磨：\n\n【初稿内容】\n${draft.trim()}\n`;
  if (criticFeedback && criticFeedback.trim()) {
    prompt += `\n【审校参考意见】\n${criticFeedback.trim()}\n`;
  }
  prompt += `\n请直接输出润色后的正文，无需多余解释。`;
  return prompt;
}

/**
 * 针对审查发现的问题构造 Writer 重修提示
 */
export function buildWriterRevisionPrompt(draft: string, issues: CriticIssue[]): string {
  let prompt = `你的前序初稿经审查发现了以下逻辑或人设问题，请进行针对性修改并重写：\n\n【待修改草稿】\n${draft.trim()}\n\n【必须修复的问题清单】\n`;
  issues.forEach((issue, idx) => {
    prompt += `${idx + 1}. [${issue.severity}] [${issue.category}] ${issue.description}`;
    if (issue.suggestedFix) {
      prompt += ` (建议修复方案: ${issue.suggestedFix})`;
    }
    prompt += "\n";
  });
  prompt += `\n要求：修复上述所有指出的问题，保持未受影响的行文连贯，直接输出修改后的完整新草稿。`;
  return prompt;
}

export interface CrewWorkflowConfig {
  maxRevisions?: number; // 最大返工轮次，默认 2
  worldContext?: string;
  onRoleStart?: (role: CrewRole, round: number) => void;
  onCriticFeedback?: (review: CrewReviewResult, revisionRound: number) => void;
  onRevisionRequested?: (issues: CriticIssue[], revisionRound: number) => void;
  onEditorPolished?: (result: { originalLength: number; polishedLength: number }) => void;
}

export interface CrewWorkflowResult {
  finalText: string;
  revisionsCount: number;
  criticReports: CrewReviewResult[];
  totalDrafts: string[];
}

/**
 * Multi-Agent Crew 协作闭环流 (Writer -> Critic 审查/驳回重修 -> Editor 润色)
 */
export async function runCollaborativeCrewPipeline(
  goalPrompt: string,
  completeFn: (
    role: CrewRole,
    systemPrompt: string,
    userPrompt: string,
    round: number,
  ) => Promise<{ content: string; inputTokens?: number; outputTokens?: number }>,
  config: CrewWorkflowConfig = {},
): Promise<CrewWorkflowResult> {
  const maxRevisions = config.maxRevisions ?? 2;
  const criticReports: CrewReviewResult[] = [];
  const totalDrafts: string[] = [];

  // Step 1: Writer 初始生成
  config.onRoleStart?.("WRITER", 0);
  const initialResult = await completeFn("WRITER", CREW_SYSTEM_PROMPTS.WRITER, goalPrompt, 0);
  let currentDraft = initialResult.content || "";
  totalDrafts.push(currentDraft);

  let revision = 0;

  // Step 2: 审查与重修循环
  while (revision <= maxRevisions) {
    config.onRoleStart?.("CRITIC", revision);
    const criticPrompt = buildCriticPrompt(currentDraft, config.worldContext);
    const criticResponse = await completeFn("CRITIC", CREW_SYSTEM_PROMPTS.CRITIC, criticPrompt, revision);

    const report = parseCriticReport(criticResponse.content);
    criticReports.push(report);
    config.onCriticFeedback?.(report, revision);

    const criticalIssues = report.issues.filter((i) => i.severity === "CRITICAL");
    if (report.passed || criticalIssues.length === 0 || revision >= maxRevisions) {
      // 审查通过，或无致命缺陷，或已达最大返工上限，流向润色环节
      break;
    }

    // 存在致命冲突且未达上限，触发 Writer 重修
    revision++;
    config.onRevisionRequested?.(report.issues, revision);
    config.onRoleStart?.("WRITER", revision);
    const revisionPrompt = buildWriterRevisionPrompt(currentDraft, report.issues);
    const revisedResult = await completeFn("WRITER", CREW_SYSTEM_PROMPTS.WRITER, revisionPrompt, revision);
    currentDraft = revisedResult.content || currentDraft;
    totalDrafts.push(currentDraft);
  }

  // Step 3: Editor 最终去 AI 腔与润色
  config.onRoleStart?.("EDITOR", revision);
  const latestSummary = criticReports[criticReports.length - 1]?.summary || "";
  const editorPrompt = buildEditorPrompt(currentDraft, latestSummary);
  const editorResult = await completeFn("EDITOR", CREW_SYSTEM_PROMPTS.EDITOR, editorPrompt, revision);
  const finalText = editorResult.content || currentDraft;

  config.onEditorPolished?.({
    originalLength: currentDraft.length,
    polishedLength: finalText.length,
  });

  return {
    finalText,
    revisionsCount: revision,
    criticReports,
    totalDrafts,
  };
}

/**
 * 解析 Critic 输出的 JSON 审查报告，具备自动容错
 */
export function parseCriticReport(rawOutput: string): CrewReviewResult {
  const text = String(rawOutput || "").trim();
  try {
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]) as Partial<CrewReviewResult>;
      return {
        passed: Boolean(parsed.passed ?? (Array.isArray(parsed.issues) && parsed.issues.length === 0)),
        issues: Array.isArray(parsed.issues)
          ? parsed.issues.map((item) => ({
              severity: item.severity === "CRITICAL" ? "CRITICAL" : item.severity === "SUGGESTION" ? "SUGGESTION" : "MINOR",
              category: item.category || "PLOT_LOGIC",
              description: String(item.description || ""),
              suggestedFix: item.suggestedFix ? String(item.suggestedFix) : undefined,
            }))
          : [],
        summary: String(parsed.summary || "审查完成"),
      };
    }
  } catch {
    // Fallback to text heuristic analysis
  }

  // Fallback heuristic
  const hasCritical = /(严重矛盾|前后不符|违反设定|人设崩塌)/i.test(text);
  return {
    passed: !hasCritical,
    issues: hasCritical
      ? [
          {
            severity: "CRITICAL",
            category: "WORLD_CONSISTENCY",
            description: "检测到可能存在的设定矛盾或逻辑问题",
          },
        ]
      : [],
    summary: text.slice(0, 120),
  };
}
