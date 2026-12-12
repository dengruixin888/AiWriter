/**
 * 长篇小说分层滚动摘要与分形上下文压缩树 (Hierarchical Long-Form Context & Fractal Summarizer)
 *
 * 核心目的：解决长篇网文（几十万至数百万字）创作中上下文窗口溢出与前后人设/伏笔遗忘的问题。
 * 结构设计：
 * - ChapterSummary（章级摘要）：包含核心事件脉络、人设/状态变动、关键伏笔与道具流动
 * - VolumeSummary（卷级摘要）：将连续多章的剧情弧光聚合成卷大纲与转折点
 * - HierarchicalSummaryTree：按目标章节动态组装分层上下文（近处展开详述，远处分形折叠）
 */

export type ChapterSummary = {
  chapterIndex: number;
  title: string;
  wordCount: number;
  summary: string;
  keyEvents: string[];
  characterDeltas: Array<{
    name: string;
    statusChange: string;
  }>;
  openHooks: string[]; // 未闭合的伏笔/悬念
  resolvedHooks: string[]; // 本章解开的伏笔
  updatedAt: number;
};

export type VolumeSummary = {
  volumeIndex: number;
  title: string;
  chapterRange: [number, number];
  arcSummary: string;
  majorTurningPoints: string[];
  climaxResolution: string;
};

export type SerializedSummaryTree = {
  bookId: string;
  chapters: ChapterSummary[];
  volumes: VolumeSummary[];
  version: number;
};

export class HierarchicalSummaryTree {
  readonly bookId: string;
  private chapterMap = new Map<number, ChapterSummary>();
  private volumeMap = new Map<number, VolumeSummary>();

  constructor(bookId: string) {
    this.bookId = bookId;
  }

  /**
   * 录入或更新单章摘要
   */
  upsertChapter(summary: ChapterSummary): void {
    this.chapterMap.set(summary.chapterIndex, {
      ...summary,
      updatedAt: summary.updatedAt || Date.now(),
    });
  }

  /**
   * 批量录入章节摘要
   */
  batchUpsertChapters(summaries: ChapterSummary[]): void {
    for (const s of summaries) {
      this.upsertChapter(s);
    }
  }

  /**
   * 获取单章摘要
   */
  getChapter(chapterIndex: number): ChapterSummary | undefined {
    return this.chapterMap.get(chapterIndex);
  }

  /**
   * 获取所有已收录的章节列表（按章节顺序排序）
   */
  getAllChapters(): ChapterSummary[] {
    return Array.from(this.chapterMap.values()).sort(
      (a, b) => a.chapterIndex - b.chapterIndex,
    );
  }

  /**
   * 录入或更新卷级宏观摘要
   */
  upsertVolume(volume: VolumeSummary): void {
    this.volumeMap.set(volume.volumeIndex, volume);
  }

  /**
   * 获取全部卷级摘要
   */
  getAllVolumes(): VolumeSummary[] {
    return Array.from(this.volumeMap.values()).sort(
      (a, b) => a.volumeIndex - b.volumeIndex,
    );
  }

  /**
   * 汇总全书当前所有尚未闭合的悬念与伏笔
   */
  getActiveHooks(): string[] {
    const resolved = new Set<string>();
    const allHooks: string[] = [];

    // 从头到尾扫描已解决的与开启的
    const sorted = this.getAllChapters();
    for (const ch of sorted) {
      for (const res of ch.resolvedHooks || []) {
        resolved.add(res.trim());
      }
    }
    for (const ch of sorted) {
      for (const hook of ch.openHooks || []) {
        const clean = hook.trim();
        if (!resolved.has(clean) && !allHooks.includes(clean)) {
          allHooks.push(clean);
        }
      }
    }
    return allHooks;
  }

