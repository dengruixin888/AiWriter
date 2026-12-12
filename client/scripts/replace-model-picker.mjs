import fs from "node:fs";

const canonicalSource = fs.readFileSync(new URL("../src/model-picker.tsx", import.meta.url), "utf8");
for (const marker of ["export function ModelPicker(", "export const defaultModelProviders", "function ThinkingTrack("]) {
  if (!canonicalSource.includes(marker)) {
    throw new Error(`Canonical ModelPicker source is missing ${marker}`);
  }
}

// The recovered app has no editable React entrypoint. The S8 adapter below is
// the compiled runtime bridge for this canonical component's provider/callback API.
const replacement = String.raw`function S8(){
  const t=g(B=>B.channels),s=g(B=>B.activeChannelId),a=g(sl),i=g(B=>B.bookId),r=g(B=>B.sessionId),c=g(B=>!!(B.modal||B.settingsOpen||B.authModalOpen||B.picker||B.searchOpen||B.upgradeMsg)),d=g(B=>B.llmCatalog),u=g(B=>B.directModelCatalog),f=g(B=>B.settings.default_model),h=g(B=>B.commitModelSelection),x=g(B=>B.openSettings),p=g(B=>B.showToast),y=g(B=>B.showUpgrade),_=g(B=>B.openAuthModal),N=g(B=>B.refreshLlmCatalog),w=g(B=>B.llmCatalogRefreshing),I=g(B=>B.quotaBalance),j=g(B=>B.quotaBalanceLoading),M=g(B=>B.quotaBalanceError),S=g(B=>B.refreshQuotaBalance),T=Vm(),C=T.reason,R=Dm(I,j,M),[E,z]=b.useState(null),[$,q]=b.useState(s||""),[K,O]=b.useState(""),[D,G]=b.useState(null),[J,H]=b.useState(!1),[ee,W]=b.useState(""),[Y,re]=b.useState(null),[ge,ne]=b.useState(null),me=b.useRef(null),te=b.useRef(null),oe=b.useRef(!0),Ie=b.useRef(0),he=b.useRef(0),X=b.useRef(!1),_e=b.useRef(null),pe=b.useRef(null),ae=b.useRef(!1),ce=b.useRef(E),providerRefs=b.useRef([]),rowRefs=b.useRef([]),Z=b.useId(),Pe=a?.model??f??"",Me=a?.modelLabels?.[Pe]||Pe||"选择模型",qe=b.useMemo(()=>Rb(a,d,u),[a,d,u]),se=!!a&&!At(a)&&!T.allowed,$e=se?C:Wm(a,d),He=!!a&&!se&&!$e&&!qe.error&&qe.kind!=="none",et=Y??ge??qe.modeId,lt=qe.modes.find(B=>B.id===et)?.label??qe.label,rt=He&&qe.strongestId!==null&&et===qe.strongestId,Ze=JSON.stringify([i,r,s,Pe]),Nt=b.useRef(Ze),st=b.useRef(null),U=JSON.stringify([qe.kind,qe.modes,qe.strongestId,d?.sync?.serviceId]),Le=b.useRef(U),providerInfo=B=>mm.find(P=>P.id===B.providerId),providerName=B=>providerInfo(B)?.name||B.label||B.providerId||"模型服务",providerGlyph=B=>{const P=providerInfo(B);return P?.logo?e.jsx("img",{src:P.logo,alt:"",className:"modelpicker-v2__provider-image","aria-hidden":"true"}):e.jsx("span",{className:"modelpicker-v2__provider-mark","aria-hidden":"true",children:P?.mark||B.label?.charAt(0)||"?"})};
  ce.current=E;
  const Q=()=>{st.current=null;Ie.current++;_e.current=null;pe.current=null;X.current=!1;H(!1);ne(null);re(null);W("");z(null)};
  b.useLayoutEffect(()=>{if(Nt.current===Ze)return;Nt.current=Ze;const B=_e.current;B&&B.bookId===i&&B.sessionId===r&&B.channelId===s&&B.model===Pe||Q()},[Ze]);
  b.useLayoutEffect(()=>{if(Le.current===U)return;Le.current=U;re(null);const B=_e.current;B&&B.mode===void 0&&B.channelId===s&&B.model===Pe||X.current&&Q()},[U]);
  b.useEffect(()=>{oe.current=!0;const B=()=>{he.current++;G(null);Q()};return window.addEventListener("mzai-account",B),()=>{oe.current=!1;Ie.current++;pe.current=null;window.removeEventListener("mzai-account",B)}},[]);
  b.useEffect(()=>{if(c){ae.current=!1;z(null);re(null)}},[c]);
  b.useEffect(()=>{if(!E)return;let B=!0;const P=he.current;Cv();Bn().then(Ke=>{B&&P===he.current&&G(Ke.loggedIn)}).catch(()=>{B&&P===he.current&&G(null)});const ke=g.getState();return(!ke.quotaBalance||ke.quotaBalanceError)&&!ke.quotaBalanceLoading&&S(),()=>{B=!1}},[!!E,S]);
  b.useEffect(()=>{if(E&&s&&!K.trim())q(s)},[E,s]);
  b.useLayoutEffect(()=>{if(!E){if(ae.current){ae.current=!1;me.current?.focus()}return}te.current?.querySelector("input[type=search]")?.focus()},[E]);
  const le=(B=!1)=>{ae.current=B;z(null);re(null);W("");O("")},je=()=>{if(E){le();return}if(!t.length){x("model");return}O("");W("");z("models")};
  const Ae=async(B,P,ke)=>{if(X.current){if(ke!==void 0&&_e.current?.mode!==void 0&&_e.current.channelId===B&&_e.current.model===P){pe.current=ke;ne(ke);re(null)}return}const Ke=g.getState();if(ke!==void 0&&(Ke.activeChannelId!==B||Ke.channels.find(Fe=>Fe.id===B)?.model!==P))return;const Je=++Ie.current;X.current=!0;H(!0);W("");re(null);ke!==void 0&&ne(ke);_e.current={channelId:B,model:P,mode:ke,bookId:Ke.bookId,sessionId:Ke.sessionId};ke===void 0&&(st.current=JSON.stringify([Ke.bookId,Ke.sessionId,B,P]));const ht=()=>oe.current&&Ie.current===Je;try{let Fe=ke;for(;;){const Et=await h(B,P,Fe,ht);if(!ht())return;if(!Et){st.current=null;W("模型配置或当前会话已变化，请重新选择。");break}const Ht=pe.current;if(pe.current=null,Fe!==void 0&&Ht!==null){Fe=Ht;continue}le(!0);break}}catch{st.current=null;ht()&&W("模型配置保存失败，已保留上次确认的选择，请重试。")}finally{if(ht()){X.current=!1;_e.current=null;pe.current=null;H(!1);ne(null);re(null)}}};
  const Xe=B=>{a&&He&&Ae(a.id,Pe,B)};
  const Qe=new Set((d?.premium??[]).map(B=>B.id)),Ce=new Map((d?.premium??[]).map(B=>[B.id,B.chargeCost??1])),ft=B=>{if(D===!1)return"登录后即可使用次数包专供模型";if(D===null)return"正在确认登录状态，请稍后重试";if(R)return R;const P=Dc(d,Ce.get(B));return I.totalRemaining<P?(mn(d)?"当前有效额度已用完，购买次数包后使用":"当前有效次数不足，购买次数包后使用"):null};
  const availableChannels=t.filter(B=>At(B)||T.allowed),rails=availableChannels.filter(B=>Ur(B,d).length>0),activeProvider=rails.find(B=>B.id===$)||rails.find(B=>B.id===s)||rails[0],search=K.trim().toLowerCase(),catalogModels=[...(d?.models??[]),...(d?.premium??[])],allRows=rails.flatMap(B=>Ur(B,d).map(P=>({ch:B,model:P,label:B.modelLabels?.[P]||P,description:catalogModels.find(Fe=>Fe.id===P)?.description||"",locked:At(B)&&Qe.has(P)?ft(P):null}))),rows=(search?allRows:activeProvider?allRows.filter(B=>B.ch.id===activeProvider.id):[]).filter(B=>!search||[B.model,B.label,providerName(B.ch),B.ch.label].some(P=>String(P||"").toLowerCase().includes(search))),thinkingModes=He?(qe.modes||[]):[],modeIndex=Math.max(0,thinkingModes.findIndex(B=>B.id===et)),triggerText=$e?"需重选 · "+Me:Me;
  const chooseModel=(B,P,lock)=>{if(J)return;if(lock){D===!1?(le(),_()):D===null||R?p(lock):(le(),y(lock));return}if(s===B&&Pe===P)return;Ae(B,P)};
  const focusRow=B=>{if(!rows.length)return;const P=(B+rows.length)%rows.length;rowRefs.current[P]?.focus()};
  const focusRail=B=>{if(!rails.length)return;const P=(B+rails.length)%rails.length;q(rails[P].id);providerRefs.current[P]?.focus()};
  const onPanelKeyDown=B=>{if(B.key==="Escape"){B.preventDefault();le(!0);return}if(E!=="models"||!["ArrowDown","ArrowUp","Home","End"].includes(B.key)||B.target instanceof HTMLInputElement&&["Home","End"].includes(B.key))return;const P=[...te.current?.querySelectorAll('[role="option"]:not(:disabled)')??[]];if(!P.length)return;B.preventDefault();const ke=P.indexOf(document.activeElement),Ke=B.key==="Home"?0:B.key==="End"?P.length-1:ke<0?(B.key==="ArrowUp"?P.length-1:0):(ke+(B.key==="ArrowUp"?-1:1)+P.length)%P.length;P[Ke]?.focus()};
  const onSearchKeyDown=B=>{if(B.key==="ArrowDown"){B.preventDefault();focusRow(0)}else if(B.key==="Enter"){B.preventDefault();const P=rows[0];P&&chooseModel(P.ch.id,P.model,P.locked)}else if(B.key==="Escape"){B.preventDefault();le(!0)}};
  const providerTitle=activeProvider?providerName(activeProvider):"模型服务";
  return e.jsxs("div",{className:"modelpicker-v2",children:[e.jsxs("button",{ref:me,type:"button",className:"modelpicker-v2__trigger"+($e?" is-warning":""),title:$e??qe.error??"选择模型", "aria-label":"模型与思考强度："+triggerText+(He?"，"+lt:""),"aria-haspopup":"dialog","aria-expanded":E!==null,"aria-controls":E?Z:void 0,onClick:je,children:[a&&e.jsx("span",{className:"modelpicker-v2__trigger-icon",children:providerGlyph(a)}),e.jsx("span",{className:"modelpicker-v2__trigger-label",children:triggerText}),He&&e.jsx("span",{className:"modelpicker-v2__trigger-effort",children:lt}),e.jsx(gt,{size:13,strokeWidth:1.8})]}),e.jsx(As,{open:E!==null,anchorRef:me,onClose:()=>le(),align:"right",preferredSide:"top",minWidth:390,maxHeight:560,className:"modelpicker-v2-popover",children:e.jsxs("div",{ref:te,id:Z,className:"modelpicker-v2__panel",role:"dialog","aria-label":"选择模型", "aria-busy":J,onKeyDown:onPanelKeyDown,children:[e.jsxs("div",{className:"modelpicker-v2__body",children:[e.jsx("div",{className:"modelpicker-v2__rail",role:"tablist","aria-label":"模型服务",children:rails.map((B,P)=>e.jsx("button",{type:"button",role:"tab",id:Z+"-tab-"+B.id,"aria-label":providerName(B),"aria-selected":activeProvider?.id===B.id,tabIndex:activeProvider?.id===B.id?0:-1,ref:Ke=>{providerRefs.current[P]=Ke},onClick:()=>{O("");q(B.id)},onKeyDown:Ke=>{if(Ke.key==="ArrowDown"){Ke.preventDefault();focusRail(P+1)}else if(Ke.key==="ArrowUp"){Ke.preventDefault();focusRail(P-1)}else if(Ke.key==="Home"){Ke.preventDefault();focusRail(0)}else if(Ke.key==="End"){Ke.preventDefault();focusRail(rails.length-1)}else if(Ke.key==="ArrowRight"){Ke.preventDefault();focusRow(0)}},className:"modelpicker-v2__rail-button"+(activeProvider?.id===B.id&&!search?" is-active":""),children:providerGlyph(B)},B.id))}),e.jsxs("div",{className:"modelpicker-v2__main",children:[e.jsxs("div",{className:"modelpicker-v2__search",children:[e.jsx(zs,{size:14,"aria-hidden":"true"}),e.jsx("input",{type:"search",placeholder:"搜索模型", "aria-label":"搜索模型",value:K,onChange:B=>O(B.target.value),onKeyDown:onSearchKeyDown,autoComplete:"off",spellCheck:false}),K?e.jsx("button",{type:"button",className:"modelpicker-v2__clear","aria-label":"清除搜索",onClick:()=>O(""),children:"×"}):null]}),e.jsxs("div",{className:"modelpicker-v2__list-head",children:[e.jsx("span",{children:search?rows.length+" 个结果":providerTitle}),e.jsxs("span",{className:"modelpicker-v2__head-actions",children:[a&&At(a)?e.jsx("button",{type:"button",className:"modelpicker-v2__icon-button",title:"刷新模型目录","aria-label":"刷新模型目录",disabled:w||J,onClick:()=>{N(!0).then(B=>p(hv(B).text)).catch(()=>p("暂时无法刷新模型目录，已保留当前列表。"))},children:e.jsx(Js,{size:14,className:w?"mz-spin":void 0})}):null,e.jsx("button",{type:"button",className:"modelpicker-v2__icon-button",title:"模型设置","aria-label":"模型设置",onClick:()=>{le();x("model")},children:e.jsx(lw,{size:14})})]})]}),($e||qe.error)&&e.jsx("p",{className:"modelpicker-v2__notice",role:"status",children:$e??qe.error}),!rows.length&&e.jsx("p",{className:"modelpicker-v2__empty",children:search?"没有匹配的模型":rails.length?"暂无可用模型":"请先在模型设置中配置服务"}),e.jsx("div",{className:"modelpicker-v2__list",role:"listbox","aria-label":search?"搜索结果":providerTitle,children:rows.map((B,P)=>e.jsxs("button",{type:"button",role:"option","aria-selected":B.ch.id===s&&B.model===Pe,tabIndex:P===0?0:-1,ref:Ke=>{rowRefs.current[P]=Ke},disabled:J,title:B.locked??B.label,onClick:()=>chooseModel(B.ch.id,B.model,B.locked),onKeyDown:Ke=>{if(Ke.key==="Enter"||Ke.key===" "){Ke.preventDefault();chooseModel(B.ch.id,B.model,B.locked)}},className:"modelpicker-v2__option"+(B.ch.id===s&&B.model===Pe?" is-selected":"")+(B.locked?" is-locked":""),children:[search?e.jsx("span",{className:"modelpicker-v2__row-provider",children:providerGlyph(B.ch)}):null,e.jsxs("span",{className:"modelpicker-v2__row-main",children:[e.jsxs("span",{className:"modelpicker-v2__row-title",children:[e.jsx("span",{className:"modelpicker-v2__row-name",children:B.label}),B.ch.id===s&&B.model===Pe?e.jsx(_t,{size:15,strokeWidth:2.2}):null]}),e.jsx("span",{className:"modelpicker-v2__row-description",children:B.model})]}),B.locked?e.jsx("span",{className:"modelpicker-v2__lock",children:"锁定"}):He&&B.ch.id===s&&B.model===Pe?e.jsx("span",{className:"modelpicker-v2__capability",children:"思考"}):null]},JSON.stringify([B.ch.id,B.model]))})})]})]}),e.jsxs("div",{className:"modelpicker-v2__footer",children:[e.jsxs("span",{className:"modelpicker-v2__thinking-label",children:[e.jsx("span",{className:"modelpicker-v2__meter",children:(thinkingModes.length?thinkingModes:[]).map((B,P)=>e.jsx("i",{className:P<modeIndex?"is-filled":"",style:{height:5+P*2.5+"px"}},B.id))}),e.jsx("span",{children:"思考"})]}),thinkingModes.length?e.jsx("div",{className:"modelpicker-v2__thinking-track",role:"radiogroup","aria-label":"思考强度",children:thinkingModes.map(B=>e.jsx("button",{type:"button",role:"radio","aria-checked":B.id===et,disabled:J||!He,onClick:()=>Xe(B.id),className:B.id===et?"is-active":"",title:B.description,children:B.label},B.id))}):e.jsx("span",{className:"modelpicker-v2__thinking-empty",children:a?"当前模型不支持思考强度":"选择模型后可设置思考强度"})]})]})})]})}
`;

