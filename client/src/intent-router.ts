export type AgentIntent = "CHAT" | "DRAFT" | "REWRITE" | "EXPAND" | "CONSISTENCY_CHECK" | "WORLD_QUERY" | "PLAN" | "FILE_EDIT" | "EXPORT";

export type IntentResult = {
  intent: AgentIntent;
  slots: Record<string, string | string[]>;
  confidence: number;
  evidence: string[];
  ambiguous: boolean;
};

type Classifier = (input: string) => Promise<Partial<IntentResult> | null>;

import { classifyIntentModel } from "./intent-model.ts";

const rules: Array<{ intent: AgentIntent; pattern: RegExp; evidence: string }> = [
  { intent: "CONSISTENCY_CHECK", pattern: /(一致性|矛盾|OOC|检查|核对|consistency|check)/i, evidence: "consistency-keyword" },
  { intent: "PLAN", pattern: /(计划|规划|步骤|拆解|大纲|plan|outline|break down)/i, evidence: "planning-keyword" },
  { intent: "WORLD_QUERY", pattern: /(世界观|设定|地点|阵营|时间线|能力|物品|规则|地理位置|人物(?:资料|关系|背景|档案|身份)|角色(?:资料|关系|设定|身份)|查询.{0,12}(?:人物|地点|阵营|设定|规则)|world|lore|character|timeline)/i, evidence: "world-keyword" },
  { intent: "REWRITE", pattern: /(改写|润色|重写|压缩|精简|rewrite|polish|condense|shorten|more concise|make.{0,12}concise)/i, evidence: "rewrite-keyword" },
  { intent: "EXPAND", pattern: /(扩写|展开|续写|expand|continue)/i, evidence: "expand-keyword" },
  { intent: "DRAFT", pattern: /(起草|写一段|写出|生成.{0,8}(?:正文|场景|章节)|创作|draft|write\s+(?:a\s+)?(?:scene|chapter|passage)|compose)/i, evidence: "draft-keyword" },
  { intent: "FILE_EDIT", pattern: /(写入|修改|删除|创建|替换|保存|加入|新增|添加|录入|更新文件|write|edit|delete|add to|update the .*file)/i, evidence: "file-operation-keyword" },
  { intent: "EXPORT", pattern: /(导出|下载|export|download)/i, evidence: "export-keyword" },
];

export function classifyIntentRules(input: string): IntentResult {
  const text = String(input || "").trim();
  const matches = rules.filter((rule) => rule.pattern.test(text));
  const hasWrite = /(写入|修改|删除|创建|替换|保存|加入|新增|添加|录入|更新\s*文件)/i.test(text)
    || /\b(?:write|edit|delete|add\s+to)\b/i.test(text)
    || /\bupdate\s+the\s+.*file\b/i.test(text);
  const worldOnly = matches.some((rule) => rule.intent === "WORLD_QUERY") && !hasWrite;
  const selected = matches.find((rule) => rule.intent === "CONSISTENCY_CHECK")
    ?? matches.find((rule) => rule.intent === "PLAN")
    ?? (worldOnly ? matches.find((rule) => rule.intent === "WORLD_QUERY") : undefined)
    ?? matches.find((rule) => rule.intent === "REWRITE")
    ?? matches.find((rule) => rule.intent === "EXPAND")
    ?? matches.find((rule) => rule.intent === "DRAFT")
    ?? matches.find((rule) => rule.intent === "FILE_EDIT")
    ?? matches.find((rule) => rule.intent === "EXPORT");
  const slots: Record<string, string | string[]> = {
    ...(matches.some((rule) => rule.intent === "WORLD_QUERY") ? { context: "world" } : {}),
    ...(hasWrite ? { requiresWrite: "true" } : {}),
  };
  const files = [
    ...text.matchAll(/([A-Za-z0-9_\u3400-\u9fff.-]+[\\/][A-Za-z0-9_\u3400-\u9fff.-]+(?:[\\/][A-Za-z0-9_\u3400-\u9fff.-]+)*\.md)\b/gi),
    ...text.matchAll(/(?:^|[\s:："'“「（(])([A-Za-z0-9_\u3400-\u9fff.-]+\.md)\b/gi),
  ].map((match) => (match[1] || match[0]).replace(/\\/g, "/").replace(/^[\s:："'“「（(]+/, ""));
  if (files.length) slots.targetFiles = [...new Set(files)];
  const chapters = text.match(/第\s*(?:\d+|[一二三四五六七八九十百零两]+)\s*章\s*(?:到|至|[-~—])\s*第?\s*(?:\d+|[一二三四五六七八九十百零两]+)\s*章?/);
  if (chapters) slots.chapterRange = chapters[0].replace(/\s+/g, "");
  const style = text.match(/(?:按|用|以|改成|改为|为|采用)([\u3400-\u9fffA-Za-z0-9_-]{2,24}?)(?:风格|文风|语气)/)
    ?? text.match(/(?:按|用|以|改成|改为|为|采用)([\u3400-\u9fffA-Za-z0-9_-]{2,24}视角)/)
    ?? text.match(/(?:风格|文风|语气|视角)\s*[:：]\s*([\u3400-\u9fffA-Za-z0-9_-]{2,24})/);
  if (style) slots.style = style[1];
  if (/(全文|全书|整本|全部章节|整个作品|全篇|全稿|whole book|entire manuscript)/i.test(text)) slots.operationScope = "book";
  else if (/(选中|选区|这一段|这段|selected text|selection)/i.test(text)) slots.operationScope = "selection";
  return {
    intent: selected?.intent ?? "CHAT",
    slots,
    confidence: selected ? (matches.length > 1 && selected.intent !== "WORLD_QUERY" ? 0.78 : 0.86) : 0.45,
    evidence: matches.map((rule) => rule.evidence),
    ambiguous: matches.length > 1 && new Set(matches.map((rule) => rule.intent)).size > 1,
  };
}

export async function classifyIntent(input: string, classifier?: Classifier): Promise<IntentResult> {
  let result = classifyIntentRules(input);
  if (result.ambiguous || result.confidence < 0.86) {
    const supplement = await (classifier ?? (async (text) => classifyIntentModel(text)))(input);
    const supported = supplement?.intent === "CHAT" || rules.some((rule) => rule.intent === supplement?.intent);
    const classifierConfidence = Number(supplement?.confidence ?? 0);
    const rulelessChat = result.intent === "CHAT" && result.evidence.length === 0;
    const explicitWriteConflict = result.slots.requiresWrite === "true" && supplement?.intent === "WORLD_QUERY";
    if (supported && supplement?.intent && !explicitWriteConflict && classifierConfidence >= (rulelessChat ? 0.65 : 0.5)) {
      result = { ...result, ...supplement, slots: { ...result.slots, ...(supplement.slots ?? {}) }, evidence: [...result.evidence, ...(supplement.evidence ?? ["classifier"])], ambiguous: !!supplement.ambiguous };
    }
  }
  return result;
}