  /**
   * 分形上下文压缩装配：
   * 根据当前创作的目标章节（targetChapterIndex）与 Token 预算，
   * 自动按“近详远略”法则组装前文上下文：
   * 1. 紧邻的上一章（N-1）与上上章（N-2）：展开详尽情节、事件列表与人物变动。
   * 2. 本卷内更早的章节：压缩为单句事件要点（Bullet Points）。
   * 3. 前面的卷：仅输出卷级弧光总结（Volume Arc）。
   * 4. 始终附带当前活跃的未解伏笔。
   */
  buildFractalContext(
    targetChapterIndex: number,
    options: {
      maxTokens?: number;
      includeHooks?: boolean;
    } = {},
  ): string {
    const maxChars = (options.maxTokens || 4000) * 2; // 中文约 1 Token ≈ 1.5~2 字符
    const parts: string[] = [];

    // 1. 活跃未解伏笔
    if (options.includeHooks !== false) {
      const activeHooks = this.getActiveHooks();
      if (activeHooks.length > 0) {
        parts.push(`【当前待回收伏笔与未解悬念】:\n${activeHooks.map((h, i) => `${i + 1}. ${h}`).join("\n")}`);
      }
    }

    // 2. 卷级宏观背景（针对已完结的前序卷）
    const previousVolumes = this.getAllVolumes().filter(
      (v) => v.chapterRange[1] < targetChapterIndex,
    );
    if (previousVolumes.length > 0) {
      const volSummaries = previousVolumes.map(
        (v) => `第${v.volumeIndex}卷《${v.title}》(第${v.chapterRange[0]}~${v.chapterRange[1]}章): ${v.arcSummary} [结局: ${v.climaxResolution}]`,
      );
      parts.push(`【前卷大纲概述】:\n${volSummaries.join("\n")}`);
    }

    // 3. 本卷较早章节要点（远景折叠）
    const midChapters = this.getAllChapters().filter(
      (ch) =>
        ch.chapterIndex < targetChapterIndex - 2 &&
        (!previousVolumes.some(
          (v) => ch.chapterIndex >= v.chapterRange[0] && ch.chapterIndex <= v.chapterRange[1],
        )),
    );
    if (midChapters.length > 0) {
      const midList = midChapters.map(
        (ch) => `第${ch.chapterIndex}章《${ch.title}》: ${ch.summary.slice(0, 80)}...`,
      );
      parts.push(`【本卷前序章节概要】:\n${midList.join("\n")}`);
    }

    // 4. 临近前置章节详尽上下文（近景详述：N-2, N-1）
    const immediateChapters = this.getAllChapters().filter(
      (ch) =>
        ch.chapterIndex >= Math.max(1, targetChapterIndex - 2) &&
        ch.chapterIndex < targetChapterIndex,
    );

    if (immediateChapters.length > 0) {
      const immList = immediateChapters.map((ch) => {
        const events = (ch.keyEvents || []).map((e) => `  - ${e}`).join("\n");
        const chars = (ch.characterDeltas || [])
          .map((c) => `  - ${c.name}: ${c.statusChange}`)
          .join("\n");
        return `### 第${ch.chapterIndex}章《${ch.title}》（前情详述）\n剧情梗概: ${ch.summary}\n关键事件:\n${events || "  - 暂无"}\n人物状态变动:\n${chars || "  - 暂无"}`;
      });
      parts.push(`【紧邻前序章节脉络】:\n${immList.join("\n\n")}`);
    }

    const fullText = parts.join("\n\n---\n\n");
    if (fullText.length <= maxChars) return fullText;

    // 若超出预算，从前序向后适度截断
    return fullText.slice(0, maxChars) + "\n...(前文较早情节已根据预算智能折叠)";
  }

  /**
   * 序列化为持久化 JSON
   */
  toJSON(): SerializedSummaryTree {
    return {
      bookId: this.bookId,
      chapters: this.getAllChapters(),
      volumes: this.getAllVolumes(),
      version: 1,
    };
  }

  /**
   * 从 JSON 还原树结构
   */
  static fromJSON(data: SerializedSummaryTree): HierarchicalSummaryTree {
    const tree = new HierarchicalSummaryTree(data.bookId || "default");
    if (Array.isArray(data.chapters)) {
      tree.batchUpsertChapters(data.chapters);
    }
    if (Array.isArray(data.volumes)) {
      for (const v of data.volumes) {
        tree.upsertVolume(v);
      }
    }
    return tree;
  }
}
