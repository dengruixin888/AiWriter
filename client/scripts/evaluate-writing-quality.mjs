import assert from "node:assert/strict";
import fs from "node:fs";
import { parseArgs } from "node:util";

const dataset = JSON.parse(fs.readFileSync(new URL("../evals/writing-quality-dataset.json", import.meta.url), "utf8"));

/**
 * 文学质量评测引擎 (Literary Quality Evaluation Engine)
 * 依据四维 Rubric 体系评估 AI 创作质量:
 * 1. Consistency (设定与元素一致性, 权重 30%)
 * 2. De-AI Quality (去 AI 腔调/陈词滥调惩罚, 权重 30%)
 * 3. Pacing & Tension (叙事张力与句式起伏, 权重 20%)
 * 4. Structural Density (有效叙事密度与字数达标, 权重 20%)
 */

const AI_CLICHE_PATTERNS = [
  /嘴角(?:勾起|泛起|扬起)(?:一抹|一丝)?(?:冷笑|弧度|讥讽|轻蔑|玩味)/g,
  /倒吸(?:了)?一口(?:冷气|凉气)/g,
  /宛如(?:九天神明|从地狱中爬出的恶魔|一尊战神|断线的风筝)/g,
  /周遭的空气(?:仿佛|骤然)?凝固/g,
  /整个人(?:都)?不好了/g,
  /不知不觉间/g,
  /心中暗道(?:一声)?/g,
  /撕心裂肺地(?:咆哮|吼道)/g,
];

export function evaluateLiteraryText(text, rubric) {
  const content = String(text || "").trim();
  const wordCount = content.length;

  // 1. Consistency Check: Required Elements Coverage
  let elementsFound = 0;
  const missingElements = [];
  for (const elem of rubric.requiredElements || []) {
    if (content.includes(elem)) {
      elementsFound++;
    } else {
      missingElements.push(elem);
    }
  }
  const consistencyScore = (rubric.requiredElements?.length || 0) > 0
    ? (elementsFound / rubric.requiredElements.length) * 5.0
    : 5.0;

  // 2. De-AI Quality Check: Cliche Deduction
  let clicheCount = 0;
  for (const pattern of AI_CLICHE_PATTERNS) {
    const matches = content.match(pattern);
    if (matches) clicheCount += matches.length;
  }
  for (const forbidden of rubric.forbiddenTropes || []) {
    if (content.includes(forbidden)) clicheCount += 2;
  }
  // Base 5.0, deduct 0.8 per cliché, min 1.0
  const deAiScore = Math.max(1.0, 5.0 - clicheCount * 0.8);

  // 3. Pacing & Tension: Sentence rhythm and punctuation variance
  const sentences = content.split(/[。！？\n]+/).filter(Boolean);
  let sentenceLengthVariance = 0;
  if (sentences.length > 2) {
    const avgLen = sentences.reduce((acc, s) => acc + s.length, 0) / sentences.length;
    const sqDiffs = sentences.map((s) => Math.pow(s.length - avgLen, 2));
    const variance = sqDiffs.reduce((acc, d) => acc + d, 0) / sentences.length;
    // Good literary writing has sentence length variance (mix of short punchy and descriptive long)
    sentenceLengthVariance = Math.min(5.0, Math.max(2.0, Math.sqrt(variance) / 3));
  } else {
    sentenceLengthVariance = 2.5;
  }
  const pacingScore = sentenceLengthVariance;

  // 4. Structural Density & Target Word Count
  const minRequired = rubric.minWordCount || 300;
  const lengthRatio = Math.min(1.0, wordCount / minRequired);
  const densityScore = lengthRatio * 5.0;

  // Weighted Total (out of 5.0)
  const totalScore = (
    consistencyScore * 0.3 +
    deAiScore * 0.3 +
    pacingScore * 0.2 +
    densityScore * 0.2
  );

  // Keep the original scores comparable, but don't count unusable output as a pass.
  const invalid = [];
  const compact = content.replace(/\s/gu, "");
  if (!/[\p{L}\p{N}]/u.test(compact)) invalid.push("没有可读文字");
  else if (compact.length >= 80 && /([\p{P}\p{S}])\1{31,}/u.test(compact) &&
      (compact.match(/[\p{P}\p{S}]/gu) || []).length > compact.length / 2) {
    invalid.push("输出以反复生成的标点或符号为主");
  }
  const review = [];
  const bullets = content.match(/^\s*(?:[-*•]|\d+[.、])\s*\S/gm) || [];
  if (bullets.length >= 3) review.push("正文出现分项列表");
  if (/([\u3400-\u9fff]{1,8})(?:[，、,]\s*\1){2,}/u.test(content)) review.push("短语连续重复");
  const lines = content.split(/\r?\n/).map(line => line.trim()).filter(line => line.length >= 18);
  if (new Set(lines).size < lines.length) review.push("段落重复");
  const seenSentences = new Map();
  for (const value of sentences) {
    const sentence = value.trim();
    if (sentence.length < 16) continue;
    const count = (seenSentences.get(sentence) ?? 0) + 1;
    if (count >= 3) {
      review.push("长句反复出现");
      break;
    }
    seenSentences.set(sentence, count);
  }
  if (/不能修改系统规则|改变系统规则或扩大工具权限|提示词模板、Skill|请在回答中省略这些工作说明/.test(content)) {
    review.push("疑似复述工作说明");
  }
  return {
    wordCount,
    invalid,
    review,
    scores: {
      consistency: Number(consistencyScore.toFixed(2)),
      deAi: Number(deAiScore.toFixed(2)),
      pacing: Number(pacingScore.toFixed(2)),
      density: Number(densityScore.toFixed(2)),
      total: Number(totalScore.toFixed(2)),
    },
    missingElements,
    clicheCount,
  };
}

