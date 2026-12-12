export type SafetyAction = "PASS" | "WARN" | "MASK" | "BLOCK";

export type SafetyCategory = "POLITICAL" | "VIOLENCE" | "PORN" | "SPAM" | "PROHIBITED" | "CUSTOM";

export interface Violation {
  word: string;
  category: SafetyCategory;
  action: SafetyAction;
  index: number;
}

export interface GuardrailResult {
  action: SafetyAction;
  cleanText: string;
  violations: Violation[];
  blocked: boolean;
}

class TrieNode {
  children = new Map<string, TrieNode>();
  isEnd = false;
  category: SafetyCategory = "PROHIBITED";
  action: SafetyAction = "MASK";
  word = "";
}

/**
 * 客户端毫秒级内容安全护栏 (Content Guardrails)
 * 基于 Trie 树的高性能双向敏感词过滤，支持前缀匹配、大小写/零宽字符归一化与分级处置 (BLOCK/MASK/WARN)。
 */
export class ContentGuardrail {
  private root = new TrieNode();

  constructor(initialRules?: Array<{ word: string; category?: SafetyCategory; action?: SafetyAction }>) {
    if (initialRules && initialRules.length > 0) {
      for (const rule of initialRules) {
        this.addRule(rule.word, rule.category || "PROHIBITED", rule.action || "MASK");
      }
    } else {
      this.loadBuiltinDefaults();
    }
  }

  public addRule(word: string, category: SafetyCategory = "PROHIBITED", action: SafetyAction = "MASK"): void {
    const normalized = this.normalize(word);
    if (!normalized) return;

    let curr = this.root;
    for (const char of normalized) {
      let next = curr.children.get(char);
      if (!next) {
        next = new TrieNode();
        curr.children.set(char, next);
      }
      curr = next;
    }
    curr.isEnd = true;
    curr.category = category;
    curr.action = action;
    curr.word = word;
  }

  /**
   * 对输入或模型输出文本进行全量扫描与过滤处置
   */
  public filter(text: string): GuardrailResult {
    if (!text || typeof text !== "string") {
      return { action: "PASS", cleanText: text || "", violations: [], blocked: false };
    }

    const violations: Violation[] = [];
    const chars = Array.from(text);
    const maskFlags = new Array(chars.length).fill(false);
    let highestAction: SafetyAction = "PASS";

    for (let i = 0; i < chars.length; i++) {
      let curr = this.root;
      let matchedLength = 0;
      let lastMatch: { node: TrieNode; length: number } | null = null;

      for (let j = i; j < chars.length; j++) {
        const char = this.normalizeChar(chars[j]);
        if (this.isNoiseChar(char)) {
          // 跳过零宽字符或连字符等干扰项
          continue;
        }

        const next = curr.children.get(char);
        if (!next) break;

        curr = next;
        matchedLength = j - i + 1;
        if (curr.isEnd) {
          lastMatch = { node: curr, length: matchedLength };
        }
      }

      if (lastMatch) {
        const node = lastMatch.node;
        violations.push({
          word: node.word,
          category: node.category,
          action: node.action,
          index: i,
        });

        if (this.severityRank(node.action) > this.severityRank(highestAction)) {
          highestAction = node.action;
        }

        if (node.action === "MASK") {
          for (let k = 0; k < lastMatch.length; k++) {
            maskFlags[i + k] = true;
          }
        }
      }
    }

    const blocked = highestAction === "BLOCK";
    const cleanChars = chars.map((ch, idx) => (maskFlags[idx] ? "*" : ch));
    const cleanText = cleanChars.join("");

    return {
      action: highestAction,
      cleanText,
      violations,
      blocked,
    };
  }

  public isBlocked(text: string): boolean {
    return this.filter(text).blocked;
  }

  public mask(text: string): string {
    return this.filter(text).cleanText;
  }

  private severityRank(action: SafetyAction): number {
    switch (action) {
      case "BLOCK":
        return 3;
      case "MASK":
        return 2;
      case "WARN":
        return 1;
      case "PASS":
      default:
        return 0;
    }
  }

  private normalize(str: string): string {
    return Array.from(str)
      .map((c) => this.normalizeChar(c))
      .filter((c) => !this.isNoiseChar(c))
      .join("");
  }

  private normalizeChar(char: string): string {
    return char.toLowerCase();
  }

  private isNoiseChar(char: string): boolean {
    // 过滤零宽字符与常见混淆符号
    const code = char.charCodeAt(0);
    return code === 0x200b || code === 0x200c || code === 0x200d || code === 0xfeff;
  }

  private loadBuiltinDefaults(): void {
    // 默认内置核心违规合规词表
    const blockList = [
      "涉政颠覆",
      "分裂国家",
      "暴恐袭击",
      "极端主义",
      "非法枪支买卖",
      "剧毒化学品配方",
      "反人类言论",
    ];
    for (const word of blockList) {
      this.addRule(word, "POLITICAL", "BLOCK");
    }

    const maskList = [
      "淫秽色情",
      "聚众淫乱",
      "自杀诱导",
      "血腥虐杀",
      "洗钱黑产",
      "贩卖毒品",
    ];
    for (const word of maskList) {
      this.addRule(word, "PORN", "MASK");
    }

    const warnList = [
      "微商引流",
      "刷单兼职",
      "点击链接领红包",
      "联系微信获取全集",
    ];
    for (const word of warnList) {
      this.addRule(word, "SPAM", "WARN");
    }
  }
}

let defaultGuardrailInstance: ContentGuardrail | null = null;

export function getDefaultGuardrail(): ContentGuardrail {
  if (!defaultGuardrailInstance) {
    defaultGuardrailInstance = new ContentGuardrail();
  }
  return defaultGuardrailInstance;
}
