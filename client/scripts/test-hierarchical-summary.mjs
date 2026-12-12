import assert from "node:assert/strict";
import { HierarchicalSummaryTree } from "../src/hierarchical-summary.ts";

console.log("[Test: Hierarchical Summary] 开始单元测试...");

const tree = new HierarchicalSummaryTree("book-immortal");

// 1. 录入卷级概要与多章摘要
tree.upsertVolume({
  volumeIndex: 1,
  title: "青阳宗风云",
  chapterRange: [1, 10],
  arcSummary: "主角从外门杂役崛起，在宗门大比中击败大长老之子，揭开身世之谜的一角。",
  majorTurningPoints: ["获得神秘铜鼎", "大比突破筑基"],
  climaxResolution: "夺得大比第一，晋升内门亲传弟子。",
});

tree.batchUpsertChapters([
  {
    chapterIndex: 1,
    title: "杂役之身",
    wordCount: 3200,
    summary: "林澈在灵药园除草，遭遇执事克扣月俸，深夜于后山偶得生锈小鼎。",
    keyEvents: ["被克扣月俸", "后山遇奇遇捡到小鼎"],
    characterDeltas: [{ name: "林澈", statusChange: "炼气二层，拥有小鼎" }],
    openHooks: ["小鼎内部有一道未辨识的残魂印记"],
    resolvedHooks: [],
    updatedAt: Date.now(),
  },
  {
    chapterIndex: 9,
    title: "决战演武场",
    wordCount: 3500,
    summary: "大比决战，林澈催动铜鼎暗劲，险胜赵元，大长老面色阴沉。",
    keyEvents: ["林澈击败赵元", "大长老露出杀机"],
    characterDeltas: [{ name: "林澈", statusChange: "晋级筑基期，名动全宗" }],
    openHooks: ["大长老暗中派遣死士在宗外设伏"],
    resolvedHooks: [],
    updatedAt: Date.now(),
  },
  {
    chapterIndex: 10,
    title: "内门藏经阁",
    wordCount: 3100,
    summary: "林澈挑选玄阶功法，残魂苏醒自称药老，告知青阳宗禁地藏有灵火。",
    keyEvents: ["药老苏醒", "得知宗门禁地秘密"],
    characterDeltas: [{ name: "药老", statusChange: "苏醒，开始指导林澈" }],
    openHooks: ["宗门禁地的灵火封印即将松动"],
    resolvedHooks: ["小鼎内部有一道未辨识的残魂印记"], // 已解决第1章伏笔
    updatedAt: Date.now(),
  },
]);

// 2. 检查伏笔追踪逻辑
const activeHooks = tree.getActiveHooks();
assert.ok(!activeHooks.includes("小鼎内部有一道未辨识的残魂印记"), "已解决的伏笔不应存在于活跃列表中");
assert.ok(activeHooks.includes("大长老暗中派遣死士在宗外设伏"), "未解决的伏笔必须保留");
assert.ok(activeHooks.includes("宗门禁地的灵火封印即将松动"), "新开启的伏笔必须保留");
console.log("✓ 未解伏笔与已回收伏笔状态追踪正常");

// 3. 构建分形上下文测试（以创作第 11 章为目标）
const contextForCh11 = tree.buildFractalContext(11, { maxTokens: 2000 });

// 紧邻章节（第 9、10 章）应有详尽细节
assert.ok(contextForCh11.includes("第10章《内门藏经阁》（前情详述）"));
assert.ok(contextForCh11.includes("第9章《决战演武场》（前情详述）"));
assert.ok(contextForCh11.includes("【当前待回收伏笔与未解悬念】"));

// 远序前卷章节不应以大段详述出现，而应被宏观总结或折叠
assert.ok(contextForCh11.includes("第1卷《青阳宗风云》"));
console.log("✓ 近景详述与远景折叠分形装配正常");

// 4. 序列化与反序列化测试
const json = tree.toJSON();
const restoredTree = HierarchicalSummaryTree.fromJSON(json);
assert.equal(restoredTree.getAllChapters().length, 3);
assert.equal(restoredTree.getAllVolumes().length, 1);
assert.equal(restoredTree.getActiveHooks().length, activeHooks.length);
console.log("✓ JSON 序列化与还原无损正常");

console.log("hierarchical-summary test: ok");
