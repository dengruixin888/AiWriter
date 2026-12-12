export type WorldGraphStatus = "PROPOSED" | "CONFIRMED" | "REJECTED" | "STALE";

export type WorldGraphRecord = {
  id: string;
  kind: "ENTITY" | "FACT";
  entityType?: string;
  factType?: "FACT" | "RELATIONSHIP" | "TIMELINE";
  canonicalName?: string;
  description?: string;
  subjectName?: string;
  predicate?: string;
  objectValue?: string;
  temporalScope?: string;
  evidence?: string;
  status: WorldGraphStatus;
  confidence: number;
  sourcePath: string;
  sourceRevision: string | number;
  sourceLine: number;
  updatedAt: number;
};

const entityLine = /^\s*(?:[-*]\s*)?实体\s*[:：]\s*([^|｜]+)[|｜]\s*([^|｜]+)(?:[|｜](.*))?$/i;
const entityHeading = /^\s{0,3}#{1,6}\s*(人物|角色|地点|阵营|物品|能力|事件)\s*[:：-]\s*(.+?)\s*$/;
const factLine = /^\s*(?:[-*]\s*)?(事实|关系|时间线)\s*[:：]\s*(.*?)\s*$/;

function entityType(input: string): string {
  const value = input.trim().toUpperCase();
  if (["人物", "角色", "CHARACTER"].includes(value)) return "CHARACTER";
  if (["地点", "LOCATION"].includes(value)) return "LOCATION";
  if (["阵营", "FACTION"].includes(value)) return "FACTION";
  if (["物品", "ITEM"].includes(value)) return "ITEM";
  if (["能力", "ABILITY"].includes(value)) return "ABILITY";
  if (["事件", "EVENT"].includes(value)) return "EVENT";
  return "OTHER";
}

function clean(value: string | undefined, limit: number): string {
  return String(value || "").trim().replace(/\s+/g, " ").slice(0, limit);
}

function hash(value: string): string {
  let result = 2166136261;
  for (let index = 0; index < value.length; index++) result = Math.imul(result ^ value.charCodeAt(index), 16777619) >>> 0;
  return result.toString(16).padStart(8, "0");
}

