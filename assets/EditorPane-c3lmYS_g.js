import{j as s,g as jn,a as u}from"./markdown-DhxcOGhS.js";import{T as Sn,b as Nn,c as Mn,E as De,i as Cn,P as rt,d as ot,D as Kt,M as qt,e as En,N as X,f as be,g as Vt,F as Je,h as re,S as Tn,R as zn,j as Xt,k as Rn,u as In,l as Ln,m as $n,n as An,o as Dn,p as Pn,q as On,s as Fn,t as Hn,a as Yt,v as Bn}from"./tiptap-BTSSCbLf.js";import{c as oe,ay as Wn,u as applicationStore,az as legacyFlush,aA as se,aB as Un,aC as q,aD as Kn,aE as _t,aF as qn,aG as at,J as Vn,X as pe,al as Pe,aH as Qe,aI as ke,aJ as it,aK as lt,aL as Jt,am as Qt,ao as vt,aM as Xn,aN as Zt,aO as en,aP as Yn,an as Jn,a9 as Qn,aQ as wt,aR as Zn,aS as tn,aT as yt,aU as es,aV as jt,aW as ts,aX as ns,I as St,aY as ss,aZ as rs,a_ as Nt,a$ as os,b0 as as,b1 as is,b2 as Mt,A as ls,b3 as cs,b4 as Ct,b5 as us,b6 as Ie,b7 as ds,b8 as fs,b9 as ms,ba as ps,bb as je,bc as Se,bd as Et,H as hs,Q as bs,be as gs,bf as xs,bg as ks,bh as _s,bi as vs}from"./index-CQbDFu4o.js";import{t as ws,b as ys,a as js,n as Ss,s as Ns,r as Ms,c as Cs,H as Es,C as Ts,S as Tt,L as zs,W as Rs,d as Is,A as Ls,B as $s,P as As,e as Ds,f as Ps}from"./assistIntent-DrES0J-K.js";import"./thumbs-up-CoyTqODr.js";
import{getEditorWorkspace}from"./editor-workspace.js";import{createPaneAssist}from"./assistIntent-DrES0J-K.js";
import{createEditorWorkspaceView}from"./editor-workspace-view.js";
/* aiwriter-editor-workspace-factory-v1 */
function createAiWriterPane(paneId){
const paneAssist=createPaneAssist(paneId);const{t:ws,b:ys,a:js,n:Ss,s:Ns,r:Ms,c:Cs,H:Es,C:Ts,S:Tt,L:zs,W:Rs,d:Is,A:Ls,B:$s,P:As,e:Ds,f:Ps}=paneAssist;
const workspace=getEditorWorkspace(),y=workspace.paneStore(paneId),Gn=(flush,pending)=>workspace.registerFlush(paneId,flush,pending);
const Os=[["path",{d:"M6 12h9a4 4 0 0 1 0 8H7a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h7a4 4 0 0 1 0 8",key:"mg9rjx"}]],Fs=oe("bold",Os);const Hs=[["path",{d:"M4 12h8",key:"17cfdx"}],["path",{d:"M4 18V6",key:"1rz3zl"}],["path",{d:"M12 18V6",key:"zqpxq5"}],["path",{d:"m17 12 3-2v8",key:"1hhhft"}]],Bs=oe("heading-1",Hs);const Ws=[["path",{d:"M4 12h8",key:"17cfdx"}],["path",{d:"M4 18V6",key:"1rz3zl"}],["path",{d:"M12 18V6",key:"zqpxq5"}],["path",{d:"M21 18h-4c0-4 4-3 4-6 0-1.5-2-2.5-4-1",key:"9jr5yi"}]],Gs=oe("heading-2",Ws);const Us=[["line",{x1:"19",x2:"10",y1:"4",y2:"4",key:"15jd3p"}],["line",{x1:"14",x2:"5",y1:"20",y2:"20",key:"bu0au3"}],["line",{x1:"15",x2:"9",y1:"4",y2:"20",key:"uljnxc"}]],Ks=oe("italic",Us);const qs=[["path",{d:"M3 5h.01",key:"18ugdj"}],["path",{d:"M3 12h.01",key:"nlz23k"}],["path",{d:"M3 19h.01",key:"noohij"}],["path",{d:"M8 5h13",key:"1pao27"}],["path",{d:"M8 12h13",key:"1za7za"}],["path",{d:"M8 19h13",key:"m83p4d"}]],Vs=oe("list",qs);const Xs=[["path",{d:"M15 3h6v6",key:"1q9fwt"}],["path",{d:"m21 3-7 7",key:"1l2asr"}],["path",{d:"m3 21 7-7",key:"tjx5ai"}],["path",{d:"M9 21H3v-6",key:"wtvkvv"}]],Ys=oe("maximize-2",Xs);const Js=[["path",{d:"m14 10 7-7",key:"oa77jy"}],["path",{d:"M20 10h-6V4",key:"mjg0md"}],["path",{d:"m3 21 7-7",key:"tjx5ai"}],["path",{d:"M4 14h6v6",key:"rmj7iw"}]],Qs=oe("minimize-2",Js);const Zs=[["path",{d:"M16 3a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2 1 1 0 0 1 1 1v1a2 2 0 0 1-2 2 1 1 0 0 0-1 1v2a1 1 0 0 0 1 1 6 6 0 0 0 6-6V5a2 2 0 0 0-2-2z",key:"rib7q0"}],["path",{d:"M5 3a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2 1 1 0 0 1 1 1v1a2 2 0 0 1-2 2 1 1 0 0 0-1 1v2a1 1 0 0 0 1 1 6 6 0 0 0 6-6V5a2 2 0 0 0-2-2z",key:"1ymkrd"}]],er=oe("quote",Zs);const tr=[["path",{d:"m15 14 5-5-5-5",key:"12vg1m"}],["path",{d:"M20 9H9.5A5.5 5.5 0 0 0 4 14.5A5.5 5.5 0 0 0 9.5 20H13",key:"6uklza"}]],nr=oe("redo-2",tr);const sr=[["path",{d:"m16 16-3 3 3 3",key:"117b85"}],["path",{d:"M3 12h14.5a1 1 0 0 1 0 7H13",key:"18xa6z"}],["path",{d:"M3 19h6",key:"1ygdsz"}],["path",{d:"M3 5h18",key:"1u36vt"}]],rr=oe("text-wrap",sr);



































































































































































































































































































































function AiWriterEditorDocumentIndex(editor){
  let text="";
  const positions=[];
  let textblocks=0;
  function walk(node,pos,isRoot){
    if(node.isText){
      const value=node.text||"";
      for(let index=0;index<value.length;index++){text+=value.charAt(index);positions.push(pos+index)}
      return;
    }
    if(node.type?.name==="hardBreak"){text+="\n";positions.push(pos);return}
    if(node.isTextblock&&textblocks++){text+="\n";positions.push(pos)}
    node.forEach((child,offset)=>walk(child,isRoot?offset:pos+1+offset,!1));
  }
  walk(editor.state.doc,0,!0);
  return{text,positions};
}
function AiWriterCancelInlineChat(requestId){
  if(!requestId)return;
  const bridge=window.__AIWRITER_BACKEND__;
  if(bridge&&typeof bridge.invoke==="function")bridge.invoke("cancel_inline_chat",{requestId}).catch(()=>{});
}
function AiWriterEditorMatches(editor,query){
  if(!editor||editor.isDestroyed||!query)return[];
  const index=AiWriterEditorDocumentIndex(editor);
  const matches=[];
  let offset=0;
  let found=-1;
  while((found=index.text.indexOf(query,offset))>=0){
    const from=index.positions[found];
    const last=index.positions[found+query.length-1];
    if(from!=null&&last!=null)matches.push({from,to:last+1});
    offset=found+query.length;
  }
  return matches;
}
function AiWriterEditorQuickActions({editor}){
  const[panel,setPanel]=u.useState("");
  const[query,setQuery]=u.useState("");
  const[replacement,setReplacement]=u.useState("");
  const[revision,setRevision]=u.useState(0);
  const findInput=u.useRef(null);
  u.useEffect(()=>{
    if(!editor||editor.isDestroyed)return;
    const update=()=>setRevision(value=>value+1);
    editor.on("transaction",update);
    return()=>editor.off("transaction",update);
  },[editor]);
  u.useEffect(()=>{
    if(!panel)return;
    const frame=requestAnimationFrame(()=>findInput.current?.focus());
    return()=>cancelAnimationFrame(frame);
  },[panel]);

  const matches=panel?AiWriterEditorMatches(editor,query):[];
  const keepEditorFocus=event=>event.preventDefault();
  const closePanel=()=>setPanel("");
  const showFind=mode=>setPanel(current=>current===mode?"":mode);
  const noMatches=()=>y.getState().showToast("没有找到匹配内容");
  const moveMatch=direction=>{
    if(!editor||editor.isDestroyed)return;
    const found=AiWriterEditorMatches(editor,query);
    if(!found.length){noMatches();return}
    const selection=editor.state.selection;
    let match;
    if(direction>0){
      match=found.find(item=>item.from>=selection.to)||found[0];
    }else{
      const previous=found.filter(item=>item.to<=selection.from);
      match=previous[previous.length-1]||found[found.length-1];
    }
    editor.chain().focus().setTextSelection({from:match.from,to:match.to}).run();
  };
  const replaceOne=()=>{
    if(!query){y.getState().showToast("请输入搜索内容");return}
    if(!editor||editor.isDestroyed||!editor.isEditable){y.getState().showToast("当前文档不可编辑");return}
    const found=AiWriterEditorMatches(editor,query);
    if(!found.length){noMatches();return}
    const selection=editor.state.selection;
    const match=found.find(item=>item.from===selection.from&&item.to===selection.to)
      ||found.find(item=>item.from>=selection.from)||found[0];
    editor.view.dispatch(editor.state.tr.insertText(replacement,match.from,match.to));
    editor.commands.focus();
  };
  const replaceAll=()=>{
    if(!query){y.getState().showToast("请输入搜索内容");return}
    if(!editor||editor.isDestroyed||!editor.isEditable){y.getState().showToast("当前文档不可编辑");return}
    const found=AiWriterEditorMatches(editor,query);
    if(!found.length){noMatches();return}
    const transaction=editor.state.tr;
    for(let index=found.length-1;index>=0;index--){
      transaction.insertText(replacement,found[index].from,found[index].to);
    }
    editor.view.dispatch(transaction);
    editor.commands.focus();
    y.getState().showToast("已替换 "+found.length+" 处");
  };
  const copyDocument=()=>{
    if(!editor||editor.isDestroyed)return;
    const content=editor.storage?.markdown?.getMarkdown?.()??editor.getText();
    if(navigator.clipboard?.writeText){
      navigator.clipboard.writeText(content)
        .then(()=>y.getState().showToast("内容已复制"))
        .catch(()=>y.getState().showToast("复制失败，请重试"));
      return;
    }
    const input=document.createElement("textarea");
    input.value=content;
    input.style.position="fixed";
    input.style.opacity="0";
    document.body.appendChild(input);
    input.select();
    const copied=document.execCommand("copy");
    input.remove();
    y.getState().showToast(copied?"内容已复制":"复制失败，请重试");
  };
  const formatDocument=()=>{
    if(!editor||editor.isDestroyed||!editor.isEditable)return;
    const actions=[];
    const doc=editor.state.doc;
    let blankParagraphs=0;
    doc.forEach((node,offset)=>{
      if(node.type.name==="paragraph"&&!node.textContent.trim()){
        blankParagraphs++;
        if(blankParagraphs>1)actions.push({from:offset,to:offset+node.nodeSize,kind:"delete"});
        return;
      }
      blankParagraphs=0;
      if(node.type.name==="paragraph"&&node.textContent.trim()&&!node.textContent.startsWith("　　")){
        actions.push({from:offset+1,to:offset+1,value:"　　",kind:"insert"});
      }
    });
    doc.descendants((node,offset)=>{
      if(!node.isText||!/[ \t]/.test(node.text))return;
      const value=node.text.replace(/^[ \t]+|[ \t]+$/g,"").replace(/[ \t]{2,}/g," ");
      if(value!==node.text)actions.push({from:offset,to:offset+node.nodeSize,value,kind:"text"});
    });
    actions.sort((first,second)=>second.from-first.from||(first.kind==="text"?-1:second.kind==="text"?1:0));
    const transaction=editor.state.tr;
    for(const action of actions){
      if(action.kind==="delete")transaction.delete(action.from,action.to);
      else transaction.insertText(action.value,action.from,action.to);
    }
    if(!transaction.docChanged){y.getState().showToast("当前文本无需排版");return}
    editor.view.dispatch(transaction);
    editor.commands.focus();
    y.getState().showToast("排版完成，可撤销恢复");
  };
  const button=(icon,title,onClick,disabled=!1)=>s.jsx("button",{
    type:"button",
    className:"editor-quick__button",
    title,
    "aria-label":title,
    disabled,
    onMouseDown:keepEditorFocus,
    onClick,
    children:s.jsx("img",{src:"/assets/editor-icons/"+icon+".svg",alt:"","aria-hidden":!0})
  },icon);
  const handleInputKey=callback=>event=>{
    if(event.key==="Escape"){closePanel();return}
    if(event.key==="Enter"){event.preventDefault();callback()}
  };
  const searchPanel=panel?s.jsxs("div",{
    className:"editor-quick__panel",
    role:"dialog",
    "aria-label":panel==="replace"?"替换当前文件":"搜索当前文件",
    children:[
      s.jsxs("div",{className:"editor-quick__row",children:[
        s.jsx("input",{
          ref:findInput,
          value:query,
          placeholder:"搜索当前文件",
          "aria-label":"搜索当前文件",
          onChange:event=>setQuery(event.target.value),
          onKeyDown:handleInputKey(()=>moveMatch(1))
        }),
        s.jsx("span",{className:"editor-quick__count",children:matches.length+" 项"}),
        s.jsx("button",{type:"button",className:"editor-quick__panel-btn","aria-label":"上一个匹配项",title:"上一个匹配项",onMouseDown:keepEditorFocus,onClick:()=>moveMatch(-1),children:"↑"}),
        s.jsx("button",{type:"button",className:"editor-quick__panel-btn","aria-label":"下一个匹配项",title:"下一个匹配项",onMouseDown:keepEditorFocus,onClick:()=>moveMatch(1),children:"↓"})
      ]}),
      panel==="replace"&&s.jsxs(s.Fragment,{children:[
        s.jsx("input",{value:replacement,placeholder:"替换为","aria-label":"替换为",onChange:event=>setReplacement(event.target.value),onKeyDown:handleInputKey(replaceOne)}),
        s.jsxs("div",{className:"editor-quick__replace-actions",children:[
          s.jsx("button",{type:"button",className:"editor-quick__panel-btn",onMouseDown:keepEditorFocus,onClick:replaceOne,disabled:!matches.length,children:"替换"}),
          s.jsx("button",{type:"button",className:"editor-quick__panel-btn",onMouseDown:keepEditorFocus,onClick:replaceAll,disabled:!matches.length,children:"全部替换"})
        ]})
      ]}),
      s.jsx("button",{type:"button",className:"editor-quick__close","aria-label":"关闭搜索面板",title:"关闭",onMouseDown:keepEditorFocus,onClick:closePanel,children:s.jsx(pe,{size:13,strokeWidth:2})})
    ]
  }):null;

  return s.jsxs("div",{className:"editor-quick",children:[
    button("search","搜索",()=>showFind("search"),!editor||editor.isDestroyed),
    button("replace","替换",()=>showFind("replace"),!editor||editor.isDestroyed),
    button("format","一键排版（去空格、压缩空行、首行缩进）",formatDocument,!editor||!editor.isEditable),
    button("copy","复制",copyDocument,!editor||editor.isDestroyed),
    button("undo","撤回",()=>editor?.chain().focus().undo().run(),!editor||editor.isDestroyed||!editor.can().undo()),
    button("redo","重做",()=>editor?.chain().focus().redo().run(),!editor||editor.isDestroyed||!editor.can().redo()),
    searchPanel
  ]});
}
function or({editor,children}){
  const bookId=y(state=>state.bookId);
  const group=y(state=>state.openGroup);
  const name=y(state=>state.openName);
  const saveState=y(state=>state.saveState);
  const openTabs=y(state=>state.workspaceTabs);const setOpenTabs=value=>workspace.setTabs(paneId,value);
  const tabKey=tab=>tab.bookId+"\u001f"+tab.group+"\u001f"+tab.name;
  const isCurrent=tab=>tab.bookId===bookId&&tab.group===group&&tab.name===name;
  u.useEffect(()=>{
    if(!bookId){if(openTabs.length)setOpenTabs([]);return}
    const currentBookTabs=openTabs.filter(tab=>tab.bookId===bookId);
    if(!group||!name){if(currentBookTabs.length!==openTabs.length)setOpenTabs(currentBookTabs);return}
    const currentTab={bookId,group,name};
    if(currentBookTabs.some(tab=>tabKey(tab)===tabKey(currentTab))){
      if(currentBookTabs.length!==openTabs.length)setOpenTabs(currentBookTabs);
      return;
    }
    if(currentBookTabs.length>=20)y.getState().showToast("标签最多保留 20 个，最早打开的文件标签已关闭");
    const nextTabs=[...currentBookTabs,currentTab];
    setOpenTabs(nextTabs.length>20?nextTabs.slice(-20):nextTabs);
  },[bookId,group,name,openTabs]);
  const switchTab=async tab=>{
    if(tab.bookId!==y.getState().bookId)return!1;
    if(tab.group===y.getState().openGroup&&tab.name===y.getState().openName){editor?.commands.focus();return!0}
    try{await y.getState().openFile(tab.group,tab.name)}
    catch(error){y.getState().showToast("打开标签失败："+(error instanceof Error?error.message:String(error)));return!1}
    const state=y.getState();
    const opened=state.bookId===tab.bookId&&state.openGroup===tab.group&&state.openName===tab.name;
    if(opened)editor?.commands.focus();
    return opened;
  };
  const closeTab=tab=>workspace.closeTab(paneId,tab);
  const handleTabKey=event=>{
    if(!["ArrowLeft","ArrowRight","Home","End"].includes(event.key))return;
    event.preventDefault();
    const tabs=Array.from(event.currentTarget.closest(".editor-tabs__list").querySelectorAll('[role="tab"]'));
    const index=tabs.indexOf(event.currentTarget);
    const nextIndex=event.key==="Home"?0:event.key==="End"?tabs.length-1:(index+(event.key==="ArrowRight"?1:-1)+tabs.length)%tabs.length;
    tabs[nextIndex]?.focus();
  };
  const preventFocus=event=>event.preventDefault();
  const visibleTabs=openTabs.filter(tab=>tab.bookId===bookId);
  return s.jsxs("div",{className:"editor-tabs",children:[
    s.jsxs("div",{className:"editor-tabs__list",role:"tablist","aria-label":"已打开文件",children:visibleTabs.map(tab=>{
      const active=isCurrent(tab);
      return s.jsxs("div",{className:"editor-tabs__item"+(active?" is-active":""),children:[
        s.jsx("button",{
          type:"button",
          role:"tab",
          "aria-selected":active,
          tabIndex:active?0:-1,
          title:tab.group+" / "+tab.name,
          className:"editor-tabs__select",
          onClick:()=>switchTab(tab),
          onKeyDown:handleTabKey,
          children:s.jsxs("span",{className:"editor-tabs__labelwrap",children:[
            active&&saveState==="dirty"&&s.jsx("i",{className:"editor-tabs__dirty","aria-label":"未保存"}),
            s.jsx("span",{className:"editor-tabs__label",children:tab.name})
          ]})
        }),
        s.jsx("button",{
          type:"button",
          className:"editor-tabs__close",
          "aria-label":"关闭 "+tab.name,
          title:"关闭标签",
          onMouseDown:preventFocus,
          onClick:()=>closeTab(tab),
          children:s.jsx(pe,{size:12,strokeWidth:2})
        })
      ]},tabKey(tab));
    })}),
    s.jsx("span",{className:"editor-tabs__count",title:"最多同时打开 20 个文件",children:visibleTabs.length+"/20"})
  ]});
}const nn=()=>({default:null,parseHTML:t=>{const e=t.style.textAlign||t.getAttribute("align");return e&&["left","center","right"].includes(e)?e:null},renderHTML:t=>["left","center","right"].includes(String(t.textAlign))?{style:`text-align: ${t.textAlign}`}:{}}),ar=Nn.extend({addAttributes(){return{...this.parent?.(),textAlign:nn()}}}),ir=Sn.extend({addAttributes(){return{...this.parent?.(),textAlign:nn()}}}),zt=new WeakSet,lr=Mn.extend({addStorage(){return{markdown:{serialize(t,e){const n=t.options.escapeExtraCharacters;t.options.escapeExtraCharacters=/[|<>]/g,t.inTable=!0;try{e.forEach((o,r,a)=>{if(t.write("| "),o.forEach((i,l,h)=>{h&&t.write(" | "),i.forEach((p,m,k)=>{k&&t.write("<br>"),p.isTextblock?t.renderInline(p):t.write(p.textContent.replace(/[\\|<>]/g,"\\$&"))})}),t.write(" |"),t.ensureNewLine(),!a){const i=[];o.forEach(l=>i.push(l.attrs.textAlign==="center"?":---:":l.attrs.textAlign==="right"?"---:":l.attrs.textAlign==="left"?":---":"---")),t.write(`| ${i.join(" | ")} |`),t.ensureNewLine()}}),t.closeBlock(e)}finally{t.inTable=!1,t.options.escapeExtraCharacters=n}},parse:{setup(t){zt.has(t)||(zt.add(t),t.inline.ruler.before("text","aiwriter-safe-line-break",(e,n)=>{if(e.src[e.pos]!=="<")return!1;const o=e.src.slice(e.pos).match(/^<br\s*\/?>/i);return o?(n||e.push("hardbreak","br",0),e.pos+=o[0].length,!0):!1}))}}}}}});var Ve,Rt;function cr(){if(Rt)return Ve;Rt=1;var t=!0,e=!1,n=!1;Ve=function(c,d){d&&(t=!d.enabled,e=!!d.label,n=!!d.labelAfter),c.core.ruler.after("inline","github-task-lists",function(_){for(var N=_.tokens,E=2;E<N.length;E++)a(N,E)&&(i(N[E],_.Token),o(N[E-2],"class","task-list-item"+(t?"":" enabled")),o(N[r(N,E-2)],"class","contains-task-list"))})};function o(c,d,_){var N=c.attrIndex(d),E=[d,_];N<0?c.attrPush(E):c.attrs[N]=E}function r(c,d){for(var _=c[d].level-1,N=d-1;N>=0;N--)if(c[N].level===_)return N;return-1}function a(c,d){return k(c[d])&&b(c[d-1])&&g(c[d-2])&&S(c[d])}function i(c,d){if(c.children.unshift(l(c,d)),c.children[1].content=c.children[1].content.slice(3),c.content=c.content.slice(3),e)if(n){c.children.pop();var _="task-item-"+Math.ceil(Math.random()*(1e4*1e3)-1e3);c.children[0].content=c.children[0].content.slice(0,-1)+' id="'+_+'">',c.children.push(m(c.content,_,d))}else c.children.unshift(h(d)),c.children.push(p(d))}function l(c,d){var _=new d("html_inline","",0),N=t?' disabled="" ':"";return c.content.indexOf("[ ] ")===0?_.content='<input class="task-list-item-checkbox"'+N+'type="checkbox">':(c.content.indexOf("[x] ")===0||c.content.indexOf("[X] ")===0)&&(_.content='<input class="task-list-item-checkbox" checked=""'+N+'type="checkbox">'),_}function h(c){var d=new c("html_inline","",0);return d.content="<label>",d}function p(c){var d=new c("html_inline","",0);return d.content="</label>",d}function m(c,d,_){var N=new _("html_inline","",0);return N.content='<label class="task-list-item-label" for="'+d+'">'+c+"</label>",N.attrs=[{for:d}],N}function k(c){return c.type==="inline"}function b(c){return c.type==="paragraph_open"}function g(c){return c.type==="list_item_open"}function S(c){return c.content.indexOf("[ ] ")===0||c.content.indexOf("[x] ")===0||c.content.indexOf("[X] ")===0}return Ve}var ur=cr();const dr=jn(ur);var fr=Object.defineProperty,mr=(t,e,n)=>e in t?fr(t,e,{enumerable:!0,configurable:!0,writable:!0,value:n}):t[e]=n,Le=(t,e,n)=>(mr(t,typeof e!="symbol"?e+"":e,n),n);const pr=De.create({name:"markdownTightLists",addOptions:()=>({tight:!0,tightClass:"tight",listTypes:["bulletList","orderedList"]}),addGlobalAttributes(){return[{types:this.options.listTypes,attributes:{tight:{default:this.options.tight,parseHTML:t=>t.getAttribute("data-tight")==="true"||!t.querySelector("p"),renderHTML:t=>({class:t.tight?this.options.tightClass:null,"data-tight":t.tight?"true":null})}}}]},addCommands(){var t=this;return{toggleTight:function(){let e=arguments.length>0&&arguments[0]!==void 0?arguments[0]:null;return n=>{let{editor:o,commands:r}=n;function a(i){if(!o.isActive(i))return!1;const l=o.getAttributes(i);return r.updateAttributes(i,{tight:e??!(l!=null&&l.tight)})}return t.options.listTypes.some(i=>a(i))}}}}}),It=qt();function sn(t,e){return It.inline.State.prototype.scanDelims.call({src:t,posMax:t.length}),new It.inline.State(t,null,null,[]).scanDelims(e,!0)}function rn(t,e,n,o){let r=t.substring(0,n)+t.substring(n+e.length);return r=r.substring(0,n+o)+e+r.substring(n+o),r}function hr(t,e,n,o){let r=n,a=t;for(;r<o&&!sn(a,r).can_open;)a=rn(a,e,r,1),r++;return{text:a,from:r,to:o}}function br(t,e,n,o){let r=o,a=t;for(;r>n&&!sn(a,r).can_close;)a=rn(a,e,r,-1),r--;return{text:a,from:n,to:r}}function gr(t,e,n,o){let r={text:t,from:n,to:o};return r=hr(r.text,e,r.from,r.to),r=br(r.text,e,r.from,r.to),r.to-r.from<e.length+1&&(r.text=r.text.substring(0,r.from)+r.text.substring(r.to+e.length)),r.text}class xr extends En{constructor(e,n,o){super(e,n,o??{}),Le(this,"inTable",!1),this.inlines=[]}render(e,n,o){super.render(e,n,o);const r=this.inlines[this.inlines.length-1];if(r!=null&&r.start&&r!==null&&r!==void 0&&r.end){const{delimiter:a,start:i,end:l}=this.normalizeInline(r);this.out=gr(this.out,a,i,l),this.inlines.pop()}}markString(e,n,o,r){const a=this.marks[e.type.name];if(a.expelEnclosingWhitespace)if(n)this.inlines.push({start:this.out.length,delimiter:a.open});else{const i=this.inlines.pop();this.inlines.push({...i,end:this.out.length})}return super.markString(e,n,o,r)}normalizeInline(e){let{start:n,end:o}=e;for(;this.out.charAt(n).match(/\s/);)n++;return{...e,start:n}}}const on=be.create({name:"markdownHTMLMark",addStorage(){return{markdown:{serialize:{open(t,e){var n,o;return this.editor.storage.markdown.options.html?(n=(o=Lt(e))===null||o===void 0?void 0:o[0])!==null&&n!==void 0?n:"":(console.warn(`Tiptap Markdown: "${e.type.name}" mark is only available in html mode`),"")},close(t,e){var n,o;return this.editor.storage.markdown.options.html&&(n=(o=Lt(e))===null||o===void 0?void 0:o[1])!==null&&n!==void 0?n:""}},parse:{}}}}});function Lt(t){const e=t.type.schema,n=e.text(" ",[t]),r=Vt(Je.from(n),e).match(/^(<.*?>) (<\/.*?>)$/);return r?[r[1],r[2]]:null}function ct(t){const e=`<body>${t}</body>`;return new window.DOMParser().parseFromString(e,"text/html").body}function kr(t){return t?.replace(/</g,"&lt;").replace(/>/g,"&gt;")}function _r(t){const e=t.parentElement,n=e.cloneNode();for(;e.firstChild&&e.firstChild!==t;)n.appendChild(e.firstChild);n.childNodes.length>0&&e.parentElement.insertBefore(n,e),e.parentElement.insertBefore(t,e),e.childNodes.length===0&&e.remove()}function vr(t){const e=t.parentNode;for(;t.firstChild;)e.insertBefore(t.firstChild,t);e.removeChild(t)}const Oe=X.create({name:"markdownHTMLNode",addStorage(){return{markdown:{serialize(t,e,n){this.editor.storage.markdown.options.html?t.write(wr(e,n)):(console.warn(`Tiptap Markdown: "${e.type.name}" node is only available in html mode`),t.write(`[${e.type.name}]`)),e.isBlock&&t.closeBlock(e)},parse:{}}}}});function wr(t,e){const n=t.type.schema,o=Vt(Je.from(t),n);return t.isBlock&&(e instanceof Je||e.type.name===n.topNodeType.name)?yr(o):o}function yr(t){const n=ct(t).firstElementChild;return n.innerHTML=n.innerHTML.trim()?`
${n.innerHTML}
`:`
`,n.outerHTML}const jr=X.create({name:"blockquote"}),Sr=jr.extend({addStorage(){return{markdown:{serialize:re.nodes.blockquote,parse:{}}}}}),Nr=X.create({name:"bulletList"}),an=Nr.extend({addStorage(){return{markdown:{serialize(t,e){return t.renderList(e,"  ",()=>(this.editor.storage.markdown.options.bulletListMarker||"-")+" ")},parse:{}}}}}),Mr=X.create({name:"codeBlock"}),Cr=Mr.extend({addStorage(){return{markdown:{serialize(t,e){t.write("```"+(e.attrs.language||"")+`
`),t.text(e.textContent,!1),t.ensureNewLine(),t.write("```"),t.closeBlock(e)},parse:{setup(t){var e;t.set({langPrefix:(e=this.options.languageClassPrefix)!==null&&e!==void 0?e:"language-"})},updateDOM(t){t.innerHTML=t.innerHTML.replace(/\n<\/code><\/pre>/g,"</code></pre>")}}}}}}),Er=X.create({name:"hardBreak"}),ln=Er.extend({addStorage(){return{markdown:{serialize(t,e,n,o){for(let r=o+1;r<n.childCount;r++)if(n.child(r).type!=e.type){t.write(t.inTable?Oe.storage.markdown.serialize.call(this,t,e,n):`\\
`);return}},parse:{}}}}}),Tr=X.create({name:"heading"}),zr=Tr.extend({addStorage(){return{markdown:{serialize:re.nodes.heading,parse:{}}}}}),Rr=X.create({name:"horizontalRule"}),Ir=Rr.extend({addStorage(){return{markdown:{serialize:re.nodes.horizontal_rule,parse:{}}}}}),Lr=X.create({name:"image"}),$r=Lr.extend({addStorage(){return{markdown:{serialize:re.nodes.image,parse:{}}}}}),Ar=X.create({name:"listItem"}),Dr=Ar.extend({addStorage(){return{markdown:{serialize:re.nodes.list_item,parse:{}}}}}),Pr=X.create({name:"orderedList"});function Or(t,e,n){let o=0;for(;n-o>0&&e.child(n-o-1).type.name===t.type.name;o++);return o}const Fr=Pr.extend({addStorage(){return{markdown:{serialize(t,e,n,o){const r=e.attrs.start||1,a=String(r+e.childCount-1).length,i=t.repeat(" ",a+2),h=Or(e,n,o)%2?") ":". ";t.renderList(e,i,p=>{const m=String(r+p);return t.repeat(" ",a-m.length)+m+h})},parse:{}}}}}),Hr=X.create({name:"paragraph"}),Br=Hr.extend({addStorage(){return{markdown:{serialize:re.nodes.paragraph,parse:{}}}}});function Xe(t){var e,n;return(e=t==null||(n=t.content)===null||n===void 0?void 0:n.content)!==null&&e!==void 0?e:[]}const Wr=X.create({name:"table"}),Gr=Wr.extend({addStorage(){return{markdown:{serialize(t,e,n){if(!Ur(e)){Oe.storage.markdown.serialize.call(this,t,e,n);return}t.inTable=!0,e.forEach((o,r,a)=>{if(t.write("| "),o.forEach((i,l,h)=>{h&&t.write(" | ");const p=i.firstChild;p.textContent.trim()&&t.renderInline(p)}),t.write(" |"),t.ensureNewLine(),!a){const i=Array.from({length:o.childCount}).map(()=>"---").join(" | ");t.write(`| ${i} |`),t.ensureNewLine()}}),t.closeBlock(e),t.inTable=!1},parse:{}}}}});function $t(t){return t.attrs.colspan>1||t.attrs.rowspan>1}function Ur(t){const e=Xe(t),n=e[0],o=e.slice(1);return!(Xe(n).some(r=>r.type.name!=="tableHeader"||$t(r)||r.childCount>1)||o.some(r=>Xe(r).some(a=>a.type.name==="tableHeader"||$t(a)||a.childCount>1)))}const Kr=X.create({name:"taskItem"}),qr=Kr.extend({addStorage(){return{markdown:{serialize(t,e){const n=e.attrs.checked?"[x]":"[ ]";t.write(`${n} `),t.renderContent(e)},parse:{updateDOM(t){[...t.querySelectorAll(".task-list-item")].forEach(e=>{const n=e.querySelector("input");e.setAttribute("data-type","taskItem"),n&&(e.setAttribute("data-checked",n.checked),n.remove())})}}}}}}),Vr=X.create({name:"taskList"}),Xr=Vr.extend({addStorage(){return{markdown:{serialize:an.storage.markdown.serialize,parse:{setup(t){t.use(dr)},updateDOM(t){[...t.querySelectorAll(".contains-task-list")].forEach(e=>{e.setAttribute("data-type","taskList")})}}}}}}),Yr=X.create({name:"text"}),Jr=Yr.extend({addStorage(){return{markdown:{serialize(t,e){t.text(kr(e.text))},parse:{}}}}}),Qr=be.create({name:"bold"}),Zr=Qr.extend({addStorage(){return{markdown:{serialize:re.marks.strong,parse:{}}}}}),eo=be.create({name:"code"}),to=eo.extend({addStorage(){return{markdown:{serialize:re.marks.code,parse:{}}}}}),no=be.create({name:"italic"}),so=no.extend({addStorage(){return{markdown:{serialize:re.marks.em,parse:{}}}}}),ro=be.create({name:"link"}),oo=ro.extend({addStorage(){return{markdown:{serialize:re.marks.link,parse:{}}}}}),ao=be.create({name:"strike"}),io=ao.extend({addStorage(){return{markdown:{serialize:{open:"~~",close:"~~",expelEnclosingWhitespace:!0},parse:{}}}}}),lo=[Sr,an,Cr,ln,zr,Ir,Oe,$r,Dr,Fr,Br,Gr,qr,Xr,Jr,Zr,to,on,so,oo,io];function $e(t){var e,n;const o=(e=t.storage)===null||e===void 0?void 0:e.markdown,r=(n=lo.find(a=>a.name===t.name))===null||n===void 0?void 0:n.storage.markdown;return o||r?{...r,...o}:null}class co{constructor(e){Le(this,"editor",null),this.editor=e}serialize(e){const n=new xr(this.nodes,this.marks,{hardBreakNodeName:ln.name});return n.renderContent(e),n.out}get nodes(){var e;return{...Object.fromEntries(Object.keys(this.editor.schema.nodes).map(n=>[n,this.serializeNode(Oe)])),...Object.fromEntries((e=this.editor.extensionManager.extensions.filter(n=>n.type==="node"&&this.serializeNode(n)).map(n=>[n.name,this.serializeNode(n)]))!==null&&e!==void 0?e:[])}}get marks(){var e;return{...Object.fromEntries(Object.keys(this.editor.schema.marks).map(n=>[n,this.serializeMark(on)])),...Object.fromEntries((e=this.editor.extensionManager.extensions.filter(n=>n.type==="mark"&&this.serializeMark(n)).map(n=>[n.name,this.serializeMark(n)]))!==null&&e!==void 0?e:[])}}serializeNode(e){var n;return(n=$e(e))===null||n===void 0||(n=n.serialize)===null||n===void 0?void 0:n.bind({editor:this.editor,options:e.options})}serializeMark(e){var n;const o=(n=$e(e))===null||n===void 0?void 0:n.serialize;return o?{...o,open:typeof o.open=="function"?o.open.bind({editor:this.editor,options:e.options}):o.open,close:typeof o.close=="function"?o.close.bind({editor:this.editor,options:e.options}):o.close}:null}}class uo{constructor(e,n){Le(this,"editor",null),Le(this,"md",null);let{html:o,linkify:r,breaks:a}=n;this.editor=e,this.md=this.withPatchedRenderer(qt({html:o,linkify:r,breaks:a}))}parse(e){let{inline:n}=arguments.length>1&&arguments[1]!==void 0?arguments[1]:{};if(typeof e=="string"){this.editor.extensionManager.extensions.forEach(a=>{var i;return(i=$e(a))===null||i===void 0||(i=i.parse)===null||i===void 0||(i=i.setup)===null||i===void 0?void 0:i.call({editor:this.editor,options:a.options},this.md)});const o=this.md.render(e),r=ct(o);return this.editor.extensionManager.extensions.forEach(a=>{var i;return(i=$e(a))===null||i===void 0||(i=i.parse)===null||i===void 0||(i=i.updateDOM)===null||i===void 0?void 0:i.call({editor:this.editor,options:a.options},r)}),this.normalizeDOM(r,{inline:n,content:e}),r.innerHTML}return e}normalizeDOM(e,n){let{inline:o,content:r}=n;return this.normalizeBlocks(e),e.querySelectorAll("*").forEach(a=>{var i;((i=a.nextSibling)===null||i===void 0?void 0:i.nodeType)===Node.TEXT_NODE&&!a.closest("pre")&&(a.nextSibling.textContent=a.nextSibling.textContent.replace(/^\n/,""))}),o&&this.normalizeInline(e,r),e}normalizeBlocks(e){const o=Object.values(this.editor.schema.nodes).filter(r=>r.isBlock).map(r=>{var a;return(a=r.spec.parseDOM)===null||a===void 0?void 0:a.map(i=>i.tag)}).flat().filter(Boolean).join(",");o&&[...e.querySelectorAll(o)].forEach(r=>{r.parentElement.matches("p")&&_r(r)})}normalizeInline(e,n){var o;if((o=e.firstElementChild)!==null&&o!==void 0&&o.matches("p")){var r,a,i,l;const h=e.firstElementChild,{nextElementSibling:p}=h,m=(r=(a=n.match(/^\s+/))===null||a===void 0?void 0:a[0])!==null&&r!==void 0?r:"",k=p?"":(i=(l=n.match(/\s+$/))===null||l===void 0?void 0:l[0])!==null&&i!==void 0?i:"";if(n.match(/^\n\n/)){h.innerHTML=`${h.innerHTML}${k}`;return}vr(h),e.innerHTML=`${m}${e.innerHTML}${k}`}}withPatchedRenderer(e){const n=o=>function(){const r=o(...arguments);return r===`
`?r:r[r.length-1]===`
`?r.slice(0,-1):r};return e.renderer.rules.hardbreak=n(e.renderer.rules.hardbreak),e.renderer.rules.softbreak=n(e.renderer.rules.softbreak),e.renderer.rules.fence=n(e.renderer.rules.fence),e.renderer.rules.code_block=n(e.renderer.rules.code_block),e.renderer.renderToken=n(e.renderer.renderToken.bind(e.renderer)),e}}const fo=De.create({name:"markdownClipboard",addOptions(){return{transformPastedText:!1,transformCopiedText:!1}},addProseMirrorPlugins(){return[new rt({key:new ot("markdownClipboard"),props:{clipboardTextParser:(t,e,n)=>{if(n||!this.options.transformPastedText)return null;const o=this.editor.storage.markdown.parser.parse(t,{inline:!0});return Kt.fromSchema(this.editor.schema).parseSlice(ct(o),{preserveWhitespace:!0,context:e})},clipboardTextSerializer:t=>this.options.transformCopiedText?this.editor.storage.markdown.serializer.serialize(t.content):null}})]}}),mo=De.create({name:"markdown",priority:50,addOptions(){return{html:!0,tightLists:!0,tightListClass:"tight",bulletListMarker:"-",linkify:!1,breaks:!1,transformPastedText:!1,transformCopiedText:!1}},addCommands(){const t=Cn.Commands.config.addCommands();return{setContent:(e,n,o)=>r=>t.setContent(r.editor.storage.markdown.parser.parse(e),n,o)(r),insertContentAt:(e,n,o)=>r=>t.insertContentAt(e,r.editor.storage.markdown.parser.parse(n,{inline:!0}),o)(r)}},onBeforeCreate(){this.editor.storage.markdown={options:{...this.options},parser:new uo(this.editor,this.options),serializer:new co(this.editor),getMarkdown:()=>this.editor.storage.markdown.serializer.serialize(this.editor.state.doc)},this.editor.options.initialContent=this.editor.options.content,this.editor.options.content=this.editor.storage.markdown.parser.parse(this.editor.options.content)},onCreate(){this.editor.options.content=this.editor.options.initialContent,delete this.editor.options.initialContent},addStorage(){return{}},addExtensions(){return[pr.configure({tight:this.options.tightLists,tightClass:this.options.tightListClass}),fo.configure({transformPastedText:this.options.transformPastedText,transformCopiedText:this.options.transformCopiedText})]}});let Te=null;function po(t){return Te=t,()=>{Te===t&&(Te=null)}}function At(t){Te?.(t)}function ho(t){const e=[{id:"continue",label:"续写",hint:"在光标处接着往下写",kind:"inline",mode:"continue"},{id:"polishPara",label:"润色本段",hint:"润色光标所在段落",kind:"inline",mode:"polish"},{id:"expandPara",label:"扩写本段",hint:"扩写光标所在段落",kind:"inline",mode:"expand"}];return t==="细纲"?e.push({id:"body",label:"写这章正文",hint:"基于细纲展开正文",kind:"doc",skill:"展开正文写作",prompt:n=>`基于这份细纲《${n}》写本章正文`}):t==="正文"?e.push({id:"extract",label:"提取回库",hint:"自写章节 → 回填资料库四件套",kind:"doc",skill:"设定提取",prompt:n=>`从《${n}》这一章正文里，把新的人物 / 世界观 / 剧情 / 章节梗概提取回填到资料库`}):(e.push({id:"outline",label:"生成细纲",hint:"由内容生成本章细纲",kind:"doc",skill:"小说细纲生成",prompt:n=>`基于《${n}》的内容生成本章细纲`}),e.push({id:"body",label:"生成正文",hint:"由内容直接展开正文",kind:"doc",skill:"展开正文写作",prompt:n=>`基于《${n}》的内容直接展开本章正文`})),e}const bo=u.forwardRef(function({items:e,command:n},o){const[r,a]=u.useState(0);return u.useEffect(()=>a(0),[e]),u.useImperativeHandle(o,()=>({onKeyDown:({event:i})=>e.length?i.key==="ArrowDown"?(a(l=>(l+1)%e.length),!0):i.key==="ArrowUp"?(a(l=>(l-1+e.length)%e.length),!0):i.key==="Enter"?(e[r]&&n(e[r]),!0):!1:!1})),e.length?s.jsx("div",{className:"slashmenu",children:e.map((i,l)=>s.jsxs("button",{type:"button",className:`slashmenu__item${l===r?" is-active":""}`,onMouseEnter:()=>a(l),onMouseDown:h=>h.preventDefault(),onClick:()=>n(i),children:[s.jsx("span",{className:"slashmenu__label",children:i.label}),s.jsx("span",{className:"slashmenu__hint",children:i.hint})]},i.id))}):null});function go(t,e){const n=y.getState();if(e.kind==="doc"){const m=n.openName;if(!m||!e.skill||!e.prompt)return;const k=e.prompt(m);(async()=>(await n.saveCurrentFile(),n.setMobileReturnToLib(!1),n.setCenterView("chat"),await n.runChat({text:k,skills:[e.skill],files:[m],clearComposer:!1})))();return}if(e.mode==="continue"){const m=t.state.selection.to,k=t.state.doc.content.size,b=t.state.doc.textBetween(0,m,`

`,`
`),g=t.state.doc.textBetween(m,k,`

`,`
`);At({mode:"continue",bookId:n.bookId,fileGroup:n.openGroup,fileName:n.openName,range:{from:m,to:m},selection:"",docContext:"",beforeContext:b.slice(-4e3),afterContext:g.slice(0,400),instruction:"",label:"续写"});return}const o=t.state.selection.$from,r=o.start(),a=o.end(),i=t.state.doc.textBetween(r,a,`

`,`
`);if(!i.trim())return;const l=t.state.doc.content.size,h=t.state.doc.textBetween(0,r,`

`,`
`),p=t.state.doc.textBetween(a,l,`

`,`
`);At({mode:e.mode,bookId:n.bookId,fileGroup:n.openGroup,fileName:n.openName,range:{from:r,to:a},selection:i,docContext:"",beforeContext:h.slice(-800),afterContext:p.slice(0,800),instruction:"",label:e.label})}const xo=De.create({name:"slashCommands",addProseMirrorPlugins(){return[Tn({editor:this.editor,char:"/",allowSpaces:!1,startOfLine:!1,items:({query:t})=>{const e=y.getState().openGroup,n=ho(e),o=t.trim().toLowerCase();return o?n.filter(r=>r.label.toLowerCase().includes(o)||r.id.includes(o)):n},command:({editor:t,range:e,props:n})=>{t.chain().focus().deleteRange(e).run(),go(t,n)},render:()=>{let t=null,e=null;const n=o=>{if(!e||!o)return;const r=o();if(!r)return;const a=window.innerWidth||1280,l=(window.innerHeight||800)-r.bottom-12,h=r.top-12,p=l<220&&h>l,m=e.querySelector(".slashmenu");m&&(m.style.maxHeight=`${Math.max(140,Math.min(288,p?h:l))}px`);const k=e.offsetWidth||236,b=e.offsetHeight||260;e.style.left=`${Math.max(8,Math.min(r.left,a-k-8))}px`,e.style.top=`${p?Math.max(8,r.top-6-b):r.bottom+6}px`};return{onStart:o=>{t=new zn(bo,{props:o,editor:o.editor}),e=document.createElement("div"),e.className="slashmenu-portal",e.appendChild(t.element),document.body.appendChild(e),n(o.clientRect)},onUpdate:o=>{t?.updateProps(o),n(o.clientRect)},onKeyDown:o=>o.event.key==="Escape"?(e?.remove(),!0):t?.ref?.onKeyDown(o)??!1,onExit:()=>{e?.remove(),e=null,t?.destroy(),t=null}}}})]}}),ut="aiwriter:sentence-split",Ze={"“":"”","‘":"’","「":"」","『":"』",'"':'"',"【":"】","（":"）","(":")","《":"》","〈":"〉","[":"]","{":"}"},ko=new Set(Object.values(Ze)),Dt=new Set(["。","！","？","!","?"]);function _o(t,e){const n=e+1;let o="";const r=[];let a=t.type.name==="paragraph";return t.forEach((i,l)=>{if(i.isText)o+=i.text??"",i.marks.some(h=>h.type.name==="link"||h.type.name==="code")&&r.push({from:n+l,to:n+l+i.nodeSize});else if(i.isInline&&i.isAtom){const h=i.type.name==="hardBreak"||i.type.name==="hard_break";o+=(h?`
`:"￼").repeat(i.nodeSize),r.push({from:n+l,to:n+l+i.nodeSize})}else a=!1}),/^\s*\d+[.．]\s*$/.test(o)&&(a=!1),{node:t,from:n,to:n+t.content.size,text:o,inlineProtected:r,supported:a,malformed:!1}}function vo(t){const e=[];for(const n of t.sort((o,r)=>o.from-r.from||o.to-r.to)){const o=e[e.length-1];o&&n.from<o.to?o.to=Math.max(o.to,n.to):e.push({...n})}return e}function Ae(t,e){let n=0,o=e.length;for(;n<o;){const r=n+o>>>1,a=e[r];if(t<a.from)o=r;else if(t>=a.to)n=r+1;else return!0}return!1}function Pt(t,e){let n=0;for(let o=e-1;o>=0&&t[o]==="\\";o--)n++;return n%2===1}function Ot(t,e){const n={ranges:[],malformed:new Set,repairs:0,asciiRepairs:0,asciiProtectedLength:0},o=[],r=()=>{for(const a of o)n.malformed.add(a.paragraph),n.repairs++,a.open==='"'&&n.asciiRepairs++;o.length=0};for(const a of t){let i=0;for(let h=0;e&&h<a.text.length;h++)a.text[h]==='"'&&!Pt(a.text,h)&&!Ae(a.from+h,a.inlineProtected)&&i++;let l=!1;for(let h=0;h<a.text.length;h++){const p=a.from+h;if(Ae(p,a.inlineProtected))continue;const m=a.text[h];if(m==='"'&&Pt(a.text,h)||(m==="’"||m==="‘")&&/[A-Za-z0-9]/.test(a.text[h-1]??"")&&/[A-Za-z]/.test(a.text[h+1]??""))continue;const k=o[o.length-1],b=m==='"'&&(e&&i%2===0?l:k?.close==='"');m==='"'&&(l=!l),ko.has(m)&&(m!=='"'||b)?k?.close===m?(o.pop(),n.ranges.push({from:k.from,to:p+1}),m==='"'&&(n.asciiProtectedLength+=p+1-k.from)):(n.malformed.add(a),n.repairs++,m==='"'&&n.asciiRepairs++,r()):Ze[m]&&o.push({open:m,close:Ze[m],from:p,paragraph:a})}}return r(),n}function wo(t){const e=[];let n=[];const o=()=>{if(!n.length)return;let r=Ot(n,!1);if(r.asciiRepairs>0){const a=Ot(n,!0),i=a.repairs<r.repairs,l=a.repairs===r.repairs,h=a.malformed.size<r.malformed.size,p=a.malformed.size===r.malformed.size&&a.asciiProtectedLength<r.asciiProtectedLength;(i||l&&(h||p))&&(r=a)}for(const a of r.malformed)a.malformed=!0;for(const a of r.ranges)e.push(a);n=[]};for(const r of t)if(!r.supported)o();else{n.push(r);for(const a of r.inlineProtected)e.push(a)}return o(),vo(e)}function yo(t,e){return t.from<e.to&&t.to>e.from}function jo(t){const e=t.selection.empty?"document":"selection",n=e==="selection"?{from:t.selection.from,to:t.selection.to}:{from:0,to:t.doc.content.size},o={sourceDoc:t.doc,sourceSelection:t.selection.getBookmark(),scope:e,range:n,splitPositions:[],changedParagraphs:0,addedParagraphs:0,skippedParagraphs:0,examples:[]},r=[];t.doc.forEach((i,l)=>r.push(_o(i,l)));const a=wo(r);for(const i of r){if(!yo(i,n))continue;if(!i.supported||i.malformed){i.node.type.name==="paragraph"&&i.text.trim()&&o.skippedParagraphs++;continue}const l=[];for(let h=0;h<i.text.length;h++){if(!Dt.has(i.text[h])||Ae(i.from+h,a))continue;const p=h;for(;h+1<i.text.length&&Dt.has(i.text[h+1])&&!Ae(i.from+h+1,a);)h++;const m=h+1;if(i.from+p<n.from||i.from+m>n.to)continue;const k=i.text.slice(m);!k.trim()||/^[^\S\n]*\n/.test(k)||l.push(m)}for(const h of a){if(h.to<=i.from||h.to>=i.to)continue;const p=h.to-i.from;let m=p;for(;m<i.text.length&&i.text[m]!==`
`&&/\s/.test(i.text[m]);)m++;m>=i.text.length||a.some(k=>k.from===i.from+m)&&(i.from+p<n.from||i.from+p>n.to||l.includes(p)||l.push(p))}if(l.sort((h,p)=>h-p),!!l.length){for(const h of l)o.splitPositions.push(i.from+h);if(o.changedParagraphs++,o.examples.length<3){const h=[0,...l,i.text.length];o.examples.push({before:i.text,after:h.slice(1).map((p,m)=>i.text.slice(h[m],p))})}}}return o.addedParagraphs=o.splitPositions.length,o}function So(t,e){if(t.doc!==e.sourceDoc||!e.splitPositions.length)return null;const n=[...e.splitPositions].sort((r,a)=>a-r);if(new Set(n).size!==n.length)return null;const o=Xt(t.tr);try{for(const r of n){if(!Number.isInteger(r)||r<=e.range.from||r>e.range.to)return null;const a=t.doc.resolve(r);if(a.depth!==1||a.parent.type.name!=="paragraph"||a.parentOffset===0||a.parentOffset===a.parent.content.size||!Rn(o.doc,r,1))return null;o.split(r,1)}return o.setSelection(e.sourceSelection.map(o.mapping).resolve(o.doc)),o.setMeta(ut,{scope:e.scope,changedParagraphs:e.changedParagraphs,addedParagraphs:n.length}),o}catch{return null}}const cn="aiwriter-chapter-materials:",No="<!-- aiwriter-chapter-materials:v1 -->",Ft="<!-- aiwriter-chapter-materials:entry ",Mo="<!-- aiwriter-chapter-materials:end -->",Fe="chapterMaterialMarker",he="aiwriter-materials-load",et="<!-- aiwriter-story-bible:2 -->",Co="&lt;!-- aiwriter-story-bible:2 --&gt;";function un(t){try{const e=JSON.parse(t);return typeof e.sourceName=="string"&&e.sourceName.length>0&&/^[a-f\d]{64}$/i.test(e.sourceHash)&&/^[a-f\d]{64}$/i.test(e.contentHash)&&(e.extractionHash===void 0||/^[a-f\d]{64}$/i.test(e.extractionHash))?e:null}catch{return null}}function Eo(t){return t.replace(/&lt;!-- aiwriter-chapter-materials:([^]*?) --&gt;/g,(e,n)=>n==="v1"||n==="end"||n.startsWith("entry ")&&un(n.slice(6))?`<!-- aiwriter-chapter-materials:${n} -->`:e)}function To(t){const e=[...t.matchAll(/<!-- aiwriter-chapter-materials:(?:v1|end|entry [^]*?) -->/g)].map(o=>({raw:o[0],start:o.index,end:o.index+o[0].length}));if(e.length!==t.split(cn).length-1||e[0]?.raw!==No)return null;let n=!1;for(const[o,r]of e.entries())if(o!==0)if(!n&&r.raw.startsWith(Ft)&&un(r.raw.slice(Ft.length,-4)))n=!0;else if(n&&r.raw===Mo)n=!1;else return null;return n?null:e}function Ht(t){const e=[];return t.descendants(n=>{n.type.name===Fe&&e.push(String(n.attrs.raw))}),e}const zo=X.create({name:Fe,group:"block",atom:!0,selectable:!1,draggable:!1,addOptions:()=>({onProtectedEdit:()=>{}}),addAttributes:()=>({raw:{default:"",rendered:!1}}),parseHTML:()=>[],renderHTML:()=>["div",{"data-aiwriter-materials-marker":"","aria-hidden":"true",style:"display:none"}],addStorage:()=>({readOnly:!1,markdown:{serialize(t,e){t.ensureNewLine(),t.write(String(e.attrs.raw)),t.closeBlock(e)}}}),addProseMirrorPlugins(){return[new rt({key:new ot("aiwriter-chapter-materials-boundaries"),filterTransaction:(t,e)=>{if(!t.docChanged||t.getMeta(he))return!0;if(this.storage.readOnly)return this.options.onProtectedEdit(),!1;const n=Ht(e.doc),o=Ht(t.doc),r=n.length===o.length&&n.every((a,i)=>a===o[i]);return r||this.options.onProtectedEdit(),r}})]}});function Ro(t,e,n){return t==="设定"&&e==="章节资料.md"&&n.includes(cn)}function dn(t){let e=0;for(const n of t.split(`
`)){const o=n.trim().replace(/^\uFEFF/,"");if(o===""){e+=n.length+1;continue}if(o!==et&&o!==Co)return null;const r=e+n.indexOf(o);return{raw:et,start:r,end:r+o.length}}return null}function Io(t,e,n){return t==="设定"&&e==="故事状态.md"&&dn(n)!==null}function Lo(t,e){const n=dn(e);if(!n)return!1;t.storage.chapterMaterialMarker.readOnly=!1;const o=[{type:Fe,attrs:{raw:et}},...tt(t,e.slice(n.end))];return t.chain().setMeta(he,!0).setMeta("addToHistory",!1).setContent({type:"doc",content:o},!1).run(),t.setEditable(!0,!1),!0}function tt(t,e){if(!e.trim())return[];const n=document.createElement("div");return n.innerHTML=t.storage.markdown.parser.parse(e),Kt.fromSchema(t.schema).parse(n).toJSON().content??[]}function $o(t,e){const n=Eo(e),o=To(n);if(!o)return t.storage.chapterMaterialMarker.readOnly=!0,t.chain().setMeta(he,!0).setMeta("addToHistory",!1).setContent(e,!1).run(),t.setEditable(!1,!1),!1;const r=[];t.storage.chapterMaterialMarker.readOnly=!1;let a=0;for(const i of o)r.push(...tt(t,n.slice(a,i.start))),r.push({type:Fe,attrs:{raw:i.raw}}),a=i.end;return r.push(...tt(t,n.slice(a))),t.chain().setMeta(he,!0).setMeta("addToHistory",!1).setContent({type:"doc",content:r},!1).run(),t.setEditable(!0,!1),!0}function Ao(t,e){t.storage.chapterMaterialMarker.readOnly=!1,t.chain().setMeta(he,!0).setMeta("addToHistory",!1).setContent(e,!1).run(),t.setEditable(!0,!1)}const ze=new WeakMap;function dt(t,e){return!!(t&&!t.isDestroyed&&se(ze.get(t)??null,{bookId:e.bookId,group:e.openGroup,name:e.openName,reloadTick:e.fileReloadTick}))}function Do(){const t=y(j=>j.bookId),e=y(j=>j.openName),n=y(j=>j.openGroup),o=y(j=>j.fileContent),r=y(j=>j.openBaseline),a=y(j=>j.fileReloadTick),i=y(j=>j.setFileContent),l=y(j=>j.saveCurrentFile),h=y(j=>j.saveEditorDocument),p=u.useRef(void 0),m=u.useRef(null),k=u.useRef(null),b=u.useRef(null),g=u.useRef(!1),S=u.useRef(0),c=u.useRef(null),d=JSON.stringify([t,n,e,a]),_=()=>{const j=y.getState();return{document:{bookId:j.bookId,group:j.openGroup,name:j.openName,reloadTick:j.fileReloadTick},baselineMarkdown:j.openBaseline,markdown:j.fileContent}},N=(j,M)=>{const L=_();if(j.isDestroyed||!se(M,m.current)||!se(M,L.document))return!1;const I=j.storage.markdown.getMarkdown(),x=_t(b.current,L,I,j.state.doc.textContent);return b.current=x,i(I,x),!0},E=async()=>{if(!q()||!g.current)return!0;p.current&&(clearTimeout(p.current),p.current=void 0);const j=c.current,M=m.current;if(!j||!M?.bookId||!M.group||!M.name)return!1;const L=S.current,I=j.storage.markdown.getMarkdown(),x=_t(b.current,_(),I,j.state.doc.textContent),z=()=>c.current===j&&se(M,m.current);try{if(await h(M,I),z()&&qn(x,_())&&(b.current=x,y.getState().setEditorTextSnapshot(x)),z()){if(S.current!==L)return se(M,_().document)&&y.setState({saveState:"dirty"}),!1;g.current=!1}return!0}catch(T){return!z()||!se(M,_().document)||(y.setState({saveState:"error"}),y.getState().showToast(`移动端稿件冲刷失败：${T instanceof Error?T.message:String(T)}`)),!1}},P=()=>{E()},w=In({extensions:[$n.configure({horizontalRule:!1,codeBlock:!1,code:!1}),lr.configure({resizable:!1}),Ln,ir,ar,mo.configure({html:!1,linkify:!0}),zo.configure({onProtectedEdit:()=>y.getState().showToast("资料来源标记已保护，请直接编辑笔记正文；原内容未改动。")}),xo],content:"",immediatelyRender:!1,onUpdate:({editor:j,transaction:M})=>{if(!M.docChanged||M.getMeta(he)||!j.isEditable||M.before.eq(j.state.doc))return;const L=m.current;if(!(!L||!se(L,_().document))){if(S.current+=1,p.current&&clearTimeout(p.current),!Un(q(),{sentenceSplit:!!M.getMeta(ut),history:Dn(M)})){g.current=!0,y.setState({saveState:"dirty"}),p.current=setTimeout(()=>{p.current=void 0,g.current&&N(j,L)&&(g.current=!1,l())},600);return}N(j,L)&&(g.current=!1,p.current=setTimeout(()=>{p.current=void 0,se(L,_().document)&&l()},600))}}});return u.useEffect(()=>{c.current=w;const unregister=workspace.registerEditor(paneId,w);return()=>{unregister();w&&ze.delete(w)}},[w]),u.useEffect(()=>Gn(E,()=>g.current)),u.useEffect(()=>{if(!w||w.isDestroyed)return;const j=_(),M={bookId:t,group:n,name:e,reloadTick:a};if(!se(M,j.document)||j.markdown!==o||j.baselineMarkdown!==r)return;const L=()=>{k.current=j.baselineMarkdown;const z=Kn(j,w.state.doc.textContent,y.getState().editorTextSnapshot);b.current=z,z&&y.getState().setEditorTextSnapshot(z)},I=se(m.current,M),x=I&&k.current!==j.baselineMarkdown&&j.markdown===j.baselineMarkdown;x&&g.current||(x&&w.storage.markdown.getMarkdown()===j.markdown?L():(!I||x)&&(P(),p.current&&(clearTimeout(p.current),p.current=void 0),ze.delete(w),m.current=M,S.current+=1,g.current=!1,Ro(n,e,o)?$o(w,o)||y.getState().showToast("部分章节资料需要修复，当前保留完整内容供阅读，未覆盖原文件。"):Io(n,e,o)?Lo(w,o):Ao(w,o||""),w.view.updateState(An.create({doc:w.state.doc,plugins:w.state.plugins})),ze.set(w,M),L()))},[w,d,o,r]),u.useEffect(()=>()=>{p.current&&clearTimeout(p.current),P()},[]),u.useEffect(()=>{},[w]),w}function Ne(t){return t.isDestroyed||!t.isEditable?"当前文档不可编辑。":t.view.composing?"请先完成当前输入，再使用分段。":""}function Bt(t,e=200){const n=Array.from(t);return n.length>e?`${n.slice(0,e).join("")}…`:t}function Po({editor:t,fileKey:e,disabledReason:n,isCurrentFile:o,draft:r=!1}){const a=u.useRef(null),i=u.useRef(null),l=u.useId(),h=u.useId(),p=u.useId(),[m,k]=u.useState(!1),[b,g]=u.useState(null),[S,c]=u.useState(null),[d,_]=u.useState(""),[N,E]=u.useState(()=>Ne(t)),P=u.useRef({editor:t,fileKey:e,disabledReason:n,isCurrentFile:o});P.current={editor:t,fileKey:e,disabledReason:n,isCurrentFile:o};const w=u.useCallback(()=>{k(!1),g(null)},[]);u.useLayoutEffect(()=>{k(!1),g(null),c(null),_(""),E(Ne(t))},[t,e]),u.useEffect(()=>{if(t.isDestroyed)return;const R=({transaction:ae})=>{E(Ne(t)),ae.docChanged&&(g(ie=>ie&&!ie.stale?{...ie,stale:!0}:ie),c(null))},$=()=>{w(),c(null),E("当前文档不可编辑。")},B=()=>E("请先完成当前输入，再使用分段。"),W=()=>E(t.isEditable?"":"当前文档不可编辑。"),Z=t.view.dom;return t.on("transaction",R),t.on("destroy",$),Z.addEventListener("compositionstart",B),Z.addEventListener("compositionend",W),()=>{t.off("transaction",R),t.off("destroy",$),Z.removeEventListener("compositionstart",B),Z.removeEventListener("compositionend",W)}},[t,w]),u.useEffect(()=>{if(!m)return;const R=requestAnimationFrame(()=>i.current?.focus({preventScroll:!0}));return()=>cancelAnimationFrame(R)},[m]);const j=R=>{const $=P.current;return $.editor!==t||$.fileKey!==R||$.isCurrentFile?.()===!1?"文件已切换，请在当前文件重新打开分段预览。":$.disabledReason||Ne(t)},M=R=>{_(R),g(null),k(!0)},L=()=>{if(m){w();return}const R=j(e);if(R){M(R);return}try{const $=jo(t.state);g({fileKey:e,plan:$,stale:!1}),_(""),k(!0)}catch{M("暂时无法预览分段，原文未修改。请重新打开文档后再试。")}},I=()=>{if(!b)return;const R=j(b.fileKey);if(R){_(R);return}if(b.stale||!t.state.doc.eq(b.plan.sourceDoc)){g({...b,stale:!0}),_("文档已变化，请关闭后重新预览。");return}const $=So(t.state,b.plan);if(!$?.docChanged){_("当前范围没有需要分段的内容，原文未修改。");return}const B=t.state.doc;t.view.dispatch($);const W=t.state.doc;t.view.dispatch(Xt(t.state.tr).setMeta("addToHistory",!1)),c({fileKey:b.fileKey,before:B,after:W}),_(`已为 ${b.plan.changedParagraphs} 个段落分段，新增 ${b.plan.addedParagraphs} 段。可撤销分段。`),w(),t.view.focus()},x=()=>{if(!S)return;const R=j(S.fileKey);if(R){M(R);return}if(!t.state.doc.eq(S.after)){c(null),M("分段后已有其他编辑，请使用编辑器的常规撤销。");return}const $={transaction:null};if(Pn(t.state,B=>{$.transaction=B}),!$.transaction?.doc.eq(S.before)){c(null),M("编辑历史已变化，本次未执行撤销。");return}t.view.dispatch($.transaction.setMeta(ut,{action:"undo"})),c(null),_("已撤销本次分段。"),w(),t.view.focus()},z=n||N,T=!!b&&(b.fileKey!==e||b.stale),v=!b||!b.plan.splitPositions.length||T||!!z,U=z||(T?"文档已变化，请关闭后重新预览。":d),G=S?.fileKey===e&&!t.isDestroyed&&t.state.doc.eq(S.after),O=b?.plan.examples.slice(0,2)??[];return s.jsxs("div",{className:"sentence-split__control",children:[s.jsxs("button",{ref:a,type:"button",className:`etb__btn sentence-split__trigger${m?" is-active":""}`,title:z||"按句分段（保留对白）","aria-label":"按句分段（保留对白）","aria-haspopup":"dialog","aria-expanded":m,"aria-controls":m?p:void 0,disabled:!!z,onMouseDown:R=>R.preventDefault(),onClick:L,children:[s.jsx(rr,{size:15,strokeWidth:1.8,"aria-hidden":!0}),s.jsx("span",{children:"分段"})]}),G&&s.jsxs("button",{type:"button",className:"sentence-split__undo",title:z||"只撤销刚才的分段，不修改文字",disabled:!!z,onMouseDown:R=>R.preventDefault(),onClick:x,children:[s.jsx(at,{size:14,strokeWidth:1.8,"aria-hidden":!0}),"撤销分段"]}),s.jsx("span",{className:"sentence-split__sr-only",role:"status","aria-live":"polite",children:d}),s.jsx(Vn,{open:m,anchorRef:a,onClose:w,maxHeight:600,children:s.jsxs("div",{id:p,className:"sentence-split__panel",role:"dialog","aria-labelledby":l,"aria-describedby":h,onKeyDown:R=>{R.key==="Escape"&&(R.stopPropagation(),w(),a.current?.focus({preventScroll:!0}))},children:[s.jsxs("header",{className:"sentence-split__head",children:[s.jsxs("div",{children:[s.jsx("strong",{id:l,children:"按句分段"}),s.jsx("span",{id:h,children:"只调整段落，不改文字，不调用 AI"})]}),s.jsx("button",{ref:i,type:"button",className:"sentence-split__close","aria-label":"关闭分段预览",onClick:w,children:s.jsx(pe,{size:17,strokeWidth:1.8,"aria-hidden":!0})})]}),s.jsxs("div",{className:"sentence-split__body",children:[b&&s.jsxs(s.Fragment,{children:[s.jsxs("div",{className:"sentence-split__summary",children:[s.jsx("span",{children:b.plan.scope==="selection"?"当前选区":"当前文档"}),b.plan.addedParagraphs>0?s.jsxs("p",{children:["拆分 ",s.jsx("strong",{children:b.plan.changedParagraphs})," 个段落，新增 ",s.jsx("strong",{children:b.plan.addedParagraphs})," 段"]}):s.jsx("p",{children:"没有需要分段的内容，原文保持不变。"})]}),s.jsx("p",{className:"sentence-split__rule",children:"按引号外的 。！？ 分段，相邻两段对白各自独立成段；对白与括号内的内容保持完整。标题、列表、引用和节号不动。"}),r&&s.jsx("p",{className:"sentence-split__hint",children:"应用后会自动保存，并按现有编辑规则转正草稿；撤销只恢复排版。"}),O.length>0&&s.jsxs("div",{className:"sentence-split__examples",children:[O.map((R,$)=>s.jsxs("section",{className:"sentence-split__example","aria-label":`分段预览 ${$+1}`,children:[s.jsx("span",{className:"sentence-split__label",children:"原段"}),s.jsx("p",{className:"sentence-split__before",children:Bt(R.before)}),s.jsx("span",{className:"sentence-split__label",children:"分段后"}),s.jsxs("div",{className:"sentence-split__after",children:[R.after.slice(0,4).map((B,W)=>s.jsx("p",{children:Bt(B)},W)),R.after.length>4&&s.jsxs("span",{className:"sentence-split__more",children:["另有 ",R.after.length-4," 段"]})]})]},$)),s.jsxs("p",{className:"sentence-split__hint",children:["仅展示前 ",O.length," 处节选；应用会处理上方所示完整范围。"]})]}),b.plan.skippedParagraphs>0&&s.jsxs("p",{className:"sentence-split__hint",children:["已保留 ",b.plan.skippedParagraphs," 个特殊段落（如节号、引号配对不完整的段落），不自动拆分。"]})]}),U&&s.jsx("p",{className:"sentence-split__warning",role:"status",children:U})]}),s.jsxs("footer",{className:"sentence-split__foot",children:[s.jsx("span",{children:"应用后可一次撤销"}),s.jsx("button",{type:"button",className:"sentence-split__button",onClick:w,children:"取消"}),s.jsx("button",{type:"button",className:"sentence-split__button sentence-split__button--primary",disabled:v,onClick:I,children:"应用分段"})]})]})})]})}const Oo=[{id:"quote-corner",label:"「」",left:"「",right:"」"},{id:"quote-double",label:"“”",left:"“",right:"”"},{id:"quote-single",label:"‘’",left:"‘",right:"’"},{id:"book-title",label:"《》",left:"《",right:"》"},{id:"paren",label:"（）",left:"（",right:"）"},{id:"quote-white-corner",label:"『』",left:"『",right:"』"}],Fo=[{id:"comma",label:"，"},{id:"period",label:"。"},{id:"exclaim",label:"！"},{id:"question",label:"？"},{id:"colon",label:"："},{id:"semicolon",label:"；"},{id:"dun",label:"、"},{id:"ellipsis",label:"……"},{id:"dash",label:"——"},{id:"middot",label:"·"}],Ho=["quote-double","ellipsis","dash","colon","quote-corner","book-title","quote-white-corner","semicolon","dun","paren","quote-single","middot","question","exclaim","comma","period"];function Bo(t,e,n,o){if(o)return"wrap";const r=t.left??"",a=t.right??"";if(!r||!a)return"pair";const i=e.lastIndexOf(r),l=e.lastIndexOf(a);return i>l?n.indexOf(a)===0?"skip":"close":"pair"}function Wo(t,e,n){const r=t.state.selection.$from;if(r&&r.parent&&typeof r.parentOffset=="number"){const i=r.parent,l=r.parentOffset;return{before:i.textBetween(0,l,void 0,"￼"),after:i.textBetween(l,Math.min(i.content.size,l+2),void 0,"￼")}}const a=t.state.doc;return{before:a.textBetween(0,e),after:a.textBetween(n,n+2)}}function Go(t,e){const{from:n,to:o}=t.state.selection;if(e.left&&e.right){const r=Wo(t,n,o),a=Bo(e,r.before,r.after,n!==o);if(a==="wrap"){const i=t.state.doc.textBetween(n,o);t.chain().focus().insertContentAt({from:n,to:o},`${e.left}${i}${e.right}`).run(),t.chain().focus().setTextSelection(n+e.left.length+i.length+e.right.length).run()}else a==="skip"?t.chain().focus().setTextSelection(n+e.right.length).run():a==="close"?t.chain().focus().insertContent(e.right).run():(t.chain().focus().insertContent(`${e.left}${e.right}`).run(),t.chain().focus().setTextSelection(t.state.selection.from-e.right.length).run());return}t.chain().focus().insertContent(e.insert??e.label).run()}const Uo=[{id:"male",label:"人名·男"},{id:"female",label:"人名·女"},{id:"place",label:"地名"},{id:"technique",label:"功法"},{id:"faction",label:"势力"},{id:"artifact",label:"法宝"}],Wt=["林","苏","沈","顾","陆","叶","楚","秦","萧","韩","魏","白","许","纪","裴","洛","司徒","欧阳","慕容","南宫","百里","独孤","东方","尉迟","上官","夏侯","轩辕","令狐"],Ko=["远","锋","烬","宸","骁","野","铮","衡","岳","川","澈","燃","朔","临","渊","霆","炽","嵘","砚","戈","迟","牧","征","鸿","凌","昭","决","苍","长风","惊鸿","无痕","问天","镇岳","北辰","听澜","逐星"],qo=["雪","璃","月","霜","瑶","宁","婉","曦","凝","落","笙","歌","鸢","柒","黛","瓷","昙","萤","薇","泠","疏影","听雨","清商","映月","知夏","南絮","青梧","照君","拾遗","扶摇"],Vo=["临","苍","云","青","琅","白","断","听","落","惊","栖","饮","照","望","栖","寒","鸣","沉","翠","碧"],Xo=["渊","梧","梦","丘","琊","鹭","魂","雪","霞","鸿","凤","月","夜","岫","微","霄","岚","潮","霜","澜"],Yo=["崖","洲","城","谷","峰","渡","原","泽","宫","墟","林","海","原","关","坞"],Jo=["焚天","玄冰","太虚","九转","紫霄","大荒","混元","星辰","沧海","惊雷","归墟","万象","无相","天一","莲华","青冥","赤霄","幽冥","浩然","长生"],Qo=["诀","经","录","功","典","心法","剑诀","真经","秘录","玄功"],Zo=["玄天","太一","苍穹","落霞","惊鸿","寒月","镇海","凌云","赤焰","幽兰","白鹿","铁衣","明镜","青云","紫阳","万象","听雨","飞鸿"],ea=["宗","门","阁","宫","教","谷","楼","城","堡","会"],ta=["紫电","寒霜","噬魂","镇魂","流光","补天","斩龙","曜日","凝碧","照夜","裂空","鸣鸿","太阿","揽月","定风波"],na=["剑","刀","铃","印","镜","塔","珠","幡","环","簪","尺","鼎"];function Q(t,e){return t[Math.floor(e()*t.length)%t.length]}function Ye(t,e=12,n=Math.random){const o=[],r=new Set;let a=e*20;for(;o.length<e&&a-- >0;){let i="";switch(t){case"male":i=Q(Wt,n)+Q(Ko,n);break;case"female":i=Q(Wt,n)+Q(qo,n);break;case"place":i=Q(Vo,n)+Q(Xo,n)+Q(Yo,n);break;case"technique":i=Q(Jo,n)+Q(Qo,n);break;case"faction":i=Q(Zo,n)+Q(ea,n);break;case"artifact":i=Q(ta,n)+Q(na,n);break;default:return o}r.has(i)||(r.add(i),o.push(i))}return o}const sa=new Set(["quote-double","quote-single"]),ra=new Set(["quote-double","quote-single"]),fn=new Set(["comma","period","dun"]);function oa(t){let e="mkeybar__key";return t.left&&(e+=" mkeybar__key--pair"),ra.has(t.id)&&(e+=" mkeybar__key--quote"),fn.has(t.id)&&(e+=" mkeybar__key--low"),e}let nt=null,Me=null;function aa(){return Me||(Me=new Promise(t=>{try{const e=typeof document<"u"?document.fonts:void 0;if(!e||typeof e.load!="function"){t(!1);return}e.load('16px "WxCjkPunct"',"“”").then(n=>t(n.some(o=>o.status==="loaded")),()=>t(!1))}catch{t(!1)}}).then(t=>(nt=t,t)),Me)}function ia({editor:t,onOpenAssist:e}){const[n,o]=u.useState(!1);Pe(n,()=>o(!1));const[r,a]=u.useState(!1);u.useEffect(()=>{const g=()=>{if(t.isDestroyed)return;const S=t.can().undo();a(c=>c===S?c:S)};return g(),t.on("transaction",g),()=>{t.off("transaction",g)}},[t]);const i=u.useRef(null),[l,h]=u.useState({l:!1,r:!1});u.useEffect(()=>{const g=i.current;if(!g)return;const S=()=>{const c=g.scrollLeft>4,d=g.scrollLeft+g.clientWidth<g.scrollWidth-4;h(_=>_.l===c&&_.r===d?_:{l:c,r:d})};return S(),g.addEventListener("scroll",S,{passive:!0}),window.addEventListener("resize",S),()=>{g.removeEventListener("scroll",S),window.removeEventListener("resize",S)}},[]);const p=u.useMemo(()=>{const g=[...Oo,...Fo],S=[];for(const c of Ho){const d=g.find(_=>_.id===c);d&&S.push(d)}return S},[]),[m,k]=u.useState(nt);u.useEffect(()=>{if(nt!==null)return;let g=!0;return aa().then(S=>{g&&k(S)}),()=>{g=!1}},[]);const b=g=>g.preventDefault();return s.jsxs(s.Fragment,{children:[s.jsxs("div",{className:"mkeybar",role:"toolbar","aria-label":"码字快捷条",children:[s.jsx("button",{type:"button",className:"mkeybar__btn mkeybar__undo","aria-label":"撤销",disabled:!r,onMouseDown:b,onClick:()=>t.chain().focus().undo().run(),children:s.jsx(at,{size:17,strokeWidth:1.9})}),s.jsx("span",{className:"mkeybar__sep"}),s.jsx("div",{ref:i,className:`mkeybar__puncts${l.l?" is-fade-l":""}${l.r?" is-fade-r":""}`,children:p.map(g=>s.jsx("button",{type:"button",className:oa(g),onMouseDown:b,onClick:()=>Go(t,g),children:m===!1&&sa.has(g.id)?s.jsxs(s.Fragment,{children:[s.jsx("span",{className:"mkb__half mkb__half--l",children:g.left}),s.jsx("span",{className:"mkb__half mkb__half--r",children:g.right})]}):fn.has(g.id)?s.jsx("span",{className:"mkb__glyph",children:g.label}):g.label},g.id))}),s.jsx("span",{className:"mkeybar__sep"}),s.jsx("button",{type:"button",className:"mkeybar__btn mkeybar__name",onMouseDown:b,onClick:()=>{Qe(8),o(!0)},children:"起名"}),s.jsxs("button",{type:"button",className:"mkeybar__btn mkeybar__ai","aria-label":"AI 工具",onMouseDown:b,onClick:()=>{Qe(8),t.commands.blur(),e()},children:[s.jsx(ke,{size:16,strokeWidth:1.9}),"AI"]})]}),n&&s.jsx(la,{editor:t,onClose:()=>o(!1)})]})}function la({editor:t,onClose:e}){const[n,o]=u.useState("male"),[r,a]=u.useState(()=>Ye("male")),i=l=>{o(l),a(Ye(l))};return s.jsx("div",{className:"msheet-mask",onMouseDown:l=>{l.preventDefault(),l.target===l.currentTarget&&e()},children:s.jsxs("div",{className:"msheet",children:[s.jsx("div",{className:"msheet__grip"}),s.jsx("div",{className:"msheet__title",children:"随机起名（本地词库，不耗模型次数）"}),s.jsx("div",{className:"mforge__tabs",role:"tablist",children:Uo.map(l=>s.jsx("button",{type:"button",role:"tab","aria-selected":n===l.id,className:`mforge__tab${n===l.id?" is-active":""}`,onClick:()=>i(l.id),children:l.label},l.id))}),s.jsx("div",{className:"mforge__grid",children:r.map(l=>s.jsx("button",{type:"button",className:"mforge__cell",onClick:()=>{t.chain().focus().insertContent(l).run(),Qe(8),e()},children:l},l))}),s.jsx("button",{type:"button",className:"mforge__reroll",onClick:()=>a(Ye(n)),children:"换一批"})]})})}function ca({group:t,onSelect:e,onClose:n,docTools:o,emptyDoc:r=!1}){const[a,i]=u.useState("");Pe(!0,()=>a!==""?(i(""),!0):(n(),!0));const l=y(c=>c.skills),h=y(c=>c.settings),p=y(c=>c.bookId),m=ws(t).filter(c=>!(r&&(c.mode==="review-suite"||c.mode==="deai"))),k=ys(l),b=it(h,p),g=[...b!=="none"?[{value:b,label:lt(b,l),book:!0}]:[],{value:"official:standard",label:"官方标准"},{value:"official:deep",label:"官方深度"},...Jt(l).map(c=>({value:`skill:${c.id}`,label:c.name}))].filter((c,d,_)=>_.findIndex(N=>N.value===c.value)===d),S=(c,d,_)=>{e(c,d,_),n()};return s.jsx("div",{className:"msheet-mask",onMouseDown:c=>{c.target===c.currentTarget&&(a?i(""):n())},children:s.jsxs("div",{className:"msheet",children:[s.jsx("div",{className:"msheet__grip"}),s.jsxs("div",{className:`msheet__title${a?" msheet__title--row":""}`,children:[a==="review"?"审这一章 · 选维度":a==="deai"?"去 AI 味 · 选方案":"AI 工具",a&&s.jsx("button",{type:"button",className:"msheet__back",onClick:()=>i(""),"aria-label":"返回工具列表",children:s.jsx(Qt,{size:17,strokeWidth:2})})]}),a==="review"?k.map(c=>s.jsxs("button",{type:"button",className:"msheet__row",onClick:()=>S("review-suite",void 0,c.key),children:[s.jsx(c.Icon,{size:16,strokeWidth:1.8}),s.jsx("span",{className:"msheet__rowname",children:c.label}),s.jsx(vt,{size:14,strokeWidth:1.8,className:"msheet__chev"})]},c.key)):a==="deai"?g.map(c=>s.jsx("button",{type:"button",className:"msheet__row",onClick:()=>S("deai",c.value),children:s.jsxs("span",{className:"msheet__rowname",children:[c.label,c.book?"（本书）":""]})},c.value)):s.jsxs(s.Fragment,{children:[o&&o.length>0&&s.jsxs(s.Fragment,{children:[s.jsx("div",{className:"msheet__sechead",children:"本文件"}),o.map(c=>s.jsxs("button",{type:"button",className:"msheet__row",onClick:()=>{n(),c.onSelect()},children:[s.jsx(c.Icon,{size:16,strokeWidth:1.8}),s.jsxs("span",{className:"msheet__rowmain",children:[s.jsx("span",{className:"msheet__rowname",children:c.label}),c.sub&&s.jsx("span",{className:"msheet__rowsub",children:c.sub})]})]},c.key)),s.jsx("div",{className:"msheet__sechead",children:"伴写工具"})]}),m.map(c=>s.jsxs("button",{type:"button",className:"msheet__row",title:c.hint,onClick:()=>{c.mode==="review-suite"?i("review"):c.mode==="deai"?i("deai"):S(c.mode)},children:[s.jsx(c.Icon,{size:16,strokeWidth:1.8}),s.jsx("span",{className:"msheet__rowname",children:c.label}),(c.mode==="review-suite"||c.mode==="deai")&&s.jsx(vt,{size:14,strokeWidth:1.8,className:"msheet__chev"})]},c.mode))]})]})})}function ua(t,e){switch(t){case"dirty":return{text:"编辑中",tone:"muted"};case"saving":return{text:"保存中…",tone:"muted"};case"saved":return{text:"已保存",tone:"muted"};case"error":return{text:"保存失败 · 点此重试",tone:"danger"};default:return e?{text:"已保存",tone:"muted"}:null}}function da({editor:t,typing:e,onBack:n,onMore:o}){const r=y(x=>x.bookId),a=y(x=>x.openGroup),i=y(x=>x.openName),l=y(x=>x.fileReloadTick),h=y(x=>x.saveState),p=y(x=>x.saveCurrentFile),m=y(x=>x.tree),k=y(x=>x.settings[`book_form__${x.bookId}`]??""),b=y(x=>Xn(x.settings,x.bookId)),g=u.useMemo(()=>a==="正文"&&Zt(i)!=null&&!en(k,m)&&!Yn(k,m),[a,i,k,m]),[S,c]=u.useState(()=>y.getState().fileWords),d=u.useRef(0);u.useEffect(()=>{let x=0,z=0;const T=()=>{if(x=0,t.isDestroyed)return;const v=y.getState();if(!dt(t,v)){++z<=30&&(x=requestAnimationFrame(T));return}d.current=v.fileWords-wt(t.state.doc.textContent),c(v.fileWords)};return T(),()=>{x&&cancelAnimationFrame(x)}},[t,r,a,i,l]),u.useEffect(()=>{let x=0;const z=()=>{x||(x=window.setTimeout(()=>{if(x=0,t.isDestroyed)return;const T=Math.max(0,wt(t.state.doc.textContent)+d.current);c(v=>v===T?v:T)},250))};return t.on("update",z),()=>{t.off("update",z),window.clearTimeout(x)}},[t]);const[_,N]=u.useState({u:!1,r:!1});u.useEffect(()=>{const x=()=>{if(t.isDestroyed)return;const z=t.can().undo(),T=t.can().redo();N(v=>v.u===z&&v.r===T?v:{u:z,r:T})};return x(),t.on("transaction",x),()=>{t.off("transaction",x)}},[t]);const E=u.useRef({key:"",edited:!1}),P=`${r}${a}${i}`;E.current.key!==P&&(E.current={key:P,edited:!1}),h==="dirty"&&(E.current.edited=!0);const w=ua(h,E.current.edited);u.useLayoutEffect(()=>{if(e)return document.body.classList.add("is-mtyping"),()=>document.body.classList.remove("is-mtyping")},[e]);const j=x=>x.preventDefault(),M=fa(a,i),L=!!w&&w.tone==="danger",I=s.jsxs(s.Fragment,{children:[s.jsx("span",{className:"medhead__title",children:M}),s.jsxs("span",{className:"medhead__sub",children:[`${Jn(S)} 字`,g&&!L&&s.jsx("span",{className:"medhead__target",children:` · 目标 ${b}`}),w&&(L?s.jsx("span",{className:"medhead__err",children:` · ${w.text}`}):` · ${w.text}`)]})]});return s.jsxs("div",{className:"medhead",children:[s.jsx("button",{type:"button",className:"medhead__btn","aria-label":"回到阅读",onClick:n,children:s.jsx(Qt,{size:22,strokeWidth:1.8})}),L?s.jsx("button",{type:"button",className:"medhead__mid medhead__mid--retry","aria-label":"保存失败，点此重试",onMouseDown:j,onClick:()=>{p()},children:I}):s.jsx("div",{className:"medhead__mid",children:I}),e?s.jsxs(s.Fragment,{children:[s.jsx("button",{type:"button",className:"medhead__btn","aria-label":"重做",disabled:!_.r,onMouseDown:j,onClick:()=>t.chain().focus().redo().run(),children:s.jsx(nr,{size:19,strokeWidth:1.9})}),s.jsx("button",{type:"button",className:"medhead__done",onMouseDown:j,onClick:()=>{t.commands.blur(),document.activeElement?.blur?.()},children:"完成"})]}):s.jsxs(s.Fragment,{children:[_.u&&E.current.edited&&s.jsx("button",{type:"button",className:"medhead__btn","aria-label":"撤销",onClick:()=>t.chain().undo().run(),children:s.jsx(at,{size:19,strokeWidth:1.9})}),s.jsx("button",{type:"button",className:"medhead__btn","aria-label":"更多操作",onClick:o,children:s.jsx(Qn,{size:20,strokeWidth:1.9})})]})]})}function fa(t,e){if(t!=="细纲")return Zn(e);const n=tn(e);return n.token&&!n.untitled?`${n.token} ${n.title}`:n.title}function ma({editor:t,text:e,body:n}){const[o,r]=u.useState(()=>!t.isDestroyed&&t.isEmpty),[a,i]=u.useState(null),l=u.useRef(null),h=y(p=>`${p.bookId}${p.openGroup}${p.openName}${p.fileReloadTick}`);return u.useEffect(()=>{const p=()=>{if(t.isDestroyed)return;const k=t.isEmpty;r(b=>b===k?b:k)};p();const m=requestAnimationFrame(p);return t.on("update",p),()=>{cancelAnimationFrame(m),t.off("update",p)}},[t,h]),u.useLayoutEffect(()=>{if(!o)return;const p=l.current?.parentElement,m=p?.querySelector(".editor__content"),k=m?.querySelector(".ProseMirror");if(!p||!m||!k)return;const b=k.getBoundingClientRect().top-p.getBoundingClientRect().top;i(g=>g===b?g:b)}),o?s.jsx("div",{ref:l,className:`medempty${n?" medempty--body":""}`,style:{top:a??16},"aria-hidden":!0,children:e}):s.jsx("div",{ref:l,hidden:!0})}const st=new ot("aiwriterMobileLeadIndent");function mn(t,e){if(t.type.name!=="paragraph")return null;const n=t.firstChild;return n&&n.isText&&/^\s/.test(n.text||"")?Fn.node(e,e+t.nodeSize,{class:"mprose-lead"}):null}function pa(t){const e=[];return t.forEach((n,o)=>{const r=mn(n,o);r&&e.push(r)}),On.create(t,e)}function ha(t,e){if(!t.docChanged)return e;const n=t.doc,o=n.content.size;let r=e.map(t.mapping,n),a=1/0,i=-1/0;const l=t.mapping.maps;for(let m=0;m<l.length;m++)l[m].forEach((k,b,g,S)=>{let c=g,d=S;for(let _=m+1;_<l.length;_++)c=l[_].map(c,-1),d=l[_].map(d,1);c<a&&(a=c),d>i&&(i=d)});if(a>i)return r;a=Math.max(0,a-1),i=Math.min(o,i+1);let h=[];for(let m=0;m<8;m++){const k=a,b=i;h=r.find(k,b).filter(g=>g.from<b&&g.to>k);for(const g of h)g.from<a&&(a=g.from),g.to>i&&(i=g.to);if(a===k&&i===b)break}h.length&&(r=r.remove(h));const p=[];return n.nodesBetween(a,i,(m,k)=>{const b=mn(m,k);return b&&p.push(b),!1}),p.length?r.add(n,p):r}function ba(){return new rt({key:st,state:{init:(t,e)=>pa(e.doc),apply:(t,e)=>ha(t,e)},props:{decorations(t){return st.getState(t)}}})}function Re(t){if(!t||t.isDestroyed)return null;try{return t.view.dom.closest(".editor__content")}catch{return null}}function Gt(t,e){const n=t.view.dom,o=[];for(let i=0;i<n.children.length;i++)o.push(n.children[i]);const r=e.getBoundingClientRect().top-e.scrollTop,a=o.map(i=>{const l=i.getBoundingClientRect();return{top:l.top-r,height:l.height}});return{els:o,rects:a}}function ga(t,e){const n=q(),o=u.useRef(null),r=u.useRef(0),a=u.useRef(0),i=u.useRef(e);i.current=e;const l=u.useRef(t);l.current=t;const h=`${e.bookId}${e.openGroup}${e.openName}`,p=()=>{const k=l.current,b=Re(k),g=i.current;if(!n||!k||!b||!g.openName)return;const{els:S,rects:c}=Gt(k,b),d=js(c,b.scrollTop);ts("reader",{bookId:g.bookId,group:g.openGroup,name:g.openName,kind:"block",blockIndex:d.index,blockRatio:d.ratio,blockText:Ss(S[d.index]?.textContent??""),blockTotal:S.length}),a.current=Date.now()};u.useEffect(()=>{if(!(!n||!t||t.isDestroyed)){try{t.registerPlugin(ba())}catch{return}return()=>{if(!t.isDestroyed)try{t.unregisterPlugin(st)}catch{}}}},[n,t]),u.useEffect(()=>{if(!n)return;if(!t||t.isDestroyed||!e.open||e.mobileReadMode||!e.openName){o.current=null;return}const k=r.current,{bookId:b,openGroup:g,openName:S,fileReloadTick:c}=e,d=`${b}${g}${S}`,_=[];let N=0;const E=w=>{_.push(requestAnimationFrame(()=>_.push(requestAnimationFrame(w))))},P=()=>{if(t.isDestroyed)return;const w=y.getState();if(!dt(t,w)||w.openName!==S||w.openGroup!==g){++N<=20&&_.push(requestAnimationFrame(P));return}const j=o.current;if(j&&j.doc===d&&j.tick===c)return;o.current={doc:d,tick:c};const M=Re(t);if(!M)return;if(j&&j.tick!==c){j.doc!==d&&yt(b,g,S,"edit"),E(()=>{M.scrollTop=k*Math.max(0,M.scrollHeight-M.clientHeight)});return}yt(b,g,S,"edit");const L=es("editor",b,g,S);L&&L.kind==="block"?E(()=>{if(t.isDestroyed)return;const{els:I,rects:x}=Gt(t,M),z=Ms(I.map(v=>v.textContent||""),{index:L.blockIndex??0,text:L.blockText,total:L.blockTotal});if(z<0)return;const T=L.blockRatio??0;M.scrollTop=z===0&&T<=0?0:Cs(x,z,T,0)}):L&&L.kind==="resume"?E(()=>{if(t.isDestroyed)return;const I=ns(b,g,S),x=Math.max(0,M.scrollHeight-M.clientHeight);if(I&&I.c!==void 0){const z=t.state.doc.content.size,T=Math.min(Math.max(I.c,1),z);try{const v=Hn.near(t.state.doc.resolve(T));t.view.dispatch(t.state.tr.setSelection(v));const U=t.view.coordsAtPos(v.head),G=M.getBoundingClientRect().top;M.scrollTop=Math.max(0,M.scrollTop+U.top-G-M.clientHeight/3)}catch{M.scrollTop=x}}else I&&I.r!==void 0?M.scrollTop=I.r*x:M.scrollTop=x}):M.scrollTop=0};return P(),()=>{_.forEach(w=>cancelAnimationFrame(w))}},[t,e.open,e.mobileReadMode,e.bookId,e.openGroup,e.openName,e.fileReloadTick]),u.useEffect(()=>{if(!n||!t||!e.open||e.mobileReadMode)return;const k=Re(t);if(!k)return;let b=0;const g=()=>{b=0;const c=Ns(k.scrollTop,k.scrollHeight,k.clientHeight);r.current=c;const d=i.current,_=o.current;_&&_.doc===`${d.bookId}${d.openGroup}${d.openName}`&&jt(d.bookId,d.openGroup,d.openName,{r:c})},S=()=>{b||(b=requestAnimationFrame(g))};return k.addEventListener("scroll",S,{passive:!0}),()=>{k.removeEventListener("scroll",S),b&&cancelAnimationFrame(b)}},[t,e.open,e.mobileReadMode]),u.useEffect(()=>{if(!n||!t||!e.open||e.mobileReadMode)return;let k=0;const b=()=>{k||(k=window.setTimeout(()=>{if(k=0,t.isDestroyed)return;const g=i.current,S=o.current;!S||S.doc!==`${g.bookId}${g.openGroup}${g.openName}`||jt(g.bookId,g.openGroup,g.openName,{c:t.state.selection.head})},1e3))};return t.on("selectionUpdate",b),()=>{t.off("selectionUpdate",b),window.clearTimeout(k)}},[t,e.open,e.mobileReadMode]),u.useEffect(()=>{if(!n||!t||!e.open||e.mobileReadMode)return;let k=0;const b=()=>{k||(k=requestAnimationFrame(()=>{k=0,!t.isDestroyed&&t.isFocused&&t.commands.scrollIntoView()}))},g=typeof window<"u"?window.visualViewport:null;return window.addEventListener("resize",b),g&&g.addEventListener("resize",b),()=>{window.removeEventListener("resize",b),g&&g.removeEventListener("resize",b),k&&cancelAnimationFrame(k)}},[t,e.open,e.mobileReadMode]),u.useEffect(()=>{!n||!t||t.isDestroyed||(!e.open||e.mobileReadMode)&&t.isFocused&&t.commands.blur()},[n,t,e.open,e.mobileReadMode]);const m=u.useRef(e.mobileReadMode);return u.useLayoutEffect(()=>{const k=m.current;if(m.current=e.mobileReadMode,!n||k||!e.mobileReadMode)return;const b=o.current;!b||b.doc!==h||Date.now()-a.current>500&&p()},[e.mobileReadMode]),{captureAnchorForReader:p}}function xa(t,e){const n=q(),o=u.useRef(null),r=u.useRef(0);u.useLayoutEffect(()=>{if(!n)return;const a=Re(t),i=o.current;if(i&&i.el!==a&&r.current&&(i.el.style.removeProperty("--medpad-top"),r.current=0),!a){o.current=null;return}const l=a.getBoundingClientRect().top,h=p=>{r.current=p,p>0?a.style.setProperty("--medpad-top",`${Math.round(p)}px`):a.style.removeProperty("--medpad-top")};if(i&&i.el===a&&i.active!==e){const p=l-i.top;if(e)if(p<0){const m=Math.max(-a.scrollTop,p);m!==p&&h(r.current+(m-p)),a.scrollTop+=m}else p>0&&(a.scrollTop+=p);else{const m=p-r.current;r.current&&h(0),m&&(a.scrollTop+=m)}}o.current={el:a,top:l,active:e}}),u.useEffect(()=>()=>{const a=o.current;a&&r.current&&a.el.style.removeProperty("--medpad-top")},[])}const ka=[{mode:"rewrite",instruction:"",label:"改写"},{mode:"expand",instruction:"",label:"扩写"},{mode:"condense",instruction:"",label:"缩写"},{mode:"polish",instruction:"",label:"润色"},{mode:"scene",instruction:"",label:"场景增强"}],_a=["更紧张","更轻松","更暗黑","更热血","更细腻","更冷峻"];
/* aiwriter-smart-editor-v1 */

/* aiwriter-smart-toolbar-editor-bar-v1 */
/* aiwriter-smart-toolbar-assistbar-v2 */

/* aiwriter-smart-tools-without-humanize-v1 */
/* aiwriter-smart-toolbar-assistbar-v3 */
/* aiwriter-smart-toolbar-editor-status-v4 */
function AiWriterSmartEditTools({editor:t,onPick:e,confirm:n,onResolve:o}){
  const [selected,setSelected]=u.useState(!1),[menu,setMenu]=u.useState("");
  u.useEffect(()=>{if(!t||t.isDestroyed)return;const update=()=>setSelected(!t.state.selection.empty&&t.isEditable);update();t.on("selectionUpdate",update);t.on("transaction",update);return()=>{t.off("selectionUpdate",update);t.off("transaction",update)}},[t]);
  const keep=event=>event.preventDefault(),run=action=>{if(!selected)return;setMenu("");e(action)},button=(label,onClick,title=label,disabled=!selected)=>s.jsx("button",{type:"button",className:"smart-edit__tool",title,"aria-label":label,disabled,onMouseDown:keep,onClick,children:label},label);
  return s.jsxs("div",{className:"smart-edit__controls",onKeyDown:event=>event.key==="Escape"&&setMenu(""),children:[s.jsxs("div",{className:"smart-edit__toolbar",role:"toolbar","aria-label":"智能编辑操作",children:[ka.map(item=>button(item.label,()=>run(item),item.label)),s.jsxs("div",{className:"smart-edit__split",children:[button("改基调",()=>setMenu(menu==="tone"?"":"tone"),"选择改基调方式"),menu==="tone"&&s.jsxs("div",{className:"smart-edit__menu",role:"menu",children:[_a.map(tone=>s.jsx("button",{type:"button",role:"menuitem",onMouseDown:keep,onClick:()=>run({mode:"tone",instruction:tone,label:"改基调 · "+tone}),children:tone},tone))]})]}),button("告诉 AI",()=>run({mode:"custom",instruction:"",label:"告诉 AI"}))]}),n&&s.jsx("div",{className:"smart-edit__confirm-layer",children:s.jsxs("div",{className:"smart-edit__confirm",role:"alertdialog","aria-modal":"true","aria-labelledby":"smart-edit-confirm-title",children:[s.jsx("div",{id:"smart-edit-confirm-title",className:"smart-edit__confirm-title",children:n.type==="replace"?"已有 AI 结果尚未应用":"当前 AI 修改尚未完成或应用"}),s.jsx("p",{children:n.type==="replace"?"丢弃当前结果并开始新操作？":"确认后会取消生成或清除结果。"}),s.jsxs("div",{className:"smart-edit__confirm-actions",children:[s.jsx("button",{type:"button",onClick:()=>o(!1),children:"保留当前结果"}),s.jsx("button",{type:"button",className:"is-primary",onClick:()=>o(!0),children:n.type==="replace"?"丢弃并开始":"丢弃并继续"})]})]})})]})
}

/* aiwriter-selection-actionbar-v3 */

/* aiwriter-selection-actionbar-v4 */

/* aiwriter-selection-actionbar-v5 */
function va({editor:t,onPick:e}){
  const[n,o]=u.useState(null),[r,a]=u.useState(!1),h=u.useRef(null);
  u.useEffect(()=>{if(q()){let x=0;const z=()=>{const{from:U,to:G,empty:O}=t.state.selection;if(O||G-U<1){o(null),a(!1);return}o({left:0,top:0,below:!1})},T=()=>{window.clearTimeout(x),x=window.setTimeout(z,160)},v=()=>{o(null),a(!1)};return t.on("selectionUpdate",T),t.on("blur",v),document.addEventListener("selectionchange",T),T(),()=>{window.clearTimeout(x),t.off("selectionUpdate",T),t.off("blur",v),document.removeEventListener("selectionchange",T)}}let w=!1;const j=()=>{const{from:x,to:z,empty:T}=t.state.selection;if(w||T||z-x<1||!t.isFocused){o(null),a(!1);return}try{const v=t.view.coordsAtPos(x),U=t.view.coordsAtPos(z),G=Math.min(v.top,U.top),O=G<96;o({left:(v.left+U.right)/2,top:O?Math.max(v.bottom,U.bottom)+8:G-8,below:O})}catch{o(null)}},M=()=>{w=!0,o(null),a(!1)},L=()=>{w&&(w=!1,requestAnimationFrame(j))},I=t.view.dom;return I.addEventListener("mousedown",M),document.addEventListener("mouseup",L),t.on("selectionUpdate",j),t.on("blur",j),j(),()=>{I.removeEventListener("mousedown",M),document.removeEventListener("mouseup",L),t.off("selectionUpdate",j),t.off("blur",j)}},[t]);
  const[S,c]=u.useState(620);
  u.useLayoutEffect(()=>{n&&h.current&&c(C=>{const H=h.current?.offsetWidth??C;return H===C?C:H})},[n,r]);
  if(!n)return null;
  const C=H=>H.preventDefault(),H=q(),K=S/2,V=window.innerWidth||1280,D=Math.max(K+8,Math.min(n.left,V-K-8));
  return Yt.createPortal(s.jsxs("div",{ref:h,className:"selbar"+(n.below?" selbar--below":"")+(H?" selbar--dock":""),style:H?void 0:{left:D,top:n.top},onMouseDown:C,onPointerDown:C,children:[ka.map(B=>s.jsx("button",{type:"button",className:"selbar__btn",onMouseDown:C,onClick:()=>e(B),children:B.label},B.mode)),s.jsxs("div",{className:"selbar__tone",children:[s.jsxs("button",{type:"button",className:"selbar__btn",onMouseDown:C,onClick:()=>a(B=>!B),children:["改基调",s.jsx(St,{size:12})]}),r&&s.jsx("div",{className:"selbar__menu",onMouseDown:C,children:_a.map(B=>s.jsx("button",{type:"button",className:"selbar__mi",onMouseDown:C,onClick:()=>{a(!1),e({mode:"tone",instruction:B,label:"改基调·"+B})},children:B},B))})]}),s.jsx("span",{className:"selbar__sep"}),s.jsxs("button",{type:"button",className:"selbar__btn selbar__btn--custom",onMouseDown:C,onClick:()=>e({mode:"custom",instruction:"",label:"自定义"}),children:[s.jsx(ss,{size:13}),"告诉 AI"]})]}),document.body)
}
const Ut={rewrite:"改写",expand:"扩写",condense:"缩写",polish:"润色",scene:"增强场景",tone:"调整语气",custom:"按要求修改"};function Ce(t,e){return null}const wa=()=>typeof crypto<"u"&&crypto.randomUUID?crypto.randomUUID():`inline-${Date.now()}-${Math.round(Math.random()*1e6)}`;/* aiwriter-smart-output-edit-v1 */

/* aiwriter-particle-dot-capsule-v1 */
function AiWriterParticleDotCapsule(){
  const phrases=["thinking...","connecting dots...","cooking up ideas...","hold tight...","let me cook...","done bestie"], [index,setIndex]=u.useState(0), canvasRef=u.useRef(null);
  u.useEffect(()=>{const timer=setInterval(()=>setIndex(prev=>(prev+1)%phrases.length),2400);return()=>clearInterval(timer)},[]);
  u.useEffect(()=>{
    const canvas=canvasRef.current;if(!canvas)return;const ctx=canvas.getContext("2d");if(!ctx)return;
    const size=40,dpr=Math.min(window.devicePixelRatio||1,2.5),motionQuery=window.matchMedia("(prefers-reduced-motion: reduce)");
    canvas.width=Math.round(size*dpr);canvas.height=Math.round(size*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);
    const points=[],phi=Math.PI*(3-Math.sqrt(5));
    for(let i=0;i<190;i++){const y=1-(i/189)*2,radius=Math.sqrt(1-y*y),theta=phi*i;points.push({x:Math.cos(theta)*radius*15.5,y:y*15.5,z:Math.sin(theta)*radius*15.5,size:.65+Math.random()*.45})}
    let raf=0,disposed=!1;
    const draw=(timestamp=0)=>{
      if(disposed)return;ctx.clearRect(0,0,size,size);
      const time=motionQuery.matches?0:timestamp*.001,ry=time*.42,rx=time*.18,cy=Math.cos(ry),sy=Math.sin(ry),cx=Math.cos(rx),sx=Math.sin(rx);
      points.map(point=>{const x1=point.x*cy-point.z*sy,z1=point.x*sy+point.z*cy,y1=point.y*cx-z1*sx,z2=point.y*sx+z1*cx,scale=1/(1+z2/90),alpha=.28+((z2+15.5)/31)*.62;return{x:20+x1*scale,y:20-y1*scale,z:z2,size:point.size*scale,alpha}}).sort((a,b)=>a.z-b.z).forEach(point=>{ctx.beginPath();ctx.fillStyle="rgba(31,31,34,"+Math.max(.08,Math.min(.92,point.alpha))+")";ctx.arc(point.x,point.y,point.size,0,Math.PI*2);ctx.fill()});
      if(!motionQuery.matches&&!document.hidden)raf=requestAnimationFrame(draw)
    };
    const restart=()=>{cancelAnimationFrame(raf);if(!document.hidden)draw(performance.now())};
    motionQuery.addEventListener("change",restart);document.addEventListener("visibilitychange",restart);restart();
    return()=>{disposed=!0;cancelAnimationFrame(raf);motionQuery.removeEventListener("change",restart);document.removeEventListener("visibilitychange",restart)}
  },[]);
  return s.jsxs("div",{className:"inlineai__particle-capsule",role:"status","aria-live":"polite",children:[s.jsx("div",{className:"inlineai__particle-orb",children:s.jsx("canvas",{ref:canvasRef,"aria-hidden":!0})}),s.jsx("span",{key:phrases[index],className:"inlineai__particle-label",children:phrases[index]})]})
}
function ya({editor:t,req:e,onClose:n,onStatus:report=()=>{},docked:smartDocked=!1}){const o=y(C=>C.bookId),r=y(C=>C.openGroup),a=y(C=>C.openName),i=y(C=>C.settings),l=y(C=>C.skills),h=y(C=>C.setBookHumanize),p=y(C=>C.showToast),m=y(C=>C.ensureLlmReady),k=it(i,o),b=e.humanizeOverride??k,g=e.mode==="custom"&&!e.instruction.trim(),S=e.mode==="deai"&&b==="none",[c,d]=u.useState(g||S?"input":"run"),[_,N]=u.useState(e.instruction),[E,P]=u.useState(null),[w,j]=u.useState(""),[M,L]=u.useState(""),[I,x]=u.useState("streaming"),[appliedAction,setAppliedAction]=u.useState(""),[outputEditing,setOutputEditing]=u.useState(!1),[editSnapshot,setEditSnapshot]=u.useState(""),[z,T]=u.useState(""),v=u.useRef(""),[U,G]=u.useState(null),O=u.useRef(null),R=u.useRef(""),$=u.useRef(!1),B=u.useRef(null),W=u.useRef(null),Z=u.useRef(null),[ae,ie]=u.useState(null),le=q(),fe=()=>{if(o!==e.bookId||r!==e.fileGroup||a!==e.fileName)return"当前打开的书籍或文件已经变化，请重新选择后生成";const C=t.state.doc.content.size,{from:H,to:K}=e.range;if(H<0||K<H||K>C)return"原文位置已经变化，请重新选择后生成";if(e.mode!=="continue")return t.state.doc.textBetween(H,K,`

`,`
`)!==e.selection?"原文已经变化，请重新选择后生成":"";const V=t.state.doc.textBetween(0,K,`

`,`
`),D=t.state.doc.textBetween(K,C,`

`,`
`),F=e.beforeContext.slice(-120),ne=e.afterContext.slice(0,120);return F&&!V.endsWith(F)?"续写位置前的正文已经变化，请重新生成":ne&&!D.startsWith(ne)?"续写位置后的正文已经变化，请重新生成":""},ce=()=>{const C=fe();return C?(j(""),T(C),x("error"),!1):!0},ee=u.useCallback(()=>{if(q())return;const C=Z.current;try{const H=t.state.doc.content.size,K=t.view.coordsAtPos(Math.min(e.range.to,H)),V=t.view.coordsAtPos(Math.min(e.range.from,H)),D=Math.min(V.top,K.top),F=Math.max(V.bottom,K.bottom),ne=window.innerWidth||1280,J=window.innerHeight||800,ue=C?.offsetHeight||340,_e=C?.offsetWidth||420,ve=Math.max(12,Math.min(K.left,ne-_e-12)),we=F+8,Be=D-ue-8;let xe=we+ue+12<=J?we:Be;xe=Math.max(12,Math.min(xe,J-ue-12)),ie({left:ve,top:xe})}catch{}},[t,e]);u.useLayoutEffect(()=>{ee()},[ee]),u.useEffect(()=>{const C=()=>ee();window.addEventListener("scroll",C,!0),window.addEventListener("resize",C);const H=typeof ResizeObserver<"u"?new ResizeObserver(C):null;return H&&Z.current&&H.observe(Z.current),()=>{window.removeEventListener("scroll",C,!0),window.removeEventListener("resize",C),H?.disconnect()}},[ee]);const te=async(C,H)=>{if(!await m()){d("run"),j(""),T("内置模型连接尚未就绪，本次生成没有开始"),x("error");return}if(v.current&&AiWriterCancelInlineChat(v.current),!ce())return;const V=wa();v.current=V,setAppliedAction(""),d("run"),j(""),L(""),O.current=null,R.current="",$.current=!1,B.current=null,G(null),x("streaming"),T(""),cs({requestId:V,bookId:o,mode:e.mode,instruction:C,selection:e.selection,docContext:e.docContext,beforeContext:e.beforeContext,afterContext:e.afterContext,contextFiles:[],humanizeOverride:e.mode==="deai"?H??E??e.humanizeOverride??null:null},{onDelta:D=>{v.current===V&&!O.current&&!$.current&&j(F=>F+D)},onReasoning:D=>{v.current===V&&!$.current&&L(F=>F+D)},onHumanize:D=>{v.current!==V||$.current||(O.current=us(D),G(O.current),D.full?.trim()&&(R.current=D.full),j(F=>Ct(F,D.full)))},onDone:D=>{if(v.current===V){if(v.current="",$.current){B.current?(j(B.current.text),G(B.current.receipt),x("done")):(T("已停止生成；上方内容仅供查看，不会插入或替换正文。可重新生成完整结果。"),x("interrupted"));return}j(F=>Ct(F,D)),x("done")}},onError:(D,F)=>{if(v.current===V){v.current="";const ne=B.current?.text??R.current;if(ne&&O.current){const J=B.current?.receipt??O.current,ue=J.status==="running"?{...J,status:F.code==="CANCELLED"?"cancelled":"failed",message:D}:J;O.current=ue,G(ue),j(ne),T(""),x("done");return}F.discardPartial?(j(""),T(F.message||"模型返回格式异常，本次内容未保存，请重新生成"),x("error")):F.code==="CANCELLED"?(T("已停止生成；上方内容仅供查看，不会插入或替换正文。可重新生成完整结果。"),x("interrupted")):(T(`生成中断：${D}。若上方已有内容，它仅供查看，请重试后再应用。`),x("error"))}}})};u.useEffect(()=>{report({phase:c,status:I})},[c,I]),u.useEffect(()=>{let C=!0;return!g&&!S&&(Ce(e,e.instruction)?Promise.resolve().then(()=>{C&&te(e.instruction)}):te(e.instruction)),()=>{C=!1,W.current?.abort(),W.current=null,v.current&&me()}},[]);const me=()=>{if(W.current){W.current.abort(),W.current=null,x("interrupted"),T("已取消准备，未发起选区修改；原稿保留。");return}!v.current||$.current||(B.current=rs(R.current,O.current),$.current=!0,B.current&&(O.current=B.current.receipt,G(B.current.receipt)),v.current&&AiWriterCancelInlineChat(v.current))},applyResult=action=>{if(I!=="done"||!ce())return;const C=w.trim();if(!C){n();return}const{from:H,to:K}=e.range,insertAt=t.state.selection.empty?t.state.selection.from:t.state.selection.to;action==="insert"||e.mode==="continue"||H===K?t.chain().focus().insertContentAt(insertAt,C).run():t.chain().focus().insertContentAt({from:H,to:K},C).run(),setAppliedAction(action),smartDocked?x("applied"):n()},He=()=>applyResult(e.mode==="continue"?"insert":"replace"),copyResult=async()=>{const C=w.trim();if(!C)return;let H=!1;try{if(navigator.clipboard?.writeText)await navigator.clipboard.writeText(C),H=!0}catch{}if(!H)try{const K=document.createElement("textarea");K.value=C,K.style.position="fixed",K.style.opacity="0",document.body.appendChild(K),K.select(),H=document.execCommand("copy"),K.remove()}catch{}p(H?"内容已复制":"复制失败，请重试")},copyButton=()=>smartDocked&&w.trim()?s.jsxs("button",{type:"button",className:"inlineai__btn",title:"复制生成稿","aria-label":"复制生成稿",onClick:copyResult,children:[s.jsx("img",{src:"/assets/editor-icons/copy.svg",alt:"","aria-hidden":!0,style:{width:14,height:14,maxWidth:14,maxHeight:14,flex:"0 0 14px"}}),"复制"]}):null,beginOutputEdit=()=>{setEditSnapshot(w),setOutputEditing(!0)},cancelOutputEdit=()=>{j(editSnapshot),setOutputEditing(!1)},saveOutputEdit=()=>setOutputEditing(!1),ge=()=>{I==="streaming"&&me(),n()};return Pe(le,ge),os(Z,{dir:"down",onClose:ge,enabled:le,handleHeight:64}),Yt.createPortal(s.jsxs("div",{ref:Z,className:`inlineai${le?" inlineai--sheet":""}`,style:le?void 0:ae?{left:ae.left,top:ae.top}:{left:-9999,top:-9999,visibility:"hidden"},role:"dialog",children:[s.jsxs("div",{className:"inlineai__head",children:[s.jsxs("span",{className:"inlineai__label",children:["AI · ",e.label,e.mode==="deai"&&c==="run"?` · ${lt(E??b,l)}`:""]}),c==="run"&&I==="streaming"&&!U&&s.jsx("span",{className:"inlineai__live",children:Ce(e,_)?"正在准备修改…":"正在生成…"}),I==="applied"&&s.jsx("span",{className:"inlineai__live",children:"已应用"})]}),c==="run"&&U&&s.jsx("div",{className:"inlineai__post-humanize",role:"status",title:U.message,children:as(U)}),c==="input"?s.jsx("div",{className:"inlineai__askbody",children:S?s.jsxs(s.Fragment,{children:[s.jsx("div",{className:"inlineai__method-title",children:"本书已关闭自动去味，选择这一次使用的方法"}),s.jsx(Es,{skills:l,value:E,onChange:P}),s.jsxs("div",{className:"humanize-picker__actions",children:[s.jsx("button",{className:"inlineai__btn inlineai__btn--accept",disabled:!E,onClick:()=>{E&&te("",E)},children:"仅本次使用"}),s.jsx("button",{className:"inlineai__btn",disabled:!E,onClick:()=>{if(!E)return;const C=E;(async()=>{try{await h(C),te("",C)}catch(H){p(`本书去味设置失败：${H instanceof Error?H.message:String(H)}`)}})()},children:"设为本书并使用"}),s.jsxs("button",{className:"inlineai__btn",onClick:n,children:[s.jsx(pe,{size:13}),"取消"]})]})]}):s.jsxs(s.Fragment,{children:[s.jsx("textarea",{className:"inlineai__input",autoFocus:!0,placeholder:"告诉 AI 怎么改这段……（如：更口语、加一句反讽、删掉景物描写）",value:_,onChange:C=>N(C.target.value),onKeyDown:C=>{C.key==="Enter"&&(C.metaKey||C.ctrlKey)&&(C.preventDefault(),_.trim()&&te(_.trim()))}}),s.jsxs("div",{className:"inlineai__foot",children:[s.jsxs("button",{className:"inlineai__btn inlineai__btn--accept",disabled:!_.trim(),onClick:()=>{te(_.trim())},children:[s.jsx(Ts,{size:13}),"运行"]}),s.jsxs("button",{className:"inlineai__btn",onClick:n,children:[s.jsx(pe,{size:13}),"取消"]})]})]})}):s.jsxs(s.Fragment,{children:[s.jsx("div",{className:"inlineai__body",children:smartDocked&&outputEditing?s.jsx("textarea",{className:"inlineai__editarea","aria-label":"编辑 AI 输出",value:w,onChange:C=>j(C.target.value)}):I==="error"?s.jsxs(s.Fragment,{children:[w&&s.jsx("div",{children:w}),s.jsx("span",{className:"inlineai__err",children:z})]}):w?s.jsxs(s.Fragment,{children:[w,I==="streaming"&&!U&&s.jsx("span",{className:"inlineai__cursor"}),I==="interrupted"&&s.jsx("span",{className:"inlineai__err",children:z})]}):I==="streaming"?s.jsx(AiWriterParticleDotCapsule,{}):s.jsx("span",{className:"inlineai__err",children:z||"没有生成可用内容，请重新生成"})}),s.jsxs("div",{className:"inlineai__foot",children:[I==="streaming"?s.jsxs("button",{className:"inlineai__btn",onClick:me,children:[s.jsx(is,{size:11,fill:"currentColor"}),"停止"]}):I==="error"||I==="interrupted"?s.jsxs("button",{className:"inlineai__btn",onClick:()=>{te(_||e.instruction)},children:[s.jsx(Mt,{size:12}),"重试"]}):I==="applied"?smartDocked?s.jsxs(s.Fragment,{children:[s.jsx("span",{className:"inlineai__applied",children:appliedAction==="insert"?"已插入":"已替换选区"}),copyButton()]}):s.jsx("span",{className:"inlineai__applied",children:"已应用"}):smartDocked?s.jsxs(s.Fragment,{children:[s.jsx("button",{type:"button",className:"inlineai__btn",onClick:outputEditing?saveOutputEdit:beginOutputEdit,children:outputEditing?"完成":"编辑"}),outputEditing&&s.jsx("button",{type:"button",className:"inlineai__btn",onClick:cancelOutputEdit,children:"取消编辑"}),s.jsxs("button",{type:"button",className:"inlineai__btn inlineai__btn--accept",disabled:!w.trim(),onClick:()=>applyResult("insert"),children:"插入"}),s.jsxs("button",{type:"button",className:"inlineai__btn inlineai__btn--accept",disabled:!w.trim()||e.range.from===e.range.to,onClick:()=>applyResult("replace"),children:[s.jsx(ls,{size:13}),"替换"]}),copyButton(),s.jsxs("button",{className:"inlineai__btn",onClick:()=>{te(_||e.instruction)},children:[s.jsx(Mt,{size:12}),"重试"]})]}):s.jsxs(s.Fragment,{children:[s.jsxs("button",{className:"inlineai__btn inlineai__btn--accept",disabled:!w.trim(),onClick:He,children:[s.jsx(ls,{size:13}),e.mode==="continue"?"插入":"替换"]}),s.jsxs("button",{className:"inlineai__btn",onClick:()=>{te(_||e.instruction)},children:[s.jsx(Mt,{size:12}),"重试"]})]}),s.jsxs("button",{className:"inlineai__btn",onClick:ge,children:[s.jsx(pe,{size:13}),I==="applied"?"关闭":"丢弃"]})]})]})]}),(smartDocked&&document.querySelector('[data-editor-pane="'+paneId+'"] .smart-edit__output'))||document.body)}function Ee(t,e){const n=t.match(new RegExp(`^-\\s*${e}\\s*[：:]\\s*(.+)$`,"m"));return n?n[1].trim():""}function ja(t,e){if(!t.includes(e))return null;const o=(t.split(/[、，,；;。]/).find(r=>r.includes(e))??"").trim();return o?o.length>16?`${o.slice(0,15)}…`:o:"相关"}function Sa(t){const e=[],n=[],o=t.split(/^##\s+/m).slice(1);for(const l of o){const h=l.indexOf(`
`),p=(h===-1?l:l.slice(0,h)).trim();if(!p)continue;const m=h===-1?"":l.slice(h+1),k=Ee(m,"出现章节");e.push({name:p,identity:Ee(m,"身份"),status:Ee(m,"状态"),appearances:k?k.split(/[、，,]/).filter(b=>b.trim()).length:0}),n.push({name:p,block:m})}const r=e.map(l=>l.name).sort((l,h)=>h.length-l.length),a=[],i=new Set;for(const{name:l,block:h}of n){const p=["关系","身份","目标"].map(m=>Ee(h,m)).join("；");for(const m of r){if(m===l)continue;const k=ja(p,m);if(!k)continue;const b=[l,m].sort().join("\0");i.has(b)||(i.add(b),a.push({from:l,to:m,label:k}))}}return{nodes:e,edges:a}}function Na({md:t,onClose:e}){const n=u.useMemo(()=>Sa(t),[t]),[o,r]=u.useState(null),a=720,i=440,l=a/2,h=i/2,p=[...n.nodes].sort((d,_)=>_.appearances-d.appearances),m=p[0],k=p.slice(1),b=new Map;m&&b.set(m.name,{x:l,y:h}),k.forEach((d,_)=>{const N=_/Math.max(k.length,1)*Math.PI*2-Math.PI/2;b.set(d.name,{x:l+Math.cos(N)*265,y:h+Math.sin(N)*158})});const g=d=>14+Math.min(d.appearances,15)*1.1,S=o?n.nodes.find(d=>d.name===o):null,c=(d,_)=>o!==null&&d!==o&&_===void 0;return s.jsx("div",{className:"modal-overlay",onMouseDown:d=>{d.target===d.currentTarget&&e()},children:s.jsxs("div",{className:"modal chargraph",children:[s.jsxs("div",{className:"modal__head",children:[s.jsx("span",{className:"modal__icon",children:s.jsx(Ie,{size:16,strokeWidth:1.8})}),s.jsx("div",{className:"modal__title",children:"人物关系图"}),s.jsx("button",{className:"modal__close",onClick:e,"aria-label":"关闭",children:s.jsx(pe,{size:16,strokeWidth:1.8})})]}),n.nodes.length===0?s.jsxs("div",{className:"chargraph__empty",children:[s.jsx(Ie,{size:28,strokeWidth:1.6,className:"chargraph__empty-icon","aria-hidden":!0}),s.jsx("span",{children:"人物库里还没有可解析的人物——用「## 名字」加「- 身份：…」「- 关系：…」的格式记录人物后再来看图。"})]}):s.jsxs(s.Fragment,{children:[s.jsxs("svg",{className:"chargraph__svg",viewBox:`0 0 ${a} ${i}`,onMouseLeave:()=>r(null),children:[n.edges.map(d=>{const _=b.get(d.from),N=b.get(d.to);if(!_||!N)return null;const E=o===d.from||o===d.to,P=o!==null&&!E;return s.jsxs("g",{className:`chargraph__edge${E?" is-active":""}${P?" is-dim":""}`,children:[s.jsx("line",{x1:_.x,y1:_.y,x2:N.x,y2:N.y}),E&&s.jsx("text",{x:(_.x+N.x)/2,y:(_.y+N.y)/2-6,className:"chargraph__edgelabel",children:d.label})]},`${d.from}-${d.to}`)}),p.map(d=>{const _=b.get(d.name);if(!_)return null;const N=g(d),E=c(d.name)&&!n.edges.some(P=>P.from===o&&P.to===d.name||P.to===o&&P.from===d.name);return s.jsxs("g",{className:`chargraph__node${o===d.name?" is-hover":""}${E?" is-dim":""}`,onMouseEnter:()=>r(d.name),children:[s.jsx("circle",{cx:_.x,cy:_.y,r:N}),s.jsx("text",{x:_.x,y:_.y+N+14,className:"chargraph__name",children:d.name})]},d.name)})]}),s.jsx("div",{className:"chargraph__info",children:S?s.jsxs(s.Fragment,{children:[s.jsx("b",{children:S.name}),S.identity&&s.jsxs("span",{children:[" · ",S.identity]}),S.status&&s.jsxs("span",{className:"chargraph__status",children:[" · ",S.status]}),s.jsx("span",{className:"chargraph__meta",children:S.appearances>0?` · 出场 ${S.appearances} 章`:" · 未记录出场章节"})]}):s.jsxs("span",{className:"chargraph__meta",children:[n.nodes.length," 位人物 · ",n.edges.length," 条关系——悬停节点看详情；圆越大出场越多，居中为出场最多者"]})})]})]})})}function Ma(t,e){const n=vs(e),o=n?"短篇正文":"展开正文写作";return t==="细纲"?[{label:n?"继续写下一节":"写这章正文",skill:o,prompt:r=>n?`基于这份旧短篇细纲《${r}》写下一节正文（弧线小节）`:`基于这份细纲《${r}》写本章正文`}]:t==="正文"?[{label:"提取回库",skill:"设定提取",prompt:r=>`从《${r}》这一章正文里，把新的人物 / 世界观 / 剧情 / 章节梗概提取回填到资料库`}]:[{label:"生成细纲",skill:"小说细纲生成",prompt:r=>`基于《${r}》的内容生成本章细纲`},{label:"生成正文",skill:"展开正文写作",prompt:r=>`基于《${r}》的内容直接展开本章正文`}]}function Ia({open:t,workspaceControls}){const e=y(f=>f.openName),n=y(f=>f.bookId),o=y(f=>f.sessionId),r=y(f=>f.openGroup),a=y(f=>f.fileReloadTick),i=y(f=>f.fileWords),l=y(f=>f.saveState),h=y(f=>f.focusMode),p=y(f=>f.closeEditor),m=y(f=>f.toggleFocus),k=y(f=>f.saveCurrentFile),b=y(f=>f.runChat),g=y(f=>f.setCenterView),S=y(f=>f.runLibraryAudit),c=y(f=>f.openSceneFromOutline),d=y(f=>f.activeSceneRequest),_=y(f=>f.setChatFocusMessageId),N=y(f=>f.showToast),E=y(f=>f.fileContent),P=y(f=>f.refreshTree),w=y(f=>f.runShortPolish),j=y(f=>f.tree),M=y(f=>f.mobileReadMode),L=y(f=>f.settings[`book_form__${f.bookId}`]??""),I=y(f=>f.settings.prose_typeface==="noto-serif"),x=q(),z=y(f=>f.tree.find(A=>A.dir===f.openGroup)?.files.find(A=>A.name===f.openName)?.draft??!1),T=async()=>{await k()&&(await P(),N("已转正——这章从「草稿」转为正式章节"))},v=Do(),{captureAnchorForReader:U}=ga(v,{open:t,bookId:n,openGroup:r,openName:e,fileReloadTick:a,mobileReadMode:M}),[G,O]=u.useState(null),[assistStatus,setAssistStatus]=u.useState(null),[smartConfirm,setSmartConfirm]=u.useState(null),[smartToolsHost,setSmartToolsHost]=u.useState(null),smartBridgeRef=u.useRef(null),[R,$]=u.useState(null),[B,W]=u.useState(!1),[Z,ae]=u.useState(!1),[ie,le]=u.useState(!1),[fe,ce]=u.useState(null),[ee,te]=u.useState(!1);smartBridgeRef.current={beforeLeave:target=>{const sameTarget=(!target?.bookId||target.bookId===n)&&(!target?.group||target.group===r)&&(!target?.name||target.name===e)&&(!target?.sessionId||target.sessionId===o)&&!target?.close&&(!target?.view||target.view==="editor");if(sameTarget||y.getState().centerView!=="editor"||!G||assistStatus?.status==="applied")return!0;return new Promise(resolve=>setSmartConfirm({type:"leave",resolve}))}};u.useEffect(()=>workspace.registerGuard(paneId,target=>smartBridgeRef.current?.beforeLeave(target)??!0),[]);u.useLayoutEffect(()=>{if(!t||q()){setSmartToolsHost(null);return}const host=document.querySelector('[data-editor-pane="'+paneId+'"] .editorpane__smart-tools-mount');setSmartToolsHost(host);return()=>setSmartToolsHost(null)},[t,n,r,e,v]);u.useEffect(()=>{if(!v)return;const f=()=>te(!0),A=()=>te(!1);return v.on("focus",f),v.on("blur",A),()=>{v.off("focus",f),v.off("blur",A)}},[v]),u.useEffect(()=>{(!t||ee)&&W(!1)},[t,ee]),u.useEffect(()=>{t||(ae(!1),le(!1),ce(null))},[t]);const me=JSON.stringify([n,r,e,a]),He=G||R?"请先完成或关闭当前 AI 编辑/审读面板，再进行分段。":void 0,ge=()=>{const f=y.getState();return!!v&&t&&f.centerView==="editor"&&(!q()||!f.mobileReadMode)&&f.bookId===n&&f.openGroup===r&&f.openName===e&&f.fileReloadTick===a&&dt(v,f)},[C,H]=u.useState(void 0),[K,V]=u.useState(0),[D,F]=u.useState(),[ne,J]=u.useState(!1);Pe(x&&t&&ne,()=>J(!1)),u.useEffect(()=>{x&&J(!1)},[x,n,r,e]),u.useEffect(()=>{if(!t)return;const f=Ps();f&&(H(f.reviewDimKey),$("review-suite"),V(A=>A+1))},[t]);const[ue,_e]=u.useState(!1),ve=u.useRef(null);u.useEffect(()=>{$(null),F(void 0),O(null),setAssistStatus(null),setSmartConfirm(null)},[n,r,e]);const[we,Be]=u.useState(()=>typeof localStorage>"u"||!localStorage.getItem("mzai_refine_hint")),xe=()=>{Be(!1);try{localStorage.setItem("mzai_refine_hint","1")}catch{}};u.useEffect(()=>po(O),[]);const We=e?Ma(r,e):[],ft=r==="正文"&&e==="全文.md"&&en(L,j),mt=q()?We.find(f=>f.skill==="设定提取"):void 0,Ge=u.useMemo(()=>x&&(i===0||r==="正文"&&!ds(E)),[x,i,r,E]),Ue=t&&v?s.jsxs(s.Fragment,{children:[s.jsx(Po,{editor:v,fileKey:me,disabledReason:He,isCurrentFile:ge,draft:z&&r==="正文"},me),mt&&!Ge&&s.jsxs("button",{type:"button",className:"editorpane__mobile-extract etb__btn",onClick:()=>{Ke(mt)},"aria-label":"提取资料回库",title:"保存当前修改，并从这章重新提取人物、设定与剧情进展",children:[s.jsx(ke,{size:14,strokeWidth:1.8}),"提取资料"]})]}):null,Ke=async f=>{if(e){if(!await k()){y.getState().saveState!=="error"&&N("保存期间内容又有变化，已取消 AI 操作，请保存后重试");return}y.getState().setMobileReturnToLib(!1),g("chat"),await b({text:f.prompt(e),skills:[f.skill],files:[e],clearComposer:!1})}},queueInlineAssist=f=>{const request={...f,requestId:wa()};if(!q()&&G&&assistStatus?.status!=="applied"){setSmartConfirm({type:"replace",request});return}setAssistStatus(null),O(request)},resolveSmartConfirm=f=>{const current=smartConfirm;if(!current)return;setSmartConfirm(null);if(!f){current.resolve?.(!1);return}setAssistStatus(null);if(current.type==="replace")O(current.request);else O(null);current.resolve?.(!0)},pt=()=>{if(!v)return;const f=v.state.selection.to,A=v.state.doc.content.size,Y=v.state.doc.textBetween(0,f,`

`,`
`),de=v.state.doc.textBetween(f,A,`

`,`
`);O({mode:"continue",bookId:n,fileGroup:r,fileName:e,range:{from:f,to:f},selection:"",docContext:"",beforeContext:Y.slice(-4e3),afterContext:de.slice(0,400),instruction:"",label:"续写"})},pn=f=>{if(!v)return;const{from:A,to:Y}=v.state.selection;if(A===Y)return;const de=v.state.doc.content.size,vn=v.state.doc.textBetween(A,Y,`

`,`
`),wn=v.state.doc.textBetween(0,A,`

`,`
`),yn=v.state.doc.textBetween(Y,de,`

`,`
`);queueInlineAssist({mode:f.mode,bookId:n,fileGroup:r,fileName:e,range:{from:A,to:Y},selection:vn,docContext:"",beforeContext:wn.slice(-800),afterContext:yn.slice(0,800),instruction:f.instruction,label:f.label,humanizeOverride:f.humanizeOverride})},ht=()=>{d&&(_(d.messageId),y.getState().setMobileReturnToLib(!1),g("chat"))},hn=()=>{if(e){if(d?.bookId===n&&d.sessionId===o&&d.docName===e){d.kind==="assembling"?(ht(),N("这个工作台正在拼章保存，请完成后再载入新版")):_e(!0);return}c(e,E)}},bn=async()=>{if(!e)return;const f={bookId:n,sessionId:o,openName:e,fileContent:E},A=y.getState().activeSceneRequest;if(A?.bookId===f.bookId&&A.sessionId===f.sessionId&&A.docName===f.openName){if(A.kind==="assembling"){_(A.messageId),y.getState().setMobileReturnToLib(!1),g("chat"),N("这个工作台正在拼章保存，请完成后再载入新版");return}if(await A.stopAndPersist?.()!==!0){N("当前场景草稿保存失败，尚未载入新版；请重试");return}}const Y=y.getState();Y.bookId!==f.bookId||Y.sessionId!==f.sessionId||Y.openName!==f.openName||Y.fileContent!==f.fileContent||await c(f.openName,f.fileContent)},qe=t&&!!e&&!!v&&x&&!M&&!R&&!G&&ee,gn=x?`${r==="正文"?" editorpane--m-body":" editorpane--m-doc"}${I?" editorpane--m-serif":""}${qe?" editorpane--typing":""}`:"",xn=()=>{ee&&v?.commands.blur(),U(),y.getState().setMobileReadMode(!0)},bt=x&&(r==="正文"||r==="细纲")?Zt(e):null,ye=u.useMemo(()=>x?fs(j):null,[x,j]),gt=ye&&e&&r==="正文"?ms(ye,e):null,xt=ye&&e&&r==="细纲"?ps(ye,e):null;xa(v,qe);const kt=()=>{v&&v.isFocused&&v.commands.blur()},kn=x?[{key:"type",label:"排版",sub:"字号、行距、字体与外观",icon:Ls,onSelect:()=>le(!0)},...gt?[{key:"outline",label:"本章细纲",sub:"就地速查，不离开码字页",icon:_s,onSelect:()=>{kt(),ce({group:"细纲",name:gt.name})}}]:[],...xt?[{key:"body",label:"本章正文",sub:"就地速查，不离开码字页",icon:$s,onSelect:()=>{kt(),ce({group:"正文",name:xt.name})}}]:[]]:[],_n=!x||!e||!v?[]:[{key:"continue",label:"续写",sub:"从光标处接着写，结果先给你看",Icon:je,onSelect:()=>{const f=v.state.selection;f.empty&&f.from<=1&&!v.isEmpty&&v.commands.setTextSelection(v.state.doc.content.size),pt()}},...We.filter(f=>!(Ge&&f.skill==="设定提取")).map(f=>({key:`action:${f.label}`,label:f.skill==="设定提取"?"提取资料回库":f.label,sub:f.skill==="设定提取"?"回到聊天整理，改动需你确认":"回到聊天生成",Icon:ke,onSelect:()=>{Ke(f)}})),...Et.includes(e)?[{key:"audit",label:"体检",sub:"回到聊天比对其余设定",Icon:Tt,onSelect:()=>{y.getState().setMobileReturnToLib(!1),S(e)}}]:[],...ft?[{key:"short",label:"短句体",sub:"全文转写，先预览再决定",Icon:Se,onSelect:()=>{w()}}]:[],...e==="人物库.md"?[{key:"graph",label:"关系图",sub:"人物关系一图看全",Icon:Ie,onSelect:()=>J(!0)}]:[]];return s.jsxs("div",{className:`editorpane${t?" is-open":""}${gn}`,"aria-hidden":!t,inert:!t,children:[smartToolsHost&&Yt.createPortal(s.jsx(AiWriterSmartEditTools,{editor:v,onPick:pn,confirm:smartConfirm,onResolve:resolveSmartConfirm}),smartToolsHost),x?v?s.jsx(da,{editor:v,typing:ee,onBack:xn,onMore:()=>ae(!0)}):s.jsx("div",{className:"medhead"}):s.jsxs("div",{className:"editorpane__bar",children:[s.jsxs("button",{className:"editorpane__back",onClick:()=>{p()},title:"返回聊天",children:[s.jsx(hs,{size:16,strokeWidth:1.9}),"返回"]}),s.jsx("span",{className:"editorpane__name",children:e||"未打开文件"}),s.jsx("div",{className:"editorpane__spacer"}),ft&&s.jsxs("button",{className:"editorpane__ai",onClick:()=>{w()},title:"全文一次性转写成盐言爆款短句体（先对照预览，确认才写入；旧稿在历史版本可恢复）",children:[s.jsx(Se,{size:14,strokeWidth:1.8}),"短句体"]}),r==="细纲"&&e&&s.jsxs(s.Fragment,{children:[s.jsxs("button",{ref:ve,className:"editorpane__ai",onClick:hn,title:"按这份细纲里的场景，一个一个生成正文（可手改 / AI 返修 / 确认，最后拼整章）",children:[s.jsx(Se,{size:14,strokeWidth:1.8}),"逐场景写作"]}),s.jsx(bs,{open:ue,anchorRef:ve,onClose:()=>_e(!1),onCancel:ht,title:"停止当前场景生成并载入新版？",desc:"已生成的部分会先保存为草稿；随后保留旧版工作台，并按编辑器里的最新细纲新建一版。",confirmLabel:"停止并载入新版",onConfirm:()=>{bn()}})]}),e&&Et.includes(e)&&s.jsxs("button",{className:"editorpane__ai",onClick:()=>{S(e)},title:`以《${e.replace(/\.md$/,"")}》为基准，检查其余设定是否矛盾、过时、脱节`,children:[s.jsx(Tt,{size:14,strokeWidth:1.8}),"体检"]}),e==="人物库.md"&&s.jsxs("button",{className:"editorpane__ai",onClick:()=>J(!0),title:"把人物库画成关系网：谁与谁有关、出场多少，一图看全",children:[s.jsx(Ie,{size:14,strokeWidth:1.8}),"关系图"]}),s.jsx(AiWriterEditorQuickActions,{editor:v}),s.jsx("button",{className:"editorpane__focus",onClick:m,title:h?"退出专注":"专注写作（隐藏两侧）",children:h?s.jsx(Qs,{size:15,strokeWidth:1.8}):s.jsx(Ys,{size:15,strokeWidth:1.8})}),workspaceControls]}),s.jsxs("div",{className:"editorpane__body",children:[s.jsx("div",{className:"editor",children:!e||!v?s.jsxs("div",{className:"editor__placeholder",children:[s.jsx(je,{size:30,strokeWidth:1.4,className:"editor__placeholder-icon","aria-hidden":!0}),s.jsx("span",{className:"editor__placeholder-name",children:"未打开文件"}),s.jsx("span",{className:"editor__placeholder-hint",children:"从左侧资料库选择一个文件开始写作"})]}):s.jsxs(s.Fragment,{children:[s.jsx(or,{editor:v,children:q()?null:Ue}),z&&r==="正文"&&s.jsxs("div",{className:"draftbar",children:[s.jsx("span",{className:"draftbar__badge",children:"草稿"}),s.jsx("span",{className:"draftbar__text",children:x?"AI 连写入库，读一遍没问题就转正":"这章是连写自动入库的，还没经过你的眼——读一遍，没问题就转正（在这里改动并保存也会自动转正）。"}),s.jsx("button",{className:"draftbar__btn",onClick:()=>{T()},children:"转正这章"})]}),we&&!(x&&z&&r==="正文")&&!(x&&i===0)&&s.jsxs("div",{className:"refinehint",children:[s.jsx(Se,{size:14,strokeWidth:1.8,className:"refinehint__icon"}),s.jsxs("span",{children:["划选任意一段文字，就能让 AI ",s.jsx("b",{children:"只改这一段"}),"（改写 / 润色 / 扩缩 / 改基调 / 告诉 AI…），不用整章重来。"]}),s.jsx("button",{className:"refinehint__x",onClick:xe,title:"知道了",children:s.jsx(pe,{size:13,strokeWidth:2.2})})]}),s.jsx(Bn,{editor:v,className:"editor__content"}),x&&s.jsx(ma,{editor:v,body:r==="正文",text:r==="正文"?`从这里开始写${bt!=null?gs(bt,tn(e).token):"这一章"}……卡住了点下方「AI」，让卡文锦囊帮你构思`:"空白文档，直接输入或粘贴"}),!q()&&r==="正文"&&i===0&&s.jsxs("button",{className:"editor__emptyhint",onClick:()=>$("stuck"),title:"用卡文锦囊构思这一章",children:[s.jsx(zs,{size:15,strokeWidth:1.8}),s.jsx("span",{children:"暂时没思路？让「卡文锦囊」帮你构思这一章"})]}),t&&!G&&s.jsx(va,{editor:v,onPick:pn}),t&&G&&s.jsx(ya,{editor:v,req:G,onClose:()=>{O(null),setAssistStatus(null)},onStatus:setAssistStatus,docked:!q()},G.requestId)]})}),t&&e&&v&&R&&s.jsx(Rs,{editor:v,mode:R,humanizeOverride:D,reviewDimKey:C,onClose:()=>{$(null),F(void 0),H(void 0)},onSwitchMode:f=>$(f)},`${R}:${D??"book"}:${C??""}:${K}`)]}),qe&&v&&s.jsx(ia,{editor:v,onOpenAssist:()=>W(!0)}),t&&e&&v&&q()&&B&&s.jsx(ca,{group:r,docTools:_n,emptyDoc:Ge,onClose:()=>W(!1),onSelect:(f,A,Y)=>{W(!1),F(A),$(f),f==="review-suite"&&(H(Y),V(de=>de+1))}}),t&&e&&v&&!(q()&&ee)&&s.jsxs("div",{className:"editorpane__status",children:[s.jsxs("span",{className:"editorpane__stats",children:[l!=="idle"&&s.jsxs("span",{className:`editorpane__stat${l==="error"?" editorpane__stat--error":""}`,children:[s.jsx("i",{className:`editorpane__savedot editorpane__savedot--${l}`}),l==="dirty"&&"未保存",l==="saving"&&"保存中…",l==="saved"&&"已保存",l==="error"&&"保存失败"]})]}),!q()&&s.jsx("div",{className:"editorpane__smart-tools-mount","aria-label":"智能编辑操作"}),q()&&Ue&&s.jsx("span",{className:"editorpane__docactions",children:Ue}),q()?s.jsxs("button",{type:"button",className:"editorpane__aichip","aria-label":"AI 工具","aria-expanded":B,onClick:()=>W(!0),children:[s.jsx(ke,{size:15,strokeWidth:1.9}),"AI"]}):s.jsx(Is,{group:r,active:R,onSelect:(f,A,Y)=>{F(A),$(f),f==="review-suite"&&(H(Y),V(de=>de+1))},editor:v})]}),ne&&e==="人物库.md"&&s.jsx(Na,{md:E,onClose:()=>J(!1)}),t&&e&&v&&x&&Z&&s.jsx(ks,{group:r,name:e,extras:kn,onClose:()=>ae(!1),onDeleted:()=>{p()}}),t&&e&&v&&x&&ie&&s.jsx(As,{mode:"write",onClose:()=>le(!1)}),t&&e&&v&&x&&fe&&s.jsx(Ds,{group:fe.group,name:fe.name,onClose:()=>ce(null),onOpen:()=>{y.getState().openFile(fe.group,fe.name)}})]})}return Ia;

}
const AiWriterSplitEditor=createEditorWorkspaceView(u,s,createAiWriterPane);export{AiWriterSplitEditor as default};