const renderReplacement = String.raw`
  const railView=rails.map((B,P)=>e.jsx("button",{type:"button",role:"tab",id:Z+"-tab-"+B.id,"aria-label":providerName(B),"aria-selected":activeProvider?.id===B.id,tabIndex:activeProvider?.id===B.id?0:-1,ref:Ke=>{providerRefs.current[P]=Ke},onClick:()=>{O("");q(B.id)},onKeyDown:Ke=>{if(Ke.key==="ArrowDown"){Ke.preventDefault();focusRail(P+1)}else if(Ke.key==="ArrowUp"){Ke.preventDefault();focusRail(P-1)}else if(Ke.key==="Home"){Ke.preventDefault();focusRail(0)}else if(Ke.key==="End"){Ke.preventDefault();focusRail(rails.length-1)}else if(Ke.key==="ArrowRight"){Ke.preventDefault();focusRow(0)}},className:"modelpicker-v2__rail-button"+(activeProvider?.id===B.id&&!search?" is-active":""),children:providerGlyph(B)},B.id));
  const rowView=rows.map((B,P)=>e.jsxs("button",{type:"button",role:"option","aria-selected":B.ch.id===s&&B.model===Pe,tabIndex:P===0?0:-1,ref:Ke=>{rowRefs.current[P]=Ke},disabled:J,title:B.locked??B.label,onClick:()=>chooseModel(B.ch.id,B.model,B.locked),onKeyDown:Ke=>{if(Ke.key==="Enter"||Ke.key===" "){Ke.preventDefault();chooseModel(B.ch.id,B.model,B.locked)}},className:"modelpicker-v2__option"+(B.ch.id===s&&B.model===Pe?" is-selected":"")+(B.locked?" is-locked":""),children:[search?e.jsx("span",{className:"modelpicker-v2__row-provider",children:providerGlyph(B.ch)}):null,e.jsxs("span",{className:"modelpicker-v2__row-main",children:[e.jsxs("span",{className:"modelpicker-v2__row-title",children:[e.jsx("span",{className:"modelpicker-v2__row-name",children:B.label}),B.ch.id===s&&B.model===Pe?e.jsx(_t,{size:15,strokeWidth:2.2}):null]}),B.description?e.jsx("span",{className:"modelpicker-v2__row-description",children:B.description}):null]}),B.locked?e.jsx("span",{className:"modelpicker-v2__lock",children:"锁定"}):He&&B.ch.id===s&&B.model===Pe?e.jsx("span",{className:"modelpicker-v2__capability",children:"思考"}):null]},JSON.stringify([B.ch.id,B.model])));
  const thinkingView=thinkingModes.length?e.jsx("div",{className:"modelpicker-v2__thinking-track",role:"radiogroup","aria-label":"思考强度",children:thinkingModes.map(B=>e.jsx("button",{type:"button",role:"radio","aria-checked":B.id===et,disabled:J||!He,onClick:()=>Xe(B.id),className:B.id===et?"is-active":"",title:B.description,children:B.label},B.id))}):e.jsx("span",{className:"modelpicker-v2__thinking-empty",children:a?"当前模型不支持思考强度":"选择模型后可设置思考强度"});
  return e.jsxs("div",{className:"modelpicker-v2",children:[e.jsxs("button",{ref:me,type:"button",className:"modelpicker-v2__trigger"+($e?" is-warning":""),title:$e??qe.error??"选择模型","aria-label":"模型与思考强度："+triggerText+(He?"，"+lt:""),"aria-haspopup":"dialog","aria-expanded":E!==null,"aria-controls":E?Z:void 0,onClick:je,children:[a&&e.jsx("span",{className:"modelpicker-v2__trigger-icon",children:providerGlyph(a)}),e.jsx("span",{className:"modelpicker-v2__trigger-label",children:triggerText}),He&&e.jsx("span",{className:"modelpicker-v2__trigger-effort",children:lt}),e.jsx(gt,{size:13,strokeWidth:1.8})]}),e.jsx(As,{open:E!==null,anchorRef:me,onClose:()=>le(),align:"right",preferredSide:"top",minWidth:390,maxHeight:560,className:"modelpicker-v2-popover",children:e.jsxs("div",{ref:te,id:Z,className:"modelpicker-v2__panel",role:"dialog","aria-label":"选择模型","aria-busy":J,onKeyDown:onPanelKeyDown,children:[e.jsxs("div",{className:"modelpicker-v2__body",children:[e.jsx("div",{className:"modelpicker-v2__rail",role:"tablist","aria-label":"模型服务",children:railView}),e.jsxs("div",{className:"modelpicker-v2__main",children:[e.jsxs("div",{className:"modelpicker-v2__search",children:[e.jsx(zs,{size:14,"aria-hidden":"true"}),e.jsx("input",{type:"search",placeholder:"搜索模型","aria-label":"搜索模型",value:K,onChange:B=>O(B.target.value),onKeyDown:onSearchKeyDown,autoComplete:"off",spellCheck:false}),K?e.jsx("button",{type:"button",className:"modelpicker-v2__clear","aria-label":"清除搜索",onClick:()=>O(""),children:"×"}):null]}),e.jsxs("div",{className:"modelpicker-v2__list-head",children:[e.jsx("span",{children:search?rows.length+" 个结果":providerTitle}),e.jsxs("span",{className:"modelpicker-v2__head-actions",children:[a&&At(a)?e.jsx("button",{type:"button",className:"modelpicker-v2__icon-button",title:"刷新模型目录","aria-label":"刷新模型目录",disabled:w||J,onClick:()=>{N(!0).then(B=>p(hv(B).text)).catch(()=>p("暂时无法刷新模型目录，已保留当前列表。"))},children:e.jsx(Js,{size:14,className:w?"mz-spin":void 0})}):null,e.jsx("button",{type:"button",className:"modelpicker-v2__icon-button",title:"模型设置","aria-label":"模型设置",onClick:()=>{le();x("model")},children:e.jsx(lw,{size:14})]})]}),($e||qe.error)&&e.jsx("p",{className:"modelpicker-v2__notice",role:"status",children:$e??qe.error}),!rows.length&&e.jsx("p",{className:"modelpicker-v2__empty",children:search?"没有匹配的模型":rails.length?"暂无可用模型":"请先在模型设置中配置服务"}),e.jsx("div",{className:"modelpicker-v2__list",role:"listbox","aria-label":search?"搜索结果":providerTitle,children:rowView})]})]}),e.jsxs("div",{className:"modelpicker-v2__footer",children:[e.jsxs("span",{className:"modelpicker-v2__thinking-label",children:[e.jsx("span",{className:"modelpicker-v2__meter",children:(thinkingModes.length?thinkingModes:[]).map((B,P)=>e.jsx("i",{className:P<modeIndex?"is-filled":"",style:{height:5+P*2.5+"px"}},B.id))}),e.jsx("span",{children:"思考"})]}),thinkingView]})]})})]});
}`;
const renderStart = replacement.indexOf('  return e.jsxs("div"');
const baseReplacement = renderStart < 0 ? replacement : replacement.slice(0, renderStart);
const normalizedRender = renderReplacement.replace(
  'children:e.jsx(lw,{size:14})]})',
  'children:e.jsx(lw,{size:14})})]})',
);
const replacementWithRender = renderStart < 0 ? replacement : baseReplacement + normalizedRender;
const categoryRuntime = String.raw`const catalogModels=[...(d?.models??[]),...(d?.premium??[])],catalogById=new Map(catalogModels.map(B=>[B.id||B.modelKey,B])),catalogCategories=new Map((d?.categories??[]).map(B=>[String(B.categoryKey||B.key||B.id||"").toLowerCase(),B])),categoryForModel=B=>{const P=catalogById.get(B)||{},ke=String(P.categoryKey||P.category||"other").toLowerCase(),Fe=catalogCategories.get(ke)||{},rawIconKey=String(P.iconKey||Fe.iconKey||ke).toLowerCase(),profileKey=/^deepseek-v4-(?:flash|pro)$/.test(B)?"deepseek-v4":B==="glm-5"||B==="glm-5-turbo"?"glm-5":B==="glm-5.2"?"glm-5.2":B==="glm-5.3"?"glm-5.3":void 0;return{id:ke,name:P.categoryName||Fe.displayName||Fe.name||ke,iconKey:rawIconKey==="grok"?"xai":rawIconKey,iconUrl:P.iconUrl||Fe.iconUrl||"",profileKey,sortOrder:Number(Fe.sortOrder)||0}},buildCategoryRails=B=>{const P=new Map;B.forEach(ke=>Ur(ke,d).forEach(Fe=>{const Et=catalogById.get(Fe)||{},Ht=At(ke)?categoryForModel(Fe):{id:"channel:"+ke.id,name:ke.label,iconKey:ke.categoryIconKey||ke.providerId,iconUrl:ke.categoryIconUrl||"",sortOrder:0},Je=P.get(Ht.id)||{...Ht,models:[]};Je.models.push({id:Fe,ch:ke,label:Et.displayName||Et.name||ke.modelLabels?.[Fe]||Fe,description:Et.description||"",locked:At(ke)&&Qe.has(Fe)?ft(Fe):null}),P.set(Ht.id,Je)}));return[...P.values()].sort((B,P)=>(B.sortOrder||0)-(P.sortOrder||0))};`;
let withFallbackModes = replacementWithRender.replace(
  'const availableChannels=t.filter(B=>At(B)||T.allowed),rails=availableChannels.filter(B=>Ur(B,d).length>0),activeProvider=rails.find(B=>B.id===$)||rails.find(B=>B.id===s)||rails[0],search=K.trim().toLowerCase(),catalogModels=[...(d?.models??[]),...(d?.premium??[])],allRows=rails.flatMap(B=>Ur(B,d).map(P=>({ch:B,model:P,label:B.modelLabels?.[P]||P,description:catalogModels.find(Fe=>Fe.id===P)?.description||"",locked:At(B)&&Qe.has(P)?ft(P):null}))),rows=(search?allRows:activeProvider?allRows.filter(B=>B.ch.id===activeProvider.id):[]).filter',
  `${categoryRuntime}const availableChannels=t.filter(B=>At(B)||T.allowed),rails=buildCategoryRails(availableChannels),activeProvider=rails.find(B=>B.id===$)||rails.find(B=>B.models.some(P=>P.ch.id===s&&P.id===Pe))||rails[0],search=K.trim().toLowerCase(),allRows=rails.flatMap(B=>B.models.map(P=>({category:B,ch:P.ch,model:P.id,label:P.label,description:P.description,locked:P.locked}))),rows=(search?allRows:activeProvider?allRows.filter(B=>B.category.id===activeProvider.id):[]).filter`,
).replace(
  'thinkingModes=He?(qe.modes||[]):[]',
  'thinkingModes=He?(qe.modes||[]).filter(B=>!["auto","none","off","disabled"].includes(B.id)):[]',
);
withFallbackModes = withFallbackModes
  .replace('Me=a?.modelLabels?.[Pe]||Pe||"选择模型"', 'Me=a?.modelLabels?.[Pe]||[...(d?.models??[]),...(d?.premium??[])].find(B=>(B.id||B.modelKey)===Pe)?.displayName||[...(d?.models??[]),...(d?.premium??[])].find(B=>(B.id||B.modelKey)===Pe)?.name||Pe||"选择模型"')
  .replace('providerInfo=B=>mm.find(P=>P.id===B.providerId),providerName=B=>providerInfo(B)?.name||B.label||B.providerId||"模型服务"', 'providerInfo=B=>mm.find(P=>P.id===B?.providerId)||mm.find(P=>P.id===B?.categoryKey)||null,providerName=B=>B?.name||providerInfo(B)?.name||B?.label||B?.providerId||"模型服务"')
  .replace('providerGlyph=B=>{const P=providerInfo(B),key=String(B?.iconKey||"").toLowerCase().replace(/[^a-z0-9_-]/g,""),asset=key&&key!=="default"?"/logos/"+key+".svg":"",src=B?.iconUrl||asset||P?.logo,mark=String(B?.name||B?.label||P?.name||P?.mark||"?").charAt(0);return src?e.jsx("img",{src,alt:"",className:"modelpicker-v2__provider-image","aria-hidden":"true",onError:Et=>{const img=Et.currentTarget;if(!img.dataset.assetTried&&asset&&img.src!==new URL(asset,window.location.href).href){img.dataset.assetTried="1";img.src=asset;return}if(!img.dataset.providerTried&&P?.logo&&img.src!==new URL(P.logo,window.location.href).href){img.dataset.providerTried="1";img.src=P.logo;return}const fallback=document.createElement("span");fallback.className="modelpicker-v2__provider-mark";fallback.setAttribute("aria-hidden","true");fallback.textContent=mark;img.replaceWith(fallback)}}):e.jsx("span",{className:"modelpicker-v2__provider-mark","aria-hidden":"true",children:mark})}', 'providerGlyph=B=>{const P=providerInfo(B);return P?.logo?e.jsx("img",{src:P.logo,alt:"",className:"modelpicker-v2__provider-image","aria-hidden":"true"}):e.jsx("span",{className:"modelpicker-v2__provider-mark","aria-hidden":"true",children:P?.mark||B.label?.charAt(0)||"?"})}')
  .replace('),thinkingModes=He?', '),selectedCategory=allRows.find(B=>B.ch.id===s&&B.model===Pe)?.category,thinkingModes=He?')
  .replace('children:[a&&e.jsx("span",{className:"modelpicker-v2__trigger-icon",children:providerGlyph(a)})', 'children:[a&&e.jsx("span",{className:"modelpicker-v2__trigger-icon",children:providerGlyph(selectedCategory||a)})')
  .replaceAll('providerGlyph(B.ch)', 'providerGlyph(B.category)');
