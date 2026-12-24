import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const projectRoot = path.resolve(root, "..");

const targets = [
  path.join(projectRoot, "assets", "index-CQbDFu4o.js"),
  path.join(root, "web-dist", "assets", "index-CQbDFu4o.js"),
];

console.log("Applying Scheme A patch to Auth Modal (direct email + password registration)...");

const t1 = 'if(!h.trim())return a("先填写邮箱验证码");if(p.trim().length<2)';
const r1 = 'if(p.trim().length<2)';

const t2 = 'i!=="login"&&e.jsxs("div",{className:"authm__coderow"';
const r2 = 'i==="reset"&&e.jsxs("div",{className:"authm__coderow"';

const t3 = 'z=i==="login"?["email","password"]:i==="register"?["email","code","password","nickname","phone"]';
const r3 = 'z=i==="login"?["email","password"]:i==="register"?["email","password","nickname","phone"]';

const t4 = 'K=()=>c.trim()?u?i!=="login"&&!h.trim()?"code"';
const r4 = 'K=()=>c.trim()?u?i==="reset"&&!h.trim()?"code"';

const t5 = 'let ta={loggedIn:!1};';
const replaceAuthService = 'let ta={loggedIn:!1};try{const _s=localStorage.getItem("aiwriter_account");if(_s)ta=JSON.parse(_s)}catch(e){}const _API="https://aiwriter.aixoai.com/api/v1",_req=async(url,payload)=>{if(ie&&typeof fe==="function"){try{const res=await fe("provider_http_request",{method:payload?"POST":"GET",url,apiKey:null,body:payload?JSON.stringify(payload):null});if(res&&typeof res.status==="number"){let data={};try{data=JSON.parse(res.body||"{}")}catch(_){}if(res.status>=200&&res.status<300)return data;throw new Error(data.message||data.code||`请求失败 (${res.status})`)}}catch(e){if(e instanceof Error&&!e.message.includes("not found"))throw e}}const resp=await fetch(url,{method:payload?"POST":"GET",headers:payload?{"Content-Type":"application/json"}:{},body:payload?JSON.stringify(payload):null});const data=await resp.json();if(!resp.ok)throw new Error(data.message||data.code||`请求失败 (${resp.status})`);return data},Lw=(t,s,d)=>(ta={loggedIn:!0,profile:{userId:d?.userId??1,email:t,nickname:s||(t?t.split("@")[0]:"用户"),token:d?.accessToken,refreshToken:d?.refreshToken,role:d?.role||"USER",refreshExpiresAt:Date.now()+30*864e5}},localStorage.setItem("aiwriter_account",JSON.stringify(ta)),ta),Bn=()=>{try{const _s=localStorage.getItem("aiwriter_account");if(_s)ta=JSON.parse(_s)}catch(e){}return Promise.resolve(ta)},QA=(t,s)=>Promise.resolve(),JA=async(t,s,a,i,r)=>{const data=await _req(`${_API}/auth/register`,{email:t,password:a,displayName:i||t.split("@")[0]});return Lw(t,i||t.split("@")[0],data)},ZA=async(t,s)=>{const data=await _req(`${_API}/auth/login`,{email:t,password:s});return Lw(t,data.displayName||t.split("@")[0],data)},ez=(t,s,a)=>Promise.resolve(),Bw=()=>(ta={loggedIn:!1},localStorage.removeItem("aiwriter_account"),Promise.resolve()),Lc=()=>Promise.resolve(ta),tz=t=>{if(ta.loggedIn&&ta.profile){ta.profile.nickname=t;localStorage.setItem("aiwriter_account",JSON.stringify(ta))}return Promise.resolve(t)}';

const t6_marker = 'let wb=null;const F_=async';
const r6 = 'let wb=null;const F_=async()=>{try{let d=null;try{if(ie&&typeof fe==="function"){const r=await fe("provider_http_request",{method:"GET",url:"https://aiwriter.aixoai.com/api/v1/app/version",apiKey:null,body:null});if(r&&r.body)d=JSON.parse(r.body)}}catch(_){}if(!d){const res=await fetch("https://aiwriter.aixoai.com/api/v1/app/version");d=await res.json()}if(d&&d.latestVersion){const c="2.2.0";const p1=String(d.latestVersion).split(".").map(Number),p2=c.split(".").map(Number);let isN=!1;for(let k=0;k<Math.max(p1.length,p2.length);k++){const a=p1[k]||0,b=p2[k]||0;if(a>b){isN=!0;break}if(a<b){isN=!1;break}}if(isN){wb=d;return{status:"available",version:d.latestVersion,notes:Array.isArray(d.changelog)?d.changelog.join("\\n"):(d.changelog||"")}}return{status:"uptodate"}}return{status:"uptodate"}}catch(e){return{status:"error",message:`检查更新失败：${e instanceof Error?e.message:String(e)}`}}},W_=async t=>{const u=(wb&&wb.downloadUrl)||"https://aiwriter.aixoai.com/download/AiWriter_latest_setup.exe";try{const a=document.createElement("a");a.href=u;a.target="_blank";a.rel="noopener noreferrer";document.body.appendChild(a);a.click();a.remove()}catch(_){window.open(u,"_blank")}};';

for (const filePath of targets) {
  if (!fs.existsSync(filePath)) {
    console.log(`Skipping non-existent: ${filePath}`);
    continue;
  }

  let code = fs.readFileSync(filePath, "utf-8");
  let modified = false;

  if (code.includes(t1)) {
    code = code.replace(t1, r1);
    modified = true;
  }
  if (code.includes(t2)) {
    code = code.replace(t2, r2);
    modified = true;
  }
  if (code.includes(t3)) {
    code = code.replace(t3, r3);
    modified = true;
  }
  if (code.includes(t4)) {
    code = code.replace(t4, r4);
    modified = true;
  }
  if (code.includes(t6_marker)) {
    const s6 = code.indexOf(t6_marker);
    const e6 = code.indexOf(";let ta=", s6);
    if (e6 !== -1) {
      code = code.slice(0, s6) + r6 + code.slice(e6 + 1);
      modified = true;
    }
  }
  if (code.includes(t5)) {
    const start = code.indexOf(t5);
    const end = code.indexOf(",Nb=t=>", start);
    if (end !== -1) {
      code = code.slice(0, start) + replaceAuthService + code.slice(end);
      modified = true;
    }
  }

  if (modified) {
    fs.writeFileSync(filePath, code, "utf-8");
    console.log(` Successfully patched: ${filePath}`);
  } else {
    // Check if already patched
    if (code.includes(r2) && code.includes(r3)) {
      console.log(` Already patched: ${filePath}`);
    } else {
      console.warn(` Warning: Target strings not found in: ${filePath}`);
    }
  }
}
