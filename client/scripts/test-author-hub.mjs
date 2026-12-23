// Run after stage:web and stage:connected. Reuse the repo's jsdom test dependency.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { runInContext } from "node:vm";
const { JSDOM } = createRequire(new URL("../../admin-console/package.json", import.meta.url))("jsdom");

const api = "http://127.0.0.1:8081/api/v1";
const calls = [];
let rejectDevice = true, offline = true, pending;
const versions = [
  { version: 2, title: "新版", body: "<b>未推荐</b>" },
  { version: 1, title: "原版", body: "推荐文稿" }
];
async function respond(url, init) {
  assert.ok(url.startsWith(api + "/"), "unexpected host " + url);
  const path = url.slice(api.length);
  const method = init.method ?? "GET";
  const body = init.body && JSON.parse(init.body);
  calls.push({path, method, body});
  if (path === "/auth/login") return Response.json({userId:"writer", accessToken:"fixture"});
  if (path === "/auth/register") return Response.json({emailVerificationRequired:true});
  assert.equal(init.headers.Authorization, "Bearer fixture");
  if (path === "/devices" && rejectDevice) return Response.json({message:"设备超限"}, {status:403});
  if (path === "/auth/me") return Response.json({id:"writer", display_name:"作者"});
  if (method === "POST") return new Response(null, {status:204});
  if (path === "/community" && offline) throw Error("服务暂不可用");
  if (path === "/community") return Response.json([]);
  if (path === "/community?recommended=true") {
    return Response.json([{id:"entry", mine:true, kind:"SKILL", version:1, title:"原版"}]);
  }
  if (path === "/community/entry") return Response.json(versions);
  if (path === "/support") return Response.json([{id:"ticket", subject:"求助", status:"OPEN"}]);
  if (path === "/support/ticket") return pending ?? Response.json([{body:"已受理", staff:true}]);
  throw Error("Unexpected route " + path);
}

async function boot(folder) {
  const read = name => readFileSync(new URL("../" + folder + "/" + name, import.meta.url), "utf8");
  const dom = new JSDOM(read("index.html"), {url:"http://localhost:4174/", runScripts:"outside-only"});
  const { window } = dom;
  Object.assign(window, { TextDecoder, TextEncoder, fetch:respond });
  window.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  window.HTMLDialogElement.prototype.close = function () {
    this.open = false;
    this.dispatchEvent(new window.Event("close"));
  };
  for (const script of window.document.querySelectorAll("head script[src]:not([type=module])")) {
    const name = new URL(script.src).pathname.slice(1);
    runInContext(read(name), dom.getInternalVMContext(), {filename:name});
  }
  await new Promise(resolve => setImmediate(resolve));
  assert.ok(window.__AIWRITER_BACKEND__);
  return window;
}

const local = await boot("web-dist");
assert.ok(local.AiWriterLocalEdition);
assert.equal(local.document.querySelector('dialog[aria-label="社区与客服"]'), null);
assert.deepEqual(calls, []);
local.close();

const win = await boot("web-connected");
try {
  assert.equal(win.AiWriterLocalEdition, undefined);
  const doc = win.document;
  const button = label => [...doc.querySelectorAll("button")].find(el => el.textContent === label);
  const click = label => {
    const el = button(label);
    assert.ok(el && !el.disabled && !el.hidden, "Missing action " + label);
    return el.onclick();
  };
  const hub = button("社区与客服");
  const dialog = doc.querySelector('dialog[aria-label="社区与客服"]');
  const content = dialog.querySelector("section");
  assert.equal(hub.hidden, true);
  // Drive the actual online bundle's account handlers, including the modal's
  // login path. Calling the bridge directly would miss a disconnected session.
  const source = readFileSync(new URL("../web-connected/assets/index-CQbDFu4o.js", import.meta.url), "utf8");
  assert.ok(!source.includes("aiwriter_account") && !source.includes("aixora.store/api/"));
  const start = source.indexOf("let ta={loggedIn:false}");
  const end = source.indexOf(",Nb=t=>", start);
  assert.ok(start > 0 && end > start);
  const account = win.Function("fe", source.slice(start,end) + ";return {Bn,JA,ZA,Bw}")(win.__AIWRITER_BACKEND__.invoke);
  await assert.rejects(account.JA("fixture@example.org", "", "fixture!", "作者"), /验证邮箱/);
  const login = () => account.ZA("fixture@example.org", "fixture!");
  await assert.rejects(login(), /设备超限/);
  assert.equal((await account.Bn()).loggedIn, false);
  assert.equal(hub.hidden, true);
  rejectDevice = false;
  await login();
  assert.equal((await account.Bn()).profile.nickname, "作者");
  assert.equal(hub.hidden, false);
  await click("社区与客服");
  assert.ok(dialog.open && dialog.textContent.includes("服务暂不可用"));
  offline = false;
  await click("重试");
  await click("分享提示词");
  content.querySelector("input").value = "公开标题";
  content.querySelector("textarea").value = "正文";
  await click("公开发布");
  assert.deepEqual(calls.at(-2).body, {kind:"PROMPT", title:"公开标题", body:"正文"});
  await click("推荐");
  await click("原版 · v1");
  assert.match(content.firstElementChild.textContent, /推荐文稿/);
  assert.equal(content.querySelector("b"), null);
  content.querySelector("input").value = "请核查";
  await click("举报此版本");
  assert.deepEqual(calls.at(-1), {path:"/community/entry/report", method:"POST", body:{version:1, reason:"请核查"}});
  await click("发布新版本");
  assert.equal(content.querySelector("textarea").value, versions[0].body);
  await click("公开发布");
  assert.deepEqual(calls.at(-2).body, {id:"entry", kind:"SKILL", title:"新版", body:versions[0].body});
  await click("我的工单");
  await click("新建工单");
  content.querySelector("input").value = "求助";
  content.querySelector("textarea").value = "待处理";
  await click("提交工单");
  assert.deepEqual(calls.at(-2).body, {subject:"求助", body:"待处理"});
  await click("求助 · 待回复");
  assert.match(content.textContent, /客服\n已受理/);
  content.querySelector("textarea").value = "补充";
  await click("回复工单");
  assert.deepEqual(calls.at(-2), {path:"/support/ticket", method:"POST", body:{body:"补充"}});
  await click("我的工单");
  let resolve;
  pending = new Promise(done => { resolve = done; });
  const reading = click("求助 · 待回复");
  await account.Bw();
  resolve(Response.json([{body:"旧会话", staff:true}]));
  await reading;
  assert.ok(hub.hidden && !dialog.open && !content.textContent);
  console.log("Author hub: staged login, local isolation, version/report flows, tickets and logout OK");
} finally {
  win.close();
}
