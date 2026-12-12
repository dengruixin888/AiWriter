import type { SessionMemoryRecord, SessionMemorySnapshot } from "./session-memory.ts";
import { compactSessionMemory, memoryContext } from "./session-memory.ts";

export type MemoryTier = "WORKING" | "SESSION" | "PROJECT_LONG_TERM" | "PROCEDURAL";

export type WorkingMemory = {
  activeGoal: string;
  activeIntent?: string;
  targetFiles: string[];
  mentionedEntities: string[];
  scratchpad: Record<string, string>;
  tokenBudget: number;
  tokensUsed: number;
  updatedAt: number;
};

export type LongTermMemoryItem = {
  id: string;
  kind: "PREFERENCE" | "CHARACTER" | "RELATIONSHIP" | "LOCATION" | "FACTION" | "RULE" | "TIMELINE" | "ITEM" | "PLOT" | "STYLE" | "OTHER";
  subject?: string;
  predicate?: string;
  objectValue?: string;
  content: string;
  confidence: number;
  status: "PROPOSED" | "CONFIRMED" | "REJECTED" | "STALE";
  sourcePath?: string;
  sourceRevision?: string | number;
  updatedAt: number;
};

export type ProceduralRule = {
  id: string;
  name: string;
  category: "WRITING_STYLE" | "SCENE_STRUCTURE" | "PLOT_PACING" | "CHARACTER_VOICE" | "DESLOPPING";
  triggerIntents: string[];
  applicableStyles?: string[];
  ruleInstruction: string;
  exemplarFewShot?: string;
  priority: number;
};

export type TieredMemorySystem = {
  working: WorkingMemory;
  session: SessionMemorySnapshot;
  longTerm: LongTermMemoryItem[];
  procedural: ProceduralRule[];
};

export const BUILTIN_PROCEDURAL_RULES: ProceduralRule[] = [
  {
    id: "procedural:deslop:restrained",
    name: "去AI化克制叙事",
    category: "DESLOPPING",
    triggerIntents: ["REWRITE", "DRAFT", "EXPAND"],
    applicableStyles: ["克制叙事", "低饱和叙事", "冷峻", "硬派"],
    ruleInstruction: "减少抽象情感形容词（如'心中涌起一股无法遏制的...'）；使用具体物理动作和空间视线移动替代情绪说明；剔除'仿佛、宛如、宛若'等过度比喻；避免每句结尾使用叹号或感叹式设问。",
    exemplarFewShot: "【反例】他心中惊骇万分，仿佛跌入了无底深渊，脸色苍白得宛如一张白纸。\n【正例】他手指擦过枪机冰冷的滚花，后槽牙咬紧，没出声。",
    priority: 90,
  },
  {
    id: "procedural:battle:pacing",
    name: "战斗与冲突节奏控制",
    category: "SCENE_STRUCTURE",
    triggerIntents: ["DRAFT", "EXPAND"],
    ruleInstruction: "交锋阶段句式切短，多用单字动词和短促谓语；攻防转折处留白；交代动作受阻与物理反馈（声响、火星、后坐力、骨骼受力），不要连续列举招式名称。",
    priority: 80,
  },
  {
    id: "procedural:chapter:cliffhanger",
    name: "章节钩子与尾声收束",
    category: "PLOT_PACING",
    triggerIntents: ["DRAFT", "EXPAND"],
    ruleInstruction: "章末避免总结性陈词或说教；在关键信息刚露出冰山一角、人物做出不可逆选择或外部威胁突然敲门的瞬间切断章节。",
    priority: 75,
  },
  {
    id: "procedural:dialogue:subtext",
    name: "人物对白潜台词法则",
    category: "CHARACTER_VOICE",
    triggerIntents: ["REWRITE", "DRAFT"],
    ruleInstruction: "人物说话绝不直接解释自己的真实全部动机；让两人的回答有错位与交锋；配合不经意的小动作（擦杯子、看手表、整理衣领）表现内心情绪。",
    priority: 70,
  },
];

