export type SessionMemoryRecord = {
  kind: "SUMMARY" | "DECISION" | "PREFERENCE" | "OPEN_QUESTION";
  content: string;
  sourceMessageIds?: string[];
  createdAt: number;
  expiresAt?: number;
};

export type SessionMemorySnapshot = {
  summary: string;
  records: SessionMemoryRecord[];
  updatedAt: number;
};

export type SessionMemoryMessage = {
  id?: string;
  role: string;
  content: string;
};

const MAX_SUMMARY = 12_000;
const MAX_RECORDS = 64;

export function compactSessionMemory(records: SessionMemoryRecord[], summary = "", now = Date.now()): SessionMemorySnapshot {
  const active = (Array.isArray(records) ? records : [])
    .filter((record) => record && typeof record.content === "string" && record.content.trim() && (!record.expiresAt || record.expiresAt > now))
    .slice(-MAX_RECORDS)
    .map((record) => ({ ...record, content: record.content.trim().slice(0, 1200) }));
  return { summary: String(summary || "").trim().slice(0, MAX_SUMMARY), records: active, updatedAt: now };
}

export function appendSessionMemory(snapshot: SessionMemorySnapshot | null, record: SessionMemoryRecord, now = Date.now()): SessionMemorySnapshot {
  const current = snapshot ?? { summary: "", records: [], updatedAt: Date.now() };
  const key = (item: SessionMemoryRecord) => `${item.kind}:${item.content.trim().toLocaleLowerCase()}`;
  const records = current.records.filter((item) => key(item) !== key(record));
  return compactSessionMemory([...records, record], current.summary, now);
}

export function extractSessionMemoryRecords(messages: SessionMemoryMessage[], now = Date.now()): SessionMemoryRecord[] {
  const items = Array.isArray(messages) ? messages.slice(-64) : [];
  const records: SessionMemoryRecord[] = [];
  for (let index = 0; index < items.length; index++) {
    const message = items[index];
    const role = String(message.role || "").toLowerCase();
    const content = String(message.content || "").replace(/\s+/g, " ").trim();
    if (role !== "user" || !content) continue;
    const sourceMessageIds = message.id ? [String(message.id)] : [];
    if (/(?:以后|今后|之后都|请始终|请保持|我偏好|我喜欢|我的写作习惯|prefer|from now on|always keep|I prefer)/i.test(content)) {
      records.push({ kind: "PREFERENCE", content: content.slice(0, 600), sourceMessageIds, createdAt: now });
    }
    if (/(?:决定|确认|设定为|采用|最终确定|本章安排|后续安排|保持设定|we decided|the decision is|set it to)/i.test(content)) {
      records.push({ kind: "DECISION", content: content.slice(0, 600), sourceMessageIds, createdAt: now });
    }
    const answered = items.slice(index + 1).some((candidate) => String(candidate.role || "").toLowerCase() === "assistant");
    if (!answered && /[?？]\s*$/.test(content)) {
      records.push({ kind: "OPEN_QUESTION", content: content.slice(0, 600), sourceMessageIds, createdAt: now, expiresAt: now + 7 * 24 * 60 * 60 * 1000 });
    }
  }
  return records;
}

export function mergeSessionMemory(snapshot: SessionMemorySnapshot | null, messages: SessionMemoryMessage[], summary = "", now = Date.now()): SessionMemorySnapshot {
  const current = snapshot ?? { summary: "", records: [], updatedAt: now };
  const answeredIds = new Set<string>();
  const items = Array.isArray(messages) ? messages : [];
  for (let index = 0; index < items.length; index++) {
    if (String(items[index].role || "").toLowerCase() !== "user") continue;
    if (!items.slice(index + 1).some((candidate) => String(candidate.role || "").toLowerCase() === "assistant")) continue;
    if (items[index].id) answeredIds.add(String(items[index].id));
  }
  let next = compactSessionMemory(current.records.filter((record) => record.kind !== "OPEN_QUESTION" || !(record.sourceMessageIds || []).some((id) => answeredIds.has(id))), summary || current.summary, now);
  for (const record of extractSessionMemoryRecords(items, now)) next = appendSessionMemory(next, record, now);
  return next;
}

export function memoryContext(snapshot: SessionMemorySnapshot | null, includeSummary = true): string {
  if (!snapshot) return "";
  const lines = [includeSummary && snapshot.summary ? `[会话摘要]\n${snapshot.summary}` : ""];
  if (snapshot.records.length) lines.push(`[会话决策与偏好]\n${snapshot.records.map((record) => `- ${record.kind}: ${record.content}`).join("\n")}`);
  return lines.filter(Boolean).join("\n\n").slice(0, MAX_SUMMARY + 6000);
}
