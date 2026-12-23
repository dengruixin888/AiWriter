// Run after stage:web and stage:connected. Exercise the shipped bridge and bundles.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { runInContext } from "node:vm";
const { JSDOM } = createRequire(new URL("../../admin-console/package.json", import.meta.url))("jsdom");
const settle = () => new Promise(resolve => setImmediate(resolve));
const marker = "[data-aiwriter-account-links]";

for (const folder of ["web-dist", "web-connected"]) {
  for (const name of ["assets/index-CQbDFu4o.js", "frontend-bridge.js"]) {
    const result = spawnSync(process.execPath, ["--check", fileURLToPath(new URL("../" + folder + "/" + name, import.meta.url))], { encoding: "utf8", windowsHide: true });
    assert.ifError(result.error);
    assert.equal(result.status, 0, folder + "/" + name + " must parse\n" + result.stderr);
  }
}
const main = readFileSync(new URL("../web-connected/assets/index-CQbDFu4o.js", import.meta.url), "utf8");
assert.ok(main.includes('className:"acct"') && main.includes('className:"mme-sub mme-member"'), "Account surfaces changed");
assert.equal(main.match(/_z=async\(\)=>fe\("llm_balance"\)/g)?.length, 1);
assert.equal(main.match(/vz=async\(\)=>fe\("llm_usage"\)/g)?.length, 1);
assert.equal(main.match(/xz=async\(\)=>fe\("llm_orders"\)/g)?.length, 1);

async function boot(folder, search = "") {
  const read = name => readFileSync(new URL("../" + folder + "/" + name, import.meta.url), "utf8");
  const dom = new JSDOM(read("index.html"), { url: "http://localhost:4174/" + search, runScripts: "outside-only" });
  const { window } = dom;
  const requests = [];
  Object.assign(window, { TextDecoder, TextEncoder, fetch: async (url) => { requests.push(url); throw Error("Navigation must not call payment APIs"); } });
  window.localStorage.setItem("aiwriter.backendUrl", "https://backend.example.org");
  window.sessionStorage.setItem("aiwriter.secret.aiwriter.accessToken", "fixture-private-token");
  window.sessionStorage.setItem("aiwriter.secret.aiwriter.refreshToken", "fixture-private-refresh");
  for (const script of window.document.querySelectorAll("head script[src]:not([type=module])")) {
    const name = new URL(script.src).pathname.slice(1);
    runInContext(read(name), dom.getInternalVMContext(), { filename: name });
  }
  await settle();
  return { window, requests };
}
function addAccount(doc, className = "acct", identity = "acct__guest") {
  const account = doc.createElement("div");
  account.className = className;
  const card = doc.createElement("div");
  card.className = identity;
  account.appendChild(card);
  doc.body.appendChild(account);
  return account;
}
function verifyLinks(account) {
  assert.equal(account.querySelectorAll(marker).length, 1);
  const links = [...account.querySelectorAll(marker + " a")];
  assert.deepEqual(links.map(link => [link.textContent, link.href]), [
    ["会员与积分", "https://writer.aixoai.com/purchase"],
    ["我的订单", "https://writer.aixoai.com/orders"]
  ]);
  for (const link of links) {
    assert.equal(link.target, "_blank");
    assert.ok(link.relList.contains("noopener") && link.relList.contains("noreferrer"));
    const url = new URL(link.href);
    assert.equal(url.search + url.hash + url.username + url.password, "");
    assert.ok(!link.outerHTML.includes("fixture-private"));
  }
  return account.querySelector(marker);
}

const online = await boot("web-connected");
try {
  const doc = online.window.document;
  const desktop = addAccount(doc);
  await settle();
  const initial = verifyLinks(desktop);
  assert.equal(desktop.firstElementChild.nextElementSibling, initial);
  for (let i = 0; i < 3; i++) {
    doc.body.appendChild(doc.createElement("span"));
    await settle();
    assert.equal(verifyLinks(desktop), initial, "Unrelated renders must retain one entry panel");
  }
  desktop.replaceChildren(Object.assign(doc.createElement("div"), { className: "memid" }));
  await settle();
  verifyLinks(desktop);
  desktop.querySelector(marker).remove();
  await settle();
  verifyLinks(desktop);
  desktop.remove();
  const reopened = addAccount(doc, "acct", "memid");
  const mobile = addAccount(doc, "mme-sub mme-member", "memid");
  const unrelated = addAccount(doc, "mme-sub", "other-setting");
  await settle();
  verifyLinks(reopened);
  verifyLinks(mobile);
  assert.equal(unrelated.querySelector(marker), null);
  assert.deepEqual(online.requests, [], "Opening settings must not create orders or make payment requests");
} finally { online.window.close(); }

for (const [folder, search] of [["web-dist", ""], ["web-connected", "?backend=0"]]) {
  const isolated = await boot(folder, search);
  try {
    addAccount(isolated.window.document);
    addAccount(isolated.window.document, "mme-sub mme-member", "memid");
    await settle();
    assert.equal(isolated.window.document.querySelector(marker), null, folder + search + " must stay isolated");
    assert.deepEqual(isolated.requests, []);
  } finally { isolated.window.close(); }
}
console.log("Payment entries: shipped bundle syntax, account rerenders, mobile links, credential isolation and local edition OK");
