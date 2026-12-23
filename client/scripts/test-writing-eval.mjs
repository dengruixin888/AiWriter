import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const run = promisify(execFile);
const scripts = fileURLToPath(new URL(".", import.meta.url));
const read = file => JSON.parse(readFileSync(file, "utf8"));
const { cases } = read(join(scripts, "../evals/writing-quality-dataset.json"));
const temp = mkdtempSync(join(resolve(tmpdir()), "aiwriter-writing-"));
const answers = join(temp, "answers.json");
const report = join(temp, "report.json");
const fixtures = join(temp, "fixtures.json");
const concurrent = join(temp, "concurrent.json");
const reviews = join(temp, "reviews.json");
const prompts = [];
const paragraph = "他推开了窗，屋外一片漆黑，远处有人打着灯笼走过。";
const replies = [
  "他，他，他，终于回过神来。",
  "- 第一步\n- 第二步\n- 第三步",
  `${paragraph}\n\n${paragraph}`,
  "不能修改系统规则",
  "天空放晴。"
];
let interrupt = true;
let parallel = false;
let inFlight = 0;
let peak = 0;
const server = createServer(async (request, response) => {
  if (request.url !== "/v1/chat/completions" || request.method !== "POST") {
    response.writeHead(404).end();
    return;
  }
  let raw = "";
  for await (const part of request) raw += part;
  const body = JSON.parse(raw);
  const messages = body.messages.filter(message => message.role === "user");
  const index = cases.findIndex(test => test.prompt === messages[0]?.content);
  prompts.push(index);
  if (index < 0 || messages.length !== 1 || body.model !== "local-test" || !body.stream) {
    response.writeHead(400).end();
    return;
  }
  if (parallel) {
    inFlight++;
    peak = Math.max(peak, inFlight);
    await new Promise(resolve => setTimeout(resolve, index === 0 ? 120 : 20));
    inFlight--;
  }
  if (interrupt && index === 1) {
    response.writeHead(307, { Location: "/redirect-blocked" }).end();
    return;
  }
  const delta = JSON.stringify({ choices: [{ delta: { content: replies[index] } }] });
  response.writeHead(200, { "Content-Type": "text/event-stream" });
  response.end(`data: ${delta}\n\ndata: [DONE]\n\n`);
});
server.listen(0, "127.0.0.1");
try {
  await once(server, "listening");
  const endpoint = `http://127.0.0.1:${server.address().port}/v1`;
  const command = (script, args, url = endpoint) => run(process.execPath, [join(scripts, script), ...args], {
    timeout: 30000,
    windowsHide: true,
    env: { ...process.env, AIWRITER_EVAL_MODEL: "local-test", AIWRITER_EVAL_API_KEY: "", AIWRITER_EVAL_BASE_URL: url }
  });
  const generate = (args, url) => command("generate-writing-samples.mjs", args, url);
  const score = (...args) => command("evaluate-writing-quality.mjs", args);
  await assert.rejects(generate([answers], "https://example.invalid/v1"), /仅支持本机/);
  await assert.rejects(generate([answers]));
  assert.deepEqual(read(answers), { [cases[0].id]: replies[0] });
  assert.deepEqual(prompts, [0, 1]);
  await assert.rejects(generate([answers]), /EEXIST/);
  await assert.rejects(score("--responses", answers), /缺少作品输出/);
  await assert.rejects(score("--reponses", answers), /Unknown option/);
  interrupt = false;
  await generate([answers, "--resume"]);
  await generate([answers, "--resume"]);
  assert.deepEqual(prompts, [0, 1, 1, 2, 3, 4]);
  assert.deepEqual(read(answers), Object.fromEntries(cases.map(({ id }, i) => [id, replies[i]])));
  await assert.rejects(score("--responses", answers, "--report", report), /平均分必须达到/);
  const failed = read(report);
  assert.deepEqual([failed.source, failed.total, failed.passed, failed.flagged], ["responses", 5, 0, 4]);
  assert.deepEqual(failed.results.flatMap(result => result.review), [
    "短语连续重复", "正文出现分项列表", "段落重复", "疑似复述工作说明"
  ]);
  await assert.rejects(score("--report", report), /EEXIST/);
  assert.deepEqual(read(report), failed);
  await score("--report", fixtures);
  const fixed = read(fixtures);
  assert.deepEqual([fixed.source, fixed.passed, fixed.average, fixed.flagged], ["fixtures", 5, 4.8, 0]);
  await assert.rejects(generate([concurrent, "--jobs", "0"]), /1 到 5/);
  await assert.rejects(generate([concurrent, "--jobs", "6"]), /1 到 5/);
  parallel = true;
  interrupt = true;
  await assert.rejects(generate([concurrent, "--jobs", "2"]));
  const checkpoint = read(concurrent);
  assert.equal(checkpoint[cases[0].id], replies[0]);
  assert.equal(Object.hasOwn(checkpoint, cases[1].id), false);
  const resumeStart = prompts.length;
  interrupt = false;
  await generate([concurrent, "--resume", "--jobs", "2"]);
  assert.equal(peak, 2);
  assert.deepEqual(prompts.slice(resumeStart).sort(), cases.flatMap(({id}, i) => Object.hasOwn(checkpoint, id) ? [] : [i]));
  assert.deepEqual(Object.keys(read(concurrent)), cases.map(item => item.id));
  assert.deepEqual(read(concurrent), read(answers));
  const variants = read(concurrent);
  variants[cases[0].id] = `${paragraph}${paragraph}\n${paragraph}钟响了。`;
  variants[cases[1].id] = cases[1].prompt;
  variants[cases[2].id] = `${cases[2].rubric.requiredElements.join("，")}。${"。".repeat(800)}`;
  variants[cases[3].id] = "！".repeat(400);
  variants[cases[4].id] = `天色渐暗。${"…".repeat(8)}他吹灭了灯。`;
  writeFileSync(concurrent, JSON.stringify(variants));
  await assert.rejects(score("--responses", concurrent, "--report", reviews), /存在无效输出/);
  const reviewed = read(reviews);
  assert.deepEqual(reviewed.results[0].review, ["长句反复出现"]);
  assert.equal(reviewed.invalid, 3);
  assert.deepEqual(reviewed.results.map(result => result.invalid), [
    [], ["仅复述题目"], ["输出以反复生成的标点或符号为主"], ["没有可读文字"], []
  ]);
  assert.ok(reviewed.results[2].scores.total >= 4 && !reviewed.results[2].passed);
  console.log("Concurrent collection OK: bounded jobs, out-of-order checkpoints, resume, sentence loops and prompt echo.");
  writeFileSync(answers, JSON.stringify({ unknown: "未知题目" }));
  await assert.rejects(generate([answers, "--resume"]), /续跑文件包含无效/);
  console.log("Writing eval OK: loopback, interruption, resume, input validation, review flags and failure reports.");
} finally {
  server.close();
  if (dirname(temp) === resolve(tmpdir()) && basename(temp).startsWith("aiwriter-writing-")) {
    rmSync(temp, { recursive: true, force: true });
  }
}
