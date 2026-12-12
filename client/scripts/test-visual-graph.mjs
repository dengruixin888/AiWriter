import assert from "node:assert/strict";
import { extractWorldGraph, exportVisualGraph } from "../src/world-graph.ts";

console.log("[Test: Visual World Graph] 开始单元测试...");

const rawText = `
# 人物: 林澈 | 青阳宗内门弟子
# 地点: 青阳山脉 | 苍元界南部七十二宗之一
# 阵营: 青阳宗 | 正道宗门

- 关系: 林澈 | 师从 | 药老
- 关系: 药老 | 仇敌 | 魂天帝
- 时间线: 苍元历1024年 | 林澈 | 境界 | 筑基初期
- 时间线: 苍元历1024年 | 林澈 | 境界 | 金丹初期
`;

const records = extractWorldGraph("设定/世界观.md", 1, rawText);
assert.ok(records.length >= 5);

const visual = exportVisualGraph(records);

// 1. 验证实体节点提取
const linCheNode = visual.nodes.find((n) => n.label === "林澈");
assert.ok(linCheNode, "林澈实体节点必须存在");
assert.equal(linCheNode.category, "CHARACTER");
assert.ok(linCheNode.degree >= 2, "度数应根据关系累加");

// 2. 验证关系边提取
const mentorEdge = visual.edges.find((e) => e.source === "林澈" && e.target === "药老");
assert.ok(mentorEdge, "林澈与药老的关系边必须存在");
assert.equal(mentorEdge.label, "师从");

// 3. 验证时间线冲突检测 (同一时间 苍元历1024年，林澈 境界 分别为 筑基初期 vs 金丹初期)
assert.equal(visual.stats.conflictCount, 1, "应精准检测出 1 处时间线逻辑冲突");
const conflictingTimeline = visual.timeline.filter((t) => t.conflict);
assert.equal(conflictingTimeline.length, 2, "冲突双方均应被标记 conflict=true");
console.log("✓ 实体节点抽取、关系拓扑连边与时间线冲突检测正常");

console.log("visual-world-graph test: ok");
