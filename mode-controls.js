if (typeof window !== "undefined" && window.__TRACE__) window.__TRACE__("MODE_CONTROLS_START");
(function () {
  "use strict";
  var MODE_KEY = "aiwriter.chatMode.current";
  var MODE_OPTIONS = [
    { value: "chat", label: "普通模式", icon: "user" },
    { value: "agent", label: "单兵智能", icon: "brain" },
    { value: "crew", label: "三人协作组", icon: "crew" }
  ];
  var modePicker = null;
  var modePickerAnchor = null;
  var modePickerResizeObserver = null;
  var modePickerPositionFrame = null;
  var modeRunStateObserver = null;
  function normalizeMode(value) {
    var v = String(value || "").toLowerCase();
    if (v === "crew") return "crew";
    if (v === "agent") return "agent";
    return "chat";
  }
  function mode() { return normalizeMode(localStorage.getItem(MODE_KEY)); }
  function modeOption(value) {
    var norm = normalizeMode(value);
    if (norm === "crew") return MODE_OPTIONS[2];
    if (norm === "agent") return MODE_OPTIONS[1];
    return MODE_OPTIONS[0];
  }
  function modeChangesBlocked() { return !!document.querySelector(".dock__send--stop, .mdock__send--stop"); }
  function createModeIcon(name, className) {
    var ns = "http://www.w3.org/2000/svg";
    var svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("width", name === "check" ? "16" : "14");
    svg.setAttribute("height", name === "check" ? "16" : "14");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "1.8");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");
    if (className) svg.setAttribute("class", className);
    if (name === "user") {
      var head = document.createElementNS(ns, "circle");
      head.setAttribute("cx", "12");
      head.setAttribute("cy", "8");
      head.setAttribute("r", "3");
      var body = document.createElementNS(ns, "path");
      body.setAttribute("d", "M5.5 20a6.5 6.5 0 0 1 13 0");
      svg.append(head, body);
    } else if (name === "crew") {
      var path = document.createElementNS(ns, "path");
      path.setAttribute("d", "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75");
      svg.appendChild(path);
    } else {
      var path = document.createElementNS(ns, "path");
      path.setAttribute("d", name === "brain"
        ? "M9.5 5.5A3 3 0 0 0 4.8 8a3.2 3.2 0 0 0 .2 6 3 3 0 0 0 4.5 3.5M14.5 5.5A3 3 0 0 1 19.2 8a3.2 3.2 0 0 1-.2 6 3 3 0 0 1-4.5 3.5M12 4v16M8 10h4M12 14h4"
        : name === "check" ? "m5 12.5 4.5 4.5L19 7.5" : "m7 10 5 5 5-5");
      svg.appendChild(path);
    }
    return svg;
  }
  function updateModePickerSelection(value) {
    if (!modePicker) return;
    var selected = normalizeMode(value);
    modePicker.querySelectorAll(".aiwriter-mode-picker__option").forEach(function (option) {
      var isSelected = option.dataset.mode === selected;
      option.classList.toggle("is-selected", isSelected);
      option.setAttribute("aria-selected", isSelected ? "true" : "false");
      var check = option.querySelector(".aiwriter-mode-picker__check");
      if (check) {
        if (isSelected) check.removeAttribute("hidden");
        else check.setAttribute("hidden", "");
      }
    });
  }
  function updateModeControls(value) {
    var selected = normalizeMode(value);
    var option = modeOption(selected);
    var disabled = modeChangesBlocked();
    document.querySelectorAll(".aiwriter-mode-control").forEach(function (control) {
      var trigger = control.querySelector(".aiwriter-mode-control__trigger");
      if (!trigger) return;
      var label = trigger.querySelector(".aiwriter-mode-control__label");
      var icon = trigger.querySelector(".aiwriter-mode-control__icon");
      if (label && label.textContent !== option.label) label.textContent = option.label;
      if (icon && icon.dataset.modeIcon !== option.icon) {
        icon.replaceChildren(createModeIcon(option.icon));
        icon.dataset.modeIcon = option.icon;
      }
      trigger.setAttribute("aria-label", "对话模式：" + option.label);
      trigger.setAttribute("aria-expanded", modePickerAnchor === trigger && modePicker && !modePicker.hidden ? "true" : "false");
      trigger.disabled = disabled;
      control.classList.toggle("is-open", modePickerAnchor === trigger && modePicker && !modePicker.hidden);
    });
    updateModePickerSelection(selected);
  }
  function setMode(value, persist) {
    var next = normalizeMode(value);
    localStorage.setItem(MODE_KEY, next);
    document.body.dataset.chatMode = next;
    updateModeControls(next);
    if (persist !== false) {
      var sessionId = window.__AIWRITER_CURRENT_SESSION_ID__;
      var bridge = window.__AIWRITER_BACKEND__;
      if (sessionId && bridge && typeof bridge.invoke === "function") {
        bridge.invoke("set_session_mode", { sessionId: sessionId, mode: next }).catch(function () {});
      }
    }
  }
  function ensureModePicker() {
    if (modePicker) return;
    modePicker = document.createElement("div");
    modePicker.id = "aiwriter-mode-picker";
    modePicker.className = "aiwriter-mode-picker";
    modePicker.hidden = true;
    modePicker.setAttribute("role", "listbox");
    modePicker.setAttribute("aria-label", "对话模式");
    modePicker.setAttribute("aria-orientation", "vertical");
    MODE_OPTIONS.forEach(function (option) {
      var row = document.createElement("button");
      row.type = "button";
      row.className = "aiwriter-mode-picker__option";
      row.dataset.mode = option.value;
      row.setAttribute("role", "option");
      row.setAttribute("aria-selected", "false");
      row.tabIndex = -1;
      var copy = document.createElement("span");
      copy.className = "aiwriter-mode-picker__copy";
      var label = document.createElement("span");
      label.className = "aiwriter-mode-picker__label";
      label.textContent = option.label;
      copy.appendChild(label);
      var check = createModeIcon("check", "aiwriter-mode-picker__check");
      check.setAttribute("hidden", "");
      row.append(copy, check);
      row.addEventListener("click", function () { selectModeOption(option.value); });
      modePicker.appendChild(row);
    });
    modePicker.addEventListener("keydown", handleModePickerKeydown);
    document.body.appendChild(modePicker);
    updateModePickerSelection(mode());
  }
  function focusModeOption(value) {
    if (!modePicker) return;
    var target = modePicker.querySelector('[data-mode="' + normalizeMode(value) + '"]');
    if (target) target.focus();
  }
  function positionModePicker() {
    if (!modePicker || modePicker.hidden || !modePickerAnchor) return;
    var anchorRect = modePickerAnchor.getBoundingClientRect();
    if (anchorRect.width <= 0 || anchorRect.height <= 0) return;
    var margin = 8;
    var gap = 8;
    var viewport = window.visualViewport;
    var viewportWidth = viewport ? viewport.width : document.documentElement.clientWidth;
    var viewportHeight = viewport ? viewport.height : document.documentElement.clientHeight;
    var viewportLeft = viewport ? viewport.offsetLeft : 0;
    var viewportTop = viewport ? viewport.offsetTop : 0;
    var viewportRight = viewportLeft + viewportWidth;
    var viewportBottom = viewportTop + viewportHeight;
    var width = Math.max(0, Math.min(136, viewportWidth - margin * 2));
    modePicker.style.width = width + "px";
    modePicker.style.left = "0px";
    modePicker.style.right = "auto";
    modePicker.style.top = "0px";
    modePicker.style.bottom = "auto";
    var menuRect = modePicker.getBoundingClientRect();
    var menuWidth = menuRect.width || width;
    var estimatedHeight = Math.min(modePicker.scrollHeight || 96, 144);
    var roomAbove = Math.max(0, anchorRect.top - viewportTop - margin - gap);
    var roomBelow = Math.max(0, viewportBottom - anchorRect.bottom - margin - gap);
    var opensAbove = roomBelow < estimatedHeight && roomAbove > roomBelow;
    var availableHeight = opensAbove ? roomAbove : roomBelow;
    var maxHeight = Math.max(72, Math.min(144, availableHeight));
    var renderedHeight = Math.min(estimatedHeight, maxHeight);
    var preferredLeft = modePickerAnchor.closest(".aiwriter-mode-control--mobile")
      ? anchorRect.left
      : anchorRect.right - menuWidth;
    var left = Math.max(viewportLeft + margin, Math.min(preferredLeft, viewportRight - menuWidth - margin));
    var top = opensAbove ? anchorRect.top - gap - renderedHeight : anchorRect.bottom + gap;
    top = Math.max(viewportTop + margin, Math.min(top, viewportBottom - renderedHeight - margin));
    modePicker.dataset.side = opensAbove ? "top" : "bottom";
    modePicker.style.left = left + "px";
    modePicker.style.maxHeight = maxHeight + "px";
    modePicker.style.top = top + "px";
  }
  function scheduleModePickerPosition() {
    if (modePickerPositionFrame !== null) cancelAnimationFrame(modePickerPositionFrame);
    modePickerPositionFrame = requestAnimationFrame(function () {
      modePickerPositionFrame = null;
      positionModePicker();
    });
  }
  function observeModePickerPosition() {
    modePickerResizeObserver = typeof ResizeObserver === "function" ? new ResizeObserver(scheduleModePickerPosition) : null;
    if (modePickerResizeObserver && modePickerAnchor) modePickerResizeObserver.observe(modePickerAnchor);
    if (modePickerResizeObserver && modePicker) modePickerResizeObserver.observe(modePicker);
    window.addEventListener("resize", scheduleModePickerPosition);
    window.addEventListener("scroll", scheduleModePickerPosition, true);
    if (window.visualViewport) {
      window.visualViewport.addEventListener("resize", scheduleModePickerPosition);
      window.visualViewport.addEventListener("scroll", scheduleModePickerPosition);
    }
  }
  function unobserveModePickerPosition() {
    if (modePickerResizeObserver) modePickerResizeObserver.disconnect();
    modePickerResizeObserver = null;
    window.removeEventListener("resize", scheduleModePickerPosition);
    window.removeEventListener("scroll", scheduleModePickerPosition, true);
    if (window.visualViewport) {
      window.visualViewport.removeEventListener("resize", scheduleModePickerPosition);
      window.visualViewport.removeEventListener("scroll", scheduleModePickerPosition);
    }
    if (modePickerPositionFrame !== null) cancelAnimationFrame(modePickerPositionFrame);
    modePickerPositionFrame = null;
  }
  function closeModePicker(restoreFocus) {
    if (!modePicker || modePicker.hidden) return;
    var anchor = modePickerAnchor;
    modePicker.hidden = true;
    if (anchor) {
      anchor.setAttribute("aria-expanded", "false");
      var control = anchor.closest(".aiwriter-mode-control");
      if (control) control.classList.remove("is-open");
    }
    modePickerAnchor = null;
    document.removeEventListener("pointerdown", onModePickerOutside, true);
    unobserveModePickerPosition();
    if (restoreFocus && anchor && document.contains(anchor)) anchor.focus();
  }
  function onModePickerOutside(event) {
    if (modePicker && modePicker.contains(event.target)) return;
    if (modePickerAnchor && modePickerAnchor.contains(event.target)) return;
    closeModePicker(false);
  }
  function openModePicker(anchor, focusSelection) {
    if (!anchor || modeChangesBlocked()) return;
    if (modePicker && !modePicker.hidden && modePickerAnchor === anchor) {
      closeModePicker(false);
      return;
    }
    closeModePicker(false);
    ensureModePicker();
    modePickerAnchor = anchor;
    modePicker.hidden = false;
    anchor.setAttribute("aria-expanded", "true");
    var control = anchor.closest(".aiwriter-mode-control");
    if (control) control.classList.add("is-open");
    positionModePicker();
    observeModePickerPosition();
    document.addEventListener("pointerdown", onModePickerOutside, true);
    if (focusSelection) requestAnimationFrame(function () {
      if (modePicker && !modePicker.hidden) focusModeOption(mode());
    });
  }
  function selectModeOption(value) {
    var next = normalizeMode(value);
    if (modeChangesBlocked()) {
      closeModePicker(false);
      updateModeControls(mode());
      return;
    }
    closeModePicker(true);
    if (mode() !== next) setMode(next);
  }
  function handleModePickerKeydown(event) {
    var options = Array.from(modePicker.querySelectorAll(".aiwriter-mode-picker__option"));
    var activeIndex = options.indexOf(document.activeElement);
    if (event.key === "Escape") {
      event.preventDefault();
      closeModePicker(true);
      return;
    }
    if (event.key === "Tab") {
      closeModePicker(false);
      return;
    }
    if (event.key === "Enter" || event.key === " " || event.key === "Spacebar") {
      event.preventDefault();
      if (activeIndex >= 0) selectModeOption(options[activeIndex].dataset.mode);
      return;
    }
    var nextIndex = event.key === "Home" ? 0
      : event.key === "End" ? options.length - 1
        : event.key === "ArrowDown" ? (activeIndex + 1 + options.length) % options.length
          : event.key === "ArrowUp" ? (activeIndex - 1 + options.length) % options.length
            : -1;
    if (nextIndex < 0 || !options.length) return;
    event.preventDefault();
    options[nextIndex].focus();
  }
  function refreshModeControlAvailability() {
    if (modeChangesBlocked() && modePicker && !modePicker.hidden) closeModePicker(false);
    updateModeControls(mode());
  }
  function observeModeRunState() {
    if (!modeRunStateObserver) modeRunStateObserver = new MutationObserver(refreshModeControlAvailability);
    document.querySelectorAll(".dock__send, .dock__send--stop, .mdock__send, .mdock__send--stop").forEach(function (button) {
      if (button._aiwriterModeStateObserved) return;
      button._aiwriterModeStateObserved = true;
      modeRunStateObserver.observe(button, { attributes: true, attributeFilter: ["class"] });
    });
  }
  function createModeControl(toolbarControl, mobileControl) {
    var control = document.createElement("div");
    control.className = "aiwriter-mode-control" + (toolbarControl ? " aiwriter-mode-control--toolbar" : "") + (mobileControl ? " aiwriter-mode-control--mobile" : "");
    control.setAttribute("role", "group");
    control.setAttribute("aria-label", "对话模式");
    var toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "aiwriter-mode-control__trigger";
    toggle.setAttribute("role", "combobox");
    toggle.setAttribute("aria-haspopup", "listbox");
    toggle.setAttribute("aria-expanded", "false");
    toggle.setAttribute("aria-controls", "aiwriter-mode-picker");
    toggle.setAttribute("aria-label", "对话模式：普通模式");
    var icon = document.createElement("span");
    icon.className = "aiwriter-mode-control__icon";
    var label = document.createElement("span");
    label.className = "aiwriter-mode-control__label";
    var chevron = createModeIcon("chevron", "aiwriter-mode-control__chevron");
    toggle.append(icon, label, chevron);
    toggle.addEventListener("click", function () {
      if (modeChangesBlocked()) return;
      openModePicker(toggle, true);
    });
    toggle.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && modePicker && !modePicker.hidden) {
        event.preventDefault();
        closeModePicker(true);
      } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        openModePicker(toggle, true);
      }
    });
    control.append(toggle);
    updateModeControls(mode());
    return control;
  }
  function installToolbar(textarea) {
    var dock = textarea.closest(".dock");
    var toolbar = dock && dock.querySelector(".dock__toolbar");
    if (!toolbar || toolbar.dataset.modeControls === "1") return false;
    toolbar.dataset.modeControls = "1";
    var file = toolbar.querySelector(".composer-action--file");
    var spacer = toolbar.querySelector(".spacer");
    var control = createModeControl(true);
    if (file && spacer) toolbar.insertBefore(file, spacer);
    if (spacer) toolbar.insertBefore(control, spacer.nextSibling);
    else toolbar.appendChild(control);
    setMode(mode());
    return true;
  }
  function installControl(textarea) {
    if (!textarea || textarea.dataset.modeControls === "1") return;
    var toolbarInstalled = installToolbar(textarea);
    if (textarea.closest(".dock__compose") && !toolbarInstalled) return;
    textarea.dataset.modeControls = "1";
    var mobilePanel = textarea.closest(".mdock__panel");
    if (!toolbarInstalled && mobilePanel) {
      var mobileMode = createModeControl(false, true);
      mobilePanel.insertBefore(mobileMode, textarea);
    }
  }
  function scan() {
    document.querySelectorAll(".dock__textarea, .mdock__input").forEach(installControl);
    observeModeRunState();
    refreshModeControlAvailability();
  }
  window.addEventListener("aiwriter:session-mode", function (event) { setMode(event.detail && event.detail.mode, false); });
  ensureModePicker();
  var scanScheduled = false;
  function scheduleScan() {
    if (scanScheduled) return;
    scanScheduled = true;
    requestAnimationFrame(function () {
      scanScheduled = false;
      observer.disconnect();
      try {
        scan();
      } finally {
        observer.observe(document.documentElement, { childList: true, subtree: true });
      }
    });
  }
  var observer = new MutationObserver(scheduleScan);
  observer.observe(document.documentElement, { childList: true, subtree: true });
  scheduleScan();
  window.setTimeout(scheduleScan, 500);
  window.setTimeout(scheduleScan, 1500);
}());