withFallbackModes = withFallbackModes.replace(
  'providerGlyph=B=>{const P=providerInfo(B);return P?.logo?e.jsx("img",{src:P.logo,alt:"",className:"modelpicker-v2__provider-image","aria-hidden":"true"}):e.jsx("span",{className:"modelpicker-v2__provider-mark","aria-hidden":"true",children:P?.mark||B.label?.charAt(0)||"?"})}',
  'providerGlyph=B=>{const P=providerInfo(B),key=String(B?.iconKey||"").toLowerCase().replace(/[^a-z0-9_-]/g,""),asset=key&&key!=="default"?"/logos/"+key+".svg":"",src=B?.iconUrl||asset||P?.logo,mark=String(B?.name||B?.label||P?.name||P?.mark||"?").charAt(0);return src?e.jsx("img",{src,alt:"",className:"modelpicker-v2__provider-image","aria-hidden":"true"}):e.jsx("span",{className:"modelpicker-v2__provider-mark","aria-hidden":"true",children:mark})}',
);
const effortCountAnchor = 'const providerTitle=activeProvider?providerName(activeProvider):"模型服务";';
const withEffortCount = withFallbackModes.replace(effortCountAnchor, `${effortCountAnchor}\n  const filledModeCount=He&&! ["none","off","disabled"].includes(et)?modeIndex+1:0;`.replace('&&! [','&&!['));
const withThinkingMeter = withEffortCount
  .replace('He&&e.jsx("span",{className:"modelpicker-v2__trigger-effort",children:lt})', 'a&&e.jsx("span",{className:"modelpicker-v2__trigger-effort","aria-label":"模型强度："+(He?lt:"服务商默认"),title:He?lt:"此模型暂无可调强度配置",children:e.jsx("span",{className:"modelpicker-v2__meter","aria-hidden":"true",children:thinkingModes.map((B,P)=>e.jsx("i",{className:P<filledModeCount?"is-filled":"",style:{height:5+P*2.5+"px"}},B.id))})})')
  .replaceAll('P<modeIndex?"is-filled":""', 'P<filledModeCount?"is-filled":""')
  .replace('role:"radiogroup","aria-label":"思考强度",children:thinkingModes.map', 'role:"radiogroup","aria-label":He?"思考强度":"思考强度（当前模型使用服务商默认设置）",title:He?void 0:"此模型暂无可调强度配置",children:thinkingModes.map')
  .replace('e.jsx("span",{children:"思考"})', 'e.jsx("span",{children:He?"思考":"思考 · 默认"})');