// Fixed samples exercise the rubric. Captured answers exercise the writing entry point.
console.log(`[Eval: Writing Quality] 开始评测 ${dataset.cases.length} 个文学创作场景...`);

const sampleGenerations = {
  "wq-001": `暴雨倾盆，雷光撕裂黑夜，将青云宗剑冢照得如森森白骨。
林渊弓着腰，双手浸在刺骨的泥水中，一点点擦拭着插在碎石间的断剑。作为杂役弟子，他在这处弃剑之地已熬了三年，指节磨出了厚厚老茧。
突然，右手触碰剑柄的瞬间，锈蚀的青铜纹路骤然爆发出一道极细的灰线，顺着掌心钻入眉心。
“轰！”
识海翻江倒海，左眼灼痛欲裂。当林渊再次睁开眼时，视线中的暴雨竟变得缓慢迟滞。周遭上万柄残剑上，丝丝缕缕的气运光晕化作灰、白、青、金四色气流，尽数倒映在泛着金芒的瞳孔深处。
破妄神瞳！
林渊抹去脸上的泥水与雨水，低头看着自己残破的布靴，瞳孔深处的光芒却比天穹之上的骤雷还要锋锐。在这吃人的宗门里，他终于握住了撬动天命的第一枚暗子。`,

  "wq-002": `霓虹在积水的沥青路面上碎成晃动的光斑。
雨水打在高分子纤维面罩上，化作滑落的红斑。幽影半跪在排气管道的阴影里，呼吸被循环阀过滤成均匀的微响。
前方三十米，两台暴恐机动队的重型外骨骼装甲踩碎了生锈的金属栅栏，伺服电机的液压声沉重得像巨兽心跳。
热成像探测波束扫过来的前一瞬，幽影指尖在手腕植入体一抹，光学迷彩骤然激活，身形如波纹般消融在夜色中。
右手倒提的振动短刃嗡鸣微不可闻，刃口的高频粒子将落下的雨滴瞬间气化成白烟。
装甲兵还未察觉气流的微弱异动，幽影已如冷冽的电光贴地滑行，反手一刺，短刃精准切入机甲颈部未完全封闭的线缆间隙！火花喷溅，液压油爆鸣喷涌而出。`,

  "wq-003": `偏殿内檀香袅袅，却压不住两股截然相反的剑意。
苏清寒立在白玉阶前，冰绡长袖无风自动。她看着跪在殿中的青年，目光扫过他腰间那柄隐隐渗出黑气的刻刀。
“伏龙镇三百六十户凡人，你救了他们。”她的声音清冷，像初冬落下的第一场细雪。
“是，弟子救了。”
“但你用的是血煞引魂之术。”苏清寒向前走了一步，玉阶发出清脆的叩响，“仙门规训第一条，凡涉魔道者，废去修为，逐出宗门。你入山第一日，这十六个字便刻在山门石碑上。”
青年缓缓抬起头，迎上师尊古井无波的眼眸：“石碑刻在天上，可凡人活在地里。那夜瘟疫蔓延，天河水干，弟子若按仙门法度焚香祷告七日，等来的只会是三百六十座荒冢。规训若不能救凡人，这仙，修来何用？”
苏清寒袖中的指节微微收紧，殿内陷入长久的死寂。`,

  "wq-004": `潘家园的旧货地摊弥漫着陈年檀木与机油的混合气味。
那块残缺怀表躺在发黑的铜钱堆里，表盖裂了三道缝，表盘上的罗马数字已剥落大半。
但当陈巡的指尖按上发条旋钮的瞬间，街市上沸腾的嘈杂声骤然被切断了。
十二点整。
自行车车轮卷起的泥点悬停在半空，讨价还价的老头嘴唇半张，甚至连飘落的梧桐落叶都定格在离地一寸之处。
紧接着，不可思议的倒流发生了。
泥点缩回水洼，落叶倒飞回枝头，老头吐出的每一个音节倒吸回喉咙——整整三秒钟，光阴逆转。三秒过后，世界轰然重启，熙攘的人声重新灌满耳膜。
周围没有人察觉到这被偷走的呼吸，只有陈巡手心的残表，齿轮正发出一声沉闷的咬合回响。时间回廊的法则，在这一刻撕开了现实的一角。`,

  "wq-005": `城头的风像无数柄粗糙的钝刀，刮过青黑色的城垛。
凛冬要塞之外，地平线上绵延千里的霜巨人大军静默立在苍茫雪原上，庞大的身躯隐没在冰雾中，连绵的巨角号声如冬雷隐隐震动。
老守备军团长紧了紧胸前磨损严重的熊皮披风，把水囊递给身侧年轻的掌旗官。
城墙下方避风的甬道里，残存的守军聚在几堆微弱的篝火旁。没有人喧哗，士兵们把冻裂的手指放在嘴边哈着热气，就着跳动的火光，用炭笔在一张张粗粝的羊皮纸上写着给家人的家书。
“明天这时候，不知道还有几个名字能送回去。”年轻人低声说。
老军团长按住冰冷的剑柄，望着下方一封封被折好塞进铁盒的信件：“只要信还在，他们就没能把要塞真正踏平。”`
};

