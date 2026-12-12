if (typeof window !== "undefined" && window.__TRACE__) window.__TRACE__("PARAM_CONTROLS_START");
/**
 * AiWriter 模型参数选择器 (Conversation Parameter Selector)
 * 稳健版：无死循环、无布局抖动、完美契合 React 虚拟 DOM
 */
(function () {
  "use strict";

  var STORAGE_PREFIX = "aiwriter.generationParams.";
  var popover = null;
  var popoverAnchor = null;

  var PARAM_FIELDS = [
    {
      key: "temperature",
      name: "创意程度",
      protocol: "temperature",
      type: "float",
      min: 0,
      max: 2,
      step: 0.05,
      defaultHint: "默认",
      hint: "数值越高越具发散创意，越低越稳定严谨",
      group: "creative"
    },
    {
      key: "topP",
      name: "浮想程度",
      protocol: "top_p",
      type: "float",
      min: 0,
      max: 1,
      step: 0.05,
      defaultHint: "默认",
      hint: "核采样概率，限制候选词累计概率范围",
      group: "creative"
    },
    {
      key: "maxLength",
      name: "输出长度",
      protocol: "max_tokens",
      type: "int",
      min: 1,
      max: 131072,
      step: 64,
      defaultHint: "模型默认最大长度",
      hint: "单次生成最大 Token 长度，必须为正整数",
      group: "output"
    },
    {
      key: "stopSequences",
      name: "停笔暗号",
      protocol: "stop",
      type: "lines",
      defaultHint: "未设置",
      hint: "生成遇到指定文字时自动停止，每行一条序列，空行自动忽略",
      group: "output"
    },
    {
      key: "frequencyPenalty",
      name: "丰富语言",
      protocol: "frequency_penalty",
      type: "float",
      min: -2,
      max: 2,
      step: 0.1,
      defaultHint: "默认",
      hint: "降低字词重复频率，使词汇更丰富",
      group: "penalty"
    },
    {
      key: "presencePenalty",
      name: "拓宽剧情",
      protocol: "presence_penalty",
      type: "float",
      min: -2,
      max: 2,
      step: 0.1,
      defaultHint: "默认",
      hint: "鼓励引入新话题与新概念，拓宽剧情发展",
      group: "penalty"
    }
  ];

  function getActiveSessionId() {
    return String(window.__AIWRITER_CURRENT_SESSION_ID__ || "").trim();
  }

  function getStorageKey(sessionId) {
    var sid = sessionId != null ? String(sessionId).trim() : getActiveSessionId();
    return STORAGE_PREFIX + (sid || "_default_");
  }

  function validateValue(def, raw) {
    if (raw === undefined || raw === null || raw === "") return undefined;
    if (def.type === "float") {
      var num = parseFloat(raw);
      if (isNaN(num)) return undefined;
      var clamped = Math.max(def.min, Math.min(def.max, num));
      return Math.round(clamped * 1000) / 1000;
    }
    if (def.type === "int") {
      var intVal = parseInt(raw, 10);
      if (isNaN(intVal) || intVal < (def.min || 1)) return undefined;
      return Math.min(def.max || 131072, intVal);
    }
    if (def.type === "lines") {
      var lines = Array.isArray(raw)
        ? raw
        : String(raw).split(/\r?\n/);
      var cleaned = lines.map(function (line) { return String(line || "").trim(); }).filter(Boolean);
      return cleaned.length > 0 ? cleaned : undefined;
    }
    return undefined;
  }

  function loadParameters(sessionId) {
    var key = getStorageKey(sessionId);
    var raw = null;
    try {
      var stored = localStorage.getItem(key);
      if (stored) raw = JSON.parse(stored);
    } catch (_) {
      raw = null;
    }
    if (!raw || typeof raw !== "object") raw = {};

    var result = {};
    PARAM_FIELDS.forEach(function (def) {
      result[def.key] = validateValue(def, raw[def.key]);
    });
    return result;
  }

  function saveParameters(sessionId, params) {
    var key = getStorageKey(sessionId);
    var clean = {};
    var count = 0;
    PARAM_FIELDS.forEach(function (def) {
      var val = validateValue(def, params[def.key]);
      if (val !== undefined) {
        clean[def.key] = val;
        count++;
      }
    });

    if (count > 0) {
      localStorage.setItem(key, JSON.stringify(clean));
    } else {
      localStorage.removeItem(key);
    }

    updateBadgeCounts();
    if (popover && !popover.hidden) {
      refreshPopoverFields();
    }

    window.dispatchEvent(new CustomEvent("aiwriter:params-updated", {
      detail: { sessionId: sessionId || getActiveSessionId(), params: clean }
    }));
    return clean;
  }

  function countActiveParams(params) {
    if (!params) return 0;
    var count = 0;
    PARAM_FIELDS.forEach(function (def) {
      if (params[def.key] !== undefined) count++;
    });
    return count;
  }

  function modeChangesBlocked() {
    return !!document.querySelector(".dock__send--stop, .mdock__send--stop");
  }

  function createSvgIcon(name, width, height) {
    var ns = "http://www.w3.org/2000/svg";
    var svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("width", width || "14");
    svg.setAttribute("height", height || "14");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "1.8");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");

    if (name === "sliders") {
      var p1 = document.createElementNS(ns, "line");
      p1.setAttribute("x1", "4"); p1.setAttribute("y1", "21"); p1.setAttribute("x2", "4"); p1.setAttribute("y2", "14");
      var p2 = document.createElementNS(ns, "line");
      p2.setAttribute("x1", "4"); p2.setAttribute("y1", "10"); p2.setAttribute("x2", "4"); p2.setAttribute("y2", "3");
      var p3 = document.createElementNS(ns, "line");
      p3.setAttribute("x1", "12"); p3.setAttribute("y1", "21"); p3.setAttribute("x2", "12"); p3.setAttribute("y2", "12");
      var p4 = document.createElementNS(ns, "line");
      p4.setAttribute("x1", "12"); p4.setAttribute("y1", "8"); p4.setAttribute("x2", "12"); p4.setAttribute("y2", "3");
      var p5 = document.createElementNS(ns, "line");
      p5.setAttribute("x1", "20"); p5.setAttribute("y1", "21"); p5.setAttribute("x2", "20"); p5.setAttribute("y2", "16");
      var p6 = document.createElementNS(ns, "line");
      p6.setAttribute("x1", "20"); p6.setAttribute("y1", "12"); p6.setAttribute("x2", "20"); p6.setAttribute("y2", "3");
      var p7 = document.createElementNS(ns, "line");
      p7.setAttribute("x1", "1"); p7.setAttribute("y1", "14"); p7.setAttribute("x2", "7"); p7.setAttribute("y2", "14");
      var p8 = document.createElementNS(ns, "line");
      p8.setAttribute("x1", "9"); p8.setAttribute("y1", "8"); p8.setAttribute("x2", "15"); p8.setAttribute("y2", "8");
      var p9 = document.createElementNS(ns, "line");
      p9.setAttribute("x1", "17"); p9.setAttribute("y1", "16"); p9.setAttribute("x2", "23"); p9.setAttribute("y2", "16");
      svg.append(p1, p2, p3, p4, p5, p6, p7, p8, p9);
    } else if (name === "chevron") {
      var chevron = document.createElementNS(ns, "path");
      chevron.setAttribute("d", "m7 10 5 5 5-5");
      svg.appendChild(chevron);
    } else if (name === "close") {
      var c1 = document.createElementNS(ns, "line");
      c1.setAttribute("x1", "18"); c1.setAttribute("y1", "6"); c1.setAttribute("x2", "6"); c1.setAttribute("y2", "18");
      var c2 = document.createElementNS(ns, "line");
      c2.setAttribute("x1", "6"); c2.setAttribute("y1", "6"); c2.setAttribute("x2", "18"); c2.setAttribute("y2", "18");
      svg.append(c1, c2);
    } else if (name === "reset") {
      var rPath = document.createElementNS(ns, "path");
      rPath.setAttribute("d", "M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8");
      var rHead = document.createElementNS(ns, "path");
      rHead.setAttribute("d", "M3 3v5h5");
      svg.append(rPath, rHead);
    }
    return svg;
  }

  function updateBadgeCounts() {
    var params = loadParameters(getActiveSessionId());
    var count = countActiveParams(params);
    var blocked = modeChangesBlocked();

    document.querySelectorAll(".aiwriter-parameter-control").forEach(function (ctrl) {
      var trigger = ctrl.querySelector(".aiwriter-parameter-control__trigger");
      if (!trigger) return;
      var badge = trigger.querySelector(".aiwriter-parameter-control__badge");
      if (badge) {
        if (count > 0) {
          badge.textContent = String(count);
          badge.removeAttribute("hidden");
        } else {
          badge.setAttribute("hidden", "");
        }
      }
      trigger.disabled = blocked;
      var isOpen = popover && !popover.hidden && popoverAnchor === trigger;
      trigger.setAttribute("aria-expanded", isOpen ? "true" : "false");
      ctrl.classList.toggle("is-open", isOpen);
    });
  }

  function ensurePopover() {
    if (popover) return popover;

    popover = document.createElement("div");
    popover.id = "aiwriter-parameter-popover";
    popover.className = "aiwriter-parameter-popover";
    popover.hidden = true;
    popover.setAttribute("role", "dialog");
    popover.setAttribute("aria-label", "模型生成参数配置");
    popover.setAttribute("tabindex", "-1");

    // Header
    var header = document.createElement("div");
    header.className = "aiwriter-param-header";

    var info = document.createElement("div");
    info.className = "aiwriter-param-header__info";
    var title = document.createElement("div");
    title.className = "aiwriter-param-header__title";
    title.textContent = "参数配置";
    var desc = document.createElement("div");
    desc.className = "aiwriter-param-header__desc";
    desc.textContent = "按当前会话独立保存 · 未配置项使用服务商默认值";
    info.append(title, desc);

    var actions = document.createElement("div");
    actions.className = "aiwriter-param-header__actions";

    var resetAllBtn = document.createElement("button");
    resetAllBtn.type = "button";
    resetAllBtn.className = "aiwriter-param-btn-reset-all";
    resetAllBtn.title = "清除所有已设置参数，恢复使用模型默认值";
    resetAllBtn.append(createSvgIcon("reset", "12", "12"), document.createTextNode("恢复全部默认"));
    resetAllBtn.addEventListener("click", function () {
      if (modeChangesBlocked()) return;
      saveParameters(getActiveSessionId(), {});
    });

    var closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "aiwriter-param-btn-close";
    closeBtn.setAttribute("aria-label", "关闭参数面板");
    closeBtn.appendChild(createSvgIcon("close", "14", "14"));
    closeBtn.addEventListener("click", function () {
      closePopover(true);
    });

    actions.append(resetAllBtn, closeBtn);
    header.append(info, actions);

    // Body
    var body = document.createElement("div");
    body.className = "aiwriter-param-body";

    var groups = [
      { id: "creative", title: "采样与创造力", fields: ["temperature", "topP"] },
      { id: "output", title: "生成长度与停笔", fields: ["maxLength", "stopSequences"] },
      { id: "penalty", title: "词汇与多样性", fields: ["frequencyPenalty", "presencePenalty"] }
    ];

    groups.forEach(function (grp) {
      var grpEl = document.createElement("div");
      grpEl.className = "aiwriter-param-group";
      var grpTitle = document.createElement("div");
      grpTitle.className = "aiwriter-param-group__title";
      grpTitle.textContent = grp.title;
      grpEl.appendChild(grpTitle);

      grp.fields.forEach(function (key) {
        var def = PARAM_FIELDS.find(function (f) { return f.key === key; });
        if (!def) return;
        var fieldEl = buildFieldElement(def);
        grpEl.appendChild(fieldEl);
      });

      body.appendChild(grpEl);
    });

    // Footer
    var footer = document.createElement("div");
    footer.className = "aiwriter-param-footer";
    var summary = document.createElement("div");
    summary.className = "aiwriter-param-footer__summary";
    var dot = document.createElement("span");
    dot.className = "aiwriter-param-footer__dot";
    var countText = document.createElement("span");
    countText.id = "aiwriter-param-count-text";
    countText.textContent = "使用模型默认设置";
    summary.append(dot, countText);

    var escHint = document.createElement("span");
    escHint.textContent = "按 Esc 或点击外部关闭";
    footer.append(summary, escHint);

    popover.append(header, body, footer);
    popover.addEventListener("keydown", handlePopoverKeydown);
    document.body.appendChild(popover);
    return popover;
  }

  function buildFieldElement(def) {
    var field = document.createElement("div");
    field.className = "aiwriter-param-field";
    field.dataset.paramKey = def.key;

    // Head
    var head = document.createElement("div");
    head.className = "aiwriter-param-field__head";

    var labels = document.createElement("div");
    labels.className = "aiwriter-param-field__labels";
    var nameSpan = document.createElement("span");
    nameSpan.className = "aiwriter-param-field__name";
    nameSpan.textContent = def.name;
    var tagSpan = document.createElement("span");
    tagSpan.className = "aiwriter-param-field__tag";
    tagSpan.textContent = def.protocol;
    labels.append(nameSpan, tagSpan);

    var statusBox = document.createElement("div");
    statusBox.className = "aiwriter-param-field__status";
    var valText = document.createElement("span");
    valText.className = "aiwriter-param-field__val-text is-default";
    valText.textContent = def.defaultHint;

    var resetBtn = document.createElement("button");
    resetBtn.type = "button";
    resetBtn.className = "aiwriter-param-btn-reset-field";
    resetBtn.title = "恢复" + def.name + "为默认值";
    resetBtn.textContent = "恢复默认";
    resetBtn.addEventListener("click", function () {
      if (modeChangesBlocked()) return;
      var cur = loadParameters(getActiveSessionId());
      cur[def.key] = undefined;
      saveParameters(getActiveSessionId(), cur);
    });

    statusBox.append(valText, resetBtn);
    head.append(labels, statusBox);

    // Control
    var ctrlWrap = document.createElement("div");
    ctrlWrap.className = "aiwriter-param-field__control";

    if (def.type === "float") {
      var slider = document.createElement("input");
      slider.type = "range";
      slider.className = "aiwriter-param-slider";
      slider.min = String(def.min);
      slider.max = String(def.max);
      slider.step = String(def.step);

      var numInput = document.createElement("input");
      numInput.type = "number";
      numInput.className = "aiwriter-param-input-num";
      numInput.min = String(def.min);
      numInput.max = String(def.max);
      numInput.step = String(def.step);
      numInput.placeholder = "默认";

      slider.addEventListener("input", function () {
        if (modeChangesBlocked()) return;
        numInput.value = slider.value;
        onFieldChange(def, slider.value);
      });

      numInput.addEventListener("input", function () {
        if (modeChangesBlocked()) return;
        slider.value = numInput.value || ((def.min + def.max) / 2);
        onFieldChange(def, numInput.value);
      });

      ctrlWrap.append(slider, numInput);
    } else if (def.type === "int") {
      var intInput = document.createElement("input");
      intInput.type = "number";
      intInput.className = "aiwriter-param-input-full";
      intInput.min = String(def.min || 1);
      intInput.max = String(def.max || 131072);
      intInput.step = String(def.step || 64);
      intInput.placeholder = "使用模型默认最大长度（正整数）";

      intInput.addEventListener("input", function () {
        if (modeChangesBlocked()) return;
        onFieldChange(def, intInput.value);
      });

      ctrlWrap.append(intInput);
    } else if (def.type === "lines") {
      var textarea = document.createElement("textarea");
      textarea.className = "aiwriter-param-textarea";
      textarea.rows = 2;
      textarea.placeholder = "每行一条暗号，空行自动忽略\n例如：\n[END]\n###";

      textarea.addEventListener("input", function () {
        if (modeChangesBlocked()) return;
        onFieldChange(def, textarea.value);
      });

      ctrlWrap.append(textarea);
    }

    // Hint
    var hint = document.createElement("div");
    hint.className = "aiwriter-param-field__hint";
    hint.textContent = def.hint;

    field.append(head, ctrlWrap, hint);
    return field;
  }

  function onFieldChange(def, rawValue) {
    var cur = loadParameters(getActiveSessionId());
    var validated = validateValue(def, rawValue);
    cur[def.key] = validated;
    saveParameters(getActiveSessionId(), cur);
  }

  function refreshPopoverFields() {
    if (!popover) return;
    var params = loadParameters(getActiveSessionId());
    var count = countActiveParams(params);
    var blocked = modeChangesBlocked();

    var countText = popover.querySelector("#aiwriter-param-count-text");
    var dot = popover.querySelector(".aiwriter-param-footer__dot");
    if (countText) countText.textContent = count > 0 ? "已自定义 " + count + " 项参数" : "使用模型默认设置";
    if (dot) dot.classList.toggle("is-active", count > 0);

    var resetAllBtn = popover.querySelector(".aiwriter-param-btn-reset-all");
    if (resetAllBtn) resetAllBtn.disabled = blocked || count === 0;

    PARAM_FIELDS.forEach(function (def) {
      var fieldEl = popover.querySelector('[data-param-key="' + def.key + '"]');
      if (!fieldEl) return;

      var val = params[def.key];
      var isSet = val !== undefined;

      fieldEl.classList.toggle("is-active", isSet);

      var valText = fieldEl.querySelector(".aiwriter-param-field__val-text");
      var resetBtn = fieldEl.querySelector(".aiwriter-param-btn-reset-field");
      if (resetBtn) resetBtn.disabled = blocked || !isSet;

      if (valText) {
        if (!isSet) {
          valText.textContent = def.defaultHint;
          valText.classList.add("is-default");
        } else {
          valText.classList.remove("is-default");
          if (def.type === "lines") {
            valText.textContent = val.length + " 条规则";
          } else if (def.type === "float") {
            valText.textContent = Number(val).toFixed(2);
          } else {
            valText.textContent = String(val);
          }
        }
      }

      if (def.type === "float") {
        var slider = fieldEl.querySelector(".aiwriter-param-slider");
        var numInput = fieldEl.querySelector(".aiwriter-param-input-num");
        if (slider) {
          slider.disabled = blocked;
          slider.value = isSet ? String(val) : String((def.min + def.max) / 2);
        }
        if (numInput && document.activeElement !== numInput) {
          numInput.disabled = blocked;
          numInput.value = isSet ? String(val) : "";
        }
      } else if (def.type === "int") {
        var intInput = fieldEl.querySelector(".aiwriter-param-input-full");
        if (intInput && document.activeElement !== intInput) {
          intInput.disabled = blocked;
          intInput.value = isSet ? String(val) : "";
        }
      } else if (def.type === "lines") {
        var textarea = fieldEl.querySelector(".aiwriter-param-textarea");
        if (textarea && document.activeElement !== textarea) {
          textarea.disabled = blocked;
          textarea.value = isSet && Array.isArray(val) ? val.join("\n") : "";
        }
      }
    });
  }

  function updatePopoverPosition() {
    if (!popover || popover.hidden || !popoverAnchor) return;
    var rect = popoverAnchor.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    var popoverWidth = Math.min(370, window.innerWidth - 20);
    popover.style.width = popoverWidth + "px";

    // Align horizontally with anchor left, clamp inside viewport
    var left = rect.left;
    if (left + popoverWidth > window.innerWidth - 10) {
      left = window.innerWidth - popoverWidth - 10;
    }
    left = Math.max(10, left);
    popover.style.left = left + "px";

    // Position vertically above or below anchor
    var spaceAbove = rect.top;
    var spaceBelow = window.innerHeight - rect.bottom;

    if (spaceAbove >= 280 || spaceAbove >= spaceBelow) {
      popover.style.bottom = (window.innerHeight - rect.top + 8) + "px";
      popover.style.top = "auto";
    } else {
      popover.style.top = (rect.bottom + 8) + "px";
      popover.style.bottom = "auto";
    }
  }

  function openPopover(anchor) {
    if (!anchor || modeChangesBlocked()) return;
    ensurePopover();

    popoverAnchor = anchor;
    popover.hidden = false;
    anchor.setAttribute("aria-expanded", "true");
    var ctrl = anchor.closest(".aiwriter-parameter-control");
    if (ctrl) ctrl.classList.add("is-open");

    refreshPopoverFields();
    updatePopoverPosition();

    // Listeners for outside click and window events
    document.addEventListener("pointerdown", onDocumentPointerDown);
    window.addEventListener("resize", updatePopoverPosition);
    window.addEventListener("scroll", updatePopoverPosition);
  }

  function closePopover(restoreFocus) {
    if (!popover || popover.hidden) return;
    var anchor = popoverAnchor;
    popover.hidden = true;
    popoverAnchor = null;

    if (anchor) {
      anchor.setAttribute("aria-expanded", "false");
      var ctrl = anchor.closest(".aiwriter-parameter-control");
      if (ctrl) ctrl.classList.remove("is-open");
    }

    document.removeEventListener("pointerdown", onDocumentPointerDown);
    window.removeEventListener("resize", updatePopoverPosition);
    window.removeEventListener("scroll", updatePopoverPosition);

    if (restoreFocus && anchor && document.contains(anchor)) {
      try { anchor.focus(); } catch (_) {}
    }
  }

  function onDocumentPointerDown(event) {
    if (!popover || popover.hidden) return;
    if (popover.contains(event.target)) return;
    if (popoverAnchor && popoverAnchor.contains(event.target)) return;
    closePopover(false);
  }

  function handlePopoverKeydown(event) {
    if (event.key === "Escape") {
      event.preventDefault();
      closePopover(true);
    }
  }

  function createParameterControl(isToolbar, isMobile) {
    var control = document.createElement("div");
    control.className = "aiwriter-parameter-control" +
      (isToolbar ? " aiwriter-parameter-control--toolbar" : "") +
      (isMobile ? " aiwriter-parameter-control--mobile" : "");
    control.setAttribute("role", "group");
    control.setAttribute("aria-label", "模型生成参数配置");

    var trigger = document.createElement("button");
    trigger.type = "button";
    trigger.className = "aiwriter-parameter-control__trigger";
    trigger.setAttribute("aria-haspopup", "dialog");
    trigger.setAttribute("aria-expanded", "false");
    trigger.setAttribute("aria-controls", "aiwriter-parameter-popover");
    trigger.setAttribute("aria-label", "模型参数设置");
    trigger.title = "设置生成创意程度、Top P、输出长度、停笔暗号与惩罚项";

    var icon = document.createElement("span");
    icon.className = "aiwriter-parameter-control__icon";
    icon.appendChild(createSvgIcon("sliders", "14", "14"));

    var label = document.createElement("span");
    label.className = "aiwriter-parameter-control__label";
    label.textContent = "参数选择";

    var badge = document.createElement("span");
    badge.className = "aiwriter-parameter-control__badge";
    badge.setAttribute("hidden", "");

    var chevron = document.createElement("span");
    chevron.className = "aiwriter-parameter-control__chevron";
    chevron.appendChild(createSvgIcon("chevron", "12", "12"));

    trigger.append(icon, label, badge, chevron);

    trigger.addEventListener("click", function (event) {
      event.stopPropagation();
      if (modeChangesBlocked()) return;
      if (popover && !popover.hidden && popoverAnchor === trigger) {
        closePopover(true);
      } else {
        openPopover(trigger);
      }
    });

    trigger.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && popover && !popover.hidden) {
        event.preventDefault();
        closePopover(true);
      } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        openPopover(trigger);
      }
    });

    control.appendChild(trigger);
    return control;
  }

  function installToolbarControl(toolbar) {
    if (!toolbar) return false;
    if (toolbar.querySelector(".aiwriter-parameter-control")) {
      return true;
    }

    var modelPicker = toolbar.querySelector(".modelpicker-v2");
    if (!modelPicker) return false; // Wait until modelPicker is rendered by React

    var control = createParameterControl(true, false);
    toolbar.insertBefore(control, modelPicker);
    updateBadgeCounts();
    return true;
  }

  function installMobileControl(panel) {
    if (!panel) return false;
    var row = panel.querySelector(".mdock__row");
    if (!row) return false;
    if (row.querySelector(".aiwriter-parameter-control")) {
      return true;
    }

    var mdockModel = row.querySelector(".mdock__model");
    if (!mdockModel) return false;

    var control = createParameterControl(false, true);
    row.insertBefore(control, mdockModel);
    updateBadgeCounts();
    return true;
  }

  function scan() {
    var toolbars = document.querySelectorAll(".dock__toolbar");
    toolbars.forEach(installToolbarControl);

    var mobilePanels = document.querySelectorAll(".mdock__panel");
    mobilePanels.forEach(installMobileControl);

    updateBadgeCounts();
  }

  // Global helper API for frontend bridge and components
  window.AiWriterParameters = {
    getActiveSessionId: getActiveSessionId,
    getParameters: loadParameters,
    saveParameters: saveParameters,
    countParameters: countActiveParams,
    open: function () {
      var trigger = document.querySelector(".aiwriter-parameter-control__trigger");
      if (trigger) openPopover(trigger);
    },
    close: function () {
      closePopover(true);
    }
  };

  window.addEventListener("aiwriter:session-change", function () {
    updateBadgeCounts();
    if (popover && !popover.hidden) refreshPopoverFields();
  });
  window.addEventListener("aiwriter:session-mode", function () {
    updateBadgeCounts();
    if (popover && !popover.hidden) refreshPopoverFields();
  });

  // Safe mutation observer: only observe childList on body to detect dock appearance
  var paramScheduled = false;
  function scheduleParamScan() {
    if (paramScheduled) return;
    paramScheduled = true;
    requestAnimationFrame(function () {
      paramScheduled = false;
      if (observer) observer.disconnect();
      try {
        if (!document.querySelector(".dock__toolbar .aiwriter-parameter-control")) {
          scan();
        }
      } finally {
        if (observer && document.body) {
          observer.observe(document.body, { childList: true, subtree: true });
        }
      }
    });
  }
  var observer = new MutationObserver(scheduleParamScan);
  observer.observe(document.body, { childList: true, subtree: true });

  scan();
  window.setTimeout(scan, 200);
  window.setTimeout(scan, 800);
  window.setTimeout(scan, 2000);
}());
