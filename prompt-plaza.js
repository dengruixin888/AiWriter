if (typeof window !== "undefined" && window.__TRACE__) window.__TRACE__("PROMPT_PLAZA_START");
/* ==========================================================================
   AiWriter Desktop - 提示词广场 (Prompt Plaza)
   Replicated 1:1 from Skill Plaza architecture:
   - 「我的」界面 (Local / Installed Prompts): 分类筛选、提示词卡片、应用到对话、复制、新建
   - 「在线广场」界面 (Online Hub): 云端已发布目录、精选/热门/最新、在线搜索
   - 「下载」机制: 一键下载云端提示词到「我的」，支持版本更新检测与已安装状态展示
   - 接入云端管理后台 (/admin/prompts)
   ========================================================================== */

(function () {
  "use strict";

  var rootOverlay = null;
  var detailLayer = null;
  var editModalLayer = null;
  var activeTab = "local"; // "local" (我的) or "online" (在线广场)
  var onlinePrompts = [];
  var activeCategory = "all";
  var activeChip = "all";
  var searchQuery = "";
  var onlineSearchQuery = "";
  var onlineSort = "featured"; // "featured", "hot", "fresh", "all"
  var onlineType = "all";
  var selectedPromptKey = null;
  var selectedPromptSource = "local"; // "local" or "online"
  var detailCache = {};
  var downloadingKeys = {};
  var returnFocus = null;

  var BUILTIN_PROMPTS = [
    {
      promptKey: "prompt_opening_review",
      title: "开篇质量复盘",
      description: "检查开篇承诺、冲突入口、人物目标和读者继续阅读的动力。",
      version: 1,
      builtin: true,
      category: "opening",
      content: "请从读者首次进入故事的视角检查开篇：明确主角当前处境、异常或目标，指出承诺是否具体，冲突是否尽早发生，并给出不改写正文的最小改进建议。"
    },
    {
      promptKey: "prompt_scene_polish",
      title: "场景表达润色",
      description: "在保留事件因果的前提下优化场景节奏、动作和感官表达。",
      version: 1,
      builtin: true,
      category: "scene",
      content: "请在不改变事件顺序、人物意图和事实信息的前提下润色场景。优先处理动作因果、空间关系、句式节奏和感官细节；列出关键改动理由，并保留原文可核对。"
    },
    {
      promptKey: "prompt_consistency_check",
      title: "设定一致性核对",
      description: "围绕人物、时间、地点、能力和物品状态发现前后矛盾。",
      version: 1,
      builtin: true,
      category: "review",
      content: "请核对人物目标与行动、已知信息来源、时间地点、能力资源、伤势、关系和物品状态。对每个问题引用依据，区分明确矛盾与风格偏好，提出最小修复建议。"
    }
  ];

  var CATEGORIES = [
    { id: "all", name: "全部提示词", icon: "bulb" },
    { id: "plot", name: "剧情推进", icon: "plot" },
    { id: "scene", name: "场景润色", icon: "scene" },
    { id: "character", name: "人设对白", icon: "character" },
    { id: "review", name: "设定质检", icon: "review" },
    { id: "opening", name: "开篇拆解", icon: "opening" },
    { id: "style", name: "风格技巧", icon: "style" },
    { id: "custom", name: "综合应用", icon: "custom" }
  ];

  function getMyPrompts() {
    try {
      var raw = localStorage.getItem("aiwriter.myPrompts");
      if (raw) {
        var parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (_) {}
    // Initialize with builtins
    saveMyPrompts(BUILTIN_PROMPTS);
    return BUILTIN_PROMPTS.slice();
  }

  function saveMyPrompts(list) {
    try {
      localStorage.setItem("aiwriter.myPrompts", JSON.stringify(list));
    } catch (_) {}
  }

  function isPromptInstalled(promptKey) {
    var my = getMyPrompts();
    return my.some(function (p) { return p.promptKey === promptKey; });
  }

  function getInstalledPrompt(promptKey) {
    var my = getMyPrompts();
    return my.find(function (p) { return p.promptKey === promptKey; }) || null;
  }

  function getAdminPromptsUrl() {
    var custom = localStorage.getItem("aiwriter.adminUrl") || localStorage.getItem("aiwriter.backendUrl");
    if (custom) {
      var clean = String(custom).replace(/\/$/, "");
      if (clean.endsWith(":8081")) clean = clean.replace(":8081", ":8080");
      return clean + "/admin/prompts";
    }
    return "http://199.7.140.15:8080/admin/prompts";
  }

  function openAdminConsole() {
    var url = getAdminPromptsUrl();
    if (window.__TAURI__ && window.__TAURI__.opener && typeof window.__TAURI__.opener.openUrl === "function") {
      window.__TAURI__.opener.openUrl(url).catch(function () { window.open(url, "_blank"); });
    } else {
      window.open(url, "_blank");
    }
  }

  function classifyPrompt(prompt) {
    var text = [prompt.promptKey, prompt.title, prompt.description].join(" ").toLowerCase();
    if (/开篇|开头|黄金三章|钩子|起承|hook|opening|intro/.test(text)) return "opening";
    if (/场景|环境|描写|空间|润色|sensory|scene|polish/.test(text)) return "scene";
    if (/剧情|大纲|转折|高潮|冲突|推进|节奏|plot|story|outline/.test(text)) return "plot";
    if (/人物|角色|人设|对白|台词|心理|情绪|character|dialogue/.test(text)) return "character";
    if (/设定|一致性|质检|核对|复盘|审查|矛盾|check|review|consistency/.test(text)) return "review";
    if (/文风|风格|语感|去ai味|腔调|节奏|style|tone/.test(text)) return "style";
    return "custom";
  }

  function getCategoryName(id) {
    var match = CATEGORIES.find(function (c) { return c.id === id; });
    return match ? match.name : "综合应用";
  }

  function getCategorySvg(icon) {
    switch (icon) {
      case "plot":
        return '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-3 3"/></svg>';
      case "scene":
        return '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z"/></svg>';
      case "character":
        return '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="5"/><path d="M20 21a8 8 0 0 0-16 0"/></svg>';
      case "review":
        return '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></svg>';
      case "opening":
        return '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"/></svg>';
      case "style":
        return '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.24 12.24a6 6 0 0 0-8.49-8.49L5 10.5V19h8.5z"/><line x1="16" y1="8" x2="2" y2="22"/><line x1="17.5" y1="15" x2="9" y2="15"/></svg>';
      case "custom":
        return '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="3" rx="2"/><path d="M3 9h18"/><path d="M9 21V9"/></svg>';
      case "bulb":
      default:
        return '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/></svg>';
    }
  }

  function getDownloadSvg() {
    return '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>';
  }

  function getCheckSvg() {
    return '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>';
  }

  function getSyncSvg() {
    return '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 21h5v-5"/></svg>';
  }

  function bridgeInvoke(command, args) {
    var bridge = window.__AIWRITER_BACKEND__;
    if (!bridge || typeof bridge.invoke !== "function") {
      return Promise.reject(new Error("提示词桥接服务尚未就绪，请稍后重试"));
    }
    return bridge.invoke(command, args || {});
  }

  function escapeHtml(str) {
    if (str === null || str === undefined) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function copyTextToClipboard(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      return navigator.clipboard.writeText(text);
    }
    return new Promise(function (resolve, reject) {
      try {
        var textarea = document.createElement("textarea");
        textarea.value = text;
        textarea.style.position = "fixed";
        textarea.style.top = "-9999px";
        textarea.style.left = "-9999px";
        document.body.appendChild(textarea);
        textarea.select();
        var success = document.execCommand("copy");
        textarea.remove();
        if (success) resolve();
        else reject(new Error("复制失败，请手动选择内容"));
      } catch (err) {
        reject(err);
      }
    });
  }

  function showToast(message, actionLabel, actionCallback) {
    var existing = document.querySelector(".plaza-toast");
    if (existing) existing.remove();

    var toast = document.createElement("div");
    toast.className = "plaza-toast";
    toast.textContent = message;

    if (actionLabel && actionCallback) {
      var btn = document.createElement("button");
      btn.textContent = actionLabel;
      btn.addEventListener("click", function () {
        toast.remove();
        actionCallback();
      });
      toast.appendChild(btn);
    }

    document.body.appendChild(toast);
    setTimeout(function () { if (toast.parentNode) toast.remove(); }, 3500);
  }

  function setupDOM() {
    if (rootOverlay) return;

    rootOverlay = document.createElement("div");
    rootOverlay.id = "prompt-plaza-root";
    rootOverlay.className = "plaza-overlay";
    rootOverlay.hidden = true;

    rootOverlay.innerHTML =
      '<div class="plaza">' +
        '<header class="plaza-head">' +
          '<button type="button" class="plaza-btn plaza-head__back" id="prompt-plaza-back" title="返回写作工作台 (Esc)">' +
            '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>' +
            '返回' +
          '</button>' +
          '<div class="plaza-viewtabs" id="prompt-plaza-tabs">' +
            '<button type="button" class="plaza-viewtabs__tab is-on" data-tab="local">我的</button>' +
            '<button type="button" class="plaza-viewtabs__tab" data-tab="online">在线广场</button>' +
          '</div>' +
          '<div class="plaza-head__actions" id="prompt-plaza-head-actions">' +
            // Populated dynamically depending on activeTab
          '</div>' +
        '</header>' +
        '<div class="plaza-body" id="prompt-plaza-body">' +
          // Dynamic view: 「我的」or「在线广场」
        '</div>' +
      '</div>' +
      // Detail Layer Modal
      '<div class="plaza-edit-layer" id="prompt-detail-layer" hidden role="dialog" aria-modal="true">' +
        '<div class="plaza-edit">' +
          '<header class="plaza-edit__head">' +
            '<div>' +
              '<div class="plaza-edit__title" id="prompt-detail-title">提示词详情</div>' +
              '<div class="plaza-edit__sub" id="prompt-detail-sub">标识: - · 版本: v1</div>' +
            '</div>' +
            '<button type="button" class="plaza-iconbtn plaza-edit__close" id="prompt-detail-close" aria-label="关闭">✕</button>' +
          '</header>' +
          '<div class="plaza-edit__body">' +
            '<div class="plaza-view__guide">' +
              '<div class="plaza-view__guidetitle">使用指引</div>' +
              '<ol class="plaza-view__guidesteps">' +
                '<li>可在普通对话中直接生效，引导模型按特定方法推进或润色。</li>' +
                '<li>点击「复制提示词」可将正文复制到剪贴板，用于正文润色或自定义工作流。</li>' +
                '<li>提示词直连云端管理后台（/admin/prompts），实时保持版本更新。</li>' +
              '</ol>' +
              '<div class="plaza-view__guidenote" id="prompt-detail-desc"></div>' +
            '</div>' +
            '<div class="plaza-edit__field">' +
              '<span class="plaza-edit__label">提示词模板正文</span>' +
              '<div class="plaza-view__prompt">' +
                '<pre><code id="prompt-detail-content">正在加载提示词正文…</code></pre>' +
              '</div>' +
            '</div>' +
          '</div>' +
          '<footer class="plaza-edit__foot" id="prompt-detail-foot">' +
            '<div class="plaza-edit__error" id="prompt-detail-feedback" style="display:none"></div>' +
            '<button type="button" class="plaza-btn" id="prompt-detail-admin">在管理端查看</button>' +
            '<button type="button" class="plaza-btn" id="prompt-detail-copy">复制提示词</button>' +
            '<button type="button" class="plaza-btn plaza-btn--primary" id="prompt-detail-primary">应用到普通对话</button>' +
          '</footer>' +
        '</div>' +
      '</div>' +
      // Create Custom Prompt Modal
      '<div class="plaza-edit-layer" id="prompt-create-layer" hidden role="dialog" aria-modal="true">' +
        '<div class="plaza-edit">' +
          '<header class="plaza-edit__head">' +
            '<div class="plaza-edit__title">新建自定义提示词</div>' +
            '<button type="button" class="plaza-iconbtn plaza-edit__close" id="prompt-create-close" aria-label="关闭">✕</button>' +
          '</header>' +
          '<div class="plaza-edit__body">' +
            '<div class="plaza-edit__field">' +
              '<span class="plaza-edit__label">名称</span>' +
              '<input type="text" class="plaza-search__input" id="prompt-create-title" style="width:100%;height:36px;border:1px solid var(--c-border-2);border-radius:6px;padding:0 10px;" placeholder="如：快节奏情节冲突推进" />' +
            '</div>' +
            '<div class="plaza-edit__field" style="margin-top:10px;">' +
              '<span class="plaza-edit__label">标识 Key (英文/下划线)</span>' +
              '<input type="text" class="plaza-search__input" id="prompt-create-key" style="width:100%;height:36px;border:1px solid var(--c-border-2);border-radius:6px;padding:0 10px;" placeholder="如：fast_paced_conflict" />' +
            '</div>' +
            '<div class="plaza-edit__field" style="margin-top:10px;">' +
              '<span class="plaza-edit__label">一句话描述</span>' +
              '<input type="text" class="plaza-search__input" id="prompt-create-desc" style="width:100%;height:36px;border:1px solid var(--c-border-2);border-radius:6px;padding:0 10px;" placeholder="一句话说清用途，会显示在卡片上" />' +
            '</div>' +
            '<div class="plaza-edit__field" style="margin-top:10px;">' +
              '<span class="plaza-edit__label">提示词模板正文</span>' +
              '<textarea id="prompt-create-content" style="width:100%;min-height:160px;border:1px solid var(--c-border-2);border-radius:6px;padding:10px;font-family:inherit;font-size:13px;" placeholder="写清什么时候使用，以及希望 AI 怎样执行任务…"></textarea>' +
            '</div>' +
          '</div>' +
          '<footer class="plaza-edit__foot">' +
            '<button type="button" class="plaza-btn" id="prompt-create-cancel">取消</button>' +
            '<button type="button" class="plaza-btn plaza-btn--primary" id="prompt-create-save">保存到我的</button>' +
          '</footer>' +
        '</div>' +
      '</div>';

    document.body.appendChild(rootOverlay);

    detailLayer = document.getElementById("prompt-detail-layer");
    editModalLayer = document.getElementById("prompt-create-layer");

    // Back button
    document.getElementById("prompt-plaza-back").addEventListener("click", closePlaza);

    // Viewtabs click (我的 vs 在线广场)
    var tabsContainer = document.getElementById("prompt-plaza-tabs");
    tabsContainer.addEventListener("click", function (e) {
      var tabBtn = e.target.closest(".plaza-viewtabs__tab");
      if (!tabBtn) return;
      tabsContainer.querySelectorAll(".plaza-viewtabs__tab").forEach(function (t) { t.classList.remove("is-on"); });
      tabBtn.classList.add("is-on");
      switchTab(tabBtn.dataset.tab || "local");
    });

    // Detail close
    document.getElementById("prompt-detail-close").addEventListener("click", closeDetail);
    detailLayer.addEventListener("click", function (e) {
      if (e.target === detailLayer) closeDetail();
    });

    // Detail Admin button
    document.getElementById("prompt-detail-admin").addEventListener("click", openAdminConsole);

    // Detail Copy button
    document.getElementById("prompt-detail-copy").addEventListener("click", function () {
      var contentNode = document.getElementById("prompt-detail-content");
      var text = contentNode ? contentNode.textContent : "";
      copyTextToClipboard(text).then(function () {
        showDetailFeedback("提示词正文已复制到剪贴板", false);
      }).catch(function (err) {
        showDetailFeedback(err && err.message ? err.message : "复制失败", true);
      });
    });

    // Create Modal handlers
    document.getElementById("prompt-create-close").addEventListener("click", function () { editModalLayer.hidden = true; });
    document.getElementById("prompt-create-cancel").addEventListener("click", function () { editModalLayer.hidden = true; });
    document.getElementById("prompt-create-save").addEventListener("click", saveCustomPrompt);
    editModalLayer.addEventListener("click", function (e) {
      if (e.target === editModalLayer) editModalLayer.hidden = true;
    });

    // Keydown Esc listener
    window.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && rootOverlay && !rootOverlay.hidden) {
        if (editModalLayer && !editModalLayer.hidden) {
          editModalLayer.hidden = true;
        } else if (detailLayer && !detailLayer.hidden) {
          closeDetail();
        } else {
          closePlaza();
        }
      }
    });
  }

  function switchTab(tab) {
    activeTab = tab;
    renderHeadActions();
    if (tab === "local") {
      renderLocalView();
    } else {
      renderOnlineView();
    }
  }

  function renderHeadActions() {
    var container = document.getElementById("prompt-plaza-head-actions");
    if (!container) return;

    if (activeTab === "local") {
      container.innerHTML =
        '<div class="plaza-search">' +
          '<svg class="plaza-search__icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>' +
          '<input type="search" class="plaza-search__input" id="prompt-local-search" placeholder="搜索我的提示词…" value="' + escapeHtml(searchQuery) + '" autocomplete="off" />' +
        '</div>' +
        '<button type="button" class="plaza-btn plaza-btn--primary" id="prompt-plaza-btn-create" title="新建自定义提示词">' +
          '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>' +
          '新建' +
        '</button>' +
        '<button type="button" class="plaza-btn" id="prompt-plaza-head-admin" title="管理后台 (/admin/prompts)">' +
          '管理端配置' +
        '</button>';

      var searchInput = document.getElementById("prompt-local-search");
      if (searchInput) {
        searchInput.addEventListener("input", function (e) {
          searchQuery = e.target.value.trim().toLowerCase();
          renderLocalCards();
        });
      }

      var createBtn = document.getElementById("prompt-plaza-btn-create");
      if (createBtn) {
        createBtn.addEventListener("click", function () {
          editModalLayer.hidden = false;
          var titleInp = document.getElementById("prompt-create-title");
          if (titleInp) titleInp.focus();
        });
      }

      var adminBtn = document.getElementById("prompt-plaza-head-admin");
      if (adminBtn) adminBtn.addEventListener("click", openAdminConsole);

    } else {
      container.innerHTML =
        '<div class="plaza-search">' +
          '<svg class="plaza-search__icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>' +
          '<input type="search" class="plaza-search__input" id="prompt-online-search" placeholder="搜索在线提示词…" value="' + escapeHtml(onlineSearchQuery) + '" autocomplete="off" />' +
        '</div>' +
        '<button type="button" class="plaza-btn" id="prompt-online-refresh" title="刷新在线广场">' +
          '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 21h5v-5"/></svg>' +
          '刷新' +
        '</button>' +
        '<button type="button" class="plaza-btn plaza-btn--primary" id="prompt-online-admin" title="在管理端配置提示词 (/admin/prompts)">' +
          '管理端配置' +
        '</button>';

      var searchInp = document.getElementById("prompt-online-search");
      if (searchInp) {
        searchInp.addEventListener("input", function (e) {
          onlineSearchQuery = e.target.value.trim().toLowerCase();
          renderOnlineCards();
        });
      }

      var refreshBtn = document.getElementById("prompt-online-refresh");
      if (refreshBtn) {
        refreshBtn.addEventListener("click", function () {
          loadOnlinePrompts();
        });
      }

      var adminBtn2 = document.getElementById("prompt-online-admin");
      if (adminBtn2) adminBtn2.addEventListener("click", openAdminConsole);
    }
  }

  // --------------------------------------------------------------------------
  // 「我的」界面 (Local View)
  // --------------------------------------------------------------------------
  function renderLocalView() {
    var body = document.getElementById("prompt-plaza-body");
    if (!body) return;

    body.innerHTML =
      '<aside class="plaza-nav">' +
        '<div class="plaza-nav__group" style="display:none">' +
          '<div class="plaza-nav__caption">我的分类</div>' +
          '<div id="prompt-local-nav-list"></div>' +
        '</div>' +
        '<div class="plaza-nav__group">' +
          '<div class="plaza-nav__caption">在线广场</div>' +
          '<button type="button" class="plaza-nav__item" id="prompt-goto-online">' +
            getCategorySvg("bulb") +
            '<span>去在线广场挑选</span>' +
          '</button>' +
        '</div>' +
      '</aside>' +
      '<main class="plaza-main">' +
        '<div class="plaza-intro" id="prompt-plaza-intro">' +
          '<div class="plaza-intro__title">三句话看懂角色广场</div>' +
          '<ol class="plaza-intro__list">' +
            '<li>「我的」汇总了你已安装和自定义的提示词，在写作普通对话中可一键选用。</li>' +
            '<li>前往「在线广场」可下载云端精选、高热度的写作方法与质检提示词。</li>' +
            '<li>所有提示词直连管理端「/admin/prompts」，支持团队统一配置分发。</li>' +
          '</ol>' +
          '<button type="button" class="plaza-iconbtn plaza-intro__close" id="prompt-plaza-intro-close" aria-label="关闭">✕</button>' +
        '</div>' +
        '<div class="plaza-toolrow">' +
          '<span class="plaza-toolrow__count" id="prompt-local-total-count">共 0 个提示词</span>' +
          '<div class="plaza-chips" id="prompt-local-chips">' +
            '<button type="button" class="plaza-chips__chip is-on" data-chip="all">全部</button>' +
            '<button type="button" class="plaza-chips__chip" data-chip="builtin">系统官方</button>' +
            '<button type="button" class="plaza-chips__chip" data-chip="downloaded">我下载的</button>' +
            '<button type="button" class="plaza-chips__chip" data-chip="custom">我创建的</button>' +
          '</div>' +
        '</div>' +
        '<div class="plaza-grid" id="prompt-local-grid"></div>' +
      '</main>';

    // Check intro preference
    if (localStorage.getItem("aiwriter.promptPlaza.hideIntro") === "1") {
      var intro = document.getElementById("prompt-plaza-intro");
      if (intro) intro.style.display = "none";
    }

    var introClose = document.getElementById("prompt-plaza-intro-close");
    if (introClose) {
      introClose.addEventListener("click", function () {
        var intro = document.getElementById("prompt-plaza-intro");
        if (intro) intro.style.display = "none";
        localStorage.setItem("aiwriter.promptPlaza.hideIntro", "1");
      });
    }

    var gotoOnline = document.getElementById("prompt-goto-online");
    if (gotoOnline) {
      gotoOnline.addEventListener("click", function () {
        var onlineTabBtn = document.querySelector('.plaza-viewtabs__tab[data-tab="online"]');
        if (onlineTabBtn) onlineTabBtn.click();
      });
    }

    var chips = document.getElementById("prompt-local-chips");
    if (chips) {
      chips.addEventListener("click", function (e) {
        var btn = e.target.closest(".plaza-chips__chip");
        if (!btn) return;
        chips.querySelectorAll(".plaza-chips__chip").forEach(function (b) { b.classList.remove("is-on"); });
        btn.classList.add("is-on");
        activeChip = btn.dataset.chip || "all";
        renderLocalCards();
      });
    }

    renderLocalNav();
    renderLocalCards();
  }

  function renderLocalNav() {
    var navContainer = document.getElementById("prompt-local-nav-list");
    if (!navContainer) return;

    var myPrompts = getMyPrompts();
    var counts = { all: myPrompts.length };
    CATEGORIES.forEach(function (c) { if (c.id !== "all") counts[c.id] = 0; });
    myPrompts.forEach(function (p) {
      var cat = p.category || classifyPrompt(p);
      if (counts[cat] !== undefined) counts[cat]++;
      else counts.custom = (counts.custom || 0) + 1;
    });

    navContainer.innerHTML = CATEGORIES.map(function (cat) {
      var isActive = activeCategory === cat.id;
      return (
        '<button type="button" class="plaza-nav__item' + (isActive ? " is-active" : "") + '" data-cat="' + cat.id + '">' +
          getCategorySvg(cat.icon) +
          '<span>' + escapeHtml(cat.name) + '</span>' +
          '<span class="plaza-nav__count">' + (counts[cat.id] || 0) + '</span>' +
        '</button>'
      );
    }).join("");

    navContainer.querySelectorAll(".plaza-nav__item").forEach(function (btn) {
      btn.addEventListener("click", function () {
        activeCategory = btn.dataset.cat || "all";
        renderLocalNav();
        renderLocalCards();
      });
    });
  }

  function renderLocalCards() {
    var grid = document.getElementById("prompt-local-grid");
    var countEl = document.getElementById("prompt-local-total-count");
    if (!grid) return;

    var myPrompts = getMyPrompts();
    var filtered = myPrompts.filter(function (p) {
      var cat = p.category || classifyPrompt(p);
      if (activeCategory !== "all" && cat !== activeCategory) return false;
      if (activeChip === "builtin" && !p.builtin) return false;
      if (activeChip === "downloaded" && (p.builtin || p.isCustom)) return false;
      if (activeChip === "custom" && !p.isCustom) return false;
      if (searchQuery) {
        var match = [p.title, p.promptKey, p.description, cat, getCategoryName(cat)].some(function (f) {
          return String(f || "").toLowerCase().indexOf(searchQuery) !== -1;
        });
        if (!match) return false;
      }
      return true;
    });

    if (countEl) {
      countEl.textContent = filtered.length === myPrompts.length
        ? "共 " + myPrompts.length + " 个提示词"
        : "筛选出 " + filtered.length + " 个 / 共 " + myPrompts.length + " 个提示词";
    }

    if (filtered.length === 0) {
      grid.innerHTML =
        '<div class="plaza-grid__empty">' +
          '<p>还没有匹配的提示词。</p>' +
          '<button type="button" class="plaza-btn plaza-btn--primary" id="prompt-empty-goto-online">前往「在线广场」挑选下载 →</button>' +
        '</div>';
      var emptyBtn = document.getElementById("prompt-empty-goto-online");
      if (emptyBtn) {
        emptyBtn.addEventListener("click", function () {
          var onlineTabBtn = document.querySelector('.plaza-viewtabs__tab[data-tab="online"]');
          if (onlineTabBtn) onlineTabBtn.click();
        });
      }
      return;
    }

    grid.innerHTML = filtered.map(function (prompt) {
      var cat = prompt.category || classifyPrompt(prompt);
      var catName = getCategoryName(cat);
      var isBuiltin = !!prompt.builtin;
      var badgeClass = isBuiltin ? "plaza-card__official" : "plaza-card__mine";
      var badgeText = isBuiltin ? "官方" : (prompt.isCustom ? "我的自创" : "已下载");
      var versionText = "v" + (prompt.version || 1);

      return (
        '<div class="plaza-card" data-key="' + escapeHtml(prompt.promptKey) + '">' +
          '<span class="' + badgeClass + '">' + badgeText + '</span>' +
          '<div class="plaza-card__top">' +
            '<span class="plaza-card__icon">' + getCategorySvg(cat) + '</span>' +
            '<span class="plaza-card__name" title="' + escapeHtml(prompt.title) + '">' + escapeHtml(prompt.title) + '</span>' +
          '</div>' +
          '<div class="plaza-card__meta">' +
            '<span class="plaza-card__badge badge--primary">' + escapeHtml(prompt.promptKey) + '</span>' +
            '<span class="plaza-card__badge badge--support">' + escapeHtml(catName) + '</span>' +
            '<span class="plaza-card__badge">' + versionText + '</span>' +
          '</div>' +
          '<div class="plaza-card__desc" title="' + escapeHtml(prompt.description) + '">' +
            escapeHtml(prompt.description || "暂无描述说明") +
          '</div>' +
          '<div class="plaza-card__hoveracts">' +
            '<button type="button" class="plaza-act plaza-act--apply" data-action="apply" data-key="' + escapeHtml(prompt.promptKey) + '">应用到对话</button>' +
            '<button type="button" class="plaza-act" data-action="copy" data-key="' + escapeHtml(prompt.promptKey) + '">复制</button>' +
            (!isBuiltin ? '<button type="button" class="plaza-act plaza-act--danger" data-action="delete" data-key="' + escapeHtml(prompt.promptKey) + '">删除</button>' : '') +
            '<button type="button" class="plaza-act" data-action="detail" data-key="' + escapeHtml(prompt.promptKey) + '">全文</button>' +
          '</div>' +
        '</div>'
      );
    }).join("");

    grid.querySelectorAll(".plaza-card").forEach(function (card) {
      var key = card.dataset.key;
      var prompt = myPrompts.find(function (p) { return p.promptKey === key; });
      if (!prompt) return;

      card.addEventListener("click", function (e) {
        var actBtn = e.target.closest(".plaza-act");
        if (actBtn) {
          e.stopPropagation();
          var action = actBtn.dataset.action;
          if (action === "apply") {
            applyPrompt(prompt);
          } else if (action === "copy") {
            copyTextToClipboard(prompt.content || prompt.description || "").then(function () {
              actBtn.textContent = "已复制 ✓";
              setTimeout(function () { actBtn.textContent = "复制"; }, 1500);
            });
          } else if (action === "delete") {
            deleteMyPrompt(prompt.promptKey);
          } else {
            openDetail(prompt, "local");
          }
        } else {
          openDetail(prompt, "local");
        }
      });
    });
  }

  function deleteMyPrompt(promptKey) {
    if (!confirm("确定要从「我的」中移除此提示词吗？")) return;
    var list = getMyPrompts().filter(function (p) { return p.promptKey !== promptKey; });
    saveMyPrompts(list);
    showToast("已从「我的」移除");
    renderLocalNav();
    renderLocalCards();
  }

  function saveCustomPrompt() {
    var titleInp = document.getElementById("prompt-create-title");
    var keyInp = document.getElementById("prompt-create-key");
    var descInp = document.getElementById("prompt-create-desc");
    var contentInp = document.getElementById("prompt-create-content");

    var title = titleInp ? titleInp.value.trim() : "";
    var key = keyInp ? keyInp.value.trim().toLowerCase().replace(/[^a-z0-9_]/g, "_") : "";
    var desc = descInp ? descInp.value.trim() : "";
    var content = contentInp ? contentInp.value.trim() : "";

    if (!title) { alert("请填写提示词名称"); return; }
    if (!key) key = "custom_" + Date.now();
    if (!content) { alert("请填写提示词模板正文"); return; }

    var myPrompts = getMyPrompts();
    var exists = myPrompts.findIndex(function (p) { return p.promptKey === key; });
    var item = {
      promptKey: key,
      title: title,
      description: desc,
      version: 1,
      builtin: false,
      isCustom: true,
      category: classifyPrompt({ promptKey: key, title: title, description: desc }),
      content: content
    };

    if (exists >= 0) {
      myPrompts[exists] = item;
    } else {
      myPrompts.unshift(item);
    }

    saveMyPrompts(myPrompts);
    editModalLayer.hidden = true;
    showToast("已成功保存到「我的」");
    renderLocalNav();
    renderLocalCards();

    // Reset inputs
    if (titleInp) titleInp.value = "";
    if (keyInp) keyInp.value = "";
    if (descInp) descInp.value = "";
    if (contentInp) contentInp.value = "";
  }

  // --------------------------------------------------------------------------
  // 「在线广场」界面 (Online Hub View) & 「下载」按钮
  // --------------------------------------------------------------------------
  function renderOnlineView() {
    var body = document.getElementById("prompt-plaza-body");
    if (!body) return;

    body.innerHTML =
      '<div class="hub">' +
        '<div class="hub-toolbar">' +
          '<div class="hub-sorts" id="prompt-online-sorts">' +
            '<button type="button" class="hub-sort is-on" data-sort="featured">精选</button>' +
            '<button type="button" class="hub-sort" data-sort="hot">热门榜</button>' +
            '<button type="button" class="hub-sort" data-sort="fresh">最新</button>' +
            '<button type="button" class="hub-sort" data-sort="all">全部</button>' +
          '</div>' +
          '<select class="plaza-select" id="prompt-online-category-select" style="display:none">' +
            '<option value="all">全部类型</option>' +
            '<option value="plot">剧情推进</option>' +
            '<option value="scene">场景润色</option>' +
            '<option value="character">人设对白</option>' +
            '<option value="review">设定质检</option>' +
            '<option value="opening">开篇拆解</option>' +
            '<option value="style">风格技巧</option>' +
            '<option value="custom">综合应用</option>' +
          '</select>' +
          '<span style="font-size:12px;color:var(--c-text-muted);margin-left:auto;" id="prompt-online-count"></span>' +
        '</div>' +
        '<div class="hub-list" id="prompt-online-list">' +
          '<div class="plaza-grid__empty">正在从云端读取已发布的角色广场目录…</div>' +
        '</div>' +
      '</div>';

    var sorts = document.getElementById("prompt-online-sorts");
    if (sorts) {
      sorts.addEventListener("click", function (e) {
        var btn = e.target.closest(".hub-sort");
        if (!btn) return;
        sorts.querySelectorAll(".hub-sort").forEach(function (b) { b.classList.remove("is-on"); });
        btn.classList.add("is-on");
        onlineSort = btn.dataset.sort || "featured";
        renderOnlineCards();
      });
    }

    var sel = document.getElementById("prompt-online-category-select");
    if (sel) {
      sel.value = onlineType;
      sel.addEventListener("change", function (e) {
        onlineType = e.target.value;
        renderOnlineCards();
      });
    }

    loadOnlinePrompts();
  }

  async function loadOnlinePrompts() {
    var listContainer = document.getElementById("prompt-online-list");
    if (listContainer) {
      listContainer.innerHTML = '<div class="plaza-grid__empty">正在从云端读取提示词列表…</div>';
    }

    try {
      var result = await bridgeInvoke("prompt_list");
      var items = Array.isArray(result) ? result.filter(function (it) { return it && it.promptKey; }) : [];
      if (items.length > 0) {
        onlinePrompts = items.map(function (it, idx) {
          return {
            promptKey: it.promptKey,
            title: it.title || it.promptKey,
            description: it.description || "",
            version: it.version || 1,
            builtin: it.builtin !== false,
            category: classifyPrompt(it),
            rank: idx + 1
          };
        });
      } else {
        onlinePrompts = BUILTIN_PROMPTS.map(function (b, idx) {
          return Object.assign({}, b, { rank: idx + 1 });
        });
      }
      renderOnlineCards();
    } catch (err) {
      onlinePrompts = BUILTIN_PROMPTS.map(function (b, idx) {
        return Object.assign({}, b, { rank: idx + 1 });
      });
      renderOnlineCards();
    }
  }

  function renderOnlineCards() {
    var list = document.getElementById("prompt-online-list");
    var countEl = document.getElementById("prompt-online-count");
    if (!list) return;

    var filtered = onlinePrompts.filter(function (p) {
      var cat = p.category || classifyPrompt(p);
      if (onlineType !== "all" && cat !== onlineType) return false;
      if (onlineSearchQuery) {
        var match = [p.title, p.promptKey, p.description, cat, getCategoryName(cat)].some(function (f) {
          return String(f || "").toLowerCase().indexOf(onlineSearchQuery) !== -1;
        });
        if (!match) return false;
      }
      return true;
    });

    if (countEl) {
      countEl.textContent = "在线共 " + onlinePrompts.length + " 个 · 显示 " + filtered.length + " 个";
    }

    if (filtered.length === 0) {
      list.innerHTML = '<div class="plaza-grid__empty">未找到匹配的在线提示词，可重置搜索或选择全部类型。</div>';
      return;
    }

    list.innerHTML = filtered.map(function (prompt, idx) {
      var cat = prompt.category || classifyPrompt(prompt);
      var catName = getCategoryName(cat);
      var installed = getInstalledPrompt(prompt.promptKey);
      var isInstalled = !!installed;
      var isUpdatable = installed && (prompt.version > (installed.version || 1));
      var isDownloading = !!downloadingKeys[prompt.promptKey];

      var rankHtml = '<span class="hub-rank hub-rank--' + (idx + 1) + '">' + (idx + 1) + '</span>';

      var dlBtnHtml = "";
      if (isDownloading) {
        dlBtnHtml = '<button type="button" class="plaza-btn plaza-btn--primary" disabled><span style="display:inline-block;animation:mz-spin 1s linear infinite;">⏳</span> 下载中…</button>';
      } else if (isUpdatable) {
        dlBtnHtml = '<button type="button" class="plaza-btn hub-btn-upd" data-action="download" data-key="' + escapeHtml(prompt.promptKey) + '">' + getSyncSvg() + '可更新</button>';
      } else if (isInstalled) {
        dlBtnHtml = '<button type="button" class="plaza-btn" disabled title="已在「我的」中">' + getCheckSvg() + '已安装</button>';
      } else {
        dlBtnHtml = '<button type="button" class="plaza-btn plaza-btn--primary" data-action="download" data-key="' + escapeHtml(prompt.promptKey) + '">' + getDownloadSvg() + '下载</button>';
      }

      return (
        '<div class="hub-cardrow" data-key="' + escapeHtml(prompt.promptKey) + '">' +
          rankHtml +
          '<div class="hub-cmain">' +
            '<div class="hub-crow1">' +
              '<span class="hub-cname">' + escapeHtml(prompt.title) + '</span>' +
              '<span class="plaza-card__badge badge--primary">' + escapeHtml(prompt.promptKey) + '</span>' +
              '<span class="plaza-card__badge badge--support">' + escapeHtml(catName) + '</span>' +
              '<span class="plaza-card__badge">v' + (prompt.version || 1) + '</span>' +
            '</div>' +
            '<div class="hub-cdesc" title="' + escapeHtml(prompt.description) + '">' +
              escapeHtml(prompt.description || "暂无描述") +
            '</div>' +
          '</div>' +
          '<div class="hub-cstats">' +
            '<span style="color:var(--c-accent);font-weight:600;">官方认证</span>' +
            '<span>' + (prompt.builtin ? '系统内置' : '云端共享') + '</span>' +
          '</div>' +
          '<div class="hub-cact">' +
            dlBtnHtml +
          '</div>' +
        '</div>'
      );
    }).join("");

    list.querySelectorAll(".hub-cardrow").forEach(function (row) {
      var key = row.dataset.key;
      var prompt = onlinePrompts.find(function (p) { return p.promptKey === key; });
      if (!prompt) return;

      row.addEventListener("click", function (e) {
        var dlBtn = e.target.closest('[data-action="download"]');
        if (dlBtn) {
          e.stopPropagation();
          downloadPrompt(prompt);
        } else {
          openDetail(prompt, "online");
        }
      });
    });
  }

  async function downloadPrompt(prompt) {
    if (downloadingKeys[prompt.promptKey]) return;
    downloadingKeys[prompt.promptKey] = true;
    renderOnlineCards();

    try {
      var detail = await fetchPromptDetail(prompt.promptKey);
      var my = getMyPrompts();
      var idx = my.findIndex(function (p) { return p.promptKey === prompt.promptKey; });

      var downloadedItem = {
        promptKey: prompt.promptKey,
        title: prompt.title || (detail && detail.title) || prompt.promptKey,
        description: prompt.description || (detail && detail.description) || "",
        version: (detail && detail.version) || prompt.version || 1,
        builtin: prompt.builtin,
        isCustom: false,
        category: prompt.category || classifyPrompt(prompt),
        content: (detail && detail.content) || prompt.content || ""
      };

      if (idx >= 0) {
        my[idx] = downloadedItem;
      } else {
        my.push(downloadedItem);
      }

      saveMyPrompts(my);
      delete downloadingKeys[prompt.promptKey];
      renderOnlineCards();

      showToast("已下载「" + prompt.title + "」到「我的」，在写作中随心使用", "去查看", function () {
        var localTabBtn = document.querySelector('.plaza-viewtabs__tab[data-tab="local"]');
        if (localTabBtn) localTabBtn.click();
      });
    } catch (err) {
      delete downloadingKeys[prompt.promptKey];
      renderOnlineCards();
      showToast("下载失败: " + (err && err.message ? err.message : "网络错误"));
    }
  }

  // --------------------------------------------------------------------------
  // Detail Modal & Actions
  // --------------------------------------------------------------------------
  async function fetchPromptDetail(promptKey) {
    if (detailCache[promptKey] && detailCache[promptKey].content) {
      return detailCache[promptKey];
    }
    // Check local installed
    var local = getInstalledPrompt(promptKey);
    if (local && local.content) {
      detailCache[promptKey] = local;
      return local;
    }
    // Check fallback
    var fallback = BUILTIN_PROMPTS.find(function (b) { return b.promptKey === promptKey; });
    try {
      var detail = await bridgeInvoke("prompt_detail", { promptKey: promptKey });
      if (detail && detail.content) {
        detailCache[promptKey] = detail;
        return detail;
      }
    } catch (err) {
      if (fallback && fallback.content) {
        detailCache[promptKey] = fallback;
        return fallback;
      }
      throw err;
    }
    if (fallback && fallback.content) {
      detailCache[promptKey] = fallback;
      return fallback;
    }
    return { promptKey: promptKey, title: promptKey, version: 1, content: "" };
  }

  async function openDetail(prompt, source) {
    selectedPromptKey = prompt.promptKey;
    selectedPromptSource = source || "local";

    var titleNode = document.getElementById("prompt-detail-title");
    var subNode = document.getElementById("prompt-detail-sub");
    var descNode = document.getElementById("prompt-detail-desc");
    var contentNode = document.getElementById("prompt-detail-content");
    var primaryBtn = document.getElementById("prompt-detail-primary");

    if (titleNode) titleNode.textContent = prompt.title || prompt.promptKey;
    if (subNode) subNode.textContent = "标识: " + prompt.promptKey + " · 版本: v" + (prompt.version || 1) + " · 状态: 已发布";
    if (descNode) descNode.textContent = "一句话说明: " + (prompt.description || "暂无描述");
    if (contentNode) contentNode.textContent = prompt.content || "正在从云端加载提示词模板正文…";

    updateDetailPrimaryButton(prompt, source);
    detailLayer.hidden = false;

    try {
      var detail = await fetchPromptDetail(prompt.promptKey);
      if (selectedPromptKey !== prompt.promptKey) return;
      if (subNode) subNode.textContent = "标识: " + prompt.promptKey + " · 版本: v" + (detail.version || prompt.version || 1) + " · 已连通管理端";
      if (contentNode) contentNode.textContent = detail.content || prompt.content || "（正文为空）";
      updateDetailPrimaryButton(prompt, source, detail);
    } catch (err) {
      if (selectedPromptKey !== prompt.promptKey) return;
      if (contentNode) {
        contentNode.textContent = prompt.content || ("正文加载失败: " + (err && err.message ? err.message : "网络错误"));
      }
    }
  }

  function updateDetailPrimaryButton(prompt, source, detail) {
    var btn = document.getElementById("prompt-detail-primary");
    if (!btn) return;

    var installed = isPromptInstalled(prompt.promptKey);

    if (source === "online" && !installed) {
      btn.textContent = "下载到「我的」";
      btn.onclick = async function () {
        btn.disabled = true;
        btn.textContent = "下载中…";
        await downloadPrompt(prompt);
        btn.disabled = false;
        btn.textContent = "应用到普通对话";
        btn.onclick = function () { applyPrompt(prompt, detail); };
      };
    } else {
      btn.textContent = "应用到普通对话";
      btn.disabled = false;
      btn.onclick = function () {
        applyPrompt(prompt, detail);
      };
    }
  }

  function applyPrompt(prompt, detail) {
    var key = prompt.promptKey || (detail && detail.promptKey) || "";
    var title = prompt.title || (detail && detail.title) || key;
    var content = (detail && detail.content) || prompt.content || "";
    var desc = prompt.description || (detail && detail.description) || "";

    localStorage.setItem("aiwriter.chatPrompt.current", key);
    localStorage.setItem("aiwriter.chatPrompt.title", title);

    window.dispatchEvent(new CustomEvent("aiwriter:insert-prompt", {
      detail: {
        promptKey: key,
        title: title,
        description: desc,
        content: content
      }
    }));

    // Fill chatbox textarea if present
    var chatInput = document.querySelector(".dock__textarea, textarea.composer, .chatbox textarea, textarea");
    if (chatInput && content && !chatInput.value.trim()) {
      chatInput.value = content;
      chatInput.dispatchEvent(new Event("input", { bubbles: true }));
      chatInput.focus();
    }

    closeDetail();
    closePlaza();
    showToast("已应用提示词「" + title + "」到普通对话");
  }

  function showDetailFeedback(msg, isError) {
    var fb = document.getElementById("prompt-detail-feedback");
    if (!fb) return;
    fb.textContent = msg;
    fb.className = "plaza-edit__error" + (isError ? " is-err" : "");
    fb.style.display = "block";
    setTimeout(function () { if (fb) fb.style.display = "none"; }, 3000);
  }

  function closeDetail() {
    if (detailLayer) detailLayer.hidden = true;
    selectedPromptKey = null;
  }

  function openPlaza() {
    setupDOM();
    if (rootOverlay && !document.body.contains(rootOverlay)) {
      document.body.appendChild(rootOverlay);
    }
    returnFocus = document.activeElement;
    rootOverlay.hidden = false;
    switchTab("local");
  }

  function closePlaza() {
    if (rootOverlay) rootOverlay.hidden = true;
    closeDetail();
    if (editModalLayer) editModalLayer.hidden = true;
    if (returnFocus && document.contains(returnFocus) && typeof returnFocus.focus === "function") {
      try { returnFocus.focus(); } catch (_) {}
    }
    returnFocus = null;
  }

  // Global exports & event binding
  window.addEventListener("aiwriter:open-prompt-plaza", openPlaza);
  window.AiWriterPromptPlaza = {
    open: openPlaza,
    close: closePlaza,
    switchTab: switchTab
  };

  if (document.readyState === "complete" || document.readyState === "interactive") {
    setupDOM();
  } else {
    document.addEventListener("DOMContentLoaded", setupDOM);
  }
})();
