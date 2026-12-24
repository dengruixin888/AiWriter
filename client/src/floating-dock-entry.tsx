import { createRoot } from "react-dom/client";
import {
  IconBulb,
  IconLayoutSidebarLeftCollapse,
  IconLayoutSidebarLeftExpand,
  IconLayoutSidebarRightCollapse,
  IconLayoutSidebarRightExpand,
  IconSettings,
} from "@tabler/icons-react";
import { FloatingDock, type FloatingDockItem } from "./floating-dock";

function clickFirst(selector: string) {
  document.querySelector<HTMLElement>(selector)?.click();
}

function syncAccountAnchor(source: HTMLElement, avatar: HTMLElement) {
  const rect = avatar.getBoundingClientRect();
  source.style.left = `${rect.left}px`;
  source.style.top = `${rect.top}px`;
  source.style.width = `${rect.width}px`;
  source.style.height = `${rect.height}px`;
}

function closePromptPlaza() {
  const api = (window as any).AiWriterPromptPlaza;
  if (api && typeof api.close === "function") {
    api.close();
    return;
  }
  const overlay = document.querySelector<HTMLElement>(".plaza-overlay");
  if (overlay) overlay.hidden = true;
}

function goHome() {
  closePromptPlaza();
  const goHomeStore = (window as any).__AIWRITER_GO_HOME__;
  if (typeof goHomeStore === "function") {
    goHomeStore();
    return;
  }
  document.querySelector<HTMLElement>(".set-overlay .set__close, .set-overlay button[aria-label='关闭']")?.click();
  const returnButton =
    document.querySelector<HTMLElement>('.header__icon-btn[aria-label="返回"]') ??
    document.querySelector<HTMLElement>('.mshell__iconbtn[aria-label="返回"]');
  if (returnButton) {
    returnButton.click();
    return;
  }
  const activeSession =
    document.querySelector<HTMLElement>(".srail__card.is-active .srail__card-main") ??
    document.querySelector<HTMLElement>(".srail__card .srail__card-main");
  if (activeSession) {
    activeSession.click();
    return;
  }
  const newSession =
    document.querySelector<HTMLElement>('.srail__entry[aria-label="新会话"]') ??
    document.querySelector<HTMLElement>('.srail__entry[aria-label="新建对话"]');
  if (newSession) {
    newSession.click();
    return;
  }
  document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
}

function openSkillPlazaSafe() {
  closePromptPlaza();
  document.querySelector<HTMLElement>(".set-overlay .set__close, .set-overlay button[aria-label='关闭']")?.click();
  clickFirst(".librail__plaza");
}

function openPromptPlazaSafe() {
  const goHomeStore = (window as any).__AIWRITER_GO_HOME__;
  if (typeof goHomeStore === "function") goHomeStore();
  window.dispatchEvent(new Event("aiwriter:open-prompt-plaza"));
}

function openSettingsSafe() {
  closePromptPlaza();
  clickFirst('.header__icon-btn[aria-label="设置"]');
}

function items(): FloatingDockItem[] {
  return [
    { title: "首页", icon: <img src="/assets/icon-home.svg" alt="" />, onClick: goHome },
    { title: "技能广场", icon: <img src="/assets/icon-skill.svg" alt="" />, onClick: openSkillPlazaSafe },
    { title: "角色广场", icon: <IconBulb size={20} />, onClick: openPromptPlazaSafe },
    { title: "设置", icon: <IconSettings size={20} />, onClick: openSettingsSafe },
  ];
}

function hideObsoleteEntries() {
  document.querySelectorAll<HTMLElement>('.srail__entry[aria-label="新建对话"]').forEach((entry) => {
    if (entry.getAttribute("aria-label") !== "新会话") entry.setAttribute("aria-label", "新会话");
    if (entry.hasAttribute("aria-keyshortcuts")) entry.removeAttribute("aria-keyshortcuts");
    if (entry.hasAttribute("title")) entry.removeAttribute("title");
    const label = entry.querySelector<HTMLElement>(".srail__entry-label");
    if (label && label.textContent !== "新会话") label.textContent = "新会话";
    const shortcut = entry.querySelector<HTMLElement>(".srail__shortcut");
    if (shortcut && shortcut.style.display !== "none") shortcut.style.setProperty("display", "none");
  });
  document.querySelectorAll<HTMLElement>('.srail__entry[aria-label="风格蒸馏"]').forEach((entry) => {
    if (entry.style.display !== "none") entry.style.display = "none";
    const row = entry.closest<HTMLElement>(".srail__entryrow");
    if (row && row.style.display !== "none") row.style.setProperty("display", "none");
  });
  document.querySelectorAll<HTMLElement>('.header__icon-btn[aria-label="设置"], .header__icon-btn[aria-label="还原布局"], .header__icon-btn[aria-label*="目录栏"], .header__toggle-right').forEach((button) => {
    if (button.style.display !== "none") button.style.display = "none";
  });
  document.querySelectorAll<HTMLElement>(".librail__plaza").forEach((source) => {
    const bar = source.closest<HTMLElement>(".librail__topbar");
    if (bar && bar.style.display !== "none") bar.style.setProperty("display", "none");
  });
  const removedSettings = new Set(["用量", "语音", "编辑区 AI", "更多功能"]);
  document.querySelectorAll<HTMLElement>(".set__nav button, .set-mig-nav button, [role='dialog'] button").forEach((button) => {
    if (removedSettings.has(button.textContent?.trim() || "") && button.style.display !== "none") {
      button.style.setProperty("display", "none");
    }
  });
}

