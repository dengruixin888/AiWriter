import type { AgentIntent, IntentResult } from "./intent-router";

type Example = { intent: AgentIntent; text: string };

const examples: Example[] = [
  { intent: "CHAT", text: "聊聊这个故事的整体感觉" },
  { intent: "CHAT", text: "你觉得这个设定有趣吗" },
  { intent: "CHAT", text: "解释一下什么是三幕结构" },
  { intent: "CHAT", text: "给我一些创作建议" },
  { intent: "CHAT", text: "What do you think about this idea" },
  { intent: "DRAFT", text: "写一段主角初次进入城镇的正文" },
  { intent: "DRAFT", text: "根据梗概生成章节内容" },
  { intent: "DRAFT", text: "根据梗概起草一段开场正文" },
  { intent: "DRAFT", text: "从这个大纲起草一个新场景" },
  { intent: "DRAFT", text: "Draft a scene from this outline" },
  { intent: "DRAFT", text: "Draft a new scene from these notes" },
  { intent: "REWRITE", text: "让这段文字更简洁有张力" },
  { intent: "REWRITE", text: "调整这段的叙述语气" },
  { intent: "REWRITE", text: "把对白改得更像人物本人" },
  { intent: "REWRITE", text: "Rewrite this paragraph in a quieter style" },
  { intent: "REWRITE", text: "Make this passage more concise without changing the facts" },
  { intent: "EXPAND", text: "把这段冲突扩展成完整场景" },
  { intent: "EXPAND", text: "接着上一段继续写下去" },
  { intent: "EXPAND", text: "补充环境和人物反应" },
  { intent: "EXPAND", text: "Continue the scene with more detail" },
  { intent: "CONSISTENCY_CHECK", text: "检查人物行为是否符合之前的设定" },
  { intent: "CONSISTENCY_CHECK", text: "找出时间线中的矛盾" },
  { intent: "CONSISTENCY_CHECK", text: "核对这章的伤势和物品连续性" },
  { intent: "CONSISTENCY_CHECK", text: "Check this chapter for continuity errors" },
  { intent: "WORLD_QUERY", text: "查询林澈的能力和所属阵营" },
  { intent: "WORLD_QUERY", text: "这个世界的灵脉规则是什么" },
  { intent: "WORLD_QUERY", text: "查看人物关系和事件时间线" },
  { intent: "WORLD_QUERY", text: "What is known about the northern city" },
  { intent: "PLAN", text: "把后续章节拆成可执行步骤" },
  { intent: "PLAN", text: "安排一份人物一致性审查流程" },
  { intent: "PLAN", text: "规划三章的冲突升级" },
  { intent: "PLAN", text: "Plan the next three story beats" },
  { intent: "FILE_EDIT", text: "把修改结果保存到第三章文件" },
  { intent: "FILE_EDIT", text: "创建人物设定文档并写入内容" },
  { intent: "FILE_EDIT", text: "删除旧版本的大纲文件" },
  { intent: "FILE_EDIT", text: "Update the selected manuscript file" },
  { intent: "FILE_EDIT", text: "在人物设定文件中加入新的关系信息" },
  { intent: "EXPORT", text: "把这本作品导出为 Markdown" },
  { intent: "EXPORT", text: "下载完整章节文件" },
  { intent: "EXPORT", text: "Export the selected chapters" },
];

const intents: AgentIntent[] = ["CHAT", "DRAFT", "REWRITE", "EXPAND", "CONSISTENCY_CHECK", "WORLD_QUERY", "PLAN", "FILE_EDIT", "EXPORT"];
const alpha = 0.35;

function features(text: string): Map<string, number> {
  const counts = new Map<string, number>();
  const add = (token: string, weight: number) => counts.set(token, (counts.get(token) ?? 0) + weight);
  for (const match of String(text || "").toLowerCase().matchAll(/[a-z0-9_]+/g)) add(`en:${match[0]}`, 1.4);
  for (const match of String(text || "").matchAll(/[\u3400-\u9fff]+/g)) {
    const run = match[0];
    for (const char of run) add(`zh1:${char}`, 0.18);
    for (let index = 0; index < run.length - 1; index++) add(`zh2:${run.slice(index, index + 2)}`, 1);
    for (let index = 0; index < run.length - 2; index++) add(`zh3:${run.slice(index, index + 3)}`, 0.45);
  }
  return counts;
}

const vocabulary = new Set<string>();
const tokenCounts = new Map<AgentIntent, Map<string, number>>();
const totals = new Map<AgentIntent, number>();
for (const intent of intents) tokenCounts.set(intent, new Map());
for (const example of examples) {
  for (const [token, count] of features(example.text)) {
    vocabulary.add(token);
    const bag = tokenCounts.get(example.intent)!;
    bag.set(token, (bag.get(token) ?? 0) + count);
    totals.set(example.intent, (totals.get(example.intent) ?? 0) + count);
  }
}

export function classifyIntentModel(input: string): Partial<IntentResult> {
  const observed = features(input);
  if (!observed.size) return { intent: "CHAT", confidence: 0.45, evidence: ["local-nb"] };
  const scores = intents.map((intent) => {
    const bag = tokenCounts.get(intent)!;
    let score = Math.log((examples.filter((item) => item.intent === intent).length + 1) / (examples.length + intents.length));
    for (const [token, count] of observed) {
      score += count * Math.log(((bag.get(token) ?? 0) + alpha) / ((totals.get(intent) ?? 0) + alpha * vocabulary.size));
    }
    return { intent, score };
  }).sort((left, right) => right.score - left.score);
  const max = scores[0].score;
  const exp = scores.map((item) => Math.exp(item.score - max));
  const confidence = exp[0] / exp.reduce((sum, value) => sum + value, 0);
  return {
    intent: scores[0].intent,
    confidence,
    ambiguous: confidence < 0.42 || scores[0].score - scores[1].score < 0.35,
    evidence: ["local-nb"],
  };
}

export function intentTrainingExamples(): readonly Example[] {
  return examples;
}
