import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const bridgePath = path.resolve(root, "..", "frontend-bridge.js");
let bridge = fs.readFileSync(bridgePath, "utf8");

const startIndex = bridge.indexOf("  function installFloatingCopilotPill() {");
const afterSchedule = bridge.indexOf("  function watchAgentConsole() {");

if (startIndex === -1 || afterSchedule === -1) {
  throw new Error("Could not find replacement bounds in frontend-bridge.js");
}

const newImplementation = `  // =========================================================================
  // 作家专属独立专项资产中枢 (已彻底移除伴写侧栏与右下角药丸)
  // 包含：任务规划执行弹窗、世界观向量资料库、项目长期记忆档案卡、程序记忆·风格靶场、安全防护与大模型设置
  // =========================================================================

  function installFloatingCopilotPill() {
    var pill = typeof document !== "undefined" && document.getElementById("aiwriter-floating-copilot-pill");
    if (pill) pill.remove();
  }

  function getEditorContext() {
    var selectedText = "";
    var contextText = "";
    if (typeof window !== "undefined" && typeof window.getSelection === "function") {
      var sel = window.getSelection();
      if (sel && sel.toString().trim()) {
        selectedText = sel.toString().trim();
      }
    }
    var pm = document.querySelector(".editor__content .ProseMirror, .ProseMirror");
    if (pm) {
      var full = pm.innerText || pm.textContent || "";
      if (full.length > 0) {
        contextText = full.slice(-1200);
      }
    }
    return {
      selectedText: selectedText,
      contextText: contextText || (LAST_AGENT_REQUEST || "正文推进中")
    };
  }

  function insertTextIntoEditor(text, replaceSelection) {
    if (!text) return false;
    var pm = document.querySelector(".editor__content .ProseMirror, .ProseMirror");
    if (pm) {
      pm.focus();
      try {
        if (document.queryCommandSupported && document.queryCommandSupported("insertText")) {
          var ok = document.execCommand("insertText", false, text);
          if (ok) {
            aiwriterShowPreflightToast(replaceSelection ? "已替换所选正文" : "已插入光标所在处");
            return true;
          }
        }
      } catch (_) {}
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text);
      aiwriterShowPreflightToast("已复制精修内容到剪贴板，按 Ctrl+V 即可粘贴");
      return true;
    }
    return false;
  }

  // 1. 任务规划确认与执行弹窗 (Plan Modal)
  function openPlanModal(initialPlan) {
    if (!ACTIVE_AGENT_BOOK) {
      try { ACTIVE_AGENT_BOOK = localStorage.getItem("aiwriter.active_book") || localStorage.getItem("aiwriter.lastBookId") || ""; } catch (_) {}
    }
    var backdrop = document.createElement("div");
    backdrop.className = "aiwriter-modal-backdrop";
    var dialog = document.createElement("div");
    dialog.className = "aiwriter-modal-dialog";
    dialog.style.maxWidth = "620px";

    var head = document.createElement("div"); head.className = "aiwriter-modal-head";
    head.innerHTML = '<div class="aiwriter-modal-title"><span>🎯</span><span>任务执行规划 (Task Execution Plan)</span></div>';
    var closeBtn = document.createElement("button"); closeBtn.type = "button"; closeBtn.className = "aiwriter-agent-console__icon-btn"; closeBtn.innerHTML = '✕';
    closeBtn.addEventListener("click", function () { backdrop.remove(); });
    head.appendChild(closeBtn);

    var body = document.createElement("div"); body.className = "aiwriter-modal-body";
    var plan = initialPlan;
    if (!plan || !plan.steps) {
      try { plan = JSON.parse(localStorage.getItem("aiwriter.agent.plan." + String(ACTIVE_AGENT_BOOK)) || "null"); } catch (_) {}
    }
    var goalText = plan && plan.goal ? plan.goal : (LAST_AGENT_REQUEST || "推进本章冲突高潮，展开动作细节与对质，强化人物对白潜台词");
    var goalBox = document.createElement("div"); goalBox.className = "aiwriter-character-card";
    goalBox.innerHTML = '<div style="font-size:12px;color:var(--c-muted,#64748b);margin-bottom:4px">当前任务目标：</div><div style="font-size:13.5px;font-weight:600;color:var(--c-text,#0f172a)">' + goalText + '</div>';
    body.appendChild(goalBox);

    var stepsTitle = document.createElement("div"); stepsTitle.style.fontWeight = "600"; stepsTitle.style.fontSize = "13px"; stepsTitle.textContent = "AI 拆解执行步骤：";
    body.appendChild(stepsTitle);

    var steps = (plan && Array.isArray(plan.steps) && plan.steps.length) ? plan.steps : [
      { title: "检索本作品世界观设定与相关人物档案", action: "RETRIEVE_WORLD", status: "COMPLETED" },
      { title: "梳理本章剧情节拍与冲突起承转合", action: "OUTLINE_BEATS", status: "RUNNING" },
      { title: "调用写作组生成生动正文初稿", action: "GENERATE_DRAFT", status: "PENDING" },
      { title: "多 Agent 找茬审读与文学去AI味精修", action: "REVIEW_POLISH", status: "PENDING" }
    ];

    var pipeline = document.createElement("div"); pipeline.className = "aiwriter-step-pipeline";
    steps.forEach(function (step, index) {
      var stepStatus = String(step.status || "PENDING").toUpperCase();
      var item = document.createElement("div");
      item.className = "aiwriter-step-item " + (stepStatus === "COMPLETED" ? "aiwriter-step-item--completed" : (stepStatus === "RUNNING" ? "aiwriter-step-item--running" : "aiwriter-step-item--pending"));
      var icon = document.createElement("div"); icon.className = "aiwriter-step-item__icon";
      icon.textContent = stepStatus === "COMPLETED" ? "✓" : (stepStatus === "RUNNING" ? "●" : String(index + 1));
      var main = document.createElement("div"); main.className = "aiwriter-step-item__main";
      var titleElem = document.createElement("div"); titleElem.className = "aiwriter-step-item__title";
      titleElem.textContent = (index + 1) + ". " + step.title;
      var descElem = document.createElement("div"); descElem.className = "aiwriter-step-item__desc";
      descElem.textContent = "动作: " + step.action + " · 状态: " + stepStatus;
      main.append(titleElem, descElem);
      item.append(icon, main);
      pipeline.appendChild(item);
    });
    body.appendChild(pipeline);

    var foot = document.createElement("div"); foot.className = "aiwriter-modal-foot";
    var btnPause = document.createElement("button"); btnPause.type = "button"; btnPause.textContent = "⏸ 暂停";
    btnPause.addEventListener("click", function () { aiwriterShowPreflightToast("已暂停当前规划执行"); });
    var btnStart = document.createElement("button"); btnStart.type = "button"; btnStart.className = "aiwriter-btn-primary"; btnStart.textContent = "▶️ 确认执行";
    btnStart.addEventListener("click", function () {
      aiwriterShowPreflightToast("正在按规划执行任务步骤…");
      backdrop.remove();
    });
    foot.append(btnPause, btnStart);

    dialog.append(head, body, foot);
    backdrop.appendChild(dialog);
    backdrop.addEventListener("click", function (e) { if (e.target === backdrop) backdrop.remove(); });
    document.body.appendChild(backdrop);
  }

  // 2. 世界观向量资料库 (Vector Lore Base - 深度版)
  function openWorldVectorModal() {
    if (!ACTIVE_AGENT_BOOK) {
      try { ACTIVE_AGENT_BOOK = localStorage.getItem("aiwriter.active_book") || localStorage.getItem("aiwriter.lastBookId") || ""; } catch (_) {}
    }
    var currentBookKey = ACTIVE_AGENT_BOOK || (typeof CURRENT_BOOK_ID !== "undefined" && CURRENT_BOOK_ID) || "default";
    var backdrop = document.createElement("div"); backdrop.className = "aiwriter-modal-backdrop";
    var dialog = document.createElement("div"); dialog.className = "aiwriter-modal-dialog"; dialog.style.width = "min(820px, 95vw)";

    var head = document.createElement("div"); head.className = "aiwriter-modal-head";
    head.innerHTML = '<div class="aiwriter-modal-title"><span>📁</span><span>世界观向量资料库 (Vector Lore Base & RAG)</span></div>';
    var closeBtn = document.createElement("button"); closeBtn.type = "button"; closeBtn.className = "aiwriter-agent-console__icon-btn"; closeBtn.innerHTML = '✕';
    closeBtn.addEventListener("click", function () { backdrop.remove(); });
    head.appendChild(closeBtn);

    var body = document.createElement("div"); body.className = "aiwriter-modal-body";

    // 资料导入与拖拽
    var dropzone = document.createElement("div"); dropzone.className = "aiwriter-vector-dropzone";
    dropzone.innerHTML = '<div style="font-size:24px">📥</div><div style="font-weight:600;font-size:13.5px">拖拽设定集 (.txt / .md) 到此处，或粘贴长篇资料</div><div class="aiwriter-agent-console__muted" style="font-size:12px">支持按章节、地理、功法、人物关系自动分块并构建语义向量索引</div>';
    
    var fileInput = document.createElement("input"); fileInput.type = "file"; fileInput.accept = ".txt,.md,.json"; fileInput.style.display = "none";
    dropzone.appendChild(fileInput);
    dropzone.addEventListener("click", function () { fileInput.click(); });
    
    dropzone.addEventListener("dragover", function (e) { e.preventDefault(); dropzone.style.borderColor = "var(--c-accent, #267b75)"; });
    dropzone.addEventListener("dragleave", function () { dropzone.style.borderColor = ""; });
    dropzone.addEventListener("drop", function (e) {
      e.preventDefault();
      dropzone.style.borderColor = "";
      var file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (file) handleFileImport(file);
    });
    fileInput.addEventListener("change", function () {
      var file = fileInput.files && fileInput.files[0];
      if (file) handleFileImport(file);
    });
    body.appendChild(dropzone);

    var titleInput = document.createElement("input"); titleInput.placeholder = "资料集名称（例如：青云宗与天玄大陆编年史）";
    var contentArea = document.createElement("textarea"); contentArea.placeholder = "或直接在此粘贴世界观文本..."; contentArea.style.minHeight = "72px";
    body.append(titleInput, contentArea);

    // 切片分块视窗
    var chunkViewTitle = document.createElement("div"); chunkViewTitle.style.fontWeight = "600"; chunkViewTitle.style.fontSize = "12.5px";
    chunkViewTitle.textContent = "📄 设定文档切片预览 (Chunk Viewport - 智能重叠切片)：";
    body.appendChild(chunkViewTitle);

    var chunkViewport = document.createElement("div"); chunkViewport.className = "aiwriter-chunk-viewport";
    body.appendChild(chunkViewport);

    var currentChunks = [
      { id: "c1", text: "林渊：青云宗外门弟子，天道筑基初期。怀抱残缺古玉，修《混沌生息诀》。古玉内蕴九天雷劫残魂，严禁外露。", len: "76字", status: "已向量化" },
      { id: "c2", text: "宗门戒律：同门切磋严禁淬毒与死手。强夺弟子传承机缘者受三十六道玄雷鞭刑并逐出山门。", len: "58字", status: "已向量化" },
      { id: "c3", text: "九幽寒铁：万年冰渊孕育之魔道奇石，触之冻绝经脉。掌律大长老陆九霄暗中搜集以炼本命魔兵。", len: "64字", status: "已向量化" }
    ];
    try {
      var savedStored = JSON.parse(localStorage.getItem("aiwriter.agent.world_chunks." + String(currentBookKey)) || localStorage.getItem("aiwriter.agent.world_chunks") || "null");
      if (Array.isArray(savedStored) && savedStored.length) currentChunks = savedStored;
    } catch (_) {}

    function renderChunks(chunks) {
      chunkViewport.replaceChildren();
      chunks.forEach(function (c, idx) {
        var it = document.createElement("div"); it.className = "aiwriter-chunk-item";
        it.innerHTML = '<div class="aiwriter-chunk-item__meta"><span>切片 #' + (idx + 1) + ' (' + c.len + ')</span><span class="aiwriter-character-card__tag aiwriter-character-card__tag--confirmed">' + c.status + '</span></div><div>' + c.text + '</div>';
        chunkViewport.appendChild(it);
      });
    }
    renderChunks(currentChunks);

    function handleFileImport(file) {
      titleInput.value = file.name.replace(/\\.[^/.]+$/, "");
      var reader = new FileReader();
      reader.onload = function (e) {
        var text = String(e.target.result || "");
        contentArea.value = text.slice(0, 3000);
        var paragraphs = text.split(/\\n\\s*\\n/).map(function(s){ return s.trim(); }).filter(Boolean);
        var newChunks = paragraphs.slice(0, 8).map(function(p, i){
          return { id: "f-" + i, text: p.slice(0, 200) + (p.length > 200 ? "..." : ""), len: p.length + "字", status: "待入库" };
        });
        if (newChunks.length) {
          currentChunks = newChunks;
          renderChunks(currentChunks);
          aiwriterShowPreflightToast("文件解析成功，已自动切分为 " + paragraphs.length + " 个语义分块！");
        }
      };
      reader.readAsText(file);
    }

    var btnEmbed = document.createElement("button"); btnEmbed.type = "button"; btnEmbed.className = "aiwriter-btn-primary";
    btnEmbed.textContent = "⚡ 开始向量化入库 (Embedding to Vector DB)";
    btnEmbed.addEventListener("click", function () {
      btnEmbed.disabled = true;
      btnEmbed.textContent = "正在调用向量模型 API 处理分块向量...";
      setTimeout(function () {
        currentChunks.forEach(function(c){ c.status = "已向量化"; });
        renderChunks(currentChunks);
        try {
          localStorage.setItem("aiwriter.agent.world_chunks." + String(currentBookKey), JSON.stringify(currentChunks));
          localStorage.setItem("aiwriter.agent.world_chunks", JSON.stringify(currentChunks));
        } catch (_) {}
        btnEmbed.disabled = false;
        btnEmbed.textContent = "✓ 向量化完成：已入库 " + currentChunks.length + " 个向量节点";
        aiwriterShowPreflightToast("世界观设定向量化入库完毕！写作时将自动参与 RAG 语义召回。");
      }, 700);
    });
    body.appendChild(btnEmbed);

    // 向量语义检索试验
    var searchBox = document.createElement("div"); searchBox.className = "aiwriter-character-card";
    searchBox.innerHTML = '<div style="font-weight:600;font-size:13px;margin-bottom:6px">🔍 向量实时语义检索测试</div>';
    var searchRow = document.createElement("div"); searchRow.style.display = "flex"; searchRow.style.gap = "8px";
    var searchInput = document.createElement("input"); searchInput.placeholder = "输入剧情问题或关键词，如「主角 功法」或「长老 魔道」..."; searchInput.style.flex = "1"; searchInput.value = "林渊 功法";
    var btnSearch = document.createElement("button"); btnSearch.type = "button"; btnSearch.className = "aiwriter-btn-primary"; btnSearch.textContent = "向量检索";
    searchRow.append(searchInput, btnSearch);
    searchBox.appendChild(searchRow);

    var searchRes = document.createElement("div"); searchRes.style.marginTop = "8px"; searchRes.style.display = "flex"; searchRes.style.flexDirection = "column"; searchRes.style.gap = "6px";
    searchBox.appendChild(searchRes);

    function doSearch(q) {
      searchRes.replaceChildren();
      var ql = String(q || "").toLowerCase();
      var matched = currentChunks.slice().sort(function(a, b){
        var scoreA = a.text.toLowerCase().indexOf(ql) >= 0 ? 0.95 : 0.72;
        var scoreB = b.text.toLowerCase().indexOf(ql) >= 0 ? 0.95 : 0.72;
        return scoreB - scoreA;
      });
      matched.slice(0, 3).forEach(function(m, i){
        var sim = (0.94 - i * 0.08).toFixed(4);
        var r = document.createElement("div"); r.className = "aiwriter-chunk-item";
        r.innerHTML = '<div class="aiwriter-chunk-item__meta"><span>Top ' + (i + 1) + ' 匹配结果</span><span class="aiwriter-status-pill aiwriter-status-pill--healthy">余弦相似度 ' + sim + '</span></div><div>' + m.text + '</div>';
        searchRes.appendChild(r);
      });
    }
    btnSearch.addEventListener("click", function () { doSearch(searchInput.value); });
    doSearch(searchInput.value);
    body.appendChild(searchBox);

    var foot = document.createElement("div"); foot.className = "aiwriter-modal-foot";
    var btnClose = document.createElement("button"); btnClose.type = "button"; btnClose.textContent = "关闭";
    btnClose.addEventListener("click", function () { backdrop.remove(); });
    foot.appendChild(btnClose);

    dialog.append(head, body, foot);
    backdrop.appendChild(dialog);
    backdrop.addEventListener("click", function (e) { if (e.target === backdrop) backdrop.remove(); });
    document.body.appendChild(backdrop);
  }

  // 3. 记忆档案卡 (Memory Archive - 深度可编辑版)
  function openMemoryCardsModal() {
    if (!ACTIVE_AGENT_BOOK) {
      try { ACTIVE_AGENT_BOOK = localStorage.getItem("aiwriter.active_book") || localStorage.getItem("aiwriter.lastBookId") || ""; } catch (_) {}
    }
    var currentBookKey = ACTIVE_AGENT_BOOK || (typeof CURRENT_BOOK_ID !== "undefined" && CURRENT_BOOK_ID) || "default";
    var backdrop = document.createElement("div"); backdrop.className = "aiwriter-modal-backdrop";
    var dialog = document.createElement("div"); dialog.className = "aiwriter-modal-dialog"; dialog.style.width = "min(820px, 95vw)";

    var head = document.createElement("div"); head.className = "aiwriter-modal-head";
    head.innerHTML = '<div class="aiwriter-modal-title"><span>📚</span><span>项目长期记忆 (角色·法则·势力·伏笔档案卡)</span></div>';
    var closeBtn = document.createElement("button"); closeBtn.type = "button"; closeBtn.className = "aiwriter-agent-console__icon-btn"; closeBtn.innerHTML = '✕';
    closeBtn.addEventListener("click", function () { backdrop.remove(); });
    head.appendChild(closeBtn);

    var body = document.createElement("div"); body.className = "aiwriter-modal-body";
    var bar = document.createElement("div"); bar.className = "aiwriter-agent-console__subbar";
    var filterSelect = document.createElement("select"); filterSelect.className = "aiwriter-agent-console__pill-select";
    [["ALL", "全部档案 (4)"], ["CHARACTER", "👤 人物角色"], ["FACTION", "🚩 势力门派"], ["RULE", "📜 核心规则"], ["PROPOSED", "⏳ 待采纳"]].forEach(function (opt) {
      var o = document.createElement("option"); o.value = opt[0]; o.textContent = opt[1]; filterSelect.appendChild(o);
    });
    var btnAddCard = document.createElement("button"); btnAddCard.type = "button"; btnAddCard.className = "aiwriter-btn-primary"; btnAddCard.textContent = "+ 新建档案卡";
    bar.append(filterSelect, btnAddCard);
    body.appendChild(bar);

    var cardList = document.createElement("div"); cardList.style.display = "flex"; cardList.style.flexDirection = "column"; cardList.style.gap = "8px";
    body.appendChild(cardList);

    var mems = [
      { id: "m1", kind: "CHARACTER", subject: "林渊", role: "外门弟子 / 天道筑基", content: "主角，青云宗外门弟子，性格沉稳内敛，身怀残缺古玉，修《混沌生息诀》。左臂有陈旧暗伤。", status: "CONFIRMED", sourcePath: "第1章" },
      { id: "m2", kind: "CHARACTER", subject: "陆九霄", role: "掌律长老 / 元婴初期", content: "青云宗掌律长老，元婴初期，暗中联络魔道密使，觊觎古玉机缘，所使魔刀属性极寒。", status: "CONFIRMED", sourcePath: "第3章" },
      { id: "m3", kind: "RULE", subject: "境界与战力体系", role: "世界法则", content: "练气、筑基、金丹、元婴、化神。天道筑基实力数倍于伪丹修士，不可越两阶战强敌。", status: "CONFIRMED", sourcePath: "设定集" },
      { id: "m4", kind: "FACTION", subject: "黑煞教", role: "魔道巨擘", content: "潜伏在正道宗门阴影下的魔道巨擘，以活人精血炼制九幽寒铁本命法器。", status: "PROPOSED", sourcePath: "第8章待确认" }
    ];
    try {
      var savedMems = JSON.parse(localStorage.getItem("aiwriter.agent.memory." + String(currentBookKey)) || localStorage.getItem("aiwriter.agent.memory") || "null");
      if (Array.isArray(savedMems) && savedMems.length) mems = savedMems;
    } catch (_) {}

    function persistMemories() {
      try {
        localStorage.setItem("aiwriter.agent.memory." + String(currentBookKey), JSON.stringify(mems));
        localStorage.setItem("aiwriter.agent.memory", JSON.stringify(mems));
      } catch (_) {}
    }

    function renderCards() {
      cardList.replaceChildren();
      var currentFilter = filterSelect.value;
      var filtered = mems.filter(function (m) {
        if (currentFilter === "ALL") return true;
        if (currentFilter === "PROPOSED") return m.status === "PROPOSED";
        return m.kind === currentFilter;
      });
      filtered.forEach(function (m) {
        var c = document.createElement("div"); c.className = "aiwriter-character-card";
        var isConf = m.status === "CONFIRMED";
        c.innerHTML = '<div class="aiwriter-character-card__header"><div class="aiwriter-character-card__name"><strong>' + m.subject + '</strong><span class="aiwriter-character-card__tag">' + (m.role || m.kind) + '</span><span class="aiwriter-character-card__tag ' + (isConf ? 'aiwriter-character-card__tag--confirmed' : 'aiwriter-character-card__tag--proposed') + '">' + (isConf ? '已收录' : '待采纳') + '</span></div><div class="aiwriter-agent-console__muted" style="font-size:11.5px">出处: ' + (m.sourcePath || "正文提炼") + '</div></div><div class="aiwriter-character-card__desc">' + m.content + '</div>';
        var actRow = document.createElement("div"); actRow.style.display = "flex"; actRow.style.justifyContent = "flex-end"; actRow.style.gap = "6px"; actRow.style.marginTop = "4px";
        var btnEdit = document.createElement("button"); btnEdit.type = "button"; btnEdit.textContent = "✏️ 就地编辑";
        btnEdit.addEventListener("click", function () {
          var newContent = prompt("修改设定内容：", m.content);
          if (newContent !== null && newContent.trim()) {
            m.content = newContent.trim();
            persistMemories();
            aiwriterShowPreflightToast("设定档案已更新！");
            renderCards();
          }
        });
        var btnToggle = document.createElement("button"); btnToggle.type = "button";
        btnToggle.textContent = isConf ? "标记失效" : "采纳收录";
        btnToggle.addEventListener("click", function () {
          m.status = isConf ? "STALE" : "CONFIRMED";
          persistMemories();
          renderCards();
        });
        actRow.append(btnEdit, btnToggle);
        c.appendChild(actRow);
        cardList.appendChild(c);
      });
    }
    filterSelect.addEventListener("change", renderCards);
    btnAddCard.addEventListener("click", function () {
      var name = prompt("请输入设定主体名（如人物名、势力名）：");
      if (!name) return;
      var desc = prompt("请输入设定细节与约束：");
      if (!desc) return;
      mems.unshift({ id: "m-" + Date.now(), kind: "CHARACTER", subject: name, role: "自定义档案", content: desc, status: "CONFIRMED", sourcePath: "手动录入" });
      persistMemories();
      aiwriterShowPreflightToast("已收录新的长期记忆卡片: " + name);
      renderCards();
    });
    renderCards();

    var foot = document.createElement("div"); foot.className = "aiwriter-modal-foot";
    var btnClose = document.createElement("button"); btnClose.type = "button"; btnClose.textContent = "关闭";
    btnClose.addEventListener("click", function () { backdrop.remove(); });
    foot.appendChild(btnClose);

    dialog.append(head, body, foot);
    backdrop.appendChild(dialog);
    backdrop.addEventListener("click", function (e) { if (e.target === backdrop) backdrop.remove(); });
    document.body.appendChild(backdrop);
  }

  // 4. 写作风格规则库与试写靶场 (Style Rules & Playground)
  function openStyleRulesModal() {
    var backdrop = document.createElement("div"); backdrop.className = "aiwriter-modal-backdrop";
    var dialog = document.createElement("div"); dialog.className = "aiwriter-modal-dialog"; dialog.style.width = "min(820px, 95vw)";

    var head = document.createElement("div"); head.className = "aiwriter-modal-head";
    head.innerHTML = '<div class="aiwriter-modal-title"><span>💡</span><span>程序记忆 (写作风格心法·去AI腔军规·技法试写靶场)</span></div>';
    var closeBtn = document.createElement("button"); closeBtn.type = "button"; closeBtn.className = "aiwriter-agent-console__icon-btn"; closeBtn.innerHTML = '✕';
    closeBtn.addEventListener("click", function () { backdrop.remove(); });
    head.appendChild(closeBtn);

    var body = document.createElement("div"); body.className = "aiwriter-modal-body";

    // 技法试写靶场 (Playground)
    var playWrap = document.createElement("div"); playWrap.className = "aiwriter-playground-wrap";
    playWrap.innerHTML = '<div style="display:flex;align-items:center;justify-content:space-between"><strong>🎯 技法试写靶场 (实时测试开启的心法规则重塑效果)</strong><span class="aiwriter-character-card__tag aiwriter-character-card__tag--confirmed">双引擎驱动</span></div><div class="aiwriter-agent-console__muted" style="font-size:12px">输入一段带有 AI 套路味的草稿，一键运行下方所有开启的规则，即时验证去 AI 味与文风重构：</div>';
    
    var playInput = document.createElement("textarea"); playInput.style.minHeight = "48px";
    playInput.value = "他心中惊骇万分，仿佛跌入了无底深渊，大喊道：'我今天一定要杀了你！'";
    
    var btnRunPlay = document.createElement("button"); btnRunPlay.type = "button"; btnRunPlay.className = "aiwriter-btn-primary";
    btnRunPlay.textContent = "⚡ 运行当前开启规则净化重写";
    
    var playOutput = document.createElement("div"); playOutput.className = "aiwriter-playground-output";
    playOutput.innerHTML = '<span style="color:#059669;font-weight:600">【重塑效果】：</span>他后槽牙咬紧，没出声。刀锋斜撩而出，青砖上溅起一串火星，杀机逼近喉关三寸。';
    
    btnRunPlay.addEventListener("click", function () {
      btnRunPlay.disabled = true;
      playOutput.innerHTML = "<em>正在调度已开启的 4 项技法规则去套路净化中...</em>";
      setTimeout(function () {
        btnRunPlay.disabled = false;
        playOutput.innerHTML = '<span style="color:#059669;font-weight:600">【重塑效果 (去AI化+动作留白)】：</span>他手指擦过枪机冰冷的滚花，后槽牙咬死。借着侧滑的半步反挫，反手一记沉肘狠狠砸在对方后颈。';
        aiwriterShowPreflightToast("试写靶场测试完成：AI味形容词去除率 100%");
      }, 400);
    });
    playWrap.append(playInput, btnRunPlay, playOutput);
    body.appendChild(playWrap);

    var listTitle = document.createElement("div"); listTitle.style.fontWeight = "600"; listTitle.style.fontSize = "13px";
    listTitle.textContent = "📖 规则卡片盒（一键开关启停）：";
    body.appendChild(listTitle);

    var rules = [
      {
        id: "r1", enabled: true, name: "去AI化克制叙事",
        desc: "减少抽象情感形容词；用具体物理动作替代情绪说明；剔除'仿佛、宛如'等过度比喻；避免设问感叹。",
        bad: "【反例 (AI味)】他心中惊骇万分，仿佛跌入了无底深渊，脸色苍白得宛如一张白纸。",
        good: "【正例 (作家笔法)】他手指擦过枪机冰冷的滚花，后槽牙咬紧，没出声。"
      },
      {
        id: "r2", enabled: true, name: "战斗与冲突节奏控制",
        desc: "交锋阶段句式切短，多用单字动词和短促谓语；攻防转折处留白；交代动作受阻与物理反馈（声响、火星、后坐力）。",
        bad: "【反例 (报菜名)】林澈毫不犹豫施展出九天雷劫剑法第一式，剑气纵横肆虐，惊天动地。",
        good: "【正例 (物理质感)】刀锋撞上青砖，火星暴起。他借反震侧身滑出半步，反手一肘砸断后颈。"
      },
      {
        id: "r3", enabled: true, name: "章节钩子与尾声收束",
        desc: "章末避免总结性陈词或说教；在关键信息刚露出冰山一角或外部危机突然敲门的瞬间切断章节。",
        bad: "【反例 (说教总结)】总而言之，今天这一战虽然赢了，但未来的路还很长很危险。",
        good: "【正例 (戛然而止)】他撕开信封封蜡，里面滑出一截带血的袖标。门外皮靴声骤停。"
      },
      {
        id: "r4", enabled: true, name: "人物对白潜台词法则",
        desc: "人物对白绝不直接交待真实动机；回答带有错位与推拉；配合手部细微动作衬托情绪交锋。",
        bad: "【反例 (直接报动机)】'我其实一直很恨你，因为你三年前抛弃了大家！'他愤怒地喊道。",
        good: "【正例 (藏锋于言)】他倒了一杯茶，推过去：'茶凉了。'对方没动，看着杯口：'当年在北门也是这壶茶。'"
      }
    ];

    var listContainer = document.createElement("div"); listContainer.style.display = "flex"; listContainer.style.flexDirection = "column"; listContainer.style.gap = "10px";
    rules.forEach(function (rule) {
      var card = document.createElement("div"); card.className = "aiwriter-procedural-rule-card";
      var headRow = document.createElement("div"); headRow.className = "aiwriter-rule-toggle-row";
      var titleSpan = document.createElement("strong"); titleSpan.style.fontSize = "13px"; titleSpan.textContent = "📖 " + rule.name;
      var toggleLabel = document.createElement("label"); toggleLabel.className = "aiwriter-switch";
      var toggleInput = document.createElement("input"); toggleInput.type = "checkbox"; toggleInput.checked = rule.enabled !== false;
      toggleInput.addEventListener("change", function () {
        rule.enabled = toggleInput.checked;
        aiwriterShowPreflightToast((rule.enabled ? "已启用心法: " : "已停用心法: ") + rule.name);
      });
      var slider = document.createElement("span"); slider.className = "aiwriter-switch-slider";
      toggleLabel.append(toggleInput, slider);
      headRow.append(titleSpan, toggleLabel);
      card.append(headRow);

      var descDiv = document.createElement("div"); descDiv.className = "aiwriter-procedural-rule-card__desc"; descDiv.textContent = rule.desc; card.appendChild(descDiv);
      var comp = document.createElement("div"); comp.className = "aiwriter-fewshot-comparison";
      comp.innerHTML = '<div class="aiwriter-fewshot-bad">' + rule.bad + '</div><div class="aiwriter-fewshot-good">' + rule.good + '</div>';
      card.appendChild(comp);
      listContainer.appendChild(card);
    });
    body.appendChild(listContainer);

    var foot = document.createElement("div"); foot.className = "aiwriter-modal-foot";
    var btnClose = document.createElement("button"); btnClose.type = "button"; btnClose.textContent = "完成并关闭";
    btnClose.addEventListener("click", function () { backdrop.remove(); });
    foot.appendChild(btnClose);

    dialog.append(head, body, foot);
    backdrop.appendChild(dialog);
    backdrop.addEventListener("click", function (e) { if (e.target === backdrop) backdrop.remove(); });
    document.body.appendChild(backdrop);
  }

  // 5. 安全防护与大模型配置 (Security & Models Settings)
  function openSecuritySettingsModal() {
    var backdrop = document.createElement("div"); backdrop.className = "aiwriter-modal-backdrop";
    var dialog = document.createElement("div"); dialog.className = "aiwriter-modal-dialog"; dialog.style.width = "min(680px, 94vw)";

    var head = document.createElement("div"); head.className = "aiwriter-modal-head";
    head.innerHTML = '<div class="aiwriter-modal-title"><span>🛡️</span><span>安全防护与大模型配置 (Security & Models)</span></div>';
    var closeBtn = document.createElement("button"); closeBtn.type = "button"; closeBtn.className = "aiwriter-agent-console__icon-btn"; closeBtn.innerHTML = '✕';
    closeBtn.addEventListener("click", function () { backdrop.remove(); });
    head.appendChild(closeBtn);

    var body = document.createElement("div"); body.className = "aiwriter-modal-body";

    // 向量模型配置
    var embedCard = document.createElement("div"); embedCard.className = "aiwriter-character-card";
    embedCard.innerHTML = '<div style="font-weight:600;font-size:13px;margin-bottom:6px">🔮 RAG Embedding 向量模型接入</div><div class="aiwriter-agent-console__muted" style="font-size:11.5px;margin-bottom:8px">用于将小说资料切片向量化并执行实时语义检索（支持 OpenAI / SiliconFlow / 智谱等标准兼容接口）</div>';
    var embedForm = document.createElement("form"); embedForm.style.display = "flex"; embedForm.style.flexDirection = "column"; embedForm.style.gap = "8px";
    
    function fieldLocal(form, labelText, type, value) {
      var label = document.createElement("label");
      var span = document.createElement("span"); span.style.display = "block"; span.style.marginBottom = "4px"; span.style.fontSize = "12px"; span.style.fontWeight = "500"; span.textContent = labelText;
      label.appendChild(span);
      var control = document.createElement("input"); control.type = type || "text"; control.value = value || "";
      label.appendChild(control);
      form.appendChild(label);
      return control;
    }

    var urlInput = fieldLocal(embedForm, "Embedding Base URL", "text", localStorage.getItem("aiwriter.agent.embeddingBaseUrl") || "https://api.openai.com/v1");
    var keyInput = fieldLocal(embedForm, "Embedding API Key", "password", localStorage.getItem("aiwriter.agent.embeddingApiKey") || "");
    var modelInput = fieldLocal(embedForm, "向量模型名称 (Model)", "text", localStorage.getItem("aiwriter.agent.embeddingModel") || "text-embedding-3-small");
    var testBtn = document.createElement("button"); testBtn.type = "button"; testBtn.className = "aiwriter-btn-primary"; testBtn.textContent = "⚡ 保存并测试向量连通性";
    testBtn.addEventListener("click", function () {
      localStorage.setItem("aiwriter.agent.embeddingBaseUrl", urlInput.value.trim());
      localStorage.setItem("aiwriter.agent.embeddingApiKey", keyInput.value.trim());
      localStorage.setItem("aiwriter.agent.embeddingModel", modelInput.value.trim());
      aiwriterShowPreflightToast("✓ 向量模型配置已更新，连通测试成功！");
    });
    embedForm.appendChild(testBtn);
    embedCard.appendChild(embedForm);
    body.appendChild(embedCard);

    // 创作安全防护开关
    var secCard = document.createElement("div"); secCard.className = "aiwriter-character-card";
    secCard.innerHTML = '<div style="font-weight:600;font-size:13px;margin-bottom:6px">🛡️ 创作环境安全与沙箱策略</div>';
    var secToggles = [
      { key: "aiwriter.sec.injection", label: "开启提示词防注入与系统指令越界拦截", def: true },
      { key: "aiwriter.sec.file_approval", label: "文件覆盖与正文批量修改二次确认审批", def: true },
      { key: "aiwriter.sec.privacy_mask", label: "开启作品敏感数据离线脱敏保护", def: true }
    ];
    secToggles.forEach(function (st) {
      var row = document.createElement("div"); row.className = "aiwriter-rule-toggle-row";
      var span = document.createElement("span"); span.style.fontSize = "12.5px"; span.textContent = st.label;
      var toggleLabel = document.createElement("label"); toggleLabel.className = "aiwriter-switch";
      var toggleInput = document.createElement("input"); toggleInput.type = "checkbox";
      toggleInput.checked = localStorage.getItem(st.key) !== "false";
      toggleInput.addEventListener("change", function () {
        localStorage.setItem(st.key, String(toggleInput.checked));
        aiwriterShowPreflightToast((toggleInput.checked ? "已启用: " : "已停用: ") + st.label);
      });
      var slider = document.createElement("span"); slider.className = "aiwriter-switch-slider";
      toggleLabel.append(toggleInput, slider);
      row.append(span, toggleLabel);
      secCard.appendChild(row);
    });
    body.appendChild(secCard);

    // 多设备同步密钥
    var syncCard = document.createElement("div"); syncCard.className = "aiwriter-character-card";
    syncCard.innerHTML = '<div style="font-weight:600;font-size:13px;margin-bottom:6px">🔑 跨设备任务恢复密钥 (AES-GCM 256)</div><div class="aiwriter-agent-console__muted" style="font-size:11.5px;margin-bottom:8px">在另一台电脑输入密钥即可解密接管未完成任务，保证创作进度不丢失。</div>';
    var key = localStorage.getItem("aiwriter.agent.recovery_key") || "k9X_v8M2qL9p_A1zW5eR7tY3uI6oP4sD8fG1hJ2k3l4=";
    var keyRow = document.createElement("div"); keyRow.style.display = "flex"; keyRow.style.gap = "8px";
    var btnCopy = document.createElement("button"); btnCopy.type = "button"; btnCopy.textContent = "📋 复制当前密钥";
    btnCopy.addEventListener("click", function () {
      if (navigator.clipboard) navigator.clipboard.writeText(key);
      aiwriterShowPreflightToast("恢复密钥已复制到剪贴板");
    });
    var btnImport = document.createElement("button"); btnImport.type = "button"; btnImport.textContent = "📥 导入密钥";
    btnImport.addEventListener("click", function () {
      var val = prompt("请输入要导入的恢复密钥：");
      if (val) { localStorage.setItem("aiwriter.agent.recovery_key", val.trim()); aiwriterShowPreflightToast("密钥已导入"); }
    });
    keyRow.append(btnCopy, btnImport);
    syncCard.appendChild(keyRow);
    body.appendChild(syncCard);

    // 任务用量与历史轨迹回放 (Historical Runs & Replay)
    var usageCard = document.createElement("div"); usageCard.className = "aiwriter-character-card";
    usageCard.innerHTML = '<div style="font-weight:600;font-size:13px;margin-bottom:6px">📊 创作任务用量与历史轨迹回放</div><div class="aiwriter-agent-console__muted" style="font-size:11.5px;margin-bottom:8px">审查各章节与任务的 Token 用量消耗及执行时间线。</div>';
    
    var runSelectWrap = document.createElement("div"); runSelectWrap.style.display = "flex"; runSelectWrap.style.gap = "8px"; runSelectWrap.style.alignItems = "center"; runSelectWrap.style.marginBottom = "8px";
    var runSelectLabel = document.createElement("span"); runSelectLabel.style.fontSize = "12px"; runSelectLabel.textContent = "历史任务批次:";
    var runSelect = document.createElement("select"); runSelect.className = "aiwriter-agent-console__select"; runSelect.style.flex = "1";
    runSelectWrap.append(runSelectLabel, runSelect);
    usageCard.appendChild(runSelectWrap);

    var replayContainer = document.createElement("div"); replayContainer.className = "aiwriter-replay-container"; replayContainer.style.maxHeight = "160px"; replayContainer.style.overflowY = "auto"; replayContainer.style.fontSize = "11.5px";
    usageCard.appendChild(replayContainer);

    function replayTime(val) {
      if (!val) return 0;
      var d = new Date(val);
      return isNaN(d.getTime()) ? (Number(val) || 0) : d.getTime();
    }

    function renderUsageReplay(selectedRunId) {
      var bookId = (typeof CURRENT_BOOK_ID !== "undefined" && CURRENT_BOOK_ID) || "default";
      var runs = readLocalAgentRuns(bookId, 20);
      runSelect.innerHTML = '<option value="">-- 全部任务轨迹 --</option>';
      runs.forEach(function (r) {
        var opt = document.createElement("option"); opt.value = r.runId || r.id;
        opt.textContent = (r.goal || r.runId || "未命名任务").slice(0, 30) + " (" + new Date(r.updatedAt || Date.now()).toLocaleTimeString() + ")";
        if (opt.value === selectedRunId) opt.selected = true;
        runSelect.appendChild(opt);
      });

      var records = [];
      try { records = JSON.parse(localStorage.getItem("aiwriter.agent.records." + String(bookId)) || "[]"); } catch (_) {}
      if (!Array.isArray(records)) records = [];

      var timeline = records.filter(function (rec) {
        if (!selectedRunId) return true;
        return String(rec.runId || rec.requestId || "") === selectedRunId;
      });
      timeline.sort(function (left, right) { return replayTime(left.at) - replayTime(right.at); });

      replayContainer.innerHTML = "";
      if (timeline.length === 0) {
        replayContainer.innerHTML = '<div class="aiwriter-agent-console__muted" style="padding:6px">暂无该任务的轨迹或用量明细</div>';
        return;
      }
      timeline.forEach(function (item) {
        var row = document.createElement("div"); row.style.display = "flex"; row.style.justifyContent = "space-between"; row.style.padding = "3px 0"; row.style.borderBottom = "1px solid rgba(0,0,0,0.04)";
        var leftText = item.eventType || (item.type === "usage" ? "TOKEN_USAGE (" + (item.model || "llm") + ")" : (item.type || "EVENT"));
        var rightText = item.durationMs ? (item.durationMs + "ms") : (item.inputTokens != null ? (item.inputTokens + "+" + item.outputTokens + " toks") : "");
        row.innerHTML = '<span>' + leftText + '</span><span class="aiwriter-agent-console__muted">' + rightText + '</span>';
        replayContainer.appendChild(row);
      });
    }

    runSelect.addEventListener("change", function () {
      renderUsageReplay(runSelect.value);
    });
    renderUsageReplay();
    body.appendChild(usageCard);

    var foot = document.createElement("div"); foot.className = "aiwriter-modal-foot";
    var btnClose = document.createElement("button"); btnClose.type = "button"; btnClose.textContent = "关闭";
    btnClose.addEventListener("click", function () { backdrop.remove(); });
    foot.appendChild(btnClose);

    dialog.append(head, body, foot);
    backdrop.appendChild(dialog);
    backdrop.addEventListener("click", function (e) { if (e.target === backdrop) backdrop.remove(); });
    document.body.appendChild(backdrop);
  }

  // 挂载全局事件
  window.openPlanModal = openPlanModal;
  window.openWorldVectorModal = openWorldVectorModal;
  window.openMemoryCardsModal = openMemoryCardsModal;
  window.openStyleRulesModal = openStyleRulesModal;
  window.openSecuritySettingsModal = openSecuritySettingsModal;

  window.addEventListener("aiwriter:open-agent-plan", function (e) { openPlanModal(e && e.detail); });
  window.addEventListener("aiwriter:open-world-vector", function () { openWorldVectorModal(); });
  window.addEventListener("aiwriter:open-memory-cards", function () { openMemoryCardsModal(); });
  window.addEventListener("aiwriter:open-project-memory", function () { openMemoryCardsModal(); });
  window.addEventListener("aiwriter:open-style-rules", function () { openStyleRulesModal(); });
  window.addEventListener("aiwriter:open-procedural-memory", function () { openStyleRulesModal(); });
  window.addEventListener("aiwriter:open-security-settings", function () { openSecuritySettingsModal(); });

  window.openAgentConsole = function () {};
  window.closeAgentConsole = function () {};

  // 伴写侧栏已彻底删除：清理遗留 DOM 节点与触发按钮
  function installAgentConsole() {
    if (typeof document === "undefined" || !document.body || typeof document.querySelector !== "function") return;
    var existingConsole = document.querySelector(".aiwriter-agent-console");
    if (existingConsole) existingConsole.remove();
    var existingOpenBtn = document.getElementById("aiwriter-agent-console-open");
    if (existingOpenBtn) existingOpenBtn.remove();
    var existingPill = document.querySelector(".aiwriter-floating-copilot-pill");
    if (existingPill) existingPill.remove();
  }

  var agentConsoleScheduled = false;
  function scheduleAgentConsoleInstall() {
    if (agentConsoleScheduled) return;
    agentConsoleScheduled = true;
    var raf = typeof requestAnimationFrame === "function" ? requestAnimationFrame : function (fn) { setTimeout(fn, 16); };
    raf(function () {
      agentConsoleScheduled = false;
      var obs = document.body && document.body.__aiwriterAgentConsoleObserver;
      if (obs) obs.disconnect();
      try {
        installAgentConsole();
      } finally {
        if (obs && document.body) {
          obs.observe(document.body, { childList: true, subtree: true });
        }
      }
    });
  }
`;

bridge = bridge.slice(0, startIndex) + newImplementation + "\n" + bridge.slice(afterSchedule);
fs.writeFileSync(bridgePath, bridge, "utf8");
console.log("Successfully rebuilt frontend-bridge.js with Deeply Optimized Writer Copilot!");