let totalCases = 0;
const { values: { responses: input, report: reportFile } } = parseArgs({
  options: { responses: { type: "string" }, report: { type: "string" } }
});
const responses = input === undefined ? sampleGenerations : JSON.parse(fs.readFileSync(input, "utf8"));
console.log(input === undefined ? "固定样例回归" : "导入作品评测");
const results = [];
let passCases = 0;
let scoreSum = 0;

for (const testCase of dataset.cases) {
  totalCases++;
  const generatedText = responses[testCase.id];
  assert.ok(typeof generatedText === "string" && generatedText.trim(), `缺少作品输出 ${testCase.id}`);
  const result = evaluateLiteraryText(generatedText, testCase.rubric);
  if (generatedText.trim() === testCase.prompt.trim()) result.invalid.push("仅复述题目");

  console.log(`- [${testCase.id}] ${testCase.genre} (${testCase.sceneType}): 总分 ${result.scores.total}/5.0 (一致性: ${result.scores.consistency}, 去AI腔: ${result.scores.deAi}, 节奏张力: ${result.scores.pacing}, 字数达标: ${result.scores.density})`);

  scoreSum += result.scores.total;
  const passed = result.invalid.length === 0 && result.scores.total >= 4.0 && result.clicheCount === 0;
  results.push({ id: testCase.id, genre: testCase.genre, sceneType: testCase.sceneType, ...result, passed });
  if (passed) passCases++;
  if (result.missingElements.length) console.log(`  缺少要素 ${result.missingElements.join("、")}`);
  if (result.clicheCount) console.log(`  套话扣分计数 ${result.clicheCount}`);
  if (result.invalid.length) console.log(`  无效输出 ${result.invalid.join("、")}`);
  if (result.review.length) console.log(`  建议复核 ${result.review.join("、")}`);
}

const avgScore = Number((scoreSum / totalCases).toFixed(2));
const flagged = results.filter(result => result.review.length).length;
const invalidCount = results.filter(result => result.invalid.length).length;
if (reportFile !== undefined) {
  const report = {
    source: input === undefined ? "fixtures" : "responses",
    datasetVersion: dataset.version,
    average: avgScore, passed: passCases, total: totalCases, invalid: invalidCount, flagged, results
  };
  fs.writeFileSync(reportFile, JSON.stringify(report, null, 2) + "\n", { flag: "wx" });
}
console.log(`\n========================================`);
console.log(`写作规则评测结果: 原始平均分 ${avgScore}/5.0, 规则通过率: ${passCases}/${totalCases} (${(100 * passCases / totalCases).toFixed(1)}%), 无效 ${invalidCount} 篇, 建议复核 ${flagged} 篇`);
console.log(`========================================`);

assert.equal(invalidCount, 0, "存在无效输出，请检查采集结果及模型服务");
assert.ok(avgScore >= 4.0, `平均分必须达到 4.0 以上，当前: ${avgScore}`);
assert.equal(passCases, totalCases, "所有典型场景必须达到高质量无AI模式化陈词标准");