function mountHeaderAccount() {
  const source = document.querySelector<HTMLElement>(".userbar");
  const header = document.querySelector<HTMLElement>(".header");
  const winctl = document.querySelector<HTMLElement>(".winctl");
  if (!source || !header || !winctl) return;
  if (!source.classList.contains("userbar--source-hidden")) {
    source.classList.add("userbar--source-hidden");
  }
  let avatar = header.querySelector<HTMLButtonElement>(".header__account-avatar");
  if (!avatar) {
    avatar = document.createElement("button");
    avatar.type = "button";
    avatar.className = "header__account-avatar";
    avatar.dataset.noWindowDrag = "true";
    avatar.setAttribute("aria-label", "账号");
    avatar.title = "账号";
    avatar.addEventListener("pointerdown", (event) => {
      event.stopPropagation();
    });
    avatar.addEventListener("mousedown", (event) => {
      event.stopPropagation();
    });
    avatar.addEventListener("click", (event) => {
      event.stopPropagation();
      const currentSource = document.querySelector<HTMLElement>(".userbar");
      if (!currentSource) {
        clickFirst('.header__icon-btn[aria-label="设置"]');
        return;
      }
      syncAccountAnchor(currentSource, avatar!);
      currentSource.click();
    });
    header.insertBefore(avatar, winctl);
  }
  const sourceAvatar = source.querySelector(".userbar__avatar");
  const avatarText = sourceAvatar?.textContent?.trim() || "未";
  if (avatar.textContent !== avatarText) avatar.textContent = avatarText;
  avatar.classList.toggle("is-guest", !sourceAvatar?.textContent?.trim());
  syncAccountAnchor(source, avatar);
}

function renderIconInto(el: HTMLElement, stateKey: string, node: any) {
  if (el.dataset.iconState === stateKey) return;
  el.dataset.iconState = stateKey;
  let root = (el as any).__reactRoot;
  if (!root) {
    root = createRoot(el);
    (el as any).__reactRoot = root;
  }
  root.render(node);
}

let observedLibPanel: HTMLElement | null = null;
let observedSrailPanel: HTMLElement | null = null;
const railResizeObserver = typeof ResizeObserver === "function"
  ? new ResizeObserver(() => {
      syncRailButtonPositions();
    })
  : null;

function syncRailButtonPositions() {
  const libBtn = document.querySelector<HTMLButtonElement>(".librail-dock-toggle");
  const libToggleSource = document.querySelector<HTMLElement>(".header__toggle-left");
  if (libBtn && libToggleSource) {
    const libOpen = libToggleSource.getAttribute("aria-expanded") === "true";
    const libPanel = document.querySelector<HTMLElement>("#directory-rail-panel");
    const libRect = libPanel?.getBoundingClientRect();
    libBtn.style.left = libOpen && libRect && libRect.width > 40
      ? `${Math.max(8, Math.round(libRect.right - 40))}px`
      : "8px";
  }

  const srailBtn = document.querySelector<HTMLButtonElement>(".srail-dock-toggle");
  const srailToggleSource = document.querySelector<HTMLElement>(".header__toggle-right");
  if (srailBtn && srailToggleSource) {
    const srailOpen = srailToggleSource.getAttribute("aria-expanded") === "true";
    const srailPanel = document.querySelector<HTMLElement>("#session-rail-panel");
    const srailRect = srailPanel?.getBoundingClientRect();
    if (srailOpen && srailRect && srailRect.width > 60) {
      srailBtn.style.left = `${Math.max(8, Math.round(srailRect.left + 8))}px`;
      srailBtn.style.right = "auto";
    } else {
      srailBtn.style.left = "auto";
      srailBtn.style.right = "8px";
    }
  }
}