export function extractWorldGraph(sourcePath: string, sourceRevision: string | number, content: string, now = Date.now()): WorldGraphRecord[] {
  const records: WorldGraphRecord[] = [];
  String(content || "").split(/\r?\n/).forEach((raw, index) => {
    const line = raw.trim();
    if (!line) return;
    const explicitEntity = entityLine.exec(line);
    const heading = entityHeading.exec(line);
    if (explicitEntity || heading) {
      const typeStr = explicitEntity ? explicitEntity[1] : heading![1];
      let nameRaw = explicitEntity ? explicitEntity[2] : heading![2];
      let descRaw = explicitEntity ? explicitEntity[3] : "";
      if (heading && nameRaw.includes("|")) {
        const parts = nameRaw.split(/[|｜]/).map((p) => p.trim());
        nameRaw = parts[0];
        descRaw = parts.slice(1).join(" | ");
      }
      const name = clean(nameRaw, 240).replace(/\s+#+$/, "");
      if (name) records.push({
        id: "local:" + hash(sourcePath) + ":" + sourceRevision + ":" + (index + 1) + ":entity:" + hash(name + "\n" + clean(descRaw, 4000)),
        kind: "ENTITY",
        entityType: entityType(typeStr),
        canonicalName: name,
        description: clean(descRaw, 4000),
        status: "PROPOSED",
        confidence: 0.55,
        sourcePath,
        sourceRevision,
        sourceLine: index + 1,
        updatedAt: now,
      });
    }
    const fact = factLine.exec(line);
    if (!fact) return;
    const values = fact[2].split(/[|｜]/).map((value) => value.trim());
    const type = fact[1] === "关系" ? "RELATIONSHIP" : fact[1] === "时间线" ? "TIMELINE" : "FACT";
    const temporalScope = type === "TIMELINE" && values.length === 4 ? clean(values.shift(), 240) : "";
    if (values.length !== 3) return;
    const [subjectName, predicate, objectValue] = values.map((value) => clean(value, 2000));
    if (!subjectName || !predicate || !objectValue || (type === "TIMELINE" && !temporalScope)) return;
    records.push({
      id: "local:" + hash(sourcePath) + ":" + sourceRevision + ":" + (index + 1) + ":fact:" + hash(line),
      kind: "FACT",
      factType: type,
      subjectName,
      predicate,
      objectValue,
      temporalScope: temporalScope || undefined,
      evidence: line,
      status: "PROPOSED",
      confidence: 0.55,
      sourcePath,
      sourceRevision,
      sourceLine: index + 1,
      updatedAt: now,
    });
  });
  return records;
}

export function mergeWorldGraph(existing: WorldGraphRecord[], extracted: WorldGraphRecord[], now = Date.now(), currentSources: Array<{ path: string; revision: string | number }> = []): WorldGraphRecord[] {
  const nextRecords = Array.isArray(existing) ? existing.map((record) => ({ ...record })) : [];
  const extractedPaths = new Set(currentSources.map((source) => source.path));
  const currentRevisions = new Map<string, string>();
  for (const source of currentSources) currentRevisions.set(source.path, String(source.revision));
  for (const record of extracted) {
    extractedPaths.add(record.sourcePath);
    if (!currentRevisions.has(record.sourcePath)) currentRevisions.set(record.sourcePath, String(record.sourceRevision));
  }
  const extractedIds = new Set(extracted.map((record) => record.id));
  const merged = nextRecords.map((record) => {
    const current = currentRevisions.get(record.sourcePath);
    const sourceChanged = current !== undefined && (current !== String(record.sourceRevision) || (extractedPaths.has(record.sourcePath) && !extractedIds.has(record.id)));
    if (sourceChanged && record.status !== "STALE") return { ...record, status: "STALE" as const, updatedAt: now };
    return record;
  });
  const byId = new Map(merged.map((record) => [record.id, record]));
  for (const record of extracted) {
    const prior = byId.get(record.id);
    byId.set(record.id, { ...record, status: prior?.status ?? record.status, updatedAt: now });
  }
  return Array.from(byId.values()).slice(-5000);
}

export function searchConfirmedWorldGraph(records: WorldGraphRecord[], query: string, limit = 8): WorldGraphRecord[] {
  const terms = String(query || "").toLocaleLowerCase().match(/[\u3400-\u9fff]{2,}|[a-z0-9_-]{2,}/g) || [];
  if (!terms.length) return [];
  return (Array.isArray(records) ? records : [])
    .filter((record) => record.status === "CONFIRMED")
    .map((record) => {
      const text = [record.canonicalName, record.description, record.subjectName, record.predicate, record.objectValue, record.temporalScope, record.evidence].join(" ").toLocaleLowerCase();
      const score = terms.reduce((total, term) => total + (text.includes(term) ? 1 : 0), 0);
      return { record, score };
    })
    .filter((item) => item.score > 0)
    .sort((left, right) => right.score - left.score || right.record.confidence - left.record.confidence)
    .slice(0, Math.max(1, Math.min(50, limit)))
    .map((item) => item.record);
}

export function updateWorldGraphStatus(records: WorldGraphRecord[], id: string, status: WorldGraphStatus, now = Date.now()): WorldGraphRecord[] {
  return (Array.isArray(records) ? records : []).map((record) => record.id === id ? { ...record, status, updatedAt: now } : record);
}

export type VisualGraphNode = {
  id: string;
  label: string;
  category: string;
  status: WorldGraphStatus;
  confidence: number;
  description?: string;
  sourcePath: string;
  degree: number;
};

export type VisualGraphEdge = {
  id: string;
  source: string;
  target: string;
  label: string;
  factType: "FACT" | "RELATIONSHIP" | "TIMELINE";
  temporalScope?: string;
  conflict?: boolean;
};

export type VisualTimelineEvent = {
  id: string;
  scope: string;
  subject: string;
  predicate: string;
  object: string;
  sourcePath: string;
  conflict?: boolean;
};

export type VisualGraphData = {
  nodes: VisualGraphNode[];
  edges: VisualGraphEdge[];
  timeline: VisualTimelineEvent[];
  stats: {
    totalEntities: number;
    totalRelationships: number;
    totalTimelineEvents: number;
    conflictCount: number;
  };
};

export function exportVisualGraph(records: WorldGraphRecord[]): VisualGraphData {
  const nodesMap = new Map<string, VisualGraphNode>();
  const edges: VisualGraphEdge[] = [];
  const timeline: VisualTimelineEvent[] = [];
  let conflictCount = 0;

  for (const r of records) {
    if (r.kind === "ENTITY" && r.canonicalName) {
      const id = r.canonicalName;
      if (!nodesMap.has(id)) {
        nodesMap.set(id, {
          id,
          label: r.canonicalName,
          category: r.entityType || "OTHER",
          status: r.status,
          confidence: r.confidence,
          description: r.description,
          sourcePath: r.sourcePath,
          degree: 0,
        });
      }
    }
  }

  for (const r of records) {
    if (r.kind === "FACT" && r.subjectName && r.predicate && r.objectValue) {
      const source = r.subjectName;
      const target = r.objectValue;

      if (!nodesMap.has(source)) {
        nodesMap.set(source, {
          id: source,
          label: source,
          category: "IMPLICIT",
          status: r.status,
          confidence: r.confidence,
          sourcePath: r.sourcePath,
          degree: 0,
        });
      }
      if (!nodesMap.has(target)) {
        nodesMap.set(target, {
          id: target,
          label: target,
          category: "IMPLICIT",
          status: r.status,
          confidence: r.confidence,
          sourcePath: r.sourcePath,
          degree: 0,
        });
      }

      nodesMap.get(source)!.degree++;
      nodesMap.get(target)!.degree++;

      edges.push({
        id: r.id,
        source,
        target,
        label: r.predicate,
        factType: r.factType || "FACT",
        temporalScope: r.temporalScope,
        conflict: false,
      });

      if (r.factType === "TIMELINE" && r.temporalScope) {
        timeline.push({
          id: r.id,
          scope: r.temporalScope,
          subject: r.subjectName,
          predicate: r.predicate,
          object: r.objectValue,
          sourcePath: r.sourcePath,
          conflict: false,
        });
      }
    }
  }

  for (let i = 0; i < timeline.length; i++) {
    for (let j = i + 1; j < timeline.length; j++) {
      const a = timeline[i];
      const b = timeline[j];
      if (a.scope === b.scope && a.subject === b.subject && a.predicate === b.predicate && a.object !== b.object) {
        a.conflict = true;
        b.conflict = true;
        conflictCount++;
      }
    }
  }

  return {
    nodes: Array.from(nodesMap.values()),
    edges,
    timeline,
    stats: {
      totalEntities: nodesMap.size,
      totalRelationships: edges.length,
      totalTimelineEvents: timeline.length,
      conflictCount,
    },
  };
}