let compiledReplacement = withThinkingMeter.replace(
  'B.locked?e.jsx("span",{className:"modelpicker-v2__lock",children:"锁定"}):He&&B.ch.id===s&&B.model===Pe?e.jsx("span",{className:"modelpicker-v2__capability",children:"思考"}):null]},JSON.stringify([B.ch.id,B.model]))',
  '(B.locked?e.jsx("span",{className:"modelpicker-v2__lock",children:"锁定"}):He&&B.ch.id===s&&B.model===Pe?e.jsx("span",{className:"modelpicker-v2__capability",children:"思考"}):null)]},JSON.stringify([B.ch.id,B.model]))',
);
if (compiledReplacement === replacementWithRender) {
  throw new Error("Model picker row expression was not normalized");
}

// Remove legacy search behavior after the recovered bundle variants are composed.
function replacePickerSearch(source) {
  let next = source;
  const replaceRequired = (before, after, label = before) => {
    if (!next.includes(before)) throw new Error(`Model picker search marker not found: ${label}`);
    next = next.replace(before, after);
  };

  replaceRequired(',[K,O]=b.useState(""),', ',');
  replaceRequired('b.useEffect(()=>{if(E&&s&&!K.trim())q(s)},[E,s]);', '');
  replaceRequired('te.current?.querySelector("input[type=search]")?.focus()', 'rowRefs.current[0]?.focus()');
  next = next.replaceAll('O("")', '');
  next = next.replace('onClick:()=>{;q(B.id)}', 'onClick:()=>{q(B.id)}');

  const searchKeyHandler = next.match(/^  const onSearchKeyDown=.*\r?\n/m);
  if (!searchKeyHandler) throw new Error("Model picker search keyboard handler was not found");
  next = next.replace(searchKeyHandler[0], '');

  replaceRequired('search=K.trim().toLowerCase(),', '');
  const filteredRows = /,rows=\(search\?allRows:activeProvider\?allRows\.filter\(B=>B\.category\.id===activeProvider\.id\):\[\]\)\.filter\(B=>!search\|\|.*?\),selectedCategory=/;
  if (!filteredRows.test(next)) throw new Error("Model picker filtered row expression was not found");
  next = next.replace(filteredRows, ',rows=(activeProvider?allRows.filter(B=>B.category.id===activeProvider.id):[]),selectedCategory=');

  replaceRequired('className:"modelpicker-v2__rail-button"+(activeProvider?.id===B.id&&!search?" is-active":"")', 'className:"modelpicker-v2__rail-button"+(activeProvider?.id===B.id?" is-active":"")');

  const searchStart = next.indexOf('e.jsxs("div",{className:"modelpicker-v2__search"');
  const listHead = next.indexOf(',e.jsxs("div",{className:"modelpicker-v2__list-head"', searchStart);
  if (searchStart < 0 || listHead < 0) throw new Error("Model picker search control was not found");
  next = next.slice(0, searchStart) + next.slice(listHead + 1);

  replaceRequired('children:search?rows.length+" 个结果":providerTitle', 'children:providerTitle');
  replaceRequired('children:search?"没有匹配的模型":rails.length?"暂无可用模型":"请先在模型设置中配置服务"', 'children:"暂无可用模型"');
  replaceRequired('"aria-label":search?"搜索结果":providerTitle', '"aria-label":providerTitle');
  replaceRequired('children:[search?e.jsx("span",{className:"modelpicker-v2__row-provider",children:providerGlyph(B.category)}):null,e.jsxs("span"', 'children:[e.jsxs("span"');
  replaceRequired('minWidth:390', 'minWidth:0');

  for (const marker of ['[K,O]=b.useState', 'onSearchKeyDown', 'className:"modelpicker-v2__search"', 'placeholder:"搜索模型"', 'search=K.trim().toLowerCase()']) {
    if (next.includes(marker)) throw new Error(`Model picker search remains in runtime output: ${marker}`);
  }
  return next;
}