function mountLibrailToggle() {
  const app = document.querySelector<HTMLElement>(".app");
  if (!app) return;

  // Clean up any legacy footer injected inside React's .librail to avoid DOM conflicts.
  document.querySelectorAll(".librail__dock-footer, .librail-dock-expand").forEach((el) => el.remove());

  // 1. Left directory rail toggle -> always mounted on document.body (never mutates React's DOM)
  const libToggleSource = document.querySelector<HTMLElement>(".header__toggle-left");
  const libOpen = libToggleSource?.getAttribute("aria-expanded") === "true";
  const libPanel = document.querySelector<HTMLElement>("#directory-rail-panel");
  if (railResizeObserver && libPanel !== observedLibPanel) {
    if (observedLibPanel) railResizeObserver.unobserve(observedLibPanel);
    if (libPanel) railResizeObserver.observe(libPanel);
    observedLibPanel = libPanel;
  }

  let libBtn = document.querySelector<HTMLButtonElement>(".librail-dock-toggle");
  if (!libBtn) {
    libBtn = document.createElement("button");
    libBtn.type = "button";
    libBtn.className = "rail-min-btn librail-dock-toggle";
    libBtn.addEventListener("click", (e) => {
      (e.currentTarget as HTMLElement).blur();
      clickFirst(".header__toggle-left");
    });
    document.body.appendChild(libBtn);
  }
  libBtn.hidden = !libToggleSource;
  libBtn.title = libOpen ? "收起目录栏" : "展开目录栏";
  libBtn.setAttribute("aria-label", libBtn.title);
  renderIconInto(
    libBtn,
    libOpen ? "lib-open" : "lib-closed",
    libOpen
      ? <IconLayoutSidebarLeftCollapse size={20} stroke={1.7} />
      : <IconLayoutSidebarLeftExpand size={20} stroke={1.7} />
  );

  // 2. Right session rail toggle -> always mounted on document.body, tracks #session-rail-panel
  const srailToggleSource = document.querySelector<HTMLElement>(".header__toggle-right");
  const srailOpen = srailToggleSource?.getAttribute("aria-expanded") === "true";
  const srailPanel = document.querySelector<HTMLElement>("#session-rail-panel");
  if (railResizeObserver && srailPanel !== observedSrailPanel) {
    if (observedSrailPanel) railResizeObserver.unobserve(observedSrailPanel);
    if (srailPanel) railResizeObserver.observe(srailPanel);
    observedSrailPanel = srailPanel;
  }

  let srailBtn = document.querySelector<HTMLButtonElement>(".srail-dock-toggle");
  if (!srailBtn) {
    srailBtn = document.createElement("button");
    srailBtn.type = "button";
    srailBtn.className = "rail-min-btn srail-dock-toggle";
    srailBtn.addEventListener("click", (e) => {
      (e.currentTarget as HTMLElement).blur();
      clickFirst(".header__toggle-right");
    });
    document.body.appendChild(srailBtn);
  }
  srailBtn.hidden = !srailToggleSource;
  srailBtn.title = srailOpen ? "收起会话栏" : "展开会话栏";
  srailBtn.setAttribute("aria-label", srailBtn.title);
  renderIconInto(
    srailBtn,
    srailOpen ? "srail-open" : "srail-closed",
    srailOpen
      ? <IconLayoutSidebarRightCollapse size={20} stroke={1.7} />
      : <IconLayoutSidebarRightExpand size={20} stroke={1.7} />
  );

  syncRailButtonPositions();
}

function mount() {
  const spacer = document.querySelector<HTMLElement>(".header__spacer");
  if (!spacer || spacer.dataset.floatingDockMounted === "1") return false;
  spacer.dataset.floatingDockMounted = "1";
  spacer.style.display = "flex";
  spacer.style.alignItems = "center";
  spacer.style.justifyContent = "center";
  spacer.style.pointerEvents = "auto";
  const dragBefore = document.createElement("span");
  dragBefore.className = "floating-dock-drag-region";
  dragBefore.dataset.tauriDragRegion = "true";
  const host = document.createElement("div");
  host.className = "floating-dock-host";
  host.dataset.noWindowDrag = "true";
  const dragAfter = dragBefore.cloneNode() as HTMLSpanElement;
  spacer.append(dragBefore, host, dragAfter);
  createRoot(host).render(<FloatingDock items={items()} />);
  hideObsoleteEntries();
  mountHeaderAccount();
  return true;
}

let scheduled = false;
function updateUI() {
  mount();
  hideObsoleteEntries();
  mountHeaderAccount();
  mountLibrailToggle();
}

function scheduleUpdate() {
  if (scheduled) return;
  scheduled = true;
  requestAnimationFrame(() => {
    scheduled = false;
    observer.disconnect();
    try {
      updateUI();
    } finally {
      observer.observe(document.documentElement, { childList: true, subtree: true });
    }
  });
}

const observer = new MutationObserver(() => {
  scheduleUpdate();
});

scheduleUpdate();
window.addEventListener("resize", () => {
  const source = document.querySelector<HTMLElement>(".userbar");
  const avatar = document.querySelector<HTMLElement>(".header__account-avatar");
  if (source && avatar) syncAccountAnchor(source, avatar);
  syncRailButtonPositions();
}, { passive: true });
observer.observe(document.documentElement, { childList: true, subtree: true });