export function createWorkingMemory(params: {
  activeGoal: string;
  activeIntent?: string;
  targetFiles?: string[];
  mentionedEntities?: string[];
  tokenBudget?: number;
  now?: number;
}): WorkingMemory {
  return {
    activeGoal: String(params.activeGoal || "").trim(),
    activeIntent: params.activeIntent,
    targetFiles: Array.isArray(params.targetFiles) ? [...params.targetFiles] : [],
    mentionedEntities: Array.isArray(params.mentionedEntities) ? [...params.mentionedEntities] : [],
    scratchpad: {},
    tokenBudget: Math.max(1000, Number(params.tokenBudget) || 80_000),
    tokensUsed: 0,
    updatedAt: params.now ?? Date.now(),
  };
}

export function matchProceduralRules(
  rules: ProceduralRule[],
  intent: string,
  style?: string,
): ProceduralRule[] {
  const normIntent = String(intent || "").toUpperCase();
  const normStyle = String(style || "").trim().toLowerCase();

  return (Array.isArray(rules) ? rules : [])
    .filter((rule) => {
      if (!rule) return false;
      const intentMatch = rule.triggerIntents.some((i) => i.toUpperCase() === normIntent);
      if (!intentMatch) return false;
      if (rule.applicableStyles && rule.applicableStyles.length > 0) {
        if (!normStyle) return false;
        return rule.applicableStyles.some((s) => normStyle.includes(s.toLowerCase()));
      }
      return true;
    })
    .sort((a, b) => (b.priority || 0) - (a.priority || 0));
}

export function buildTieredMemoryContext(
  system: TieredMemorySystem,
  options: {
    maxCharacters?: number;
    includeProposedLongTerm?: boolean;
    style?: string;
  } = {},
): string {
  const maxChars = options.maxCharacters ?? 16_000;
  const sections: string[] = [];

  // 1. Procedural Memory (writing rules & techniques matching current intent)
  const matchedRules = matchProceduralRules(
    system.procedural || BUILTIN_PROCEDURAL_RULES,
    system.working.activeIntent || "CHAT",
    options.style,
  );
  if (matchedRules.length > 0) {
    const ruleTexts = matchedRules.map((rule) => {
      let text = `• 【${rule.name}】: ${rule.ruleInstruction}`;
      if (rule.exemplarFewShot) text += `\n  参考范例：\n  ${rule.exemplarFewShot.replace(/\n/g, "\n  ")}`;
      return text;
    });
    sections.push(`[程序记忆（作者写作技法与程序化规则）]\n${ruleTexts.join("\n\n")}`);
  }

  // 2. Working Memory (active scope & goals)
  const workingParts: string[] = [];
  if (system.working.activeGoal) workingParts.push(`当前任务目标：${system.working.activeGoal}`);
  if (system.working.targetFiles.length > 0) workingParts.push(`涉及文件：${system.working.targetFiles.join(", ")}`);
  if (system.working.mentionedEntities.length > 0) workingParts.push(`核心关注实体：${system.working.mentionedEntities.join(", ")}`);
  if (workingParts.length > 0) {
    sections.push(`[工作记忆（当前轮次活跃目标与焦点）]\n${workingParts.join("\n")}`);
  }

  // 3. Session Memory (decisions & preferences)
  const sessionCtx = memoryContext(system.session, true);
  if (sessionCtx) {
    sections.push(sessionCtx);
  }

  // 4. Project Long-Term Memory (confirmed facts & world setting)
  const longTermItems = (Array.isArray(system.longTerm) ? system.longTerm : []).filter((item) => {
    if (!item) return false;
    if (item.status === "CONFIRMED") return true;
    if (options.includeProposedLongTerm && item.status === "PROPOSED") return true;
    return false;
  });

  if (longTermItems.length > 0) {
    const lines = longTermItems.slice(0, 16).map((item) => {
      const tag = item.status === "PROPOSED" ? "[待确认]" : "[已确认]";
      const subj = item.subject ? `${item.subject} ` : "";
      return `- ${tag} [${item.kind}] ${subj}${item.content}`;
    });
    sections.push(`[项目长期记忆（经确认的世界观设定与跨章节事实）]\n${lines.join("\n")}`);
  }

  return sections.join("\n\n").slice(0, maxChars);
}