compiledReplacement = replacePickerSearch(compiledReplacement);

function preservePickerAfterThinkingChange(source) {
  const before = 'const Ht=pe.current;if(pe.current=null,Fe!==void 0&&Ht!==null){Fe=Ht;continue}le(!0);break';
  const after = 'const Ht=pe.current;if(pe.current=null,Fe!==void 0&&Ht!==null){Fe=Ht;continue}if(Fe===void 0)le(!0);break';
  if (!source.includes(before)) throw new Error("Model selection close behavior marker was not found");
  return source.replace(before, after);
}

compiledReplacement = preservePickerAfterThinkingChange(compiledReplacement);

const targets = [
  "../../assets/index-CQbDFu4o.js",
  "../web-dist/assets/index-CQbDFu4o.js",
];

for (const relativePath of targets) {
  const path = new URL(relativePath, import.meta.url);
  const source = fs.readFileSync(path, "utf8");
  const start = source.indexOf("function S8(){");
  const end = source.indexOf("const l_=7", start);
  if (start < 0 || end < 0 || end <= start) {
    throw new Error(`Model picker marker not found in ${path.pathname}`);
  }
  let next = source.slice(0, start) + compiledReplacement + source.slice(end);
  const builtinProfileResolver = /function ([\w$]+)\(t,s\)\{(?:return t&&At\(t\)\?[^}]+|if\(!t\|\|!At\(t\)\)return"";[^}]+)\}/;
  const resolvedBuiltinProfile = (match, name) => `function ${name}(t,s){if(!t||!At(t))return"";const a=[...s?.models??[],...s?.premium??[]].find(i=>i.id===t.model)?.profileKey;if(a)return a;const i=String(t.model??"").toLowerCase();return i==="deepseek-v4-flash"||i==="deepseek-v4-pro"?"deepseek-v4":i==="glm-5"||i==="glm-5-turbo"?"glm-5":i==="glm-5.2"?"glm-5.2":i==="glm-5.3"?"glm-5.3":Nc(t.model)?.id||""}`;
  if (!builtinProfileResolver.test(next)) throw new Error(`Built-in profile resolver marker not found in ${path.pathname}`);
  next = next.replace(builtinProfileResolver, resolvedBuiltinProfile);
  const legacySolPattern = '},{id:"deepseek-v4",label:"DeepSeek V4"';
  const gpt61Sol = '},{id:"gpt-6.1-sol",label:"GPT 6.1 Sol",pattern:"^(?:openai/)?(?:[a-z0-9]+-)?gpt-?6\\\\.1-sol(?:-[0-9]{4}-[0-9]{2}-[0-9]{2})?$",kind:"gpt",efforts:["low","medium","high","xhigh","max"],chatTools:!0},{id:"deepseek-v4",label:"DeepSeek V4"';
  if (!next.includes('id:"gpt-6.1-sol"')) {
    if (next.includes(legacySolPattern)) {
      next = next.replace(legacySolPattern, gpt61Sol);
    } else {
      console.log(`GPT-6.1 profile marker is not present in current bundle ${path.pathname}; keeping current catalog`);
    }
  } else {
    next = next.replace('gpt-?6\\.1-sol', 'gpt-?6\\\\.1-sol');
  }
  new Function(compiledReplacement);
  fs.writeFileSync(path, next);
  console.log(`updated ${path.pathname}`);
}

await import("./patch-model-picker-icons.mjs");
