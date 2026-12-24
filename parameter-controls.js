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

  var expandedRows = {
    frequencyPenalty: false,
    presencePenalty: false,
    maxLength: false
  };

  function ensurePopover() {
    if (popover) return popover;

    popover = document.createElement("div");
    popover.id = "aiwriter-parameter-popover";
    popover.className = "aiwriter-parameter-popover";
    popover.hidden = true;
    popover.setAttribute("role", "dialog");
    popover.setAttribute("aria-label", "参数选择");
    popover.setAttribute("tabindex", "-1");

    // Group 1: 文风发散 (matches style #5 reference exactly)
    var t1 = document.createElement("div");
    t1.className = "s5-t";
    t1.textContent = "文风发散";
    var g1 = document.createElement("div");
    g1.className = "s5-grp";
    g1.append(
      buildStyle5SliderRow(PARAM_FIELDS.find(function (f) { return f.key === "temperature"; })),
      buildStyle5SliderRow(PARAM_FIELDS.find(function (f) { return f.key === "topP"; }))
    );

    // Group 2: 表达与长度 (matches style #5 reference exactly)
    var t2 = document.createElement("div");
    t2.className = "s5-t";
    t2.textContent = "表达与长度";
    var g2 = document.createElement("div");
    g2.className = "s5-grp";
    g2.append(
      buildStyle5ExpandableSliderRow(PARAM_FIELDS.find(function (f) { return f.key === "frequencyPenalty"; })),
      buildStyle5ExpandableSliderRow(PARAM_FIELDS.find(function (f) { return f.key === "presencePenalty"; })),
      buildStyle5LengthRow(
        PARAM_FIELDS.find(function (f) { return f.key === "maxLength"; }),
        PARAM_FIELDS.find(function (f) { return f.key === "stopSequences"; })
      )
    );

    popover.append(t1, g1, t2, g2);
    popover.addEventListener("keydown", handlePopoverKeydown);
    document.body.appendChild(popover);
    return popover;
  }

  function buildStyle5SliderRow(def) {
    var row = document.createElement("div");
    row.className = "s5-li";
    row.dataset.paramKey = def.key;

    var top = document.createElement("div");
    top.className = "s5-row";

    var name = document.createElement("span");
    name.className = "s5-name";
    name.textContent = def.name;

    var val = document.createElement("span");
    val.className = "s5-val is-default";
    val.title = "双击恢复默认";
    val.textContent = "默认";
    val.addEventListener("dblclick", function (event) {
      event.stopPropagation();
      if (modeChangesBlocked()) return;
      var cur = loadParameters(getActiveSessionId());
      cur[def.key] = undefined;
      saveParameters(getActiveSessionId(), cur);
    });

    top.append(name, val);

    var slider = document.createElement("input");
    slider.type = "range";
    slider.className = "s5-slider";
    slider.min = String(def.min);
    slider.max = String(def.max);
    slider.step = String(def.step);
    slider.addEventListener("input", function () {
      if (modeChangesBlocked()) return;
      onFieldChange(def, slider.value);
    });

    row.append(top, slider);
    return row;
  }

  function buildStyle5ExpandableSliderRow(def) {
    var row = document.createElement("div");
    row.className = "s5-li s5-li--expandable";
    row.dataset.paramKey = def.key;

    var top = document.createElement("button");
    top.type = "button";
    top.className = "s5-row s5-row--btn";

    var name = document.createElement("span");
    name.className = "s5-name";
    name.textContent = def.name;

    var val = document.createElement("span");
    val.className = "s5-val is-default";
    val.textContent = "默认";

    top.append(name, val);

    var extra = document.createElement("div");
    extra.className = "s5-extra";
    extra.hidden = !expandedRows[def.key];

    var slider = document.createElement("input");
    slider.type = "range";
    slider.className = "s5-slider";
    slider.min = String(def.min);
    slider.max = String(def.max);
    slider.step = String(def.step);
    slider.addEventListener("input", function () {
      if (modeChangesBlocked()) return;
      onFieldChange(def, slider.value);
    });
    extra.appendChild(slider);

    top.addEventListener("click", function () {
      expandedRows[def.key] = !expandedRows[def.key];
      extra.hidden = !expandedRows[def.key];
      updatePopoverPosition();
    });
    val.addEventListener("dblclick", function (event) {
      event.stopPropagation();
      if (modeChangesBlocked()) return;
      var cur = loadParameters(getActiveSessionId());
      cur[def.key] = undefined;
      saveParameters(getActiveSessionId(), cur);
    });

    row.append(top, extra);
    return row;
  }

  function buildStyle5LengthRow(maxDef, stopDef) {
    var row = document.createElement("div");
    row.className = "s5-li s5-li--expandable";
    row.dataset.paramKey = maxDef.key;

    var top = document.createElement("button");
    top.type = "button";
    top.className = "s5-row s5-row--btn";

    var name = document.createElement("span");
    name.className = "s5-name";
    name.textContent = maxDef.name;

    var val = document.createElement("span");
    val.className = "s5-val is-default";
    val.textContent = "默认 ›";

    top.append(name, val);

    var extra = document.createElement("div");
    extra.className = "s5-extra s5-extra--inputs";
    extra.hidden = !expandedRows.maxLength;

    var intInput = document.createElement("input");
    intInput.type = "number";
    intInput.className = "s5-input";
    intInput.min = String(maxDef.min || 1);
    intInput.max = String(maxDef.max || 131072);
    intInput.step = String(maxDef.step || 64);
    intInput.placeholder = "输出长度（留空使用默认）";
    intInput.addEventListener("input", function () {
      if (modeChangesBlocked()) return;
      onFieldChange(maxDef, intInput.value);
    });

    var stopInput = document.createElement("textarea");
    stopInput.className = "s5-textarea";
    stopInput.rows = 2;
    stopInput.dataset.paramKey = stopDef.key;
    stopInput.placeholder = "停笔暗号（可选，每行一条）";
    stopInput.addEventListener("input", function () {
      if (modeChangesBlocked()) return;
      onFieldChange(stopDef, stopInput.value);
    });

    extra.append(intInput, stopInput);

    top.addEventListener("click", function () {
      expandedRows.maxLength = !expandedRows.maxLength;
      extra.hidden = !expandedRows.maxLength;
      updatePopoverPosition();
    });

    row.append(top, extra);
    return row;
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
    var blocked = modeChangesBlocked();

    PARAM_FIELDS.forEach(function (def) {
      if (def.key === "stopSequences") {
        var ta = popover.querySelector(".s5-textarea");
        if (ta && document.activeElement !== ta) {
          ta.disabled = blocked;
          var sv = params.stopSequences;
          ta.value = Array.isArray(sv) ? sv.join("\n") : "";
        }
        return;
      }

      var rowEl = popover.querySelector('[data-param-key="' + def.key + '"]');
      if (!rowEl) return;

      var val = params[def.key];
      var isSet = val !== undefined;

      var valSpan = rowEl.querySelector(".s5-val");
      if (valSpan) {
        if (def.key === "maxLength") {
          valSpan.textContent = isSet ? String(val) + " ›" : "默认 ›";
          valSpan.classList.toggle("is-default", !isSet);
          valSpan.classList.toggle("is-accent", isSet);
        } else {
          valSpan.textContent = isSet ? Number(val).toFixed(2) : "默认";
          valSpan.classList.toggle("is-default", !isSet);
          valSpan.classList.toggle("is-accent", isSet);
        }
      }

      if (def.type === "float") {
        var slider = rowEl.querySelector(".s5-slider");
        if (slider) {
          slider.disabled = blocked;
          slider.value = isSet ? String(val) : String((def.min + def.max) / 2);
        }
      } else if (def.type === "int") {
        var intInput = rowEl.querySelector(".s5-input");
        if (intInput && document.activeElement !== intInput) {
          intInput.disabled = blocked;
          intInput.value = isSet ? String(val) : "";
        }
      }
    });
  }

  function updatePopoverPosition() {
    if (!popover || popover.hidden || !popoverAnchor) return;
    var rect = popoverAnchor.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    var popoverWidth = Math.min(340, window.innerWidth - 20);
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
