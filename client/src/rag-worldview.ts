import type { WorldGraphRecord } from "./world-graph.ts";
import { searchConfirmedWorldGraph } from "./world-graph.ts";

export type WorldChunk = {
  path: string;
  revision: string | number;
  chunk_index: number;
  content: string;
  score: number;
  semanticScore?: number;
  hybridScore?: number;
};

export type WorldSearchResult = {
  chunks: WorldChunk[];
  graphEntities: WorldGraphRecord[];
  graphFacts: WorldGraphRecord[];
  timelineConflicts: Array<{ subject: string; message: string }>;
};

export function cosineSimilarity(left: number[], right: number[]): number {
  if (!Array.isArray(left) || !Array.isArray(right) || !left.length || left.length !== right.length) {
    return -1;
  }
  let dot = 0;
  let leftNorm = 0;
  let rightNorm = 0;
  for (let i = 0; i < left.length; i++) {
    const a = Number(left[i]);
    const b = Number(right[i]);
    if (!Number.isFinite(a) || !Number.isFinite(b)) return -1;
    dot += a * b;
    leftNorm += a * a;
    rightNorm += b * b;
  }
  return leftNorm && rightNorm ? dot / Math.sqrt(leftNorm * rightNorm) : -1;
}

export function chunkDocument(
  path: string,
  revision: string | number,
  content: string,
  options: { chunkSize?: number; overlap?: number } = {},
): WorldChunk[] {
  const chunkSize = options.chunkSize ?? 1800;
  const overlap = options.overlap ?? 200;
  const step = Math.max(1, chunkSize - overlap);
  const chunks: WorldChunk[] = [];
  const text = String(content || "");

  if (!text.trim()) return [];

  let chunkIndex = 0;
  for (let start = 0; start < text.length; start += step, chunkIndex++) {
    const chunkText = text.slice(start, start + chunkSize);
    chunks.push({
      path,
      revision,
      chunk_index: chunkIndex,
      content: chunkText,
      score: 0,
    });
  }
  return chunks;
}

export function lexicalRankChunks(
  chunks: WorldChunk[],
  query: string,
): WorldChunk[] {
  const terms = (String(query || "").match(/[\u3400-\u9fff]{2,}|[A-Za-z0-9_-]{3,}/g) || []).map((t) =>
    t.toLowerCase(),
  );

  if (!terms.length) return chunks.slice();

  return chunks
    .map((chunk) => {
      const lower = chunk.content.toLowerCase();
      let score = 0;
      for (const term of terms) {
        let index = lower.indexOf(term);
        while (index >= 0) {
          score += 1;
          index = lower.indexOf(term, index + term.length);
        }
      }
      return { ...chunk, score };
    })
    .sort((a, b) => b.score - a.score);
}

export function reciprocalRankFusion(
  lexicalRanked: WorldChunk[],
  semanticScores: Map<string, number>,
  k = 60,
): WorldChunk[] {
  const chunkKey = (c: WorldChunk) => `${c.path}@${c.revision}#${c.chunk_index}`;

  const semanticRanked = lexicalRanked
    .map((chunk) => ({
      ...chunk,
      semanticScore: semanticScores.get(chunkKey(chunk)) ?? -1,
    }))
    .sort((a, b) => (b.semanticScore ?? -1) - (a.semanticScore ?? -1));

  const lexicalPositions = new Map<string, number>();
  lexicalRanked.forEach((c, idx) => lexicalPositions.set(chunkKey(c), idx + 1));

  const semanticPositions = new Map<string, number>();
  semanticRanked.forEach((c, idx) => semanticPositions.set(chunkKey(c), idx + 1));

  return lexicalRanked
    .map((chunk) => {
      const key = chunkKey(chunk);
      const lexPos = lexicalPositions.get(key) || lexicalRanked.length + 1;
      const semPos = semanticPositions.get(key) || lexicalRanked.length + 1;
      const hybridScore = 1 / (k + lexPos) + 1 / (k + semPos);
      return {
        ...chunk,
        semanticScore: semanticScores.get(key),
        hybridScore,
      };
    })
    .sort((a, b) => (b.hybridScore || 0) - (a.hybridScore || 0));
}

export function searchWorldview(params: {
  query: string;
  documents: Array<{ path: string; revision: string | number; content: string }>;
  graphRecords?: WorldGraphRecord[];
  vectorEmbeddings?: {
    queryVector?: number[];
    chunkVectors?: Map<string, number[]>;
  };
  limit?: number;
}): WorldSearchResult {
  const query = String(params.query || "").trim();
  const limit = Math.max(1, Math.min(32, params.limit ?? 8));

  let allChunks: WorldChunk[] = [];
  for (const doc of params.documents || []) {
    allChunks = allChunks.concat(chunkDocument(doc.path, doc.revision, doc.content));
  }

  const lexicalRanked = lexicalRankChunks(allChunks, query);

  let finalChunks: WorldChunk[];
  if (
    params.vectorEmbeddings?.queryVector &&
    params.vectorEmbeddings?.chunkVectors &&
    params.vectorEmbeddings.chunkVectors.size > 0
  ) {
    const qVec = params.vectorEmbeddings.queryVector;
    const simMap = new Map<string, number>();
    for (const [key, vec] of params.vectorEmbeddings.chunkVectors.entries()) {
      simMap.set(key, cosineSimilarity(qVec, vec));
    }
    finalChunks = reciprocalRankFusion(lexicalRanked, simMap).slice(0, limit);
  } else {
    finalChunks = lexicalRanked.slice(0, limit);
  }

  let graphEntities: WorldGraphRecord[] = [];
  let graphFacts: WorldGraphRecord[] = [];
  const timelineConflicts: Array<{ subject: string; message: string }> = [];

  if (Array.isArray(params.graphRecords) && params.graphRecords.length > 0) {
    const matchedGraph = searchConfirmedWorldGraph(params.graphRecords, query, 16);
    graphEntities = matchedGraph.filter((item) => item.kind === "ENTITY");
    graphFacts = matchedGraph.filter((item) => item.kind === "FACT");

    const timelineMap = new Map<string, WorldGraphRecord[]>();
    for (const fact of graphFacts) {
      if (fact.factType === "TIMELINE" && fact.subjectName && fact.predicate) {
        const key = `${fact.subjectName}::${fact.predicate}`;
        const group = timelineMap.get(key) || [];
        group.push(fact);
        timelineMap.set(key, group);
      }
    }

    for (const [key, group] of timelineMap.entries()) {
      if (group.length > 1) {
        const uniqueValues = new Set(group.map((f) => f.objectValue));
        if (uniqueValues.size > 1) {
          timelineConflicts.push({
            subject: group[0].subjectName || key,
            message: `时间线设定冲突: ${group.map((f) => `${f.temporalScope}: ${f.objectValue}`).join(" vs ")}`,
          });
        }
      }
    }
  }

  return {
    chunks: finalChunks,
    graphEntities,
    graphFacts,
    timelineConflicts,
  };
}
