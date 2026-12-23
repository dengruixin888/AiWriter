import { spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const client = fileURLToPath(new URL("../", import.meta.url));
const root = path.resolve(client, "..");
const connected = process.argv.includes("--connected");
const dest = path.join(client, connected ? "web-connected" : "web-dist");
const run = (cwd, command, args) => {
  const child = spawnSync(command, args, { cwd, stdio: "inherit", windowsHide: true });
  if (child.error || child.status) throw child.error ?? Error(`${command}: ${child.status}`);
};
if (!["esbuild", "typescript", "fflate", "react", "@tabler/icons-react"].every(name => existsSync(path.join(client, "node_modules", name)))) {
  run(client, process.execPath, [process.env.npm_execpath, "ci", "--no-audit", "--no-fund"]);
}
// Legacy patch scripts resolve two relative destinations. Give both a private copy.
const stage = mkdtempSync(path.join(client, ".web-stage-"));
const work = path.join(stage, "client");
const dist = path.join(work, "web-dist");
const copy = (from, to) => cpSync(from, to, { recursive: true });
try {
  mkdirSync(dist, {recursive:true});
  for (const name of ["scripts", "src", "package.json"]) copy(path.join(client,name),path.join(work,name));
  for (const name of ["index.html","assets","logos","frontend-bridge.js","agent-console.css",
    ...["mode-controls","parameter-controls","prompt-plaza"].flatMap(n=>[n+".js",n+".css"])]) {
    copy(path.join(root,name),path.join(stage,name));
    copy(path.join(stage,name),path.join(dist,name));
  }
  for (const task of ["build-floating-dock", "build-agent-runtime", "build-editor-workspace", "patch-editor-workspace",
    "patch-tauri-bridge","patch-filetree-context-hook","patch-filetree-default-collapse","patch-filetree-sort","patch-model-picker-icons","patch-auth-modal"]) {
    run(work,process.execPath,[`scripts/${task}.mjs`]);
  }
  // Apply edition-specific changes to the staged copy only.
  const main=path.join(dist,"assets/index-CQbDFu4o.js");
  const source=readFileSync(main,"utf8");
  if (connected) {
    // Keep the recovered UI, but use one session and one configured API for
    // the account modal, the author hub and the rest of the online client.
    const index = path.join(dist, "index.html");
    const html = readFileSync(index, "utf8");
    const adapter = '<script src="./assets/preview-library.js"></script>';
    const start = source.indexOf("let ta={loggedIn:!1};");
    const end = source.indexOf(",Nb=t=>", start);
    if (html.split(adapter).length !== 2 || start < 0 || end < start || !source.slice(start,end).includes("aiwriter_account")) {
      throw Error("登录入口或本地适配器已变化，请检查联网版构建");
    }
    writeFileSync(index, html.replace(adapter, ""));
    const account = `let ta={loggedIn:false};
      const Bn=async()=>ta=await fe("account_status"),
        QA=(email,mode)=>fe(mode==="reset"?"account_request_password_reset":"account_resend_verification",{email}),
        JA=async(email,code,password,nickname)=>{
          const result=await fe("account_register",{email,password,nickname});
          if(!result.loggedIn)throw Error(result.emailVerificationRequired?"注册成功，请验证邮箱后登录":"请重新登录");
          return ta=result;
        },
        ZA=async(email,password)=>ta=await fe("account_login",{email,password}),
        ez=(email,token,password)=>fe("account_reset_password",{token,password}),
        Bw=async()=>ta=await fe("account_logout"),
        Lc=Bn,tz=async nickname=>{if(ta.profile)ta.profile.nickname=nickname;return nickname}`;
    const connectedBilling = `Yk=async()=>fe("payment_plans"),lz=async(planId,phone)=>{
        const result=await fe("payment_create_order",{planId,phone}); return result;
      },U_=async()=>fe("payment_pending_order"),cz=async(orderNo)=>{
        await fe("payment_cancel_order",{orderNo}); return {status:"closed",fulfillmentStatus:"closed",orderNo};
      },`;
    const billingStart = `Yk=()=>Promise.resolve({salesEnabled:false,channels:[],items:[],message:""`;
    const billingEnd = "}),lz=()=>Promise.resolve(null),U_=()=>Promise.resolve(null),cz=()=>Promise.resolve(null),";
    const balance = "_z=()=>Promise.resolve({totalRemaining:Number.MAX_SAFE_INTEGER,packs:[]}),vz=()=>Promise.resolve({items:[]}),xz=()=>Promise.resolve({items:[]}),";
    if (source.split(billingStart + billingEnd).length !== 2 || source.split(balance).length !== 2) {
      throw Error("购买或余额接口已变化，请更新联网版适配器");
    }
    const online = (source.slice(0,start) + account + source.slice(end))
      .replace(billingStart + billingEnd, connectedBilling)
      .replace(balance, `_z=async()=>fe("llm_balance"),vz=async()=>fe("llm_usage"),xz=async()=>fe("llm_orders"),`)
      .replaceAll('"https://aixora.store/api/v1/app/version"', '(window.__AIWRITER_BACKEND__.api+"/api/v1/app/version")');
    writeFileSync(main, online);
  } else {
    const hook="function Vm(){return b.useSyncExternalStore(j8,Ai.getSnapshot,()=>a_)}";
    if(source.split(hook).length!==2)throw Error("自配模型界面已变化，请更新本地版适配器");
    const archiveStart = source.indexOf("VA=async(t,s)=>");
    const archiveEnd = source.indexOf('P_=t=>ie?fe("reveal_path"', archiveStart);
    const update = 'const F_=async()=>{try{let d=null;';
    if (archiveStart < 0 || archiveEnd < archiveStart || !source.slice(archiveStart, archiveEnd).includes('fe("import_book_zip"') || source.split(update).length !== 2) {
      throw Error("书稿备份或更新入口已变化，请检查本地版适配器");
    }
    const localSource = source.slice(0, archiveStart) +
      'VA=async(t,s)=>fe("export_book_zip",{bookId:t,title:s}),GA=async()=>fe("import_book_zip"),YA=async()=>fe("export_all_data"),' +
      source.slice(archiveEnd);
    writeFileSync(main,localSource.replace(hook,
      `function Vm(){return window.AiWriterLocalEdition.providerMode}`)
      .replace(update, 'const F_=async()=>{if(window.AiWriterLocalEdition)return;try{let d=null;')
      .replaceAll("已导出全部数据（数据库 + 全部书籍）", "已导出书库备份")
      .replaceAll("导出全部数据", "导出书库备份")
      .replaceAll("导出全部 = 数据库 + 全部书籍（换机迁移）；单本备份在资料库的「导出 / 备份」里", "ZIP 包含正文、资料、空目录和对话，导入时会创建新书。请妥善保存备份。")
      .replaceAll("备份完成，已在文件夹中显示", "已导出书稿备份")
      .replaceAll("里，云同步需手动开启","里，请定期备份")
      .replaceAll("密钥加密存本机，日志不含正文","模型请求由你选定的服务商处理")
      .replaceAll("自定义 API 需要有效功能会员；原有配置已保留","请在设置中选择自配模型")
      .replaceAll("自定义 API 需功能会员","本地版可使用自配模型"));
  }
  for (const script of [main, path.join(dist, "frontend-bridge.js")]) {
    run(work, process.execPath, ["--check", script]);
  }
  for (const match of readFileSync(path.join(dist,"index.html"),"utf8").matchAll(/(?:href|src)="\.?\/([^"?]+)(?:\?[^"]*)?"/g)) {
    if(!statSync(path.join(dist,match[1])).size) throw Error(`缺少启动资源：${match[1]}`);
  }
  copy(dist,dest);
} finally {
  if (path.dirname(stage) === path.resolve(client) && path.basename(stage).startsWith(".web-stage-")) rmSync(stage,{recursive:true,force:true});
}
if (process.argv.includes("--serve")) {
  const mime = {".js":"text/javascript",".css":"text/css",".html":"text/html",".svg":"image/svg+xml",".png":"image/png",".webp":"image/webp",".woff2":"font/woff2",".json":"application/json"};
  let port = Number(process.env.PORT || (connected ? 4174 : 4173));
  const server = createServer((req,res)=>{
    try {
      const url = new URL(req.url,"http://127.0.0.1");
      const file = path.resolve(dest,"."+decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname));
      const type = mime[path.extname(file)];
      if(!file.startsWith(dest+path.sep) || !type || !["GET","HEAD"].includes(req.method)) throw Error();
      const data = readFileSync(file);
      res.writeHead(200,{"Content-Type":type,"Content-Length":data.length,"Cache-Control":"no-store"});
      res.end(req.method === "HEAD" ? undefined : data);
    } catch { res.writeHead(404); res.end(); }
  });
  server.on("error",e=>{if(e.code==="EADDRINUSE" && port<65535) server.listen(++port,"127.0.0.1");else throw e;});
  server.on("listening",()=>console.log(`AiWriter · http://127.0.0.1:${port}/`));
  server.listen(port,"127.0.0.1");
}
