export type ConversationMessageLike = {
  id?: string;
  messageId?: string;
  role?: string;
  content?: string | Array<string | { text?: string; content?: string }>;
};

export type ConversationMemoryStorage = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};

export type ConversationMemoryOptions = {
  maxMessagesBeforeSummary?: number;
  maxCharactersBeforeSummary?: number;
  recentMessages?: number;
  maxSourceCharacters?: number;
  maxSummaryCharacters?: number;
  now?: number;
};

const DEFAULTS = { maxMessagesBeforeSummary: 48, maxCharactersBeforeSummary: 60_000, recentMessages: 32, maxSourceCharacters: 72_000, maxSummaryCharacters: 12_000 };

export function conversationMessageRole(message: ConversationMessageLike): string {
  return String(message && message.role || "").toLowerCase();
}

export function conversationMessageId(message: ConversationMessageLike): string {
  return String(message && (message.id || message.messageId) || "");
}

export function conversationMessageText(message: ConversationMessageLike): string {
  const content = message && message.content;
  if (typeof content === "string") return content;
  if (Array.isArray(content)) return content.map((part) => typeof part === "string" ? part : String(part && (part.text || part.content) || "")).filter(Boolean).join("\n");
  return "";
}

export async function conversationFingerprint(messages: ConversationMessageLike[]): Promise<string> {
  const source = (Array.isArray(messages) ? messages : []).map((message) => `${conversationMessageRole(message)}\n${conversationMessageId(message)}\n${conversationMessageText(message)}`).join("\n\u001e\n");
  if (globalThis.crypto?.subtle && typeof TextEncoder === "function") {
    try {
      const digest = await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(source));
      return Array.from(new Uint8Array(digest)).map((byte) => byte.toString(16).padStart(2, "0")).join("");
    } catch { /* Use the deterministic local hash when Web Crypto is unavailable. */ }
  }
  let first = 2166136261;
  let second = 0x9e3779b9;
  for (let index = 0; index < source.length; index++) {
    const code = source.charCodeAt(index);
    first = Math.imul(first ^ code, 16777619) >>> 0;
    second = (Math.imul(second ^ code, 2246822519) + index) >>> 0;
  }
  return `${source.length}:${first.toString(16)}:${second.toString(16)}`;
}

export function extractiveConversationSummary(messages: ConversationMessageLike[], maxCharacters = DEFAULTS.maxSummaryCharacters): string {
  const lines: string[] = [];
  for (const message of Array.isArray(messages) ? messages : []) {
    const role = conversationMessageRole(message);
    const content = conversationMessageText(message).trim();
    if (!content || (role !== "user" && role !== "assistant")) continue;
    lines.push(`${role === "user" ? "用户" : "助手"}：${content.replace(/\s+/g, " ").slice(0, 320)}`);
  }
  return lines.slice(0, 24).join("\n").slice(0, maxCharacters);
}

export async function summarizeConversation(
  messages: ConversationMessageLike[],
  cacheKey: string,
  storage: ConversationMemoryStorage,
  summarize: (source: string) => Promise<string>,
  options: ConversationMemoryOptions = {},
): Promise<string> {
  const limits = { ...DEFAULTS, ...options };
  const items = Array.isArray(messages) ? messages : [];
  const characters = items.reduce((total, item) => total + conversationMessageText(item).length, 0);
  if (items.length <= limits.maxMessagesBeforeSummary && characters <= limits.maxCharactersBeforeSummary) return "";

  const fingerprint = await conversationFingerprint(items);
  try {
    const cached = JSON.parse(storage.getItem(cacheKey) || "null");
    if (cached && cached.fingerprint === fingerprint && typeof cached.content === "string") return cached.content;
  } catch { /* Recompute a malformed or stale cache entry. */ }

  const older = items.slice(0, Math.max(1, items.length - limits.recentMessages)).filter((item) => {
    const role = conversationMessageRole(item);
    return role === "user" || role === "assistant";
  });
  const source = older.map((item) => `${conversationMessageRole(item) === "user" ? "用户" : "助手"}：${conversationMessageText(item).slice(0, 2400)}`).join("\n\n").slice(0, limits.maxSourceCharacters);
  let summary = "";
  if (source) {
    try { summary = String(await summarize(source) || "").trim().slice(0, limits.maxSummaryCharacters); }
    catch { /* Keep the extractive fallback available when a provider is offline. */ }
  }
  if (!summary) summary = extractiveConversationSummary(older, limits.maxSummaryCharacters);
  try { storage.setItem(cacheKey, JSON.stringify({ fingerprint, content: summary, updatedAt: options.now ?? Date.now() })); }
  catch { /* A full local cache must not stop a chat turn. */ }
  return summary;
}

export function boundedConversationHistory(messages: ConversationMessageLike[], summary: string, maxMessages = 80, maxCharacters = 100_000): Array<{ role: "user" | "assistant"; content: string }> {
  const result: Array<{ role: "user" | "assistant"; content: string }> = [];
  let characters = 0;
  const items = Array.isArray(messages) ? messages : [];
  for (let index = items.length - 1; index >= 0 && result.length < maxMessages; index--) {
    const item = items[index];
    const role = conversationMessageRole(item);
    if (role !== "user" && role !== "assistant") continue;
    let content = conversationMessageText(item);
    if (!content) continue;
    if (characters + content.length > maxCharacters) {
      if (result.length) break;
      content = content.slice(-maxCharacters);
    }
    result.push({ role, content });
    characters += content.length;
  }
  result.reverse();
  if (summary) {
    result.splice(0, Math.max(0, result.length - 32));
    result.unshift({ role: "user", content: `[较早对话的本地摘要，仅作上下文参考]\n${String(summary).slice(0, DEFAULTS.maxSummaryCharacters)}` });
  }
  return result;
}
