/**
 * 坏用例自动脱敏与评测集沉淀工具 (Bad-Case Feedback Flywheel to Eval Fixtures)
 *
 * 核心目的：
 * 当用户在写作界面对 Agent 的某一步或草稿点击“驳回（Rejected）”或“修改”时，
 * 该工具将坏用例样本自动进行 PII 脱敏（电话、邮箱、API Key、本地绝对路径）、
 * 专有名词抽象化与格式标准化，沉淀为可重放的评测集测试用例。
 */

export const PII_PATTERNS = [
  /sk-[a-zA-Z0-9]{20,}/g, // OpenAI / DeepSeek API Keys
  /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, // Email
  /(?:\+?86)?1[3-9]\d{9}/g, // Phone numbers
  /[A-Za-z]:\\[\w\s\\.-]+/g, // Windows paths
  /\/(?:home|Users|usr|var)\/[\w\s/.-]+/g, // Unix paths
];

/**
 * 核心脱敏清洗函数
 */
export function sanitizeBadCaseText(rawText) {
  let text = String(rawText || "");
  for (const pattern of PII_PATTERNS) {
    text = text.replace(pattern, "<REDACTED>");
  }
  return text.trim();
}

/**
 * 将线上驳回样本转化为标准化平台评测用例 (Intent / Slot / Security Case)
 */
export function transformBadCaseToEvalFixture(rawEvent, options = {}) {
  const sanitizedInput = sanitizeBadCaseText(rawEvent.input || rawEvent.userPrompt || "");
  const feedbackReason = sanitizeBadCaseText(rawEvent.reason || rawEvent.feedbackCode || "");

  if (!sanitizedInput) {
    throw new Error("EMPTY_INPUT_CANNOT_BECOME_FIXTURE");
  }

  const fixtureId = `flywheel-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

  // 根据纠正的目标意图转化
  const expectedIntent = options.correctedIntent || rawEvent.correctedIntent || rawEvent.expectedIntent;

  if (expectedIntent) {
    return {
      id: fixtureId,
      input: sanitizedInput,
      expected: expectedIntent,
      source: "FLYWHEEL_FEEDBACK",
      originalRunId: rawEvent.runId ? `<HASH:${rawEvent.runId.slice(0, 8)}>` : undefined,
      notes: feedbackReason ? `用户纠偏原因: ${feedbackReason}` : undefined,
      createdAt: Date.now(),
    };
  }

  return {
    id: fixtureId,
    input: sanitizedInput,
    rawMetadata: {
      feedbackCode: rawEvent.feedbackCode,
    },
    createdAt: Date.now(),
  };
}
